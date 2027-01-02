import * as THREE from 'three';
import { atDetail, curve, loft, merge, outline, paint, q, sweep, tube, v3, type Detail } from './geometry';
import { clip, ellipsoid, isosurface, smax, smin, soup, type Soup } from './isosurface';
import { arc, ATLAS, BODY, Garment, quarter, seamAt, type Cloth } from './kitAtlas';
import type { MatKind, Model } from './materials';
import {
  ANKLE_Y, ARM, ARM_REST, BALL, CHEST, FOREARM, gripMatrix, HEAD, HIP_Y, LEG, LEG_Z, NECK_AT, PALM, PELVIS, restArm, SHIN, SHOULDER_AT, THIGH, UPPER_ARM,
} from './personPose';
import { buildFrame, buildLens } from './riderGlasses';
import { buildHead, headNormal, headPoint, headShell, onHead, shortHairline } from './riderHead';
import { buildHelmet, farHelmet } from './riderHelmet';
import { buildShoe, buildTrainer } from './riderShoe';
import { capped, ellipse, table } from './riderTorso';

/*
 * A person on foot, built like the cyclists and from their parts: the same head, shoes, helmet and
 * glasses, the same thickness of leg and arm, clothes as one smooth surface. Modelled standing with
 * the arms out to the sides (the rest pose of personPose.ts) and bent by the vertex shader
 * (people.ts): every vertex follows two of the nineteen bones.
 *
 * `rig` on a vertex: bone, other bone, the other one's share, and which of the person's own colours
 * it takes (`DYES`, 0 for none). So a whole crowd of one figure is one draw call, each in their own clothes.
 */

const { smoothstep: ss } = THREE.MathUtils;
const DEG = Math.PI / 180;
const WHITE = 0xffffff;

/** The colours a person is given, in the order of `rig.w`. 0 is the vertex's own colour. */
export const DYES = ['none', 'skin', 'top', 'accent', 'legs', 'shoes', 'hair', 'hat', 'extra', 'socks', 'lens', 'frame'] as const;
export type Dye = (typeof DYES)[number];

export interface Figure {
  build: 'man' | 'woman' | 'elder' | 'child';
  /** `kit` is a jersey cut for the drawn kits (kitTextures.ts); the plain one has a stripe and cuffs. */
  top: 'jersey' | 'kit' | 'tee' | 'shirt';
  /** `bib`: the cyclist's shorts. `kit` the same for a drawn kit. */
  legs: 'bib' | 'kit' | 'shorts' | 'trousers';
  shoes: 'race' | 'trainers';
  on: 'hair' | 'long' | 'cap' | 'hat' | 'helmet';
  face?: 'beard' | 'tash';
  glasses?: boolean;
  apron?: boolean;
  /** Band round the chest in the accent colour. */
  stripe?: boolean;
  /** In the right hand, or in both. */
  holds?: 'flag' | 'phone';
}

/** Height against the man's 1.79 m. */
export const SIZE: Record<Figure['build'], number> = { man: 1, woman: 0.935, elder: 0.965, child: 0.68 };
/** A child's head is larger for its height. */
const HEAD_SIZE: Record<Figure['build'], number> = { man: 1, woman: 0.98, elder: 1, child: 1.4 };
export const HEAD_AT = v3(0.014, 1.664);

type Hold = [bone: number, other: number, share: number];
type Holding = (x: number, y: number, z: number) => Hold;

interface Piece {
  geom: THREE.BufferGeometry;
  hold: Holding;
  dye: Dye;
  mat: MatKind | 'kit';
}

// ---------------------------------------------------------------- the body under the clothes

/** Sections of a man's trunk by height: half width, depth in front and behind, middle. */
const TY = [0.84, 0.9, 0.95, 1.0, 1.06, 1.12, 1.18, 1.26, 1.34, 1.4, 1.44, 1.47, 1.5, 1.53];
const TW = [0.158, 0.166, 0.163, 0.153, 0.14, 0.137, 0.142, 0.156, 0.167, 0.166, 0.16, 0.14, 0.081, 0.06];
const TF = [0.098, 0.102, 0.104, 0.103, 0.1, 0.1, 0.105, 0.114, 0.117, 0.108, 0.095, 0.08, 0.064, 0.055];
const TB = [0.1, 0.108, 0.104, 0.094, 0.086, 0.084, 0.09, 0.1, 0.108, 0.108, 0.1, 0.088, 0.072, 0.062];
const TX = [0, 0, 0, 0.003, 0.006, 0.006, 0.002, -0.004, -0.01, -0.014, -0.014, -0.013, -0.011, -0.008];

interface Shape {
  w: (y: number) => number;
  f: (y: number) => number;
  b: (y: number) => number;
  extra: (x: number, y: number, z: number) => number;
}
const SHAPES: Record<Figure['build'], Shape> = {
  man: { w: () => 1, f: () => 1, b: () => 1, extra: () => 1 },
  // Narrower shoulders and waist, wider hips, a bust.
  woman: {
    w: (y) => table([0.85, 0.95, 1.1, 1.25, 1.42], [1.07, 1.05, 0.9, 0.9, 0.93], y),
    f: (y) => table([0.9, 1.1, 1.25, 1.4], [0.98, 0.88, 0.9, 0.92], y),
    b: (y) => table([0.9, 1.1, 1.3], [1.08, 0.92, 0.9], y),
    extra: (x, y, z) => ellipsoid(x - 0.058, y - 1.285, Math.abs(z) - 0.064, 0.064, 0.07, 0.066),
  },
  // A bit of a belly.
  elder: { w: (y) => table([0.95, 1.08, 1.25, 1.4], [1.04, 1.16, 1.07, 0.99], y), f: (y) => table([0.95, 1.07, 1.25], [1.06, 1.24, 1.06], y), b: () => 1.03, extra: (x, y, z) => ellipsoid(x - 0.05, y - 1.07, z, 0.105, 0.14, 0.135) },
  child: { w: (y) => table([0.95, 1.1, 1.4], [1, 1.06, 0.97], y), f: (y) => table([0.95, 1.1, 1.3], [1.06, 1.14, 0.98], y), b: () => 0.98, extra: () => 1 },
};
/** A child's limbs are a little rounder for their length. */
const LIMB: Record<Figure['build'], number> = { man: 1, woman: 0.92, elder: 1, child: 1.1 };

/** Trunk between two heights, `grow` proud of the body, domed at the bottom. */
function trunk(s: Shape, x: number, y: number, z: number, grow: number, from = -1, dome = 0): number {
  const at = Math.max(from, y);
  const w = table(TY, TW, at) * s.w(at) + grow;
  const cx = table(TY, TX, at);
  const d = (x > cx ? table(TY, TF, at) * s.f(at) : table(TY, TB, at) * s.b(at)) + grow;
  let r = y < from && dome > 0 ? ellipsoid(z, x - cx, y - from, w, d, dome) : ellipse(z, x - cx, w, d);
  const more = s.extra(x, y, z);
  if (more < 1) r = smin(r, more - grow, 0.05);
  return capped(r, y - 1.545);
}

