/**
 * Real loops: closed laps on real roads (OpenStreetMap line, height from open elevation
 * data), built offline by scripts/real-track/build-loop.mjs into loops/<id>.json. Each sits
 * in a Free ride landscape and takes that landscape's nature (trees, colours, rock); the real
 * place gives only the road, the ground and its shape. Plan: docs/FREE_RIDE_LOOPS.md.
 *
 * Perf: lazy like the real climbs' tracks. Each loop file is its own chunk, fetched by
 * `ensureLoop` when a list or a ride needs it; `loopIndex.json` (name, landscape, length,
 * climbing) lets the Free ride lists draw before that.
 */
import { flora, type FLORA } from '../flora';
import type { ClimbDef, Difficulty, RouteDef, SceneryDef, TrackDef } from '../types';
import { hashId, townOnTrack, type TrackTown } from './build';
import LOOP_INDEX from './loopIndex.json';

export interface LoopFile {
  id: string;
  name: string;
  description: string;
  difficulty: Difficulty;
  /** Free ride landscape id (regions.ts). */
  landscape: string;
  scenery: Omit<SceneryDef, 'trees'>;
  /** Tree set from flora.ts, the landscape's. */
  flora?: keyof typeof FLORA;
  climbs: ClimbDef[];
  towns: TrackTown[];
  track: TrackDef & { sections: number[]; origin: { lat: number; lon: number } };
}

export interface LoopIndexRow {
  name: string;
  description: string;
  difficulty: Difficulty;
  landscape: string;
  length: number;
  ascent: number;
}

const LOOP_LOADERS = new Map(
  Object.entries(import.meta.glob('./loops/*.json', { import: 'default' }) as Record<string, () => Promise<LoopFile>>).map(
    ([path, load]) => [path.slice(path.lastIndexOf('/') + 1, -'.json'.length), load] as const,
  ),
);
const LOOPS = new Map<string, LoopFile>();
const loopLoads = new Map<string, Promise<void>>();
const DEFS = new Map<string, RouteDef>();

/** True for the id of a real loop. */
export function isRealLoop(id: string): boolean {
  return LOOP_LOADERS.has(id);
}

/** Every real loop id. */
export function realLoopIds(): string[] {
  return [...LOOP_LOADERS.keys()];
}

/** Real loop ids in one Free ride landscape. */
export function loopsIn(landscape: string): string[] {
  return realLoopIds().filter((id) => loopStats(id)?.landscape === landscape);
}

/** Name, length and climbing from the index, before the loop is fetched. */
export function loopStats(id: string): LoopIndexRow | undefined {
  return (LOOP_INDEX as Record<string, LoopIndexRow>)[id];
}

/** True when `realLoopRoute` can build this id now: it is not a loop, or its file is fetched. */
export function loopReady(id: string): boolean {
  return !LOOP_LOADERS.has(id) || LOOPS.has(id);
}

/** Fetches a loop's file (once). Resolves at once for any other id. */
export function ensureLoop(id: string): Promise<void> {
  const load = LOOP_LOADERS.get(id);
  if (!load || LOOPS.has(id)) return Promise.resolve();
  let p = loopLoads.get(id);
  if (!p) {
    p = load().then((file) => {
      if (file.id !== id) throw new Error(`loops/${id}.json has id "${file.id}": the file name must be the loop id`);
      LOOPS.set(id, file);
    });
    p.catch(() => loopLoads.delete(id));
    loopLoads.set(id, p);
  }
  return p;
}

/** The loop's landscape, from its fetched file. */
export function loopLandscape(id: string): string {
  const file = LOOPS.get(id);
  if (!file) throw new Error(`Real loop "${id}" is not loaded yet`);
  return file.landscape;
}

/** Fetches every real loop. */
export function ensureAllLoops(): Promise<void> {
  return Promise.all(realLoopIds().map(ensureLoop)).then(() => undefined);
}

/** The loop's route. Throws when its file is not fetched yet: `getRoute` would cache a wrong road under the id. */
export function realLoopRoute(id: string): RouteDef {
  const cached = DEFS.get(id);
  if (cached) return cached;
  const file = LOOPS.get(id);
  if (!file) throw new Error(`Real loop "${id}" is not loaded yet: await ensureLoop("${id}") first`);
  const t = file.track;
  const def: RouteDef = {
    id,
    name: file.name,
    description: file.description,
    difficulty: file.difficulty,
    seed: hashId(id) % 100000,
    startElevation: t.y[0],
    // One average grade per section; the ridden height comes from the track's own points.
    sections: t.sections.map((length, s) => {
      const first = t.sec.indexOf(s);
      const last = t.sec.lastIndexOf(s);
      const grade = first < 0 || length <= 0 ? 0 : ((t.y[last] - t.y[first]) / length) * 100;
      return { length: Math.max(1, length), grades: [Math.max(-25, Math.min(25, grade))], style: { kind: 'straight' } };
    }),
    climbs: file.climbs,
    scenery: { ...file.scenery, ...(file.flora ? { trees: flora(file.flora) } : {}) },
    towns: file.towns.map((place) => townOnTrack(t.sections, place)),
    track: t,
  };
  DEFS.set(id, def);
  return def;
}
