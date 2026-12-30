import * as THREE from 'three';
import type { Route } from '../routes/route';
import type { WallFeet } from './retainingWalls';
import { ROUTE_DS, SURFACE_CONCRETE, SURFACE_GRID, SURFACE_GROOVED, SURFACE_NO_CENTRE, SURFACE_UNMARKED, WORK_BRIDGE, WORK_GALLERY, WORK_TUNNEL } from '../routes/route';
import { withLamp } from './roadWorks';
import { skyLit } from './skyLight';
import { MARK_LEFT_BROKEN, MARK_LEFT_OFF, MARK_NO_CENTRE, MARK_RIGHT_BROKEN, MARK_RIGHT_OFF, type RoadOpening } from './roadMarks';

const FULL: [number, number][] = [[0, 1]];
import { BRIDGE_MIN_SPAN, ROAD_HALF_WIDTH } from './terrainField';

/** What stands beside a narrower road: the walls (retainingWalls.ts `wallFeet`), and the even slopes between two legs (roadTrim.ts `bank`). */
export interface RoadBeside {
  feet: WallFeet;
  bank: [Float32Array, Float32Array];
}

const PIECE_LENGTH = 1000;
const STEP = 2; // route samples per road segment (4 m)
const HASH_CELL = 32;
const H = ROAD_HALF_WIDTH;
/** Length of one drawn road segment, metres. */
export const ROAD_SEGMENT = STEP * ROUTE_DS;
/** The asphalt's height over the route samples. */
const LIFT = 0.02;
/** Width of the painted edge lines. */
const LINE = 0.14;
/** The asphalt's strips from left to right: edge line, left lane, right lane, edge line. */
const STRIPS = [-H, -H + LINE, 0, H - LINE, H];

const cellKey = (x: number, z: number, dx = 0, dz = 0) =>
  (Math.floor(x / HASH_CELL) + dx + 32768) * 65536 + (Math.floor(z / HASH_CELL) + dz + 32768);

/** Sample runs over road that an earlier sample already covers (a real road's way down). */
const retraced = (route: Route, i: number) => route.retraceOf != null && route.retraceOf[i] >= 0;

/** The samples that are road of their own, by map cell. */
function roadCells(route: Route): Map<number, number[]> {
  const cells = new Map<number, number[]>();
  for (let i = 0; i < route.count; i++) {
    if (retraced(route, i)) continue;
    const k = cellKey(route.x[i], route.z[i]);
    let arr = cells.get(k);
    if (!arr) cells.set(k, (arr = []));
    arr.push(i);
  }
  return cells;
}

/**
 * The shoulder of a narrower road beside another leg of a hairpin. There the two full roads' own
 * shoulders met and nothing else was drawn between them, so the narrower one goes on to the middle.
 */
function narrowShoulder(full: number, room: number, lost: number, bank: number): number {
  const beside = Math.min(1, (ROAD_HALF_WIDTH + SHOULDER - room) / 0.7);
  return full + (Math.max(full, room + lost) - full) * beside * (1 - bank);
}

/**
 * How far the gravel shoulder may reach on each side before it meets the next
 * carriageway. On a stacked hairpin the two shoulders would otherwise run
 * into each other and the upper terrace covers the lower one.
 * `beside`: what stands next to a narrower road, where it is known.
 */
export function shoulderReach(route: Route, cells = roadCells(route), beside: RoadBeside | null = null): { left: Float32Array; right: Float32Array } {
  const n = route.count;
  const rawL = new Float32Array(n);
  const rawR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const rx = -route.tz[i];
    const rz = route.tx[i];
    const full = ROAD_HALF_WIDTH + shoulderWidth(route, i);
    const lost = route.trim && !route.isWide ? route.trim[i] : 0;
    let left = full;
    let right = full;
    // How near the next leg comes, where the 7.6 m road's shoulder had no room.
    let tightL = ROAD_HALF_WIDTH + SHOULDER;
    let tightR = tightL;
    let above = 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const arr = cells.get(cellKey(route.x[i], route.z[i], dx, dz));
        if (!arr) continue;
        for (const j of arr) {
          let along = Math.abs(j - i);
          if (along > n / 2) along = n - along;
          // A few metres off is the next terrace of a hairpin. (The way back down a
          // real road is not in the cells at all.)
          // On a narrower road the two arms of one steep hairpin count too, where one stands above the other.
          if (along < 14 && !(lost > 0 && along >= 7 && Math.abs(route.y[i] - route.y[j]) > 0.8)) continue;
          const vx = route.x[j] - route.x[i];
          const vz = route.z[j] - route.z[i];
          const d = Math.hypot(vx, vz);
          if (d < 3.2 || d > 18) continue;
          const lat = vx * rx + vz * rz;
          const room = d * 0.5 - 0.25;
          if (lost > 0) {
            if (lat < 0) tightL = Math.min(tightL, room);
            else tightR = Math.min(tightR, room);
            // Over a wall that holds this leg up, the shoulder ends on the wall's top.
            const up = route.y[i] - route.y[j];
            // Two full roads that touched: the wall stands right at the lower one's edge, so on to its top.
            // No wall there: a low step is filled as far, a high one is the ground's own slope half way.
            const touching = room < ROAD_HALF_WIDTH + 0.1 && up > 0.8;
            // (On the lower leg's side toward this one.)
            const foot = beside ? beside.feet[vx * -route.tz[j] + vz * route.tx[j] > 0 ? 0 : 1][j] : 0;
            if (touching && foot > 0) above = Math.max(above, d - room - foot - 0.3);
            else if (touching && (!beside || up < 1.4)) above = Math.max(above, d - room - (ROAD_HALF_WIDTH - lost) - 0.4);
            else if (touching || up > 2.5) above = Math.max(above, 0.25 + 0.3 * lost);
          } else if (lat < 0) left = Math.min(left, room);
          else right = Math.min(right, room);
        }
      }
    }
    if (lost > 0) {
      // Where the ground slopes evenly from leg to leg nothing needs filling.
      left = narrowShoulder(full, tightL, lost + above, beside ? beside.bank[0][i] : 0);
      right = narrowShoulder(full, tightR, lost + above, beside ? beside.bank[1][i] : 0);
    }
    rawL[i] = Math.max(ROAD_HALF_WIDTH, left);
    rawR[i] = Math.max(ROAD_HALF_WIDTH, right);
  }
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let l = rawL[i];
    let r = rawR[i];
    for (let k = -2; k <= 2; k++) {
      const j = (i + k + n) % n;
      if (retraced(route, j)) continue;
      l = Math.min(l, rawL[j]);
      r = Math.min(r, rawR[j]);
    }
    left[i] = l;
    right[i] = r;
  }
  return { left, right };
}

