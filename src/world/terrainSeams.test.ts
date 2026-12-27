import { describe, expect, it } from 'vitest';
import { splitGrids } from '../routes/real/terrain';
import { ROUTES } from '../routes/definitions';
import { getRoute, type Route } from '../routes/route';
import { ensureAllTracks, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { ChunkBuilder } from './terrainChunk';
import { CACHE_BUDGET, TerrainField } from './terrainField';

// Real-road tracks load on demand in the game (routes/real/build.ts); this test builds them synchronously.
await ensureAllTracks();

// The test runs in Node; the browser types the project compiles with don't know `fs`.
const fs = (globalThis as unknown as { process: { getBuiltinModule(m: string): { readFileSync(u: URL): Uint8Array } } }).process.getBuiltinModule('node:fs');

/** A real road with its height grids, as the game builds it once they have loaded. */
function realField(id: string): { route: Route; field: TerrainField } {
  const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get(id)!)).wide;
  const t = route.def.track!.terrain!;
  const raw = fs.readFileSync(new URL(`../assets/terrain/${t.file}`, import.meta.url));
  const words = new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
  const dem = splitGrids(words, t.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
  return { route, field: new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery: route.def.scenery, dem }) };
}

function generatedField(id: string): { route: Route; field: TerrainField } {
  const route = getRoute(ROUTES.find((r) => r.id === id)!);
  return { route, field: new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery: route.def.scenery }) };
}

const SIZE = 512;
const SEGS = 64;

/**
 * Near chunks along the road that have refined cells (the fine grid round hairpins, banks and
 * side roads) and no tunnel mouth or gallery (those leave a hole on purpose).
 */
function refinedChunks(route: Route, field: TerrainField, most: number): [number, number][] {
  const step = SIZE / SEGS;
  const seen = new Set<string>();
  const out: [number, number][] = [];
  for (let i = 0; i < route.count && out.length < most; i += 100) {
    const x0 = Math.floor(route.x[i] / SIZE) * SIZE;
    const z0 = Math.floor(route.z[i] / SIZE) * SIZE;
    const key = `${x0},${z0}`;
    if (seen.has(key)) continue;
    seen.add(key);
    let portal = false;
    for (let k = 0; k < field.portals.length; k += 2) {
      if (field.portals[k] > x0 - 24 && field.portals[k] < x0 + SIZE + 24 && field.portals[k + 1] > z0 - 24 && field.portals[k + 1] < z0 + SIZE + 24) portal = true;
    }
    if (portal || field.galleryNear(x0, z0, SIZE)) continue;
    let refined = 0;
    for (let j = 0; j < SEGS; j++) for (let c = 0; c < SEGS; c++) if (field.meshStep(x0 + c * step, z0 + j * step, step) < step - 1e-3) refined++;
    if (refined > 0) out.push([x0, z0]);
  }
  return out;
}

/**
 * Edges of the ground that only one triangle uses, away from the chunk's border (where the skirt
 * hangs). On a closed surface every inner edge has a triangle on each side; an edge with one is a
 * slit the sky shows through (a T-junction, or a seam left open).
 */
function openEdges(positions: Float32Array): number {
  const count = new Map<string, number>();
  const on = (v: number) => v === 0 || v === SIZE;
  for (let t = 0; t < positions.length; t += 9) {
    const keys: string[] = [];
    for (let k = 0; k < 3; k++) keys.push(`${positions[t + k * 3]},${positions[t + k * 3 + 1]},${positions[t + k * 3 + 2]}`);
    if (keys[0] === keys[1] || keys[1] === keys[2] || keys[0] === keys[2]) continue;
    for (let k = 0; k < 3; k++) {
      const a = t + k * 3;
      const b = t + ((k + 1) % 3) * 3;
      // The chunk's own border and its skirt.
      if ((positions[a] === positions[b] && on(positions[a])) || (positions[a + 2] === positions[b + 2] && on(positions[a + 2]))) continue;
      const ka = keys[k];
      const kb = keys[(k + 1) % 3];
      const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      count.set(key, (count.get(key) ?? 0) + 1);
    }
  }
  let open = 0;
  for (const n of count.values()) if (n !== 2) open++;
  return open;
}

describe('terrain seams', () => {
  const cases: [string, () => { route: Route; field: TerrainField }][] = [
    ['generated Mirror Lake (lake)', () => generatedField('lake')],
    ['Vršič', () => realField('vrsic-kranjska-gora')],
    ['Passo Giau', () => realField('giau-selva')],
  ];
  for (const [name, make] of cases) {
    it(`leaves no slit where a finer grid meets a coarser one: ${name}`, () => {
      const { route, field } = make();
      const chunks = refinedChunks(route, field, 3);
      expect(chunks.length).toBeGreaterThan(0);
      const builder = new ChunkBuilder(field, route.def.seed);
      for (const [x0, z0] of chunks) {
        const res = builder.build({ id: 1, x0, z0, size: SIZE, segs: SEGS, treeSpacing: 0, propDetail: 1, treeScale: 1 });
        expect(openEdges(res.positions), `${name} chunk ${x0},${z0}`).toBe(0);
      }
    }, 120_000);
  }

  it("keeps a worker's memory bounded on a long hairpin road (the bank caches are dropped between chunks)", () => {
    // Before (2026-12-18): 2.4 million cache entries, about 200 MB, after 12 near chunks on Passo Giau,
    // in each terrain worker, growing for the whole ride.
    const { route, field } = realField('stelvio-prato');
    const builder = new ChunkBuilder(field, route.def.seed);
    const seen = new Set<string>();
    let most = 0;
    for (let i = 0; i < route.count && seen.size < 10; i += 60) {
      const x0 = Math.floor(route.x[i] / SIZE) * SIZE;
      const z0 = Math.floor(route.z[i] / SIZE) * SIZE;
      if (seen.has(`${x0},${z0}`)) continue;
      seen.add(`${x0},${z0}`);
      builder.build({ id: seen.size, x0, z0, size: SIZE, segs: SEGS, treeSpacing: 9, propDetail: 0, treeScale: 1 });
      most = Math.max(most, field.cacheEntries());
    }
    // Without the trim: about 950 000 after twelve of these chunks. With it, one chunk's worth past the budget at most.
    expect(most).toBeLessThan(CACHE_BUDGET * 2);
  }, 120_000);
});
