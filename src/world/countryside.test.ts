import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { COUNTRYSIDE, countrysideOf, type Countryside } from '../routes/countryside';
import { getRouteDef } from '../routes/definitions';
import { ensureAllTracks, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { ensureLoop, realLoopIds, realLoopRoute } from '../routes/real/loops';
import { hasRealObjects, loadRealObjects, REAL_OBJECT_ROADS, realObjectsOf } from '../routes/real/objects';
import { RETIRED_ROUTES, RIDE_REGIONS } from '../routes/regions';
import { getRoute, type Route } from '../routes/route';
import { DesertRocks, planDesertRocks } from './desertRocks';
import { FIELD_AREA_BUDGET, Fields, planFields, smoothStairs, traceLoops } from './fields';
import { Hayracks, planHayracks } from './hayracks';
import { PowerLines, planPowerLines } from './powerLines';
import { PROP_MODELS, registerPropAsset, toPropGeometry } from './propAssets';
import { Props } from './props';
import { planRailways, Railways } from './railway';
import { ROUTE_DS } from '../routes/route';
import { RAIL_TOP } from './trainMotion';
import { placeRealObjects } from './realObjects';
import { SkiLifts } from './skiLifts';
import { planRouteSigns, signRules } from './routeSigns';
import { planJunctions, planTowns } from './scenery';
import { EDGE, Site, styleFor } from './site';
import { ROAD_HALF_WIDTH, TerrainField } from './terrainField';
import { planVineyards, Vineyards } from './vineyards';
import { planWindFarm, WindTurbines } from './windTurbines';

// The Blender models from disk (the game fetches them; Node cannot): the placers skip a model
// that is not loaded, so without this every test here would pass on empty worlds.
const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);
const DIR = new URL('../assets/models/', import.meta.url);
const wanted = new Set<string>([...PROP_MODELS.vineyard, ...PROP_MODELS.crops, ...PROP_MODELS.farm, ...PROP_MODELS.pylons, ...PROP_MODELS.railway, ...PROP_MODELS.turbines, ...PROP_MODELS.desert, ...PROP_MODELS.desertArch]);
for (const f of fs.readdirSync(DIR) as string[]) {
  const name = f.replace(/\.glb$/, '');
  if (!f.endsWith('.glb') || !wanted.has(name.replace(/_far$/, ''))) continue;
  const u8 = new Uint8Array(fs.readFileSync(new URL(f, DIR)));
  const gltf = await new GLTFLoader().parseAsync(u8.slice().buffer, '');
  const g = toPropGeometry(gltf.scene as THREE.Object3D);
  if (g) registerPropAsset(name, g);
}
await ensureAllTracks();

function world(route: Route) {
  const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery: route.def.scenery, places: route.def.track?.places });
  const site = new Site(route, field, new Props(), styleFor(route));
  return { route, field, site, towns: planTowns(route) };
}

/** Lays out one world's countryside the way buildScenery does, and returns what it placed. */
function lay(route: Route, cs: Countryside) {
  const w = world(route);
  const { site, towns, field } = w;
  const spurs = planJunctions(route, field);
  const real = realObjectsOf(route.def.id);
  const rail = planRailways(site, cs, real, spurs);
  if (rail.records.length) field.setSideRoads(new Float32Array(rail.records));
  const fields = new Fields(site);
  const lines = new PowerLines(site);
  const turbines = new WindTurbines(site);
  const racks = new Hayracks(site);
  const vines = new Vineyards(site);
  const rocks = new DesertRocks(site);
  if (real) placeRealObjects(real, { fields, vines, racks, lines, turbines, lifts: new SkiLifts(site) });
  else {
    planPowerLines(site, lines, towns, cs);
    planWindFarm(site, turbines, cs);
    planDesertRocks(site, rocks, towns, cs);
    planVineyards(site, vines, towns, cs);
    planHayracks(site, racks, towns, cs);
    planFields(site, fields, towns, spurs, cs);
  }
  const signs = planRouteSigns(site, towns, spurs, real, signRules(cs, null), rail.paths.flatMap((p) => p.crossings ?? []));
  return { ...w, rail, fields, lines, turbines, racks, vines, rocks, signs };
}

