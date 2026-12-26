import { describe, it, expect } from 'vitest';
import {
  generateIssuerKeys,
  signSelectiveCredential,
  verifySelectivePresentation,
} from '../src/crypto/sdJwt';
import { DEMO_CREDENTIAL_CLAIMS } from '../src/routes/issuer';

describe('Demo Issuer Studio & Live Tamper Test', () => {
  it('signs Deepak Singh Patel demo credential and detects 1-char disclosure tampering', async () => {
    const { publicJwk, privateKey } = await generateIssuerKeys();
    const signed = await signSelectiveCredential(
      DEMO_CREDENTIAL_CLAIMS,
      privateKey,
      {
        issuer: 'did:demo:rgpv-issuer',
        subject: 'demo-deepak-rgpv',
        decoyCount: 2,
      }
    );

    const validRes = await verifySelectivePresentation(signed.sdJwt, publicJwk);
    expect(validRes.valid).toBe(true);
    expect(validRes.claims?.fullName).toBe('Deepak Singh Patel');
    expect(validRes.claims?.cgpaMinScaled).toBe(80);
    expect(validRes.claims?.cgpaMaxScaled).toBe(84);
    expect(validRes.verifyMs).toBeGreaterThanOrEqual(0);

    // Flip 1 character inside the first disclosure
    const parts = signed.sdJwt.split('~');
    const firstDisclosure = parts[1];
    parts[1] =
      firstDisclosure.slice(0, -1) +
      (firstDisclosure.slice(-1) === 'A' ? 'B' : 'A');
    const tampered = parts.join('~');

    const tamperRes = await verifySelectivePresentation(tampered, publicJwk);
    expect(tamperRes.valid).toBe(false);
    expect(tamperRes.error).toBe('DISCLOSURE_DIGEST_MISMATCH');
  });
});
