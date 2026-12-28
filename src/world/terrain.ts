import * as THREE from 'three';
import { skyLit } from './skyLight';
import type { ChunkRequest, ChunkResult } from './terrainChunk';
import type { FieldInput } from './terrainField';
import type { Biome, SceneryDef } from '../routes/types';
import { addWindSway, broadleafDetailed, broadleafSimple, cactus, pineDetailed, pineSimple, rock, rockWarm, shrub, spruceDetailed, spruceSimple } from './models';
import { isPropAsset, propAsset } from './propAssets';

/** Prop type of scrub and dwarf pine (terrainChunk PROP_SCRUB; a value import would pull the chunk builder into this file). */
const SCRUB_TYPE = 3;
/** How far a bush's tint moves from its model's own green toward the ground under it. */
const GROUND_TINT = 0.6;
/** A bush is a step darker than the open ground around it. */
const BUSH_SHADE = 0.82;
/** ...and hardly at all on a road that asks its bushes to match the ground. */
const BUSH_MATCH_SHADE = 0.95;
const MEAN_COLOR = new WeakMap<THREE.BufferGeometry, [number, number, number]>();
/** Average vertex colour of a model (per vertex; faces are flat, so it follows the face count). */
function meanColor(geom: THREE.BufferGeometry): [number, number, number] {
  let m = MEAN_COLOR.get(geom);
  if (!m) {
    const col = geom.getAttribute('color');
    m = [0.05, 0.12, 0.04];
    if (col && col.count > 0) {
      let r = 0, g = 0, b = 0;
      for (let i = 0; i < col.count; i++) {
        r += col.getX(i);
        g += col.getY(i);
        b += col.getZ(i);
      }
      m = [r / col.count, g / col.count, b / col.count];
    }
    MEAN_COLOR.set(geom, m);
  }
  return m;
}

const NEAR = 512;
const FAR = NEAR * 4;
/** Far tiles beyond this distance grow sparser trees. */
const SPARSE_TREES = 7000;

export interface TerrainQuality {
  viewDistance: number;
  splitDistance: number;
  lod0Distance: number;
  treeDensity: number;
  /** Chunks whose near edge is at least this far from the camera grow no trees. */
  treeDistance?: number;
  /**
   * Perf: near chunks closer than this draw the detailed tree models; further ones the simple
   * (far) models from the same instance buffers. Default 180 m.
   */
  propNearDistance?: number;
}

interface ChunkSpec {
  key: string;
  x0: number;
  z0: number;
  size: number;
  segs: number;
  treeSpacing: number;
  propDetail: 0 | 1;
  /** Tree models: both detailed and simple (swapped by distance, see LiveChunk), simple, or distant. */
  models: 'swap' | 'simple' | 'distant';
  treeScale: number;
  dist: number;
  castShadow: boolean;
}

interface LiveChunk {
  spec: ChunkSpec;
  group: THREE.Group;
  /** What `castShadow` is set on: the ground, and the props' shadow casters (sub-cells near by). */
  casters: THREE.Object3D[];
  /**
   * Perf: a 'swap' chunk's trees by distance (setPropDetail). Far away the whole chunk draws one
   * simple-model mesh per model (`whole`); near, each 256 m quadrant draws its own trees, detailed
   * (`quads[q].near`) within propNearDistance of the rider and simple (`quads[q].far`) past it.
   * All of them share the chunk's instance order (sorted by quadrant, then shadow cell).
   */
  props: { whole: THREE.Object3D[]; quads: { near: THREE.Object3D[]; far: THREE.Object3D[] }[]; state: string } | null;
}

/** A swap chunk's quadrants: QUAD x QUAD of them, each (NEAR / QUAD) metres across. */
const QUAD = 2;

/**
 * Perf: a tree for distant forests (beyond about 1.1 km, where a tree is a few pixels): a
 * 4-sided pyramid for conifers (4 triangles), an 8-triangle double pyramid on a 6-triangle trunk for
 * broadleaf trees, or the double pyramid on the ground for scrub. All of them stand on the ground,
 * sized and coloured from the model's simple version. The simple models are 70-ish triangles; far
 * forests drew about a million of them for a frame on Stelvio.
 */
