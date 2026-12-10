// Real routes (list A: famous loops on their real roads, src/routes/real/routes). After building or
// rebuilding one with scripts/real-track/build-loop.mjs: `npm run route-index` (sets
// UPDATE_ROUTE_INDEX=1, which rewrites routeIndex.json from what the routes build).
import { beforeAll, describe, expect, it } from 'vitest';
import { RIDE_REGIONS } from '../regions';
import { getRoute, riddenClimbs, Route, ROUTE_DS, routeStarts, WORK_TUNNEL } from '../route';
import type { RouteDef } from '../types';
import { ensureLoop, isRealLoop, isRealRoute, loopReady, realLoopIds, realLoopRoute, realRouteIds, routeCountry, routeStats, type RouteIndexRow } from './loops';

// The project ships no Node types: node:fs comes in untyped (see propAssets.test.ts).
const FS = 'node:fs';
const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

const IDS = realRouteIds().sort();
type Config = { climbs: { name: string; profile?: { sources: string[] } }[]; towns: { name: string }[] };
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
      fresh[id] = { name: def.name, description: def.description, difficulty: def.difficulty, country: routeCountry(id), length: route.length, ascent: route.totalAscent };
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
        expect(route.climbs.map((c) => c.name)).toEqual(cfg.climbs.map((c) => c.name));
        for (const c of cfg.climbs) expect(c.profile?.sources.length, `${c.name} sources`).toBeGreaterThan(0);
        for (const c of route.climbs) {
          expect(c.avgGrade).toBeGreaterThan(0.03);
          expect(c.start).toBeGreaterThan(200);
          expect(c.end).toBeLessThan(route.length);
        }
        expect(riddenClimbs(route, true).length).toBe(route.climbs.length);
        expect(routeStarts(route)[0].s).toBe(0);
      });

      it('has its real towns, each with OpenStreetMap houses', () => {
        const names = (def.towns ?? []).map((t) => t.name);
        expect(names).toEqual(ROUTES[id].towns.map((t) => t.name));
        for (const t of def.towns ?? []) expect(t.real?.osm, `${t.name} houses (buildings.mjs ${id})`).toBeGreaterThan(0);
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
