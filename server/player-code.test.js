import { describe, expect, it } from 'vitest';
import { makePlayerCode, normalizePlayerCode, validPlayerCode } from './player-code.js';

describe('player code', () => {
  it('makes a random code with a check character', () => {
    const a = makePlayerCode();
    const b = makePlayerCode();
    expect(a).toMatch(/^CB-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(validPlayerCode(a)).toBe(true);
    expect(a).not.toBe(b);
    expect(normalizePlayerCode(a.toLowerCase())).toBe(a);
    expect(validPlayerCode(a.slice(0, -1) + (a.endsWith('0') ? '1' : '0'))).toBe(false);
  });
});
