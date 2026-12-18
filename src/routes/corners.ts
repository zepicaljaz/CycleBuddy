import { BRAKE_DECEL, GRAVITY } from '../physics/cycling';
import { ROUTE_DS, type Route } from './route';

/**
 * Corner braking. Everyone, the player included, slows for hairpins and tight bends on their own, as
 * in Rouvy and RGT: a descent is no longer ridden flat out from top to bottom, and the power to get
 * back up to speed out of each bend is where a stronger rider gains.
 *
 * The bend radius comes from the road's own direction (`Route.tx/tz`, every ROUTE_DS metres). The speed
 * through it is what a rider's grip allows, v = sqrt(grip * radius), on the rider's line, which is wider
 * than the centre line. Ahead of each bend a rider brakes at BRAKE_DECEL, the game's own brake. Worked
 * out once per route and riding direction into a speed table, so a lookup per rider per step is one
 * array read.
 */

/** Sideways grip a rider uses in a bend (m/s²): about 0.6 g, a 31° lean. */
export const CORNER_GRIP = 0.6 * GRAVITY;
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

/** Speed (m/s) a bend of this radius allows on the rider's line. */
export function cornerSpeed(radiusM: number): number {
  return Math.sqrt(CORNER_GRIP * (Math.max(MIN_RADIUS_M, radiusM) + CORNER_LINE_M));
}

function buildTable(route: Route): CornerTable {
  const n = route.count;
  const half = Math.max(1, Math.round(SPAN_M / ROUTE_DS / 2));
  // A route whose ends do not meet is not wrapped: the seam is no bend.
  const closed = Math.hypot(route.x[0] - route.x[n - 1], route.z[0] - route.z[n - 1]) < 4 * ROUTE_DS;
  const at = (i: number) => (closed ? ((i % n) + n) % n : Math.min(n - 1, Math.max(0, i)));
  const bend = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = at(i - half);
    const b = at(i + half);
    const span = (b - a + (closed && b < a ? n : 0)) * ROUTE_DS;
    if (span <= 0) {
      bend[i] = Infinity;
      continue;
    }
    const cross = route.tx[a] * route.tz[b] - route.tz[a] * route.tx[b];
    const dot = route.tx[a] * route.tx[b] + route.tz[a] * route.tz[b];
    const turn = Math.abs(Math.atan2(cross, dot));
    const v = turn > 1e-4 ? cornerSpeed(span / turn) : Infinity;
    bend[i] = v < NO_LIMIT ? v : Infinity;
  }
  // Braking ahead of each bend: the allowed speed rises by sqrt(v² + 2·a·d) going back from it.
  // A closed loop is swept twice so a bend just past the seam reaches back over it.
  const reach = 2 * BRAKE_DECEL * ROUTE_DS;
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
        const v = Math.sqrt(ahead * ahead + reach);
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
