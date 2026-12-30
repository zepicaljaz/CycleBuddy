import * as THREE from 'three';
import type { CropKind, Countryside } from '../routes/countryside';
import { ROUTE_DS } from '../routes/route';
import { mulberry32 } from '../util/math';
import { LodInstances, standOnSlope } from './lodInstances';
import type { MatKind } from './materials';
import type { Junction, TownSpan } from './scenery';
import { EDGE, Frame, type Site } from './site';
import { crossSplit } from './terrainField';

/**
 * Crop fields on the flat land beside the road (Blender clumps from scripts/blender/crops.py).
 *
 * A field is a polygon filled on a 2.5 m grid of cells, rows along the field's own axis:
 * - its band nearest the road (50 m deep) is filled with crop clumps edge to edge (instanced, full
 *   model near the rider, simple one further off, hidden far away), over a carpet nearly as high;
 * - behind the band the crop is a jagged carpet at the crop's height, a peak in every cell;
 * - the carpet comes down to the ground at the edge, shaded at the stalks' feet, with a row of
 *   clumps along the edge all round;
 * - ploughed land is ridges and furrows, a meadow is green with a few round hay bales.
 * Rules (from the crops preview, Domen 2026-12-15): scripts/blender/CLAUDE.md → "Crops and fields";
 * placing: docs/WORLD_OBJECTS.md → "Fields".
 */

interface CropLook {
  model: string;
  /** Carpet height and colour, how high its peaks rise, and the peaks' colour. */
  top: number;
  colour: number;
  peak: number;
  peakColour?: number;
  /** Turn clumps by quarter turns (never sunflowers: every head faces the same way). */
  spin: boolean;
}

const CROPS: Record<'wheat' | 'maize' | 'rapeseed' | 'sunflower', CropLook> = {
  wheat: { model: 'crop_wheat', top: 0.85, colour: 0xd8ae55, peak: 0.2, spin: true },
  maize: { model: 'crop_maize', top: 1.8, colour: 0x5a8530, peak: 0.4, spin: true },
  rapeseed: { model: 'crop_rapeseed', top: 1.05, colour: 0xe2c82e, peak: 0.14, spin: true },
  sunflower: { model: 'crop_sunflower', top: 1.4, colour: 0x557f2e, peak: 0.3, peakColour: 0xe2b21c, spin: false },
};

const SOIL = 0x7a5a3c;
const SOIL_DARK = 0x5e432c;
const MEADOW = 0x86a44f;
/** Grid cell, metres. */
const CELL = 2.5;
/**
 * Depth of the filled band along the road side: crop clumps all through it (Domen, 2026-12-16:
 * at least 50 m of full crop as the rider passes). Its first 6 m are denser still.
 */
const BAND = 50;
const DENSE = 6;
/** Clump spacing: a clump is about 1.5 m across, so at 1.15 m they overlap and no ground shows. */
function bandPitch(back: number): number {
  return back < DENSE ? CELL / 3 : 1.15;
}
/**
 * Near (full model) and far (simple model) draw distances per tier, from a 25 m block's centre:
 * the front rows, the band, the rim round the carpet behind it. The band's full model reaches
 * 45 m, the simple one 200 m; past that the carpet under it is the field.
 */
const TIER_RANGE: [number, number][] = [[120, 400], [45, 200], [45, 200], [0, 300]];
/** The carpet under the band's clumps: this share of the crop's height. */
const UNDER_TOP = 0.8;
/**
 * The carpet, the whole field alike (Domen, 2026-12-16: no colour base), a little darker than the
 * lit clumps on it: the crop's mass in its own shade. The ground under it is the shade at the
 * stalks' feet, not brown soil, so no frame of soil shows round the crop.
 */
const CARPET_SHADE = 0.9;
/** The clumps along a field's edge: this far apart, this far in from it. */
const EDGE_ROW = 0.9;
const EDGE_INSET = 0.35;
const FEET_SHADE = 0.6;
/** Why a cell is not in the field. */
const OUTLINE = 1;
const ROAD = 2;
const FAR = 3;
const OTHER = 4;
const SIDE = 5;
/** A field keeps this far from the road's centre line. */
const ROAD_CLEAR = EDGE + 2.5;
/** And this far from a side road's asphalt. */
const SIDE_CLEAR = 1.5;

interface ClumpGrid {
  nu: number;
  u0: number;
  v0: number;
  ax: number;
  az: number;
  toX: (u: number, v: number) => number;
  toZ: (u: number, v: number) => number;
  minRoad: number;
  dist: Float32Array;
  inCell: (i: number, j: number, u: number, v: number) => boolean;
  vh: (i: number, j: number) => number;
}

/** Keeps the biggest 4-connected piece of the mask; the rest is marked OTHER. */
function keepLargest(inside: Uint8Array, why: Uint8Array, nu: number, nv: number): void {
  const label = new Int32Array(inside.length);
  const stack: number[] = [];
  let best = 0;
  let bestSize = 0;
  let next = 0;
  for (let k0 = 0; k0 < inside.length; k0++) {
    if (!inside[k0] || label[k0]) continue;
    next++;
    let size = 0;
    label[k0] = next;
    stack.push(k0);
    while (stack.length) {
      const k = stack.pop()!;
      size++;
      const i = k % nu;
      const j = (k - i) / nu;
      if (i > 0 && inside[k - 1] && !label[k - 1]) (label[k - 1] = next), stack.push(k - 1);
      if (i < nu - 1 && inside[k + 1] && !label[k + 1]) (label[k + 1] = next), stack.push(k + 1);
      if (j > 0 && inside[k - nu] && !label[k - nu]) (label[k - nu] = next), stack.push(k - nu);
      if (j < nv - 1 && inside[k + nu] && !label[k + nu]) (label[k + nu] = next), stack.push(k + nu);
    }
    if (size > bestSize) {
      bestSize = size;
      best = next;
    }
  }
  for (let k = 0; k < inside.length; k++) {
    if (inside[k] && label[k] !== best) {
      inside[k] = 0;
      why[k] = OTHER;
    }
  }
}
/**
 * No crop on a slope (Domen, 2026-12-18: a wheat field climbed a bank on Pebble Shore, its edge a cliff).
 * A cell whose drawn ground (the mesh) falls more than `max` (rise over run, over 12 m) is not part of a
 * field; a parcel that loses more than `maxLoss` of its cells that way is not laid at all. Mutable so the
 * test can measure what the old rule allowed.
 */
/** Half the distance the slope is measured over, m. */
const SLOPE_SPAN = 6;
/** Within this distance of the road (m) one steep cell refuses the whole field. */
const SLOPE_NEAR = 70;
export const FIELD_SLOPE = { max: 0.2, maxLoss: 0.12 };

/** All of a world's fields together, m² (about 60 ha: 2.5 m cells, a few hundred thousand triangles). */
export const FIELD_AREA_BUDGET = 600000;

const _m = new THREE.Matrix4();

