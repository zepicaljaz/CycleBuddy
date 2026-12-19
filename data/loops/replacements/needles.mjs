// Narrow needles: stretches where two far-apart parts of the line (more than GAP km apart along the road) run side by side
// within D metres for at least MIN km, so the top view shows a spike or a dead end. node needles.mjs key ... (D=150 GAP=3 MIN=1)
import fs from 'node:fs';
const D = +(process.env.D || 150), GAP = +(process.env.GAP || 3) * 1000, MIN = +(process.env.MIN || 1) * 1000;
const m = JSON.parse(fs.readFileSync(new URL('measured.json', import.meta.url), 'utf8'));
for (const id of process.argv.slice(2)) {
  const L = m[id].path, kx = 111320 * Math.cos((L[0][1] * Math.PI) / 180), ky = 110540;
  const P = L.map(([lo, la]) => [lo * kx, la * ky]), cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const total = cum.at(-1), cell = D, grid = new Map();
  P.forEach((p, i) => { const k = `${Math.floor(p[0] / cell)},${Math.floor(p[1] / cell)}`; (grid.get(k) ?? grid.set(k, []).get(k)).push(i); });
  const near = P.map((p, i) => {
    let best = -1;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of grid.get(`${Math.floor(p[0] / cell) + a},${Math.floor(p[1] / cell) + b}`) ?? []) {
      const dd = Math.abs(cum[j] - cum[i]), around = Math.min(dd, total - dd);
      if (around > GAP && Math.hypot(P[j][0] - p[0], P[j][1] - p[1]) <= D) best = j;
    }
    return best;
  });
  const runs = []; let s = -1;
  for (let i = 0; i <= P.length; i++) {
    if (i < P.length && near[i] >= 0) { if (s < 0) s = i; }
    else if (s >= 0) { const len = cum[i - 1] - cum[s]; if (len >= MIN) runs.push(`km ${(cum[s] / 1000).toFixed(1)}-${(cum[i - 1] / 1000).toFixed(1)} (${(len / 1000).toFixed(1)} km) beside km ${(cum[near[s]] / 1000).toFixed(1)}`); s = -1; }
  }
  console.log(id.padEnd(12), (total / 1000).toFixed(1) + ' km', runs.length ? '\n   ' + runs.join('\n   ') : 'no needle');
}
