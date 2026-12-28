import * as THREE from 'three';
import { markRange } from './batch';
import { material, type MatKind } from './materials';
import { propAsset } from './propAssets';
import type { RoadTrim } from './roadTrim';
import { trimMatrix } from './trimScene';

/**
 * Many copies of the Blender countryside models (crop clumps, vine bays, hayracks, pylons, wind
 * turbines, desert rocks), drawn instanced with a near and a far level of detail.
 *
 * Copies are filed in blocks (a field's band, 40 m of vineyard, one pylon). Each block is near,
 * far or hidden by its distance from the camera. When a block changes level the instance buffers
 * of its models are refilled; that happens only after the camera has moved a few metres, so
 * nothing is done on most frames and nothing is allocated per frame.
 *
 * Perf: one InstancedMesh per model and level for the whole world, so a vineyard of 400 bays is
 * one draw call, and a far vineyard costs the far model's triangles (about a third).
 */

interface Block {
  x: number;
  z: number;
  /** Squared distances: near within `near2`, far model within `far2`, distant stand-in within `distant2`. */
  near2: number;
  far2: number;
  distant2: number;
  /** Current level: 0 near, 1 far, 2 distant, 3 hidden, -1 not set yet. */
  lod: number;
  /** Entries in this block: index into the entry arrays. */
  first: number;
  count: number;
}

interface ModelSlot {
  name: string;
  /** Entries using this model. */
  total: number;
  meshes: (THREE.InstancedMesh | null)[];
}

const _c = new THREE.Color();

export interface LodOptions {
  /** Within this distance a block draws the near model. */
  near: number;
  /** Within this distance it draws the far model; past it, nothing. */
  far: number;
  /** Surface the models draw with (vertex coloured). */
  mat?: MatKind;
  shadows?: boolean;
  /** Only the near level casts shadows (the far one is too far for the shadow map anyway). */
  nearShadowsOnly?: boolean;
  /** Past `far` and within this, models with a distant stand-in (`DISTANT`) draw that instead. */
  distant?: number;
}

/**
 * Cheaper stand-ins for the distance, by model name: a vineyard row seen from a kilometre is a
 * green ribbon, not 100 triangles of leaves a bay.
 */
export const DISTANT = new Map<string, THREE.BufferGeometry>();

export class LodInstances {
  readonly group = new THREE.Group();
  private readonly blocks: Block[] = [];
  private readonly slots: ModelSlot[] = [];
  private readonly slotOf = new Map<string, number>();
  private matrices: number[] = [];
  private colors: number[] = [];
  private models: number[] = [];
  private hasColor = false;
  private open: Block | null = null;
  private seenAt = new THREE.Vector2(Infinity, Infinity);
  private built = false;

  constructor(
    name: string,
    private readonly opts: LodOptions,
  ) {
    this.group.name = name;
    // On a narrower road every copy moves in with the verge.
    this.group.userData.trim = (trim: RoadTrim) => {
      for (let k = 0; k < this.matrices.length; k += 16) trimMatrix(trim, this.matrices, k);
    };
  }

  /** Starts a block of copies around (x, z). Optional own near and far distances. */
  block(x: number, z: number, near = this.opts.near, far = this.opts.far, distant = this.opts.distant ?? 0): void {
    this.open = { x, z, near2: near * near, far2: far * far, distant2: distant * distant, lod: -1, first: this.models.length, count: 0 };
    this.blocks.push(this.open);
  }

  /** True once a model of this name is loaded (the Blender GLBs come with a ride, not the menus). */
  static has(name: string): boolean {
    return propAsset(name) !== null;
  }

  /** One copy of a model into the open block. `tint` multiplies its vertex colours. */
  add(model: string, m: THREE.Matrix4, tint?: THREE.Color | number): void {
    if (!this.open) throw new Error('LodInstances.add before block()');
    if (!propAsset(model)) return;
    let slot = this.slotOf.get(model);
    if (slot === undefined) {
      slot = this.slots.length;
      this.slotOf.set(model, slot);
      this.slots.push({ name: model, total: 0, meshes: [null, null, null] });
    }
    this.slots[slot].total++;
    this.models.push(slot);
    for (let i = 0; i < 16; i++) this.matrices.push(m.elements[i]);
    if (tint !== undefined) {
      this.hasColor = true;
      _c.set(tint);
    } else _c.setRGB(1, 1, 1);
    this.colors.push(_c.r, _c.g, _c.b);
    this.open.count++;
  }

  get size(): number {
    return this.models.length;
  }

