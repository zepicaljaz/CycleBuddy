// How high a mapped lake's water may stand. build.mjs and build-loop.mjs use these rules, and
//   node scripts/real-track/lakelevel.mjs [--write] [id...]
// checks every built road, route and loop against them and (with --write) lowers a lake that
// stands too high, without building the road again. It never raises one.
//
// A lake is flat, but the road beside it need not be here: Misurina's lake road comes from 30 m
// elevation data and runs from 1,744 m to 1,766 m. The water stood at the middle of that, 12 m over
// the lowest road and 12 m over most of its own shore: it hung in the air and the road went under it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Road this near the shore, metres, stands over the water by at least `FREEBOARD`. */
export const ROAD_REACH = 40;
export const FREEBOARD = 0.8;
/** The elevation data shows the lake's own surface when its heights inside the outline are this close together, metres. */
const FLAT = 1.6;

const inRing = (px, pz, r) => {
  let inside = false;
  for (let i = 0, j = r.x.length - 1; i < r.x.length; j = i++) {
    if ((r.z[i] > pz) !== (r.z[j] > pz) && px < ((r.x[j] - r.x[i]) * (pz - r.z[i])) / (r.z[j] - r.z[i] || 1e-9) + r.x[i]) inside = !inside;
  }
  return inside;
};

const ringDistance = (px, pz, r) => {
  let best = Infinity;
  for (let i = 0, j = r.x.length - 1; i < r.x.length; j = i++) {
    const dx = r.x[i] - r.x[j], dz = r.z[i] - r.z[j], l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((px - r.x[j]) * dx + (pz - r.z[j]) * dz) / l2));
    best = Math.min(best, Math.hypot(px - (r.x[j] + dx * t), pz - (r.z[j] + dz * t)));
  }
  return best;
};

/** The highest the water may stand for the road beside it: under the lowest of it. Infinity with no road there. */
export function roadCap(ring, x, z, y) {
  const x0 = Math.min(...ring.x) - ROAD_REACH, x1 = Math.max(...ring.x) + ROAD_REACH;
  const z0 = Math.min(...ring.z) - ROAD_REACH, z1 = Math.max(...ring.z) + ROAD_REACH;
  let low = Infinity;
  for (let i = 0; i < x.length; i++) {
    if (y[i] >= low || x[i] < x0 || x[i] > x1 || z[i] < z0 || z[i] > z1) continue;
    if (ringDistance(x[i], z[i], ring) < ROAD_REACH) low = y[i];
  }
  return low - FREEBOARD;
}

/** The middle height of the ground along the shore (a point every 5 m), or Infinity off the grid. */
export function shoreHeight(ring, grid) {
  const hs = [];
  for (let i = 0, j = ring.x.length - 1; i < ring.x.length; j = i++) {
    const dx = ring.x[i] - ring.x[j], dz = ring.z[i] - ring.z[j], n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 5));
    for (let k = 0; k < n; k++) {
      const u = (ring.x[j] + (dx * k) / n - grid.x0) / grid.cell, v = (ring.z[j] + (dz * k) / n - grid.z0) / grid.cell;
      const a = Math.floor(u), b = Math.floor(v);
      if (a < 0 || b < 0 || a >= grid.w - 1 || b >= grid.h - 1) continue;
      const at = (p, q) => grid.data[q * grid.w + p];
      const top = at(a, b) + (at(a + 1, b) - at(a, b)) * (u - a), low = at(a, b + 1) + (at(a + 1, b + 1) - at(a, b + 1)) * (u - a);
      hs.push(top + (low - top) * (v - b));
    }
  }
  if (!hs.length) return Infinity;
  hs.sort((p, q) => p - q);
  return hs[Math.floor(hs.length / 2)];
}

/** Whether the grid shows the lake as level water: then it is right about the shore too, also where the road drops past a lake. */
export function flatWater(ring, grid) {
  const hs = [];
  const x0 = Math.min(...ring.x), x1 = Math.max(...ring.x), z0 = Math.min(...ring.z), z1 = Math.max(...ring.z);
  for (let q = Math.max(0, Math.ceil((z0 - grid.z0) / grid.cell)); q < grid.h && grid.z0 + q * grid.cell <= z1; q++) {
    for (let p = Math.max(0, Math.ceil((x0 - grid.x0) / grid.cell)); p < grid.w && grid.x0 + p * grid.cell <= x1; p++) {
      if (inRing(grid.x0 + p * grid.cell, grid.z0 + q * grid.cell, ring)) hs.push(grid.data[q * grid.w + p]);
    }
  }
  if (hs.length < 3) return false;
  hs.sort((a, b) => a - b);
  return hs[Math.floor(hs.length * 0.9)] - hs[Math.floor(hs.length * 0.1)] < FLAT;
}

/**
 * The highest a lake may stand, down to 0.1 m: no higher than the middle of its shore, and where the
 * grid does not show level water, under the lowest road beside it.
 */
export const highestLevel = (ring, x, z, y, grid) =>
  Math.floor(Math.min(flatWater(ring, grid) ? Infinity : roadCap(ring, x, z, y), shoreHeight(ring, grid)) * 10) / 10;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const args = process.argv.slice(2), write = args.includes('--write'), only = args.filter((a) => !a.startsWith('--'));
  for (const kind of ['tracks', 'routes', 'loops']) {
    const dir = path.join(ROOT, 'src/routes/real', kind);
    for (const f of fs.readdirSync(dir).filter((q) => q.endsWith('.json'))) {
      if (only.length && !only.includes(f.slice(0, -5))) continue;
      const file = path.join(dir, f);
      let text = fs.readFileSync(file, 'utf8');
      const built = JSON.parse(text), t = built.track ?? built;
      if (!t.places?.lakes?.length) continue;
      const raw = fs.readFileSync(path.join(ROOT, 'src/assets/terrain', t.terrain.file)), g = t.terrain.grids[0];
      const words = new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
      const grid = { ...g, data: Array.from(words.subarray(0, g.w * g.h), (v) => v / 10) };
      for (const lake of t.places.lakes) {
        // The sea is at 0 m.
        if (lake.level === 0) continue;
        const best = highestLevel(lake, t.x, t.z, t.y, grid);
        // Up to 0.3 m over is the ground's own roughness, not a fault.
        const level = lake.level > best + 0.3 ? best : lake.level;
        console.log(`${f.slice(0, -5)} ${lake.name}: ${lake.level} m, at most ${best}${level < lake.level ? ` -> ${level}` : ''}`);
        if (level === lake.level || !write) continue;
        const was = `{"name":${JSON.stringify(lake.name)},"level":${lake.level},`;
        if (text.split(was).length !== 2) throw new Error(`${f}: ${lake.name} is not written once as ${was}`);
        text = text.replace(was, `{"name":${JSON.stringify(lake.name)},"level":${level},`);
      }
      if (write) fs.writeFileSync(file, text);
    }
  }
}
