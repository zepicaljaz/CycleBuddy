import * as THREE from 'three';
import type { Route } from '../routes/route';
import type { SideRing } from '../routes/types';
import { ROAD_HALF_WIDTH, SIDE_SINK, type TerrainField } from './terrainField';

/**
 * Roundabouts on and near a real route (`RouteDef.sideRings`, scripts/real-track/sideroads.mjs):
 * drawn whole, as built: a ring of asphalt round a central island, the island's outer band a
 * mountable apron of setts behind a low kerb (lorries run over it), its middle a grass mound
 * behind a taller kerb, a white edge line round the outside, broken where a road comes in.
 * Single-lane roundabouts are 27 to 55 m across, mini ones under 24 m with a painted dome
 * (FHWA / NCHRP 672 ranges; docs/REAL_ROADS.md → "Roundabouts").
 *
 * The ring's surface is a plane fitted to the ridden road where it rides round it (and to the
 * ground where it does not), and near the ridden road it takes the ridden road's own height
 * (`mouthHeight`), so the two meet flush. The island never reaches the ridden road: its kerb
 * keeps ISLAND_CLEAR off the asphalt's edge, and where there is no room it is a painted dome.
 */

/** Width of the mountable apron round the island; an island narrower than APRON_MIN is all apron. */
export const APRON = 1.4;
const APRON_MIN = 3.5;
/** The island's kerb keeps this far off the ridden road's asphalt. */
const ISLAND_CLEAR = 0.6;
/** Smallest island; below it a mini roundabout's painted dome. */
const ISLAND_MIN = 1.2;
/** Painted dome of a mini roundabout, radius. */
const DOME = 1.2;
/** Steepest plane a ring takes (rise per metre). */
const MAX_GRADE = 0.07;
/** Heights over the ring's asphalt: apron top, island kerb top. */
const APRON_UP = 0.07;
const KERB_UP = 0.2;
/** Ring shoulder like a side road's: gravel out and down, then the earth edge. */
const SHOULDER = 0.8;
const SHOULDER_DROP = 0.15;
const SKIRT_OUT = 0.3;
const SKIRT_DOWN = 1.0;

export interface PlannedRing extends SideRing {
  /** The ring's surface: height at the centre and the rise per metre east (x) and south (z). */
  y0: number;
  gx: number;
  gz: number;
  /** Island radius (its kerb, apron included); 0 for a mini roundabout (painted dome). */
  island: number;
  apron: number;
  /** Route sample nearest the centre (a hint for the ridden road's height near it). */
  hint: number;
  /** Runs of route samples whose road is in the ring, [from, to] inclusive, in order. */
  spans: [number, number][];
  /** Distance from the centre to the ridden road's centre line. */
  dRoute: number;
  /** Built mouths of the roads coming in: [from, to] metres along the ring's frame (sideRoads.ts). */
  openings: [number, number][];
}

export const ringOuter = (r: SideRing): number => r.r + r.w / 2;
export const ringHeight = (r: PlannedRing, x: number, z: number): number => r.y0 + r.gx * (x - r.x) + r.gz * (z - r.z);

