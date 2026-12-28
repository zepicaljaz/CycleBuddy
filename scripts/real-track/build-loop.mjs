// Builds a real loop (a closed lap on real roads) for the game.
//   node scripts/real-track/build-loop.mjs belltower-hills
// Config: scripts/real-track/loops.mjs. Method and choices: docs/REAL_ROADS.md → "Real loops".
//
// build.mjs makes one published climb, up and back down. A loop has no published profile
// for most of its road, so (decided 2026-12-09, docs/FREE_RIDE_LOOPS.md section 3) the road
// height comes from open elevation data: sampled along the line, smoothed, carried straight
// over bridges and tunnels, and kept under the trainer limit.
//
// Output: src/routes/real/loops/<id>.json (road, sections, climbs, towns, scenery) and
// src/assets/terrain/<id>.bin (height grids, same format as the real climbs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { demSampler } from './dem.mjs';
import { projection } from './geo.mjs';
import { LOOPS } from './loops.mjs';
import { ROUTES } from './routes.mjs';
import { buildCover } from './cover.mjs';
import { seaRings, simplifyRing } from './sea.mjs';
import { roadHeights, ROAD_HEIGHT_SOURCES } from './roadheight.mjs';
import { buildRivers } from './rivers.mjs';
import { highestLevel } from './lakelevel.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const id = process.argv[2];
// A real route (list A, routes.mjs) or a landscape loop (list B, loops.mjs).
const REAL = id in ROUTES;
const cfg = ROUTES[id] ?? LOOPS[id];
if (!cfg) throw new Error(`unknown loop "${id}"; known: ${[...Object.keys(LOOPS), ...Object.keys(ROUTES)].join(', ')}`);
const OUT_DIR = REAL ? 'src/routes/real/routes' : 'src/routes/real/loops';

// Trainer limit is 16 %; keep a margin for the 2 m resampling in the game.
const MAX_GRADE = 0.155;
// Road height smoothing (Gaussian sigma, metres). The DEM is ~30 m data: shorter ramps are noise.
// With a 1 m model (`cfg.lidar`) the data is the road's own ground: far less smoothing.
const SIGMA_Y = Number(process.env.SIGMA_Y) || cfg.sigmaY || (cfg.lidar ? 12 : 45);

// ---------------------------------------------------------------- the road line (OpenStreetMap via BRouter)
const cacheFile = path.join(ROOT, `data/osm/loop-${id}.json`);
if (!fs.existsSync(cacheFile)) {
  const pts = [...cfg.via, cfg.via[0]];
  const url = `https://brouter.de/brouter?lonlats=${pts.map((p) => p.join(',')).join('%7C')}&profile=${cfg.profile ?? 'fastbike'}&alternativeidx=0&format=geojson`;
  for (let tries = 0; ; tries++) {
    const text = await (await fetch(url, { headers: { 'User-Agent': 'route-research/1.0' } })).text();
    if (text.startsWith('{')) { fs.writeFileSync(cacheFile, text); break; }
    if (tries > 4) throw new Error('BRouter: ' + text.slice(0, 200));
    await new Promise((r) => setTimeout(r, 3000));
  }
}
const geo = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
const feature = geo.features[0];
const msgs = feature.properties.messages;
const head = msgs[0];
const col = (name) => head.indexOf(name);

// Paved and rideable: stop on anything that is not (the user wants paved road only). A lane or
// cycle path mapped as track or path counts when its surface is asphalt or concrete: it rides
// and looks like a narrow road. Gravel, earth, unknown surfaces and footways do not.
{
  const bad = [];
  let at = 0;
  for (const row of msgs.slice(1)) {
    const m = +row[col('Distance')], tags = row[col('WayTags')];
    const paved = /surface=(asphalt|concrete|paved|concrete:plates)/.test(tags);
    // `surfaceOk` in a config: [lon, lat, why] spots on the main road whose mapped surface is
    // wrong or a short paved feature (a speed table tagged fine_gravel), each checked by hand.
    const lon = row[col('Longitude')] / 1e6, lat = row[col('Latitude')] / 1e6;
    const excused = (cfg.surfaceOk ?? []).some(([x, z]) => Math.hypot((x - lon) * 111320 * Math.cos((lat * Math.PI) / 180), (z - lat) * 111320) < 30);
    if (!excused && !cfg.allPaved && (/surface=(unpaved|gravel|compacted|fine_gravel|ground|dirt|earth|sand|grass|pebblestone|wood)/.test(tags) || /highway=(footway|bridleway|steps)/.test(tags) || (/highway=(track|path|cycleway)/.test(tags) && !paved))) {
      bad.push(`km ${(at / 1000).toFixed(2)} ${m} m: ${tags}`);
    }
    at += m;
  }
  if (bad.length) throw new Error(`not paved road:\n  ${bad.join('\n  ')}\nMove the via points onto paved road.`);
}

const near = (a, b) => Math.hypot((a[0] - b[0]) * 111320 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 111320) < 4;
let ll = [];
{
  // A dead end ridden out and back (the router reaching a via point off the road): cut, and
  // say where and how long, so a real route's via points can be moved onto its road.
  const mOf = (a, b) => Math.hypot((a[0] - b[0]) * 111320 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 111320);
  let spur = 0, spurAt = null;
  for (const p of feature.geometry.coordinates) {
    if (ll.length && near(p, ll.at(-1))) continue;
    if (ll.length > 1 && near(p, ll.at(-2))) { const q = ll.pop(); spur += 2 * mOf(q, ll.at(-1)); spurAt ??= q; continue; }
    if (spur > 0) { console.log(`dead end cut: ${Math.round(spur)} m out and back, tip ${spurAt[0].toFixed(5)},${spurAt[1].toFixed(5)}`); spur = 0; spurAt = null; }
    ll.push(p);
  }
}
if (near(ll[0], ll.at(-1))) ll.pop();

// `spurs: [[lonA, latA, lonB, latB]]`: a finger of road the router rode out and back, its two legs side by side
// (7 m apart: the road drawn twice). The line goes from A straight to B, where the two junctions on the main road are.
// data/loops/replacements/findneedles.mjs finds them; loops.test.ts fails on any left.
for (const [lonA, latA, lonB, latB] of cfg.spurs ?? []) {
  const nearest = (lon, lat) => ll.reduce((best, p, i) => { const d = Math.hypot((p[0] - lon) * 111320 * Math.cos((lat * Math.PI) / 180), (p[1] - lat) * 111320); return d < best.d ? { d, i } : best; }, { d: Infinity, i: -1 });
  const a = nearest(lonA, latA), b = nearest(lonB, latB);
  const [from, to] = a.i < b.i ? [a.i, b.i] : [b.i, a.i];
  if (a.d > 15 || b.d > 15 || to - from < 2) throw new Error(`spurs: ${lonA},${latA} to ${lonB},${latB} is not on the line (${a.d.toFixed(0)} and ${b.d.toFixed(0)} m away)`);
  let m = 0;
  for (let i = from + 1; i <= to; i++) m += Math.hypot((ll[i][0] - ll[i - 1][0]) * 111320 * Math.cos((ll[0][1] * Math.PI) / 180), (ll[i][1] - ll[i - 1][1]) * 111320);
  console.log(`spur cut: ${Math.round(m)} m of road out and back at ${ll[from][0].toFixed(5)},${ll[from][1].toFixed(5)}`);
  ll.splice(from + 1, to - from);
}

// A turn taken through a junction's slip-road loop (link ramp round under the road, a roundabout
// and back): the line crosses itself within a short way. Cut the circle at the crossing.
{
  const kx = 111320 * Math.cos((ll[0][1] * Math.PI) / 180), ky = 110540;
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let again = true; again;) {
    again = false;
    const P = ll.map(([lo, la]) => [lo * kx, la * ky]);
    for (let i = 0; i < P.length - 1 && !again; i++) {
      let way = 0;
      // On a planned loop also a longer detour that comes back to the same point: it would ride
      // the road to it twice, at two heights (1.6 km of it on Jura Crest).
      for (let j = i + 1; j < P.length - 1 && way < (cfg.design ? 3000 : 800); j++) {
        way += Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]);
        if (j < i + 2) continue;
        if (cfg.design && way > 30 && near(ll[i], ll[j])) {
          console.log(`junction loop cut, road ridden twice: ${Math.round(way)} m at ${ll[i][0].toFixed(5)},${ll[i][1].toFixed(5)}`);
          ll.splice(i + 1, j - i);
          again = true;
          break;
        }
        if (way >= 800) continue;
        const a = P[i], b = P[i + 1], c = P[j], e = P[j + 1];
        const ab = cr(a, b, c) * cr(a, b, e), ce = cr(c, e, a) * cr(c, e, b);
        if (ab >= 0 || ce >= 0) continue;
        const t = cr(c, e, a) / (cr(c, e, a) - cr(c, e, b));
        const x = [ll[i][0] + t * (ll[i + 1][0] - ll[i][0]), ll[i][1] + t * (ll[i + 1][1] - ll[i][1])];
        console.log(`junction loop cut: ${Math.round(way)} m at ${x[0].toFixed(5)},${x[1].toFixed(5)}`);
        ll.splice(i + 1, j - i, x);
        again = true;
        break;
      }
    }
  }
}

// Bridges and tunnels: the DEM sees the valley floor or the hill, not the deck.
const carried = []; // [lon, lat, lon, lat] of each bridge or tunnel, start and end
{
  let prev = null;
  for (const row of msgs.slice(1)) {
    const end = [+row[col('Longitude')] / 1e6, +row[col('Latitude')] / 1e6];
    if (prev && /(bridge|tunnel)=(yes|viaduct|building_passage|culvert)/.test(row[col('WayTags')])) carried.push([...prev, ...end]);
    prev = end;
  }
}

const lat0 = ll.reduce((a, p) => a + p[1], 0) / ll.length;
const lon0 = ll.reduce((a, p) => a + p[0], 0) / ll.length;
const { toXZ, toLL } = projection(lat0, lon0);

// ---------------------------------------------------------------- 1 m line, corners rounded (a closed ring)
function resampleRing(pts, step) {
  const ring = [...pts, pts[0]];
  const out = [ring[0]];
  let carry = 0;
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    let t = step - carry;
    while (t <= len) { out.push({ x: a.x + ((b.x - a.x) * t) / len, z: a.z + ((b.z - a.z) * t) / len }); t += step; }
    carry = len - (t - step);
  }
  if (Math.hypot(out.at(-1).x - out[0].x, out.at(-1).z - out[0].z) < step * 0.5) out.pop();
  return out;
}
const blurRing = (pts, sigma, mask) => {
  const n = pts.length, r = Math.ceil(sigma * 3), w = [];
  for (let k = -r; k <= r; k++) w.push(Math.exp(-(k * k) / (2 * sigma * sigma)));
  return pts.map((p, i) => {
    if (mask && !mask[i]) return p;
    let sx = 0, sz = 0, sw = 0;
    for (let k = -r; k <= r; k++) { const q = pts[(i + k + n) % n]; sx += q.x * w[k + r]; sz += q.z * w[k + r]; sw += w[k + r]; }
    return { x: sx / sw, z: sz / sw };
  });
};
const curvature = (p, i) => {
  const n = p.length, a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
  let d = Math.atan2(c.z - b.z, c.x - b.x) - Math.atan2(b.z - a.z, b.x - a.x);
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return (d / Math.hypot(c.x - a.x, c.z - a.z)) * 2;
};
/**
 * A centripetal Catmull-Rom curve through every mapped node (a closed ring), at most `step`
 * metres between points: where OpenStreetMap maps a winding road with nodes 20-100 m apart
 * (Old La Honda), the straight pieces between them meet in kinks the real road does not have.
 * The curve passes through each mapped node and stays straight where the nodes are in line.
 */
