import * as THREE from 'three';
import type { Route } from '../routes/route';
import type { MapPolygon } from '../routes/types';
import { placement } from './geometry';
import { signPost } from './props';
import { inSpan } from './retainingWalls';
import type { Site } from './site';
import { DECK_HALF, ROAD_HALF_WIDTH, type TerrainField } from './terrainField';
import { textTexture } from './textures';

const GRAVEL = 0x6e675c;
const ASPHALT = 0x676563;
const WATER = 0x3f8b86;
const TARMAC = 0x5f6063;
/** A paved platform's surface over the ground, metres, away from the road (its ground slopes with two roads). */
const PAVED_LIFT = 0.36;
/** Over this many metres from the asphalt a paved platform goes from the road's height to its own. */
const PAVED_EASE = 4;
/** A car park's edge this near a bridge's parapet runs along it, metres. */
const KERB = 2.2;
/** Longest triangle side on a gravel lot, metres. */
const LOT_EDGE = 3;

/**
 * Lake Jasna and the Vršič parking lots. The polygons are already in the road's
 * local metres (see scripts/real-track/build.mjs). Water is a finite mesh at the
 * lake's own level, not the valley-wide water plane.
 */
export function buildMappedPlaces(route: Route, field: TerrainField, site: Site | null): THREE.Group {
  const group = new THREE.Group();
  group.name = 'mapped-places';
  const places = route.def.track?.places;
  if (!places) return group;

  const waterMat = new THREE.MeshStandardMaterial({ color: WATER, roughness: 0.28, metalness: 0.02, side: THREE.DoubleSide });
  const gravel = new THREE.MeshStandardMaterial({
    color: route.def.scenery.fixes?.pavedLots ? ASPHALT : GRAVEL,
    roughness: 0.96,
    metalness: 0,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });

  const tarmac = gravel.clone();
  tarmac.color.setHex(TARMAC);

  for (const lake of places.lakes) {
    const geom = polygonGeometry(lake.x, lake.z, (x, z) => {
      const p = clearOfRoad(route, field, x, z, ROAD_HALF_WIDTH + 2);
      return { x: p.x, y: (lake.level ?? 0) + 0.08, z: p.z };
    });
    const mesh = new THREE.Mesh(geom, waterMat);
    mesh.name = lake.name;
    group.add(mesh);
  }

  for (const river of places.rivers ?? []) {
    // In pieces of 400 m, so the ones behind and far ahead are not drawn.
    for (let from = 0; from < river.x.length - 1; from += 40) {
      const to = Math.min(river.x.length - 1, from + 40);
      const pos: number[] = [];
      const index: number[] = [];
      for (let i = from; i <= to; i++) {
        const a = Math.max(0, i - 1), b = Math.min(river.x.length - 1, i + 1);
        const dx = river.x[b] - river.x[a], dz = river.z[b] - river.z[a];
        const len = Math.hypot(dx, dz) || 1;
        // A little past the channel's edge: the banks hide it.
        const half = river.w[i] / 2 + 1.2;
        for (const side of [1, -1]) pos.push(river.x[i] - (dz / len) * half * side, river.y[i], river.z[i] + (dx / len) * half * side);
        if (i > from) {
          const v = (i - from) * 2;
          index.push(v - 2, v - 1, v, v, v - 1, v + 1);
        }
      }
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geom.setIndex(index);
      geom.computeVertexNormals();
      geom.computeBoundingSphere();
      const mesh = new THREE.Mesh(geom, waterMat);
      mesh.name = 'river';
      group.add(mesh);
    }
  }

  if (places.monument) group.add(monument(route, field, site, places.monument));

  const paved = route.def.scenery.fixes?.pavedLots;
  const join = route.def.scenery.fixes?.joinLots;
  for (const mapped of places.lots) {
    const lot = field.infields ? toKerb(route, field, mapped) : mapped;
    // Cut into small triangles: a few big ones between the outline's corners let the ground
    // show through the gravel in green patches.
    const geom = lot.paved
      ? pavedPlatform(route, field, lot)
      : polygonGeometry(lot.x, lot.z, (x, z) => {
          const p = clearOfRoad(route, field, x, z, ROAD_HALF_WIDTH + 0.5);
          let y = field.heightAt(p.x, p.z) + 0.1;
          // Beside the road the drawn ground's triangles stand over a gravel edge laid on the true height.
          if (join && field.roadDistance(p.x, p.z) < ROAD_HALF_WIDTH + 9) {
            for (const [ox, oz] of [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) y = Math.max(y, field.groundMesh(p.x + ox, p.z + oz, 4).y + 0.05);
            const near = field.nearestRoad(p.x, p.z);
            if (near && field.roadDistance(p.x, p.z) < ROAD_HALF_WIDTH + 2) y = Math.min(y, route.y[near.i] - 0.02);
          }
          // Asphalt meets the road at its own height; the verge there dips, and grass came through.
          if (paved && field.roadDistance(p.x, p.z) < ROAD_HALF_WIDTH + 3) {
            const near = field.nearestRoad(p.x, p.z);
            if (near && Math.abs(route.y[near.i] - y) < 0.6) y = Math.max(y, route.y[near.i] + 0.06);
          }
          return { x: p.x, y, z: p.z };
        }, LOT_EDGE);
    const mesh = new THREE.Mesh(geom, lot.paved ? tarmac : gravel);
    mesh.name = lot.name;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (site) {
      parkCars(site, field, lot);
      parkingSign(site, route, field, lot);
    }
  }
  return group;
}

/** A car park inside a bend (SceneryDef.fixes.infields): its road side runs along the edge of the road, or the outside of the bridge's parapet. */
function toKerb(route: Route, field: TerrainField, lot: MapPolygon): MapPolygon {
  if (!lot.x.every((x, i) => field.infields!.has(x, lot.z[i]))) return lot;
  const x: number[] = [], z: number[] = [];
  const add = (px: number, pz: number) => {
    const near = field.nearestRoad(px, pz);
    if (near && near.d < DECK_HALF + KERB) {
      const dx = px - route.x[near.i], dz = pz - route.z[near.i], d = Math.hypot(dx, dz) || 1;
      px = route.x[near.i] + (dx / d) * DECK_HALF;
      pz = route.z[near.i] + (dz / d) * DECK_HALF;
    }
    x.push(px);
    z.push(pz);
  };
  for (let i = 0; i < lot.x.length; i++) {
    const j = (i + 1) % lot.x.length, n = Math.max(1, Math.ceil(Math.hypot(lot.x[j] - lot.x[i], lot.z[j] - lot.z[i]) / 2));
    for (let k = 0; k < n; k++) add(lot.x[i] + ((lot.x[j] - lot.x[i]) * k) / n, lot.z[i] + ((lot.z[j] - lot.z[i]) * k) / n);
  }
  return { ...lot, x, z };
}

/**
 * A rider's monument beside the road: a stone block with a standing slab, the name on it and a
 * steel cyclist on top, turned to face the road. It stands at its mapped place, or just past the
 * verge where that is closer to the asphalt.
 */
function monument(route: Route, field: TerrainField, site: Site | null, at: { x: number; z: number; plate: string }): THREE.Group {
  const p = clearOfRoad(route, field, at.x, at.z, ROAD_HALF_WIDTH + 3);
  const near = field.nearestRoad(p.x, p.z);
  const g = new THREE.Group();
  g.name = 'monument';
  g.position.set(p.x, field.heightAt(p.x, p.z) - 0.1, p.z);
  if (near) g.rotation.y = Math.atan2(route.x[near.i] - p.x, route.z[near.i] - p.z);
  const stone = new THREE.MeshStandardMaterial({ color: 0x8d8a82, roughness: 0.95, flatShading: true });
  const steel = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.55, metalness: 0.5, flatShading: true });
  const face = new THREE.MeshStandardMaterial({ map: textTexture([{ text: at.plate, size: 88, color: '#2a2722', weight: '800' }], '#b9b4a8', 512, 128), roughness: 0.8 });
  const add = (geom: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x: number, y: number, z = 0, roll = 0) => {
    const m = new THREE.Mesh(geom, mat);
    m.position.set(x, y, z);
    m.rotation.z = roll;
    m.castShadow = true;
    g.add(m);
  };
  add(new THREE.BoxGeometry(3.2, 0.5, 1.3), stone, 0, 0.25);
  add(new THREE.BoxGeometry(2.5, 1.5, 0.45), stone, 0, 1.25);
  add(new THREE.BoxGeometry(1.9, 0.48, 0.04), [stone, stone, stone, stone, face, stone], 0, 1.4, 0.24);
  // The cyclist: two wheels, a frame, legs, a crouched back and a head.
  for (const x of [-0.55, 0.55]) add(new THREE.TorusGeometry(0.36, 0.045, 5, 14), steel, x, 2.4);
  const bar = (x0: number, y0: number, x1: number, y1: number, t = 0.07) =>
    add(new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0), t, t), steel, (x0 + x1) / 2, (y0 + y1) / 2, 0, Math.atan2(y1 - y0, x1 - x0));
  bar(-0.55, 2.4, -0.05, 2.45);
  bar(-0.55, 2.4, -0.2, 2.9);
  bar(-0.05, 2.45, -0.2, 2.9);
  bar(-0.2, 2.9, 0.38, 2.9);
  bar(-0.05, 2.45, 0.38, 2.9);
  bar(0.38, 2.9, 0.55, 2.4);
  bar(-0.2, 2.95, 0.02, 2.7, 0.11);
  bar(0.02, 2.7, -0.05, 2.45, 0.1);
  bar(-0.2, 3.0, 0.22, 3.34, 0.2);
  bar(0.18, 3.3, 0.42, 2.98, 0.08);
  add(new THREE.IcosahedronGeometry(0.15, 0), steel, 0.36, 3.45);
  site?.occupy(p.x, p.z, g.rotation.y, 3.6, 2, 2.5);
  site?.solid(p.x, p.z, g.rotation.y, 3.2, 1.3, g.position.y, 3.6);
  return g;
}