const DISTANT = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
function distantProp(geom: THREE.BufferGeometry, kind: 'conifer' | 'broadleaf' | 'scrub'): THREE.BufferGeometry {
  let out = DISTANT.get(geom);
  if (out) return out;
  const pos = geom.getAttribute('position');
  if (!pos || pos.count === 0) return geom;
  geom.computeBoundingBox();
  const box = geom.boundingBox!;
  const h = box.max.y;
  const r = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * 0.42;
  // Foliage colour: the mean of the vertices in the upper part; trunk colour from the lower part.
  const col = geom.getAttribute('color');
  const mean = (lo: number, hi: number): [number, number, number] | null => {
    if (!col) return null;
    const c = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < lo || y > hi) continue;
      c[0] += col.getX(i);
      c[1] += col.getY(i);
      c[2] += col.getZ(i);
      n++;
    }
    return n ? [c[0] / n, c[1] / n, c[2] / n] : null;
  };
  const leaf = mean(h * 0.35, h) ?? meanColor(geom);
  const bark = mean(0, h * 0.15) ?? [0.3, 0.22, 0.15];
  const tris: { v: number[][]; c: number[] }[] = [];
  const ring = (y: number, rad: number, n = 4) => Array.from({ length: n }, (_, k) => [Math.cos(((k + 0.5) * Math.PI * 2) / n) * rad, y, Math.sin(((k + 0.5) * Math.PI * 2) / n) * rad]);
  // Everything starts at the ground (y 0): a crown hanging over nothing reads as a floating tree.
  if (kind === 'conifer') {
    const base = ring(0, r);
    for (let k = 0; k < 4; k++) tris.push({ v: [[0, h, 0], base[(k + 1) % 4], base[k]], c: leaf });
  } else {
    const low = kind === 'scrub' ? 0 : h * 0.3;
    const mid = ring(low + (h - low) * 0.5, r);
    for (let k = 0; k < 4; k++) {
      tris.push({ v: [[0, h, 0], mid[(k + 1) % 4], mid[k]], c: leaf });
      tris.push({ v: [[0, low, 0], mid[k], mid[(k + 1) % 4]], c: leaf });
    }
    if (kind === 'broadleaf') {
      // A 3-sided trunk from the ground into the crown (6 triangles).
      const a = ring(0, r * 0.14, 3);
      const b = ring(low + (h - low) * 0.3, r * 0.1, 3);
      for (let k = 0; k < 3; k++) {
        const k1 = (k + 1) % 3;
        tris.push({ v: [a[k], b[k1], a[k1]], c: bark });
        tris.push({ v: [a[k], b[k], b[k1]], c: bark });
      }
    }
  }
  const positions = new Float32Array(tris.length * 9);
  const colors = new Float32Array(tris.length * 9);
  tris.forEach((t, i) => t.v.forEach((v, j) => { positions.set(v, i * 9 + j * 3); colors.set(t.c, i * 9 + j * 3); }));
  out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  out.computeVertexNormals();
  DISTANT.set(geom, out);
  return out;
}

/** Near-chunk props cast shadows from cells this wide, each with its own bounds. */
const SHADOW_CELL = 128;

/**
 * Perf: the props of one sub-cell of a near chunk, drawn only into the sun's shadow map.
 * A chunk's prop InstancedMesh has one bounding sphere for its whole 512 m, so the shadow
 * pass drew every tree of every chunk within 260 m while the shadow camera covers about
 * ±110 m (shadowExtent). These casters share the chunk mesh's matrices (a subarray, no copy
 * on the CPU) and have 128 m bounds, so the shadow camera's own frustum test keeps only the
 * cells that can land in the map. That test is exact, so the shadow map is the same as
 * before. Any other frustum (the main camera, reflections) never sees them: the chunk's
 * normal per-model meshes draw the props there, with `castShadow` off.
 */
class ShadowCaster extends THREE.InstancedMesh {
  constructor(geom: THREE.BufferGeometry, material: THREE.Material, count: number, private view: { frustum: THREE.Frustum | null }) {
    super(geom, material, count);
  }

  override intersectsFrustum(frustum: THREE.Frustum): boolean {
    return frustum === this.view.frustum && super.intersectsFrustum(frustum);
  }
}

const rectDistance = (x0: number, z0: number, size: number, px: number, pz: number) => {
  const dx = Math.max(x0 - px, 0, px - (x0 + size));
  const dz = Math.max(z0 - pz, 0, pz - (z0 + size));
  return Math.hypot(dx, dz);
};

/** Same olive as the moor grass, so grassland trees do not read as a brighter green. */
const MOOR_FOLIAGE = [0x6a7040, 0x746e44, 0x5c6238] as const;

/**
 * Per prop slot (0 conifer, 1 broadleaf, 2 rock, 3 scrub on land-cover scrub cells, 4 cliff face, 5 scree patch;
 * the worker's prop type), the models
 * that can stand there. A slot with several models picks one per prop from its
 * position; a name listed twice is twice as common.
 */
