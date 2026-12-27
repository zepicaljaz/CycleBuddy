import * as THREE from 'three';
import { prepare, type Prepared } from './batch';
import { merge, paint, placement, profileExtrude, sweep, v3 } from './geometry';
import type { Model } from './materials';
import type { Site } from './site';
import { ROAD_HALF_WIDTH } from './terrainField';
import { mulberry32 } from '../util/math';

/**
 * What stands beside a road in the Pas valleys of Cantabria (Los Machucos): the stone cabins on
 * the meadows and the village's houses (`track.places.huts`, each at the outline the land registry or OpenStreetMap has)
 * and the statue of the Pasiega cow at the race's finish (`track.places.cow`), modelled on a photo
 * of it (Wikimedia Commons, Vacapasiegamachucos.jpg): red sandstone, the stone left solid under
 * the belly, a white plaque, limestone needles beside it and a two-rail wooden fence round it all.
 */

type Geo = THREE.BufferGeometry;
type Put = (g: Geo, mat: Model[number]['mat'], color: number, jitter?: number) => void;

const STONE = [0x9d9788, 0x8f897b, 0xa8a08d, 0x968c7a];
const SLABS = [0x77736a, 0x6c6961, 0x827a6d];
/** Village houses: whitewash, cream or bare stone under red tiles. */
const HOUSE_WALLS = [0xe9e3d6, 0xe3d8c2, 0xa39c8c, 0xded2b8, 0x9d9687];
const TILES = [0x9a5a42, 0x8c4f3a, 0xa5644a];
const SHUTTER = [0x5b3d28, 0x3f5a41, 0x6d4630];
const DOOR = 0x4a3a2c;
const DARK = 0x2a2723;
const SANDSTONE = 0xd0a67c;
const SANDSTONE_ROUGH = 0xbd8e66;
const SANDSTONE_HEAD = 0xb98472;
const LIMESTONE = 0xd2cec3;
const PLAQUE = 0xe4e0d6;
const WOOD = 0x6b5a45;
const RAIL = 0xa59a83;

/** Nothing built stands nearer the road's middle than this. */
const CLEAR = ROAD_HALF_WIDTH + 0.6;
/** Steeper than this across its length, a cabin is not drawn (metres from its lowest to highest corner). */
const MAX_FALL = 6;

function model(seed: number, build: (put: Put) => void): Prepared {
  const parts: Model = [];
  const put: Put = (g, mat, color, jitter = 0.05) => {
    parts.push({ geom: paint(g, color, { crease: 0, jitter, seed: seed++ }), mat });
  };
  build(put);
  return prepare(parts);
}

const box = (ax: number, bx: number, ay: number, by: number, az: number, bz: number): Geo =>
  new THREE.BoxGeometry(bx - ax, by - ay, bz - az).translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);

