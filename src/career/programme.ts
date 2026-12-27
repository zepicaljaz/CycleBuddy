/**
 * Who a team sends to which race. Nobody rides everything: before the season every team plans its year.
 * Leaders choose their races and rest in between, helpers take turns, nobody starts two races on the
 * same day or more than two grand tours. The plan is seeded by the career and the year: it differs from
 * year to year and from career to career, and stays the same all season.
 */
import { punchScore } from '../ai/road';
import { hashString, mulberry32 } from '../util/math';
import { punchyStage, raceDays, RACES, segmentFinish, segmentKind, type RaceDef } from './calendar';
import { riderPeak, ridersOf, type Rider } from './roster';
import type { RaceProfile } from './types';

/** Riders a team sends. All 22 teams start every race. */
export const startSize = (race: RaceDef): number => (race.level === 'world' ? 8 : 7);

/** From this hills rating a leader for the big tours is a favourite in the classics too, and rides them. */
const CLASSICS_WINNER = 88;

/** Riders who never start on this kind of road. */
function benched(rider: Rider, race: RaceDef): boolean {
  if (race.level === 'champ') return false;
  if (rider.program === 'gc' && rider.attrs.mountain >= 89) {
    if (race.profile === 'sprint') return true;
    if (race.profile === 'classic' && rider.attrs.hills < CLASSICS_WINNER) return true;
  }
  if (rider.program === 'sprint' && rider.attrs.mountain < 76 && race.profile === 'gc' && !race.stages.some((stage) => segmentFinish(stage) === 'sprint' && segmentKind(stage) === 'road')) return true;
  return false;
}

/** Riders a team can send: its second squad in a Pro race, else everyone the road suits. */
export const suited = (teamId: string, race: RaceDef): Rider[] =>
  ridersOf(teamId).filter((rider) => (race.level === 'pro' ? rider.proRaces : !benched(rider, race)));

/** A hilly or classic race whose road is the short walls. */
export function favoursPunch(race: RaceDef): boolean {
  return (race.profile === 'hilly' || race.profile === 'classic')
    && race.stages.some((stage) => segmentKind(stage) === 'road' && punchyStage(stage));
}

export function rate(rider: Rider, profile: RaceProfile, punchy = false): number {
  const a = rider.attrs;
  if (punchy && (profile === 'hilly' || profile === 'classic')) return a.hills * 1.45 + a.sprint * 1.2 + a.flat * 0.4;
  if (profile === 'gc') return a.mountain * 2 + a.medium + a.tt * 0.45 + a.endurance * 0.25;
  if (profile === 'sprint') return a.sprint * 2 + a.flat * 0.8;
  if (profile === 'classic') return a.hills * 1.5 + a.sprint * 0.7 + a.flat * 0.45;
  if (profile === 'tt') return a.tt * 2 + a.flat * 0.4;
  return a.hills * 1.35 + a.medium + a.sprint * 0.25;
}

/** The riders in the order a team picks them: a sprinter and a puncher where the race has a day for them, then by `score`. */
export function inOrder(pool: Rider[], race: RaceDef, score?: (rider: Rider) => number): Rider[] {
  const first: Rider[] = [];
  const roads = race.stages.filter((stage) => segmentKind(stage) === 'road');
  if (roads.some((stage) => segmentFinish(stage) === 'sprint')) {
    const sprinter = [...pool].sort((a, b) => b.attrs.sprint - a.attrs.sprint)[0];
    if (sprinter) first.push(sprinter);
  }
  if (race.profile === 'gc' && roads.some(punchyStage)) {
    const puncher = [...pool].sort((a, b) => punchScore(b.attrs) - punchScore(a.attrs))[0];
    if (puncher && !first.includes(puncher)) first.push(puncher);
  }
  const punch = favoursPunch(race);
  const value = score ?? ((rider: Rider) => rate(rider, race.profile, punch));
  return [...first, ...pool.filter((rider) => !first.includes(rider)).sort((a, b) => value(b) - value(a))];
}

/** Races a rider starts every year, whatever else the plan says. */
const ALWAYS: Record<string, string[]> = { 'france-tour': ['atlas-tpogacnik'] };
const GRAND_TOURS = ['france-tour', 'italy-tour', 'spanish-tour'];
const MOST_GRAND_TOURS = 2;
/** Best rating of a rider who picks and chooses. Everybody else skips a race half as often. */
const LEADER = 85;
/** Points of rating a day of racing already planned costs a rider, so helpers take turns. */
const TIRED = 0.15;
/** The most races before the October championships. */
const MOST_RACES = 22;
/** Points a rider of the second squad gives away for a World Tour place: their team needs them in the Pro races. */
const SECOND_SQUAD = 4;

/** How often a leader skips a race: seldom the France Tour and the classics, often a week of racing. */
function restChance(race: RaceDef): number {
  if (race.id === 'france-tour') return 0.1;
  if (GRAND_TOURS.includes(race.id)) return 0.55;
  if (race.stages.length > 1) return 0.55;
  return race.profile === 'classic' ? 0.3 : 0.4;
}

