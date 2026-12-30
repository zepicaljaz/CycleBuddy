import * as THREE from 'three';
import { ROUTE_DS } from '../routes/route';
import { placement } from './geometry';
import { archWindow, box, face, finish, FLOOR, Kit, type Building, type Side } from './houseKit';
import { EDGE, type Site } from './site';

/**
 * Landmarks of the real routes, each drawn after photographs (Wikimedia Commons) and standing at its
 * OpenStreetMap position: the towers and the border stone on the Vaalserberg, the sanctuary, museum and
 * cyclists' monument on the Ghisallo, the castles of Duingt, Annecy and Carros, Matisse's chapel in Vence,
 * the sanctuary of Els Àngels, the charterhouse of Valldemossa and the church of Deià. They go up before the
 * towns, so no plain house takes their place. How each one looks and where it was found: docs/REAL_ROUTES_DETAILS.md.
 */

const cyl = (r0: number, r1: number, h: number, n: number, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r1, r0, h, n).translate(x, y + h / 2, z);
const cone = (r: number, h: number, n: number, x = 0, y = 0, z = 0) => new THREE.ConeGeometry(r, h, n).translate(x, y + h / 2, z);
/** A beam from a to b. */
function beam(k: Kit, a: [number, number, number], b: [number, number, number], r: number, color: number, mat: 'metal' | 'matte' | 'rough' = 'metal'): void {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b);
  const l = p.distanceTo(q);
  const m = new THREE.Matrix4().compose(p.clone().lerp(q, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()), new THREE.Vector3(1, 1, 1));
  k.add(new THREE.CylinderGeometry(r, r, l, 6).applyMatrix4(m), mat, color);
}
/** Plain dark windows in rows on the given sides of a block. */
function windows(k: Kit, d: number, w: number, y0: number, floors: number, step: number, gap: number, sides: Side[], frame = 0xd8d0c0, x = 0, z = 0): void {
  for (const side of sides) {
    const len = side === 0 || side === 2 ? w : d;
    const n = Math.max(1, Math.floor(len / gap));
    const f = face(side, d, w).premultiply(new THREE.Matrix4().makeTranslation(x, 0, z));
    for (let q = 0; q < floors; q++) for (let i = 0; i < n; i++) {
      const u = -len / 2 + (len * (i + 0.5)) / n, y = y0 + q * step;
      k.add(box(u - 0.62, u + 0.62, y - 0.12, y + 1.62, -0.03, 0.03).applyMatrix4(f), 'matte', frame);
      k.add(box(u - 0.48, u + 0.48, y, y + 1.5, 0, 0.05).applyMatrix4(f), 'glass', 0x27323e);
    }
  }
}
/** Battlements round a circle or a square. */
function battlements(k: Kit, r: number, y: number, n: number, color: number, x: number, z: number): void {
  for (let i = 0; i < n; i += 1) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    k.add(box(-0.3, 0.3, 0, 1, -0.62 * (r / 4), 0.62 * (r / 4)).rotateY(-a).translate(x + Math.cos(a) * (r - 0.25), y, z + Math.sin(a) * (r - 0.25)), 'rough', color);
  }
}

/** Koning Boudewijntoren: a slim pale shaft with glass bands and open stairs, an eight-sided two-storey pod at 50 m, a mast to 68 m. */
function boudewijntoren(): Building {
  const k = new Kit();
  const PALE = 0xb9bec2, DARK = 0x4a5057;
  k.add(box(-4.4, 4.4, -4, 0.5, -4.4, 4.4), 'rough', 0x8d8a84);
  k.add(box(-2.7, 2.7, 0.4, 44, -2.7, 2.7), 'matte', PALE);
  for (const side of [0, 1, 2, 3] as Side[]) for (const [a, b] of [[6, 13], [17, 24], [28, 34]]) k.add(box(-1.7, 1.7, a, b, 0, 0.06).applyMatrix4(face(side, 5.4, 5.4)), 'glass', 0x55757c);
  // The open stair up the back and its three landings.
  for (const y of [15, 26, 37]) {
    k.add(box(-4.6, 4.6, y, y + 0.25, -4.2, 4.2), 'metal', DARK);
    for (const s of [-1, 1]) for (const o of [0.55, 1.05]) {
      k.add(box(-4.6, 4.6, y + o, y + o + 0.07, s * 4.15 - 0.04, s * 4.15 + 0.04), 'metal', DARK);
      k.add(box(s * 4.55 - 0.04, s * 4.55 + 0.04, y + o, y + o + 0.07, -4.2, 4.2), 'metal', DARK);
    }
  }
  for (let y = 0.5; y < 43; y += 3.6) {
    const s = Math.round((y - 0.5) / 3.6) % 2 ? 1 : -1;
    beam(k, [-3.6, y, -3.2 * s], [-3.6, Math.min(44, y + 3.6), 3.2 * s], 0.16, DARK);
  }
  for (const z of [-3.6, 3.6]) k.add(box(-4.4, -4.2, 0.4, 44, z - 0.1, z + 0.1), 'metal', DARK);
  // The pod: a widening underside, two glass rings under wide eaves, an open deck on top.
  const oct = (r0: number, r1: number, h: number, y: number) => cyl(r0, r1, h, 8, 0, y).rotateY(Math.PI / 8);
  k.add(oct(3.2, 7, 2.6, 43), 'matte', 0x7d848a);
  k.add(oct(6.9, 6.9, 2.2, 45.6), 'glass', 0x4c6f86);
  k.add(oct(8.2, 8.2, 0.4, 47.8), 'matte', PALE);
  k.add(oct(5.6, 5.6, 1.9, 48.2), 'glass', 0x4c6f86);
  k.add(oct(9, 6.2, 1.1, 50), 'matte', 0x5a6168);
  for (const o of [0.6, 1.15]) k.add(oct(6.1, 6.1, 0.08, 51 + o), 'metal', DARK);
  k.add(cone(2.4, 3, 8, 0, 51), 'matte', PALE);
  k.add(cyl(0.22, 0.08, 14.5, 6, 0, 53.5), 'metal', DARK);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    beam(k, [0, 55, 0], [Math.cos(a) * 3.4, 57, Math.sin(a) * 3.4], 0.07, DARK);
  }
  return finish(k, 9, 9, 68);
}

