import * as THREE from 'three';
import { markRange, type InstancedModel, type Prepared } from './batch';
import { BB, CRANK } from './bikes';
import { keepShared, material, type MatKind } from './materials';
import { armJoints, FOREARM, jerseyStations, sleeveField, UPPER_ARM, upperArmAt, type ArmJoints } from './riderArms';
import { ANKLE, FOOT_Z, HIP, LEG_Z, SHIN, THIGH } from './riderBody';
import { relit } from './riderHips';
import { SPINE, torsoField, type Station } from './riderTorso';

/*
 * Riding out of the saddle.
 *
 * The seated upper body is one rigid mesh (riderBody, riderArms, riderCloth). Out of the saddle
 * the hips come forward over the pedals, the bike rocks from side to side under the rider and the
 * hands stay on the hoods, so the arms, the back and the neck have to bend. The same meshes get a
 * small skeleton for it: nine bones, two per vertex, blended as dual quaternions in the vertex
 * shader. At `stand` 0 every bone is at rest, which is the seated rider exactly, so a rider gets
 * up and sits down without a jump. Only riders with `stand` above 0 are drawn this way; everybody
 * else keeps the rigid mesh and its cost.
 *
 * The pose is worked out here from two numbers, how far the rider has stood up and the crank
 * angle, in the bike's own frame (which leans): +x forward, +y up, +z right. Metres.
 */

const PELVIS = 0;
const CHEST = 1;
const HEAD = 2;
/** Upper arm, forearm and hand: left at 3, right at 6. */
const ARM = [3, 6] as const;
const BONES = 9;

// ---------------------------------------------------------------- the movement

/** How far the bike leans to each side, radians, and how long after a pedal is level in front (radians of crank). */
const LEAN = 0.12;
const LEAN_LAG = 0.35;
/** Share of the bike's lean the body takes back: 1 would hold it dead upright over the road. */
const HIPS_UPRIGHT = 0.68;
const CHEST_UPRIGHT = 0.82;
/** Middle of the hip joints: forward of the saddle's nose, over the pedals. */
const HIPS_AT = new THREE.Vector3(-0.005, 1.068, 0);
/** The body drops onto each pedal and comes up between the two strokes. */
const BOB = 0.014;
const SURGE = 0.008;
/** Forward turn taken out of the hips, and out of the back above them (radians, nose up). */
const HIPS_PITCH = 0.05;
const BACK_PITCH = 0.03;
/** The back bends about this point on the spine, the head about the base of the neck. */
const WAIST = new THREE.Vector3(-0.1, 1.17, 0);
const NECK = new THREE.Vector3(0.2, 1.365, 0);
/** Out of the saddle the heels stay up: toes this much further down than seated. */
const TOES = 0.32;
/** A rising knee keeps this far from the bike's middle, clear of the top tube. */
const KNEE_OUT = 0.105;
/** The heel of the hand comes up as the arm reaches down to the hood. */
const HAND_PITCH = -0.3;

/** Eases 0..1 in and out, so getting up starts and ends softly. */
const ease = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** Larger of two values with a soft corner `k` wide. */
const softMax = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + (h * h * k) / 4;
};

/** The bike's lean to the right, radians. It goes away from the foot that pushes: right while the left foot goes down. */
export function standLean(stand: number, crank: number): number {
  return ease(stand) * LEAN * Math.cos(crank - LEAN_LAG);
}

/** Extra toe drop out of the saddle, on top of the seated foot's angle. */
export const standToes = (stand: number): number => ease(stand) * TOES;

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

/** Rest pose of one arm: joints, and the frame of each bone (along the bone, square to the elbow's plane). */
interface ArmRest {
  j: ArmJoints;
  upper: THREE.Quaternion;
  fore: THREE.Quaternion;
}

const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();

