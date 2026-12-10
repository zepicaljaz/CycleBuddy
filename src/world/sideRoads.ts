import * as THREE from 'three';
import type { Route } from '../routes/route';
import { ROUTE_DS } from '../routes/route';
import { keepShared } from './materials';
import { ROAD_DEPTH, rightVector } from './road';
import type { Site } from './site';
import { MOUTH_FAR, mouthHeight, ROAD_HALF_WIDTH, SIDE_SINK, type TerrainField } from './terrainField';
import { smoothstep } from '../util/math';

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

const C = {
  asphalt: new THREE.Color(0x6a6866),
  asphaltAlt: new THREE.Color(0x666462),
  line: new THREE.Color(0xe9e6dc),
  verge: new THREE.Color(0x8d8064),
  skirt: new THREE.Color(0x6f6450),
  gravel: new THREE.Color(0x9a8d74),
  gravelEdge: new THREE.Color(0x887b62),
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
  /** Points every STEP metres: x, z. */
  pts: Float64Array;
  /** Height of the asphalt (or gravel) at each point. */
  y: Float64Array;
  /** Per end: joins the ridden road there. */
  join: [boolean, boolean];
  /** Per end that joins: unit vector from the end toward the ridden road's centre line (x, z). */
  toward: [number, number, number, number];
}

export interface SideRoadPlan {
  roads: PlannedRoad[];
  junctions: SideJunction[];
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
  const runs: { w: number; gravel: boolean; pts: Float64Array; joins: [boolean, boolean] }[] = [];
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
  const profiled = new Profiled();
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
    const toward: [number, number, number, number] = [0, 0, 0, 0];
    for (const e of [0, 1] as const) {
      if (!run.joins[e]) continue;
      const k = e === 0 ? 0 : n - 1;
      const at = joinAt(route, field, p[k * 2], p[k * 2 + 1]);
      // Into a tunnel or onto a bridge there is no junction; the road just ends.
      if (!at || route.work?.[at.idx]) continue;
      join[e] = true;
      const ux = route.x[at.idx] - p[k * 2];
      const uz = route.z[at.idx] - p[k * 2 + 1];
      const ul = Math.hypot(ux, uz) || 1;
      toward[e * 2] = ux / ul;
      toward[e * 2 + 1] = uz / ul;
      // The ridden road's asphalt is 2 cm over its samples: the mouth lies just under it.
      pins.push([k, at.y]);
      junctions.push({ idx: at.idx, side: at.side, half: run.w / 2 + FLARE[g] });
    }
    // The ridden road wins at its own mouth: no other road's height within 8 m of it.
    const mouth = Math.ceil(8 / STEP);
    for (let k = 0; k < n; k++) {
      if ((join[0] && k <= mouth) || (join[1] && k >= n - 1 - mouth)) continue;
      const y = profiled.heightAt(p[k * 2], p[k * 2 + 1]);
      if (y === y) pins.push([k, y - UNDER]);
    }
    const y = pinned(base, pins);
    const road: PlannedRoad = { w: run.w, gravel: run.gravel, pts: p, y, join, toward };
    roads.push(road);
    profiled.add(road);
  }

  // The field's record per road: count, flat half width, fade, then x, y, z.
  let size = 0;
  for (const r of roads) size += 3 + (r.pts.length / 2) * 3;
  const data = new Float32Array(size);
  let o = 0;
  for (const r of roads) {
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
  return { roads, junctions, field: data };
}