function splineRing(pts, step) {
  const p = pts.filter((q, i) => i === 0 || Math.hypot(q.x - pts[i - 1].x, q.z - pts[i - 1].z) > 0.05);
  const n = p.length, out = [];
  for (let i = 0; i < n; i++) {
    const p0 = p[(i - 1 + n) % n], p1 = p[i], p2 = p[(i + 1) % n], p3 = p[(i + 2) % n];
    const t01 = Math.sqrt(Math.hypot(p1.x - p0.x, p1.z - p0.z)) || 1e-3;
    const t12 = Math.sqrt(Math.hypot(p2.x - p1.x, p2.z - p1.z)) || 1e-3;
    const t23 = Math.sqrt(Math.hypot(p3.x - p2.x, p3.z - p2.z)) || 1e-3;
    const m1 = {}, m2 = {};
    for (const c of ['x', 'z']) {
      m1[c] = t12 * ((p1[c] - p0[c]) / t01 - (p2[c] - p0[c]) / (t01 + t12) + (p2[c] - p1[c]) / t12);
      m2[c] = t12 * ((p2[c] - p1[c]) / t12 - (p3[c] - p1[c]) / (t12 + t23) + (p3[c] - p2[c]) / t23);
    }
    const k = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / step));
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
      out.push({ x: h00 * p1.x + h10 * m1.x + h01 * p2.x + h11 * m2.x, z: h00 * p1.z + h10 * m1.z + h01 * p2.z + h11 * m2.z });
    }
  }
  return out;
}
/**
 * Widens every hairpin (the road turns 95° or more within 50 m) of a 1 m ring in place: near the
 * apex each leg moves sideways, away from the other, until they stand 2·R apart, easing back to the
 * mapped line 70 m on. Returns 1 for the points at a hairpin.
 */
function widenHairpins(pts, R) {
  const n = pts.length, P = pts.map((p) => ({ x: p.x, z: p.z }));
  const head = (i) => Math.atan2(P[(i + 3 + n) % n].z - P[(i - 3 + n) % n].z, P[(i + 3 + n) % n].x - P[(i - 3 + n) % n].x);
  const wrap = (d) => d - 2 * Math.PI * Math.round(d / (2 * Math.PI));
  const sweep = new Float64Array(n);
  for (let i = 0; i < n; i++) { let t = 0; for (let k = -25; k < 25; k += 5) t += wrap(head(i + k + 5) - head(i + k)); sweep[i] = Math.abs(t); }
  const apexes = [];
  for (let i = 0; i < n; i++) {
    if (sweep[i] < (95 * Math.PI) / 180) continue;
    // The middle of the run of hairpin points.
    let j = i;
    while (j + 1 < n && sweep[j + 1] >= (95 * Math.PI) / 180) j++;
    apexes.push(Math.round((i + j) / 2));
    i = j + 15;
  }
  const mark = new Uint8Array(n);
  const ease = (t) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
  apexes.forEach((a, k) => {
    for (let d = -40; d <= 40; d++) mark[(a + d + n) % n] = 1;
    const gap = Math.min(k ? a - apexes[k - 1] : 1e9, k + 1 < apexes.length ? apexes[k + 1] - a : 1e9);
    const reach = Math.max(30, Math.min(70, gap * 0.75)), full = Math.min(18, reach / 2);
    const A = P[a], B = P[(a - 25 + n) % n], C = P[(a + 25) % n];
    let ux = (B.x + C.x) / 2 - A.x, uz = (B.z + C.z) / 2 - A.z;
    const len = Math.hypot(ux, uz);
    if (len < 2) return;
    const vx = -uz / len, vz = ux / len;
    const at = (d) => { const q = P[(a + d + n) % n]; return (q.x - A.x) * vx + (q.z - A.z) * vz; };
    const side = Math.sign(at(20) - at(-20)) || 1;
    const push = Math.max(0, R - Math.abs(at(20) - at(-20)) / 2);
    for (let d = -Math.floor(reach); d <= reach; d++) {
      const ad = Math.abs(d);
      const w = ad < full ? ease(ad / full) : 1 - ease((ad - full) / (reach - full));
      const q = pts[(a + d + n) % n];
      q.x += side * Math.sign(d) * push * w * vx;
      q.z += side * Math.sign(d) * push * w * vz;
    }
  });
  console.log(`hairpins widened: ${apexes.length}`);
  return mark;
}
const mapped = ll.map((p) => toXZ({ lon: p[0], lat: p[1] }));
// routes.mjs `roundBends`: bends rounded through the mapped nodes (see splineRing).
let line = blurRing(resampleRing(cfg.roundBends ? splineRing(mapped, 1) : mapped, 1), 2.5);
// A real route keeps its bends as mapped, like the real climbs (`minRadius: 0` in build.mjs): opening
// the mapped hairpins to 7 m took 0.5 km off the 7.7 km descent of the Coll de Sóller.
// Planned loops: hairpins are first widened outward (the legs move apart near the apex, so the
// switchback stays where it is), then corners open to 11 m and hairpins to 8 m. Blurring alone
// opened a hairpin by cutting its top off.
const atHairpin = cfg.design ? widenHairpins(line, 11) : null;
const MIN_RADIUS = process.env.MIN_RADIUS !== undefined ? +process.env.MIN_RADIUS : cfg.minRadius ?? (REAL ? 0 : 7);
const minAt = (i, n) => (!atHairpin ? MIN_RADIUS : atHairpin[Math.min(atHairpin.length - 1, Math.round((i * atHairpin.length) / n))] ? 8 : 11);
for (let pass = 0; pass < (cfg.design ? 400 : 40) && MIN_RADIUS > 0; pass++) {
  const n = line.length, tight = new Uint8Array(n);
  let any = 0;
  for (let i = 0; i < n; i++) {
    if (Math.abs(curvature(line, i)) > 1 / minAt(i, n)) { for (let k = -12; k <= 12; k++) tight[(i + k + n) % n] = 1; any++; }
  }
  if (!any) break;
  line = blurRing(line, 2, tight);
}
line = resampleRing(line, 1);
const N = line.length;
const L = N; // metres, 1 m apart
console.log(`line: ${(L / 1000).toFixed(2)} km (router ${(feature.properties['track-length'] / 1000).toFixed(2)} km before cutting dead ends)`);

// ---------------------------------------------------------------- road height
const box = { south: 90, north: -90, west: 180, east: -180 };
for (const p of ll) { box.south = Math.min(box.south, p[1]); box.north = Math.max(box.north, p[1]); box.west = Math.min(box.west, p[0]); box.east = Math.max(box.east, p[0]); }
const grow = (b, km) => {
  const dLat = km / 111.32, dLon = km / (111.32 * Math.cos((lat0 * Math.PI) / 180));
  return { south: b.south - dLat, north: b.north + dLat, west: b.west - dLon, east: b.east + dLon };
};
const cache = path.join(ROOT, 'data/dem-cache');
const FINE_KM = 4, COARSE_KM = 15;
const demFine = await demSampler(grow(box, FINE_KM + 0.5), 13, cache);
const demCoarse = await demSampler(grow(box, COARSE_KM + 0.5), 11, cache);
const demAtXZ = (x, z, dem = demFine) => { const p = toLL(x, z); return dem(p.lat, p.lon); };
const demRoad = line.map((p) => demAtXZ(p.x, p.z));
// The 30 m tiles under the road, kept for pulling the height grids onto the road: with `cfg.lidar`
// demRoad becomes the road's own ground, and the grids (still the tiles) must move by the
// difference between the two, or a road 20-30 m off the tiles meets the ground on a long ramp.
const demTile = demRoad.slice();
// A real route with `cfg.lidar` (a source in roadheight.mjs: 'ign-fr', 'ign-es') takes the road
// height from that national 1-5 m model, every 10 m along the line. The 30 m tiles mix a lake or
// a cliff into a shore road (a 13 % pitch on the flat Annecy lake road); these are the road's own
// ground. Points from a service are cached in data/osm/loop-<id>-<source>.json, tiles in
// data/dem-cache. Bare earth: bridges and tunnels are carried straight below.
if (cfg.lidar) {
  const STEP = 10, idx = [];
  for (let i = 0; i < N; i += STEP) idx.push(i);
  const pts = idx.map((i) => { const p = toLL(line[i].x, line[i].z); return [+p.lon.toFixed(6), +p.lat.toFixed(6)]; });
  const lids = [cfg.lidar].flat();
  for (const l of lids) if (!ROAD_HEIGHT_SOURCES[l]) throw new Error(`unknown lidar source ${l}`);
  const src = { name: lids.map((l) => ROAD_HEIGHT_SOURCES[l].name).join(' + '), cache: lids.some((l) => ROAD_HEIGHT_SOURCES[l].cache === 'points') ? 'points' : 'tiles' };
  let z;
  if (src.cache === 'points') {
    const lidarFile = path.join(ROOT, `data/osm/loop-${id}-${cfg.lidar === 'ign-fr' ? 'rgealti' : lids.join('+')}.json`);
    let got = fs.existsSync(lidarFile) ? JSON.parse(fs.readFileSync(lidarFile, 'utf8')) : null;
    if (!got || got.n !== pts.length || JSON.stringify(got.first) !== JSON.stringify(pts[0])) {
      const zz = await roadHeights(cfg.lidar, pts, cache);
      got = { n: pts.length, first: pts[0], step: STEP, source: src.name, z: Array.from(zz, (v) => (Number.isFinite(v) ? +v.toFixed(2) : null)) };
      fs.writeFileSync(lidarFile, JSON.stringify(got));
    }
    z = got.z.map((v) => (v == null || v < -1000 ? NaN : v));
  } else z = Array.from(await roadHeights(cfg.lidar, pts, cache));
  // Short holes in a survey (under 250 m) are carried across from its own heights on both sides:
  // the 30 m tiles there stand metres higher or lower and made a step.
  if (cfg.fine?.lidar) for (let k = 0; k < z.length; k++) {
    if (Number.isFinite(z[k]) || !k) continue;
    let e = k; while (e < z.length && !Number.isFinite(z[e])) e++;
    if (e < z.length && (e - k) * STEP <= 250) for (let q = k, za = z[k - 1]; q < e; q++) z[q] = za + ((z[e] - za) * (q - k + 1)) / (e - k + 1);
    k = e;
  }
  let holes = 0, worst = 0;
  for (let k = 0; k < idx.length; k++) {
    const a = idx[k], b = idx[k + 1] ?? N, za = z[k], zb = z[(k + 1) % idx.length];
    for (let i = a; i < b; i++) {
      if (!Number.isFinite(za) || !Number.isFinite(zb)) { holes++; continue; }
      const v = za + ((zb - za) * (i - a)) / (b - a);
      worst = Math.max(worst, Math.abs(v - demRoad[i]));
      demRoad[i] = v;
    }
  }
  console.log(`road height: ${src.name} every ${STEP} m${holes ? `, ${holes} m without data (30 m tiles there)` : ''}; up to ${worst.toFixed(1)} m from the 30 m tiles`);
}

