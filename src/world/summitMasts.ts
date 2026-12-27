import * as THREE from 'three';
import type { Route } from '../routes/route';
import { prepare, type Prepared } from './batch';
import { merge, paint, placement } from './geometry';
import { material, type Model } from './materials';
import type { TerrainField } from './terrainField';

/**
 * Lattice radio masts where a road's map has them (`track.places.masts`, the two on the
 * Gamoniteiro's summit), modelled on a photo of that summit (Domen's brother, 2026-12-22):
 * the tall one in red and white bands with two big dishes low down and four tiers of red drums
 * at the top, the short one carrying a striped tube, and a long white station building.
 * Low poly. Heights are read off the photo: OpenStreetMap gives the positions only.
 */

const WHITE = 0xf1efe9;
const RED = 0xc93a48;
const DRUM = 0xb0313c;
const STEEL = 0x8e949c;
const CONCRETE = 0xcfcbc3;
const WALL = 0xe9e7e0;
const ROOF = 0x9aa0a6;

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

/** A square lattice tower's half width at height y, straight between the given (y, half) points. */
type Taper = readonly (readonly [number, number])[];

function halfAt(taper: Taper, y: number): number {
  for (let k = 1; k < taper.length; k++) {
    const [y0, h0] = taper[k - 1];
    const [y1, h1] = taper[k];
    if (y <= y1) return h0 + ((h1 - h0) * (y - y0)) / (y1 - y0);
  }
  return taper[taper.length - 1][1];
}

const corner = (taper: Taper, k: number, y: number): THREE.Vector3 => {
  const half = halfAt(taper, y);
  return new THREE.Vector3(k === 0 || k === 3 ? -half : half, y, k < 2 ? -half : half);
};

type Put = (g: Geo, mat: Model[number]['mat'], color: number) => void;

/** The lattice, in painted bands [from, to, colour], each a few braced bays about `bay` high. */
function lattice(put: Put, taper: Taper, bands: readonly (readonly [number, number, number])[], bay: number): void {
  for (const [from, to, color] of bands) {
    const n = Math.max(1, Math.round((to - from) / bay));
    const bars: Geo[] = [];
    for (let b = 0; b < n; b++) {
      const y0 = from + ((to - from) * b) / n;
      const y1 = from + ((to - from) * (b + 1)) / n;
      for (let k = 0; k < 4; k++) {
        const next = (k + 1) % 4;
        bars.push(bar(corner(taper, k, y0), corner(taper, k, y1), 0.12));
        bars.push(bar(corner(taper, k, y1), corner(taper, next, y1), 0.06));
        bars.push(bar(corner(taper, k, y0), corner(taper, next, y1), 0.05));
      }
    }
    put(merge(bars), 'paint', color);
  }
}

/** A round white dish facing local -x (the road's side), turned `turn` round the mast. */
function dish(put: Put, radius: number, y: number, out: number, z: number, turn = 0): void {
  const g = new THREE.CylinderGeometry(radius, radius, radius * 0.45, 14).rotateZ(Math.PI / 2).translate(-out, y, z);
  put(g.rotateY(turn), 'matte', WHITE);
}

const platform = (put: Put, y: number, half: number) => put(new THREE.BoxGeometry(half * 2, 0.22, half * 2).translate(0, y, 0), 'paint', STEEL);

/** The pad under a tower, down into the ground so nothing floats on the slope. */
const pad = (put: Put, half: number) => put(new THREE.BoxGeometry(half * 2, 6, half * 2).translate(0, -2.8, 0), 'rough', CONCRETE);

