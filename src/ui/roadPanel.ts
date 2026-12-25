/**
 * A road shown whole: its name and figures, one line about it, its profile in the game's gradient
 * colours (`gradeColour`, the roadbook scale) and the road from above, with a rider dot on both.
 * The homepage shows the real climbs and routes with it (site/homePage.ts, site/home.ts); the
 * game's road pickers show every road with it (game/roadPicker.ts, game/roadDetail.ts).
 * Styles: ui/roadPanel.css. No game imports here: the homepage loads without the game.
 */
import { gradeColour } from './roadbook';

/** What a climb's profile and outline are drawn from. */
export interface ClimbShape {
  name: string;
  lengthKm: number;
  gain: number;
  /** Percent. */
  avgGrade: number;
  startElevation: number;
  summitElevation: number;
  /** Average gradient of each km, percent. The last km may be a part of one (`lastKmLength`). */
  kmGrades: number[];
  lastKmLength: number;
  /** x, y pairs evenly spaced along the road, in a 1000 × 1000 box, north up. */
  outline: number[];
}

/** What a route's profile and outline are drawn from. */
export interface RouteShape {
  name: string;
  lengthKm: number;
  /** Heights evenly spaced along the road, metres. */
  profile: number[];
  /** Its named climbs, as fractions of the way. */
  climbs: { name: string; from: number; to: number }[];
  outline: number[];
}

/** The pieces of a panel. `where`, `figures`, `profile`, `foot` and `more` are HTML; the rest is text. */
export interface RoadPanelParts {
  where: string;
  name: string;
  figures: [string, string][];
  line: string;
  profile: string;
  outline: number[];
  mapLabel: string;
  mapCaption: string;
  foot: string;
  /** Under the panel: what a road picker adds (the climbs on the way, a picture). */
  more?: string;
}

/** Host names of the sources, without www and without the profile image hosts of a site already listed. */
export function sourceHosts(urls: string[]): string[] {
  const hosts: string[] = [];
  for (const url of urls) {
    let host = '';
    try {
      host = new URL(url).hostname.replace(/^www\./, '').replace(/^profils\./, '').replace(/\.b-cdn\.net$/, '.com');
    } catch {
      continue;
    }
    if (!hosts.includes(host)) hosts.push(host);
  }
  return hosts;
}

/** Heights at the start of each km and at the top, from its per-km grades. */
export function climbHeights(c: ClimbShape): { km: number; y: number }[] {
  const pts = [{ km: 0, y: c.startElevation }];
  let km = 0;
  let y = c.startElevation;
  c.kmGrades.forEach((g, i) => {
    const len = i === c.kmGrades.length - 1 ? c.lastKmLength : 1;
    km += len;
    y += (g / 100) * len * 1000;
    pts.push({ km, y });
  });
  // The grades are rounded; land on the real summit.
  const drift = c.summitElevation - y;
  return pts.map((p, i) => ({ km: p.km, y: p.y + (drift * i) / (pts.length - 1) }));
}

export const f0 = (v: number) => Math.round(v).toLocaleString('en-GB');
export const f1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1);

/**
 * A climb's profile as race roadbooks draw it: each km filled in its gradient's colour, its % on
 * the km, height on the left. `data-km` on each piece lets the page point at it; the rider dot
 * (`.prider`) is moved along `.pline` by `bindRide`. `W` and `H` are the drawing's size: `mountRoadPanel` draws it at
 * the size it is shown, so its text keeps its size.
 */
