import { describe, expect, it } from 'vitest';
import { convoyDir, tailAnchor } from './convoy';
import type { LaneUser } from './traffic';

function rider(s: number, broom = false, dir: 1 | -1 = 1): LaneUser {
  return { s, lat: 0.5, speed: 12, dir, broom };
}

describe('time trial tail bike', () => {
  it('waits at the ramp until the last rider leaves, then follows that rider', () => {
    const ramp = { s: 1000, dir: 1 as const };
    const early = [rider(1040), rider(1010)];
    expect(tailAnchor(early, ramp)).toBe(986);
    expect(tailAnchor([...early, rider(1000, true)], ramp)).toBe(986);
    expect(tailAnchor([...early, rider(1180, true)], ramp)).toBe(1166);
  });

  it('follows the back of a road race', () => {
    expect(tailAnchor([rider(500), rider(480), rider(510)])).toBe(466);
  });
});

describe('reverse side', () => {
  it('runs the way the riders run', () => {
    expect(convoyDir([rider(500)])).toBe(1);
    expect(convoyDir([rider(500, false, -1)])).toBe(-1);
    expect(convoyDir([], { s: 100, dir: -1 })).toBe(-1);
  });

  it('keeps the tail bike behind the back of the field, at the higher metre', () => {
    const field = [rider(500, false, -1), rider(480, false, -1), rider(510, false, -1)];
    expect(tailAnchor(field)).toBe(524);
  });
});
