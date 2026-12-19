/**
 * The menu flyover's camera path: a smooth line beside the road that is flown at one speed.
 *
 * The first flyover put the camera 90 m to the right of the road at the road's own pace. On a bend
 * tighter than 90 m the inside point runs backwards, on a hairpin it spins, on a straight it is
 * twice as fast as on an outside bend (measured on Lombardy Lakes: backwards 9 % of the time, 0 to 90 m/s).
 * This path is built from the road *smoothed* over a few hundred metres, kept to the outside of
 * every bend it could not clear, and measured along itself, so the camera never goes backwards and its
 * speed is `FLY_SPEED` everywhere. Pure maths (no three.js), built once per world.
 */
import type { Route } from '../routes/route';

/** Camera speed along the path, m/s. */
export const FLY_SPEED = 22;
/** Metres between the road samples the path is built from. */
const STEP = 10;
/** Metres between the samples of the finished path (positions are interpolated between them). */
const PATH_STEP = 5;
/** Gaussian width of the road smoothing: a hairpin stack turns into one broad bend. */
const ROAD_SIGMA = 140;
/** Gaussian width of the sideways-offset and height smoothing. */
const OFFSET_SIGMA = 60;
const HEIGHT_SIGMA = 80;
/** The offset line may not bend tighter than this (m); where it does it is relaxed, a Gaussian of `RELAX_SIGMA` at a time. */
const MIN_RADIUS = 90;
const RELAX_SIGMA = 60;
const RELAX_REACH = 40;
const RELAX_PASSES = 40;
/** Sideways offset to the right of the smoothed road, and the most of a bend's radius it may use. */
const SIDE = 90;
const RADIUS_SHARE = 0.5;
/** Height above the smoothed road, and above the highest ground under the path (the hard floor in `World` is 14 m). */
const HEIGHT = 75;
const GROUND_MARGIN = 45;
/** The camera looks this far ahead along the path, toward the road side, and a little above the road. */
const AHEAD = 260;
const LOOK_LIFT = 10;
/** The look point sits this share of the way from the path toward the road, sideways. */
const LOOK_TURN = 0.45;

export interface FlyView {
  x: number;
  y: number;
  z: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  /** Road distance of the point of the road the camera is beside. */
  s: number;
}

/** Circular Gaussian smoothing of a closed loop's samples. */
function smoothLoop(a: Float64Array, sigmaSamples: number): Float64Array {
  const n = a.length;
  const radius = Math.max(1, Math.min(Math.ceil(sigmaSamples * 3), (n >> 1) - 1));
  const w = new Float64Array(radius + 1);
  let total = 0;
  for (let k = 0; k <= radius; k++) {
    w[k] = Math.exp(-(k * k) / (2 * sigmaSamples * sigmaSamples));
    total += k === 0 ? w[k] : 2 * w[k];
  }
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let sum = w[0] * a[i];
    for (let k = 1; k <= radius; k++) sum += w[k] * (a[(i + k) % n] + a[(i - k + n) % n]);
    out[i] = sum / total;
  }
  return out;
}


/** Value of a closed loop of samples at a fractional index. */
function lerpLoop(a: Float64Array, f: number): number {
  const n = a.length;
  const i = Math.floor(f);
  const t = f - i;
  return a[((i % n) + n) % n] * (1 - t) + a[(((i + 1) % n) + n) % n] * t;
}

/** Length of a closed horizontal polyline. */
function evenLength(x: Float64Array, z: Float64Array): number {
  const n = x.length;
  let total = 0;
  for (let i = 0; i < n; i++) total += Math.hypot(x[(i + 1) % n] - x[i], z[(i + 1) % n] - z[i]);
  return total;
}

