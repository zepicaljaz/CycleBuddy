import type { Route } from '../routes/route';
import { roadPoint } from './road';
import { ROAD_HALF_WIDTH } from './terrainField';

/**
 * A side road's mouth on the ridden road, built as one surface (no three.js here: the plan and
 * the grid; sideRoads.ts draws it).
 *
 * The mouth is worked out in the ridden road's own frame: s metres along it, v metres out from
 * its centre line on the side the road joins. In that frame the ridden road's edge is the
 * straight line v = H, so a kerb return is a plain circle tangent to that line and to the side
 * road's edge, and `roadPoint` takes every point back to the world
 * exactly as road.ts draws the road (its 4 m segments, an inner bend's drawn-in edge). The
 * mouth's surface is a grid between four boundaries: along the ridden road's edge (MOUTH_TUCK
 * in under its asphalt), up each kerb return and on along the side road's edge, and across the
 * side road where its own strip starts. So it meets the ridden road's asphalt along its whole
 * edge, and the side road's strip on one shared cross-section: no gap, no second layer.
 *
 * Rules: docs/REAL_ROADS.md → "Junction mouths".
 */

/** The mouth runs this far in under the ridden road's asphalt, metres (its edge line covers the seam). */
export const MOUTH_TUCK = 0.3;
/** Farthest along the ridden road a kerb return's centre may sit from where the edge crosses, metres. */
const RETURN_REACH = 40;
/** Most cross-sections of a side road a mouth may take (a long taper at a shallow angle). */
const MOST_ROWS = 18;
/** A kerb return meets the side road's edge within this many of its cross-sections (16 m). */
const RETURN_ROWS = 6;
/** Grid spacing of a mouth: along the ridden road and up the returns, metres. */
const ALONG = 1.5;
const UP = 1.2;

export type SV = [number, number];

/** A cross-section of a side road, as sideRoadRows makes them: centre, unit right, half widths. */
export interface Section {
  x: number;
  z: number;
  nx: number;
  nz: number;
  left: number;
  right: number;
}

/**
 * The road a mouth opens off, as a frame: s along its edge, lat out from its centre line (+ right
 * of increasing s), its edge at lat = `half`. `local` is the inverse of `world` near a guess.
 */
export interface MouthFrame {
  readonly half: number;
  world(s: number, lat: number): [number, number, number];
  local(x: number, z: number, s: number, lat: number): SV;
}

/** The drawn ridden road as a frame: (s, lat) ↔ world, `local` the exact inverse of `roadPoint`. */
export class RoadFrame implements MouthFrame {
  readonly half = ROAD_HALF_WIDTH;
  constructor(readonly route: Route) {}

  world(s: number, lat: number): [number, number, number] {
    return roadPoint(this.route, s, lat);
  }

  /** The (s, lat) that `world` takes to (x, z), by Newton's method from a guess a few metres off. */
  local(x: number, z: number, s: number, lat: number): SV {
    const h = 0.05;
    for (let it = 0; it < 16; it++) {
      const p = roadPoint(this.route, s, lat);
      const fx = p[0] - x;
      const fz = p[2] - z;
      if (fx * fx + fz * fz < 1e-10) break;
      const ps = roadPoint(this.route, s + h, lat);
      const pl = roadPoint(this.route, s, lat + h);
      const a = (ps[0] - p[0]) / h;
      const b = (pl[0] - p[0]) / h;
      const c = (ps[2] - p[2]) / h;
      const d = (pl[2] - p[2]) / h;
      const det = a * d - b * c;
      if (Math.abs(det) < 1e-9) break;
      let ds = (d * fx - b * fz) / det;
      let dl = (a * fz - c * fx) / det;
      const m = Math.hypot(ds, dl);
      if (m > 4) {
        ds *= 4 / m;
        dl *= 4 / m;
      }
      s -= ds;
      lat -= dl;
    }
    return [s, lat];
  }
}

/**
 * A roundabout's ring as a frame: s along its outer edge (clockwise seen from above, so lat is out
 * from the centre), lat out from its centre line. Log-polar (conformal): a kerb return planned as
 * a circle in the frame stays round in the world, and along the edge the frame is true to scale.
 */