/** Strips along the road a refused parcel is looked at in, m, and how many. */
const STRIP = 2;
const STRIPS = 75;
/** The first strip free of steep cells that is deep enough for a field and starts where the rider still sees it. */
function levelBand(bad: Uint16Array, far: number): [number, number] | null {
  const end = Math.min(STRIPS, Math.floor(far / STRIP));
  for (let a = Math.ceil(ROAD_CLEAR / STRIP); a * STRIP < 40; ) {
    let b = a;
    while (b < end && !bad[b]) b++;
    if ((b - a) * STRIP >= 24) return [Math.max(ROAD_CLEAR, a * STRIP + 0.5), b === end ? far : b * STRIP - 0.5];
    a = b + 1;
  }
  return null;
}

export class Fields {
  /** Crop clumps and hay bales of every field. */
  readonly clumps = new LodInstances('crops', { near: 95, far: 560, mat: 'foliage' });
  readonly bales = new LodInstances('bales', { near: 260, far: 900, mat: 'matte', shadows: true, nearShadowsOnly: true });
  private readonly rng: () => number;
  /** How many fields were laid. */
  count = 0;
  /** The steepest ground under any cell that was a candidate (rise over run), whether or not it was laid: what `FIELD_SLOPE` held back. */
  steepest = 0;
  /** The steepest ground under a cell that stays in a laid field, and the cells dropped for slope / looked at (tests). */
  steepestLaid = 0;
  /** Candidate cells by slope, 2 % a bucket (the last: 40 % and over). */
  readonly slopeHist = new Float64Array(21);
  droppedCells = 0;
  candidateCells = 0;
  /** Field area laid so far, m² (`FIELD_AREA_BUDGET`). */
  area = 0;
  /** Each field's outline (x, z pairs), for tests and for what is placed after. */
  readonly outlines: number[][] = [];
  /**
   * Jogs in the fields' edges near a road (`edgeJogs`): where each is (x, z). A field's edge along
   * the road runs straight or follows the road, so this stays empty (countryside.test.ts).
   */
  readonly jogs: number[] = [];
  /** Front points left more than 0.4 m behind the clear line beside one on it (x, z): where something stands. */
  readonly ragged: number[] = [];

  constructor(readonly site: Site) {
    this.rng = mulberry32(site.route.def.seed + 7717);
  }

  /** Can a field cover (x, z)? Not on water, a road, a side road, a lake or a built plot. */
  private ground(x: number, z: number, road = this.site.field.roadDistance(x, z)): boolean {
    const f = this.site.field;
    if (road < this.front) return false;
    if (f.onLake(x, z) || f.blocksProp(x, z)) return false;
    if (this.site.water !== null && this.h(x, z) < this.site.water + 1.2) return false;
    return true;
  }

  /** Height the field's surfaces sit at: never under the drawn grass. */
  private h(x: number, z: number): number {
    return this.meshY(x, z, 8);
  }

  /** Ground-mesh corner heights by lattice point, kept for one `fill` (neighbouring cells share them). */
  private corners = new Map<number, number>();
  private steps = new Map<number, number>();

  /** `TerrainField.groundMesh(x, z).y` (the drawn grass), its corners looked up once per field. */
  private meshY(x: number, z: number, step: number): number {
    const f = this.site.field;
    const i = Math.floor(x / step);
    const j = Math.floor(z / step);
    const key = ((i + 1e5) * 2e5 + (j + 1e5)) * 32 + step;
    let fine = this.steps.get(key);
    if (fine === undefined) this.steps.set(key, (fine = f.meshStep(i * step, j * step, step)));
    if (fine < step - 1e-3) return this.meshY(x, z, fine);
    const u = x / step - i;
    const v = z / step - j;
    const h = (a: number, b: number) => {
      const k = ((a + 1e5) * 2e5 + (b + 1e5)) * 32 + step;
      let y = this.corners.get(k);
      if (y === undefined) this.corners.set(k, (y = f.heightAt(a * step, b * step)));
      return y;
    };
    const h00 = h(i, j);
    const h10 = h(i + 1, j);
    const h01 = h(i, j + 1);
    const h11 = h(i + 1, j + 1);
    if (crossSplit(i, j, h00, h10, h01, h11)) return u + v <= 1 ? h00 * (1 - u - v) + h10 * u + h01 * v : h11 * (u + v - 1) + h10 * (1 - v) + h01 * (1 - u);
    return u <= v ? h00 * (1 - v) + h01 * (v - u) + h11 * u : h00 * (1 - u) + h10 * (u - v) + h11 * v;
  }

  /**
   * A rectangle in the road's frame at s: from `lat0` to `lat1` metres out on `side`, `along`
   * metres long. Only on even ground, clear of everything built. True when laid.
   */
  rect(s: number, side: 1 | -1, lat0: number, lat1: number, along: number, crop: CropKind): boolean {
    const site = this.site;
    const f = new Frame(site, s, side);
    // Even ground: a plane through the corners leaves no bump over a metre, the fall is gentle.
    let lo = Infinity;
    let hi = -Infinity;
    for (let a = 0; a <= 4; a++) {
      for (let b = 0; b <= 4; b++) {
        const d = lat0 + ((lat1 - lat0) * b) / 4;
        const w = (a / 4 - 0.5) * along;
        const x = f.x(d, w);
        const z = f.z(d, w);
        if (!this.ground(x, z)) return false;
        const y = site.ground(x, z);
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
        // The field's near edge must stay close to the road's height (no field on a bank).
        if (b === 0 && Math.abs(y - f.y) > 2.5) return false;
      }
    }
    const span = Math.max(along, lat1 - lat0);
    if (hi - lo > 1.5 + span * 0.05) return false;
    if (!site.freeStrip(s - along / 2, s + along / 2, lat0, lat1, side)) return false;
    const poly: [number, number][] = [
      [f.x(lat0, -along / 2), f.z(lat0, -along / 2)],
      [f.x(lat0, along / 2), f.z(lat0, along / 2)],
      [f.x(lat1, along / 2), f.z(lat1, along / 2)],
      [f.x(lat1, -along / 2), f.z(lat1, -along / 2)],
    ];
    const laid = this.fill(poly, f.tx, f.tz, crop);
    if (laid) site.occupyStrip(s - along / 2, s + along / 2, lat0, lat1, side, 1.5);
    return laid;
  }

  /**
   * Fills a polygon (world x, z) with a field whose rows run along (ax, az). Cells off the ground
   * a field can cover are left out, and those over `maxRoad` from the road (nobody sees them).
   * Only the biggest connected piece stays: a river, road or yard splitting the parcel leaves one
   * field on one side (Domen, 2026-12-16: never a field on both banks of a river). Its edges along
   * the outline, the road and the `maxRoad` line are straight: the grid's stair-step corners are
   * moved onto those lines (`snapEdges`), so a field beside a bend follows the bend.
   * Returns false when too little is left to be a field.
   */
  fill(poly: [number, number][], ax: number, az: number, crop: CropKind, minCells = 24, maxRoad = Infinity): boolean {
    this.front = ROAD_CLEAR;
    this.band = null;
    if (this.lay(poly, ax, az, crop, minCells, maxRoad)) return true;
    // Only on roads that ask for it: the level strip of a parcel whose verge (or far end) is a bank.
    const band = this.band as [number, number] | null;
    if (!band || !this.site.route.def.scenery.fieldBands) return false;
    this.front = band[0];
    const laid = this.lay(poly, ax, az, crop, minCells, Math.min(maxRoad, band[1]));
    this.front = ROAD_CLEAR;
    return laid;
  }

