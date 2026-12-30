import * as THREE from 'three';
import { HOME_KINDS } from '../routes/types';
import { ROUTE_DS, type Route } from '../routes/route';
import { mulberry32, smoothstep } from '../util/math';
import { building, type Building, type BuildingKind } from './buildings';
import { placement, v3 } from './geometry';
import type { GardenEdge } from './houseLooks';
import { gardenTree, gardenWall, hedge, picketFence, railFence } from './props';
import type { TownSpan } from './scenery';
import { EDGE, FRONT, patch, weighted, type Site, type Weights } from './site';

/**
 * Houses of a real route where the map has them (`track.places.homes`, scripts/real-track/homes.mjs), in its
 * towns and between them. The place, the way it faces and the size of each come from its outline; the type
 * from the region (houseLooks.ts), the one that fits the outline best out of a few drawn, stretched the rest
 * of the way. Between a house and the road goes what the region puts there: a wall, a hedge, a fence.
 */

/** Row fields. */
const S = 0, SIDE = 1, X = 2, Z = 3, YAW = 4, DEPTH = 5, WIDTH = 6, KIND = 7;
/** Built walls stand at least this far from the road's middle, and behind a town's pavement. */
const CLEAR = EDGE + 0.7;
/** How far a house may move back from the road, metres. */
const BACK = 9;
/** Ground falling more than this under a house: not drawn. */
const MAX_FALL = 8;
/** From here on, metres from the road, a house is a plain one; nearer by in a town, where others stand in front of it. */
const PLAIN = 40;
const PLAIN_TOWN = 20;
/** Stretch of a model to its outline. */
const STRETCH: [number, number] = [0.72, 1.45];