type PropSlots = THREE.BufferGeometry[][];

const BOULDERS = ['boulder_a', 'boulder_b', 'boulder_c', 'boulder_d', 'boulder_e'];
const CLIFFS = ['cliff_face_a', 'cliff_face_b', 'cliff_face_c'];
const SCREE = ['scree_patch_a', 'scree_patch_b'];
/** Prop types drawn with the plain rock material (no wind sway) and grey-only tints: boulder, cliff, scree. */
export const isRockProp = (type: number) => type === 2 || type === 4 || type === 5;

/**
 * Instance tint for rock props by the road's real rock. The Blender rocks are a mid limestone
 * grey; instance colour multiplies it, so pale limestone matches the pale ground rock, schist
 * reads a cooler mid grey and shale dark.
 */
export const ROCK_TINT: Record<NonNullable<SceneryDef['rockTone']>, [number, number, number]> = {
  // The Blender limestone (0x9d978c) brought up to the pale ground rock (0xc4bdae, about 1.6x in
  // linear light), a shade darker so a block still reads against the ground it lies on.
  pale: [1.45, 1.42, 1.36],
  grey: [0.72, 0.72, 0.74],
  dark: [0.5, 0.5, 0.52],
  limestone: [0.92, 0.91, 0.89],
};

/** Cliffs and scree only come from Blender models; without them the slot draws nothing. */
const empty = () => new THREE.BufferGeometry();

/**
 * Blender models by name (src/assets/models, see scripts/blender/CLAUDE.md), or the
 * code-built fallback when none of them loaded.
 */
function models(names: readonly string[], far: boolean, fallback: () => THREE.BufferGeometry): THREE.BufferGeometry[] {
  const found = names.map((n) => propAsset(n, far)).filter((g): g is THREE.BufferGeometry => g !== null);
  return found.length ? found : [fallback()];
}

/**
 * Fallback for land-cover scrub (prop type PROP_SCRUB = 3: heath, alpenrose, dwarf pine)
 * when the Blender mugo model is missing.
 */
function scrubGeom(biome: Biome): THREE.BufferGeometry {
  return biome === 'moor' ? shrub(MOOR_FOLIAGE) : shrub([0x4f6a34, 0x5a7238, 0x46602e]);
}

/**
 * Which trees and rocks grow in each biome, near (`detailed`) and far (`simple`). A road's
 * `scenery.trees` hint (climbs.json, sourced in its sceneryNote) replaces the biome's conifer
 * and/or broadleaf models.
 */
export function propGeomsFor(biome: Biome, trees?: SceneryDef['trees']): { detailed: PropSlots; simple: PropSlots; distant: PropSlots } {
  const level = (far: boolean): PropSlots => {
    if (biome === 'desert') return [[shrub()], [cactus()], [rockWarm()], [shrub()], [empty()], [empty()]];
    const slots = biomeSlots(far);
    if (trees?.conifers?.length) slots[0] = models(trees.conifers, far, () => slots[0][0]);
    if (trees?.broadleaves?.length) slots[1] = models(trees.broadleaves, far, () => slots[1][0]);
    // Cliff faces have no far version; propAsset falls back to the near one.
    slots.push(models(CLIFFS, far, empty), models(SCREE, far, empty));
    return slots;
  };
  const biomeSlots = (far: boolean): PropSlots => {
    const rocks = models(BOULDERS, far, rock);
    // Scrub cells (heath, alpenrose, dwarf pine): the Blender mugo, else a low shrub.
    const scrub = biome === 'moor' ? [scrubGeom(biome)] : models(['mugo'], far, () => scrubGeom(biome));
    if (biome === 'moor') {
      // Holm oak's dark olive crown sits with the moor grass; a bright beech would not.
      return [[shrub(MOOR_FOLIAGE)], models(['holm_oak'], far, () => (far ? broadleafSimple(MOOR_FOLIAGE[0]) : broadleafDetailed(MOOR_FOLIAGE))), rocks, scrub];
    }
    if (biome === 'spruce') {
      // The worker never asks for slot 1 here (spruce forests are all conifer).
      const spruce = models(['spruce_a', 'spruce_a', 'spruce_b'], far, far ? spruceSimple : spruceDetailed);
      return [spruce, spruce, rocks, scrub];
    }
    const conifers = biome === 'limestone' ? ['spruce_a', 'larch', 'scots_pine'] : ['spruce_a', 'spruce_a', 'spruce_b', 'larch'];
    return [
      models(conifers, far, far ? pineSimple : pineDetailed),
      models(['beech'], far, () => (far ? broadleafSimple() : broadleafDetailed())),
      rocks,
      scrub,
    ];
  };
  const simple = level(true);
  // Rocks, cliffs and scree keep their simple models: few of them, and their shape is the point.
  const distant = simple.map((slot, type) => (type === 0 || type === 1 || type === SCRUB_TYPE ? slot.map((g) => distantProp(g, type === 0 && biome !== 'desert' ? 'conifer' : type === SCRUB_TYPE ? 'scrub' : 'broadleaf')) : slot));
  return { detailed: level(false), simple, distant };
}

