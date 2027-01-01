import type { ClimbEffort, RideSample, RideSummary } from '../storage/types';
import { zoneAt } from '../training/workout';
import { esc } from '../ui/dom';
import { sameClimbLength } from '../game/climbRecord';
import { formatDuration } from '../util/math';
import { CURVE_SECONDS, KEY_SECONDS, durationLabel, formBand, ftpTimeline, loadSeries, mergeCurves, powerData, rideLoad, ridesInRange, type PowerData } from './metrics';
import { formatMoving } from './model';
import { LEARNING_DAYS, glossary, weekLoads, zoneList } from './view';

/** What the window after a ride needs to tell the rider about it. */
export interface RideReportInput {
  summary: RideSummary;
  samples: RideSample[];
  /** Every saved ride, this one included when it was saved. */
  rides: RideSummary[];
  /** The climbs timed on this ride, in the order they were ridden. */
  climbs: ClimbEffort[];
  /** Every saved climb time. This ride's own are left out of the comparison. */
  efforts: ClimbEffort[];
  /** Best efforts of earlier rides by ride id. Null while they are still being read. */
  power: ReadonlyMap<string, PowerData> | null;
  ftp: number;
  weightKg: number;
  /** Average power on the road's climbs, when it has any. */
  climbPower: number | null;
  /** False for a practice ride or one too short to save: it does not count in the training numbers. */
  saved: boolean;
  /** Fitness and form belong to the Fitness tab, which can be locked. */
  fitness: boolean;
  now: Date;
}

/** A stretch of the ridden road: one bar of the power chart. */
export interface RoadPoint {
  km: number;
  sec: number;
  watts: number;
  altitude: number;
  /** Rise over run. */
  grade: number;
  heartRate: number;
  cadence: number;
  /** The climb ridden here, if any. */
  climb: string;
}

const MAX_BARS = 150;
/** Until there are this many earlier rides, nearly every effort would be "a new best". */
const RIDES_FOR_HEADLINE = 3;

/** The ride cut into even stretches of road, each with its average power. */
export function roadPoints(samples: RideSample[], climbs: ClimbEffort[] = []): RoadPoint[] {
  const points = samples.filter((s) => Number.isFinite(s.distance) && Number.isFinite(s.altitude));
  if (points.length < 10) return [];
  const from = points[0].distance;
  const length = points[points.length - 1].distance - from;
  if (!(length > 20)) return [];
  const count = Math.max(2, Math.min(MAX_BARS, Math.floor(points.length / 5)));
  const bins: RideSample[][] = Array.from({ length: count }, () => []);
  for (const s of points) bins[Math.max(0, Math.min(count - 1, Math.floor(((s.distance - from) / length) * count)))].push(s);
  const mean = (list: RideSample[], of: (s: RideSample) => number) => (list.length ? list.reduce((sum, s) => sum + of(s), 0) / list.length : 0);
  const out: RoadPoint[] = [];
  let last = bins.find((bin) => bin.length)!;
  bins.forEach((bin, i) => {
    // A fast stretch can be shorter than a second: it reads like the one before it.
    const list = bin.length ? bin : last;
    last = list;
    const at = from + ((i + 0.5) / count) * length;
    const climb = climbs.find((c) => c.startDistanceM != null && c.lengthM && at >= c.startDistanceM && at <= c.startDistanceM + c.lengthM);
    out.push({
      km: (at - from) / 1000,
      sec: list[0].t,
      watts: Math.max(0, mean(list, (s) => (Number.isFinite(s.power) ? s.power : 0))),
      altitude: mean(list, (s) => s.altitude),
      grade: mean(list, (s) => s.grade),
      heartRate: mean(list.filter((s) => s.heartRate > 0), (s) => s.heartRate),
      cadence: mean(list.filter((s) => s.cadence > 0), (s) => s.cadence),
      climb: climb?.climbName ?? '',
    });
  });
  return out;
}

export interface ClimbComparison {
  effort: ClimbEffort;
  /** Your best over this climb before this attempt. Null the first time. */
  before: number | null;
}

/** Each climb of the ride against your best before it: earlier rides, and earlier laps of this one. */
export function compareClimbs(climbs: ClimbEffort[], efforts: ClimbEffort[], rideId: string): ClimbComparison[] {
  const own = new Set(climbs.map((c) => c.id));
  return climbs.map((effort, i) => {
    const earlier = [...efforts.filter((e) => e.rideId !== rideId && !own.has(e.id)), ...climbs.slice(0, i)].filter(
      (e) => e.climbId === effort.climbId && e.timeSec > 0 && (!effort.lengthM || sameClimbLength(e.lengthM, effort.lengthM)),
    );
    return { effort, before: earlier.length ? Math.min(...earlier.map((e) => e.timeSec)) : null };
  });
}

