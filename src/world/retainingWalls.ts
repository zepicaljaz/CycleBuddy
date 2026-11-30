import { ROUTE_DS, type Route } from '../routes/route';
import { ROAD_HALF_WIDTH, type TerrainField } from './terrainField';

/**
 * Where the stone retaining walls stand: the steep banks of tight hairpins, on every route.
 *
 * The height field is left alone. It is sampled on a 1 m grid at best, so a vertical step in it
 * becomes a zigzag cliff (docs/REAL_ROADS.md, "Hairpins and the ground mesh"). A wall is its own
 * mesh, built out in front of the bank: the face stands where the slope reaches the tier's foot,
 * and a level bench runs back from the top until the slope swallows it. The staircase therefore
 * always covers the slope, whatever the grid does underneath, and follows the road, not the grid.
 *
 * This file only plans (no three.js); retainingWallMesh.ts draws the plan.
 */

const H = ROAD_HALF_WIDTH;

/** Road samples between two rays (a ray every 4 m of road). */
const STRIDE = 2;
/** Coarse look for a bank before a ray is followed metre by metre: most road has none. */
const PROBE = [8, 11.5, 15, 18.5, 21.5];
/** The turn that makes a bend a tight hairpin: this many radians within 2 x BEND_REACH samples. */
const BEND_TURN = 2.2;
const BEND_REACH = 15;
/** The walls run on this far (samples) along the legs from the bend. */
const BEND_PAD = 14;
/** Another leg this close, and this much higher or lower, makes a stacked road. */
const STACK_NEAR = 30;
const STACK_RISE = 2.2;
/** A leg this far out along a ray makes its bank one between two legs, as they fan apart after the bend. */
const TIER_NEAR = 44;
/** A stacked leg counts this far (samples) from a tight bend: the switchback, not the whole climb. */
const STACK_PAD = 45;
/** Rays start this far from the centre line, step by RAY_STEP and look for a bank out to TOE_MAX. */
const RAY_FROM = H + 1;
const RAY_STEP = 1;
const TOE_MAX = 19.9;
/** Past this distance a bank between two legs has to be steeper still (STEEP_FAR). */
const TOE_NEAR = 12.5;
/** A bank with no road above or below it counts only right beside this one. */
const TOE_OPEN = 9.5;
/** A bank is steeper than this (rise over run, over two ray steps). */
const STEEP = 0.45;
/** It ends where the slope stays under this. */
const GENTLE = 0.24;
/** Height of one tier. A bank too steep for a bench gets one tall wall instead. */
export const TIER = 3.7;
const TIER_STEEP = 5.6;
const MAX_TIERS = 2;
/** The second tier stands at least this far back, so a strip of grass shows between the two. */
const STEP_BACK = 1.6;
/** On an open hillside (nothing above to hold up) the walls stop after this many tiers. */
const OPEN_TIERS = 1;
/** A wall below the road edge: one tier. */
const FILL_TIERS = 1;
/** The wall stops this far below the crest, so a strip of the natural slope meets the road above. */
const CREST_GAP = 0.4;
const MIN_RISE = 2;
/**
 * How steep a bank must be (rise over run over its first 3 m of height) to need holding up.
 * Between stacked legs about 36 degrees (44 when it starts well off the road); on an open hillside
 * 42, and 3 m high. A ray a little under that
 * (LOOSE) does not break a wall whose other rays pass.
 */
const STEEP_STACKED = 0.72;
const STEEP_FAR = 0.9;
/** ...and at least this high. */
const RISE_FAR = 4;
const STEEP_OPEN = 0.9;
const RISE_OPEN = 3;
const LOOSE = 0.75;
/** Share of a bank's rays that must pass. */
const STEEP_SHARE = 0.6;
const MIN_WALL = 0.75;
/** A run needs this many rays and this much height somewhere, or it is not worth building. */
const MIN_NODES = 4;
/** A bank of fewer rays than this (20 m of road) is no hairpin wall: a stub in the grass. */
const MIN_RAYS = 6;
/** The same for a bank that starts well off the road, where only a long wall looks meant. */
const MIN_RAYS_FAR = 9;
const MIN_PEAK = 1.3;
/** The face keeps this far off every centre line (the guardrail stands at H + 0.78). */
const FACE_CLEAR = H + 1.05;
/** The bench (which is below the road it runs up to) may reach this close to a centre line. */
const BENCH_CLEAR = H + 0.35;
/** The most bank left above the top tier that a grass ramp may cover. */
const RAMP = 3.2;
/** How far the bench's back edge goes on into the slope. */
const EMBED = 0.8;
/** Both ends of a run step down by whole courses, this much per metre. */
const TAPER = 0.42;
const COURSE = 0.42;

