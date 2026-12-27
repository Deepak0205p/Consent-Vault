import { Hono } from 'hono';
import type { Env } from '../types';
import {
  bytesToBase64Url,
  generateIssuerKeys,
  signSelectiveCredential,
  verifySelectivePresentation,
} from '../crypto/sdJwt';
import {
  encryptVaultPayload,
  generateDocAddress,
  generateVaultKey,
  wrapVaultKey,
} from '../crypto/vaultCrypto';
import { requireFirebaseAuth, type AuthVariables } from '../middleware/auth';
import { ensureVaultSchemaAndAddresses } from './vault';

export const issuerRouter = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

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

interface IssuerSignBody {
  ownerId?: string;
  fullName?: string;
  institution?: string;
  rollNo?: string;
  department?: string;
  dob?: string;
  cgpaMinScaled?: number;
  cgpaMaxScaled?: number;
}

/**
 * POST /api/issuer/sign
 * Signs user-entered fields (RFC 9901 SD-JWT Ed25519 pattern with decoy digests)
 * and stores the encrypted record in D1 via AES-256-GCM + AAD binding (`v1|docId|ownerId`).
 */
issuerRouter.post('/issuer/sign', requireFirebaseAuth, async (c) => {
  let body: IssuerSignBody = {};
  try {
    body = await c.req.json();
  } catch {
    body = {};
  }

  const ownerId = c.get('authUid');
  const accountAddress = await ensureVaultSchemaAndAddresses(c.env.DB, ownerId);

  const minScaled =
    typeof body.cgpaMinScaled === 'number' && Number.isInteger(body.cgpaMinScaled)
      ? body.cgpaMinScaled
      : 80;
  const maxScaled =
    typeof body.cgpaMaxScaled === 'number' && Number.isInteger(body.cgpaMaxScaled)
      ? body.cgpaMaxScaled
      : 84;

  const claims =
    body.fullName?.trim() && body.institution?.trim()
      ? {
          fullName: body.fullName.trim(),
          institution: body.institution.trim(),
          rollNumber: body.rollNo?.trim() || '',
          department: body.department?.trim() || '',
          dob: body.dob?.trim() || '',
          cgpaMinScaled: minScaled,
          cgpaMaxScaled: maxScaled,
        }
      : DEMO_CREDENTIAL_CLAIMS;

  const docId = `doc_${crypto.randomUUID()}`;
  const docAddress = generateDocAddress();
  const { publicKey, privateKey, publicJwk } = await generateIssuerKeys();
  const signed = await signSelectiveCredential(claims, privateKey, {
    issuer: 'did:demo:rgpv-issuer',
    subject: ownerId,
    decoyCount: 2,
  });

  const verifyCheck = await verifySelectivePresentation(signed.sdJwt, publicKey);
  const rawPub = new Uint8Array(
    (await crypto.subtle.exportKey('raw', publicKey)) as ArrayBuffer
  );
  const publicKeyB64u = bytesToBase64Url(rawPub);

  const claimsJson = JSON.stringify(claims);
  const fileName = `${docId}.json`;
  const mimeType = 'application/json';
  const sizeBytes = new TextEncoder().encode(claimsJson).byteLength;

  const vaultKey = await generateVaultKey();
  const encrypted = await encryptVaultPayload(claimsJson, vaultKey, docId, ownerId);
  const wrappedKeyB64 = await wrapVaultKey(vaultKey, c.env, docId, ownerId);

  const now = Date.now();
  await c.env.DB.prepare(
    `INSERT INTO vault_documents (
       id, owner_id, doc_type, title, ciphertext_b64, nonce_b64, aad,
       sd_jwt, issuer_jwk_json, doc_address, wrapped_key_b64,
       file_name, mime_type, size_bytes, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      docId,
      ownerId,
      'academic_credential',
      `${claims.fullName} — ${claims.institution}`,
      encrypted.ciphertextB64,
      encrypted.nonceB64,
      encrypted.aad,
      signed.sdJwt,
      JSON.stringify(publicJwk),
      docAddress,
      wrappedKeyB64,
      fileName,
      mimeType,
      sizeBytes,
      now
    )
    .run();

  return c.json(
    {
      docId,
      viewerAddress: `${accountAddress}.${docAddress}`,
      fileName,
      mimeType,
      sizeBytes,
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
