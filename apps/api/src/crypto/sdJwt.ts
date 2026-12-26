/**
 * RFC 9901 SD-JWT selective disclosure core using built-in Web Crypto API ONLY.
 * Uses Ed25519 for signing/verification and SHA-256 for disclosure digests.
 * Zero external crypto npm packages.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export interface IssuerKeys {
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  publicJwk: JsonWebKey;
}

export interface SignedCredential {
  /** Full SD-JWT string: `<issuerJwt>~<disclosure1>~<disclosure2>...~` */
  sdJwt: string;
  /** Compact issuer JWS (header.payload.signature) */
  issuerJwt: string;
  /** Map of claimName -> base64url encoded disclosure JSON array [salt, name, value] */
  disclosuresByField: Record<string, string>;
}

export interface VerifyResult {
  valid: boolean;
  claims: Record<string, unknown> | null;
  error: string | null;
  verifyMs: number;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeJsonBase64Url(value: unknown): string {
  return bytesToBase64Url(textEncoder.encode(JSON.stringify(value)));
}

export function decodeJsonBase64Url<T = unknown>(input: string): T {
  return JSON.parse(textDecoder.decode(base64UrlToBytes(input))) as T;
}

export async function sha256Base64Url(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(input));
  return bytesToBase64Url(new Uint8Array(digest));
}

function generateSalt128Bit(): string {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  return bytesToBase64Url(saltBytes);
}

/**
 * Generates an Ed25519 issuer key pair using Web Crypto API.
 */
export async function generateIssuerKeys(): Promise<IssuerKeys> {
  const keyPair = (await crypto.subtle.generateKey(
    { name: 'Ed25519' },
    true,
    ['sign', 'verify']
  )) as CryptoKeyPair;

  const publicJwk = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as JsonWebKey;
  return {
    privateKey: keyPair.privateKey,
    publicKey: keyPair.publicKey,
    publicJwk,
  };
}

/**
 * Signs a selective-disclosure credential (RFC 9901 SD-JWT format).
 * Adds a fresh 128-bit random salt per field and optional decoy digests to hide total claim count.
 */
export async function signSelectiveCredential(
  claims: Record<string, unknown>,
  issuerPrivateKey: CryptoKey,
  options?: {
    issuer?: string;
    subject?: string;
    decoyCount?: number;
    ttlSeconds?: number;
  }
): Promise<SignedCredential> {
  const decoyCount = options?.decoyCount ?? 2;
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = options?.ttlSeconds ? nowSec + options.ttlSeconds : nowSec + 86400 * 30;

  const disclosuresByField: Record<string, string> = {};
  const sdDigests: string[] = [];

  for (const [name, value] of Object.entries(claims)) {
    const salt = generateSalt128Bit();
    const disclosure = encodeJsonBase64Url([salt, name, value]);
    disclosuresByField[name] = disclosure;
    sdDigests.push(await sha256Base64Url(disclosure));
  }

  for (let i = 0; i < decoyCount; i++) {
    sdDigests.push(await sha256Base64Url(generateSalt128Bit()));
  }

  const header = { alg: 'EdDSA', typ: 'sd+jwt' };
  const payload = {
    iss: options?.issuer ?? 'consentvault.demo',
    sub: options?.subject ?? 'did:demo:deepak-singh-patel',
    iat: nowSec,
    exp: expSec,
    _sd_alg: 'sha-256',
    _sd: sdDigests,
  };

  const signingInput = `${encodeJsonBase64Url(header)}.${encodeJsonBase64Url(payload)}`;
  const sigBuf = await crypto.subtle.sign(
    { name: 'Ed25519' },
    issuerPrivateKey,
    textEncoder.encode(signingInput)
  );
  const issuerJwt = `${signingInput}.${bytesToBase64Url(new Uint8Array(sigBuf))}`;

  const disclosureList = Object.values(disclosuresByField);
  const sdJwt = `${issuerJwt}~${disclosureList.join('~')}~`;

  return { sdJwt, issuerJwt, disclosuresByField };
}

