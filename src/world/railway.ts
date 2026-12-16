import * as THREE from 'three';
import type { Countryside } from '../routes/countryside';
import type { RealObjects } from '../routes/real/objects';
import { ROUTE_DS } from '../routes/route';
import { mulberry32 } from '../util/math';
import { material } from './materials';
import { propAsset } from './propAssets';
import type { Junction } from './scenery';
import type { Site } from './site';
import { ROAD_HALF_WIDTH } from './terrainField';
import { RAIL_TOP, TRACK_PIECE, TRAIN_CARS, COUPLING_GAP, TrackLine, bendTrackPiece, type CarKind, type TrackPose } from './trainMotion';

/**
 * A railway with a train now and then (models: scripts/blender/railway.py, motion: trainMotion.ts).
 *
 * Generated worlds that list `railway` get one line: it runs beside a flat stretch of the road,
 * 50-90 m off, then bends away and runs on until it is out of sight (2.6 km from the road) or into
 * a hill through a tunnel portal. Its profile is the ground smoothed to at most 2.5 %: where that
 * runs more than 5 m over the ground it is a bridge (deck and piers), more than 9 m under it a
 * tunnel. Real roads get the railways OpenStreetMap maps within 2.5 km, with their own bridges and
 * tunnels. The ground under the track is levelled like a side road's (`TerrainField.setSideRoads`,
 * same record format, handed to the workers with the side roads), and the corridor is kept free of
 * buildings and trees. A train (locomotive and 3-6 coaches) passes the rider every few minutes
 * while the rider is within a kilometre of the line, never two at once.
 * Rules: docs/WORLD_OBJECTS.md → "Railway and trains".
 */

/** Distance between profile samples along a line, metres. */
const STEP = 10;
/** Flat half width and fade of the levelled bench under the track (side-road record). */
const BENCH_HALF = 4.5;
const BENCH_FADE = 26;
/** The levelled ground sits this far under the record's height (terrainField SIDE_SINK). */
const SINK = 0.22;
const BRIDGE_OVER = 5;
const TUNNEL_UNDER = 12;
/** A mapped bridge needs this much air under it, a mapped tunnel this much rock over it; else embankment or cutting. */
const MAPPED_BRIDGE_AIR = 4;
const MAPPED_TUNNEL_COVER = 8;
/** Near track pieces are built only this close to the road (the rider never sees the others near). */
const NEAR_BUILD = 700;
const NEAR_RANGE = 380;
const FAR_RANGE = 5200;
const TRAIN_RANGE = 3200;
const CHUNK = 20;

const BRIDGE = 0x8f8b82;
const BRIDGE_DARK = 0x6e6a63;
const PORTAL = 0x8a8478;
const BORE = 0x15130f;

/** One planned line: points every STEP metres with the track's height and what it is on. */
export interface RailPath {
  x: number[];
  z: number[];
  /** Track height (the ground under the ballast). */
  y: number[];
  /** 0 on the ground, 1 bridge, 2 tunnel, 3 a gap (where it crosses the ridden road). */
  flag: number[];
}

/**
 * Plans the lines and levels the ground under them. Call before anything else is placed (towns,
 * farms): it reserves the corridor. Returns the side-road records to append (TerrainField format).
 */
export function planRailways(site: Site, cs: Countryside, real: RealObjects | null, spurs: Junction[]): { paths: RailPath[]; records: number[] } {
  const paths: RailPath[] = [];
  if (real) {
    for (const pts of joinLines(real.railways.map((r) => r.points))) {
      const p = realPath(site, pts);
      if (p) paths.push(p);
    }
  } else if (cs.railway) {
    const p = generatedPath(site, spurs);
    if (p) paths.push(p);
  }
  const records: number[] = [];
  for (const p of paths) reserve(site, p, records);
  return { paths, records };
}

/** OSM splits a line into ways (at bridges, tunnels, stations): pieces that meet end to end are joined. */
function joinLines(lines: [number, number, number][][]): [number, number, number][][] {
  const left = lines.filter((l) => l.length >= 2).map((l) => l.slice());
  const out: [number, number, number][][] = [];
  type P = [number, number, number];
  // Two ends meet when they touch and the line runs on through them (not the two tracks of a
  // double line meeting at a station: joined, the train would turn on the spot).
  const meet = (a: P, a2: P, b: P, b2: P) => {
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 20) return false;
    const ux = a[0] - a2[0];
    const uz = a[1] - a2[1];
    const vx = b2[0] - b[0];
    const vz = b2[1] - b[1];
    return ux * vx + uz * vz > 0.7 * Math.hypot(ux, uz) * Math.hypot(vx, vz);
  };
  while (left.length) {
    let cur = left.pop()!;
    for (let grew = true; grew; ) {
      grew = false;
      for (let k = 0; k < left.length; k++) {
        const o = left[k];
        const m = o.length - 1;
        const c = cur.length - 1;
        if (meet(cur[c], cur[c - 1], o[0], o[1])) cur = [...cur, ...o.slice(1)];
        else if (meet(cur[c], cur[c - 1], o[m], o[m - 1])) cur = [...cur, ...o.slice(0, -1).reverse()];
        else if (meet(cur[0], cur[1], o[m], o[m - 1])) cur = [...o.slice(0, -1), ...cur];
        else if (meet(cur[0], cur[1], o[0], o[1])) cur = [...o.slice(1).reverse(), ...cur];
        else continue;
        left.splice(k, 1);
        grew = true;
        break;
      }
    }
    out.push(cur);
  }
  return out;
}