/** Keeps buildings and trees off the side roads and their shoulders. */
export function occupySideRoads(site: Site, plan: SideRoadPlan): void {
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
  // Every road, to leave a wider road's shoulder out where a narrower one comes in.
  const all = new Profiled();
  for (const r of plan.roads) all.add(r);
  for (const r of plan.roads) {
    const rows = sideRoadRows(field, r);
    // Which sections reach the mouth's zone beside the ridden road (and the sample nearest).
    for (const row of rows) {
      const reach = Math.max(row.left, row.right) + row.shoulder + SKIRT_OUT;
      const n = field.nearestRoad(row.x, row.z);
      row.main = n && n.d < MOUTH_FAR + reach ? n.i : -1;
    }
    for (let k = 1; k < rows.length; k++) {
      const a = rows[k - 1];
      const b = rows[k];
      const c = cellOf((a.x + b.x) / 2, (a.z + b.z) / 2);
      // A strip from offset l0 to l1 (left to right) at heights over each row, from row a to row b
      // (or the first `upTo` share of the way, for a dash).
      // A strip from offset la to lb (left to right) at heights ya/yb over row a, to la1..lb1 over
      // row b (or the first `upTo` share of the way, for a dash). Near the ridden road it is cut
      // into ~1 m cells, each corner on the ridden road's own surface (`mouthHeight`), so the
      // mouth follows its grade and never comes up through its asphalt.
      const quad = (la: number, lb: number, ya0: number, yb0: number, la1: number, lb1: number, ya1: number, yb1: number, col: THREE.Color, upTo = 1) => {
        const near = a.main >= 0 || b.main >= 0;
        const nu = near ? Math.max(1, Math.ceil(Math.max(lb - la, lb1 - la1) / MOUTH_CELL)) : 1;
        const nv = near ? Math.max(1, Math.ceil((Math.hypot(b.x - a.x, b.z - a.z) * upTo) / MOUTH_CELL)) : 1;
        const hint = a.main >= 0 ? a.main : b.main;
        const corner = (u: number, v: number): number[] => {
          const t = v * upTo;
          const lA = la + (lb - la) * u;
          const lB = la1 + (lb1 - la1) * u;
          const x = a.x + a.nx * lA + (b.x + b.nx * lB - a.x - a.nx * lA) * t;
          const z = a.z + a.nz * lA + (b.z + b.nz * lB - a.z - a.nz * lA) * t;
          const base = a.y + (b.y - a.y) * t;
          const dy = ya0 + (yb0 - ya0) * u + (ya1 + (yb1 - ya1) * u - ya0 - (yb0 - ya0) * u) * v;
          return [x, (near ? main.height(x, z, base, hint) : base) + dy, z];
        };
        let prev: number[][] = [];
        for (let j = 0; j <= nv; j++) {
          const line: number[][] = [];
          for (let i = 0; i <= nu; i++) line.push(corner(i / nu, j / nv));
          if (j > 0) {
            for (let i = 0; i < nu; i++) {
              // Right is (nx, nz) = (-tz, tx): going a → b with l growing to the right, p0 p1 p2 faces up.
              const p0 = prev[i];
              const p1 = prev[i + 1];
              const p2 = line[i];
              const p3 = line[i + 1];
              for (const v of [p0, p1, p2, p1, p3, p2]) {
                c.pos.push(v[0] - c.cx, v[1], v[2] - c.cz);
                c.col.push(col.r, col.g, col.b);
              }
            }
          }
          prev = line;
        }
      };
      const surface = r.gravel ? C.gravel : k % 7 ? C.asphalt : C.asphaltAlt;
      quad(-a.left, a.right, 0, 0, -b.left, b.right, 0, 0, surface);
      if (r.gravel) {
        // A low edge in the track's own colour, so the strip never shows its side over a dip.
        quad(-a.left - 0.15, -a.left, -0.2, 0, -b.left - 0.15, -b.left, -0.2, 0, C.gravelEdge);
        quad(a.right, a.right + 0.15, 0, -0.2, b.right, b.right + 0.15, 0, -0.2, C.gravelEdge);
        continue;
      }
      const ad = -SHOULDER_DROP * (a.shoulder / SHOULDER);
      const bd = -SHOULDER_DROP * (b.shoulder / SHOULDER);
      for (const side of [-1, 1]) {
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
      const lift = 0.012;
      if (r.w >= 5.5 && k % 3 === 1) {
        const L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        quad(-0.07, 0.07, lift, lift, -0.07, 0.07, lift, lift, C.line, Math.min(1, 3 / L));
      }
      if (r.w >= 6.5) {
        quad(-a.left + 0.13, -a.left + 0.25, lift, lift, -b.left + 0.13, -b.left + 0.25, lift, lift, C.line);
        quad(a.right - 0.25, a.right - 0.13, lift, lift, b.right - 0.25, b.right - 0.13, lift, lift, C.line);
      }
    }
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
    },
  };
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
    if (r.join[0]) toMouth = along[k];
    if (r.join[1]) toMouth = Math.min(toMouth, total - along[k]);
    const m = Math.min(1, toMouth / FLARE_LEN);
    const flare = FLARE[g] * (1 - m) * (1 - m);
    const half = r.w / 2 + flare;
    // A side turned away from the ridden road (a road merging at a shallow angle) gets no flare:
    // it would spread over the grass. Facing it, or square to it, the corner is rounded out.
    let fl = 1;
    let fr = 1;
    if (flare > 0) {
      const e = r.join[0] && along[k] <= total - along[k] ? 0 : 1;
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
    rows.push({ x, z, nx: -tz, nz: tx, y, left: r.w / 2 + flare * fl, right: r.w / 2 + flare * fr, shoulder, main: -1 });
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
    if (!r.join[e] || rows.length < 2) continue;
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
    const r = this.route;
    const n = r.count;
    let bestD = Infinity;
    let bestE = 0;
    let bestI = -1;
    for (let o = -10; o < 10; o++) {
      const i = (hint + o + n) % n;
      const j = (i + 1) % n;
      const vx = r.x[j] - r.x[i];
      const vz = r.z[j] - r.z[i];
      const l2 = vx * vx + vz * vz;
      if (l2 < 1e-6 || l2 > 100) continue;
      const t = Math.max(0, Math.min(1, ((x - r.x[i]) * vx + (z - r.z[i]) * vz) / l2));
      const d = Math.hypot(r.x[i] + vx * t - x, r.z[i] + vz * t - z);
      if (d < bestD) {
        bestD = d;
        bestE = r.y[i] + (r.y[j] - r.y[i]) * t;
        bestI = i;
      }
    }
    // Far along from the hint (a bend brings the road back): ask the field.
    if (bestD > MOUTH_FAR + 6) {
      const f = this.field.nearestRoad(x, z);
      if (!f) return own;
      bestD = f.d;
      bestE = f.elev;
      bestI = f.i;
    }
    if (bestI < 0) return own;
    return mouthHeight(own, bestE, bestD, !!r.work?.[bestI]);
  }
}

/** Half the ridden road's width plus the margin a rail keeps from a side road's edge. */
export const JUNCTION_CLEAR = ROAD_HALF_WIDTH;
