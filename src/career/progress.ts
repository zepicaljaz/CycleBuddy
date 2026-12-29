import { formatDate, MONTHS, raceDays, raceEnd, RACES, type RaceDef } from './calendar';
import { cybPoints } from './classify';
import { TEAM_LEVELS, TEAMS } from './teams';
import type { CareerState } from './types';

/** A mark on the points meter: teams that open there. */
export interface TeamStep {
  at: number;
  /** How many teams it opens. */
  opens: number;
  /** Under the mark on the meter. */
  label: string;
}

export interface TeamProgress {
  /** Your points this season. */
  points: number;
  /** The most points in one season so far, this one included. It decides which teams are open. */
  best: number;
  steps: TeamStep[];
  /** The first level still closed, and how many points this season is short of it. Null once every team is open. */
  next: (TeamStep & { left: number }) | null;
  /** Right end of the meter: the last mark. */
  scale: number;
}

/** Where the player stands on the way to stronger teams. Points of one season open a level for good. */
export function teamProgress(state: CareerState): TeamProgress {
  const points = state.cyb.player ?? 0;
  const best = Math.max(state.bestPoints ?? 0, points);
  const closed = TEAM_LEVELS.filter((level) => level.need > 0);
  const steps = closed.map((level, index) => ({
    at: level.need,
    opens: level.teams.length,
    label: index === closed.length - 1 ? `all ${TEAMS.length} teams` : `${level.teams.length} more teams`,
  }));
  const ahead = steps.find((step) => step.at > best);
  return { points, best, steps, next: ahead ? { ...ahead, left: ahead.at - points } : null, scale: steps.at(-1)?.at ?? 1 };
}

const dayNumber = (day: { month: number; day: number }): number => day.month * 100 + day.day;

/** Today in the career: the day after the last race, or the day of the stage you are riding. */
export function careerDay(state: CareerState): { month: number; day: number } {
  const active = state.active ? RACES.find((race) => race.id === state.active?.raceId) : undefined;
  if (active) return raceDays(active, state.year)[state.active!.stageIndex] ?? { month: active.month, day: active.day };
  let last = { month: 1, day: 0 };
  for (const race of RACES) {
    if (!state.done.includes(race.id)) continue;
    const end = raceDays(race, state.year).at(-1);
    if (end && dayNumber(end) > dayNumber(last)) last = end;
  }
  const after = new Date(Date.UTC(state.year, last.month - 1, last.day + 1));
  const today = { month: after.getUTCMonth() + 1, day: after.getUTCDate() };
  const next = nextRace(state);
  return next && dayNumber(next) < dayNumber(today) ? { month: next.month, day: next.day } : today;
}

/** The next race you ride, in calendar order. */
export function nextRace(state: CareerState): RaceDef | undefined {
  return RACES.find((race) => state.entered.includes(race.id) && !state.done.includes(race.id));
}

/** The Pro race your second squad rides before your next one. None while you are in a race. */
export function proRaceBefore(state: CareerState): RaceDef | undefined {
  if (state.active || state.seasonOver) return undefined;
  const next = nextRace(state);
  const before = next ? RACES.indexOf(next) : RACES.length;
  return RACES.find((race, index) => index < before && race.level === 'pro' && !state.done.includes(race.id));
}

/** The transfer window opens on this day and stays open until the last race of the season. */
export const WINDOW = { month: 8, day: 1 } as const;

/** "1 August to 11 October": the window, up to the last race of this year's calendar. */
export function windowDates(year: number): string {
  let last: { month: number; day: number } = WINDOW;
  for (const race of RACES) {
    const end = raceEnd(race, year);
    if (dayNumber(end) > dayNumber(last)) last = end;
  }
  return `${formatDate(WINDOW.month, WINDOW.day)} to ${formatDate(last.month, last.day)}`;
}

/** Whether you can change teams now: from 1 August between races, or after the season. */
export function transferWindow(state: CareerState): 'summer' | 'season' | null {
  if (state.seasonOver) return 'season';
  if (state.active) return null;
  const next = nextRace(state);
  // The season is not in August while a race before it is still to ride.
  return (next ?? careerDay(state)).month < WINDOW.month ? null : 'summer';
}

/** Points a race pays you. */
export interface RacePayout {
  win: number;
  tenth: number;
  /** Stage races only: a stage win, on top of the overall. */
  stageWin: number;
}

