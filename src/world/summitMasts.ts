import * as THREE from 'three';
import type { Route } from '../routes/route';
import { prepare, type Prepared } from './batch';
import { merge, paint, placement } from './geometry';
import { material, type Model } from './materials';
import type { TerrainField } from './terrainField';

/**
 * Lattice radio masts where a road's map has them (`track.places.masts`, the two on the
 * Gamoniteiro's summit): four tapering legs with braces, red and white bands, a few dishes
 * and the equipment cabin at the foot. Low poly, one model for every mast.
 * The height is the game's own: OpenStreetMap gives the position only.
 */

const WHITE = 0xf1efe9;
const RED = 0xc93a48;
const STEEL = 0x8e949c;
const CONCRETE = 0xcfcbc3;
const ROOF = 0x6f5a50;

const HEIGHT = 34;
const FOOT = 2.6;
const TOP = 0.7;
const BAYS = 8;
/** A mast stands no nearer the road's centre than this. */
const CLEAR = 11;

type Geo = THREE.BufferGeometry;

/** A thin four-sided bar from one point to another. */
function bar(a: THREE.Vector3, b: THREE.Vector3, r: number): Geo {
  const along = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.CylinderGeometry(r, r, along.length(), 4, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

const corner = (k: number, y: number): THREE.Vector3 => {
  const half = FOOT + (TOP - FOOT) * (y / HEIGHT);
  return new THREE.Vector3(k === 0 || k === 3 ? -half : half, y, k < 2 ? -half : half);
};

let built: Prepared | null = null;

export function summitMast(): Prepared {
  if (built) return built;
  const parts: Model = [];
  let seed = 11;
  const put = (g: Geo, mat: Model[number]['mat'], color: number) => {
    parts.push({ geom: paint(g, color, { crease: 0, jitter: 0.015, seed: seed++ }), mat });
  };
  for (let bay = 0; bay < BAYS; bay++) {
    const y0 = (HEIGHT * bay) / BAYS;
    const y1 = (HEIGHT * (bay + 1)) / BAYS;
    const bars: Geo[] = [];
    for (let k = 0; k < 4; k++) {
      const next = (k + 1) % 4;
      bars.push(bar(corner(k, y0), corner(k, y1), 0.13));
      bars.push(bar(corner(k, y1), corner(next, y1), 0.07));
      bars.push(bar(corner(k, y0), corner(next, y1), 0.06));
    }
    put(merge(bars), 'paint', bay % 2 ? WHITE : RED);
  }
  put(new THREE.CylinderGeometry(0.1, 0.1, 5, 6).translate(0, HEIGHT + 2.5, 0), 'paint', WHITE);
  for (const [y, turn] of [[HEIGHT * 0.62, 0.3], [HEIGHT * 0.74, 2.4], [HEIGHT * 0.86, 4.4]] as const) {
    const out = FOOT + (TOP - FOOT) * (y / HEIGHT) + 0.35;
    const dish = new THREE.CylinderGeometry(0.85, 0.85, 0.35, 10).rotateX(Math.PI / 2).translate(0, y, out);
    put(dish.rotateY(turn), 'matte', WHITE);
  }
  put(new THREE.BoxGeometry(6.2, 3, 4).translate(6.4, 1.2, 0), 'matte', CONCRETE);
  put(new THREE.BoxGeometry(6.6, 0.3, 4.4).translate(6.4, 2.85, 0), 'matte', ROOF);
  // Pads below the ground, so nothing floats on the slope.
  put(new THREE.BoxGeometry(6.4, 6, 6.4).translate(0, -3, 0), 'rough', STEEL);
  put(new THREE.BoxGeometry(6.6, 5, 4.4).translate(6.4, -2.6, 0), 'rough', CONCRETE);
  built = prepare(parts);
  return built;
}

/** Stands the masts at their mapped spots, moved straight away from the road where that is on it. */
export function summitMastGroup(route: Route, field: TerrainField): THREE.Group | null {
  const masts = route.def.track?.places?.masts;
  if (!masts?.length) return null;
  const group = new THREE.Group();
  group.name = 'summit-masts';
  for (const m of masts) {
    let { x, z } = m;
    let near = field.nearestRoad(x, z);
    let yaw = 0;
    if (near) {
      let dx = x - route.x[near.i];
      let dz = z - route.z[near.i];
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      for (let n = 0; n < 12 && near && near.d < CLEAR; n++) {
        x += dx * 2;
        z += dz * 2;
        near = field.nearestRoad(x, z);
      }
      // The cabin (local +x) stands on the side away from the road.
      yaw = Math.atan2(-dz, dx);
    }
    const at = placement(x, field.heightAt(x, z), z, yaw);
    for (const g of summitMast().groups) {
      const geom = g.geom.clone();
      geom.applyMatrix4(at);
      const mesh = new THREE.Mesh(geom, material(g.mat));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  return group;
}
