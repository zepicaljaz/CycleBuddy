import { monthOpen } from '../game/premium';
import type { RoadBody, RoadFeature, RoadPlan, RoadStarter } from '../ai/road';
import { climbScoresOnStage, FIRST_YEAR, formatDate, punchyStage, raceById, RACES, reverseSideName, risesOnCourse, sharesDay, segmentFinish, segmentKind, stageCourse, type RaceDef, type RaceStage } from './calendar';
import FIRST_TITLES from '../../data/career/champions-2027.json';
import { cybPoints, FINISH_POINTS, finishJerseyPoints } from './classify';
import { seasonSnapshot, seasonUpdate, teamProgress, transferWindow, WINDOW, type SeasonUpdate } from './progress';
import { nationColors, paintKits, type PaintContext } from './jerseys';
import { riderById, riderName, type Rider } from './roster';
import { aiField, champField, fieldFromList, squadFor, startMateCount } from './squad';
import { simulateRace, type SimRace, type SimRow } from './simulate';
import { teamById, teamKit, teamNeed } from './teams';
import type { ActiveRace, CareerState, Champions, ClassRow, ResultSheet, SavedRace } from './types';
import type { Climb, Route } from '../routes/route';
import type { RiderColors } from '../world/riders';

const KEY = 'cyclebuddy-career';
export type CareerTab = 'pick' | 'hub' | 'calendar' | 'rankings' | 'record' | 'team' | 'teams' | 'brief' | 'transfer';
export type CrowdLevel = 'quiet' | 'normal' | 'busy' | 'grand';

export interface RaceClassifications {
  time: ClassRow[];
  sprint: ClassRow[];
  mountains: ClassRow[];
  /** Stages finished, including the one just ridden. */
  done: number;
  stages: number;
}

export interface StageResultRow {
  riderId: string;
  name: string;
  teamId: string;
  country: string;
  age: number;
  time: number;
  sprint: number;
  kom: number;
  isPlayer: boolean;
}

export interface CareerLaunch {
  title: string;
  crowd: CrowdLevel;
  route: Route;
  climb: Climb;
  plan: RoadPlan;
  field: RoadStarter[];
  playerBody: RoadBody;
  playerColors: RiderColors;
  paint: PaintContext;
  /** Classification leaders already earned, worn and listed from stage 2. */
  leaders?: { time: string; sprint: string; mountains: string };
}

export interface RiderProfile {
  name: string;
  weightKg: number;
  skin: string;
  /** The player's own bike. Frame and wheels stay theirs in a career race. */
  bike?: RiderColors;
}

/** Keep the earlier choice when two entered races share a day. */
function resolveClashes(ids: string[], year: number): string[] {
  const kept: RaceDef[] = [];
  for (const id of ids) {
    const race = raceById(id);
    if (!race) continue;
    if (kept.some((other) => sharesDay(race, other, year))) continue;
    kept.push(race);
  }
  return kept.map((race) => race.id);
}

/** The races ticked for a new season: the World Tour and the championships. Pro races are left to the second squad. */
function seasonRaces(): string[] {
  return RACES.filter((race) => race.level !== 'pro').map((race) => race.id);
}

function sheetOf(rows: { riderId: string; name: string; teamId: string; value: number }[], points = false): ResultSheet[] {
  const list = points ? rows.filter((row) => row.value > 0) : rows;
  return list.map((row) => ({ riderId: row.riderId, name: row.name, teamId: row.teamId, value: row.value }));
}

function podiumOf(rows: { riderId: string; name: string; teamId: string }[]): { riderId: string; name: string; team: string }[] {
  return rows.slice(0, 3).map((row) => ({
    riderId: row.riderId,
    name: row.name,
    team: teamById(row.teamId)?.name ?? '',
  }));
}

/** Tick races added since this career was saved, without turning races the player switched off back on. */
export function adoptCalendar(state: CareerState): boolean {
  const known = new Set(RACES.map((race) => race.id));
  const entered = state.entered.filter((id) => known.has(id));
  let changed = entered.length !== state.entered.length;
  state.entered = entered;
  if (!state.seenRaces) {
    state.seenRaces = [...new Set([...state.entered, ...state.done, ...state.skipped])];
    changed = true;
  }
  const declined = new Set(state.declined ?? []);
  const withoutDeclined = state.entered.filter((id) => !declined.has(id));
  if (withoutDeclined.length !== state.entered.length) {
    state.entered = withoutDeclined;
    changed = true;
  }
  const seen = new Set(state.seenRaces);
  const unseen = seasonRaces().filter((id) => !seen.has(id) && !declined.has(id) && !state.done.includes(id) && !state.skipped.includes(id));
  if (unseen.length) {
    state.entered = [...new Set([...state.entered, ...unseen])];
    state.seenRaces = [...state.seenRaces, ...unseen];
    changed = true;
  }
  return changed;
}

/** Rider ids of the four champions of 2026, named by the owner. Each October championship hands its title to the winner. */
export const FIRST_CHAMPIONS: Champions = FIRST_TITLES;

/** Marks a career made for, or moved to, the World Tour only teams and riders of 2027. */
const EDITION = 2027;

/**
 * Moves a career from before the World Tour only Career into a new season. Its races were partly
 * dropped and its riders replaced, so the season under way ends there. The results, the wins and
 * the podiums stay on the record, and the season's points still open teams.
 */
