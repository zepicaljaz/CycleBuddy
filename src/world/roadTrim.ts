import { FULL_HALF_WIDTH, ROUTE_DS, WORK_BRIDGE, WORK_GALLERY, WORK_TUNNEL, type Route } from '../routes/route';

/**
 * A real road narrower than 7.6 m (`Route.trim`), and the world beside it.
 *
 * The world is laid out for the full 7.6 m road (`Route.wide`): ground, banks, walls, rock, houses,
 * rails, trees, tunnels, by every rule in this folder. Then all of it is moved in to the narrower
 * asphalt by ONE continuous map of the plane, used for every vertex of the ground and of everything
 * on it. Two things that touch on the wide layout touch after it, so nothing can open between a wall
 * and its bank, a rail and its verge or two ground tiles; and because the map only ever stretches
 * past the verge, no bank gets steeper than it was.
 *
 * Seen across the road, from its centre line out to one side:
 * - the asphalt (0 to `edge`) is pressed to its new half width (`half`);
 * - the verge moves in whole; where a wall or a rock face stands `gap` metres off the asphalt, the
 *   strip in front of it is closed up by `close` too, so the stone stands at the narrower road;
 * - past that the move fades out, to nothing at `room`: 32 m, or, between the legs of a hairpin, the
 *   line half way to the other leg. Both legs' moves are nothing there, so they meet without a step.
 *
 * No three.js here: the terrain workers use it too. trimScene.ts moves drawn objects.
 * Rules: docs/REAL_ROADS.md → "Road widths".
 */

const H = FULL_HALF_WIDTH;
/** The move is gone this far from the centre line. */
const FAR = 32;
/** The verge moves whole for this far past the asphalt, where there is room. */
const WHOLE = 8;
/** Walls and rock stand this far off the narrower asphalt, where the strip before them was wider. */
export const FACE_OFF = 0.6;
/** Nothing further off the asphalt than this is taken for a face at the road's edge. */
const FACE_FAR = 3.5;
/** Where two levels of road cross, each still moves the ground in up to here. */
const LEVELS = 9;
/** The slope between two legs starts this far from the lower asphalt. */
const BANK_FOOT = 0.9;
const GRID = 36;
/** Query cells: each keeps the few road samples that can be nearest to a point in it. */
const CELL = 4;

/** Ground this far from a narrower stretch is passed over at once, by cells this wide. */
const NEAR_CELL = 16;

const key = (a: number, b: number) => (a + 32768) * 65536 + b + 32768;
const smooth = (t: number) => {
  const u = t < 0 ? 0 : t > 1 ? 1 : t;
  return u * u * (3 - 2 * u);
};

/** What the map is made of, per road sample; [left, right] of the way the lap runs. Plain arrays, so it goes to the workers. */
export interface TrimData {
  x: Float32Array;
  z: Float32Array;
  /** 1: road that is drawn by an earlier sample, or deep in a tunnel: nothing lies beside it. */
  skip: Uint8Array;
  edge: [Float32Array, Float32Array];
  half: [Float32Array, Float32Array];
  room: [Float32Array, Float32Array];
  gap: [Float32Array, Float32Array];
  close: [Float32Array, Float32Array];
  y: Float32Array;
  /** Between two legs that nearly touched, with no wall or rock: the other leg's height, and how far the ground is an even slope between them (0..1). */
  rise: [Float32Array, Float32Array];
  bank: [Float32Array, Float32Array];
}

/** A wall or rock face at the road's edge: road sample, side, metres from the 7.6 m asphalt's edge to its foot. */
export interface RoadFace {
  i: number;
  side: number;
  gap: number;
}

export class RoadTrim {
  private readonly grid = new Map<number, number[]>();
  private readonly near = new Map<number, Int32Array>();
  /** The cells within FAR of a stretch that is narrower at all. */
  private readonly touched = new Set<number>();
  // The last foot found: distance, unit vector out from it, side, and the profile there.
  private fx = 0;
  private fz = 0;
  private fd = 0;
  private edge = 0;
  private half = 0;
  private room = 0;
  private gap = 0;
  private close = 0;
  private y = 0;
  private rise = 0;
  private bank = 0;

