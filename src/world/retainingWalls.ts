import { ROUTE_DS, WORK_TUNNEL, type Route } from '../routes/route';
import type { WallStone } from '../routes/stone';
import type { RoadSpan } from '../routes/types';
import { FACE_OFF, type RoadFace, type RoadTrim } from './roadTrim';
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

/** Road samples (2 m) that may be missing inside one bank. */
const MAX_GAP = 4;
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
const RAY_FROM = H + 0.2;
const RAY_STEP = 0.5;
/** Slopes are read over this many steps (2 m). */
const WIN = 4;
const TOE_MAX = 19.9;
/** Past this distance a bank between two legs has to be steeper still (STEEP_FAR). */
const TOE_NEAR = 12.5;
/** A bank with no road above or below it counts only right beside this one, a cliff a little further out. */
const TOE_OPEN = 9.5;
const TOE_CLIFF = 19;
/** A bank is steeper than this (rise over run, over WIN steps). */
const STEEP = 0.45;
/** It ends where the slope stays under this. */
const GENTLE = 0.24;
/** Height of one tier. A bank too steep for a bench gets one tall wall instead. */
export const TIER = 3.7;
const MAX_TIERS = 2;
/**
 * A bank this steep over its whole height (about 48 degrees) is walled right up to its crest, in
 * as many tiers as there is room for (FULL_RUN metres of bank each) and no more than FULL_TIERS.
 */
const FULL = 1.1;
const FULL_RUN = 1.5;
const FULL_TIERS = 3;
/** A tier stands no taller than this in front of a bank with depth to it; a bare cliff takes one wall. */
const TIER_MAX = 5.2;
const CLIFF = 1.9;
const CLIFF_RUN = 4.2;
/** The second tier stands at least this far back, so a strip of grass shows between the two. */
const STEP_BACK = 1.6;
/** A bench is at most this much deep per metre of wall in front of it (about a 45 degree bank). */
const LEAN_MAX = 0.9;
/** Walls up to this tall are never too tall for their bank. */
const SAFE = 4.6;
/** On an open hillside (nothing above to hold up) the walls stop after this many tiers. */
const OPEN_TIERS = 1;
/** A wall below the road edge: one tier. */
const FILL_TIERS = 1;
/** The wall stops this far below the crest, so a strip of the natural slope meets the road above. */
const CREST_GAP = 0.4;
/** Between two carriageways with no room for that strip, this far. */
const CREST_TIGHT = 0.12;
const MIN_RISE = 2;
/** Between two carriageways a wall runs on until the legs are this close in height. */
const MIN_RISE_STACKED = 1.1;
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
/** A bank that is nearly vertical needs its wall however short. */
const MIN_RAYS_FULL = 3;
/** Samples past the hairpin's zone that a wall may follow its bank. */
const FOLLOW = 70;
/** A nearly vertical bank outside the zone (but within FOLLOW of it) needs this many rays. */
const LONE_FULL = 5;
const MIN_PEAK = 1.3;
/** The face keeps this far off every centre line (the guardrail stands at H + 0.78). */
const FACE_CLEAR = H + 1.05;
/** ...and at least this far where the next carriageway leaves no room. */
const FACE_TIGHT = H + 0.4;
/** A wall shorter than this along its face is a stub, unless the next carriageway boxes it in. */
const MIN_LENGTH = 9;
/** Where the two asphalts all but touch, a thin wall on the line between them: never further in than this. */
const FACE_MIN = H - 0.4;
/** The bench (which is below the road it runs up to) may reach this close to a centre line. */
const BENCH_CLEAR = H + 0.35;
/** The most bank left above the top tier that a grass ramp may cover. */
const RAMP = 3.2;
/** A wall owns this much of its bench. Another bank's wall may stand on the rest, like a second tier. */
const CLAIM = 1.5;
/** How far the bench's back edge goes on into the slope. */
const EMBED = 0.8;
/** Both ends of a run step down by whole courses, this much per metre. */
const TAPER = 0.42;
const TAPER_FULL = 1.6;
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
  /** 1 where the wall is squeezed against the lane (the stones may not stand out), 0 with room. */
  tight: number;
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
  /** Built of this, not of its hairpin's stone (a wall set by hand). */
  stone?: WallStone;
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
  /** Nearly vertical over its whole height. */
  full: boolean;
  /** Where the next carriageway's asphalt begins along the ray, or NaN. */
  edge: number;
  /** Inside the hairpin's zone, not just a bank followed on from it. */
  inZone: boolean;
}