  /** How far from the road a field starts, m: `ROAD_CLEAR`, or past a steep verge (`fill`). */
  private front = ROAD_CLEAR;
  /** The widest strip along the road without a steep cell in the parcel `lay` last refused for slope: from, to (m from the road). */
  private band: [number, number] | null = null;

  private lay(poly: [number, number][], ax: number, az: number, crop: CropKind, minCells: number, maxRoad: number): boolean {
    const site = this.site;
    this.corners.clear();
    this.steps.clear();
    const al = Math.hypot(ax, az) || 1;
    ax /= al;
    az /= al;
    // Field frame: u along the rows, v across them.
    const bx = -az;
    const bz = ax;
    let u0 = Infinity;
    let u1 = -Infinity;
    let v0 = Infinity;
    let v1 = -Infinity;
    const uv = poly.map(([x, z]) => {
      const u = x * ax + z * az;
      const v = x * bx + z * bz;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
      return [u, v] as [number, number];
    });
    const plough = crop === 'plough';
    // Ploughed land is striped across its rows: 0.9 m furrows, 5 m cells along them.
    const cu = plough ? 5 : CELL;
    const cv = plough ? 0.9 : CELL;
    const nu = Math.max(1, Math.ceil((u1 - u0) / cu));
    const nv = Math.max(1, Math.ceil((v1 - v0) / cv));
    if (nu * nv > 160000) return false;
    const toX = (u: number, v: number) => u * ax + v * bx;
    const toZ = (u: number, v: number) => u * az + v * bz;
    const inside = new Uint8Array(nu * nv);
    /** Why a cell is out: OUTLINE, ROAD (too close to it), FAR (past `maxRoad`) or OTHER. */
    const why = new Uint8Array(nu * nv);
    /** Each cell centre's distance from the road. */
    const dist = new Float32Array(nu * nv);
    let cells = 0;
    // Big mapped parcels reach far from the road: look at the road distance per 20 m block first.
    const bi = Math.max(1, Math.round(20 / cu));
    const bj = Math.max(1, Math.round(20 / cv));
    const reach = Math.hypot(bi * cu, bj * cv) / 2;
    const nbi = Math.ceil(nu / bi);
    const near = new Uint8Array(nbi * Math.ceil(nv / bj));
    for (let j = 0; j < nv; j += bj) {
      for (let i = 0; i < nu; i += bi) {
        const u = u0 + (i + bi / 2) * cu;
        const v = v0 + (j + bj / 2) * cv;
        near[(j / bj) * nbi + i / bi] = site.field.roadDistance(toX(u, v), toZ(u, v)) <= maxRoad + reach ? 1 : 0;
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const k = j * nu + i;
        if (!near[Math.floor(j / bj) * nbi + Math.floor(i / bi)]) {
          why[k] = FAR;
          continue;
        }
        const u = u0 + (i + 0.5) * cu;
        const v = v0 + (j + 0.5) * cv;
        if (!inPoly(uv, u, v)) {
          why[k] = OUTLINE;
          continue;
        }
        const x = toX(u, v);
        const z = toZ(u, v);
        const d = site.field.roadDistance(x, z);
        dist[k] = d;
        if (d > maxRoad) why[k] = FAR;
        else if (d < this.front) why[k] = ROAD;
        else if (site.field.onSideRoad(x, z, SIDE_CLEAR)) why[k] = SIDE;
        else if (!this.ground(x, z, d)) why[k] = OTHER;
        else {
          inside[k] = 1;
          cells++;
        }
      }
    }
    if (cells * cu * cv < minCells * CELL * CELL) return false;
    // Nothing built in it: drop the cells under a house, yard or car park. Checked per 10 m block,
    // then cell by cell in a block that has something (a whole block dropped left a 10 m notch
    // in the field's edge wherever a post or a verge reservation touched it).
    const block = Math.max(1, Math.round(10 / Math.max(cu, cv)));
    const yaw = Math.atan2(-az, ax);
    for (let j = 0; j < nv; j += block) {
      for (let i = 0; i < nu; i += block) {
        const u = u0 + (i + block / 2) * cu;
        const v = v0 + (j + block / 2) * cv;
        if (site.free(toX(u, v), toZ(u, v), yaw, block * cu, block * cv)) continue;
        for (let jj = j; jj < Math.min(nv, j + block); jj++) {
          for (let ii = i; ii < Math.min(nu, i + block); ii++) {
            const k = jj * nu + ii;
            if (!inside[k]) continue;
            const cu1 = u0 + (ii + 0.5) * cu;
            const cv1 = v0 + (jj + 0.5) * cv;
            if (site.free(toX(cu1, cv1), toZ(cu1, cv1), yaw, cu, cv)) continue;
            inside[k] = 0;
            why[k] = OTHER;
          }
        }
      }
    }
    // Slope: the drawn ground's fall over 2 x SLOPE_SPAN, both ways, at each cell's centre (a shorter span measures the facets of the mesh).
    {
      let before = 0;
      let steep = 0;
      let close = false;
      const bad = new Uint16Array(STRIPS);
      for (let j = 0; j < nv; j++) {
        for (let i = 0; i < nu; i++) {
          const k = j * nu + i;
          if (!inside[k]) continue;
          before++;
          const x = toX(u0 + (i + 0.5) * cu, v0 + (j + 0.5) * cv);
          const z = toZ(u0 + (i + 0.5) * cu, v0 + (j + 0.5) * cv);
          const slope = Math.hypot(this.h(x + SLOPE_SPAN, z) - this.h(x - SLOPE_SPAN, z), this.h(x, z + SLOPE_SPAN) - this.h(x, z - SLOPE_SPAN)) / (2 * SLOPE_SPAN);
          this.slopeHist[Math.min(20, Math.floor(slope * 50))]++;
          this.steepest = Math.max(this.steepest, slope);
          // Where the rider sees it close (the band and the 15 m behind it) a field is whole or not laid: cells dropped there left steps in its edge.
          if (slope > FIELD_SLOPE.max) bad[Math.min(STRIPS - 1, Math.floor(dist[k] / STRIP))]++;
          if (slope > FIELD_SLOPE.max && dist[k] < SLOPE_NEAR) close = true;
          if (slope > FIELD_SLOPE.max) {
            inside[k] = 0;
            why[k] = OTHER;
            steep++;
          } else this.steepestLaid = Math.max(this.steepestLaid, slope);
        }
      }
      if (close || steep > before * FIELD_SLOPE.maxLoss) {
        this.band = levelBand(bad, Math.min(maxRoad, STRIPS * STRIP));
        return false;
      }
      this.droppedCells += steep;
      this.candidateCells += before;
    }
    keepLargest(inside, why, nu, nv);
    cells = 0;
    let minRoad = Infinity;
    for (let k = 0; k < inside.length; k++) {
      if (!inside[k]) continue;
      cells++;
      minRoad = Math.min(minRoad, dist[k]);
    }
    if (cells * cu * cv < minCells * CELL * CELL) return false;
    // A world's fields share one budget of cells (triangles and build time grow with it).
    if (this.area + cells * cu * cv > FIELD_AREA_BUDGET) return false;
    this.area += cells * cu * cv;
    // No trees in it; nothing else built on it afterwards.
    for (let j = 0; j < nv; j += block) {
      for (let i = 0; i < nu; i += block) {
        let any = false;
        for (let jj = j; jj < Math.min(nv, j + block) && !any; jj++) for (let ii = i; ii < Math.min(nu, i + block) && !any; ii++) any = inside[jj * nu + ii] === 1;
        if (!any) continue;
        const u = u0 + (i + block / 2) * cu;
        const v = v0 + (j + block / 2) * cv;
        const x = toX(u, v);
        const z = toZ(u, v);
        site.props.clearing(x, z, Math.hypot(block * cu, block * cv) / 2 + 3);
        site.occupy(x, z, Math.atan2(-az, ax), block * cu, block * cv, 0);
      }
    }
    const at = (i: number, j: number) => (i >= 0 && j >= 0 && i < nu && j < nv ? inside[j * nu + i] : 0);
    const whyAt = (i: number, j: number) => (i >= 0 && j >= 0 && i < nu && j < nv ? why[j * nu + i] : OUTLINE);
    const edgeVertex = (i: number, j: number) => !(at(i - 1, j - 1) && at(i, j - 1) && at(i - 1, j) && at(i, j));
    // Grid corners, the edge ones moved onto the line they stand for.
    const pu = new Float32Array((nu + 1) * (nv + 1)).fill(NaN);
    const pv = new Float32Array((nu + 1) * (nv + 1));
    const roadD = (u: number, v: number) => site.field.roadDistance(toX(u, v), toZ(u, v));
    const lim = 0.8 * Math.max(cu, cv);
    const vertex = (i: number, j: number): number => {
      const k = j * (nu + 1) + i;
      if (pu[k] === pu[k]) return k;
      let u = u0 + i * cu;
      let v = v0 + j * cv;
      if (edgeVertex(i, j)) {
        let outline = false;
        let road = false;
        let far = false;
        let side = false;
        for (let c = 0; c < 4; c++) {
          const ci = i - 1 + (c & 1);
          const cj = j - 1 + (c >> 1);
          if (at(ci, cj)) continue;
          const w = whyAt(ci, cj);
          outline ||= w === OUTLINE;
          road ||= w === ROAD;
          far ||= w === FAR;
          side ||= w === SIDE;
        }
        let best = lim;
        let bu = u;
        let bv = v;
        if (outline) {
          for (let a = 0, b = uv.length - 1; a < uv.length; b = a++) {
            const [au, av] = uv[b];
            const eu = uv[a][0] - au;
            const ev = uv[a][1] - av;
            const t = Math.max(0, Math.min(1, ((u - au) * eu + (v - av) * ev) / (eu * eu + ev * ev || 1)));
            const qu = au + eu * t;
            const qv = av + ev * t;
            const d = Math.hypot(qu - u, qv - v);
            if (d < best) {
              best = d;
              bu = qu;
              bv = qv;
            }
          }
        }
        for (let c = 0; c < 2; c++) {
          const target = c === 0 ? this.front + 0.3 : maxRoad;
          if (!(c === 0 ? road : far) || !(target < Infinity)) continue;
          // One Newton step along the road distance's gradient onto its level line.
          const d = roadD(u, v);
          const gu = (roadD(u + 0.5, v) - d) * 2;
          const gv = (roadD(u, v + 0.5) - d) * 2;
          const g2 = gu * gu + gv * gv;
          if (g2 < 0.25) continue;
          const step = (target - d) / g2;
          const disp = Math.abs(step) * Math.sqrt(g2);
          if (disp < best) {
            best = disp;
            bu = u + gu * step;
            bv = v + gv * step;
          }
        }
        if (side) {
          // The same onto a side road's verge.
          const sd = (uu: number, vv: number) => {
            const r = site.field.sideRoadAt(toX(uu, vv), toZ(uu, vv));
            return r ? r.d - r.half : 99;
          };
          const d = sd(u, v);
          const gu = (sd(u + 0.5, v) - d) * 2;
          const gv = (sd(u, v + 0.5) - d) * 2;
          const g2 = gu * gu + gv * gv;
          if (d < 50 && g2 > 0.25) {
            const step = (SIDE_CLEAR + 0.3 - d) / g2;
            const disp = Math.abs(step) * Math.sqrt(g2);
            if (disp < best) {
              best = disp;
              bu = u + gu * step;
              bv = v + gv * step;
            }
          }
        }
        u = bu;
        v = bv;
      }
      pu[k] = u;
      pv[k] = v;
      return k;
    };
    const heights = new Float32Array((nu + 1) * (nv + 1)).fill(NaN);
    // Corner heights on the drawn grass, each raised by `rise` (set below, before anything is drawn).
    const rise = new Float32Array((nu + 1) * (nv + 1));
    const vh = (i: number, j: number) => {
      const k = vertex(i, j);
      if (heights[k] !== heights[k]) heights[k] = this.h(toX(pu[k], pv[k]), toZ(pu[k], pv[k]));
      return heights[k] + rise[k];
    };
    const P = (i: number, j: number, y: number): [number, number, number] => {
      const k = vertex(i, j);
      return [toX(pu[k], pv[k]), y, toZ(pu[k], pv[k])];
    };
    /** Is (u, v) inside cell (i, j) as drawn (its corners moved onto the edge lines)? */
    const quad: [number, number][] = [[0, 0], [0, 0], [0, 0], [0, 0]];
    const inCell = (i: number, j: number, u: number, v: number): boolean => {
      if (!edgeVertex(i, j) && !edgeVertex(i + 1, j) && !edgeVertex(i, j + 1) && !edgeVertex(i + 1, j + 1)) return true;
      const corners = [vertex(i, j), vertex(i + 1, j), vertex(i + 1, j + 1), vertex(i, j + 1)];
      for (let c = 0; c < 4; c++) {
        quad[c][0] = pu[corners[c]];
        quad[c][1] = pv[corners[c]];
      }
      return inPoly(quad, u, v);
    };
    // Every edge vertex placed (snapped), then the stairs left on the edges eased straight.
    const loops = traceLoops(inside, nu, nv);
    for (const loop of loops) for (const k of loop) vertex(k % (nu + 1), Math.floor(k / (nu + 1)));
    for (const loop of loops) smoothStairs(loop, pu, pv);
    // The front along the road as one line: an edge vertex a little behind the clear line, next
    // to one on it, is pulled onto it too (a cell kept out by a post or a bump of the verge left
    // the front a metre back there, a ragged strip of verge). Not where something stands.
    const front = this.front + 0.3;
    const pull = 1.2 * Math.max(cu, cv);
    for (let pass = 0; pass < 3; pass++) {
      for (const loop of loops) {
        const n = loop.length;
        for (let a = 0; a < n; a++) {
          const k = loop[a];
          const d = roadD(pu[k], pv[k]);
          if (!(d > front + 0.15 && d < front + pull)) continue;
          const kp = loop[(a + n - 1) % n];
          const kn = loop[(a + 1) % n];
          if (Math.min(roadD(pu[kp], pv[kp]), roadD(pu[kn], pv[kn])) > front + 0.3) continue;
          let u = pu[k];
          let v = pv[k];
          for (let it = 0; it < 3; it++) {
            const e = roadD(u, v);
            const gu = (roadD(u + 0.5, v) - e) * 2;
            const gv = (roadD(u, v + 0.5) - e) * 2;
            const g2 = gu * gu + gv * gv;
            if (g2 < 0.25) break;
            u += (gu * (front - e)) / g2;
            v += (gv * (front - e)) / g2;
          }
          if (Math.abs(roadD(u, v) - front) > 0.3 || Math.hypot(u - pu[k], v - pv[k]) > pull) continue;
          if (!site.free(toX(u, v), toZ(u, v), 0, 0.6, 0.6)) continue;
          if (site.field.onSideRoad(toX(u, v), toZ(u, v), SIDE_CLEAR)) continue;
          // Not where it would fold a corner of the field into a sliver.
          const kpp = loop[(a + n - 2) % n];
          const knn = loop[(a + 2) % n];
          const sharp = () => {
            const pt = (q: number): [number, number] => [pu[q], pv[q]];
            return Math.max(Math.abs(turn(pt(kpp), pt(kp), pt(k)) || 0), Math.abs(turn(pt(kp), pt(k), pt(kn)) || 0), Math.abs(turn(pt(k), pt(kn), pt(knn)) || 0));
          };
          const before = sharp();
          const ou = pu[k];
          const ov = pv[k];
          pu[k] = u;
          pv[k] = v;
          if (sharp() > Math.max(before, 0.6)) {
            pu[k] = ou;
            pv[k] = ov;
          }
        }
      }
    }
    for (const loop of loops) {
      const n = loop.length;
      for (let a = 0; a < n; a++) {
        const k = loop[a];
        const d = roadD(pu[k], pv[k]);
        if (!(d > front + 0.4 && d < front + pull)) continue;
        const kp = loop[(a + n - 1) % n];
        const kn = loop[(a + 1) % n];
        if (Math.min(roadD(pu[kp], pv[kp]), roadD(pu[kn], pv[kn])) < front + 0.15) this.ragged.push(toX(pu[k], pv[k]), toZ(pu[k], pv[k]));
      }
    }
    this.edgeJogs(loops, (k) => [toX(pu[k], pv[k]), toZ(pu[k], pv[k])], minRoad);
    // The grass mesh folds between the field's corners (its own triangles do not line up with the
    // field's cells), and on a slope a fold stood up to a metre through the field's flat cells
    // (grass in holes in a ploughed field). Each cell's corners are raised by what pokes through it
    // at its centre and edge midpoints: shared corners, so the surface stays whole.
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        if (!inside[j * nu + i]) continue;
        const ks = [vertex(i, j), vertex(i + 1, j), vertex(i + 1, j + 1), vertex(i, j + 1)];
        const hs = [vh(i, j), vh(i + 1, j), vh(i + 1, j + 1), vh(i, j + 1)];
        let poke = 0;
        const probe = (a: number, b: number) => {
          const u = (pu[ks[a]] + pu[ks[b]]) / 2;
          const v = (pv[ks[a]] + pv[ks[b]]) / 2;
          poke = Math.max(poke, this.h(toX(u, v), toZ(u, v)) - (hs[a] + hs[b]) / 2);
        };
        // The edges, and the diagonal the cell is split along (its centre).
        probe(0, 1);
        probe(1, 2);
        probe(2, 3);
        probe(3, 0);
        probe(0, 2);
        if (poke <= 0.01) continue;
        for (const k of ks) rise[k] = Math.max(rise[k], poke);
      }
    }
    const rng = this.rng;
    const soil = new Builder();
    const carpet = new Builder();
    const look = crop === 'plough' || crop === 'meadow' ? null : CROPS[crop];
    const groundColour = crop === 'meadow' ? MEADOW : SOIL;
    const band = minRoad + BAND;
    const bandCells: number[] = [];
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        if (!inside[j * nu + i]) continue;
        if (plough) {
          // Ridge on odd lines, furrow on even: light and dark sides.
          const lift = (jj: number) => (jj % 2 ? 0.2 : 0.04);
          const col = j % 2 ? SOIL : SOIL_DARK;
          soil.quad(P(i, j, vh(i, j) + lift(j)), P(i + 1, j, vh(i + 1, j) + lift(j)), P(i + 1, j + 1, vh(i + 1, j + 1) + lift(j + 1)), P(i, j + 1, vh(i, j + 1) + lift(j + 1)), col, rng);
          continue;
        }
        soil.quad(P(i, j, vh(i, j) + 0.05), P(i + 1, j, vh(i + 1, j) + 0.05), P(i + 1, j + 1, vh(i + 1, j + 1) + 0.05), P(i, j + 1, vh(i, j + 1) + 0.05), look ? shade(look.colour, FEET_SHADE) : groundColour, rng);
        if (!look) continue;
        const inBand = dist[j * nu + i] < band;
        if (inBand) bandCells.push(i, j);
        // The carpet: under the band's clumps nearly as high as they are, behind the band the
        // crop itself; down to the ground at the field's edge (raised there it floated, and the
        // ground under it showed as a frame), where the edge clumps stand over it.
        const top = inBand ? look.top * UNDER_TOP : look.top;
        // At the field's edge the carpet rises from the stalks' shaded feet (coloured per corner:
        // by cell, the shade would follow the grid in steps along an edge at an angle to it).
        const lit = shade(look.colour, CARPET_SHADE);
        const feet = shade(look.colour, FEET_SHADE);
        const peakColour = look.peakColour !== undefined ? shade(look.peakColour, CARPET_SHADE) : lit;
        const cAt = (ii: number, jj: number) => (edgeVertex(ii, jj) ? feet : lit);
        const ch = (ii: number, jj: number) => vh(ii, jj) + (edgeVertex(ii, jj) ? 0.07 : top - 0.06 + (rng() - 0.6) * 0.08);
        const p00 = P(i, j, ch(i, j));
        const p10 = P(i + 1, j, ch(i + 1, j));
        const p11 = P(i + 1, j + 1, ch(i + 1, j + 1));
        const p01 = P(i, j + 1, ch(i, j + 1));
        const k00 = vertex(i, j);
        const k11 = vertex(i + 1, j + 1);
        const um = (pu[k00] + pu[k11]) / 2 + (rng() - 0.5) * 0.3 * cu;
        const vm = (pv[k00] + pv[k11]) / 2 + (rng() - 0.5) * 0.3 * cv;
        const pk: [number, number, number] = [toX(um, vm), (vh(i, j) + vh(i + 1, j + 1)) / 2 + top + look.peak * (0.5 + rng() * 0.7) * (inBand ? 0.5 : 1), toZ(um, vm)];
        const c00 = cAt(i, j);
        const c10 = cAt(i + 1, j);
        const c11 = cAt(i + 1, j + 1);
        const c01 = cAt(i, j + 1);
        carpet.tri3(p00, p10, pk, c00, c10, peakColour, rng);
        carpet.tri3(p10, p11, pk, c10, c11, peakColour, rng);
        carpet.tri3(p11, p01, pk, c11, c01, peakColour, rng);
        carpet.tri3(p01, p00, pk, c01, c00, peakColour, rng);
      }
    }
    // Soil and carpet are static: baked into the scenery batch.
    soil.addTo(site, 'ground');
    carpet.addTo(site, 'foliage');
    // A row of clumps along the drawn edge, all round: the lattice's clumps stop in steps along
    // an edge at an angle to it (a sawtooth of crop with the ground between), this row is the edge.
    const edgeRow: number[] = [];
    if (look) {
      for (const loop of loops) {
        const n = loop.length;
        for (let a = 0; a < n; a++) {
          const k0 = loop[a];
          const k1 = loop[(a + 1) % n];
          const du = pu[k1] - pu[k0];
          const dv = pv[k1] - pv[k0];
          const len = Math.hypot(du, dv);
          if (len < 0.05) continue;
          // The inside is on the left of the walk.
          const nu1 = -dv / len;
          const nv1 = du / len;
          const steps = Math.max(1, Math.round(len / EDGE_ROW));
          for (let t = 0; t < steps; t++) {
            const f = (t + 0.5) / steps;
            const u = pu[k0] + du * f + nu1 * EDGE_INSET;
            const v = pv[k0] + dv * f + nv1 * EDGE_INSET;
            const ci = Math.floor((u - u0) / cu);
            const cj = Math.floor((v - v0) / cv);
            if (!at(ci, cj) && !at(Math.floor((u - nu1 * 0.3 - u0) / cu), Math.floor((v - nv1 * 0.3 - v0) / cv))) continue;
            edgeRow.push(u, v);
          }
        }
      }
    }
    if (look) this.clumpsFor(look, bandCells, edgeRow, { nu, u0, v0, ax, az, toX, toZ, minRoad, dist, inCell, vh });
    if (crop === 'meadow' && rng() < 0.7) this.balesIn(inside, nu, nv, u0, v0, cu, cv, toX, toZ, ax, az);
    this.count++;
    this.outlines.push(poly.flat());
    return true;
  }

  /**
   * Walks the field's outline as drawn, merges its straight runs, and records each step within
   * the band and 15 m behind it (what the rider sees close), or 8 m of a side road: two corners turning opposite ways, more
   * than 35° each, with a side shorter than 6 m between them. A field's own corners, bevels and
   * cut-outs round a house (long sides) do not count.
   */
  private edgeJogs(loops: number[][], xy: (k: number) => [number, number], minRoad: number): void {
    const f = this.site.field;
    for (const keys of loops) {
      const loop = keys.map(xy);
      if (loop.length < 4) continue;
      {
        // Drop points that are not corners (straight on within 12°) and repeated points.
        const pts: [number, number][] = [];
        for (let a = 0; a < loop.length; a++) {
          const p = loop[(a + loop.length - 1) % loop.length];
          const c = loop[a];
          const q = loop[(a + 1) % loop.length];
          const t = turn(p, c, q);
          if (t === t && Math.abs(t) > 0.21) pts.push(c);
        }
        const m = pts.length;
        const tAt = (a: number) => turn(pts[(a + m - 1) % m], pts[a % m], pts[(a + 1) % m]);
        for (let a = 0; a < m; a++) {
          const c = pts[a];
          const q = pts[(a + 1) % m];
          const t = tAt(a);
          const u = tAt(a + 1);
          // A step: this corner and the next turn opposite ways, more than 35° each, joined by a
          // short side (a bevelled corner turns the same way twice and is not a step).
          if (!(Math.abs(t) > 0.61 && Math.abs(u) > 0.61 && t * u < 0)) continue;
          if (Math.hypot(q[0] - c[0], q[1] - c[1]) >= 6) continue;
          const road = f.roadDistance(c[0], c[1]);
          const side = f.sideRoadAt(c[0], c[1]);
          if (road < minRoad + BAND + 15 || (side && side.d - side.half < 8)) this.jogs.push(c[0], c[1]);
        }
      }
    }
  }

  /**
   * Clumps over the band along the road side (`bandPitch`: 0.83 m apart in the first 6 m, 1.15 m
   * to 50 m), and the row along the field's edge (`edge`, u, v pairs); grouped in 25 m blocks,
   * each drawn to its own distance (`TIER_RANGE`).
   */
  private clumpsFor(look: CropLook, band: number[], edge: number[], g: ClumpGrid): void {
    if (!LodInstances.has(look.model)) return;
    const { nu, u0, v0, ax, az, toX, toZ, minRoad, dist, inCell } = g;
    const rng = this.rng;
    // Groups by 25 m block and tier: 0 the front rows, 1 the band, 3 the edge behind the band.
    const groups = new Map<number, number[]>();
    const put = (key: number, tier: number, x: number, z: number, s: number) => {
      let pts = groups.get(key * 4 + tier);
      if (!pts) groups.set(key * 4 + tier, (pts = []));
      pts.push(x, z, s);
    };
    for (let k = 0; k < band.length; k += 2) {
      const i = band[k];
      const j = band[k + 1];
      const back = dist[j * nu + i] - minRoad;
      const pitch = bandPitch(back);
      const ua = u0 + i * CELL;
      const va = v0 + j * CELL;
      // On one lattice per pitch, so neighbouring cells line up.
      for (let a = Math.ceil((ua - u0) / pitch - 0.5); u0 + (a + 0.5) * pitch < ua + CELL; a++) {
        for (let b = Math.ceil((va - v0) / pitch - 0.5); v0 + (b + 0.5) * pitch < va + CELL; b++) {
          const u = u0 + (a + 0.5) * pitch + (rng() - 0.5) * 0.25;
          const v = v0 + (b + 0.5) * pitch + (rng() - 0.5) * 0.25;
          if (!inCell(i, j, u, v)) continue;
          const x = toX(u, v);
          const z = toZ(u, v);
          const tier = this.site.field.roadDistance(x, z) < minRoad + 3.4 ? 0 : 1;
          put(Math.floor((u - u0) / 25) * 4096 + Math.floor((v - v0) / 25), tier, x, z, 0.95 + rng() * 0.22);
        }
      }
    }
    for (let k = 0; k < edge.length; k += 2) {
      const u = edge[k] + (rng() - 0.5) * 0.15;
      const v = edge[k + 1] + (rng() - 0.5) * 0.15;
      const x = toX(u, v);
      const z = toZ(u, v);
      const d = this.site.field.roadDistance(x, z);
      const tier = d < minRoad + 3.4 ? 0 : d < minRoad + BAND ? 1 : 3;
      put(Math.floor((u - u0) / 25) * 4096 + Math.floor((v - v0) / 25), tier, x, z, 0.92 + rng() * 0.2);
    }
    for (const [key, pts] of groups) {
      let cx = 0;
      let cz = 0;
      const n = pts.length / 3;
      for (let k = 0; k < pts.length; k += 3) {
        cx += pts[k];
        cz += pts[k + 1];
      }
      const [near, far] = TIER_RANGE[key & 3];
      this.clumps.block(cx / n, cz / n, near, far);
      for (let k = 0; k < pts.length; k += 3) {
        const x = pts[k];
        const z = pts[k + 1];
        const s = pts[k + 2];
        // On the drawn grass (the mesh, corners cached for this field), its slope there.
        const y = this.h(x, z);
        const gx = this.h(x + 1, z) - y;
        const gz = this.h(x, z + 1) - y;
        const turn = look.spin ? Math.floor(rng() * 4) : 0;
        const dx = turn === 0 ? ax : turn === 1 ? -az : turn === 2 ? -ax : az;
        const dz = turn === 0 ? az : turn === 1 ? ax : turn === 2 ? -az : -ax;
        standOnSlope(x, y - 0.05, z, dx, dz, gx * dx + gz * dz, s, s * (0.92 + rng() * 0.16), s, gx * -dz + gz * dx, _m);
        this.clumps.add(look.model, _m);
      }
    }
  }

  /** A few round bales lying on a meadow. */
  private balesIn(inside: Uint8Array, nu: number, nv: number, u0: number, v0: number, cu: number, cv: number, toX: (u: number, v: number) => number, toZ: (u: number, v: number) => number, ax: number, az: number): void {
    if (!LodInstances.has('hay_bale')) return;
    const rng = this.rng;
    const want = 3 + Math.floor(rng() * 6);
    let placed = 0;
    for (let t = 0; t < want * 6 && placed < want; t++) {
      const i = Math.floor(rng() * nu);
      const j = Math.floor(rng() * nv);
      if (!inside[j * nu + i]) continue;
      const u = u0 + (i + 0.5) * cu;
      const v = v0 + (j + 0.5) * cv;
      const x = toX(u, v);
      const z = toZ(u, v);
      if (this.site.field.roadDistance(x, z) < EDGE + 6) continue;
      const y = this.site.field.heightAt(x, z);
      this.bales.block(x, z);
      // Bales lie along the rows the baler drove, give or take.
      const yaw = Math.atan2(-az, ax) + (rng() - 0.5) * 0.6;
      _m.makeRotationY(yaw).setPosition(x, y - 0.06, z);
      this.bales.add('hay_bale', _m);
      placed++;
    }
  }

  build(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'fields';
    // Dev: `scene.getObjectByName('fields').userData.fields` (outlines, jogs).
    g.userData.fields = this;
    g.add(this.clumps.build(), this.bales.build());
    return g;
  }

  update(eye: THREE.Vector3): void {
    this.clumps.update(eye);
    this.bales.update(eye);
  }
}

