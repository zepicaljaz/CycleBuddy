import keptDraws from '../routes/real/keptDraws.json';
import * as THREE from 'three';
import type { Route, RouteSample } from '../routes/route';
import { mulberry32 } from '../util/math';
import type { Prepared } from './batch';
import { PALETTES, SLATE_PALETTE, type Building, type BuildingKind, type BuildingPalette } from './buildings';
import { parkedCar, pickPaint, type CarKind } from './cars';
import { paint, placement, surface } from './geometry';
import type { MatKind } from './materials';
import { houseLook, type HouseLook } from './houseLooks';
import { faceUp, Props } from './props';
import { ROAD_HALF_WIDTH, type TerrainField } from './terrainField';

export type Style = keyof typeof PALETTES;

/** Which building palette suits the route. */
export function styleFor(route: Route): Style {
  const biome = route.def.scenery.biome;
  if (biome === 'desert' || biome === 'moor' || biome === 'limestone') return biome;
  if (biome === 'mediterranean') return 'mediterranean';
  return ['riviera', 'cypress', 'provence', 'hills'].includes(route.def.id) ? 'mediterranean' : 'alpine';
}

export const EDGE = ROAD_HALF_WIDTH;
export const WALK = 2.4;
/** Back of the pavement, measured from the centreline. */
export const FRONT = EDGE + WALK;
export const KERB = 0.15;

export type Weights = [BuildingKind, number][];

export function weighted<T>(r: number, list: [T, number][]): T {
  let t = r * list.reduce((a, [, w]) => a + w, 0);
  for (const [k, w] of list) {
    t -= w;
    if (t <= 0) return k;
  }
  return list[list.length - 1][0];
}

export const CAR_MIX: [CarKind, number][] = [['city', 3], ['hatch', 4], ['sedan', 3], ['suv', 3], ['van', 1]];

export const UP = new THREE.Vector3(0, 1, 0);

export interface Spot {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

const TAKEN_CELL = 64;
const cellKey = (i: number, k: number) => (i + 32768) * 65536 + (k + 32768);

/** Two boxes (centres `dx, dz` apart; each a yaw's cos/sin and half sizes) do not overlap (SAT). */
function apartBoxes(dx: number, dz: number, c: number, s: number, hd: number, hw: number, c2: number, s2: number, hd2: number, hw2: number): boolean {
  for (let k = 0; k < 4; k++) {
    const ax = k === 0 ? c : k === 1 ? s : k === 2 ? c2 : s2;
    const az = k === 0 ? -s : k === 1 ? c : k === 2 ? -s2 : c2;
    const ra = hd * Math.abs(c * ax - s * az) + hw * Math.abs(s * ax + c * az);
    const rb = hd2 * Math.abs(c2 * ax - s2 * az) + hw2 * Math.abs(s2 * ax + c2 * az);
    if (Math.abs(dx * ax + dz * az) >= ra + rb - 0.05) return true;
  }
  return false;
}

/** Per real road: [random numbers drawn, buildings of the town standing] at each `mark`, from before its first fixes. */
const KEPT_DRAWS = keptDraws as unknown as Record<string, Record<string, number[]>>;

/** Shared state while laying out houses: the route, what is taken, and helpers to put things down. */
export class Site {
  readonly rng: () => number;
  pal: BuildingPalette;
  /** The region's own houses (houseLooks.ts), a town's own while that town is built; null on every road without one. */
  look: HouseLook | null = null;
  readonly water: number | null;
  /** Built-on boxes: centre x, z, cos and sin of yaw, half depth, half width. */
  private taken: number[] = [];
  /** `taken` boxes by 64 m cell (box index lists), so `free` looks only at boxes near it. */
  private takenCells = new Map<number, number[]>();
  private takenStamp: Uint32Array = new Uint32Array(64);
  private takenQuery = 0;
  /** Camera blockers: centre x, z, cos, sin, half depth, half width, base y, height. */
  private solids: number[] = [];
  private tmp: RouteSample = { x: 0, y: 0, z: 0, tx: 1, tz: 0, grade: 0 };
  private seed = 1;
  /** Random numbers drawn so far, and a jump to another place in the same row of them. */
  private drawn = 0;
  private readonly jump: (to: number) => void;
  private readonly kept: Record<string, number[]> | undefined;
  /** Every `mark` passed, in the form of keptDraws.json. */
  readonly marks: Record<string, number[]> = {};
  /** Buildings put down so far (houses, garages, churches...). */
  buildings = 0;
  /** Where a drive, lane or path leaves the road: roadside rails stay open there. Metres along the route. */
  readonly openings: { side: number; s0: number; s1: number }[] = [];

