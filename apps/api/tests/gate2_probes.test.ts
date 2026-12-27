import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Hono } from 'hono';
import { vaultRouter, ensureVaultSchemaAndAddresses } from '../src/routes/vault';
import { issuerRouter } from '../src/routes/issuer';
import { bytesToBase64Url, encodeJsonBase64Url } from '../src/crypto/sdJwt';
import type { Env } from '../src/types';

const GOOGLE_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const TEST_PROJECT_ID = 'consentvault-probe-project';
const TEST_KID = 'probe-rs256-kid';
const TEST_KEK = 'probe-vault-kek-2026';

let signingKey: CryptoKey;
let publicJwk: JsonWebKey & { kid?: string };
const originalFetch = globalThis.fetch;

async function signJwt(uid: string, opts?: { expOffset?: number; aud?: string }): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const headerB64 = encodeJsonBase64Url({ alg: 'RS256', typ: 'JWT', kid: TEST_KID });
  const payloadB64 = encodeJsonBase64Url({
    iss: `https://securetoken.google.com/${TEST_PROJECT_ID}`,
    aud: opts?.aud ?? TEST_PROJECT_ID,
    sub: uid,
    iat: nowSec - 10,
    exp: nowSec + (opts?.expOffset ?? 3600),
  });
  const sigBuf = await crypto.subtle.sign(
    { name: 'RSASSA-PKCS1-v1_5' },
    signingKey,
    new TextEncoder().encode(`${headerB64}.${payloadB64}`)
  );
  return `${headerB64}.${payloadB64}.${bytesToBase64Url(new Uint8Array(sigBuf))}`;
}

beforeAll(async () => {
  const kp = (await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  )) as CryptoKeyPair;
  signingKey = kp.privateKey;
  publicJwk = (await crypto.subtle.exportKey('jwk', kp.publicKey)) as JsonWebKey;
  publicJwk.kid = TEST_KID;

  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url === GOOGLE_JWK_URL) {
      return new Response(JSON.stringify({ keys: [publicJwk] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
      });
    }
    return originalFetch(input, init);
  });
});

afterAll(() => {
  vi.unstubAllGlobals();
});