/** A cabin: rubble walls, a low roof of stone slabs along its length (x), the door and a hayloft opening on +z. */
function cabin(l: number, w: number, fall: number, seed: number): Prepared {
  const rng = mulberry32(seed);
  const wall = w > 6.5 ? 4.1 : 3.1;
  const rise = w * 0.24;
  const stone = STONE[Math.floor(rng() * STONE.length)];
  const slab = SLABS[Math.floor(rng() * SLABS.length)];
  return model(seed, (put) => {
    put(box(-l / 2, l / 2, -fall - 0.8, wall, -w / 2, w / 2), 'rough', stone, 0.08);
    put(profileExtrude([[-w / 2, 0], [w / 2, 0], [0, rise]], l).rotateY(Math.PI / 2).translate(0, wall, 0), 'rough', stone, 0.08);
    // Corner stones, paler and a little proud.
    for (const x of [-1, 1]) for (const z of [-1, 1]) put(box(x * (l / 2 - 0.22) - 0.26, x * (l / 2 - 0.22) + 0.26, -fall - 0.8, wall - 0.05, z * (w / 2 - 0.22) - 0.26, z * (w / 2 - 0.22) + 0.26), 'rough', 0xb3ac9b, 0.08);
    // Two slopes of slabs, past the walls all round.
    const run = w / 2 + 0.35;
    const drop = (rise / (w / 2)) * run;
    const long = Math.hypot(run, drop);
    for (const s of [-1, 1]) {
      const g = new THREE.BoxGeometry(l + 0.6, 0.16, long, Math.max(2, Math.round(l / 2)), 1, 2);
      put(g.rotateX(s * Math.atan2(drop, run)).translate(0, wall + rise + 0.08 - drop / 2, (s * run) / 2), 'rough', slab, 0.12);
    }
    const front = w / 2;
    const doorX = (rng() - 0.5) * l * 0.3;
    put(box(doorX - 0.6, doorX + 0.6, 0, 2, front - 0.05, front + 0.03), 'matte', DOOR);
    put(box(doorX - 0.8, doorX + 0.8, 2, 2.22, front - 0.05, front + 0.06), 'rough', 0xb3ac9b);
    const winX = doorX + (doorX > 0 ? -1 : 1) * Math.min(2.6, l * 0.28);
    put(box(winX - 0.3, winX + 0.3, 1.1, 1.65, front - 0.05, front + 0.03), 'matte', DARK);
    if (wall > 4) put(box(winX - 0.45, winX + 0.45, 2.7, 3.7, front - 0.05, front + 0.03), 'matte', DOOR);
  });
}

/** A village house: two floors, or one when it is small, red tiles, windows on both long sides, a wooden balcony on some. */
function house(l: number, w: number, fall: number, seed: number): Prepared {
  const rng = mulberry32(seed);
  const pick = (list: number[]) => list[Math.floor(rng() * list.length)];
  const wall = Math.min(l, w) < 5 ? 3 : 5.3;
  const rise = Math.min(w * 0.23, 2.6);
  const color = pick(HOUSE_WALLS);
  const trim = pick(SHUTTER);
  const tile = pick(TILES);
  return model(seed, (put) => {
    put(box(-l / 2, l / 2, 0, wall, -w / 2, w / 2), 'matte', color, 0.02);
    put(box(-l / 2 - 0.04, l / 2 + 0.04, -fall - 0.8, 0.5, -w / 2 - 0.04, w / 2 + 0.04), 'rough', 0x938c7d, 0.06);
    put(profileExtrude([[-w / 2, 0], [w / 2, 0], [0, rise]], l).rotateY(Math.PI / 2).translate(0, wall, 0), 'matte', color, 0.02);
    const run = w / 2 + 0.55;
    const drop = (rise / (w / 2)) * run;
    for (const s of [-1, 1]) {
      const g = new THREE.BoxGeometry(l + 0.8, 0.18, Math.hypot(run, drop));
      put(g.rotateX(s * Math.atan2(drop, run)).translate(0, wall + rise + 0.09 - drop / 2, (s * run) / 2), 'rough', tile, 0.05);
    }
    const chimney = (rng() - 0.5) * l * 0.6;
    put(box(chimney - 0.3, chimney + 0.3, wall + rise * 0.4, wall + rise + 0.8, w * 0.12, w * 0.12 + 0.6), 'matte', color, 0.02);
    const n = Math.max(2, Math.floor(l / 2.8));
    const door = Math.floor(rng() * n);
    for (const s of [-1, 1]) {
      const face = (s * w) / 2;
      const slab = (x: number, half: number, y0: number, y1: number, out: number, c: number, mat: Model[number]['mat'] = 'matte') =>
        put(box(x - half, x + half, y0, y1, Math.min(face - 0.05 * s, face + out * s), Math.max(face - 0.05 * s, face + out * s)), mat, c);
      for (let k = 0; k < n; k++) {
        const x = -l / 2 + (l * (k + 0.5)) / n;
        for (const y of wall > 4 ? [1.1, 3.4] : [1.1]) {
          if (s > 0 && k === door && y < 2) {
            slab(x, 0.55, 0.1, 2.2, 0.03, trim);
            continue;
          }
          slab(x, 0.72, y - 0.05, y + 1.25, 0.025, trim);
          slab(x, 0.42, y, y + 1.2, 0.04, 0x33404a, 'glass');
        }
      }
    }
    if (wall > 4 && l > 7 && rng() < 0.45) {
      const b = l * 0.32;
      put(box(-b, b, 2.95, 3.07, w / 2, w / 2 + 1), 'matte', trim);
      put(box(-b, b, 3.85, 3.93, w / 2 + 0.92, w / 2 + 1), 'matte', trim);
      for (let k = 0; k <= 6; k++) put(box(-b + (2 * b * k) / 6 - 0.03, -b + (2 * b * k) / 6 + 0.03, 3.07, 3.9, w / 2 + 0.93, w / 2 + 0.99), 'matte', trim);
    }
  });
}