export interface WallNode {
  /** Foot line of the face. */
  x: number;
  z: number;
  /** Horizontal unit vector out of the face (toward the rider below). */
  nx: number;
  nz: number;
  /** Top of the stone, the ground at its foot, and how low the face has to reach to be in the ground. */
  top: number;
  low: number;
  base: number;
  /** Bench depth behind the face, into the slope. */
  depth: number;
  /**
   * Where the bench goes on up to the verge of the road above: distance behind the face and height.
   * NaN where it does not (an open hillside, a tier below another).
   */
  lip: number;
  lipY: number;
}

export interface WallRun {
  /** cut: holds the hillside above a road. fill: holds the road above a hillside. */
  kind: 'cut' | 'fill';
  /** 0 = the lowest tier. */
  tier: number;
  /** Route sample of the first ray, for stable random looks. */
  seed: number;
  /** Which hairpin it belongs to (counting along the road): its walls share one stone. */
  bend: number;
  nodes: WallNode[];
}

/** One ray's profile, from the road outward. */
interface Ray {
  i: number;
  /** Unit vector from the road outward. */
  ox: number;
  oz: number;
  hs: number[];
  toe: number;
  toeY: number;
  /** Height of the bank, and whether another carriageway is at the end of it. */
  rise: number;
  run: number;
  crest: number;
  crestY: number;
  stacked: boolean;
  /** Largest distance from the centre line before neighbouring rays cross (inside of a bend). */
  limit: number;
  kind: 'cut' | 'fill';
  /** Another carriageway lies above (cut) or below (fill), past the bank. */
  tiered: boolean;
  steep: number;
}

/** The bank is steep enough to need a wall. */
function needsWall(r: Ray): boolean {
  const high = !r.tiered ? RISE_OPEN : r.toe > TOE_NEAR ? RISE_FAR : 0;
  return r.rise >= high && r.steep >= steepFor(r.tiered, r.toe);
}

function steepFor(tiered: boolean, toe: number): number {
  if (!tiered) return STEEP_OPEN;
  return toe > TOE_NEAR ? STEEP_FAR : STEEP_STACKED;
}

const key = (ix: number, iz: number) => (ix + 32768) * 65536 + (iz + 32768);

/** Distance to the nearest road sample within 11 m, for the planner's many questions. Infinity past that. */
class RoadGrid {
  private readonly cells = new Map<number, number[]>();
  constructor(private readonly route: Route) {
    for (let i = 0; i < route.count; i++) {
      const k = key(Math.floor(route.x[i] / 11), Math.floor(route.z[i] / 11));
      const list = this.cells.get(k);
      if (list) list.push(i);
      else this.cells.set(k, [i]);
    }
  }
  /** Height of the road at the last answer of `distance`. */
  lastY = 0;

  distance(x: number, z: number): number {
    const cx = Math.floor(x / 11);
    const cz = Math.floor(z / 11);
    let best = Infinity;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const list = this.cells.get(key(cx + dx, cz + dz));
        if (!list) continue;
        for (const i of list) {
          const ex = this.route.x[i] - x;
          const ez = this.route.z[i] - z;
          const d2 = ex * ex + ez * ez;
          if (d2 < best) {
            best = d2;
            this.lastY = this.route.y[i];
          }
        }
      }
    }
    // Between two samples (2 m apart) the line is up to a few centimetres nearer than either.
    return best < Infinity ? Math.max(0, Math.sqrt(best) - 0.06) : Infinity;
  }
}

/** Signed turn of the road over `reach` samples each way, in radians. */
function turnAt(route: Route, i: number, reach: number): number {
  const n = route.count;
  let t = 0;
  for (let k = -reach; k < reach; k++) {
    const a = i + k;
    const b = a + 1;
    if (a < 0 || b >= n) continue;
    const cross = route.tx[a] * route.tz[b] - route.tz[a] * route.tx[b];
    const dot = route.tx[a] * route.tx[b] + route.tz[a] * route.tz[b];
    t += Math.atan2(cross, dot);
  }
  return t;
}

/** Every other sample in the middle of a tight bend. */
function bendSamples(route: Route): number[] {
  const out: number[] = [];
  for (let i = 0; i < route.count; i += 2) if (Math.abs(turnAt(route, i, BEND_REACH)) >= BEND_TURN) out.push(i);
  return out;
}

/** The middle sample of each tight bend, along the road. */
export function bendMiddles(route: Route): number[] {
  const out: number[] = [];
  let first = -1;
  let last = -1;
  const all = bendSamples(route);
  for (const i of [...all, Infinity]) {
    if (first >= 0 && i - last > 12) {
      out.push((first + last) >> 1);
      first = -1;
    }
    if (first < 0) first = i;
    last = i;
  }
  return out;
}

/**
 * 1 on every sample that belongs to a tight hairpin: the bend itself, the start of its legs, and
 * any road with another leg stacked just above or below it. The ride back down a real road runs on
 * the same line; only its first pass counts, so nothing is built twice.
 */