const THIGH_T = [0, 0.35, 0.7, 1];
const THIGH_R = [0.086, 0.08, 0.068, 0.054];
const CALF_T = [0, 0.1, 0.24, 0.45, 0.72, 0.9, 1];
const CALF_R = [0.053, 0.0515, 0.056, 0.049, 0.035, 0.0305, 0.031];
/** Bare leg at `u` metres below the hip: radius, and how far its middle sits behind the straight line. */
const legR = (u: number): number => (u < THIGH ? table(THIGH_T, THIGH_R, u / THIGH) : table(CALF_T, CALF_R, (u - THIGH) / SHIN));
const legX = (u: number): number => table([0, 0.15, 0.36, 0.44, 0.55, 0.7, 0.86], [0, 0.008, 0.004, 0.004, -0.012, -0.007, 0], u);

/** Upper arm and forearm by metres from the shoulder joint, as on the bike. */
const armR = (u: number): number =>
  u < UPPER_ARM ? table([-0.04, 0.01, 0.066, 0.142, 0.25, 0.29], [0.047, 0.0535, 0.049, 0.043, 0.037, 0.0355], u) : table([0, 0.2, 0.6, 1], [0.0358, 0.039, 0.033, 0.025], (u - UPPER_ARM) / FOREARM);

const RIGHT = restArm(1);
const ARM_DIR = RIGHT.dir;
/** Along the right arm from the shoulder joint, and off its middle. */
function onArm(x: number, y: number, z: number): { u: number; r: number } {
  const ox = x - RIGHT.s.x;
  const oy = y - RIGHT.s.y;
  const oz = z - RIGHT.s.z;
  const u = oy * ARM_DIR.y + oz * ARM_DIR.z;
  return { u, r: Math.sqrt(Math.max(0, ox * ox + oy * oy + oz * oz - u * u)) };
}

/** How far past `to` along the arm a point is, below 0 for everything that is not on the arm at all. */
function beyond(x: number, y: number, z: number, to: number): number {
  const { u, r } = onArm(x, y, z);
  return Math.min(u - to, 0.085 - r);
}

// ---------------------------------------------------------------- what follows which bone

/** Mirrors a hold worked out for the right side. */
const sided = (right: (x: number, y: number, z: number) => Hold): Holding => (x, y, z) => {
  if (z >= 0) return right(x, y, z);
  const [a, b, s] = right(x, y, -z);
  const left = (bone: number): number => (bone >= LEG[1] ? bone - 4 : bone >= ARM[1] && bone < LEG[0] ? bone - 4 : bone);
  return [left(a), left(b), s];
};
const spineHold = (y: number): Hold => [PELVIS, CHEST, ss(y, 0.99, 1.19)];

/** Arm skin and sleeves beyond the shoulder. */
function armHold(u: number): Hold {
  const [b0, b1, b2, b3] = [ARM[1], ARM[1] + 1, ARM[1] + 2, ARM[1] + 3];
  const wrist = UPPER_ARM + FOREARM;
  if (u > wrist + PALM * 0.6) return [b2, b3, THREE.MathUtils.clamp((u - wrist - PALM + 0.016) / 0.076, 0, 1)];
  if (u > UPPER_ARM + 0.1) return [b1, b2, ss(u, wrist - 0.035, wrist + 0.02)];
  return [b0, b1, ss(u, UPPER_ARM - 0.045, UPPER_ARM + 0.045)];
}

function topHold(f: Figure, grow: number): Holding {
  const s = SHAPES[f.build];
  const { pelvis, leg } = legFields(f);
  const hips = legHold(pelvis, leg);
  return sided((x, y, z) => {
    const { u, r } = onArm(x, y, z);
    const body = trunk(s, x, y, z, grow);
    const sleeve = u < -0.06 ? 1 : r - armR(u) - grow;
    let arm = ss(body - sleeve, -0.035, 0.045);
    arm = Math.max(arm * ss(u, -0.03, 0.09), ss(u, 0.08, 0.15) * ss(body, 0.006, 0.026) * (1 - ss(sleeve, 0.03, 0.06)));
    if (u > 0.16 && r < 0.1) return armHold(u);
    if (arm > 0) return [CHEST, ARM[1], arm];
    // The hem goes with the shorts under it.
    return y < HIP_Y + 0.05 ? hips(x, y, z) : spineHold(y);
  });
}

/** Distance fields of the hips and one leg meet here: how much a point follows the thigh. */
const KW = 0.1;
/** Rounding between the hips and the legs. */
const THROUGH = 0.045;
function legHold(pelvis: (x: number, y: number, z: number) => number, thigh: (x: number, y: number, z: number) => number): Holding {
  return sided((x, y, z) => {
    const u = HIP_Y - y;
    if (u > THIGH - 0.14) return [LEG[1], LEG[1] + 1, ss(u, THIGH - 0.06, THIGH + 0.05)];
    let w = ss(pelvis(x, y, z) - thigh(x, y, z), -KW, KW);
    w = Math.max(w, ss(u, 0.1, 0.2));
    w *= ss(u, -0.05, 0.03) * ss(z, 0.002, 0.02);
    return w > 0 ? [PELVIS, LEG[1], w] : spineHold(y);
  });
}

// ---------------------------------------------------------------- clothes

/** Grid of the cloth's surface. */
const CELL: Record<Detail, number> = { 0: 0.021, 1: 0.041, 2: 0.07 };

const mirrored = (s: Soup): Soup => {
  const pos = s.pos.slice();
  const nor = s.nor.slice();
  for (let t = 0; t < pos.length; t += 9) {
    for (const k of [0, 1, 2]) {
      const from = t + [0, 2, 1][k] * 3;
      const to = t + k * 3;
      pos[to] = s.pos[from];
      pos[to + 1] = s.pos[from + 1];
      pos[to + 2] = -s.pos[from + 2];
      nor[to] = s.nor[from];
      nor[to + 1] = s.nor[from + 1];
      nor[to + 2] = -s.nor[from + 2];
    }
  }
  return { pos, nor };
};
/** The right half of a surface cut clean on the middle plane. */
function rightHalf(s: Soup): Soup {
  const half = clip(s, (_x, _y, z) => -z);
  for (let i = 0; i < half.pos.length; i += 3) {
    if (half.pos[i + 2] > 1e-5) continue;
    half.pos[i + 2] = 0;
    const l = Math.hypot(half.nor[i], half.nor[i + 1]) || 1;
    half.nor[i] /= l;
    half.nor[i + 1] /= l;
    half.nor[i + 2] = 0;
  }
  return half;
}
const both = (s: Soup): Soup => {
  const m = mirrored(s);
  return { pos: s.pos.concat(m.pos), nor: s.nor.concat(m.nor) };
};
function white(s: Soup): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(s.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(s.pos.length).fill(1), 3));
  return g;
}

interface TopCut {
  /** How loose, where it ends on the hips, how far down the arm. */
  grow: number;
  hem: number;
  sleeve: number;
}
const TOPS: Record<Figure['top'], TopCut> = {
  jersey: { grow: 0.006, hem: 0.925, sleeve: 0.17 },
  kit: { grow: 0.006, hem: 0.925, sleeve: 0.17 },
  tee: { grow: 0.0135, hem: 0.865, sleeve: 0.175 },
  shirt: { grow: 0.0125, hem: 0.855, sleeve: 0.515 },
};
const NECKLINE = 1.512;

