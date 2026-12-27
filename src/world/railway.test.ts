import { describe, expect, it } from 'vitest';
import { levelBeside, type RailPath } from './railway';

/** A straight line along x at `z`, `y` high, from x0 to x1. */
const line = (z: number, y: number, x0 = 0, x1 = 100): RailPath => {
  const x: number[] = [];
  for (let v = x0; x0 < x1 ? v <= x1 : v >= x1; v += x0 < x1 ? 10 : -10) x.push(v);
  return { x, z: x.map(() => z), y: x.map(() => y), flag: x.map(() => 0) };
};

describe('levelBeside', () => {
  it('puts a track beside another on its height, and leaves a far one alone', () => {
    const a = line(0, 10);
    const b = line(6, 8, 5, 95);
    const far = line(80, 3);
    levelBeside([a, b, far]);
    for (const y of b.y) expect(y).toBeCloseTo(10);
    for (const y of far.y) expect(y).toBe(3);
  });

  it('levels the two tracks of one line mapped out and back', () => {
    const out = line(0, 10);
    const back = line(6, 8, 100, 0);
    const p: RailPath = { x: [...out.x, ...back.x], z: [...out.z, ...back.z], y: [...out.y, ...back.y], flag: [...out.flag, ...back.flag] };
    levelBeside([p]);
    // Away from the turn at the far end, where the two halves are one piece of track.
    for (let i = out.x.length + 6; i < p.x.length; i++) expect(p.y[i]).toBeCloseTo(10);
  });
});
