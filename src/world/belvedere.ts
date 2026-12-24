import * as THREE from 'three';
import { ROUTE_DS } from '../routes/route';
import { prepare, type Prepared } from './batch';
import { colored, merge, paint, placement } from './geometry';
import type { MatKind, Model } from './materials';
import ROCK from './belvedereRock.json';
import { roadPoint } from './road';
import type { RoadOpening } from './roadMarks';
import type { Site } from './site';
import { ROAD_HALF_WIDTH } from './terrainField';

/**
 * The Hotel Belvédère in its hairpin on the Furkapass, only on that climb. Outline from
 * OpenStreetMap (way 61557805); roof, eaves, dormers and ground from swisstopo's 0.5 m surface
 * and terrain models; facades from photographs. Around it: the pavement and the asphalt between
 * the two legs of the road, the yellow bus stop, the stone wall on the outside of the bend, and the
 * rock above the car park and the uphill road as the survey has it (belvedereRock.json, made by
 * scripts/real-track/belvedere-rock.mjs).
 *
 * Model frame: x runs from the round restaurant (-) to the back (+), z toward the valley side,
 * y in metres above BASE. The rider comes up on the +z side, turns round the -x end and leaves
 * on the -z side, under the rock.
 */
const AT = { lat: 46.57667, lon: 8.38838 };
/** Direction of the model's x axis on the map (x east, z south). */
const AX = 0.6, AZ = 0.8;
const BASE = 2260;

// The stone block (walls), metres in the model frame.
const U0 = -16.55, U1 = 22.5, MID = 1, HALF = 5.35;
const Z0 = MID - HALF, Z1 = MID + HALF;
const EAVES = 21.1, BREAK = 23.75, RIDGE = 27.2;
/** Window rows: bottom of the glass, height. Top floor first. */
const ROWS = [[18.78, 1.5], [15.65, 1.45], [12.85, 1.4], [9.7, 1.4]] as const;
/** Window axes along the long sides, back to front. */
const AXES = [19.67, 16.17, 13.1, 9.46, 5.98, 2.25, -1.2, -3.24, -6.07, -8.9, -12.03, -15.22];
const DOOR_AXIS = 2.25;
/** Dormers of the upper roof, as the surface model has them. */
const DORMERS_ROCK = [16, 13.25, 9.75, 6, 2.75, -0.5, -2.75, -5.25, -7.5, -11];
const DORMERS_VALLEY = [16.25, 7, -4, -10.75];
/** The wall behind the hotel, between the two levels of road: its line and its end. */
const REAR_WALL = -3.4, REAR = 31;
const BALCONIES = [16.25, 3, -10.75];
// The round restaurant.
const RC = -21.0, RR = 5.5;

const STONES = [0xb8a98c, 0xa89a80, 0xc7b99d, 0x8f8268, 0xb99f78, 0x9f9785, 0xcdc1a8, 0x7d735f, 0xa58d6c].map((c) => new THREE.Color(c));
const WALL_STONES = [0x9a958a, 0xa8a296, 0x8b867c, 0xb2ab9d, 0x7f7a71].map((c) => new THREE.Color(c));
const METAL = 0xc3c9ce, METAL_DARK = 0x9fa7ae;
const RED = 0x7e3423, RED_BRIGHT = 0xc8412a;
const GREEN = 0x1a4029;
const PANEL = 0xdedbd2;
const CONCRETE = 0x9b978e;
const GLASS = 0x20272c;
const ASPHALT = 0x676563;
const PAVEMENT = 0x85827c;
const KERB = 0xb1ada4;
const YELLOW = 0xd9b52a;

type Geo = THREE.BufferGeometry;
type P3 = [number, number, number];

const rand = (() => {
  let s = 7;
  return (reset?: number) => {
    if (reset !== undefined) s = reset;
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
})();

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Geo =>
  new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

/** Loose coloured quads, each wound to face `out`; the same corner for `c` and `d` makes a triangle. */
class Quads {
  private pos: number[] = [];
  private col: number[] = [];
  add(a: P3, b: P3, c: P3, d: P3, out: P3, color: THREE.Color, k = 1): void {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const front = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0;
    const corners = c === d ? (front ? [a, b, c] : [a, c, b]) : front ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    for (const p of corners) {
      this.pos.push(...p);
      this.col.push(color.r * k, color.g * k, color.b * k);
    }
  }
  geom(): Geo {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }
}

/** Rubble masonry on an upright strip from a to b (plan), heights per end: uneven courses of uneven stones. */
function rubble(q: Quads, a: [number, number], b: [number, number], y0: [number, number], y1: [number, number], out: P3, tones = STONES, course = 0.34, long = 0.72): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const at = (t: number, f: number): P3 => {
    const lo = y0[0] + (y0[1] - y0[0]) * t, hi = y1[0] + (y1[1] - y1[0]) * t;
    return [a[0] + (b[0] - a[0]) * t, lo + (hi - lo) * f, a[1] + (b[1] - a[1]) * t];
  };
  const rows = Math.max(1, Math.round(Math.max(y1[0] - y0[0], y1[1] - y0[1]) / course));
  for (let r = 0; r < rows; r++) {
    let t = 0;
    while (t < 1) {
      let e = t + (long * (0.55 + rand() * 0.9)) / len;
      if (1 - e < (0.4 * long) / len) e = 1;
      q.add(at(t, r / rows), at(e, r / rows), at(e, (r + 1) / rows), at(t, (r + 1) / rows), out, tones[Math.floor(rand() * tones.length)], 0.88 + rand() * 0.2);
      t = e;
    }
  }
}

/** One facade: turns (along it, up, out of it) into the model frame. */
type Face = 'front' | 'back' | 'rock' | 'valley';
function on(face: Face, a0: number, a1: number, y0: number, y1: number, d0: number, d1: number): Geo {
  if (face === 'front') return box(U0 - d1, U0 - d0, y0, y1, a0, a1);
  if (face === 'back') return box(U1 + d0, U1 + d1, y0, y1, a0, a1);
  if (face === 'rock') return box(a0, a1, y0, y1, Z0 - d1, Z0 - d0);
  return box(a0, a1, y0, y1, Z1 + d0, Z1 + d1);
}