describe('countryside table', () => {
  const visible = RIDE_REGIONS.flatMap((r) => r.routes).filter((id) => !RETIRED_ROUTES.has(id));
  it('lists every generated world and every landscape loop', () => {
    for (const id of [...visible, ...realLoopIds()]) expect(COUNTRYSIDE[id], id).toBeDefined();
  });

  it('keeps the rare things rare: turbines and railways in a few worlds, desert rocks in deserts only', () => {
    const all = [...visible, ...realLoopIds()];
    const turbines = all.filter((id) => (COUNTRYSIDE[id].windTurbines ?? 0) > 0);
    const rail = all.filter((id) => COUNTRYSIDE[id].railway);
    const hay = all.filter((id) => (COUNTRYSIDE[id].hayracks ?? 0) > 0);
    expect(turbines.length).toBeGreaterThan(2);
    // Domen, 2026-12-17: more turbines, still not everywhere.
    expect(turbines.length).toBeLessThan(all.length * 0.3);
    expect(rail.length).toBeGreaterThan(2);
    expect(rail.length).toBeLessThan(all.length * 0.4);
    expect(hay.length).toBeLessThan(all.length * 0.25);
    for (const id of all) {
      const c = COUNTRYSIDE[id];
      if (c.desertRocks || c.roadArch) {
        const biome = RIDE_REGIONS.find((r) => r.routes.includes(id))?.id ?? '';
        expect(['desert'].includes(biome) || /gulch|mesa|escarp|dune|ember|sunflat/.test(id), id).toBe(true);
      }
    }
  });

  it('gives real roads nothing from the table', () => {
    for (const id of REAL_OBJECT_ROADS) expect(COUNTRYSIDE[id], id).toBeUndefined();
  });
});

describe('generated worlds', () => {
  for (const id of [
    'lowlands', 'gypsum-gulches', 'larch-gorge', 'tuscany',
    // The real-road replacements of generated loops (2026-12-18).
    'alpe-du-geant', 'giant-of-provence', 'dolomite-crown', 'pebble-shore', 'polder-lanes', 'cypress-ridges', 'headland-run',
    'almond-coast', 'spruce-rim', 'timber-ramps', 'flanders-lanes', 'gritstone-circuit', 'wall-lanes',
  ]) {
    it(`${id}: objects off the road, the water and each other`, async () => {
      await ensureLoop(id);
      let def;
      try {
        def = realLoopRoute(id);
      } catch {
        def = getRouteDef(id);
      }
      const route = getRoute(def);
      const cs = countrysideOf(route.def);
      const t0 = performance.now();
      const r = lay(route, cs);
      const ms = performance.now() - t0;
      // Laying it out must not slow the world's build down much.
      expect(ms, `${id} took ${Math.round(ms)} ms`).toBeLessThan(20000);
      if (cs.railway) {
        expect(r.rail.paths.length, 'railway').toBe(1);
        const p = r.rail.paths[0];
        for (let i = 0; i < p.x.length; i++) {
          if (p.flag[i] === 3) continue;
          expect(r.field.roadDistance(p.x[i], p.z[i]), `railway point ${i}`).toBeGreaterThan(30);
        }
      } else expect(r.rail.paths.length).toBe(0);
      if ((cs.windTurbines ?? 0) > 0) expect(r.turbines.count).toBeGreaterThan(1);
      else expect(r.turbines.count).toBe(0);
      if ((cs.desertRocks ?? 0) > 0) expect(r.rocks.count).toBeGreaterThan(10);
      else expect(r.rocks.count).toBe(0);
      // Steep valleys keep few (no field on a slope, FIELD_SLOPE: 2026-12-18).
      if ((cs.fields ?? 0) > 0.3) expect(r.fields.count).toBeGreaterThan(1);
      // Field edges run straight or follow the road, never in steps (Domen, 2026-12-16).
      expect(r.fields.jogs.length / 2, `${id}: steps in field edges`).toBe(0);
      if ((cs.hayracks ?? 0) > 0) expect(r.racks.count).toBeGreaterThan(0);
      else expect(r.racks.count).toBe(0);
      for (let i = 0; i < r.racks.spots.length; i += 3) {
        expect(r.field.roadDistance(r.racks.spots[i], r.racks.spots[i + 1])).toBeGreaterThan(EDGE + 2);
      }
      // Signs: by the road, never on it.
      expect(r.signs.length).toBeGreaterThan(0);
      for (const s of r.signs) {
        const d = r.field.roadDistance(s.x, s.z);
        expect(d, s.face).toBeGreaterThan(ROAD_HALF_WIDTH + 0.8);
        expect(d, s.face).toBeLessThan(ROAD_HALF_WIDTH + 6);
      }
    });
  }
});

