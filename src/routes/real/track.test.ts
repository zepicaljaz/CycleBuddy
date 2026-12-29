import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getRoute, ROUTE_DS, SURFACE_CONCRETE, type Route } from '../route';
import { REAL_CLIMB_MAP } from './data';
import { ensureAllTracks, hasRealRoad, realClimbRoute } from './build';
import { findHairpins } from '../../world/climbs';
import { planTowns } from '../../world/scenery';
import { ChunkBuilder } from '../../world/terrainChunk';
import { BORE_CROWN, DECK_HALF, ROAD_HALF_WIDTH, TerrainField } from '../../world/terrainField';
import { workInput } from '../../world/roadWorks';
import { ventouxAntennaGroup } from '../../world/ventouxAntenna';
import { splitGrids } from './terrain';

// Real-road tracks load on demand in the game (routes/real/build.ts); these tests build them synchronously.
await ensureAllTracks();

/**
 * The road's published climb, from the foot of its profile. The game may time it from further
 * up (`timedFromKm`, checked in "timed start lines"); the road itself is measured from here.
 */
function publishedClimb(route: Route) {
  const climb = route.climbs[0];
  const startElevation = route.elevationAt(climb.foot);
  const length = climb.end - climb.foot;
  const gain = climb.summitElevation - startElevation;
  return { ...climb, start: climb.foot, startElevation, length, gain, avgGrade: gain / length };
}

describe('timed start lines on the real roads', () => {
  // Metres past the foot of the published profile.
  for (const [id, past] of [
    ['vrsic-kranjska-gora', 0],
    ['alpe-dhuez-bourg-doisans', 700],
    ['stelvio-prato', 1000],
    ['ventoux-bedoin', 1290],
    ['krvavec-cerklje', 310],
    ['tourmalet-luz', 0],
    ['galibier-valloire', 0],
    ['angliru-la-vega', 0],
    ['giau-selva', 0],
    ['gavia-ponte-di-legno', 0],
    ['madeleine-la-chambre', 0],
    ['tre-cime-misurina', 381],
    ['gamoniteiro-pola-de-lena', 0],
    ['bola-del-mundo-navacerrada', 0],
    ['zoncolan-ovaro', 0],
    ['hautacam-ayros-arbouix', 0],
    ['monte-grappa-semonzo', 0],
    ['fedaia-caprile', 500],
    ['mangart-log-pod-mangartom', 0],
    ['covadonga-cangas', 5000],
    ['mortirolo-mazzo', 0],
    ['bonette-jausiers', 970],
    ['loze-brides-les-bains', 0],
    ['los-machucos-bustablado', 230],
  ] as const) {
    it(`${id} is timed from ${past} m up its profile`, () => {
      const climb = getRoute(realClimbRoute(REAL_CLIMB_MAP.get(id)!)).climbs[0];
      expect(Math.abs(climb.start - climb.foot - past)).toBeLessThan(15);
    });
  }

  it('times Vršič from the Pišnica bridge, not from the road into Kranjska Gora', () => {
    const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('vrsic-kranjska-gora')!));
    const climb = route.climbs[0];
    expect(climb.start).toBe(route.sectionStart[1]);
    expect(climb.start).toBeGreaterThan(1400);
    expect(climb.startElevation).toBeCloseTo(850, -1);
  });
});

describe('Vršič on its real road', () => {
  const c = REAL_CLIMB_MAP.get('vrsic-kranjska-gora')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);

  it('uses the OpenStreetMap line', () => {
    expect(hasRealRoad(c.id)).toBe(true);
    expect(def.track).toBeDefined();
  });

  it('starts on the way out of Kranjska Gora and keeps the published climb from the bridge', () => {
    expect(climb.start).toBe(route.sectionStart[1]);
    expect(route.y[0]).toBeLessThan(850);
    const published = route.def.sections[1].length;
    expect(Math.abs(published - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.02);
    const bridge = route.section.findIndex((s) => s === 1);
    expect(route.y[bridge]).toBeCloseTo(850, -1);
    expect(climb.summitElevation).toBeCloseTo(1611, -1);
    expect(Math.abs(climb.summitElevation - route.y[bridge] - c.gain)).toBeLessThan(12);
    expect(planTowns(route).some((t) => t.s0 < 800)).toBe(false);
  });

  it('puts Lake Jasna and both parking lots beside the road, in valley order', () => {
    const places = def.track!.places!;
    expect(places.lakes.map((l) => l.name)).toEqual(['Jasna']);
    expect(places.lots.map((l) => l.name)).toEqual(['Ajdovska deklica', 'Erjavčeva koča']);
    const near = (xs: number[], zs: number[]) => {
      let d = Infinity;
      let y = 0;
      let s = 0;
      for (let k = 0; k < xs.length; k++) {
        for (let i = 0; i < route.count; i += 2) {
          const dist = Math.hypot(route.x[i] - xs[k], route.z[i] - zs[k]);
          if (dist < d) {
            d = dist;
            y = route.y[i];
            s = i * ROUTE_DS;
          }
        }
      }
      return { d, y, s };
    };
    const lake = places.lakes[0];
    const water = near(lake.x, lake.z);
    const viewpoint = near(places.lots[0].x, places.lots[0].z);
    const hut = near(places.lots[1].x, places.lots[1].z);
    const bridge = route.sectionStart[1];
    const level = lake.level ?? 0;
    expect(level).toBeGreaterThan(820);
    expect(level).toBeLessThan(850);
    expect(water.d).toBeLessThan(40);
    expect(water.y).toBeGreaterThan(820);
    expect(water.y).toBeLessThan(860);
    expect(water.s).toBeGreaterThan(400);
    expect(water.s).toBeLessThan(700);
    expect(water.s).toBeLessThan(bridge);
    expect(viewpoint.d).toBeLessThan(15);
    expect(viewpoint.y).toBeGreaterThan(1200);
    expect(viewpoint.y).toBeLessThan(1480);
    expect(viewpoint.s).toBeGreaterThan(bridge);
    expect(hut.d).toBeLessThan(40);
    expect(hut.y).toBeGreaterThan(1450);
    expect(hut.y).toBeLessThan(1580);
    expect(hut.s).toBeGreaterThan(viewpoint.s);
    expect(hut.s).toBeLessThan(climb.end);

    const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: def.seed, scenery: def.scenery, places });
    let wetH = Infinity;
    const x0 = Math.min(...lake.x);
    const x1 = Math.max(...lake.x);
    const z0 = Math.min(...lake.z);
    const z1 = Math.max(...lake.z);
    for (let x = x0; x <= x1; x += 8) {
      for (let z = z0; z <= z1; z += 8) {
        if (!field.overWater(x, z)) continue;
        if (field.roadDistance(x, z) < ROAD_HALF_WIDTH + 12) continue;
        wetH = Math.min(wetH, field.heightAt(x, z));
      }
    }
    expect(wetH).toBeLessThan(level - 0.4);
    const roadNearLake = Math.round(water.s / ROUTE_DS);
    expect(field.heightAt(route.x[roadNearLake], route.z[roadNearLake])).toBeGreaterThan(level - 0.5);
    const hutLot = places.lots[1];
    let onHut = false;
    for (let x = Math.min(...hutLot.x); x <= Math.max(...hutLot.x) && !onHut; x += 4) {
      for (let z = Math.min(...hutLot.z); z <= Math.max(...hutLot.z); z += 4) {
        if (field.onLot(x, z) && field.roadDistance(x, z) > ROAD_HALF_WIDTH + 2) {
          onHut = true;
          expect(Math.abs(field.heightAt(x, z) - hut.y)).toBeLessThan(8);
        }
      }
    }
    expect(onHut).toBe(true);
  });

  it('has the 24 numbered hairpins, counting up from the foot', () => {
    const pins = findHairpins(route, climb);
    expect(pins.length).toBe(24);
    expect(pins[0].number).toBe(1);
    expect(pins[0].idx).toBeLessThan(pins[pins.length - 1].idx);
  });

  it('closes the lap and never jumps', () => {
    let worst = 0;
    for (let i = 0; i < route.count; i++) {
      const j = (i + 1) % route.count;
      worst = Math.max(worst, Math.hypot(route.x[j] - route.x[i], route.z[j] - route.z[i]));
    }
    expect(worst).toBeLessThan(2.5);
    expect(Math.max(...Array.from(route.grade, Math.abs))).toBeLessThan(0.16);
  });
});

describe("Alpe d'Huez on its real road", () => {
  const c = REAL_CLIMB_MAP.get('alpe-dhuez-bourg-doisans')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);

  it('uses the OpenStreetMap line', () => {
    expect(hasRealRoad(c.id)).toBe(true);
    expect(def.track).toBeDefined();
    expect(def.track?.hairpins).toBe('down');
  });

  it('keeps the published length, start and summit', () => {
    expect(Math.abs(climb.length - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.02);
    expect(climb.startElevation).toBeCloseTo(728, -1);
    expect(climb.summitElevation).toBeCloseTo(1840, -1);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(20);
  });

  it('numbers 21 hairpins down to 1 at the top', () => {
    const pins = findHairpins(route, climb);
    expect(pins.length).toBe(21);
    expect(pins[0].number).toBe(21);
    expect(pins[pins.length - 1].number).toBe(1);
    expect(pins[0].idx).toBeLessThan(pins[pins.length - 1].idx);
    // Altitudes published by the resort for bends 21, 17, 15, 12 and 1.
    const at = (n: number) => route.y[pins.find((p) => p.number === n)!.idx];
    for (const [n, elev] of [[21, 806], [17, 965], [15, 1025], [12, 1161], [1, 1713]] as const) {
      expect(Math.abs(at(n) - elev), `bend ${n}`).toBeLessThan(25);
    }
    const along = pins.map((p) => (p.idx - Math.floor(climb.start / ROUTE_DS)) * ROUTE_DS);
    for (let i = 1; i < along.length; i++) expect(along[i] - along[i - 1]).toBeGreaterThan(80);
  });

  it("has Bourg-d'Oisans at the foot and a small resort at the top", () => {
    const towns = planTowns(route);
    const foot = towns.find((t) => t.name === "Bourg-d'Oisans");
    const top = towns.find((t) => t.name === "L'Alpe d'Huez");
    expect(foot).toBeDefined();
    expect(foot!.s0).toBeLessThan(50);
    // Extents are the real streets (src/routes/real/towns/): the D 211 runs past houses to ~700 m,
    // and the resort is ridden through from its first houses at 12.34 km (`fixes.townFrom`).
    expect(foot!.s1).toBeGreaterThan(400);
    expect(foot!.s1).toBeLessThan(760);
    expect(top).toBeDefined();
    expect(top!.s0).toBeGreaterThan(climb.length - 2300);
    expect(top!.s1).toBeLessThanOrEqual(climb.length + 40);
    expect(top!.s1 - top!.s0).toBeGreaterThan(400);
    expect(top!.s1 - top!.s0).toBeLessThan(2300);
  });

  it('closes the lap and never jumps', () => {
    let worst = 0;
    for (let i = 0; i < route.count; i++) {
      const j = (i + 1) % route.count;
      worst = Math.max(worst, Math.hypot(route.x[j] - route.x[i], route.z[j] - route.z[i]));
    }
    expect(worst).toBeLessThan(2.5);
    expect(Math.max(...Array.from(route.grade, Math.abs))).toBeLessThan(0.16);
  });
});

describe('Passo dello Stelvio from Prato on its real road', () => {
  const c = REAL_CLIMB_MAP.get('stelvio-prato')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);

  it('uses the OpenStreetMap line of the SS 38', () => {
    expect(hasRealRoad(c.id)).toBe(true);
    expect(def.track).toBeDefined();
    expect(def.track?.hairpins).toBe('down');
  });

  it('keeps the published length, start, summit and gain', () => {
    expect(Math.abs(climb.length - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.02);
    expect(climb.startElevation).toBeCloseTo(916, 0);
    expect(climb.summitElevation).toBeCloseTo(2758, 0);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(5);
  });

  it('rides each published kilometre at that gradient', () => {
    const i0 = Math.floor(climb.start / ROUTE_DS);
    for (let k = 0; k < c.kmGrades.length - 1; k++) {
      const a = i0 + Math.round((k * 1000) / ROUTE_DS);
      const b = i0 + Math.round(((k + 1) * 1000) / ROUTE_DS);
      const grade = ((route.y[b] - route.y[a]) / ((b - a) * ROUTE_DS)) * 100;
      expect(Math.abs(grade - c.kmGrades[k]), `km ${k}`).toBeLessThan(0.35);
    }
  });

  it('numbers 48 hairpins down to 1 at the pass', () => {
    const pins = findHairpins(route, climb);
    expect(pins.length).toBe(48);
    expect(pins[0].number).toBe(48);
    expect(pins[pins.length - 1].number).toBe(1);
    const along = pins.map((p) => (p.idx - Math.floor(climb.start / ROUTE_DS)) * ROUTE_DS);
    for (let i = 1; i < along.length; i++) expect(along[i]).toBeGreaterThan(along[i - 1]);
    // 48 and 47 are the pair after Gomagoi, before Trafoi. 1 is the last bend before the pass.
    const gomagoi = planTowns(route).find((t) => t.name === 'Gomagoi')!;
    const trafoi = planTowns(route).find((t) => t.name === 'Trafoi')!;
    expect(climb.start + along[0]).toBeGreaterThan(gomagoi.s1);
    expect(climb.start + along[0]).toBeLessThan(trafoi.s0);
    expect(along[1] - along[0]).toBeLessThan(200);
    expect(along[along.length - 1]).toBeGreaterThan(climb.length - 800);
    // 46 and 45 are the two bends in Trafoi.
    expect(climb.start + along[2]).toBeGreaterThan(trafoi.s0 - 200);
    expect(climb.start + along[3]).toBeLessThan(trafoi.s1 + 250);
  });

  it('has Prato at the foot, then Ponte, Gomagoi and Trafoi', () => {
    const towns = planTowns(route);
    const at = (name: string) => towns.find((t) => t.name === name)!;
    const prato = at('Prato allo Stelvio');
    // The real street (OpenStreetMap houses along the SS 38): from the Spondigna side through the village.
    expect(prato.s1 - prato.s0).toBeLessThan(1900);
    expect(prato.s0).toBeGreaterThan(500);
    expect(prato.s0).toBeLessThan(climb.start + 200);
    expect(prato.s1).toBeGreaterThan(climb.start);
    expect(at('Ponte di Stelvio').s0).toBeGreaterThan(5000);
    expect(at('Ponte di Stelvio').s1).toBeLessThan(6500);
    expect(at('Gomagoi').s0).toBeGreaterThan(7000);
    expect(at('Gomagoi').s1).toBeLessThan(9000);
    expect(at('Trafoi').s0).toBeGreaterThan(11000);
    expect(at('Trafoi').s1).toBeLessThan(13000);
  });

  it('closes the lap and never jumps', () => {
    let worst = 0;
    for (let i = 0; i < route.count; i++) {
      const j = (i + 1) % route.count;
      worst = Math.max(worst, Math.hypot(route.x[j] - route.x[i], route.z[j] - route.z[i]));
    }
    expect(worst).toBeLessThan(2.5);
    expect(Math.max(...Array.from(route.grade, Math.abs))).toBeLessThan(0.16);
  });
});

