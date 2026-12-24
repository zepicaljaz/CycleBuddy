import * as THREE from 'three';
import { prepare, type Prepared } from './batch';
import { paint, placement, v3 } from './geometry';
import type { Model } from './materials';
import type { Site } from './site';
import { ROAD_HALF_WIDTH } from './terrainField';

/**
 * The Chapelle Notre-Dame de Pène-Tailhade at Cadéac (`track.places.porch`): a small 16th-century
 * chapel whose porch spans the road. Shape from the culture ministry's record IA65000114 (schist
 * and limestone rubble with render, slate roofs, one nave with a round apse, a bell wall on the
 * west, a door on the south) and the old postcard with it: a square opening, not an arch, under a
 * slate roof with its ridge across the road, and the bell wall with its pointed cap between porch
 * and nave. Footprint from OpenStreetMap. The real passage is 3.8 m wide with traffic taking turns;
 * the game's road is one width everywhere, so the porch is widened to it and nothing else is.
 *
 * Local axes: +z along the road, +x the rider's left (the nave's side), y = 0 the asphalt.
 */

const RENDER = 0xcfc5b2;
const STONE = 0x8f887c;
const SLATE = 0x4b4f57;
const SLATE_DARK = 0x40444b;
const TIMBER = 0x5b4431;
const DOOR = 0x4a3322;
const GLASS = 0x232b34;

/** Half the opening: the road and a little more. */
const OPEN = ROAD_HALF_WIDTH + 0.5;
/** Underside of the beams over the road; the real one is signed 4.2 m. */
export const PORCH_CLEARANCE = 4.3;
const PIER = 0.9;
const HALF_LENGTH = 4.1;
const EAVES = 5;
const RIDGE = 8.1;
const NAVE = 9.5;
const NAVE_HALF = 3.7;
const NAVE_EAVES = 4.3;
const NAVE_RIDGE = 7.2;
/** Walls go down this far, so nothing floats where the ground falls to the river. */
const FOOT = 5;
/** The porch and chapel along the road, for what must stay clear of it. */
export const PORCH_REACH = HALF_LENGTH + 1.4;

type Geo = THREE.BufferGeometry;

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Geo =>
  new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

/** A pitched roof with its ridge along x, closed underneath and at both gables. */
function roof(x0: number, x1: number, half: number, eaves: number, ridge: number): Geo {
  const shape = new THREE.Shape([new THREE.Vector2(-half, eaves), new THREE.Vector2(half, eaves), new THREE.Vector2(0, ridge)]);
  // Extruded along +z, then turned so its length runs along x.
  return new THREE.ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x0, 0, 0);
}

let built: Prepared | null = null;

export function porchChapel(): Prepared {
  if (built) return built;
  const parts: Model = [];
  let seed = 3;
  const put = (g: Geo, mat: Model[number]['mat'], color: number, jitter = 0.03) => {
    parts.push({ geom: paint(g, color, { crease: 0, jitter, seed: seed++ }), mat });
  };
  const outer = OPEN + PIER;

  // The porch: a wall on each side of the road, the wall over each opening on a timber lintel.
  for (const k of [-1, 1]) {
    const [a, b] = k < 0 ? [-outer, -OPEN] : [OPEN, outer];
    put(box(a, b, -FOOT, EAVES, -HALF_LENGTH, HALF_LENGTH), 'matte', RENDER);
    put(box(a - 0.06, b + 0.06, -FOOT, 0.9, -HALF_LENGTH - 0.06, HALF_LENGTH + 0.06), 'rough', STONE, 0.08);
    const z = k * (HALF_LENGTH - 0.25);
    put(box(-OPEN, OPEN, PORCH_CLEARANCE + 0.3, EAVES, z - 0.25, z + 0.25), 'matte', RENDER);
  }
  for (const z of [-HALF_LENGTH + 0.22, -2, 0, 2, HALF_LENGTH - 0.22]) put(box(-OPEN, OPEN, PORCH_CLEARANCE, PORCH_CLEARANCE + 0.32, z - 0.17, z + 0.17), 'rough', TIMBER);
  put(box(-OPEN, OPEN, PORCH_CLEARANCE + 0.32, PORCH_CLEARANCE + 0.4, -HALF_LENGTH, HALF_LENGTH), 'rough', TIMBER);
  put(roof(-outer - 0.4, outer, HALF_LENGTH + 0.45, EAVES - 0.1, RIDGE), 'rough', SLATE, 0.09);

  // The nave, lower than the porch, with its round apse at the far end.
  const end = outer + NAVE;
  put(box(outer, end, -FOOT, NAVE_EAVES, -NAVE_HALF, NAVE_HALF), 'matte', RENDER);
  put(new THREE.CylinderGeometry(NAVE_HALF, NAVE_HALF, NAVE_EAVES + FOOT, 10, 1, true, 0, Math.PI).translate(end, (NAVE_EAVES - FOOT) / 2, 0), 'matte', RENDER);
  put(roof(outer, end, NAVE_HALF + 0.4, NAVE_EAVES - 0.1, NAVE_RIDGE), 'rough', SLATE, 0.09);
  put(new THREE.ConeGeometry(NAVE_HALF + 0.4, NAVE_RIDGE - NAVE_EAVES + 0.1, 10, 1, false, 0, Math.PI).translate(end, (NAVE_RIDGE + NAVE_EAVES - 0.1) / 2, 0), 'rough', SLATE_DARK, 0.09);
  // Door and two small windows on the south, two windows on the north.
  put(box(outer + 1.6, outer + 2.8, 0, 2.2, NAVE_HALF, NAVE_HALF + 0.06), 'rough', DOOR);
  put(box(outer + 1.45, outer + 2.95, 2.2, 2.45, NAVE_HALF, NAVE_HALF + 0.1), 'rough', STONE);
  for (const k of [-1, 1]) {
    for (const x of k > 0 ? [outer + 4.8, outer + 7.4] : [outer + 3, outer + 6.8]) {
      const z0 = k > 0 ? NAVE_HALF : -NAVE_HALF - 0.06;
      put(box(x, x + 0.6, 1.9, 3.2, z0, z0 + 0.06), 'gloss', GLASS, 0);
    }
  }

  // The bell wall between porch and nave: two piers, the bell in its opening, a pointed slate cap.
  const bx = outer;
  for (const k of [-1, 1]) {
    const z = k * 0.95;
    put(box(bx - 0.45, bx + 0.45, 4.5, 10.2, z - 0.4, z + 0.4), 'matte', RENDER);
  }
  put(box(bx - 0.45, bx + 0.45, 4.5, 8.7, -0.55, 0.55), 'matte', RENDER);
  put(box(bx - 0.45, bx + 0.45, 9.8, 10.2, -0.55, 0.55), 'matte', RENDER);
  put(new THREE.CylinderGeometry(0.14, 0.3, 0.55, 8).translate(bx, 9.35, 0), 'metal', 0x6d5a35, 0);
  put(new THREE.ConeGeometry(1.95, 2.3, 4).rotateY(Math.PI / 4).translate(bx, 11.35, 0), 'rough', SLATE_DARK, 0.06);

  return (built = prepare(parts));
}

