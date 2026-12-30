// Passo Fedaia after its first ride (26 Dec 2026): the spots named there, on the real height grid.
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import keptDraws from '../routes/real/keptDraws.json';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROUTE_DS } from '../routes/route';
import { planCrags } from './crags';
import { buildFarms } from './farms';
import { Props } from './props';
import { planRetainingWalls } from './retainingWalls';
import { workInput } from './roadWorks';
import { planTowns, townMask } from './scenery';
import { buildSettlements } from './settlement';
import { Site, styleFor } from './site';
import { ChunkBuilder } from './terrainChunk';
import { ROAD_HALF_WIDTH, TerrainField } from './terrainField';

vi.mock('./textures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./textures')>()),
  textTexture: () => new THREE.Texture(),
}));

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);

await ensureTrack('fedaia-caprile');
const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('fedaia-caprile')!)).wide;
const { scenery, track } = route.def;
const fixes = scenery.fixes!;
const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${track!.terrain!.file}`, import.meta.url));
const dem = splitGrids(new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2), track!.terrain!.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
const towns = planTowns(route);
const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery, dem, places: track!.places, town: townMask(route, towns), ...workInput(route) });
const crags = planCrags(route, field, scenery.crags!);
field.setCrags(crags.ground);

/** Ground over the road at metre `m`, `lat` metres to the right (left is negative). */
const over = (m: number, lat: number) => {
  const p = route.place(m, lat);
  return field.heightAt(p.x, p.z) - route.elevationAt(m);
};

const site = new Site(route, field, new Props(), styleFor(route));
// As buildScenery does: nothing in a tunnel's cutting, against a bridge or under a gallery.
for (const w of route.works) for (const side of [-1, 1]) site.reserveStrip(w.from - 60, w.to + 60, ROAD_HALF_WIDTH, ROAD_HALF_WIDTH + 24, side);
buildSettlements(site, towns, []);
buildFarms(site, towns, [], undefined, undefined, true);
/** Every building: metre along the climb, metres to the right, half its larger side. */
const buildings = (() => {
  const b = site.boxes(), out: { m: number; lat: number; r: number }[] = [];
  for (let k = 0; k < b.length; k += 8) {
    let bi = 0, bd = Infinity;
    for (let i = 0; i * ROUTE_DS < 14000; i++) {
      const d = Math.hypot(route.x[i] - b[k], route.z[i] - b[k + 1]);
      if (d < bd) { bd = d; bi = i; }
    }
    const side = (b[k] - route.x[bi]) * -route.tz[bi] + (b[k + 1] - route.z[bi]) * route.tx[bi];
    out.push({ m: bi * ROUTE_DS, lat: Math.sign(side) * bd, r: Math.max(b[k + 4], b[k + 5]) });
  }
  return out;
})();
const between = (from: number, to: number, side: number) => buildings.filter((b) => b.m >= from && b.m <= to && Math.sign(b.lat) === side);

describe('Passo Fedaia after its first ride', () => {
  it('has a park before the river at the start, and the houses across it', () => {
    const park = fixes.parks![0];
    expect(park.side).toBe(-1);
    const houses = between(0, 360, -1);
    expect(houses.length).toBeGreaterThan(5);
    for (const h of houses) {
      expect(h.lat, `${h.m} m`).toBeLessThan(-60);
      // Water between the road and the house, and none under it.
      const wet = Array.from({ length: Math.floor(-h.lat - h.r) }, (_, d) => route.place(h.m, -d)).filter((p) => field.overWater(p.x, p.z));
      expect(wet.length, `${h.m} m`).toBeGreaterThan(3);
    }
    for (let m = park.from; m <= park.to; m += 6) for (const lat of [-8, -14, -20]) {
      const p = route.place(m, lat);
      expect(field.overWater(p.x, p.z), `${m} m, ${lat} m`).toBe(false);
      expect(Math.abs(over(m, lat)), `${m} m, ${lat} m`).toBeLessThan(1);
    }
  });

  it('keeps the Cordevole at its real level through Caprile (two false pits in the survey)', () => {
    const river = track!.places!.rivers![0];
    // From the first bridge on it runs 9 to 13 m under the road, not 20.
    for (let i = 70; i < river.y.length; i++) expect(river.y[i], `point ${i}`).toBeGreaterThan(999);
  });

  it.each([[1170, 1830, 1], [6430, 6480, -1], [13360, 13970, 1]])('has a stone wall from %i to %i m, the slope rising behind it', (from, to, side) => {
    const nodes = planRetainingWalls(route, field).runs.flatMap((r) => r.nodes);
    for (let m = from + 12; m <= to - 12; m += 4) {
      const p = route.place(m, side * 5.5);
      expect(nodes.some((n) => Math.hypot(n.x - p.x, n.z - p.z) < 3), `${m} m`).toBe(true);
      expect(over(m, side * 9), `${m} m, 9 m out`).toBeGreaterThan(1);
      expect(over(m, side * 22), `${m} m, 22 m out`).toBeGreaterThan(over(m, side * 9) - 0.2);
    }
  });

  it('has rock on the right from 2.80 to 2.90 km, the mountain rising on behind it', () => {
    expect(crags.runs).toHaveLength(1);
    const run = crags.runs[0];
    expect(run.side).toBe(1);
    for (const s of run.st) {
      const m = s.i * ROUTE_DS;
      if (m < 2810 || m > 2890) continue;
      expect(s.h, `${m} m`).toBeGreaterThan(4);
      let last = 0;
      for (const out of [12, 16, 22, 30, 45, 70]) {
        const h = over(m, out);
        expect(h, `${m} m, ${out} m out`).toBeGreaterThan(last);
        last = h;
      }
    }
  });

  it('starts Col di Rocca at 3.5 km, with the drop open on the left before it', () => {
    expect(towns.find((t) => t.name === 'Col di Rocca')!.s0).toBe(3500);
    expect(between(3100, 3495, -1)).toEqual([]);
    expect(between(3100, 3495, 1)).toEqual([]);
    expect(between(3500, 3974, -1).length).toBeGreaterThan(15);
    for (let m = 3260; m <= 3440; m += 10) {
      expect(over(m, -12), `${m} m, 12 m out`).toBeLessThan(-2);
      expect(over(m, -45), `${m} m, 45 m out`).toBeLessThan(-8);
    }
  });

  it('leaves the tunnel at 7.06 km open where the bridge runs into it', () => {
    const tunnel = route.works.find((w) => w.kind === 'tunnel' && Math.abs(w.from - 7065) < 5)!;
    const door = route.place(tunnel.from, 0);
    const portals = Array.from({ length: field.portals.length / 2 }, (_, k) => Math.hypot(field.portals[k * 2] - door.x, field.portals[k * 2 + 1] - door.z));
    expect(Math.min(...portals)).toBeLessThan(2);
    // No ground in the bore's opening, from 6 m before the portal to 5 m inside; the gorge's side stays under the deck.
    const SIZE = 512, x0 = Math.floor(door.x / SIZE) * SIZE, z0 = Math.floor(door.z / SIZE) * SIZE;
    const { positions } = new ChunkBuilder(field, route.def.seed).build({ id: 1, x0, z0, size: SIZE, segs: 64, treeSpacing: 0, propDetail: 1, treeScale: 1 });
    const y = route.elevationAt(tunnel.from);
    let inside = 0, below = 0;
    for (let k = 0; k < positions.length; k += 9) {
      const at = [0, 3, 6].map((o) => ({ dx: positions[k + o] + x0 - door.x, y: positions[k + o + 1], dz: positions[k + o + 2] + z0 - door.z }));
      const along = at.map((p) => p.dx * door.tx + p.dz * door.tz), lat = at.map((p) => p.dx * -door.tz + p.dz * door.tx);
      if (Math.min(...along) > 5 || Math.max(...along) < -6 || Math.min(...lat.map(Math.abs)) > 3) continue;
      const hs = at.map((p) => p.y - y);
      if (Math.max(...hs) > 0.8 && Math.min(...hs) < 5) inside++;
      if (Math.max(...hs) < 0) below++;
    }
    expect(inside).toBe(0);
    expect(below).toBeGreaterThan(0);
  });

  it('has no farm and no mill at 7.89 km, and steel rails where the ride asked for them', () => {
    for (const side of [-1, 1]) expect(between(7700, 8000, side)).toEqual([]);
    const metal = (m: number, side: number) => fixes.rails!.some((r) => r.kind === 'metal' && r.side === side && m >= r.from && m <= r.to);
    for (const m of [8700, 8770, 12800, 13240]) for (const side of [-1, 1]) expect(metal(m, side), `${m} m`).toBe(true);
    for (const m of [10100, 10600, 11140]) expect(metal(m, -1), `${m} m`).toBe(true);
  });

  it('goes on from the same random numbers as before at every house of keptDraws.json', () => {
    const kept = (keptDraws as unknown as Record<string, Record<string, number[]>>)['fedaia-caprile'];
    // (The lone yards are marked one by one since Vršič; here they follow from 'country'.)
    for (const key of Object.keys(site.marks)) if (!key.startsWith('yard')) expect(kept[key], key).toBeDefined();
    // Every town the ride said nothing about ends on the draw it ended on then.
    for (const name of ['Bosco Verde', 'Pian', 'Sottoguda', 'Malga Ciapela', 'country']) expect(site.marks[name][0], name).toBe(kept[name][0]);
  });
});
