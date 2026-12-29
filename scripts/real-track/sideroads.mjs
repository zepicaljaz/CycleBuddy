// Side roads of a real route: the OpenStreetMap roads that meet, cross or run near the ridden
// line, drawn in the world for the look only (nobody rides them).
//   node scripts/real-track/sideroads.mjs              (every real route, cached answers)
//   node scripts/real-track/sideroads.mjs <id> --fetch (ask Overpass again for this route)
// In:  src/routes/real/routes/<id>.json, or for a climb in PICKED tracks/<id>.json (line + origin), highways round it from Overpass,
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
import { ROUTES } from './routes.mjs';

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
/**
 * Drawn: only the main roads, the ones that link towns and cities (Domen, 2026-12-16: the lanes,
 * streets and farm tracks got in the way of the countryside objects). The other classes stay in
 * CLASSES for the query and for roundabout rings, but are not drawn.
 */
const MAIN = new Set(['motorway', 'trunk', 'primary', 'secondary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link']);
/**
 * A real climb (src/routes/real/tracks/<id>.json) draws no side roads by itself; one listed here
 * gets exactly these ways and no others, whatever their class or the hillside they lie on (asked
 * for after a ride: the junctions a rider sees). `width`: metres where the aerial photo shows
 * another width than the class (the two ramps are drawn as one road); `rings`: the same for a
 * roundabout, by one of its ways (`r` the ring's centre line).
 */
const PICKED = {
  'loze-brides-les-bains': {
    ways: [
      // 1.0 km: the two one-way ramps up from the D 915, the main road the climb turns off.
      72981667, 267078947,
      // Le Chandon's own lane, off the D 90 below the village and back to it above.
      184118102, 1204034758, 1204034754, 184118094,
      // The roundabout at 11.04 km: its ring, and the D 98 (Route du Plantin) north.
      329742758, 1252094109, 329742760, 150739209, 609755015, 329742761, 150739206, 4250554, 150739205,
      // The small one at the Altiport junction, 14.75 km.
      844924014,
      // Méribel: the main street into the centre, then the streets off the ridden road, going up.
      4250587, 1204034739, 1204034741, 183367325, 562569590, 459198958, 609755010, 562569593, 459197666, 562569595,
      181240166, 997958951, 181247422, 181251811, 181102756, 43814293, 181252129, 43814294, 37718028,
      181508714, 181288019, 181288004, 181288015, 1203296223, 37718788, 37718789, 181514002, 37718796,
      1203296222, 181600481, 68615544, 183435443, 103081218,
    ],
    width: { 72981667: 7, 267078947: 7 },
    rings: [{ way: 150739209, r: 13.7, w: 9 }],
  },
  'alpe-dhuez-bourg-doisans': {
    // 10.79 km: the D 211F, the resort's other way in, and its last metres across the island.
    ways: [264100557, 264100558],
  },
  'monte-grappa-semonzo': {
    // 18.28 km: the SP 149 up from Caupo, which runs straight through where the climb's road joins it.
    ways: [1251928710, 135636609],
    // Two lanes with edge lines, as wide as the part of the SP 149 that is ridden.
    width: { 1251928710: 7.6, 135636609: 7 },
  },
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
 * Beside the ridden road: a way running along it (within BESIDE_COS of parallel) with its edge
 * less than BESIDE_GAP metres from the ridden road's is the other half of a dual carriageway or a
 * slip lane, and is not drawn (the ridden road stands for the whole road).
 */
const BESIDE_GAP = 10;
const BESIDE_COS = 0.92;
/**
 * Two one-way ways in opposite directions along each other, their centre lines at most PAIR_GAP
 * apart (within PAIR_COS of parallel), are one dual carriageway: drawn as one two-way road down
 * the middle. They must run together for PAIR_MIN metres.
 */
const PAIR_GAP = 26;
const PAIR_COS = 0.85;
const PAIR_MIN = 20;
/**
 * The entry and exit of a road coming into a roundabout, mapped as two one-way ways round a
 * splitter island, come in at an angle to each other: paired when both end on the same ring,
 * within RING_PAIR_COS of opposite and RING_PAIR_GAP apart.
 */
const RING_PAIR_GAP = 32;
const RING_PAIR_COS = 0.3;
/**
 * A loose end (no junction, no ring, no other road there) within REACH_GAP metres of the ridden
 * road's edge is carried on to it, turning toward it by at most REACH_TURN per 2 m, over at most
 * REACH_PATH metres; then it is a junction.
 */
const REACH_GAP = 20;
const REACH_PATH = 45;
const REACH_TURN = 0.21;
/**
 * A road shorter than STUB metres with a loose end is not drawn, nor one shorter than LONE with
 * both ends loose, nor a group of side roads joined only to each other and the ridden road that
 * is shorter than STUB in all (a lay-by, a stub of an arm round a splitter island).
 */
const STUB = 60;
const LONE = 120;
/** A link this short between the ridden road and a roundabout it rides through is part of its own junction (a slip round a splitter island): not drawn. */
const SLIP = 45;
/**
 * A road with STEEP_SHARE of its length on ground steeper than STEEP across it (the terrain
 * model, 24 m across) is not drawn: a bench cut into a steep slope looks like a scar.
 */
const STEEP = 0.45;
const STEEP_SHARE = 0.4;
/** Nor a road zigzagging up a hillside: SWITCHBACKS hairpins or more on ground SWITCHBACK_SLOPE steep across, on average. */
const SWITCHBACKS = 2;
const SWITCHBACK_SLOPE = 0.2;
/**
 * Nor a road on a hillside at all: HILL_SHARE of its length on ground falling more than HILL
 * (the fall line, over 20 m), whether or not it joins the ridden road. With no houses drawn along
 * them, lanes wandering up a meadow or a wooded slope look like scars (reported 2026-12-10).
 */
const HILL = 0.15;
const HILL_SHARE = 0.35;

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
  const hit = { d: Infinity, px: 0, pz: 0, tx: 1, tz: 0 };
  /** Distance from (x, z) to the line, searching `reach` metres round it (Infinity past that). */
  const dist = (x, z, reach = 60) => {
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
          if (d < best) {
            best = d;
            const l = Math.sqrt(l2);
            hit.px = xs[i] + dx * t;
            hit.pz = zs[i] + dz * t;
            hit.tx = dx / l;
            hit.tz = dz / l;
          }
        }
      }
    }
    hit.d = best;
    return best;
  };
  /** The nearest point of the line and its direction there (shared scratch). */
  dist.near = (x, z, reach = 60) => {
    dist(x, z, reach);
    return hit;
  };
  return dist;
}