describe('Mont Ventoux from Bédoin on its real road', () => {
  const c = REAL_CLIMB_MAP.get('ventoux-bedoin')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);
  const origin = (def.track as { origin?: { lat: number; lon: number } }).origin!;
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const xz = (lat: number, lon: number) => ({
    x: rad(lon - origin.lon) * Math.cos(rad(origin.lat)) * R,
    z: -rad(lat - origin.lat) * R,
  });
  /** Closest sample on the way up. */
  const nearest = (lat: number, lon: number) => {
    const p = xz(lat, lon);
    const a = Math.floor(climb.start / ROUTE_DS);
    const b = Math.floor(climb.end / ROUTE_DS);
    let d = Infinity;
    let idx = a;
    for (let i = a; i <= b; i++) {
      const dist = Math.hypot(route.x[i] - p.x, route.z[i] - p.z);
      if (dist < d) {
        d = dist;
        idx = i;
      }
    }
    return { d, idx, along: (idx - a) * ROUTE_DS, y: route.y[idx] };
  };

  it('uses the OpenStreetMap line of the D 974', () => {
    expect(hasRealRoad(c.id)).toBe(true);
    expect(def.track).toBeDefined();
    expect(def.scenery.biome).toBe('limestone');
    expect(def.scenery.treeline).toBe(1500);
    expect(def.scenery.screeLine).toBe(1520);
    expect(planTowns(route)).toEqual([]);
  });

  it('keeps the published length, start, summit and each kilometre', () => {
    expect(Math.abs(climb.length - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.02);
    expect(climb.startElevation).toBeCloseTo(314, 0);
    expect(climb.summitElevation).toBeCloseTo(1903, 0);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(8);
    const i0 = Math.floor(climb.start / ROUTE_DS);
    for (let k = 0; k < c.kmGrades.length - 1; k++) {
      const a = i0 + Math.round((k * 1000) / ROUTE_DS);
      const b = i0 + Math.round(((k + 1) * 1000) / ROUTE_DS);
      const grade = ((route.y[b] - route.y[a]) / ((b - a) * ROUTE_DS)) * 100;
      expect(Math.abs(grade - c.kmGrades[k]), `km ${k + 1}`).toBeLessThan(0.35);
    }
  });

  it('passes the real bends and the chalet, and stops at the road summit', () => {
    // The roundabout where the D 974 leaves the D 19, the two named bends,
    // the road at Chalet Reynard, and the vertex at the top of the road.
    const start = nearest(44.1252611, 5.180346);
    const esteve = nearest(44.11354, 5.23971);
    const bois = nearest(44.12874, 5.28376);
    const chalet = nearest(44.15217, 5.31874);
    const summit = nearest(44.1733027, 5.2784022);
    expect(start.d).toBeLessThan(20);
    expect(start.along).toBeLessThan(40);
    expect(start.y).toBeCloseTo(314, 0);
    expect(esteve.d, 'Saint-Estève').toBeLessThan(25);
    expect(esteve.along).toBeGreaterThan(5400);
    expect(esteve.along).toBeLessThan(6000);
    expect(esteve.y).toBeGreaterThan(520);
    expect(esteve.y).toBeLessThan(570);
    expect(bois.d, 'Virage du Bois').toBeLessThan(25);
    expect(bois.along).toBeGreaterThan(10000);
    expect(bois.along).toBeLessThan(10800);
    expect(bois.y).toBeGreaterThan(960);
    expect(bois.y).toBeLessThan(1040);
    expect(chalet.d, 'Chalet Reynard').toBeLessThan(30);
    expect(chalet.along).toBeGreaterThan(14800);
    expect(chalet.along).toBeLessThan(15600);
    expect(chalet.along).toBeGreaterThan(esteve.along);
    expect(summit.d).toBeLessThan(20);
    expect(summit.y).toBeCloseTo(1903, 0);
    expect(climb.end - summit.idx * ROUTE_DS).toBeLessThan(40);
    // The north road toward Malaucène is not part of the ride.
    const malaucene = xz(44.173, 5.132);
    let west = Infinity;
    for (let i = 0; i < route.count; i += 4) west = Math.min(west, Math.hypot(route.x[i] - malaucene.x, route.z[i] - malaucene.z));
    expect(west).toBeGreaterThan(3000);
  });

  it('turns at the summit and comes back down the same road', () => {
    const up = Math.floor((climb.start + 8000) / ROUTE_DS);
    let back = Infinity;
    for (let i = Math.floor(climb.end / ROUTE_DS) + 20; i < route.count; i += 2) {
      back = Math.min(back, Math.hypot(route.x[i] - route.x[up], route.z[i] - route.z[up]));
    }
    expect(back).toBeLessThan(6);
    expect(route.y[Math.floor(climb.end / ROUTE_DS)]).toBeCloseTo(1903, 0);
  });

  it('closes the lap and never jumps', () => {
    let worst = 0;
    for (let i = 0; i < route.count; i++) {
      const j = (i + 1) % route.count;
      worst = Math.max(worst, Math.hypot(route.x[j] - route.x[i], route.z[j] - route.z[i]));
    }
    expect(worst).toBeLessThan(2.5);
    expect(Math.max(...Array.from(route.grade, Math.abs))).toBeLessThan(0.16);
  });

  it('stands the transmitter off the road on the summit knob', () => {
    const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: def.seed, scenery: def.scenery });
    const group = ventouxAntennaGroup(route, field);
    expect(group?.name).toBe('ventoux-antenna');
    const box = new THREE.Box3().setFromObject(group!);
    expect(box.max.y - box.min.y).toBeGreaterThan(60);
    const cx = (box.min.x + box.max.x) / 2;
    const cz = (box.min.z + box.max.z) / 2;
    let d = Infinity;
    const a = Math.floor((climb.end - 120) / ROUTE_DS);
    const b = Math.min(route.count - 1, Math.ceil((climb.end + 280) / ROUTE_DS));
    for (let i = a; i <= b; i++) d = Math.min(d, Math.hypot(route.x[i] - cx, route.z[i] - cz));
    expect(d).toBeGreaterThan(ROAD_HALF_WIDTH + 8);
    expect(d).toBeLessThan(50);
    const peak = xz(44.17396, 5.2784);
    expect(Math.hypot(cx - peak.x, cz - peak.z)).toBeLessThan(90);
    expect(box.min.y).toBeGreaterThan(climb.summitElevation - 40);
    expect(box.max.y).toBeGreaterThan(climb.summitElevation + 50);
    expect(ventouxAntennaGroup(getRoute(realClimbRoute(REAL_CLIMB_MAP.get('vrsic-kranjska-gora')!)), field)).toBeNull();
  });
});

describe('Col du Tourmalet from Luz-Saint-Sauveur on its real road', () => {
  const c = REAL_CLIMB_MAP.get('tourmalet-luz')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);
  const origin = (def.track as { origin?: { lat: number; lon: number } }).origin!;
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const xz = (lat: number, lon: number) => ({
    x: rad(lon - origin.lon) * Math.cos(rad(origin.lat)) * R,
    z: -rad(lat - origin.lat) * R,
  });
  const nearest = (lat: number, lon: number) => {
    const p = xz(lat, lon);
    const a = Math.floor(climb.start / ROUTE_DS);
    const b = Math.floor(climb.end / ROUTE_DS);
    let d = Infinity;
    let idx = a;
    for (let i = a; i <= b; i++) {
      const dist = Math.hypot(route.x[i] - p.x, route.z[i] - p.z);
      if (dist < d) {
        d = dist;
        idx = i;
      }
    }
    return { d, idx, along: (idx - a) * ROUTE_DS, y: route.y[idx] };
  };

  it('uses the OpenStreetMap line of the D 918', () => {
    expect(hasRealRoad(c.id)).toBe(true);
    expect(def.track).toBeDefined();
    expect(def.track?.hairpins).toBe('up');
  });

  it('keeps the published length, start, summit and each kilometre', () => {
    expect(Math.abs(climb.length - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.02);
    expect(climb.startElevation).toBeCloseTo(711, 0);
    expect(climb.summitElevation).toBeCloseTo(2115, 0);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(12);
    const i0 = Math.floor(climb.start / ROUTE_DS);
    // The published kilometres are laid along the real line, which is 0.9% shorter.
    const scale = climb.length / (c.lengthKm * 1000);
    for (let k = 0; k < c.kmGrades.length; k++) {
      const a = i0 + Math.round((k * 1000 * scale) / ROUTE_DS);
      const endM = Math.min((k + 1) * 1000, c.lengthKm * 1000) * scale;
      const b = i0 + Math.round(endM / ROUTE_DS);
      const grade = ((route.y[b] - route.y[a]) / ((b - a) * ROUTE_DS)) * 100;
      expect(Math.abs(grade - c.kmGrades[k]), `km ${k + 1}`).toBeLessThan(0.35);
    }
  });

  it('follows the D 918 through Barèges and stops on the pass', () => {
    const start = nearest(42.8732265, -0.0032656);
    const esterre = nearest(42.8749, 0.00608);
    const ramond = nearest(42.896581, 0.0643815);
    const bareges = nearest(42.89588, 0.06224);
    const superBareges = nearest(42.90528, 0.13155);
    const summit = nearest(42.9083884, 0.145297);
    expect(start.d).toBeLessThan(25);
    expect(start.along).toBeLessThan(40);
    expect(start.y).toBeCloseTo(711, 0);
    expect(esterre.d, 'Esterre').toBeLessThan(30);
    expect(esterre.along).toBeGreaterThan(700);
    expect(esterre.along).toBeLessThan(1100);
    expect(esterre.y).toBeGreaterThan(720);
    expect(esterre.y).toBeLessThan(820);
    expect(ramond.d, 'Rue Ramond').toBeLessThan(20);
    expect(ramond.along).toBeGreaterThan(bareges.along);
    expect(ramond.y).toBeGreaterThan(1120);
    expect(ramond.y).toBeLessThan(1280);
    expect(bareges.d, 'Barèges').toBeLessThan(45);
    expect(bareges.along).toBeGreaterThan(6800);
    expect(bareges.along).toBeLessThan(7600);
    expect(superBareges.d, 'the road above Barèges').toBeLessThan(60);
    expect(superBareges.along).toBeGreaterThan(13500);
    expect(superBareges.along).toBeLessThan(15000);
    expect(superBareges.y).toBeGreaterThan(1650);
    expect(superBareges.y).toBeLessThan(1800);
    expect(summit.d).toBeLessThan(20);
    expect(summit.y).toBeCloseTo(2115, 0);
    expect(climb.end - summit.idx * ROUTE_DS).toBeLessThan(50);
    const mongie = xz(42.9102, 0.175);
    let east = Infinity;
    for (let i = 0; i < route.count; i += 4) east = Math.min(east, Math.hypot(route.x[i] - mongie.x, route.z[i] - mongie.z));
    expect(east).toBeGreaterThan(1500);
  });

  it('has Luz, Esterre, Cabadur and Barèges, and no town above it', () => {
    const towns = planTowns(route);
    const at = (name: string) => towns.find((t) => t.name === name)!;
    const luz = at('Luz-Saint-Sauveur');
    const esterre = at('Esterre');
    const cabadur = at('Cabadur');
    const bareges = at('Barèges');
    expect(towns.map((t) => t.name)).toEqual(['Luz-Saint-Sauveur', 'Esterre', 'Cabadur', 'Barèges']);
    expect(luz.s0).toBeLessThan(40);
    expect(luz.s1).toBeGreaterThan(400);
    expect(luz.s1).toBeLessThan(600);
    expect(esterre.s0).toBeGreaterThan(luz.s1);
    expect(esterre.s0).toBeGreaterThan(580);
    expect(esterre.s1).toBeLessThan(1200);
    expect(cabadur.s0).toBeGreaterThan(5000);
    expect(cabadur.s1).toBeLessThan(6500);
    expect(bareges.s0).toBeGreaterThan(cabadur.s1);
    // The real street: Barèges's houses line the D 918 for about 1.4 km.
    expect(bareges.s0).toBeGreaterThan(6400);
    expect(bareges.s1).toBeLessThan(7900);
    expect(bareges.s1 - bareges.s0).toBeLessThan(1450);
    const luzY = route.y[Math.round(luz.s0 / ROUTE_DS)];
    const baregesY = route.y[Math.round(((bareges.s0 + bareges.s1) / 2) / ROUTE_DS)];
    expect(luzY).toBeCloseTo(711, -1);
    expect(baregesY).toBeGreaterThan(1100);
    expect(baregesY).toBeLessThan(1280);
    expect(def.scenery.treeline).toBe(1280);
    expect(def.scenery.forestDensity).toBeCloseTo(0.42);
    expect(def.scenery.pasture).toBe(true);
  });

  it('numbers the sharp bends up from the foot', () => {
    const pins = findHairpins(route, climb);
    expect(pins[0].number).toBe(1);
    expect(pins[pins.length - 1].number).toBe(pins.length);
    expect(pins[0].idx).toBeLessThan(pins[pins.length - 1].idx);
    const along = pins.map((p) => (p.idx - Math.floor(climb.start / ROUTE_DS)) * ROUTE_DS);
    expect(along[0], along.map((m) => Math.round(m)).join(',')).toBeGreaterThan(2500);
    for (let i = 1; i < along.length; i++) expect(along[i]).toBeGreaterThan(along[i - 1]);
    expect(along[along.length - 1]).toBeGreaterThan(climb.length - 2500);
  });

  it('turns at the pass and comes back down the same road', () => {
    const up = Math.floor((climb.start + 8000) / ROUTE_DS);
    let back = Infinity;
    for (let i = Math.floor(climb.end / ROUTE_DS) + 30; i < route.count; i += 2) {
      back = Math.min(back, Math.hypot(route.x[i] - route.x[up], route.z[i] - route.z[up]));
    }
    expect(back).toBeLessThan(6);
    expect(route.y[Math.floor(climb.end / ROUTE_DS)]).toBeCloseTo(2115, 0);
  });

  it('closes the lap and never jumps', () => {
    let worst = 0;
    for (let i = 0; i < route.count; i++) {
      const j = (i + 1) % route.count;
      worst = Math.max(worst, Math.hypot(route.x[j] - route.x[i], route.z[j] - route.z[i]));
    }
    expect(worst).toBeLessThan(2.5);
    expect(Math.max(...Array.from(route.grade, Math.abs))).toBeLessThan(0.16);
  });
});