export function adoptWorldTour(state: CareerState): boolean {
  if (state.edition === EDITION) return false;
  const old = state as CareerState & { cont?: Record<string, number>; offers?: unknown };
  const mine = Object.entries(state.champions ?? {}).filter(([, id]) => id === 'player');
  // Contract points, as the old Career counted them.
  state.bestPoints = Math.round((old.cyb?.player ?? 0) + 0.75 * (old.cont?.player ?? 0));
  delete old.cont;
  delete old.offers;
  if (!teamById(state.teamId)) {
    state.teamId = START_TEAM;
    state.mustPick = true;
  }
  startSeason(state, Math.max(FIRST_YEAR, state.year + 1));
  state.champions = { ...FIRST_CHAMPIONS, ...Object.fromEntries(mine) };
  state.edition = EDITION;
  return true;
}

/** Keeps the results of the season and opens the calendar of the next one. */
function startSeason(state: CareerState, year: number): void {
  const entered = seasonRaces();
  state.history = [...(state.history ?? []), ...state.races.map((race) => ({ ...race, time: undefined, sprint: undefined, mountains: undefined }))];
  state.age += year - state.year;
  state.year = year;
  state.entered = entered;
  state.seenRaces = [...entered];
  state.declined = [];
  state.enteredSeeded = true;
  state.done = [];
  state.skipped = [];
  state.active = null;
  state.races = [];
  state.cyb = {};
  state.wins = {};
  state.stageWins = {};
  state.teamPoints = {};
  state.seasonOver = false;
}

/** The luck of a new career. The one random draw in Career: everything after it is worked out from it. */
export const newSeed = (): number => 1 + Math.floor(Math.random() * 0xfffffffe);

/** The team marked first on the team list of a new career. */
const START_TEAM = 'lottosun';

function blank(teamId: string, nation: string, flat: number, hill: number, mountain: number): CareerState {
  const entered = seasonRaces();
  return {
    version: 1,
    year: FIRST_YEAR,
    age: 24,
    nation,
    teamId,
    flatWkg: flat,
    hillWkg: hill,
    mountainWkg: mountain,
    ttWkg: 4.6,
    tactic: 'control',
    entered,
    enteredSeeded: true,
    seenRaces: [...entered],
    done: [],
    skipped: [],
    active: null,
    races: [],
    history: [],
    cyb: {},
    wins: {},
    stageWins: {},
    teamPoints: {},
    palmares: [],
    stageNotes: [],
    champions: { ...FIRST_CHAMPIONS },
    edition: EDITION,
  };
}

function stageEnds(stage: RaceStage): { route: Route; start: number; end: number; dir: 1 | -1; reverse: boolean } {
  const course = stageCourse(stage);
  return { route: course.route, start: course.from, end: course.to, dir: course.dir, reverse: course.reverse };
}

function climbsOnStage(route: Route, start: number, end: number): Climb[] {
  return route.climbs.filter((c) => c.start >= start - 40 && c.end <= end + 50 && c.length > 180);
}

function komPoints(length: number, avgGrade: number): number[] {
  const score = (length / 1000) * avgGrade * 100;
  return length >= 4000 && score >= 28
    ? [20, 15, 12, 8, 6, 4, 2, 1]
    : score >= 18 ? [10, 8, 6, 4, 2, 1]
      : score >= 10 ? [5, 3, 2, 1]
        : [3, 2, 1];
}

/**
 * Metres from the start to an intermediate sprint.
 * The banner sits on road flatter than 2%, the same green the profile uses for flat,
 * and as near the middle as that allows. A stage that never flattens has no sprint.
 */
function sprintDistance(stage: RaceStage): number | null {
  const { route, start, end, dir } = stageEnds(stage);
  const span = Math.abs(end - start);
  const preferred = span * 0.46;
  const grade = (along: number) => route.gradeAt(start + dir * along) * dir;
  const flatEnough = (along: number, before: number, after: number) => {
    if (along < 400 || along > span - 700) return false;
    for (let d = -before; d <= after; d += 20) {
      const g = grade(along + d);
      if (g <= -0.02 || g >= 0.02) return false;
    }
    return true;
  };
  if (flatEnough(preferred, 200, 80)) return preferred;
  const points: number[] = [];
  const lo = 400;
  const hi = span - 700;
  for (let along = lo; along <= hi; along += 20) {
    if (flatEnough(along, 40, 40)) points.push(along);
  }
  const runs: { lo: number; hi: number }[] = [];
  for (const along of points) {
    const run = runs[runs.length - 1];
    if (!run || along - run.hi > 30) runs.push({ lo: along, hi: along });
    else run.hi = along;
  }
  const long = runs.filter((run) => run.hi - run.lo >= 80);
  const pool = long.length ? long : runs;
  let best = -1;
  let bestDist = Infinity;
  for (const run of pool) {
    if (preferred >= run.lo && preferred <= run.hi) return preferred;
    const mid = (run.lo + run.hi) / 2;
    const dist = Math.abs(mid - preferred);
    if (dist < bestDist) {
      bestDist = dist;
      best = mid;
    }
  }
  return best >= 0 ? best : null;
}

function roadFeatures(stage: RaceStage, oneDay = false): RoadFeature[] {
  // A one-day race pays at the finish only. Nothing along the road scores.
  if (oneDay) return [];
  const { route, start, end, dir, reverse } = stageEnds(stage);
  const span = Math.abs(end - start);
  const kind = segmentKind(stage);
  const features: RoadFeature[] = [];
  const sprintAt = kind === 'road' && span > 12000 ? sprintDistance(stage) : null;
  if (sprintAt != null) {
    features.push({ s: start + dir * sprintAt, kind: 'sprint', name: 'Intermediate sprint', points: [12, 8, 6, 4, 2], awarded: false, scored: [], doneAt: null });
  }
  if (kind !== 'road') return features;
  if (reverse) {
    for (const climb of risesOnCourse(stage)) {
      features.push({
        s: climb.top - dir * 12,
        kind: 'kom',
        name: reverseSideName(route, climb.name),
        points: komPoints(climb.length, climb.avgGrade),
        awarded: false,
        scored: [],
        doneAt: null,
      });
    }
    return features;
  }
  // Every climb on the profile whose summit is on the stage pays points, even one that starts before the stage.
  for (const climb of route.climbs.filter((c) => climbScoresOnStage(c, start, end))) {
    const top = Math.max(climb.start + 20, climb.end - 12);
    features.push({
      s: Math.min(end - 1, Math.max(start + 1, top)),
      kind: 'kom',
      name: climb.name,
      points: komPoints(climb.length, climb.avgGrade),
      awarded: false,
      scored: [],
      doneAt: null,
    });
  }
  return features;
}

