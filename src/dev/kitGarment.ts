import * as THREE from 'three';
import { clip, isosurface, smin, soup, type Sdf, type Soup } from '../world/isosurface';
import { arc, ATLAS, BODY, LEG, quarter, SLEEVE, table, torsoD, torsoW, type Region } from '../career/kitPen';

/*
 * The empty jersey and shorts for the kit preview, hung upright. Centimetres, hem of the jersey
 * at y = 0, +x to the viewer's right when the front faces the camera, +z to the camera.
 * Every point gets the same cloth coordinates the designs are drawn in (see kitPen.ts).
 */

const ellipse = (u: number, v: number, a: number, b: number) => {
  const k0 = Math.hypot(u / a, v / b);
  if (k0 < 1e-6) return -Math.min(a, b);
  return (k0 * (k0 - 1)) / Math.hypot(u / (a * a), v / (b * b));
};

// Sleeve: from the shoulder joint down and out.
const SHOULDER = new THREE.Vector3(16.6, 47.9, 0);
const AXIS = new THREE.Vector3(0.475, -0.88, 0.03).normalize();
const OUT = new THREE.Vector3(-AXIS.y, AXIS.x, 0).normalize();
const FRONT = new THREE.Vector3().crossVectors(OUT, AXIS).normalize();
if (FRONT.z < 0) FRONT.negate();
const SLEEVE_LEN = 25.5;
const sleeveR = (a: number) => table([-5, 1, 8, 16, 28], [5.4, 6.7, 6.9, 6.2, 5.6], a);
const p0 = new THREE.Vector3();
function sleeveAt(x: number, y: number, z: number) {
  p0.set(Math.abs(x), y, z).sub(SHOULDER);
  const a = p0.dot(AXIS);
  return { a, u: p0.dot(OUT), v: p0.dot(FRONT) };
}

const jersey: Sdf = (x, y, z) => {
  const t = Math.max(ellipse(x, z, torsoW(y), torsoD(y)) * 0.86, y - 64, -4 - y);
  const s = sleeveAt(x, y, z);
  const r = sleeveR(s.a);
  const arm = Math.max(ellipse(s.u, s.v, r, r * 0.98), s.a - 30, -5 - s.a);
  return smin(t, arm, 4.2);
};

/** The armhole seam: body inside, sleeve outside. */
const armhole = (x: number, y: number) => Math.abs(x) - (18.9 + (y - 40) * 0.02);
/** The neck opening, lower at the front. */
const neck = (y: number, z: number) => y - (58.4 - z * 0.26);

// Shorts.
const WAIST = 0.5;
const CROTCH = -20;
const LEG_END = -41;
const legX = (y: number) => table([-41, -20, 0], [12.4, 10.6, 8.4], y);
const legR = (y: number) => table([-44, -36, -22, -12, -3], [7.7, 8, 9.1, 9, 6], y);
const pelvisW = (y: number) => table([-24, -14, -7, -2, 4], [16.8, 18.6, 18.7, 18.2, 17.4], y);
const pelvisD = (y: number) => table([-24, -14, -7, -2, 4], [10.6, 11.8, 11.5, 10.7, 10], y);
const shorts: Sdf = (x, y, z) => {
  const pel = Math.max(ellipse(x, z, pelvisW(y), pelvisD(y)) * 0.9, y - 6, CROTCH + 4.5 - y - Math.abs(x) * 0.35);
  const leg = Math.max(ellipse(Math.abs(x) - legX(y), z, legR(y), legR(y) * 1.06), y + 3, -46 - y);
  return smin(pel, leg, 5);
};

/** Cloth coordinates on a thigh and hip: around from the outer side (+ to the front), down from the waist. */
function legCloth(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  const r = legR(y);
  const onLeg = Math.atan2(z, ax - legX(y)) * r;
  const w = pelvisW(y);
  const d = pelvisD(y);
  const onPelvis = Math.sign(z || 1) * (quarter(w, d) - Math.abs(arc(ax, Math.abs(z), w, d)));
  const f = THREE.MathUtils.smoothstep(y, CROTCH - 4, CROTCH + 10);
  return onLeg * (1 - f) + onPelvis * f;
}

function uv(region: Region, u: number, v: number, out: number[]): void {
  const side = region.flip ? -u : u;
  const cu = Math.max(0.006, Math.min(0.994, (side + region.half) / (region.half * 2)));
  // The margin keeps the next panel's colours out of the edge at small sizes.
  const cv = Math.max(0.014, Math.min(0.988, v / region.long));
  out.push((region.x + cu * region.w) / ATLAS.w, 1 - (region.y + cv * region.h) / ATLAS.h);
}

export type Cloth = (x: number, y: number, z: number) => [number, number];

/** One panel of cloth: drops into the shared buffers with its texture coordinates. */
export class Garment {
  private pos: number[] = [];
  private nor: number[] = [];
  private tex: number[] = [];

  add(s: Soup, region: Region, cloth: Cloth, wrap = 0): void {
    for (let t = 0; t < s.pos.length; t += 9) {
      const c = [0, 1, 2].map((k) => cloth(s.pos[t + k * 3], s.pos[t + k * 3 + 1], s.pos[t + k * 3 + 2]));
      // A triangle across the inner seam: bring its corners to the same end of the panel.
      if (wrap && Math.max(c[0][0], c[1][0], c[2][0]) - Math.min(c[0][0], c[1][0], c[2][0]) > wrap) {
        const front = c.filter((p) => p[0] > 0).length >= 2;
        for (const p of c) if (front !== p[0] > 0) p[0] = (front ? 1 : -1) * region.half;
      }
      for (let k = 0; k < 3; k++) {
        this.pos.push(s.pos[t + k * 3], s.pos[t + k * 3 + 1], s.pos[t + k * 3 + 2]);
        this.nor.push(s.nor[t + k * 3], s.nor[t + k * 3 + 1], s.nor[t + k * 3 + 2]);
        uv(region, c[k][0], c[k][1], this.tex);
      }
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.tex, 2));
    return g;
  }
}

