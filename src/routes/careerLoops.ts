import type { StageSegment } from './careerWorlds';

/**
 * Career stages on the real Free ride loops (routes/real/loops.ts). These loops replaced the
 * invented worlds the stages used to ride (regions.ts `RETIRED_ROUTES`, decided 2026-12-17).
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
];
