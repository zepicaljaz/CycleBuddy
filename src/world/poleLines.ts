import * as THREE from 'three';
import { prepare, type Prepared } from './batch';
import { paint, placement, tube, v3 } from './geometry';
import type { Model } from './materials';
import { cableMaterial } from './powerLines';
import { keepShared } from './materials';
import type { Site } from './site';

/**
 * Medium-voltage lines (20 kV) on single poles, pole by pole where OpenStreetMap maps them
 * (`power=minor_line`): a wooden pole with a crossarm and three wires, or a slim steel mast where
 * the map has a tower. Only for a road whose line is picked in scripts/real-track/objects.mjs
 * (`POLE_LINES`); the big lattice lines are powerLines.ts. Rules: docs/WORLD_OBJECTS.md → "Pole lines".
 */

/** Height of the crossarm, how far the outer wires hang either side, and the middle wire's height. */
const WOOD = { arm: 10.4, reach: 1.15, top: 11.3 };
const STEEL = { arm: 12.6, reach: 1.25, top: 13.6 };
/** The lowest wire stays this far over the ground (a real 20 kV line keeps 5-6 m) and over the road. */
export const POLE_CLEAR = 5;
export const POLE_ROAD_CLEAR = 7;
/** Sag as a share of the span; a line across a steep valley is strung tight. */
const SAG = 0.016;
/** Nothing nearer the road's centre line than this. */
const ROAD_OFF = 5.6;
/** A pole is raised at most this much (a taller pole) before one is added in the span. */
const TALLER = 1.5;

export interface Pole {
  x: number;
  y: number;
  z: number;
  yaw: number;
  steel: boolean;
  /** Height factor. */
  tall: number;
}

/** One mapped line: x, z and 1 for a steel mast, in order. */
export type PolePoints = [number, number, number][];

let wood: Prepared | null = null;
let steel: Prepared | null = null;
let wireMat: THREE.LineBasicMaterial | null = null;

/** The line runs along the model's X; the crossarm along Z. */
function poleModel(isSteel: boolean): Prepared {
  const k = isSteel ? STEEL : WOOD;
  const parts: Model = [];
  const bar = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, c: number, n = 6) => parts.push({ geom: paint(tube(a, b, r0, r1, n), c), mat: 'matte' });
  if (isSteel) {
    // A square lattice mast: four legs drawn in to the top, zigzag braces a face.
    const half = (y: number) => 0.55 - (0.37 * y) / k.top;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bar(v3(sx * half(-1.5), -1.5, sz * half(-1.5)), v3(sx * half(k.top), k.top, sz * half(k.top)), 0.05, 0.04, 0x8b9399, 4);
    for (let i = 0; i < 9; i++) {
      const y0 = (k.top * i) / 9, y1 = (k.top * (i + 1)) / 9, s = i % 2 ? 1 : -1;
      const [a, b] = [half(y0), half(y1)];
      bar(v3(s * a, y0, a), v3(-s * b, y1, b), 0.025, 0.025, 0x7b848a, 3);
      bar(v3(-s * a, y0, -a), v3(s * b, y1, -b), 0.025, 0.025, 0x7b848a, 3);
      bar(v3(a, y0, -s * a), v3(b, y1, s * b), 0.025, 0.025, 0x7b848a, 3);
      bar(v3(-a, y0, s * a), v3(-b, y1, -s * b), 0.025, 0.025, 0x7b848a, 3);
    }
  } else bar(v3(0, -1.5, 0), v3(0, k.top - 0.35, 0), 0.17, 0.11, 0x6d5742, 7);
  const arm = isSteel ? 0x7b848a : 0x59483a;
  bar(v3(0, k.arm - 0.25, -k.reach - 0.12), v3(0, k.arm - 0.25, k.reach + 0.12), 0.07, 0.07, arm, 4);
  for (const z of [-1, 1]) {
    bar(v3(0, k.arm - 0.95, 0), v3(0, k.arm - 0.3, z * k.reach * 0.7), 0.035, 0.035, arm, 3);
    bar(v3(0, k.arm - 0.22, z * k.reach), v3(0, k.arm, z * k.reach), 0.075, 0.05, 0x6e3f2a, 6);
  }
  bar(v3(0, k.top - 0.4, 0), v3(0, k.top, 0), 0.075, 0.05, 0x6e3f2a, 6);
  return prepare(parts);
}

/** Where wire `w` (0, 1 the outer two, 2 the middle one) is tied to a pole. */
export function tie(p: Pole, w: number): THREE.Vector3 {
  const k = p.steel ? STEEL : WOOD;
  if (w === 2) return v3(p.x, p.y + k.top * p.tall, p.z);
  const side = w ? 1 : -1;
  return v3(p.x + Math.sin(p.yaw) * k.reach * side, p.y + k.arm * p.tall, p.z + Math.cos(p.yaw) * k.reach * side);
}

