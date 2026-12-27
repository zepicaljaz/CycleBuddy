import type { Route } from '../route';

/**
 * The countryside objects OpenStreetMap maps beside a real road (scripts/real-track/objects.mjs →
 * objects/<id>.json): power lines with their towers, railways, wind turbines, ski lifts, vineyards,
 * farmland, hayracks and the speed limits on the road itself. In the road's own frame (x east, z south).
 * A real road gets these and nothing invented: no file, or an empty list, means none.
 * Rules: docs/WORLD_OBJECTS.md → "Real roads".
 */
/** `tricable`: a gondola on three ropes (3S): big cabins that circulate, a few very tall towers. */
export type LiftKind = 'cable' | 'tricable' | 'gondola' | 'chair' | 'drag';

export interface RealObjects {
  id: string;
  source: string;
  country: string | null;
  /** Each line's lattice towers in order; kv the highest voltage (null where untagged). */
  powerLines: { osm: number; kv: number | null; towers: [number, number][]; nearest: number }[];
  /** Medium-voltage lines on poles, picked for a road: each pole's x, z and 1 for a steel mast. */
  poleLines?: { osm: number; kv: number; poles: [number, number, number][] }[];
  /** Running lines; each point's flag: 0 on the ground, 1 on a bridge, 2 in a tunnel. */
  railways: { osm: number; kind: string; name: string | null; electrified: string | null; nearest: number; length: number; points: [number, number, number][] }[];
  turbines: { osm: number; x: number; z: number; height: number | null; nearest: number }[];
  /** Ski lifts: each line's two ends and the pylons mapped between them. */
  lifts?: { osm: number; kind: LiftKind; name: string | null; seats: number | null; points: [number, number][]; nearest: number }[];
  /** Mapped lift station buildings: centre, long side, short side, long side's angle from +x toward +z. */
  liftStations?: { osm: number; name: string | null; x: number; z: number; length: number; width: number; angle: number; nearest: number }[];
  vineyards: { osm: number; nearest: number; ring: [number, number][] }[];
  farmland: { osm: number; crop: string | null; nearest: number; ring: [number, number][] }[];
  /** Outline box: centre, long side, short side, long side's angle from +x toward +z. */
  hayracks: { osm: number; x: number; z: number; length: number; width: number; angle: number; nearest: number }[];
  /** Mapped maxspeed of ways along the ridden road: value in `unit`, the way's line. */
  speed: { osm: number; value: number; unit: 'kmh' | 'mph'; implicit?: boolean; line: [number, number][] }[];
}

const FILES = import.meta.glob<{ default: RealObjects }>('./objects/*.json');
const loaded = new Map<string, RealObjects | null>();

const idOf = (path: string) => path.slice(path.lastIndexOf('/') + 1, -'.json'.length);

/** Real roads that have an objects file. */
export const REAL_OBJECT_ROADS: readonly string[] = Object.keys(FILES).map(idOf);

/**
 * Loads a real road's objects (a few kB) before its world is built. Generated worlds and roads
 * without a file resolve at once. Never rejects.
 */
export async function loadRealObjects(route: Route): Promise<void> {
  const id = route.def.id;
  if (loaded.has(id)) return;
  const file = Object.entries(FILES).find(([p]) => idOf(p) === id);
  if (!file) {
    loaded.set(id, null);
    return;
  }
  try {
    loaded.set(id, (await file[1]()).default);
  } catch {
    loaded.set(id, null);
  }
}

/** A real road's objects once loaded, or null (generated worlds, not loaded, none mapped). */
export function realObjectsOf(id: string): RealObjects | null {
  return loaded.get(id) ?? null;
}

/** Is this a real road with mapped objects (loaded or not)? Its world then gets nothing invented. */
export function hasRealObjects(id: string): boolean {
  return REAL_OBJECT_ROADS.includes(id);
}
