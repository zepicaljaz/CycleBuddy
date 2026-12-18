// Turns a picked replacement (picks.mjs, measured.json, placements.json) into what build-loop.mjs needs:
//   1. routes the cleaned real line again with a waypoint every ~1.5 km (BRouter), from the pictured start and in the pictured
//      direction, and keeps the answer in data/osm/loop-<id>.json (the loop's cached line);
//   2. writes scripts/real-track/design/<id>.json: the OLD planned profile stretched to the routed length, laid at the real ground's level,
//      with each old climb's foot and top on the line;
//   3. prints the finished config for scripts/real-track/loops.mjs (with --config, writes data/loops/replacements/configs.mjs).
// node prep.mjs <oldId> [oldId ...]      (no ids: all 14)        ROUTE=0 reuses the cached line
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ground } from './fit.mjs';
import { NEW } from './newloops.mjs';

const here = (f) => new URL(f, import.meta.url);
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const BEFORE = JSON.parse(fs.readFileSync(here('before.json'), 'utf8'));
const MEAS = JSON.parse(fs.readFileSync(here('measured.json'), 'utf8'));
const PL = JSON.parse(fs.readFileSync(here('placements.json'), 'utf8'));
const CANDS = {};
for (const f of ['candidates.json', 'candidates-tuned.json', 'candidates-v3.json', 'candidates-ring.json']) Object.assign(CANDS, JSON.parse(fs.readFileSync(here(f), 'utf8')));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ids = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const todo = ids.length ? ids : Object.keys(NEW);
const medianOf = (a) => [...a].sort((u, v) => u - v)[a.length >> 1];

/** Metres between two lon/lat points. */
const mDist = (a, b) => Math.hypot((a[0] - b[0]) * 111320 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 111320);

/** Points along a closed ring of [lon, lat] at arc distances (m) from the ring's first point. */
function ringSampler(ring) {
  const cum = [0];
  for (let i = 1; i <= ring.length; i++) cum.push(cum[i - 1] + mDist(ring[i - 1], ring[i % ring.length]));
  const total = cum.at(-1);
  const at = (s) => {
    s = ((s % total) + total) % total;
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid; }
    const a = ring[lo], b = ring[(lo + 1) % ring.length], t = (s - cum[lo]) / Math.max(1e-9, cum[lo + 1] - cum[lo]);
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  };
  return { total, at, cum };
}