/** The tall mast, 37 m of lattice with a rod on top. */
function tallMast(put: Put): void {
  const taper: Taper = [[0, 3], [14.3, 1.6], [22, 0.9], [37, 0.7]];
  lattice(put, taper, [[0, 4.9, RED], [4.9, 9.2, WHITE], [9.2, 14.3, RED], [14.3, 19.8, WHITE], [19.8, 25, RED], [25, 28.6, WHITE], [28.6, 37, RED]], 2.4);
  platform(put, 9.2, 2.7);
  platform(put, 14.3, 2.3);
  dish(put, 2.1, 6.6, halfAt(taper, 6.6) + 0.5, -0.4);
  dish(put, 1.55, 11.7, halfAt(taper, 11.7) + 0.45, 0.2);
  // Small dishes up one side, and two panel antennas above them.
  for (const y of [15.2, 16.6, 18]) dish(put, 0.38, y, halfAt(taper, y) + 0.1, 1.3);
  for (const z of [-1.5, 1.5]) put(new THREE.BoxGeometry(0.25, 2, 0.35).translate(-0.3, 16.4, z), 'matte', WHITE);
  // Four tiers of red drums at the top, a pair on each: one out to the side, one half turned to the front.
  for (const y of [29.4, 31.7, 34, 36.3]) {
    for (const [turn, lift] of [[Math.PI / 2, 0], [-Math.PI / 5, 0.45]] as const) {
      const drum = new THREE.CylinderGeometry(0.55, 0.55, 1.5, 10).rotateZ(Math.PI / 2).translate(-(halfAt(taper, y) + 0.85), y + lift, 0);
      put(drum.rotateY(turn), 'paint', DRUM);
    }
  }
  put(new THREE.CylinderGeometry(0.07, 0.07, 3.4, 6).translate(0, 38.6, 0), 'paint', STEEL);
  pad(put, 3.3);
}

/** The short mast: 17 m of lattice and a red and white tube standing out of its head. */
function shortMast(put: Put): void {
  const taper: Taper = [[0, 2], [17.3, 1.25]];
  lattice(put, taper, [[0, 4, RED], [4, 8.6, WHITE], [8.6, 13, RED], [13, 17.3, WHITE]], 2.2);
  platform(put, 10, 1.9);
  put(new THREE.CylinderGeometry(1.1, 1.75, 0.7, 4).rotateY(Math.PI / 4).translate(0, 17.6, 0), 'paint', RED);
  // The tube's stripes, red at the top, from inside the lattice to its tip.
  const stripe = 1.55;
  for (let k = 0; k < 9; k++) {
    const y = 26.6 - stripe * (k + 0.5);
    put(new THREE.CylinderGeometry(0.62, 0.62, stripe, 10).translate(0, y, 0), 'paint', k % 2 ? WHITE : RED);
  }
  put(new THREE.SphereGeometry(0.62, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 26.6, 0), 'paint', RED);
  dish(put, 0.85, 9.6, halfAt(taper, 9.6) + 0.35, 0.3);
  for (const y of [11.4, 12.6, 13.8, 15]) dish(put, 0.4, y, halfAt(taper, y) + 0.2, -0.9);
  pad(put, 2.3);
}

/** The station building beside the tall mast: long, white, a shallow grey roof. */
function station(put: Put): void {
  put(new THREE.BoxGeometry(6, 3.6, 13).translate(9, 1.6, 0), 'matte', WALL);
  put(new THREE.BoxGeometry(6.5, 0.35, 13.5).translate(9, 3.55, 0), 'matte', ROOF);
  put(new THREE.BoxGeometry(0.1, 2.1, 1.4).translate(5.97, 1.05, -3), 'matte', STEEL);
  put(new THREE.BoxGeometry(6.4, 5, 13.4).translate(9, -2.6, 0), 'rough', CONCRETE);
}

const built: (Prepared | null)[] = [null, null];

/** 0 the tall mast with the station building, 1 the short one. */
export function summitMast(kind: 0 | 1 = 0): Prepared {
  const have = built[kind];
  if (have) return have;
  const parts: Model = [];
  let seed = 11;
  const put: Put = (g, mat, color) => {
    parts.push({ geom: paint(g, color, { crease: 0, jitter: 0.015, seed: seed++ }), mat });
  };
  if (kind === 0) {
    tallMast(put);
    station(put);
  } else shortMast(put);
  return (built[kind] = prepare(parts));
}

/** Stands the masts at their mapped spots, moved straight away from the road where that is on it. */
export function summitMastGroup(route: Route, field: TerrainField): THREE.Group | null {
  const masts = route.def.track?.places?.masts;
  if (!masts?.length) return null;
  const group = new THREE.Group();
  group.name = 'summit-masts';
  // The tall one is the mast that stands nearer the road: the one the rider passes under.
  const off = masts.map((m) => field.nearestRoad(m.x, m.z)?.d ?? Infinity);
  const tall = off.indexOf(Math.min(...off));
  for (const [k, m] of masts.entries()) {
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
      // The building (local +x) stands on the side away from the road.
      yaw = Math.atan2(-dz, dx);
    }
    const at = placement(x, field.heightAt(x, z), z, yaw);
    for (const g of summitMast(k === tall ? 0 : 1).groups) {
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
