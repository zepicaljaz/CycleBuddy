import * as THREE from 'three';
import type { WallStone } from '../routes/stone';
import { mulberry32 } from '../util/math';
import { keepShared } from './materials';
import type { RetainingWalls, WallNode, WallRun } from './retainingWalls';
import { skyLit } from './skyLight';

/**
 * Draws the planned retaining walls (retainingWalls.ts): rough coursed stone in the colours of the
 * road's own rock (routes/stone.ts), angular capstones, and a grass bench behind each tier.
 *
 * Three meshes per 96 m map cell:
 * - `core`: the plain face and cap, mottled stone by stone. It is the far look, casts the shadow,
 *   and is the dark joint between the stones up close (a second material with a darker colour).
 * - `bench`: the ground behind the top, in the colour of the ground around it.
 * - `stones`: every block as its own faceted solid. Built a few panels per frame when the camera
 *   comes near, drawn near, and freed again far away: a whole pass of stones would be 100 MB.
 * Indexed, positions and byte colours only: the materials are flat-shaded, so no normals are stored.
 */

const CELL = 96;
/** Individual stones are drawn this near (cell edge to camera), with some hysteresis. */
const STONE_RANGE = 130;
const STONE_HYST = 20;
/** Stones this far away are freed. They are built from STONE_RANGE + STONE_AHEAD in. */
const STONE_FREE = 420;
const STONE_AHEAD = 60;
/** Panels built per frame (one is about 100-150 stones, half a millisecond). */
const PANELS_PER_FRAME = 3;
/** A cell this near and still bare means the camera was put here (a load, a jump): build it at once. */
const STONE_NOW = 30;
/** Walls further than this are hidden. */
const CORE_RANGE = 1500;
/** Course height, and how far the face leans back per metre of height. */
const COURSE = 0.44;
const BATTER = 0.1;
/** The core sits this far behind the face line; stones reach out in front of it. */
const CORE_IN = 0.05;

interface Masonry {
  stones: [number, number, number][];
  caps: [number, number, number][];
}

const linear = (hex: number): [number, number, number] => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};
const masonry = (stones: number[], caps: number[]): Masonry => ({ stones: stones.map(linear), caps: caps.map(linear) });

/** Colours of each kind of stone. Which road is built of which: routes/stone.ts. */
const MASONRY: Record<WallStone, Masonry> = {
  limestone: masonry([0xa09e98, 0x97948e, 0xa8a6a0, 0x8c8a84, 0x9b978e, 0x86847f, 0xaeaca5, 0x939088, 0x7f7c78, 0xa49e93], [0xaba8a2, 0xa09c95, 0xb1afa8]),
  cream: masonry([0xaca28e, 0xa0957f, 0xb5ac9a, 0x978b74, 0xa59a82, 0x8e836d, 0xb1a691, 0x9c9484, 0x8a7f6f], [0xb4ab99, 0xa99f89, 0xb9b1a2]),
  grey: masonry([0x8d8a83, 0x9b988f, 0x7d7a73, 0xa6a298, 0x868279, 0x757169, 0x948e82, 0x6b6862, 0x9d978b], [0xaba79c, 0x9c988e, 0xb4afa3]),
  granite: masonry([0x8d8984, 0x9a958f, 0x7f7c77, 0xa49f98, 0x726f6b, 0x93857b, 0xa6998f, 0x837f7d, 0x958d88], [0xaaa39d, 0x9e9792, 0xb2aba3]),
  slate: masonry([0x5f6262, 0x6c6f6d, 0x535757, 0x767875, 0x4a4d4d, 0x656662, 0x80817c, 0x5b5c5b, 0x6b685f], [0x7d7f7b, 0x70726f, 0x898984]),
  basalt: masonry([0x4c4945, 0x57534e, 0x413e3a, 0x645f58, 0x3a3835, 0x6c655d, 0x504a44, 0x5b5751], [0x6b655f, 0x5f5a54, 0x756e63]),
  brown: masonry(
    [0x8d705c, 0x9a7b64, 0x7b6152, 0xa58871, 0x86705f, 0x93786a, 0x6f5a4d, 0xa17660, 0x8c6a56, 0x9c8f82, 0x857c73, 0x77706a, 0xb0957d, 0x7f6858],
    [0xa39482, 0x94877a, 0xb1a18d, 0x8b7d70, 0xa08a76],
  ),
  rust: masonry([0x7d6a5c, 0x8a7a6c, 0x6f665f, 0x94806c, 0x7a756f, 0x85695a, 0x6a6058, 0x9c8b7a, 0x837e78, 0x8f8880], [0x968a7e, 0x887d73, 0xa1968a]),
  ochre: masonry([0xa58a5d, 0xb2986a, 0x987c51, 0xbba276, 0x8c724c, 0xaa916d, 0x9c8764, 0xb4a07d], [0xb49e76, 0xa8916a, 0xbeab86]),
  redstone: masonry([0x995944, 0xa6654e, 0x884c3a, 0xaf7259, 0x7c4335, 0x9c6350, 0xb28068, 0x8f5c4a], [0xab7762, 0x9d6854, 0xb78570]),
  mossy: masonry([0x847f61, 0x918b69, 0x757259, 0x9f9573, 0x6e6c4f, 0x8a7d5e, 0x796d4f, 0x93896e, 0x7e7b55], [0xa19876, 0x928c6a, 0x8b885f]),
};

