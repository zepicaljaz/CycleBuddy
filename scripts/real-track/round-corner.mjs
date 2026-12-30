// Opens a corner of a real route that is drawn tighter than a road can turn (routes.mjs `roundCorners`:
// [{ from, to, radius, note }], metres of the lap). The bend swings out a little on both sides of the corner, as
// the painted line through a crossroads does, so the lap keeps its length and every metre after it its place.
//   node scripts/real-track/round-corner.mjs <route id> [...]
// Only the line's x and z between `from` and `to` change; heights, sections and all distances stay. A second run
// changes nothing. Run it after build-loop.mjs, before buildings.mjs, sideroads.mjs and homes.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROUTES } from './routes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** The path from the origin along +x: straight l0, out for `la`, round for `arc`, out again for `la`, straight. Points every `step` metres. */
function bend(sign, l0, la, arc, total, radius, step) {
  const out = [[0, 0]];
  let x = 0, z = 0, a = 0;
  for (let s = 0; s < total - 1e-6; s += step) {
    const m = s + step / 2;
    const k = m < l0 ? 0 : m < l0 + la ? -1 / (radius * 1.5) : m < l0 + la + arc ? 1 / radius : m < l0 + 2 * la + arc ? -1 / (radius * 1.5) : 0;
    a += sign * k * step;
    x += Math.cos(a) * step;
    z += Math.sin(a) * step;
    out.push([x, z]);
  }
  return { out, a };
}

for (const id of process.argv.slice(2)) {
  const file = path.join(ROOT, 'src/routes/real/routes', `${id}.json`);
  const loop = JSON.parse(fs.readFileSync(file, 'utf8'));
  const t = loop.track;
  for (const { from, to, radius } of ROUTES[id].roundCorners ?? []) {
    const cum = [0];
    for (let i = 1; i < t.x.length; i++) cum.push(cum[i - 1] + Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]));
    const a = cum.findIndex((s) => s >= from), b = cum.findIndex((s) => s >= to);
    const head = (i, j) => Math.atan2(t.z[j] - t.z[i], t.x[j] - t.x[i]);
    const h0 = head(a - 1, a), h1 = head(b, b + 1);
    const total = cum[b] - cum[a];
    const turn = Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0));
    const sign = Math.sign(turn), c = Math.cos(h0), s = Math.sin(h0);
    const ex = t.x[b] - t.x[a], ez = t.z[b] - t.z[a];
    const goal = [ex * c + ez * s, -ex * s + ez * c];
    const step = 0.05;
    let best = { miss: Infinity };
    // The arc follows from the turn; how long it swings out and where it starts are searched.
    for (let r = radius; r > radius * 0.7 && best.miss > 0.25; r -= 0.25) {
      for (let la = 0; la < 14; la += 0.2) {
        const arc = r * (Math.abs(turn) + (2 * la) / (r * 1.5));
        for (let l0 = 0; l0 + 2 * la + arc < total; l0 += 0.25) {
          const { out } = bend(sign, l0, la, arc, total, r, 0.5);
          const e = out.at(-1);
          const miss = Math.hypot(e[0] - goal[0], e[1] - goal[1]);
          if (miss < best.miss) best = { miss, la, l0, arc, r };
        }
      }
    }
    const { out } = bend(sign, best.l0, best.la, best.arc, total, best.r, step);
    const e = out.at(-1);
    for (let i = a + 1; i < b; i++) {
      const f = (cum[i] - cum[a]) / total;
      const p = out[Math.min(out.length - 1, Math.round((cum[i] - cum[a]) / step))];
      // What is left over is shared out along the bend.
      const u = p[0] + (goal[0] - e[0]) * f, v = p[1] + (goal[1] - e[1]) * f;
      t.x[i] = Math.round((t.x[a] + u * c - v * s) * 100) / 100;
      t.z[i] = Math.round((t.z[a] + u * s + v * c) * 100) / 100;
    }
    let after = 0;
    for (let i = a + 1; i <= b; i++) after += Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]);
    console.log(`${id} ${from}-${to}: ${Math.round((Math.abs(turn) * 180) / Math.PI)}° now on ${best.r.toFixed(1)} m, ${after.toFixed(1)} m long (was ${total.toFixed(1)}), ${best.miss.toFixed(2)} m shared out`);
  }
  fs.writeFileSync(file, JSON.stringify(loop));
}