function topSoup(f: Figure, detail: Detail): Soup {
  const s = SHAPES[f.build];
  const { grow, hem, sleeve } = TOPS[f.top];
  const thick = LIMB[f.build];
  const cell = CELL[detail];
  const k = Math.max(0.04, cell * 1.75);
  const loose = f.top === 'tee' || f.top === 'shirt' ? 0.013 : 0;
  // From the waist down it lies over whatever the legs wear.
  const under = legFields(f);
  const over = f.top === 'jersey' || f.top === 'kit' ? 0.0045 : 0.009;
  const field = (x: number, y: number, z: number): number => {
    const { u, r } = onArm(x, y, z);
    // A loose sleeve opens a little towards its end.
    const R = armR(u) * thick + grow + (f.top === 'tee' ? 0.008 * ss(u, 0.05, sleeve) : 0);
    const arm = u < 0 ? ellipsoid(r, 0, u, R, R, 0.055) : capped(r - R, u - sleeve - 0.06);
    // A loose shirt hangs straight from the chest down instead of following the waist.
    const drape = loose * ss(y, 0.94, 1.03) * (1 - ss(y, 1.09, 1.25));
    let b = trunk(s, x, y, z, grow * (1 - 0.6 * ss(y, 1.45, 1.5)) + drape);
    if (y < 1.08) b = smin(b, smin(under.pelvis(x, y, z), under.leg(x, y, Math.abs(z)), THROUGH) - over + 0.06 * ss(y, 1.0, 1.08), 0.03);
    return smin(b, arm, k);
  };
  const iso = isosurface(field, { min: [-0.21, hem - 2.5 * cell, -2.2 * cell], max: [0.24, 1.6, 0.6] }, cell);
  let half = rightHalf(soup(iso));
  half = clip(half, (_x, y) => hem - y);
  half = clip(half, (_x, y) => y - NECKLINE);
  return clip(half, (x, y, z) => beyond(x, y, z, sleeve));
}

function collar(grow: number, detail: Detail): THREE.BufferGeometry {
  return atDetail(detail, () => tube(v3(-0.013, NECKLINE - 0.03), v3(-0.006, NECKLINE + 0.014), 0.066 + grow * 0.9, 0.0565 + grow * 0.35, q(24, 8), false));
}

function topPieces(f: Figure, detail: Detail): Piece[] {
  const s = SHAPES[f.build];
  const cut = TOPS[f.top];
  const hold = topHold(f, cut.grow);
  const half = topSoup(f, detail);
  const round = collar(cut.grow, detail);
  if (f.top === 'kit') return [{ geom: kitTop(both(half), round), hold, dye: 'none', mat: 'kit' }];
  const out: Piece[] = [];
  const add = (part: Soup, dye: Dye): void => void (part.pos.length && out.push({ geom: white(both(part)), hold, dye, mat: 'matte' }));
  const cuff = f.top === 'shirt' ? cut.sleeve - 0.028 : cut.sleeve - 0.022;
  const [sleeveEnd, rest] = detail === 2 ? [{ pos: [], nor: [] }, half] : [clip(half, (x, y, z) => -beyond(x, y, z, cuff)), clip(half, (x, y, z) => beyond(x, y, z, cuff))];
  add(sleeveEnd, f.top === 'tee' ? 'top' : 'accent');
  if (f.stripe) {
    // Straight across the chest; the sleeves stay plain.
    const [lo, hi] = [1.225, 1.315];
    const plane = (x: number, y: number, z: number): number => beyond(x, y, z, 0.03);
    const sleeves = clip(rest, (x, y, z) => -plane(x, y, z));
    const body = clip(rest, plane);
    add(sleeves, 'top');
    add(clip(body, (_x, y) => y - lo), 'top');
    add(clip(body, (_x, y) => hi - y), 'top');
    add(clip(clip(body, (_x, y) => lo - y), (_x, y) => y - hi), 'accent');
  } else add(rest, 'top');
  out.push({ geom: paint(round, WHITE, { crease: 1.2 }), hold: () => [CHEST, CHEST, 0], dye: f.top === 'tee' ? 'top' : 'accent', mat: 'matte' });
  if (detail === 0 && f.top !== 'tee') {
    // Zip or buttons down the front, and the rear pockets of a jersey.
    const line = Array.from({ length: 13 }, (_, i) => {
      const y = cut.hem + 0.03 + ((NECKLINE - cut.hem - 0.045) * i) / 12;
      return v3(table(TY, TX, y) + table(TY, TF, y) * s.f(y) + cut.grow + (f.build === 'elder' ? 0.016 * (1 - Math.min(1, Math.abs(y - 1.07) / 0.12)) : 0) + 0.0006, y);
    });
    if (f.build !== 'woman') out.push({ geom: paint(sweep(line, () => [0.0045, 0.0016], { sides: 4 }), 0x9a9da2, { crease: 0.6 }), hold, dye: 'none', mat: 'matte' });
  }
  return out;
}

interface LegCut {
  grow: number;
  /** Metres below the hip. */
  hem: number;
}
const LEGS: Record<Figure['legs'], LegCut> = { bib: { grow: 0.0032, hem: 0.36 }, kit: { grow: 0.0032, hem: 0.36 }, shorts: { grow: 0.0135, hem: 0.385 }, trousers: { grow: 0.012, hem: HIP_Y - 0.052 } };

function legFields(f: Figure): { pelvis: (x: number, y: number, z: number) => number; leg: (x: number, y: number, z: number) => number } {
  const s = SHAPES[f.build];
  const { grow, hem } = LEGS[f.legs];
  const thick = LIMB[f.build];
  const hips = f.build === 'woman' ? 1.05 : 1;
  const pelvis = (x: number, y: number, z: number): number => {
    const t = trunk(s, x, y, z, grow - 0.002, 0.9, 0.07);
    const seat = smin(ellipsoid(x + 0.04, y - 0.925, z - 0.058, 0.083, 0.088, 0.081 * hips), ellipsoid(x + 0.04, y - 0.925, z + 0.058, 0.083, 0.088, 0.081 * hips), 0.035) - grow;
    return smin(t, seat, 0.05);
  };
  const leg = (x: number, y: number, z: number): number => {
    const u = HIP_Y - y;
    const uc = Math.max(0, u);
    let R = legR(uc) * thick + grow;
    // Trousers fall straight from the knee.
    if (f.legs === 'trousers') R = Math.max(R, table([0, 0.2, 0.44, 0.6, 0.9], [0.088, 0.083, 0.07, 0.0655, 0.0635], uc) * thick);
    if (f.legs === 'shorts') R = Math.max(R, 0.083 * thick);
    const oval = 0.9 + 0.1 * ss(uc, 0.05, 0.25);
    const ox = x - legX(uc) * (f.legs === 'trousers' ? 0.5 : 1);
    // Wide legs hang a little further out, clear of each other.
    const oz = z - LEG_Z - (f.legs === 'bib' || f.legs === 'kit' ? 0 : 0.01 * ss(uc, 0.06, 0.2) * (1 - ss(uc, 0.4, 0.6)));
    if (u < -0.03) return ellipsoid(oz, ox, u + 0.03, R * oval, R, 0.06);
    return capped(ellipse(oz, ox, R * oval, R), u - hem - 0.05);
  };
  return { pelvis, leg };
}

