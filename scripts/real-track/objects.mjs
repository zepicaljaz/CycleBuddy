// The countryside objects that really stand beside each real road, from OpenStreetMap:
// power lines on lattice towers, railways, wind turbines, ski lifts, vineyards, farmland, hayracks
// (kozolci, `building=hayrack`) and the speed limits signed on the ridden road itself.
//   node scripts/real-track/objects.mjs [id ...]           (uses the cached Overpass answers)
//   node scripts/real-track/objects.mjs --fetch [id ...]   (asks Overpass again)
//   node scripts/real-track/objects.mjs --lifts <id ...>   (asks again for the ski lifts only; the rest of the cache stays)
// In:  src/routes/real/tracks/<id>.json (real climbs) and src/routes/real/routes/<id>.json (real
//      routes): the road line and its origin. Overpass answers cached in data/osm/objects-<id>.json
//      (© OpenStreetMap contributors, ODbL).
// Out: src/routes/real/objects/<id>.json in the road's own frame (same projection as build.mjs).
//      The game places from that file and never fetches anything. Nothing is added that OSM does
//      not map: a road with no power line in OSM gets no pylon. Rules: docs/WORLD_OBJECTS.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROUTES } from './routes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

// Public Overpass instances; the first that answers wins. A generic User-Agent, nothing personal.
const ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

/** How far from the road each kind is kept (metres). Far enough to be seen, near enough to matter. */
const REACH = {
  power: 2200,
  rail: 2500,
  wind: 6000,
  lift: 2200,
  vineyard: 500,
  farmland: 260,
  hayrack: 300,
};

/**
 * Medium-voltage lines on single poles (`power=minor_line`), picked by way id after a ride, with
 * the file of those ways and their nodes. A road listed here gets these lines and none of the big
 * lattice ones (Loze, 25 Dec 2026: only the line over the first hairpins is seen from the road).
 */
const POLE_LINES = {
  'loze-brides-les-bains': { file: 'data/osm/loze-lines.json', ways: [533230694, 533254950, 1014041349] },
};

async function overpass(q) {
  let last;
  // Public servers are often busy: go round them a few times, waiting longer each round.
  for (let round = 0; round < 5; round++) {
    for (const url of ENDPOINTS) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'cyclebuddy-real-track/1.0' },
          body: 'data=' + encodeURIComponent(q),
          signal: AbortSignal.timeout(180000),
        });
        if (!res.ok) throw new Error(`${url} HTTP ${res.status}`);
        const text = await res.text();
        if (!text.startsWith('{')) throw new Error(`${url}: not JSON (${text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(180, 520)})`);
        const json = JSON.parse(text);
        if (json.remark && /error|timeout/i.test(json.remark)) throw new Error(`${url}: ${json.remark}`);
        return json;
      } catch (e) {
        last = e;
        console.warn(String(e).slice(0, 200));
        await new Promise((r) => setTimeout(r, 3000 + round * 15000));
      }
    }
  }
  throw last;
}

function roads() {
  const out = [];
  // A real climb's country is in climbs.json (the real routes carry their own).
  const climbs = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/routes/real/climbs.json'), 'utf8'));
  const countryOf = new Map(climbs.map((c) => [c.id, c.country ?? null]));
  for (const f of fs.readdirSync(path.join(ROOT, 'src/routes/real/tracks'))) {
    if (!f.endsWith('.json')) continue;
    const t = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/routes/real/tracks', f), 'utf8'));
    out.push({ id: f.slice(0, -5), kind: 'track', track: t, country: countryOf.get(f.slice(0, -5)) ?? null });
  }
  for (const f of fs.readdirSync(path.join(ROOT, 'src/routes/real/routes'))) {
    if (!f.endsWith('.json')) continue;
    const r = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/routes/real/routes', f), 'utf8'));
    out.push({ id: f.slice(0, -5), kind: 'route', track: r.track, country: r.country });
  }
  return out;
}

