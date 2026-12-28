// The Sella Ronda's climb to the Passo Sella: what the first ride (2026-12-27) asked for, at its distances.
import { beforeAll, describe, expect, it } from 'vitest';
import { ensureLoop, realLoopRoute } from '../routes/real/loops';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROUTE_DS, type Route } from '../routes/route';
import type { SceneryDef } from '../routes/types';
import { planCrags, type CragPlan } from './crags';
import { planRetainingWalls, type RetainingWalls } from './retainingWalls';
import { workInput } from './roadWorks';
import { planSideRoads } from './sideRoads';
import { ROAD_HALF_WIDTH, TerrainField } from './terrainField';

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);

const ABYSSES = [[45330, 45440, 16], [45780, 45870, 12]] as const;

let route: Route;
let field: TerrainField;
/** The ground nothing was planned on yet (planning the walls fills its caches in another order), with and without the abysses. */
let fresh: TerrainField;
let whole: TerrainField;
let crags: CragPlan;
let walls: RetainingWalls;
beforeAll(async () => {
  await ensureLoop('sella-ronda');
  route = getRoute(realLoopRoute('sella-ronda')).wide;
  const def = route.def, t = def.track!.terrain!;
  const u8 = new Uint8Array(fs.readFileSync(new URL(`../assets/terrain/${t.file}`, import.meta.url)));
  const dem = splitGrids(new Uint16Array(u8.slice().buffer), t.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
  const ground = (scenery: SceneryDef) => new TerrainField({ x: route.x, z: route.z, y: route.y, seed: def.seed, scenery, places: def.track!.places, dem, ...workInput(route) });
  field = ground(def.scenery);
  fresh = ground(def.scenery);
  whole = ground({ ...def.scenery, fixes: { ...def.scenery.fixes, drops: [] } });
  crags = planCrags(route, field, def.scenery.crags!);
  field.setCrags(crags.ground);
  walls = planRetainingWalls(route, field);
}, 60000);

/** The ground `out` metres from the middle of the road, over the road. */
const rise = (s: number, side: number, out: number) => {
  const p = route.place(s, side * out);
  return field.heightAt(p.x, p.z) - route.elevationAt(s);
};

describe('Sella Ronda, Passo Sella after the first ride', () => {
  it('meets the road from Canazei at 41.09 km', () => {
    const i = Math.round(41090 / ROUTE_DS);
    const road = route.def.sideRoads!.find((r) => r.keep && r.j && [0, r.p.length - 2].some((k) => Math.hypot(r.p[k] - route.x[i], r.p[k + 1] - route.z[i]) < 15))!;
    expect(road).toBeTruthy();
    expect(road.w).toBeGreaterThanOrEqual(7);
    expect(planSideRoads(route, field)).toBeTruthy();
  });

  it('has the brick wall on the right from 42.32 to 42.92 km, the slope rising behind it', () => {
    const set = walls.runs.filter((r) => r.stone === 'brown');
    expect(set.length).toBeGreaterThan(0);
    for (let s = 42340; s <= 42900; s += 20) {
      const p = route.place(s, ROAD_HALF_WIDTH + 1);
      expect(set.some((r) => r.nodes.some((n) => Math.hypot(n.x - p.x, n.z - p.z) < 3)), `${s} m`).toBe(true);
      expect(rise(s, 1, ROAD_HALF_WIDTH + 7), `${s} m`).toBeGreaterThan(1.8);
    }
  });

  it('has rock on the left from 44.98 to 45.02 km, and nowhere else', () => {
    for (let s = 44984; s <= 45016; s += 2) expect(crags.covered[0][s / ROUTE_DS], `${s} m`).toBe(1);
    expect(crags.runs.length).toBe(1);
    // The ground behind it belongs to it.
    expect(rise(45000, -1, ROAD_HALF_WIDTH + 7)).toBeGreaterThan(4);
  });

  it('falls away on the left at 45.33-45.44 and 45.78-45.87 km, behind a metal rail', () => {
    for (const [from, to, deep] of ABYSSES) {
      for (let s = from + 10; s <= to - 10; s += 10) {
        expect(rise(s, -1, ROAD_HALF_WIDTH + 1.5), `${s} m, verge`).toBeGreaterThan(-0.5);
        expect(rise(s, -1, 12), `${s} m`).toBeLessThan(-7);
        expect(rise(s, -1, 25), `${s} m`).toBeLessThan(-deep);
        const rail = route.def.scenery.fixes!.rails!.filter((r) => r.side < 0 && s >= r.from && s < r.to);
        expect(rail.map((r) => r.kind)).toEqual(['metal']);
      }
      // Rock, no masonry.
      for (const r of walls.runs) for (const n of r.nodes) {
        const near = field.nearestRoad(n.x, n.z)!;
        const s = near.i * ROUTE_DS;
        const left = (n.x - route.x[near.i]) * -route.tz[near.i] + (n.z - route.z[near.i]) * route.tx[near.i] < 0;
        expect(left && s >= from && s <= to, `${r.kind} wall at ${s} m`).toBe(false);
      }
    }
  });

  it('undercuts no road, the hairpins below and above them included', () => {
    const low: string[] = [];
    for (let s = 40000; s < 48000; s += ROUTE_DS) {
      for (const lat of [-5.5, -3, 0, 3, 5.5]) {
        const p = route.place(s, lat);
        const cut = whole.heightAt(p.x, p.z) - fresh.heightAt(p.x, p.z);
        if (cut > 0.05) low.push(`${s} m, ${lat} m out: ${cut.toFixed(2)} m`);
      }
    }
    expect(low).toEqual([]);
  });
});
