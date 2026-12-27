/**
 * The real climbs and real routes on the homepage: their profiles in the game's gradient colours
 * (`gradeColour`, the roadbook scale), outlines from above, and the short lines the page shows.
 * Every number comes from the game's data: the climbs' published per-km grades
 * (src/routes/real/climbs.json) and the outlines and heights in siteRoads.json
 * (scripts/site-roads.mjs). A climb with a long flat run-in is shown from its timed start.
 */
import { REAL_CLIMBS } from '../routes/real/data';
import type { RealClimb } from '../routes/real/types';
import { realRouteIds, routeStats } from '../routes/real/loops';
import { gradeColour } from '../ui/roadbook';
import SITE_ROADS from './siteRoads.json';

interface SiteRoads {
  climbs: Record<string, { outline: number[]; fromKm?: number }>;
  routes: Record<string, { outline: number[]; profile: number[]; climbs: { name: string; from: number; to: number }[] }>;
}
const ROADS = SITE_ROADS as SiteRoads;

/** The order on the page: grouped by country, the best known first. */
const CLIMB_ORDER = [
  'alpe-dhuez-bourg-doisans', 'ventoux-bedoin', 'tourmalet-luz', 'galibier-valloire', 'madeleine-la-chambre',
  'stelvio-prato', 'mortirolo-mazzo', 'zoncolan-ovaro', 'giau-selva', 'gavia-ponte-di-legno', 'tre-cime-misurina',
  'angliru-la-vega', 'covadonga-cangas', 'gamoniteiro-pola-de-lena', 'sa-calobra',
  'vrsic-kranjska-gora', 'mangart-log-pod-mangartom', 'krvavec-cerklje',
];

/**
 * One line per climb for the page, from its description in climbs.json. No race or rider names:
 * they would suggest an endorsement (docs/launch/MARKETING_PAGE.md).
 */
const CLIMB_LINES: Record<string, string> = {
  'alpe-dhuez-bourg-doisans': 'Steep ramps straight off the valley floor, then 21 numbered hairpins to the ski resort. One of the most famous summit finishes there is.',
  'ventoux-bedoin': 'Vineyards, then a long forest at 9–10 %, then out onto the white, treeless scree to the weather station at the top.',
  'tourmalet-luz': 'From Luz through the Gorge de Barèges and Barèges, then open high pasture to the pass at 2,115 m. Raced since 1910.',
  'galibier-valloire': 'From the centre of Valloire along the Valloirette, past Plan Lachat, and up the open road to 2,642 m.',
  'madeleine-la-chambre': 'Long and steady: forest, the resort of Saint-François-Longchamp, then pasture to the pass between Maurienne and Tarentaise.',
  'stelvio-prato': 'Out of the Vinschgau past Trafoi, then 48 numbered hairpins stacked up a bare wall below the Ortler glaciers, to 2,758 m.',
  'giau-selva': '29 numbered hairpins that barely leave 9–10 %, through larch forest and avalanche galleries to the meadows at 2,236 m.',
  'gavia-ponte-di-legno': 'Past Sant’Apollonia, then a narrow single-lane road with a tunnel high up and steep hairpins, to 2,621 m between glacial peaks.',
  'tre-cime-misurina': 'Short, with a brutal end: the last 4 km climb at 12–15 % to Rifugio Auronzo, under the three towers.',
  'angliru-la-vega': 'A normal mountain road for 6 km. Then 6.5 km that never drop below 11 %, on a narrow road with mist and cows.',
  'vrsic-kranjska-gora': 'Slovenia’s highest road pass: 24 numbered hairpins, several of them cobbled, past the Russian Chapel to 1,611 m.',
  'mangart-log-pod-mangartom': 'Slovenia’s highest road: over the Predel viaduct, then a balcony road with five unlit rock tunnels to 2,084 m.',
  'krvavec-cerklje': 'From Grad through Ambrož and Planina Jezerca to Plaža at 1,594 m. Steepest at the start, steep again at the finish.',
  'mortirolo-mazzo': 'A narrow, wooded road out of the Valtellina at Mazzo: 33 hairpins, mostly above 10 % with almost no rest, easing only near the pass at 1,852 m.',
  'zoncolan-ovaro': 'Gentle through Liariis, then about 6 km of wall at 13–16 % through the forest, and three short tunnels before the summit at 1,730 m.',
  'covadonga-cangas': 'From just below the sanctuary of Covadonga up into the Picos de Europa, past La Huesera and Lago Enol to Lago de la Ercina.',
  'gamoniteiro-pola-de-lena': 'Out of Pola de Lena towards La Cobertoria, then right onto a narrow road over open limestone, with ramps to 17 % up to the masts at 1,772 m.',
  'sa-calobra': 'From the little port up through limestone cliffs, round the knot where the road passes under itself, to the Coll dels Reis at 731 m.',
};

export interface SiteClimb {
  id: string;
  name: string;
  country: string;
  region: string;
  lengthKm: number;
  gain: number;
  avgGrade: number;
  maxGrade: number;
  hairpins: number;
  startElevation: number;
  summitElevation: number;
  kmGrades: number[];
  lastKmLength: number;
  line: string;
  /** The sites the profile was rebuilt from, as host names. */
  sources: string[];
  outline: number[];
}