/** Road points about `step` metres apart, each kept only once (a climb's way down lies on its way up). */
function thin(track, step) {
  const pts = [];
  let last = null;
  for (let i = 0; i < track.x.length; i++) {
    const p = { x: track.x[i], z: track.z[i] };
    if (last && Math.hypot(p.x - last.x, p.z - last.z) < step) continue;
    last = p;
    if (pts.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < step * 0.8)) continue;
    pts.push(p);
  }
  return pts;
}

/** Overpass `around` over a line of points: split where consecutive kept points jump (two legs). */
function aroundLines(pts, step, toLL) {
  const lines = [];
  let cur = [];
  for (const p of pts) {
    const prev = cur[cur.length - 1];
    if (prev && Math.hypot(prev.x - p.x, prev.z - p.z) > step * 2.5) {
      lines.push(cur);
      cur = [];
    }
    cur.push(p);
  }
  if (cur.length) lines.push(cur);
  return lines.map((l) => (l.length === 1 ? [l[0], l[0]] : l)).map((l) => l.map((p) => {
    const g = toLL(p.x, p.z);
    return `${g.lat.toFixed(5)},${g.lon.toFixed(5)}`;
  }).join(','));
}

/** Distance from (x, z) to the road (its kept points), metres. */
function roadDistance(pts, x, z) {
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const l2 = dx * dx + dz * dz;
    if (l2 > 400 * 400) continue;
    const t = l2 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)) : 0;
    best = Math.min(best, Math.hypot(a.x + dx * t - x, a.z + dz * t - z));
  }
  for (const p of pts) best = Math.min(best, Math.hypot(p.x - x, p.z - z));
  return best;
}

/** Minimum-area rectangle round an outline: long side, short side and the long side's angle. */
function outline(pts) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const ang = Math.atan2(b.z - a.z, b.x - a.x);
    const c = Math.cos(ang);
    const sn = Math.sin(ang);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const p of pts) {
      const u = p.x * c + p.z * sn;
      const v = -p.x * sn + p.z * c;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, l: u1 - u0, w: v1 - v0, ang, u: (u0 + u1) / 2, v: (v0 + v1) / 2 };
  }
  let { l, w, ang } = best;
  const c = Math.cos(best.ang);
  const sn = Math.sin(best.ang);
  const cx = best.u * c - best.v * sn;
  const cz = best.u * sn + best.v * c;
  if (w > l) {
    [l, w] = [w, l];
    ang += Math.PI / 2;
  }
  ang = Math.atan2(Math.sin(ang * 2), Math.cos(ang * 2)) / 2;
  return { x: r1(cx), z: r1(cz), length: r1(l), width: r1(w), angle: Math.round(ang * 1000) / 1000 };
}

const r1 = (v) => Math.round(v * 10) / 10;

/** km/h from an OSM maxspeed value, or null. Implicit country values are the national limits. */
function kmh(v) {
  if (!v) return null;
  const s = String(v).trim();
  const mph = /mph/.test(s);
  const n = parseFloat(s);
  if (Number.isFinite(n)) return { value: Math.round(n), unit: mph ? 'mph' : 'kmh' };
  const implicit = {
    'IT:urban': 50, 'IT:rural': 90, 'FR:urban': 50, 'FR:rural': 80, 'SI:urban': 50, 'SI:rural': 90,
    'ES:urban': 50, 'ES:rural': 90, 'AT:urban': 50, 'AT:rural': 100, 'CH:urban': 50, 'CH:rural': 80,
    'NL:urban': 50, 'NL:rural': 80, 'BE-VLG:urban': 50, 'BE-WAL:urban': 50, 'BE-WAL:rural': 90, 'BE-VLG:rural': 70,
    'DE:urban': 50, 'DE:rural': 100, 'GB:nsl_single': 60, 'GB:urban': 30, 'GB:nsl_restricted': 30, 'IT:zone30': 30, 'FR:zone30': 30,
  };
  if (implicit[s] !== undefined) return { value: implicit[s], unit: s.startsWith('GB:') ? 'mph' : 'kmh', implicit: true };
  return null;
}