export const homesOf = (route: Route): readonly number[][] | null => {
  const homes = route.def.track?.places?.homes;
  return homes?.length ? homes : null;
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** The region's kinds for one mapped building. */
function kindsFor(site: Site, what: (typeof HOME_KINDS)[number], town: TownSpan | null, s: number, d: number, w: number): Weights {
  const look = site.look!;
  switch (what) {
    case 'garage': return w > 5 ? [['garage2', 1]] : [['garage', 1]];
    case 'barn': return [['barn', 1]];
    case 'church': return [[look.church, 1]];
    case 'santalessandro':
    case 'greychapel': return [[what, 1]];
    case 'chapel': return [[look.chapel, 1]];
    case 'block': return town && d * w > 170 && look.back.some(([k]) => k === 'apartment') ? [['apartment', 1]] : look.back;
    default: {
      if (!town) return look.yard;
      const mid = town.mid ?? (town.s0 + town.s1) / 2;
      const dc = Math.abs(s - mid) / Math.max(1, (town.s1 - town.s0) / 2);
      return look.town[dc < 0.45 ? 0 : dc < 0.8 ? 1 : 2];
    }
  }
}

/** The model whose footprint comes nearest to d × w out of a few drawn from `kinds`. */
function fitting(rng: () => number, kinds: Weights, d: number, w: number): Building {
  let best: Building | null = null;
  let off = Infinity;
  for (let i = 0; i < 6; i++) {
    const b = building(weighted(rng(), kinds), Math.floor(rng() * 4));
    const o = Math.abs(Math.log(d / (b.front + b.back))) + Math.abs(Math.log(w / b.w));
    if (o < off) [best, off] = [b, o];
  }
  return best!;
}

/**
 * Builds the mapped houses of one town, or (without one) all that lie outside `towns`. Returns how many stand.
 * `paved`: the street has a pavement, so no wall stands on it and gardens are the town's own.
 */
export function placeHomes(site: Site, towns: readonly TownSpan[], town: TownSpan | null, paved = false): number {
  const { route, field } = site;
  const homes = homesOf(route);
  if (!homes || !site.look) return 0;
  const inside = (s: number, t: TownSpan) => s >= t.s0 - 6 && s <= t.s1 + 6;
  let standing = 0;
  const clear = paved ? FRONT + 0.05 : CLEAR;
  for (const h of homes) {
    const s = h[S];
    if (town ? !inside(s, town) : towns.some((t) => t.real && inside(s, t))) continue;
    if (site.keptEmpty(s, h[SIDE])) continue;
    const what = HOME_KINDS[h[KIND]];
    const rng = mulberry32(route.def.seed + Math.round(h[X] * 13) + Math.round(h[Z] * 7919));
    const yaw = h[YAW];
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    // (The little grey chapel is smaller than any house.)
    const tiny = what === 'greychapel';
    let d = Math.max(tiny ? 2 : 4.5, h[DEPTH]);
    const w = Math.max(tiny ? 2 : 3.6, h[WIDTH]);
    let x = h[X], z = h[Z];
    // Back from the road, straight away from it, until its walls are clear of the asphalt.
    const near = field.nearestRoad(x, z);
    const away = near ? Math.hypot(x - route.x[near.i], z - route.z[near.i]) || 1 : 1;
    const ax = near ? (x - route.x[near.i]) / away : -c;
    const az = near ? (z - route.z[near.i]) / away : sn;
    const gap = () => {
      let m = Infinity;
      for (const [u, v] of [[0.5, -0.5], [0.5, 0], [0.5, 0.5], [0, 0.5], [0, -0.5], [-0.5, 0.5], [-0.5, -0.5]]) m = Math.min(m, field.roadDistance(x + c * u * d + sn * v * w, z - sn * u * d + c * v * w));
      return m;
    };
    let g = gap();
    for (let moved = 0; g < clear && moved < BACK; moved += 0.5) {
      // A deep house gives up some of its depth before it moves far.
      if (moved > 2.5 && d > 7) d -= 0.4;
      x += ax * 0.5;
      z += az * 0.5;
      g = gap();
    }
    if (g < clear) continue;
    if (!site.free(x, z, yaw, d * 0.82, w * 0.82)) continue;
    const ground = site.survey(x, z, yaw, d, w, clear - 0.3);
    if (!ground || ground.hi - ground.lo > MAX_FALL) continue;
    if ([[0.5, 0.5], [0.5, -0.5], [-0.5, 0.5], [-0.5, -0.5]].some(([u, v]) => field.onSideRoad(x + c * u * d + sn * v * w, z - sn * u * d + c * v * w, 0.2))) continue;

    const plain = g > (town ? PLAIN_TOWN : PLAIN) && (what === 'house' || what === 'row' || what === 'block');
    const low = ['bastide', 'perched', 'stoneperched', 'stonebastide', 'comasco', 'masia', 'ranch'].some((k) => site.look!.yard.some(([q]) => q === k));
    const kinds = plain ? (low ? [['plainlow', town ? 2 : 1], ['plaintall', town && !site.look.yard.some(([q]) => q === 'ranch') ? 1 : 0]] : [['plainsteep', 1]]) as Weights : kindsFor(site, what, town, s, d, w);
    const b = fitting(rng, kinds, d, w);
    const sx = clamp(d / (b.front + b.back), ...STRETCH);
    const sz = clamp(w / b.w, ...STRETCH);
    // The door at the height of the ground in front of it, the back dug into the slope at most a storey deep.
    const front = site.ground(x + c * d * 0.5, z - sn * d * 0.5);
    const y = Math.max(ground.hi - 2.4, Math.min(ground.hi - 0.15, front + 0.05));
    const shift = ((b.front - b.back) / 2) * sx;
    const tints = { wall: pick(rng, site.look.palette.walls), roof: pick(rng, site.look.palette.roofs), accent: pick(rng, site.look.palette.accents) };
    // A plain house has the walls of the type that would stand there: stone in a stone village.
    const own = site.look.walls?.[plain ? weighted(rng(), kindsFor(site, what === 'block' ? 'house' : what, town, s, d, w)) : (b.kind as BuildingKind)];
    if (own) tints.wall = pick(rng, own);
    if (tiny) tints.roof = 0x6f6e6b;
    const m = placement(x - c * shift, y, z + sn * shift, yaw).multiply(new THREE.Matrix4().makeScale(sx, 1, sz));
    site.props.place(b.model, m, tints);
    // Its cellar shows where the ground falls away under it.
    if (y - ground.lo > 2.2) {
      const foot = new THREE.BoxGeometry(d * 0.93, y - ground.lo + 0.6, w * 0.93).translate(0, (ground.lo - 0.6 - y) / 2 + 0.2, 0).applyMatrix4(placement(x, y, z, yaw));
      site.add(foot, site.look.stone, 'rough', 0.04, 0);
    }
    site.occupy(x, z, yaw, d, w, 1.5);
    site.solid(x, z, yaw, d, w, y, b.h + 0.8);
    // A landmark is seen from the road: no trees between the two.
    if (what === 'santalessandro' && near) for (let k = 0; k <= 1; k += 0.125) for (const u of [-24, -12, 0, 12]) {
      const i = Math.max(0, Math.min(route.count - 1, near.i + Math.round(u / ROUTE_DS)));
      site.props.clearing(route.x[i] + (x - route.x[i]) * k, route.z[i] + (z - route.z[i]) * k, 7);
    }
    site.buildings++;
    standing++;
    // Its front yard is open to the road: no wood between a house and the road it stands by.
    if (!town && g < 45 && what !== 'garage') for (let q = 0; q <= g; q += 6) site.props.clearing(x + ax * (d / 2 + q) * -1, z + az * (d / 2 + q) * -1, w / 2 + 2);
    if ((!plain || paved) && what !== 'garage' && what !== 'barn' && !tiny && !(paved && what === 'block')) garden(site, rng, h, x, z, yaw, d, w, g, paved);
  }
  return standing;
}

const pick = <T>(rng: () => number, list: readonly T[]): T => list[Math.floor(rng() * list.length)];

/** Wall, hedge or fence along the road in front of a house, open at its drive, and a tree or two behind it. */
function garden(site: Site, rng: () => number, h: number[], x: number, z: number, yaw: number, d: number, w: number, gap: number, paved: boolean): void {
  const { field, route } = site;
  const side = h[SIDE] as 1 | -1;
  const c = Math.cos(yaw), sn = Math.sin(yaw);
  for (let i = 0; i < 2; i++) {
    if (rng() < 0.45) continue;
    const u = -d / 2 - 3 - rng() * 4;
    const v = (rng() - 0.5) * w;
    const tx = x + c * u + sn * v, tz = z - sn * u + c * v;
    if (field.roadDistance(tx, tz) < EDGE + 4 || field.blocksProp(tx, tz) || field.onLake(tx, tz) || field.onSideRoad(tx, tz, 1) || !site.free(tx, tz, 0, 2, 2)) continue;
    if (route.def.scenery.biome !== 'spruce') site.props.place(gardenTree(Math.floor(rng() * 4)), placement(tx, site.ground(tx, tz) - 0.05, tz, rng() * 6));
  }
  // Behind the pavement in a town, at the verge elsewhere.
  const out = paved ? FRONT + 0.4 : EDGE + 1.15;
  if (gap < out + 1.6 || gap > 26) return;
  const kind = weighted(rng(), site.look!.edges as [GardenEdge, number][]);
  const lat = side * out;
  const mid = field.nearestRoad(x, z);
  if (!mid) return;
  const s = mid.i * ROUTE_DS;
  const s0 = s - w / 2 - 3, s1 = s + w / 2 + 3;
  if (s0 < 5 || s1 > route.length - 5) return;
  // Only on ground level with the road, clear of everything built or cut there.
  for (let q = s0; q <= s1; q += 2) {
    const p = site.at(q, lat);
    if (field.onSideRoad(p.x, p.z, 0.8) || field.blocksProp(p.x, p.z) || Math.abs(site.ground(p.x, p.z) - site.roadY(q)) > 0.8) return;
  }
  // A mapped hedge or wall in front of the house is its own (placeBarriers).
  if (route.def.track?.places?.barriers?.some((q) => q.side === side && q.to > s0 && q.from < s1)) return;
  if (walled(site, s0, s1, side) || !site.freeStrip(s0, s1, out - 0.45, out + 0.55, side)) return;
  const gate = s + (rng() < 0.5 ? -1 : 1) * (w / 2 + 0.6);
  site.openAt(side, s0, s1);
  site.occupyStrip(s0, s1, out - 0.45, out + 0.55, side, 0.4);
  if (kind) {
    const model = kind === 'hedge' ? hedge() : kind === 'wall' ? gardenWall(site.look!.stone) : kind === 'rail' ? railFence() : picketFence();
    const bay = kind === 'hedge' ? 1 : 2;
    for (const [a, b] of [[s0, gate - 1.8], [gate + 1.8, s1]]) if (b - a > 1.5) site.run(model, bay, site.line(a, b, lat, bay), kind === 'hedge');
  }
  // The drive through the gate, as far as the house front.
  const end = Math.min(gap + 2, 22);
  const f = (dd: number, u: number) => site.at(gate + u, side * dd);
  if (!site.freeStrip(gate - 1.4, gate + 1.4, out + 0.65, end, side)) return;
  // (Over the pavement the kerb stays; the drive starts behind it.)
  const from = paved ? FRONT : EDGE - 0.1;
  site.add(patch(Math.max(2, Math.ceil(end / 2)), 2, (u, v) => {
    const dd = from + u * (end - from);
    const p = f(dd, (v - 0.5) * 2.8);
    const y = site.ground(p.x, p.z) + 0.035;
    return v3(p.x, paved ? y : y + (site.roadY(gate) + 0.012 - y) * (1 - smoothstep(EDGE, EDGE + 2, dd)), p.z);
  }), site.look!.drive, 'ground', 0.05);
}

/** The hedges, walls and fences the map has, each on its own line: after the houses, open where something else stands. */
export function placeBarriers(site: Site, towns: readonly TownSpan[]): number {
  const { route, field, look } = site;
  let bays = 0;
  const yard: GardenEdge | undefined = (look?.edges as [GardenEdge, number][] | undefined)?.find(([k]) => k === 'rail' || k === 'picket')?.[0];
  for (const b of route.def.track?.places?.barriers ?? []) {
    const model = b.kind === 'hedge' ? hedge() : b.kind === 'wall' ? gardenWall(look?.stone ?? 0x9a9284) : yard === 'picket' ? picketFence() : railFence();
    const bay = b.kind === 'hedge' ? 1 : 2;
    // Behind the drawn verge, or the pavement in a town: the drawn road can be wider than the real lane.
    const least = towns.some((t) => b.to >= t.s0 && b.from <= t.s1) ? FRONT + 0.35 : EDGE + 0.9;
    const line = b.x.map((x, i) => {
      const z = b.z[i], q = field.nearestRoad(x, z);
      if (!q) return [x, z];
      const rx = x - route.x[q.i], rz = z - route.z[q.i], gap = field.roadDistance(x, z), l = Math.hypot(rx, rz) || 1;
      const push = Math.max(0, least - gap);
      return [x + (rx / l) * push, z + (rz / l) * push];
    });
    for (let i = 1; i < line.length; i++) {
      const dx = line[i][0] - line[i - 1][0], dz = line[i][1] - line[i - 1][1];
      const n = Math.max(1, Math.round(Math.hypot(dx, dz) / bay));
      for (let k = 0; k < n; k++) {
        const at = (f: number) => new THREE.Vector3(line[i - 1][0] + dx * f, 0, line[i - 1][1] + dz * f);
        const p = [at(k / n), at((k + 1) / n)];
        const m = at((k + 0.5) / n);
        const s = (b.from + b.to) / 2;
        if (field.roadDistance(m.x, m.z) < least - 0.3 || field.onSideRoad(m.x, m.z, 0.6) || field.blocksProp(m.x, m.z) || field.onLake(m.x, m.z) || field.inCrag(m.x, m.z)) continue;
        if (walled(site, b.from, b.to, b.side) && Math.abs(site.ground(m.x, m.z) - site.roadY(s)) > 3) continue;
        if (!site.free(m.x, m.z, Math.atan2(dx, dz), 0.5, 0.9 * bay)) continue;
        for (const q of p) q.y = site.ground(q.x, q.z);
        if (Math.abs(p[0].y - p[1].y) > bay * 0.7) continue;
        site.run(model, bay, p, b.kind === 'hedge');
        site.props.clearing(m.x, m.z, 1.2);
        bays++;
      }
    }
  }
  return bays;
}

/** Whether a wall, a rock face or an open slope set for this road takes the verge there (SceneryDef.fixes, rocks). */
function walled(site: Site, s0: number, s1: number, side: number): boolean {
  const { fixes, crags } = site.route.def.scenery;
  const hits = (list?: readonly { from: number; to: number; side: number }[]) => !!list?.some((q) => q.side === side && s1 > q.from && s0 < q.to);
  return hits(fixes?.walls) || hits(fixes?.drops) || hits(fixes?.rails) || !!crags?.faces?.some((q) => q.side === side && s1 > q.from && s0 < q.from + q.h.length * (crags.step ?? 5));
}
