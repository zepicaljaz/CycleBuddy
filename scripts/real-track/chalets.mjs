// Whole towns with each house at its outline and height (IGN BD TOPO), an L or a stepped block as
// several wings (outlines.mjs), drawn by src/world/chalets.ts. Sheds and churches are left out.
//   node scripts/real-track/chalets.mjs <track id>
// writes only `places.chalets` of the committed track: the ridden line, its heights and the ground stay
// as they are. build.mjs calls `chaletTowns` too when it builds a road from scratch.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projection } from './geo.mjs';
import { areaOf, centre, distanceTo, wings } from './outlines.mjs';

/**
 * Alpe d'Huez after its first ride (Dec 2026). Metres of the ride. `side`: only the houses left (-1) or
 * right (1) of the road; `low`: village houses; `only` / `skip`: ends of the buildings' ids. What src/world/alpeDHuez.ts models
 * itself (the passage, the Maison de l'Alpe) is skipped here. `apart`: a village thinned out after a ride, no two houses
 * closer than this, middle to middle (the biggest stay). `foot`: how deep the stone goes into a steep hillside.
 */
export const ALPE_CHALETS = {
  file: 'data/ign/alpe-dhuez-bourg-doisans-buildings.json',
  hotels: 'data/osm/alpe-hotels.json',
  towns: [
    // The two houses over the wall below the Ribot bend.
    { name: 'Ribot', fromM: 5460, toM: 5540, reach: 40, keep: 0, minArea: 60, side: -1, only: ['01372045', '01372052'], low: true },
    { name: 'Huez', fromM: 8680, toM: 9130, reach: 130, keep: 0, minArea: 28, side: -1, low: true, apart: 21, foot: 3 },
    { name: 'Huez, upper street', fromM: 9430, toM: 9680, reach: 110, keep: 0, minArea: 28, low: true, apart: 20, foot: 3 },
    { name: 'Huez, top', fromM: 9885, toM: 10025, reach: 90, keep: 0, minArea: 28, low: true },
    { name: 'Les Bergers road', fromM: 11530, toM: 11715, reach: 90, keep: 0, minArea: 28, side: 1, low: true, foot: 3 },
    { name: "L'Alpe d'Huez", fromM: 12290, toM: 14650, reach: 190, keep: 0, minArea: 40, skip: ['90997017', '01375005'], foot: 3 },
  ],
};
const TRACKS = { 'alpe-dhuez-bourg-doisans': ALPE_CHALETS };

/**
 * Walls to the eaves. The register measures a house on a slope from its lowest corner, and a small one
 * came out a tower: with `low` (a village) no more than its storeys and a cellar, and a small house in
 * the resort at most three storeys and a half.
 */
const eaves = (b, area, low) => {
  const h = b.h ?? (b.floors ?? 2) * 3;
  if (low) return Math.min(h, b.floors ? b.floors * 2.9 + 2 : 8.2);
  return area < 150 ? Math.min(h, 10.5) : h;
};

/** The towns of `cfg` as `places.chalets`, from the road's points `line` and their metres `cum`. */
export function chaletTowns(cfg, { line, cum, toXZ, root }) {
  const { buildings } = JSON.parse(fs.readFileSync(path.join(root, cfg.file), 'utf8'));
  const { hotels } = JSON.parse(fs.readFileSync(path.join(root, cfg.hotels), 'utf8'));
  const spots = hotels.map((q) => toXZ(q));
  const r1 = (v) => Math.round(v * 10) / 10;
  const taken = new Set();
  return cfg.towns.map((t) => {
    const houses = [];
    for (const b of buildings) {
      if (taken.has(b.id) || b.light || b.use === 'Religieux') continue;
      if (t.dwellings && b.use !== 'Résidentiel') continue;
      if (t.only && !t.only.some((id) => b.id.endsWith(id))) continue;
      if (t.skip?.some((id) => b.id.endsWith(id))) continue;
      const p = b.outline.slice(0, -1).map(([lat, lon]) => toXZ({ lat, lon }));
      const c = centre(p);
      let bd = Infinity, bi = 0;
      for (let i = 0; i < line.length; i++) { const q = Math.hypot(line[i].x - c.x, line[i].z - c.z); if (q < bd) { bd = q; bi = i; } }
      if (cum[bi] < t.fromM || cum[bi] > t.toM || bd > t.reach || bd < t.keep) continue;
      if (t.side) {
        const a = line[Math.max(0, bi - 3)], e = line[Math.min(line.length - 1, bi + 3)];
        if (Math.sign((e.x - a.x) * (c.z - line[bi].z) - (e.z - a.z) * (c.x - line[bi].x)) !== t.side) continue;
      }
      // Far from the road only what shows: no garages.
      if (areaOf(p) < (bd > 180 ? Math.max(70, t.minArea) : t.minArea)) continue;
      const parts = wings(p);
      if (!parts.length) continue;
      taken.add(b.id);
      houses.push({ id: b.id, p, area: areaOf(p), s: cum[bi], out: { h: r1(eaves(b, areaOf(p), t.low)), parts: parts.map((q) => [r1(q.x), r1(q.z), r1(q.l), r1(q.w), Math.round(q.yaw * 1000) / 1000]) } });
    }
    if (t.apart) {
      const kept = [];
      for (const g of [...houses].sort((q, k) => k.area - q.area || (q.id < k.id ? -1 : 1))) {
        const c = centre(g.p);
        if (kept.every((k) => Math.hypot(k.c.x - c.x, k.c.z - c.z) >= t.apart)) kept.push({ g, c });
      }
      houses.splice(0, houses.length, ...kept.map((k) => k.g));
    }
    // A hotel is the biggest building within 12 m of where the map has it.
    for (const q of spots) {
      const near = houses.filter((g) => distanceTo(g.p, q) < 12).sort((g, k) => k.area - g.area);
      if (near.length) near[0].out.hotel = true;
    }
    houses.sort((g, k) => g.s - k.s || (g.id < k.id ? -1 : 1));
    console.log(`chalets ${t.name}: ${houses.length} houses, ${houses.reduce((n, g) => n + g.out.parts.length, 0)} wings, ${houses.filter((g) => g.out.hotel).length} hotels`);
    return { town: t.name, ...(t.style ? { style: t.style } : {}), ...(t.foot ? { foot: t.foot } : {}), houses: houses.map((g) => g.out) };
  });
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const id = process.argv[2];
  if (!TRACKS[id]) throw new Error(`no chalets set for "${id}": ${Object.keys(TRACKS).join(', ')}`);
  const file = path.join(root, `src/routes/real/tracks/${id}.json`);
  const track = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { toXZ } = projection(track.origin.lat, track.origin.lon);
  // The way up only: the track comes back down the same road.
  const line = track.x.map((x, i) => ({ x, z: track.z[i] })).filter((_, i) => track.sec[i] < 2);
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z));
  const { source } = track;
  track.places = { lakes: [], lots: [], ...track.places, chalets: chaletTowns(TRACKS[id], { line, cum, toXZ, root }) };
  if (!source.includes('BD TOPO')) track.source = source.replace('. Road profile:', '. Buildings: IGN BD TOPO (Licence Ouverte 2.0). Road profile:');
  fs.writeFileSync(file, JSON.stringify(track));
}