/** What is left of one: broken walls round a rubble floor, no roof. */
function ruin(l: number, w: number, fall: number, seed: number): Prepared {
  const rng = mulberry32(seed);
  const stone = STONE[Math.floor(rng() * STONE.length)];
  return model(seed, (put) => {
    const side = (len: number, turn: number, off: number) => {
      const n = Math.max(3, Math.round(len / 1.6));
      const shape: [number, number][] = [[-len / 2, -fall - 0.8]];
      shape.push([len / 2, -fall - 0.8]);
      for (let k = n; k >= 0; k--) shape.push([-len / 2 + (len * k) / n, 0.7 + rng() * 2]);
      const g = profileExtrude(shape, 0.6);
      // The extrusion is centred across; turn it onto its side of the box.
      g.computeBoundingBox();
      const b = g.boundingBox!;
      g.translate(0, 0, -(b.min.z + b.max.z) / 2 + off);
      put(turn ? g.rotateY(turn) : g, 'rough', stone, 0.1);
    };
    side(l, 0, w / 2 - 0.3);
    side(l, 0, -w / 2 + 0.3);
    side(w, Math.PI / 2, l / 2 - 0.3);
    side(w, Math.PI / 2, -l / 2 + 0.3);
    for (let k = 0; k < 4; k++) {
      const r = 0.4 + rng() * 0.5;
      put(new THREE.DodecahedronGeometry(r, 0).translate((rng() - 0.5) * l * 0.6, r * 0.2, (rng() - 0.5) * w * 0.5), 'rough', stone, 0.1);
    }
  });
}

export function placeHuts(site: Site): { x: number; z: number; house: boolean }[] {
  const standing: { x: number; z: number; house: boolean }[] = [];
  const { route, field } = site;
  for (const [k, h] of (route.def.track?.places?.huts ?? []).entries()) {
    const c = Math.cos(h.yaw);
    const s = Math.sin(h.yaw);
    let { x, z } = h;
    const near = field.nearestRoad(x, z);
    let lo = Infinity;
    let hi = -Infinity;
    const survey = () => {
      lo = Infinity;
      hi = -Infinity;
      for (const a of [-0.5, 0, 0.5]) {
        for (const b of [-0.5, 0, 0.5]) {
          const px = x + c * a * h.l + s * b * h.w;
          const pz = z - s * a * h.l + c * b * h.w;
          if (field.roadDistance(px, pz) < CLEAR || field.overWater(px, pz)) return false;
          const y = field.heightAt(px, pz);
          lo = Math.min(lo, y);
          hi = Math.max(hi, y);
        }
      }
      return true;
    };
    // One whose corner stands on the road's verge moves straight back from it, up to 3 m.
    let ok = survey();
    for (let step = 0; !ok && near && step < 6; step++) {
      const d = Math.hypot(h.x - route.x[near.i], h.z - route.z[near.i]) || 1;
      x += ((h.x - route.x[near.i]) / d) * 0.5;
      z += ((h.z - route.z[near.i]) / d) * 0.5;
      ok = survey();
    }
    if (!ok || hi - lo > MAX_FALL || !site.free(x, z, h.yaw, h.l - 1.5, h.w - 1.5)) continue;
    // The door side (+z) looks at the road or, on a slope, downhill: whichever the road is on.
    let yaw = h.yaw;
    if (near && (route.x[near.i] - x) * s + (route.z[near.i] - z) * c < 0) yaw += Math.PI;
    const floor = Math.max(lo + 0.1, hi - 1.2);
    const seed = route.def.seed + k * 131;
    standing.push({ x, z, house: !!h.house });
    site.props.place((h.ruin ? ruin : h.house ? house : cabin)(h.l, h.w, floor - lo, seed), placement(x, floor, z, yaw));
    site.occupy(x, z, h.yaw, h.l, h.w, 1.5);
    site.solid(x, z, h.yaw, h.l, h.w, lo, floor - lo + (h.ruin ? 2.5 : h.house ? 7 : 4.5));
  }
  return standing;
}

