import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Hono } from 'hono';
import { vaultRouter } from '../src/routes/vault';
import { issuerRouter } from '../src/routes/issuer';
import { bytesToBase64Url, encodeJsonBase64Url } from '../src/crypto/sdJwt';
import {
  decryptVaultPayload,
  encryptVaultPayload,
  generateVaultKey,
  unwrapVaultKey,
  wrapVaultKey,
} from '../src/crypto/vaultCrypto';
import type { Env } from '../src/types';

const GOOGLE_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const TEST_PROJECT_ID = 'consentvault-test-project';
const TEST_KID = 'test-vault-addr-rs256-kid-1';
const TEST_KEK = 'test-vault-kek-secret-material-2026';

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

interface MockVaultAccount {
  owner_id: string;
  account_address: string;
  created_at: number;
}

interface MockVaultDocument {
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
  doc_address: string | null;
  wrapped_key_b64: string | null;
  file_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
}

interface MockShareSession {
  id: string;
  doc_id: string | null;
  revoked_at: number | null;
}

function createMockVaultEnv(vaultKek?: string) {
  const accounts = new Map<string, MockVaultAccount>();
  const documents = new Map<string, MockVaultDocument>();
  const sessions = new Map<string, MockShareSession>();
  const docColumns = new Set<string>([
    'id',
    'owner_id',
    'doc_type',
    'title',
    'ciphertext_b64',
    'nonce_b64',
    'aad',
    'sd_jwt',
    'issuer_jwk_json',
    'created_at',
    'doc_address',
    'wrapped_key_b64',
    'file_name',
    'mime_type',
    'size_bytes',
  ]);

  const executeStatement = async (sql: string, args: unknown[]) => {
    const normalized = sql.replace(/\s+/g, ' ').trim();
    const upper = normalized.toUpperCase();

    if (upper.startsWith('CREATE TABLE') || upper.startsWith('CREATE UNIQUE INDEX') || upper.startsWith('CREATE INDEX')) {
      return { meta: { changes: 0 } };
    }
    if (upper.startsWith('ALTER TABLE VAULT_DOCUMENTS ADD COLUMN')) {
      const m = /ADD COLUMN\s+([a-zA-Z0-9_]+)/i.exec(normalized);
      if (m) docColumns.add(m[1]);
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
    if (upper.startsWith('INSERT INTO VAULT_ACCOUNTS')) {
      const [owner_id, account_address, created_at] = args as [string, string, number];
      accounts.set(owner_id, { owner_id, account_address, created_at });
      return { meta: { changes: 1 } };
    }
    if (upper.startsWith('INSERT INTO VAULT_DOCUMENTS')) {
      const colMatch = /INSERT INTO VAULT_DOCUMENTS\s*\(([^)]+)\)/i.exec(normalized);
      const cols = colMatch
        ? colMatch[1].split(',').map((c) => c.trim())
        : [
            'id',
            'owner_id',
            'doc_type',
            'title',
            'ciphertext_b64',
            'nonce_b64',
            'aad',
            'sd_jwt',
            'issuer_jwk_json',
            'created_at',
          ];

      // Resolve placeholders & literals from VALUES (...)
      const valMatch = /VALUES\s*\(([^)]+)\)/i.exec(normalized);
      const valTokens = valMatch ? valMatch[1].split(',').map((v) => v.trim()) : [];
      let argIdx = 0;
      const record: Record<string, unknown> = {
        doc_address: null,
        wrapped_key_b64: null,
        file_name: null,
        mime_type: null,
        size_bytes: null,
      };
      cols.forEach((col, i) => {
        const tok = valTokens[i] ?? '?';
        if (tok === '?') {
          record[col] = args[argIdx++];
        } else if (tok.toUpperCase() === 'NULL') {
          record[col] = null;
        } else if (/^-?\d+$/.test(tok)) {
          record[col] = Number(tok);
        } else {
          record[col] = tok.replace(/^'|'$/g, '');
        }
      });

      const doc = record as unknown as MockVaultDocument;
      documents.set(doc.id, doc);
      return { meta: { changes: 1 } };
    }
    if (upper.startsWith('UPDATE VAULT_DOCUMENTS SET DOC_ADDRESS = ?')) {
      const [doc_address, id] = args as [string, string];
      const doc = documents.get(id);
      if (doc && (!upper.includes('DOC_ADDRESS IS NULL') || !doc.doc_address)) {
        doc.doc_address = doc_address;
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
      if (doc && (!ownerId || doc.owner_id === ownerId)) {
        documents.delete(id);
        return { meta: { changes: 1 } };
      }
      return { meta: { changes: 0 } };
    }
    return { meta: { changes: 0 } };
  };

  const mockDb = {
    async exec(_sql: string) {
      return { count: 1, duration: 0 };
    },
    prepare(sql: string) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      const upper = normalized.toUpperCase();
      return {
        args: [] as unknown[],
        bind(...args: unknown[]) {
          this.args = args;
          return this;
        },
        async run() {
          return executeStatement(normalized, this.args);
        },
        async first() {
          if (upper.includes('FROM VAULT_ACCOUNTS') && !upper.includes('JOIN')) {
            if (upper.includes('WHERE OWNER_ID = ?')) {
              const [ownerId] = this.args as [string];
              return accounts.get(ownerId) ?? null;
            }
            if (upper.includes('WHERE ACCOUNT_ADDRESS = ?')) {
              const [acctAddr] = this.args as [string];
              for (const a of accounts.values()) {
                if (a.account_address === acctAddr) return { ...a };
              }
              return null;
            }
          }
          if (upper.includes('FROM VAULT_DOCUMENTS') && upper.includes('JOIN VAULT_ACCOUNTS')) {
            const [arg1, arg2] = this.args as [string, string];
            const acctMatch = Array.from(accounts.values()).find(
              (a) => a.account_address === arg1 || a.account_address === arg2
            );
            const docMatch = Array.from(documents.values()).find(
              (d) => d.doc_address === arg2 || d.doc_address === arg1
            );
            if (acctMatch && docMatch && docMatch.owner_id === acctMatch.owner_id) {
              return { ...docMatch, account_address: acctMatch.account_address };
            }
            return null;
          }
          if (upper.includes('FROM VAULT_DOCUMENTS')) {
            if (upper.includes('WHERE DOC_ADDRESS = ?') && !upper.includes('OWNER_ID')) {
              const [docAddr] = this.args as [string];
              for (const d of documents.values()) {
                if (d.doc_address === docAddr) return { ...d };
              }
              return null;
            }
            if (upper.includes('WHERE ID = ? AND OWNER_ID = ?')) {
              const [id, ownerId] = this.args as [string, string];
              const d = documents.get(id);
              return d && d.owner_id === ownerId ? { ...d } : null;
            }
            if (upper.includes('WHERE ID = ?')) {
              const [id] = this.args as [string];
              const d = documents.get(id);
              return d ? { ...d } : null;
            }
            if (upper.includes('WHERE OWNER_ID = ? AND DOC_ADDRESS = ?')) {
              const [ownerId, docAddr] = this.args as [string, string];
              for (const d of documents.values()) {
                if (d.owner_id === ownerId && d.doc_address === docAddr) return { ...d };
              }
              return null;
            }
          }
          return null;
        },
        async all() {
          if (upper.startsWith('PRAGMA TABLE_INFO(VAULT_DOCUMENTS)')) {
            return {
              results: Array.from(docColumns).map((name) => ({ name })),
            };
          }
          if (upper.includes('FROM VAULT_DOCUMENTS')) {
            if (upper.includes('DOC_ADDRESS IS NULL')) {
              const [ownerId] = this.args as [string];
              return {
                results: Array.from(documents.values())
                  .filter((d) => d.owner_id === ownerId && (!d.doc_address || d.doc_address === ''))
                  .map((d) => ({ ...d })),
              };
            }
            if (upper.includes('WHERE OWNER_ID = ?') || upper.includes('WHERE D.OWNER_ID = ?')) {
              const [ownerId] = this.args as [string];
              const acct = accounts.get(ownerId);
              return {
                results: Array.from(documents.values())
                  .filter((d) => d.owner_id === ownerId)
                  .sort((a, b) => b.created_at - a.created_at)
                  .map((d) => ({
                    ...d,
                    account_address: acct?.account_address ?? null,
                  })),
              };
            }
          }
          return { results: [] };
        },
      };
    },
    async batch(stmts: Array<{ run: () => Promise<unknown> }>) {
      const results = [];
      for (const s of stmts) results.push(await s.run());
      return results;
    },
  };

  const app = new Hono<{ Bindings: Env }>();
  app.route('/api', vaultRouter);
  app.route('/api', issuerRouter);

  const env: Env = {
    DB: mockDb as unknown as D1Database,
    SESSION_ROOM: {} as DurableObjectNamespace,
    FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
    VAULT_KEK: vaultKek,
  };

  return { app, env, accounts, documents, sessions, docColumns };
}

