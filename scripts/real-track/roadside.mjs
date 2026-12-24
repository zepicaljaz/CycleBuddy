// Mapped buildings outside the towns, and a road's one-off monuments, from OpenStreetMap outlines.
//   node scripts/real-track/roadside.mjs
// In:  data/osm/grappa-roadside.json (outlines and tags), src/routes/real/tracks/<id>.json (the frame).
// Out: src/routes/real/grappa.json: each building as a box (centre, long and short side, long-axis
//      angle) and each memorial wall as a line, in the road's local metres. world/grappa.ts draws them.
// Re-run after the track is rebuilt: the frame comes from its `origin`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projection } from './geo.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const { origin } = read('src/routes/real/tracks/monte-grappa-semonzo.json');
const { toXZ } = projection(origin.lat, origin.lon);
const r1 = (v) => Math.round(v * 10) / 10;

/** What a way is drawn as, where its tags do not say it. */
const KIND = {
  59385039: 'barracks', 59385018: 'barracks', 59385049: 'refuge', 59385000: 'refuge', 59385005: 'portal', 59385084: 'sacello',
  149752304: 'tower', 149751141: 'inn', 218169107: 'inn', 218168913: 'inn', 212704530: 'chapel', 226035093: 'ramp',
};
/** The 14 stones along the Via Eroica: narrow outlines, 5 x 1 m. */
const isStele = (b) => b.w < 2 && b.l > 4 && b.l < 6.5;

/** Smallest rectangle round an outline, long side first. */
function rect(pts) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const ang = Math.atan2(b.z - a.z, b.x - a.x), c = Math.cos(ang), s = Math.sin(ang);
    const u = pts.map((p) => p.x * c + p.z * s), v = pts.map((p) => -p.x * s + p.z * c);
    const [u0, u1, v0, v1] = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)];
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, l: u1 - u0, w: v1 - v0, a: ang, um: (u0 + u1) / 2, vm: (v0 + v1) / 2, c, s };
  }
  const x = best.um * best.c - best.vm * best.s, z = best.um * best.s + best.vm * best.c;
  const turn = best.w > best.l;
  const a = best.a + (turn ? Math.PI / 2 : 0);
  return { x: r1(x), z: r1(z), l: r1(turn ? best.w : best.l), w: r1(turn ? best.l : best.w), a: Math.round(a * 1000) / 1000 };
}

const buildings = [], walls = [];
for (const e of read('data/osm/grappa-roadside.json').elements) {
  const g = e.geometry.map(toXZ);
  if (/wall/.test(e.tags.barrier ?? '')) {
    walls.push({ osm: e.id, ...(e.tags.barrier === 'retaining_wall' ? { retaining: true } : {}), x: g.map((p) => r1(p.x)), z: g.map((p) => r1(p.z)) });
    continue;
  }
  const b = rect(g.slice(0, -1));
  const kind = KIND[e.id] ?? (e.tags.building === 'church' ? 'church' : isStele(b) ? 'stele' : e.tags.building === 'hut' || b.l * b.w < 40 ? 'hut' : 'house');
  buildings.push({ osm: e.id, kind, ...(e.tags.name ? { name: e.tags.name } : {}), ...b });
}
fs.writeFileSync(path.join(ROOT, 'src/routes/real/grappa.json'), JSON.stringify({ source: 'Outlines © OpenStreetMap contributors (ODbL); built by scripts/real-track/roadside.mjs.', buildings, walls }) + '\n');
const count = {};
for (const b of buildings) count[b.kind] = (count[b.kind] ?? 0) + 1;
console.log(count, `${walls.length} walls`);
