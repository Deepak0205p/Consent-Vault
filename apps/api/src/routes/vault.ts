import { Hono } from 'hono';
import type { Env } from '../types';
import { encryptVaultPayload, generateVaultKey } from '../crypto/vaultCrypto';

export const vaultRouter = new Hono<{ Bindings: Env }>();

const MAX_PAYLOAD_BYTES = 2 * 1024 * 1024; // 2 MB free-tier D1-safe cap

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
  created_at: number;
}

/**
 * GET /api/vault/documents?ownerId=...
 * Returns real document metadata from D1 (never leaks raw private keys or ciphertext).
 */
vaultRouter.get('/vault/documents', async (c) => {
  const ownerId = c.req.query('ownerId')?.trim();
  if (!ownerId) {
    return c.json({ error: 'OWNER_ID_REQUIRED' }, 400);
  }

  const rows = await c.env.DB.prepare(
    `SELECT id, owner_id, doc_type, title, aad, sd_jwt, created_at
     FROM vault_documents
     WHERE owner_id = ?
     ORDER BY created_at DESC`
  )
    .bind(ownerId)
    .all<Pick<VaultDocRow, 'id' | 'owner_id' | 'doc_type' | 'title' | 'aad' | 'sd_jwt' | 'created_at'>>();

  const documents = (rows.results ?? []).map((row) => ({
    id: row.id,
    ownerId: row.owner_id,
    docType: row.doc_type,
    title: row.title,
    trustTier: row.sd_jwt ? 'tier2_signed' : 'tier1_self',
    encryptionLabel: 'AES-256-GCM',
    hasSdJwt: Boolean(row.sd_jwt),
    createdAt: row.created_at,
  }));

  return c.json({ documents });
});

/**
 * POST /api/vault/documents
 * Encrypts submitted document payload with AES-256-GCM + AAD binding (`v1|docId|ownerId`).
 */
vaultRouter.post('/vault/documents', async (c) => {
  let body: {
    ownerId?: string;
    title?: string;
    docType?: string;
    fileName?: string;
    mimeType?: string;
    sizeBytes?: number;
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

  const ownerId = body.ownerId?.trim();
  const title = body.title?.trim();
  if (!ownerId || !title) {
    return c.json({ error: 'MISSING_FIELDS' }, 400);
  }

  const payloadStr = JSON.stringify({
    fileName: body.fileName || title,
    mimeType: body.mimeType || 'application/octet-stream',
    sizeBytes: typeof body.sizeBytes === 'number' ? body.sizeBytes : 0,
    textContent: typeof body.textContent === 'string' ? body.textContent.slice(0, 100000) : undefined,
    scanBase64: typeof body.scanBase64 === 'string' ? body.scanBase64 : undefined,
    extractedFields:
      body.extractedFields && typeof body.extractedFields === 'object'
        ? body.extractedFields
        : undefined,
    qrStripped: typeof body.qrStripped === 'boolean' ? body.qrStripped : true,
  });

  if (payloadStr.length > MAX_PAYLOAD_BYTES) {
    return c.json({ error: 'PAYLOAD_TOO_LARGE' }, 413);
  }

  const docId = `doc_${crypto.randomUUID()}`;
  const key = await generateVaultKey();
  const encrypted = await encryptVaultPayload(payloadStr, key, docId, ownerId);
  const now = Date.now();

  await c.env.DB.prepare(
    `INSERT INTO vault_documents (id, owner_id, doc_type, title, ciphertext_b64, nonce_b64, aad, sd_jwt, issuer_jwk_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      docId,
      ownerId,
      body.docType?.trim() || 'other',
      title,
      encrypted.ciphertextB64,
      encrypted.nonceB64,
      encrypted.aad,
      null,
      null,
      now
    )
    .run();

  return c.json(
    {
      id: docId,
      ownerId,
      docType: body.docType?.trim() || 'other',
      title,
      trustTier: 'tier1_self',
      encryptionLabel: 'AES-256-GCM',
      hasSdJwt: false,
      createdAt: now,
    },
    201
  );
});

/**
 * GET /api/vault/documents/:id?ownerId=...
 */
vaultRouter.get('/vault/documents/:id', async (c) => {
  const docId = c.req.param('id');
  const ownerId = c.req.query('ownerId')?.trim();
  if (!ownerId) {
    return c.json({ error: 'OWNER_ID_REQUIRED' }, 400);
  }

  const row = await c.env.DB.prepare(
    `SELECT id, owner_id, doc_type, title, aad, sd_jwt, issuer_jwk_json, created_at
     FROM vault_documents
     WHERE id = ? AND owner_id = ?`
  )
    .bind(docId, ownerId)
    .first<Pick<VaultDocRow, 'id' | 'owner_id' | 'doc_type' | 'title' | 'aad' | 'sd_jwt' | 'issuer_jwk_json' | 'created_at'>>();

  if (!row) {
    return c.json({ error: 'DOCUMENT_NOT_FOUND' }, 404);
  }

  return c.json({
    id: row.id,
    ownerId: row.owner_id,
    docType: row.doc_type,
    title: row.title,
    aad: row.aad,
    trustTier: row.sd_jwt ? 'tier2_signed' : 'tier1_self',
    hasSdJwt: Boolean(row.sd_jwt),
    sdJwt: row.sd_jwt,
    createdAt: row.created_at,
  });
});

/**
 * DELETE /api/vault/documents/:id?ownerId=...
 * Deletes document and revokes any linked active share sessions in D1.
 */
vaultRouter.delete('/vault/documents/:id', async (c) => {
  const docId = c.req.param('id');
  const ownerId = c.req.query('ownerId')?.trim();
  if (!ownerId) {
    return c.json({ error: 'OWNER_ID_REQUIRED' }, 400);
  }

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
