import * as THREE from 'three';
import { routeCountry } from '../routes/real/loops';
import type { Route } from '../routes/route';
import { ROUTE_DS } from '../routes/route';
import { keepShared } from './materials';
import { roadEdgeSection, roadPoint, rightVector } from './road';
import type { Props } from './props';
import type { Site } from './site';
import { MOUTH_FAR, MOUTH_NEAR, ROAD_HALF_WIDTH, SIDE_SINK, type TerrainField } from './terrainField';
import { smoothstep } from '../util/math';
import { MARK_LEFT_BROKEN, MARK_LEFT_OFF, MARK_NO_CENTRE, MARK_RIGHT_BROKEN, MARK_RIGHT_OFF, type RoadOpening } from './roadMarks';
import { type MouthFrame, mouthGrid, type MouthShape, planMouth, RingFrame, RoadFrame, type Section, type SV } from './junctionMouth';
import { JunctionSigns } from './junctionSigns';
import { shortView } from './routeSigns';
import { drawRing, type PlannedRing, planRing, ringFieldRecords, ringHeight, ringOuter } from './roundabouts';

/**
 * Side roads of a real route: the OpenStreetMap roads that meet, cross or pass near it
 * (`RouteDef.sideRoads`, scripts/real-track/sideroads.mjs). Drawn for the look only.
 *
 * A paved side road is built like the ridden one: its own smooth height profile along the
 * ground, the ground levelled under it (`TerrainField.setSideRoads`, so the workers draw the
 * same bench), the asphalt SIDE_SINK above that bench, a gravel shoulder and an earth edge
 * running down into the grass. Where it joins the ridden road it takes the ridden road's height
 * (2 cm under its asphalt), runs TUCK metres in under it and flares out at the mouth. Where it
 * meets a wider side road it takes that road's height, just under it. Tracks (gravel) are a
 * plain strip on the same kind of bench. Trees and buildings keep off (`occupySideRoads`), and
 * the rails along the ridden road leave the mouth open (`junctions`).
 *
 * Rules: docs/REAL_ROADS.md → "Side roads".
 */

/** Spacing of the cross-sections along a road, metres. */
const STEP = 4;
/** Smoothing of the height profile along the road (Gaussian sigma, metres): paved, gravel. */
const SMOOTH = [10, 6] as const;
/** A junction's height is blended in over at least PIN_MIN metres, at most PIN_GRADE rise per metre, up to PIN_MAX. */
const PIN_MIN = 14;
const PIN_GRADE = 0.1;
const PIN_MAX = 80;
/** Flat bench beyond the asphalt's edge (shoulder and earth edge), and the fade back to the hillside: paved, gravel. */
const BENCH = [1.3, 0.5] as const;
const FADE = [9, 4] as const;
/** Gravel shoulder: width and how far it drops; earth edge: out and down. */
const SHOULDER = 0.8;
const SHOULDER_DROP = 0.15;
const SKIRT_OUT = 0.3;
const SKIRT_DOWN = 1.0;
/** The mouth at the ridden road: extra half width at its edge (paved, gravel), easing out over FLARE_LEN. */
const FLARE = [3, 1] as const;
const FLARE_LEN = 9;
/** How far a joining road runs on in under the ridden road's asphalt. */
const TUCK = 1.4;
/** A narrower road meeting a wider one lies this far under its asphalt. */
const UNDER = 0.015;
/** Map cells the meshes are split into (each culled on its own). */
const CELL = 400;
/** Past this distance a cell is hidden: past the finer ground a coarse triangle can cover it. */
const RANGE = 1800;

/** Countries that drive on the left (give-way lines on the other lane). */
const LEFT_HAND = /^(England|Scotland|Wales|United Kingdom|Ireland|Australia|New Zealand|Japan)/;
/** True on a real route in a country that drives on the left. */
export function drivesLeft(route: Route): boolean {
  return LEFT_HAND.test(countryOf(route));
}
/** Painted lines' lift over the asphalt. */
const LINE_LIFT = 0.012;
/** Roads this wide or wider get a give-way line at a mouth (not lanes, tracks or drives). */
const GIVE_WAY_MIN = 4.5;
/**
 * A splitter island fills the gap between a side road and the ridden one where they run side by
 * side (within ISLE_PARALLEL of parallel, at the same height) ISLE_MIN to ISLE_MAX metres apart,
 * edge to edge: the other carriageway of a split road, a slip lane. Its kerb stands ISLE_UP.
 */
const ISLE_MIN = 0.5;
const ISLE_MAX = 6;
const ISLE_PARALLEL = 0.9;
const ISLE_UP = 0.15;
/** A road too close for an island runs this far on in under the ridden road's edge. */
const MERGE_TUCK = 0.6;
/**
 * Kerb radius of a mouth's returns, wished for and least, metres: roads 5.5 m wide or more, lanes,
 * tracks. A return that would run on past RETURN_REACH (a road meeting at a shallow angle) takes a
 * smaller one; under the least the shoulder round it would fold, so the end stays a plain flare.
 */
const KERB_RADIUS = { road: [6, 2.2], lane: [4, 2.2], track: [2.5, 0.8] } as const;
/** A plain mouth at under ~35° to the ridden road tapers in (cosine of the angle). */
const TAPER_COS = 0.82;
/**
 * The side roads' material lies a little less far toward the camera than the ridden road's
 * (ROAD_DEPTH), so where a mouth runs in under its asphalt in the same plane the ridden road wins.
 */
const SIDE_DEPTH = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };

/**
 * A side road's points carried on from its end `e` to within the ridden road's asphalt, in STEP
 * steps turning toward its centre line by at most 25° each (unchanged when it already reaches it,
 * or when the gap is over 16 m: not a junction then).
 */
function reachMain(route: Route, field: TerrainField, p: Float64Array, e: 0 | 1): Float64Array {
  const n = p.length / 2;
  if (n < 2) return p;
  const k = e === 0 ? 0 : n - 1;
  const kb = e === 0 ? 1 : n - 2;
  let x = p[k * 2];
  let z = p[k * 2 + 1];
  const first = field.nearestRoad(x, z);
  if (!first || first.d < ROAD_HALF_WIDTH - 0.5 || first.d > ROAD_HALF_WIDTH + 16) return p;
  let dx = x - p[kb * 2];
  let dz = z - p[kb * 2 + 1];
  const dl = Math.hypot(dx, dz) || 1;
  dx /= dl;
  dz /= dl;
  const added: number[] = [];
  for (let step = 0; step < 8; step++) {
    const nr = field.nearestRoad(x, z);
    if (!nr || nr.d < ROAD_HALF_WIDTH - 0.5) break;
    let tx = route.x[nr.i] - x;
    let tz = route.z[nr.i] - z;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    const turn = Math.atan2(dx * tz - dz * tx, dx * tx + dz * tz);
    const a = Math.max(-0.44, Math.min(0.44, turn));
    const c = Math.cos(a);
    const sn = Math.sin(a);
    [dx, dz] = [dx * c - dz * sn, dx * sn + dz * c];
    const len = Math.min(STEP, nr.d - (ROAD_HALF_WIDTH - 1));
    x += dx * len;
    z += dz * len;
    added.push(x, z);
  }
  if (!added.length) return p;
  const out = new Float64Array(p.length + added.length);
  if (e === 1) {
    out.set(p);
    out.set(added, p.length);
  } else {
    // Prepended in order: the farthest out first.
    for (let a = 0, b = added.length - 2; b >= 0; a += 2, b -= 2) {
      out[a] = added[b];
      out[a + 1] = added[b + 1];
    }
    out.set(p, added.length);
  }
  return out;
}

/** A road's cross-sections as `sideRoadRows` lays them out (before any flare): centre, unit right, half widths. */
function sectionsOf(p: Float64Array, w: number): Section[] {
  const n = p.length / 2;
  const out: Section[] = [];
  for (let k = 0; k < n; k++) {
    const a = Math.max(0, k - 1);
    const b = Math.min(n - 1, k + 1);
    let tx = p[b * 2] - p[a * 2];
    let tz = p[b * 2 + 1] - p[a * 2 + 1];
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    out.push({ x: p[k * 2], z: p[k * 2 + 1], nx: -tz, nz: tx, left: w / 2, right: w / 2 });
  }
  return out;
}

const C = {
  asphalt: new THREE.Color(0x6a6866),
  asphaltAlt: new THREE.Color(0x666462),
  line: new THREE.Color(0xe9e6dc),
  verge: new THREE.Color(0x8d8064),
  skirt: new THREE.Color(0x6f6450),
  gravel: new THREE.Color(0x9a8d74),
  gravelEdge: new THREE.Color(0x887b62),
  kerb: new THREE.Color(0xc9c5bb),
  isleGrass: new THREE.Color(0x6f8a45),
  islePaved: new THREE.Color(0xb3aea4),
};

export interface SideJunction {
  /** Route sample index where the road joins, and the side (+1 right of travel). */
  idx: number;
  side: -1 | 1;
  /** Half the side road's width at the mouth, metres. */
  half: number;
}

interface PlannedRoad {
  w: number;
  gravel: boolean;
  /** A roundabout's ring (drawn by roundabouts.ts, not as a strip). */
  ring?: PlannedRing;
  /** Per end: a mouth, at the ridden road (`join`) or at a roundabout's ring. */
  mouth: [boolean, boolean];
  /** Points every STEP metres: x, z. */
  pts: Float64Array;
  /** Height of the asphalt (or gravel) at each point. */
  y: Float64Array;
  /** Per end: joins the ridden road there. */
  join: [boolean, boolean];
  /** Per end with a mouth: unit vector from the end toward the ridden road's centre line, or the ring's centre (x, z). */
  toward: [number, number, number, number];
  /** Per end joining the ridden road: its mouth built as one surface with kerb returns (junctionMouth.ts), or null (a plain flared end). */
  patch: [MouthShape | null, MouthShape | null];
  /** Per end: the roundabout a built mouth opens off (null: the ridden road). */
  patchRing: [PlannedRing | null, PlannedRing | null];
  /** Per end: a mouth meeting the ridden road at a shallow angle with no room for kerb returns: it tapers in, no flare, no give-way. */
  taper: [boolean, boolean];
  /** One way: 1 in the order of `pts`, -1 against, 0 both ways. */
  oneway: number;
  /** Drawn this far under its height near the ridden road: it ends in a wider road's mouth there. */
  under: number;
  /**
   * Per point, beside the ridden road: a splitter island's far edge offset (signed, + right; 0 for
   * none), or merged into it (`merge` -1 / 1, its asphalt carried on under the ridden road's to
   * `mergeTo` metres from the centre on that side).
   */
  isle: Float64Array;
  merge: Int8Array;
  mergeTo: Float64Array;
  /** Points between which it runs on a bridge (sideBridges.ts draws the deck). */
  bridge?: [number, number];
}

export interface SideRoadPlan {
  roads: PlannedRoad[];
  junctions: SideJunction[];
  rings: PlannedRing[];
  /**
   * Per ridden-road sample, how its own lines are painted (road.ts): MARK_NO_CENTRE, the edge
   * lines broken across a mouth (MARK_*_BROKEN) or left out on a roundabout's island side.
   */
  marks: Uint8Array;
  /** Where a mouth takes over the ridden road's shoulder and bank (road.ts draws none there). */
  openings: RoadOpening[];
  /** The roads as TerrainField.setSideRoads takes them (also FieldInput.sideRoads, for the workers). */
  field: Float32Array;
}