/** Distance to the route's line, sampled every 40 m (good enough 50 m out and beyond). */
function routeDistance(site: Site, x: number, z: number): number {
  const { route } = site;
  let best = Infinity;
  for (let i = 0; i < route.count; i += 20) {
    const dx = route.x[i] - x;
    const dz = route.z[i] - z;
    const d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/** Resample a polyline every STEP metres, carrying each point's flag. */
function resample(pts: [number, number, number][]): { x: number[]; z: number[]; flag: number[] } {
  const x: number[] = [];
  const z: number[] = [];
  const flag: number[] = [];
  let carry = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az, af] = pts[i];
    const [bx, bz, bf] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    let d = carry;
    while (d < len) {
      const t = d / len;
      x.push(ax + (bx - ax) * t);
      z.push(az + (bz - az) * t);
      flag.push(Math.max(af, bf) === 2 && af === 2 && bf === 2 ? 2 : t < 0.5 ? af : bf);
      d += STEP;
    }
    carry = d - len;
  }
  const last = pts[pts.length - 1];
  x.push(last[0]);
  z.push(last[1]);
  flag.push(last[2]);
  return { x, z, flag };
}

/**
 * A generated line's profile: the ground smoothed, followed outward from `anchor` (the valley
 * floor beside the road) at no more than `maxGrade`. Where the ground climbs faster the line runs
 * into a cutting and then a tunnel; where it falls away, onto an embankment and then a bridge.
 */
function anchoredProfile(ground: number[], radius: number, maxGrade: number, anchor: number): number[] {
  const n = ground.length;
  const r = Math.max(1, Math.round(radius / STEP));
  const pre = [0];
  for (let i = 0; i < n; i++) pre.push(pre[i] + ground[i]);
  const g = ground.map((_, i) => {
    const a = Math.max(0, i - r);
    const b = Math.min(n - 1, i + r);
    return (pre[b + 1] - pre[a]) / (b - a + 1);
  });
  const d = maxGrade * STEP;
  const y = g.slice();
  for (let i = anchor + 1; i < n; i++) y[i] = Math.min(Math.max(g[i], y[i - 1] - d), y[i - 1] + d);
  for (let i = anchor - 1; i >= 0; i--) y[i] = Math.min(Math.max(g[i], y[i + 1] - d), y[i + 1] + d);
  return y;
}

/** Ground with the samples that do not count (bridges, tunnels) filled in from their neighbours. */
function fillGaps(ground: number[], keep: boolean[]): number[] {
  const n = ground.length;
  const g = ground.slice();
  let last = -1;
  for (let i = 0; i <= n; i++) {
    if (i < n && !keep[i]) continue;
    if (i - last > 1) {
      const a = last >= 0 ? g[last] : i < n ? g[i] : g[n - 1];
      const b = i < n ? g[i] : a;
      for (let k = last + 1; k < i; k++) g[k] = a + ((b - a) * (k - last)) / Math.max(1, i - last);
    }
    last = i;
  }
  return g;
}

/** Air over the ground past which a line stops: no viaduct that tall stands in these valleys. */
const MAX_AIR = 45;

/**
 * A mapped line within 3 km of the road. Its profile follows the ground outward from the point
 * nearest the road at a main line's grade (`anchoredProfile`), so it lies on the ground, levelled
 * under it. OSM's bridges and tunnels are kept only where the ground agrees: a "bridge" over level
 * ground is an embankment, a tunnel with little rock over it a cutting (a bridge over the ground
 * hid its track in the grass, a portal stood in the open). Where the line would need a viaduct
 * over MAX_AIR (our ground is not the real one there), it ends. Both ends must be in a tunnel or
 * out of sight (1.5 km from the road), and a piece mostly underground in OSM is not drawn: a line
 * that cannot be laid on this ground is left out (not sure, not added).
 */