describe('Versioned Vault Key Wrapping (Web Crypto AES-256-GCM)', () => {
  it('wraps and unwraps with v1: prefix when VAULT_KEK is set and dev: prefix when unset', async () => {
    const dek = await generateVaultKey();
    const docId = 'doc_wrap_1';
    const ownerId = 'owner_wrap_1';

    const payload = JSON.stringify({ fileName: 'id-card.png', secret: 'demo-value' });
    const encrypted = await encryptVaultPayload(payload, dek, docId, ownerId);

    const wrappedV1 = await wrapVaultKey(
      dek,
      { VAULT_KEK: TEST_KEK, FIREBASE_PROJECT_ID: TEST_PROJECT_ID },
      docId,
      ownerId
    );
    expect(wrappedV1.startsWith('v1:')).toBe(true);

    const unwrappedV1 = await unwrapVaultKey(
      wrappedV1,
      { VAULT_KEK: TEST_KEK, FIREBASE_PROJECT_ID: TEST_PROJECT_ID },
      docId,
      ownerId
    );
    const decrypted1 = await decryptVaultPayload(encrypted, unwrappedV1, docId, ownerId);
    expect(decrypted1).toBe(payload);

    // dev: fallback key wrapping continues to unwrap even if VAULT_KEK is later enabled
    const wrappedDev = await wrapVaultKey(
      dek,
      { FIREBASE_PROJECT_ID: TEST_PROJECT_ID },
      docId,
      ownerId
    );
    expect(wrappedDev.startsWith('dev:')).toBe(true);

    const unwrappedDevLater = await unwrapVaultKey(
      wrappedDev,
      { VAULT_KEK: TEST_KEK, FIREBASE_PROJECT_ID: TEST_PROJECT_ID },
      docId,
      ownerId
    );
    const decrypted2 = await decryptVaultPayload(encrypted, unwrappedDevLater, docId, ownerId);
    expect(decrypted2).toBe(payload);
  });

  it('rejects unwrap on wrong docId, wrong ownerId, or rotated VAULT_KEK', async () => {
    const dek = await generateVaultKey();
    const wrapped = await wrapVaultKey(
      dek,
      { VAULT_KEK: TEST_KEK, FIREBASE_PROJECT_ID: TEST_PROJECT_ID },
      'doc_a',
      'owner_a'
    );

    await expect(
      unwrapVaultKey(wrapped, { VAULT_KEK: TEST_KEK, FIREBASE_PROJECT_ID: TEST_PROJECT_ID }, 'doc_b', 'owner_a')
    ).rejects.toThrow();

    await expect(
      unwrapVaultKey(wrapped, { VAULT_KEK: TEST_KEK, FIREBASE_PROJECT_ID: TEST_PROJECT_ID }, 'doc_a', 'owner_b')
    ).rejects.toThrow();

    await expect(
      unwrapVaultKey(wrapped, { VAULT_KEK: 'rotated-different-kek', FIREBASE_PROJECT_ID: TEST_PROJECT_ID }, 'doc_a', 'owner_a')
    ).rejects.toThrow();
  });
});