function resample(p: number[], step: number): number[] {
  const out = [p[0], p[1]];
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2];
    const az = p[i - 1];
    const bx = p[i];
    const bz = p[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= n; k++) out.push(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
  }
  return out;
}

/** The ridden road's sample nearest (x, z) and the side of it, or null when none is within 12 m. */
function joinAt(route: Route, field: TerrainField, x: number, z: number): { idx: number; side: -1 | 1; y: number } | null {
  const n = field.nearestRoad(x, z);
  if (!n || n.d > 12 || n.i >= route.count) return null;
  let best = n.i;
  let bd = Infinity;
  for (let k = -8; k <= 8; k++) {
    const i = (n.i + k + route.count) % route.count;
    const d = (route.x[i] - x) ** 2 + (route.z[i] - z) ** 2;
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  const [rx, rz] = rightVector(route, best);
  const side = (x - route.x[best]) * rx + (z - route.z[best]) * rz >= 0 ? 1 : -1;
  return { idx: best, side, y: n.elev };
}

/** Gaussian smoothing of `v` over `sigma` metres at `step` spacing, renormalised at the ends. */
function smooth(v: Float64Array, sigma: number, step: number): Float64Array {
  const r = Math.ceil((sigma * 2.5) / step);
  const k: number[] = [];
  for (let i = -r; i <= r; i++) k.push(Math.exp(-0.5 * ((i * step) / sigma) ** 2));
  const out = new Float64Array(v.length);
  for (let i = 0; i < v.length; i++) {
    let s = 0;
    let w = 0;
    for (let j = -r; j <= r; j++) {
      const a = i + j;
      if (a < 0 || a >= v.length) continue;
      s += v[a] * k[j + r];
      w += k[j + r];
    }
    out[i] = s / w;
  }
  return out;
}

/**
 * The profile through its pins: each pin's height exactly, the change from the smooth profile
 * eased from one pin to the next between them, and out over PIN_MIN.. PIN_MAX metres (no steeper
 * than PIN_GRADE) past the first and the last.
 */
function pinned(base: Float64Array, pins: [number, number][]): Float64Array {
  const y = Float64Array.from(base);
  if (!pins.length) return y;
  const n = base.length;
  // One height per sample (the lowest where two roads pin the same one), in order.
  const at = new Map<number, number>();
  for (const [k, v] of pins) at.set(k, Math.min(v, at.get(k) ?? Infinity));
  const ks = [...at.keys()].sort((a, b) => a - b);
  const off = ks.map((k) => at.get(k)! - base[k]);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const fadeOut = (o: number, from: number, dir: number) => {
    const len = Math.min(PIN_MAX, Math.max(PIN_MIN, Math.abs(o) / PIN_GRADE));
    for (let k = from + dir; k >= 0 && k < n; k += dir) {
      const t = (Math.abs(k - from) * STEP) / len;
      if (t >= 1) break;
      y[k] += o * (1 - ease(t));
    }
  };
  fadeOut(off[0], ks[0], -1);
  fadeOut(off[ks.length - 1], ks[ks.length - 1], 1);
  for (let i = 0; i < ks.length; i++) {
    y[ks[i]] += off[i];
    if (i + 1 < ks.length) {
      for (let k = ks[i] + 1; k < ks[i + 1]; k++) {
        const t = (k - ks[i]) / (ks[i + 1] - ks[i]);
        y[k] += off[i] + (off[i + 1] - off[i]) * ease(t);
      }
    }
  }
  return y;
}

/** How far back from a bridge's mapped ends the bank stands at the road's height, metres. */
const BANK = 10;

/** The points of a road nearest a bridge's two ends, in order. */
function bridgeSpan(p: Float64Array, [x0, z0, x1, z1]: number[]): [number, number] {
  const nearest = (x: number, z: number) => {
    let best = 0;
    for (let k = 1; k < p.length / 2; k++) if (Math.hypot(p[k * 2] - x, p[k * 2 + 1] - z) < Math.hypot(p[best * 2] - x, p[best * 2 + 1] - z)) best = k;
    return best;
  };
  const a = nearest(x0, z0), b = nearest(x1, z1);
  return a < b ? [a, b] : [b, a];
}

/** The roads profiled so far, by 32 m cell: where a later (narrower) road meets one. */
class Profiled {
  private readonly cells = new Map<number, number[]>();
  private readonly roads: PlannedRoad[] = [];
  private static key(x: number, z: number) {
    return (Math.floor(x / 32) + 32768) * 65536 + (Math.floor(z / 32) + 32768);
  }

  add(r: PlannedRoad): void {
    const ri = this.roads.push(r) - 1;
    const p = r.pts;
    for (let k = 0; k + 1 < p.length / 2; k++) {
      const kk = Profiled.key(p[k * 2], p[k * 2 + 1]);
      let list = this.cells.get(kk);
      if (!list) this.cells.set(kk, (list = []));
      list.push(ri, k);
    }
  }

  /** Asphalt height of an earlier road whose surface (x, z) is on, or NaN. Never `self`. */
  heightAt(x: number, z: number, self: PlannedRoad | null = null, margin = 0.4): number {
    let best = Infinity;
    let y = NaN;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = this.cells.get(Profiled.key(x + dx * 32, z + dz * 32));
        if (!list) continue;
        for (let e = 0; e < list.length; e += 2) {
          const r = this.roads[list[e]];
          if (r === self) continue;
          const k = list[e + 1];
          const p = r.pts;
          const ax = p[k * 2];
          const az = p[k * 2 + 1];
          const sx = p[k * 2 + 2] - ax;
          const sz = p[k * 2 + 3] - az;
          const t = Math.max(0, Math.min(1, ((x - ax) * sx + (z - az) * sz) / (sx * sx + sz * sz || 1)));
          const d = Math.hypot(ax + sx * t - x, az + sz * t - z);
          if (d < r.w / 2 + margin && d < best) {
            best = d;
            y = r.y[k] + (r.y[k + 1] - r.y[k]) * t;
          }
        }
      }
    }
    return y;
  }
}

/**
 * Where each side road runs, how high, and where it joins the ridden road. Levels the field's
 * ground under them (`setSideRoads`) before anything is placed on it.
 */