/** A roundabout's surface plane, island and the ridden road's runs through it. */
export function planRing(route: Route, field: TerrainField, s: SideRing): PlannedRing {
  const outer = ringOuter(s);
  // Weighted least squares on y = a + gx·dx + gz·dz: the ridden road's samples in and round the
  // ring, and the ground (as a side road's surface) round its centre line, lightly.
  const m = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const v = [0, 0, 0];
  const add = (dx: number, dz: number, y: number, w: number) => {
    const f = [1, dx, dz];
    for (let i = 0; i < 3; i++) {
      v[i] += w * f[i] * y;
      for (let j = 0; j < 3; j++) m[i * 3 + j] += w * f[i] * f[j];
    }
  };
  const spans: [number, number][] = [];
  let dRoute = Infinity;
  let hint = -1;
  let onRoad = 0;
  let sumRoad = 0;
  for (let i = 0; i < route.count; i++) {
    const dx = route.x[i] - s.x;
    const dz = route.z[i] - s.z;
    const d = Math.hypot(dx, dz);
    if (d < dRoute) {
      dRoute = d;
      hint = i;
    }
    if (d > outer + 4) continue;
    add(dx, dz, route.y[i], 1);
    onRoad++;
    if (d <= outer + 1) {
      const last = spans[spans.length - 1];
      if (last && last[1] >= i - 2) last[1] = i;
      else spans.push([i, i]);
    }
  }
  const N = 16;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2;
    const dx = Math.cos(a) * s.r;
    const dz = Math.sin(a) * s.r;
    add(dx, dz, field.heightAt(s.x + dx, s.z + dz) + SIDE_SINK, onRoad >= 6 ? 0.15 : 1);
  }
  let [y0, gx, gz] = solve3(m, v);
  const g = Math.hypot(gx, gz);
  if (g > MAX_GRADE) {
    gx *= MAX_GRADE / g;
    gz *= MAX_GRADE / g;
  }
  if (onRoad) {
    // The ridden road wins: no offset from it on average where it runs through.
    for (let i = 0; i < route.count; i++) {
      const dx = route.x[i] - s.x;
      const dz = route.z[i] - s.z;
      if (Math.hypot(dx, dz) > outer + 4) continue;
      sumRoad += route.y[i] - (y0 + gx * dx + gz * dz);
    }
    y0 += sumRoad / onRoad;
  }
  // Exact distance to the ridden road's centre line near its nearest sample.
  const n = field.nearestRoad(s.x, s.z);
  if (n && n.d < dRoute) dRoute = n.d;
  let island = Math.min(s.r - s.w / 2, dRoute - ROAD_HALF_WIDTH - ISLAND_CLEAR);
  if (island < ISLAND_MIN) island = 0;
  const apron = island >= APRON_MIN ? APRON : island;
  return { ...s, y0, gx, gz, island, apron, hint, spans, dRoute, openings: [] };
}

function solve3(m: number[], v: number[]): [number, number, number] {
  // Ridge on the slopes keeps a ring that only the road's arc touches from tipping.
  const a = m.slice();
  a[4] += 1e-3 * (a[0] + 1);
  a[8] += 1e-3 * (a[0] + 1);
  const det = (q: number[]) =>
    q[0] * (q[4] * q[8] - q[5] * q[7]) - q[1] * (q[3] * q[8] - q[5] * q[6]) + q[2] * (q[3] * q[7] - q[4] * q[6]);
  const d = det(a);
  if (Math.abs(d) < 1e-9) return [v[0] / (a[0] || 1), 0, 0];
  const out: number[] = [];
  for (let c = 0; c < 3; c++) {
    const q = a.slice();
    for (let r = 0; r < 3; r++) q[r * 3 + c] = v[r];
    out.push(det(q) / d);
  }
  return [out[0], out[1], out[2]];
}

/** The field's records for a ring and its middle (count, flat half width, fade, then x, y, z). */
export function ringFieldRecords(r: PlannedRing, bench: number, fade: number): number[] {
  const out: number[] = [];
  const circle = (radius: number, half: number, fd: number, sink = 0) => {
    const N = Math.max(12, Math.ceil((2 * Math.PI * radius) / 4));
    out.push(N + 1, half, fd);
    for (let k = 0; k <= N; k++) {
      const a = (k / N) * Math.PI * 2;
      const x = r.x + Math.cos(a) * radius;
      const z = r.z + Math.sin(a) * radius;
      out.push(x, ringHeight(r, x, z) - sink, z);
    }
  };
  circle(r.r, r.w / 2 + bench, fade);
  // The middle (the island, or a mini roundabout's centre): two rings of the same plane, inner
  // and outer half, so the bench under it tilts with the ring.
  // An island drawn in off the ridden road leaves asphalt inside the ring: level out to the ring
  // there too, and lower. The road round a small ring on a slope is higher on one side, the ground
  // in the middle takes the nearer side's height and would come up through the asphalt (which
  // covers all of it).
  const inside = r.r - r.w / 2;
  const drawnIn = r.island > 0 && r.island < inside - 0.5;
  const mid = r.island > 0 ? (drawnIn ? inside : r.island + 0.3) : inside;
  const sink = drawnIn ? 0.6 : 0;
  if (mid > 0.5) {
    circle(mid / 4, mid / 4 + 0.05, 1, sink);
    circle((mid * 3) / 4, mid / 4 + 0.05, 3, sink);
  }
  return out;
}