/** The stone of one hairpin: the same every time, spread over the road's list. */
export function stoneOf(stones: readonly WallStone[], bend: number, seed: number): WallStone {
  const rng = mulberry32(seed * 131 + bend * 7561 + 3);
  rng();
  return stones[Math.floor(rng() * stones.length)];
}

export type GroundColor = (x: number, y: number, z: number) => readonly [number, number, number];

let stoneMat: THREE.MeshLambertMaterial | null = null;
let jointMat: THREE.MeshLambertMaterial | null = null;
let benchMat: THREE.MeshLambertMaterial | null = null;

function materials() {
  stoneMat ??= keepShared(skyLit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), 0.75));
  jointMat ??= keepShared(skyLit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, color: 0x6b6763 }), 0.75));
  benchMat ??= keepShared(skyLit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })));
  return { stoneMat, jointMat, benchMat };
}

/** Growable indexed buffer: position and byte colour (linear) per vertex. */
class Buf {
  pos: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  vert(x: number, y: number, z: number, c: readonly [number, number, number], k: number): number {
    this.pos.push(x, y, z);
    this.col.push(Math.min(255, c[0] * k * 255), Math.min(255, c[1] * k * 255), Math.min(255, c[2] * k * 255));
    return this.pos.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number): void {
    this.idx.push(a, b, c, a, c, d);
  }
  get tris(): number {
    return this.idx.length / 3;
  }
  geometry(ox: number, oz: number): THREE.BufferGeometry {
    const p = new Float32Array(this.pos);
    for (let i = 0; i < p.length; i += 3) {
      p[i] -= ox;
      p[i + 2] -= oz;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(this.col, (v) => Math.round(v)), 3, true));
    const n = p.length / 3;
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    return g;
  }
}

interface CellBufs {
  core: Buf;
  bench: Buf;
}

/** One panel of stones waiting to be built. */
interface Job {
  face: Face;
  panel: Panel;
  seed: number;
  look: Masonry;
}

interface Cell {
  cx: number;
  cz: number;
  core: THREE.Mesh | null;
  bench: THREE.Mesh | null;
  jobs: Job[];
  stones: THREE.Mesh | null;
  /** Stones under construction: the buffer and the next job. */
  building: Buf | null;
  next: number;
  near: boolean;
  dist: number;
}

export interface WallMeshes {
  group: THREE.Group;
  /** Triangles built up front, for tests and the preview. */
  tris: { core: number; bench: number };
  update(eye: THREE.Vector3): void;
  /** Builds every stone of one cell or all of them, for tests: triangles. */
  stoneTriangles(): number;
}

/** A run's face as arc length: every quantity along it is a lookup. */
class Face {
  readonly s: number[] = [0];
  readonly nodes: WallNode[];
  readonly length: number;

