/**
 * How a train follows its track: the geometry for the railway models built by
 * scripts/blender/railway.py (train_loco, train_coach, their bogies, rail_track).
 *
 * As on a real train, each bogie follows the rails on its own and the body hangs
 * between its two bogie pivots: on a curve the bogies turn with the rails while the
 * body lies along the chord between them, its middle inside the curve and its ends
 * swinging out. On curves the outer rail is raised (cant), so bogies, body and track
 * lean into the curve. The line itself is smoothed (a centripetal Catmull-Rom through
 * the given points, resampled every metre), so heading and curvature change smoothly
 * and cant ramps in over 60 m, like a transition curve.
 *
 * Coordinates are three.js: y up, the models' long axis +X. Pure maths, no scene.
 */

/** Rail-top height over the ground on a rail_track piece (Blender RAIL_TOP). */
export const RAIL_TOP = 0.59;
/** Length of one rail_track piece; pieces join end to end. */
export const TRACK_PIECE = 12;
/** Standard gauge, metres between the rails' inner faces. */
export const GAUGE = 1.435;
/** Largest cant (raised outer rail) used, metres, after EN 13803's normal limits. */
export const MAX_CANT = 0.15;
/** Smallest curve radius a line should have; mountain main lines go down to about this. */
export const MIN_RADIUS = 190;

/** Each vehicle: length over the buffers and its bogie pivots at +-pivot from the middle. */
export const TRAIN_CARS = {
  loco: { model: 'train_loco', bogie: 'train_bogie_loco', length: 19.84, pivot: 5.3 },
  coach: { model: 'train_coach', bogie: 'train_bogie_coach', length: 24.84, pivot: 8.4 },
} as const;
export type CarKind = keyof typeof TRAIN_CARS;

/** Gap between two vehicles' buffers, metres. */
export const COUPLING_GAP = 0.1;

export interface TrackPose {
  x: number;
  y: number;
  z: number;
  /** Direction of travel in the ground plane: atan2(dz, dx). */
  heading: number;
  /** Rise over run. */
  grade: number;
  /** d(heading)/ds, 1/m: positive turns toward +z (to the left of +x seen from above +y). */
  curvature: number;
  /** Roll of the track here (raised outer rail), radians, positive leans toward +z. */
  cant: number;
}

/** Position and three.js rotation for an Object3D, Euler order 'YZX'. */
export interface Placement {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** A railway line: a smooth curve through `points`, sampled every `step` metres. */
export class TrackLine {
  readonly length: number;
  readonly step: number;
  private readonly xs: Float64Array;
  private readonly ys: Float64Array;
  private readonly zs: Float64Array;
  private readonly hs: Float64Array;
  private readonly ks: Float64Array;
  /** Cant (roll, radians) ramped over the transition length. */
  private readonly cs: Float64Array;
  /** Line speed the cant is set for, km/h. */
  readonly speedKmh: number;

