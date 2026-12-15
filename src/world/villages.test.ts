// The planned loops' made-up villages (scripts/real-track/loops.mjs): each one gets built.
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ensureLoop, realLoopIds, realLoopRoute } from '../routes/real/loops';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROUTE_DS } from '../routes/route';
import type { DemGrid } from '../routes/types';
import { placeAlpineRestaurants } from './alpineRestaurant';
import { Props } from './props';
import { levelRiverRoads, planJunctions, planTowns, riverRoadHeight, riverSpan } from './scenery';
import { buildSettlements } from './settlement';
import { Site, styleFor } from './site';
import { TerrainField } from './terrainField';

// Name boards draw text on a canvas; Node has none. A blank texture stands in.
vi.mock('./textures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./textures')>()),
  textTexture: () => new THREE.Texture(),
}));

// The project ships no Node types: node:fs comes in untyped (see propAssets.test.ts).
const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);

const ids: string[] = [];
for (const id of realLoopIds()) {
  await ensureLoop(id);
  if (realLoopRoute(id).towns?.some((t) => t.village)) ids.push(id);
}

describe('villages on the planned loops', () => {
  it('there are some', () => expect(ids.length).toBe(28));

  for (const id of ids) {
    it(`${id}: every village has houses`, () => {
      const route = getRoute(realLoopRoute(id));
      const t = route.def.track!.terrain!;
      const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${t.file}`, import.meta.url));
      const u16 = new Uint16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
      const dem: DemGrid[] = splitGrids(u16, t.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
      const towns = planTowns(route);
      const town = new Uint8Array(route.count);
      for (const span of towns) {
        for (let i = Math.max(0, Math.floor((span.s0 - 24) / ROUTE_DS)); i <= Math.min(route.count - 1, Math.ceil((span.s1 + 24) / ROUTE_DS)); i++) town[i] = 1;
      }
      const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery: route.def.scenery, places: route.def.track?.places, dem, town });
      const built: number[] = [];
      buildSettlements(new Site(route, field, new Props(), styleFor(route)), towns, [], built);
      console.log(id, towns.map((v, k) => `${v.name} ${built[k]}`).join(', '));
      towns.forEach((v, k) => expect(built[k], v.name).toBeGreaterThanOrEqual(3));
      // A side road that meets a river ends on the far bank (its bridge spans the water).
      for (const j of planJunctions(route, field)) {
        const wet = riverSpan(route, field, j.idx, j.side, j.length);
        if (!wet) continue;
        expect(wet.to, 'side road ends past the river').toBeLessThan(j.length);
        // Level with the ridden road from the junction to the far bank, well clear of the water.
        const y = riverRoadHeight(route, field, j.idx, j.side, j.length, wet);
        for (let d = 3; d <= wet.to + 3; d += 1) expect(y(d), 'level deck').toBeCloseTo(route.y[j.idx] + 0.06, 3);
        expect(route.y[j.idx] - wet.water, 'deck above the water').toBeGreaterThan(1.2);
        console.log(id, `bridge km ${((j.idx * ROUTE_DS) / 1000).toFixed(2)} side ${j.side}, water ${(wet.from).toFixed(0)}-${wet.to.toFixed(0)} m out, ${(route.y[j.idx] - wet.water).toFixed(1)} m below, far end ${(y(j.length) - route.y[j.idx]).toFixed(1)} m`);
      }
      // The ground is levelled under a river road: never over its asphalt on the way to the bank.
      const spurs = planJunctions(route, field);
      const flat = levelRiverRoads(route, field, spurs);
      if (flat.length) {
        for (const j of spurs) {
          if (!j.river) continue;
          const [x, z, tx, tz] = [route.x[j.idx], route.z[j.idx], route.tx[j.idx], route.tz[j.idx]];
          for (let d = 5; d < j.river.from - 3; d += 2) {
            const h = field.heightAt(x - tz * d * j.side, z + tx * d * j.side);
            expect(j.river.y(d) - h, `ground under the road ${d} m out`).toBeGreaterThan(-0.02);
          }
        }
        field.setSideRoads(new Float32Array(0));
      }
      // The high passes: a restaurant with a car park before it (a loop with no climb has no pass).
      if (!route.climbs.length) return;
      const site = new Site(route, field, new Props(), styleFor(route));
      const cars = vi.spyOn(site, 'car');
      placeAlpineRestaurants(site);
      expect(cars.mock.calls.length, 'cars parked at the pass').toBeGreaterThan(3);
    }, 240_000);
  }
});