const nearestIndex = (lon, lat) => {
  const q = toXZ({ lon, lat });
  let best = 0, bd = Infinity;
  for (let i = 0; i < N; i += 2) { const d = (line[i].x - q.x) ** 2 + (line[i].z - q.z) ** 2; if (d < bd) { bd = d; best = i; } }
  return { i: best, d: Math.sqrt(bd) };
};
// A real route: BRouter gives no bridge or tunnel tags, so the ways tagged bridge or tunnel within
// 20 m of the line (the same Overpass answer works.mjs uses, data/osm/route-<id>-works.json) mark
// where the line runs along one (within 5 m and parallel), and those stretches are carried
// straight. With 1 m ground heights this matters most: over a tunnel the ground is the mountain.
if (REAL) {
  const rel = `data/osm/route-${id}-works.json`, file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) {
    const pts = [];
    for (let i = 0; i < N; i += 8) { const p = toLL(line[i].x, line[i].z); pts.push(`${p.lat.toFixed(6)},${p.lon.toFixed(6)}`); }
    const q = `[out:json][timeout:180];(way(around:20,${pts.join(',')})[highway][bridge];way(around:20,${pts.join(',')})[highway][tunnel];);out tags geom;`;
    let text = '';
    for (let k = 0; k < 9 && !text.startsWith('{'); k++) {
      const host = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'][k % 3];
      try { text = await (await fetch(host, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'User-Agent': 'route-research/1.0', 'Content-Type': 'application/x-www-form-urlencoded' } })).text(); } catch { /* next */ }
      if (!text.startsWith('{')) await new Promise((r) => setTimeout(r, 4000 + 3000 * k));
    }
    if (!text.startsWith('{')) throw new Error('Overpass did not answer for the bridges and tunnels; try again later');
    fs.writeFileSync(file, JSON.stringify({ source: '© OpenStreetMap contributors (ODbL). Overpass, ways tagged bridge or tunnel near the route.', fetched: new Date().toISOString().slice(0, 10), elements: JSON.parse(text).elements }));
  }
  const segs = [];
  for (const w of JSON.parse(fs.readFileSync(file, 'utf8')).elements) {
    const t = w.tags ?? {};
    if (!/^(yes|viaduct|cantilever|covered|avalanche_protector|building_passage)$/.test(t.bridge ?? '') && !/^(yes|avalanche_protector)$/.test(t.tunnel ?? '')) continue;
    // Only a road for cars is the route's own structure: not a footway, path, track, cycle path
    // or car park beside or under it (Annecy's lakeside footway tunnels, Girona's car park).
    if (!/^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street)(_link)?$/.test(t.highway ?? '')) continue;
    const g = (w.geometry ?? []).map((p) => toXZ({ lon: p.lon, lat: p.lat }));
    for (let k = 1; k < g.length; k++) segs.push([g[k - 1], g[k]]);
  }
  const onStructure = new Uint8Array(N);
  for (const [a, b] of segs) {
    const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
    if (L2 < 1) continue;
    const x0 = Math.min(a.x, b.x) - 6, x1 = Math.max(a.x, b.x) + 6, z0 = Math.min(a.z, b.z) - 6, z1 = Math.max(a.z, b.z) + 6;
    for (let i = 0; i < N; i++) {
      const p = line[i];
      if (p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1) continue;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2));
      if (Math.hypot(a.x + t * dx - p.x, a.z + t * dz - p.z) > 5) continue;
      const q = line[(i + 1) % N], ux = q.x - p.x, uz = q.z - p.z;
      if (Math.abs(ux * dx + uz * dz) / (Math.hypot(ux, uz) * Math.sqrt(L2) || 1) < 0.9) continue; // crossing under or over, not along
      onStructure[i] = 1;
    }
  }
  let runs = 0;
  for (let i = 0; i < N; i++) {
    if (!onStructure[i] || onStructure[(i - 1 + N) % N]) continue;
    let j = i; while (onStructure[(j + 1) % N] && j - i < N) j++;
    if (j - i < 3) continue;
    const pa = toLL(line[i].x, line[i].z), pb = toLL(line[j % N].x, line[j % N].z);
    carried.push([pa.lon, pa.lat, pb.lon, pb.lat]);
    runs++;
  }
  console.log(`bridges and tunnels from OSM along the line: ${runs}`);
}
let raw = demRoad.slice();
const onWork = new Uint8Array(N);
for (const [lo1, la1, lo2, la2] of carried) {
  const a = nearestIndex(lo1, la1), b = nearestIndex(lo2, la2);
  if (a.d > 30 || b.d > 30) continue;
  const s = Math.min(a.i, b.i) - 15, e = Math.max(a.i, b.i) + 15, span = e - s;
  if (span > N / 2) continue; // across the start: rare, skip
  const y0 = demRoad[(s + N) % N], y1 = demRoad[e % N];
  for (let k = 0; k <= span; k++) { raw[(s + k + N) % N] = y0 + ((y1 - y0) * k) / span; onWork[(s + k + N) % N] = 1; }
}
console.log(`bridges and tunnels carried straight: ${carried.length}`);

const smoothRing = (arr, sigma) => {
  const n = arr.length, r = Math.ceil(sigma * 3), w = [];
  for (let k = -r; k <= r; k++) w.push(Math.exp(-(k * k) / (2 * sigma * sigma)));
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = 0, sw = 0; for (let k = -r; k <= r; k += 1) { s += arr[(i + k + n) % n] * w[k + r]; sw += w[k + r]; } out[i] = s / sw; }
  return out;
};
// Total-variation denoising round the ring (Chambolle's dual projection, on 5 m points): the
// DEM along a valley or forest road wobbles by a few metres every few hundred metres, and each
// wobble counts as climbing. TV removes bumps whose area (height × length) is under about
// 2·TV_LAMBDA m² and keeps the long climbs and descents; a Gaussian then rounds the steps it leaves.
const TV_LAMBDA = Number(process.env.TV_LAMBDA) || cfg.tvLambda || (cfg.lidar ? 40 : 300);
function tvRing(src, lambda) {
  const n = src.length, p = new Float64Array(n), x = new Float64Array(n), tau = 0.24;
  for (let it = 0; it < 6000; it++) {
    for (let i = 0; i < n; i++) x[i] = src[i] - lambda * (p[(i - 1 + n) % n] - p[i]);
    for (let i = 0; i < n; i++) p[i] = Math.max(-1, Math.min(1, p[i] + (tau / lambda) * (x[(i + 1) % n] - x[i])));
  }
  for (let i = 0; i < n; i++) x[i] = src[i] - lambda * (p[(i - 1 + n) % n] - p[i]);
  return x;
}
let y;
{
  const pre = smoothRing(raw, 15);
  const K = 5, m = Math.floor(N / K);
  const coarseY = new Float64Array(m);
  for (let j = 0; j < m; j++) coarseY[j] = pre[j * K];
  const tv = tvRing(coarseY, TV_LAMBDA / K);
  const back = new Float64Array(N);
  for (let i = 0; i < N; i++) { const f = i / K, j = Math.floor(f) % m, t = f - Math.floor(f); back[i] = tv[j] * (1 - t) + tv[(j + 1) % m] * t; }
  y = smoothRing(back, SIGMA_Y);
}
// `design: true`: the planned profile (design/<id>.json, points along the road with the height the
// user approved) replaces the height from the elevation data. Each point is matched to the line in
// riding order; where the line runs elsewhere than the plan did, the height goes straight across.
// A planned climb as steady pitches: blocks of about 600 m at one gradient each (the planned
// profile's average there, in half percents, kept off the colour edges at 5, 8 and 11 %), blended
// over ~100 m, plus the config's steep ramps (`ramps: [km from the foot, metres, %]`). The foot
// and the top keep their heights.
function steadyClimb(a, b, climb) {
  const L = b - a, total = y[b] - y[a];
  const ramps = (climb.ramps ?? []).map(([km, len, pct]) => ({ from: Math.round(km * 1000), to: Math.round(km * 1000) + len, g: pct / 100 }));
  const free = [];
  let at = 0;
  for (const r of [...ramps, { from: L, to: L }]) {
    const len = r.from - at;
    if (len < 0 || r.to > L) throw new Error(`${climb.name}: ramps overlap or run past the top`);
    const n = len > 0 ? Math.max(1, Math.round(len / 600)) : 0;
    for (let j = 0; j < n; j++) {
      const from = at + Math.round((len * j) / n), to = at + Math.round((len * (j + 1)) / n);
      free.push({ from, to, g: (y[a + to] - y[a + from]) / (to - from) });
    }
    at = r.to;
  }
  const gainOf = (list) => list.reduce((p, q) => p + q.g * (q.to - q.from), 0);
  const freeLen = free.reduce((p, q) => p + q.to - q.from, 0);
  const level = () => (total - gainOf(ramps) - gainOf(free)) / freeLen;
  let shift = level();
  // No pitch over 2 % from the climb's own average: the steep stuff is the ramps'.
  const mean = (total - gainOf(ramps)) / freeLen;
  for (const q of free) {
    const g = Math.max(0.035, mean - 0.02, Math.min(0.105, mean + 0.02, q.g + shift));
    let s = Math.round(g * 200) / 200;
    if ([0.05, 0.08, 0.105].some((e) => Math.abs(s - e) < 0.002)) s += g >= s ? 0.005 : -0.005;
    q.g = s;
  }
  shift = level();
  for (const q of free) q.g += shift;
  const g = new Float64Array(L);
  for (const q of [...free, ...ramps]) g.fill(q.g, q.from, q.to);
  const SIG = 30, R = 90, w = [];
  for (let k = -R; k <= R; k++) w.push(Math.exp(-(k * k) / (2 * SIG * SIG)));
  const soft = new Float64Array(L);
  for (let i = 0; i < L; i++) { let s = 0, sw = 0; for (let k = -R; k <= R; k++) { s += g[Math.max(0, Math.min(L - 1, i + k))] * w[k + R]; sw += w[k + R]; } soft[i] = s / sw; }
  const err = (total - soft.reduce((p, q) => p + q, 0)) / L;
  let h = y[a];
  for (let i = 0; i < L; i++) { y[a + i] = h; h += soft[i] + err; }
  console.log(`${climb.name}: ${free.length} steady pitches ${(Math.min(...free.map((q) => q.g)) * 100).toFixed(1)}–${(Math.max(...free.map((q) => q.g)) * 100).toFixed(1)} %${ramps.length ? `, ramps ${ramps.map((r) => (r.g * 100).toFixed(1)).join(', ')} %` : ''}`);
}
const design = cfg.design ? JSON.parse(fs.readFileSync(path.join(ROOT, `scripts/real-track/design/${id}.json`), 'utf8')) : null;
if (design) {
  const anchors = [];
  let used = 0;
  design.points.forEach(([lon, lat, h], k) => {
    let { i, d } = nearestIndex(lon, lat);
    if (d > 150) return;
    const last = anchors.at(-1);
    // The first points can match just behind the start, at the far end of the ring.
    if (!last && i > N / 2) i = 0;
    // In order along the line: a match far ahead or behind is another road passing close by.
    if (last && (i <= last.i || i - last.i > (k - last.k) * 100 * 1.6 + 1500)) return;
    anchors.push({ i, k, h });
    used++;
  });
  console.log(`design: ${used} of ${design.points.length} planned points on the line`);
  if (used < design.points.length * 0.6) throw new Error('the line does not follow the planned road: move the via points');
  const next = new Float64Array(N);
  anchors.forEach((a, k) => {
    const b = anchors[(k + 1) % anchors.length];
    const span = (b.i - a.i + N) % N || N;
    for (let j = 0; j < span; j++) next[(a.i + j) % N] = a.h + ((b.h - a.h) * j) / span;
  });
  y = smoothRing(next, 60);
  design.climbs.forEach((c, k) => steadyClimb(nearestIndex(c.foot[0], c.foot[1]).i, nearestIndex(c.top[0], c.top[1]).i, cfg.climbs[k]));
  y = smoothRing(y, 12);
}
// Trainer limit: smooth again only where a 20 m stretch is too steep.
let capped = 0;
for (let pass = 0; pass < 60; pass++) {
  const steep = new Uint8Array(N);
  let any = 0;
  for (let i = 0; i < N; i++) if (Math.abs(y[(i + 20) % N] - y[i]) / 20 > MAX_GRADE) { for (let k = -60; k <= 80; k++) steep[(i + k + N) % N] = 1; any++; }
  if (!any) break;
  capped = pass + 1;
  const soft = smoothRing(y, 25);
  for (let i = 0; i < N; i++) if (steep[i]) y[i] = soft[i];
}
// Still too steep after that (a DEM pit or spike on a steep road): clamp the rise per metre,
// forward and back round the ring, then round off the corners the clamp leaves.
const steepest = () => { let m = 0; for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(y[(i + 20) % N] - y[i]) / 20); return m; };
for (let round = 0; round < 8 && steepest() > MAX_GRADE; round++) {
  const g = MAX_GRADE - 0.01 - round * 0.005;
  for (let k = 0; k < 4; k++) {
    for (let i = 1; i <= N; i++) { const a = y[(i - 1) % N], j = i % N; y[j] = Math.max(a - g, Math.min(a + g, y[j])); }
    for (let i = N - 2; i >= -1; i--) { const a = y[(i + 1 + N) % N], j = (i + N) % N; y[j] = Math.max(a - g, Math.min(a + g, y[j])); }
  }
  y = smoothRing(y, 6);
  console.log(`grade clamp at ${(g * 100).toFixed(1)} % per metre (round ${round + 1})`);
}
let maxG = 0, maxAt = 0;
for (let i = 0; i < N; i++) { const g = Math.abs(y[(i + 20) % N] - y[i]) / 20; if (g > maxG) { maxG = g; maxAt = i; } }
console.log(`road height: DEM smoothed (sigma ${SIGMA_Y} m)${capped ? `, ${capped} capping passes` : ''}; steepest 20 m ${(maxG * 100).toFixed(1)} % at km ${(maxAt / 1000).toFixed(2)}`);
if (maxG > MAX_GRADE + 0.003) throw new Error('still over the trainer limit');