export function planSideRoads(route: Route, field: TerrainField): SideRoadPlan {
  field.setSideRoads(new Float32Array(0));
  const rings = (route.def.sideRings ?? []).map((s) => planRing(route, field, s));
  const runs: { w: number; gravel: boolean; oneway: number; pts: Float64Array; joins: [boolean, boolean]; atRing: [boolean, boolean]; bridge?: number[] }[] = [];
  for (const r of route.def.sideRoads ?? []) {
    const flat = resample(r.p, STEP);
    // Split where the road would cross water (a ford, or a mapped lake the line skirts).
    let start = 0;
    const pushRun = (a: number, b: number) => {
      if (b - a < 2) return;
      runs.push({
        w: r.w,
        gravel: r.s === 1,
        oneway: r.o ?? 0,
        pts: Float64Array.from(flat.slice(a * 2, b * 2)),
        joins: [!!(r.j & 1) && a === 0, !!(r.j & 2) && b * 2 === flat.length],
        atRing: [!!(r.j & 4) && a === 0, !!(r.j & 8) && b * 2 === flat.length],
        bridge: r.bridge,
      });
    };
    const count = flat.length / 2;
    for (let k = 0; k < count; k++) {
      if (field.onLake(flat[k * 2], flat[k * 2 + 1])) {
        pushRun(start, k);
        start = k + 1;
      }
    }
    pushRun(start, count);
  }
  // Wider roads first, paved before gravel: a narrower road takes the height of the one it meets.
  runs.sort((a, b) => b.w - a.w || Number(a.gravel) - Number(b.gravel));

  const roads: PlannedRoad[] = [];
  const junctions: SideJunction[] = [];
  const marks = new Uint8Array(route.count);
  const openings: RoadOpening[] = [];
  /** Every mouth on the ridden road so far: side and stretch along it. */
  const mouths: RoadOpening[] = [];
  const main = new MainRoad(route, field);
  const frame = new RoadFrame(route);
  /** A mouth on the ridden road at sample idx: its edge line broken across it. */
  const breakEdge = (idx: number, side: number, half: number) => {
    const reach = Math.ceil((half + 0.5) / ROUTE_DS);
    for (let k = -reach; k <= reach; k++) {
      const i = (idx + k + route.count) % route.count;
      marks[i] |= side > 0 ? MARK_RIGHT_BROKEN : MARK_LEFT_BROKEN;
    }
  };
  const profiled = new Profiled();
  // Roundabouts first: every road coming in takes the ring's height.
  for (const ring of rings) {
    const N = Math.max(12, Math.ceil((2 * Math.PI * ring.r) / STEP));
    const pts = new Float64Array((N + 1) * 2);
    const y = new Float64Array(N + 1);
    for (let k = 0; k <= N; k++) {
      const a = (k / N) * Math.PI * 2;
      pts[k * 2] = ring.x + Math.cos(a) * ring.r;
      pts[k * 2 + 1] = ring.z + Math.sin(a) * ring.r;
      y[k] = ringHeight(ring, pts[k * 2], pts[k * 2 + 1]);
    }
    const road: PlannedRoad = { w: ring.w, gravel: false, ring, mouth: [false, false], pts, y, join: [false, false], toward: [0, 0, 0, 0], patch: [null, null], patchRing: [null, null], taper: [false, false], under: 0, oneway: 0, isle: new Float64Array(N + 1), merge: new Int8Array(N + 1), mergeTo: new Float64Array(N + 1) };
    roads.push(road);
    profiled.add(road);
    // Where the ridden road runs through it: no rails or pavements across, no centre line, and
    // no edge line on the island's side (the ring's asphalt runs on to the apron).
    for (const [a, b] of ring.spans) {
      for (const side of [-1, 1] as const) junctions.push({ idx: Math.round((a + b) / 2), side, half: ((b - a) * ROUTE_DS) / 2 + 3 });
      for (let i = a; i <= b; i++) {
        const [rx, rz] = rightVector(route, i);
        const inward = (ring.x - route.x[i]) * rx + (ring.z - route.z[i]) * rz;
        marks[i] |= MARK_NO_CENTRE | (inward > 0 ? MARK_RIGHT_OFF : MARK_LEFT_OFF);
      }
    }
  }
  for (const run of runs) {
    // A way that stops short of the ridden road's edge (mapped to the far side of a verge, or a
    // few metres off) is carried on to it, turning toward it as it goes, so its mouth can open there.
    for (const e of [0, 1] as const) if (run.joins[e]) run.pts = reachMain(route, field, run.pts, e);
    const p = run.pts;
    const n = p.length / 2;
    const g = run.gravel ? 1 : 0;
    // The road a little proud of the ground it runs over, smoothed along its length.
    const ground = new Float64Array(n);
    for (let k = 0; k < n; k++) ground[k] = field.heightAt(p[k * 2], p[k * 2 + 1]) + SIDE_SINK;
    // Over a bridge it goes straight from bank to bank.
    const bridge = run.bridge ? bridgeSpan(p, run.bridge) : undefined;
    if (bridge) {
      const back = Math.round(BANK / STEP), a = Math.max(0, bridge[0] - back), b = Math.min(n - 1, bridge[1] + back);
      for (let k = a + 1; k < b; k++) ground[k] = ground[a] + ((ground[b] - ground[a]) * (k - a)) / (b - a);
    }
    const base = smooth(ground, SMOOTH[g], STEP);
    // Heights it must take: the ridden road at a junction end, an earlier road where it meets one.
    const pins: [number, number][] = [];
    const join: [boolean, boolean] = [false, false];
    const mouth: [boolean, boolean] = [false, false];
    const toward: [number, number, number, number] = [0, 0, 0, 0];
    const joinIdx: [number, number] = [-1, -1];
    let under = 0;
    const joinEdge: ([number, number, number] | null)[] = [null, null];
    const ringAt: (PlannedRing | null)[] = [null, null];
    for (const e of [0, 1] as const) {
      const k = e === 0 ? 0 : n - 1;
      if (run.atRing[e]) {
        // Into a roundabout: the mouth opens toward the ring's centre; the ring pins its height.
        let best: PlannedRing | null = null;
        let bd = Infinity;
        for (const ring of rings) {
          const d = Math.abs(Math.hypot(p[k * 2] - ring.x, p[k * 2 + 1] - ring.z) - ringOuter(ring));
          if (d < bd) {
            bd = d;
            best = ring;
          }
        }
        if (!best || bd > 3) continue;
        mouth[e] = true;
        ringAt[e] = best;
        const ux = best.x - p[k * 2];
        const uz = best.z - p[k * 2 + 1];
        const ul = Math.hypot(ux, uz) || 1;
        toward[e * 2] = ux / ul;
        toward[e * 2 + 1] = uz / ul;
        // Beside the ridden road (an arm next to where it rides the ring): its rails and edge line open too.
        const near = field.nearestRoad(p[k * 2], p[k * 2 + 1]);
        if (near && near.d < ROAD_HALF_WIDTH + 3 && !route.work?.[near.i]) {
          const at = joinAt(route, field, p[k * 2], p[k * 2 + 1]);
          if (at) {
            junctions.push({ idx: at.idx, side: at.side, half: run.w / 2 + FLARE[g] });
            breakEdge(at.idx, at.side, run.w / 2 + FLARE[g]);
          }
        }
        continue;
      }
      if (!run.joins[e]) continue;
      const at = joinAt(route, field, p[k * 2], p[k * 2 + 1]);
      // Into a tunnel or onto a bridge there is no junction; the road just ends.
      if (!at || route.work?.[at.idx]) continue;
      // Where a wider road's mouth is already there (two ways mapped into one junction), this
      // one ends in it: just under its surface, no mouth of its own.
      const nr = main.nearest(p[k * 2], p[k * 2 + 1], at.idx);
      const reach = run.w / 2 + 2;
      if (mouths.some((m) => m.side === at.side && nr.s + reach > m.s0 && nr.s - reach < m.s1)) {
        pins.push([k, at.y - UNDER]);
        under = UNDER;
        continue;
      }
      join[e] = true;
      mouth[e] = true;
      const ux = route.x[at.idx] - p[k * 2];
      const uz = route.z[at.idx] - p[k * 2 + 1];
      const ul = Math.hypot(ux, uz) || 1;
      toward[e * 2] = ux / ul;
      toward[e * 2 + 1] = uz / ul;
      // The ridden road's asphalt is 2 cm over its samples: the mouth lies just under it.
      pins.push([k, at.y]);
      joinIdx[e] = junctions.push({ idx: at.idx, side: at.side, half: run.w / 2 + FLARE[g] }) - 1;
      joinEdge[e] = [at.idx, at.side, run.w / 2 + FLARE[g]];
    }
    // The ridden road wins at its own mouth: no other road's height within 8 m of it.
    const near = Math.ceil(8 / STEP);
    for (let k = 0; k < n; k++) {
      if ((join[0] && k <= near) || (join[1] && k >= n - 1 - near)) continue;
      const y = profiled.heightAt(p[k * 2], p[k * 2 + 1]);
      if (y === y) pins.push([k, y - UNDER]);
    }
    const y = pinned(base, pins);
    const road: PlannedRoad = {
      w: run.w,
      gravel: run.gravel,
      mouth,
      pts: p,
      y,
      join,
      toward,
      patch: [null, null],
      patchRing: [null, null],
      taper: [false, false],
      under,
      oneway: run.oneway,
      isle: new Float64Array(n),
      merge: new Int8Array(n),
      mergeTo: new Float64Array(n),
      ...(bridge ? { bridge } : {}),
    };
    // A mouth on the ridden road: one surface with kerb returns, where one fits.
    const sec = sectionsOf(p, run.w);
    for (const e of [0, 1] as const) {
      if (!join[e]) continue;
      const k = e === 0 ? 0 : n - 1;
      const fromMouth = e === 0 ? sec : sec.slice().reverse();
      const hint = joinAt(route, field, p[k * 2], p[k * 2 + 1])!.idx;
      const nr = main.nearest(p[k * 2], p[k * 2 + 1], hint);
      const [r0, rMin] = run.gravel ? KERB_RADIUS.track : run.w >= 5.5 ? KERB_RADIUS.road : KERB_RADIUS.lane;
      const shape = planMouth(frame, fromMouth, [nr.s, nr.lat], r0, rMin);
      if (!shape) continue;
      // Not into the other end's mouth on a short road.
      const other = road.patch[1 - e];
      if (other && other.cut + shape.cut > n - 2) continue;
      road.patch[e] = shape;
    }
    // A road coming into a roundabout: kerb returns off the ring's outer edge, where they fit.
    for (const e of [0, 1] as const) {
      const ring = ringAt[e];
      if (!ring || road.patch[e]) continue;
      const fromMouth = e === 0 ? sec : sec.slice().reverse();
      const rf = ringFrame(ring);
      const [r0, rMin] = run.gravel ? KERB_RADIUS.track : run.w >= 5.5 ? KERB_RADIUS.road : KERB_RADIUS.lane;
      const shape = planMouth(rf, fromMouth, rf.local(fromMouth[0].x, fromMouth[0].z, 0), r0, rMin);
      if (!shape?.grid) continue;
      const other = road.patch[1 - e];
      if (other && other.cut + shape.cut > n - 2) continue;
      // Not over another mouth on the ring, nor onto the ridden road where it rides the ring.
      if (ring.openings.some(([a, b]) => onArc(rf, ...xzOf(rf, (shape.sA + shape.sB) / 2), a - (shape.sB - shape.sA) / 2 - 0.5, b + (shape.sB - shape.sA) / 2 + 0.5))) continue;
      const { sv } = shape.grid;
      if (sv.some(([s, v]) => {
        const [x, , z] = rf.world(s, v);
        const near = field.nearestRoad(x, z);
        return !!near && near.d < ROAD_HALF_WIDTH + 1;
      })) continue;
      road.patch[e] = shape;
      road.patchRing[e] = ring;
      ring.openings.push([shape.sA, shape.sB]);
    }
    // A mouth with no kerb returns that meets the ridden road at a shallow angle tapers into it.
    for (const e of [0, 1] as const) {
      if (!join[e] || road.patch[e] || n < 3) continue;
      const k = e === 0 ? 0 : n - 1;
      const kb = e === 0 ? Math.min(n - 1, 3) : Math.max(0, n - 4);
      const dx = p[k * 2] - p[kb * 2];
      const dz = p[k * 2 + 1] - p[kb * 2 + 1];
      const nr = main.nearest(p[kb * 2], p[kb * 2 + 1], joinAt(route, field, p[k * 2], p[k * 2 + 1])?.idx ?? 0);
      if (nr.i < 0) continue;
      const cos = Math.abs(dx * route.tx[nr.i] + dz * route.tz[nr.i]) / (Math.hypot(dx, dz) || 1);
      road.taper[e] = cos > TAPER_COS;
    }
    // Beside the ridden road: a splitter island in the gap, or one carriageway where there is none.
    if (!run.gravel) besideMain(main, route, field, road, junctions, openings, marks);
    for (const e of [0, 1] as const) {
      const shape = road.patch[e];
      if (!shape || road.patchRing[e]) continue;
      // The junction and the broken edge line over the whole mouth, kerb returns and all.
      const mid = (shape.sA + shape.sB) / 2;
      const idx = ((Math.round(mid / ROUTE_DS) % route.count) + route.count) % route.count;
      if (joinIdx[e] >= 0) junctions[joinIdx[e]] = { idx, side: shape.side as -1 | 1, half: (shape.sB - shape.sA) / 2 + 1 };
      joinEdge[e] = [idx, shape.side, (shape.sB - shape.sA) / 2];
      openings.push({ side: shape.side, s0: shape.sA, s1: shape.sB });
      mouths.push({ side: shape.side, s0: shape.sA, s1: shape.sB });
    }
    for (const e of [0, 1] as const) {
      if (!join[e] || road.patch[e]) continue;
      const k = e === 0 ? 0 : n - 1;
      const at = joinAt(route, field, p[k * 2], p[k * 2 + 1]);
      if (!at) continue;
      const nr = main.nearest(p[k * 2], p[k * 2 + 1], at.idx);
      mouths.push({ side: at.side, s0: nr.s - run.w / 2 - FLARE[road.gravel ? 1 : 0], s1: nr.s + run.w / 2 + FLARE[road.gravel ? 1 : 0] });
    }
    if (!run.gravel) for (const b of joinEdge) if (b) breakEdge(b[0], b[1], b[2]);
    roads.push(road);
    profiled.add(road);
  }

  // The field's record per road: count, flat half width, fade, then x, y, z. A roundabout's
  // ring and its island have their own (roundabouts.ts).
  const extra = rings.flatMap((ring) => ringFieldRecords(ring, BENCH[0], FADE[0]));
  // Under each mouth: along both kerb returns and across its middle, at the mouth's own height.
  for (const r of roads) {
    for (const e of [0, 1] as const) {
      const shape = r.patch[e];
      if (!shape?.grid) continue;
      const g = r.gravel ? 1 : 0;
      const n = r.pts.length / 2;
      const at = (m: number) => (e === 0 ? m : n - 1 - m);
      // The side road's own height nearest a point, along it from the mouth to past the cut (as drawMouth).
      const own = (x: number, z: number) => {
        let best = Infinity;
        let y = r.y[at(0)];
        for (let m = 0; m < Math.min(shape.cut + 1, n - 1); m++) {
          const a = at(m);
          const b = at(m + 1);
          const dx = r.pts[b * 2] - r.pts[a * 2];
          const dz = r.pts[b * 2 + 1] - r.pts[a * 2 + 1];
          const t = Math.max(0, Math.min(1, ((x - r.pts[a * 2]) * dx + (z - r.pts[a * 2 + 1]) * dz) / (dx * dx + dz * dz || 1)));
          const d = Math.hypot(r.pts[a * 2] + dx * t - x, r.pts[a * 2 + 1] + dz * t - z);
          if (d < best) {
            best = d;
            y = r.y[a] + (r.y[b] - r.y[a]) * t;
          }
        }
        return y;
      };
      const host = hostOf(main, r, e);
      const hint = host.ring ? host.ring.hint : ((Math.round(shape.sA / ROUTE_DS) % route.count) + route.count) % route.count;
      const { sv, nU, nV } = shape.grid;
      const W = nV + 1;
      const record = (pts: SV[], half: number) => {
        extra.push(pts.length, half, FADE[g]);
        for (const [s, v] of pts) {
          const [x, , z] = shape.frame.world(s, v * shape.side);
          extra.push(x, host.height(x, z, own(x, z), hint), z);
        }
      };
      record(sv.slice(1, W), BENCH[g]);
      record(sv.slice(nU * W + 1, nU * W + W), BENCH[g]);
      // Across every other grid row: the whole surface on its bench, the corners of the returns too.
      for (let k = 2; k < nV; k += 2) {
        const across: SV[] = [];
        for (let i = 0; i <= nU; i += 2) across.push(sv[i * W + k]);
        if (nU % 2) across.push(sv[nU * W + k]);
        record(across, 1.7);
      }
    }
  }
  // Under a bridge the ground keeps its own shape: the road's records stop at its ends.
  const parts = (r: PlannedRoad): [number, number][] => {
    const n = r.pts.length / 2;
    return (r.bridge ? ([[0, r.bridge[0] + 1], [r.bridge[1], n]] as [number, number][]) : ([[0, n]] as [number, number][])).filter(([a, b]) => b - a >= 2);
  };
  let size = extra.length;
  for (const r of roads) if (!r.ring) for (const [a, b] of parts(r)) size += 3 + (b - a) * 3;
  const data = new Float32Array(size);
  let o = 0;
  for (const v of extra) data[o++] = v;
  for (const r of roads) {
    if (r.ring) continue;
    const g = r.gravel ? 1 : 0;
    for (const [a, b] of parts(r)) {
      data[o++] = b - a;
      data[o++] = r.w / 2 + BENCH[g];
      data[o++] = FADE[g];
      for (let k = a; k < b; k++) {
        data[o++] = r.pts[k * 2];
        data[o++] = r.y[k];
        data[o++] = r.pts[k * 2 + 1];
      }
    }
  }
  field.setSideRoads(data);
  return { roads, junctions, rings, marks, openings, field: data };
}

