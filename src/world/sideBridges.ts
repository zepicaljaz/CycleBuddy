import * as THREE from 'three';
import { merge, paint } from './geometry';
import type { SideRoadPlan } from './sideRoads';
import type { Site } from './site';

/**
 * The bridges on a real route's side roads (`SideRoad.bridge`): a concrete deck under the road's own
 * asphalt, a kerb and a steel railing on both sides, an abutment in each bank. The planner carries
 * the road straight from bank to bank and leaves the ground (and the river) under it alone.
 */

/** Beyond the asphalt: the kerb's inner face, and the deck's edge (outside the drawn shoulder and earth edge). */
const KERB_IN = 0.1, DECK_OUT = 1.25;
const KERB_UP = 0.2, DECK_DEEP = 1.25, RAIL = 1.1;
const CONCRETE = 0xb9b6ad, STEEL = 0x7e868b;

export function buildSideBridges(site: Site, plan: SideRoadPlan): number {
  let built = 0;
  for (const r of plan.roads) {
    if (!r.bridge) continue;
    const [k0, k1] = r.bridge;
    const inner = r.w / 2 + KERB_IN, outer = r.w / 2 + DECK_OUT;
    // Unit right of the road at a point.
    const right = (k: number): [number, number] => {
      const a = Math.max(0, k - 1), b = Math.min(r.pts.length / 2 - 1, k + 1);
      const dx = r.pts[b * 2] - r.pts[a * 2], dz = r.pts[b * 2 + 1] - r.pts[a * 2 + 1], l = Math.hypot(dx, dz) || 1;
      return [-dz / l, dx / l];
    };
    const at = (k: number, lat: number, up: number) => {
      const [nx, nz] = right(k);
      return new THREE.Vector3(r.pts[k * 2] + nx * lat, r.y[k] + up, r.pts[k * 2 + 1] + nz * lat);
    };
    // The deck's section from the right kerb round underneath to the left one; open where the asphalt lies.
    const section: [number, number][] = [
      [inner, -0.2], [inner, KERB_UP], [outer, KERB_UP], [outer, -DECK_DEEP],
      [-outer, -DECK_DEEP], [-outer, KERB_UP], [-inner, KERB_UP], [-inner, -0.2],
    ];
    const pos: number[] = [];
    const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
      for (const v of [a, b, c, a, c, d, c, b, a, d, c, a]) pos.push(v.x, v.y, v.z);
    };
    for (let k = k0; k < k1; k++) for (let i = 0; i + 1 < section.length; i++) {
      const [a, b] = [section[i], section[i + 1]];
      quad(at(k, ...a), at(k, ...b), at(k + 1, ...b), at(k + 1, ...a));
    }
    const deck = new THREE.BufferGeometry();
    deck.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    deck.computeVertexNormals();
    const stone = [deck], steel: THREE.BufferGeometry[] = [];
    // The abutments, from under the deck into the bank.
    for (const [k, into] of [[k0, 1], [k1, -1]]) {
      const c = at(k, 0, -0.3), [nx, nz] = right(k);
      const low = Math.min(...[-outer, 0, outer].map((w) => site.ground(c.x + nx * w, c.z + nz * w)), c.y - 2) - 2;
      // Its depth along the road, a little onto the bridge.
      const yaw = Math.atan2(nx, nz);
      stone.push(new THREE.BoxGeometry(2.4, c.y - low, outer * 2 + 0.3).translate(into * 0.6, (low - c.y) / 2, 0).rotateY(yaw).translate(c.x, c.y, c.z).toNonIndexed().deleteAttribute('uv'));
    }
    const beam = (a: THREE.Vector3, b: THREE.Vector3, t: number) => {
      const d = b.clone().sub(a);
      const g = new THREE.BoxGeometry(d.length() + t, t, t);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize()));
      steel.push(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2).toNonIndexed());
    };
    for (const lat of [-(outer - 0.2), outer - 0.2]) for (let k = k0; k < k1; k++) {
      const a = at(k, lat, KERB_UP), b = at(k + 1, lat, KERB_UP);
      for (const up of [0.4, 0.75, RAIL]) beam(a.clone().setY(a.y + up), b.clone().setY(b.y + up), up === RAIL ? 0.12 : 0.07);
      for (const t of k === k1 - 1 ? [0, 0.5, 1] : [0, 0.5]) {
        const p = a.clone().lerp(b, t);
        steel.push(new THREE.BoxGeometry(0.1, RAIL + 0.1, 0.1).translate(p.x, p.y + RAIL / 2, p.z).toNonIndexed());
      }
    }
    site.props.addWorld(paint(merge(stone), CONCRETE, { crease: 0, jitter: 0.02 }), 'matte');
    site.props.addWorld(paint(merge(steel), STEEL, { crease: 0 }), 'matte');
    built++;
  }
  return built;
}