/**
 * The outlines of a cell mask as loops of grid vertex keys (j × (nu + 1) + i), the inside on the
 * left. A vertex where two loops touch corner to corner is walked once for each.
 */
export function traceLoops(inside: Uint8Array, nu: number, nv: number): number[][] {
  const at = (i: number, j: number) => (i >= 0 && j >= 0 && i < nu && j < nv ? inside[j * nu + i] : 0);
  const key = (i: number, j: number) => j * (nu + 1) + i;
  const next = new Map<number, number[]>();
  const add = (a: number, b: number) => {
    const l = next.get(a);
    if (l) l.push(b);
    else next.set(a, [b]);
  };
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      if (!at(i, j)) continue;
      if (!at(i, j - 1)) add(key(i, j), key(i + 1, j));
      if (!at(i + 1, j)) add(key(i + 1, j), key(i + 1, j + 1));
      if (!at(i, j + 1)) add(key(i + 1, j + 1), key(i, j + 1));
      if (!at(i - 1, j)) add(key(i, j + 1), key(i, j));
    }
  }
  const loops: number[][] = [];
  for (const start of [...next.keys()]) {
    while (next.get(start)?.length) {
      const loop: number[] = [];
      let k = start;
      do {
        const l = next.get(k)!;
        const n = l.pop()!;
        if (!l.length) next.delete(k);
        loop.push(k);
        k = n;
      } while (k !== start && next.has(k));
      loops.push(loop);
    }
  }
  return loops;
}

