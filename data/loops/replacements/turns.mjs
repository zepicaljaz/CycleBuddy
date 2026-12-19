// Sharpest turns of a road line: heading change over 30 m, as a turning radius. node turns.mjs  (the Desert maps)
import fs from 'node:fs';
const R = '../../../src/routes/real/loops/';
function resample(pts, step) {
  const out = [pts[0]]; let acc = 0, last = pts[0];
  for (let i = 1; i < pts.length; i++) {
    let d = Math.hypot(pts[i][0] - last[0], pts[i][1] - last[1]);
    while (acc + d >= step) { const t = (step - acc) / d; last = [last[0] + t * (pts[i][0] - last[0]), last[1] + t * (pts[i][1] - last[1])]; out.push(last); d = Math.hypot(pts[i][0] - last[0], pts[i][1] - last[1]); acc = 0; }
    acc += d; last = pts[i];
  }
  return out;
}
function turns(pts) {
  const P = resample(pts, 10), rad = [];
  for (let i = 3; i < P.length - 3; i++) {
    const a = Math.atan2(P[i][1] - P[i - 3][1], P[i][0] - P[i - 3][0]), b = Math.atan2(P[i + 3][1] - P[i][1], P[i + 3][0] - P[i][0]);
    let d = Math.abs(b - a); if (d > Math.PI) d = 2 * Math.PI - d;
    rad.push({ km: (i * 10) / 1000, r: d > 0.02 ? 60 / d : 1e9 });
  }
  const sharp = []; let cur = null;
  for (const t of rad) { if (t.r < 25) { if (!cur) { cur = { km: t.km, r: t.r }; sharp.push(cur); } cur.r = Math.min(cur.r, t.r); } else cur = null; }
  return { min: Math.min(...rad.map((t) => t.r)), sharp };
}
const out = {};
for (const id of ['red-mesa', 'gypsum-gulches', 'ember-fields', 'sunflat-basin', 'scarlet-escarpment']) {
  const t = JSON.parse(fs.readFileSync(R + id + '.json', 'utf8')).track;
  out[id] = turns(t.x.map((x, i) => [x, t.z[i]]));
}
const m = JSON.parse(fs.readFileSync(new URL('measured.json', import.meta.url), 'utf8'))[process.argv[2] || 'fvr-a'];
const kx = 111320 * Math.cos((m.path[0][1] * Math.PI) / 180), ky = 110540;
out['dune-sea'] = turns(m.path.map(([lo, la]) => [lo * kx, -la * ky]));
for (const [id, v] of Object.entries(out)) console.log(id.padEnd(20), 'sharpest radius', v.min.toFixed(0), 'm;', v.sharp.length, 'turns under 25 m', v.sharp.slice(0, 6).map((s) => `km ${s.km.toFixed(1)} (${s.r.toFixed(0)} m)`).join(', '));
fs.writeFileSync(new URL('turns.json', import.meta.url), JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { min: Math.round(v.min), sharp: v.sharp.length }])), null, 1) + '\n');