  constructor(run: WallRun) {
    // Both ends turn back into the slope, so a wall never ends in an open section.
    const src = run.nodes;
    const wing = (a: WallNode): WallNode => ({ ...a, x: a.x - a.nx * a.depth, z: a.z - a.nz * a.depth });
    const first = src[0];
    const last = src[src.length - 1];
    const turn = (a: WallNode, other: WallNode, sign: number): WallNode => {
      // The return wall faces out of the end of the run.
      const tx = (other.x - a.x) * sign;
      const tz = (other.z - a.z) * sign;
      const l = Math.hypot(tx, tz) || 1;
      return { ...a, nx: -tx / l, nz: -tz / l };
    };
    const startFace = turn(first, src[1], 1);
    const endFace = turn(last, src[src.length - 2], 1);
    this.nodes = [
      { ...wing(first), nx: startFace.nx, nz: startFace.nz },
      { ...first, nx: first.nx + startFace.nx, nz: first.nz + startFace.nz },
      ...src.slice(1, -1),
      { ...last, nx: last.nx + endFace.nx, nz: last.nz + endFace.nz },
      { ...wing(last), nx: endFace.nx, nz: endFace.nz },
    ].map((p) => {
      const l = Math.hypot(p.nx, p.nz) || 1;
      return { ...p, nx: p.nx / l, nz: p.nz / l };
    });
    for (let k = 1; k < this.nodes.length; k++) {
      const a = this.nodes[k - 1];
      const b = this.nodes[k];
      this.s.push(this.s[k - 1] + Math.max(1e-3, Math.hypot(b.x - a.x, b.z - a.z)));
    }
    this.length = this.s[this.s.length - 1];
  }

  at(s: number, out: FaceAt): void {
    const S = this.s;
    let lo = 0;
    let hi = S.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (S[m] <= s) lo = m;
      else hi = m;
    }
    const t = Math.max(0, Math.min(1, (s - S[lo]) / (S[hi] - S[lo])));
    const a = this.nodes[lo];
    const b = this.nodes[hi];
    out.x = a.x + (b.x - a.x) * t;
    out.z = a.z + (b.z - a.z) * t;
    const nx = a.nx + (b.nx - a.nx) * t;
    const nz = a.nz + (b.nz - a.nz) * t;
    const l = Math.hypot(nx, nz) || 1;
    out.nx = nx / l;
    out.nz = nz / l;
    out.top = a.top + (b.top - a.top) * t;
    out.base = a.base + (b.base - a.base) * t;
    out.tight = a.tight + (b.tight - a.tight) * t;
    out.depth = a.depth + (b.depth - a.depth) * t;
    out.room = Math.max(0, Math.min(1, (out.depth - 0.6) / 0.8));
    out.batter = batterOf(out.depth, out.top - out.base);
  }
}

interface FaceAt {
  x: number;
  z: number;
  nx: number;
  nz: number;
  top: number;
  base: number;
  tight: number;
  depth: number;
  /** 1 with a bench behind the top, 0 where the next road is right there. */
  room: number;
  batter: number;
}

const P: FaceAt = { x: 0, z: 0, nx: 0, nz: 0, top: 0, base: 0, tight: 0, depth: 1, room: 1, batter: 0.1 };

/** The face leans back this much per metre: less where the next road leaves no depth for it. */
function batterOf(depth: number, height: number): number {
  return Math.max(0, Math.min(BATTER, (depth - 0.5) / Math.max(1, height)));
}

/** Stretches of the wall that step in or out and up or down a little, with a rough pier between. */
interface Panel {
  s0: number;
  s1: number;
  out: number;
  up: number;
}

function panels(face: Face, rng: () => number): Panel[] {
  const list: Panel[] = [];
  // A panel never runs round the corner into a return wall: a stone across it would cut it off.
  const corners = [face.s[1], face.s[face.s.length - 2], face.length];
  let s = 0;
  while (s < face.length - 0.01) {
    let stop = face.length;
    for (const c of corners) if (c > s + 0.01 && c < stop) stop = c;
    let e = s + 7 + rng() * 9;
    if (stop - e < 4) e = stop;
    const prev = list[list.length - 1];
    let up = [0, 0, 0.2, 0.36][Math.floor(rng() * 4)];
    if (prev && Math.abs(prev.up - up) > 0.3) up = 0.2;
    list.push({ s0: s, s1: e, out: rng() * 0.22, up });
    s = e;
  }
  return list;
}