const C = {
  asphalt: new THREE.Color(0x6a6866),
  line: new THREE.Color(0xe9e6dc),
  verge: new THREE.Color(0x8d8064),
  skirt: new THREE.Color(0x6f6450),
  setts: new THREE.Color(0x9a8a78),
  kerb: new THREE.Color(0xc9c5bb),
  grass: new THREE.Color(0x6f8a45),
  trunk: new THREE.Color(0x5b4632),
  crown: new THREE.Color(0x4f6b34),
  shrub: new THREE.Color(0x5f7c3a),
};

export interface RingDraw {
  /** Surface height at (x, z) before any lift: the ring's plane, eased onto the ridden road near it. */
  height(x: number, z: number): number;
  /** True where the ring's outer edge at (x, z) meets another road (an arm, or the ridden road). */
  open(x: number, z: number): boolean;
  /** Distance from (x, z) to the ridden road's centre line. */
  dMain(x: number, z: number): number;
  tri(a: number[], b: number[], c: number[], col: THREE.Color): void;
}

/** Draws one roundabout: ring, shoulder, edge line, apron, island (mound, tree, shrubs) or dome. */
export function drawRing(r: PlannedRing, out: RingDraw): void {
  const outer = ringOuter(r);
  const nA = Math.max(24, Math.ceil((2 * Math.PI * (outer + 1)) / 1.5));
  const ang = (a: number) => (a / nA) * Math.PI * 2;
  const pt = (a: number, rho: number, dy: number): number[] => {
    const t = ang(a);
    const x = r.x + Math.cos(t) * rho;
    const z = r.z + Math.sin(t) * rho;
    return [x, out.height(x, z) + dy, z];
  };
  /**
   * A band from radius r0 (dy0 over the surface) to r1 (dy1), in nR rings, round the whole
   * circle or only the steps `keep` allows. With r0 = r1 it is a kerb's face (inner edge on
   * top: facing out); with r0 < r1 and equal heights a flat band facing up.
   */
  const band = (r0: number, r1: number, dy0: number, dy1: number, col: THREE.Color, nR = 1, keep?: (a: number) => boolean) => {
    for (let a = 0; a < nA; a++) {
      if (keep && !keep(a)) continue;
      for (let k = 0; k < nR; k++) {
        const ra = r0 + ((r1 - r0) * k) / nR;
        const rb = r0 + ((r1 - r0) * (k + 1)) / nR;
        const ya = dy0 + ((dy1 - dy0) * k) / nR;
        const yb = dy0 + ((dy1 - dy0) * (k + 1)) / nR;
        const pa = pt(a, ra, ya);
        const pb = pt(a + 1, ra, ya);
        const qa = pt(a, rb, yb);
        const qb = pt(a + 1, rb, yb);
        out.tri(pa, pb, qa, col);
        out.tri(pb, qb, qa, col);
      }
    }
  };
  const mid = (a: number, rho: number): [number, number] => {
    const t = ang(a + 0.5);
    return [r.x + Math.cos(t) * rho, r.z + Math.sin(t) * rho];
  };
  // The ring's asphalt, in ~1.2 m bands so it follows the ridden road's surface near it.
  const inner = r.island;
  band(inner, outer, 0, 0, C.asphalt, Math.max(1, Math.ceil((outer - inner) / 1.2)));
  // Shoulder and earth edge round the outside, and the edge line; none where a road comes in.
  const closed = (a: number) => {
    const [x, z] = mid(a, outer + 0.4);
    return !out.open(x, z);
  };
  band(outer, outer + SHOULDER, 0, -SHOULDER_DROP, C.verge, 1, closed);
  band(outer + SHOULDER, outer + SHOULDER + SKIRT_OUT, -SHOULDER_DROP, -SHOULDER_DROP - SKIRT_DOWN, C.skirt, 1, closed);
  band(outer - 0.32, outer - 0.18, 0.012, 0.012, C.line, 1, (a) => {
    const [x, z] = mid(a, outer - 0.25);
    return closed(a) && out.dMain(x, z) > ROAD_HALF_WIDTH + 0.3;
  });
  if (!inner) {
    // A mini roundabout: a flush white dome in the middle, where the ridden road leaves room.
    if (r.dRoute > ROAD_HALF_WIDTH + DOME + 0.1) band(0, DOME, 0.015, 0.015, C.line, 2);
    return;
  }
  // The apron: setts behind a low kerb.
  band(inner, inner, APRON_UP, -0.02, C.kerb);
  band(inner - r.apron, inner, APRON_UP, APRON_UP, C.setts, Math.max(1, Math.ceil(r.apron / 1.2)));
  const core = inner - r.apron;
  if (core < 0.3) return;
  // The island: a taller kerb and a low grass mound.
  const mound = Math.min(0.8, core * 0.1);
  band(core, core, KERB_UP, APRON_UP - 0.02, C.kerb);
  band(0, core, KERB_UP + mound, KERB_UP, C.grass, Math.max(2, Math.ceil(core / 1.5)));
  const top = out.height(r.x, r.z) + KERB_UP + mound;
  // A tree in the middle of a big island, shrubs round a middle-sized one.
  if (core >= 4) tree(out, r.x, top, r.z, Math.min(3.2, core * 0.35));
  if (core >= 2.5) {
    const n = Math.min(10, Math.floor(core * 1.4));
    const ring = core >= 4 ? core * 0.7 : core * 0.5;
    for (let k = 0; k < n; k++) {
      const t = (k / n) * Math.PI * 2 + 0.3;
      const x = r.x + Math.cos(t) * ring;
      const z = r.z + Math.sin(t) * ring;
      const y = out.height(x, z) + KERB_UP + mound * (1 - ring / core);
      shrub(out, x, y - 0.05, z, 0.45 + 0.15 * ((k * 7) % 3));
    }
  }
}

