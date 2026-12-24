/**
 * Rounds the tight corners of a real road's sampled line (2026-12-19).
 *
 * OpenStreetMap maps a village junction as two streets meeting in one node. The builders keep a
 * real road's bends as mapped, so where a route turns from one street into the next the road
 * turned through a kink of 2-4 m radius: a corner no car or bike takes, drawn as a sharp elbow
 * (Steepbank Valley at 13.5 km, Alder Halt).
 *
 * Each corner tighter than `ROUND_RADIUS` becomes a circular arc tangent to the road before and
 * after it. The arc is as wide as `ROUND_RADIUS`, or narrower where that would move the road more
 * than `ROUND_MAX_MOVE` from where it is mapped (side roads, houses and walls stand by the mapped
 * line). Hairpins and turnarounds (`ROUND_MAX_TURN` and more) keep their mapped shape: opening
 * them shortens a climb and moves its legs.
 *
 * Points only move sideways: each keeps its index, so its distance along the road (`s`) and
 * everything placed by distance (climbs, bridges, tunnels, towns, stage segments) stays put.
 */

/** Centre-line radius a corner is opened to, metres. A village street corner is about 8-12 m. */
export const ROUND_RADIUS = 12;
/** The most a point may move from the mapped line, metres. */
export const ROUND_MAX_MOVE = 3.5;
/** A bend turning this much or more within 60 m is a hairpin: left as mapped. */
export const ROUND_MAX_TURN = (120 * Math.PI) / 180;
/**
 * A kink: the whole turn within `KINK_LENGTH` metres, where the route turns from one mapped street
 * into another at an acute junction (Steepbank Valley turns 137° in one node). A real hairpin
 * turns over 20-40 m. A kink up to `KINK_MAX_TURN` is rounded, and may move the road up to
 * `KINK_MAX_MOVE`: an acute corner cannot be opened at all within `ROUND_MAX_MOVE`.
 */
export const KINK_LENGTH = 12;
export const KINK_MAX_TURN = (165 * Math.PI) / 180;
export const KINK_MAX_MOVE = 8;
/** `minArc` for a bike path, which really bends this tightly: the shortest an arc may be, as a share of the road it replaces. */
export const PATH_MIN_ARC = 0.68;

const wrapAngle = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

/** Circumradius through samples i-k, i, i+k (ring indices). */
function radiusAt(x: ArrayLike<number>, z: ArrayLike<number>, i: number, k: number, n: number): number {
  const a = (i - k + n) % n;
  const c = (i + k) % n;
  const A = Math.hypot(x[i] - x[c], z[i] - z[c]);
  const B = Math.hypot(x[a] - x[c], z[a] - z[c]);
  const C = Math.hypot(x[a] - x[i], z[a] - z[i]);
  const area = Math.abs((x[i] - x[a]) * (z[c] - z[a]) - (z[i] - z[a]) * (x[c] - x[a])) / 2;
  return area > 1e-9 ? (A * B * C) / (4 * area) : Infinity;
}

/** The tightest radius at sample i, over chords of 4 and 8 samples. */
export function cornerRadius(x: ArrayLike<number>, z: ArrayLike<number>, i: number): number {
  const n = x.length;
  return Math.min(radiusAt(x, z, i, 2, n), radiusAt(x, z, i, 4, n));
}

/** Heading of the chord from sample a to sample b (ring indices). */
function chord(x: ArrayLike<number>, z: ArrayLike<number>, a: number, b: number, n: number): number {
  const i = ((a % n) + n) % n;
  const j = ((b % n) + n) % n;
  return Math.atan2(z[j] - z[i], x[j] - x[i]);
}

/** Total signed turn of the line over samples a..b. */
function turnBetween(x: ArrayLike<number>, z: ArrayLike<number>, a: number, b: number, n: number): number {
  let t = 0;
  for (let i = a; i < b; i++) t += wrapAngle(chord(x, z, i + 1, i + 2, n) - chord(x, z, i, i + 1, n));
  return t;
}

export interface RoundResult {
  /** Corners turned into arcs. */
  rounded: number;
  /** Largest distance any point moved, metres. */
  moved: number;
}

/**
 * Rounds the corners of a closed line of points `ds` metres apart (a Route's samples), in place.
 * A real climb's route is closed too: up the road and back down to the start. `retraced`
 * (`findRetraced`) marks the samples of a way down that will be laid onto the way up: a corner
 * touching one is left alone, since the way down takes the way up's shape.
 */
