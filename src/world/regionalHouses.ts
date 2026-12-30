import * as THREE from 'three';
import { bays, body, box, chimney, corners, face, faceLen, fenestrate, finish, FLOOR, frontDoor, FRAME, gableRoof, hipRoof, Kit, STEP, STOREY, win, WOOD, type Building, type Geo, type Side } from './houseKit';

/**
 * House types of the regions the real routes run through (houseLooks.ts says which stand where and in
 * which colours): a few shared models per region, not one per village. Drawn after photographs of the
 * villages themselves (Wikimedia Commons, by place): docs/REAL_ROUTES_DETAILS.md lists what was seen.
 */

const TIMBER = 0x2f2722;
const LINTEL = 0xd8d2c4;
const PANTILE_BRICK = 0x9a4f36;

/** Flat patches a little proud of a wall, in three shades of its own colour: rubble stones or brick courses. */
function courses(k: Kit, r: () => number, side: Side, d: number, w: number, y0: number, y1: number, o: { h: number; len: [number, number]; share: number; shades: [number, number, number]; gable?: number }): void {
  const f = face(side, d, w);
  const len = faceLen(side, d, w);
  const quads: number[][] = [[], [], []];
  const top = y1 + (o.gable ?? 0);
  for (let y = y0 + 0.05; y + o.h <= top; y += o.h) {
    // In a gable the wall narrows with height.
    const half = y + o.h <= y1 ? len / 2 : (len / 2) * Math.max(0, 1 - (y + o.h - y1) / (o.gable || 1));
    let u = -half + 0.1 + r() * 0.4;
    while (u < half - 0.25) {
      const l = Math.min(o.len[0] + r() * (o.len[1] - o.len[0]), half - 0.08 - u);
      if (r() < o.share && l > 0.15) {
        const a = u, b = u + l, c = y + 0.03, e = y + o.h - 0.03, n = -0.02;
        quads[Math.floor(r() * 3)].push(a, c, n, b, c, n, b, e, n, a, c, n, b, e, n, a, e, n);
      }
      u += l + 0.05;
    }
  }
  quads.forEach((q, i) => {
    if (!q.length) return;
    const g: Geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3));
    g.computeVertexNormals();
    k.wall(g.applyMatrix4(f), o.shades[i]);
  });
}

export const RUBBLE = { h: 0.36, len: [0.4, 1.05] as [number, number], share: 0.42, shades: [0.8, 0.9, 1.12] as [number, number, number] };
const BRICKS = { h: 0.24, len: [0.6, 1.6] as [number, number], share: 0.3, shades: [0.84, 0.92, 1.1] as [number, number, number] };

/** All four walls in stone or brick. `gables`: height of the gable on the sides that have one. */
export function clad(k: Kit, r: () => number, d: number, w: number, h: number, kind: typeof RUBBLE, gable = 0, gableSides: Side[] = [1, 3]): void {
  for (const side of [0, 1, 2, 3] as Side[]) courses(k, r, side, d, w, FLOOR, h, { ...kind, gable: gableSides.includes(side) ? gable * 0.92 : 0 });
}

/** Canal-tiled roof of the south: low, with the double row of tiles (génoise) that carries its eaves. */
function canalRoof(k: Kit, d: number, w: number, h: number, pitch: number, alongX = false): number {
  const rise = gableRoof(k, d, w, h, pitch, { alongX, eave: 0.42, verge: 0.12 });
  for (const s of [-1, 1]) {
    for (const [y, out] of [[h - 0.28, 0.14], [h - 0.12, 0.26]] as const) {
      k.roof(alongX
        ? box(-d / 2, d / 2, y - 0.07, y + 0.07, s * (w / 2 - 0.05), s * (w / 2 + out))
        : box(s * (d / 2 - 0.05), s * (d / 2 + out), y - 0.07, y + 0.07, -w / 2, w / 2), 1.08);
    }
  }
  return rise;
}

/** An iron balcony under one tall window. */
function balcony(k: Kit, f: THREE.Matrix4, u: number, y: number, half = 0.85): void {
  k.add(box(u - half, u + half, y - 0.12, y, 0, 0.75).applyMatrix4(f), 'rough', 0xc9c2b3);
  for (let x = u - half + 0.05; x <= u + half; x += 0.17) k.add(box(x, x + 0.03, y, y + 0.92, 0.69, 0.72).applyMatrix4(f), 'metal', 0x2b2c30);
  k.add(box(u - half, u + half, y + 0.92, y + 0.97, 0.67, 0.74).applyMatrix4(f), 'metal', 0x2b2c30);
}

/** A timber balcony along the front, from z0 to z1 at floor height y. */
function timberBalcony(k: Kit, x: number, z0: number, z1: number, y: number, deep: number, step = 0.2, wood = WOOD, slat = 0x6a4529): void {
  k.add(box(x, x + deep, y - 0.14, y + 0.04, z0, z1), 'rough', wood);
  for (let z = z0 + 0.05; z <= z1 - step / 2; z += step) k.add(box(x + deep - 0.1, x + deep - 0.04, y + 0.04, y + 0.95, z, z + step * 0.55), 'rough', slat);
  k.add(box(x + deep - 0.14, x + deep, y + 0.95, y + 1.03, z0, z1), 'rough', wood);
}

