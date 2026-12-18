// Research helper: a lap of a lake. node ring.mjs "<name>" <id> [offset m] [profile]
// Gets the lake outline from Nominatim, puts via points just outside it, routes them (measure.mjs), reports how much of the road is beside the water.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const [name, id, off = '110', profile = 'fastbike'] = process.argv.slice(2);
const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&polygon_geojson=1&polygon_threshold=0.0003&q=${encodeURIComponent(name)}`, { headers: { 'User-Agent': 'route-research/1.0' } });
const j = await r.json();
const poly = j.find((e) => e.geojson && /Polygon/.test(e.geojson.type));
if (!poly) { console.log('no polygon', j.map((e) => e.type)); process.exit(1); }
const g = poly.geojson;
const rings = g.type === 'Polygon' ? [g.coordinates[0]] : g.coordinates.map((p) => p[0]);
const pts = rings.sort((a, b) => b.length - a.length)[0];
const lat0 = pts[0][1], kx = 111320 * Math.cos((lat0 * Math.PI) / 180), ky = 110540;
const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
const L = [0];
for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot((pts[i][0] - pts[i - 1][0]) * kx, (pts[i][1] - pts[i - 1][1]) * ky));
const N = Math.max(6, Math.min(12, Math.round(L.at(-1) / 2500)));
const via = [];
for (let k = 0; k < N; k++) {
  const t = (L.at(-1) * k) / N, i = Math.max(0, L.findIndex((v) => v >= t)), p = pts[i];
  const dx = (p[0] - cx) * kx, dy = (p[1] - cy) * ky, d = Math.hypot(dx, dy);
  via.push([+(p[0] + ((dx / d) * +off) / kx).toFixed(5), +(p[1] + ((dy / d) * +off) / ky).toFixed(5)]);
}
console.log(name, 'perimeter', Math.round(L.at(-1)), 'm,', N, 'via points', poly.display_name.slice(0, 60));
const file = new URL(`ring-${id}.json`, import.meta.url);
fs.writeFileSync(file, JSON.stringify({ [id]: { profile, via } }));
console.log(execFileSync('node', ['measure.mjs', `ring-${id}.json`], { cwd: fileURLToPath(new URL('.', import.meta.url)), encoding: 'utf8' }).split('\n').filter((l) => !l.startsWith('    at km')).join('\n'));
const m = JSON.parse(fs.readFileSync(new URL('measured.json', import.meta.url), 'utf8'))[id];
if (m) {
  let near = 0;
  for (const [lo, la] of m.path) { let d = 1e9; for (const [x, y] of pts) d = Math.min(d, Math.hypot((lo - x) * kx, (la - y) * ky)); if (d < 80) near++; }
  console.log(`${id}: ${Math.round((100 * near) / m.path.length)} % of the road within 80 m of the water`);
}
fs.unlinkSync(file);
