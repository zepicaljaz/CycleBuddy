import * as THREE from 'three';
import { atDetail, limb, loft, merge, outline, paint, q, tube, v3, type Detail } from './geometry';
import type { Model } from './materials';
import { armJoints, buildArms, SLEEVE_SCALE, upperArmR } from './riderArms';
import { JERSEY_HEM, SPINE, table, TH, TN, torsoRings, torsoSides, TT, TW } from './riderTorso';
import { buildHead } from './riderHead';

// Rider-local frame: +x forward, +y up, +z right. Lengths in metres.
export const HIP = v3(-0.29, 1.035);
export const LEG_Z = 0.095;
export const FOOT_Z = 0.12;
export const THIGH = 0.44;
export const SHIN = 0.42;
/** Ankle joint in the foot frame, whose origin is the pedal axle. */
export const ANKLE = v3(-0.11, 0.085);

const WHITE = 0xffffff;
const HEAD = v3(0.297, 1.505);
const HEAD_TILT = -0.35;

function torso(from: number, to: number, scale: number, hi: boolean): THREE.BufferGeometry {
  const spine = new THREE.CatmullRomCurve3(SPINE, false, 'centripetal');
  const n = torsoRings(from, to, hi);
  const sides = torsoSides();
  const shape = outline(sides, 2.15);
  const rings: THREE.Vector3[][] = [];
  const T = new THREE.Vector3();
  const N = new THREE.Vector3();
  const Z = v3(0, 0, 1);
  for (let i = 0; i <= n; i++) {
    const t = from + ((to - from) * i) / n;
    const c = spine.getPoint(t);
    spine.getTangent(t, T);
    N.crossVectors(T, Z).normalize();
    const w = table(TT, TW, t) * scale;
    const h = table(TT, TH, t) * scale;
    const nose = table(TT, TN, t);
    rings.push(shape.map(([cx, sy]) => c.clone().addScaledVector(Z, cx * w).addScaledVector(N, (sy > 0 ? sy * nose : sy) * h)));
  }
  return loft(rings, true, true);
}

/** From the head's own frame to the rider's. */
export function headTransform(): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationZ(HEAD_TILT).setPosition(HEAD);
}

export interface BodyModels {
  /** Everything that moves with the bike frame, but the jersey. The shorts are in `buildHips` (riderHips.ts). */
  body: Model;
  /** The plain jersey: one colour with a stripe. A drawn team kit wears `buildKitJersey` (riderCloth.ts) instead. */
  jersey: Model;
  shin: Model;
  /** Red discs for the mountains jersey. Drawn only for the rider who wears it. */
  polka: Model;
}

export function buildBody(detail: Detail): BodyModels {
  return atDetail(detail, () => bodyAt(detail));
}

