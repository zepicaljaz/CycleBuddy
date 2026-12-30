import * as THREE from 'three';
import { atDetail, q, tube, v3, type Detail } from './geometry';
import { clip, type Soup } from './isosurface';
import { arc, ATLAS, BODY, Garment, quarter, seamAt, type Cloth } from './kitAtlas';
import type { Model } from './materials';
import { armJoints, buildArms, SLEEVE_END } from './riderArms';
import { buildBody, HIP, LEG_Z } from './riderBody';
import { buildHips, HEM, THIGH_REST } from './riderHips';
import { JERSEY_HEM, SPINE, table, TH, TN, TT, TW } from './riderTorso';

/*
 * The rider's jersey and shorts with cloth coordinates, for the drawn team kits (kitTextures.ts).
 * The meshes are the plain riders' own (riderBody, riderArms, riderHips): the sleeves are cut
 * off at the armhole, every triangle goes to its panel of the atlas (kitAtlas.ts), and only
 * texture coordinates are added. The stripe, the cuffs' colour and the collar are in the drawing.
 */

const soupOf = (g: THREE.BufferGeometry): Soup => {
  const flat = g.index ? g.toNonIndexed() : g;
  if (!flat.getAttribute('normal')) flat.computeVertexNormals();
  return { pos: [...flat.getAttribute('position').array], nor: [...flat.getAttribute('normal').array] };
};

/** Splits a soup by whole triangles. */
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

const spine = new THREE.CatmullRomCurve3(SPINE, false, 'centripetal');
const STEPS = 160;
const line = Array.from({ length: STEPS + 1 }, (_, i) => {
  const t = JERSEY_HEM + ((1 - JERSEY_HEM) * i) / STEPS;
  const T = spine.getTangent(t);
  return { t, c: spine.getPoint(t), T: new THREE.Vector2(T.x, T.y).normalize() };
});

/** Where a point sits on the torso: along the spine, and how far to the belly side of it. */
function onSpine(x: number, y: number): { t: number; belly: number } {
  let best = line[0];
  let d = Infinity;
  for (const s of line) {
    const e = Math.abs((x - s.c.x) * s.T.x + (y - s.c.y) * s.T.y) + 0.15 * Math.hypot(x - s.c.x, y - s.c.y);
    if (e < d) (d = e), (best = s);
  }
  return { t: best.t, belly: (x - best.c.x) * best.T.y - (y - best.c.y) * best.T.x };
}

const downBody = (t: number) => BODY.top * (1 - (t - JERSEY_HEM) / (1 - JERSEY_HEM));

/** The rider faces +x with its right side at +z, so the jersey's viewer-right is -z. */
const torsoCloth = (back: boolean): Cloth => (x, y, z) => {
  const { t, belly } = onSpine(x, y);
  const w = table(TT, TW, t);
  const h = table(TT, TH, t) * (back ? 1 : table(TT, TN, t));
  const v = downBody(t);
  const round = arc(-z, back ? -belly : belly, w, h) / quarter(w, h);
  const cm = round * seamAt(v);
  if (!back) return [cm, v];
  // A rider leans forward, so the top of the back faces the sky: the middle of the back panel
  // sits lower, where the camera behind can read it. The sides stay level with the front.
  const drop = 7 * Math.max(0, 1 - round * round) * (1 - THREE.MathUtils.smoothstep(v, 36, 60));
  return [-cm, v - drop];
};

function sleeveCloth(side: number): Cloth {
  const j = armJoints(side);
  const along = j.e.clone().sub(j.s0);
  const len = along.length();
  along.normalize();
  const out = v3(0, 0, side).addScaledVector(along, -along.z * side).normalize();
  const front = new THREE.Vector3().crossVectors(out, along);
  if (front.y < 0) front.negate();
  const p = new THREE.Vector3();
  return (x, y, z) => {
    p.set(x, y, z).sub(j.s0);
    return [Math.atan2(p.dot(front), p.dot(out)) * 7.9, 4 + ((p.dot(along) - 0.012) / (SLEEVE_END * len - 0.012)) * 25.5];
  };
}