export class RingFrame implements MouthFrame {
  readonly half: number;
  private readonly ro: number;
  constructor(
    readonly x: number,
    readonly z: number,
    r: number,
    w: number,
  ) {
    this.half = w / 2;
    this.ro = r + w / 2;
  }

  world(s: number, lat: number): [number, number, number] {
    const t = -s / this.ro;
    const rho = this.ro * Math.exp((lat - this.half) / this.ro);
    return [this.x + Math.cos(t) * rho, 0, this.z + Math.sin(t) * rho];
  }

  local(x: number, z: number, s: number): SV {
    const rho = Math.max(1e-3, Math.hypot(x - this.x, z - this.z));
    let a = -Math.atan2(z - this.z, x - this.x) * this.ro;
    const turn = 2 * Math.PI * this.ro;
    a += Math.round((s - a) / turn) * turn;
    return [a, this.half + this.ro * Math.log(rho / this.ro)];
  }
}

export interface MouthShape {
  /** The road it opens off: the ridden road (RoadFrame) or a roundabout's ring. */
  frame: MouthFrame;
  /** Side of that road it joins (-1 left, 1 right; always 1 on a ring). */
  side: number;
  /** Where the kerb returns leave the ridden road's edge, metres along it (sA < sB). */
  sA: number;
  sB: number;
  /** Cross-sections of the side road, counted from its end at the mouth, the mouth covers: its strip starts at this one. */
  cut: number;
  /** Which edge of the side road (its own left -1, right 1) the return at sA runs into. */
  edgeA: number;
  /** The kerb returns in the frame (s, v), from the ridden road's edge to the side road's edge. */
  arcA: SV[];
  arcB: SV[];
  /** Where each return meets the side road's edge: cross-section index from the mouth plus the fraction to the next. */
  tA: number;
  tB: number;
  /** Corner radii, metres. */
  rA: number;
  rB: number;
  /** Grid size (cells along the ridden road, cells up); the first cross-section of the strip takes `nU` cells across. */
  nU: number;
  nV: number;
  /** The grid as planned (from the plan's cross-sections). */
  grid: MouthGrid | null;
}

/** The point of an edge: section `m`'s left (-1) or right (1) edge, world x, z. */
export function edgePoint(q: Section, edge: number): [number, number] {
  const o = edge < 0 ? -q.left : q.right;
  return [q.x + q.nx * o, q.z + q.nz * o];
}

/**
 * The kerb return between the ridden road's edge (v = H) and one edge of the side road (`E`, in
 * the frame from the mouth outward), on the grass side `dir` (-1 toward lower s, 1 higher): a
 * circle of radius `r0`, smaller where it would reach farther than RETURN_REACH, never under `rMin`.
 */
