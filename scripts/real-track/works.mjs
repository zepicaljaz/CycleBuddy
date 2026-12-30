// Tunnels, avalanche galleries, bridges and toll booths on the real roads, from OpenStreetMap.
//   node scripts/real-track/works.mjs            (uses the cached toll-booth answers)
//   node scripts/real-track/works.mjs --fetch    (asks Overpass again for toll booths)
// In:  src/routes/real/tracks/<id>.json (road line + origin), the road's OSM file(s) in
//      data/osm/ (the same ones build.mjs reads: tunnel=* and bridge=* are tags on the ways),
//      toll booths (barrier=toll_booth nodes) cached in data/osm/works-tolls.json.
// Out: src/routes/real/works/<id>.json: each structure as metres along the track's own
//      points (from point 0, on the way up), with its OSM id, kind and length. The game
//      marks the road from that file (Route.works); it never fetches anything.
// Re-run after a road's track is rebuilt: the metres come from the track.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projection } from './geo.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

/** Each real road and the OSM files its line was built from (as in build.mjs CONFIGS). */
const ROADS = {
  'vrsic-kranjska-gora': ['data/osm/vrsic-206.json', 'data/osm/vrsic-kranjska-gora.json'],
  'alpe-dhuez-bourg-doisans': ['data/osm/alpe-dhuez-d211.json'],
  'stelvio-prato': ['data/osm/stelvio-ss38.json'],
  'angliru-la-vega': ['data/osm/angliru-la-vega.json'],
  'gamoniteiro-pola-de-lena': ['data/osm/gamoniteiro-road.json'],
  'tourmalet-luz': ['data/osm/tourmalet-d918.json'],
  'ventoux-bedoin': ['data/osm/ventoux-bedoin.json'],
  'galibier-valloire': ['data/osm/galibier-d902.json'],
  'giau-selva': ['data/osm/giau-sp638.json'],
  'krvavec-cerklje': ['data/osm/krvavec-dvorje.json', 'data/osm/krvavec-grad.json'],
  'gavia-ponte-di-legno': ['data/osm/gavia-ss300.json'],
  'mortirolo-mazzo': ['data/osm/mortirolo-road.json'],
  'madeleine-la-chambre': ['data/osm/madeleine-d213.json'],
  'tre-cime-misurina': ['data/osm/tre-cime-road.json'],
  'mangart-log-pod-mangartom': ['data/osm/mangart-road.json'],
  'covadonga-cangas': ['data/osm/covadonga-road.json'],
  'zoncolan-ovaro': ['data/osm/zoncolan-road.json'],
  'sa-calobra': ['data/osm/sa-calobra-road.json'],
  'bonette-jausiers': ['data/osm/bonette-road.json'],
  'loze-brides-les-bains': ['data/osm/loze-road.json'],
  'bola-del-mundo-navacerrada': ['data/osm/bola-del-mundo-road.json'],
  'hautacam-ayros-arbouix': ['data/osm/hautacam-road.json'],
  'monte-grappa-semonzo': ['data/osm/grappa-road.json'],
  'furka-oberwald': ['data/osm/furka-road.json'],
  'los-machucos-bustablado': ['data/osm/los-machucos-road.json'],
  'fedaia-caprile': ['data/osm/fedaia-road.json'],
};

/**
 * Ways OSM tags `tunnel=yes` that are avalanche galleries in the published descriptions.
 * Passo Giau: the road from Selva di Cadore has "29 tornanti e 3 gallerie per la protezione
 * dalle valanghe" (https://it.wikipedia.org/wiki/Passo_Giau); "three short avalanche galleries"
 * (https://pjammcycling.com/climb/276.Passo%20Giau%20South).
 * Passo Fedaia: OSM has the "Galleria Malga Ciapela" as `covered=yes`; street-level photos show a
 * concrete roof on pillars, open to the valley (left going up).
 * 621798230: the short one on the SS50 by Lago di Paneveggio, open to the lake (seen on the road, Dec 2026).
 */
const GALLERIES = new Set([66363692, 66363702, 66363704, 255459636, 621798230]);