  constructor(
    readonly route: Route,
    readonly field: TerrainField,
    readonly props: Props,
    readonly style: Style,
  ) {
    let next = mulberry32(route.def.seed + 313);
    this.rng = () => {
      this.drawn++;
      return next();
    };
    this.jump = (to) => {
      this.drawn = to;
      next = mulberry32(route.def.seed + 313 + Math.imul(to, 0x6d2b79f5));
    };
    this.kept = KEPT_DRAWS[route.def.id];
    this.pal = route.def.scenery.houses?.slate ? SLATE_PALETTE : PALETTES[style];
    this.water = route.def.scenery.waterLevel;
    this.lookOf();
  }

  /** From here on the houses of `town` (SceneryDef.houses.looks), or the route's own look. */
  lookOf(town?: string): void {
    const houses = this.route.def.scenery.houses;
    this.look = houseLook((town && houses?.looks?.[town]) || houses?.look);
    if (this.look) this.pal = this.look.palette;
  }

  /** The tints of a building at (x, z): a wall colour of its own type where the region's material sets it. */
  private ownTints(b: Building, x: number, z: number, tints: Record<string, number>): Record<string, number> {
    const walls = this.look?.walls?.[b.kind as BuildingKind];
    return walls ? { ...tints, wall: walls[Math.abs(Math.round(x * 7 + z * 13)) % walls.length] } : tints;
  }

  /**
   * A place in the building plan. On a road in keptDraws.json the random numbers go on from where they
   * stood at this place before the road's fixes, so a park, an opened slope or a house set back changes
   * nothing but itself. Returns how many of its town's buildings stood by then, if the file has it.
   */
  mark(key: string, built = 0): number | undefined {
    this.marks[key] = [this.drawn, built];
    const was = this.kept?.[key];
    if (!was) return undefined;
    this.jump(was[0]);
    return was[1];
  }

  /** True where the road is set to have no building on `side` (SceneryDef.fixes.noBuildings). */
  keptEmpty(s: number, side: number): boolean {
    return !!this.route.def.scenery.fixes?.noBuildings?.some((q) => q.side === side && s >= q.from && s <= q.to);
  }

  /** How far from the road a real town's houses stand at least on `side` (SceneryDef.fixes.setBack), 0 where nothing is set. */
  setBack(s: number, side: number): number {
    return this.route.def.scenery.fixes?.setBack?.find((q) => q.side === side && s >= q.from && s <= q.to)?.front ?? 0;
  }

