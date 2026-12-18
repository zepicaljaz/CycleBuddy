// Finds needles in built loops: two parts of the road that run side by side, within 16 m of each other, level (under 4 m apart in
// height) for 60 m or more: a dead-end finger the router rode out and back (Dolomite Crown km 5.9: 7 m apart, the road drawn twice).
// A real hairpin is not one (its legs are at different heights and part quickly). Prints them and writes the cuts to spurs.json
// ({ id: [[lonA, latA, lonB, latB]] }: the line goes from A straight to B, `spurs` in the loop's config, scripts/real-track/build-loop.mjs).
// node findneedles.mjs [id ...]   (default: the 13 replacement loops)   RULE: the same test is in src/routes/real/loops.test.ts
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NEW } from './newloops.mjs';
import { projection } from '../../../scripts/real-track/geo.mjs';
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const R = 16, GAP = 100, LEVEL = 4, RUN = 60;
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.values(NEW).map((n) => n.id).filter((id) => fs.existsSync(`${ROOT}src/routes/real/loops/${id}.json`));
const out = {};
for (const id of ids) {
  const t = JSON.parse(fs.readFileSync(`${ROOT}src/routes/real/loops/${id}.json`, 'utf8')).track;
  const org = t.origin, { toLL } = projection(org.lat, org.lon);
  const cum = [0];
  for (let i = 1; i < t.x.length; i++) cum.push(cum[i - 1] + Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]));
  const L = cum.at(-1), P = [];
  let j = 0;
  for (let d = 0; d < L; d += 10) { while (cum[j + 1] < d) j++; const u = (d - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]); P.push([t.x[j] + u * (t.x[j + 1] - t.x[j]), t.z[j] + u * (t.z[j + 1] - t.z[j]), t.y[j] + u * (t.y[j + 1] - t.y[j])]); }
  const n = P.length, grid = new Map();
  P.forEach((p, i) => { const k = `${Math.floor(p[0] / R)},${Math.floor(p[1] / R)}`; (grid.get(k) ?? grid.set(k, []).get(k)).push(i); });
  const hit = new Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    const gx = Math.floor(P[i][0] / R), gz = Math.floor(P[i][1] / R);
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const q of grid.get(`${gx + a},${gz + c}`) ?? []) {
      if (Math.min(Math.abs(q - i), n - Math.abs(q - i)) * 10 < GAP) continue;
      if (Math.hypot(P[q][0] - P[i][0], P[q][1] - P[i][1]) < R && Math.abs(P[q][2] - P[i][2]) < LEVEL) hit[i] = q;
    }
  }
  // Runs of hits along one leg; a needle is a run of RUN m or more (both legs make one, in two runs or one joined).
  const runs = [];
  for (let i = 0; i < n; i++) {
    if (hit[i] < 0) continue;
    let k = i;
    while (k + 1 < n && hit[k + 1] >= 0 && (k + 1 - i) * 10 < 2000) k++;
    runs.push([i, k]);
    i = k;
  }
  const needles = runs.filter(([a, b]) => (b - a) * 10 >= RUN);
  // Join the two legs of one finger: a run whose partners lie in another run.
  const spans = [];
  for (const [a, b] of needles) {
    const lo = Math.min(...hit.slice(a, b + 1).filter((v) => v >= 0)), hi = Math.max(...hit.slice(a, b + 1).filter((v) => v >= 0));
    const s = Math.min(a, lo), e = Math.max(b, hi);
    const last = spans.at(-1);
    if (last && s <= last[1] + 3) last[1] = Math.max(last[1], e); else spans.push([s, e]);
  }
  const cuts = spans.map(([s, e]) => {
    // The two ends of the finger are two junction nodes on the main road: the cut goes where they are closest.
    let A = P[Math.max(0, s)], B = P[Math.min(n - 1, e)], best = Infinity;
    for (let u = Math.max(0, s - 4); u <= s + 4; u++) for (let v = Math.max(u + 1, e - 4); v <= Math.min(n - 1, e + 4); v++) {
      const d = Math.hypot(P[u][0] - P[v][0], P[u][1] - P[v][1]);
      if (d < best) { best = d; A = P[u]; B = P[v]; }
    }
    const ll = (p) => { const q = toLL(p[0], p[1]); return [+q.lon.toFixed(7), +q.lat.toFixed(7)]; };
    return { km: [+(s / 100).toFixed(2), +(e / 100).toFixed(2)], gap: +Math.hypot(A[0] - B[0], A[1] - B[1]).toFixed(1), cut: [...ll(A), ...ll(B)] };
  });
  console.log(id.padEnd(20), cuts.length ? cuts.map((c) => `km ${c.km[0]}-${c.km[1]} (A to B ${c.gap} m)`).join(' | ') : 'ok');
  if (cuts.length) out[id] = cuts.map((c) => c.cut);
}
if (!process.argv.slice(2).length) fs.writeFileSync(new URL('spurs.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
