import * as THREE from 'three';
import type { Countryside } from '../routes/countryside';
import { ROUTE_DS } from '../routes/route';
import { mulberry32 } from '../util/math';
import { Builder, inPoly } from './fields';
import { building } from './buildings';
import { gravelLane } from './farms';
import { DISTANT, LodInstances, standOnSlope } from './lodInstances';
import type { TownSpan } from './scenery';
import { EDGE, Frame, type Site } from './site';

/**
 * Vineyards (Blender bays from scripts/blender/vineyard.py): rows of trained vines on a two-wire
 * trellis, one 2.4 m bay after another, a post closing each row, rows 2.5 m apart.
 *
 * Rows run straight down the slope, as on most European hillside vineyards; posts stay vertical
 * (each bay is sheared onto the slope, not tilted). They grow on slopes that face the sun (south,
 * east or west, never north), below the farmland's upper limit, never on a road, a side road, in a
 * town or on a lake. Near the rider the full bay, further out the far bay, far away a green ribbon
 * per bay (`DISTANT`). Placing rules: docs/WORLD_OBJECTS.md → "Vineyards".
 */

/** Row spacing and bay length (scripts/blender/CLAUDE.md → "Vineyards"). */
export const ROW = 2.5;
export const BAY = 2.4;
const SOIL = 0x7d6446;
const RIBBON = 0x3e5c28;

const _m = new THREE.Matrix4();