export function climbProfileSvg(c: ClimbShape, W = 720, H = Math.round(Math.max(170, Math.min(210, W * 0.27)))): string {
  const left = 56;
  const right = 16;
  const top = 34;
  const bottom = 42;
  const pts = climbHeights(c);
  const total = pts[pts.length - 1].km;
  const lo = Math.floor((c.startElevation - 60) / 100) * 100;
  const hi = Math.ceil((c.summitElevation + 40) / 100) * 100;
  const x = (km: number) => left + (km / total) * (W - left - right);
  const y = (h: number) => top + (1 - (h - lo) / (hi - lo)) * (H - top - bottom);
  const base = H - bottom;
  const pieces: string[] = [];
  const labels: string[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const g = c.kmGrades[i];
    pieces.push(`<path data-km="${i}" d="M${x(a.km).toFixed(1)} ${base} L${x(a.km).toFixed(1)} ${y(a.y).toFixed(1)} L${x(b.km).toFixed(1)} ${y(b.y).toFixed(1)} L${x(b.km).toFixed(1)} ${base}Z" fill="${gradeColour(g)}"/>`);
    const wide = x(b.km) - x(a.km);
    // Only where the column can hold the number: not on a low first kilometre, under the start height.
    const tall = base - Math.max(y(a.y), y(b.y));
    if (wide > 30 && tall > (i === 0 ? 52 : 30)) labels.push(`<text x="${((x(a.km) + x(b.km)) / 2).toFixed(1)}" y="${(base - 12).toFixed(1)}" class="pg">${f1(g)}</text>`);
  }
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.km).toFixed(1)} ${y(p.y).toFixed(1)}`).join(' ');
  const grid: string[] = [];
  const step = hi - lo > 1200 ? 400 : hi - lo > 600 ? 200 : 100;
  for (let h = Math.ceil(lo / step) * step; h <= hi; h += step) {
    grid.push(`<line x1="${left}" x2="${W - right}" y1="${y(h).toFixed(1)}" y2="${y(h).toFixed(1)}" class="pgrid"/><text x="${left - 8}" y="${(y(h) + 4).toFixed(1)}" class="paxis" text-anchor="end">${f0(h)}</text>`);
  }
  const kmTicks: string[] = [];
  const every = total > 18 ? 5 : total > 9 ? 2 : 1;
  // A tick too close to the end label ("14.6 km", about 60 wide) would print over it.
  for (let k = 0; x(k) < W - right - 74; k += every) kmTicks.push(`<text x="${x(k).toFixed(1)}" y="${H - 16}" class="paxis" text-anchor="middle">${k}</text>`);
  kmTicks.push(`<text x="${W - right}" y="${H - 16}" class="paxis" text-anchor="end">${f1(total)} km</text>`);
  return `<svg class="climb-profile" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeAttr(`${c.name}: ${f1(c.lengthKm)} km at ${f1(c.avgGrade)} % average, ${f0(c.gain)} m of climbing`)}">
    ${grid.join('')}
    <g class="pkm">${pieces.join('')}</g>
    <path d="${line}" class="pline"/>
    <g class="plabels">${labels.join('')}</g>
    ${kmTicks.join('')}
    <text x="${left}" y="18" class="paxis">m</text>
    <text x="${x(0).toFixed(1)}" y="${(y(pts[0].y) - 10).toFixed(1)}" class="pend">${f0(c.startElevation)} m</text>
    <text x="${x(total).toFixed(1)}" y="${(y(c.summitElevation) - 12).toFixed(1)}" class="pend" text-anchor="end">${f0(c.summitElevation)} m</text>
    <g class="prider" data-total="${total}"><circle r="7"/></g>
  </svg>`;
}

/**
 * The road from above. North is up. The points are evenly spaced along the road, so a point a
 * fraction f of the way along is at f of the list: the page moves the rider dot (`.o-rider`) with it.
 */
export function outlineSvg(outline: number[], cls = 'road-outline', label = ''): string {
  let d = '';
  for (let i = 0; i < outline.length; i += 2) d += `${i ? 'L' : 'M'}${outline[i]} ${outline[i + 1]}`;
  const sx = outline[0];
  const sy = outline[1];
  const ex = outline[outline.length - 2];
  const ey = outline[outline.length - 1];
  const loop = Math.hypot(ex - sx, ey - sy) < 30;
  return `<svg class="${cls}" viewBox="-40 -40 1080 1080"${label ? ` role="img" aria-label="${escapeAttr(label)}"` : ' aria-hidden="true"'}>
    <path d="${d}" class="o-under"/><path d="${d}" class="o-road" pathLength="1"/>
    <circle cx="${sx}" cy="${sy}" r="20" class="o-start"/>${loop ? '' : `<circle cx="${ex}" cy="${ey}" r="18" class="o-end"/>`}
    <g class="o-rider" transform="translate(${sx} ${sy})"><circle r="24"/></g>
  </svg>`;
}

/**
 * A route's height profile, coloured by the local gradient, its named climbs labelled at their
 * tops. `W` as for the climbs; drawn narrower than 800, a route with more than two climbs names
 * them without "Passo", "Col de" and the like, so the names fit side by side.
 */
export function routeProfileSvg(r: RouteShape, W = 720, H = Math.round(Math.max(160, Math.min(190, W * 0.24)))): string {
  const left = 52;
  const right = 8;
  const top = 46;
  const bottom = 30;
  const p = r.profile;
  const n = p.length - 1;
  const lo = Math.min(...p);
  const hi = Math.max(...p);
  // At least 650 m from bottom to top, so a lake loop looks as flat as it rides next to the Dolomites.
  const span = Math.max(hi - lo, 650);
  const x = (i: number) => left + (i / n) * (W - left - right);
  const y = (h: number) => top + (1 - (h - lo) / span) * (H - top - bottom);
  const base = H - bottom;
  const stepM = (r.lengthKm * 1000) / n;
  const pieces: string[] = [];
  for (let i = 0; i < n; i++) {
    // Gradient over a few samples, so one noisy sample does not paint a red sliver.
    const a = Math.max(0, i - 2);
    const b = Math.min(n, i + 3);
    const g = ((p[b] - p[a]) / ((b - a) * stepM)) * 100;
    pieces.push(`<path d="M${x(i).toFixed(1)} ${base}L${x(i).toFixed(1)} ${y(p[i]).toFixed(1)}L${x(i + 1).toFixed(1)} ${y(p[i + 1]).toFixed(1)}L${x(i + 1).toFixed(1)} ${base}Z" fill="${gradeColour(g)}"/>`);
  }
  const line = p.map((h, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(h).toFixed(1)}`).join('');
  const grid: string[] = [];
  const step = span > 1000 ? 500 : 200;
  for (let h = Math.ceil(lo / step) * step; h <= lo + span; h += step) {
    grid.push(`<line x1="${left}" x2="${W - right}" y1="${y(h).toFixed(1)}" y2="${y(h).toFixed(1)}" class="pgrid"/><text x="${left - 8}" y="${(y(h) + 4).toFixed(1)}" class="paxis" text-anchor="end">${f0(h)}</text>`);
  }
  // Names stand on two or three levels over their tops. One with no free place is left out: its tick stays.
  const taken: { x0: number; x1: number; y: number }[] = [];
  const tags = r.climbs.map((cl, k) => {
    const i = Math.min(n, Math.round(cl.to * n));
    // The top: the highest sample inside the climb.
    let best = i;
    for (let j = Math.round(cl.from * n); j <= i; j++) if (p[j] > p[best]) best = j;
    const tx = x(best);
    const name = W < 800 && r.climbs.length > 2 ? cl.name.replace(/^(Passo|Col de|Coll de|Côte de)\s+/, '') : cl.name;
    const wide = name.length * 9.4 + 4;
    const anchor = tx - wide / 2 < left ? 'start' : tx + wide / 2 > W ? 'end' : 'middle';
    const x0 = anchor === 'start' ? tx : anchor === 'end' ? tx - wide : tx - wide / 2;
    const levels = [k % 2, 1 - (k % 2), 2].map((level) => y(p[best]) - 12 - level * 16);
    const ty = levels.find((at) => at > 11 && !taken.some((t) => x0 < t.x1 && x0 + wide > t.x0 && Math.abs(t.y - at) < 15));
    if (ty === undefined) return `<line x1="${tx.toFixed(1)}" x2="${tx.toFixed(1)}" y1="${(y(p[best]) - 8).toFixed(1)}" y2="${y(p[best]).toFixed(1)}" class="ptick"/>`;
    taken.push({ x0, x1: x0 + wide, y: ty });
    return `<line x1="${tx.toFixed(1)}" x2="${tx.toFixed(1)}" y1="${(ty + 4).toFixed(1)}" y2="${y(p[best]).toFixed(1)}" class="ptick"/><text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" class="pname" text-anchor="${anchor}">${escapeHtml(name)}</text>`;
  });
  return `<svg class="route-profile" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeAttr(`${r.name} height profile`)}">
    ${grid.join('')}<g>${pieces.join('')}</g><path d="${line}" class="pline"/>${tags.join('')}
    <text x="${left}" y="${H - 8}" class="paxis">0 km</text><text x="${W - right}" y="${H - 8}" class="paxis" text-anchor="end">${f1(r.lengthKm)} km</text>
    <g class="prider"><circle r="7"/></g>
  </svg>`;
}

