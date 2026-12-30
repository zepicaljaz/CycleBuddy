// The buildings of a real route at their mapped place: every one OpenStreetMap has within REACH of the
// road, turned and sized as its outline is, in the towns and between them.
//   node scripts/real-track/homes.mjs <route id> [...]      (--fetch asks Overpass again, --count lists only)
// In:  src/routes/real/routes/<id>.json (the line), src/routes/real/towns/<id>.json (for --count), Overpass
//      answers cached in data/osm/homes-<id>.json (© OpenStreetMap contributors, ODbL).
// Out: `track.places.homes` in the route file, one row a building: [metre of the lap, side (+1 right of
//      travel), x, z, yaw (its +x looks at the road), depth, width, kind (HOME_KINDS in types.ts), floors or 0].
//      A long or deep building becomes a row of houses, an L keeps its shape (`cells`). src/world/mappedHomes.ts
//      stands a house of the region's own types on each (houseLooks.ts).
//      `routes.mjs` homes: { reach, skip: [{ from, to, side, note }] } leaves out what is not wanted;
//      `set: [{ at, side, turn, depth, width, kind }]` changes the one building nearest to metre `at` on that side.
// Run it again after a rebuild of the line.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projection } from './geo.mjs';
import { ROUTES } from './routes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HOSTS = ['https://overpass.private.coffee/api/interpreter'];
/** Metres from the centre line to a building's middle. */
const REACH = 75;
/** Under this footprint (m²) a building is a garage, and under GARAGE a shed that is left out. */
const SMALL = 45;
const GARAGE = 20;
/** Not houses. */
const NOT = new Set(['shed', 'roof', 'carport', 'hut', 'kiosk', 'service', 'transformer_tower', 'container', 'shelter', 'toilets', 'bunker', 'ruins', 'construction', 'greenhouse', 'storage_tank', 'bridge', 'static_caravan', 'grandstand', 'silo', 'digester', 'collapsed', 'gazebo', 'canopy', 'no']);
const BARNS = new Set(['barn', 'farm_auxiliary', 'cowshed', 'stable', 'sty', 'industrial', 'warehouse', 'manufacture', 'hangar']);
const BLOCKS = new Set(['apartments', 'hotel', 'school', 'hospital', 'office', 'commercial', 'public', 'civic', 'government', 'university', 'supermarket', 'train_station', 'dormitory']);
/** As in HOME_KINDS (src/routes/types.ts). */
const HOUSE = 0, GARAGE_KIND = 1, BARN = 2, CHURCH = 3, CHAPEL = 4, BLOCK = 5, ROW = 6;

const args = process.argv.slice(2);
const again = args.includes('--fetch');

async function overpass(q) {
  // A busy public server is left alone for longer each time, as long as it asks for when it says 429.
  for (let k = 0; k < 12; k++) {
    let rest = Math.min(60000, 10000 * (k + 1));
    try {
      const res = await fetch(HOSTS[k % HOSTS.length], { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'User-Agent': 'route-research/1.0', 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(65000) });
      if (res.ok) return await res.json();
      console.warn(`${HOSTS[k % HOSTS.length]} HTTP ${res.status}`);
      if (res.status === 429) rest = Math.max(90000, 1000 * (Number(res.headers.get('retry-after')) || 0));
    } catch (e) { console.warn(String(e).slice(0, 90)); }
    await new Promise((r) => setTimeout(r, rest));
  }
  throw new Error('no answer from Overpass');
}