/** Length of a polyline of [x, z] points. */
function lengthOf(pts) {
  let len = 0;
  for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
  return len;
}

/** The route's terrain model (its own .bin, decimetres) as a height sampler (x, z) → m, NaN outside. */
function terrainOf(file) {
  const t = file.track.terrain;
  if (!t) return () => NaN;
  const raw = fs.readFileSync(path.join(ROOT, 'src/assets/terrain', t.file));
  const u16 = new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
  let off = 0;
  const grids = t.grids.map((g) => {
    const data = u16.subarray(off, off + g.w * g.h);
    off += g.w * g.h;
    return { ...g, data };
  });
  return (x, z) => {
    for (const g of grids) {
      const fx = (x - g.x0) / g.cell;
      const fz = (z - g.z0) / g.cell;
      if (fx < 0 || fz < 0 || fx >= g.w - 1 || fz >= g.h - 1) continue;
      const gx = Math.floor(fx), gz = Math.floor(fz), tx = fx - gx, tz = fz - gz, W = g.w, d = g.data;
      const a = d[gz * W + gx] * (1 - tx) + d[gz * W + gx + 1] * tx;
      const b = d[(gz + 1) * W + gx] * (1 - tx) + d[(gz + 1) * W + gx + 1] * tx;
      return (a * (1 - tz) + b * tz) / 10;
    }
    return NaN;
  };
}