/**
 * Eases the stairs out of an outline (Domen, 2026-12-16: fields zigzag along the road). A stair is
 * two corners turning opposite ways less than 6 m apart along the outline: its stretch is moved
 * toward its neighbours a few times over (positions in pu, pv, by vertex key), which lays a run
 * of steps onto one straight or gently curving line. The field's own corners and the sides of a
 * cut-out round a house (long sides) stay where they are.
 */
export function smoothStairs(loop: number[], pu: Float32Array, pv: Float32Array): void {
  const n = loop.length;
  if (n < 6) return;
  const U = loop.map((k) => pu[k]);
  const V = loop.map((k) => pv[k]);
  const len = (a: number) => Math.hypot(U[(a + 1) % n] - U[a], V[(a + 1) % n] - V[a]);
  const corners: { a: number; t: number }[] = [];
  for (let a = 0; a < n; a++) {
    const p = (a + n - 1) % n;
    const q = (a + 1) % n;
    const t = turn([U[p], V[p]], [U[a], V[a]], [U[q], V[q]]);
    if (t === t && Math.abs(t) > 0.6) corners.push({ a, t });
  }
  if (corners.length < 2) return;
  const flag = new Uint8Array(n);
  for (let m = 0; m < corners.length; m++) {
    const c = corners[m];
    const d = corners[(m + 1) % corners.length];
    if (c.t * d.t >= 0) continue;
    let along = 0;
    for (let a = c.a; a !== d.a; a = (a + 1) % n) along += len(a);
    if (along >= 6) continue;
    for (let a = c.a; ; a = (a + 1) % n) {
      flag[a] = 1;
      if (a === d.a) break;
    }
  }
  // A bite or a bump: out, along and back in, the turns cancelling within 14 m of edge (a cell
  // column left by a low patch at water level or a post at the edge, 2026-12-19 on Polder Lanes:
  // 3 m out for 4.5 m). Its points are laid onto the straight line between its two ends. A
  // cut-out round a house has sides of 6 m and more (18 m and more in all): it stays.
  // Corners as the step check counts them (`edgeJogs`): anything off straight by 12°.
  const bends: { a: number; t: number }[] = [];
  for (let a = 0; a < n; a++) {
    const t = turn([U[(a + n - 1) % n], V[(a + n - 1) % n]], [U[a], V[a]], [U[(a + 1) % n], V[(a + 1) % n]]);
    if (t === t && Math.abs(t) > 0.21) bends.push({ a, t });
  }
  const flats: [number, number][] = [];
  for (let m = 0; m < bends.length; m++) {
    const c = bends[m];
    if (Math.abs(c.t) < 0.6) continue;
    let sum = c.t;
    let along = 0;
    let prev = c.a;
    for (let k = 1; k <= 6 && k < bends.length; k++) {
      const d = bends[(m + k) % bends.length];
      for (let a = prev; a !== d.a; a = (a + 1) % n) along += len(a);
      prev = d.a;
      if (along >= 14) break;
      sum += d.t;
      if (k >= 3 && Math.abs(sum) < 0.21) {
        flats.push([c.a, d.a]);
        break;
      }
    }
  }
  for (const [a0, a1] of flats) {
    let total = 0;
    for (let a = a0; a !== a1; a = (a + 1) % n) total += len(a);
    if (!(total > 0)) continue;
    const u0 = U[a0];
    const v0 = V[a0];
    const u1 = U[a1];
    const v1 = V[a1];
    let run = 0;
    for (let a = a0; a !== a1; a = (a + 1) % n) {
      const f = run / total;
      run += len(a);
      if (a === a0) continue;
      U[a] = u0 + (u1 - u0) * f;
      V[a] = v0 + (v1 - v0) * f;
      pu[loop[a]] = U[a];
      pv[loop[a]] = V[a];
    }
  }
  const u = new Float64Array(n);
  const v = new Float64Array(n);
  for (let it = 0; it < 8; it++) {
    for (let a = 0; a < n; a++) {
      if (!flag[a]) continue;
      const p = (a + n - 1) % n;
      const q = (a + 1) % n;
      u[a] = U[a] * 0.5 + (U[p] + U[q]) * 0.25;
      v[a] = V[a] * 0.5 + (V[p] + V[q]) * 0.25;
    }
    for (let a = 0; a < n; a++) {
      if (!flag[a]) continue;
      U[a] = u[a];
      V[a] = v[a];
    }
  }
  for (let a = 0; a < n; a++) {
    if (!flag[a]) continue;
    pu[loop[a]] = U[a];
    pv[loop[a]] = V[a];
  }
}

