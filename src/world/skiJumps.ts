import * as THREE from 'three';
import { merge, paint } from './geometry';
import type { MatKind } from './materials';
import type { Site } from './site';

/**
 * The ski jumping stadium outside Predazzo, on the right of the San Pellegrino and Valles loop at
 * about 2.1-2.5 km. Every jump stands on its OpenStreetMap outline (way ids below): the two big
 * hills, the 60 m hill to their right and the three small ones for children. The slope under them is
 * the laser-scanned ground, which already has the landing hills in it, so a landing is a strip of green
 * mats laid on it; the inrun runs on supports above it. The look (pale green mats, white and blue side boards,
 * the stepped judges' tower, tall masts with square lamp racks, wooden fences) follows street
 * photos; heights of masts and buildings are judged from those. No event marks, no names.
 */
interface Jump {
  osm: string;
  /** Top and end (the take-off) of the inrun, [lon, lat]. */
  top: [number, number];
  table: [number, number];
  /** Metres of landing slope past the take-off. */
  landing: number;
  /** Half widths: the inrun, the landing under the take-off and at its foot. */
  inrun: number;
  knoll: number;
  foot: number;
  /** Take-off and start above the ground. */
  lift: [number, number];
  /** The size of the hill: a line across the landing this far down. */
  k: number;
  board: number;
  cabin: boolean;
}

const PALE = 0xc6cccb;

export const SKI_JUMPS: readonly Jump[] = [
  { osm: 'way/663138445', top: [11.606411, 46.330356], table: [11.605115, 46.330109], landing: 152, inrun: 2.3, knoll: 4.5, foot: 10, lift: [3, 6], k: 98, board: PALE, cabin: true },
  { osm: 'way/663138446', top: [11.607023, 46.330221], table: [11.605538, 46.329943], landing: 166, inrun: 2.5, knoll: 5.5, foot: 12.5, lift: [3.2, 11], k: 125, board: 0x2f6da8, cabin: true },
  { osm: 'way/663158904', top: [11.603663, 46.327955], table: [11.603213, 46.328423], landing: 98, inrun: 1.7, knoll: 3.4, foot: 7.5, lift: [2.2, 5], k: 60, board: PALE, cabin: true },
  { osm: 'way/663138463', top: [11.603526, 46.328688], table: [11.603122, 46.328931], landing: 48, inrun: 1.2, knoll: 2.6, foot: 5, lift: [1.4, 2.4], k: 33, board: PALE, cabin: false },
  { osm: 'way/663138462', top: [11.603343, 46.328877], table: [11.603044, 46.329084], landing: 30, inrun: 1, knoll: 2.2, foot: 3.6, lift: [1, 1.8], k: 19, board: PALE, cabin: false },
  { osm: 'way/663138461', top: [11.603181, 46.329034], table: [11.603031, 46.329115], landing: 26, inrun: 0.9, knoll: 1.8, foot: 3, lift: [0.7, 1.2], k: 10, board: PALE, cabin: false },
];

/** Judges' tower (way/1474711295): the middle of its lower and upper end. */
const TOWER: [number, number][] = [[11.604086, 46.330248], [11.604496, 46.330307]];

/** Mapped floodlight masts by the outrun (nodes 6207504886-89, 6207504906-07), then the ones a rider sees up the slopes in photos. [lon, lat, height] */
const MASTS: [number, number, number][] = [
  [11.602523, 46.330019, 34], [11.603057, 46.330145, 30], [11.603695, 46.330226, 26], [11.604672, 46.330244, 24],
  [11.601832, 46.329758, 34], [11.601624, 46.329542, 34],
];
/** Masts along a jump: [jump index, metres from the start, metres to its right, height]. */
const HILL_MASTS: [number, number, number, number][] = [[1, 40, 16, 16], [1, 125, 19, 18], [1, 190, 24, 20], [2, 45, -12, 14], [2, 110, -15, 16], [2, 80, 14, 16]];

