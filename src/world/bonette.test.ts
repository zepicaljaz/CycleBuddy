// Cime de la Bonette after its first ride: the spots named there, on the real height grid.
import { describe, expect, it } from 'vitest';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROUTE_DS } from '../routes/route';
import { planCrags } from './crags';
import { planRetainingWalls, type WallRun } from './retainingWalls';
import { workInput } from './roadWorks';
import { TerrainField } from './terrainField';

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);

await ensureTrack('bonette-jausiers');
const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('bonette-jausiers')!)).wide;
const { scenery, track } = route.def;
const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${track!.terrain!.file}`, import.meta.url));
const words = new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
const dem = splitGrids(words, track!.terrain!.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery, dem, places: track!.places, ...workInput(route) });
const crags = planCrags(route, field, scenery.crags!);
field.setCrags(crags.ground);
const walls = planRetainingWalls(route, field);

/** Ground over the road at metre `m`, `lat` metres to the right (left is negative). */
const over = (m: number, lat: number) => {
  const p = route.place(m, lat);
  return field.heightAt(p.x, p.z) - route.elevationAt(m);
};
/** The survey there, moved so that it meets the road. */
const survey = (m: number, lat: number) => {
  const p = route.place(m, lat), c = route.place(m, 0);
  return field.demAt(p.x, p.z).h - field.demAt(c.x, c.z).h;
};
/** Metres of road (going up) with a retaining wall on `side` between `from` and `to`. */
const walled = (runs: readonly WallRun[], from: number, to: number, side: -1 | 1) => {
  let n = 0;
  for (let m = from; m <= to; m += 4) {
    const p = route.place(m, side * 6);
    if (runs.some((r) => r.nodes.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 4.5))) n += 4;
  }
  return n;
};

describe('Cime de la Bonette after its first ride', () => {
  it.each([
    [9310, -1], [9310, 1], [10900, 1], [11330, 1], [11500, -1], [11500, 1], [17300, -1], [17700, -1], [17700, 1], [18550, 1], [19300, -1], [19300, 1],
  ] as const)('has no ditch and no mound at %i m, side %i', (m, side) => {
    for (const out of [12, 16, 22]) expect(Math.abs(over(m, side * out) - survey(m, side * out)), `${out} m out`).toBeLessThan(2.5);
  });

  it('has a wall at 1.70 and 6.88 km, with the ground up to its top behind it', () => {
    expect(walled(walls.runs, 1700, 1770, -1)).toBeGreaterThan(60);
    expect(walled(walls.runs, 6890, 7000, -1)).toBeGreaterThan(95);
    for (const m of [1730, 6945]) expect(over(m, -11)).toBeGreaterThan(1.2);
  });

  it('has no wall where the real road has none', () => {
    expect(walled(walls.runs, 7840, 7970, 1)).toBe(0);
    expect(walled(walls.runs, 8960, 9010, -1)).toBe(0);
    expect(walled(walls.runs, 11280, 11420, 1)).toBe(0);
  });

  it.each([[8270, 8320, 15], [11890, 11985, 5], [14915, 14980, 3]])('has rock on the left from %i to %i m, the ground meeting its top', (from, to, height) => {
    const run = crags.runs.find((r) => r.side === -1 && r.st[0].i * ROUTE_DS < from && r.st[r.st.length - 1].i * ROUTE_DS > to)!;
    expect(run).toBeDefined();
    for (const s of run.st) {
      const m = s.i * ROUTE_DS;
      if (m < from || m > to) continue;
      expect(s.h).toBeGreaterThan(height);
      // No dip behind: 9 m back from the face the ground is not under its top.
      expect(over(m, -(4 + s.gap + 9)), `${m} m`).toBeGreaterThan(s.h * 0.75);
    }
  });

  it('has the lake at the start and the two car parks at the road', () => {
    const places = track!.places!;
    expect(places.lakes!.some((l) => l.name === "Plan d'eau de Siguret")).toBe(true);
    for (const m of [1380, 15670]) expect([6, 8, 10, 14].some((out) => { const p = route.place(m, -out); return field.onLot(p.x, p.z); }), `${m} m`).toBe(true);
  });
});
