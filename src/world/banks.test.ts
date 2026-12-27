import { describe, expect, it } from 'vitest';
import { ensureAllTracks, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROUTE_DS } from '../routes/route';
import { workInput } from './roadWorks';
import { TerrainField } from './terrainField';

// Marked banks (TrackPlaces.banks): steep ground beside the road that the terrain grid is too
// coarse to show. Zoncolan has one, on the left before its first tunnel.

await ensureAllTracks();

const fs = (globalThis as unknown as { process: { getBuiltinModule(m: string): { readFileSync(u: URL): Uint8Array } } }).process.getBuiltinModule('node:fs');

describe('the bank before the first tunnel on Zoncolan', () => {
  const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('zoncolan-ovaro')!)).wide;
  const def = route.def;
  const t = def.track!.terrain!;
  const raw = fs.readFileSync(new URL(`../assets/terrain/${t.file}`, import.meta.url));
  const dem = splitGrids(new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2), t.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
  const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: def.seed, scenery: def.scenery, dem, places: def.track!.places, ...workInput(route) });
  /** Ground over the road, `left` metres to the climbing rider's left of the road at `s`. */
  const over = (s: number, left: number) => {
    const i = Math.round(s / ROUTE_DS);
    return field.heightAt(route.x[i] + route.tz[i] * left, route.z[i] - route.tx[i] * left) - route.y[i];
  };

  it('rises steeply on the left from 8.35 to 8.85 km', () => {
    for (let s = 8350; s <= 8850; s += 50) expect(over(s, 25), `at ${s} m`).toBeGreaterThan(10);
  });

  it('leaves the asphalt clear', () => {
    for (let s = 8200; s <= 8940; s += 4) for (const l of [-3.8, 0, 3.8]) expect(over(s, l), `at ${s} m, ${l} m out`).toBeLessThan(0.2);
  });
});