/**
 * Bridges whose height over the valley floor and arch span are published. The 25 m terrain grid
 * smooths a narrow gorge away, so without this the ground under them is far too shallow.
 * Viadukt Predel (2010): "the longest arch (85 m) in the Alps"
 * (https://en.wikipedia.org/wiki/Log_pod_Mangartom); 86 m between the pillars, "overcomes the
 * gorge at a height of 60 meters" (https://www.travel-slovenia.si/location/viaduct-predel).
 */
const BRIDGE_FACTS = new Map([
  [39858272, { height: 60, span: 85 }],
]);
/** Bridges with no published height: how deep the ground under the deck is laid, metres (a choice, not a fact). */
const BRIDGE_GULLIES = new Map([
  // The Pišnica bridge at Lake Jasna: the deck over the river's bed in the road's own grid (839.7 m and 827 m), so the water shows.
  [36736447, { gully: 13 }],
]);

/**
 * Ways OSM tags as a tunnel that are not one to drive through, with the reason. The GIV-6701
 * south of Bordils passes 12 m under the railway (Girona-Portbou): a railway bridge over the
 * road, not a bore through a hill (Domen, Dec 2026).
 */
const NOT_TUNNELS = new Map([
  [210883369, 'GIV-6701 under the railway bridge at Bordils'],
  [988885694, 'AS-230 under the Venta de Baños-Gijón railway in Pola de Lena'],
  [93975010, "D 211 at Alpe d'Huez's old village: a covered passage under a square on stilts, not a bore (world/alpeDHuez.ts draws it)"],
  [667742888, 'Ma-2141 on Sa Calobra: OSM tags a tunnel there, but the road is open to the sky'],
]);

/**
 * Short tunnels under a ski piste (or a road) laid over the road, not bored through a mountain:
 * a low bank of earth over the roof and no rock face in front (Domen, Dec 2026: the two on the
 * Pordoi's last kilometre carry the Arabba-side pistes over the SR48).
 */
const UNDERPASSES = new Map([
  [119032704, 'Ski piste over the SR48 below the Passo Pordoi'],
  [468099383, 'Ski piste over the SR48 below the Passo Pordoi'],
]);

/** Bridges the game draws another way, with the reason. */
const NOT_BRIDGES = new Map([
  [1589936769, 'Half-bridge in the stone wall under the Hotel Belvédère: world/belvedere.ts draws that wall'],
  [267078936, 'Loze, 1.0 km: the junction on the slab beside the D 915 underpass; the bridge is the way before it'],
]);

/**
 * Structures OSM does not map, placed by hand (metres along the track's points on the way up),
 * each with the reason. Mangart: a barrier at the saddle parking at the top, just before the
 * climb ends (Domen's request, Dec 2026; OSM has no barrier there). San Pellegrino: the piste down to
 * Moena passes over the road (seen on the road, Dec 2026).
 */
const EXTRA = {
  'vrsic-kranjska-gora': [{ kind: 'toll', from: 1100, to: 1100, length: 0, side: 1, off: 0, barrier: true, note: 'Lift barrier in use since 15 June 2026, placed at 1.10 km from a ride of the real road. OSM node 13449637771 has it about 130 m further up and says its place is still to be determined.' }],
  'mangart-log-pod-mangartom': [{ kind: 'toll', from: 15240, to: 15240, length: 0, side: -1, off: 0, note: 'Barrier at the top parking (OSM lot at 15,206-15,232 m), placed by hand (not mapped in OSM).' }],
  'monte-grappa-semonzo': [{ kind: 'tunnel', from: 10026.2, to: 10053.2, length: 27, osm: [885491635], note: 'Second short tunnel on the shelf: OSM maps the way without a tunnel tag; seen in street-level imagery of June 2025.' }],
  'san-pellegrino-valles': [{ kind: 'tunnel', from: 11120, to: 11142, length: 22, underpass: true, note: 'Ski piste to Moena over the SS346, placed by hand: OSM maps the piste across the road (way 1473407863) but no tunnel.' }],
};

