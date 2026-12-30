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
import type { ClimbDef, Difficulty, ReverseClimbDef, RoadsideRun, RoadWork, RouteDef, SceneryDef, SideRing, SideRoad, TrackDef } from '../types';
import { hashId, townOnTrack, widthsOf, type TrackTown } from './build';
import LOOP_INDEX from './loopIndex.json';
import ROUTE_INDEX from './routeIndex.json';

export interface LoopFile {
  id: string;
  name: string;
  description: string;
  difficulty: Difficulty;
  /** Free ride landscape id (regions.ts). A real route has none: it has its `country`. */
  landscape: string;
  country?: string;
  /** A real route's region (Dolomites, Mallorca...), shown with its name. */
  region?: string;
  /** A real route's barriers on set stretches (routes.mjs `roadside`). */
  roadside?: RoadsideRun[];
  scenery: Omit<SceneryDef, 'trees'>;
  /** Tree set from flora.ts, the landscape's. */
  flora?: keyof typeof FLORA;
  climbs: ClimbDef[];
  reverseSides?: ReverseClimbDef[];
  towns: TrackTown[];
  track: TrackDef & { sections: number[]; origin: { lat: number; lon: number } };
}

/** A real route's row in routeIndex.json: like a loop's, with the country instead of a landscape. */
export interface RouteIndexRow {
  name: string;
  description: string;
  difficulty: Difficulty;
  country: string;
  region: string;
  length: number;
  ascent: number;
}

export interface LoopIndexRow {
  name: string;
  description: string;
  difficulty: Difficulty;
  landscape: string;
  length: number;
  ascent: number;
}

const byName = <T,>(glob: Record<string, () => Promise<T>>) =>
  new Map(Object.entries(glob).map(([path, load]) => [path.slice(path.lastIndexOf('/') + 1, -'.json'.length), load] as const));
/**
 * Landscape loops (loops/) and real routes (routes/, list A: famous loops with their real names,
 * real towns and tunnels). Both are built by build-loop.mjs and ride the same way.
 */
const LANDSCAPE_LOOPS = byName(import.meta.glob('./loops/*.json', { import: 'default' }) as Record<string, () => Promise<LoopFile>>);
const REAL_ROUTES = byName(import.meta.glob('./routes/*.json', { import: 'default' }) as Record<string, () => Promise<LoopFile>>);
const LOOP_LOADERS = new Map([...LANDSCAPE_LOOPS, ...REAL_ROUTES]);
/** A real route's town houses and its tunnels, galleries and bridges (towns/, works/; lazy, keyed by id). */
type RouteTownFile = { towns: (TrackTown & { osm: { all: number }; front: [number, number][]; back: [number, number][] })[] };
const ROUTE_TOWNS = byName(import.meta.glob('./towns/*.json', { import: 'default' }) as Record<string, () => Promise<RouteTownFile>>);
const ROUTE_WORKS = byName(import.meta.glob('./works/*.json', { import: 'default' }) as Record<string, () => Promise<{ works: RoadWork[] }>>);
/** A real route's side roads (sideroads/, scripts/real-track/sideroads.mjs; lazy, keyed by id). */
const ROUTE_SIDEROADS = byName(import.meta.glob('./sideroads/*.json', { import: 'default' }) as Record<string, () => Promise<{ roads: SideRoad[]; rings?: SideRing[] }>>);
const EXTRAS = new Map<string, { towns?: RouteTownFile; works?: RoadWork[]; sideRoads?: SideRoad[]; sideRings?: SideRing[] }>();
const LOOPS = new Map<string, LoopFile>();
const loopLoads = new Map<string, Promise<void>>();
const DEFS = new Map<string, RouteDef>();

/**
 * Temporary (user, 2026-12-14): while the new planned loops are being test ridden, show each
 * under the name of the generated route it replaces. Delete this map and `shownName` after that
 * (and run `npm run loop-index`). The built files keep the new names.
 */
export const OLD_NAMES: Readonly<Record<string, string>> = {
  'beech-plateau': 'Massif Plateau',
  'vintner-hills': 'Vineyard Hills',
  'rook-valleys': 'Ardenne Ridges',
  'charcoal-woods': 'Oakwood Hills',
  'lavender-ridge': 'Mistral Valley',
  'larch-gorge': 'Larch Valley',
  'cypress-island': 'Cypress Coast',
  'hermit-sierra': 'Sierra Roja',
  'eagle-sierra': 'Andalusian Sierra',
  'buzzard-hills': 'Catalan Coast',
  'shepherd-road': 'Sicilian Coast',
  'stone-serpent': 'Serra Marina',
  'black-spruce': 'Vosges Forest',
  'ember-fields': 'Glen Massif',
  'red-mesa': 'Red Canyon',
  'gypsum-gulches': 'Badlands',
  'curlew-moor': 'Bealach Mor',
  'granite-coves': 'Brittany Headlands',
  'heron-estuary': 'Galician Capes',
};
const shownName = (id: string, name: string): string => OLD_NAMES[id] ?? name;

