// Share of each candidate's road that lies within ~50 m of a road already in the game (loops, routes, climbs).
import fs from 'node:fs';
const R = '../../../src/routes/real/';
const cell = 0.0005, grid = new Map();
const key = (lon, lat) => `${Math.floor(lon / cell)},${Math.floor(lat / cell)}`;
for (const dir of ['loops', 'routes', 'tracks']) for (const f of fs.readdirSync(R + dir)) {
  const j = JSON.parse(fs.readFileSync(R + dir + '/' + f, 'utf8')), t = j.track || j, o = t.origin;
  if (!o || !t.x) continue;
  const kx = 111320 * Math.cos((o.lat * Math.PI) / 180), ky = 110540;
  for (let i = 0; i < t.x.length; i += 2) {
    const k = key(o.lon + t.x[i] / kx, o.lat - t.z[i] / ky);
    (grid.get(k) ?? grid.set(k, new Set()).get(k)).add(dir + '/' + f.replace('.json', ''));
  }
}
console.error("grid cells", grid.size);
const m = JSON.parse(fs.readFileSync('measured.json', 'utf8'));
for (const id of process.argv.slice(2)) {
  const hits = new Map();
  for (const [lon, lat] of m[id].path) {
    const cx = Math.floor(lon / cell), cy = Math.floor(lat / cell), seen = new Set();
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const n of grid.get(`${cx + a},${cy + b}`) ?? []) seen.add(n);
    for (const n of seen) hits.set(n, (hits.get(n) ?? 0) + 1);
  }
  const out = [...hits].map(([n, c]) => `${n} ${Math.round((100 * c) / m[id].path.length)}%`).filter((s) => parseInt(s.split(' ').pop()) >= 2);
  console.log(id.padEnd(18), out.length ? out.join(', ') : 'no overlap');
}