/** Wilhelminatoren (2011): a slim concrete shaft wrapped in a zigzag of wooden stairs, a wooden box on top with a glass walkway out of it. */
function wilhelminatoren(): Building {
  const k = new Kit();
  const WOOD = 0xb98a5e, POST = 0xb4b0a8;
  k.add(box(-3.6, 3.6, -3, 0.3, -3.6, 3.6), 'rough', 0x9a958c);
  k.add(box(-1.5, 1.5, 0.2, 31, -1.7, 1.7), 'rough', POST);
  // A flight up each front, a wrapped landing at each turn.
  const flight = 5.2;
  for (let q = 0; q < 5; q++) {
    const y = 1 + q * flight, s = q % 2 ? -1 : 1;
    for (const x of [2.3, -2.3]) {
      const m = new THREE.Matrix4().makeRotationX(-s * Math.sign(x) * Math.atan2(flight - 1, 6.4)).setPosition(x, y + flight / 2, 0);
      k.add(box(-0.75, 0.75, -0.7, 0.7, -3.7, 3.7).applyMatrix4(m), 'matte', WOOD);
    }
    for (const z of [-3.4, 3.4]) k.add(box(-3.05, 3.05, y + (z * s > 0 ? flight - 1.3 : -0.4), y + (z * s > 0 ? flight : 0.9), z - 0.75, z + 0.75), 'matte', q % 2 ? 0xad7f54 : WOOD);
  }
  k.add(box(-3.9, 3.9, 27.6, 29.2, -4.1, 4.1), 'matte', WOOD);
  k.add(box(-3.6, 3.6, 29.2, 31.4, -3.8, 3.8), 'glass', 0x3f5a66);
  k.add(box(-4.2, 4.2, 31.4, 31.9, -4.4, 4.4), 'matte', 0xa87c52);
  // The skywalk.
  k.add(box(3.9, 9.4, 29, 29.2, -1.1, 1.1), 'glass', 0x7ea0ac);
  for (const z of [-1.1, 1.1]) for (const y of [29.7, 30.2]) k.add(box(3.9, 9.4, y, y + 0.08, z - 0.04, z + 0.04), 'metal', 0x5d6066);
  k.add(box(9.32, 9.42, 29.2, 30.28, -1.1, 1.1), 'glass', 0x7ea0ac);
  return finish(k, 9, 9, 33);
}

/** The border stone where three countries meet, on its round of paving, with the three flags. */
function threeCountries(): Building {
  const k = new Kit();
  k.add(cyl(3.6, 3.6, 0.16, 20, 0, -0.06), 'rough', 0xa9a196);
  k.add(cyl(2.2, 2.2, 0.06, 20, 0, 0.1), 'rough', 0x8c857b);
  k.add(cyl(0.36, 0.26, 1.35, 8, 0, 0.14), 'rough', 0xc9c3b6);
  k.add(cone(0.26, 0.22, 8, 0, 1.49), 'rough', 0xc9c3b6);
  // Belgium, the Netherlands, Germany.
  const flags: [number, number, number][][] = [[[0x1c1c1e, 0, 1], [0xf2c21e, 1, 1], [0xc8262c, 2, 1]], [[0xae1c28, 0, 0], [0xf4f4f2, 1, 0], [0x21468b, 2, 0]], [[0x1c1c1e, 0, 0], [0xc8262c, 1, 0], [0xf2c21e, 2, 0]]];
  flags.forEach((bands, i) => {
    const z = (i - 1) * 2.1, x = -2.6;
    k.add(cyl(0.06, 0.045, 7.2, 6, x, 0, z), 'metal', 0xdfe2e4);
    for (const [c, n, upright] of bands) {
      if (upright) k.add(box(x - 0.02, x + 0.02, 5.7, 7, z + 0.06 + n * 0.62, z + 0.06 + (n + 1) * 0.62), 'cloth', c);
      else k.add(box(x - 0.02, x + 0.02, 7 - (n + 1) * 0.433, 7 - n * 0.433, z + 0.06, z + 1.92), 'cloth', c);
    }
  });
  return finish(k, 7.2, 7.2, 7.3);
}

