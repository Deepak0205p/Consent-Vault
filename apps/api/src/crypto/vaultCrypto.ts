/**
 * AES-256-GCM vault document encryption/decryption using built-in Web Crypto API ONLY.
 * Uses a fresh 96-bit random nonce per encryption and binds AAD = `v1|docId|ownerId`.
 */

import { base64UrlToBytes, bytesToBase64Url } from './sdJwt';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export interface EncryptedVaultBlob {
  ciphertextB64: string;
  nonceB64: string;
  aad: string;
}

export interface KeyWrapEnv {
  VAULT_KEK?: string;
  FIREBASE_PROJECT_ID?: string;
}

export function generateAccountAddress(): string {
  const bytes = new Uint8Array(12); // 96-bit CSPRNG -> 16 base64url chars
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export function generateDocAddress(): string {
  const bytes = new Uint8Array(16); // 128-bit CSPRNG -> 22 base64url chars
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

async function deriveWrappingKey(
  version: 'v1' | 'dev',
  env: KeyWrapEnv,
  usages: Array<'encrypt' | 'decrypt'>
): Promise<CryptoKey> {
  const material =
    version === 'v1' ? env.VAULT_KEK?.trim() : env.FIREBASE_PROJECT_ID?.trim();
  if (!material) {
    throw new Error(
      version === 'v1' ? 'VAULT_KEK_NOT_CONFIGURED' : 'DEV_KEK_NOT_CONFIGURED'
    );
  }
  const digest = await crypto.subtle.digest(
    'SHA-256',
    textEncoder.encode(`${version}|${material}`)
  );
  return crypto.subtle.importKey(
    'raw',
    digest,
    { name: 'AES-GCM', length: 256 },
    false,
    usages
  );
}

export async function wrapVaultKey(
  key: CryptoKey,
  env: KeyWrapEnv,
  docId: string,
  ownerId: string
): Promise<string> {
  const version: 'v1' | 'dev' = env.VAULT_KEK?.trim() ? 'v1' : 'dev';
  const wrappingKey = await deriveWrappingKey(version, env, ['encrypt']);
  const rawDek = (await crypto.subtle.exportKey('raw', key)) as ArrayBuffer;
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);

  const aad = `wrap|${docId}|${ownerId}`;
  const cipherBuf = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: textEncoder.encode(aad),
    },
    wrappingKey,
    rawDek
  );

  return `${version}:${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(cipherBuf))}`;
}

export async function unwrapVaultKey(
  wrappedB64: string,
  env: KeyWrapEnv,
  docId: string,
  ownerId: string
): Promise<CryptoKey> {
  const colonIdx = wrappedB64.indexOf(':');
  if (colonIdx <= 0) {
    throw new Error('INVALID_WRAPPED_KEY');
  }
  const version = wrappedB64.slice(0, colonIdx);
  if (version !== 'v1' && version !== 'dev') {
    throw new Error('UNSUPPORTED_KEY_VERSION');
  }

  const parts = wrappedB64.slice(colonIdx + 1).split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error('INVALID_WRAPPED_KEY');
  }

  const [ivB64, cipherB64] = parts;
  const wrappingKey = await deriveWrappingKey(version, env, ['decrypt']);
  const aad = `wrap|${docId}|${ownerId}`;

  const rawDekBuf = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: base64UrlToBytes(ivB64),
      additionalData: textEncoder.encode(aad),
    },
    wrappingKey,
    base64UrlToBytes(cipherB64)
  );

  return crypto.subtle.importKey(
    'raw',
    rawDekBuf,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

export function buildVaultAad(docId: string, ownerId: string): string {
  return `v1|${docId}|${ownerId}`;
}

export async function generateVaultKey(): Promise<CryptoKey> {
  return (await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  )) as CryptoKey;
}

export async function encryptVaultPayload(
  plaintext: string,
  key: CryptoKey,
  docId: string,
  ownerId: string
): Promise<EncryptedVaultBlob> {
  const nonce = new Uint8Array(12); // 96-bit fresh nonce per encryption
  crypto.getRandomValues(nonce);

  const aad = buildVaultAad(docId, ownerId);
  const cipherBuf = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: nonce,
      additionalData: textEncoder.encode(aad),
    },
    key,
    textEncoder.encode(plaintext)
  );

  return {
    ciphertextB64: bytesToBase64Url(new Uint8Array(cipherBuf)),
    nonceB64: bytesToBase64Url(nonce),
    aad,
  };
}

export async function decryptVaultPayload(
  blob: { ciphertextB64: string; nonceB64: string },
  key: CryptoKey,
  docId: string,
  ownerId: string
): Promise<string> {
  const aad = buildVaultAad(docId, ownerId);
  const plainBuf = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: base64UrlToBytes(blob.nonceB64),
      additionalData: textEncoder.encode(aad),
    },
    key,
    base64UrlToBytes(blob.ciphertextB64)
  );

  return textDecoder.decode(plainBuf);
}
