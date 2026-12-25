import * as THREE from 'three';
import { prepare, type Prepared } from './batch';
import { merge, paint, placement } from './geometry';
import { keepShared, type Model } from './materials';
import type { Site } from './site';
import { ROAD_HALF_WIDTH } from './terrainField';
import { textTexture } from './textures';

/**
 * The buildings a rider knows on the San Pellegrino and Valles loop, modelled on photos and
 * standing where OpenStreetMap has them (way ids below), turned like their outlines: the round
 * stone church on the Passo San Pellegrino, the refuge with its garages across the road and the
 * log chapel on the Passo Valles, the ruined Austrian fort above the Lago di Paneveggio and
 * Predazzo's Gothic church by the finish. The churches of Bellamonte and Paneveggio are plain
 * (right place, size and direction; no photo of them was found).
 * Low poly, one of each, only on this route. Placed before the towns, so no plain house takes
 * their spot. Frame: x along the long side, z the other way, +y up; `yaw` counter-clockwise from
 * east, as the outline lies.
 */
interface Spot { osm: string; lat: number; lon: number; yaw: number; d: number; w: number; h: number; build: () => Prepared }

type Geo = THREE.BufferGeometry;
type Put = (g: Geo, color: number, mat?: Model[number]['mat']) => void;
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Geo =>
  new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
/** A pitched roof slab with its ridge along x. */
const gable = (x0: number, x1: number, y: number, rise: number, half: number, z = 0): Geo => {
  const shape = new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]);
  return new THREE.ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x0, y, z);
};
/** An upright prism with n sides, flat sides facing the axes. */
const drum = (x: number, z: number, y0: number, y1: number, r: number, n: number, top = r): Geo =>
  new THREE.CylinderGeometry(top, r, y1 - y0, n).rotateY(Math.PI / n).translate(x, (y0 + y1) / 2, z);

function parts(build: (put: Put) => void): Prepared {
  const model: Model = [];
  let seed = 23;
  build((g, color, mat = 'matte') => model.push({ geom: paint(g, color, { crease: 0, jitter: 0.025, seed: seed++ }), mat }));
  return prepare(model);
}

const PLASTER = 0xe9e2cd, GREY = 0x77756f, SHINGLE = 0x6d6c6a, DARK = 0x2f2c2b, WOOD = 0x7a4c2b, LOG = 0x4b3528;

/** Sant'Antonio da Padova: eight cream walls on a grey stone foot, a shingle cone, a porch to the west and a bell turret behind. */
function pelegrinoChurch(): Prepared {
  return parts((put) => {
    const r = 5.9;
    put(drum(0, 0, -2, 1.7, r + 0.15, 8), GREY);
    put(drum(0, 0, 1.7, 5.4, r, 8), PLASTER);
    put(drum(0, 0, 5.3, 11.2, r + 0.95, 8, 0.05), SHINGLE);
    put(box(-0.05, 0.05, 11.1, 12.3, -0.05, 0.05), DARK);
    put(box(-0.05, 0.05, 11.75, 11.87, -0.35, 0.35), DARK);
    // Porch.
    put(box(-9.2, -5, -2, 0.25, -2.3, 2.3), GREY);
    for (const z of [-2, 2]) put(box(-9, -8.2, 0.2, 3.1, z - 0.45, z + 0.45), GREY);
    put(merge([box(-8.6, -5, 0.2, 3.1, -2.2, -1.75), box(-8.6, -5, 0.2, 3.1, 1.75, 2.2)]), PLASTER);
    put(new THREE.ConeGeometry(3.9, 1.9, 4).rotateY(Math.PI / 4).scale(1, 1, 0.95).translate(-7, 4.0, 0), SHINGLE);
    put(box(-5.6, -5.45, 0.25, 2.7, -0.9, 0.9), DARK);
    // Sacristy and turret on the mountain side.
    put(box(0.5, 6.6, -2, 3.6, -8, -3), PLASTER);
    put(gable(0, 7, 3.6, 1.7, 3.1, -5.5), SHINGLE);
    put(box(-0.9, 0.9, 0, 9.6, -6.6, -4.8), PLASTER);
    put(merge([box(-0.95, 0.95, 7.7, 9, -6.0, -5.4), box(-0.3, 0.3, 7.7, 9, -6.65, -4.75)]), DARK);
    put(new THREE.ConeGeometry(1.75, 2, 4).rotateY(Math.PI / 4).translate(0, 10.6, -5.7), SHINGLE);
    // Three lancets toward the road, one on the next wall.
    const lancet = (a: number, off: number): Geo => box(r * 0.924 - 0.03, r * 0.924 + 0.06, 2.3, 4.2, off - 0.3, off + 0.3).rotateY(a);
    put(merge([lancet(-Math.PI / 2, -0.85), lancet(-Math.PI / 2, 0), lancet(-Math.PI / 2, 0.85), lancet(-Math.PI / 4, 0), lancet(-0.75 * Math.PI, 0), lancet(0, 0)]), DARK);
  });
}

