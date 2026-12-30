import * as THREE from 'three';
import { mulberry32 } from '../util/math';
import {
  archWindow, bays, body, box, chimney, corners, face, faceLen, fenestrate, finish, flatRoof, FLOOR, FRAME, frontDoor, gableRoof, GLASS, GLASS_LIT, hipRoof, Kit, METAL,
  STEP, STONE, STOREY, win, WOOD, type Building, type Side,
} from './houseKit';
import { boardChurch, chapel, englishChurch, greyChapel, santAlessandro, southChurch } from './regionalChurches';
import { aure, bastide, brickHouse, clapboard, comasco, dolomite, halfTimber, masia, perched, plainHouse, ranch, savoyard, stoneCottage, tabia } from './regionalHouses';

export type { Building } from './houseKit';

/**
 * Procedural buildings. Each faces local +x (the street side), stands on y = 0 at its
 * centre and is tinted per instance through the 'wall', 'roof' and 'accent' slots.
 * Foundations reach well below ground so a building can sit on a gentle slope.
 */

export type BuildingKind =
  | 'cottage'
  | 'house'
  | 'gablefront'
  | 'modern'
  | 'townhouse'
  | 'shop'
  | 'apartment'
  | 'tower'
  | 'garage'
  | 'garage2'
  | 'barn'
  | 'farmhouse'
  | 'silo'
  | 'adobe'
  | 'church'
  | 'villa'
  | 'duplex'
  // The regions of the real routes (regionalHouses.ts, houseLooks.ts).
  | 'stonecottage'
  | 'whitecottage'
  | 'terrace'
  | 'brickhouse'
  | 'halftimber'
  | 'bastide'
  | 'stonebastide'
  | 'perched'
  | 'stoneperched'
  | 'ironperched'
  | 'comasco'
  | 'masia'
  | 'stonemasia'
  | 'savoyard'
  | 'aure'
  | 'stoneaure'
  | 'auretown'
  | 'stoneauretown'
  | 'fiemme'
  | 'fiemmetall'
  | 'ladinhouse'
  | 'ladintall'
  | 'alpinn'
  | 'alpshop'
  | 'tabia'
  | 'ranch'
  | 'clapboard'
  | 'southchurch'
  | 'stonechurch'
  | 'spirechurch'
  | 'onionchurch'
  | 'englishchurch'
  | 'boardchurch'
  | 'chapel'
  | 'stonechapel'
  | 'greychapel'
  | 'santalessandro'
  | 'plainlow'
  | 'plainsteep'
  | 'plaintall';

// ------------------------------------------------------------------------------------------ houses

function cottage(r: () => number): Building {
  const k = new Kit();
  const w = 8.4 + r() * 2;
  const d = 6.6 + r() * 1.2;
  const h = FLOOR + STOREY + 0.35;
  body(k, d, w, h);
  const pitch = 0.68 + r() * 0.16;
  const rise = gableRoof(k, d, w, h, pitch);
  const shutters = r() < 0.6;
  const n = Math.max(2, Math.floor((w - 0.8) / 2.6));
  const doorBay = Math.floor(r() * n);
  fenestrate(k, d, w, 1, { shutters, cross: r() < 0.5, doorBay });
  const us = bays(w, n);
  frontDoor(k, face(0, d, w), us[doorBay], 1.0, 2.1, r() < 0.7);
  // A small window in each gable.
  for (const side of [1, 3] as Side[]) win(k, face(side, d, w), 0, h + rise * 0.22, 0.75, 0.85, { shutters, sill: false });
  chimney(k, -d * 0.18, (r() < 0.5 ? -1 : 1) * w * 0.3, h + rise * 0.4, h + rise + 0.5);
  return finish(k, d + 1, w + 0.7, h + rise, -us[doorBay]);
}

function house(r: () => number): Building {
  const k = new Kit();
  const w = 9 + r() * 2.6;
  const d = 7.6 + r() * 1.6;
  const h = FLOOR + 2 * STOREY + 0.3;
  body(k, d, w, h);
  // Band between the storeys.
  k.wall(box(-d / 2 - 0.06, d / 2 + 0.06, FLOOR + STOREY - 0.05, FLOOR + STOREY + 0.12, -w / 2 - 0.06, w / 2 + 0.06), 0.88);
  const rise = hipRoof(k, d, w, h, 0.5 + r() * 0.12);
  const n = Math.max(3, Math.floor((w - 0.8) / 2.5));
  const doorBay = Math.floor(n / 2);
  const shutters = r() < 0.45;
  fenestrate(k, d, w, 2, { shutters, roller: !shutters && r() < 0.6, doorBay });
  frontDoor(k, face(0, d, w), bays(w, n)[doorBay], 1.1, 2.2, true);
  corners(k, d, w, FLOOR, h, 0xe9e5dc);
  chimney(k, -d * 0.2, w * 0.22, h + rise * 0.3, h + rise + 0.4);
  return finish(k, d + 1, w + 1, h + rise, -bays(w, n)[doorBay]);
}