/** Host names of the sources, without www and without the profile image hosts of a site already listed. */
function sourceHosts(urls: string[]): string[] {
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

export function siteClimbs(): SiteClimb[] {
  const byId = new Map(REAL_CLIMBS.map((c) => [c.id, c]));
  const out: SiteClimb[] = [];
  for (const id of CLIMB_ORDER) {
    const c = byId.get(id) as (RealClimb & { sources?: string[]; region?: string }) | undefined;
    const road = ROADS.climbs[id];
    if (!c || !road) continue;
    const climb: SiteClimb = {
      id,
      name: c.name.replace(/\s*\(.*\)$/, ''),
      country: c.country,
      region: c.region ?? '',
      lengthKm: c.lengthKm,
      gain: c.gain,
      avgGrade: c.avgGrade,
      maxGrade: c.maxGrade,
      hairpins: c.hairpins,
      startElevation: c.startElevation,
      summitElevation: c.summitElevation,
      kmGrades: c.kmGrades,
      lastKmLength: c.lastKmLength,
      line: CLIMB_LINES[id] ?? '',
      sources: sourceHosts(c.sources ?? []),
      outline: road.outline,
    };
    out.push(road.fromKm ? fromTimedStart(climb, road.fromKm) : climb);
  }
  return out;
}

/** The climb without the run-in before its clock starts, `km` whole kilometres up the profile. */
function fromTimedStart(c: SiteClimb, km: number): SiteClimb {
  const startElevation = Math.round(climbHeights(c)[km].y);
  const lengthKm = c.lengthKm - km;
  const gain = c.summitElevation - startElevation;
  return { ...c, lengthKm, startElevation, gain, avgGrade: Math.round(gain / lengthKm) / 10, kmGrades: c.kmGrades.slice(km) };
}

export interface SiteRoute {
  id: string;
  name: string;
  description: string;
  country: string;
  region: string;
  lengthKm: number;
  ascent: number;
  difficulty: string;
  outline: number[];
  profile: number[];
  climbs: { name: string; from: number; to: number }[];
}

export function siteRoutes(): SiteRoute[] {
  const out: SiteRoute[] = [];
  for (const id of realRouteIds()) {
    const row = routeStats(id) as (ReturnType<typeof routeStats> & { country?: string; region?: string; description?: string; difficulty?: string }) | undefined;
    const road = ROADS.routes[id];
    if (!row || !road) continue;
    out.push({
      id,
      name: row.name,
      description: row.description ?? '',
      country: row.country ?? '',
      region: row.region ?? '',
      lengthKm: row.length / 1000,
      ascent: row.ascent,
      difficulty: row.difficulty ?? '',
      outline: road.outline,
      profile: road.profile,
      climbs: road.climbs,
    });
  }
  // Mountain routes first: the passes sell the idea best.
  const rank: Record<string, number> = { mountain: 0, epic: 0, hilly: 1, medium: 1, flat: 2 };
  return out.sort((a, b) => (rank[a.difficulty] ?? 1) - (rank[b.difficulty] ?? 1) || b.ascent - a.ascent);
}

/** Heights at the start of each km and at the top, from the published grades. */
export function climbHeights(c: SiteClimb): { km: number; y: number }[] {
  const pts = [{ km: 0, y: c.startElevation }];
  let km = 0;
  let y = c.startElevation;
  c.kmGrades.forEach((g, i) => {
    const len = i === c.kmGrades.length - 1 ? c.lastKmLength : 1;
    km += len;
    y += (g / 100) * len * 1000;
    pts.push({ km, y });
  });
  // The grades are rounded; land on the published summit.
  const drift = c.summitElevation - y;
  return pts.map((p, i) => ({ km: p.km, y: p.y + (drift * i) / (pts.length - 1) }));
}

const f0 = (v: number) => Math.round(v).toLocaleString('en-GB');
const f1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1);

/**
 * A climb's profile as race roadbooks draw it: each km filled in its gradient's colour, its % on
 * the km, height on the left. `data-km` on each piece lets the page point at it; the rider dot
 * (`.prider`) is moved along `.pline` by the page (src/site/home.ts, bindRide). `W` and `H` are the
 * drawing's size: the page draws it at the size it is shown (home.ts), so its text keeps its size.
 */
export function climbProfileSvg(c: SiteClimb, W = 720, H = Math.round(Math.max(170, Math.min(210, W * 0.27)))): string {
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
export function routeProfileSvg(r: SiteRoute, W = 720, H = Math.round(Math.max(160, Math.min(190, W * 0.24)))): string {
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
  const tags = r.climbs.map((cl, k) => {
    const i = Math.min(n, Math.round(cl.to * n));
    // The top: the highest sample inside the climb.
    let best = i;
    for (let j = Math.round(cl.from * n); j <= i; j++) if (p[j] > p[best]) best = j;
    const tx = x(best);
    const anchor = tx < 120 ? 'start' : tx > W - 120 ? 'end' : 'middle';
    const ty = y(p[best]) - 12 - (k % 2) * 16;
    const name = W < 800 && r.climbs.length > 2 ? cl.name.replace(/^(Passo|Col de|Coll de|Côte de)\s+/, '') : cl.name;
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

export { f0 as fmtInt, f1 as fmtOne };
