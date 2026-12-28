// Bola del Mundo after its first ride: the spots named there, on the real height grid.
import { describe, expect, it } from 'vitest';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { splitGrids } from '../routes/real/terrain';
import { getRoute } from '../routes/route';
import { bolaBuildings } from './bolaDelMundo';
import { planRetainingWalls } from './retainingWalls';
import { workInput } from './roadWorks';
import { ROAD_HALF_WIDTH, TerrainField } from './terrainField';

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);

await ensureTrack('bola-del-mundo-navacerrada');
const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('bola-del-mundo-navacerrada')!)).wide;
const { scenery, track, towns } = route.def;
const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${track!.terrain!.file}`, import.meta.url));
const words = new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
const dem = splitGrids(words, track!.terrain!.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery, dem, places: track!.places, retraced: route.retraceOf ?? undefined, ...workInput(route) });

/** Ground `lat` metres beside the road at `m`, over the road; and the survey's there, moved to meet the road. */
const over = (m: number, lat: number) => {
  const p = route.place(m, lat);
  return field.heightAt(p.x, p.z) - route.elevationAt(m);
};
const survey = (m: number, lat: number) => {
  const p = route.place(m, lat), c = route.place(m, 0);
  return field.demAt(p.x, p.z).h - field.demAt(c.x, c.z).h;
};

describe('Bola del Mundo after its first ride', () => {
  it.each([[9990, -1], [10240, 1], [10860, -1], [11240, 1]] as const)('has a slope and no broken shelf at %i m, side %i', (m, side) => {
    for (let s = m - 20; s <= m + 20; s += 10) {
      for (const out of [14, 18, 24]) expect(Math.abs(over(s, side * out) - survey(s, side * out)), `${s} m, ${out} m out`).toBeLessThan(2);
      // No step: nowhere much steeper than the real slope there (the shelf ended in one of 1.2 to 2.2).
      for (let out = 8; out < 40; out += 2) {
        const steep = (f: (m: number, lat: number) => number) => Math.abs(f(s, side * (out + 2)) - f(s, side * out)) / 2;
        expect(steep(over) - steep(survey), `${s} m, step ${out} m out`).toBeLessThan(0.85);
      }
    }
  });

  it('grew no wall beside the smoothed ground', () => {
    const from = route.place(10095, 6);
    for (const r of planRetainingWalls(route, field).runs) for (const q of r.nodes) expect(Math.hypot(q.x - from.x, q.z - from.z)).toBeGreaterThan(12);
  });

  it('has the rails the ride asked for', () => {
    const kind = (m: number, side: number) => scenery.fixes!.rails!.find((r) => r.side === side && m >= r.from && m < r.to)?.kind;
    const share = (from: number, to: number, side: number, want: string) => {
      let n = 0, all = 0;
      for (let m = from; m < to; m += 5, all++) if (kind(m, side) === want) n++;
      return n / all;
    };
    expect(share(1800, 3920, -1, 'metal')).toBe(1);
    expect(share(1800, 3920, 1, 'metal')).toBeCloseTo(0.5, 1);
    expect(share(3940, 5530, -1, 'wood')).toBe(1);
    expect(share(3940, 5530, 1, 'wood')).toBeCloseTo(0.5, 1);
    expect(share(5550, 5870, -1, 'metal')).toBe(1);
    expect(share(5870, 6030, 1, 'metal')).toBe(1);
    expect(share(5870, 6030, -1, 'wood')).toBe(1);
    for (const side of [-1, 1]) expect(share(6110, 6240, side, 'metal')).toBe(1);
    expect(share(6250, 8150, -1, 'wood')).toBe(1);
    expect(share(7870, 8150, 1, 'wood')).toBe(1);
  });

  it('starts Puerto de Navacerrada at 8.3 km', () => {
    const town = towns!.find((t) => t.name === 'Puerto de Navacerrada')!;
    const start = route.sectionStart[town.section] + town.along - town.length / 2;
    expect(start).toBeGreaterThan(8200);
    expect(start).toBeLessThan(8420);
  });

  it('keeps every building of the summit station off the road and its verge', () => {
    for (const [name, b] of Object.entries(bolaBuildings(track!.origin!))) {
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      let near = Infinity;
      for (let i = Math.floor(12300 / 2); i < 12700 / 2; i++) {
        // The road in the building's own frame, then the distance to its box.
        const dx = route.x[i] - b.x, dz = route.z[i] - b.z;
        const u = Math.abs(dx * c - dz * s) - b.d / 2, v = Math.abs(dx * s + dz * c) - b.w / 2;
        near = Math.min(near, Math.hypot(Math.max(0, u), Math.max(0, v)));
      }
      expect(near, name).toBeGreaterThan(ROAD_HALF_WIDTH + 2);
    }
  });
});