function gablefront(r: () => number): Building {
  const k = new Kit();
  const w = 6.8 + r() * 1.4;
  const d = 9 + r() * 2.2;
  const floors = 2;
  const h = FLOOR + floors * STOREY + 0.2;
  body(k, d, w, h);
  const rise = gableRoof(k, d, w, h, 0.72 + r() * 0.12, { alongX: true, eave: 0.4, verge: 0.45 });
  const shutters = r() < 0.5;
  fenestrate(k, d, w, floors, { shutters, doorBay: 0, spacing: 2.3 });
  const f = face(0, d, w);
  const us = bays(w, Math.max(1, Math.floor((w - 0.8) / 2.3)));
  frontDoor(k, f, us[0], 1.0, 2.1, true);
  // Window in the front and back gables.
  win(k, f, 0, h + rise * 0.18, 1.0, 1.1, { shutters });
  win(k, face(2, d, w), 0, h + rise * 0.18, 1.0, 1.1, { shutters });
  // Wooden balcony across the upper floor in front.
  if (r() < 0.55) {
    const y = FLOOR + STOREY;
    k.add(box(d / 2, d / 2 + 1.1, y - 0.12, y + 0.05, -w / 2 + 0.3, w / 2 - 0.3), 'rough', WOOD);
    for (let z = -w / 2 + 0.35; z <= w / 2 - 0.3; z += 0.16) k.add(box(d / 2 + 1.0, d / 2 + 1.06, y + 0.05, y + 0.95, z, z + 0.08), 'rough', 0x6a4529);
    k.add(box(d / 2 + 0.98, d / 2 + 1.1, y + 0.95, y + 1.02, -w / 2 + 0.3, w / 2 - 0.3), 'rough', WOOD);
  }
  chimney(k, -d * 0.25, w * 0.18, h + rise * 0.3, h + rise * 0.95);
  return finish(k, d + 1, w + 1, h + rise, -us[0]);
}

function modern(r: () => number): Building {
  const k = new Kit();
  const w = 10 + r() * 2;
  const d = 8 + r() * 1.2;
  const h1 = FLOOR + 3.1;
  body(k, d, w, h1);
  flatRoof(k, d, w, h1, 0.25, 0xd8d6d0);
  // Upper volume, set off to one side over the lower one.
  const uw = w * 0.62;
  const uz = (r() < 0.5 ? -1 : 1) * (w - uw) * 0.6;
  const h2 = h1 + 3.0;
  k.wall(box(-d / 2 + 0.6, d / 2 + 0.6, h1, h2, uz - uw / 2, uz + uw / 2), 0.96);
  k.add(box(-d / 2 + 0.6, d / 2 + 0.6, h2, h2 + 0.3, uz - uw / 2, uz + uw / 2), 'rough', 0xd8d6d0);
  // Timber cladding and big glazing.
  k.add(box(d / 2 + 0.6, d / 2 + 0.66, h1 + 0.1, h2 - 0.1, uz - uw / 2 + 0.1, uz - uw / 2 + uw * 0.38), 'rough', 0x8a6040);
  for (let z = uz - uw / 2 + 0.2; z < uz - uw / 2 + uw * 0.38; z += 0.18) k.add(box(d / 2 + 0.66, d / 2 + 0.68, h1 + 0.1, h2 - 0.1, z, z + 0.02), 'rough', 0x6a4a30);
  const glassBand = (side: Side, dd: number, ww: number, y0: number, y1: number, u0: number, u1: number, dx = 0, dz = 0) => {
    const f = face(side, dd, ww).premultiply(new THREE.Matrix4().makeTranslation(dx, 0, dz));
    k.add(box(u0, u1, y0, y1, -0.02, 0.02).applyMatrix4(f), 'glass', GLASS);
    for (let u = u0; u <= u1 + 1e-3; u += (u1 - u0) / Math.max(1, Math.round((u1 - u0) / 1.4))) k.add(box(u - 0.04, u + 0.04, y0, y1, -0.02, 0.05).applyMatrix4(f), 'metal', 0x303236);
    k.add(box(u0 - 0.04, u1 + 0.04, y1, y1 + 0.06, -0.02, 0.05).applyMatrix4(f), 'metal', 0x303236);
  };
  glassBand(0, d, w, FLOOR + 0.05, h1 - 0.35, -w / 2 + 0.6, w * 0.15, 0, 0);
  glassBand(2, d, w, FLOOR + 0.05, h1 - 0.35, -w / 2 + 1, w / 2 - 1, 0, 0);
  glassBand(0, d, uw, h1 + 0.5, h2 - 0.4, -uw / 2 + 0.3, uw * 0.1, 0.6, uz);
  glassBand(2, d, uw, h1 + 0.5, h2 - 0.4, -uw / 2 + 0.5, uw / 2 - 0.5, 0.6, uz);
  fenestrate(k, d, w, 1, { sides: [1, 3], width: 0.9, height: 1.6, frame: 0x303236, sill: false });
  const doorU = w * 0.32;
  frontDoor(k, face(0, d, w), doorU, 1.1, 2.3, false);
  return finish(k, d + 1.4, w, h2 + 0.3, -doorU);
}

