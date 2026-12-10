import * as THREE from 'three';
import { routeCountry } from '../routes/real/loops';
import type { Route } from '../routes/route';
import { ROUTE_DS } from '../routes/route';
import { keepShared } from './materials';
import { ROAD_DEPTH, rightVector } from './road';
import type { Site } from './site';
import { MOUTH_FAR, mouthHeight, ROAD_HALF_WIDTH, SIDE_SINK, type TerrainField } from './terrainField';
import { smoothstep } from '../util/math';
import { MARK_LEFT_BROKEN, MARK_LEFT_OFF, MARK_NO_CENTRE, MARK_RIGHT_BROKEN, MARK_RIGHT_OFF } from './roadMarks';
import { JunctionSigns } from './junctionSigns';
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
  const runs: { w: number; gravel: boolean; pts: Float64Array; joins: [boolean, boolean]; atRing: [boolean, boolean] }[] = [];
  for (const r of route.def.sideRoads ?? []) {
    const flat = resample(r.p, STEP);
    // Split where the road would cross water (a ford, or a mapped lake the line skirts).
    let start = 0;
    const pushRun = (a: number, b: number) => {
      if (b - a < 2) return;
      runs.push({
        w: r.w,
        gravel: r.s === 1,
        pts: Float64Array.from(flat.slice(a * 2, b * 2)),
        joins: [!!(r.j & 1) && a === 0, !!(r.j & 2) && b * 2 === flat.length],
        atRing: [!!(r.j & 4) && a === 0, !!(r.j & 8) && b * 2 === flat.length],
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
    const road: PlannedRoad = { w: ring.w, gravel: false, ring, mouth: [false, false], pts, y, join: [false, false], toward: [0, 0, 0, 0] };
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
    const p = run.pts;
    const n = p.length / 2;
    const g = run.gravel ? 1 : 0;
    // The road a little proud of the ground it runs over, smoothed along its length.
    const ground = new Float64Array(n);
    for (let k = 0; k < n; k++) ground[k] = field.heightAt(p[k * 2], p[k * 2 + 1]) + SIDE_SINK;
    const base = smooth(ground, SMOOTH[g], STEP);
    // Heights it must take: the ridden road at a junction end, an earlier road where it meets one.
    const pins: [number, number][] = [];
    const join: [boolean, boolean] = [false, false];
    const mouth: [boolean, boolean] = [false, false];
    const toward: [number, number, number, number] = [0, 0, 0, 0];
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
      join[e] = true;
      mouth[e] = true;
      const ux = route.x[at.idx] - p[k * 2];
      const uz = route.z[at.idx] - p[k * 2 + 1];
      const ul = Math.hypot(ux, uz) || 1;
      toward[e * 2] = ux / ul;
      toward[e * 2 + 1] = uz / ul;
      // The ridden road's asphalt is 2 cm over its samples: the mouth lies just under it.
      pins.push([k, at.y]);
      junctions.push({ idx: at.idx, side: at.side, half: run.w / 2 + FLARE[g] });
      if (!run.gravel) breakEdge(at.idx, at.side, run.w / 2 + FLARE[g]);
    }
    // The ridden road wins at its own mouth: no other road's height within 8 m of it.
    const near = Math.ceil(8 / STEP);
    for (let k = 0; k < n; k++) {
      if ((join[0] && k <= near) || (join[1] && k >= n - 1 - near)) continue;
      const y = profiled.heightAt(p[k * 2], p[k * 2 + 1]);
      if (y === y) pins.push([k, y - UNDER]);
    }
    const y = pinned(base, pins);
    const road: PlannedRoad = { w: run.w, gravel: run.gravel, mouth, pts: p, y, join, toward };
    roads.push(road);
    profiled.add(road);
  }

  // The field's record per road: count, flat half width, fade, then x, y, z. A roundabout's
  // ring and its island have their own (roundabouts.ts).
  const extra = rings.flatMap((ring) => ringFieldRecords(ring, BENCH[0], FADE[0]));
  let size = extra.length;
  for (const r of roads) if (!r.ring) size += 3 + (r.pts.length / 2) * 3;
  const data = new Float32Array(size);
  let o = 0;
  for (const v of extra) data[o++] = v;
  for (const r of roads) {
    if (r.ring) continue;
    const n = r.pts.length / 2;
    const g = r.gravel ? 1 : 0;
    data[o++] = n;
    data[o++] = r.w / 2 + BENCH[g];
    data[o++] = FADE[g];
    for (let k = 0; k < n; k++) {
      data[o++] = r.pts[k * 2];
      data[o++] = r.y[k];
      data[o++] = r.pts[k * 2 + 1];
    }
  }
  field.setSideRoads(data);
  return { roads, junctions, rings, marks, field: data };
}

/** Keeps buildings and trees off the side roads and their shoulders. */
export function occupySideRoads(site: Site, plan: SideRoadPlan): void {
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
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.4, ...ROAD_DEPTH }),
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
  const clearSpot = (x: number, z: number) =>
    Number.isNaN(all0.heightAt(x, z, null, 1.1)) && main.nearest(x, z, field.nearestRoad(x, z)?.i ?? 0).d > ROAD_HALF_WIDTH + 1;
  const onIsle = (x: number, y: number, z: number, fx: number, fz: number) => {
    if (clearSpot(x, z) || main.nearest(x, z, field.nearestRoad(x, z)?.i ?? 0).d > ROAD_HALF_WIDTH + 0.6) signs.keepRight(x, y, z, fx, fz, leftHand);
  };
  // Every road, to leave a wider road's shoulder out where a narrower one comes in.
  const all = new Profiled();
  for (const r of plan.roads) all.add(r);
  for (const r of plan.roads) {
    if (r.ring) continue;
    const rows = sideRoadRows(field, r);
    for (const row of rows) {
      // Which sections reach the mouth's zone beside the ridden road (and the sample nearest).
      const reach = Math.max(row.left, row.right) + row.shoulder + SKIRT_OUT;
      const n = field.nearestRoad(row.x, row.z);
      row.main = n && n.d < MOUTH_FAR + reach + ISLE_MAX ? n.i : -1;
      if (row.main >= 0 && !r.gravel) row.isle = isleBeside(main, route, row);
    }
    const c = cellOf(r.pts[0], r.pts[1]);
    const strip = new Strip(c, main);
    for (let k = 1; k < rows.length; k++) {
      const a = rows[k - 1];
      const b = rows[k];
      strip.cell = cellOf((a.x + b.x) / 2, (a.z + b.z) / 2);
      const quad = (la: number, lb: number, ya0: number, yb0: number, la1: number, lb1: number, ya1: number, yb1: number, col: THREE.Color, t1 = 1, t0 = 0) =>
        strip.quad(a, b, la, lb, ya0, yb0, la1, lb1, ya1, yb1, col, t0, t1);
      const surface = r.gravel ? C.gravel : k % 7 ? C.asphalt : C.asphaltAlt;
      quad(-a.left, a.right, 0, 0, -b.left, b.right, 0, 0, surface);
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
    if (r.w >= GIVE_WAY_MIN) {
      for (const e of [0, 1] as const) {
        if (!r.mouth[e] || rows.length < 4) continue;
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
        for (let l = l0; l < l1 - 0.2; l += 0.9) {
          const m = Math.min(l + 0.5, l1);
          strip.quad(a, b, l, m, LINE_LIFT, LINE_LIFT, l, m, LINE_LIFT, LINE_LIFT, C.line, t0, t1);
        }
        // Its sign, a section back, beside the lane coming in, facing the traffic in it.
        const back = e === 0 ? rows[3] : rows[rows.length - 4];
        if (back) {
          const side = right ? 1 : -1;
          const off = side * ((side > 0 ? back.right : back.left) + back.shoulder + 0.6);
          const x = back.x + back.nx * off;
          const z = back.z + back.nz * off;
          // Heading in is along the rows at the far end: the sign faces back along them.
          const fx = (e === 1 ? -1 : 1) * back.nz;
          const fz = (e === 1 ? -1 : 1) * -back.nx;
          if (clearSpot(x, z)) signs.giveWay(x, field.surfaceHeight(x, z), z, fx, fz);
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
    drawRing(ring, {
      height: (x, z) => main.height(x, z, ringHeight(ring, x, z), ring.hint),
      dMain,
      open: (x, z) => !Number.isNaN(all.heightAt(x, z, road, -0.3)) || dMain(x, z) < ROAD_HALF_WIDTH + 1.6,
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
    if (r.mouth[0]) toMouth = along[k];
    if (r.mouth[1]) toMouth = Math.min(toMouth, total - along[k]);
    const m = Math.min(1, toMouth / FLARE_LEN);
    const flare = FLARE[g] * (1 - m) * (1 - m);
    const half = r.w / 2 + flare;
    // A side turned away from the ridden road (a road merging at a shallow angle) gets no flare:
    // it would spread over the grass. Facing it, or square to it, the corner is rounded out.
    let fl = 1;
    let fr = 1;
    if (flare > 0) {
      const e = r.mouth[0] && (!r.mouth[1] || along[k] <= total - along[k]) ? 0 : 1;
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
    rows.push({ x, z, nx: -tz, nz: tx, y, left: r.w / 2 + flare * fl, right: r.w / 2 + flare * fr, shoulder, main: -1, isle: 0, merge: 0 });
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
    if (!r.mouth[e] || rows.length < 2) continue;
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
class MainRoad {
  constructor(
    private readonly route: Route,
    private readonly field: TerrainField,
  ) {}

  /** A side road's height `own` at (x, z), eased onto the ridden road's surface near it. */
  height(x: number, z: number, own: number, hint: number): number {
    const n = this.nearest(x, z, hint);
    if (n.i < 0) return own;
    return mouthHeight(own, n.elev, n.d, !!this.route.work?.[n.i]);
  }

  /** The ridden road's centre line nearest (x, z): distance, height of its samples there, sample, point. */
  nearest(x: number, z: number, hint: number): { d: number; elev: number; i: number; px: number; pz: number } {
    const r = this.route;
    const n = r.count;
    let bestD = Infinity;
    let bestE = 0;
    let bestI = -1;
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
          px = r.x[i] + vx * t;
          pz = r.z[i] + vz * t;
          moved = o <= -9 || o >= 8;
        }
      }
      if (!moved) break;
      centre = bestI;
    }
    // Off its asphalt near the hint: the road may come back closer elsewhere (round a
    // roundabout, a bend further on), so ask the field too.
    if (bestD > ROAD_HALF_WIDTH) {
      const f = this.field.nearestRoad(x, z);
      if (f && f.d < bestD) {
        bestD = f.d;
        bestE = f.elev;
        bestI = f.i;
        px = r.x[f.i];
        pz = r.z[f.i];
      }
    }
    if (bestI < 0) return { d: Infinity, elev: 0, i: -1, px: x, pz: z };
    return { d: bestD, elev: bestE, i: bestI, px, pz };
  }
}

/**
 * Strips of a side road between two of its sections, into one map cell's buffers. Near the
 * ridden road each strip is cut into ~1 m cells, every corner on the ridden road's own surface
 * (`mouthHeight`), so a mouth follows its grade and never comes up through its asphalt.
 */
class Strip {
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
    return [x, (near ? this.main.height(x, z, base, a.main >= 0 ? a.main : b.main) : base) + dy, z];
  }

  /**
   * From offset la to lb (left to right) at heights ya/yb over row a, to la1..lb1 over row b,
   * over the share t0..t1 of the way (a dash, a line across). With la = lb it is a face standing
   * up: facing left when it rises from a to b (yb > ya), right when it falls.
   */
  quad(a: SideRow, b: SideRow, la: number, lb: number, ya0: number, yb0: number, la1: number, lb1: number, ya1: number, yb1: number, col: THREE.Color, t0 = 0, t1 = 1): void {
    const near = a.main >= 0 || b.main >= 0;
    const nu = near ? Math.max(1, Math.ceil(Math.max(lb - la, lb1 - la1) / MOUTH_CELL)) : 1;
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
  // Its kerb a little off the asphalt's edge (a gutter), clear of it on a bend too.
  return side * (n.d - ROAD_HALF_WIDTH - 0.2);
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
