import * as THREE from 'three';
import { mulberry32 } from '../util/math';
import type { Prepared } from './batch';
import { placement } from './geometry';
import { keepShared, type MatKind } from './materials';
import { EDGE, FRONT, type Site } from './site';
import { textTexture } from './textures';

/**
 * Savoyard chalets in the manner Méribel has built since Peter Lindsay and Christian Durupt's
 * rules of the late 1940s: a stone ground floor, timber (now and then a rendered storey) above it,
 * a low double-pitched slate roof reaching far past the walls, purlin ends under the gables and
 * wooden balconies on the valley side. Each house stands at its real outline and height
 * (`track.places.chalets`, IGN BD TOPO), a big block as several wings. Hotels carry a sign and
 * a porch on the side toward the road.
 */

const STONE = [0x9a9184, 0x8c867c, 0xa39a8a, 0x90887b];
const TIMBER = [0x7d5638, 0x6a472e, 0x8b6846, 0x5b4130, 0x786350, 0x94704a];
const RENDER = [0xe8dfcd, 0xddd0b8, 0xeee7da];
const SLATE = [0x5b5f64, 0x686b6d, 0x54524f, 0x6d655c, 0x4d5257];
const TRIM = [0x4a2f1d, 0x3d2a1c, 0x5a3b24];
const SHUTTERS = [0x5b3d28, 0x4f6148, 0x8a3a2c, 0x6d4630];
const FLOWERS = [0xc8322c, 0xd8567a, 0xd9482a];
/**
 * Upper Carniola (Kranjska Gora, Jasna): a white rendered house with its upper floor or only its
 * gables in dark boards, under a steep roof of grey or brown tiles.
 */
const WHITE = [0xf1ede2, 0xe9e3d3, 0xf4f1e8, 0xe6dcc6];
const DARK_TIMBER = [0x5a3f2a, 0x4a3324, 0x6b4a30, 0x7a5434];
const TILES = [0x5a5653, 0x4d4f52, 0x6a4c3f, 0x74503f, 0x5f5148];
const PANE = 0x33404a;
const DOOR = 0x4a3020;
const MORTAR = 0x7b756b;

const STOREY = 2.9;
/** Built walls stand at least this far from the road's middle: in a town behind its pavement. */
const CLEAR = EDGE + 1.7;
/** How far a house may move back from the road to clear it, metres. */
const BACK = 5;
/** Ground falling more than this under one wing: not drawn. */
const MAX_FALL = 14;

export interface ChaletSpec {
  /** Along the ridge, across it, walls to the eaves (from the lowest ground), fall of the ground under it. */
  l: number;
  w: number;
  h: number;
  fall: number;
  seed: number;
  /** Colours come from the house, not the wing. */
  house: number;
  /** The side toward the road: 0 +z, 1 +x, 2 -z, 3 -x. */
  road: number;
  hotel?: boolean;
  style?: 'carniola';
  /** The stone goes this far into the ground (0.8 when omitted): more where the hillside is steep. */
  foot?: number;
  /** Sides with room for a balcony, same order. */
  open?: boolean[];
}

/** Triangles with their colour, gathered per surface. */
export class Sheets {
  readonly by = new Map<MatKind, { p: number[]; n: number[]; c: number[] }>();
  private readonly col = new THREE.Color();
  constructor(private readonly rng: () => number) {}
  quad(mat: MatKind, color: number, jitter: number, a: number[], b: number[], c: number[], d: number[]): void {
    let s = this.by.get(mat);
    if (!s) this.by.set(mat, (s = { p: [], n: [], c: [] }));
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2];
    const vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const k = 1 + (this.rng() * 2 - 1) * jitter;
    this.col.set(color).multiplyScalar(k);
    for (const q of [a, b, c, a, c, d]) {
      s.p.push(q[0], q[1], q[2]);
      s.n.push(nx, ny, nz);
      s.c.push(this.col.r, this.col.g, this.col.b);
    }
  }
  box(mat: MatKind, color: number, jitter: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
    const q = (a: number[], b: number[], c: number[], d: number[]) => this.quad(mat, color, jitter, a, b, c, d);
    q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  }
  prepared(): Prepared {
    const groups: Prepared['groups'] = [];
    for (const [mat, s] of this.by) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(s.p), 3));
      geom.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(s.n), 3));
      geom.setAttribute('color', new THREE.BufferAttribute(new Float32Array(s.c), 3));
      groups.push({ mat, geom });
    }
    return { groups };
  }
}