function townhouse(r: () => number, shop: boolean): Building {
  const k = new Kit();
  const w = 6.5 + r() * 2.2;
  const d = 9.5 + r() * 2;
  const floors = 3 + (r() < 0.35 ? 1 : 0);
  const h = FLOOR + floors * STOREY + 0.25;
  body(k, d, w, h);
  // Cornices between floors.
  for (let fl = 1; fl < floors; fl++) {
    const y = FLOOR + fl * STOREY;
    k.wall(box(d / 2 - 0.1, d / 2 + 0.08, y - 0.06, y + 0.1, -w / 2, w / 2), 0.86);
  }
  const shutters = r() < 0.6;
  const n = Math.max(2, Math.floor((w - 0.6) / 2.2));
  const f = face(0, d, w);
  const us = bays(w, n);
  if (shop) {
    // Shop front: wide glazing, door, sign band and an awning.
    const y1 = FLOOR + 2.6;
    k.add(box(-w / 2 + 0.4, w / 2 - 0.4, FLOOR + 0.25, y1, -0.02, 0.03).applyMatrix4(f), 'glass', GLASS_LIT);
    k.accent(box(-w / 2 + 0.3, w / 2 - 0.3, FLOOR, FLOOR + 0.25, 0, 0.08).applyMatrix4(f), 'gloss', 0.5);
    k.accent(box(-w / 2 + 0.3, w / 2 - 0.3, y1, y1 + 0.5, 0, 0.1).applyMatrix4(f), 'gloss', 0.7);
    for (const u of [-w / 2 + 0.35, w / 2 - 0.35, us[0] + 0.6]) k.add(box(u - 0.06, u + 0.06, FLOOR, y1, 0, 0.07).applyMatrix4(f), 'metal', 0x2e3034);
    k.accent(box(us[0] - 0.5, us[0] + 0.5, FLOOR, FLOOR + 2.3, 0.02, 0.05).applyMatrix4(f), 'gloss', 0.45);
    // Awning: sloped cloth on arms.
    const aw = new THREE.BufferGeometry();
    const a0 = y1 + 0.45;
    const a1 = y1 - 0.15;
    const ax = 1.5;
    aw.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2 + 0.3, a0, 0.05, w / 2 - 0.3, a0, 0.05, -w / 2 + 0.3, a1, ax, w / 2 - 0.3, a1, ax], 3));
    aw.setIndex([0, 2, 1, 1, 2, 3]);
    k.add(aw.applyMatrix4(f), 'cloth', 0xffffff, 'accent', 0);
    k.add(box(-w / 2 + 0.3, w / 2 - 0.3, a1 - 0.25, a1, ax - 0.02, ax + 0.01).applyMatrix4(f), 'cloth', 0xffffff, 'accent');
  } else {
    frontDoor(k, f, us[0], 1.05, 2.2, false);
    us.slice(1).forEach((u) => win(k, f, u, FLOOR + 0.9, 1.1, 1.4, { shutters }));
  }
  for (let fl = 1; fl < floors; fl++) {
    us.forEach((u, i) => {
      win(k, f, u, FLOOR + fl * STOREY + 0.6, 1.05, 1.75, { shutters, cross: !shutters });
      // Small balcony under some tall windows.
      if (fl === 1 && (i + floors) % 2 === 0 && r() < 0.6) {
        const y = FLOOR + fl * STOREY + 0.55;
        k.add(box(u - 0.75, u + 0.75, y - 0.1, y, 0, 0.6).applyMatrix4(f), 'rough', 0xcfcbc2);
        for (let x = u - 0.7; x <= u + 0.72; x += 0.14) k.add(box(x, x + 0.03, y, y + 0.9, 0.55, 0.58).applyMatrix4(f), 'metal', 0x2b2c30);
        k.add(box(u - 0.75, u + 0.75, y + 0.9, y + 0.95, 0.53, 0.6).applyMatrix4(f), 'metal', 0x2b2c30);
      }
    });
  }
  fenestrate(k, d, w, floors, { sides: [2], shutters, spacing: 2.4 });
  fenestrate(k, d, w, floors, { sides: [1, 3], shutters, spacing: 3.4, width: 0.95 });
  let rise: number;
  if (r() < 0.5) rise = gableRoof(k, d, w, h, 0.62 + r() * 0.14, { eave: 0.35, verge: 0.12 });
  else {
    flatRoof(k, d, w, h, 0.7);
    rise = 0.8;
  }
  corners(k, d, w, FLOOR, h, 0xe6e1d6);
  return finish(k, d + 1, w + 0.4, h + rise, -us[0]);
}

function farmhouse(r: () => number): Building {
  const k = new Kit();
  const w = 11 + r() * 3;
  const d = 8.5 + r() * 1.5;
  const h = FLOOR + 2 * STOREY + 0.2;
  body(k, d, w, h);
  const rise = gableRoof(k, d, w, h, 0.6 + r() * 0.12, { eave: 0.8, verge: 0.6 });
  const n = Math.max(3, Math.floor((w - 0.8) / 2.6));
  const doorBay = 1;
  fenestrate(k, d, w, 2, { shutters: true, doorBay });
  frontDoor(k, face(0, d, w), bays(w, n)[doorBay], 1.15, 2.2, false);
  // Long wooden balcony along the upper floor, alpine style.
  const y = FLOOR + STOREY;
  k.add(box(d / 2, d / 2 + 1.2, y - 0.14, y + 0.04, -w / 2 + 0.2, w / 2 - 0.2), 'rough', WOOD);
  for (let z = -w / 2 + 0.25; z <= w / 2 - 0.25; z += 0.18) k.add(box(d / 2 + 1.1, d / 2 + 1.16, y + 0.04, y + 0.98, z, z + 0.1), 'rough', 0x6a4529);
  k.add(box(d / 2 + 1.06, d / 2 + 1.2, y + 0.98, y + 1.05, -w / 2 + 0.2, w / 2 - 0.2), 'rough', WOOD);
  for (const z of [-w / 2 + 0.3, w / 2 - 0.3]) k.add(box(d / 2 + 1.0, d / 2 + 1.14, FLOOR, y, z - 0.07, z + 0.07), 'rough', 0x6a4529);
  // Window boxes with flowers under the balcony windows.
  for (const u of bays(w, Math.max(3, Math.floor((w - 0.8) / 2.6)))) {
    const z = -u;
    k.add(box(d / 2 + 0.02, d / 2 + 0.3, FLOOR + 0.6, FLOOR + 0.82, z - 0.6, z + 0.6), 'rough', WOOD);
    k.add(box(d / 2 + 0.05, d / 2 + 0.33, FLOOR + 0.82, FLOOR + 1.0, z - 0.58, z + 0.58), 'foliage', 0xc8302f);
  }
  chimney(k, -d * 0.15, -w * 0.28, h + rise * 0.4, h + rise + 0.5);
  return finish(k, d + 2.4, w + 1.2, h + rise, -bays(w, n)[doorBay]);
}

