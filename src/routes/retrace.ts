/**
 * A real road is ridden up and back down the same line. The way down is not a second
 * road: its samples are laid onto the way up, and the road is drawn once. Drawn twice,
 * the two copies cross each other (two greys, doubled centre line, buried road paint).
 */

/** The same road: this close sideways and in height. The two directions differ by a few cm. */
export const RETRACE_NEAR = 0.5;
const RETRACE_RISE = 1;
/** Samples closer than this along the lap are the road itself, not a second pass. */
const MIN_ALONG = 24;
/** A shorter overlap is where a turnaround loop touches itself. It stays its own road. */
const MIN_RUN = 25;
const CELL = 8;

export interface RoadLine {
  count: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
}

/**
 * For every sample, the place on an earlier stretch of road that it runs over, as a
 * fractional sample index (12.25 is a quarter of the way from sample 12 to 13), or -1.
 */
export function findRetraced(line: RoadLine): Float32Array {
  const { count: n, x, y, z } = line;
  const out = new Float32Array(n).fill(-1);
  const key = (ix: number, iz: number) => (ix + 32768) * 65536 + (iz + 32768);
  /** Samples that are road of their own, by map cell. */
  const own = new Map<number, number[]>();
  const apart = (i: number, j: number) => Math.min(Math.abs(i - j), n - Math.abs(i - j)) > MIN_ALONG;
  const place = (i: number) => {
    const k = key(Math.floor(x[i] / CELL), Math.floor(z[i] / CELL));
    const cell = own.get(k);
    if (cell) cell.push(i);
    else own.set(k, [i]);
  };

  /** Where sample i lies on road found so far, or -1. */
  const match = (i: number): number => {
    const before = Math.max(0, i - 1);
    const after = Math.min(n - 1, i + 1);
    const hx = x[after] - x[before];
    const hz = z[after] - z[before];
    const heading = Math.hypot(hx, hz) || 1;
    const cx = Math.floor(x[i] / CELL);
    const cz = Math.floor(z[i] / CELL);
    let best = RETRACE_NEAR;
    let found = -1;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (const j of own.get(key(cx + dx, cz + dz)) ?? []) {
          // The stretch on either side of j, as long as both its ends are road of their own.
          for (const a of [j - 1, j]) {
            const b = a + 1;
            if (a < 0 || b >= i || out[a] >= 0 || out[b] >= 0 || !apart(i, a) || !apart(i, b)) continue;
            const vx = x[b] - x[a];
            const vz = z[b] - z[a];
            const l2 = vx * vx + vz * vz;
            if (l2 < 1e-6) continue;
            if (Math.abs(vx * hx + vz * hz) < 0.7 * Math.sqrt(l2) * heading) continue;
            const t = Math.max(0, Math.min(1, ((x[i] - x[a]) * vx + (z[i] - z[a]) * vz) / l2));
            const d = Math.hypot(x[i] - x[a] - vx * t, z[i] - z[a] - vz * t);
            if (d > best || Math.abs(y[a] + (y[b] - y[a]) * t - y[i]) > RETRACE_RISE) continue;
            best = d;
            found = a + t;
          }
        }
      }
    }
    return found;
  };

  let start = -1;
  // A run too short to be the way back is given back to the road.
  const close = (end: number) => {
    if (start >= 0 && end - start < MIN_RUN) {
      for (let k = start; k < end; k++) {
        out[k] = -1;
        place(k);
      }
    }
    start = -1;
  };
  for (let i = 0; i < n; i++) {
    out[i] = match(i);
    if (out[i] >= 0) {
      if (start < 0) start = i;
    } else {
      close(i);
      place(i);
    }
  }
  close(n);
  return out;
}

/** Moves every retracing sample exactly onto the road it runs over. Returns `findRetraced`. */
export function layOntoRoad(line: RoadLine, found?: Float32Array): Float32Array {
  const retraced = found ?? findRetraced(line);
  const { count, x, y, z } = line;
  // Only samples that are road of their own are read, and they never move.
  for (let i = 0; i < count; i++) {
    if (retraced[i] < 0) continue;
    const a = Math.min(count - 2, Math.floor(retraced[i]));
    const t = retraced[i] - a;
    x[i] = x[a] + (x[a + 1] - x[a]) * t;
    y[i] = y[a] + (y[a + 1] - y[a]) * t;
    z[i] = z[a] + (z[a + 1] - z[a]) * t;
  }
  return retraced;
}