/** A way end may sit this far off the built line (corner rounding moves the line a few metres). */
const END_OFF = 15;
/** A toll booth stands beside the road: this far from the centre line at most. */
const BOOTH_OFF = 20;
/** Two pieces of one tunnel or bridge mapped as separate ways, this close, are one structure. */
const JOIN_GAP = 4;

async function overpass(q) {
  let last;
  // The public mirrors are often busy: four rounds over them, waiting longer each round.
  for (let round = 0; round < 4; round++) for (const url of ENDPOINTS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'cyclebuddy-real-track/1.0' },
          body: 'data=' + encodeURIComponent(q),
          signal: AbortSignal.timeout(120000),
        });
        if (!res.ok) throw new Error(`${url} HTTP ${res.status}`);
        return await res.json();
      } catch (e) {
        last = e;
        console.warn(String(e));
        await new Promise((r) => setTimeout(r, 3000 + 5000 * round));
      }
    }
  }
  throw last;
}

const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));

/**
 * The way up: track points before the first point of section 2 (the turn at the top). Where the ride
 * goes on past the summit to a real loop (`turnAt`), the way out to its turn as well.
 */
function upLine(track) {
  const end = track.turnAt ?? track.sec.indexOf(2);
  const n = end > 1 ? end : track.x.length;
  const along = [0];
  for (let i = 1; i < n; i++) along.push(along[i - 1] + Math.hypot(track.x[i] - track.x[i - 1], track.z[i] - track.z[i - 1]));
  return { x: track.x.slice(0, n), z: track.z.slice(0, n), along };
}

/** Nearest point of the line: metres along it, distance off it, and which side (+1 right of travel). */
function onLine(line, px, pz) {
  let best = { along: 0, d: Infinity, side: 1 };
  for (let i = 0; i + 1 < line.x.length; i++) {
    const ax = line.x[i], az = line.z[i];
    const dx = line.x[i + 1] - ax, dz = line.z[i + 1] - az;
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
    const ex = ax + dx * t - px, ez = az + dz * t - pz;
    const d = Math.hypot(ex, ez);
    if (d < best.d) {
      // Right of travel, with x east and z south: (-dz, dx) is the right-hand normal.
      const cross = (px - ax) * -dz + (pz - az) * dx;
      best = { along: line.along[i] + Math.sqrt(l2) * t, d, side: cross >= 0 ? 1 : -1, i };
    }
  }
  return best;
}

function kindOf(tags) {
  const t = tags.tunnel;
  if (t === 'avalanche_protector') return 'gallery';
  // A passage under a house in a village street is not a tunnel to light or film from inside.
  if (t && t !== 'no' && t !== 'building_passage' && t !== 'culvert') return 'tunnel';
  const b = tags.bridge;
  if (b && b !== 'no') return 'bridge';
  return null;
}

async function tollBooths(fetchNew) {
  const cache = path.join(ROOT, 'data/osm/works-tolls.json');
  if (!fetchNew && fs.existsSync(cache)) return read('data/osm/works-tolls.json');
  const parts = [];
  for (const id of Object.keys(ROADS)) {
    const file = path.join(ROOT, `src/routes/real/tracks/${id}.json`);
    if (!fs.existsSync(file)) continue;
    const t = JSON.parse(fs.readFileSync(file, 'utf8'));
    const { toLL } = projection(t.origin.lat, t.origin.lon);
    let s = 90, n = -90, w = 180, e = -180;
    for (let i = 0; i < t.x.length; i += 10) {
      const p = toLL(t.x[i], t.z[i]);
      s = Math.min(s, p.lat); n = Math.max(n, p.lat); w = Math.min(w, p.lon); e = Math.max(e, p.lon);
    }
    parts.push(`node["barrier"="toll_booth"](${s - 0.002},${w - 0.003},${n + 0.002},${e + 0.003});`);
  }
  const answer = await overpass(`[out:json][timeout:120];(${parts.join('')});out;`);
  const out = { source: '© OpenStreetMap contributors (ODbL). Overpass, barrier=toll_booth near each real road.', fetched: new Date().toISOString().slice(0, 10), elements: answer.elements };
  fs.writeFileSync(cache, JSON.stringify(out));
  return out;
}

