// Real rivers, streams and reservoirs beside a built route, from OpenStreetMap, written into its file
// without routing it again: `track.places.rivers` (rivers.mjs) and, with `reservoirs`, the mapped still
// water as lakes at the level the height grid has inside their outline.
//   node scripts/real-track/water.mjs <route id> ...
// In: routes.mjs `waterways` (name: width in metres; only those are drawn) and data/osm/water-<id>.json.
// Not for a route whose water build-loop.mjs writes (`water`: Aspin).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projection } from './geo.mjs';
import { buildRivers } from './rivers.mjs';
import { ROUTES } from './routes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
/** How far from the road a reservoir is still drawn, and the smallest one, m and m². */
const FAR = 260, SMALLEST = 500;

for (const id of process.argv.slice(2)) {
  const cfg = ROUTES[id];
  const file = path.join(ROOT, 'src/routes/real/routes', `${id}.json`);
  const loop = JSON.parse(fs.readFileSync(file, 'utf8'));
  const t = loop.track;
  const { toXZ } = projection(t.origin.lat, t.origin.lon);
  const raw = fs.readFileSync(path.join(ROOT, 'src/assets/terrain', t.terrain.file));
  const u16 = new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
  let off = 0;
  const grids = t.terrain.grids.map((g) => {
    const data = Float32Array.from(u16.subarray(off, off + g.w * g.h), (v) => v / 10);
    off += g.w * g.h;
    return { ...g, data };
  }).sort((a, b) => a.cell - b.cell);
  /** The height at (x, z) on the finest grid that has the point. */
  const height = (x, z) => {
    for (const { x0, z0, cell, w, h, data } of grids) {
      const fx = (x - x0) / cell, fz = (z - z0) / cell;
      if (fx < 0 || fz < 0 || fx >= w - 1 || fz >= h - 1) continue;
      const i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j;
      const q = (di, dj) => data[(j + dj) * w + i + di];
      return (q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b;
    }
    return -100;
  };
  const road = t.x.map((x, i) => ({ x, z: t.z[i], y: t.y[i] })).filter((_, i) => i % 2 === 0);
  const roadOff = (x, z) => road.reduce((m, r) => Math.min(m, Math.hypot(r.x - x, r.z - z)), Infinity);
  const ways = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/osm', `water-${id}.json`), 'utf8')).elements;

  const places = (t.places ??= { lakes: [], lots: [] });
  const lakes = places.lakes.filter((l) => !l.osm);
  if (cfg.reservoirs) {
    for (const w of ways) {
      if (w.tags.natural !== 'water' || /river|stream|canal|wastewater|ditch/.test(w.tags.water ?? '')) continue;
      const p = w.geometry.map(toXZ);
      if (Math.hypot(p[0].x - p.at(-1).x, p[0].z - p.at(-1).z) < 0.5) p.pop();
      let area = 0;
      for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; area += (p[i].x * q.z - q.x * p[i].z) / 2; }
      const near = Math.min(...p.map((q) => roadOff(q.x, q.z)));
      if (Math.abs(area) < SMALLEST || near > FAR || near < 9) continue;
      const inside = (x, z) => p.reduce((c, a, i) => { const b = p[(i + p.length - 1) % p.length]; return a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x ? !c : c; }, false);
      const h = [];
      const xs = p.map((q) => q.x), zs = p.map((q) => q.z);
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += 5) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 5) if (inside(x, z)) { const y = height(x, z); if (y > -50) h.push(y); }
      if (h.length < 6) continue;
      h.sort((a, b) => a - b);
      const [low, mid, high] = [0.1, 0.4, 0.9].map((f) => h[Math.floor(f * h.length)]);
      // On a slope the grid does not know the pond: water there would stand out of the ground.
      if (high - low > 3.5) { console.log(`${id}: way ${w.id} left out, ${(high - low).toFixed(1)} m of fall inside it`); continue; }
      // A basin on a bank above the road is not seen from it, and its water would stand over the asphalt.
      const beside = Math.min(...road.filter((r) => p.some((q) => Math.hypot(r.x - q.x, r.z - q.z) < near + 60)).map((r) => r.y));
      if (mid - 0.1 > beside - 0.5) { console.log(`${id}: way ${w.id} left out, its water stands ${(mid - beside).toFixed(1)} m above the road`); continue; }
      lakes.push({ name: w.tags.name ?? 'Reservoir', osm: w.id, level: +(mid - 0.1).toFixed(1), x: p.map((q) => +q.x.toFixed(1)), z: p.map((q) => +q.z.toFixed(1)) });
      console.log(`${id}: ${w.tags.name ?? 'still water'} (way ${w.id}), ${Math.round(Math.abs(area) / 100) / 100} ha, ${Math.round(near)} m from the road, ${(mid - 0.1).toFixed(1)} m`);
    }
  }
  places.lakes = lakes;
  // Only the stretch by the road: a river mapped from its source starts where the height grid has nothing.
  const box = road.reduce((b, r) => { const k = `${Math.round(r.x / 200)},${Math.round(r.z / 200)}`; (b[k] ??= []).push(r); return b; }, {});
  const close = (p) => {
    const i = Math.round(p.x / 200), j = Math.round(p.z / 200);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (box[`${i + a},${j + b}`]) return true;
    return false;
  };
  const named = [];
  for (const w of ways) {
    const width = cfg.waterways?.[w.tags.name];
    if (!w.tags.waterway || !width || w.tags.tunnel) continue;
    let run = [];
    const flush = () => { if (run.length > 1) named.push({ ...w, tags: { ...w.tags, width: String(width) }, geometry: run }); run = []; };
    for (const g of w.geometry) if (close(toXZ(g))) run.push(g); else flush();
    flush();
  }
  const rivers = named.length ? buildRivers(named, { toXZ, grid: { at: height }, road, reach: 220, lakes, steepest: 0.12, beside: 34 }) : [];
  if (rivers.length) places.rivers = rivers; else delete places.rivers;
  fs.writeFileSync(file, JSON.stringify(loop));
  console.log(`${id}: ${rivers.length} pieces of river (${named.length} ways), ${(rivers.reduce((a, r) => a + r.x.length, 0) / 100).toFixed(1)} km; grids ${grids.map((g) => g.cell).join(', ')} m`);
}