  constructor(readonly data: TrimData) {
    const { x, z, skip, edge, half } = data;
    const reach = Math.ceil((FAR + 8) / NEAR_CELL);
    let last = -1e9;
    for (let i = 0; i < x.length; i++) {
      if (skip[i]) continue;
      if (i - last >= 4 && (edge[0][i] > half[0][i] + 1e-4 || edge[1][i] > half[1][i] + 1e-4)) {
        last = i;
        const cx = Math.floor(x[i] / NEAR_CELL), cz = Math.floor(z[i] / NEAR_CELL);
        for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) this.touched.add(key(cx + a, cz + b));
      }
      const k = key(Math.floor(x[i] / GRID), Math.floor(z[i] / GRID));
      const l = this.grid.get(k);
      if (l) l.push(i);
      else this.grid.set(k, [i]);
    }
  }

  /** The samples that can be nearest to some point of a 4 m cell, none when the road is past FAR. */
  private candidates(x: number, z: number): Int32Array {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    const k = key(cx, cz);
    let list = this.near.get(k);
    if (list) return list;
    const mx = (cx + 0.5) * CELL, mz = (cz + 0.5) * CELL;
    const gx = Math.floor(mx / GRID), gz = Math.floor(mz / GRID);
    const all: number[] = [], dist: number[] = [];
    let best = Infinity;
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        for (const i of this.grid.get(key(gx + a, gz + b)) ?? []) {
          const d = Math.hypot(this.data.x[i] - mx, this.data.z[i] - mz);
          all.push(i);
          dist.push(d);
          if (d < best) best = d;
        }
      }
    }
    // A cell's corner is 2.83 m from its middle.
    const reach = best > FAR + 4 ? -1 : best + CELL * 1.4143;
    list = Int32Array.from(all.filter((_, q) => dist[q] <= reach));
    this.near.set(k, list);
    return list;
  }

  /** The nearest sample to (x, z), or -1 past FAR. */
  nearest(x: number, z: number): number {
    const list = this.candidates(x, z);
    let best = -1, b2 = Infinity;
    for (let q = 0; q < list.length; q++) {
      const i = list[q];
      const dx = this.data.x[i] - x, dz = this.data.z[i] - z, d2 = dx * dx + dz * dz;
      if (d2 < b2) {
        b2 = d2;
        best = i;
      }
    }
    return best;
  }

  /**
   * How far out from sample `i` along the unit vector (nx, nz) the first other stretch of road comes
   * as near as this one; Infinity past FAR. Skipping straight there is what keeps planTrim quick.
   */
  halfWay(i: number, nx: number, nz: number): number {
    const { x, z } = this.data;
    const gx = Math.floor(x[i] / GRID), gz = Math.floor(z[i] / GRID);
    let first = Infinity;
    for (let a = -2; a <= 2; a++) {
      for (let b = -2; b <= 2; b++) {
        const l = this.grid.get(key(gx + a, gz + b));
        if (!l) continue;
        for (let q = 0; q < l.length; q++) {
          const j = l[q];
          if (j - i < 3 && i - j < 3) continue;
          const vx = x[j] - x[i], vz = z[j] - z[i], out = vx * nx + vz * nz;
          if (out <= 0) continue;
          const e = (vx * vx + vz * vz) / (2 * out);
          if (e < first) first = e;
        }
      }
    }
    return first < FAR ? first : Infinity;
  }

  /** Finds the foot of (x, z) on the centre line and the profile across the road there. False: too far off to move. */
  private foot(x: number, z: number): boolean {
    if (!this.touched.has(key(Math.floor(x / NEAR_CELL), Math.floor(z / NEAR_CELL)))) return false;
    const i = this.nearest(x, z);
    if (i < 0) return false;
    const D = this.data, n = D.x.length;
    let px = D.x[i], pz = D.z[i], d = Math.hypot(x - px, z - pz), j = i, t = 0;
    let sx = 0, sz = 0;
    for (let o = -1; o <= 1; o += 2) {
      const k = (i + o + n) % n;
      const vx = D.x[k] - D.x[i], vz = D.z[k] - D.z[i], l2 = vx * vx + vz * vz;
      if (l2 < 1e-6 || l2 > 36) continue;
      sx += (vx * o) / Math.sqrt(l2);
      sz += (vz * o) / Math.sqrt(l2);
      if (D.skip[k]) continue;
      const u = Math.max(0, Math.min(1, ((x - D.x[i]) * vx + (z - D.z[i]) * vz) / l2));
      const qx = D.x[i] + vx * u, qz = D.z[i] + vz * u, e = Math.hypot(x - qx, z - qz);
      if (e < d - 1e-9) {
        d = e;
        px = qx;
        pz = qz;
        j = k;
        t = u;
      }
    }
    if (d < 1e-4 || d >= FAR) return false;
    this.fx = px;
    this.fz = pz;
    this.fd = d;
    // Right of the way the lap runs.
    const side = (x - px) * -sz + (z - pz) * sx >= 0 ? 1 : 0;
    const mix = (a: Float32Array) => a[i] + (a[j] - a[i]) * t;
    this.edge = mix(D.edge[side]);
    this.half = mix(D.half[side]);
    if (this.edge - this.half < 1e-4) return false;
    this.room = mix(D.room[side]);
    this.gap = mix(D.gap[side]);
    this.close = mix(D.close[side]);
    this.bank = mix(D.bank[side]);
    if (this.bank > 0) {
      this.y = mix(D.y);
      this.rise = mix(D.rise[side]);
    }
    return true;
  }

  /** Where a point `e` metres from the centre line on the wide layout ends up. */
  private inward(e: number): number {
    const { edge, half, room } = this;
    if (e <= edge) return (e * half) / edge;
    if (e >= room) return e;
    const out = e - edge, space = room - edge;
    let move = edge - half;
    let whole = Math.min(WHOLE, space * 0.45);
    if (this.close > 0) {
      const strip = Math.max(this.gap - 0.25, this.close + 0.1);
      move += this.close * Math.min(1, out / strip);
      whole = Math.min(Math.max(whole, this.gap + 0.6), space * 0.8);
    }
    return e - move * (1 - smooth((out - whole) / (space - whole)));
  }

  /** From the wide layout to the road as it is. False when the point stays where it is. */
  move(x: number, z: number, out: { x: number; z: number }): boolean {
    out.x = x;
    out.z = z;
    if (!this.foot(x, z)) return false;
    const e = this.inward(this.fd) / this.fd;
    out.x = this.fx + (x - this.fx) * e;
    out.z = this.fz + (z - this.fz) * e;
    return true;
  }

  /**
   * Height of the ground at the point last moved, `y` on the wide layout. Between two legs that nearly
   * touched the ground went up in one step, a grid square wide; drawn out over the wider gap its
   * corners stood there as teeth. There it is one even slope from the lower road to the upper.
   */
  level(y: number): number {
    if (this.bank < 1e-3) return y;
    const e = this.inward(this.fd) - this.half;
    if (e <= 0) return y;
    const across = 2 * (this.room - this.half), up = this.rise > this.y;
    // From the lower road's edge: its verge first, then the slope, then the upper one's verge.
    const u = Math.max(0, Math.min(1, ((up ? e : across - e) - BANK_FOOT) / Math.max(0.6, across - BANK_FOOT - 0.5)));
    const low = Math.min(this.y, this.rise), high = Math.max(this.y, this.rise);
    return y + (low - 0.3 + (high - low) * ((u + smooth(u)) / 2) - y) * this.bank;
  }

  /** The other way: which point of the wide layout lies at (x, z) now. */
  back(x: number, z: number, out: { x: number; z: number }): boolean {
    out.x = x;
    out.z = z;
    if (!this.foot(x, z)) return false;
    let lo = this.fd, hi = Math.min(Math.max(this.room, lo), lo + H + FACE_FAR);
    if (this.inward(hi) <= lo) return false;
    for (let k = 0; k < 18; k++) {
      const mid = (lo + hi) / 2;
      if (this.inward(mid) < this.fd) lo = mid;
      else hi = mid;
    }
    const e = (lo + hi) / 2 / this.fd;
    out.x = this.fx + (x - this.fx) * e;
    out.z = this.fz + (z - this.fz) * e;
    return true;
  }

  /**
   * The map as one stretch of road alone makes it: for a tunnel, gallery or bridge, which belongs
   * to its own road whatever other road passes over or under it.
   */
  only(from: number, to: number): RoadTrim {
    const n = this.data.x.length;
    const skip = new Uint8Array(n).fill(1);
    for (let i = Math.max(0, from); i <= Math.min(n - 1, to); i++) skip[i] = 0;
    return new RoadTrim({ ...this.data, skip });
  }
}