export interface StagePrime {
  /** Fraction along the stage. The finish is 1, at the right end of the profile. */
  at: number;
  kind: 'sprint' | 'kom' | 'finish';
  name: string;
  points: number[];
}

/** Intermediate sprint, mountain points, and the finish, with the points each one pays. */
export function stagePrimes(stage: RaceStage, oneDay = false): StagePrime[] {
  const { start, end, dir } = stageEnds(stage);
  const span = Math.max(1, Math.abs(end - start));
  const tt = segmentKind(stage) === 'tt';
  const marks: StagePrime[] = roadFeatures(stage, oneDay).map((feature) => ({
    at: Math.min(0.99, Math.max(0.01, ((feature.s - start) * dir) / span)),
    kind: feature.kind,
    name: feature.name,
    points: feature.points,
  }));
  marks.push({
    at: 1,
    kind: 'finish',
    name: 'Finish',
    points: FINISH_POINTS.map((_, index) => finishJerseyPoints(index + 1, tt)).filter((pts) => pts > 0),
  });
  return marks;
}

export class Career {
  state: CareerState | null = null;
  tab: CareerTab = 'pick';
  /** The team marked on Choose a team, and on Transfers (null there: the first team you can join). */
  draftTeam = START_TEAM;
  transferTeam: string | null = null;
  draftNation = 'SLO';
  draftFlat = 3.4;
  draftHill = 3.8;
  draftMountain = 4.3;
  /** Month shown on the calendar. Kept in memory so the page stays on the month you opened. */
  calendarMonth: number | null = null;
  /** Race opened from the calendar or the season page, and whether you ride it (a Pro race). */
  browseRace: string | null = null;
  proRide = false;
  /** Team opened from All teams. Null is the list of teams. */
  browseTeam: string | null = null;
  /** Column a team's riders are sorted by, best first. Empty is the team's own order. */
  riderSort = '';
  /** List shown on Standings. */
  rankTable: 'riders' | 'teams' | 'wins' = 'riders';

