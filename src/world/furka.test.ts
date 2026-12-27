import { beforeAll, describe, expect, it } from 'vitest';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { loadRealObjects, realObjectsOf } from '../routes/real/objects';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROUTE_DS } from '../routes/route';
import { type CragPlan, planCrags } from './crags';
import { planRetainingWalls } from './retainingWalls';
import { workInput } from './roadWorks';
import { Props } from './props';
import { planRailways } from './railway';
import { planJunctions, planTowns, townMask } from './scenery';
import { Site, styleFor } from './site';
import { ROAD_HALF_WIDTH, TerrainField } from './terrainField';

/**
 * Every spot the first ride up the Furka named (27 Dec 2026), on the real height grid: rock where
 * it was asked for, open drops with no mound beside the road, no ditches, and what had to go gone.
 */
const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);
await ensureTrack('furka-oberwald');
const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('furka-oberwald')!)).wide;
const { scenery, track } = route.def;
const L = -1, R = 1;

let field: TerrainField;
let crags: CragPlan;

beforeAll(() => {
  const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${track!.terrain!.file}`, import.meta.url));
  const dem = splitGrids(new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2), track!.terrain!.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
  field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery, dem, places: track!.places, town: townMask(route, planTowns(route)), ...workInput(route) });
  crags = planCrags(route, field, scenery.crags!);
  field.setCrags(crags.ground);
}, 60000);

/** Ground over the road at metre `m`, `lat` metres out on `side`. */
const over = (m: number, side: number, lat: number) => {
  const p = route.place(m, side * lat);
  return field.heightAt(p.x, p.z) - route.elevationAt(m);
};
const rock = (from: number, to: number, side: number) =>
  crags.runs.some((r) => r.side === side && r.st[0].i * ROUTE_DS <= from && r.st[r.st.length - 1].i * ROUTE_DS >= to);

describe('the Furka after its first ride', () => {
  it('has rock at every stretch that asked for it', () => {
    expect(rock(4130, 4220, L), '4.13-4.22 km').toBe(true);
    expect(rock(4766, 4900, L), 'out of the tunnel').toBe(true);
    expect(rock(7520, 7880, R), '7.50-7.88 km').toBe(true);
    expect(rock(8782, 8900, R), '8.80 km').toBe(true);
    expect(rock(14502, 14660, L), 'at the hotel').toBe(true);
    expect(rock(15172, 15368, L), '15.17-15.37 km').toBe(true);
  });

  it('falls away beside the road where a mound stood', () => {
    for (const [from, to, side] of [[5415, 5570, R], [7080, 7320, R], [7900, 8340, L], [11810, 12250, L], [13320, 13470, L], [13565, 13650, L]]) {
      for (let m = from; m <= to; m += 15) {
        let last = 0;
        for (const lat of [6, 8, 10, 13, 16, 20, 25, 30]) {
          const h = over(m, side, lat);
          expect(h, `${m} m, ${lat} m out`).toBeLessThan(last + 0.25);
          last = h;
        }
        expect(over(m, side, 25), `${m} m`).toBeLessThan(-5);
      }
    }
  });

  it('rises evenly from the road on the left after 8.36 km, with no hump and ditch', () => {
    for (let m = 8370; m <= 8455; m += 5) {
      let last = over(m, L, 6);
      for (const lat of [8, 10, 13, 16, 20, 25, 30]) {
        const h = over(m, L, lat);
        expect(h, `${m} m, ${lat} m out`).toBeGreaterThan(last);
        last = h;
      }
    }
  });

  it('has no ditch at 9.12, 14.75 and 15.17-15.45 km', () => {
    for (const [from, to, side] of [[9080, 9230, L], [14725, 14925, R]]) {
      for (let m = from; m <= to; m += 10) {
        let low = 0;
        for (const lat of [6, 8, 10, 13, 16, 20, 25, 30]) {
          const h = over(m, side, lat);
          expect(h - low, `${m} m, ${lat} m out`).toBeLessThan(0.3);
          low = Math.min(low, h);
        }
      }
    }
    for (let m = 15175; m <= 15445; m += 10) for (const lat of [6, 8, 10, 13, 16]) expect(over(m, L, lat), `${m} m, ${lat} m out`).toBeGreaterThan(-0.6);
  });

  it('keeps the ground behind the rock at 12.32 km out of its face', () => {
    for (const run of crags.runs) {
      if (run.side !== L || run.st[0].i * ROUTE_DS > 12500 || run.st[run.st.length - 1].i * ROUTE_DS < 12330) continue;
      for (const st of run.st.slice(6, -6)) expect(over(st.i * ROUTE_DS, L, ROAD_HALF_WIDTH + st.gap - 0.4), `${st.i * ROUTE_DS} m`).toBeLessThan(0.8);
    }
  });

  it('has the car park at 12.78 km level with the road, with no gully or spike round it', () => {
    const lot = track!.places!.lots.find((l) => l.name.endsWith('1196879819'))!;
    expect(field.infields!.has(lot.x[2], lot.z[2])).toBe(true);
    for (let m = 12755; m <= 12800; m += 3) {
      for (const lat of [5, 6, 7, 8]) expect(Math.abs(over(m, L, lat)), `${m} m, ${lat} m out`).toBeLessThan(0.6);
      for (let lat = 6; lat < 18; lat++) expect(Math.abs(over(m, L, lat + 1) - over(m, L, lat)), `${m} m, ${lat} m out`).toBeLessThan(1.1);
    }
  });

  it('leaves the bridge at 13.48-13.56 km over its gorge', () => {
    for (let m = 13495; m <= 13540; m += 5) expect(over(m, L, 0), `${m} m`).toBeLessThan(-3);
  });

  it('has no water by the road at 1.57 km, and an even slope under the stream at the start', () => {
    for (const river of track!.places!.rivers!) {
      river.x.forEach((x, k) => {
        for (let m = 1520; m <= 1620; m += 10) {
          const p = route.place(m, 0);
          expect(Math.hypot(p.x - x, p.z - river.z[k])).toBeGreaterThan(60);
        }
      });
    }
    // The stream had stood on a dam: the hill beside it is now as high as its water.
    for (const m of [230, 250, 290, 310]) for (const lat of [20, 30, 40]) expect(over(m, L, lat), `${m} m, ${lat} m out`).toBeGreaterThan(lat * 0.22);
  });

  it('puts no stone wall on the drops and slopes the ride asked to have open', () => {
    const walls = planRetainingWalls(route, field);
    for (const [from, to, side] of [[5420, 5570, R], [8245, 8350, L], [12105, 12280, L], [13565, 13690, L], [14872, 14928, R]]) {
      for (const run of walls.runs) for (const n of run.nodes) {
        for (let m = from; m <= to; m += 4) {
          const p = route.place(m, side * 8);
          expect(Math.hypot(p.x - n.x, p.z - n.z), `${m} m`).toBeGreaterThan(2);
        }
      }
    }
  });

  it('draws no railway at the start: its tunnel mouth stood on the road', async () => {
    await loadRealObjects(route);
    const real = realObjectsOf(route.def.id);
    expect(real!.railways.length).toBeGreaterThan(0);
    const rail = planRailways(new Site(route, field, new Props(), styleFor(route)), {} as Parameters<typeof planRailways>[1], real, []);
    expect(rail.paths).toEqual([]);
    expect(rail.records).toEqual([]);
  });

  it('has no made-up side road on the slope at 7 km', () => {
    for (const j of planJunctions(route, field)) {
      const p = route.place(j.idx * ROUTE_DS, 0), q = route.place(6790, 0);
      expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(40);
    }
  });

  it('has even ground triangles beside the road at 0.98 km', () => {
    for (let m = 900; m <= 1080; m += 10) for (const lat of [14, 20, 40, 60, 90]) {
      const p = route.place(m, L * lat);
      expect([2, 4], `${m} m, ${lat} m out`).toContain(field.meshStep(Math.floor(p.x / 8) * 8, Math.floor(p.z / 8) * 8, 8));
    }
  });
});