/**
 * Builds a selective presentation containing only the requested field disclosures.
 */
export function buildSelectivePresentation(
  signed: SignedCredential,
  revealFields: string[]
): string {
  const selected = revealFields
    .map((f) => signed.disclosuresByField[f])
    .filter((d): d is string => Boolean(d));
  return selected.length > 0
    ? `${signed.issuerJwt}~${selected.join('~')}~`
    : `${signed.issuerJwt}~`;
}

/**
 * Verifies an SD-JWT presentation:
 * 1. Verifies Ed25519 signature on the issuer JWS.
 * 2. Checks expiration if present.
 * 3. Re-computes SHA-256 digest of every supplied disclosure and verifies it exists in `_sd`.
 */
export async function verifySelectivePresentation(
  presentation: string,
  issuerPublicKeyOrJwk: CryptoKey | JsonWebKey
): Promise<VerifyResult> {
  const start = performance.now();
  try {
    const parts = presentation.split('~');
    const issuerJwt = parts[0];
    if (!issuerJwt) {
      return { valid: false, claims: null, error: 'MALFORMED_SD_JWT', verifyMs: performance.now() - start };
    }

    const jwtParts = issuerJwt.split('.');
    if (jwtParts.length !== 3) {
      return { valid: false, claims: null, error: 'MALFORMED_JWT', verifyMs: performance.now() - start };
    }

    const [headerB64, payloadB64, sigB64] = jwtParts;
    const publicKey =
      issuerPublicKeyOrJwk instanceof CryptoKey
        ? issuerPublicKeyOrJwk
        : await crypto.subtle.importKey(
            'jwk',
            issuerPublicKeyOrJwk,
            { name: 'Ed25519' },
            false,
            ['verify']
          );

    const sigValid = await crypto.subtle.verify(
      { name: 'Ed25519' },
      publicKey,
      base64UrlToBytes(sigB64),
      textEncoder.encode(`${headerB64}.${payloadB64}`)
    );

    if (!sigValid) {
      return { valid: false, claims: null, error: 'INVALID_SIGNATURE', verifyMs: performance.now() - start };
    }

    const payload = decodeJsonBase64Url<{
      _sd?: string[];
      _sd_alg?: string;
      exp?: number;
      [key: string]: unknown;
    }>(payloadB64);

    if (payload.exp && Math.floor(Date.now() / 1000) > payload.exp) {
      return { valid: false, claims: null, error: 'CREDENTIAL_EXPIRED', verifyMs: performance.now() - start };
    }

    const allowedDigests = new Set(Array.isArray(payload._sd) ? payload._sd : []);
    const disclosedClaims: Record<string, unknown> = {};

    // Parts after the issuer JWT are disclosures (last element after trailing '~' is empty).
    const rawDisclosures = parts.slice(1).filter((p) => p.length > 0);
    for (const disclosure of rawDisclosures) {
      const digest = await sha256Base64Url(disclosure);
      if (!allowedDigests.has(digest)) {
        return {
          valid: false,
          claims: null,
          error: 'DISCLOSURE_DIGEST_MISMATCH',
          verifyMs: performance.now() - start,
        };
      }

      const decoded = decodeJsonBase64Url<unknown[]>(disclosure);
      if (!Array.isArray(decoded) || decoded.length !== 3 || typeof decoded[1] !== 'string') {
        return {
          valid: false,
          claims: null,
          error: 'MALFORMED_DISCLOSURE',
          verifyMs: performance.now() - start,
        };
      }

      const [, claimName, claimValue] = decoded;
      disclosedClaims[claimName] = claimValue;
    }

    return {
      valid: true,
      claims: disclosedClaims,
      error: null,
      verifyMs: performance.now() - start,
    };
  } catch {
    return {
      valid: false,
      claims: null,
      error: 'VERIFICATION_ERROR',
      verifyMs: performance.now() - start,
    };
  }
}