/** The cow, 2.7 m long, standing along x with its head (at -x) turned to look out over +z. */
export function pasiegaCow(): Prepared {
  return model(5, (put) => {
    // Barrel: deep chest, sagging belly, high square hips.
    const spine = [v3(-0.95, 1.2), v3(-0.75, 1.17), v3(-0.4, 1.12), v3(0, 1.09), v3(0.45, 1.12), v3(0.85, 1.2), v3(1.08, 1.24), v3(1.2, 1.22)];
    const girth: [number, number][] = [[0.17, 0.26], [0.27, 0.38], [0.33, 0.43], [0.36, 0.46], [0.36, 0.43], [0.32, 0.35], [0.27, 0.3], [0.15, 0.2]];
    put(sweep(spine, (t) => {
      const u = t * (girth.length - 1);
      const k = Math.min(girth.length - 2, Math.floor(u));
      return [girth[k][0] + (girth[k + 1][0] - girth[k][0]) * (u - k), girth[k][1] + (girth[k + 1][1] - girth[k][1]) * (u - k)];
    }, { sides: 10, exp: 2.4 }), 'rough', SANDSTONE, 0.04);
    // Neck, up and forward, then the head turned toward +z.
    put(sweep([v3(-0.8, 1.2, 0), v3(-1.1, 1.42, 0.03), v3(-1.33, 1.6, 0.1)], (t) => [0.2 - 0.06 * t, 0.36 - 0.17 * t], { sides: 8 }), 'rough', SANDSTONE, 0.04);
    put(sweep([v3(-1.3, 1.72, 0.04), v3(-1.38, 1.58, 0.2), v3(-1.44, 1.36, 0.36), v3(-1.46, 1.24, 0.42)], (t) => [0.15 - 0.05 * t, 0.16 - 0.07 * t], { sides: 8 }), 'rough', SANDSTONE_HEAD, 0.04);
    // Ears and the poll between them.
    for (const s of [-1, 1]) put(new THREE.ConeGeometry(0.07, 0.24, 5).rotateZ(s * 1.9).rotateY(-0.5).translate(-1.3 + s * 0.16, 1.68, 0.06 + s * 0.08), 'rough', SANDSTONE_HEAD, 0.04);
    // Legs, thick stone ones, fore and hind.
    for (const [x, z] of [[-0.72, 0.2], [-0.62, -0.2], [0.98, 0.2], [0.86, -0.2]]) {
      put(sweep([v3(x, 1, z), v3(x + (x > 0 ? 0.08 : 0), 0.55, z), v3(x, 0.08, z)], (t) => [0.14 - 0.06 * t, (x > 0 ? 0.24 : 0.16) - (x > 0 ? 0.15 : 0.07) * t], { sides: 7 }), 'rough', SANDSTONE, 0.04);
      put(box(x - 0.14, x + 0.1, 0, 0.12, z - 0.09, z + 0.09), 'rough', SANDSTONE, 0.04);
    }
    // Tail down the back, and the stone left solid under the belly, rough from the chisel.
    put(sweep([v3(1.2, 1.38, 0), v3(1.28, 1.1, 0), v3(1.24, 0.45, 0)], () => [0.05, 0.06], { sides: 5 }), 'rough', SANDSTONE_HEAD, 0.04);
    const slab = new THREE.BoxGeometry(1.75, 0.85, 0.26, 7, 3, 1).translate(0.12, 0.42, 0);
    put(slab, 'rough', SANDSTONE_ROUGH, 0.16);
    put(box(-1.05, 1.25, -0.5, 0.05, -0.42, 0.42), 'rough', SANDSTONE_ROUGH, 0.12);
    // The plaque stone at its feet.
    put(new THREE.BoxGeometry(0.62, 0.36, 0.12).rotateX(-0.6).translate(0.05, 0.12, 0.72), 'rough', PLAQUE, 0.02);
  });
}

