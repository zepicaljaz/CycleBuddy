// The rock beside the Hotel Belvédère's hairpin (Furkapass), as swisstopo surveyed it: a 2 m
// lattice of heights from the 0.5 m swissALTI3D, from the foot of the rock at the car park and
// the uphill road back into the hillside.
//   node scripts/real-track/belvedere-rock.mjs
// Out: src/world/belvedereRock.json, metres round the hotel point (x east, z south) and heights
// over 2,260 m in decimetres. src/world/belvedere.ts draws it. Credit: swissALTI3D ©swisstopo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { roadHeights } from './roadheight.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const AT = { lat: 46.57667, lon: 8.38838 };
const K = (6371000 * Math.PI) / 180, C = Math.cos((AT.lat * Math.PI) / 180);
const STEP = 2, DEEP = 23;
const HALF = 3.8;
/** Along the car park's rock side (OSM way 1005910209), before the road takes over. */
const LOT = [[-47, -80], [-38.6, -77.6], [-31.3, -72], [-25.3, -68.8], [-17.7, -60.4], [-9.8, -46.8], [1.0, -27.1]];
/** The way back into the hill, the same for every row. */
const BACK = [0.82, -0.572];

const t = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/routes/real/tracks/furka-oberwald.json'), 'utf8'));
const ox = (AT.lon - t.origin.lon) * K * Math.cos((t.origin.lat * Math.PI) / 180), oz = -(AT.lat - t.origin.lat) * K;
const n = t.sec.indexOf(2);
// The road's left edge from just past the bend to where the next rock begins.
const edge = [];
let on = false;
for (let i = 1; i < n - 1; i++) {
  const x = t.x[i] - ox, z = t.z[i] - oz;
  if (Math.hypot(x, z) > 130) continue;
  if (!on && x > -1 && z < -16 && t.x[i + 1] > t.x[i]) on = true;
  if (!on || edge.length > 400) continue;
  const l = Math.hypot(t.x[i + 1] - t.x[i - 1], t.z[i + 1] - t.z[i - 1]);
  const tx = (t.x[i + 1] - t.x[i - 1]) / l, tz = (t.z[i + 1] - t.z[i - 1]) / l;
  if (x > 62) break;
  edge.push([x + tz * (HALF + 0.9), z - tx * (HALF + 0.9)]);
}
const line = [...LOT, ...edge.filter(([, z]) => z > -24)];
const foot = [line[0]];
let left = STEP;
for (let k = 1; k < line.length; k++) {
  let [ax, az] = line[k - 1];
  const [bx, bz] = line[k];
  let len = Math.hypot(bx - ax, bz - az);
  while (len >= left) {
    const f = left / len;
    ax += (bx - ax) * f; az += (bz - az) * f;
    foot.push([ax, az]);
    len -= left;
    left = STEP;
  }
  left -= len;
}
const pts = [];
for (const [x, z] of foot) for (let j = 0; j < DEEP; j++) pts.push([x + BACK[0] * j * STEP, z + BACK[1] * j * STEP]);
const h = await roadHeights('swiss-05', pts.map(([x, z]) => [AT.lon + x / K / C, AT.lat - z / K]), path.join(ROOT, 'data/dem-cache'));
fs.writeFileSync(path.join(ROOT, 'src/world/belvedereRock.json'), JSON.stringify({
  source: 'swissALTI3D ©swisstopo', back: BACK, step: STEP, deep: DEEP,
  foot: foot.map((p) => p.map((v) => +v.toFixed(2))), dm: [...h].map((v) => Math.round((v - 2260) * 10)),
}) + '\n');
console.log(`${foot.length} rows of ${DEEP}, heights ${Math.min(...h).toFixed(1)} to ${Math.max(...h).toFixed(1)} m; ends ${foot[0]} and ${foot.at(-1)}`);
