// Vršič after its first ride (29 Dec 2026): the spots named there, on the real height grid.
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import keptDraws from '../routes/real/keptDraws.json';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROUTE_DS } from '../routes/route';
import { placeChalets } from './chalets';
import { buildCrags, planCrags } from './crags';
import { buildFarms } from './farms';
import { Props } from './props';
import { planRetainingWalls } from './retainingWalls';
import { workInput } from './roadWorks';
import { planTowns, townMask } from './scenery';
import { buildSettlements } from './settlement';
import { Site, styleFor } from './site';
import { ROAD_HALF_WIDTH, TerrainField } from './terrainField';

vi.mock('./textures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./textures')>()),
  textTexture: () => new THREE.Texture(),
}));

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);
const ID = 'vrsic-kranjska-gora';

await ensureTrack(ID);
const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get(ID)!)).wide;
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
/** Metre along the climb and metres to the right of a place. */
const along = (x: number, z: number) => {
  let bi = 0, bd = Infinity;
  for (let i = 0; i * ROUTE_DS < 10700; i++) {
    const d = Math.hypot(route.x[i] - x, route.z[i] - z);
    if (d < bd) { bd = d; bi = i; }
  }
  return { m: bi * ROUTE_DS, lat: Math.sign((x - route.x[bi]) * -route.tz[bi] + (z - route.z[bi]) * route.tx[bi]) * bd };
};

const site = new Site(route, field, new Props(), styleFor(route));
for (const w of route.works) for (const side of [-1, 1]) site.reserveStrip(w.from - 60, w.to + 60, ROAD_HALF_WIDTH, ROAD_HALF_WIDTH + 24, side);
buildSettlements(site, towns, []);
const lone = site.boxes().length;
const stood = placeChalets(site, 'Jasna');
const jasna = site.boxes().slice(lone);
buildFarms(site, towns, [], undefined, undefined, true);
const buildings = (() => {
  const b = site.boxes(), out: { m: number; lat: number }[] = [];
  for (let k = 0; k < b.length; k += 8) out.push(along(b[k], b[k + 1]));
  return out;
})();

