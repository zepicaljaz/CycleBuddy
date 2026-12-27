import RIDERS_2027 from '../../data/career/riders-2027.json';
import type { RaceAttrs } from '../ai/road';
import { hashString } from '../util/math';
import type { Program } from './types';

export interface Rider {
  id: string;
  first: string;
  last: string;
  country: string;
  teamId: string;
  age: number;
  mass: number;
  program: Program;
  /** In words, for the lists: "Overall", "Sprinter". */
  role: string;
  /** One of the twelve riders of the team who ride the Pro races. */
  proRaces: boolean;
  attrs: RaceAttrs;
}

export function riderName(r: Pick<Rider, 'first' | 'last'>): string {
  return `${r.first.charAt(0).toLocaleUpperCase('en-US')}. ${r.last}`;
}

/** Lightest and heaviest rider of a kind, in kg. The data has no weights, so each rider gets a fixed one in this range. */
const MASS: Record<Program, [number, number]> = {
  gc: [61, 68], hill: [63, 70], classic: [70, 78], tt: [70, 78], sprint: [74, 81], helper: [66, 75],
};

function massOf(id: string, program: Program): number {
  const [light, heavy] = MASS[program];
  return light + hashString(`mass:${id}`) % (heavy - light + 1);
}

/** Every rider of the 2027 season, best of each team first (scripts/career/build-roster.mjs). */
export const RIDERS: Rider[] = (RIDERS_2027 as Omit<Rider, 'mass'>[]).map((rider) => ({ ...rider, mass: massOf(rider.id, rider.program) }));

/**
 * Hill-climb start list. The best mountain riders in the career, strongest first.
 * A shorter field leaves out the weaker climbers.
 */
export function bestClimbers(count: number): Rider[] {
  const n = Math.max(0, Math.min(RIDERS.length, Math.floor(count)));
  return [...RIDERS].sort((a, b) => {
    if (b.attrs.mountain !== a.attrs.mountain) return b.attrs.mountain - a.attrs.mountain;
    if (b.attrs.medium !== a.attrs.medium) return b.attrs.medium - a.attrs.medium;
    if (b.attrs.hills !== a.attrs.hills) return b.attrs.hills - a.attrs.hills;
    return riderName(a).localeCompare(riderName(b), 'en-US');
  }).slice(0, n);
}

const BY_ID = new Map(RIDERS.map((r) => [r.id, r]));
const BY_TEAM = new Map<string, Rider[]>();
for (const rider of RIDERS) {
  const list = BY_TEAM.get(rider.teamId) ?? [];
  list.push(rider);
  BY_TEAM.set(rider.teamId, list);
}

export function riderById(id: string): Rider | undefined {
  return BY_ID.get(id);
}

export function ridersOf(teamId: string): Rider[] {
  return BY_TEAM.get(teamId) ?? [];
}

/** The ratings that win races: endurance, stamina and recovery only support them. */
export const SKILLS = ['flat', 'hills', 'medium', 'mountain', 'tt', 'sprint'] as const;
export type Skill = (typeof SKILLS)[number];

export function riderPeak(rider: Rider): number {
  return Math.max(...SKILLS.map((key) => rider.attrs[key]));
}

const mean = (list: number[]): number => list.reduce((sum, n) => sum + n, 0) / Math.max(1, list.length);
const memo = <T>(make: (teamId: string) => T) => {
  const kept = new Map<string, T>();
  return (teamId: string): T => {
    if (!kept.has(teamId)) kept.set(teamId, make(teamId));
    return kept.get(teamId)!;
  };
};

/** A team's rating in one skill: the average of its three best riders in it. */
export function teamSkill(teamId: string, key: Skill): number {
  return Math.round(mean(ridersOf(teamId).map((rider) => rider.attrs[key]).sort((a, b) => b - a).slice(0, 3)));
}

/** How strong the squad is: the average best rating of its eight strongest riders. */
export const teamPower = memo((teamId) => mean(ridersOf(teamId).map(riderPeak).sort((a, b) => b - a).slice(0, 8)));

/** One to five stars. The marks split the 22 teams into five groups. */
export function teamStars(teamId: string): number {
  return 1 + [80, 81.5, 82.9, 84.2].filter((mark) => teamPower(teamId) >= mark).length;
}

/** The team's best rider in a skill. A tie goes to the specialist. */
export function teamBest(teamId: string, key: Skill): Rider | undefined {
  return [...ridersOf(teamId)].sort((a, b) => b.attrs[key] - a.attrs[key] || riderPeak(a) - riderPeak(b))[0];
}