/** A grid hash of roads' segments: `near(x, z, r)` lists [road, segment index] within about r metres. */
function segmentIndex(roads) {
  const CELL = 20;
  const cells = new Map();
  const key = (i, j) => i * 100003 + j;
  roads.forEach((r, ri) => {
    for (let k = 1; k < r.pts.length; k++) {
      const [ax, az] = r.pts[k - 1], [bx, bz] = r.pts[k];
      for (let a = Math.floor(Math.min(ax, bx) / CELL); a <= Math.floor(Math.max(ax, bx) / CELL); a++) {
        for (let b = Math.floor(Math.min(az, bz) / CELL); b <= Math.floor(Math.max(az, bz) / CELL); b++) {
          const kk = key(a, b);
          let list = cells.get(kk);
          if (!list) cells.set(kk, (list = []));
          list.push(ri, k);
        }
      }
    }
  });
  return (x, z, r) => {
    const out = [];
    const n = Math.ceil(r / CELL);
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    for (let a = ci - n; a <= ci + n; a++) for (let b = cj - n; b <= cj + n; b++) {
      const list = cells.get(key(a, b));
      if (list) for (let e = 0; e < list.length; e += 2) out.push(list[e], list[e + 1]);
    }
    return out;
  };
}

/** Nearest point of segment k of `pts` to (x, z): [distance, x, z, unit dx, unit dz]. */
function onSegment(pts, k, x, z) {
  const [ax, az] = pts[k - 1], [bx, bz] = pts[k];
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
  const px = ax + dx * t, pz = az + dz * t;
  const l = Math.sqrt(l2);
  return [Math.hypot(px - x, pz - z), px, pz, dx / l, dz / l];
}

/** Unit direction of travel along `pts` at point k (both ways: along the points). */
function dirAt(pts, k) {
  const a = pts[Math.max(0, k - 2)], b = pts[Math.min(pts.length - 1, k + 2)];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
}

/**
 * Dual carriageways among the side roads: a one-way road with another one-way road beside it the
 * other way becomes one two-way road down the middle; the stretch of the other that ran beside it
 * goes (what is left of it stays as its own roads). Longest first.
 */
