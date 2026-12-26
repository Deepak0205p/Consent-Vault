import { Hono } from 'hono';
import type { Context } from 'hono';
import type { Env, ShareSessionRow } from '../types';
import { bytesToBase64Url } from '../crypto/sdJwt';
import { checkPurposeFirewall } from '../services/firewall';
import { appendAuditEvent, sha256Hex, verifyAuditChain } from '../services/auditChain';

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

function generateShareToken256Bit(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(num)));
}

export const sessionsRouter = new Hono<{ Bindings: Env }>();

/**
 * POST /api/firewall/check
 * Evaluates requested fields against deterministic purpose allowlist rules.
 */
sessionsRouter.post('/firewall/check', async (c) => {
  let body: { purpose?: string; requestedFields?: string[] };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'INVALID_JSON' }, 400);
  }

  const purpose = body.purpose ?? 'custom';
  const requestedFields = Array.isArray(body.requestedFields) ? body.requestedFields : [];
  const result = checkPurposeFirewall(purpose, requestedFields);
  return c.json(result);
});

/**
 * POST /api/sessions
 * Generates a 256-bit random share token, stores ONLY SHA-256(token) in D1.
 */
sessionsRouter.post('/sessions', async (c) => {
  let body: {
    docId?: string | null;
    ownerId?: string;
    purpose?: string;
    verifierName?: string;
    allowedFields?: string[];
    predicate?: Record<string, unknown> | null;
    maxViews?: number;
    ttlSeconds?: number;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'INVALID_JSON' }, 400);
  }

  const rawToken = generateShareToken256Bit();
  const tokenHash = await sha256Hex(rawToken);
  const sessionId = `ses_${crypto.randomUUID().replace(/-/g, '')}`;
  const now = Date.now();
  const ttlSeconds = clampInt(body.ttlSeconds, 60, 86400 * 7, 3600);
  const expiresAt = now + ttlSeconds * 1000;
  const maxViews = clampInt(body.maxViews, 1, 100, 1);

  const ownerId = body.ownerId?.trim() || 'demo-deepak-rgpv';
  const purpose = body.purpose?.trim() || 'custom';
  const verifierName = body.verifierName?.trim() || 'External Verifier';
  const allowedFields = Array.isArray(body.allowedFields) ? body.allowedFields : [];

  await c.env.DB.prepare(
    `INSERT INTO share_sessions (
      id, doc_id, token_hash, owner_id, purpose, verifier_name,
      allowed_fields_json, predicate_json, max_views, views_used,
      expires_at, revoked_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, NULL, ?)`
  )
    .bind(
      sessionId,
      body.docId ?? null,
      tokenHash,
      ownerId,
      purpose,
      verifierName,
      JSON.stringify(allowedFields),
      body.predicate ? JSON.stringify(body.predicate) : null,
      maxViews,
      expiresAt,
      now
    )
    .run();

  await appendAuditEvent(c.env.DB, {
    sessionId,
    eventType: 'SESSION_CREATED',
    actor: ownerId,
    payload: { purpose, verifierName, maxViews, allowedFields },
  });

  return c.json(
    {
      sessionId,
      shareToken: rawToken,
      purpose,
      verifierName,
      allowedFields,
      maxViews,
      expiresAt,
    },
    201
  );
});

/**
 * GET /api/v/:token/meta
 * Bot-safe read-only metadata lookup. Burns 0 views.
 */
sessionsRouter.get('/v/:token/meta', async (c) => {
  applyAntiLeakHeaders(c);
  const rawToken = c.req.param('token');
  const tokenHash = await sha256Hex(rawToken);

  const session = await c.env.DB.prepare(
    `SELECT id, doc_id, token_hash, owner_id, purpose, verifier_name,
            allowed_fields_json, predicate_json, max_views, views_used,
            expires_at, revoked_at, created_at
     FROM share_sessions
     WHERE token_hash = ?`
  )
    .bind(tokenHash)
    .first<ShareSessionRow>();

  if (!session) {
    return c.json({ error: 'SESSION_NOT_FOUND' }, 404);
  }
  if (session.revoked_at !== null) {
    return c.json({ error: 'SESSION_REVOKED', revokedAt: session.revoked_at }, 403);
  }
  if (Date.now() > session.expires_at) {
    return c.json({ error: 'SESSION_EXPIRED', expiresAt: session.expires_at }, 410);
  }

  return c.json({
    sessionId: session.id,
    purpose: session.purpose,
    verifierName: session.verifier_name,
    allowedFields: JSON.parse(session.allowed_fields_json) as string[],
    predicate: session.predicate_json ? JSON.parse(session.predicate_json) : null,
    maxViews: session.max_views,
    viewsUsed: session.views_used,
    viewsRemaining: Math.max(0, session.max_views - session.views_used),
    expiresAt: session.expires_at,
  });
});

