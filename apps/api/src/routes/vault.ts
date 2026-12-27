import { Hono } from 'hono';
import type { Context } from 'hono';
import type { Env, StoredVaultPayload } from '../types';
import {
  decryptVaultPayload,
  encryptVaultPayload,
  generateAccountAddress,
  generateDocAddress,
  generateVaultKey,
  unwrapVaultKey,
  wrapVaultKey,
} from '../crypto/vaultCrypto';
import { decodeJsonBase64Url } from '../crypto/sdJwt';
import { requireFirebaseAuth, type AuthVariables } from '../middleware/auth';

export const vaultRouter = new Hono<{ Bindings: Env; Variables: AuthVariables }>();
vaultRouter.use('/vault/*', requireFirebaseAuth);

const MAX_PAYLOAD_BYTES = 2 * 1024 * 1024; // 2 MB free-tier D1-safe cap
const VIEWER_ADDRESS_RE = /^([A-Za-z0-9_-]{12,64})\.([A-Za-z0-9_-]{12,64})$/;

const ANTI_LEAK_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "frame-ancestors 'none'",
};

function applyAntiLeakHeaders(c: Context): void {
  for (const [k, v] of Object.entries(ANTI_LEAK_HEADERS)) {
    c.header(k, v);
  }
}

const initializedDbs = new WeakSet<D1Database>();

const REQUIRED_VAULT_COLUMNS: Array<{ name: string; ddl: string }> = [
  { name: 'doc_address', ddl: 'ALTER TABLE vault_documents ADD COLUMN doc_address TEXT' },
  { name: 'wrapped_key_b64', ddl: 'ALTER TABLE vault_documents ADD COLUMN wrapped_key_b64 TEXT' },
  { name: 'file_name', ddl: 'ALTER TABLE vault_documents ADD COLUMN file_name TEXT' },
  { name: 'mime_type', ddl: 'ALTER TABLE vault_documents ADD COLUMN mime_type TEXT' },
  { name: 'size_bytes', ddl: 'ALTER TABLE vault_documents ADD COLUMN size_bytes INTEGER' },
];

/**
 * Idempotently ensures `vault_accounts` and the new `vault_documents` columns/index exist,
 * and backfills CSPRNG `account_address` + `doc_address` for `ownerId`.
 */