function adobe(r: () => number): Building {
  const k = new Kit();
  const w = 7.5 + r() * 3;
  const d = 6.5 + r() * 2;
  const floors = r() < 0.35 ? 2 : 1;
  const h = FLOOR + floors * STOREY + 0.2;
  k.wall(box(-d / 2, d / 2, -2.6, h, -w / 2, w / 2));
  flatRoof(k, d, w, h, 0.45, 0xd9c4a0);
  // Roof beams poking out under the parapet.
  for (const z of bays(w, Math.round(w / 0.9))) k.add(box(d / 2 - 0.2, d / 2 + 0.35, h - 0.35, h - 0.18, z - 0.09, z + 0.09), 'rough', 0x6b4a30);
  fenestrate(k, d, w, floors, { width: 0.8, height: 1.0, frame: 0x6b4a30, sill: false, spacing: 2.6, doorBay: 0 });
  const us = bays(w, Math.max(1, Math.floor((w - 0.8) / 2.6)));
  frontDoor(k, face(0, d, w), us[0], 1.0, 2.0, false);
  return finish(k, d + 0.8, w, h + 0.5, -us[0]);
}

function villa(r: () => number): Building {
  const k = new Kit();
  const w = 13 + r() * 2.6;
  const d = 9.2 + r() * 1.4;
  const h = FLOOR + 2 * STOREY + 0.25;
  body(k, d, w, h);
  const rise = hipRoof(k, d, w, h, 0.46 + r() * 0.08, 0.42);
  // Centre gable over the door, sitting on the same eaves so the roof stays on the house.
  const gw = 4.4;
  const gd = 2.2;
  k.wall(box(d / 2 - 0.05, d / 2 + gd, -1.6, h, -gw / 2, gw / 2));
  const bayRise = gableRoof(k, gd, gw, h, 0.72, { alongX: true, eave: 0.28, verge: 0.22, x: d / 2 + gd / 2 });
  const n = Math.max(3, Math.floor((w - 0.8) / 2.7));
  const doorBay = Math.floor(n / 2);
  fenestrate(k, d, w, 2, { shutters: r() < 0.5, doorBay, roller: r() < 0.35 });
  const f = face(0, d, w);
  frontDoor(k, f, 0, 1.2, 2.3, true);
  win(k, f, 0, h + bayRise * 0.18, 1.0, 1.05, { shutters: true });
  corners(k, d, w, FLOOR, h, 0xe9e5dc);
  chimney(k, -d * 0.2, w * 0.22, h + rise * 0.35, h + rise + 0.45);
  return finish(k, d + gd + 0.8, w + 1, h + Math.max(rise, bayRise), 0, d / 2 + gd);
}

function duplex(r: () => number): Building {
  const k = new Kit();
  const half = 6.4 + r() * 1.2;
  const w = half * 2;
  const d = 7.4 + r() * 1.2;
  const h = FLOOR + 2 * STOREY + 0.2;
  body(k, d, w, h);
  const rise = gableRoof(k, d, w, h, 0.62 + r() * 0.1, { eave: 0.4, verge: 0.28 });
  k.wall(box(-0.08, 0.08, FLOOR, h, -w / 2, w / 2), 0.9);
  const shutters = r() < 0.55;
  for (const unit of [-1, 1]) {
    const f = face(0, d, w);
    const u = unit * half * 0.5;
    frontDoor(k, f, u - 1.15, 1.0, 2.1, true);
    win(k, f, u + 1.05, FLOOR + 0.9, 1.15, 1.35, { shutters });
    win(k, f, u - 1.15, FLOOR + STOREY + 0.7, 1.1, 1.45, { shutters });
    win(k, f, u + 1.05, FLOOR + STOREY + 0.7, 1.1, 1.45, { shutters });
  }
  fenestrate(k, d, w, 2, { sides: [2], shutters, spacing: 2.4 });
  chimney(k, -d * 0.16, 0, h + rise * 0.4, h + rise + 0.4);
  return finish(k, d + 1, w + 0.7, h + rise, -half * 0.5);
}

// ------------------------------------------------------------------------------------------ blocks