/** Stable pick of one of `n` models for a prop at world (x, z). */
const variantAt = (x: number, z: number, n: number) => {
  const h = Math.imul(Math.round(x * 4) ^ Math.imul(Math.round(z * 4), 0x27d4eb2d), 0x165667b1);
  // Fold the high bits down: a multiply's low bits only depend on the inputs' low bits.
  return ((h ^ (h >>> 15)) >>> 0) % n;
};

const overlaps = (a: ChunkSpec, b: ChunkSpec) =>
  a.x0 < b.x0 + b.size && b.x0 < a.x0 + a.size && a.z0 < b.z0 + b.size && b.z0 < a.z0 + a.size;

export class TerrainManager {
  readonly group = new THREE.Group();
  private workers: Worker[] = [];
  private inflight = new Map<number, ChunkSpec>();
  private workerLoad: number[] = [];
  private live = new Map<string, LiveChunk>();
  private desired = new Map<string, ChunkSpec>();
  private requestedKeys = new Set<string>();
  private nextId = 1;
  /** Desired chunks may still be missing. Cleared once every one is live or requested. */
  private pumpDirty = true;
  private lastFocus = new THREE.Vector2(Infinity, Infinity);
  private readyWorkers = 0;
  private material: THREE.MeshLambertMaterial;
  private propMaterial: THREE.MeshLambertMaterial;
  private rockMaterial: THREE.MeshLambertMaterial;
  private rockTint: [number, number, number];
  /** SceneryDef.bushTint: how far a bush takes the ground's colour, where a road sets its own. */
  private bushTint: number | undefined;
  /** SceneryDef.foliageTint: multiplies tree and bush colours. */
  private leafTint: [number, number, number];
  /** How far a tile's ground may reach past the tile: a narrower road moves it in (roadTrim.ts). */
  private readonly over: number;
  private propGeoms: { detailed: PropSlots; simple: PropSlots; distant: PropSlots };
  readonly windTime = { value: 0 };
  /** The sun's shadow frustum (`light.shadow.getFrustum()`), set by World. Shadow casters draw only for it. */
  readonly shadowView: { frustum: THREE.Frustum | null } = { frustum: null };
  quality: TerrainQuality;
  onProgress?: (loaded: number, wanted: number) => void;