function legCloth(side: number): Cloth {
  const d = THIGH_REST[side < 0 ? 0 : 1];
  const out = v3(0, 0, side).addScaledVector(d, -d.z * side).normalize();
  const front = new THREE.Vector3().crossVectors(out, d);
  if (front.x < 0) front.negate();
  // Round the waist, front is the belly side; down the thigh, front is the top of the thigh.
  const belly = v3(0.72, -0.69);
  const f = new THREE.Vector3();
  const p = new THREE.Vector3();
  return (x, y, z) => {
    p.set(x - HIP.x, y - HIP.y, z - side * LEG_Z);
    const u = p.dot(d);
    f.copy(belly).lerp(front, THREE.MathUtils.smoothstep(u, -0.02, 0.14)).normalize();
    const round = Math.atan2(p.dot(f), p.dot(out));
    // Over the seat the cloth runs down from the jersey's hem, not along the thigh.
    const behind = THREE.MathUtils.smoothstep(-Math.sin(round), -0.1, 0.7) * (1 - THREE.MathUtils.smoothstep(u, 0.03, 0.18));
    const seat = 2 + Math.max(0, (-0.19 - x) * 0.72 + (1.135 - y) * 0.69) * 72;
    return [round * 8.6, (43 - (HEM - u) * 96) * (1 - behind) + seat * behind];
  };
}

/** Jersey and collar. */
function jersey(detail: Detail): THREE.BufferGeometry {
  const body = buildBody(detail).jersey.find((p) => p.tint === 'jersey')!.geom;
  const cuff = atDetail(detail, () => buildArms(detail).cuff);
  let rest: Soup = soupOf(body);
  const cuffs = soupOf(cuff);
  rest = { pos: rest.pos.concat(cuffs.pos), nor: rest.nor.concat(cuffs.nor) };
  const g = new Garment();
  for (const side of [-1, 1]) {
    const j = armJoints(side);
    const n = j.e.clone().sub(j.s0).normalize().multiplyScalar(0.45).add(v3(0, 0, side * 0.9)).normalize();
    // Only near the shoulder: the same plane also cuts the corner of the hip, which is body cloth.
    const off = (x: number, y: number, z: number) => Math.min((x - j.s0.x) * n.x + (y - j.s0.y) * n.y + (z - j.s0.z) * n.z - 0.016, x - j.s0.x + 0.16);
    const arm = clip(rest, (x, y, z) => -off(x, y, z));
    rest = clip(rest, off);
    g.add(arm, side < 0 ? ATLAS.sleeveR : ATLAS.sleeveL, sleeveCloth(side), 25);
  }
  const [belly, back] = sort(rest, (x, y) => onSpine(x, y).belly > 0);
  g.add(belly, ATLAS.front, torsoCloth(false));
  g.add(back, ATLAS.back, torsoCloth(true));
  const a = v3(0.17, 1.325);
  const b = v3(0.232, 1.402);
  const up = b.clone().sub(a);
  const collar = soupOf(atDetail(detail, () => tube(a, b, 0.0565, 0.0545, q(24, 8), false)));
  const p = new THREE.Vector3();
  const [cf, cb] = sort(collar, (x, y) => (x - 0.2) * up.y - (y - 1.363) * up.x > 0);
  const strip = (back2: boolean): Cloth => (x, y, z) => {
    p.set(x, y, 0).sub(a);
    return [(back2 ? 1 : -1) * z * 200, BODY.collar - Math.max(0, Math.min(1, p.dot(up) / up.lengthSq())) * BODY.collarH];
  };
  g.add(cf, ATLAS.front, strip(false));
  g.add(cb, ATLAS.back, strip(true));
  return g.build();
}

/** The shorts, at rest like the plain ones, with their hip weights for `HipPose` to bend. */
function shorts(detail: Detail): THREE.BufferGeometry {
  const src = buildHips(detail).shorts[0].geom;
  const pos = src.getAttribute('position');
  const hipW = src.getAttribute('hipW');
  const g = new Garment();
  const weight: number[] = [];
  const [right, left] = sort(soupOf(src), (_x, _y, z) => z > 0);
  g.add(right, ATLAS.legL, legCloth(1), 25);
  g.add(left, ATLAS.legR, legCloth(-1), 25);
  // The weights follow the triangles in the order they were sorted.
  for (const side of [true, false]) {
    for (let t = 0; t < pos.count; t += 3) {
      if (pos.getZ(t) + pos.getZ(t + 1) + pos.getZ(t + 2) > 0 === side) weight.push(hipW.getX(t), hipW.getX(t + 1), hipW.getX(t + 2));
    }
  }
  const out = g.build();
  out.setAttribute('hipW', new THREE.Float32BufferAttribute(weight, 1));
  return out;
}

/** Jersey with collar. Its tint slot `kit` carries the team's layer of the kit texture, not a colour. */
export const buildKitJersey = (detail: Detail): Model => [{ geom: jersey(detail), mat: 'cloth', tint: 'kit' }];
export const buildKitShorts = (detail: Detail): Model => [{ geom: shorts(detail), mat: 'cloth', tint: 'kit' }];
