/**
 * The real climbs and real routes on the homepage: their data and the short lines the page shows.
 * The panel itself (profile, road from above) is drawn by ui/roadPanel.ts, which the game's road
 * pickers use too.
 * Every number comes from the game's data: the climbs' published per-km grades
 * (src/routes/real/climbs.json) and the outlines and heights in siteRoads.json
 * (scripts/site-roads.mjs). A climb with a long flat run-in is shown from its timed start.
 */
import { REAL_CLIMBS } from '../routes/real/data';
import type { RealClimb } from '../routes/real/types';
import { realRouteIds, routeStats } from '../routes/real/loops';
import { climbHeights, sourceHosts, type ClimbShape, type RouteShape } from '../ui/roadPanel';
import SITE_ROADS from './siteRoads.json';

interface SiteRoads {
  climbs: Record<string, { outline: number[]; fromKm?: number }>;
  routes: Record<string, { outline: number[]; profile: number[]; climbs: { name: string; from: number; to: number }[] }>;
}
const ROADS = SITE_ROADS as SiteRoads;

/** The order on the page: grouped by country, the best known first. */
const CLIMB_ORDER = [
  'alpe-dhuez-bourg-doisans', 'ventoux-bedoin', 'tourmalet-luz', 'galibier-valloire', 'madeleine-la-chambre',
  'bonette-jausiers', 'loze-brides-les-bains', 'hautacam-ayros-arbouix',
  'stelvio-prato', 'mortirolo-mazzo', 'zoncolan-ovaro', 'giau-selva', 'gavia-ponte-di-legno', 'tre-cime-misurina',
  'monte-grappa-semonzo', 'fedaia-caprile',
  'angliru-la-vega', 'covadonga-cangas', 'gamoniteiro-pola-de-lena', 'sa-calobra', 'los-machucos-bustablado',
  'bola-del-mundo-navacerrada',
  'furka-oberwald',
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
  'bonette-jausiers': 'From Jausiers through larch woods into bare rock, past the old barracks at Restefond, then a one-way loop round the Cime up to 2,802 m.',
  'loze-brides-les-bains': 'Through Les Allues to Méribel, then 7 km of car-free bike path over the ski slopes, with ramps of 15–20 %, to 2,304 m.',
  'hautacam-ayros-arbouix': 'A dead-end road whose gradient never settles: ramps of 14 % follow easy stretches, and the hardest three kilometres come after Saint-André.',
  'monte-grappa-semonzo': 'Twenty tight hairpins out of Semonzo, a shelf cut in the rock with two short tunnels, then open pasture to the war memorial on the summit.',
  'fedaia-caprile': 'Past Sottoguda to Malga Ciapela, then 3 km of almost straight road at 11–13 % under the Marmolada, to the lake at 2,057 m.',
  'los-machucos-bustablado': 'A narrow farm lane from Bustablado with ramps of up to 28 %, some on grooved concrete, past beech woods to the statue of the Pasiega cow.',
  'bola-del-mundo-navacerrada': 'Pine forest to the Puerto de Navacerrada, then 3.2 km of closed concrete track with ramps of 20 %, up to the red and white masts.',
  'furka-oberwald': 'Up the young Rhône to Gletsch, then long hairpins past the Hotel Belvédère and the Rhône Glacier to the pass at 2,429 m.',
};

export interface SiteClimb extends ClimbShape {
  id: string;
  country: string;
  region: string;
  maxGrade: number;
  hairpins: number;
  line: string;
  /** The sites the profile was rebuilt from, as host names. */
  sources: string[];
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

export interface SiteRoute extends RouteShape {
  id: string;
  description: string;
  country: string;
  region: string;
  ascent: number;
  difficulty: string;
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

export { climbHeights, climbProfileSvg, escapeHtml, f0 as fmtInt, f1 as fmtOne, GRADE_KEY, outlineSvg, routeProfileSvg } from '../ui/roadPanel';