/** Letters as strokes on a 1 wide, 1.4 tall field, with slab serifs like the hotel's own. */
const GLYPHS: Record<string, number[][]> = {
  H: [[0.1, 0, 0.1, 1.4], [0.9, 0, 0.9, 1.4], [0.1, 0.7, 0.9, 0.7], [-0.08, 0, 0.28, 0], [0.72, 0, 1.08, 0], [-0.08, 1.4, 0.28, 1.4], [0.72, 1.4, 1.08, 1.4]],
  O: [[0.3, 0, 0.7, 0], [0.7, 0, 0.95, 0.35], [0.95, 0.35, 0.95, 1.05], [0.95, 1.05, 0.7, 1.4], [0.7, 1.4, 0.3, 1.4], [0.3, 1.4, 0.05, 1.05], [0.05, 1.05, 0.05, 0.35], [0.05, 0.35, 0.3, 0]],
  T: [[0.5, 0, 0.5, 1.4], [0.02, 1.4, 0.98, 1.4], [0.3, 0, 0.7, 0], [0.02, 1.4, 0.02, 1.12], [0.98, 1.4, 0.98, 1.12]],
  E: [[0.15, 0, 0.15, 1.4], [0, 0, 0.9, 0], [0, 1.4, 0.9, 1.4], [0.15, 0.7, 0.65, 0.7], [0.9, 0, 0.9, 0.28], [0.9, 1.4, 0.9, 1.12]],
  L: [[0.2, 0, 0.2, 1.4], [0.02, 0, 0.92, 0], [0.02, 1.4, 0.4, 1.4], [0.92, 0, 0.92, 0.3]],
  B: [[0.15, 0, 0.15, 1.4], [0, 0, 0.7, 0], [0, 1.4, 0.65, 1.4], [0.15, 0.72, 0.68, 0.72], [0.7, 0, 0.92, 0.36], [0.92, 0.36, 0.68, 0.72], [0.68, 0.72, 0.85, 1.05], [0.85, 1.05, 0.65, 1.4]],
  V: [[0.05, 1.4, 0.5, 0], [0.5, 0, 0.95, 1.4], [-0.08, 1.4, 0.25, 1.4], [0.75, 1.4, 1.08, 1.4]],
  D: [[0.15, 0, 0.15, 1.4], [0, 0, 0.6, 0], [0, 1.4, 0.6, 1.4], [0.6, 0, 0.92, 0.4], [0.92, 0.4, 0.92, 1], [0.92, 1, 0.6, 1.4]],
  R: [[0.15, 0, 0.15, 1.4], [0, 1.4, 0.65, 1.4], [0.65, 1.4, 0.88, 1.05], [0.88, 1.05, 0.65, 0.7], [0.65, 0.7, 0.15, 0.7], [0.5, 0.7, 0.92, 0], [0, 0, 0.32, 0]],
  U: [[0.1, 1.4, 0.1, 0.3], [0.1, 0.3, 0.35, 0], [0.35, 0, 0.65, 0], [0.65, 0, 0.9, 0.3], [0.9, 0.3, 0.9, 1.4]],
  S: [[0.9, 1.15, 0.65, 1.4], [0.65, 1.4, 0.3, 1.4], [0.3, 1.4, 0.1, 1.05], [0.1, 1.05, 0.9, 0.4], [0.9, 0.4, 0.65, 0], [0.65, 0, 0.3, 0], [0.3, 0, 0.1, 0.25]],
};
/** A word `width` long and `h` tall, standing in the plane z = 0, read from +z, centred on x = 0. */
function word(text: string, width: number, h: number, stroke: number, depth: number): Geo {
  const out: Geo[] = [];
  const pitch = width / text.length, w = pitch * 0.7;
  [...text].forEach((ch, i) => {
    const x = -width / 2 + (i + 0.5) * pitch - w / 2;
    for (const [x0, y0, x1, y1] of GLYPHS[ch] ?? []) {
      const ax = x + x0 * w, ay = (y0 / 1.4) * h, bx = x + x1 * w, by = (y1 / 1.4) * h;
      const len = Math.hypot(bx - ax, by - ay) + stroke;
      out.push(new THREE.BoxGeometry(len, stroke, depth).rotateZ(Math.atan2(by - ay, bx - ax)).translate((ax + bx) / 2, (ay + by) / 2, 0));
    }
  });
  return merge(out.map((g) => colored(g, 0xffffff)));
}

type Put = (g: Geo, color: number, mat?: MatKind, jitter?: number) => void;

