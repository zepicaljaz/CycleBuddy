import type { StageSegment } from './careerWorlds';

/**
 * Career stages on the real Free ride loops (routes/real/loops.ts). These loops replaced the
 * invented worlds the stages used to ride (regions.ts `RETIRED_ROUTES`, decided 2026-12-17; the
 * 13 replaced on 2026-12-18 followed, see below).
 *
 * A stage is a stretch of one lap, `fromM` to `toM` in metres. It never crosses the loop's start
 * line: the race code expects the finish further along the road than the start. Summit finishes
 * end exactly at a climb's top (the end of its section in the loop file); a valley finish ends
 * in the valley after it. Flat sprint stages use only stretches with no listed climb.
 *
 * Loop and climb names come from the loop files. The figures in the comments are the loop's own
 * (section starts in km, climbs as length and gain); `career.test.ts` checks every stage.
 */
const loop = (world: string) => (
  id: string,
  fromM: number,
  toM: number,
  kind: StageSegment['kind'],
  finish: StageSegment['finish'],
  name: string,
): StageSegment => ({ id, world, fromM, toM, kind, finish, name });

// Lavender Ridge, 28.9 km: valley 0, Col des Abeilles 8.7 (4.0 km, 282 m), ridge 12.7,
// Cote du Vieux Moulin 19.9 (2.0 km, 145 m), descent 21.9.
const lav = loop('lavender-ridge');
// Val d'Argent, 43.4 km: valley 0, Col des Brumes 9.7 (4.5 km, 370 m), descent 14.2,
// Col du Coteau 18.5 (2.5 km, 169 m), valley 21.0, Mur de Lune 29.2 (6.1 km, 445 m), descent 35.3.
const arg = loop('val-dargent');
// Hermit Sierra, 31.2 km: descent 0, Coll del Ermita 4.9 (3.7 km, 207 m), ridge 8.6,
// La Paret Seca 13.5 (2.2 km, 145 m), rolling 15.7, Coll dels Corbs 22.9 (4.4 km, 217 m), descent 27.3.
const her = loop('hermit-sierra');
// Pyrenean Crest, 52.1 km: plateau 0, Collet du Port 7.2 (5.0 km, 247 m), descent 12.2,
// Col du Crest 15.3 (9.0 km, 380 m), plateau 24.2, Pas del Foc 28.2 (3.5 km, 190 m),
// descent 31.7, Port del Foc 41.3 (5.1 km, 269 m), descent 46.3.
const pyr = loop('pyrenean-crest');
// Rook Valleys, 37.7 km: valley 0 (19 km, flat), Cote du Corbeau 19.0 (3.4 km, 187 m),
// Cote de la Carriere 25.7 (3.0 km, 175 m), Mur du Lavoir 32.5 (3.5 km, 188 m), descent 36.0.
const rook = loop('rook-valleys');
// Ember Fields, 19.4 km: four 2 km climbs of 95 m (Cinder Rise 1.6, Ash Step 6.4,
// Clinker Hill 11.2, Caldera Lip 16.0) with descents between.
const emb = loop('ember-fields');
// Granite Coves, 29.8 km: coast 0, Cote du Granit 6.0 (4.0 km, 255 m), descent 10.0 (10.8 km),
// Cote des Ajoncs 20.9 (4.0 km, 255 m), descent 24.9.
const gra = loop('granite-coves');
// Black Spruce Cols, 40.4 km: Col de la Mousse 1.5 (4.0 km, 176 m), Cote de la Source 11.6
// (1.5 km, 71 m), valley 13.1 (11.1 km), Col des Sangliers 24.3 (6.7 km, 451 m), descent 31.0,
// Rampe des Myrtilles 37.9 (1.5 km, 77 m).
const spr = loop('black-spruce');
// Jura Crest, 32.0 km: valley 0 (11.4 km), Cret du Jura 11.4 (9.4 km, 738 m), descent 20.8.
const jura = loop('jura-crest');
// Beech Plateau, 37.2 km: Cote des Hetres 4.4, Pas du Renard 10.2 (3.5 km, 206 m),
// plateau 13.7 (17.0 km, flat), Col de la Clairiere 30.7, Cote du Hibou 34.7.
const beech = loop('beech-plateau');
// Savoy Alps, 39.3 km: valley 0, Col du Lac 7.2 (2.6 km, 130 m), valley 9.8,
// Col de la Neige 18.7 (8.5 km, 433 m), Aiguille Blanche 29.0 (4.7 km, 335 m), descent 33.7.
const sav = loop('savoy-alps');
// Lombardy Lakes, 33.4 km: lake 0 (9.4 km), Madonna del Lago 9.4 (4.9 km, 443 m), descent 14.3,
// Passo di Rovere 20.7 (5.0 km, 444 m), descent 25.7.
const lom = loop('lombardy-lakes');
// Apennine Spine, 49.9 km: valley 0 (16.7 km), Colle Alto 16.7 (10.3 km, 562 m), descent 26.9,
// Passo del Corvo 32.2 (4.1 km, 315 m), descent 36.3.
const ape = loop('apennine-spine');
// Shepherd Road, 56.8 km: Salita del Gregge 9.5 (2.5 km, 146 m), Sella Bianca 18.1 (2.5 km,
// 147 m), Costa del Pastore 28.2 (3.6 km, 172 m), Monte Asciutto 40.4 (8.4 km, 367 m), descent 48.8.
const she = loop('shepherd-road');
// Buzzard Hills, 36.2 km: coast 0 (16.9 km, flat), Coll de l Aligot 16.9 (5.5 km, 271 m), descent 22.5.
const buz = loop('buzzard-hills');
// Heron Estuary, 25.9 km: estuary 0 (12.6 km), Alto da Garza 12.6 (3.0 km, 205 m), descent 15.7.
const est = loop('heron-estuary');
// Eagle Sierra, 35.2 km: valley 0, Puerto del Aguila 9.8 (3.6 km, 189 m), valley 13.5,
// Puerto de las Cabras 23.3 (4.0 km, 218 m), descent 27.3.
const eag = loop('eagle-sierra');
// Haute Combe, 15.7 km: valley 0, Col du Plan 5.9 (5.2 km, 394 m), descent 11.1.
const combe = loop('haute-combe');
// Curlew Moor, 25.3 km: flat all the way.
const moor = loop('curlew-moor');
// Stone Serpent, 41.3 km: coast road 0 (29.2 km, flat, falling), Monte del Serpente 29.2
// (7.8 km, 671 m), descent 37.0.
const ser = loop('stone-serpent');
// Gypsum Gulches, 30.6 km: rolling desert road, no listed climb.
const gyp = loop('gypsum-gulches');
// Vintner Hills (shown as Vineyard Hills), 53.8 km: valley 0, Bric Rosso 8.4 (3.9 km, 263 m),
// rolling 12.3, Salita del Torchio 17.1 (4.1 km, 258 m), descent 21.1 (Pieve Alta 22.2),
// Costa dei Noccioli 32.4 (3.1 km, 190 m), descent 35.4, Bric del Campanile 43.4 (3.5 km, 223 m),
// descent 46.9.
const vin = loop('vintner-hills');