// ---------------------------------------------------------------- climbs and sections
// Same rule as data/loops/measure.mjs: split where the road drops 25 m below its high,
// trim flat ends, keep from 50 m and 2.5 %. Counted from the start, never across it.
const STEP = 20, n20 = Math.floor(N / STEP);
const at = (i) => y[Math.min(N - 1, i * STEP)];
let found = [];
const gentle = [];
{
  let base = 0, top = 0;
  const push = () => {
    let a = base, b = top;
    while (a + 25 < b && at(a + 25) - at(a) < 7.5) a += 1;
    while (b - 25 > a && at(b) - at(b - 25) < 7.5) b -= 1;
    const gain = at(b) - at(a), len = (b - a) * STEP;
    if (gain < 50 || gain / len < 0.025) return;
    // The game times climbs over 3 % (route.test.ts rule). A gentler rise stays plain road.
    if (gain / len <= 0.03) { gentle.push({ from: a * STEP, to: b * STEP, gain, avg: gain / len }); return; }
    found.push({ from: a * STEP, to: b * STEP, gain, avg: gain / len });
  };
  for (let i = 1; i < n20; i++) {
    const h = at(i);
    if (h > at(top)) top = i;
    if (at(top) - h > 25) { push(); base = i; top = i; }
    else if (h < at(base)) { base = i; top = i; }
  }
  push();
}
for (const c of gentle) console.log(`rise, not a timed climb (${(c.avg * 100).toFixed(1)} %): km ${(c.from / 1000).toFixed(1)}–${(c.to / 1000).toFixed(1)}, ${Math.round(c.gain)} m`);
for (const c of found) console.log(`climb: km ${(c.from / 1000).toFixed(1)}–${(c.to / 1000).toFixed(1)}, ${((c.to - c.from) / 1000).toFixed(1)} km, ${Math.round(c.gain)} m, ${(c.avg * 100).toFixed(1)} %, top ${Math.round(y[c.to])} m`);
// A config whose climbs all give `km: [from, to]` places them by hand (the found ones are only
// printed): each end moves to the foot (start) or the top (end) within 80 m, so a climb
// starts at its foot and ends on its top. Used where the finder's span runs long, or for a short
// steep bump it does not count.
if (design) {
  // A planned loop: each climb from its planned foot to its planned top.
  found = design.climbs.map((c, k) => {
    const a = nearestIndex(c.foot[0], c.foot[1]), b = nearestIndex(c.top[0], c.top[1]);
    if (a.d > 200 || b.d > 200) throw new Error(`${cfg.climbs[k].name}: foot ${Math.round(a.d)} m / top ${Math.round(b.d)} m off the road`);
    if (b.i <= a.i) throw new Error(`${cfg.climbs[k].name}: the top comes before the foot`);
    const gain = y[b.i] - y[a.i], avg = gain / (b.i - a.i);
    console.log(`planned climb, ${cfg.climbs[k].name}: km ${(a.i / 1000).toFixed(2)}–${(b.i / 1000).toFixed(2)}, ${((b.i - a.i) / 1000).toFixed(2)} km, ${Math.round(gain)} m, ${(avg * 100).toFixed(1)} %`);
    return { from: a.i, to: b.i, gain, avg };
  });
} else if (cfg.climbs.length && cfg.climbs.every((c) => c.foot)) {
  // A real route's climbs: from the mapped foot (a junction, a village) to the mapped top (the
  // pass), each a point on the road.
  found = cfg.climbs.map((c) => {
    const a = nearestIndex(c.foot[0], c.foot[1]), b = nearestIndex(c.top[0], c.top[1]);
    if (a.d > 25 || b.d > 25) throw new Error(`${c.name}: foot ${Math.round(a.d)} m / top ${Math.round(b.d)} m off the road`);
    if (b.i <= a.i) throw new Error(`${c.name}: the top comes before the foot`);
    return { from: a.i, to: b.i, gain: y[b.i] - y[a.i], avg: (y[b.i] - y[a.i]) / (b.i - a.i) };
  });
  found.forEach((c, k) => { if (k && c.from <= found[k - 1].to) throw new Error(`${cfg.climbs[k].name} starts before the climb ahead of it ends`); });
  // Road height from published profiles (house rule): each climb, and each descent that is a
  // published climb of the other side (`cfg.descents`: from the top to the bottom, profile
  // counted from the bottom). The road between them keeps the elevation data. `points` are the
  // heights printed on the profile ([km from the foot, m]), stretched to the stretch's length on
  // the line and laid relative to the road where the stretch begins. A segment longer than
  // COARSE_KM keeps its printed end heights but takes its shape from the elevation data (a
  // coarse profile averages a real dip away); shorter ones are the printed gradient. After each
  // stretch the road meets the elevation data again by the next one.
  // With a survey of the road itself (`lidar`) a config may shape shorter segments too (`shapeKm`)
  // and let the shape go further from the printed grade (`shapeGrade`).
  const COARSE_KM = cfg.shapeKm ?? 1.0;
  const SHAPE_GRADE = cfg.shapeGrade ?? 0.03;
  const demY = Float64Array.from(y);
  const stretches = found.map((c, k) => ({ from: c.from, to: c.to, pr: cfg.climbs[k].profile, down: false, name: cfg.climbs[k].name, c }));
  for (const d of cfg.descents ?? []) {
    const a = nearestIndex(d.top[0], d.top[1]), b = nearestIndex(d.bottom[0], d.bottom[1]);
    if (a.d > 25 || b.d > 25) throw new Error(`descent ${d.name}: top ${Math.round(a.d)} m / bottom ${Math.round(b.d)} m off the road`);
    stretches.push({ from: a.i, to: b.i > a.i ? b.i : b.i + N, pr: d.profile, down: true, name: d.name });
  }
  stretches.sort((p, q) => p.from - q.from);
  let allRound = false;
  // Lay them in riding order, starting after a stretch of plain road: each one starts from the
  // road as the one before left it, and the plain road brings it back to the elevation data.
  {
    const n = stretches.length;
    const gapBefore = (k) => { const prev = stretches[(k - 1 + n) % n], cur = stretches[k]; return (k === 0 ? cur.from + N : cur.from) - prev.to > 1; };
    let k0 = stretches.findIndex((_, k) => gapBefore(k));
    // Published profiles all the way round (the Sella Ronda): they are laid one after another
    // from the first, and what the profiles leave over at the end (their heights are rounded) is
    // spread over the whole lap below.
    if (k0 < 0) { k0 = 0; allRound = true; }
    const order = [...stretches.slice(k0), ...stretches.slice(0, k0).map((st) => ({ ...st, from: st.from + N, to: st.to + N }))];
    stretches.length = 0;
    stretches.push(...order);
  }
  const startY0 = y[stretches[0].from % N];
  stretches.forEach((st, k) => {
    // A climb measured on a 1 m model (`profile.lidar`) keeps the road as built from it.
    if (!st.pr || st.pr.lidar) return;
    const P = st.pr.points, Lp = P.at(-1)[0], len = st.to - st.from;
    const ph = (sk) => { for (let q = 0; q + 1 < P.length; q++) if (sk <= P[q + 1][0] || q + 2 === P.length) return P[q][1] + ((P[q + 1][1] - P[q][1]) * (sk - P[q][0])) / (P[q + 1][0] - P[q][0]); return P.at(-1)[1]; };
    const idx = (sk) => st.from + Math.round((st.down ? 1 - sk / Lp : sk / Lp) * len);
    const y0 = y[st.from % N], h0 = ph(st.down ? Lp : 0);
    for (let q = 0; q + 1 < P.length; q++) {
      const ia = Math.min(idx(P[q][0]), idx(P[q + 1][0])), ib = Math.max(idx(P[q][0]), idx(P[q + 1][0]));
      const coarse = P[q + 1][0] - P[q][0] > COARSE_KM;
      for (let i = ia; i <= ib; i++) {
        const sk = st.down ? Lp * (1 - (i - st.from) / len) : (Lp * (i - st.from)) / len;
        const f = (i - ia) / Math.max(1, ib - ia);
        const shape = coarse ? demY[i % N] - (demY[ia % N] + (demY[ib % N] - demY[ia % N]) * f) : 0;
        y[i % N] = y0 + ph(sk) - h0 + shape;
      }
      // The elevation data's shape inside a long segment may not leave the published grade by
      // more than SHAPE_GRADE either way (it made 12-14 % ramps in 6-8 % segments, mostly where
      // a hairpin's legs or a short tunnel confuse the 30 m data). Clamped metre by metre, the
      // part cut off spread over the rest, so the printed end heights stay.
      if (coarse && ib > ia) {
        const m = ib - ia, g = (y[ib % N] - y[ia % N]) / m;
        const dy = new Float64Array(m);
        for (let j = 0; j < m; j++) dy[j] = y[(ia + j + 1) % N] - y[(ia + j) % N];
        const lo = g - SHAPE_GRADE, hi = g + SHAPE_GRADE, total = g * m;
        for (let pass = 0; pass < 60; pass++) {
          let sum = 0, free = 0;
          for (let j = 0; j < m; j++) { dy[j] = Math.min(hi, Math.max(lo, dy[j])); sum += dy[j]; }
          const rest = total - sum;
          if (Math.abs(rest) < 1e-6) break;
          for (let j = 0; j < m; j++) if (rest > 0 ? dy[j] < hi : dy[j] > lo) free++;
          if (!free) break;
          for (let j = 0; j < m; j++) if (rest > 0 ? dy[j] < hi : dy[j] > lo) dy[j] += rest / free;
        }
        for (let j = 0; j < m; j++) y[(ia + j + 1) % N] = y[(ia + j) % N] + dy[j];
      }
    }
    const delta = y[st.to % N] - demY[st.to % N];
    const next = stretches[k + 1]?.from ?? stretches[0].from + N;
    for (let i = st.to + 1; i < next; i++) y[i % N] = demY[i % N] + delta * (1 - (i - st.to) / (next - st.to));
    const gain = y[st.to % N] - y[st.from % N];
    if (st.c) { st.c.gain = gain; st.c.avg = gain / len; }
    console.log(`${st.down ? 'descent' : 'climb'} ${st.name}: km ${((st.from % N) / 1000).toFixed(2)}–${((st.to % N) / 1000).toFixed(2)}, ${(len / 1000).toFixed(2)} km on the line vs ${Lp.toFixed(2)} published (${(((len / 1000) / Lp - 1) * 100).toFixed(1)} %), ${Math.round(gain)} m (published ${(st.down ? -1 : 1) * (P.at(-1)[1] - P[0][1])}); the elevation data had ${Math.round(demY[st.to % N] - demY[st.from % N])} m`);
  });
  if (allRound) {
    // The last stretch ended on the first one's start: the difference goes round the lap.
    const from0 = stretches[0].from % N, y0 = startY0, delta = y[from0] - y0;
    for (let j = 1; j < N; j++) y[(from0 + j) % N] -= (delta * j) / N;
    y[from0] = y0;
    console.log(`profiles all the way round: ${delta.toFixed(1)} m left over, spread over the lap`);
  }
  const soft = smoothRing(y, 8);
  for (let i = 0; i < N; i++) y[i] = soft[i];
  let mg = 0;
  for (let i = 0; i < N; i++) mg = Math.max(mg, Math.abs(y[(i + 20) % N] - y[i]) / 20);
  if (mg > MAX_GRADE + 0.003) throw new Error(`with the published profiles the road reaches ${(mg * 100).toFixed(1)} %`);
} else if (cfg.climbs.length && cfg.climbs.every((c) => c.km)) {
  found = cfg.climbs.map((c) => {
    const lo = (m) => Math.max(0, Math.min(N - 1, Math.round(m)));
    let from = lo(c.km[0] * 1000), to = lo(c.km[1] * 1000);
    // The last point within 0.5 m of the low (the foot, not the flat before it), and the first
    // within 0.5 m of the high (the top, not the flat after it).
    let low = Infinity, high = -Infinity;
    for (let i = lo(c.km[0] * 1000 - 80); i <= lo(c.km[0] * 1000 + 80); i++) low = Math.min(low, y[i]);
    for (let i = lo(c.km[0] * 1000 - 80); i <= lo(c.km[0] * 1000 + 80); i++) if (y[i] <= low + 0.5) from = i;
    for (let i = lo(c.km[1] * 1000 - 80); i <= lo(c.km[1] * 1000 + 80); i++) high = Math.max(high, y[i]);
    for (let i = lo(c.km[1] * 1000 + 80); i >= lo(c.km[1] * 1000 - 80); i--) if (y[i] >= high - 0.5) to = i;
    const gain = y[to] - y[from], avg = gain / (to - from);
    console.log(`climb by hand, ${c.name}: km ${(from / 1000).toFixed(2)}–${(to / 1000).toFixed(2)}, ${((to - from) / 1000).toFixed(2)} km, ${Math.round(gain)} m, ${(avg * 100).toFixed(1)} %`);
    if (avg <= 0.03) throw new Error(`${c.name} averages ${(avg * 100).toFixed(1)} %: the game times climbs over 3 %`);
    return { from, to, gain, avg };
  });
  found.forEach((c, k) => { if (k && c.from <= found[k - 1].to) throw new Error(`${cfg.climbs[k].name} starts before the climb ahead of it ends`); });
} else if (found.length !== cfg.climbs.length) throw new Error(`found ${found.length} climbs, the config names ${cfg.climbs.length}`);
if (found[0] && found[0].from < 300) throw new Error('the ride starts on a climb: move the start');
const wrapRise = y[N - 1] - y[N - 1 - 1000];
if (found.length && wrapRise > 40 && found.at(-1).to > N - 400) console.log('!! the road still climbs into the start');

