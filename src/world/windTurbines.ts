import * as THREE from 'three';
import type { Countryside } from '../routes/countryside';
import { ROUTE_DS } from '../routes/route';
import { mulberry32 } from '../util/math';
import { LodInstances } from './lodInstances';
import { material } from './materials';
import { propAsset, WIND_TURBINE_HUB, WIND_TURBINE_SPIN } from './propAssets';
import type { Site } from './site';

/**
 * Wind turbines (scripts/blender/turbine.py): a 40 m tower and a rotor that turns slowly, about
 * 10 rpm, all of a group facing the same wind. In a few worlds only, as one group on the highest
 * open ground near the road (a ridge, a plateau, the moor), 250-350 m apart; on a real road only
 * where OpenStreetMap maps them (`generator:source=wind`). Rules: docs/WORLD_OBJECTS.md →
 * "Wind turbines".
 */

/** Rotors turn while the camera is within this distance (they are seen from far). */
const SPIN_RANGE = 6000;
/** Turbines stand at least this far from the road: a blade is 22 m long. */
export const TURBINE_CLEAR = 120;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _qs = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _z = new THREE.Vector3(0, 0, 1);
const _y = new THREE.Vector3(0, 1, 0);

export class WindTurbines {
  readonly towers = new LodInstances('wind-turbines', { near: 700, far: 9000, mat: 'matte', shadows: true, nearShadowsOnly: true });
  readonly group = new THREE.Group();
  /** x, y, z of each hub, yaw of each turbine, start angle. */
  private hubs: number[] = [];
  private rotors: THREE.InstancedMesh[] = [];
  private angle = 0;

  constructor(readonly site: Site) {
    this.group.name = 'wind-turbines';
  }

  get count(): number {
    return this.hubs.length / 5;
  }

  /** Can a turbine stand at (x, z)? */
  standable(x: number, z: number, clear = TURBINE_CLEAR): boolean {
    const f = this.site.field;
    if (f.onLake(x, z) || f.blocksProp(x, z) || f.overWater(x, z)) return false;
    if (f.roadDistance(x, z) < clear) return false;
    if (this.site.water !== null && f.heightAt(x, z) < this.site.water + 2) return false;
    // A level pad: no turbine on a cliff edge.
    const y = f.heightAt(x, z);
    for (const [dx, dz] of [[8, 0], [-8, 0], [0, 8], [0, -8]]) if (Math.abs(f.heightAt(x + dx, z + dz) - y) > 3.2) return false;
    return this.site.free(x, z, 0, 14, 14);
  }

  /** A turbine at (x, z), its rotor facing the wind from `wind` (the direction the wind comes from, radians from +x toward +z). */
  add(x: number, z: number, wind: number): void {
    if (!LodInstances.has('wind_turbine')) return;
    const site = this.site;
    const y = site.field.heightAt(x, z) - 0.2;
    // The rotor side is the model's +Z: turn it to face where the wind comes from.
    const yaw = Math.atan2(Math.cos(wind), Math.sin(wind));
    this.towers.block(x, z);
    _m.makeRotationY(yaw).setPosition(x, y, z);
    this.towers.add('wind_turbine', _m);
    _p.copy(WIND_TURBINE_HUB).applyAxisAngle(_y, yaw);
    this.hubs.push(x + _p.x, y + _p.y, z + _p.z, yaw, this.hubs.length * 0.7);
    site.occupy(x, z, yaw, 14, 14, 3);
    site.solid(x, z, yaw, 7, 7, y, 46);
    site.props.clearing(x, z, 30);
  }

  build(): THREE.Group {
    this.group.add(this.towers.build());
    const n = this.count;
    if (!n) return this.group;
    // Rotors: one instanced mesh per level, every rotor in it, turned each frame.
    for (const far of [false, true]) {
      const g = propAsset('wind_turbine_rotor', far);
      if (!g) continue;
      const mesh = new THREE.InstancedMesh(g, material('matte'), n);
      mesh.name = far ? 'wind-rotors:far' : 'wind-rotors';
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = !far;
      mesh.visible = false;
      this.rotors.push(mesh);
      this.group.add(mesh);
    }
    return this.group;
  }