// The 13 invented loops Free ride replaced on 2026-12-18 were laid on real roads with the old loop's
// length and side profile, so their stages moved across unchanged: each window is the old one,
// carried over climb by climb (every old climb's foot and top land on the new climb's foot and
// top, the road between scaled to fit). Same segment ids and kinds; a stage named after a climb
// takes the new climb's name.
// Polder Lanes (was Lowlands), 46.5 km: flat 0, Harbour Rise 22.5 (1.6 km, 60 m), Dike Top 25.9
// (1.5 km, 60 m), flat to the line.
const pol = loop('polder-lanes');
// Dolomite Crown, 72.0 km: valley 0 (27.5 km), Sella Chiara 27.5 (3.2 km, 203 m), Passo Nevoso
// 37.2 (3.6 km, 247 m), Forcella Rosa 48.4 (3.8 km, 268 m), Sella Grigia 54.7 (3.6 km, 265 m),
// Monte Grigio 60.7 (4.8 km, 369 m), descent 65.5.
const dol = loop('dolomite-crown');
// Flanders Lanes, 51.7 km: Berg van Zand 4.9, Muur van Kerk 8.3, Kop van Eik 12.2, Paterheuvel
// 16.1, Oude Kassei 20.4, Kapelberg 24.2 (0.6 to 1.2 km, 55 to 81 m each), lanes to the line.
const fla = loop('flanders-lanes');
// Almond Coast (was Levante), 77.9 km: coast 0, Col del Far 18.7 (5.5 km, 369 m), Costa Alta 27.0
// (4.1 km, 277 m), coast 31.1, Cap de Marina 52.3 (3.9 km, 281 m), coast 56.1.
const alm = loop('almond-coast');
// Spruce Rim (was Normandy), 66.6 km: flat 0, Spruce Ridge 24.3 (2.5 km, 156 m), Rim Climb 41.5
// (2.7 km, 185 m), flat 44.2.
const rim = loop('spruce-rim');
// Cypress Ridges (was Tuscany), 65.2 km: valley 0, Poggio Alto 23.1 (2.8 km, 186 m), Colle di
// Vino 40.7 (3.5 km, 240 m), valley 44.2.
const cyp = loop('cypress-ridges');
// Wall Lanes (was Limburg), 60.6 km: ten 500 m walls of 37 to 50 m: Mergelwand 5.6, Kalkberg 6.6,
// Heuvelwand 7.5, Akkerberg 18.8, Leemberg 23.0, Wijnberg 33.7, Beekwand 34.6, Molenberg 35.5,
// Bronberg 46.4, Kruisberg 49.8.
const wall = loop('wall-lanes');
// Gritstone Circuit (was Condroz), 41.2 km: Gritstone Wall 6.3 (0.3 km, 27 m), Moor Edge 12.5
// (0.6 km, 42 m), Cairn Ramp 27.6 (0.5 km, 42 m), Heather Rise 28.6 (1.6 km, 77 m).
const grit = loop('gritstone-circuit');
// Headland Run (was Corsica), 67.0 km: ten short capes: Cape Rise 4.7, Punta Brava 5.5, Cove Wall
// 17.4, Lighthouse Ramp 20.9, Cliff Road 28.1, Gull Rise 39.4, Quarry Wall 39.9, Sea Pass 48.2,
// Bell Cape 51.3, Dune Kicker 57.2 (0.3 to 0.8 km, 22 to 52 m each).
const head = loop('headland-run');
// Timber Ramps (was Eifel), 49.0 km: eight ramps of 13 to 37 m: Honberg 4.6, Pinnerberg 5.1,
// Wolfsberg 14.7, Krausberg 17.9, Muhlenberg 23.9, Hochstein 24.6, Drachenberg 36.2, Kasberg 38.5.
const tim = loop('timber-ramps');