describe("Alto de l'Angliru from La Vega on its real road", () => {
  const c = REAL_CLIMB_MAP.get('angliru-la-vega')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);
  const origin = (def.track as { origin?: { lat: number; lon: number } }).origin!;
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const xz = (lat: number, lon: number) => ({
    x: rad(lon - origin.lon) * Math.cos(rad(origin.lat)) * R,
    z: -rad(lat - origin.lat) * R,
  });
  const nearest = (lat: number, lon: number) => {
    const p = xz(lat, lon);
    let d = Infinity;
    let idx = 0;
    const from = Math.floor(climb.start / ROUTE_DS);
    const to = Math.min(route.count - 1, Math.floor((climb.end + 1200) / ROUTE_DS));
    for (let i = from; i <= to; i++) {
      const dist = Math.hypot(route.x[i] - p.x, route.z[i] - p.z);
      if (dist < d) {
        d = dist;
        idx = i;
      }
    }
    return { d, idx, along: (idx - from) * ROUTE_DS, y: route.y[idx] };
  };

  it('uses the OpenStreetMap line from La Vega to the summit parking', () => {
    expect(hasRealRoad(c.id)).toBe(true);
    expect(def.track).toBeDefined();
    expect(def.track?.hairpins).toBe('down');
    expect(def.track?.places?.lots.map((l) => l.name)).toEqual(["Aparcamiento L'Angliru"]);
  });

  it('keeps the published length, start, summit and gain', () => {
    expect(Math.abs(climb.length - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.02);
    expect(climb.startElevation).toBeCloseTo(322, 0);
    expect(climb.summitElevation).toBeCloseTo(1570, 0);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(8);
  });

  it('rides each published kilometre at that gradient', () => {
    const i0 = Math.floor(climb.start / ROUTE_DS);
    for (let k = 0; k < c.kmGrades.length; k++) {
      const len = k === c.kmGrades.length - 1 ? c.lastKmLength * 1000 : 1000;
      const a = i0 + Math.round((k * 1000) / ROUTE_DS);
      const b = i0 + Math.round((k * 1000 + len) / ROUTE_DS);
      const grade = ((route.y[b] - route.y[a]) / ((b - a) * ROUTE_DS)) * 100;
      expect(Math.abs(grade - c.kmGrades[k]), `km ${k}`).toBeLessThan(0.4);
    }
  });

  it('follows the road through Les Cabanes and Cueña les Cabres to the parking', () => {
    const start = nearest(43.2307334, -5.8821195);
    const cabanes = nearest(43.2421215, -5.9271348);
    const cuena = nearest(43.2335059, -5.9384352);
    const summit = nearest(43.2256877, -5.9380347);
    const parking = nearest(43.221642, -5.941796);
    expect(start.d).toBeLessThan(25);
    expect(start.along).toBeLessThan(40);
    expect(start.y).toBeCloseTo(322, 0);
    expect(cabanes.d, 'Cuesta Les Cabanes').toBeLessThan(30);
    expect(cabanes.along).toBeGreaterThan(6400);
    expect(cabanes.along).toBeLessThan(7500);
    expect(cabanes.y).toBeGreaterThan(750);
    expect(cabanes.y).toBeLessThan(950);
    expect(cuena.d, 'La Cueña Les Cabres').toBeLessThan(25);
    expect(cuena.along).toBeGreaterThan(10000);
    expect(cuena.along).toBeLessThan(11200);
    expect(cuena.y).toBeGreaterThan(1200);
    expect(cuena.y).toBeLessThan(1450);
    expect(cuena.along).toBeGreaterThan(cabanes.along);
    expect(summit.d).toBeLessThan(25);
    // The tagged 1,570 m node is just short of the published 12.55 km, which ends further up this road.
    expect(summit.y).toBeGreaterThan(1540);
    expect(summit.y).toBeLessThan(1575);
    expect(climb.end - summit.idx * ROUTE_DS).toBeGreaterThan(60);
    expect(climb.end - summit.idx * ROUTE_DS).toBeLessThan(250);
    expect(parking.d).toBeLessThan(20);
    expect(parking.along).toBeGreaterThan(climb.length);
    expect(parking.along).toBeLessThan(climb.length + 900);
    expect(parking.y).toBeGreaterThan(1555);
    expect(parking.y).toBeLessThan(1580);
  });

  it('has La Vega at the foot', () => {
    const towns = planTowns(route);
    const vega = towns.find((t) => t.name === 'La Vega');
    expect(vega).toBeDefined();
    expect(vega!.s0).toBeLessThan(80);
    expect(vega!.s1).toBeGreaterThan(400);
    expect(vega!.s1).toBeLessThan(700);
  });

  it('numbers the sharp bends down toward the top', () => {
    const pins = findHairpins(route, climb);
    expect(pins.length).toBeGreaterThan(8);
    expect(pins[0].number).toBe(pins.length);
    expect(pins[pins.length - 1].number).toBe(1);
    expect(pins[0].idx).toBeLessThan(pins[pins.length - 1].idx);
  });

  it('turns in the summit parking and comes back down the same road', () => {
    const up = Math.floor((climb.start + 8000) / ROUTE_DS);
    let back = Infinity;
    for (let i = Math.floor(climb.end / ROUTE_DS) + 30; i < route.count; i += 2) {
      back = Math.min(back, Math.hypot(route.x[i] - route.x[up], route.z[i] - route.z[up]));
    }
    expect(back).toBeLessThan(6);
    expect(route.length).toBeGreaterThan(26_000);
  });

  it('closes the lap and keeps the steep kilometre', () => {
    let worst = 0;
    for (let i = 0; i < route.count; i++) {
      const j = (i + 1) % route.count;
      worst = Math.max(worst, Math.hypot(route.x[j] - route.x[i], route.z[j] - route.z[i]));
    }
    expect(worst).toBeLessThan(2.5);
    const max = Math.max(...Array.from(route.grade, Math.abs));
    expect(max).toBeGreaterThan(0.16);
    expect(max).toBeLessThan(0.2);
  });

  it('opens only the flat kilometre at Viapará, and keeps the woods above it', () => {
    expect(def.scenery.treeline).toBe(1500);
    expect(def.scenery.pastureAbove).toBeUndefined();
    expect(def.scenery.forestDensity).toBeCloseTo(0.78);
    expect(def.scenery.openAlong).toEqual([{ fromM: 5000, toM: 6000, radius: 80 }]);
    const field = new TerrainField({
      x: route.x,
      z: route.z,
      y: route.y,
      seed: def.seed,
      scenery: def.scenery,
      places: def.track!.places,
    });
    const side = (along: number, metres: number) => {
      const i = Math.floor((climb.start + along) / ROUTE_DS);
      const dx = route.x[i + 1] - route.x[i - 1];
      const dz = route.z[i + 1] - route.z[i - 1];
      const len = Math.hypot(dx, dz) || 1;
      const x = route.x[i] + (-dz / len) * metres;
      const z = route.z[i] + (dx / len) * metres;
      return { x, z, h: field.heightAt(x, z) };
    };
    for (const along of [5200, 5600, 5900]) {
      for (const metres of [16, -24]) {
        const p = side(along, metres);
        expect(field.groundCover(p.x, p.z, p.h), `${along} m`).toBe('pasture');
      }
    }
    for (const along of [1800, 4200, 6800, 10500]) {
      const p = side(along, 20);
      expect(field.groundCover(p.x, p.z, p.h), `${along} m`).toBe('forest');
    }
    const treesAt = (along: number) => {
      const i = Math.floor((climb.start + along) / ROUTE_DS);
      const chunk = new ChunkBuilder(field, def.seed).build({
        id: 1,
        x0: route.x[i] - 40,
        z0: route.z[i] - 40,
        size: 80,
        segs: 6,
        treeSpacing: 9,
        propDetail: 1,
        treeScale: 1,
      });
      let trees = 0;
      for (let k = 5; k < chunk.props.length; k += 6) if (chunk.props[k] < 2) trees++;
      return trees;
    };
    expect(treesAt(5500)).toBe(0);
    expect(treesAt(7500)).toBeGreaterThan(8);
  });
});

describe('Col du Galibier from Valloire on its real road', () => {
  const c = REAL_CLIMB_MAP.get('galibier-valloire')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);
  const origin = (def.track as { origin?: { lat: number; lon: number } }).origin!;
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const xz = (lat: number, lon: number) => ({
    x: rad(lon - origin.lon) * Math.cos(rad(origin.lat)) * R,
    z: -rad(lat - origin.lat) * R,
  });
  const nearest = (lat: number, lon: number) => {
    const p = xz(lat, lon);
    const a = Math.floor(climb.start / ROUTE_DS);
    const b = Math.floor(climb.end / ROUTE_DS);
    let d = Infinity;
    let idx = a;
    for (let i = a; i <= b; i++) {
      const dist = Math.hypot(route.x[i] - p.x, route.z[i] - p.z);
      if (dist < d) {
        d = dist;
        idx = i;
      }
    }
    return { d, idx, along: (idx - a) * ROUTE_DS, y: route.y[idx] };
  };

  it('uses the OpenStreetMap line of the D 902', () => {
    expect(hasRealRoad(c.id)).toBe(true);
    expect(def.track).toBeDefined();
    expect(def.track?.hairpins).toBe('down');
  });

  it('keeps the published length, start, summit and each kilometre', () => {
    expect(Math.abs(climb.length - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.02);
    expect(climb.startElevation).toBeCloseTo(1406, 0);
    expect(climb.summitElevation).toBeCloseTo(2642, 0);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(5);
    const i0 = Math.floor(climb.start / ROUTE_DS);
    for (let k = 0; k < c.kmGrades.length - 1; k++) {
      const a = i0 + Math.round((k * 1000) / ROUTE_DS);
      const b = i0 + Math.round(((k + 1) * 1000) / ROUTE_DS);
      const grade = ((route.y[b] - route.y[a]) / ((b - a) * ROUTE_DS)) * 100;
      expect(Math.abs(grade - c.kmGrades[k]), `km ${k}`).toBeLessThan(0.4);
    }
  });

  it('starts in Valloire centre, passes Plan Lachat and Les Granges, and ends at the pass', () => {
    const centre = nearest(45.164321, 6.429875);
    const lachat = nearest(45.09024, 6.43542);
    const granges = nearest(45.07997, 6.42209);
    expect(centre.d).toBeLessThan(20);
    expect(centre.along).toBeLessThan(80);
    expect(centre.y).toBeCloseTo(1406, 0);
    expect(lachat.d).toBeLessThan(15);
    expect(lachat.along).toBeGreaterThan(9000);
    expect(lachat.along).toBeLessThan(10200);
    expect(lachat.y).toBeGreaterThan(1920);
    expect(lachat.y).toBeLessThan(2010);
    expect(granges.d).toBeLessThan(20);
    expect(granges.along).toBeGreaterThan(13000);
    expect(granges.y).toBeGreaterThan(2250);
    expect(granges.y).toBeLessThan(2350);
    const towns = planTowns(route);
    expect(towns.map((t) => t.name)).toEqual(['Valloire', 'Plan Lachat', 'Les Granges du Galibier']);
  });

  it('puts the summit parking beside the pass', () => {
    const lot = def.track!.places!.lots[0];
    expect(lot.name).toBe('Col du Galibier');
    const top = Math.floor(climb.end / ROUTE_DS);
    let d = Infinity;
    for (let k = 0; k < lot.x.length; k++) d = Math.min(d, Math.hypot(route.x[top] - lot.x[k], route.z[top] - lot.z[k]));
    expect(d).toBeLessThan(40);
  });

  it('numbers the sharp bends down toward the pass, with the last lacets above the tunnel', () => {
    const pins = findHairpins(route, climb);
    expect(pins.length).toBeGreaterThan(8);
    expect(pins[0].number).toBe(pins.length);
    expect(pins[pins.length - 1].number).toBe(1);
    const along = pins.map((p) => (p.idx - Math.floor(climb.start / ROUTE_DS)) * ROUTE_DS);
    expect(along[0]).toBeGreaterThan(4000);
    expect(route.y[pins[0].idx]).toBeGreaterThan(1600);
    const high = pins.filter((p) => route.y[p.idx] > 2500);
    expect(high.length).toBeGreaterThan(2);
    expect(along[along.length - 1]).toBeGreaterThan(climb.length - 1200);
  });

  it('turns at the pass and comes back down the same road', () => {
    const up = Math.floor((climb.start + 8000) / ROUTE_DS);
    let back = Infinity;
    for (let i = Math.floor(climb.end / ROUTE_DS) + 30; i < route.count; i += 2) {
      back = Math.min(back, Math.hypot(route.x[i] - route.x[up], route.z[i] - route.z[up]));
    }
    expect(back).toBeLessThan(6);
    expect(route.y[Math.floor(climb.end / ROUTE_DS)]).toBeCloseTo(2642, 0);
  });

  it('closes the lap and never jumps', () => {
    let worst = 0;
    for (let i = 0; i < route.count; i++) {
      const j = (i + 1) % route.count;
      worst = Math.max(worst, Math.hypot(route.x[j] - route.x[i], route.z[j] - route.z[i]));
    }
    expect(worst).toBeLessThan(2.5);
    expect(Math.max(...Array.from(route.grade, Math.abs))).toBeLessThan(0.16);
  });
});