/** Bakes the plan. `ground` gives the colour of level ground at a point, `stone` what a hairpin's walls are built of. */
export function buildRetainingWalls(walls: Pick<RetainingWalls, 'runs'>, ground: GroundColor, stone: (bend: number) => WallStone): WallMeshes {
  const cells = new Map<string, Cell & { bufs: CellBufs }>();
  const entry = (x: number, z: number) => {
    const ix = Math.floor(x / CELL);
    const iz = Math.floor(z / CELL);
    const k = `${ix},${iz}`;
    let c = cells.get(k);
    if (!c) {
      c = {
        cx: (ix + 0.5) * CELL, cz: (iz + 0.5) * CELL, core: null, bench: null, jobs: [], stones: null, building: null, next: 0, near: false, dist: Infinity,
        bufs: { core: new Buf(), bench: new Buf() },
      };
      cells.set(k, c);
    }
    return c;
  };
  const cellAt = (x: number, z: number): CellBufs => entry(x, z).bufs;
  for (const run of walls.runs) {
    if (run.nodes.length < 2) continue;
    const rng = mulberry32(run.seed * 31 + 17);
    const face = new Face(run);
    const list = panels(face, rng);
    const look = MASONRY[run.stone ?? stone(run.bend)];
    for (const panel of list) {
      face.at((panel.s0 + panel.s1) / 2, P);
      entry(P.x, P.z).jobs.push({ face, panel, seed: Math.floor(rng() * 1e9), look });
    }
    // The core goes in the cell its stones go in: it turns dark when they show.
    core(face, look, rng, (s) => {
      let panel = list[0];
      for (const p of list) if (s >= p.s0) panel = p;
      face.at((panel.s0 + panel.s1) / 2, P);
      return cellAt(P.x, P.z).core;
    });
    bench(run, rng, cellAt, ground);
  }

  const group = new THREE.Group();
  group.name = 'retaining-walls';
  // Beside a narrower road the lines were moved in before this (retainingWalls.ts movedRuns).
  group.userData.fits = true;
  const mats = materials();
  const out: Cell[] = [];
  const tris = { core: 0, bench: 0 };
  const add = (c: Cell, b: Buf, mat: THREE.Material, shadow: boolean): THREE.Mesh | null => {
    if (!b.idx.length) return null;
    const m = new THREE.Mesh(b.geometry(c.cx, c.cz), mat);
    m.position.set(c.cx, 0, c.cz);
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    group.add(m);
    return m;
  };
  for (const c of cells.values()) {
    c.core = add(c, c.bufs.core, mats.stoneMat, true);
    c.bench = add(c, c.bufs.bench, mats.benchMat, false);
    tris.core += c.bufs.core.tris;
    tris.bench += c.bufs.bench.tris;
    c.bufs = { core: new Buf(), bench: new Buf() };
    out.push(c);
  }

  /** Builds up to `limit` panels of a cell's stones; true once they are all there. */
  const build = (c: Cell, limit: number): boolean => {
    c.building ??= new Buf();
    const end = Math.min(c.jobs.length, c.next + limit);
    for (; c.next < end; c.next++) layStones(c.jobs[c.next], c.building);
    if (c.next < c.jobs.length) return false;
    c.stones = add(c, c.building, mats.stoneMat, false);
    if (c.stones) c.stones.visible = false;
    c.building = null;
    return true;
  };
  const show = (c: Cell, near: boolean) => {
    c.near = near;
    if (c.core) c.core.material = near ? mats.jointMat : mats.stoneMat;
    if (c.stones) c.stones.visible = near;
  };
  let lastX = Infinity;
  let lastZ = Infinity;
  return {
    group,
    tris,
    stoneTriangles: () => {
      let n = 0;
      for (const c of out) {
        const b = new Buf();
        for (const j of c.jobs) layStones(j, b);
        n += b.tris;
      }
      return n;
    },
    update: (eye) => {
      const mx = eye.x - lastX;
      const mz = eye.z - lastZ;
      if (mx * mx + mz * mz > 64) {
        lastX = eye.x;
        lastZ = eye.z;
        for (let k = 0; k < out.length; k++) {
          const c = out[k];
          const dx = Math.max(0, Math.abs(c.cx - eye.x) - CELL / 2);
          const dz = Math.max(0, Math.abs(c.cz - eye.z) - CELL / 2);
          c.dist = Math.sqrt(dx * dx + dz * dz);
          const shown = c.dist < CORE_RANGE;
          if (c.core) c.core.visible = shown;
          if (c.bench) c.bench.visible = shown;
          if (c.dist > STONE_FREE && (c.stones || c.building)) {
            if (c.stones) {
              group.remove(c.stones);
              c.stones.geometry.dispose();
            }
            c.stones = null;
            c.building = null;
            c.next = 0;
            show(c, false);
          }
        }
      }
      // The nearest unfinished cell gets this frame's share.
      let pick: Cell | null = null;
      for (let k = 0; k < out.length; k++) {
        const c = out[k];
        if (!c.stones && c.jobs.length && c.next < c.jobs.length && c.dist < STONE_RANGE + STONE_AHEAD) {
          if (c.dist < STONE_NOW) build(c, Infinity);
          else if (!pick || c.dist < pick.dist) pick = c;
        }
        const near = c.stones !== null && c.dist < (c.near ? STONE_RANGE + STONE_HYST : STONE_RANGE);
        if (near !== c.near) show(c, near);
      }
      if (pick) build(pick, PANELS_PER_FRAME);
    },
  };
}