// Sections: the road before each climb, each climb, and the road after the last one.
const cuts = [0];
for (const c of found) { if (c.from > cuts.at(-1)) cuts.push(c.from); cuts.push(c.to); }
if (cuts.at(-1) >= N - 50) cuts.pop();
const secOf = new Uint8Array(N);
for (let s = 0; s < cuts.length; s++) for (let i = cuts[s]; i < (cuts[s + 1] ?? N); i++) secOf[i] = s;
const climbs = found.map((c, k) => ({
  id: `${id}-${k + 1}`,
  name: cfg.climbs[k].name,
  inspiredBy: cfg.climbs[k].inspiredBy,
  fromSection: secOf[c.from],
  toSection: secOf[c.from],
}));

// ---------------------------------------------------------------- towns (made-up names on real villages)
// A village whose centre is over 700 m from the road is not on it: no street. Closer, the street
// sits where the road passes the village.
/** Where a village near metre `c` has room: the straightest 200 m within 900 m, with no other leg of the road beside it. */
function villageSpot(c) {
  const head = (i) => Math.atan2(line[(i + 5) % N].z - line[i % N].z, line[(i + 5) % N].x - line[i % N].x);
  let best = c, bestCost = Infinity;
  for (let m = Math.max(250, c - 900); m <= Math.min(N - 250, c + 900); m += 50) {
    let cost = Math.abs(m - c) / 3000;
    for (let i = m - 100; i < m + 100; i += 10) { let d = head(i + 10) - head(i); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; cost += Math.abs(d); }
    let crowded = 0;
    for (let i = m - 100; i <= m + 100; i += 25) {
      for (let j = 0; j < N; j += 5) {
        const away = Math.abs(j - i);
        if (Math.min(away, N - away) > 200 && (line[j].x - line[i].x) ** 2 + (line[j].z - line[i].z) ** 2 < 55 * 55) { crowded++; break; }
      }
    }
    cost += crowded;
    if (cost < bestCost) { bestCost = cost; best = m; }
  }
  return best;
}
const towns = cfg.towns.flatMap((t) => {
  if (t.span) return [{ name: t.name, part: t.part, fromM: t.span[0], toM: t.span[1] }];
  // `km` places a made-up village on a planned loop; `at` is a real village's centre.
  const { i, d } = t.km !== undefined ? { i: villageSpot(Math.round(t.km * 1000)), d: 0 } : nearestIndex(t.at[0], t.at[1]);
  if (d > 700) { console.log(`!! ${t.name} is ${Math.round(d)} m off the road: left out`); return []; }
  const half = t.length / 2;
  return [{ name: t.name, fromM: Math.max(0, Math.round(i - half)), toM: Math.min(N - 1, Math.round(i + half)), ...(t.village ? { village: true } : {}) }];
}).sort((a, b) => a.fromM - b.fromM);
for (const t of towns) console.log(`town ${t.name}: ${t.fromM}–${t.toM} m`);

// ---------------------------------------------------------------- rails on a planned loop
// The ground beside a planned road is level, so barriers are placed by the road's shape: on the
// outside of every bend on a climb or descent (metal on the tight ones), and in runs along the
// downhill side between the bends of each climb.
const rails = [];
if (design) {
  const turnAt = (i) => {
    const h = (a, b) => Math.atan2(line[b % N].z - line[a % N].z, line[b % N].x - line[a % N].x);
    let d = h(i + 2, i + 12) - h(i - 12 + N, i - 2 + N);
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
  };
  const sloped = (i) => Math.abs(y[(i + 150) % N] - y[(i - 150 + N) % N]) / 300 > 0.03;
  let run = null;
  const close = () => {
    // Only a real bend (35° or more), not a wiggle in the mapped line.
    const head = (i) => Math.atan2(line[(i + 1) % N].z - line[i % N].z, line[(i + 1) % N].x - line[i % N].x);
    let swept = 0;
    if (run) for (let i = run.from - 10 + N; i < run.to + 10 + N; i += 4) { let d = head(i + 4) - head(i); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; swept += d; }
    if (run && Math.abs(swept) > 0.6) rails.push({ from: Math.max(0, run.from - 25), to: Math.min(N - 1, run.to + 25), kind: run.min < 40 ? 'metal' : rails.length % 2 ? 'wood' : 'stone', side: run.side });
    run = null;
  };
  for (let i = 0; i < N; i += 2) {
    const d = turnAt(i), radius = 14 / Math.max(1e-6, Math.abs(d));
    if (radius > 55 || !sloped(i)) { close(); continue; }
    const side = d >= 0 ? -1 : 1;
    if (run && run.side !== side) close();
    run ??= { from: i, to: i, side, min: radius };
    run.to = i;
    run.min = Math.min(run.min, radius);
  }
  close();
  const bends = rails.length;
  found.forEach((c, k) => {
    const kinds = ['wood', 'metal', 'stone'];
    for (let from = c.from + 120, n = k; from + 220 < c.to - 120; from += 420, n++) {
      const to = from + 220;
      if (rails.slice(0, bends).some((r) => r.from < to && r.to > from)) continue;
      const m = from + 110, a = line[(m - 5 + N) % N], b = line[(m + 5) % N];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1, rx = -(b.z - a.z) / len, rz = (b.x - a.x) / len;
      const low = demAtXZ(line[m].x + rx * 150, line[m].z + rz * 150) <= demAtXZ(line[m].x - rx * 150, line[m].z - rz * 150);
      rails.push({ from, to, kind: kinds[n % 3], side: low ? 1 : -1 });
    }
  });
  console.log(`rails: ${bends} on bends, ${rails.length - bends} along climbs`);
}

// ---------------------------------------------------------------- points for the game
// Every 4 m on straights, closer in bends (no more than 4° between points), and at every section change.
const out = [];
{
  let acc = 0, lastH = null;
  for (let i = 0; i < N; i++) {
    if (i > 0) acc += 1;
    const nx = line[(i + 1) % N];
    const h = Math.atan2(nx.z - line[i].z, nx.x - line[i].x);
    let turn = 0;
    if (lastH !== null) { turn = h - lastH; while (turn > Math.PI) turn -= 2 * Math.PI; while (turn < -Math.PI) turn += 2 * Math.PI; }
    if (i === 0 || acc >= 4 || Math.abs(turn) > (4 * Math.PI) / 180 || secOf[i] !== secOf[i - 1]) {
      out.push({ x: line[i].x, z: line[i].z, y: y[i], sec: secOf[i] });
      acc = 0;
      lastH = h;
    }
  }
}

/** No step over 45° between neighbouring nodes of a planned loop's ground; nodes by the road stay. */
function limitSlopes(g, fixed) {
  const max = g.cell;
  let worst = Infinity;
  for (let pass = 0; pass < 600 && worst > 0.05; pass++) {
    worst = 0;
    const back = pass % 2 === 1;
    for (let n = 0; n < g.w * g.h; n++) {
      const k = back ? g.w * g.h - 1 - n : n;
      if (fixed[k]) continue;
      const i = k % g.w, j = (k / g.w) | 0;
      let lo = -Infinity, hi = Infinity;
      for (const m of [i > 0 ? k - 1 : -1, i < g.w - 1 ? k + 1 : -1, j > 0 ? k - g.w : -1, j < g.h - 1 ? k + g.w : -1]) {
        if (m < 0) continue;
        lo = Math.max(lo, g.data[m] - max);
        hi = Math.min(hi, g.data[m] + max);
      }
      const h = g.data[k], to = lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, h));
      if (to !== h) { worst = Math.max(worst, Math.abs(to - h)); g.data[k] = to; }
    }
  }
  console.log(`slopes limited (${g.cell} m grid), last change ${worst.toFixed(2)} m`);
}