  /**
   * `speedKmh`: the line speed the cant is set for. `smooth`: Gaussian width (m) the
   * line is eased with, so a straight meeting an arc gets a short transition curve
   * instead of a kink. `transition`: length (m) over which the cant ramps in and out
   * (real lines ramp about 1 mm per 400 mm: 0.15 m over 60 m).
   */
  constructor(
    points: readonly { x: number; y: number; z: number }[],
    { speedKmh = 100, step = 1, smooth = 5, transition = 60 }: { speedKmh?: number; step?: number; smooth?: number; transition?: number } = {},
  ) {
    if (points.length < 2) throw new Error('a track line needs two points');
    this.speedKmh = speedKmh;
    this.step = step;
    const fine = catmullRom(points, 16);
    // Arc length along the fine polyline, then resample at even steps.
    const cum = [0];
    for (let i = 1; i < fine.length; i++) {
      const a = fine[i - 1];
      const b = fine[i];
      cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
    }
    const total = cum[cum.length - 1];
    const n = Math.max(2, Math.round(total / step) + 1);
    this.length = total;
    const ds = total / (n - 1);
    this.step = ds;
    this.xs = new Float64Array(n);
    this.ys = new Float64Array(n);
    this.zs = new Float64Array(n);
    let j = 0;
    for (let i = 0; i < n; i++) {
      const s = i * ds;
      while (j < cum.length - 2 && cum[j + 1] < s) j++;
      const t = cum[j + 1] > cum[j] ? Math.min(1, Math.max(0, (s - cum[j]) / (cum[j + 1] - cum[j]))) : 0;
      this.xs[i] = fine[j].x + (fine[j + 1].x - fine[j].x) * t;
      this.ys[i] = fine[j].y + (fine[j + 1].y - fine[j].y) * t;
      this.zs[i] = fine[j].z + (fine[j + 1].z - fine[j].z) * t;
    }
    // Ease the line: repeated [1 2 1] passes approximate a Gaussian of width `smooth`
    // (variance per pass half a step squared). Ends stay put.
    const passes = Math.round((2 * smooth * smooth) / (ds * ds));
    for (const arr of [this.xs, this.ys, this.zs]) {
      const tmp = new Float64Array(n);
      for (let k = 0; k < passes; k++) {
        for (let i = 1; i < n - 1; i++) tmp[i] = (arr[i - 1] + 2 * arr[i] + arr[i + 1]) / 4;
        for (let i = 1; i < n - 1; i++) arr[i] = tmp[i];
      }
    }
    this.hs = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      this.hs[i] = Math.atan2(this.zs[b] - this.zs[a], this.xs[b] - this.xs[a]);
    }
    // Unwrap so headings interpolate across +-pi, then curvature from neighbours.
    for (let i = 1; i < n; i++) this.hs[i] = this.hs[i - 1] + wrap(this.hs[i] - this.hs[i - 1]);
    this.ks = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      this.ks[i] = b > a ? (this.hs[b] - this.hs[a]) / ((b - a) * ds) : 0;
    }
    // Cant for each sample, then its running mean over the transition length: the
    // cant ramps linearly into and out of a curve.
    this.cs = new Float64Array(n);
    const half = Math.max(0, Math.round(transition / ds / 2));
    const pre = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + cantAngle(this.ks[i], speedKmh);
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - half);
      const b = Math.min(n - 1, i + half);
      this.cs[i] = (pre[b + 1] - pre[a]) / (b - a + 1);
    }
  }

  /**
   * The line at arc length s (clamped to the line). Pass `out` in per-frame code: then nothing is
   * allocated.
   */
  at(s: number, out?: TrackPose): TrackPose {
    const n = this.xs.length;
    const f = Math.min(n - 1, Math.max(0, s / this.step));
    const i = Math.min(n - 2, Math.floor(f));
    const t = f - i;
    const { xs, ys, zs, hs, ks, cs } = this;
    const run = Math.hypot(xs[i + 1] - xs[i], zs[i + 1] - zs[i]);
    const o = out ?? { x: 0, y: 0, z: 0, heading: 0, grade: 0, curvature: 0, cant: 0 };
    o.x = xs[i] + (xs[i + 1] - xs[i]) * t;
    o.y = ys[i] + (ys[i + 1] - ys[i]) * t;
    o.z = zs[i] + (zs[i + 1] - zs[i]) * t;
    o.heading = hs[i] + (hs[i + 1] - hs[i]) * t;
    o.grade = run > 1e-9 ? (ys[i + 1] - ys[i]) / run : 0;
    o.curvature = ks[i] + (ks[i + 1] - ks[i]) * t;
    o.cant = cs[i] + (cs[i + 1] - cs[i]) * t;
    return o;
  }

  /** Tightest radius along the line, metres. */
  minRadius(): number {
    let k = 0;
    for (let i = 1; i < this.ks.length - 1; i++) k = Math.max(k, Math.abs(this.ks[i]));
    return k > 0 ? 1 / k : Infinity;
  }
}

/** Centripetal Catmull-Rom through the points, `per` samples a span. */
function catmullRom(p: readonly { x: number; y: number; z: number }[], per: number) {
  const pts = p.map((q) => ({ x: q.x, y: q.y, z: q.z }));
  const n = pts.length;
  const get = (i: number) => {
    if (i < 0) return { x: 2 * pts[0].x - pts[1].x, y: 2 * pts[0].y - pts[1].y, z: 2 * pts[0].z - pts[1].z };
    if (i >= n) return { x: 2 * pts[n - 1].x - pts[n - 2].x, y: 2 * pts[n - 1].y - pts[n - 2].y, z: 2 * pts[n - 1].z - pts[n - 2].z };
    return pts[i];
  };
  const out: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < n - 1; i++) {
    const P = [get(i - 1), get(i), get(i + 1), get(i + 2)];
    const tj = (a: (typeof P)[0], b: (typeof P)[0]) => Math.max(1e-6, Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)));
    const t0 = 0;
    const t1 = t0 + tj(P[0], P[1]);
    const t2 = t1 + tj(P[1], P[2]);
    const t3 = t2 + tj(P[2], P[3]);
    for (let k = 0; k < per; k++) {
      const t = t1 + ((t2 - t1) * k) / per;
      const L = (a: (typeof P)[0], b: (typeof P)[0], ta: number, tb: number) => {
        const u = (t - ta) / (tb - ta);
        return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u };
      };
      const A1 = L(P[0], P[1], t0, t1);
      const A2 = L(P[1], P[2], t1, t2);
      const A3 = L(P[2], P[3], t2, t3);
      const B1 = L(A1, A2, t0, t2);
      const B2 = L(A2, A3, t1, t3);
      out.push(L(B1, B2, t1, t2));
    }
  }
  out.push({ ...pts[n - 1] });
  return out;
}

