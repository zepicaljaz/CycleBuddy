import type { RouteDef } from '../routes/types';
import type { RideSample } from '../storage/types';
import { zoneAt } from '../training/workout';
import { gradeColor } from '../ui/dom';
import { PROFILE_FOOT, PROFILE_METRES } from '../ui/profileChart';

export interface PowerBin {
  /** Start of the block, in minutes. */
  minutes: number;
  /** Length of the block, in minutes. */
  windowMin: number;
  avgPower: number;
  zone: string;
  color: string;
}

/** Average power for each block of a ride, coloured from the rider's FTP. */
export function powerEvery(samples: RideSample[], ftp: number, windowSec: number): PowerBin[] {
  if (!samples.length) return [];
  const window = Math.max(1, windowSec);
  const bins = new Map<number, { sum: number; n: number }>();
  for (const sample of samples) {
    const index = Math.floor(Math.max(0, sample.t) / window);
    const bin = bins.get(index) ?? { sum: 0, n: 0 };
    bin.sum += Number.isFinite(sample.power) ? sample.power : 0;
    bin.n += 1;
    bins.set(index, bin);
  }
  const last = Math.max(...bins.keys());
  const windowMin = window / 60;
  const out: PowerBin[] = [];
  for (let i = 0; i <= last; i++) {
    const bin = bins.get(i);
    const avg = bin && bin.n > 0 ? bin.sum / bin.n : 0;
    const zone = ftp > 0 ? zoneAt(avg / ftp) : { name: 'Power', color: '#ff7f2a' };
    out.push({ minutes: i * windowMin, windowMin, avgPower: avg, zone: zone.name, color: zone.color });
  }
  return out;
}

/** Elevation along the distance that was actually ridden. */
export function riddenElevations(samples: RideSample[], maxPoints = 96): number[] {
  const points = samples.filter((sample) => Number.isFinite(sample.distance) && Number.isFinite(sample.altitude));
  if (points.length < 2) return [];
  const distance = points[points.length - 1].distance - points[0].distance;
  if (!(distance > 1)) return [];
  const step = Math.max(1, Math.ceil(points.length / maxPoints));
  const out: number[] = [];
  for (let i = 0; i < points.length; i += step) out.push(points[i].altitude);
  const last = points[points.length - 1].altitude;
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}

/** A light side profile from the route's gradients. Enough for a search thumbnail. */
export function routeElevations(def: Pick<RouteDef, 'startElevation' | 'sections'>, points = 40): number[] {
  const raw: number[] = [];
  let elev = def.startElevation;
  raw.push(elev);
  for (const section of def.sections) {
    const grades = section.grades.length ? section.grades : [0];
    const step = section.length / grades.length;
    for (const grade of grades) {
      elev += (grade / 100) * step;
      raw.push(elev);
    }
  }
  if (raw.length <= points) return raw;
  const out: number[] = [];
  for (let i = 0; i < points; i++) out.push(raw[Math.round((i / (points - 1)) * (raw.length - 1))]);
  return out;
}