/**
 * POST /api/v/:token/claim
 * Atomic conditional view increment. Always applies anti-leak headers.
 */
sessionsRouter.post('/v/:token/claim', async (c) => {
  applyAntiLeakHeaders(c);
  const rawToken = c.req.param('token');
  const tokenHash = await sha256Hex(rawToken);
  const now = Date.now();

  const updateRes = await c.env.DB.prepare(
    `UPDATE share_sessions
     SET views_used = views_used + 1
     WHERE token_hash = ?
       AND revoked_at IS NULL
       AND expires_at > ?
       AND views_used < max_views`
  )
    .bind(tokenHash, now)
    .run();

  const changes = Number(updateRes.meta.changes ?? 0);
  if (changes === 0) {
    const existing = await c.env.DB.prepare(
      `SELECT id, revoked_at, expires_at, views_used, max_views
       FROM share_sessions
       WHERE token_hash = ?`
    )
      .bind(tokenHash)
      .first<Pick<ShareSessionRow, 'id' | 'revoked_at' | 'expires_at' | 'views_used' | 'max_views'>>();

    if (!existing) {
      return c.json({ error: 'SESSION_NOT_FOUND' }, 404);
    }
    if (existing.revoked_at !== null) {
      return c.json({ error: 'SESSION_REVOKED' }, 403);
    }
    if (now > existing.expires_at) {
      return c.json({ error: 'SESSION_EXPIRED' }, 410);
    }
    return c.json({ error: 'VIEW_LIMIT_REACHED' }, 403);
  }

  const session = await c.env.DB.prepare(
    `SELECT id, doc_id, owner_id, purpose, verifier_name,
            allowed_fields_json, predicate_json, max_views, views_used, expires_at
     FROM share_sessions
     WHERE token_hash = ?`
  )
    .bind(tokenHash)
    .first<ShareSessionRow>();

  if (!session) {
    return c.json({ error: 'SESSION_NOT_FOUND' }, 404);
  }

  await appendAuditEvent(c.env.DB, {
    sessionId: session.id,
    eventType: 'SESSION_CLAIMED',
    actor: session.verifier_name,
    payload: { viewsUsed: session.views_used, maxViews: session.max_views },
  });

  return c.json({
    sessionId: session.id,
    purpose: session.purpose,
    verifierName: session.verifier_name,
    allowedFields: JSON.parse(session.allowed_fields_json) as string[],
    predicate: session.predicate_json ? JSON.parse(session.predicate_json) : null,
    viewsUsed: session.views_used,
    maxViews: session.max_views,
    expiresAt: session.expires_at,
    claimedAt: now,
  });
});

/**
 * POST /api/sessions/:id/revoke
 * DB-first revoke: writes revoked_at in D1 so every subsequent fetch returns HTTP 403.
 */