/** Keeps buildings and trees off the side roads and their shoulders. */
/**
 * No static prop stands on a side road's asphalt (and half a metre of its bench) or a junction
 * mouth's surface: lamps, bins, parked cars, hedges, boards (`Props.place` tests the model's
 * footprint). Not a road passing 3 m or more under or over it.
 */
export function keepPropsOff(props: Props, field: TerrainField): void {
  props.keepOff = (x, y, z) => {
    const side = field.sideRoadAt(x, z);
    return !!side && side.d < side.half - 0.8 && Math.abs(y - side.y) < 3;
  };
}

export function occupySideRoads(site: Site, plan: SideRoadPlan): void {
  // A built mouth: its whole surface and the shoulders round its returns.
  for (const r of plan.roads) {
    for (const shape of r.patch) {
      if (!shape?.grid) continue;
      const { sv, nU, nV } = shape.grid;
      for (let i = 0; i <= nU; i += 2) {
        for (let k = 1; k <= nV; k += 2) {
          const [s, v] = sv[i * (nV + 1) + k];
          const [x, , z] = shape.frame.world(s, v * shape.side);
          site.occupy(x, z, 0, 4, 4, 1.2);
        }
      }
    }
  }
  // A roundabout: ring and island, nothing built or grown on it but its own planting.
  for (const ring of plan.rings) {
    const d = (ringOuter(ring) + SHOULDER + SKIRT_OUT) * 2;
    site.occupy(ring.x, ring.z, 0, d, d, 1.2);
  }
  for (const r of plan.roads) {
    const p = r.pts;
    const width = r.w + (r.gravel ? 1.2 : 2 * (SHOULDER + SKIRT_OUT) + 1.2);
    for (let k = 2; k < p.length; k += 4) {
      const ax = p[k - 2];
      const az = p[k - 1];
      const b = Math.min(k + 2, p.length - 2);
      const bx = p[b];
      const bz = p[b + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.5) continue;
      const yaw = Math.atan2(-(bz - az), bx - ax);
      // +x of the box along the road: occupy() takes depth along its local x.
      site.occupy((ax + bx) / 2, (az + bz) / 2, yaw, len + 1, width, 1.2);
    }
  }
}

/** True when a side road joins the ridden road within `reach` metres of sample `idx`, on `side` (0: either). */
export function nearSideJunction(plan: SideRoadPlan | null, idx: number, side: number, reach: number): boolean {
  if (!plan) return false;
  for (const j of plan.junctions) {
    if ((side === 0 || j.side === side) && Math.abs(j.idx - idx) * ROUTE_DS <= reach + j.half) return true;
  }
  return false;
}

let shared: THREE.Material | null = null;
function sideRoadMaterial(): THREE.Material {
  if (!shared) {
    shared = keepShared(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.4, ...SIDE_DEPTH }),
    );
  }
  return shared;
}

export interface SideRoadMeshes {
  group: THREE.Group;
  update(eye: THREE.Vector3): void;
}

/** One cross-section of a side road. */
export interface SideRow {
  x: number;
  z: number;
  /** Unit vector to the right of the road's direction. */
  nx: number;
  nz: number;
  /** Surface height; width of the surface left and right of the centre (flare included); shoulder width (narrowing to 0 at a mouth). */
  y: number;
  left: number;
  right: number;
  shoulder: number;
  /** The ridden road's sample nearest, when the section reaches the mouth's zone beside it; else -1. */
  main: number;
  /**
   * A splitter island between this road and the ridden one: the offset (signed, + right) of the
   * island's far edge, at the ridden road's asphalt; 0 for none.
   */
  isle: number;
  /** Merged into the ridden road on this side (+1 right, -1 left): no shoulder there; 0 otherwise. */
  merge: number;
}