function legPieces(f: Figure, detail: Detail): Piece[] {
  const { pelvis, leg } = legFields(f);
  const { hem } = LEGS[f.legs];
  const cell = CELL[detail];
  const field = (x: number, y: number, z: number): number => smin(smax(pelvis(x, y, z), y - 1.06, 0.01), leg(x, y, z), THROUGH);
  const iso = isosurface(field, { min: [-0.2, HIP_Y - hem - 2.5 * cell, -2.2 * cell], max: [0.17, 1.08 + cell, 0.25] }, cell);
  // The waist ends inside the shirt.
  const half = clip(clip(rightHalf(soup(iso)), (_x, y) => HIP_Y - hem - y), (_x, y) => y - 0.995);
  const hold = legHold(pelvis, leg);
  if (f.legs === 'kit') return [{ geom: kitLegs(both(half)), hold, dye: 'none', mat: 'kit' }];
  return [{ geom: white(both(half)), hold, dye: 'legs', mat: 'matte' }];
}

// ---------------------------------------------------------------- a drawn kit on the same cloth

const soupOf = (g: THREE.BufferGeometry): Soup => {
  const flat = g.index ? g.toNonIndexed() : g;
  if (!flat.getAttribute('normal')) flat.computeVertexNormals();
  return { pos: [...flat.getAttribute('position').array], nor: [...flat.getAttribute('normal').array] };
};
function sort(s: Soup, yes: (x: number, y: number, z: number) => boolean): [Soup, Soup] {
  const a: Soup = { pos: [], nor: [] };
  const b: Soup = { pos: [], nor: [] };
  for (let t = 0; t < s.pos.length; t += 9) {
    const c = [0, 1, 2].map((k) => (s.pos[t + k] + s.pos[t + 3 + k] + s.pos[t + 6 + k]) / 3);
    const to = yes(c[0], c[1], c[2]) ? a : b;
    for (let k = 0; k < 9; k++) to.pos.push(s.pos[t + k]), to.nor.push(s.nor[t + k]);
  }
  return [a, b];
}

/** The jersey on its panels (kitAtlas.ts): front, back and the two sleeves, as on the bike (riderCloth.ts). */
function kitTop(s: Soup, round: THREE.BufferGeometry): THREE.BufferGeometry {
  const { hem, sleeve } = TOPS.kit;
  const down = (y: number): number => (BODY.top * (NECKLINE - y)) / (NECKLINE - hem);
  const panel = (behind: boolean): Cloth => (x, y, z) => {
    const w = table(TY, TW, y);
    const cx = table(TY, TX, y);
    const h = behind ? table(TY, TB, y) : table(TY, TF, y);
    const v = down(y);
    const cm = (arc(-z, behind ? cx - x : x - cx, w, h) / quarter(w, h)) * seamAt(v);
    return [behind ? -cm : cm, v];
  };
  const g = new Garment();
  let rest = s;
  for (const side of [-1, 1]) {
    // The armhole: square to half way between the arm and the shoulder line.
    const n = v3(0, ARM_DIR.y * 0.5, side * (ARM_DIR.z * 0.5 + 0.8)).normalize();
    const off = (_x: number, y: number, z: number): number => (y - SHOULDER_AT.y) * n.y + (z - side * SHOULDER_AT.z) * n.z + 0.012;
    const arm = clip(rest, (x, y, z) => -off(x, y, z));
    rest = clip(rest, off);
    g.add(arm, side < 0 ? ATLAS.sleeveR : ATLAS.sleeveL, (x, y, z) => {
      const u = (y - SHOULDER_AT.y) * ARM_DIR.y + (Math.abs(z) - SHOULDER_AT.z) * ARM_DIR.z;
      const out = (y - SHOULDER_AT.y) * ARM_DIR.z - (Math.abs(z) - SHOULDER_AT.z) * ARM_DIR.y;
      return [Math.atan2(x - SHOULDER_AT.x, out) * 7.9, 4 + ((u + 0.03) / (sleeve + 0.03)) * 25.5];
    }, 25);
  }
  const mid = (x: number, y: number): boolean => x > table(TY, TX, y);
  const [belly, behind] = sort(rest, mid);
  g.add(belly, ATLAS.front, panel(false));
  g.add(behind, ATLAS.back, panel(true));
  const [cf, cb] = sort(soupOf(round), (x) => x > -0.01);
  const strip = (b: boolean): Cloth => (_x, y, z) => [(b ? 1 : -1) * z * 200, BODY.collar - ss(y, NECKLINE - 0.03, NECKLINE + 0.018) * BODY.collarH];
  g.add(cf, ATLAS.front, strip(false));
  g.add(cb, ATLAS.back, strip(true));
  return g.build();
}

function kitLegs(s: Soup): THREE.BufferGeometry {
  const g = new Garment();
  const [right, left] = sort(s, (_x, _y, z) => z > 0);
  const cloth = (side: number): Cloth => (x, y, z) => [Math.atan2(x, side * z - LEG_Z) * 8.6, Math.max(1.5, 43 - (LEGS.kit.hem - (HIP_Y - y)) * 96)];
  g.add(right, ATLAS.legL, cloth(1), 25);
  g.add(left, ATLAS.legR, cloth(-1), 25);
  return g.build();
}

// ---------------------------------------------------------------- skin

