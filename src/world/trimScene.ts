import * as THREE from 'three';
import type { Route } from '../routes/route';
import { ROUTE_DS } from '../routes/route';
import type { RoadTrim } from './roadTrim';

/**
 * Moves drawn objects in to a narrower road (roadTrim.ts): every vertex of a mesh, the place of
 * every copy in an instanced one, a long thin copy (a rail, a stone block) by both its ends so a
 * row of them still meets in a bend.
 *
 * A group that fills its meshes later (detail levels, a wall's stones) says so with
 * `userData.trim`, a function given the map. `userData.fits` marks what is built for the narrower
 * road already.
 */

const at = { x: 0, z: 0 };
const v = new THREE.Vector3();
const m = new THREE.Matrix4();
const inv = new THREE.Matrix4();

/** How far the two ends of a long thin model lie from its origin, along which of its axes; null for any other shape. */
function beam(geom: THREE.BufferGeometry): { axis: 0 | 2; a: number; b: number } | null {
  if (!geom.boundingBox) geom.computeBoundingBox();
  const { min, max } = geom.boundingBox!;
  const lx = max.x - min.x, lz = max.z - min.z;
  if (lx > lz * 2.5) return { axis: 0, a: min.x, b: max.x };
  if (lz > lx * 2.5) return { axis: 2, a: min.z, b: max.z };
  return null;
}

/** One copy's matrix (16 numbers from `o`), in world coordinates. */
export function trimMatrix(trim: RoadTrim, e: number[] | Float32Array, o = 0, long: ReturnType<typeof beam> = null): boolean {
  const x = e[o + 12], z = e[o + 14];
  if (long) {
    const c = o + long.axis * 2;
    // The axis is column 0 (x) or column 2 (z).
    const ux = e[c], uz = e[c + 2];
    const size = Math.hypot(ux, uz) * (long.b - long.a);
    if (size > 0.8) {
      const moved = trim.move(x + ux * long.a, z + uz * long.a, at);
      const ax = at.x, az = at.z;
      if (!trim.move(x + ux * long.b, z + uz * long.b, at) && !moved) return false;
      const nx = (at.x - ax) / (long.b - long.a), nz = (at.z - az) / (long.b - long.a);
      const was = Math.hypot(ux, uz) || 1, now = Math.hypot(nx, nz) || 1;
      // The other level axis turns with it and keeps its size.
      const k = o + (2 - long.axis) * 2;
      const turnC = (ux * nx + uz * nz) / (was * now), turnS = (ux * nz - uz * nx) / (was * now);
      const kx = e[k], kz = e[k + 2];
      e[k] = kx * turnC - kz * turnS;
      e[k + 2] = kx * turnS + kz * turnC;
      e[c] = nx;
      e[c + 2] = nz;
      e[o + 12] = ax - nx * long.a;
      e[o + 14] = az - nz * long.a;
      return true;
    }
  }
  if (!trim.move(x, z, at)) return false;
  e[o + 12] = at.x;
  e[o + 14] = at.z;
  return true;
}

/** Moves everything under `root`, which stands in world coordinates. */
export function trimScene(trim: RoadTrim, root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const visit = (o: THREE.Object3D) => {
    if (o.userData.fits) return;
    const own = o.userData.trim as ((t: RoadTrim) => void) | undefined;
    if (own) own(trim);
    else if ((o as THREE.InstancedMesh).isInstancedMesh) copies(trim, o as THREE.InstancedMesh);
    else if ((o as THREE.Mesh).isMesh || (o as THREE.Line).isLine) vertices(trim, o as THREE.Mesh);
    for (const c of o.children) visit(c);
  };
  visit(root);
}

function copies(trim: RoadTrim, o: THREE.InstancedMesh): void {
  // Refilled as it moves (rotors, chairs): whoever fills it places it.
  if (o.instanceMatrix.usage === THREE.DynamicDrawUsage) return;
  const long = beam(o.geometry);
  inv.copy(o.matrixWorld).invert();
  let any = false;
  for (let i = 0; i < o.count; i++) {
    o.getMatrixAt(i, m);
    m.premultiply(o.matrixWorld);
    if (!trimMatrix(trim, m.elements as unknown as number[], 0, long)) continue;
    o.setMatrixAt(i, m.premultiply(inv));
    any = true;
  }
  if (!any) return;
  o.instanceMatrix.needsUpdate = true;
  if (o.boundingSphere) o.computeBoundingSphere();
}

function vertices(trim: RoadTrim, o: THREE.Mesh): void {
  const src = o.geometry.getAttribute('position') as THREE.BufferAttribute;
  if (!src) return;
  const e = o.matrixWorld.elements;
  // Most meshes only stand somewhere: no turning or scaling to undo.
  const plain = e[0] === 1 && e[5] === 1 && e[10] === 1 && e[1] === 0 && e[2] === 0 && e[4] === 0 && e[6] === 0 && e[8] === 0 && e[9] === 0;
  if (!plain) inv.copy(o.matrixWorld).invert();
  let to: Float32Array | null = null;
  for (let i = 0; i < src.count; i++) {
    v.set(src.getX(i), src.getY(i), src.getZ(i));
    if (plain) {
      v.x += e[12];
      v.z += e[14];
    } else v.applyMatrix4(o.matrixWorld);
    if (!trim.move(v.x, v.z, at)) continue;
    if (!to) {
      to = new Float32Array(src.count * 3);
      for (let k = 0; k < src.count; k++) {
        to[k * 3] = src.getX(k);
        to[k * 3 + 1] = src.getY(k);
        to[k * 3 + 2] = src.getZ(k);
      }
    }
    v.x = at.x;
    v.z = at.z;
    if (plain) {
      v.x -= e[12];
      v.z -= e[14];
    } else v.applyMatrix4(inv);
    to[i * 3] = v.x;
    to[i * 3 + 1] = v.y;
    to[i * 3 + 2] = v.z;
  }
  if (!to) return;
  // Another mesh may draw the same geometry somewhere else.
  const geom = o.geometry.clone();
  geom.setAttribute('position', new THREE.BufferAttribute(to, 3));
  if (geom.boundingSphere) geom.computeBoundingSphere();
  if (geom.boundingBox) geom.computeBoundingBox();
  o.geometry = geom;
}

/** A road's own structures, each moved with its own stretch of road. */
export function trimWorks(trim: RoadTrim, route: Route, group: THREE.Object3D): void {
  const maps = new Map<number, RoadTrim>();
  for (const o of group.children) {
    const k = o.userData.work as number;
    const w = route.works[k];
    if (!w) continue;
    let map = maps.get(k);
    if (!map) maps.set(k, (map = trim.only(Math.floor((w.from - 60) / ROUTE_DS), Math.ceil((w.to + 60) / ROUTE_DS))));
    o.updateMatrixWorld(true);
    trimScene(map, o);
  }
}