function apartment(r: () => number): Building {
  const k = new Kit();
  const w = 22 + r() * 9;
  const d = 11 + r() * 2;
  const floors = 4 + Math.floor(r() * 3);
  const h = FLOOR + 0.3 + floors * STOREY;
  body(k, d, w, h, 0x7d7a74);
  const bay = 3.0;
  const n = Math.floor(w / bay);
  const us = bays(w, n);
  const entry = Math.floor(n / 2);
  const f = face(0, d, w);
  const balconies = r() < 0.75;
  const roller = r() < 0.5;
  for (let fl = 1; fl <= floors; fl++) {
    const y = FLOOR + 0.3 + fl * STOREY;
    k.wall(box(-d / 2 - 0.04, d / 2 + 0.04, y - 0.12, y + 0.06, -w / 2 - 0.04, w / 2 + 0.04), 0.86);
  }
  for (let fl = 0; fl < floors; fl++) {
    const y = FLOOR + 0.3 + fl * STOREY;
    us.forEach((u, i) => {
      if (i === entry) {
        // Stairwell: narrow windows half a floor up.
        if (fl > 0) win(k, f, u, y - 0.6, 0.7, 1.2, { sill: false, frame: 0xdcdcdc });
        return;
      }
      const balcony = balconies && fl > 0 && i % 2 === 1;
      if (balcony) {
        win(k, f, u - 0.45, y + 0.05, 0.85, 2.15, { sill: false, roller });
        win(k, f, u + 0.6, y + 0.85, 0.85, 1.3, { roller });
        k.add(box(u - 1.3, u + 1.3, y - 0.18, y, 0, 1.35).applyMatrix4(f), 'rough', 0xc9c6bf);
        k.accent(box(u - 1.3, u + 1.3, y, y + 1.0, 1.28, 1.35).applyMatrix4(f), 'matte');
        for (const s of [-1, 1]) k.accent(box(u + s * 1.3 - 0.035, u + s * 1.3 + 0.035, y, y + 1.0, 0, 1.35).applyMatrix4(f), 'matte');
      } else {
        win(k, f, u, y + 0.85, 1.25, 1.35, { roller });
      }
    });
  }
  // Entrance with a canopy.
  const eu = us[entry];
  k.add(box(eu - 0.9, eu + 0.9, FLOOR, FLOOR + 2.4, -0.02, 0.03).applyMatrix4(f), 'glass', GLASS_LIT);
  k.add(box(eu - 0.95, eu + 0.95, FLOOR + 2.4, FLOOR + 2.5, -0.02, 0.06).applyMatrix4(f), 'metal', METAL);
  k.add(box(eu - 1.6, eu + 1.6, FLOOR + 2.7, FLOOR + 2.85, 0, 1.6).applyMatrix4(f), 'rough', 0x6c6e72);
  k.add(box(eu - 1.4, eu + 1.4, -0.6, FLOOR, 0, 1.4).applyMatrix4(f), 'rough', STEP);
  fenestrate(k, d, w, floors, { sides: [2], roller, spacing: 3 });
  fenestrate(k, d, w, floors, { sides: [1, 3], roller, spacing: 3.6 });
  let rise = 0.8;
  if (r() < 0.4) rise = hipRoof(k, d, w, h, 0.32, 0.4);
  else {
    flatRoof(k, d, w, h, 0.8);
    k.add(box(-1.5, 1.5, h, h + 2.4, -eu - 1.4, -eu + 1.4), 'matte', 0xd6d3cc);
  }
  return finish(k, d + (balconies ? 2.8 : 1), w + 1, h + rise, -eu);
}

function tower(r: () => number): Building {
  const k = new Kit();
  const w = 16 + r() * 5;
  const d = 15 + r() * 4;
  const floors = 9 + Math.floor(r() * 6);
  const fh = 3.15;
  const h = FLOOR + 1.2 + floors * fh;
  body(k, d, w, h, 0x6e6c68);
  const mull = r() < 0.5 ? 0x2c2e33 : 0xb8bcc2;
  for (const side of [0, 1, 2, 3] as Side[]) {
    const len = faceLen(side, d, w);
    const f = face(side, d, w);
    const u0 = -len / 2 + 0.9;
    const u1 = len / 2 - 0.9;
    // Lobby glazing.
    k.add(box(u0, u1, FLOOR, FLOOR + 3.6, -0.02, 0.03).applyMatrix4(f), 'glass', GLASS_LIT);
    for (let fl = 0; fl < floors; fl++) {
      const y = FLOOR + 1.2 + fl * fh;
      k.add(box(u0, u1, y + 0.75, y + fh - 0.25, -0.02, 0.03).applyMatrix4(f), 'glass', GLASS);
      k.wall(box(u0 - 0.02, u1 + 0.02, y + fh - 0.25, y + fh + 0.75, -0.02, 0.06).applyMatrix4(f), 0.95);
    }
    const panes = Math.round((u1 - u0) / 1.55);
    for (let i = 0; i <= panes; i++) {
      const u = u0 + ((u1 - u0) * i) / panes;
      k.add(box(u - 0.05, u + 0.05, FLOOR, h - 0.3, -0.02, 0.12).applyMatrix4(f), 'metal', mull);
    }
  }
  flatRoof(k, d, w, h, 1.0);
  k.add(box(-3, 3, h, h + 3.4, -4, 4), 'matte', 0xd0cdc6);
  for (const [x, z] of [[-d / 2 + 2.5, w / 2 - 3], [d / 2 - 3, -w / 2 + 2.5], [2.5, w / 2 - 2.2]]) k.add(box(x - 0.9, x + 0.9, h, h + 1.3, z - 0.7, z + 0.7), 'metal', 0x9a9ea4);
  k.add(new THREE.CylinderGeometry(0.06, 0.08, 6, 6).translate(1.5, h + 3.4 + 3, 2), 'metal', 0xa0a4aa);
  k.add(box(d / 2, d / 2 + 1.8, FLOOR + 3.6, FLOOR + 3.85, -w / 4, w / 4), 'rough', 0x606266);
  return finish(k, d + 1, w + 1, h + 3.4, 0);
}

// ------------------------------------------------------------------------------------------ outbuildings

