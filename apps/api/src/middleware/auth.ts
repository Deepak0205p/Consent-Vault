import { createMiddleware } from 'hono/factory';
import type { Env } from '../types';
import { base64UrlToBytes, decodeJsonBase64Url } from '../crypto/sdJwt';

const GOOGLE_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const textEncoder = new TextEncoder();

interface GoogleJwk extends JsonWebKey {
  kid?: string;
}

interface JwkCacheEntry {
  keys: Map<string, CryptoKey>;
  expiresAt: number;
}

let jwkCache: JwkCacheEntry | null = null;

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 3600;
  const match = /max-age=(\d+)/i.exec(cacheControl);
  if (!match) return 3600;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 3600;
}

async function fetchGoogleJwks(): Promise<Map<string, CryptoKey>> {
  const now = Date.now();
  if (jwkCache && jwkCache.expiresAt > now) {
    return jwkCache.keys;
  }

  const res = await fetch(GOOGLE_JWK_URL);
  if (!res.ok) {
    throw new Error(`JWKS_FETCH_FAILED_${res.status}`);
  }

  const data = (await res.json()) as { keys?: GoogleJwk[] };
  const keys = new Map<string, CryptoKey>();
  for (const jwk of data.keys ?? []) {
    if (!jwk.kid) continue;
    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    keys.set(jwk.kid, cryptoKey);
  }

  const maxAgeSec = parseMaxAgeSeconds(res.headers.get('Cache-Control'));
  jwkCache = {
    keys,
    expiresAt: now + maxAgeSec * 1000,
  };
  return keys;
}

async function getVerificationKey(kid: string): Promise<CryptoKey | null> {
  const keys = await fetchGoogleJwks();
  const existing = keys.get(kid);
  if (existing) return existing;

  // Unknown kid: force one refetch in case Google rotated keys.
  jwkCache = null;
  const refreshed = await fetchGoogleJwks();
  return refreshed.get(kid) ?? null;
}

export async function verifyFirebaseIdToken(
  idToken: string,
  projectId: string
): Promise<{ uid: string }> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('MALFORMED_JWT');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeJsonBase64Url<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('INVALID_JWT_HEADER');
  }

  const key = await getVerificationKey(header.kid);
  if (!key) {
    throw new Error('UNKNOWN_KID');
  }

  const signatureValid = await crypto.subtle.verify(
    { name: 'RSASSA-PKCS1-v1_5' },
    key,
    base64UrlToBytes(sigB64),
    textEncoder.encode(`${headerB64}.${payloadB64}`)
  );
  if (!signatureValid) {
    throw new Error('INVALID_SIGNATURE');
  }

  const payload = decodeJsonBase64Url<{
    iss?: string;
    aud?: string;
    exp?: number;
    iat?: number;
    sub?: string;
  }>(payloadB64);

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  if (
    payload.iss !== expectedIssuer ||
    payload.aud !== projectId ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300 ||
    typeof payload.sub !== 'string' ||
    payload.sub.trim().length === 0
  ) {
    throw new Error('INVALID_JWT_CLAIMS');
  }

  return { uid: payload.sub };
}

export type AuthVariables = {
  authUid: string;
};

/**
 * Hono middleware requiring a valid Firebase ID token in `Authorization: Bearer <token>`.
 * Never falls back to client-supplied ownerId.
 */
export const requireFirebaseAuth = createMiddleware<{
  Bindings: Env;
  Variables: AuthVariables;
}>(async (c, next) => {
  const projectId = c.env.FIREBASE_PROJECT_ID?.trim();
  if (!projectId) {
    return c.json({ error: 'AUTH_NOT_CONFIGURED' }, 500);
  }

  const authHeader = c.req.header('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'UNAUTHORIZED' }, 401);
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return c.json({ error: 'UNAUTHORIZED' }, 401);
  }

  try {
    const { uid } = await verifyFirebaseIdToken(token, projectId);
    c.set('authUid', uid);
    await next();
  } catch {
    return c.json({ error: 'UNAUTHORIZED' }, 401);
  }
});
