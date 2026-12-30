import * as THREE from 'three';
import { mulberry32 } from '../util/math';
import { chalet, Sheets } from './chalets';
import { placement } from './geometry';
import type { MatKind } from './materials';
import { gardenTree } from './props';
import { EDGE, type Site } from './site';
import { textTexture } from './textures';

/**
 * What stands beside Alpe d'Huez and nowhere else (first ride, Dec 2026): the inn and the church of
 * La Garde, Saint-Ferréol with its walled graveyard, the gondola hall over the road, and in the old
 * village the covered passage under a square on stilts with the Maison de l'Alpe behind it.
 * Places and sizes are the outlines of IGN BD TOPO and OpenStreetMap (metres from the track's origin,
 * x east, z south); shapes and colours follow street-level photographs. No make or sponsor is shown.
 */

const STONE = 0x9c9384;
const STONE_LIGHT = 0xb9ad97;
const COPING = 0xa7a196;
const SLATE = 0x565b61;
const TIMBER = 0x7a4c2c;
const TIMBER_DARK = 0x4a3021;
const BOARDS = 0xb57a35;
const RENDER = 0xece5d6;
const CONCRETE = 0xa39e94;
const STEEL = 0xe9e9e4;
const PANE = 0x33404a;
const PAVING = 0x8f8b85;

type P3 = [number, number, number];

/** Coloured blocks in local axes (x to the viewer's right, y up, z toward the viewer), through `map` into place. */
class Kit {
  readonly sheets: Sheets;
  constructor(seed: number, readonly map: (x: number, y: number, z: number) => number[] = (x, y, z) => [x, y, z]) {
    this.sheets = new Sheets(mulberry32(seed));
  }
  quad(mat: MatKind, color: number, jitter: number, a: P3, b: P3, c: P3, d: P3): void {
    this.sheets.quad(mat, color, jitter, this.map(...a), this.map(...b), this.map(...c), this.map(...d));
  }
  /** A cross-section (x, y), counter-clockwise seen from +z, drawn out from z0 to z1. */
  prism(mat: MatKind, color: number, jitter: number, pts: [number, number][], z0: number, z1: number): void {
    const n = pts.length;
    for (let i = 1; i + 1 < n; i += 2) {
      const a = pts[0], b = pts[i], c = pts[i + 1], d = pts[Math.min(i + 2, n - 1)];
      this.quad(mat, color, jitter, [...a, z1], [...b, z1], [...c, z1], [...d, z1]);
      this.quad(mat, color, jitter, [...d, z0], [...c, z0], [...b, z0], [...a, z0]);
    }
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      this.quad(mat, color, jitter, [...a, z0], [...b, z0], [...b, z1], [...a, z1]);
    }
  }
  /** A block, cut every `step` metres along x so it follows a bend. */
  box(mat: MatKind, color: number, jitter: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, step = Infinity): void {
    const n = Math.max(1, Math.ceil((x1 - x0) / step));
    for (let i = 0; i < n; i++) {
      const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n;
      this.prism(mat, color, jitter, [[a, y0], [b, y0], [b, y1], [a, y1]], z0, z1);
    }
  }
  /** A window in the wall at z, facing +z. */
  pane(x0: number, x1: number, y0: number, y1: number, z: number, frame = TIMBER_DARK, glass = PANE): void {
    this.box('matte', frame, 0.02, x0 - 0.12, x1 + 0.12, y0 - 0.12, y1 + 0.12, z, z + 0.05);
    this.box('glass', glass, 0.02, x0, x1, y0, y1, z, z + 0.09);
  }
  /** Posts, a rail and boards along x at depth z. */
  balustrade(x0: number, x1: number, y: number, z: number, color = TIMBER, every = 0.42): void {
    this.box('matte', color, 0.04, x0, x1, y + 0.92, y + 1.05, z - 0.07, z + 0.07, 4);
    this.box('matte', color, 0.04, x0, x1, y + 0.08, y + 0.18, z - 0.05, z + 0.05, 4);
    const n = Math.max(1, Math.round((x1 - x0) / every));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      const h = i % 5 === 0 ? 0.09 : 0.13;
      this.box('matte', color, 0.09, x - h, x + h, y + (i % 5 === 0 ? 0 : 0.14), y + 0.94, z - 0.03, z + 0.03);
    }
  }
}

interface Front {
  x0: number; x1: number;
  /** Where the ridge is along x, its height, and the eaves left and right. */
  ridge: number; top: number; left: number; right: number;
  /** Back and front. */
  z0: number; z1: number;
  foot: number;
  over: number;
}
const roofAt = (f: Front, x: number): number =>
  x < f.ridge ? f.left + ((f.top - f.left) * (x - f.x0)) / (f.ridge - f.x0) : f.top + ((f.right - f.top) * (x - f.ridge)) / (f.x1 - f.ridge);

/** A house with its gable to the viewer: walls in upright boards of `wall(x)`'s colour and a two-sided roof. */
function gabled(k: Kit, f: Front, wall: (x: number) => number, roof: number, board = 1.3): void {
  const n = Math.max(2, Math.round((f.x1 - f.x0) / board));
  const cuts = [...Array(n + 1)].map((_, i) => f.x0 + ((f.x1 - f.x0) * i) / n).concat(f.ridge).sort((a, b) => a - b);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i], b = cuts[i + 1];
    if (b - a < 0.01) continue;
    k.prism('matte', wall((a + b) / 2), 0.07, [[a, f.foot], [b, f.foot], [b, roofAt(f, b)], [a, roofAt(f, a)]], f.z0, f.z1);
  }
  const slopeL = (f.top - f.left) / (f.ridge - f.x0), slopeR = (f.top - f.right) / (f.x1 - f.ridge);
  const eaveL: [number, number] = [f.x0 - f.over, f.left - slopeL * f.over], eaveR: [number, number] = [f.x1 + f.over, f.right - slopeR * f.over];
  const z0 = f.z0 - 0.5, z1 = f.z1 + f.over;
  const T = 0.38;
  k.prism('rough', roof, 0.05, [eaveL, [f.ridge, f.top], [f.ridge, f.top + T], [eaveL[0], eaveL[1] + T]], z0, z1);
  k.prism('rough', roof, 0.05, [[f.ridge, f.top], eaveR, [eaveR[0], eaveR[1] + T], [f.ridge, f.top + T]], z0, z1);
  // The barge board along the front edge.
  k.prism('matte', TIMBER_DARK, 0.03, [[eaveL[0], eaveL[1] - 0.12], [f.ridge, f.top - 0.12], [f.ridge, f.top + T], [eaveL[0], eaveL[1] + T]], z1, z1 + 0.1);
  k.prism('matte', TIMBER_DARK, 0.03, [[f.ridge, f.top - 0.12], [eaveR[0], eaveR[1] - 0.12], [eaveR[0], eaveR[1] + T], [f.ridge, f.top + T]], z1, z1 + 0.1);
}