export function hairpinZone(route: Route): Uint8Array {
  const n = route.count;
  const zone = new Uint8Array(n);
  const bend = bendSamples(route);
  const near = new Uint8Array(n);
  const mark = (out: Uint8Array, pad: number) => {
    let done = 0;
    for (const i of bend) {
      for (let j = Math.max(done, i - pad); j <= Math.min(n - 1, i + pad); j++) out[j] = 1;
      done = Math.min(n, i + pad + 1);
    }
  };
  mark(zone, BEND_PAD);
  mark(near, STACK_PAD);
  const cell = 40;
  const hash = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const k = key(Math.floor(route.x[i] / cell), Math.floor(route.z[i] / cell));
    const list = hash.get(k);
    if (list) list.push(i);
    else hash.set(k, [i]);
  }
  for (let i = 0; i < n; i++) {
    if (!near[i]) continue;
    const cx = Math.floor(route.x[i] / cell);
    const cz = Math.floor(route.z[i] / cell);
    let stacked = zone[i] === 1;
    let twin = false;
    for (let dz = -1; dz <= 1 && !twin; dz++) {
      for (let dx = -1; dx <= 1 && !twin; dx++) {
        const list = hash.get(key(cx + dx, cz + dz));
        if (!list) continue;
        for (const j of list) {
          if (Math.abs(j - i) < 16) continue;
          const d2 = (route.x[j] - route.x[i]) ** 2 + (route.z[j] - route.z[i]) ** 2;
          const dy = Math.abs(route.y[j] - route.y[i]);
          if (j < i && d2 < 2.5 * 2.5 && dy < 1) {
            twin = true;
            break;
          }
          if (stacked || dy < STACK_RISE || d2 > STACK_NEAR * STACK_NEAR || dy > 26) continue;
          // The legs of a switchback run along each other. A road crossing the valley does not.
          if (Math.abs(route.tx[i] * route.tx[j] + route.tz[i] * route.tz[j]) > 0.6) stacked = true;
        }
      }
    }
    zone[i] = stacked && !twin ? 1 : 0;
  }
  return zone;
}

/** Height on a ray at distance u, between its samples. */
function rayHeight(r: Ray, u: number): number {
  const f = (u - RAY_FROM) / RAY_STEP;
  const k = Math.max(0, Math.min(r.hs.length - 1, Math.floor(f)));
  const a = r.hs[k];
  const b = r.hs[Math.min(r.hs.length - 1, k + 1)];
  return a + (b - a) * Math.max(0, Math.min(1, f - k));
}

/** First distance from `from` where the ray's ground reaches `y` (going up), or NaN. */
function reachUp(r: Ray, from: number, y: number): number {
  const last = RAY_FROM + (r.hs.length - 1) * RAY_STEP;
  let prevU = from;
  let prev = rayHeight(r, from);
  if (prev >= y) return from;
  for (let u = Math.floor((from - RAY_FROM) / RAY_STEP + 1) * RAY_STEP + RAY_FROM; u <= last + 1e-6; u += RAY_STEP) {
    const h = rayHeight(r, u);
    if (h >= y) return prevU + ((y - prev) / Math.max(1e-6, h - prev)) * (u - prevU);
    prevU = u;
    prev = h;
  }
  return NaN;
}

/** First distance from `from` where the ray's ground has fallen to `y`, or NaN. */
function reachDown(r: Ray, from: number, y: number): number {
  const last = RAY_FROM + (r.hs.length - 1) * RAY_STEP;
  for (let u = from; u <= last + 1e-6; u += RAY_STEP / 2) if (rayHeight(r, u) <= y) return u;
  return NaN;
}