export interface PowerComparison {
  sec: number;
  watts: number;
  /** Your best for this long in the twelve months before this ride. Null when there is none. */
  before: number | null;
}

/** The rides of the last twelve months this one is compared with. */
export function comparedRides(summary: RideSummary, rides: RideSummary[], now: Date): RideSummary[] {
  return ridesInRange(rides, '1y', now).filter((ride) => ride.id !== summary.id && ride.avgPower > 0);
}

export function comparePower(own: PowerData, past: RideSummary[], power: ReadonlyMap<string, PowerData>): PowerComparison[] {
  const curve = mergeCurves(past, power);
  return KEY_SECONDS.flatMap((sec) => {
    const i = CURVE_SECONDS.indexOf(sec);
    const watts = own.best[i];
    return watts == null ? [] : [{ sec, watts, before: curve[i].watts }];
  });
}

const beaten = (p: PowerComparison) => p.before != null && Math.round(p.watts) > Math.round(p.before);

/** The best thing about the ride in one line, or nothing when there is nothing to celebrate. */
export function rideHeadline(climbs: ClimbComparison[], power: PowerComparison[], pastRides: number): string {
  const faster = climbs
    .filter((c) => c.before != null && Math.round(c.before - c.effort.timeSec) >= 1)
    .sort((a, b) => b.before! / b.effort.timeSec - a.before! / a.effort.timeSec)[0];
  if (faster) return `New best on ${faster.effort.climbName}, ${formatDuration(Math.round(faster.before! - faster.effort.timeSec))} faster`;
  const best = pastRides >= RIDES_FOR_HEADLINE ? [...power].reverse().find(beaten) : undefined;
  return best ? `Your best ${durationLabel(best.sec)} in 12 months: ${Math.round(best.watts)} W, before ${Math.round(best.before!)} W` : '';
}

/** One line of figures: what is missing (no strap, no cadence) is left out, never a dash. */
function figures(items: ([label: string, value: string, note?: string] | null)[]): string {
  const shown = items.filter((item): item is [string, string, string?] => item != null);
  return shown.length ? `<dl class="rr-figures">${shown.map(([label, value, note]) => `<div><dt>${label}</dt><dd>${value}${note ? `<small>${note}</small>` : ''}</dd></div>`).join('')}</dl>` : '';
}

export interface RideReport {
  headline: string;
  html: string;
  points: RoadPoint[];
}

export function rideReport(input: RideReportInput): RideReport {
  const { summary, samples, climbs, now } = input;
  const ftp = ftpTimeline(input.rides, input.ftp)(summary);
  const own = powerData(samples, ftp);
  const load = rideLoad(summary, ftp);
  const points = roadPoints(samples, climbs);
  const past = comparedRides(summary, input.rides, now);
  const climbed = compareClimbs(climbs, input.efforts, summary.id);
  const power = comparePower(own, past, input.power ?? new Map());
  const hasPower = own.best[0] != null;
  const more = figures([
    input.climbPower != null ? ['Climb power', `${Math.round(input.climbPower)} W`] : null,
    hasPower ? ['Max power', `${Math.round(summary.maxPower)} W`] : null,
    summary.avgCadence > 0 ? ['Cadence', `${Math.round(summary.avgCadence)} rpm`] : null,
    summary.avgHeartRate > 0 ? ['Max heart rate', `${Math.round(summary.maxHeartRate)} bpm`] : null,
    hasPower ? ['Energy', `${Math.round(load.kj)} kJ`] : null,
    hasPower ? ['Ride load', String(Math.round(load.tss))] : null,
    hasPower ? ['Intensity', `${Math.round(load.intensity * 100)}%`, 'of FTP'] : null,
  ]);
  const html = `${more}
    ${points.length && hasPower ? `<section class="rr-part"><div class="rr-head"><h3>Your power on the road</h3><p class="rr-read" data-rr-read>Move over the chart to read any point</p></div>${roadChart(points, ftp)}</section>` : ''}
    ${hasPower ? `<div class="rr-two">
      <section class="rr-part"><div class="rr-head"><h3>Time in zones</h3><p>FTP ${Math.round(ftp)} W</p></div>${zoneList(own.zones, ftp, true)}</section>
      <section class="rr-part"><h3>Best power</h3>${powerTable(power, input.weightKg, input.power == null && past.length > 0)}</section>
    </div>` : ''}
    ${climbed.length ? `<section class="rr-part"><h3>Climbs</h3>${climbTable(climbed)}</section>` : ''}
    ${input.saved ? training(input) : ''}
    ${hasPower ? `<div class="rr-help">${glossary(['np', 'load', 'intensity', 'zones', 'best', ...(input.fitness && input.saved ? (['fitness', 'form'] as const) : [])])}</div>` : ''}`;
  return { headline: rideHeadline(climbed, input.power ? power : [], past.length), html, points };
}