export const GRADE_KEY: { label: string; colour: string }[] = [
  { label: 'under 3 %', colour: gradeColour(1) },
  { label: '3–6 %', colour: gradeColour(4) },
  { label: '6–8 %', colour: gradeColour(7) },
  { label: '8–10 %', colour: gradeColour(9) },
  { label: '10 % and more', colour: gradeColour(11) },
];

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch);
}

function escapeAttr(s: string): string {
  return escapeHtml(s);
}

/**
 * A climb's or a route's panel, laid out the same way: a head with the name on the left and the
 * figures in one slim row on the right, one line about the road, then the profile and the road
 * from above side by side in two frames of the same height, each with its caption bar, and the
 * colour key (and the sources) along the bottom. `w` and `h`: the size the profile is drawn at;
 * `mountRoadPanel` passes the size its frame is shown at, so the profile's text keeps its size.
 * An empty `profile` or `outline` is a road whose file is still on its way: the frame says so.
 */
export function roadPanel(o: RoadPanelParts): string {
  const waiting = '<p class="rp-wait">Loading the road…</p>';
  return `
    <div class="road-panel">
      <div class="rp-head">
        <div class="rp-title"><p class="rp-where">${o.where}</p><h3>${escapeHtml(o.name)}</h3></div>
        <dl class="rp-figures">${o.figures.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
      </div>
      <p class="rp-line">${escapeHtml(o.line)}</p>
      <div class="rp-views">
        <figure class="rp-frame rp-profile">
          <figcaption><span>Profile</span><span class="readout" aria-live="off"><span data-readout-km>km 0</span><span data-readout-value></span></span></figcaption>
          <div class="rp-body">${o.profile || waiting}</div>
        </figure>
        <figure class="rp-frame rp-map">
          <figcaption><span>From above</span><span>${o.mapCaption}</span></figcaption>
          <div class="rp-body">${o.outline.length ? outlineSvg(o.outline, 'road-outline', o.mapLabel) : waiting}</div>
        </figure>
      </div>
      <div class="rp-foot">${gradeKey()}${o.foot}</div>
      ${o.more ?? ''}
    </div>`;
}