// ---------------------------------------------------------------- made-up water on a planned loop
const sideOfLine = (i) => {
  const a = line[(i - 50 + N) % N], b = line[(i + 50) % N], len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { x: -(b.z - a.z) / len, z: (b.x - a.x) / len };
};
/** Distance from (x, z) to the road, leaving out the stretch within 150 m of `i`. */
const otherRoad = (x, z, i) => {
  let best = Infinity;
  for (let j = 0; j < N; j += 4) {
    const away = Math.abs(j - i);
    if (Math.min(away, N - away) > 150) best = Math.min(best, (line[j].x - x) ** 2 + (line[j].z - z) ** 2);
  }
  return Math.sqrt(best);
};
// The nearest the road comes to a point at all, its own bends included (a wide river needs room).
const anyRoad = (x, z) => {
  let best = Infinity;
  for (let j = 0; j < N; j += 4) best = Math.min(best, (line[j].x - x) ** 2 + (line[j].z - z) ** 2);
  return Math.sqrt(best);
};
const easeIn = (t) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
const lowerSide = (from, to, lat) => {
  let sum = 0;
  for (let i = from; i <= to; i += 100) { const n = sideOfLine(i); sum += demAtXZ(line[i].x + n.x * lat, line[i].z + n.z * lat) - demAtXZ(line[i].x - n.x * lat, line[i].z - n.z * lat); }
  return sum <= 0 ? 1 : -1;
};
// `lakes: [[fromKm, toKm, width]]`: a lake along that stretch, its shore about 25 m from the road.
const madeLakes = [];
for (const [fromKm, toKm, width] of (design && cfg.lakes) || []) {
  const from = Math.round(fromKm * 1000), to = Math.round(toKm * 1000);
  let low = Infinity, high = -Infinity;
  for (let i = from; i <= to; i++) { low = Math.min(low, y[i]); high = Math.max(high, y[i]); }
  let side = lowerSide(from, to, 120);
  const shore = (s) => {
    const near = [], far = [];
    for (let i = from; i <= to; i += 40) {
      const n = sideOfLine(i), t = (i - from) / (to - from), bulge = Math.sin(Math.PI * t) ** 0.6;
      const a = 26 + 7 * Math.sin(i / 90) + 40 * (1 - bulge), b = a + 8 + width * bulge * (1 + 0.15 * Math.sin(i / 170));
      near.push([line[i].x + n.x * s * a, line[i].z + n.z * s * a, i]);
      far.push([line[i].x + n.x * s * b, line[i].z + n.z * s * b, i]);
    }
    const all = near.concat(far.reverse());
    return { all, clear: all.every(([x, z, i]) => otherRoad(x, z, i) > 45) };
  };
  let ring = shore(side);
  if (!ring.clear) ring = shore((side = -side));
  if (!ring.clear || high - low > 9) { console.log(`!! lake at km ${fromKm}: ${ring.clear ? `the road climbs ${(high - low).toFixed(0)} m there` : 'another stretch of road in it'}: left out`); continue; }
  const level = Math.round((low - 1.2) * 10) / 10;
  madeLakes.push({ name: `lake ${madeLakes.length + 1}`, level, x: ring.all.map((p) => Math.round(p[0] * 10) / 10), z: ring.all.map((p) => Math.round(p[1] * 10) / 10) });
  console.log(`made lake: km ${fromKm}–${toKm}, about ${width} m wide, water ${level} m`);
}
// `river: km`: that much river beside the flattest stretches, 30-45 m out, running downhill.
const rivers = [];
if (design && cfg.river) {
  const flat = [];
  let start = -1;
  for (let i = 200; i <= N - 200; i += 50) {
    const ok = i < N - 200 && Math.abs(y[i + 100] - y[i - 100]) / 200 < 0.02;
    if (ok && start < 0) start = i;
    if (!ok && start >= 0) { if (i - start >= 400) flat.push([start, i]); start = -1; }
  }
  flat.sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
  let left = cfg.river * 1000;
  // Each flat stretch has its own river width, from a narrow stream to a broad river.
  const WIDTHS = [7, 18, 11, 24, 9, 15, 21];
  let reachNo = [...id].reduce((h, c) => h + c.charCodeAt(0), 0);
  const villages = cfg.towns.map((t) => (t.km !== undefined ? villageSpot(Math.round(t.km * 1000)) : null)).filter((v) => v !== null);
  for (const [a, b] of flat) {
    if (left < 400) break;
    const to = Math.min(b, a + Math.min(left, 4000));
    const side = lowerSide(a, to, 40);
    const wide = WIDTHS[reachNo++ % WIDTHS.length];
    let run = [];
    const close = () => {
      if (run.length >= 35) {
        // Downhill from the higher end, never up again; narrow and further out at both ends.
        const down = run[0].road >= run.at(-1).road;
        const order = down ? run : [...run].reverse();
        let level = Infinity;
        for (const p of order) { level = Math.min(level, p.road - 1.8); p.y = level; }
        const n = order.length;
        const smooth = order.map((p, k) => { let x = 0, z = 0, c = 0; for (let d = -3; d <= 3; d++) { const q = order[Math.max(0, Math.min(n - 1, k + d))]; x += q.x; z += q.z; c++; } return { x: x / c, z: z / c }; });
        rivers.push({
          x: smooth.map((p) => Math.round(p.x * 10) / 10),
          z: smooth.map((p) => Math.round(p.z * 10) / 10),
          y: order.map((p) => Math.round(p.y * 100) / 100),
          // Narrowed where a bend comes close: the bank stays 9 m off the road's middle.
          w: order.map((_, k) => Math.round(Math.max(3, Math.min(2 * (anyRoad(smooth[k].x, smooth[k].z) - 9), 3 + (wide * (1 + 0.16 * Math.sin(k / 7) + 0.08 * Math.sin(k / 3.1)) - 3) * easeIn(Math.min(k, n - 1 - k) / 15))) * 10) / 10),
        });
        left -= n * 10;
        console.log(`river: km ${(Math.min(order[0].i, order[n - 1].i) / 1000).toFixed(1)}–${(Math.max(order[0].i, order[n - 1].i) / 1000).toFixed(1)}`);
      }
      run = [];
    };
    for (let i = a; i <= to; i += 10) {
      const n = sideOfLine(i), end = Math.min(i - a, to - i);
      const village = Math.max(0, ...villages.map((v) => 1 - easeIn((Math.abs(v - i) - 120) / 150)));
      // A broad river sits further out, so its bank stays clear of the road.
      const off = 30 + Math.max(0, wide - 11) / 2 + 5 * Math.sin(i / 130) + 3 * Math.sin(i / 47) + 40 * (1 - easeIn(end / 150)) + 18 * village;
      const x = line[i].x + n.x * side * off, z = line[i].z + n.z * side * off;
      const wet = madeLakes.some((l) => { let inside = false; for (let k = 0, j = l.x.length - 1; k < l.x.length; j = k++) if ((l.z[k] > z) !== (l.z[j] > z) && x < ((l.x[j] - l.x[k]) * (z - l.z[k])) / (l.z[j] - l.z[k] || 1e-9) + l.x[k]) inside = !inside; return inside; });
      const lastLevel = run.length ? run[0].road : y[i];
      if (wet || otherRoad(x, z, i) < 30 || anyRoad(x, z) < 12 + wide * 0.65 || Math.abs(y[i] - lastLevel) > 12) { close(); continue; }
      // On the inside of a bend the offset points bunch up and run backwards: skip them.
      const prev = run.at(-1);
      if (prev && Math.hypot(x - prev.x, z - prev.z) < 4) continue;
      run.push({ x, z, road: y[i], i });
    }
    close();
  }
}

// ---------------------------------------------------------------- height grids, pulled onto the road
/**
 * Where the survey stops, the tiles go on, some metres higher or lower: the difference at the edge
 * is carried outward and let go over about 600 m, so the ground has no step there.
 */
