import { climbAlong } from '../routes/route';

/** A named climb, only the fields the lap bar needs. */
export interface BarClimb {
  name: string;
  start: number;
  end: number;
  length: number;
  startElevation: number;
  summitElevation: number;
  /** A reverse side: ridden against the lap, from `start` down the metres to `end`. */
  reverse?: boolean;
}

export interface RideBar {
  title: string;
  /** 0–1. Grows as the rider travels, in whichever direction they face. */
  frac: number;
  detail: string;
}

export function wrapMetres(s: number, length: number): number {
  return ((s % length) + length) % length;
}

/** Metres to ride in `direction` before `target` is reached. */
export function distanceAhead(s: number, target: number, length: number, direction: 1 | -1): number {
  const from = wrapMetres(s, length);
  const to = wrapMetres(target, length);
  const raw = direction < 0 ? from - to : to - from;
  return ((raw % length) + length) % length;
}

/**
 * The climb the rider is on, or about to start: from 500 m before its start to its summit. Pass
 * the climbs of the way the rider faces (`climbsFor`): forward the road's climbs, backwards their
 * reverse sides.
 */
export function climbAhead<C extends BarClimb>(climbs: C[], s: number, length: number): C | null {
  for (const c of climbs) {
    const along = climbAlong(c, s, length);
    if (along >= -500 && along <= c.length) return c;
  }
  return null;
}

/** What the climb banner shows. A hill climb may run against the route (end before start). */
export interface ClimbProgress {
  /** 0 at the foot, 1 at the summit. */
  frac: number;
  /** Metres to the foot, 0 once on the climb. */
  startsIn: number;
  kmToSummit: number;
  /** Uphill metres still to ride, dips not taken off: it holds on a descent and never rises. */
  mToClimb: number;
}

/** Uphill metres over the next `metres` from `s` in `direction` (`Route.ascentOver`). */
export type AscentOver = (s: number, metres: number, direction: 1 | -1) => number;

/**
 * Where the rider is on a climb. On a lap, pass `lapLength` so a climb across the start line
 * reads right; a hill climb's `s` runs on unwrapped, and may run against the route (end before start).
 */
export function climbProgress(climb: BarClimb, s: number, ascentOver: AscentOver, lapLength?: number): ClimbProgress {
  const direction = climb.reverse || (!lapLength && climb.end < climb.start) ? -1 : 1;
  const along = lapLength ? climbAlong(climb, s, lapLength) : (s - climb.start) * direction;
  const ridden = Math.max(0, along);
  const left = Math.max(0, climb.length - ridden);
  return {
    frac: Math.max(0, Math.min(1, along / climb.length)),
    startsIn: Math.round(Math.max(0, -along)),
    kmToSummit: left / 1000,
    mToClimb: Math.round(ascentOver(climb.start + ridden * direction, left, direction)),
  };
}

/**
 * The top-of-screen bar. Forward, it is the lap from kilometre 0 (or `origin`) and the next climb start.
 * Turned around, the marker still moves to the right, and the climbs are the reverse sides
 * now ahead: pass the climbs of the way the rider faces (`climbsFor`).
 */
export function rideBar(args: {
  s: number;
  length: number;
  direction: 1 | -1;
  name: string;
  lap: number;
  climbs: BarClimb[];
  ascentOver: AscentOver;
  /** Where the lap starts this way round (`lapOrigin`); 0, the start line, unless that is partway up a climb. */
  origin?: number;
}): RideBar {
  const s = wrapMetres(args.s, args.length);
  const climb = climbAhead(args.climbs, s, args.length);
  if (climb) {
    const at = climbProgress(climb, s, args.ascentOver, args.length);
    return {
      title: at.startsIn > 0 ? `${climb.name} starts in ${at.startsIn} m` : climb.name,
      frac: at.frac,
      detail: `${at.kmToSummit.toFixed(1)} km to summit · ${at.mToClimb} m to climb`,
    };
  }
  const next = nearest(args.climbs, (c) => distanceAhead(s, c.start, args.length, args.direction));
  const origin = args.origin ?? 0;
  let toFinish = distanceAhead(s, origin, args.length, args.direction);
  if (toFinish < 1) toFinish = args.length;
  return {
    title: `${args.name} · Lap ${args.lap}`,
    frac: (args.length - toFinish) / args.length,
    detail: next
      ? `Next climb: ${next.climb.name} in ${(next.distance / 1000).toFixed(1)} km`
      : `${(toFinish / 1000).toFixed(1)} km to lap finish`,
  };
}

function nearest(climbs: BarClimb[], distanceOf: (c: BarClimb) => number): { climb: BarClimb; distance: number } | null {
  let best: { climb: BarClimb; distance: number } | null = null;
  for (const climb of climbs) {
    const distance = distanceOf(climb);
    if (!best || distance < best.distance) best = { climb, distance };
  }
  return best;
}
