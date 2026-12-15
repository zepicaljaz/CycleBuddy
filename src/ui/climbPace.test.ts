import { describe, expect, it } from 'vitest';
import { climbShares, deltaText } from './climbPace';

const flatThenSteep = (s: number) => (s < 1000 ? 0.02 : 0.1);
const args = { massKg: 75, watts: 250, gradeAt: flatThenSteep, elevationAt: () => 500 };

describe('climb pace', () => {
  it('runs from 0 at the foot to 1 at the summit, slower where it is steeper', () => {
    const share = climbShares({ ...args, start: 0, end: 2000 });
    expect(share(-100)).toBe(0);
    expect(share(0)).toBe(0);
    expect(share(2000)).toBeCloseTo(1);
    // Half the distance, but the easy half: well under half the time.
    expect(share(1000)).toBeLessThan(0.4);
    expect(share(1500)).toBeGreaterThan(share(1000));
  });

  it('follows a climb ridden against the route', () => {
    const share = climbShares({ ...args, start: 2000, end: 0, gradeAt: () => -0.06 });
    expect(share(2000)).toBe(0);
    expect(share(1000)).toBeCloseTo(0.5);
    expect(share(0)).toBeCloseTo(1);
  });

  it('writes the gap with its sign', () => {
    expect(deltaText(-12.4)).toBe('−0:12');
    expect(deltaText(75)).toBe('+1:15');
    expect(deltaText(0.3)).toBe('0:00');
  });
});
