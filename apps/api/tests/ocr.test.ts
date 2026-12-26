import { describe, it, expect } from 'vitest';
import { ocrRouter } from '../src/routes/ocr';
import {
  decryptVaultPayload,
  encryptVaultPayload,
  generateVaultKey,
} from '../src/crypto/vaultCrypto';

function makeEnv(geminiApiKey?: string) {
  return {
    DB: {} as D1Database,
    SESSION_ROOM: {} as DurableObjectNamespace,
    GEMINI_API_KEY: geminiApiKey,
  };
}

describe('POST /ocr/extract', () => {
  it('rejects unsupported MIME types with 400', async () => {
    const res = await ocrRouter.request(
      '/ocr/extract',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
    // 2,100,000 base64 chars ~= 1.575 MB decoded
    const oversizedBase64 = 'A'.repeat(2_100_000);
    const res = await ocrRouter.request(
      '/ocr/extract',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