/** Santuario della Madonna del Ghisallo: a white front with a three-arched porch, three mosaics under a wide dark gable, a square bell tower of rough stone. */
function ghisallo(): Building {
  const k = new Kit();
  const WHITE = 0xe9e6dd, STONE = 0x8c8475, ROOF = 0x5a4a40;
  const d = 17, w = 8.6, h = 7;
  k.add(box(-d / 2 - 0.1, d / 2 + 0.1, -3, FLOOR, -w / 2 - 0.1, w / 2 + 0.1), 'rough', STONE);
  // The nave, and the porch before it on two columns.
  const nave = 3.4;
  k.add(box(-d / 2, d / 2 - nave, 0.3, h, -w / 2, w / 2), 'matte', WHITE);
  k.add(box(d / 2 - nave, d / 2, 4, h, -w / 2, w / 2), 'matte', WHITE);
  const f = face(0, d, w);
  for (const u of [-1, 1]) {
    k.add(box(u * (w / 2) - u * 0.75, u * (w / 2), 0.3, 4, 0.02, -nave).applyMatrix4(f), 'matte', WHITE);
    k.add(cyl(0.2, 0.17, 2.2, 10, d / 2 - 0.25, FLOOR, u * 1.28), 'rough', 0xb9b1a2);
    k.add(box(d / 2 - 0.5, d / 2, 2.7, 2.92, u * 1.28 - 0.27, u * 1.28 + 0.27), 'rough', 0xc9c1b2);
  }
  // Arches: the wall over them, built of upright strips under a round head.
  const spans: [number, number][] = [[-3.55, -1.45], [-1.11, 1.11], [1.45, 3.55]];
  for (let u = -3.6; u < 3.6; u += 0.24) {
    const m = u + 0.12;
    const at = spans.find(([a, b]) => m > a && m < b);
    const y = at ? 2.9 + Math.sqrt(Math.max(0, ((at[1] - at[0]) / 2) ** 2 - (m - (at[0] + at[1]) / 2) ** 2)) : 2.9;
    k.add(box(u, u + 0.24, y, 4.05, -0.55, -0.05).applyMatrix4(f), 'matte', WHITE);
  }
  // The porch lies in shade.
  k.add(box(-w / 2 + 0.75, w / 2 - 0.75, FLOOR, 4, -0.04, 0.02).applyMatrix4(face(0, d - 2 * nave, w)), 'matte', 0xb3ab9c);
  k.add(box(-0.7, 0.7, FLOOR, 3, 0, 0.06).applyMatrix4(face(0, d - 2 * nave, w)), 'matte', 0x4d3526);
  for (const u of [-2.6, 2.6]) k.add(box(u - 0.4, u + 0.4, 1.5, 2.7, 0, 0.06).applyMatrix4(face(0, d - 2 * nave, w)), 'glass', 0x27323e);
  // Mosaics.
  [[-2.5, 0x9c7a4c], [0, 0xb99a6c], [2.5, 0x9c7a4c]].forEach(([u, c]) => {
    k.add(box(u - 1.1, u + 1.1, 4.65, 6.55, -0.02, 0.05).applyMatrix4(f), 'matte', 0xcfc4aa);
    k.add(box(u - 0.98, u + 0.98, 4.77, 6.43, 0, 0.07).applyMatrix4(f), 'matte', c);
    k.add(box(u - 0.3, u + 0.3, 4.9, 6.2, 0, 0.09).applyMatrix4(f), 'matte', u === 0 ? 0x6e4a3a : 0x5f5238);
  });
  gable(k, d, w, h, 0.42, ROOF, WHITE, 1.3, 1.1);
  // Bell tower, on the left of the front and behind it.
  const tx = -2.4, tz = w / 2 + 1.5, tw = 2.9, th = 13.4;
  k.add(box(tx - tw / 2, tx + tw / 2, -3, th, tz - tw / 2, tz + tw / 2), 'rough', STONE);
  let c = 0;
  for (const side of [0, 1, 2, 3] as Side[]) {
    const g = face(side, tw, tw).premultiply(new THREE.Matrix4().makeTranslation(tx, 0, tz));
    for (let y = 0.6; y < th - 3; y += 0.62) for (let u = -tw / 2 + ((y * 7) % 0.6); u < tw / 2 - 0.4; u += 0.74) k.add(box(u, u + 0.6, y, y + 0.5, -0.04, 0.01).applyMatrix4(g), 'rough', [0x7c7466, 0x9a9181, 0x877e6e][c++ % 3]);
    archWindow(k, g, 0, th - 2.4, 0.95, 1.1, 0x15171a);
  }
  k.add(box(tx - tw / 2 - 0.3, tx + tw / 2 + 0.3, th, th + 0.2, tz - tw / 2 - 0.3, tz + tw / 2 + 0.3), 'rough', 0xa79d8a);
  k.add(cone((tw / 2 + 0.4) * Math.SQRT2, 0.9, 4).rotateY(Math.PI / 4).translate(tx, th + 0.2, tz), 'rough', ROOF);
  // The sacristy between the two.
  k.add(box(-6.4, -3.9, -2, 4.4, w / 2, w / 2 + 3), 'rough', STONE);
  k.add(box(-6.8, -3.7, 4.4, 4.7, w / 2, w / 2 + 3.4), 'rough', ROOF);
  // Champions' busts on their stones in the forecourt.
  for (const [x, z] of [[d / 2 + 5, 4.4], [d / 2 + 7.4, 5], [d / 2 + 9.6, 5.4]]) {
    k.add(cyl(0.55, 0.42, 2.1, 4, x, -0.4, z), 'rough', 0xd5cfc0);
    k.add(new THREE.SphereGeometry(0.24, 8, 6).translate(x, 2.05, z), 'metal', 0x4d4334);
    k.add(box(x - 0.17, x + 0.17, 1.65, 1.86, z - 0.28, z + 0.28), 'metal', 0x4d4334);
  }
  return finish(k, d, w + 6.2, th + 1.2, 0);
}

/** A gable roof along x in a set colour (gableRoof takes the region's roof tint). */
function gable(k: Kit, d: number, w: number, y0: number, pitch: number, roof: number, wall: number, eave: number, verge: number, x = 0, z = 0): number {
  const rise = (w / 2) * Math.tan(pitch);
  const t = 0.22;
  for (const s of [-1, 1]) {
    const run = w / 2 + eave;
    const shape = new THREE.Shape([new THREE.Vector2(0, rise), new THREE.Vector2(0, rise + t), new THREE.Vector2(s * run, t - eave * Math.tan(pitch)), new THREE.Vector2(s * run, -eave * Math.tan(pitch))]);
    k.add(new THREE.ExtrudeGeometry(shape, { depth: d + verge * 2, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x - d / 2 - verge, y0, z), 'rough', roof);
  }
  for (const s of [-1, 1]) {
    const tri = new THREE.Shape([new THREE.Vector2(-w / 2, -0.05), new THREE.Vector2(w / 2, -0.05), new THREE.Vector2(0, rise)]);
    k.add(new THREE.ExtrudeGeometry(tri, { depth: 0.25, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x + (s > 0 ? d / 2 - 0.25 : -d / 2), y0, z), 'matte', wall);
  }
  return rise;
}

/** A hipped roof with a flat ridge. */
function hip(k: Kit, d: number, w: number, y: number, h: number, color: number, x = 0, z = 0, eave = 0.4): void {
  const D = d / 2 + eave, W = w / 2 + eave;
  const r = Math.max(0.05, Math.abs(D - W)), alongX = D >= W;
  const top = alongX ? [r, 0.05] : [0.05, r];
  const g = new THREE.BufferGeometry();
  const v = [[-D, 0, -W], [D, 0, -W], [D, 0, W], [-D, 0, W], [-top[0], h, -top[1]], [top[0], h, -top[1]], [top[0], h, top[1]], [-top[0], h, top[1]]];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3));
  g.setIndex([0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0, 4, 7, 6, 4, 6, 5, 0, 1, 2, 0, 2, 3]);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  flat.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((flat.attributes.position.count) * 2), 2));
  k.add(flat.translate(x, y, z), 'rough', color);
}