/** Follows the ground out from the road and measures the first steep bank on it. */
function castRay(route: Route, field: TerrainField, roads: RoadGrid, i: number, side: 1 | -1): Ray | null {
  const ox = -route.tz[i] * side;
  const oz = route.tx[i] * side;
  const x0 = route.x[i];
  const z0 = route.z[i];
  const y0 = route.y[i];
  const probe = new Map<number, number>();
  const ground = (u: number): number => {
    let h = probe.get(u);
    if (h === undefined) probe.set(u, (h = field.heightAt(x0 + ox * u, z0 + oz * u)));
    return h;
  };
  let bank = false;
  let last = y0 - 0.3;
  let flat = RAY_FROM;
  for (const u of PROBE) {
    const h = ground(u);
    if (Math.abs(h - last) > 0.9) {
      bank = true;
      break;
    }
    last = h;
    flat = u;
  }
  if (!bank) return null;
  // Up to the probe before the bank the ground is level enough: no need to ask again.
  const level = (u: number): number => {
    if (u > flat - 2.5) return ground(u);
    return y0 - 0.3 + ((ground(flat) - (y0 - 0.3)) * (u - RAY_FROM)) / Math.max(1, flat - RAY_FROM);
  };
  let dir = 1;
  const hs: number[] = [];
  let toe = -1;
  let crest = -1;
  let stacked = false;
  let gentle = 0;
  for (let k = 0; ; k++) {
    const u = RAY_FROM + k * RAY_STEP;
    const x = x0 + ox * u;
    const z = z0 + oz * u;
    // (Only past the own verge: up to there the nearest road is the one the ray left.)
    if (u > H + 2.2 && roads.distance(x, z) < H + 0.55) {
      // Another carriageway (or this one, round the bend).
      stacked = true;
      if (toe >= 0 && crest < 0) crest = k - 1;
      break;
    }
    hs.push(level(u));
    if (toe < 0) {
      if (u > TOE_MAX + 2) return null;
      if (k >= 2 && Math.abs(hs[k] - hs[k - 2]) > STEEP * 2 * RAY_STEP) {
        dir = hs[k] > hs[k - 2] ? 1 : -1;
        // The steepest of the two steps holds the toe.
        toe = Math.abs(hs[k - 1] - hs[k - 2]) > 0.3 * RAY_STEP ? k - 2 : k - 1;
        if (Math.abs(hs[toe] - y0) > 1.3) return null;
      }
    } else if (crest < 0) {
      if (dir * (hs[k] - hs[k - 2]) < GENTLE * 2 * RAY_STEP) gentle++;
      else gentle = 0;
      if (gentle >= 2) crest = k - 2;
      else if (k - toe > 30) crest = k;
    } else if (k > crest + 4) break;
    if (k > 60) break;
  }
  if (toe < 0) return null;
  if (crest < 0) crest = hs.length - 1;
  const rise = dir * (hs[crest] - hs[toe]);
  if (rise < MIN_RISE) return null;
  // How steep its first metres of height are.
  const want = Math.min(3, rise * 0.8);
  let reach = toe + 0.5;
  for (let k = toe + 1; k <= crest; k++) {
    const h = dir * (hs[k] - hs[toe]);
    if (h < want) continue;
    const before = dir * (hs[k - 1] - hs[toe]);
    reach = Math.max(toe + 0.5, k - 1 + (want - before) / Math.max(1e-6, h - before));
    break;
  }
  const steep = want / ((reach - toe) * RAY_STEP);
  // Another leg further out than the ray was followed.
  let tiered = stacked;
  for (let u = RAY_FROM + hs.length * RAY_STEP; !tiered && u < TIER_NEAR; u += 3) {
    if (roads.distance(x0 + ox * u, z0 + oz * u) < H + 2 && dir * (roads.lastY - y0) > 1.8) tiered = true;
  }
  if (RAY_FROM + toe * RAY_STEP > (tiered ? TOE_MAX : TOE_OPEN)) return null;
  if (steep < steepFor(tiered, RAY_FROM + toe * RAY_STEP) * LOOSE) return null;
  // Inside of a bend the rays meet at its centre.
  const turn = turnAt(route, i, 4);
  const inside = turn * side > 0;
  const radius = Math.abs(turn) > 1e-3 ? (8 * ROUTE_DS) / Math.abs(turn) : 1e6;
  return { i, ox, oz, hs, toe: RAY_FROM + toe * RAY_STEP, toeY: hs[toe], rise, run: Math.max(0.5, (crest - toe) * RAY_STEP), crest: RAY_FROM + crest * RAY_STEP, crestY: hs[crest], stacked, limit: inside ? radius * 0.82 : 1e6, kind: dir > 0 ? 'cut' : 'fill', tiered, steep };
}

/** Gaussian-ish smoothing with an optional running minimum or maximum first. */
function smooth(a: number[], radius: number, hold: 'min' | 'max' | null = null): number[] {
  const n = a.length;
  let src = a;
  if (hold) {
    src = a.map((_, i) => {
      let v = a[i];
      for (const j of [i - 1, i + 1]) if (j >= 0 && j < n) v = hold === 'min' ? Math.min(v, a[j]) : Math.max(v, a[j]);
      return v;
    });
  }
  return src.map((_, i) => {
    let s = 0;
    let w = 0;
    for (let k = -radius; k <= radius; k++) {
      const j = i + k;
      if (j < 0 || j >= n) continue;
      const g = 1 - Math.abs(k) / (radius + 1);
      s += src[j] * g;
      w += g;
    }
    return s / w;
  });
}

/** Extra places a wall may not stand: houses, car parks, junctions. */
export type Blocked = (x: number, z: number) => boolean;

/** A wall's corner points along a run, dense enough to follow a bend. */
export class RetainingWalls {
  /** Segments hashed by 8 m cell: run index * 4096 + node index. */
  private readonly hash = new Map<number, number[]>();

