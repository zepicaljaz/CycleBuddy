// Side roads of a real route: the OpenStreetMap roads that meet, cross or run near the ridden
// line, drawn in the world for the look only (nobody rides them).
//   node scripts/real-track/sideroads.mjs              (every real route, cached answers)
//   node scripts/real-track/sideroads.mjs <id> --fetch (ask Overpass again for this route)
// In:  src/routes/real/routes/<id>.json (line + origin), highways round it from Overpass,
//      cached in data/osm/sideroads-<id>.json.
// Out: src/routes/real/sideroads/<id>.json: each road as a polyline in the route's metres
//      (x east, z south), with its width and surface. Rules: docs/REAL_ROADS.md → "Side roads".
//
// What is kept: roads for cars, lanes and paved farm tracks (footways, paths, cycle paths and
// steps are not: they would double the road or cross fields as tarmac). A road in a tunnel, or on
// a bridge longer than SHORT_BRIDGE, is left out (it would be laid over the valley or the hill);
// a short bridge over a brook stays, so the road does not break there. The ridden road's own
// ways lie on the line and fall away; the part of a way within reach of the ridden road's edge
// is cut, and a way that reaches the road keeps its own path in to the road's edge (the junction).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projection } from './geo.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
/** The ridden road's half width (ROAD_HALF_WIDTH in terrainField.ts). */
const ROAD_HALF = 3.8;

/**
 * Per OSM class: drawn width (m) and how far from the ridden line it is kept (m). Main roads are
 * seen from further away; a farm track only near the road.
 */
const CLASSES = {
  motorway: [11, 400], trunk: [9, 400], primary: [7, 400], secondary: [6.5, 400], tertiary: [6, 400],
  motorway_link: [5, 250], trunk_link: [5, 250], primary_link: [5, 250], secondary_link: [5, 250], tertiary_link: [5, 250],
  unclassified: [5, 300], residential: [5, 220], living_street: [4.5, 200], pedestrian: [4, 160],
  service: [3.5, 140], track: [3, 140],
};
/** A bridge this long or shorter (a brook, a ditch) is kept as road; longer ones are left out. */
const SHORT_BRIDGE = 25;
/** A way that comes within reach of the ridden road is followed this far (m) along its own path to the edge. */
const APPROACH = 40;
/**
 * Roundabouts: the ring's ways (`junction=roundabout|circular`) are one roundabout, drawn whole
 * (ring, apron, island) instead of as roads. Circulating width kept between these (m); a ring is
 * kept when its ways go at least RING_CLOSED of the way round. Roads coming in stop RING_IN short
 * of its outer edge (their mouth tucks in under the ring).
 */
const RING_WIDTH = [6, 9];
const RING_CLOSED = 0.85;
const RING_IN = 0.3;

/**
 * Carriageway width from the way's own tags where it has them: `width` (metres; OSM's width is
 * the carriageway), else `lanes` × 3 m, else the class default. Kept between 2.5 and 12 m.
 */
function widthOf(tags, fallback) {
  const raw = String(tags.width ?? tags['width:carriageway'] ?? '').replace(',', '.').trim();
  const m = /^([0-9.]+)\s*(m)?$/.exec(raw);
  if (m && Number(m[1]) >= 2.5 && Number(m[1]) <= 12) return Math.round(Number(m[1]) * 10) / 10;
  const lanes = Number(tags.lanes);
  if (Number.isFinite(lanes) && lanes >= 1 && lanes <= 4 && tags.highway !== 'track') return Math.max(fallback, Math.min(12, lanes * 3));
  if (tags.highway === 'service' && tags.service === 'driveway') return 3;
  return fallback;
}

/** Paved or not: the `surface` tag, else the track's grade, else paved (roads for cars). */
function surfaceOf(tags) {
  if (tags.surface) return tags.surface;
  if (tags.highway === 'track') return tags.tracktype === 'grade1' ? 'paved' : 'unpaved';
  return 'paved';
}
const PAVED = /^(asphalt|paved|concrete|concrete:plates|paving_stones|sett|cobblestone|chipseal|metal|unhewn_cobblestone)$/;

async function overpass(q) {
  let last;
  for (let round = 0; round < 4; round++) for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'route-research/1.0' },
        body: 'data=' + encodeURIComponent(q),
        signal: AbortSignal.timeout(240000),
      });
      const text = await res.text();
      if (res.ok && text.startsWith('{')) return JSON.parse(text);
      throw new Error(`${url} HTTP ${res.status}`);
    } catch (e) {
      last = e;
      console.warn('  ' + String(e).slice(0, 120));
      await new Promise((r) => setTimeout(r, 4000 + 6000 * round));
    }
  }
  throw last;
}