/** The bronze group before the sanctuary: a rider with an arm to the sky, another fallen beside his wheel. */
function cyclists(): Building {
  const k = new Kit();
  const B = 0x5c5138;
  k.add(box(-1.6, 1.6, -1, 1.1, -2.6, 2.6), 'rough', 0xb4ab9a);
  const wheel = (x: number, y: number, z: number, lie = false) => {
    const g = new THREE.TorusGeometry(0.62, 0.05, 5, 18);
    k.add((lie ? g.rotateX(Math.PI / 2) : g.rotateY(Math.PI / 2)).translate(x, y, z), 'metal', B);
  };
  const y = 1.1;
  wheel(0, y + 0.66, 1.05); wheel(0, y + 0.66, -0.75);
  const p = { crank: [0, y + 0.55, 0.05], seat: [0, y + 1.5, -0.3], head: [0, y + 1.5, 0.75], rear: [0, y + 0.66, -0.75], front: [0, y + 0.66, 1.05] } as Record<string, [number, number, number]>;
  for (const [a, b] of [['crank', 'seat'], ['crank', 'head'], ['seat', 'head'], ['rear', 'crank'], ['rear', 'seat'], ['head', 'front']]) beam(k, p[a], p[b], 0.05, B);
  // Rider.
  const hip: [number, number, number] = [0, y + 1.62, -0.25], neck: [number, number, number] = [0, y + 2.35, 0.25];
  beam(k, hip, neck, 0.2, B);
  k.add(new THREE.SphereGeometry(0.19, 8, 6).translate(0, y + 2.68, 0.36), 'metal', B);
  beam(k, neck, [0.24, y + 2.85, 0.7], 0.07, B); beam(k, [0.24, y + 2.85, 0.7], [0.3, y + 3.5, 0.8], 0.06, B);
  beam(k, neck, [-0.2, y + 1.62, 0.8], 0.07, B);
  for (const s of [-1, 1]) { beam(k, hip, [0.13 * s, y + 1.25 + s * 0.15, 0.25], 0.1, B); beam(k, [0.13 * s, y + 1.25 + s * 0.15, 0.25], [0.13 * s, y + 0.55 + s * 0.15, 0.05], 0.08, B); }
  // The fallen one.
  wheel(-0.8, y + 0.12, -1.9, true);
  beam(k, [0.7, y + 0.25, -1.2], [0.4, y + 0.75, -1.8], 0.19, B);
  k.add(new THREE.SphereGeometry(0.18, 8, 6).translate(0.25, y + 0.95, -2.05), 'metal', B);
  beam(k, [0.7, y + 0.2, -1.2], [-0.3, y + 0.15, -1.3], 0.1, B);
  return finish(k, 3.2, 5.2, 4.7);
}

/** Château de Duingt: a pale steep-roofed house on the lake with a tall round tower and corner turrets. */
function duingt(): Building {
  const k = new Kit();
  const PALE = 0xd9d3c4, SLATE = 0x565c66;
  const d = 13, w = 21, h = 11.5;
  k.add(box(-d / 2, d / 2, -6, h, -w / 2, w / 2), 'matte', PALE);
  k.add(box(-d / 2 - 3, d / 2 + 3, -8, 0.7, -w / 2 - 4, w / 2 + 4), 'rough', 0xa49c8c);
  windows(k, d, w, 2, 3, 3.2, 3.4, [0, 1, 2, 3]);
  hip(k, d, w, h, 7.5, SLATE);
  for (const s of [0, 2] as Side[]) for (const u of [-5, 0, 5]) {
    const f = face(s, d, w);
    k.add(box(u - 0.8, u + 0.8, h + 0.4, h + 2.6, -1.6, -0.2).applyMatrix4(f), 'matte', PALE);
    k.add(box(u - 0.45, u + 0.45, h + 0.8, h + 2.1, -0.2, -0.14).applyMatrix4(f), 'glass', 0x27323e);
    k.add(cone(1.3, 1.4, 4).rotateY(Math.PI / 4).translate(u, h + 2.6, -1).applyMatrix4(f), 'rough', SLATE);
  }
  for (const [x, z] of [[d / 2, w / 2], [-d / 2, w / 2]]) {
    k.add(cyl(1.5, 1.5, h + 2, 12, x, 0, z), 'matte', PALE);
    k.add(cone(1.9, 4.6, 12, x, h + 2, z), 'rough', SLATE);
  }
  // The round tower.
  const tx = -1, tz = -w / 2 - 1.8, th = 23.5;
  k.add(cyl(3.5, 3.3, th + 6, 18, tx, -6, tz), 'rough', 0xcfc8b7);
  k.add(cyl(3.3, 3.95, 1.1, 18, tx, th - 0.2, tz), 'rough', 0xc2baa8);
  k.add(cyl(3.95, 3.95, 0.9, 18, tx, th + 0.9, tz), 'rough', 0xcfc8b7);
  battlements(k, 3.95, th + 1.8, 14, 0xcfc8b7, tx, tz);
  for (const y of [6, 12, 18]) for (const a of [0, Math.PI / 2, -Math.PI / 2]) k.add(box(-0.08, 0.08, 0, 1.5, -0.3, 0.3).rotateY(-a).translate(tx + Math.cos(a) * 3.42, y, tz + Math.sin(a) * 3.42), 'glass', 0x27323e);
  return finish(k, d + 6, w + 9, th + 4);
}