function createProbeEnv(vaultKek?: string) {
  const accounts = new Map<string, { owner_id: string; account_address: string; created_at: number }>();
  const documents = new Map<string, Record<string, unknown>>();
  const sessions = new Map<string, { id: string; doc_id: string | null; revoked_at: number | null }>();
  const docColumns = new Set<string>([
    'id', 'owner_id', 'doc_type', 'title', 'ciphertext_b64', 'nonce_b64', 'aad',
    'sd_jwt', 'issuer_jwk_json', 'created_at',
  ]);
  const updateCounts: Record<string, number> = {};

  const execStmt = async (sql: string, args: unknown[]) => {
    const norm = sql.replace(/\s+/g, ' ').trim();
    const upper = norm.toUpperCase();
    if (upper.startsWith('ALTER TABLE VAULT_DOCUMENTS ADD COLUMN')) {
      const m = /ADD COLUMN\s+([a-zA-Z0-9_]+)/i.exec(norm);
      if (m) {
        if (docColumns.has(m[1])) throw new Error('duplicate column name');
        docColumns.add(m[1]);
      }
      return { meta: { changes: 0 } };
    }
    if (upper.startsWith('INSERT OR IGNORE INTO VAULT_ACCOUNTS')) {
      const [owner_id, account_address, created_at] = args as [string, string, number];
      if (!accounts.has(owner_id)) {
        accounts.set(owner_id, { owner_id, account_address, created_at });
        return { meta: { changes: 1 } };
      }
      return { meta: { changes: 0 } };
    }
    if (upper.startsWith('INSERT INTO VAULT_DOCUMENTS')) {
      const colMatch = /INSERT INTO VAULT_DOCUMENTS\s*\(([^)]+)\)/i.exec(norm);
      const cols = colMatch ? colMatch[1].split(',').map((c) => c.trim()) : [];
      const valMatch = /VALUES\s*\(([^)]+)\)/i.exec(norm);
      const valTokens = valMatch ? valMatch[1].split(',').map((v) => v.trim()) : [];
      let argIdx = 0;
      const rec: Record<string, unknown> = {};
      cols.forEach((col, i) => {
        const tok = valTokens[i] ?? '?';
        rec[col] = tok === '?' ? args[argIdx++] : tok.toUpperCase() === 'NULL' ? null : tok;
      });
      documents.set(String(rec.id), rec);
      return { meta: { changes: 1 } };
    }
    if (upper.startsWith('UPDATE VAULT_DOCUMENTS SET DOC_ADDRESS = ?')) {
      await new Promise((r) => setTimeout(r, 5));
      const [doc_address, id, ownerId] = args as [string, string, string];
      const doc = documents.get(id);
      if (doc && doc.owner_id === ownerId && (!doc.doc_address || doc.doc_address === '')) {
        doc.doc_address = doc_address;
        updateCounts[id] = (updateCounts[id] ?? 0) + 1;
        return { meta: { changes: 1 } };
      }
      return { meta: { changes: 0 } };
    }
    if (upper.startsWith('UPDATE SHARE_SESSIONS SET REVOKED_AT = ?')) {
      const [revokedAt, docId] = args as [number, string];
      let changes = 0;
      for (const s of sessions.values()) {
        if (s.doc_id === docId && s.revoked_at === null) {
          s.revoked_at = revokedAt;
          changes++;
        }
      }
      return { meta: { changes } };
    }
    if (upper.startsWith('DELETE FROM VAULT_DOCUMENTS')) {
      const [id, ownerId] = args as [string, string];
      const doc = documents.get(id);
      if (doc && doc.owner_id === ownerId) {
        documents.delete(id);
        return { meta: { changes: 1 } };
      }
      return { meta: { changes: 0 } };
    }
    return { meta: { changes: 0 } };
  };

  const db = {
    prepare(sql: string) {
      const norm = sql.replace(/\s+/g, ' ').trim();
      const upper = norm.toUpperCase();
      return {
        args: [] as unknown[],
        bind(...args: unknown[]) {
          this.args = args;
          return this;
        },
        async run() {
          return execStmt(norm, this.args);
        },
        async first() {
          if (upper.includes('FROM VAULT_ACCOUNTS') && upper.includes('WHERE OWNER_ID = ?')) {
            return accounts.get(String(this.args[0])) ?? null;
          }
          if (upper.includes('FROM VAULT_DOCUMENTS') && upper.includes('JOIN VAULT_ACCOUNTS')) {
            const [acctAddr, docAddr] = this.args as [string, string];
            const acct = Array.from(accounts.values()).find((a) => a.account_address === acctAddr);
            const doc = Array.from(documents.values()).find((d) => d.doc_address === docAddr);
            if (acct && doc && doc.owner_id === acct.owner_id) return { ...doc };
            return null;
          }
          if (upper.includes('FROM VAULT_DOCUMENTS') && upper.includes('WHERE ID = ? AND OWNER_ID = ?')) {
            const [id, ownerId] = this.args as [string, string];
            const d = documents.get(id);
            return d && d.owner_id === ownerId ? { ...d } : null;
          }
          return null;
        },
        async all() {
          if (upper.startsWith('PRAGMA TABLE_INFO(VAULT_DOCUMENTS)')) {
            return { results: Array.from(docColumns).map((name) => ({ name })) };
          }
          if (upper.includes('FROM VAULT_DOCUMENTS') && upper.includes('DOC_ADDRESS IS NULL')) {
            const [ownerId] = this.args as [string];
            return {
              results: Array.from(documents.values()).filter(
                (d) => d.owner_id === ownerId && (!d.doc_address || d.doc_address === '')
              ),
            };
          }
          if (upper.includes('FROM VAULT_DOCUMENTS') && upper.includes('WHERE OWNER_ID = ?')) {
            const [ownerId] = this.args as [string];
            return {
              results: Array.from(documents.values())
                .filter((d) => d.owner_id === ownerId)
                .sort((a, b) => Number(b.created_at) - Number(a.created_at)),
            };
          }
          return { results: [] };
        },
      };
    },
    async batch(stmts: Array<{ run: () => Promise<unknown> }>) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
  } as unknown as D1Database;

  const app = new Hono<{ Bindings: Env }>();
  app.route('/api', vaultRouter);
  app.route('/api', issuerRouter);

  const env: Env = {
    DB: db,
    SESSION_ROOM: {} as DurableObjectNamespace,
    FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
    VAULT_KEK: vaultKek,
  };

  return { app, env, db, accounts, documents, sessions, docColumns, updateCounts };
}

