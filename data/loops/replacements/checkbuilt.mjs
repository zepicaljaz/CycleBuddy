// Checks the built replacement loops (src/routes/real/loops/<id>.json) against the old generated loop they replace:
// length, climbing, how close the side view is to the old one, sharpest turn, crossings and road ridden twice.
// node checkbuilt.mjs [newId ...]
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NEW } from './newloops.mjs';
const here = (f) => new URL(f, import.meta.url);
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const BEFORE = JSON.parse(fs.readFileSync(here('before.json'), 'utf8'));
const want = process.argv.slice(2);
const rows = [];
for (const [old, nw] of Object.entries(NEW)) {
  if (want.length && !want.includes(nw.id)) continue;
  const f = `${ROOT}src/routes/real/loops/${nw.id}.json`;
  if (!fs.existsSync(f)) continue;
  const t = JSON.parse(fs.readFileSync(f, 'utf8')).track, b = BEFORE[old];
  const cum = [0];
  for (let i = 1; i < t.x.length; i++) cum.push(cum[i - 1] + Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]));
  const L = cum.at(-1);
  // every 20 m
  const P = [];
  let j = 0;
  for (let d = 0; d < L; d += 20) { while (cum[j + 1] < d) j++; const u = (d - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]); P.push([t.x[j] + u * (t.x[j + 1] - t.x[j]), t.z[j] + u * (t.z[j + 1] - t.z[j]), t.y[j] + u * (t.y[j + 1] - t.y[j])]); }
  const n = P.length;
  let up = 0;
  for (let i = 1; i < n; i++) up += Math.max(0, P[i][2] - P[i - 1][2]);
  let maxG = 0;
  for (let i = 0; i + 5 < n; i++) maxG = Math.max(maxG, Math.abs(P[i + 5][2] - P[i][2]) / 100);
  // side view vs the old one: 100 m samples, old stretched to this length
  const m = 200, mine = [], theirs = [];
  const drift = b.elev.at(-1) - b.elev[0];
  for (let k = 0; k < m; k++) {
    const a = (k / m) * (n - 1), lo = Math.floor(a), s = a - lo;
    mine.push(P[lo][2] * (1 - s) + P[Math.min(n - 1, lo + 1)][2] * s);
    const c = (k / m) * (b.elev.length - 1), l2 = Math.floor(c), s2 = c - l2;
    theirs.push((b.elev[l2] * (1 - s2) + b.elev[Math.min(b.elev.length - 1, l2 + 1)] * s2) - (drift * k) / m);
  }
  const mean = (a) => a.reduce((u, v) => u + v, 0) / a.length;
  const gm = mean(mine), go = mean(theirs);
  const mae = mean(mine.map((v, i) => Math.abs(v - gm - (theirs[i] - go))));
  // gradient agreement: share of the road whose 1 km grade class (up, flat, down) matches the old one
  const cls = (g) => (g > 0.02 ? 1 : g < -0.02 ? -1 : 0);
  let same = 0;
  for (let k = 0; k < m; k++) { const k2 = (k + 4) % m; same += cls((mine[k2] - mine[k]) / ((L / m) * 4)) === cls((theirs[k2] - theirs[k]) / ((b.km * 1000 / m) * 4)) ? 1 : 0; }
  // sharpest turn: heading change over 60 m
  let minR = 1e9;
  for (let i = 3; i < n - 3; i++) {
    const a = Math.atan2(P[i][1] - P[i - 3][1], P[i][0] - P[i - 3][0]), c = Math.atan2(P[i + 3][1] - P[i][1], P[i + 3][0] - P[i][0]);
    let d = Math.abs(c - a); if (d > Math.PI) d = 2 * Math.PI - d;
    if (d > 0.02) minR = Math.min(minR, 60 / d);
  }
  // crossings of two distant parts, and road ridden twice (within 14 m, over 400 m of riding apart, same height)
  const cr = (a, bb, q) => (bb[0] - a[0]) * (q[1] - a[1]) - (bb[1] - a[1]) * (q[0] - a[0]);
  const cross = [];
  for (let i = 0; i < n - 1; i++) for (let k = i + 30; k < n - 1; k++) {
    if (i === 0 && k >= n - 31) continue;
    const A = P[i], B = P[i + 1], C = P[k], E = P[k + 1];
    if (cr(A, B, C) * cr(A, B, E) < 0 && cr(C, E, A) * cr(C, E, B) < 0) cross.push({ km: +((i * 20) / 1000).toFixed(1), km2: +((k * 20) / 1000).toFixed(1), dy: +Math.abs(P[i][2] - P[k][2]).toFixed(1) });
  }
  const cell = 40, grid = new Map();
  P.forEach((p, i) => { const key = `${Math.floor(p[0] / cell)},${Math.floor(p[1] / cell)}`; (grid.get(key) ?? grid.set(key, []).get(key)).push(i); });
  let twice = 0;
  for (let i = 0; i < n; i++) {
    const gx = Math.floor(P[i][0] / cell), gy = Math.floor(P[i][1] / cell);
    let hit = false;
    for (let a = -1; a <= 1 && !hit; a++) for (let c = -1; c <= 1 && !hit; c++) for (const q of grid.get(`${gx + a},${gy + c}`) ?? []) {
      const gap = Math.min(Math.abs(q - i), n - Math.abs(q - i)) * 20;
      if (gap > 400 && Math.hypot(P[q][0] - P[i][0], P[q][1] - P[i][1]) < 14 && Math.abs(P[q][2] - P[i][2]) < 8) { hit = true; break; }
    }
    if (hit) twice++;
  }
  rows.push({ id: nw.id, km: L / 1000, oldKm: b.km, up, oldUp: b.ascentM, maxG: maxG * 100, mae, same: same / m, minR, cross, twice: (twice / n) * 100, min: Math.min(...P.map((p) => p[2])), max: Math.max(...P.map((p) => p[2])) });
}
for (const r of rows) console.log(`${r.id.padEnd(18)} ${r.km.toFixed(1).padStart(5)} km (old ${r.oldKm.toFixed(1)}, ${(((r.km / r.oldKm) - 1) * 100).toFixed(1)} %)  up ${Math.round(r.up)} m (old ${Math.round(r.oldUp)})  steepest 100 m ${r.maxG.toFixed(1)} %  side view gap ${r.mae.toFixed(0)} m, grade classes alike ${(r.same * 100).toFixed(0)} %  sharpest turn ${r.minR.toFixed(0)} m  crossings ${r.cross.length}${r.cross.length ? ' ' + JSON.stringify(r.cross.slice(0, 3)) : ''}  twice ${r.twice.toFixed(1)} %  height ${r.min.toFixed(0)}-${r.max.toFixed(0)} m`);
fs.writeFileSync(here('built.json'), JSON.stringify(rows.map((r) => ({ id: r.id, km: +r.km.toFixed(1), up: Math.round(r.up), maxG: +r.maxG.toFixed(1), gap: Math.round(r.mae), alike: Math.round(r.same * 100), minR: Math.round(r.minR), crossings: r.cross.length, twice: +r.twice.toFixed(1) })), null, 1) + '\n');