function kerbReturn(E0: SV[], dir: number, r0: number, rMin: number, H: number): { arc: SV[]; t: number; r: number } | null {
  // An edge that starts outside the ridden road's (the far edge of a road coming in at an
  // angle) is carried straight back in under it, so the return can meet it there.
  let E = E0;
  let shift = 0;
  const [s0, v0] = E0[0];
  const [s1, v1] = E0[1];
  if (v0 > H - 1 && v1 - v0 > 0.05) {
    const f = (v0 - (H - 2)) / (v1 - v0);
    E = [[s0 - (s1 - s0) * f, H - 2], ...E0];
    shift = 1;
  }
  /** Where the edge first rises through v = vt (its first segment carried back if it starts above). */
  const sAt = (vt: number): number | null => {
    for (let k = 0; k + 1 < E.length; k++) {
      const [s0, v0] = E[k];
      const [s1, v1] = E[k + 1];
      if (v0 <= vt && v1 > vt) return s0 + ((s1 - s0) * (vt - v0)) / (v1 - v0);
      if (k === 0 && v0 > vt && v1 - v0 > 0.05) return s0 + ((s1 - s0) * (vt - v0)) / (v1 - v0);
    }
    return null;
  };
  /** Distance from (cs, cv) to the edge, + on the grass side; and where it is nearest. */
  const near = (cs: number, cv: number): { d: number; t: number; q: SV } => {
    let best = Infinity;
    let sign = 1;
    let bt = 0;
    let bq: SV = E[0];
    for (let k = 0; k + 1 < E.length; k++) {
      const ds = E[k + 1][0] - E[k][0];
      const dv = E[k + 1][1] - E[k][1];
      const l2 = ds * ds + dv * dv;
      if (l2 < 1e-8) continue;
      const t = Math.max(0, Math.min(1, ((cs - E[k][0]) * ds + (cv - E[k][1]) * dv) / l2));
      const qs = E[k][0] + ds * t;
      const qv = E[k][1] + dv * t;
      const d = Math.hypot(cs - qs, cv - qv);
      if (d < best) {
        best = d;
        const l = Math.sqrt(l2);
        // The grass side's normal: left of the edge's way out on the A side, right on the B side.
        const gs = dir < 0 ? -dv / l : dv / l;
        const gv = dir < 0 ? ds / l : -ds / l;
        sign = (cs - qs) * gs + (cv - qv) * gv >= 0 ? 1 : -1;
        bt = k + t;
        bq = [qs, qv];
      }
    }
    return { d: best * sign, t: bt, q: bq };
  };
  for (let r = r0; r >= rMin - 1e-9; r = r > rMin ? Math.max(rMin, r * 0.8) : -1) {
    const sx = sAt(H + r);
    if (sx === null) continue;
    const far = sx + dir * RETURN_REACH;
    if (near(far, H + r).d < r) continue;
    let lo = sx;
    let hi = far;
    for (let it = 0; it < 48; it++) {
      const mid = (lo + hi) / 2;
      if (near(mid, H + r).d < r) lo = mid;
      else hi = mid;
    }
    const sc = (lo + hi) / 2;
    const cv = H + r;
    const tp = near(sc, cv);
    if (tp.t - shift > RETURN_ROWS) continue;
    if (tp.q[1] < H + 0.05 || tp.t < 0.02 || tp.t - shift < -0.98) continue;
    const a0 = -Math.PI / 2;
    let delta = Math.atan2(tp.q[1] - cv, tp.q[0] - sc) - a0;
    if (dir < 0) while (delta <= 0) delta += Math.PI * 2;
    else while (delta >= 0) delta -= Math.PI * 2;
    if (Math.abs(delta) > Math.PI - 0.01) continue;
    const steps = Math.max(2, Math.ceil((Math.abs(delta) * r) / 0.5));
    const arc: SV[] = [];
    for (let k = 0; k <= steps; k++) {
      const a = a0 + (delta * k) / steps;
      arc.push(k === steps ? tp.q : [sc + Math.cos(a) * r, cv + Math.sin(a) * r]);
    }
    arc[0] = [sc, H];
    return { arc, t: tp.t - shift, r };
  }
  return null;
}

/**
 * Plans the mouth of a side road from its cross-sections, `sec[0]` at its end on the ridden road
 * and on outward, `guess` the (s, lat) of `sec[0]`'s centre to start the frame's search from.
 * `r0` is the kerb radius it would like, `rMin` the least it takes. Null where no mouth fits
 * (the road runs along the ridden one, is too short, or the grid would fold): the caller draws
 * the plain flared end.
 */
