// Real towns on the real roads: how many buildings each one has, where it begins and
// ends along the road, and where along the street they stand.
//   node scripts/real-track/buildings.mjs            (uses the cached Overpass answers)
//   node scripts/real-track/buildings.mjs --fetch    (asks Overpass again)
//   node scripts/real-track/buildings.mjs <id> ...   (only these roads)
// In:  src/routes/real/tracks/<id>.json (road line, origin, towns), Overpass answers
//      cached in data/osm/buildings-<id>.json (© OpenStreetMap contributors, ODbL):
//      the centre and building=* value of every mapped building near each town.
// Out: src/routes/real/towns/<id>.json, one entry per town on that road: the street's
//      real extent (fromM/toM, metres from the valley end like the track's own towns),
//      how many buildings OpenStreetMap has there, and the street-front and back-row
//      houses as positions along the road. The game builds from that file and never
//      fetches anything. Re-run (without --fetch) after a road's track is rebuilt: the
//      positions are measured on the track's line.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projection } from './geo.mjs';
import { ROUTES } from './routes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

/** Street front: a building whose centre is this close to the road's centre line. */
export const FRONT_M = 60;
/** Back row: further than the front, up to this. Beyond it a house is not on this street. */
export const BACK_M = 150;
/** A gap this long between street-front houses ends a village. */
const GAP_M = 80;
/** Street-front houses per 100 m below which a village's end is a lone farm, not the street. */
const TAIL_MIN = 4;
/** How far past the configured ends to look for the real ones. */
const SEARCH_M = 600;
/**
 * Small outbuildings OpenStreetMap maps one by one: garages, sheds, carports, roofs,
 * kiosks. Counted, but not built as houses (the game draws a yard, not every shed).
 */
const MINOR = new Set([
  'garage', 'garages', 'shed', 'roof', 'carport', 'hut', 'kiosk', 'service', 'transformer_tower',
  'container', 'cabin', 'shelter', 'toilets', 'bunker', 'ruins', 'construction', 'greenhouse', 'storage_tank',
  // Sheds of an industrial estate are not houses (Celrà's polígon on the plain road).
  'industrial', 'warehouse', 'manufacture',
]);

async function overpass(q) {
  let last;
  // Public mirrors are often busy: go round them a few times, waiting longer each round.
  for (let round = 0; round < 4; round++) for (const url of ENDPOINTS) {
    for (let attempt = 0; attempt < 1; attempt++) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'cyclebuddy-track-builder' },
          body: 'data=' + encodeURIComponent(q),
          signal: AbortSignal.timeout(120000),
        });
        if (!res.ok) throw new Error(`${url} HTTP ${res.status}`);
        return await res.json();
      } catch (e) {
        last = e;
        console.warn(String(e).slice(0, 120));
        await new Promise((r) => setTimeout(r, 4000 + round * 6000));
      }
    }
  }
  throw last;
}

/** The way up: track points from the valley end to just past the published climb, with distances. */
function upLine(track) {
  // A real route (a loop ridden one way) uses its whole line.
  const upTo = track.loop ? Infinity : track.sections[0] + track.sections[1] + 30;
  const xs = [];
  const zs = [];
  const cum = [];
  let s = 0;
  for (let i = 0; i < track.x.length; i++) {
    if (i) s += Math.hypot(track.x[i] - track.x[i - 1], track.z[i] - track.z[i - 1]);
    if (s > upTo) break;
    xs.push(track.x[i]);
    zs.push(track.z[i]);
    cum.push(s);
  }
  return { xs, zs, cum };
}

/**
 * Where (x, z) sits on the road: metres along it, distance from the centre line, and
 * side (+1 right of the direction of travel, -1 left; z grows south). Null when the
 * point lies beyond either end of the line.
 */
