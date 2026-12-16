import * as THREE from 'three';
import type { Countryside } from '../routes/countryside';
import { ROUTE_DS } from '../routes/route';
import { mulberry32 } from '../util/math';
import { Builder, inPoly } from './fields';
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
 * Vineyards along a generated world or landscape loop: on the sunny slopes beside the road,
 * below the farmland's upper limit. A big-vineyard world (Vineyard Hills) covers whole hillsides
 * in parcels with a track between them; elsewhere a plot or two now and then.
 */
export function planVineyards(site: Site, vines: Vineyards, towns: TownSpan[], cs: Countryside): void {
  const share = cs.vineyards ?? 0;
  if (share <= 0 || !LodInstances.has('vine_a')) return;
  const { route } = site;
  const rng = mulberry32(route.def.seed + 6143);
  const big = !!cs.bigVineyards;
  const limit = route.def.scenery.treeline - (big ? 250 : 400);
  let s = 200 + rng() * 300;
  while (s < route.length - 200) {
    const idx = Math.floor(s / ROUTE_DS);
    const skip = route.y[idx] > limit || route.hairpin[idx] || towns.some((t) => s > t.s0 - 30 && s < t.s1 + 30) || !!route.work?.[idx];
    if (skip || rng() > share) {
      s += 80;
      continue;
    }
    let laid = false;
    for (const side of rng() < 0.5 ? [1, -1] as const : [-1, 1] as const) {
      // Parcels side by side up the hill; a big vineyard world has several ranks of them.
      const ranks = big ? 1 + Math.floor(rng() * 3) : 1;
      const files = big ? 2 + Math.floor(rng() * 3) : 1 + Math.floor(rng() * 2);
      let lat = EDGE + 5 + rng() * 10;
      for (let r = 0; r < ranks; r++) {
        const depth = big ? 50 + rng() * 70 : 30 + rng() * 40;
        let along = -((files - 1) / 2) * (big ? 70 : 50);
        for (let k = 0; k < files; k++) {
          const width = big ? 50 + rng() * 40 : 28 + rng() * 30;
          if (parcel(site, vines, s + along, side, lat, lat + depth, width)) laid = true;
          along += width + 4 + rng() * 3;
        }
        lat += depth + 5;
      }
      if (laid && !big) break;
    }
    s += laid ? (big ? 260 : 500) + rng() * (big ? 400 : 900) : 90;
  }
}

/** One parcel in the road's frame, rows down its slope, if the slope suits vines. */
function parcel(site: Site, vines: Vineyards, s: number, side: 1 | -1, lat0: number, lat1: number, along: number): boolean {
  if (s < 0 || s > site.route.length) return false;
  const f = new Frame(site, s, side);
  const cx = f.x((lat0 + lat1) / 2, 0);
  const cz = f.z((lat0 + lat1) / 2, 0);
  const dh = vines.downhill(cx, cz, 18);
  // Vines want a real slope that faces the sun: south (+z), east or west, never north; not too steep.
  if (dh.slope < 0.05 || dh.slope > 0.36 || dh.dz < -0.35) return false;
  const poly: [number, number][] = [
    [f.x(lat0, -along / 2), f.z(lat0, -along / 2)],
    [f.x(lat0, along / 2), f.z(lat0, along / 2)],
    [f.x(lat1, along / 2), f.z(lat1, along / 2)],
    [f.x(lat1, -along / 2), f.z(lat1, -along / 2)],
  ];
  // No vines on a cliff or in a gully inside the parcel either.
  for (const [x, z] of poly) {
    const d = vines.downhill(x, z, 8);
    if (d.slope > 0.5) return false;
  }
  return vines.plant(poly, dh.dx, dh.dz) > 0;
}
