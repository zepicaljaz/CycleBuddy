// Rock faces at set stretches of a real route (routes.mjs `rocks`), for world/crags.ts. Where the
// rock stands is set by hand (seen on the real road); how high it stands comes from the route's own
// terrain grid: the ground's rise 11 m out from the road, every 5 m, never under `low` and easing off below
// `high`, with an uneven crest and both ends run down. route-meta.mjs writes them into the built route.
import fs from 'node:fs';
import path from 'node:path';

const STEP = 5;
const OUT = 11;
/** Shares of the height at the first cross-sections from each end. */
const ENDS = [0.35, 0.6, 0.85];

/** The finest terrain grid at (x, z), metres; NaN outside. */
function groundOf(track, root) {
  const raw = fs.readFileSync(path.join(root, 'src/assets/terrain', track.terrain.file));
  const u16 = new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
  let off = 0;
  const grids = track.terrain.grids.map((g) => {
    const data = u16.subarray(off, off + g.w * g.h);
    off += g.w * g.h;
    return { ...g, data };
  }).sort((a, b) => a.cell - b.cell);
  return (x, z) => {
    for (const { x0, z0, cell, w, h, data } of grids) {
      const fx = (x - x0) / cell, fz = (z - z0) / cell;
      if (fx < 0 || fz < 0 || fx >= w - 1 || fz >= h - 1) continue;
      const i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j;
      const q = (di, dj) => data[(j + dj) * w + i + di];
      return ((q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b) / 10;
    }
    return NaN;
  };
}

/** `rocks`: [{ from, to, side (-1 left of travel, 1 right), low, high }], metres along the route. */
export function rockFaces(track, rocks, root) {
  const ground = groundOf(track, root);
  const { x, z, y } = track;
  const d = [0];
  for (let i = 1; i < x.length; i++) d.push(d[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]));
  const at = (s) => {
    let a = 1, b = d.length - 1;
    while (a < b) { const m = (a + b) >> 1; if (d[m] < s) a = m + 1; else b = m; }
    const f = (s - d[a - 1]) / (d[a] - d[a - 1] || 1);
    const mix = (v) => v[a - 1] + (v[a] - v[a - 1]) * f;
    return { x: mix(x), z: mix(z), y: mix(y) };
  };
  return rocks.map(({ from, to, side, low, high, town }) => {
    const rise = [];
    for (let s = from; s <= to; s += STEP) {
      const p = at(s), a = at(s - 6), b = at(s + 6);
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const out = OUT * side;
      rise.push(ground(p.x - ((b.z - a.z) / l) * out, p.z + ((b.x - a.x) / l) * out) - p.y);
    }
    const h = rise.map((_, i) => {
      const near = rise.slice(Math.max(0, i - 2), i + 3);
      const mean = near.reduce((p, q) => p + q, 0) / near.length;
      const s = from + i * STEP;
      const uneven = 0.9 + 0.32 * Math.sin(s / 23) + 0.14 * Math.sin(s / 7.3 + 1);
      const top = Math.max(low, mean * uneven);
      const end = ENDS[Math.min(i, rise.length - 1 - i)] ?? 1;
      return +((top / (1 + (top / high) ** 4) ** 0.25) * end).toFixed(1);
    });
    return { from, side, h, ...(town ? { town } : {}) };
  });
}