/** Four faces up to a point. */
function spire(k: Kit, color: number, x: number, z: number, half: number, y: number, h: number): void {
  const c: P3[] = [[x - half, y, z + half], [x + half, y, z + half], [x + half, y, z - half], [x - half, y, z - half]];
  for (let i = 0; i < 4; i++) k.quad('rough', color, 0.06, c[i], c[(i + 1) % 4], [x, y + h, z], [x, y + h, z]);
}

function sign(site: Site, name: string, text: string, x: number, y: number, z: number, yaw: number, w: number, h: number, bg: string, ink: string): void {
  const map = textTexture([{ text, size: 88, color: ink, weight: '700' }], bg, 1024, Math.round((1024 * h) / w));
  const side = new THREE.MeshStandardMaterial({ color: bg, roughness: 0.8 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.1), [side, side, side, side, new THREE.MeshStandardMaterial({ map, roughness: 0.8 }), side]);
  mesh.position.set(x, y, z);
  mesh.rotation.y = yaw;
  mesh.castShadow = true;
  mesh.name = name;
  site.props.group.add(mesh);
}

/** The lowest and highest ground under a rectangle. */
function groundUnder(site: Site, x: number, z: number, yaw: number, l: number, w: number): [number, number] {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  let low = Infinity, high = -Infinity;
  for (let a = -4; a <= 4; a++) {
    for (let b = -2; b <= 2; b++) {
      const u = (a / 8) * l, v = (b / 4) * w, y = site.ground(x + c * u + s * v, z - s * u + c * v);
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
  }
  return [low, high];
}

/** The ground lowered to `y` over a rectangle: `along` its first axis, half sizes, and the bank round it. */
function shelf(site: Site, x: number, z: number, yaw: number, l: number, w: number, y: number, blend: number): void {
  const had = site.field.padData();
  const all = new Float32Array(had.length + 12);
  all.set(had);
  all.set([Math.cos(yaw), -Math.sin(yaw), Math.sin(yaw), Math.cos(yaw), x, z, -l / 2, l / 2, -w / 2, w / 2, y, blend], had.length);
  site.field.setPads(all);
}

/** A building: drawn, its place taken, solid for the camera. */
function stand(site: Site, k: Kit, x: number, y: number, z: number, yaw: number, l: number, w: number, h: number): void {
  site.props.place(k.sheets.prepared(), placement(x, y, z, yaw));
  site.occupy(x, z, yaw, l, w, 2.5);
  site.solid(x, z, yaw, l, w, y, h);
}

/** Yaw that turns a model's front (+z) the way (nx, nz). */
const toward = (nx: number, nz: number): number => Math.atan2(nx, nz);

// ------------------------------------------------------------------------------- La Garde, 3.24-3.29 km

export const LA_GARDE = {
  inn: { x: -599.65, z: 1207.45, l: 23.2, w: 13.2, yaw: toward(-0.939, -0.345) },
  church: { x: -620.7, z: 1237.8, l: 24, w: 8, yaw: Math.atan2(0.246, 0.969) },
};

function placeLaGarde(site: Site): void {
  const { inn, church } = LA_GARDE;
  const floor = site.route.elevationAt(3260) - 0.6;
  shelf(site, inn.x, inn.z, inn.yaw, inn.l + 4, inn.w + 14, floor - 0.05, 5);
  // The inn: its long low gable to the road, timber floors with balconies on the left, render on the right.
  const k = new Kit(41);
  const f: Front = { x0: -11.6, x1: 11.6, ridge: -3.4, top: 11.6, left: 8.9, right: 7.4, z0: -6.6, z1: 6.6, foot: -7, over: 1.5 };
  gabled(k, f, (x) => (x < 2.6 ? 0x9a5b35 : RENDER), SLATE);
  k.box('rough', STONE, 0.08, -11.75, 11.75, -7, 0.7, -6.75, 6.75, 1.6);
  k.box('matte', RENDER, 0.02, -11.68, 2.6, 0.7, 2.95, 6.5, 6.7);
  // The top floor stands back behind posts under the gable.
  for (let x = -11; x <= 2.4; x += 2.2) k.box('matte', TIMBER_DARK, 0.04, x - 0.1, x + 0.1, 3, roofAt(f, x), 7.7, 7.9);
  for (const y of [3, 5.8]) {
    k.box('matte', TIMBER_DARK, 0.04, -11.6, 2.6, y - 0.18, y, 6.6, 8);
    k.balustrade(-11.6, 2.6, y, 7.95);
  }
  k.box('matte', TIMBER_DARK, 0.04, 2.6, 9.6, 2.82, 3, 6.6, 7.7);
  k.balustrade(2.6, 9.6, 3, 7.65);
  for (let x = -10; x < 2; x += 2.9) for (const y of [3.3, 6.1]) k.pane(x - 0.6, x + 0.6, y, y + 1.9, 6.62);
  for (const x of [4.4, 7.2, 9.9]) { k.pane(x - 0.5, x + 0.5, 3.8, 5.2, 6.62); k.pane(x - 0.5, x + 0.5, 1, 2.3, 6.77); }
  for (const x of [-10, -7.4, -4.8, 0.6]) k.pane(x - 0.85, x + 0.85, 0.95, 2.4, 6.77);
  k.pane(-2.7, -1.5, 0.05, 2.3, 6.77, TIMBER_DARK, 0x6a4024);
  for (const x of [-8, 0, 8]) k.box('matte', RENDER, 0.03, x === 0 ? 5.2 : x - 0.4, x === 0 ? 6 : x + 0.4, 8, x === 0 ? 11 : 10.9, -3.4, -2.6);
  // The terrace: paving, an awning, tables under parasols.
  k.box('rough', STONE, 0.14, -12, 10, -4, -0.02, 6.6, 13.2, 1.5);
  k.box('rough', PAVING, 0.04, -12.1, 10.1, -0.02, 0.06, 6.6, 13.3);
  k.quad('cloth', 0xb23b2e, 0.03, [-11, 2.35, 9.6], [-3.4, 2.35, 9.6], [-3.4, 2.85, 6.7], [-11, 2.85, 6.7]);
  k.quad('cloth', 0xb23b2e, 0.03, [-11, 2.85, 6.7], [-3.4, 2.85, 6.7], [-3.4, 2.35, 9.6], [-11, 2.35, 9.6]);
  for (const [x, z] of [[-9.6, 11], [-6, 11.4], [-2.2, 11], [1.6, 11.3], [5.2, 10.8]]) {
    k.box('matte', 0xe8e4da, 0.02, x - 0.55, x + 0.55, 0.72, 0.78, z - 0.55, z + 0.55);
    k.box('metal', 0x555555, 0, x - 0.04, x + 0.04, 0, 2.4, z - 0.04, z + 0.04);
    const c: P3[] = [[x - 1.3, 2.1, z + 1.3], [x + 1.3, 2.1, z + 1.3], [x + 1.3, 2.1, z - 1.3], [x - 1.3, 2.1, z - 1.3]];
    for (let i = 0; i < 4; i++) {
      k.quad('cloth', 0xd9c9a4, 0.03, c[i], c[(i + 1) % 4], [x, 2.6, z], [x, 2.6, z]);
      k.quad('cloth', 0xb9a985, 0.03, [x, 2.6, z], c[(i + 1) % 4], c[i], c[i]);
    }
    for (const [dx, dz] of [[-0.95, 0], [0.95, 0], [0, 0.95]]) k.box('matte', TIMBER, 0.05, x + dx - 0.2, x + dx + 0.2, 0.02, 0.48, z + dz - 0.2, z + dz + 0.2);
  }
  stand(site, k, inn.x, floor, inn.z, inn.yaw, inn.l, inn.w, 12);
  const n = [Math.sin(inn.yaw), Math.cos(inn.yaw)], r = [Math.cos(inn.yaw), -Math.sin(inn.yaw)];
  site.occupy(inn.x + n[0] * 10, inn.z + n[1] * 10, inn.yaw, 22, 7, 1);
  sign(site, 'alpe-inn-sign', 'AUBERGE  ·  RESTAURANT', inn.x + n[0] * 8.05 - r[0] * 4.5, floor + 2.62, inn.z + n[1] * 8.05 - r[1] * 4.5, inn.yaw, 7.4, 0.62, '#5a3420', '#f3e6c8');

  // Saint-Pierre: a stone nave along the slope, its tower with a pointed spire on the road's side.
  const c = new Kit(42);
  const base = site.route.elevationAt(3236) - 0.4;
  shelf(site, church.x, church.z, church.yaw, church.l + 3, church.w + 8, base - 0.05, 4);
  c.box('rough', STONE_LIGHT, 0.09, -12, 12, -7, 6.4, -4, 4, 2);
  for (const s of [-1, 1]) {
    c.quad('rough', SLATE, 0.05, [-12.5, 6.2, 4.5], [12.5, 6.2, 4.5], [12.5, 9.6, 0], [-12.5, 9.6, 0]);
    c.quad('rough', SLATE, 0.05, [12.5, 6.2, -4.5], [-12.5, 6.2, -4.5], [-12.5, 9.6, 0], [12.5, 9.6, 0]);
    c.quad('rough', STONE_LIGHT, 0.05, [s * 12, 6.4, s * 4], [s * 12, 6.4, -s * 4], [s * 12, 9.45, 0], [s * 12, 9.45, 0]);
  }
  for (const x of [-9, -5.4, 4.4, 8.4]) { c.pane(x - 0.45, x + 0.45, 2.4, 4.9, 4.01, STONE); }
  // Turned about: the far wall is z = -4, the road's side. The tower stands there.
  const tz = -5.6, tx = -1.5;
  c.box('rough', STONE, 0.09, tx - 2.4, tx + 2.4, -7, 12.4, tz - 2.4, tz + 2.4);
  for (const y of [4.6, 8.6, 12.2]) c.box('rough', STONE_LIGHT, 0.04, tx - 2.6, tx + 2.6, y, y + 0.3, tz - 2.6, tz + 2.6);
  for (const s of [-0.95, 0.95]) {
    c.box('matte', 0x2b2622, 0, tx + s - 0.5, tx + s + 0.5, 9.4, 11.6, tz - 2.45, tz + 2.45);
    c.box('matte', 0x2b2622, 0, tx - 2.45, tx + 2.45, 9.4, 11.6, tz + s - 0.5, tz + s + 0.5);
  }
  c.box('matte', TIMBER_DARK, 0.03, tx - 0.8, tx + 0.8, 0, 2.7, tz - 2.5, tz - 2.3);
  spire(c, SLATE, tx, tz, 2.7, 12.5, 8.2);
  c.box('metal', 0x3b3a38, 0, tx - 0.06, tx + 0.06, 20.4, 22, tz - 0.06, tz + 0.06);
  c.box('metal', 0x3b3a38, 0, tx - 0.45, tx + 0.45, 21.2, 21.32, tz - 0.06, tz + 0.06);
  stand(site, c, church.x, base, church.z, church.yaw, church.l, church.w, 10);
  site.occupy(church.x + Math.cos(church.yaw) * tx + Math.sin(church.yaw) * tz, church.z - Math.sin(church.yaw) * tx + Math.cos(church.yaw) * tz, church.yaw, 5, 5, 2);
  // The big tree between them.
  const t = { x: -622, z: 1217.5 };
  site.props.place(gardenTree(1), placement(t.x, site.ground(t.x, t.z), t.z, 0.7, 1.5));
  site.occupy(t.x, t.z, 0, 3, 3, 0);
}

// --------------------------------------------------------------------- Saint-Ferréol, 8.16-8.25 km, left

/** The graveyard's wall as it is mapped, with the notch the gate stands in. */
export const GRAVEYARD: [number, number][] = [
  [84, 107.1], [93.4, 106], [91.9, 101.3], [94.6, 100.5], [95.9, 104.9], [101.6, 102.1], [103.4, 98.9], [101.1, 81.5], [99.6, 75], [104.8, 68.8], [107, 61.5],
  [99.5, 53.9], [88, 51.5], [75, 54], [72, 60], [73.7, 69.7], [71.8, 83.6], [76.5, 98],
];
const YARD = { x: 90, z: 80 };

export function inYard(x: number, z: number, margin = 0): boolean {
  let inside = false;
  for (let i = 0, j = GRAVEYARD.length - 1; i < GRAVEYARD.length; j = i++) {
    const [ax, az] = GRAVEYARD[i], [bx, bz] = GRAVEYARD[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
    const l2 = (bx - ax) ** 2 + (bz - az) ** 2;
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2));
    if (Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z) < margin) return false;
  }
  return inside;
}

