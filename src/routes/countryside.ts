import type { RouteDef } from './types';

/**
 * Which countryside objects each world has: crop fields, vineyards, hayracks, power lines,
 * wind turbines, a railway with its trains, desert rocks, and how its road signs look.
 *
 * The point is that worlds differ: no world has everything, and the rare things (wind turbines,
 * a railway) are in a few worlds only. Each choice fits the landscape the world is modelled on:
 * vines on the warm hills, wind turbines on open ridges and plateaus, a railway in the long flat
 * valleys, hayracks in the alpine farmland. Rules: docs/WORLD_OBJECTS.md.
 *
 * Real climbs and real routes are not listed: they get only what OpenStreetMap maps beside the
 * real road (src/routes/real/objects/, scripts/real-track/objects.mjs). Road signs go on every
 * road, by the road rules.
 */

export type CropKind = 'wheat' | 'maize' | 'rapeseed' | 'sunflower' | 'plough' | 'meadow';

/** How the road signs are drawn: European signs in km/h, British in mph, American yellow diamonds. */
export type SignStyle = 'eu' | 'uk' | 'us';

export interface Countryside {
  /** Crop fields on the flat land beside the road, 0..1 (1: every flat stretch that has room). */
  fields?: number;
  /** What grows in them, a crop listed twice twice as common. */
  crops?: CropKind[];
  /** Vineyards on the sunny slopes, 0..1. */
  vineyards?: number;
  /** Big vineyards: whole hillsides, not a plot or two. */
  bigVineyards?: boolean;
  /** Hayracks (kozolci) in the meadows: about this many per 10 km of road. */
  hayracks?: number;
  /** Power lines on lattice pylons that cross the road somewhere: at least this many. */
  powerLines?: number;
  /**
   * And one line every this many km of road, on long loops more (plains and valleys, where real
   * country is full of them; Domen, 2026-12-17). Unset: `powerLines` lines whatever the length.
   */
  powerLineEvery?: number;
  /** Wind turbines in one group on a ridge or plateau. 0: none. */
  windTurbines?: number;
  /** A railway on the flat valley floor, with a train now and then. */
  railway?: boolean;
  /** Desert rock formations, 0..1 (desert worlds only). */
  desertRocks?: number;
  /** A sandstone arch over the road (one, on a straight). */
  roadArch?: boolean;
  /** National speed limit outside towns (km/h, or mph with the 'uk' and 'us' styles). */
  ruralLimit?: number;
  signs?: SignStyle;
}

const ARABLE: CropKind[] = ['wheat', 'wheat', 'maize', 'rapeseed', 'plough', 'meadow'];
const SOUTHERN: CropKind[] = ['wheat', 'wheat', 'sunflower', 'sunflower', 'plough', 'maize'];
const NORTHERN: CropKind[] = ['wheat', 'maize', 'maize', 'rapeseed', 'plough', 'meadow', 'meadow'];
const ALPINE: CropKind[] = ['meadow', 'meadow', 'meadow', 'maize', 'wheat', 'plough'];
const DRY: CropKind[] = ['wheat', 'wheat', 'plough', 'sunflower'];

/**
 * The worlds a rider can pick in Free ride (generated loops and the landscape loops on real
 * roads), and the retired ones still ridden as Career stages.
 */
