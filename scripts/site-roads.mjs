// Small outlines and profiles of the real climbs and real routes for the homepage.
//
//   node scripts/site-roads.mjs           write the file
//   node scripts/site-roads.mjs --check   exit 1 if the file is out of step (tests/site.test.js)
//
// Reads src/routes/real/climbs.json, tracks/<id>.json and routes/<id>.json, and writes
// src/site/siteRoads.json: per road a top-down outline (evenly spaced points fitted in a
// 1000 × 1000 box, north up; a climb's from its foot to its summit (from the timed start after a
// long run-in, noted as `fromKm`), a route's the whole way round)
// and, for the real routes, a height profile (about 220 points) with the named climbs marked.
// The climbs' gradients on the page come from their published per-km grades in climbs.json,
// never from these heights. Run it again after a real road is added or rebuilt;
// tests/site.test.js fails when the file is out of step with the data.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const real = (p) => JSON.parse(readFileSync(path.join(root, 'src/routes/real', p), 'utf8'));
const round = (v, d = 0) => Number(v.toFixed(d));

/** Cumulative distance along x/z. */
function distances(x, z) {
  const d = [0];
  for (let i = 1; i < x.length; i++) d.push(d[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]));
  return d;
}

/** Index of the first point at or past distance s. */
function indexAt(d, s) {
  let lo = 0;
  let hi = d.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (d[mid] < s) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * The road from above between two distances (default the whole track), resampled evenly, so the
 * page can put a point k of count at k / count of the way, and fitted in a 1000 × 1000 box
 * (x east, y south, as on a map).
 */
function outline(x, z, count, from = 0, to = Infinity) {
  const d = distances(x, z);
  const end = Math.min(to, d[d.length - 1]);
  const pts = [];
  for (let k = 0; k <= count; k++) {
    const i = indexAt(d, from + ((end - from) * k) / count);
    pts.push([x[i], z[i]]);
  }
  const xs = pts.map((p) => p[0]);
  const zs = pts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minZ = Math.min(...zs);
  const span = Math.max(Math.max(...xs) - minX, Math.max(...zs) - minZ) || 1;
  const offX = (span - (Math.max(...xs) - minX)) / 2;
  const offZ = (span - (Math.max(...zs) - minZ)) / 2;
  return pts.flatMap(([px, pz]) => [round(((px - minX + offX) / span) * 1000), round(((pz - minZ + offZ) / span) * 1000)]);
}

/**
 * A climb timed from this far up its road or more (Covadonga: 5 km of flat valley) is shown from
 * the timed start: the page's figures, profile and outline all begin there. Shorter run-ins stay.
 */
const LONG_RUN_IN_KM = 2;

const climbs = real('climbs.json');
const trackIndex = real('trackIndex.json');
const out = { climbs: {}, routes: {} };

for (const c of climbs) {
  if (!trackIndex[c.id]) continue;
  const t = real(`tracks/${c.id}.json`);
  // A climb's track is a run-in, the climb, and the way back down: draw the climb alone, foot to
  // summit, a point every 60 m or so, so its hairpins show.
  const [runIn, climb] = t.sections;
  const fromKm = (c.timedFromKm ?? 0) >= LONG_RUN_IN_KM ? c.timedFromKm : 0;
  const from = runIn + fromKm * 1000;
  out.climbs[c.id] = { outline: outline(t.x, t.z, Math.max(140, Math.round((runIn + climb - from) / 60)), from, runIn + climb), ...(fromKm ? { fromKm } : {}) };
}

const routeIndex = real('routeIndex.json');
for (const id of Object.keys(routeIndex)) {
  const file = real(`routes/${id}.json`);
  const t = file.track;
  const d = distances(t.x, t.z);
  const total = d[d.length - 1];
  const n = 220;
  const profile = [];
  for (let k = 0; k <= n; k++) profile.push(round(t.y[indexAt(d, (total * k) / n)]));
  // A climb runs over whole track sections: from the start of fromSection to the end of toSection.
  const starts = [0];
  for (const len of t.sections) starts.push(starts[starts.length - 1] + len);
  const sectionTotal = starts[starts.length - 1];
  const named = (file.climbs ?? []).map((cl) => ({
    name: cl.name,
    from: round(starts[cl.fromSection] / sectionTotal, 4),
    to: round(starts[cl.toSection + 1] / sectionTotal, 4),
  }));
  out.routes[id] = { outline: outline(t.x, t.z, 160), profile, climbs: named };
}

const target = path.join(root, 'src/site/siteRoads.json');
const text = `${JSON.stringify(out)}\n`;
if (process.argv.includes('--check')) {
  const same = existsSync(target) && readFileSync(target, 'utf8') === text;
  if (!same) console.error(`${path.relative(root, target)} is out of step with the real roads: run node scripts/site-roads.mjs`);
  process.exit(same ? 0 : 1);
}
writeFileSync(target, text);
console.log(`Wrote ${path.relative(root, target)}: ${Object.keys(out.climbs).length} climbs, ${Object.keys(out.routes).length} routes`);
