import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { prepare, type Prepared } from './batch';
import { paint, profileExtrude, tube, v3 } from './geometry';
import type { MatKind, Model } from './materials';

/**
 * The parts every building is put together from (buildings.ts, regionalHouses.ts): walls, roofs,
 * windows, doors and chimneys, in the building's own frame (the street side is +x, y = 0 the ground).
 */

export type Geo = THREE.BufferGeometry;

export interface Building {
  model: Prepared;
  /** Its type, for the wall colours a region gives that type (houseLooks.ts). */
  kind?: string;
  /** Footprint along x (depth, front to back) and z (width along the street), roof overhang included. */
  d: number;
  w: number;
  h: number;
  /** Where the front door is along z, for paths and drives. */
  door: number;
  /** Distance from the origin to the front (+x) and back (-x) of the footprint. */
  front: number;
  back: number;
}

export const GLASS = 0x27323e;
export const GLASS_LIT = 0x3a4450;
export const FRAME = 0xf1eee6;
export const STONE = 0x8e8a83;
export const STEP = 0xb9b5ad;
export const METAL = 0x5d6066;
export const WOOD = 0x7a5232;
export const STOREY = 2.9;
export const FLOOR = 0.5;

export function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Geo {
  const ax = Math.min(x0, x1), bx = Math.max(x0, x1);
  const ay = Math.min(y0, y1), by = Math.max(y0, y1);
  const az = Math.min(z0, z1), bz = Math.max(z0, z1);
  return new THREE.BoxGeometry(Math.max(1e-3, bx - ax), Math.max(1e-3, by - ay), Math.max(1e-3, bz - az)).translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
}

export class Kit {
  readonly parts: Model = [];
  add(g: Geo, mat: MatKind, color: THREE.ColorRepresentation, tint?: string, crease = 0): void {
    this.parts.push({ geom: paint(g, color, { crease }), mat, tint });
  }
  wall(g: Geo, shade = 1): void {
    this.add(g, 'matte', new THREE.Color(shade, shade, shade), 'wall');
  }
  roof(g: Geo, shade = 1): void {
    this.add(g, 'rough', new THREE.Color(shade, shade, shade), 'roof');
  }
  accent(g: Geo, mat: MatKind = 'matte', shade = 1): void {
    this.add(g, mat, new THREE.Color(shade, shade, shade), 'accent');
  }
}

/** 0 = front (+x), 1 = +z, 2 = back (-x), 3 = -z. */
export type Side = 0 | 1 | 2 | 3;

/**
 * Maps face coordinates (u along the wall to the viewer's right, y up, n out of the wall)
 * into the building. The origin sits 5 cm proud of the wall. Window and door boxes reach
 * 3 cm back in face space, so this keeps every pane and frame outside the wall instead of
 * sharing its surface. Shared surfaces flicker into black rectangles as the camera moves.
 */
export function face(side: Side, d: number, w: number): THREE.Matrix4 {
  const up = v3(0, 1, 0);
  const proud = 0.05;
  const m = new THREE.Matrix4();
  const place = (x: THREE.Vector3, z: THREE.Vector3, p: THREE.Vector3) =>
    m.makeBasis(x, up, z).setPosition(p.addScaledVector(z, proud));
  if (side === 0) return place(v3(0, 0, -1), v3(1, 0, 0), v3(d / 2, 0, 0));
  if (side === 1) return place(v3(1, 0, 0), v3(0, 0, 1), v3(0, 0, w / 2));
  if (side === 2) return place(v3(0, 0, 1), v3(-1, 0, 0), v3(-d / 2, 0, 0));
  return place(v3(-1, 0, 0), v3(0, 0, -1), v3(0, 0, -w / 2));
}

export const faceLen = (side: Side, d: number, w: number) => (side % 2 === 0 ? w : d);

/** Evenly spaced bay centres along a wall. */
export function bays(len: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => -len / 2 + (len * (i + 0.5)) / n);
}

export interface WinOpts {
  shutters?: boolean;
  cross?: boolean;
  frame?: number;
  sill?: boolean;
  glass?: number;
  /** Roller-shutter box above the window. */
  roller?: boolean;
}

