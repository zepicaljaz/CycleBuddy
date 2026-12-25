import * as THREE from 'three';
import { prepare, type Prepared } from './batch';
import { merge, paint, placement } from './geometry';
import type { Model } from './materials';
import type { Site } from './site';
import { textTexture } from './textures';

/**
 * La Bonette from Jausiers, only there: the restaurant at 18.70 km and what stands on the car park
 * at 1.38 km. The restaurant's two buildings are OpenStreetMap ways 93928587 and 93932700, at their
 * outlines; walls, roof, shutters and the terrace, and the car park's bins, board, tables, blocks and
 * fence, are read off street photos (Panoramax, August 2024). Low poly.
 */
interface House {
  /** Middle of the outline, east and south of the track's origin, metres. */
  x: number;
  z: number;
  /** Direction of the long side; the terrace side is to its right. */
  ux: number;
  uz: number;
  len: number;
  depth: number;
}
const HOUSES: House[] = [
  { x: 1299.5, z: 2901.3, ux: 0.926, uz: -0.38, len: 36.6, depth: 7.4 },
  { x: 1332.3, z: 2886.5, ux: 0.947, uz: -0.322, len: 15.2, depth: 7 },
];
/** Where the restaurant stands along the road, metres. */
const RESTAURANT_M = 18712;
/** Floor under the road: the eaves are a little over the asphalt. */
const FLOOR = 2.3;
const EAVES = 2.7;
const RIDGE = 2;
/** Depth of the gravel terrace on the far side. */
const TERRACE = 9;

const RUBBLE = 0x988c78;
const RUBBLE_DARK = 0x7a7366;
const STONES = [0xa89d89, 0x857c6d, 0xb3a996, 0x8f8a80];
const ROOF = 0x4b4d50;
const ROOF_ALT = 0x54575a;
const SHUTTER = 0xa8322c;
const GLASS = 0x2e3942;
const WOOD = 0x8a6a48;
const BLOCK = 0x9a958a;
const PARASOL = 0xe9e2d0;

type Geo = THREE.BufferGeometry;
type Put = (g: Geo, color: number, mat?: Model[number]['mat']) => void;

function parts(build: (put: Put) => void): Prepared {
  const model: Model = [];
  let seed = 41;
  build((g, color, mat = 'matte') => model.push({ geom: paint(g, color, { crease: 0, jitter: 0.03, seed: seed++ }), mat }));
  return prepare(model);
}

const box = (w: number, h: number, d: number, x: number, y0: number, z: number): Geo => new THREE.BoxGeometry(w, h, d).translate(x, y0 + h / 2, z);

/** A long low rubble house under a dark metal gable roof, red shutters and doors. Long side along x, terrace at +z. */
export const restaurantHouse = (len: number, depth: number, chimney: boolean): Prepared => parts((put) => {
  put(box(len + 0.3, 5, depth + 0.3, 0, -4.9, 0), RUBBLE_DARK, 'rough');
  put(box(len, EAVES, depth, 0, 0, 0), RUBBLE, 'rough');
  const gable = new THREE.Shape([new THREE.Vector2(-depth / 2, 0), new THREE.Vector2(depth / 2, 0), new THREE.Vector2(0, RIDGE - 0.1)]);
  for (const s of [-1, 1]) put(new THREE.ExtrudeGeometry(gable, { depth: 0.3, bevelEnabled: false }).rotateY(Math.PI / 2).translate(s > 0 ? len / 2 - 0.3 : -len / 2, EAVES, 0), RUBBLE, 'rough');
  // Rubble: stones of a few shades standing a little out of the wall, on all four sides.
  const shades: Geo[][] = STONES.map(() => []);
  let r = Math.round(len * 13) % 997;
  const rnd = () => (r = (r * 571 + 131) % 997) / 997;
  for (const [side, w] of [[0, len], [1, len], [2, depth], [3, depth]] as const) {
    const n = Math.round(w * 3.4);
    for (let k = 0; k < n; k++) {
      const u = (rnd() - 0.5) * (w - 0.9), y = 0.05 + rnd() * (EAVES - 0.4), sw = 0.45 + rnd() * 0.5, sh = 0.2 + rnd() * 0.16;
      const s = side % 2 ? -1 : 1;
      shades[k % STONES.length].push(side < 2 ? box(sw, sh, 0.06, u, y, s * (depth / 2)) : box(0.06, sh, sw, s * (len / 2), y, u));
    }
  }
  shades.forEach((g, k) => put(merge(g), STONES[k], 'rough'));
  const half = depth / 2 + 0.55;
  const slope = Math.hypot(half, RIDGE);
  const tilt = Math.atan2(RIDGE, half);
  for (const s of [-1, 1]) {
    put(new THREE.BoxGeometry(len + 0.9, 0.14, slope).rotateX(s * tilt).translate(0, EAVES + RIDGE / 2, (s * half) / 2), s > 0 ? ROOF : ROOF_ALT, 'paint');
    // Standing seams of the sheets.
    const n = Math.round(len / 2.2);
    put(merge(Array.from({ length: n + 1 }, (_, k) => new THREE.BoxGeometry(0.08, 0.08, slope).rotateX(s * tilt).translate(-len / 2 + (k * len) / n, EAVES + RIDGE / 2 + 0.09, (s * half) / 2))), ROOF_ALT, 'paint');
  }
  put(box(len + 0.9, 0.16, 0.4, 0, EAVES + RIDGE - 0.02, 0), ROOF, 'paint');
  const bays = Math.max(3, Math.round(len / 4.2));
  const glass: Geo[] = [], shutters: Geo[] = [];
  for (let k = 0; k < bays; k++) {
    const x = -len / 2 + ((k + 0.5) * len) / bays;
    for (const s of [-1, 1]) {
      const z = s * (depth / 2 + 0.03);
      const door = s > 0 && k % 3 === 1;
      if (door) {
        shutters.push(box(1.3, 2.1, 0.1, x, 0, z));
        continue;
      }
      glass.push(box(1.1, 1.05, 0.08, x, 1, z));
      for (const e of [-1, 1]) shutters.push(box(0.5, 1.15, 0.1, x + e * 0.82, 0.95, z));
    }
  }
  // A window with shutters in each gable end.
  for (const s of [-1, 1]) {
    glass.push(box(0.12, 1.1, 1.2, s * (len / 2 + 0.03), 0.95, -1.5));
    for (const e of [-1, 1]) shutters.push(box(0.14, 1.2, 0.5, s * (len / 2 + 0.03), 0.9, -1.5 + e * 0.86));
  }
  put(merge(glass), GLASS, 'glass');
  put(merge(shutters), SHUTTER, 'paint');
  if (chimney) for (const t of [-0.28, 0.2]) put(box(0.8, 1.5, 0.8, t * len, EAVES + RIDGE - 0.7, -0.9), RUBBLE, 'rough');
});

