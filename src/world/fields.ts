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
 * - its band nearest the road is filled with crop clumps edge to edge (instanced, near model in
 *   front, far model behind, hidden far away), with a low crop carpet under them;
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
const BAND = 20;
/** The dense front of the band. */
const DENSE = 6;
/** How far the band's back rows are drawn (the carpet under them takes over further out). */
const BACK_RANGE = 340;
/** Clumps per cell side in the band (2.5 m / 3 = 0.83 m apart; a clump is 1.5 m, so they overlap). */
const PER_CELL = 3;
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
    if (road < EDGE + 2.5) return false;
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
    let cells = 0;
    let minRoad = Infinity;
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
        if (!near[Math.floor(j / bj) * nbi + Math.floor(i / bi)]) continue;
        const u = u0 + (i + 0.5) * cu;
        const v = v0 + (j + 0.5) * cv;
        if (!inPoly(uv, u, v)) continue;
        const x = toX(u, v);
        const z = toZ(u, v);
        const d = site.field.roadDistance(x, z);
        if (d > maxRoad || !this.ground(x, z, d)) continue;
        inside[j * nu + i] = 1;
        cells++;
        minRoad = Math.min(minRoad, d);
      }
    }
    if (cells * cu * cv < minCells * CELL * CELL) return false;
    // A world's fields share one budget of cells (triangles and build time grow with it).
    if (this.area + cells * cu * cv > FIELD_AREA_BUDGET) return false;
    this.area += cells * cu * cv;
    // Nothing built in it: drop cells under a house, yard or car park (checked per 10 m block).
    const block = Math.max(1, Math.round(10 / Math.max(cu, cv)));
    for (let j = 0; j < nv; j += block) {
      for (let i = 0; i < nu; i += block) {
        const u = u0 + (i + block / 2) * cu;
        const v = v0 + (j + block / 2) * cv;
        if (site.free(toX(u, v), toZ(u, v), 0, block * cu, block * cv)) continue;
        for (let jj = j; jj < Math.min(nv, j + block); jj++) for (let ii = i; ii < Math.min(nu, i + block); ii++) inside[jj * nu + ii] = 0;
      }
    }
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
    const heights = new Float32Array((nu + 1) * (nv + 1)).fill(NaN);
    const vh = (i: number, j: number) => {
      const k = j * (nu + 1) + i;
      if (heights[k] !== heights[k]) {
        const u = u0 + i * cu;
        const v = v0 + j * cv;
        heights[k] = this.h(toX(u, v), toZ(u, v));
      }
      return heights[k];
    };
    const at = (i: number, j: number) => (i >= 0 && j >= 0 && i < nu && j < nv ? inside[j * nu + i] : 0);
    const edgeVertex = (i: number, j: number) => !(at(i - 1, j - 1) && at(i, j - 1) && at(i - 1, j) && at(i, j));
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
        const c = (u: number, v: number, y: number) => [toX(u, v), y, toZ(u, v)] as [number, number, number];
        const ua = u0 + i * cu;
        const ub = ua + cu;
        const va = v0 + j * cv;
        const vb = va + cv;
        if (plough) {
          // Ridge on odd lines, furrow on even: light and dark sides.
          const lift = (jj: number) => (jj % 2 ? 0.2 : 0.04);
          const col = j % 2 ? SOIL : SOIL_DARK;
          soil.quad(c(ua, va, vh(i, j) + lift(j)), c(ub, va, vh(i + 1, j) + lift(j)), c(ub, vb, vh(i + 1, j + 1) + lift(j + 1)), c(ua, vb, vh(i, j + 1) + lift(j + 1)), col, rng);
          continue;
        }
        soil.quad(c(ua, va, vh(i, j) + 0.05), c(ub, va, vh(i + 1, j) + 0.05), c(ub, vb, vh(i + 1, j + 1) + 0.05), c(ua, vb, vh(i, j + 1) + 0.05), groundColour, rng);
        if (!look) continue;
        const um = (ua + ub) / 2;
        const vm = (va + vb) / 2;
        const inBand = site.field.roadDistance(toX(um, vm), toZ(um, vm)) < band;
        if (inBand) bandCells.push(i, j);
        else if (edgeVertex(i, j) || edgeVertex(i + 1, j) || edgeVertex(i, j + 1) || edgeVertex(i + 1, j + 1)) rimCells.push(i, j);
        // The carpet: low inside the band (the clumps hide it near; it shows when they are hidden far away).
        const top = inBand ? look.top * 0.55 : look.top;
        const ch = (ii: number, jj: number) => vh(ii, jj) + (edgeVertex(ii, jj) ? top * 0.5 : top - 0.06 + (rng() - 0.6) * 0.08);
        const p00 = c(ua, va, ch(i, j));
        const p10 = c(ub, va, ch(i + 1, j));
        const p11 = c(ub, vb, ch(i + 1, j + 1));
        const p01 = c(ua, vb, ch(i, j + 1));
        const jit = (rng() - 0.5) * 0.3 * cu;
        const pk = c(um + jit, vm + (rng() - 0.5) * 0.3 * cv, (vh(i, j) + vh(i + 1, j + 1)) / 2 + top + look.peak * (0.5 + rng() * 0.7) * (inBand ? 0.5 : 1));
        carpet.tri(p00, p10, pk, look.colour, rng, look.peakColour);
        carpet.tri(p10, p11, pk, look.colour, rng, look.peakColour);
        carpet.tri(p11, p01, pk, look.colour, rng, look.peakColour);
        carpet.tri(p01, p00, pk, look.colour, rng, look.peakColour);
      }
    }
    // Soil and carpet are static: baked into the scenery batch.
    soil.addTo(site, 'ground');
    carpet.addTo(site, 'foliage');
    if (look) this.clumpsFor(look, bandCells, rimCells, nu, u0, v0, ax, az, toX, toZ, minRoad);
    if (crop === 'meadow' && rng() < 0.7) this.balesIn(inside, nu, nv, u0, v0, cu, cv, toX, toZ, ax, az);
    this.count++;
    this.outlines.push(poly.flat());
    return true;
  }

  /** Band clumps (near model on the front rows) and the rim row round the carpet, in 25 m blocks. */
  private clumpsFor(
    look: CropLook,
    band: number[],
    rim: number[],
    nu: number,
    u0: number,
    v0: number,
    ax: number,
    az: number,
    toX: (u: number, v: number) => number,
    toZ: (u: number, v: number) => number,
    minRoad: number,
  ): void {
    if (!LodInstances.has(look.model)) return;
    const rng = this.rng;
    const site = this.site;
    const groups = new Map<number, { front: boolean; key: number; pts: number[] }>();
    const put = (key: number, front: boolean, x: number, z: number) => {
      let g = groups.get(key * 2 + (front ? 1 : 0));
      if (!g) groups.set(key * 2 + (front ? 1 : 0), (g = { front, key: key * 2, pts: [] }));
      g.pts.push(x, z);
    };
    for (let k = 0; k < band.length; k += 2) {
      const i = band[k];
      const j = band[k + 1];
      // Dense near the road; 2 a side further back (1.25 m apart: 1.5 m clumps still touch).
      const per = site.field.roadDistance(toX(u0 + (i + 0.5) * CELL, v0 + (j + 0.5) * CELL), toZ(u0 + (i + 0.5) * CELL, v0 + (j + 0.5) * CELL)) < minRoad + DENSE ? PER_CELL : 2;
      const pitch = CELL / per;
      for (let a = 0; a < per; a++) {
        for (let b = 0; b < per; b++) {
          const u = u0 + i * CELL + (a + 0.5) * pitch + (rng() - 0.5) * 0.25;
          const v = v0 + j * CELL + (b + 0.5) * pitch + (rng() - 0.5) * 0.25;
          const x = toX(u, v);
          const z = toZ(u, v);
          const front = site.field.roadDistance(x, z) < minRoad + 3.4;
          put(Math.floor((u - u0) / 25) * 64 + Math.floor((v - v0) / 25), front, x, z);
        }
      }
    }
    for (let k = 0; k < rim.length; k += 2) {
      const i = rim[k];
      const j = rim[k + 1];
      const u = u0 + (i + 0.5) * CELL;
      const v = v0 + (j + 0.5) * CELL;
      put(100000 + Math.floor((u - u0) / 40) + nu * 0, false, toX(u, v), toZ(u, v));
    }
    for (const g of groups.values()) {
      let cx = 0;
      let cz = 0;
      const n = g.pts.length / 2;
      for (let k = 0; k < g.pts.length; k += 2) {
        cx += g.pts[k];
        cz += g.pts[k + 1];
      }
      // Back rows and the rim are never drawn with the near model: past the first rows nobody sees the difference.
      const rimRow = !g.front && g.key >= 200000;
      this.clumps.block(cx / n, cz / n, g.front ? 95 : 0, g.front ? 560 : rimRow ? 480 : BACK_RANGE);
      for (let k = 0; k < g.pts.length; k += 2) {
        const x = g.pts[k];
        const z = g.pts[k + 1];
        // On the drawn grass (the mesh, corners cached for this field), its slope there.
        const y = this.h(x, z);
        const gx = this.h(x + 1, z) - y;
        const gz = this.h(x, z + 1) - y;
        const turn = look.spin ? Math.floor(rng() * 4) : 0;
        const dx = turn === 0 ? ax : turn === 1 ? -az : turn === 2 ? -ax : az;
        const dz = turn === 0 ? az : turn === 1 ? ax : turn === 2 ? -az : -ax;
        const s = 0.9 + rng() * 0.22;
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
