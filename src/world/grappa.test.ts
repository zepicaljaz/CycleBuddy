// Monte Grappa after its first ride (26 Dec 2026): the spots named there, on the real height grid.
import { describe, expect, it } from 'vitest';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROUTE_DS } from '../routes/route';
import { planCrags } from './crags';
import { workInput } from './roadWorks';
import { ROAD_HALF_WIDTH, TerrainField } from './terrainField';

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);

await ensureTrack('monte-grappa-semonzo');
const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('monte-grappa-semonzo')!)).wide; // laid out at 7.6 m, then moved in (roadTrim.ts)
const { scenery, track } = route.def;
const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${track!.terrain!.file}`, import.meta.url));
const words = new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
const dem = splitGrids(words, track!.terrain!.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery, dem, places: track!.places, ...workInput(route) });
const crags = planCrags(route, field, scenery.crags!);
field.setCrags(crags.ground);

/** Ground over the road at metre `m`, `lat` metres to the right (left is negative). */
const over = (m: number, lat: number) => {
  const p = route.place(m, lat);
  return field.heightAt(p.x, p.z) - route.elevationAt(m);
};
/** Metres of [from, to] with a rock face on `side`. */
const faced = (from: number, to: number, side: -1 | 1) => {
  let n = 0;
  for (let i = Math.ceil(from / ROUTE_DS); i * ROUTE_DS < to; i++) n += crags.covered[side > 0 ? 1 : 0][i] ? ROUTE_DS : 0;
  return n;
};
/** Closest the road's two levels come to each other either side of the bend at metre `m`. */
const legGap = (m: number) => {
  let best = Infinity;
  for (let a = m - 90; a < m - 14; a += 2) for (let b = m + 14; b < m + 90; b += 2) {
    const p = route.place(a, 0), q = route.place(b, 0);
    best = Math.min(best, Math.hypot(p.x - q.x, p.z - q.z));
  }
  return best;
};

describe('Monte Grappa after its first ride', () => {
  it('has nothing rising on the valley side before the first hairpin', () => {
    for (let m = 780; m <= 1160; m += 20) for (const out of [8, 12, 16, 24]) expect(over(m, -out), `${m} m, ${out} m out`).toBeLessThan(0);
  });

  it.each([
    [760, 1185, 1], [1240, 2000, -1], [2050, 2620, 1], [2670, 2990, -1], [3050, 3400, 1], [3450, 3840, -1],
    [4290, 4550, -1], [5440, 5800, -1], [5890, 6110, 1], [11830, 12210, -1], [15020, 15160, -1],
  ] as const)('has rock from %i to %i m on side %i', (from, to, side) => {
    expect(faced(from, to, side)).toBeGreaterThan((to - from) * 0.95);
  });

  it('keeps the ground out of the face, also where the bank is as steep as the rock', () => {
    for (const run of crags.runs) {
      for (const s of run.st.slice(6, -6)) {
        const m = s.i * ROUTE_DS;
        if (m > 9000) continue;
        const h = over(m, run.side * (ROAD_HALF_WIDTH + s.gap + 0.3));
        expect(h, `${m} m`).toBeLessThan(Math.max(1.2, s.h * 0.35));
      }
    }
  });

  it.each([[1300, -1], [1700, -1], [9020, -1], [9100, -1], [9200, -1], [12000, -1], [15015, -1]] as const)('has no dip at %i m, side %i', (m, side) => {
    for (const out of [8, 12, 16]) expect(over(m, side * out), `${out} m out`).toBeGreaterThan(0);
  });

  it.each([[3670, 1], [6380, -1], [6380, 1], [6660, -1], [6860, -1], [6860, 1], [17020, 1]] as const)('has smooth ground at %i m, side %i', (m, side) => {
    // No bump or hollow: the slope never turns by more than a gentle fold from 8 to 24 m out.
    for (let out = 10; out <= 22; out += 2) {
      const fold = over(m, side * (out + 2)) - 2 * over(m, side * out) + over(m, side * (out - 2));
      expect(Math.abs(fold), `${out} m out`).toBeLessThan(1.2);
    }
  });

  it('keeps the levels of the stacked hairpins apart', () => {
    for (const m of [1212, 2020, 2638, 3018, 3430, 3868, 4242, 4654, 18280]) expect(legGap(m), `${m} m`).toBeGreaterThan(10.5);
  });

  it('meets the SP 149 at the bend at 18.28 km', () => {
    const p = route.place(18280, 0);
    const near = (route.def.sideRoads ?? []).map((r) => Math.min(...r.p.map((v, i) => (i % 2 ? Infinity : Math.hypot(v - p.x, r.p[i + 1] - p.z)))));
    expect(Math.min(...near)).toBeLessThan(25);
    expect(route.def.sideRoads).toHaveLength(2);
  });
});