  /** Makes the meshes. Call once, after every add. */
  build(): THREE.Group {
    this.built = true;
    const shadows = this.opts.shadows ?? false;
    for (const slot of this.slots) {
      for (const lod of [0, 1, 2] as const) {
        const geom = lod === 2 ? (this.opts.distant ? (DISTANT.get(slot.name) ?? null) : null) : propAsset(slot.name, lod === 1);
        if (!geom || slot.total === 0) continue;
        const mesh = new THREE.InstancedMesh(geom, material(this.opts.mat ?? 'matte'), slot.total);
        mesh.name = `${this.group.name}:${slot.name}${lod === 1 ? ':far' : lod === 2 ? ':distant' : ''}`;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.castShadow = shadows && (lod === 0 || !this.opts.nearShadowsOnly);
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.count = 0;
        mesh.visible = false;
        if (this.hasColor) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(slot.total * 3), 3);
        slot.meshes[lod] = mesh;
        this.group.add(mesh);
      }
    }
    return this.group;
  }

  /** Puts each block at its level for a camera at `eye`. Cheap when the camera has hardly moved. */
  update(eye: THREE.Vector3): void {
    if (!this.built || !this.blocks.length) return;
    const mx = eye.x - this.seenAt.x;
    const mz = eye.z - this.seenAt.y;
    if (mx * mx + mz * mz < 36) return;
    this.seenAt.set(eye.x, eye.z);
    let changed = false;
    for (const b of this.blocks) {
      const dx = b.x - eye.x;
      const dz = b.z - eye.z;
      const d2 = dx * dx + dz * dz;
      // A little hysteresis so a block on the boundary does not flicker between levels.
      const nearLim = b.lod === 0 ? b.near2 * 1.21 : b.near2;
      const farLim = b.lod === 0 || b.lod === 1 ? b.far2 * 1.21 : b.far2;
      const distLim = b.lod >= 0 && b.lod <= 2 ? b.distant2 * 1.21 : b.distant2;
      const lod = d2 < nearLim ? 0 : d2 < farLim ? 1 : d2 < distLim ? 2 : 3;
      if (lod !== b.lod) {
        b.lod = lod;
        changed = true;
      }
    }
    if (changed) this.refill();
  }

  /** Copies every shown block's matrices into the meshes of its level. */
  private refill(): void {
    const counts = new Array<number>(this.slots.length * 3).fill(0);
    const M = this.matrices;
    const C = this.colors;
    for (const b of this.blocks) {
      if (b.lod > 2 || b.lod < 0) continue;
      for (let e = b.first; e < b.first + b.count; e++) {
        const s = this.models[e];
        // A missing far model falls back to the near one; a missing stand-in to nothing.
        const lod = this.slots[s].meshes[b.lod] ? b.lod : b.lod === 1 ? 0 : -1;
        if (lod < 0) continue;
        const mesh = this.slots[s].meshes[lod]!;
        const k = s * 3 + lod;
        const i = counts[k]++;
        const arr = mesh.instanceMatrix.array as Float32Array;
        for (let j = 0; j < 16; j++) arr[i * 16 + j] = M[e * 16 + j];
        if (mesh.instanceColor) {
          const ca = mesh.instanceColor.array as Float32Array;
          ca[i * 3] = C[e * 3];
          ca[i * 3 + 1] = C[e * 3 + 1];
          ca[i * 3 + 2] = C[e * 3 + 2];
        }
      }
    }
    this.slots.forEach((slot, s) => {
      for (const lod of [0, 1, 2]) {
        const mesh = slot.meshes[lod];
        if (!mesh) continue;
        const n = counts[s * 3 + lod];
        mesh.count = n;
        mesh.visible = n > 0;
        if (n) {
          markRange(mesh.instanceMatrix, n * 16);
          if (mesh.instanceColor) markRange(mesh.instanceColor, n * 3);
        }
      }
    });
  }
}

/**
 * A matrix that stands a model on sloping ground without leaning it: its +X runs along (dx, dz)
 * and rises `rise` metres per metre, its up stays straight up, so posts and stalks stay vertical.
 * `sx`, `sy`, `sz` scale the model's own axes.
 */
export function standOnSlope(x: number, y: number, z: number, dx: number, dz: number, rise: number, sx = 1, sy = 1, sz = 1, riseZ = 0, out = new THREE.Matrix4()): THREE.Matrix4 {
  const l = Math.hypot(dx, dz) || 1;
  const ax = dx / l;
  const az = dz / l;
  // Model +Z is across: to the right of +X seen from above is (-az, ax) in three.js's x/z.
  const cx = -az;
  const cz = ax;
  out.set(
    ax * sx, 0, cx * sz, x,
    rise * sx, sy, riseZ * sz, y,
    az * sx, 0, cz * sz, z,
    0, 0, 0, 1,
  );
  return out;
}
