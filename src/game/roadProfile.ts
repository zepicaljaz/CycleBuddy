// The side profile of the road pickers: the road as it is ridden, a slice every 25 to 100 m, each in
// the colour the ride's own profile gives that gradient (`gradeColor`, as `ProfileChart` in the HUD).
import { lapOrigin, REVERSE_SIDE_NAME, riddenClimbs, type Climb, type Route } from '../routes/route';
import { gradeColor } from '../ui/dom';
import { bindRide, escapeHtml as esc, f0, f1 } from '../ui/roadPanel';

/** A road measured for the panel: a climb from its start line to its top, or a whole lap. */
export interface RoadShape {
  name: string;
  kind: 'climb' | 'lap';
  lengthM: number;
  /** Heights evenly spaced along the road, metres. */
  heights: number[];
  /** Climb: the average gradient of each km (fraction). The last one is what is left, `lastKm` metres. */
  kms: number[];
  lastKm: number;
  /** Lap: its named climbs, as fractions of the way. */
  climbs: { name: string; from: number; to: number }[];
  /** The road from above: x, y pairs evenly spaced along it. */
  outline: number[];
}

/** What the colours mean, in the steps of `gradeColor`. `at` is a gradient inside each step. */
export const RIDE_GRADE_KEY: { label: string; at: number }[] = [
  { label: 'downhill', at: -0.05 },
  { label: 'flat to 2 %', at: 0 },
  { label: '2–5 %', at: 0.035 },
  { label: '5–8 %', at: 0.065 },
  { label: '8–11 %', at: 0.095 },
  { label: '11 % and more', at: 0.15 },
];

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

/** Slices of a profile: 25 m on a climb, up to 700 on a long lap (more than there are pixels to show). */
const slices = (lengthM: number): number => Math.round(Math.max(120, Math.min(700, lengthM / 25)));

function heightsAlong(route: Route, start: number, dir: number, lengthM: number): number[] {
  const n = slices(lengthM);
  // Not rounded: 10 cm over a 25 m slice is 0.4 %, enough to flicker between two colours.
  return Array.from({ length: n + 1 }, (_, k) => route.elevationAt(route.wrap(start + (dir * lengthM * k) / n)));
}

export function climbShape(route: Route, climb: Climb): RoadShape {
  const dir = climb.end < climb.start ? -1 : 1;
  const height = (m: number) => route.elevationAt(route.wrap(climb.start + dir * Math.min(m, climb.length)));
  // A last piece of a few metres would be a sliver with no gradient to speak of: it joins the km before it.
  const count = Math.max(1, Math.ceil((climb.length - 50) / 1000));
  const kms: number[] = [];
  for (let k = 0; k < count; k++) {
    const to = k === count - 1 ? climb.length : (k + 1) * 1000;
    kms.push((height(to) - height(k * 1000)) / (to - k * 1000));
  }
  return {
    name: climb.name,
    kind: 'climb',
    lengthM: climb.length,
    heights: heightsAlong(route, climb.start, dir, climb.length),
    kms,
    lastKm: climb.length - (count - 1) * 1000,
    climbs: [],
    // A point every 60 m or so, so the hairpins show.
    outline: roadOutline(route, { start: climb.start, end: climb.start + dir * climb.length }, Math.max(140, Math.round(climb.length / 60))),
  };
}

/** A whole lap, ridden this way round, from where that lap starts (`lapOrigin`). */
export function lapShape(route: Route, reverse: boolean): RoadShape {
  const dir = reverse ? -1 : 1;
  const origin = lapOrigin(route, dir);
  const L = route.length;
  const climbs = riddenClimbs(route, reverse).map((c) => {
    // The lap's start is never partway up a climb, so a climb's foot is always ahead of it.
    const from = (((dir * (c.start - origin)) % L) + L) % L;
    // Ridden in reverse every climb is a reverse side: the profile has room for the pass's name only.
    return { name: c.name.replace(REVERSE_SIDE_NAME, ''), from: from / L, to: Math.min(1, (from + c.length) / L) };
  });
  return {
    name: route.def.name,
    kind: 'lap',
    lengthM: L,
    heights: heightsAlong(route, origin, dir, L),
    kms: [],
    lastKm: 0,
    climbs,
    outline: roadOutline(route, { start: origin, end: origin + dir * L }, Math.max(160, Math.min(600, Math.round(L / 120)))),
  };
}

/**
 * The colour of each slice, by its own gradient as in the ride. A stretch under 50 m takes the colour
 * before it: on a steady 8 % the road would else flicker between orange and red.
 */