/** A point of a wire between two poles. */
export function wireAt(a: Pole, b: Pole, w: number, t: number): THREE.Vector3 {
  const p = tie(a, w).lerp(tie(b, w), t);
  p.y -= Math.hypot(b.x - a.x, b.z - a.z) * SAG * 4 * t * (1 - t);
  return p;
}

/** Where a span's wires come lowest over the ground or the road, against what they must keep. */
function lowest(site: Site, a: Pole, b: Pole): { t: number; room: number } {
  const n = Math.max(6, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 4));
  let t = 0.5;
  let room = Infinity;
  for (let k = 1; k < n; k++) {
    for (const w of [0, 1]) {
      const p = wireAt(a, b, w, k / n);
      const road = site.field.nearestRoad(p.x, p.z);
      let r = p.y - site.ground(p.x, p.z) - POLE_CLEAR;
      if (road && road.d < 5) r = Math.min(r, p.y - site.route.y[road.i] - POLE_ROAD_CLEAR);
      if (r < room) {
        room = r;
        t = k / n;
      }
    }
  }
  return { t, room };
}

/** The poles of a mapped line as they stand: off the asphalt, tall enough, one more where a span would touch the hill. */
export function planPoles(site: Site, points: PolePoints): Pole[] {
  const { field } = site;
  const spot = (x: number, z: number, isSteel: boolean): Pole => {
    // A pole mapped at the verge steps straight back from the road.
    for (let k = 0; k < 20; k++) {
      const n = field.nearestRoad(x, z);
      if (!n || n.d >= ROAD_OFF) break;
      const dx = x - site.route.x[n.i];
      const dz = z - site.route.z[n.i];
      const l = Math.hypot(dx, dz) || 1;
      x += (dx / l) * 0.6;
      z += (dz / l) * 0.6;
    }
    return { x, y: field.heightAt(x, z) - 0.1, z, yaw: 0, steel: isSteel, tall: 1 };
  };
  const poles = points.map(([x, z, s]) => spot(x, z, s === 1));
  const turn = () => poles.forEach((p, i) => {
    const a = poles[Math.max(0, i - 1)];
    const b = poles[Math.min(poles.length - 1, i + 1)];
    p.yaw = Math.atan2(-(b.z - a.z), b.x - a.x);
  });
  turn();
  for (let i = 0; i + 1 < poles.length && poles.length < points.length * 3; ) {
    const [a, b] = [poles[i], poles[i + 1]];
    const low = lowest(site, a, b);
    if (low.room >= 0) {
      i++;
      continue;
    }
    // Taller poles first; the nearer one to the low spot does the most.
    const p = low.t < 0.5 ? a : b;
    if (p.tall < TALLER) p.tall = Math.min(TALLER, p.tall + 0.1);
    else if (a.tall < TALLER) a.tall = Math.min(TALLER, a.tall + 0.1);
    else if (b.tall < TALLER) b.tall = Math.min(TALLER, b.tall + 0.1);
    else {
      const span = Math.hypot(b.x - a.x, b.z - a.z);
      if (span < 40) {
        i++;
        continue;
      }
      const t = Math.min(1 - 15 / span, Math.max(15 / span, low.t));
      poles.splice(i + 1, 0, spot(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, false));
      turn();
    }
    // The span before shares the pole that changed.
    i = Math.max(0, i - 1);
  }
  return poles;
}

/** The lines' poles into the scenery, and their wires as one mesh per line. */
export function placePoleLines(site: Site, lines: readonly PolePoints[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'pole-lines';
  for (const points of lines) {
    const poles = planPoles(site, points);
    if (poles.length < 2) continue;
    for (const p of poles) {
      const model = p.steel ? (steel ??= poleModel(true)) : (wood ??= poleModel(false));
      const m = placement(p.x, p.y, p.z, p.yaw);
      m.scale(v3(1, p.tall, 1));
      site.props.place(model, m);
      site.occupy(p.x, p.z, p.yaw, 1.6, 1.6, 0.5);
    }
    const pos: number[] = [];
    const o = poles[0];
    const SEG = 10;
    for (let i = 0; i + 1 < poles.length; i++) {
      const [a, b] = [poles[i], poles[i + 1]];
      for (let w = 0; w < 3; w++) {
        let prev = wireAt(a, b, w, 0);
        for (let k = 1; k <= SEG; k++) {
          const next = wireAt(a, b, w, k / SEG);
          pos.push(prev.x - o.x, prev.y, prev.z - o.z, next.x - o.x, next.y, next.z - o.z);
          prev = next;
        }
      }
      // The strip kept open through a wood.
      const span = Math.hypot(b.x - a.x, b.z - a.z);
      for (let d = 0; d <= span; d += 9) site.props.clearing(a.x + ((b.x - a.x) * d) / span, a.z + ((b.z - a.z) * d) / span, 6);
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geom.computeBoundingSphere();
    const wires = new THREE.LineSegments(geom, (wireMat ??= keepShared(cableMaterial())));
    wires.position.set(o.x, 0, o.z);
    wires.matrixAutoUpdate = false;
    wires.updateMatrix();
    group.add(wires);
  }
  return group;
}