function placeSaintFerreol(site: Site): void {
  const level = site.route.elevationAt(8212) - 0.6;
  shelf(site, 88, 79, 0, 28, 44, level - 0.25, 3);
  const k = new Kit(43, (x, y, z) => [x - YARD.x, y, z - YARD.z]);
  // The grass inside, level, and the wall round it: high over the lower bend, low by the upper road.
  const shape = new THREE.Shape(GRAVEYARD.map(([x, z]) => new THREE.Vector2(x, z)));
  const cap = new THREE.ShapeGeometry(shape);
  const at = cap.getAttribute('position'), index = cap.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((q): P3 => [at.getX(index.getX(i + q)), 0, at.getY(index.getX(i + q))]);
    const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0;
    k.quad('ground', 0x7f9a4c, 0.03, ...(up ? [a, b, c, c] : [a, c, b, b]) as [P3, P3, P3, P3]);
  }
  cap.dispose();
  const ground = (x: number, z: number) => site.ground(x, z) - level;
  const top = (x: number, z: number) => Math.min(3, Math.max(0.95, ground(x, z) + 1.7));
  GRAVEYARD.forEach(([ax, az], i) => {
    const [bx, bz] = GRAVEYARD[(i + 1) % GRAVEYARD.length];
    if (i === 2) return; // the gate
    const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
    const n = Math.max(1, Math.round(len / 1.2));
    // Inward: the outline runs clockwise seen from above.
    const [ix, iz] = inYard((ax + bx) / 2 + uz * 0.4, (az + bz) / 2 - ux * 0.4) ? [uz, -ux] : [-uz, ux];
    for (let j = 0; j < n; j++) {
      const p = [j, j + 1].map((q) => {
        const x = ax + ux * len * (q / n), z = az + uz * len * (q / n);
        return { x, z, lo: Math.min(ground(x, z), -0.4) - 1.5, hi: top(x, z) };
      });
      const flip = ix * uz - iz * ux > 0;
      const face = (off: number, turn: boolean, courses: number) => {
        const [a, b] = turn ? [p[1], p[0]] : p;
        for (let c = 0; c < courses; c++) {
          const y = (q: typeof a, t: number): P3 => [q.x + ix * off, q.lo + (q.hi - q.lo) * t, q.z + iz * off];
          k.quad('rough', STONE_LIGHT, 0.14, y(a, c / courses), y(b, c / courses), y(b, (c + 1) / courses), y(a, (c + 1) / courses));
        }
      };
      face(0, !flip, Math.max(2, Math.round((p[0].hi - p[0].lo) / 0.55)));
      face(0.5, flip, 2);
      // The grass bank the wall stands in where the slope drops to the lower bend: no bare foot.
      const bank = (q: (typeof p)[0], out: number): P3 => {
        const x = q.x - ix * out, z = q.z - iz * out, g = ground(x, z);
        return [x, out ? g - 0.15 : Math.max(g + 0.02, -2.3), z];
      };
      if (ground(p[0].x, p[0].z) < -2.6 && ground(p[1].x, p[1].z) < -2.6) {
        const [a, b] = flip ? [p[1], p[0]] : p;
        k.quad('ground', 0x7f9a4c, 0.04, bank(a, 4.4), bank(b, 4.4), bank(b, 0), bank(a, 0));
      }
      const over = (q: (typeof p)[0], off: number, y: number): P3 => [q.x + ix * off, q.hi + y, q.z + iz * off];
      const [a, b] = flip ? [p[1], p[0]] : p;
      k.quad('rough', COPING, 0.05, over(a, -0.08, 0.12), over(b, -0.08, 0.12), over(b, 0.58, 0.12), over(a, 0.58, 0.12));
      k.quad('rough', COPING, 0.05, over(a, -0.08, -0.04), over(b, -0.08, -0.04), over(b, -0.08, 0.12), over(a, -0.08, 0.12));
      k.quad('rough', COPING, 0.05, over(b, 0.58, -0.04), over(a, 0.58, -0.04), over(a, 0.58, 0.12), over(b, 0.58, 0.12));
    }
  });
  // Steps up to the iron gate.
  const low = ground(94.7, 106.2);
  const steps = Math.max(1, Math.ceil(-low / 0.3));
  for (let i = 0; i < steps; i++) k.box('rough', COPING, 0.06, 92.6 + (i * 1.3) / steps, 94.7 + (i * 1.1) / steps, low - 1, (low * i) / steps, 101 + (i * 5) / steps, 101 + ((i + 1) * 5) / steps);
  for (let x = 92.1; x < 94.6; x += 0.25) k.box('metal', 0x2d2d2f, 0, x - 0.025, x + 0.025, 0, 1.5, 100.9, 100.95);
  for (const y of [0.15, 1.35]) k.box('metal', 0x2d2d2f, 0, 91.9, 94.6, y, y + 0.07, 100.88, 100.97);

  // The church: small nave with the door in its gable, the tower behind it, a stone spire with four pinnacles.
  const nave: Front = { x0: 89.2, x1: 95.5, ridge: 92.35, top: 6.1, left: 3.7, right: 3.7, z0: 77.4, z1: 86, foot: -1, over: 0.35 };
  gabled(k, nave, () => STONE_LIGHT, SLATE, 1.1);
  k.box('matte', TIMBER_DARK, 0.02, 91.6, 93.1, 0, 2.3, 86, 86.06);
  k.box('rough', COPING, 0.04, 91.35, 93.35, 2.3, 2.6, 86, 86.1);
  k.box('glass', PANE, 0, 92.1, 92.6, 3.5, 4.5, 86, 86.06);
  k.box('rough', COPING, 0, 92.28, 92.42, 6.4, 7.5, 86, 86.14);
  k.box('rough', COPING, 0, 91.98, 92.72, 6.95, 7.09, 86, 86.14);
  for (const z of [79.5, 82, 84.4]) for (const x of [89.12, 95.5]) k.box('glass', PANE, 0, x, x + 0.08, 1.9, 3, z - 0.22, z + 0.22);
  k.prism('rough', STONE, 0.08, [[86.4, -1], [89.2, -1], [89.2, 3.1], [86.4, 2.3]], 75, 79.4);
  k.prism('rough', SLATE, 0.05, [[86.1, 2.3], [89.2, 3.15], [89.2, 3.4], [86.1, 2.55]], 74.8, 79.6);
  const cx = 92.35, cz = 75.2, h = 2.25;
  k.box('rough', STONE_LIGHT, 0.09, cx - h, cx + h, -1, 3.4, cz - h, cz + h);
  k.box('rough', STONE_LIGHT, 0.09, cx - h, cx + h, 3.4, 6.6, cz - h, cz + h);
  k.box('rough', STONE_LIGHT, 0.09, cx - h, cx + h, 6.6, 9.6, cz - h, cz + h);
  for (const y of [6.5, 9.5]) k.box('rough', COPING, 0.04, cx - h - 0.18, cx + h + 0.18, y, y + 0.28, cz - h - 0.18, cz + h + 0.18);
  for (const s of [-0.85, 0.85]) {
    // Twin arched openings under a frieze, on all four faces.
    for (const [w, y0, y1] of [[0.45, 7.1, 8.5], [0.28, 8.5, 8.8]]) {
      k.box('matte', 0x2a2521, 0, cx + s - w, cx + s + w, y0, y1, cz - h - 0.04, cz + h + 0.04);
      k.box('matte', 0x2a2521, 0, cx - h - 0.04, cx + h + 0.04, y0, y1, cz + s - w, cz + s + w);
    }
    for (const t of [-0.85, 0.85]) spire(k, STONE, cx + s * 2.1, cz + t * 2.1, 0.5, 9.75, 1.9);
  }
  spire(k, STONE_LIGHT, cx, cz, 1.95, 9.75, 6.4);

  // The graves in rows, on both sides of the church.
  const rng = mulberry32(8221);
  let graves = 0;
  for (let z = 56; z < 104; z += 3) {
    for (let x = 73; x < 106; x += 1.9) {
      if (!inYard(x, z, 1.7) || (x > 84.8 && x < 97 && z > 71 && z < 88) || (x > 91 && x < 95.6 && z >= 86) || rng() < 0.16) continue;
      const stone = [0x8d8d8b, 0xb8b4ab, 0x6f6e70, 0xa59a8a][Math.floor(rng() * 4)];
      k.box('rough', stone, 0.08, x - 0.45, x + 0.45, 0, 0.26, z - 1, z + 1);
      const hh = 0.8 + rng() * 0.5;
      if (rng() < 0.4) {
        k.box('rough', stone, 0.05, x - 0.08, x + 0.08, 0.26, hh + 0.55, z - 1, z - 0.84);
        k.box('rough', stone, 0.05, x - 0.34, x + 0.34, hh, hh + 0.16, z - 1, z - 0.84);
      } else {
        k.prism('rough', stone, 0.05, [[x - 0.42, 0.26], [x + 0.42, 0.26], [x + 0.42, hh], [x, hh + 0.2], [x - 0.42, hh]], z - 1.02, z - 0.84);
      }
      if (rng() < 0.45) k.box('foliage', [0xc23b4a, 0xd9a03a, 0xb85fa0][Math.floor(rng() * 3)], 0.1, x - 0.2, x + 0.2, 0.26, 0.5, z - 0.6, z - 0.25);
      graves++;
    }
  }
  void graves;
  site.props.place(k.sheets.prepared(), placement(YARD.x, level, YARD.z));
  site.occupy(88, 79, 0, 32, 54, 3);
  site.solid(92.35, 81.6, 0, 6.3, 9, level, 6);
  site.solid(cx, cz, 0, 4.5, 4.5, level, 16);
  // Flower boxes and the flagpole on the grass by the hairpin.
  const g = new Kit(44);
  for (const [x, z] of [[90.6, 109], [97.2, 107.6]]) {
    const y = site.ground(x, z);
    g.box('matte', TIMBER, 0.05, x - 0.9, x + 0.9, y - 0.2, y + 0.5, z - 0.35, z + 0.35);
    g.box('foliage', 0x5f8a3c, 0.08, x - 0.85, x + 0.85, y + 0.5, y + 0.72, z - 0.3, z + 0.3);
    for (let i = 0; i < 6; i++) g.box('foliage', i % 2 ? 0xd9403a : 0xe0a02f, 0.08, x - 0.8 + i * 0.28, x - 0.62 + i * 0.28, y + 0.7, y + 0.9, z - 0.2, z + 0.2);
  }
  const fy = site.ground(99, 107);
  g.box('metal', STEEL, 0, 98.95, 99.05, fy, fy + 8, 106.95, 107.05);
  [0x2a4b9b, 0xf2f2ee, 0xc4313a].forEach((c, i) => g.box('cloth', c, 0, 99.05 + i * 0.6, 99.65 + i * 0.6, fy + 6.5, fy + 7.8, 106.98, 107.02));
  site.props.place(g.sheets.prepared(), placement(0, 0, 0));
}

