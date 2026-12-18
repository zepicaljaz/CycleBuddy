import { climbAlong, climbsFor, lapOrigin, type Route } from '../routes/route';
import { gradeColor } from './dom';

/**
 * Side profile used while a ride loads.
 * The height uses the one profile scale (PROFILE_METRES), like the route card. `progress` 0 is the whole silhouette
 * in grey. The card colours fill from the left.
 */
export function drawLoadProfile(
  canvas: HTMLCanvasElement,
  route: Route,
  progress: number,
  span?: { start: number; end: number },
  reverse = false,
): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(2, Math.round(canvas.clientWidth * dpr));
  const h = Math.max(2, Math.round(canvas.clientHeight * dpr));
  if (canvas.clientWidth < 2 || canvas.clientHeight < 2) return;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const p = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  const n = 280;
  // A span that ends before it starts (a reverse-side hill climb) is drawn the way it is ridden.
  const mirrored = span ? span.end < span.start : reverse;
  const dir = mirrored ? -1 : 1;
  // A whole lap is drawn from where it is ridden from (`lapOrigin`), so no climb is cut in two.
  const from = span ? span.start : lapOrigin(route, dir);
  const len = span ? Math.max(1, Math.abs(span.end - span.start)) : route.length;
  const along = (i: number) => (span ? from + (dir * len * i) / n : route.wrap(from + (dir * len * i) / n));
  const ys: number[] = [];
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i <= n; i++) {
    const y = route.elevationAt(along(i));
    ys.push(y);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const { base, span: chartSpan } = profileScale(minY, maxY);
  const plotBottom = h - 8 * dpr;
  const plotH = h - 18 * dpr;
  const Y = (y: number) => plotBottom - ((y - base) / chartSpan) * plotH;
  // Slice i, judged at its middle.
  const onClimb = (i: number) => onLapClimb(route, along(i + 0.5), dir);
  const fillSlice = (i: number) => {
    const g = (ys[i + 1] - ys[i]) / (len / n);
    ctx.fillStyle = gradeColor(g);
    ctx.beginPath();
    ctx.moveTo((i / n) * w, plotBottom);
    ctx.lineTo((i / n) * w, Y(ys[i]));
    ctx.lineTo(((i + 1) / n) * w, Y(ys[i + 1]));
    ctx.lineTo(((i + 1) / n) * w, plotBottom);
    ctx.closePath();
    ctx.fill();
  };
  const ridge = () => {
    ctx.beginPath();
    ys.forEach((y, i) => {
      const x = (i / n) * w;
      if (i === 0) ctx.moveTo(x, Y(y));
      else ctx.lineTo(x, Y(y));
    });
  };

  ctx.clearRect(0, 0, w, h);
  ctx.beginPath();
  ctx.moveTo(0, plotBottom);
  ys.forEach((y, i) => ctx.lineTo((i / n) * w, Y(y)));
  ctx.lineTo(w, plotBottom);
  ctx.closePath();
  ctx.fillStyle = '#8d97a3';
  ctx.fill();

  if (p > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w * p, h);
    ctx.clip();
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = 0.28;
    for (let i = 0; i < n; i++) if (!onClimb(i)) fillSlice(i);
    ctx.globalAlpha = 0.95;
    for (let i = 0; i < n; i++) if (onClimb(i)) fillSlice(i);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  ridge();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.5 * dpr;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
  if (p > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w * p, h);
    ctx.clip();
    ctx.lineWidth = 1.6 * dpr;
    ctx.strokeStyle = '#ff7f2a';
    for (const [i0, i1] of climbRuns(onClimb, n)) {
      ctx.beginPath();
      for (let i = i0; i <= i1; i++) {
        const x = (i / n) * w;
        if (i === i0) ctx.moveTo(x, Y(ys[i]));
        else ctx.lineTo(x, Y(ys[i]));
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  if (p > 0.008 && p < 0.992) {
    const i = p * n;
    const i0 = Math.min(n - 1, Math.floor(i));
    const t = i - i0;
    const yEdge = ys[i0] + (ys[i0 + 1] - ys[i0]) * t;
    ctx.strokeStyle = '#ff7f2a';
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    ctx.moveTo(w * p, Y(yEdge));
    ctx.lineTo(w * p, plotBottom);
    ctx.stroke();
  }
}

/**
 * One height scale for every side profile (cards, loading screen, the ride's chart, climbs,
 * career stages): a chart is this many metres high, whatever the road's length. A 400 m loop
 * is half as tall as an 800 m one; only a road that climbs more than this is squeezed to fit.
 */
export const PROFILE_METRES = 2100;
/** Share of the chart under the lowest point, so a flat road still shows its colours. */
export const PROFILE_FOOT = 0.1;

/** The elevation at the bottom of a chart, and the metres from there to its top. */
export function profileScale(minY: number, maxY: number): { base: number; span: number } {
  const span = Math.max(PROFILE_METRES, (maxY - minY) * 1.04) / (1 - PROFILE_FOOT);
  return { base: minY - span * PROFILE_FOOT, span };
}

/**
 * Stretches to mark as the climb on a route card, low metre mark first. Forwards, those are the
 * named climbs; backwards, their reverse sides (a side across the start line is two stretches).
 */
export function climbHighlightSpans(route: Route, reverse: boolean): { start: number; end: number }[] {
  if (!reverse) return route.climbs.map((c) => ({ start: c.start, end: c.end }));
  const spans: { start: number; end: number }[] = [];
  for (const c of route.reverseClimbs) {
    if (c.end < c.start) spans.push({ start: c.end, end: c.start });
    else spans.push({ start: 0, end: c.start }, { start: c.end, end: route.length });
  }
  return spans;
}

/** Whether s is on a climb timed riding this way round (a reverse side across the start line too). */
export function onLapClimb(route: Route, s: number, direction: number): boolean {
  for (const c of climbsFor(route, direction)) {
    const along = climbAlong(c, s, route.length);
    if (along >= 0 && along <= c.length) return true;
  }
  return false;
}

/**
 * The climbs on a chart of `n` slices, as runs of chart points [first, last] for the traced line and
 * bar. `onClimb(i)` says whether slice i (points i to i + 1) is on a climb.
 */
export function climbRuns(onClimb: (i: number) => boolean, n: number): [number, number][] {
  const runs: [number, number][] = [];
  let first = -1;
  for (let i = 0; i < n; i++) {
    if (onClimb(i)) {
      if (first < 0) first = i;
    } else if (first >= 0) {
      runs.push([first, i]);
      first = -1;
    }
  }
  if (first >= 0) runs.push([first, n]);
  return runs;
}

/** Side profile for a route card: grade colours, with the climb traced on top. Reverse is the lap the other way round, from where that is ridden from. */
export function drawRouteCard(canvas: HTMLCanvasElement, route: Route, reverse = false, only?: { start: number; end: number }): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(10, Math.round(canvas.clientWidth * dpr));
  const h = Math.max(10, Math.round(canvas.clientHeight * dpr));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const n = 220;
  // `only` draws that stretch of the road, the way it is ridden up: a real climb without its way down.
  const back = reverse && !only;
  const dir = back ? -1 : 1;
  const from = only ? only.start : lapOrigin(route, dir);
  const length = only ? only.end - only.start : route.length;
  const along = (i: number) => (only ? from + (length * i) / n : route.wrap(from + (dir * length * i) / n));
  const ys: number[] = [];
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i <= n; i++) {
    const y = route.elevationAt(along(i));
    ys.push(y);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const { base, span } = profileScale(minY, maxY);
  const bar = 3 * dpr;
  const plotH = h - bar - 4 * dpr;
  const Y = (y: number) => h - bar - 2 * dpr - ((y - base) / span) * plotH;
  // Slice i, judged at its middle.
  const onClimb = (i: number) => {
    const s = along(i + 0.5);
    return only ? s >= only.start && s <= only.end : onLapClimb(route, s, dir);
  };
  const fillSlice = (i: number) => {
    const g = (ys[i + 1] - ys[i]) / (length / n);
    ctx.fillStyle = gradeColor(g);
    ctx.beginPath();
    ctx.moveTo((i / n) * w, h - bar);
    ctx.lineTo((i / n) * w, Y(ys[i]));
    ctx.lineTo(((i + 1) / n) * w, Y(ys[i + 1]));
    ctx.lineTo(((i + 1) / n) * w, h - bar);
    ctx.closePath();
    ctx.fill();
  };
  ctx.clearRect(0, 0, w, h);
  ctx.globalAlpha = 0.28;
  for (let i = 0; i < n; i++) if (!onClimb(i)) fillSlice(i);
  ctx.globalAlpha = 0.95;
  for (let i = 0; i < n; i++) if (onClimb(i)) fillSlice(i);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.1 * dpr;
  ctx.beginPath();
  ys.forEach((y, i) => {
    const x = (i / n) * w;
    if (i === 0) ctx.moveTo(x, Y(y));
    else ctx.lineTo(x, Y(y));
  });
  ctx.stroke();
  ctx.lineWidth = 1.6 * dpr;
  ctx.strokeStyle = '#ff7f2a';
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#ff7f2a';
  for (const [i0, i1] of climbRuns(onClimb, n)) {
    ctx.beginPath();
    for (let i = i0; i <= i1; i++) {
      const x = (i / n) * w;
      if (i === i0) ctx.moveTo(x, Y(ys[i]));
      else ctx.lineTo(x, Y(ys[i]));
    }
    ctx.stroke();
    const x0 = (i0 / n) * w;
    const x1 = (i1 / n) * w;
    ctx.fillRect(x0, h - bar, Math.max(2 * dpr, x1 - x0), bar);
  }
}

export interface StagePrimeMark {
  /** Fraction along the stage, from 0 at the start to 1 at the finish. */
  at: number;
  kind: 'sprint' | 'kom' | 'finish';
  name?: string;
  points?: number[];
}

export interface StagePrimeHit {
  x: number;
  y: number;
  reach: number;
  name: string;
  points: number[];
}

const primeHits = new WeakMap<HTMLCanvasElement, StagePrimeHit[]>();

/** The sprint, mountain, or finish mark under a point on the stage profile, in CSS pixels. */
export function primeUnder(canvas: HTMLCanvasElement, x: number, y: number): StagePrimeHit | null {
  const hits = primeHits.get(canvas) ?? [];
  let best: StagePrimeHit | null = null;
  let bestDist = Infinity;
  for (const hit of hits) {
    if (x < hit.x - 12 || x > hit.x + hit.reach || y < hit.y - 22 || y > hit.y + 8) continue;
    const dist = Math.abs(x - hit.x);
    if (dist < bestDist) {
      best = hit;
      bestDist = dist;
    }
  }
  return best;
}

function drawFinishFlag(ctx: CanvasRenderingContext2D, x: number, py: number, dpr: number): void {
  const top = py - 18 * dpr;
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.lineWidth = 1.4 * dpr;
  ctx.beginPath();
  ctx.moveTo(x, py - 2 * dpr);
  ctx.lineTo(x, top);
  ctx.stroke();
  const fw = 14 * dpr;
  const fh = 10 * dpr;
  const cw = fw / 2;
  const ch = fh / 2;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f4f4f4' : '#1c1208';
      ctx.fillRect(x + col * cw, top + row * ch, cw + 0.6, ch + 0.6);
    }
  }
  ctx.strokeRect(x, top, fw, fh);
}