/** The roads' meshes, in map cells. Call after the ground's clearings, pads and walls are set. */
export function buildSideRoads(route: Route, field: TerrainField, plan: SideRoadPlan): SideRoadMeshes {
  const group = new THREE.Group();
  group.name = 'side-roads';
  const cells = new Map<number, { pos: number[]; col: number[]; cx: number; cz: number }>();
  const cellOf = (x: number, z: number) => {
    const i = Math.floor(x / CELL);
    const j = Math.floor(z / CELL);
    const k = i * 65536 + j;
    let c = cells.get(k);
    if (!c) cells.set(k, (c = { pos: [], col: [], cx: (i + 0.5) * CELL, cz: (j + 0.5) * CELL }));
    return c;
  };

  const main = new MainRoad(route, field);
  const leftHand = drivesLeft(route);
  const signs = new JunctionSigns(countryOf(route));
  // Where a sign may stand: off every side road and ring (and their verges), off the ridden road's.
  const all0 = new Profiled();
  for (const r of plan.roads) all0.add(r);
  // Built mouths: their outline (returns, cut, the ridden road's edge), to keep signs off.
  const outlines: number[][] = [];
  for (const r of plan.roads) {
    for (const shape of r.patch) {
      if (!shape?.grid) continue;
      const { sv, nU, nV } = shape.grid;
      const W = nV + 1;
      const ring: SV[] = [];
      for (let k = 0; k <= nV; k++) ring.push(sv[k]);
      for (let i = 1; i <= nU; i++) ring.push(sv[i * W + nV]);
      for (let k = nV - 1; k >= 0; k--) ring.push(sv[nU * W + k]);
      outlines.push(ring.flatMap(([s, v]) => {
        const p = shape.frame.world(s, v * shape.side);
        return [p[0], p[2]];
      }));
    }
  }
  const onMouth = (x: number, z: number, margin: number) => {
    for (const o of outlines) {
      let inside = false;
      let near = Infinity;
      for (let a = 0, b = o.length - 2; a < o.length; b = a, a += 2) {
        const [ax, az, bx, bz] = [o[a], o[a + 1], o[b], o[b + 1]];
        if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
        const dx = bx - ax;
        const dz = bz - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        near = Math.min(near, Math.hypot(ax + dx * t - x, az + dz * t - z));
      }
      if (inside || near < margin) return true;
    }
    return false;
  };
  const clearSpot = (x: number, z: number) =>
    Number.isNaN(all0.heightAt(x, z, null, 1.1)) && main.nearest(x, z, field.nearestRoad(x, z)?.i ?? 0).d > ROAD_HALF_WIDTH + 1 && !onMouth(x, z, 1.4);
  const onIsle = (x: number, y: number, z: number, fx: number, fz: number) => {
    if (clearSpot(x, z) || main.nearest(x, z, field.nearestRoad(x, z)?.i ?? 0).d > ROAD_HALF_WIDTH + 0.6) signs.keepRight(x, y, z, fx, fz, leftHand);
  };
  // Every road, to leave a wider road's shoulder out where a narrower one comes in.
  const all = new Profiled();
  for (const r of plan.roads) all.add(r);
  /**
   * A side road's mouth (junctionMouth.ts): the grid on the ridden road's surface and the side
   * road's profile (`MainRoad.height`, as the strip), a shoulder and bank round each kerb return
   * from the ridden road's (`roadEdgeSection`) to the side road's own, and the give-way line.
   */
  const drawMouth = (r: PlannedRoad, rows: SideRow[], e: 0 | 1) => {
    const shape = r.patch[e]!;
    const host = hostOf(main, r, e);
    const frame = shape.frame;
    const H = frame.half;
    const fromMouth = e === 0 ? rows : rows.slice().reverse();
    const cut = shape.cut;
    const top = fromMouth[cut];
    const plannedTop = sectionsOf(r.pts, r.w)[e === 0 ? cut : rows.length - 1 - cut];
    let grid = shape.grid!;
    if (Math.abs(plannedTop.left - top.left) > 1e-3 || Math.abs(plannedTop.right - top.right) > 1e-3) grid = mouthGrid(shape, fromMouth) ?? grid;
    const { sv, nU, nV } = grid;
    const W = nV + 1;
    const side = shape.side;
    const mid = host.ring ? host.ring.hint : Math.round((shape.sA + shape.sB) / 2 / ROUTE_DS);
    const hint = ((top.main >= 0 ? top.main : mid) % route.count + route.count) % route.count;
    // The strip's first piece takes its heights from the section before it along the road.
    const prev = e === 0 ? top : rows[rows.length - 2 - cut];
    const next = e === 0 ? rows[cut + 1] : top;
    const hintTop = e === 0 ? (top.main >= 0 ? top.main : next.main) : prev.main >= 0 ? prev.main : top.main;
    /** The side road's own height nearest (x, z), along its sections from the mouth to past the cut. */
    const own = (x: number, z: number) => {
      let best = Infinity;
      let y = fromMouth[0].y;
      for (let m = 0; m < Math.min(cut + 1, fromMouth.length - 1); m++) {
        const a = fromMouth[m];
        const b = fromMouth[m + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
        const d = Math.hypot(a.x + dx * t - x, a.z + dz * t - z);
        if (d < best) {
          best = d;
          y = a.y + (b.y - a.y) * t;
        }
      }
      return y;
    };
    const point = (s: number, v: number): number[] => {
      const [x, , z] = frame.world(s, v * side);
      return [x, host.height(x, z, own(x, z), hint), z];
    };
    /** The strip's own height at its first cross-section (as Strip.at). */
    const atTop = (x: number, z: number, dy = 0) => (host.ring && top.main < 0 && next.main < 0 && prev.main < 0 ? top.y : main.height(x, z, top.y, hintTop)) + dy;
    const lA = shape.edgeA < 0 ? -top.left : top.right;
    const lB = shape.edgeA < 0 ? top.right : -top.left;
    const at: number[][] = new Array(sv.length);
    for (let i = 0; i <= nU; i++) {
      for (let k = 0; k <= nV; k++) {
        if (k === nV) {
          // The cut: exactly the strip's first cross-section.
          const l = lA + ((lB - lA) * i) / nU;
          const x = top.x + top.nx * l;
          const z = top.z + top.nz * l;
          at[i * W + k] = [x, atTop(x, z), z];
        } else at[i * W + k] = point(sv[i * W + k][0], sv[i * W + k][1]);
      }
    }
    const st = new Strip(cellOf(top.x, top.z), main);
    const surface = r.gravel ? C.gravel : C.asphalt;
    for (let i = 0; i < nU; i++) {
      for (let k = 0; k < nV; k++) {
        const p00 = at[i * W + k];
        const p10 = at[(i + 1) * W + k];
        const p01 = at[i * W + k + 1];
        const p11 = at[(i + 1) * W + k + 1];
        st.up(p00, p10, p01, surface);
        st.up(p10, p11, p01, surface);
      }
    }
    // Shoulder and bank round each return: the ridden road's where it leaves its edge, the side road's at the cut.
    const shoulder = r.gravel ? 0 : top.shoulder;
    const sDrop = r.gravel ? 0 : -SHOULDER_DROP * (top.shoulder / SHOULDER);
    const sOut = r.gravel ? 0.15 : SKIRT_OUT;
    const sDown = r.gravel ? -0.2 : -SKIRT_DOWN;
    for (const [col, dir, edge, s0] of [[0, -1, shape.edgeA, shape.sA], [nU, 1, -shape.edgeA, shape.sB]] as const) {
      const [in0, out0, sk0] = host.edge(s0, side);
      const wM = Math.hypot(out0[0] - in0[0], out0[2] - in0[2]);
      const dM = out0[1] - in0[1];
      const oM = Math.hypot(sk0[0] - out0[0], sk0[2] - out0[2]);
      const kM = sk0[1] - out0[1];
      const lens = [0];
      for (let k = 2; k <= nV; k++) {
        const a = sv[col * W + k - 1];
        const b = sv[col * W + k];
        lens.push(lens[lens.length - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
      }
      const total = lens[lens.length - 1] || 1;
      let pin = at[col * W + 1];
      let pout = out0;
      let psk = sk0;
      for (let k = 2; k <= nV; k++) {
        const f = lens[k - 1] / total;
        const inner = at[col * W + k];
        let outer: number[];
        let skirt: number[];
        if (k === nV) {
          const sg = edge < 0 ? -1 : 1;
          const le = edge < 0 ? -top.left : top.right;
          const lo = le + sg * shoulder;
          const ls = lo + sg * sOut;
          const ox = top.x + top.nx * lo;
          const oz = top.z + top.nz * lo;
          const kx = top.x + top.nx * ls;
          const kz = top.z + top.nz * ls;
          outer = [ox, atTop(ox, oz, sDrop), oz];
          skirt = [kx, atTop(kx, kz, sDrop + sDown), kz];
        } else {
          const a = sv[col * W + k - 1];
          const b = sv[col * W + k + 1];
          const ds = b[0] - a[0];
          const dv = b[1] - a[1];
          const dl = Math.hypot(ds, dv) || 1;
          const os = (dir < 0 ? -dv : dv) / dl;
          const ov = (dir < 0 ? ds : -ds) / dl;
          const w = wM + (shoulder - wM) * f;
          const o = oM + (sOut - oM) * f;
          const drop = dM + (sDrop - dM) * f;
          const down = kM + (sDown - kM) * f;
          const [ss, vv] = sv[col * W + k];
          const po = frame.world(ss + os * w, (vv + ov * w) * side);
          const pk = frame.world(ss + os * (w + o), (vv + ov * (w + o)) * side);
          outer = [po[0], host.height(po[0], po[2], own(po[0], po[2]), hint) + drop, po[2]];
          skirt = [pk[0], host.height(pk[0], pk[2], own(pk[0], pk[2]), hint) + drop + down, pk[2]];
        }
        // Not over another road ending in this mouth.
        const crossed = !Number.isNaN(all.heightAt(outer[0], outer[2], r, -0.3)) || !Number.isNaN(all.heightAt(pout[0], pout[2], r, -0.3));
        if (!crossed && (shoulder > 0.01 || f < 0.99)) {
          st.up(pin, pout, inner, C.verge);
          st.up(pout, outer, inner, C.verge);
        }
        if (!crossed) {
          st.up(pout, psk, outer, C.skirt);
          st.up(psk, skirt, outer, C.skirt);
        }
        pin = inner;
        pout = outer;
        psk = skirt;
      }
    }
    // The give-way line: dashes along the ridden road's edge across the lane coming in (the
    // whole mouth on a road with no centre line), from the centre line to the kerb return.
    if (r.gravel || r.w < GIVE_WAY_MIN || leaving(r, e)) return;
    const vm = H + 0.35;
    const crossing = (pts: SV[]): number | null => {
      for (let k = 0; k + 1 < pts.length; k++) {
        const [s0, v0] = pts[k];
        const [s1, v1] = pts[k + 1];
        if ((v0 <= vm && v1 > vm) || (k === 0 && v0 > vm && v1 > v0 + 0.05)) return s0 + ((s1 - s0) * (vm - v0)) / (v1 - v0);
      }
      return null;
    };
    const centre: SV[] = [];
    let g: SV = sv[Math.round(nU / 2) * W];
    for (let m = 0; m <= cut; m++) {
      const q = frame.local(fromMouth[m].x, fromMouth[m].z, g[0], g[1] * side);
      g = [q[0], q[1] * side];
      centre.push(g);
    }
    const sc = crossing(centre);
    const sa = crossing(sv.slice(1, W));
    const sb = crossing(sv.slice(nU * W + 1, nU * W + W));
    if (sc === null || sa === null || sb === null) return;
    const a0 = sa + 0.15;
    const b0 = sb - 0.15;
    // Heading in is from the second section to the first; the lane coming in is on its right
    // (left where they drive on the left).
    const hx = fromMouth[0].x - fromMouth[1].x;
    const hz = fromMouth[0].z - fromMouth[1].z;
    const pa = frame.world(a0, vm * side);
    const pc = frame.world(sc, vm * side);
    const aRight = (pa[0] - pc[0]) * -hz + (pa[2] - pc[2]) * hx > 0;
    const laneOnA = aRight !== leftHand;
    const [l0, l1] = r.w >= 5.5 ? (laneOnA ? [a0, sc - 0.1] : [sc + 0.1, b0]) : [a0, b0];
    for (let l = l0; l < l1 - 0.2; l += 0.9) {
      const m = Math.min(l + 0.6, l1);
      const q = [point(l, H + 0.2), point(m, H + 0.2), point(l, H + 0.5), point(m, H + 0.5)];
      for (const p of q) p[1] += LINE_LIFT;
      st.up(q[0], q[1], q[2], C.line);
      st.up(q[1], q[3], q[2], C.line);
    }
  };
  for (const r of plan.roads) {
    if (r.ring) continue;
    const rows = sideRoadRows(field, r);
    for (const row of rows) {
      // Which sections reach the mouth's zone beside the ridden road (and the sample nearest).
      const reach = Math.max(row.left, row.right) + row.shoulder + SKIRT_OUT;
      const n = field.nearestRoad(row.x, row.z);
      row.main = n && n.d < MOUTH_FAR + reach + ISLE_MAX ? n.i : -1;
    }
    const c = cellOf(r.pts[0], r.pts[1]);
    const strip = new Strip(c, main);
    strip.under = r.under;
    // A mouth built as one surface covers the sections up to its cut: the strip starts there,
    // its first piece cut across as the mouth's top is.
    const first = r.patch[0] ? r.patch[0].cut + 1 : 1;
    const last = r.patch[1] ? rows.length - 1 - r.patch[1].cut : rows.length - 1;
    for (let k = first; k <= last; k++) {
      const a = rows[k - 1];
      const b = rows[k];
      strip.cell = cellOf((a.x + b.x) / 2, (a.z + b.z) / 2);
      const quad = (la: number, lb: number, ya0: number, yb0: number, la1: number, lb1: number, ya1: number, yb1: number, col: THREE.Color, t1 = 1, t0 = 0) =>
        strip.quad(a, b, la, lb, ya0, yb0, la1, lb1, ya1, yb1, col, t0, t1);
      const surface = r.gravel ? C.gravel : k % 7 ? C.asphalt : C.asphaltAlt;
      const across = k === first && r.patch[0] ? r.patch[0].nU : k === last && r.patch[1] ? r.patch[1].nU : 0;
      strip.quad(a, b, -a.left, a.right, 0, 0, -b.left, b.right, 0, 0, surface, 0, 1, across);
      if (r.gravel) {
        // A low edge in the track's own colour, so the strip never shows its side over a dip.
        quad(-a.left - 0.15, -a.left, -0.2, 0, -b.left - 0.15, -b.left, -0.2, 0, C.gravelEdge);
        quad(a.right, a.right + 0.15, 0, -0.2, b.right, b.right + 0.15, 0, -0.2, C.gravelEdge);
        continue;
      }
      // A splitter island between this road and the ridden one where they run close side by side.
      const isle = a.isle && b.isle && Math.sign(a.isle) === Math.sign(b.isle) ? Math.sign(a.isle) : 0;
      if (isle) islandStrip(strip, a, b, isle, !rows[k - 2]?.isle, !rows[k + 1]?.isle, onIsle);
      const ad = -SHOULDER_DROP * (a.shoulder / SHOULDER);
      const bd = -SHOULDER_DROP * (b.shoulder / SHOULDER);
      for (const side of [-1, 1]) {
        if (side === Math.sign(a.isle) || side === Math.sign(b.isle) || side === a.merge || side === b.merge) continue;
        const ah = side < 0 ? a.left : a.right;
        const bh = side < 0 ? b.left : b.right;
        const as = ah + a.shoulder;
        const bs = bh + b.shoulder;
        // Another road's surface on this shoulder: the two meet asphalt to asphalt there.
        const mo = side * (ah + SHOULDER * 0.5);
        const mb = side * (bh + SHOULDER * 0.5);
        if (!Number.isNaN(all.heightAt(a.x + a.nx * mo, a.z + a.nz * mo, r, -0.3))) continue;
        if (!Number.isNaN(all.heightAt(b.x + b.nx * mb, b.z + b.nz * mb, r, -0.3))) continue;
        if (side < 0) {
          quad(-as, -ah, ad, 0, -bs, -bh, bd, 0, C.verge);
          quad(-as - SKIRT_OUT, -as, ad - SKIRT_DOWN, ad, -bs - SKIRT_OUT, -bs, bd - SKIRT_DOWN, bd, C.skirt);
        } else {
          quad(ah, as, 0, ad, bh, bs, 0, bd, C.verge);
          quad(as, as + SKIRT_OUT, ad, ad - SKIRT_DOWN, bs, bs + SKIRT_OUT, bd, bd - SKIRT_DOWN, C.skirt);
        }
      }
      // Lines on the wider roads, as on the ridden one: a dashed centre line (3 m in 9 m) from
      // 5.5 m, edge lines from 6.5 m. Not in a mouth.
      if (a.shoulder < SHOULDER * 0.99 || b.shoulder < SHOULDER * 0.99) continue;
      const lift = LINE_LIFT;
      if (r.w >= 5.5 && k % 3 === 1) {
        const L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        quad(-0.07, 0.07, lift, lift, -0.07, 0.07, lift, lift, C.line, Math.min(1, 3 / L));
      }
      if (r.w >= 6.5) {
        quad(-a.left + 0.13, -a.left + 0.25, lift, lift, -b.left + 0.13, -b.left + 0.25, lift, lift, C.line);
        quad(a.right - 0.25, a.right - 0.13, lift, lift, b.right - 0.25, b.right - 0.13, lift, lift, C.line);
      }
    }
    // A give-way line across each mouth of a road (not a lane or a drive), at the edge of the
    // road it meets: across the lane coming in where it has a centre line, else right across.
    for (const e of [0, 1] as const) if (r.patch[e]) drawMouth(r, rows, e);
    if (r.w >= GIVE_WAY_MIN) {
      for (const e of [0, 1] as const) {
        // No give-way where the road tapers in alongside, or one way away from the junction.
        if (!r.mouth[e] || rows.length < 4 || r.taper[e] || leaving(r, e)) continue;
        const [a, b] = e === 0 ? [rows[1], rows[2]] : [rows[rows.length - 3], rows[rows.length - 2]];
        strip.cell = cellOf(a.x, a.z);
        const L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const [t0, t1] = e === 0 ? [0.1 / L, 0.4 / L] : [1 - 0.4 / L, 1 - 0.1 / L];
        if (t1 > 1 || t0 < 0) continue;
        const half = r.w / 2 - 0.15;
        // Heading in: along the rows at the far end, against them at the first. The lane coming
        // in is on the right of that (left where they drive on the left).
        const right = (e === 1) !== leftHand;
        const [l0, l1] = r.w >= 5.5 ? (right ? [0.1, half] : [-half, -0.1]) : [-half, half];
        // A built mouth has its line at the ridden road's edge (drawMouth).
        for (let l = l0; l < l1 - 0.2 && !r.patch[e]; l += 0.9) {
          const m = Math.min(l + 0.5, l1);
          strip.quad(a, b, l, m, LINE_LIFT, LINE_LIFT, l, m, LINE_LIFT, LINE_LIFT, C.line, t0, t1);
        }
        // Its sign, a section back (back from a built mouth's cut), beside the lane coming in, facing the traffic in it.
        const backAt = r.patch[e] ? r.patch[e]!.cut + 1 : 3;
        const back = e === 0 ? rows[backAt] : rows[rows.length - 1 - backAt];
        if (back) {
          const side = right ? 1 : -1;
          const off = side * ((side > 0 ? back.right : back.left) + back.shoulder + 0.6);
          const x = back.x + back.nx * off;
          const z = back.z + back.nz * off;
          // Heading in is along the rows at the far end: the sign faces back along them.
          const fx = (e === 1 ? -1 : 1) * back.nz;
          const fz = (e === 1 ? -1 : 1) * -back.nx;
          // Stop where a driver coming out sees little of the ridden road (a bend or a crest near).
          if (clearSpot(x, z)) {
            const end = e === 0 ? rows[1] : rows[rows.length - 2];
            const at = end ? joinAt(route, field, end.x, end.z) : null;
            if (at && shortView(route, at.idx * ROUTE_DS)) signs.stop(x, field.surfaceHeight(x, z), z, fx, fz);
            else signs.giveWay(x, field.surfaceHeight(x, z), z, fx, fz);
          }
        }
        // A board on the ridden road before a junction with a bigger road, both ways.
        if (r.join[e] && r.w >= DIRECTION_MIN) {
          const end = e === 0 ? rows[1] : rows[rows.length - 2];
          const at = joinAt(route, field, end.x, end.z);
          if (at) directionBoards(route, field, signs, clearSpot, at.idx, at.side, leftHand);
        }
      }
    }
  }
  // Roundabouts: ring, apron, island; signs on the way in and on the island.
  for (const ring of plan.rings) {
    roundaboutSigns(route, field, plan, ring, signs, clearSpot, leftHand, (x, z) => main.height(x, z, ringHeight(ring, x, z), ring.hint));
    const road = plan.roads.find((r) => r.ring === ring)!;
    const c = cellOf(ring.x, ring.z);
    const dMain = (x: number, z: number) => main.nearest(x, z, ring.hint).d;
    const rf = ringFrame(ring);
    drawRing(ring, {
      height: (x, z) => main.height(x, z, ringHeight(ring, x, z), ring.hint),
      dMain,
      // Open where a road comes in: its own width, a built mouth's whole stretch, the ridden road.
      open: (x, z) =>
        !Number.isNaN(all.heightAt(x, z, road, -0.3)) || dMain(x, z) < ROAD_HALF_WIDTH + 1.6 || ring.openings.some(([a, b]) => onArc(rf, x, z, a, b)),
      tri: (p0, p1, p2, col) => {
        for (const v of [p0, p1, p2]) {
          c.pos.push(v[0] - c.cx, v[1], v[2] - c.cz);
          c.col.push(col.r, col.g, col.b);
        }
      },
    });
  }

  const material = sideRoadMaterial();
  const meshes: THREE.Mesh[] = [];
  for (const c of cells.values()) {
    if (!c.pos.length) continue;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(c.col, 3));
    geom.computeVertexNormals();
    geom.computeBoundingSphere();
    const mesh = new THREE.Mesh(geom, material);
    mesh.position.set(c.cx, 0, c.cz);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
    meshes.push(mesh);
  }
  const signMeshes = signs.build();
  group.add(signMeshes.group);
  const r2 = RANGE * RANGE;
  return {
    group,
    update(eye) {
      for (let i = 0; i < meshes.length; i++) {
        const m = meshes[i];
        const dx = m.position.x - eye.x;
        const dz = m.position.z - eye.z;
        m.visible = dx * dx + dz * dz < r2;
      }
      signMeshes.update(eye);
    },
  };
}

/** Side roads this wide or wider (classified roads) get a direction board before their junction. */
const DIRECTION_MIN = 6;
/** How far before a junction or a roundabout its sign stands on the ridden road, metres. */
const BOARD_BEFORE = 50;
const ROUNDABOUT_BEFORE = 30;

function countryOf(route: Route): string {
  try {
    return routeCountry(route.def.id);
  } catch {
    return '';
  }
}

/** The ridden road's direction at sample i (unit x, z). */
function forwardAt(route: Route, i: number): [number, number] {
  const j = Math.min(route.count - 1, i + 1);
  const k = Math.max(0, j - 1);
  const fx = route.x[j] - route.x[k];
  const fz = route.z[j] - route.z[k];
  const l = Math.hypot(fx, fz) || 1;
  return [fx / l, fz / l];
}

/**
 * A sign beside the ridden road at sample i on the traveller's near side (`dir` +1 riding the
 * route's way, -1 the other), facing that traveller: where it is clear, and not on a structure.
 */
function besideRoad(route: Route, field: TerrainField, clearSpot: (x: number, z: number) => boolean, i: number, dir: number, leftHand: boolean, off: number): { x: number; y: number; z: number; fx: number; fz: number } | null {
  if (i < 0 || i >= route.count || route.work?.[i]) return null;
  const [rx, rz] = rightVector(route, i);
  const [fx, fz] = forwardAt(route, i);
  const side = (leftHand ? -1 : 1) * dir;
  const x = route.x[i] + rx * side * off;
  const z = route.z[i] + rz * side * off;
  if (!clearSpot(x, z)) return null;
  return { x, y: field.surfaceHeight(x, z), z, fx: -fx * dir, fz: -fz * dir };
}

function directionBoards(route: Route, field: TerrainField, signs: JunctionSigns, clearSpot: (x: number, z: number) => boolean, idx: number, side: number, leftHand: boolean): void {
  const n = Math.round(BOARD_BEFORE / ROUTE_DS);
  for (const dir of [1, -1]) {
    const s = besideRoad(route, field, clearSpot, idx - n * dir, dir, leftHand, ROAD_HALF_WIDTH + 1.6);
    // The arrow points to the junction's side as this traveller sees it.
    if (s) signs.direction(s.x, s.y, s.z, s.fx, s.fz, side * dir);
  }
}

/** Roundabout signs: a warning on the ridden road before it each way, chevron boards on its island. */
function roundaboutSigns(
  route: Route,
  field: TerrainField,
  plan: SideRoadPlan,
  ring: PlannedRing,
  signs: JunctionSigns,
  clearSpot: (x: number, z: number) => boolean,
  leftHand: boolean,
  height: (x: number, z: number) => number,
): void {
  const n = Math.round(ROUNDABOUT_BEFORE / ROUTE_DS);
  const ways: [number, number][] = [];
  for (const [a, b] of ring.spans) {
    for (const [i, dir] of [[a - n, 1], [b + n, -1]] as const) {
      const s = besideRoad(route, field, clearSpot, i, dir, leftHand, ROAD_HALF_WIDTH + 1.4);
      if (s) signs.roundabout(s.x, s.y, s.z, s.fx, s.fz, leftHand);
    }
    for (const i of [a - 3, b + 3]) if (i >= 0 && i < route.count) ways.push([route.x[i], route.z[i]]);
  }
  if (ring.island < 2) return;
  // Every road coming in: the side roads that end at its ring, and the ridden road.
  for (const r of plan.roads) {
    if (r.ring) continue;
    for (const e of [0, 1] as const) {
      if (!r.mouth[e] || r.join[e]) continue;
      const k = e === 0 ? 0 : r.pts.length / 2 - 1;
      const x = r.pts[k * 2];
      const z = r.pts[k * 2 + 1];
      if (Math.abs(Math.hypot(x - ring.x, z - ring.z) - ringOuter(ring)) < 2) ways.push([x, z]);
    }
  }
  for (const [x, z] of ways) {
    const ux = x - ring.x;
    const uz = z - ring.z;
    const ul = Math.hypot(ux, uz) || 1;
    const px = ring.x + (ux / ul) * (ring.island - 0.5);
    const pz = ring.z + (uz / ul) * (ring.island - 0.5);
    signs.chevrons(px, height(px, pz) + 0.07, pz, ux / ul, uz / ul, leftHand);
  }
}

/**
 * The cross-sections of one road: its planned height, never under the drawn ground (a triangle
 * that still pokes up lifts the section, flat across, and its neighbours), and at a junction with
 * the ridden road the mouth flared and carried TUCK metres on in under its asphalt.
 */
export function sideRoadRows(field: TerrainField, r: PlannedRoad): SideRow[] {
  const g = r.gravel ? 1 : 0;
  const p = r.pts;
  const n = p.length / 2;
  const along = new Float64Array(n);
  for (let k = 1; k < n; k++) along[k] = along[k - 1] + Math.hypot(p[k * 2] - p[k * 2 - 2], p[k * 2 + 1] - p[k * 2 - 1]);
  const total = along[n - 1];
  // A mouth built as one surface (junctionMouth.ts) takes the end's sections as they are.
  const flared = [r.mouth[0] && !r.patch[0] && !r.taper[0], r.mouth[1] && !r.patch[1] && !r.taper[1]];
  const rows: SideRow[] = [];
  const poke = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const a = Math.max(0, k - 1);
    const b = Math.min(n - 1, k + 1);
    let tx = p[b * 2] - p[a * 2];
    let tz = p[b * 2 + 1] - p[a * 2 + 1];
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    const x = p[k * 2];
    const z = p[k * 2 + 1];
    let toMouth = Infinity;
    if (flared[0]) toMouth = along[k];
    if (flared[1]) toMouth = Math.min(toMouth, total - along[k]);
    const m = Math.min(1, toMouth / FLARE_LEN);
    const flare = FLARE[g] * (1 - m) * (1 - m);
    const half = r.w / 2 + flare;
    // A side turned away from the ridden road (a road merging at a shallow angle) gets no flare:
    // it would spread over the grass. Facing it, or square to it, the corner is rounded out.
    let fl = 1;
    let fr = 1;
    if (flare > 0) {
      const e = flared[0] && (!flared[1] || along[k] <= total - along[k]) ? 0 : 1;
      const facing = -tz * r.toward[e * 2] + tx * r.toward[e * 2 + 1];
      fr = 1 - smoothstep(0.3, 0.8, -facing);
      fl = 1 - smoothstep(0.3, 0.8, facing);
    }
    const shoulder = g ? 0 : SHOULDER * Math.min(1, toMouth / 4);
    const y = r.y[k];
    // How far the drawn ground pokes up through the middle of the asphalt. Not the edges: where
    // a higher road or a bank runs alongside, its slope over this road's edge is a bank against
    // the verge. Not at the mouth: the ridden road's own bench is under it.
    if (toMouth > 3) {
      for (const o of [-half * 0.5, 0, half * 0.5]) {
        const gy = field.surfaceHeight(x - tz * o, z + tx * o) + 0.03;
        if (gy - y > poke[k]) poke[k] = gy - y;
      }
    }
    const row: SideRow = { x, z, nx: -tz, nz: tx, y, left: r.w / 2 + flare * fl, right: r.w / 2 + flare * fr, shoulder, main: -1, isle: r.isle[k], merge: r.merge[k] };
    if (row.merge > 0) row.right = Math.max(row.right, r.mergeTo[k]);
    else if (row.merge < 0) row.left = Math.max(row.left, r.mergeTo[k]);
    // An island needs room past this section's edge (a flared end can reach over it).
    if (row.isle && Math.abs(row.isle) < (row.isle > 0 ? row.right : row.left) + 0.5) row.isle = 0;
    rows.push(row);
  }
  // Lift where it pokes through, eased in and out over a few sections so it is a rise, not a step.
  const lift = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    if (poke[k] <= 0) continue;
    for (let j = Math.max(0, k - 3); j <= Math.min(n - 1, k + 3); j++) {
      const f = 1 - Math.abs(j - k) / 4;
      lift[j] = Math.max(lift[j], poke[k] * f * f * (3 - 2 * f));
    }
  }
  for (let k = 0; k < n; k++) rows[k].y += lift[k];
  unfold(rows, g ? 0.15 : SKIRT_OUT);
  // Carry each mouth on in under the ridden road, so no gap shows at its edge.
  for (const e of [0, 1] as const) {
    if (!flared[e] || rows.length < 2) continue;
    const end = e === 0 ? rows[0] : rows[rows.length - 1];
    // Straight toward the ridden road's centre, whatever angle the road comes in at.
    const tuck: SideRow = { ...end, x: end.x + r.toward[e * 2] * TUCK, z: end.z + r.toward[e * 2 + 1] * TUCK, y: end.y - 0.01 };
    if (e === 0) rows.unshift(tuck);
    else rows.push(tuck);
  }
  return rows;
}