/** Jersey (with collar) and shorts as one geometry with atlas coordinates. */
export function garment(): THREE.BufferGeometry {
  const g = new Garment();
  let top = soup(isosurface(jersey, { min: [-42, -6, -16], max: [42, 66, 16] }, 1.15));
  top = clip(top, (_x, y) => -y);
  top = clip(top, (_x, y, z) => neck(y, z));
  for (const side of [-1, 1]) {
    // The clip wants a plane; the armhole is one on each side of the body.
    const half = clip(top, (x) => -x * side);
    const body = clip(half, (x, y) => armhole(x, y));
    let arm = clip(half, (x, y) => -armhole(x, y));
    arm = clip(arm, (x, y, z) => sleeveAt(x, y, z).a - SLEEVE_LEN);
    const bodyCloth: Cloth = (x, y, z) => [arc(x, Math.abs(z), torsoW(y), torsoD(y)) * (z < 0 ? -1 : 1), BODY.top - y];
    g.add(clip(body, (_x, _y, z) => -z), ATLAS.front, bodyCloth);
    g.add(clip(body, (_x, _y, z) => z), ATLAS.back, bodyCloth);
    g.add(arm, side < 0 ? ATLAS.sleeveL : ATLAS.sleeveR, (x, y, z) => {
      const s = sleeveAt(x, y, z);
      return [Math.atan2(s.v, s.u) * 7.9, s.a + SLEEVE.lead];
    }, 25);
  }

  let low = soup(isosurface(shorts, { min: [-26, -48, -16], max: [26, 8, 16] }, 1.15));
  low = clip(low, (_x, y) => y - WAIST);
  low = clip(low, (_x, y) => LEG_END - y);
  for (const side of [-1, 1]) {
    const half = clip(low, (x) => -x * side);
    g.add(half, side < 0 ? ATLAS.legL : ATLAS.legR, (x, y, z) => [legCloth(x, y, z), LEG.top - y], 25);
  }

  // Collar: a low stand-up band round the neck opening.
  const ring = (h: number, grow: number) =>
    Array.from({ length: 49 }, (_, i) => {
      const a = (i / 48) * Math.PI * 2;
      const z0 = Math.cos(a) * 8;
      const y = 58.4 - z0 * 0.26;
      const at = Math.min(y, y + h);
      return new THREE.Vector3(Math.sin(a) * (torsoW(at) + grow), y + h, Math.cos(a) * (torsoD(at) + grow));
    });
  const rows = [ring(-1, 0.3), ring(0.4, 0.15), ring(1.9, -0.5)];
  const s: Soup = { pos: [], nor: [] };
  const cols: number[] = [];
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < 48; i++) {
      const q = [rows[r][i], rows[r][i + 1], rows[r + 1][i + 1], rows[r + 1][i]];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const p = q[k];
        s.pos.push(p.x, p.y, p.z);
        const n = new THREE.Vector3(p.x, 1.5, p.z).normalize();
        s.nor.push(n.x, n.y, n.z);
        cols.push(k < 2 ? r / 2 : (r + 1) / 2);
      }
    }
  }
  let at = 0;
  const strip: Cloth = (x, _y, z) => [Math.atan2(x, Math.abs(z)) * 8 * (z < 0 ? -1 : 1), BODY.collar - cols[at++] * BODY.collarH];
  // Front and back halves share the ring's corners, so triangles are sorted whole.
  for (const face of [1, -1]) {
    const part: Soup = { pos: [], nor: [] };
    const keep: number[] = [];
    for (let t = 0; t < s.pos.length; t += 9) {
      if (Math.sign(s.pos[t + 2] + s.pos[t + 5] + s.pos[t + 8]) !== face) continue;
      part.pos.push(...s.pos.slice(t, t + 9));
      part.nor.push(...s.nor.slice(t, t + 9));
      keep.push(...cols.slice(t / 3, t / 3 + 3));
    }
    at = 0;
    const from = cols.splice(0, cols.length, ...keep);
    g.add(part, face > 0 ? ATLAS.front : ATLAS.back, strip);
    cols.splice(0, cols.length, ...from);
  }
  return g.build();
}

/** Coat hanger: shoulders inside the jersey, a stem and a wire hook. */
export function hanger(): THREE.Group {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a3836, roughness: 0.7, flatShading: true });
  const wire = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.3, metalness: 0.9 });
  const bar = new THREE.CatmullRomCurve3([[-15, 50], [-8, 56.4], [-3, 60.5], [0, 61.6], [3, 60.5], [8, 56.4], [15, 50]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(bar, 14, 2.5, 6).scale(1, 1, 1.1), dark));
  const hook = new THREE.CatmullRomCurve3([[0, 62], [0, 66], [0.4, 67.6], [2.6, 69.2], [2.9, 71.8], [0.6, 73.6], [-1.8, 72.6], [-2.4, 70.8]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(hook, 40, 0.3, 8), wire));
  return g;
}
