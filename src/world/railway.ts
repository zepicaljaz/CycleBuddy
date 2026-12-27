import * as THREE from 'three';
import type { Countryside } from '../routes/countryside';
import type { RealObjects } from '../routes/real/objects';
import { nearWork, ROUTE_DS } from '../routes/route';
import { mulberry32, smoothstep } from '../util/math';
import { merge, paint } from './geometry';
import { keepShared, material } from './materials';
import { ON_ROAD_DEPTH } from './road';
import { propAsset } from './propAssets';
import type { RoadTrim } from './roadTrim';
import type { Junction } from './scenery';
import { FRONT, type Site } from './site';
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
  /** Level crossings: where on the ridden road (metres along it) the line crosses it. */
  crossings?: number[];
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
  levelBeside(paths);
  const records: number[] = [];
  for (const p of paths) reserve(site, p, records);
  // Left out after a ride: not drawn, no bed in the ground. Its corridor stays taken, or the
  // villages would fill it and every house after that would be another one.
  if (site.route.def.scenery.fixes?.noRailway) return { paths: [], records: [] };
  return { paths, records };
}

/** Tracks this close side by side share one height; out to `LEVEL_FADE` they ease back to their own. */
const LEVEL_NEAR = 14;
const LEVEL_FADE = 30;
/** Samples of one line this far apart along it are another track (a line mapped out and back). */
const LEVEL_APART = 12;

/**
 * Puts tracks that run side by side on one height (Domen's brother, 2026-12-22: a lower track beside
 * a higher one shows). The first track's height holds; every later sample beside one takes it.
 */
export function levelBeside(paths: RailPath[]): void {
  const done: { p: RailPath; i: number }[] = [];
  for (const p of paths) {
    for (let k = 0; k < p.x.length; k++) {
      let best = LEVEL_FADE;
      let y = 0;
      for (const d of done) {
        if (d.p === p && k - d.i < LEVEL_APART) continue;
        // The nearest point on the piece from this sample to the next, so heights match between samples.
        const j = Math.min(d.p.x.length - 1, d.i + 1);
        const dx = d.p.x[j] - d.p.x[d.i];
        const dz = d.p.z[j] - d.p.z[d.i];
        const t = Math.max(0, Math.min(1, ((p.x[k] - d.p.x[d.i]) * dx + (p.z[k] - d.p.z[d.i]) * dz) / (dx * dx + dz * dz || 1)));
        const dist = Math.hypot(d.p.x[d.i] + dx * t - p.x[k], d.p.z[d.i] + dz * t - p.z[k]);
        if (dist < best) {
          best = dist;
          y = d.p.y[d.i] + (d.p.y[j] - d.p.y[d.i]) * t;
        }
      }
      if (best < LEVEL_FADE) p.y[k] = y + (p.y[k] - y) * smoothstep(LEVEL_NEAR, LEVEL_FADE, best);
      done.push({ p, i: k });
    }
  }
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
/** The rail tops of the drawn track over its height `y` (RAIL_TOP less the track's sink). */
const RAIL_DRAWN = RAIL_TOP - (SINK - 0.04);
/** The asphalt's top over the route's height. */
const ROAD_LIFT = 0.03;
/** Steepest the line comes down (or up) to a level crossing. */
const CROSSING_GRADE = 0.03;

/**
 * Where a line of samples crosses the ridden road: the sample nearest the road in each run that
 * comes within the road's edge, where the line changes from one side of the road to the other.
 */
function crossingsOf(site: Site, xs: number[], zs: number[]): { i: number; s: number; elev: number }[] {
  const { route, field } = site;
  const out: { i: number; s: number; elev: number }[] = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const near = field.nearestRoad((xs[i] + xs[i + 1]) / 2, (zs[i] + zs[i + 1]) / 2);
    if (!near || near.i >= route.count || near.d > STEP + ROAD_HALF_WIDTH) continue;
    // Both ends against the same road sample: on a road ridden up and back down, the nearest sample
    // can be either way's, and their left and right are swapped.
    const side = (k: number) => Math.sign((xs[k] - route.x[near.i]) * -route.tz[near.i] + (zs[k] - route.z[near.i]) * route.tx[near.i]);
    const a = side(i);
    const b = side(i + 1);
    if (!a || !b || a === b) continue;
    // The pair straddles the road: find the point on the segment nearest the road's line.
    let best = Infinity;
    let at = -1;
    for (let t = 0; t <= 1.0001; t += 0.05) {
      const nr = field.nearestRoad(xs[i] + (xs[i + 1] - xs[i]) * t, zs[i] + (zs[i + 1] - zs[i]) * t);
      if (nr && nr.d < best && nr.i < route.count) {
        best = nr.d;
        at = nr.i;
      }
    }
    if (at < 0 || best >= ROAD_HALF_WIDTH) continue;
    const k = outwardSample(site, at);
    // Where the road is on a bridge (or in a tunnel) the line passes under it: no crossing.
    if (!nearWork(route, k, 6)) out.push({ i: field.roadDistance(xs[i], zs[i]) <= field.roadDistance(xs[i + 1], zs[i + 1]) ? i : i + 1, s: k * ROUTE_DS, elev: route.y[k] });
  }
  return out;
}