/** The bank is steep enough to need a wall. */
function needsWall(r: Ray): boolean {
  if (r.full && (r.stacked || r.rise >= RISE_OPEN)) return true;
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

  /** The road sample nearest to a point, none higher than `under`, -1 with none in reach. */
  nearest(x: number, z: number, under = Infinity): number {
    const cx = Math.floor(x / 11);
    const cz = Math.floor(z / 11);
    let best = Infinity;
    let at = -1;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (const i of this.cells.get(key(cx + dx, cz + dz)) ?? []) {
          if (this.route.retraceOf && this.route.retraceOf[i] >= 0) continue;
          if (this.route.y[i] > under) continue;
          const d2 = (this.route.x[i] - x) ** 2 + (this.route.z[i] - z) ** 2;
          if (d2 < best) {
            best = d2;
            at = i;
          }
        }
      }
    }
    return at;
  }

  /** Distance to the nearest road sample more than `climb` metres above or below `y`: another leg. */
  other(x: number, z: number, y: number, climb: number): number {
    const cx = Math.floor(x / 11);
    const cz = Math.floor(z / 11);
    let best = Infinity;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const list = this.cells.get(key(cx + dx, cz + dz));
        if (!list) continue;
        for (const i of list) {
          if (Math.abs(this.route.y[i] - y) < climb) continue;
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

/**
 * 1 where the road passes for the first time. A real road comes back down the line it went up;
 * those samples are left out, so nothing is built twice.
 */
function firstPass(route: Route): Uint8Array {
  const n = route.count;
  const first = new Uint8Array(n).fill(1);
  const cells = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const cx = Math.floor(route.x[i] / 8);
    const cz = Math.floor(route.z[i] / 8);
    for (let dz = -1; dz <= 1 && first[i]; dz++) {
      for (let dx = -1; dx <= 1 && first[i]; dx++) {
        const list = cells.get(key(cx + dx, cz + dz));
        if (!list) continue;
        for (const j of list) {
          if (i - j < 16 || Math.abs(route.y[j] - route.y[i]) >= 1) continue;
          if ((route.x[j] - route.x[i]) ** 2 + (route.z[j] - route.z[i]) ** 2 < 2.5 * 2.5) {
            first[i] = 0;
            break;
          }
        }
      }
    }
    const k = key(cx, cz);
    const list = cells.get(k);
    if (list) list.push(i);
    else cells.set(k, [i]);
  }
  return first;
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
  const base = y0 - 0.3;
  let bank = false;
  let last = base;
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
  // Half-metre steps only where the next leg is close; elsewhere every other step is enough.
  const close = roads.other(x0 + ox * 9, z0 + oz * 9, y0, 0.9) < 10;
  const level = (u: number): number => {
    if (u <= flat - 2.5) return base + ((ground(flat) - base) * (u - RAY_FROM)) / Math.max(1, flat - RAY_FROM);
    if (close || Math.round((u - RAY_FROM) / RAY_STEP) % 2 === 0) return ground(u);
    return (ground(u - RAY_STEP) + ground(u + RAY_STEP)) / 2;
  };
  /** Another leg along the ray, higher (or lower) by the way the bank goes. */
  const legAhead = (from: number, way: number): boolean => {
    for (let u = from; u < TIER_NEAR; u += 3) {
      if (roads.distance(x0 + ox * u, z0 + oz * u) < H + 2 && way * (roads.lastY - y0) > 1.8) return true;
    }
    return false;
  };
  let dir = 1;
  const hs: number[] = [];
  const at = (k: number) => (k < 0 ? base : hs[k]);
  let toe = -1;
  let crest = -1;
  let edge = NaN;
  let otherY = NaN;
  let stacked = false;
  let gentle = 0;
  for (let k = 0; ; k++) {
    const u = RAY_FROM + k * RAY_STEP;
    const x = x0 + ox * u;
    const z = z0 + oz * u;
    const next = roads.other(x, z, y0, 0.9);
    if (next < H) {
      // The next carriageway. Its edge is between the last step and this one.
      stacked = true;
      otherY = roads.lastY;
      let lo = u - RAY_STEP;
      let hi = u;
      for (let q = 0; q < 4; q++) {
        const m = (lo + hi) / 2;
        if (roads.other(x0 + ox * m, z0 + oz * m, y0, 0.9) < H) hi = m;
        else lo = m;
      }
      edge = lo;
      break;
    }
    // This carriageway again, round the bend.
    if (u > H + 2.2 && next > H + 1.2 && roads.distance(x, z) < H + 0.3) break;
    hs.push(level(u));
    if (toe < 0) {
      if (u > TOE_MAX + 2) return null;
      if (Math.abs(hs[k] - at(k - WIN)) > STEEP * WIN * RAY_STEP) {
        dir = hs[k] > at(k - WIN) ? 1 : -1;
        // The first step of the window that really climbs holds the toe.
        toe = k - 1;
        for (let q = k - WIN + 1; q <= k; q++) {
          if (Math.abs(at(q) - at(q - 1)) > 0.3 * RAY_STEP) {
            toe = q - 1;
            break;
          }
        }
        toe = Math.max(0, toe);
        if (Math.abs(hs[toe] - y0) > 1.3) return null;
        // Off the road with nothing above or below it: not ours, and no need to follow it.
        if (RAY_FROM + toe * RAY_STEP > TOE_CLIFF && !legAhead(u, dir)) return null;
      }
    } else if (crest < 0) {
      if (dir * (hs[k] - at(k - WIN)) < GENTLE * WIN * RAY_STEP) gentle++;
      else gentle = 0;
      if (gentle >= 3) crest = k - WIN;
      else if ((k - toe) * RAY_STEP > 30) crest = k;
    } else if ((k - crest) * RAY_STEP > 4) break;
    if (u > 64) break;
  }
  if (stacked) {
    // The ground at the edge of the next carriageway, where the bank ends.
    const top = otherY - 0.3;
    if (toe < 0) {
      dir = top > base ? 1 : -1;
      toe = Math.max(0, hs.length - 1);
      if (!hs.length) hs.push(base);
      if (Math.abs(hs[toe] - y0) > 1.3) {
        toe = 0;
        hs[0] = base;
      }
    }
    if (dir * (top - hs[toe]) > 0 && (crest < 0 || dir * (top - hs[crest]) > 0.8)) {
      hs.push(top);
      crest = hs.length - 1;
    }
  }
  if (toe < 0) return null;
  if (crest < 0) crest = hs.length - 1;
  crest = Math.max(crest, toe + 1);
  if (crest >= hs.length) return null;
  const rise = dir * (hs[crest] - hs[toe]);
  if (rise < (stacked ? MIN_RISE_STACKED : MIN_RISE)) return null;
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
  const tiered = stacked || legAhead(RAY_FROM + hs.length * RAY_STEP, dir);
  const toeU = RAY_FROM + toe * RAY_STEP;
  const run = Math.max(0.5, (stacked ? Math.min(edge, RAY_FROM + crest * RAY_STEP) : RAY_FROM + crest * RAY_STEP) - toeU);
  // The steepest 60 % of the bank's height: a gentle shoulder at the top does not make a cliff a slope.
  const tall = Math.max(want, rise * 0.6);
  let upTo = crest;
  for (let k = toe + 1; k <= crest; k++) {
    if (dir * (hs[k] - hs[toe]) >= tall) {
      upTo = k;
      break;
    }
  }
  const full = rise / run >= FULL || (rise / run >= FULL * 0.8 && tall / ((upTo - toe) * RAY_STEP) >= FULL * 1.15);
  // (A wall below the road belongs at its edge; the hillside further down is nobody's to hold.)
  if (toeU > (dir < 0 ? (tiered ? TOE_NEAR : TOE_OPEN) : tiered ? TOE_MAX : full || steep >= 1.3 ? TOE_CLIFF : TOE_OPEN)) return null;
  if (!full && steep < steepFor(tiered, toeU) * LOOSE) return null;
  // Inside of a bend the rays meet at its centre.
  const turn = turnAt(route, i, 4);
  const inside = turn * side > 0;
  const radius = Math.abs(turn) > 1e-3 ? (8 * ROUTE_DS) / Math.abs(turn) : 1e6;
  return {
    i, ox, oz, hs, toe: toeU, toeY: hs[toe], rise, run, crest: RAY_FROM + crest * RAY_STEP, crestY: hs[crest], stacked,
    limit: inside ? radius * 0.9 : 1e6, kind: dir > 0 ? 'cut' : 'fill', tiered, steep, full, edge, inZone: true,
  };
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

/** A wall that goes on to its own road's edge eases there over this many metres from either end. */
const END_EASE = 8;
/** A wall this near to the 7.6 m asphalt goes along with its edge; from there on less and less, or it would kink. */
const KEEP_ON = 2;
const KEEP_FADE = 4;
const smooth01 = (v: number): number => { const c = Math.min(1, Math.max(0, v)); return c * c * (3 - 2 * c); };
/** Neighbouring feet share their way in over this many metres to either side. */
const EVEN = 7;
/** No foot stands nearer to the narrower asphalt than this. */
const LEAST = 0.35;

/** Every wall that stands beside the road it looks at: road sample, side and metres off the asphalt's edge (roadTrim.ts). */
export function wallFaces(route: Route, walls: RetainingWalls): RoadFace[] {
  if (!route.trim) return [];
  const roads = new RoadGrid(route);
  const out: RoadFace[] = [];
  for (const run of walls.runs) {
    if (run.kind !== 'cut' || run.tier !== 0) continue;
    for (const q of run.nodes) {
      const i = roads.nearest(q.x, q.z);
      // The road above, where the wall stands closer to that one.
      if (i < 0 || route.y[i] > q.low + 1.2) continue;
      const lat = (q.x - route.x[i]) * -route.tz[i] + (q.z - route.z[i]) * route.tx[i];
      out.push({ i, side: lat < 0 ? -1 : 1, gap: Math.abs(lat) - H });
    }
  }
  return out;
}

/**
 * The walls' lines as they stand beside a narrower road: each face moves in as a whole and only the
 * bench behind it gets deeper, up to where its back edge went. Moved stone by stone, the tops
 * between two hairpin legs were drawn out into wide slabs.
 *
 * Between two legs that nearly touch, the map leaves everything half way. A wall belongs to the road
 * below it: it goes on to that one's edge, and only its ends ease back to where the ground steps up.
 */
export function movedRuns(route: Route, walls: RetainingWalls, trim: RoadTrim): WallRun[] {
  const foot = { x: 0, z: 0 };
  const back = { x: 0, z: 0 };
  const roads = new RoadGrid(route);
  return walls.runs.map((run) => {
    let any = false;
    const along = [0];
    for (let k = 1; k < run.nodes.length; k++) along.push(along[k - 1] + Math.hypot(run.nodes[k].x - run.nodes[k - 1].x, run.nodes[k].z - run.nodes[k - 1].z));
    const long = along[along.length - 1];
    // Each foot's own way in, and the line across its road it must stay behind.
    const moved = run.nodes.map((q, k) => {
      const hold = { x: 0, z: 0, off: -Infinity };
      if (!trim.move(q.x, q.z, foot)) {
        foot.x = q.x;
        foot.z = q.z;
      }
      const i = run.kind === 'cut' && run.tier === 0 ? roads.nearest(q.x, q.z, q.low + 1.2) : -1;
      if (i >= 0 && route.trim![i] > 0.01) {
        const rx = -route.tz[i], rz = route.tx[i];
        const lat = (q.x - route.x[i]) * rx + (q.z - route.z[i]) * rz;
        const side = lat < 0 ? -1 : 1;
        const gap = Math.abs(lat) - H;
        if (gap < KEEP_ON + KEEP_FADE) {
          const s = lat < 0 ? 0 : 1;
          const least = trim.data.half[s][i] + LEAST;
          const to = Math.max(least, Math.abs(lat) - route.trim![i] - Math.min(trim.data.close[s][i], Math.max(0, gap - FACE_OFF)));
          const more = side * ((foot.x - route.x[i]) * rx + (foot.z - route.z[i]) * rz) - to;
          const ease = more < 0 ? 1 : Math.min(1, Math.min(along[k], long - along[k]) / END_EASE) * smooth01((KEEP_ON + KEEP_FADE - gap) / KEEP_FADE);
          if (more > 0 || to === least) {
            foot.x -= rx * side * more * ease;
            foot.z -= rz * side * more * ease;
          }
          hold.x = rx * side;
          hold.z = rz * side;
          hold.off = least + route.x[i] * hold.x + route.z[i] * hold.z;
        }
      }
      return { x: foot.x - q.x, z: foot.z - q.z, hold };
    });
    const nodes = run.nodes.map((q, k) => {
      // The wall's line stays as even as it was: its feet move in together.
      let sx = 0, sz = 0, sum = 0;
      for (const way of [-1, 1]) {
        for (let j = way < 0 ? k : k + 1; j >= 0 && j < moved.length && Math.abs(along[j] - along[k]) < EVEN; j += way) {
          const w = 1 - Math.abs(along[j] - along[k]) / EVEN;
          sx += moved[j].x * w;
          sz += moved[j].z * w;
          sum += w;
        }
      }
      foot.x = q.x + sx / sum;
      foot.z = q.z + sz / sum;
      const { hold } = moved[k];
      const short = hold.off - (foot.x * hold.x + foot.z * hold.z);
      if (short > 0) {
        foot.x += hold.x * short;
        foot.z += hold.z * short;
      }
      const behind = (d: number): number => {
        trim.move(q.x - q.nx * d, q.z - q.nz * d, back);
        return Math.max(d * 0.6, (foot.x - back.x) * q.nx + (foot.z - back.z) * q.nz);
      };
      const depth = behind(q.depth);
      const lip = q.lip === q.lip ? behind(q.lip) : q.lip;
      if (foot.x === q.x && foot.z === q.z && Math.abs(depth - q.depth) < 1e-3 && !(Math.abs(lip - q.lip) >= 1e-3)) return q;
      any = true;
      return { ...q, x: foot.x, z: foot.z, depth, lip };
    });
    return any ? { ...run, nodes } : run;
  });
}

/** Per side (left, right) and road sample, how far from the centre line the foot of a wall on it stands; 0 without one. */
export type WallFeet = [Float32Array, Float32Array];

export function wallFeet(route: Route, runs: readonly WallRun[]): WallFeet {
  const roads = new RoadGrid(route);
  const feet: WallFeet = [new Float32Array(route.count), new Float32Array(route.count)];
  for (const run of runs) {
    if (run.kind !== 'cut' || run.tier !== 0) continue;
    for (const q of run.nodes) {
      const i = roads.nearest(q.x, q.z, q.low + 1.2);
      if (i < 0) continue;
      const lat = (q.x - route.x[i]) * -route.tz[i] + (q.z - route.z[i]) * route.tx[i];
      const at = feet[lat < 0 ? 0 : 1];
      at[i] = Math.max(at[i], Math.abs(lat));
    }
  }
  // The nodes are further apart than the samples in places.
  for (const at of feet) {
    const was = at.slice();
    const near = (i: number, way: number) => was[i + way] || was[i + way * 2] || 0;
    for (let i = 0; i < at.length; i++) if (!was[i] && near(i, -1) && near(i, 1)) at[i] = Math.max(near(i, -1), near(i, 1));
  }
  return feet;
}

/** No wall this far (metres along the road) from a tunnel: the cut there is the mountain's rock. */
const TUNNEL_ROCK = 120;

/** 1 on every sample in a tunnel or within TUNNEL_ROCK of one, either way along the road. */
function nearTunnel(route: Route): Uint8Array {
  const out = new Uint8Array(route.count);
  const work = route.work, depth = route.workDepth;
  if (!work || !depth) return out;
  const reach = Math.round(TUNNEL_ROCK / ROUTE_DS);
  for (let i = 0; i < route.count; i++) {
    if (work[i] !== WORK_TUNNEL || depth[i] <= 0) continue;
    for (let j = Math.max(0, i - reach); j <= Math.min(route.count - 1, i + reach); j++) out[j] = 1;
  }
  return out;
}

export function planRetainingWalls(route: Route, field: TerrainField, blocked: Blocked = () => false): RetainingWalls {
  const zone = hairpinZone(route);
  const bends = bendMiddles(route);
  const roads = new RoadGrid(route);
  const runs: WallRun[] = [];
  const claims = new Claims();
  // Where a wall may go on past its hairpin's zone, following its bank.
  const first = firstPass(route);
  const follow = new Uint8Array(route.count);
  let far = -1;
  for (let i = 0; i < route.count; i++) {
    if (!zone[i]) continue;
    for (let j = Math.max(far + 1, i - FOLLOW); j <= Math.min(route.count - 1, i + FOLLOW); j++) follow[j] = first[j];
    far = Math.max(far, i + FOLLOW);
  }
  // Near a tunnel the road is cut into the rock the tunnel goes through: no stone walls there.
  const rock = nearTunnel(route);
  for (let i = 0; i < route.count; i++) if (rock[i]) follow[i] = 0;
  // Every ray once; then the walls that hold a hillside up, then those that hold the road.
  const rays = { [-1]: new Map<number, Ray>(), [1]: new Map<number, Ray>() };
  // A ray every 2 m in bends, every 4 m on straights.
  const bendy = new Uint8Array(route.count);
  for (let i = 0; i < route.count; i++) if (follow[i] && Math.abs(turnAt(route, i, 4)) > 0.22) bendy[i] = 1;
  for (const side of [-1, 1] as const) {
    const done = new Set<number>();
    const cast = (i: number): boolean => {
      if (done.has(i)) return rays[side].has(i);
      done.add(i);
      const ray = castRay(route, field, roads, i, side);
      // A wall below the road only where nothing else is down there (the road below owns that bank),
      // or down a cliff: what the road below could not wall, because its rays fan apart round a bend.
      if (!ray || (ray.kind === 'fill' && ray.tiered && ((!ray.full && ray.steep < 1.2) || ray.rise < RISE_OPEN || ray.toe > TOE_NEAR))) return false;
      ray.inZone = zone[i] === 1;
      if (!ray.inZone && !needsWall(ray)) return false;
      rays[side].set(i, ray);
      return true;
    };
    const wanted = (i: number) => follow[i] === 1 && (bendy[i] === 1 || i % 2 === 0);
    for (let i = 0; i < route.count; i++) if (zone[i] && wanted(i)) cast(i);
    // Outside the zone, only where a wall goes on from it, or a sparse look finds a cliff.
    for (let i = 0; i < route.count; i += 8) if (follow[i] && !zone[i]) cast(i);
    for (const start of [...rays[side].keys()].sort((a, b) => a - b)) {
      for (const dir of [-1, 1]) {
        let miss = 0;
        for (let i = start + dir; i >= 0 && i < route.count && follow[i] && !zone[i]; i += dir) {
          if (!wanted(i) && !done.has(i)) continue;
          if (cast(i)) miss = 0;
          else if (++miss > 1) break;
        }
      }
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
      for (let i = 0; i < route.count; i++) {
        const ray = rays[side].get(i);
        if (ray && ray.kind === kind) {
          // The toe jumping sideways is another bank.
          const prev = bank[bank.length - 1];
          if (prev && Math.abs(prev.toe - ray.toe) > 6.5) flush();
          bank.push(ray);
          gap = 0;
        } else if (bank.length && ++gap > MAX_GAP) flush();
      }
      flush();
    }
  }
  // Stretches the real road has no wall on (SceneryDef.fixes.noWalls): taken out of the finished
  // plan, so every other stone stands as the rules put it.
  const set = route.def.scenery.fixes?.walls ?? [];
  const none = [...(route.def.scenery.fixes?.noWalls ?? []), ...set];
  // Where a set wall runs on into the rules' own, that one starts at the set wall's height.
  const joins = set.filter((q) => q.runsOn).map((q) => ({ ...route.place(q.to, q.side * FACE_CLEAR), height: q.height }));
  const kept = none.length ? without(runs, (n) => inSpan(route, field, none, n.x, n.z), joins) : runs;
  return new RetainingWalls(set.length ? [...kept, ...set.flatMap((q, k) => setWall(route, field, roads, q, k, set))] : kept);
}

/**
 * A wall the real road has where the rules build none (SceneryDef.fixes.walls): along the verge at
 * one height, its ends stepping down (to the next set wall's height where one goes on from it), its bench running back to the ground behind it.
 */
function setWall(route: Route, field: TerrainField, roads: RoadGrid, q: RoadSpan & { height: number; stone: WallStone; runsOn?: boolean }, k: number, all: readonly (RoadSpan & { height: number })[]): WallRun[] {
  const next = (at: number, end: 'from' | 'to') => all.find((o) => o !== q && o.side === q.side && Math.abs(o[end] - at) <= ROUTE_DS)?.height ?? MIN_WALL;
  const [startAt, endAt] = [next(q.from, 'to'), q.runsOn ? q.height : next(q.to, 'from')];
  const line: WallNode[] = [];
  const first = Math.round(q.from / ROUTE_DS), last = Math.round(q.to / ROUTE_DS);
  for (let i = first; i <= last; i++) {
    const ox = -route.tz[i] * q.side, oz = route.tx[i] * q.side;
    const x = route.x[i] + ox * FACE_CLEAR, z = route.z[i] + oz * FACE_CLEAR;
    const low = route.y[i] - 0.3;
    const step = (n: number) => Math.floor((n * ROUTE_DS * TAPER) / COURSE) * COURSE;
    const top = low + Math.min(q.height, startAt + step(i - first), endAt + step(last - i));
    // Back to where the ground is as high as the wall, 7 m at most.
    let depth = 1;
    while (depth < 7 && field.heightAt(x + ox * depth, z + oz * depth) < top) depth += 0.5;
    line.push({ x, z, nx: -ox, nz: -oz, top, low, base: Math.min(low, field.heightAt(x - ox * 0.7, z - oz * 0.7)) - 0.8, depth: depth + EMBED, lip: NaN, lipY: NaN, tight: 0 });
  }
  return offTheRoad(roads, densify(untangle(line))).map((nodes, part) => ({ kind: 'cut' as const, tier: 0, seed: first * 2 + 7919 + part * 104729, bend: 900 + k, stone: q.stone, nodes }));
}

/** True where a point beside the road lies in one of the set stretches (SceneryDef.fixes). */
export function inSpan(route: Route, field: TerrainField, spans: readonly RoadSpan[], x: number, z: number): boolean {
  const near = field.nearestRoad(x, z);
  if (!near) return false;
  const i = near.i;
  const side = (x - route.x[i]) * -route.tz[i] + (z - route.z[i]) * route.tx[i] < 0 ? -1 : 1;
  // The way down is the same road, met from the other side.
  const back = route.retraceOf ? route.retraceOf[i] : -1;
  const s = (back >= 0 ? back : i) * ROUTE_DS;
  const own = back >= 0 ? -side : side;
  return spans.some((q) => q.side === own && s >= q.from && s <= q.to);
}

/** The runs without the nodes `gone` picks, what is left stepping down to each new end. */
function without(runs: WallRun[], gone: (n: WallNode) => boolean, joins: readonly { x: number; z: number; height: number }[] = []): WallRun[] {
  const out: WallRun[] = [];
  for (const run of runs) {
    const cut = run.nodes.map(gone);
    if (!cut.includes(true)) {
      out.push(run);
      continue;
    }
    let from = -1;
    for (let k = 0; k <= run.nodes.length; k++) {
      if (k < run.nodes.length && !cut[k]) {
        if (from < 0) from = k;
        continue;
      }
      if (from >= 0 && k - from >= MIN_NODES) {
        const nodes = run.nodes.slice(from, k);
        const along = [0];
        for (let j = 1; j < nodes.length; j++) along.push(along[j - 1] + Math.hypot(nodes[j].x - nodes[j - 1].x, nodes[j].z - nodes[j - 1].z));
        const least = (n: WallNode) => (run.tier ? undefined : joins.find((q) => Math.hypot(q.x - n.x, q.z - n.z) < 7)?.height) ?? MIN_WALL;
        const [head, tail] = [least(nodes[0]), least(nodes[nodes.length - 1])];
        const stepped = nodes.map((n, j) => {
          const step = (end: number, base: number) => base + Math.floor((end * TAPER) / COURSE) * COURSE;
          const cap = n.low + Math.min(from > 0 ? step(along[j], head) : Infinity, k < run.nodes.length ? step(along[nodes.length - 1] - along[j], tail) : Infinity);
          return run.kind !== 'cut' || n.top <= cap ? n : { ...n, top: cap, lip: NaN, lipY: NaN };
        });
        out.push({ ...run, seed: run.seed + from, nodes: stepped });
      }
      from = -1;
    }
  }
  return out;
}

/** Long enough, and steep enough over enough of its length, and a hairpin's (or a cliff beside one). */
function isWall(bank: Ray[]): boolean {
  const n = bank.length;
  if (!n) return false;
  let toe = 0;
  let full = 0;
  let stacked = 0;
  let zone = 0;
  let need = 0;
  for (const r of bank) {
    toe += r.toe / n;
    if (r.full) full++;
    if (r.stacked) stacked++;
    if (r.inZone) zone++;
    if (needsWall(r)) need++;
  }
  if (zone < 3 && full < LONE_FULL) return false;
  // Between two carriageways however short; a cliff on an open hillside only with some length to it.
  if (full >= n * 0.6 && n >= (stacked >= n * 0.5 ? MIN_RAYS_FULL : LONE_FULL * 2)) return true;
  return n >= (toe > TOE_NEAR ? MIN_RAYS_FAR : MIN_RAYS) && need >= n * STEEP_SHARE;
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
  const toe = smooth(rays.map((r) => r.toe), 3, kind === 'cut' ? 'min' : null);
  const toeY = smooth(rays.map((r) => r.toeY), 2);
  const cautious = smooth(rays.map((r) => r.rise), 3, 'min');
  const close = smooth(rays.map((r) => r.rise), 1);
  const rise = rays.map((r, k) => (r.full ? Math.min(close[k], r.rise + 0.3) : cautious[k]));
  // How near the lane the face may stand: less where the next carriageway leaves little room.
  const clear = smooth(
    rays.map((r) => (Number.isNaN(r.edge) ? FACE_CLEAR : Math.max(FACE_MIN, Math.min(FACE_CLEAR, Math.max(Math.min(FACE_TIGHT, r.edge - 0.35), H + (r.edge - H) * 0.35), r.edge - 0.15)))),
    2,
    'min',
  );
  const crestGap = rays.map((r) => (!Number.isNaN(r.edge) && r.edge - H < 3.2 ? CREST_TIGHT : CREST_GAP));
  // Tiers, and their height, ray by ray: a cliff is walled to its crest, a slope gets ordinary tiers.
  const count = steady(
    rays.map((r) => {
      if (kind === 'fill' && !r.full) return FILL_TIERS;
      if (!r.full) return r.tiered ? MAX_TIERS : OPEN_TIERS;
      // A cliff with no depth to it is one wall.
      if (r.rise / r.run >= CLIFF && r.run < CLIFF_RUN) return 1;
      return Math.max(1, Math.min(FULL_TIERS, Math.floor(r.run / FULL_RUN), Math.ceil((r.rise - 0.8) / TIER)));
    }),
  );
  const tierH = smooth(
    rays.map((r, k) => {
      if (!r.full) return TIER;
      const share = Math.max(TIER, (r.rise - crestGap[k]) / count[k]);
      return r.rise / r.run >= CLIFF ? share : Math.min(TIER_MAX, share);
    }),
    3,
  );
  const tiers = Math.max(...count);
  const bank = claims.next();
  /** Where each tier's bench ended on this ray: the next tier's face. */
  let foot: (number | null)[] = toe.slice();
  for (let tier = 0; tier < tiers; tier++) {
    const nodes: (WallNode | null)[] = [];
    const tops: number[] = [];
    const lows: number[] = [];
    for (let k = 0; k < n; k++) {
      if (kind === 'cut') {
        const low = toeY[k] + tier * tierH[k];
        lows.push(low);
        const crest = toeY[k] + rise[k] - crestGap[k];
        // The last tier of a cliff takes what is left.
        const last = rays[k].full && tier === count[k] - 1 && rays[k].rise / rays[k].run >= CLIFF;
        tops.push(last ? crest : Math.min(low + tierH[k], crest));
      } else {
        // From the road edge down: the top is just under the verge.
        const top = toeY[k] - 0.15 - tier * tierH[k];
        tops.push(top);
        lows.push(Math.max(top - tierH[k], toeY[k] - rise[k] + 0.3));
      }
    }
    const u: number[] = [];
    for (let k = 0; k < n; k++) {
      if (kind === 'cut') {
        const f = foot[k];
        u.push(f === null || tier >= count[k] ? NaN : tier === 0 ? Math.max(clear[k], toe[k] - 0.15) : f);
      } else u.push(tier >= count[k] || foot[k] === null ? NaN : reachDown(rays[k], foot[k]!, lows[k]));
    }
    // Smooth the face line where it is known, so it does not wobble with the ground.
    const known = fillNaN(u);
    const face = known ? smooth(known, 2).map((v, k) => (tier === 0 && kind === 'cut' ? Math.max(clear[k], Number.isNaN(rays[k].edge) ? v : Math.min(v, Math.max(clear[k], rays[k].edge - 0.15))) : v)) : u;
    const ok: boolean[] = [];
    for (let k = 0; k < n; k++) ok.push(!Number.isNaN(u[k]) && tops[k] - lows[k] >= MIN_WALL && !isBad(route, field, roads, rays[k], kind, face[k], tier === 0 ? clear[k] : H, blocked, claims, bank));
    // No higher than the bank behind is steep: a tall wall far out in front of it is a tombstone.
    if (kind === 'cut') {
      const low = tops.slice();
      for (let k = 0; k < n; k++) {
        if (!ok[k]) continue;
        let t = tops[k];
        while (t - lows[k] > SAFE) {
          const back = reachUp(rays[k], face[k], t);
          if (back - face[k] <= (t - lows[k]) * LEAN_MAX) break;
          t -= 0.3;
        }
        low[k] = t;
      }
      // Level it out along the wall, never up.
      const even = smooth(low, 2, 'min');
      for (let k = 0; k < n; k++) tops[k] = Math.min(low[k], even[k]);
    }
    // Step the ends of every stretch down, course by course.
    for (let k = 0; k < n; k++) {
      if (!ok[k]) continue;
      let a = k;
      while (a > 0 && ok[a - 1]) a--;
      let b = k;
      while (b < n - 1 && ok[b + 1]) b++;
      const along = (i0: number, i1: number) => Math.abs(rays[i1].i - rays[i0].i) * ROUTE_DS;
      const end = Math.min(along(a, k), along(k, b));
      const cap = MIN_WALL + Math.floor((end * (rays[k].full && rays[k].tiered ? TAPER_FULL : TAPER)) / COURSE) * COURSE;
      if (kind === 'cut') tops[k] = Math.min(tops[k], lows[k] + cap);
      else lows[k] = Math.max(lows[k], tops[k] - cap);
    }
    const next: (number | null)[] = new Array(n).fill(null);
    for (let k = 0; k < n; k++) {
      nodes.push(null);
      // (The steps at the ends and the levelling may have left nothing to build.)
      if (!ok[k] || tops[k] - lows[k] < 0.45) continue;
      const r = rays[k];
      let f = face[k];
      let back: number;
      if (kind === 'cut') {
        back = reachUp(r, f, tops[k]);
        if (Number.isNaN(back) || back > r.limit) continue;
        next[k] = back;
      } else {
        f = reachDown(r, foot[k]!, lows[k]);
        if (Number.isNaN(f) || f > r.limit) continue;
        back = foot[k]!;
        next[k] = f;
      }
      const x = route.x[r.i] + r.ox * f;
      const z = route.z[r.i] + r.oz * f;
      const s = kind === 'cut' ? -1 : 1;
      let depth = Math.abs(back - f) + EMBED;
      // Never out over the next carriageway.
      if (kind === 'cut' && !Number.isNaN(r.edge)) depth = Math.max(0.1, Math.min(depth, r.edge - f - 0.04));
      if (depth < 0.08) continue;
      const bx = x - r.ox * s * depth;
      const bz = z - r.oz * s * depth;
      if (kind === 'cut' && Number.isNaN(r.edge) && roads.distance(bx, bz) < BENCH_CLEAR) continue;
      const ground = Math.min(field.heightAt(x, z), field.heightAt(x + r.ox * s * 0.7, z + r.oz * s * 0.7));
      nodes[k] = { x, z, nx: r.ox * s, nz: r.oz * s, top: tops[k], low: lows[k], base: tier === 0 ? Math.min(ground, lows[k]) - 0.8 : lows[k] - 0.9, depth, lip: NaN, lipY: NaN, tight: tier > 0 ? 0 : Math.max(0, Math.min(1, (FACE_CLEAR - f) / (FACE_CLEAR - FACE_TIGHT))) };
      // The top tier of a stack: the grass runs on up to the verge of the road above.
      // Where the tiers stop a little short of it, as a grass ramp over the rest of the bank.
      const left = toeY[k] + rise[k] - crestGap[k] - tops[k];
      const reached = left < 0.06 || (tier === count[k] - 1 && left < RAMP && tops[k] - lows[k] > tierH[k] - 0.1);
      const end = Number.isNaN(r.edge) ? r.crest : Math.min(r.crest, r.edge - 0.1);
      if (kind === 'cut' && r.stacked && reached && end - f > depth - EMBED + 0.4 && r.crestY > tops[k] - 0.1) {
        nodes[k]!.lip = end - f;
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
        let length = 0;
        for (let j = 1; j < line.length; j++) length += Math.hypot(line[j].x - line[j - 1].x, line[j].z - line[j - 1].z);
        const boxed = tier === 0 && rays.slice(start, k).some((r) => !Number.isNaN(r.edge));
        if (line.length >= MIN_NODES && peak >= MIN_PEAK && (boxed || length >= MIN_LENGTH)) {
          let part = 0;
          for (const piece of offTheRoad(roads, densify(line))) {
            out.push({ kind, tier, seed: rays[start].i * 2 + (tier + 1) * 7919 + part++ * 104729, bend, nodes: piece });
            for (const p of piece) for (let d = -0.6; d <= Math.min(p.depth, CLAIM); d += 1.2) claims.take(p.x - p.nx * d, p.z - p.nz * d, bank);
          }
        } else for (let j = start; j < k; j++) next[j] = null;
        start = -1;
      }
    }
    if (!next.some((v) => v !== null)) return;
    if (kind === 'fill') {
      foot = next;
      continue;
    }
    // The next tier stands at the back of this bench, a real step in from the face below.
    foot = next.map((v, k) => (v === null ? null : Math.max(v, face[k] + (rays[k].full ? Math.min(STEP_BACK, (0.9 * rays[k].run) / count[k]) : STEP_BACK))));
  }
}

/** The middle value of the rays around, so a wall does not change its number of tiers from ray to ray. */
function steady(a: number[]): number[] {
  return a.map((_, i) => {
    const near = a.slice(Math.max(0, i - 2), i + 3).sort((x, y) => x - y);
    return near[near.length >> 1];
  });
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

function isBad(route: Route, field: TerrainField, roads: RoadGrid, r: Ray, kind: 'cut' | 'fill', u: number, clear: number, blocked: Blocked, claims: Claims, bank: number): boolean {
  if (!(u < r.limit)) return true;
  const x = route.x[r.i] + r.ox * u;
  const z = route.z[r.i] + r.oz * u;
  if (roads.distance(x, z) < clear - 0.12) return true;
  const s = kind === 'cut' ? 1 : -1;
  // Between two close carriageways there is nothing behind the wall but the next road.
  const room = Number.isNaN(r.edge) ? 3 : r.edge - u;
  for (const d of [-0.5, 0, 1.2, 2.6]) {
    if (d > room || (d < 0 && clear < FACE_CLEAR - 0.05)) continue;
    const px = x + r.ox * d * s;
    const pz = z + r.oz * d * s;
    if (blocked(px, pz) || field.blocksProp(px, pz) || field.onLake(px, pz)) return true;
    if (d < CLAIM && claims.taken(px, pz, bank)) return true;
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
      if (d < 0.8) continue;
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
    const front = 0.5 - 0.38 * p.tight;
    // (A squeezed wall was placed by its ray, between two edges.)
    const clear =
      roads.distance(p.x + p.nx * front, p.z + p.nz * front) >= H + 0.35 - 1.05 * p.tight &&
      roads.distance(p.x, p.z) >= H + 0.85 - 1.3 * p.tight &&
      roads.distance(p.x - p.nx * back, p.z - p.nz * back) >= H - 0.02 - 0.5 * p.tight;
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
        tight: p.tight + (q.tight - p.tight) * t,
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