function mergePairs(roads, rings) {
  const one = roads.filter((r) => r.o && r.s === 0);
  const index = segmentIndex(one);
  // The ring each one-way road ends on, if any.
  const ringOf = new Map();
  for (const r of one) {
    for (const e of [0, 1]) {
      if (!(r.j & (e ? 8 : 4))) continue;
      const g = nearestRing(rings, e ? r.pts[r.pts.length - 1] : r.pts[0]);
      if (g) ringOf.set(r, g);
    }
  }
  const limits = (A, B) => (ringOf.has(A) && ringOf.get(A) === ringOf.get(B) ? [RING_PAIR_GAP, RING_PAIR_COS] : [PAIR_GAP, PAIR_COS]);
  const gone = new Set();
  let merged = 0;
  const order = one.map((r, i) => i).sort((a, b) => lengthOf(one[b].pts) - lengthOf(one[a].pts));
  for (const ai of order) {
    const A = one[ai];
    if (gone.has(A) || !A.o) continue;
    // Each point of A: the nearest point of a one-way road beside it, going the other way.
    const partner = A.pts.map(([x, z], k) => {
      const [ux, uz] = dirAt(A.pts, k);
      let best = null;
      const near = index(x, z, RING_PAIR_GAP);
      for (let e = 0; e < near.length; e += 2) {
        const B = one[near[e]];
        if (B === A || gone.has(B) || !B.o) continue;
        const [gap, cos] = limits(A, B);
        const [d, px, pz, bx, bz] = onSegment(B.pts, near[e + 1], x, z);
        if (d > gap || (best && d >= best.d)) continue;
        if (((ux * bx + uz * bz) * A.o * B.o) > -cos) continue;
        best = { d, B, px, pz };
      }
      return best;
    });
    const count = new Map();
    for (const p of partner) if (p) count.set(p.B, (count.get(p.B) ?? 0) + 1);
    const with_ = [...count].filter(([, n]) => n * 2 >= PAIR_MIN).map(([B]) => B);
    if (!with_.length) continue;
    const orig = A.pts.map((p) => [...p]);
    // A moves to the middle, easing in and out over 10 m where the pair starts and ends.
    const shift = A.pts.map((_, k) => (partner[k] && with_.includes(partner[k].B) ? [(partner[k].px - orig[k][0]) / 2, (partner[k].pz - orig[k][1]) / 2] : [0, 0]));
    for (let pass = 0; pass < 2; pass++) {
      const s0 = shift.map((v) => [...v]);
      for (let k = 0; k < shift.length; k++) {
        let sx = 0, sz = 0, n = 0;
        for (let m = Math.max(0, k - 5); m <= Math.min(shift.length - 1, k + 5); m++) {
          sx += s0[m][0];
          sz += s0[m][1];
          n++;
        }
        shift[k] = [sx / n, sz / n];
      }
    }
    for (let k = 0; k < A.pts.length; k++) A.pts[k] = [orig[k][0] + shift[k][0], orig[k][1] + shift[k][1]];
    A.w = Math.max(A.w, ...with_.map((B) => B.w));
    A.o = 0;
    A.pair = true;
    merged++;
    // Ends at a roundabout stay on its edge.
    for (const e of [0, 1]) {
      if (!(A.j & (e ? 8 : 4))) continue;
      const k = e ? A.pts.length - 1 : 0;
      const ring = nearestRing(rings, A.pts[k]);
      if (ring) A.pts[k] = onRingEdge(ring, A.pts[k]);
    }
    // The other carriageway goes where it ran beside A.
    const lineA = segmentIndex([{ pts: orig }]);
    for (const B of with_) {
      const [gap, cos] = limits(A, B);
      const drop = B.pts.map(([x, z], k) => {
        const [ux, uz] = dirAt(B.pts, k);
        const near = lineA(x, z, gap);
        for (let e = 0; e < near.length; e += 2) {
          const [d, , , ax, az] = onSegment(orig, near[e + 1], x, z);
          if (d <= gap && Math.abs(ux * ax + uz * az) > cos) return true;
        }
        return false;
      });
      gone.add(B);
      let run = [];
      let from = 0;
      const parts = [];
      for (let k = 0; k <= B.pts.length; k++) {
        if (k < B.pts.length && !drop[k]) {
          if (!run.length) from = k;
          run.push(B.pts[k]);
          continue;
        }
        if (run.length >= 2 && lengthOf(run) >= 12) {
          const j = (from === 0 ? B.j & 5 : 0) | (k === B.pts.length ? B.j & 10 : 0);
          parts.push({ ...B, pts: run, j, beside: [from === 0 ? B.beside[0] : false, k === B.pts.length ? B.beside[1] : false] });
        }
        run = [];
      }
      B.parts = parts;
    }
  }
  const out = [];
  for (const r of roads) {
    if (!gone.has(r)) out.push(r);
    else out.push(...(r.parts ?? []));
  }
  return { roads: out, merged };
}

function nearestRing(rings, [x, z]) {
  let best = null;
  let bd = 4;
  for (const g of rings) {
    const d = Math.abs(Math.hypot(x - g.x, z - g.z) - (g.r + g.w / 2));
    if (d < bd) {
      bd = d;
      best = g;
    }
  }
  return best;
}

function onRingEdge(g, [x, z]) {
  const l = Math.hypot(x - g.x, z - g.z) || 1;
  const R = g.r + g.w / 2 - RING_IN;
  return [g.x + ((x - g.x) / l) * R, g.z + ((z - g.z) / l) * R];
}

/**
 * Per road, per end: loose (no junction with the ridden road, no roundabout, no other road there).
 */
function looseEnds(roads, rings) {
  const index = segmentIndex(roads);
  return roads.map((r, ri) => [0, 1].map((e) => {
    if (r.j & (e ? 10 : 5)) return false;
    const [x, z] = e ? r.pts[r.pts.length - 1] : r.pts[0];
    for (const g of rings) if (Math.hypot(x - g.x, z - g.z) < g.r + g.w / 2 + 2) return false;
    const near = index(x, z, 12);
    for (let k = 0; k < near.length; k += 2) {
      if (near[k] === ri) continue;
      const o = roads[near[k]];
      if (onSegment(o.pts, near[k + 1], x, z)[0] < o.w / 2 + 1.5) return false;
    }
    return true;
  }));
}

/**
 * A loose end near the ridden road carried on to its edge: points every 2 m, turning toward the
 * road. The points to add (the edge point last), or null when it does not get there.
 */
