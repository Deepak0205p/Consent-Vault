import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Hono } from 'hono';
import { sessionsRouter } from '../src/routes/sessions';
import { bytesToBase64Url, encodeJsonBase64Url } from '../src/crypto/sdJwt';
import type { Env } from '../src/types';
import { GENESIS_HASH } from '../src/services/auditChain';

const GOOGLE_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const TEST_PROJECT_ID = 'consentvault-test-project';
const TEST_KID = 'test-features-rs256-kid-1';

let signingKey: CryptoKey;
let publicJwk: JsonWebKey & { kid?: string };
const originalFetch = globalThis.fetch;

async function signTestFirebaseJwt(uid: string): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const headerB64 = encodeJsonBase64Url({ alg: 'RS256', typ: 'JWT', kid: TEST_KID });
  const payloadB64 = encodeJsonBase64Url({
    iss: `https://securetoken.google.com/${TEST_PROJECT_ID}`,
    aud: TEST_PROJECT_ID,
    sub: uid,
    iat: nowSec - 10,
    exp: nowSec + 3600,
  });
  const sigBuf = await crypto.subtle.sign(
    { name: 'RSASSA-PKCS1-v1_5' },
    signingKey,
    new TextEncoder().encode(`${headerB64}.${payloadB64}`)
  );
  return `${headerB64}.${payloadB64}.${bytesToBase64Url(new Uint8Array(sigBuf))}`;
}

beforeAll(async () => {
  const keyPair = (await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  )) as CryptoKeyPair;
  signingKey = keyPair.privateKey;
  publicJwk = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as JsonWebKey;
  publicJwk.kid = TEST_KID;

  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url === GOOGLE_JWK_URL) {
      return new Response(JSON.stringify({ keys: [publicJwk] }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }
    return originalFetch(input, init);
  });
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const app = new Hono<{ Bindings: Env }>();
app.route('/api', sessionsRouter);

interface MockSession {
  id: string;
  doc_id: string | null;
  token_hash: string;
  owner_id: string;
  purpose: string;
  verifier_name: string;
  allowed_fields_json: string;
  predicate_json: string | null;
  max_views: number;
  views_used: number;
  expires_at: number;
  revoked_at: number | null;
  created_at: number;
  approval_status: string | null;
  approval_requested_field: string | null;
  approval_decided_at: string | null;
}

interface MockAuditEvent {
  seq: number;
  event_id: string;
  session_id: string;
  event_type: string;
  actor: string;
  payload_json: string;
  prev_hash: string;
  event_hash: string;
  created_at: number;
}