function powerTable(rows: PowerComparison[], weightKg: number, reading: boolean): string {
  const before = (row: PowerComparison) => {
    if (reading) return '<td class="muted">…</td>';
    if (row.before == null) return '<td class="muted">—</td>';
    return beaten(row) ? `<td class="rr-new">New best<small>before ${Math.round(row.before)} W</small></td>` : `<td>${Math.round(row.before)} W</td>`;
  };
  return `<table class="rr-table"><thead><tr><th></th><th>This ride</th><th>W/kg</th><th>12-month best</th></tr></thead><tbody>${rows
    .map((row) => `<tr><th>${durationLabel(row.sec)}</th><td><b>${Math.round(row.watts)} W</b></td><td>${weightKg > 0 ? (row.watts / weightKg).toFixed(1) : '—'}</td>${before(row)}</tr>`)
    .join('')}</tbody></table>`;
}

function climbTable(rows: ClimbComparison[]): string {
  const against = ({ effort, before }: ClimbComparison) => {
    if (before == null) return '<td class="muted">First time</td>';
    const gap = Math.round(effort.timeSec - before);
    if (gap === 0) return '<td>Same as your best</td>';
    return gap < 0 ? `<td class="rr-new">New best<small>${formatDuration(-gap)} faster</small></td>` : `<td>+${formatDuration(gap)}</td>`;
  };
  return `<table class="rr-table rr-climbs"><thead><tr><th></th><th>Time</th><th>Power</th><th class="rr-wkg">W/kg</th><th>Against your best</th></tr></thead><tbody>${rows
    .map((row) => `<tr><th>${esc(row.effort.climbName)}</th><td><b>${formatDuration(row.effort.timeSec)}</b></td><td>${Math.round(row.effort.avgPower)} W</td><td class="rr-wkg">${row.effort.wkg.toFixed(1)}</td>${against(row)}</tr>`)
    .join('')}</tbody></table>`;
}

/** The week so far and, where the Fitness tab is open, what this ride did to fitness and form. */
function training(input: RideReportInput): string {
  const ftpOf = ftpTimeline(input.rides, input.ftp);
  const [last, week] = weekLoads(input.rides, input.now, 2, ftpOf);
  const series = input.fitness ? loadSeries(input.rides, ftpOf, input.now) : [];
  const today = series[series.length - 1];
  const yesterday = series[series.length - 2];
  const change = today ? today.fitness - (yesterday?.fitness ?? 0) : 0;
  // Form is counted from the day before, so tonight's numbers are tomorrow's form.
  const form = today && series.length >= LEARNING_DAYS ? formBand(today.fitness - today.fatigue) : null;
  return `<section class="rr-part"><h3>Your training</h3>${figures([
    ['This week', `${week.rides} ${week.rides === 1 ? 'ride' : 'rides'}`, formatMoving(week.seconds)],
    ['Load this week', String(Math.round(week.tss)), `last week ${Math.round(last.tss)}`],
    today ? ['Fitness', String(Math.round(today.fitness)), `${change < 0 ? '−' : '+'}${Math.abs(change).toFixed(1)} today`] : null,
    form ? ['Form tomorrow', form.label] : null,
  ])}${form ? `<p class="rr-note">${form.advice}</p>` : ''}</section>`;
}