const spot = { x: 0, z: 0 };

/** Averages over `r` samples either side, and never more than `cap`. */
function eased(a: Float32Array, r: number): Float32Array {
  const n = a.length;
  const low = a.map((_, i) => {
    let m = Infinity;
    for (let k = -2; k <= 2; k++) m = Math.min(m, a[Math.max(0, Math.min(n - 1, i + k))]);
    return m;
  });
  return low.map((_, i) => {
    let s = 0;
    for (let k = -r; k <= r; k++) s += low[Math.max(0, Math.min(n - 1, i + k))];
    return Math.min(s / (2 * r + 1), a[i]);
  });
}

/**
 * Works the map out for a road. `reach` is how far the 7.6 m asphalt goes on each side (road.ts
 * asphaltReach: less on the inside of a tight bend), `faces` the walls and rock at its edge.
 */
export function planTrim(route: Route, reach: { left: Float32Array; right: Float32Array }, faces: readonly RoadFace[]): RoadTrim {
  const n = route.count;
  const trim = route.trim!;
  const back = route.retraceOf;
  const work = route.work;
  const skip = new Uint8Array(n);
  for (let i = 0; i < n; i++) if ((back && back[i] >= 0) || (work && work[i] === WORK_TUNNEL && route.workDepth![i] > 12)) skip[i] = 1;
  const pair = (f: (side: 0 | 1) => Float32Array): [Float32Array, Float32Array] => [f(0), f(1)];
  const edge = pair((side) => (side ? reach.right : reach.left).slice());
  const half = pair((side) => edge[side].map((e, i) => Math.min(H - trim[i], e)));
  const flat = () => new Float32Array(n);
  const grid = new RoadTrim({ x: route.x, z: route.z, skip, edge, half, room: pair(flat), gap: pair(flat), close: pair(flat), y: route.y, rise: pair(flat), bank: pair(flat) });

  // Half way to the next road, seen square out from each sample.
  const over = (i: number) => !!work && (work[i] === WORK_BRIDGE || work[i] === WORK_TUNNEL || work[i] === WORK_GALLERY);
  /** Which sample of the next road that is. */
  const other = [new Int32Array(n).fill(-1), new Int32Array(n).fill(-1)];
  const room = pair((side) => {
    const out = new Float32Array(n).fill(FAR);
    const sign = side ? 1 : -1;
    for (let i = 0; i < n; i++) {
      if (skip[i] || trim[i] < 1e-3) continue;
      const nx = -route.tz[i] * sign, nz = route.tx[i] * sign;
      const free = (e: number) => {
        const j = grid.nearest(route.x[i] + nx * e, route.z[i] + nz * e);
        if (j < 0 || Math.abs(j - i) < 3) return true;
        // Another level of road, over or under a bridge or a tunnel, is no leg beside this one until some way out.
        if (e < LEVELS && (over(i) || over(j)) && Math.abs(route.y[i] - route.y[j]) > 4) return true;
        return Math.hypot(route.x[j] - route.x[i] - nx * e, route.z[j] - route.z[i] - nz * e) > e - 0.12;
      };
      // Nearer than this no other road can be the nearest one.
      const from = grid.halfWay(i, nx, nz);
      if (from >= FAR) continue;
      let e = Math.max(2, Math.floor(from - 0.01));
      while (e < FAR && free(e)) e++;
      if (e >= FAR) continue;
      let lo = e - 1, hi = e;
      for (let k = 0; k < 5; k++) {
        const mid = (lo + hi) / 2;
        if (free(mid)) lo = mid;
        else hi = mid;
      }
      out[i] = lo;
      other[side][i] = grid.nearest(route.x[i] + nx * hi, route.z[i] + nz * hi);
    }
    return eased(out, 3);
  });
  // Two legs whose 7.6 m asphalts met: the narrower ones do not. Each keeps its own half of the gap.
  for (const side of [0, 1] as const) {
    for (let i = 0; i < n; i++) {
      const most = Math.max(0.6, room[side][i] - 0.3);
      if (edge[side][i] <= most) continue;
      const kept = half[side][i];
      edge[side][i] = most;
      half[side][i] = Math.min(most, kept + 0.15);
    }
  }

  // The strip in front of a wall or a rock face closes up.
  const raw = pair(flat);
  const gap = pair(() => new Float32Array(n).fill(FACE_FAR));
  for (const f of faces) {
    const i = ((Math.round(f.i) % n) + n) % n;
    if (f.gap > FACE_FAR || (work && nearStructure(route, i))) continue;
    const s = f.side > 0 ? 1 : 0;
    if (f.gap < gap[s][i]) gap[s][i] = f.gap;
  }
  for (const s of [0, 1] as const) {
    // A face is planned every other sample or so: fill between two of them.
    for (let i = 0; i < n; i++) {
      if (gap[s][i] < FACE_FAR || i < 2 || i > n - 3) continue;
      const a = Math.min(gap[s][i - 1], gap[s][i - 2]), b = Math.min(gap[s][i + 1], gap[s][i + 2]);
      if (a < FACE_FAR && b < FACE_FAR) raw[s][i] = Math.max(a, b);
    }
    for (let i = 0; i < n; i++) if (raw[s][i]) gap[s][i] = raw[s][i];
    for (let i = 0; i < n; i++) raw[s][i] = gap[s][i] < FACE_FAR ? Math.max(0, gap[s][i] - FACE_OFF) * Math.min(1, trim[i] / 0.7) : 0;
  }
  const close = pair((s) => eased(raw[s], 5));

  // The ground between two legs that nearly touched, where no wall or rock holds the upper one.
  const held = pair(flat);
  for (const f of faces) {
    const i = ((Math.round(f.i) % n) + n) % n;
    for (let k = -4; k <= 4; k++) held[f.side > 0 ? 1 : 0][(i + k + n) % n] = 1;
  }
  const rise = pair(() => Float32Array.from(route.y));
  const bank = pair((s) => {
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const j = other[s][i];
      if (j < 0 || held[s][i] || (work && (nearStructure(route, i) || nearStructure(route, j)))) continue;
      const toward = (route.x[i] - route.x[j]) * -route.tz[j] + (route.z[i] - route.z[j]) * route.tx[j] > 0 ? 1 : 0;
      if (held[toward][j]) continue;
      rise[s][i] = route.y[j];
      const step = Math.abs(route.y[j] - route.y[i]);
      out[i] = smooth((step - 0.4) / 0.6) * (1 - smooth((2 * (room[s][i] - H) - 4) / 4)) * Math.min(1, trim[i] / 0.7);
    }
    return eased(out, 4);
  });
  return new RoadTrim({ x: route.x, z: route.z, skip, edge, half, room, gap, close, y: route.y, rise, bank });
}