  update(dt: number, eye: THREE.Vector3): void {
    this.towers.update(eye);
    if (!this.rotors.length) return;
    this.angle = (this.angle + dt * WIND_TURBINE_SPIN) % (Math.PI * 2);
    const H = this.hubs;
    const near = this.rotors[0];
    const far = this.rotors[1] ?? null;
    let nn = 0;
    let nf = 0;
    for (let i = 0; i < H.length; i += 5) {
      const dx = H[i] - eye.x;
      const dz = H[i + 2] - eye.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > SPIN_RANGE * SPIN_RANGE * 1.5) continue;
      _q.setFromAxisAngle(_y, H[i + 3]);
      _qs.setFromAxisAngle(_z, this.angle + H[i + 4]);
      _q.multiply(_qs);
      _p.set(H[i], H[i + 1], H[i + 2]);
      _m.compose(_p, _q, _s);
      if (d2 < 700 * 700 || !far) near.setMatrixAt(nn++, _m);
      else far.setMatrixAt(nf++, _m);
    }
    near.count = nn;
    near.visible = nn > 0;
    near.instanceMatrix.needsUpdate = nn > 0;
    if (far) {
      far.count = nf;
      far.visible = nf > 0;
      far.instanceMatrix.needsUpdate = nf > 0;
    }
  }
}

/**
 * One group of turbines on a rise 160-520 m from the road, where the rider sees them well (Domen,
 * 2026-12-16: on far hills they were barely visible): the best of a hundred candidate spots by
 * how much it stands above its surroundings, then turbines along the rise (square to the wind),
 * 260-340 m apart, each on its own level pad, none further than 750 m from the road.
 */
export function planWindFarm(site: Site, farm: WindTurbines, cs: Countryside): void {
  const want = cs.windTurbines ?? 0;
  if (want <= 0) return;
  const { route, field } = site;
  const rng = mulberry32(route.def.seed + 3319);
  // The prevailing wind: from the west, give or take.
  const wind = Math.PI + (rng() - 0.5) * 0.8;
  let best: { x: number; z: number; score: number } | null = null;
  for (let t = 0; t < 120; t++) {
    const s = rng() * route.length;
    const idx = Math.floor(s / ROUTE_DS) % route.count;
    const side = rng() < 0.5 ? 1 : -1;
    const p = site.at(s, side * (160 + rng() * 360));
    if (!farm.standable(p.x, p.z, 160)) continue;
    // High above the road and above its own surroundings: a crest, not a hollow.
    const y = field.heightAt(p.x, p.z);
    let around = 0;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      around += field.heightAt(p.x + Math.cos(a) * 140, p.z + Math.sin(a) * 140);
    }
    // A rise in view, not a summit far off: height over the road counts a little, and only up to 120 m.
    const score = y - around / 8 + Math.min(120, y - route.y[idx]) * 0.1;
    if (y > route.def.scenery.snowline - 200) continue;
    if (!best || score > best.score) best = { x: p.x, z: p.z, score };
  }
  if (!best) return;
  // Along the crest: square to the wind, both ways from the best spot.
  const along = wind + Math.PI / 2;
  const spots: [number, number][] = [[best.x, best.z]];
  for (const dir of [1, -1]) {
    let cx = best.x;
    let cz = best.z;
    for (let k = 0; k < want && spots.length < want; k++) {
      const gap = 260 + rng() * 80;
      let ok = false;
      // Slide a little up or down the slope to stay on the crest.
      for (const off of [0, 40, -40, 80, -80]) {
        const nx = cx + Math.cos(along) * gap * dir + Math.cos(wind) * off;
        const nz = cz + Math.sin(along) * gap * dir + Math.sin(wind) * off;
        if (!farm.standable(nx, nz, 160) || field.roadDistance(nx, nz) > 750) continue;
        if (field.heightAt(nx, nz) < field.heightAt(best.x, best.z) - 70) continue;
        spots.push([nx, nz]);
        cx = nx;
        cz = nz;
        ok = true;
        break;
      }
      if (!ok) break;
    }
  }
  for (const [x, z] of spots) farm.add(x, z, wind + (rng() - 0.5) * 0.08);
}