/** Grid hash of the line's segments, for nearest-distance lookups. */
function lineIndex(xs, zs) {
  const CELL = 50;
  const cells = new Map();
  const key = (i, j) => i * 100003 + j;
  for (let i = 0; i < xs.length; i++) {
    const k = (i + 1) % xs.length;
    const x0 = Math.min(xs[i], xs[k]), x1 = Math.max(xs[i], xs[k]), z0 = Math.min(zs[i], zs[k]), z1 = Math.max(zs[i], zs[k]);
    for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) {
      for (let b = Math.floor(z0 / CELL); b <= Math.floor(z1 / CELL); b++) {
        const kk = key(a, b);
        let list = cells.get(kk);
        if (!list) cells.set(kk, (list = []));
        list.push(i);
      }
    }
  }
  /** Distance from (x, z) to the line, searching `reach` metres round it (Infinity past that). */
  return (x, z, reach = 60) => {
    let best = Infinity;
    const r = Math.ceil(reach / CELL);
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    for (let a = ci - r; a <= ci + r; a++) {
      for (let b = cj - r; b <= cj + r; b++) {
        const list = cells.get(key(a, b));
        if (!list) continue;
        for (const i of list) {
          const k = (i + 1) % xs.length;
          const dx = xs[k] - xs[i], dz = zs[k] - zs[i];
          const l2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((x - xs[i]) * dx + (z - zs[i]) * dz) / l2));
          const d = Math.hypot(xs[i] + dx * t - x, zs[i] + dz * t - z);
          if (d < best) best = d;
        }
      }
    }
    return best;
  };
}

/** Douglas-Peucker on [x, z] points. */
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, az] = pts[a], [bx, bz] = pts[b];
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
    let far = -1, fd = tol;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - ax) * dz - (pts[i][1] - az) * dx) / L;
      if (d > fd) { fd = d; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Points every `step` metres along a polyline. */
function resample(pts, step) {
  const out = [pts[0]];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const L = Math.hypot(bx - ax, bz - az);
    let t = step - carry;
    while (t <= L) { out.push([ax + ((bx - ax) * t) / L, az + ((bz - az) * t) / L]); t += step; }
    carry = L - (t - step);
  }
  const last = pts[pts.length - 1];
  const tail = out[out.length - 1];
  if (Math.hypot(last[0] - tail[0], last[1] - tail[1]) > 0.5) out.push(last);
  return out;
}

