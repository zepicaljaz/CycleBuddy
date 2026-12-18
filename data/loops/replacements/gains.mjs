// Gain of each planned climb in the built loop against the old loop's climb: node gains.mjs [newId ...]
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NEW } from './newloops.mjs';
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const BEFORE = JSON.parse(fs.readFileSync(new URL('before.json', import.meta.url), 'utf8'));
const want = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const out = {};
for (const [old, nw] of Object.entries(NEW)) {
  if (want.length && !want.includes(nw.id)) continue;
  const f = `${ROOT}src/routes/real/loops/${nw.id}.json`, d = `${ROOT}scripts/real-track/design/${nw.id}.json`;
  if (!fs.existsSync(f)) continue;
  const t = JSON.parse(fs.readFileSync(f, 'utf8')).track, des = JSON.parse(fs.readFileSync(d, 'utf8'));
  const org = JSON.parse(fs.readFileSync(f, 'utf8')).track.origin;
  const near = (lon, lat) => {
    const x = (lon - org.lon) * 111320 * Math.cos((org.lat * Math.PI) / 180), z = -(lat - org.lat) * 110540;
    let best = 0, bd = 1e18;
    for (let i = 0; i < t.x.length; i++) { const dd = (t.x[i] - x) ** 2 + (t.z[i] - z) ** 2; if (dd < bd) { bd = dd; best = i; } }
    return best;
  };
  const res = des.climbs.map((c, k) => { const a = near(...c.foot), b = near(...c.top); return { name: nw.climbs[k][0], got: +(t.y[b] - t.y[a]).toFixed(1), want: +BEFORE[old].climbs[k].gain.toFixed(1) }; });
  out[nw.id] = res;
  console.log(nw.id.padEnd(18), res.map((r) => `${r.got}/${r.want}`).join(' '));
}
fs.writeFileSync(new URL('gains.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
if (process.argv.includes('--update')) {
  const f = new URL('boost.json', import.meta.url);
  const boost = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  for (const [id, res] of Object.entries(out)) boost[id] = res.map((r, k) => +Math.max(1, Math.min(1.7, (boost[id]?.[k] ?? 1) * (r.want / r.got))).toFixed(3));
  fs.writeFileSync(f, JSON.stringify(boost, null, 1) + '\n');
  console.log('boost.json updated');
}
