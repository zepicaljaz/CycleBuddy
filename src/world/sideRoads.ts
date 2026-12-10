import * as THREE from 'three';
import type { Route } from '../routes/route';
import { ROUTE_DS } from '../routes/route';
import { keepShared } from './materials';
import { ROAD_DEPTH, rightVector } from './road';
import type { Site } from './site';
import { ROAD_HALF_WIDTH, type TerrainField } from './terrainField';

/**
 * Side roads of a real route: the OpenStreetMap roads that meet, cross or pass near it
 * (`RouteDef.sideRoads`, scripts/real-track/sideroads.mjs). Drawn for the look only.
 *
 * Each road is a ribbon laid on the drawn ground: every vertex sits on the grass mesh
 * (`surfaceHeight`, the chunk builder's own triangles) or the true height, whichever is higher,
 * plus a few centimetres, so the ground never covers it and it never hangs in the air. Three
 * vertices across, so a road over a crest does not cut through it. Where a road joins the
 * ridden one it runs into the ridden road's edge at its height. Trees and buildings keep off
 * (`occupySideRoads`), and the rails along the ridden road leave the mouth open (`junctions`).
 *
 * Rules: docs/REAL_ROADS.md → "Side roads".
 */

/** Spacing of the ribbon's cross-sections along a road, metres. */
const STEP = 4;
/** Over the ground by this much (plus the depth offset of the road's material). */
const LIFT = 0.07;
/** A road joining the ridden one blends to its height over this distance. */
const BLEND = 10;
/** Map cells the meshes are split into (each culled on its own). */
const CELL = 400;
/** Past this distance a cell is hidden: a road a few metres wide is under a pixel there. */
const RANGE = 2600;

const ASPHALT = new THREE.Color(0x6c6a67);
const ASPHALT_ALT = new THREE.Color(0x676562);
const GRAVEL = new THREE.Color(0x9a8d74);
const LINE = new THREE.Color(0xe4e1d6);

export interface SideJunction {
  /** Route sample index where the road joins, and the side (+1 right of travel). */
  idx: number;
  side: -1 | 1;
  /** Half the side road's width, metres. */
  half: number;
}

interface PlannedRoad {
  w: number;
  gravel: boolean;
  /** Points every STEP metres: x, z. */
  pts: Float64Array;
  /** Height to blend to at each end (NaN: no junction), and the route sample there. */
  join: [number, number];
}

export interface SideRoadPlan {
  roads: PlannedRoad[];
  junctions: SideJunction[];
}

function resample(p: number[], step: number): number[] {
  const out = [p[0], p[1]];
  let carry = 0;
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2];
    const az = p[i - 1];
    const bx = p[i];
    const bz = p[i + 1];
    const L = Math.hypot(bx - ax, bz - az);
    let t = step - carry;
    while (t < L - 0.25) {
      out.push(ax + ((bx - ax) * t) / L, az + ((bz - az) * t) / L);
      t += step;
    }
    carry = L - (t - step);
    out.push(bx, bz);
    carry = 0;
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