/** The same closed polyline on `n` points an even distance apart, carrying a fractional road index along. */
function evenly(x: Float64Array, z: Float64Array, at: Float64Array, n: number): { x: Float64Array; z: Float64Array; at: Float64Array; length: number } {
  const m = x.length;
  const cum = new Float64Array(m + 1);
  for (let i = 0; i < m; i++) cum[i + 1] = cum[i] + Math.hypot(x[(i + 1) % m] - x[i], z[(i + 1) % m] - z[i]);
  const length = cum[m];
  const ox = new Float64Array(n);
  const oz = new Float64Array(n);
  const oa = new Float64Array(n);
  let i = 0;
  for (let k = 0; k < n; k++) {
    const u = (k * length) / n;
    while (i < m - 1 && cum[i + 1] <= u) i++;
    const t = (u - cum[i]) / (cum[i + 1] - cum[i] || 1);
    const a = (i + 1) % m;
    ox[k] = x[i] + (x[a] - x[i]) * t;
    oz[k] = z[i] + (z[a] - z[i]) * t;
    oa[k] = at[i] + ((a === 0 ? at[0] + m : at[a]) - at[i]) * t;
  }
  return { x: ox, z: oz, at: oa, length };
}

export class FlyPath {
  /** Length of the closed camera path, metres. */
  readonly length: number;
  private readonly n: number;
  private readonly px: Float64Array;
  private readonly py: Float64Array;
  private readonly pz: Float64Array;
  private readonly cx: Float64Array;
  private readonly cy: Float64Array;
  private readonly cz: Float64Array;
  private readonly rs: Float64Array;
  private readonly roadLength: number;