sessionsRouter.post('/sessions/:id/revoke', async (c) => {
  const sessionId = c.req.param('id');
  const now = Date.now();

  const res = await c.env.DB.prepare(
    `UPDATE share_sessions
     SET revoked_at = ?
     WHERE id = ? AND revoked_at IS NULL`
  )
    .bind(now, sessionId)
    .run();

  if (Number(res.meta.changes ?? 0) === 0) {
    const existing = await c.env.DB.prepare(
      `SELECT revoked_at FROM share_sessions WHERE id = ?`
    )
      .bind(sessionId)
      .first<Pick<ShareSessionRow, 'revoked_at'>>();

    if (!existing) {
      return c.json({ error: 'SESSION_NOT_FOUND' }, 404);
    }

    return c.json({
      sessionId,
      revoked: true,
      revokedAt: existing.revoked_at,
    });
  }

  await appendAuditEvent(c.env.DB, {
    sessionId,
    eventType: 'SESSION_REVOKED',
    actor: 'owner',
    payload: { revokedAt: now },
  });

  // Notify SQLite-backed Durable Object AFTER D1 commit (DB-first revoke)
  try {
    const doId = c.env.SESSION_ROOM.idFromName(`session:${sessionId}`);
    const stub = c.env.SESSION_ROOM.get(doId);
    await stub.fetch('https://session-room.internal/broadcast', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'REVOKE_NOW',
        sessionId,
        revokedAt: now,
      }),
    });
  } catch {
    // D1 is source of truth; subsequent HTTP fetches still return 403
  }

  return c.json({
    sessionId,
    revoked: true,
    revokedAt: now,
  });
});

/**
 * GET /api/sessions?ownerId=...
 * Returns real share sessions from D1 with computed status (active / expired / revoked).
 */
sessionsRouter.get('/sessions', async (c) => {
  const ownerId = c.req.query('ownerId')?.trim();
  if (!ownerId) {
    return c.json({ error: 'OWNER_ID_REQUIRED' }, 400);
  }

  const now = Date.now();
  const rows = await c.env.DB.prepare(
    `SELECT id, doc_id, owner_id, purpose, verifier_name, allowed_fields_json,
            max_views, views_used, expires_at, revoked_at, created_at
     FROM share_sessions
     WHERE owner_id = ?
     ORDER BY created_at DESC`
  )
    .bind(ownerId)
    .all<Omit<ShareSessionRow, 'token_hash' | 'predicate_json'>>();

  const sessions = (rows.results ?? []).map((row) => {
    const status: 'active' | 'expired' | 'revoked' =
      row.revoked_at !== null
        ? 'revoked'
        : now > row.expires_at
          ? 'expired'
          : 'active';

    return {
      id: row.id,
      docId: row.doc_id ?? '',
      docTitle: row.purpose,
      purposeLabel: row.purpose,
      verifierLabel: row.verifier_name,
      status,
      viewsUsed: row.views_used,
      maxViews: row.max_views,
      expiresAtLabel:
        status === 'revoked'
          ? 'Revoked'
          : status === 'expired'
            ? 'Expired'
            : new Date(row.expires_at).toLocaleString('en-IN'),
      fieldsShared: JSON.parse(row.allowed_fields_json) as string[],
      createdAt: row.created_at,
    };
  });

  return c.json({ sessions });
});

/**
 * GET /api/sessions/:id/receipt
 * Exports a DPDP Rule 3-aligned JSON Consent Receipt from D1.
 */
sessionsRouter.get('/sessions/:id/receipt', async (c) => {
  const sessionId = c.req.param('id');
  const row = await c.env.DB.prepare(
    `SELECT id, doc_id, owner_id, purpose, verifier_name, allowed_fields_json,
            max_views, views_used, expires_at, revoked_at, created_at
     FROM share_sessions
     WHERE id = ?`
  )
    .bind(sessionId)
    .first<Omit<ShareSessionRow, 'token_hash' | 'predicate_json'>>();

  if (!row) {
    return c.json({ error: 'SESSION_NOT_FOUND' }, 404);
  }

  return c.json({
    receiptVersion: 'dpdp-rule3-aligned-v1',
    sessionId: row.id,
    docId: row.doc_id,
    purpose: row.purpose,
    verifierName: row.verifier_name,
    fieldsDisclosed: JSON.parse(row.allowed_fields_json) as string[],
    viewsUsed: row.views_used,
    maxViews: row.max_views,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
  });
});

/**
 * GET /api/audit/verify
 * Re-computes and verifies the entire SHA-256 hash chain against chain_head.
 */
sessionsRouter.get('/audit/verify', async (c) => {
  const result = await verifyAuditChain(c.env.DB);
  return c.json(result, result.valid ? 200 : 409);
});