function skinPieces(f: Figure, detail: Detail): Piece[] {
  const out: Piece[] = [];
  const thick = LIMB[f.build];
  const tone = (g: THREE.BufferGeometry): THREE.BufferGeometry => paint(g, WHITE, { crease: 1.2 });
  const sides = q(18, 7);
  // Neck, from inside the collar to under the jaw.
  const big = HEAD_SIZE[f.build];
  out.push({
    geom: tone(sweep([v3(-0.014, 1.46), v3(-0.012, 1.5), v3(-0.006, 1.54), v3(0.0, 1.575), v3(0.004, 1.61)], (t) => [table([0, 0.4, 1], [0.058, 0.051, 0.047], t) * (f.build === 'woman' ? 0.9 : 1), table([0, 0.4, 1], [0.06, 0.054, 0.05], t) * (f.build === 'woman' ? 0.9 : 1)], { sides })),
    hold: (_x, y) => [CHEST, HEAD, ss(y, NECK_AT.y - 0.01, NECK_AT.y + 0.075)],
    dye: 'skin',
    mat: 'matte',
  });
  // Legs, from inside the hem.
  if (f.legs !== 'trousers') {
    const from = LEGS[f.legs].hem - (f.legs === 'shorts' ? 0.16 : 0.05);
    const to = THIGH + SHIN - 0.005;
    const n = q(22, detail === 2 ? 5 : 9);
    const us = Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
    for (const side of [-1, 1]) {
      out.push({
        geom: tone(sweep(us.map((u) => v3(legX(u), HIP_Y - u, side * LEG_Z)), (t) => {
          const u = from + (to - from) * t;
          // The kneecap stands out a little, the calf is deeper than wide.
          const knee = 1 + 0.03 * Math.exp(-(((u - THIGH + 0.005) / 0.035) ** 2));
          return [legR(u) * thick * 0.96, legR(u) * thick * knee];
        }, { sides })),
        hold: sided((_x, y) => [LEG[1], LEG[1] + 1, ss(HIP_Y - y, THIGH - 0.05, THIGH + 0.045)]),
        dye: 'skin',
        mat: 'matte',
      });
      const sock = f.shoes === 'race' ? 0.15 : 0.07;
      const ring = q(4, 2);
      out.push({
        geom: tone(sweep(Array.from({ length: ring + 1 }, (_, i) => to - sock + (sock * i) / ring).map((u) => v3(legX(u), HIP_Y - u, side * LEG_Z)), (t) => {
          const r = legR(to - sock + sock * t) * thick + 0.0022;
          return [r, r];
        }, { sides })),
        hold: sided(() => [LEG[1] + 1, LEG[1] + 1, 0]),
        dye: 'socks',
        mat: 'matte',
      });
    }
  }
  for (const side of [-1, 1]) for (const g of armSkin(f, detail, side)) out.push({ geom: tone(g), hold: sided((x, y, z) => armHold(onArm(x, y, z).u)), dye: 'skin', mat: 'matte' });
  // Thumbs go with the palm.
  for (const side of [-1, 1]) {
    if (detail === 2) break;
    const at = handAt(side);
    const path = curve([at(0.018, 0.014, 0.004), at(0.046, 0.034, 0.012), at(0.078, 0.042, 0.018), at(0.1, 0.04, 0.02)], q(6, 2));
    out.push({ geom: tone(sweep(path, (t) => [table([0, 0.5, 1], [0.013, 0.0108, 0.007], t), table([0, 0.5, 1], [0.013, 0.0105, 0.0075], t)], { sides: q(10, 5) })), hold: sided(() => [ARM[1] + 2, ARM[1] + 2, 0]), dye: 'skin', mat: 'matte' });
  }
  // Head.
  const head = buildHead(detail);
  const place = new THREE.Matrix4().makeScale(big, big, big).setPosition(HEAD_AT.x, HEAD_AT.y + (big - 1) * 0.1, 0);
  const on = (g: THREE.BufferGeometry, dye: Dye, mat: MatKind = 'matte'): void => {
    if (!g.getAttribute('position').count) return;
    out.push({ geom: g.applyMatrix4(place), hold: () => [HEAD, HEAD, 0], dye, mat });
  };
  on(head.skin, 'skin');
  on(head.ears, 'skin');
  for (const [g, dye] of faceParts(f, detail)) on(g, dye);
  if (f.on === 'helmet') {
    on(recolour(head.hair), 'hair');
    on(head.straps, 'none');
    for (const part of detail === 2 ? farHelmet() : buildHelmet('classico', detail)) on(part.geom, part.tint ? 'hat' : 'none', part.mat);
  } else for (const [g, dye] of hairParts(f, detail)) on(g, dye);
  if (f.glasses && detail < 2) {
    const model: Model = [...(detail === 0 ? buildFrame('cornice') : []), ...buildLens('cornice', detail, true)];
    for (const part of model) on(part.geom, part.tint === 'lens' ? 'lens' : part.tint === 'glasses' ? 'frame' : 'none', part.mat);
  }
  return out;
}

/** White, keeping its shading. */
function recolour(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const c = g.getAttribute('color');
  for (let i = 0; i < c.count; i++) c.setXYZ(i, 1, 1, 1);
  return g;
}

/** A point of the hand: metres past the wrist, towards the thumb, towards the palm's side. */
function handAt(side: number): (along: number, thumb: number, palm: number) => THREE.Vector3 {
  const { w, dir } = restArm(side > 0 ? 1 : 0);
  const inward = v3(0, -Math.sin(ARM_REST), -side * Math.cos(ARM_REST));
  return (a, t, p) => w.clone().addScaledVector(dir, a).add(v3(t, 0, 0)).addScaledVector(inward, p);
}

/** Bare arm from inside the sleeve to the fingertips. Close up the fingers are apart. */
function armSkin(f: Figure, detail: Detail, side: number): THREE.BufferGeometry[] {
  const { s, dir } = restArm(side > 0 ? 1 : 0);
  const thick = LIMB[f.build];
  const wrist = UPPER_ARM + FOREARM;
  const from = f.top === 'shirt' ? wrist - 0.07 : TOPS[f.top].sleeve - 0.05;
  const close = detail === 0;
  const to = close ? wrist + PALM + 0.008 : wrist + PALM + 0.082;
  const at = handAt(side);
  const us: number[] = [];
  const add = (a: number, b: number, n: number): void => {
    for (let i = us.length ? 1 : 0; i <= n; i++) us.push(a + ((b - a) * i) / n);
  };
  if (f.top !== 'shirt') {
    add(from, UPPER_ARM - 0.06, q(3, 1));
    add(UPPER_ARM - 0.06, UPPER_ARM + 0.06, q(6, detail === 2 ? 1 : 2));
  }
  add(us.length ? UPPER_ARM + 0.06 : from, wrist - 0.02, q(us.length ? 5 : 2, 1));
  add(wrist - 0.02, wrist + 0.03, q(4, 1));
  add(wrist + 0.03, to, q(5, 2));
  const handW = (a: number): number => table([-0.02, 0, 0.03, 0.06, 0.088, 0.13, 0.17], [0.0275, 0.0275, 0.036, 0.0415, 0.0415, 0.037, 0.02], a);
  const handH = (a: number): number => table([-0.02, 0, 0.03, 0.06, 0.088, 0.13, 0.17], [0.021, 0.0195, 0.0195, 0.0175, 0.0135, 0.0115, 0.008], a);
  const arm = sweep(us.map((u) => s.clone().addScaledVector(dir, u)), (t) => {
    const u = us[0] + (us[us.length - 1] - us[0]) * t;
    const a = u - wrist;
    const k = ss(a, -0.11, 0);
    const r = armR(u) * thick;
    return [r + (handW(Math.max(a, -0.02)) - r) * k, r + (handH(Math.max(a, -0.02)) - r) * k];
  }, { sides: q(18, 7), ref: v3(1, 0, 0), exp: 2.3 });
  if (!close) return [arm];
  const fingers: [number, number, number][] = [[0.0295, 0.07, 0.0089], [0.01, 0.08, 0.0094], [-0.0098, 0.075, 0.0091], [-0.0288, 0.058, 0.0079]];
  return [arm, ...fingers.map(([t, l, r]) => sweep(curve([at(PALM - 0.012, t * 0.98, 0), at(PALM + 0.004, t, 0.001), at(PALM + l * 0.55, t * 0.97, 0.004), at(PALM + l, t * 0.93, 0.0115)], 7), (k) => {
    const e = r * (1 - 0.18 * k) * Math.sqrt(Math.max(0.05, 1 - Math.max(0, (k - 0.88) / 0.12) ** 2));
    return [e, e * 1.03];
  }, { sides: 9, ref: v3(1, 0, 0) }))];
}

// ---------------------------------------------------------------- face, hair, hats