function featherGrid(data, diff, w, h, cell) {
  // Pull-push: the difference averaged at ever coarser cells, then filled back in.
  const levels = [{ w, h, v: diff }];
  while (levels.at(-1).w > 2 && levels.at(-1).h > 2) {
    const a = levels.at(-1), W = Math.ceil(a.w / 2), H = Math.ceil(a.h / 2), v = new Float32Array(W * H).fill(NaN);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      let n = 0, t = 0;
      for (const [p, q] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (2 * i + p < a.w && 2 * j + q < a.h) { const d = a.v[(2 * j + q) * a.w + 2 * i + p]; if (Number.isFinite(d)) { n++; t += d; } }
      if (n) v[j * W + i] = t / n;
    }
    levels.push({ w: W, h: H, v });
  }
  const known = Uint8Array.from(diff, (d) => (Number.isFinite(d) ? 1 : 0));
  for (let k = levels.length - 2; k >= 0; k--) {
    const a = levels[k], b = levels[k + 1];
    for (let j = 0; j < a.h; j++) for (let i = 0; i < a.w; i++) {
      if (Number.isFinite(a.v[j * a.w + i])) continue;
      const fx = Math.max(0, Math.min(b.w - 1, (i - 0.5) / 2)), fz = Math.max(0, Math.min(b.h - 1, (j - 0.5) / 2));
      const i0 = Math.floor(fx), j0 = Math.floor(fz), i1 = Math.min(b.w - 1, i0 + 1), j1 = Math.min(b.h - 1, j0 + 1), tx = fx - i0, tz = fz - j0;
      a.v[j * a.w + i] = (b.v[j0 * b.w + i0] * (1 - tx) + b.v[j0 * b.w + i1] * tx) * (1 - tz) + (b.v[j1 * b.w + i0] * (1 - tx) + b.v[j1 * b.w + i1] * tx) * tz || 0;
    }
  }
  // Metres to the surveyed ground (two sweeps, straight and diagonal steps).
  const d = Float32Array.from(known, (k) => (k ? 0 : 1e9)), D = cell * Math.SQRT2;
  const step = (k, i, j) => {
    if (i > 0) d[k] = Math.min(d[k], d[k - 1] + cell);
    if (j > 0) { d[k] = Math.min(d[k], d[k - w] + cell); if (i > 0) d[k] = Math.min(d[k], d[k - w - 1] + D); if (i < w - 1) d[k] = Math.min(d[k], d[k - w + 1] + D); }
  };
  const back = (k, i, j) => {
    if (i < w - 1) d[k] = Math.min(d[k], d[k + 1] + cell);
    if (j < h - 1) { d[k] = Math.min(d[k], d[k + w] + cell); if (i > 0) d[k] = Math.min(d[k], d[k + w - 1] + D); if (i < w - 1) d[k] = Math.min(d[k], d[k + w + 1] + D); }
  };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) step(j * w + i, i, j);
  for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) back(j * w + i, i, j);
  for (let k = 0; k < data.length; k++) if (!known[k] && d[k] < 600) { const t = 1 - d[k] / 600; data[k] += diff[k] * t * t * (3 - 2 * t); }
}
async function grid(dem, km, cell, lidar, near = 0) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of line) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  const m = km * 1000;
  const x0 = Math.floor((minX - m) / cell) * cell, z0 = Math.floor((minZ - m) / cell) * cell;
  const w = Math.ceil((maxX + m - x0) / cell) + 1, h = Math.ceil((maxZ + m - z0) / cell) + 1;
  const data = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) data[j * w + i] = demAtXZ(x0 + i * cell, z0 + j * cell, dem);
  if (lidar) {
    // The national model where it answers; the 30 m tiles fill any gap (as build.mjs).
    // `near` metres: only the ground that close to the road is asked for (a 55 km loop's box is
    // mostly mountainside nobody rides past, at 1.5 MB a tile).
    let got = 0;
    const want = near ? new Uint8Array(w * h) : null, k = Math.ceil(near / cell);
    if (want) for (let s = 0; s < N; s += Math.max(1, Math.floor(cell))) {
      const ci = Math.round((line[s].x - x0) / cell), cj = Math.round((line[s].z - z0) / cell);
      for (let b = -k; b <= k; b++) { const half = Math.floor(Math.sqrt(k * k - b * b)); want.fill(1, (cj + b) * w + ci - half, (cj + b) * w + ci + half + 1); }
    }
    const diff = want ? new Float32Array(w * h).fill(NaN) : null;
    for (let j = 0; j < h; j++) {
      const pts = [], at = [];
      for (let i = 0; i < w; i++) { if (want && !want[j * w + i]) continue; const p = toLL(x0 + i * cell, z0 + j * cell); pts.push([p.lon, p.lat]); at.push(j * w + i); }
      if (!pts.length) continue;
      const z = await roadHeights(lidar, pts, cache);
      for (let i = 0; i < at.length; i++) if (Number.isFinite(z[i])) { if (diff) diff[at[i]] = z[i] - data[at[i]]; data[at[i]] = z[i]; got++; }
    }
    if (diff) featherGrid(data, diff, w, h, cell);
    console.log(`grid ${cell} m: ${((got / (w * h)) * 100).toFixed(1)} % from ${lidar}`);
  }
  return { x0, z0, cell, w, h, data };
}
// `fine: {km, cell, lidar, near}` in a config: the near grid from a national terrain model, finer
// cells, the model only within `near` metres of the road.
const fine = await grid(demFine, cfg.fine?.km ?? FINE_KM, cfg.fine?.cell ?? 25, cfg.fine?.lidar, cfg.fine?.near);
const coarse = await grid(demCoarse, COARSE_KM, 100);
// The near grid's own height under the road (before it is moved): what a lidar grid is pulled by.
const underFine = cfg.fine?.lidar ? line.map((p) => {
  const fx = (p.x - fine.x0) / fine.cell, fz = (p.z - fine.z0) / fine.cell, i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, v = fine.data, k = j * fine.w + i;
  return (v[k] * (1 - a) + v[k + 1] * a) * (1 - b) + (v[k + fine.w] * (1 - a) + v[k + fine.w + 1] * a) * b;
}) : null;
// Near the road, move the terrain onto the road's height (as build.mjs). Fades out by 600 m.
{
  const samples = [];
  // A real route (lidar) leaves bridges and tunnels out: a deck over a valley would lift the
  // valley floor, a bore would sink the mountain. Landscape loops keep their old pull.
  for (let i = 0; i < N; i += 8) {
    if (cfg.lidar && onWork[i]) continue;
    samples.push({ x: line[i].x, z: line[i].z, r: y[i] - (cfg.lidar ? demTile[i] : demRoad[i]), rf: underFine ? y[i] - underFine[i] : 0, y: y[i] });
  }
  const H = 100, hash = new Map();
  for (const s of samples) { const k = `${Math.floor(s.x / H)},${Math.floor(s.z / H)}`; if (!hash.has(k)) hash.set(k, []); hash.get(k).push(s); }
  // A planned loop can sit hundreds of metres above or below the elevation data: the ground then
  // follows the road much further out (up to 3 km), or the road would stand on a wall. Beyond
  // 300 m the shift is read from a 200 m lattice.
  const thin = samples.filter((_, k) => k % 25 === 0);
  const far = new Map();
  const farAt = (ix, iz) => {
    const key = `${ix},${iz}`;
    let v = far.get(key);
    if (v) return v;
    const x = ix * 200, z = iz * 200;
    let dmin = Infinity;
    for (const s of thin) dmin = Math.min(dmin, (s.x - x) ** 2 + (s.z - z) ** 2);
    dmin = Math.sqrt(dmin);
    const sigma = Math.max(90, dmin * 0.5);
    let ws = 0, rs = 0;
    for (const s of thin) { const w = Math.exp(-((s.x - x) ** 2 + (s.z - z) ** 2 - dmin * dmin) / (2 * sigma * sigma)); ws += w; rs += w * s.r; }
    v = { r: rs / ws, d: dmin };
    far.set(key, v);
    return v;
  };
  const ease = (t) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
  const shiftFar = (x, z) => {
    const fx = x / 200, fz = z / 200, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
    const a = farAt(ix, iz), b = farAt(ix + 1, iz), c = farAt(ix, iz + 1), d = farAt(ix + 1, iz + 1);
    const mix = (k) => (a[k] * (1 - tx) + b[k] * tx) * (1 - tz) + (c[k] * (1 - tx) + d[k] * tx) * tz;
    return { r: mix('r'), d: mix('d') };
  };
  for (const g of [fine, coarse]) {
    const fixed = new Uint8Array(g.w * g.h);
    for (let j = 0; j < g.h; j++) {
      for (let i = 0; i < g.w; i++) {
        const x = g.x0 + i * g.cell, z = g.z0 + j * g.cell;
        const cx = Math.floor(x / H), cz = Math.floor(z / H);
        let ws = 0, rs = 0, dmin = Infinity;
        for (let a = -6; a <= 6; a++) for (let b = -6; b <= 6; b++) {
          for (const s of hash.get(`${cx + a},${cz + b}`) ?? []) {
            const d2 = (s.x - x) ** 2 + (s.z - z) ** 2;
            dmin = Math.min(dmin, d2);
            const wgt = Math.exp(-d2 / (2 * 90 * 90));
            ws += wgt; rs += wgt * (g === fine && underFine ? s.rf : s.r);
          }
        }
        let shift = ws < 1e-9 ? 0 : rs / ws, d = Math.sqrt(dmin), reach = 600;
        if (design) {
          if (d > 300) {
            const wide = shiftFar(x, z);
            const t = ws < 1e-9 ? 1 : ease((d - 300) / 300);
            shift = shift * (1 - t) + wide.r * t;
            if (!Number.isFinite(d)) d = wide.d;
            else d = d * (1 - t) + wide.d * t;
          }
          reach = Math.max(600, Math.min(3000, Math.abs(shift) * 8));
        } else if (ws < 1e-9) continue;
        const f = 1 - ease((d - 150) / (reach - 150));
        g.data[j * g.w + i] += shift * f;
        // A planned road's own height differs from the data's by too much for an averaged shift:
        // next to it the ground is the road's height (the nearest stretch), easing out by 220 m.
        if (design && dmin < 30 * 30) fixed[j * g.w + i] = 1;
        if (design && Math.sqrt(dmin) < 220) {
          let hs = 0, hw = 0;
          // Weighted by distance, so the ground between two stretches at different heights is a
          // slope: a sharp nearest-stretch pick left a sheer 40 m wall halfway between them.
          const near = Math.sqrt(dmin) + 6;
          for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
            for (const s of hash.get(`${cx + a},${cz + b}`) ?? []) {
              const wgt = (near / (Math.sqrt((s.x - x) ** 2 + (s.z - z) ** 2) + 6)) ** 6;
              hw += wgt; hs += wgt * s.y;
            }
          }
          const t = ease((Math.sqrt(dmin) - 35) / 185);
          g.data[j * g.w + i] = (hs / hw) * (1 - t) + g.data[j * g.w + i] * t;
        }
      }
    }
    // Level ground round a made-up lake, easing out from 40 m to 160 m off its shore.
    for (const lake of madeLakes) {
      const x0 = Math.min(...lake.x) - 160, x1 = Math.max(...lake.x) + 160, z0 = Math.min(...lake.z) - 160, z1 = Math.max(...lake.z) + 160;
      for (let j = 0; j < g.h; j++) {
        const z = g.z0 + j * g.cell;
        if (z < z0 || z > z1) continue;
        for (let i = 0; i < g.w; i++) {
          const x = g.x0 + i * g.cell;
          if (x < x0 || x > x1 || fixed[j * g.w + i]) continue;
          let inside = false, edge = Infinity;
          for (let k = 0, m = lake.x.length - 1; k < lake.x.length; m = k++) {
            const dx = lake.x[k] - lake.x[m], dz = lake.z[k] - lake.z[m], l2 = dx * dx + dz * dz || 1;
            const t = Math.max(0, Math.min(1, ((x - lake.x[m]) * dx + (z - lake.z[m]) * dz) / l2));
            edge = Math.min(edge, Math.hypot(x - lake.x[m] - dx * t, z - lake.z[m] - dz * t));
            if ((lake.z[k] > z) !== (lake.z[m] > z) && x < ((lake.x[m] - lake.x[k]) * (z - lake.z[k])) / (lake.z[m] - lake.z[k] || 1e-9) + lake.x[k]) inside = !inside;
          }
          const t = inside ? 0 : easeIn((edge - 40) / 120);
          g.data[j * g.w + i] = (lake.level + 0.8) * (1 - t) + g.data[j * g.w + i] * t;
        }
      }
    }
    if (design) limitSlopes(g, fixed);
  }
}
const toU16 = (g) => Uint16Array.from(g.data, (v) => Math.max(0, Math.min(65535, Math.round(v * 10))));
const bin = Buffer.concat([Buffer.from(toU16(fine).buffer), Buffer.from(toU16(coarse).buffer)]);
fs.mkdirSync(path.join(ROOT, 'src/assets/terrain'), { recursive: true });
fs.writeFileSync(path.join(ROOT, `src/assets/terrain/${id}.bin`), bin);

// ---------------------------------------------------------------- lakes (OpenStreetMap water by the road)
// Lakes and reservoirs over 2 ha within 300 m of the road, fetched once (Overpass, cached in
// data/osm/loop-<id>-lakes.json). Drawn and carved by the world like the real climbs' lakes
// (world/mappedPlaces.ts, terrainField.carveLake). Rivers are left out. Names stay internal:
// the polygon gets a plain label.
const lakesFile = path.join(ROOT, `data/osm/loop-${id}-lakes.json`);
if (!fs.existsSync(lakesFile)) {
  const pts = [];
  for (let i = 0; i < N; i += 250) { const p = toLL(line[i].x, line[i].z); pts.push(`${p.lat.toFixed(5)},${p.lon.toFixed(5)}`); }
  const q = `[out:json][timeout:90];(way(around:300,${pts.join(',')})[natural=water];relation(around:300,${pts.join(',')})[natural=water];);out geom;`;
  let text = '';
  // The public mirrors are often busy: three rounds, waiting longer each time.
  for (let k = 0; k < 9 && !text.startsWith('{'); k++) {
    const host = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'][k % 3];
    try {
      const res = await fetch(host, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'User-Agent': 'route-research/1.0', 'Content-Type': 'application/x-www-form-urlencoded' } });
      text = await res.text();
    } catch { /* next mirror */ }
    if (!text.startsWith('{')) await new Promise((r) => setTimeout(r, 4000 + 3000 * k));
  }
  if (!text.startsWith('{')) throw new Error('Overpass did not answer for the lakes; try again later');
  fs.writeFileSync(lakesFile, text);
}
const rings = [];
const osmName = new Map();
for (const el of JSON.parse(fs.readFileSync(lakesFile, 'utf8')).elements) {
  const t = el.tags ?? {};
  if (/river|stream|canal|ditch|drain|wastewater/.test(t.water ?? '') || t.waterway) continue;
  if (el.type === 'way' && el.geometry?.length > 3) { const r = el.geometry.map((g) => [g.lat, g.lon]); rings.push(r); if (t.name) osmName.set(r, t.name); }
  if (el.type === 'relation') {
    // Join the outer members end to end into rings.
    const parts = (el.members ?? []).filter((m) => m.role === 'outer' && m.geometry?.length > 1).map((m) => m.geometry.map((g) => [g.lat, g.lon]));
    while (parts.length) {
      let ring = parts.shift();
      for (let grown = true; grown && parts.length; ) {
        grown = false;
        const end = ring.at(-1);
        for (let k = 0; k < parts.length; k++) {
          const p = parts[k], same = (a, b) => a[0] === b[0] && a[1] === b[1];
          if (same(p[0], end)) ring = ring.concat(p.slice(1));
          else if (same(p.at(-1), end)) ring = ring.concat(p.slice(0, -1).reverse());
          else continue;
          parts.splice(k, 1); grown = true; break;
        }
      }
      if (ring.length > 3) { rings.push(ring); if (t.name) osmName.set(ring, t.name); }
    }
  }
}
const ringXZ = (latlon) => { const x = [], z = []; for (const [lat, lon] of latlon) { const p = toXZ({ lat, lon }); x.push(Math.round(p.x * 10) / 10); z.push(Math.round(p.z * 10) / 10); } if (x.length > 3 && x[0] === x.at(-1) && z[0] === z.at(-1)) { x.pop(); z.pop(); } return { x, z }; };
const area = (r) => { let a = 0; for (let i = 0, j = r.x.length - 1; i < r.x.length; j = i++) a += (r.x[j] + r.x[i]) * (r.z[j] - r.z[i]); return Math.abs(a / 2); };
const inRing = (px, pz, r) => { let inside = false; for (let i = 0, j = r.x.length - 1; i < r.x.length; j = i++) if ((r.z[i] > pz) !== (r.z[j] > pz) && px < ((r.x[j] - r.x[i]) * (pz - r.z[i])) / (r.z[j] - r.z[i] || 1e-9) + r.x[i]) inside = !inside; return inside; };
const ringDist = (px, pz, r) => { let best = Infinity; for (let i = 0, j = r.x.length - 1; i < r.x.length; j = i++) { const dx = r.x[i] - r.x[j], dz = r.z[i] - r.z[j], l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((px - r.x[j]) * dx + (pz - r.z[j]) * dz) / l2)); best = Math.min(best, Math.hypot(px - (r.x[j] + dx * t), pz - (r.z[j] + dz * t))); } return best; };
const lakes = [];
for (const latlon of rings) {
  // A big lake (Lake Como's outline has thousands of points) is simplified to 3 m, well under a
  // terrain cell; small ones are kept as mapped.
  const full = ringXZ(latlon);
  const r = full.x.length > 400 ? simplifyRing(full.x, full.z, 3) : full;
  const a = area(r);
  if (a < (cfg.lakeMin ?? 2) * 1e4) continue;
  let shore = Infinity, crosses = false;
  const near = [];
  for (let i = 0; i < N; i += 3) {
    const d = ringDist(line[i].x, line[i].z, r);
    shore = Math.min(shore, d);
    if (d < 40) near.push(y[i]);
    if (!crosses && inRing(line[i].x, line[i].z, r) && d > 12) crosses = true;
  }
  if (shore > 300) continue;
  if (crosses) { console.log(`!! a lake of ${(a / 1e4).toFixed(1)} ha lies under the road (a bridge or a wrong polygon): left out`); continue; }
  // Over water the DEM is the flat surface: the median of the grid inside is the level. Never
  // above the road beside the shore (the road may climb past a small lake); a lake too small for
  // the grid takes the road's height less 0.8 m.
  const hs = [];
  const bx0 = Math.min(...r.x), bx1 = Math.max(...r.x), bz0 = Math.min(...r.z), bz1 = Math.max(...r.z);
  for (let gz = Math.max(0, Math.ceil((bz0 - fine.z0) / fine.cell)); gz < fine.h && fine.z0 + gz * fine.cell <= bz1; gz++) {
    for (let gx = Math.max(0, Math.ceil((bx0 - fine.x0) / fine.cell)); gx < fine.w && fine.x0 + gx * fine.cell <= bx1; gx++) {
      // A planned loop's ground is no longer the elevation data: the level comes from the ground as built.
      if (inRing(fine.x0 + gx * fine.cell, fine.z0 + gz * fine.cell, r)) hs.push(design || cfg.fine?.lidar ? fine.data[gz * fine.w + gx] : demAtXZ(fine.x0 + gx * fine.cell, fine.z0 + gz * fine.cell));
    }
  }
  hs.sort((p, q) => p - q);
  near.sort((p, q) => p - q);
  const byRoad = near.length ? near[Math.floor(near.length / 2)] - 0.8 : Infinity;
  // The reshaped ground can leave a lake's bed on a slope; a basin cut into it was a 170 m pit.
  if (design && (!hs.length || hs[Math.floor(hs.length * 0.9)] - hs[Math.floor(hs.length * 0.1)] > 8)) { console.log(`a lake of ${(a / 1e4).toFixed(1)} ha has no flat bed on the planned ground: left out`); continue; }
  const byDem = hs.length >= 3 ? hs[Math.floor(hs.length * 0.5)] - 0.3 : Infinity;
  const level = Math.min(byRoad, byDem, highestLevel(r, line.map((p) => p.x), line.map((p) => p.z), y, fine));
  if (!Number.isFinite(level)) continue;
  // A real route shows the lake's real name; a landscape loop a plain label.
  const label = (REAL && osmName.get(latlon)) || `lake ${lakes.length + 1}`;
  console.log(`${label}: ${(a / 1e4).toFixed(1)} ha, shore ${shore.toFixed(0)} m from the road, water ${level.toFixed(1)} m`);
  lakes.push({ name: label, level: Math.round(level * 10) / 10, ...r });
}