/** A point on the face: `v` metres below the top, `out` metres in front of the face line. */
function facePoint(face: Face, s: number, v: number, up: number, out: number, dst: [number, number, number]): void {
  face.at(s, P);
  const y = P.top + up * P.room - v;
  const lean = Math.max(0, y - P.base - 0.5) * P.batter;
  // Squeezed against a lane the stones keep to the face; behind it, to the depth there is.
  const o = out > 0 ? out * (1 - 0.72 * P.tight) : Math.max(out, -P.depth + lean + 0.02);
  dst[0] = P.x + P.nx * (o - lean);
  dst[1] = y;
  dst[2] = P.z + P.nz * (o - lean);
}

const C8: [number, number, number][] = Array.from({ length: 8 }, () => [0, 0, 0] as [number, number, number]);

/**
 * One block: a front face with knocked-about corners and a wider back ring inside the wall.
 * s0..s1 along the face, v0 (upper) to v1 (lower) below the top.
 */
function block(
  buf: Buf, face: Face, s0: number, s1: number, v0: number, v1: number, up: number, front: number, back: number,
  color: readonly [number, number, number], shade: number, rng: () => number, rough: number,
): void {
  const w = s1 - s0;
  const h = v1 - v0;
  const bevel = Math.min(0.06, Math.min(w, h) * 0.15);
  const corner = (k: number, s: number, v: number, sSign: number, vSign: number) => {
    const j = () => (rng() - 0.5) * rough;
    facePoint(face, s + sSign * (bevel + Math.abs(j()) * 0.6), v + vSign * (bevel * 0.8 + Math.abs(j()) * 0.5), up, front + j() * 0.9, C8[k]);
    facePoint(face, s, v, up, back, C8[k + 4]);
  };
  corner(0, s0, v0, 1, 1);
  corner(1, s1, v0, -1, 1);
  corner(2, s1, v1, -1, -1);
  corner(3, s0, v1, 1, -1);
  const id: number[] = [];
  for (let k = 0; k < 8; k++) {
    // The top edge catches a little more light, the foot a little dirt.
    const g = k === 0 || k === 1 ? 1.06 : k < 4 ? 0.95 : 0.8;
    id.push(buf.vert(C8[k][0], C8[k][1], C8[k][2], color, shade * g));
  }
  // Which way round the corners go depends on which side of the line the face looks to.
  const [a, b, c] = [C8[0], C8[1], C8[3]];
  face.at((s0 + s1) / 2, P);
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const nz = ux * vy - uy * vx;
  const flip = nx * P.nx + nz * P.nz < 0;
  const q = (p0: number, p1: number, p2: number, p3: number) => {
    if (flip) buf.quad(id[p3], id[p2], id[p1], id[p0]);
    else buf.quad(id[p0], id[p1], id[p2], id[p3]);
  };
  q(0, 1, 2, 3);
  q(4, 5, 1, 0);
  q(5, 6, 2, 1);
  q(6, 7, 3, 2);
  q(7, 4, 0, 3);
}

function layStones(job: Job, buf: Buf): void {
  const rng = mulberry32(job.seed);
  stoneCourses(job.face, job.panel, job.look, rng, buf);
  capstones(job.face, job.panel, job.look, rng, buf);
}

