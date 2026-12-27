import type { Biome, RockTone, RouteDef } from './types';

/**
 * What the retaining walls on a road are built of. Such walls are normally laid in the rock the road
 * is cut into, so each road lists the stone of its own hills; every hairpin picks one of the list
 * (a name listed twice is twice as common). The colours are in world/retainingWallMesh.ts.
 *
 * No source was found that describes the walls themselves on these roads. The real roads follow the
 * documented local rock: the sourced `sceneryNote` of the climb in climbs.json, plus, for the two
 * without one, https://en.wikipedia.org/wiki/Cantabrian_Mountains (Angliru, Sierra del Aramo:
 * limestone) and https://en.wikipedia.org/wiki/Kamnik%E2%80%93Savinja_Alps (Krvavec: Southern
 * Limestone Alps). Generated worlds follow the landscape they are drawn after.
 */
export const WALL_STONES = ['limestone', 'cream', 'grey', 'granite', 'slate', 'basalt', 'brown', 'rust', 'ochre', 'redstone', 'mossy'] as const;
export type WallStone = (typeof WALL_STONES)[number];

const ROADS: Record<string, readonly WallStone[]> = {
  // Real roads.
  'vrsic-kranjska-gora': ['limestone', 'limestone', 'grey'], // dolomite over grey limestone
  'stelvio-prato': ['rust', 'grey', 'rust', 'slate'], // quartz phyllite, dolomite on top
  'mortirolo-mazzo': ['grey', 'slate', 'rust'], // Edolo schists: mica schist and phyllite
  'gavia-ponte-di-legno': ['slate', 'grey', 'rust', 'slate', 'granite'], // mostly phyllite and mica schist, less gneiss and granite
  'alpe-dhuez-bourg-doisans': ['granite', 'grey', 'granite', 'rust'], // crystalline: gneiss, granite, schist
  'ventoux-bedoin': ['cream', 'limestone'], // bare limestone
  'tourmalet-luz': ['slate', 'grey', 'slate'], // Palaeozoic schist
  'galibier-valloire': ['grey', 'slate', 'rust'], // grey calc-schist, quartzite, flysch
  'madeleine-la-chambre': ['slate', 'slate', 'grey'], // Aalenian clay shales with limier bands
  'giau-selva': ['limestone', 'cream'], // dolomite
  'tre-cime-misurina': ['limestone', 'cream'], // dolomite (Dolomia Principale)
  'covadonga-cangas': ['limestone', 'grey'],
  'angliru-la-vega': ['limestone', 'mossy', 'grey'],
  'krvavec-cerklje': ['limestone', 'mossy', 'grey'],
  'zoncolan-ovaro': ['limestone', 'grey', 'grey'], // Carnic Alps limestone and dolomite
  'hautacam-ayros-arbouix': ['grey', 'slate', 'brown'], // sandstone and marl (BRGM), grey-brown walls
  'sa-calobra': ['cream', 'limestone', 'ochre'],
  'bonette-jausiers': ['grey', 'slate', 'grey'], // Annot sandstone and dark schist
  'bola-del-mundo-navacerrada': ['granite', 'granite', 'grey'], // granite and gneiss of the Guadarrama
  'monte-grappa-semonzo': ['limestone', 'cream', 'grey'], // Biancone and Calcari Grigi
  'furka-oberwald': ['granite', 'grey', 'granite'], // Aare massif granite and gneiss
  'fedaia-caprile': ['limestone', 'cream'], // Marmolada limestone; the walls near the pass are white
  // Generated worlds.
  riviera: ['cream', 'ochre'],
  cypress: ['ochre', 'cream', 'brown'],
  hills: ['brown', 'mossy', 'ochre'],
  alpine: ['granite', 'grey', 'brown'],
  provence: ['cream', 'limestone', 'ochre'],
  cielo: ['rust', 'grey', 'slate', 'brown'],
  calobra: ['cream', 'limestone', 'ochre'],
  canyon: ['redstone', 'ochre', 'redstone'],
  highland: ['rust', 'mossy', 'granite'],
  oakwood: ['brown', 'mossy', 'grey'],
  badlands: ['ochre', 'redstone', 'rust'],
  twins: ['grey', 'brown', 'granite'],
  larch: ['brown', 'grey', 'mossy'],
  mistral: ['cream', 'ochre'],
  argent: ['slate', 'grey', 'brown'],
  dolomite: ['limestone', 'cream', 'grey'],
  sierra: ['redstone', 'ochre', 'cream'],
  pyrenees: ['slate', 'granite', 'grey'],
  ardennes: ['slate', 'mossy', 'brown'],
  glenmass: ['redstone', 'rust'],
  levante: ['cream', 'ochre', 'limestone'],
  normandy: ['limestone', 'mossy', 'grey'],
  brittany: ['granite', 'mossy', 'grey'],
  vosges: ['redstone', 'granite', 'mossy'], // Vosges sandstone
  jura: ['limestone', 'cream', 'mossy'],
  massif: ['basalt', 'basalt', 'grey'], // volcanoes
  savoy: ['slate', 'limestone', 'grey'],
  lombardy: ['granite', 'rust', 'grey'],
  tuscany: ['ochre', 'brown', 'cream'],
  apennine: ['ochre', 'grey', 'brown'],
  sicily: ['basalt', 'basalt', 'ochre'], // lava
  catalonia: ['cream', 'brown', 'ochre'],
  galicia: ['granite', 'mossy'],
  andalucia: ['limestone', 'cream'],
  corsica: ['granite', 'redstone'],
  eifel: ['slate', 'basalt'],
  limburg: ['ochre', 'mossy'],
  hautecombe: ['limestone', 'grey', 'mossy'],
};

const BY_TONE: Record<RockTone, readonly WallStone[]> = {
  pale: ['limestone', 'cream', 'grey'],
  grey: ['grey', 'granite', 'rust'],
  dark: ['slate', 'basalt', 'grey'],
  limestone: ['limestone', 'grey', 'cream'],
};

const BY_BIOME: Record<Biome, readonly WallStone[]> = {
  alpine: ['grey', 'brown', 'granite'],
  limestone: ['cream', 'limestone', 'ochre'],
  desert: ['redstone', 'ochre'],
  moor: ['granite', 'mossy', 'slate'],
  spruce: ['grey', 'mossy', 'rust'],
  mediterranean: ['limestone', 'grey', 'ochre'],
};

/** The stones this road's walls may be built of. Never empty. */
export function wallStones(def: Pick<RouteDef, 'id' | 'scenery'>): readonly WallStone[] {
  const own = ROADS[def.id];
  if (own) return own;
  if (def.scenery.rockTone) return BY_TONE[def.scenery.rockTone];
  return BY_BIOME[def.scenery.biome ?? 'alpine'];
}

/** Ids with their own entry, for the test that none is a typo. */
export const STONE_ROADS = Object.keys(ROADS);