/**
 * On the inside of a bend tighter than the road is wide (a flared mouth turning, a hairpin of a
 * mountain lane) two sections' edges cross and the strip folds over itself: a dark flap. Each
 * side is drawn in, both sections at once, until its edge moves forward from one section to the
 * next. Like road.ts asphaltReach for the ridden road.
 */
function unfold(rows: SideRow[], skirt: number): void {
  for (let pass = 0; pass < 8; pass++) {
    let folded = false;
    for (let k = 1; k < rows.length; k++) {
      const a = rows[k - 1];
      const b = rows[k];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 1e-3) continue;
      for (const side of [-1, 1]) {
        const oa = (side < 0 ? a.left : a.right) + a.shoulder + skirt;
        const ob = (side < 0 ? b.left : b.right) + b.shoulder + skirt;
        // How far the outer edge moves along the road from a to b.
        const ex = dx + side * (b.nx * ob - a.nx * oa);
        const ez = dz + side * (b.nz * ob - a.nz * oa);
        if ((ex * dx + ez * dz) / len >= 0.25 * len) continue;
        folded = true;
        for (const r of [a, b]) {
          if (side < 0) r.left = Math.max(0.6, r.left * 0.8);
          else r.right = Math.max(0.6, r.right * 0.8);
          r.shoulder *= 0.8;
        }
      }
    }
    if (!folded) break;
  }
}