function stoneCourses(face: Face, p: Panel, look: Masonry, rng: () => number, buf: Buf): void {
  // Each panel starts with a rough pier of bigger, prouder stones.
  const pier = p.s1 - p.s0 > 1.6 ? 0.75 + rng() * 0.35 : 0;
  let maxH = 0;
  for (let s = p.s0; s <= p.s1 + 0.01; s += 1.2) {
    face.at(Math.min(s, p.s1), P);
    maxH = Math.max(maxH, P.top + p.up - P.base);
  }
  const rows = Math.ceil(maxH / COURSE);
  // Stones two courses tall reach into the next row: spans of it already filled.
  let taken: [number, number][] = [];
  for (let r = 0; r < rows; r++) {
    const v0 = r * COURSE;
    const v1 = v0 + COURSE;
    const nextTaken: [number, number][] = [];
    let s = p.s0;
    if (pier) {
      // Long and short, course by course.
      const w = pier + (r % 2 ? 0.28 : 0);
      putStone(face, buf, look, s, s + w, v0, v1, p, 0.16 + rng() * 0.1, rng, 0.1);
      s += w;
    }
    let first = true;
    while (s < p.s1 - 0.02) {
      const filled = taken.find(([a, b]) => s >= a - 0.02 && s < b - 0.02);
      if (filled) {
        s = filled[1];
        continue;
      }
      let w = first && r % 2 ? 0.4 + rng() * 0.25 : 0.62 + rng() * 0.75;
      first = false;
      let room = p.s1 - s;
      for (const [a] of taken) if (a > s) room = Math.min(room, a - s);
      if (room - w < 0.42) w = room;
      const tall = rng() < 0.13 && w > 0.55 && w < 1.1 && r + 1 < rows;
      putStone(face, buf, look, s, s + w, v0, tall ? v1 + COURSE : v1, p, 0.015 + rng() * 0.11 + (tall ? 0.04 : 0), rng, 0.075);
      if (tall) nextTaken.push([s, s + w]);
      s += w;
    }
    taken = nextTaken;
  }
}

function putStone(face: Face, buf: Buf, look: Masonry, s0: number, s1: number, v0: number, v1: number, p: Panel, front: number, rng: () => number, rough: number): void {
  face.at((s0 + s1) / 2, P);
  // Whole stone under the ground: skip it.
  if (P.top + p.up - v0 < P.base + 0.15) return;
  const gap = 0.012;
  const height = P.top + p.up - P.base;
  const low = 1 - 0.14 * Math.min(1, v1 / Math.max(1, height));
  const shade = (0.86 + rng() * 0.26) * low;
  block(buf, face, s0 + gap, s1 - gap, v0 + gap, v1 - gap, p.up, p.out + front, -CORE_IN - 0.05, look.stones[Math.floor(rng() * look.stones.length)], shade, rng, rough);
}

/** Flat angular slabs along the top, overhanging the face. */
function capstones(face: Face, panel: Panel, look: Masonry, rng: () => number, buf: Buf): void {
  let s = panel.s0;
  while (s < panel.s1 - 0.05) {
    let w = 0.8 + rng() * 0.95;
    if (panel.s1 - (s + w) < 0.45) w = panel.s1 - s;
    const s1 = s + w;
    const h = 0.17 + rng() * 0.13;
    const over = panel.out + 0.17 + rng() * 0.1;
    const tilt = (rng() - 0.5) * 0.1;
    const roll = (rng() - 0.5) * 0.09;
    const color = look.caps[Math.floor(rng() * look.caps.length)];
    const shade = 0.88 + rng() * 0.24;
    const back = -0.72 - rng() * 0.2;
    const pt = (a: number, out: number, y: number): number => {
      facePoint(face, a, 0, panel.up, out, C8[0]);
      const yy = C8[0][1] + y + (a < s + w / 2 ? tilt : -tilt) * 0.5 + (out > 0 ? roll : -roll) * 0.5;
      return buf.vert(C8[0][0], yy, C8[0][2], color, shade * (y > 0.1 ? 1.08 : 0.82));
    };
    const g = 0.015;
    const a = s + g;
    const b = s1 - g;
    const k = () => (rng() - 0.5) * 0.09;
    const i0 = pt(a, over + k(), -0.03);
    const i1 = pt(b, over + k(), -0.03);
    const i2 = pt(b, back, -0.03);
    const i3 = pt(a, back, -0.03);
    const j0 = pt(a, over - 0.05 + k(), h + k() * 0.6);
    const j1 = pt(b, over - 0.05 + k(), h + k() * 0.6);
    const j2 = pt(b, back + 0.06, h * 0.9 + k() * 0.4);
    const j3 = pt(a, back + 0.06, h * 0.9 + k() * 0.4);
    // The top must face up; the winding depends on the side the face looks to.
    const flip = windingFlip(buf, j0, j1, j2);
    const q = (p0: number, p1: number, p2: number, p3: number) => (flip ? buf.quad(p3, p2, p1, p0) : buf.quad(p0, p1, p2, p3));
    q(j0, j1, j2, j3);
    q(i0, i1, j1, j0);
    q(i1, i2, j2, j1);
    q(i2, i3, j3, j2);
    q(i3, i0, j0, j3);
    q(i3, i2, i1, i0);
    s = s1;
  }
}