// ------------------------------------------------------------------------------------------ Somerset

/** Low stone or whitewashed cottage: pantiles, a brick stack on each gable, small paned windows, a tiled porch. */
export function stoneCottage(r: () => number, stone: boolean, units = 1): Building {
  const k = new Kit();
  const unit = units > 1 ? 5.4 + r() * 0.8 : 9.4 + r() * 2.2;
  const w = unit * units;
  const d = 6 + r() * 0.8;
  const h = FLOOR + 2 * STOREY - 0.55;
  body(k, d, w, h, 0x8b7f74);
  const rise = gableRoof(k, d, w, h, 0.74 + r() * 0.08, { eave: 0.25, verge: 0.08 });
  if (stone) clad(k, r, d, w, h, RUBBLE, rise);
  const f = face(0, d, w);
  for (let i = 0; i < units; i++) {
    const mid = -w / 2 + unit * (i + 0.5);
    const doorU = units > 1 ? mid - unit * 0.24 : mid;
    frontDoor(k, f, doorU, 0.95, 1.95, false);
    const us = units > 1 ? [mid + unit * 0.2] : [mid - unit * 0.32, mid + unit * 0.32];
    for (const u of us) win(k, f, u, FLOOR + 0.75, 1.2, 1.05, { cross: true });
    for (const u of units > 1 ? [mid - unit * 0.22, mid + unit * 0.2] : [mid - unit * 0.32, mid, mid + unit * 0.32]) win(k, f, u, FLOOR + STOREY + 0.25, 1.0, 0.95, { cross: true });
    // Lean-to tiled porch on two posts.
    if (units === 1 || r() < 0.4) {
      const g = box(doorU - 0.85, doorU + 0.85, 0, 0.12, 0, 1.25).applyMatrix4(new THREE.Matrix4().makeRotationX(0.42)).translate(0, FLOOR + 2.75, 0);
      k.roof(g.applyMatrix4(f), 0.95);
      for (const s of [-0.75, 0.75]) k.add(box(doorU + s - 0.05, doorU + s + 0.05, 0, FLOOR + 2.25, 1.0, 1.1).applyMatrix4(f), 'matte', FRAME);
    }
  }
  fenestrate(k, d, w, 2, { sides: [2], cross: true, width: 1, height: 1, spacing: 3.2 });
  for (const s of units > 1 ? [-1, 0, 1] : [-1, 1]) chimney(k, 0, s * (w / 2 - 0.42), h + rise * 0.5, h + rise + 0.85, PANTILE_BRICK);
  const door = units > 1 ? -w / 2 + unit * 0.26 : 0;
  return finish(k, d + 0.6, w + 0.2, h + rise + 0.9, -door);
}

// ------------------------------------------------------------------------------------------ South Limburg

/** Red-brick house: pale lintels and sills, steep dark tiles, white frames. */
export function brickHouse(r: () => number): Building {
  const k = new Kit();
  const w = 8.6 + r() * 2.2;
  const d = 8 + r() * 1.4;
  const h = FLOOR + 2 * STOREY + 0.1;
  body(k, d, w, h, 0x77736c);
  const front = r() < 0.4;
  const rise = gableRoof(k, d, w, h, 0.76 + r() * 0.1, { alongX: front, eave: 0.3, verge: 0.1 });
  clad(k, r, d, w, h, BRICKS, rise, front ? [0, 2] : [1, 3]);
  const n = Math.max(3, Math.floor((w - 0.8) / 2.5));
  const doorBay = Math.floor(r() * n);
  fenestrate(k, d, w, 2, { doorBay, width: 1.1, height: 1.5, spacing: 2.5 });
  const f = face(0, d, w);
  // Pale stone lintels over the front windows, and a band between the floors.
  for (let fl = 0; fl < 2; fl++) for (const u of bays(w, n)) k.add(box(u - 0.75, u + 0.75, FLOOR + fl * STOREY + 2.47, FLOOR + fl * STOREY + 2.68, -0.03, 0.05).applyMatrix4(f), 'rough', LINTEL);
  k.wall(box(-w / 2, w / 2, FLOOR + STOREY - 0.02, FLOOR + STOREY + 0.14, -0.03, 0.03).applyMatrix4(f), 0.78);
  frontDoor(k, f, bays(w, n)[doorBay], 1.05, 2.15, false);
  const gables: Side[] = front ? [0, 2] : [1, 3];
  for (const side of gables) win(k, face(side, d, w), 0, h + rise * 0.16, 0.9, 1.05);
  chimney(k, front ? -d * 0.3 : 0, front ? 0 : w * 0.36, h + rise * 0.5, h + rise + 0.55, 0x8f7a69);
  return finish(k, d + 0.8, w + 0.5, h + rise, -bays(w, n)[doorBay]);
}