function garage(r: () => number, double: boolean): Building {
  const k = new Kit();
  const w = double ? 6.2 : 3.5;
  const d = 6.2;
  const h = 2.75;
  k.wall(box(-d / 2, d / 2, -1.6, h, -w / 2, w / 2));
  const f = face(0, d, w);
  const doors = double ? [-1.5, 1.5] : [0];
  for (const u of doors) {
    k.add(box(u - 1.25, u + 1.25, 0.02, 2.15, -0.02, 0.03).applyMatrix4(f), 'matte', 0xe3e1dc);
    for (let i = 1; i < 5; i++) k.add(box(u - 1.25, u + 1.25, (2.13 * i) / 5 - 0.012, (2.13 * i) / 5 + 0.012, 0.02, 0.04).applyMatrix4(f), 'matte', 0xb8b6b0);
    k.add(box(u - 1.33, u + 1.33, 2.15, 2.23, -0.02, 0.05).applyMatrix4(f), 'matte', FRAME);
  }
  win(k, face(1, d, w), -1, 1.1, 0.8, 0.7, { sill: false });
  let rise = 0.3;
  if (r() < 0.5) {
    k.add(box(-d / 2 - 0.2, d / 2 + 0.3, h, h + 0.22, -w / 2 - 0.2, w / 2 + 0.2), 'rough', 0x5c5e62);
  } else rise = gableRoof(k, d, w, h, 0.5, { eave: 0.3, verge: 0.25, tiles: true });
  // Concrete apron in front.
  k.add(box(d / 2, d / 2 + 1.2, -0.3, 0.06, -w / 2, w / 2), 'rough', 0xa9a59d);
  return finish(k, d + 1.4, w + 0.5, h + rise, 0);
}

function barn(r: () => number): Building {
  const k = new Kit();
  const w = 14 + r() * 6;
  const d = 9 + r() * 3;
  const h = 4.4 + r() * 1.2;
  k.wall(box(-d / 2, d / 2, -2, h, -w / 2, w / 2));
  k.add(box(-d / 2 - 0.05, d / 2 + 0.05, -2.4, 0.6, -w / 2 - 0.05, w / 2 + 0.05), 'rough', STONE);
  // Vertical boards.
  for (const side of [0, 1, 2, 3] as Side[]) {
    const len = faceLen(side, d, w);
    const f = face(side, d, w);
    for (let u = -len / 2 + 0.3; u < len / 2 - 0.2; u += 0.55) k.wall(box(u - 0.04, u + 0.04, 0.6, h, 0, 0.035).applyMatrix4(f), 0.8);
  }
  const rise = gableRoof(k, d, w, h, 0.62 + r() * 0.1, { eave: 0.6, verge: 0.4 });
  // Big doors with X bracing.
  const f = face(0, d, w);
  const dw = 3.8;
  k.accent(box(-dw / 2, dw / 2, 0, 3.6, 0, 0.07).applyMatrix4(f), 'rough');
  for (const s of [-1, 1]) {
    const g = box(-0.08, 0.08, -2.2, 2.2, 0.07, 0.11).rotateZ(s * 0.85).translate(0, 1.8, 0);
    k.add(g.applyMatrix4(f), 'rough', 0xf0ece4);
  }
  k.add(box(-dw / 2 - 0.12, dw / 2 + 0.12, 3.6, 3.75, 0, 0.12).applyMatrix4(f), 'rough', 0xf0ece4);
  win(k, face(1, d, w), 0, h + rise * 0.2, 1.4, 1.2, { sill: false, frame: 0xf0ece4 });
  for (const side of [0, 2] as Side[]) {
    for (const u of bays(w, 4)) if (side === 2 || Math.abs(u) > 2.6) win(k, face(side, d, w), u, 2.0, 0.9, 0.6, { sill: false, frame: 0xf0ece4 });
  }
  return finish(k, d + 1.2, w + 0.8, h + rise, 0);
}

function silo(r: () => number): Building {
  const k = new Kit();
  const rad = 2.6 + r() * 0.8;
  const h = 11 + r() * 4;
  k.add(new THREE.CylinderGeometry(rad, rad, h + 1.5, 28, 1, true).translate(0, h / 2 - 0.75, 0), 'metal', 0xc4c8cc, undefined, 0.3);
  for (let y = 1.2; y < h; y += 1.6) k.add(new THREE.CylinderGeometry(rad + 0.04, rad + 0.04, 0.08, 28, 1, true).translate(0, y, 0), 'metal', 0x9ea2a8, undefined, 0.3);
  k.add(new THREE.SphereGeometry(rad, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1).translate(0, h, 0), 'metal', 0xb4b8bd, undefined, 0.5);
  k.add(box(rad - 0.05, rad + 0.35, 0.3, h + 0.6, -0.25, 0.25), 'metal', 0x6d7076);
  return finish(k, rad * 2 + 0.6, rad * 2, h + rad * 0.45, 0);
}

// ------------------------------------------------------------------------------------------ church