/** Château d'Annecy: a square keep under a slate cap over long brown-roofed wings with two towers. */
function annecy(): Building {
  const k = new Kit();
  const GREY = 0xbdb5a4, SLATE = 0x4f545c, TILE = 0x7a4a38;
  k.add(box(-9, 9, -12, 12, -26, 14), 'rough', GREY);
  windows(k, 18, 40, 4, 2, 4, 5, [0, 2], 0xcfc7b6, 0, -6);
  hip(k, 18, 40, 12, 8.5, TILE, 0, -6);
  k.add(box(-6, 6, -12, 24, 15, 27), 'rough', 0xb3ab9a);
  windows(k, 12, 12, 8, 3, 5, 5, [0, 1, 2, 3], 0xcfc7b6, 0, 21);
  for (const side of [0, 1, 2, 3] as Side[]) for (let u = -6; u <= 6; u += 1.2) k.add(box(u - 0.25, u + 0.25, 22.6, 24, 0, 0.7).applyMatrix4(face(side, 12, 12).premultiply(new THREE.Matrix4().makeTranslation(0, 0, 21))), 'rough', 0xa59d8c);
  k.add(box(-6.8, 6.8, 24, 25.6, 14.2, 27.8), 'rough', GREY);
  hip(k, 13.6, 13.6, 25.6, 6.5, SLATE, 0, 21);
  for (const [z, h] of [[-22, 19], [6, 18]]) {
    k.add(box(6, 13, -12, h, z - 3.5, z + 3.5), 'rough', 0xc6beac);
    windows(k, 7, 7, 6, 2, 5, 4, [0, 1, 3], 0xd8d0c0, 9.5, z);
    hip(k, 7, 7, h, 5.4, TILE, 9.5, z);
  }
  return finish(k, 26, 54, 32);
}

/** Château de Carros: a plain stone block with a round tower at each corner, over the village. */
function carros(): Building {
  const k = new Kit();
  const STONE = 0xc2b295;
  k.add(box(-10, 10, -10, 14, -13, 13), 'rough', STONE);
  windows(k, 20, 26, 2.5, 4, 3, 4.4, [0, 1, 2, 3], 0xa99a7e);
  hip(k, 20, 26, 14, 2.6, 0xb07a58);
  for (const x of [-10, 10]) for (const z of [-13, 13]) {
    k.add(cyl(3.6, 3.3, 26, 16, x, -10, z), 'rough', 0xb9a98c);
    k.add(cyl(3.7, 3.7, 0.5, 16, x, 15.6, z), 'rough', 0xd0c2a6);
    k.add(cone(3.9, 1.5, 16, x, 16.1, z), 'rough', 0xb07a58);
  }
  return finish(k, 27, 33, 18);
}

/** Matisse's Chapelle du Rosaire: a low white gable under white and blue tiles, a blue roundel over the door, a wrought-iron spire with crescents. */
function rosaire(): Building {
  const k = new Kit();
  const WHITE = 0xf1f0ea, BLUE = 0x2f62b0, IRON = 0x26282b;
  const d = 15, w = 8, h = 4.8;
  k.add(box(-d / 2, d / 2, -3, h, -w / 2, w / 2), 'matte', WHITE);
  const rise = gable(k, d, w, h, 0.36, WHITE, WHITE, 0.35, 0.25);
  // The blue pattern of the roof.
  for (const s of [-1, 1]) for (let x = -d / 2 + 0.6; x < d / 2 - 0.6; x += 1.5) for (let q = 0; q < 3; q++) {
    const u = 0.7 + q * 1.25 + ((Math.round(x / 1.5) & 1) ? 0.5 : 0);
    k.add(box(-0.32, 0.32, 0.22, 0.27, -0.3, 0.3).rotateX(s * 0.36).translate(x, h + rise - u * Math.tan(0.36) + 0.01, s * u), 'matte', BLUE);
  }
  const f = face(0, d, w);
  k.add(new THREE.TorusGeometry(0.72, 0.06, 5, 22).translate(0, h + 0.1, 0.05).applyMatrix4(f), 'matte', BLUE);
  k.add(box(-0.05, 0.05, h - 0.4, h + 0.5, 0, 0.06).applyMatrix4(f), 'matte', BLUE);
  k.add(new THREE.TorusGeometry(0.22, 0.04, 5, 14).translate(0, h + 0.42, 0.05).applyMatrix4(f), 'matte', BLUE);
  k.add(box(-1.3, 1.3, 0.1, 3.5, 0, 0.25).applyMatrix4(f), 'foliage', 0x35552c);
  k.add(box(-0.75, 0.75, 0.1, 2.6, 0, 0.3).applyMatrix4(f), 'rough', 0x3d3b38);
  for (const side of [1, 3] as Side[]) for (const u of [-5, -3.4, -1.8, -0.2, 1.4, 3]) k.add(box(u - 0.35, u + 0.35, 0.8, 3.9, -0.02, 0.04).applyMatrix4(face(side, d, w)), 'glass', 0x3f7f9c);
  // The spire: about twelve metres of iron.
  const y = h + rise + 0.1;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    beam(k, [Math.cos(a) * 1.05, y - 0.3, Math.sin(a) * 1.05], [Math.cos(a) * 0.35, y + 1.7, Math.sin(a) * 0.35], 0.05, IRON);
    beam(k, [Math.cos(a) * 0.35, y + 1.7, Math.sin(a) * 0.35], [0, y + 2.8, 0], 0.05, IRON);
  }
  k.add(cyl(0.26, 0.12, 0.42, 8, 0, y + 1.2), 'metal', 0x6d5b34);
  k.add(cyl(0.06, 0.03, 9, 6, 0, y + 2.6), 'metal', IRON);
  const moon = (yy: number, r: number) => k.add(new THREE.TorusGeometry(r, 0.045, 5, 12, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2).translate(0, yy, 0), 'metal', 0xb08d3c);
  moon(y + 5.2, 0.5); moon(y + 7.2, 0.42); moon(y + 11.4, 0.36);
  k.add(box(-0.04, 0.04, y + 8.9, y + 8.98, -0.6, 0.6), 'metal', 0xb08d3c);
  return finish(k, d + 0.6, w + 0.8, y + 11.6);
}

