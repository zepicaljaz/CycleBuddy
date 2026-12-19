import * as THREE from 'three';
import type { Countryside } from '../routes/countryside';
import { nearWork, ROUTE_DS } from '../routes/route';
import { mulberry32 } from '../util/math';
import { LodInstances } from './lodInstances';
import { material } from './materials';
import { propAsset } from './propAssets';
import type { TownSpan } from './scenery';
import { EDGE, type Site } from './site';
import { ChunkBuilder } from './terrainChunk';

/**
 * Desert rock formations (scripts/blender/desert.py): arches, hoodoos, spires, pillars, mushroom
 * rocks, a window arch, rubble and patches of small stones. Desert worlds only. Each rock takes
 * the colour of the ground it stands on (the terrain's own `faceColor` over the model's average
 * colour), so it reads as the same stone weathered out of that ground and does not stand out.
 * One sandstone arch spans the road in a few of them. Rules: docs/WORLD_OBJECTS.md → "Desert rocks".
 */

/** Big formations: kept back from the road. Small ones may stand near the verge. */
const BIG = ['desert_arch', 'desert_hoodoo', 'desert_spire', 'desert_window'];
const SMALL = ['desert_pillar', 'desert_mushroom', 'desert_rubble', 'desert_stones', 'desert_stones', 'desert_rubble'];

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

/** Each model's average vertex colour and footprint radius, once. */
const looks = new Map<string, { avg: THREE.Color; r: number; h: number }>();

function look(name: string): { avg: THREE.Color; r: number; h: number } | null {
  const hit = looks.get(name);
  if (hit) return hit;
  const g = propAsset(name);
  if (!g) return null;
  const col = g.getAttribute('color');
  const avg = new THREE.Color(0, 0, 0);
  if (col) {
    for (let i = 0; i < col.count; i++) {
      avg.r += col.getX(i);
      avg.g += col.getY(i);
      avg.b += col.getZ(i);
    }
    avg.multiplyScalar(1 / Math.max(1, col.count));
  } else avg.setRGB(0.6, 0.45, 0.35);
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const out = { avg, r: Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2, h: b.max.y };
  looks.set(name, out);
  return out;
}

export class DesertRocks {
  readonly rocks = new LodInstances('desert-rocks', { near: 450, far: 3200, mat: 'matte', shadows: true, nearShadowsOnly: true });
  count = 0;
  private readonly tint: ChunkBuilder;
  private arch: { x: number; y: number; z: number; yaw: number } | null = null;
  readonly archGroup = new THREE.Group();

  constructor(readonly site: Site) {
    this.tint = new ChunkBuilder(site.field, site.route.def.seed);
  }

  /** The ground's colour at (x, z) over the model's own: the rock takes the ground's tone. */
  private groundTint(name: string, x: number, y: number, z: number): THREE.Color {
    const l = look(name)!;
    const g = this.tint.faceColor(x, y, z, 0.92, 1, 0.5);
    // A shade darker than the dust: the rock is the same stone, a little less sun-bleached.
    const k = 0.92;
    return _c.setRGB(
      Math.min(1.6, Math.max(0.45, (g[0] * k) / Math.max(0.05, l.avg.r))),
      Math.min(1.6, Math.max(0.45, (g[1] * k) / Math.max(0.05, l.avg.g))),
      Math.min(1.6, Math.max(0.45, (g[2] * k) / Math.max(0.05, l.avg.b))),
    );
  }