/** Stands round the outrun, each a line along its front row. */
const STANDS: readonly { osm: string; front: readonly [number, number][]; rows: number }[] = [
  { osm: 'way/663138449', front: [[11.60195, 46.329596], [11.601819, 46.329578], [11.601715, 46.329524], [11.601676, 46.329443], [11.601702, 46.329345]], rows: 6 },
  { osm: 'way/663138450', front: [[11.601715, 46.329291], [11.601754, 46.329192], [11.601858, 46.329138], [11.601937, 46.32912]], rows: 8 },
  { osm: 'way/263403528', front: [[11.602093, 46.329102], [11.602275, 46.329075], [11.602432, 46.329048], [11.602523, 46.329021]], rows: 10 },
];

/** Plain buildings of the centre: middle, length, width, height, turn (radians, counter-clockwise from east). */
const HOUSES: { osm: string; at: [number, number]; d: number; w: number; h: number; yaw: number }[] = [
  { osm: 'way/663138448', at: [11.601969, 46.329794], d: 29, w: 4, h: 3.2, yaw: -1.0 },
  { osm: 'way/663138479', at: [11.602796, 46.330109], d: 42, w: 5.5, h: 3.6, yaw: 0 },
  { osm: 'way/663138447', at: [11.60333, 46.330154], d: 11, w: 9.5, h: 6, yaw: 0.35 },
  { osm: 'way/663138451', at: [11.601611, 46.329057], d: 11, w: 26, h: 3, yaw: -0.2 },
];

/** The wooden fences on the grass bank between the river and the outrun: their distance from the stadium's edge line. */
const BANK: [number, number][] = [[11.60143, 46.32935], [11.60153, 46.32966], [11.60176, 46.32995], [11.60212, 46.33021]];

const MATS = 0x74a37c, DECK = 0xd3d8d6, STEEL = 0x8b9196, CONCRETE = 0xb7b3aa, TIMBER = 0x7d5a3c, DARK = 0x2d3134, GLASS = 0x33454f;
const deg = Math.PI / 180;

type V = [number, number, number];

/** Loose triangles, painted and handed to the batch as one piece. */
class Sheet {
  private p: number[] = [];
  tri(a: V, b: V, c: V): void {
    this.p.push(...a, ...b, ...c);
  }
  quad(a: V, b: V, c: V, d: V): void {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }
  /** Seen from both sides. */
  both(a: V, b: V, c: V, d: V): void {
    this.quad(a, b, c, d);
    this.quad(d, c, b, a);
  }
  geom(color: number, seed = 1, jitter = 0.03): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.computeVertexNormals();
    return paint(g, color, { crease: 0, jitter, seed });
  }
}

export interface JumpLine {
  /** Start of the inrun, unit vector down it. */
  x: number;
  z: number;
  ux: number;
  uz: number;
  /** Metres of inrun and of the whole jump. */
  table: number;
  end: number;
}

function project(site: Site): (p: readonly [number, number] | readonly number[]) => { x: number; z: number } {
  const o = site.route.def.track!.origin!;
  return ([lon, lat]) => ({ x: (lon - o.lon) * deg * Math.cos(o.lat * deg) * 6371000, z: -(lat - o.lat) * deg * 6371000 });
}

export function jumpLine(site: Site, j: Jump): JumpLine {
  const at = project(site);
  const a = at(j.top), b = at(j.table);
  const table = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: a.x, z: a.z, ux: (b.x - a.x) / table, uz: (b.z - a.z) / table, table, end: table + j.landing };
}

/** The drawn ground at a point, whichever tile size draws it. */
function drawn(site: Site, x: number, z: number): number {
  const near = Math.max(site.ground(x, z), site.field.groundMesh(x, z, 8).y);
  // From afar a hollow is drawn as a chord over it.
  return Math.min(near + 1.2, Math.max(near, site.field.groundMesh(x, z, 16).y, site.field.groundMesh(x, z, 32).y));
}

/**
 * Height of the inrun's deck every `step` metres from its start: about 35 degrees, then a curve to
 * the 11 degrees of a real take-off, raised as a whole where the slope would come through it.
 */
