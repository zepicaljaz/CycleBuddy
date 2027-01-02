import * as THREE from 'three';
import { markRange } from './batch';
import { uploadKits, kitCloth, kitLayer, kitVersion } from './kitTextures';
import { keepShared, material, type MatKind } from './materials';
import { buildFigure, DYES, SIZE, type Dye, type Figure, type PersonDetail, type PersonGroup } from './personModel';
import { ACTS, ARM, ARM_REST, BONES, newPose, PersonPose, restArm, run, runCycle, walk, walkCycle, type Act, type Pose } from './personPose';
import { relit } from './riderHips';
import type { RoadTrim } from './roadTrim';

/*
 * People on foot: drawing them. The model is personModel.ts, how they move personPose.ts.
 *
 * Every person's bones come from one texture, a row a moment. What the crowd does (clapping, waving,
 * walking, running) is worked out once when the first person is made and played by the vertex shader,
 * each in their own time: a thousand moving fans cost the processor nothing a frame. A `Person` has a
 * row of their own instead, written whenever somebody poses them.
 */

/** Rows of the texture kept for people posed one by one. */
const LIVE = 48;
/** Moments a second in the baked movements; the shader slides from one to the next. */
const RATE = 20;
const WIDTH = BONES * 2;

/** A movement that repeats: one of the crowd's, or on foot at a speed. */
export type Move = Act | 'walk' | 'stroll' | 'run' | 'jog';
/** Metres a second of the movements that go somewhere. */
export const SPEED: Partial<Record<Move, number>> = { walk: 1.4, stroll: 1.05, run: 4.2, jog: 2.9 };

interface Clip {
  from: number;
  rows: number;
  seconds: number;
}
const MOVES: Record<Move, { seconds: number; pose: (p: Pose, u: number) => Pose }> = {
  ...ACTS,
  walk: { seconds: walkCycle(1.4), pose: (p, u) => walk(p, u, 1.4) },
  stroll: { seconds: walkCycle(1.05), pose: (p, u) => walk(p, u, 1.05) },
  run: { seconds: runCycle(4.2), pose: (p, u) => run(p, u, 4.2) },
  jog: { seconds: runCycle(2.9), pose: (p, u) => run(p, u, 2.9) },
};