/** Frame with x along `dir` and z along `normal` (made square to it). */
function frame(dir: THREE.Vector3, normal: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  _x.copy(dir).normalize();
  _z.copy(normal).addScaledVector(_x, -normal.dot(_x)).normalize();
  _y.crossVectors(_z, _x);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

const armRest: ArmRest[] = [-1, 1].map((side) => {
  const j = armJoints(side);
  const up = j.e.clone().sub(j.s);
  const fore = j.wrist.clone().sub(j.e);
  const n = new THREE.Vector3().crossVectors(up, fore).normalize();
  return { j, upper: frame(up, n, new THREE.Quaternion()).invert(), fore: frame(fore, n, new THREE.Quaternion()).invert() };
});

const _q = new THREE.Quaternion();
const _d = new THREE.Vector3();
const _bend = new THREE.Vector3();

/** Middle joint of a two-bone limb from `a` to `b`, bent towards `bend`. */
function joint(a: THREE.Vector3, b: THREE.Vector3, l1: number, l2: number, bend: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  _d.subVectors(b, a);
  const d = Math.min(_d.length(), l1 + l2 - 1e-3);
  _d.normalize();
  _bend.copy(bend).addScaledVector(_d, -bend.dot(_d)).normalize();
  const cos = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  return out.copy(a).addScaledVector(_d, cos * l1).addScaledVector(_bend, Math.sqrt(1 - cos * cos) * l1);
}

/** One rider's pose out of the saddle. Make one and reuse it: `solve` allocates nothing. */
export class StandPose {
  /** Bone turns and moves from the seated mesh. */
  readonly turn = Array.from({ length: BONES }, () => new THREE.Quaternion());
  readonly move = Array.from({ length: BONES }, () => new THREE.Vector3());
  /** Hip joints [left, right], and the hips' turn. */
  readonly hip = [new THREE.Vector3(), new THREE.Vector3()];
  /** Posed arm joints [left, right], for tests. */
  readonly shoulder = [new THREE.Vector3(), new THREE.Vector3()];
  readonly elbow = [new THREE.Vector3(), new THREE.Vector3()];
  readonly wrist = [new THREE.Vector3(), new THREE.Vector3()];

  private readonly bend = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private readonly at = new THREE.Vector3();

  /** Sets a bone's move so that the seated point `rest` lands on `posed`. */
  private pin(bone: number, rest: THREE.Vector3, posed: THREE.Vector3): void {
    this.move[bone].copy(rest).applyQuaternion(this.turn[bone]).negate().add(posed);
  }

  /** Where a bone takes a point of the seated mesh. */
  carry(bone: number, rest: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    return out.copy(rest).applyQuaternion(this.turn[bone]).add(this.move[bone]);
  }

  /** Where the head and all on it goes: for what is drawn on its own, the glasses. */
  headMatrix(out: THREE.Matrix4): THREE.Matrix4 {
    return out.makeRotationFromQuaternion(this.turn[HEAD]).setPosition(this.move[HEAD]);
  }

  /** @param stand 0 seated .. 1 out of the saddle @param lean the bike's lean to the right, `standLean` */
  solve(stand: number, crank: number, lean: number): this {
    const s = ease(stand);
    const { turn, at } = this;
    // The left foot pushes at crank 0, the right one half a turn later.
    const push = Math.cos(crank - 0.6);

    // Hips: over the pedals, held up while the bike leans, dropping onto the foot that pushes.
    turn[PELVIS].setFromAxisAngle(X, -HIPS_UPRIGHT * lean - 0.036 * s * push);
    turn[PELVIS].multiply(_q.setFromAxisAngle(Y, 0.042 * s * Math.cos(crank - 1.2)));
    turn[PELVIS].multiply(_q.setFromAxisAngle(Z, HIPS_PITCH * s));
    at.set(HIP.x, HIP.y, 0);
    this.at2.copy(HIPS_AT).sub(at).multiplyScalar(s).add(at);
    this.at2.y += s * -BOB * Math.sin(2 * crank);
    this.at2.x += s * SURGE * Math.cos(2 * crank);
    this.at2.applyQuaternion(_q.setFromAxisAngle(X, -HIPS_UPRIGHT * lean));
    this.pin(PELVIS, at, this.at2);

    // Back: bends up at the waist, shoulders nearly level over the road, turned against the hips.
    this.carry(PELVIS, WAIST, this.at2);
    turn[CHEST].setFromAxisAngle(X, -CHEST_UPRIGHT * lean + 0.024 * s * push);
    turn[CHEST].multiply(_q.setFromAxisAngle(Y, -0.03 * s * Math.cos(crank - 0.9)));
    turn[CHEST].multiply(_q.setFromAxisAngle(Z, (HIPS_PITCH + BACK_PITCH) * s));
    this.pin(CHEST, WAIST, this.at2);

    // Head: level, eyes on the road, whatever the shoulders do.
    this.carry(CHEST, NECK, this.at2);
    turn[HEAD].setFromAxisAngle(X, -0.96 * lean);
    turn[HEAD].multiply(_q.setFromAxisAngle(Z, 0.03 * s));
    this.pin(HEAD, NECK, this.at2);

    for (let k = 0; k < 2; k++) {
      const side = k === 0 ? -1 : 1;
      this.carry(PELVIS, this.at.set(HIP.x, HIP.y, side * LEG_Z), this.hip[k]);

      const { j, upper, fore } = armRest[k];
      const [shoulder, elbow, wrist] = [this.shoulder[k], this.elbow[k], this.wrist[k]];
      const [up, down, hand] = [ARM[k], ARM[k] + 1, ARM[k] + 2];
      this.carry(CHEST, j.s, shoulder);
      turn[hand].setFromAxisAngle(Z, HAND_PITCH * s);
      this.pin(hand, j.grip, j.grip);
      this.carry(hand, j.wrist, wrist);
      // Seated the elbows point out and a little down; standing on the arms they point out and back.
      this.bend.set(-0.5 * s, -0.45 * (1 - s), side * 0.9);
      joint(shoulder, wrist, UPPER_ARM, FOREARM, this.bend, elbow);
      this.dir.subVectors(elbow, shoulder);
      this.normal.subVectors(wrist, elbow);
      _d.copy(this.normal);
      this.normal.crossVectors(this.dir, _d);
      frame(this.dir, this.normal, turn[up]).multiply(upper);
      this.dir.copy(_d);
      frame(this.dir, this.normal, turn[down]).multiply(fore);
      this.pin(up, j.s, shoulder);
      this.pin(down, j.wrist, wrist);
    }
    return this;
  }

  private readonly at2 = new THREE.Vector3();

  /** Knee for hip `k` (0 left, 1 right) and this ankle: forward, and out where the hips have swung across the bike. */
  knee(k: number, ankle: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    const side = k === 0 ? -1 : 1;
    const hip = this.hip[k];
    joint(hip, ankle, THIGH, SHIN, X, out);
    // Sideways room: how far the knee is off the line from hip to ankle.
    const f = THIGH / (THIGH + SHIN);
    const z = side * (hip.z + (ankle.z - hip.z) * f);
    const room = Math.hypot(out.x - (hip.x + (ankle.x - hip.x) * f), out.y - (hip.y + (ankle.y - hip.y) * f));
    const want = softMax(z, KNEE_OUT, 0.03) - z;
    if (room < 1e-3 || want < 1e-4) return out;
    const sin = Math.min(0.75, want / room);
    this.bend.set(Math.sqrt(1 - sin * sin), 0, side * sin);
    return joint(hip, ankle, THIGH, SHIN, this.bend, out);
  }
}

/** Ankle joint of foot `k` (0 left, 1 right) at this crank angle, with the foot turned `phi` toes down. */
export function ankleAt(k: number, crank: number, phi: number, out: THREE.Vector3): THREE.Vector3 {
  const a = -crank + (k === 0 ? 0 : Math.PI);
  const c = Math.cos(-phi);
  const s = Math.sin(-phi);
  return out.set(BB.x + Math.cos(a) * CRANK + ANKLE.x * c - ANKLE.y * s, BB.y + Math.sin(a) * CRANK + ANKLE.x * s + ANKLE.y * c, (k === 0 ? -1 : 1) * FOOT_Z);
}

// ---------------------------------------------------------------- the skeleton's hold on the mesh

const ss = THREE.MathUtils.smoothstep;
const spine = new THREE.CatmullRomCurve3(SPINE, false, 'centripetal');
const SPINE_AT = Array.from({ length: 81 }, (_, i) => spine.getPoint(i / 80));

/** Place along the spine nearest to a point: 0 at the saddle, 1 at the neck. */
function spineAt(x: number, y: number): number {
  let best = 0;
  let d = Infinity;
  for (let i = 0; i < SPINE_AT.length; i++) {
    const e = (x - SPINE_AT[i].x) ** 2 + (y - SPINE_AT[i].y) ** 2;
    if (e < d) (d = e), (best = i);
  }
  return best / 80;
}

type Hold = [bone: number, other: number, share: number];

/** Jersey and everything on it: hips, back, and the sleeves where the arm's own shape is outside the torso's. */
function clothHold(st: Station[], x: number, y: number, z: number): Hold {
  const k = z < 0 ? 0 : 1;
  const { j } = armRest[k];
  const torso = torsoField(st, x, y, z);
  const { u } = upperArmAt(j, x, y, z);
  // The two shapes meet in the shoulder's fillet, so the hold does too: no gap in the armpit.
  const sleeve = sleeveField(j, x, y, z);
  let arm = ss(torso - sleeve, -0.035, 0.045);
  arm = Math.max(arm * ss(u, -0.03, 0.09), ss(u, 0.08, 0.15) * ss(torso, 0.006, 0.026) * (1 - ss(sleeve, 0.02, 0.05)));
  if (arm > 0) return [CHEST, ARM[k], arm];
  return [PELVIS, CHEST, ss(spineAt(x, y), 0.24, 0.6)];
}

const _p = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

/** Bare skin: the arms by their joints, the neck between chest and head. */
function skinHold(x: number, y: number, z: number): Hold {
  _p.set(x, y, z);
  if (Math.abs(z) < 0.125) {
    // Up the neck, from inside the collar to under the jaw.
    const along = ((x - 0.17) * 0.105 + (y - 1.325) * 0.13) / 0.0279;
    return [CHEST, HEAD, ss(along, 0.5, 0.95)];
  }
  const k = z < 0 ? 0 : 1;
  const { j } = armRest[k];
  _a.subVectors(j.e, j.s).normalize();
  _b.subVectors(j.wrist, j.e).normalize();
  const elbow = _x.subVectors(_p, j.e).dot(_y.addVectors(_a, _b).normalize());
  const wrist = _x.subVectors(_p, j.wrist).dot(_y.copy(_b).add(_z.set(1, 0, 0)).normalize());
  if (wrist > -0.035 && elbow > 0.05) return [ARM[k] + 1, ARM[k] + 2, ss(wrist, -0.035, 0.02)];
  return [ARM[k], ARM[k] + 1, ss(elbow, -0.045, 0.045)];
}

/** The same meshes with each vertex's two bones and the second one's share, sharing every other buffer. */
export function skinned(model: Prepared, detail: 0 | 1 | 2): Prepared {
  const st = jerseyStations(detail);
  return {
    groups: model.groups.map((g) => {
      const pos = g.geom.getAttribute('position');
      const rig = new Float32Array(pos.count * 3);
      const cloth = g.mat === 'cloth';
      const seen = new Map<string, Hold>();
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const key = `${x},${y},${z}`;
        let h = seen.get(key);
        if (!h) seen.set(key, (h = cloth ? clothHold(st, x, y, z) : g.tint === 'skin' ? skinHold(x, y, z) : [HEAD, HEAD, 0]));
        rig.set(h, i * 3);
      }
      const geom = new THREE.BufferGeometry();
      for (const [name, attr] of Object.entries(g.geom.attributes)) geom.setAttribute(name, attr);
      geom.setAttribute('rig', new THREE.BufferAttribute(rig, 3));
      geom.boundingSphere = g.geom.boundingSphere;
      return { ...g, geom };
    }),
  };
}

