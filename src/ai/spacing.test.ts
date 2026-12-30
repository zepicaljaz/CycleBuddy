// Hill climb races: nobody rides through anybody else, on a wide road or a narrow one.
import { beforeAll, describe, expect, it } from 'vitest';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { getRouteDef } from '../routes/definitions';
import { getRoute, Route } from '../routes/route';
import { DEFAULT_COLORS } from '../world/riders';
import { RideSim, type Racer } from './peloton';

const race = (route: Route, startS: number, finishS: number) => {
  const sim = new RideSim(route, {
    startS, finishS, aiCount: 75, topWkg: 5, bottomWkg: 3, seed: 4,
    player: { name: 'Me', massKg: 72, ftp: 250, colors: DEFAULT_COLORS },
  });
  sim.started = true;
  return sim;
};

/** Rides `seconds` and lists the pairs drawn through each other: a bike's length and bars' width both shared. */
function overlaps(sim: RideSim, route: Route, watts: number, seconds: number): string[] {
  const dir = sim.raceDir();
  const out: string[] = [];
  const at = (r: Racer) => route.rideOffset(r.s, r.lat, dir);
  for (let step = 0; sim.time < seconds; step++) {
    if (step % 4 === 0) {
      const line = [...sim.racers].filter((r) => (r.s - sim.finishLine) * dir < 120).sort((a, b) => a.s - b.s);
      for (let i = 0; i < line.length; i++) {
        for (let j = i + 1; j < line.length && line[j].s - line[i].s < 1.7; j++) {
          if (Math.abs(at(line[i]) - at(line[j])) < 0.5) out.push(`${sim.time.toFixed(1)} s: ${line[i].name} and ${line[j].name}`);
        }
      }
    }
    sim.step(0.05, watts, 85);
  }
  return out;
}

describe('hill climb riders keep clear of each other', () => {
  beforeAll(async () => {
    await ensureTrack('mortirolo-mazzo');
  });
  const generated = new Route(getRouteDef('alpine'));

  it.each([120, 230, 420])('on a wide road, with you at %i W', (watts) => {
    const c = generated.climbs[0];
    expect(overlaps(race(generated, c.start, c.end), generated, watts, 240)).toEqual([]);
  });

  it('to the line and past it, sprint and all', () => {
    const c = generated.climbs[0];
    expect(overlaps(race(generated, c.start, c.start + 900), generated, 260, 330)).toEqual([]);
  });

  it.each([120, 420])('on a road 4 m wide, with you at %i W', (watts) => {
    const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('mortirolo-mazzo')!));
    const c = route.climbs[0];
    expect(route.rideReach(c.start + 500)).toBeLessThan(1.7);
    expect(overlaps(race(route, c.start, c.end), route, watts, 240)).toEqual([]);
  });

  it('and nobody is left behind a slow rider for the whole climb', () => {
    const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('mortirolo-mazzo')!));
    const c = route.climbs[0];
    const sim = race(route, c.start, c.end);
    while (sim.time < 300) sim.step(0.1, 110, 85);
    // You ride at half anybody's power: they are all well up the road.
    for (const r of sim.racers) if (!r.isPlayer) expect(r.s - sim.player.s, r.name).toBeGreaterThan(50);
  });

  it('brings a rider back from the far side of an empty road', () => {
    const c = generated.climbs[0];
    const sim = race(generated, c.start, c.end);
    const home = sim.player.lat;
    for (const r of sim.racers) if (!r.isPlayer) r.s += 3000;
    sim.player.lat = sim.player.latTarget = -2.5;
    while (sim.time < 30) sim.step(0.05, 250, 85);
    expect(sim.player.lat).toBeCloseTo(home, 0);
  });

  it('finds the lane that draws a rider at a given place across any road', () => {
    const narrow = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('mortirolo-mazzo')!));
    for (const route of [generated, narrow]) {
      for (const dir of [1, -1]) {
        for (const s of [200, 1500, 4000]) {
          for (const share of [-0.9, -0.4, 0, 0.6, 0.95]) {
            const offset = share * route.rideReach(s);
            expect(route.rideOffset(s, route.latForOffset(s, offset, dir), dir)).toBeCloseTo(offset, 4);
          }
        }
      }
    }
  });
});