/** One bone as two texels: its turn, and the dual part that holds its move. */
function writeRow(d: Float32Array, row: number, pose: PersonPose): void {
  let o = row * WIDTH * 4;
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

const boneTexture = (rows: number): THREE.DataTexture => {
  const t = new THREE.DataTexture(new Float32Array(WIDTH * rows * 4), WIDTH, rows, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
};
/** The movements, and the rows of the people posed one by one: the small one is sent again whenever somebody is posed. */
const BONE_MAP: { value: THREE.DataTexture | null } = { value: null };
const LIVE_MAP = { value: boneTexture(LIVE) };

let baked: Record<Move, Clip> | null = null;
/** Works the movements out the first time somebody needs them (some tens of milliseconds). */
function allMoves(): Record<Move, Clip> {
  if (baked) return baked;
  const clips = {} as Record<Move, Clip>;
  let rows = 0;
  for (const key of Object.keys(MOVES) as Move[]) {
    const { seconds } = MOVES[key];
    // A walk or a run has its moments closer together: the feet are quick.
    const n = Math.max(key in SPEED ? 28 : 8, Math.round(seconds * RATE));
    clips[key] = { from: rows, rows: n, seconds };
    rows += n;
  }
  const texture = boneTexture(rows);
  const data = texture.image.data as Float32Array;
  const pose = newPose();
  const solved = new PersonPose();
  for (const key of Object.keys(MOVES) as Move[]) {
    const c = clips[key];
    for (let i = 0; i < c.rows; i++) writeRow(data, c.from + i, solved.solve(MOVES[key].pose(pose, i / c.rows)));
  }
  BONE_MAP.value = texture;
  return (baked = clips);
}
/** The crowd's clock, seconds. */
export const peopleTime = { value: 0 };

// ---------------------------------------------------------------- the shader

const f = (n: number): string => n.toFixed(5);
const grip = restArm(1);
const PARS = /* glsl */ `
attribute vec4 rig;
attribute vec4 act;
uniform highp sampler2D peopleBones;
uniform highp sampler2D liveBones;
uniform float peopleTime;
vec4 personTexel(int x, int y) {
  return act.y < 1.5 ? texelFetch(liveBones, ivec2(x, y), 0) : texelFetch(peopleBones, ivec2(x, y), 0);
}
void personBlend(out vec4 q, out vec4 d) {
  float at = act.y > 1.5 ? mod(peopleTime * act.z + act.w, act.y) : 0.0;
  float i = min(floor(at), act.y - 1.0);
  float k = at - i;
  int r0 = int(act.x + i + 0.5);
  int r1 = int(act.x + (i + 1.5 > act.y ? 0.0 : i + 1.0) + 0.5);
  int a = int(rig.x + 0.5) * 2;
  int b = int(rig.y + 0.5) * 2;
  vec4 qa = personTexel(a, r0);
  vec4 qb = personTexel(b, r0);
  float wa = (1.0 - rig.z) * (1.0 - k);
  float wb = rig.z * (1.0 - k) * (dot(qa, qb) < 0.0 ? -1.0 : 1.0);
  q = qa * wa + qb * wb;
  d = personTexel(a + 1, r0) * wa + personTexel(b + 1, r0) * wb;
  if (k > 0.0) {
    vec4 qc = personTexel(a, r1);
    vec4 qd = personTexel(b, r1);
    float wc = (1.0 - rig.z) * k * (dot(qa, qc) < 0.0 ? -1.0 : 1.0);
    float wd = rig.z * k * (dot(qa, qc) < 0.0 ? -1.0 : 1.0) * (dot(qc, qd) < 0.0 ? -1.0 : 1.0);
    q += qc * wc + qd * wd;
    d += personTexel(a + 1, r1) * wc + personTexel(b + 1, r1) * wd;
  }
  float l = length(q);
  q /= l;
  d /= l;
}
vec3 personTurn(vec4 q, vec3 v) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
`;
const DYE_PARS = /* glsl */ `
attribute vec4 dyeA;
attribute vec4 dyeB;
attribute vec4 dyeC;
vec3 personDye() {
  int s = int(rig.w + 0.5) - 1;
  if (s < 0) return vec3(1.0);
  float c = s < 4 ? dyeA[s] : s < 8 ? dyeB[s - 4] : dyeC[s - 8];
  vec3 v = vec3(floor(c / 65536.0), floor(mod(c / 256.0, 256.0)), mod(c, 256.0)) / 255.0;
  return mix(v / 12.92, pow((v + 0.055) / 1.055, vec3(2.4)), step(0.04045, v));
}
`;
const NORMAL = /* glsl */ `
{
  vec4 rq, rd;
  personBlend(rq, rd);
  objectNormal = personTurn(rq, objectNormal);
}
`;
/** The flag blows a little before it follows the hand. */
const POSITION = /* glsl */ `
{
  if (rig.x == ${f(ARM[1] + 2)} && (abs(rig.w - ${f(DYES.indexOf('extra'))}) < 0.5 || abs(rig.w - ${f(DYES.indexOf('accent'))}) < 0.5)) {
    float out1 = dot(transformed - vec3(${f(grip.w.x)}, ${f(grip.w.y)}, ${f(grip.w.z)}), vec3(0.0, ${f(-Math.cos(ARM_REST))}, ${f(Math.sin(ARM_REST))})) - 0.085;
    transformed += vec3(0.0, ${f(-Math.sin(ARM_REST))}, ${f(-Math.cos(ARM_REST))}) * sin(peopleTime * 11.0 + act.w * 3.1 - out1 * 13.0) * 0.11 * clamp(out1, 0.0, 0.5);
  }
  vec4 rq, rd;
  personBlend(rq, rd);
  transformed = personTurn(rq, transformed) + 2.0 * (rq.w * rd.xyz - rd.w * rq.xyz + cross(rq.xyz, rd.xyz));
}
`;

/** Gives a surface the people's bones, and their own colours with `dyed`. */
function posed<T extends THREE.Material>(m: T, dyed: boolean): T {
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? prev.toString() : m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    prev.call(m, shader, renderer);
    shader.uniforms.peopleBones = BONE_MAP;
    shader.uniforms.liveBones = LIVE_MAP;
    shader.uniforms.peopleTime = peopleTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${PARS}${dyed ? DYE_PARS : ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${NORMAL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${POSITION}`);
    if (dyed) shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= personDye();');
  };
  m.customProgramCacheKey = () => `person${dyed ? '-dyed' : ''}|${prevKey}`;
  return keepShared(m);
}

const surfaces = new Map<PersonGroup['mat'], THREE.Material>();
function surface(mat: PersonGroup['mat']): THREE.Material {
  let m = surfaces.get(mat);
  if (!m) {
    if (mat === 'kit') m = posed(kitCloth(), false);
    else {
      const own = relit(material(mat as MatKind));
      own.side = THREE.DoubleSide;
      m = posed(own, true);
    }
    surfaces.set(mat, m);
  }
  return m;
}
let depth: THREE.MeshDepthMaterial | null = null;
const depthMaterial = (): THREE.MeshDepthMaterial => (depth ??= posed(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), false));

// ---------------------------------------------------------------- models and colours

const models = new Map<string, PersonGroup[]>();
/** A figure at a level of detail, built once. */
export function figureModel(figure: Figure, detail: PersonDetail): PersonGroup[] {
  const key = `${detail}${JSON.stringify(Object.entries(figure).filter(([, v]) => v !== undefined && v !== false).sort())}`;
  let model = models.get(key);
  if (!model) models.set(key, (model = buildFigure(figure, detail)));
  return model;
}

/** What a person wears. Anything left out has a plain colour. */
export type PersonColors = Partial<Record<Exclude<Dye, 'none'>, number | string>>;
const PLAIN: Record<Exclude<Dye, 'none'>, number> = {
  skin: 0xe0b48f, top: 0xf4f4f4, accent: 0xffffff, legs: 0x1b1f27, shoes: 0xf4f4f4, hair: 0x2a1d14, hat: 0xf4f4f4, extra: 0xffffff, socks: 0xf4f4f4, lens: 0x2b3440, frame: 0x1b1d21,
};
const _c = new THREE.Color();
const packed = (v: number | string): number => _c.set(v).getHex();
/** The colours as the shader reads them: twelve numbers. */
export function packColors(colors: PersonColors, out: Float32Array = new Float32Array(12)): Float32Array {
  DYES.forEach((d, i) => {
    if (d !== 'none') out[i - 1] = packed(colors[d] ?? PLAIN[d]);
  });
  return out;
}

/** Some of one figure at one level of detail, filled from the front. */
class Batch {
  readonly meshes: THREE.InstancedMesh[] = [];
  n = 0;
  private readonly act: THREE.InstancedBufferAttribute;
  private readonly dyes: THREE.InstancedBufferAttribute[];

  constructor(model: PersonGroup[], readonly capacity: number, shadow = true) {
    const attribute = (): THREE.InstancedBufferAttribute => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    this.act = attribute();
    this.dyes = [attribute(), attribute(), attribute()];
    for (const { mat, geom } of model) {
      // The instances' own attributes sit beside the shared buffers of the model.
      const g = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(geom.attributes)) g.setAttribute(name, a);
      g.setAttribute('act', this.act);
      g.setAttribute('dyeA', this.dyes[0]);
      g.setAttribute('dyeB', this.dyes[1]);
      g.setAttribute('dyeC', this.dyes[2]);
      g.boundingSphere = geom.boundingSphere;
      const mesh = new THREE.InstancedMesh(g, surface(mat), capacity);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.customDepthMaterial = depthMaterial();
      mesh.castShadow = shadow && mat !== 'mirror';
      // Sun shadows are too coarse for a body, as on the riders.
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.count = 0;
      this.meshes.push(mesh);
    }
  }

  put(matrix: ArrayLike<number>, from: number, act: ArrayLike<number>, actFrom: number, dye: ArrayLike<number>, dyeFrom: number): void {
    const i = this.n++;
    for (const mesh of this.meshes) {
      const m = mesh.instanceMatrix.array as Float32Array;
      for (let k = 0; k < 16; k++) m[i * 16 + k] = matrix[from + k];
    }
    const a = this.act.array as Float32Array;
    for (let k = 0; k < 4; k++) a[i * 4 + k] = act[actFrom + k];
    for (let d = 0; d < 3; d++) {
      const to = this.dyes[d].array as Float32Array;
      for (let k = 0; k < 4; k++) to[i * 4 + k] = dye[dyeFrom + d * 4 + k];
    }
  }

  finish(): void {
    const n = this.n;
    for (const mesh of this.meshes) {
      mesh.count = n;
      mesh.visible = n > 0;
      if (n) markRange(mesh.instanceMatrix, n * 16);
    }
    if (n) {
      markRange(this.act, n * 4);
      for (const d of this.dyes) markRange(d, n * 4);
    }
    this.n = 0;
  }
}

// ---------------------------------------------------------------- one person

const IDENTITY = new THREE.Matrix4().elements;
const freeRows = Array.from({ length: LIVE }, (_, i) => LIVE - 1 - i);

/** One person posed by hand: move `group` about, set the numbers of `pose`, call `update`. Call `dispose` when they go. */
export class Person {
  readonly group = new THREE.Group();
  readonly pose: Pose = newPose();
  readonly bones = new PersonPose();
  private readonly row: number;
  private readonly kit?: { id: string; meshes: THREE.InstancedMesh[]; seen: number };
  private readonly held: { bone: number; to: THREE.Object3D; at: THREE.Matrix4 }[] = [];

  /** @param kit a drawn jersey, for a figure cut for one; the caller has to fetch it (`loadKits`, `uploadKits`) */
  constructor(figure: Figure, colors: PersonColors, detail: PersonDetail = 0, kit?: string) {
    const row = freeRows.pop();
    if (row === undefined) throw new Error('too many people posed by hand');
    this.row = row;
    allMoves();
    const model = figureModel(figure, detail);
    const batch = new Batch(model, 1);
    batch.put(IDENTITY, 0, [row, 1, 0, 0], 0, packColors(colors), 0);
    batch.finish();
    for (const m of batch.meshes) this.group.add(m);
    this.group.scale.setScalar(SIZE[figure.build]);
    if (kit) {
      this.kit = { id: kit, meshes: batch.meshes.filter((_, i) => model[i].mat === 'kit'), seen: -1 };
      for (const m of this.kit.meshes) m.setColorAt(0, _c.setRGB(0, 0, 0));
    }
    this.update();
  }

  /** Something that goes with a bone: `at` is its place on the model at rest (`gripMatrix` for a hand). */
  hold(bone: number, thing: THREE.Object3D, at: THREE.Matrix4 = new THREE.Matrix4()): void {
    thing.matrixAutoUpdate = false;
    this.group.add(thing);
    this.held.push({ bone, to: thing, at });
  }
  drop(thing: THREE.Object3D): void {
    const i = this.held.findIndex((h) => h.to === thing);
    if (i >= 0) this.held.splice(i, 1);
    thing.removeFromParent();
  }

  /**
   * Stands them at a point of a road, feet on its slope and body upright: `rise` and `side` are metres up per metre
   * ahead and to the left of where they look. From then on the group's own position and turn are not used.
   */
  place(x: number, y: number, z: number, yaw: number, rise = 0, side = 0): void {
    const size = this.group.scale.x;
    const [c, s] = [Math.cos(yaw) * size, Math.sin(yaw) * size];
    this.group.matrixAutoUpdate = false;
    this.group.matrix.set(c, 0, s, x, rise * size, size, -side * size, y, -s, 0, c, z, 0, 0, 0, 1);
    this.group.matrixWorldNeedsUpdate = true;
  }

  update(): void {
    writeRow(LIVE_MAP.value.image.data as Float32Array, this.row, this.bones.solve(this.pose));
    LIVE_MAP.value.needsUpdate = true;
    for (const h of this.held) this.bones.matrix(h.bone, h.to.matrix).multiply(h.at);
    if (this.kit && this.kit.seen !== kitVersion()) {
      this.kit.seen = kitVersion();
      const layer = kitLayer(this.kit.id);
      for (const m of this.kit.meshes) {
        m.visible = layer >= 0;
        m.setColorAt(0, _c.setRGB(Math.max(0, layer), 0, 0, THREE.LinearSRGBColorSpace));
        m.instanceColor!.needsUpdate = true;
      }
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    freeRows.push(this.row);
  }
}
export { uploadKits };

// ---------------------------------------------------------------- a crowd

export interface CrowdMember {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** On top of the figure's own height. */
  scale: number;
  figure: Figure;
  colors: PersonColors;
  move: Move;
  /** Where in the movement they start, 0..1, and how fast they go through it. */
  phase: number;
  tempo?: number;
}

/** Nearer than these to the camera: the near model, then the far one, both with a shadow. Past that the lightest without, up to the last. */
const NEAR = 20;
const SHADOW = 70;
const RANGE = 700;

/** Many people, each repeating a movement. Only those in front of the camera are drawn, in the detail their distance needs. */
export class Crowd {
  readonly group = new THREE.Group();
  private readonly count: number;
  private readonly matrix: Float32Array;
  private readonly act: Float32Array;
  private readonly dye: Float32Array;
  private readonly kind: Uint16Array;
  private readonly batches: Batch[][] = [];
  private readonly last = new THREE.Vector3(1e9, 0, 0);
  private readonly lastDir = new THREE.Vector3();

  constructor(people: readonly CrowdMember[]) {
    const clips = allMoves();
    const n = (this.count = people.length);
    this.matrix = new Float32Array(n * 16);
    this.act = new Float32Array(n * 4);
    this.dye = new Float32Array(n * 12);
    this.kind = new Uint16Array(n);
    const kinds = new Map<Figure, number>();
    const many: number[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    people.forEach((p, i) => {
      let k = kinds.get(p.figure);
      if (k === undefined) kinds.set(p.figure, (k = kinds.size)), many.push(0);
      many[k]++;
      this.kind[i] = k;
      const s = p.scale * SIZE[p.figure.build];
      m.compose(_at.set(p.x, p.y, p.z), q.setFromAxisAngle(up, p.yaw), _size.set(s, s, s)).toArray(this.matrix, i * 16);
      const clip = clips[p.move];
      this.act.set([clip.from, clip.rows, (clip.rows / clip.seconds) * (p.tempo ?? 1), p.phase * clip.rows], i * 4);
      packColors(p.colors, this.dye.subarray(i * 12, i * 12 + 12));
    });
    for (const [figure, k] of kinds) {
      const set = ([1, 2, 3] as const).map((d) => new Batch(figureModel(figure, d), many[k], d < 3));
      this.batches[k] = set;
      for (const b of set) for (const mesh of b.meshes) this.group.add(mesh);
    }
    // On a narrower road everybody moves in with the verge (trimScene.ts).
    this.group.userData.trim = (trim: RoadTrim) => {
      for (let i = 0; i < n; i++) {
        const o = i * 16;
        if (!trim.move(this.matrix[o + 12], this.matrix[o + 14], _to)) continue;
        this.matrix[o + 12] = _to.x;
        this.matrix[o + 14] = _to.z;
      }
      this.last.set(1e9, 0, 0);
    };
  }

  /** Puts a member somewhere else, facing another way: people on the move. Shown at the next `update` with `moved`. */
  place(i: number, x: number, y: number, z: number, cos: number, sin: number): void {
    const o = i * 16;
    const m = this.matrix;
    const s = m[o + 5];
    m[o] = cos * s;
    m[o + 2] = -sin * s;
    m[o + 8] = sin * s;
    m[o + 10] = cos * s;
    m[o + 12] = x;
    m[o + 13] = y;
    m[o + 14] = z;
  }

  update(camera: THREE.PerspectiveCamera, moved = false): void {
    const e = camera.matrixWorld.elements;
    _at.set(e[12], e[13], e[14]);
    _dir.set(-e[8], -e[9], -e[10]);
    // A step or a turn of a few degrees: until then the same people are in the same places.
    if (!moved && _at.distanceToSquared(this.last) < 0.5 && _dir.dot(this.lastDir) > 0.9985) return;
    this.last.copy(_at);
    this.lastDir.copy(_dir);
    // Half the picture's diagonal, and some room for the next turn.
    const t = Math.tan((camera.fov * Math.PI) / 360);
    const cos = Math.cos(Math.min(Math.PI * 0.6, Math.atan(t * Math.hypot(1, camera.aspect)) + 0.16));
    const m = this.matrix;
    for (let i = 0; i < this.count; i++) {
      const o = i * 16;
      const dx = m[o + 12] - _at.x;
      const dy = m[o + 13] + 0.9 - _at.y;
      const dz = m[o + 14] - _at.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > RANGE * RANGE) continue;
      // Whoever is just behind the camera may still throw a shadow into the picture.
      if (d2 > 64 && dx * _dir.x + dy * _dir.y + dz * _dir.z < cos * Math.sqrt(d2)) continue;
      const set = this.batches[this.kind[i]];
      const b = set[d2 < NEAR * NEAR ? 0 : d2 < SHADOW * SHADOW ? 1 : 2];
      b.put(m, o, this.act, i * 4, this.dye, i * 12);
    }
    for (const set of this.batches) for (const b of set) b.finish();
  }
}
const _at = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _size = new THREE.Vector3();
const _to = { x: 0, z: 0 };