/** A year of one career. A saved career (`CareerState`) is one. */
export interface Season {
  year: number;
  seed?: number;
}

/** What a season's luck starts from. */
export const seasonKey = ({ year, seed }: Season): string => (seed ? `${year}/${seed}` : `${year}`);

const luck = (...parts: (string | number)[]): number => mulberry32(hashString(parts.join(':')))();

export interface TeamPlan {
  /** The start list of every race, best rider for it first. */
  squads: Map<string, Rider[]>;
  /** Everyone who could start it: the start list, then riders who neither rest nor race elsewhere. */
  pool: Map<string, Rider[]>;
}

const PLANS = new Map<string, TeamPlan>();

export function teamPlan(teamId: string, season: Season): TeamPlan {
  const key = `${teamId}:${seasonKey(season)}`;
  let plan = PLANS.get(key);
  if (!plan) {
    plan = makePlan(teamId, season);
    PLANS.set(key, plan);
  }
  return plan;
}

function makePlan(teamId: string, season: Season): TeamPlan {
  const { year } = season;
  const key = seasonKey(season);
  const daysOf = new Map(RACES.map((race) => [race.id, raceDays(race, year).map((slot) => slot.month * 100 + slot.day)]));
  const booked = new Map<string, Set<number>>(ridersOf(teamId).map((rider) => [rider.id, new Set<number>()]));
  const tours = new Map<string, number>();
  const starts = new Map<string, number>();
  const busy = (rider: Rider, race: RaceDef) => daysOf.get(race.id)!.some((day) => booked.get(rider.id)!.has(day));
  const always = (rider: Rider, race: RaceDef) => ALWAYS[race.id]?.includes(rider.id) ?? false;
  const rests = (rider: Rider, race: RaceDef) => {
    if (always(rider, race)) return false;
    if ((starts.get(rider.id) ?? 0) >= MOST_RACES) return true;
    if (race.level === 'pro') return false;
    if (GRAND_TOURS.includes(race.id) && (tours.get(rider.id) ?? 0) >= MOST_GRAND_TOURS) return true;
    return luck(key, race.id, rider.id, 'rest') < restChance(race) * (riderPeak(rider) >= LEADER ? 1 : 0.5);
  };

  const squads = new Map<string, Rider[]>();
  const free = new Map<string, Rider[]>();
  // The grand tours are planned first, then the World Tour through the year, then the Pro races.
  const rank = (race: RaceDef) => (GRAND_TOURS.includes(race.id) ? GRAND_TOURS.indexOf(race.id) : race.level === 'world' ? 10 : 20);
  const races = RACES.filter((race) => race.level !== 'champ').sort((a, b) => rank(a) - rank(b));
  for (const race of races) {
    const able = suited(teamId, race).filter((rider) => !busy(rider, race));
    let pool = able.filter((rider) => !rests(rider, race));
    const size = startSize(race);
    if (pool.length < size) pool = [...pool, ...able.filter((rider) => !pool.includes(rider))];
    // Two Pro races on the same days can need more than the second squad: the lowest-rated free riders help out.
    if (pool.length < size) {
      const others = ridersOf(teamId).filter((rider) => !pool.includes(rider) && !busy(rider, race)).sort((a, b) => riderPeak(a) - riderPeak(b));
      pool = [...pool, ...others.slice(0, size - pool.length)];
    }
    const punch = favoursPunch(race);
    // `rate` adds up to about 2.5 to 3.7 ratings: back to the scale of one.
    const full = rate({ attrs: { flat: 1, hills: 1, medium: 1, mountain: 1, tt: 1, sprint: 1, endurance: 1, stamina: 1, recovery: 1 } } as Rider, race.profile, punch);
    const score = (rider: Rider) => (always(rider, race) ? 1000 : 0)
      + rate(rider, race.profile, punch) / full
      - booked.get(rider.id)!.size * TIRED
      - (rider.proRaces && race.level === 'world' ? SECOND_SQUAD : 0)
      + luck(key, race.id, rider.id, 'form') * 4;
    const squad = inOrder(pool, race, score).slice(0, size);
    for (const rider of squad) {
      for (const day of daysOf.get(race.id)!) booked.get(rider.id)!.add(day);
      starts.set(rider.id, (starts.get(rider.id) ?? 0) + 1);
      if (GRAND_TOURS.includes(race.id)) tours.set(rider.id, (tours.get(rider.id) ?? 0) + 1);
    }
    squads.set(race.id, inOrder(squad, race));
    free.set(race.id, pool);
  }
  const pool = new Map<string, Rider[]>();
  for (const race of races) {
    const squad = squads.get(race.id)!;
    pool.set(race.id, [...squad, ...inOrder(free.get(race.id)!.filter((rider) => !squad.includes(rider) && !busy(rider, race)), race)]);
  }
  return { squads, pool };
}