/** Rifugio Capanna Passo Valles: cream walls on stone, a broad wooden gable to the east, balconies down to the road, orange shutters. */
function valles(): Prepared {
  return parts((put) => {
    put(box(-13.4, 13.4, -4, 2.5, -8.6, 8.6), 0x9c8d7c);
    put(box(-13.2, 9, 2.5, 8.2, -8.4, 8.4), PLASTER);
    put(gable(-13.2, 9, 8.2, 4.6, 8.4), PLASTER);
    // Roof: two slabs past the walls.
    for (const s of [-1, 1]) {
      const a = Math.atan2(4.6, 8.4), len = Math.hypot(4.6, 8.4) + 1.7;
      put(new THREE.BoxGeometry(24.6, 0.35, len).translate(0, 0, (s * len) / 2).rotateX(s * a).translate(-2.1, 13.05, 0), 0x6b4633);
    }
    // Terrace on the east side with its white awning.
    put(box(9, 13.4, 2.5, 2.6, -8.4, 8.4), 0xa08a70);
    put(merge([box(13.2, 13.4, 2.6, 3.5, -8.4, 8.4), box(9, 13.4, 2.6, 3.5, 8.2, 8.4)]), WOOD);
    put(new THREE.BoxGeometry(3.4, 0.12, 12).rotateZ(-0.18).translate(10.7, 4.9, 0), 0xf1efe8);
    // Balconies on the road side.
    put(merge([box(-12, 7.5, 5.1, 5.3, 8.4, 9.7), box(-12, 7.5, 5.3, 6.2, 9.55, 9.7), box(-12, 7.5, 7.9, 8.1, 8.4, 9.4)]), WOOD);
    const glass: Geo[] = [], shut: Geo[] = [];
    for (const y of [5.6, 8.9]) for (const z of y > 8 ? [-2.6, 0, 2.6] : [-5.6, -2.2, 2.2, 5.6]) {
      glass.push(box(8.98, 9.06, y, y + 1.3, z - 0.5, z + 0.5));
      shut.push(box(8.98, 9.1, y, y + 1.3, z - 1, z - 0.52), box(8.98, 9.1, y, y + 1.3, z + 0.52, z + 1));
    }
    for (const x of [-10.5, -7, -3.5, 0, 3.5, 6.5]) for (const y of [2.9, 5.5]) {
      glass.push(box(x - 0.5, x + 0.5, y, y + 1.4, 8.38, 8.46));
      shut.push(box(x - 1, x - 0.52, y, y + 1.4, 8.38, 8.5), box(x + 0.52, x + 1, y, y + 1.4, 8.38, 8.5));
    }
    put(merge(glass), DARK);
    put(merge(shut), 0xb06a2c);
    put(box(-6, -5, 12, 14.4, -2.4, -1.4), 0x9c8d7c);
  });
}

function garages(): Prepared {
  return parts((put) => {
    put(box(-10, 10, -2, 3.3, -6.6, 7), 0xddcdb4);
    put(gable(-11, 11, 3.3, 2.4, 8, 0.2), 0x5d4a40);
    put(merge([-7, -2.4, 2.2, 6.8].map((x) => box(x - 1.5, x + 1.5, 0, 2.6, -6.68, -6.55))), 0x4a4f52);
  });
}

