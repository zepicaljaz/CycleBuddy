// What the road pickers show on the right (ui/roadPanel.ts): a climb or a whole lap, measured on
// the road as the game rides it, so the profile, the figures and the ride agree.
import { lapOrigin, REVERSE_SIDE_NAME, riddenClimbs, type Climb, type Route } from '../routes/route';
import type { Difficulty } from '../routes/types';
import {
  climbProfileSvg, escapeHtml as esc, f0, f1, rideClimb, rideRoute, roadPanel, routeProfileSvg, type ClimbShape, type RouteShape,
} from '../ui/roadPanel';

export const DIFFICULTY_LABEL: Record<Difficulty, string> = { flat: 'Flat', hilly: 'Hilly', medium: 'Medium mountain', mountain: 'Mountain', epic: 'Epic' };

/** A stretch of a route: metres along it, `end` smaller than `start` when it is ridden against the lap. */
interface Stretch { start: number; end: number }

/**
 * The road from above between two marks: x, y pairs evenly spaced along it, fitted in a
 * 1000 × 1000 box, north up (as scripts/site-roads.mjs does for the homepage).
 */
export function roadOutline(route: Route, { start, end }: Stretch, count: number): number[] {
  const xs: number[] = [];
  const zs: number[] = [];
  for (let k = 0; k <= count; k++) {
    const p = route.sample(route.wrap(start + ((end - start) * k) / count));
    xs.push(p.x);
    zs.push(p.z);
  }
  const minX = Math.min(...xs);
  const minZ = Math.min(...zs);
  const width = Math.max(...xs) - minX;
  const depth = Math.max(...zs) - minZ;
  const span = Math.max(width, depth) || 1;
  const out: number[] = [];
  for (let k = 0; k <= count; k++) {
    out.push(Math.round(((xs[k] - minX + (span - width) / 2) / span) * 1000), Math.round(((zs[k] - minZ + (span - depth) / 2) / span) * 1000));
  }
  return out;
}

/** A climb's profile: the average gradient of each kilometre of the road from its start line to its top. */
export function climbShape(route: Route, climb: Climb): ClimbShape {
  const dir = climb.end < climb.start ? -1 : 1;
  const height = (m: number) => route.elevationAt(route.wrap(climb.start + dir * Math.min(m, climb.length)));
  // A last piece of a few metres would be a sliver with no gradient to speak of: it joins the km before it.
  const kms = Math.max(1, Math.ceil((climb.length - 50) / 1000));
  const kmGrades: number[] = [];
  for (let k = 0; k < kms; k++) {
    const to = k === kms - 1 ? climb.length : (k + 1) * 1000;
    kmGrades.push(Math.round(((height(to) - height(k * 1000)) / (to - k * 1000)) * 1000) / 10);
  }
  return {
    name: climb.name,
    lengthKm: climb.length / 1000,
    gain: climb.gain,
    avgGrade: climb.avgGrade * 100,
    startElevation: Math.round(height(0)),
    summitElevation: Math.round(height(climb.length)),
    kmGrades,
    lastKmLength: climb.length / 1000 - (kms - 1),
    // A point every 60 m or so, so the hairpins show.
    outline: roadOutline(route, { start: climb.start, end: climb.start + dir * climb.length }, Math.max(140, Math.round(climb.length / 60))),
  };
}

/** A whole lap, ridden this way round, from where that lap starts (`lapOrigin`). */
export function lapShape(route: Route, reverse: boolean): RouteShape {
  const dir = reverse ? -1 : 1;
  const origin = lapOrigin(route, dir);
  const L = route.length;
  const n = 220;
  const profile = Array.from({ length: n + 1 }, (_, k) => Math.round(route.elevationAt(route.wrap(origin + (dir * L * k) / n))));
  const climbs = riddenClimbs(route, reverse).map((c) => {
    // The lap's start is never partway up a climb, so a climb's foot is always ahead of it.
    const from = (((dir * (c.start - origin)) % L) + L) % L;
    // Ridden in reverse every climb is a reverse side: the profile has room for the pass's name only.
    return { name: c.name.replace(REVERSE_SIDE_NAME, ''), from: from / L, to: Math.min(1, (from + c.length) / L) };
  });
  return {
    name: route.def.name,
    lengthKm: L / 1000,
    profile,
    climbs,
    outline: roadOutline(route, { start: origin, end: origin + dir * L }, Math.max(160, Math.min(600, Math.round(L / 120)))),
  };
}

/** One road for the panel. `route` null: its file is still being fetched, so only the index figures show. */
export interface RoadDetail {
  id: string;
  name: string;
  /** Where it is and what type it is: "Isère, France · Mountain". */
  where: string;
  line: string;
  lengthM: number;
  gainM: number;
  route: Route | null;
  /** Show this climb alone. Without it the whole lap is shown. */
  climb?: Climb;
  reverse?: boolean;
  hairpins?: number;
  /** Your estimated time, with its label. */
  estimate?: { label: string; time: string };
  sources?: string[];
  /** A still of the loop, as the game draws it. */
  picture?: string;
  /** Your best time and the like, HTML, on the line under the profile. */
  note?: string;
  /** Controls on the same line, HTML ("Ride in reverse"). */
  controls?: string;
}

const unit = (value: string, u: string) => `${value}<small> ${u}</small>`;

