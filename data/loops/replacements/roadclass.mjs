// Road classes of a measured loop's own route (its original waypoints): node roadclass.mjs <key> [profile]
import fs from 'node:fs';
const here = (f) => new URL(f, import.meta.url);
const M = JSON.parse(fs.readFileSync(here('measured.json'), 'utf8'));
const C = {};
for (const f of ['candidates.json', 'candidates-tuned.json', 'candidates-v3.json', 'candidates-ring.json']) Object.assign(C, JSON.parse(fs.readFileSync(here(f), 'utf8')));
for (const key of process.argv.slice(2)) {
  const pts = M[key].lonlats, profile = process.env.PROFILE || C[key]?.profile || 'fastbike';
  const url = `https://brouter.de/brouter?lonlats=${[...pts, pts[0]].map((p) => p.join(',')).join('%7C')}&profile=${profile}&alternativeidx=0&format=geojson`;
  let text = '';
  for (let t = 0; t < 6; t++) { text = await (await fetch(url, { headers: { 'User-Agent': 'route-research/1.0' } })).text(); if (text.startsWith('{')) break; await new Promise((r) => setTimeout(r, 4000)); }
  if (!text.startsWith('{')) { console.log(key, 'ERROR', text.slice(0, 80)); continue; }
  const m = JSON.parse(text).features[0].properties.messages, h = m[0], wi = h.indexOf('WayTags'), di = h.indexOf('Distance');
  const by = {};
  let tot = 0;
  for (const r of m.slice(1)) { const hw = (r[wi].match(/highway=(\w+)/) || [, '?'])[1]; by[hw] = (by[hw] || 0) + +r[di]; tot += +r[di]; }
  console.log(key.padEnd(14), profile.padEnd(9), (tot / 1000).toFixed(1) + ' km', Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(', '));
  await new Promise((r) => setTimeout(r, 1500));
}