/** Half-timbered farm: white panels in a black frame over a stone foot, one end in brick. */
export function halfTimber(r: () => number): Building {
  const k = new Kit();
  const w = 11.5 + r() * 3;
  const d = 6.8 + r();
  const h = FLOOR + 2 * STOREY - 0.2;
  body(k, d, w, h, 0x6b655d);
  const rise = gableRoof(k, d, w, h, 0.78, { eave: 0.35, verge: 0.2 });
  for (const side of [0, 1, 2, 3] as Side[]) {
    const f = face(side, d, w);
    const len = faceLen(side, d, w);
    const n = Math.round(len / 1.5);
    const beam = (g: Geo) => k.add(g.applyMatrix4(f), 'rough', TIMBER);
    for (let i = 0; i <= n; i++) {
      const u = -len / 2 + 0.09 + ((len - 0.18) * i) / n;
      beam(box(u - 0.09, u + 0.09, FLOOR, h, -0.045, -0.005));
    }
    for (const y of [FLOOR + 0.1, FLOOR + 1.2, FLOOR + STOREY - 0.05, FLOOR + STOREY + 1.15, h - 0.12]) beam(box(-len / 2, len / 2, y - 0.08, y + 0.08, -0.047, -0.003));
    if (side % 2) {
      // The gable's king post and collar.
      beam(box(-0.09, 0.09, h, h + rise * 0.8, -0.045, -0.005));
      beam(box(-len * 0.27, len * 0.27, h + rise * 0.38, h + rise * 0.38 + 0.16, -0.047, -0.003));
    }
  }
  const us = bays(w, Math.max(3, Math.floor((w - 0.8) / 3)));
  fenestrate(k, d, w, 2, { doorBay: 1, width: 0.95, height: 1.05, spacing: 3, cross: true, sill: false });
  frontDoor(k, face(0, d, w), us[1], 1.1, 2.1, false);
  chimney(k, 0, -w * 0.38, h + rise * 0.5, h + rise + 0.5, 0x8f7a69);
  return finish(k, d + 0.9, w + 0.6, h + rise, -us[1]);
}

// ------------------------------------------------------------------------------------------ The south

/** Country house of Provence and Mallorca: two floors, shutters, canal tiles, an arched or square door. */
export function bastide(r: () => number, stone: boolean): Building {
  const k = new Kit();
  const w = 10 + r() * 3.4;
  const d = 7.6 + r() * 1.6;
  const h = FLOOR + 2 * STOREY + 0.05;
  body(k, d, w, h, 0xa69b87);
  const rise = canalRoof(k, d, w, h, 0.3 + r() * 0.06);
  if (stone) clad(k, r, d, w, h, RUBBLE, rise);
  const n = Math.max(3, Math.floor((w - 0.8) / 2.9));
  const doorBay = Math.floor(n / 2);
  fenestrate(k, d, w, 2, { shutters: true, doorBay, width: 0.95, height: 1.35, spacing: 2.9, frame: 0xe9e2d2 });
  frontDoor(k, face(0, d, w), bays(w, n)[doorBay], 1.15, 2.2, false);
  // A lower wing to one side.
  if (r() < 0.55) {
    const s = r() < 0.5 ? -1 : 1;
    k.wall(box(-d / 2 + 0.6, d / 2 - 0.9, -2.4, FLOOR + STOREY, s * (w / 2 - 0.1), s * (w / 2 + 3.4)), 0.97);
    gableRoof(k, d - 1.5, 3.5, FLOOR + STOREY, 0.3, { x: -0.15, z: s * (w / 2 + 1.7), eave: 0.3, verge: 0.05 });
    win(k, face(0, d - 1.8, w).premultiply(new THREE.Matrix4().makeTranslation(0, 0, 0)), -s * (w / 2 + 1.7), FLOOR + 0.9, 0.9, 1.1, { shutters: true });
    chimney(k, -d * 0.2, w * 0.3 * -s, h + rise * 0.3, h + rise + 0.35, 0xb59f82);
    return finish(k, d + 0.8, w + 7, h + rise, -bays(w, n)[doorBay]);
  }
  chimney(k, -d * 0.2, w * 0.3, h + rise * 0.3, h + rise + 0.35, 0xb59f82);
  return finish(k, d + 0.8, w + 0.5, h + rise, -bays(w, n)[doorBay]);
}

