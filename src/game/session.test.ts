import { describe, expect, it } from 'vitest';
import type { DeviceManager } from '../ble/devices';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { getRoute, REVERSE_SIDE_NAME, routeStarts, type Climb, type Route } from '../routes/route';
import { getRouteDef, ROUTES } from '../routes/definitions';
import type { Profile } from '../storage/types';
import { DEFAULT_COLORS } from '../world/riders';
import { RideSession } from './session';

await Promise.all([ensureTrack('tourmalet-luz'), ensureTrack('alpe-dhuez-bourg-doisans')]);

const devices = {
  currentPower: () => 250,
  currentCadence: () => 85,
  currentHeartRate: () => null,
  updateGrade() {},
  setErgWatts() {},
  releaseToFlat() {},
} as unknown as DeviceManager;

const profile = { name: 'Me', weightKg: 75, ftp: 250, difficulty: 100, colors: { ...DEFAULT_COLORS } } as Profile;

const real = (id: string) => getRoute(realClimbRoute(REAL_CLIMB_MAP.get(id)!));

/** A Free ride from `startS` for `seconds`, and when (in ride time) the climb's timer began. */
function freeRide(route: Route, startS: number, seconds: number) {
  const session = new RideSession({ mode: 'free', route, profile, startS, aiCount: 0, seed: 1 });
  const tracker = () => (session as unknown as { climbTrackers: { climb: { id: string }; startTime: number | null }[] }).climbTrackers[0];
  let crossedAt: number | null = null;
  for (let i = 0; i < seconds * 10; i++) {
    session.update(0.1, devices);
    if (tracker().startTime !== null && crossedAt === null) crossedAt = session.playerS;
  }
  return { startTime: tracker().startTime, crossedAt };
}

describe('Free ride climb timing', () => {
  it('times a climb that begins at kilometre 0', () => {
    const route = real('tourmalet-luz');
    expect(route.climbs[0].start).toBe(0);
    const ride = freeRide(route, 0, 5);
    expect(ride.startTime).not.toBeNull();
    expect(ride.startTime!).toBeLessThan(0.5);
  });

  it('times a climb from a “Below” start that sits on its start line', () => {
    const route = getRoute(getRouteDef('hautecombe'));
    const climb = route.climbs.find((c) => c.id === 'hcb-cimes')!;
    const below = routeStarts(route).find((s) => s.name === `Below ${climb.name}`)!;
    expect(below.s).toBe(climb.start);
    const session = new RideSession({ mode: 'free', route, profile, startS: below.s, aiCount: 0, seed: 1 });
    for (let i = 0; i < 50; i++) session.update(0.1, devices);
    const trackers = (session as unknown as { climbTrackers: { climb: { id: string }; startTime: number | null }[] }).climbTrackers;
    expect(trackers.find((t) => t.climb.id === climb.id)!.startTime).not.toBeNull();
  });

  it('starts the clock on the hill climb start line, not at the foot of the road', () => {
    const route = real('alpe-dhuez-bourg-doisans');
    const line = route.climbs[0].start;
    expect(line).toBeGreaterThan(600);
    // Rolling in from 60 m below the line: nothing is timed until the line, then it is.
    const short = freeRide(route, line - 60, 2);
    expect(short.startTime).toBeNull();
    const ride = freeRide(route, line - 60, 30);
    expect(ride.crossedAt).not.toBeNull();
    expect(ride.crossedAt! - line).toBeGreaterThanOrEqual(0);
    expect(ride.crossedAt! - line).toBeLessThan(2);
    // A hill climb race starts its field on the same line.
    const race = new RideSession({ mode: 'race', route, climb: route.climbs[0], profile, aiCount: 10, seed: 1 });
    expect(race.startDistance).toBe(line);
    expect(line - race.player.s).toBeGreaterThanOrEqual(0);
    expect(line - race.player.s).toBeLessThan(12);
  });
});