export const LOOP_SEGMENTS: StageSegment[] = [
  lav('lav-tt', 3500, 8500, 'tt', 'sprint', 'Town time trial'),
  lav('lav-moulin', 0, 21896, 'road', 'hill', 'Cote du Vieux Moulin'),
  lav('lav-ridge', 0, 28909, 'road', 'hill', 'Over the ridge'),

  arg('arg-tt', 3100, 8100, 'tt', 'sprint', 'Valley time trial'),
  arg('arg-coteau', 0, 20990, 'road', 'hill', 'Col du Coteau'),
  arg('arg-after', 0, 29248, 'road', 'hill', 'After Col du Coteau'),
  arg('arg-lune', 7000, 35326, 'road', 'mountain', 'Mur de Lune'),

  her('her-tt', 17700, 22700, 'tt', 'sprint', 'Evening time trial'),
  her('her-paret', 0, 15694, 'road', 'hill', 'La Paret Seca'),
  her('her-corbs', 8594, 27296, 'road', 'mountain', 'Coll dels Corbs'),
  her('her-sierra', 0, 27296, 'road', 'mountain', 'Three cols to the Corbs'),
  her('her-run', 15694, 31218, 'road', 'hill', 'Mas del Vent'),

  pyr('pyr-crest', 0, 24248, 'road', 'mountain', 'Col du Crest'),
  pyr('pyr-after', 0, 28180, 'road', 'hill', 'After Col du Crest'),
  pyr('pyr-foc', 15262, 46318, 'road', 'mountain', 'Port del Foc'),
  pyr('pyr-pas', 24248, 41256, 'road', 'hill', 'Pas del Foc'),

  rook('rook-run', 0, 18982, 'road', 'sprint', 'Valley road'),
  rook('rook-arrow', 12000, 36034, 'road', 'hill', 'Mur du Lavoir'),
  rook('rook-peak', 8000, 37744, 'road', 'hill', 'Three ridges'),

  emb('emb-caldera', 0, 18018, 'road', 'hill', 'Caldera Lip'),

  gra('gra-granit', 0, 20850, 'road', 'hill', 'Cote du Granit'),
  gra('gra-ajoncs', 0, 24850, 'road', 'hill', 'Cote des Ajoncs'),

  spr('spr-tt', 13900, 18900, 'tt', 'sprint', 'Forest time trial'),
  spr('spr-valley', 0, 24266, 'road', 'hill', 'Sawmill valley'),
  spr('spr-sangliers', 5536, 30994, 'road', 'mountain', 'Col des Sangliers'),
  spr('spr-myrtilles', 24266, 39402, 'road', 'hill', 'Rampe des Myrtilles'),

  jura('jura-cret', 0, 20804, 'road', 'mountain', 'Cret du Jura'),
  jura('jura-over', 0, 31995, 'road', 'hill', 'Over the Cret du Jura'),

  beech('beech-run', 13664, 30684, 'road', 'sprint', 'Plateau run'),

  sav('sav-tt', 13700, 18700, 'tt', 'sprint', 'Alpine time trial'),
  sav('sav-valley', 0, 18730, 'road', 'hill', 'Savoy valley'),
  sav('sav-neige', 9762, 27262, 'road', 'mountain', 'Col de la Neige'),
  sav('sav-blanche', 18000, 33692, 'road', 'mountain', 'Aiguille Blanche'),

  lom('lom-tt', 4100, 9100, 'tt', 'sprint', 'Lake time trial'),
  lom('lom-madonna', 0, 20686, 'road', 'hill', 'Madonna del Lago'),
  lom('lom-rovere', 9426, 25702, 'road', 'mountain', 'Passo di Rovere'),

  ape('ape-corvo', 16662, 36278, 'road', 'mountain', 'Passo del Corvo'),

  she('she-tt', 49900, 54900, 'tt', 'sprint', 'Harbour time trial'),
  she('she-coast', 0, 18058, 'road', 'hill', 'Coast road'),
  she('she-asciutto', 18058, 48808, 'road', 'mountain', 'Monte Asciutto'),
  she('she-end', 40410, 56754, 'road', 'hill', 'Down to Rocca Bassa'),

  buz('buz-coast', 0, 16926, 'road', 'sprint', 'Pine coast'),
  buz('buz-tt', 11900, 16900, 'tt', 'sprint', 'Coast time trial'),
  buz('buz-descent', 16926, 36163, 'road', 'hill', 'Coll de l Aligot'),

  est('est-tt', 1600, 6600, 'tt', 'sprint', 'Ria time trial'),
  est('est-garza', 0, 15652, 'road', 'hill', 'Alto da Garza'),

  eag('eag-tt', 4400, 9400, 'tt', 'sprint', 'Town time trial'),
  eag('eag-aguila', 0, 23284, 'road', 'hill', 'Puerto del Aguila'),
  eag('eag-cabras', 0, 27284, 'road', 'mountain', 'Puerto de las Cabras'),

  combe('combe-plan', 0, 15708, 'road', 'hill', 'Col du Plan'),

  moor('moor-lap', 0, 25330, 'road', 'sprint', 'Moor circuit'),

  ser('ser-coast', 9000, 29182, 'road', 'sprint', 'Shore road'),
  ser('ser-climb', 14000, 36976, 'road', 'mountain', 'Monte del Serpente'),

  gyp('gyp-run', 15500, 30556, 'road', 'sprint', 'Gypsum desert'),

  vin('vin-campanile', 22200, 53808, 'road', 'hill', 'Bric del Campanile'),

  pol('low-tt', 0, 4415, 'tt', 'sprint', 'Harbour time trial'),
  pol('low-a', 4415, 22534, 'road', 'sprint', 'Plain of the north'),
  pol('low-b', 29059, 46522, 'road', 'sprint', 'Dike road'),

  dol('dol-tt', 0, 4721, 'tt', 'sprint', 'Lake time trial'),
  dol('dol-valley', 4721, 22657, 'road', 'sprint', 'Crown valley'),
  dol('dol-nevoso', 22657, 40832, 'road', 'hill', 'Passo Nevoso'),
  dol('dol-rosa', 33038, 52132, 'road', 'hill', 'Forcella Rosa'),
  dol('dol-grigio', 48354, 65542, 'road', 'mountain', 'Monte Grigio'),

  fla('fla-monument', 0, 28899, 'road', 'sprint', 'Bergs to the square'),
  fla('fla-berg', 5820, 24848, 'road', 'hill', 'Kapelberg'),
  fla('fla-semi', 8838, 36980, 'road', 'sprint', 'Lanes of the south'),
  fla('fla-north', 32238, 51742, 'road', 'sprint', 'North lanes'),

  alm('lev-coast', 0, 18738, 'road', 'sprint', 'Sea road'),
  alm('lev-far', 13023, 31144, 'road', 'hill', 'Col del Far'),
  alm('lev-town', 33973, 52252, 'road', 'sprint', 'Bay town'),
  alm('lev-bay', 60136, 77894, 'road', 'sprint', 'Long bay'),

  rim('nor-tt', 0, 5164, 'tt', 'sprint', 'Forest time trial'),
  rim('nor-sprint', 5164, 24250, 'road', 'sprint', 'Rim run-in'),
  rim('nor-falaise-tt', 41504, 44230, 'tt', 'mountain', 'Rim Climb'),
  // Ends 1.6 km sooner on the flat than the carried-over 54390: the real road climbs a little less
  // here, and the stage keeps its medium band (about 156 m per 10 km, as before).
  rim('nor-hilly', 24250, 52810, 'road', 'hill', 'After the Rim Climb'),
  rim('nor-coast', 47753, 66586, 'road', 'sprint', 'Rim road'),

  cyp('tus-tt', 0, 4948, 'tt', 'sprint', 'Town time trial'),
  cyp('tus-sprint', 4948, 23056, 'road', 'sprint', 'Vineyard run-in'),
  cyp('tus-poggio', 4948, 25856, 'road', 'hill', 'Poggio Alto'),
  cyp('tus-hill', 23056, 44238, 'road', 'hill', 'Colle di Vino'),
  cyp('tus-home', 48026, 65172, 'road', 'sprint', 'Home straight'),

  wall('lim-early', 0, 19276, 'road', 'hill', 'Akkerberg'),
  wall('lim-chain', 0, 23522, 'road', 'hill', 'Leemberg'),
  wall('lim-bergs', 13947, 35994, 'road', 'hill', 'Molenberg'),
  wall('lim-slena', 29251, 50306, 'road', 'hill', 'Kruisberg'),
  wall('lim-south', 24025, 56346, 'road', 'hill', 'Southern walls'),
  wall('lim-late', 36492, 60568, 'road', 'hill', 'Bronberg'),

  grit('con-all', 0, 30206, 'road', 'hill', 'Heather Rise'),
  grit('con-early', 0, 27610, 'road', 'hill', 'Moor Edge'),
  grit('con-late', 13688, 31902, 'road', 'hill', 'Heather Rise'),
  grit('con-trio', 6951, 31902, 'road', 'hill', 'After Heather Rise'),
  grit('con-home', 20171, 41152, 'road', 'hill', 'Home ramps'),

  head('cor-north', 0, 28096, 'road', 'hill', 'Northern capes'),
  head('cor-cape', 12777, 29625, 'road', 'hill', 'Cape ramps'),
  head('cor-pair', 21967, 48186, 'road', 'hill', 'Cliff Road and Quarry Wall'),
  head('cor-south', 41181, 57672, 'road', 'hill', 'Southern capes'),
  head('cor-east', 49034, 67022, 'road', 'hill', 'Dune Kicker'),

  tim('eif-east', 0, 17912, 'road', 'hill', 'Eastern ramps'),
  tim('eif-north', 0, 23932, 'road', 'hill', 'Northern ramps'),
  tim('eif-mid', 5861, 31791, 'road', 'hill', 'Middle ramps'),
  tim('eif-south', 18352, 49014, 'road', 'hill', 'Southern ramps'),
  tim('eif-west', 25592, 49014, 'road', 'hill', 'Western ramps'),
];