/**
 * Side profile of one climb, or of a career stage, on the one profile scale.
 * With `maxLength` (a list of climbs) a shorter climb is also narrower.
 */
export function drawClimbCard(
  canvas: HTMLCanvasElement,
  route: Route,
  start: number,
  end: number,
  marks: StagePrimeMark[] = [],
  maxLength = 0,
  backward = false,
): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(10, Math.round(canvas.clientWidth * dpr));
  const h = Math.max(10, Math.round(canvas.clientHeight * dpr));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const n = 160;
  const len = Math.max(1, Math.abs(end - start));
  const ys: number[] = [];
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i <= n; i++) {
    const travelled = (len * i) / n;
    const y = route.elevationAt(backward ? Math.max(start, end) - travelled : start + travelled);
    ys.push(y);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const { base, span } = profileScale(minY, maxY);
  const top = (marks.length ? 20 : 4) * dpr;
  const inset = 4 * dpr;
  const plotH = h - top - inset;
  const Y = (y: number) => h - inset - ((y - base) / span) * plotH;
  // A power scale keeps a short climb readable beside a long one.
  const lengthShare = maxLength > 0 ? Math.pow(Math.min(1, len / maxLength), 0.62) : 1;
  const plotW = maxLength > 0 ? Math.min(w, Math.max(6 * dpr, lengthShare * w)) : w;
  const floor = maxLength > 0 ? h - inset : h;
  const xAt = (i: number) => (i / n) * plotW;
  ctx.clearRect(0, 0, w, h);
  if (maxLength > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = dpr;
    ctx.beginPath();
    ctx.moveTo(0, floor);
    ctx.lineTo(w, floor);
    ctx.stroke();
  }
  for (let i = 0; i < n; i++) {
    const g = (ys[i + 1] - ys[i]) / (len / n);
    ctx.fillStyle = gradeColor(g);
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(xAt(i), floor);
    ctx.lineTo(xAt(i), Y(ys[i]));
    ctx.lineTo(xAt(i + 1), Y(ys[i + 1]));
    ctx.lineTo(xAt(i + 1), floor);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#ff7f2a';
  ctx.lineWidth = 1.6 * dpr;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ys.forEach((y, i) => {
    const x = xAt(i);
    if (i === 0) ctx.moveTo(x, Y(y));
    else ctx.lineTo(x, Y(y));
  });
  ctx.stroke();
  let lastLabel = -999;
  const hits: StagePrimeHit[] = [];
  const finishX = w - 16 * dpr;
  const ordered = [...marks].sort((a, b) => a.at - b.at);
  for (const mark of ordered) {
    const finish = mark.kind === 'finish';
    const at = finish ? 1 : Math.min(0.99, Math.max(0.01, mark.at));
    const pos = Math.min(n, at * n);
    const i0 = Math.min(n - 1, Math.floor(pos));
    const mix = pos - i0;
    const y = ys[i0] + ((ys[i0 + 1] ?? ys[i0]) - ys[i0]) * mix;
    const x = finish ? finishX : at * plotW;
    const py = Y(y);
    const sprint = mark.kind === 'sprint';
    ctx.fillStyle = finish ? '#f4f4f4' : sprint ? '#3ddc84' : '#e23b2f';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 1.4 * dpr;
    ctx.beginPath();
    ctx.arc(x, py, 4 * dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // A summit award sits on the finish. Keep its letter just left of the flag.
    const labelX = !finish && x > finishX - 18 * dpr ? finishX - 18 * dpr : x;
    const crowded = !finish && labelX - lastLabel < 16 * dpr;
    if (!crowded && !finish) {
      lastLabel = labelX;
      ctx.font = `800 ${13 * dpr}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 3 * dpr;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      const label = sprint ? 'S' : 'M';
      const ly = Math.max(14 * dpr, py - 6 * dpr);
      ctx.strokeText(label, labelX, ly);
      ctx.fillStyle = sprint ? '#3ddc84' : '#ff8a7a';
      ctx.fillText(label, labelX, ly);
    }
    if (finish) drawFinishFlag(ctx, x, py, dpr);
    if (mark.name && mark.points?.length) {
      const iconX = finish || crowded ? x : labelX;
      hits.push({ x: iconX / dpr, y: py / dpr, reach: finish ? 18 : 12, name: mark.name, points: mark.points });
    }
  }
  primeHits.set(canvas, hits);
}

export interface ChartMarker {
  s: number;
  color: string;
  size: number;
  label?: string;
}

/**
 * CSS size of an element, kept up to date by a ResizeObserver. Reading clientWidth
 * right after the HUD writes its numbers forces a layout; this does not.
 */
export class CssSize {
  private w = 0;
  private h = 0;
  private observed = false;

  constructor(private el: HTMLElement) {
    if (typeof ResizeObserver === 'undefined') return;
    new ResizeObserver((entries) => {
      const box = entries[entries.length - 1].contentRect;
      this.w = box.width;
      this.h = box.height;
      this.observed = true;
    }).observe(el);
  }

  get width(): number {
    return this.observed ? this.w : this.el.clientWidth;
  }

  get height(): number {
    return this.observed ? this.h : this.el.clientHeight;
  }
}

/** Elevation profile coloured by gradient, with rider markers. */
export class ProfileChart {
  private ctx: CanvasRenderingContext2D;
  private cache: HTMLCanvasElement | null = null;
  private cacheKey = '';
  /** Elevations at the bottom and top of the cached drawing (profileScale). */
  private minY = 0;
  private maxY = 1;
  private size: CssSize;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.size = new CssSize(canvas);
  }

  draw(route: Route, s0: number, s1: number, markers: ChartMarker[], options: { wrap?: boolean; reverse?: boolean } = {}): void {
    const c = this.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(10, Math.round(this.size.width * dpr));
    const h = Math.max(10, Math.round(this.size.height * dpr));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
      this.cacheKey = '';
    }
    const reverse = options.reverse === true;
    const key = `${route.def.id}:${s0.toFixed(0)}:${s1.toFixed(0)}:${w}x${h}:${reverse ? 1 : 0}`;
    const n = 300;
    const span = s1 - s0;
    const X = (s: number) => ((s - s0) / (s1 - s0)) * w;
    const Y = (y: number) => h - ((y - this.minY) / (this.maxY - this.minY)) * h;

    // Perf: the 301 height samples are only needed to redraw the cached profile, so they are taken on a
    // cache miss only. Markers use the height range of the cached drawing, so they sit on its line.
    if (key !== this.cacheKey || !this.cache) {
      let minY = Infinity;
      let maxY = -Infinity;
      const at = (i: number) => (reverse ? s1 - (span * i) / n : s0 + (span * i) / n);
      const ys: number[] = [];
      for (let i = 0; i <= n; i++) {
        const y = route.elevationAt(at(i));
        ys.push(y);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
      const scale = profileScale(minY, maxY);
      this.minY = scale.base;
      this.maxY = scale.base + scale.span;
      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const o = off.getContext('2d')!;
      for (let i = 0; i < n; i++) {
        const sa = at(i);
        const sb = at(i + 1);
        const g = (ys[i + 1] - ys[i]) / Math.max(1e-3, Math.abs(sb - sa));
        o.fillStyle = gradeColor(g);
        o.globalAlpha = 0.85;
        const x0 = (i / n) * w;
        const x1 = ((i + 1) / n) * w;
        o.beginPath();
        o.moveTo(x0, h);
        o.lineTo(x0, Y(ys[i]));
        o.lineTo(x1, Y(ys[i + 1]));
        o.lineTo(x1, h);
        o.closePath();
        o.fill();
      }
      o.globalAlpha = 1;
      o.strokeStyle = 'rgba(255,255,255,0.9)';
      o.lineWidth = 1.5 * dpr;
      o.beginPath();
      ys.forEach((y, i) => {
        const x = (i / n) * w;
        if (i === 0) o.moveTo(x, Y(y));
        else o.lineTo(x, Y(y));
      });
      o.stroke();
      this.cache = off;
      this.cacheKey = key;
    }
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.cache, 0, 0);
    for (const m of markers) {
      let s = m.s;
      if (options.wrap) s = s0 + (((s - s0) % span) + span) % span;
      if (s < Math.min(s0, s1) || s > Math.max(s0, s1)) continue;
      const plotted = reverse ? s0 + s1 - s : s;
      const x = X(plotted);
      const y = Y(route.elevationAt(s));
      ctx.fillStyle = m.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = dpr;
      ctx.beginPath();
      ctx.arc(x, y, m.size * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (m.label) {
        ctx.fillStyle = m.color;
        ctx.font = `${11 * dpr}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(m.label, x, Math.max(12 * dpr, y - 8 * dpr));
      }
    }
  }
}