for (const id of args.filter((a) => !a.startsWith('--'))) {
  const cfg = ROUTES[id];
  const file = path.join(ROOT, 'src/routes/real/routes', `${id}.json`);
  const loop = JSON.parse(fs.readFileSync(file, 'utf8'));
  const t = loop.track;
  const { toXZ, toLL } = projection(t.origin.lat, t.origin.lon);
  const cum = [0];
  for (let i = 1; i < t.x.length; i++) cum.push(cum[i - 1] + Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]));
  const project = (x, z) => {
    let best = { d: Infinity };
    for (let i = 1; i < t.x.length; i++) {
      const ax = t.x[i - 1], az = t.z[i - 1], dx = t.x[i] - ax, dz = t.z[i] - az;
      const f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(x - ax - dx * f, z - az - dz * f);
      if (d < best.d) best = { d, rx: ax + dx * f, rz: az + dz * f, s: cum[i - 1] + f * (cum[i] - cum[i - 1]), side: dx * (z - az) - dz * (x - ax) > 0 ? 1 : -1 };
    }
    return best;
  };
  const cache = path.join(ROOT, `data/osm/homes-${id}.json`);
  if (again || !fs.existsSync(cache)) {
    // Boxes round pieces of 1 km: a query along the line itself is slow on the servers.
    const seen = new Map();
    const pad = REACH + 25;
    for (let a = 0; a < cum.at(-1); a += 1000) {
      const p = t.x.map((x, i) => [x, t.z[i]]).filter((_, i) => cum[i] >= a - 30 && cum[i] <= a + 1030);
      if (!p.length) continue;
      const c0 = toLL(Math.min(...p.map((q) => q[0])) - pad, Math.min(...p.map((q) => q[1])) - pad);
      const c1 = toLL(Math.max(...p.map((q) => q[0])) + pad, Math.max(...p.map((q) => q[1])) + pad);
      const bbox = [Math.min(c0.lat, c1.lat), Math.min(c0.lon, c1.lon), Math.max(c0.lat, c1.lat), Math.max(c0.lon, c1.lon)].map((v) => v.toFixed(5)).join(',');
      // Each box's answer is kept until the lap is whole, so a stopped run goes on where it was.
      const part = path.join(os.tmpdir(), `homes-${id}-${a}.json`);
      const kept = fs.existsSync(part);
      const json = kept ? JSON.parse(fs.readFileSync(part, 'utf8')) : await overpass(`[out:json][timeout:60];(way["building"](${bbox});relation["building"](${bbox}););out geom tags;`);
      fs.writeFileSync(part, JSON.stringify(json));
      for (const w of json.elements) {
        const ring = w.geometry ?? w.members?.filter((m) => m.role === 'outer' && m.geometry).sort((p, q) => q.geometry.length - p.geometry.length)[0]?.geometry;
        if (!ring?.length || seen.has(w.type + w.id)) continue;
        const mid = toXZ(ring[0]);
        if (project(mid.x, mid.z).d > REACH + 40) continue;
        const { building, name, amenity, historic, tourism } = w.tags ?? {};
        const label = name ?? (amenity || historic || tourism ? [amenity, historic, tourism].filter(Boolean).join('/') : undefined);
        seen.set(w.type + w.id, { kind: building, ...(w.tags['building:levels'] ? { levels: +w.tags['building:levels'] || undefined } : {}), ...(label ? { name: label } : {}), ...(amenity === 'place_of_worship' ? { worship: true } : {}), ring: ring.flatMap((g) => [+g.lat.toFixed(6), +g.lon.toFixed(6)]) });
      }
      if (!kept) await new Promise((r) => setTimeout(r, 4000));
    }
    fs.writeFileSync(cache, JSON.stringify({ source: '© OpenStreetMap contributors (ODbL), via Overpass. kind: building=*, ring: lat, lon, lat, lon...', buildings: [...seen.values()] }) + '\n');
    console.log(`${id}: fetched ${seen.size} buildings`);
  }
  const towns = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/routes/real/towns', `${id}.json`), 'utf8')).towns;
  const inTown = (s) => towns.some((q) => s >= q.fromM - 25 && s <= q.toM + 25);
  const reach = cfg.homes?.reach ?? REACH;
  const all = [];
  const listed = JSON.parse(fs.readFileSync(cache, 'utf8')).buildings;
  // Houses the towns' own lists have and that answer has not (centres only), out to `far` metres in a city.
  const townCache = path.join(ROOT, `data/osm/buildings-${id}.json`);
  if (Array.isArray(listed[0]) && fs.existsSync(townCache)) {
    for (const [name, q] of Object.entries(JSON.parse(fs.readFileSync(townCache, 'utf8')).towns)) for (const [lat, lon, kind] of q.buildings) {
      // The two answers name a building's middle a few metres apart.
      if (listed.some((b) => Math.abs(b[0] - lat) < 0.0002 && Math.hypot((b[0] - lat) * 111132, (b[1] - lon) * 111320 * Math.cos((lat * Math.PI) / 180)) < Math.max(7, Math.sqrt(b[3]) * 0.45))) continue;
      listed.push([lat, lon, kind, BLOCKS.has(kind) ? 260 : cfg.homes?.far?.[name] ? 190 : 100, undefined, cfg.homes?.far?.[name]]);
    }
  }
  for (const b of listed) {
    if (Array.isArray(b)) {
      // An answer with centres and footprints only: a box of that size, squared to the road.
      const [lat, lon, kind, area, name, far] = b;
      const c = toXZ({ lat, lon });
      const at = project(c.x, c.z);
      if (at.d > (far ?? reach)) continue;
      const w = Math.min(Math.sqrt(area * 1.35), Math.max(24, Math.sqrt(area))), l = area / w;
      const yaw = Math.atan2(-(at.rz - c.z), at.rx - c.x);
      const [cs, sn] = [Math.cos(yaw), Math.sin(yaw)];
      const p = [[0.5, 0.5], [0.5, -0.5], [-0.5, -0.5], [-0.5, 0.5]].map(([u, v]) => ({ x: c.x + cs * u * l + sn * v * w, z: c.z - sn * u * l + cs * v * w }));
      all.push({ ...at, p, area, box: boxOf(p), kind, levels: 0, name, church: ['church', 'chapel', 'cathedral'].includes(kind) || /place_of_worship|^(christ church|église|chapelle|capella|st |saint)/i.test(name ?? '') });
      continue;
    }
    const p = [];
    for (let i = 0; i < b.ring.length; i += 2) p.push(toXZ({ lat: b.ring[i], lon: b.ring[i + 1] }));
    if (p.length > 3 && Math.hypot(p[0].x - p.at(-1).x, p[0].z - p.at(-1).z) < 0.3) p.pop();
    if (p.length < 3) continue;
    let area = 0;
    for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; area += (p[i].x * q.z - q.x * p[i].z) / 2; }
    area = Math.abs(area);
    const box = boxOf(p);
    const at = project(box.x, box.z);
    if (at.d > reach) continue;
    all.push({ ...at, p, area, box, kind: b.kind, levels: b.levels ?? 0, name: b.name, church: b.worship || ['church', 'chapel', 'cathedral'].includes(b.kind) });
  }
  if (args.includes('--count')) {
    // Houses per 500 m of the lap, `T` where a town already covers it: where a village is missing.
    const n = Math.ceil(cum.at(-1) / 500);
    const row = Array.from({ length: n }, (_, k) => `${(k / 2).toFixed(1)}${inTown(k * 500 + 250) ? 'T' : ''}:${all.filter((b) => Math.floor(b.s / 500) === k && !NOT.has(b.kind) && b.area >= SMALL).length}`);
    console.log(`${id}\n${row.join('  ')}`);
    console.log(all.filter((b) => b.name || b.church || b.kind === 'castle').sort((a, b) => a.s - b.s).map((b) => `${(b.s / 1000).toFixed(3)}${b.side > 0 ? 'R' : 'L'} ${Math.round(b.d)}m ${b.kind} ${b.box.l.toFixed(0)}x${b.box.w.toFixed(0)} ${b.name ?? ''}`).join('\n'));
    continue;
  }
  const r1 = (v) => Math.round(v * 10) / 10;
  const homes = [];
  for (const b of all.sort((a, c) => a.s - c.s || a.d - c.d)) {
    if (NOT.has(b.kind) || b.area < GARAGE || (cfg.homes?.skip ?? []).some((q) => q.side === b.side && b.s >= q.from && b.s <= q.to)) continue;
    // `towns`: per town how far from the road its houses go, as asked for after a ride; `max`: larger halls than that are left out.
    const own0 = towns.find((q) => b.s >= q.fromM - 25 && b.s <= q.toM + 25);
    if (b.d > (cfg.homes?.towns?.[own0?.name] ?? Infinity) || (!b.church && b.area > (cfg.homes?.max?.[own0?.name ?? ''] ?? cfg.homes?.max?.all ?? Infinity))) continue;
    const garage = !b.church && (b.area < SMALL || b.kind === 'garage' || b.kind === 'garages');
    // Only a garage on its own near the road: in the old villages the small outlines are parts of houses.
    if (garage && (b.d > 40 || all.some((o) => o !== b && o.area >= SMALL && Math.hypot(o.box.x - b.box.x, o.box.z - b.box.z) < (Math.hypot(o.box.l, o.box.w) + Math.hypot(b.box.l, b.box.w)) / 2 + 1))) continue;
    // `near`: where the houses are to be seen from the road, the ones further out than `max` stand that far from it.
    const pull = (cfg.homes?.near ?? []).find((q) => b.s >= q.from && b.s <= q.to && b.d > q.max);
    if (pull) {
      const f = 1 - pull.max / b.d;
      const mx = (b.rx - b.box.x) * f, mz = (b.rz - b.box.z) * f;
      b.box = { ...b.box, x: b.box.x + mx, z: b.box.z + mz };
      b.p = b.p.map((g) => ({ x: g.x + mx, z: g.z + mz }));
    }
    // Which of the box's four faces looks at the road.
    const toRoad = Math.atan2(-(b.rz - b.box.z), b.rx - b.box.x);
    let yaw = b.box.yaw, best = Infinity, long = true;
    for (let k = 0; k < 4; k++) {
      const y = b.box.yaw + (k * Math.PI) / 2;
      const off = Math.abs(Math.atan2(Math.sin(y - toRoad), Math.cos(y - toRoad)));
      // A long side looks at the road unless the short one clearly does.
      const cost = off + (k % 2 || b.box.l / b.box.w < 1.25 ? 0 : 0.25);
      if (cost < best) { best = cost; yaw = y; long = k % 2 === 0; }
    }
    let depth = long ? b.box.l : b.box.w, width = long ? b.box.w : b.box.l;
    if (b.church && depth < width) {
      // A church stands along its nave, its front toward the road.
      yaw += Math.PI / 2;
      if (Math.cos(yaw - toRoad) < 0) yaw += Math.PI;
      [depth, width] = [width, depth];
    }
    const own = cfg.homes?.models?.[b.name];
    const kind = own ? own : b.church ? (b.area < 130 ? CHAPEL : CHURCH) : garage ? GARAGE_KIND : BARNS.has(b.kind) ? BARN : BLOCKS.has(b.kind) && b.area > 220 ? BLOCK : HOUSE;
    // `whole`: big detached houses (America), never a row of small ones.
    for (const c of cfg.homes?.whole && kind === HOUSE ? [{ x: b.box.x, z: b.box.z, d: Math.min(depth, 15), w: Math.min(width, 26), kind }] : kind === HOUSE || kind === BLOCK || (kind === BARN && b.area > 700) ? cells(b, yaw, depth, width, kind) : [{ x: b.box.x, z: b.box.z, d: depth, w: width, kind }]) {
      homes.push([Math.round(b.s), b.side, r1(c.x), r1(c.z), Math.round(Math.atan2(Math.sin(yaw), Math.cos(yaw)) * 1000) / 1000, r1(c.d), r1(c.w), c.kind, b.levels]);
    }
  }
  // `thin`: only one house every so many metres of a stretch, the one nearest the road's edge in each.
  for (const q of cfg.homes?.thin ?? []) {
    const slot = (h) => Math.floor((h[0] - q.from) / q.every);
    const off = (h) => { const at = project(h[2], h[3]); return Math.abs(at.d - 16) + (h[7] === HOUSE ? 0 : 40); };
    const best = new Map();
    for (const h of homes) if (h[0] >= q.from && h[0] < q.to && (!best.has(slot(h)) || off(h) < off(best.get(slot(h))))) best.set(slot(h), h);
    for (let i = homes.length - 1; i >= 0; i--) if (homes[i][0] >= q.from && homes[i][0] < q.to && best.get(slot(homes[i])) !== homes[i]) homes.splice(i, 1);
  }
  for (const q of cfg.homes?.set ?? []) {
    const h = homes.filter((g) => g[1] === q.side && Math.abs(g[0] - q.at) < 40).sort((a, b) => Math.abs(a[0] - q.at) - Math.abs(b[0] - q.at))[0];
    if (!h) throw new Error(`${id}: no building at ${q.at}`);
    const yaw = h[4] + ((q.turn ?? 0) * Math.PI) / 180;
    h[4] = Math.round(Math.atan2(Math.sin(yaw), Math.cos(yaw)) * 1000) / 1000;
    [h[5], h[6], h[7]] = [q.depth ?? h[5], q.width ?? h[6], q.kind ?? h[7]];
  }
  t.places = { ...(t.places ?? { lakes: [], lots: [] }), homes };
  delete t.places.houses;
  fs.writeFileSync(file, JSON.stringify(loop));
  console.log(`${id}: ${homes.length} homes from ${all.length} mapped buildings within ${reach} m; ${['houses', 'garages', 'barns', 'churches', 'chapels', 'blocks', 'in rows'].map((q, k) => `${homes.filter((h) => h[7] === k).length} ${q}`).join(', ')}`);
}

