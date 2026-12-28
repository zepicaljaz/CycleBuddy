// What the road pickers show on the right: one climb or one whole lap, with every part in its own
// fixed place, so nothing moves from road to road (styles.css, "The chosen road"):
//
//   where it is, name (up to two lines)     figures, one row
//   description
//   side profile                          | the road from above
//   colours, estimate; best time, way round, sources; a lap's climbs and a picture
//
// The same arrangement as the homepage's panel (ui/roadPanel.ts).
import { climbAscent, lapOrigin, REVERSE_SIDE_NAME, riddenClimbs, type Climb, type Route } from '../routes/route';
import type { Difficulty } from '../routes/types';
import { gradeColor } from '../ui/dom';
import { escapeHtml as esc, f0, f1, outlineSvg } from '../ui/roadPanel';
import { formatDuration } from '../util/math';
import { climbShape, lapShape, RIDE_GRADE_KEY, rideRoad, roadProfileSvg, type RoadShape } from './roadProfile';

export const DIFFICULTY_LABEL: Record<Difficulty, string> = { flat: 'Flat', hilly: 'Hilly', medium: 'Medium mountain', mountain: 'Mountain', epic: 'Epic' };

export interface BestTime { timeSec: number; wkg: number }

/** One road for the panel. `route` null: its file is still being fetched, so only the index figures show. */
export interface RoadDetail {
  id: string;
  /** A climb alone, or the whole lap. Known before the file is here, so the panel does not change shape. */
  kind: 'climb' | 'lap';
  name: string;
  /** Where it is and what type it is: "Isère, France · Mountain". */
  where: string;
  line: string;
  lengthM: number;
  gainM: number;
  route: Route | null;
  /** The climb to show (`kind` climb, once the file is here). */
  climb?: Climb;
  reverse?: boolean;
  hairpins?: number;
  /** Your estimated time, with its label. `time` is empty until it is known. */
  estimate?: { label: string; time: string };
  /** Your best time on a climb. */
  best?(climb: Climb): BestTime | undefined;
  sources?: string[];
  /** A still of the loop, as the game draws it. */
  picture?: string;
  /** What the figures and the estimate mean, text. */
  note?: string;
  /** Controls on a lap, HTML ("Ride in reverse"); a climb has none. */
  controls?: string;
}

const NONE = '–';
const unit = (value: string, u: string) => `${value}<small> ${u}</small>`;

/** The shapes are worked out once per road and way round, not at every redraw. */
const shapes = new WeakMap<Route, Map<string, RoadShape>>();
function shapeOf(d: RoadDetail): RoadShape | null {
  if (!d.route || (d.kind === 'climb' && !d.climb)) return null;
  let known = shapes.get(d.route);
  if (!known) shapes.set(d.route, (known = new Map()));
  const key = d.climb ? `climb ${d.climb.id}` : d.reverse ? 'back' : 'lap';
  let shape = known.get(key);
  if (!shape) known.set(key, (shape = d.climb ? climbShape(d.route, d.climb) : lapShape(d.route, !!d.reverse)));
  return shape;
}

/** One row, always the same places for a climb and for a lap. A figure that is not known yet, or that a road does not have, is a dash. */
function figures(d: RoadDetail, shape: RoadShape | null): [string, string][] {
  const all: [string, string][] = [['Length', unit(f1(d.lengthM / 1000), 'km')], ['Climbing', unit(f0(d.gainM), 'm')]];
  const highest = shape ? unit(f0(Math.max(...shape.heights)), 'm') : NONE;
  if (d.kind === 'climb') {
    all.push(
      ['Average', d.climb ? unit(f1(d.climb.avgGrade * 100), '%') : NONE],
      ['Steepest', d.climb ? unit(f1(d.climb.maxGrade * 100), '%') : NONE],
      ['Hairpins', d.hairpins ? String(d.hairpins) : NONE],
      ['Summit', highest],
    );
  } else {
    const climbs = d.route ? riddenClimbs(d.route, !!d.reverse) : [];
    all.push(
      ['Climbs', climbs.length ? String(climbs.length) : NONE],
      ['Steepest', climbs.length ? unit(f1(Math.max(...climbs.map((c) => c.maxGrade)) * 100), '%') : NONE],
      ['Highest', highest],
    );
  }
  if (d.estimate) all.push([d.estimate.label, d.estimate.time || NONE]);
  return all;
}

/** Up to this many climbs stand in one table beside the picture. More go in two, over the picture's place too (Wall Lanes has ten). */
const ONE_TABLE = 5;