describe('Vršič after its first ride', () => {
  it('has the houses of Jasna beside the lake, clear of the road and the water', () => {
    const houses = track!.places!.chalets!.find((t) => t.town === 'Jasna')!.houses;
    expect(stood).toBeGreaterThan(houses.length * 0.85);
    let left = 0;
    for (let k = 0; k < jasna.length; k += 8) {
      const [x, z, c, s, hl, hw, y, h] = jasna.slice(k, k + 8);
      const at = along(x, z);
      if (at.lat < 0) left++;
      expect(at.m).toBeGreaterThan(150);
      expect(at.m).toBeLessThan(1050);
      for (let a = -1; a <= 1.001; a += 0.2) for (let b = -1; b <= 1.001; b += 0.2) {
        const px = x + c * a * hl + s * b * hw, pz = z - s * a * hl + c * b * hw;
        expect(field.roadDistance(px, pz), `${at.m} m`).toBeGreaterThan(ROAD_HALF_WIDTH + 1);
        expect(field.overWater(px, pz), `${at.m} m`).toBe(false);
      }
      expect(y).toBeLessThan(field.heightAt(x, z) + 0.3);
      expect(y + h).toBeGreaterThan(field.heightAt(x, z) + 1.5);
    }
    expect(left).toBeGreaterThan((jasna.length / 8) * 0.8);
  });

  it('has the toll gate at 1.10 km', () => {
    const toll = route.works.filter((w) => w.kind === 'toll');
    expect(toll.length).toBeGreaterThan(0);
    expect(toll[0].barrier).toBe(true);
    expect(Math.abs(toll[0].from - 1100)).toBeLessThan(6);
  });

  it.each([[127, 192], [1480, 1530]])('has the river in the open under the bridge at %i to %i m', (from, to) => {
    const river = track!.places!.rivers![0];
    // Along the water, wherever it is under or right beside the deck, no ground stands over it.
    let seen = 0;
    for (let i = 0; i < river.x.length; i++) {
      const at = along(river.x[i], river.z[i]);
      if (at.m < from - 10 || at.m > to + 10 || Math.abs(at.lat) > 25) continue;
      seen++;
      expect(field.heightAt(river.x[i], river.z[i]), `${at.m} m, ${at.lat.toFixed(0)} m`).toBeLessThan(river.y[i]);
      expect(river.y[i], `${at.m} m`).toBeLessThan(route.elevationAt(at.m) - 2);
    }
    expect(seen).toBeGreaterThan(3);
  });

  it('has no farm, mill or tractor at 2.8 km', () => {
    expect(buildings.filter((b) => b.m > 2760 && b.m < 3020 && Math.abs(b.lat) < 90)).toEqual([]);
  });

  it('has broken rock on the right from 4.60 to 4.77 km, the hillside rising behind it', () => {
    const run = crags.runs.find((r) => r.st.some((s) => Math.abs(s.i * ROUTE_DS - 4680) < 3))!;
    expect(run.side).toBe(1);
    for (const s of run.st) {
      const m = s.i * ROUTE_DS;
      if (m < 4618 || m > 4752) continue;
      expect(s.broken).toBe(true);
      expect(s.h, `${m} m`).toBeGreaterThan(2.5);
      // The ground meets the top of the rock: no trench behind it.
      for (const out of [11, 14, 20]) expect(over(m, out), `${m} m, ${out} m out`).toBeGreaterThan(1.5);
    }
  });

  it('draws the broken rock leaning back and never over the asphalt', () => {
    let points = 0;
    buildCrags(route, field, crags).traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const at = along(p.getX(i) + o.position.x, p.getZ(i) + o.position.z);
        if (at.m < 4600 || at.m > 4770) continue;
        points++;
        expect(at.lat, `${at.m} m`).toBeGreaterThan(ROAD_HALF_WIDTH);
      }
    });
    expect(points).toBeGreaterThan(200);
  });

  it.each([[5450, 5490, -1, 1], [8860, 8990, 1, 1.4]])('has a stone wall from %i to %i m, the ground up behind it', (from, to, side, rise) => {
    const nodes = planRetainingWalls(route, field).runs.flatMap((r) => r.nodes);
    for (let m = from + 6; m <= to - 6; m += 4) {
      const p = route.place(m, side * 5);
      expect(nodes.some((n) => Math.hypot(n.x - p.x, n.z - p.z) < 3), `${m} m`).toBe(true);
      expect(over(m, side * 10), `${m} m, 10 m out`).toBeGreaterThan(rise);
    }
    // The ground at the back of the wall's bench is as high as the wall: no trench, no floating edge.
    for (const n of nodes) {
      const at = along(n.x, n.z);
      if (at.m < from + 6 || at.m > to - 6 || Math.sign(at.lat) !== side || Math.abs(at.lat) > 9) continue;
      expect(field.heightAt(n.x - n.nx * n.depth, n.z - n.nz * n.depth), `${at.m} m`).toBeGreaterThan(n.top - 0.4);
    }
  });

  it('runs the wall at 8.99 km on into the one after it, at one height', () => {
    const near = planRetainingWalls(route, field).runs.filter((r) => !r.tier).flatMap((r) => r.nodes)
      .map((n) => ({ ...along(n.x, n.z), h: n.top - n.low })).filter((n) => n.lat > 0 && n.lat < 9 && n.m >= 8976 && n.m <= 9000);
    expect(near.length).toBeGreaterThan(6);
    for (const n of near) expect(n.h, `${n.m} m`).toBeGreaterThan(1.9);
  });

  it('has more trees from 8.03 to 8.16 km, and none set at the Ajdovska deklica car park', () => {
    expect(fixes.trees!.map((t) => [t.from, t.to, t.side])).toEqual([[8030, 8160, -1], [8030, 8160, 1]]);
  });

  it('keeps every other house as it was on the ride', () => {
    // (Built here without the side roads, so only the yards along the road are compared.)
    const kept = (keptDraws as unknown as Record<string, Record<string, number[]>>)[ID];
    const yards = Object.keys(kept).filter((k) => /^yard \d/.test(k));
    expect(yards.length).toBe(10);
    for (const k of yards) expect(site.marks[k], k).toEqual(kept[k]);
  });
});