  /**
   * A stand-in for a building that is left out: it draws the same random numbers as this site and
   * puts nothing down, so every building after it is the one that stood there before. `room`: the
   * answer to "does it fit here" where the hillside now falls away (fixes.openSides): a roadside
   * house fitted on the village's level ground, one far down the slope did not. Else the ground tells.
   */
  ghost(room?: 'fits' | 'no room'): Site {
    const nothing = () => {};
    const flat = room ? { free: () => room === 'fits', survey: () => ({ lo: 0, hi: 0 }) } : {};
    return Object.assign(Object.create(this) as Site, {
      ...flat,
      props: new Props(), openings: [], solids: [], takenStamp: new Uint32Array(this.takenStamp.length), occupy: nothing, solid: nothing,
    });
  }

  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.rng() * list.length)];
  }

  tints(): Record<string, number> {
    return { wall: this.pick(this.pal.walls), roof: this.pick(this.pal.roofs), accent: this.pick(this.pal.accents) };
  }

  roadY(s: number): number {
    return this.route.elevationAt(s) + 0.02;
  }

  at(s: number, lat: number): RouteSample {
    return this.route.place(s, lat, { x: 0, y: 0, z: 0, tx: 1, tz: 0, grade: 0 });
  }

  ground(x: number, z: number): number {
    return this.field.heightAt(x, z);
  }

  /** Yaw that turns a model's +x toward the road from `side`. */
  facing(s: number, side: number): number {
    const p = this.route.sample(s, this.tmp);
    return Math.atan2(side * p.tx, side * p.tz);
  }

  /** Corners, edge midpoints and centre of a d × w box centred on (x, z). */
  private points(x: number, z: number, yaw: number, d: number, w: number): [number, number][] {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const out: [number, number][] = [];
    for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) out.push([x + c * a * d + s * b * w, z - s * a * d + c * b * w]);
    return out;
  }

  /** Lowest and highest ground under a footprint, or null where it would sit in water or near a road. */
  survey(x: number, z: number, yaw: number, d: number, w: number, minRoad: number): { lo: number; hi: number } | null {
    let lo = Infinity;
    let hi = -Infinity;
    for (const [px, pz] of this.points(x, z, yaw, d, w)) {
      if (this.field.onLake(px, pz) || this.field.blocksProp(px, pz)) return null;
      if (this.field.roadDistance(px, pz) < minRoad) return null;
      const h = this.field.heightAt(px, pz);
      if (this.water !== null && h < this.water + 1.2) return null;
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    return { lo, hi };
  }

  /** True when a d × w box centred on (x, z) overlaps nothing built so far (separating axis test). */
  free(x: number, z: number, yaw: number, d: number, w: number): boolean {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const hd = d / 2;
    const hw = w / 2;
    const t = this.taken;
    const r = Math.hypot(hd, hw);
    const stamp = this.takenStamp;
    const q = ++this.takenQuery;
    const i0 = Math.floor((x - r) / TAKEN_CELL);
    const i1 = Math.floor((x + r) / TAKEN_CELL);
    const k0 = Math.floor((z - r) / TAKEN_CELL);
    const k1 = Math.floor((z + r) / TAKEN_CELL);
    for (let i = i0; i <= i1; i++) {
      for (let k = k0; k <= k1; k++) {
        const list = this.takenCells.get(cellKey(i, k));
        if (!list) continue;
        for (let n = 0; n < list.length; n++) {
          const b = list[n];
          if (stamp[b] === q) continue;
          stamp[b] = q;
          const j = b * 6;
          if (!apartBoxes(t[j] - x, t[j + 1] - z, c, s, hd, hw, t[j + 2], t[j + 3], t[j + 4], t[j + 5])) return false;
        }
      }
    }
    return true;
  }

  /** Files a box just pushed onto `taken` under every cell its circle touches. */
  private fileTaken(): void {
    const t = this.taken;
    const b = t.length / 6 - 1;
    const j = b * 6;
    const r = Math.hypot(t[j + 4], t[j + 5]);
    if (b >= this.takenStamp.length) {
      const grown = new Uint32Array(this.takenStamp.length * 2);
      grown.set(this.takenStamp);
      this.takenStamp = grown;
    }
    for (let i = Math.floor((t[j] - r) / TAKEN_CELL); i <= Math.floor((t[j] + r) / TAKEN_CELL); i++) {
      for (let k = Math.floor((t[j + 1] - r) / TAKEN_CELL); k <= Math.floor((t[j + 1] + r) / TAKEN_CELL); k++) {
        const key = cellKey(i, k);
        const list = this.takenCells.get(key);
        if (list) list.push(b);
        else this.takenCells.set(key, [b]);
      }
    }
  }

  /** A solid the ride camera must stay outside. y is the base, h the height. */
  solid(x: number, z: number, yaw: number, d: number, w: number, y: number, h: number): void {
    this.solids.push(x, z, Math.cos(yaw), Math.sin(yaw), d / 2, w / 2, y, h);
  }

  boxes(): Float32Array {
    return Float32Array.from(this.solids);
  }

  /** Mark a footprint as built on, and keep trees off it. */
  occupy(x: number, z: number, yaw: number, d: number, w: number, treePad = 2.5): void {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    this.taken.push(x, z, c, s, d / 2, w / 2);
    this.fileTaken();
    const long = Math.max(d, w);
    const short = Math.min(d, w);
    const n = Math.max(1, Math.ceil(long / short));
    const r = Math.hypot(short, long / n) / 2 + treePad;
    const [ax, az] = d >= w ? [c, -s] : [s, c];
    for (let i = 0; i < n; i++) {
      const k = ((i + 0.5) / n - 0.5) * long;
      this.props.clearing(x + ax * k, z + az * k, r);
    }
  }

  /**
   * Keep buildings off a stretch of roadside without clearing its trees: the ground over a
   * tunnel, beside a bridge. In 40 m boxes, so it follows the bends.
   */
  reserveStrip(s0: number, s1: number, lat0: number, lat1: number, side: number): void {
    for (let a = s0; a < s1; a += 40) {
      const b = Math.min(s1, a + 40);
      const sm = (a + b) / 2;
      const c = this.at(sm, (side * (lat0 + lat1)) / 2);
      const yaw = this.facing(sm, side);
      this.taken.push(c.x, c.z, Math.cos(yaw), Math.sin(yaw), (lat1 - lat0) / 2, (b - a) / 2);
      this.fileTaken();
    }
  }

  /** Occupy a box given in road coordinates. */
  occupyStrip(s0: number, s1: number, lat0: number, lat1: number, side: number, treePad = 2.5): void {
    const sm = (s0 + s1) / 2;
    const c = this.at(sm, side * (lat0 + lat1) / 2);
    this.occupy(c.x, c.z, this.facing(sm, side), lat1 - lat0, s1 - s0, treePad);
  }

  /** A drive or lane leaves the road on `side` between s0 and s1: no guardrail across it. */
  openAt(side: number, s0: number, s1: number): void {
    this.openings.push({ side, s0, s1 });
  }

  freeStrip(s0: number, s1: number, lat0: number, lat1: number, side: number): boolean {
    const sm = (s0 + s1) / 2;
    const c = this.at(sm, side * (lat0 + lat1) / 2);
    return this.free(c.x, c.z, this.facing(sm, side), lat1 - lat0, s1 - s0);
  }

  /**
   * Put a building facing the road from `side` with its front `front` metres from the centreline.
   * floor fixes the ground floor height; otherwise it sits just below the highest ground.
   */
  put(
    b: Building,
    s: number,
    side: number,
    front: number,
    o: { floor?: number; minRoad?: number; bury?: number; tints?: Record<string, number> } = {},
  ): Spot | null {
    const yaw = this.facing(s, side);
    const depth = b.front + b.back;
    const mid = this.at(s, side * (front + depth / 2));
    if (!this.free(mid.x, mid.z, yaw, depth, b.w)) return null;
    const g = this.survey(mid.x, mid.z, yaw, depth, b.w, o.minRoad ?? FRONT - 0.8);
    if (!g) return null;
    const y = o.floor ?? g.hi - 0.2;
    if (g.hi - y > (o.bury ?? 1.8) || y - g.lo > 2.4) return null;
    const origin = this.at(s, side * (front + b.front));
    this.props.place(b.model, placement(origin.x, y, origin.z, yaw), this.ownTints(b, origin.x, origin.z, o.tints ?? this.tints()));
    this.buildings++;
    this.occupy(mid.x, mid.z, yaw, depth, b.w);
    this.solid(mid.x, mid.z, yaw, depth, b.w, y, b.h + 0.8);
    return { x: origin.x, y, z: origin.z, yaw };
  }

  /** Put a building with its origin at a world point. */
  putAt(b: Building, x: number, z: number, yaw: number, o: { minRoad: number; tints?: Record<string, number> }): Spot | null {
    const c = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const shift = (b.front - b.back) / 2;
    const mx = x + c * shift;
    const mz = z - sn * shift;
    const depth = b.front + b.back;
    if (!this.free(mx, mz, yaw, depth, b.w)) return null;
    const g = this.survey(mx, mz, yaw, depth, b.w, o.minRoad);
    if (!g || g.hi - g.lo > 2.2) return null;
    const y = g.hi - 0.2;
    this.props.place(b.model, placement(x, y, z, yaw), this.ownTints(b, x, z, o.tints ?? this.tints()));
    this.buildings++;
    this.occupy(mx, mz, yaw, depth, b.w);
    this.solid(mx, mz, yaw, depth, b.w, y, b.h + 0.8);
    return { x, y, z, yaw };
  }

  add(geom: THREE.BufferGeometry, color: number, mat: MatKind = 'ground', jitter = 0.03, crease = 0.9): void {
    this.props.addWorld(paint(geom, color, { crease, jitter, seed: this.seed++ }), mat);
  }

  car(x: number, y: number, z: number, yaw: number, pitch = 0): void {
    const kind = weighted(this.rng(), CAR_MIX);
    this.props.place(parkedCar(kind), placement(x, y, z, yaw, 1, pitch), { paint: pickPaint(this.rng()) });
  }

  /** Fence bays of `bay` metres (model along +z) between successive points. */
  run(model: Prepared, bay: number, pts: THREE.Vector3[], centred = false): void {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i];
      const z = pts[i + 1].clone().sub(a);
      const len = z.length();
      if (len < 0.3) continue;
      z.divideScalar(len);
      const x = new THREE.Vector3().crossVectors(UP, z).normalize();
      const y = new THREE.Vector3().crossVectors(z, x);
      const m = new THREE.Matrix4().makeBasis(x, y, z.multiplyScalar(len / bay));
      m.setPosition(centred ? a.clone().lerp(pts[i + 1], 0.5) : a);
      this.props.place(model, m);
    }
  }

  /** Points on the ground at a fixed offset along the road. */
  line(s0: number, s1: number, lat: number, step: number, y?: (s: number) => number): THREE.Vector3[] {
    const n = Math.max(1, Math.round(Math.abs(s1 - s0) / step));
    const out: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const s = s0 + ((s1 - s0) * i) / n;
      const p = this.at(s, lat);
      out.push(new THREE.Vector3(p.x, y ? y(s) : this.ground(p.x, p.z), p.z));
    }
    return out;
  }

  /** Points on the ground across the road at one place. */
  across(s: number, lat0: number, lat1: number, step: number): THREE.Vector3[] {
    const n = Math.max(1, Math.round(Math.abs(lat1 - lat0) / step));
    const out: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const p = this.at(s, lat0 + ((lat1 - lat0) * i) / n);
      out.push(new THREE.Vector3(p.x, this.ground(p.x, p.z), p.z));
    }
    return out;
  }
}

