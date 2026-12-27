import { Hono } from 'hono';
import type { Context } from 'hono';
import type { Env, ShareSessionRow } from '../types';
import { bytesToBase64Url } from '../crypto/sdJwt';
import { checkPurposeFirewall } from '../services/firewall';
import { appendAuditEvent, sha256Hex, verifyAuditChain } from '../services/auditChain';
import { requireFirebaseAuth, type AuthVariables } from '../middleware/auth';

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

function deriveWatermarkCode(sessionId: string): string {
  const hex = sessionId.replace(/^ses_/, '').replace(/[^a-fA-F0-9]/g, '');
  return `CV-${hex.slice(0, 6).toUpperCase().padEnd(6, '0')}`;
}

const KNOWN_SENSITIVE_FIELDS = [
  'name',
  'roll_no',
  'institution',
  'degree',
  'cgpa',
  'dob',
  'phone',
  'email',
  'address',
  'id_number',
];

function computeWithheldFields(allowedFields: string[]): string[] {
  const allowedSet = new Set(allowedFields);
  return KNOWN_SENSITIVE_FIELDS.filter((f) => !allowedSet.has(f));
}

export const sessionsRouter = new Hono<{ Bindings: Env; Variables: AuthVariables }>();
sessionsRouter.use('/sessions', requireFirebaseAuth);
sessionsRouter.use('/sessions/*', requireFirebaseAuth);
sessionsRouter.use('/audit/trace', requireFirebaseAuth);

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

  const ownerId = c.get('authUid');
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

  const allowedFields = JSON.parse(session.allowed_fields_json) as string[];
  const withheldFields = computeWithheldFields(allowedFields);
  const watermarkCode = deriveWatermarkCode(session.id);

  return c.json({
    sessionId: session.id,
    watermarkCode,
    purpose: session.purpose,
    verifierName: session.verifier_name,
    allowedFields,
    disclosedFields: allowedFields,
    withheldFields,
    predicate: session.predicate_json ? JSON.parse(session.predicate_json) : null,
    viewsUsed: session.views_used,
    maxViews: session.max_views,
    expiresAt: session.expires_at,
    claimedAt: now,
  });
});

/**
 * POST /api/v/:token/request-approval
 * Feature 2: 2-Way live owner approval request on INCONCLUSIVE band result.
 */
sessionsRouter.post('/v/:token/request-approval', async (c) => {
  applyAntiLeakHeaders(c);
  const rawToken = c.req.param('token');
  const tokenHash = await sha256Hex(rawToken);
  const now = Date.now();

  let body: { requestedField?: string } = {};
  try {
    body = await c.req.json();
  } catch {
    body = {};
  }
  const requestedField = body.requestedField?.trim() || 'exact_value';

  const session = await c.env.DB.prepare(
    `SELECT id, owner_id, purpose, verifier_name, revoked_at, expires_at
     FROM share_sessions
     WHERE token_hash = ?`
  )
    .bind(tokenHash)
    .first<Pick<ShareSessionRow, 'id' | 'owner_id' | 'purpose' | 'verifier_name' | 'revoked_at' | 'expires_at'>>();

  if (!session) {
    return c.json({ error: 'SESSION_NOT_FOUND' }, 404);
  }
  if (session.revoked_at !== null) {
    return c.json({ error: 'SESSION_REVOKED' }, 403);
  }
  if (now > session.expires_at) {
    return c.json({ error: 'SESSION_EXPIRED' }, 410);
  }

  await c.env.DB.prepare(
    `UPDATE share_sessions
     SET approval_status = 'pending',
         approval_requested_field = ?,
         approval_decided_at = NULL
     WHERE id = ?`
  )
    .bind(requestedField, session.id)
    .run();

  await appendAuditEvent(c.env.DB, {
    sessionId: session.id,
    eventType: 'APPROVAL_REQUESTED',
    actor: session.verifier_name,
    payload: { requestedField, requestedAt: now },
  });

  try {
    const doId = c.env.SESSION_ROOM.idFromName(`owner:${session.owner_id}`);
    const stub = c.env.SESSION_ROOM.get(doId);
    await stub.fetch('https://session-room.internal/broadcast', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'APPROVAL_REQUEST',
        sessionId: session.id,
        verifierName: session.verifier_name,
        purpose: session.purpose,
        requestedField,
        ts: now,
      }),
    });
  } catch {
    // D1 already holds pending state
  }

  return c.json({
    ok: true,
    sessionId: session.id,
    approvalStatus: 'pending',
    requestedField,
  });
});

/**
 * POST /api/sessions/:id/respond-approval
 * Feature 2: Owner responds with "approve_once" or "deny".
 */