/** What the profile colours mean: the game's roadbook scale. */
function gradeKey(): string {
  return `<ul class="grade-key" aria-label="Gradient colours">${GRADE_KEY.map((k) => `<li><span style="background:${k.colour}"></span>${k.label}</li>`).join('')}</ul>`;
}

/** Puts the rider dot on a drawn road; returns its stop function. */
export type RoadRide<T> = (panel: HTMLElement, item: T) => () => void;

/** A climb's rider: about 12 s from foot to summit, the km it is on lit up. */
export function rideClimb(panel: HTMLElement, c: ClimbShape, frameMs = 0): () => void {
  const total = c.kmGrades.length - 1 + c.lastKmLength;
  const pieces = [...panel.querySelectorAll<SVGPathElement>('.climb-profile [data-km]')];
  return bindRide(panel, c.outline, 12, frameMs, (f) => {
    const km = f * total;
    const i = Math.min(c.kmGrades.length - 1, Math.floor(km));
    pieces.forEach((piece, k) => piece.classList.toggle('on', k === i));
    return [`km ${km.toFixed(1)}`, `${c.kmGrades[i].toFixed(1)} %`];
  });
}

/** A route's rider: about 24 s round the loop. */
export function rideRoute(panel: HTMLElement, r: RouteShape, frameMs = 0): () => void {
  return bindRide(panel, r.outline, 24, frameMs, (f) => {
    const p = r.profile;
    const at = f * (p.length - 1);
    const i = Math.min(p.length - 2, Math.floor(at));
    const h = p[i] + (p[i + 1] - p[i]) * (at - i);
    return [`km ${(f * r.lengthKm).toFixed(1)}`, `${f0(h)} m`];
  });
}

