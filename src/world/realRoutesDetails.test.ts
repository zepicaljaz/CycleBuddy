// The ride lists of 30 December 2026 (docs/REAL_ROUTES_DETAILS.md), spot by spot, on the real height grids.
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ensureLoop, realLoopRoute } from '../routes/real/loops';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROUTE_DS, type Route } from '../routes/route';
import { HOME_KINDS } from '../routes/types';
import { planCrags } from './crags';
import { houseLook } from './houseLooks';
import { homesOf } from './mappedHomes';
import { Props } from './props';
import { workInput } from './roadWorks';
import { buildSettlements } from './settlement';
import { planTowns } from './scenery';
import { Site } from './site';
import { TerrainField } from './terrainField';

vi.mock('./textures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./textures')>()),
  textTexture: () => new THREE.Texture(),
}));

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);
const IDS = ['cheddar-levels', 'lake-annecy', 'vaals-three-countries', 'els-angels', 'ghisallo', 'old-la-honda', 'col-de-vence', 'soller-valldemossa'] as const;
type Id = (typeof IDS)[number];
await Promise.all(IDS.map(ensureLoop));

const worlds = new Map<Id, { route: Route; field: TerrainField; covered: Uint8Array[] | null }>();
function world(id: Id) {
  const had = worlds.get(id);
  if (had) return had;
  const route = getRoute(realLoopRoute(id)).wide;
  const { scenery, track } = route.def;
  const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${track!.terrain!.file}`, import.meta.url));
  const dem = splitGrids(new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2), track!.terrain!.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
  const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery, dem, places: track!.places, ...workInput(route) });
  let covered: Uint8Array[] | null = null;
  if (scenery.crags?.faces?.length) {
    const plan = planCrags(route, field, scenery.crags);
    field.setCrags(plan.ground);
    covered = plan.covered as unknown as Uint8Array[];
  }
  const w = { route, field, covered };
  worlds.set(id, w);
  return w;
}
const L = -1, R = 1;

/** [route, from km, to km, side, least height somewhere on it (m)]. */
const ROCK: [Id, number, number, -1 | 1, number][] = [
  ['ghisallo', 0.88, 2.75, L, 9], ['ghisallo', 4.12, 5.06, L, 9], ['ghisallo', 7.5, 8.02, L, 1.6], ['ghisallo', 8.22, 8.77, L, 1.6],
  // Found by the scan of the height grids, not in the lists.
  ['ghisallo', 28.82, 29.25, L, 6], ['ghisallo', 32.36, 32.62, L, 6], ['lake-annecy', 1.72, 1.89, R, 6], ['lake-annecy', 21.29, 21.51, R, 4], ['lake-annecy', 33.49, 33.67, R, 4],
  ['els-angels', 19.42, 19.82, L, 1.4], ['els-angels', 20.7, 21.76, L, 1.4],
  ['col-de-vence', 5.63, 5.82, L, 2], ['col-de-vence', 6.57, 7.05, R, 2], ['col-de-vence', 8.76, 8.82, L, 2], ['col-de-vence', 8.9, 9.63, R, 1.4],
  ['col-de-vence', 10.07, 10.18, L, 2], ['col-de-vence', 13.2, 13.27, L, 2], ['col-de-vence', 15.21, 15.27, L, 2], ['col-de-vence', 15.62, 17.09, L, 4],
  ['col-de-vence', 17.9, 18.1, L, 1.4], ['col-de-vence', 18.22, 18.54, L, 2], ['col-de-vence', 22.68, 23.4, L, 1.4], ['col-de-vence', 24.5, 24.77, L, 1.2],
  ['col-de-vence', 25.15, 25.4, L, 1.4], ['col-de-vence', 25.84, 26.9, L, 3], ['col-de-vence', 27.57, 28.15, L, 3], ['col-de-vence', 28.5, 31.13, L, 5],
  ['col-de-vence', 32.04, 33.5, R, 4], ['col-de-vence', 33.6, 36.6, R, 8], ['col-de-vence', 37.3, 38.1, R, 4], ['col-de-vence', 44.5, 47.4, R, 4],
  ['col-de-vence', 50.7, 51.54, R, 3], ['col-de-vence', 54.12, 54.44, R, 4], ['col-de-vence', 0.02, 0.44, R, 4],
];
/** [route, from km, to km, side]: an abyss with a rail in front of it. */
const ABYSS: [Id, number, number, -1 | 1, readonly string[]][] = [
  ['els-angels', 19.42, 19.82, R, ['metal']], ['els-angels', 20.7, 21.76, R, ['metal']],
  ['col-de-vence', 15.62, 17.09, R, ['stone']], ['col-de-vence', 24.8, 25.05, L, ['wood']], ['col-de-vence', 28.5, 31.13, R, ['wood', 'concrete']],
  ['col-de-vence', 32.03, 33.5, L, ['wood', 'concrete']], ['col-de-vence', 33.6, 36.6, L, ['concrete']], ['col-de-vence', 37.3, 38.1, L, ['concrete']],
  ['col-de-vence', 44.5, 47.4, L, ['wood', 'concrete']], ['col-de-vence', 50.7, 51.54, L, ['wood', 'concrete']], ['col-de-vence', 54.12, 54.44, L, ['wood', 'concrete']], ['col-de-vence', 0, 0.44, L, ['wood', 'concrete']],
];
const WALL: [Id, number, number, -1 | 1][] = [['col-de-vence', 5.16, 5.62, L], ['col-de-vence', 31.87, 32.03, R], ['ghisallo', 6.3, 7.02, L]];

describe('ride lists: rock, walls and abysses', () => {
  it.each(ROCK)('%s: rock from %f to %f km on side %i', (id, a, b, side, high) => {
    const { route, covered } = world(id);
    let on = 0, all = 0;
    for (let i = Math.ceil((a * 1000) / ROUTE_DS); i * ROUTE_DS <= b * 1000; i++, all++) if (covered![side > 0 ? 1 : 0][i]) on++;
    expect(on / all).toBeGreaterThan(0.85);
    const top = Math.max(...route.def.scenery.crags!.faces!.filter((q) => q.side === side && q.from < b * 1000 && q.from + q.h.length * 5 > a * 1000).flatMap((q) => q.h));
    expect(top).toBeGreaterThanOrEqual(high);
  });

  it.each(ABYSS)('%s: an abyss from %f to %f km on side %i, behind its rail', (id, a, b, side, kinds) => {
    const { route, field } = world(id);
    const fixes = route.def.scenery.fixes!;
    let deep = 0, all = 0;
    for (let s = a * 1000 + 12; s < b * 1000 - 12; s += 12, all++) {
      const p = route.place(s, side * 16);
      if (route.elevationAt(s) - field.heightAt(p.x, p.z) > 2.5 || field.roadDistance(p.x, p.z) < 15) deep++;
      expect(fixes.rails!.some((q) => q.side === side && s >= q.from && s <= q.to && kinds.includes(q.kind)), `rail at ${s}`).toBe(true);
    }
    expect(deep / all).toBeGreaterThan(0.8);
  });

  it.each(WALL)('%s: a masonry wall from %f to %f km on side %i', (id, a, b, side) => {
    const walls = world(id).route.def.scenery.fixes!.walls!.filter((q) => q.side === side);
    expect(walls.some((q) => q.from <= a * 1000 + 5 && q.to >= b * 1000 - 5)).toBe(true);
  });

  it('Bouyon has its concrete rail on the right', () => {
    const rails = world('col-de-vence').route.def.scenery.fixes!.rails!;
    for (let s = 31150; s < 31850; s += 25) expect(rails.some((q) => q.side === 1 && q.kind === 'concrete' && s >= q.from && s <= q.to), `${s}`).toBe(true);
  });
});

describe('ride lists: segments, corner, houses', () => {
  const climbs = (id: Id) => getRoute(realLoopRoute(id)).climbs;

  it('Ghisallo is two climbs with the flat part between them, Sóller three', () => {
    const g = climbs('ghisallo');
    expect(g).toHaveLength(2);
    expect(g[1].start - g[0].end).toBeGreaterThan(2000);
    expect(climbs('soller-valldemossa')).toHaveLength(3);
  });

  it('the other way round there is a climb from Carros to Coursegoules', () => {
    const c = getRoute(realLoopRoute('col-de-vence')).reverseClimbs.find((q) => /Carros/.test(q.name))!;
    expect(c.end - c.start === 0).toBe(false);
    expect(c.avgGrade).toBeGreaterThan(0.02);
  });

  it('the corner at the foot of the Col de Vence is round', () => {
    const { route } = world('col-de-vence');
    let worst = Infinity;
    for (let i = Math.round(4030 / ROUTE_DS); i < 4110 / ROUTE_DS; i++) {
      const t = (k: number) => Math.atan2(route.z[k + 2] - route.z[k - 2], route.x[k + 2] - route.x[k - 2]);
      const d = Math.abs(Math.atan2(Math.sin(t(i + 2) - t(i - 2)), Math.cos(t(i + 2) - t(i - 2))));
      worst = Math.min(worst, (4 * ROUTE_DS) / Math.max(1e-6, d));
    }
    expect(worst).toBeGreaterThan(7);
  });

  it.each([['col-de-vence', 15.0, 15.3, R], ['col-de-vence', 18.56, 18.78, R], ['col-de-vence', 34.5, 34.8, L]] as [Id, number, number, number][])('%s: no house from %f to %f km on side %i', (id, a, b, side) => {
    const { route, field } = world(id);
    const site = new Site(route, field, new Props(), 'mediterranean' as never);
    expect(site.keptEmpty(((a + b) / 2) * 1000, side)).toBe(true);
  });

  it('about ten houses at 23.8-24.2 km, and some in Le Cougnet before Vence', () => {
    const homes = homesOf(world('col-de-vence').route)!;
    const near = homes.filter((h) => h[0] >= 23780 && h[0] <= 24240 && h[7] === 0);
    expect(near.length).toBeGreaterThanOrEqual(8);
    expect(near.length).toBeLessThanOrEqual(16);
    expect(homes.filter((h) => h[0] < 1200).length).toBeGreaterThan(8);
  });

  it('Els Àngels: no car on the grass, no side road over the tunnel', () => {
    const { route, field } = world('els-angels');
    const site = new Site(route, field, new Props(), 'mediterranean' as never);
    let cars = 0;
    site.car = () => void cars++;
    buildSettlements(site, planTowns(route), []);
    expect(site.buildings).toBeGreaterThan(1000);
    expect(cars).toBe(0);
    const p = route.place(8760, 0);
    for (const r of route.def.sideRoads ?? []) for (let i = 0; i + 1 < r.p.length; i += 2) expect(Math.hypot(r.p[i] - p.x, r.p[i + 1] - p.z), 'road over the bore').toBeGreaterThan(6);
  });

  it('Ghisallo: no pylon within 10 m of the road at 17.3 km', () => {
    const { route } = world('ghisallo');
    const text = JSON.stringify(JSON.parse(fs.readFileSync(new URL('../routes/real/objects/ghisallo.json', import.meta.url), 'utf8')));
    expect(text.length).toBeGreaterThan(10);
    const p = route.place(17300, 0);
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') {
        const o = v as { x?: unknown; z?: unknown };
        if (typeof o.x === 'number' && typeof o.z === 'number' && Math.hypot(o.x - p.x, o.z - p.z) < 120) {
          let d = Infinity;
          for (let i = 0; i < route.count; i++) d = Math.min(d, Math.hypot(route.x[i] - o.x, route.z[i] - o.z));
          expect(d).toBeGreaterThan(9);
        }
        Object.values(v).forEach(walk);
      }
    };
    walk(JSON.parse(text));
  });

  it('every route has its own houses, its look and mapped water', () => {
    for (const id of IDS) {
      const { route } = world(id);
      expect(homesOf(route)!.length, id).toBeGreaterThan(200);
      expect(route.def.scenery.houses?.look, id).toBeTruthy();
      expect(route.def.track!.places!.rivers?.length, id).toBeGreaterThan(0);
    }
  });
});

describe('second ride, 30 December 2026', () => {
  it('Vaals: no house is a strong orange or red', () => {
    const look = houseLook('limburg')!;
    for (const c of [...look.palette.walls, ...Object.values(look.walls ?? {}).flat()]) {
      const hsl = new THREE.Color(c).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
      expect(hsl.l, c.toString(16)).toBeGreaterThan(0.6);
      expect(hsl.s, c.toString(16)).toBeLessThan(0.6);
    }
  });

  it('Ghisallo: no houses at 7.27 km on the left, a small grey chapel turned round at 8.08 km', () => {
    const homes = homesOf(world('ghisallo').route)!;
    expect(homes.filter((h) => h[1] === L && h[0] > 7240 && h[0] < 7310)).toHaveLength(0);
    const chapel = homes.filter((h) => h[1] === L && h[0] > 8030 && h[0] < 8100);
    expect(chapel).toHaveLength(1);
    expect(HOME_KINDS[chapel[0][7]]).toBe('greychapel');
    expect(chapel[0][4]).toBeCloseTo(-1.33 + Math.PI, 2);
    expect(chapel[0][5] * chapel[0][6]).toBeLessThan((7.8 * 6.7) / 4);
  });

  it('Col de Vence at 28.59 km: the stream lies on the floor of the valley', () => {
    const { route, field } = world('col-de-vence');
    let n = 0;
    for (const r of route.def.track!.places!.rivers!) for (let i = 0; i < r.x.length; i++) {
      const near = field.nearestRoad(r.x[i], r.z[i]);
      if (!near || Math.abs(near.i * ROUTE_DS - 28590) > 60 || field.roadDistance(r.x[i], r.z[i]) > 80) continue;
      n++;
      expect(r.y[i]).toBeLessThan(route.y[near.i] - 20);
      expect(r.y[i] - field.heightAt(r.x[i], r.z[i])).toBeLessThan(2.4);
    }
    expect(n).toBeGreaterThan(3);
  });

  it.each([['aspin-ancizan', 'aure'], ['san-pellegrino-valles', 'fiemme'], ['sella-ronda', 'ladin']])('%s has its valley\'s own houses (%s)', async (id, look) => {
    await ensureLoop(id as never);
    expect(realLoopRoute(id as never).scenery.houses?.look).toBe(look);
  });
});