  /** One formation at (x, z), `scale` times its size. False where it does not fit. */
  place(name: string, x: number, z: number, yaw: number, scale: number, minRoad: number): boolean {
    const l = look(name);
    if (!l) return false;
    const site = this.site;
    const f = site.field;
    const r = l.r * scale;
    let lo = Infinity;
    let hi = -Infinity;
    for (let k = 0; k < 9; k++) {
      const a = (k / 8) * Math.PI * 2;
      const d = k === 8 ? 0 : r;
      const px = x + Math.cos(a) * d;
      const pz = z + Math.sin(a) * d;
      if (f.onLake(px, pz) || f.blocksProp(px, pz) || f.roadDistance(px, pz) < minRoad) return false;
      const h = f.heightAt(px, pz);
      if (site.water !== null && h < site.water + 1) return false;
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    // Bedded on its low side up to a third of its height; never hanging over a drop.
    if (hi - lo > Math.max(1.2, l.h * scale * 0.33)) return false;
    if (!site.free(x, z, yaw, r * 2, r * 2)) return false;
    const y = lo - 0.15;
    this.rocks.block(x, z);
    _q.setFromAxisAngle(UP, yaw);
    _m.compose(_p.set(x, y, z), _q, _s.set(scale, scale * (0.85 + ((x * 7.13 + z * 3.7) % 1 + 1) % 1 * 0.3), scale));
    this.rocks.add(name, _m, this.groundTint(name, x, (lo + hi) / 2, z));
    site.occupy(x, z, yaw, r * 2, r * 2, 1);
    if (l.h * scale > 2) site.solid(x, z, yaw, r * 1.6, r * 1.6, y, l.h * scale);
    this.count++;
    return true;
  }

  /**
   * The sandstone arch over the road: on a straight where the ground at both legs is about the
   * road's height (the legs stand on it, the road runs through 13 m clear between them).
   */
  placeRoadArch(towns: TownSpan[]): boolean {
    const site = this.site;
    const { route, field } = site;
    if (!LodInstances.has('desert_road_arch')) return false;
    const rng = mulberry32(route.def.seed + 4471);
    for (let t = 0; t < 160; t++) {
      const s = 800 + rng() * (route.length - 1600);
      const i = Math.floor(s / ROUTE_DS);
      const a = Math.max(0, i - 25);
      const b = Math.min(route.count - 1, i + 25);
      if (route.tx[a] * route.tx[b] + route.tz[a] * route.tz[b] < 0.985) continue;
      if (route.hairpin[i] || nearWork(route, i, 60) || (route.retraceOf && route.retraceOf[i] >= 0)) continue;
      if (towns.some((tw) => s > tw.s0 - 150 && s < tw.s1 + 150)) continue;
      if (route.climbs.some((c) => Math.abs(s - c.start) < 250 || Math.abs(s - c.end) < 250)) continue;
      const y = site.roadY(s);
      let ok = true;
      for (const side of [-1, 1]) {
        for (const lat of [8, 11, 14]) {
          for (const ds of [-2, 0, 2]) {
            const p = site.at(s + ds, side * lat);
            const g = field.heightAt(p.x, p.z);
            if (g < y - 0.4 || g > y + 5 || field.blocksProp(p.x, p.z) || field.onLake(p.x, p.z)) ok = false;
          }
        }
        const leg = site.at(s, side * 11);
        if (!site.free(leg.x, leg.z, 0, 7, 7)) ok = false;
      }
      if (!ok) continue;
      const c = site.at(s, 0);
      // The road runs along the model's Z: +Z onto the road's tangent.
      const yaw = Math.atan2(c.tx, c.tz);
      this.arch = { x: c.x, y: y - 0.25, z: c.z, yaw };
      for (const side of [-1, 1]) {
        const leg = site.at(s, side * 11);
        site.occupy(leg.x, leg.z, yaw, 8, 8, 2);
        site.solid(leg.x, leg.z, yaw, 6, 6, y - 1, 16);
      }
      return true;
    }
    return false;
  }

  build(): THREE.Group {
    const group = new THREE.Group();
    group.name = 'desert';
    group.add(this.rocks.build());
    if (this.arch) {
      const near = propAsset('desert_road_arch');
      const far = propAsset('desert_road_arch', true);
      const lod = new THREE.LOD();
      lod.name = 'desert-road-arch';
      // Its own colours turned to the ground's tone at its feet, like the other rocks.
      const t = look('desert_road_arch') ? this.groundTint('desert_road_arch', this.arch.x, this.arch.y, this.arch.z).clone() : null;
      for (const [src, d] of [[near, 0], [far, 600]] as const) {
        if (!src) continue;
        const g = src.clone();
        const col = g.getAttribute('color');
        if (t && col) {
          const c = new Float32Array(col.array as Float32Array);
          for (let i = 0; i < c.length; i += 3) {
            c[i] = Math.min(1, c[i] * t.r);
            c[i + 1] = Math.min(1, c[i + 1] * t.g);
            c[i + 2] = Math.min(1, c[i + 2] * t.b);
          }
          g.setAttribute('color', new THREE.BufferAttribute(c, 3));
        }
        const mesh = new THREE.Mesh(g, material('matte'));
        mesh.castShadow = d === 0;
        mesh.receiveShadow = true;
        lod.addLevel(mesh, d);
      }
      lod.position.set(this.arch.x, this.arch.y, this.arch.z);
      lod.rotation.y = this.arch.yaw;
      lod.updateMatrix();
      lod.matrixAutoUpdate = false;
      this.archGroup.add(lod);
      group.add(this.archGroup);
    }
    return group;
  }

  update(eye: THREE.Vector3): void {
    this.rocks.update(eye);
  }
}

/**
 * Rocks in loose groups over the desert: a few big formations well back from the road, smaller
 * pillars, rubble and stones nearer. About `desertRocks` × 5 groups a kilometre at 1.
 */
export function planDesertRocks(site: Site, rocks: DesertRocks, towns: TownSpan[], cs: Countryside): void {
  const density = cs.desertRocks ?? 0;
  if (density <= 0) return;
  const { route } = site;
  if (!LodInstances.has('desert_stones')) return;
  if (cs.roadArch) rocks.placeRoadArch(towns);
  const rng = mulberry32(route.def.seed + 6203);
  const groups = Math.round((route.length / 1000) * 5 * density);
  for (let g = 0; g < groups; g++) {
    const s = rng() * route.length;
    if (towns.some((tw) => s > tw.s0 - 40 && s < tw.s1 + 40)) continue;
    const side = rng() < 0.5 ? 1 : -1;
    const big = rng() < 0.35;
    const lat = big ? 60 + rng() * 520 : EDGE + 12 + rng() * 220;
    const c = site.at(s, side * lat);
    const n = big ? 1 + Math.floor(rng() * 2) : 2 + Math.floor(rng() * 4);
    for (let k = 0; k < n; k++) {
      const list = big && k === 0 ? BIG : SMALL;
      const name = list[Math.floor(rng() * list.length)];
      const spread = big ? 30 : 14;
      const x = c.x + (rng() - 0.5) * spread * 2;
      const z = c.z + (rng() - 0.5) * spread * 2;
      const scale = big ? 0.8 + rng() * 0.8 : 0.7 + rng() * 0.7;
      rocks.place(name, x, z, rng() * Math.PI * 2, scale, big ? 45 : EDGE + 8);
    }
  }
}