describe('Passo Giau from Selva di Cadore on its real road', () => {
  const c = REAL_CLIMB_MAP.get('giau-selva')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);
  const origin = (def.track as { origin?: { lat: number; lon: number } }).origin!;
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const xz = (lat: number, lon: number) => ({
    x: rad(lon - origin.lon) * Math.cos(rad(origin.lat)) * R,
    z: -rad(lat - origin.lat) * R,
  });
  /** Closest sample on the way up, from the valley end to the pass. */
  const nearest = (lat: number, lon: number) => {
    const p = xz(lat, lon);
    const b = Math.floor(climb.end / ROUTE_DS);
    let d = Infinity;
    let idx = 0;
    for (let i = 0; i <= b; i++) {
      const dist = Math.hypot(route.x[i] - p.x, route.z[i] - p.z);
      if (dist < d) {
        d = dist;
        idx = i;
      }
    }
    return { d, idx, along: idx * ROUTE_DS, y: route.y[idx] };
  };

  it('uses the OpenStreetMap line of the SP 638', () => {
    expect(hasRealRoad(c.id)).toBe(true);
    expect(def.track).toBeDefined();
    expect(def.track?.hairpins).toBe('down');
    expect(def.scenery.biome).toBe('limestone');
    expect(def.scenery.treeline).toBe(2000);
  });

  it('keeps the published start, summit and gain on the mapped road', () => {
    // The cols-cyclisme drawing is 10.12 km. The SP 638 from the village junction is 9.76 km.
    expect(Math.abs(climb.length - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.04);
    expect(climb.length).toBeGreaterThan(9600);
    expect(climb.startElevation).toBeCloseTo(1314, 0);
    expect(climb.summitElevation).toBeCloseTo(2236, 0);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(8);
    const i0 = Math.floor(climb.start / ROUTE_DS);
    for (let k = 0; k < c.kmGrades.length - 1; k++) {
      const a = i0 + Math.round((k * 1000) / ROUTE_DS);
      const b = i0 + Math.round(((k + 1) * 1000) / ROUTE_DS);
      const grade = ((route.y[b] - route.y[a]) / ((b - a) * ROUTE_DS)) * 100;
      expect(Math.abs(grade - c.kmGrades[k]), `km ${k + 1}`).toBeLessThan(0.8);
    }
  });

  it('numbers 29 hairpins down to 1 at the pass', () => {
    const pins = findHairpins(route, climb);
    expect(pins.length).toBe(29);
    expect(pins[0].number).toBe(29);
    expect(pins[pins.length - 1].number).toBe(1);
    const along = pins.map((p) => (p.idx - Math.floor(climb.start / ROUTE_DS)) * ROUTE_DS);
    for (let i = 1; i < along.length; i++) expect(along[i]).toBeGreaterThan(along[i - 1]);
    expect(along[0]).toBeGreaterThan(80);
    expect(along[0]).toBeLessThan(1500);
    expect(along[along.length - 1]).toBeGreaterThan(climb.length - 700);
  });

  it('leaves Selva, passes the galleries and Fedare, and stops at the pass', () => {
    const start = nearest(46.4560665, 12.0318092);
    const junction = nearest(46.4562732, 12.0315927);
    const fedare = nearest(46.487493, 12.0340061);
    const pass = nearest(46.4825196, 12.053666);
    expect(start.d).toBeLessThan(15);
    expect(start.y).toBeCloseTo(1314, 0);
    expect(Math.abs(start.along - climb.start)).toBeLessThan(40);
    expect(junction.d).toBeLessThan(20);
    expect(junction.along).toBeGreaterThan(climb.start);
    expect(junction.along - climb.start).toBeLessThan(80);
    for (const [lat, lon] of [
      [46.4755572, 12.037828],
      [46.4752302, 12.0379473],
      [46.4821529, 12.0343232],
    ] as const) {
      const g = nearest(lat, lon);
      expect(g.d, `${lat}`).toBeLessThan(25);
      expect(g.along).toBeGreaterThan(junction.along);
      expect(g.along).toBeLessThan(pass.along);
    }
    expect(fedare.d).toBeLessThan(90);
    expect(fedare.y).toBeGreaterThan(1950);
    expect(fedare.y).toBeLessThan(2050);
    expect(fedare.along).toBeGreaterThan(climb.start + 6500);
    expect(fedare.along).toBeLessThan(climb.start + 7600);
    expect(pass.d).toBeLessThan(20);
    expect(pass.y).toBeCloseTo(2236, 0);
    expect(climb.end - pass.along).toBeLessThan(40);
    const pocol = xz(46.516, 12.14);
    let east = Infinity;
    for (let i = 0; i < route.count; i += 4) east = Math.min(east, Math.hypot(route.x[i] - pocol.x, route.z[i] - pocol.z));
    expect(east).toBeGreaterThan(3000);
  });

  it('has Selva at the foot, a restaurant at the pass, and the mapped parking', () => {
    const towns = planTowns(route);
    const selva = towns.find((t) => t.name === 'Selva di Cadore')!;
    expect(towns.some((t) => t.name === 'Passo Giau')).toBe(false);
    expect(selva.s0).toBeLessThan(40);
    // The real street: Selva's houses stand along the first ~280 m of Via IV Novembre.
    expect(selva.s1).toBeGreaterThan(200);
    expect(selva.s1).toBeLessThan(climb.start + 40);
    expect(def.track!.places!.lots.map((l) => l.name)).toEqual([
      'Passo Giau',
      'Passo Giau ovest',
      'Passo Giau sella',
      'Rifugio Piezza',
    ]);
    const piezza = nearest(46.4849379, 12.0466691);
    expect(piezza.d).toBeLessThan(40);
    expect(piezza.y).toBeGreaterThan(2100);
    expect(piezza.y).toBeLessThan(2200);
    expect(piezza.along).toBeGreaterThan(climb.start + 8000);
  });

  it('turns at the pass and comes back down the same road', () => {
    const up = Math.floor((climb.start + 4000) / ROUTE_DS);
    let back = Infinity;
    for (let i = Math.floor(climb.end / ROUTE_DS) + 20; i < route.count; i += 2) {
      back = Math.min(back, Math.hypot(route.x[i] - route.x[up], route.z[i] - route.z[up]));
    }
    expect(back).toBeLessThan(6);
    expect(route.y[Math.floor(climb.end / ROUTE_DS)]).toBeCloseTo(2236, 0);
  });

  it('closes the lap and never jumps', () => {
    let worst = 0;
    for (let i = 0; i < route.count; i++) {
      const j = (i + 1) % route.count;
      worst = Math.max(worst, Math.hypot(route.x[j] - route.x[i], route.z[j] - route.z[i]));
    }
    expect(worst).toBeLessThan(2.5);
    expect(Math.max(...Array.from(route.grade, Math.abs))).toBeLessThan(0.16);
  });
});

describe('Krvavec on its real road', () => {
  const c = REAL_CLIMB_MAP.get('krvavec-cerklje')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);
  const origin = (def.track as { origin?: { lat: number; lon: number } }).origin!;
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const xz = (lat: number, lon: number) => ({
    x: rad(lon - origin.lon) * Math.cos(rad(origin.lat)) * R,
    z: -rad(lat - origin.lat) * R,
  });
  const nearest = (lat: number, lon: number) => {
    const p = xz(lat, lon);
    let d = Infinity;
    let y = 0;
    let along = 0;
    const iEnd = Math.floor(climb.end / ROUTE_DS);
    for (let i = 0; i <= iEnd; i++) {
      const dist = Math.hypot(route.x[i] - p.x, route.z[i] - p.z);
      if (dist < d) {
        d = dist;
        y = route.y[i];
        along = i * ROUTE_DS;
      }
    }
    return { d, y, along };
  };

  it('uses the OpenStreetMap line', () => {
    expect(hasRealRoad(c.id)).toBe(true);
    expect(def.track).toBeDefined();
  });

  it('starts at Grad and climbs the published road to Plaža', () => {
    expect(Math.abs(climb.length - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.025);
    expect(route.y[Math.floor(climb.start / ROUTE_DS)]).toBeCloseTo(431, -1);
    expect(climb.summitElevation).toBeCloseTo(1594, -1);
    expect(Math.abs(climb.gain - c.gain) / c.gain).toBeLessThan(0.03);
    // The Pogi Challenge start: the Grad crossroads on road 639.
    const grad = nearest(46.2627984, 14.4933549);
    const plaza = nearest(46.3011603, 14.5263809);
    const tiha = nearest(46.3004116, 14.5265222);
    expect(grad.d).toBeLessThan(20);
    expect(Math.abs(grad.along - climb.start)).toBeLessThan(40);
    expect(tiha.d).toBeLessThan(30);
    expect(tiha.y).toBeGreaterThan(1580);
    expect(climb.end - tiha.along).toBeLessThan(80);
    expect(plaza.d).toBeLessThan(80);
    expect(plaza.y).toBeGreaterThan(1580);
  });

  it('passes Ambrož and Planina Jezerca on the way up', () => {
    const ambroz = nearest(46.27468, 14.52894);
    const jezerca = nearest(46.2848431, 14.5330196);
    expect(ambroz.d).toBeLessThan(120);
    expect(ambroz.y).toBeGreaterThan(1050);
    expect(ambroz.y).toBeLessThan(1200);
    expect(ambroz.along).toBeGreaterThan(climb.start + 7500);
    expect(ambroz.along).toBeLessThan(climb.start + 9500);
    expect(jezerca.d).toBeLessThan(120);
    expect(jezerca.y).toBeGreaterThan(1380);
    expect(jezerca.y).toBeLessThan(1460);
    expect(jezerca.along).toBeGreaterThan(climb.start + 11000);
    expect(jezerca.along).toBeLessThan(climb.start + 13500);
    const towns = planTowns(route);
    expect(towns.some((t) => t.name === 'Dvorje' && t.s0 < 50)).toBe(true);
    expect(towns.some((t) => t.name === 'Grad' && t.s0 < climb.start && t.s1 > climb.start + 300)).toBe(true);
    expect(towns.some((t) => t.name === 'Ambrož pod Krvavcem')).toBe(true);
  });

  it('rolls in from Dvorje on road 639 and turns right onto the Krvavec road', () => {
    // Road 639 at the south end of Dvorje: before the timed start.
    const dvorje = nearest(46.2559588, 14.4878847);
    expect(dvorje.d).toBeLessThan(20);
    expect(dvorje.along).toBeLessThan(climb.start - 700);
    // The turn off road 639 (node 46.2652045, 14.4941594), about 300 m into the climb.
    const turn = nearest(46.2652045, 14.4941594);
    expect(turn.d).toBeLessThan(15);
    expect(turn.along - climb.start).toBeGreaterThan(250);
    expect(turn.along - climb.start).toBeLessThan(350);
    // Heading 40 m before vs 40 m after: x east, z south, so a positive change is a right turn.
    const head = (s: number) => {
      const i = Math.floor(s / ROUTE_DS);
      const j = i + Math.round(10 / ROUTE_DS);
      return Math.atan2(route.z[j] - route.z[i], route.x[j] - route.x[i]);
    };
    let turnAngle = head(turn.along + 40) - head(turn.along - 50);
    while (turnAngle > Math.PI) turnAngle -= 2 * Math.PI;
    while (turnAngle < -Math.PI) turnAngle += 2 * Math.PI;
    expect(turnAngle).toBeGreaterThan(Math.PI / 4);
  });

  it('turns at Plaža and comes back down the same road', () => {
    const up = Math.floor((climb.start + 5000) / ROUTE_DS);
    let back = Infinity;
    for (let i = Math.floor(climb.end / ROUTE_DS) + 20; i < route.count; i += 2) {
      back = Math.min(back, Math.hypot(route.x[i] - route.x[up], route.z[i] - route.z[up]));
    }
    expect(back).toBeLessThan(6);
    expect(route.y[Math.floor(climb.end / ROUTE_DS)]).toBeCloseTo(1594, 0);
  });

  it('closes the lap and never jumps', () => {
    let worst = 0;
    for (let i = 0; i < route.count; i++) {
      const j = (i + 1) % route.count;
      worst = Math.max(worst, Math.hypot(route.x[j] - route.x[i], route.z[j] - route.z[i]));
    }
    expect(worst).toBeLessThan(2.5);
    expect(Math.max(...Array.from(route.grade, Math.abs))).toBeLessThan(0.16);
  });
});

describe('Passo di Gavia from Ponte di Legno on its real road', () => {
  const c = REAL_CLIMB_MAP.get('gavia-ponte-di-legno')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);
  const track = def.track!;
  const origin = (track as { origin?: { lat: number; lon: number } }).origin!;
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const xz = (lat: number, lon: number) => ({
    x: rad(lon - origin.lon) * Math.cos(rad(origin.lat)) * R,
    z: -rad(lat - origin.lat) * R,
  });
  /** Closest sample on the way up, from the village to the pass. */
  const nearest = (lat: number, lon: number) => {
    const p = xz(lat, lon);
    const b = Math.floor(climb.end / ROUTE_DS);
    let d = Infinity;
    let idx = 0;
    for (let i = 0; i <= b; i++) {
      const dist = Math.hypot(route.x[i] - p.x, route.z[i] - p.z);
      if (dist < d) {
        d = dist;
        idx = i;
      }
    }
    return { d, idx, along: idx * ROUTE_DS, y: route.y[idx] };
  };

  it('uses the OpenStreetMap line of the SS 300', () => {
    expect(hasRealRoad(c.id)).toBe(true);
    expect(track.hairpins).toBe('up');
    expect(def.scenery.treeline).toBe(2100);
  });

  it('keeps the published start, summit and gain', () => {
    // salite.ch: 17.39 km. Through the village streets and up the SS 300 OSM measures 17.78 km.
    expect(Math.abs(climb.length - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.025);
    expect(climb.start).toBe(0);
    expect(climb.startElevation).toBeCloseTo(1258, 0);
    expect(climb.summitElevation).toBeCloseTo(2621, 0);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(8);
  });

  it('passes every mark on the salite.ch chart at its published height', () => {
    const marks = [
      { name: 'SS 300 at Via Trento', lat: 46.2640344, lon: 10.5171869, y: 1296, off: 10 },
      { name: "Sant'Apollonia", lat: 46.2966, lon: 10.5065, y: 1584, off: 30 },
      { name: 'tunnel, lower portal', lat: 46.3274032, lon: 10.48947, y: 2332, off: 10 },
      { name: 'tunnel, upper portal', lat: 46.3321316, lon: 10.4888726, y: 2377, off: 10 },
      { name: 'pass', lat: 46.3434797, lon: 10.4873336, y: 2621, off: 10 },
    ];
    let last = -1;
    for (const m of marks) {
      const p = nearest(m.lat, m.lon);
      expect(p.d, m.name).toBeLessThan(m.off);
      expect(Math.abs(p.y - m.y), m.name).toBeLessThan(3);
      expect(p.along, m.name).toBeGreaterThan(last);
      last = p.along;
    }
    // The tunnel is about half a kilometre long on both the chart and the map.
    const tunnel = nearest(46.3321316, 10.4888726).along - nearest(46.3274032, 10.48947).along;
    expect(tunnel).toBeGreaterThan(450);
    expect(tunnel).toBeLessThan(600);
  });

  it('has no ramp steeper than the published sections allow', () => {
    const a = Math.floor(climb.start / ROUTE_DS);
    const b = Math.floor(climb.end / ROUTE_DS);
    let steep = 0;
    const span = Math.round(100 / ROUTE_DS);
    for (let i = a; i + span <= b; i += 2) steep = Math.max(steep, (route.y[i + span] - route.y[i]) / (span * ROUTE_DS));
    expect(steep).toBeGreaterThan(0.11);
    expect(steep).toBeLessThan(0.135);
  });

  it('starts in Ponte di Legno and signs the sharp bends from the foot', () => {
    const town = planTowns(route).find((t) => t.name === 'Ponte di Legno')!;
    expect(town.s0).toBeLessThan(40);
    expect(town.s1).toBeLessThan(1200);
    const pins = findHairpins(route, climb);
    expect(pins.length).toBeGreaterThan(8);
    expect(pins[0].number).toBe(1);
    const along = pins.map((p) => p.idx * ROUTE_DS);
    for (let i = 1; i < along.length; i++) expect(along[i]).toBeGreaterThan(along[i - 1]);
  });

  it("passes the hamlet of Sant'Apollonia at the salite.ch mark (km 5.5, 5.88 km of road)", () => {
    const towns = planTowns(route);
    expect(towns.map((t) => t.name)).toEqual(['Ponte di Legno', "Sant'Apollonia"]);
    const hamlet = towns[1];
    // Its houses stand on the road from about 5,820 m to 5,980 m (src/routes/real/towns/).
    expect(hamlet.s0).toBeGreaterThan(5700);
    expect(hamlet.s1).toBeLessThan(6100);
    expect(hamlet.s0).toBeLessThan(5880);
    expect(hamlet.s1).toBeGreaterThan(5880);
  });

  it('draws Lago Nero and Lago Bianco off the road and the parking at the pass', () => {
    const places = track.places!;
    expect(places.lakes.map((l) => l.name)).toEqual(['Lago Nero', 'Lago Bianco']);
    const [nero, bianco] = places.lakes;
    // The water sits on the terrain grid: Lago Nero about 2,370 m, Lago Bianco about 2,603 m.
    expect(nero.level!).toBeGreaterThan(2355);
    expect(nero.level!).toBeLessThan(2396);
    expect(bianco.level!).toBeGreaterThan(2595);
    expect(bianco.level!).toBeLessThan(2612);
    expect(places.lots.map((l) => l.name)).toEqual(['Passo di Gavia']);
  });

  it('turns at the pass and comes back down the same road', () => {
    const up = Math.floor((climb.start + 8000) / ROUTE_DS);
    let back = Infinity;
    for (let i = Math.floor(climb.end / ROUTE_DS) + 20; i < route.count; i += 2) {
      back = Math.min(back, Math.hypot(route.x[i] - route.x[up], route.z[i] - route.z[up]));
    }
    expect(back).toBeLessThan(6);
    expect(route.y[Math.floor(climb.end / ROUTE_DS)]).toBeCloseTo(2621, 0);
  });

  it('closes the lap and never jumps', () => {
    let worst = 0;
    for (let i = 0; i < route.count; i++) {
      const j = (i + 1) % route.count;
      worst = Math.max(worst, Math.hypot(route.x[j] - route.x[i], route.z[j] - route.z[i]));
    }
    expect(worst).toBeLessThan(2.5);
    expect(Math.max(...Array.from(route.grade, Math.abs))).toBeLessThan(0.16);
  });
});