// ------------------------------------------------------------------------ the gondola hall, 10.81-10.83 km

/** Middle of the hall, half its length across the road, its underside over the asphalt. */
export const HALL = { x: 488.4, z: -960.5, half: 25, under: 6.6, m: 10820 };

function placeHall(site: Site): void {
  const road = site.route.elevationAt(HALL.m);
  // Along the ropes: from below left of the road to its right. Bowed a little, as built.
  const yaw = Math.atan2(15.7, 15.5);
  const bow = (x: number) => 2.4 * (1 - (x / HALL.half) ** 2);
  const k = new Kit(45, (x, y, z) => [x, y, z + bow(x)]);
  const H = HALL.half, y = HALL.under;
  k.box('matte', TIMBER, 0.06, -H, H, y, y + 0.5, -4.4, 4.4, 2.5);
  k.box('matte', 0x8a5a34, 0.07, -H, H, y + 0.5, y + 1.7, -4.9, 4.9, 2.5);
  k.box('glass', 0x3a4650, 0.02, -H + 0.3, H - 0.3, y + 1.7, y + 3.3, -4.5, 4.5, 2.5);
  for (let x = -H + 0.3; x <= H - 0.2; x += 2.47) k.box('matte', TIMBER_DARK, 0.03, x - 0.09, x + 0.09, y + 1.7, y + 3.4, -4.6, 4.6);
  for (let i = 0; i < 20; i++) {
    const a = -H - 0.6 + ((2 * H + 1.2) * i) / 20, b = -H - 0.6 + ((2 * H + 1.2) * (i + 1)) / 20;
    for (const s of [1, -1]) {
      const e: P3[] = [[a, y + 3.2, s * 5.3], [b, y + 3.2, s * 5.3], [b, y + 4.5, 0], [a, y + 4.5, 0]];
      if (s < 0) e.reverse();
      k.quad('rough', 0x5a5d60, 0.04, e[0], e[1], e[2], e[3]);
    }
  }
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  for (const x of [-22, -13.5, -5, 18.5]) {
    for (const z of [-2.6, 2.6]) {
      const wx = HALL.x + c * x + sn * (z + bow(x)), wz = HALL.z - sn * x + c * (z + bow(x));
      if (site.field.roadDistance(wx, wz) < EDGE + 2) continue;
      k.box('rough', CONCRETE, 0.05, x - 0.75, x + 0.75, site.ground(wx, wz) - road - 1.5, y, z - 0.6, z + 0.6);
      site.occupy(wx, wz, yaw, 1.6, 1.3, 2);
      site.solid(wx, wz, yaw, 1.6, 1.3, road - 3, y + 3);
    }
  }
  site.props.place(k.sheets.prepared(), placement(HALL.x, road, HALL.z, yaw));
}