function realPath(site: Site, points: [number, number, number][]): RailPath | null {
  const f = site.field;
  // Only what is within 3 km of the road: the rest is never seen.
  let i0 = points.length;
  let i1 = -1;
  for (let i = 0; i < points.length; i++) {
    if (routeDistance(site, points[i][0], points[i][1]) < 3000) {
      i0 = Math.min(i0, i);
      i1 = i;
    }
  }
  if (i1 - i0 < 1) return null;
  const r = resample(points.slice(Math.max(0, i0 - 1), Math.min(points.length, i1 + 2)));
  const n = r.x.length;
  if (n < 8) return null;
  const ground = r.x.map((x, i) => f.heightAt(x, r.z[i]));
  const wet = r.x.map((x, i) => f.overWater(x, r.z[i]) || f.onLake(x, r.z[i]));
  const near = r.x.map((x, i) => routeDistance(site, x, r.z[i]));
  let anchor = 0;
  for (let i = 1; i < n; i++) if (near[i] < near[anchor]) anchor = i;
  let flag = r.flag.slice();
  let y: number[] = [];
  for (let pass = 0; pass < 2; pass++) {
    y = anchoredProfile(fillGaps(ground, flag.map((fl) => fl === 0)), 120, 0.025, anchor);
    flag = r.flag.map((fl, i) => {
      if (fl === 1) return wet[i] || y[i] - ground[i] >= MAPPED_BRIDGE_AIR ? 1 : 0;
      if (fl === 2) return ground[i] - y[i] >= MAPPED_TUNNEL_COVER ? 2 : 0;
      return 0;
    });
    // No bridge or tunnel shorter than 30 m (a stream's culvert is ground).
    for (let i = 0; i < n; i++) {
      if (!flag[i]) continue;
      let e = i;
      while (e + 1 < n && flag[e + 1] === flag[i]) e++;
      if (e - i < 2 && !wet.slice(i, e + 1).some(Boolean)) for (let k = i; k <= e; k++) flag[k] = 0;
      i = e;
    }
  }
  // Where it stops: a viaduct taller than any here means our ground is not the line's.
  let a = 0;
  let b = n - 1;
  for (let i = anchor; i >= 0; i--) {
    if (y[i] - ground[i] > MAX_AIR) {
      a = i + 1;
      break;
    }
  }
  for (let i = anchor; i < n; i++) {
    if (y[i] - ground[i] > MAX_AIR) {
      b = i - 1;
      break;
    }
  }
  if (b - a < 8) return null;
  // Each end in a tunnel or out of sight: a track that stops in the open by the road is wrong.
  for (const e of [a, b]) if (flag[e] !== 2 && near[e] < 1500) return null;
  // A short piece OSM maps mostly underground is not drawn as open track.
  if (n < 150 && r.flag.filter((fl) => fl === 2).length > n * 0.5) return null;
  for (let i = a; i <= b; i++) {
    // Over the ridden road: a gap (a level crossing or a bridge the road already has).
    if (f.roadDistance(r.x[i], r.z[i]) < ROAD_HALF_WIDTH + 4) flag[i] = 3;
    else if (flag[i] === 0 && y[i] - ground[i] > BRIDGE_OVER + 3) flag[i] = 1;
  }
  return { x: r.x.slice(a, b + 1), z: r.z.slice(a, b + 1), y: y.slice(a, b + 1), flag: flag.slice(a, b + 1) };
}