function sliceColours(shape: RoadShape): string[] {
  const p = shape.heights;
  const n = p.length - 1;
  const stepM = shape.lengthM / n;
  const out = Array.from({ length: n }, (_, i) => gradeColor((p[i + 1] - p[i]) / stepM));
  const least = Math.ceil(50 / stepM);
  for (let i = 1; i < n; ) {
    let end = i + 1;
    while (end < n && out[end] === out[i]) end++;
    if (out[i] !== out[i - 1] && end - i < least) out.fill(out[i - 1], i, end);
    i = end;
  }
  return out;
}

/** The first step of the list that leaves no more than `most` of them in `range`. */
const stepFor = (range: number, most: number, steps: readonly number[]): number => steps.find((s) => range / s <= most) ?? steps[steps.length - 1];

/** The profile, `W` × `H` px. Every size in it follows its width, so it is one drawing at every window size. */
export function roadProfileSvg(shape: RoadShape, W: number, H: number): string {
  const u = Math.max(10.5, Math.min(18, W / 56));
  const climb = shape.kind === 'climb';
  const left = 3.7 * u;
  const right = 0.9 * u;
  // Over a lap: two lines of climb names. Over a climb: the summit's height.
  const top = (climb ? 2.1 : 3.1) * u;
  // Under a climb: the average of each km, then the kilometres. Under a lap: the kilometres.
  const strip = climb ? 1.6 * u : 0;
  const base = H - 1.8 * u - strip;
  const p = shape.heights;
  const n = p.length - 1;
  const lo = Math.min(...p);
  const hi = Math.max(...p);
  // At least 300 m (400 m for a lap) from bottom to top, so a lake loop looks flat, as it rides.
  const span = Math.max(hi - lo, climb ? 300 : 400);
  const plot = base - top;
  // The lowest point stands a little over the bottom, so its colour shows.
  const foot = plot * 0.1;
  const x = (f: number) => left + f * (W - left - right);
  const y = (h: number) => base - foot - ((h - lo) / span) * (plot - foot);
  const at = (v: number) => v.toFixed(1);

  const colours = sliceColours(shape);
  const fills: string[] = [];
  let from = 0;
  let colour = colours[0];
  for (let i = 1; i <= n; i++) {
    const next = colours[i] ?? '';
    if (next === colour) continue;
    // Slices of one colour in a row are one piece.
    let ridge = '';
    for (let k = from; k <= i; k++) ridge += `L${at(x(k / n))} ${at(y(p[k]))}`;
    fills.push(`<path d="M${at(x(from / n))} ${at(base)}${ridge}L${at(x(i / n))} ${at(base)}Z" fill="${colour}"/>`);
    from = i;
    colour = next;
  }

  const grid: string[] = [];
  const stepH = stepFor(span, Math.max(2, Math.floor(plot / (1.9 * u))), [50, 100, 200, 250, 500, 1000]);
  for (let h = Math.ceil((lo - 1) / stepH) * stepH; y(h) >= top - 1; h += stepH) {
    grid.push(`<path d="M${at(left)} ${at(y(h))}H${at(W - right)}" class="dp-grid"/><text x="${at(left - 0.6 * u)}" y="${at(y(h) + 0.35 * u)}" class="dp-axis" text-anchor="end">${f0(h || 0)}</text>`);
  }
  const km = shape.lengthM / 1000;
  const stepKm = stepFor(km, (W - left - right) / (3.4 * u), [1, 2, 5, 10, 20]);
  const ticks: string[] = [];
  const endLabel = `${f1(km)} km`;
  for (let k = 0; k < km; k += stepKm) {
    const tx = x(k / km);
    if (k) grid.push(`<path d="M${at(tx)} ${at(top)}V${at(base)}" class="dp-grid"/>`);
    // A tick too close to the length at the end would print over it.
    if (tx < W - right - (endLabel.length * 0.6 + 1) * u) ticks.push(`<text x="${at(tx)}" y="${at(H - 0.5 * u)}" class="dp-axis" text-anchor="middle">${k}</text>`);
  }
  ticks.push(`<text x="${at(W - right)}" y="${at(H - 0.5 * u)}" class="dp-axis" text-anchor="end">${endLabel}</text>`);

  // The average of each km, in its colour.
  const cells = shape.kms.map((g, k) => {
    const x0 = x((k * 1000) / shape.lengthM);
    const x1 = x(Math.min(shape.lengthM, k === shape.kms.length - 1 ? shape.lengthM : (k + 1) * 1000) / shape.lengthM);
    const wide = x1 - x0;
    const pct = g * 100;
    const text = wide > 2.3 * u ? f1(pct) : wide > 1.3 * u ? f0(pct) : '';
    const c = gradeColor(g);
    return `<rect x="${at(x0)}" y="${at(base + 2)}" width="${at(Math.max(0, wide - 1))}" height="${at(strip - 3)}" fill="${c}"/>${
      text ? `<text x="${at((x0 + x1) / 2)}" y="${at(base + strip * 0.5 + 0.36 * u)}" class="dp-km${pct >= 8 || pct < -2 ? ' light' : ''}" text-anchor="middle">${text}</text>` : ''}`;
  });

  // Names stand on two or three levels over their tops. One with no free place is left out: its tick stays, and the table has it.
  const taken: { x0: number; x1: number; y: number }[] = [];
  const names = shape.climbs.map((c, k) => {
    let best = Math.min(n, Math.round(c.to * n));
    for (let j = Math.round(c.from * n); j <= Math.min(n, Math.round(c.to * n)); j++) if (p[j] > p[best]) best = j;
    const tx = x(best / n);
    const peak = y(p[best]);
    const name = shape.climbs.length > 2 ? c.name.replace(/^(Passo|Col de|Coll de|Côte de)\s+/, '') : c.name;
    const wide = (name.length * 0.72 + 0.4) * u;
    const anchor = tx - wide / 2 < left ? 'start' : tx + wide / 2 > W ? 'end' : 'middle';
    const x0 = anchor === 'start' ? tx : anchor === 'end' ? tx - wide : tx - wide / 2;
    const ty = [k % 2, 1 - (k % 2), 2].map((level) => peak - (0.9 + level * 1.25) * u)
      .find((v) => v > u && !taken.some((t) => x0 < t.x1 && x0 + wide > t.x0 && Math.abs(t.y - v) < 1.2 * u));
    const tick = `<path d="M${at(tx)} ${at(peak)}V${at(ty === undefined ? peak - 0.6 * u : ty + 0.3 * u)}" class="dp-tick"/>`;
    if (ty === undefined) return tick;
    taken.push({ x0, x1: x0 + wide, y: ty });
    return `${tick}<text x="${at(tx)}" y="${at(ty)}" class="dp-name" text-anchor="${anchor}">${esc(name)}</text>`;
  });

  const line = p.map((h, i) => `${i ? 'L' : 'M'}${at(x(i / n))} ${at(y(h))}`).join('');
  const heights = climb
    ? `<text x="${at(x(0) + 0.3 * u)}" y="${at(y(p[0]) - 1.1 * u)}" class="dp-end">${f0(p[0])} m</text><text x="${at(x(1))}" y="${at(y(p[n]) - 0.8 * u)}" class="dp-end" text-anchor="end">${f0(p[n])} m</text>`
    : '';
  const label = climb
    ? `${shape.name}: ${f1(km)} km from ${f0(p[0])} to ${f0(p[n])} m`
    : `${shape.name}: ${f1(km)} km, highest point ${f0(hi)} m`;
  return `<svg class="ride-profile" viewBox="0 0 ${W} ${H}" style="font-size:${at(u)}px" role="img" aria-label="${esc(label)}">
    ${grid.join('')}<g class="dp-fill">${fills.join('')}</g><path d="${line}" class="pline"/>${names.join('')}${heights}${cells.join('')}${ticks.join('')}
    <g class="prider"><circle r="${at(0.55 * u)}"/></g>
  </svg>`;
}

/** The rider dot on the profile and the map: km, gradient and height where it is. */
export function rideRoad(panel: HTMLElement, shape: RoadShape, frameMs: number): () => void {
  const p = shape.heights;
  const n = p.length - 1;
  // The gradient over about 100 m, so the number can be read as the dot passes.
  const reach = Math.max(1, Math.round((50 * n) / shape.lengthM));
  return bindRide(panel, shape.outline, shape.kind === 'climb' ? 14 : 24, frameMs, (f) => {
    const i = Math.min(n, Math.round(f * n));
    const a = Math.max(0, i - reach);
    const b = Math.min(n, i + reach);
    const grade = ((p[b] - p[a]) / (((b - a) * shape.lengthM) / n)) * 100;
    return [`km ${((f * shape.lengthM) / 1000).toFixed(1)}`, `${grade.toFixed(1).replace(/^-(0\.0)$/, '$1').replace('-', '−')} % · ${f0(p[i])} m`];
  });
}