export const COUNTRYSIDE: Readonly<Record<string, Countryside>> = {
  // High Mountains
  alpine: { fields: 0.4, crops: ALPINE, hayracks: 2, powerLines: 2 },
  provence: { fields: 0.5, crops: SOUTHERN, vineyards: 0.5, powerLines: 2 },
  dolomite: { fields: 0.3, crops: ALPINE, powerLines: 2 },
  'apennine-spine': { fields: 0.5, crops: DRY, windTurbines: 7, powerLines: 2 },
  'haute-combe': { fields: 0.4, crops: ALPINE, powerLines: 2 },
  'jura-crest': { fields: 0.6, crops: ALPINE, windTurbines: 6, railway: true, powerLines: 2 },
  'lakewall-pass': { fields: 0.3, crops: ALPINE, powerLines: 3 },
  'lombardy-lakes': { fields: 0.3, crops: ARABLE, vineyards: 0.4, railway: true },
  'passo-del-cielo': { fields: 0.4, crops: ALPINE, hayracks: 2, powerLines: 2 },
  'pyrenean-crest': { fields: 0.4, crops: ALPINE, powerLines: 2 },
  'savoy-alps': { fields: 0.4, crops: ALPINE, railway: true, powerLines: 3 },
  'twin-cols': { fields: 0.3, crops: ALPINE, powerLines: 2 },
  'val-dargent': { fields: 0.6, crops: ALPINE, railway: true },
  // Green Hills
  lake: { fields: 0.7, crops: ARABLE, powerLines: 3, powerLineEvery: 9 },
  riviera: { fields: 0.3, crops: SOUTHERN, vineyards: 0.5, railway: true },
  lowlands: { fields: 1, crops: NORTHERN, windTurbines: 8, railway: true, powerLines: 3, powerLineEvery: 9 },
  'beech-plateau': { fields: 0.7, crops: ARABLE, hayracks: 1.5 },
  'belltower-hills': { fields: 0.6, crops: ARABLE, vineyards: 0.7, powerLines: 2 },
  'cellar-ridge': { fields: 0.8, crops: ARABLE, vineyards: 0.7, railway: true },
  'charcoal-woods': { fields: 0.5, crops: ARABLE, hayracks: 2, powerLines: 2 },
  'cypress-island': { fields: 0.4, crops: SOUTHERN, vineyards: 0.5 },
  'larch-gorge': { fields: 0.5, crops: ALPINE, hayracks: 3, railway: true },
  'lavender-ridge': { fields: 0.5, crops: SOUTHERN, vineyards: 0.6, powerLines: 2 },
  'rook-valleys': { fields: 0.6, crops: NORTHERN, railway: true, powerLines: 2 },
  'steepbank-valley': { fields: 0.5, crops: ARABLE, hayracks: 2, railway: true },
  'vintner-hills': { fields: 0.6, crops: ARABLE, vineyards: 1, bigVineyards: true, powerLines: 2 },
  // Limestone Hills
  tuscany: { fields: 0.7, crops: SOUTHERN, vineyards: 0.8 },
  corsica: { fields: 0.2, crops: DRY, powerLines: 2 },
  levante: { fields: 0.4, crops: DRY, vineyards: 0.4, windTurbines: 6 },
  'buzzard-hills': { fields: 0.5, crops: SOUTHERN, vineyards: 0.6, railway: true },
  'drystone-plateau': { fields: 0.6, crops: DRY, powerLines: 3 },
  'eagle-sierra': { fields: 0.7, crops: SOUTHERN, windTurbines: 8, powerLines: 2 },
  'hermit-sierra': { fields: 0.4, crops: DRY, powerLines: 2 },
  'shepherd-road': { fields: 0.7, crops: DRY, vineyards: 0.3, windTurbines: 6 },
  'stone-serpent': { fields: 0.3, crops: DRY, vineyards: 0.4 },
  'whitecrag-hill': { fields: 0.3, crops: DRY, vineyards: 0.3 },
  // Sprucelands
  normandy: { fields: 0.8, crops: NORTHERN, powerLines: 2, powerLineEvery: 9 },
  eifel: { fields: 0.6, crops: NORTHERN, windTurbines: 7 },
  flanders: { fields: 1, crops: NORTHERN, railway: true, powerLines: 3, powerLineEvery: 9 },
  'black-spruce': { fields: 0.3, crops: ALPINE, powerLines: 2 },
  'darkwater-shore': { fields: 0.3, crops: NORTHERN, powerLines: 3 },
  'hollow-lake': { fields: 0.4, crops: ALPINE, hayracks: 1.5 },
  'peatland-plateau': { fields: 0.2, crops: ['meadow'], powerLines: 2 },
  'reservoir-ridge': { fields: 0.4, crops: NORTHERN, powerLines: 3 },
  'twin-tarns': { fields: 0.3, crops: NORTHERN, railway: true },
  // Desert
  dunes: { desertRocks: 0.6, powerLines: 2 },
  'ember-fields': { desertRocks: 0.4 },
  'gypsum-gulches': { desertRocks: 1, roadArch: true },
  'red-mesa': { desertRocks: 1, roadArch: true, powerLines: 2 },
  'scarlet-escarpment': { desertRocks: 1, roadArch: true },
  'sunflat-basin': { desertRocks: 0.5, railway: true, powerLines: 2 },
  // Grasslands
  condroz: { fields: 0.8, crops: NORTHERN, powerLines: 2, powerLineEvery: 9 },
  limburg: { fields: 0.8, crops: NORTHERN, railway: true },
  'curlew-moor': { fields: 0.2, crops: ['meadow'], windTurbines: 8 },
  'granite-coves': { fields: 0.5, crops: NORTHERN, powerLines: 2 },
  'heron-estuary': { fields: 0.5, crops: ['meadow', 'meadow', 'maize'], windTurbines: 6 },
  // Retired loops, still ridden as Career stages.
  hills: { fields: 0.6, crops: ARABLE, vineyards: 1, bigVineyards: true },
  cielo: { fields: 0.4, crops: ALPINE, hayracks: 2, powerLines: 2 },
  twins: { fields: 0.3, crops: ALPINE, powerLines: 2 },
  jura: { fields: 0.6, crops: ALPINE, windTurbines: 6 },
  savoy: { fields: 0.4, crops: ALPINE, powerLines: 2 },
  hautecombe: { fields: 0.4, crops: ALPINE },
  lombardy: { fields: 0.3, crops: ARABLE, vineyards: 0.4 },
  apennine: { fields: 0.5, crops: DRY, powerLines: 2 },
  argent: { fields: 0.6, crops: ALPINE },
  pyrenees: { fields: 0.4, crops: ALPINE, powerLines: 2 },
  massif: { fields: 0.7, crops: ARABLE },
  ardennes: { fields: 0.6, crops: NORTHERN, powerLines: 2 },
  oakwood: { fields: 0.5, crops: ARABLE, hayracks: 1 },
  mistral: { fields: 0.5, crops: SOUTHERN, vineyards: 0.6 },
  larch: { fields: 0.5, crops: ALPINE, hayracks: 2 },
  cypress: { fields: 0.4, crops: SOUTHERN, vineyards: 0.5 },
  calobra: { fields: 0.2, crops: DRY },
  sicily: { fields: 0.6, crops: DRY },
  catalonia: { fields: 0.5, crops: SOUTHERN, vineyards: 0.5 },
  andalucia: { fields: 0.6, crops: SOUTHERN, powerLines: 2 },
  sierra: { fields: 0.3, crops: DRY },
  vosges: { fields: 0.3, crops: ALPINE, powerLines: 2 },
  glenmass: { desertRocks: 0.4 },
  canyon: { desertRocks: 1, roadArch: true },
  badlands: { desertRocks: 1 },
  highland: { fields: 0.2, crops: ['meadow'] },
  brittany: { fields: 0.5, crops: NORTHERN },
  galicia: { fields: 0.4, crops: ['meadow', 'maize'] },
};

/** A real road's sign style and limit outside towns, by its country (real routes carry it). */
export function realSignStyle(country: string | undefined): { signs: SignStyle; ruralLimit: number } {
  const c = country ?? '';
  if (/England|Scotland|Wales|United Kingdom/.test(c)) return { signs: 'uk', ruralLimit: 60 };
  if (/USA|United States/.test(c)) return { signs: 'us', ruralLimit: 55 };
  if (/France/.test(c)) return { signs: 'eu', ruralLimit: 80 };
  if (/Netherlands|Belgium/.test(c)) return { signs: 'eu', ruralLimit: 80 };
  return { signs: 'eu', ruralLimit: 90 };
}

/** The countryside of a generated world or landscape loop. Real roads have none here (see above). */
export function countrysideOf(def: RouteDef): Countryside {
  return COUNTRYSIDE[def.id] ?? {};
}