/** True for the id of a real loop. */
export function isRealLoop(id: string): boolean {
  return LOOP_LOADERS.has(id);
}

/** Every landscape loop id (not the real routes). */
export function realLoopIds(): string[] {
  return [...LANDSCAPE_LOOPS.keys()];
}

/** Every real route id (list A). */
export function realRouteIds(): string[] {
  return [...REAL_ROUTES.keys()];
}

/** True for the id of a real route (list A). */
export function isRealRoute(id: string): boolean {
  return REAL_ROUTES.has(id);
}

/** Name, country, length and climbing of a real route from the index, before it is fetched. */
export function routeStats(id: string): RouteIndexRow | undefined {
  return (ROUTE_INDEX as Record<string, RouteIndexRow>)[id];
}

/** Real loop ids in one Free ride landscape. */
export function loopsIn(landscape: string): string[] {
  return realLoopIds().filter((id) => loopStats(id)?.landscape === landscape);
}

/** Real loop ids in one Free ride menu region: those of every landscape it lists (`RideRegion.landscapes`). */
export function loopsInRegion(region: { landscapes: readonly string[] } | undefined): string[] {
  if (!region) return [];
  return realLoopIds().filter((id) => region.landscapes.includes(loopStats(id)?.landscape ?? ''));
}

/** Name, length and climbing from the index, before the loop is fetched. */
export function loopStats(id: string): LoopIndexRow | undefined {
  const row = (LOOP_INDEX as Record<string, LoopIndexRow>)[id];
  return row && OLD_NAMES[id] ? { ...row, name: OLD_NAMES[id] } : row;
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
    const towns = REAL_ROUTES.has(id) ? ROUTE_TOWNS.get(id) : undefined;
    const works = REAL_ROUTES.has(id) ? ROUTE_WORKS.get(id) : undefined;
    const sides = REAL_ROUTES.has(id) ? ROUTE_SIDEROADS.get(id) : undefined;
    p = Promise.all([load(), towns ? towns() : undefined, works ? works() : undefined, sides ? sides() : undefined]).then(([file, t, w, sr]) => {
      if (file.id !== id) throw new Error(`${REAL_ROUTES.has(id) ? 'routes' : 'loops'}/${id}.json has id "${file.id}": the file name must be the loop id`);
      EXTRAS.set(id, { towns: t, works: w?.works, sideRoads: sr?.roads, sideRings: sr?.rings });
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

/** A real route's country, from its fetched file. */
export function routeCountry(id: string): string {
  const file = LOOPS.get(id);
  if (!file) throw new Error(`Real route "${id}" is not loaded yet`);
  return file.country ?? '';
}

/** A real route's region, from its fetched file. */
export function routeRegion(id: string): string {
  return LOOPS.get(id)?.region ?? '';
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
    name: shownName(id, file.name),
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
    ...(file.reverseSides ? { reverseSides: file.reverseSides } : {}),
    scenery: { ...file.scenery, ...(file.flora ? { trees: flora(file.flora) } : {}) },
    towns: file.towns.map((place) => {
      // A real route's towns have their OpenStreetMap houses (towns/<id>.json, buildings.mjs).
      const real = EXTRAS.get(id)?.towns?.towns.find((r) => r.name === place.name && r.part === place.part);
      if (!real) return townOnTrack(t.sections, place);
      return townOnTrack(t.sections, real, { osm: real.osm.all, front: real.front, back: real.back });
    }),
    track: t,
    ...(EXTRAS.get(id)?.works ? { works: EXTRAS.get(id)!.works } : {}),
    ...(EXTRAS.get(id)?.sideRoads ? { sideRoads: EXTRAS.get(id)!.sideRoads } : {}),
    ...(EXTRAS.get(id)?.sideRings?.length ? { sideRings: EXTRAS.get(id)!.sideRings } : {}),
    ...(file.roadside?.length ? { roadside: file.roadside } : {}),
    ...widthsOf(id),
  };
  DEFS.set(id, def);
  return def;
}