/** Within 30 m of a tunnel, gallery or bridge, whose own walls stand where they are built. */
function nearStructure(route: Route, i: number): boolean {
  const k = 30 / ROUTE_DS;
  for (let d = -k; d <= k; d += 3) if (route.work![(i + d + route.count) % route.count]) return true;
  return false;
}

/** A finished ground tile and its trees, moved in; triangles that changed shape are lit by their new slope. */
export function trimChunk(trim: RoadTrim, res: { positions: Float32Array; normals: Float32Array; props: Float32Array }, at: { x0: number; z0: number }): void {
  const p = res.positions, q = res.normals;
  for (let t = 0; t + 8 < p.length; t += 9) {
    let any = false;
    for (let k = t; k < t + 9; k += 3) {
      if (!trim.move(p[k] + at.x0, p[k + 2] + at.z0, spot)) continue;
      p[k + 1] = trim.level(p[k + 1]);
      p[k] = spot.x - at.x0;
      p[k + 2] = spot.z - at.z0;
      any = true;
    }
    if (!any) continue;
    const ax = p[t + 3] - p[t], ay = p[t + 4] - p[t + 1], az = p[t + 5] - p[t + 2];
    const bx = p[t + 6] - p[t], by = p[t + 7] - p[t + 1], bz = p[t + 8] - p[t + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-6) continue;
    for (let k = t; k < t + 9; k += 3) {
      q[k] = nx / l;
      q[k + 1] = ny / l;
      q[k + 2] = nz / l;
    }
  }
  const props = res.props;
  for (let i = 0; i + 5 < props.length; i += 6) {
    if (!trim.move(props[i] + at.x0, props[i + 2] + at.z0, spot)) continue;
    props[i] = spot.x - at.x0;
    props[i + 1] = trim.level(props[i + 1]);
    props[i + 2] = spot.z - at.z0;
  }
}