function generatedPath(site: Site, spurs: Junction[]): RailPath | null {
  const { route, field } = site;
  const rng = mulberry32(route.def.seed + 7723);
  const water = site.water;
  const spurLines = spurs.map((j) => {
    const a = site.at(j.idx * ROUTE_DS, 0);
    const b = site.at(j.idx * ROUTE_DS, j.side * (ROAD_HALF_WIDTH + j.length + 10));
    return [a.x, a.z, b.x, b.z];
  });
  const nearSpur = (x: number, z: number) =>
    spurLines.some(([ax, az, bx, bz]) => {
      const dx = bx - ax;
      const dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(ax + dx * t - x, az + dz * t - z) < 14;
    });
  const pointOk = (x: number, z: number, minRoad: number) =>
    !field.onLake(x, z) && !field.onSideRoad(x, z, 6) && !nearSpur(x, z) && field.roadDistance(x, z) > minRoad;

  const extend = (from: [number, number], prev: [number, number]): { pts: [number, number][]; far: boolean } => {
    // Greedy: each 20 m step turns at most 0.05 rad (a 400 m curve) toward whichever way gets
    // furthest from the road, never closer than 40 m to it.
    const out: [number, number][] = [];
    let [x, z] = from;
    let h = Math.atan2(from[1] - prev[1], from[0] - prev[0]);
    let dist = routeDistance(site, x, z);
    for (let k = 0; k < 160 && dist < 2600; k++) {
      let best = -1;
      let bh = h;
      for (const dh of [0, 0.05, -0.05, 0.025, -0.025]) {
        const nh = h + dh;
        const nx = x + Math.cos(nh) * 20;
        const nz = z + Math.sin(nh) * 20;
        if (!pointOk(nx, nz, 40)) continue;
        const d = routeDistance(site, nx, nz);
        if (d > best + 0.5) {
          best = d;
          bh = nh;
        }
      }
      if (best < 0) break;
      h = bh;
      x += Math.cos(h) * 20;
      z += Math.sin(h) * 20;
      dist = best;
      out.push([x, z]);
    }
    return { pts: out, far: dist > 1500 };
  };

  for (let attempt = 0; attempt < 50; attempt++) {
    const s = 600 + rng() * (route.length - 1200);
    const i = Math.floor(s / ROUTE_DS);
    if (route.hairpin[i] || route.y[i] > route.def.scenery.treeline - 150) {
      continue;
    }
    const side = rng() < 0.5 ? 1 : -1;
    const off = ROAD_HALF_WIDTH + 45 + rng() * 90;
    const y0 = route.y[i];
    // Beside the road while it stays on the valley floor: up to 2.5 km each way.
    const walk = (dir: number): [number, number][] => {
      const out: [number, number][] = [];
      for (let d = 30; d <= 2500; d += 30) {
        const ss = s + dir * d;
        if (ss < 0 || ss > route.length) break;
        const j = Math.floor(ss / ROUTE_DS);
        if (route.hairpin[j] || Math.abs(route.y[j] - y0) > 25) break;
        const p = site.at(ss, side * off);
        // On the valley floor: about the road's own height.
        if (!pointOk(p.x, p.z, 38) || Math.abs(field.heightAt(p.x, p.z) - route.y[j]) > 15) break;
        out.push([p.x, p.z]);
      }
      return out;
    };
    const p0 = site.at(s, side * off);
    if (!pointOk(p0.x, p0.z, 38) || Math.abs(field.heightAt(p0.x, p0.z) - y0) > 15) {
      continue;
    }
    const ahead = walk(1);
    const behind = walk(-1);
    const raw: [number, number][] = [...behind.reverse(), [p0.x, p0.z], ...ahead];
    if (raw.length < 27) {
      continue;
    }
    // Eased (the road's bends are tighter than a railway's), and still clear of the road.
    const mid = raw.map((_, k): [number, number] => {
      let x = 0;
      let z = 0;
      let c = 0;
      for (let q = Math.max(0, k - 5); q <= Math.min(raw.length - 1, k + 5); q++) {
        x += raw[q][0];
        z += raw[q][1];
        c++;
      }
      return [x / c, z / c];
    });
    if (mid.some(([x, z]) => !pointOk(x, z, 30))) {
      continue;
    }
    const after = extend(mid[mid.length - 1], mid[mid.length - 2]);
    const before = extend(mid[0], mid[1]);
    const pts: [number, number, number][] = [...before.pts.slice().reverse(), ...mid, ...after.pts].map(([x, z]) => [x, z, 0]);
    const r = resample(pts);
    const n = r.x.length;
    // Eased once more every 10 m, so no bend is tighter than a main line's.
    for (let pass = 0; pass < 4; pass++) {
      const x0 = r.x.slice();
      const z0 = r.z.slice();
      for (let k = 1; k < n - 1; k++) {
        let sx = 0;
        let sz = 0;
        let c = 0;
        for (let q = Math.max(0, k - 4); q <= Math.min(n - 1, k + 4); q++) {
          sx += x0[q];
          sz += z0[q];
          c++;
        }
        r.x[k] = sx / c;
        r.z[k] = sz / c;
      }
    }
    if (r.x.some((x, k) => !pointOk(x, r.z[k], 30))) {
      continue;
    }
    const ground = r.x.map((x, k) => field.heightAt(x, r.z[k]));
    const y = anchoredProfile(ground, 140, 0.022, Math.round(((before.pts.length + mid.length / 2) * 20) / STEP));
    // Never down at the sea: an embankment keeps it 1.5 m over the water.
    if (water !== null) for (let k = 0; k < n; k++) y[k] = Math.max(y[k], water + 1.5);
    const flag: number[] = [];
    for (let k = 0; k < n; k++) {
      if (field.overWater(r.x[k], r.z[k]) || (water !== null && ground[k] < water + 0.5)) flag.push(1);
      else if (y[k] - ground[k] > BRIDGE_OVER) flag.push(1);
      else if (ground[k] - y[k] > TUNNEL_UNDER) flag.push(2);
      else flag.push(0);
    }
    // Where it goes into a hill for good, it ends 100 m into the tunnel.
    const midA = Math.round((before.pts.length * 20) / STEP);
    const midB = n - 1 - Math.round((after.pts.length * 20) / STEP);
    const long = (k: number, dir: number) => {
      for (let q = 0; q < 16; q++) {
        const kk = k + dir * q;
        if (kk < 0 || kk >= n || flag[kk] !== 2) return false;
      }
      return true;
    };
    let k0 = -1;
    let k1 = -1;
    for (let k = midA; k >= 0; k--) {
      if (long(k, -1)) {
        k0 = Math.max(0, k - 10);
        break;
      }
    }
    for (let k = Math.max(midA, midB); k < n; k++) {
      if (long(k, 1)) {
        k1 = Math.min(n - 1, k + 10);
        break;
      }
    }
    // Each end runs out of sight or into a hill.
    if ((k0 < 0 && !before.far) || (k1 < 0 && !after.far)) {
      continue;
    }
    if (k0 < 0) k0 = 0;
    if (k1 < 0) k1 = n - 1;
    const cut = <T,>(a: T[]) => a.slice(k0, k1 + 1);
    const xs = cut(r.x);
    const zs = cut(r.z);
    const ys = cut(y);
    const fs = cut(flag);
    const gs = cut(ground);
    // Tunnels only where the line ends in a hill: a short hump on the way is a deep cutting, a big
    // one means the line is in the wrong place.
    let humped = false;
    for (let k = 0; k < fs.length; k++) {
      if (fs[k] !== 2) continue;
      let e = k;
      while (e + 1 < fs.length && fs[e + 1] === 2) e++;
      const atEnd = k === 0 || e === fs.length - 1;
      if (!atEnd) {
        for (let q = k; q <= e; q++) {
          if (gs[q] - ys[q] > 18) humped = true;
          fs[q] = 0;
        }
      }
      k = e;
    }
    if (humped) continue;
    // A line that is mostly bridge or tunnel is not a valley line: try elsewhere.
    // Never across the sea or a lake: a river bridge is short.
    let wetRun = 0;
    let wettest = 0;
    for (let k = k0; k <= k1; k++) {
      const wet = field.overWater(r.x[k], r.z[k]) || field.onLake(r.x[k], r.z[k]) || (water !== null && ground[k] < water + 0.5);
      wetRun = wet ? wetRun + 1 : 0;
      wettest = Math.max(wettest, wetRun);
    }
    if (wettest > 8) continue;
    const odd = fs.filter((v) => v !== 0).length;
    if (odd > fs.length * 0.45 || fs.length < 150) {
      continue;
    }
    // Bends gentle enough for a main line.
    const line = new TrackLine(xs.map((x, k) => ({ x, y: ys[k], z: zs[k] })), { step: 2, speedKmh: 120 });
    if (line.minRadius() < 190) {
      continue;
    }
    return { x: xs, z: zs, y: ys, flag: fs };
  }
  return null;
}

