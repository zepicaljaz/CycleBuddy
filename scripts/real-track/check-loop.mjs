// Checks a built real loop or real route against its OpenStreetMap line, turn by turn.
//   node scripts/real-track/check-loop.mjs sella-ronda
// Reads src/routes/real/routes/<id>.json (or loops/<id>.json), the router's answer in
// data/osm/loop-<id>.json, the works file and the terrain grid. Prints:
//   - how far the built line strays from the mapped road (corner rounding only, a few metres);
//   - every turn sharper than 60° within 40 m (junction turns and hairpins), with lat/lon,
//     the road it turns from and onto, so each can be checked on a map;
//   - places where the line passes close to itself (hairpins, or a mistake);
//   - the road above or below the terrain grid by more than 4 m (outside bridges and tunnels);
//   - the steepest 20 m, up and down.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projection } from './geo.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const id = process.argv[2];
const file = ['routes', 'loops'].map((d) => path.join(ROOT, `src/routes/real/${d}/${id}.json`)).find((f) => fs.existsSync(f));
if (!file) throw new Error(`no built loop or route "${id}"`);
const L = JSON.parse(fs.readFileSync(file, 'utf8'));
const t = L.track;
const { toXZ, toLL } = projection(t.origin.lat, t.origin.lon);
const n = t.x.length;
const along = [0];
for (let i = 1; i < n; i++) along.push(along[i - 1] + Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]));
const total = along.at(-1) + Math.hypot(t.x[0] - t.x[n - 1], t.z[0] - t.z[n - 1]);
const km = (m) => (m / 1000).toFixed(2);
const ll = (i) => { const p = toLL(t.x[i], t.z[i]); return `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`; };

// The router's line with the way tags of each stretch.
const geo = JSON.parse(fs.readFileSync(path.join(ROOT, `data/osm/loop-${id}.json`), 'utf8')).features[0];
const raw = geo.geometry.coordinates.map(([lon, lat]) => toXZ({ lon, lat }));
const msgs = geo.properties.messages, head = msgs[0];
const rows = msgs.slice(1).map((r) => ({ p: toXZ({ lon: +r[head.indexOf('Longitude')] / 1e6, lat: +r[head.indexOf('Latitude')] / 1e6 }), tags: r[head.indexOf('WayTags')] }));
const H = 50, grid = new Map();
raw.forEach((p, k) => { if (k === 0) return; const a = raw[k - 1]; const steps = Math.ceil(Math.hypot(p.x - a.x, p.z - a.z) / H) + 1; for (let s = 0; s <= steps; s++) { const key = `${Math.floor((a.x + ((p.x - a.x) * s) / steps) / H)},${Math.floor((a.z + ((p.z - a.z) * s) / steps) / H)}`; if (!grid.has(key)) grid.set(key, new Set()); grid.get(key).add(k); } });
function offRaw(x, z) {
  let best = Infinity;
  const cx = Math.floor(x / H), cz = Math.floor(z / H);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const k of grid.get(`${cx + a},${cz + b}`) ?? []) {
    const p = raw[k - 1], q = raw[k], dx = q.x - p.x, dz = q.z - p.z, l2 = dx * dx + dz * dz || 1;
    const u = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / l2));
    best = Math.min(best, Math.hypot(p.x + dx * u - x, p.z + dz * u - z));
  }
  return best;
}
const name = (tags) => (tags.match(/(?:^| )(?:name|ref)=([^ ]+)/)?.[1] ?? tags.match(/highway=([^ ]+)/)?.[1] ?? '?');
function tagsNear(x, z) { let best = null, bd = Infinity; for (const r of rows) { const d = (r.p.x - x) ** 2 + (r.p.z - z) ** 2; if (d < bd) { bd = d; best = r; } } return best?.tags ?? ''; }

console.log(`${id}: ${km(total)} km, ${n} points`);

// 1. Off the mapped road.
let worst = 0, worstAt = 0, over3 = 0;
for (let i = 0; i < n; i++) { const d = offRaw(t.x[i], t.z[i]); if (d > worst) { worst = d; worstAt = i; } if (d > 3) over3++; }
console.log(`off the mapped road: worst ${worst.toFixed(1)} m at km ${km(along[worstAt])} (${ll(worstAt)}); ${over3} of ${n} points over 3 m`);