/** Power along the road, coloured by zone, above the road's side profile. Both share the distance below. */
function roadChart(points: RoadPoint[], ftp: number): string {
  const count = points.length;
  const top = Math.max(ftp * 1.25, ...points.map((p) => p.watts)) * 1.04;
  const step = [50, 100, 200, 500, 1000].find((s) => top / s <= 4.5) ?? 1000;
  const ticks = Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step);
  const y = (watts: number) => 100 - (watts / top) * 100;
  const bars = points.map((p, i) => `<rect x="${(i + 0.08).toFixed(2)}" width="0.84" y="${y(p.watts).toFixed(1)}" height="${((p.watts / top) * 100).toFixed(1)}" fill="${zoneAt(p.watts / ftp).color}"/>`).join('');
  const grid = ticks.slice(1).map((w) => `<line x1="0" x2="${count}" y1="${y(w).toFixed(1)}" y2="${y(w).toFixed(1)}" class="rr-grid" vector-effect="non-scaling-stroke"/>`).join('');
  const low = Math.min(...points.map((p) => p.altitude));
  const high = Math.max(...points.map((p) => p.altitude));
  // At least 80 m tall, so a flat road looks flat.
  const rise = Math.max(80, high - low) * 1.12;
  const roadY = (altitude: number) => 94 - ((altitude - low) / rise) * 94;
  const at = (i: number) => `${(i + 0.5).toFixed(1)},${roadY(points[i].altitude).toFixed(1)}`;
  const line = points.map((_, i) => `L${at(i)}`).join(' ');
  const climbs: string[] = [];
  for (let i = 0; i < count; i++) {
    if (!points[i].climb) continue;
    const start = i;
    while (i + 1 < count && points[i + 1].climb === points[start].climb) i++;
    if (i > start) climbs.push(`<path d="M${points.slice(start, i + 1).map((_, k) => at(start + k)).join(' L')}" class="rr-climb" vector-effect="non-scaling-stroke"/>`);
  }
  const km = points[count - 1].km + points[0].km;
  const kmStep = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50].find((s) => km / s <= 6) ?? 100;
  const marks = Array.from({ length: Math.floor(km / kmStep) + 1 }, (_, i) => i * kmStep).filter((k) => k <= km * 0.95);
  const label = `Power over ${km.toFixed(1)} km, up to ${Math.round(Math.max(...points.map((p) => p.watts)))} W, above a road between ${Math.round(low)} and ${Math.round(high)} m high.`;
  return `<figure class="rr-road" role="img" aria-label="${label}" data-rr-road>
    <div class="rr-y" aria-hidden="true">${ticks.slice(1).map((w) => `<span style="top:${y(w).toFixed(1)}%">${w}</span>`).join('')}</div>
    <div class="rr-plot" data-rr-plot>
      <svg class="rr-power" viewBox="0 0 ${count} 100" preserveAspectRatio="none" aria-hidden="true">${grid}${bars}<line x1="0" x2="${count}" y1="${y(ftp).toFixed(1)}" y2="${y(ftp).toFixed(1)}" class="rr-ftp" vector-effect="non-scaling-stroke"/></svg>
      <svg class="rr-profile" viewBox="0 0 ${count} 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0,100 L0,${roadY(points[0].altitude).toFixed(1)} ${line} L${count},${roadY(points[count - 1].altitude).toFixed(1)} L${count},100 Z" class="rr-ground"/>${climbs.join('')}</svg>
      <i class="rr-cursor" data-rr-cursor hidden></i>
    </div>
    <div class="rr-x" aria-hidden="true">${marks.map((k) => `<span style="left:${((k / km) * 100).toFixed(1)}%">${kmStep < 1 ? k.toFixed(1) : k} km</span>`).join('')}</div>
  </figure>
  <p class="rr-key"><span><i class="rr-key-ftp"></i>Your FTP, ${Math.round(ftp)} W</span>${climbs.length ? '<span><i class="rr-key-climb"></i>Timed climb</span>' : ''}</p>`;
}

/** What the line above the chart says about one stretch of road. */
export function pointText(p: RoadPoint, ftp: number): string {
  const parts = [`${p.km.toFixed(1)} km`, formatDuration(p.sec), `${Math.round(p.watts)} W`, zoneAt(p.watts / (ftp > 0 ? ftp : 200)).name, `${(p.grade * 100).toFixed(1).replace('-', '−')}%`];
  if (p.heartRate > 0) parts.push(`${Math.round(p.heartRate)} bpm`);
  if (p.cadence > 0) parts.push(`${Math.round(p.cadence)} rpm`);
  if (p.climb) parts.push(p.climb);
  return parts.join(' · ');
}

/** Reads the chart under the mouse or finger. The listeners go with the window's HTML. */
export function bindRoadChart(root: HTMLElement, points: RoadPoint[], ftp: number): void {
  const plot = root.querySelector<HTMLElement>('[data-rr-plot]');
  const cursor = root.querySelector<HTMLElement>('[data-rr-cursor]');
  const read = root.querySelector<HTMLElement>('[data-rr-read]');
  if (!plot || !cursor || !read || !points.length) return;
  const show = (event: PointerEvent) => {
    const box = plot.getBoundingClientRect();
    if (!(box.width > 0)) return;
    const i = Math.max(0, Math.min(points.length - 1, Math.floor(((event.clientX - box.left) / box.width) * points.length)));
    cursor.hidden = false;
    cursor.style.left = `${((i + 0.5) / points.length) * 100}%`;
    read.textContent = pointText(points[i], ftp);
  };
  plot.addEventListener('pointerdown', show);
  plot.addEventListener('pointermove', show);
}