export function planMouth(frame: MouthFrame, sec: Section[], guess: SV, r0: number, rMin: number): MouthShape | null {
  const H = frame.half;
  const M = sec.length - 1;
  if (M < 4) return null;
  let take = Math.min(M, MOST_ROWS + 3);
  const C: SV[] = [];
  const L: SV[] = [];
  const R: SV[] = [];
  let g = guess;
  for (let m = 0; m <= take; m++) {
    const q = sec[m];
    const c = frame.local(q.x, q.z, g[0], g[1]);
    const [lx, lz] = edgePoint(q, -1);
    const [rx, rz] = edgePoint(q, 1);
    const l = frame.local(lx, lz, c[0], c[1]);
    const r = frame.local(rx, rz, c[0], c[1]);
    // Every frame point must be where it claims (the frame folds far inside a tight bend):
    // the mouth needs only the sections near the ridden road, so stop at the first that is not.
    const ok = [[c, q.x, q.z], [l, lx, lz], [r, rx, rz]].every(([p, x, z]) => {
      const w = frame.world((p as SV)[0], (p as SV)[1]);
      return Math.hypot(w[0] - (x as number), w[2] - (z as number)) < 0.05;
    });
    if (!ok) {
      if (m < 3) return null;
      take = m - 1;
      break;
    }
    g = c;
    C.push(c);
    L.push(l);
    R.push(r);
    if (Math.abs(c[1]) > H + 30) {
      take = m;
      break;
    }
  }
  const far = C[Math.min(2, take)];
  const side = far[1] >= 0 ? 1 : -1;
  const toV = (p: SV): SV => [p[0], p[1] * side];
  const Cv = C.map(toV);
  const Lv = L.map(toV);
  const Rv = R.map(toV);
  // The road must leave the ridden one: its centre out past the edge within a few sections.
  let m1 = -1;
  for (let m = 0; m <= Math.min(take, 6); m++) {
    if (Cv[m][1] > H + 0.5) {
      m1 = m;
      break;
    }
  }
  if (m1 < 0) return null;
  const edgeA = Lv[m1][0] < Rv[m1][0] ? -1 : 1;
  const EA = edgeA < 0 ? Lv : Rv;
  const EB = edgeA < 0 ? Rv : Lv;
  const fa = kerbReturn(EA, -1, r0, rMin, H);
  const fb = kerbReturn(EB, 1, r0, rMin, H);
  if (!fa || !fb) return null;
  let cut = Math.max(2, Math.ceil(Math.max(fa.t, fb.t) + 0.01) + 1);
  while (cut <= take && Cv[cut][1] < H + 1) cut++;
  if (cut > Math.min(MOST_ROWS, M - 1, take)) return null;
  const sA = fa.arc[0][0];
  const sB = fb.arc[0][0];
  if (sB - sA < 1) return null;
  const shape: MouthShape = { frame, side, sA, sB, cut, edgeA, arcA: fa.arc, arcB: fb.arc, tA: fa.t, tB: fb.t, rA: fa.r, rB: fb.r, nU: 0, nV: 0, grid: null };
  const q = sec[cut];
  shape.nU = Math.max(Math.ceil((q.left + q.right) / 1), Math.ceil((sB - sA) / ALONG));
  shape.grid = mouthGrid(shape, sec);
  return shape.grid ? shape : null;
}

/** Arc length of a polyline. */
function lengthOf(p: SV[]): number {
  let l = 0;
  for (let k = 1; k < p.length; k++) l += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]);
  return l;
}

/** `n` + 1 points evenly along a polyline. */
function resample(p: SV[], n: number): SV[] {
  const total = lengthOf(p);
  const out: SV[] = [p[0]];
  let k = 0;
  let acc = 0;
  for (let i = 1; i < n; i++) {
    const want = (total * i) / n;
    while (k + 2 < p.length && acc + Math.hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]) < want) {
      acc += Math.hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]);
      k++;
    }
    const seg = Math.hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]) || 1;
    const t = Math.min(1, (want - acc) / seg);
    out.push([p[k][0] + (p[k + 1][0] - p[k][0]) * t, p[k][1] + (p[k + 1][1] - p[k][1]) * t]);
  }
  out.push(p[p.length - 1]);
  return out;
}

export interface MouthGrid {
  /** (nU + 1) × (nV + 1) points in the frame (s, v), index i * (nV + 1) + k: i across from the A return, k up from the ridden road. */
  sv: SV[];
  nU: number;
  nV: number;
}

/**
 * The mouth's grid in the frame: bottom along the ridden road's edge (MOUTH_TUCK in under its
 * asphalt), sides up each return and on along the side road's edges to `shape.cut`, top across
 * that cross-section in `shape.nU` equal steps (as the strip's first piece is cut). Transfinite
 * (Coons) interpolation between them, smoothed where it would fold; null if it still folds.
 */
