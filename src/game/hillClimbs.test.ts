// The Hill climb race list: every climb of 3 km or more, on every road, from both sides.
import { beforeAll, describe, expect, it } from 'vitest';
import { REAL_CLIMBS } from '../routes/real/data';
import { realLoopIds, realLoopRoute, realRouteIds } from '../routes/real/loops';
import { getRoute } from '../routes/route';
import { climbKindOf, climbsOf, ensureHillClimbRoads, HILL_CLIMB_MIN, hillClimbs, hillRoadsReady, type HillClimb } from './hillClimbs';

describe('hill climb races', () => {
  let list: HillClimb[] = [];
  beforeAll(async () => {
    await ensureHillClimbRoads();
    list = hillClimbs();
  }, 120_000);

  it('waits for every road file, then has them all', () => {
    expect(hillRoadsReady()).toBe(true);
  });

  it('lists only climbs of 3 km or more, each once', () => {
    expect(HILL_CLIMB_MIN).toBe(3000);
    expect(list.length).toBeGreaterThan(100);
    for (const { climb } of list) expect(climb.length, climb.id).toBeGreaterThanOrEqual(HILL_CLIMB_MIN);
    const ids = list.map((item) => item.climb.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('offers every long climb of every real-road loop and Real route, both sides', () => {
    const ids = new Set(list.map((item) => item.climb.id));
    for (const id of [...realLoopIds(), ...realRouteIds()]) {
      const route = getRoute(realLoopRoute(id));
      for (const c of route.climbs) expect(ids.has(c.id), `${id}: ${c.id}`).toBe(c.length >= HILL_CLIMB_MIN);
      for (const c of route.reverseClimbs) if (c.id !== c.sideOf) expect(ids.has(c.id), `${id}: ${c.id}`).toBe(c.length >= HILL_CLIMB_MIN);
    }
    // A far side is its own race: run against the lap, its finish before its start.
    const side = list.find((item) => item.climb.id === 'alpe-du-geant-1-reverse')!;
    expect(side.climb.end).toBeLessThan(side.climb.start);
    expect(list.some((item) => item.climb.id === 'alpe-du-geant-1')).toBe(true);
  });

  it('sorts the real-road loops under CycleBuddy climbs, Real routes and real climbs under Real climbs', () => {
    for (const id of realLoopIds()) for (const item of list.filter((x) => x.route.def.id === id)) expect(climbKindOf(item.route), item.climb.id).toBe('ours');
    for (const id of realRouteIds()) for (const item of list.filter((x) => x.route.def.id === id)) expect(climbKindOf(item.route), item.climb.id).toBe('real');
    for (const c of REAL_CLIMBS) for (const item of list.filter((x) => x.route.def.id === c.id)) expect(climbKindOf(item.route)).toBe('real');
  });

  it('has one race per real climb: the same road ridden the other way is the same climb', () => {
    for (const c of REAL_CLIMBS) expect(list.filter((item) => item.route.def.id === c.id), c.id).toHaveLength(c.lengthKm * 1000 >= HILL_CLIMB_MIN ? 1 : 0);
  });

  it('keeps the reversed climbs in lists of their own, and offers none for a real climb with one side', () => {
    const lists = (['ours', 'real'] as const).map((kind) => ({ own: climbsOf(list, kind, false), back: climbsOf(list, kind, true) }));
    for (const { own, back } of lists) {
      expect(own.length).toBeGreaterThan(back.length);
      expect(back.length).toBeGreaterThan(0);
      for (const { climb } of own) expect(climb.name, climb.id).not.toContain('Reverse side');
      // (A climb set for the other way round alone, `RouteDef.reverseSides`, has a name of its own: Carros to Coursegoules.)
      for (const { route, climb } of back) {
        if (!route.def.reverseSides?.some((r) => r.id === climb.id)) expect(climb.name, climb.id).toContain('Reverse side');
      }
    }
    // Every race is in exactly one of the four.
    expect(lists.reduce((sum, l) => sum + l.own.length + l.back.length, 0)).toBe(list.length);
    const famous = new Set(REAL_CLIMBS.map((c) => c.id));
    expect(lists[1].back.some((item) => famous.has(item.route.def.id))).toBe(false);
  });
});