/** Santuari dels Àngels: a long white house of three floors with the church's plain gable at one end. */
function angels(): Building {
  const k = new Kit();
  const WHITE = 0xece7da, TILE = 0xb5765a;
  k.add(box(-6, 6, -5, 10.2, -17, 9), 'matte', WHITE);
  windows(k, 12, 26, 1.6, 3, 3.1, 4.2, [0, 1, 2, 3], 0xcbbfa6, 0, -4);
  gableAlongZ(k, 12, 26, 10.2, 0.3, TILE, WHITE, 0, -4);
  // The church.
  k.add(box(-9, 7.2, -5, 11, 9, 19), 'matte', WHITE);
  gable(k, 16.2, 10, 11, 0.36, TILE, WHITE, 0.35, 0.25, -0.9, 14);
  const f = face(0, 14.4, 10).premultiply(new THREE.Matrix4().makeTranslation(0, 0, 14));
  k.add(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 16).rotateX(Math.PI / 2).translate(0, 8.6, 0.02).applyMatrix4(f), 'rough', 0xbfae8c);
  k.add(new THREE.CylinderGeometry(0.7, 0.7, 0.1, 16).rotateX(Math.PI / 2).translate(0, 8.6, 0.04).applyMatrix4(f), 'glass', 0x33445a);
  k.add(box(-1.5, 1.5, 0.1, 4.2, -0.02, 0.18).applyMatrix4(f), 'rough', 0xbfae8c);
  k.add(box(-0.5, 0.5, 4.2, 5.7, -0.02, 0.18).applyMatrix4(f), 'rough', 0xbfae8c);
  k.add(box(-0.9, 0.9, 0.1, 3.1, 0, 0.24).applyMatrix4(f), 'rough', 0x53392a);
  // A small bell gable.
  for (const z of [13.2, 14.8]) k.add(box(6.4, 7, 12, 14.4, z - 0.22, z + 0.22), 'matte', WHITE);
  k.add(box(6.3, 7.1, 14.3, 14.9, 12.8, 15.2), 'matte', WHITE);
  k.add(cyl(0.42, 0.2, 0.7, 8, 6.7, 13.3, 14), 'metal', 0x5e5338);
  return finish(k, 18, 36, 15);
}

function gableAlongZ(k: Kit, d: number, w: number, y: number, pitch: number, roof: number, wall: number, x: number, z: number): void {
  const part = new Kit();
  gable(part, w, d, y, pitch, roof, wall, 0.5, 0.3);
  for (const g of part.parts) k.parts.push({ ...g, geom: g.geom.rotateY(Math.PI / 2).translate(x, 0, z) });
}

/** The charterhouse of Valldemossa: a great plain church of golden stone, and its square tower with a balustrade and a green and white tiled cap. */
function cartoixa(): Building {
  const k = new Kit();
  const GOLD = 0xc7a878, TILE = 0xb08058, GREEN = 0x3f8f78, CREAM = 0xe6dcc2;
  k.add(box(-20, 14, -6, 14, -7.5, 7.5), 'rough', GOLD);
  gable(k, 34, 15, 14, 0.36, TILE, GOLD, 0.5, 0.2, -3, 0);
  for (const s of [-1, 1]) {
    k.add(box(-20, 12, -6, 8, s * 7.5, s * 12), 'rough', 0xbd9e70);
    k.add(box(-20.4, 12.4, 8, 8.4, s * 7.4, s * 12.5), 'rough', TILE);
    for (const u of [-14, -7, 0, 7]) archWindow(k, face(s > 0 ? 1 : 3, 34, 15), u, 9.8, 1.1, 1.6);
  }
  // The long cloister wing.
  k.add(box(-52, -20, -6, 7.5, -6, 6), 'rough', 0xcdb086);
  gable(k, 32, 12, 7.5, 0.34, TILE, 0xcdb086, 0.4, 0.2, -36, 0);
  windows(k, 32, 12, 3.4, 1, 3, 4, [1, 3], 0xb39466, -36, 0);
  const tx = 10, tz = 11, tw = 5.2, th = 24;
  k.add(box(tx - tw / 2, tx + tw / 2, -6, th, tz - tw / 2, tz + tw / 2), 'rough', GOLD);
  for (const side of [0, 1, 2, 3] as Side[]) {
    const f = face(side, tw, tw).premultiply(new THREE.Matrix4().makeTranslation(tx, 0, tz));
    for (const u of [-0.95, 0.95]) archWindow(k, f, u, th - 4, 0.95, 1.8, 0x15171a);
    k.add(box(-tw / 2, tw / 2, th - 0.9, th - 0.4, 0, 0.12).applyMatrix4(f), 'matte', GREEN);
  }
  k.add(box(tx - 3.3, tx + 3.3, th, th + 0.4, tz - 3.3, tz + 3.3), 'matte', CREAM);
  for (let u = -3; u <= 3.01; u += 0.75) for (const [x, z] of [[u, 3.05], [u, -3.05], [3.05, u], [-3.05, u]]) k.add(cyl(0.12, 0.1, 0.9, 6, tx + x, th + 0.4, tz + z), 'matte', CREAM);
  for (const s of [-1, 1]) {
    k.add(box(tx - 3.2, tx + 3.2, th + 1.3, th + 1.5, tz + s * 3.05 - 0.15, tz + s * 3.05 + 0.15), 'matte', CREAM);
    k.add(box(tx + s * 3.05 - 0.15, tx + s * 3.05 + 0.15, th + 1.3, th + 1.5, tz - 3.2, tz + 3.2), 'matte', CREAM);
    for (const z of [-3.05, 3.05]) k.add(cone(0.28, 1.1, 6, tx + s * 3.05, th + 1.5, tz + z), 'matte', CREAM);
  }
  k.add(box(tx - 1.9, tx + 1.9, th + 0.4, th + 3, tz - 1.9, tz + 1.9), 'matte', GREEN);
  for (const side of [0, 1, 2, 3] as Side[]) archWindow(k, face(side, 3.8, 3.8).premultiply(new THREE.Matrix4().makeTranslation(tx, 0, tz)), 0, th + 1, 0.8, 0.9, 0x20342f);
  const cap = (r0: number, r1: number, h: number, y: number, c: number) => k.add(new THREE.CylinderGeometry(r1 * Math.SQRT2, r0 * Math.SQRT2, h, 4).rotateY(Math.PI / 4).translate(tx, y + h / 2, tz), 'matte', c);
  cap(2.15, 2.15, 0.25, th + 3, CREAM);
  cap(2, 1.05, 1.5, th + 3.25, GREEN);
  cap(1.05, 0.7, 1.4, th + 4.75, GREEN);
  cap(0.85, 0.85, 0.2, th + 6.15, CREAM);
  cap(0.55, 0.12, 1.7, th + 6.35, CREAM);
  k.add(cyl(0.05, 0.03, 1.6, 5, tx, th + 8, tz), 'metal', 0x4a4436);
  // The mapped point is in the middle of the whole house.
  for (const g of k.parts) g.geom.translate(19, 0, 0);
  return finish(k, 68, 26, th + 9.5);
}