export function racePayout(race: RaceDef): RacePayout {
  return {
    win: cybPoints(race, 'overall', 1),
    tenth: cybPoints(race, 'overall', 10),
    stageWin: race.stages.length > 1 ? cybPoints(race, 'stage', 1) : 0,
  };
}

export type SeasonRaceStatus = 'ridden' | 'skipped' | 'now' | 'next' | 'planned' | 'off';

export interface SeasonRace {
  id: string;
  name: string;
  month: number;
  day: number;
  pro: boolean;
  status: SeasonRaceStatus;
  /** Your final place, when you rode it and finished. */
  place: number | null;
}

export interface SeasonMonth {
  month: number;
  name: string;
  races: SeasonRace[];
}

export interface SeasonProgress {
  months: SeasonMonth[];
  /** The month the season is in: the race in progress, the next race, or the last one ridden. */
  current: number | null;
  ridden: number;
  /** Races ridden plus races still on your list. Skipped races are not counted. */
  total: number;
  left: number;
  wins: number;
  podiums: number;
  topTen: number;
  best: { place: number; race: string } | null;
}

/** The season month by month: every race, and whether you rode it, are riding it, have it ticked or left it out (`off`). */
export function seasonProgress(state: CareerState): SeasonProgress {
  const done = new Set(state.done);
  const skipped = new Set(state.skipped);
  const entered = new Set(state.entered);
  const ridden = new Set((state.stageNotes ?? []).filter((note) => note.year === state.year).map((note) => note.raceId));
  const saved = new Map(state.races.filter((race) => race.year === state.year).map((race) => [race.raceId, race]));
  for (const [id, race] of saved) if (race.playerPlace != null) ridden.add(id);
  const activeId = state.active?.raceId ?? null;
  const nextId = activeId ? null : nextRace(state)?.id ?? null;

  const races: SeasonRace[] = [];
  for (const race of RACES) {
    let status: SeasonRaceStatus = 'off';
    if (race.id === activeId) status = 'now';
    else if (skipped.has(race.id)) status = 'skipped';
    else if (done.has(race.id)) status = ridden.has(race.id) ? 'ridden' : 'off';
    else if (race.id === nextId) status = 'next';
    else if (entered.has(race.id)) status = 'planned';
    const first = raceDays(race, state.year)[0] ?? { month: race.month, day: race.day };
    const place = status === 'ridden' ? saved.get(race.id)?.playerPlace ?? null : null;
    races.push({ id: race.id, name: race.name, month: first.month, day: first.day, pro: race.level === 'pro', status, place });
  }
  races.sort((a, b) => a.month - b.month || a.day - b.day);

  const byMonth = new Map<number, SeasonRace[]>();
  for (const race of races) byMonth.set(race.month, [...(byMonth.get(race.month) ?? []), race]);
  const months = [...byMonth.entries()].map(([month, list]) => ({ month, name: MONTHS[month], races: list }));

  const rodeList = races.filter((race) => race.status === 'ridden');
  const places = rodeList.map((race) => race.place).filter((place): place is number => place != null);
  const bestRace = rodeList
    .filter((race) => race.place != null)
    .sort((a, b) => a.place! - b.place! || a.month - b.month || a.day - b.day)[0];
  const focus = races.find((race) => race.status === 'now' || race.status === 'next') ?? rodeList.at(-1);
  const left = races.filter((race) => race.status === 'now' || race.status === 'next' || race.status === 'planned').length;
  return {
    months,
    current: focus?.month ?? null,
    ridden: rodeList.length,
    total: rodeList.length + left,
    left,
    wins: places.filter((place) => place === 1).length,
    podiums: places.filter((place) => place <= 3).length,
    topTen: places.filter((place) => place <= 10).length,
    best: bestRace ? { place: bestRace.place!, race: bestRace.name } : null,
  };
}

/** Your place in a ranking, or null while you have no points in it. */
export function rankIn(points: Record<string, number> | undefined): number | null {
  const mine = points?.player ?? 0;
  if (mine <= 0) return null;
  return 1 + Object.entries(points ?? {}).filter(([id, value]) => id !== 'player' && value > mine).length;
}

/** What the points and the ranking looked like before a stage was counted. */
export interface SeasonSnapshot {
  points: number;
  rank: number | null;
}

export function seasonSnapshot(state: CareerState): SeasonSnapshot {
  return { points: teamProgress(state).points, rank: rankIn(state.cyb) };
}