// ---------------------------------------------------------------- the shader

/**
 * Every standing rider's bones: one row a rider, two texels a bone (turn, then the dual part that
 * holds the move). One texture for the page, since the materials are shared: one `RiderRenderer`
 * is drawn at a time.
 */
const ROWS = 256;
const bones = new THREE.DataTexture(new Float32Array(BONES * 2 * ROWS * 4), BONES * 2, ROWS, THREE.RGBAFormat, THREE.FloatType);
bones.minFilter = bones.magFilter = THREE.NearestFilter;
bones.needsUpdate = true;
const BONE_MAP = { value: bones };

/** Writes a pose into a row. */
export function writeBones(row: number, pose: StandPose): void {
  const d = bones.image.data as Float32Array;
  let o = row * BONES * 8;
  for (let b = 0; b < BONES; b++, o += 8) {
    const q = pose.turn[b];
    const t = pose.move[b];
    d[o] = q.x;
    d[o + 1] = q.y;
    d[o + 2] = q.z;
    d[o + 3] = q.w;
    d[o + 4] = 0.5 * (t.x * q.w + t.y * q.z - t.z * q.y);
    d[o + 5] = 0.5 * (-t.x * q.z + t.y * q.w + t.z * q.x);
    d[o + 6] = 0.5 * (t.x * q.y - t.y * q.x + t.z * q.w);
    d[o + 7] = -0.5 * (t.x * q.x + t.y * q.y + t.z * q.z);
  }
}