  constructor(readonly runs: WallRun[]) {
    for (let r = 0; r < runs.length; r++) {
      const nodes = runs[r].nodes;
      for (let k = 0; k + 1 < nodes.length; k++) {
        const a = nodes[k];
        const b = nodes[k + 1];
        const pad = 3;
        const xs = [a.x, b.x, a.x - a.nx * a.depth, b.x - b.nx * b.depth];
        const zs = [a.z, b.z, a.z - a.nz * a.depth, b.z - b.nz * b.depth];
        const x0 = Math.floor((Math.min(...xs) - pad) / 8);
        const x1 = Math.floor((Math.max(...xs) + pad) / 8);
        const z0 = Math.floor((Math.min(...zs) - pad) / 8);
        const z1 = Math.floor((Math.max(...zs) + pad) / 8);
        for (let ix = x0; ix <= x1; ix++) {
          for (let iz = z0; iz <= z1; iz++) {
            const h = key(ix, iz);
            const list = this.hash.get(h);
            if (list) list.push(r * 4096 + k);
            else this.hash.set(h, [r * 4096 + k]);
          }
        }
      }
    }
  }

  get count(): number {
    return this.runs.length;
  }

  /** True on a wall or its bench, or within `margin` metres of the face. */
  covers(x: number, z: number, margin = 0): boolean {
    const list = this.hash.get(key(Math.floor(x / 8), Math.floor(z / 8)));
    if (!list) return false;
    for (let q = 0; q < list.length; q++) if (this.into(list[q], x, z, margin, margin) >= -margin) return true;
    return false;
  }

  /**
   * Height of the wall or bench here for the camera, easing up over the 2 m in front of the face
   * (a camera swung into a wall rises over it instead of jumping). -Infinity off every wall.
   */
  topAt(x: number, z: number): number {
    const list = this.hash.get(key(Math.floor(x / 8), Math.floor(z / 8)));
    if (!list) return -Infinity;
    let best = -Infinity;
    for (let q = 0; q < list.length; q++) {
      const d = this.into(list[q], x, z, 2, 0);
      if (d < -2) continue;
      const a = this.runs[Math.floor(list[q] / 4096)].nodes[list[q] % 4096];
      const t = d >= 0 ? 1 : 1 + d / 2;
      const y = a.base + (a.top - a.base) * t;
      if (y > best) best = y;
    }
    return best;
  }

  /** Metres in behind the face of a segment (negative in front), or -Infinity beside or behind it. */
  private into(id: number, x: number, z: number, front: number, ends: number): number {
    const nodes = this.runs[Math.floor(id / 4096)].nodes;
    const a = nodes[id % 4096];
    const b = nodes[(id % 4096) + 1];
    const ex = b.x - a.x;
    const ez = b.z - a.z;
    const len = Math.sqrt(ex * ex + ez * ez);
    if (len < 1e-4) return -Infinity;
    const nx = a.nx + b.nx;
    const nz = a.nz + b.nz;
    const nl = Math.sqrt(nx * nx + nz * nz) || 1;
    const px = x - a.x;
    const pz = z - a.z;
    const inn = -(px * nx + pz * nz) / nl;
    if (inn < -front) return -Infinity;
    const t = (px * ex + pz * ez) / (len * len);
    // The bench fans out on the outside of a bend; its rays are not quite square to the chord.
    const slack = (ends + 0.35 * Math.max(0, inn)) / len;
    if (t < -slack || t > 1 + slack) return -Infinity;
    const u = Math.max(0, Math.min(1, t));
    if (inn > a.depth + (b.depth - a.depth) * u + ends) return -Infinity;
    return inn;
  }

  /** Every face segment for TerrainField.setWalls: WALL_STRIDE floats each. */
  underlay(): Float32Array {
    const out: number[] = [];
    for (const run of this.runs) {
      for (let k = 0; k + 1 < run.nodes.length; k++) {
        const a = run.nodes[k];
        const b = run.nodes[k + 1];
        out.push(a.x, a.z, b.x, b.z, a.nx, a.nz, b.nx, b.nz, a.low, b.low, a.top, b.top, a.depth, b.depth);
      }
    }
    return Float32Array.from(out);
  }

  /** Circles (x, z, r) over every wall and bench, where nothing may grow. */
  clearings(): number[] {
    const out: number[] = [];
    for (const run of this.runs) {
      let sx = Infinity;
      let sz = Infinity;
      for (let k = 0; k < run.nodes.length; k++) {
        const n = run.nodes[k];
        const cx = n.x - n.nx * (n.depth / 2);
        const cz = n.z - n.nz * (n.depth / 2);
        if (k < run.nodes.length - 1 && (cx - sx) ** 2 + (cz - sz) ** 2 < 2.2 * 2.2) continue;
        out.push(cx, cz, n.depth / 2 + 1.9);
        sx = cx;
        sz = cz;
      }
    }
    return out;
  }
}