/** Where each side road runs and where it joins the ridden road. No geometry yet. */
export function planSideRoads(route: Route, field: TerrainField): SideRoadPlan {
  const roads: PlannedRoad[] = [];
  const junctions: SideJunction[] = [];
  for (const r of route.def.sideRoads ?? []) {
    const flat = resample(r.p, STEP);
    // Split where the road would cross water (a ford, or a mapped lake the line skirts).
    let start = 0;
    const pushRun = (a: number, b: number) => {
      if (b - a < 2) return;
      const pts = Float64Array.from(flat.slice(a * 2, b * 2));
      const join: [number, number] = [NaN, NaN];
      const ends: [number, number][] = [[0, (r.j & 1) && a === 0 ? 1 : 0], [b - a - 1, (r.j & 2) && b * 2 === flat.length ? 1 : 0]];
      ends.forEach(([k, joins], e) => {
        if (!joins) return;
        const at = joinAt(route, field, pts[k * 2], pts[k * 2 + 1]);
        // Into a tunnel or onto a bridge there is no junction; the road just ends.
        if (!at || route.work?.[at.idx]) return;
        join[e] = at.y;
        junctions.push({ idx: at.idx, side: at.side, half: r.w / 2 });
      });
      roads.push({ w: r.w, gravel: r.s === 1, pts, join });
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
  return { roads, junctions };
}

/** Keeps buildings and trees off the side roads. */
export function occupySideRoads(site: Site, plan: SideRoadPlan): void {
  for (const r of plan.roads) {
    const p = r.pts;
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
      site.occupy((ax + bx) / 2, (az + bz) / 2, yaw, len + 1, r.w + 1.2, 1.2);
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

/** The ribbons, in map cells. Call after the ground's clearings, pads and walls are set. */
export function buildSideRoads(field: TerrainField, plan: SideRoadPlan): SideRoadMeshes {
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
  const ground = (x: number, z: number) => Math.max(field.surfaceHeight(x, z), field.heightAt(x, z)) + LIFT;

  for (const r of plan.roads) {
    const p = r.pts;
    const n = p.length / 2;
    const half = r.w / 2;
    // Distance of each point from each end, for the blend into the ridden road.
    const along = new Float64Array(n);
    for (let k = 1; k < n; k++) along[k] = along[k - 1] + Math.hypot(p[k * 2] - p[k * 2 - 2], p[k * 2 + 1] - p[k * 2 - 1]);
    const total = along[n - 1];
    const rows: number[][] = [];
    for (let k = 0; k < n; k++) {
      const a = Math.max(0, k - 1);
      const b = Math.min(n - 1, k + 1);
      let tx = p[b * 2] - p[a * 2];
      let tz = p[b * 2 + 1] - p[a * 2 + 1];
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      const nx = -tz;
      const nz = tx;
      const x = p[k * 2];
      const z = p[k * 2 + 1];
      const row: number[] = [];
      for (const o of [-half, 0, half]) {
        const vx = x + nx * o;
        const vz = z + nz * o;
        let y = ground(vx, vz);
        // Into the ridden road: its own height at the edge, then down (or up) onto the ground.
        for (const e of [0, 1] as const) {
          const jy = r.join[e];
          if (!Number.isFinite(jy)) continue;
          const d = e === 0 ? along[k] : total - along[k];
          if (d >= BLEND) continue;
          const t = d / BLEND;
          const s = t * t * (3 - 2 * t);
          y = jy + 0.03 + (y - jy - 0.03) * s;
        }
        row.push(vx, y, vz);
      }
      rows.push(row);
    }
    const base = r.gravel ? GRAVEL : ASPHALT;
    for (let k = 1; k < n; k++) {
      const r0 = rows[k - 1];
      const r1 = rows[k];
      const c = cellOf((r0[3] + r1[3]) / 2, (r0[5] + r1[5]) / 2);
      const color = r.gravel || k % 7 ? base : ASPHALT_ALT;
      for (const [i0, i1] of [[0, 1], [1, 2]]) {
        // Two triangles per strip, wound to face up.
        const a = [r0[i0 * 3], r0[i0 * 3 + 1], r0[i0 * 3 + 2]];
        const b = [r0[i1 * 3], r0[i1 * 3 + 1], r0[i1 * 3 + 2]];
        const d = [r1[i0 * 3], r1[i0 * 3 + 1], r1[i0 * 3 + 2]];
        const e = [r1[i1 * 3], r1[i1 * 3 + 1], r1[i1 * 3 + 2]];
        const ux = b[0] - a[0];
        const uz = b[2] - a[2];
        const vx = d[0] - a[0];
        const vz = d[2] - a[2];
        const up = uz * vx - ux * vz >= 0;
        const tri = up ? [a, b, d, b, e, d] : [a, d, b, b, d, e];
        for (const v of tri) {
          c.pos.push(v[0] - c.cx, v[1], v[2] - c.cz);
          c.col.push(color.r, color.g, color.b);
        }
      }
      // Dashed centre line on the wider paved roads: 3 m in every 9 m.
      if (!r.gravel && r.w >= 6 && k % 3 === 1) {
        const lift = 0.012;
        const a = [r0[3], r0[4] + lift, r0[5]];
        const d = [r1[3], r1[4] + lift, r1[5]];
        const dx = d[0] - a[0];
        const dz = d[2] - a[2];
        const L = Math.hypot(dx, dz) || 1;
        const ox = (-dz / L) * 0.07;
        const oz = (dx / L) * 0.07;
        const end = Math.min(1, 3 / L);
        const q = [
          [a[0] - ox, a[1], a[2] - oz],
          [a[0] + ox, a[1], a[2] + oz],
          [a[0] + dx * end - ox, a[1] + (d[1] - a[1]) * end, a[2] + dz * end - oz],
          [a[0] + dx * end + ox, a[1] + (d[1] - a[1]) * end, a[2] + dz * end + oz],
        ];
        const ux = q[1][0] - q[0][0];
        const uz = q[1][2] - q[0][2];
        const vx = q[2][0] - q[0][0];
        const vz = q[2][2] - q[0][2];
        const up = uz * vx - ux * vz >= 0;
        const tri = up ? [q[0], q[1], q[2], q[1], q[3], q[2]] : [q[0], q[2], q[1], q[1], q[2], q[3]];
        for (const v of tri) {
          c.pos.push(v[0] - c.cx, v[1], v[2] - c.cz);
          c.col.push(LINE.r, LINE.g, LINE.b);
        }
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

/** Half the ridden road's width plus the margin a rail keeps from a side road's edge. */
export const JUNCTION_CLEAR = ROAD_HALF_WIDTH;
