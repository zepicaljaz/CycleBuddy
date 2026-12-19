import { BRAKE_DECEL, GRAVITY } from '../physics/cycling';
import { ROUTE_DS, type Route } from './route';

/**
 * Corner braking. Everyone, the player included, slows for hairpins and tight bends on their own, as
 * in Rouvy and RGT: a descent is no longer ridden flat out from top to bottom, and the power to get
 * back up to speed out of each bend is where a stronger rider gains.
 *
 * The bend radius comes from the road's own direction (`Route.tx/tz`, every ROUTE_DS metres). The speed
 * through it is what a rider's grip allows, v = sqrt(grip * radius), on the rider's line, which is wider
 * than the centre line. A tight bend is ridden at 0.6 g; a wide, smooth one at up to 0.9 g, because a
 * rider has the whole road and leans in. An S-bend is ridden straighter than its two curves, so a
 * medium curve with a curve the other way close by counts as wider. Ahead of each bend a rider eases in
 * at CORNER_DECEL, the game's brake. Worked out once per route and riding direction into a
 * speed table, so a lookup per rider per step is one array read.
 */

/** Sideways grip a rider uses in a tight bend (m/s²): about 0.6 g, a 31° lean. */
export const CORNER_GRIP_TIGHT = 0.6 * GRAVITY;
/** Grip in a wide, smooth bend (m/s²): about 0.9 g. Between the two radii below it rises in a straight line. */
export const CORNER_GRIP_WIDE = 0.9 * GRAVITY;
/** At or under this radius (m) a bend is ridden at the tight grip. */
const TIGHT_RADIUS_M = 12;
/** At or over this radius (m) a bend is ridden at the wide grip. */
const WIDE_RADIUS_M = 45;
/**
 * Braking ahead of a bend (m/s²): the game's own brake. 2.2 was tried and dropped: the braking then starts
 * further back, and the road under 60 km/h grows by as much as the looser bends took off (measured on
 * Alpine: 20.5 % of the road before, 20.5 % with 2.2, 17.9 % with 2.8).
 */
export const CORNER_DECEL = BRAKE_DECEL;
/**
 * A rider this much (m/s) over the speed a bend allows is left alone: a cut of under 2 km/h is not worth
 * braking for, and the Brake light stays dark.
 */
export const CORNER_SLACK = 0.5;
/** S-bends: a curve the other way, at least this strong (rad over SPAN_M, about an 80 m radius), within this reach (m) either side (two 25 m curves have their middles about 40 m apart). */
const S_OPPOSITE_RAD = 0.15;
const S_REACH_M = 40;
/** An S-bend's curves count as this much wider, fully from S_FULL_M and not at all at S_FROM_M or under, so a chicane or a hairpin pair keeps its speed. */
const S_FACTOR = 1.5;
const S_FROM_M = 12;
const S_FULL_M = 25;
/** A rider's line through a bend (outside, apex, outside) is about this much wider than the centre line (m). */
export const CORNER_LINE_M = 3;
/** The road's heading change is measured over this length (m), so a few centimetres of noise in the line is no bend. */
const SPAN_M = 12;
/** Tightest radius used (m). A turnaround at the top of a road is not ridden slower than this allows. */
const MIN_RADIUS_M = 5;
/** Faster than this (m/s) a bend sets no limit. */
const NO_LIMIT = 30;
/** Races: no corner braking this close to the start or the finish line (m), as in Rouvy. */
export const CORNER_FREE_ENDS_M = 500;

interface CornerTable {
  /** Allowed speed per sample when riding with increasing s. */
  forward: Float32Array;
  /** Allowed speed per sample when riding against it. */
  backward: Float32Array;
}

const tables = new WeakMap<Route, CornerTable>();

/** Sideways grip (m/s²) a rider uses in a bend of this radius: tight at a hairpin, more the wider it is. */
export function cornerGrip(radiusM: number): number {
  const t = Math.min(1, Math.max(0, (radiusM - TIGHT_RADIUS_M) / (WIDE_RADIUS_M - TIGHT_RADIUS_M)));
  return CORNER_GRIP_TIGHT + (CORNER_GRIP_WIDE - CORNER_GRIP_TIGHT) * t;
}