function project(line, x, z) {
  const { xs, zs, cum } = line;
  let best = null;
  for (let i = 1; i < xs.length; i++) {
    const ax = xs[i - 1], az = zs[i - 1];
    const dx = xs[i] - ax, dz = zs[i] - az;
    const len2 = dx * dx + dz * dz || 1;
    let t = ((x - ax) * dx + (z - az) * dz) / len2;
    const before = t < 0 && i === 1;
    const after = t > 1 && i === xs.length - 1;
    t = Math.max(0, Math.min(1, t));
    const px = ax + dx * t, pz = az + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (!best || d < best.d) {
      // Cross product: positive is to the right when travelling along +s (x east, z south).
      const cross = dx * (z - az) - dz * (x - ax);
      best = { s: cum[i - 1] + t * (cum[i] - cum[i - 1]), d, side: cross > 0 ? 1 : -1, beyond: before || after };
    }
  }
  return best && !best.beyond ? best : null;
}

/** A town's name in the cache; a second part of it (routes.mjs `part`, `span`) has its own entry. */
const keyOf = (t) => (t.part ? `${t.name} (${t.part})` : t.name);
const settings = (id, town) => ROUTES[id]?.towns?.find((t) => keyOf(t) === keyOf(town));

const r1 = (v) => Math.round(v * 10) / 10;

/**
 * Street-front houses OpenStreetMap does not map, added by choice (Domen's brother, 2026-12-22:
 * Gamoniteiro's two hamlets read as empty road): [metres from the town's middle, side].
 */
const ADDED = {
  'gamoniteiro-pola-de-lena': {
    'Palaciós': [[-110, 1], [-75, -1], [-40, 1], [15, -1], [55, 1], [95, 1]],
    'Piedracea': [[-90, -1], [-50, 1], [-15, -1], [30, 1], [70, -1]],
  },
  // Out to the roundabout Predazzo is a few big buildings on the map, each one house in the game:
  // the gaps between them filled (Domen's brother, 2026-12-25: "add buildings up to 0.95 km").
  'san-pellegrino-valles': {
    'Predazzo (north)': [[251, 1], [255, -1], [288, -1], [330, -1], [332, 1], [350, 1], [368, -1], [387, 1], [398, -1], [462, 1]],
  },
};

/**
 * Where a town's church really stands, [lat, lon] of the OpenStreetMap building. Without one the
 * game puts a church near the middle of a bigger village, wherever it fits.
 */
const CHURCHES = {
  'loze-brides-les-bains': {
    'Brides-les-Bains': [45.4530283, 6.5662076], // Saint-Étienne, way 38093982
    'Les Allues': [45.431526, 6.5567359], // Saint-Martin, way 186037676
    'Méribel': [45.4005406, 6.5649766], // Notre-Dame-des-Neiges, way 181247510
  },
};

/**
 * Villages with REAL_VILLAGE street-front houses or more that are still farms and houses strung
 * along a country road, seen on street-level imagery: no pavement, lights or blocks of flats.
 */
const RURAL = { 'hautacam-ayros-arbouix': ['Arbouix', 'Artalens'] };
/** Where a village begins further down the road than its dense street does: metres, asked for after riding it. */
const STARTS = {
  'bola-del-mundo-navacerrada': { 'Puerto de Navacerrada': 8300 },
};
/**
 * Fewer houses than the map has, asked for after riding the road: the map counts every building
 * within 60 m, and one a street away drawn at the roadside reads as a full street (la Bonette,
 * 25 Dec 2026, checked against the IGN aerial photo and Panoramax street photos).
 * `thin`: between `from` and `to` (metres along the road) houses on one side stand at least `gap`
 * metres apart. `toM`: the village ends there. `only`: these houses and no others, [metres, side].
 */
const FEWER = {
  'bonette-jausiers': {
    Jausiers: { thin: [{ from: 290, to: 910, gap: 60 }] },
    Lans: { toM: 4240, thin: [{ from: 3700, to: 4240, gap: 45 }] },
    'La Chalannette': { only: [[5730, 1], [5925, 1], [5962, 1]] },
  },
};
const fetchAgain = process.argv.includes('--fetch');
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const trackDir = path.join(ROOT, 'src/routes/real/tracks');
// Real routes (src/routes/real/routes/<id>.json, list A) have real towns too: the track is in
// the file's `track`, the towns (metres along the loop) beside it.
const routeDir = path.join(ROOT, 'src/routes/real/routes');
const ids = [
  ...fs.readdirSync(trackDir).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), path.join(trackDir, f)]),
  ...(fs.existsSync(routeDir) ? fs.readdirSync(routeDir).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), path.join(routeDir, f)]) : []),
];
const outDir = path.join(ROOT, 'src/routes/real/towns');
fs.mkdirSync(outDir, { recursive: true });