/**
 * A tarmac platform the road runs across (Hautacam's summit): the outline reaches over the road,
 * and what lies on the road is left out, so the tarmac starts at the asphalt's edge at its height.
 */
function pavedPlatform(route: Route, field: TerrainField, lot: MapPolygon): THREE.BufferGeometry {
  const geom = polygonGeometry(lot.x, lot.z, (x, z) => {
    const p = clearOfRoad(route, field, x, z, ROAD_HALF_WIDTH + 0.02);
    const near = field.nearestRoad(p.x, p.z);
    const own = field.heightAt(p.x, p.z) + PAVED_LIFT;
    if (!near) return { x: p.x, y: own, z: p.z };
    const t = Math.min(1, Math.max(0, (near.d - ROAD_HALF_WIDTH) / PAVED_EASE));
    const edge = route.y[near.i] - 0.03;
    return { x: p.x, y: edge + (own - edge) * t, z: p.z };
  }, LOT_EDGE / 2);
  const at = geom.getAttribute('position');
  const index = geom.getIndex()!;
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const x = (at.getX(a) + at.getX(b) + at.getX(c)) / 3;
    const z = (at.getZ(a) + at.getZ(b) + at.getZ(c)) / 3;
    if (field.roadDistance(x, z) >= ROAD_HALF_WIDTH - 0.3) kept.push(a, b, c);
  }
  geom.setIndex(kept);
  geom.computeVertexNormals();
  return geom;
}