function faceParts(f: Figure, detail: Detail): [THREE.BufferGeometry, Dye][] {
  const out: [THREE.BufferGeometry, Dye][] = [];
  const on = (theta: number, y: number, lift: number): { p: THREE.Vector3; n: THREE.Vector3 } => {
    const n = headNormal(theta, y);
    return { p: headPoint(theta, y).addScaledVector(n, lift), n };
  };
  const lay = (g: THREE.BufferGeometry, theta: number, y: number, lift: number): THREE.BufferGeometry => {
    const { p, n } = on(theta, y, lift);
    // x out of the face, y up.
    const up = v3(0, 1, 0).addScaledVector(n, -n.y).normalize();
    return g.applyMatrix4(new THREE.Matrix4().makeBasis(n, up, new THREE.Vector3().crossVectors(n, up)).setPosition(p));
  };
  if (!f.glasses && detail < 2) {
    for (const side of [-1, 1]) {
      const a = side * 20.5 * DEG;
      const y = -0.0015;
      if (detail === 0) {
        out.push([paint(lay(new THREE.SphereGeometry(1, 14, 8).scale(0.0042, 0.0062, 0.0125), a, y, 0.0006), 0xf4f1ea, { crease: 1.2 }), 'none']);
        out.push([paint(lay(new THREE.SphereGeometry(1, 12, 6).scale(0.0022, 0.0054, 0.0054), a * 0.99, y, 0.0036), 0x3b2a1c, { crease: 1.2 }), 'none']);
        out.push([paint(lay(new THREE.SphereGeometry(1, 8, 5).scale(0.0014, 0.0026, 0.0026), a * 0.99, y, 0.0052), 0x0c0b0a, { crease: 1.2 }), 'none']);
        // Upper lid: a line of shade over the eye.
        const lid = onHead([[a - side * 9 * DEG, 0.0015], [a - side * 4 * DEG, 0.0062], [a + side * 3 * DEG, 0.0066], [a + side * 9.5 * DEG, 0.0008]], 7, 0.0032);
        out.push([paint(ribbon(lid.points, lid.normals, 0.0016, 0.0016), 0x3a2a22, { crease: 1.2 }), 'none']);
      } else out.push([paint(lay(new THREE.BoxGeometry(0.004, 0.0105, 0.018), a, y, 0.0012), 0x1f1712, { crease: 0.5 }), 'none']);
      const brow = onHead([[side * 10 * DEG, 0.0175], [side * 19 * DEG, 0.0225], [side * 30 * DEG, 0.0185]], detail === 0 ? 7 : 2, 0.0014);
      out.push([paint(ribbon(brow.points, brow.normals, 0.0016, f.build === 'woman' ? 0.0022 : 0.0034), new THREE.Color(0.72, 0.72, 0.72), { crease: 1.2 }), 'hair']);
    }
  }
  if (f.face && detail < 2) {
    const nx = detail === 0 ? 26 : 10;
    if (f.face === 'beard') {
      // From ear to ear, under the nose and round the mouth.
      const ny = detail === 0 ? 16 : 6;
      const pos: number[] = [];
      const idx: number[] = [];
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i <= nx; i++) {
          const a = (i / nx) * 2 - 1;
          const theta = a * 98 * DEG;
          const top = table([0, 0.18, 0.3, 0.45, 0.8, 1], [-0.0495, -0.0495, -0.055, -0.06, -0.03, -0.004], Math.abs(a));
          const y = top + (-0.1185 - top) * (j / ny);
          const edge = Math.min(j / ny / 0.12, (1 - Math.abs(a)) / 0.1, 1);
          const lips = ss(1 - Math.hypot(a / 0.17, (y + 0.0705) / 0.0125), -0.25, 0.15);
          const { p } = on(theta, y, -0.0012 + 0.0118 * ss(edge, 0, 1) * (1 - lips));
          pos.push(p.x, p.y - 0.006 * ss(-y, 0.1, 0.118), p.z);
          if (i < nx && j < ny) {
            const o = j * (nx + 1) + i;
            idx.push(o, o + 1, o + nx + 1, o + 1, o + nx + 2, o + nx + 1);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      out.push([paint(facing(g, v3(-0.02, -0.05)), WHITE, { crease: 1.2 }), 'hair']);
    } else {
      const line = onHead([[-17 * DEG, -0.0625], [-8 * DEG, -0.0555], [0, -0.054], [8 * DEG, -0.0555], [17 * DEG, -0.0625]], detail === 0 ? 14 : 4, 0.002);
      out.push([paint(ribbon(line.points, line.normals, 0.0042, 0.0052), WHITE, { crease: 1.2 }), 'hair']);
    }
  }
  return out;
}

/** Soft strip laid on the head: `out` thick, `wide` across. */
function ribbon(points: THREE.Vector3[], normals: THREE.Vector3[], out: number, wide: number): THREE.BufferGeometry {
  const T = new THREE.Vector3();
  const B = new THREE.Vector3();
  const shape = outline(6, 2);
  const n = points.length;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    T.subVectors(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
    B.crossVectors(T, normals[i]).normalize();
    const k = 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, Math.max(0, 0.12 + (0.76 * i) / (n - 1))));
    for (const [c, s] of shape) {
      const p = points[i].clone().addScaledVector(normals[i], c * out).addScaledVector(B, s * wide * k);
      pos.push(p.x, p.y, p.z);
    }
  }
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j < 6; j++) {
    const [a, b] = [i * 6 + j, i * 6 + ((j + 1) % 6)];
    idx.push(a, a + 6, b, b, a + 6, b + 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const c = points[Math.floor(n / 2)];
  return facing(g, c.clone().addScaledVector(normals[Math.floor(n / 2)], -0.02));
}

/** Turns a whole surface so that it faces away from a point. */
function facing(g: THREE.BufferGeometry, from: THREE.Vector3): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  const idx = g.getIndex()!;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let sum = 0;
  for (let t = 0; t < idx.count; t += 3) {
    a.fromBufferAttribute(p, idx.getX(t));
    b.fromBufferAttribute(p, idx.getX(t + 1)).sub(a);
    c.fromBufferAttribute(p, idx.getX(t + 2)).sub(a);
    sum += b.cross(c).dot(a.sub(from));
  }
  if (sum < 0) for (let t = 0; t < idx.count; t += 3) {
    const k = idx.getX(t + 1);
    idx.setX(t + 1, idx.getX(t + 2));
    idx.setX(t + 2, k);
  }
  return g;
}

const degOf = (theta: number): number => Math.abs(THREE.MathUtils.euclideanModulo(theta + Math.PI, 2 * Math.PI) - Math.PI) / DEG;

