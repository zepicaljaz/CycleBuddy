// A loop of a given length round a centre: waypoints on a ring (the router snaps them to roads), cleaned like the builder does,
// radius and phase tried until the length is within the tolerance and nothing crosses.
// node ringloop.mjs id lon lat profile targetKm [n=8] [rx/ry stretch=1]   (writes the best try to candidates-ring.json)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const [id, lon0, lat0, profile, tgt, nArg, stretchArg] = process.argv.slice(2);
const target = +tgt, n = +(nArg || 8), stretch = +(stretchArg || 1);
const dir = fileURLToPath(new URL('.', import.meta.url));
const tmp = `/private/tmp/claude-501/s/897501379104/scratchpad/ring-${id}.json`;
const kx = 111.32 * Math.cos((+lat0 * Math.PI) / 180), ky = 110.54;
let r = (target / (2 * Math.PI)) * 0.75;
let best = null;
const tried = [];
for (let round = 0; round < 7; round++) {
  for (const phase of [0, 22, 45]) {
    const via = [];
    for (let k = 0; k < n; k++) {
      const a = ((phase + (360 * k) / n) * Math.PI) / 180;
      via.push([+(+lon0 + (r * stretch * Math.cos(a)) / kx).toFixed(5), +(+lat0 + (r * Math.sin(a)) / ky).toFixed(5)]);
    }
    fs.writeFileSync(tmp, JSON.stringify({ [id]: { profile, via } }));
    try { execFileSync('node', ['measure.mjs', tmp, id], { cwd: dir, stdio: 'pipe', timeout: 120000 }); } catch (e) { continue; }
    const m = JSON.parse(fs.readFileSync(dir + 'measured.json', 'utf8'))[id];
    if (!m) continue;
    const err = (m.km - target) / target;
    const score = Math.abs(err) + (m.crossings?.length ?? 0) * 0.5 + m.twicePct / 100 + (m.motorwayKm ?? 0) / 5 + m.pathPct / 400 + m.unpavedPct / 200;
    tried.push(`r ${r.toFixed(1)} ph ${phase}: ${m.km} km (${(err * 100).toFixed(1)} %) cut ${m.cutM} cross ${m.crossings?.length ?? 0} twice ${m.twicePct} path ${m.pathPct} unp ${m.unpavedPct} main ${m.majorPct} motorway ${m.motorwayKm}`);
    console.log(tried.at(-1));
    if (!best || score < best.score) best = { score, via, m: { km: m.km }, r, phase };
  }
  if (best && Math.abs(best.m.km - target) / target < 0.03 && best.score < 0.06) break;
  // scale the radius by the best length so far
  r *= target / (best?.m.km || target);
}
if (best) {
  const f = dir + 'candidates-ring.json';
  const all = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  all[id] = { profile, via: best.via };
  fs.writeFileSync(f, JSON.stringify(all, null, 1) + '\n');
  console.log('best', id, best.m.km, 'km, radius', best.r.toFixed(1), 'phase', best.phase, 'score', best.score.toFixed(3));
  execFileSync('node', ['measure.mjs', f, id], { cwd: dir, stdio: 'inherit' });
}