/** Keeps buildings and trees off the corridor and writes the ground-levelling records. */
function reserve(site: Site, p: RailPath, records: number[]): void {
  const n = p.x.length;
  let run: number[] = [];
  const flush = () => {
    if (run.length >= 6) records.push(run.length / 3, BENCH_HALF, BENCH_FADE, ...run);
    run = [];
  };
  for (let i = 0; i < n; i++) {
    const fl = p.flag[i];
    if (fl === 0) run.push(p.x[i], p.y[i], p.z[i]);
    else flush();
    if (fl === 2 || fl === 3) continue;
    const j = Math.min(n - 1, i + 1);
    const k = Math.max(0, j - 1);
    const yaw = Math.atan2(-(p.z[j] - p.z[k]), p.x[j] - p.x[k]);
    // Every other sample: boxes 20 m long overlap a little.
    if (i % 2 === 0) site.occupy(p.x[i], p.z[i], yaw, 22, fl === 1 ? 8 : 10, 2.5);
  }
  flush();
}

const _pose: TrackPose = { x: 0, y: 0, z: 0, heading: 0, grade: 0, curvature: 0, cant: 0 };
const _front: TrackPose = { x: 0, y: 0, z: 0, heading: 0, grade: 0, curvature: 0, cant: 0 };
const _rear: TrackPose = { x: 0, y: 0, z: 0, heading: 0, grade: 0, curvature: 0, cant: 0 };

interface Vehicle {
  kind: CarKind;
  body: THREE.Mesh;
  bogies: [THREE.Mesh, THREE.Mesh];
}

interface Chunk {
  x: number;
  z: number;
  near: THREE.Mesh | null;
  far: THREE.Mesh | null;
}

interface Line {
  path: RailPath;
  line: TrackLine;
  /** Arc length on `line` of each path sample (they are close to i × STEP, not equal). */
  sAt: Float32Array;
  /** Per path sample: in a tunnel (a car with both pivots in one is hidden). */
  hidden: Uint8Array;
}

/** The built railways and the one train that runs on them. */
export class Railways {
  readonly group = new THREE.Group();
  private lines: Line[] = [];
  private chunks: Chunk[] = [];
  private vehicles: Vehicle[] = [];
  private rng: () => number;
  private wait: number;
  private active: Line | null = null;
  private head = 0;
  private dir = 1;
  private speed = 25;
  private end = 0;
  private cars = 0;
  private near: { line: Line | null; s: number; d: number } = { line: null, s: 0, d: Infinity };
  private nearTimer = 0;
  private farGeoms = new Map<string, THREE.BufferGeometry | null>();
  private nearGeoms = new Map<string, THREE.BufferGeometry | null>();

  constructor(
    readonly site: Site,
    paths: RailPath[],
  ) {
    this.group.name = 'railway';
    // Dev preview: `group.userData.railways.soon()` sends the next train now.
    this.group.userData.railways = this;
    this.rng = mulberry32(site.route.def.seed + 991);
    this.wait = 40 + this.rng() * 150;
    if (!propAsset('rail_track') || !paths.length) return;
    for (const p of paths) this.buildLine(p);
    if (this.lines.length) this.buildTrain();
  }

  get length(): number {
    return this.lines.reduce((a, l) => a + l.line.length, 0);
  }