/** The stone walls, their windows and shutters, the cornice and the lettering. */
function stoneBlock(put: Put, raw: (g: Geo, mat?: MatKind) => void): void {
  const walls = new Quads();
  rand(7);
  const low = 5, top = 20.95;
  rubble(walls, [U0, Z0], [U0, Z1], [14.6, 14.6], [top, top], [-1, 0, 0]);
  rubble(walls, [U0, Z0], [U1, Z0], [low + 4, low + 6], [top, top], [0, 0, -1]);
  rubble(walls, [U0, Z1], [U1, Z1], [low, low], [top, top], [0, 0, 1]);
  rubble(walls, [U1, Z0], [U1, Z1], [low, low], [top, top], [1, 0, 0]);
  raw(walls.geom(), 'rough');

  // Glass and glazing bars are flat quads: a hundred windows.
  const panes = new Quads();
  const dark = new THREE.Color(GLASS), white = new THREE.Color(0xe9e8e2);
  const flat = (face: Face, a0: number, a1: number, y0: number, y1: number, d: number, c: THREE.Color) => {
    if (face === 'front') panes.add([U0 - d, y0, a0], [U0 - d, y0, a1], [U0 - d, y1, a1], [U0 - d, y1, a0], [-1, 0, 0], c);
    else if (face === 'back') panes.add([U1 + d, y0, a0], [U1 + d, y0, a1], [U1 + d, y1, a1], [U1 + d, y1, a0], [1, 0, 0], c);
    else if (face === 'rock') panes.add([a0, y0, Z0 - d], [a1, y0, Z0 - d], [a1, y1, Z0 - d], [a0, y1, Z0 - d], [0, 0, -1], c);
    else panes.add([a0, y0, Z1 + d], [a1, y0, Z1 + d], [a1, y1, Z1 + d], [a0, y1, Z1 + d], [0, 0, 1], c);
  };
  const reds: Geo[] = [], greens: Geo[] = [];
  const window = (face: Face, a: number, y: number, h: number, shut = false) => {
    const w = 0.98;
    reds.push(on(face, a - w / 2 - 0.1, a + w / 2 + 0.1, y - 0.12, y + h + 0.1, 0, 0.05));
    reds.push(on(face, a - w / 2 - 0.24, a + w / 2 + 0.24, y + h + 0.06, y + h + 0.24, 0, 0.1));
    reds.push(on(face, a - w / 2 - 0.16, a + w / 2 + 0.16, y - 0.16, y - 0.04, 0, 0.12));
    if (shut) {
      greens.push(on(face, a - w / 2, a - 0.02, y, y + h, 0.05, 0.1), on(face, a + 0.02, a + w / 2, y, y + h, 0.05, 0.1));
      return;
    }
    flat(face, a - w / 2, a + w / 2, y, y + h, 0.06, white);
    const cw = w / 2, ch = h / 3;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
      flat(face, a - w / 2 + i * cw + 0.05, a - w / 2 + (i + 1) * cw - 0.05, y + j * ch + 0.045, y + (j + 1) * ch - 0.045, 0.075, dark);
    }
    greens.push(on(face, a - w / 2 - 0.62, a - w / 2 - 0.1, y - 0.03, y + h + 0.03, 0.02, 0.09), on(face, a + w / 2 + 0.1, a + w / 2 + 0.62, y - 0.03, y + h + 0.03, 0.02, 0.09));
  };
  for (const k of [-1, 0, 1]) {
    window('front', MID + k * 3.05, ROWS[0][0], ROWS[0][1], k === 0);
    window('front', MID + k * 3.05, ROWS[1][0], ROWS[1][1]);
    for (const [y, h] of ROWS) window('back', MID + k * 3.05, y, h);
  }
  AXES.forEach((a, i) => {
    ROWS.forEach(([y, h], r) => {
      window('valley', a, y, h);
      // Uphill the ground hides the lowest floor, and at the back the one above it as well.
      if (r < 2 || (r === 2 && i > 1 && a !== DOOR_AXIS)) window('rock', a, y, h);
    });
  });
  put(merge(reds.map((g) => colored(g, RED, 0.04))), RED);
  put(merge(greens.map((g) => colored(g, GREEN, 0.04))), GREEN);
  raw(panes.geom(), 'matte');

  // Cornice under the eaves, and the downpipes on the uphill side.
  put(box(U0 - 0.62, U1 + 0.62, 20.86, 21.06, Z0 - 0.62, Z1 + 0.62), RED);
  put(box(U0 - 0.25, U1 + 0.25, 20.55, 20.86, Z0 - 0.25, Z1 + 0.25), 0x5d2b1f);
  put(merge([[-16.2, 10.5], [-7.4, 11], [11.3, 12.6]].map(([a, y]) => colored(on('rock', a - 0.07, a + 0.07, y, 20.6, 0.04, 0.2), 0x54504a))), 0x54504a);
  put(on('valley', -16.2, -16.05, 8.5, 20.6, 0.04, 0.2), 0x8d8a84);

  // HOTEL between the two floors on the front; the full name on the back.
  put(word('HOTEL', 6.1, 0.98, 0.19, 0.1).rotateY(-Math.PI / 2).translate(U0 - 0.09, 17.45, MID), RED_BRIGHT);
  put(word('HOTEL BELVEDERE', 9.8, 0.85, 0.13, 0.08).rotateY(Math.PI / 2).translate(U1 + 0.07, 17.5, MID), 0x4a2a22);

  // The entrance on the uphill side under its striped barrel awning.
  put(on('rock', DOOR_AXIS - 0.75, DOOR_AXIS + 0.75, 11.6, 14.0, 0.02, 0.1), 0x4a3322);
  const awning = new Quads();
  const red = new THREE.Color(0xb4452f), cream = new THREE.Color(0xe6d9c0);
  for (let s = 0; s < 8; s++) for (let r = 0; r < 4; r++) {
    const x0 = DOOR_AXIS - 1.2 + s * 0.3, x1 = x0 + 0.3;
    const p = (t: number): [number, number] => [13.75 + Math.cos(t) * 0.95, Z0 - Math.sin(t) * 1.5];
    const [ya, za] = p((r / 4) * (Math.PI / 2)), [yb, zb] = p(((r + 1) / 4) * (Math.PI / 2));
    for (const o of [1, -1]) awning.add([x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb], [0, o, -o * 0.6], s % 2 ? red : cream);
  }
  raw(awning.geom());

  // Balconies on the valley side.
  const slab: Geo[] = [], rail: Geo[] = [];
  for (const a of BALCONIES) for (const y of [18.45, 15.35]) {
    slab.push(on('valley', a - 1.7, a + 1.7, y, y + 0.16, 0, 1.15));
    for (let k = 0; k <= 10; k++) rail.push(on('valley', a - 1.68 + k * 0.336 - 0.02, a - 1.68 + k * 0.336 + 0.02, y + 0.16, y + 1.1, 1.05, 1.1));
    for (const e of [a - 1.7, a + 1.62]) rail.push(on('valley', e, e + 0.08, y + 0.95, y + 1.12, 0, 1.12), on('valley', e, e + 0.05, y + 0.16, y + 0.95, 0.5, 0.56));
    rail.push(on('valley', a - 1.7, a + 1.7, y + 1.04, y + 1.12, 1.02, 1.12));
  }
  put(merge(slab.map((g) => colored(g, RED))), RED);
  put(merge(rail.map((g) => colored(g, 0x2b2623))), 0x2b2623);

  // The low stone terrace behind the hotel.
  const back = new Quads();
  const B = REAR_WALL;
  rubble(back, [U1, 6.2], [28.4, 6.2], [4, 4], [9.1, 9.1], [0, 0, 1], WALL_STONES);
  rubble(back, [28.4, B], [28.4, 6.2], [4, 4], [9.1, 9.1], [1, 0, 0], WALL_STONES);
  back.add([U1, 9.1, B], [28.4, 9.1, B], [28.4, 9.1, 6.2], [U1, 9.1, 6.2], [0, 1, 0], new THREE.Color(PAVEMENT));
  // The wall that holds the uphill road above it, with its rail.
  rubble(back, [U1, B], [REAR, B], [6, 6], [13.85, 14.45], [0, 0, 1], WALL_STONES);
  rubble(back, [REAR, B], [REAR, B - 0.5], [6, 6], [14.45, 14.45], [1, 0, 0], WALL_STONES);
  back.add([U1, 13.85, B], [REAR, 14.45, B], [REAR, 14.45, B - 0.5], [U1, 13.85, B - 0.5], [0, 1, 0], new THREE.Color(0xb7b1a5));
  raw(back.geom(), 'rough');
  const bars: Geo[] = [];
  for (let k = 0; k <= 5; k++) { const u = U1 + 0.3 + ((REAR - U1 - 0.5) * k) / 5, y = 13.85 + (0.6 * (u - U1)) / (REAR - U1); bars.push(colored(box(u - 0.03, u + 0.03, y, y + 1, B - 0.28, B - 0.22), 0x6d7276)); }
  for (const h of [0.5, 0.97]) bars.push(colored(box(U1, REAR, h - 0.03, h + 0.03, B - 0.28, B - 0.22).applyMatrix4(new THREE.Matrix4().makeShear(0.6 / (REAR - U1), 0, 0, 0, 0, 0)).translate(0, 13.85 - (0.6 * U1) / (REAR - U1), 0), 0x6d7276));
  put(merge(bars), 0x6d7276);
}