/** A grid over (u, v) in 0..1, flipped to face up. */
export function patch(nu: number, nv: number, f: (u: number, v: number) => THREE.Vector3): THREE.BufferGeometry {
  return faceUp(surface(nu, nv, f));
}

/** A vertical face between two curves, drawn from both sides. */
export function curtain(n: number, f: (u: number) => [number, number, number, number]): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i < n; i++) {
    const [ax, az, a0, a1] = f(i / n);
    const [bx, bz, b0, b1] = f((i + 1) / n);
    pos.push(ax, a0, az, bx, b0, bz, ax, a1, az, bx, b0, bz, bx, b1, bz, ax, a1, az);
    pos.push(ax, a0, az, ax, a1, az, bx, b0, bz, bx, b0, bz, ax, a1, az, bx, b1, bz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** A local frame on the road at s, for side streets and drives: P(d, w) = origin + u·d + t·w. */
export class Frame {
  readonly ox: number;
  readonly oz: number;
  readonly tx: number;
  readonly tz: number;
  readonly ux: number;
  readonly uz: number;
  readonly y: number;

  constructor(site: Site, s: number, side: number) {
    const p = site.at(s, 0);
    this.ox = p.x;
    this.oz = p.z;
    this.tx = p.tx;
    this.tz = p.tz;
    this.ux = -p.tz * side;
    this.uz = p.tx * side;
    this.y = site.roadY(s);
  }

  x(d: number, w: number): number {
    return this.ox + this.ux * d + this.tx * w;
  }

  z(d: number, w: number): number {
    return this.oz + this.uz * d + this.tz * w;
  }

  /** Yaw that points a model's +x along (a, b) in frame terms (a along u, b along t). */
  yaw(a: number, b: number): number {
    const dx = this.ux * a + this.tx * b;
    const dz = this.uz * a + this.tz * b;
    return Math.atan2(-dz, dx);
  }
}
