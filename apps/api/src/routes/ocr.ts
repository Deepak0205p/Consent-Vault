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
  'application/pdf',
]);

const MAX_IMAGE_BYTES = Math.floor(1.5 * 1024 * 1024); // 1.5 MB
const GEMINI_TIMEOUT_MS = 8000;
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const ALLOWED_STUDENT_CATEGORIES = new Set([
  'aadhaar_card',
  'samagra_id',
  'income_certificate',
  'caste_certificate',
  'domicile_certificate',
  'bank_passbook',
  'id_card',
  'marksheet',
  'transfer_certificate',
  'experience_certificate',
  'degree_certificate',
  'bonafide_certificate',
  'admit_card',
  'fee_scholarship',
  'achievement_certificate',
  'general',
]);

export interface OcrExtractedFields {
  documentTitle: string;
  documentType: string;
  documentCategory: string;
  fullName: string;
  institution: string;
  rollOrRefNo: string;
  cgpaBandLabel: string;
  dob: string;
  programOrCourse: string;
  department: string;
  semesterOrTerm: string;
  guardianName: string;
  roleOrDesignation: string;
  certificateNo: string;
  startDate: string;
  issueDate: string;
  validThru: string;
  resultOrStatus: string;
  amount: string;
  purposeOrRemarks: string;
  signatory: string;
  subjectsSummary: string;
  extraFields: Array<{ label: string; value: string }>;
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

function normalizeStudentCategory(rawCategory: unknown, rawDocType: string): string {
  const candidate = sanitizeString(rawCategory, 40).toLowerCase().replace(/[\s-]+/g, '_');
  if (ALLOWED_STUDENT_CATEGORIES.has(candidate)) {
    return candidate;
  }
  const typeLower = rawDocType.toLowerCase();
  if (typeLower.includes('aadhaar') || typeLower.includes('aadhar') || typeLower.includes('uidai')) return 'aadhaar_card';
  if (typeLower.includes('samagra') || typeLower.includes('sssm')) return 'samagra_id';
  if (typeLower.includes('income')) return 'income_certificate';
  if (typeLower.includes('caste') || typeLower.includes('category') || typeLower.includes('sc/st') || typeLower.includes('obc')) return 'caste_certificate';
  if (typeLower.includes('domicile') || typeLower.includes('residence') || typeLower.includes('niwas')) return 'domicile_certificate';
  if (typeLower.includes('passbook') || typeLower.includes('bank') || typeLower.includes('ifsc')) return 'bank_passbook';
  if (typeLower.includes('id') || typeLower.includes('identity')) return 'id_card';
  if (typeLower.includes('marksheet') || typeLower.includes('transcript')) return 'marksheet';
  if (typeLower.includes('transfer') || typeLower === 'tc') return 'transfer_certificate';
  if (typeLower.includes('experience') || typeLower.includes('internship')) return 'experience_certificate';
  if (typeLower.includes('degree') || typeLower.includes('provisional')) return 'degree_certificate';
  if (typeLower.includes('bonafide')) return 'bonafide_certificate';
  if (typeLower.includes('admit') || typeLower.includes('hall')) return 'admit_card';
  if (typeLower.includes('fee') || typeLower.includes('scholarship')) return 'fee_scholarship';
  if (typeLower.includes('achievement') || typeLower.includes('certificate')) return 'achievement_certificate';
  return 'general';
}

function sanitizeExtracted(raw: Record<string, unknown>): OcrExtractedFields {
  const documentType = sanitizeString(raw.documentType, 40) || 'other';
  return {
    documentTitle: sanitizeString(raw.documentTitle, 120),
    documentType,
    documentCategory: normalizeStudentCategory(raw.documentCategory, documentType),
    fullName: sanitizeString(raw.fullName, 100),
    institution: sanitizeString(raw.institution, 120),
    rollOrRefNo: sanitizeString(raw.rollOrRefNo, 60),
    cgpaBandLabel: sanitizeString(raw.cgpaBandLabel, 40),
    dob: sanitizeString(raw.dob, 32),
    programOrCourse: sanitizeString(raw.programOrCourse, 120),
    department: sanitizeString(raw.department, 100),
    semesterOrTerm: sanitizeString(raw.semesterOrTerm, 80),
    guardianName: sanitizeString(raw.guardianName, 100),
    roleOrDesignation: sanitizeString(raw.roleOrDesignation, 100),
    certificateNo: sanitizeString(raw.certificateNo, 60),
    startDate: sanitizeString(raw.startDate, 40),
    issueDate: sanitizeString(raw.issueDate, 40),
    validThru: sanitizeString(raw.validThru, 40),
    resultOrStatus: sanitizeString(raw.resultOrStatus, 80),
    amount: sanitizeString(raw.amount, 50),
    purposeOrRemarks: sanitizeString(raw.purposeOrRemarks, 140),
    signatory: sanitizeString(raw.signatory, 100),
    subjectsSummary: sanitizeString(raw.subjectsSummary, 240),
    extraFields: Array.isArray(raw.extraFields)
      ? raw.extraFields
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const rec = item as Record<string, unknown>;
            const label = sanitizeString(rec.label, 60);
            const value = sanitizeString(rec.value, 180);
            return label && value ? { label, value } : null;
          })
          .filter((x): x is { label: string; value: string } => x !== null)
          .slice(0, 30)
      : [],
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
                text: 'Extract all visible fields from this Indian student/official document into JSON. Set documentCategory to one of: aadhaar_card, samagra_id, income_certificate, caste_certificate, domicile_certificate, bank_passbook, id_card, marksheet, transfer_certificate, experience_certificate, degree_certificate, bonafide_certificate, admit_card, fee_scholarship, achievement_certificate, general. Put any additional visible document fields (such as Aadhaar/Samagra/IFSC/Account/Certificate/Address/Father/Annual Income/Caste/District/etc.) into extraFields as {label, value} pairs. Leave unreadable or inapplicable fields as empty string "".',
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
              documentCategory: { type: 'STRING' },
              fullName: { type: 'STRING' },
              institution: { type: 'STRING' },
              rollOrRefNo: { type: 'STRING' },
              cgpaBandLabel: { type: 'STRING' },
              dob: { type: 'STRING' },
              programOrCourse: { type: 'STRING' },
              department: { type: 'STRING' },
              semesterOrTerm: { type: 'STRING' },
              guardianName: { type: 'STRING' },
              roleOrDesignation: { type: 'STRING' },
              certificateNo: { type: 'STRING' },
              startDate: { type: 'STRING' },
              issueDate: { type: 'STRING' },
              validThru: { type: 'STRING' },
              resultOrStatus: { type: 'STRING' },
              amount: { type: 'STRING' },
              purposeOrRemarks: { type: 'STRING' },
              signatory: { type: 'STRING' },
              subjectsSummary: { type: 'STRING' },
              extraFields: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    label: { type: 'STRING' },
                    value: { type: 'STRING' },
                  },
                  required: ['label', 'value'],
                },
              },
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