/** One side of the house: `u` along it (left to right seen from outside), `out` from the wall. */
interface Side {
  half: number;
  at: (u: number, y: number, out: number) => number[];
}

function sides(l: number, w: number): Side[] {
  const make = (nx: number, nz: number, half: number, dist: number): Side => ({
    half,
    at: (u, y, out) => [nx * (dist + out) + nz * u, y, nz * (dist + out) - nx * u],
  });
  return [make(0, 1, l / 2, w / 2), make(1, 0, w / 2, l / 2), make(0, -1, l / 2, w / 2), make(-1, 0, w / 2, l / 2)];
}

/** Height of the roof's ridge over the eaves. */
export const riseOf = (w: number, style?: ChaletSpec['style']): number => (style ? Math.min(w * 0.42, 5.6) : Math.min(w * 0.21, 4.6));

/** A chalet standing on y = 0, its lowest ground, with its ridge along x. */
export function chalet(spec: ChaletSpec): Prepared {
  const { l, w, h, fall, hotel, foot = 0.8 } = spec;
  const pick = mulberry32(spec.house);
  const rng = mulberry32(spec.seed);
  const one = (list: number[]) => list[Math.floor(pick() * list.length)];
  const alpine = spec.style === 'carniola';
  const stone = one(alpine ? WHITE : STONE), timber = one(alpine ? DARK_TIMBER : TIMBER), render = alpine ? stone : one(RENDER), slate = one(alpine ? TILES : SLATE);
  const trim = one(TRIM), shutter = one(SHUTTERS), flower = one(FLOWERS);
  const rendered = pick() < 0.35;
  const piers = pick() < 0.45 && !alpine;
  const flowers = pick() < 0.45;
  const s = new Sheets(rng);
  const floors = Math.max(1, Math.round(h / STOREY));
  const sh = h / floors;
  const shed = floors === 1 && l * w < 60;
  const rise = riseOf(w, spec.style);
  // Stone up to the first floor, higher where the ground climbs behind it or the block is tall.
  const base = floors === 1 ? h * 0.4 : Math.min(h * 0.62, Math.max(sh * (floors > 5 ? 2 : 1), fall + 0.4));
  const plaster = alpine ? (shed || !rendered ? h : base) : rendered && floors > 2 ? Math.min(h - sh, (Math.floor(base / sh + 0.05) + 1) * sh) : base;
  const all = sides(l, w);

  all.forEach((side, k) => {
    const { half, at } = side;
    const gable = k % 2 === 1;
    const wall = (mat: MatKind, color: number, jitter: number, u0: number, u1: number, y0: number, y1: number, y2 = y1, out = 0) =>
      s.quad(mat, color, jitter, at(u0, y0, out), at(u1, y0, out), at(u1, y2, out), at(u0, y1, out));
    // Stone: courses of blocks, staggered.
    if (alpine) wall('matte', stone, 0.02, -half, half, -foot, base);
    const rows = alpine ? 0 : Math.max(1, Math.round((base + foot) / 0.95));
    const block = Math.max(1.5, (2 * half) / 18);
    for (let r = 0; r < rows; r++) {
      const y0 = -foot + ((base + foot) * r) / rows;
      const y1 = -foot + ((base + foot) * (r + 1)) / rows;
      let u = -half;
      let step = r % 2 ? block * 0.55 : block;
      while (u < half - 0.01) {
        const v = half - (u + step) < 0.5 ? half : u + step;
        wall('rough', rng() < 0.12 ? MORTAR : stone, 0.13, u, v, y0, y1);
        u = v;
        step = block * (0.8 + rng() * 0.4);
      }
    }
    if (plaster > base) wall('matte', render, 0.02, -half, half, base, plaster);
    // Boards, up into the gable.
    const n = 2 * Math.max(1, Math.round(half / Math.max(0.75, half / 14)));
    for (let i = 0; i < n && (gable || plaster < h); i++) {
      const u0 = -half + (2 * half * i) / n;
      const u1 = -half + (2 * half * (i + 1)) / n;
      const top = (u: number) => (gable ? h + rise * (1 - Math.abs(u) / half) : h);
      wall('matte', timber, 0.1, u0, u1, plaster, top(u0), top(u1));
    }
    // A dark beam where the timber starts, and one at the eaves of a gable.
    const beam = (y: number, out = 0.12) => {
      s.quad('matte', trim, 0.03, at(-half, y - 0.13, out), at(half, y - 0.13, out), at(half, y + 0.13, out), at(-half, y + 0.13, out));
      s.quad('matte', trim, 0.03, at(-half, y + 0.13, out), at(half, y + 0.13, out), at(half, y + 0.13, 0), at(-half, y + 0.13, 0));
    };
    if (!alpine) beam(base);
    else if (gable || plaster < h) beam(plaster);
    if (gable && !shed && plaster < h) beam(h);

    // Windows, one a bay, taller where there is a balcony outside.
    const bays = Math.max(1, Math.floor((2 * half - 0.8) / (floors > 3 ? 3.4 : 3)));
    const room = (spec.open?.[k] ?? true) && !shed;
    // The valley side and the gable beside it, and the back of a big block.
    const balconies = room && (k < 2 || floors > 3) && 2 * half > 5;
    const pane = (u: number, y0: number, y1: number, hw: number, color = PANE, mat: MatKind = 'glass') => {
      wall('matte', trim, 0.02, u - hw - 0.12, u + hw + 0.12, y0 - 0.1, y1 + 0.12, y1 + 0.12, 0.03);
      wall(mat, color, 0.02, u - hw, u + hw, y0, y1, y1, 0.06);
    };
    const front = k === spec.road;
    // The attic's window, up in the steep gable.
    if (alpine && gable && !shed && rise > 2.6) pane(0, h + 0.55, h + 1.65, 0.5);
    const doorBay = Math.floor(bays / 2);
    for (let f = 0; f < floors; f++) {
      const y = f * sh;
      const deck = balconies && f > 0 && y > base - 0.5 && !(hotel && front && f === 1);
      for (let b = 0; b < bays; b++) {
        const u = -half + (2 * half * (b + 0.5)) / bays;
        if (front && f === 0 && b === doorBay) {
          if (shed) pane(u, 0.05, Math.min(2.2, h - 0.3), Math.min(1.25, half - 0.5), timber, 'matte');
          else if (!hotel) pane(u, 0.05, 2.15, 0.5, DOOR, 'matte');
          continue;
        }
        if (shed && !front) continue;
        if (deck) pane(u, y + 0.15, y + 2.15, 0.75);
        else {
          pane(u, y + 0.95, y + 2.1, 0.5);
          if (y < plaster - 0.5 && floors < 6) for (const q of [-1, 1]) wall('matte', shutter, 0.04, u + q * 0.9 - 0.25, u + q * 0.9 + 0.25, y + 0.85, y + 2.2, y + 2.2, 0.07);
        }
      }
      if (!deck) continue;
      // The deck, its boarded rail and the flower boxes on it.
      const reach = floors > 3 ? 1.35 : 1.15;
      const hb = gable || floors < 4 ? half * 0.86 : half - 0.5;
      const plate = (u0: number, u1: number, y0: number, y1: number, o0: number, o1: number, color: number, jitter = 0.04) => {
        s.quad('matte', color, jitter, at(u0, y0, o1), at(u1, y0, o1), at(u1, y1, o1), at(u0, y1, o1));
        s.quad('matte', color, jitter, at(u1, y0, o0), at(u0, y0, o0), at(u0, y1, o0), at(u1, y1, o0));
        s.quad('matte', color, jitter, at(u0, y1, o1), at(u1, y1, o1), at(u1, y1, o0), at(u0, y1, o0));
        s.quad('matte', color, jitter, at(u0, y0, o0), at(u1, y0, o0), at(u1, y0, o1), at(u0, y0, o1));
        s.quad('matte', color, jitter, at(u0, y0, o0), at(u0, y0, o1), at(u0, y1, o1), at(u0, y1, o0));
        s.quad('matte', color, jitter, at(u1, y0, o1), at(u1, y0, o0), at(u1, y1, o0), at(u1, y1, o1));
      };
      plate(-hb, hb, y - 0.14, y + 0.02, 0, reach, trim);
      plate(-hb, hb, y + 0.18, y + 0.92, reach - 0.07, reach, timber);
      plate(-hb, hb, y + 0.92, y + 1.02, reach - 0.1, reach + 0.04, trim);
      for (const q of [-1, 1]) plate(q * hb - 0.04, q * hb + 0.04, y + 0.18, y + 0.98, 0, reach, timber);
      if (flowers && floors < 5) {
        const boxes = Math.max(1, Math.round(hb / 2.2));
        for (let b = 0; b < boxes; b++) {
          const u = -hb + (2 * hb * (b + 0.5)) / boxes;
          plate(u - 0.6, u + 0.6, y + 0.84, y + 1.14, reach, reach + 0.22, flower, 0.14);
        }
      }
    }
    // A hotel's way in: a glazed door under a small roof on two stone posts.
    if (hotel && front) {
      pane(0, 0.05, 2.4, 1.3);
      for (const q of [-1.9, 1.9]) {
        const [ax, , az] = at(q - 0.28, 0, 1.5);
        const [bx, , bz] = at(q + 0.28, 0, 2.06);
        s.box('rough', stone, 0.08, Math.min(ax, bx), Math.max(ax, bx), -foot, 2.65, Math.min(az, bz), Math.max(az, bz));
      }
      const [ax, , az] = at(-2.6, 0, 0);
      const [bx, , bz] = at(2.6, 0, 2.4);
      s.box('matte', trim, 0.03, Math.min(ax, bx), Math.max(ax, bx), 2.65, 2.9, Math.min(az, bz), Math.max(az, bz));
    }
  });

  // Stone piers up the corners.
  if (piers && !shed) {
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const px = x * (l / 2 - 0.3), pz = z * (w / 2 - 0.3);
      s.box('rough', stone, 0.1, px - 0.45, px + 0.45, -foot, h - 0.05, pz - 0.45, pz + 0.45);
    }
  }

  // The roof: two slabs, far past the walls, rows of slates in slightly different greys.
  const eave = shed ? 0.5 : Math.min(1.5, 0.7 + w * 0.05);
  const verge = shed ? 0.45 : Math.min(1.6, 0.9 + w * 0.04);
  const pitch = rise / (w / 2);
  const T = 0.24;
  const run = w / 2 + eave;
  const X = l / 2 + verge;
  const yAt = (z: number) => h + rise + 0.05 - Math.abs(z) * pitch;
  const cols = Math.max(2, Math.round((2 * X) / 3.5));
  const courses = Math.max(2, Math.round(run / 2.2));
  for (const q of [1, -1]) {
    const face = (mat: MatKind, color: number, jitter: number, a: number[], b: number[], c: number[], d: number[]) =>
      q > 0 ? s.quad(mat, color, jitter, a, b, c, d) : s.quad(mat, color, jitter, b, a, d, c);
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < courses; j++) {
        const x0 = -X + (2 * X * i) / cols, x1 = -X + (2 * X * (i + 1)) / cols;
        const z0 = (run * j) / courses, z1 = (run * (j + 1)) / courses;
        face('rough', slate, 0.07, [x0, yAt(z1) + T, q * z1], [x1, yAt(z1) + T, q * z1], [x1, yAt(z0) + T, q * z0], [x0, yAt(z0) + T, q * z0]);
      }
    }
    // Underside, eaves board and the boards up the gable.
    face('matte', trim, 0.03, [X, yAt(run), q * run], [-X, yAt(run), q * run], [-X, yAt(0), 0], [X, yAt(0), 0]);
    face('matte', trim, 0.03, [-X, yAt(run) - 0.04, q * run], [X, yAt(run) - 0.04, q * run], [X, yAt(run) + T, q * run], [-X, yAt(run) + T, q * run]);
    face('matte', trim, 0.03, [X, yAt(run) - 0.1, q * run], [X, yAt(0) - 0.1, 0], [X, yAt(0) + T, 0], [X, yAt(run) + T, q * run]);
    face('matte', trim, 0.03, [-X, yAt(0) - 0.1, 0], [-X, yAt(run) - 0.1, q * run], [-X, yAt(run) + T, q * run], [-X, yAt(0) + T, 0]);
  }
  // Purlin ends carrying the roof out over the gables.
  if (!shed) {
    for (const x of [-1, 1]) for (const z of [-w / 2 + 0.15, -w / 4, 0, w / 4, w / 2 - 0.15]) {
      const top = yAt(z) - 0.02;
      const a = (x * l) / 2, b = x * (X - 0.12);
      s.box('matte', trim, 0.04, Math.min(a, b), Math.max(a, b), top - 0.34, top, z - 0.13, z + 0.13);
    }
    const stacks = l > 26 ? 3 : l > 16 ? 2 : 1;
    for (let i = 0; i < stacks; i++) {
      const cx = -l / 2 + (l * (i + 0.3 + rng() * 0.4)) / stacks;
      const cz = (rng() < 0.5 ? -1 : 1) * w * 0.14;
      const top = h + rise + 1.15;
      s.box('rough', stone, 0.08, cx - 0.5, cx + 0.5, yAt(cz) - 0.3, top, cz - 0.4, cz + 0.4);
      s.box('rough', slate, 0.04, cx - 0.65, cx + 0.65, top + 0.18, top + 0.3, cz - 0.55, cz + 0.55);
      s.box('matte', MORTAR, 0.04, cx - 0.35, cx + 0.35, top, top + 0.18, cz - 0.25, cz + 0.25);
    }
  }
  return s.prepared();
}