const C = {
  asphalt: new THREE.Color(0x6a6866),
  asphaltAlt: new THREE.Color(0x666462),
  /** The bare concrete of the track up Bola del Mundo, warm and pale, two slabs a shade apart, and the joint between them. */
  concrete: new THREE.Color(0xbda58e),
  concreteAlt: new THREE.Color(0xb69e87),
  joint: new THREE.Color(0x927f6c),
  line: new THREE.Color(0xe9e6dc),
  verge: new THREE.Color(0x8d8064),
  skirt: new THREE.Color(0x6f6450),
  /** The grooved grey concrete of a narrow lane's ramps (`Route.surface`). */
  laneConcrete: new THREE.Color(0x9f9a8e),
  laneConcreteAlt: new THREE.Color(0x98938a),
  groove: new THREE.Color(0x76726a),
  gridBar: new THREE.Color(0x8b8d8f),
  gridPit: new THREE.Color(0x2b2a28),
};
/**
 * The road is drawn a little toward the camera so the ground cannot show through it.
 * Anything painted on it must be drawn further toward the camera still, or the road
 * covers it at a distance and on a slope, whatever height it is lifted to.
 */
export const ROAD_DEPTH = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };
export const ON_ROAD_DEPTH = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };
/** Width of the gravel shoulder where nothing is in its way. */
const SHOULDER = 1.4;
/** The same beside a road narrower than 7.6 m (`Route.trim`): a strip, or the road would look as wide as before. */
const SHOULDER_NARROW = 0.5;
/** ...reached once the asphalt has lost this much on each side, metres. */
const NARROW_FROM = 0.7;
function shoulderWidth(route: Route, i: number): number {
  return route.trim ? SHOULDER + (SHOULDER_NARROW - SHOULDER) * Math.min(1, sampled(route.trim, i) / NARROW_FROM) : SHOULDER;
}
/** How far past the asphalt the gravel goes at most on a narrower road: just past the stone blocks on it. */
const KERB = 1;
/** The bank at the road's outer edge: this far out and this far down. */
const SKIRT_OUT = 0.3;
const SKIRT_DOWN = 1.2;
/** Grooved concrete: one groove this often, metres, taking this share of it. */
const GROOVE_EVERY = 0.5;
const GROOVE_SHARE = 0.24;
/** The brown side of a narrow lane's or a bike path's asphalt: this wide and this high, all along. The ground lies just under its foot. */
const LIP_OUT = 0.15;
const LIP_DOWN = 0.27;
/** A bike path's side runs on into the ground, which lies 0.25-0.36 m down beside it: no sliver of the bank's grass shows between the two. */
const PATH_LIP_DOWN = 0.4;
/** From its foot the grass runs out this far from the asphalt, falling this much per metre, to meet lower ground. */
const LANE_RUN = 2.2;
const LANE_FALL = 0.25;
/** It takes the ground's colour this far out from itself. */
const LANE_LOOK = 1;
const grass = new THREE.Color();
/** How far a gravel shoulder `wide` metres wide, reaching `outer` metres from the centre line, falls at its outer edge. */
const fall = (outer: number, wide: number) => -0.22 * Math.min(1, Math.max(0, outer - H) / wide);
const shoulders = new WeakMap<Route, { left: Float32Array; right: Float32Array }>();
function shoulderOf(route: Route): { left: Float32Array; right: Float32Array } {
  let s = shoulders.get(route);
  if (!s) shoulders.set(route, (s = shoulderReach(route)));
  return s;
}

/**
 * The ridden road's edge on `side` at distance `s` as `buildRoad` draws it there: the asphalt's
 * edge, the gravel shoulder's outer edge and the foot of the earth bank (x, y, z each). A side
 * road's mouth that takes over the shoulder at `s` starts its own from exactly these points.
 */
export function roadEdgeSection(route: Route, s: number, side: number): [number[], number[], number[]] {
  const L = route.length;
  const sw = ((s % L) + L) % L;
  const { i, j, from, long } = segmentAt(route, sw);
  const u = Math.max(0, Math.min(1, (sw - from) / long));
  const reach = side < 0 ? shoulderOf(route).left : shoulderOf(route).right;
  const at = (idx: number, lat: number, dy: number) => {
    const [rx, rz] = rightVector(route, idx);
    const [cx, cy, cz] = centreAt(route, idx);
    const out = drawnLat(route, idx, lat);
    return [cx + rx * out, cy + LIFT + dy, cz + rz * out];
  };
  const lerp = (a: number[], b: number[]) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  const ri = sampled(reach, i);
  const rj = sampled(reach, j);
  const di = fall(ri, shoulderWidth(route, i));
  const dj = fall(rj, shoulderWidth(route, j));
  return [
    lerp(at(i, side * H, 0), at(j, side * H, 0)),
    lerp(at(i, side * ri, di), at(j, side * rj, dj)),
    lerp(at(i, side * (ri + SKIRT_OUT), di - SKIRT_DOWN), at(j, side * (rj + SKIRT_OUT), dj - SKIRT_DOWN)),
  ];
}

/**
 * Whether a point is within `reach` of the centre line of another stretch of road at the
 * same height. Only a real road's turnaround loops do that: they cross their own neck.
 */
function onOtherRoad(route: Route, cells: Map<number, number[]>, i: number, x: number, y: number, z: number, reach: number): boolean {
  const n = route.count;
  const apart = (j: number) => Math.min(Math.abs(i - j), n - Math.abs(i - j)) >= 14;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      for (const a of cells.get(cellKey(x, z, dx, dz)) ?? []) {
        const b = (a + 1) % n;
        if (!apart(a) || retraced(route, b)) continue;
        const vx = route.x[b] - route.x[a];
        const vz = route.z[b] - route.z[a];
        // The two ends of a piece cut from a road are not joined.
        if (b === 0 && Math.hypot(vx, vz) > 24) continue;
        const t = Math.max(0, Math.min(1, ((x - route.x[a]) * vx + (z - route.z[a]) * vz) / (vx * vx + vz * vz || 1)));
        if (Math.hypot(x - route.x[a] - vx * t, z - route.z[a] - vz * t) >= reach) continue;
        if (Math.abs(route.y[a] + (route.y[b] - route.y[a]) * t - y) < 0.3) return true;
      }
    }
  }
  return false;
}