/** Joins ways that share end nodes into longer chains (railways, power lines). */
function chains(ways) {
  const list = ways.map((w) => ({ ...w, nodes: w.nodes.slice(), pts: w.pts.slice() }));
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < list.length; i++) {
      for (let j = 0; j < list.length; j++) {
        if (i === j) continue;
        const a = list[i];
        const b = list[j];
        const aEnd = a.nodes[a.nodes.length - 1];
        let add = null;
        if (aEnd === b.nodes[0]) add = { nodes: b.nodes, pts: b.pts };
        else if (aEnd === b.nodes[b.nodes.length - 1]) add = { nodes: b.nodes.slice().reverse(), pts: b.pts.slice().reverse() };
        if (!add) continue;
        a.nodes.push(...add.nodes.slice(1));
        a.pts.push(...add.pts.slice(1));
        a.ids.push(...b.ids);
        list.splice(j, 1);
        merged = true;
        break outer;
      }
    }
  }
  return list;
}

const fetchAgain = process.argv.includes('--fetch');
const fetchLifts = process.argv.includes('--lifts');
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
fs.mkdirSync(path.join(ROOT, 'src/routes/real/objects'), { recursive: true });

if (fetchLifts && !only.length) throw new Error('--lifts needs the road ids');

for (const road of roads()) {
  if (only.length && !only.includes(road.id)) continue;
  const track = road.track;
  const { lat: lat0, lon: lon0 } = track.origin;
  const toXZ = (lat, lon) => ({ x: rad(lon - lon0) * Math.cos(rad(lat0)) * R, z: -rad(lat - lat0) * R });
  const toLL = (x, z) => ({ lat: lat0 - deg(z / R), lon: lon0 + deg(x / (R * Math.cos(rad(lat0)))) });
  const cache = path.join(ROOT, `data/osm/objects-${road.id}.json`);
  const whole = fetchAgain || !fs.existsSync(cache);
  if (whole || fetchLifts) {
    const wide = aroundLines(thin(track, 250), 250, toLL);
    const near = aroundLines(thin(track, 60), 60, toLL);
    const around = (r, lines) => lines.map((l) => `(around:${r},${l})`);
    // Power lines, railways and wind turbines from a box round the road (cheap for the servers;
    // the distance to the road is checked below). The rest along the road itself.
    const box = (reach) => {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < track.x.length; i++) {
        x0 = Math.min(x0, track.x[i]); x1 = Math.max(x1, track.x[i]);
        z0 = Math.min(z0, track.z[i]); z1 = Math.max(z1, track.z[i]);
      }
      const a = toLL(x0 - reach, z1 + reach);
      const b = toLL(x1 + reach, z0 - reach);
      return `(${a.lat.toFixed(5)},${a.lon.toFixed(5)},${b.lat.toFixed(5)},${b.lon.toFixed(5)})`;
    };
    const lifts = `way["aerialway"]${box(REACH.lift)};
node["aerialway"="pylon"]${box(REACH.lift)};`;
    const q1 = `[out:json][timeout:170];(
way["power"="line"]${box(REACH.power)};
node["power"~"^(tower|portal|terminal)$"]${box(REACH.power)};
way["railway"~"^(rail|narrow_gauge|light_rail)$"]${box(REACH.rail)};
node["generator:source"="wind"]${box(REACH.wind)};
${lifts}
);out body geom;`;
    const q2 = `[out:json][timeout:170];(
${around(REACH.vineyard, wide).map((a) => `nwr["landuse"="vineyard"]${a};`).join('\n')}
${around(REACH.farmland, wide).map((a) => `way["landuse"="farmland"]${a};`).join('\n')}
${around(REACH.hayrack, wide).map((a) => `nwr["building"="hayrack"]${a};`).join('\n')}
${around(25, near).map((a) => `way["highway"]["maxspeed"]${a};`).join('\n')}
${around(25, near).map((a) => `way["highway"]["maxspeed:forward"]${a};`).join('\n')}
);out body geom;`;
    if (whole) {
      const a = await overpass(q1);
      const b = await overpass(q2);
      fs.writeFileSync(cache, JSON.stringify({ osm3s: a.osm3s, elements: [...a.elements, ...b.elements] }, null, 0) + '\n');
      console.log(`${road.id}: fetched ${a.elements.length + b.elements.length} elements`);
    } else {
      const a = await overpass(`[out:json][timeout:170];(${lifts});out body geom;`);
      const old = JSON.parse(fs.readFileSync(cache, 'utf8'));
      const rest = old.elements.filter((e) => !e.tags?.aerialway);
      fs.writeFileSync(cache, JSON.stringify({ osm3s: old.osm3s, lifts3s: a.osm3s, elements: [...rest, ...a.elements] }, null, 0) + '\n');
      console.log(`${road.id}: fetched ${a.elements.length} lift elements`);
    }
  }
  const raw = JSON.parse(fs.readFileSync(cache, 'utf8'));
  const roadPts = thin(track, 20);
  const dist = (x, z) => roadDistance(roadPts, x, z);
  const geo = (g) => g.map((p) => toXZ(p.lat, p.lon));
  const seen = new Set();
  const els = raw.elements.filter((e) => {
    const k = `${e.type}/${e.id}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  // Power lines: the towers of each mapped line (lattice towers, portals and terminals; never poles).
  const towers = new Map();
  for (const e of els) if (e.type === 'node' && e.tags?.power && /^(tower|portal|terminal)$/.test(e.tags.power)) towers.set(e.id, e);
  const lineWays = [];
  for (const e of els) {
    if (e.type !== 'way' || e.tags?.power !== 'line' || !e.geometry) continue;
    const kv = Math.max(0, ...String(e.tags.voltage ?? '').split(';').map((v) => parseFloat(v) / 1000).filter(Number.isFinite));
    lineWays.push({ ids: [e.id], kv, nodes: e.nodes, pts: e.geometry });
  }
  /** Metres along the road at the point of it nearest to (x, z). */
  const alongAt = (x, z) => {
    let best = Infinity, at = 0, s = 0;
    const { x: tx, z: tz } = road.track;
    for (let i = 0; i < tx.length; i++) {
      if (i) s += Math.hypot(tx[i] - tx[i - 1], tz[i] - tz[i - 1]);
      const d = Math.hypot(tx[i] - x, tz[i] - z);
      if (d < best) { best = d; at = s; }
    }
    return at;
  };
  /** `p` moved straight away from the road's nearest point until it stands `clear` metres from it. */
  const awayFrom = (p, clear) => {
    const { x: tx, z: tz } = road.track;
    let best = Infinity, k = 1;
    for (let i = 1; i < tx.length - 1; i++) { const d = Math.hypot(tx[i] - p.x, tz[i] - p.z); if (d < best) { best = d; k = i; } }
    if (best >= clear) return p;
    const l = Math.hypot(tx[k + 1] - tx[k - 1], tz[k + 1] - tz[k - 1]) || 1;
    const nx = -(tz[k + 1] - tz[k - 1]) / l, nz = (tx[k + 1] - tx[k - 1]) / l;
    const side = (p.x - tx[k]) * nx + (p.z - tz[k]) * nz >= 0 ? 1 : -1;
    return { x: tx[k] + nx * clear * side, z: tz[k] + nz * clear * side };
  };
  // A route's `dropPylons` (routes.mjs): a whole line, or its towers beside metres `from` to `to`.
  const powerLines = [];
  for (const c of chains(lineWays)) {
    // Runs of consecutive tower nodes; a pole or an unmapped vertex ends the run.
    let run = [];
    const flush = () => {
      const drop = (ROUTES[road.id]?.dropPylons ?? []).filter((q) => q.osm === c.ids[0]);
      if (drop.length) run = run.filter((p) => !drop.some((q) => q.from === undefined || (alongAt(p.x, p.z) >= q.from && alongAt(p.x, p.z) <= q.to)));
      const near = run.filter((p) => dist(p.x, p.z) < REACH.power);
      if (run.length >= 2 && near.length) {
        // Keep from one tower before the first near tower to one after the last.
        const i0 = Math.max(0, run.indexOf(near[0]) - 1);
        const i1 = Math.min(run.length - 1, run.indexOf(near[near.length - 1]) + 1);
        // `movePylons`: the towers beside metres `from` to `to` stand at least `clear` metres from the road, straight out from it.
        const shift = (ROUTES[road.id]?.movePylons ?? []).filter((q) => q.osm === c.ids[0]);
        const towersHere = run.slice(i0, i1 + 1).map((p) => {
          const q = shift.find((q) => alongAt(p.x, p.z) >= q.from && alongAt(p.x, p.z) <= q.to);
          return q ? awayFrom(p, q.clear) : p;
        });
        powerLines.push({ osm: c.ids[0], kv: c.kv || null, towers: towersHere.map((p) => [r1(p.x), r1(p.z)]), nearest: Math.round(Math.min(...near.map((p) => dist(p.x, p.z)))) });
      }
      run = [];
    };
    c.nodes.forEach((id, k) => {
      if (towers.has(id)) {
        const g = c.pts[k];
        run.push(toXZ(g.lat, g.lon));
      } else flush();
    });
    flush();
  }

  let poleLines = null;
  if (POLE_LINES[road.id]) {
    powerLines.length = 0;
    const { file, ways } = POLE_LINES[road.id];
    const own = JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8')).elements;
    const kind = new Map(own.filter((e) => e.type === 'node').map((e) => [e.id, e.tags?.power]));
    poleLines = ways.map((id) => {
      const w = own.find((e) => e.type === 'way' && e.id === id);
      const poles = w.nodes.flatMap((n, k) => {
        if (!/^(pole|tower)$/.test(kind.get(n) ?? '')) return [];
        const p = toXZ(w.geometry[k].lat, w.geometry[k].lon);
        return [[r1(p.x), r1(p.z), kind.get(n) === 'tower' ? 1 : 0]];
      });
      return { osm: id, kv: parseFloat(w.tags.voltage) / 1000, poles };
    });
  }

  // Railways: running lines only (no sidings, yards or spurs), joined into chains, with each
  // point's structure: 0 on the ground, 1 on a bridge, 2 in a tunnel.
  const railWays = [];
  for (const e of els) {
    if (e.type !== 'way' || !e.tags?.railway || !e.geometry) continue;
    if (e.tags.service || /^(disused|abandoned|construction|proposed)$/.test(e.tags.railway)) continue;
    const flag = e.tags.tunnel && e.tags.tunnel !== 'no' ? 2 : e.tags.bridge && e.tags.bridge !== 'no' ? 1 : 0;
    railWays.push({ ids: [e.id], nodes: e.nodes, pts: e.geometry.map((g) => ({ ...g, flag })), gauge: e.tags.gauge ?? null, kind: e.tags.railway, electrified: e.tags.electrified ?? null, name: e.tags.name ?? null });
  }
  const railways = [];
  for (const c of chains(railWays)) {
    const pts = c.pts.map((g) => ({ ...toXZ(g.lat, g.lon), flag: g.flag }));
    const near = pts.filter((p) => dist(p.x, p.z) < REACH.rail);
    if (pts.length < 2 || !near.length) continue;
    const d = Math.min(...pts.map((p) => dist(p.x, p.z)));
    let length = 0;
    for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    if (length < 300) continue;
    railways.push({ osm: c.ids[0], kind: c.kind, name: c.name, electrified: c.electrified, nearest: Math.round(d), length: Math.round(length), points: pts.map((p) => [r1(p.x), r1(p.z), p.flag]) });
  }

  // Wind turbines. The model is a big turbine (40 m tower, 22 m blades): a lone generator with no
  // size is often a small one on a hut or a farm, so keep only turbines OSM shows are big (output
  // from 500 kW, 50 m tall or a 30 m rotor) or that stand in a group (a wind farm: two more
  // generators within 1.5 km). Not sure: not added.
  const winds = els.filter((e) => e.type === 'node' && e.tags?.['generator:source'] === 'wind').map((e) => ({ e, p: toXZ(e.lat, e.lon) }));
  const kw = (v) => {
    const m = /([\d.]+)\s*(k|M)?W/i.exec(String(v ?? ''));
    return m ? parseFloat(m[1]) * (m[2]?.toUpperCase() === 'M' ? 1000 : m[2] ? 1 : 0.001) : 0;
  };
  const turbines = [];
  for (const { e, p } of winds) {
    const t = e.tags;
    const big = kw(t['generator:output:electricity']) >= 500 || parseFloat(t.height ?? '') >= 50 || parseFloat(t['rotor:diameter'] ?? '') >= 30;
    const group = winds.filter((w) => w.e !== e && Math.hypot(w.p.x - p.x, w.p.z - p.z) < 1500).length >= 2;
    if (!big && !group) continue;
    turbines.push({ osm: e.id, x: r1(p.x), z: r1(p.z), height: parseFloat(t.height ?? '') || null, nearest: Math.round(dist(p.x, p.z)) });
  }

  // Ski lifts: cable cars, chairlifts and drag lifts with the pylons mapped on their lines, and
  // the station buildings mapped at their ends. Magic carpets, goods ropeways and zip lines are
  // left out. A road fetched before lifts were asked for has none until `--fetch`.
  const LIFT_KIND = { cable_car: 'cable', gondola: 'gondola', mixed_lift: 'gondola', chair_lift: 'chair', platter: 'drag', 't-bar': 'drag', 'j-bar': 'drag', drag_lift: 'drag', rope_tow: 'drag' };
  const at = (p) => `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`;
  const pylons = new Set(els.filter((e) => e.type === 'node' && e.tags?.aerialway === 'pylon').map(at));
  const stationWays = els.filter((e) => e.type === 'way' && e.tags?.aerialway === 'station' && e.geometry?.length >= 4).map((e) => outline(geo(e.geometry).slice(0, -1)));
  /** A line's middle station (a cable car's in two sections): a point inside or beside a station building. */
  const atStation = (p) => stationWays.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < s.length / 2 + 4);
  const lifts = [];
  const liftStations = [];
  for (const e of els) {
    const kind = e.type === 'way' && e.geometry ? LIFT_KIND[e.tags?.aerialway] : null;
    if (kind) {
      const pts = geo(e.geometry);
      const near = Math.min(...pts.map((p) => dist(p.x, p.z)));
      if (near > REACH.lift) continue;
      // The two ends (where the stations are) and every mapped pylon between them, in order.
      const line = pts.filter((p, k) => k === 0 || k === pts.length - 1 || pylons.has(at(e.geometry[k])) || atStation(p));
      const seats = parseInt(e.tags['aerialway:occupancy'] ?? '', 10);
      // A gondola with cabins this big hangs on three ropes from a few very tall towers (a 3S).
      const big = kind === 'gondola' && seats >= 24;
      lifts.push({ osm: e.id, kind: big ? 'tricable' : kind, name: e.tags.name ?? null, seats: Number.isFinite(seats) ? seats : null, points: line.map((p) => [r1(p.x), r1(p.z)]), nearest: Math.round(near) });
    } else if (e.type === 'way' && e.tags?.aerialway === 'station' && e.geometry?.length >= 4) {
      const box = outline(geo(e.geometry).slice(0, -1));
      const d = dist(box.x, box.z);
      if (d <= REACH.lift) liftStations.push({ osm: e.id, name: e.tags.name ?? null, ...box, nearest: Math.round(d) });
    }
  }

  // Vineyards, farmland and hayracks: outlines.
  const rings = (e) => {
    if (e.type === 'way' && e.geometry) return [geo(e.geometry)];
    if (e.type === 'relation' && e.members) return e.members.filter((m) => m.role === 'outer' && m.geometry).map((m) => geo(m.geometry));
    return [];
  };
  const vineyards = [];
  const farmland = [];
  const hayracks = [];
  for (const e of els) {
    const t = e.tags ?? {};
    if (t.landuse === 'vineyard') {
      for (const ring of rings(e)) {
        if (ring.length < 4) continue;
        const d = Math.min(...ring.map((p) => dist(p.x, p.z)));
        if (d > REACH.vineyard) continue;
        vineyards.push({ osm: e.id, nearest: Math.round(d), ring: ring.map((p) => [r1(p.x), r1(p.z)]) });
      }
    } else if (t.landuse === 'farmland') {
      for (const ring of rings(e)) {
        if (ring.length < 4) continue;
        const d = Math.min(...ring.map((p) => dist(p.x, p.z)));
        if (d > REACH.farmland) continue;
        farmland.push({ osm: e.id, crop: t.crop ?? t.produce ?? null, nearest: Math.round(d), ring: ring.map((p) => [r1(p.x), r1(p.z)]) });
      }
    } else if (t.building === 'hayrack') {
      const ring = rings(e)[0];
      if (!ring || ring.length < 4) continue;
      const box = outline(ring.slice(0, -1));
      const d = dist(box.x, box.z);
      if (d > REACH.hayrack) continue;
      hayracks.push({ osm: e.id, ...box, nearest: Math.round(d) });
    }
  }

  // Speed limits on the ridden road: every highway way with a maxspeed whose line runs along the
  // road (within 12 m and within 25 degrees of its heading). Written as line pieces with the value;
  // the game gives each road sample the value of the piece under it.
  const speed = [];
  for (const e of els) {
    if (e.type !== 'way' || !e.tags?.highway || !e.geometry) continue;
    const v = kmh(e.tags.maxspeed) ?? kmh(e.tags['maxspeed:forward']);
    if (!v) continue;
    const pts = geo(e.geometry);
    const on = pts.filter((p) => dist(p.x, p.z) < 12);
    if (on.length < Math.max(2, pts.length * 0.6)) continue;
    speed.push({ osm: e.id, ...v, line: pts.map((p) => [r1(p.x), r1(p.z)]) });
  }

  const out = {
    id: road.id,
    source: `© OpenStreetMap contributors (ODbL), via Overpass; raw answers in data/osm/objects-${road.id}.json. Built by scripts/real-track/objects.mjs.`,
    country: road.country,
    powerLines,
    ...(poleLines ? { poleLines } : {}),
    railways,
    turbines,
    ...(lifts.length ? { lifts, liftStations } : {}),
    vineyards,
    farmland,
    hayracks,
    speed,
  };
  fs.writeFileSync(path.join(ROOT, `src/routes/real/objects/${road.id}.json`), JSON.stringify(out) + '\n');
  console.log(
    `${road.id.padEnd(28)} power ${String(powerLines.length).padStart(2)} (${powerLines.reduce((a, l) => a + l.towers.length, 0)} towers)  rail ${railways.length} (${railways.map((r) => `${r.nearest}m`).join(',')})  wind ${turbines.length}  vine ${vineyards.length}  farm ${farmland.length}  hay ${hayracks.length}  speed ${speed.length}  lifts ${lifts.length}`,
  );
}
