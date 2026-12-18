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
  // Clean the ring the way the loop builder does and a little more: a dead end ridden out and back, a stem at the start
  // (the router leaves the first waypoint along a side road and returns by it), a small circle that passes the same point
  // twice, or a lobe that crosses itself, each up to CAP metres, is cut. What is cut is reported as `cutM`.
  let cutM = 0;
  {
    const CAP = +(process.env.CAP || 4000), TOL = +(process.env.TOL || 25);
    const lat = rad(c[0][1]), kx = 111320 * Math.cos(lat), ky = 110540;
    let ring = c.slice();
    if (near(ring[0], ring.at(-1))) ring.pop();
    const cr = (a, b, q) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
    for (let guard = 0; guard < 200; guard++) {
      const m = ring.length, Q = ring.map((p) => [p[0] * kx, p[1] * ky]);
      const cum = [0];
      for (let i = 1; i < m; i++) cum.push(cum[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]));
      const tot = cum[m - 1] + Math.hypot(Q[0][0] - Q[m - 1][0], Q[0][1] - Q[m - 1][1]);
      const arc = (i, j) => { const d = cum[j] - cum[i]; return Math.min(d, tot - d); };
      const cell = 25, g = new Map();
      Q.forEach((q, i) => { const k = `${Math.floor(q[0] / cell)},${Math.floor(q[1] / cell)}`; (g.get(k) ?? g.set(k, []).get(k)).push(i); });
      let best = null;
      for (let i = 0; i < m; i++) {
        const gx = Math.floor(Q[i][0] / cell), gy = Math.floor(Q[i][1] / cell);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of g.get(`${gx + a},${gy + b}`) ?? []) {
          if (j <= i) continue;
          const ar = arc(i, j);
          if (ar < 60 || ar > CAP) continue;
          if (Math.hypot(Q[i][0] - Q[j][0], Q[i][1] - Q[j][1]) > TOL) continue;
          if (!best || ar > best.ar) best = { i, j, ar, x: null };
        }
      }
      if (!best) {
        // a lobe that crosses itself with no vertex near another: cut at the crossing
        for (let i = 0; i < m && !best; i++) for (let j = i + 2; j < m; j++) {
          const i2 = (i + 1) % m, j2 = (j + 1) % m;
          if (i2 === j || j2 === i) continue;
          const ar = arc(i, j);
          if (ar < 60 || ar > CAP) continue;
          const A = Q[i], B = Q[i2], C = Q[j], E = Q[j2];
          if (cr(A, B, C) * cr(A, B, E) < 0 && cr(C, E, A) * cr(C, E, B) < 0) {
            const t = cr(C, E, A) / (cr(C, E, A) - cr(C, E, B));
            best = { i, j, ar, x: [ring[i][0] + t * (ring[i2][0] - ring[i][0]), ring[i][1] + t * (ring[i2][1] - ring[i][1]), ring[i][2] + t * (ring[i2][2] - ring[i][2])] };
            break;
          }
        }
      }
      if (!best) break;
      // remove the shorter way round between i and j (which may run across the start of the list)
      const { i, j } = best;
      const inner = cum[j] - cum[i] <= tot - (cum[j] - cum[i]);
      let keep;
      if (inner) keep = [...ring.slice(0, i + 1), ...(best.x ? [best.x] : []), ...ring.slice(j + (best.x ? 1 : 0))];
      else keep = [...(best.x ? [best.x] : []), ...ring.slice(i + (best.x ? 1 : 0), j + 1)];
      cutM += best.ar;
      ring = keep;
    }
    if (cutM > 0) { c = [...ring, ring[0]]; }
  }
  // Surface and road class from the router's way tags.
  const msg = prop.messages, di = msg[0].indexOf('Distance'), wi = msg[0].indexOf('WayTags');
  let unpaved = 0, major = 0, path = 0, all_ = 0, motorway = 0;
  for (const row of msg.slice(1)) {
    const m = +row[di], t = row[wi]; all_ += m;
    if (/surface=(unpaved|gravel|compacted|fine_gravel|ground|dirt|earth|sand|grass)/.test(t) || (/highway=track/.test(t) && !/surface=(asphalt|paved|concrete)/.test(t))) unpaved += m;
    if (/highway=(primary|trunk)/.test(t)) major += m;
    if (/highway=(motorway|motorway_link)/.test(t)) motorway += m;
    if (/highway=(cycleway|path|footway|track)/.test(t)) path += m;
  }
  // Crossings left in the cleaned line (two parts of it intersect) and what the map says about the roads there:
  // a bridge or tunnel (or a layer) means one road passes over the other; otherwise they meet at a junction.
  const crossings = [];
  {
    const kx = 111320 * Math.cos(rad(c[0][1])), ky = 110540;
    const Q = c.map((p) => [p[0] * kx, p[1] * ky]), m = Q.length - 1;
    const cum = [0];
    for (let i = 1; i <= m; i++) cum.push(cum[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]));
    const cr = (a, b, q) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
    const segs = [];
    let prevP = null;
    for (const row of msg.slice(1)) {
      const e = [row[msg[0].indexOf('Longitude')] / 1e6 * kx, row[msg[0].indexOf('Latitude')] / 1e6 * ky];
      if (prevP) segs.push({ a: prevP, b: e, tags: row[wi] });
      prevP = e;
    }
    const dseg = (p, a, b) => { const vx = b[0] - a[0], vy = b[1] - a[1], L2 = vx * vx + vy * vy || 1; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / L2)); return Math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy); };
    for (let i = 0; i < m; i++) for (let j = i + 2; j < m; j++) {
      if (i === 0 && j === m - 1) continue;
      if (cum[j] - cum[i] < 150 || cum[m] - (cum[j] - cum[i]) < 150) continue;
      const A = Q[i], B = Q[i + 1], C = Q[j], E = Q[j + 1];
      if (cr(A, B, C) * cr(A, B, E) < 0 && cr(C, E, A) * cr(C, E, B) < 0) {
        const t = cr(C, E, A) / (cr(C, E, A) - cr(C, E, B)), X = [A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])];
        const here = segs.filter((q) => dseg(X, q.a, q.b) < 25).map((q) => q.tags);
        const over = here.some((t2) => /bridge=|tunnel=|layer=[1-9-]/.test(t2));
        crossings.push({ km: +(cum[i] / 1000).toFixed(1), km2: +(cum[j] / 1000).toFixed(1), at: [+(c[i][0]).toFixed(4), +(c[i][1]).toFixed(4)], over, tags: [...new Set(here.map((t2) => (t2.match(/highway=\w+/) || [''])[0] + (/bridge=/.test(t2) ? ' bridge' : '') + (/tunnel=/.test(t2) ? ' tunnel' : '') + (t2.match(/layer=-?\d/) || [''])[0]))] });
      }
    }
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
    unpavedPct: Math.round((unpaved / all_) * 100), majorPct: Math.round((major / all_) * 100), motorwayKm: +(motorway / 1000).toFixed(1), pathPct: Math.round((path / all_) * 100),
    min: Math.round(Math.min(...S)), max: Math.round(Math.max(...S)),
    twicePct: Math.round((twice / n) * 100),
    climbs,
    shape: X.filter((_, i) => i % 4 === 0).map((v, i) => [Math.round(v), Math.round(Y[i * 4])]),
    profile: S.filter((_, i) => i % 5 === 0).map((v) => Math.round(v)),
    lonlats: pts,
    path: c.filter((_, i) => i % 3 === 0).map((p) => [+p[0].toFixed(5), +p[1].toFixed(5)]),
    startIndexM: lo * STEP,
    cutM: Math.round(cutM),
    crossings,
  };
  results[id] = r;
  fs.writeFileSync(outFile, JSON.stringify(results));
  console.log(`${id}: ${r.km} km${r.cutM ? ' (cut ' + r.cutM + ' m)' : ''}, +${r.ascent} m (router ${r.routerKm} km +${r.routerAscent}), ${r.min}-${r.max} m, twice ${r.twicePct}%, motorway ${r.motorwayKm} km, unpaved ${r.unpavedPct}% path ${r.pathPct}% main ${r.majorPct}%`);
  for (const q of crossings) console.log(`    CROSSING at km ${q.km} and ${q.km2} (${q.at}): ${q.over ? 'over or under a bridge or tunnel' : 'at grade'} ${q.tags.join(' | ')}`);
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