async function build(id, fetchNew) {
  const file = JSON.parse(fs.readFileSync(path.join(ROOT, `src/routes/real/routes/${id}.json`), 'utf8'));
  const t = file.track;
  const { toXZ, toLL } = projection(t.origin.lat, t.origin.lon);
  const cache = path.join(ROOT, `data/osm/sideroads-${id}.json`);
  if (fetchNew || !fs.existsSync(cache)) {
    // Points every ~120 m along the line, `around` the widest reach.
    const pts = [];
    let acc = Infinity;
    for (let i = 0; i < t.x.length; i++) {
      if (i > 0) acc += Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]);
      if (acc < 120) continue;
      acc = 0;
      const p = toLL(t.x[i], t.z[i]);
      pts.push(`${p.lat.toFixed(5)},${p.lon.toFixed(5)}`);
    }
    const classes = Object.keys(CLASSES).join('|');
    const q = `[out:json][timeout:220];way(around:400,${pts.join(',')})[highway~"^(${classes})$"];out tags geom;`;
    console.log(`${id}: asking Overpass (${pts.length} points)…`);
    const json = await overpass(q);
    fs.writeFileSync(cache, JSON.stringify({ source: '© OpenStreetMap contributors (ODbL). Overpass, roads within 400 m of the route.', fetched: new Date().toISOString().slice(0, 10), elements: json.elements }));
  }
  const ways = JSON.parse(fs.readFileSync(cache, 'utf8')).elements.filter((w) => w.type === 'way');
  const dist = lineIndex(t.x, t.z);
  const { rings, ringWays } = roundabouts(ways, toXZ, dist);
  /** The roundabout whose ring (x, z) is on or inside, or -1. */
  const inRing = (x, z) => {
    for (let i = 0; i < rings.length; i++) if (Math.hypot(x - rings[i].x, z - rings[i].z) < rings[i].r + rings[i].w / 2 - RING_IN) return i;
    return -1;
  };
  /** From `a` (inside ring `i`) toward `b` (outside), the point on its edge. */
  const ringEdge = (a, b, i) => {
    let lo = a, hi = b;
    for (let k = 0; k < 20; k++) {
      const m = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
      if (inRing(m[0], m[1]) === i) lo = m; else hi = m;
    }
    return hi;
  };
  const roads = [];
  let kept = 0;
  let total = 0;
  for (const w of ways) {
    const tags = w.tags ?? {};
    const cls = CLASSES[tags.highway];
    if (!cls) continue;
    if (ringWays.has(w)) continue;
    if (tags.area === 'yes') continue;
    if ((tags.tunnel && tags.tunnel !== 'no') || tags.covered === 'yes') continue;
    const bridge = tags.bridge && tags.bridge !== 'no';
    if (bridge) {
      let len = 0;
      const g = w.geometry ?? [];
      for (let k = 1; k < g.length; k++) {
        const a = toXZ(g[k - 1]);
        const b = toXZ(g[k]);
        len += Math.hypot(b.x - a.x, b.z - a.z);
      }
      if (len > SHORT_BRIDGE) continue;
    } else if (Number(tags.layer ?? 0) !== 0) continue;
    if (tags.highway === 'service' && /^(parking_aisle|drive-through|emergency_access)$/.test(tags.service ?? '')) continue;
    if (tags.access === 'private' && tags.highway === 'service') continue;
    const paved = PAVED.test(surfaceOf(tags));
    // One way: 1 along the way's points, -1 against them (a slip road off the ridden one has no give-way line).
    const oneway = /^(yes|1|true)$/.test(tags.oneway ?? '') ? 1 : tags.oneway === '-1' ? -1 : 0;
    // An unpaved service or track is a field way; draw it as gravel only close to the road.
    const [fallback, reach] = cls;
    const width = paved ? widthOf(tags, fallback) : Math.min(4, widthOf(tags, fallback));
    const half = width / 2;
    // Off the ridden road's asphalt and its verge: the side road's own edge stays 0.6 m clear.
    const clear = ROAD_HALF + half + 0.6;
    const line = resample((w.geometry ?? []).map((p) => { const q = toXZ({ lat: p.lat, lon: p.lon }); return [q.x, q.z]; }), 2);
    if (line.length < 2) continue;
    const d = line.map(([x, z]) => dist(x, z, Math.min(reach + 50, 450)));
    const rg = line.map(([x, z]) => inRing(x, z));
    // Runs of points kept: past the ridden road's edge and within reach.
    let run = [];
    const flush = (endJoin) => {
      if (run.length >= 2) {
        let len = 0;
        for (let k = 1; k < run.length; k++) len += Math.hypot(run[k][0] - run[k - 1][0], run[k][1] - run[k - 1][1]);
        if (len >= 12) {
          const pts = simplify(run, 0.35);
          roads.push({ w: width, s: paved ? 0 : 1, j: endJoin, ...(oneway ? { o: oneway } : {}), p: pts.flatMap(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]) });
          kept += len;
        }
      }
      run = [];
    };
    let startJoin = 0;
    const edge = ROAD_HALF + 0.2;
    // From sample `from` toward `dir`, the samples the way runs through before it reaches the
    // ridden road's edge (within APPROACH metres), with the edge point last; null when it does not.
    const approach = (from, dir) => {
      const pts = [];
      for (let j = from; j >= 0 && j < line.length && Math.abs(j - from) * 2 <= APPROACH; j += dir) {
        // Through a roundabout first: it meets the ring, not the road.
        if (rg[j] >= 0) return null;
        if (d[j] < edge) {
          const e = edgePoint(line[j], line[j - dir], dist, edge);
          return e ? [...pts, e] : null;
        }
        pts.push(line[j]);
      }
      return null;
    };
    for (let k = 0; k < line.length; k++) {
      total += k ? 2 : 0;
      const inReach = d[k] <= reach;
      const clearOf = d[k] >= clear;
      if (inReach && clearOf && rg[k] < 0) {
        if (!run.length) {
          // Coming off the ridden road: the way's own path from its edge (the junction).
          startJoin = 0;
          if (k > 0 && rg[k - 1] >= 0) {
            // Out of a roundabout: from its ring's edge.
            run.push(ringEdge(line[k - 1], line[k], rg[k - 1]));
            startJoin = 4;
          } else if (k > 0 && d[k - 1] < clear) {
            const back = approach(k - 1, -1);
            if (back) {
              run.push(...back.reverse());
              startJoin = 1;
            }
          }
        }
        run.push(line[k]);
      } else {
        if (run.length && rg[k] >= 0) {
          // Into a roundabout: to its ring's edge.
          run.push(ringEdge(line[k], line[k - 1], rg[k]));
          flush(startJoin | 8);
        } else if (run.length && d[k] < clear) {
          const on = approach(k, 1);
          if (on) {
            run.push(...on);
            flush(startJoin | 2);
          } else flush(startJoin);
        } else flush(startJoin);
      }
    }
    flush(startJoin);
  }
  // `o`: one way (1 in the order of `p`, -1 against it).
  // `j`: bit 1 the first point is a junction with the ridden road, bit 2 the last one; bit 4 the
  // first point is at a roundabout's edge, bit 8 the last one.
  const out = { source: '© OpenStreetMap contributors (ODbL)', fetched: JSON.parse(fs.readFileSync(cache, 'utf8')).fetched, roads, rings };
  fs.mkdirSync(path.join(ROOT, 'src/routes/real/sideroads'), { recursive: true });
  const outFile = path.join(ROOT, `src/routes/real/sideroads/${id}.json`);
  fs.writeFileSync(outFile, JSON.stringify(out));
  console.log(`${id}: ${roads.length} side roads, ${rings.length} roundabouts, ${(kept / 1000).toFixed(1)} km drawn (of ${(total / 1000).toFixed(1)} km of ways fetched), ${(fs.statSync(outFile).size / 1024).toFixed(0)} KB`);
}