  private buildLine(p: RailPath): void {
    const site = this.site;
    const n = p.x.length;
    const line = new TrackLine(p.x.map((x, i) => ({ x, y: p.y[i], z: p.z[i] })), { step: 1, speedKmh: 100, smooth: 4 });
    // Each sample's arc length: walk the line.
    const sAt = new Float32Array(n);
    let s = 0;
    for (let i = 1; i < n; i++) {
      s += Math.hypot(p.x[i] - p.x[i - 1], p.z[i] - p.z[i - 1], p.y[i] - p.y[i - 1]);
      sAt[i] = s;
    }
    const scale = line.length / Math.max(1, s);
    for (let i = 0; i < n; i++) sAt[i] *= scale;
    // A car is hidden once it is wholly past a portal (both pivots in the tunnel).
    const hidden = new Uint8Array(n);
    for (let i = 0; i < n; i++) hidden[i] = p.flag[i] === 2 ? 1 : 0;
    const L: Line = { path: p, line, sAt, hidden };
    this.lines.push(L);
    const flagAt = (s: number) => p.flag[Math.min(n - 1, Math.max(0, Math.round((s / line.length) * (n - 1))))];

    // Track pieces, CHUNK a mesh, near and far versions.
    const src = propAsset('rail_track')!;
    const srcFar = propAsset('rail_track', true)!;
    const pieces = Math.floor(line.length / TRACK_PIECE);
    let batch: { s: number; near: boolean }[] = [];
    const flushChunk = () => {
      if (!batch.length) return;
      const mid = line.at(batch[Math.floor(batch.length / 2)].s);
      const chunk: Chunk = { x: mid.x, z: mid.z, near: null, far: null };
      const wantNear = batch.some((b) => b.near);
      for (const far of wantNear ? [false, true] : [true]) {
        const g = far ? srcFar : src;
        const pos = g.getAttribute('position').array as Float32Array;
        const col = g.getAttribute('color').array as Float32Array;
        const count = pos.length;
        const outPos = new Float32Array(count * batch.length);
        const outCol = new Float32Array(count * batch.length);
        batch.forEach((b, k) => {
          const bent = bendTrackPiece(pos, line, b.s, outPos.subarray(k * count, (k + 1) * count));
          for (let v = 0; v < count; v += 3) {
            bent[v] -= mid.x;
            bent[v + 1] -= SINK - 0.04;
            bent[v + 2] -= mid.z;
          }
          outCol.set(col, k * count);
        });
        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
        geom.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
        geom.computeVertexNormals();
        geom.computeBoundingSphere();
        const mesh = new THREE.Mesh(geom, material('matte'));
        mesh.name = far ? 'rail-track:far' : 'rail-track';
        mesh.position.set(mid.x, 0, mid.z);
        mesh.updateMatrix();
        mesh.matrixAutoUpdate = false;
        mesh.receiveShadow = true;
        mesh.visible = false;
        this.group.add(mesh);
        if (far) chunk.far = mesh;
        else chunk.near = mesh;
      }
      this.chunks.push(chunk);
      batch = [];
    };
    for (let k = 0; k < pieces; k++) {
      const sm = (k + 0.5) * TRACK_PIECE;
      const fl = flagAt(sm);
      if (fl === 2 || fl === 3) {
        flushChunk();
        continue;
      }
      line.at(sm, _pose);
      batch.push({ s: sm, near: site.field.roadDistance(_pose.x, _pose.z) < NEAR_BUILD });
      if (batch.length >= CHUNK) flushChunk();
    }
    flushChunk();

    // Bridges: a deck under each bridged piece, piers every ~30 m; portals where a tunnel starts.
    for (let i = 0; i + 1 < n; i++) {
      const a = { x: p.x[i], y: p.y[i], z: p.z[i] };
      const b = { x: p.x[i + 1], y: p.y[i + 1], z: p.z[i + 1] };
      if (p.flag[i] === 1 || p.flag[i + 1] === 1) {
        this.box(a, b, 0, -0.75, 1.5, 5.6, BRIDGE);
        if (i % 3 === 0) {
          const g = Math.min(site.field.heightAt(a.x, a.z), site.water !== null ? site.water - 1 : Infinity);
          const h = a.y - 1.4 - g;
          if (h > 0.5) this.pier(a, b, g, h);
        }
      }
      // A portal where the line enters a tunnel (either way).
      const into = p.flag[i] !== 2 && p.flag[i + 1] === 2;
      const outOf = p.flag[i] === 2 && p.flag[i + 1] !== 2;
      if (into) this.portal(b, a);
      if (outOf) this.portal(a, b);
    }
  }

  /** A box along a→b: `lat` across, `rise` up, `h` tall, `w` wide. Added to the static props. */
  private box(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, lat: number, rise: number, h: number, w: number, color: number): void {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const g = new THREE.BoxGeometry(len + 0.1, h, w);
    const m = new THREE.Matrix4().makeRotationY(Math.atan2(-dz, dx));
    m.setPosition((a.x + b.x) / 2 + (-dz / len) * lat, (a.y + b.y) / 2 + rise, (a.z + b.z) / 2 + (dx / len) * lat);
    g.applyMatrix4(m);
    this.site.add(g.toNonIndexed(), color, 'matte', 0.03, 0.9);
    g.dispose();
  }