/** A row of leaves seen from far away: a low ridge 2.4 m long along X, like one bay. */
function ribbon(): THREE.BufferGeometry {
  const pos: number[] = [];
  const h0 = 0.35;
  const h1 = 1.55;
  const w = 0.38;
  const x0 = -1.2;
  const x1 = 1.2;
  // Two sloping sides meeting at a ridge, and the two ends.
  const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  quad([x0, h0, w], [x1, h0, w], [x1, h1, 0], [x0, h1, 0]);
  quad([x1, h0, -w], [x0, h0, -w], [x0, h1, 0], [x1, h1, 0]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const c = new THREE.Color(RIBBON);
  const col = new Float32Array(pos.length);
  for (let i = 0; i < col.length; i += 3) {
    col[i] = c.r;
    col[i + 1] = c.g;
    col[i + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

export class Vineyards {
  readonly vines = new LodInstances('vines', { near: 140, far: 650, distant: 2400, mat: 'foliage' });
  private readonly rng: () => number;
  /** Bays planted, and how many vineyards. */
  bays = 0;
  count = 0;
  readonly outlines: number[][] = [];

  constructor(readonly site: Site) {
    this.rng = mulberry32(site.route.def.seed + 5521);
    if (!DISTANT.has('vine_a')) {
      const r = ribbon();
      DISTANT.set('vine_a', r);
      DISTANT.set('vine_b', r);
    }
  }

  /** Can a vine stand at (x, z)? */
  private ok(x: number, z: number): boolean {
    const f = this.site.field;
    if (f.onLake(x, z) || f.blocksProp(x, z)) return false;
    if (f.roadDistance(x, z) < EDGE + 3) return false;
    if (this.site.water !== null && f.heightAt(x, z) < this.site.water + 1.5) return false;
    return true;
  }

  /** The way down the slope at (x, z) (unit x, z) and how steep it is. */
  downhill(x: number, z: number, r = 12): { dx: number; dz: number; slope: number } {
    const f = this.site.field;
    const gx = (f.heightAt(x + r, z) - f.heightAt(x - r, z)) / (2 * r);
    const gz = (f.heightAt(x, z + r) - f.heightAt(x, z - r)) / (2 * r);
    const slope = Math.hypot(gx, gz);
    return slope > 1e-4 ? { dx: -gx / slope, dz: -gz / slope, slope } : { dx: 1, dz: 0, slope };
  }

  /**
   * Plants a vineyard in a polygon (world x, z) with rows along (ax, az). Bays that would stand on
   * a road, water or anything built are left out (a row stops there and starts again after).
   * Returns the bays planted.
   */
  plant(poly: [number, number][], ax: number, az: number): number {
    const site = this.site;
    const rng = this.rng;
    const al = Math.hypot(ax, az) || 1;
    ax /= al;
    az /= al;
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
    const toX = (u: number, v: number) => u * ax + v * bx;
    const toZ = (u: number, v: number) => u * az + v * bz;
    const soil = new Builder();
    const tiles = new Map<number, { x: number; z: number; list: number[] }>();
    const TILE = 40;
    let planted = 0;
    const yaw = Math.atan2(-az, ax);
    const free = (x: number, z: number) => site.free(x, z, yaw, BAY, 1.2);
    for (let v = v0 + ROW * 0.6; v < v1 - ROW * 0.4; v += ROW) {
      let run: number[] = [];
      const flush = () => {
        // A row of fewer than three bays is not worth a row.
        if (run.length >= 3 * 2) {
          for (let k = 0; k < run.length; k += 2) {
            const u = run[k];
            const kind = run[k + 1];
            const key = Math.floor((u - u0) / TILE) * 4096 + Math.floor((v - v0) / TILE);
            let t = tiles.get(key);
            if (!t) tiles.set(key, (t = { x: toX(u, v), z: toZ(u, v), list: [] }));
            t.list.push(u, v, kind);
          }
          // The closing post after the last bay.
          const last = run[run.length - 2];
          const key = Math.floor((last - u0) / TILE) * 4096 + Math.floor((v - v0) / TILE);
          tiles.get(key)!.list.push(last, v, 2);
          planted += run.length / 2;
        }
        run = [];
      };
      for (let u = u0 + BAY / 2; u <= u1 - BAY / 2; u += BAY) {
        const x = toX(u, v);
        const z = toZ(u, v);
        const inside = inPoly(uv, u, v) && inPoly(uv, u - BAY / 2, v) && inPoly(uv, u + BAY / 2, v);
        if (inside && this.ok(x, z) && this.ok(toX(u + BAY / 2, v), toZ(u + BAY / 2, v)) && free(x, z)) run.push(u, run.length % 4 ? 1 : 0);
        else flush();
      }
      flush();
    }
    if (planted < 12) return 0;
    for (const t of tiles.values()) {
      this.vines.block(t.x, t.z);
      for (let k = 0; k < t.list.length; k += 3) {
        const u = t.list[k];
        const v = t.list[k + 1];
        const kind = t.list[k + 2];
        const x = toX(u, v);
        const z = toZ(u, v);
        const xa = toX(u - BAY / 2, v);
        const za = toZ(u - BAY / 2, v);
        const xb = toX(u + BAY / 2, v);
        const zb = toZ(u + BAY / 2, v);
        const ya = site.field.heightAt(xa, za);
        const yb = site.field.heightAt(xb, zb);
        if (kind === 2) {
          // The post stands at the +X end of the last bay: its own origin is that end.
          _m.makeRotationY(yaw).setPosition(xb, yb - 0.05, zb);
          this.vines.add('vine_post', _m);
          continue;
        }
        const y = (ya + yb) / 2;
        const across = (site.field.heightAt(x + bx, z + bz) - site.field.heightAt(x - bx, z - bz)) / 2;
        standOnSlope(x, y - 0.06, z, ax, az, (yb - ya) / BAY, 1, 0.94 + rng() * 0.1, 1, across, _m);
        this.vines.add(kind ? 'vine_b' : 'vine_a', _m);
        // Bare soil along the row under the vines, grass between the rows.
        const w = 0.55;
        const p = (uu: number, vv: number): [number, number, number] => {
          const px = toX(uu, vv);
          const pz = toZ(uu, vv);
          return [px, Math.max(site.field.heightAt(px, pz), site.field.surfaceHeight(px, pz)) + 0.04, pz];
        };
        soil.quad(p(u - BAY / 2, v - w), p(u + BAY / 2, v - w), p(u + BAY / 2, v + w), p(u - BAY / 2, v + w), SOIL, rng);
      }
      // Nothing else built here, no trees between the rows.
      site.occupy(t.x, t.z, yaw, TILE, TILE, 0);
      site.props.clearing(t.x, t.z, TILE * 0.75);
    }
    soil.addTo(site, 'ground');
    this.bays += planted;
    this.count++;
    this.outlines.push(poly.flat());
    return planted;
  }

  build(): THREE.Group {
    return this.vines.build();
  }

  update(eye: THREE.Vector3): void {
    this.vines.update(eye);
  }
}

/**
 * Vineyards along a generated world or landscape loop, as estates: a farmhouse by the road with
 * its lane, and behind it one block of parcels on the sunny slope, all rows running the same way
 * (down the estate's slope), a 4 m track between parcels. An estate stays on its house's bank: a
 * parcel the house would reach only across a river or lake is left out (Domen, 2026-12-16:
 * "more organized, each vineyard with a building, never across the river"). A big-vineyard
 * world (Vineyard Hills) has big estates often; elsewhere a small one now and then.
 */
export function planVineyards(site: Site, vines: Vineyards, towns: TownSpan[], cs: Countryside): void {
  const share = cs.vineyards ?? 0;
  if (share <= 0 || !LodInstances.has('vine_a')) return;
  const { route } = site;
  const rng = mulberry32(route.def.seed + 6143);
  const big = !!cs.bigVineyards;
  const limit = route.def.scenery.treeline - (big ? 250 : 400);
  let s = 200 + rng() * 300;
  while (s < route.length - 300) {
    const idx = Math.floor(s / ROUTE_DS);
    const skip = route.y[idx] > limit || route.hairpin[idx] || towns.some((t) => s > t.s0 - 120 && s < t.s1 + 120) || !!route.work?.[idx];
    if (skip || rng() > share) {
      s += 80;
      continue;
    }
    let laid = 0;
    for (const side of rng() < 0.5 ? ([1, -1] as const) : ([-1, 1] as const)) {
      laid = estate(site, vines, s, side, big, rng);
      if (laid) break;
    }
    s += laid ? laid + (big ? 200 : 700) + rng() * (big ? 350 : 1100) : 90;
  }
}

/**
 * One estate centred at `s` on `side`: the house first (at the estate's road end), then the
 * parcels. Returns the estate's length along the road, or 0 where it does not fit.
 */
function estate(site: Site, vines: Vineyards, s: number, side: 1 | -1, big: boolean, rng: () => number): number {
  const f = site.field;
  const ranks = big ? 2 + Math.floor(rng() * 2) : 1 + (rng() < 0.4 ? 1 : 0);
  const files = big ? 3 + Math.floor(rng() * 2) : 1 + Math.floor(rng() * 2);
  const depth = big ? 55 + rng() * 25 : 38 + rng() * 20;
  const width = big ? 55 + rng() * 25 : 38 + rng() * 20;
  const lat0 = EDGE + 6;
  const total = files * width + (files - 1) * TRACK;
  const sA = s - total / 2;
  if (sA < 40 || sA + total > site.route.length - 40) return 0;
  // The estate's slope: rows of every parcel run down it, so the whole estate reads as one.
  const mid = new Frame(site, s, side);
  const cLat = lat0 + (ranks * (depth + TRACK)) / 2;
  const dh = vines.downhill(mid.x(cLat, 0), mid.z(cLat, 0), 30);
  if (dh.slope < 0.04 || dh.slope > 0.32 || dh.dz < -0.35) return 0;
  // The house at the road end of the estate (before it, or after it if there is no room).
  let house: { x: number; z: number } | null = null;
  for (const hs of [sA - 13, sA + total + 13]) {
    const b = building('farmhouse', Math.floor(rng() * 4));
    const spot = site.put(b, hs, side, EDGE + 8, { bury: 1.3 });
    if (!spot) continue;
    gravelLane(site, hs, side, EDGE + 8);
    const p = site.at(hs, side * (EDGE + 14));
    house = { x: p.x, z: p.z };
    break;
  }
  if (!house) return 0;
  let planted = 0;
  for (let r = 0; r < ranks; r++) {
    const a = lat0 + r * (depth + TRACK);
    for (let k = 0; k < files; k++) {
      const ps = sA + k * (width + TRACK) + width / 2;
      const pf = new Frame(site, ps, side);
      const poly: [number, number][] = [
        [pf.x(a, -width / 2), pf.z(a, -width / 2)],
        [pf.x(a, width / 2), pf.z(a, width / 2)],
        [pf.x(a + depth, width / 2), pf.z(a + depth, width / 2)],
        [pf.x(a + depth, -width / 2), pf.z(a + depth, -width / 2)],
      ];
      const cx = pf.x(a + depth / 2, 0);
      const cz = pf.z(a + depth / 2, 0);
      // On the house's bank: no water between the house and the parcel, none in the parcel.
      if (wetBetween(f, house.x, house.z, cx, cz)) continue;
      let wet = false;
      let cliff = false;
      for (let u = 0; u <= 4 && !wet; u++) {
        for (let v = 0; v <= 4 && !wet; v++) {
          const x = pf.x(a + (depth * u) / 4, (v / 4 - 0.5) * width);
          const z = pf.z(a + (depth * u) / 4, (v / 4 - 0.5) * width);
          wet = f.overWater(x, z) || f.onLake(x, z);
          if (vines.downhill(x, z, 8).slope > 0.45) cliff = true;
        }
      }
      if (wet || cliff) continue;
      planted += vines.plant(poly, dh.dx, dh.dz);
    }
  }
  return planted ? total + 26 : 0;
}

/** Track between an estate's parcels, metres. */
const TRACK = 4;

/** Is there a river or lake on the straight line between two points? */
function wetBetween(f: Site['field'], x0: number, z0: number, x1: number, z1: number): boolean {
  const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 5));
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const z = z0 + ((z1 - z0) * i) / n;
    if (f.overWater(x, z) || f.onLake(x, z)) return true;
  }
  return false;
}