export function planRetainingWalls(route: Route, field: TerrainField, blocked: Blocked = () => false): RetainingWalls {
  const zone = hairpinZone(route);
  const bends = bendMiddles(route);
  const roads = new RoadGrid(route);
  const runs: WallRun[] = [];
  const claims = new Claims();
  // Every ray once; then the walls that hold a hillside up, then those that hold the road.
  const rays = { [-1]: new Map<number, Ray>(), [1]: new Map<number, Ray>() };
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < route.count; i += STRIDE) {
      const ray = zone[i] ? castRay(route, field, roads, i, side) : null;
      // A wall below the road only where nothing else is down there: the road below owns that bank.
      if (ray && (ray.kind === 'cut' || !ray.tiered)) rays[side].set(i, ray);
    }
  }
  for (const kind of ['cut', 'fill'] as const) {
    for (const side of [-1, 1] as const) {
      let bank: Ray[] = [];
      let gap = 0;
      const flush = () => {
        if (isWall(bank)) {
          buildRuns(route, field, roads, bank, kind, blocked, claims, runs, nearestBend(bends, bank[bank.length >> 1].i));
        }
        bank = [];
        gap = 0;
      };
      for (let i = 0; i < route.count; i += STRIDE) {
        const ray = rays[side].get(i);
        if (ray && ray.kind === kind) {
          // The toe jumping sideways is another bank.
          const prev = bank[bank.length - 1];
          if (prev && Math.abs(prev.toe - ray.toe) > 6.5) flush();
          bank.push(ray);
          gap = 0;
        } else if (bank.length && ++gap > 1) flush();
      }
      flush();
    }
  }
  return new RetainingWalls(runs);
}

/** Long enough, and steep enough over enough of its length. */
function isWall(bank: Ray[]): boolean {
  let toe = 0;
  for (const r of bank) toe += r.toe / bank.length;
  return bank.length >= (toe > TOE_NEAR ? MIN_RAYS_FAR : MIN_RAYS) && bank.filter(needsWall).length >= bank.length * STEEP_SHARE;
}

/** Index of the bend nearest along the road. */
function nearestBend(bends: number[], i: number): number {
  let best = 0;
  for (let k = 1; k < bends.length; k++) if (Math.abs(bends[k] - i) < Math.abs(bends[best] - i)) best = k;
  return best;
}

/** Keeps walls of different banks out of each other: 1.5 m cells, owned by one bank. */
class Claims {
  private readonly cells = new Map<number, number>();
  private bank = 0;
  next(): number {
    return ++this.bank;
  }
  private at(x: number, z: number): number {
    return (Math.round(x / 1.5) + 100000) * 400000 + (Math.round(z / 1.5) + 100000);
  }
  taken(x: number, z: number, bank: number): boolean {
    const o = this.cells.get(this.at(x, z));
    return o !== undefined && o !== bank;
  }
  take(x: number, z: number, bank: number): void {
    const k = this.at(x, z);
    if (!this.cells.has(k)) this.cells.set(k, bank);
  }
}