export async function ensureVaultSchemaAndAddresses(
  db: D1Database,
  ownerId: string
): Promise<string> {
  if (!initializedDbs.has(db)) {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS vault_accounts (
          owner_id TEXT PRIMARY KEY,
          account_address TEXT NOT NULL UNIQUE,
          created_at INTEGER NOT NULL
        )`
      )
      .run();

    const tableInfo = await db
      .prepare('PRAGMA table_info(vault_documents)')
      .all<{ name: string }>();
    const existingCols = new Set((tableInfo.results ?? []).map((col) => col.name));

    if (existingCols.size > 0) {
      for (const col of REQUIRED_VAULT_COLUMNS) {
        if (!existingCols.has(col.name)) {
          try {
            await db.prepare(col.ddl).run();
          } catch {
            // Concurrent isolate may have already added the column
          }
        }
      }
    }

    await db
      .prepare(
        'CREATE UNIQUE INDEX IF NOT EXISTS idx_vault_documents_doc_address ON vault_documents(doc_address)'
      )
      .run();

    initializedDbs.add(db);
  }

  let accountRow = await db
    .prepare('SELECT account_address FROM vault_accounts WHERE owner_id = ?')
    .bind(ownerId)
    .first<{ account_address: string }>();

  if (!accountRow) {
    const candidate = generateAccountAddress();
    await db
      .prepare(
        'INSERT OR IGNORE INTO vault_accounts (owner_id, account_address, created_at) VALUES (?, ?, ?)'
      )
      .bind(ownerId, candidate, Date.now())
      .run();

    accountRow = await db
      .prepare('SELECT account_address FROM vault_accounts WHERE owner_id = ?')
      .bind(ownerId)
      .first<{ account_address: string }>();
  }

  const accountAddress = accountRow?.account_address ?? generateAccountAddress();

  const missingRows = await db
    .prepare(
      `SELECT id FROM vault_documents
       WHERE owner_id = ? AND (doc_address IS NULL OR doc_address = '')`
    )
    .bind(ownerId)
    .all<{ id: string }>();

  for (const row of missingRows.results ?? []) {
    const docAddress = generateDocAddress();
    await db
      .prepare(
        `UPDATE vault_documents
         SET doc_address = ?
         WHERE id = ? AND owner_id = ? AND (doc_address IS NULL OR doc_address = '')`
      )
      .bind(docAddress, row.id, ownerId)
      .run();
  }

  return accountAddress;
}

interface VaultDocRow {
  id: string;
  owner_id: string;
  doc_type: string;
  title: string;
  ciphertext_b64: string;
  nonce_b64: string;
  aad: string;
  sd_jwt: string | null;
  issuer_jwk_json: string | null;
  doc_address: string | null;
  wrapped_key_b64: string | null;
  file_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: number;
}

type DocFormat = 'pdf' | 'image' | 'json' | 'text' | 'other';

function inferDocFormat(mimeType: string, fileName: string, hasSdJwt: boolean): DocFormat {
  const mime = mimeType.toLowerCase();
  const lower = fileName.toLowerCase();
  if (mime === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf';
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/.test(lower)) return 'image';
  if (mime === 'application/json' || lower.endsWith('.json') || hasSdJwt) return 'json';
  if (mime.startsWith('text/') || /\.(txt|md|csv)$/.test(lower)) return 'text';
  return 'other';
}

function stripDataUrlPrefix(value: string): string {
  const trimmed = value.trim();
  const match = /^data:[^;,]+;base64,(.+)$/s.exec(trimmed);
  return match ? match[1].trim() : trimmed;
}

function normalizeExtractedFields(
  input: Record<string, unknown> | undefined
): Record<string, string> {
  if (!input || typeof input !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(input)) {
    if (v === null || v === undefined) continue;
    const str = String(v).trim();
    if (str.length > 0) {
      out[k] = str;
    }
  }
  if (
    typeof input.cgpaMinScaled === 'number' &&
    Number.isInteger(input.cgpaMinScaled) &&
    typeof input.cgpaMaxScaled === 'number' &&
    Number.isInteger(input.cgpaMaxScaled) &&
    !out.cgpaBand
  ) {
    out.cgpaBand = `${(input.cgpaMinScaled / 10).toFixed(1)}–${(input.cgpaMaxScaled / 10).toFixed(1)}`;
  }
  return out;
}

function decodeSdJwtDisclosedClaims(sdJwt: string): {
  raw: Record<string, unknown>;
  fields: Record<string, string>;
} {
  const raw: Record<string, unknown> = {};
  try {
    const parts = sdJwt.split('~').slice(1).filter((p) => p.length > 0);
    for (const part of parts) {
      const decoded = decodeJsonBase64Url<unknown[]>(part);
      if (Array.isArray(decoded) && decoded.length === 3 && typeof decoded[1] === 'string') {
        raw[decoded[1]] = decoded[2];
      }
    }
  } catch {
    // Graceful fallback if sd_jwt string is malformed
  }
  return { raw, fields: normalizeExtractedFields(raw) };
}

/**
 * GET /api/vault/documents
 * Returns lightweight document metadata from D1 (<10 ms CPU, zero AES-GCM payload decryption).
 */
vaultRouter.get('/vault/documents', async (c) => {
  const ownerId = c.get('authUid');
  const accountAddress = await ensureVaultSchemaAndAddresses(c.env.DB, ownerId);

  const rows = await c.env.DB.prepare(
    `SELECT id, owner_id, doc_type, title, aad, sd_jwt, doc_address, file_name, mime_type, size_bytes, created_at
     FROM vault_documents
     WHERE owner_id = ?
     ORDER BY created_at DESC`
  )
    .bind(ownerId)
    .all<
      Pick<
        VaultDocRow,
        | 'id'
        | 'owner_id'
        | 'doc_type'
        | 'title'
        | 'aad'
        | 'sd_jwt'
        | 'doc_address'
        | 'file_name'
        | 'mime_type'
        | 'size_bytes'
        | 'created_at'
      >
    >();

  const documents = (rows.results ?? []).map((row) => ({
    id: row.id,
    ownerId: row.owner_id,
    docType: row.doc_type,
    title: row.title,
    viewerAddress: row.doc_address ? `${accountAddress}.${row.doc_address}` : undefined,
    fileName: row.file_name || `${row.doc_type || 'document'}.enc`,
    mimeType: row.mime_type || (row.sd_jwt ? 'application/json' : 'application/octet-stream'),
    sizeBytes: typeof row.size_bytes === 'number' ? row.size_bytes : 0,
    trustTier: row.sd_jwt ? 'tier2_signed' : 'tier1_self',
    encryptionLabel: 'AES-256-GCM',
    hasSdJwt: Boolean(row.sd_jwt),
    createdAt: row.created_at,
  }));

  return c.json({ documents });
});

/**
 * POST /api/vault/documents
 * Encrypts submitted document payload with AES-256-GCM + AAD binding (`v1|docId|ownerId`),
 * wraps the DEK with versioned KEK wrapping, and assigns a unique `doc_address`.
 */
vaultRouter.post('/vault/documents', async (c) => {
  let body: {
    ownerId?: string;
    title?: string;
    docType?: string;
    fileName?: string;
    mimeType?: string;
    sizeBytes?: number;
    format?: DocFormat;
    textContent?: string;
    scanBase64?: string;
    extractedFields?: Record<string, unknown>;
    qrStripped?: boolean;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'INVALID_JSON' }, 400);
  }

  const ownerId = c.get('authUid');
  const title = body.title?.trim();
  if (!title) {
    return c.json({ error: 'MISSING_FIELDS' }, 400);
  }

  const accountAddress = await ensureVaultSchemaAndAddresses(c.env.DB, ownerId);

  const fileName = body.fileName?.trim() || title;
  const mimeType = body.mimeType?.trim() || 'application/octet-stream';
  const sizeBytes =
    typeof body.sizeBytes === 'number' && Number.isFinite(body.sizeBytes)
      ? Math.max(0, Math.floor(body.sizeBytes))
      : 0;
  const docType = body.docType?.trim() || 'other';
  const format = body.format || inferDocFormat(mimeType, fileName, false);
  const normalizedFields = normalizeExtractedFields(body.extractedFields);
  const cleanScanBase64 =
    typeof body.scanBase64 === 'string' && body.scanBase64.trim().length > 0
      ? stripDataUrlPrefix(body.scanBase64)
      : undefined;

  const payload: StoredVaultPayload = {
    fileName,
    mimeType,
    sizeBytes,
    format,
    textContent:
      typeof body.textContent === 'string' ? body.textContent.slice(0, 100000) : undefined,
    scanBase64: cleanScanBase64,
    extractedFields: Object.keys(normalizedFields).length > 0 ? normalizedFields : undefined,
    qrStripped: typeof body.qrStripped === 'boolean' ? body.qrStripped : true,
  };

  const payloadStr = JSON.stringify(payload);
  if (payloadStr.length > MAX_PAYLOAD_BYTES) {
    return c.json({ error: 'PAYLOAD_TOO_LARGE' }, 413);
  }

  const docId = `doc_${crypto.randomUUID()}`;
  const docAddress = generateDocAddress();
  const key = await generateVaultKey();
  const encrypted = await encryptVaultPayload(payloadStr, key, docId, ownerId);
  const wrappedKeyB64 = await wrapVaultKey(key, c.env, docId, ownerId);
  const now = Date.now();

  await c.env.DB.prepare(
    `INSERT INTO vault_documents (
       id, owner_id, doc_type, title, ciphertext_b64, nonce_b64, aad,
       sd_jwt, issuer_jwk_json, doc_address, wrapped_key_b64,
       file_name, mime_type, size_bytes, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      docId,
      ownerId,
      docType,
      title,
      encrypted.ciphertextB64,
      encrypted.nonceB64,
      encrypted.aad,
      null,
      null,
      docAddress,
      wrappedKeyB64,
      fileName,
      mimeType,
      sizeBytes,
      now
    )
    .run();

  return c.json(
    {
      id: docId,
      ownerId,
      docType,
      title,
      viewerAddress: `${accountAddress}.${docAddress}`,
      fileName,
      mimeType,
      sizeBytes,
      trustTier: 'tier1_self',
      encryptionLabel: 'AES-256-GCM',
      hasSdJwt: false,
      createdAt: now,
    },
    201
  );
});