export function win(k: Kit, f: THREE.Matrix4, u: number, y: number, w: number, h: number, o: WinOpts = {}): void {
  const fr = o.frame ?? FRAME;
  const t = 0.07;
  const put = (g: Geo, mat: MatKind, c: number, tint?: string) => k.add(g.applyMatrix4(f), mat, c, tint);
  put(box(u - w / 2, u + w / 2, y, y + h, -0.03, 0.01), 'glass', o.glass ?? GLASS);
  put(box(u - w / 2 - t, u - w / 2, y - t, y + h + t, -0.03, 0.055), 'matte', fr);
  put(box(u + w / 2, u + w / 2 + t, y - t, y + h + t, -0.03, 0.055), 'matte', fr);
  put(box(u - w / 2, u + w / 2, y + h, y + h + t, -0.03, 0.055), 'matte', fr);
  put(box(u - w / 2, u + w / 2, y - t, y, -0.03, 0.055), 'matte', fr);
  if (o.cross) {
    put(box(u - 0.025, u + 0.025, y, y + h, -0.03, 0.035), 'matte', fr);
    put(box(u - w / 2, u + w / 2, y + h * 0.64 - 0.025, y + h * 0.64 + 0.025, -0.03, 0.035), 'matte', fr);
  }
  if (o.sill ?? true) put(box(u - w / 2 - 0.1, u + w / 2 + 0.1, y - t - 0.06, y - t, -0.03, 0.13), 'rough', 0xd6d2ca);
  if (o.roller) put(box(u - w / 2 - t, u + w / 2 + t, y + h + t, y + h + t + 0.2, -0.03, 0.07), 'matte', 0xdedad2);
  if (o.shutters) {
    for (const s of [-1, 1]) {
      const a = u + s * (w / 2 + t + 0.02);
      const b = u + s * (w / 2 + t + 0.02 + w * 0.5);
      k.accent(box(a, b, y - t, y + h + t, 0, 0.045).applyMatrix4(f));
      // Louvres read as a few darker bands.
      for (let i = 1; i < 5; i++) {
        const yy = y - t + ((h + 2 * t) * i) / 5;
        k.accent(box(a, b, yy - 0.012, yy + 0.012, 0.04, 0.055).applyMatrix4(f), 'matte', 0.72);
      }
    }
  }
}

export function frontDoor(k: Kit, f: THREE.Matrix4, u: number, w = 1.05, h = 2.15, canopy = true): void {
  const put = (g: Geo, mat: MatKind, c: number) => k.add(g.applyMatrix4(f), mat, c);
  k.accent(box(u - w / 2, u + w / 2, FLOOR, FLOOR + h, -0.03, 0.03).applyMatrix4(f), 'gloss', 0.85);
  put(box(u - w / 2 + 0.12, u + w / 2 - 0.12, FLOOR + h * 0.62, FLOOR + h - 0.14, -0.03, 0.04), 'glass', GLASS);
  put(box(u - w / 2 - 0.08, u - w / 2, FLOOR, FLOOR + h + 0.08, -0.03, 0.07), 'matte', FRAME);
  put(box(u + w / 2, u + w / 2 + 0.08, FLOOR, FLOOR + h + 0.08, -0.03, 0.07), 'matte', FRAME);
  put(box(u - w / 2, u + w / 2, FLOOR + h, FLOOR + h + 0.08, -0.03, 0.07), 'matte', FRAME);
  put(box(u + w / 2 - 0.2, u + w / 2 - 0.12, FLOOR + 1.0, FLOOR + 1.05, 0.03, 0.08), 'chrome', 0xc8c8c8);
  // Steps up to the floor.
  put(box(u - w / 2 - 0.3, u + w / 2 + 0.3, -0.6, FLOOR * 0.5, 0, 0.75), 'rough', STEP);
  put(box(u - w / 2 - 0.3, u + w / 2 + 0.3, -0.6, FLOOR, 0, 0.4), 'rough', STEP);
  if (canopy) {
    k.add(box(u - w / 2 - 0.35, u + w / 2 + 0.35, FLOOR + h + 0.25, FLOOR + h + 0.36, -0.03, 0.95).applyMatrix4(f), 'rough', 0x6c6e72);
  }
}

/** Walls with a stone plinth that runs down into the ground. */
export function body(k: Kit, d: number, w: number, h: number, plinth = STONE): void {
  k.wall(box(-d / 2, d / 2, 0.2, h, -w / 2, w / 2));
  k.add(box(-d / 2 - 0.05, d / 2 + 0.05, -2.6, FLOOR, -w / 2 - 0.05, w / 2 + 0.05), 'rough', plinth);
}

