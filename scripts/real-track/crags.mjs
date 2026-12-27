// Where rock really stands beside a real road, for world/crags.ts: the slope beside it from the
// national 5 m survey (MDT05) and the cliffs OpenStreetMap maps. Every 5 m of the climb and each
// side: a face only where the ground rises steeply from the verge, as high as that rise, none on
// the inside of a hairpin, smoothed along the road and tapered out at both ends.
//   node scripts/real-track/crags.mjs sa-calobra
// Out: src/routes/real/crags.json. Data: data/osm/<id>-walls.json (cliffs and walls, Overpass).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projection } from './geo.mjs';
import { roadHeights } from './roadheight.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
/**
 * The climb's length on the road (metres), the survey to read, and how steep the ground has to be
 * for rock: the rise (metres) 8 m out from the centre line. `mid` is the stretch with more of it.
 * `set`: rock seen on the real road where the survey shows none (side -1 left of travel).
 * With `height: [low, high]` such a face is that high (metres), whatever `cap` says, and never above the slope 11 m out.
 * `clear`: no rock there on the real road, whatever the survey says.
 * `walls`: the OSM file with cliffs and walls when it is not data/osm/<id>-walls.json. `source`: the survey's credit.
 */
const CONFIGS = { 'sa-calobra': { climb: 10030, lidar: 'ign-es', rise: 4.1, mid: { from: 2500, to: 8500, rise: 3.1 }, set: [{ from: 3450, to: 3580, side: -1 }], clear: [{ from: 3585, to: 3680, side: -1 }, { from: 7210, to: 7340, side: 1 }] },
  // La Bonette: the same strict rule all the way up, and only where the ground behind is bare rock,
  // scree or a mapped cliff (`bare`): a cut bank under grass or larches stays a bank.
  'bonette-jausiers': { climb: 23275, lidar: 'ign-fr-grid', rise: 4.1, mid: { from: 0, to: 0, rise: 4.1 }, set: [], clear: [], bare: true },
  // Monte Grappa: the photographed faces (9.3-10.6, 12.3, 13.5, 17.8 km) all rise over 4.5 m within 8 m of
  // the centre line. `cap`: rock there is low in the photos, whatever the slope above it does (metres).
  'monte-grappa-semonzo': { climb: 18700, lidar: 'veneto', walls: 'data/osm/grappa-walls.json', source: 'DTM LIDAR 5M © Regione del Veneto (IODL 2.0)', rise: 6.4, mid: { from: 8500, to: 18600, rise: 4.5 }, set: [
    // The first ride (26 Dec 2026): rock all along the uphill side between these hairpins.
    ...[[760, 1185, 1], [1240, 2000, -1], [2050, 2620, 1], [2670, 2990, -1], [3050, 3400, 1], [3450, 3840, -1], [4290, 4550, -1], [5440, 5800, -1], [5890, 6110, 1]].map(([from, to, side]) => ({ from, to, side, height: [2.4, 4.4] })),
    // Small faces the ride had and did not name, held where they were when the road was rebuilt.
    { from: 4695, to: 4720, side: 1, height: [1.6, 1.8] }, { from: 9515, to: 9545, side: -1, height: [9, 11.5] }, { from: 11620, to: 11660, side: 1, height: [7, 9] }, { from: 13430, to: 13460, side: -1, height: [2, 2.1] }, { from: 13525, to: 13555, side: -1, height: [2, 2.1] },
    { from: 11825, to: 12210, side: -1, height: [3, 6] }, { from: 15015, to: 15160, side: -1, height: [2.2, 3.4] },
    { from: 15570, to: 15690, side: 1 }, { from: 16210, to: 16255, side: -1 }], clear: [{ from: 11335, to: 11380, side: 1 }, { from: 12655, to: 12690, side: -1 }, { from: 13815, to: 13850, side: 1 }, { from: 15440, to: 15475, side: -1 }], cap: [{ from: 0, to: 8500, max: 2.4 }, { from: 8500, to: 9250, max: 3.5 }, { from: 11800, to: 12600, max: 6.5 }, { from: 12600, to: 18700, max: 2.8 }] },
  // Granite cut for the road: the 2 m survey shows every face itself.
  'furka-oberwald': { climb: 17200, lidar: 'swiss-2', rise: 4.1, mid: { from: 0, to: 0, rise: 4.1 }, set: [
    // The first ride (27 Dec 2026): rock asked for beside the road, on the uphill side each time.
    { from: 4125, to: 4205, side: -1, height: [5, 9] }, { from: 7500, to: 7865, side: 1, height: [4.5, 8] }, { from: 8780, to: 8800, side: 1, height: [5, 8] },
    { from: 14500, to: 14635, side: -1, height: [6, 10] }, { from: 15170, to: 15370, side: -1, height: [3.5, 7] }], clear: [{ from: 14470, to: 14495, side: -1 }] },
  // Grass banks up to the beech wood, limestone only where the slope is really steep: a higher bar than Sa Calobra's.
  'los-machucos-bustablado': { climb: 9000, lidar: 'ign-es', rise: 5.2, mid: { from: 0, to: 0, rise: 5.2 }, set: [], clear: [] }
};
const SOURCE = { 'ign-es': 'MDT05 © Instituto Geográfico Nacional (CC BY 4.0)', 'ign-fr-grid': 'IGN RGE ALTI (Licence Ouverte 2.0)', 'swiss-2': 'swissALTI3D ©swisstopo' };
const id = process.argv[2];
const cfg = CONFIGS[id];
if (!cfg) throw new Error(`unknown road ${id}; one of ${Object.keys(CONFIGS)}`);
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const t = read(`src/routes/real/tracks/${id}.json`);
const { toXZ, toLL } = projection(t.origin.lat, t.origin.lon);
const d = [0];
for (let i = 1; i < t.x.length; i++) d.push(d[i - 1] + Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]));
const at = (s) => { let i = 1; while (i < d.length - 1 && d[i] < s) i++; const f = (s - d[i - 1]) / (d[i] - d[i - 1] || 1); return { x: t.x[i - 1] + (t.x[i] - t.x[i - 1]) * f, z: t.z[i - 1] + (t.z[i] - t.z[i - 1]) * f, y: t.y[i - 1] + (t.y[i] - t.y[i - 1]) * f }; };
const STEP = 5, END = cfg.climb, LATS = [0, 6, 8, 11, 16];
const st = [], pts = [];
for (let s = 0; s <= END; s += STEP) {
  const p = at(s), a = at(Math.max(0, s - 6)), b = at(s + 6);
  const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, tx = (b.x - a.x) / l, tz = (b.z - a.z) / l;
  st.push({ s, ...p, tx, tz });
  for (const side of [-1, 1]) for (const lat of LATS) { const ll = toLL(p.x - tz * side * lat, p.z + tx * side * lat); pts.push([ll.lon, ll.lat]); }
}
const h = await roadHeights(cfg.lidar, pts, path.join(ROOT, 'data/dem-cache'));
const osm = read(cfg.walls ?? `data/osm/${id}-walls.json`).elements;
const segs = [];
for (const e of osm) {
  const k = e.tags?.natural === 'cliff' ? 'cliff' : e.tags?.barrier === 'retaining_wall' ? 'wall' : null;
  if (!k || !e.geometry) continue;
  const g = e.geometry.map(toXZ);
  for (let i = 1; i < g.length; i++) segs.push({ k, a: g[i - 1], b: g[i] });
}
/** Distance along the ray from p (unit n) to the segment, or Infinity. */
const ray = (p, nx, nz, { a, b }) => {
  const ex = b.x - a.x, ez = b.z - a.z, den = nx * ez - nz * ex;
  if (Math.abs(den) < 1e-6) return Infinity;
  const r = ((a.x - p.x) * ez - (a.z - p.z) * ex) / den, u = ((a.x - p.x) * nz - (a.z - p.z) * nx) / den;
  return r > 0 && u >= 0 && u <= 1 ? r : Infinity;
};
let k = 0;
const out = st.map((p) => {
  const row = { s: p.s };
  for (const side of [-1, 1]) {
    const v = LATS.map(() => h[k++]);
    const rise = v.map((z) => +(z - v[0]).toFixed(1));
    const near = { cliff: Infinity, wall: Infinity };
    for (const q of segs) near[q.k] = Math.min(near[q.k], ray(p, -p.tz * side, p.tx * side, q));
    row[side < 0 ? 'L' : 'R'] = { rise: rise.slice(1), cliff: near.cliff < 20 ? +near.cliff.toFixed(1) : null, wall: near.wall < 14 ? +near.wall.toFixed(1) : null };
  }
  return row;
});

