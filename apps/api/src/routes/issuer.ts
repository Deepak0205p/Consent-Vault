import { Hono } from 'hono';
import type { Env } from '../types';
import {
  bytesToBase64Url,
  generateIssuerKeys,
  signSelectiveCredential,
  verifySelectivePresentation,
} from '../crypto/sdJwt';
import { encryptVaultPayload, generateVaultKey } from '../crypto/vaultCrypto';

export const issuerRouter = new Hono<{ Bindings: Env }>();

export const DEMO_CREDENTIAL_CLAIMS = {
  fullName: 'Deepak Singh Patel',
  institution: 'SOIT, RGPV Bhopal',
  team: 'Amber Flow',
  rollNumber: '0101CS26DEMO',
  cgpaBand: '8.0–8.4',
  cgpaMinScaled: 80,
  cgpaMaxScaled: 84,
  idMasked: 'XXXX-XXXX-4821',
};

/**
 * POST /api/issuer/sign
 * Signs a fictional demo credential (RFC 9901 SD-JWT Ed25519 pattern) and stores
 * the encrypted record in D1 via AES-256-GCM + AAD binding (`v1|docId|ownerId`).
 */
issuerRouter.post('/issuer/sign', async (c) => {
  const docId = `doc_${crypto.randomUUID()}`;
  const ownerId = 'demo-deepak-rgpv';

  const { publicKey, privateKey, publicJwk } = await generateIssuerKeys();
  const signed = await signSelectiveCredential(
    DEMO_CREDENTIAL_CLAIMS,
    privateKey,
    {
      issuer: 'did:demo:rgpv-issuer',
      subject: ownerId,
      decoyCount: 2,
    }
  );

  const verifyCheck = await verifySelectivePresentation(signed.sdJwt, publicKey);
  const rawPub = new Uint8Array(
    (await crypto.subtle.exportKey('raw', publicKey)) as ArrayBuffer
  );
  const publicKeyB64u = bytesToBase64Url(rawPub);

  const vaultKey = await generateVaultKey();
  const encrypted = await encryptVaultPayload(
    JSON.stringify(DEMO_CREDENTIAL_CLAIMS),
    vaultKey,
    docId,
    ownerId
  );

  const now = Date.now();
  await c.env.DB.prepare(
    `INSERT INTO vault_documents (id, owner_id, doc_type, trust_tier, issuer_name, ciphertext_b64, iv_b64, aad, sd_jwt_compact, public_key_b64u, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      docId,
      ownerId,
      'academic_marksheet_demo',
      'tier2_signed',
      'SOIT, RGPV Bhopal (Demo Issuer Studio)',
      encrypted.ciphertextB64,
      encrypted.nonceB64,
      encrypted.aad,
      signed.sdJwt,
      publicKeyB64u,
      now
    )
    .run();

  return c.json(
    {
      docId,
      trustTier: 'tier2_signed',
      publicKeyB64u,
      publicJwk,
      sdJwtCompact: signed.sdJwt,
      disclosures: signed.disclosuresByField,
      verifyMs: Number(verifyCheck.verifyMs.toFixed(3)),
    },
    201
  );
});

/**
 * POST /api/v/:token/tamper-test
 * Accepts a judge-modified presentation string and re-runs SD-JWT verification
 * to demonstrate cryptographic tamper detection (`DISCLOSURE_DIGEST_MISMATCH`).
 */
issuerRouter.post('/v/:token/tamper-test', async (c) => {
  let body: {
    presentation?: string;
    publicJwk?: JsonWebKey;
  };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'INVALID_JSON' }, 400);
  }

  if (!body.presentation || !body.publicJwk) {
    return c.json({ error: 'MISSING_FIELDS' }, 400);
  }

  const result = await verifySelectivePresentation(
    body.presentation,
    body.publicJwk
  );

  return c.json(result, result.valid ? 200 : 400);
});
