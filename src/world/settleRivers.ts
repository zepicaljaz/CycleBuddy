import type { TerrainField } from './terrainField';

type River = { x: number[]; z: number[]; y: number[]; w: number[] };

/** Water stands at least this far under the lower of its two banks, m. */
const UNDER = 0.5;
/** Water falling more than this from one point to the next (10 m) is a cascade: left out, or it stands on the slope like a wall. */
const CASCADE = 4;
/** Where the ground downstream stands this much over the water, the stream is not cut down to it: a new piece starts there. */
const SLOT = 4;
/** Shorter pieces than this many points are left out. */
const SHORT = 5;

/**
 * The rivers of a road lowered into the ground the game draws (`npm run settle-rivers`, into `track.places.rivers`).
 * Their water came from the raw height grid, but the ground beside a road is not that grid: hairpin banks, abysses
 * (`fixes.drops`), the level bench of a town. Water left higher than its lower bank floats, or is held up by a
 * dike the channel raises (TerrainField.carveRiver). `field` must be built without rivers. It never rises downstream.
 */
export function settleRivers(field: TerrainField, rivers: readonly River[]): River[] {
  const out: River[] = [];
  const r1 = (v: number) => Math.round(v * 10) / 10;
  for (const r of rivers) {
    const n = r.x.length;
    /** The lower bank at each point, a few metres to both sides. */
    const low = r.x.map((x, i) => {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      const dx = r.x[b] - r.x[a], dz = r.z[b] - r.z[a], l = Math.hypot(dx, dz) || 1;
      let m = Infinity;
      for (const o of [0, r.w[i] / 2 + 2, r.w[i] / 2 + 5]) for (const s of o ? [-1, 1] : [1]) m = Math.min(m, field.heightAt(x - (dz / l) * o * s, r.z[i] + (dx / l) * o * s));
      return m - UNDER;
    });
    let piece: River = { x: [], z: [], y: [], w: [] };
    const end = () => {
      if (piece.x.length >= SHORT) out.push(piece);
      piece = { x: [], z: [], y: [], w: [] };
    };
    for (let i = 0; i < n; i++) {
      const own = r1(Math.min(r.y[i], low[i]) - 0.049);
      const last = piece.y.at(-1);
      if (last !== undefined && (last - own > CASCADE || own - last > SLOT)) end();
      const y = Math.min(own < r.y[i] - 0.06 ? own : r.y[i], piece.y.at(-1) ?? Infinity);
      piece.x.push(r.x[i]);
      piece.z.push(r.z[i]);
      piece.y.push(y);
      piece.w.push(r.w[i]);
    }
    end();
  }
  return out;
}