/** The sample a road segment starting at sample `i` ends on. Segments start on every `STEP`th sample. */
function segmentEnd(route: Route, i: number): number {
  const piece = Math.round(PIECE_LENGTH / ROUTE_DS);
  const j = Math.min(i + STEP, (Math.floor(i / piece) + 1) * piece, route.count);
  return j >= route.count ? 0 : j;
}

/** A bike path turning more than this within one segment is drawn in shorter ones, radians. */
const CUT_TURN = (8 * Math.PI) / 180;
const cutCache = new WeakMap<Route, Uint8Array>();

/**
 * Into how many pieces each road segment is cut, by its first sample / STEP. One, except in the
 * hairpins of a bike path: it turns on a 6 m radius, and in 4 m segments a whole hairpin was
 * three straight pieces with a corner between them.
 */
function cutsOf(route: Route): Uint8Array {
  let cuts = cutCache.get(route);
  if (cuts) return cuts;
  cuts = new Uint8Array(Math.ceil(route.count / STEP)).fill(1);
  if (route.narrow) {
    for (let i = 0; i < route.count; i += STEP) {
      const j = segmentEnd(route, i);
      if (j === 0 || route.halfWidth(i) > H - 0.05 || route.halfWidth(j) > H - 0.05) continue;
      const mid = (i + j) >> 1;
      const turn = (a: number, b: number) => Math.abs(Math.atan2(route.tx[a] * route.tz[b] - route.tz[a] * route.tx[b], route.tx[a] * route.tx[b] + route.tz[a] * route.tz[b]));
      cuts[i / STEP] = Math.min(8, Math.max(1, Math.ceil((turn(i, mid) + turn(mid, j)) / CUT_TURN)));
    }
  }
  cutCache.set(route, cuts);
  return cuts;
}

/** The drawn piece of road at `s` (metres, within the lap): its two ends as sample positions (between samples in a cut segment, `j` 0 at the lap's end), and its start and length in metres. */
function segmentAt(route: Route, s: number): { i: number; j: number; from: number; long: number } {
  const a = Math.min(Math.ceil(route.count / STEP) - 1, Math.floor(s / ROAD_SEGMENT)) * STEP;
  const b = segmentEnd(route, a);
  const n = cutsOf(route)[a / STEP];
  const span = (b || route.count) - a;
  if (n === 1) return { i: a, j: b, from: a * ROUTE_DS, long: span * ROUTE_DS };
  const k = Math.max(0, Math.min(n - 1, Math.floor(((s / ROUTE_DS - a) / span) * n)));
  const i = a + (span * k) / n;
  return { i, j: k + 1 === n ? b : a + (span * (k + 1)) / n, from: i * ROUTE_DS, long: (span / n) * ROUTE_DS };
}

/** A per-sample value at a sample position. */
function sampled(arr: ArrayLike<number>, i: number): number {
  const a = Math.floor(i);
  return a === i ? arr[i] : arr[a] + (arr[a + 1] - arr[a]) * (i - a);
}

/** The centre line at a sample position: the sample itself, or on the curve its two neighbours' headings make between them. */
function centreAt(route: Route, i: number): [number, number, number] {
  const a = Math.floor(i);
  if (a === i) return [route.x[i], route.y[i], route.z[i]];
  const u = i - a;
  const b = a + 1;
  const d = Math.hypot(route.x[b] - route.x[a], route.z[b] - route.z[a]);
  const h0 = (1 + 2 * u) * (1 - u) * (1 - u), h1 = u * (1 - u) * (1 - u) * d, h2 = u * u * (3 - 2 * u), h3 = u * u * (u - 1) * d;
  return [
    h0 * route.x[a] + h1 * route.tx[a] + h2 * route.x[b] + h3 * route.tx[b],
    sampled(route.y, i),
    h0 * route.z[a] + h1 * route.tz[a] + h2 * route.z[b] + h3 * route.tz[b],
  ];
}

const reaches = new WeakMap<Route, { left: Float32Array; right: Float32Array }>();

/**
 * How far each side of the asphalt reaches from the centre line. In a bend tighter than
 * half the road's width, the two ends of a segment cross before they get to the edge, and
 * the road folds over itself: a dark flap on the inside that hides whatever is painted
 * there. Those ends stop just short of where they cross. Everywhere else it is `H`, or the
 * narrow lane's half width (`Route.lane`).
 */
export function asphaltReach(route: Route): { left: Float32Array; right: Float32Array } {
  let reach = reaches.get(route);
  if (reach) return reach;
  const n = route.count;
  reach = { left: route.lane?.slice() ?? new Float32Array(n).fill(H), right: route.lane?.slice() ?? new Float32Array(n).fill(H) };
  // Drawing one end in can fold the segment beside it, so look again until none do.
  for (let pass = 0, folded = true; folded && pass < 6; pass++) {
    folded = false;
    for (let i = 0; i < n; i += STEP) {
      const j = segmentEnd(route, i);
      const dx = route.x[j] - route.x[i];
      const dz = route.z[j] - route.z[i];
      // The two ends of a piece cut from a road are not joined.
      if (j === 0 && Math.hypot(dx, dz) > 24) continue;
      const [ax, az] = rightVector(route, i);
      const [bx, bz] = rightVector(route, j);
      // How far forward the segment's centre line goes, seen from either end.
      const ahead = dx * route.tx[i] + dz * route.tz[i];
      const aheadFar = dx * route.tx[j] + dz * route.tz[j];
      if (ahead <= 0 || aheadFar <= 0) continue;
      for (const side of [-1, 1]) {
        const arr = side < 0 ? reach.left : reach.right;
        // The far edge point must stay ahead of the near end's cross-section...
        const back = side * (bx * route.tx[i] + bz * route.tz[i]);
        if (ahead + back * arr[j] < 0) {
          arr[j] = (ahead / -back) * 0.98;
          folded = true;
        }
        // ...and the near edge point behind the far end's.
        const forth = side * (ax * route.tx[j] + az * route.tz[j]);
        if (aheadFar - forth * arr[i] < 0) {
          arr[i] = (aheadFar / forth) * 0.98;
          folded = true;
        }
      }
    }
  }
  reaches.set(route, reach);
  return reach;
}