/** Tall narrow house of a hill village: three or four floors, windows of different sizes, shutters. */
export function perched(r: () => number, stone: boolean, iron = false): Building {
  const k = new Kit();
  const w = 5.6 + r() * 2;
  const d = 8 + r() * 1.6;
  const floors = 3 + (r() < 0.3 ? 1 : 0);
  const h = FLOOR + floors * (STOREY - 0.1);
  body(k, d, w, h, 0x9b907f);
  const rise = canalRoof(k, d, w, h, 0.3 + r() * 0.05, r() < 0.35);
  if (stone) clad(k, r, d, w, h, RUBBLE);
  const f = face(0, d, w);
  const us = [-w * 0.25, w * 0.23];
  frontDoor(k, f, us[0], 1.05, 2.1, false);
  if (r() < 0.6) win(k, f, us[1], FLOOR + 0.9, 0.9, 1.1, { shutters: true, frame: 0xe5ddcc });
  else {
    // A cellar or shop door under a round arch.
    k.accent(box(us[1] - 0.95, us[1] + 0.95, 0.1, FLOOR + 1.7, -0.03, 0.03).applyMatrix4(f), 'rough', 0.7);
    k.accent(new THREE.CylinderGeometry(0.95, 0.95, 0.06, 12, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(us[1], FLOOR + 1.7, 0).applyMatrix4(f), 'rough', 0.7);
  }
  for (let fl = 1; fl < floors; fl++) {
    const y = FLOOR + fl * (STOREY - 0.1);
    us.forEach((u, i) => {
      if (fl === floors - 1 && i === 1 && r() < 0.3) return;
      const tall = fl === 1;
      win(k, f, u, y + (tall ? 0.45 : 0.8), 0.9, tall ? 1.7 : fl === floors - 1 ? 0.95 : 1.3, { shutters: true, frame: 0xe5ddcc });
      if (tall && i === 0 && (iron || r() < 0.35)) balcony(k, f, u, y + 0.32);
    });
  }
  fenestrate(k, d, w, floors, { sides: [2], shutters: true, spacing: 2.8, width: 0.85, height: 1.15 });
  fenestrate(k, d, w, floors, { sides: [1, 3], shutters: false, spacing: 4.4, width: 0.75, height: 1 });
  chimney(k, -d * 0.2, w * 0.2, h + rise * 0.3, h + rise + 0.4, 0xb59f82);
  return finish(k, d + 0.8, w + 0.3, h + rise, -us[0]);
}

/** Village house of Lake Como: three floors under a hipped roof with deep eaves, shutters on every window, a painted base and corners. */
export function comasco(r: () => number): Building {
  const k = new Kit();
  const w = 8.8 + r() * 2.8;
  const d = 8.6 + r() * 1.6;
  const floors = 2 + (r() < 0.62 ? 1 : 0);
  const h = FLOOR + floors * STOREY + 0.2;
  body(k, d, w, h, 0x8f897e);
  const rise = hipRoof(k, d, w, h, 0.4 + r() * 0.05, 0.85);
  // Rafters under the eaves.
  k.add(box(-d / 2 - 0.5, d / 2 + 0.5, h - 0.1, h - 0.02, -w / 2 - 0.5, w / 2 + 0.5), 'rough', 0x6f4c33);
  for (let fl = 1; fl < floors; fl++) k.wall(box(-d / 2 - 0.05, d / 2 + 0.05, FLOOR + fl * STOREY - 0.06, FLOOR + fl * STOREY + 0.1, -w / 2 - 0.05, w / 2 + 0.05), 1.1);
  const n = Math.max(3, Math.floor((w - 0.8) / 2.7));
  const doorBay = Math.floor(n / 2);
  fenestrate(k, d, w, floors, { shutters: true, doorBay, width: 0.95, height: 1.5, spacing: 2.7, frame: 0xded8ca });
  const f = face(0, d, w);
  const us = bays(w, n);
  frontDoor(k, f, us[doorBay], 1.2, 2.25, false);
  k.add(box(us[doorBay] - 0.85, us[doorBay] + 0.85, FLOOR + 2.3, FLOOR + 2.5, -0.03, 0.12).applyMatrix4(f), 'rough', 0xa9a397);
  if (r() < 0.6) balcony(k, f, us[doorBay], FLOOR + STOREY + 0.5, 1.15);
  corners(k, d, w, FLOOR, h - 0.1, 0xe8dfcc);
  chimney(k, -d * 0.22, w * 0.2, h + rise * 0.4, h + rise + 0.4, 0xa3745a);
  return finish(k, d + 1.7, w + 1.7, h + rise, -us[doorBay]);
}

/** Catalan farmhouse: the wide gable faces the road, stone round an arched door, small windows in even rows. */
export function masia(r: () => number, stone: boolean): Building {
  const k = new Kit();
  const w = 12 + r() * 3;
  const d = 9.5 + r() * 2;
  const h = FLOOR + 2 * STOREY;
  body(k, d, w, h, 0xa2957f);
  const rise = canalRoof(k, d, w, h, 0.3, true);
  if (stone) clad(k, r, d, w, h, RUBBLE, rise, [0, 2]);
  corners(k, d, w, FLOOR, h, 0xc9b795, 'rough');
  const f = face(0, d, w);
  // The arched door, its stones fanned round it.
  k.accent(box(-0.95, 0.95, 0.1, FLOOR + 1.6, -0.03, 0.02).applyMatrix4(f), 'rough', 0.75);
  k.accent(new THREE.CylinderGeometry(0.95, 0.95, 0.05, 14, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, FLOOR + 1.6, -0.005).applyMatrix4(f), 'rough', 0.75);
  for (let i = 0; i < 9; i++) {
    const a = (Math.PI * (i + 0.5)) / 9;
    k.add(box(0.98, 1.42, -0.17, 0.17, -0.03, 0.05).rotateZ(a).translate(0, FLOOR + 1.6, 0).applyMatrix4(f), 'rough', i % 2 ? 0xcdbb98 : 0xbda983);
  }
  for (const s of [-1, 1]) k.add(box(s * 0.98, s * 1.4, 0.1, FLOOR + 1.6, -0.03, 0.05).applyMatrix4(f), 'rough', 0xc4b18c);
  k.add(box(-1.5, 1.5, -0.6, 0.1, 0, 0.8).applyMatrix4(f), 'rough', STEP);
  for (const u of [-w * 0.32, w * 0.32]) win(k, f, u, FLOOR + 0.9, 0.95, 1.1, { frame: 0xb9a680 });
  for (const u of [-w * 0.32, 0, w * 0.32]) win(k, f, u, FLOOR + STOREY + 0.7, 0.95, 1.4, { frame: 0xb9a680 });
  win(k, f, 0, h + rise * 0.3, 0.8, 0.7, { frame: 0xb9a680, sill: false });
  if (r() < 0.6) balcony(k, f, 0, FLOOR + STOREY + 0.55, 1.1);
  fenestrate(k, d, w, 2, { sides: [1, 2, 3], width: 0.9, height: 1.1, spacing: 3.4, frame: 0xb9a680 });
  chimney(k, -d * 0.2, w * 0.22, h + rise * 0.4, h + rise + 0.4, 0xb59f82);
  return finish(k, d + 0.6, w + 0.9, h + rise, 0);
}

// ------------------------------------------------------------------------------------------ Savoy

/** Lake Annecy house: rendered ground floor, timber gable over it, a balcony across the front, wide eaves. */
export function savoyard(r: () => number): Building {
  const k = new Kit();
  const w = 9.6 + r() * 2.4;
  const d = 9.4 + r() * 1.8;
  const h = FLOOR + 2 * STOREY - 0.4;
  body(k, d, w, h, 0x97918a);
  const rise = gableRoof(k, d, w, h, 0.5 + r() * 0.06, { alongX: true, eave: 0.95, verge: 1.05 });
  const y = FLOOR + STOREY;
  const wood = [0x8a5f3c, 0x7a5232, 0x9a6c45][Math.floor(r() * 3)];
  // Boards over the upper floor and the gable, front and back.
  for (const side of [0, 2] as Side[]) {
    const f = face(side, d, w);
    k.add(box(-w / 2, w / 2, y, h, -0.05, -0.01).applyMatrix4(f), 'rough', wood);
    const tri = new THREE.BufferGeometry();
    const peak = h + (w / 2) * Math.tan(0.5);
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, h, -0.01, w / 2, h, -0.01, 0, peak, -0.01], 3));
    tri.computeVertexNormals();
    k.add(tri.applyMatrix4(f), 'rough', wood);
    for (let u = -w / 2 + 0.3; u < w / 2 - 0.1; u += 0.62) {
      const top = h + (w / 2 - Math.abs(u)) * Math.tan(0.5) - 0.05;
      k.add(box(u - 0.025, u + 0.025, y, top, -0.03, 0.005).applyMatrix4(f), 'rough', 0x5c3e27);
    }
  }
  const f = face(0, d, w);
  const us = bays(w, 3);
  frontDoor(k, f, us[0], 1.05, 2.15, false);
  for (const u of us.slice(1)) win(k, f, u, FLOOR + 0.85, 1.25, 1.35, { shutters: true });
  for (const u of us) win(k, f, u, y + 0.15, 1.05, 1.85, { sill: false });
  win(k, f, 0, h + rise * 0.24, 1.0, 1.0, { sill: false });
  timberBalcony(k, d / 2, -w / 2 + 0.25, w / 2 - 0.25, y, 1.15);
  fenestrate(k, d, w, 2, { sides: [1, 2, 3], shutters: true, spacing: 3.1 });
  chimney(k, -d * 0.22, w * 0.2, h + rise * 0.35, h + rise + 0.35, 0xb9b2a6);
  return finish(k, d + 2.5, w + 1.9, h + rise, -us[0], d / 2 + 1.2, d / 2 + 1.05);
}