/**
 * Cant on a curve, as a roll angle (radians, positive leans toward +z, i.e. into a
 * curve with positive curvature). Equilibrium cant for the line speed,
 * e = 11.8 v^2 / R mm (v in km/h), capped at MAX_CANT.
 */
export function cantAngle(curvature: number, lineSpeedKmh: number): number {
  const e = Math.min(MAX_CANT, (11.8 * lineSpeedKmh * lineSpeedKmh * Math.abs(curvature)) / 1000);
  return Math.sign(curvature) * Math.asin(e / (GAUGE + 0.065));
}

function poseAt(line: TrackLine, s: number): Placement {
  const p = line.at(s);
  // The vehicles' origin is on the rail tops; the line runs at the ground under a track piece.
  return { x: p.x, y: p.y + RAIL_TOP, z: p.z, yaw: -p.heading, pitch: Math.atan(p.grade), roll: p.cant };
}

export interface VehiclePlacement {
  body: Placement;
  bogies: [Placement, Placement];
}

/**
 * One vehicle with its middle at arc length s. Each bogie sits on the line at s +- pivot,
 * turned and canted with the rails there; the body's origin is midway between the
 * two pivots, its long axis along the chord from the rear pivot to the front one.
 */
export function placeVehicle(line: TrackLine, s: number, pivot: number): VehiclePlacement {
  const front = poseAt(line, s + pivot);
  const rear = poseAt(line, s - pivot);
  const dx = front.x - rear.x;
  const dy = front.y - rear.y;
  const dz = front.z - rear.z;
  const body: Placement = {
    x: (front.x + rear.x) / 2,
    y: (front.y + rear.y) / 2,
    z: (front.z + rear.z) / 2,
    yaw: -Math.atan2(dz, dx),
    pitch: Math.atan2(dy, Math.hypot(dx, dz)),
    roll: (front.roll + rear.roll) / 2,
  };
  return { body, bogies: [rear, front] };
}

/**
 * A whole train with the front of its first vehicle at arc length headS, the rest
 * following behind (toward s = 0). Running backward is the same call with headS
 * decreasing; the vehicles just follow the line.
 */
export function placeTrain(line: TrackLine, headS: number, cars: readonly CarKind[]) {
  const out: { kind: CarKind; s: number; place: VehiclePlacement }[] = [];
  let front = headS;
  for (const kind of cars) {
    const car = TRAIN_CARS[kind];
    const s = front - car.length / 2;
    out.push({ kind, s, place: placeVehicle(line, s, car.pivot) });
    front = s - car.length / 2 - COUPLING_GAP;
  }
  return out;
}

/** Length of a train over its buffers, metres. */
export function trainLength(cars: readonly CarKind[]): number {
  return cars.reduce((sum, k) => sum + TRAIN_CARS[k].length, 0) + COUPLING_GAP * Math.max(0, cars.length - 1);
}

/** Height on a rail_track piece about which the sleepers and rails cant (the gravel top). */
const CANT_PIVOT_Y = 0.33;

/**
 * Bend a rail_track piece's positions (non-indexed xyz, three.js) onto the line, the
 * piece's middle at arc length s0: every vertex goes to its arc length along the line
 * (s0 + x) and its offset across it (local +z to the line's left of travel), and the
 * sleepers and rails (above the gravel top) lean with the cant. The bed and rails are
 * cut every 2 m, so a piece follows any curve down to MIN_RADIUS within millimetres.
 */
export function bendTrackPiece(src: Float32Array, line: TrackLine, s0: number, out = new Float32Array(src.length)): Float32Array {
  const p: TrackPose = { x: 0, y: 0, z: 0, heading: 0, grade: 0, curvature: 0, cant: 0 };
  for (let i = 0; i < src.length; i += 3) {
    const lx = src[i];
    const ly = src[i + 1];
    const lz = src[i + 2];
    line.at(s0 + lx, p);
    let across = lz;
    let up = ly;
    if (ly > CANT_PIVOT_Y - 0.08) {
      const r = p.cant;
      const dy = ly - CANT_PIVOT_Y;
      up = CANT_PIVOT_Y + dy * Math.cos(r) - lz * Math.sin(r);
      across = dy * Math.sin(r) + lz * Math.cos(r);
    }
    const nx = -Math.sin(p.heading);
    const nz = Math.cos(p.heading);
    out[i] = p.x + nx * across;
    out[i + 1] = p.y + up;
    out[i + 2] = p.z + nz * across;
  }
  return out;
}