describe('real roads: only what OpenStreetMap maps', () => {
  for (const id of ['krvavec-cerklje', 'madeleine-la-chambre', 'galibier-valloire']) {
    it(id, async () => {
      expect(hasRealObjects(id)).toBe(true);
      const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get(id)!)).wide;
      await loadRealObjects(route);
      const real = realObjectsOf(id)!;
      expect(real.source).toMatch(/OpenStreetMap/);
      const r = lay(route, {});
      expect(r.turbines.count).toBeLessThanOrEqual(real.turbines.length);
      expect(r.racks.count).toBeLessThanOrEqual(real.hayracks.length);
      expect(r.rocks.count).toBe(0);
      expect(r.rail.paths.length).toBeLessThanOrEqual(real.railways.length);
      if (!real.vineyards.length) expect(r.vines.count).toBe(0);
      if (!real.farmland.length) expect(r.fields.count).toBe(0);
      if (!real.powerLines.length) expect(r.lines.count).toBe(0);
    });
  }
  // The busiest real routes (Els Àngels: 68 power lines, 146 farm parcels) still lay out quickly.
  for (const id of ['els-angels', 'vaals-three-countries']) {
    it(`${id} (real route)`, async () => {
      await ensureLoop(id);
      const route = getRoute(realLoopRoute(id)).wide;
      await loadRealObjects(route);
      const real = realObjectsOf(id)!;
      const t0 = performance.now();
      const r = lay(route, {});
      const ms = performance.now() - t0;
      expect(ms, `${id} took ${Math.round(ms)} ms`).toBeLessThan(6000);
      expect(r.turbines.count).toBeLessThanOrEqual(real.turbines.length);
      expect(r.rocks.count).toBe(0);
      expect(r.racks.count).toBe(0);
      expect(r.lines.count).toBeLessThanOrEqual(real.powerLines.length);
      expect(r.fields.area).toBeLessThanOrEqual(FIELD_AREA_BUDGET);
      // OSM parcels keep their own corners; a step left is where a parcel meets the road at a slant
      // (2026-12-16: four on Els Àngels, one on Vaals, out of every field's edge).
      expect(r.fields.jogs.length / 2, `${id}: steps in field edges`).toBeLessThanOrEqual(5);
      // Every crossing of the ridden road is a level crossing: the track there at the road's
      // height (rail tops flush with the asphalt), a warning sign before it.
      for (const p of r.rail.paths) {
        for (const c of p.crossings ?? []) {
          const ri = Math.round(c / ROUTE_DS);
          let k = 0;
          for (let i = 1; i < p.x.length; i++) if (Math.hypot(p.x[i] - route.x[ri], p.z[i] - route.z[ri]) < Math.hypot(p.x[k] - route.x[ri], p.z[k] - route.z[ri])) k = i;
          expect(Math.abs(p.y[k] + RAIL_TOP - 0.18 - (route.y[ri] + 0.03)), `${id}: track height at the crossing at ${c} m`).toBeLessThan(0.5);
        }
      }
      if (id === 'els-angels') {
        expect(r.rail.paths.some((p) => p.crossings?.length), 'level crossings').toBe(true);
        expect(r.signs.some((g) => g.face === 'railgate'), 'level crossing sign').toBe(true);
        // The track runs on under the road at a crossing: nothing of it above the asphalt.
        const rails = new Railways(r.site, r.rail.paths);
        let under = 0;
        rails.group.traverse((o) => {
          if (!(o instanceof THREE.Mesh) || !o.name.startsWith('rail-track')) return;
          const a = o.geometry.getAttribute('position').array as Float32Array;
          for (let k = 0; k < a.length; k += 3) {
            const x = a[k] + o.position.x;
            const z = a[k + 2] + o.position.z;
            const nr = r.field.nearestRoad(x, z);
            if (!nr || nr.i >= route.count || nr.d >= ROAD_HALF_WIDTH) continue;
            under++;
            expect(a[k + 1], `track vertex over the asphalt at ${nr.i * ROUTE_DS} m`).toBeLessThan(route.y[nr.i] + 0.015);
          }
        });
        expect(under, 'track pieces run on under the road').toBeGreaterThan(0);
        expect(rails.roadGaps()[-1].length).toBe(rails.roadGaps()[1].length);
        expect(rails.roadGaps()[1].length).toBeGreaterThan(0);
        // Girona's high-speed line runs in a tunnel under the town (OSM): no crossing there.
        const crossed = r.rail.paths.flatMap((p) => p.crossings ?? []);
        expect(crossed.filter((c) => c > 14400 && c < 14700), 'crossing over a mapped tunnel').toEqual([]);
        // Beside the road the ground stays under the ballast, up to the asphalt's edge.
        const { crossings } = rails as unknown as { crossings: { line: { line: { at(s: number): { x: number; y: number; z: number; heading: number } } }; s: number; roadS: number }[] };
        for (const c of crossings) {
          for (const dir of [-1, 1]) {
            let s = c.s;
            for (let k = 0; k < 200; k++) {
              s += dir * 0.25;
              const p = c.line.line.at(s);
              if (r.field.roadDistance(p.x, p.z) > ROAD_HALF_WIDTH + 0.1) break;
            }
            for (let t = 0; t < 20; t += 0.5) {
              const p = c.line.line.at(s + dir * t);
              for (const w of [-1.6, -0.8, 0, 0.8, 1.6]) {
                const x = p.x - Math.sin(p.heading) * w;
                const z = p.z + Math.cos(p.heading) * w;
                if (r.field.roadDistance(x, z) < ROAD_HALF_WIDTH + 0.1) continue;
                expect(r.field.groundMesh(x, z).y, `ground over the ballast at the crossing at ${Math.round(c.roadS)} m`).toBeLessThan(p.y + 0.18);
              }
            }
          }
        }
      }
      (globalThis as { process?: { stdout: { write(s: string): void } } }).process?.stdout.write(`${id}: ${Math.round(ms)} ms, lines ${r.lines.count}, rail ${r.rail.paths.length}, turbines ${r.turbines.count}, fields ${r.fields.count}, vines ${r.vines.count}, signs ${r.signs.length}\n`);
    });
  }
});

