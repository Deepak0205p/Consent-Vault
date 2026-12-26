import { describe, expect, it } from 'vitest';
import {
  buildSelectivePresentation,
  generateIssuerKeys,
  signSelectiveCredential,
  verifySelectivePresentation,
} from '../src/crypto/sdJwt';
import {
  decryptVaultPayload,
  encryptVaultPayload,
  generateVaultKey,
} from '../src/crypto/vaultCrypto';
import {
  evaluateMinimumThreshold,
  getCgpaBand,
  scaleCgpa,
} from '../src/crypto/rangeBands';
import { checkPurposeFirewall } from '../src/services/firewall';
import {
  computeEventHash,
  GENESIS_HASH,
  verifyAuditEvents,
} from '../src/services/auditChain';
import type { AuditEventRow } from '../src/types';

describe('SD-JWT Selective Disclosure (Web Crypto Ed25519 + SHA-256)', () => {
  it('verifies a selectively disclosed presentation and hides undisclosed fields', async () => {
    const keys = await generateIssuerKeys();
    const signed = await signSelectiveCredential(
      {
        name: 'Deepak Singh Patel',
        college: 'SOIT, RGPV Bhopal',
        team: 'Amber Flow',
        cgpa_band: '8.0–8.4',
      },
      keys.privateKey,
      { decoyCount: 2 }
    );

    const presentation = buildSelectivePresentation(signed, ['name', 'cgpa_band']);
    const result = await verifySelectivePresentation(presentation, keys.publicKey);

    expect(result.valid).toBe(true);
    expect(result.error).toBeNull();
    expect(result.claims).toEqual({
      name: 'Deepak Singh Patel',
      cgpa_band: '8.0–8.4',
    });
    expect(result.claims).not.toHaveProperty('team');
    expect(result.verifyMs).toBeGreaterThanOrEqual(0);
  });

  it('rejects a 1-character tampered disclosure with DISCLOSURE_DIGEST_MISMATCH', async () => {
    const keys = await generateIssuerKeys();
    const signed = await signSelectiveCredential(
      { name: 'Deepak Singh Patel', cgpa_band: '8.0–8.4' },
      keys.privateKey
    );

    const presentation = buildSelectivePresentation(signed, ['name']);
    const [jwt, disclosure] = presentation.split('~');
    const flippedChar = disclosure[0] === 'A' ? 'B' : 'A';
    const tamperedDisclosure = `${flippedChar}${disclosure.slice(1)}`;
    const tamperedPresentation = `${jwt}~${tamperedDisclosure}~`;

    const result = await verifySelectivePresentation(tamperedPresentation, keys.publicJwk);
    expect(result.valid).toBe(false);
    expect(result.error).toBe('DISCLOSURE_DIGEST_MISMATCH');
  });
});

describe('AES-256-GCM Vault Crypto', () => {
  it('encrypts and decrypts with matching AAD and fails on AAD mismatch', async () => {
    const key = await generateVaultKey();
    const plaintext = JSON.stringify({ owner: 'Deepak Singh Patel', doc: 'Demo Marksheet' });
    const blob = await encryptVaultPayload(plaintext, key, 'doc_001', 'owner_amber');

    expect(blob.aad).toBe('v1|doc_001|owner_amber');

    const decrypted = await decryptVaultPayload(blob, key, 'doc_001', 'owner_amber');
    expect(decrypted).toBe(plaintext);

    await expect(
      decryptVaultPayload(blob, key, 'doc_002', 'owner_amber')
    ).rejects.toThrow();

    await expect(
      decryptVaultPayload(blob, key, 'doc_001', 'other_owner')
    ).rejects.toThrow();
  });
});

describe('Disjoint CGPA Range Bands (scaled integers, scale = 10)', () => {
  it('returns PASS, FAIL, and INCONCLUSIVE correctly', () => {
    const band80 = getCgpaBand(8.2);
    expect(band80.minScaled).toBe(80);
    expect(band80.maxScaled).toBe(84);
    expect(band80.label).toBe('8.0–8.4');

    const passRes = evaluateMinimumThreshold(band80, scaleCgpa(7.5));
    expect(passRes.verdict).toBe('PASS');

    const failRes = evaluateMinimumThreshold(band80, scaleCgpa(8.5));
    expect(failRes.verdict).toBe('FAIL');

    const incRes = evaluateMinimumThreshold(band80, scaleCgpa(8.2));
    expect(incRes.verdict).toBe('INCONCLUSIVE');
    expect(incRes.detail).toBe('Needs Owner Approval');
  });
});

describe('Purpose Over-Sharing Firewall', () => {
  it('auto-trims sensitive fields for pg_room and flags HIGH risk', () => {
    const res = checkPurposeFirewall('pg_room', [
      'name',
      'college',
      'aadhaar_number',
      'exact_cgpa',
      'bank_account',
    ]);

    expect(res.riskLevel).toBe('HIGH');
    expect(res.recommendedFields).toEqual(['name', 'college']);
    expect(res.trimmedFields).toEqual(['aadhaar_number', 'exact_cgpa', 'bank_account']);
    expect(res.warnings.length).toBe(3);
  });
});

describe('Audit Chain SHA-256 Integrity', () => {
  it('validates an intact chain and detects tampering', async () => {
    const base1 = {
      event_id: 'evt_1',
      session_id: 'ses_1',
      event_type: 'SESSION_CREATED',
      actor: 'owner',
      payload_json: '{"purpose":"internship"}',
      created_at: 1000,
    };
    const hash1 = await computeEventHash(GENESIS_HASH, base1);

    const base2 = {
      event_id: 'evt_2',
      session_id: 'ses_1',
      event_type: 'SESSION_CLAIMED',
      actor: 'verifier',
      payload_json: '{"viewsUsed":1}',
      created_at: 2000,
    };
    const hash2 = await computeEventHash(hash1, base2);

    const events: AuditEventRow[] = [
      { seq: 1, ...base1, prev_hash: GENESIS_HASH, event_hash: hash1 },
      { seq: 2, ...base2, prev_hash: hash1, event_hash: hash2 },
    ];

    const ok = await verifyAuditEvents(events, hash2);
    expect(ok.valid).toBe(true);
    expect(ok.totalEvents).toBe(2);
    expect(ok.brokenAtSeq).toBeNull();

    const tampered: AuditEventRow[] = [
      events[0],
      { ...events[1], payload_json: '{"viewsUsed":99}' },
    ];
    const bad = await verifyAuditEvents(tampered, hash2);
    expect(bad.valid).toBe(false);
    expect(bad.brokenAtSeq).toBe(2);
    expect(bad.error).toBe('EVENT_HASH_MISMATCH');
  });
});
