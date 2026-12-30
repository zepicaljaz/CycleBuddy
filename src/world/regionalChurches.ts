import * as THREE from 'three';
import { archWindow, body, box, face, finish, FLOOR, FRAME, frontDoor, gableRoof, Kit, STEP, win, type Building, type Side } from './houseKit';
import { clad, RUBBLE } from './regionalHouses';

/**
 * Churches and chapels of the real routes' regions (regionalHouses.ts), and the one church drawn after the
 * building itself: Sant'Alessandro above Lasnigo. All face +x, the way their door looks.
 */

/** A cross or a ball and vane on top. */
function cross(k: Kit, x: number, y: number, z = 0): void {
  k.add(box(x - 0.04, x + 0.04, y, y + 1.2, z - 0.04, z + 0.04), 'metal', 0x5b5140);
  k.add(box(x - 0.04, x + 0.04, y + 0.7, y + 0.79, z - 0.36, z + 0.36), 'metal', 0x5b5140);
}

/** Round-headed doorway with a stone surround. */
function portal(k: Kit, f: THREE.Matrix4, w: number, h: number, u = 0, stone = 0xc9bda4, step = true): void {
  k.add(box(u - w - 0.25, u + w + 0.25, 0.1, FLOOR + h, -0.03, 0.05).applyMatrix4(f), 'rough', stone);
  k.add(new THREE.CylinderGeometry(w + 0.25, w + 0.25, 0.08, 14, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(u, FLOOR + h, 0.01).applyMatrix4(f), 'rough', stone);
  k.accent(box(u - w, u + w, 0.1, FLOOR + h, 0, 0.09).applyMatrix4(f), 'rough');
  k.accent(new THREE.CylinderGeometry(w, w, 0.09, 14, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(u, FLOOR + h, 0.05).applyMatrix4(f), 'rough');
  if (step) k.add(box(u - w - 0.8, u + w + 0.8, -0.8, FLOOR * 0.6, 0, 1.5).applyMatrix4(f), 'rough', STEP);
}

/** Church of the south: a gabled front, low tiled roof and a square bell tower beside the choir. */
export function southChurch(r: () => number, stone: boolean, spire: boolean | 'onion' = false): Building {
  const k = new Kit();
  const w = 10 + r() * 1.5;
  const d = 20 + r() * 4;
  const h = 8.2 + r() * 1.2;
  body(k, d, w, h, 0x9b907f);
  const rise = gableRoof(k, d, w, h, 0.42, { alongX: true, eave: 0.35, verge: 0.2 });
  if (stone) clad(k, r, d, w, h, RUBBLE, rise, [0, 2]);
  const f = face(0, d, w);
  portal(k, f, 1, 2.5);
  k.add(new THREE.CylinderGeometry(1.05, 1.05, 0.07, 20).rotateX(Math.PI / 2).translate(0, h - 1.1, 0.02).applyMatrix4(f), 'rough', 0xc9bda4);
  k.add(new THREE.CylinderGeometry(0.8, 0.8, 0.1, 20).rotateX(Math.PI / 2).translate(0, h - 1.1, 0.04).applyMatrix4(f), 'glass', 0x33445a);
  // Pilasters and a cornice under the gable.
  for (const s of [-1, 1]) k.wall(box(s * (w / 2 - 0.55) - 0.4, s * (w / 2 - 0.55) + 0.4, FLOOR, h - 0.1, 0, 0.14).applyMatrix4(f), 1.08);
  k.wall(box(-w / 2, w / 2, h - 0.3, h, 0, 0.2).applyMatrix4(f), 1.1);
  for (const side of [1, 3] as Side[]) for (const u of [-d * 0.32, -d * 0.1, d * 0.12, d * 0.34]) archWindow(k, face(side, d, w), u, 4, 0.95, 2);
  // The bell tower at the back corner.
  const tw = 4.2;
  const tx = -d / 2 + tw / 2 + 1.5;
  const tz = -(w / 2 + tw / 2 - 0.3);
  const th = h + rise + 6 + r() * 2.5;
  tower(k, r, tx, tz, tw, th, stone, 1);
  if (spire === 'onion') {
    // Alta Badia's onion dome with its little lantern (San Vigilio, Colfosco).
    const line = [[2.7, 0], [2.5, 0.35], [1.9, 0.8], [1.75, 1.3], [2.15, 2.1], [2.2, 2.7], [1.7, 3.6], [0.8, 4.4], [0.35, 5.2], [0.12, 6.4]].map(([x, y]) => new THREE.Vector2(x, y));
    k.roof(new THREE.LatheGeometry(line, 10).toNonIndexed().translate(tx, th + 0.1, tz), 0.9);
  } else if (spire) k.roof(new THREE.ConeGeometry(tw / 2 + 0.3, 6.5, 8).rotateY(Math.PI / 8).translate(tx, th + 3.4, tz), 0.95);
  else k.roof(new THREE.ConeGeometry((tw / 2 + 0.4) * Math.SQRT2, 1.7, 4).rotateY(Math.PI / 4).translate(tx, th + 1, tz), 0.98);
  cross(k, tx, th + (spire ? 6.5 : 1.8), tz);
  return finish(k, d + 1, w + tw * 1.6, th + 3, 0);
}

/** A square bell tower: string courses and `rows` of arched openings at the top. */
function tower(k: Kit, r: () => number, x: number, z: number, tw: number, th: number, stone: boolean, rows: number, frieze = false): void {
  k.wall(box(x - tw / 2, x + tw / 2, -2.6, th, z - tw / 2, z + tw / 2), 0.96);
  for (const y of [th * 0.5, th - 3.6 * rows, th]) k.add(box(x - tw / 2 - 0.12, x + tw / 2 + 0.12, y - 0.1, y + 0.16, z - tw / 2 - 0.12, z + tw / 2 + 0.12), 'rough', 0xc4b79c);
  for (const side of [0, 1, 2, 3] as Side[]) {
    const f = face(side, tw, tw).premultiply(new THREE.Matrix4().makeTranslation(x, 0, z));
    for (let i = 0; i < rows; i++) archWindow(k, f, 0, th - 3.6 * i - 3, 1.25, 1.7, 0x15171a);
    if (frieze) for (let u = -tw / 2 + 0.35; u < tw / 2 - 0.2; u += 0.46) for (const y of [th - 0.5, th - 4.1]) k.add(box(u, u + 0.24, y, y + 0.32, 0, 0.12).applyMatrix4(f), 'rough', 0xb3a78e);
  }
  if (stone) {
    const part = new Kit();
    clad(part, r, tw, tw, th - 3.8 * rows, RUBBLE);
    for (const g of part.parts) k.parts.push({ ...g, geom: g.geom.translate(x, 0, z) });
  }
}

/** Parish church of Somerset: grey stone, a square west tower with battlements, tiled nave and a porch. */
export function englishChurch(r: () => number): Building {
  const k = new Kit();
  const w = 9 + r();
  const d = 18 + r() * 4;
  const h = 6.4 + r() * 0.8;
  body(k, d, w, h, 0x8b8175);
  const rise = gableRoof(k, d, w, h, 0.72, { alongX: true, eave: 0.25, verge: 0.1 });
  clad(k, r, d, w, h, RUBBLE);
  for (const side of [1, 3] as Side[]) {
    const f = face(side, d, w);
    for (const u of [-d * 0.34, -d * 0.12, d * 0.12, d * 0.34]) {
      archWindow(k, f, u, 1.9, 1.5, 2.3);
      k.wall(box(u + d * 0.11 - 0.3, u + d * 0.11 + 0.3, -0.5, h - 1, 0, 0.6).applyMatrix4(f), 0.9);
    }
  }
  const tw = 5.2;
  const tx = d / 2 + tw / 2 - 0.3;
  const th = h + rise + 6.5 + r() * 3;
  tower(k, r, tx, 0, tw, th, true, 1);
  // Battlements and corner pinnacles.
  for (const side of [0, 1, 2, 3] as Side[]) {
    const f = face(side, tw, tw).premultiply(new THREE.Matrix4().makeTranslation(tx, 0, 0));
    for (let u = -tw / 2; u < tw / 2 - 0.3; u += 1.15) k.wall(box(u, u + 0.65, th, th + 0.95, -0.4, 0).applyMatrix4(f), 1.02);
    k.wall(box(-tw / 2, tw / 2, th, th + 0.4, -0.4, 0).applyMatrix4(f), 0.98);
  }
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.wall(new THREE.ConeGeometry(0.34, 2, 4).rotateY(Math.PI / 4).translate(tx + a * (tw / 2 - 0.2), th + 1.5, b * (tw / 2 - 0.2)), 1.05);
  portal(k, face(0, tw, tw).premultiply(new THREE.Matrix4().makeTranslation(tx, 0, 0)), 0.85, 1.9);
  return finish(k, d + tw, w + 1.4, th + 2, 0, d / 2 + tw + 0.8, d / 2 + 0.2);
}

/** White board church of a Californian village: louvred belfry over the front gable. */
export function boardChurch(r: () => number): Building {
  const k = new Kit();
  const w = 8.6 + r();
  const d = 17 + r() * 3;
  const h = 5.2;
  body(k, d, w, h, 0x857d73);
  for (let y = FLOOR + 0.4; y < h; y += 0.4) k.wall(box(-d / 2 - 0.018, d / 2 + 0.018, y - 0.02, y + 0.02, -w / 2 - 0.018, w / 2 + 0.018), 0.82);
  const rise = gableRoof(k, d, w, h, 0.85, { alongX: true, eave: 0.4, verge: 0.3 });
  for (const side of [1, 3] as Side[]) for (const u of [-d * 0.32, -d * 0.1, d * 0.12, d * 0.34]) archWindow(k, face(side, d, w), u, 1.5, 0.95, 2.4);
  frontDoor(k, face(0, d, w), 0, 1.7, 2.4, true);
  win(k, face(0, d, w), 0, h - 0.2, 1.1, 1.2, { cross: true });
  const x = d / 2 - 1.7, y0 = h + rise - 1.6;
  k.wall(box(x - 1.3, x + 1.3, y0, y0 + 4.2, -1.3, 1.3));
  for (const side of [0, 1, 2, 3] as Side[]) {
    const f = face(side, 2.6, 2.6).premultiply(new THREE.Matrix4().makeTranslation(x, 0, 0));
    for (let i = 0; i < 6; i++) k.add(box(-0.75, 0.75, y0 + 2.1 + i * 0.28, y0 + 2.28 + i * 0.28, -0.02, 0.05).applyMatrix4(f), 'matte', 0x6e7468);
    k.add(box(-0.9, 0.9, y0 + 1.95, y0 + 2.06, -0.02, 0.07).applyMatrix4(f), 'matte', FRAME);
  }
  k.roof(new THREE.ConeGeometry(2.1, 4, 4).rotateY(Math.PI / 4).translate(x, y0 + 6.2, 0));
  cross(k, x, y0 + 8.1);
  return finish(k, d + 1.4, w + 1, y0 + 9, 0);
}

/** Wayside chapel: one small room, a round door, a bell in a little gable of its own. */
export function chapel(r: () => number, stone: boolean): Building {
  const k = new Kit();
  const w = 5 + r() * 0.8;
  const d = 7.4 + r() * 1.6;
  const h = 4;
  body(k, d, w, h, 0x9b907f);
  const rise = gableRoof(k, d, w, h, 0.5, { alongX: true, eave: 0.3, verge: 0.25 });
  if (stone) clad(k, r, d, w, h, RUBBLE, rise, [0, 2]);
  const f = face(0, d, w);
  portal(k, f, 0.7, 1.7);
  k.add(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 14).rotateX(Math.PI / 2).translate(0, h - 0.25, 0.02).applyMatrix4(f), 'glass', 0x33445a);
  for (const side of [1, 3] as Side[]) archWindow(k, face(side, d, w), 0, 1.7, 0.6, 1.1);
  const y = h + rise;
  const x = d / 2 - 0.35;
  for (const s of [-1, 1]) k.wall(box(x - 0.25, x + 0.25, y - 0.5, y + 1.2, s * 0.62 - 0.2, s * 0.62 + 0.2));
  k.wall(box(x - 0.28, x + 0.28, y + 1.2, y + 1.5, -0.9, 0.9));
  k.add(new THREE.CylinderGeometry(0.16, 0.3, 0.45, 10).translate(x, y + 0.85, 0), 'metal', 0x6f5a35);
  cross(k, x, y + 1.5);
  return finish(k, d + 0.8, w + 0.7, y + 2.7, 0);
}

/** A little roadside chapel of grey cut stone, no bigger than a shed: one step, a round-headed grille, a cross on the gable. */
export function greyChapel(r: () => number): Building {
  const k = new Kit();
  const w = 2.7, d = 3.3, h = 2.5;
  body(k, d, w, h, 0x7f7d78);
  const rise = gableRoof(k, d, w, h, 0.62, { alongX: true, eave: 0.2, verge: 0.18 });
  clad(k, r, d, w, h, { h: 0.27, len: [0.34, 0.62], share: 0.75, shades: [0.8, 0.91, 1.12] }, rise, [0, 2]);
  const f = face(0, d, w);
  portal(k, f, 0.48, 1.15, 0, 0x9b9994, false);
  k.add(box(-0.7, 0.7, -2.4, FLOOR * 0.6, 0, 0.45).applyMatrix4(f), 'rough', 0x85837e);
  k.add(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 12).rotateX(Math.PI / 2).translate(0, h + 0.12, 0.02).applyMatrix4(f), 'glass', 0x33445a);
  for (const side of [1, 3] as Side[]) archWindow(k, face(side, d, w), 0, 1.15, 0.36, 0.55);
  cross(k, d / 2 - 0.1, h + rise - 0.1);
  return finish(k, d + 0.5, w + 0.5, h + rise + 1.1, 0);
}