/** True when triangle (a, b, c) of the buffer faces down. */
function windingFlip(buf: Buf, a: number, b: number, c: number): boolean {
  const p = buf.pos;
  const ux = p[b * 3] - p[a * 3], uz = p[b * 3 + 2] - p[a * 3 + 2];
  const vx = p[c * 3] - p[a * 3], vz = p[c * 3 + 2] - p[a * 3 + 2];
  return uz * vx - ux * vz < 0;
}

/** The plain face behind the stones, mottled in big blocks, with a simple cap. */
function core(face: Face, look: Masonry, rng: () => number, bufAt: (s: number) => Buf): void {
  const nodes = face.nodes;
  const pt = (n: WallNode, v: number, out: number): [number, number, number] => {
    const y = n.top - v;
    const lean = Math.max(0, y - n.base - 0.5) * batterOf(n.depth, n.top - n.base);
    const o = out > 0 ? out * (1 - 0.72 * n.tight) : Math.max(out, -n.depth + lean + 0.02);
    return [n.x + n.nx * (o - lean), y, n.z + n.nz * (o - lean)];
  };
  for (let k = 0; k + 1 < nodes.length; k++) {
    const a = nodes[k];
    const b = nodes[k + 1];
    const buf = bufAt((face.s[k] + face.s[k + 1]) / 2);
    const h = Math.max(a.top - a.base, b.top - b.base);
    const rows = Math.max(1, Math.round(h / (COURSE * 2)));
    const emit = (p0: [number, number, number], p1: [number, number, number], p2: [number, number, number], p3: [number, number, number], c: readonly [number, number, number], shade: number, nx: number, ny: number, nz: number) => {
      const i = [p0, p1, p2, p3].map((p) => buf.vert(p[0], p[1], p[2], c, shade));
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
      const vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
      const d = (uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz;
      if (d < 0) buf.quad(i[3], i[2], i[1], i[0]);
      else buf.quad(i[0], i[1], i[2], i[3]);
    };
    for (let r = 0; r < rows; r++) {
      const f0 = r / rows;
      const f1 = (r + 1) / rows;
      emit(
        pt(a, (a.top - a.base) * f0, -CORE_IN), pt(b, (b.top - b.base) * f0, -CORE_IN),
        pt(b, (b.top - b.base) * f1, -CORE_IN), pt(a, (a.top - a.base) * f1, -CORE_IN),
        look.stones[Math.floor(rng() * look.stones.length)], (0.84 + rng() * 0.2) * (1 - 0.1 * f1), a.nx + b.nx, 0.05, a.nz + b.nz,
      );
    }
    // Cap: a lip on top, so the far wall still ends in a line of lighter stone.
    const cap = look.caps[Math.floor(rng() * look.caps.length)];
    const lift = 0.03;
    const f0 = pt(a, -lift, 0.1);
    const f1 = pt(b, -lift, 0.1);
    emit(pt(a, 0.12, 0.1), pt(b, 0.12, 0.1), f1, f0, cap, 0.92, a.nx + b.nx, 0.05, a.nz + b.nz);
    emit(f0, f1, pt(b, -lift, -0.7), pt(a, -lift, -0.7), cap, 1, 0, 1, 0);
  }
}

/** Grass behind the top: level, a little uneven, running into the slope. */
function bench(run: WallRun, rng: () => number, cellAt: (x: number, z: number) => CellBufs, ground: GroundColor): void {
  const nodes = run.nodes;
  // The ground colour is dear to ask for; every fourth node is plenty for a blend.
  const colors: (readonly [number, number, number])[] = [];
  const pick = (k: number): [number, number, number] => {
    const n = nodes[k];
    const c = ground(n.x - n.nx * n.depth * 0.6, n.top, n.z - n.nz * n.depth * 0.6);
    return [c[0], c[1], c[2]];
  };
  let prevK = 0;
  let prev = pick(0);
  colors.push(prev);
  for (let k = 1; k < nodes.length; k++) {
    if (k % 6 && k !== nodes.length - 1) continue;
    const c = pick(k);
    for (let j = prevK + 1; j <= k; j++) {
      const t = (j - prevK) / (k - prevK);
      colors.push([prev[0] + (c[0] - prev[0]) * t, prev[1] + (c[1] - prev[1]) * t, prev[2] + (c[2] - prev[2]) * t]);
    }
    prevK = k;
    prev = c;
  }
  const cols = Math.max(1, Math.min(4, Math.round(Math.max(...nodes.map((n) => n.depth)) / 1.8)));
  const jit = nodes.map(() => Array.from({ length: cols + 1 }, () => rng()));
  const pt = (k: number, c: number): [number, number, number] => {
    const n = nodes[k];
    const f = c / cols;
    const lean = Math.max(0, n.top - n.base - 0.5) * batterOf(n.depth, n.top - n.base);
    const near = Math.min(0.35 + lean, n.depth * 0.8);
    const inn = near + (n.depth - near) * f;
    // The bench crowns a little, so its facets catch the light like the ground around it.
    const bump = c === 0 ? 0.02 : c === cols ? 0.06 : 0.05 + jit[k][c] * 0.16;
    return [n.x - n.nx * inn, n.top + bump, n.z - n.nz * inn];
  };
  for (let k = 0; k + 1 < nodes.length; k++) {
    const buf = cellAt((nodes[k].x + nodes[k + 1].x) / 2, (nodes[k].z + nodes[k + 1].z) / 2).bench;
    for (let c = 0; c < cols; c++) {
      const tri = (a: [number, number, number], b: [number, number, number], d: [number, number, number], s: number) => {
        const col = colors[k];
        const i = [a, b, d].map((p) => buf.vert(p[0], p[1], p[2], col, s));
        // Up.
        const ux = b[0] - a[0], uz = b[2] - a[2];
        const vx = d[0] - a[0], vz = d[2] - a[2];
        if (uz * vx - ux * vz < 0) buf.idx.push(i[0], i[2], i[1]);
        else buf.idx.push(i[0], i[1], i[2]);
      };
      const p00 = pt(k, c);
      const p10 = pt(k + 1, c);
      const p01 = pt(k, c + 1);
      const p11 = pt(k + 1, c + 1);
      tri(p00, p10, p11, 0.94 + rng() * 0.12);
      tri(p00, p11, p01, 0.94 + rng() * 0.12);
    }
    // On up to the verge of the road above.
    const la = nodes[k];
    const lb = nodes[k + 1];
    if (la.lip === la.lip && lb.lip === lb.lip) {
      const lip = (n: WallNode): [number, number, number] => [n.x - n.nx * n.lip, n.lipY, n.z - n.nz * n.lip];
      // From in front of where the bench goes under, or the slope would show between the two.
      const from = (n: WallNode): [number, number, number] => {
        const inn = Math.max(0.5, Math.min(n.depth - 1, n.lip - 0.5));
        return [n.x - n.nx * inn, n.top + 0.09, n.z - n.nz * inn];
      };
      const a = from(la);
      const b = from(lb);
      const c = lip(la);
      const d = lip(lb);
      const i = [a, b, c, d].map((p) => buf.vert(p[0], p[1], p[2], colors[k], 0.97));
      const ux = b[0] - a[0], uz = b[2] - a[2];
      const vx = c[0] - a[0], vz = c[2] - a[2];
      if (uz * vx - ux * vz < 0) buf.idx.push(i[0], i[2], i[1], i[1], i[2], i[3]);
      else buf.idx.push(i[0], i[1], i[2], i[1], i[3], i[2]);
    }
  }
}
