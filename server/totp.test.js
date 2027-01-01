import { describe, expect, it } from 'vitest';
import { checkTotp, newTotpSecret, totpCode } from './totp.js';

describe('totp', () => {
  it('accepts the current code and rejects a wrong one', () => {
    const secret = newTotpSecret();
    const now = Date.now();
    const code = totpCode(secret, now);
    expect(checkTotp(secret, code, now)).toBe(true);
    expect(checkTotp(secret, '000000', now)).toBe(false);
  });
});
