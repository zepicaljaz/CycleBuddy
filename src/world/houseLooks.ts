import type { BuildingKind, BuildingPalette } from './buildings';

/**
 * How the houses of a real route look (`scenery.houses.look`, one town's own in `looks`): which house types
 * stand in the street, behind it and between the towns, and their colours. A few shared types per region
 * (regionalHouses.ts), mixed with the general ones. What the photographs of each village show is written in
 * docs/REAL_ROUTES_DETAILS.md. A route without a look keeps its building style's own mix (settlement.ts).
 */
export const LOOKS = ['somerset', 'limburg', 'provence', 'provence-stone', 'como', 'catalan', 'girona', 'savoy', 'savoy-town', 'california', 'mallorca'] as const;
export type LookName = (typeof LOOKS)[number];

type Kinds = [BuildingKind, number][];
export type GardenEdge = 'rail' | 'picket' | 'hedge' | 'wall' | null;

export interface HouseLook {
  palette: BuildingPalette;
  /** Street front by distance from the middle of the town: centre, middle, edge. */
  town: [Kinds, Kinds, Kinds];
  /** A village's houses with their yards, and the houses between the towns. */
  yard: Kinds;
  /** The second row of a town. */
  back: Kinds;
  /** Wall colours of one type, where the material sets them: brick, bare stone, white boards. */
  walls?: Partial<Record<BuildingKind, number[]>>;
  /** Round a garden. */
  edges: [GardenEdge, number][];
  /** Its church and its chapel. */
  church: BuildingKind;
  chapel: BuildingKind;
  /** Stone of its garden walls, and the surface of a drive. */
  stone: number;
  drive: number;
}

const RUBBLE_PROVENCE = [0xc2b59c, 0xb5a78d, 0xcdc1a9, 0xa99c86];
const CANAL_TILES = [0xb5714a, 0xc08258, 0xa9633f, 0xc79168];

const PROVENCE: HouseLook = {
  palette: {
    walls: [0xe9c98f, 0xe3b878, 0xf0dcb4, 0xdca572, 0xecd3a2, 0xd98f58, 0xf3e6cb],
    roofs: CANAL_TILES,
    accents: [0x5f8a6a, 0x7f9f8c, 0x6d8fa8, 0x8aa3b3, 0x4f7560],
  },
  town: [
    [['perched', 6], ['stoneperched', 2], ['shop', 2]],
    [['perched', 4], ['bastide', 3], ['stoneperched', 2]],
    [['bastide', 5], ['stonebastide', 2], ['villa', 1]],
  ],
  yard: [['bastide', 5], ['stonebastide', 3], ['villa', 1], ['modern', 0.5]],
  back: [['perched', 3], ['bastide', 4], ['stonebastide', 2]],
  walls: { stonechurch: RUBBLE_PROVENCE, stonechapel: RUBBLE_PROVENCE, stoneperched: RUBBLE_PROVENCE, stonebastide: RUBBLE_PROVENCE },
  edges: [['hedge', 5], ['wall', 4], [null, 1]],
  church: 'southchurch',
  chapel: 'chapel',
  stone: 0xbcae93,
  drive: 0xb9a58a,
};

/** The bare-stone hill villages behind Vence: Carros-Village, Coursegoules, Bézaudun, much of Le Broc and Bouyon. */
const PROVENCE_STONE: HouseLook = {
  ...PROVENCE,
  palette: { ...PROVENCE.palette, walls: [0xcdbd9e, 0xc3b08e, 0xd6c3a0, 0xd9b483, 0xbdac90, 0xd09a63] },
  town: [
    [['stoneperched', 7], ['perched', 2]],
    [['stoneperched', 5], ['perched', 2], ['stonebastide', 2]],
    [['stoneperched', 2], ['stonebastide', 4], ['bastide', 1.5]],
  ],
  yard: [['stonebastide', 5], ['bastide', 2.5], ['stoneperched', 1]],
  back: [['stoneperched', 4], ['stonebastide', 3], ['perched', 1.5]],
  edges: [['wall', 7], ['hedge', 2], [null, 1]],
  church: 'stonechurch',
  chapel: 'stonechapel',
  stone: 0xb4a78f,
  drive: 0xb0a08a,
};