/** A lap's climbs, in the order they are ridden, and the picture of the loop. */
function climbsBlock(d: RoadDetail): string {
  const picture = d.picture ? `<img class="rd-picture" src="${esc(d.picture)}" alt="" width="400" height="225" decoding="async" />` : '';
  if (!d.route) return `<div class="rd-more"><p class="rd-none"></p>${picture}</div>`;
  const route = d.route;
  const reverse = !!d.reverse;
  const rows = riddenClimbs(route, reverse);
  if (!rows.length) return `<div class="rd-more"><p class="rd-none">No named climbs on this one.</p>${picture}</div>`;
  const origin = lapOrigin(route, reverse ? -1 : 1);
  const at = (c: Climb) => f1(((((reverse ? origin - c.start : c.start - origin) % route.length) + route.length) % route.length) / 1000);
  const best = (c: Climb) => {
    const time = d.best?.(c);
    return time ? `<b>${formatDuration(time.timeSec)}</b>` : NONE;
  };
  const head = ['Climb', 'At km', 'Length', 'Climbing', 'Average', 'Steepest', 'Your best'].map((label) => `<th scope="col">${label}</th>`).join('');
  // The reverse sides without saying so in every row: the heading does.
  const caption = reverse ? 'Climbs on the way, their reverse sides' : 'Climbs on the way';
  const table = (part: Climb[], title: string) => `<table class="rd-climbs"><caption>${title}</caption><thead><tr>${head}</tr></thead><tbody>${part
    .map((c) => `<tr><th scope="row">${esc(c.name.replace(REVERSE_SIDE_NAME, ''))}</th><td>${at(c)}</td><td>${f1(c.length / 1000)} km</td><td>${f0(climbAscent(route, c))} m</td><td>${f1(c.avgGrade * 100)} %</td><td>${f0(c.maxGrade * 100)} %</td><td>${best(c)}</td></tr>`)
    .join('')}</tbody></table>`;
  if (rows.length <= ONE_TABLE) return `<div class="rd-more">${table(rows, caption)}${picture}</div>`;
  const half = Math.ceil(rows.length / 2);
  return `<div class="rd-more two">${table(rows.slice(0, half), caption)}${table(rows.slice(half), '&nbsp;')}</div>`;
}

const WAITING = '<p class="rp-wait">Loading the road…</p>';
const KEY = `<ul class="rd-key" aria-label="Gradient colours">${RIDE_GRADE_KEY.map((k) => `<li><span style="background:${gradeColor(k.at)}"></span>${k.label}</li>`).join('')}</ul>`;

function mapCaption(d: RoadDetail, shape: RoadShape | null): string {
  if (d.kind === 'climb') return 'Foot to summit';
  if (!shape) return '';
  const o = shape.outline;
  // As the drawing decides it (`outlineSvg`): both ends in one place is a loop.
  return Math.hypot(o[o.length - 2] - o[0], o[o.length - 1] - o[1]) < 30 ? 'The whole loop' : 'Start to finish';
}

/** The panel's HTML, its profile drawn `w` × `h`. */
export function roadDetailHtml(d: RoadDetail, w: number, h: number): string {
  const shape = shapeOf(d);
  const best = d.climb ? d.best?.(d.climb) : undefined;
  const yours = d.kind === 'climb' ? `<p class="rd-best">Your best <b>${best ? formatDuration(best.timeSec) : NONE}</b>${best ? ` ${best.wkg.toFixed(2)} W/kg` : ''}</p>` : '';
  const note = d.note ? `<p class="rd-note">${esc(d.note)}</p>` : '';
  const credits = d.sources?.length ? `<p class="rd-credits"><b>Profile rebuilt from</b> ${d.sources.map(esc).join(', ')}</p>` : '';
  return `
    <div class="rd rd-${d.kind}">
      <header class="rd-head">
        <div class="rd-title"><p class="rd-where">${esc(d.where)}</p><h3 class="rd-name">${esc(d.name)}</h3></div>
        <dl class="rd-figures">${figures(d, shape).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
      </header>
      <p class="rd-line">${esc(d.line)}</p>
      <figure class="rd-frame rp-profile">
        <figcaption><span>Profile</span><span class="readout" aria-live="off"><span data-readout-km>km 0.0</span><span data-readout-value></span></span></figcaption>
        <div class="rp-body">${shape ? roadProfileSvg(shape, w, h) : WAITING}</div>
      </figure>
      <figure class="rd-frame rd-map">
        <figcaption><span>From above</span><span>${mapCaption(d, shape)}</span></figcaption>
        <div class="rp-body">${shape ? outlineSvg(shape.outline, 'road-outline', `${d.name} from above`) : WAITING}</div>
      </figure>
      <div class="rd-under">
        ${d.kind === 'lap' ? `<div class="rd-row">${KEY}${d.controls ?? ''}${note}</div>${climbsBlock(d)}` : `<div class="rd-row">${KEY}${note}</div><div class="rd-row">${yours}${credits}</div>`}
      </div>
    </div>`;
}

/** The menus draw at 30 fps; the rider dot moves no faster. */
const DOT_FRAME_MS = 32;

export function rideDetail(panel: HTMLElement, d: RoadDetail): () => void {
  const shape = shapeOf(d);
  return shape ? rideRoad(panel, shape, DOT_FRAME_MS) : () => {};
}
