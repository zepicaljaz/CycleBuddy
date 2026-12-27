// Hautacam after its first ride: the four spots named there, on the real height grid.
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROUTE_DS } from '../routes/route';
import { planCrags } from './crags';
import { buildFarms } from './farms';
import { stoneParapet } from './fences';
import { Props } from './props';
import { workInput } from './roadWorks';
import { planRoadsideFences, planTowns, townMask } from './scenery';
import { buildSettlements } from './settlement';
import { Site, styleFor } from './site';
import { TerrainField } from './terrainField';

vi.mock('./textures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./textures')>()),
  textTexture: () => new THREE.Texture(),
}));

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);

await ensureTrack('hautacam-ayros-arbouix');
const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('hautacam-ayros-arbouix')!)).wide; // laid out at 7.6 m, then moved in (roadTrim.ts)
const { scenery, track } = route.def;
const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${track!.terrain!.file}`, import.meta.url));
const dem = splitGrids(new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2), track!.terrain!.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
const towns = planTowns(route);
const fieldWith = (fixes: typeof scenery.fixes) =>
  new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery: { ...scenery, fixes }, dem, places: track!.places, town: townMask(route, towns), ...workInput(route) });
const field = fieldWith(scenery.fixes);
const crags = planCrags(route, field, scenery.crags!);

/** Ground over the road at metre `m`, `lat` metres to the right (left is negative). */
const over = (m: number, lat: number, f = field) => {
  const p = route.place(m, lat);
  return f.heightAt(p.x, p.z) - route.elevationAt(m);
};

/** Every building on the climb, as "x,z,height", with the road's fixes or without its `noBuildings`. */
const buildings = (f: TerrainField, fixes: typeof scenery.fixes) => {
  const def = { ...route.def, scenery: { ...scenery, fixes } };
  const shown = Object.assign(Object.create(route) as typeof route, { def });
  const site = new Site(shown, f, new Props(), styleFor(route));
  buildSettlements(site, towns, []);
  buildFarms(site, towns, [], undefined, undefined, true);
  const b = site.boxes(), out: { key: string; x: number; z: number }[] = [];
  for (let k = 0; k < b.length; k += 8) out.push({ key: [b[k], b[k + 1], b[k + 7]].map((v) => v.toFixed(1)).join(','), x: b[k], z: b[k + 1] });
  return out;
};

describe('Hautacam after its first ride', () => {
  it.each([[1040, 1230, 2, 4], [2550, 2680, 3, 6]])('has rock on the left from %i to %i m, %i to %i m high', (from, to, low, high) => {
    const run = crags.runs.find((r) => r.side === -1 && r.st[0].i * ROUTE_DS <= from && r.st[r.st.length - 1].i * ROUTE_DS >= to)!;
    expect(run).toBeDefined();
    for (const s of run.st) {
      const m = s.i * ROUTE_DS;
      if (m < from + 12 || m > to - 12) continue;
      expect(s.h, `${m} m`).toBeGreaterThan(low);
      expect(s.h, `${m} m`).toBeLessThan(high);
    }
    expect(crags.runs).toHaveLength(2);
  });

  it('falls away on the right through Souin, from the road down to the valley', () => {
    for (let m = 3230; m <= 3490; m += 10) {
      expect(over(m, 12), `${m} m, 12 m out`).toBeLessThan(-3.5);
      let last = 0;
      for (const out of [8, 12, 20, 40, 60, 90, 140]) {
        const h = over(m, out);
        expect(h, `${m} m, ${out} m out`).toBeLessThan(last);
        last = h;
      }
      expect(last, `${m} m`).toBeLessThan(-35);
    }
  });

  it('keeps the level ground under the houses on the left', () => {
    const before = fieldWith({ noWalls: scenery.fixes!.noWalls });
    for (let m = 3250; m <= 3430; m += 10) for (const lat of [-7, -15, -25, -40]) expect(over(m, lat), `${m} m, ${lat} m`).toBeCloseTo(over(m, lat, before), 1);
  });

  it('has a parapet above that drop, in the village too', () => {
    const rail = scenery.fixes!.rails!.find((r) => r.kind === 'stone')!;
    expect(rail.side).toBe(1);
    expect(rail.from).toBeLessThan(3230);
    expect(rail.to).toBeGreaterThan(3490);
    const g = stoneParapet();
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeGreaterThan(0.8);
    expect(g.boundingBox!.max.y).toBeLessThan(1);
    // The rules put no rail of their own on the rock's side there.
    expect(planRoadsideFences(route, [], towns, field)[0].slice(1040 / ROUTE_DS, 1230 / ROUTE_DS).some(Boolean)).toBe(false);
  });

  it('has no farm or mill at the 2.15 km bend and no house on Souin\'s right, and every other building as it was', () => {
    const { noBuildings, ...rest } = scenery.fixes!;
    expect(noBuildings).toHaveLength(2);
    const before = buildings(fieldWith({ noWalls: rest.noWalls }), { noWalls: rest.noWalls });
    const after = buildings(field, scenery.fixes);
    const left = new Set(after.map((b) => b.key)), old = new Set(before.map((b) => b.key));
    expect(after.filter((b) => !old.has(b.key))).toEqual([]);
    const gone = before.filter((b) => !left.has(b.key));
    // The farmhouse, the mill, the house at Souin and its garage.
    expect(gone).toHaveLength(4);
    const near = (m: number) => gone.filter((b) => { const p = route.place(m, 0); return Math.hypot(p.x - b.x, p.z - b.z) < 45; }).length;
    expect(near(2135)).toBe(2);
    expect(near(3305)).toBe(2);
  });
});