const SOMERSET: HouseLook = {
  palette: {
    walls: [0xf2efe6, 0xe9e3d3, 0xf5f1e4, 0xe3d9c2, 0xd9cfba],
    roofs: [0xa3543a, 0xb0603f, 0x96503a, 0x8a4a38, 0x5a5654],
    accents: [0x2f4f3a, 0x33445c, 0x6b2d2d, 0xe8e4da, 0x4a4a48],
  },
  town: [
    [['terrace', 5], ['stonecottage', 3], ['whitecottage', 2.5]],
    [['terrace', 3], ['stonecottage', 4], ['whitecottage', 3]],
    [['stonecottage', 4], ['whitecottage', 4], ['duplex', 1]],
  ],
  yard: [['stonecottage', 4], ['whitecottage', 4], ['duplex', 1.2], ['cottage', 0.8]],
  back: [['stonecottage', 3], ['whitecottage', 3], ['terrace', 1.5], ['duplex', 1.5]],
  // Mendip rubble: grey limestone and the red-brown dolomitic conglomerate.
  walls: { englishchurch: [0xa9a08f, 0xb0a794], stonecottage: [0xa8937f, 0x9c8b7c, 0xb09a84, 0xa79f92, 0x9b8272], terrace: [0xa8937f, 0xa79f92, 0xb3a08b] },
  edges: [['wall', 6], ['hedge', 4]],
  church: 'englishchurch',
  chapel: 'stonechapel',
  stone: 0x9d8d7d,
  drive: 0x6a6864,
};

const LIMBURG: HouseLook = {
  palette: {
    walls: [0xf1ede2, 0xe8e0cf, 0xf5f2ea, 0xddd2bd],
    roofs: [0x4b4440, 0x3f3d3e, 0x5c4a42, 0x7d4632, 0x46474b],
    accents: [0x2f4f3a, 0x37342f, 0x5a3626, 0x33445c, 0x7a2e2a],
  },
  town: [
    [['brickhouse', 7], ['halftimber', 1]],
    [['brickhouse', 7], ['halftimber', 1.5], ['duplex', 0.8]],
    [['brickhouse', 6], ['halftimber', 1.5], ['house', 1]],
  ],
  yard: [['brickhouse', 6], ['halftimber', 2.5], ['house', 0.8]],
  back: [['brickhouse', 6], ['halftimber', 1], ['duplex', 1]],
  walls: { church: [0x8f4a39, 0x9a5542], brickhouse: [0x9c4f3c, 0x8d4434, 0xa75a44, 0x7f3f33, 0xa8644c], halftimber: [0xf6f3ea, 0xf1ede1], shop: [0x9c4f3c, 0x8d4434], duplex: [0x9c4f3c, 0xa75a44] },
  edges: [['hedge', 7], ['wall', 1.5], ['picket', 1]],
  church: 'church',
  chapel: 'chapel',
  stone: 0x8f5546,
  drive: 0x77736d,
};

const COMO: HouseLook = {
  palette: {
    walls: [0xeec27a, 0xe8a968, 0xf1dcae, 0xe59b77, 0xf0cf95, 0xdf8b62, 0xecd7b8],
    roofs: [0x9c5238, 0x8c4a35, 0xa85c3f, 0x7f4534],
    accents: [0x35573f, 0x476a4b, 0x5b3d28, 0x2f4d3b, 0x6d4a30],
  },
  town: [
    [['comasco', 6], ['perched', 2], ['shop', 1.5]],
    [['comasco', 6], ['stoneperched', 1.2], ['house', 1]],
    [['comasco', 5], ['villa', 2], ['house', 1]],
  ],
  yard: [['comasco', 5], ['villa', 2.5], ['stonebastide', 1], ['house', 1]],
  back: [['comasco', 5], ['villa', 1.5], ['stoneperched', 1.5]],
  walls: { stoneperched: [0xa9a294, 0x9a9386, 0xb5ad9c], stonebastide: [0xa9a294, 0x9a9386, 0xb5ad9c] },
  edges: [['hedge', 6], ['wall', 4]],
  church: 'southchurch',
  chapel: 'chapel',
  stone: 0xa39b8c,
  drive: 0xa89a86,
};

const CATALAN: HouseLook = {
  palette: {
    walls: [0xe9b47c, 0xdf9a62, 0xeccb9c, 0xe3a871, 0xf0dcb8, 0xd98a55, 0xe6c08c],
    roofs: [0xb06a45, 0xa65f3d, 0xbc7a52, 0xa0704f],
    accents: [0x5b3d28, 0x3f5a48, 0x6d4a30, 0x4a3426, 0x37505c],
  },
  town: [
    [['ironperched', 5], ['townhouse', 2], ['shop', 2]],
    [['ironperched', 4], ['masia', 2], ['townhouse', 1.5]],
    [['masia', 3], ['ironperched', 2], ['bastide', 2], ['stonemasia', 1]],
  ],
  yard: [['stonemasia', 3.5], ['masia', 3.5], ['bastide', 1.5]],
  back: [['ironperched', 3], ['masia', 2], ['bastide', 2]],
  walls: { stonechurch: [0xc2ae8a, 0xb8a27c], stonechapel: [0xb8a585], stonemasia: [0xb8a585, 0xad9878, 0xc4b292, 0xa08d70] },
  edges: [['wall', 5], ['hedge', 3], [null, 2]],
  church: 'stonechurch',
  chapel: 'stonechapel',
  stone: 0xb8a585,
  drive: 0xb9a583,
};

