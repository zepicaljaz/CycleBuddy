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
 * - its band nearest the road (50 m deep) is filled with crop clumps edge to edge (instanced, near
 *   model in front, far model behind, thinner further back, hidden far away), with a low crop
 *   carpet under them;
 * - behind the band the crop is a jagged carpet at the crop's height, a peak in every cell, its
 *   outer edge at half height, with one row of far clumps round it;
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
 * Depth of the filled band along the road side: crop clumps all through it, not only the first
 * rows (Domen, 2026-12-16: "the second row already looks low-poly"). Its first 6 m are dense,
 * the rest a little sparser; past the band the crop carpet.
 */
const BAND = 50;
/** The dense front of the band, and where its sparser deep part starts. */
const DENSE = 6;
const MID = 20;
/** Clump spacing by distance into the band: a clump is 1.5 m across (bigger in the deep part), so they touch. */
function bandPitch(back: number): number {
  return back < DENSE ? CELL / 3 : back < MID ? CELL / 2 : 1.6;
}
/** Near and far draw distances per clump tier: front rows, band, deep band, rim. */
const TIER_RANGE: [number, number][] = [[95, 560], [0, 340], [0, 260], [0, 480]];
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
/** All of a world's fields together, m² (about 60 ha: 2.5 m cells, a few hundred thousand triangles). */
export const FIELD_AREA_BUDGET = 600000;

const _m = new THREE.Matrix4();

export class Fields {
  /** Crop clumps and hay bales of every field. */
  readonly clumps = new LodInstances('crops', { near: 95, far: 560, mat: 'foliage' });
  readonly bales = new LodInstances('bales', { near: 260, far: 900, mat: 'matte', shadows: true, nearShadowsOnly: true });
  private readonly rng: () => number;
  /** How many fields were laid. */
  count = 0;
  /** Field area laid so far, m² (`FIELD_AREA_BUDGET`). */
  area = 0;
  /** Each field's outline (x, z pairs), for tests and for what is placed after. */
  readonly outlines: number[][] = [];

  constructor(readonly site: Site) {
    this.rng = mulberry32(site.route.def.seed + 7717);
  }