/** The shapes are worked out once per road and way round, not at every redraw. */
const shapes = new WeakMap<Route, Map<string, ClimbShape | RouteShape>>();
function shapeOf(d: RoadDetail): ClimbShape | RouteShape | null {
  if (!d.route) return null;
  let known = shapes.get(d.route);
  if (!known) shapes.set(d.route, (known = new Map()));
  const key = d.climb ? `climb ${d.climb.id}` : d.reverse ? 'back' : 'lap';
  let shape = known.get(key);
  if (!shape) known.set(key, (shape = d.climb ? climbShape(d.route, d.climb) : lapShape(d.route, !!d.reverse)));
  return shape;
}

const isClimb = (shape: ClimbShape | RouteShape): shape is ClimbShape => 'kmGrades' in shape;

/** More climbs than this go in two tables side by side, so the panel needs no scrolling (Wall Lanes has ten). */
const ONE_TABLE = 3;

/** The lap's climbs, in the order they are ridden: one table, or two halves. */
function climbTables(route: Route, reverse: boolean): string[] {
  const rows = riddenClimbs(route, reverse);
  if (!rows.length) return [];
  const origin = lapOrigin(route, reverse ? -1 : 1);
  const at = (c: Climb) => {
    const m = (((reverse ? origin - c.start : c.start - origin) % route.length) + route.length) % route.length;
    return f1(m / 1000);
  };
  const half = rows.length > ONE_TABLE ? Math.ceil(rows.length / 2) : rows.length;
  // The reverse sides without saying so in every row: the heading does.
  const caption = reverse ? 'Climbs on the way, their reverse sides' : 'Climbs on the way';
  const table = (part: Climb[], first: boolean) => `<table class="rd-climbs"><caption>${first ? caption : '&nbsp;'}</caption><thead><tr><th scope="col">Climb</th><th scope="col">At km</th><th scope="col">Length</th><th scope="col">Climbing</th><th scope="col">Average</th><th scope="col">Steepest</th></tr></thead><tbody>${part
    .map((c) => `<tr><th scope="row">${esc(c.name.replace(REVERSE_SIDE_NAME, ''))}</th><td>${at(c)}</td><td>${f1(c.length / 1000)} km</td><td>${f0(c.gain)} m</td><td>${f1(c.avgGrade * 100)} %</td><td>${f0(c.maxGrade * 100)} %</td></tr>`)
    .join('')}</tbody></table>`;
  return half < rows.length ? [table(rows.slice(0, half), true), table(rows.slice(half), false)] : [table(rows, true)];
}

/** The panel's HTML, its profile drawn `w` × `h`. */
export function roadDetailHtml(d: RoadDetail, w: number, h: number): string {
  const shape = shapeOf(d);
  const figures: [string, string][] = [
    ['Length', unit(f1(d.lengthM / 1000), 'km')],
    ['Climbing', unit(f0(d.gainM), 'm')],
  ];
  if (d.climb) {
    figures.push(['Average', unit(f1(d.climb.avgGrade * 100), '%')], ['Steepest', unit(f1(d.climb.maxGrade * 100), '%')]);
    if (d.hairpins) figures.push(['Hairpins', String(d.hairpins)]);
    if (shape && isClimb(shape)) figures.push(['Summit', unit(f0(shape.summitElevation), 'm')]);
  } else if (shape && !isClimb(shape)) {
    figures.push(['Climbs', String(shape.climbs.length || '–')], ['Highest', unit(f0(Math.max(...shape.profile)), 'm')]);
  }
  if (d.estimate) figures.push([d.estimate.label, d.estimate.time]);
  const tables = d.route && !d.climb ? climbTables(d.route, !!d.reverse) : [];
  // The still stands beside one table; two tables take the whole width.
  const picture = d.picture && tables.length < 2 ? `<img class="rd-picture" src="${esc(d.picture)}" alt="" width="400" height="225" decoding="async" />` : '';
  const side = tables.length || picture
    ? `<div class="rd-more${tables.length > 1 ? ' two' : picture ? ' pictured' : ''}">${tables.join('') || '<p class="rd-flat">No named climbs on this one.</p>'}${picture}</div>`
    : '';
  const loop = shape && !isClimb(shape);
  return roadPanel({
    where: esc(d.where),
    name: d.name,
    figures,
    line: d.line,
    profile: shape ? (isClimb(shape) ? climbProfileSvg(shape, w, h) : routeProfileSvg(shape, w, h)) : '',
    outline: shape?.outline ?? [],
    mapLabel: `${d.name} from above`,
    mapCaption: loop ? 'The whole loop' : 'Foot to summit',
    foot: [
      d.note ? `<p class="rd-note">${d.note}</p>` : '',
      d.controls ?? '',
      d.sources?.length ? `<p class="cd-sources"><b>Profile rebuilt from</b> ${d.sources.map(esc).join(', ')}</p>` : '',
    ].join(''),
    more: side,
  });
}

/** The menus draw at 30 fps; the rider dot moves no faster. */
const DOT_FRAME_MS = 32;

export function rideDetail(panel: HTMLElement, d: RoadDetail): () => void {
  const shape = shapeOf(d);
  if (!shape) return () => {};
  return isClimb(shape) ? rideClimb(panel, shape, DOT_FRAME_MS) : rideRoute(panel, shape, DOT_FRAME_MS);
}