for (const [id, file] of ids) {
  if (only.length && !only.includes(id)) continue;
  const read = JSON.parse(fs.readFileSync(file, 'utf8'));
  const track = read.track ?? read;
  const towns = read.track ? read.towns : track.towns ?? (track.town ? [track.town] : []);
  const out = path.join(outDir, `${id}.json`);
  if (!towns.length) {
    if (fs.existsSync(out)) fs.rmSync(out);
    console.log(`${id}: no towns on this road`);
    continue;
  }
  const { toXZ, toLL } = projection(track.origin.lat, track.origin.lon);
  const line = upLine(track);
  // A Spanish road whose villages OpenStreetMap has not mapped: every building from the land
  // registry instead (catastro.mjs). Ruins and plots under 20 m² are not houses.
  const registry = path.join(ROOT, `data/catastro/${id}.json`);
  const fromRegistry = fs.existsSync(registry);
  const registered = () => JSON.parse(fs.readFileSync(registry, 'utf8')).buildings.map((b) => {
    const p = b.outline.map(([lat, lon]) => toXZ({ lat, lon }));
    let area = 0;
    for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; area += p[i].x * q.z - q.x * p[i].z; }
    const mean = (k) => b.outline.reduce((a, q) => a + q[k], 0) / b.outline.length;
    return [+mean(0).toFixed(6), +mean(1).toFixed(6), b.condition === 'ruin' ? 'ruins' : Math.abs(area) < 40 ? 'shed' : 'yes'];
  });
  const cache = path.join(ROOT, `data/osm/buildings-${id}.json`);
  // A town added since the last fetch is fetched on its own; --fetch asks again for all.
  const cached = fromRegistry ? { towns: Object.fromEntries(towns.map((t) => [keyOf(t), { buildings: registered() }])) } : !fetchAgain && fs.existsSync(cache) ? JSON.parse(fs.readFileSync(cache, 'utf8')) : null;
  const missing = cached ? towns.filter((t) => !cached.towns[keyOf(t)]) : towns;
  if (missing.length) {
    const raw = cached ?? { source: 'Buildings © OpenStreetMap contributors (ODbL), via Overpass. Centre and building=* value; only those within ' + BACK_M + ' m of the road.', towns: {} };
    // A route with every building within 75 m of the road already cached (homes.mjs) needs no new question.
    const homes = path.join(ROOT, `data/osm/homes-${id}.json`);
    const near = fs.existsSync(homes) ? JSON.parse(fs.readFileSync(homes, 'utf8')).buildings.filter((b) => b.ring) : [];
    for (const town of missing) {
      if (near.length) {
        const list = near.flatMap((b) => {
          const mean = (k) => b.ring.filter((_, i) => i % 2 === k).reduce((p, q) => p + q, 0) / (b.ring.length / 2);
          const at = project(line, ...Object.values(toXZ({ lat: mean(0), lon: mean(1) })));
          return at && at.s > town.fromM - SEARCH_M && at.s < town.toM + SEARCH_M ? [[+mean(0).toFixed(6), +mean(1).toFixed(6), b.kind ?? 'yes']] : [];
        });
        raw.towns[keyOf(town)] = { query: `from homes-${id}.json`, buildings: list };
        console.log(`${id} ${town.name}: ${list.length} from the homes cache`);
        continue;
      }
      // Box around the stretch of road the town could cover, plus the back row.
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      line.cum.forEach((s, i) => {
        if (s < town.fromM - SEARCH_M || s > town.toM + SEARCH_M) return;
        x0 = Math.min(x0, line.xs[i]); x1 = Math.max(x1, line.xs[i]);
        z0 = Math.min(z0, line.zs[i]); z1 = Math.max(z1, line.zs[i]);
      });
      const pad = BACK_M + 20;
      const a = toLL(x0 - pad, z1 + pad);
      const b = toLL(x1 + pad, z0 - pad);
      const bb = `${a.lat.toFixed(5)},${a.lon.toFixed(5)},${b.lat.toFixed(5)},${b.lon.toFixed(5)}`;
      const q = `[out:json][timeout:90];(way["building"](${bb});relation["building"](${bb}););out center;`;
      const json = await overpass(q);
      const list = [];
      for (const el of json.elements) {
        const c = el.center ?? el;
        if (c.lat == null) continue;
        const p = toXZ({ lat: c.lat, lon: c.lon });
        const at = project(line, p.x, p.z);
        if (!at || at.d > BACK_M) continue;
        list.push([+c.lat.toFixed(6), +c.lon.toFixed(6), el.tags?.building ?? 'yes']);
      }
      raw.towns[keyOf(town)] = { query: q, timestamp: json.osm3s?.timestamp_osm_base, buildings: list };
      console.log(`${id} ${town.name}: fetched ${json.elements.length}, kept ${list.length} within ${BACK_M} m`);
      await new Promise((r) => setTimeout(r, 2000));
    }
    fs.writeFileSync(cache, JSON.stringify(raw) + '\n');
  }
  const raw = fromRegistry ? cached : JSON.parse(fs.readFileSync(cache, 'utf8'));
  const result = { source: fromRegistry ? `Buildings © Dirección General del Catastro (Spain); outlines in data/catastro/${id}.json.` : 'Buildings © OpenStreetMap contributors (ODbL); raw answers in data/osm/buildings-' + id + '.json.', towns: [] };
  const taken = new Set();
  const sorted = [...towns].sort((p, q) => p.fromM - q.fromM);
  for (const town of towns) {
    const got = raw.towns[keyOf(town)];
    // A real route's town may keep only the houses nearest the road (routes.mjs `reach`, metres):
    // Celrà's back streets and warehouses, Bordils' few houses by the plain road.
    const reach = settings(id, town)?.reach ?? BACK_M;
    const frontM = Math.min(FRONT_M, reach);
    // Never reach into the next village: stop halfway to its configured street.
    const k = sorted.indexOf(town);
    const lo = k > 0 ? (sorted[k - 1].toM + town.fromM) / 2 : -Infinity;
    const hi = k < sorted.length - 1 ? (town.toM + sorted[k + 1].fromM) / 2 : Infinity;
    if (!got) throw new Error(`${id}: no cached buildings for ${keyOf(town)}; run with --fetch`);
    const all = [];
    for (const [lat, lon, kind] of got.buildings) {
      const key = `${lat},${lon}`;
      const p = toXZ({ lat, lon });
      const at = project(line, p.x, p.z);
      if (!at || at.d > reach) continue;
      all.push({ ...at, kind, key, minor: MINOR.has(kind) });
    }
    // The real street: clusters of street-front houses, split where they stop for GAP_M,
    // keeping every cluster that reaches the configured span (or the nearest one).
    const front = all.filter((b) => b.d <= frontM && b.s >= Math.max(lo, town.fromM - SEARCH_M) && b.s <= Math.min(hi, town.toM + SEARCH_M)).sort((p, q) => p.s - q.s);
    const clusters = [];
    for (const b of front) {
      const c = clusters.at(-1);
      if (c && b.s - c.s1 <= GAP_M) {
        c.s1 = b.s;
        c.n++;
      } else clusters.push({ s0: b.s, s1: b.s, n: 1 });
    }
    const big = clusters.filter((c) => c.n >= 2);
    let keep = big.filter((c) => c.s1 >= town.fromM - 50 && c.s0 <= town.toM + 50);
    if (!keep.length && big.length) {
      const mid = (town.fromM + town.toM) / 2;
      keep = [big.reduce((p, q) => (Math.abs((q.s0 + q.s1) / 2 - mid) < Math.abs((p.s0 + p.s1) / 2 - mid) ? q : p))];
    }
    let fromM = town.fromM;
    let toM = town.toM;
    if (keep.length) {
      // A bigger village frays out into lone farms: trim each end to where at least
      // TAIL_MIN street-front houses stand within the next 100 m. Hamlets keep every house.
      const street = front.filter((b) => b.s >= keep[0].s0 && b.s <= keep.at(-1).s1);
      let a = 0;
      let z = street.length - 1;
      if (street.length >= 20) {
        const within = (i, dir) => street.filter((b) => (b.s - street[i].s) * dir >= 0 && (b.s - street[i].s) * dir <= 100).length;
        while (a < z && within(a, 1) < TAIL_MIN) a++;
        while (z > a && within(z, -1) < TAIL_MIN) z--;
      }
      fromM = Math.max(0, Math.round(street[a].s - 10));
      toM = Math.round(street[z].s + 10);
    }
    fromM = Math.min(fromM, STARTS[id]?.[town.name] ?? fromM);
    // Set metres (`span`): the whole stretch, however thinly built its end is.
    if (settings(id, town)?.span) [fromM, toM] = [town.fromM, town.toM];
    // A set end (routes.mjs `until`, [lon, lat]): no house past that point of the road.
    const until = settings(id, town)?.until;
    let last = Infinity;
    if (until) {
      const q = toXZ({ lat: until[1], lon: until[0] });
      last = project(line, q.x, q.z).s;
      toM = Math.min(toM, Math.round(last));
    }
    const inTown = all.filter((b) => b.s >= fromM - 20 && b.s <= Math.min(last, toM + 20) && !taken.has(b.key));
    for (const b of inTown) taken.add(b.key);
    const mid = (fromM + toM) / 2;
    const houses = inTown.filter((b) => !b.minor);
    const entry = {
      name: town.name,
      ...(town.part ? { part: town.part } : {}),
      fromM,
      toM,
      configured: [town.fromM, town.toM],
      osm: { all: inTown.length, houses: houses.length, front: houses.filter((b) => b.d <= frontM).length },
      // [metres from the street's middle, side] for houses on the street front, and
      // [metres from the middle, signed distance from the centre line] for the back row.
      front: [...houses.filter((b) => b.d <= frontM).map((b) => [r1(b.s - mid), b.side]), ...(ADDED[id]?.[keyOf(town)] ?? [])].sort((p, q) => p[0] - q[0]),
      // How many of the front ones are added, not mapped.
      ...(ADDED[id]?.[keyOf(town)] ? { added: ADDED[id][keyOf(town)].length } : {}),
      ...(RURAL[id]?.includes(town.name) ? { rural: true } : {}),
      back: houses.filter((b) => b.d > frontM).sort((p, q) => p.s - q.s).map((b) => [r1(b.s - mid), r1(b.side * b.d)]),
    };
    const fewer = FEWER[id]?.[town.name];
    if (fewer) {
      // Middles move with the ends: positions are measured from the new one.
      const end = Math.min(entry.toM, fewer.toM ?? Infinity), shift = (entry.toM - end) / 2;
      const last = {};
      const pick = (row) => (h) => {
        const s = h[0] + mid, side = Math.sign(h[1]);
        if (fewer.only || s > end) return false;
        const t = fewer.thin?.find((q) => s >= q.from && s <= q.to);
        if (!t) return true;
        const k = `${row}${side}`;
        if (s - (last[k] ?? -Infinity) < t.gap) return false;
        last[k] = s;
        return true;
      };
      entry.toM = end;
      entry.front = (fewer.only ? fewer.only.map(([s, side]) => [s - mid, side]) : entry.front.filter(pick('f'))).map(([m, side]) => [r1(m + shift), side]);
      entry.back = entry.back.filter(pick('b')).map(([m, d]) => [r1(m + shift), d]);
      entry.fewer = true;
    }
    const church = CHURCHES[id]?.[town.name];
    if (church) {
      const p = toXZ({ lat: church[0], lon: church[1] });
      const at = project(line, p.x, p.z);
      if (at) entry.church = [r1(at.s - mid), at.side];
    }
    result.towns.push(entry);
    console.log(
      `${id} ${town.name}: configured ${town.fromM}–${town.toM} m, real street ${fromM}–${toM} m; OSM ${entry.osm.all} buildings (${entry.osm.houses} houses, ${entry.osm.front} on the street front)`,
    );
  }
  fs.writeFileSync(out, JSON.stringify(result) + '\n');
}