function buildRuns(route: Route, field: TerrainField, roads: RoadGrid, rays: Ray[], kind: 'cut' | 'fill', blocked: Blocked, claims: Claims, out: WallRun[], bend: number): void {
  const n = rays.length;
  const toe = smooth(rays.map((r) => r.toe), 2, kind === 'cut' ? 'min' : null);
  const toeY = smooth(rays.map((r) => r.toeY), 2);
  const rise = smooth(rays.map((r) => r.rise), 2, 'min');
  const steepness = rays.map((r) => r.rise / r.run).sort((a, b) => a - b)[n >> 1];
  const tierH = kind === 'cut' && steepness > 1.5 ? TIER_STEEP : TIER;
  const stackedShare = rays.filter((r) => r.stacked).length / n;
  const tiers = kind === 'fill' ? FILL_TIERS : stackedShare > 0.35 ? MAX_TIERS : OPEN_TIERS;
  const bank = claims.next();
  /** Where each tier's bench ended on this ray: the next tier's face. */
  let foot: (number | null)[] = toe.slice();
  for (let tier = 0; tier < tiers; tier++) {
    const nodes: (WallNode | null)[] = [];
    const tops: number[] = [];
    const lows: number[] = [];
    for (let k = 0; k < n; k++) {
      if (kind === 'cut') {
        const low = toeY[k] + tier * tierH;
        lows.push(low);
        tops.push(Math.min(low + tierH, toeY[k] + rise[k] - CREST_GAP));
      } else {
        // From the road edge down: the top is just under the verge.
        const top = toeY[k] - 0.15;
        tops.push(top);
        lows.push(Math.max(top - tierH, toeY[k] - rise[k] + 0.3));
      }
    }
    const u: number[] = [];
    for (let k = 0; k < n; k++) {
      if (kind === 'cut') {
        const f = foot[k];
        u.push(f === null ? NaN : tier === 0 ? Math.max(FACE_CLEAR, toe[k] - 0.15) : f);
      } else u.push(reachDown(rays[k], toe[k], lows[k]));
    }
    // Smooth the face line where it is known, so it does not wobble with the ground.
    const known = fillNaN(u);
    const face = known ? smooth(known, 2) : u;
    const ok: boolean[] = [];
    for (let k = 0; k < n; k++) ok.push(!Number.isNaN(u[k]) && tops[k] - lows[k] >= MIN_WALL && !isBad(route, field, roads, rays[k], kind, face[k], blocked, claims, bank));
    // Step the ends of every stretch down, course by course.
    for (let k = 0; k < n; k++) {
      if (!ok[k]) continue;
      let a = k;
      while (a > 0 && ok[a - 1]) a--;
      let b = k;
      while (b < n - 1 && ok[b + 1]) b++;
      const along = (i0: number, i1: number) => Math.abs(i1 - i0) * STRIDE * ROUTE_DS;
      const end = Math.min(along(a, k), along(k, b));
      const cap = MIN_WALL + Math.floor((end * TAPER) / COURSE) * COURSE;
      if (kind === 'cut') tops[k] = Math.min(tops[k], lows[k] + cap);
      else lows[k] = Math.max(lows[k], tops[k] - cap);
    }
    const next: (number | null)[] = new Array(n).fill(null);
    for (let k = 0; k < n; k++) {
      nodes.push(null);
      if (!ok[k]) continue;
      const r = rays[k];
      let f = face[k];
      let back: number;
      if (kind === 'cut') {
        back = reachUp(r, f, tops[k]);
        if (Number.isNaN(back) || back > r.limit) continue;
        next[k] = back;
      } else {
        f = reachDown(r, toe[k], lows[k]);
        if (Number.isNaN(f) || f > r.limit) continue;
        back = toe[k];
      }
      const x = route.x[r.i] + r.ox * f;
      const z = route.z[r.i] + r.oz * f;
      const s = kind === 'cut' ? -1 : 1;
      const depth = Math.abs(back - f) + EMBED;
      const bx = x - r.ox * s * depth;
      const bz = z - r.oz * s * depth;
      if (kind === 'cut' && roads.distance(bx, bz) < BENCH_CLEAR) continue;
      const ground = Math.min(field.heightAt(x, z), field.heightAt(x + r.ox * s * 0.7, z + r.oz * s * 0.7));
      nodes[k] = { x, z, nx: r.ox * s, nz: r.oz * s, top: tops[k], low: lows[k], base: tier === 0 ? Math.min(ground, lows[k]) - 0.5 : lows[k] - 0.9, depth, lip: NaN, lipY: NaN };
      // The top tier of a stack: the grass runs on up to the verge of the road above.
      // Where the tiers stop a little short of it, as a grass ramp over the rest of the bank.
      const left = toeY[k] + rise[k] - CREST_GAP - tops[k];
      const reached = left < 0.06 || (tier === tiers - 1 && left < RAMP && tops[k] - lows[k] > tierH - 0.1);
      if (kind === 'cut' && r.stacked && reached && r.crest - f > depth - EMBED + 0.4 && r.crestY > tops[k] - 0.1) {
        nodes[k]!.lip = r.crest - f;
        nodes[k]!.lipY = r.crestY + 0.06;
      }
    }
    let start = -1;
    for (let k = 0; k <= n; k++) {
      const here = k < n ? nodes[k] : null;
      if (here && start < 0) start = k;
      if (!here && start >= 0) {
        const slice = nodes.slice(start, k) as WallNode[];
        const line = untangle(slice);
        const peak = Math.max(...line.map((p) => p.top - p.base - 0.5));
        if (line.length >= MIN_NODES && peak >= MIN_PEAK) {
          let part = 0;
          for (const piece of offTheRoad(roads, densify(line))) {
            out.push({ kind, tier, seed: rays[start].i * 2 + (tier + 1) * 7919 + part++ * 104729, bend, nodes: piece });
            for (const p of piece) for (let d = -0.6; d <= p.depth; d += 1.2) claims.take(p.x - p.nx * d, p.z - p.nz * d, bank);
          }
        } else for (let j = start; j < k; j++) next[j] = null;
        start = -1;
      }
    }
    if (kind === 'fill' || !next.some((v) => v !== null)) return;
    // The next tier stands at the back of this bench, a real step in from the face below.
    foot = next.map((v, k) => (v === null ? null : Math.max(v, face[k] + STEP_BACK)));
  }
}

/** Linear fill of NaN from the neighbours, or null when nothing is known. */
function fillNaN(a: number[]): number[] | null {
  const out = a.slice();
  let last = -1;
  for (let i = 0; i < out.length; i++) {
    if (Number.isNaN(out[i])) continue;
    if (last < 0) for (let j = 0; j < i; j++) out[j] = out[i];
    else for (let j = last + 1; j < i; j++) out[j] = out[last] + ((out[i] - out[last]) * (j - last)) / (i - last);
    last = i;
  }
  if (last < 0) return null;
  for (let j = last + 1; j < out.length; j++) out[j] = out[last];
  return out;
}