describe('Per-Account & Per-Document Random Addresses + Owner Access Control', () => {
  it('assigns unique random viewerAddress per account and document, and round-trips scanBase64 + extractedFields', async () => {
    const { app, env } = createMockVaultEnv(TEST_KEK);
    const aliceToken = await signTestFirebaseJwt('alice-uid');
    const bobToken = await signTestFirebaseJwt('bob-uid');

    const scanBytes = btoa('fake-jpeg-scan-bytes');
    const extractedFields = {
      documentCategory: 'marksheet',
      fullName: 'Aarav Demo',
      institution: 'SOIT RGPV',
      rollOrRefNo: '0101CS26DEMO',
      cgpaBandLabel: '8.0–8.4',
    };

    const up1 = await app.request(
      '/api/vault/documents',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aliceToken}` },
        body: JSON.stringify({
          title: 'Sem 6 Marksheet',
          docType: 'marksheet',
          fileName: 'sem6.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: 12345,
          scanBase64: scanBytes,
          extractedFields,
          qrStripped: true,
        }),
      },
      env
    );
    expect(up1.status).toBe(201);
    const doc1 = (await up1.json()) as {
      id: string;
      viewerAddress: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
    };
    expect(doc1.viewerAddress).toMatch(/^[A-Za-z0-9_-]{12,64}\.[A-Za-z0-9_-]{12,64}$/);
    expect(doc1.fileName).toBe('sem6.jpg');
    expect(doc1.mimeType).toBe('image/jpeg');
    expect(doc1.sizeBytes).toBe(12345);

    const up2 = await app.request(
      '/api/vault/documents',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aliceToken}` },
        body: JSON.stringify({
          title: 'College ID Card',
          docType: 'id_card',
          fileName: 'id.png',
          mimeType: 'image/png',
          sizeBytes: 4096,
        }),
      },
      env
    );
    expect(up2.status).toBe(201);
    const doc2 = (await up2.json()) as { viewerAddress: string };

    const upBob = await app.request(
      '/api/vault/documents',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bobToken}` },
        body: JSON.stringify({
          title: 'Bob TC',
          docType: 'transfer_certificate',
          fileName: 'tc.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 8000,
        }),
      },
      env
    );
    expect(upBob.status).toBe(201);
    const bobDoc = (await upBob.json()) as { viewerAddress: string };

    const [aliceAcct1, aliceDoc1] = doc1.viewerAddress.split('.');
    const [aliceAcct2, aliceDoc2] = doc2.viewerAddress.split('.');
    const [bobAcct] = bobDoc.viewerAddress.split('.');

    expect(aliceAcct1).toBe(aliceAcct2);
    expect(aliceDoc1).not.toBe(aliceDoc2);
    expect(aliceAcct1).not.toBe(bobAcct);

    // Owner fetches by address -> decrypted payload + anti-leak headers
    const detailRes = await app.request(
      `/api/vault/by-address/${encodeURIComponent(doc1.viewerAddress)}`,
      { headers: { Authorization: `Bearer ${aliceToken}` } },
      env
    );
    expect(detailRes.status).toBe(200);
    expect(detailRes.headers.get('Cache-Control')).toBe('no-store');
    expect(detailRes.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(detailRes.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(detailRes.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(detailRes.headers.get('Content-Security-Policy')).toBe("frame-ancestors 'none'");

    const detail = (await detailRes.json()) as {
      id: string;
      viewerAddress: string;
      title: string;
      previewDataUrl?: string;
      extractedFields?: Record<string, string>;
      payloadDecryptable: boolean;
    };
    expect(detail.id).toBe(doc1.id);
    expect(detail.viewerAddress).toBe(doc1.viewerAddress);
    expect(detail.payloadDecryptable).toBe(true);
    expect(detail.previewDataUrl).toBe(`data:image/jpeg;base64,${scanBytes}`);
    expect(detail.extractedFields).toEqual(extractedFields);
  });

  it('rejects > 2 MB payload with 413', async () => {
    const { app, env } = createMockVaultEnv(TEST_KEK);
    const token = await signTestFirebaseJwt('alice-uid');

    const res = await app.request(
      '/api/vault/documents',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          title: 'Oversized Scan',
          fileName: 'huge.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: 3_000_000,
          scanBase64: 'A'.repeat(2_200_000),
        }),
      },
      env
    );
    expect(res.status).toBe(413);
  });

  it('assigns viewerAddress on POST /api/issuer/sign and decodes SD-JWT claims in by-address fetch', async () => {
    const { app, env } = createMockVaultEnv(TEST_KEK);
    const token = await signTestFirebaseJwt('issuer-student-1');

    const signRes = await app.request(
      '/api/issuer/sign',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          fullName: 'Deepak Singh Patel',
          institution: 'SOIT, RGPV Bhopal',
          rollNo: '0101CS26DEMO',
          department: 'CSE',
          cgpaMinScaled: 80,
          cgpaMaxScaled: 84,
        }),
      },
      env
    );
    expect(signRes.status).toBe(201);
    const signed = (await signRes.json()) as {
      docId: string;
      viewerAddress: string;
      trustTier: string;
    };
    expect(signed.viewerAddress).toMatch(/^[A-Za-z0-9_-]{12,64}\.[A-Za-z0-9_-]{12,64}$/);
    expect(signed.trustTier).toBe('tier2_signed');

    const detailRes = await app.request(
      `/api/vault/by-address/${encodeURIComponent(signed.viewerAddress)}`,
      { headers: { Authorization: `Bearer ${token}` } },
      env
    );
    expect(detailRes.status).toBe(200);
    const detail = (await detailRes.json()) as {
      trustTier: string;
      sdJwt: string | null;
      extractedFields?: Record<string, string>;
      payloadDecryptable: boolean;
    };
    expect(detail.trustTier).toBe('tier2_signed');
    expect(detail.sdJwt).toBeTruthy();
    expect(detail.payloadDecryptable).toBe(true);
  });

  it('backfills legacy rows idempotently and handles un-decryptable / rotated keys without 500', async () => {
    const { app, env, documents } = createMockVaultEnv(TEST_KEK);
    const legacyOwner = 'legacy-owner-1';
    const token = await signTestFirebaseJwt(legacyOwner);

    // Seed legacy row with NULL doc_address & NULL wrapped_key_b64
    documents.set('doc_legacy_1', {
      id: 'doc_legacy_1',
      owner_id: legacyOwner,
      doc_type: 'bonafide_certificate',
      title: 'Legacy Bonafide Certificate',
      ciphertext_b64: 'bGVnYWN5',
      nonce_b64: 'bm9uY2UxMjM0NQ',
      aad: `v1|doc_legacy_1|${legacyOwner}`,
      sd_jwt: null,
      issuer_jwk_json: null,
      created_at: 1700000000000,
      doc_address: null,
      wrapped_key_b64: null,
      file_name: null,
      mime_type: null,
      size_bytes: null,
    });

    // Trigger backfill twice concurrently
    const [list1, list2] = await Promise.all([
      app.request('/api/vault/documents', { headers: { Authorization: `Bearer ${token}` } }, env),
      app.request('/api/vault/documents', { headers: { Authorization: `Bearer ${token}` } }, env),
    ]);
    expect(list1.status).toBe(200);
    expect(list2.status).toBe(200);

    const docs1 = ((await list1.json()) as { documents: Array<{ id: string; viewerAddress: string }> }).documents;
    const docs2 = ((await list2.json()) as { documents: Array<{ id: string; viewerAddress: string }> }).documents;
    expect(docs1).toHaveLength(1);
    expect(docs1[0].viewerAddress).toMatch(/^[A-Za-z0-9_-]{12,64}\.[A-Za-z0-9_-]{12,64}$/);
    expect(docs1[0].viewerAddress).toBe(docs2[0].viewerAddress);

    // Fetching legacy row without wrapped_key_b64 returns 200 with payloadDecryptable: false
    const legacyDetailRes = await app.request(
      `/api/vault/by-address/${encodeURIComponent(docs1[0].viewerAddress)}`,
      { headers: { Authorization: `Bearer ${token}` } },
      env
    );
    expect(legacyDetailRes.status).toBe(200);
    const legacyDetail = (await legacyDetailRes.json()) as {
      title: string;
      payloadDecryptable: boolean;
    };
    expect(legacyDetail.title).toBe('Legacy Bonafide Certificate');
    expect(legacyDetail.payloadDecryptable).toBe(false);

    // Upload a new doc under TEST_KEK, then simulate rotated VAULT_KEK -> graceful fallback
    const upRes = await app.request(
      '/api/vault/documents',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          title: 'Rotated Key Doc',
          docType: 'admit_card',
          fileName: 'admit.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
        }),
      },
      env
    );
    const upDoc = (await upRes.json()) as { viewerAddress: string };

    const rotatedEnv: Env = { ...env, VAULT_KEK: 'new-rotated-kek-2027' };
    const rotatedRes = await app.request(
      `/api/vault/by-address/${encodeURIComponent(upDoc.viewerAddress)}`,
      { headers: { Authorization: `Bearer ${token}` } },
      rotatedEnv
    );
    expect(rotatedRes.status).toBe(200);
    const rotatedJson = (await rotatedRes.json()) as { payloadDecryptable: boolean; title: string };
    expect(rotatedJson.title).toBe('Rotated Key Doc');
    expect(rotatedJson.payloadDecryptable).toBe(false);
  });

  it('rejects unauthenticated, invalid-address, non-existent, and cross-owner requests without leaking data, and supports owner delete by address', async () => {
    const { app, env, sessions } = createMockVaultEnv(TEST_KEK);
    const ownerToken = await signTestFirebaseJwt('owner-secure');
    const attackerToken = await signTestFirebaseJwt('attacker-uid');

    const createRes = await app.request(
      '/api/vault/documents',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
          title: 'Confidential Experience Letter',
          docType: 'experience_certificate',
          fileName: 'exp.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 2048,
          extractedFields: { candidateName: 'Secret Student', organization: 'Acme Corp' },
        }),
      },
      env
    );
    const created = (await createRes.json()) as { id: string; viewerAddress: string };
    sessions.set('ses_linked_1', { id: 'ses_linked_1', doc_id: created.id, revoked_at: null });

    // 401 Unauthenticated
    const unauthRes = await app.request(
      `/api/vault/by-address/${encodeURIComponent(created.viewerAddress)}`,
      {},
      env
    );
    expect(unauthRes.status).toBe(401);
    const unauthBody = await unauthRes.text();
    expect(unauthBody).not.toContain('Confidential Experience Letter');
    expect(unauthBody).not.toContain('Secret Student');

    // 404 Invalid address syntax
    const badAddrRes = await app.request(
      '/api/vault/by-address/not-a-valid-address',
      { headers: { Authorization: `Bearer ${ownerToken}` } },
      env
    );
    expect(badAddrRes.status).toBe(404);

    // 404 Unknown valid-format address
    const missingRes = await app.request(
      '/api/vault/by-address/abcdefghijklmnop.abcdefghijklmnop123456',
      { headers: { Authorization: `Bearer ${ownerToken}` } },
      env
    );
    expect(missingRes.status).toBe(404);

    // 403 Cross-owner access rejected without exposing document data
    const crossGetRes = await app.request(
      `/api/vault/by-address/${encodeURIComponent(created.viewerAddress)}`,
      { headers: { Authorization: `Bearer ${attackerToken}` } },
      env
    );
    expect(crossGetRes.status).toBe(403);
    const crossGetBody = await crossGetRes.text();
    expect(crossGetBody).not.toContain('Confidential Experience Letter');
    expect(crossGetBody).not.toContain('Secret Student');
    expect(crossGetBody).not.toContain('Acme Corp');

    // Cross-owner DELETE rejected
    const crossDelRes = await app.request(
      `/api/vault/by-address/${encodeURIComponent(created.viewerAddress)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${attackerToken}` } },
      env
    );
    expect([403, 404]).toContain(crossDelRes.status);

    // Owner DELETE succeeds, revokes linked session, and subsequent GET returns 404
    const ownerDelRes = await app.request(
      `/api/vault/by-address/${encodeURIComponent(created.viewerAddress)}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${ownerToken}` } },
      env
    );
    expect(ownerDelRes.status).toBe(200);
    expect(sessions.get('ses_linked_1')?.revoked_at).not.toBeNull();

    const afterDelRes = await app.request(
      `/api/vault/by-address/${encodeURIComponent(created.viewerAddress)}`,
      { headers: { Authorization: `Bearer ${ownerToken}` } },
      env
    );
    expect(afterDelRes.status).toBe(404);
  });
});