// ------------------------------------------------------------------ the old village's passage, 12.88-12.93 km

/** Metres of the ride under the square, how far its walls stand from the road's middle, and the clear height. */
export const PASSAGE = { from: 12879, to: 12930, left: 7.4, right: 8.4, clear: 4.8 };
const DECK = PASSAGE.clear + 1.1;
/** The house the footbridge runs into: along the bridge and across it. */
const BRIDGE_HOUSE = { l: 22, w: 15 };

function placePassage(site: Site): void {
  const { route } = site;
  const { from, to, left, right, clear } = PASSAGE;
  const mid = (from + to) / 2;
  const o = site.at(mid, 0), y0 = route.elevationAt(mid);
  /** x along the road, z to its right, y over the asphalt there. */
  const k = new Kit(46, (x, y, z) => {
    const p = site.at(x, z);
    return [p.x - o.x, route.elevationAt(x) - y0 + y, p.z - o.z];
  });
  // The square: a slab on concrete ribs.
  k.box('rough', CONCRETE, 0.04, from, to, clear + 0.35, DECK, -left - 7, right + 0.6, 3);
  for (let x = from + 1.2; x < to; x += 2.4) k.box('rough', 0xb3ada2, 0.05, x - 0.22, x + 0.22, clear, clear + 0.4, -left, right);
  k.box('rough', PAVING, 0.04, from, to, DECK, DECK + 0.06, -left - 7, right + 0.6, 3);
  // Upright boards over a stone foot on both walls, paving from the asphalt to them.
  for (const [a, b, s] of [[-left - 0.5, -left, 1], [right, right + 0.6, -1]]) {
    k.box('rough', STONE, 0.12, from, to, -2, 0.95, a - (s < 0 ? 0.12 : 0), b + (s > 0 ? 0.12 : 0), 1.5);
    k.box('matte', BOARDS, 0.12, from, to, 0.95, clear + 0.35, a, b, 0.75);
  }
  k.box('rough', PAVING, 0.05, from - 1, to + 1, -1, 0.1, -left, -EDGE - 0.02, 2.5);
  k.box('rough', PAVING, 0.05, from - 1, to + 1, -1, 0.1, EDGE + 0.02, right, 2.5);
  // Both mouths: a white beam with a carved balustrade along the square's edge.
  for (const [x, s] of [[from, -1], [to, 1]]) {
    const a = s < 0 ? x - 0.35 : x, b = s < 0 ? x : x + 0.35;
    k.box('matte', STEEL, 0.02, a, b, clear + 0.05, DECK + 0.05, -left - 0.5, right + 0.6);
    for (let z = -left - 0.4; z < right + 0.6; z += 0.42) k.box('matte', TIMBER, 0.09, a + 0.12, a + 0.2, DECK + 0.12, DECK + 1, z - 0.13, z + 0.13);
    for (const y of [DECK + 0.08, DECK + 0.95]) k.box('matte', TIMBER_DARK, 0.03, a + 0.08, a + 0.26, y, y + 0.12, -left - 0.5, right + 0.6);
  }
  // Left, before the mouth: the long timber front with a garage, level with the square.
  const p0 = 12846, back = -left - 9;
  k.box('matte', RENDER, 0.02, p0, from, -2, 1.05, back, -left, 3);
  k.box('matte', 0x9c6b3c, 0.1, p0, from, 1.05, DECK, back, -left + 0.02, 0.8);
  k.box('rough', PAVING, 0.04, p0 - 0.2, from, DECK, DECK + 0.12, back, -left + 0.2, 3);
  k.box('matte', 0x7d8184, 0.03, 12867, 12872, 0, 3.9, -left, -left + 0.1);
  for (let y = 0.5; y < 3.8; y += 0.5) k.box('matte', 0x676b6e, 0, 12867, 12872, y, y + 0.06, -left, -left + 0.13);
  k.box('matte', TIMBER_DARK, 0.03, 12864, 12865.6, 0, 2.5, -left, -left + 0.12);
  for (const x of [12848.5, 12852, 12855.5, 12859]) k.pane(x, x + 2.4, 1.2, 2.6, -left + 0.02, STEEL);
  k.balustrade(p0, from, DECK + 0.1, -left + 0.05);
  // The little stone kiosk with its slate roof at the left mouth.
  const kz = -left + 1.75;
  k.box('rough', STONE, 0.1, from - 4.6, from - 0.5, -1, 2.7, -left, kz);
  k.box('matte', TIMBER_DARK, 0.03, from - 3.2, from - 1.9, 0, 2.2, kz, kz + 0.06);
  k.prism('rough', SLATE, 0.05, [[from - 5, 2.6], [from - 2.55, 4.1], [from - 2.55, 4.35], [from - 5, 2.85]], -left, kz + 0.35);
  k.prism('rough', SLATE, 0.05, [[from - 2.55, 4.1], [from - 0.1, 2.6], [from - 0.1, 2.85], [from - 2.55, 4.35]], -left, kz + 0.35);
  k.prism('matte', TIMBER, 0.05, [[from - 4.6, 2.7], [from - 0.5, 2.7], [from - 2.55, 4.05]], -left, kz);
  // Lamps with two globes along the square.
  const lamp = (q: Kit, x: number, z: number, y: number) => {
    q.box('metal', 0x2f3133, 0, x - 0.06, x + 0.06, y, y + 3.2, z - 0.06, z + 0.06);
    q.box('metal', 0x2f3133, 0, x - 0.05, x + 0.05, y + 3.1, y + 3.2, z - 0.6, z + 0.6);
    for (const s of [-0.6, 0.6]) q.box('matte', 0xf6f2e4, 0, x - 0.19, x + 0.19, y + 3.2, y + 3.58, z + s - 0.19, z + s + 0.19);
  };
  for (const [x, z] of [[from + 1.2, -left + 1], [from + 1.2, right - 1], [to - 1.2, -left + 1], [to - 1.2, right - 1]]) lamp(k, x, z, DECK);
  site.props.place(k.sheets.prepared(), placement(o.x, y0, o.z));
  for (let x = from; x < to; x += 8) {
    for (const [a, b, side] of [[left, left + 7, -1], [right, right + 0.8, 1]]) {
      const len = Math.min(8, to - x);
      const c = site.at(x + len / 2, side * (a + b) / 2);
      site.occupy(c.x, c.z, site.facing(x + len / 2, side), b - a, len, 1);
      site.solid(c.x, c.z, site.facing(x + len / 2, side), b - a, len, route.elevationAt(x) - 1, DECK + 1);
    }
  }
  for (let x = p0; x < from; x += 11) {
    const c = site.at(x + 5.5, -left - 4.5);
    site.occupy(c.x, c.z, site.facing(x + 5.5, -1), 9, 11, 1);
    site.solid(c.x, c.z, site.facing(x + 5.5, -1), 9, 11, route.elevationAt(x) - 1, DECK + 1);
  }

  // The footbridge that carries the square on to the right, on stone pillars and white struts.
  const deck = route.elevationAt(from) + DECK;
  const a = site.at(from + 3.2, right - 1), ux = 0.3536, uz = 0.9354, len = 35;
  const yaw = Math.atan2(-uz, ux);
  const b = new Kit(47);
  b.box('rough', CONCRETE, 0.04, 0, len, -0.75, 0, -3.4, 3.4);
  b.box('rough', PAVING, 0.04, 0, len, 0, 0.06, -3.4, 3.4);
  for (const s of [-1, 1]) {
    b.box('matte', STEEL, 0.02, 0, len, -0.85, 0.05, s > 0 ? 3.4 : -3.65, s > 0 ? 3.65 : -3.4);
    b.balustrade(1.5, len, 0.05, s * 3.5);
  }
  for (const x of [8, 17, 26, 34]) {
    for (const s of [-2.6, 2.6]) {
      const wx = a.x + ux * x - uz * s, wz = a.z + uz * x + ux * s;
      if (site.field.roadDistance(wx, wz) < EDGE + 1.5) continue;
      const g = site.ground(wx, wz) - deck;
      b.box('rough', STONE, 0.1, x - 0.6, x + 0.6, g - 1, g + 2, s - 0.6, s + 0.6);
      for (const d of [-1, 1]) b.prism('metal', STEEL, 0, [[x + d * 0.1 - 0.12, g + 2], [x + d * 0.1 + 0.12, g + 2], [x + d * 2.4 + 0.12, -0.8], [x + d * 2.4 - 0.12, -0.8]], s - 0.12, s + 0.12);
      site.occupy(wx, wz, yaw, 1.4, 1.4, 1);
    }
  }
  for (const x of [6, 20, 33]) lamp(b, x, 2.9, 0.05);
  site.props.place(b.sheets.prepared(), placement(a.x, deck, a.z, yaw));

  // It runs in at an upper floor of the house on the slope below, so the square goes on to somewhere.
  const e = BRIDGE_HOUSE, ex = a.x + ux * (len + e.l / 2 - 0.3), ez = a.z + uz * (len + e.l / 2 - 0.3);
  const [foot] = groundUnder(site, ex, ez, yaw, e.l, e.w);
  const rises = deck + 6.2 - foot;
  site.props.place(chalet({ l: e.l, w: e.w, h: rises, fall: 2, seed: 12890, house: 12863, road: 1, open: [true, true, true, false], foot: 3 }), placement(ex, foot, ez, yaw));
  site.occupy(ex, ez, yaw, e.l, e.w, 1.5);
  site.solid(ex, ez, yaw, e.l, e.w, foot, rises + 3.5);
  // The way in from the deck: a wide glazed door under a slate canopy.
  const f = new Kit(48);
  f.box('matte', TIMBER_DARK, 0.03, len - 0.5, len - 0.2, 0.06, 2.9, -2.2, 2.2);
  f.box('glass', PANE, 0.02, len - 0.56, len - 0.5, 0.15, 2.6, -1.9, 1.9);
  f.box('matte', TIMBER, 0.05, len - 0.6, len - 0.5, 0.15, 2.6, -0.08, 0.08);
  f.box('rough', SLATE, 0.05, len - 2.2, len - 0.2, 3, 3.2, -3, 3);
  for (const s of [-2.8, 2.8]) f.box('matte', TIMBER_DARK, 0.03, len - 2.1, len - 1.9, 0.06, 3, s - 0.1, s + 0.1);
  site.props.place(f.sheets.prepared(), placement(a.x, deck, a.z, yaw));

  // Behind the timber front: the big chalet over the square, and the two shop gables before it.
  const put = (seed: number, x: number, z: number, turn: number, l: number, w: number, h: number, face: number, open?: boolean[]) => {
    // The eaves stay where they are over the middle; the stone floor goes down to the lowest ground.
    const [low, high] = groundUnder(site, x, z, turn, l, w), tall = site.ground(x, z) + h - low;
    site.props.place(chalet({ l, w, h: tall, fall: Math.max(1, high - low), seed, house: seed, road: face, open, foot: 3 }), placement(x, low, z, turn));
    site.occupy(x, z, turn, l, w, 2);
    site.solid(x, z, turn, l, w, low, tall + 3);
  };
  put(12861, 1007, -1394, 0, 40, 13, 15.5, 2);
  for (const [m, seed] of [[12838, 5], [12824.5, 11]]) {
    const p = site.at(m, -13.6);
    put(seed, p.x, p.z, site.facing(m, -1), 12, 9.5, 5.4, 1);
  }
}