export interface RoadPanelHost<T> {
  /** Draws this road. `animate` plays the swap (the new road draws itself). */
  show(item: T, animate: boolean): void;
  stop(): void;
}

/**
 * Keeps a road panel in `el`: draws the chosen road, its profile at the size it is shown at, and
 * draws it again when that size changes by more than a little (a window resized, a phone turned).
 * It stops by itself once `el` has left the page.
 */
export function mountRoadPanel<T>(el: HTMLElement, html: (item: T, w: number, h: number) => string, ride: RoadRide<T>): RoadPanelHost<T> {
  let current: T | null = null;
  let width = 720;
  let height = 240;
  let stopRide: (() => void) | null = null;
  // The profile's frame: its size comes from the page's layout, not from the drawing in it
  // (up to 2000 px wide: the homepage's column is 2200 px on the widest screens).
  const frame = () => el.querySelector<HTMLElement>('.rp-profile .rp-body');
  const shownWidth = () => Math.round(Math.max(280, Math.min(2000, frame()?.clientWidth || 720)));
  const shownHeight = () => Math.round(Math.max(120, Math.min(600, frame()?.clientHeight || 240)));
  const show = (item: T, animate: boolean) => {
    current = item;
    stopRide?.();
    width = shownWidth();
    height = shownHeight();
    el.innerHTML = html(item, width, height);
    // The frame can change once the new panel is laid out (the first draw): measure again.
    if (Math.abs(shownWidth() - width) > 4 || Math.abs(shownHeight() - height) > 4) {
      width = shownWidth();
      height = shownHeight();
      el.innerHTML = html(item, width, height);
    }
    if (animate) replay(el);
    stopRide = ride(el, item);
  };
  let timer = 0;
  const observer = new ResizeObserver(() => {
    clearTimeout(timer);
    if (!el.isConnected) return stop();
    timer = window.setTimeout(() => {
      if (current === null || !el.isConnected) return;
      if (Math.abs(shownWidth() - width) / width > 0.04 || Math.abs(shownHeight() - height) > 2) show(current, false);
    }, 150);
  });
  const stop = () => {
    clearTimeout(timer);
    observer.disconnect();
    stopRide?.();
    stopRide = null;
  };
  observer.observe(el);
  return { show, stop };
}

/** Plays the panel's swap animation again (the new road draws itself). */
function replay(panel: HTMLElement): void {
  panel.classList.remove('swap');
  void panel.offsetWidth;
  panel.classList.add('swap');
}

/**
 * A road's profile and its outline from above, tied together: a rider dot rides both while the
 * panel is on screen, and pointing at the profile or the map moves it there. The profile's x is
 * distance (read off its `.pline`), and the outline's points are evenly spaced along the road, so
 * one fraction of the way places the dot on both. `read` fills the readout for a fraction and
 * lights what goes with it. `frameMs`: the least time between two moves of the dot (the game's menus
 * draw at 30 fps, so the dot needs no more). Returns a stop function for when the road changes.
 */
