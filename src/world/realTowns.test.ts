// Real towns on the real roads: built from their mapped houses (src/routes/real/towns/),
// as many as OpenStreetMap has and no more, inside the real street's extent.
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ensureAllTracks, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { ensureLoop, isRealRoute, realLoopRoute } from '../routes/real/loops';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROUTE_DS, type Route } from '../routes/route';
import type { DemGrid } from '../routes/types';
import { placeChalets } from './chalets';
import { placeHuts } from './pasiega';
import { Props } from './props';
import { planTowns, type TownSpan } from './scenery';
import { buildSettlements, REAL_VILLAGE } from './settlement';
import { Site, styleFor } from './site';
import { ROAD_HALF_WIDTH, TerrainField } from './terrainField';

// Name boards draw text on a canvas; Node has none. A blank texture stands in.
vi.mock('./textures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./textures')>()),
  textTexture: () => new THREE.Texture(),
}));

await ensureAllTracks();

// The project ships no Node types: node:fs comes in untyped (see propAssets.test.ts).
const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);
const TOWN_FILES = import.meta.glob('../routes/real/towns/*.json', { eager: true, import: 'default' }) as Record<
  string,
  { towns: { name: string; fromM: number; toM: number; osm: { all: number; houses: number; front: number }; front: [number, number][]; back: [number, number][]; fewer?: boolean }[] }
>;
const ROADS = Object.keys(TOWN_FILES).map((p) => p.slice(p.lastIndexOf('/') + 1, -'.json'.length)).sort();
// Real routes (list A) have their towns here too; they load like the loops.
for (const id of ROADS) if (isRealRoute(id)) await ensureLoop(id);

