import * as THREE from 'three';
import type { Countryside } from '../routes/countryside';
import { ROUTE_DS } from '../routes/route';
import { mulberry32 } from '../util/math';
import { LodInstances } from './lodInstances';
import type { TownSpan } from './scenery';
import { EDGE, type Site } from './site';

/**
 * Hayracks (kozolci, scripts/blender/hayrack.py): a double hayrack 8.9 x 4 m, three bays, hay on
 * the rungs, front +Z. In the meadows of the alpine farmland worlds, a few per 10 km, never in all
 * worlds; on real roads only where OpenStreetMap maps one (`building=hayrack`), at its mapped
 * place, turned and sized to its outline: a long single kozolec is several racks in a line.
 * Rules: docs/WORLD_OBJECTS.md → "Hayracks".
 */

/** The model's footprint (scripts/blender/CLAUDE.md). */
export const HAYRACK_LENGTH = 8.9;
export const HAYRACK_DEPTH = 4;

const _m = new THREE.Matrix4();

export class Hayracks {
  readonly racks = new LodInstances('hayracks', { near: 380, far: 2400, mat: 'matte', shadows: true, nearShadowsOnly: true });
  count = 0;
  /** Centre x, z and yaw of each rack placed. */
  readonly spots: number[] = [];

  constructor(readonly site: Site) {}

  /**
   * One kozolec at (x, z): its long axis along `yaw` (three.js yaw of the model's +X), `length`
   * long (several racks end to end when longer than one), `depth` deep. False where it would stand
   * on a road, water, a slope or anything built.
   */
  place(x: number, z: number, yaw: number, length = HAYRACK_LENGTH, depth = HAYRACK_DEPTH): boolean {
    if (!LodInstances.has('hayrack')) return false;
    const site = this.site;
    const f = site.field;
    const n = Math.max(1, Math.min(8, Math.round(length / HAYRACK_LENGTH)));
    const sx = Math.min(1.3, Math.max(0.75, length / (n * HAYRACK_LENGTH)));
    const sz = Math.min(1.15, Math.max(0.6, depth / HAYRACK_DEPTH));
    const total = n * HAYRACK_LENGTH * sx;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    // The model's +X in world x/z is (cos yaw, -sin yaw).
    const ax = c;
    const az = -s;
    let lo = Infinity;
    let hi = -Infinity;
    for (const a of [-0.5, 0, 0.5]) {
      for (const b of [-0.5, 0.5]) {
        const px = x + ax * a * total - az * b * depth;
        const pz = z + az * a * total + ax * b * depth;
        if (f.onLake(px, pz) || f.blocksProp(px, pz) || f.roadDistance(px, pz) < EDGE + 2.5) return false;
        const h = f.heightAt(px, pz);
        if (site.water !== null && h < site.water + 1.2) return false;
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
      }
    }
    if (hi - lo > 1.6) return false;
    if (!site.free(x, z, yaw, total + 1, depth + 1)) return false;
    this.racks.block(x, z);
    for (let k = 0; k < n; k++) {
      const off = (k - (n - 1) / 2) * HAYRACK_LENGTH * sx;
      const px = x + ax * off;
      const pz = z + az * off;
      // Footings are 0.25 m deep: seat the rack so its lowest corner is just bedded in.
      const y = Math.min(f.heightAt(px - ax * 4 * sx, pz - az * 4 * sx), f.heightAt(px + ax * 4 * sx, pz + az * 4 * sx), f.heightAt(px, pz)) + 0.05;
      _m.makeRotationY(yaw).scale(new THREE.Vector3(sx, 1, sz)).setPosition(px, y, pz);
      this.racks.add('hayrack', _m);
    }
    site.occupy(x, z, yaw, total + 1, depth + 1, 1.5);
    site.solid(x, z, yaw, total, depth, lo, 6.5);
    this.count++;
    this.spots.push(x, z, yaw);
    return true;
  }

  build(): THREE.Group {
    return this.racks.build();
  }

  update(eye: THREE.Vector3): void {
    this.racks.update(eye);
  }
}

/**
 * Hayracks in the meadows of a generated world or landscape loop: on even ground 14-70 m from the
 * road, the long side along the road or across it, now and then two side by side. Never in towns,
 * above the farmland or on a climb's bends.
 */
export function planHayracks(site: Site, racks: Hayracks, towns: TownSpan[], cs: Countryside): void {
  const per10 = cs.hayracks ?? 0;
  if (per10 <= 0) return;
  const { route } = site;
  const rng = mulberry32(route.def.seed + 8821);
  const want = Math.max(1, Math.round((route.length / 10000) * per10));
  const limit = route.def.scenery.treeline - 150;
  for (let t = 0; t < want * 30 && racks.count < want; t++) {
    const s = 300 + rng() * (route.length - 600);
    const idx = Math.floor(s / ROUTE_DS);
    if (route.y[idx] > limit || route.hairpin[idx] || Math.abs(route.grade[idx]) > 0.06) continue;
    if (towns.some((tw) => s > tw.s0 - 20 && s < tw.s1 + 20)) continue;
    const side = rng() < 0.5 ? 1 : -1;
    const lat = EDGE + 14 + rng() * 56;
    const p = site.at(s, side * lat);
    // Along the road, or square to it.
    const along = Math.atan2(-p.tz, p.tx);
    const yaw = along + (rng() < 0.6 ? 0 : Math.PI / 2) + (rng() - 0.5) * 0.15 + (rng() < 0.5 ? Math.PI : 0);
    if (!racks.place(p.x, p.z, yaw)) continue;
    if (rng() < 0.3) {
      // A second rack beside the first, 7 m behind it.
      const bx = Math.sin(yaw);
      const bz = Math.cos(yaw);
      racks.place(p.x + bx * 7, p.z + bz * 7, yaw);
    }
  }
}