/** A filled outline, each corner put where `place` says. With `maxEdge` the inside is cut finer and placed too. */
function polygonGeometry(
  xs: number[],
  zs: number[],
  place: (x: number, z: number) => { x: number; y: number; z: number },
  maxEdge = Infinity,
): THREE.BufferGeometry {
  const ring = xs.map((x, i) => new THREE.Vector2(x, zs[i]));
  const faces = THREE.ShapeUtils.triangulateShape(ring, []);
  const pts = ring.map((p) => p.clone());
  const mids = new Map<string, number>();
  const mid = (a: number, b: number) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    let m = mids.get(key);
    if (m === undefined) {
      m = pts.push(pts[a].clone().lerp(pts[b], 0.5)) - 1;
      mids.set(key, m);
    }
    return m;
  };
  // Halve the longest edge until none is over maxEdge. Every edge over it gets split from both
  // sides at the same midpoint, so no cracks open.
  const index: number[] = [];
  const cut = (a: number, b: number, c: number): void => {
    const ab = pts[a].distanceToSquared(pts[b]);
    const bc = pts[b].distanceToSquared(pts[c]);
    const ca = pts[c].distanceToSquared(pts[a]);
    const longest = Math.max(ab, bc, ca);
    if (!(longest > maxEdge * maxEdge)) {
      index.push(a, b, c);
      return;
    }
    // Turn the triangle so its longest edge is a-b.
    const [p, q, r] = longest === ab ? [a, b, c] : longest === bc ? [b, c, a] : [c, a, b];
    const m = mid(p, q);
    cut(p, m, r);
    cut(m, q, r);
  };
  for (const [a, b, c] of faces) cut(a, b, c);
  const position: number[] = [];
  for (const p of pts) {
    const q = place(p.x, p.y);
    position.push(q.x, q.y, q.z);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geom.setIndex(index);
  geom.computeVertexNormals();
  geom.computeBoundingSphere();
  return geom;
}