for (const old of todo) {
  const nw = NEW[old], pl = PL[old];
  if (!nw || !pl) { console.log('unknown', old); continue; }
  const id = nw.id, key = pl.key, r = MEAS[key], b = BEFORE[old];
  const profile = process.env.PROFILE || CANDS[key]?.profile || 'fastbike';
  console.log(`\n== ${old} -> ${id} (${key}, ${profile})`);

  // ---- 1. the line
  const cache = `${ROOT}data/osm/loop-${id}.json`;
  let ring = r.path.map(([lo, la]) => [lo, la]);
  if (mDist(ring[0], ring.at(-1)) < 5) ring.pop();
  if (pl.dir < 0) ring.reverse();
  const rs = ringSampler(ring);
  const K = Math.max(8, Math.round(rs.total / 1500));
  const s0 = (pl.shift / pl.n) * rs.total;
  let via = Array.from({ length: K }, (_, k) => rs.at(s0 + (k * rs.total) / K).map((v) => +v.toFixed(5)));
  const kx = 111320 * Math.cos((ring[0][1] * Math.PI) / 180), ky = 110540;
  const segDist = (q, A, B) => { const px = (q[0] - A[0]) * kx, py = (q[1] - A[1]) * ky, vx = (B[0] - A[0]) * kx, vy = (B[1] - A[1]) * ky, L2 = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, (px * vx + py * vy) / L2)); return Math.hypot(px - t * vx, py - t * vy); };
  const route = async () => {
    const pts = [...via, via[0]];
    const url = `https://brouter.de/brouter?lonlats=${pts.map((p) => p.join(',')).join('%7C')}&profile=${profile}&alternativeidx=0&format=geojson`;
    for (let tries = 0; tries < 8; tries++) {
      const text = await (await fetch(url, { headers: { 'User-Agent': 'route-research/1.0' } })).text();
      if (text.startsWith('{')) { fs.writeFileSync(cache, text); await sleep(1500); return; }
      console.log('BRouter:', text.slice(0, 100).trim()); await sleep(4000);
    }
    throw new Error('BRouter failed for ' + id);
  };
  /** The line as build-loop.mjs reads it (no repeated points, a dead end out and back cut) and where it strays more than 250 m from the measured line. */
  const read = () => {
    const geo = JSON.parse(fs.readFileSync(cache, 'utf8'));
    const ll = [];
    for (const p of geo.features[0].geometry.coordinates) {
      if (ll.length && mDist(p, ll.at(-1)) < 4) continue;
      if (ll.length > 1 && mDist(p, ll.at(-2)) < 4) { ll.pop(); continue; }
      ll.push([p[0], p[1]]);
    }
    if (mDist(ll[0], ll.at(-1)) < 4) ll.pop();
    const ls = ringSampler(ll), dev = [], runs = [];
    let run = null;
    for (let d = 0, i = 0; d < ls.total; d += 100, i++) {
      const q = ls.at(d); let m = 1e9;
      for (let p = 0; p < ring.length; p++) { const dd = segDist(q, ring[p], ring[(p + 1) % ring.length]); if (dd < m) m = dd; }
      dev.push(m);
      if (m > 250) { run ??= { from: i, worst: 0 }; run.to = i; if (m > run.worst) { run.worst = m; run.at = q; } } else if (run) { runs.push(run); run = null; }
    }
    if (run) runs.push(run);
    return { ll, ls, dev, runs };
  };
  if (process.env.ROUTE !== '0' || !fs.existsSync(cache)) await route();
  let { ll, ls, dev, runs } = read();
  // a waypoint that the router put on another road (a motorway beside the lane) makes a detour: drop the waypoints at its far point and route again
  for (let round = 0; round < 5 && runs.length && process.env.ROUTE !== '0'; round++) {
    const drop = new Set();
    for (const run of runs) {
      const near = via.map((v, i) => ({ i, d: mDist(v, run.at) })).sort((u, v) => u.d - v.d);
      for (const q of near.slice(0, 2)) if (q.d < 700) drop.add(q.i);
      if (!near.length || near[0].d >= 700) drop.add(near[0].i);
    }
    console.log(`round ${round + 1}: ${runs.length} detours (worst ${Math.max(...runs.map((r) => r.worst)).toFixed(0)} m, line ${(ls.total / 1000).toFixed(1)} km): dropping waypoints ${[...drop].join(', ')}`);
    via = via.filter((_, i) => !drop.has(i));
    await route();
    ({ ll, ls, dev, runs } = read());
  }
  for (const run of runs) console.log(`  still strays > 250 m: km ${(run.from / 10).toFixed(1)}-${(run.to / 10 + 0.1).toFixed(1)}, worst ${run.worst.toFixed(0)} m at ${run.at.map((v) => v.toFixed(4)).join(',')}`);
  dev.sort((u, v) => u - v);
  {
    const m = JSON.parse(fs.readFileSync(cache, 'utf8')).features[0].properties.messages, h = m[0], wi = h.indexOf('WayTags'), di = h.indexOf('Distance'), by = {};
    let tot = 0, bad = 0;
    for (const row of m.slice(1)) { const hw = (row[wi].match(/highway=(\w+)/) || [, '?'])[1]; by[hw] = (by[hw] || 0) + +row[di]; tot += +row[di]; if (/surface=(unpaved|gravel|compacted|fine_gravel|ground|dirt|earth|sand|grass)/.test(row[wi]) || (/highway=(track|path|cycleway|footway|bridleway|steps)/.test(row[wi]) && !/surface=(asphalt|paved|concrete)/.test(row[wi]))) bad += +row[di]; }
    console.log(`roads: ${Object.entries(by).sort((u, v) => v[1] - u[1]).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(', ')}; unpaved or path without a paved surface ${(bad / 1000).toFixed(1)} km`);
  }
  const lenM = ls.total, wasKm = r.km;
  console.log(`line: ${(lenM / 1000).toFixed(1)} km against ${wasKm} km measured; ${via.length} waypoints; strays from the measured line: median ${dev[dev.length >> 1].toFixed(0)} m, 95 % ${dev[Math.floor(dev.length * 0.95)].toFixed(0)} m, worst ${dev.at(-1).toFixed(0)} m`);

  // ---- 2. the planned profile on that line
  const n = b.elev.length;
  const drift = b.elev.at(-1) - b.elev[0];
  const eoc = b.elev.map((v, i) => v - (drift * i) / n);
  const g = ground(key, pl.dir, pl.shift, n);
  const med = medianOf(eoc.map((v, i) => v - g[i]));
  const base = Math.min(...eoc) - med;
  const lift = base < 3 ? 3 - base : 0;
  const plan0 = (u) => { const x = ((u % n) + n) % n, a = Math.floor(x), t = x - a; return eoc[a % n] * (1 - t) + eoc[(a + 1) % n] * t - med + lift; };
  // Short climbs lose some of their height in the builder (smoothing the 100 m plan before it lays the pitches): boost.json holds a factor per climb,
  // worked out from the built loop by gains.mjs --update; the extra height rises along the climb and is let go over the way to the next one (eased where a 100 m step would pass 14 %).
  const boost = fs.existsSync(here('boost.json')) ? (JSON.parse(fs.readFileSync(here('boost.json'), 'utf8'))[id] ?? []) : [];
  const ratio0 = ls.total / (b.km * 1000);
  const boosts = b.climbs.map((c, k) => {
    const d0 = c.start * ratio0, d1 = (c.start + c.length) * ratio0;
    const next = b.climbs[k + 1] ? b.climbs[k + 1].start * ratio0 : ls.total + 700;
    return { d0, d1, e: ((boost[k] ?? 1) - 1) * (plan0((d1 / ls.total) * n) - plan0((d0 / ls.total) * n)), decay: Math.max(150, Math.min(1500, (next - d1) * 0.7)) };
  });
  const lift2 = (d) => boosts.reduce((acc, q) => acc + (q.e === 0 ? 0 : d <= q.d0 ? 0 : d <= q.d1 ? (q.e * (d - q.d0)) / (q.d1 - q.d0) : d < q.d1 + q.decay ? q.e * (1 - (d - q.d1) / q.decay) : 0), 0);
  const plan = (u) => plan0(u) + lift2((((u % n) + n) % n) / n * ls.total);
  // The boost must not make the plan steeper than the trainer limit allows once the builder has laid it (it caps 20 m at 16 %): where a 100 m step passes 14 %, that climb's boost is eased.
  for (let round = 0; round < 14; round++) {
    let eased = 0;
    for (const q of boosts) {
      if (q.e === 0) continue;
      let worst = 0;
      for (let d = Math.max(0, q.d0 - 100); d < Math.min(ls.total - 100, q.d1 + q.decay + 100); d += 50) worst = Math.max(worst, Math.abs(plan(((d + 100) / ls.total) * n) - plan((d / ls.total) * n)));
      if (worst > 14) { q.e *= 0.9; eased++; }
    }
    if (!eased) break;
  }
  const points = [];
  for (let d = 0; d < lenM; d += 100) { const q = ls.at(d); points.push([+q[0].toFixed(6), +q[1].toFixed(6), +plan((d / lenM) * n).toFixed(1)]); }
  const ratio = lenM / (b.km * 1000);
  const climbs = b.climbs.map((c) => {
    const f = ls.at(c.start * ratio), t = ls.at((c.start + c.length) * ratio);
    return { foot: f.map((v) => +v.toFixed(6)), top: t.map((v) => +v.toFixed(6)) };
  });
  // steep ramps: the steepest 500 m of an old climb when it is well above the climb's own average
  const ramps = b.climbs.map((c) => {
    const i0 = Math.round(c.start / 100), len = Math.round(c.length / 100);
    if (len < 5) return [];
    const found = [];
    for (let a = 0; a + 5 <= len; a++) { const g5 = (eoc[(i0 + a + 5) % n] - eoc[(i0 + a) % n]) / 500; found.push({ a, g5 }); }
    const avg = c.avg;
    const res = [];
    const maxRamps = len > 80 ? 3 : len > 30 ? 2 : 1;
    const used = [];
    for (const f of found.sort((u, v) => v.g5 - u.g5)) {
      if (res.length >= maxRamps) break;
      if (f.g5 < Math.max(0.095, avg + 0.025)) break;
      if (used.some((u) => Math.abs(u - f.a) < 30)) continue;
      used.push(f.a);
      res.push([+((f.a * 100 * ratio) / 1000).toFixed(1), 500, Math.min(13, Math.round(f.g5 * 200) / 2 * 1)]);
    }
    return res.sort((u, v) => u[0] - v[0]);
  });
  const planned = { note: `Planned profile: the old generated loop '${old}' laid on its real road (data/loops/replacements/prep.mjs). [lon, lat, height m] every 100 m from the start; climbs as foot and top.`, climbs, points };
  fs.writeFileSync(`${ROOT}scripts/real-track/design/${id}.json`, JSON.stringify(planned) + '\n');
  const hs = points.map((p) => p[2]);
  console.log(`plan: ${points.length} points, ${Math.min(...hs).toFixed(0)}–${Math.max(...hs).toFixed(0)} m (old ${Math.min(...eoc).toFixed(0)}–${Math.max(...eoc).toFixed(0)}, shifted ${(-med + lift).toFixed(0)} m to sit on the real ground), real ground ${r.min}–${r.max} m, stretch ${(ratio * 100).toFixed(1)} %`);
  console.log(`climbs: ${climbs.length}; ramps ${JSON.stringify(ramps)}`);

  // ---- 3. village kilometres: flat spots, spread along the line, off the climbs
  const grade = (m) => Math.abs(plan(((m + 200) / lenM) * n) - plan(((m - 200) / lenM) * n)) / 400;
  const nv = Math.min(nw.villages.length, Math.max(3, Math.round(lenM / 9000)));
  const spots = [];
  for (let k = 0; k < nv; k++) {
    const nominal = ((k + 0.5) / nv) * lenM;
    let best = nominal, bc = 1e9;
    for (let m = Math.max(300, nominal - 2500); m <= Math.min(lenM - 300, nominal + 2500); m += 100) {
      const onClimb = b.climbs.some((c) => m > c.start * ratio - 100 && m < (c.start + c.length) * ratio + 100);
      const cost = grade(m) * 100 + (onClimb ? 8 : 0) + Math.abs(m - nominal) / 1500;
      if (cost < bc) { bc = cost; best = m; }
    }
    spots.push(+(best / 1000).toFixed(1));
  }
  if (process.env.ROUTE !== '0') fs.writeFileSync(here(`prep-${id}.json`), JSON.stringify({ old, id, key, profile, via, ramps, spots, km: +(lenM / 1000).toFixed(1) }, null, 1) + '\n');
}