/**
 * The roundabouts among the ways: ring ways joined end to end into rings, each fitted with a
 * centre and the radius of its ring's centre line, and its width from its tags. Rings that do
 * not close (a `circular` arc) stay roads. Out: `rings` [{x, z, r, w}] and the ways they used.
 */
function roundabouts(ways, toXZ, dist) {
  const ring = ways.filter((w) => /^(roundabout|circular)$/.test(w.tags?.junction ?? '') && CLASSES[w.tags?.highway] && (w.geometry?.length ?? 0) >= 2);
  const parent = ring.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const ends = new Map();
  ring.forEach((w, i) => {
    for (const g of [w.geometry[0], w.geometry[w.geometry.length - 1]]) {
      const k = `${g.lat.toFixed(7)},${g.lon.toFixed(7)}`;
      if (ends.has(k)) parent[find(i)] = find(ends.get(k));
      else ends.set(k, i);
    }
  });
  const groups = new Map();
  ring.forEach((w, i) => {
    const g = find(i);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(w);
  });
  const rings = [];
  const ringWays = new Set();
  for (const ws of groups.values()) {
    const pts = ws.flatMap((w) => resample(w.geometry.map((p) => { const q = toXZ(p); return [q.x, q.z]; }), 1));
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
    const cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    const r = pts.reduce((a, p) => a + Math.hypot(p[0] - cx, p[1] - cz), 0) / pts.length;
    // How far round the ring the ways go, in 10° steps.
    const bins = new Set(pts.map((p) => Math.floor(((Math.atan2(p[1] - cz, p[0] - cx) + Math.PI) / (2 * Math.PI)) * 36) % 36));
    if (bins.size < 36 * RING_CLOSED || r < 2) continue;
    const tags = ws[0].tags;
    const cls = CLASSES[tags.highway];
    if (dist(cx, cz, Math.min(cls[1] + 50, 450)) > cls[1]) continue;
    const w = Math.max(RING_WIDTH[0], Math.min(RING_WIDTH[1], widthOf(tags, cls[0])));
    rings.push({ x: Math.round(cx * 10) / 10, z: Math.round(cz * 10) / 10, r: Math.round(r * 10) / 10, w });
    for (const way of ws) ringWays.add(way);
  }
  return { rings, ringWays };
}

/**
 * Where a way meets the ridden road: from `inside` (near the line) toward `outside`, the point at
 * `edge` metres from the line, found by halving. Null when the way never comes that close
 * (it passes by, it does not join).
 */
function edgePoint(inside, outside, dist, edge) {
  if (dist(inside[0], inside[1]) > edge + 2.5) {
    // The way's nearest sample is still off the road: it ends near it (a lane stopping short).
    return null;
  }
  let a = inside, b = outside;
  for (let k = 0; k < 20; k++) {
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (dist(m[0], m[1]) < edge) a = m; else b = m;
  }
  return b;
}

const args = process.argv.slice(2);
const fetchNew = args.includes('--fetch');
const ids = args.filter((a) => !a.startsWith('--'));
const all = fs.readdirSync(path.join(ROOT, 'src/routes/real/routes')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
for (const id of ids.length ? ids : all) await build(id, fetchNew);