// ------------------------------------------------------------------------------------------ The Aure valley (Pyrenees)

/**
 * House of Arreau, Cadéac and Ancizan: grey render or bare rubble under a steep slate roof with small gabled
 * dormers, wooden shutters, pale stone lintels, thick stacks on the gables; now and then a timber gallery
 * under the eaves. Three floors in a street, two elsewhere.
 */
export function aure(r: () => number, stone: boolean, floors: 2 | 3): Building {
  const k = new Kit();
  const w = floors === 3 ? 7 + r() * 2 : 9 + r() * 2.4;
  const d = 7.4 + r() * 1.2;
  const h = FLOOR + floors * STOREY - 0.25;
  body(k, d, w, h, 0x85807a);
  const pitch = 0.82 + r() * 0.1;
  const rise = gableRoof(k, d, w, h, pitch, { eave: 0.32, verge: 0.12 });
  if (stone) clad(k, r, d, w, h, RUBBLE, rise);
  const n = Math.max(2, Math.floor((w - 0.8) / 2.6));
  const doorBay = Math.floor(r() * n);
  const us = bays(w, n);
  const f = face(0, d, w);
  fenestrate(k, d, w, floors, { shutters: true, doorBay, width: 0.95, height: 1.35, spacing: 2.6, frame: 0xe4dfd3 });
  for (let fl = 0; fl < floors; fl++) for (const u of us) k.add(box(u - 0.62, u + 0.62, FLOOR + fl * STOREY + 2.36, FLOOR + fl * STOREY + 2.56, -0.03, 0.05).applyMatrix4(f), 'rough', 0xb5b0a5);
  frontDoor(k, f, us[doorBay], 1.15, 2.1, false);
  // Dormers standing on the eaves' third of the roof.
  const tp = Math.tan(pitch);
  const out = d / 2 - 0.85;
  const dormers = w > 9.6 ? [-w * 0.27, w * 0.27] : r() < 0.6 ? [-w * 0.24, w * 0.24] : [0];
  for (const z of dormers) {
    const eaves = h + 0.85 * tp + 1.15;
    const deep = 2.1;
    k.wall(box(out - deep, out, h + 0.2, eaves, z - 0.62, z + 0.62), 0.94);
    gableRoof(k, deep, 1.24, eaves, 0.8, { alongX: true, eave: 0.16, verge: 0.12, x: out - deep / 2, z });
    win(k, face(0, out * 2, w), -z, h + 0.85 * tp + 0.12, 0.66, 0.9, { frame: 0xe4dfd3, sill: false });
  }
  if (r() < 0.38) {
    const y = FLOOR + (floors - 1) * STOREY + 0.35;
    timberBalcony(k, d / 2, -w / 2 + 0.2, w / 2 - 0.2, y, 0.95, 0.24, 0x6b4a33, 0x5c3f2c);
    for (const z of [-w / 2 + 0.28, 0, w / 2 - 0.28]) k.add(box(d / 2 + 0.8, d / 2 + 0.92, y, h - 0.12, z - 0.06, z + 0.06), 'rough', 0x5c3f2c);
    k.roof(box(d / 2 + 0.1, d / 2 + 1.12, h - 0.2, h - 0.08, -w / 2, w / 2), 0.95);
  }
  for (const s of r() < 0.5 ? [-1, 1] : [1]) chimney(k, 0, s * (w / 2 - 0.45), h + rise * 0.5, h + rise + 0.6, 0x8d877b);
  return finish(k, d + 0.7, w + 0.3, h + rise, -us[doorBay]);
}