  private pier(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, ground: number, h: number): void {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const g = new THREE.BoxGeometry(2.2, h + 0.6, 4.6);
    const m = new THREE.Matrix4().makeRotationY(Math.atan2(-dz, dx));
    m.setPosition(a.x, ground - 0.6 + (h + 0.6) / 2, a.z);
    g.applyMatrix4(m);
    this.site.add(g.toNonIndexed(), BRIDGE_DARK, 'matte', 0.03, 0.9);
    g.dispose();
    this.site.solid(a.x, a.z, Math.atan2(-dz, dx), 2.2, 4.6, ground, h);
  }

  /** A stone portal at `at`, facing back toward `from` (the open track), with a dark bore behind it. */
  private portal(at: { x: number; y: number; z: number }, from: { x: number; y: number; z: number }): void {
    const dx = at.x - from.x;
    const dz = at.z - from.z;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len;
    const uz = dz / len;
    const yaw = Math.atan2(-uz, ux);
    const ground = this.site.field.heightAt(at.x + ux * 6, at.z + uz * 6);
    const top = Math.max(at.y + 8, Math.min(at.y + 16, ground + 1));
    const add = (d: number, lat: number, y0: number, y1: number, depth: number, width: number, color: number) => {
      const g = new THREE.BoxGeometry(depth, y1 - y0, width);
      const m = new THREE.Matrix4().makeRotationY(yaw);
      m.setPosition(at.x + ux * d - uz * lat, (y0 + y1) / 2, at.z + uz * d + ux * lat);
      g.applyMatrix4(m);
      this.site.add(g.toNonIndexed(), color, 'matte', 0.03, 0.9);
      g.dispose();
    };
    // The mouth: dark, a little way in, so the train goes into the dark.
    add(1.4, 0, at.y - 0.3, at.y + 6.5, 1.2, 6.2, BORE);
    // The headwall round the mouth: piers each side and a lintel over it.
    for (const s of [-1, 1]) add(0, s * 5.6, at.y - 0.8, top, 1.6, 5.2, PORTAL);
    add(0, 0, at.y + 6.4, top, 1.6, 6.2, PORTAL);
    this.site.occupy(at.x + ux * 10, at.z + uz * 10, yaw, 24, 14, 3);
    this.site.solid(at.x, at.z, yaw, 2, 16, at.y - 1, top - at.y + 1);
  }

  private buildTrain(): void {
    const kinds: CarKind[] = ['loco', 'coach', 'coach', 'coach', 'coach', 'coach', 'coach'];
    for (const kind of kinds) {
      const car = TRAIN_CARS[kind];
      for (const name of [car.model, car.bogie]) {
        if (!this.nearGeoms.has(name)) {
          this.nearGeoms.set(name, propAsset(name));
          this.farGeoms.set(name, propAsset(name, true));
        }
      }
      const g = this.nearGeoms.get(car.model);
      const bg = this.nearGeoms.get(car.bogie);
      if (!g || !bg) return;
      const body = new THREE.Mesh(g, material('satin'));
      body.castShadow = true;
      body.rotation.order = 'YZX';
      const bogies: [THREE.Mesh, THREE.Mesh] = [new THREE.Mesh(bg, material('metal')), new THREE.Mesh(bg, material('metal'))];
      for (const m of [body, ...bogies]) {
        m.visible = false;
        m.rotation.order = 'YZX';
        m.frustumCulled = true;
        this.group.add(m);
      }
      this.vehicles.push({ kind, body, bogies });
    }
  }

  /** Nearest point of any line to (x, z): its line, arc length and distance. Coarse (every 10 m). */
  private findNear(x: number, z: number): void {
    let best = Infinity;
    let bl: Line | null = null;
    let bs = 0;
    for (const L of this.lines) {
      const p = L.path;
      for (let i = 0; i < p.x.length; i++) {
        const dx = p.x[i] - x;
        const dz = p.z[i] - z;
        const d = dx * dx + dz * dz;
        if (d < best) {
          best = d;
          bl = L;
          bs = L.sAt[i];
        }
      }
    }
    this.near.line = bl;
    this.near.s = bs;
    this.near.d = Math.sqrt(best);
  }

