// Writes a real route's labels, towns and set barrier runs (routes.mjs: country, region,
// towns, roadside, scenery) into its built file without routing it again. build-loop.mjs writes the same
// fields but the rock faces (`rocks`, `rockGates`): run this after it, and when only they changed.
//   node scripts/real-track/route-meta.mjs [id...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROUTES } from './routes.mjs';
import { projection } from './geo.mjs';
import { rockFaces } from './rockfaces.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dir = path.join(ROOT, 'src/routes/real/routes');
const only = process.argv.slice(2);

/** The same conversion as build-loop.mjs: km on the line, or a climb's whole section, to metres. */
export function roadsideRuns(cfg, climbs, secLen) {
  return cfg.roadside.map((r) => {
    let span = r.km?.map((k) => Math.round(k * 1000));
    if (r.climb) {
      const c = climbs.find((q) => q.name === r.climb);
      if (!c) throw new Error(`roadside: no climb "${r.climb}"`);
      const a = secLen.slice(0, c.fromSection).reduce((p, q) => p + q, 0);
      span = [a, a + secLen.slice(c.fromSection, c.toSection + 1).reduce((p, q) => p + q, 0)];
    }
    if (!span) throw new Error('roadside: give km or climb');
    return { from: span[0], to: span[1], kind: r.kind, side: r.side === 'left' ? -1 : r.side === 'right' ? 1 : 0, ...(r.valley ? { valley: true } : {}), note: r.note };
  });
}

for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const id = f.slice(0, -5);
  if (only.length && !only.includes(id)) continue;
  const cfg = ROUTES[id];
  if (!cfg) continue;
  const file = path.join(dir, f);
  const loop = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { flora, ...scenery } = cfg.scenery;
  // Towns as build-loop.mjs places them: the nearest point of the line, half the length each way.
  const t = loop.track;
  const { toXZ } = projection(t.origin.lat, t.origin.lon);
  const cum = [0];
  for (let i = 1; i < t.x.length; i++) cum.push(cum[i - 1] + Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]));
  const end = cum.at(-1);
  loop.towns = cfg.towns.flatMap((town) => {
    // Set metres instead of a centre: a second part of a town cut in two by the lap's start line.
    if (town.span) return [{ name: town.name, part: town.part, fromM: town.span[0], toM: town.span[1] }];
    const q = toXZ({ lat: town.at[1], lon: town.at[0] });
    let best = Infinity, at = 0;
    for (let i = 0; i < t.x.length; i++) {
      const d = Math.hypot(t.x[i] - q.x, t.z[i] - q.z);
      if (d < best) { best = d; at = cum[i]; }
    }
    if (best > 700) { console.log(`!! ${town.name} is ${Math.round(best)} m off the road: left out`); return []; }
    return [{ name: town.name, fromM: Math.max(0, Math.round(at - town.length / 2)), toM: Math.min(Math.round(end), Math.round(at + town.length / 2)) }];
  }).sort((a, b) => a.fromM - b.fromM);
  // Timed segments set by hand in metres of the lap: `segments` in place of the published climbs' own
  // (a climb in two parts, one before the first), `reverseSides` for riders going the other way.
  if (cfg.segments) {
    const ends = loop.track.sections.map((_, k, all) => all.slice(0, k + 1).reduce((p, q) => p + q, 0));
    loop.climbs = cfg.segments.map(({ id: key, name, inspiredBy, at }) => ({ id: key, name, inspiredBy, fromSection: ends.findIndex((e) => at[0] < e), toSection: ends.findIndex((e) => at[1] <= e + 5), at }));
  }
  if (cfg.reverseSides) loop.reverseSides = cfg.reverseSides;
  const out = {};
  for (const [k, v] of Object.entries(loop)) {
    if (k === 'country' || k === 'region' || k === 'roadside') continue;
    out[k] = v;
    if (k === 'difficulty') {
      out.country = cfg.country;
      out.region = cfg.region;
      if (cfg.roadside?.length) out.roadside = roadsideRuns(cfg, loop.climbs, loop.track.sections);
    }
  }
  if (!cfg.roadside?.length) delete out.roadside;
  // Hand-set stretches taken out of routes.mjs go from the built file too.
  const { surveyGround, noHomes, fixes, ...kept } = loop.scenery;
  out.scenery = { ...kept, ...scenery };
  if (cfg.rocks) out.scenery.crags = { open: true, tufts: 'green', step: 5, faces: rockFaces(loop.track, cfg.rocks, ROOT), gates: cfg.rockGates ?? [] };
  out.flora = flora;
  fs.writeFileSync(file, JSON.stringify(out));
  console.log(`${id}: ${cfg.region}, ${cfg.country}${out.roadside ? `, ${out.roadside.length} barrier run(s)` : ''}`);
}