// ------------------------------------------------------------------------------------------ The Dolomites

const ALPINE_WOOD = [0x6a4a30, 0x7a5638, 0x5a4030];
const BLOOMS = [0xb0414a, 0xc25a78, 0xb84a3c];

/**
 * House of Fiemme, Fassa and Alta Badia: the wide gable looks at the road under a low roof with deep eaves,
 * rendered walls, brown shutters, a long timber balcony with flowers on each upper floor. `shop`: big panes below. `timber`: the top
 * floor and the gable are dark boards (Badia), else only the gable's peak. `hotel`: the wide pass and village inns.
 */
export function dolomite(r: () => number, o: { floors: number; timber: boolean; hotel?: boolean; shop?: boolean }): Building {
  const k = new Kit();
  const { floors, timber, hotel } = o;
  const w = hotel ? 15 + r() * 3 : floors > 2 ? 9.2 + r() * 1.8 : 8.6 + r() * 1.5;
  const d = hotel ? 11.5 + r() * 2 : 8.8 + r() * 1.5;
  const h = FLOOR + floors * STOREY - 0.35;
  body(k, d, w, h, 0x9a958c);
  const pitch = 0.37 + r() * 0.06;
  const tp = Math.tan(pitch);
  const rise = gableRoof(k, d, w, h, pitch, { alongX: true, eave: 1.05, verge: 1.15 });
  const wood = ALPINE_WOOD[Math.floor(r() * 3)];
  const seam = 0x46321f;
  const top = FLOOR + (floors - 1) * STOREY;
  for (const side of [0, 2] as Side[]) {
    const f = face(side, d, w);
    // The boarded gable: all of it over a timber floor, its peak over a rendered one.
    const half = timber ? w / 2 : w * 0.3;
    const y0 = h + (w / 2 - half) * tp;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-half, y0, -0.01, half, y0, -0.01, 0, h + (w / 2) * tp, -0.01], 3));
    tri.computeVertexNormals();
    k.add(tri.applyMatrix4(f), 'rough', wood);
    if (timber) k.add(box(-w / 2, w / 2, top, h, -0.05, -0.01).applyMatrix4(f), 'rough', wood);
    for (let u = -half + 0.4; u < half - 0.1; u += 0.8) k.add(box(u - 0.025, u + 0.025, timber ? top : y0, h + (w / 2 - Math.abs(u)) * tp - 0.05, -0.03, 0.005).applyMatrix4(f), 'rough', seam);
  }
  if (timber) for (const side of [1, 3] as Side[]) k.add(box(-d / 2, d / 2, top, h, -0.05, -0.01).applyMatrix4(face(side, d, w)), 'rough', wood);
  const f = face(0, d, w);
  const us = bays(w, Math.max(3, Math.floor((w - 0.8) / 3)));
  const doorBay = hotel ? Math.floor(us.length / 2) : 0;
  frontDoor(k, f, us[doorBay], hotel ? 1.9 : 1.15, 2.2, !!hotel);
  us.forEach((u, i) => {
    if (i === doorBay) return;
    // A shop: big panes on the street and its board over them.
    if (o.shop) win(k, f, u, FLOOR + 0.25, 2.2, 1.95, { sill: false, frame: 0x5b3d28 });
    else win(k, f, u, FLOOR + 0.8, hotel ? 1.7 : 1.05, 1.35, { shutters: !hotel, cross: true });
  });
  if (o.shop) k.accent(box(us[doorBay] + 0.9, w / 2 - 0.3, FLOOR + 2.32, FLOOR + 2.66, -0.03, 0.1).applyMatrix4(f), 'rough', 1.1);
  const bloom = BLOOMS[Math.floor(r() * 3)];
  for (let fl = 1; fl < floors; fl++) {
    const y = FLOOR + fl * STOREY;
    // Two-floor houses and inns have one on every floor, a tall house may have plain windows on the first.
    const rail = hotel || fl === floors - 1 || r() < 0.55;
    for (const u of us) {
      if (rail) win(k, f, u, y + 0.12, 1, 1.95, { sill: false, shutters: !hotel && !(timber && fl === floors - 1) });
      else win(k, f, u, y + 0.85, 1, 1.35, { shutters: true, cross: true });
    }
    if (!rail) continue;
    const half = fl === floors - 1 && !timber && !hotel ? w * 0.36 : w / 2 - 0.2;
    timberBalcony(k, d / 2, -half, half, y, 1.05, 0.34, wood, wood);
    if (r() < 0.7) for (let z = -half + 0.25; z < half - 0.9; z += 1.25) k.add(box(d / 2 + 1.02, d / 2 + 1.2, y + 0.74, y + 0.96, z, z + 0.85), 'rough', bloom);
  }
  win(k, f, 0, h + rise * 0.18, 0.95, 0.95, { sill: false });
  fenestrate(k, d, w, floors, { sides: [1, 2, 3], shutters: !hotel, cross: true, width: 0.95, height: 1.2, spacing: 3.1 });
  chimney(k, -d * 0.2, w * 0.18, h + rise * 0.4, h + rise + 0.45, 0xc9c2b4);
  return finish(k, d + 1.9, w + 1.2, h + rise, -us[doorBay], d / 2 + 1.15, d / 2 + 0.75);
}