function reachRoad(r, e, dist) {
  const n = r.pts.length;
  const [x0, z0] = e ? r.pts[n - 1] : r.pts[0];
  const [xb, zb] = e ? r.pts[Math.max(0, n - 3)] : r.pts[Math.min(n - 1, 2)];
  const start = dist(x0, z0, 80);
  const edge = ROAD_HALF + 0.2;
  if (start - edge > REACH_GAP + r.w / 2) return null;
  let dx = x0 - xb, dz = z0 - zb;
  const dl = Math.hypot(dx, dz) || 1;
  dx /= dl;
  dz /= dl;
  let x = x0, z = z0;
  const added = [];
  for (let step = 0; step * 2 <= REACH_PATH; step++) {
    const h = dist.near(x, z, 80);
    if (h.d < edge) {
      // The last step ends on the edge.
      let a = added.length ? added[added.length - 1] : [x0, z0], b = [x, z];
      for (let k = 0; k < 20; k++) {
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (dist(m[0], m[1], 80) < edge) b = m; else a = m;
      }
      if (added.length) added[added.length - 1] = b; else added.push(b);
      return added;
    }
    if (h.d > start + 5) return null;
    let tx = h.px - x, tz = h.pz - z;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    const turn = Math.atan2(dx * tz - dz * tx, dx * tx + dz * tz);
    const a = Math.max(-REACH_TURN, Math.min(REACH_TURN, turn));
    [dx, dz] = [dx * Math.cos(a) - dz * Math.sin(a), dx * Math.sin(a) + dz * Math.cos(a)];
    x += dx * 2;
    z += dz * 2;
    added.push([x, z]);
  }
  return null;
}

/**
 * Groups of side roads touching each other (an end on another road), with no roundabout: those
 * shorter than STUB in all, as a set of roads.
 */
function smallGroups(roads, rings) {
  const index = segmentIndex(roads);
  const parent = roads.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const ringed = new Set();
  roads.forEach((r, ri) => {
    if (r.j & 12) ringed.add(ri);
    for (const e of [0, 1]) {
      const [x, z] = e ? r.pts[r.pts.length - 1] : r.pts[0];
      const near = index(x, z, 12);
      for (let k = 0; k < near.length; k += 2) {
        if (near[k] === ri) continue;
        const o = roads[near[k]];
        if (onSegment(o.pts, near[k + 1], x, z)[0] < o.w / 2 + 1.5) parent[find(ri)] = find(near[k]);
      }
    }
  });
  const total = new Map();
  const hasRing = new Set();
  roads.forEach((r, i) => {
    const g = find(i);
    total.set(g, (total.get(g) ?? 0) + lengthOf(r.pts));
    if (ringed.has(i)) hasRing.add(g);
  });
  return new Set(roads.filter((_, i) => total.get(find(i)) < STUB && !hasRing.has(find(i))));
}

/**
 * Out of place on its hillside: STEEP_SHARE of its length on ground steeper than STEEP across it,
 * or SWITCHBACKS hairpins on ground SWITCHBACK_SLOPE steep on average.
 */
function onSteepSlope(r, ground) {
  let steep = 0, len = 0, sum = 0, hill = 0;
  for (let k = 1; k < r.pts.length; k++) {
    const [x, z] = r.pts[k];
    const [ux, uz] = dirAt(r.pts, k);
    const L = Math.hypot(x - r.pts[k - 1][0], z - r.pts[k - 1][1]);
    const a = ground(x - uz * 12, z + ux * 12), b = ground(x + uz * 12, z - ux * 12);
    const slope = Math.abs(a - b) / 24;
    const fall = Math.hypot(ground(x + 10, z) - ground(x - 10, z), ground(x, z + 10) - ground(x, z - 10)) / 20;
    if (!(slope === slope) || !(fall === fall)) continue;
    len += L;
    sum += slope * L;
    if (slope > STEEP) steep += L;
    if (fall > HILL) hill += L;
  }
  if (!len) return false;
  if (steep / len >= STEEP_SHARE || hill / len >= HILL_SHARE) return true;
  // Hairpins: the way turns back on itself (over 120°) within 20 m either side, counted once per 32 m.
  let pins = 0;
  let last = -Infinity;
  for (let k = 10; k + 10 < r.pts.length; k++) {
    const a = r.pts[k - 10], b = r.pts[k], c = r.pts[k + 10];
    const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]];
    const cos = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1);
    if (cos < -0.5 && k - last > 16) {
      pins++;
      last = k;
    }
  }
  return pins >= SWITCHBACKS && sum / len > SWITCHBACK_SLOPE;
}