  load(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as CareerState;
      if (parsed?.version !== 1 || !parsed.teamId) return;
      parsed.history = parsed.history ?? [];
      parsed.ttWkg = parsed.ttWkg || 4.6;
      parsed.stageNotes = parsed.stageNotes ?? [];
      const moved = adoptWorldTour(parsed);
      if (!teamById(parsed.teamId)) return;
      parsed.champions = parsed.champions ?? {};
      parsed.declined = parsed.declined ?? [];
      parsed.stageWins = parsed.stageWins ?? {};
      // A race taken off the calendar cannot be finished.
      if (parsed.active && !raceById(parsed.active.raceId)) parsed.active = null;
      const adopted = adoptCalendar(parsed);
      const resolved = resolveClashes(parsed.entered, parsed.year);
      const clashed = resolved.length !== parsed.entered.length || resolved.some((id, index) => id !== parsed.entered[index]);
      if (clashed) parsed.entered = resolved;
      const repaired = parsed.active ? repairClassifications(parsed.active) : false;
      this.state = parsed;
      this.draftNation = parsed.nation;
      if (moved || adopted || clashed || repaired) this.save();
      this.tab = parsed.mustPick ? 'pick' : parsed.seasonOver ? 'transfer' : 'hub';
    } catch {
      this.state = null;
    }
  }

  save(): void {
    if (typeof localStorage === 'undefined' || !this.state) return;
    localStorage.setItem(KEY, JSON.stringify(this.state));
  }

  reset(): void {
    this.state = null;
    this.tab = 'pick';
    this.calendarMonth = null;
    if (typeof localStorage !== 'undefined') localStorage.removeItem(KEY);
  }

  /**
   * Starts a career, or gives one whose old team is gone a new team. Only a team that is open. `seed`
   * gives it start lists and results of its own (`newSeed`); without one they are always the same.
   */
  create(teamId: string, nation: string, flat: number, hill: number, mountain: number, seed?: number): void {
    const kept = this.state?.mustPick ? this.state : null;
    if (!teamById(teamId) || teamNeed(teamId) > (kept?.bestPoints ?? 0)) return;
    if (kept) {
      kept.teamId = teamId;
      kept.nation = nation;
      kept.mustPick = false;
    } else this.state = blank(teamId, nation, flat, hill, mountain);
    if (seed) this.state!.seed = seed;
    this.tab = 'hub';
    this.calendarMonth = null;
    this.save();
  }

  team() {
    return this.state ? teamById(this.state.teamId) : undefined;
  }

  nextOpen(): RaceDef | undefined {
    return RACES.find((race) => this.state && !this.state.done.includes(race.id));
  }

  nextEntered(): RaceDef | undefined {
    const state = this.state;
    if (!state) return undefined;
    return RACES.find((race) => !state.done.includes(race.id) && state.entered.includes(race.id));
  }

  /** Save a calendar tick. An unticked race stays off and is not offered as the next race. */
  setEnter(raceId: string, on: boolean): string {
    const state = this.state;
    const race = raceById(raceId);
    if (!state || !race || state.done.includes(raceId) || state.active?.raceId === raceId || !this.raceOpen(race)) return '';
    state.seenRaces = state.seenRaces ?? [];
    state.declined = state.declined ?? [];
    if (!state.seenRaces.includes(raceId)) state.seenRaces.push(raceId);
    const rememberOff = (id: string) => {
      if (!state.declined!.includes(id)) state.declined!.push(id);
    };
    if (!on) {
      state.entered = state.entered.filter((id) => id !== raceId);
      rememberOff(raceId);
      this.save();
      return '';
    }
    state.declined = state.declined.filter((id) => id !== raceId);
    const dropped = state.entered
      .map((id) => raceById(id))
      .filter((other): other is RaceDef => !!other && sharesDay(race, other, state.year));
    const dropIds = new Set(dropped.map((other) => other.id));
    for (const id of dropIds) rememberOff(id);
    state.entered = state.entered.filter((id) => !dropIds.has(id));
    state.entered.push(raceId);
    this.save();
    if (!dropped.length) return '';
    const names = dropped.map((other) => other.name).join(', ');
    return dropped.length > 1 ? `${names} share a day with this race, so they were unticked.` : `${names} is on the same day, so it was unticked.`;
  }

  setDifficulty(flat: number, hill: number, mountain: number): void {
    if (!this.state) return;
    this.state.flatWkg = flat;
    this.state.hillWkg = hill;
    this.state.mountainWkg = mountain;
    this.save();
  }

  setTimeTrial(wkg: number): void {
    if (!this.state) return;
    this.state.ttWkg = wkg;
    this.save();
  }

  setTactic(tactic: CareerState['tactic']): void {
    if (!this.state) return;
    this.state.tactic = tactic;
    this.save();
  }

  toggleSquad(riderId: string): string {
    if (!this.state) return '';
    const note = pickSquad(this.state, riderId);
    this.save();
    return note;
  }

  /** Whether a race can be ridden in the season under way (`game/premium.ts`). */
  raceOpen(race: RaceDef): boolean {
    return !this.state || monthOpen(race.month, this.state.year, FIRST_YEAR);
  }

  /**
   * The season stands still here: the race that is next needs Premium, and the rider has none.
   * Null while there is something to ride. A race under way is always ridden to its end.
   */
  stopped(): RaceDef | null {
    const state = this.state;
    if (!state || state.mustPick || state.seasonOver) return null;
    if (state.active) {
      const race = raceById(state.active.raceId);
      return race && state.active.stageIndex === 0 && !this.raceOpen(race) ? race : null;
    }
    const left = RACES.filter((race) => !state.done.includes(race.id));
    const next = this.nextEntered();
    if (next) return this.raceOpen(next) ? null : next;
    return left.length && !left.some((race) => this.raceOpen(race)) ? left[0] : null;
  }

  /** Races you are not riding, up to the next one on your calendar or the end of the year. */
  simulateAhead(): string[] {
    const state = this.state;
    if (!state || state.seasonOver) return [];
    // Without Premium the season waits where the free months end: nothing after them is ridden without you.
    const notes = this.simulateWhile((race) => this.raceOpen(race));
    this.endSeason();
    this.save();
    return notes;
  }

  /** The second squad rides this Pro race without you. Races before it that you left out are ridden too. */
  leaveToSquad(raceId: string): void {
    const state = this.state;
    const index = RACES.findIndex((race) => race.id === raceId);
    if (!state || state.active || index < 0 || !this.raceOpen(RACES[index])) return;
    this.simulateWhile((race) => RACES.indexOf(race) <= index);
    this.endSeason();
    this.save();
  }

  private simulateWhile(due: (race: RaceDef) => boolean): string[] {
    const state = this.state!;
    const notes: string[] = [];
    for (const race of RACES) {
      if (state.done.includes(race.id)) continue;
      if (state.entered.includes(race.id) || !due(race)) break;
      notes.push(this.finishSim(race));
    }
    return notes;
  }

  skipNext(): void {
    const state = this.state;
    if (!state || this.stopped()) return;
    const active = state.active;
    if (active && active.stageIndex > 0) return;
    const race = active ? raceById(active.raceId) : this.nextEntered();
    if (!race) return;
    state.entered = state.entered.filter((id) => id !== race.id);
    state.declined = state.declined ?? [];
    if (!state.declined.includes(race.id)) state.declined.push(race.id);
    state.skipped.push(race.id);
    state.active = null;
    this.tab = 'hub';
    this.finishSim(race, true);
    this.endSeason();
    this.save();
  }

  openBrief(): void {
    if (this.stopped()) {
      this.tab = 'hub';
      return;
    }
    const race = this.nextEntered();
    if (!race || !this.state || this.state.active) {
      this.tab = this.state?.active ? 'brief' : 'calendar';
      return;
    }
    this.simulateAhead();
    this.state.active = {
      raceId: race.id,
      stageIndex: 0,
      gc: [],
      sprint: [],
      kom: [],
      stageWinners: [],
      squad: squadFor(this.state.teamId, race, startMateCount(race), this.state).map((rider) => rider.id),
    };
    this.tab = 'brief';
    this.save();
  }

  launch(profile: RiderProfile): CareerLaunch | null {
    const state = this.state;
    const active = state?.active;
    const race = active ? raceById(active.raceId) : undefined;
    const team = this.team();
    if (!state || !active || !race || !team) return null;
    const stage = race.stages[active.stageIndex];
    if (!stage) return null;
    const { route, start, end, dir, reverse } = stageEnds(stage);
    const finish = segmentFinish(stage);
    const kind = segmentKind(stage);
    const inside = kind === 'road' && !reverse ? climbsOnStage(route, start, end) : [];
    const back = kind === 'road' && reverse ? risesOnCourse(stage) : [];
    const lastEntry = reverse ? back[back.length - 1]?.entry ?? null : inside[inside.length - 1]?.start ?? null;
    const firstEntry = reverse
      ? back.find((climb) => climb.avgGrade >= 0.03 && climb.length > 400)?.entry ?? null
      : inside.find((climb) => climb.avgGrade >= 0.03 && climb.length > 400)?.start ?? null;
    const oneDayRace = race.stages.length === 1;
    const features = roadFeatures(stage, oneDayRace);
    const plan: RoadPlan = {
      flatWkg: state.flatWkg,
      hillWkg: state.hillWkg,
      mountainWkg: state.mountainWkg,
      ttWkg: state.ttWkg,
      oneDay: race.stages.length === 1 && kind === 'road',
      timeTrial: kind === 'tt',
      startS: start,
      finishS: end,
      dir,
      lastClimbS: finish === 'sprint' || lastEntry == null ? null : lastEntry,
      firstClimbS: firstEntry,
      finishKind: finish,
      punchy: kind === 'road' && punchyStage(stage),
      tactic: state.tactic,
      features,
    };
    const recall = race.stages.length > 1 && active.stageIndex > 0 && (active.startList?.length ?? 0) > 0;
    const slots = recall
      ? fieldFromList(active.startList ?? [], team.id)
      : race.level === 'champ'
        ? champField(race, state.nation)
        : aiField(race, team.id, true, active.squad, state);
    if (race.stages.length > 1 && !recall) {
      active.startList = slots.map((slot) => slot.rider.id);
      this.save();
    }
    const field: RoadStarter[] = slots.map((slot) => starter(slot.rider, slot.teammate, race.level === 'champ'));
    const playerKit = race.level === 'champ'
      ? nationColors(teamKit(team, profile.skin), state.nation)
      : teamKit(team, profile.skin);
    const rankOf = (id: string, name: string): number | undefined => {
      let index = active.gc.findIndex((row) => row.riderId === id);
      if (index < 0) index = active.gc.findIndex((row) => row.name === name);
      return index < 0 ? undefined : index;
    };
    const gapOf = (rank: number | undefined): number | undefined =>
      rank === undefined || !active.gc[0] ? undefined : Math.max(0, active.gc[rank].value - active.gc[0].value);
    const playerBody: RoadBody = {
      riderId: 'player',
      teamId: team.id,
      age: state.age,
      teammate: false,
      attrs: { flat: 70, hills: 70, medium: 70, mountain: 70, tt: 70, sprint: 70, recovery: 70, endurance: 70, stamina: 70 },
      kit: playerKit,
      gcRank: rankOf('player', profile.name),
    };
    playerBody.gcGap = gapOf(playerBody.gcRank);
    for (const rider of field) {
      rider.body.gcRank = rankOf(rider.body.riderId, rider.name);
      rider.body.gcGap = gapOf(rider.body.gcRank);
    }
    const paint = paintContext(state, race, active, kind === 'tt');
    const dressed = [{ colors: playerKit, sprintPts: 0, komPts: 0, road: playerBody }, ...field.map((r) => ({ colors: r.colors, sprintPts: 0, komPts: 0, road: r.body }))];
    paintKits(dressed, paint);
    if (profile.bike) {
      dressed[0].colors = {
        ...dressed[0].colors,
        frame: profile.bike.frame,
        frameText: profile.bike.frameText,
        wheels: profile.bike.wheels,
        bike: profile.bike.bike,
        wheelBrand: profile.bike.wheelBrand ?? profile.bike.bike,
        glasses: profile.bike.glasses,
        glassesFrame: profile.bike.glassesFrame,
        glassesLens: profile.bike.glassesLens,
        // In the team's colour.
        helmetModel: profile.bike.helmetModel,
      };
    }
    field.forEach((rider, i) => {
      rider.colors = dressed[i + 1].colors;
    });
    return {
      title: `${race.name} · ${stage.name}`,
      crowd: crowdFor(race),
      route,
      climb: spanClimb(route, start, end, stage.name, `career-${race.id}-${active.stageIndex}`),
      plan,
      field,
      playerBody,
      playerColors: dressed[0].colors,
      paint,
      leaders: active.stageIndex > 0 && race.stages.length > 1 ? {
        time: field.find((rider) => rider.body.badge === 'Y' || rider.body.badge === 'P' || rider.body.badge === 'R')?.name
          ?? (playerBody.badge === 'Y' || playerBody.badge === 'P' || playerBody.badge === 'R' ? profile.name : active.gc[0]?.name ?? ''),
        sprint: field.find((rider) => rider.body.badge === 'S')?.name ?? (playerBody.badge === 'S' ? profile.name : active.sprint[0]?.name ?? ''),
        mountains: field.find((rider) => rider.body.badge === 'M')?.name ?? (playerBody.badge === 'M' ? profile.name : active.kom[0]?.name ?? ''),
      } : undefined,
    };
  }

  /** Counts a stage you rode, and says how the season moved: points gained, ranking, contract. */
  commit(rows: StageResultRow[]): { another: boolean; headline: string; classifications: RaceClassifications | null; season: SeasonUpdate | null } {
    const race = this.state?.active ? raceById(this.state.active.raceId) : undefined;
    const before = this.state && race ? seasonSnapshot(this.state) : null;
    const notes = this.state?.stageNotes?.length ?? 0;
    const result = this.commitStage(rows);
    // A counted stage always leaves a stage note; a stage that was not counted leaves none.
    const counted = (this.state?.stageNotes?.length ?? 0) > notes;
    const season = before && this.state && counted ? seasonUpdate(before, this.state) : null;
    return { ...result, season };
  }

  private commitStage(rows: StageResultRow[]): { another: boolean; headline: string; classifications: RaceClassifications | null } {
    const state = this.state;
    const active = state?.active;
    const race = active ? raceById(active.raceId) : undefined;
    if (!state || !active || !race) return { another: false, headline: '', classifications: null };
    const player = rows.find((r) => r.isPlayer);
    if (!player || !(player.time > 0)) return { another: false, headline: 'Stage not counted.', classifications: null };
    const stage = race.stages[active.stageIndex];
    const tt = stage ? segmentKind(stage) === 'tt' : false;
    // Time only. The sort is stable, so riders given one bunch time keep the order they crossed the line.
    const ordered = [...rows].sort((a, b) => a.time - b.time);
    const winner = ordered[0];
    const playerPlaceNow = ordered.findIndex((row) => row.isPlayer) + 1;
    state.stageNotes = state.stageNotes ?? [];
    state.stageNotes.push({
      year: state.year,
      raceId: race.id,
      race: race.name,
      stage: stage?.name ?? 'Stage',
      place: playerPlaceNow,
      time: player.time,
    });
    active.stageWinners.push({ name: winner.name, riderId: winner.riderId, label: stage?.name ?? 'Stage' });
    if (race.stages.length > 1) addWin((state.stageWins ??= {}), winner.isPlayer ? 'player' : winner.riderId);

    active.gc = mergeTime(active.gc, ordered, active.stageIndex);
    // A stage race keeps intermediate sprints and the climbs. A one-day race pays at the finish only:
    // sprint points always, and mountain points as well when the finish is up the climb.
    const oneDay = race.stages.length === 1;
    const climbFinish = oneDay && !!stage && segmentKind(stage) === 'road' && segmentFinish(stage) !== 'sprint';
    const finishPts = (index: number) => finishJerseyPoints(index + 1, tt);
    const sprintRows = ordered.map((row, index) => ({ ...row, sprint: (oneDay ? 0 : row.sprint) + finishPts(index), kom: 0 }));
    const mountainRows = ordered.map((row, index) => ({ ...row, sprint: 0, kom: climbFinish ? finishPts(index) : oneDay ? 0 : row.kom }));
    active.sprint = mergePoints(active.sprint, sprintRows, 'sprint');
    active.kom = mergePoints(active.kom, mountainRows, 'kom');
    active.stageIndex += 1;

    if (race.stages.length > 1) {
      ordered.slice(0, 12).forEach((row, index) => addPoints(state, row, cybPoints(race, 'stage', index + 1)));
    }
    const classifications = race.stages.length > 1 ? {
      time: active.gc.map((row) => ({ ...row })),
      sprint: active.sprint.map((row) => ({ ...row })),
      mountains: active.kom.map((row) => ({ ...row })),
      done: active.stageIndex,
      stages: race.stages.length,
    } : null;

    if (active.stageIndex < race.stages.length) {
      this.save();
      return { another: true, headline: `${winner.name} wins the stage. You are ${placeOf(active.gc, 'player')} on time.`, classifications };
    }

    const gcWinner = active.gc[0];
    const overall = race.stages.length === 1 ? ordered : active.gc;
    overall.slice(0, 15).forEach((row, index) => addPoints(state, row, cybPoints(race, 'overall', index + 1)));
    if (gcWinner) addWin(state.wins, gcWinner.riderId);
    const playerPlace = placeOf(overall, 'player');
    if (playerPlace > 0 && playerPlace <= 10) {
      state.palmares.push({
        year: state.year,
        raceId: race.id,
        name: race.name,
        place: playerPlace,
        kind: race.champ ? 'champ' : race.stages.length > 1 ? 'overall' : 'one-day',
      });
    }
    if (race.champ && gcWinner) {
      if (race.champ === 'world-road') state.champions.worldRoad = gcWinner.riderId;
      if (race.champ === 'world-tt') state.champions.worldTt = gcWinner.riderId;
      if (race.champ === 'euro-road') state.champions.euroRoad = gcWinner.riderId;
      if (race.champ === 'euro-tt') state.champions.euroTt = gcWinner.riderId;
    }
    const podium = podiumOf(overall);
    state.races.push({
      raceId: race.id,
      name: race.name,
      year: state.year,
      winnerId: gcWinner?.riderId ?? winner.riderId,
      winnerName: gcWinner?.name ?? winner.name,
      winnerTeam: teamById(gcWinner?.teamId ?? winner.teamId)?.name ?? '',
      podium,
      playerPlace: playerPlace || null,
      skipped: false,
      time: sheetOf(overall.map((row) => ({ riderId: row.riderId, name: row.name, teamId: row.teamId, value: 'time' in row ? row.time : row.value }))),
      sprint: sheetOf(active.sprint, true),
      mountains: sheetOf(active.kom, true),
    });
    state.done.push(race.id);
    state.entered = state.entered.filter((id) => id !== race.id);
    state.active = null;
    this.endSeason();
    this.tab = state.seasonOver ? 'transfer' : 'hub';
    this.save();
    const where = playerPlace ? ` You finished ${playerPlace}.` : '';
    return { another: false, headline: `${gcWinner?.name ?? winner.name} wins ${race.name}.${where}`, classifications };
  }

  /**
   * Signs with a team, or stays: from 1 August for the rest of this season (the points come along),
   * after the season for the next one, which it starts. Only while a window is open.
   */
  signTeam(teamId: string): boolean {
    const state = this.state;
    if (!state) return false;
    const window = transferWindow(state);
    const open = teamById(teamId) && (teamId === state.teamId || teamNeed(teamId) <= teamProgress(state).best);
    if (!window || !open) return false;
    if (window === 'summer') {
      // The window opens in August: races left out before it are over.
      this.simulateWhile((race) => race.month < WINDOW.month);
      state.teamId = teamId;
      this.tab = 'team';
    } else {
      state.bestPoints = teamProgress(state).best;
      state.teamId = teamId;
      startSeason(state, state.year + 1);
      this.calendarMonth = null;
      this.tab = 'hub';
    }
    this.transferTeam = null;
    this.save();
    return true;
  }

  private finishSim(race: RaceDef, skipped = false): string {
    const state = this.state;
    if (!state) return '';
    const sim = simulateRace(race, state.year, state.nation, state.seed);
    applySim(state, race, sim, skipped);
    const winner = sim.overall[0];
    return `${race.name}: ${winner?.name ?? 'no result'} (${formatDate(race.month, race.day)})`;
  }

  /** After the last race of the year you choose a team for the next one. */
  private endSeason(): void {
    const state = this.state;
    if (!state || state.seasonOver || state.active) return;
    if (RACES.some((race) => !state.done.includes(race.id))) return;
    state.seasonOver = true;
    this.tab = 'transfer';
  }
}

