// Mapped lakes lie in the ground: nowhere round one does the shore drop under the water (the lake
// hung in the air and Tre Cime's road ran under Lago di Misurina), and the bank buries no road.
import { describe, expect, it } from 'vitest';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { ensureLoop, realLoopRoute } from '../routes/real/loops';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROAD_HALF, ROUTE_DS } from '../routes/route';
import type { RouteDef } from '../routes/types';
import { workInput } from './roadWorks';
import { planTowns, townMask } from './scenery';
import { TerrainField } from './terrainField';

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);
const REAL = new URL('../routes/real/', import.meta.url);

/** Every built road, route and loop that has a lake. */
const withLakes = (['tracks', 'routes', 'loops'] as const).flatMap((kind) =>
  (fs.readdirSync(new URL(`${kind}/`, REAL)) as string[])
    .filter((f) => f.endsWith('.json') && /"lakes":\[\{/.test(fs.readFileSync(new URL(`${kind}/${f}`, REAL), 'utf8')))
    .map((f) => ({ kind, id: f.slice(0, -5) })),
);

async function load(kind: string, id: string): Promise<RouteDef> {
  if (kind === 'tracks') {
    await ensureTrack(id);
    return realClimbRoute(REAL_CLIMB_MAP.get(id)!);
  }
  await ensureLoop(id);
  return realLoopRoute(id);
}

/** Lakes whose road drops past them behind a bank, on a survey that shows both (metres the road may lie under the water). */
const ROAD_BELOW: Record<string, number> = { "Plan d'eau de Siguret": 1.5, 'Lago degli Zingari': 3.5 };

describe('mapped lakes', () => {
  it('are found', () => {
    expect(withLakes.length).toBeGreaterThan(25);
  });

  it.each(withLakes)('$id: the shore holds the water', async ({ kind, id }) => {
    const def = await load(kind, id);
    const route = getRoute(def).wide;
    const terrain = def.track!.terrain!;
    const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${terrain.file}`, import.meta.url));
    const dem = splitGrids(new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2), terrain.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
    const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: def.seed, scenery: def.scenery, dem, places: def.track!.places, town: townMask(route, planTowns(route)), ...workInput(route) });
    for (const lake of def.track!.places!.lakes) {
      const n = lake.x.length;
      const level = lake.level!;
      let around = 0;
      let area = 0;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        around += Math.hypot(lake.x[i] - lake.x[j], lake.z[i] - lake.z[j]);
        area += lake.x[j] * lake.z[i] - lake.x[i] * lake.z[j];
      }
      const step = Math.max(6, around / 500);
      let points = 0;
      let open = 0;
      let lowest = Infinity;
      let roadLow = Infinity;
      let left = step / 2;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const dx = lake.x[i] - lake.x[j], dz = lake.z[i] - lake.z[j], len = Math.hypot(dx, dz);
        for (; left < len; left += step) {
          const s = Math.sign(area) / len, x = lake.x[j] + (dx * left) / len, z = lake.z[j] + (dz * left) / len;
          // Where the real ground runs out (the sea's outline ends at the grid) there is no shore.
          if (field.demAt(x, z).w < 0.99) continue;
          points++;
          lowest = Math.min(lowest, field.heightAt(x + dz * s, z - dx * s));
          if (field.groundMesh(x + dz * s * 0.5, z - dx * s * 0.5, 8).y < level - 0.3) open++;
          const near = field.nearestRoad(x, z);
          if (near && near.d < 40) roadLow = Math.min(roadLow, near.elev);
        }
        left -= len;
      }
      // A road beside or in the water has its own verge there, so allow a point or two of a big lake.
      expect(lowest, `${lake.name}: ground just outside the shore`).toBeGreaterThan(level - 0.1);
      expect(open / Math.max(1, points), `${lake.name}: share of the shore drawn under the water`).toBeLessThan(0.015);
      expect(roadLow, `${lake.name}: lowest road beside it`).toBeGreaterThan(level + (ROAD_BELOW[lake.name] ? -ROAD_BELOW[lake.name] : 0.3));
    }
    // The banks came up beside the road, not over it.
    const lakes = def.track!.places!.lakes;
    for (let i = 0; i < route.count; i += 5) {
      const x = route.x[i], z = route.z[i];
      if (route.work?.[i] || !lakes.some((l) => l.x.some((lx, k) => Math.abs(lx - x) < 60 && Math.abs(l.z[k] - z) < 60))) continue;
      for (const lat of [-ROAD_HALF, 0, ROAD_HALF]) {
        const p = route.place(i * ROUTE_DS, lat);
        expect(field.heightAt(p.x, p.z), `ground on the road at ${i * ROUTE_DS} m`).toBeLessThan(route.y[i] + 0.35);
      }
    }
  }, 60_000);
});
