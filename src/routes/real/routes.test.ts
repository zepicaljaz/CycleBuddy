// Real routes (list A: famous loops on their real roads, src/routes/real/routes). After building or
// rebuilding one with scripts/real-track/build-loop.mjs: `npm run route-index` (sets
// UPDATE_ROUTE_INDEX=1, which rewrites routeIndex.json from what the routes build).
import { beforeAll, describe, expect, it } from 'vitest';
import { RIDE_REGIONS } from '../regions';
import { getRoute, riddenClimbs, Route, ROUTE_DS, routeStarts, WORK_TUNNEL } from '../route';
import type { RouteDef } from '../types';
import { ensureLoop, isRealLoop, isRealRoute, loopReady, realLoopIds, realLoopRoute, realRouteIds, routeCountry, routeRegion, routeStats, type RouteIndexRow } from './loops';

// The project ships no Node types: node:fs comes in untyped (see propAssets.test.ts).
const FS = 'node:fs';
const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

const IDS = realRouteIds().sort();
type Config = { region: string; segments?: { name: string; at: [number, number] }[]; climbs: { name: string; profile?: { sources: string[] } }[]; towns: { name: string }[] };
const { ROUTES } = (await import(/* @vite-ignore */ new URL('../../../scripts/real-track/routes.mjs', import.meta.url).href)) as { ROUTES: Record<string, Config> };

describe('real routes: loading and index', () => {
  it('builds none before it is fetched, and is not a landscape loop', async () => {
    expect(IDS.length).toBeGreaterThan(0);
    const id = IDS[0];
    expect(isRealRoute(id)).toBe(true);
    expect(isRealLoop(id)).toBe(true);
    expect(realLoopIds()).not.toContain(id);
    expect(loopReady(id)).toBe(false);
    expect(() => realLoopRoute(id)).toThrow(/not loaded/);
    await ensureLoop(id);
    expect(loopReady(id)).toBe(true);
  });

  it('index matches the routes (run `npm run route-index` after building one)', async () => {
    await Promise.all(IDS.map(ensureLoop));
    const fresh: Record<string, RouteIndexRow> = {};
    for (const id of IDS) {
      const def = realLoopRoute(id);
      const route = getRoute(def);
      fresh[id] = { name: def.name, description: def.description, difficulty: def.difficulty, country: routeCountry(id), region: routeRegion(id), length: route.length, ascent: route.totalAscent };
    }
    if (env.UPDATE_ROUTE_INDEX) {
      const fs = await import(/* @vite-ignore */ FS);
      const body = IDS.map((id) => `  ${JSON.stringify(id)}: ${JSON.stringify(fresh[id])}`).join(',\n');
      fs.writeFileSync(new URL('./routeIndex.json', import.meta.url), `{\n${body}\n}\n`);
      return;
    }
    for (const id of IDS) expect(routeStats(id), id).toEqual(fresh[id]);
  });

  it('every route has a builder config and is not a generated loop', () => {
    const generated = new Set(RIDE_REGIONS.flatMap((r) => r.routes));
    for (const id of IDS) {
      expect(ROUTES[id], `${id} in scripts/real-track/routes.mjs`).toBeDefined();
      expect(generated.has(id), id).toBe(false);
    }
  });
});