export function mouthGrid(shape: MouthShape, sec: Section[]): MouthGrid | null {
  const { frame, side, sA, sB, cut, edgeA, nU } = shape;
  const H = frame.half;
  const top = sec[cut];
  const toV = (x: number, z: number, near: SV): SV => {
    const p = frame.local(x, z, near[0], near[1] * side);
    return [p[0], p[1] * side];
  };
  /** One side: tuck point, the return, then the side road's edge on to the cut. */
  const column = (arc: SV[], t: number, edge: number): SV[] => {
    const out: SV[] = [[arc[0][0], H - MOUTH_TUCK], ...arc];
    let last = arc[arc.length - 1];
    for (let m = Math.floor(t) + 1; m <= cut; m++) {
      if (m <= t + 0.05) continue;
      const [x, z] = edgePoint(sec[m], edge);
      last = toV(x, z, last);
      out.push(last);
    }
    return out;
  };
  const DA = column(shape.arcA, shape.tA, edgeA);
  const DB = column(shape.arcB, shape.tB, -edgeA);
  const nV = Math.max(3, Math.ceil(Math.max(lengthOf(DA), lengthOf(DB)) / UP));
  shape.nV = nV;
  // Tuck point, then the ridden road's edge itself, then even steps up.
  const sideCol = (D: SV[]): SV[] => [D[0], ...resample(D.slice(1), nV - 1)];
  const A = sideCol(DA);
  const B = sideCol(DB);
  const bottom: SV[] = [];
  for (let i = 0; i <= nU; i++) bottom.push([sA + ((sB - sA) * i) / nU, H - MOUTH_TUCK]);
  // Across the cut: from the A edge to the B edge in equal steps of the side road's own offset.
  const lA = edgeA < 0 ? -top.left : top.right;
  const lB = edgeA < 0 ? top.right : -top.left;
  const topRow: SV[] = [];
  let near = A[nV];
  for (let i = 0; i <= nU; i++) {
    const l = lA + ((lB - lA) * i) / nU;
    near = i === 0 ? A[nV] : i === nU ? B[nV] : toV(top.x + top.nx * l, top.z + top.nz * l, near);
    topRow.push(near);
  }
  const W = nV + 1;
  const sv: SV[] = new Array((nU + 1) * W);
  for (let i = 0; i <= nU; i++) {
    const u = i / nU;
    for (let k = 0; k <= nV; k++) {
      const t = k / nV;
      const at = (c: number) =>
        (1 - t) * bottom[i][c] + t * topRow[i][c] + (1 - u) * A[k][c] + u * B[k][c] -
        ((1 - u) * (1 - t) * bottom[0][c] + u * (1 - t) * bottom[nU][c] + (1 - u) * t * topRow[0][c] + u * t * topRow[nU][c]);
      sv[i * W + k] = i === 0 ? A[k] : i === nU ? B[k] : k === 0 ? bottom[i] : k === nV ? topRow[i] : [at(0), at(1)];
    }
  }
  const area = (a: SV, b: SV, c: SV) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const folded = () => {
    for (let i = 0; i < nU; i++) {
      for (let k = 0; k < nV; k++) {
        const p00 = sv[i * W + k];
        const p10 = sv[(i + 1) * W + k];
        const p01 = sv[i * W + k + 1];
        const p11 = sv[(i + 1) * W + k + 1];
        if (area(p00, p10, p01) < 1e-4 || area(p10, p11, p01) < 1e-4) return true;
      }
    }
    return false;
  };
  // A return far longer than the other can fold the interpolation: even it out (Laplace).
  for (let pass = 0; pass < 4 && folded(); pass++) {
    for (let it = 0; it < 40; it++) {
      for (let i = 1; i < nU; i++) {
        for (let k = 1; k < nV; k++) {
          const a = sv[(i - 1) * W + k];
          const b = sv[(i + 1) * W + k];
          const c = sv[i * W + k - 1];
          const d = sv[i * W + k + 1];
          sv[i * W + k] = [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4];
        }
      }
    }
  }
  if (folded()) return null;
  return { sv, nU, nV };
}