/** Cell size of a mouth's mesh beside the ridden road, metres. */
const MOUTH_CELL = 1;

/**
 * The ridden road's surface near a side road's mouth: nearest point and its height, searched over
 * the samples round a hint (no hash lookup per vertex).
 */
/**
 * What a built mouth opens off: the ridden road or a roundabout's ring. Its surface height at a
 * point, eased to the side road's own height `own` away from it, and its edge, shoulder and earth
 * edge at s along it (where a kerb return's verge starts).
 */
interface MouthHost {
  ring: PlannedRing | null;
  height(x: number, z: number, own: number, hint: number): number;
  edge(s: number, side: number): [number[], number[], number[]];
}

function hostOf(main: MainRoad, r: PlannedRoad, e: 0 | 1): MouthHost {
  const ring = r.patchRing[e];
  if (!ring) return { ring: null, height: (x, z, own, hint) => main.height(x, z, own, hint), edge: (s, side) => roadEdgeSection(main.route, s, side) };
  const frame = r.patch[e]!.frame;
  // The ring as drawn (drawRing's height): its plane, on the ridden road's surface near it.
  const surface = (x: number, z: number) => main.height(x, z, ringHeight(ring, x, z), ring.hint);
  const half = ring.w / 2;
  return {
    ring,
    height: (x, z, own) => {
      const base = surface(x, z) - 0.005;
      const d = Math.hypot(x - ring.x, z - ring.z) - ring.r;
      return base + (own - base) * smoothstep(half + 0.4, half + 0.4 + (MOUTH_FAR - MOUTH_NEAR), d);
    },
    edge: (s) => {
      const p = (lat: number, dy: number) => {
        const [x, , z] = frame.world(s, lat);
        return [x, surface(x, z) + dy, z];
      };
      return [p(half, 0), p(half + SHOULDER, -SHOULDER_DROP), p(half + SHOULDER + SKIRT_OUT, -SHOULDER_DROP - SKIRT_DOWN)];
    },
  };
}

function xzOf(frame: MouthFrame, s: number): [number, number] {
  const [x, , z] = frame.world(s, frame.half);
  return [x, z];
}

const ringFrames = new WeakMap<PlannedRing, RingFrame>();
/** A roundabout's frame for its mouths (one per ring). */
function ringFrame(ring: PlannedRing): RingFrame {
  let f = ringFrames.get(ring);
  if (!f) ringFrames.set(ring, (f = new RingFrame(ring.x, ring.z, ring.r, ring.w)));
  return f;
}

/** Is s (metres along a ring's frame) inside [a, b], round the ring either way. */
function onArc(frame: RingFrame, x: number, z: number, a: number, b: number): boolean {
  const s = frame.local(x, z, (a + b) / 2)[0];
  return s >= a && s <= b;
}

/** Cosine of the turn past which the road counts as a bend (8°). */
const BEND_COS = 0.9903;

class MainRoad {
  private readonly frame: RoadFrame;
  constructor(
    readonly route: Route,
    private readonly field: TerrainField,
  ) {
    this.frame = new RoadFrame(route);
  }

  /**
   * A side road's height `own` at (x, z), eased onto the ridden road's surface near it: within
   * MOUTH_NEAR of its centre line the drawn asphalt's own plane (road.ts roadPoint, 5 mm under),
   * back to `own` by MOUTH_FAR. On a structure only within 1.5 m of it (mouthHeight).
   */
  height(x: number, z: number, own: number, hint: number): number {
    const n = this.nearest(x, z, hint);
    if (n.i < 0 || n.d >= MOUTH_FAR) return own;
    const base = roadPoint(this.route, n.s, 0)[1] - 0.005;
    if (this.route.work?.[n.i] && Math.abs(own - base) > 1.5) return own;
    const y = base + (own - base) * smoothstep(MOUTH_NEAR, MOUTH_FAR, n.d);
    if (n.d < 1 || n.d > ROAD_HALF_WIDTH || (n.d < 3 && !this.bends(n.i))) return y;
    // In a bend (and at the edge of any road that is not dead straight) the asphalt drawn here belongs to a metre mark further on, at another height: stay
    // under that. (The way back down a real road is not drawn: the way up is what lies there.)
    const up = this.route.retraceOf?.[n.i] ?? -1;
    const [s, lat] = up >= 0 ? this.frame.local(x, z, up * ROUTE_DS, -n.lat) : this.frame.local(x, z, n.s, n.lat);
    const p = roadPoint(this.route, s, lat);
    return Math.abs(lat) <= ROAD_HALF_WIDTH + 0.01 && Math.hypot(p[0] - x, p[2] - z) < 0.01 ? Math.min(y, p[1] - 0.005) : y;
  }

  /** The ridden road turns more than 8° within 8 m of sample `i`. */
  private bends(i: number): boolean {
    const r = this.route;
    const at = (o: number) => (i + o + r.count) % r.count;
    const [a, b, c, d] = [at(-4), at(-2), at(2), at(4)];
    const straight = (p: number, q: number) => r.tx[p] * r.tx[q] + r.tz[p] * r.tz[q] > BEND_COS;
    return !(straight(a, b) && straight(b, c) && straight(c, d) && straight(a, d));
  }

  /** The ridden road's centre line nearest (x, z): distance, height of its samples there, sample, point. */
  nearest(x: number, z: number, hint: number): { d: number; elev: number; i: number; px: number; pz: number; s: number; lat: number } {
    const near = this.search(x, z, hint);
    // Off its asphalt near the hint: the road may come back closer elsewhere (round a
    // roundabout, a bend further on), so ask the field too, and search again from there.
    if (near.d > ROAD_HALF_WIDTH) {
      const f = this.field.nearestRoad(x, z);
      if (f && f.d < near.d - 1e-6) {
        const again = this.search(x, z, f.i);
        if (again.d < near.d) return again;
      }
    }
    return near;
  }

  private search(x: number, z: number, hint: number): { d: number; elev: number; i: number; px: number; pz: number; s: number; lat: number } {
    const r = this.route;
    const n = r.count;
    let bestD = Infinity;
    let bestE = 0;
    let bestI = -1;
    let bestT = 0;
    let px = x;
    let pz = z;
    // Round the hint, recentred on the best so far until it stops at an end of the window (a
    // long arc round a roundabout runs past any fixed window).
    let centre = hint;
    for (let round = 0; round < 12; round++) {
      let moved = false;
      for (let o = -10; o < 10; o++) {
        const i = (centre + o + n) % n;
        const j = (i + 1) % n;
        const vx = r.x[j] - r.x[i];
        const vz = r.z[j] - r.z[i];
        const l2 = vx * vx + vz * vz;
        if (l2 < 1e-6 || l2 > 100) continue;
        const t = Math.max(0, Math.min(1, ((x - r.x[i]) * vx + (z - r.z[i]) * vz) / l2));
        const d = Math.hypot(r.x[i] + vx * t - x, r.z[i] + vz * t - z);
        if (d < bestD - 1e-9) {
          bestD = d;
          bestE = r.y[i] + (r.y[j] - r.y[i]) * t;
          bestI = i;
          bestT = t;
          px = r.x[i] + vx * t;
          pz = r.z[i] + vz * t;
          moved = o <= -9 || o >= 8;
        }
      }
      if (!moved) break;
      centre = bestI;
    }
    if (bestI < 0) return { d: Infinity, elev: 0, i: -1, px: x, pz: z, s: 0, lat: 0 };
    const [rx, rz] = rightVector(r, bestI);
    const lat = (x - px) * rx + (z - pz) * rz >= 0 ? bestD : -bestD;
    return { d: bestD, elev: bestE, i: bestI, px, pz, s: (bestI + bestT) * ROUTE_DS, lat };
  }
}