lakes.push(...madeLakes);

// ---------------------------------------------------------------- the sea (real routes on a coast)
// `sea: '<name>'` in a route's config: the sea from the OpenStreetMap coastline over the whole
// terrain box (sea.mjs), as one more mapped water area at 0 m (cached in data/osm/loop-<id>-coast.json).
if (cfg.sea) {
  const corners = [[coarse.x0, coarse.z0], [coarse.x0 + (coarse.w - 1) * coarse.cell, coarse.z0 + (coarse.h - 1) * coarse.cell]].map(([x, z]) => toLL(x, z));
  const box = { west: Math.min(corners[0].lon, corners[1].lon), east: Math.max(corners[0].lon, corners[1].lon), south: Math.min(corners[0].lat, corners[1].lat), north: Math.max(corners[0].lat, corners[1].lat) };
  const coastFile = path.join(ROOT, `data/osm/loop-${id}-coast.json`);
  if (!fs.existsSync(coastFile)) {
    const m = 0.05;
    const q = `[out:json][timeout:120];way[natural=coastline](${box.south - m},${box.west - m},${box.north + m},${box.east + m});out geom;`;
    let text = '';
    for (let k = 0; k < 9 && !text.startsWith('{'); k++) {
      const host = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'][k % 3];
      try { text = await (await fetch(host, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'User-Agent': 'route-research/1.0', 'Content-Type': 'application/x-www-form-urlencoded' } })).text(); } catch { /* next */ }
      if (!text.startsWith('{')) await new Promise((r) => setTimeout(r, 5000));
    }
    if (!text.startsWith('{')) throw new Error('Overpass did not answer for the coastline; try again later');
    fs.writeFileSync(coastFile, text);
  }
  const dropped = [];
  const seaList = [];
  const rings = seaRings(JSON.parse(fs.readFileSync(coastFile, 'utf8')).elements.filter((w) => w.geometry), box, dropped);
  for (const d of new Set(dropped)) console.log(`!! sea: ${d}`);
  for (const ringLL of rings) {
    const full = ringXZ(ringLL.map(([lon, lat]) => [lat, lon]));
    // 3 m is well under a terrain cell; the coast keeps its coves.
    const r = simplifyRing(full.x, full.z, 3);
    if (area(r) < 20000) continue;
    let over = 0, at = -1;
    for (let i = 0; i < N; i += 2) if (inRing(line[i].x, line[i].z, r) && ringDist(line[i].x, line[i].z, r) > 12) { over++; if (at < 0) at = i; }
    if (over) console.log(`!! the road is over the sea for ${over * 2} m from km ${(at / 1000).toFixed(2)} (a bridge, a tunnel under a cape, or a coastline drawn across the road)`);
    console.log(`${cfg.sea}: ${(area(r) / 1e6).toFixed(1)} km², ${r.x.length} points (${full.x.length} before simplifying)`);
    seaList.push({ name: cfg.sea, level: 0, ...r });
  }
  // Bays and harbour basins are mapped as water inside the coastline too: they are the sea, so
  // they are not drawn a second time.
  for (let k = lakes.length - 1; k >= 0; k--) {
    const l = lakes[k];
    let inSea = 0;
    for (let i = 0; i < l.x.length; i++) if (seaList.some((r) => inRing(l.x[i], l.z[i], r) || ringDist(l.x[i], l.z[i], r) < 30)) inSea++;
    if (inSea > l.x.length / 2) { console.log(`${l.name} is part of the sea: drawn as the sea`); lakes.splice(k, 1); }
  }
  lakes.push(...seaList);
}

// ---------------------------------------------------------------- real rivers and streams
// `water: {file, width, reach, steepest}` in a real route's config: the OSM rivers and streams beside the road
// (rivers.mjs), from its own Overpass answer. Only the names in `width` (metres) are drawn, never a
// stretch in a pipe (`tunnel=culvert`), nor one falling faster than `steepest`.
if (cfg.water) {
  const src = JSON.parse(fs.readFileSync(path.join(ROOT, cfg.water.file), 'utf8'));
  const ways = src.elements.filter((w) => cfg.water.width[w.tags?.name] && !w.tags.tunnel).map((w) => ({ ...w, tags: { ...w.tags, width: String(cfg.water.width[w.tags.name]) } }));
  rivers.push(...buildRivers(ways, { toXZ, grid: fine, reach: cfg.water.reach, steepest: cfg.water.steepest, road: line.map((p, i) => ({ x: p.x, z: p.z, y: y[i] })).filter((_, i) => i % 4 === 0) }));
  console.log(`rivers and streams: ${rivers.length} pieces, ${(rivers.reduce((a, r) => a + r.x.length, 0) / 100).toFixed(1)} km`);
}

// ---------------------------------------------------------------- loop file
const r1 = (v) => Math.round(v * 10) / 10;
// A chapel whose porch spans the road (`porch: [lon, lat]`, the middle of the passage).
const porchAt = cfg.porch ? toXZ({ lon: cfg.porch[0], lat: cfg.porch[1] }) : null;
const porch = porchAt ? { x: r1(porchAt.x), z: r1(porchAt.z) } : null;
const secLen = cuts.map((c, s) => (cuts[s + 1] ?? N) - c);
const { flora, ...scenery } = cfg.scenery;
const loop = {
  id,
  name: cfg.name,
  description: cfg.description,
  difficulty: cfg.difficulty,
  ...(REAL ? { country: cfg.country, region: cfg.region } : { landscape: cfg.landscape }),
  // Barriers on set stretches (routes.mjs `roadside`): km on the built line, or a whole climb
  // by name (its section), → metres along the line.
  ...(REAL && cfg.roadside?.length ? {
    roadside: cfg.roadside.map((r) => {
      let span = r.km?.map((k) => Math.round(k * 1000));
      if (r.climb) {
        const c = climbs.find((q) => q.name === r.climb);
        if (!c) throw new Error(`roadside: no climb "${r.climb}"`);
        const a = secLen.slice(0, c.fromSection).reduce((p, q) => p + q, 0);
        span = [a, a + secLen.slice(c.fromSection, c.toSection + 1).reduce((p, q) => p + q, 0)];
      }
      if (!span) throw new Error('roadside: give km or climb');
      return { from: span[0], to: span[1], kind: r.kind, side: r.side === 'left' ? -1 : r.side === 'right' ? 1 : 0, ...(r.valley ? { valley: true } : {}), note: r.note };
    }),
  } : {}),
  ...(rails.length ? { roadside: rails.map((r) => ({ ...r, note: 'planned loop' })) } : {}),
  scenery,
  flora,
  climbs,
  towns,
  track: {
    source: REAL
      ? `Road line, towns${lakes.length ? ', lakes' : ''}, tunnels and bridges © OpenStreetMap contributors (ODbL), routed with BRouter. Climbs: published profiles (${[...new Set(cfg.climbs.flatMap((c) => c.profile?.sources ?? []).map((u) => new URL(u).hostname.replace(/^(www|profils)\./, '')))].join(', ')}). ${[...new Set([cfg.lidar, cfg.fine?.lidar].flat().filter((l) => l === 'ign-fr-hd'))].length ? 'Near ground and road shape: LiDAR HD © IGN (Licence Ouverte 2.0). Far mountains' : 'Terrain and the road between climbs'}: Terrain Tiles (SRTM and others).`
      : `Road line${lakes.length ? ' and lakes' : ''} © OpenStreetMap contributors (ODbL), routed with BRouter. Terrain and road height: Terrain Tiles (SRTM and others).`,
    origin: { lat: +lat0.toFixed(7), lon: +lon0.toFixed(7) },
    loop: true,
    ...(lakes.length || rivers.length || porch ? { places: { lakes, lots: [], ...(rivers.length ? { rivers } : {}), ...(porch ? { porch } : {}) } } : {}),
    sections: secLen,
    x: out.map((p) => r1(p.x)),
    z: out.map((p) => r1(p.z)),
    // A planned road keeps centimetres: at 10 cm the gradient jumped by 1-2 % every few metres.
    y: out.map((p) => (design ? Math.round(p.y * 100) / 100 : r1(p.y))),
    sec: out.map((p) => p.sec),
    terrain: { file: `${id}.bin`, grids: [fine, coarse].map(({ x0, z0, cell, w, h }) => ({ x0, z0, cell, w, h })) },
  },
};
fs.mkdirSync(path.join(ROOT, OUT_DIR), { recursive: true });
fs.writeFileSync(path.join(ROOT, `${OUT_DIR}/${id}.json`), JSON.stringify(loop));
let up = 0;
for (let i = 1; i <= N; i++) up += Math.max(0, y[i % N] - y[i - 1]);
console.log(`wrote loop ${id}: ${(N / 1000).toFixed(2)} km, ${Math.round(up)} m up, ${out.length} points, ${secLen.length} sections; terrain ${(bin.length / 1024).toFixed(0)} KB (fine ${fine.w}×${fine.h}, coarse ${coarse.w}×${coarse.h})`);
// A real route has the real place's land cover (forest, meadow, rock, scree, water) like the
// real climbs (cover.mjs, written into the route file and <id>.cover.bin). Skip with NO_COVER=1.
if (REAL && !process.env.NO_COVER) await buildCover(id, { woodedHomes: !!cfg.woodedHomes, heathByWorldCover: !!cfg.heathByWorldCover, scrubByWorldCover: !!cfg.scrubByWorldCover, meadows: cfg.meadows });