const SAVOY: HouseLook = {
  palette: {
    walls: [0xf4eedf, 0xf0e4ca, 0xeadbbd, 0xf6f1e6, 0xe8d3ad],
    roofs: [0x6a4a3c, 0x7a4f3c, 0x5a4a42, 0x8a5340, 0x5c5a58],
    accents: [0x6b4a2f, 0x5e3b26, 0x7a3a2c, 0x41604a, 0x4e6478],
  },
  town: [
    [['house', 3], ['savoyard', 4], ['shop', 2], ['townhouse', 1.5]],
    [['savoyard', 6], ['house', 3], ['villa', 1]],
    [['savoyard', 7], ['house', 2], ['villa', 1]],
  ],
  yard: [['savoyard', 7], ['house', 2], ['villa', 1.4], ['modern', 0.5]],
  back: [['savoyard', 5], ['house', 2.5], ['duplex', 1]],
  edges: [['hedge', 6], ['picket', 2], ['rail', 2]],
  church: 'spirechurch',
  chapel: 'chapel',
  stone: 0xa39d92,
  drive: 0x6b6a69,
};

const CALIFORNIA: HouseLook = {
  palette: {
    walls: [0xe9e4d6, 0xb9a98e, 0x8d9484, 0xa88f72, 0x7f7364, 0xd8cdb6],
    roofs: [0x5b5148, 0x6a5d50, 0x4e4a46, 0x776556],
    accents: [0x2f4238, 0x6b2d2d, 0x33445c, 0x4d3a2a],
  },
  town: [
    [['clapboard', 6], ['ranch', 3]],
    [['clapboard', 3], ['ranch', 5]],
    [['ranch', 7], ['clapboard', 1.5]],
  ],
  yard: [['ranch', 8], ['clapboard', 1.5], ['modern', 0.6]],
  back: [['ranch', 7], ['clapboard', 2]],
  walls: { boardchurch: [0xf4f2ea], clapboard: [0xf4f2ea, 0xefece2, 0xe6e8e2] },
  edges: [['rail', 6], ['picket', 1.5], ['hedge', 1.5], [null, 1]],
  church: 'boardchurch',
  chapel: 'boardchurch',
  stone: 0x9b9283,
  drive: 0x8c8478,
};

const MALLORCA_STONE = [0xc9b48f, 0xbda780, 0xd3c09c, 0xb39d7a];
const MALLORCA: HouseLook = {
  palette: {
    walls: [0xdcc59c, 0xe7d5b2, 0xd2b88a, 0xeee0c4],
    roofs: [0xb67a52, 0xa86c46, 0xc08a60],
    accents: [0x3d6b4c, 0x47795a, 0x355f45, 0x5b3d28],
  },
  town: [
    [['stoneperched', 5], ['perched', 3], ['shop', 1.2]],
    [['stoneperched', 4], ['stonebastide', 4], ['perched', 1.5]],
    [['stonebastide', 6], ['bastide', 2]],
  ],
  yard: [['stonebastide', 6], ['bastide', 2]],
  back: [['stonebastide', 5], ['stoneperched', 3], ['bastide', 1.5]],
  walls: { stonechurch: MALLORCA_STONE, stonechapel: MALLORCA_STONE, stoneperched: MALLORCA_STONE, stonebastide: MALLORCA_STONE },
  edges: [['wall', 8], ['hedge', 1], [null, 1]],
  church: 'stonechurch',
  chapel: 'stonechapel',
  stone: 0xc6b18b,
  drive: 0xbfa985,
};

const ALL: Record<LookName, HouseLook> = {
  somerset: SOMERSET,
  limburg: LIMBURG,
  provence: PROVENCE,
  'provence-stone': PROVENCE_STONE,
  como: COMO,
  catalan: CATALAN,
  // The city: taller fronts and blocks of flats in the same ochres.
  girona: { ...CATALAN, town: [[['ironperched', 4], ['townhouse', 5], ['shop', 3]], [['townhouse', 5], ['ironperched', 3], ['shop', 1.5]], [['townhouse', 4], ['ironperched', 3], ['masia', 1]]], back: [['apartment', 4], ['townhouse', 2], ['ironperched', 2]] },
  savoy: SAVOY,
  'savoy-town': { ...SAVOY, town: [[['townhouse', 6], ['shop', 4]], [['townhouse', 5], ['shop', 2], ['house', 2]], [['house', 4], ['savoyard', 2], ['townhouse', 2]]], back: [['apartment', 5], ['townhouse', 2], ['house', 1]] },
  california: CALIFORNIA,
  mallorca: MALLORCA,
};

export const houseLook = (name: LookName | undefined): HouseLook | null => (name ? ALL[name] : null);