function starter(rider: Rider, teammate: boolean, national: boolean): RoadStarter {
  const team = teamById(rider.teamId);
  const base = team ? teamKit(team) : teamKit(teamById('atlas')!);
  const kit = national ? nationColors(base, rider.country) : base;
  const name = riderName(rider);
  return {
    name,
    country: rider.country,
    team: team?.name ?? rider.teamId,
    mass: rider.mass,
    colors: { ...kit },
    body: { riderId: rider.id, teamId: rider.teamId, age: rider.age, teammate, attrs: rider.attrs, kit },
  };
}

function paintContext(state: CareerState, race: RaceDef, active: ActiveRace, timeTrial: boolean): PaintContext {
  const overnight = active.stageIndex > 0 && race.stages.length > 1;
  const jersey = !overnight ? 'none' : race.jerseys === 'pink' || race.jerseys === 'red' ? race.jerseys : 'yellow';
  return {
    gcId: overnight ? active.gc[0]?.riderId ?? null : null,
    gcOrder: overnight ? active.gc.map((row) => row.riderId) : [],
    youthIds: overnight ? active.gc.filter((row) => row.age <= 25).map((row) => row.riderId) : [],
    sprintBase: overnight ? Object.fromEntries(active.sprint.map((row) => [row.riderId, row.value])) : {},
    komBase: overnight ? Object.fromEntries(active.kom.map((row) => [row.riderId, row.value])) : {},
    jersey,
    champions: state.champions,
    timeTrial,
    champ: race.champ,
  };
}