/** A colour this much darker. */
function shade(hex: number, k: number): number {
  const r = Math.round(((hex >> 16) & 255) * k);
  const g = Math.round(((hex >> 8) & 255) * k);
  const b = Math.round((hex & 255) * k);
  return (r << 16) | (g << 8) | b;
}

/** The turn at c going p → c → q, radians (NaN where a side has no length). */
function turn(p: [number, number], c: [number, number], q: [number, number]): number {
  const ax = c[0] - p[0];
  const az = c[1] - p[1];
  const bx = q[0] - c[0];
  const bz = q[1] - c[1];
  if (Math.hypot(ax, az) < 0.05 || Math.hypot(bx, bz) < 0.05) return NaN;
  return Math.atan2(ax * bz - az * bx, ax * bx + az * bz);
}

/** Point in polygon (even-odd), polygon as [u, v] pairs. */
export function inPoly(poly: [number, number][], u: number, v: number): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ui, vi] = poly[i];
    const [uj, vj] = poly[j];
    if (vi > v !== vj > v && u < ((uj - ui) * (v - vi)) / (vj - vi || 1e-9) + ui) c = !c;
  }
  return c;
}

/** Flat-shaded triangles with one colour per face (a small jitter), in world space. */
export class Builder {
  private pos: number[] = [];
  private col: number[] = [];
  private readonly c = new THREE.Color();
  private readonly p = new THREE.Color();