describe('field edges', () => {
  it('eases a staircase along a slanted edge onto one line', () => {
    // A field cut on a 2.5 m grid by an edge at 45°: the cells leave a stair of 2.5 m steps.
    const nu = 24;
    const nv = 24;
    const inside = new Uint8Array(nu * nv);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) if (j <= i) inside[j * nu + i] = 1;
    const pu = new Float32Array((nu + 1) * (nv + 1));
    const pv = new Float32Array((nu + 1) * (nv + 1));
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        pu[j * (nu + 1) + i] = i * 2.5;
        pv[j * (nu + 1) + i] = j * 2.5;
      }
    }
    const loops = traceLoops(inside, nu, nv);
    expect(loops.length).toBe(1);
    // Off the stair's mid line (v = u + 1.25), on its middle stretch, before and after.
    const off = (k: number) => Math.abs(pv[k] - (pu[k] + 1.25)) / Math.SQRT2;
    const middle = loops[0].filter((k) => pu[k] > 15 && pu[k] < 45 && pv[k] > 0.1 && pu[k] < 59);
    expect(Math.max(...middle.map(off))).toBeGreaterThan(0.8);
    smoothStairs(loops[0], pu, pv);
    expect(Math.max(...middle.map(off))).toBeLessThan(0.15);
    // The field's own corners stay put.
    expect(pu[0]).toBe(0);
    expect(pv[nv * (nu + 1) + nu]).toBe(nv * 2.5);
  });

  it('lays a one-cell bump onto the edge and keeps a cut-out round a house', () => {
    // A 50 m square field on a 2.5 m grid, one cell column sticking out 2.5 m for 5 m on its west
    // side (Polder Lanes, 2026-12-19) and a 7.5 m cut-out round a house on its south side.
    const nu = 24;
    const nv = 24;
    const inside = new Uint8Array(nu * nv);
    for (let j = 2; j < 22; j++) for (let i = 2; i < 22; i++) inside[j * nu + i] = 1;
    for (const j of [10, 11]) inside[j * nu + 1] = 1;
    for (let j = 2; j < 5; j++) for (let i = 8; i < 11; i++) inside[j * nu + i] = 0;
    const pu = new Float32Array((nu + 1) * (nv + 1));
    const pv = new Float32Array((nu + 1) * (nv + 1));
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        pu[j * (nu + 1) + i] = i * 2.5;
        pv[j * (nu + 1) + i] = j * 2.5;
      }
    }
    const loops = traceLoops(inside, nu, nv);
    expect(loops.length).toBe(1);
    const bump = loops[0].filter((k) => pu[k] < 4.9);
    expect(bump.length).toBeGreaterThan(0);
    smoothStairs(loops[0], pu, pv);
    for (const k of bump) expect(pu[k]).toBeCloseTo(5, 3);
    // The house's cut-out keeps its corners.
    for (const [i, j] of [[8, 5], [11, 5], [8, 2], [11, 2]]) {
      expect(pu[j * (nu + 1) + i]).toBe(i * 2.5);
      expect(pv[j * (nu + 1) + i]).toBe(j * 2.5);
    }
  });
});
