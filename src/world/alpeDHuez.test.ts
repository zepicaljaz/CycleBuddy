// Alpe d'Huez after its first two rides (Dec 2026): every spot named there, on the real height grid.
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import OBJECTS from '../routes/real/objects/alpe-dhuez-bourg-doisans.json';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROUTE_DS } from '../routes/route';
import { GRAVEYARD, HALL, inYard, LA_GARDE, MAISON, PASSAGE, placeAlpeDHuez } from './alpeDHuez';
import { placeChalets } from './chalets';
import { planCrags } from './crags';
import { concreteParapet } from './fences';
import { Props } from './props';
import { planRetainingWalls } from './retainingWalls';
import { workInput } from './roadWorks';
import { planTowns, townMask } from './scenery';
import { buildSettlements } from './settlement';
import { Site, styleFor } from './site';
import { planLift } from './skiLifts';
import { ROAD_HALF_WIDTH, TerrainField } from './terrainField';

vi.mock('./textures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./textures')>()),
  textTexture: () => new THREE.Texture(),
}));

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);

const ID = 'alpe-dhuez-bourg-doisans';
await ensureTrack(ID);
const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get(ID)!)).wide;
const { scenery, track } = route.def;
const fixes = scenery.fixes!;
const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${track!.terrain!.file}`, import.meta.url));
const dem = splitGrids(new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2), track!.terrain!.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
const towns = planTowns(route);
const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery, dem, places: track!.places, town: townMask(route, towns), ...workInput(route) });
const crags = planCrags(route, field, scenery.crags!);
field.setCrags(crags.ground);
const site = new Site(route, field, new Props(), styleFor(route));
const passage = placeAlpeDHuez(site)!;
const own = site.boxes();
buildSettlements(site, towns, [], undefined, { [-1]: [passage], [1]: [passage] });
for (const t of track!.places!.chalets!) if (!towns.some((q) => q.name === t.town)) placeChalets(site, t.town);
const walls = planRetainingWalls(route, field);

const up = Math.round(14640 / ROUTE_DS);
/** Metre of the way up and distance to the right of the road (left is negative). */
const near = (x: number, z: number): [number, number] => {
  let best = Infinity, k = 0;
  for (let i = 1; i < up; i++) {
    const d = (route.x[i] - x) ** 2 + (route.z[i] - z) ** 2;
    if (d < best) { best = d; k = i; }
  }
  const tx = route.x[k + 1] - route.x[k - 1], tz = route.z[k + 1] - route.z[k - 1];
  return [k * ROUTE_DS, Math.sign(tx * (z - route.z[k]) - tz * (x - route.x[k])) * Math.sqrt(best)];
};
interface House { m: number; lat: number; x: number; z: number; h: number }
const houses: House[] = [];
{
  const b = site.boxes();
  for (let k = own.length; k < b.length; k += 8) {
    const [m, lat] = near(b[k], b[k + 1]);
    houses.push({ m, lat, x: b[k], z: b[k + 1], h: b[k + 7] });
  }
}
const between = (from: number, to: number, side: -1 | 1, reach = 60) => houses.filter((q) => q.m >= from && q.m <= to && Math.sign(q.lat) === side && Math.abs(q.lat) < reach);
const over = (m: number, lat: number) => {
  const p = route.place(m, lat);
  return field.heightAt(p.x, p.z) - route.elevationAt(m);
};
const rockAt = (m: number, side: number) => crags.runs.some((r) => r.side === side && r.st.some((s) => Math.abs(s.i * ROUTE_DS - m) <= ROUTE_DS));
const wallNodes = walls.runs.flatMap((r) => r.nodes.map((n) => { const [m, lat] = near(n.x, n.z); return { m, lat, tier: r.tier, h: n.top - n.base }; }));
const wallAt = (m: number, side: number) => wallNodes.some((n) => Math.abs(n.m - m) < 6 && Math.sign(n.lat) === side && Math.abs(n.lat) < 6.5 && n.h > 0.8);

describe("Alpe d'Huez after its first ride", () => {
  it.each<[number, number, 1 | -1]>([
    [760, 1110, 1], [1520, 1570, -1], [2040, 2200, -1], [2200, 2330, 1], [2400, 2500, -1], [2800, 2850, 1], [3000, 3160, -1], [3880, 3930, 1],
    [4240, 4300, -1], [4990, 5050, 1], [5940, 5980, 1], [6540, 6670, -1], [6880, 7020, -1], [7080, 7280, 1], [7670, 8120, -1], [9310, 9400, 1], [10280, 10380, 1],
  ])('has rock, and no wall, at the road from %i to %i m (side %i)', (from, to, side) => {
    for (let m = from + 8; m <= to - 8; m += 4) {
      expect(rockAt(m, side), `${m} m`).toBe(true);
      expect(wallNodes.some((n) => Math.abs(n.m - m) < 3 && Math.sign(n.lat) === side && Math.abs(n.lat) < 6.5), `wall at ${m} m`).toBe(false);
    }
  });

  it.each<[number, number, 1 | -1]>([
    [1110, 1500, 1], [1570, 2040, -1], [3930, 4040, 1], [4300, 4880, -1], [5050, 5310, 1], [5980, 6390, 1], [6670, 6880, -1], [7280, 7620, 1],
  ])('has a stone wall at the road from %i to %i m (side %i)', (from, to, side) => {
    for (let m = from + 8; m <= to - 8; m += 5) expect(wallAt(m, side), `${m} m`).toBe(true);
  });

  it('has the high rock at 5.94 km, and rock that gets lower and lower from 7.08 km', () => {
    const h = (m: number) => Math.max(...crags.runs.filter((r) => r.side === 1).flatMap((r) => r.st.filter((s) => Math.abs(s.i * ROUTE_DS - m) < 6).map((s) => s.h)));
    expect(h(5960)).toBeGreaterThan(10);
    expect(h(7110)).toBeGreaterThan(h(7190));
    expect(h(7190)).toBeGreaterThan(h(7262));
  });

  it('has a concrete rail over an abyss from 3.43 to 3.84 km', () => {
    const rail = fixes.rails!.find((r) => r.kind === 'concrete' && r.from > 3000)!;
    expect([rail.from, rail.to, rail.side]).toEqual([3430, 3840, 1]);
    const g = concreteParapet();
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeGreaterThan(0.6);
    for (let m = 3460; m <= 3810; m += 10) expect(over(m, 16), `${m} m`).toBeLessThan(-10);
  });

  it('has no wall on the right at 12.0 km, only a smooth slope', () => {
    expect(wallNodes.filter((n) => n.m > 11900 && n.m < 12130 && n.lat > 0)).toEqual([]);
    for (let m = 11940; m <= 12100; m += 10) {
      for (let lat = 6; lat < 40; lat += 2) expect(Math.abs(over(m, lat + 2) - over(m, lat)), `${m} m, ${lat} m out`).toBeLessThan(2.6);
    }
  });

  it('starts among trees and single houses, not in a town', () => {
    expect(fixes.homes!["Bourg-d'Oisans"].length).toBeLessThan(35);
    const start = houses.filter((q) => q.m < 720);
    expect(start.length).toBeGreaterThan(15);
    expect(start.length).toBeLessThan(35);
    // The nearest is a front garden away.
    for (const q of start) expect(Math.abs(q.lat)).toBeGreaterThan(9);
    const trees = fixes.trees!.filter((t) => t.to <= 760);
    expect(trees.reduce((n, t) => n + t.count, 0)).toBeGreaterThan(200);
  });

  it('has houses where Huez and the resort have them, and only there', () => {
    expect(between(5440, 5550, -1, 40).length).toBeGreaterThanOrEqual(2);
    expect(between(8700, 9110, -1).length).toBeGreaterThan(20);
    expect(between(8700, 9110, 1)).toEqual([]);
    expect(between(9440, 9670, -1).length + between(9440, 9670, 1).length).toBeGreaterThan(20);
    expect(between(9890, 10020, -1).length + between(9890, 10020, 1).length).toBeGreaterThan(4);
    expect(between(11540, 11710, 1, 90).length).toBeGreaterThan(5);
    expect(between(11540, 11710, -1, 90)).toEqual([]);
    for (const side of [-1, 1] as const) for (let m = 12420; m < 14400; m += 330) expect(between(m, m + 330, side, 80).length, `${m} m, side ${side}`).toBeGreaterThan(0);
  });

  it('keeps every building off the road', () => {
    const b = site.boxes();
    for (let k = 0; k < b.length; k += 8) {
      const [x, z, c, s, hd, hw] = b.subarray(k, k + 6);
      for (const u of [-1, -0.5, 0, 0.5, 1]) for (const v of [-1, 0, 1]) {
        const px = x + c * hd * u + s * hw * v, pz = z - s * hd * u + c * hw * v;
        expect(field.roadDistance(px, pz), `box ${k / 8} at ${near(x, z)}`).toBeGreaterThan(4.6);
      }
    }
  });

  it('puts the inn, the churches, the hall and the hotel at their mapped places', () => {
    const [inn, innLat] = near(LA_GARDE.inn.x, LA_GARDE.inn.z);
    expect(inn).toBeGreaterThan(3240);
    expect(inn).toBeLessThan(3310);
    expect(innLat).toBeGreaterThan(15);
    expect(near(LA_GARDE.church.x, LA_GARDE.church.z)[1]).toBeGreaterThan(15);
    for (const [x, z] of GRAVEYARD) expect(field.roadDistance(x, z)).toBeGreaterThan(6.5);
    expect(inYard(92.35, 81.6)).toBe(true);
    expect(near(98, 104)[0]).toBeGreaterThan(8150);
    expect(near(HALL.x + 8, HALL.z - 8)[0]).toBeGreaterThan(10800);
    expect(near(HALL.x + 8, HALL.z - 8)[0]).toBeLessThan(10840);
    const [hotel, side] = near(MAISON.x, MAISON.z);
    expect(hotel).toBeGreaterThan(PASSAGE.to);
    expect(hotel).toBeLessThan(13010);
    expect(side).toBeLessThan(-10);
  });

  it('has no hill round the passage: open ground up to it and houses on the right after it', () => {
    expect(route.works ?? []).not.toContainEqual(expect.objectContaining({ kind: 'tunnel' }));
    for (let m = 12600; m <= 12870; m += 10) {
      expect(over(m, -26), `${m} m left`).toBeLessThan(7.5);
      expect(over(m, 26), `${m} m right`).toBeLessThan(0.5);
    }
    for (let m = PASSAGE.from; m <= PASSAGE.to; m += 3) for (const lat of [-5, 0, 5]) expect(over(m, lat), `${m} m`).toBeLessThan(0.3);
    expect(between(12930, 13110, 1).length).toBeGreaterThan(2);
  });

  // The second ride (Dec 2026).
  it('falls away beside the road where the ride asked for an abyss, with a concrete rail on the right', () => {
    for (let m = 1130; m <= 1450; m += 10) for (const lat of [-16, -22, -30, -40]) expect(over(m, lat), `${m} m, ${lat}`).toBeLessThan(-10);
    for (let m = 2000; m <= 2150; m += 10) for (const lat of [16, 22, 30, 40]) expect(over(m, lat), `${m} m, ${lat}`).toBeLessThan(-10);
    expect(fixes.rails).toContainEqual(expect.objectContaining({ from: 1978, to: 2186, side: 1, kind: 'concrete' }));
    expect(wallNodes.filter((n) => (n.m > 1110 && n.m < 1470 && n.lat < 0 && n.lat > -12) || (n.m > 1985 && n.m < 2175 && n.lat > 0 && n.lat < 12))).toEqual([]);
  });

  it('has one rail without a gap above the road below at 7.12 km, and rock running into the wall under it', () => {
    expect(fixes.rails).toContainEqual(expect.objectContaining({ from: 7084, to: 7300, side: -1, kind: 'concrete' }));
    // Its posts stand clear of the road below, and nothing down there reaches up to the asphalt.
    for (let m = 7086; m < 7298; m += 2) {
      const p = route.place(m, -(ROAD_HALF_WIDTH + 1.7));
      expect(field.roadDistance(p.x, p.z), `${m} m`).toBeGreaterThan(ROAD_HALF_WIDTH + 0.8);
      expect(field.heightAt(p.x, p.z) - route.elevationAt(m), `${m} m`).toBeLessThan(0.4);
    }
    const rock = crags.runs.filter((r) => r.side === -1).flatMap((r) => r.st.map((q) => q.i * ROUTE_DS)).filter((m) => m > 6990 && m < 7060);
    const wall = wallNodes.filter((n) => n.m > 7000 && n.m < 7070 && n.lat < 0 && n.lat > -7).map((n) => n.m);
    expect(Math.min(...wall)).toBeLessThanOrEqual(Math.max(...rock));
  });

  it('has no motorhome over the drop at 1.65 km and no side road at 10.80 km', () => {
    const b = site.boxes();
    for (let k = 0; k < b.length; k += 8) {
      const [m, lat] = near(b[k], b[k + 1]);
      expect(m > 1600 && m < 1700 && lat > 0 && lat < 20, `box at ${m} m`).toBe(false);
    }
    expect(fixes.noMotorhomes).toContainEqual(expect.objectContaining({ from: 1600, to: 1700, side: 1 }));
    // An empty list: the rules put no road of their own there either.
    expect(route.def.sideRoads).toEqual([]);
  });

  it('has room between the houses of Huez', () => {
    const huez = track!.places!.chalets!.find((t) => t.town === 'Huez')!.houses.map((h) => h.parts[0]);
    expect(huez.length).toBeLessThan(35);
    huez.forEach(([x, z], i) => huez.slice(i + 1).forEach(([u, v]) => expect(Math.hypot(x - u, z - v)).toBeGreaterThan(18)));
  });

  it('has the hillside, not a bank, against the houses at 11.65 km', () => {
    for (let m = 11550; m <= 11710; m += 10) for (let lat = 10; lat < 60; lat += 4) expect(over(m, lat + 4) - over(m, lat), `${m} m, ${lat}`).toBeLessThan(2.6);
  });

  it('has no house of the resort in the air', () => {
    const b = site.boxes();
    for (let k = 0; k < b.length; k += 8) {
      const [x, z, c, s, hd, hw, floor] = b.subarray(k, k + 7);
      const [m, lat] = near(x, z);
      if (m < 11500 || m > 13200 || Math.abs(lat) > 90 || (m > PASSAGE.from - 30 && m < PASSAGE.to + 60 && Math.abs(lat) < 40)) continue;
      let low = Infinity;
      for (const u of [-1, -0.5, 0, 0.5, 1]) for (const v of [-1, 0, 1]) low = Math.min(low, field.heightAt(x + c * hd * u + s * hw * v, z - s * hd * u + c * hw * v));
      // (The stone goes 3 m into the ground.)
      expect(floor - low, `box at ${m} m, ${lat.toFixed(0)}`).toBeLessThan(2);
    }
  });

  it('ends the footbridge at 12.89 km in a house', () => {
    const p = route.place(PASSAGE.from + 3.2, PASSAGE.right - 1);
    const at = [p.x + 0.3536 * 46, p.z + 0.9354 * 46];
    const b = site.boxes();
    let found = 0;
    for (let k = 0; k < b.length; k += 8) if (Math.hypot(b[k] - at[0], b[k + 1] - at[1]) < 3) found = b[k + 6] + b[k + 7] - route.elevationAt(PASSAGE.from);
    // Its roof is a floor and more over the deck.
    expect(found).toBeGreaterThan(5.9 + 5);
  });

  it('has the real ski lifts, with no tower on the road', () => {
    const names = OBJECTS.lifts.map((l) => l.name);
    for (const n of ['Huez Express', 'Grande Sure', 'Télécentre', 'Rif Nel', 'Alpe Express', 'Signal', 'Poutran']) expect(names, n).toContain(n);
    for (const l of OBJECTS.lifts) {
      const hall = (x: number, z: number) => Math.hypot(HALL.x - x, HALL.z - z) < fixes.liftHalls![0].reach;
      if (l.points.every(([x, z]) => hall(x, z))) continue;
      for (const n of planLift(l.points as [number, number][], l.kind as 'chair', field)) if (!hall(n.x, n.z)) expect(field.roadDistance(n.x, n.z), `${l.name}`).toBeGreaterThanOrEqual(7.5);
    }
  });
});