describe('climbing power', () => {
  it('counts only the power ridden on a climb, going up it', () => {
    const route = real('alpe-dhuez-bourg-doisans');
    const line = route.climbs[0].start;
    const session = new RideSession({ mode: 'free', route, profile, startS: line - 100, aiCount: 0, seed: 1 });
    let watts = 100;
    const rider = { ...devices, currentPower: () => watts } as unknown as DeviceManager;
    while (session.playerS < line) session.update(0.1, rider);
    expect(session.climbAvgPower).toBeNull();
    watts = 300;
    for (let i = 0; i < 300; i++) session.update(0.1, rider);
    // The step that crossed the line still carried the old power.
    expect(session.climbAvgPower).toBeGreaterThan(299);
    expect(session.avgPower).toBeLessThan(300);
  });
});

describe('hill climb race clock', () => {
  it('runs from the start line to the finish line, not from GO', () => {
    // Mesa Rim: a 3 km climb, the shortest a hill climb race offers, so the whole race fits in a test.
    const route = getRoute(getRouteDef('dunes'));
    const climb = route.climbs[0];
    const race = new RideSession({ mode: 'race', route, climb, profile, aiCount: 10, seed: 1 });
    const player = race.player;
    expect(player.s).toBeLessThan(climb.start);

    // Ride until just before the line: the race is on, the clock has not started.
    while (race.state === 'countdown') race.update(0.1, devices);
    race.update(0.1, devices);
    expect(player.s).toBeLessThan(climb.start);
    expect(race.sim.time).toBeGreaterThan(0);
    expect(race.raceClock).toBe(0);

    while (player.s < climb.start + 20) race.update(0.1, devices);
    expect(player.startTime).toBeGreaterThan(0);
    expect(race.raceClock).toBeCloseTo(race.sim.time - player.startTime!, 6);

    for (let i = 0; i < 20_000 && player.finishTime === null; i++) race.update(0.1, devices);
    expect(player.finishTime).not.toBeNull();
    // Line to line: the saved time, the HUD and the result card are the same number.
    expect(race.raceClock).toBeCloseTo(player.finishTime! - player.startTime!, 6);
    // The race sheet counts from the gun; the clock and the saved climb time stay line to line.
    expect(race.summary().race!.finishTimeSec).toBeCloseTo(player.finishTime!, 6);
    // And it stands still while the rider rolls on past the banner.
    const result = race.raceClock;
    race.update(0.5, devices);
    expect(race.raceClock).toBe(result);
  });
});

describe('power on the climb being ridden', () => {
  it('starts afresh at the foot and is gone past the summit', () => {
    const route = getRoute(getRouteDef('hautecombe'));
    const climb = route.climbs.find((c) => c.id === 'hcb-cimes')!;
    let watts = 200;
    const pedals = { ...devices, currentPower: () => watts } as unknown as DeviceManager;
    const session = new RideSession({ mode: 'free', route, profile, startS: climb.start - 50, aiCount: 0, seed: 1 });
    session.update(0.1, pedals);
    expect(session.climbPowerOn(climb.id)).toBeNull();
    while (session.playerS < climb.start + 30) session.update(0.1, pedals);
    expect(session.climbPowerOn(climb.id)).toBeCloseTo(200);
    // Turned back to the foot (moved by hand) and onto it again: only the new effort counts.
    session.player.s = climb.start - 20;
    session.update(0.1, pedals);
    watts = 300;
    while (session.playerS < climb.start + 30) session.update(0.1, pedals);
    expect(session.climbPowerOn(climb.id)).toBeCloseTo(300);
    expect(session.climbAvgPower!).toBeGreaterThan(200);
    expect(session.climbAvgPower!).toBeLessThan(300);
    session.player.s = climb.end + 5;
    session.update(0.1, pedals);
    expect(session.climbPowerOn(climb.id)).toBeNull();
  });
});

describe('climb clock shown while riding', () => {
  it('runs from the start line, and not for a rider who joined part way up', () => {
    const route = getRoute(getRouteDef('hautecombe'));
    const climb = route.climbs.find((c) => c.id === 'hcb-cimes')!;
    const ride = new RideSession({ mode: 'free', route, profile, startS: climb.start - 20, aiCount: 0, seed: 1 });
    expect(ride.climbElapsed(climb.id)).toBeNull();
    for (let i = 0; i < 200; i++) ride.update(0.1, devices);
    expect(ride.climbElapsed(climb.id)!).toBeGreaterThan(10);
    expect(ride.climbElapsed(climb.id)!).toBeLessThan(20);

    const joined = new RideSession({ mode: 'free', route, profile, startS: climb.start + 100, aiCount: 0, seed: 1 });
    for (let i = 0; i < 50; i++) joined.update(0.1, devices);
    expect(joined.climbElapsed(climb.id)).toBeNull();
  });
});