sessionsRouter.post('/sessions/:id/respond-approval', async (c) => {
  const sessionId = c.req.param('id');
  let body: { ownerId?: string; decision?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'INVALID_JSON' }, 400);
  }

  const ownerId = c.get('authUid');
  const decision = body.decision;
  if (decision !== 'approve_once' && decision !== 'deny') {
    return c.json({ error: 'INVALID_DECISION' }, 400);
  }

  const session = await c.env.DB.prepare(
    `SELECT id, owner_id, approval_requested_field, revoked_at
     FROM share_sessions
     WHERE id = ?`
  )
    .bind(sessionId)
    .first<Pick<ShareSessionRow, 'id' | 'owner_id' | 'approval_requested_field' | 'revoked_at'>>();

  if (!session || session.owner_id !== ownerId) {
    return c.json({ error: 'SESSION_NOT_FOUND' }, 404);
  }
  if (session.revoked_at !== null) {
    return c.json({ error: 'SESSION_REVOKED' }, 403);
  }

  const decidedAt = new Date().toISOString();
  const approvalStatus = decision === 'approve_once' ? 'approved_once' : 'denied';
  const requestedField = session.approval_requested_field ?? 'exact_value';

  await c.env.DB.prepare(
    `UPDATE share_sessions
     SET approval_status = ?,
         approval_decided_at = ?
     WHERE id = ? AND owner_id = ?`
  )
    .bind(approvalStatus, decidedAt, sessionId, ownerId)
    .run();

  await appendAuditEvent(c.env.DB, {
    sessionId,
    eventType: 'APPROVAL_DECIDED',
    actor: ownerId,
    payload: {
      decision,
      approvalStatus,
      unlockedField: decision === 'approve_once' ? requestedField : null,
      decidedAt,
    },
  });

  try {
    const doId = c.env.SESSION_ROOM.idFromName(`session:${sessionId}`);
    const stub = c.env.SESSION_ROOM.get(doId);
    await stub.fetch('https://session-room.internal/broadcast', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'APPROVAL_RESULT',
        sessionId,
        decision,
        approvalStatus,
        unlockedField: decision === 'approve_once' ? requestedField : null,
        decidedAt,
      }),
    });
  } catch {
    // D1 is source of truth
  }

  return c.json({
    ok: true,
    sessionId,
    decision,
    approvalStatus,
    unlockedField: decision === 'approve_once' ? requestedField : null,
    decidedAt,
  });
});

/**
 * POST /api/sessions/revoke-all
 * Feature 3: Panic Revoke All — atomically revokes all active sessions for owner in D1 first,
 * appends PANIC_REVOKE_ALL audit event, then fans out REVOKE_NOW over DO WS in parallel.
 */
sessionsRouter.post('/sessions/revoke-all', async (c) => {
  let body: { ownerId?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'INVALID_JSON' }, 400);
  }

  const ownerId = c.get('authUid');

  const now = Date.now();
  const activeRows = await c.env.DB.prepare(
    `SELECT id FROM share_sessions
     WHERE owner_id = ? AND revoked_at IS NULL AND expires_at > ?`
  )
    .bind(ownerId, now)
    .all<{ id: string }>();

  const sessionIds = (activeRows.results ?? []).map((r) => r.id);

  if (sessionIds.length === 0) {
    return c.json({ revokedCount: 0, sessionIds: [] });
  }

  await c.env.DB.prepare(
    `UPDATE share_sessions
     SET revoked_at = ?
     WHERE owner_id = ? AND revoked_at IS NULL AND expires_at > ?`
  )
    .bind(now, ownerId, now)
    .run();

  await appendAuditEvent(c.env.DB, {
    sessionId: `panic:${ownerId}`,
    eventType: 'PANIC_REVOKE_ALL',
    actor: ownerId,
    payload: { revokedCount: sessionIds.length, sessionIds, revokedAt: now },
  });

  await Promise.allSettled(
    sessionIds.map(async (sessionId) => {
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
    })
  );

  return c.json({
    revokedCount: sessionIds.length,
    sessionIds,
    revokedAt: now,
  });
});

/**
 * POST /api/sessions/:id/revoke
 * DB-first revoke: writes revoked_at in D1 so every subsequent fetch returns HTTP 403.
 */