/** The line after a race: points gained, ranking move, and what is left until more teams open. */
export interface SeasonUpdate {
  gained: number;
  points: number;
  rankBefore: number | null;
  rankAfter: number | null;
  next: TeamProgress['next'];
  /** The share of the meter filled before and after, 0 to 1. */
  from: number;
  to: number;
}

export function seasonUpdate(before: SeasonSnapshot, state: CareerState): SeasonUpdate {
  const after = teamProgress(state);
  return {
    gained: Math.max(0, after.points - before.points),
    points: after.points,
    rankBefore: before.rank,
    rankAfter: rankIn(state.cyb),
    next: after.next,
    from: Math.min(1, before.points / after.scale),
    to: Math.min(1, after.points / after.scale),
  };
}

/** Where you stand in one ranking. */
export interface Standing {
  /** Null while you have no points in it. */
  place: number | null;
  /** Riders with points. */
  of: number;
  points: number;
  /** Points to the rider just ahead, or null when you lead or are not ranked. */
  toNext: number | null;
  /** Points to 10th place, when you are below it. */
  toTen: number | null;
}

export function standingIn(map: Record<string, number> | undefined): Standing {
  const values = Object.values(map ?? {}).filter((value) => value > 0).sort((a, b) => b - a);
  const points = map?.player ?? 0;
  const place = rankIn(map);
  const ahead = place && place > 1 ? Math.min(...values.filter((value) => value > points)) : null;
  const tenth = values[9];
  return {
    place,
    of: values.length,
    points,
    toNext: ahead != null && Number.isFinite(ahead) ? ahead - points : null,
    toTen: place && place > 10 && tenth != null ? tenth - points : null,
  };
}

/** One line of a list on Standings. No place while there is nothing to rank. */
export interface RankRow {
  id: string;
  value: number;
  place: number | null;
}

/** Best first. Equal values share a place. `always` lists these ids even with nothing. */
export function ranking(map: Record<string, number>, always: string[] = []): RankRow[] {
  const all = [...new Set([...Object.keys(map).filter((id) => map[id] > 0), ...always])];
  const rows = all.map((id) => ({ id, value: map[id] ?? 0 })).sort((a, b) => b.value - a.value || a.id.localeCompare(b.id));
  return rows.map((row) => ({ ...row, place: row.value > 0 ? 1 + rows.filter((other) => other.value > row.value).length : null }));
}

const anyoneIn = (map: Record<string, number>): boolean => Object.values(map).some((value) => value > 0);

/** Riders by points, and you even without any. Empty until the first points of the season are given. */
export function pointsRanking(state: CareerState): RankRow[] {
  return ranking(state.cyb, anyoneIn(state.cyb) ? ['player'] : []);
}

export interface WinRow extends RankRow {
  /** One-day races and overall wins, and stages. `value` is both together. */
  races: number;
  stages: number;
}

/** Everyone with a win this season, and you. Empty until the first win. On equal wins, more races won goes first. */
export function winRanking(state: CareerState): WinRow[] {
  const stages = state.stageWins ?? {};
  const all: Record<string, number> = { ...state.wins };
  for (const [id, count] of Object.entries(stages)) all[id] = (all[id] ?? 0) + count;
  return ranking(all, anyoneIn(all) ? ['player'] : [])
    .map((row) => ({ ...row, races: state.wins[row.id] ?? 0, stages: stages[row.id] ?? 0 }))
    .sort((a, b) => b.value - a.value || b.races - a.races);
}

/** Your career in numbers, over every season. */
export interface CareerTotals {
  seasons: number;
  stages: number;
  raceWins: number;
  stageWins: number;
  podiums: number;
  topTen: number;
}

export function careerTotals(state: CareerState): CareerTotals {
  const notes = state.stageNotes ?? [];
  const finals = state.palmares.filter((item) => item.kind !== 'stage');
  const multi = new Set(RACES.filter((race) => race.stages.length > 1).map((race) => race.id));
  const first = Math.min(state.year, ...notes.map((note) => note.year), ...state.palmares.map((item) => item.year));
  return {
    seasons: state.year - first + 1,
    stages: notes.length,
    raceWins: finals.filter((item) => item.place === 1).length,
    stageWins: notes.filter((note) => note.place === 1 && multi.has(note.raceId)).length,
    podiums: finals.filter((item) => item.place <= 3).length,
    topTen: finals.filter((item) => item.place <= 10).length,
  };
}
