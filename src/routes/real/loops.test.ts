// Real loops (src/routes/real/loops). After building or rebuilding one with
// scripts/real-track/build-loop.mjs: `npm run loop-index` (sets UPDATE_LOOP_INDEX=1, which
// rewrites loopIndex.json from what the loops build).
import { beforeAll, describe, expect, it } from 'vitest';
import { RIDE_REGIONS } from '../regions';
import { getRoute, riddenClimbs, Route, ROUTE_DS, routeStarts } from '../route';
import type { RouteDef } from '../types';
import { ensureAllLoops, ensureLoop, isRealLoop, loopLandscape, loopReady, loopStats, realLoopIds, realLoopRoute, type LoopIndexRow, OLD_NAMES } from './loops';

// The project ships no Node types: node:fs comes in untyped (see propAssets.test.ts).
const FS = 'node:fs';
const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

const IDS = realLoopIds().sort();

describe('real loops: loading and index', () => {
  it('builds none before it is fetched', async () => {
    expect(IDS.length).toBeGreaterThan(0);
    const id = IDS[0];
    expect(isRealLoop(id)).toBe(true);
    expect(isRealLoop('oakwood')).toBe(false);
    expect(loopReady(id)).toBe(false);
    expect(() => realLoopRoute(id)).toThrow(/not loaded/);
    await ensureLoop(id);
    expect(loopReady(id)).toBe(true);
  });

  it('index matches the loops (run `npm run loop-index` after building one)', async () => {
    await ensureAllLoops();
    const fresh: Record<string, LoopIndexRow> = {};
    for (const id of IDS) {
      const def = realLoopRoute(id);
      const route = getRoute(def);
      fresh[id] = { name: def.name, description: def.description, difficulty: def.difficulty, landscape: loopLandscape(id), length: route.length, ascent: route.totalAscent };
    }
    if (env.UPDATE_LOOP_INDEX) {
      const fs = await import(/* @vite-ignore */ FS);
      const body = IDS.map((id) => `  ${JSON.stringify(id)}: ${JSON.stringify(fresh[id])}`).join(',\n');
      fs.writeFileSync(new URL('./loopIndex.json', import.meta.url), `{\n${body}\n}\n`);
      return;
    }
    for (const id of IDS) expect(loopStats(id), id).toEqual(fresh[id]);
  });

  it('every loop sits in a known landscape and its id is not a generated loop', () => {
    const regions = new Set(RIDE_REGIONS.flatMap((r) => r.landscapes));
    const generated = new Set(RIDE_REGIONS.flatMap((r) => r.routes));
    for (const id of IDS) {
      expect(regions.has(loopStats(id)?.landscape ?? ''), id).toBe(true);
      expect(generated.has(id), id).toBe(false);
    }
  });
});

describe('real loops: the road', () => {
  for (const id of IDS) {
    describe(id, () => {
      let def: RouteDef;
      let route: Route;
      beforeAll(async () => {
        await ensureLoop(id);
        def = realLoopRoute(id);
        route = getRoute(def);
      });

      it('is a loop of a sensible length that closes', () => {
        expect(route.length).toBeGreaterThan(12_000);
        expect(route.length).toBeLessThan(90_000);
        const last = route.count - 1;
        expect(Math.hypot(route.x[last] - route.x[0], route.z[last] - route.z[0])).toBeLessThan(ROUTE_DS * 4);
        expect(Math.abs(route.y[last] - route.y[0])).toBeLessThan(1);
      });

      it('stays under the trainer limit', () => {
        let worst = 0;
        for (let i = 0; i < route.count; i++) worst = Math.max(worst, Math.abs(route.grade[i]));
        expect(worst).toBeLessThan(0.16);
      });

      // A finger of road ridden out and back leaves its two legs side by side, 7 m apart on Dolomite Crown (km 5.9): the road drawn
      // twice (Domen, 2026-12-18). Hairpins are fine (their legs are at different heights and part at once). Cut one with `spurs`
      // in the loop's config (scripts/real-track/build-loop.mjs); data/loops/replacements/findneedles.mjs finds them.
      it('has no road running level beside itself', () => {
        const R = 16, STEP = 5, GAP = 10; // metres, samples (10 m), samples (100 m of road)
        const n = Math.floor(route.count / STEP), cell = new Map<string, number[]>();
        const at = (i: number) => i * STEP;
        for (let i = 0; i < n; i++) {
          const k = `${Math.floor(route.x[at(i)] / R)},${Math.floor(route.z[at(i)] / R)}`;
          (cell.get(k) ?? cell.set(k, []).get(k)!).push(i);
        }
        let run = 0, longest = 0, where = 0;
        for (let i = 0; i < n; i++) {
          const gx = Math.floor(route.x[at(i)] / R), gz = Math.floor(route.z[at(i)] / R);
          let beside = false;
          for (let a = -1; a <= 1 && !beside; a++) for (let b = -1; b <= 1 && !beside; b++) for (const q of cell.get(`${gx + a},${gz + b}`) ?? []) {
            if (Math.min(Math.abs(q - i), n - Math.abs(q - i)) < GAP) continue;
            if (Math.hypot(route.x[at(q)] - route.x[at(i)], route.z[at(q)] - route.z[at(i)]) < R && Math.abs(route.y[at(q)] - route.y[at(i)]) < 4) { beside = true; break; }
          }
          run = beside ? run + 1 : 0;
          if (run > longest) { longest = run; where = i; }
        }
        expect(longest * STEP * 2, `road beside itself for ${longest * 10} m at km ${((where * STEP * 2) / 1000).toFixed(2)}`).toBeLessThan(60);
      });

      it('is not drawn as a road up and back down', () => {
        expect(def.track?.loop).toBe(true);
        expect(route.retraceOf ? [...route.retraceOf].filter((v) => v >= 0).length : 0).toBeLessThan(route.count * 0.02);
      });

      it('has named climbs over 3 %, none across the start, and rides both ways', () => {
        for (const c of route.climbs) {
          expect(c.avgGrade).toBeGreaterThan(0.03);
          expect(c.start).toBeGreaterThan(200);
          expect(c.end).toBeLessThan(route.length);
          expect(c.name.length).toBeGreaterThan(2);
        }
        expect(riddenClimbs(route, true).length).toBe(route.reverseClimbs.length);
        expect(routeStarts(route)[0].s).toBe(0);
      });

      it('shows no real place name', async () => {
        // The builder config lists the real places a loop runs through (never shipped).
        const { LOOPS } = (await import(/* @vite-ignore */ new URL('../../../scripts/real-track/loops.mjs', import.meta.url).href)) as { LOOPS: Record<string, { realPlaces: string[] }> };
        const places = LOOPS[id]?.realPlaces;
        expect(places?.length, `realPlaces of ${id} in scripts/real-track/loops.mjs`).toBeGreaterThan(0);
        const fold = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        // The temporary old names (OLD_NAMES) may hold a place name; the built files do not.
        const visible = fold([OLD_NAMES[id] ? '' : def.name, def.description, ...def.climbs.flatMap((c) => [c.name, c.inspiredBy]), ...(def.towns ?? []).map((t) => t.name)].join(' | '));
        for (const place of places!) expect(visible, place).not.toContain(fold(place));
      });
    });
  }
});