sessionsRouter.post('/sessions/:id/revoke', async (c) => {
  const sessionId = c.req.param('id');
  const ownerId = c.get('authUid');
  const now = Date.now();

  const res = await c.env.DB.prepare(
    `UPDATE share_sessions
     SET revoked_at = ?
     WHERE id = ? AND owner_id = ? AND revoked_at IS NULL`
  )
    .bind(now, sessionId, ownerId)
    .run();

  if (Number(res.meta.changes ?? 0) === 0) {
    const existing = await c.env.DB.prepare(
      `SELECT revoked_at FROM share_sessions WHERE id = ? AND owner_id = ?`
    )
      .bind(sessionId, ownerId)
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
    actor: ownerId,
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
  const ownerId = c.get('authUid');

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
 * GET /api/sessions/:id/receipt?ownerId=...
 * Exports a DPDP Rule 3-aligned JSON Consent Receipt from D1.
 */
sessionsRouter.get('/sessions/:id/receipt', async (c) => {
  const sessionId = c.req.param('id');
  const ownerId = c.get('authUid');

  const row = await c.env.DB.prepare(
    `SELECT id, doc_id, owner_id, purpose, verifier_name, allowed_fields_json,
            max_views, views_used, expires_at, revoked_at, created_at
     FROM share_sessions
     WHERE id = ? AND owner_id = ?`
  )
    .bind(sessionId, ownerId)
    .first<Omit<ShareSessionRow, 'token_hash' | 'predicate_json'>>();

  if (!row) {
    return c.json({ error: 'SESSION_NOT_FOUND' }, 404);
  }

  const head = await c.env.DB.prepare(
    'SELECT last_hash FROM chain_head WHERE id = 1'
  ).first<{ last_hash: string }>();

  const disclosed = JSON.parse(row.allowed_fields_json) as string[];
  const withheld = computeWithheldFields(disclosed);
  const watermarkCode = deriveWatermarkCode(row.id);

  return c.json({
    receipt_id: `rcpt_${row.id}`,
    notice_version: 'dpdp-rule3-aligned-v1',
    issued_at: new Date(row.created_at).toISOString(),
    expires_at: new Date(row.expires_at).toISOString(),
    revoked_at: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
    recipient_verifier: row.verifier_name,
    specified_purpose: row.purpose,
    itemised_fields_disclosed: disclosed,
    fields_withheld: withheld,
    qr_sanitized: true,
    watermark_code: watermarkCode,
    withdrawal_link: `/dashboard?revoke=${encodeURIComponent(row.id)}`,
    rights_exercise_link: '/dashboard?tab=profile',
    dpb_complaint_link: 'https://www.meity.gov.in/data-protection-framework',
    audit_head_hash: head?.last_hash ?? '0'.repeat(64),
    // Backwards-compatible camelCase aliases
    receiptVersion: 'dpdp-rule3-aligned-v1',
    sessionId: row.id,
    docId: row.doc_id,
    purpose: row.purpose,
    verifierName: row.verifier_name,
    fieldsDisclosed: disclosed,
    viewsUsed: row.views_used,
    maxViews: row.max_views,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
  });
});

/**
 * GET /api/audit/trace?code=CV-XXXXXX&ownerId=...
 * Feature 4: Leak Tracer — owner-scoped deterministic watermark code lookup.
 */
sessionsRouter.get('/audit/trace', async (c) => {
  const code = (c.req.query('code') ?? '').trim().toUpperCase();
  const ownerId = c.get('authUid');

  if (!code) {
    return c.json({ found: false, error: 'CODE_REQUIRED' }, 400);
  }

  const rows = await c.env.DB.prepare(
    `SELECT id, doc_id, owner_id, purpose, verifier_name,
            max_views, views_used, expires_at, revoked_at, created_at
     FROM share_sessions
     WHERE owner_id = ?
     ORDER BY created_at DESC`
  )
    .bind(ownerId)
    .all<Omit<ShareSessionRow, 'token_hash' | 'predicate_json' | 'allowed_fields_json'>>();

  const now = Date.now();
  const match = (rows.results ?? []).find(
    (r) => deriveWatermarkCode(r.id) === code
  );

  if (!match) {
    return c.json({ found: false, error: 'SESSION_NOT_FOUND' }, 404);
  }

  const head = await c.env.DB.prepare(
    'SELECT last_hash FROM chain_head WHERE id = 1'
  ).first<{ last_hash: string }>();

  const status: 'active' | 'expired' | 'revoked' =
    match.revoked_at !== null
      ? 'revoked'
      : now > match.expires_at
        ? 'expired'
        : 'active';

  return c.json({
    found: true,
    watermarkCode: code,
    docTitle: match.purpose,
    verifierLabel: match.verifier_name,
    purposeLabel: match.purpose,
    status,
    viewsUsed: match.views_used,
    maxViews: match.max_views,
    createdAt: match.created_at,
    lastViewedAt: match.views_used > 0 ? match.created_at : null,
    revokedAt: match.revoked_at,
    auditHeadHash: head?.last_hash ?? '0'.repeat(64),
  });
});

/**
 * GET /api/audit/verify
 * Re-computes and verifies the entire SHA-256 hash chain against chain_head.
 */
sessionsRouter.get('/audit/verify', async (c) => {
  const result = await verifyAuditChain(c.env.DB);
  return c.json(
    {
      ...result,
      checkedCount: result.totalEvents,
    },
    result.valid ? 200 : 409
  );
});