export function elevationSvg(elevations: number[], width = 72, height = 28, className = 'route-sketch', stretch = false): string {
  if (elevations.length < 2) return '';
  const min = Math.min(...elevations);
  const max = Math.max(...elevations);
  const span = Math.max(8, max - min);
  const base = min - span * 0.08;
  const top = base + span * 1.16;
  const x = (i: number) => (i / (elevations.length - 1)) * width;
  const y = (value: number) => height - ((value - base) / (top - base)) * (height - 2) - 1;
  const line = elevations.map((value, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(value).toFixed(1)}`).join(' ');
  const fill = `${line} L${width.toFixed(1)},${height} L0,${height} Z`;
  const fit = stretch ? ' preserveAspectRatio="none"' : '';
  return `<svg class="${className}" viewBox="0 0 ${width} ${height}"${fit} aria-hidden="true"><path d="${fill}" fill="rgba(255,127,42,0.28)"/><path d="${line}" fill="none" stroke="#ff7f2a" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

/** A named climb on a route: where it sits along the lap and its own heights. */
export interface ProfileClimb {
  id: string;
  name: string;
  fromM: number;
  toM: number;
  /** Heights from the timed start to the top, evenly spaced. */
  elevations: number[];
}

/** The whole lap's side profile (heights evenly spaced) and where each named climb lies on it. */
export interface RouteProfile {
  lengthM: number;
  elevations: number[];
  climbs: ProfileClimb[];
}

/** The parts of a `Route` the profile needs, so this file never imports the (heavy) route builder. */
export interface ProfileSource {
  length: number;
  count: number;
  y: ArrayLike<number>;
  climbs: { id: string; name: string; start: number; end: number }[];
}

function heightsBetween(source: ProfileSource, fromM: number, toM: number, points: number): number[] {
  const last = source.count - 1;
  const step = source.length / source.count;
  const out: number[] = [];
  for (let i = 0; i < points; i++) {
    const metres = fromM + ((toM - fromM) * i) / Math.max(1, points - 1);
    const at = Math.max(0, Math.min(last, Math.round(metres / step)));
    out.push(source.y[at]);
  }
  return out;
}

export function routeProfile(source: ProfileSource, points = 160, climbPoints = 64): RouteProfile {
  if (!(source.length > 0) || source.count < 2) return { lengthM: 0, elevations: [], climbs: [] };
  return {
    lengthM: source.length,
    elevations: heightsBetween(source, 0, source.length, points),
    climbs: source.climbs
      .filter((climb) => climb.end > climb.start)
      .map((climb) => ({
        id: climb.id,
        name: climb.name,
        fromM: climb.start,
        toM: climb.end,
        elevations: heightsBetween(source, climb.start, climb.end, climbPoints),
      })),
  };
}

/**
 * A small side profile like the ones on the Free ride cards: grade colours on a fixed metre scale (the
 * chart is at least `metres` tall, as `profileScale` does), so a flat road looks flat and Stelvio looks like
 * Stelvio. A route uses the Free ride cards' scale; a climb a finer one, or a 150 m hill would be a strip.
 * With `spans` (metres along the road) the rest is dimmed and those stretches are traced in orange.
 */
export function thumbSvg(elevations: number[], lengthM: number, spans: { from: number; to: number }[] = [], metres = PROFILE_METRES, className = 'ac-thumb', width = 160, height = 44): string {
  if (elevations.length < 2 || !(lengthM > 0)) return '';
  const slices = elevations.length - 1;
  const run = lengthM / slices;
  const low = Math.min(...elevations);
  const span = Math.max(metres, (Math.max(...elevations) - low) * 1.04) / (1 - PROFILE_FOOT);
  const base = low - span * PROFILE_FOOT;
  const bar = spans.length ? 3 : 0;
  const plotH = height - bar - 3;
  const xOf = (i: number) => (i / slices) * width;
  const yOf = (value: number) => height - bar - 1.5 - ((value - base) / span) * plotH;
  const onClimb = (i: number) => spans.some((c) => (i + 0.5) * run >= c.from && (i + 0.5) * run <= c.to);
  const floor = height - bar;
  const fills = elevations
    .slice(0, -1)
    .map((value, i) => {
      const next = elevations[i + 1];
      const opacity = spans.length && !onClimb(i) ? 0.28 : 0.95;
      return `<path d="M${xOf(i).toFixed(1)},${floor} L${xOf(i).toFixed(1)},${yOf(value).toFixed(1)} L${xOf(i + 1).toFixed(1)},${yOf(next).toFixed(1)} L${xOf(i + 1).toFixed(1)},${floor} Z" fill="${gradeColor((next - value) / run)}" fill-opacity="${opacity}"/>`;
    })
    .join('');
  const line = elevations.map((value, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(value).toFixed(1)}`).join(' ');
  const traces = spans
    .map((c) => {
      const i0 = Math.max(0, Math.floor(c.from / run));
      const i1 = Math.min(slices, Math.ceil(c.to / run));
      if (i1 <= i0) return '';
      const d = elevations
        .slice(i0, i1 + 1)
        .map((value, k) => `${k === 0 ? 'M' : 'L'}${xOf(i0 + k).toFixed(1)},${yOf(value).toFixed(1)}`)
        .join(' ');
      return `<path d="${d}" fill="none" stroke="#ff7f2a" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round"/><rect x="${xOf(i0).toFixed(1)}" y="${floor}" width="${Math.max(2, xOf(i1) - xOf(i0)).toFixed(1)}" height="${bar}" fill="#ff7f2a"/>`;
    })
    .join('');
  return `<svg class="${className}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">${fills}<path d="${line}" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="1.1" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>${traces}</svg>`;
}

/**
 * Side profile of a road, each slice coloured by its gradient like the in-game road book.
 */
export function profileSvg(elevations: number[], lengthM: number, className = 'ac-profile-climb', width = 600, height = 120): string {
  if (elevations.length < 2 || !(lengthM > 0)) return '';
  const slices = elevations.length - 1;
  const run = lengthM / slices;
  const min = Math.min(...elevations);
  const max = Math.max(...elevations);
  const rise = Math.max(20, max - min);
  const base = min - rise * 0.06;
  const top = base + rise * 1.14;
  const xOf = (i: number) => (i / slices) * width;
  const yOf = (value: number) => height - ((value - base) / (top - base)) * (height - 2) - 1;
  const fills = elevations
    .slice(0, -1)
    .map((value, i) => {
      const x0 = xOf(i).toFixed(1);
      const x1 = xOf(i + 1).toFixed(1);
      const next = elevations[i + 1];
      return `<path d="M${x0},${yOf(value).toFixed(1)} L${x1},${yOf(next).toFixed(1)} L${x1},${height} L${x0},${height} Z" fill="${gradeColor((next - value) / run)}"/>`;
    })
    .join('');
  const line = elevations.map((value, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(value).toFixed(1)}`).join(' ');
  return `<svg class="${className}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="Side profile, ${Math.round(min)} to ${Math.round(max)} metres">${fills}<path d="${line}" fill="none" stroke="rgba(255,255,255,0.92)" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

/** Side profile of the ridden road, coloured by its gradient the same way the route profile is. */
export function gradeProfileSvg(samples: RideSample[], width = 420, height = 88, className = 'ridden-profile'): string {
  const points = samples
    .filter((sample) => Number.isFinite(sample.altitude) && Number.isFinite(sample.distance))
    .slice()
    .sort((a, b) => a.distance - b.distance || a.t - b.t);
  if (points.length < 2) return '';
  const start = points[0].distance;
  const span = points[points.length - 1].distance - start;
  if (!(span > 1)) return '';
  const slices = Math.min(72, Math.max(12, points.length - 1));
  const values = Array.from({ length: slices + 1 }, (_, i) => altitudeAtDistance(points, start + (span * i) / slices));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const rise = Math.max(8, max - min);
  const base = min - rise * 0.08;
  const top = base + rise * 1.16;
  const yOf = (value: number) => height - ((value - base) / (top - base)) * (height - 2) - 1;
  const xOf = (i: number) => (i / slices) * width;
  const run = span / slices;
  const fills = values
    .slice(0, -1)
    .map((value, i) => {
      const x0 = xOf(i).toFixed(1);
      const x1 = xOf(i + 1).toFixed(1);
      const y0 = yOf(value).toFixed(1);
      const y1 = yOf(values[i + 1]).toFixed(1);
      return `<path d="M${x0},${y0} L${x1},${y1} L${x1},${height} L${x0},${height} Z" fill="${gradeColor((values[i + 1] - value) / run)}"/>`;
    })
    .join('');
  const line = values.map((value, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(value).toFixed(1)}`).join(' ');
  return `<svg class="${className}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">${fills}<path d="${line}" fill="none" stroke="rgba(255,255,255,0.92)" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

function altitudeAtDistance(points: RideSample[], distance: number): number {
  if (distance <= points[0].distance) return points[0].altitude;
  const last = points[points.length - 1];
  if (distance >= last.distance) return last.altitude;
  for (let i = 1; i < points.length; i++) {
    const next = points[i];
    if (next.distance < distance) continue;
    const prev = points[i - 1];
    const span = next.distance - prev.distance;
    const mix = span > 0 ? (distance - prev.distance) / span : 0;
    return prev.altitude + (next.altitude - prev.altitude) * mix;
  }
  return last.altitude;
}

/** Bars use the same FTP scale as a training plan, so an easy hour stays low. */
export function powerBarsHtml(bins: PowerBin[], ftp: number, variant: 'wide' | 'compact' | 'tiny' = 'wide'): string {
  if (!bins.length) return '';
  const ceiling = ftp > 0 ? ftp * 1.75 : Math.max(...bins.map((bin) => bin.avgPower), 1);
  const bars = bins
    .map((bin) => {
      const height = Math.max(6, Math.min(100, (bin.avgPower / ceiling) * 100));
      const end = bin.minutes + bin.windowMin;
      const label = `${minute(bin.minutes)}–${minute(end)} min, ${Math.round(bin.avgPower)} W, ${bin.zone}`;
      return `<i style="height:${height.toFixed(0)}%;background:${bin.color}" title="${escapeAttr(label)}"></i>`;
    })
    .join('');
  const every = minute(bins[0].windowMin);
  return `<span class="power-bar ${variant}" aria-label="Power every ${every} minutes">${bars}</span>`;
}

function minute(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function escapeAttr(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}