describe('Col de la Madeleine from La Chambre on its real road', () => {
  const c = REAL_CLIMB_MAP.get('madeleine-la-chambre')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);
  const track = def.track!;
  const origin = (track as { origin?: { lat: number; lon: number } }).origin!;
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const xz = (lat: number, lon: number) => ({
    x: rad(lon - origin.lon) * Math.cos(rad(origin.lat)) * R,
    z: -rad(lat - origin.lat) * R,
  });
  /** Closest sample on the way up, from La Chambre to the pass. */
  const nearest = (lat: number, lon: number) => {
    const p = xz(lat, lon);
    const a = Math.floor(climb.start / ROUTE_DS);
    const b = Math.floor(climb.end / ROUTE_DS);
    let d = Infinity;
    let idx = a;
    for (let i = a; i <= b; i++) {
      const dist = Math.hypot(route.x[i] - p.x, route.z[i] - p.z);
      if (dist < d) {
        d = dist;
        idx = i;
      }
    }
    return { d, idx, along: (idx - a) * ROUTE_DS, y: route.y[idx] };
  };

  it('uses the OpenStreetMap line of the D 213', () => {
    expect(hasRealRoad(c.id)).toBe(true);
    expect(track.hairpins).toBe('up');
    expect(track.places?.lots.map((l) => l.name)).toEqual(['Col de la Madeleine']);
    expect(def.scenery.treeline).toBe(1750);
    expect(def.scenery.pasture).toBe(true);
  });

  it('keeps the published length, start, summit and each kilometre', () => {
    // cols-cyclisme: 19.39 km from 495 m to the 2,000 m sign. OSM measures 19.33 km.
    expect(Math.abs(climb.length - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.02);
    expect(climb.start).toBe(0);
    expect(climb.startElevation).toBeCloseTo(495, 0);
    expect(climb.summitElevation).toBeCloseTo(2000, 0);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(12);
    const i0 = Math.floor(climb.start / ROUTE_DS);
    const scale = climb.length / (c.lengthKm * 1000);
    for (let k = 0; k < c.kmGrades.length; k++) {
      const a = i0 + Math.round((k * 1000 * scale) / ROUTE_DS);
      const endM = Math.min((k + 1) * 1000, c.lengthKm * 1000) * scale;
      const b = i0 + Math.round(endM / ROUTE_DS);
      const grade = ((route.y[b] - route.y[a]) / ((b - a) * ROUTE_DS)) * 100;
      expect(Math.abs(grade - c.kmGrades[k]), `km ${k + 1}`).toBeLessThan(0.2);
    }
  });

  it('follows the D 213 from La Chambre to the pass and stops there', () => {
    const start = nearest(45.3589136, 6.2998176);
    const martin = nearest(45.3659, 6.31607);
    const cote = nearest(45.37063, 6.32033);
    const gallery = nearest(45.3895202, 6.3369687);
    const epalud = nearest(45.40459, 6.34342);
    const francois = nearest(45.41726, 6.36205);
    const summit = nearest(45.4349516, 6.3755223);
    expect(start.d).toBeLessThan(8);
    expect(start.along).toBeLessThan(30);
    expect(start.y).toBeCloseTo(495, 0);
    expect(martin.d, 'Saint-Martin').toBeLessThan(15);
    expect(martin.along).toBeGreaterThan(1650);
    expect(martin.along).toBeLessThan(1900);
    expect(martin.y).toBeGreaterThan(590);
    expect(martin.y).toBeLessThan(640);
    expect(cote.d, 'La Côte').toBeLessThan(20);
    expect(cote.along).toBeGreaterThan(3450);
    expect(cote.along).toBeLessThan(3700);
    expect(Math.abs(cote.y - 772), 'La Côte').toBeLessThan(3);
    expect(gallery.d, 'avalanche gallery').toBeLessThan(15);
    expect(gallery.along).toBeGreaterThan(7600);
    expect(gallery.along).toBeLessThan(8400);
    expect(epalud.d, "l'Épalud").toBeLessThan(25);
    expect(epalud.along).toBeGreaterThan(10400);
    expect(epalud.along).toBeLessThan(10900);
    expect(epalud.y).toBeGreaterThan(1300);
    expect(epalud.y).toBeLessThan(1380);
    expect(francois.d, 'Saint-François-Longchamp').toBeLessThan(70);
    expect(francois.along).toBeGreaterThan(13400);
    expect(francois.along).toBeLessThan(14300);
    expect(francois.y).toBeGreaterThan(1550);
    expect(francois.y).toBeLessThan(1640);
    expect(summit.d).toBeLessThan(15);
    expect(summit.y).toBeCloseTo(2000, 0);
    expect(climb.end - summit.idx * ROUTE_DS).toBeLessThan(40);
    // Neither the north side toward La Léchère nor the D 927 in the valley is on the ride.
    const north = xz(45.4357927, 6.3754841);
    const valley = xz(45.3478933, 6.3061985);
    let northD = Infinity;
    let valleyD = Infinity;
    for (let i = 0; i < route.count; i += 4) {
      northD = Math.min(northD, Math.hypot(route.x[i] - north.x, route.z[i] - north.z));
      valleyD = Math.min(valleyD, Math.hypot(route.x[i] - valley.x, route.z[i] - valley.z));
    }
    expect(northD).toBeGreaterThan(40);
    expect(valleyD).toBeGreaterThan(1000);
  });

  it('has the villages on the road, the resort, and the parking at the pass', () => {
    const towns = planTowns(route);
    expect(towns.map((t) => t.name)).toEqual([
      'La Chambre',
      'Saint-Martin-sur-la-Chambre',
      'La Côte',
      'Maisons Puges',
      'Montoudras',
      'Le Planet',
      "l'Épalud",
      'Saint-François-Longchamp',
      'Les Perelles',
    ]);
    const at = (name: string) => towns.find((t) => t.name === name)!;
    for (let k = 1; k < towns.length; k++) expect(towns[k].s0, towns[k].name).toBeGreaterThan(towns[k - 1].s1);
    // Street extents from the OpenStreetMap buildings (towns/madeleine-la-chambre.json):
    // La Chambre's houses run on up the road almost to Saint-Martin's.
    expect(at('La Chambre').s0).toBeLessThan(40);
    expect(at('La Chambre').s1).toBeGreaterThan(800);
    expect(at('Saint-Martin-sur-la-Chambre').s0).toBeGreaterThan(900);
    expect(at('Saint-Martin-sur-la-Chambre').s1).toBeLessThan(2100);
    expect(at('La Côte').s0).toBeGreaterThan(3300);
    expect(at('La Côte').s1).toBeLessThan(3900);
    expect(at("l'Épalud").s0).toBeGreaterThan(10200);
    expect(at("l'Épalud").s1).toBeLessThan(11000);
    expect(at('Saint-François-Longchamp').s0).toBeGreaterThan(13000);
    expect(at('Saint-François-Longchamp').s1).toBeLessThan(15000);
    // The hamlets between them, OSM place nodes on the road.
    expect(at('Maisons Puges').s0).toBeGreaterThan(4400);
    expect(at('Montoudras').s1).toBeLessThan(5600);
    expect(at('Le Planet').s0).toBeGreaterThan(9300);
    expect(at('Le Planet').s1).toBeLessThan(9700);
    expect(at('Les Perelles').s0).toBeGreaterThan(15000);
    expect(at('Les Perelles').s1).toBeLessThan(15600);
    const lot = track.places!.lots[0];
    const top = Math.floor(climb.end / ROUTE_DS);
    let d = Infinity;
    for (let k = 0; k < lot.x.length; k++) d = Math.min(d, Math.hypot(route.x[top] - lot.x[k], route.z[top] - lot.z[k]));
    expect(d).toBeLessThan(40);
  });

  it('numbers the sharp bends up from the foot', () => {
    const pins = findHairpins(route, climb);
    expect(pins.length).toBeGreaterThan(15);
    expect(pins[0].number).toBe(1);
    expect(pins[pins.length - 1].number).toBe(pins.length);
    const along = pins.map((p) => (p.idx - Math.floor(climb.start / ROUTE_DS)) * ROUTE_DS);
    expect(along[0]).toBeGreaterThan(1500);
    expect(along[along.length - 1]).toBeGreaterThan(climb.length - 2500);
    for (let i = 1; i < along.length; i++) expect(along[i]).toBeGreaterThan(along[i - 1]);
  });

  it('turns at the pass and comes back down the same road', () => {
    const up = Math.floor((climb.start + 8000) / ROUTE_DS);
    let back = Infinity;
    for (let i = Math.floor(climb.end / ROUTE_DS) + 30; i < route.count; i += 2) {
      back = Math.min(back, Math.hypot(route.x[i] - route.x[up], route.z[i] - route.z[up]));
    }
    expect(back).toBeLessThan(6);
    expect(route.y[Math.floor(climb.end / ROUTE_DS)]).toBeCloseTo(2000, 0);
  });

  it('closes the lap and never jumps', () => {
    let worst = 0;
    for (let i = 0; i < route.count; i++) {
      const j = (i + 1) % route.count;
      worst = Math.max(worst, Math.hypot(route.x[j] - route.x[i], route.z[j] - route.z[i]));
    }
    expect(worst).toBeLessThan(2.5);
    expect(Math.max(...Array.from(route.grade, Math.abs))).toBeLessThan(0.16);
  });
});

describe('Tre Cime di Lavaredo from Misurina on its real road', () => {
  const c = REAL_CLIMB_MAP.get('tre-cime-misurina')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);
  const track = def.track!;
  const origin = (track as { origin?: { lat: number; lon: number } }).origin!;
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const xz = (lat: number, lon: number) => ({
    x: rad(lon - origin.lon) * Math.cos(rad(origin.lat)) * R,
    z: -rad(lat - origin.lat) * R,
  });
  /** Closest sample in [from, to) along the route (default: the way up, to the hut). */
  const nearest = (lat: number, lon: number, from = 0, to = climb.end) => {
    const p = xz(lat, lon);
    let d = Infinity;
    let idx = 0;
    for (let i = Math.floor(from / ROUTE_DS); i <= Math.floor(to / ROUTE_DS) && i < route.count; i++) {
      const dist = Math.hypot(route.x[i] - p.x, route.z[i] - p.z);
      if (dist < d) {
        d = dist;
        idx = i;
      }
    }
    return { d, idx, along: idx * ROUTE_DS, y: route.y[idx] };
  };
  const yAt = (m: number) => route.elevationAt(climb.start + m);

  it('uses the OpenStreetMap line of the SP 49 and the toll road', () => {
    expect(hasRealRoad(c.id)).toBe(true);
    expect(track.hairpins).toBe('up');
  });

  it('builds Misurina from its mapped houses along the lake road, below the climb', () => {
    const towns = planTowns(route);
    expect(towns.map((t) => t.name)).toEqual(['Misurina']);
    const [town] = towns;
    // OpenStreetMap's houses on the lake road: about 105-969 m (buildings.mjs).
    expect(town.s0).toBeGreaterThan(50);
    expect(town.s1).toBeLessThan(climb.start);
    expect(town.real).toBeDefined();
    expect(town.real!.front.length).toBeGreaterThan(20);
  });

  it('keeps the published start, summit and gain', () => {
    // salite.ch: 7.2 km from the lake road to Rifugio Auronzo. OSM measures 7.12 km.
    expect(Math.abs(climb.length - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.02);
    expect(climb.start).toBe(route.sectionStart[1]);
    expect(climb.start).toBeGreaterThan(1050);
    expect(climb.startElevation).toBeCloseTo(1761, 0);
    expect(climb.summitElevation).toBeCloseTo(2333, 0);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(8);
  });

  it('passes the marks on the salite.ch chart', () => {
    const marks = [
      // Where Via Monte Piana leaves the lake road: the foot of the profile.
      { name: 'junction', lat: 46.5861176, lon: 12.2540668, y: 1761, tol: 3 },
      // The plateau by Lago d'Antorno starts at 1,873 m (km 1.39).
      { name: "Lago d'Antorno bus stop", lat: 46.5944085, lon: 12.2640194, y: 1873, tol: 4 },
      // The chart prints the toll gate at 1,847 m, 160 m further on than OSM's booth
      // (the OSM guidepost there says 1,851 m). The road keeps the chart's gradients.
      { name: 'toll booth', lat: 46.5998463, lon: 12.2699725, y: 1851, tol: 6 },
      { name: 'Rifugio Auronzo', lat: 46.6122229, lon: 12.2964115, y: 2333, tol: 1 },
    ];
    let last = -1;
    for (const m of marks) {
      const p = nearest(m.lat, m.lon);
      expect(p.d, m.name).toBeLessThan(5);
      expect(Math.abs(p.y - m.y), m.name).toBeLessThan(m.tol);
      expect(p.along, m.name).toBeGreaterThan(last);
      last = p.along;
    }
  });

  it("ramps to Lago d'Antorno, dips past the toll gate and climbs 12 % for the last 4 km", () => {
    const span = Math.round(100 / ROUTE_DS);
    const steepest = (a: number, b: number) => {
      let g = 0;
      for (let i = Math.floor((climb.start + a) / ROUTE_DS); i + span <= Math.floor((climb.start + b) / ROUTE_DS); i++) {
        g = Math.max(g, (route.y[i + span] - route.y[i]) / (span * ROUTE_DS));
      }
      return g;
    };
    // Giro: up to 18 % in the first 1.5 km; salite.ch: 17 % twice, 19 % at km 5.4.
    expect(steepest(0, 1500)).toBeGreaterThan(0.15);
    expect(steepest(0, 1500)).toBeLessThan(0.19);
    expect(steepest(5000, 6000)).toBeGreaterThan(0.155);
    expect(steepest(5000, 6000)).toBeLessThan(0.2);
    // salite.ch: 1,879 m on the plateau, 1,836 m at the bottom of the dip.
    let top = 0;
    let bottom = Infinity;
    for (let m = 1300; m < 2000; m += 10) top = Math.max(top, yAt(m));
    for (let m = 2000; m < 3200; m += 10) bottom = Math.min(bottom, yAt(m));
    expect(top - bottom).toBeGreaterThan(38);
    expect(top - bottom).toBeLessThan(46);
    const last4 = (climb.summitElevation - yAt(climb.length - 4000)) / 4000;
    expect(last4).toBeGreaterThan(0.115);
    expect(last4).toBeLessThan(0.13);
  });

  it('puts both lakes beside the road and keeps the parking beside it', () => {
    const places = track.places!;
    expect(places.lakes.map((l) => l.name)).toEqual(["Lago d'Antorno", 'Lago di Misurina']);
    const [antorno, misurina] = places.lakes;
    // The Veneto's survey has the lake at 1,747.6 m and the road along it about 2 m higher.
    expect(misurina.level!).toBeGreaterThan(1747);
    expect(misurina.level!).toBeLessThan(1748.5);
    let low = Infinity, high = -Infinity;
    for (let m = 200; m <= 850; m += 10) {
      const h = route.elevationAt(m);
      low = Math.min(low, h);
      high = Math.max(high, h);
    }
    expect(low - misurina.level!).toBeGreaterThan(0.8);
    expect(high - low).toBeLessThan(2.5);
    expect(antorno.level!).toBeGreaterThan(1860);
    expect(antorno.level!).toBeLessThan(1880);
    expect(places.lots.map((l) => l.name)).toContain('Parcheggio Rifugio Auronzo (P1)');
    expect(places.lots.map((l) => l.name)).not.toContain('Parcheggio Rifugio Auronzo (P3)');
  });

  it('goes round the real one-way loop past the hut and comes back down the same road', () => {
    // A vertex of the car-park aisle back to the junction: ridden after the summit, never on the way up.
    const aisle = { lat: 46.6127834, lon: 12.2944704 };
    expect(nearest(aisle.lat, aisle.lon).d).toBeGreaterThan(20);
    const round = nearest(aisle.lat, aisle.lon, climb.end, climb.end + 600);
    expect(round.d).toBeLessThan(4);
    expect(route.y[round.idx]).toBeLessThan(2333);
    expect(route.y[round.idx]).toBeGreaterThan(2305);
    const up = Math.floor((climb.start + 4000) / ROUTE_DS);
    let back = Infinity;
    for (let i = Math.floor(climb.end / ROUTE_DS) + 20; i < route.count; i += 2) {
      back = Math.min(back, Math.hypot(route.x[i] - route.x[up], route.z[i] - route.z[up]));
    }
    expect(back).toBeLessThan(6);
  });

  it('closes the lap and never jumps', () => {
    let worst = 0;
    for (let i = 0; i < route.count; i++) {
      const j = (i + 1) % route.count;
      worst = Math.max(worst, Math.hypot(route.x[j] - route.x[i], route.z[j] - route.z[i]));
    }
    expect(worst).toBeLessThan(2.5);
    // The 17-19 % ramps are short; nothing steeper than 20 % anywhere on the lap.
    expect(Math.max(...Array.from(route.grade, Math.abs))).toBeLessThan(0.2);
  });
});