  constructor(route: Route, ground?: (x: number, z: number) => number) {
    const len = route.length;
    const n0 = Math.max(16, Math.round(len / STEP));
    const ds = len / n0;
    const x = new Float64Array(n0);
    const y = new Float64Array(n0);
    const z = new Float64Array(n0);
    for (let i = 0; i < n0; i++) {
      const p = route.sample(i * ds);
      x[i] = p.x;
      y[i] = p.y;
      z[i] = p.z;
    }
    const sx = smoothLoop(x, ROAD_SIGMA / ds);
    const sz = smoothLoop(z, ROAD_SIGMA / ds);
    const sy = smoothLoop(y, ROAD_SIGMA / ds);
    // Heading and curvature of the smoothed road. A positive curvature bends to the right.
    const tx = new Float64Array(n0);
    const tz = new Float64Array(n0);
    for (let i = 0; i < n0; i++) {
      const a = (i + 1) % n0;
      const b = (i - 1 + n0) % n0;
      const dx = sx[a] - sx[b];
      const dz = sz[a] - sz[b];
      const l = Math.hypot(dx, dz) || 1;
      tx[i] = dx / l;
      tz[i] = dz / l;
    }
    const bend = new Float64Array(n0);
    for (let i = 0; i < n0; i++) {
      const a = (i + 1) % n0;
      const b = (i - 1 + n0) % n0;
      const turn = Math.atan2(tx[b] * tz[a] - tz[b] * tx[a], tx[b] * tx[a] + tz[b] * tz[a]);
      // Per metre of the smoothed line itself, not of the road: a hairpin stack's smoothed line
      // creeps along at a fraction of the road's pace, and its bends are that much tighter.
      const chord = Math.hypot(sx[a] - sx[b], sz[a] - sz[b]);
      bend[i] = Math.max(0, turn / Math.max(chord, 0.5));
    }
    // The sharpest bend within reach of each point sets how far out it may sit, so smoothing the
    // offset below can never push it past a bend's radius.
    const reach = Math.ceil((3 * OFFSET_SIGMA) / ds);
    const side = new Float64Array(n0);
    for (let i = 0; i < n0; i++) {
      let sharp = 0;
      for (let k = -reach; k <= reach; k++) sharp = Math.max(sharp, bend[(i + k + n0 * 8) % n0]);
      side[i] = sharp > 1e-6 ? Math.min(SIDE, RADIUS_SHARE / sharp) : SIDE;
    }
    const offset = smoothLoop(side, OFFSET_SIGMA / ds);
    const rawX = new Float64Array(n0);
    const rawZ = new Float64Array(n0);
    const high = new Float64Array(n0);
    for (let i = 0; i < n0; i++) {
      rawX[i] = sx[i] - tz[i] * offset[i];
      rawZ[i] = sz[i] + tx[i] * offset[i];
      high[i] = sy[i] + HEIGHT;
      if (ground) high[i] = Math.max(high[i], Math.max(ground(rawX[i], rawZ[i]), ground(sx[i], sz[i])) + GROUND_MARGIN);
    }
    // Smoothing the road cannot open a hairpin: two legs 30 m apart stay a U with a 15 m radius. So
    // the offset line is relaxed where it still bends tighter than `MIN_RADIUS`: smoothed a little more,
    // only there, on even steps, until no bend is left. `at` is the fractional road sample each point
    // belongs to, so the road distance and the smoothed road follow it through.
    let bx: Float64Array = rawX;
    let bz: Float64Array = rawZ;
    let at: Float64Array = new Float64Array(n0);
    for (let i = 0; i < n0; i++) at[i] = i;
    for (let pass = 0; pass <= RELAX_PASSES; pass++) {
      const even = evenly(bx, bz, at, n0);
      bx = even.x;
      bz = even.z;
      at = even.at;
      if (pass === RELAX_PASSES) break;
      const step = even.length / n0;
      const tight = new Float64Array(n0);
      let any = false;
      for (let i = 0; i < n0; i++) {
        const a = (i + 1) % n0;
        const c = (i - 1 + n0) % n0;
        const t1x = bx[i] - bx[c];
        const t1z = bz[i] - bz[c];
        const t2x = bx[a] - bx[i];
        const t2z = bz[a] - bz[i];
        const turn = Math.atan2(t1x * t2z - t1z * t2x, t1x * t2x + t1z * t2z);
        if (Math.abs(turn) / Math.max(1e-6, (Math.hypot(t1x, t1z) + Math.hypot(t2x, t2z)) / 2) > 1 / MIN_RADIUS) {
          tight[i] = 1;
          any = true;
        }
      }
      if (!any) break;
      const weight = smoothLoop(tight, RELAX_REACH / step);
      const sbx = smoothLoop(bx, RELAX_SIGMA / step);
      const sbz = smoothLoop(bz, RELAX_SIGMA / step);
      const nbx = new Float64Array(n0);
      const nbz = new Float64Array(n0);
      for (let i = 0; i < n0; i++) {
        const w = Math.min(1, weight[i] * 4);
        nbx[i] = bx[i] + (sbx[i] - bx[i]) * w;
        nbz[i] = bz[i] + (sbz[i] - bz[i]) * w;
      }
      bx = nbx;
      bz = nbz;
    }
    const ox = bx;
    const oz = bz;
    const ground0 = new Float64Array(n0);
    for (let i = 0; i < n0; i++) ground0[i] = lerpLoop(high, at[i]);
    const finalStep = evenLength(ox, oz) / n0;
    const oy = smoothLoop(ground0, HEIGHT_SIGMA / finalStep);

    // Measure the path along itself, then lay it out at even steps.
    const cum = new Float64Array(n0 + 1);
    for (let i = 0; i < n0; i++) {
      const a = (i + 1) % n0;
      cum[i + 1] = cum[i] + Math.hypot(ox[a] - ox[i], oy[a] - oy[i], oz[a] - oz[i]);
    }
    this.length = cum[n0];
    this.roadLength = len;
    const m = Math.max(16, Math.round(this.length / PATH_STEP));
    this.n = m;
    this.px = new Float64Array(m);
    this.py = new Float64Array(m);
    this.pz = new Float64Array(m);
    this.cx = new Float64Array(m);
    this.cy = new Float64Array(m);
    this.cz = new Float64Array(m);
    this.rs = new Float64Array(m);
    let i = 0;
    for (let k = 0; k < m; k++) {
      const u = (k * this.length) / m;
      while (i < n0 - 1 && cum[i + 1] <= u) i++;
      const span = cum[i + 1] - cum[i] || 1;
      const t = (u - cum[i]) / span;
      const a = (i + 1) % n0;
      this.px[k] = ox[i] + (ox[a] - ox[i]) * t;
      this.py[k] = oy[i] + (oy[a] - oy[i]) * t;
      this.pz[k] = oz[i] + (oz[a] - oz[i]) * t;
      const here = at[i] + ((a === 0 ? at[0] + n0 : at[a]) - at[i]) * t;
      this.cx[k] = lerpLoop(sx, here);
      this.cy[k] = lerpLoop(sy, here);
      this.cz[k] = lerpLoop(sz, here);
      this.rs[k] = (here % n0) * ds;
    }
    // What the camera looks at: the path itself, a little ahead of it and turned toward the road by
    // the share of the distance to the road. The smoothed road is not used directly: a hairpin's
    // smoothed U would swing the view; the relaxed path does not.
    for (let k = 0; k < m; k++) {
      const a = (k + 1) % m;
      const c = (k - 1 + m) % m;
      const dx = this.px[a] - this.px[c];
      const dz = this.pz[a] - this.pz[c];
      const l = Math.hypot(dx, dz) || 1;
      const toRoad = Math.hypot(this.cx[k] - this.px[k], this.cz[k] - this.pz[k]);
      const shift = LOOK_TURN * Math.min(toRoad, SIDE);
      this.cx[k] = this.px[k] + (dz / l) * shift;
      this.cz[k] = this.pz[k] - (dx / l) * shift;
    }
  }