/** A sideways offset as drawn at sample `i`: unchanged, or pressed in where the road is tight. */
function drawnLat(route: Route, i: number, lat: number): number {
  const reach = asphaltReach(route);
  const most = sampled(lat < 0 ? reach.left : reach.right, i);
  if (route.trim && !route.isWide) {
    // A narrower road: its own half width (less only where the bend folds), and past the edge all moves in by what it lost.
    const half = H - sampled(route.trim, i);
    const edge = Math.min(half, most);
    const a = Math.abs(lat);
    // (A shoulder that fills up to the leg beside, `narrowShoulder`, is no wider than what is there.)
    const out = a <= H ? (a / H) * edge : most >= H || a > H + shoulderWidth(route, i) + 0.01 ? edge + a - H : Math.min(Math.max(edge, most), edge + a - H);
    return lat < 0 ? -out : out;
  }
  const half = route.narrow ? sampled(route.narrow, i) : route.halfWidth(i);
  // A bike path: what lies across the full asphalt lies across the narrow one; past it, unchanged.
  if (half < H) return Math.sign(lat) * (Math.abs(lat) <= H ? (Math.abs(lat) / H) * Math.min(half, most) : most >= H ? Math.abs(lat) : Math.max(half, most));
  // Past the edge of a narrow lane the offset is the real one, unless the bend folds there.
  if (Math.abs(lat) > H && route.lane && most >= sampled(route.lane, i) - 1e-3) return lat;
  return most >= H ? lat : Math.sign(lat) * Math.min(1, Math.abs(lat) / H) * most;
}

export interface RoadPoint {
  /** Distance along the route, metres. */
  s: number;
  /** Metres right of the centre line. */
  lat: number;
  x: number;
  y: number;
  z: number;
}

/**
 * The part of the asphalt between two distances and two sideways offsets, cut along the
 * road's own triangles and raised by `lift`. Anything painted with these polygons lies
 * flat on the drawn road, bends and changes of slope included. Corners run clockwise
 * seen with distance as x and sideways as y: front face up.
 */
export function roadPatch(route: Route, s0: number, s1: number, lat0: number, lat1: number, lift: number): RoadPoint[][] {
  const out: RoadPoint[][] = [];
  // One road segment at a time (a hair past the last one's end, which may not be a whole number).
  // Distances may run past either end of the lap.
  for (let s = s0, next = s0; s < s1; s = next) {
    const lap = Math.floor((s + 1e-6) / route.length) * route.length;
    const { i, j, from: start, long } = segmentAt(route, s + 1e-6 - lap);
    const from = lap + start;
    next = from + long;
    const u0 = Math.max(0, (s0 - from) / long);
    const u1 = Math.min(1, (s1 - from) / long);
    if (u1 - u0 < 1e-4) continue;
    for (let strip = 0; strip + 1 < STRIPS.length; strip++) {
      const a = STRIPS[strip];
      const b = STRIPS[strip + 1];
      const v0 = Math.max(a, lat0);
      const v1 = Math.min(b, lat1);
      if (v1 - v0 < 1e-4) continue;
      const rect: [number, number][] = [[u0, v0], [u0, v1], [u1, v1], [u1, v0]];
      // The quad is two triangles, split from (start, right) to (end, left), as `buildRoad` splits it.
      for (const half of [1, -1]) {
        const inside = (p: [number, number]) => half * (1 - p[0] - (p[1] - a) / (b - a));
        const cut: [number, number][] = [];
        for (let c = 0; c < rect.length; c++) {
          const p = rect[c];
          const q = rect[(c + 1) % rect.length];
          const dp = inside(p);
          const dq = inside(q);
          if (dp >= 0) cut.push(p);
          if (dp * dq < 0) cut.push([p[0] + ((q[0] - p[0]) * dp) / (dp - dq), p[1] + ((q[1] - p[1]) * dp) / (dp - dq)]);
        }
        if (cut.length < 3) continue;
        out.push(cut.map(([u, v]) => {
          const across = (v - a) / (b - a);
          const corner = (idx: number, lat: number) => {
            const [rx, rz] = rightVector(route, idx);
            const [cx, cy, cz] = centreAt(route, idx);
            const out = drawnLat(route, idx, lat);
            return [cx + rx * out, cy + LIFT + lift, cz + rz * out];
          };
          // Weights of the triangle's three corners.
          const tri = half > 0
            ? [[1 - u - across, corner(i, a)], [across, corner(i, b)], [u, corner(j, a)]] as const
            : [[1 - u, corner(i, b)], [u + across - 1, corner(j, b)], [1 - across, corner(j, a)]] as const;
          const at = (axis: number) => tri.reduce((sum, [w, p]) => sum + w * p[axis], 0);
          return { s: from + u * long, lat: v, x: at(0), y: at(1), z: at(2) };
        }));
      }
    }
  }
  return out;
}

/**
 * A point on the drawn road's plane at distance `s` along the lap and `lat` metres right of the
 * centre line, exactly as `buildRoad` places it: straight between the ends of its 4 m segment, at
 * the asphalt's height (flat across). On the edge (|lat| = H) it lies on the drawn edge itself;
 * past it the offset runs on straight out from the drawn edge (an inner bend's edge drawn in).
 */
export function roadPoint(route: Route, s: number, lat: number): [number, number, number] {
  const L = route.length;
  const sw = ((s % L) + L) % L;
  const { i, j, from, long } = segmentAt(route, sw);
  const u = Math.max(0, Math.min(1, (sw - from) / long));
  const corner = (idx: number) => {
    const [rx, rz] = rightVector(route, idx);
    const [cx, cy, cz] = centreAt(route, idx);
    const a = Math.abs(lat);
    const out = a <= H ? drawnLat(route, idx, lat) : Math.sign(lat) * (Math.abs(drawnLat(route, idx, Math.sign(lat) * H)) + a - H);
    return [cx + rx * out, cy + LIFT, cz + rz * out];
  };
  const a = corner(i);
  const b = corner(j);
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
}

/** Builds the road surface as a set of 1 km meshes (for frustum culling). */
/**
 * The ridden road. `marks` (sideRoads.ts MARK_*, per sample) breaks an edge line across a side
 * road's mouth, and on a roundabout leaves out the centre line and the island side's edge line.
 * `openings` are the stretches where a side road's mouth takes over the shoulder and bank.
 * `hillside` is the hillside's colour at a point: along a bike path or a narrow lane it runs right up to the asphalt.
 */