const picnicTable = (): Prepared => parts((put) => {
  put(box(1.9, 0.07, 0.8, 0, 0.72, 0), WOOD);
  for (const s of [-1, 1]) put(box(1.9, 0.06, 0.28, 0, 0.42, s * 0.72), WOOD);
  put(merge([-0.65, 0.65].flatMap((x) => [box(0.1, 0.75, 0.1, x, -0.05, 0), box(0.1, 0.08, 1.6, x, 0.34, 0)])), RUBBLE_DARK);
});
const parasolTable = (): Prepared => parts((put) => {
  put(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 10).translate(0, 0.74, 0), WOOD);
  put(new THREE.CylinderGeometry(0.04, 0.04, 2.5, 6).translate(0, 1.2, 0), RUBBLE_DARK);
  put(new THREE.ConeGeometry(1.5, 0.55, 8).translate(0, 2.55, 0), PARASOL, 'cloth');
  put(merge([0, 1, 2, 3].flatMap((k) => {
    const x = Math.cos(k * Math.PI / 2 + 0.6) * 0.95, z = Math.sin(k * Math.PI / 2 + 0.6) * 0.95;
    return [box(0.42, 0.06, 0.42, x, 0.42, z), box(0.42, 0.45, 0.06, x * 1.2, 0.45, z * 1.2), box(0.3, 0.46, 0.3, x, -0.04, z)];
  })), SHUTTER);
});
/** A round concrete recycling bin with a coloured lid. */
const recyclingBin = (lid: number): Prepared => parts((put) => {
  put(new THREE.CylinderGeometry(0.72, 0.78, 1.35, 12).translate(0, 0.62, 0), 0xa9a59a, 'rough');
  put(new THREE.CylinderGeometry(0.35, 0.76, 0.42, 12).translate(0, 1.5, 0), lid, 'paint');
  put(box(0.4, 0.22, 0.1, 0, 0.95, -0.74), GLASS);
});
/** A small shelter over a map: two posts, a board facing local -z and a little roof. */
const infoBoard = (): Prepared => parts((put) => {
  put(merge([-1, 1].map((s) => box(0.14, 2.5, 0.14, s * 0.95, -0.2, 0))), WOOD);
  put(box(1.75, 1.15, 0.08, 0, 0.9, 0), WOOD);
  put(box(1.55, 0.95, 0.03, 0, 1, -0.06), 0xdfe6dc);
  put(merge([box(0.7, 0.6, 0.02, -0.35, 1.2, -0.08), box(0.5, 0.35, 0.02, 0.4, 1.3, -0.08)]), 0x6f9a62);
  for (const s of [-1, 1]) put(new THREE.BoxGeometry(2.5, 0.08, 0.75).rotateX(s * 0.5).translate(0, 2.42, s * 0.3), RUBBLE_DARK);
});
const stoneBlock = (k: number): Prepared => parts((put) => {
  put(new THREE.DodecahedronGeometry(0.5, 0).scale(1.25, 0.75, 0.85).rotateY(k * 1.9).translate(0, 0.2, 0), BLOCK, 'rough');
});
/** Gravel under the terrace, on a low stone foot where the slope falls away. */
const gravel = (len: number, depth: number): Prepared => parts((put) => {
  put(box(len, 0.3, depth, 0, -0.24, 0), 0x8f887b, 'rough');
  put(box(len + 0.3, 1.6, depth + 0.3, 0, -1.7, 0), RUBBLE_DARK, 'rough');
});
/** Two metres of post and rail, from x = 0. */
const fence = (): Prepared => parts((put) => {
  put(merge([box(0.13, 1.3, 0.13, 0, -0.3, 0), box(2.05, 0.1, 0.06, 1, 0.42, 0), box(2.05, 0.1, 0.06, 1, 0.8, 0)]), WOOD);
});