/**
 * Strips of a side road between two of its sections, into one map cell's buffers. Near the
 * ridden road each strip is cut into ~1 m cells, every corner on the ridden road's own surface
 * (`mouthHeight`), so a mouth follows its grade and never comes up through its asphalt.
 */
class Strip {
  /** Drawn this far under near the ridden road (PlannedRoad.under). */
  under = 0;
  constructor(
    public cell: { pos: number[]; col: number[]; cx: number; cz: number },
    private readonly main: MainRoad,
  ) {}

  /** The point at offset l (+ right) and dy over the surface, the share t of the way from a to b. */
  at(a: SideRow, b: SideRow, t: number, l: number, dy: number): number[] {
    const x = a.x + a.nx * l + (b.x + b.nx * l - a.x - a.nx * l) * t;
    const z = a.z + a.nz * l + (b.z + b.nz * l - a.z - a.nz * l) * t;
    const base = a.y + (b.y - a.y) * t;
    const near = a.main >= 0 || b.main >= 0;
    return [x, (near ? this.main.height(x, z, base, a.main >= 0 ? a.main : b.main) - this.under : base) + dy, z];
  }

  /**
   * From offset la to lb (left to right) at heights ya/yb over row a, to la1..lb1 over row b,
   * over the share t0..t1 of the way (a dash, a line across). With la = lb it is a face standing
   * up: facing left when it rises from a to b (yb > ya), right when it falls.
   */
  quad(a: SideRow, b: SideRow, la: number, lb: number, ya0: number, yb0: number, la1: number, lb1: number, ya1: number, yb1: number, col: THREE.Color, t0 = 0, t1 = 1, across = 0): void {
    const near = a.main >= 0 || b.main >= 0;
    const nu = across || (near ? Math.max(1, Math.ceil(Math.max(lb - la, lb1 - la1) / MOUTH_CELL)) : 1);
    const nv = near ? Math.max(1, Math.ceil((Math.hypot(b.x - a.x, b.z - a.z) * (t1 - t0)) / MOUTH_CELL)) : 1;
    const corner = (u: number, v: number): number[] => {
      const t = t0 + (t1 - t0) * v;
      // Offsets and lifts across the strip, eased from row a's to row b's over the full span.
      const s = (t - t0) / (t1 - t0 || 1);
      const lA = la + (lb - la) * u;
      const lB = la1 + (lb1 - la1) * u;
      const dyA = ya0 + (yb0 - ya0) * u;
      const dyB = ya1 + (yb1 - ya1) * u;
      return this.at(a, b, t, lA + (lB - lA) * s, dyA + (dyB - dyA) * s);
    };
    let prev: number[][] = [];
    for (let j = 0; j <= nv; j++) {
      const line: number[][] = [];
      for (let i = 0; i <= nu; i++) line.push(corner(i / nu, j / nv));
      if (j > 0) {
        for (let i = 0; i < nu; i++) {
          // Right is (nx, nz) = (-tz, tx): going a → b with l growing to the right, p0 p1 p2 faces up.
          this.tri(prev[i], prev[i + 1], line[i], col);
          this.tri(prev[i + 1], line[i + 1], line[i], col);
        }
      }
      prev = line;
    }
  }

  /** A triangle turned to face up (for the mouths, whose grid runs either way round). */
  up(p0: number[], p1: number[], p2: number[], col: THREE.Color): void {
    const y = (p1[2] - p0[2]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[2] - p0[2]);
    if (y >= 0) this.tri(p0, p1, p2, col);
    else this.tri(p0, p2, p1, col);
  }

  tri(p0: number[], p1: number[], p2: number[], col: THREE.Color): void {
    const c = this.cell;
    for (const v of [p0, p1, p2]) {
      c.pos.push(v[0] - c.cx, v[1], v[2] - c.cz);
      c.col.push(col.r, col.g, col.b);
    }
  }
}

/**
 * Whether a section runs beside the ridden road with room for a splitter island between them:
 * the signed offset of the island's far edge (at the ridden road's asphalt), or 0.
 */
function isleBeside(main: MainRoad, route: Route, row: SideRow): number {
  const n = main.nearest(row.x, row.z, row.main);
  if (n.i < 0 || route.work?.[n.i]) return 0;
  const j = (n.i + 1) % route.count;
  const mx = route.x[j] - route.x[n.i];
  const mz = route.z[j] - route.z[n.i];
  const ml = Math.hypot(mx, mz) || 1;
  // The section's direction is (nz, -nx).
  if (Math.abs((row.nz * mx - row.nx * mz) / ml) < ISLE_PARALLEL) return 0;
  const side = (n.px - row.x) * row.nx + (n.pz - row.z) * row.nz >= 0 ? 1 : -1;
  const gap = n.d - (side > 0 ? row.right : row.left) - ROAD_HALF_WIDTH;
  if (gap > ISLE_MAX) return 0;
  // Only beside it at the same level (not a road under a wall or over a bank).
  if (Math.abs(n.elev + 0.02 - row.y) > 0.6) return 0;
  if (gap < ISLE_MIN) {
    // Too close for an island: the two are one carriageway. This one's asphalt runs on in under
    // the ridden road's edge (no shoulder between them), like a lane opening off it.
    const reach = Math.max(0.6, n.d - ROAD_HALF_WIDTH + MERGE_TUCK);
    if (side > 0) row.right = Math.max(row.right, reach);
    else row.left = Math.max(row.left, reach);
    row.merge = side;
    return 0;
  }
  // Its kerb at the asphalt's edge (the ridden road's shoulder is opened there), a hair off it.
  return side * (n.d - ROAD_HALF_WIDTH - 0.12);
}

/** A one-way road whose traffic leaves the ridden road at end `e` (no give-way there). */
function leaving(r: PlannedRoad, e: 0 | 1): boolean {
  return (e === 0 && r.oneway > 0) || (e === 1 && r.oneway < 0);
}

/**
 * Where a paved side road runs beside the ridden road (isleBeside, per point at the plan's
 * height): islands and merges on the road, and over those stretches the ridden road's shoulder
 * and bank opened (`openings`), its rails and fences kept off (`junctions`), and its edge line
 * broken where the two are one carriageway.
 */
function besideMain(main: MainRoad, route: Route, field: TerrainField, r: PlannedRoad, junctions: SideJunction[], openings: RoadOpening[], marks: Uint8Array): void {
  const sec = sectionsOf(r.pts, r.w);
  const n = sec.length;
  const at: { s: number; side: number }[] = [];
  for (let k = 0; k < n; k++) {
    const q = sec[k];
    const near = field.nearestRoad(q.x, q.z);
    if (!near || near.d > ROAD_HALF_WIDTH + r.w + ISLE_MAX + 2) continue;
    const row: SideRow = { ...q, y: r.y[k], shoulder: SHOULDER, main: near.i, isle: 0, merge: 0 };
    r.isle[k] = isleBeside(main, route, row);
    r.merge[k] = row.merge;
    if (row.merge) r.mergeTo[k] = row.merge > 0 ? row.right : row.left;
    if (r.isle[k] || row.merge) {
      const nr = main.nearest(q.x, q.z, near.i);
      at.push({ s: nr.s, side: nr.lat >= 0 ? 1 : -1 });
      if (row.merge) {
        const i = nr.i;
        for (let o = -2; o <= 2; o++) marks[(i + o + route.count) % route.count] |= nr.lat >= 0 ? MARK_RIGHT_BROKEN : MARK_LEFT_BROKEN;
      }
    }
  }
  // One opening per side and run of points (a point's section reaches STEP / 2 either way).
  at.sort((a, b) => a.side - b.side || a.s - b.s);
  for (let a = 0; a < at.length; ) {
    let b = a;
    while (b + 1 < at.length && at[b + 1].side === at[a].side && at[b + 1].s - at[b].s < STEP * 1.6) b++;
    const s0 = at[a].s - STEP * 0.6;
    const s1 = at[b].s + STEP * 0.6;
    openings.push({ side: at[a].side, s0, s1 });
    const mid = ((Math.round((s0 + s1) / 2 / ROUTE_DS) % route.count) + route.count) % route.count;
    junctions.push({ idx: mid, side: at[a].side as -1 | 1, half: (s1 - s0) / 2 + 1 });
    a = b + 1;
  }
}

/**
 * The island between rows a and b on `side`: a kerb along each long edge, grass on top (paved
 * where it is under 2 m wide), and a kerb across where it starts or ends.
 */
function islandStrip(
  s: Strip,
  a: SideRow,
  b: SideRow,
  side: number,
  first: boolean,
  last: boolean,
  onEnd: (x: number, y: number, z: number, fx: number, fz: number) => void,
): void {
  const ea = side > 0 ? a.right : -a.left;
  const eb = side > 0 ? b.right : -b.left;
  const fa = a.isle;
  const fb = b.isle;
  const [la, lb, la1, lb1] = side > 0 ? [ea, fa, eb, fb] : [fa, ea, fb, eb];
  const wide = Math.min(Math.abs(fa - ea), Math.abs(fb - eb)) >= 2;
  s.quad(a, b, la, lb, ISLE_UP, ISLE_UP, la1, lb1, ISLE_UP, ISLE_UP, wide ? C.isleGrass : C.islePaved);
  // Long kerbs: the one by the side road faces it, the one by the ridden road faces that.
  const down = -0.03;
  if (side > 0) {
    s.quad(a, b, ea, ea, down, ISLE_UP, eb, eb, down, ISLE_UP, C.kerb);
    s.quad(a, b, fa, fa, ISLE_UP, down, fb, fb, ISLE_UP, down, C.kerb);
  } else {
    s.quad(a, b, fa, fa, down, ISLE_UP, fb, fb, down, ISLE_UP, C.kerb);
    s.quad(a, b, ea, ea, ISLE_UP, down, eb, eb, ISLE_UP, down, C.kerb);
  }
  // End faces: at a (facing back) where it starts, at b (facing on) where it ends.
  const lo = Math.min(la, lb);
  const hi = Math.max(la, lb);
  const lo1 = Math.min(la1, lb1);
  const hi1 = Math.max(la1, lb1);
  if (first) {
    const p = [s.at(a, b, 0, lo, ISLE_UP), s.at(a, b, 0, hi, ISLE_UP), s.at(a, b, 0, lo, down), s.at(a, b, 0, hi, down)];
    s.tri(p[0], p[2], p[1], C.kerb);
    s.tri(p[1], p[2], p[3], C.kerb);
  }
  if (last) {
    const p = [s.at(a, b, 1, lo1, ISLE_UP), s.at(a, b, 1, hi1, ISLE_UP), s.at(a, b, 1, lo1, down), s.at(a, b, 1, hi1, down)];
    s.tri(p[0], p[1], p[2], C.kerb);
    s.tri(p[1], p[3], p[2], C.kerb);
  }
  // A keep-right bollard just in from each end where the island is wide enough to hold one.
  for (const [end, t, l0, l1, dir] of [[first, 0.15, lo, hi, -1], [last, 0.85, lo1, hi1, 1]] as const) {
    if (!end || l1 - l0 < 1) continue;
    const p = s.at(a, b, t, (l0 + l1) / 2, ISLE_UP);
    // Facing out of the island's end, along the road.
    onEnd(p[0], p[1], p[2], dir * a.nz, dir * -a.nx);
  }
}

/** Half the ridden road's width plus the margin a rail keeps from a side road's edge. */
export const JUNCTION_CLEAR = ROAD_HALF_WIDTH;