/** A needle of weathered limestone, `h` metres tall. */
function needle(h: number, r: number, seed: number): Prepared {
  const rng = mulberry32(seed);
  return model(seed, (put) => {
    const n = 5;
    const path = Array.from({ length: n + 1 }, (_, k) => v3((rng() - 0.5) * r * 0.5, -0.5 + ((h + 0.5) * k) / n, (rng() - 0.5) * r * 0.4));
    const widths = path.map((_, k) => r * (1 - 0.72 * (k / n) ** 1.3) * (0.8 + rng() * 0.4));
    put(sweep(path, (t) => {
      const w = widths[Math.min(n, Math.round(t * n))];
      return [w, w * 0.7];
    }, { sides: 6, ref: v3(1, 0, 0) }), 'rough', LIMESTONE, 0.12);
  });
}

/** A two-rail wooden fence along a closed line. */
function placeFence(site: Site, line: [number, number][]): void {
  const { field } = site;
  const pts: THREE.Vector3[] = [];
  for (let k = 1; k < line.length; k++) {
    const [ax, az] = line[k - 1];
    const [bx, bz] = line[k];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2.2));
    for (let i = 0; i < n; i++) pts.push(v3(ax + ((bx - ax) * i) / n, 0, az + ((bz - az) * i) / n));
  }
  const ok = pts.map((p) => {
    p.y = field.heightAt(p.x, p.z);
    return field.roadDistance(p.x, p.z) > CLEAR;
  });
  const posts: Geo[] = [];
  const rails: Geo[] = [];
  for (let k = 0; k < pts.length; k++) {
    if (!ok[k]) continue;
    const a = pts[k];
    posts.push(new THREE.CylinderGeometry(0.07, 0.08, 1.6, 6).translate(a.x, a.y + 0.45, a.z));
    const j = (k + 1) % pts.length;
    if (!ok[j]) continue;
    const b = pts[j];
    for (const h of [0.6, 1.08]) rails.push(sweep([v3(a.x, a.y + h, a.z), v3(b.x, b.y + h, b.z)], () => [0.05, 0.05], { sides: 5, ref: v3(0, 1, 0) }));
  }
  if (posts.length) site.props.addWorld(paint(merge(posts), WOOD, { crease: 0, jitter: 0.06, seed: 3 }), 'matte');
  if (rails.length) site.props.addWorld(paint(merge(rails), RAIL, { crease: 0, jitter: 0.06, seed: 4 }), 'matte');
}