/**
 * Real routes (list A, src/routes/real/routes/<id>.json, built by build-loop.mjs): their line
 * comes from BRouter, which gives no bridge or tunnel tags, so the ways tagged bridge or tunnel
 * within 20 m of the line are fetched once from Overpass into data/osm/route-<id>-works.json.
 */
async function routeWorks(id, track, fetchNew) {
  const rel = `data/osm/route-${id}-works.json`;
  const file = path.join(ROOT, rel);
  if (fetchNew || !fs.existsSync(file)) {
    const { toLL } = projection(track.origin.lat, track.origin.lon);
    const pts = [];
    for (let i = 0; i < track.x.length; i += 8) { const p = toLL(track.x[i], track.z[i]); pts.push(`${p.lat.toFixed(6)},${p.lon.toFixed(6)}`); }
    const answer = await overpass(`[out:json][timeout:180];(way(around:20,${pts.join(',')})[highway][bridge];way(around:20,${pts.join(',')})[highway][tunnel];);out tags geom;`);
    fs.writeFileSync(file, JSON.stringify({ source: '© OpenStreetMap contributors (ODbL). Overpass, ways tagged bridge or tunnel near the route.', fetched: new Date().toISOString().slice(0, 10), elements: answer.elements }));
  }
  return [rel];
}
const CARRIAGEWAY = /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street)(_link)?$/;
/** True when the way runs the same way as the line around its middle (|cos| of at least 0.9). */
function alongLine(line, g, i) {
  if (g.length < 2 || i == null) return true;
  const ux = g.at(-1).x - g[0].x, uz = g.at(-1).z - g[0].z;
  const a = Math.max(0, i - 5), b = Math.min(line.x.length - 1, i + 6);
  const vx = line.x[b] - line.x[a], vz = line.z[b] - line.z[a];
  return Math.abs(ux * vx + uz * vz) / (Math.hypot(ux, uz) * Math.hypot(vx, vz) || 1) >= 0.9;
}
const ROUTE_DIR = path.join(ROOT, 'src/routes/real/routes');
const ROUTE_IDS = fs.existsSync(ROUTE_DIR) ? fs.readdirSync(ROUTE_DIR).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)) : [];
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));

const booths = (await tollBooths(process.argv.includes('--fetch'))).elements;
fs.mkdirSync(path.join(ROOT, 'src/routes/real/works'), { recursive: true });