  /** Can a field cover (x, z)? Not on water, a road, a side road, a lake or a built plot. */
  private ground(x: number, z: number, road = this.site.field.roadDistance(x, z)): boolean {
    const f = this.site.field;
    if (road < ROAD_CLEAR) return false;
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
        else if (d < ROAD_CLEAR) why[k] = ROAD;
        else if (site.field.onSideRoad(x, z, SIDE_CLEAR)) why[k] = SIDE;
        else if (!this.ground(x, z, d)) why[k] = OTHER;
        else {
          inside[k] = 1;
          cells++;
        }
      }
    }
    if (cells * cu * cv < minCells * CELL * CELL) return false;
    // Nothing built in it: drop cells under a house, yard or car park (checked per 10 m block).
    const block = Math.max(1, Math.round(10 / Math.max(cu, cv)));
    for (let j = 0; j < nv; j += block) {
      for (let i = 0; i < nu; i += block) {
        const u = u0 + (i + block / 2) * cu;
        const v = v0 + (j + block / 2) * cv;
        if (site.free(toX(u, v), toZ(u, v), 0, block * cu, block * cv)) continue;
        for (let jj = j; jj < Math.min(nv, j + block); jj++) {
          for (let ii = i; ii < Math.min(nu, i + block); ii++) {
            inside[jj * nu + ii] = 0;
            why[jj * nu + ii] = OTHER;
          }
        }
      }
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
          const target = c === 0 ? ROAD_CLEAR + 0.3 : maxRoad;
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
    const vh = (i: number, j: number) => {
      const k = vertex(i, j);
      if (heights[k] !== heights[k]) heights[k] = this.h(toX(pu[k], pv[k]), toZ(pu[k], pv[k]));
      return heights[k];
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
    const rng = this.rng;
    const soil = new Builder();
    const carpet = new Builder();
    const look = crop === 'plough' || crop === 'meadow' ? null : CROPS[crop];
    const groundColour = crop === 'meadow' ? MEADOW : SOIL;
    const band = minRoad + BAND;
    const bandCells: number[] = [];
    const rimCells: number[] = [];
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
        soil.quad(P(i, j, vh(i, j) + 0.05), P(i + 1, j, vh(i + 1, j) + 0.05), P(i + 1, j + 1, vh(i + 1, j + 1) + 0.05), P(i, j + 1, vh(i, j + 1) + 0.05), groundColour, rng);
        if (!look) continue;
        const inBand = dist[j * nu + i] < band;
        if (inBand) bandCells.push(i, j);
        else if (edgeVertex(i, j) || edgeVertex(i + 1, j) || edgeVertex(i, j + 1) || edgeVertex(i + 1, j + 1)) rimCells.push(i, j);
        // The carpet: low inside the band (the clumps hide it near; it shows when they are hidden far away).
        const top = inBand ? look.top * 0.55 : look.top;
        const ch = (ii: number, jj: number) => vh(ii, jj) + (edgeVertex(ii, jj) ? top * 0.5 : top - 0.06 + (rng() - 0.6) * 0.08);
        const p00 = P(i, j, ch(i, j));
        const p10 = P(i + 1, j, ch(i + 1, j));
        const p11 = P(i + 1, j + 1, ch(i + 1, j + 1));
        const p01 = P(i, j + 1, ch(i, j + 1));
        const k00 = vertex(i, j);
        const k11 = vertex(i + 1, j + 1);
        const um = (pu[k00] + pu[k11]) / 2 + (rng() - 0.5) * 0.3 * cu;
        const vm = (pv[k00] + pv[k11]) / 2 + (rng() - 0.5) * 0.3 * cv;
        const pk: [number, number, number] = [toX(um, vm), (vh(i, j) + vh(i + 1, j + 1)) / 2 + top + look.peak * (0.5 + rng() * 0.7) * (inBand ? 0.5 : 1), toZ(um, vm)];
        carpet.tri(p00, p10, pk, look.colour, rng, look.peakColour);
        carpet.tri(p10, p11, pk, look.colour, rng, look.peakColour);
        carpet.tri(p11, p01, pk, look.colour, rng, look.peakColour);
        carpet.tri(p01, p00, pk, look.colour, rng, look.peakColour);
      }
    }
    // Soil and carpet are static: baked into the scenery batch.
    soil.addTo(site, 'ground');
    carpet.addTo(site, 'foliage');
    if (look) this.clumpsFor(look, bandCells, rimCells, { nu, u0, v0, ax, az, toX, toZ, minRoad, dist, inCell, vh });
    if (crop === 'meadow' && rng() < 0.7) this.balesIn(inside, nu, nv, u0, v0, cu, cv, toX, toZ, ax, az);
    this.count++;
    this.outlines.push(poly.flat());
    return true;
  }

  /**
   * Clumps over the band along the road side, thinning with the distance from the road
   * (`bandPitch`: 0.83 m apart in the first 6 m, 1.25 m to 20 m, then 1.6 m and a little bigger
   * to 50 m), and one row round the carpet behind it; grouped in 25 m blocks, each drawn to its
   * own distance.
   */
  private clumpsFor(look: CropLook, band: number[], rim: number[], g: ClumpGrid): void {
    if (!LodInstances.has(look.model)) return;
    const { nu, u0, v0, ax, az, toX, toZ, minRoad, dist, inCell } = g;
    const rng = this.rng;
    // Groups by 25 m block and tier: 0 the front rows (near model), 1 the band, 2 its deep part, 3 the rim.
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
      const deep = back >= MID;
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
          const tier = deep ? 2 : this.site.field.roadDistance(x, z) < minRoad + 3.4 ? 0 : 1;
          put(Math.floor((u - u0) / 25) * 4096 + Math.floor((v - v0) / 25), tier, x, z, deep ? 1.12 + rng() * 0.2 : 0.9 + rng() * 0.22);
        }
      }
    }
    for (let k = 0; k < rim.length; k += 2) {
      const u = u0 + (rim[k] + 0.5) * CELL;
      const v = v0 + (rim[k + 1] + 0.5) * CELL;
      put(Math.floor((u - u0) / 40), 3, toX(u, v), toZ(u, v), 0.9 + rng() * 0.22);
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
    g.add(this.clumps.build(), this.bales.build());
    return g;
  }

  update(eye: THREE.Vector3): void {
    this.clumps.update(eye);
    this.bales.update(eye);
  }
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