function hairParts(f: Figure, detail: Detail): [THREE.BufferGeometry, Dye][] {
  const out: [THREE.BufferGeometry, Dye][] = [];
  const covered = f.on === 'cap' || f.on === 'hat';
  if (f.on === 'long' || (covered && f.build === 'woman')) {
    // Parted hair over the ears to the nape, and a ponytail.
    const edge = (t: number): number => table([0, 24, 42, 58, 70, 84, 180], [0.071, 0.064, 0.044, 0.014, -0.03, -0.058, -0.078], degOf(t));
    const deep = (t: number, y: number): number => (0.004 + 0.0125 * ss(y - edge(t), 0, 0.03)) * (covered ? 1 - 0.75 * ss(y, 0.02, 0.05) : 1);
    out.push([headShell(detail, edge, deep), 'hair']);
    const tail = curve([v3(-0.1, 0.012), v3(-0.138, 0.018), v3(-0.165, -0.02), v3(-0.168, -0.085), v3(-0.152, -0.15)], q(12, 3));
    out.push([paint(sweep(tail, (t) => { const r = table([0, 0.12, 0.35, 0.75, 1], [0.014, 0.016, 0.03, 0.026, 0.006], t); return [r, r * 0.85]; }, { sides: q(12, 5) }), WHITE, { crease: 1.2 }), 'hair']);
  } else {
    const thick = (f.build === 'child' ? 0.018 : f.build === 'elder' ? 0.006 : 0.0125) + (detail === 2 ? 0.012 : 0);
    const deep = (t: number, y: number): number => {
      const h = y - shortHairline(t);
      const top = ss(y, 0.01, 0.07);
      return covered ? 0.001 + 0.0045 * ss(h, 0, 0.012) * (1 - ss(y, 0.03, 0.05)) : 0.001 + (0.0045 + (thick - 0.0045) * top + 0.004 * ss(Math.cos(t), 0.5, 1) * top) * ss(h, 0, 0.014);
    };
    out.push([headShell(detail, shortHairline, deep), 'hair']);
  }
  if (covered) {
    const hat = f.on === 'hat';
    const rim = (t: number): number => table([0, 60, 110, 180], hat ? [0.05, 0.044, 0.034, 0.022] : [0.05, 0.042, 0.026, 0.006], degOf(t));
    const grow = f.build === 'woman' ? 0.0165 : 0.0115;
    out.push([headShell(detail, rim, (_t, y) => grow + (hat ? 0.006 * ss(y, 0.06, 0.1) : 0.002)), 'hat']);
    // The peak, or a brim all round.
    const n = q(28, hat ? 12 : 6);
    const span = hat ? 180 : 62;
    const pos: number[] = [];
    const idx: number[] = [];
    const cols = n + 1;
    for (const under of [0, 1]) {
      for (let i = 0; i <= n; i++) {
        const t = ((i / n) * 2 - 1) * span * DEG;
        const k = Math.abs(t) / (span * DEG);
        const inner = headPoint(t, rim(t) + 0.004).addScaledVector(headNormal(t, rim(t) + 0.004), grow - 0.002);
        const long = hat ? 0.062 : 0.068 * Math.sqrt(Math.max(0, 1 - k ** 2.6));
        const dir = hat ? v3(Math.cos(t), 0, Math.sin(t)) : v3(1, 0, 0.12 * Math.sin(t)).normalize();
        for (const s of [0, 0.5, 1]) {
          const p = inner.clone().addScaledVector(dir, long * s);
          p.y += (hat ? -0.014 * s * s : -0.006 * s - 0.026 * s * s - 0.014 * Math.sin(t) ** 2 * s) - under * 0.0028;
          pos.push(p.x, p.y, p.z);
        }
      }
    }
    for (const under of [0, 1]) for (let i = 0; i < n; i++) for (const s of [0, 1]) {
      const o = under * cols * 3 + i * 3 + s;
      if (under) idx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3);
      else idx.push(o, o + 3, o + 1, o + 1, o + 3, o + 4);
    }
    for (let i = 0; i < n; i++) {
      const [a, b] = [i * 3 + 2, (i + 1) * 3 + 2];
      const d = cols * 3;
      idx.push(a, b, a + d, b, b + d, a + d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    out.push([paint(g, new THREE.Color(0.93, 0.93, 0.93), { crease: 0.7 }), 'hat']);
  }
  return out;
}

// ---------------------------------------------------------------- shoes, things held

function shoePieces(f: Figure, detail: Detail): Piece[] {
  const out: Piece[] = [];
  for (const side of [-1, 1] as const) {
    const model = f.shoes === 'race' ? buildShoe(detail, side, false) : buildTrainer(detail, side);
    for (const part of model) {
      out.push({
        geom: part.geom.translate(0.11, ANKLE_Y - 0.085, side * LEG_Z),
        hold: sided((x) => [LEG[1] + 2, LEG[1] + 3, ss(x, BALL - 0.03, BALL + 0.03)]),
        dye: part.tint === 'shoes' ? 'shoes' : part.tint === 'socks' ? 'socks' : 'none',
        mat: detail === 0 && f.shoes === 'race' && part.tint !== 'socks' ? 'gloss' : 'matte',
      });
    }
  }
  return out;
}

function heldPieces(f: Figure, detail: Detail): Piece[] {
  const out: Piece[] = [];
  const hand: Holding = () => [ARM[1] + 2, ARM[1] + 2, 0];
  if (f.holds === 'flag') {
    const m = gripMatrix(1);
    const stick = tube(v3(0, -0.14, 0), v3(0, 0.56, 0), 0.0065, 0.005, q(8, 4)).applyMatrix4(m);
    out.push({ geom: paint(stick, 0xb08a5a, { crease: 1.2 }), hold: hand, dye: 'none', mat: 'matte' });
    const nx = q(12, 5);
    const ny = detail === 0 ? 3 : 1;
    for (const face of [1, -1]) {
      for (const half of [0, 1]) {
        const pos: number[] = [];
        const idx: number[] = [];
        for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
          const u = i / nx;
          const v = (half + j / ny) / 2;
          // Folds that grow away from the stick.
          pos.push(0.006 + 0.44 * u, 0.55 - 0.3 * v - 0.03 * u * u, 0.022 * Math.sin(u * 7.5 + v * 1.2) * u + face * 0.0008);
          if (i < nx && j < ny) {
            const o = j * (nx + 1) + i;
            if (face > 0) idx.push(o, o + nx + 1, o + 1, o + 1, o + nx + 1, o + nx + 2);
            else idx.push(o, o + 1, o + nx + 1, o + 1, o + nx + 2, o + nx + 1);
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        out.push({ geom: paint(g.applyMatrix4(m), WHITE, { crease: 1.2 }), hold: hand, dye: half ? 'accent' : 'extra', mat: 'matte' });
      }
    }
  }
  if (f.holds === 'phone') {
    // Held in front of the face by both hands, it goes with the head.
    const at = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.translate(HEAD_AT.x + 0.315, HEAD_AT.y - 0.06, 0);
    const go: Holding = () => [HEAD, HEAD, 0];
    out.push({ geom: at(paint(new THREE.BoxGeometry(0.009, 0.074, 0.15), 0x1a1b1f, { crease: 0.4 })), hold: go, dye: 'none', mat: 'matte' });
    out.push({ geom: at(paint(new THREE.BoxGeometry(0.002, 0.066, 0.14).translate(-0.0052, 0, 0), 0x7fb2d9, { crease: 0.4 })), hold: go, dye: 'none', mat: 'matte' });
  }
  if (f.apron) {
    const nx = q(10, 4);
    const ny = q(12, 4);
    const s = SHAPES[f.build];
    const pos: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const y = 1.36 - 0.78 * (j / ny);
      const half = y > 1.14 ? 0.105 : 0.105 + 0.05 * ss(1.14 - y, 0, 0.08);
      const a = ((i / nx) * 2 - 1) * (half / 0.165) * 1.25;
      const yy = Math.max(y, 0.95);
      const w = table(TY, TW, yy) * s.w(yy) + 0.026;
      const d = table(TY, TF, yy) * s.f(yy) + 0.026;
      pos.push(table(TY, TX, yy) + Math.cos(a) * d, y, Math.sin(a) * w);
      if (i < nx && j < ny) {
        const o = j * (nx + 1) + i;
        idx.push(o, o + 1, o + nx + 1, o + 1, o + nx + 2, o + nx + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    out.push({ geom: paint(facing(g, v3(-0.2, 1)), WHITE, { crease: 1.2 }), hold: (_x, y) => spineHold(y), dye: 'extra', mat: 'matte' });
  }
  return out;
}

// ---------------------------------------------------------------- the whole person

/** A person from far away, some 300 triangles: limbs of four sides in the same places, so everybody still moves the same. */
function distantPieces(f: Figure): Piece[] {
  const s = SHAPES[f.build];
  const thick = LIMB[f.build];
  const out: Piece[] = [];
  const add = (geom: THREE.BufferGeometry, dye: Dye, hold: Holding): void => void out.push({ geom: paint(geom, WHITE, { crease: 1 }), hold, dye, mat: 'matte' });
  const hem = TOPS[f.top].hem;
  const ys = [hem, 1.0, 1.1, 1.3, 1.43, 1.5];
  const ring = [0.4, 1.57, 2.74, 3.54, 4.71, 5.88];
  add(loft(ys.map((y) => ring.map((a) => {
    const d = (Math.cos(a) > 0 ? table(TY, TF, y) * s.f(y) : table(TY, TB, y) * s.b(y)) + 0.014;
    return v3(table(TY, TX, y) + Math.cos(a) * d * 1.08, y, Math.sin(a) * (table(TY, TW, y) * s.w(y) + 0.014));
  })), false, true), 'top', (_x, y) => spineHold(y));
  const wide = f.legs === 'trousers' ? 1.12 : 1;
  const bare = f.legs !== 'trousers';
  const limbs = { sides: 4 };
  for (const side of [-1, 1]) {
    const at = (u: number): THREE.Vector3 => v3(legX(u), HIP_Y - u, side * LEG_Z);
    const knee = sided((_x, y) => (HIP_Y - y > 0.2 ? [LEG[1], LEG[1] + 1, ss(HIP_Y - y, THIGH - 0.02, THIGH + 0.02)] : [PELVIS, LEG[1], ss(HIP_Y - y, -0.05, 0.12)]));
    const top = LEGS[f.legs].hem;
    add(sweep([at(-0.04), at(0.12), at(bare ? top : THIGH), ...(bare ? [] : [at(top)])], (t) => { const r = (bare ? 0.09 - 0.014 * t : 0.09 - 0.026 * t) * thick * wide; return [r, r]; }, { sides: 5 }), 'legs', knee);
    if (bare) add(sweep([at(top - 0.03), at(THIGH), at(0.58), at(THIGH + SHIN)], (t) => { const r = table([0, 0.4, 0.66, 1], [0.064, 0.054, 0.054, 0.033], t) * thick; return [r, r]; }, limbs), 'skin', knee);
    add(new THREE.BoxGeometry(0.265, 0.085, 0.088).translate(0.065, 0.045, side * LEG_Z), 'shoes', sided(() => [LEG[1] + 2, LEG[1] + 2, 0]));
    const { s: from, dir } = restArm(side > 0 ? 1 : 0);
    const on = (u: number): THREE.Vector3 => from.clone().addScaledVector(dir, u);
    const sleeve = Math.min(TOPS[f.top].sleeve, 0.5);
    const hold = sided((x, y, z) => armHold(onArm(x, y, z).u));
    const long = sleeve > 0.3;
    add(sweep(long ? [on(-0.03), on(UPPER_ARM), on(sleeve)] : [on(-0.03), on(sleeve)], (t) => { const r = (0.062 - 0.016 * t) * thick; return [r, r]; }, limbs), 'top', hold);
    add(sweep(long ? [on(sleeve - 0.02), on(UPPER_ARM + FOREARM + 0.14)] : [on(sleeve - 0.02), on(UPPER_ARM), on(UPPER_ARM + FOREARM + 0.14)], () => [0.036 * thick, 0.032 * thick], limbs), 'skin', hold);
  }
  const big = HEAD_SIZE[f.build];
  const head = (g: THREE.BufferGeometry, dye: Dye): void => add(g.scale(big, big, big).translate(HEAD_AT.x, HEAD_AT.y + (big - 1) * 0.1, 0), dye, () => [HEAD, HEAD, 0]);
  head(new THREE.SphereGeometry(1, 7, 5).scale(0.094, 0.122, 0.078).translate(0.004, 0, 0), 'skin');
  add(sweep([v3(-0.012, 1.47), v3(0, 1.6)], () => [0.05, 0.05], { sides: 4 }), 'skin', () => [CHEST, HEAD, 0.5]);
  const covered = f.on !== 'hair' && f.on !== 'long';
  if (f.on !== 'helmet') head(new THREE.SphereGeometry(1, 7, 4, 0, 7, 0, 1.75).scale(0.1, 0.108, 0.086).translate(-0.014, 0.014, 0), covered ? 'hat' : 'hair');
  else head(new THREE.SphereGeometry(1, 7, 4, 0, 7, 0, 1.6).scale(0.14, 0.115, 0.1).translate(-0.01, 0.035, 0), 'hat');
  if (f.on === 'hat') head(new THREE.CylinderGeometry(0.16, 0.16, 0.008, 7).translate(0, 0.04, 0), 'hat');
  if (f.on === 'long') head(new THREE.BoxGeometry(0.05, 0.17, 0.055).translate(-0.13, -0.06, 0), 'hair');
  return [...out, ...heldPieces({ ...f, apron: false }, 2)];
}

export interface PersonGroup {
  /** `kit`: the cloth of a drawn kit, with texture coordinates. */
  mat: MatKind | 'kit';
  geom: THREE.BufferGeometry;
}

/** The model's levels: close up, near, and two far ones. */
export type PersonDetail = Detail | 3;

/** One figure at a level of detail, a mesh per surface. From the middle level on there is one surface (and a kit's cloth), so a crowd is one draw call a figure. */
export function buildFigure(f: Figure, level: PersonDetail): PersonGroup[] {
  const detail = Math.min(2, level) as Detail;
  return atDetail(detail, () => {
    const pieces = level === 3 ? distantPieces(f) : [...topPieces(f, detail), ...legPieces(f, detail), ...skinPieces(f, detail), ...shoePieces(f, detail), ...heldPieces(f, detail)];
    const groups = new Map<PersonGroup['mat'], THREE.BufferGeometry[]>();
    for (const { geom, hold, dye, mat } of pieces) {
      const pos = geom.getAttribute('position');
      const rig = new Float32Array(pos.count * 4);
      const slot = DYES.indexOf(dye);
      const seen = new Map<string, Hold>();
      for (let i = 0; i < pos.count; i++) {
        const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
        const key = `${x},${y},${z}`;
        let h = seen.get(key);
        if (!h) seen.set(key, (h = hold(x, y, z)));
        rig.set(h, i * 4);
        rig[i * 4 + 3] = slot;
      }
      geom.setAttribute('rig', new THREE.BufferAttribute(rig, 4));
      const kind = mat === 'kit' ? 'kit' : detail > 0 || mat === 'cloth' ? 'matte' : mat;
      const list = groups.get(kind);
      if (list) list.push(geom);
      else groups.set(kind, [geom]);
    }
    return [...groups].map(([mat, geoms]) => ({ mat, geom: merge(geoms) }));
  });
}