function bodyAt(detail: Detail): BodyModels {
  const hi = detail === 0;
  const sides = q(18, 8);
  const jersey: THREE.BufferGeometry[] = [torso(JERSEY_HEM, 1, 1, hi)];
  const accent: THREE.BufferGeometry[] = [torso(0.58, 0.72, 1.016, hi), tube(v3(0.17, 1.325), v3(0.232, 1.402), 0.056, 0.054, q(18, 8), false)];
  // Sleeves grow out of the jersey; each bare arm is one piece from the sleeve to the fingertips (riderArms).
  const arms = buildArms(detail);
  const skin: THREE.BufferGeometry[] = [...arms.skin];
  skin.push(tube(v3(0.17, 1.325), v3(0.275, 1.455), 0.05, 0.046, sides));
  if (hi) {
    // Centre zip and a pair of rear pockets on the jersey.
    jersey.push(tube(v3(0.02, 1.12), v3(0.2, 1.355), 0.006, 0.005, 6, false));
    for (const z of [-0.07, 0, 0.07]) {
      accent.push(new THREE.BoxGeometry(0.012, 0.055, 0.055).translate(-0.3, 1.07, z));
    }
  }
  // Head and helmet (riderHead.ts), tilted with the head. Glasses and shoes are their own models (riderGlasses.ts, riderShoe.ts).
  const head = buildHead(detail);
  const headMatrix = headTransform();
  for (const g of Object.values(head)) g.applyMatrix4(headMatrix);

  const plain: Model = [
    { geom: merge([...jersey.map((g) => paint(g, WHITE, { crease: 1.2 })), arms.sleeve]), mat: 'cloth', tint: 'jersey' },
    { geom: merge([...accent.map((g) => paint(g, WHITE, { crease: 1.2 })), arms.cuff]), mat: 'cloth', tint: 'jerseyAccent' },
  ];
  const body: Model = [
    { geom: merge([...skin.map((g) => paint(g, WHITE, { crease: 1.2 })), head.skin, head.ears]), mat: 'matte', tint: 'skin' },
    { geom: merge([head.hair, head.straps, head.liner]), mat: 'matte' },
    { geom: head.shell, mat: 'satin', tint: 'helmet' },
  ];

  // Shins are built at true length along +y and posed joint to joint. Pelvis and thighs are in riderHips.
  const calfR = (t: number) => table([0, 0.22, 0.45, 0.75, 1], [0.047, 0.055, 0.047, 0.033, 0.029], t);
  const shin: Model = [
    { geom: paint(limb(calfR, sides, q(8, 3), 0, 0.74).scale(1, SHIN, 1), WHITE, { crease: 1.2 }), mat: 'matte', tint: 'skin' },
    { geom: paint(limb((t) => calfR(Math.min(1, t)) * 1.06, sides, q(4, 2), 0.7, 1.08).scale(1, SHIN, 1), WHITE, { crease: 1.2 }), mat: 'cloth', tint: 'socks' },
  ];
  return { body, jersey: plain, shin, polka: polkaDots(hi) };
}

/** Small red circles on the jersey. Other kits never draw this mesh. */
function polkaDots(hi: boolean): Model {
  const spine = new THREE.CatmullRomCurve3(SPINE, false, 'centripetal');
  const T = new THREE.Vector3();
  const N = new THREE.Vector3();
  const Z = v3(0, 0, 1);
  const up = new THREE.Vector3(0, 1, 0);
  const turn = new THREE.Quaternion();
  const segs = hi ? 10 : 6;
  const discs: THREE.BufferGeometry[] = [];
  const place = (center: THREE.Vector3, normal: THREE.Vector3, radius: number) => {
    const disc = new THREE.CylinderGeometry(radius, radius, 0.003, segs);
    turn.setFromUnitVectors(up, normal);
    disc.applyQuaternion(turn);
    const p = center.clone().addScaledVector(normal, 0.008);
    disc.translate(p.x, p.y, p.z);
    discs.push(disc);
  };
  const rows: { t: number; lats: number[] }[] = [
    { t: 0.32, lats: [-0.58, 0, 0.58] },
    { t: 0.44, lats: [-0.3, 0.32] },
    { t: 0.76, lats: [-0.55, 0.04, 0.55] },
    { t: 0.88, lats: [-0.28, 0.34] },
  ];
  for (const row of rows) {
    const c = spine.getPoint(row.t);
    spine.getTangent(row.t, T);
    N.crossVectors(T, Z).normalize();
    const w = table(TT, TW, row.t);
    const depth = table(TT, TH, row.t);
    const nose = table(TT, TN, row.t);
    for (const lat of row.lats) {
      for (const face of [-1, 1]) {
        const center = c.clone().addScaledVector(Z, lat * w).addScaledVector(N, face * depth * (face > 0 ? nose : 1));
        place(center, N.clone().multiplyScalar(face), 0.02);
      }
    }
  }
  for (const side of [-1, 1]) {
    const { s0, e } = armJoints(side);
    const arm = e.clone().sub(s0);
    const along = arm.clone().normalize();
    const outward = new THREE.Vector3().crossVectors(along, up);
    if (outward.z * side < 0) outward.negate();
    outward.normalize();
    for (const t of [0.22, 0.45]) {
      const center = s0.clone().addScaledVector(arm, t).addScaledVector(outward, upperArmR(t) * SLEEVE_SCALE);
      place(center, outward, 0.016);
    }
  }
  return [{ geom: paint(merge(discs), 0xd0121a, { crease: 0.4 }), mat: 'cloth' }];
}
