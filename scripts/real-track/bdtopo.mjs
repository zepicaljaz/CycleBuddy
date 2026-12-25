// Building outlines and heights along a French road from IGN's BD TOPO (WFS, Licence Ouverte 2.0).
//   node scripts/real-track/bdtopo.mjs <id> <fromM> <toM> [reach]   (metres along the way up)
// In:  src/routes/real/tracks/<id>.json (the road's line and origin).
// Out: data/ign/<id>-buildings.json: every building within `reach` of that stretch, with its height
//      to the eaves (m), floors, use, `light` (sheds) and outline [lat, lon]. build.mjs (`chalets`)
//      reads it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projection } from './geo.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [id, from, to, reach = 260] = process.argv.slice(2).map((a, i) => (i ? Number(a) : a));
if (!id || !(to > from)) throw new Error('usage: bdtopo.mjs <road id> <fromM> <toM> [reach]');
const t = JSON.parse(fs.readFileSync(path.join(ROOT, `src/routes/real/tracks/${id}.json`), 'utf8'));
const { toXZ, toLL } = projection(t.origin.lat, t.origin.lon);
const road = [];
let s = 0;
for (let i = 0; i < t.x.length && t.sec[i] < 2; i++) {
  if (i) s += Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]);
  if (s >= from && s <= to) road.push({ x: t.x[i], z: t.z[i] });
}
const xs = road.map((p) => p.x), zs = road.map((p) => p.z);
const a = toLL(Math.min(...xs) - reach, Math.max(...zs) + reach), b = toLL(Math.max(...xs) + reach, Math.min(...zs) - reach);
const found = [];
for (let start = 0; ; start += 5000) {
  const q = new URLSearchParams({ SERVICE: 'WFS', VERSION: '2.0.0', REQUEST: 'GetFeature', TYPENAMES: 'BDTOPO_V3:batiment', OUTPUTFORMAT: 'application/json', SRSNAME: 'EPSG:4326', BBOX: `${a.lat},${a.lon},${b.lat},${b.lon},urn:ogc:def:crs:EPSG::4326`, COUNT: 5000, STARTINDEX: start });
  const res = await fetch(`https://data.geopf.fr/wfs/ows?${q}`, { headers: { 'User-Agent': 'route-research/1.0' }, signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`IGN answered ${res.status}`);
  const { features } = await res.json();
  found.push(...features);
  if (features.length < 5000) break;
}
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const buildings = [];
for (const f of found) {
  const ring = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates[0][0] : f.geometry.coordinates[0];
  const p = ring.map(([lon, lat]) => toXZ({ lat, lon }));
  if (!road.some((r) => p.some((q) => Math.hypot(q.x - r.x, q.z - r.z) < reach))) continue;
  const o = f.properties;
  buildings.push({ id: o.cleabs, h: o.hauteur, floors: o.nombre_d_etages, use: o.usage_1, ...(o.construction_legere ? { light: true } : {}), outline: ring.map(([lon, lat]) => [r6(lat), r6(lon)]) });
}
buildings.sort((p, q) => (p.id < q.id ? -1 : 1));
fs.mkdirSync(path.join(ROOT, 'data/ign'), { recursive: true });
fs.writeFileSync(path.join(ROOT, `data/ign/${id}-buildings.json`), `{"source":"IGN BD TOPO, Licence Ouverte 2.0","buildings":[\n${buildings.map((q) => JSON.stringify(q)).join(',\n')}\n]}\n`);
console.log(`${id}: ${buildings.length} buildings within ${reach} m of ${from}-${to} m`);