/**
 * GET /api/vault/by-address/:address
 * Strictly owner-scoped document detail endpoint using per-account/per-document random address.
 */
vaultRouter.get('/vault/by-address/:address', async (c) => {
  applyAntiLeakHeaders(c);
  const address = c.req.param('address') ?? '';
  const match = VIEWER_ADDRESS_RE.exec(address);
  if (!match) {
    return c.json({ error: 'DOCUMENT_NOT_FOUND' }, 404);
  }

  const [, accountAddress, docAddress] = match;
  const authUid = c.get('authUid');
  await ensureVaultSchemaAndAddresses(c.env.DB, authUid);

  const row = await c.env.DB.prepare(
    `SELECT d.id, d.owner_id, d.doc_type, d.title, d.ciphertext_b64, d.nonce_b64, d.aad,
            d.sd_jwt, d.issuer_jwk_json, d.doc_address, d.wrapped_key_b64,
            d.file_name, d.mime_type, d.size_bytes, d.created_at
     FROM vault_documents d
     INNER JOIN vault_accounts a ON a.owner_id = d.owner_id
     WHERE a.account_address = ? AND d.doc_address = ?`
  )
    .bind(accountAddress, docAddress)
    .first<VaultDocRow>();

  if (!row) {
    return c.json({ error: 'DOCUMENT_NOT_FOUND' }, 404);
  }

  if (row.owner_id !== authUid) {
    return c.json({ error: 'FORBIDDEN' }, 403);
  }

  const sdDecoded = row.sd_jwt
    ? decodeSdJwtDisclosedClaims(row.sd_jwt)
    : { raw: {} as Record<string, unknown>, fields: {} as Record<string, string> };

  let fileName = row.file_name || `${row.doc_type || 'document'}.enc`;
  let mimeType = row.mime_type || (row.sd_jwt ? 'application/json' : 'application/octet-stream');
  let sizeBytes = typeof row.size_bytes === 'number' ? row.size_bytes : 0;
  let format: DocFormat = inferDocFormat(mimeType, fileName, Boolean(row.sd_jwt));
  let textContent: string | undefined;
  let previewDataUrl: string | undefined;
  let extractedFields: Record<string, string> = { ...sdDecoded.fields };
  let qrStripped = true;
  let payloadDecryptable = false;

  if (row.wrapped_key_b64) {
    try {
      const dek = await unwrapVaultKey(row.wrapped_key_b64, c.env, row.id, row.owner_id);
      const plaintext = await decryptVaultPayload(
        { ciphertextB64: row.ciphertext_b64, nonceB64: row.nonce_b64 },
        dek,
        row.id,
        row.owner_id
      );
      const parsed = JSON.parse(plaintext) as Record<string, unknown>;
      payloadDecryptable = true;

      const isEnvelope =
        typeof parsed.fileName === 'string' ||
        typeof parsed.scanBase64 === 'string' ||
        typeof parsed.textContent === 'string' ||
        (parsed.extractedFields !== null && typeof parsed.extractedFields === 'object');

      if (isEnvelope) {
        if (typeof parsed.fileName === 'string' && parsed.fileName.trim()) {
          fileName = parsed.fileName.trim();
        }
        if (typeof parsed.mimeType === 'string' && parsed.mimeType.trim()) {
          mimeType = parsed.mimeType.trim();
        }
        if (typeof parsed.sizeBytes === 'number' && Number.isFinite(parsed.sizeBytes)) {
          sizeBytes = Math.max(0, Math.floor(parsed.sizeBytes));
        }
        if (
          parsed.format === 'pdf' ||
          parsed.format === 'image' ||
          parsed.format === 'json' ||
          parsed.format === 'text' ||
          parsed.format === 'other'
        ) {
          format = parsed.format;
        } else {
          format = inferDocFormat(mimeType, fileName, Boolean(row.sd_jwt));
        }
        if (typeof parsed.textContent === 'string') {
          textContent = parsed.textContent;
        }
        if (typeof parsed.scanBase64 === 'string' && parsed.scanBase64.trim().length > 0) {
          const cleanB64 = stripDataUrlPrefix(parsed.scanBase64);
          previewDataUrl = `data:${mimeType};base64,${cleanB64}`;
        }
        if (typeof parsed.qrStripped === 'boolean') {
          qrStripped = parsed.qrStripped;
        }
        if (parsed.extractedFields && typeof parsed.extractedFields === 'object') {
          extractedFields = {
            ...extractedFields,
            ...normalizeExtractedFields(parsed.extractedFields as Record<string, unknown>),
          };
        }
      } else {
        // Tier 2 issuer claims JSON payload
        format = 'json';
        textContent = JSON.stringify(parsed, null, 2);
        extractedFields = {
          ...extractedFields,
          ...normalizeExtractedFields(parsed),
        };
      }
    } catch {
      payloadDecryptable = false;
    }
  }

  if (!payloadDecryptable && row.sd_jwt && Object.keys(sdDecoded.raw).length > 0 && !textContent) {
    textContent = JSON.stringify(sdDecoded.raw, null, 2);
  }

  return c.json({
    id: row.id,
    ownerId: row.owner_id,
    viewerAddress: `${accountAddress}.${row.doc_address}`,
    title: row.title,
    docType: row.doc_type,
    trustTier: row.sd_jwt ? 'tier2_signed' : 'tier1_self',
    encryptionLabel: 'AES-256-GCM',
    fileName,
    mimeType,
    sizeBytes,
    format,
    textContent: textContent ?? null,
    previewDataUrl: previewDataUrl ?? null,
    extractedFields,
    qrStripped,
    hasSdJwt: Boolean(row.sd_jwt),
    sdJwt: row.sd_jwt ?? null,
    payloadDecryptable,
    createdAt: row.created_at,
  });
});