/** The first road sample at sample `i`'s place: the way up, on a road ridden up and back down. */
function outwardSample(site: Site, i: number): number {
  const { route } = site;
  for (let k = 0; k < i; k++) {
    if (Math.hypot(route.x[k] - route.x[i], route.z[k] - route.z[i]) > 1.2) continue;
    // Closest of this pass.
    let best = k;
    for (let q = k + 1; q < Math.min(i, k + 4); q++) {
      if (Math.hypot(route.x[q] - route.x[i], route.z[q] - route.z[i]) < Math.hypot(route.x[best] - route.x[i], route.z[best] - route.z[i])) best = q;
    }
    return i - best > 8 ? best : i;
  }
  return i;
}

/** Holds the profile to each pin's height, easing away from it at no more than `grade`. */
function pinProfile(y: number[], pins: { i: number; y: number }[], grade: number): number[] {
  const d = grade * STEP;
  const out = y.slice();
  for (const p of pins) for (let k = 0; k < out.length; k++) out[k] = Math.min(p.y + d * Math.abs(k - p.i), Math.max(p.y - d * Math.abs(k - p.i), out[k]));
  return out;
}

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
  // Every crossing of the ridden road is a level crossing (Domen, 2026-12-16): the line comes to
  // the road's height there, its rail tops flush with the asphalt.
  // Except where OSM maps the line in a tunnel under the road (Girona's high-speed line, three
  // levels down): that whole tunnel stays one, out of sight, and the road has no crossing.
  const deep = new Array<boolean>(n).fill(false);
  const tunnelAt = (i: number) => r.flag[i] === 2 || r.flag[Math.min(n - 1, i + 1)] === 2;
  const cross = crossingsOf(site, r.x, r.z).filter((c) => {
    if (!tunnelAt(c.i) && !tunnelAt(Math.max(0, c.i - 1))) return true;
    let lo = c.i;
    let hi = c.i;
    while (lo > 0 && r.flag[lo - 1] === 2) lo--;
    while (hi + 1 < n && r.flag[hi + 1] === 2) hi++;
    for (let k = lo; k <= hi; k++) deep[k] = r.flag[k] === 2;
    return false;
  });
  const pins = cross.map((c) => ({ i: c.i, y: c.elev + ROAD_LIFT - RAIL_DRAWN }));
  let flag = r.flag.slice();
  let y: number[] = [];
  for (let pass = 0; pass < 2; pass++) {
    y = pinProfile(anchoredProfile(fillGaps(ground, flag.map((fl) => fl === 0)), 120, 0.025, anchor), pins, CROSSING_GRADE);
    flag = r.flag.map((fl, i) => {
      if (fl === 1) return wet[i] || y[i] - ground[i] >= MAPPED_BRIDGE_AIR ? 1 : 0;
      if (fl === 2) return deep[i] || ground[i] - y[i] >= MAPPED_TUNNEL_COVER ? 2 : 0;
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
  // Two crossings whose road heights the line cannot join at its grade: not this line.
  for (const p of pins) if (p.i >= a && p.i <= b && Math.abs(y[p.i] - p.y) > 0.25) return null;
  // Each end in a tunnel or out of sight: a track that stops in the open by the road is wrong.
  for (const e of [a, b]) if (flag[e] !== 2 && near[e] < 1500) return null;
  // A short piece OSM maps mostly underground is not drawn as open track.
  if (n < 150 && r.flag.filter((fl) => fl === 2).length > n * 0.5) return null;
  for (let i = a; i <= b; i++) {
    // Over the ridden road: a gap in the track, filled by the crossing's deck (Railways). Under a
    // road bridge the track runs on beneath it.
    const nr = f.nearestRoad(r.x[i], r.z[i]);
    if (deep[i]) continue;
    if (nr && nr.d < ROAD_HALF_WIDTH + 4 && !nearWork(site.route, nr.i, 6)) flag[i] = 3;
    else if (flag[i] === 0 && y[i] - ground[i] > BRIDGE_OVER + 3) flag[i] = 1;
  }
  const crossings = cross.filter((c) => c.i >= a && c.i <= b).map((c) => c.s);
  return { x: r.x.slice(a, b + 1), z: r.z.slice(a, b + 1), y: y.slice(a, b + 1), flag: flag.slice(a, b + 1), crossings };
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
    // Fade negative: a rail bed, which the field keeps at its own height up to the road (`underSideRoad`).
    if (run.length >= 6) records.push(run.length / 3, BENCH_HALF, -BENCH_FADE, ...run);
    run = [];
  };
  const reach = ROAD_HALF_WIDTH + 1.5;
  const off = (i: number) => site.field.roadDistance(p.x[i], p.z[i]);
  const isBed = (i: number) => p.flag[i] === 0 || (p.flag[i] === 3 && off(i) > reach);
  // Where the bed meets a level crossing's road: the point between samples i and j (one each side
  // of `reach`) at `reach` from the road, so the levelled strip runs right up to the verge.
  const verge = (i: number, j: number) => {
    let a = 0;
    let b = 1;
    for (let k = 0; k < 12; k++) {
      const t = (a + b) / 2;
      const d = site.field.roadDistance(p.x[i] + (p.x[j] - p.x[i]) * t, p.z[i] + (p.z[j] - p.z[i]) * t);
      if (d > reach) a = t;
      else b = t;
    }
    run.push(p.x[i] + (p.x[j] - p.x[i]) * a, p.y[i] + (p.y[j] - p.y[i]) * a, p.z[i] + (p.z[j] - p.z[i]) * a);
  };
  for (let i = 0; i < n; i++) {
    const fl = p.flag[i];
    // Up to a level crossing too (its approach, pinned to the road's height), short of the
    // asphalt: left out, the hillside came up through the ballast beside the road, and a town's
    // hedges grew on the track.
    if (isBed(i)) {
      if (i > 0 && p.flag[i - 1] === 3 && !isBed(i - 1)) verge(i, i - 1);
      run.push(p.x[i], p.y[i], p.z[i]);
      if (i + 1 < n && p.flag[i + 1] === 3 && !isBed(i + 1)) verge(i, i + 1);
    } else flush();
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

/** A level crossing's barriers: their arm pivots and angle (one set for all its tracks). */
interface Gate {
  arms: THREE.Object3D[];
  /** 0 down (across the lane), 1 up. */
  up: number;
  down: boolean;
}

/** One track over a level crossing: where on its line, the road sample, how far its deck reaches along the road. */
interface Crossing {
  line: Line;
  s: number;
  roadS: number;
  reach: number;
  /** Half the track bed's width measured along the road (its embankment, `BED_HALF`, at the crossing's angle). */
  along: number;
  gate: Gate | null;
}

/** Half the track bed's width (rail_track's embankment, scripts/blender/railway.py `track`). */
const BED_HALF = 2.4;

/** A barrier arm up (radians from level) and how fast it moves (fraction of the way a second). */
const ARM_UP = Math.PI * 0.47;
const ARM_SPEED = 0.18;
/** Barriers come down this long before the train's front reaches the crossing (metres at its speed). */
const ARM_WARN = 420;

const DECK_HALF = 1.45;
/** St Andrew's crosses a bit over life size, like the road signs (`GROW` in routeSigns.ts). */
const GROW_CROSS = 1.25;
/**
 * At a level crossing the track's pieces run on under the road (Domen, 2026-12-16: sleepers right
 * up to the road): over the asphalt and this far past its edge, no vertex above the road's centre
 * line plus `UNDER_TOP`, so none shows through the asphalt; the crossing's rails are drawn on it.
 */
const UNDER_REACH = 0.1;
const UNDER_TOP = -0.04;
const RAIL = 0xc4c9cc;
const GROOVE = 0x1e1d1b;
const RED = 0xc8202a;
const WHITE = 0xf2f2ee;
const POST = 0x8a8d90;
const LAMP_BOX = 0x1a1a1a;

let deckMat: THREE.Material | null = null;
/** The deck lies on the asphalt: it needs the road's depth offset, or the road draws over it far off. */
function deckMaterial(): THREE.Material {
  if (!deckMat) {
    // The road's own material (road.ts buildRoad), drawn over it.
    deckMat = keepShared(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.4, ...ON_ROAD_DEPTH }));
  }
  return deckMat;
}

/** A box painted one colour, its centre at (x, y, z), turned `yaw` about Y and `roll` about its own Z. */
function part(w: number, h: number, d: number, color: number, x: number, y: number, z: number, roll = 0, yaw = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  if (roll) g.rotateZ(roll);
  g.translate(x, y, z);
  if (yaw) g.rotateY(yaw);
  return paint(g, color, { jitter: 0.02 });
}

let armGeom: THREE.BufferGeometry | null = null;
/** A half-barrier arm along +x from its pivot: red and white bands, a counterweight behind. */
function barrierArm(): THREE.BufferGeometry {
  if (armGeom) return armGeom;
  const len = ROAD_HALF_WIDTH + 0.4;
  const parts: THREE.BufferGeometry[] = [];
  const bands = 7;
  for (let k = 0; k < bands; k++) parts.push(part(len / bands, 0.09, 0.07, k % 2 ? WHITE : RED, 0.25 + (k + 0.5) * (len / bands), 0, 0));
  parts.push(part(0.5, 0.22, 0.14, POST, -0.3, 0, 0));
  armGeom = merge(parts);
  return armGeom;
}

/** The built railways and the one train that runs on them. */
export class Railways {
  readonly group = new THREE.Group();
  private lines: Line[] = [];
  private chunks: Chunk[] = [];
  private vehicles: Vehicle[] = [];
  private trim: RoadTrim | null = null;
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
  private crossings: Crossing[] = [];
  private gates: Gate[] = [];
  private farGeoms = new Map<string, THREE.BufferGeometry | null>();
  private nearGeoms = new Map<string, THREE.BufferGeometry | null>();

  constructor(
    readonly site: Site,
    paths: RailPath[],
  ) {
    this.group.name = 'railway';
    // Beside a narrower road the track moves in with everything else: the trains follow it.
    this.group.userData.trim = (map: RoadTrim) => (this.trim = map);
    // Dev preview: `group.userData.railways.soon()` sends the next train now.
    this.group.userData.railways = this;
    this.rng = mulberry32(site.route.def.seed + 991);
    this.wait = 40 + this.rng() * 150;
    if (!propAsset('rail_track') || !paths.length) return;
    for (const p of paths) this.buildLine(p);
    this.buildGates();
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
    let batch: { s: number; near: boolean; under: boolean }[] = [];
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
            bent[v + 1] -= SINK - 0.04;
            // At a level crossing the track runs on under the road: nothing of it over the asphalt
            // stands above the road's top (the crossing's own rails are drawn on it).
            if (b.under) {
              const nr = site.field.nearestRoad(bent[v], bent[v + 2]);
              if (nr && nr.i < site.route.count && nr.d < ROAD_HALF_WIDTH + UNDER_REACH) bent[v + 1] = Math.min(bent[v + 1], site.route.y[nr.i] + UNDER_TOP);
            }
            bent[v] -= mid.x;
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
    const gaps: [number, number][] = [];
    for (let k = 0; k < pieces; k++) {
      const sm = (k + 0.5) * TRACK_PIECE;
      const fl = flagAt(sm);
      if (fl === 3) {
        const last = gaps[gaps.length - 1];
        if (last && last[1] === k * TRACK_PIECE) last[1] = (k + 1) * TRACK_PIECE;
        else gaps.push([k * TRACK_PIECE, (k + 1) * TRACK_PIECE]);
      }
      if (fl === 2) {
        flushChunk();
        continue;
      }
      line.at(sm, _pose);
      const d = site.field.roadDistance(_pose.x, _pose.z);
      // A piece next to a crossing reaches over the asphalt too where the line crosses at a slant.
      batch.push({ s: sm, near: d < NEAR_BUILD, under: fl === 3 || d < TRACK_PIECE });
      if (batch.length >= CHUNK) flushChunk();
    }
    flushChunk();
    for (const [s0, s1] of gaps) this.levelCrossing(L, s0, s1);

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

  /**
   * Where the tracks cross the road, as road s spans (merged): a town's pavement stops there, so
   * the track runs on to the road's edge (`buildSettlements`).
   */
  roadGaps(): Record<number, [number, number][]> {
    // Measured where the bed meets the pavement on each side: at an angle the track crosses the
    // pavement metres along from where it crosses the road's middle.
    const { field, route } = this.site;
    const spans: Record<number, [number, number][]> = { [-1]: [], [1]: [] };
    for (const c of this.crossings) {
      const lo: Record<number, number> = { [-1]: Infinity, [1]: Infinity };
      const hi: Record<number, number> = { [-1]: -Infinity, [1]: -Infinity };
      for (let t = -30; t <= 30; t += 0.5) {
        c.line.line.at(c.s + t, _pose);
        const nx = -Math.sin(_pose.heading);
        const nz = Math.cos(_pose.heading);
        for (let w = -BED_HALF; w <= BED_HALF; w += 0.6) {
          const x = _pose.x + nx * w;
          const z = _pose.z + nz * w;
          const nr = field.nearestRoad(x, z);
          if (!nr || nr.i >= route.count || nr.d < ROAD_HALF_WIDTH - 0.5 || nr.d > FRONT + 1) continue;
          const side = (x - route.x[nr.i]) * -route.tz[nr.i] + (z - route.z[nr.i]) * route.tx[nr.i] < 0 ? -1 : 1;
          const rs = nr.i * ROUTE_DS;
          lo[side] = Math.min(lo[side], rs);
          hi[side] = Math.max(hi[side], rs);
        }
      }
      for (const side of [-1, 1]) {
        if (lo[side] <= hi[side]) spans[side].push([lo[side] - 0.5 * ROUTE_DS - 0.3, hi[side] + 0.5 * ROUTE_DS + 0.3]);
        else spans[side].push([c.roadS - c.along, c.roadS + c.along]);
      }
    }
    for (const side of [-1, 1]) {
      const list = spans[side].sort((a, b) => a[0] - b[0]);
      const out: [number, number][] = [];
      for (const g of list) {
        const last = out[out.length - 1];
        if (last && g[0] <= last[1]) last[1] = Math.max(last[1], g[1]);
        else out.push([g[0], g[1]]);
      }
      spans[side] = out;
    }
    return spans;
  }

  /**
   * A level crossing over the track's gap s0..s1 (the track's pieces run on under the road there):
   * on the asphalt the rails and their grooves set in the road; and on each side of the road, for the traffic coming to it, a half barrier, a St
   * Andrew's cross and a lamp box. A gap the line does not cross the road in gets nothing.
   */
  private levelCrossing(L: Line, s0: number, s1: number): void {
    const { route, field } = this.site;
    // Where in the gap the line is nearest the road's line, and is that a crossing.
    let best = Infinity;
    let sc = 0;
    let ri = -1;
    for (let s = s0; s <= s1; s += 0.5) {
      L.line.at(s, _pose);
      const nr = field.nearestRoad(_pose.x, _pose.z);
      if (nr && nr.d < best && nr.i < route.count) {
        best = nr.d;
        sc = s;
        ri = nr.i;
      }
    }
    if (ri >= 0) ri = outwardSample(this.site, ri);
    if (ri < 0 || best > 1.5 || !(L.path.crossings ?? []).some((c) => Math.abs(c - ri * ROUTE_DS) < 20)) return;

    // The deck: strips along the line, 1 m apart, each at the road's top on the asphalt and at the
    // rail tops beyond it.
    const pos: number[] = [];
    const col: number[] = [];
    const c = new THREE.Color();
    // Only over the asphalt: beside it the track's own rails run on to the road's edge.
    const strip = (lat0: number, lat1: number, lift: number, hex: number) => {
      c.setHex(hex);
      for (let s = s0; s < s1 - 0.01; s += 0.25) {
        const e = Math.min(s1, s + 0.25);
        const m = this.deckPoint(L, (s + e) / 2, (lat0 + lat1) / 2, 0);
        if (field.roadDistance(m[0], m[2]) > ROAD_HALF_WIDTH + 0.2) continue;
        const A = this.deckPoint(L, s, lat0, lift);
        const B = this.deckPoint(L, s, lat1, lift);
        const C = this.deckPoint(L, e, lat1, lift);
        const D = this.deckPoint(L, e, lat0, lift);
        pos.push(...A, ...B, ...C, ...A, ...C, ...D);
        for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
      }
    };
    const g = 0.7175;
    for (const side of [-1, 1]) {
      strip(side * g - 0.036, side * g + 0.036, 0.012, RAIL);
      // The flangeway: a dark groove on the inside of each rail.
      const inner = side * (g - 0.036);
      strip(Math.min(inner, inner - side * 0.07), Math.max(inner, inner - side * 0.07), 0.006, GROOVE);
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geom.computeVertexNormals();
    geom.computeBoundingSphere();
    const deck = new THREE.Mesh(geom, deckMaterial());
    deck.name = 'level-crossing';
    deck.receiveShadow = true;
    deck.matrixAutoUpdate = false;
    this.group.add(deck);

    // How far along the road the deck reaches each way, from the angle the line crosses at.
    L.line.at(sc, _pose);
    const lx = Math.cos(_pose.heading);
    const lz = Math.sin(_pose.heading);
    const sin = Math.max(0.35, Math.abs(lx * route.tz[ri] - lz * route.tx[ri]));
    this.crossings.push({ line: L, s: sc, roadS: ri * ROUTE_DS, reach: DECK_HALF / sin + 2.4, along: BED_HALF / sin + 0.3, gate: null });
  }

  /**
   * Barriers for each crossing, one set for the tracks that cross the road together (a double
   * line): on each side of the road for the traffic coming in, outside all their decks, a half
   * barrier, a St Andrew's cross and a lamp box.
   */
  private buildGates(): void {
    const { field } = this.site;
    const list = this.crossings.slice().sort((a, b) => a.roadS - b.roadS);
    for (let k = 0; k < list.length; ) {
      let m = k;
      while (m + 1 < list.length && list[m + 1].roadS - list[m].roadS < 30) m++;
      const group = list.slice(k, m + 1);
      const gate: Gate = { arms: [], up: 1, down: false };
      for (const c of group) c.gate = gate;
      // The tracks near the road, to keep the barriers and crosses off them.
      const track: number[] = [];
      for (const c of group) {
        for (let ds = -40; ds <= 40; ds += 1) {
          c.line.line.at(Math.max(0, Math.min(c.line.line.length, c.s + ds)), _pose);
          track.push(_pose.x, _pose.z);
        }
      }
      const clear = (x: number, z: number, room: number) => {
        for (let q = 0; q < track.length; q += 2) if (Math.hypot(track[q] - x, track[q + 1] - z) < room) return false;
        return true;
      };
      const fixed: THREE.BufferGeometry[] = [];
      for (const dir of [1, -1] as const) {
        // On the right of the traffic coming in, back from the crossing until clear of every track
        // (the line crosses at an angle, so off the road's middle it is further back).
        const side = dir;
        let sb = dir > 0 ? Math.min(...group.map((c) => c.roadS - c.reach)) : Math.max(...group.map((c) => c.roadS + c.reach));
        for (let k = 0; k < 60; k++) {
          const a = this.site.at(sb, side * (ROAD_HALF_WIDTH + 0.9));
          const b = this.site.at(sb - dir * 1.2, side * (ROAD_HALF_WIDTH + 2.0));
          if (clear(a.x, a.z, 3.2) && clear(b.x, b.z, 3.2)) break;
          sb -= dir * 0.5;
        }
        const post = this.site.at(sb, side * (ROAD_HALF_WIDTH + 0.9));
        const gy = field.heightAt(post.x, post.z);
        // The arm points across the lane, toward the road's middle.
        const ax = side * post.tz;
        const az = -side * post.tx;
        const yaw = Math.atan2(-az, ax);
        fixed.push(part(0.18, 1.1, 0.18, POST, post.x, gy + 0.55, post.z));
        const pivot = new THREE.Group();
        pivot.position.set(post.x, gy + 1.0, post.z);
        pivot.rotation.order = 'YZX';
        pivot.rotation.y = yaw;
        pivot.rotation.z = ARM_UP;
        const arm = new THREE.Mesh(barrierArm(), material('paint'));
        arm.castShadow = true;
        pivot.add(arm);
        this.group.add(pivot);
        gate.arms.push(pivot);
        // St Andrew's cross and the lamp box, a little further out, facing the traffic.
        const cp = this.site.at(sb - dir * 1.2, side * (ROAD_HALF_WIDTH + 2.0));
        const cy = field.heightAt(cp.x, cp.z);
        const face = Math.atan2(-dir * cp.tx, -dir * cp.tz);
        const local: THREE.BufferGeometry[] = [part(0.08, 2.9, 0.08, POST, 0, 1.45, 0), part(0.42, 0.22, 0.14, LAMP_BOX, 0, 1.85, 0.06)];
        for (const lamp of [-0.12, 0.12]) local.push(part(0.1, 0.1, 0.04, RED, lamp, 1.85, 0.15));
        for (const roll of [Math.PI / 4, -Math.PI / 4]) {
          local.push(part(1.25 * GROW_CROSS, 0.24 * GROW_CROSS, 0.03, RED, 0, 2.55, 0.06, roll));
          local.push(part(1.13 * GROW_CROSS, 0.13 * GROW_CROSS, 0.03, WHITE, 0, 2.55, 0.085, roll));
        }
        const g2 = merge(local);
        g2.rotateY(face);
        g2.translate(cp.x, cy, cp.z);
        fixed.push(g2);
        this.site.occupy(post.x, post.z, 0, 1.2, 1.2, 0);
        this.site.occupy(cp.x, cp.z, 0, 1.2, 1.2, 0);
      }
      // One static piece per crossing (the props are filed by where a piece stands).
      this.site.props.addWorld(merge(fixed), 'paint');
      this.gates.push(gate);
      k = m + 1;
    }
  }

  /** A point on the crossing deck: `lat` off the line at s, on the asphalt's top or the rail tops. */
  private deckPoint(L: Line, s: number, lat: number, lift: number): number[] {
    const { route, field } = this.site;
    L.line.at(s, _front);
    const nx = -Math.sin(_front.heading);
    const nz = Math.cos(_front.heading);
    const x = _front.x + nx * lat;
    const z = _front.z + nz * lat;
    const nr = field.nearestRoad(x, z);
    const rail = _front.y + RAIL_DRAWN;
    const road = nr && nr.i < route.count ? route.y[nr.i] + ROAD_LIFT + 0.02 : rail;
    const t = nr ? smoothstep(ROAD_HALF_WIDTH + 0.3, ROAD_HALF_WIDTH + 3.5, nr.d) : 1;
    return [x, road + (rail - road) * t + lift, z];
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
        // Placed every frame (update), so its model stays as it is.
        m.userData.fits = true;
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
    this.moveBarriers(dt);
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

  /** Barriers down from ARM_WARN before the train's front reaches a crossing until its tail is past. */
  private moveBarriers(dt: number): void {
    for (let i = 0; i < this.gates.length; i++) this.gates[i].down = false;
    if (this.active) {
      const len = this.trainLen();
      for (let i = 0; i < this.crossings.length; i++) {
        const c = this.crossings[i];
        if (c.line !== this.active || !c.gate) continue;
        const front = this.dir * (c.s - this.head);
        if (front < ARM_WARN && front + len > -10) c.gate.down = true;
      }
    }
    for (let i = 0; i < this.gates.length; i++) {
      const g = this.gates[i];
      const want = g.down ? 0 : 1;
      if (g.up === want) continue;
      g.up = want > g.up ? Math.min(want, g.up + ARM_SPEED * dt) : Math.max(want, g.up - ARM_SPEED * dt);
      const a = ARM_UP * (0.5 - 0.5 * Math.cos(g.up * Math.PI));
      for (let k = 0; k < g.arms.length; k++) g.arms[k].rotation.z = a;
    }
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
      if (this.trim) {
        this.trim.move(_front.x, _front.z, _front);
        this.trim.move(_rear.x, _rear.z, _rear);
      }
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
