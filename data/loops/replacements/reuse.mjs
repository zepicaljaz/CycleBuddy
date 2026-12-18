// Where a measured loop rides the same road twice and where it crosses itself, from its road line (`path`, lon/lat).
// node reuse.mjs key [key ...]   needle = out and back to a tip; stem = the same road ridden twice far apart (e.g. start and end).
import fs from 'node:fs';
const M = JSON.parse(fs.readFileSync(new URL(process.env.MEASURED || 'measured.json', import.meta.url), 'utf8'));
export function reuse(key, tol = 25) {
  const r = M[key], L = r.path, n = L.length;
  const kx = 111320 * Math.cos((L[0][1] * Math.PI) / 180), ky = 110540;
  const P = L.map(([lo, la]) => [lo * kx, la * ky]);
  const cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const total = cum[n - 1] + Math.hypot(P[0][0] - P[n - 1][0], P[0][1] - P[n - 1][1]);
  const along = (i, j) => { const d = Math.abs(cum[i] - cum[j]); return Math.min(d, total - d); };
  const cell = 60, grid = new Map(), key2 = (x, y) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
  P.forEach((p, i) => { const k = key2(p[0], p[1]); (grid.get(k) ?? grid.set(k, []).get(k)).push(i); });
  // densify so a sparse line does not miss a parallel stretch
  const partner = new Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    const gx = Math.floor(P[i][0] / cell), gy = Math.floor(P[i][1] / cell);
    let best = -1, bd = tol;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const m of grid.get(`${gx + a},${gy + b}`) ?? []) {
      if (along(i, m) < 400) continue;
      const d = Math.hypot(P[i][0] - P[m][0], P[i][1] - P[m][1]);
      if (d < bd) { bd = d; best = m; }
    }
    partner[i] = best;
  }
  const runs = [];
  for (let i = 0; i < n; i++) if (partner[i] >= 0) { const q = runs.at(-1); if (q && i - q.to <= 4) q.to = i; else runs.push({ from: i, to: i }); }
  const out = runs.map((q) => ({ ...q, m: cum[q.to] - cum[q.from], km0: cum[q.from] / 1000, km1: cum[q.to] / 1000, other: [Math.min(...Array.from({ length: q.to - q.from + 1 }, (_, k) => partner[q.from + k]).filter((v) => v >= 0)), Math.max(...Array.from({ length: q.to - q.from + 1 }, (_, k) => partner[q.from + k]))] }))
    .filter((q) => q.m > 150);
  // genuine crossings: two segments intersect, neither end inside a reused run
  const inRun = new Array(n).fill(false);
  for (const q of runs) for (let i = q.from - 2; i <= q.to + 2; i++) if (i >= 0 && i < n) inRun[i] = true;
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const crossings = [];
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    const i2 = (i + 1) % n, j2 = (j + 1) % n;
    if (i2 === j || j2 === i || along(i, j) < 150) continue;
    if (inRun[i] || inRun[j] || inRun[i2] || inRun[j2]) continue;
    const a = P[i], b = P[i2], c = P[j], e = P[j2];
    if (cr(a, b, c) * cr(a, b, e) < 0 && cr(c, e, a) * cr(c, e, b) < 0) crossings.push({ i, j, km0: cum[i] / 1000, km1: cum[j] / 1000, at: L[i] });
  }
  return { runs: out, crossings, total, L, cum };
}
if ((process.argv[1] || '').endsWith('reuse.mjs')) {
  for (const k of process.argv.slice(2)) {
    const { runs, crossings, total, L, cum } = reuse(k);
    console.log(`\n${k} ${(total / 1000).toFixed(1)} km`);
    for (const q of runs) {
      const gap = Math.min(...[q.other[0], q.other[1]].map((o) => Math.min(Math.abs(cum[o] - cum[q.to]), Math.abs(cum[o] - cum[q.from]))));
      const kind = gap < 3000 ? 'needle' : 'stem';
      console.log(`  ${kind.padEnd(6)} km ${q.km0.toFixed(1)}-${q.km1.toFixed(1)} (${Math.round(q.m)} m) with km ${(cum[q.other[0]] / 1000).toFixed(1)}-${(cum[q.other[1]] / 1000).toFixed(1)}  at ${L[q.from][0].toFixed(4)},${L[q.from][1].toFixed(4)}`);
    }
    for (const c of crossings) console.log(`  crossing km ${c.km0.toFixed(1)} and ${c.km1.toFixed(1)} at ${c.at[0].toFixed(4)},${c.at[1].toFixed(4)}`);
  }
}