/** Hay barn of the Dolomites (tabià): a low stone foot, dark boards and a big door over it. */
export function tabia(r: () => number): Building {
  const k = new Kit();
  const w = 7 + r() * 1.6;
  const d = 6.4 + r() * 1.4;
  const foot = 1.9;
  const h = 5;
  const wood = [0x5f4632, 0x6b5340, 0x54402f][Math.floor(r() * 3)];
  k.wall(box(-d / 2, d / 2, -2.4, foot, -w / 2, w / 2), 0.92);
  k.add(box(-d / 2 - 0.12, d / 2 + 0.12, foot, h, -w / 2 - 0.12, w / 2 + 0.12), 'rough', wood);
  const rise = gableRoof(k, d, w, h, 0.4, { alongX: true, eave: 0.8, verge: 0.9, gable: false });
  const f = face(0, d + 0.24, w);
  for (const side of [0, 2] as Side[]) {
    const g = face(side, d + 0.1, w);
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2 - 0.1, h, 0, w / 2 + 0.1, h, 0, 0, h + (w / 2) * Math.tan(0.4), 0], 3));
    tri.computeVertexNormals();
    k.add(tri.applyMatrix4(g), 'rough', wood);
  }
  for (let u = -w / 2 + 0.3; u < w / 2; u += 0.7) for (const side of [0, 1, 2, 3] as Side[]) if (Math.abs(u) < faceLen(side, d, w) / 2) k.add(box(u - 0.03, u + 0.03, foot, h, -0.03, 0.02).applyMatrix4(face(side, d + 0.24, w + 0.24)), 'rough', 0x3f2e20);
  k.add(box(-1.15, 1.15, foot + 0.1, foot + 2.5, -0.03, 0.05).applyMatrix4(f), 'rough', 0x4a3625);
  win(k, face(0, d, w), -w * 0.28, 0.7, 0.6, 0.6, { sill: false });
  k.accent(box(w * 0.12, w * 0.12 + 1, 0, 1.75, -0.03, 0.03).applyMatrix4(face(0, d, w)), 'rough', 0.8);
  return finish(k, d + 1.8, w + 1.6, h + rise, 0);
}

// ------------------------------------------------------------------------------------------ California

/** Horizontal boards on every wall: a shadow line every 0.4 m. */
function boards(k: Kit, d: number, w: number, y0: number, y1: number, step = 0.4): void {
  for (let y = y0 + step; y < y1; y += step) k.wall(box(-d / 2 - 0.018, d / 2 + 0.018, y - 0.02, y + 0.02, -w / 2 - 0.018, w / 2 + 0.018), 0.8);
}

