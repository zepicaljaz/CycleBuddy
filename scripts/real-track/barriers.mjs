// The garden walls, hedges and fences OpenStreetMap maps beside a built route, on their own lines, written
// into its file without routing it again: `track.places.barriers`, drawn by src/world/mappedHomes.ts.
//   node scripts/real-track/barriers.mjs <route id> ...
// In: data/osm/barriers-<id>.json (© OpenStreetMap contributors, ODbL). Out, one row a line:
//   { kind: 'hedge' | 'wall' | 'fence', from, to (metres of the lap it runs beside), side, x: [], z: [] }.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projection } from './geo.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
/** Only what the rider sees from the saddle, metres from the road's middle; and not what lies on the asphalt. */
const FAR = 32, NEAR = 2.6;
const KINDS = { hedge: 'hedge', wall: 'wall', retaining_wall: 'wall', fence: 'fence' };

for (const id of process.argv.slice(2)) {
  const file = path.join(ROOT, 'src/routes/real/routes', `${id}.json`);
  const loop = JSON.parse(fs.readFileSync(file, 'utf8'));
  const t = loop.track;
  const { toXZ } = projection(t.origin.lat, t.origin.lon);
  const d = [0];
  for (let i = 1; i < t.x.length; i++) d.push(d[i - 1] + Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]));
  /** Nearest point of the road's line: metre, distance and side. */
  const nearest = (x, z) => {
    let best = { d: Infinity, s: 0, side: 1 };
    for (let i = 1; i < t.x.length; i++) {
      const ax = t.x[i - 1], az = t.z[i - 1];
      if (Math.abs(ax - x) > 80 || Math.abs(az - z) > 80) continue;
      const dx = t.x[i] - ax, dz = t.z[i] - az, l = dx * dx + dz * dz || 1;
      const f = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l));
      const ex = x - ax - dx * f, ez = z - az - dz * f, m = Math.hypot(ex, ez);
      if (m < best.d) best = { d: m, s: d[i - 1] + (d[i] - d[i - 1]) * f, side: dx * ez - dz * ex > 0 ? 1 : -1 };
    }
    return best;
  };
  const out = [];
  let metres = 0;
  for (const w of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/osm', `barriers-${id}.json`), 'utf8')).elements) {
    const kind = KINDS[w.tags.barrier];
    if (!kind) continue;
    // Points at most 4 m apart, cut where the line leaves the strip beside the road.
    let run = [];
    const flush = () => {
      if (run.length > 1) {
        const s = run.map((q) => q.s);
        if (Math.max(...s) - Math.min(...s) < 600) {
          out.push({ kind, from: Math.round(Math.min(...s)), to: Math.round(Math.max(...s)), side: run[run.length >> 1].side, x: run.map((q) => +q.x.toFixed(1)), z: run.map((q) => +q.z.toFixed(1)) });
          for (let i = 1; i < run.length; i++) metres += Math.hypot(run[i].x - run[i - 1].x, run[i].z - run[i - 1].z);
        }
      }
      run = [];
    };
    const p = w.geometry.map(toXZ);
    for (let i = 1; i < p.length; i++) {
      const l = Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z), n = Math.max(1, Math.ceil(l / 4));
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const x = p[i - 1].x + ((p[i].x - p[i - 1].x) * k) / n, z = p[i - 1].z + ((p[i].z - p[i - 1].z) * k) / n;
        const near = nearest(x, z);
        if (near.d > FAR || near.d < NEAR) { flush(); continue; }
        if (run.length && run.at(-1).side !== near.side) flush();
        run.push({ x, z, s: near.s, side: near.side });
      }
    }
    flush();
  }
  t.places ??= { lakes: [], lots: [] };
  if (out.length) t.places.barriers = out; else delete t.places.barriers;
  fs.writeFileSync(file, JSON.stringify(loop));
  console.log(`${id}: ${out.length} walls, hedges and fences, ${Math.round(metres)} m`);
}
