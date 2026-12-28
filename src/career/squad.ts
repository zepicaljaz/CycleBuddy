import type { RaceDef } from './calendar';
import { favoursPunch, inOrder, rate, startSize, suited, teamPlan, type Season } from './programme';
import { riderById, ridersOf, RIDERS, type Rider } from './roster';
import { TEAMS } from './teams';

export { favoursPunch, rate };

/** How many teammates ride with the player. The start list is this many, plus the player. */
export function startMateCount(race: RaceDef): number {
  if (race.level === 'champ') return 0;
  return startSize(race) - 1;
}

/**
 * Riders a team can start in this race, the best for it first. With a season: the ones its plan
 * leaves free (`programme.ts`). Without one, as in the Pro race outside Career: everyone the road suits.
 */
export function eligibleMates(teamId: string, race: RaceDef, season?: Season): Rider[] {
  if (race.level === 'champ') return [];
  return !season ? inOrder(suited(teamId, race), race) : teamPlan(teamId, season).pool.get(race.id) ?? [];
}

export function squadFor(teamId: string, race: RaceDef, count: number, season?: Season): Rider[] {
  return eligibleMates(teamId, race, season).slice(0, count);
}

export interface Slot {
  rider: Rider;
  teammate: boolean;
}

/** Riders on the start line, not including the human. `chosen` replaces the player's automatic squad. */
export function aiField(race: RaceDef, playerTeamId: string | null, playerEntered: boolean, chosen?: string[], season?: Season): Slot[] {
  if (race.level === 'champ') return [];
  const per = startSize(race);
  const slots: Slot[] = [];
  for (const team of TEAMS) {
    const mine = team.id === playerTeamId && playerEntered;
    const riders = mine ? playerSquad(team.id, race, per - 1, chosen, season) : squadFor(team.id, race, per, season);
    for (const rider of riders) slots.push({ rider, teammate: mine });
  }
  return slots;
}

/** The saved stage-1 start list, in that order. Missing ids are skipped. */
export function fieldFromList(ids: string[], playerTeamId: string): Slot[] {
  const slots: Slot[] = [];
  for (const id of ids) {
    const rider = riderById(id);
    if (!rider) continue;
    slots.push({ rider, teammate: rider.teamId === playerTeamId });
  }
  return slots;
}

function playerSquad(teamId: string, race: RaceDef, count: number, chosen?: string[], season?: Season): Rider[] {
  const known = new Map(ridersOf(teamId).map((rider) => [rider.id, rider]));
  const picked = (chosen ?? []).map((id) => known.get(id)).filter((rider): rider is Rider => !!rider);
  if (!picked.length) return squadFor(teamId, race, count, season);
  const fill = squadFor(teamId, race, count + picked.length, season).filter((rider) => !picked.includes(rider));
  return [...picked, ...fill].slice(0, count);
}

const MAJOR = new Set(['SLO', 'DEN', 'BEL', 'FRA', 'ESP', 'ITA', 'GBR', 'NED', 'NOR', 'AUS', 'COL', 'USA']);

/** Countries of the rider list outside Europe. Their riders cannot start a European championship. */
const OVERSEAS = new Set(['AUS', 'CAN', 'CHN', 'COL', 'ECU', 'ERI', 'KAZ', 'MEX', 'NZL', 'RSA', 'URU', 'USA', 'VEN']);

export function champField(race: RaceDef, nation: string): Slot[] {
  const byCountry = new Map<string, Rider[]>();
  const european = race.champ === 'euro-road' || race.champ === 'euro-tt';
  for (const rider of RIDERS) {
    if (european && OVERSEAS.has(rider.country)) continue;
    const list = byCountry.get(rider.country) ?? [];
    list.push(rider);
    byCountry.set(rider.country, list);
  }
  const slots: Slot[] = [];
  const punch = favoursPunch(race);
  for (const [country, list] of byCountry) {
    const n = country === nation ? 5 : MAJOR.has(country) ? 4 : 2;
    const ranked = [...list].sort((a, b) => rate(b, race.profile, punch) - rate(a, race.profile, punch)).slice(0, n);
    for (const rider of ranked) slots.push({ rider, teammate: false });
  }
  return slots.sort((a, b) => rate(b.rider, race.profile, punch) - rate(a.rider, race.profile, punch)).slice(0, 88);
}
