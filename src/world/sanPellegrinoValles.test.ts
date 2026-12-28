// The hand-modelled buildings of the San Pellegrino and Valles loop: all of them stand, where
// OpenStreetMap maps them, clear of the road, on the ground, and no town house stands in them.
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ensureLoop, realLoopRoute } from '../routes/real/loops';
import { splitGrids } from '../routes/real/terrain';
import { getRoute } from '../routes/route';
import { Props } from './props';
import { workInput } from './roadWorks';
import { placeSanPellegrinoValles, SPV_BUILDINGS } from './sanPellegrinoValles';
import { Site, styleFor } from './site';
import { ROAD_HALF_WIDTH, TerrainField } from './terrainField';

vi.mock('./textures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./textures')>()),
  textTexture: () => new THREE.Texture(),
}));

// The project ships no Node types: node:fs comes in untyped (see propAssets.test.ts).
const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);
const ID = 'san-pellegrino-valles';
await ensureLoop(ID);

function world() {
  const route = getRoute(realLoopRoute(ID)).wide;
  const def = route.def;
  const t = def.track!.terrain!;
  const raw = fs.readFileSync(new URL(`../assets/terrain/${t.file}`, import.meta.url));
  const words = new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
  const dem = splitGrids(words, t.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
  const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: def.seed, scenery: def.scenery, places: def.track!.places, dem, ...workInput(route) });
  return new Site(route, field, new Props(), styleFor(route));
}

describe('San Pellegrino and Valles: its own buildings', () => {
  const site = world();
  const origin = (site.route.def.track as unknown as { origin: { lat: number; lon: number } }).origin;

  it('places every one, once', () => {
    expect(placeSanPellegrinoValles(site)).toBe(SPV_BUILDINGS.length);
    expect(new Set(SPV_BUILDINGS.map((b) => b.osm)).size).toBe(SPV_BUILDINGS.length);
  });

  for (const b of SPV_BUILDINGS) {
    it(`${b.osm} is clear of the road and beside it`, () => {
      const x = ((b.lon - origin.lon) * Math.PI) / 180 * Math.cos((origin.lat * Math.PI) / 180) * 6371000;
      const z = -((b.lat - origin.lat) * Math.PI) / 180 * 6371000;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      let near = Infinity;
      for (const u of [-0.5, -0.25, 0, 0.25, 0.5]) for (const v of [-0.5, -0.25, 0, 0.25, 0.5]) {
        near = Math.min(near, site.field.roadDistance(x + c * u * b.d + s * v * b.w, z - s * u * b.d + c * v * b.w));
      }
      expect(near).toBeGreaterThan(ROAD_HALF_WIDTH + 0.5);
      expect(site.free(x, z, b.yaw, 2, 2), 'its spot is taken').toBe(false);
    });
  }

  it('does nothing on another route', () => {
    const other = { route: { def: { id: 'sella-ronda', track: { origin } } } } as unknown as Site;
    expect(placeSanPellegrinoValles(other)).toBe(0);
  });
});