  tri(a: [number, number, number], b: [number, number, number], c: [number, number, number], colour: number, rng: () => number, peak?: number): void {
    // Faces wound to face up.
    const ux = b[0] - a[0];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vz = c[2] - a[2];
    const up = uz * vx - ux * vz;
    const [p, q] = up >= 0 ? [b, c] : [c, b];
    this.pos.push(...a, ...p, ...q);
    this.c.set(colour);
    const j = 1 + (rng() - 0.5) * 0.12;
    this.c.multiplyScalar(j);
    if (peak !== undefined) {
      this.p.set(peak);
      this.col.push(this.c.r, this.c.g, this.c.b);
      const pk = up >= 0 ? 2 : 1;
      for (let k = 1; k < 3; k++) {
        const isPeak = k === pk;
        const col = isPeak ? this.p : this.c;
        this.col.push(col.r, col.g, col.b);
      }
      return;
    }
    for (let k = 0; k < 3; k++) this.col.push(this.c.r, this.c.g, this.c.b);
  }

  /** A triangle with a colour per corner (one shared random brightness), faces up. */
  tri3(a: [number, number, number], b: [number, number, number], c: [number, number, number], ca: number, cb: number, cc: number, rng: () => number): void {
    const ux = b[0] - a[0];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vz = c[2] - a[2];
    const up = uz * vx - ux * vz;
    const [p, q, cp, cq] = up >= 0 ? [b, c, cb, cc] : [c, b, cc, cb];
    this.pos.push(...a, ...p, ...q);
    const j = 1 + (rng() - 0.5) * 0.12;
    for (const col of [ca, cp, cq]) {
      this.c.set(col).multiplyScalar(j);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
  }

  quad(a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number], colour: number, rng: () => number): void {
    this.tri(a, b, c, colour, rng);
    this.tri(a, c, d, colour, rng);
  }

