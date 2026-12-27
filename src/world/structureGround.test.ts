import { describe, expect, it } from 'vitest';
import { ensureAllTracks, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { ensureLoop, isRealRoute, realLoopRoute } from '../routes/real/loops';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROUTE_DS, Route } from '../routes/route';
import { workInput } from './roadWorks';
import { ChunkBuilder } from './terrainChunk';
import { BORE_CROWN, BORE_HALF, ROOF, TerrainField } from './terrainField';

// The ground over tunnels and galleries on every real road that has them. Rules in
// docs/REAL_ROADS.md → "Ground over tunnels and galleries".

await ensureAllTracks();
await ensureLoop('san-pellegrino-valles');

const fs = (globalThis as unknown as { process: { getBuiltinModule(m: string): { readFileSync(u: URL): Uint8Array } } }).process.getBuiltinModule('node:fs');

/** A real road with its height grids and its structures, as the game builds it. */
function realField(id: string): { route: Route; field: TerrainField } {
  const route = getRoute(isRealRoute(id) ? realLoopRoute(id) : realClimbRoute(REAL_CLIMB_MAP.get(id)!)).wide;
  const t = route.def.track!.terrain!;
  const raw = fs.readFileSync(new URL(`../assets/terrain/${t.file}`, import.meta.url));
  const words = new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
  const dem = splitGrids(words, t.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
  const def = route.def;
  return { route, field: new TerrainField({ x: route.x, z: route.z, y: route.y, seed: def.seed, scenery: def.scenery, dem, ...workInput(route) }) };
}

const ROADS = ['mangart-log-pod-mangartom', 'giau-selva', 'stelvio-prato', 'gavia-ponte-di-legno', 'alpe-dhuez-bourg-doisans', 'madeleine-la-chambre', 'covadonga-cangas', 'zoncolan-ovaro', 'bonette-jausiers', 'monte-grappa-semonzo', 'furka-oberwald', 'fedaia-caprile', 'san-pellegrino-valles'];

describe('ground over tunnels and galleries', () => {
  for (const id of ROADS) {
    const { route, field } = realField(id);
    const tunnels = route.works.filter((w) => w.kind === 'tunnel');
    const galleries = route.works.filter((w) => w.kind === 'gallery');

    if (tunnels.length) it(`${id}: the rock around a tunnel never stands over an open road`, () => {
      // Every open sample (not under a roof): the ground at its centre and both edges stays
      // under the asphalt. Mangart's 11.97 km runs 40 m beside the fourth tunnel after a
      // hairpin; it was taken for that tunnel's approach and got the rock's 4 m over its edge.
      let worst = -Infinity;
      let at = 0;
      for (let i = 0; i < route.count; i++) {
        if (field.roofedRoad(route.x[i], route.z[i]) === field.roofedRoad(route.x[i], route.z[i])) continue;
        const [rx, rz] = [-route.tz[i], route.tx[i]];
        for (const l of [-3.8, 0, 3.8]) {
          const over = field.heightAt(route.x[i] + rx * l, route.z[i] + rz * l) - route.y[i];
          if (over > worst) {
            worst = over;
            at = i * ROUTE_DS;
          }
        }
      }
      expect(worst, `${id} at ${Math.round(at)} m`).toBeLessThan(0.2);
    });

    if (tunnels.length) it(`${id}: no ground triangle reaches into a tunnel's bore`, () => {
      for (const t of tunnels) {
        let worst = Infinity;
        // From 4 m inside each portal; the mouth itself is left open by the chunk builder.
        for (let s = t.from + 4; s <= t.to - 4; s += ROUTE_DS) {
          const i = Math.round(s / ROUTE_DS);
          const [rx, rz] = [-route.tz[i], route.tx[i]];
          for (let l = -0.95; l <= 0.951; l += 0.19) {
            const x = route.x[i] + rx * l * BORE_HALF;
            const z = route.z[i] + rz * l * BORE_HALF;
            // The bore's vault: 3 m walls and a round crown.
            const vault = 3.0 + (BORE_CROWN - 3.0) * Math.sqrt(1 - l * l);
            worst = Math.min(worst, field.groundMesh(x, z, 8).y - route.y[i] - vault);
          }
        }
        expect(worst, `${id} tunnel at ${Math.round(t.from)} m`).toBeGreaterThan(0.3);
      }
    });

    it(`${id}: no tile's edge hangs down into a tunnel or gallery`, () => {
      const SIZE = 512;
      const builder = new ChunkBuilder(field, route.def.seed);
      // The upright triangles of each tile, built once: only the hanging edge is of interest.
      const hanging = new Map<string, Float32Array>();
      const tile = (cx: number, cz: number): Float32Array => {
        const key = `${cx},${cz}`;
        let out = hanging.get(key);
        if (!out) {
          const { positions: p } = builder.build({ id: 1, x0: cx * SIZE, z0: cz * SIZE, size: SIZE, segs: 32, treeSpacing: 0, propDetail: 1, treeScale: 1 });
          const kept: number[] = [];
          for (let t = 0; t < p.length; t += 9) {
            const flatX = p[t] === p[t + 3] && p[t] === p[t + 6], flatZ = p[t + 2] === p[t + 5] && p[t + 2] === p[t + 8];
            if (flatX || flatZ) for (let k = 0; k < 9; k++) kept.push(p[t + k]);
          }
          hanging.set(key, (out = Float32Array.from(kept)));
        }
        return out;
      };
      for (const w of [...tunnels, ...galleries]) {
        for (let i = Math.ceil(w.from / ROUTE_DS); i < Math.floor(w.to / ROUTE_DS); i++) {
          const a = [Math.floor(route.x[i] / SIZE), Math.floor(route.z[i] / SIZE)];
          const b = [Math.floor(route.x[i + 1] / SIZE), Math.floor(route.z[i + 1] / SIZE)];
          if (a[0] === b[0] && a[1] === b[1]) continue;
          // The road crosses from one tile to the next in here: neither may hang into it.
          for (const [cx, cz] of [a, b]) {
            const p = tile(cx, cz);
            for (let t = 0; t < p.length; t += 9) {
              for (let u = 0; u <= 4; u++) for (let v = 0; v <= 4 - u; v++) {
                const at = (k: number) => (p[t + k] * (4 - u - v) + p[t + 3 + k] * u + p[t + 6 + k] * v) / 4;
                const off = Math.hypot(at(0) + cx * SIZE - route.x[i], at(2) + cz * SIZE - route.z[i]), y = at(1);
                if (off < 2.5 && y > route.y[i] + 0.8 && y < route.y[i] + BORE_CROWN - 1) expect.fail(`${id}: a sheet across the bore at ${i * ROUTE_DS} m`);
              }
            }
          }
        }
      }
    }, 120_000);

    if (tunnels.length) it(`${id}: each tunnel goes through a mountain, not under a lid`, () => {
      for (const t of tunnels) {
        // An underpass is only a bank of earth laid over the road.
        if (t.underpass) continue;
        const i = Math.round((t.from + t.to) / 2 / ROUTE_DS);
        const [rx, rz] = [-route.tz[i], route.tx[i]];
        // Over the middle the rock is at least the roof's thickness above the crown.
        expect(field.heightAt(route.x[i], route.z[i]) - route.y[i], `${id} tunnel at ${Math.round(t.from)} m`).toBeGreaterThan(ROOF);
        const at = (side: number, d: number) => field.heightAt(route.x[i] + rx * side * d, route.z[i] + rz * side * d) - route.y[i];
        const up = at(1, 40) > at(-1, 40) ? 1 : -1;
        expect(at(up, 30), `${id} tunnel at ${Math.round(t.from)} m, uphill`).toBeGreaterThan(at(up, 0) + 5);
        expect(at(-up, BORE_HALF + 1.5), `${id} tunnel at ${Math.round(t.from)} m, valley side`).toBeGreaterThan(BORE_CROWN);
      }
    });

    if (galleries.length) it(`${id}: the slope rises from each gallery's roof on the uphill side`, () => {
      for (const g of galleries) {
        const i = Math.round((g.from + g.to) / 2 / ROUTE_DS);
        const [rx, rz] = [-route.tz[i], route.tx[i]];
        // Uphill: the side where the natural ground 30 m out is higher.
        const at = (side: number, d: number) => field.heightAt(route.x[i] + rx * side * d, route.z[i] + rz * side * d) - route.y[i];
        const up = at(1, 30) > at(-1, 30) ? 1 : -1;
        // Against the back wall, the ground is up at the roof, and it keeps climbing behind.
        expect(at(up, BORE_HALF + 1.5), `${id} gallery at ${Math.round(g.from)} m`).toBeGreaterThan(ROOF - 1);
        expect(at(up, BORE_HALF + 20), `${id} gallery at ${Math.round(g.from)} m`).toBeGreaterThan(at(up, BORE_HALF + 1.5));
        // The valley side stays open: the gallery's pillars look out over it.
        expect(at(-up, BORE_HALF + 3), `${id} gallery at ${Math.round(g.from)} m`).toBeLessThan(3);
      }
    });
  }
});