  /** `u` brought into 0..length. */
  wrapU(u: number): number {
    return ((u % this.length) + this.length) % this.length;
  }

  /** Where on the path the camera is beside road distance `s`. */
  uOfRoad(s: number): number {
    const road = ((s % this.roadLength) + this.roadLength) % this.roadLength;
    // `rs` rises with the index: bisect for the sample at or before `road`.
    let lo = 0;
    let hi = this.n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.rs[mid] <= road) lo = mid;
      else hi = mid - 1;
    }
    const next = lo + 1 < this.n ? this.rs[lo + 1] : this.roadLength;
    const t = next > this.rs[lo] ? (road - this.rs[lo]) / (next - this.rs[lo]) : 0;
    return ((lo + t) * this.length) / this.n;
  }

  /** The camera and what it looks at, `u` metres along the path. Cubic between samples, so the heading never kinks. */
  at(u: number, out: FlyView): FlyView {
    const n = this.n;
    const f = (this.wrapU(u) / this.length) * n;
    const k = Math.floor(f) % n;
    const t = f - Math.floor(f);
    out.x = cubic(this.px, k, t, n);
    out.y = cubic(this.py, k, t, n);
    out.z = cubic(this.pz, k, t, n);
    const k1 = (k + 1) % n;
    const next = k1 === 0 ? this.roadLength : this.rs[k1];
    out.s = this.rs[k] + (next - this.rs[k]) * t;
    const g = (this.wrapU(u + AHEAD) / this.length) * n;
    const j = Math.floor(g) % n;
    const tj = g - Math.floor(g);
    out.lookX = cubic(this.cx, j, tj, n);
    out.lookY = cubic(this.cy, j, tj, n) + LOOK_LIFT;
    out.lookZ = cubic(this.cz, j, tj, n);
    return out;
  }
}

/** Catmull-Rom through a closed loop of samples, between `k` and `k + 1`. */
function cubic(a: Float64Array, k: number, t: number, n: number): number {
  const p0 = a[(k - 1 + n) % n];
  const p1 = a[k];
  const p2 = a[(k + 1) % n];
  const p3 = a[(k + 2) % n];
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
}
