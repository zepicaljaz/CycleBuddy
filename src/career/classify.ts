import type { RaceDef } from './calendar';

const WORLD_ONEDAY = [200, 160, 130, 110, 90, 70, 55, 45, 35, 25, 15, 10, 8, 5, 3];
const WORLD_GC = [420, 340, 280, 230, 190, 150, 120, 95, 75, 55, 40, 30, 22, 16, 10];
const WORLD_STAGE = [45, 32, 24, 18, 14, 10, 8, 6, 4, 3, 2];

export const FINISH_POINTS = [40, 30, 24, 20, 16, 14, 12, 10, 8, 7, 6, 5, 4, 3, 2];
/** A Pro race pays under half of a World Tour race. */
const PRO_SCALE = 0.45;

/** Season points for a place. Place is 1-based. The same points rank riders and open teams. */
export function cybPoints(race: RaceDef, kind: 'overall' | 'stage', place: number): number {
  if (place < 1) return 0;
  if (race.champ === 'world-road') return [520, 380, 280, 200, 150, 110, 80, 60, 40, 20][place - 1] ?? 0;
  if (race.champ === 'world-tt') return [320, 220, 160, 120, 90, 60, 40, 25][place - 1] ?? 0;
  if (race.champ === 'euro-road') return [260, 180, 140, 100, 70, 50, 30, 20][place - 1] ?? 0;
  if (race.champ === 'euro-tt') return [170, 120, 90, 60, 40, 25][place - 1] ?? 0;
  const table = race.stages.length > 1 ? (kind === 'overall' ? WORLD_GC : WORLD_STAGE) : WORLD_ONEDAY;
  if (race.stages.length === 1 && kind === 'stage') return 0;
  return Math.round((table[place - 1] ?? 0) * (race.level === 'pro' ? PRO_SCALE : 1));
}

export function finishJerseyPoints(place: number, timeTrial: boolean): number {
  const raw = FINISH_POINTS[place - 1] ?? 0;
  return timeTrial ? Math.round(raw / 2) : raw;
}