let signMat: THREE.MeshStandardMaterial | null = null;
let signEdge: THREE.MeshStandardMaterial | null = null;
const signGeom = { box: null as THREE.BoxGeometry | null };

/** The hotel's sign on the wall over its door: HOTEL, no names. */
function hotelSign(site: Site, m: THREE.Matrix4, side: Side, k: number, y: number): void {
  signMat ??= keepShared(new THREE.MeshStandardMaterial({ map: textTexture([{ text: 'HOTEL', size: 96, color: '#f3e6c8', weight: '700' }], '#3a2617', 512, 128), roughness: 0.6 }));
  signEdge ??= keepShared(new THREE.MeshStandardMaterial({ color: 0x3a2617, roughness: 0.7 }));
  const wide = Math.min(5.2, side.half * 1.5);
  const mesh = new THREE.Mesh((signGeom.box ??= new THREE.BoxGeometry(1, 0.25, 0.03)), [signEdge, signEdge, signEdge, signEdge, signMat, signEdge]);
  const [x, , z] = side.at(0, y, 0.22);
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(m).multiply(placement(x, y, z, (k * Math.PI) / 2, wide));
  mesh.name = 'hotel-sign';
  site.props.group.add(mesh);
}

/** Builds one town's mapped chalets. Returns how many houses stand. */
export function placeChalets(site: Site, town: string): number {
  const { route, field } = site;
  const mapped = route.def.track?.places?.chalets?.find((t) => t.town === town);
  const style = mapped?.style;
  const list = mapped?.houses ?? [];
  let standing = 0;
  list.forEach((house, n) => {
    const seed = route.def.seed + n * 977;
    let main: { dx: number; dz: number; floor: number; top: number } | null = null;
    let signed = false;
    house.parts.forEach(([px, pz, pl, pw, pyaw], i) => {
      let x = px + (main?.dx ?? 0);
      let z = pz + (main?.dz ?? 0);
      const c = Math.cos(pyaw);
      const sn = Math.sin(pyaw);
      let lo = Infinity;
      let hi = -Infinity;
      const na = Math.max(2, Math.ceil(pl / 6));
      const nb = Math.max(2, Math.ceil(pw / 6));
      const survey = (): boolean => {
        lo = Infinity;
        hi = -Infinity;
        for (let a = 0; a <= na; a++) for (let b = 0; b <= nb; b++) {
          const u = (a / na - 0.5) * pl;
          const v = (b / nb - 0.5) * pw;
          const qx = x + c * u + sn * v;
          const qz = z - sn * u + c * v;
          if (field.roadDistance(qx, qz) < CLEAR || field.overWater(qx, qz) || field.onLake(qx, qz)) return false;
          if ((a === 0 || a === na) && (b === 0 || b === nb) && field.onSideRoad(x + (qx - x) * 1.12, z + (qz - z) * 1.12, 0.3)) return false;
          const y = field.heightAt(qx, qz);
          lo = Math.min(lo, y);
          hi = Math.max(hi, y);
        }
        return true;
      };
      const near = field.nearestRoad(x, z);
      const ok = () => survey() && hi - lo <= MAX_FALL && (i > 0 || site.free(x, z, pyaw, pl - 1.4, pw - 1.4));
      let good = ok();
      // The biggest wing decides where the house stands: back from the road until it is clear.
      if (!good && i === 0 && near) {
        const ax = x - route.x[near.i];
        const az = z - route.z[near.i];
        const d = Math.hypot(ax, az) || 1;
        for (let step = 1; !good && step <= BACK * 2; step++) {
          x = px + (ax / d) * step * 0.5;
          z = pz + (az / d) * step * 0.5;
          good = ok();
        }
      }
      if (!good || (i > 0 && !main)) return;
      // Which way is down, over a stretch wider than the house.
      const r = pl / 2 + 10;
      const down = (dx: number, dz: number) => field.heightAt(x - dx * r, z - dz * r) - field.heightAt(x + dx * r, z + dz * r);
      const alongX = down(c, -sn);
      const alongZ = down(sn, c);
      // A square house turns its gable to the valley, a long one its long side.
      let yaw = pyaw;
      let l = pl;
      let w = pw;
      if (pl / pw < 1.3 && Math.abs(alongZ) > Math.abs(alongX)) {
        [l, w] = [pw, pl];
        yaw += alongZ > 0 ? -Math.PI / 2 : Math.PI / 2;
      } else if (pl / pw < 1.3 ? alongX < 0 : alongZ < 0) yaw += Math.PI;
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const all = sides(l, w);
      const world = (q: number[]): [number, number] => [x + cy * q[0] + sy * q[2], z - sy * q[0] + cy * q[2]];
      const reach = all.map((side) => Math.min(...[-0.8, 0, 0.8].map((u) => { const [ax, az] = world(side.at(u * side.half, 0, 1.6)); return field.roadDistance(ax, az); })));
      const open = reach.map((d) => d > FRONT - 0.6);
      let road = 0;
      if (near) {
        // The side whose face looks at the nearest road.
        const rx = route.x[near.i] - x;
        const rz = route.z[near.i] - z;
        const look = [rx * sy + rz * cy, rx * cy - rz * sy, -(rx * sy + rz * cy), -(rx * cy - rz * sy)];
        road = look.indexOf(Math.max(...look));
      }
      // Every wing keeps the house's eaves, a little lower each so no two roofs share a plane.
      const floor = main ? Math.min(main.floor, lo) : lo;
      const top = main ? main.top - 0.45 * i : Math.max(lo + Math.max(2.4, house.h), hi + 2.3);
      if (top - hi < 1.6) return;
      // A garage on a steep bank would stand there like a tower.
      if (style && !main && house.h < 3 && hi - lo > 1.6) return;
      const sign = !!house.hotel && !signed;
      const spec: ChaletSpec = { l, w, h: top - floor, fall: hi - floor, seed: seed + i * 31, house: seed, road, hotel: sign, style, open, foot: mapped?.foot };
      const m = placement(x, floor, z, yaw);
      site.props.place(chalet(spec), m);
      if (sign) {
        signed = true;
        const up = Math.max(3.6, field.heightAt(...world(all[road].at(0, 0, 2))) - floor + 3.4);
        hotelSign(site, m, all[road], road, Math.min(up, spec.h - 0.6));
      }
      site.occupy(x, z, pyaw, pl, pw, 1.5);
      site.solid(x, z, pyaw, pl, pw, floor, spec.h + riseOf(w, style) + 0.5);
      if (i === 0) {
        main = { dx: x - px, dz: z - pz, floor, top };
        standing++;
        site.buildings++;
      }
    });
  });
  return standing;
}