// ---------------------------------------------------------------- hairpins
/** Heading change from 25 m before to 25 m after, radians, signed (positive turns toward side +1). */
const turn = out.map((_, i) => {
  const a = st[Math.max(0, i - 5)], b = st[Math.min(st.length - 1, i + 5)];
  return Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz);
});
const HAIRPIN = (100 * Math.PI) / 180;
/** Inside a hairpin, and 10 m either side of it. */
const inside = (i, side) => {
  for (let k = -4; k <= 4; k++) if ((turn[i + k] ?? 0) * side > HAIRPIN) return true;
  return false;
};

// ---------------------------------------------------------------- faces
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, n) => a.map((_, i) => {
  let sum = 0, w = 0;
  for (let k = -n; k <= n; k++) {
    if (a[i + k] === undefined) continue;
    const g = n + 1 - Math.abs(k);
    sum += a[i + k] * g;
    w += g;
  }
  return sum / w;
});
/** Bare ground (rock, scree, cliff) in the land-cover grid within 20 m behind the verge. */
const grid = t.terrain.grids[0];
const cover = cfg.bare ? fs.readFileSync(path.join(ROOT, `src/assets/terrain/${id}.cover.bin`)) : null;
const isBare = (p, side) => {
  if (!cover) return true;
  let n = 0;
  for (const lat of [8, 14, 20]) {
    const i = Math.round((p.x - p.tz * side * lat - grid.x0) / grid.cell), j = Math.round((p.z + p.tx * side * lat - grid.z0) / grid.cell);
    if ([4, 5, 6].includes(cover[j * grid.w + i])) n++;
  }
  return n >= 2;
};
/** How high the road's next level stands over point i, close above it on that side (0 where there is none within 15 m). */
const levelAbove = (i, side) => {
  const p = st[i];
  let best = 15, up = 0;
  for (let j = 0; j < st.length; j++) {
    if (Math.abs(st[j].s - p.s) < 30) continue;
    const dx = st[j].x - p.x, dz = st[j].z - p.z, d = Math.hypot(dx, dz);
    if (d < best && (dx * -p.tz + dz * p.tx) * side > 0) { best = d; up = st[j].y - p.y; }
  }
  return up;
};
const faces = [];
let covered = 0;
for (const side of [-1, 1]) {
  let h = out.map((r, i) => {
    const o = side < 0 ? r.L : r.R;
    const [, r8, r11, r16] = o.rise;
    const mapped = o.cliff !== null && o.cliff < 12;
    const need = r.s >= cfg.mid.from && r.s <= cfg.mid.to ? cfg.mid.rise : cfg.rise;
    // A set stretch: 3.5 to 7 m, uneven along the road, or the slope's own height if that is more.
    const set = cfg.set.find((q) => q.side === side && r.s >= q.from && r.s <= q.to);
    if (set?.height) {
      const [low, high] = set.height;
      const wave = 0.5 + 0.32 * Math.sin(r.s / 23 + side) + 0.18 * Math.sin(r.s / 9.3);
      // Two levels of a hairpin close together: the whole bank between them is the face, or the ground hides it.
      return Math.max(clamp(low + (high - low) * wave, low, Math.max(low, r11)), Math.min(11, levelAbove(i, side) - 0.4));
    }
    const own = set ? 5.2 + 1.3 * Math.sin(r.s / 37) + 0.6 * Math.sin(r.s / 13) : 0;
    if (!set && ((!mapped && !isBare(st[i], side)) || inside(i, side) || r8 < (mapped ? Math.min(2, need) : need))) return 0;
    return Math.max(own, mapped ? clamp(Math.max(r11, r16 * 0.75) * 1.1, 4, 15) : clamp(r11 * 1.15, 3.5, 12));
  });
  // A short break in a face is bridged; then the line is eased along the road.
  h = h.map((v, i) => {
    if (v || inside(i, side)) return v;
    const before = [1, 2, 3].map((k) => h[i - k]).find((x) => x), after = [1, 2, 3].map((k) => h[i + k]).find((x) => x);
    return before && after ? (before + after) / 2 : 0;
  });
  h = h.map((v, i) => (cfg.clear.some((q) => q.side === side && st[i].s >= q.from && st[i].s <= q.to) ? 0 : v));
  h = h.map((v, i) => cfg.set.some((q) => q.height && q.side === side && st[i].s >= q.from && st[i].s <= q.to) ? v : Math.min(v, (cfg.cap ?? []).find((q) => st[i].s >= q.from && st[i].s < q.to)?.max ?? Infinity));
  const on = h.map((v) => v > 0);
  const eased = smooth(h, 3);
  h = eased.map((v, i) => (on[i] ? v : 0));
  // Stubs shorter than 25 m are dropped; each end runs down over 15 m.
  for (let i = 0; i < h.length; ) {
    if (!h[i]) { i++; continue; }
    let j = i;
    while (j < h.length && h[j]) j++;
    if (j - i >= 5) {
      const run = h.slice(i, j).map((v, k) => v * ([0.35, 0.6, 0.85][Math.min(k, j - i - 1 - k)] ?? 1));
      faces.push({ from: st[i].s, side, h: run.map((v) => +v.toFixed(1)) });
      covered += (j - i) * STEP;
    }
    i = j;
  }
}
faces.sort((a, b) => a.from - b.from || a.side - b.side);
const file = 'src/routes/real/crags.json';
const all = fs.existsSync(path.join(ROOT, file)) ? read(file) : {};
all[id] = { source: `${cfg.source ?? SOURCE[cfg.lidar]}; cliffs © OpenStreetMap contributors (ODbL).`, step: STEP, faces };
fs.writeFileSync(path.join(ROOT, file), JSON.stringify(all) + '\n');
const tall = faces.flatMap((f) => f.h).sort((a, b) => a - b);
console.log(`${id}: ${faces.length} faces, ${(covered / 1000).toFixed(2)} km of side faced (of ${((2 * cfg.climb) / 1000).toFixed(1)} km), height median ${tall[tall.length >> 1]}, 90 % ${tall[(tall.length * 0.9) | 0]}, max ${tall[tall.length - 1]}`);