/** Push a point that sits on the asphalt out to the verge, so a lot or lake does not cover the ride line. */
function clearOfRoad(route: Route, field: TerrainField, x: number, z: number, minDist: number): { x: number; z: number } {
  const near = field.nearestRoad(x, z);
  if (!near || near.d >= minDist) return { x, z };
  let dx = x - route.x[near.i];
  let dz = z - route.z[near.i];
  const len = Math.hypot(dx, dz);
  if (len < 0.2) {
    dx = route.tz[near.i];
    dz = -route.tx[near.i];
  } else {
    dx /= len;
    dz /= len;
  }
  return { x: route.x[near.i] + dx * minDist, z: route.z[near.i] + dz * minDist };
}

function pointInRing(x: number, z: number, xs: number[], zs: number[]): boolean {
  let inside = false;
  for (let i = 0, j = xs.length - 1; i < xs.length; j = i++) {
    if ((zs[i] > z) !== (zs[j] > z) && x < ((xs[j] - xs[i]) * (z - zs[i])) / (zs[j] - zs[i]) + xs[i]) inside = !inside;
  }
  return inside;
}

function parkCars(site: Site, field: TerrainField, lot: MapPolygon): void {
  const n = lot.x.length;
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < n; i++) {
    cx += lot.x[i];
    cz += lot.z[i];
  }
  cx /= n;
  cz /= n;
  let xx = 0;
  let zz = 0;
  let xz = 0;
  for (let i = 0; i < n; i++) {
    const dx = lot.x[i] - cx;
    const dz = lot.z[i] - cz;
    xx += dx * dx;
    zz += dz * dz;
    xz += dx * dz;
  }
  const ang = 0.5 * Math.atan2(2 * xz, xx - zz);
  const ax = Math.cos(ang);
  const az = Math.sin(ang);
  const bx = -az;
  const bz = ax;
  let a0 = Infinity;
  let a1 = -Infinity;
  let b0 = Infinity;
  let b1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const dx = lot.x[i] - cx;
    const dz = lot.z[i] - cz;
    const a = dx * ax + dz * az;
    const b = dx * bx + dz * bz;
    a0 = Math.min(a0, a);
    a1 = Math.max(a1, a);
    b0 = Math.min(b0, b);
    b1 = Math.max(b1, b);
  }
  const along = a1 - a0;
  const across = b1 - b0;
  const long = along >= across;
  const lx = long ? ax : bx;
  const lz = long ? az : bz;
  const wx = long ? bx : ax;
  const wz = long ? bz : az;
  const l0 = long ? a0 : b0;
  const l1 = long ? a1 : b1;
  const w0 = long ? b0 : a0;
  const w1 = long ? b1 : a1;
  const spanL = l1 - l0;
  const spanW = w1 - w0;
  const insetL = 3.2;
  const insetW = 2.2;
  if (spanL < insetL * 2 + 4 || spanW < insetW * 2 + 1.8) return;
  const rows = Math.min(4, Math.max(1, Math.floor((spanL - insetL * 2) / 5.6)));
  const cols = Math.min(4, Math.max(1, Math.floor((spanW - insetW * 2) / 2.7)));
  const setBack = field.scenery.fixes?.joinLots && field.roadDistance(cx, cz) > ROAD_HALF_WIDTH + 14;
  let placed = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const l = l0 + insetL + ((r + 0.5) * (spanL - insetL * 2)) / rows;
      const w = w0 + insetW + ((c + 0.5) * (spanW - insetW * 2)) / cols;
      const x = cx + lx * l + wx * w;
      const z = cz + lz * l + wz * w;
      if (!pointInRing(x, z, lot.x, lot.z)) continue;
      if (field.overWater(x, z)) continue;
      const face = (r + c) % 2 === 0 ? 1 : -1;
      // The whole car, not just its centre, has to stay off the asphalt.
      let onRoad = field.roadDistance(x, z) < ROAD_HALF_WIDTH + 3.2;
      for (let k = 0; k < 8 && !onRoad; k++) {
        const a = (k / 8) * Math.PI * 2;
        if (field.roadDistance(x + Math.cos(a) * 2.5, z + Math.sin(a) * 2.5) < ROAD_HALF_WIDTH + 0.6) onRoad = true;
      }
      if (onRoad) continue;
      // The way in from the road stays free.
      if (setBack && field.roadDistance(x, z) < ROAD_HALF_WIDTH + 12) continue;
      const yaw = Math.atan2(-(lz * face), lx * face);
      const ahead = field.heightAt(x + lx * face * 1.6, z + lz * face * 1.6);
      const behind = field.heightAt(x - lx * face * 1.6, z - lz * face * 1.6);
      const pitch = Math.atan((ahead - behind) / 3.2);
      site.car(x, field.heightAt(x, z) + (lot.paved ? PAVED_LIFT - 0.04 : 0.04), z, yaw, pitch);
      placed++;
      if (placed >= 8) return;
    }
  }
}

