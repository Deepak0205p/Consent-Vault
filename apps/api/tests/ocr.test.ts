import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { ocrRouter } from '../src/routes/ocr';
import { bytesToBase64Url, encodeJsonBase64Url } from '../src/crypto/sdJwt';
import {
  decryptVaultPayload,
  encryptVaultPayload,
  generateVaultKey,
} from '../src/crypto/vaultCrypto';
import type { Env } from '../src/types';

const GOOGLE_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const TEST_PROJECT_ID = 'consentvault-test-project';
const TEST_KID = 'test-ocr-rs256-kid-1';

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

function makeEnv(geminiApiKey?: string): Env {
  return {
    DB: {} as D1Database,
    SESSION_ROOM: {} as DurableObjectNamespace,
    GEMINI_API_KEY: geminiApiKey,
    FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
  };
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

describe('POST /ocr/extract', () => {
  it('rejects unauthenticated requests with 401', async () => {
    const res = await ocrRouter.request(
      '/ocr/extract',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: btoa('tiny-jpeg-placeholder'),
          mimeType: 'image/jpeg',
        }),
      },
      makeEnv('test-key')
    );

    expect(res.status).toBe(401);
  });

  it('rejects unsupported MIME types with 400', async () => {
    const token = await signTestFirebaseJwt('ocr-user-1');
    const res = await ocrRouter.request(
      '/ocr/extract',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          imageBase64: btoa('fake-pdf-bytes'),
          mimeType: 'application/pdf',
        }),
      },
      makeEnv('test-key')
    );

    expect(res.status).toBe(400);
    const json = (await res.json()) as { error: string };
    expect(json.error).toBe('UNSUPPORTED_MIME_TYPE');
  });

  it('rejects oversized images (> 1.5 MB) with 413', async () => {
    const token = await signTestFirebaseJwt('ocr-user-1');
    // 2,100,000 base64 chars ~= 1.575 MB decoded
    const oversizedBase64 = 'A'.repeat(2_100_000);
    const res = await ocrRouter.request(
      '/ocr/extract',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          imageBase64: oversizedBase64,
          mimeType: 'image/jpeg',
        }),
      },
      makeEnv('test-key')
    );

    expect(res.status).toBe(413);
    const json = (await res.json()) as { error: string };
    expect(json.error).toBe('IMAGE_TOO_LARGE');
  });

  it('returns manual fallback when GEMINI_API_KEY is missing', async () => {
    const token = await signTestFirebaseJwt('ocr-user-1');
    const res = await ocrRouter.request(
      '/ocr/extract',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          imageBase64: btoa('tiny-jpeg-placeholder'),
          mimeType: 'image/jpeg',
        }),
      },
      makeEnv(undefined)
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      extracted: null;
      fallback: string;
      reason: string;
    };
    expect(json.extracted).toBeNull();
    expect(json.fallback).toBe('manual');
    expect(json.reason).toBe('GEMINI_API_KEY_NOT_CONFIGURED');
  });
});

describe('vaultCrypto AES-256-GCM scan payload round-trip', () => {
  it('encrypts and decrypts compressed scan + extracted fields and rejects AAD mismatch', async () => {
    const key = await generateVaultKey();
    const docId = 'doc_scan_test_1';
    const ownerId = 'owner_amber_flow';
    const payload = JSON.stringify({
      fileName: 'marksheet-scan.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 204800,
      scanBase64: btoa('compressed-scan-bytes'),
      extractedFields: {
        documentTitle: 'Semester VI Marksheet',
        documentType: 'academic',
        fullName: 'Deepak Singh Patel',
        institution: 'SOIT, RGPV Bhopal',
        rollOrRefNo: '0101CS221042',
        cgpaBandLabel: '8.0 - 8.4',
        dob: '2004-01-15',
      },
      qrStripped: true,
    });

    const encrypted = await encryptVaultPayload(payload, key, docId, ownerId);
    expect(encrypted.aad).toBe(`v1|${docId}|${ownerId}`);

    const decrypted = await decryptVaultPayload(encrypted, key, docId, ownerId);
    expect(JSON.parse(decrypted)).toEqual(JSON.parse(payload));

    await expect(
      decryptVaultPayload(encrypted, key, 'doc_other', ownerId)
    ).rejects.toThrow();
  });
});