function church(r: () => number): Building {
  const k = new Kit();
  const w = 9.5 + r() * 1.5;
  const d = 19 + r() * 4;
  const h = 7.6 + r() * 1.2;
  body(k, d, w, h, 0x9a958c);
  const rise = gableRoof(k, d, w, h, 0.92, { alongX: true, eave: 0.45, verge: 0.35 });
  // Buttresses and tall arched windows along the nave.
  for (const side of [1, 3] as Side[]) {
    const f = face(side, d, w);
    const n = Math.round(d / 4.2);
    const us = bays(d, n);
    us.forEach((u) => archWindow(k, f, u, 2.4, 1.15, 3.4));
    for (let i = 0; i <= n; i++) {
      const u = -d / 2 + (d * i) / n;
      k.wall(box(u - 0.35, u + 0.35, -0.5, h - 1.2, 0, 0.55).applyMatrix4(f), 0.93);
      k.add(box(u - 0.38, u + 0.38, h - 1.2, h - 0.95, 0, 0.6).applyMatrix4(f), 'rough', 0xcfc9bc);
    }
  }
  // Apse behind the altar.
  const ar = w / 2 - 0.6;
  k.wall(new THREE.CylinderGeometry(ar, ar, h - 1 + 2.6, 18, 1, false, Math.PI, Math.PI).translate(-d / 2, (h - 1 - 2.6) / 2, 0));
  k.roof(new THREE.ConeGeometry(ar + 0.35, 2.6, 18, 1, false, Math.PI, Math.PI).translate(-d / 2, h - 1 + 1.3, 0));
  // Bell tower in front of the nave.
  const tw = 4.4;
  const tx = d / 2 + tw / 2 - 0.4;
  const th = h + rise + 6.5 + r() * 3;
  k.wall(box(tx - tw / 2, tx + tw / 2, -2.6, th, -tw / 2, tw / 2), 0.97);
  k.add(box(tx - tw / 2 - 0.08, tx + tw / 2 + 0.08, -2.6, 0.8, -tw / 2 - 0.08, tw / 2 + 0.08), 'rough', STONE);
  for (const y of [h, th - 4.4, th]) k.add(box(tx - tw / 2 - 0.12, tx + tw / 2 + 0.12, y - 0.1, y + 0.18, -tw / 2 - 0.12, tw / 2 + 0.12), 'rough', 0xd8d2c4);
  for (const side of [0, 1, 2, 3] as Side[]) {
    const f = face(side, tw, tw).premultiply(new THREE.Matrix4().makeTranslation(tx, 0, 0));
    // Belfry openings, clock and a slit window.
    archWindow(k, f, 0, th - 3.6, 1.3, 1.9, 0x121417);
    const clockY = th - 5.6;
    k.add(new THREE.CylinderGeometry(0.85, 0.85, 0.08, 24).rotateX(Math.PI / 2).translate(0, clockY, 0.05).applyMatrix4(f), 'matte', 0xf4f1ea);
    k.add(new THREE.TorusGeometry(0.85, 0.06, 6, 24).translate(0, clockY, 0.1).applyMatrix4(f), 'gloss', 0x2a2a2a);
    const hand = (len: number, a: number) => box(-0.03, 0.03, 0, len, 0.1, 0.13).rotateZ(a).translate(0, clockY, 0).applyMatrix4(f);
    k.add(hand(0.62, -0.5 - side), 'gloss', 0x1d1d1d);
    k.add(hand(0.45, 2.1 + side * 0.7), 'gloss', 0x1d1d1d);
    if (side !== 2) archWindow(k, f, 0, h * 0.55, 0.45, 1.5);
  }
  // Spire and cross.
  const sh = 7 + r() * 3;
  k.roof(new THREE.ConeGeometry(tw / 2 + 0.45, sh, 8).rotateY(Math.PI / 8).translate(tx, th + 0.18 + sh / 2, 0), 0.95);
  k.add(box(tx - 0.04, tx + 0.04, th + sh, th + sh + 1.3, -0.04, 0.04), 'metal', 0x8c7a4a);
  k.add(box(tx - 0.04, tx + 0.04, th + sh + 0.75, th + sh + 0.85, -0.4, 0.4), 'metal', 0x8c7a4a);
  // Arched portal.
  const pf = face(0, tw, tw).premultiply(new THREE.Matrix4().makeTranslation(tx, 0, 0));
  k.add(box(-1.15, 1.15, FLOOR, FLOOR + 2.6, -0.03, 0.06).applyMatrix4(pf), 'rough', 0xd9d4c8);
  k.add(new THREE.CylinderGeometry(1.15, 1.15, 0.09, 16, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, FLOOR + 2.6, 0.015).applyMatrix4(pf), 'rough', 0xd9d4c8);
  k.accent(box(-0.9, 0.9, FLOOR, FLOOR + 2.6, 0, 0.1).applyMatrix4(pf), 'rough');
  k.accent(new THREE.CylinderGeometry(0.9, 0.9, 0.1, 16, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, FLOOR + 2.6, 0.05).applyMatrix4(pf), 'rough');
  k.add(box(-0.02, 0.02, FLOOR, FLOOR + 3.45, 0.1, 0.12).applyMatrix4(pf), 'rough', 0x3a2618);
  k.add(box(-1.6, 1.6, -0.8, FLOOR, 0, 1.6).applyMatrix4(pf), 'rough', STEP);
  k.add(box(-1.6, 1.6, -0.8, FLOOR * 0.5, 0, 2.1).applyMatrix4(pf), 'rough', STEP);
  // Round window in the front gable either side of the tower would be hidden; put one in the back gable.
  k.add(new THREE.CylinderGeometry(0.9, 0.9, 0.06, 20).rotateZ(Math.PI / 2).translate(-d / 2 - 0.02, h + rise * 0.35, 0), 'glass', 0x3a4f66);
  k.add(new THREE.TorusGeometry(0.95, 0.1, 6, 20).rotateY(Math.PI / 2).translate(-d / 2 - 0.05, h + rise * 0.35, 0), 'rough', 0xd9d4c8);
  return finish(k, d + tw + ar, w + 1.6, th + sh + 1.3, 0, d / 2 + tw - 0.4 + 2.1, d / 2 + ar + 0.4);
}

// ------------------------------------------------------------------------------------------ catalogue