describe('real routes: the road', () => {
  for (const id of IDS) {
    describe(id, () => {
      let def: RouteDef;
      let route: Route;
      beforeAll(async () => {
        await ensureLoop(id);
        def = realLoopRoute(id);
        route = getRoute(def);
      });

      it('is a loop that closes', () => {
        expect(route.length).toBeGreaterThan(12_000);
        expect(route.length).toBeLessThan(200_000);
        const last = route.count - 1;
        expect(Math.hypot(route.x[last] - route.x[0], route.z[last] - route.z[0])).toBeLessThan(ROUTE_DS * 4);
        expect(Math.abs(route.y[last] - route.y[0])).toBeLessThan(1);
        expect(def.track?.loop).toBe(true);
      });

      it('stays under the trainer limit, with no jump in the road', () => {
        let worst = 0;
        let jump = 0;
        for (let i = 0; i < route.count; i++) {
          worst = Math.max(worst, Math.abs(route.grade[i]));
          if (i) jump = Math.max(jump, Math.abs(route.grade[i] - route.grade[i - 1]));
        }
        expect(worst).toBeLessThan(0.16);
        // Grade changes by under 3 points from one 2 m sample to the next: no step in the road.
        expect(jump).toBeLessThan(0.03);
      });

      it('has its named climbs in config order, each from a published profile', () => {
        const cfg = ROUTES[id];
        // `segments`: set stretches in place of the published climbs, each inside one of them or a climb of its own (Sóller to Deià).
        const named: { name: string }[] = cfg.segments ?? cfg.climbs;
        expect(route.climbs.map((c) => c.name)).toEqual(named.map((c) => c.name));
        route.climbs.forEach((c, k) => {
          const at = cfg.segments?.[k].at;
          if (at) expect(Math.abs(c.start - at[0]) + Math.abs(c.end - at[1]), c.name).toBeLessThan(8);
        });
        for (const c of cfg.climbs) expect(c.profile?.sources.length, `${c.name} sources`).toBeGreaterThan(0);
        for (const c of route.climbs) {
          expect(c.avgGrade).toBeGreaterThan(0.03);
          expect(c.start).toBeGreaterThan(200);
          expect(c.end).toBeLessThan(route.length);
        }
        expect(riddenClimbs(route, true).length).toBe(route.reverseClimbs.length);
        expect(routeStarts(route)[0].s).toBe(0);
      });

      it('has its real towns, each with OpenStreetMap houses', () => {
        const names = (def.towns ?? []).map((t) => t.name);
        // In ride order, which need not be the config's (Cheddar is passed last, at the finish).
        expect([...names].sort()).toEqual(ROUTES[id].towns.map((t) => t.name).sort());
        for (const t of def.towns ?? []) expect(t.real?.osm, `${t.name} houses (buildings.mjs ${id})`).toBeGreaterThan(0);
      });

      it('never crosses or runs over itself, except over or under a mapped bridge or tunnel', () => {
        // Segments more than 60 m apart along the lap that intersect, or pass within 3 m
        // (Arabba's roundabout turned the line back over itself, Dec 2026).
        const n = route.count;
        const cell = 20;
        const grid = new Map<number, number[]>();
        const key = (x: number, z: number) => Math.floor(x / cell) * 100003 + Math.floor(z / cell);
        for (let i = 0; i < n; i++) {
          const k = key(route.x[i], route.z[i]);
          (grid.get(k) ?? grid.set(k, []).get(k)!).push(i);
        }
        const bad: string[] = [];
        for (let i = 0; i < n; i++) {
          if (route.work?.[i]) continue;
          const cx = Math.floor(route.x[i] / cell), cz = Math.floor(route.z[i] / cell);
          for (let a = -1; a <= 1; a++) {
            for (let b = -1; b <= 1; b++) {
              for (const j of grid.get((cx + a) * 100003 + cz + b) ?? []) {
                const along = Math.min(Math.abs(i - j), n - Math.abs(i - j)) * ROUTE_DS;
                if (along < 60 || route.work?.[j] || j < i) continue;
                if (Math.hypot(route.x[i] - route.x[j], route.z[i] - route.z[j]) < 3) bad.push(`${(i * ROUTE_DS / 1000).toFixed(2)} km on ${(j * ROUTE_DS / 1000).toFixed(2)} km`);
              }
            }
          }
        }
        expect(bad.slice(0, 5)).toEqual([]);
      });

      it('shows its region, and draws the side roads it meets', () => {
        expect(routeRegion(id), `region in routes.mjs (${id})`).toBe(ROUTES[id].region);
        expect(routeRegion(id).length).toBeGreaterThan(2);
        // Only the main roads (sideroads.mjs MAIN): the file is there, the list may be short.
        expect(def.sideRoads, `sideroads/${id}.json (sideroads.mjs ${id})`).toBeDefined();
      });

      it('has its tunnels and bridges from OpenStreetMap, covered in the road marks', () => {
        expect(def.works?.length, `works/${id}.json (works.mjs ${id})`).toBeGreaterThan(0);
        for (const w of def.works ?? []) {
          expect(w.to).toBeGreaterThan(w.from);
          expect(w.to).toBeLessThanOrEqual(route.length + 1);
        }
        const tunnels = (def.works ?? []).filter((w) => w.kind === 'tunnel');
        for (const w of tunnels) {
          const mid = Math.round((w.from + w.to) / 2 / ROUTE_DS);
          expect(route.work?.[mid], `tunnel at ${Math.round(w.from)} m`).toBe(WORK_TUNNEL);
        }
      });
    });
  }
});
