// A big mapped ring (a sea cut from the coastline) is tested through edge buckets; the answers
// must equal the plain all-edges tests (terrainField.ts, compileArea).
import { describe, expect, it } from 'vitest';
import { mapAreaForTest } from './terrainField';

const { compileArea, ringHas, ringEdge } = mapAreaForTest;

/** A wiggly coast: 900 points round a 3 km blob, with bays. */
function coast(): { x: number[]; z: number[] } {
  const x: number[] = [];
  const z: number[] = [];
  for (let k = 0; k < 900; k++) {
    const a = (k / 900) * Math.PI * 2;
    const r = 1500 + 260 * Math.sin(a * 7) + 90 * Math.sin(a * 31 + 1.3) + 12 * Math.sin(a * 211);
    x.push(Math.cos(a) * r + 200);
    z.push(Math.sin(a) * r - 4000);
  }
  return { x, z };
}

describe('big mapped rings', () => {
  it('give the same inside test and shore distance as the plain loop', () => {
    const ring = coast();
    const big = compileArea({ name: 'sea', ...ring });
    const plain = { ...big, rows: null, near: null };
    expect(big.rows).not.toBeNull();
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let shore = 0;
    for (let k = 0; k < 8000; k++) {
      // Half anywhere in the box, half within 25 m of the shore.
      const v = Math.floor(rnd() * ring.x.length);
      const x = k % 2 ? big.minX - 50 + rnd() * (big.maxX - big.minX + 100) : ring.x[v] + (rnd() - 0.5) * 50;
      const z = k % 2 ? big.minZ - 50 + rnd() * (big.maxZ - big.minZ + 100) : ring.z[v] + (rnd() - 0.5) * 50;
      expect(ringHas(big, x, z)).toBe(ringHas(plain, x, z));
      const exact = ringEdge(plain, x, z);
      const fast = ringEdge(big, x, z);
      if (exact <= 16) {
        shore++;
        expect(fast).toBeCloseTo(exact, 4);
      }
      else expect(fast).toBeGreaterThan(16);
    }
    expect(shore).toBeGreaterThan(2000);
  });
});
