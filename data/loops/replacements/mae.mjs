// Mean height gap between the old (planned) profile and the real ground under a candidate loop, after the best vertical offset,
// over every start (100 m steps) and both directions. node mae.mjs [oldId ...]
import fs from 'node:fs';
import { ground } from './fit.mjs';
const before = JSON.parse(fs.readFileSync(new URL('before.json', import.meta.url), 'utf8'));
const measured = JSON.parse(fs.readFileSync(new URL('measured.json', import.meta.url), 'utf8'));
export function gap(oldId, key, step = 5) {
  const eo = before[oldId].elev, n = eo.length;
  let best = null;
  for (const dir of [1, -1]) for (let s = 0; s < n; s += step) {
    const g = ground(key, dir, s, n);
    const d = eo.map((v, i) => v - g[i]).sort((a, b) => a - b);
    const med = d[n >> 1];
    let sum = 0, mx = 0;
    for (const x of d) { const e = Math.abs(x - med); sum += e; if (e > mx) mx = e; }
    const mae = sum / n;
    if (!best || mae < best.mae) best = { mae, max: mx, dir, s };
  }
  return best;
}
if ((process.argv[1] || '').endsWith('mae.mjs')) {
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(before);
  for (const id of ids) {
    const o = before[id];
    const rows = Object.keys(measured).filter((k) => Math.abs(measured[k].km / o.km - 1) < 0.08).map((k) => ({ k, ...gap(id, k) })).sort((a, b) => a.mae - b.mae);
    console.log(`\n${id} (${o.km.toFixed(1)} km, planned ${Math.round(Math.min(...o.elev))}-${Math.round(Math.max(...o.elev))} m)`);
    for (const x of rows.slice(0, 5)) console.log(`  ${x.k.padEnd(16)} ${measured[x.k].km.toFixed(1).padStart(5)} km  mean gap ${x.mae.toFixed(0).padStart(4)} m  max gap ${x.max.toFixed(0).padStart(4)} m  main ${measured[x.k].majorPct}% twice ${measured[x.k].twicePct}%`);
  }
}