function world(id: string) {
  const route = getRoute(isRealRoute(id) ? realLoopRoute(id) : realClimbRoute(REAL_CLIMB_MAP.get(id)!)).wide;
  const t = route.def.track!.terrain!;
  const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${t.file}`, import.meta.url));
  const u16 = new Uint16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  const dem: DemGrid[] = splitGrids(u16, t.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
  // The town mask as World builds it: the bench stays flat through a town (TerrainField).
  const town = new Uint8Array(route.count);
  for (const span of planTowns(route)) {
    const a = Math.max(0, Math.floor((span.s0 - 24) / ROUTE_DS));
    const b = Math.min(route.count - 1, Math.ceil((span.s1 + 24) / ROUTE_DS));
    for (let i = a; i <= b; i++) town[i] = 1;
  }
  const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery: route.def.scenery, places: route.def.track?.places, dem, town });
  return { route, field };
}

/** Buildings per town, built on a fresh site. */
function count(route: Route, field: TerrainField, towns: TownSpan[]): number[] {
  const site = new Site(route, field, new Props(), styleFor(route));
  const built: number[] = [];
  buildSettlements(site, towns, [], built);
  // A road with every house at its own outline (Los Machucos) has them from pasiega.ts instead.
  if (route.def.track?.places?.huts?.some((h) => h.house)) {
    const houses = placeHuts(site).filter((h) => h.house);
    return towns.map((t) => houses.filter((h) => {
      const near = field.nearestRoad(h.x, h.z);
      if (!near) return false;
      const back = route.retraceOf ? route.retraceOf[near.i] : -1;
      const s = (back >= 0 ? back : near.i) * ROUTE_DS;
      return s > t.s0 - 60 && s < t.s1 + 60;
    }).length);
  }
  return built;
}

/** The towns as they were before the real data: the track's configured spans, generated streets. */
function configured(route: Route): TownSpan[] {
  // A real route has no generated towns to compare with.
  const list = (route.def.track as unknown as { towns?: { name: string; fromM: number; toM: number }[] }).towns ?? [];
  return list.map((t) => {
    const mid = (t.fromM + t.toM) / 2;
    const half = Math.max(180, t.toM - t.fromM) / 2;
    return { name: t.name, s0: Math.max(0, mid - half), s1: mid + half };
  });
}

const rows: string[] = [];

/**
 * Measured exceptions on the real routes (Dec 2026), each with its reason. Nothing is missing
 * from the ground or left open; the town is only thinner or has a few more garages.
 * - The perched villages on the Col de Vence loop (Coursegoules, Bouyon, Le Broc, Gattières):
 *   packed tight on steep spurs beside the road; the game's houses need more room than their
 *   footprints, so 24-32 % of their mapped buildings stand (92/319, 55/230, 77/313, 272/859).
 * - Rocca Pietore (Passo Fedaia): the same, the steepest and tightest of that road's eight
 *   villages (houses 13 m apart, a fifth of them on ground over 35 %): 24 of 63 houses stand.
 * Villages build no more than OpenStreetMap maps: a yard's garage only while there is room
 * (`buildRealVillage`), so Llucalcari no longer needs an exception.
 */
const MIN_SHARE: Record<string, number> = { Coursegoules: 0.28, Bouyon: 0.23, 'Le Broc': 0.24, Gattières: 0.31, 'Rocca Pietore': 0.38 };
const MAX_EXTRA: Record<string, number> = {};

describe('real towns from OpenStreetMap', () => {
  for (const id of ROADS) {
    it(`${id}: every town is built from its mapped houses, no bigger than the real one`, () => {
      const { route, field } = world(id);
      const towns = planTowns(route);
      const file = TOWN_FILES[`../routes/real/towns/${id}.json`];
      const before = count(route, field, configured(route));
      const after = count(route, field, towns);
      file.towns.forEach((real, k) => {
        // A town the lap's start line cuts in two has two entries of one name: the nearer one is it.
        const mid = (real.fromM + real.toM) / 2;
        const named = towns.filter((t) => t.name === real.name);
        const town = named.sort((a, b) => Math.abs((a.s0 + a.s1) / 2 - mid) - Math.abs((b.s0 + b.s1) / 2 - mid))[0];
        expect(town, real.name).toBeDefined();
        expect(town.real, real.name).toBeDefined();
        // The street is the real one: as long as the mapped houses reach (at least 60 m).
        // (`fixes.townFrom`, asked for after a ride: from there on, with the houses mapped from there on.)
        const start = route.def.scenery.fixes?.townFrom?.[real.name] ?? real.fromM;
        expect(town.s1 - town.s0, real.name).toBeCloseTo(Math.max(60, real.toM - start), -1);
        const listed = [...real.front, ...real.back].map(([rel]) => rel + (real.fromM + real.toM) / 2);
        const past = start === real.fromM ? 1 : listed.filter((m) => m >= start).length / listed.length;
        const i = towns.indexOf(town);
        // A town with every house at its outline (chalets.ts) is held to that list, in its own test below.
        if (route.def.track?.places?.chalets?.some((t) => t.town === real.name)) return;
        // Every mapped house at its own place (mappedHomes.ts): most of that list stands, and nothing else does.
        const homes = route.def.track?.places?.homes;
        if (homes) {
          const own = homes.filter(([s]) => s >= town.s0 - 6 && s <= town.s1 + 6).length;
          expect(after[i], real.name).toBeLessThanOrEqual(own);
          expect(after[i], real.name).toBeGreaterThanOrEqual(Math.floor(own * 0.7));
          return;
        }
        // A town of single houses set by hand (`fixes.homes`) has those and no others.
        const single = route.def.scenery.fixes?.homes?.[real.name];
        if (single) {
          expect(after[i], real.name).toBeLessThanOrEqual(single.length);
          expect(after[i], real.name).toBeGreaterThan(single.length * 0.8);
          return;
        }
        // No more buildings than OpenStreetMap maps there (garages count), and most of its houses stand.
        expect(after[i], real.name).toBeLessThanOrEqual(Math.max(real.osm.all * past * 1.25, real.osm.all * past + (MAX_EXTRA[real.name] ?? 6)));
        // (A town thinned out after a ride, `FEWER` in buildings.mjs: most of the houses left on its list.)
        const asked = real.fewer ? real.front.length + real.back.length : real.osm.houses * past;
        expect(after[i], real.name).toBeGreaterThanOrEqual(Math.floor(asked * (MIN_SHARE[real.name] ?? 0.4)));
        if (real.fewer) expect(after[i], real.name).toBeLessThan(real.osm.houses * 0.6);
        rows.push(`| ${real.name} (${id}) | ${real.osm.all} | ${real.osm.houses} | ${before[k] ?? '–'} | ${after[i]} | ${real.osm.front < REAL_VILLAGE ? 'village' : 'town'} |`);
      });
    }, 240_000);
  }

  it('Méribel and Le Chandon: the mapped chalets stand, clear of the road, and Le Chandon is off it', () => {
    const { route, field } = world('loze-brides-les-bains');
    const site = new Site(route, field, new Props(), styleFor(route));
    const lists = route.def.track!.places!.chalets!;
    expect(lists.map((t) => t.town)).toEqual(['Chandon', 'Méribel']);
    for (const t of lists) {
      const before = site.boxes().length;
      const stood = placeChalets(site, t.town);
      console.log(`${t.town}: ${stood} of ${t.houses.length} mapped houses stand`);
      expect(stood, t.town).toBeGreaterThan(t.houses.length * 0.85);
      expect(stood).toBeLessThanOrEqual(t.houses.length);
      const boxes = site.boxes().slice(before);
      for (let k = 0; k < boxes.length; k += 8) {
        const [x, z, c, s, hl, hw, y, h] = boxes.slice(k, k + 8);
        let near = Infinity;
        for (let a = -1; a <= 1.001; a += 0.1) for (let b = -1; b <= 1.001; b += 0.1) near = Math.min(near, field.roadDistance(x + c * a * hl + s * b * hw, z - s * a * hl + c * b * hw));
        expect(near, `${t.town} at ${x.toFixed(0)}, ${z.toFixed(0)}`).toBeGreaterThan(t.town === 'Chandon' ? 20 : ROAD_HALF_WIDTH + 1);
        // On the ground, not over it or under it.
        expect(y).toBeLessThan(field.heightAt(x, z) + 0.3);
        expect(y + h).toBeGreaterThan(field.heightAt(x, z) + 1.5);
      }
    }
    const signs = site.props.group.children.filter((m) => m.name === 'hotel-sign');
    expect(signs.length).toBeGreaterThanOrEqual(7);
  });

  it('prints the table', () => {
    const table = ['| Town (road) | OSM buildings | OSM houses | in game before | after | built as |', '|---|---|---|---|---|---|', ...rows].join('\n');
    console.log(table);
    if ((globalThis as { process?: { env?: Record<string, string> } }).process?.env?.TOWN_TABLE) fs.writeFileSync(new URL('../../town-table.md', import.meta.url), table);
  });
});