/** Corner boards or quoins on the vertical edges. */
export function corners(k: Kit, d: number, w: number, y0: number, y1: number, c: number, mat: MatKind = 'matte'): void {
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      k.add(box(sx * (d / 2 - 0.12), sx * (d / 2 + 0.035), y0, y1, sz * (w / 2 - 0.12), sz * (w / 2 + 0.035)), mat, c);
    }
  }
}

/**
 * Tiled gable roof over a d (x) by w (z) block with its eaves at y0. The ridge runs along z,
 * or along x when `alongX`. The underside rests exactly on the wall tops. Returns the ridge height above y0.
 */
export function gableRoof(k: Kit, d: number, w: number, y0: number, pitch: number, o: { alongX?: boolean; eave?: number; verge?: number; tiles?: boolean; gable?: boolean; x?: number; z?: number } = {}): number {
  const alongX = !!o.alongX;
  const S = alongX ? w : d;
  const L = alongX ? d : w;
  const eave = o.eave ?? 0.45;
  const verge = o.verge ?? 0.3;
  const tp = Math.tan(pitch);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const rise = (S / 2) * tp;
  const tv = 0.2 / cp;
  const ex = S / 2 + eave;
  const ey = y0 - eave * tp;
  const slope = ex / cp;
  const rows = o.tiles === false ? 1 : Math.max(2, Math.round(slope / 0.34));
  const tile = 0.035;
  const T = (s: number, off: number): [number, number] => [-ex + s * cp - sp * off, ey + tv + s * sp + cp * off];
  const left: [number, number][] = [[-ex, ey]];
  if (rows > 1) {
    left.push(T(0, tile));
    for (let i = 1; i < rows; i++) left.push(T((slope * i) / rows, 0), T((slope * i) / rows, tile));
  } else left.push(T(0, 0));
  left.push(T(slope, 0));
  const right = left.map(([x, y]) => [-x, y] as [number, number]).reverse();
  const outlinePts = [...left, ...right.slice(1), [0, y0 + rise] as [number, number]];
  const slab = profileExtrude(outlinePts, L + 2 * verge);
  const cap = new THREE.CylinderGeometry(0.11, 0.11, L + 2 * verge + 0.04, 8).rotateX(Math.PI / 2).translate(0, y0 + rise + tv - 0.03, 0);
  const parts: Geo[] = [slab, cap];
  let gable: Geo | null = null;
  if (o.gable ?? true) gable = profileExtrude([[-S / 2, 0], [S / 2, 0], [0, rise]], L).translate(0, y0, 0);
  if (alongX) {
    for (const g of parts) g.rotateY(Math.PI / 2);
    gable?.rotateY(Math.PI / 2);
  }
  const ox = o.x ?? 0;
  const oz = o.z ?? 0;
  if (ox || oz) {
    for (const g of parts) g.translate(ox, 0, oz);
    gable?.translate(ox, 0, oz);
  }
  if (gable) k.wall(gable);
  k.roof(slab);
  k.roof(cap, 0.78);
  return rise + tv;
}

/** Hip roof over a d by w block: four slopes, ridge along the longer side, caps on ridge and hips. */
export function hipRoof(k: Kit, d: number, w: number, y0: number, pitch: number, eave = 0.5): number {
  const alongZ = w >= d;
  const hs = (alongZ ? d : w) / 2 + eave;
  const hl = (alongZ ? w : d) / 2 + eave;
  const tp = Math.tan(pitch);
  const yb = y0 - eave * tp;
  const yr = yb + hs * tp;
  const r = Math.max(0.01, hl - hs);
  const pts: THREE.Vector3[] = [];
  for (const y of [yb - 0.17, yb]) for (const a of [-1, 1]) for (const b of [-1, 1]) pts.push(v3(a * hs, y, b * hl));
  pts.push(v3(0, yr, -r), v3(0, yr, r));
  const g = new ConvexGeometry(pts);
  const caps: Geo[] = [tube(v3(0, yr + 0.03, -r), v3(0, yr + 0.03, r), 0.1, 0.1, 6)];
  for (const a of [-1, 1]) for (const b of [-1, 1]) caps.push(tube(v3(a * hs, yb + 0.06, b * hl), v3(0, yr + 0.03, b * r), 0.08, 0.08, 6));
  if (!alongZ) {
    g.rotateY(Math.PI / 2);
    for (const c of caps) c.rotateY(Math.PI / 2);
  }
  k.roof(g);
  for (const c of caps) k.roof(c, 0.78);
  return yr - y0;
}