/** The white metal mansard: a flared steep part, then a shallow hipped roof with stepped dormers. */
function roof(put: Put, raw: (g: Geo, mat?: MatKind) => void): void {
  const q = new Quads();
  rand(23);
  const metal = new THREE.Color(METAL);
  const E0 = U0 - 0.85, E1 = U1 + 0.8, W = HALF + 0.85;
  const rings: [number, number][] = [[0, EAVES], [0.5, 21.55], [0.85, 22.4], [1.15, BREAK]];
  const side = (i: number, in0: number, y0: number, in1: number, y1: number) => {
    // Sheet by sheet, each a shade of its own.
    const a = [[E0 + in0, MID - W + in0], [E1 - in0, MID - W + in0], [E1 - in0, MID + W - in0], [E0 + in0, MID + W - in0]];
    const b = [[E0 + in1, MID - W + in1], [E1 - in1, MID - W + in1], [E1 - in1, MID + W - in1], [E0 + in1, MID + W - in1]];
    const j = (i + 1) % 4;
    const out: P3 = i === 0 ? [0, 0.3, -1] : i === 1 ? [1, 0.3, 0] : i === 2 ? [0, 0.3, 1] : [-1, 0.3, 0];
    const n = i % 2 ? 8 : 26;
    for (let k = 0; k < n; k++) {
      const m = (p: number[], r: number[], t: number, y: number): P3 => [p[0] + (r[0] - p[0]) * t, y, p[1] + (r[1] - p[1]) * t];
      const shade = 0.93 + (Math.sin(k * 12.9898 + i * 78.2) * 0.5 + 0.5) * 0.09;
      q.add(m(a[i], a[j], k / n, y0), m(a[i], a[j], (k + 1) / n, y0), m(b[i], b[j], (k + 1) / n, y1), m(b[i], b[j], k / n, y1), out, metal, shade);
    }
  };
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < 4; i++) side(i, rings[r][0], rings[r][1], rings[r + 1][0], rings[r + 1][1]);
  // Upper roof: hips from the break to the ridge.
  const lip = 0.95, y0 = BREAK + 0.03;
  const x0 = E0 + lip, x1 = E1 - lip, z0 = MID - W + lip, z1 = MID + W - lip;
  const r0 = -10.9, r1 = 17.6;
  const along = 26;
  for (const [z, s] of [[z0, -1], [z1, 1]] as const) {
    for (let k = 0; k < along; k++) {
      const t0 = k / along, t1 = (k + 1) / along;
      const shade = 0.95 + (Math.sin(k * 4.7 + s) * 0.5 + 0.5) * 0.08;
      q.add([x0 + (x1 - x0) * t0, y0, z], [x0 + (x1 - x0) * t1, y0, z], [r0 + (r1 - r0) * t1, RIDGE, MID], [r0 + (r1 - r0) * t0, RIDGE, MID], [0, 1, s], metal, shade);
    }
  }
  for (const [x, r, s] of [[x0, r0, -1], [x1, r1, 1]] as const) {
    for (let k = 0; k < 6; k++) {
      const a = z0 + ((z1 - z0) * k) / 6, b = z0 + ((z1 - z0) * (k + 1)) / 6;
      q.add([x, y0, a], [x, y0, b], [r, RIDGE, MID], [r, RIDGE, MID], [s, 1, 0], metal, 0.95 + (k % 2) * 0.05);
    }
  }
  raw(q.geom(), 'matte');
  put(merge([colored(box(x0 - 0.04, x1 + 0.04, BREAK - 0.09, BREAK + 0.02, z0 - 0.04, z0 + 0.1), METAL_DARK), colored(box(x0 - 0.04, x1 + 0.04, BREAK - 0.09, BREAK + 0.02, z1 - 0.1, z1 + 0.04), METAL_DARK), colored(box(x0 - 0.04, x0 + 0.1, BREAK - 0.09, BREAK + 0.02, z0, z1), METAL_DARK), colored(box(x1 - 0.1, x1 + 0.04, BREAK - 0.09, BREAK + 0.02, z0, z1), METAL_DARK)]), METAL_DARK);

  /** Small gabled dormer: `dir` its outward direction, face at `d` from the axis `a`. */
  const gabled = (face: Face, a: number, y: number, h: number, w: number, d: number, depth: number, wood: number | null) => {
    const hold = (a0: number, a1: number, b0: number, b1: number, d0: number, d1: number) => on(face, a0, a1, b0, b1, d + d0, d + d1);
    put(hold(a - w / 2, a + w / 2, y, y + h, -depth, 0), 0xcfd3d6);
    // Two sloping sheets over it, a hand wider than the box.
    const quad = new Quads();
    const up = 0.34, o = 0.16, c = new THREE.Color(0xc2c8cd);
    const at = (along: number, yy: number, dd: number): P3 => {
      const v = d + dd;
      return face === 'front' ? [U0 - v, yy, along] : face === 'back' ? [U1 + v, yy, along] : face === 'rock' ? [along, yy, Z0 - v] : [along, yy, Z1 + v];
    };
    for (const s of [-1, 1]) {
      for (const n of [1, -1]) quad.add(at(a, y + h + up, 0.18), at(a + s * (w / 2 + o), y + h - 0.04, 0.18), at(a + s * (w / 2 + o), y + h - 0.04, -depth), at(a, y + h + up, -depth), [0, n, 0], c);
    }
    const f: P3 = face === 'front' ? [-1, 0, 0] : face === 'back' ? [1, 0, 0] : face === 'rock' ? [0, 0, -1] : [0, 0, 1];
    quad.add(at(a - w / 2, y + h, 0.01), at(a + w / 2, y + h, 0.01), at(a, y + h + up - 0.02, 0.01), at(a, y + h + up - 0.02, 0.01), f, c, 0.8);
    raw(quad.geom());
    const gw = w * 0.72;
    if (wood !== null) put(hold(a - gw / 2, a + gw / 2, y + 0.12, y + h - 0.05, 0, 0.05), wood);
    else {
      put(hold(a - gw / 2, a + gw / 2, y + 0.12, y + h - 0.05, 0, 0.04), 0xe9e8e2);
      const pw = gw / 2, ph = (h - 0.17) / 3;
      const dark: Geo[] = [];
      for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) dark.push(colored(hold(a - gw / 2 + i * pw + 0.05, a - gw / 2 + (i + 1) * pw - 0.05, y + 0.12 + j * ph + 0.04, y + 0.12 + (j + 1) * ph - 0.04, 0.03, 0.055), GLASS));
      put(merge(dark), GLASS);
    }
  };
  [0x9a7446, 0x7d5a36, 0xc39a76].forEach((wood, i) => gabled('front', MID + (i - 1) * 3.05, 21.85, 1.45, 1.15, 0.3, 1.1, wood));
  for (const k of [-1, 0, 1]) gabled('back', MID + k * 3.05, 21.85, 1.45, 1.1, 0.25, 1.1, null);
  for (const a of AXES) {
    gabled('rock', a, 21.85, 1.4, 1.05, 0.3, 1.1, null);
    gabled('valley', a, 21.85, 1.4, 1.05, 0.3, 1.1, null);
  }
  gabled('front', MID, 24.15, 1.2, 0.95, -1.15, 2.4, null);
  // The stepped dormers of the upper roof: a level sheet running back into the slope.
  const stepped = (a: number, s: 1 | -1) => {
    const f = MID + s * 4.25, b = MID + s * 1.9;
    put(box(a - 0.55, a + 0.55, 23.9, 25.62, f, b), 0xc9ced2);
    put(box(a - 0.72, a + 0.72, 25.62, 25.76, f + s * 0.28, b - s * 0.1), METAL);
    put(box(a - 0.4, a + 0.4, 24.4, 25.5, f, f + s * 0.05), 0x7a5636);
  };
  for (const a of DORMERS_ROCK) stepped(a, -1);
  for (const a of DORMERS_VALLEY) stepped(a, 1);
  put(new THREE.CylinderGeometry(0.035, 0.07, 5.2, 6).rotateZ(-0.07).translate(r0 + 0.2, RIDGE + 2.5, MID), 0xd8dade);
}

/** Outline of the restaurant, offset outward by `d`: [x, z] from the rock side round to the valley side. */
function round(d: number, arc = 20): [number, number][] {
  const out: [number, number][] = [[U0 + 0.02, MID - RR - d]];
  for (let k = 0; k <= arc; k++) {
    const t = -Math.PI / 2 + (Math.PI * k) / arc;
    out.push([RC - Math.cos(t) * (RR + d), MID + Math.sin(t) * (RR + d)]);
  }
  out.push([U0 + 0.02, MID + RR + d]);
  return out;
}