describe('Gate 2 Adversarial Backend Probes', () => {
  it('blocks malformed, traversal, SQLi, null-byte, and out-of-bounds addresses with 404 and zero stack traces', async () => {
    const { app, env } = createProbeEnv(TEST_KEK);
    const token = await signJwt('user-a');

    const badAddresses = [
      'short.short',
      'a'.repeat(12) + '.' + 'b'.repeat(11),
      'a'.repeat(65) + '.' + 'b'.repeat(16),
      'validPrefix123.validSuffix123.extraDot1234',
      '..%2F..%2Fetc%2Fpasswd',
      "abc123456789.' OR 1=1 --",
      'abc123456789.def123456789%00',
      'abc123456789/def123456789',
      'αβγδεζηθικλμ.νξοπρστυφχψω',
      'acct1234567890.doc1234567890%20UNION%20SELECT',
    ];

    for (const bad of badAddresses) {
      for (const method of ['GET', 'DELETE'] as const) {
        const res = await app.request(
          `/api/vault/by-address/${bad}`,
          { method, headers: { Authorization: `Bearer ${token}` } },
          env
        );
        expect(res.status, `${method} ${bad}`).toBe(404);
        const body = await res.text();
        expect(body).not.toMatch(/Error:|at\s+\w+\s*\(|SELECT|FROM|sqlite/i);
      }
    }
  });

  it('rejects missing, malformed, expired, and wrong-audience auth tokens with 401', async () => {
    const { app, env } = createProbeEnv(TEST_KEK);
    const validAddr = 'abcdefghijkl.mnopqrstuvwx';
    const expiredJwt = await signJwt('user-a', { expOffset: -60 });
    const wrongAudJwt = await signJwt('user-a', { aud: 'other-project' });

    const authVariants = [
      undefined,
      '',
      'Bearer ',
      'Basic dXNlcjpwYXNz',
      'Bearer not.a.jwt',
      `Bearer ${expiredJwt}`,
      `Bearer ${wrongAudJwt}`,
    ];

    for (const auth of authVariants) {
      const headers: Record<string, string> = auth !== undefined ? { Authorization: auth } : {};
      const getRes = await app.request(`/api/vault/by-address/${validAddr}`, { headers }, env);
      expect(getRes.status).toBe(401);
      const delRes = await app.request(`/api/vault/by-address/${validAddr}`, { method: 'DELETE', headers }, env);
      expect(delRes.status).toBe(401);
    }
  });

  it('enforces strict 403 cross-account rejection with zero leaked title/fields/bytes on both GET and DELETE', async () => {
    const { app, env } = createProbeEnv(TEST_KEK);
    const alice = await signJwt('alice');
    const bob = await signJwt('bob');

    const secretBytes = btoa('TOP_SECRET_FILE_BYTES_12345');
    const postRes = await app.request(
      '/api/vault/documents',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice}` },
        body: JSON.stringify({
          title: 'ULTRA_SECRET_TITLE',
          docType: 'transfer_certificate',
          fileName: 'secret_tc.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 999,
          scanBase64: secretBytes,
          extractedFields: { fullName: 'SECRET_STUDENT_NAME', tcNumber: 'TC-999-SECRET' },
        }),
      },
      env
    );
    expect(postRes.status).toBe(201);
    const created = (await postRes.json()) as { viewerAddress: string };

    const getRes = await app.request(
      `/api/vault/by-address/${created.viewerAddress}`,
      { headers: { Authorization: `Bearer ${bob}` } },
      env
    );
    expect(getRes.status).toBe(403);
    const getBody = await getRes.text();
    expect(getBody).not.toContain('ULTRA_SECRET_TITLE');
    expect(getBody).not.toContain('SECRET_STUDENT_NAME');
    expect(getBody).not.toContain('TC-999-SECRET');
    expect(getBody).not.toContain(secretBytes);
    expect(getBody).not.toContain('secret_tc.pdf');

    const delRes = await app.request(
      `/api/vault/by-address/${created.viewerAddress}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${bob}` } },
      env
    );
    expect(delRes.status).toBe(403);
    const delBody = await delRes.text();
    expect(delBody).not.toContain('ULTRA_SECRET_TITLE');

    const aliceGet = await app.request(
      `/api/vault/by-address/${created.viewerAddress}`,
      { headers: { Authorization: `Bearer ${alice}` } },
      env
    );
    expect(aliceGet.status).toBe(200);
  });

  it('handles 10 concurrent ensureVaultSchemaAndAddresses calls idempotently without overwriting existing addresses', async () => {
    const { db, documents, accounts, updateCounts } = createProbeEnv(TEST_KEK);
    const owner = 'concurrent-owner';

    documents.set('doc_existing', {
      id: 'doc_existing',
      owner_id: owner,
      doc_type: 'id_card',
      title: 'Existing ID',
      ciphertext_b64: 'x',
      nonce_b64: 'y',
      aad: 'z',
      sd_jwt: null,
      issuer_jwk_json: null,
      doc_address: 'PRESERVED_DOC_ADDR_1234',
      wrapped_key_b64: null,
      file_name: 'id.png',
      mime_type: 'image/png',
      size_bytes: 100,
      created_at: 1700000000000,
    });

    documents.set('doc_legacy', {
      id: 'doc_legacy',
      owner_id: owner,
      doc_type: 'marksheet',
      title: 'Legacy Marksheet',
      ciphertext_b64: 'x',
      nonce_b64: 'y',
      aad: 'z',
      sd_jwt: null,
      issuer_jwk_json: null,
      doc_address: null,
      wrapped_key_b64: null,
      file_name: null,
      mime_type: null,
      size_bytes: null,
      created_at: 1700000000001,
    });

    const addrs = await Promise.all(
      Array.from({ length: 10 }, () => ensureVaultSchemaAndAddresses(db, owner))
    );

    expect(new Set(addrs).size).toBe(1);
    expect(accounts.get(owner)?.account_address).toBe(addrs[0]);
    expect(documents.get('doc_existing')?.doc_address).toBe('PRESERVED_DOC_ADDR_1234');
    expect(updateCounts['doc_existing']).toBeUndefined();
    expect(documents.get('doc_legacy')?.doc_address).toMatch(/^[A-Za-z0-9_-]{12,64}$/);
    expect(updateCounts['doc_legacy']).toBe(1);
  });

  it('exposes sdJwt claims with payloadDecryptable: false when VAULT_KEK rotates or wrapped_key_b64 is NULL', async () => {
    const { app, env, documents } = createProbeEnv(TEST_KEK);
    const token = await signJwt('sd-owner');

    const signRes = await app.request(
      '/api/issuer/sign',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          fullName: 'Probe Student',
          institution: 'RGPV Probe',
          rollNo: '0101CS99',
          cgpaMinScaled: 0,
          cgpaMaxScaled: 100,
        }),
      },
      env
    );
    expect(signRes.status).toBe(201);
    const signed = (await signRes.json()) as { docId: string; viewerAddress: string };

    const rotatedEnv: Env = { ...env, VAULT_KEK: 'completely-different-kek' };
    const res1 = await app.request(
      `/api/vault/by-address/${signed.viewerAddress}`,
      { headers: { Authorization: `Bearer ${token}` } },
      rotatedEnv
    );
    expect(res1.status).toBe(200);
    const json1 = (await res1.json()) as {
      payloadDecryptable: boolean;
      sdJwt: string | null;
      extractedFields: Record<string, string>;
      textContent: string | null;
    };
    expect(json1.payloadDecryptable).toBe(false);
    expect(json1.sdJwt).toBeTruthy();
    expect(json1.extractedFields.fullName).toBe('Probe Student');
    expect(json1.extractedFields.cgpaBand).toBe('0.0–10.0');
    expect(json1.textContent).toContain('Probe Student');

    const row = documents.get(signed.docId)!;
    row.wrapped_key_b64 = null;
    const res2 = await app.request(
      `/api/vault/by-address/${signed.viewerAddress}`,
      { headers: { Authorization: `Bearer ${token}` } },
      env
    );
    expect(res2.status).toBe(200);
    const json2 = (await res2.json()) as typeof json1;
    expect(json2.payloadDecryptable).toBe(false);
    expect(json2.sdJwt).toBeTruthy();
    expect(json2.extractedFields.fullName).toBe('Probe Student');

    row.wrapped_key_b64 = 'v1:badiv.badcipher';
    const res3 = await app.request(
      `/api/vault/by-address/${signed.viewerAddress}`,
      { headers: { Authorization: `Bearer ${token}` } },
      env
    );
    expect(res3.status).toBe(200);
    const json3 = (await res3.json()) as typeof json1;
    expect(json3.payloadDecryptable).toBe(false);
  });
});