/** Where the road's porch chapel stands: metres along the route, or null where the road has none. */
export function porchSpot(site: Site): { s: number; yaw: number } | null {
  const at = site.route.def.track?.places?.porch;
  if (!at) return null;
  const near = site.field.nearestRoad(at.x, at.z);
  if (!near || near.d > 12) return null;
  const s = near.i * (site.route.length / site.route.count);
  // The road bends a little inside the porch: square to the chord through its two ends.
  const a = site.at(s - HALF_LENGTH, 0);
  const b = site.at(s + HALF_LENGTH, 0);
  return { s, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
}

/**
 * Puts the chapel over the road and keeps houses, lamps and trees off it. Before the towns, so the
 * street is built around it. Returns the stretch of road whose pavement stops for it.
 */
export function placePorchChapel(site: Site): [number, number] | null {
  const spot = porchSpot(site);
  if (!spot) return null;
  const { s, yaw } = spot;
  const a = site.at(s - HALF_LENGTH, 0);
  const b = site.at(s + HALF_LENGTH, 0);
  const x = (a.x + b.x) / 2;
  const z = (a.z + b.z) / 2;
  const y = site.roadY(s);
  site.props.place(porchChapel(), placement(x, y, z, yaw));
  const c = Math.cos(yaw);
  const sn = Math.sin(yaw);
  const outer = OPEN + PIER;
  // Boxes in the model's frame: along x (across the road) by along z.
  const taken = (x0: number, x1: number, length: number, top: number) => {
    const mid = (x0 + x1) / 2;
    const px = x + c * mid;
    const pz = z - sn * mid;
    site.occupy(px, pz, yaw, x1 - x0, length, 1.5);
    site.solid(px, pz, yaw, x1 - x0, length, y - 1, top + 1);
  };
  taken(-outer, -OPEN, HALF_LENGTH * 2, EAVES);
  taken(OPEN, outer, HALF_LENGTH * 2, EAVES);
  taken(outer, outer + NAVE + NAVE_HALF, NAVE_HALF * 2, NAVE_RIDGE);
  return [s - PORCH_REACH, s + PORCH_REACH];
}

/** Farthest the road's centre strays from the porch's own axis inside it, metres (for the test). */
export function porchDrift(site: Site): number {
  const spot = porchSpot(site)!;
  const a = site.at(spot.s - HALF_LENGTH, 0);
  const n = v3(Math.cos(spot.yaw), 0, -Math.sin(spot.yaw));
  let worst = 0;
  for (let d = -HALF_LENGTH; d <= HALF_LENGTH; d += 1) {
    const p = site.at(spot.s + d, 0);
    worst = Math.max(worst, Math.abs((p.x - a.x) * n.x + (p.z - a.z) * n.z));
  }
  return worst;
}