/** The two-storey round restaurant on the front. */
function restaurant(put: Put, raw: (g: Geo, mat?: MatKind) => void): void {
  const q = new Quads();
  rand(41);
  const c = (h: number) => new THREE.Color(h);
  /** A band round the outline, in `boards` strips to each step, each its own shade. */
  const band = (y0: number, y1: number, d: number, color: THREE.Color, boards = 1, vary = 0.1) => {
    const p = round(d);
    for (let i = 0; i + 1 < p.length; i++) {
      const [a, b] = [p[i], p[i + 1]];
      const long = Math.max(1, Math.round((Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.86) * boards));
      const out: P3 = [(a[0] + b[0]) / 2 - RC - (i === 0 || i === p.length - 2 ? 1e-3 : 0), 0, (a[1] + b[1]) / 2 - MID];
      if (i === 0 || i === p.length - 2) out[0] = 0;
      for (let k = 0; k < long; k++) {
        const u = k / long, v = (k + 1) / long;
        const e = (t: number, y: number): P3 => [a[0] + (b[0] - a[0]) * t, y, a[1] + (b[1] - a[1]) * t];
        q.add(e(u, y0), e(v, y0), e(v, y1), e(u, y1), out, color, 1 - vary / 2 + rand() * vary);
      }
    }
  };
  band(5, 10.02, 0.1, c(CONCRETE), 1, 0.05);
  band(10, 11.65, 0, c(CONCRETE), 1, 0.05);
  band(11.6, 12.5, 0.08, c(RED), 5, 0.22);
  band(12.45, 14.1, 0, c(0x5a271b), 1, 0.05);
  band(14.05, 15.15, 0.08, c(RED), 5, 0.22);
  band(15.12, 15.24, 0.13, c(0x2c2a28), 1, 0);
  // Panels between posts, two steps of the arc each: white boards, two of them open and dark.
  const p = round(0.05);
  const spans: [number, number][][] = [];
  const line = (a: [number, number], b: [number, number], n: number) => {
    for (let k = 0; k < n; k++) spans.push([[a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n]]);
  };
  line(p[0], p[1], 3);
  for (let k = 0; k < 10; k++) spans.push([p[1 + 2 * k], p[2 + 2 * k], p[3 + 2 * k]]);
  line(p[p.length - 2], p[p.length - 1], 3);
  const open = 3 + 7;
  spans.forEach((s, i) => {
    for (let part = 0; part + 1 < s.length; part++) {
      const a = s[part], b = s[part + 1];
      const first = part === 0, last = part === s.length - 2;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const t0 = first ? 0.1 / len : 0, t1 = last ? 1 - 0.1 / len : 1;
      const e = (t: number, y: number): P3 => [a[0] + (b[0] - a[0]) * t, y, a[1] + (b[1] - a[1]) * t];
      const straight = i < 3 || i >= 13;
      const out: P3 = straight ? [0, 0, a[1] - MID] : [(a[0] + b[0]) / 2 - RC, 0, (a[1] + b[1]) / 2 - MID];
      const boards = 3;
      for (let k = 0; k < boards; k++) {
        const u = t0 + ((t1 - t0) * k) / boards, v = t0 + ((t1 - t0) * (k + 1)) / boards;
        const shade = 0.86 + rand() * 0.16;
        q.add(e(u, 12.55), e(v, 12.55), e(v, 13.98), e(u, 13.98), out, i === open ? c(GLASS) : c(PANEL), i === open ? 1 : shade);
        // Below, the two spans at the tip hold the door in its concrete.
        if (i !== 7 && i !== 8) q.add(e(u, 10.12), e(v, 10.12), e(v, 11.55), e(u, 11.55), out, i === open ? c(GLASS) : c(PANEL), i === open ? 1 : shade * 0.97);
      }
    }
  });
  // The gravel roof behind its rim.
  const roofRing = round(0.05);
  const gravel = c(0x8f867a), moss = c(0x7a7a55);
  for (let i = 0; i + 1 < roofRing.length; i++) {
    const [a, b] = [roofRing[i], roofRing[i + 1]];
    for (let k = 0; k < 4; k++) {
      const m = (v: [number, number], t: number): P3 => [v[0] + (U0 - v[0]) * t, 15.0, v[1] + (MID - v[1]) * t * 0.4];
      const shade = 0.92 + rand() * 0.12;
      q.add(m(a, k / 4), m(b, k / 4), m(b, (k + 1) / 4), m(a, (k + 1) / 4), [0, 1, 0], rand() < 0.12 ? moss : gravel, shade);
    }
  }
  q.add([RC, 14.98, MID - RR], [U0, 14.98, MID - RR], [U0, 14.98, MID + RR], [RC, 14.98, MID + RR], [0, 1, 0], gravel, 0.97);
  raw(q.geom(), 'rough');

  // Door, canopy and the landing with its rail, at the very tip.
  const tip = RC - RR;
  const planks = [0xb48f68, 0xa07c56, 0xbf9b76];
  for (let k = 0; k < 6; k++) put(box(tip - 0.16, tip - 0.02, 9.85, 11.5, MID - 0.75 + k * 0.25, MID - 0.75 + k * 0.25 + 0.235), planks[k % 3]);
  put(box(tip - 1.25, tip + 0.3, 11.72, 11.86, MID - 1.95, MID + 1.95), 0xd9d5cc);
  put(box(tip - 1.32, tip - 1.22, 11.64, 11.9, MID - 2, MID + 2), RED);
  put(box(tip - 1.3, tip + 0.2, 8.6, 9.82, MID - 1.5, MID + 1.5), 0xa29e95);
  const steel: Geo[] = [];
  for (const z of [-1.4, 0, 1.4]) steel.push(box(tip - 1.22, tip - 1.16, 9.82, 10.8, MID + z - 0.03, MID + z + 0.03));
  for (const y of [10.3, 10.76]) steel.push(box(tip - 1.22, tip - 1.16, y, y + 0.05, MID - 1.4, MID + 1.4));
  put(merge(steel.map((g) => colored(g, 0x34363a))), 0x34363a);
}

let built: Prepared | null = null;
function hotel(): Prepared {
  if (built) return built;
  const model: Model = [];
  let seed = 11;
  const put: Put = (g, color, mat = 'matte', jitter = 0.02) => model.push({ geom: paint(g, color, { crease: 0, jitter, seed: seed++ }), mat });
  const raw = (g: Geo, mat: MatKind = 'matte') => model.push({ geom: g, mat });
  stoneBlock(put, raw);
  roof(put, raw);
  restaurant(put, raw);
  return (built = prepare(model));
}

/** The restaurant's curved board: yellow on dark green, as painted there. */
function signBoard(): THREE.Mesh | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#17382a';
  ctx.fillRect(0, 0, 1024, 176);
  ctx.fillStyle = '#e8c22e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 84px Georgia, "Times New Roman", serif';
  ctx.fillText('GLETSCHER - RESTAURANT', 512, 52, 970);
  ctx.font = '700 72px Georgia, "Times New Roman", serif';
  ctx.fillText('BELVEDERE', 512, 128, 420);
  for (const s of [-1, 1]) {
    ctx.fillRect(s < 0 ? 90 : 764, 126, 170, 5);
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.arc(512 + s * (246 + k * 14), 128, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const n = 12, half = 0.56, r = RR + 0.13;
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (let k = 0; k <= n; k++) {
    const t = -half + (2 * half * k) / n;
    for (const [y, v] of [[14.12, 0], [15.12, 1]]) {
      pos.push(RC - Math.cos(t) * r, y, MID + Math.sin(t) * r);
      uv.push(k / n, v);
    }
    if (k) {
      const i = 2 * k;
      index.push(i - 2, i, i - 1, i, i + 1, i - 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.7, side: THREE.DoubleSide }));
}

/** The outside wall's line on the map, metres from the hotel point (OSM ways 1589938491 and 1589938490, from below up). */
const WALL_LINE: [number, number][] = [[47, 66], [7, 31], [-8, 14], [-29, -10], [-31.2, -13.5], [-32.6, -18], [-32, -23]];

const GRANITE = [0xa09a8a, 0xb3ac9a, 0x8a8576, 0xc0b9a6, 0x7b7668, 0x99917f].map((c) => new THREE.Color(c));
const CRACK = new THREE.Color(0x57534a);
const TURF = [0x7f8a3e, 0x6f7d36, 0x8d9148].map((c) => new THREE.Color(c));

/** The surveyed rock over the car park and the uphill road: bare granite where steep, turf on the ledges. */
function rockFace(site: Site, ox: number, oz: number, y0: number): void {
  const { foot, back, step, deep, dm } = ROCK;
  const field = site.field;
  const q = new Quads();
  rand(131);
  const v = foot.map(([fx, fz], i) => Array.from({ length: deep }, (_, j): P3 => {
    const x = ox + fx + back[0] * j * step, z = oz + fz + back[1] * j * step;
    const real = y0 + dm[i * deep + j] / 10, drawn = field.heightAt(x, z);
    // The border sinks into the hillside, the foot under the asphalt.
    if (i === 0 || i === foot.length - 1 || j === deep - 1) return [x, drawn - 0.7, z];
    if (j === 0) return [x, Math.min(real, drawn) - 0.5, z];
    return [x, Math.max(real, drawn + 0.12), z];
  }));
  const tri = (a: P3, b: P3, c: P3, i: number, j: number) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const level = Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1);
    const r = rand();
    // Joints run up the face: darker seams a few metres apart.
    const seam = Math.sin(i * 1.7 + Math.sin(j * 0.9) * 1.4) > 0.82;
    const color = level > 0.8 || (level > 0.66 && r < 0.6) ? TURF[Math.floor(rand() * TURF.length)] : seam && level < 0.55 ? CRACK : GRANITE[Math.floor(rand() * GRANITE.length)];
    q.add(a, b, c, c, [0, 1, 0], color, 0.9 + rand() * 0.18);
  };
  for (let i = 0; i + 1 < v.length; i++) for (let j = 0; j + 1 < deep; j++) {
    const a = v[i][j], b = v[i + 1][j], c = v[i + 1][j + 1], d = v[i][j + 1];
    // Along the diagonal that joins the closer heights, so ribs stay ribs.
    if (Math.abs(a[1] - c[1]) < Math.abs(b[1] - d[1])) { tri(a, b, c, i, j); tri(a, c, d, i, j); }
    else { tri(a, b, d, i, j); tri(b, c, d, i, j); }
  }
  site.props.addWorld(q.geom(), 'rough');
  for (let i = 2; i < v.length; i += 3) for (let j = 1; j < deep - 1; j += 3) site.props.clearing(v[i][j][0], v[i][j][2], 4.5);
}