/** Speed (m/s) a bend of this radius allows on the rider's line. */
export function cornerSpeed(radiusM: number): number {
  const r = Math.max(MIN_RADIUS_M, radiusM);
  return Math.sqrt(cornerGrip(r) * (r + CORNER_LINE_M));
}

/** How much wider an S-bend's curve is ridden than its centre line (1 = not at all), from the curve's own radius. */
export function sBendFactor(radiusM: number): number {
  const t = Math.min(1, Math.max(0, (radiusM - S_FROM_M) / (S_FULL_M - S_FROM_M)));
  return 1 + (S_FACTOR - 1) * t;
}

function buildTable(route: Route): CornerTable {
  const n = route.count;
  const half = Math.max(1, Math.round(SPAN_M / ROUTE_DS / 2));
  // A route whose ends do not meet is not wrapped: the seam is no bend.
  const closed = Math.hypot(route.x[0] - route.x[n - 1], route.z[0] - route.z[n - 1]) < 4 * ROUTE_DS;
  const at = (i: number) => (closed ? ((i % n) + n) % n : Math.min(n - 1, Math.max(0, i)));
  const bend = new Float32Array(n);
  // The heading change over SPAN_M at every sample, signed (left or right), and the length it was taken over.
  const signed = new Float32Array(n);
  const spans = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = at(i - half);
    const b = at(i + half);
    const span = (b - a + (closed && b < a ? n : 0)) * ROUTE_DS;
    if (span <= 0) continue;
    const cross = route.tx[a] * route.tz[b] - route.tz[a] * route.tx[b];
    const dot = route.tx[a] * route.tx[b] + route.tz[a] * route.tz[b];
    signed[i] = Math.atan2(cross, dot);
    spans[i] = span;
  }
  const reach = Math.round(S_REACH_M / ROUTE_DS);
  /** True when the road bends the other way, strongly, within S_REACH_M of sample i: an S. */
  const isS = (i: number): boolean => {
    const sign = Math.sign(signed[i]);
    for (let k = 1; k <= reach; k++) {
      if (signed[at(i + k)] * sign < -S_OPPOSITE_RAD || signed[at(i - k)] * sign < -S_OPPOSITE_RAD) return true;
    }
    return false;
  };
  for (let i = 0; i < n; i++) {
    const turn = Math.abs(signed[i]);
    if (spans[i] <= 0 || turn <= 1e-4) {
      bend[i] = Infinity;
      continue;
    }
    let radius = spans[i] / turn;
    if (radius > S_FROM_M && isS(i)) radius *= sBendFactor(radius);
    const v = cornerSpeed(radius);
    bend[i] = v < NO_LIMIT ? v : Infinity;
  }
  // Braking ahead of each bend: the allowed speed rises by sqrt(v² + 2·a·d) going back from it.
  // A closed loop is swept twice so a bend just past the seam reaches back over it.
  const ramp = 2 * CORNER_DECEL * ROUTE_DS;
  const sweep = (dir: 1 | -1): Float32Array => {
    const out = Float32Array.from(bend);
    const passes = closed ? 2 : 1;
    for (let p = 0; p < passes; p++) {
      for (let k = n - 1; k >= 0; k--) {
        // Riding forward, the bend ahead of sample i is at i + 1, so sweep down from the end.
        const i = dir > 0 ? k : n - 1 - k;
        const next = dir > 0 ? i + 1 : i - 1;
        if (!closed && (next < 0 || next >= n)) continue;
        const ahead = out[((next % n) + n) % n];
        if (ahead === Infinity) continue;
        const v = Math.sqrt(ahead * ahead + ramp);
        if (v < out[i]) out[i] = v;
      }
    }
    return out;
  };
  return { forward: sweep(1), backward: sweep(-1) };
}

/** The table for a route, built on first use. */
export function cornerTable(route: Route): CornerTable {
  let table = tables.get(route);
  if (!table) {
    table = buildTable(route);
    tables.set(route, table);
  }
  return table;
}

/** Fastest a rider at `s` riding in `dir` may go, braking for the bends ahead (m/s). Infinity on open road. */
export function cornerLimit(route: Route, s: number, dir: 1 | -1): number {
  const table = cornerTable(route);
  const list = dir > 0 ? table.forward : table.backward;
  const i = Math.floor(route.wrap(s) / ROUTE_DS) % route.count;
  return list[i];
}