describe('riding the lap backwards', () => {
  /** The shortest reverse side on any loop, so a whole ride over it fits in a test. */
  function shortSide(): { route: Route; side: Climb } {
    let best: { route: Route; side: Climb } | null = null;
    for (const def of ROUTES) {
      const route = getRoute(def);
      for (const side of route.reverseClimbs) {
        if (side.id === side.sideOf || side.length < 400) continue;
        if (!best || side.length < best.side.length) best = { route, side };
      }
    }
    return best!;
  }

  it('times a reverse side from its foot to its summit and saves it as its own segment', () => {
    const { route, side } = shortSide();
    const ride = new RideSession({ mode: 'free', route, profile, startS: side.start + 30, startDirection: -1, aiCount: 0, seed: 1 });
    expect(ride.player.direction).toBe(-1);
    expect(ride.climbElapsed(side.id)).toBeNull();
    let guard = 0;
    while (!ride.newEfforts.length && guard++ < 20000) ride.update(0.1, devices);
    expect(ride.newEfforts).toHaveLength(1);
    const effort = ride.newEfforts[0];
    expect(effort.climbId).toBe(side.id);
    expect(effort.climbId).not.toBe(side.sideOf);
    expect(effort.climbName.endsWith(REVERSE_SIDE_NAME)).toBe(true);
    expect(effort.lengthM).toBe(side.length);
    expect(effort.timeSec).toBeGreaterThan(side.length / 20);
    expect(ride.summary().reverse).toBe(true);
  });

  it('counts the climbing power on a reverse side, and none going down a climb', () => {
    const { route, side } = shortSide();
    const up = new RideSession({ mode: 'free', route, profile, startS: side.start - 30, startDirection: -1, aiCount: 0, seed: 1 });
    for (let i = 0; i < 100; i++) up.update(0.1, devices);
    expect(up.climbPowerOn(side.id)).toBeCloseTo(250);
    // The same road ridden forward is a descent: nothing is timed or counted.
    const down = new RideSession({ mode: 'free', route, profile, startS: side.end + 30, aiCount: 0, seed: 1 });
    for (let i = 0; i < 100; i++) down.update(0.1, devices);
    expect(down.climbPowerOn(side.id)).toBeNull();
    expect(down.climbElapsed(side.id)).toBeNull();
  });

  it('times the way back down a real climb as the climb itself', () => {
    const route = real('tourmalet-luz');
    const climb = route.climbs[0];
    const side = route.reverseClimbs.find((c) => c.sideOf === climb.id)!;
    expect(side.id).toBe(climb.id);
    const ride = new RideSession({ mode: 'free', route, profile, startS: side.start + 20, startDirection: -1, aiCount: 0, seed: 1 });
    for (let i = 0; i < 100; i++) ride.update(0.1, devices);
    expect(ride.climbElapsed(climb.id)!).toBeGreaterThan(3);
  });

  it('races a reverse side as a hill climb toward smaller metres', () => {
    const { route, side } = shortSide();
    const climb = { ...side, end: side.start - side.length };
    const race = new RideSession({ mode: 'race', route, climb, profile, aiCount: 4, seed: 1 });
    expect(race.sim.raceDir()).toBe(-1);
    expect(race.player.direction).toBe(-1);
    // Behind the line is at the larger metre mark.
    expect(race.player.s - side.start).toBeGreaterThanOrEqual(0);
    expect(race.player.s - side.start).toBeLessThan(12);
    let guard = 0;
    while (race.state !== 'finished' && guard++ < 20000) race.update(0.1, devices);
    expect(race.state).toBe('finished');
    expect(race.player.officialTime!).toBeGreaterThan(side.length / 20);
    expect(race.raceClock).toBeLessThan(race.sim.time);
    expect(race.sim.racers.filter((r) => !r.isPlayer).every((r) => (r.s - side.start) * -1 > 50)).toBe(true);
  });
});