/** Flat roof: membrane, parapet and coping. */
export function flatRoof(k: Kit, d: number, w: number, y0: number, parapet = 0.55, coping = 0xcfcbc2): void {
  k.add(box(-d / 2 + 0.2, d / 2 - 0.2, y0 - 0.2, y0 + 0.08, -w / 2 + 0.2, w / 2 - 0.2), 'rough', 0x5a5c60);
  const t = 0.25;
  k.wall(box(-d / 2, d / 2, y0 - 0.1, y0 + parapet, w / 2 - t, w / 2));
  k.wall(box(-d / 2, d / 2, y0 - 0.1, y0 + parapet, -w / 2, -w / 2 + t));
  k.wall(box(d / 2 - t, d / 2, y0 - 0.1, y0 + parapet, -w / 2, w / 2));
  k.wall(box(-d / 2, -d / 2 + t, y0 - 0.1, y0 + parapet, -w / 2, w / 2));
  k.add(box(-d / 2 - 0.05, d / 2 + 0.05, y0 + parapet, y0 + parapet + 0.07, w / 2 - t - 0.03, w / 2 + 0.05), 'rough', coping);
  k.add(box(-d / 2 - 0.05, d / 2 + 0.05, y0 + parapet, y0 + parapet + 0.07, -w / 2 - 0.05, -w / 2 + t + 0.03), 'rough', coping);
  k.add(box(d / 2 - t - 0.03, d / 2 + 0.05, y0 + parapet, y0 + parapet + 0.07, -w / 2 + t, w / 2 - t), 'rough', coping);
  k.add(box(-d / 2 - 0.05, -d / 2 + t + 0.03, y0 + parapet, y0 + parapet + 0.07, -w / 2 + t, w / 2 - t), 'rough', coping);
}

export function chimney(k: Kit, x: number, z: number, y0: number, y1: number, brick = 0x8c5a44): void {
  k.add(box(x - 0.32, x + 0.32, y0, y1, z - 0.4, z + 0.4), 'rough', brick);
  k.add(box(x - 0.4, x + 0.4, y1, y1 + 0.1, z - 0.48, z + 0.48), 'rough', 0x9a958c);
  k.add(box(x - 0.14, x + 0.14, y1 + 0.1, y1 + 0.32, z - 0.14, z + 0.14), 'rough', 0x5c4a40);
}

/** Windows on every wall of a block, floor by floor. The front can skip a bay for the door. */
export function fenestrate(k: Kit, d: number, w: number, floors: number, o: WinOpts & { width?: number; height?: number; spacing?: number; doorBay?: number; sides?: Side[] } = {}): void {
  const ww = o.width ?? 1.15;
  const wh = o.height ?? 1.35;
  for (const side of o.sides ?? ([0, 1, 2, 3] as Side[])) {
    const len = faceLen(side, d, w);
    const n = Math.max(1, Math.floor((len - 0.8) / (o.spacing ?? 2.6)));
    const f = face(side, d, w);
    const us = bays(len, n);
    for (let fl = 0; fl < floors; fl++) {
      us.forEach((u, i) => {
        if (fl === 0 && side === 0 && i === o.doorBay) return;
        win(k, f, u, FLOOR + fl * STOREY + 0.9, ww, wh, o);
      });
    }
  }
}

export function finish(k: Kit, d: number, w: number, h: number, door = 0, front = d / 2, back = d / 2): Building {
  return { model: prepare(k.parts), d, w, h, door, front, back };
}

export function archWindow(k: Kit, f: THREE.Matrix4, u: number, y: number, w: number, h: number, glass = 0x334a5e): void {
  const put = (g: Geo, mat: MatKind, c: number) => k.add(g.applyMatrix4(f), mat, c);
  put(box(u - w / 2, u + w / 2, y, y + h, -0.03, 0.02), 'glass', glass);
  put(new THREE.CylinderGeometry(w / 2, w / 2, 0.05, 14, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(u, y + h, -0.005), 'glass', glass);
  const s = w / 2 + 0.14;
  put(box(u - s, u - w / 2, y - 0.12, y + h, -0.03, 0.08), 'rough', 0xd9d4c8);
  put(box(u + w / 2, u + s, y - 0.12, y + h, -0.03, 0.08), 'rough', 0xd9d4c8);
  put(box(u - s, u + s, y - 0.18, y - 0.06, -0.03, 0.16), 'rough', 0xd9d4c8);
  put(new THREE.CylinderGeometry(s, s, 0.1, 14, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(u, y + h, 0.03), 'rough', 0xd9d4c8);
}