/** Chiesetta Alpina: dark logs, a grey metal roof with its small belfry, the door under a little gable. */
function logChapel(): Prepared {
  return parts((put) => {
    put(box(-3.2, 3.2, -1.2, 0.2, -2.4, 2.4), 0xa8937f);
    const logs: Geo[] = [];
    for (let k = 0; k < 8; k++) {
      const y = 0.38 + k * 0.33;
      for (const z of [-2, 2]) logs.push(new THREE.CylinderGeometry(0.19, 0.19, 6.4, 6).rotateZ(Math.PI / 2).translate(0, y, z));
      for (const x of [-2.9, 2.9]) logs.push(new THREE.CylinderGeometry(0.19, 0.19, 4.5, 6).rotateX(Math.PI / 2).translate(x, y + 0.12, 0));
    }
    put(merge(logs), LOG);
    put(gable(-2.9, 2.9, 2.95, 2.2, 2.15), LOG);
    for (const s of [-1, 1]) {
      const a = Math.atan2(2.2, 2.15), len = 3.75;
      put(new THREE.BoxGeometry(7.4, 0.12, len).translate(0, 0, (s * len) / 2).rotateX(s * a).translate(0.15, 5.25, 0), 0x8e9396);
    }
    put(box(-0.55, 0.55, 4.6, 6.3, -0.55, 0.55), LOG);
    put(new THREE.ConeGeometry(1.05, 1.5, 4).rotateY(Math.PI / 4).translate(0, 7.05, 0), 0x8e9396);
    put(box(3.05, 3.15, 0.2, 2.3, -0.6, 0.6), DARK);
    put(gable(3.0, 3.9, 2.5, 1.1, 1.1), 0x6a4636);
  });
}