export function buildRoad(route: Route, marks: Uint8Array | null = null, openings: readonly RoadOpening[] = [], hillside: ((x: number, y: number, z: number) => ArrayLike<number>) | null = null, beside: RoadBeside | null = null): THREE.Group {
  const group = new THREE.Group();
  group.name = 'road';
  // The bike's lamp lights the asphalt in a tunnel (roadWorks.ts).
  const material = withLamp(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0,
      envMapIntensity: 0.4,
      ...ROAD_DEPTH,
    }),
  );

  let turfMaterial: THREE.MeshLambertMaterial | null = null;
  const american = route.def.scenery.roadPaint === 'us';
  const french = route.def.scenery.roadPaint === 'fr';
  const YELLOW = new THREE.Color(0xe0a820);

  const cells = roadCells(route);
  const shoulder = shoulderReach(route, cells, beside);
  // Where a side road's mouth takes over the shoulder: per segment start, the stretches of it
  // (metres along) on each side with no shoulder or bank.
  const stepM = STEP * ROUTE_DS;
  const open = new Map<number, [number, number, number][]>();
  for (const o of openings) {
    const L = route.length;
    const a = ((o.s0 % L) + L) % L;
    const parts: [number, number][] = a + (o.s1 - o.s0) > L ? [[a, L], [0, a + o.s1 - o.s0 - L]] : [[a, a + o.s1 - o.s0]];
    for (const [s0, s1] of parts) {
      for (let k = Math.floor(s0 / stepM); k * stepM < s1; k++) {
        const list = open.get(k * STEP) ?? [];
        list.push([o.side, s0, s1]);
        open.set(k * STEP, list);
      }
    }
  }
  /** The parts (0..1 along segment i to j) of a side's shoulder left to draw. */
  const shoulderParts = (base: number, i: number, j: number, side: number): [number, number][] => {
    const list = open.get(base);
    if (!list) return FULL;
    const a = i * ROUTE_DS;
    const long = ((j || route.count) - i) * ROUTE_DS;
    let parts: [number, number][] = [[0, 1]];
    for (const [sd, s0, s1] of list) {
      if (sd !== side) continue;
      const u0 = (s0 - a) / long;
      const u1 = (s1 - a) / long;
      parts = parts.flatMap(([p0, p1]) => {
        if (u1 <= p0 || u0 >= p1) return [[p0, p1]] as [number, number][];
        const out: [number, number][] = [];
        if (u0 > p0) out.push([p0, u0]);
        if (u1 < p1) out.push([u1, p1]);
        return out;
      });
    }
    return parts;
  };

  const samplesPerPiece = Math.round(PIECE_LENGTH / ROUTE_DS);
  for (let start = 0; start < route.count; start += samplesPerPiece) {
    const end = Math.min(route.count, start + samplesPerPiece);
    const pos: number[] = [];
    const col: number[] = [];
    /** The grass beside a lane: a mesh of their own, in the ground's kind of material. */
    const turf = { pos: [] as number[], col: [] as number[], normal: [] as number[] };
    const ox = route.x[start];
    const oz = route.z[start];
    const quad = (
      p0: number[], p1: number[], p2: number[], p3: number[], c: THREE.Color,
    ) => {
      // p0,p1 at segment start (left,right); p2,p3 at segment end (left,right)
      pos.push(...p0, ...p1, ...p2, ...p1, ...p3, ...p2);
      for (let k = 0; k < 6; k++) col.push(c.r * shade, c.g * shade, c.b * shade);
    };
    let shade = 1;
    // `i0` to `j0` is a segment between two samples; `i` to `j` the piece of it being drawn (the
    // whole of it but in a bike path's hairpins, `cutsOf`), positions between samples.
    for (let i0 = start, cut = 0; i0 < end; cut + 1 < cutsOf(route)[i0 / STEP] ? cut++ : ((i0 += STEP), (cut = 0))) {
      shade = tunnelShade(route, i0);
      let j0 = Math.min(i0 + STEP, end);
      // A closed loop joins the last samples back to the start. An open excerpt must not,
      // or a road is drawn from one end of the valley to the other.
      if (j0 >= route.count) {
        j0 = 0;
        if (Math.hypot(route.x[0] - route.x[i0], route.z[0] - route.z[i0]) > 24) continue;
      }
      // The way back down is already drawn.
      if (retraced(route, i0) && retraced(route, j0)) continue;
      const cuts = cutsOf(route)[i0 / STEP];
      const i = i0 + ((j0 - i0) * cut) / cuts;
      const j = cut + 1 === cuts ? j0 : i0 + ((j0 - i0) * (cut + 1)) / cuts;
      const at = (idx: number, lat: number, dy: number) => {
        const [rx, rz] = rightVector(route, idx);
        const [cx, cy, cz] = centreAt(route, idx);
        const out = drawnLat(route, idx, lat);
        return [cx + rx * out - ox, cy + LIFT + dy, cz + rz * out - oz];
      };
      // Where a turnaround loop crosses its own neck, nothing of one arm is painted
      // across the other's asphalt, and both are one grey so the overlap cannot show.
      const path = route.halfWidth(i0) < H - 0.05 || route.halfWidth(j0) < H - 0.05;
      /** A point `out` metres from the middle whatever the asphalt's width. */
      const flat = (idx: number, side: number, out: number, dy: number) => {
        const [rx, rz] = rightVector(route, idx);
        const [cx, cy, cz] = centreAt(route, idx);
        return [cx + rx * side * out - ox, cy + LIFT + dy, cz + rz * side * out - oz];
      };
      const over = (lat: number, reach = H - 0.15) => {
        if (route.retraceOf == null) return false;
        const p = at(i, lat, 0);
        const q = at(j, lat, 0);
        return onOtherRoad(route, cells, i0, (p[0] + q[0]) / 2 + ox, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2 + oz, reach);
      };
      const crossing = over(0, H * 2);
      // Concrete: no painted lines, slabs of one segment's length with a joint across each end.
      const slab = route.concrete != null && route.concrete[i0] === 1;
      const ground = slab ? C.concrete : C.asphalt;
      const groundAlt = slab ? ((i0 / STEP) & 1 ? C.concrete : C.concreteAlt) : crossing ? C.asphalt : C.asphaltAlt;
      /** One sample's length of an edge line (a to b), painted, gapped or left as asphalt per `marks`. */
      const edgeLine = (a: number, b: number, l0: number, l1: number, c: THREE.Color, broken: number, off: number, dash: boolean) => {
        const m = marks![Math.floor(a)] | marks![Math.ceil(b)];
        const paint = m & off ? false : m & broken ? dash : true;
        if (a === b) return;
        quad(at(a, l0, 0), at(a, l1, 0), at(b, l0, 0), at(b, l1, 0), paint ? c : ground);
      };
      const span = (
        a0: number, b0: number, a1: number, b1: number,
        ya0: number, yb0: number, ya1: number, yb1: number, c: THREE.Color, parts: [number, number][] = FULL,
      ) => {
        if (Math.abs(b0 - a0) < 0.05 && Math.abs(b1 - a1) < 0.05) return;
        const p = at(i, a0, ya0);
        const q = at(i, b0, yb0);
        const r = at(j, a1, ya1);
        const t = at(j, b1, yb1);
        if (parts === FULL) {
          quad(p, q, r, t, c);
          return;
        }
        const lerp = (m: number[], n: number[], u: number) => [m[0] + (n[0] - m[0]) * u, m[1] + (n[1] - m[1]) * u, m[2] + (n[2] - m[2]) * u];
        for (const [u0, u1] of parts) {
          if (u1 - u0 > 1e-4) quad(lerp(p, r, u0), lerp(q, t, u0), lerp(p, r, u1), lerp(q, t, u1), c);
        }
      };
      // A road with narrow stretches (`SceneryDef.lane`) has no gravel anywhere, its full-width ends included.
      const narrow = path || !!route.lane;
      /** Along a narrow lane or a bike path: a low brown side, then the ground itself. `o0`, `o1`: how far out there is room. */
      const laneVerge = (side: number, o0: number, o1: number) => {
        const edge = (idx: number, out: number, dy: number) => {
          const [rx, rz] = rightVector(route, idx);
          const [cx, cy, cz] = centreAt(route, idx);
          const lat = side * out;
          return [cx + rx * lat - ox, cy + LIFT + dy, cz + rz * lat - oz];
        };
        const in0 = Math.abs(drawnLat(route, i, side * H));
        const in1 = Math.abs(drawnLat(route, j, side * H));
        const mid0 = Math.min(o0, in0 + 0.35);
        const mid1 = Math.min(o1, in1 + 0.35);
        // A bend drawn in past its shoulder has no verge there.
        if (o0 - in0 < 0.1 || o1 - in1 < 0.1) return;
        const strip = (a0: number, a1: number, ya: number, b0: number, b1: number, yb0: number, yb1: number, c: THREE.Color) => {
          const p = edge(i, a0, ya), q = edge(i, b0, yb0), r = edge(j, a1, ya), t = edge(j, b1, yb1);
          if (side > 0) quad(p, q, r, t, c);
          else quad(q, p, t, r, c);
        };
        if (deck) {
          // A lane's bridge is asphalt from parapet to parapet.
          strip(in0, in1, 0, mid0, mid1, -0.03, -0.03, path ? C.verge : C.asphalt);
          strip(mid0, mid1, -0.03, o0, o1, -0.03, -0.03, path ? C.verge : C.asphalt);
          return;
        }
        const down = path ? PATH_LIP_DOWN : LIP_DOWN;
        // The asphalt has a side of one height all along, in the browns of any other road's
        // edge and only a hand's breadth wide, and the grass starts at its foot.
        strip(in0, in1, 0, in0 + LIP_OUT * 0.6, in1 + LIP_OUT * 0.6, -LIP_DOWN * 0.5, -LIP_DOWN * 0.5, C.verge);
        strip(in0 + LIP_OUT * 0.6, in1 + LIP_OUT * 0.6, -LIP_DOWN * 0.5, in0 + LIP_OUT, in1 + LIP_OUT, -down, -down, C.skirt);
        // Where the ground lies lower than that foot, a gentle grass slope runs out until it is under it.
        const [rx, rz] = rightVector(route, i);
        const run0 = Math.min(LANE_RUN, o0 - in0 + SKIRT_OUT), run1 = Math.min(LANE_RUN, o1 - in1 + SKIRT_OUT);
        const foot = (run: number) => -down - (run - LIP_OUT) * LANE_FALL;
        const a = edge(i, in0 + LIP_OUT, -down), c = edge(j, in1 + LIP_OUT, -down);
        const b = edge(i, in0 + run0, foot(run0)), d = edge(j, in1 + run1, foot(run1));
        const e = edge(i, in0 + run0 + SKIRT_OUT, foot(run0) - SKIRT_DOWN), g = edge(j, in1 + run1 + SKIRT_OUT, foot(run1) - SKIRT_DOWN);
        // Lit like the ground it belongs to: level across and as steep as the road.
        const [ax, ay, az] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const flat2 = ax * ax + az * az;
        const long = Math.hypot(ax * ay, flat2, az * ay) || 1;
        for (const tri of [[a, b, c], [b, d, c], [b, e, d], [e, g, d]]) {
          const mx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3 + ox, my = (tri[0][1] + tri[1][1] + tri[2][1]) / 3, mz = (tri[0][2] + tri[1][2] + tri[2][2]) / 3 + oz;
          const own = hillside?.(mx + rx * side * LANE_LOOK, my, mz + rz * side * LANE_LOOK);
          const tone = own ? grass.setRGB(own[0], own[1], own[2]) : C.skirt;
          turf.pos.push(...(side > 0 ? tri : [tri[1], tri[0], tri[2]]).flat());
          for (let k = 0; k < 3; k++) {
            turf.normal.push((-ax * ay) / long, flat2 / long, (-az * ay) / long);
            turf.col.push(tone.r * shade, tone.g * shade, tone.b * shade);
          }
        }
      };
      /** A band right across the road between two shares of the segment, cut along its own triangles, so names painted on it lie flat. */
      const band = (u0: number, u1: number, c: THREE.Color) => {
        const s0 = i * ROUTE_DS;
        const long = ((j || route.count) - i) * ROUTE_DS;
        for (const poly of roadPatch(route, s0 + u0 * long, s0 + u1 * long, -H, H, 0)) {
          for (let k = 2; k < poly.length; k++) {
            for (const p of [poly[0], poly[k - 1], poly[k]]) {
              pos.push(p.x - ox, p.y, p.z - oz);
              col.push(c.r * shade, c.g * shade, c.b * shade);
            }
          }
        }
      };
      /** Concrete slabs across the road, each with a groove at its far edge on a steep ramp. */
      const concrete = (grooved: boolean) => {
        const tone = (i0 >> 2) % 2 ? C.laneConcrete : C.laneConcreteAlt;
        const slabs = grooved ? Math.max(1, Math.round((((j || route.count) - i) * ROUTE_DS) / GROOVE_EVERY)) : 0;
        if (!slabs) band(0, 1, tone);
        for (let k = 0; k < slabs; k++) {
          band(k / slabs, (k + 1 - GROOVE_SHARE) / slabs, tone);
          band((k + 1 - GROOVE_SHARE) / slabs, (k + 1) / slabs, C.groove);
        }
      };
      /** A cattle grid: steel bars with the dark pit between them, 2.4 m of the segment. */
      const cattleGrid = () => {
        const bars = 12;
        const cut = (k: number) => 0.2 + (0.6 * k) / (bars * 2);
        band(0, 0.2, C.laneConcrete);
        for (let k = 0; k < bars * 2; k++) band(cut(k), cut(k + 1), k % 2 ? C.gridPit : C.gridBar);
        band(0.8, 1, C.laneConcrete);
      };
      const l0 = sampled(shoulder.left, i);
      const l1 = sampled(shoulder.left, j);
      const r0 = sampled(shoulder.right, i);
      const r1 = sampled(shoulder.right, j);
      const wide0 = shoulderWidth(route, i), wide1 = shoulderWidth(route, j);
      /**
       * The shoulder of any other road. Beside another leg of a hairpin a narrower road's goes on to
       * the middle or onto the wall's top (`narrowShoulder`): gravel as far as the stone blocks, grass
       * behind them and down its edge.
       */
      const gravel = (side: number, o0: number, o1: number, parts: [number, number][]): void => {
        const f0 = fall(o0, wide0), f1 = fall(o1, wide1);
        const g0 = Math.min(o0, H + KERB), g1 = Math.min(o1, H + KERB);
        const grassy = !!hillside && !!route.trim && parts === FULL && Math.max(o0 - g0, o1 - g1) > 0.1;
        const e0 = grassy ? g0 : o0, e1 = grassy ? g1 : o1;
        const y0 = grassy ? (f0 * (e0 - H)) / Math.max(1e-6, o0 - H) : f0, y1 = grassy ? (f1 * (e1 - H)) / Math.max(1e-6, o1 - H) : f1;
        const skirt = (): void => {
          if (side > 0) span(o0, o0 + SKIRT_OUT, o1, o1 + SKIRT_OUT, f0, f0 - SKIRT_DOWN, f1, f1 - SKIRT_DOWN, C.skirt, parts);
          else span(-o0 - SKIRT_OUT, -o0, -o1 - SKIRT_OUT, -o1, f0 - SKIRT_DOWN, f0, f1 - SKIRT_DOWN, f1, C.skirt, parts);
        };
        if (!grassy && side < 0) skirt();
        if (side > 0) span(H, e0, H, e1, 0, y0, 0, y1, C.verge, parts);
        else span(-e0, -H, -e1, -H, y0, 0, y1, 0, C.verge, parts);
        if (!grassy) {
          if (side > 0) skirt();
          return;
        }
        const a = at(i, side * g0, y0), b = at(i, side * o0, f0), c = at(j, side * g1, y1), d = at(j, side * o1, f1);
        const mx = (a[0] + b[0] + c[0] + d[0]) / 4 + ox, my = (a[1] + b[1] + c[1] + d[1]) / 4, mz = (a[2] + b[2] + c[2] + d[2]) / 4 + oz;
        const own = hillside!(mx, my, mz);
        const e = at(i, side * (o0 + SKIRT_OUT), f0 - SKIRT_DOWN), g = at(j, side * (o1 + SKIRT_OUT), f1 - SKIRT_DOWN);
        for (const p of side > 0 ? [a, b, c, b, d, c, b, e, d, e, g, d] : [b, a, d, a, c, d, e, b, g, b, d, g]) {
          turf.pos.push(...p);
          turf.normal.push(0, 1, 0);
          turf.col.push(own[0] * shade, own[1] * shade, own[2] * shade);
        }
      };
      // The edge of the road: a short bank from the outermost edge down into the ground.
      // Inside a hairpin there is no gravel strip (the other leg is too close) and the
      // ground falls ~0.7 m at the asphalt edge; without this the road was a slab you could
      // see under. Elsewhere it sits under the grass.
      const [farLeft, leftLine, centre, rightLine, farRight] = STRIPS;
      // On a bridge over a drop the deck's kerb and parapets are the edge: a gravel shoulder
      // and an earth bank would hang in the air outside the parapet.
      const deck = overDrop(route, i0) && overDrop(route, j0);
      // On a roundabout's island side the ring's asphalt runs on: no shoulder or bank there.
      const ringLeft = marks ? (marks[i0] | marks[j0]) & MARK_LEFT_OFF : 0;
      const ringRight = marks ? (marks[i0] | marks[j0]) & MARK_RIGHT_OFF : 0;
      if (!deck && !ringLeft && !(crossing && over((-l0 - H) / 2 - 0.2, H))) {
        const parts = shoulderParts(i0, i, j, -1);
        if (narrow) laneVerge(-1, l0, l1);
        else gravel(-1, l0, l1, parts);
      }
      // The bike path has a dashed centre line and no edge lines; a concrete track has no lines at all.
      const broken = french && (i0 / STEP) % 2 > 0;
      const left = slab ? ground : broken ? C.asphalt : path || (crossing && over((farLeft + leftLine) / 2)) ? C.asphalt : C.line;
      const right = slab ? ground : path || broken ? C.asphaltAlt : crossing && over((rightLine + farRight) / 2) ? C.asphalt : C.line;
      const mk = marks ? marks[i0] | marks[j0] : 0;
      // Bola del Mundo's concrete slabs have no lines at any width.
      const ground0 = !route.surface ? 0 : slab ? route.surface[i0] & ~SURFACE_UNMARKED : route.surface[i0];
      if (deck && narrow) {
        laneVerge(-1, H, H);
        laneVerge(1, H, H);
      }
      if (ground0 & (SURFACE_CONCRETE | SURFACE_UNMARKED | SURFACE_GRID)) {
        if (ground0 & SURFACE_GRID) cattleGrid();
        else if (ground0 & SURFACE_CONCRETE) concrete(!!(ground0 & SURFACE_GROOVED));
        else {
          span(farLeft, centre, farLeft, centre, 0, 0, 0, 0, C.asphalt);
          span(centre, farRight, centre, farRight, 0, 0, 0, 0, crossing ? C.asphalt : C.asphaltAlt);
        }
      } else {
      span(leftLine, centre, leftLine, centre, 0, 0, 0, 0, slab ? groundAlt : ground);
      span(centre, rightLine, centre, rightLine, 0, 0, 0, 0, groundAlt);
      if (mk & (MARK_LEFT_BROKEN | MARK_LEFT_OFF | MARK_RIGHT_BROKEN | MARK_RIGHT_OFF)) {
        // Across a mouth the edge line is broken (2 m on, 2 m off, one sample each); on a
        // roundabout's island side it is left out.
        edgeLine(i, Math.min(i + 1, j), farLeft, leftLine, left, MARK_LEFT_BROKEN, MARK_LEFT_OFF, true);
        edgeLine(Math.min(i + 1, j), j, farLeft, leftLine, left, MARK_LEFT_BROKEN, MARK_LEFT_OFF, false);
        edgeLine(i, Math.min(i + 1, j), rightLine, farRight, right, MARK_RIGHT_BROKEN, MARK_RIGHT_OFF, true);
        edgeLine(Math.min(i + 1, j), j, rightLine, farRight, right, MARK_RIGHT_BROKEN, MARK_RIGHT_OFF, false);
      } else {
        span(farLeft, leftLine, farLeft, leftLine, 0, 0, 0, 0, left);
        span(rightLine, farRight, rightLine, farRight, 0, 0, 0, 0, right);
      }
      }
      if (!deck && !ringRight && !(crossing && over((r0 + H) / 2 + 0.2, H))) {
        const parts = shoulderParts(i0, i, j, 1);
        if (narrow) laneVerge(1, r0, r1);
        else gravel(1, r0, r1, parts);
      }
      // dashed centre line: 3 m dash every 9 m
      const sMeters = i0 * ROUTE_DS;
      if (slab && !crossing) {
        // The joint: 6 cm across the end of the slab.
        const n = Math.min(1, 0.06 / (STEP * ROUTE_DS));
        const mix = (p: number[], q: number[]) => [p[0] + (q[0] - p[0]) * n, p[1] + (q[1] - p[1]) * n, p[2] + (q[2] - p[2]) * n];
        const l = at(i, -H, 0.01);
        const r = at(i, H, 0.01);
        quad(l, r, mix(l, at(j, -H, 0.01)), mix(r, at(j, H, 0.01)), C.joint);
      }
      if (american && !slab && !path) {
        // A double yellow line all the way, on the lanes with only edge lines too.
        if (!(ground0 & (SURFACE_CONCRETE | SURFACE_UNMARKED)) && !(crossing && over(0, H)) && !(mk & MARK_NO_CENTRE)) {
          for (const c of [-0.11, 0.11]) quad(at(i, c - 0.05, 0.01), at(i, c + 0.05, 0.01), at(j, c - 0.05, 0.01), at(j, c + 0.05, 0.01), YELLOW);
        }
      } else if (!slab && sMeters % 9 < 4 && !(ground0 & (SURFACE_CONCRETE | SURFACE_UNMARKED | SURFACE_NO_CENTRE)) && !(crossing && over(0, H)) && !(mk & MARK_NO_CENTRE)) {
        if (path) quad(flat(i, -1, 0.06, 0.01), flat(i, 1, 0.06, 0.01), flat(j, -1, 0.06, 0.01), flat(j, 1, 0.06, 0.01), C.line);
        else quad(at(i, -0.07, 0.01), at(i, 0.07, 0.01), at(j, -0.07, 0.01), at(j, 0.07, 0.01), C.line);
      }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geom.computeVertexNormals();
    geom.computeBoundingSphere();
    const mesh = new THREE.Mesh(geom, material);
    mesh.position.set(ox, 0, oz);
    mesh.receiveShadow = true;
    group.add(mesh);
    if (turf.pos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(turf.pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(turf.col, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(turf.normal, 3));
      g.computeBoundingSphere();
      turfMaterial ??= skyLit(new THREE.MeshLambertMaterial({ vertexColors: true }));
      const bank = new THREE.Mesh(g, turfMaterial);
      bank.name = 'lane-bank';
      bank.position.set(ox, 0, oz);
      bank.receiveShadow = true;
      group.add(bank);
    }
  }
  return group;
}

/**
 * Inside a tunnel the asphalt darkens from the portal in, as the bore does, so the mouth reads
 * as a hole from outside; the lamp lights it from the bike. Under a gallery's roof a little.
 */
/** On a bridge long enough to have a drop under it (see BRIDGE_MIN_SPAN in terrainField). */
function overDrop(route: Route, i: number): boolean {
  if (!route.work || route.work[i] !== WORK_BRIDGE || !route.workIndex) return false;
  const w = route.works[route.workIndex[i]];
  return !!w && w.to - w.from >= BRIDGE_MIN_SPAN && route.workDepth![i] > 0.5;
}

function tunnelShade(route: Route, i: number): number {
  const work = route.work;
  if (!work || !route.workDepth) return 1;
  const depth = route.workDepth[i];
  if (depth <= 0) return 1;
  const t = Math.min(1, depth / 14);
  const fade = t * t * (3 - 2 * t);
  if (work[i] === WORK_TUNNEL) return 1 - 0.62 * fade;
  if (work[i] === WORK_GALLERY) return 1 - 0.3 * fade;
  return 1;
}

/** Right-hand lateral unit vector (forward x up) for a route sample, or a position between two. */
export function rightVector(route: Route, idx: number): [number, number] {
  const a = Math.floor(idx);
  if (a === idx) return [-route.tz[idx], route.tx[idx]];
  const u = idx - a;
  const tx = route.tx[a] + (route.tx[a + 1] - route.tx[a]) * u;
  const tz = route.tz[a] + (route.tz[a + 1] - route.tz[a]) * u;
  const l = Math.hypot(tx, tz) || 1;
  return [-tz / l, tx / l];
}
