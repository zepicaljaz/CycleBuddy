// Copy of ../measure.mjs for docs/FREE_RIDE_REPLACEMENTS.md: an entry may be [[lon,lat],...] or { via, profile }; results go to measured.json here.
// Measures loops: node data/loops/measure.mjs data/loops/candidates.json [id ...]
// WHERE=1 also prints how far the clean loop passes from each waypoint. Writes results.json next to this file.
// candidates.json: { id: [[lon,lat], ...] } ; the loop is closed back to the first point.
import fs from 'node:fs';

const file = process.argv[2];
const only = process.argv.slice(3);
const all = JSON.parse(fs.readFileSync(file, 'utf8'));
const outFile = new URL('./measured.json', import.meta.url);
const results = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;

for (const [id, entry] of Object.entries(all)) {
  if (only.length && !only.includes(id)) continue;
  const pts = Array.isArray(entry) ? entry : entry.via;
  const profile = (!Array.isArray(entry) && entry.profile) || 'fastbike';
  const loop = [...pts, pts[0]];
  const url = `https://brouter.de/brouter?lonlats=${loop.map((p) => p.join(',')).join('%7C')}&profile=${profile}&alternativeidx=0&format=geojson`;
  const res = await fetch(url, { headers: { 'User-Agent': 'route-research/1.0' } });
  const text = await res.text();
  let j;
  try { j = JSON.parse(text); } catch { console.log(id, 'ERROR', text.slice(0, 200)); await sleep(1500); continue; }
  const prop = j.features[0].properties;
  const raw = j.features[0].geometry.coordinates;
  const near = (a, b) => Math.hypot((a[0] - b[0]) * 111320 * Math.cos(rad(a[1])), (a[1] - b[1]) * 111320) < 4;
  let c = [];
  for (const p of raw) {
    if (c.length && near(p, c.at(-1))) continue;
    if (c.length > 1 && near(p, c.at(-2))) { c.pop(); continue; }
    c.push(p);
  }
  while (c.length > 4 && near(c[1], c.at(-2))) c = c.slice(1, -1);
  // Surface and road class from the router's way tags.
  const msg = prop.messages, di = msg[0].indexOf('Distance'), wi = msg[0].indexOf('WayTags');
  let unpaved = 0, major = 0, path = 0, all_ = 0;
  for (const row of msg.slice(1)) {
    const m = +row[di], t = row[wi]; all_ += m;
    if (/surface=(unpaved|gravel|compacted|fine_gravel|ground|dirt|earth|sand|grass)/.test(t) || (/highway=track/.test(t) && !/surface=(asphalt|paved|concrete)/.test(t))) unpaved += m;
    if (/highway=(primary|trunk)/.test(t)) major += m;
    if (/highway=(cycleway|path|footway|track)/.test(t)) path += m;
  }
  const lat0 = rad(c[0][1]);
  const x = c.map((p) => rad(p[0] - c[0][0]) * R * Math.cos(lat0));
  const y = c.map((p) => rad(p[1] - c[0][1]) * R);
  const d = [0];
  for (let i = 1; i < c.length; i++) d.push(d[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]));
  const total = d.at(-1);

  // Elevation and position every 20 m.
  const STEP = 20;
  const n = Math.floor(total / STEP);
  const X = [], Y = [], H = [];
  let k = 1;
  for (let i = 0; i < n; i++) {
    const s = i * STEP;
    while (d[k] < s) k++;
    const t = (s - d[k - 1]) / Math.max(1e-6, d[k] - d[k - 1]);
    X.push(x[k - 1] + t * (x[k] - x[k - 1]));
    Y.push(y[k - 1] + t * (y[k] - y[k - 1]));
    H.push((c[k - 1][2] ?? 0) + t * ((c[k][2] ?? 0) - (c[k - 1][2] ?? 0)));
  }
  const W = 7; // +-140 m
  const S = H.map((_, i) => {
    let a = 0;
    for (let o = -W; o <= W; o++) a += H[(i + o + n) % n];
    return a / (2 * W + 1);
  });
  // Climbs: rotate to the lowest point, then split where the road drops 25 m below its high.
  let lo = 0;
  for (let i = 1; i < n; i++) if (S[i] < S[lo]) lo = i;
  const at = (i) => S[(lo + i) % n];
  const climbs = [];
  let base = 0, top = 0;
  const push = () => {
    // trim flat lead-in and tail
    let a = base, b = top;
    const L = 25; // 500 m
    while (a + L < b && at(a + L) - at(a) < 7.5) a += 5;
    while (b - L > a && at(b) - at(b - L) < 7.5) b -= 5;
    const gain = at(b) - at(a), len = (b - a) * STEP;
    if (gain >= 50 && gain / len >= 0.025) {
      let max = 0;
      for (let q = a; q + 25 <= b; q++) max = Math.max(max, (at(q + 25) - at(q)) / 500);
      climbs.push({ startKm: +((((lo + a) % n) * STEP) / 1000).toFixed(1), km: +(len / 1000).toFixed(1), gain: Math.round(gain), avg: +((gain / len) * 100).toFixed(1), max500: +(max * 100).toFixed(1), top: Math.round(at(b)) });
    }
  };
  for (let i = 1; i <= n; i++) {
    const h = at(i % n);
    if (h > at(top)) top = i;
    if (h < at(base) && top === base) { base = i; top = i; }
    if (at(top) - h > 25) { push(); base = i; top = i; }
    else if (h < at(base)) { base = i; top = i; }
  }
  push();

  // Road used twice (within 20 m, more than 400 m of riding apart).
  const cell = 40, grid = new Map();
  for (let i = 0; i < n; i++) {
    const key = `${Math.floor(X[i] / cell)},${Math.floor(Y[i] / cell)}`;
    (grid.get(key) ?? grid.set(key, []).get(key)).push(i);
  }
  let twice = 0;
  const dup = new Array(n).fill(false);
  for (let i = 0; i < n; i++) {
    const gx = Math.floor(X[i] / cell), gy = Math.floor(Y[i] / cell);
    let hit = false;
    for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++)
      for (const m of grid.get(`${gx + a},${gy + b}`) ?? []) {
        const gap = Math.min(Math.abs(m - i), n - Math.abs(m - i)) * STEP;
        if (gap > 400 && Math.hypot(X[m] - X[i], Y[m] - Y[i]) < 14 && Math.abs(S[m] - S[i]) < 8) { hit = true; break; }
      }
    if (hit) { twice++; dup[i] = true; }
  }
  const r = {
    km: +(total / 1000).toFixed(1),
    ascent: (() => { let up = 0, ref = S[lo]; for (let i = 1; i <= n; i++) { const h = S[(lo + i) % n]; if (h > ref + 3) { up += h - ref; ref = h; } else if (h < ref - 3) ref = h; } return Math.round(up); })(),
    routerKm: +(prop['track-length'] / 1000).toFixed(1),
    routerAscent: +prop['filtered ascend'],
    unpavedPct: Math.round((unpaved / all_) * 100), majorPct: Math.round((major / all_) * 100), pathPct: Math.round((path / all_) * 100),
    min: Math.round(Math.min(...S)), max: Math.round(Math.max(...S)),
    twicePct: Math.round((twice / n) * 100),
    climbs,
    shape: X.filter((_, i) => i % 4 === 0).map((v, i) => [Math.round(v), Math.round(Y[i * 4])]),
    profile: S.filter((_, i) => i % 5 === 0).map((v) => Math.round(v)),
    lonlats: pts,
    path: c.filter((_, i) => i % 3 === 0).map((p) => [+p[0].toFixed(5), +p[1].toFixed(5)]),
    startIndexM: lo * STEP,
  };
  results[id] = r;
  fs.writeFileSync(outFile, JSON.stringify(results));
  console.log(`${id}: ${r.km} km, +${r.ascent} m (router ${r.routerKm} km +${r.routerAscent}), ${r.min}-${r.max} m, twice ${r.twicePct}%, unpaved ${r.unpavedPct}% path ${r.pathPct}% main ${r.majorPct}%`);
  for (const q of climbs) console.log(`    at km ${q.startKm}: ${q.km} km +${q.gain} m ${q.avg}% (500 m max ${q.max500}%) top ${q.top}`);
  if (process.env.WHERE) {
    const lo0 = Math.cos(lat0);
    const marks = pts.map((p) => {
      const px = rad(p[0] - c[0][0]) * R * lo0, py = rad(p[1] - c[0][1]) * R;
      let best = 0, bd = 1e12;
      for (let i = 0; i < n; i++) { const dd = Math.hypot(X[i] - px, Y[i] - py); if (dd < bd) { bd = dd; best = i; } }
      return `km ${(best * STEP / 1000).toFixed(1)} (${Math.round(bd)} m off)`;
    });
    console.log('    waypoints:', marks.join(' | '));
    const runs = [];
    for (let i = 0; i < n; i++) if (dup[i]) { const last = runs.at(-1); if (last && i - last[1] < 15) last[1] = i; else runs.push([i, i]); }
    console.log('    reused:', runs.filter((q) => q[1] - q[0] > 10).map((q) => `${(q[0] * STEP / 1000).toFixed(1)}-${(q[1] * STEP / 1000).toFixed(1)}`).join(', '));
  }
  await sleep(1500);
}