const BUILDERS: Record<BuildingKind, (r: () => number) => Building> = {
  cottage,
  house,
  gablefront,
  modern,
  townhouse: (r) => townhouse(r, false),
  shop: (r) => townhouse(r, true),
  apartment,
  tower,
  garage: (r) => garage(r, false),
  garage2: (r) => garage(r, true),
  barn,
  farmhouse,
  silo,
  adobe,
  church,
  villa,
  duplex,
  stonecottage: (r) => stoneCottage(r, true),
  whitecottage: (r) => stoneCottage(r, false),
  terrace: (r) => stoneCottage(r, true, 3),
  brickhouse: brickHouse,
  aure: (r) => aure(r, false, 2),
  stoneaure: (r) => aure(r, true, 2),
  auretown: (r) => aure(r, false, 3),
  stoneauretown: (r) => aure(r, true, 3),
  fiemme: (r) => dolomite(r, { floors: 2, timber: false }),
  fiemmetall: (r) => dolomite(r, { floors: 3, timber: false }),
  ladinhouse: (r) => dolomite(r, { floors: 2, timber: true }),
  ladintall: (r) => dolomite(r, { floors: 3, timber: true }),
  alpinn: (r) => dolomite(r, { floors: 4, timber: r() < 0.6, hotel: true }),
  alpshop: (r) => dolomite(r, { floors: 3, timber: r() < 0.4, shop: true }),
  tabia,
  greychapel: greyChapel,
  halftimber: halfTimber,
  bastide: (r) => bastide(r, false),
  stonebastide: (r) => bastide(r, true),
  perched: (r) => perched(r, false),
  stoneperched: (r) => perched(r, true),
  ironperched: (r) => perched(r, false, true),
  comasco,
  masia: (r) => masia(r, false),
  stonemasia: (r) => masia(r, true),
  savoyard,
  ranch,
  clapboard,
  southchurch: (r) => southChurch(r, false),
  stonechurch: (r) => southChurch(r, true),
  spirechurch: (r) => southChurch(r, false, true),
  onionchurch: (r) => southChurch(r, false, 'onion'),
  englishchurch: englishChurch,
  boardchurch: boardChurch,
  chapel: (r) => chapel(r, false),
  stonechapel: (r) => chapel(r, true),
  santalessandro: santAlessandro,
  plainlow: (r) => plainHouse(r, 2, 0.32),
  plainsteep: (r) => plainHouse(r, 2, 0.75, false),
  plaintall: (r) => plainHouse(r, 3, 0.32),
};

const cache = new Map<string, Building>();

/** A building of the given kind. Variants differ in size, roof and details; each is built once. */
export function building(kind: BuildingKind, variant: number): Building {
  const key = `${kind}:${variant}`;
  let b = cache.get(key);
  if (!b) {
    b = BUILDERS[kind](mulberry32(variant * 7919 + kind.length * 104729 + kind.charCodeAt(0)));
    b.kind = kind;
    cache.set(key, b);
  }
  return b;
}

/** Wall, roof and accent colours that suit each landscape. */
export interface BuildingPalette {
  walls: number[];
  roofs: number[];
  accents: number[];
  /** Pitched roofs are rare here; flat-roofed houses instead. */
  flat?: boolean;
}

/** The Pyrenees (`scenery.houses.slate`): grey slate roofs over grey stone and pale render, brown and grey-blue shutters. */
export const SLATE_PALETTE: BuildingPalette = {
  walls: [0xd8d0c0, 0xe6dfd0, 0xb9b1a3, 0xcbbfa9, 0xa9a297, 0xeae4d8],
  roofs: [0x4b4f57, 0x545861, 0x43474e, 0x5c5f66],
  accents: [0x5e4632, 0x6b4a2f, 0x51626e, 0x6e2f2a, 0x4a5a48],
};

export const PALETTES: Record<'alpine' | 'mediterranean' | 'moor' | 'desert' | 'limestone', BuildingPalette> = {
  alpine: {
    walls: [0xf3eee2, 0xece2cc, 0xf6f1e6, 0xe4d6bb, 0xdcd3c2, 0xf0e4c8, 0xe8d0b0],
    roofs: [0x5b4a40, 0x6a3f30, 0x4f4f53, 0x7a4632, 0x3f3e42, 0x8a4a33],
    accents: [0x5e3b26, 0x2f5a3a, 0x7a2e2a, 0x34485e, 0x6b4a2f],
  },
  mediterranean: {
    walls: [0xf2e3c6, 0xe9c99b, 0xf4ead8, 0xe6b98a, 0xf0d9b5, 0xd9a77a, 0xf7efe3, 0xe8d3a8],
    roofs: [0xb35a36, 0xa84e30, 0xc0663d, 0x9c4a2e, 0xb8613a],
    accents: [0x2f6b4f, 0x3a6d8c, 0x7e8f4a, 0x8a3b2e, 0x4c7a8a],
  },
  limestone: {
    walls: [0xeadfc8, 0xe2d2b2, 0xf1e8d6, 0xd8c7a6, 0xe7d9bc],
    roofs: [0xa9583a, 0x9d5034, 0xb46440],
    accents: [0x3e6b52, 0x4a6f86, 0x6d5a3c],
  },
  moor: {
    walls: [0xeeeeea, 0xd9d8d2, 0xc9c6bd, 0xb3afa6, 0xe4e1d8],
    roofs: [0x3f4247, 0x46494e, 0x383a3e, 0x52504c],
    accents: [0x2c3e50, 0x6b2d2d, 0x2f4f3a, 0x5a4a3a],
  },
  desert: {
    walls: [0xd9b48a, 0xcfa577, 0xe2c299, 0xc79a6c, 0xe6cfa9],
    roofs: [0xb07a4f, 0x9c6b45],
    accents: [0x3d6e8a, 0x6b4a30, 0x2f6b5a],
    flat: true,
  },
};