function bindRide(panel: HTMLElement, outline: number[], seconds: number, frameMs: number, read: (f: number) => [string, string]): () => void {
  const svg = panel.querySelector<SVGSVGElement>('.climb-profile, .route-profile');
  const line = svg?.querySelector<SVGPathElement>('.pline');
  const rider = svg?.querySelector<SVGGElement>('.prider');
  const map = panel.querySelector<SVGSVGElement>('.road-outline');
  const mapRider = map?.querySelector<SVGGElement>('.o-rider');
  const kmLabel = panel.querySelector<HTMLElement>('[data-readout-km]');
  const valueLabel = panel.querySelector<HTMLElement>('[data-readout-value]');
  if (!svg || !line || !rider) return () => {};
  const nums = (line.getAttribute('d')?.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const xs = nums.filter((_, i) => i % 2 === 0);
  const ys = nums.filter((_, i) => i % 2 === 1);
  const x0 = xs[0];
  const span = xs[xs.length - 1] - x0;
  const lineY = (x: number) => {
    let i = 1;
    while (i < xs.length - 1 && xs[i] < x) i++;
    const t = xs[i] === xs[i - 1] ? 0 : (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
    return ys[i - 1] + (ys[i] - ys[i - 1]) * Math.max(0, Math.min(1, t));
  };
  const n = outline.length / 2 - 1;
  const show = (fraction: number) => {
    const f = Math.max(0, Math.min(1, fraction));
    const x = x0 + f * span;
    rider.setAttribute('transform', `translate(${x.toFixed(1)} ${lineY(x).toFixed(1)})`);
    if (mapRider && n > 0) {
      const at = f * n;
      const i = Math.min(n - 1, Math.floor(at));
      const t = at - i;
      const mx = outline[2 * i] + (outline[2 * i + 2] - outline[2 * i]) * t;
      const my = outline[2 * i + 1] + (outline[2 * i + 3] - outline[2 * i + 1]) * t;
      mapRider.setAttribute('transform', `translate(${mx.toFixed(1)} ${my.toFixed(1)})`);
    }
    const [km, value] = read(f);
    if (kmLabel) kmLabel.textContent = km;
    if (valueLabel) valueLabel.textContent = value;
  };
  let pointer: number | null = null;
  let fraction = 0;
  const point = (f: number) => {
    pointer = f;
    show(f);
  };
  const leave = () => {
    if (pointer !== null) fraction = pointer;
    pointer = null;
  };
  const onProfile = (event: PointerEvent) => {
    const b = svg.getBoundingClientRect();
    const x = ((event.clientX - b.left) / b.width) * svg.viewBox.baseVal.width;
    point(Math.max(0, Math.min(1, (x - x0) / span)));
  };
  svg.addEventListener('pointermove', onProfile);
  svg.addEventListener('pointerdown', onProfile);
  svg.addEventListener('pointerleave', leave);
  if (map && n > 0) {
    // On the map: the nearest point of the road to the pointer.
    const onMap = (event: PointerEvent) => {
      const m = map.getScreenCTM();
      if (!m) return;
      const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(m.inverse());
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i <= n; i++) {
        const d = (outline[2 * i] - p.x) ** 2 + (outline[2 * i + 1] - p.y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      point(best / n);
    };
    map.addEventListener('pointermove', onMap);
    map.addEventListener('pointerdown', onMap);
    map.addEventListener('pointerleave', leave);
  }
  show(0);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  let visible = false;
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false;
  });
  observer.observe(panel);
  let raf = 0;
  let last = performance.now();
  // Then a short pause at the finish before it starts again.
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    if (now - last < frameMs) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (visible && pointer === null) {
      fraction += dt / seconds;
      if (fraction > 1.12) fraction = 0;
      show(Math.min(1, fraction));
    }
  };
  raf = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(raf);
    observer.disconnect();
  };
}