describe('Mangart Saddle from Log pod Mangartom on its real road', () => {
  const c = REAL_CLIMB_MAP.get('mangart-log-pod-mangartom')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);
  const track = def.track!;
  const origin = (track as { origin?: { lat: number; lon: number } }).origin!;
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const xz = (lat: number, lon: number) => ({
    x: rad(lon - origin.lon) * Math.cos(rad(origin.lat)) * R,
    z: -rad(lat - origin.lat) * R,
  });
  const nearest = (lat: number, lon: number, from = 0, to = climb.end) => {
    const p = xz(lat, lon);
    let d = Infinity;
    let idx = 0;
    for (let i = Math.floor(from / ROUTE_DS); i <= Math.floor(to / ROUTE_DS) && i < route.count; i++) {
      const dist = Math.hypot(route.x[i] - p.x, route.z[i] - p.z);
      if (dist < d) {
        d = dist;
        idx = i;
      }
    }
    return { d, idx, along: idx * ROUTE_DS, y: route.y[idx] };
  };

  it('uses the OpenStreetMap line of road 203 and the Mangart road', () => {
    expect(hasRealRoad(c.id)).toBe(true);
    expect(track.hairpins).toBe('up');
  });

  it('keeps the published start, summit and gain', () => {
    // cols-cyclisme 1961 + 2491: 17.4 km from Log (645 m) to the saddle (2,084 m). OpenStreetMap's
    // line is 7.5 % shorter on the Mangart road (12.2 km on the chart, 11.0 km mapped); the
    // heights stay the chart's, so the gain is exact and the grades a little steeper.
    expect(climb.length / (c.lengthKm * 1000)).toBeGreaterThan(0.9);
    expect(climb.length / (c.lengthKm * 1000)).toBeLessThan(0.96);
    expect(climb.start).toBe(route.sectionStart[1]);
    expect(climb.startElevation).toBeCloseTo(645, 0);
    expect(climb.summitElevation).toBeCloseTo(2084, 0);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(5);
  });

  it('turns off road 203 at the published height of the junction', () => {
    // cols-cyclisme 1961 ends at the junction, 1,084 m at km 5.19.
    const j = nearest(46.423093, 13.5940569);
    expect(j.d).toBeLessThan(5);
    expect(Math.abs(j.y - 1084)).toBeLessThan(3);
  });

  it('goes through the five mapped tunnels on the way up', () => {
    const tunnels = route.works.filter((w) => w.kind === 'tunnel');
    expect(tunnels.map((t) => Math.round(t.to - t.from))).toEqual([137, 283, 35, 183, 133].map((m) => expect.closeTo(m, -1)));
    // Each tunnel's mapped ends (OpenStreetMap ways) are on the road where the tunnel starts or ends.
    const ends: [number, number][][] = [
      [[46.4301747, 13.6197251], [46.4310807, 13.620937]],
      [[46.4348118, 13.6252301], [46.4328953, 13.6276584]],
      [[46.4334848, 13.6272505], [46.4337236, 13.6275535]],
      [[46.4346623, 13.6284011], [46.4350506, 13.6260746]],
      [[46.4385954, 13.6355818], [46.4389425, 13.6372435]],
    ];
    tunnels.forEach((t, k) => {
      const at = ends[k].map(([lat, lon]) => nearest(lat, lon).along).sort((a, b) => a - b);
      expect(Math.abs(at[0] - t.from), `tunnel ${k + 1} entrance`).toBeLessThan(6);
      expect(Math.abs(at[1] - t.to), `tunnel ${k + 1} exit`).toBeLessThan(6);
      const mid = (t.from + t.to) / 2;
      expect(route.coveredAt(mid)).toBe(1);
      expect(route.coveredAt(t.from - 8)).toBe(0);
    });
  });

  it('crosses the Predel viaduct and passes the toll gate', () => {
    const viaduct = route.works.find((w) => w.name === 'Viadukt Predel')!;
    expect(viaduct.kind).toBe('bridge');
    expect(viaduct.structure).toBe('arch');
    expect(viaduct.to - viaduct.from).toBeGreaterThan(100);
    expect(viaduct.to - viaduct.from).toBeLessThan(112);
    const toll = route.works.filter((w) => w.kind === 'toll');
    // The toll gate (OSM) and the barrier just past the top parking (placed by hand, with a note).
    expect(toll).toHaveLength(2);
    expect(toll[0].from).toBeGreaterThan(viaduct.to);
    expect(toll[0].from).toBeLessThan(route.works.find((w) => w.kind === 'tunnel')!.from);
    expect(toll[1].note).toBeTruthy();
    const lot = route.def.track!.places!.lots!.find((l) => l.name === 'Mangart road parking' && Math.abs(l.x[0] - 1414.3) < 1)!;
    const near = (s: number) => Math.min(...lot.x.map((x, k) => Math.hypot(route.place(s, 0).x - x, route.place(s, 0).z - lot.z[k])));
    expect(near(toll[1].from)).toBeLessThan(25);
    expect(toll[1].from).toBeLessThan(climb.end - 1500);
  });

  it('keeps the mountain over each tunnel and drops the ground under the viaduct', () => {
    const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: def.seed, scenery: def.scenery, dem: route.terrain, ...workInput(route) });
    for (const t of route.works.filter((w) => w.kind === 'tunnel')) {
      const i = Math.round((t.from + t.to) / 2 / ROUTE_DS);
      // Over the road: the rock over the bore. For the camera: the road.
      expect(field.heightAt(route.x[i], route.z[i])).toBeGreaterThan(route.y[i] + BORE_CROWN + 1);
      expect(field.roofedRoad(route.x[i], route.z[i])).toBeCloseTo(route.y[i], 0);
      // The mouth stays open: the ground mesh leaves a hole there.
      const p = Math.round(t.from / ROUTE_DS) + 1;
      expect(field.inMouth(route.x[p], route.z[p])).toBe(true);
    }
    const v = route.works.find((w) => w.name === 'Viadukt Predel')!;
    const i = Math.round((v.from + v.to) / 2 / ROUTE_DS);
    const [rx, rz] = [-route.tz[i], route.tx[i]];
    for (const side of [-1, 1]) {
      const g = field.heightAt(route.x[i] + rx * side * (DECK_HALF + 1), route.z[i] + rz * side * (DECK_HALF + 1));
      // The published 60 m over the gorge, which the terrain grid smooths away.
      expect(route.y[i] - g).toBeGreaterThan(50);
    }
    // The gorge is one smooth valley: no wall where it meets the slopes or the road beyond.
    let steepest = 0;
    const step = 2;
    for (let a = -90; a <= 90; a += step) {
      for (let b = -90; b <= 90; b += step) {
        const x = route.x[i] + a, z = route.z[i] + b;
        const h = field.heightAt(x, z);
        steepest = Math.max(steepest, Math.abs(h - field.heightAt(x + step, z)) / step, Math.abs(h - field.heightAt(x, z + step)) / step);
      }
    }
    expect(steepest).toBeLessThan(4);
    // The road keeps its ground up to each end of the deck.
    for (const s of [v.from - 6, v.to + 6]) {
      const k = Math.round(s / ROUTE_DS);
      expect(Math.abs(field.heightAt(route.x[k], route.z[k]) - route.y[k])).toBeLessThan(1.5);
    }
  });

  it('goes round the one-way loop at the top and comes back down the same road', () => {
    const up = Math.floor((climb.start + 6000) / ROUTE_DS);
    let back = Infinity;
    for (let i = Math.floor(climb.end / ROUTE_DS) + 20; i < route.count; i += 2) {
      back = Math.min(back, Math.hypot(route.x[i] - route.x[up], route.z[i] - route.z[up]));
    }
    expect(back).toBeLessThan(6);
    // The way down goes through the same tunnels.
    const t = route.works.find((w) => w.kind === 'tunnel')!;
    const mid = Math.round((t.from + t.to) / 2 / ROUTE_DS);
    let down = -1;
    let best = Infinity;
    for (let i = Math.floor(climb.end / ROUTE_DS) + 20; i < route.count; i++) {
      const d = Math.hypot(route.x[i] - route.x[mid], route.z[i] - route.z[mid]);
      if (d < best) {
        best = d;
        down = i;
      }
    }
    expect(best).toBeLessThan(4);
    expect(route.coveredAt(down * ROUTE_DS)).toBe(1);
  });

  it('closes the lap and never jumps', () => {
    let worst = 0;
    for (let i = 0; i < route.count; i++) {
      const j = (i + 1) % route.count;
      worst = Math.max(worst, Math.hypot(route.x[j] - route.x[i], route.z[j] - route.z[i]));
    }
    expect(worst).toBeLessThan(2.5);
    expect(Math.max(...Array.from(route.grade, Math.abs))).toBeLessThan(0.16);
  });
});

describe('Alto del Gamoniteiro from Pola de Lena on its real road', () => {
  const c = REAL_CLIMB_MAP.get('gamoniteiro-pola-de-lena')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);

  it('keeps the published length, start, summit and gain', () => {
    expect(Math.abs(climb.length - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.01);
    expect(climb.startElevation).toBeCloseTo(307, 0);
    expect(climb.summitElevation).toBeCloseTo(1772, 0);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(8);
  });

  it('keeps every published kilometre, with the 5 m LiDAR shape inside it', () => {
    let steepest = 0;
    c.kmGrades.forEach((pct, k) => {
      const a = climb.start + k * 1000;
      const b = Math.min(climb.end, a + 1000);
      if (b - a < 900) return;
      expect(Math.abs(((route.elevationAt(b) - route.elevationAt(a)) / (b - a)) * 100 - pct)).toBeLessThan(0.6);
    });
    for (let s = climb.start; s + 100 < climb.end; s += 20) steepest = Math.max(steepest, (route.elevationAt(s + 100) - route.elevationAt(s)) / 100);
    expect(steepest).toBeGreaterThan(0.14);
    expect(steepest).toBeLessThan(0.175);
  });

  it('has the two summit masts off the road, the streams and one bridge', () => {
    const places = def.track!.places!;
    expect(places.masts).toHaveLength(2);
    expect(places.rivers!.length).toBeGreaterThan(0);
    for (const r of places.rivers!) for (let i = 1; i < r.y.length; i++) expect(r.y[i]).toBeLessThanOrEqual(r.y[i - 1] + 0.001);
    expect(def.works?.filter((w) => w.kind === 'bridge')).toHaveLength(1);
    expect(def.works?.filter((w) => w.kind === 'tunnel')).toHaveLength(0);
  });
});

describe('Bola del Mundo from Navacerrada on its real road', () => {
  const c = REAL_CLIMB_MAP.get('bola-del-mundo-navacerrada')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);

  it('keeps the published length, start, summit and gain', () => {
    expect(Math.abs(climb.length - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.01);
    expect(climb.startElevation).toBeCloseTo(1201, 0);
    expect(climb.summitElevation).toBeCloseTo(2258, 0);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(8);
  });

  it('passes every height the chart prints, with ramps close to its 20 %', () => {
    // Metres up the climb and the height there (altimetrias chart).
    for (const [m, h] of [[710, 1239], [1710, 1308], [2710, 1374], [3710, 1446], [4710, 1512], [5710, 1602], [6710, 1687], [7710, 1761], [8710, 1838], [9710, 1941], [10710, 2056], [11710, 2187]]) {
      const at = climb.start + (m / 12300) * climb.length;
      expect(Math.abs(route.elevationAt(at) - h), `${m} m`).toBeLessThan(2.5);
    }
    let steepest = 0;
    for (let s = climb.start; s + 100 < climb.end; s += 20) steepest = Math.max(steepest, (route.elevationAt(s + 100) - route.elevationAt(s)) / 100);
    expect(steepest).toBeGreaterThan(0.16);
    expect(steepest).toBeLessThan(0.205);
  });

  it('is concrete from the pass to the masts and back, and asphalt below', () => {
    const on = route.concrete!;
    const at = (s: number) => on[Math.round(route.wrap(s) / ROUTE_DS) % route.count];
    const from = def.track!.concrete![0].from;
    expect(climb.end - from).toBeGreaterThan(3000);
    expect(climb.end - from).toBeLessThan(3300);
    expect(at(from - 60)).toBe(0);
    expect(at(1000)).toBe(0);
    for (let s = from + 20; s < climb.end; s += 50) expect(at(s), `${s} m`).toBe(1);
    // The turn at the top, and the same road down.
    expect(at(climb.end + 40)).toBe(1);
    route.retraceOf!.forEach((j, i) => {
      if (j >= 0 && on[Math.round(j) % route.count]) expect(on[i]).toBe(1);
    });
  });

  it('has the reservoirs in the valley, one bridge, no tunnel, and no car park far from the road', () => {
    expect(def.track!.places!.lakes.map((l) => l.name)).toContain('Embalse de Navacerrada');
    expect(def.works?.map((w) => w.kind)).toEqual(['bridge']);
    for (const lot of def.track!.places!.lots) {
      lot.x.forEach((x, k) => {
        const d = Math.min(...Array.from(route.x, (rx, i) => Math.hypot(rx - x, route.z[i] - lot.z[k])));
        expect(d, lot.name).toBeLessThan(125);
      });
    }
  });
});