/** Ranch house: one long low floor, a porch on posts, shallow shingle roof, brick stack. */
export function ranch(r: () => number): Building {
  const k = new Kit();
  const w = 15 + r() * 5;
  const d = 8.4 + r() * 1.6;
  const h = FLOOR + 2.75;
  body(k, d, w, h, 0x857d73);
  boards(k, d, w, FLOOR, h);
  const rise = gableRoof(k, d, w, h, 0.34 + r() * 0.06, { eave: 0.7, verge: 0.5 });
  const f = face(0, d, w);
  const n = Math.floor((w - 1) / 3);
  const us = bays(w, n);
  const doorBay = 1 + Math.floor(r() * (n - 2));
  us.forEach((u, i) => {
    if (i === doorBay) frontDoor(k, f, u, 1.1, 2.1, false);
    else win(k, f, u, FLOOR + 0.75, 1.7, 1.25, { cross: i % 2 === 0 });
  });
  fenestrate(k, d, w, 1, { sides: [1, 2, 3], width: 1.3, height: 1.15, spacing: 3.2 });
  // Porch deck and posts along half the front.
  const p0 = us[doorBay] - 3, p1 = us[doorBay] + 3;
  k.add(box(p0, p1, -0.5, FLOOR - 0.02, 0, 1.9).applyMatrix4(f), 'rough', 0x8d7a64);
  k.roof(box(p0 - 0.2, p1 + 0.2, h - 0.38, h - 0.24, 0.1, 2.1).applyMatrix4(f), 0.92);
  for (const u of [p0 + 0.1, (p0 + p1) / 2 + 1.1, p1 - 0.1]) k.add(box(u - 0.07, u + 0.07, FLOOR - 0.02, h - 0.38, 1.7, 1.84).applyMatrix4(f), 'matte', FRAME);
  chimney(k, -d * 0.1, w * 0.36, h + rise * 0.3, h + rise + 0.7, 0x8c5a44);
  return finish(k, d + 2.6, w + 1, h + rise, -us[doorBay], d / 2 + 2.1, d / 2 + 0.7);
}

/** White board house of old Woodside: gable to the road, tall dark windows, a small porch. */
export function clapboard(r: () => number): Building {
  const k = new Kit();
  const w = 7.6 + r() * 1.8;
  const d = 10 + r() * 3;
  const h = FLOOR + 2 * STOREY - 0.3;
  body(k, d, w, h, 0x857d73);
  boards(k, d, w, FLOOR, h);
  const rise = gableRoof(k, d, w, h, 0.66, { alongX: true, eave: 0.35, verge: 0.35 });
  const f = face(0, d, w);
  frontDoor(k, f, 0, 1.2, 2.2, true);
  for (const s of [-1, 1]) win(k, f, s * w * 0.31, FLOOR + 0.7, 1.05, 1.6, { cross: true, frame: 0x34403a });
  win(k, f, 0, FLOOR + STOREY + 0.75, 1.5, 1.3, { cross: true, frame: 0x34403a });
  fenestrate(k, d, w, 2, { sides: [1, 2, 3], cross: true, width: 1, height: 1.4, spacing: 3 });
  chimney(k, -d * 0.25, w * 0.15, h + rise * 0.4, h + rise + 0.5, 0x8c5a44);
  return finish(k, d + 1.6, w + 0.8, h + rise, 0, d / 2 + 1, d / 2 + 0.4);
}

// ------------------------------------------------------------------------------------------ far from the road

/** A house in the back rows, small in the picture: walls, a roof, dark windows and shutters as flat patches, a twentieth of the triangles. */
export function plainHouse(r: () => number, floors: number, pitch: number, shutters = true): Building {
  const k = new Kit();
  const w = 9 + r() * 3;
  const d = 7.5 + r() * 1.5;
  const h = FLOOR + floors * STOREY;
  k.wall(box(-d / 2, d / 2, -2.4, h, -w / 2, w / 2));
  const rise = gableRoof(k, d, w, h, pitch, { eave: 0.4, verge: 0.25, tiles: false });
  const glass: number[] = [];
  const wood: number[] = [];
  for (const side of [0, 1, 2, 3] as Side[]) {
    const f = face(side, d, w);
    const quad = (out: number[], u0: number, u1: number, y0: number, y1: number) => {
      const p = [[u0, y0], [u1, y0], [u1, y1], [u0, y1]].map(([u, y]) => new THREE.Vector3(u, y, 0).applyMatrix4(f));
      for (const i of [0, 1, 2, 0, 2, 3]) out.push(p[i].x, p[i].y, p[i].z);
    };
    for (let fl = 0; fl < floors; fl++) {
      for (const u of bays(faceLen(side, d, w), side % 2 ? 2 : 3)) {
        const y = FLOOR + fl * STOREY + 0.85;
        quad(glass, u - 0.5, u + 0.5, y, y + 1.3);
        if (shutters) for (const s of [-1, 1]) quad(wood, u + s * 0.75 - 0.22, u + s * 0.75 + 0.22, y - 0.05, y + 1.35);
      }
    }
  }
  const sheet = (at: number[]) => {
    const g: Geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.computeVertexNormals();
    return g;
  };
  k.add(sheet(glass), 'glass', 0x27323e);
  if (wood.length) k.accent(sheet(wood));
  return finish(k, d + 0.8, w + 0.5, h + rise, 0);
}