function createMockEnv() {
  const sessions = new Map<string, MockSession>();
  const auditEvents: MockAuditEvent[] = [];
  let chainHead = { id: 1, last_seq: 0, last_hash: GENESIS_HASH, updated_at: 0 };
  const broadcasts: Array<{ name: string; body: unknown }> = [];

  const mockDb = {
    prepare(sql: string) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      return {
        args: [] as unknown[],
        bind(...args: unknown[]) {
          this.args = args;
          return this;
        },
        async run() {
          if (normalized.startsWith('INSERT INTO share_sessions')) {
            const [id, doc_id, token_hash, owner_id, purpose, verifier_name, allowed_fields_json, predicate_json, max_views, expires_at, created_at] = this.args as [
              string, string | null, string, string, string, string, string, string | null, number, number, number
            ];
            sessions.set(id, {
              id, doc_id, token_hash, owner_id, purpose, verifier_name,
              allowed_fields_json, predicate_json, max_views, views_used: 0,
              expires_at, revoked_at: null, created_at,
              approval_status: null, approval_requested_field: null, approval_decided_at: null,
            });
            return { meta: { changes: 1 } };
          }
          if (normalized.startsWith('UPDATE share_sessions SET views_used = views_used + 1')) {
            const [tokenHash, now] = this.args as [string, number];
            for (const s of sessions.values()) {
              if (s.token_hash === tokenHash && s.revoked_at === null && s.expires_at > now && s.views_used < s.max_views) {
                s.views_used += 1;
                return { meta: { changes: 1 } };
              }
            }
            return { meta: { changes: 0 } };
          }
          if (normalized.startsWith("UPDATE share_sessions SET approval_status = 'pending'")) {
            const [requestedField, id] = this.args as [string, string];
            const s = sessions.get(id);
            if (!s) return { meta: { changes: 0 } };
            s.approval_status = 'pending';
            s.approval_requested_field = requestedField;
            s.approval_decided_at = null;
            return { meta: { changes: 1 } };
          }
          if (normalized.startsWith('UPDATE share_sessions SET approval_status = ?, approval_decided_at = ?')) {
            const [status, decidedAt, id, ownerId] = this.args as [string, string, string, string];
            const s = sessions.get(id);
            if (!s || s.owner_id !== ownerId) return { meta: { changes: 0 } };
            s.approval_status = status;
            s.approval_decided_at = decidedAt;
            return { meta: { changes: 1 } };
          }
          if (normalized.startsWith('UPDATE share_sessions SET revoked_at = ? WHERE owner_id = ?')) {
            const [revokedAt, ownerId, now] = this.args as [number, string, number];
            let changes = 0;
            for (const s of sessions.values()) {
              if (s.owner_id === ownerId && s.revoked_at === null && s.expires_at > now) {
                s.revoked_at = revokedAt;
                changes++;
              }
            }
            return { meta: { changes } };
          }
          if (normalized.startsWith('INSERT INTO audit_events')) {
            const [event_id, session_id, event_type, actor, payload_json, prev_hash, event_hash, created_at] = this.args as [
              string, string, string, string, string, string, string, number
            ];
            auditEvents.push({
              seq: auditEvents.length + 1,
              event_id, session_id, event_type, actor, payload_json, prev_hash, event_hash, created_at,
            });
            return { meta: { changes: 1 } };
          }
          if (normalized.startsWith('UPDATE chain_head')) {
            const [event_id, last_hash, updated_at] = this.args as [string, string, number];
            const evt = auditEvents.find((e) => e.event_id === event_id);
            chainHead = { id: 1, last_seq: evt?.seq ?? chainHead.last_seq, last_hash, updated_at };
            return { meta: { changes: 1 } };
          }
          return { meta: { changes: 0 } };
        },
        async first() {
          if (normalized === 'SELECT 1') return { 1: 1 };
          if (normalized.includes('FROM chain_head')) return { ...chainHead };
          if (normalized.includes('FROM share_sessions WHERE token_hash = ?')) {
            const [tokenHash] = this.args as [string];
            for (const s of sessions.values()) {
              if (s.token_hash === tokenHash) return { ...s };
            }
            return null;
          }
          if (normalized.includes('FROM share_sessions WHERE id = ? AND owner_id = ?')) {
            const [id, ownerId] = this.args as [string, string];
            const s = sessions.get(id);
            return s && s.owner_id === ownerId ? { ...s } : null;
          }
          if (normalized.includes('FROM share_sessions WHERE id = ?')) {
            const [id] = this.args as [string];
            const s = sessions.get(id);
            return s ? { ...s } : null;
          }
          return null;
        },
        async all() {
          if (normalized.includes('FROM audit_events')) {
            return { results: auditEvents.map((e) => ({ ...e })) };
          }
          if (normalized.includes('FROM share_sessions WHERE owner_id = ? AND revoked_at IS NULL')) {
            const [ownerId, now] = this.args as [string, number];
            return {
              results: Array.from(sessions.values())
                .filter((s) => s.owner_id === ownerId && s.revoked_at === null && s.expires_at > now)
                .map((s) => ({ id: s.id })),
            };
          }
          if (normalized.includes('FROM share_sessions WHERE owner_id = ?')) {
            const [ownerId] = this.args as [string];
            return {
              results: Array.from(sessions.values())
                .filter((s) => s.owner_id === ownerId)
                .sort((a, b) => b.created_at - a.created_at)
                .map((s) => ({ ...s })),
            };
          }
          return { results: [] };
        },
      };
    },
    async batch(stmts: Array<{ run: () => Promise<unknown> }>) {
      const res = [];
      for (const s of stmts) res.push(await s.run());
      return res;
    },
  };

  const mockDO = {
    idFromName(name: string) {
      return name as unknown as DurableObjectId;
    },
    get(id: DurableObjectId) {
      return {
        async fetch(_url: string, init?: RequestInit) {
          broadcasts.push({
            name: String(id),
            body: init?.body ? JSON.parse(String(init.body)) : null,
          });
          return Response.json({ ok: true });
        },
      };
    },
  };

  return {
    env: {
      DB: mockDb as unknown as D1Database,
      SESSION_ROOM: mockDO as unknown as DurableObjectNamespace,
      FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
    } as Env,
    sessions,
    auditEvents,
    broadcasts,
  };
}

