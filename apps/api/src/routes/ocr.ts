import { Hono } from 'hono';
import type { Env } from '../types';
import { requireFirebaseAuth, type AuthVariables } from '../middleware/auth';

export const ocrRouter = new Hono<{ Bindings: Env; Variables: AuthVariables }>();
ocrRouter.use('/ocr/*', requireFirebaseAuth);

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const MAX_IMAGE_BYTES = Math.floor(1.5 * 1024 * 1024); // 1.5 MB
const GEMINI_TIMEOUT_MS = 8000;
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

export interface OcrExtractedFields {
  documentTitle: string;
  documentType: string;
  fullName: string;
  institution: string;
  rollOrRefNo: string;
  cgpaBandLabel: string;
  dob: string;
}

function estimateBase64Bytes(b64: string): number {
  const cleaned = b64.replace(/\s+/g, '');
  const padding = cleaned.endsWith('==') ? 2 : cleaned.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((cleaned.length * 3) / 4) - padding);
}

function stripDataUrlPrefix(input: string): { base64: string; inferredMime?: string } {
  const trimmed = input.trim();
  const match = /^data:([^;,]+);base64,(.+)$/s.exec(trimmed);
  if (match) {
    return { inferredMime: match[1].toLowerCase(), base64: match[2].trim() };
  }
  return { base64: trimmed };
}

function sanitizeString(value: unknown, maxLen = 140): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeExtracted(raw: Record<string, unknown>): OcrExtractedFields {
  return {
    documentTitle: sanitizeString(raw.documentTitle, 120),
    documentType: sanitizeString(raw.documentType, 40) || 'other',
    fullName: sanitizeString(raw.fullName, 100),
    institution: sanitizeString(raw.institution, 120),
    rollOrRefNo: sanitizeString(raw.rollOrRefNo, 60),
    cgpaBandLabel: sanitizeString(raw.cgpaBandLabel, 40),
    dob: sanitizeString(raw.dob, 32),
  };
}

/**
 * POST /api/ocr/extract
 * Extracts structured fields from a cropped fictional demo document using gemini-3.5-flash-lite.
 * Never logs raw image bytes or extracted PII.
 */
ocrRouter.post('/ocr/extract', async (c) => {
  let body: { imageBase64?: string; mimeType?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'INVALID_JSON' }, 400);
  }

  if (!body.imageBase64 || typeof body.imageBase64 !== 'string') {
    return c.json({ error: 'IMAGE_REQUIRED' }, 400);
  }

  const { base64, inferredMime } = stripDataUrlPrefix(body.imageBase64);
  const rawMime = (body.mimeType || inferredMime || '').toLowerCase().trim();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;

  if (!ALLOWED_MIME_TYPES.has(rawMime)) {
    return c.json({ error: 'UNSUPPORTED_MIME_TYPE' }, 400);
  }

  const byteLen = estimateBase64Bytes(base64);
  if (byteLen === 0) {
    return c.json({ error: 'EMPTY_IMAGE' }, 400);
  }
  if (byteLen > MAX_IMAGE_BYTES) {
    return c.json({ error: 'IMAGE_TOO_LARGE', maxBytes: MAX_IMAGE_BYTES }, 413);
  }

  const apiKey = c.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return c.json({
      extracted: null,
      fallback: 'manual',
      reason: 'GEMINI_API_KEY_NOT_CONFIGURED',
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
  const startedAt = Date.now();

  try {
    const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: 'Extract visible fields from this document image into JSON. Leave unreadable fields as empty string "".',
              },
              {
                inlineData: {
                  mimeType,
                  data: base64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: 'minimal' },
          responseSchema: {
            type: 'OBJECT',
            properties: {
              documentTitle: { type: 'STRING' },
              documentType: { type: 'STRING' },
              fullName: { type: 'STRING' },
              institution: { type: 'STRING' },
              rollOrRefNo: { type: 'STRING' },
              cgpaBandLabel: { type: 'STRING' },
              dob: { type: 'STRING' },
            },
            required: [
              'documentTitle',
              'documentType',
              'fullName',
              'institution',
              'rollOrRefNo',
              'cgpaBandLabel',
              'dob',
            ],
          },
        },
      }),
    });

    if (response.status === 429) {
      return c.json({
        extracted: null,
        fallback: 'manual',
        reason: 'RATE_LIMITED',
      });
    }

    if (!response.ok) {
      return c.json({
        extracted: null,
        fallback: 'manual',
        reason: `UPSTREAM_${response.status}`,
      });
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      return c.json({
        extracted: null,
        fallback: 'manual',
        reason: 'EMPTY_MODEL_RESPONSE',
      });
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return c.json({
        extracted: null,
        fallback: 'manual',
        reason: 'INVALID_MODEL_JSON',
      });
    }

    return c.json({
      extracted: sanitizeExtracted(parsed),
      model: GEMINI_MODEL,
      latencyMs: Date.now() - startedAt,
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return c.json({
      extracted: null,
      fallback: 'manual',
      reason: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
    });
  } finally {
    clearTimeout(timer);
  }
});