function spanClimb(route: Route, start: number, end: number, name: string, id: string): Climb {
  const span = Math.abs(end - start);
  const gain = route.elevationAt(end) - route.elevationAt(start);
  return {
    id,
    name,
    inspiredBy: name,
    start,
    foot: start,
    end,
    length: Math.max(1, span),
    gain,
    avgGrade: gain / Math.max(1, span),
    maxGrade: 0.08,
    startElevation: route.elevationAt(start),
    summitElevation: route.elevationAt(end),
  };
}

function crowdFor(race: RaceDef): CrowdLevel {
  if (race.champ || (race.level === 'world' && race.stages.length >= 6)) return 'grand';
  if (race.level === 'world') return 'busy';
  return 'normal';
}

/** The same rider can arrive under a roster id on one stage and under their name on another. */
function sameRider(row: { riderId: string; name: string }): string {
  if (row.riderId === 'player') return 'player';
  return row.name;
}

function rememberId(row: ClassRow, incomingId: string): void {
  if (row.riderId !== 'player' && riderById(incomingId)) row.riderId = incomingId;
}

function collapseRows(rows: ClassRow[], order: 'asc' | 'desc'): ClassRow[] {
  const map = new Map<string, ClassRow>();
  for (const row of rows) {
    const key = sameRider(row);
    const had = map.get(key);
    if (!had) map.set(key, { ...row });
    else {
      had.value += row.value;
      if (had.places != null || row.places != null) had.places = (had.places ?? 0) + (row.places ?? 0);
      if (had.stages != null || row.stages != null) had.stages = (had.stages ?? 0) + (row.stages ?? 0);
      rememberId(had, row.riderId);
    }
  }
  return [...map.values()].sort((a, b) =>
    order === 'asc'
      ? a.value - b.value || (a.places ?? 0) - (b.places ?? 0)
      : b.value - a.value || a.name.localeCompare(b.name));
}