for (const [id, roadFiles] of [...Object.entries(ROADS), ...ROUTE_IDS.map((r) => [r, null])]) {
  if (only.length && !only.includes(id)) continue;
  const isRoute = roadFiles === null;
  const trackFile = path.join(ROOT, isRoute ? `src/routes/real/routes/${id}.json` : `src/routes/real/tracks/${id}.json`);
  if (!fs.existsSync(trackFile)) continue;
  const read1 = JSON.parse(fs.readFileSync(trackFile, 'utf8'));
  const track = isRoute ? read1.track : read1;
  const files = isRoute ? await routeWorks(id, track, process.argv.includes('--fetch')) : roadFiles;
  const { toXZ } = projection(track.origin.lat, track.origin.lon);
  // A route is a loop ridden one way: the whole line. A climb's track: the way up.
  const line = isRoute ? upLine({ ...track, sec: track.sec.map(() => 0) }) : upLine(track);
  const seen = new Set();
  const spans = [];
  for (const f of files) {
    for (const w of read(f).elements) {
      if (w.type !== 'way' || !w.geometry?.length || seen.has(w.id)) continue;
      seen.add(w.id);
      const kind = GALLERIES.has(w.id) ? 'gallery' : kindOf(w.tags ?? {});
      if (!kind || (kind === 'tunnel' && NOT_TUNNELS.has(w.id)) || (kind === 'bridge' && NOT_BRIDGES.has(w.id))) continue;
      // A route's file holds every bridge or tunnel within 20 m: only a road for cars is the
      // route's own (not a footway, path, track, cycle path or car park beside or under it).
      if (isRoute && !CARRIAGEWAY.test(w.tags?.highway ?? '')) continue;
      const a = toXZ(w.geometry[0]);
      const b = toXZ(w.geometry.at(-1));
      const mid = toXZ(w.geometry[Math.floor(w.geometry.length / 2)]);
      const pa = onLine(line, a.x, a.z);
      const pb = onLine(line, b.x, b.z);
      const pm = onLine(line, mid.x, mid.z);
      // Not on the ride (another street in the file, or the way past the top).
      if (pa.d > END_OFF || pb.d > END_OFF || pm.d > END_OFF) continue;
      // A route's structure runs along it: a short street crossing over or under has both ends
      // near the line too.
      if (isRoute && !alongLine(line, w.geometry.map((g) => toXZ(g)), pm.i)) continue;
      const from = Math.min(pa.along, pb.along);
      const to = Math.max(pa.along, pb.along);
      if (to - from < 2) continue;
      const tags = w.tags ?? {};
      spans.push({
        kind,
        from,
        to,
        osm: [w.id],
        ...(tags.name || tags['bridge:name'] || tags['tunnel:name'] ? { name: tags['bridge:name'] || tags['tunnel:name'] || tags.name } : {}),
        ...(kind === 'bridge' && tags['bridge:structure'] ? { structure: tags['bridge:structure'] } : {}),
        ...(kind === 'bridge' ? { ...BRIDGE_FACTS.get(w.id), ...BRIDGE_GULLIES.get(w.id) } : {}),
        ...(kind === 'tunnel' && UNDERPASSES.has(w.id) ? { underpass: true, note: UNDERPASSES.get(w.id) } : {}),
      });
    }
  }
  spans.sort((p, q) => p.from - q.from);
  // One tunnel or bridge drawn as two ways is one structure.
  const merged = [];
  for (const s of spans) {
    const last = merged.at(-1);
    if (last && last.kind === s.kind && s.from - last.to < JOIN_GAP) {
      last.to = Math.max(last.to, s.to);
      last.osm.push(...s.osm);
      if (!last.name && s.name) last.name = s.name;
      if (!last.structure && s.structure) last.structure = s.structure;
      if (s.height && !last.height) Object.assign(last, { height: s.height, span: s.span });
    } else merged.push({ ...s, osm: [...s.osm] });
  }
  const works = merged.map((s) => ({ ...s, from: Math.round(s.from * 10) / 10, to: Math.round(s.to * 10) / 10, length: Math.round(s.to - s.from) }));
  for (const n of booths) {
    const p = toXZ(n);
    const at = onLine(line, p.x, p.z);
    if (at.d > BOOTH_OFF) continue;
    works.push({ kind: 'toll', from: Math.round(at.along * 10) / 10, to: Math.round(at.along * 10) / 10, length: 0, osm: [n.id], side: at.side, off: Math.round(at.d * 10) / 10 });
  }
  works.push(...(EXTRA[id] ?? []));
  works.sort((p, q) => p.from - q.from);
  const out = path.join(ROOT, `src/routes/real/works/${id}.json`);
  if (!works.length) {
    if (fs.existsSync(out)) fs.unlinkSync(out);
    console.log(`${id}: none`);
    continue;
  }
  fs.writeFileSync(out, JSON.stringify({ source: 'Tunnels, galleries, bridges and toll booths © OpenStreetMap contributors (ODbL).', works }, null, 1) + '\n');
  const sum = (k) => works.filter((w) => w.kind === k).length;
  console.log(`${id}: ${sum('tunnel')} tunnels, ${sum('gallery')} galleries, ${sum('bridge')} bridges, ${sum('toll')} toll booths`);
  for (const w of works) if (w.kind !== 'bridge' || w.length >= 40) console.log(`   ${w.kind} ${w.length} m at ${(w.from / 1000).toFixed(2)} km ${w.name ?? ''} ${w.structure ?? ''}`);
}