/**
 * Uploads the bones of this frame's `rows` riders. The whole texture, 74 kB: three.js uploads an update range
 * as one line of one row, so a range over two riders or more is refused by WebGL and nobody's bones arrive
 * (torsos left in an old pose, or gone).
 */
export function commitBones(rows: number): void {
  if (rows > 0) bones.needsUpdate = true;
}

export const MAX_STANDING = ROWS;

const PARS = /* glsl */ `
attribute vec3 rig;
attribute float rigRow;
uniform highp sampler2D boneMap;
void rigBlend(out vec4 q, out vec4 d) {
  int row = int(rigRow + 0.5);
  int a = int(rig.x + 0.5) * 2;
  int b = int(rig.y + 0.5) * 2;
  vec4 qa = texelFetch(boneMap, ivec2(a, row), 0);
  vec4 qb = texelFetch(boneMap, ivec2(b, row), 0);
  float w = dot(qa, qb) < 0.0 ? -rig.z : rig.z;
  q = qa * (1.0 - rig.z) + qb * w;
  d = texelFetch(boneMap, ivec2(a + 1, row), 0) * (1.0 - rig.z) + texelFetch(boneMap, ivec2(b + 1, row), 0) * w;
  float l = length(q);
  q /= l;
  d /= l;
}
vec3 rigTurn(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
`;
const NORMAL = /* glsl */ `
{
  vec4 rq, rd;
  rigBlend(rq, rd);
  objectNormal = rigTurn(rq, objectNormal);
}
`;
const POSITION = /* glsl */ `
{
  vec4 rq, rd;
  rigBlend(rq, rd);
  transformed = rigTurn(rq, transformed) + 2.0 * (rq.w * rd.xyz - rd.w * rq.xyz + cross(rq.xyz, rd.xyz));
}
`;