/** Sant Joan Baptista of Deià: a buttressless stone nave on the hilltop and a stout square tower under a low tiled cap. */
function deia(): Building {
  const k = new Kit();
  const STONE = 0xc4a678, TILE = 0xb0805a;
  k.add(box(-13, 13, -5, 8.6, -5.2, 5.2), 'rough', STONE);
  gable(k, 26, 10.4, 8.6, 0.34, TILE, STONE, 0.4, 0.2);
  for (const side of [1, 3] as Side[]) for (const u of [-8, 0, 8]) archWindow(k, face(side, 26, 10.4), u, 5.2, 0.8, 1.3);
  k.add(box(-0.9, 0.9, 0.2, 2.9, 0, 0.1).applyMatrix4(face(0, 26, 10.4)), 'rough', 0x553a28);
  k.add(new THREE.CylinderGeometry(0.8, 0.8, 0.1, 16).rotateX(Math.PI / 2).translate(0, 7, 0.03).applyMatrix4(face(0, 26, 10.4)), 'glass', 0x33445a);
  const tx = -8, tz = 7.6, tw = 5.4, th = 15.5;
  k.add(box(tx - tw / 2, tx + tw / 2, -5, th, tz - tw / 2, tz + tw / 2), 'rough', 0xbb9d6e);
  k.add(box(tx - tw / 2 - 0.15, tx + tw / 2 + 0.15, th - 4, th - 3.7, tz - tw / 2 - 0.15, tz + tw / 2 + 0.15), 'rough', 0xd2b88c);
  for (const side of [0, 1, 2, 3] as Side[]) for (const u of [-1.2, 1.2]) archWindow(k, face(side, tw, tw).premultiply(new THREE.Matrix4().makeTranslation(tx, 0, tz)), u, th - 3, 0.9, 1.3, 0x15171a);
  k.add(cone((tw / 2 + 0.55) * Math.SQRT2, 1.8, 4).rotateY(Math.PI / 4).translate(tx, th, tz), 'rough', TILE);
  k.add(cyl(0.05, 0.03, 2, 5, tx, th + 1.7, tz), 'metal', 0x4a4436);
  return finish(k, 27, 17, th + 3.8);
}

interface Spot {
  route: string;
  name: string;
  model: () => Building;
  lat: number;
  lon: number;
  /** The compass bearing its front (+x) looks to, degrees; without it, the road. */
  front?: number;
  /** Trees cleared round it, metres. */
  clear: number;
  /** Away from the road: the wood is opened along one line to it, from where the rider coming up sees it over the ground. */
  view?: true;
  /** At the road's edge on its own side: the mapped point is on the drawn road. */
  verge?: true;
}

export const ROUTE_LANDMARKS: readonly Spot[] = [
  { route: 'vaals-three-countries', name: 'Koning Boudewijntoren', model: boudewijntoren, lat: 50.754120, lon: 6.020889, clear: 11 },
  { route: 'vaals-three-countries', name: 'Wilhelminatoren', model: wilhelminatoren, lat: 50.761790, lon: 6.017085, clear: 13 },
  { route: 'vaals-three-countries', name: 'Drielandenpunt', model: threeCountries, lat: 50.754287, lon: 6.021007, clear: 7, verge: true },
  { route: 'ghisallo', name: 'Santuario della Madonna del Ghisallo', model: ghisallo, lat: 45.924253, lon: 9.267767, front: 194, clear: 18 },
  { route: 'ghisallo', name: 'Monumento al ciclista', model: cyclists, lat: 45.924299, lon: 9.267977, clear: 9 },
  { route: 'lake-annecy', name: 'Château de Duingt', model: duingt, lat: 45.831385, lon: 6.205975, clear: 22, view: true },
  { route: 'lake-annecy', name: "Château d'Annecy", model: annecy, lat: 45.89752, lon: 6.12618, clear: 34 },
  { route: 'col-de-vence', name: 'Château de Carros', model: carros, lat: 43.792578, lon: 7.186981, clear: 20, view: true },
  { route: 'col-de-vence', name: 'Chapelle du Rosaire', model: rosaire, lat: 43.72754, lon: 7.112863, clear: 14 },
  { route: 'els-angels', name: 'Santuari dels Àngels', model: angels, lat: 41.984695, lon: 2.908905, clear: 26, view: true },
  { route: 'soller-valldemossa', name: 'Cartoixa de Valldemossa', model: cartoixa, lat: 39.7087643, lon: 2.6216096, clear: 30, view: true },
  { route: 'soller-valldemossa', name: 'Sant Joan Baptista de Deià', model: deia, lat: 39.74889, lon: 2.64648, front: 90, clear: 18, view: true },
];

/** Museo del Ciclismo on the Ghisallo: its mapped outline as a low band of glass under a white roof, dark stone at the entrance. */
const MUSEUM: readonly [number, number][] = [[45.923809, 9.268088], [45.92386, 9.268235], [45.923944, 9.268477], [45.924139, 9.268312], [45.924123, 9.268277], [45.92397, 9.267966]];