/**
 * Sant'Alessandro above Lasnigo: a low nave of old render over rough stone with a stepped choir, a gabled
 * front with one stone portal and a round window, and its Romanesque bell tower standing apart at the
 * north side: rough stone, blind-arch friezes, a single opening low down and twin openings above, a flat
 * pyramid roof. Drawn after photographs and the entry of Lombardia Beni Culturali.
 */
export function santAlessandro(r: () => number): Building {
  const k = new Kit();
  const w = 9.5, d = 19, h = 6.2;
  const OLD = 0xb9ab90, ROUGH = 0x9f9583;
  body(k, d, w, h, 0x8f8676);
  gableRoof(k, d, w, h, 0.46, { alongX: true, eave: 0.45, verge: 0.3 });
  clad(k, r, d, w, h * 0.55, RUBBLE);
  const f = face(0, d, w);
  k.add(box(-w / 2, w / 2, FLOOR, 1.4, 0, 0.03).applyMatrix4(f), 'rough', OLD);
  portal(k, f, 0.85, 2, 0, 0xaaa08c);
  // The carved half-round over the door.
  k.add(new THREE.CylinderGeometry(1.25, 1.25, 0.16, 16, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, FLOOR + 2.35, 0.03).applyMatrix4(f), 'rough', 0xb8ad97);
  k.add(new THREE.CylinderGeometry(0.62, 0.62, 0.1, 18).rotateX(Math.PI / 2).translate(0, h - 0.4, 0.03).applyMatrix4(f), 'glass', 0x33445a);
  for (const side of [1, 3] as Side[]) for (const u of [-d * 0.28, 0, d * 0.28]) archWindow(k, face(side, d, w), u, 2.6, 0.7, 1.4);
  // The choir, lower and narrower.
  const cx = -d / 2 - 2.4;
  k.add(box(cx - 2.6, cx + 2.6, -2.4, h - 1.1, -3.1, 3.1), 'rough', OLD);
  gableRoof(k, 5.4, 6.2, h - 1.1, 0.46, { alongX: true, eave: 0.3, verge: 0.2, x: cx });
  // Bell tower: about 20 m, on the left of the front.
  const tw = 4.4, tx = -d * 0.18, tz = w / 2 + tw / 2 + 0.1, th = 17.5;
  const t = new Kit();
  t.add(box(-tw / 2, tw / 2, -2.6, th, -tw / 2, tw / 2), 'rough', ROUGH);
  for (const side of [0, 1, 2, 3] as Side[]) {
    const g = face(side, tw, tw);
    // Corner strips and the blind-arch frieze that closes each floor.
    for (const s of [-1, 1]) t.add(box(s * (tw / 2 - 0.28) - 0.28, s * (tw / 2 - 0.28) + 0.28, 0, th, 0, 0.12).applyMatrix4(g), 'rough', 0xada390);
    for (const y of [6.2, 10, 13.7, th - 0.1]) {
      t.add(box(-tw / 2, tw / 2, y - 0.18, y, 0, 0.16).applyMatrix4(g), 'rough', 0xb9ae99);
      for (let u = -tw / 2 + 0.62; u < tw / 2 - 0.5; u += 0.5) t.add(box(u, u + 0.2, y - 0.62, y - 0.18, 0, 0.13).applyMatrix4(g), 'rough', 0xb2a792);
    }
    archWindow(t, g, 0, 7.4, 0.55, 1.1, 0x15171a);
    for (const y of [10.8, 14.4]) {
      for (const u of [-0.52, 0.52]) archWindow(t, g, u, y, 0.8, 1.25, 0x15171a);
      t.add(new THREE.CylinderGeometry(0.1, 0.12, 1.5, 8).translate(0, y + 0.7, 0.05).applyMatrix4(g), 'rough', 0xcfc6b2);
    }
    // Rough courses.
    for (let i = 0; i < 46; i++) {
      const y = 0.4 + r() * (th - 1.4), u = (r() - 0.5) * (tw - 1.6), l = 0.35 + r() * 0.6;
      if (y > 7 && Math.abs(u) < 1.5 && (y < 9.2 || (y > 10.5 && y < 13) || y > 14.1)) continue;
      t.add(box(u, u + l, y, y + 0.26, -0.03, 0.02).applyMatrix4(g), 'rough', [0x8f8674, 0xb0a691, 0x978b78][i % 3]);
    }
  }
  for (const g of t.parts) k.parts.push({ ...g, geom: g.geom.translate(tx, 0, tz) });
  k.roof(new THREE.ConeGeometry((tw / 2 + 0.45) * Math.SQRT2, 2.1, 4).rotateY(Math.PI / 4).translate(tx, th + 1.05, tz), 0.95);
  cross(k, tx, th + 2, tz);
  return finish(k, d + 7, w + tw * 2, th + 3.2, 0, d / 2 + 1, d / 2 + 5.5);
}