  update(dt: number, eye: THREE.Vector3): void {
    if (!this.lines.length) return;
    // Track chunks: near model close, far model further, nothing past FAR_RANGE.
    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[i];
      const dx = c.x - eye.x;
      const dz = c.z - eye.z;
      const d2 = dx * dx + dz * dz;
      const near = c.near !== null && d2 < NEAR_RANGE * NEAR_RANGE;
      if (c.near) c.near.visible = near;
      if (c.far) c.far.visible = !near && d2 < FAR_RANGE * FAR_RANGE;
    }
    this.nearTimer -= dt;
    if (this.nearTimer <= 0) {
      this.nearTimer = 0.5;
      this.findNear(eye.x, eye.z);
    }
    if (!this.vehicles.length) return;
    if (!this.active) {
      // The clock runs only while the rider is near a line: a train is something seen.
      if (this.near.d < 1000) this.wait -= dt;
      if (this.wait <= 0 && this.near.line) this.start(this.near.line, this.near.s);
      return;
    }
    this.head += this.dir * this.speed * dt;
    const L = this.active;
    const tailBeyond = this.dir > 0 ? this.head - this.trainLen() > this.end : this.head + this.trainLen() < this.end;
    if (tailBeyond) {
      this.stop();
      return;
    }
    this.place(L, eye);
  }

  /** Dev: the next train comes as soon as the rider is near a line. */
  soon(): void {
    this.wait = 0;
  }

  private trainLen(): number {
    let len = 0;
    for (let k = 0; k < this.cars; k++) len += TRAIN_CARS[this.vehicles[k].kind].length + COUPLING_GAP;
    return len;
  }

  private start(L: Line, s: number): void {
    const rng = this.rng;
    this.active = L;
    this.dir = rng() < 0.5 ? 1 : -1;
    this.speed = 22 + rng() * 11;
    this.cars = 4 + Math.floor(rng() * 4);
    const len = L.line.length;
    const back = 1300 + rng() * 400;
    this.head = Math.min(len, Math.max(0, s - this.dir * back));
    this.end = Math.min(len, Math.max(0, s + this.dir * 1600));
    // A line too short to pass by on: try again later.
    if (Math.abs(this.end - this.head) < 300) this.stop();
  }

  private stop(): void {
    this.active = null;
    this.wait = 140 + this.rng() * 220;
    for (const v of this.vehicles) {
      v.body.visible = false;
      v.bogies[0].visible = false;
      v.bogies[1].visible = false;
    }
  }

  /** Puts each car on the line behind the head (allocation-free). */
  private place(L: Line, eye: THREE.Vector3): void {
    const line = L.line;
    const len = line.length;
    let front = this.head;
    const dir = this.dir;
    const n = L.path.x.length;
    for (let k = 0; k < this.vehicles.length; k++) {
      const v = this.vehicles[k];
      if (k >= this.cars) {
        v.body.visible = false;
        v.bogies[0].visible = false;
        v.bogies[1].visible = false;
        continue;
      }
      const car = TRAIN_CARS[v.kind];
      const s = front - dir * (car.length / 2);
      front = s - dir * (car.length / 2 + COUPLING_GAP);
      const sf = s + dir * car.pivot;
      const sr = s - dir * car.pivot;
      const hf = L.hidden[Math.min(n - 1, Math.max(0, Math.round((sf / len) * (n - 1))))];
      const hr = L.hidden[Math.min(n - 1, Math.max(0, Math.round((sr / len) * (n - 1))))];
      const inside = sf < 0 || sf > len || sr < 0 || sr > len || (hf === 1 && hr === 1);
      line.at(sf, _front);
      line.at(sr, _rear);
      const fy = _front.y + RAIL_TOP - SINK + 0.04;
      const ry = _rear.y + RAIL_TOP - SINK + 0.04;
      const mx = (_front.x + _rear.x) / 2;
      const mz = (_front.z + _rear.z) / 2;
      const ddx = mx - eye.x;
      const ddz = mz - eye.z;
      const d2 = ddx * ddx + ddz * ddz;
      const show = !inside && d2 < TRAIN_RANGE * TRAIN_RANGE;
      v.body.visible = show;
      v.bogies[0].visible = show;
      v.bogies[1].visible = show;
      if (!show) continue;
      const far = d2 > 350 * 350;
      const bodyG = (far ? this.farGeoms.get(car.model) : this.nearGeoms.get(car.model)) ?? this.nearGeoms.get(car.model)!;
      const bogG = (far ? this.farGeoms.get(car.bogie) : this.nearGeoms.get(car.bogie)) ?? this.nearGeoms.get(car.bogie)!;
      if (v.body.geometry !== bodyG) v.body.geometry = bodyG;
      const ex = _front.x - _rear.x;
      const ey = fy - ry;
      const ez = _front.z - _rear.z;
      v.body.position.set(mx, (fy + ry) / 2, mz);
      v.body.rotation.set(((_front.cant + _rear.cant) / 2) * dir, -Math.atan2(ez, ex), Math.atan2(ey, Math.hypot(ex, ez)), 'YZX');
      for (let b = 0; b < 2; b++) {
        const p = b === 0 ? _rear : _front;
        const m = v.bogies[b];
        if (m.geometry !== bogG) m.geometry = bogG;
        m.position.set(p.x, p.y + RAIL_TOP - SINK + 0.04, p.z);
        m.rotation.set(p.cant * dir, -p.heading + (dir < 0 ? Math.PI : 0), Math.atan(p.grade) * dir, 'YZX');
      }
    }
  }
}