// 2. Sharp turns: heading change over 40 m.
const heading = (i, j) => Math.atan2(t.z[j] - t.z[i], t.x[j] - t.x[i]);
const idxAt = (m) => { let lo = 0, hi = n - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (along[mid] < m) lo = mid + 1; else hi = mid; } return lo; };
const turns = [];
for (let m = 20; m < along.at(-1) - 20; m += 5) {
  const a = idxAt(m - 20), b = idxAt(m), c = idxAt(m + 20);
  let d = heading(b, c) - heading(a, b);
  while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  const deg = Math.abs(d) * 180 / Math.PI;
  if (deg < 60) continue;
  const last = turns.at(-1);
  if (last && m - last.m < 40) { if (deg > last.deg) Object.assign(last, { m, deg, i: b, left: d < 0 }); continue; }
  turns.push({ m, deg, i: b, left: d < 0 });
}
console.log(`turns over 60° within 40 m: ${turns.length}`);
for (const u of turns) {
  const from = name(tagsNear(t.x[idxAt(u.m - 60)], t.z[idxAt(u.m - 60)])), to = name(tagsNear(t.x[idxAt(u.m + 60)], t.z[idxAt(u.m + 60)]));
  console.log(`  km ${km(u.m)} ${u.left ? 'left ' : 'right'} ${Math.round(u.deg)}° at ${ll(u.i)} ${from === to ? from : `${from} → ${to}`}`);
}

// 3. Close passes (line within 25 m of itself, more than 150 m apart along it).
const close = [];
for (let i = 0; i < n; i += 2) for (let j = i + 2; j < n; j += 2) {
  const gap = Math.min(along[j] - along[i], total - (along[j] - along[i]));
  if (gap < 150) continue;
  const d = Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j]);
  if (d < 25 && !close.some((c) => Math.abs(c.a - along[i]) < 300)) close.push({ a: along[i], b: along[j], d, i, dy: Math.abs(t.y[i] - t.y[j]) });
}
console.log(`close passes: ${close.length}`);
for (const c of close) console.log(`  km ${km(c.a)} and km ${km(c.b)}: ${c.d.toFixed(0)} m apart, ${c.dy.toFixed(0)} m higher/lower (${ll(c.i)})`);

// 4. Road against the ground grid (fine grid, bilinear), outside works.
const bin = fs.readFileSync(path.join(ROOT, `src/assets/terrain/${t.terrain.file}`));
const g = t.terrain.grids[0];
const hgt = new Uint16Array(bin.buffer, bin.byteOffset, g.w * g.h);
const ground = (x, z) => { const fx = (x - g.x0) / g.cell, fz = (z - g.z0) / g.cell, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j; const h = (a, b) => hgt[Math.min(g.h - 1, Math.max(0, b)) * g.w + Math.min(g.w - 1, Math.max(0, a))] / 10; return h(i, j) * (1 - u) * (1 - v) + h(i + 1, j) * u * (1 - v) + h(i, j + 1) * (1 - u) * v + h(i + 1, j + 1) * u * v; };
const worksFile = path.join(ROOT, `src/routes/real/works/${id}.json`);
const works = fs.existsSync(worksFile) ? JSON.parse(fs.readFileSync(worksFile, 'utf8')).works : [];
const inWork = (m) => works.some((w) => w.kind !== 'toll' && m >= w.from - 30 && m <= w.to + 30);
let gaps = [];
for (let i = 0; i < n; i++) {
  if (inWork(along[i])) continue;
  const d = t.y[i] - ground(t.x[i], t.z[i]);
  if (Math.abs(d) > 4) { const last = gaps.at(-1); if (last && along[i] - last.to < 30) { last.to = along[i]; if (Math.abs(d) > Math.abs(last.d)) last.d = d; } else gaps.push({ from: along[i], to: along[i], d, i }); }
}
console.log(`road over 4 m off the ground grid (outside works): ${gaps.length}`);
for (const g2 of gaps) console.log(`  km ${km(g2.from)}–${km(g2.to)}: road ${g2.d > 0 ? 'above' : 'below'} the ground by up to ${Math.abs(g2.d).toFixed(1)} m (${ll(g2.i)})`);

// 5. Steepest.
let up = 0, down = 0, upAt = 0, downAt = 0;
for (let i = 0; i < n; i++) { const j = idxAt(along[i] + 20); if (j <= i) continue; const gr = (t.y[j] - t.y[i]) / (along[j] - along[i]); if (gr > up) { up = gr; upAt = i; } if (-gr > down) { down = -gr; downAt = i; } }
console.log(`steepest 20 m: up ${(up * 100).toFixed(1)} % at km ${km(along[upAt])}, down ${(down * 100).toFixed(1)} % at km ${km(along[downAt])}`);