/** A picnic table with its two benches, under the needles. */
function picnicTable(): Prepared {
  return model(9, (put) => {
    put(box(-0.9, 0.9, 0.7, 0.77, -0.38, 0.38), 'matte', RAIL);
    for (const z of [-0.72, 0.72]) put(box(-0.9, 0.9, 0.42, 0.48, z - 0.13, z + 0.13), 'matte', RAIL);
    for (const x of [-0.65, 0.65]) put(box(x - 0.05, x + 0.05, -0.3, 0.7, -0.75, 0.75).scale(1, 1, 0.95), 'matte', WOOD);
  });
}

function placeCow(site: Site): void {
  const { route, field } = site;
  const cow = route.def.track?.places?.cow;
  if (!cow) return;
  const near = field.nearestRoad(cow.x, cow.z);
  // Its flank and the look over its shoulder (+z) face the road.
  const yaw = near ? Math.atan2(route.x[near.i] - cow.x, route.z[near.i] - cow.z) : 0;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const spot = (a: number, b: number) => ({ x: cow.x + c * a + s * b, z: cow.z - s * a + c * b });
  const put = (what: Prepared, a: number, b: number, turn: number, d: number, w: number, h: number) => {
    const p = spot(a, b);
    if (field.roadDistance(p.x, p.z) < CLEAR + Math.max(d, w) / 2) return;
    const y = field.heightAt(p.x, p.z);
    site.props.place(what, placement(p.x, y, p.z, yaw + turn));
    site.occupy(p.x, p.z, yaw + turn, d, w, 3);
    site.solid(p.x, p.z, yaw + turn, d, w, y, h);
  };
  put(pasiegaCow(), 0, 0, 0, 2.8, 1.2, 1.9);
  // As in the photo: two needles past the head, low blocks between, the table behind them.
  put(needle(2.6, 0.75, 21), -3.4, -2.6, 0.4, 1.4, 1.2, 2.6);
  put(needle(1.8, 0.95, 22), -4.6, -0.8, 1.2, 1.8, 1.5, 1.8);
  put(needle(0.7, 0.8, 23), -3.1, 0.6, 2, 1.4, 1.2, 0.7);
  put(needle(0.5, 0.7, 24), -1.9, -1.9, 0.9, 1.2, 1, 0.5);
  put(picnicTable(), -3, -5.2, 0.3, 1.9, 1.7, 0.9);
  if (cow.fence) placeFence(site, cow.fence);
}

/** A culvert's mouth: a masonry wall across the river with a dark arch in it. */
function culvertMouth(w: number): Prepared {
  return model(17, (put) => {
    put(box(-w / 2 - 1.6, w / 2 + 1.6, -2.5, 1.5, -1.1, 0), 'rough', STONE[1], 0.1);
    put(box(-w / 2 - 1.8, w / 2 + 1.8, 1.5, 1.72, -1.2, 0.12), 'rough', 0xb3ac9b, 0.06);
    put(new THREE.CircleGeometry(w / 2 - 0.5, 12, 0, Math.PI).scale(1, 0.55, 1).translate(0, -0.35, 0.03), 'matte', DARK, 0);
    put(box(-w / 2 + 0.5, w / 2 - 0.5, -2.5, -0.33, -0.01, 0.03), 'matte', DARK, 0);
  });
}

function placeCulverts(site: Site): void {
  for (const c of site.route.def.track?.places?.culverts ?? []) {
    if (site.field.roadDistance(c.x, c.z) < CLEAR) continue;
    // On the banks' height just behind the mouth, the water below it.
    const y = site.field.heightAt(c.x - Math.sin(c.yaw) * 4, c.z - Math.cos(c.yaw) * 4);
    site.props.place(culvertMouth(c.w), placement(c.x, y - 1, c.z, c.yaw));
    site.occupy(c.x, c.z, c.yaw, c.w + 3.2, 1.4, 1);
  }
}

/** The cabins, then the statue: nothing on any other road. */
export function placePasiega(site: Site): void {
  placeCow(site);
  placeCulverts(site);
  placeHuts(site);
}
