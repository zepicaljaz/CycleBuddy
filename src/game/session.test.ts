import { describe, expect, it } from 'vitest';
import type { DeviceManager } from '../ble/devices';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { getRoute, routeStarts, type Route } from '../routes/route';
import { getRouteDef } from '../routes/definitions';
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
    // Mur de Huy: 1.3 km, so the whole race fits in a test.
    const route = real('mur-de-huy');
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
    expect(race.summary().race!.finishTimeSec).toBe(race.raceClock);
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