/** Adds the skeleton to a material's vertex shader. */
export function rigged<T extends THREE.Material>(m: T): T {
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? prev.toString() : m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    prev.call(m, shader, renderer);
    shader.uniforms.boneMap = BONE_MAP;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${NORMAL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${POSITION}`);
  };
  m.customProgramCacheKey = () => `rider-stand|${prevKey}`;
  return keepShared(m);
}

const KINDS: MatKind[] = ['cloth', 'matte', 'satin', 'gloss'];
let mats: { surfaces: Partial<Record<MatKind, THREE.Material>>; depth: THREE.MeshDepthMaterial } | null = null;

/** Surfaces of the upper body, and the shadow pass's material, that follow the skeleton. Built once. */
export function standMaterials(): { surfaces: Partial<Record<MatKind, THREE.Material>>; depth: THREE.MeshDepthMaterial } {
  return (mats ??= {
    surfaces: Object.fromEntries(KINDS.map((k) => [k, rigged(relit(material(k)))])),
    depth: rigged(new THREE.MeshDepthMaterial()),
  });
}

/** Which row of the bones each instance of a skinned model reads. */
export class BoneRows {
  private readonly rows: THREE.InstancedBufferAttribute;

  constructor(model: InstancedModel) {
    this.rows = new THREE.InstancedBufferAttribute(new Float32Array(model.capacity), 1);
    this.rows.setUsage(THREE.DynamicDrawUsage);
    for (const { mesh } of model.meshes) {
      mesh.geometry.setAttribute('rigRow', this.rows);
      mesh.customDepthMaterial = standMaterials().depth;
    }
  }

  set(i: number, row: number): void {
    this.rows.setX(i, row);
  }

  commit(n: number): void {
    if (n > 0) markRange(this.rows, n);
  }
}