/** Add split stage rows back together. Returns true when a total changed. */
export function repairClassifications(active: ActiveRace): boolean {
  const before = JSON.stringify([active.gc, active.sprint, active.kom]);
  active.gc = collapseRows(active.gc, 'asc');
  active.sprint = collapseRows(active.sprint, 'desc');
  active.kom = collapseRows(active.kom, 'desc');
  return before !== JSON.stringify([active.gc, active.sprint, active.kom]);
}

/**
 * Overall time after one more stage. `rows` is the stage result in crossing order and
 * `stagesBefore` the number of stages already in `prev`. Equal times are split on the sum of
 * stage places, never on the name. A rider with no time on this stage (or an earlier one)
 * leaves the classification instead of keeping a shorter total. A rider who arrives under a
 * roster id on one stage and under their name on another is still one row.
 */
export function mergeTime(
  prev: ClassRow[],
  rows: { riderId: string; name: string; teamId: string; country: string; age: number; time: number }[],
  stagesBefore = 0,
): ClassRow[] {
  // Saves from before stages were counted list only riders who had every stage so far.
  const map = new Map<string, ClassRow & { places: number; stages: number }>();
  for (const row of collapseRows(prev, 'asc')) map.set(sameRider(row), { ...row, places: row.places ?? 0, stages: row.stages ?? stagesBefore });
  rows.forEach((row, index) => {
    const place = index + 1;
    const key = sameRider(row);
    const had = map.get(key);
    if (had) {
      had.value += row.time;
      had.places += place;
      had.stages += 1;
      rememberId(had, row.riderId);
    } else map.set(key, { riderId: row.riderId, name: row.name, teamId: row.teamId, country: row.country, age: row.age, value: row.time, places: place, stages: 1 });
  });
  const need = stagesBefore + 1;
  return [...map.values()].filter((row) => row.stages >= need).sort((a, b) => a.value - b.value || a.places - b.places);
}