describe('ConsentVault 5 Differentiating Features', () => {
  it('Feature 2: request-approval -> approve_once and deny flow', async () => {
    const { env, broadcasts } = createMockEnv();
    const owner1Token = await signTestFirebaseJwt('owner-1');
    const otherOwnerToken = await signTestFirebaseJwt('other-owner');

    const createRes = await app.request('/api/sessions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner1Token}`,
      },
      body: JSON.stringify({
        purpose: 'internship',
        verifierName: 'Acme HR',
        allowedFields: ['name', 'cgpa'],
      }),
    }, env);
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { sessionId: string; shareToken: string };

    const reqRes = await app.request(`/api/v/${created.shareToken}/request-approval`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestedField: 'cgpa' }),
    }, env);
    expect(reqRes.status).toBe(200);
    const reqJson = (await reqRes.json()) as { approvalStatus: string; requestedField: string };
    expect(reqJson.approvalStatus).toBe('pending');
    expect(broadcasts.some((b) => (b.body as { type?: string })?.type === 'APPROVAL_REQUEST')).toBe(true);

    const approveRes = await app.request(`/api/sessions/${created.sessionId}/respond-approval`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner1Token}`,
      },
      body: JSON.stringify({ decision: 'approve_once' }),
    }, env);
    expect(approveRes.status).toBe(200);
    const approveJson = (await approveRes.json()) as { approvalStatus: string; unlockedField: string };
    expect(approveJson.approvalStatus).toBe('approved_once');
    expect(approveJson.unlockedField).toBe('cgpa');

    const crossOwnerRes = await app.request(`/api/sessions/${created.sessionId}/respond-approval`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${otherOwnerToken}`,
      },
      body: JSON.stringify({ decision: 'deny' }),
    }, env);
    expect(crossOwnerRes.status).toBe(404);
  });

  it('Feature 3: revoke-all flips all active sessions to HTTP 403', async () => {
    const { env } = createMockEnv();
    const panicToken = await signTestFirebaseJwt('owner-panic');

    const s1 = (await (await app.request('/api/sessions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${panicToken}`,
      },
      body: JSON.stringify({ purpose: 'internship', verifierName: 'V1', allowedFields: ['name'] }),
    }, env)).json()) as { shareToken: string };

    const s2 = (await (await app.request('/api/sessions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${panicToken}`,
      },
      body: JSON.stringify({ purpose: 'pg_room', verifierName: 'V2', allowedFields: ['name'] }),
    }, env)).json()) as { shareToken: string };

    const panicRes = await app.request('/api/sessions/revoke-all', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${panicToken}`,
      },
      body: JSON.stringify({}),
    }, env);
    expect(panicRes.status).toBe(200);
    const panicJson = (await panicRes.json()) as { revokedCount: number };
    expect(panicJson.revokedCount).toBe(2);

    const claim1 = await app.request(`/api/v/${s1.shareToken}/claim`, { method: 'POST' }, env);
    const claim2 = await app.request(`/api/v/${s2.shareToken}/claim`, { method: 'POST' }, env);
    expect(claim1.status).toBe(403);
    expect(claim2.status).toBe(403);
  });

  it('Feature 4: audit/trace returns match for owner and 404 for cross-owner', async () => {
    const { env } = createMockEnv();
    const traceToken = await signTestFirebaseJwt('owner-trace');
    const intruderToken = await signTestFirebaseJwt('intruder');

    const created = (await (await app.request('/api/sessions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${traceToken}`,
      },
      body: JSON.stringify({ purpose: 'hackathon', verifierName: 'Hacks', allowedFields: ['name'] }),
    }, env)).json()) as { shareToken: string };

    const claimJson = (await (await app.request(`/api/v/${created.shareToken}/claim`, {
      method: 'POST',
    }, env)).json()) as { watermarkCode: string };
    expect(claimJson.watermarkCode).toMatch(/^CV-[A-F0-9]{6}$/);

    const okRes = await app.request(`/api/audit/trace?code=${claimJson.watermarkCode}`, {
      headers: { Authorization: `Bearer ${traceToken}` },
    }, env);
    expect(okRes.status).toBe(200);
    const okJson = (await okRes.json()) as { found: boolean; verifierLabel: string };
    expect(okJson.found).toBe(true);
    expect(okJson.verifierLabel).toBe('Hacks');

    const crossRes = await app.request(`/api/audit/trace?code=${claimJson.watermarkCode}`, {
      headers: { Authorization: `Bearer ${intruderToken}` },
    }, env);
    expect(crossRes.status).toBe(404);
  });

  it('Feature 6: audit/verify detects intact chain & tamper, receipt includes DPDP Rule 3 fields', async () => {
    const { env, auditEvents } = createMockEnv();
    const r3Token = await signTestFirebaseJwt('owner-r3');

    const created = (await (await app.request('/api/sessions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${r3Token}`,
      },
      body: JSON.stringify({ purpose: 'internship', verifierName: 'DPDP Tester', allowedFields: ['name', 'cgpa'] }),
    }, env)).json()) as { sessionId: string };

    const receiptRes = await app.request(`/api/sessions/${created.sessionId}/receipt`, {
      headers: { Authorization: `Bearer ${r3Token}` },
    }, env);
    expect(receiptRes.status).toBe(200);
    const receipt = (await receiptRes.json()) as Record<string, unknown>;
    expect(receipt.receipt_id).toBeTruthy();
    expect(receipt.notice_version).toBe('dpdp-rule3-aligned-v1');
    expect(receipt.watermark_code).toMatch(/^CV-[A-F0-9]{6}$/);
    expect(Array.isArray(receipt.itemised_fields_disclosed)).toBe(true);
    expect(Array.isArray(receipt.fields_withheld)).toBe(true);

    const verifyOk = await app.request('/api/audit/verify', {}, env);
    expect(verifyOk.status).toBe(200);
    const verifyOkJson = (await verifyOk.json()) as { valid: boolean; checkedCount: number };
    expect(verifyOkJson.valid).toBe(true);
    expect(verifyOkJson.checkedCount).toBeGreaterThanOrEqual(1);

    // Tamper with payload
    auditEvents[0].payload_json = '{"tampered":true}';
    const verifyBad = await app.request('/api/audit/verify', {}, env);
    expect(verifyBad.status).toBe(409);
    const verifyBadJson = (await verifyBad.json()) as { valid: boolean; brokenAtSeq: number };
    expect(verifyBadJson.valid).toBe(false);
    expect(verifyBadJson.brokenAtSeq).toBe(1);
  });
});
