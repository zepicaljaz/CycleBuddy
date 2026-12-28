// San Pellegrino and Valles: what the first ride (2026-12-25) asked for, at its distances.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ensureLoop, realLoopRoute } from '../routes/real/loops';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROUTE_DS, type Route } from '../routes/route';
import { planCrags, type CragPlan } from './crags';
import { Props } from './props';
import { workInput } from './roadWorks';
import { placeValleRestaurant, RESTAURANT } from './sanPellegrinoValles';
import { planRoadsideFences, planTowns } from './scenery';
import { Site, styleFor } from './site';
import { buildSideBridges } from './sideBridges';
import { planSideRoads } from './sideRoads';
import { inrunProfile, jumpLine, landingLines, OUTRUN, placeSkiJumps, SKI_JUMPS } from './skiJumps';
import { ROAD_HALF_WIDTH, TerrainField } from './terrainField';

vi.mock('./textures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./textures')>()),
  textTexture: () => new THREE.Texture(),
}));

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);

let route: Route;
let field: TerrainField;
let crags: CragPlan;
let fences: Uint8Array[];
beforeAll(async () => {
  await ensureLoop('san-pellegrino-valles');
  route = getRoute(realLoopRoute('san-pellegrino-valles')).wide;
  const def = route.def, t = def.track!.terrain!;
  const u8 = new Uint8Array(fs.readFileSync(new URL(`../assets/terrain/${t.file}`, import.meta.url)));
  const dem = splitGrids(new Uint16Array(u8.slice().buffer), t.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
  field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: def.seed, scenery: def.scenery, places: def.track!.places, dem, ...workInput(route) });
  crags = planCrags(route, field, def.scenery.crags!);
  field.setCrags(crags.ground);
  fences = planRoadsideFences(route, [], planTowns(route), field);
});

const share = (from: number, to: number, on: (i: number) => boolean) => {
  let hit = 0, all = 0;
  for (let s = from; s <= to; s += ROUTE_DS, all++) hit += on(Math.round(s / ROUTE_DS)) ? 1 : 0;
  return hit / all;
};
/** Barrier kinds as planRoadsideFences marks them (low bits). */
const METAL = 1, STONE = 2, WOOD = 3;
const rail = (from: number, to: number, side: number, kind: number) => share(from, to, (i) => (fences[side > 0 ? 1 : 0][i] & 3) === kind);
const rock = (from: number, to: number, side: number) => share(from, to, (i) => crags.covered[side > 0 ? 1 : 0][i] > 0);
/** How far the road turns between two points: right is positive. */
const turn = (a: number, b: number) => {
  const p = route.sample(a), px = p.tx, pz = p.tz, q = route.sample(b);
  return Math.atan2(px * q.tz - pz * q.tx, px * q.tx + pz * q.tz);
};