export function placeRouteLandmarks(site: Site): string[] {
  const { route, field } = site;
  const origin = route.def.track?.origin;
  const mine = ROUTE_LANDMARKS.filter((q) => q.route === route.def.id);
  if (!origin || !mine.length) return [];
  const R = 6371000, rad = Math.PI / 180;
  const toXZ = (lat: number, lon: number) => ({ x: (lon - origin.lon) * rad * Math.cos(origin.lat * rad) * R, z: -(lat - origin.lat) * rad * R });
  const done: string[] = [];
  for (const q of mine) {
    const b = q.model();
    let { x, z } = toXZ(q.lat, q.lon);
    const near = field.nearestRoad(x, z);
    if (q.verge && near) {
      const i = near.i, j = Math.min(route.count - 1, i + 1);
      const side = (route.x[j] - route.x[i]) * (z - route.z[i]) - (route.z[j] - route.z[i]) * (x - route.x[i]) > 0 ? 1 : -1;
      const p = site.at(i * ROUTE_DS, side * (EDGE + 5.4));
      x = p.x;
      z = p.z;
    }
    let yaw = near ? Math.atan2(-(route.z[near.i] - z), route.x[near.i] - x) : 0;
    if (q.front !== undefined) yaw = Math.PI / 2 - q.front * rad;
    // Clear of the asphalt: straight away from the road, a few metres at most.
    if (near) {
      const gap = field.roadDistance(x, z), least = EDGE + 1.4 + Math.min(b.d, b.w) / 2;
      const l = Math.hypot(x - route.x[near.i], z - route.z[near.i]) || 1;
      const push = Math.min(9, Math.max(0, least - gap));
      x += ((x - route.x[near.i]) / l) * push;
      z += ((z - route.z[near.i]) / l) * push;
    }
    // On the higher part of its ground, its foundations down the low side.
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const h: number[] = [];
    for (const u of [-0.45, 0, 0.45]) for (const v of [-0.45, 0, 0.45]) h.push(site.ground(x + c * u * b.d + s * v * b.w, z - s * u * b.d + c * v * b.w));
    h.sort((p, r) => p - r);
    const y = Math.max(h[4], h[8] - 3);
    site.props.place(b.model, placement(x, y, z, yaw));
    site.occupy(x, z, yaw, b.d, b.w, 2);
    site.solid(x, z, yaw, b.d, b.w, y - 4, b.h + 4);
    site.props.clearing(x, z, q.clear);
    if (q.view) openView(site, x, z, y + b.h * 0.6);
    done.push(q.name);
  }
  if (route.def.id === 'ghisallo') done.push(museum(site, MUSEUM.map(([la, lo]) => toXZ(la, lo))));
  return done;
}

/** Clears the trees on the line from the road to a landmark whose upper part shows over the ground, at two places on the way to it. */
function openView(site: Site, x: number, z: number, y: number): void {
  const { route, field } = site;
  const spots: { i: number; score: number }[] = [];
  for (let i = 0; i < route.count; i += 4) {
    const dx = x - route.x[i], dz = z - route.z[i], far = Math.hypot(dx, dz);
    if (far > 380 || far < 30) continue;
    // Ahead of the rider, not over the shoulder.
    const j = Math.min(route.count - 1, i + 3), tx = route.x[j] - route.x[i], tz = route.z[j] - route.z[i];
    const ahead = (dx * tx + dz * tz) / (far * (Math.hypot(tx, tz) || 1));
    if (ahead < 0.35) continue;
    const eye = route.y[i] + 1.7;
    let open = true;
    for (let d = 10; open && d < far - 12; d += 8) open = field.heightAt(route.x[i] + (dx * d) / far, route.z[i] + (dz * d) / far) < eye + ((y - eye) * d) / far - 0.5;
    if (open) spots.push({ i, score: ahead * 200 - far });
  }
  spots.sort((a, b) => b.score - a.score);
  const first = spots[0];
  const second = spots.find((q) => Math.abs(q.i - first.i) > 45);
  for (const p of [first, second]) if (p) {
    const dx = x - route.x[p.i], dz = z - route.z[p.i], n = Math.ceil(Math.hypot(dx, dz) / 7);
    for (let k = 0; k < n; k++) site.props.clearing(route.x[p.i] + (dx * k) / n, route.z[p.i] + (dz * k) / n, 6 + (k / n) * 6);
  }
  if (first) views.push({ route: route.def.id, km: (first.i * ROUTE_DS) / 1000, x, z, y });
}
/** Where each opened view starts, for the tests and the preview. */
export const views: { route: string; km: number; x: number; z: number; y: number }[] = [];

function museum(site: Site, p: { x: number; z: number }[]): string {
  const cx = p.reduce((a, q) => a + q.x, 0) / p.length, cz = p.reduce((a, q) => a + q.z, 0) / p.length;
  const top = Math.max(...p.map((q) => site.ground(q.x, q.z)), site.ground(cx, cz));
  const low = Math.min(...p.map((q) => site.ground(q.x, q.z)));
  const y = Math.min(top, low + 3.4);
  const slab = (k: number, y0: number, y1: number) => new THREE.ExtrudeGeometry(new THREE.Shape(p.map((q) => new THREE.Vector2(cx + (q.x - cx) * k, -(cz + (q.z - cz) * k)))), { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y0, 0);
  site.add(slab(0.97, low - 2, y + 0.5), 0x5d5348, 'rough', 0.05, 0);
  site.add(slab(0.95, y + 0.5, y + 3.1), 0x4f7078, 'glass', 0, 0);
  site.add(slab(1.02, y + 3.1, y + 3.5), 0xe4e3dd, 'matte', 0, 0);
  site.add(slab(0.66, y + 3.5, y + 5.1), 0x4f7078, 'glass', 0, 0);
  site.add(slab(0.74, y + 5.1, y + 5.45), 0xe4e3dd, 'matte', 0, 0);
  // Mullions, and dark stone at two corners.
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(l / 2.4));
    for (let k = 0; k <= n; k++) {
      const x = cx + (a.x + ((b.x - a.x) * k) / n - cx) * 0.955, z = cz + (a.z + ((b.z - a.z) * k) / n - cz) * 0.955;
      site.add(box(x - 0.08, x + 0.08, y + 0.5, y + 3.1, z - 0.08, z + 0.08), 0xdadad6, 'matte', 0, 0);
    }
    if (i === 0 || i === 3) site.add(new THREE.CylinderGeometry(2.2, 2.2, 5, 4).translate(cx + (a.x - cx) * 0.95, y + 1.4, cz + (a.z - cz) * 0.95), 0x4b423a, 'rough', 0.06, 0);
  });
  const r = Math.max(...p.map((q) => Math.hypot(q.x - cx, q.z - cz)));
  site.occupy(cx, cz, 0, r * 1.5, r * 1.5, 2);
  site.solid(cx, cz, 0, r * 1.3, r * 1.3, y - 1, 7);
  site.props.clearing(cx, cz, r + 3);
  return 'Museo del Ciclismo';
}

/** Every model on its own, for the preview page and the tests. */
export const landmarkModels = (): { name: string; building: Building }[] => ROUTE_LANDMARKS.map((q) => ({ name: q.name, building: q.model() }));