/**
 * The side roads as the game draws them, after cutting: dual carriageways as one road, no piece of
 * the other carriageway beside the ridden road, no road on a steep slope, loose ends near the
 * ridden road carried on to it, and no stubs (short roads with a loose end).
 */
function tidy(input, rings, dist, ground, id, picked) {
  const { roads: paired, merged } = mergePairs(input, rings);
  // A small closed loop (a turning circle) is drawn as nothing, so it joins nothing either.
  let roads = paired.filter((r) => !((r.beside[0] || r.beside[1]) && lengthOf(r.pts) < STUB) && lengthOf(simplify(r.pts, 0.35)) >= 1);
  const besideCut = paired.length - roads.length;
  const before = roads.length;
  roads = roads.filter((r) => picked || r.keep || lengthOf(r.pts) < 30 || !onSteepSlope(r, ground));
  const steep = before - roads.length;
  // Slips between the ridden road and a roundabout it rides through.
  const ridden = rings.filter((g) => dist(g.x, g.z, g.r + 60) < g.r + g.w / 2);
  const atRidden = (r, e) => (r.j & (e ? 8 : 4) ? ridden.includes(nearestRing(rings, e ? r.pts[r.pts.length - 1] : r.pts[0])) : false);
  const slipCount = roads.length;
  roads = roads.filter((r) => {
    if (lengthOf(r.pts) >= SLIP) return true;
    const ends = [0, 1].map((e) => (r.j & (e ? 2 : 1) ? 'road' : atRidden(r, e) ? 'ring' : ''));
    return !(ends.includes('road') && ends.includes('ring'));
  });
  const slips = slipCount - roads.length;
  let reached = 0;
  let stubs = 0;
  for (let round = 0; round < 8; round++) {
    let loose = looseEnds(roads, rings);
    let joined = 0;
    roads.forEach((r, i) => {
      for (const e of [0, 1]) {
        if (!loose[i][e]) continue;
        const add = reachRoad(r, e, dist);
        if (!add) continue;
        r.pts = e ? [...r.pts, ...add] : [...add.reverse(), ...r.pts];
        r.j |= e ? 2 : 1;
        joined++;
      }
    });
    reached += joined;
    if (joined) loose = looseEnds(roads, rings);
    const small = smallGroups(roads, rings);
    const keep = roads.filter((r, i) => {
      const L = lengthOf(r.pts);
      const [a, b] = loose[i];
      return r.chain || !((a || b) && L < STUB) && !(a && b && L < LONE) && !small.has(r);
    });
    stubs += roads.length - keep.length;
    if (keep.length === roads.length && !joined) break;
    roads = keep;
  }
  console.log(`  ${id}: ${merged} dual carriageways as one road, ${besideCut} pieces beside the ridden road and ${slips} slips at its roundabouts left out, ${steep} on steep slopes left out, ${reached} loose ends carried on to the ridden road, ${stubs} stubs left out`);
  return roads;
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
  const picked = PICKED[id];
  const read = (dir) => JSON.parse(fs.readFileSync(path.join(ROOT, `src/routes/real/${dir}/${id}.json`), 'utf8'));
  const file = picked ? { track: read('tracks') } : read('routes');
  const t = file.track;
  const { toXZ, toLL } = projection(t.origin.lat, t.origin.lon);
  const cache = path.join(ROOT, `data/osm/sideroads-${id}.json`);
  if (picked && (fetchNew || !fs.existsSync(cache))) {
    const want = [...picked.ways, ...(picked.rings ?? []).map((r) => r.way)];
    const json = await overpass(`[out:json][timeout:120];way(id:${want.join(',')});out tags geom;`);
    const gone = want.filter((w) => !json.elements.some((e) => e.id === w));
    if (gone.length) throw new Error(`${id}: ways no longer on OpenStreetMap: ${gone.join(', ')}`);
    fs.writeFileSync(cache, JSON.stringify({ source: '© OpenStreetMap contributors (ODbL). Overpass, the ways picked in sideroads.mjs.', fetched: new Date().toISOString().slice(0, 10), elements: json.elements }));
  } else if (fetchNew || !fs.existsSync(cache)) {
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
  for (const { way, r, w } of picked?.rings ?? []) {
    const g = ways.find((e) => e.id === way).geometry[0], q = toXZ(g);
    const ring = rings.find((k) => Math.hypot(k.x - q.x, k.z - q.z) < k.r + 4);
    if (!ring) throw new Error(`${id}: no roundabout at way ${way}`);
    Object.assign(ring, { r, w });
  }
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
  // Ways the route names (routes.mjs `keepRoads`): drawn even where the hillside rule drops them.
  const named = new Set(ROUTES[id]?.keepRoads ?? []);
  const roads = [];
  let total = 0;
  // Small roads the route names (routes.mjs `accessRoads`): their ways end to end as one road,
  // with the stretch of a way that is a bridge marked, so the game lays a deck there.
  const chains = (ROUTES[id]?.accessRoads ?? []).map((c) => {
    const geometry = [];
    let span = null;
    for (const wayId of c.ways) {
      const way = ways.find((w) => w.id === wayId);
      if (!way) throw new Error(`${id}: access road way ${wayId} is not in the cache`);
      let g = way.geometry;
      const gap = (a) => Math.hypot(a.lat - geometry.at(-1).lat, a.lon - geometry.at(-1).lon);
      if (geometry.length && gap(g.at(-1)) < gap(g[0])) g = g.slice().reverse();
      if (way.tags?.bridge && way.tags.bridge !== 'no') span = [g[0], g.at(-1)].flatMap((p) => { const q = toXZ(p); return [Math.round(q.x * 10) / 10, Math.round(q.z * 10) / 10]; });
      geometry.push(...(geometry.length ? g.slice(1) : g));
    }
    return { id: c.ways[0], chain: true, span, tags: { highway: 'unclassified', surface: 'asphalt', width: String(c.width) }, geometry };
  });
  for (const w of [...ways, ...chains]) {
    const tags = w.tags ?? {};
    const cls = CLASSES[tags.highway];
    if (!cls || !(picked || MAIN.has(tags.highway) || w.chain)) continue;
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
      if (len > SHORT_BRIDGE && !named.has(w.id)) continue;
    } else if (Number(tags.layer ?? 0) !== 0) continue;
    if (tags.highway === 'service' && /^(parking_aisle|drive-through|emergency_access)$/.test(tags.service ?? '')) continue;
    if (tags.access === 'private' && tags.highway === 'service') continue;
    const paved = PAVED.test(surfaceOf(tags));
    // One way: 1 along the way's points, -1 against them (a slip road off the ridden one has no give-way line).
    const oneway = /^(yes|1|true)$/.test(tags.oneway ?? '') ? 1 : tags.oneway === '-1' ? -1 : 0;
    // An unpaved service or track is a field way; draw it as gravel only close to the road.
    const [fallback, classReach] = cls;
    // A picked street is drawn as far as it is in view.
    const reach = picked ? Math.max(classReach, 300) : classReach;
    const width = picked?.width?.[w.id] ?? (paved ? widthOf(tags, fallback) : Math.min(4, widthOf(tags, fallback)));
    const half = width / 2;
    // Off the ridden road's asphalt and its verge: the side road's own edge stays 0.6 m clear.
    const clear = ROAD_HALF + half + 0.6;
    const line = resample((w.geometry ?? []).map((p) => { const q = toXZ({ lat: p.lat, lon: p.lon }); return [q.x, q.z]; }), 2);
    if (line.length < 2) continue;
    const d = line.map(([x, z]) => dist(x, z, Math.min(reach + 50, 450)));
    const rg = line.map(([x, z]) => inRing(x, z));
    // Beside the ridden road and along it (the other carriageway of a dual carriageway, a slip
    // lane): not drawn. The ridden road stands for the whole road, two lanes.
    const beside = line.map(([x, z], k) => {
      if (d[k] < clear || d[k] > ROAD_HALF + half + BESIDE_GAP) return false;
      const a = line[Math.max(0, k - 2)];
      const b = line[Math.min(line.length - 1, k + 2)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const n = dist.near(x, z, 40);
      return Math.abs(((b[0] - a[0]) * n.tx + (b[1] - a[1]) * n.tz) / l) > BESIDE_COS;
    });
    // Runs of points kept: past the ridden road's edge and within reach.
    let run = [];
    let startBeside = false;
    const flush = (endJoin, endBeside = false) => {
      if (run.length >= 2 && lengthOf(run) >= 12) roads.push({ w: width, s: paved ? 0 : 1, keep: named.has(w.id) || !!w.chain, chain: !!w.chain, span: w.span, j: endJoin, o: oneway, cls: tags.highway, pts: run, beside: [startBeside, endBeside] });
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
        if (rg[j] >= 0) {
          if (!picked || j === from) return null;
          pts.push(ringEdge(line[j], line[j - dir], rg[j]));
          pts.ring = true;
          return pts;
        }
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
      if (inReach && clearOf && rg[k] < 0 && !beside[k]) {
        if (!run.length) {
          // Coming off the ridden road: the way's own path from its edge (the junction).
          startJoin = 0;
          startBeside = k > 0 && beside[k - 1];
          if (k > 0 && rg[k - 1] >= 0) {
            // Out of a roundabout: from its ring's edge.
            run.push(ringEdge(line[k - 1], line[k], rg[k - 1]));
            startJoin = 4;
          } else if (k > 0 && d[k - 1] < clear) {
            const back = approach(k - 1, -1);
            if (back) {
              run.push(...back.reverse());
              startJoin = back.ring ? 4 : 1;
            }
          }
        }
        run.push(line[k]);
      } else {
        if (run.length && beside[k]) {
          flush(startJoin, true);
        } else if (run.length && rg[k] >= 0) {
          // Into a roundabout: to its ring's edge.
          run.push(ringEdge(line[k], line[k - 1], rg[k]));
          flush(startJoin | 8);
        } else if (run.length && d[k] < clear) {
          const on = approach(k, 1);
          if (on) {
            run.push(...on);
            flush(startJoin | (on.ring ? 8 : 2));
          } else flush(startJoin);
        } else flush(startJoin);
      }
    }
    flush(startJoin);
  }
  const ground = terrainOf(file);
  const kept = tidy(roads, rings, dist, ground, id, !!picked);
  // `o`: one way (1 in the order of `p`, -1 against it).
  // `j`: bit 1 the first point is a junction with the ridden road, bit 2 the last one; bit 4 the
  // first point is at a roundabout's edge, bit 8 the last one.
  // A road with no length left (a small closed loop simplifies to one point) is not written.
  const outRoads = kept
    .map((r) => ({ w: r.w, s: r.s, j: r.j, ...(r.o ? { o: r.o } : {}), ...(r.keep ? { keep: 1 } : {}), ...(r.span ? { bridge: r.span } : {}), pts: simplify(r.pts, 0.35) }))
    .filter((r) => lengthOf(r.pts) >= 1)
    .map(({ pts, ...r }) => ({ ...r, p: pts.flatMap(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]) }));
  const keptLen = kept.reduce((a, r) => a + lengthOf(r.pts), 0);
  const out = { source: '© OpenStreetMap contributors (ODbL)', fetched: JSON.parse(fs.readFileSync(cache, 'utf8')).fetched, roads: outRoads, rings };
  fs.mkdirSync(path.join(ROOT, 'src/routes/real/sideroads'), { recursive: true });
  const outFile = path.join(ROOT, `src/routes/real/sideroads/${id}.json`);
  fs.writeFileSync(outFile, JSON.stringify(out));
  console.log(`${id}: ${outRoads.length} side roads, ${rings.length} roundabouts, ${(keptLen / 1000).toFixed(1)} km drawn (of ${(total / 1000).toFixed(1)} km of ways fetched), ${(fs.statSync(outFile).size / 1024).toFixed(0)} KB`);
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
for (const id of ids.length ? ids : [...all, ...Object.keys(PICKED)]) await build(id, fetchNew);
