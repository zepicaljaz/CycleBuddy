// Aspin and Hourquette d'Ancizan: what the owner's ride of 2026-12-25 asked for, at its distances.
import { beforeAll, describe, expect, it } from 'vitest';
import { ensureLoop, realLoopRoute } from '../routes/real/loops';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROUTE_DS, type Route } from '../routes/route';
import { planCrags, type CragPlan } from './crags';
import { porchSpot } from './porchChapel';
import { Props } from './props';
import { planTowns } from './scenery';
import { noHomes } from './settlement';
import { Site, styleFor } from './site';
import { TerrainField } from './terrainField';

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);

let route: Route;
let field: TerrainField;
let crags: CragPlan;
beforeAll(async () => {
  await ensureLoop('aspin-ancizan');
  route = getRoute(realLoopRoute('aspin-ancizan')).wide;
  const t = route.def.track!.terrain!;
  const u8 = new Uint8Array(fs.readFileSync(new URL(`../assets/terrain/${t.file}`, import.meta.url)));
  const words = new Uint16Array(u8.slice().buffer);
  const dem = splitGrids(words, t.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
  field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery: route.def.scenery, places: route.def.track?.places, dem });
  crags = planCrags(route, field, route.def.scenery.crags!);
  field.setCrags(crags.ground);
});

/** Share of the road from `from` to `to` with rock on `side` (-1 left of travel). */
const rock = (from: number, to: number, side: number) => {
  let on = 0, all = 0;
  for (let s = from; s <= to; s += ROUTE_DS) {
    all++;
    on += crags.covered[side > 0 ? 1 : 0][Math.round(s / ROUTE_DS)];
  }
  return on / all;
};

describe("Aspin and Hourquette d'Ancizan", () => {
  it('has rock beside the road where the ride named it, and nowhere else', () => {
    expect(rock(4550, 4700, 1)).toBeGreaterThan(0.95);
    expect(rock(5000, 5120, -1)).toBeGreaterThan(0.95);
    expect(rock(7650, 8990, -1)).toBeGreaterThan(0.9);
    expect(rock(37600, 37900, -1)).toBeGreaterThan(0.95);
    for (const side of [-1, 1]) expect(rock(13865, 13910, side)).toBe(1);
    const faced = (crags.covered[0].reduce((a, b) => a + b, 0) + crags.covered[1].reduce((a, b) => a + b, 0)) * ROUTE_DS;
    expect(faced).toBeLessThan(2150);
  });

  it('has high and low parts on the long stretch of rock', () => {
    const h = crags.runs.filter((r) => r.side < 0).flatMap((r) => r.st).filter((q) => q.i * ROUTE_DS > 7680 && q.i * ROUTE_DS < 8960).map((q) => q.h);
    expect(Math.min(...h)).toBeLessThan(4);
    expect(Math.max(...h)).toBeGreaterThan(11);
  });

  it('has no houses between the chapel and Ancizan', () => {
    const chapel = porchSpot(new Site(route, field, new Props(), styleFor(route)))!.s;
    const [cadeac, ancizan] = planTowns(route);
    expect(cadeac.s1).toBeLessThanOrEqual(chapel + 1);
    expect(ancizan.s0).toBeGreaterThan(3200);
    for (let s = chapel + 5; s < ancizan.s0; s += 10) expect(noHomes(route.def.scenery, s)).toBe(true);
  });

  it('meets the D918 coming in from the left at km 23.92', () => {
    const i = Math.round(23920 / ROUTE_DS);
    const near = route.def.sideRoads!.filter((r) => r.j & 1 && Math.hypot(r.p[0] - route.x[i], r.p[1] - route.z[i]) < 12);
    expect(near).toHaveLength(1);
    const p = near[0].p;
    const dx = p[p.length - 2] - route.x[i - 30], dz = p[p.length - 1] - route.z[i - 30];
    // Left of the direction of travel before the bend, and long enough to look like a road.
    expect(-dx * route.tz[i - 30] + dz * route.tx[i - 30]).toBeLessThan(-50);
    expect(Math.hypot(p[0] - p[p.length - 2], p[1] - p[p.length - 1])).toBeGreaterThan(300);
  });

  it("follows the survey's slope beside the Aspin descent: no ditch, no mound", () => {
    let worst = 0, sum = 0, n = 0;
    for (let s = 30900; s <= 32000; s += 10) {
      const p = route.sample(s);
      for (const lat of [-26, -22, -18, -14, 14, 18, 22, 26]) {
        const x = p.x - p.tz * lat, z = p.z + p.tx * lat;
        const off = Math.abs(field.heightAt(x, z) - field.demAt(x, z).h);
        worst = Math.max(worst, off);
        sum += off;
        n++;
      }
    }
    expect(sum / n).toBeLessThan(1);
    expect(worst).toBeLessThan(4.5);
  });
});