function parkingSign(site: Site, route: Route, field: TerrainField, lot: MapPolygon): void {
  let best = Infinity;
  let sx = lot.x[0];
  let sz = lot.z[0];
  for (let i = 0; i < lot.x.length; i++) {
    const d = field.roadDistance(lot.x[i], lot.z[i]);
    if (d < best) {
      best = d;
      sx = lot.x[i];
      sz = lot.z[i];
    }
  }
  let p = clearOfRoad(route, field, sx, sz, ROAD_HALF_WIDTH + 1.6);
  const by = field.nearestRoad(p.x, p.z);
  if (by) {
    const i = by.i;
    const side = (p.x - route.x[i]) * -route.tz[i] + (p.z - route.z[i]) * route.tx[i] < 0 ? -1 : 1;
    if (inSpan(route, field, route.def.scenery.fixes?.noSigns ?? [], p.x, p.z)) return;
    // An outline that reaches the centre line pushes the post along the road, not off it: square off it.
    if (field.roadDistance(p.x, p.z) < ROAD_HALF_WIDTH + 0.6) {
      const out = side * (ROAD_HALF_WIDTH + 1.6);
      p = { x: route.x[i] - route.tz[i] * out, z: route.z[i] + route.tx[i] * out };
    }
  }
  if (field.overWater(p.x, p.z) || field.roadDistance(p.x, p.z) < ROAD_HALF_WIDTH + 0.6) return;
  const near = field.nearestRoad(p.x, p.z);
  const y = field.heightAt(p.x, p.z);
  site.props.place(signPost(), placement(p.x, y, p.z));
  const face = new THREE.MeshStandardMaterial({
    map: textTexture([{ text: 'P', size: 180, color: '#ffffff', weight: '800' }], '#1e5c9a', 256, 256),
    roughness: 0.55,
  });
  const back = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.8 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.72, 0.06), [back, back, back, back, face, back]);
  board.position.set(p.x, y + 2.2, p.z);
  if (near) board.rotation.y = Math.atan2(route.x[near.i] - p.x, route.z[near.i] - p.z);
  board.castShadow = true;
  site.props.group.add(board);
}