describe('Lagos de Covadonga on its real road', () => {
  const c = REAL_CLIMB_MAP.get('covadonga-cangas')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);

  it('uses the OpenStreetMap line with both lakes and the rivers', () => {
    expect(def.track?.places?.lakes.map((l) => l.name)).toEqual(['Lago Enol', 'Lago de la Ercina']);
    expect(def.track?.places?.rivers?.length).toBeGreaterThan(0);
  });

  it('keeps the published profile to 1,092 m, then goes on to the finish at Ercina', () => {
    expect(Math.abs(route.def.sections[1].length - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.01);
    expect(route.y[route.section.findIndex((s) => s === 1)]).toBeCloseTo(78, -1);
    expect(route.elevationAt(climb.start + 16 * 1000)).toBeCloseTo(1092, -1);
    expect(climb.summitElevation).toBeCloseTo(1115, -1);
    // The dip to Lago Enol is inside the timed climb.
    expect(route.elevationAt(climb.end - 1300)).toBeLessThan(1075);
  });

  it('comes down the same road', () => {
    expect(route.length).toBeGreaterThan(37000);
    expect(route.length).toBeLessThan(39000);
  });

  it('has its tunnel and bridges', () => {
    expect(new Set(route.works.map((w) => w.kind))).toEqual(new Set(['tunnel', 'bridge']));
  });
});

describe('Passo del Mortirolo from Mazzo on its real road', () => {
  const c = REAL_CLIMB_MAP.get('mortirolo-mazzo')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);

  it('keeps the published start, summit, gain and length', () => {
    expect(climb.start).toBe(0);
    expect(Math.abs(climb.length - 12400) / 12400).toBeLessThan(0.02);
    expect(climb.startElevation).toBeCloseTo(552, 0);
    expect(climb.summitElevation).toBeCloseTo(1852, 0);
  });

  it('stands the 33 hairpin signs where they are on the road, 33 at the foot', () => {
    const signs = findHairpins(route, climb);
    expect(signs.map((h) => h.number)).toEqual(Array.from({ length: 33 }, (_, i) => 33 - i));
    for (let i = 1; i < signs.length; i++) expect(signs[i].idx).toBeGreaterThan(signs[i - 1].idx);
  });

  it('has the mapped streams and the Pantani monument', () => {
    const places = def.track!.places!;
    expect(places.rivers!.length).toBeGreaterThan(5);
    // The water only falls along each stretch.
    for (const r of places.rivers!) for (let i = 1; i < r.y.length; i++) expect(r.y[i]).toBeLessThanOrEqual(r.y[i - 1]);
    expect(places.monument?.plate).toBe('PANTANI');
  });
});

describe('Monte Zoncolan from Ovaro on its real road', () => {
  const c = REAL_CLIMB_MAP.get('zoncolan-ovaro')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);

  it('keeps the published start, summit and gain, on the mapped road (3 % shorter than the chart)', () => {
    // OpenStreetMap's line is 9.87 km from the SR355 junction to the summit; the chart says 10.2
    // (Italian sources quote 10.1), so the chart's pieces are squeezed by that much.
    expect(Math.abs(climb.length - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.035);
    expect(climb.startElevation).toBeCloseTo(525, 0);
    expect(climb.summitElevation).toBeCloseTo(1730, 0);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(8);
  });

  it('keeps the steep wall through the forest, under the trainer limit', () => {
    let steepest = 0;
    for (let s = climb.start; s + 100 < climb.end; s += 20) steepest = Math.max(steepest, (route.elevationAt(s + 100) - route.elevationAt(s)) / 100);
    expect(steepest).toBeGreaterThan(0.155);
    // The chart's steepest piece is 20.3 %; on the 3 % shorter mapped road it is about 21 %.
    expect(Math.max(...Array.from(route.grade, Math.abs))).toBeLessThan(0.215);
    // Km 2.5 to 8.5 average well over 12 %.
    expect((route.elevationAt(climb.start + 8500) - route.elevationAt(climb.start + 2500)) / 6000).toBeGreaterThan(0.13);
  });

  it('has Ovaro, Lenzone and Liariis, the three tunnels, the bridge and only the Degano', () => {
    expect(def.towns?.map((t) => t.name)).toEqual(['Ovaro', 'Lenzone', 'Liariis']);
    expect(def.works?.filter((w) => w.kind === 'tunnel')).toHaveLength(3);
    expect(def.works?.filter((w) => w.kind === 'bridge')).toHaveLength(1);
    const places = def.track!.places!;
    // The small streams are left out (no water is visible from the road); the river runs downhill.
    expect(places.rivers).toHaveLength(1);
    for (const r of places.rivers!) for (let i = 1; i < r.y.length; i++) expect(r.y[i]).toBeLessThanOrEqual(r.y[i - 1] + 0.001);
    // Liariis's sloping village square is not paved as a car park.
    expect(places.lots.map((l) => l.name)).not.toContain('Piazza Pantò di Liariis');
    expect(places.banks?.map((bank) => bank.side)).toEqual([1]);
  });

  it('keeps the last hairpin but one round', () => {
    // Redrawn (`reshape`): the mapped line turns there on under 6 m. Radius through points 16 m apart.
    let tightest = Infinity;
    for (let s = climb.start + 9590; s < climb.start + 9650; s += 4) {
      const [a, b, c] = [s - 8, s, s + 8].map((m) => route.sample(m));
      const cross = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
      if (cross < 1e-6) continue;
      tightest = Math.min(tightest, (Math.hypot(b.x - a.x, b.z - a.z) * Math.hypot(c.x - b.x, c.z - b.z) * Math.hypot(a.x - c.x, a.z - c.z)) / (2 * cross));
    }
    expect(tightest).toBeGreaterThan(8);
  });
});

describe('Passo Fedaia from Caprile on its real road', () => {
  const c = REAL_CLIMB_MAP.get('fedaia-caprile')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);

  it('keeps the published length, start, summit and gain', () => {
    expect(Math.abs(climb.length - 14000)).toBeLessThan(60);
    expect(climb.startElevation).toBeCloseTo(1002, 0);
    expect(climb.summitElevation).toBeCloseTo(2057, 0);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(25);
  });

  it('holds the published height at every 500 m, under 16 %', () => {
    const chart = [1002, 1009, 1040, 1082, 1126, 1150, 1171, 1200, 1208, 1218, 1235, 1258, 1301, 1343, 1381, 1411, 1430, 1451, 1501, 1557, 1614, 1670, 1731, 1797, 1842, 1896, 1948, 2005, 2057];
    chart.forEach((h, k) => expect(Math.abs(route.elevationAt(climb.start + (climb.length * k) / 28) - h), `${k / 2} km`).toBeLessThan(2));
    expect(Math.max(...Array.from(route.grade, Math.abs))).toBeLessThan(0.16);
    // The straight wall above Malga Ciapela.
    expect((route.elevationAt(climb.start + 12000) - route.elevationAt(climb.start + 9000)) / 3000).toBeGreaterThan(0.108);
  });

  it('has its villages, two tunnels, the gallery and only the two rivers', () => {
    expect(def.towns?.map((t) => t.name)).toEqual(['Caprile', 'Savinèr di Laste', 'Rocca Pietore', 'Col di Rocca', 'Bosco Verde', 'Pian', 'Sottoguda', 'Malga Ciapela']);
    expect(def.works?.filter((w) => w.kind === 'tunnel')).toHaveLength(2);
    expect(def.works?.filter((w) => w.kind === 'gallery')).toHaveLength(1);
    const places = def.track!.places!;
    expect(places.lakes.map((l) => l.name)).toEqual(['Lago di Fedaia']);
    for (const r of places.rivers!) for (let i = 1; i < r.y.length; i++) expect(r.y[i]).toBeLessThanOrEqual(r.y[i - 1] + 0.001);
  });

  it('turns on the real loop at the top: out through the short tunnel, back on the old road beside it', () => {
    const tunnel = def.works!.filter((w) => w.kind === 'tunnel')[1];
    expect(tunnel.from).toBeGreaterThan(climb.end);
    // The way back passes the tunnel on the outside, not through it.
    const mid = route.sample((tunnel.from + tunnel.to) / 2);
    let near = Infinity;
    for (let s = tunnel.to + 100; s < tunnel.to + 400; s += 4) {
      const p = route.sample(s);
      near = Math.min(near, Math.hypot(p.x - mid.x, p.z - mid.z));
    }
    expect(near).toBeGreaterThan(15);
    expect(near).toBeLessThan(60);
  });
});

describe('Sa Calobra on its real road', () => {
  const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('sa-calobra')!));
  const climb = publishedClimb(route);
  const terrain = route.def.track!.terrain!;
  const fs = (globalThis as unknown as { process: { getBuiltinModule(m: string): { readFileSync(u: URL): Uint8Array } } }).process.getBuiltinModule('node:fs');

  it('climbs 10 km from the port to the Coll dels Reis, the published profile from 62 m', () => {
    expect(Math.abs(climb.length - 10030)).toBeLessThan(100);
    expect(climb.startElevation).toBeCloseTo(23, 0);
    expect(route.elevationAt(climb.start + 660)).toBeCloseTo(62, 0);
    expect(climb.summitElevation).toBeCloseTo(731, 0);
  });

  it('passes under its own bridge at the knot, with a clear road below the deck', () => {
    const bridge = route.works.find((w) => w.kind === 'bridge' && w.from > climb.end - 800)!;
    expect(Math.abs(bridge.to - bridge.from - 13)).toBeLessThan(2);
    const mid = Math.round((bridge.from + bridge.to) / 2 / ROUTE_DS);
    // The open road that runs nearest under the middle of the deck.
    let under = -1;
    let near = Infinity;
    for (let i = 0; i < mid - 30; i++) {
      const d = Math.hypot(route.x[i] - route.x[mid], route.z[i] - route.z[mid]);
      if (d < near) [under, near] = [i, d];
    }
    expect(near).toBeLessThan(3);
    expect(route.y[mid] - route.y[under]).toBeGreaterThan(8);
    const raw = fs.readFileSync(new URL(`../../assets/terrain/${terrain.file}`, import.meta.url));
    const words = new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
    const dem = splitGrids(words, terrain.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
    const def = route.def;
    const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: def.seed, scenery: def.scenery, dem, ...workInput(route) });
    // For 10 m each way along the lower road: ground just under its asphalt, edge to edge.
    for (let i = under - 5; i <= under + 5; i++) {
      for (const l of [-3.8, 0, 3.8]) {
        const over = field.heightAt(route.x[i] - route.tz[i] * l, route.z[i] + route.tx[i] * l) - route.y[i];
        expect(over, `lower road ${(i - under) * ROUTE_DS} m, ${l} m across`).toBeLessThan(0);
        expect(over).toBeGreaterThan(-1);
      }
    }
  });
});

describe('the Furkapass from Oberwald on its real road', () => {
  const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('furka-oberwald')!));
  const climb = publishedClimb(route);

  it('climbs 17 km from Oberwald to the pass, on the survey of the road itself', () => {
    expect(Math.abs(climb.length - 17120)).toBeLessThan(100);
    expect(Math.abs(climb.startElevation - 1369)).toBeLessThan(3);
    expect(Math.abs(climb.summitElevation - 2429)).toBeLessThan(3);
    expect(route.def.track!.source).toMatch(/swisstopo/);
  });

  it('turns a full 180 degrees round the Hotel Belvedere', () => {
    // The hotel at 46.57667, 8.38838 in the track's frame (world/belvedere.ts).
    const hx = 1374.6, hz = -2010.2;
    let near = Infinity;
    for (let s = climb.start + 14300; s < climb.start + 14600; s += 2) {
      const p = route.sample(s);
      near = Math.min(near, Math.hypot(p.x - hx, p.z - hz));
    }
    expect(near).toBeLessThan(25);
    const heading = (s: number) => {
      const [a, b] = [route.sample(s - 4), route.sample(s + 4)];
      return Math.atan2(b.z - a.z, b.x - a.x);
    };
    // Turned all the way, added up step by step, from beside the hotel to beside it again.
    let turned = 0;
    for (let s = 14430; s < 14530; s += 4) {
      const d = heading(s + 4) - heading(s);
      turned += Math.atan2(Math.sin(d), Math.cos(d));
    }
    expect((Math.abs(turned) * 180) / Math.PI).toBeGreaterThan(165);
    expect((Math.abs(turned) * 180) / Math.PI).toBeLessThan(200);
  });
});

describe('Cime de la Bonette from Jausiers on its real road', () => {
  const c = REAL_CLIMB_MAP.get('bonette-jausiers')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);

  it('keeps the published start, summit and gain, on the mapped road (3 % shorter than the chart)', () => {
    // OpenStreetMap's line is 23.28 km from Jausiers to the high point; the chart rounds to 24.
    expect(Math.abs(climb.length - 23275)).toBeLessThan(30);
    expect(climb.startElevation).toBeCloseTo(1213, 0);
    expect(climb.summitElevation).toBeCloseTo(2802, 0);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(12);
    expect(route.elevationAt(climb.start + 22200)).toBeCloseTo(2715, -1);
  });

  it('is steepest on the ring round the Cime, under the published 15 %', () => {
    let steepest = 0;
    let at = 0;
    for (let s = climb.start; s + 100 < climb.end; s += 10) {
      const g = (route.elevationAt(s + 100) - route.elevationAt(s)) / 100;
      if (g > steepest) [steepest, at] = [g, s - climb.start];
    }
    expect(at).toBeGreaterThan(22200);
    expect(steepest).toBeGreaterThan(0.11);
    expect(Math.max(...Array.from(route.grade, Math.abs))).toBeLessThan(0.16);
  });

  it('goes round the Cime on the real one-way ring and back down to Jausiers', () => {
    // Up 1,078 m from the col and 876 m down the other side: the two legs are far apart in between.
    const up = route.sample(climb.end - 500);
    let near = Infinity;
    for (let s = climb.end + 5; s < climb.end + 870; s += 2) {
      const p = route.sample(s);
      near = Math.min(near, Math.hypot(p.x - up.x, p.z - up.z));
    }
    expect(near).toBeGreaterThan(100);
    const col = route.sample(climb.end - 1078);
    const back = route.sample(climb.end + 876);
    expect(Math.hypot(col.x - back.x, col.z - back.z)).toBeLessThan(12);
    expect(Math.abs(col.y - back.y)).toBeLessThan(1);
    expect(route.length).toBeGreaterThan(2 * 23191);
  });

  it('has Jausiers, Lans and La Chalannette, both lakes and streams that run downhill', () => {
    expect(def.towns?.map((t) => t.name)).toEqual(['Jausiers', 'Lans', 'La Chalannette']);
    const places = def.track!.places!;
    expect(places.lakes!.map((l) => l.name)).toContain("Plan d'eau de Siguret");
    expect(places.lakes).toHaveLength(2);
    expect(places.rivers!.length).toBeGreaterThan(25);
    for (const r of places.rivers!) for (let i = 1; i < r.y.length; i++) expect(r.y[i]).toBeLessThanOrEqual(r.y[i - 1] + 0.001);
  });
});

