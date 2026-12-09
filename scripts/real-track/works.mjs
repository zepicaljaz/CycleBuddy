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
  'tourmalet-luz': ['data/osm/tourmalet-d918.json'],
  'ventoux-bedoin': ['data/osm/ventoux-bedoin.json'],
  'galibier-valloire': ['data/osm/galibier-d902.json'],
  'giau-selva': ['data/osm/giau-sp638.json'],
  'krvavec-cerklje': ['data/osm/krvavec-dvorje.json', 'data/osm/krvavec-grad.json'],
  'gavia-ponte-di-legno': ['data/osm/gavia-ss300.json'],
  'madeleine-la-chambre': ['data/osm/madeleine-d213.json'],
  'tre-cime-misurina': ['data/osm/tre-cime-road.json'],
  'mangart-log-pod-mangartom': ['data/osm/mangart-road.json'],
};

/**
 * Ways OSM tags `tunnel=yes` that are avalanche galleries in the published descriptions.
 * Passo Giau: the road from Selva di Cadore has "29 tornanti e 3 gallerie per la protezione
 * dalle valanghe" (https://it.wikipedia.org/wiki/Passo_Giau); "three short avalanche galleries"
 * (https://pjammcycling.com/climb/276.Passo%20Giau%20South).
 */
const GALLERIES = new Set([66363692, 66363702, 66363704]);

/**
 * Bridges whose height over the valley floor and arch span are published. The 25 m terrain grid
 * smooths a narrow gorge away, so without this the ground under them is far too shallow.
 * Viadukt Predel (2010): "the longest arch (85 m) in the Alps"
 * (https://en.wikipedia.org/wiki/Log_pod_Mangartom); 86 m between the pillars, "overcomes the
 * gorge at a height of 60 meters" (https://www.travel-slovenia.si/location/viaduct-predel).
 */
const BRIDGE_FACTS = new Map([[39858272, { height: 60, span: 85 }]]);

/**
 * Structures OSM does not map, placed by hand (metres along the track's points on the way up),
 * each with the reason. Mangart: a barrier at the saddle parking at the top, just before the
 * climb ends (Domen's request, Dec 2026; OSM has no barrier there).
 */
const EXTRA = {
  'mangart-log-pod-mangartom': [{ kind: 'toll', from: 15240, to: 15240, length: 0, side: -1, off: 0, note: 'Barrier at the top parking (OSM lot at 15,206-15,232 m), placed by hand (not mapped in OSM).' }],
};

/** A way end may sit this far off the built line (corner rounding moves the line a few metres). */
const END_OFF = 15;
/** A toll booth stands beside the road: this far from the centre line at most. */
const BOOTH_OFF = 20;
/** Two pieces of one tunnel or bridge mapped as separate ways, this close, are one structure. */
const JOIN_GAP = 4;

async function overpass(q) {
  let last;
  for (const url of ENDPOINTS) {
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
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }
  throw last;
}

const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));

/** The way up: track points before the first point of section 2 (the turn at the top). */
function upLine(track) {
  const end = track.sec.indexOf(2);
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
      best = { along: line.along[i] + Math.sqrt(l2) * t, d, side: cross >= 0 ? 1 : -1 };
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

const booths = (await tollBooths(process.argv.includes('--fetch'))).elements;
fs.mkdirSync(path.join(ROOT, 'src/routes/real/works'), { recursive: true });

for (const [id, files] of Object.entries(ROADS)) {
  const trackFile = path.join(ROOT, `src/routes/real/tracks/${id}.json`);
  if (!fs.existsSync(trackFile)) continue;
  const track = JSON.parse(fs.readFileSync(trackFile, 'utf8'));
  const { toXZ } = projection(track.origin.lat, track.origin.lon);
  const line = upLine(track);
  const seen = new Set();
  const spans = [];
  for (const f of files) {
    for (const w of read(f).elements) {
      if (w.type !== 'way' || !w.geometry?.length || seen.has(w.id)) continue;
      seen.add(w.id);
      const kind = GALLERIES.has(w.id) ? 'gallery' : kindOf(w.tags ?? {});
      if (!kind) continue;
      const a = toXZ(w.geometry[0]);
      const b = toXZ(w.geometry.at(-1));
      const mid = toXZ(w.geometry[Math.floor(w.geometry.length / 2)]);
      const pa = onLine(line, a.x, a.z);
      const pb = onLine(line, b.x, b.z);
      const pm = onLine(line, mid.x, mid.z);
      // Not on the ride (another street in the file, or the way past the top).
      if (pa.d > END_OFF || pb.d > END_OFF || pm.d > END_OFF) continue;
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
        ...(kind === 'bridge' ? (BRIDGE_FACTS.get(w.id) ?? {}) : {}),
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