/** Smallest box round an outline: centre, long and short side, yaw of the long one (+x turned by yaw is (cos, -sin)). */
function boxOf(p) {
  let best = null;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    const yaw = Math.atan2(-(q.z - p[i].z), q.x - p[i].x);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const g of p) { const u = g.x * c - g.z * s, v = g.x * s + g.z * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const area = (u1 - u0) * (v1 - v0);
    if (best && area >= best.area) continue;
    const u = (u0 + u1) / 2, v = (v0 + v1) / 2;
    best = { area, x: u * c + v * s, z: -u * s + v * c, l: u1 - u0, w: v1 - v0, yaw };
  }
  if (best.w > best.l) best = { ...best, l: best.w, w: best.l, yaw: best.yaw + Math.PI / 2 };
  return best;
}

/** A building bigger than one house as several: pieces of its box in even steps, those that lie on its outline. */
function cells(b, yaw, depth, width, kind) {
  const nw = width > 15 ? Math.round(width / (kind === 2 ? 22 : kind === 5 ? 14 : 8.5)) || 1 : 1;
  const nd = depth > 17 ? Math.round(depth / (kind === 2 ? 20 : 11.5)) || 1 : 1;
  if (nw * nd === 1) return [{ x: b.box.x, z: b.box.z, d: depth, w: width, kind }];
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const inside = (x, z) => {
    let hit = false;
    for (let i = 0, j = b.p.length - 1; i < b.p.length; j = i++) {
      const p = b.p[i], q = b.p[j];
      if (p.z > z !== q.z > z && x < ((q.x - p.x) * (z - p.z)) / (q.z - p.z) + p.x) hit = !hit;
    }
    return hit;
  };
  const out = [];
  for (let i = 0; i < nd; i++) for (let j = 0; j < nw; j++) {
    const d = depth / nd, w = width / nw;
    let on = 0;
    for (const du of [-0.3, 0, 0.3]) for (const dv of [-0.3, 0, 0.3]) {
      const u = ((i + 0.5) / nd - 0.5) * depth + du * d, v = ((j + 0.5) / nw - 0.5) * width + dv * w;
      if (inside(b.box.x + u * c + v * s, b.box.z - u * s + v * c)) on++;
    }
    if (on < 5) continue;
    const u = ((i + 0.5) / nd - 0.5) * depth, v = ((j + 0.5) / nw - 0.5) * width;
    out.push({ x: b.box.x + u * c + v * s, z: b.box.z - u * s + v * c, d, w, kind: kind === 0 && nw > 1 ? 6 : kind });
  }
  return out;
}