describe('San Pellegrino and Valles after the first ride', () => {
  it('has the rails on the sides the ride named', () => {
    expect(rail(1100, 5600, 1, METAL)).toBeGreaterThan(0.75);
    expect(rail(10420, 11080, -1, METAL)).toBeGreaterThan(0.9);
    expect(rail(11270, 11490, -1, METAL)).toBeGreaterThan(0.9);
    expect(rail(12260, 12400, 1, STONE)).toBeGreaterThan(0.9);
    expect(rail(12430, 12900, -1, METAL)).toBeGreaterThan(0.9);
    expect(rail(26580, 27980, -1, METAL)).toBeGreaterThan(0.8);
    expect(rail(28000, 28280, 1, METAL)).toBeGreaterThan(0.8);
    expect(rail(30830, 33380, -1, METAL)).toBeGreaterThan(0.8);
    expect(rail(33780, 34160, 1, METAL)).toBeGreaterThan(0.8);
    expect(rail(40320, 42700, -1, WOOD)).toBeGreaterThan(0.8);
    expect(rail(51600, 53780, -1, METAL)).toBeGreaterThan(0.9);
  });

  it('keeps every corner rail of the Valles descent on the outside', () => {
    const runs = route.def.roadside!.filter((r) => r.from >= 34180 && r.to <= 40300);
    expect(runs.length).toBeGreaterThan(8);
    // Outside: on the left of a right-hand bend.
    for (const r of runs) expect(Math.sign(turn(r.from, r.to)), `${r.from} m`).toBe(-r.side);
  });

  it('has rock on the right where the ride named it, and only there', () => {
    expect(rock(30850, 31060, 1)).toBeGreaterThan(0.95);
    expect(rock(44210, 44680, 1)).toBeGreaterThan(0.95);
    expect(rock(46960, 47170, 1)).toBeGreaterThan(0.95);
    expect(share(0, route.length - 4, (i) => crags.covered[0][i] > 0)).toBe(0);
    expect(share(0, route.length - 4, (i) => crags.covered[1][i] > 0) * route.length).toBeLessThan(1000);
  });

  it('goes under the ski piste at 11.13 km and through a gallery at 42.82 km', () => {
    const piste = route.works.find((w) => w.from < 11131 && w.to > 11131)!;
    expect(piste.kind).toBe('tunnel');
    expect(piste.underpass).toBeTruthy();
    expect(route.works.find((w) => w.from < 42820 && w.to > 42820)!.kind).toBe('gallery');
    // The brick walls after it and after the rock.
    const walls = route.def.scenery.fixes!.walls!;
    for (const s of [42900, 43340, 44720, 44960]) expect(walls.some((w) => w.side === 1 && w.from <= s && w.to >= s), `${s} m`).toBe(true);
  });

  it('meets the road to Falcade at the foot of the Valles climb', () => {
    const i = Math.round(26520 / ROUTE_DS);
    expect(route.def.sideRoads!.some((r) => r.j && [0, r.p.length - 2].some((k) => Math.hypot(r.p[k] - route.x[i], r.p[k + 1] - route.z[i]) < 40))).toBe(true);
  });

  it('has the restaurant on the left at 27.68 km, clear of the road', () => {
    const site = new Site(route, field, new Props(), styleFor(route));
    expect(placeValleRestaurant(site)).toBe(true);
    const { s, side, lat, d, w } = RESTAURANT;
    for (let a = -d / 2; a <= d / 2; a += 2) for (const l of [lat - w / 2, lat + w / 2]) {
      const p = site.at(s, side * l);
      expect(field.roadDistance(p.x + p.tx * a, p.z + p.tz * a)).toBeGreaterThan(ROAD_HALF_WIDTH + 2);
    }
  });

  it('has the ski jumps on the right at 2.1-2.5 km, their decks above the slope', () => {
    const site = new Site(route, field, new Props(), styleFor(route));
    expect(placeSkiJumps(site)).toBe(6);
    expect(new Set(SKI_JUMPS.map((j) => j.osm)).size).toBe(6);
    for (const j of SKI_JUMPS) {
      const L = jumpLine(site, j), x = L.x + L.ux * L.end, z = L.z + L.uz * L.end;
      let s = 0, off = Infinity;
      for (let i = 0; i < route.count; i++) {
        const r = Math.hypot(route.x[i] - x, route.z[i] - z);
        if (r < off) [off, s] = [r, i * ROUTE_DS];
      }
      const p = route.sample(s);
      expect(s, j.osm).toBeGreaterThan(2000);
      expect(s, j.osm).toBeLessThan(2600);
      expect(-(x - p.x) * p.tz + (z - p.z) * p.tx, j.osm).toBeGreaterThan(40);
      // Down the hill all the way, from the start to the foot of the landing.
      const at = (s: number) => field.heightAt(L.x + L.ux * s, L.z + L.uz * s);
      const deck = inrunProfile(L.table, at(0) + j.lift[1], at(L.table) + j.lift[0], at, L.table / 16);
      deck.forEach((y, k) => {
        expect(y, j.osm).toBeGreaterThan(at((k * L.table) / 16) + 0.5);
        if (k) expect(y, j.osm).toBeLessThan(deck[k - 1]);
      });
      expect(at(L.end), j.osm).toBeLessThan(at(L.table) - j.k * 0.25);
    }
  });

  it('runs the big landings out into a flat bowl', () => {
    const o = route.def.track!.origin!, rad = Math.PI / 180;
    const xz = ([lon, lat]: readonly [number, number]) => [(lon - o.lon) * rad * Math.cos(o.lat * rad) * 6371000, -(lat - o.lat) * rad * 6371000];
    const rim = OUTRUN.slice(0, 18).map((p) => field.heightAt(...(xz(p) as [number, number])));
    expect(Math.max(...rim) - Math.min(...rim)).toBeLessThan(5);
    for (const j of SKI_JUMPS.filter((j) => j.k > 90)) {
      const foot = j.edges!.map((e) => e[e.length - 1]);
      // Both edges end on the bowl's outline, and the landing widens all the way down to it.
      for (const p of foot) expect(OUTRUN.some((q) => q[0] === p[0] && q[1] === p[1]), j.osm).toBe(true);
      const wide = j.edges![0].map((p, k) => { const a = xz(p), b = xz(j.edges![1][k]); return Math.hypot(a[0] - b[0], a[1] - b[1]); });
      wide.forEach((w, k) => { if (k) expect(w, j.osm).toBeGreaterThan(wide[k - 1]); });
    }
  });

  it('draws the red lines level across the big hills, square to the way down', () => {
    const site = new Site(route, field, new Props(), styleFor(route));
    for (const j of SKI_JUMPS.filter((j) => j.inrun > 1.4)) {
      const L = jumpLine(site, j), lines = landingLines(site, j);
      expect(lines.length).toBe(2);
      for (const line of lines) {
        const up = line.map(([a]) => a), a = up[0], b = up[up.length - 1];
        expect(Math.max(...up.map((q) => q[1])) - Math.min(...up.map((q) => q[1])), j.osm).toBeLessThan(0.05);
        const wide = Math.hypot(b[0] - a[0], b[2] - a[2]), skew = Math.asin(Math.abs((b[0] - a[0]) * L.ux + (b[2] - a[2]) * L.uz) / wide) * (180 / Math.PI);
        expect(skew, j.osm).toBeLessThan(12);
      }
    }
  });

  it('is Predazzo from the start line to the roundabout at 0.95 km', () => {
    const town = planTowns(route).find((t) => t.s0 < 1)!;
    expect(town.name).toBe('Predazzo');
    expect(town.s1).toBeGreaterThan(940);
    // The end of the lap is the same town: no name board on the start line.
    expect(town.joined).toBe(true);
    for (let s = 0; s < 860; s += 100) expect(town.real!.front.filter(([rel]) => town.mid! + rel >= s && town.mid! + rel < s + 100).length, `${s} m`).toBeGreaterThan(5);
  });

  // Last: it levels the ground under the side roads.
  it('bridges the Avisio on the road to the ski jumps at 2.06 km', () => {
    const plan = planSideRoads(route, field);
    const r = plan.roads.find((q) => q.bridge)!;
    const [a, b] = r.bridge!;
    expect(r.join[0]).toBe(true);
    expect(plan.junctions.some((j) => j.side === 1 && Math.abs(j.idx * ROUTE_DS - 2060) < 15)).toBe(true);
    let wet = 0;
    for (let k = a + 1; k < b; k++) {
      const [x, z] = [r.pts[k * 2], r.pts[k * 2 + 1]];
      if (!field.overWater(x, z)) continue;
      wet++;
      expect(r.y[k] - field.riverLevel(x, z, 2)!).toBeGreaterThan(3);
    }
    expect(wet).toBeGreaterThan(2);
    // On the ground at both ends, and never steep.
    for (const k of [a, b]) expect(Math.abs(r.y[k] - field.heightAt(r.pts[k * 2], r.pts[k * 2 + 1]))).toBeLessThan(0.4);
    for (let k = 1; k < r.y.length; k++) expect(Math.abs(r.y[k] - r.y[k - 1])).toBeLessThan(0.5);
    expect(buildSideBridges(new Site(route, field, new Props(), styleFor(route)), plan)).toBe(1);
  });

  it('has the survey\'s own slope past Moena and beside the last descent', () => {
    for (const [from, to, sides] of [[9410, 9480, [-1, 1]], [49400, 53500, [-1, 1]]] as const) {
      let sum = 0, n = 0;
      for (let s = from; s <= to; s += 10) {
        const p = route.sample(s);
        if (route.works.some((w) => s > w.from - 60 && s < w.to + 60)) continue;
        for (const side of sides) for (const lat of [12, 16, 20]) {
          const x = p.x - p.tz * lat * side, z = p.z + p.tx * lat * side;
          if (field.inCrag(x, z) || field.roadDistance(x, z) < lat - 0.5) continue;
          sum += Math.abs(field.heightAt(x, z) - field.demAt(x, z).h);
          n++;
        }
      }
      expect(n).toBeGreaterThan(20);
      expect(sum / n, `${from} m`).toBeLessThan(1.5);
    }
  });

  it('has no dip on the right at 30.90 km: the ground stands over the road behind the rock', () => {
    for (let s = 30870; s <= 31060; s += 10) for (const lat of [9, 14, 20]) {
      const p = route.sample(s), y = route.elevationAt(s);
      expect(field.heightAt(p.x - p.tz * lat, p.z + p.tx * lat) - y, `${s} m, ${lat} m out`).toBeGreaterThan(1);
    }
  });
});
