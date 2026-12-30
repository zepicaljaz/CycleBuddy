// The Hill climb races: which climbs can be raced, in which category.
import { ROUTES } from '../routes/definitions';
import { allTracksReady, ensureAllTracks, realClimbRoute, trackReady } from '../routes/real/build';
import { REAL_CLIMB_MAP, REAL_CLIMBS } from '../routes/real/data';
import { ensureAllLoops, ensureLoop, isRealRoute, loopReady, realLoopIds, realLoopRoute, realRouteIds } from '../routes/real/loops';
import { RETIRED_ROUTES } from '../routes/regions';
import { getRoute, type Climb, type Route } from '../routes/route';

export type ClimbKind = 'ours' | 'real';
export type HillClimb = { route: Route; climb: Climb };

/** A Hill climb race is at least this long (metres). */
export const HILL_CLIMB_MIN = 3000;

/** Real climbs: the famous ones on their own road and the climbs of the Real routes. Everything else is ours. */
export const climbKindOf = (route: Route): ClimbKind => (REAL_CLIMB_MAP.has(route.def.id) || isRealRoute(route.def.id) ? 'real' : 'ours');

/** Whether a race runs up a climb's far side, against the lap. */
export const isReversed = (item: HillClimb): boolean => item.climb.reverse === true;

/** The races of one list: one kind of climb, from its own side, or from its far side only. */
export const climbsOf = (list: readonly HillClimb[], kind: ClimbKind, reversed: boolean): HillClimb[] =>
  list.filter((item) => climbKindOf(item.route) === kind && isReversed(item) === reversed);

/** Every road a Hill climb race can be on has its file fetched: real climb tracks, real loops and Real routes. */
export const hillRoadsReady = (): boolean => allTracksReady() && [...realLoopIds(), ...realRouteIds()].every(loopReady);

/** Fetches those files (the Hill climb list waits for them). */
export const ensureHillClimbRoads = (): Promise<void> =>
  Promise.all([ensureAllTracks(), ensureAllLoops(), ...realRouteIds().map(ensureLoop)]).then(() => undefined);

/**
 * Every Hill climb race: each climb of `HILL_CLIMB_MIN` or more on every road the game offers
 * (Free ride loops, real-road loops, Real routes, the real climbs), from its own side and from
 * its far side. The same road ridden the other way is one race, not two. Roads whose files are
 * not fetched yet are left out (`hillRoadsReady`).
 */
export function hillClimbs(): HillClimb[] {
  const list: HillClimb[] = [];
  const addRoad = (r: Route) => {
    for (const c of r.climbs) if (c.length >= HILL_CLIMB_MIN) list.push({ route: r, climb: c });
    // A reverse side is raced against the lap: its finish is unwrapped, so the race runs toward smaller metres.
    for (const c of r.reverseClimbs) if (c.length >= HILL_CLIMB_MIN && c.id !== c.sideOf) list.push({ route: r, climb: { ...c, end: c.start - c.length } });
  };
  for (const def of ROUTES) if (!RETIRED_ROUTES.has(def.id)) addRoad(getRoute(def));
  for (const id of [...realLoopIds(), ...realRouteIds()]) if (loopReady(id)) addRoad(getRoute(realLoopRoute(id)));
  for (const real of REAL_CLIMBS) {
    if (!trackReady(real.id)) continue;
    const r = getRoute(realClimbRoute(real));
    const c = r.climbs.find((x) => x.id === real.id) ?? r.climbs[0];
    if (c && c.length >= HILL_CLIMB_MIN) list.push({ route: r, climb: c });
  }
  return list;
}