export function roundCorners(x: Float32Array, z: Float32Array, ds: number, retraced?: Float32Array | null, minArc = 0): RoundResult {
  const n = x.length;
  if (n < 40) return { rounded: 0, moved: 0 };
  const x0 = Float32Array.from(x);
  const z0 = Float32Array.from(z);
  // Tight samples, in runs.
  const tight = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (cornerRadius(x0, z0, i) < ROUND_RADIUS) tight[i] = 1;
  // Start the scan on a sample that is not tight, so no run is split across the ring's seam.
  let start = 0;
  while (start < n && tight[start]) start++;
  if (start === n) return { rounded: 0, moved: 0 };
  const lead = Math.max(3, Math.round(10 / ds)); // 10 m of road either side gives the headings
  const reach = Math.round(30 / ds); // a hairpin turns its whole turn within 60 m
  const done = new Uint8Array(n);
  let rounded = 0;
  for (let q = 0; q < n; q++) {
    const c0 = start + q;
    if (!tight[c0 % n] || done[c0 % n]) continue;
    let c1 = c0;
    // One corner: the tight run, with gaps of up to 3 samples joined.
    for (let k = c0 + 1; k < c0 + n && k - c1 <= 3; k++) if (tight[k % n]) c1 = k;
    for (let k = c0; k <= c1; k++) done[k % n] = 1;
    const a = c0 - 3;
    const b = c1 + 3;
    const kink = (c1 - c0) * ds <= KINK_LENGTH;
    const maxTurn = kink ? KINK_MAX_TURN : ROUND_MAX_TURN;
    const maxMove = kink ? KINK_MAX_MOVE : ROUND_MAX_MOVE;
    if (Math.abs(turnBetween(x0, z0, c0 - reach, c1 + reach, n)) >= maxTurn) continue;
    const h1 = chord(x0, z0, a - lead, a, n);
    const h2 = chord(x0, z0, b, b + lead, n);
    const theta = wrapAngle(h2 - h1);
    if (Math.abs(theta) < (10 * Math.PI) / 180 || Math.abs(theta) >= maxTurn) continue;
    const d1x = Math.cos(h1), d1z = Math.sin(h1);
    const d2x = Math.cos(h2), d2z = Math.sin(h2);
    const ia = ((a % n) + n) % n;
    const ib = ((b % n) + n) % n;
    // Where the road before the corner and the road after it meet.
    const cross = d1x * d2z - d1z * d2x;
    if (Math.abs(cross) < 1e-6) continue;
    const t = ((x0[ib] - x0[ia]) * d2z - (z0[ib] - z0[ia]) * d2x) / cross;
    const px = x0[ia] + d1x * t;
    const pz = z0[ia] + d1z * t;
    const half = Math.abs(theta) / 2;
    // The widest arc that moves the road no more than ROUND_MAX_MOVE at its middle.
    let R = Math.min(ROUND_RADIUS, maxMove / (1 / Math.cos(half) - 1));
    let fitted = false;
    let i1 = 0;
    let i2 = 0;
    let t1x = 0, t1z = 0, t2x = 0, t2z = 0;
    for (let tries = 0; tries < 6 && R > 1; tries++, R *= 0.75) {
      const T = R * Math.tan(half);
      t1x = px - d1x * T;
      t1z = pz - d1z * T;
      t2x = px + d2x * T;
      t2z = pz + d2z * T;
      // The samples nearest the two tangent points, on their own side of the corner.
      let best1 = Infinity;
      let best2 = Infinity;
      const span = Math.round((T + 20) / ds);
      for (let k = c0 - span; k <= c0; k++) {
        const i = ((k % n) + n) % n;
        const d = Math.hypot(x0[i] - t1x, z0[i] - t1z);
        if (d < best1) { best1 = d; i1 = k; }
      }
      for (let k = c1; k <= c1 + span; k++) {
        const i = ((k % n) + n) % n;
        const d = Math.hypot(x0[i] - t2x, z0[i] - t2z);
        if (d < best2) { best2 = d; i2 = k; }
      }
      // The mapped road must run onto the arc's ends, or the join is a step.
      // An arc much shorter than the road it replaces would squeeze its samples together (a rider
      // slows down in it): then a smaller one, nearer the mapped bend.
      const squeezed = R * Math.abs(theta) < minArc * (i2 - i1) * ds;
      if (!squeezed && best1 < 0.6 + ds / 2 && best2 < 0.6 + ds / 2 && i2 - i1 >= 2) { fitted = true; break; }
    }
    if (!fitted) continue;
    // A way down laid onto the way up (retrace.ts) takes its shape from the way up: leave it be.
    if (retraced) {
      let shared = false;
      for (let k = i1 - 4; k <= i2 + 4 && !shared; k++) if (retraced[((k % n) + n) % n] >= 0) shared = true;
      if (shared) continue;
    }
    // The arc's centre, on the inside of the turn: the heading turned a quarter towards theta.
    const sign = Math.sign(theta);
    const ox = t1x - d1z * R * sign;
    const oz = t1z + d1x * R * sign;
    const v0x = t1x - ox;
    const v0z = t1z - oz;
    for (let k = i1; k <= i2; k++) {
      const f = (k - i1) / (i2 - i1);
      const ang = theta * f;
      const cs = Math.cos(ang);
      const sn = Math.sin(ang);
      const i = ((k % n) + n) % n;
      x[i] = ox + v0x * cs - v0z * sn;
      z[i] = oz + v0x * sn + v0z * cs;
    }
    // Ease the joins: the mapped road is never exactly on the tangent lines. A few light passes
    // of neighbour averaging over the arc and 8 m either side; on an 8 m arc each pass pulls the
    // road in by under 0.1 m.
    for (let pass = 0; pass < 4; pass++) {
      for (let k = i1 - 4; k <= i2 + 4; k++) {
        const i = ((k % n) + n) % n;
        const w = k < i1 ? 1 - (i1 - k) / 5 : k > i2 ? 1 - (k - i2) / 5 : 1;
        const pi = (((k - 1) % n) + n) % n;
        const ni = (((k + 1) % n) + n) % n;
        x[i] += ((x[pi] + x[ni]) / 2 - x[i]) * 0.5 * w;
        z[i] += ((z[pi] + z[ni]) / 2 - z[i]) * 0.5 * w;
      }
    }
    rounded++;
  }
  let moved = 0;
  for (let i = 0; i < n; i++) moved = Math.max(moved, Math.hypot(x[i] - x0[i], z[i] - z0[i]));
  return { rounded, moved };
}