describe('Col de la Loze from Brides-les-Bains on its real road', () => {
  const c = REAL_CLIMB_MAP.get('loze-brides-les-bains')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);

  it('keeps the published length, start, summit and gain', () => {
    expect(Math.abs(climb.length - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.01);
    expect(climb.startElevation).toBeCloseTo(589, 0);
    expect(climb.summitElevation).toBeCloseTo(2304, 0);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(8);
  });

  it('keeps every published kilometre, with the ramps of the survey inside it', () => {
    let steepest = 0;
    c.kmGrades.forEach((pct, k) => {
      const a = climb.start + k * 1000;
      const b = Math.min(climb.end, a + 1000);
      if (b - a < 900) return;
      expect(Math.abs(((route.elevationAt(b) - route.elevationAt(a)) / (b - a)) * 100 - pct)).toBeLessThan(0.6);
    });
    for (let s = climb.start; s + 100 < climb.end; s += 20) steepest = Math.max(steepest, (route.elevationAt(s + 100) - route.elevationAt(s)) / 100);
    expect(steepest).toBeGreaterThan(0.15);
    expect(steepest).toBeLessThan(0.205);
  });

  it('comes back down the same road, with a turn at both ends', () => {
    expect(Math.abs(route.length - 2 * climb.length)).toBeLessThan(400);
    let back = 0;
    for (let i = 0; i < route.count; i++) if (route.retraceOf![i] >= 0) back++;
    expect(back * ROUTE_DS).toBeGreaterThan(climb.length * 0.95);
  });

  it('has two bridges, no tunnel, and rivers that only run down', () => {
    expect(def.works?.filter((w) => w.kind === 'bridge')).toHaveLength(2);
    expect(def.works?.filter((w) => w.kind === 'tunnel')).toHaveLength(0);
    const rivers = def.track!.places!.rivers!;
    expect(rivers.length).toBeGreaterThan(0);
    for (const r of rivers) for (let i = 1; i < r.y.length; i++) expect(r.y[i]).toBeLessThanOrEqual(r.y[i - 1] + 0.001);
  });

  it('rides the roundabout at 11.04 km the way the traffic runs: a short hop up, three quarters round down', () => {
    // The ring's middle, from OpenStreetMap's six ways.
    const [cx, cz] = [-544.3, 680.2];
    const on = { up: 0, down: 0 };
    let turned = 0;
    for (let i = 0; i < route.count; i++) {
      if (Math.abs(Math.hypot(route.x[i] - cx, route.z[i] - cz) - 13) > 2.2) continue;
      if (i * ROUTE_DS < climb.end) on.up += ROUTE_DS;
      else {
        on.down += ROUTE_DS;
        const j = (i + 1) % route.count;
        const [ax, az, bx, bz] = [route.x[i] - cx, route.z[i] - cz, route.x[j] - cx, route.z[j] - cz];
        turned += Math.atan2(ax * bz - az * bx, ax * bx + az * bz);
      }
    }
    expect(on.up).toBeLessThan(45);
    expect(on.down).toBeGreaterThan(40);
    // Anticlockwise seen from above (x east, z south): the angle falls.
    expect(turned).toBeLessThan(-2.2);
  });

  it('has the mapped junctions, roundabouts, houses and hotels', () => {
    expect(def.sideRoads!.length).toBeGreaterThan(20);
    expect(def.sideRings).toHaveLength(3);
    const [chandon, meribel] = def.track!.places!.chalets!;
    expect(chandon.houses.length).toBeLessThan(35);
    expect(meribel.houses.length).toBeGreaterThan(400);
    expect(meribel.houses.filter((h) => h.hotel).length).toBeGreaterThanOrEqual(9);
    // The biggest wing first, every wing a sane size.
    for (const h of [...chandon.houses, ...meribel.houses]) for (const [, , l, w] of h.parts) {
      expect(l).toBeGreaterThanOrEqual(w - 0.05);
      expect(w).toBeGreaterThanOrEqual(3.4);
    }
  });

  it('narrows to the bike path above Méribel, up and down', () => {
    const at = (s: number) => route.halfWidth(Math.floor(route.wrap(s) / ROUTE_DS));
    const from = climb.foot + 15414;
    expect(at(from - 20)).toBeCloseTo(ROAD_HALF_WIDTH, 5);
    for (let s = from + 40; s < climb.end; s += 50) expect(at(s)).toBeCloseTo(2, 5);
    for (let i = 0; i < route.count; i++) {
      const j = route.retraceOf![i];
      if (j >= 0) expect(Math.abs(route.halfWidth(i) - route.halfWidth(Math.round(j) % route.count))).toBeLessThan(0.01);
    }
    expect(at(route.narrowSpan!.to + 20)).toBeCloseTo(ROAD_HALF_WIDTH, 5);
  });

  it('keeps riders on the path, on their own side of the middle', () => {
    const s = climb.foot + 18000;
    for (const dir of [1, -1]) {
      const file = route.rideLat(s, 2.3 * dir, dir) * dir;
      expect(file).toBeGreaterThan(1);
      expect(file).toBeLessThan(2);
      // Side by side on a full road is still side by side here.
      expect(file - route.rideLat(s, 1.5 * dir, dir) * dir).toBeGreaterThan(0.7);
    }
    for (let lat = -3.6; lat <= 3.6; lat += 0.2) for (const dir of [1, -1]) expect(Math.abs(route.rideLat(s, lat, dir))).toBeLessThan(1.6);
    expect(route.rideLat(climb.foot + 5000, 2.3, 1)).toBe(2.3);
  });
});

describe('Hautacam from Ayros-Arbouix on its real road', () => {
  const c = REAL_CLIMB_MAP.get('hautacam-ayros-arbouix')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = publishedClimb(route);
  const t = def.track!;

  it('keeps the published length, start, summit and every kilometre of the 2025 chart', () => {
    expect(Math.abs(climb.length - c.lengthKm * 1000) / (c.lengthKm * 1000)).toBeLessThan(0.01);
    expect(climb.startElevation).toBeCloseTo(456, 0);
    expect(climb.summitElevation).toBeCloseTo(1520, 0);
    expect(Math.abs(climb.gain - c.gain)).toBeLessThan(5);
    const scale = climb.length / (c.lengthKm * 1000);
    for (let k = 0; k < 13; k++) {
      const rise = route.elevationAt(climb.start + (k + 1) * 1000 * scale) - route.elevationAt(climb.start + k * 1000 * scale);
      expect(Math.abs(rise / (1000 * scale) - c.kmGrades[k] / 100), `km ${k + 1}`).toBeLessThan(0.006);
    }
  });

  it('has its uneven slope: ramps of 13 % and a dip at Artalens, under the trainer limit', () => {
    let steepest = 0;
    let dip = 0;
    for (let s = climb.start; s + 100 < climb.end; s += 10) {
      const g = (route.elevationAt(s + 100) - route.elevationAt(s)) / 100;
      steepest = Math.max(steepest, g);
      if (s > climb.start + 5000 && s < climb.start + 6200) dip = Math.min(dip, g);
    }
    expect(steepest).toBeGreaterThan(0.12);
    expect(dip).toBeLessThan(-0.02);
    expect(Math.max(...Array.from(route.grade, Math.abs))).toBeLessThan(0.16);
  });

  it('turns round the summit platform and comes back down the D 100, level with the road beside it', () => {
    // 308 m round the platform; the road and the way back share one tarmac surface.
    const top = Math.round(climb.end / ROUTE_DS);
    let beside = 0;
    for (let i = top + 60; i < top + 140; i++) {
      let near = Infinity;
      let k = 0;
      for (let j = top - 115; j <= top; j++) {
        const d = Math.hypot(route.x[i] - route.x[j], route.z[i] - route.z[j]);
        if (d < near) [near, k] = [d, j];
      }
      if (near < 6 || near > 20) continue;
      beside++;
      // Cross slope of the tarmac between the two: a car park, not a bank.
      expect(Math.abs(route.y[i] - route.y[k]) / near, `${(i - top) * ROUTE_DS} m past the summit`).toBeLessThan(0.1);
    }
    expect(beside).toBeGreaterThan(30);
    // The way down is the way up.
    expect(route.retraceOf).toBeDefined();
    expect(t.places!.lots.find((l) => l.name === 'Hautacam')?.paved).toBe(true);
  });

  it('has its five villages, two bridges, no tunnel, and only the streams under the bridges and the Gave', () => {
    expect(def.towns?.map((town) => town.name)).toEqual(['Ayros', 'Arbouix', 'Souin', 'Artalens', 'Saint-André']);
    // Farms along a country road, however many OpenStreetMap maps: no blocks of flats or lights.
    expect(def.towns?.filter((town) => town.real?.rural).map((town) => town.name)).toEqual(['Arbouix', 'Artalens']);
    expect(def.works?.map((w) => w.kind)).toEqual(['bridge', 'bridge']);
    const rivers = t.places!.rivers!;
    expect(rivers.length).toBeGreaterThan(2);
    for (const r of rivers) for (let i = 1; i < r.y.length; i++) expect(r.y[i]).toBeLessThanOrEqual(r.y[i - 1] + 0.001);
  });
});

describe('Monte Grappa from Semonzo on its real road', () => {
  const def = realClimbRoute(REAL_CLIMB_MAP.get('monte-grappa-semonzo')!);
  const route = getRoute(def);
  const climb = publishedClimb(route);

  it('climbs 19.04 km from the village street to Rifugio Bassano', () => {
    expect(Math.abs(climb.length - 19040)).toBeLessThan(60);
    expect(climb.startElevation).toBeCloseTo(185, 0);
    expect(Math.abs(climb.summitElevation - 1731)).toBeLessThan(1);
    // The published profile's foot (215 m, 0.44 km in) and its end at the SP 149 (1,675 m, 18.36 km);
    // the foot meets the surveyed street at 211 m.
    expect(Math.abs(route.elevationAt(climb.start + 441) - 215)).toBeLessThan(6);
    expect(Math.abs(route.elevationAt(climb.start + 18285) - 1675)).toBeLessThan(6);
    // The steep part past Campo Croce and Camol.
    expect((route.elevationAt(climb.start + 13000) - route.elevationAt(climb.start + 12000)) / 1000).toBeGreaterThan(0.09);
  });

  it('comes back down on the same road, round a loop at the top and one at the bottom', () => {
    expect(route.retraceOf).toBeTruthy();
    const down = Array.from(route.retraceOf!).filter((i) => i >= 0).length * ROUTE_DS;
    expect(down).toBeGreaterThan(18500);
    expect(route.length).toBeGreaterThan(38000);
    expect(route.length).toBeLessThan(38600);
  });

  it('has its 28 numbered hairpins, both short tunnels, Semonzo, three ponds and no river', () => {
    expect(def.track!.hairpinCount).toBe(28);
    expect(def.works?.filter((w) => w.kind === 'tunnel')).toHaveLength(2);
    expect(def.towns?.map((t) => t.name)).toEqual(['Semonzo del Grappa']);
    expect(def.track!.places!.lakes).toHaveLength(3);
    expect(def.track!.places!.rivers ?? []).toHaveLength(0);
  });
});

describe('Los Machucos from Bustablado on its real road', () => {
  const c = REAL_CLIMB_MAP.get('los-machucos-bustablado')!;
  const def = realClimbRoute(c);
  const route = getRoute(def);
  const climb = route.climbs[0];
  const places = def.track!.places!;

  it('climbs 8.87 km from the village to the pass, every kilometre at its published height', () => {
    const length = climb.roadEnd! - climb.foot;
    expect(Math.abs(length - c.lengthKm * 1000)).toBeLessThan(60);
    expect(route.elevationAt(climb.foot)).toBeCloseTo(c.startElevation, 0);
    expect(route.elevationAt(climb.roadEnd!)).toBeCloseTo(c.summitElevation, 0);
    let y = c.startElevation;
    for (let k = 0; k < Math.floor(c.lengthKm); k++) {
      y += c.kmGrades[k] * 10;
      const s = climb.foot + ((k + 1) * 1000 * length) / (c.lengthKm * 1000);
      expect(Math.abs(route.elevationAt(s) - y), `km ${k + 1}`).toBeLessThan(6);
    }
  });

  it('times 7.3 km from the first steep ramp to the cow, with road left to ride past the finish', () => {
    expect(Math.abs(climb.length - 7320)).toBeLessThan(40);
    expect(climb.gain).toBeGreaterThan(620);
    // The line lies right below the ramp: over 11 % just past it, gentler before.
    expect(route.gradeAt(climb.start + 15)).toBeGreaterThan(0.11);
    expect(route.gradeAt(climb.start - 20)).toBeLessThan(0.08);
    expect(climb.roadEnd! - climb.end).toBeGreaterThan(1200);
    const near = Math.hypot(places.cow!.x - route.x[Math.round(climb.end / ROUTE_DS)], places.cow!.z - route.z[Math.round(climb.end / ROUTE_DS)]);
    expect(near).toBeLessThan(60);
    // The ramps the climb is known for.
    expect(climb.maxGrade).toBeGreaterThan(0.2);
  });

  it('is a narrow lane with grooved concrete, the same on the way down', () => {
    const at = (s: number) => Math.round(s / ROUTE_DS);
    const edge = (i: number) => {
      const a = route.place(i * ROUTE_DS, -ROAD_HALF_WIDTH), b = route.place(i * ROUTE_DS, ROAD_HALF_WIDTH);
      return Math.hypot(a.x - b.x, a.z - b.z);
    };
    expect(edge(at(5000))).toBeCloseTo(4.8, 1);
    for (const span of def.scenery.concrete!) expect(route.surface![at((span.from + span.to) / 2)] & SURFACE_CONCRETE).toBeTruthy();
    for (let i = 0; i < route.count; i += 25) {
      const back = route.retraceOf![i];
      if (back >= 0) expect(route.surface![i]).toBe(route.surface![Math.round(back)]);
    }
  });

  it('has the mapped village, cabins, cow and river, and no invented road', () => {
    expect(places.huts!.filter((h) => h.house).length).toBeGreaterThan(40);
    expect(places.huts!.filter((h) => !h.house).length).toBeGreaterThan(80);
    expect(places.culverts).toHaveLength(2);
    for (const r of places.rivers!) for (let i = 1; i < r.y.length; i++) expect(r.y[i]).toBeLessThanOrEqual(r.y[i - 1] + 0.001);
    expect(def.works?.filter((w) => w.kind === 'bridge')).toHaveLength(2);
    expect(def.works?.filter((w) => w.kind === 'tunnel' || w.kind === 'gallery')).toHaveLength(0);
    expect(def.sideRoads).toEqual([]);
  });
});