  constructor(input: FieldInput, quality: TerrainQuality) {
    this.quality = quality;
    this.group.name = 'terrain';
    // Perf: matte ground, trees and rocks are Lambert lit by the sky's harmonics (skyLight.ts).
    this.material = skyLit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }));
    this.propMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    addWindSway(this.propMaterial, this.windTime, 0.012);
    skyLit(this.propMaterial);
    const biome = input.scenery.biome ?? 'alpine';
    this.propGeoms = propGeomsFor(biome, input.scenery.trees);
    // Cliffs, scree and boulders: the prop look without the wind sway, which grows with height above
    // 2 m and would bend a 14 m cliff face (scripts/blender/CLAUDE.md).
    this.rockMaterial = skyLit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    this.rockTint = input.scenery.rockTone ? ROCK_TINT[input.scenery.rockTone] : [1, 1, 1];
    this.bushTint = input.scenery.bushTint;
    this.leafTint = input.scenery.foliageTint ?? [1, 1, 1];
    this.over = input.trim ? 6 : 0;
    const n = Math.min(3, Math.max(2, (navigator.hardwareConcurrency || 4) - 2));
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./terrainWorker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e) => this.onMessage(i, e.data);
      w.postMessage({ type: 'init', input });
      this.workers.push(w);
      this.workerLoad.push(0);
    }
  }

  get ready(): boolean {
    return this.readyWorkers === this.workers.length;
  }

  /** Fraction of desired chunks currently displayed. */
  get progress(): number {
    if (!this.desired.size) return 0;
    let have = 0;
    for (const k of this.desired.keys()) if (this.live.has(k)) have++;
    return have / this.desired.size;
  }

  /** Fraction of the desired chunks within `radius` metres of the focus that are displayed. 1 when none are wanted. */
  progressWithin(radius: number): number {
    let want = 0;
    let have = 0;
    for (const [key, spec] of this.desired) {
      if (spec.dist > radius) continue;
      want++;
      if (this.live.has(key)) have++;
    }
    return want ? have / want : 0;
  }

  private onMessage(worker: number, msg: { type: string; res?: ChunkResult }) {
    if (msg.type === 'ready') {
      this.readyWorkers++;
      this.pumpDirty = true;
      return;
    }
    if (msg.type !== 'chunk' || !msg.res) return;
    this.workerLoad[worker]--;
    const spec = this.inflight.get(msg.res.id);
    this.inflight.delete(msg.res.id);
    if (!spec) return;
    this.requestedKeys.delete(spec.key);
    // A worker slot came free, so a chunk that was waiting can go out.
    this.pumpDirty = true;
    if (!this.desired.has(spec.key)) return;
    const live: LiveChunk = { spec, group: new THREE.Group(), casters: [], props: null };
    live.group = this.buildMesh(spec, msg.res, live);
    if (live.props) this.setPropDetail(live, this.propState(live, this.lastFocus.x, this.lastFocus.y));
    this.live.set(spec.key, live);
    this.collectGarbage();
  }

  private buildMesh(spec: ChunkSpec, res: ChunkResult, live: LiveChunk): THREE.Group {
    const casters = live.casters;
    const group = new THREE.Group();
    group.position.set(spec.x0, 0, spec.z0);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(res.positions, 3));
    geom.setAttribute('normal', new THREE.BufferAttribute(res.normals, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(res.colors, 3));
    geom.boundingBox = new THREE.Box3(new THREE.Vector3(-this.over, res.minY - 40, -this.over), new THREE.Vector3(spec.size + this.over, res.maxY + 20, spec.size + this.over));
    geom.boundingSphere = geom.boundingBox.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(geom, this.material);
    mesh.receiveShadow = true;
    mesh.castShadow = spec.castShadow;
    group.add(mesh);
    casters.push(mesh);

    const props = res.props;
    const tints = res.propTints ?? new Float32Array(0);
    const count = props.length / 6;
    if (count > 0) {
      const swap = spec.models === 'swap';
      const geoms = swap ? this.propGeoms.detailed : spec.models === 'distant' ? this.propGeoms.distant : this.propGeoms.simple;
      // One InstancedMesh per model, as before; a slot with several models splits its props.
      // `far` is the simple model of the same variant, for the swap and for shadows.
      const byModel = new Map<string, { type: number; geom: THREE.BufferGeometry; far: THREE.BufferGeometry; list: number[] }>();
      for (let i = 0; i < count; i++) {
        const type = props[i * 6 + 5];
        const slot = geoms[type];
        const v = slot.length > 1 ? variantAt(spec.x0 + props[i * 6], spec.z0 + props[i * 6 + 2], slot.length) : 0;
        const key = `${type}:${slot[v].id}`;
        let entry = byModel.get(key);
        if (!entry) {
          const simple = this.propGeoms.simple[type];
          byModel.set(key, (entry = { type, geom: slot[v], far: simple[v % simple.length], list: [] }));
        }
        entry.list.push(i);
      }
      const quads = Array.from({ length: QUAD * QUAD }, () => ({ near: [] as THREE.Object3D[], far: [] as THREE.Object3D[] }));
      const whole: THREE.Object3D[] = [];
      if (swap) live.props = { whole, quads, state: '' };
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const up = new THREE.Vector3(0, 1, 0);
      const s = new THREE.Vector3();
      const p = new THREE.Vector3();
      const c = new THREE.Color();
      // Near detailed chunks are the only ones that ever cast shadows (within 260 m, always inside lod0Distance).
      const split = spec.size === NEAR && spec.propDetail === 0;
      const cells = NEAR / SHADOW_CELL;
      // Cells in quadrant-major order (each quadrant's cells are one run), so a quadrant's props
      // and a shadow cell's props are both contiguous ranges of the instance list.
      const per = cells / QUAD;
      const cellOf = (i: number) => {
        const cx = Math.min(cells - 1, Math.max(0, Math.floor(props[i * 6] / SHADOW_CELL)));
        const cz = Math.min(cells - 1, Math.max(0, Math.floor(props[i * 6 + 2] / SHADOW_CELL)));
        const quad = Math.floor(cz / per) * QUAD + Math.floor(cx / per);
        return quad * per * per + (cz % per) * per + (cx % per);
      };
      byModel.forEach((entry) => {
        const { type, geom, far } = entry;
        let list = entry.list;
        // Sub-cell start offsets into `list` (cells + 1 entries), when the props are split.
        let starts: Int32Array | null = null;
        if (split) {
          // Stable counting sort by sub-cell, so each cell is one run of the chunk mesh's
          // instances. Instance order does not change the picture (opaque, depth-tested; tints follow the prop index).
          starts = new Int32Array(cells * cells + 1);
          for (const i of list) starts[cellOf(i) + 1]++;
          for (let c = 0; c < cells * cells; c++) starts[c + 1] += starts[c];
          const fill = starts.slice(0, cells * cells);
          const sorted = new Array<number>(list.length);
          for (const i of list) sorted[fill[cellOf(i)]++] = i;
          list = sorted;
        }
        const rockProp = isRockProp(type);
        // Bushes take part of their colour from the ground under them (the worker samples it).
        const groundTinted = type === SCRUB_TYPE && tints.length === count * 3;
        const mean = groundTinted ? meanColor(geom) : null;
        const inst = new THREE.InstancedMesh(geom, rockProp ? this.rockMaterial : this.propMaterial, list.length);
        const [tr, tg, tb] = this.rockTint;
        list.forEach((i, k) => {
          const o = i * 6;
          const scale = props[o + 3];
          q.setFromAxisAngle(up, props[o + 4]);
          // Trees vary in height (0.85-1.35) and lean a little warmer or cooler,
          // so a hillside is not one stamped tree. Rocks only vary in brightness.
          const h1 = ((i * 2654435761) >>> 0) % 1000 / 1000;
          const h2 = ((i * 40503 + 17) >>> 0) % 1000 / 1000;
          s.set(scale, rockProp ? scale : scale * (0.85 + h2 * 0.5), scale);
          p.set(props[o], props[o + 1], props[o + 2]);
          m.compose(p, q, s);
          inst.setMatrixAt(k, m);
          const tint = 0.86 + ((i * 7919) % 100) / 400;
          if (rockProp) inst.setColorAt(k, c.setRGB(tint * tr, tint * tg, tint * tb));
          else if (mean && tints[i * 3 + 1] > 0) {
            // A road that sets its own share is matching the ground: barely darker, and no ceiling to speak of.
            const share = this.bushTint ?? GROUND_TINT;
            const shade = this.bushTint === undefined ? BUSH_SHADE : BUSH_MATCH_SHADE;
            // (A ceiling on one channel and not another would turn a bush greener than its ground.)
            const most = this.bushTint === undefined ? 2.4 : 20;
            const to = (ch: number) => Math.min(most, Math.max(0.45, (tints[i * 3 + ch] * shade) / Math.max(mean[ch], 1e-3)));
            const base = [0.9 + h1 * 0.2, 1.0 + h2 * 0.05, 0.84 + (1 - h1) * 0.14];
            inst.setColorAt(
              k,
              c.setRGB(
                tint * (base[0] + (to(0) - base[0]) * share),
                tint * (base[1] + (to(1) - base[1]) * share),
                tint * (base[2] + (to(2) - base[2]) * share),
              ),
            );
          } else {
            const [lr, lg, lb] = this.leafTint;
            inst.setColorAt(k, c.setRGB(tint * (0.9 + h1 * 0.2) * lr, tint * (1.0 + h2 * 0.05) * lg, tint * (0.84 + (1 - h1) * 0.14) * lb));
          }
        });
        inst.receiveShadow = true;
        inst.computeBoundingSphere();
        group.add(inst);
        if (swap && far !== geom && starts) {
          // `inst` becomes the whole chunk's simple mesh; each quadrant gets a detailed and a simple
          // mesh over its run of instances (copies of that run: a subarray uploads as its own buffer).
          inst.geometry = far;
          inst.computeBoundingSphere();
          whole.push(inst);
          const mats = inst.instanceMatrix.array as Float32Array;
          const cols = inst.instanceColor?.array as Float32Array | undefined;
          const run = per * per;
          for (let qd = 0; qd < QUAD * QUAD; qd++) {
            const a = starts[qd * run];
            const b = starts[(qd + 1) * run];
            if (b === a) continue;
            const qm = new THREE.InstancedBufferAttribute(mats.subarray(a * 16, b * 16), 16);
            const qc = cols ? new THREE.InstancedBufferAttribute(cols.subarray(a * 3, b * 3), 3) : null;
            for (const [g, set] of [[geom, quads[qd].near], [far, quads[qd].far]] as const) {
              const sub = new THREE.InstancedMesh(g, inst.material, b - a);
              sub.instanceMatrix = qm;
              sub.instanceColor = qc;
              sub.receiveShadow = true;
              sub.castShadow = false;
              sub.visible = false;
              sub.computeBoundingSphere();
              group.add(sub);
              set.push(sub);
            }
          }
        }
        if (!starts) {
          inst.castShadow = spec.castShadow;
          casters.push(inst);
          return;
        }
        inst.castShadow = false;
        const matrices = inst.instanceMatrix.array as Float32Array;
        for (let c = 0; c < cells * cells; c++) {
          const a = starts[c];
          const b = starts[c + 1];
          if (b === a) continue;
          // Rock props cast with the rock material too: the sway material's depth pass would bend a cliff's shadow.
          // Perf: trees cast with their simple model (about half the triangles; same outline at shadow-map size).
          const caster = new ShadowCaster(rockProp ? geom : far, rockProp ? this.rockMaterial : this.propMaterial, b - a, this.shadowView);
          caster.instanceMatrix = new THREE.InstancedBufferAttribute(matrices.subarray(a * 16, b * 16), 16);
          caster.castShadow = spec.castShadow;
          caster.computeBoundingSphere();
          group.add(caster);
          casters.push(caster);
        }
      });
    }
    // Perf: a chunk never moves once placed (LOD swaps replace it, shadows only flip flags), so its
    // matrices are set once here instead of recomposed every frame. Never move a chunk without updateMatrix().
    group.traverse((o) => {
      o.matrixAutoUpdate = false;
      o.updateMatrix();
    });
    this.group.add(group);
    return group;
  }

  /** Remove chunks no longer desired once everything overlapping them is ready. */
  private collectGarbage() {
    for (const [key, chunk] of this.live) {
      if (this.desired.has(key)) continue;
      let covered = true;
      for (const spec of this.desired.values()) {
        if (overlaps(spec, chunk.spec) && !this.live.has(spec.key)) {
          covered = false;
          break;
        }
      }
      if (covered) {
        this.disposeChunk(chunk);
        this.live.delete(key);
      }
    }
  }

  private disposeChunk(chunk: LiveChunk) {
    this.group.remove(chunk.group);
    chunk.group.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) o.dispose();
      else if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
  }

  update(focus: THREE.Vector3, dt: number): void {
    this.windTime.value += dt;
    const fx = focus.x - this.lastFocus.x;
    const fz = focus.z - this.lastFocus.y;
    // Infinity - Infinity is NaN after a refresh; treat that as moved.
    if (!(fx * fx + fz * fz <= 24 * 24)) {
      this.lastFocus.set(focus.x, focus.z);
      this.computeDesired(focus.x, focus.z);
      this.collectGarbage();
      this.updateShadowFlags(focus.x, focus.z);
      for (const chunk of this.live.values()) if (chunk.props) this.setPropDetail(chunk, this.propState(chunk, focus.x, focus.z));
      this.pumpDirty = true;
    }
    if (this.pumpDirty) this.pump();
  }

  /**
   * Which trees a swap chunk draws: 'w' (the whole chunk, simple models) when it is past
   * propNearDistance, else one letter per quadrant, 'd' detailed or 's' simple. 30 m of hysteresis
   * keeps a quadrant from flickering on the line.
   */
  private propState(chunk: LiveChunk, px: number, pz: number): string {
    const limit = this.quality.propNearDistance ?? 180;
    const p = chunk.props;
    if (!p) return '';
    if (!Number.isFinite(px)) return 'd'.repeat(QUAD * QUAD);
    const { x0, z0, size } = chunk.spec;
    if (rectDistance(x0, z0, size, px, pz) >= limit + (p.state === 'w' ? 0 : 30)) return 'w';
    const qs = size / QUAD;
    let out = '';
    for (let q = 0; q < QUAD * QUAD; q++) {
      const d = rectDistance(x0 + (q % QUAD) * qs, z0 + Math.floor(q / QUAD) * qs, qs, px, pz);
      out += d < limit + (p.state[q] === 'd' ? 30 : 0) ? 'd' : 's';
    }
    return out;
  }

  private setPropDetail(chunk: LiveChunk, state: string) {
    const p = chunk.props;
    if (!p || p.state === state) return;
    p.state = state;
    for (const o of p.whole) o.visible = state === 'w';
    p.quads.forEach((q, i) => {
      const c = state[i];
      for (const o of q.near) o.visible = c === 'd';
      for (const o of q.far) o.visible = c === 's';
    });
  }

  private updateShadowFlags(px: number, pz: number) {
    for (const chunk of this.live.values()) {
      const cast = chunk.spec.size === NEAR && rectDistance(chunk.spec.x0, chunk.spec.z0, NEAR, px, pz) < 260;
      if (chunk.spec.castShadow === cast) continue;
      chunk.spec.castShadow = cast;
      for (const o of chunk.casters) o.castShadow = cast;
    }
  }

  /** Forces a full re-evaluation (e.g. after a quality change or teleport). */
  refresh(focus: THREE.Vector3): void {
    this.lastFocus.set(Infinity, Infinity);
    this.update(focus, 0);
  }

  private computeDesired(px: number, pz: number) {
    const q = this.quality;
    const desired = new Map<string, ChunkSpec>();
    const r = Math.ceil(q.viewDistance / FAR) + 1;
    const fcx = Math.floor(px / FAR);
    const fcz = Math.floor(pz / FAR);
    const density = q.treeDensity;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const fx = (fcx + dx) * FAR;
        const fz = (fcz + dz) * FAR;
        const fd = rectDistance(fx, fz, FAR, px, pz);
        if (fd > q.viewDistance) continue;
        if (fd < q.splitDistance) {
          for (let j = 0; j < 4; j++) {
            for (let i = 0; i < 4; i++) {
              const x0 = fx + i * NEAR;
              const z0 = fz + j * NEAR;
              const d = rectDistance(x0, z0, NEAR, px, pz);
              let lod: 0 | 1 | 2 = 2;
              if (d < q.lod0Distance) lod = 0;
              else if (d < q.splitDistance * 0.75) lod = 1;
              const segs = lod === 0 ? 64 : lod === 1 ? 32 : 16;
              const spacing = (lod === 0 ? 9 : lod === 1 ? 15 : 26) / density;
              const trees = q.treeDistance === undefined || d < q.treeDistance;
              const treeSpacing = trees ? spacing : 0;
              // Tree spacing is in the key, so a new density or tree range rebuilds the chunk.
              const key = `N${x0},${z0},${lod},${treeSpacing.toFixed(2)}`;
              desired.set(key, {
                key, x0, z0, size: NEAR, segs, treeSpacing,
                propDetail: lod === 0 ? 0 : 1,
                models: lod === 0 ? 'swap' : lod === 1 ? 'simple' : 'distant',
                treeScale: lod === 2 ? 1.25 : 1,
                dist: d,
                castShadow: d < 260,
              });
            }
          }
        } else {
          const trees = q.treeDistance === undefined || fd < q.treeDistance;
          // Past SPARSE_TREES a tree is a pixel or two: fewer, slightly bigger ones keep the slope
          // reading as wooded at about 40 % of the triangles.
          const sparse = fd > SPARSE_TREES;
          const treeSpacing = trees ? (sparse ? 75 : 48) / density : 0;
          const key = `F${fx},${fz},${treeSpacing.toFixed(2)}`;
          desired.set(key, {
            key, x0: fx, z0: fz, size: FAR, segs: 32, treeSpacing,
            propDetail: 1, models: 'distant', treeScale: sparse ? 2.1 : 1.7, dist: fd, castShadow: false,
          });
        }
      }
    }
    this.desired = desired;
  }

  private pump() {
    if (!this.ready) return;
    const missing = [...this.desired.values()]
      .filter((s) => !this.live.has(s.key) && !this.requestedKeys.has(s.key))
      .sort((a, b) => a.dist - b.dist);
    let sent = 0;
    for (const spec of missing) {
      let best = 0;
      for (let i = 1; i < this.workers.length; i++) if (this.workerLoad[i] < this.workerLoad[best]) best = i;
      if (this.workerLoad[best] >= 3) break;
      sent++;
      const id = this.nextId++;
      const req: ChunkRequest = {
        id, x0: spec.x0, z0: spec.z0, size: spec.size, segs: spec.segs,
        treeSpacing: spec.treeSpacing, propDetail: spec.propDetail, treeScale: spec.treeScale,
      };
      this.inflight.set(id, spec);
      this.requestedKeys.add(spec.key);
      this.workerLoad[best]++;
      this.workers[best].postMessage({ type: 'chunk', req });
    }
    // Everything missing is now in flight. The next reply or focus move sets the flag again.
    if (sent === missing.length) this.pumpDirty = false;
  }

  dispose(): void {
    for (const w of this.workers) w.terminate();
    for (const chunk of this.live.values()) this.disposeChunk(chunk);
    this.live.clear();
    this.material.dispose();
    this.propMaterial.dispose();
    this.rockMaterial.dispose();
    // Blender models are shared by every world (propAssets caches them); only code-built ones are ours.
    for (const g of new Set([...this.propGeoms.detailed.flat(), ...this.propGeoms.simple.flat()])) if (!isPropAsset(g)) g.dispose();
  }
}