export function placeBonette(site: Site): void {
  const { route, field } = site;
  if (!route.def.track || !route.climbs.some((c) => c.id === 'bonette-jausiers')) return;
  const road = route.elevationAt(RESTAURANT_M);

  // The ground under each house and its terrace is one flat shelf.
  const floor = (k: number) => road - FLOOR + k * 0.7;
  const had = field.padData();
  const pads = new Float32Array(had.length + HOUSES.length * 12);
  pads.set(had);
  HOUSES.forEach((h, k) => pads.set([h.ux, h.uz, -h.uz, h.ux, h.x, h.z, -h.len / 2 - 1, h.len / 2 + 1, -h.depth / 2 - 0.6, h.depth / 2 + TERRACE, floor(k), 7], had.length + k * 12));
  field.setPads(pads);
  HOUSES.forEach((h, k) => {
    const yaw = Math.atan2(-h.uz, h.ux), y = floor(k);
    site.props.place(restaurantHouse(h.len, h.depth, k === 0), placement(h.x, y, h.z, yaw));
    site.occupy(h.x, h.z, yaw, h.len, h.depth, 1.5);
    site.solid(h.x, h.z, yaw, h.len, h.depth, y, EAVES + RIDGE);
    if (k) return;
    const out = h.depth / 2 + TERRACE / 2 - 0.4;
    site.props.place(gravel(h.len, TERRACE - 1), placement(h.x - h.uz * out, y, h.z + h.ux * out, yaw));
    // The name board on the gable the riders come up to.
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.75, 3.4),
      new THREE.MeshStandardMaterial({ map: textTexture([{ text: 'RESTAURANT', size: 84, color: '#f4ead2', weight: '800' }], '#6d2a24', 512, 112), roughness: 0.8 }),
    );
    board.position.set(h.x - h.ux * (h.len / 2 + 0.06), y + EAVES + 0.35, h.z - h.uz * (h.len / 2 + 0.06));
    board.rotation.y = yaw;
    board.castShadow = true;
    board.name = 'restaurant-board';
    site.props.group.add(board);
    const table = parasolTable();
    for (let n = 0; n < 6; n++) {
      const a = -12 + n * 4.8, b = h.depth / 2 + 3.2 + (n % 2) * 2.4;
      const x = h.x + h.ux * a - h.uz * b, z = h.z + h.uz * a + h.ux * b;
      site.props.place(table, placement(x, y + 0.08, z, n));
    }
  });
  for (const h of HOUSES) site.props.clearing(h.x, h.z, 28);

  // The car park at 1.38 km, on the left: `lat` metres from the middle of the road.
  const put = (model: Prepared, m: number, lat: number, turn = 0) => {
    const p = route.sample(m);
    const x = p.x + p.tz * lat, z = p.z - p.tx * lat;
    site.props.place(model, placement(x, field.heightAt(x, z), z, Math.atan2(-p.tz, p.tx) + turn));
  };
  // Local -z faces away from the road on this side: what one reads or drops into is turned round.
  [0x2f7d4a, 0xd9b52e, 0x2f6fae].forEach((lid, k) => put(recyclingBin(lid), 1391 - k * 2, 13.4 - k * 0.3, Math.PI));
  put(infoBoard(), 1366, 16.2, Math.PI);
  for (const [k, m] of [1360, 1370.5, 1379].entries()) put(picnicTable(), m, 20.5 + (k % 2) * 1.4, 0.3 * k);
  for (let k = 0; k < 7; k++) put(stoneBlock(k), 1359 + k * 3.4 + (k % 2) * 0.5, 17.9 + Math.sin(k) * 0.3);
  const rail = fence();
  for (let m = 1356; m < 1384; m += 2) put(rail, m, 23.4);
  const mid = route.sample(1372);
  site.props.clearing(mid.x + mid.tz * 13, mid.z - mid.tx * 13, 13);
  // The Plan d'eau de Siguret shows from the road: no trees on the strip in front of it.
  for (const [m, lat] of [[225, 22], [225, 44], [250, 22], [250, 42], [275, 22], [300, 22], [300, 40], [325, 22]]) {
    const p = route.sample(m);
    site.props.clearing(p.x + p.tz * lat, p.z - p.tx * lat, 15);
  }
}