/** Forte Buso (Werk Dossaccio's lower battery, 1890s): a long casemate block of squared granite, two round towers at one end, roofless, grass on top. */
function forteBuso(): Prepared {
  const STONE = 0x928d84;
  return parts((put) => {
    put(box(-12, 14, -5, 8.6, -7.2, 7.2), STONE, 'rough');
    put(box(-12.3, 14.3, 8.6, 9.1, -7.5, 7.5), 0x7f7a72, 'rough');
    put(box(-11, 13, 9.05, 9.35, -6.4, 6.4), 0x6f7d4a);
    for (const z of [3.6, -3.2]) {
      put(drum(-12.6, z, -5, 8.9, 3.5, 12), STONE, 'rough');
      put(drum(-12.6, z, 8.9, 9.4, 3.8, 12), 0x7f7a72, 'rough');
    }
    const holes: Geo[] = [];
    // Two rows of casemate openings with their arches, on both long sides.
    for (const z of [-7.25, 7.25]) for (const x of [-6, 0, 6.2, 11]) {
      holes.push(box(x - 1.3, x + 1.3, 0.8, 1.9, z - 0.06, z + 0.06), new THREE.CylinderGeometry(1.3, 1.3, 0.12, 10, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(x, 1.9, z));
      holes.push(box(x - 0.8, x + 0.8, 4.9, 6.2, z - 0.06, z + 0.06));
    }
    for (const z of [3.6, -3.2]) holes.push(box(-16.2, -16.0, 4.6, 5.7, z - 0.5, z + 0.5), box(-16.2, -16.0, 1, 2.1, z - 0.4, z + 0.4));
    put(merge(holes), DARK);
    // Fallen blocks along the foot.
    for (const [x, z, s] of [[-7, 9.4, 1.4], [2, 9.9, 1.1], [9, 9.1, 1.6], [16, 3, 1.3], [5, -9.6, 1.5]] as const) put(new THREE.DodecahedronGeometry(s, 0).translate(x, -0.2, z), STONE, 'rough');
  });
}

/** Santi Filippo e Giacomo, Predazzo: pale walls between dark stone buttresses, the bell tower and its spire over the front door (+x). */
function predazzoChurch(): Prepared {
  const WALL = 0xcdc4b6, STONE = 0x6a645e, TILE = 0x8a8850;
  return parts((put) => {
    put(box(-22.5, 21.5, -2, 1, -12.4, 12.4), STONE);
    put(box(-17, 19, 1, 15.5, -5.8, 5.8), WALL);
    put(gable(-17.4, 19, 15.5, 5.6, 6.5), TILE);
    put(box(-15, 19, 1, 7.6, -11.6, 11.6), WALL);
    for (const s of [-1, 1]) put(new THREE.BoxGeometry(34.6, 0.3, 7).rotateX(s * 0.5).translate(1.9, 9.1, s * 8.7), TILE);
    put(drum(-17, 0, 1, 14, 5.6, 8), WALL);
    put(drum(-17, 0, 14, 18.6, 6.1, 8, 0.1), TILE);
    // Gable front with its buttresses.
    put(gable(18.2, 19.4, 15.5, 6.2, 6.7), STONE);
    const butt: Geo[] = [];
    for (const z of [-11.6, -5.9, 5.9, 11.6]) butt.push(box(17.8, 20.3, 0, Math.abs(z) > 8 ? 9 : 17.4, z - 0.7, z + 0.7));
    for (const x of [-12, -5, 2, 9]) for (const z of [-11.9, 11.9]) butt.push(box(x - 0.55, x + 0.55, 0, 7.8, z - 0.5, z + 0.5));
    for (const z of [-5.9, 5.9]) butt.push(new THREE.ConeGeometry(0.8, 2.4, 4).translate(19, 18.6, z));
    put(merge(butt), STONE);
    // Tower.
    put(box(14.6, 21.4, 1, 33.5, -3.4, 3.4), WALL);
    const edge: Geo[] = [];
    for (const x of [14.7, 21.3]) for (const z of [-3.3, 3.3]) edge.push(box(x - 0.6, x + 0.6, 1, 33.8, z - 0.6, z + 0.6), new THREE.ConeGeometry(0.7, 3.4, 4).translate(x, 35.4, z));
    for (const y of [15.8, 23.4]) edge.push(box(14.3, 21.7, y, y + 0.5, -3.7, 3.7));
    put(merge(edge), STONE);
    put(gable(14.6, 21.4, 33.5, 3.4, 3.4), STONE);
    put(gable(-3.4, 3.4, 33.5, 3.4, 3.4).rotateY(Math.PI / 2).translate(18, 0, 0), STONE);
    put(drum(18, 0, 34, 50.5, 3, 8, 0.12), STONE);
    put(box(17.93, 18.07, 50.4, 52, -0.07, 0.07), DARK);
    put(box(17.93, 18.07, 51.2, 51.35, -0.5, 0.5), DARK);
    // Openings: door, the tall window over it, belfry on four sides, aisle windows and roses.
    const arch = (x: number, y0: number, y1: number, half: number, z = 0): Geo[] => [box(x - 0.05, x + 0.05, y0, y1, z - half, z + half), new THREE.CylinderGeometry(half, half, 0.1, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(x, y1, z)];
    const dark: Geo[] = [...arch(21.45, 0.2, 4.4, 1.5), ...arch(21.45, 9.8, 14, 1.5), ...arch(21.45, 26, 30.5, 1.1), ...arch(14.55, 26, 30.5, 1.1)];
    for (const z of [-3.45, 3.45]) dark.push(box(16.9, 19.1, 26, 31, z - 0.05, z + 0.05));
    for (const z of [-8.7, 8.7]) {
      dark.push(box(19, 19.1, 0.2, 3.4, z - 0.8, z + 0.8));
      dark.push(new THREE.CylinderGeometry(1.1, 1.1, 0.12, 12).rotateZ(Math.PI / 2).translate(19.05, 6, z));
    }
    for (const x of [-8.5, -1.5, 5.5, 12.5]) for (const s of [-1, 1]) dark.push(box(x - 0.6, x + 0.6, 2.6, 6, s * 11.65 - 0.05, s * 11.65 + 0.05), box(x - 0.5, x + 0.5, 11.6, 14, s * 5.85 - 0.05, s * 5.85 + 0.05));
    put(merge(dark), DARK);
    for (const x of [21.5, 14.5]) put(new THREE.CylinderGeometry(1.05, 1.05, 0.14, 16).rotateZ(Math.PI / 2).translate(x, 31.2, 0), 0xe8e4da);
  });
}

/** A plain mountain church of the mapped size: white walls, dark shingles, a small belfry over the door (+x). */
function smallChurch(d: number, w: number): Prepared {
  const h = w * 0.55, rise = w * 0.5, x1 = d / 2, z1 = w / 2;
  return parts((put) => {
    put(box(-x1, x1, -2.5, 0.8, -z1, z1), GREY);
    put(box(-x1 + 0.1, x1 - 0.1, 0.8, h, -z1 + 0.1, z1 - 0.1), 0xefebe0);
    put(gable(-x1 + 0.1, x1 - 0.1, h, rise, z1 - 0.1), 0xefebe0);
    for (const s of [-1, 1]) {
      const a = Math.atan2(rise, z1), len = Math.hypot(rise, z1) + 0.7;
      put(new THREE.BoxGeometry(d + 0.9, 0.2, len).translate(0, 0, (s * len) / 2).rotateX(s * a).translate(0, h + rise + 0.08, 0), SHINGLE);
    }
    put(box(x1 - 2.6, x1 - 0.8, h, h + rise + 2.4, -0.9, 0.9), 0xefebe0);
    put(new THREE.ConeGeometry(1.6, 2.6, 4).rotateY(Math.PI / 4).translate(x1 - 1.7, h + rise + 3.7, 0), SHINGLE);
    const dark: Geo[] = [box(x1 - 0.1, x1 - 0.02, 0.1, 2.5, -0.75, 0.75), box(x1 - 2.65, x1 - 0.75, h + rise + 0.9, h + rise + 1.9, -0.35, 0.35)];
    for (let x = -x1 + 2.2; x < x1 - 2; x += 3.4) for (const s of [-1, 1]) dark.push(box(x - 0.4, x + 0.4, 1.9, h - 0.7, s * (z1 - 0.1) - 0.04, s * (z1 - 0.1) + 0.04));
    put(merge(dark), DARK);
  });
}

const deg = Math.PI / 180;
export const SPV_BUILDINGS: readonly Spot[] = [
  { osm: 'way/254644932', lat: 46.378573, lon: 11.794565, yaw: 9 * deg, d: 16, w: 15, h: 11, build: pelegrinoChurch },
  { osm: 'way/199050996', lat: 46.338738, lon: 11.800112, yaw: -1.5 * deg, d: 27, w: 18, h: 13, build: valles },
  { osm: 'way/199051020', lat: 46.338462, lon: 11.800262, yaw: -5 * deg, d: 20, w: 14, h: 6, build: garages },
  { osm: 'way/199051004', lat: 46.338300, lon: 11.800053, yaw: 0, d: 6.4, w: 4.8, h: 7, build: logChapel },
  { osm: 'way/479925101', lat: 46.306213, lon: 11.701275, yaw: 61 * deg, d: 32, w: 15, h: 9.4, build: forteBuso },
  { osm: 'way/133870823', lat: 46.311901, lon: 11.602992, yaw: 128 * deg, d: 44, w: 25, h: 34, build: predazzoChurch },
  { osm: 'way/375513573', lat: 46.313020, lon: 11.663540, yaw: 239 * deg, d: 24, w: 10, h: 9, build: () => smallChurch(24, 10) },
  { osm: 'way/866394380', lat: 46.307886, lon: 11.743806, yaw: 248 * deg, d: 10.5, w: 8, h: 8, build: () => smallChurch(10.5, 8) },
];

let built: (Prepared | null)[] = [];

/** Places them; returns how many stand (a test counts them). */
export function placeSanPellegrinoValles(site: Site): number {
  const origin = site.route.def.track?.origin;
  if (!origin || site.route.def.id !== 'san-pellegrino-valles') return 0;
  if (!built.length) built = SPV_BUILDINGS.map((s) => s.build());
  let n = 0;
  SPV_BUILDINGS.forEach((s, k) => {
    const x = ((s.lon - origin.lon) * deg) * Math.cos(origin.lat * deg) * 6371000;
    const z = -((s.lat - origin.lat) * deg) * 6371000;
    // On the ground at its middle, never more than 1.2 m over the lowest corner's ground plus its
    // skirt: the walls run on down into the slope.
    let lo = Infinity, hi = -Infinity;
    const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
    for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) {
      const g = site.ground(x + c * a * s.d + sn * b * s.w, z - sn * a * s.d + c * b * s.w);
      lo = Math.min(lo, g);
      hi = Math.max(hi, g);
    }
    const y = Math.min((lo + hi) / 2, lo + 2);
    site.props.place(built[k]!, placement(x, y, z, s.yaw));
    site.occupy(x, z, s.yaw, s.d, s.w, 3);
    site.solid(x, z, s.yaw, s.d, s.w, y, s.h);
    n++;
  });
  return n;
}

/**
 * The roadside restaurant on the climb to the Passo Valles, left of the road. OpenStreetMap has the
 * Ristorante Dolomiti (way/199111225) at 27.85 km; it stands at 27.68 km, where a rider of the real
 * road asked for it. No photo was found: a plain mountain inn, the gable to the road, a terrace on
 * the uphill side. The slope falls away under it, so it stands on a stone foot.
 */
export const RESTAURANT = { s: 27680, side: -1, d: 16, w: 11, lat: 14.2 } as const;

function restaurant(): Prepared {
  const { d, w } = RESTAURANT, x1 = d / 2, z1 = w / 2, eaves = 6.4, rise = 3.4;
  return parts((put) => {
    put(box(-x1 - 0.15, x1 + 0.15, -13, 0.9, -z1 - 0.15, z1 + 0.15), 0x8d857a, 'rough');
    put(box(-x1, x1, 0.9, 3.4, -z1, z1), PLASTER);
    put(box(-x1, x1, 3.4, eaves, -z1, z1), WOOD);
    put(gable(-z1, z1, eaves, rise, x1).rotateY(Math.PI / 2), WOOD);
    for (const e of [-1, 1]) {
      const a = Math.atan2(rise, x1), len = Math.hypot(rise, x1) + 1.3;
      put(new THREE.BoxGeometry(len, 0.3, w + 3.2).translate((e * len) / 2, 0, 0).rotateZ(-e * a).translate(0, eaves + rise + 0.15, 0.3), 0x6a5a4e);
    }
    put(box(-3.4, -2.4, eaves + 1.5, eaves + rise + 1.6, -2.6, -1.6), 0x9c8d7c);
    // Balcony across the front with flower boxes.
    put(merge([box(-x1, x1, 3.35, 3.5, z1, z1 + 1.3), box(-x1, x1, 4.35, 4.5, z1 + 1.15, z1 + 1.3), ...Array.from({ length: 17 }, (_, k) => box(-x1 + 0.1 + k * 0.985, -x1 + 0.2 + k * 0.985, 3.5, 4.4, z1 + 1.18, z1 + 1.27))]), 0x5f3b22);
    put(merge([-6, -2, 2, 6].map((x) => box(x - 1.4, x + 1.4, 4.4, 4.75, z1 + 1.25, z1 + 1.5))), 0xb23a3a);
    const glass: Geo[] = [], shut: Geo[] = [];
    for (const x of [-6, -3.2, 3.2, 6]) {
      glass.push(box(x - 0.6, x + 0.6, 1.5, 2.8, z1, z1 + 0.06), box(x - 0.5, x + 0.5, 4.1, 5.6, z1, z1 + 0.06));
      for (const e of [-1, 1]) shut.push(box(x + e * 0.78 - 0.24, x + e * 0.78 + 0.24, 4.1, 5.6, z1, z1 + 0.1));
    }
    for (const e of [-1, 1]) for (const z of [-3, 0, 3]) glass.push(box(e * x1 - 0.06, e * x1 + 0.06, 1.5, 2.8, z - 0.6, z + 0.6), box(e * x1 - 0.06, e * x1 + 0.06, 4.2, 5.5, z - 0.5, z + 0.5));
    glass.push(box(-0.5, 0.5, 7, 8.1, z1, z1 + 0.06));
    put(merge(glass), DARK);
    put(merge(shut), 0x3f6b4a);
    put(box(-0.9, 0.9, 0.05, 2.6, z1, z1 + 0.18), 0x4a2f1d);
    // Terrace uphill of the house: stone foot, railing, tables under parasols.
    put(box(x1, x1 + 8.5, -13, 0.9, -z1 + 1, z1), 0x8d857a, 'rough');
    put(merge([box(x1, x1 + 8.5, 1.75, 1.85, -z1 + 1, -z1 + 1.1), box(x1 + 8.4, x1 + 8.5, 1.75, 1.85, -z1 + 1, z1), ...[0, 2, 4, 6, 8.2].map((k) => box(x1 + k, x1 + k + 0.1, 0.9, 1.8, -z1 + 1, -z1 + 1.1)), ...[-2, 0.5, 3, 5.4].map((z) => box(x1 + 8.4, x1 + 8.5, 0.9, 1.8, z - 0.05, z + 0.05))]), 0x5f3b22);
    for (const [x, z] of [[2.2, -2], [6, -2], [2.2, 2.6], [6, 2.6]]) {
      put(merge([box(x1 + x - 0.9, x1 + x + 0.9, 1.55, 1.63, z - 0.45, z + 0.45), box(x1 + x - 0.9, x1 + x + 0.9, 1.28, 1.35, z - 1, z - 0.7), box(x1 + x - 0.9, x1 + x + 0.9, 1.28, 1.35, z + 0.7, z + 1), box(x1 + x - 0.05, x1 + x + 0.05, 0.9, 3.3, z - 0.05, z + 0.05)]), WOOD);
      put(new THREE.ConeGeometry(1.8, 0.7, 8).translate(x1 + x, 3.4, z), 0xe9dfc8);
    }
  });
}

let inn: Prepared | null = null;
let innSign: THREE.MeshStandardMaterial | null = null;

/** Places the restaurant with its paved forecourt; true when it stands. */
export function placeValleRestaurant(site: Site): boolean {
  if (site.route.def.id !== 'san-pellegrino-valles') return false;
  const { s, side, d, w, lat } = RESTAURANT;
  inn ??= restaurant();
  const c = site.at(s, side * lat);
  const yaw = Math.atan2(-c.tz, c.tx);
  const y = site.roadY(s);
  site.props.place(inn, placement(c.x, y, c.z, yaw));
  // Its board over the door, readable from the saddle.
  innSign ??= keepShared(new THREE.MeshStandardMaterial({ map: textTexture([{ text: 'RISTORANTE', size: 76, color: '#f3ead6', weight: '800' }], '#4a2f1d', 512, 96), roughness: 0.8 }));
  const board = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.86).translate(0, 5.2, w / 2 + 0.12), innSign);
  board.position.set(c.x, y, c.z);
  board.rotation.y = yaw;
  board.updateMatrix();
  board.matrixAutoUpdate = false;
  site.props.group.add(board);

  // Paving from the road's edge to the house, rising with the road, on a stone foot.
  const pos: number[] = [], foot: number[] = [];
  const from = s - d / 2 - 3, to = s + d / 2 + 8, n = 14;
  const p = (k: number, out: number, up: number) => {
    const at = from + ((to - from) * k) / n, q = site.at(at, side * out);
    return [q.x, site.roadY(at) + up, q.z];
  };
  const quad = (into: number[], a: number[], b: number[], e: number[], f: number[]) => into.push(...a, ...b, ...e, ...a, ...e, ...f);
  const inner = ROAD_HALF_WIDTH + 0.35, outer = lat - w / 2 + 0.3;
  for (let k = 0; k < n; k++) {
    quad(pos, p(k, outer, -0.05), p(k, inner, -0.05), p(k + 1, inner, -0.05), p(k + 1, outer, -0.05));
    quad(foot, p(k, outer, -9), p(k, outer, -0.05), p(k + 1, outer, -0.05), p(k + 1, outer, -9));
  }
  for (const k of [0, n]) {
    quad(foot, p(k, outer, -9), p(k, inner, -9), p(k, inner, -0.05), p(k, outer, -0.05));
    quad(foot, p(k, outer, -0.05), p(k, inner, -0.05), p(k, inner, -9), p(k, outer, -9));
  }
  for (const [list, color] of [[pos, 0x8f8a82], [foot, 0x8d857a]] as const) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
    g.computeVertexNormals();
    site.props.addWorld(paint(g, color, { crease: 0, jitter: 0.03 }), 'rough');
  }
  const t = site.at(s + d / 2 + 4, side * lat);
  site.occupy(c.x, c.z, yaw, d, w, 3);
  site.occupy(t.x, t.z, yaw, 9, w, 2);
  site.solid(c.x, c.z, yaw, d, w, y, 9.5);
  // The way in: no rail across the forecourt.
  site.openAt(side, s - 7, s + 7);
  return true;
}
