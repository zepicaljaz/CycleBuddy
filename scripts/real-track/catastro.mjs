// Building outlines along a Spanish road from the land registry (Dirección General del Catastro,
// INSPIRE Buildings WFS), for villages OpenStreetMap has not mapped.
//   node scripts/real-track/catastro.mjs <id>          (uses the cached answer)
//   node scripts/real-track/catastro.mjs <id> --fetch  (asks the registry again)
// In:  src/routes/real/tracks/<id>.json (the road's line and origin).
// Out: data/catastro/<id>.json, every building within REACH of the road: registry reference,
//      condition, floors, year and outline [lat, lon]. buildings.mjs (villages) and build.mjs
//      (`huts`: every house and cabin at its outline) read it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projection } from './geo.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const REACH = 200;
/** The service answers small boxes only: this side, metres. */
const TILE = 500;
const URL_BASE = 'https://ovc.catastro.meh.es/INSPIRE/wfsBU.aspx?service=wfs&version=2&request=getfeature&typenames=BU.BUILDING&srsname=EPSG::4326&bbox=';

const id = process.argv[2];
if (!id) throw new Error('usage: catastro.mjs <road id> [--fetch]');
const out = path.join(ROOT, `data/catastro/${id}.json`);
if (fs.existsSync(out) && !process.argv.includes('--fetch')) {
  console.log(`${id}: ${JSON.parse(fs.readFileSync(out, 'utf8')).buildings.length} buildings (cached)`);
  process.exit(0);
}
const t = JSON.parse(fs.readFileSync(path.join(ROOT, `src/routes/real/tracks/${id}.json`), 'utf8'));
const { toXZ, toLL } = projection(t.origin.lat, t.origin.lon);
const road = t.x.map((x, i) => ({ x, z: t.z[i], s: t.sec[i] })).filter((p) => p.s < 2);
const cells = new Set();
for (const p of road) for (const a of [-REACH, REACH]) for (const b of [-REACH, REACH]) cells.add(`${Math.floor((p.x + a) / TILE)},${Math.floor((p.z + b) / TILE)}`);
const found = new Map();
const ask = async (cell) => {
  const [cx, cz] = cell.split(',').map(Number);
  const a = toLL(cx * TILE, (cz + 1) * TILE), b = toLL((cx + 1) * TILE, cz * TILE);
  let text = '';
  for (let k = 0; k < 4; k++) {
    try { text = await (await fetch(`${URL_BASE}${a.lat.toFixed(6)},${a.lon.toFixed(6)},${b.lat.toFixed(6)},${b.lon.toFixed(6)}`, { headers: { 'User-Agent': 'route-research/1.0' }, signal: AbortSignal.timeout(40000) })).text(); } catch { text = ''; }
    if (text.includes('FeatureCollection') || text.includes('No se han encontrado') || text.includes('NoApplicable')) break;
    await new Promise((r) => setTimeout(r, 1500 * (k + 1)));
  }
  if (!text) throw new Error(`the land registry did not answer for ${cell}`);
  for (const f of text.split('<gml:featureMember>').slice(1)) {
    const ref = f.match(/<bu-core2d:reference>([^<]+)/)?.[1];
    const ring = f.match(/<gml:posList[^>]*>([^<]+)/)?.[1].trim().split(/\s+/).map(Number);
    if (!ref || !ring) continue;
    const outline = [];
    for (let i = 0; i + 1 < ring.length; i += 2) outline.push([ring[i], ring[i + 1]]);
    found.set(ref + ring[0], {
      ref,
      condition: f.match(/<bu-core2d:conditionOfConstruction>([^<]+)/)?.[1] ?? null,
      floors: Number(f.match(/<bu-ext2d:numberOfFloorsAboveGround>(\d+)/)?.[1]) || null,
      use: f.match(/<bu-ext2d:currentUse>([^<]+)/)?.[1] ?? null,
      year: Number(f.match(/<bu-core2d:beginning>(\d{4})/)?.[1]) || null,
      outline,
    });
  }
};
const queue = [...cells];
await Promise.all([0, 1, 2, 3].map(async () => { while (queue.length) await ask(queue.shift()); }));
const buildings = [...found.values()].filter((b) => {
  const c = b.outline.map(([lat, lon]) => toXZ({ lat, lon }));
  return road.some((p) => c.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < REACH));
}).sort((a, b) => a.ref.localeCompare(b.ref));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ source: 'Buildings: © Dirección General del Catastro (Spain), INSPIRE Buildings.', buildings }, null, 1) + '\n');
console.log(`${id}: ${cells.size} boxes, ${buildings.length} buildings within ${REACH} m`);