/**
 * Puts the hotel in its hairpin and dresses the bend: returns the stretches where this module
 * draws the ground beside the asphalt itself, so the road leaves out its shoulder there.
 */
export function placeBelvedere(site: Site): RoadOpening[] {
  const route = site.route, field = site.field;
  const track = route.def.track, origin = track?.origin;
  if (!track || !origin || !route.climbs.some((c) => c.id === 'furka-oberwald')) return [];
  const R = 6371000, D = Math.PI / 180;
  const ox = (AT.lon - origin.lon) * D * Math.cos(origin.lat * D) * R, oz = -(AT.lat - origin.lat) * D * R;
  const world = (u: number, z: number): [number, number] => [ox + AX * u - AZ * z, oz + AZ * u + AX * z];
  const local = (x: number, z: number): [number, number] => [(x - ox) * AX + (z - oz) * AZ, -(x - ox) * AZ + (z - oz) * AX];

  // The road samples round the hotel, on the way up only, from below it to above it.
  let apex = -1, bd = Infinity;
  const [fx, fz] = world(-29.5, MID);
  for (let i = 0; i < route.count; i++) {
    if (route.retraceOf != null && route.retraceOf[i] >= 0) continue;
    const d = (route.x[i] - fx) ** 2 + (route.z[i] - fz) ** 2;
    if (d < bd) { bd = d; apex = i; }
  }
  if (apex < 0 || bd > 100) return [];
  // The survey's height of the apex against the ride's, should they ever differ.
  let k0 = 0, kd = Infinity;
  for (let i = 0; i < track.x.length; i++) {
    const d = (track.x[i] - route.x[apex]) ** 2 + (track.z[i] - route.z[apex]) ** 2;
    if (d < kd) { kd = d; k0 = i; }
  }
  const y0 = BASE + route.y[apex] - track.y[k0];

  const yaw = Math.atan2(-AZ, AX);
  site.props.place(hotel(), placement(ox, y0, oz, yaw));
  const sign = signBoard();
  if (sign) {
    sign.applyMatrix4(placement(ox, y0, oz, yaw));
    sign.matrixAutoUpdate = false;
    sign.updateMatrix();
    site.props.group.add(sign);
  }
  const [cx, cz] = world((U1 + RC - RR) / 2, MID);
  site.occupy(cx, cz, yaw, U1 - RC + RR + 1, 2 * HALF + 1, 1);
  site.solid(cx, cz, yaw, U1 - RC + RR, 2 * HALF, y0 + 6, 21);

  // ---- the ground between the road's legs and the hotel
  const at = (i: number, lat: number): [number, number] => [route.x[i] - route.tz[i] * lat, route.z[i] + route.tx[i] * lat];
  const top = (i: number) => route.y[i] + 0.02;
  /** Metres from the building's outline (negative inside). */
  const off = (u: number, z: number): number => {
    const dz = Math.abs(z - MID) - RR;
    if (u < RC) return Math.hypot(u - RC, z - MID) - RR;
    if (u > U1 && u < REAR && z < MID) return REAR_WALL - 0.3 - z;
    return Math.max(dz, u - U1);
  };
  const near = Math.round(150 / ROUTE_DS);
  let first = apex, last = apex;
  for (let i = apex; i > apex - near; i--) { const [u] = local(route.x[i], route.z[i]); if (u < U1 + 0.5) first = i; else break; }
  for (let i = apex; i < apex + near; i++) { const [u] = local(route.x[i], route.z[i]); if (u < REAR - 0.5) last = i; else break; }
  const E = ROAD_HALF_WIDTH;
  const ground = new Quads(), raised = new Quads(), marks = new Quads();
  const asphalt = new THREE.Color(ASPHALT), paving = new THREE.Color(PAVEMENT), kerb = new THREE.Color(KERB), yellow = new THREE.Color(YELLOW);
  const UP: P3 = [0, 1, 0];
  /** Where the line inward from sample i meets the building, metres from the centre line. */
  const wallAt = (i: number, d = -0.12) => {
    for (let lat = E; lat < 16; lat += 0.1) { const [u, z] = local(...at(i, lat)); if (off(u, z) < d) return lat; }
    return 0;
  };
  /** How wide the pavement round the restaurant is there. */
  const width = (u: number, z: number) => {
    const valley = z > MID;
    const from = valley ? -14 : -8;
    const t = Math.max(0, Math.min(1, (from - u) / (from - RC + 1)));
    return (valley ? 0.55 : 0.9) + (2.5 - (valley ? 0.55 : 0.9)) * t * t * (3 - 2 * t);
  };
  const P = (i: number, lat: number, up: number): P3 => {
    // At the asphalt's edge, the drawn edge itself: past it, straight out from the sample.
    if (Math.abs(lat) <= E + 0.01) { const p = roadPoint(route, i * ROUTE_DS, lat); return [p[0], p[1] + up, p[2]]; }
    const [x, z] = at(i, lat);
    return [x, top(i) + up, z];
  };
  for (let i = first; i < last; i++) {
    const a = wallAt(i), b = wallAt(i + 1);
    if (!a || !b) continue;
    const steps = 4;
    for (let k = 0; k < steps; k++) {
      const p = (j: number, w: number, q: number) => P(j, E + ((w - E) * q) / steps, q ? 0.012 : 0.002);
      ground.add(p(i, a, k), p(i + 1, b, k), p(i + 1, b, k + 1), p(i, a, k + 1), UP, asphalt, 0.97 + ((i + k) % 3) * 0.015);
    }
    // The raised pavement and its kerb.
    const edge = (j: number, w: number) => {
      const [u, z] = local(...at(j, w));
      if (u > (z > MID ? -9 : 2)) return w;
      for (let lat = w; lat > E + 0.15; lat -= 0.05) { const [uu, zz] = local(...at(j, lat)); if (off(uu, zz) > width(uu, zz)) return lat; }
      return E + 0.15;
    };
    const ea = edge(i, a), eb = edge(i + 1, b);
    if (a - ea < 0.1 && b - eb < 0.1) continue;
    const H = 0.13;
    raised.add(P(i, ea, 0), P(i + 1, eb, 0), P(i + 1, eb, H), P(i, ea, H), [route.tz[i], 0, -route.tx[i]], kerb);
    raised.add(P(i, ea, H), P(i + 1, eb, H), P(i + 1, Math.min(b, eb + 0.2), H), P(i, Math.min(a, ea + 0.2), H), UP, kerb);
    raised.add(P(i, Math.min(a, ea + 0.2), H), P(i + 1, Math.min(b, eb + 0.2), H), P(i + 1, b, H), P(i, a, H), UP, paving, 0.97 + (i % 3) * 0.02);
  }

  // ---- the yellow bus stop on the uphill side, between the road and the wall
  /** A painted line on the asphalt between two model points, following its height. */
  const paintLine = (u0: number, z0: number, u1: number, z1: number, w = 0.12) => {
    const len = Math.hypot(u1 - u0, z1 - z0), n = Math.max(1, Math.ceil(len / 1.2));
    const nx = (-(z1 - z0) / len) * (w / 2), nz = ((u1 - u0) / len) * (w / 2);
    const lift = (u: number, z: number): P3 => {
      const [x, wz] = world(u, z);
      let best = apex, d = Infinity;
      for (let i = apex; i <= last; i++) { const e = (route.x[i] - x) ** 2 + (route.z[i] - wz) ** 2; if (e < d) { d = e; best = i; } }
      // Between samples as well, or the line steps.
      const s = (x - route.x[best]) * route.tx[best] + (wz - route.z[best]) * route.tz[best];
      const j = Math.max(0, Math.min(route.count - 1, best + (s < 0 ? -1 : 1)));
      const y = top(best) + (top(j) - top(best)) * Math.min(1, Math.abs(s) / ROUTE_DS);
      return [x, y + 0.03, wz];
    };
    for (let k = 0; k < n; k++) {
      const a = k / n, b = (k + 1) / n;
      const ua = u0 + (u1 - u0) * a, za = z0 + (z1 - z0) * a, ub = u0 + (u1 - u0) * b, zb = z0 + (z1 - z0) * b;
      marks.add(lift(ua - nx, za - nz), lift(ua + nx, za + nz), lift(ub + nx, zb + nz), lift(ub - nx, zb - nz), UP, yellow);
    }
  };
  const near0 = Z0 - 0.85, far0 = Z0 - 3.35;
  const stops: [number, number][] = [[-15.5, -9.5], [-6.5, -0.5], [2.5, 8.5]];
  paintLine(-16.5, near0, 9.5, near0);
  paintLine(-16.5, far0, 9.5, far0);
  paintLine(-16.5, near0, -16.5, far0);
  paintLine(9.5, near0, 9.5, far0);
  for (const [a, b] of stops) {
    paintLine(a, near0 - 0.25, b, far0 + 0.25);
    paintLine(a, far0 + 0.25, b, near0 - 0.25);
  }
  // BUS, read by the driver coming up to it.
  for (const u of [-8, 1]) {
    [...'BUS'].forEach((ch, n) => {
      for (const [x0, v0, x1, v1] of GLYPHS[ch]) {
        const z = (x: number) => near0 - 0.35 - (2 - n) * 0.62 - 0.45 + x * 0.42;
        paintLine(u - 0.6 + (v0 / 1.4) * 1.1, z(x0), u - 0.6 + (v1 / 1.4) * 1.1, z(x1), 0.08);
      }
    });
  }

  // ---- outside the bend: asphalt out to the stone wall, and the wall down to the hillside
  const line: [number, number][] = [];
  for (let k = 0; k + 1 < WALL_LINE.length; k++) {
    const [a, b] = [WALL_LINE[k], WALL_LINE[k + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
    for (let j = 0; j < n; j++) line.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
  }
  line.push(WALL_LINE[WALL_LINE.length - 1]);
  // Never on the asphalt: pushed out to the edge where the mapped line comes closer.
  const posts = line.map(([dx, dz]) => {
    let x = ox + dx, z = oz + dz, best = apex, d = Infinity;
    for (let i = apex - near; i <= apex + 12; i++) { const e = Math.hypot(route.x[i] - x, route.z[i] - z); if (e < d) { d = e; best = i; } }
    const lat = -route.tz[best] * (x - route.x[best]) + route.tx[best] * (z - route.z[best]);
    const want = Math.min(lat, -(E + 0.45));
    x += -route.tz[best] * (want - lat);
    z += route.tx[best] * (want - lat);
    return { x, z, i: best, y: top(best), lat: want };
  });
  const wall = new Quads();
  rand(97);
  const cap = new THREE.Color(0xb7b1a5);
  const wallBase = (p: { x: number; z: number; y: number }, nx: number, nz: number) => {
    let lo = p.y;
    for (const d of [0.8, 2, 3.5]) lo = Math.min(lo, field.heightAt(p.x + nx * d, p.z + nz * d));
    return Math.max(p.y - 14, lo - 1.2);
  };
  for (let k = 0; k + 1 < posts.length; k++) {
    const a = posts[k], b = posts[k + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 0.05) continue;
    // Outward is away from the road: left of the way up.
    const nx = (b.z - a.z) / len, nz = -(b.x - a.x) / len;
    const T = 0.45, HI = 0.95;
    const far = (p: { x: number; z: number }): [number, number] => [p.x + nx * T, p.z + nz * T];
    rubble(wall, [a.x, a.z], [b.x, b.z], [a.y - 0.4, b.y - 0.4], [a.y + HI, b.y + HI], [-nx, 0, -nz], WALL_STONES, 0.4, 0.8);
    rubble(wall, far(a), far(b), [wallBase(a, nx, nz), wallBase(b, nx, nz)], [a.y + HI, b.y + HI], [nx, 0, nz], WALL_STONES, 0.62, 1.1);
    const [ax, az] = far(a), [bx, bz] = far(b);
    wall.add([a.x, a.y + HI, a.z], [b.x, b.y + HI, b.z], [bx, b.y + HI, bz], [ax, a.y + HI, az], UP, cap, 0.94 + rand() * 0.1);
    // The joint where the wall turns.
    if (k + 2 < posts.length) {
      const c = posts[k + 2], l2 = Math.hypot(c.x - b.x, c.z - b.z) || 1, mx = (c.z - b.z) / l2, mz = -(c.x - b.x) / l2;
      const lo = wallBase(b, nx, nz);
      wall.add([bx, lo, bz], [b.x + mx * T, lo, b.z + mz * T], [b.x + mx * T, b.y + HI, b.z + mz * T], [bx, b.y + HI, bz], [nx, 0, nz], WALL_STONES[1]);
      wall.add([b.x, b.y + HI, b.z], [bx, b.y + HI, bz], [b.x + mx * T, b.y + HI, b.z + mz * T], [b.x, b.y + HI, b.z], UP, cap);
    }
    // Asphalt from the road's edge to the wall's foot.
    ground.add(P(a.i, -E, 0.002), P(b.i, -E, 0.002), [b.x, b.y + 0.012, b.z], [a.x, a.y + 0.012, a.z], UP, asphalt, 0.97 + (k % 3) * 0.015);
    site.props.clearing((a.x + b.x) / 2, (a.z + b.z) / 2, 2.2);
  }
  for (const e of [posts[0], posts[posts.length - 1]]) {
    const q = e === posts[0] ? posts[1] : posts[posts.length - 2];
    const l = Math.hypot(e.x - q.x, e.z - q.z) || 1, tx = (e.x - q.x) / l, tz = (e.z - q.z) / l;
    const s = e === posts[0] ? 1 : -1;
    const nx = -tz * s, nz = tx * s;
    rubble(wall, [e.x, e.z], [e.x + nx * 0.45, e.z + nz * 0.45], [e.y - 3, e.y - 3], [e.y + 0.95, e.y + 0.95], [tx, 0, tz], WALL_STONES, 0.4, 0.45);
  }
  // From the wall's end round the front of the bend, asphalt on to the car park.
  const wallEnd = posts[posts.length - 1].i;
  const lotEnd = Math.min(route.count - 1, apex + Math.round(22 / ROUTE_DS));
  const wide = -posts[posts.length - 1].lat - E;
  /** Where the wall's last posts still stand, only as far out as they do. */
  const toWall = (j: number) => Math.min(wide, ...posts.filter((p) => Math.abs(p.i - j) <= 1).map((p) => -p.lat - E));
  for (let i = wallEnd - 3; i < lotEnd; i++) {
    for (let k = 0; k < 3; k++) {
      const reach = (j: number) => j < wallEnd ? toWall(j) : 3 + Math.max(0, wide - 3) * Math.min(1, Math.max(0, 1.7 - ((j - wallEnd) * ROUTE_DS) / 14));
      const p = (j: number, q: number) => P(j, -E - (reach(j) * q) / 3, 0.004);
      ground.add(p(i, k), p(i + 1, k), p(i + 1, k + 1), p(i, k + 1), UP, asphalt, 0.98);
    }
  }
  // The brown steel fence on from the wall's end, along the car park's edge.
  const fence: Geo[] = [];
  const run: [number, number][] = [WALL_LINE[WALL_LINE.length - 1], [-32.4, -29.5], [-34.3, -35.9]];
  const yFence = top(wallEnd);
  for (let k = 0; k + 1 < run.length; k++) {
    const [a, b] = [run[k], run[k + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), turn = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    const mid = placement(ox + (a[0] + b[0]) / 2, yFence, oz + (a[1] + b[1]) / 2, turn);
    for (const h of [0.25, 1.0]) fence.push(colored(new THREE.BoxGeometry(len, 0.06, 0.06).translate(0, h, 0).applyMatrix4(mid), 0x5b3226));
    for (let j = 0; j <= Math.round(len / 0.45); j++) fence.push(colored(new THREE.BoxGeometry(0.04, 1.3, 0.04).translate(-len / 2 + j * 0.45, 0.4, 0).applyMatrix4(mid), 0x5b3226));
  }
  site.props.addWorld(merge(fence), 'matte');

  // ---- the bend itself, drawn round: the road's own 4 m pieces show as corners on so tight a bend
  const bend = new Quads(), lines = new Quads();
  const from = apex - Math.round(26 / ROUTE_DS), to = apex + Math.round(30 / ROUTE_DS);
  const white = new THREE.Color(0xe9e6dc);
  const CUT = 5;
  /** Smooth line through the samples (Catmull-Rom): a point `lat` right of it. */
  const curveAt = (t: number, lat: number, up: number): P3 => {
    const i = Math.min(to - 1, Math.floor(t)), f = t - i;
    const h = (v: Float32Array | Float64Array | number[]) => {
      const a = v[i - 1], b = v[i], c = v[i + 1], d = v[i + 2];
      const p = 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f);
      const g = 0.5 * (c - a + 2 * (2 * a - 5 * b + 4 * c - d) * f + 3 * (3 * b - a - 3 * c + d) * f * f);
      return [p, g];
    };
    const [x, gx] = h(route.x), [z, gz] = h(route.z), l = Math.hypot(gx, gz) || 1;
    return [x - (gz / l) * lat, route.y[i] + (route.y[i + 1] - route.y[i]) * f + 0.02 + up, z + (gx / l) * lat];
  };
  for (let k = 0; k < (to - from) * CUT; k++) {
    const a = from + k / CUT, b = from + (k + 1) / CUT;
    const strip = (q: Quads, l0: number, l1: number, up: number, c: THREE.Color, shade = 1) => q.add(curveAt(a, l0, up), curveAt(b, l0, up), curveAt(b, l1, up), curveAt(a, l1, up), UP, c, shade);
    // Over the road's own edge on the outside, level with it at both ends.
    const ends = Math.min(1, Math.min(k, (to - from) * CUT - 1 - k) / 8);
    for (const [l0, l1] of [[-E - 0.22 * ends, -E / 2], [-E / 2, 0], [0, E / 2], [E / 2, E + 0.02]]) strip(bend, l0, l1, 0.012, asphalt, 1.01);
    strip(lines, -E, -E + 0.14, 0.026, white);
    strip(lines, E - 0.14, E, 0.026, white);
    if (((k / CUT) * ROUTE_DS) % 4 < 2) strip(lines, -0.07, 0.07, 0.026, white);
  }
  site.props.addWorld(bend.geom(), 'marks');
  site.props.addWorld(lines.geom(), 'marks');
  site.props.addWorld(ground.geom(), 'ground');
  site.props.addWorld(marks.geom(), 'marks');
  site.props.addWorld(raised.geom(), 'matte');
  site.props.addWorld(wall.geom(), 'rough');

  // ---- the hill between the legs stays under all of it
  const pads: number[] = [];
  const shelf = (u0: number, u1: number, z0: number, z1: number, y: number, blend: number) =>
    pads.push(AX, AZ, -AZ, AX, ox, oz, u0, u1, z0, z1, y, blend);
  /** Road height beside the hotel at u, on the rock (-1) or the valley side (+1). */
  const beside = (u: number, side: number) => {
    let y = Infinity, d = Infinity;
    for (let i = first; i <= last; i++) {
      const [a, z] = local(route.x[i], route.z[i]);
      if ((z - MID) * side > 0 && Math.abs(a - u) < d) { d = Math.abs(a - u); y = route.y[i]; }
    }
    return y;
  };
  for (let u = RC - RR - 2.4; u < U1; u += 5) {
    const e = Math.min(U1, u + 5);
    shelf(u, e, Z0 - 3.6, Z0 + 1, Math.min(beside(u, -1), beside(e, -1)) - 0.35, 0.6);
    shelf(u, e, Z0 + 1, Z1 + 1, Math.min(beside(u, 1), beside(e, 1)) - 0.35, 0.6);
  }
  shelf(U1 - 0.5, 28.6, REAR_WALL - 0.3, 7, 8.6 + y0, 0.6);
  shelf(28.6, 33, REAR_WALL - 0.3, 1.5, 7.4 + y0, 1);
  shelf(U1 - 0.5, REAR - 1, REAR_WALL - 4, REAR_WALL, 8.6 + y0, 0.6);
  // Nor does it come through the asphalt at the foot of the rock, which covers it from there up.
  const along = 8;
  for (let i = 0; i + 1 < ROCK.foot.length; i += along) {
    const j = Math.min(ROCK.foot.length - 1, i + along), [ax, az] = ROCK.foot[i], [bx, bz] = ROCK.foot[j];
    const l = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / l, dz = (bz - az) / l;
    let lo = Infinity;
    for (let k = i; k <= j; k++) lo = Math.min(lo, ROCK.dm[k * ROCK.deep] / 10);
    // b runs back into the hill (left of the way along the foot).
    pads.push(dx, dz, dz, -dx, ox + ax, oz + az, 0, l, 0.6, 9, y0 + lo - 0.3, 0.8);
  }
  const prev = field.padData();
  const all = new Float32Array(prev.length + pads.length);
  all.set(prev);
  all.set(pads, prev.length);
  field.setPads(all);
  rockFace(site, ox, oz, y0);

  return [
    { side: 1, s0: first * ROUTE_DS, s1: last * ROUTE_DS },
    { side: -1, s0: posts[0].i * ROUTE_DS, s1: lotEnd * ROUTE_DS },
  ];
}