function mergePoints(prev: ClassRow[], rows: { riderId: string; name: string; teamId: string; country: string; age: number; sprint: number; kom: number }[], key: 'sprint' | 'kom'): ClassRow[] {
  const map = new Map<string, ClassRow>();
  const add = (row: ClassRow) => {
    const id = sameRider(row);
    const had = map.get(id);
    if (!had) map.set(id, { ...row });
    else {
      had.value += row.value;
      rememberId(had, row.riderId);
    }
  };
  for (const row of collapseRows(prev, 'desc')) add(row);
  for (const row of rows) {
    const gain = row[key];
    if (gain <= 0 && !map.has(sameRider(row))) continue;
    if (gain <= 0) continue;
    add({ riderId: row.riderId, name: row.name, teamId: row.teamId, country: row.country, age: row.age, value: gain });
  }
  return [...map.values()].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
}

function placeOf(rows: { riderId: string }[], id: string): number {
  const index = rows.findIndex((row) => row.riderId === id);
  return index < 0 ? 0 : index + 1;
}

function addWin(book: Record<string, number>, riderId: string): void {
  book[riderId] = (book[riderId] ?? 0) + 1;
}

function addPoints(state: CareerState, row: { riderId: string; teamId: string; isPlayer?: boolean }, points: number): void {
  if (points <= 0) return;
  const id = row.isPlayer || row.riderId === 'player' ? 'player' : row.riderId;
  state.cyb[id] = (state.cyb[id] ?? 0) + points;
  if (row.teamId) state.teamPoints[row.teamId] = (state.teamPoints[row.teamId] ?? 0) + points;
}

function applySim(state: CareerState, race: RaceDef, sim: SimRace, skipped: boolean): void {
  const award = (rows: SimRow[], kind: 'overall' | 'stage') => {
    rows.slice(0, 15).forEach((row, index) => addPoints(state, row, cybPoints(race, kind, index + 1)));
  };
  if (race.stages.length === 1) award(sim.overall, 'overall');
  else {
    for (const stage of sim.stages) {
      award(stage.rows, 'stage');
      const winner = stage.rows[0];
      if (winner) addWin((state.stageWins ??= {}), winner.riderId);
    }
    award(sim.overall, 'overall');
  }
  const winner = sim.overall[0];
  if (winner) addWin(state.wins, winner.riderId);
  if (race.champ && winner) {
    if (race.champ === 'world-road') state.champions.worldRoad = winner.riderId;
    if (race.champ === 'world-tt') state.champions.worldTt = winner.riderId;
    if (race.champ === 'euro-road') state.champions.euroRoad = winner.riderId;
    if (race.champ === 'euro-tt') state.champions.euroTt = winner.riderId;
  }
  const saved: SavedRace = {
    raceId: race.id,
    name: race.name,
    year: state.year,
    winnerId: winner?.riderId ?? '',
    winnerName: winner?.name ?? '—',
    winnerTeam: teamById(winner?.teamId ?? '')?.name ?? '',
    podium: podiumOf(sim.overall),
    playerPlace: null,
    skipped,
    time: sim.overall.map((row) => ({ riderId: row.riderId, name: row.name, teamId: row.teamId, value: row.time })),
    sprint: [...sim.overall].filter((row) => row.sprint > 0).sort((a, b) => b.sprint - a.sprint || a.name.localeCompare(b.name)).map((row) => ({ riderId: row.riderId, name: row.name, teamId: row.teamId, value: row.sprint })),
    mountains: [...sim.overall].filter((row) => row.kom > 0).sort((a, b) => b.kom - a.kom || a.name.localeCompare(b.name)).map((row) => ({ riderId: row.riderId, name: row.name, teamId: row.teamId, value: row.kom })),
  };
  state.races.push(saved);
  state.done.push(race.id);
}

export function teammatesFor(state: CareerState): { id: string; name: string; role: string }[] {
  const race = state.active ? raceById(state.active.raceId) : undefined;
  if (!race) return [];
  const chosen = state.active?.squad;
  const riders = chosen?.length
    ? chosen.map((id) => riderById(id)).filter((rider): rider is NonNullable<typeof rider> => !!rider)
    : squadFor(state.teamId, race, startMateCount(race), state);
  return riders.map((rider) => ({ id: rider.id, name: riderName(rider), role: rider.role }));
}

/** Pick or drop a teammate before the first stage. The start list has a fixed size. */
export function pickSquad(state: CareerState, riderId: string): string {
  const active = state.active;
  const race = active ? raceById(active.raceId) : undefined;
  if (!active || !race || active.stageIndex > 0) return '';
  const need = startMateCount(race);
  const squad = active.squad ?? squadFor(state.teamId, race, need, state).map((rider) => rider.id);
  if (squad.includes(riderId)) {
    active.squad = squad.filter((id) => id !== riderId);
    return '';
  }
  if (squad.length >= need) return `The start list is ${need} teammates. Untick one first.`;
  active.squad = [...squad, riderId];
  return '';
}