/** A low-poly tree: a six-sided trunk and a crown of two six-sided cones. */
function tree(out: RingDraw, x: number, y: number, z: number, size: number): void {
  const trunkH = size * 0.55;
  cone(out, x, y - 0.1, z, 0.16 * size * 0.5 + 0.08, 0.1, trunkH + 0.1, 6, C.trunk);
  const cy = y + trunkH;
  cone(out, x, cy, z, size * 0.85, size * 0.95, size * 0.45, 6, C.crown, true);
  cone(out, x, cy + size * 0.45, z, size * 0.95, 0, size * 0.75, 6, C.crown);
}

function shrub(out: RingDraw, x: number, y: number, z: number, size: number): void {
  cone(out, x, y, z, size, size * 1.1, size * 0.5, 5, C.shrub, true);
  cone(out, x, y + size * 0.5, z, size * 1.1, 0, size * 0.7, 5, C.shrub);
}

/** A frustum from radius r0 at y to r1 at y + h, sides only (and a bottom cap when `cap`). */
function cone(out: RingDraw, x: number, y: number, z: number, r0: number, r1: number, h: number, n: number, col: THREE.Color, cap = false): void {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const b = ((k + 1) / n) * Math.PI * 2;
    const p0 = [x + Math.cos(a) * r0, y, z + Math.sin(a) * r0];
    const p1 = [x + Math.cos(b) * r0, y, z + Math.sin(b) * r0];
    const q0 = [x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1];
    const q1 = [x + Math.cos(b) * r1, y + h, z + Math.sin(b) * r1];
    // Faces out: going round with growing angle (x to z), bottom then top.
    out.tri(p0, q0, p1, col);
    if (r1 > 0) out.tri(p1, q0, q1, col);
    if (cap) out.tri([x, y, z], p0, p1, col);
  }
}