export function inrunProfile(length: number, start: number, table: number, ground: (s: number) => number, step: number): number[] {
  const n = Math.round(length / step);
  const flat = 0.19, lip = Math.min(6, length * 0.08), bend = length * 0.35;
  const rest = length - lip - bend;
  // Rise = flat·lip + bend·(flat + m)/2 + m·rest.
  const m = Math.max(flat, (start - table - flat * lip - (flat * bend) / 2) / (bend / 2 + rest));
  const out: number[] = [];
  let up = 0;
  for (let k = 0; k <= n; k++) {
    const s = (k * length) / n, d = length - s;
    const c = Math.min(Math.max(0, d - lip), bend);
    const y = table + flat * Math.min(d, lip) + flat * c + ((m - flat) * c * c) / (2 * bend) + m * Math.max(0, d - lip - bend);
    out.push(y);
    up = Math.max(up, ground(s) + 0.7 - y);
  }
  return out.map((y) => y + up);
}

function buildJump(site: Site, j: Jump, seed: number): void {
  const L = jumpLine(site, j);
  const at = (s: number, w: number): [number, number] => [L.x + L.ux * s - L.uz * w, L.z + L.uz * s + L.ux * w];
  const g = (s: number, w: number) => drawn(site, ...at(s, w));
  const v = (s: number, w: number, y: number): V => {
    const [x, z] = at(s, w);
    return [x, y, z];
  };
  const across = (s: number, half: number) => Math.max(...[-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((q) => g(s, q * half)));
  const add = (sheet: Sheet, color: number, mat: MatKind = 'matte', jitter = 0.03) => site.props.addWorld(sheet.geom(color, seed, jitter), mat);

  // The inrun.
  const step = Math.min(6, L.table / 4), n = Math.round(L.table / step), hi = j.inrun;
  const deckY = inrunProfile(L.table, across(0, hi) + j.lift[1], across(L.table, hi) + j.lift[0], (s) => across(s, hi), step);
  const deck = new Sheet(), side = new Sheet(), legs: THREE.BufferGeometry[] = [];
  const rail = hi > 1.4 ? 1 : 0.6, deep = hi > 1.4 ? 0.9 : 0.4;
  for (let k = 0; k < n; k++) {
    const s0 = (k * L.table) / n, s1 = ((k + 1) * L.table) / n, y0 = deckY[k], y1 = deckY[k + 1];
    deck.quad(v(s0, hi, y0), v(s1, hi, y1), v(s1, -hi, y1), v(s0, -hi, y0));
    for (const w of [-hi, hi]) side.both(v(s0, w, y0 - deep), v(s1, w, y1 - deep), v(s1, w, y1 + rail), v(s0, w, y0 + rail));
    side.quad(v(s0, -hi, y0 - deep), v(s1, -hi, y1 - deep), v(s1, hi, y1 - deep), v(s0, hi, y0 - deep));
    if (k % 2 === 0) for (const w of [-hi * 0.75, hi * 0.75]) {
      const low = g(s0, w) - 1.5, top = y0 - deep;
      if (top - low < 2.2) continue;
      const [x, z] = at(s0, w);
      legs.push(new THREE.BoxGeometry(0.5, top - low, 0.5).translate(x, (top + low) / 2, z));
    }
  }
  // The take-off's front, down to the knoll.
  const yT = deckY[n];
  const front = new Sheet();
  front.both(v(L.table, -hi, g(L.table, -hi) - 1.5), v(L.table, hi, g(L.table, hi) - 1.5), v(L.table, hi, yT), v(L.table, -hi, yT));
  add(deck, DECK);
  add(side, 0xb4bbbd, 'matte', 0.05);
  add(front, CONCRETE);
  if (legs.length) site.props.addWorld(paint(merge(legs.map((l) => l.toNonIndexed())), STEEL, { crease: 0 }), 'matte');
  if (j.cabin) {
    // The start house: a box on the same supports, a window band looking down the hill.
    const y = deckY[0], yaw = Math.atan2(-L.uz, L.ux), [cx, cz] = at(-3.2, 0);
    const put = (d: number, h: number, w: number, up: number, along: number, color: number) =>
      site.props.addWorld(paint(new THREE.BoxGeometry(d, h, w).translate(along, up + h / 2, 0).rotateY(yaw).translate(cx, y, cz), color, { crease: 0 }), 'matte');
    const low = g(-3, 0) - 2 - y;
    put(5.5, -low - 0.9, 2.6, low, 0, CONCRETE);
    put(6.4, 4.2, hi * 2 + 2.6, -0.9, 0, 0xdfe3e2);
    put(0.2, 1.3, hi * 2 + 1.6, 1.4, 3.2, GLASS);
    put(7.6, 0.4, hi * 2 + 3.6, 3.3, 0.3, 0x40505c);
  }

  // The landing: mats laid on the slope, level across, boards down both sides.
  const m = Math.round(j.landing / 5);
  const raw: number[] = [], half: number[] = [];
  for (let k = 0; k <= m; k++) {
    const t = k / m;
    half.push(j.knoll + (j.foot - j.knoll) * Math.min(1, t * 1.5));
    raw.push(across(L.table + 0.5 + t * (j.landing - 0.5), half[k]) + 0.4);
  }
  const ys = raw.map((y, k) => Math.max(y, ((raw[k - 1] ?? y) + 2 * y + (raw[k + 1] ?? y)) / 4));
  const mats = new Sheet(), boards = new Sheet(), lines = new Sheet();
  const tall = hi > 1.4 ? 0.8 : 0.4;
  const S = (k: number) => L.table + 0.5 + (k / m) * (j.landing - 0.5);
  for (let k = 0; k < m; k++) {
    const s0 = S(k), s1 = S(k + 1), a = half[k], b = half[k + 1];
    for (let q = -2; q < 2; q++) mats.quad(v(s0, (a * (q + 1)) / 2, ys[k]), v(s1, (b * (q + 1)) / 2, ys[k + 1]), v(s1, (b * q) / 2, ys[k + 1]), v(s0, (a * q) / 2, ys[k]));
    for (const e of [-1, 1]) boards.both(v(s0, e * a, g(s0, e * a) - 1), v(s1, e * b, g(s1, e * b) - 1), v(s1, e * b, ys[k + 1] + tall), v(s0, e * a, ys[k] + tall));
  }
  boards.both(v(L.end, -half[m], g(L.end, -half[m]) - 1), v(L.end, half[m], g(L.end, half[m]) - 1), v(L.end, half[m], ys[m]), v(L.end, -half[m], ys[m]));
  for (const down of hi > 1.4 ? [j.k * 0.72, j.k * 0.84] : []) {
    const k = Math.min(m - 1, Math.floor((down / j.landing) * m)), s0 = S(k) + 1.5, s1 = s0 + 0.7, f = (s: number) => ys[k] + ((ys[k + 1] - ys[k]) * (s - S(k))) / (S(k + 1) - S(k)) + 0.06;
    lines.quad(v(s0, half[k], f(s0)), v(s1, half[k], f(s1)), v(s1, -half[k], f(s1)), v(s0, -half[k], f(s0)));
  }
  add(mats, MATS, 'matte', 0.05);
  add(boards, j.board, 'matte', 0.04);
  if (hi > 1.4) add(lines, 0xb5322c);

  // Nothing else is built or grows on it.
  const yaw = Math.atan2(-L.uz, L.ux);
  const [ix, iz] = at(L.table / 2 - 3, 0), [lx, lz] = at(L.table + j.landing / 2, 0);
  site.occupy(ix, iz, yaw, L.table + 8, hi * 2 + 3, 4);
  site.occupy(lx, lz, yaw, j.landing, j.foot * 2 + 1, 4);
}

/** A mast with a square rack of lamps, turned to the outrun. */
function mast(x: number, y: number, z: number, h: number, yaw: number): [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry] {
  const wide = h > 22 ? 5 : 3, rows = h > 22 ? 3 : 2;
  const seat = (g: THREE.BufferGeometry) => g.rotateY(yaw).translate(x, y, z);
  const rack: THREE.BufferGeometry[] = [], lamps: THREE.BufferGeometry[] = [];
  for (let r = 0; r < rows; r++) {
    rack.push(new THREE.BoxGeometry(0.18, 0.18, wide).translate(0, h - r * 1.1, 0));
    for (let k = 0; k < wide; k++) lamps.push(new THREE.BoxGeometry(0.35, 0.6, 0.65).rotateZ(-0.5).translate(0.3, h + 0.35 - r * 1.1, k - (wide - 1) / 2));
  }
  rack.push(new THREE.BoxGeometry(1.1, 0.12, wide).translate(-0.4, h - rows * 1.1, 0));
  return [seat(new THREE.CylinderGeometry(0.28, h > 22 ? 0.6 : 0.4, h + 2, 7).translate(0, h / 2 - 1, 0)), seat(merge(rack.map((g) => g.toNonIndexed()))), seat(merge(lamps.map((g) => g.toNonIndexed())))];
}

/** Places the stadium; returns the jumps standing (a test counts them). */
export function placeSkiJumps(site: Site): number {
  if (site.route.def.id !== 'san-pellegrino-valles' || !site.route.def.track?.origin) return 0;
  const at = project(site);
  SKI_JUMPS.forEach((j, k) => buildJump(site, j, 31 + k));
  const world = (g: THREE.BufferGeometry, color: number, mat: MatKind = 'matte') => site.props.addWorld(paint(g, color, { crease: 0, jitter: 0.02 }), mat);

  // The judges' tower: rooms stepping up the slope beside the big hills, a tall block at the foot.
  {
    const a = at(TOWER[0]), b = at(TOWER[1]);
    const len = Math.hypot(b.x - a.x, b.z - a.z), yaw = Math.atan2(-(b.z - a.z), b.x - a.x);
    const wood: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [], roof: THREE.BufferGeometry[] = [], pale: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 4; k++) {
      const t = (k + 0.5) / 4, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = site.ground(x, z), h = k === 0 ? 20 : 7.5;
      const seat = (g: THREE.BufferGeometry) => g.rotateY(yaw).translate(x, y, z).toNonIndexed();
      const d = len / 4;
      (k === 0 ? pale : wood).push(seat(new THREE.BoxGeometry(d, h + 5, 6.6).translate(0, (h - 5) / 2, 0)));
      roof.push(seat(new THREE.BoxGeometry(d + 0.8, 0.35, 7.6).translate(0, h + 0.17, 0)));
      for (let y0 = h - 2.6; y0 > (k === 0 ? 6 : 4); y0 -= 3.4) for (const e of [-1, 1]) glass.push(seat(new THREE.BoxGeometry(d - 1.4, 1.5, 0.1).translate(0, y0 + 0.75, e * 3.33)));
      if (k === 0) for (let y0 = h - 2.6; y0 > 6; y0 -= 3.4) glass.push(seat(new THREE.BoxGeometry(0.1, 1.5, 5.2).translate(-d / 2 - 0.03, y0 + 0.75, 0)));
      if (k === 0) site.solid(x, z, yaw, d, 6.6, y, h);
    }
    world(merge(wood), 0x6d4a33);
    world(merge(pale), 0xcfccc2);
    world(merge(roof), 0x4a5054);
    world(merge(glass), GLASS);
    site.occupy((a.x + b.x) / 2, (a.z + b.z) / 2, yaw, len, 8, 2);
  }

  const run = at([11.6023, 46.3295]);
  for (const s of STANDS) {
    const line = s.front.map(at);
    const rows = new Sheet();
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i], b = line[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
      const nx = (b.z - a.z) / l, nz = -(b.x - a.x) / l;
      // They climb away from the middle of the outrun.
      const e = Math.hypot(a.x + nx * 8 - run.x, a.z + nz * 8 - run.z) > Math.hypot(a.x - run.x, a.z - run.z) ? 1 : -1;
      const p = (q: { x: number; z: number }, out: number, y: number): V => [q.x + nx * e * out, y, q.z + nz * e * out];
      const g = (out: number) => Math.max(...[a, b].map((q) => drawn(site, q.x + nx * e * out, q.z + nz * e * out)));
      // Each row 45 cm up, or on the bank where that is steeper.
      let y = g(0) - 2;
      for (let r = 0; r < s.rows; r++) {
        const top = Math.max(r ? y + 0.45 : g(0) + 0.45, g((r + 1) * 0.85) + 0.15);
        rows.both(p(a, r * 0.85, y), p(b, r * 0.85, y), p(b, r * 0.85, top), p(a, r * 0.85, top));
        rows.both(p(a, r * 0.85, top), p(b, r * 0.85, top), p(b, (r + 1) * 0.85, top), p(a, (r + 1) * 0.85, top));
        for (const q of [a, b]) rows.both(p(q, r * 0.85, top - 6), p(q, (r + 1) * 0.85, top - 6), p(q, (r + 1) * 0.85, top), p(q, r * 0.85, top));
        y = top;
      }
      rows.both(p(a, s.rows * 0.85, y - 6), p(b, s.rows * 0.85, y - 6), p(b, s.rows * 0.85, y + 1), p(a, s.rows * 0.85, y + 1));
      site.occupy((a.x + b.x) / 2 + nx * e * 2.5, (a.z + b.z) / 2 + nz * e * 2.5, Math.atan2(-(b.z - a.z), b.x - a.x), l, 5, 1);
    }
    site.props.addWorld(rows.geom(CONCRETE, 5), 'matte');
  }

  for (const h of HOUSES) {
    const p = at(h.at), y = site.ground(p.x, p.z);
    const seat = (g: THREE.BufferGeometry) => g.rotateY(h.yaw).translate(p.x, y, p.z);
    world(seat(new THREE.BoxGeometry(h.d, h.h + 4, h.w).translate(0, (h.h - 4) / 2, 0)), 0xd9d3c4);
    world(seat(new THREE.BoxGeometry(h.d + 1.2, 0.35, h.w + 1.6).translate(0, h.h + 0.17, 0)), 0x6b4b36);
    for (const e of [-1, 1]) world(seat(new THREE.BoxGeometry(h.d - 2, 1.2, 0.1).translate(0, h.h - 1.4, e * (h.w / 2 + 0.03))), DARK);
    site.occupy(p.x, p.z, h.yaw, h.d, h.w, 2);
    site.solid(p.x, p.z, h.yaw, h.d, h.w, y, h.h);
  }

  // Masts, all looking at the outrun.
  const mid = at([11.6031, 46.32975]);
  const poles: THREE.BufferGeometry[] = [], racks: THREE.BufferGeometry[] = [], lamps: THREE.BufferGeometry[] = [];
  const spots = MASTS.map(([lon, lat, h]) => ({ ...at([lon, lat]), h }));
  for (const [k, s, w, h] of HILL_MASTS) {
    const L = jumpLine(site, SKI_JUMPS[k]);
    spots.push({ x: L.x + L.ux * s - L.uz * w, z: L.z + L.uz * s + L.ux * w, h });
  }
  for (const s of spots) {
    const [p, r, l] = mast(s.x, site.ground(s.x, s.z), s.z, s.h, Math.atan2(-(mid.z - s.z), mid.x - s.x));
    poles.push(p.toNonIndexed());
    racks.push(r);
    lamps.push(l);
    site.occupy(s.x, s.z, 0, 1.5, 1.5, 1.5);
  }
  world(merge(poles), 0xa7adb1);
  world(merge(racks), STEEL);
  world(merge(lamps), 0xe8edee);

  // Two wooden fences along the grass bank toward the road.
  const wood: THREE.BufferGeometry[] = [];
  const line = BANK.map(at);
  for (const back of [0, 9]) for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / l, uz = (b.z - a.z) / l;
    const n = Math.max(1, Math.round(l / 2.5));
    const p = (k: number) => {
      const x = a.x + ux * ((k * l) / n) - uz * back, z = a.z + uz * ((k * l) / n) + ux * back;
      return new THREE.Vector3(x, drawn(site, x, z), z);
    };
    for (let k = 0; k < n; k++) {
      const q = p(k), r = p(k + 1);
      if (site.field.overWater(q.x, q.z) || site.field.overWater(r.x, r.z) || !site.free(q.x, q.z, 0, 1, 1)) continue;
      wood.push(new THREE.BoxGeometry(0.16, 1.5, 0.16).translate(q.x, q.y + 0.45, q.z).toNonIndexed());
      for (const up of [0.55, 1.0]) {
        const d = r.clone().sub(q);
        const bar = new THREE.BoxGeometry(d.length(), 0.14, 0.06);
        bar.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.clone().normalize()));
        wood.push(bar.translate((q.x + r.x) / 2, (q.y + r.y) / 2 + up, (q.z + r.z) / 2).toNonIndexed());
      }
    }
  }
  if (wood.length) world(merge(wood), TIMBER);
  return SKI_JUMPS.length;
}