// ---------------------------------------------------------------------- Maison de l'Alpe, 12.94-13.02 km, left

export const MAISON = { x: 1003.6, z: -1414.6, l: 38, w: 14, yaw: toward(0.102, -0.995) };

function placeMaison(site: Site): void {
  const { x, z, l, w, yaw } = MAISON;
  const y = site.route.elevationAt(12950) - 0.25;
  shelf(site, x, z, yaw, l + 2, w + 4, y - 0.05, 4);
  const k = new Kit(48);
  const f: Front = { x0: -l / 2, x1: l / 2, ridge: -5.5, top: 18, left: 11.4, right: 7.2, z0: -w / 2, z1: w / 2, foot: -8, over: 1.7 };
  const wood = [0x6b4530, 0x5f3c29, 0x74503a];
  gabled(k, f, (u) => wood[Math.abs(Math.floor(u / 1.3)) % 3], 0x4c4a48);
  // Boards lie level across the front, over a stone ground floor.
  for (let yy = 3.5; yy < 17.4; yy += 0.75) {
    let a = f.x0, b = f.x1;
    if (yy + 0.3 > f.left) a = f.x0 + ((yy + 0.3 - f.left) / (f.top - f.left)) * (f.ridge - f.x0);
    if (yy + 0.3 > f.right) b = f.x1 - ((yy + 0.3 - f.right) / (f.top - f.right)) * (f.x1 - f.ridge);
    if (b - a > 1) k.box('matte', 0x553624, 0.06, a, b, yy, yy + 0.1, w / 2, w / 2 + 0.05);
  }
  k.box('rough', STONE_LIGHT, 0.12, f.x0 - 0.1, f.x1 + 0.1, -8, 3.2, -w / 2 - 0.1, w / 2 + 0.15, 1.6);
  // Four rows of wide windows, as far as the roof lets them.
  for (const yy of [4.3, 7.2, 10.1, 13]) {
    for (let u = f.x0 + 1.6; u < f.x1 - 2.6; u += 3.35) {
      if (Math.abs(u + 1.1 + 2.6) < 2.1) continue; // the chimney
      if (roofAt(f, u) < yy + 2 || roofAt(f, u + 2.2) < yy + 2) continue;
      k.pane(u, u + 2.2, yy, yy + 1.35, w / 2 + 0.04, 0x2e211a);
    }
  }
  for (let u = f.x0 + 2; u < f.x1 - 3; u += 4.2) if (Math.abs(u + 1.4 + 2.6) > 3.2 && Math.abs(u + 1.4 - 5) > 3.6) k.pane(u, u + 2.8, 0.7, 2.5, w / 2 + 0.16, 0x2e211a);
  // Upright fins stepping up under the left slope.
  for (let u = f.x0 + 0.5; u < -8; u += 2.55) k.box('matte', 0x4a2f20, 0.05, u - 0.16, u + 0.16, 3.2, roofAt(f, u) - 0.05, w / 2, w / 2 + 0.95);
  // The tall stone chimney through the middle, and the brown box on the roof.
  k.box('rough', 0xc4b9a4, 0.09, -4, -1.2, -1, 11, w / 2, w / 2 + 0.9);
  k.box('rough', 0xc4b9a4, 0.09, -4, -1.2, 11, 20.2, w / 2 - 1.2, w / 2 + 0.9);
  k.box('matte', TIMBER_DARK, 0.04, 1.5, 6.5, 14, 19.6, -3.5, 1.5);
  k.box('rough', SLATE, 0.04, 1.2, 6.8, 19.6, 19.9, -3.8, 1.8);
  // The porch.
  const pz = w / 2 + 2.6;
  for (const u of [3, 7]) for (const v of [pz - 0.3]) k.box('matte', TIMBER, 0.05, u - 0.16, u + 0.16, -0.5, 2.9, v - 0.16, v + 0.16);
  k.box('matte', TIMBER, 0.05, 2.7, 7.3, 2.85, 3.15, pz - 0.45, pz - 0.1);
  k.prism('rough', SLATE, 0.05, [[2.2, 3], [5, 4.6], [5, 4.85], [2.2, 3.25]], w / 2, pz + 0.3);
  k.prism('rough', SLATE, 0.05, [[5, 4.6], [7.8, 3], [7.8, 3.25], [5, 4.85]], w / 2, pz + 0.3);
  k.prism('matte', TIMBER, 0.05, [[2.8, 3.1], [7.2, 3.1], [5, 4.5]], pz - 0.35, pz - 0.2);
  k.pane(3.9, 6.1, 0.05, 2.5, w / 2 + 0.16, TIMBER_DARK);
  // The white end with its wooden stair under a sloping roof.
  k.box('matte', RENDER, 0.02, f.x1 - 7, f.x1 + 0.06, 3.2, 6.9, w / 2 - 1, w / 2 + 0.2);
  for (const u of [f.x1 - 5.6, f.x1 - 2.6]) k.pane(u, u + 1.5, 4.4, 5.8, w / 2 + 0.21);
  for (let i = 0; i < 10; i++) k.box('matte', TIMBER, 0.06, f.x1 - 8 + i * 0.7, f.x1 - 7.3 + i * 0.7, -1, 0.3 + i * 0.32, w / 2 + 0.2, w / 2 + 1.7);
  k.prism('matte', TIMBER, 0.05, [[f.x1 - 8.2, 1.1], [f.x1 - 1, 4.3], [f.x1 - 1, 4.45], [f.x1 - 8.2, 1.25]], w / 2 + 1.6, w / 2 + 1.75);
  k.prism('rough', SLATE, 0.05, [[f.x1 - 8.6, 2.9], [f.x1 - 0.6, 6.4], [f.x1 - 0.6, 6.6], [f.x1 - 8.6, 3.1]], w / 2 + 0.1, w / 2 + 2);
  stand(site, k, x, y, z, yaw, l, w, 17);
  const n = [Math.sin(yaw), Math.cos(yaw)], r = [Math.cos(yaw), -Math.sin(yaw)];
  site.occupy(x + n[0] * (w / 2 + 1.4), z + n[1] * (w / 2 + 1.4), yaw, l, 2.8, 1);
  sign(site, 'maison-sign', "MAISON DE L'ALPE", x + n[0] * (pz + 0.02) + r[0] * 5, y + 2.98, z + n[1] * (pz + 0.02) + r[1] * 5, yaw, 4.7, 0.56, '#3a2417', '#f2ead8');

  // Its white wing with curved wooden balconies further on.
  const wx = 969.5, wz = -1420.4, turn = Math.atan2(-0.336, 0.94), eaves = site.route.elevationAt(13010) + 9.1;
  // Level with the road above; on the valley side its stone floors go down to the falling ground.
  const [low, high] = groundUnder(site, wx, wz, turn, 25, 12.5);
  site.props.place(chalet({ l: 25, w: 12.5, h: eaves - low, fall: Math.max(1, high - low), seed: 13005, house: 3, road: 2, open: [true, true, true, true], foot: 3 }), placement(wx, low, wz, turn));
  site.occupy(wx, wz, turn, 25, 12.5, 2);
  site.solid(wx, wz, turn, 25, 12.5, low, eaves - low + 1.9);
}

/**
 * Before the towns, so no house takes these places. Returns where the street's pavement, lamps and
 * benches stop (the passage has its own), or null on every other road.
 */
export function placeAlpeDHuez(site: Site): [number, number] | null {
  if (!site.route.def.track || !site.route.climbs.some((c) => c.id === 'alpe-dhuez-bourg-doisans')) return null;
  placeLaGarde(site);
  placeSaintFerreol(site);
  placeHall(site);
  placePassage(site);
  placeMaison(site);
  return [PASSAGE.from - 6, PASSAGE.to + 1];
}