function isBad(route: Route, field: TerrainField, roads: RoadGrid, r: Ray, kind: 'cut' | 'fill', u: number, blocked: Blocked, claims: Claims, bank: number): boolean {
  if (!(u < r.limit)) return true;
  const x = route.x[r.i] + r.ox * u;
  const z = route.z[r.i] + r.oz * u;
  if (roads.distance(x, z) < FACE_CLEAR - 0.1) return true;
  const s = kind === 'cut' ? 1 : -1;
  for (const d of [-0.5, 0, 1.2, 2.6]) {
    const px = x + r.ox * d * s;
    const pz = z + r.oz * d * s;
    if (blocked(px, pz) || field.blocksProp(px, pz) || field.onLake(px, pz)) return true;
    if (claims.taken(px, pz, bank)) return true;
  }
  const water = field.scenery.waterLevel;
  return water !== null && field.heightAt(x, z) < water + 1;
}

/** Drops nodes where the line doubles back on itself (rays crossing on the inside of a bend). */
function untangle(nodes: WallNode[]): WallNode[] {
  const out: WallNode[] = [];
  for (const p of nodes) {
    const prev = out[out.length - 1];
    if (prev) {
      const dx = p.x - prev.x;
      const dz = p.z - prev.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.1) continue;
      // The face's own direction, square to its normal: going against it is doubling back.
      const before = out[out.length - 2];
      if (before && (prev.x - before.x) * dx + (prev.z - before.z) * dz < 0.2 * d * Math.hypot(prev.x - before.x, prev.z - before.z)) continue;
    }
    out.push(p);
  }
  return out;
}

/** The pieces of a finished line whose capstones, face and bench all clear every carriageway. */
function offTheRoad(roads: RoadGrid, line: WallNode[]): WallNode[][] {
  const pieces: WallNode[][] = [];
  let piece: WallNode[] = [];
  const flush = () => {
    if (piece.length >= MIN_NODES) pieces.push(piece);
    piece = [];
  };
  for (const p of line) {
    const back = p.depth - 0.1;
    const clear =
      roads.distance(p.x + p.nx * 0.5, p.z + p.nz * 0.5) >= H + 0.35 &&
      roads.distance(p.x, p.z) >= H + 0.85 &&
      roads.distance(p.x - p.nx * back, p.z - p.nz * back) >= H + 0.1;
    if (clear) piece.push(p);
    else flush();
  }
  flush();
  return pieces;
}

/** Catmull-Rom through the nodes at about 2.4 m, so the face follows the bend. */
function densify(nodes: WallNode[]): WallNode[] {
  const out: WallNode[] = [];
  const n = nodes.length;
  const at = (k: number) => nodes[Math.max(0, Math.min(n - 1, k))];
  const cr = (a: number, b: number, c: number, d: number, t: number) =>
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let k = 0; k + 1 < n; k++) {
    const p = at(k);
    const q = at(k + 1);
    const steps = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.z - p.z) / 2.4));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const o = at(k - 1);
      const e = at(k + 2);
      const nx = p.nx + (q.nx - p.nx) * t;
      const nz = p.nz + (q.nz - p.nz) * t;
      const l = Math.hypot(nx, nz) || 1;
      out.push({
        x: cr(o.x, p.x, q.x, e.x, t),
        z: cr(o.z, p.z, q.z, e.z, t),
        nx: nx / l,
        nz: nz / l,
        top: p.top + (q.top - p.top) * t,
        low: p.low + (q.low - p.low) * t,
        base: Math.min(p.base + (q.base - p.base) * t, Math.min(p.base, q.base) + 0.4),
        depth: p.depth + (q.depth - p.depth) * t,
        lip: p.lip + (q.lip - p.lip) * t,
        lipY: p.lipY + (q.lipY - p.lipY) * t,
      });
    }
  }
  out.push(nodes[n - 1]);
  // The rays' own normals fan; the face's normal is square to the line it follows.
  for (let k = 0; k < out.length; k++) {
    const a = out[Math.max(0, k - 1)];
    const b = out[Math.min(out.length - 1, k + 1)];
    let nx = -(b.z - a.z);
    let nz = b.x - a.x;
    const l = Math.hypot(nx, nz);
    if (l < 1e-4) continue;
    if (nx * out[k].nx + nz * out[k].nz < 0) {
      nx = -nx;
      nz = -nz;
    }
    // Depth was measured along the ray; keep the back point by blending only halfway.
    const mx = out[k].nx + nx / l;
    const mz = out[k].nz + nz / l;
    const m = Math.hypot(mx, mz) || 1;
    out[k] = { ...out[k], nx: mx / m, nz: mz / m };
  }
  return out;
}
