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
