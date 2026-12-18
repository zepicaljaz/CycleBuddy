import { describe, expect, it } from 'vitest';
import type { RideSample } from '../storage/types';
import { bestSplits, deltaText } from './climbPace';

/**
 * A ride: 1000 m of flat at 10 m/s, then a 1000 m climb from 100 m to 180 m ridden fast
 * at the bottom (5 m/s for 500 m) and slow at the top (2.5 m/s), then flat again.
 */
function ride(): RideSample[] {
  const out: RideSample[] = [];
  let d = 0;
  for (let t = 0; d < 3000; t++) {
    const speed = d < 1000 ? 10 : d < 1500 ? 5 : d < 2000 ? 2.5 : 10;
    d += speed;
    const along = Math.max(0, Math.min(1000, d - 1000));
    out.push({ t, power: 200, cadence: 90, heartRate: 0, speed, distance: d, altitude: 100 + along * 0.08, grade: 0.08 });
  }
  return out;
}
const climb = { length: 1000, footM: 100, summitM: 180 };
// 100 s for the fast half, 200 s for the slow half.
const TIME = 300;

describe('best splits', () => {
  it('reads the real split at each metre, not an even share of the total', () => {
    const split = bestSplits(ride(), { timeSec: TIME, startDistanceM: 1000 }, climb)!;
    expect(split(0)).toBeCloseTo(0);
    expect(split(500)).toBeCloseTo(100, 0);
    expect(split(1000)).toBeCloseTo(TIME, 0);
    expect(split(-50)).toBe(0);
    expect(split(5000)).toBeCloseTo(TIME, 0);
  });

  it('finds the climb in an older ride that does not know where it started', () => {
    const split = bestSplits(ride(), { timeSec: TIME }, climb)!;
    expect(split).not.toBeNull();
    expect(split(500)).toBeGreaterThan(95);
    expect(split(500)).toBeLessThan(105);
  });

  it('falls back to a search when the saved start does not fit', () => {
    const split = bestSplits(ride(), { timeSec: TIME, startDistanceM: 200 }, climb)!;
    expect(split(500)).toBeCloseTo(100, -1);
  });

  it('stretches the samples to the saved time, which counts stops the samples skip', () => {
    const split = bestSplits(ride(), { timeSec: 309, startDistanceM: 1000 }, climb)!;
    expect(split(1000)).toBeCloseTo(309, 0);
    expect(split(500)).toBeCloseTo(103, 0);
  });

  it('gives nothing when the climb is not in the ride', () => {
    expect(bestSplits(ride(), { timeSec: 900 }, climb)).toBeNull();
    expect(bestSplits(ride(), { timeSec: TIME }, { ...climb, footM: 900, summitM: 1200 })).toBeNull();
    expect(bestSplits([], { timeSec: TIME }, climb)).toBeNull();
  });

  it('writes the gap with its sign', () => {
    expect(deltaText(-12.4)).toBe('−0:12');
    expect(deltaText(75)).toBe('+1:15');
    expect(deltaText(0.3)).toBe('0:00');
  });
});