  addTo(site: Site, mat: MatKind): void {
    if (!this.pos.length) return;
    // In pieces of ~6000 triangles, so the batch files them in the cells they lie in.
    const CHUNK = 6000 * 9;
    for (let o = 0; o < this.pos.length; o += CHUNK) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos.slice(o, o + CHUNK), 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.col.slice(o, o + CHUNK), 3));
      g.computeVertexNormals();
      site.props.addWorld(g, mat);
    }
  }
}

/**
 * Crop fields along a generated world or landscape loop: on stretches where the road is flat and
 * the land beside it even, in groups of two or three fields side by side, sometimes a second rank
 * behind. Never in towns, on bends of a climb, near a junction or above the farmland.
 */
export function planFields(site: Site, fields: Fields, towns: TownSpan[], junctions: Junction[], cs: Countryside): void {
  const crops = cs.crops;
  const share = cs.fields ?? 0;
  if (!crops?.length || share <= 0) return;
  const { route } = site;
  const rng = mulberry32(route.def.seed + 9203);
  const treeline = route.def.scenery.treeline;
  const pick = () => crops[Math.floor(rng() * crops.length)];
  let s = 250 + rng() * 300;
  while (s < route.length - 250) {
    const idx = Math.floor(s / ROUTE_DS);
    let flat = !route.hairpin[idx] && route.y[idx] < treeline - 120 && !route.work?.[idx];
    for (let k = -35; k <= 35 && flat; k += 5) {
      const i = Math.min(route.count - 1, Math.max(0, idx + k));
      if (Math.abs(route.grade[i]) > 0.035) flat = false;
    }
    if (flat && towns.some((t) => s > t.s0 - 60 && s < t.s1 + 60)) flat = false;
    if (flat && junctions.some((j) => Math.abs(j.idx * ROUTE_DS - s) < 45)) flat = false;
    if (!flat || rng() > share) {
      s += 70;
      continue;
    }
    const sides: (1 | -1)[] = rng() < 0.45 ? [1, -1] : [rng() < 0.5 ? 1 : -1];
    let reach = 0;
    for (const side of sides) {
      let a = s + (rng() - 0.5) * 30;
      const lat0 = EDGE + 4 + rng() * 9;
      const n = 1 + Math.floor(rng() * 3);
      for (let k = 0; k < n; k++) {
        const along = 45 + rng() * 90;
        const depth = 35 + rng() * 75;
        const crop = pick();
        if (fields.rect(a + along / 2, side, lat0, lat0 + depth, along, crop)) {
          if (rng() < 0.4) fields.rect(a + along / 2, side, lat0 + depth + 3, lat0 + depth + 3 + 40 + rng() * 60, along, pick());
        }
        a += along + 3 + rng() * 3;
      }
      reach = Math.max(reach, a - s);
    }
    s += Math.max(120, reach) + 120 + rng() * 500 * (1.2 - share);
  }
}