/**
 * DELETE /api/vault/by-address/:address
 * Deletes document by viewer address after verifying strict ownership, revoking active share sessions.
 */
vaultRouter.delete('/vault/by-address/:address', async (c) => {
  applyAntiLeakHeaders(c);
  const address = c.req.param('address') ?? '';
  const match = VIEWER_ADDRESS_RE.exec(address);
  if (!match) {
    return c.json({ error: 'DOCUMENT_NOT_FOUND' }, 404);
  }

  const [, accountAddress, docAddress] = match;
  const authUid = c.get('authUid');
  await ensureVaultSchemaAndAddresses(c.env.DB, authUid);

  const existing = await c.env.DB.prepare(
    `SELECT d.id, d.owner_id
     FROM vault_documents d
     INNER JOIN vault_accounts a ON a.owner_id = d.owner_id
     WHERE a.account_address = ? AND d.doc_address = ?`
  )
    .bind(accountAddress, docAddress)
    .first<{ id: string; owner_id: string }>();

  if (!existing) {
    return c.json({ error: 'DOCUMENT_NOT_FOUND' }, 404);
  }

  if (existing.owner_id !== authUid) {
    return c.json({ error: 'FORBIDDEN' }, 403);
  }

  const now = Date.now();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE share_sessions SET revoked_at = ? WHERE doc_id = ? AND revoked_at IS NULL`
    ).bind(now, existing.id),
    c.env.DB.prepare(
      `DELETE FROM vault_documents WHERE id = ? AND owner_id = ?`
    ).bind(existing.id, authUid),
  ]);

  return c.json({ deleted: true, id: existing.id });
});

/**
 * GET /api/vault/documents/:id
 */
vaultRouter.get('/vault/documents/:id', async (c) => {
  const docId = c.req.param('id');
  const ownerId = c.get('authUid');
  const accountAddress = await ensureVaultSchemaAndAddresses(c.env.DB, ownerId);

  const row = await c.env.DB.prepare(
    `SELECT id, owner_id, doc_type, title, aad, sd_jwt, issuer_jwk_json,
            doc_address, file_name, mime_type, size_bytes, created_at
     FROM vault_documents
     WHERE id = ? AND owner_id = ?`
  )
    .bind(docId, ownerId)
    .first<
      Pick<
        VaultDocRow,
        | 'id'
        | 'owner_id'
        | 'doc_type'
        | 'title'
        | 'aad'
        | 'sd_jwt'
        | 'issuer_jwk_json'
        | 'doc_address'
        | 'file_name'
        | 'mime_type'
        | 'size_bytes'
        | 'created_at'
      >
    >();

  if (!row) {
    return c.json({ error: 'DOCUMENT_NOT_FOUND' }, 404);
  }

  return c.json({
    id: row.id,
    ownerId: row.owner_id,
    docType: row.doc_type,
    title: row.title,
    viewerAddress: row.doc_address ? `${accountAddress}.${row.doc_address}` : undefined,
    fileName: row.file_name || `${row.doc_type || 'document'}.enc`,
    mimeType: row.mime_type || (row.sd_jwt ? 'application/json' : 'application/octet-stream'),
    sizeBytes: typeof row.size_bytes === 'number' ? row.size_bytes : 0,
    aad: row.aad,
    trustTier: row.sd_jwt ? 'tier2_signed' : 'tier1_self',
    hasSdJwt: Boolean(row.sd_jwt),
    sdJwt: row.sd_jwt,
    createdAt: row.created_at,
  });
});

/**
 * DELETE /api/vault/documents/:id
 * Deletes document and revokes any linked active share sessions in D1.
 */
vaultRouter.delete('/vault/documents/:id', async (c) => {
  const docId = c.req.param('id');
  const ownerId = c.get('authUid');

  const existing = await c.env.DB.prepare(
    `SELECT id FROM vault_documents WHERE id = ? AND owner_id = ?`
  )
    .bind(docId, ownerId)
    .first<{ id: string }>();

  if (!existing) {
    return c.json({ error: 'DOCUMENT_NOT_FOUND' }, 404);
  }

  const now = Date.now();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE share_sessions SET revoked_at = ? WHERE doc_id = ? AND revoked_at IS NULL`
    ).bind(now, docId),
    c.env.DB.prepare(
      `DELETE FROM vault_documents WHERE id = ? AND owner_id = ?`
    ).bind(docId, ownerId),
  ]);

  return c.json({ deleted: true, id: docId });
});
