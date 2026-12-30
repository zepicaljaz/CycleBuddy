import type { LookName } from '../world/houseLooks';
import type { WallStone } from './stone';
/** One bend of a hand-traced road. Heading 0 follows the valley line. */
export interface TraceStep {
  heading: number;
  /** Metres to run on after the turn. */
  hold: number;
  /** Turn radius in metres. */
  radius: number;
}

export type SectionStyle =
  | { kind: 'straight' }
  | { kind: 'winding'; amplitudeDeg: number; wavelength: number }
  | { kind: 'hairpins'; count: number; legAngleDeg?: number; radius?: number }
  | { kind: 'traced'; steps: TraceStep[] };

export interface SectionDef {
  /** Road length of this section in metres. */
  length: number;
  /** Gradients in percent, evenly spread over the section (e.g. one per km). */
  grades: number[];
  style: SectionStyle;
}

export interface ClimbDef {
  id: string;
  name: string;
  inspiredBy: string;
  /** Inclusive section index range that makes up the climb. */
  fromSection: number;
  toSection: number;
  /**
   * How far through `fromSection` the timed climb starts, 0..1, past a gentle run-in. A share of
   * the built road, so it lands on the same point of the profile whatever length the road came out.
   */
  startFrac?: number;
  /** How far through `toSection` the timed climb ends, 0..1, where the finish line stands before the road's top. */
  endFrac?: number;
  /** Start and finish in metres of the lap, in place of the sections' ends: a second climb on one section, one before the first mapped climb. */
  at?: [number, number];
}

/** A climb ridden only against the lap that is no single climb's far side: its foot and top in metres of the lap (`from` is the larger). */
export interface ReverseClimbDef {
  id: string;
  name: string;
  inspiredBy: string;
  from: number;
  to: number;
}

export type Difficulty = 'flat' | 'hilly' | 'medium' | 'mountain' | 'epic';

/** Ground colours and vegetation. Existing routes stay alpine when this is omitted. */
export type Biome = 'alpine' | 'limestone' | 'desert' | 'moor' | 'spruce' | 'mediterranean';

/** 'pale' limestone/dolomite, 'grey' schist or granite, 'dark' shale. */
export type RockTone = 'pale' | 'grey' | 'dark' | 'limestone';

export interface TreeHints {
  conifers?: string[];
  broadleaves?: string[];
}

/** Rock faces beside the road (world/crags.ts). */
export interface CragSpec {
  /** Bare high-mountain rock: no ochre scars and no bushes on the faces. */
  bare?: boolean;
  /** Rock at a few set places beside an open road: the summit crowd and the parked motorhomes stay (Hautacam). */
  openRoad?: boolean;
  /** Round the outside of a bend: the ground behind one piece of a face does not come out in front of the next there (Furka). */
  clearFoot?: RoadSpan[];
  /** The ground in front of a face is cut back to its foot, where the bank itself is as steep as the rock (Monte Grappa). */
  cutGround?: boolean;
  /** The road is open but for these faces (not walled in, as Sa Calobra is): motorhomes and the summits' barriers stay. */
  open?: boolean;
  /** Fresh green tufts on the ledges (a wet range) instead of Mallorca's rosemary and dry grass. */
  tufts?: 'green';
  /**
   * Faces where the survey and the map say rock stands (scripts/real-track/crags.mjs, routes/real/crags.json):
   * from `from` metres along the route, on `side` (-1 left of travel, 1 right), a height every `step` metres.
   */
  /** `town`: also inside a town, whose pavement stops for it (Coursegoules). */
  faces?: { from: number; side: number; h: number[]; town?: boolean }[];
  step?: number;
  /** Set places with rock, on both sides unless `side` says one: metres along the route, face height, gap from the asphalt, overhang. `strata`: level beds of stone, some standing out over others (sandstone). `broken`: a rubbly cut leaning back in blocks and ledges, not a smooth wall (Vršič). `ends`: metres over which each end rises out of the bank. `heightTo`: the height at `to`, where the face gets lower (or higher) along the road. `thin`: also where the next leg of the road runs a few metres behind it. */
  gates?: { from: number; to: number; side?: -1 | 1; height: number; heightTo?: number; gap: number; overhang?: number; taper?: boolean; strata?: boolean; broken?: boolean; thin?: boolean; ends?: number; note?: string }[];
}

/** The upper end of a road closed to cars: asphalt `half` metres wide each side of the middle, dashed centre line, no edge lines. */
export interface BikePath {
  fromM: number;
  half: number;
}

/** A stretch of one side of the road: metres along the route, side -1 left of travel, 1 right. */
export interface RoadSpan {
  from: number;
  to: number;
  side: -1 | 1;
  note?: string;
}

/** A stretch where the ground beside the road follows the survey (world/surveyGround.ts), raised as well as lowered. */
export interface SurveySpan extends RoadSpan {
  /** Metres out from the road it holds (then it fades); 60 when omitted. */
  reach?: number;
  /** The slope starts this much further out: behind a rock face. */
  start?: number;
  /** The ground stands at least this high over the road, behind a set wall. */
  bank?: number;
  /** The bank leaves the verge at most this steep (metres per metre) until it meets the survey's slope, not within 6 m. */
  pitch?: number;
}

/** Where the real road differs from what the rules build (seen on the road or in street imagery): set by hand. */
export interface RoadFixes {
  /** No stone retaining wall: the bank is left a slope. */
  noWalls?: RoadSpan[];
  /** This barrier and no other: a wooden rail, a steel or aluminium guardrail, a stone parapet, a low concrete wall, the low stone blocks, or none at all. It stands in a village too. */
  /** `height` (with `stone`): a dry-stone garden wall that high at the road's edge, where a village lane has no pavement. */
  rails?: (RoadSpan & { kind: 'wood' | 'metal' | 'stone' | 'concrete' | 'blocks' | 'none'; height?: number })[];
  /** No house, farm or mill there; every other building on the road stays as it was. */
  noBuildings?: RoadSpan[];
  /** No wooden pasture fence set back from the verge (metres of the lap: the way back down plants its own). */
  noFences?: RoadSpan[];
  /** Houses of a real town stand alone there, at least `front` metres from the road (past a river, behind a wall): no plot, drive or hedge down to it. Every other building stays as it was. */
  setBack?: (RoadSpan & { front: number })[];
  /** A real town's houses are these and no others, each alone at its mapped place: [metres along the route, metres to the right (left is negative)]. */
  homes?: Record<string, [number, number][]>;
  /** A real town starts at this metre instead: its name, how far up. Later: its houses before that go with `noBuildings`; earlier: its street runs on down to there. */
  townFrom?: Record<string, number>;
  /** A public park between the road and the water or slope behind it: lawn, big trees, a walk, a playground, a wooden rail. */
  parks?: RoadSpan[];
  /** No names or cheers painted on the road there. */
  noPaint?: RoadSpan[];
  /** No numbered hairpin plate there. */
  noPlates?: RoadSpan[];
  /** The mapped car parks are asphalt, not gravel. */
  pavedLots?: boolean;
  /** On the route's set barrier runs (`RouteDef.roadside`) the rail stands instead of the climb's stone blocks. */
  railsFirst?: boolean;
  /** No parked motorhome there. */
  noMotorhomes?: RoadSpan[];
  /** No parking sign. */
  noSigns?: RoadSpan[];
  /** Halls over the road that a lift runs into (x, z, how far round, the metre whose height counts, the ropes' height over the road): no station is drawn there. */
  liftHalls?: { x: number; z: number; reach: number; m: number; floor: number }[];
  /** The ground beside the road laid flat (no mound or bank there) out to `reach` metres, rising or falling `slope` metres per metre. */
  flat?: (RoadSpan & { slope: number; reach: number })[];
  /**
   * An abyss: the ground falls away as a rock face just past the verge, `depth` metres down, and runs on
   * from there until the real slope is as low. It only lowers, and never undercuts another stretch of road.
   * `reach`: metres out where the hillside is its own again (210 when omitted), short above another leg of the road.
   */
  drops?: (RoadSpan & { depth: number; reach?: number })[];
  /** The ground beside the road as the real height grid has it: no ditch, mound or bank there that the slope does not have. */
  survey?: SurveySpan[];
  /** No generated side road leaves the road here (metres of the lap: one can be placed from the way back down). */
  noSpurs?: RoadSpan[];
  /** The mapped railway is not drawn (a line that dives under the road has its portal in the open). Nothing is built where it ran. */
  noRailway?: boolean;
  /** The patch inside a hairpin, from one leg to the other, as one smooth surface between the two (`side`: the inside). A car park there reaches the road's edge or the bridge's parapet. */
  infields?: RoadSpan[];
  /** Even ground triangles out to `reach` metres (2 m at the verge, then 4 m), not 1 m ones against 8 m ones. */
  evenMesh?: (RoadSpan & { reach: number })[];
  /** A village's level ground is left out on this side: the hillside falls (or rises) there as the real one does. */
  openSides?: RoadSpan[];
  /** A stone wall at the road's edge, `height` metres, of `stone`. Its ground: a `survey` stretch with `bank`. */
  walls?: (RoadSpan & { height: number; stone: WallStone; /** The rules' own wall goes on from its far end: neither steps down there. */ runsOn?: boolean })[];
  /** Car parks open onto the road: gravel right up to the asphalt, no car in the way in. */
  joinLots?: boolean;
  /** The bridge over `at` (metres along the route) is a stone wall with one round arch, its stream `clear` metres under the deck. */
  arches?: { at: number; clear: number; note?: string }[];
  /** Round places away from the road where the ground is the survey's own (centre in the route's metres, radius, fading over `fade` more). */
  surveyAt?: { x: number; z: number; r: number; fade: number; note?: string }[];
  /** A few bushes beside the road. */
  bushes?: (RoadSpan & { count: number })[];
  /** Scattered trees and bushes between `near` and `far` metres from the road; `broadleaf` the share of the trees that are. */
  trees?: (RoadSpan & { count: number; bushes: number; near: number; far: number; broadleaf: number })[];
}

/** A stretch of narrow lane without painted lines: metres along the route and half the asphalt's width there. */
export interface LaneSpan {
  from: number;
  to: number;
  half: number;
  note?: string;
}

/** A stretch where the real road is narrower than the game's 7.6 m: its asphalt's full width, metres (`Route.trim`). */
export interface WidthSpan {
  from: number;
  to: number;
  width: number;
}

/** A stretch laid in concrete: metres along the route, `grooved` across for grip on a steep ramp. */
export interface ConcreteSpan {
  from: number;
  to: number;
  grooved?: boolean;
  note?: string;
}

export interface SceneryDef {
  /** Where the road is a narrow lane. Everything on it (names, riders, cars) is drawn closer to the middle to fit. */
  lane?: LaneSpan[];
  /** Where the road is concrete. */
  concrete?: ConcreteSpan[];
  /** False: no row of stone blocks above the drops and round the hairpins of a climb. */
  roadBlocks?: boolean;
  /** Cattle grids across the road, metres along the route. */
  cattleGrids?: number[];
  /** The ground falls away from just past the verge as the real ground does, not from a wide flat shelf. */
  tightVerge?: boolean;
  /** With `tightVerge`: between two legs of a hairpin the ground is never cut below its real slope (no level bench). */
  naturalBanks?: boolean;
  /**
   * The ground beside the road starts from the leg it lies by, never the mean of the hairpin legs nearby,
   * and no made bank stands higher than the real hillside: no mounds beside the road (Sella Ronda).
   */
  legGround?: boolean;
  /** No car parks made up in the towns, so no parked cars on the grass (Els Àngels). */
  noCars?: boolean;
  /** How the road is painted: `us` a double yellow centre line, `fr` broken edge lines (French departmental roads). */
  roadPaint?: 'us' | 'fr';
  /** Where a mapped parcel's verge is a steep bank, the field starts behind it (fields.ts `levelBand`) instead of not being there. */
  fieldBands?: boolean;
  /** Ski lift stations on a slope dig a level cutting out of it, so no cabin or chair runs through the ground (`SkiLifts`). */
  liftCuttings?: boolean;
  /** A guardrail above the drops where the rules would lay stone blocks: steel, and timber from `woodFrom` metres on (Monte Grappa). */
  railOverDrops?: { woodFrom: number };
  /**
   * Stretches (metres along the route) where the ground beside the road is the survey's own slope,
   * also between hairpin legs. For a route with a fine near grid (`fine` in routes.mjs) and `tightVerge`.
   */
  surveyGround?: [number, number][];
  /** Rock faces at the road's edge. */
  crags?: CragSpec;
  /** False: no generic cliff models or scree patches (the road has its own rock faces). */
  cliffProps?: boolean;
  /** Stretches (metres along the route) where most trees give way to low bushes. */
  scrubSpans?: [number, number][];
  /** How far bushes take the colour of the ground under them, 0..1. Default 0.6. */
  bushTint?: number;
  /** Rock knolls break through the turf only from 150 m above the treeline, not from just below it (Passo Fedaia; goes with `turfSlopes`). */
  closedTurf?: boolean;
  /** Below this height (metres) there is more grass than rock on the open slopes, whatever the map's bare ground says (la Bonette). */
  greenTo?: number;
  /** Set places that differ from what the rules build. */
  fixes?: RoadFixes;
  /** A road passing under its own bridge goes through a masonry arch. */
  underpassArch?: boolean;
  /** Height of procedural mountains around the road, metres. */
  mountainHeight: number;
  /** Multiplies tree and bush colours (r, g, b): Mallorca's dusty olive-grey pines, oaks and olives. */
  foliageTint?: [number, number, number];
  /** Share of house plots and front gardens behind a hedge (real routes: Lake Como's villages). Default by building style. */
  hedges?: number;
  /** False: no invented farm tractors ploughing beside the road. */
  tractors?: boolean;
  /** False: houses set far back from a real road stand in open ground, without a drive and hedged plot to the road. */
  backGardens?: boolean;
  /**
   * How the houses of a route's real towns look, where the building style's default is wrong:
   * `slate` grey slate roofs and stone or pale render (the Pyrenees), `low` names of towns with low
   * houses only (villages of a few hundred people), `noLights` no traffic lights or apartment blocks,
   * `look` the region's own house types and colours (world/houseLooks.ts), `looks` those of single towns.
   */
  houses?: { slate?: boolean; low?: string[]; noLights?: boolean; look?: LookName; looks?: Record<string, LookName> };
  /** Stretches (metres along the route) of open country: no lone house, yard or farm beside the road. */
  noHomes?: [number, number][];
  treeline: number;
  snowline: number;
  /** Metres. Above this the ground is loose gravel. Omitted on routes that stay grass or rock. */
  screeLine?: number;
  /** Sea / lake level, or null for no water. */
  waterLevel: number | null;
  /** 0..1, how forested the lower slopes are. */
  forestDensity: number;
  biome?: Biome;
  /**
   * Above the treeline the slope stays grass. A low treeline would otherwise
   * turn that ground to scree, which is right for a bare summit and wrong for pasture.
   */
  pasture?: boolean;
  /** Steep mapped turf stays green at every height, as it does low down: grazed limestone pasture (Monte Grappa). */
  turfSlopes?: boolean;
  /** Steep banks beside the road stay green up to about 65 degrees, no grey facets: the rock is set by `crags` (Monte Grappa). */
  greenBanks?: boolean;
  /**
   * Unmapped ground from this elevation up is grazed: no trees, and the grass
   * is not tinted as forest. A mapped wood still stands. The ordinary treeline
   * fades in over a noisy band, so a shelf that should be bare needs this hard line.
   */
  pastureAbove?: number;
  /**
   * Metres: mapped meadow from this elevation up is grazed open, with next to no lone trees, and the
   * steep banks beside the road stay grass instead of showing rock (the Pyrenees' cols).
   */
  openPasture?: number;
  /** The trees below the pasture are broadleaf. Omitted keeps the usual mix of pine and broadleaf. */
  broadleaf?: boolean;
  /** Metres: patches of broadleaf stand among the conifers up to here. Default 1100. */
  broadleafBelow?: number;
  /** Colour of bare rock, scree and rock props where the real rock differs from the biome's. */
  rockTone?: RockTone;
  /**
   * Blender tree models (src/assets/models names) for this road instead of the biome's set:
   * `conifers` for prop slot 0, `broadleaves` for slot 1. A name listed twice is twice as common.
   */
  trees?: TreeHints;
  /**
   * Stretches of this road, in metres from the start, where the verge is open
   * ground. The way back along the same bend is included. Outside the radius
   * the forest is unchanged.
   */
  openAlong?: { fromM: number; toM: number; radius: number }[];
  /** The inside of the loop is a lake that meets the verge. The outside stays land. */
  lakeshore?: boolean;
}

/** A town the road passes through. Longer streets read as the bigger town. */
export interface TownDef {
  name: string;
  /** Section the town sits in. */
  section: number;
  /** Metres from the start of that section to the middle of the street. */
  along: number;
  /** Street length along the road, metres. */
  length: number;
  /** The real town's houses from OpenStreetMap (real roads only). Without it the street is generated. */
  real?: RealTownHouses;
  /** A mountain village (planned loops): church, car park, small park and houses, no street furniture. */
  village?: boolean;
}

/**
 * Where a real town's houses stand, from OpenStreetMap (src/routes/real/towns/<id>.json,
 * written by scripts/real-track/buildings.mjs). Positions are metres along the road from
 * the middle of the street.
 */
export interface RealTownHouses {
  /** Every mapped building on the street, outbuildings included. */
  osm: number;
  /** Houses on the street front: [metres from the middle, side (+1 right, -1 left of travel)]. */
  front: [number, number][];
  /** Houses behind: [metres from the middle, signed distance from the centre line]. */
  back: [number, number][];
  /** Where the mapped church stands: [metres from the middle, side]. Omitted: near the middle, wherever it fits. */
  church?: [number, 1 | -1];
  /** Farms and houses strung along a country road: built as a village whatever their number. */
  rural?: boolean;
}

/** Size and place of one height grid around a real road, in world metres. */
export interface DemGridInfo {
  x0: number;
  z0: number;
  cell: number;
  w: number;
  h: number;
}

export interface DemGrid extends DemGridInfo {
  /**
   * Heights row by row from (x0, z0), times `scale` in metres. Real roads keep
   * the file's unsigned decimetres (scale 0.1): half the memory of metres as
   * floats, and every terrain worker gets its own copy.
   */
  data: Float32Array | Uint16Array;
  /** Metres per stored unit. Omitted means the data is already in metres. */
  scale?: number;
}

/**
 * Land-cover classes in a real road's `.cover.bin`. One byte per grid node,
 * same layout as the height grids. 0 means no data there: the generated look
 * (treeline, forest noise, slope rock) takes over.
 */
export const LandCover = {
  unknown: 0,
  forest: 1,
  meadow: 2,
  /** Scrub, dwarf pine, heath. */
  scrub: 3,
  rock: 4,
  scree: 5,
  cliff: 6,
  /** Glacier and permanent snow. */
  glacier: 7,
  water: 8,
  built: 9,
} as const;

/** One land-cover grid: a class per node, row by row from (x0, z0). Node (i, j) sits at (x0 + i·cell, z0 + j·cell). */
export interface CoverGrid extends DemGridInfo {
  data: Uint8Array;
}

/** Where a real road's land cover lives: same grids as the heights (25 m near, 100 m far). */
export interface TrackLandCover {
  /** `<id>.cover.bin` under src/assets/terrain: Uint8 grids back to back. */
  file: string;
  grids: DemGridInfo[];
  sources?: string[];
}

/** A polygon in the road's local metres (x east, z south). The first point is not repeated. */
export interface MapPolygon {
  name: string;
  x: number[];
  z: number[];
  /** Water surface, metres above the same datum as the road. Set for a lake. */
  level?: number;
  /** A tarmac platform the road runs across: flush with the asphalt at its edge, in its colour. */
  paved?: boolean;
  /** A car park between stacked levels of road: the height of the road it belongs to. */
  beside?: number;
}

/** Meadow and woodland polygons taken from OpenStreetMap, in the road's frame. */
export interface TrackCover {
  /** Grazed ground: meadow, grass, grassland, scrub, farmland. No trees. */
  open: MapPolygon[];
  /** Hand-mapped woodland. */
  wood: MapPolygon[];
}

export interface River {
  x: number[];
  z: number[];
  y: number[];
  w: number[];
}

/** What a mapped building is (`TrackPlaces.homes`); `row`: one house of a longer building, the last ones a model of the building itself. */
export const HOME_KINDS = ['house', 'garage', 'barn', 'church', 'chapel', 'block', 'row', 'santalessandro', 'greychapel'] as const;

/** Lakes, parking and land cover taken from OpenStreetMap and stored in the road's frame. */
export interface TrackPlaces {
  lakes: MapPolygon[];
  lots: MapPolygon[];
  /** Made-up rivers beside a planned loop: a line with the water's height at each point, `w` wide. */
  rivers?: River[];
  /** Radio masts where the map has them (the Gamoniteiro's summit). */
  masts?: { x: number; z: number }[];
  /**
   * Steep ground beside the road that the terrain grid is too coarse to show: a line along the
   * road with its height at each point, rising on `side` (1 the rider's left going up, -1 the
   * right) to `height` metres over it.
   */
  banks?: { x: number[]; z: number[]; y: number[]; side: 1 | -1; height: number }[];
  /** Houses placed by hand: metres along the road and the side (+1 right going up). */
  houses?: { s: number; side: 1 | -1 }[];
  /**
   * Every mapped building beside a real route, from scripts/real-track/homes.mjs: [metre of the lap, side (+1 right of
   * travel), x, z, yaw (its +x looks at the road), depth, width, index in HOME_KINDS, floors or 0]. With it nothing is
   * made up between the towns or in them (world/mappedHomes.ts).
   */
  homes?: number[][];
  /** Garden walls, hedges and fences on their own mapped lines, metres of the lap they run beside (scripts/real-track/barriers.mjs). */
  barriers?: { kind: 'hedge' | 'wall' | 'fence'; from: number; to: number; side: number; x: number[]; z: number[] }[];
  /** Stone cabins, barns and village houses at their real outlines: centre, length along `yaw`, width; `ruin`: only the walls stand. */
  huts?: { x: number; z: number; l: number; w: number; yaw: number; ruin?: boolean; house?: boolean }[];
  /** Towns with every house at its outline: height to the eaves and its wings [x, z, length along yaw, width, yaw], the biggest first (chalets.ts). */
  chalets?: { town: string; /** The houses' look: Savoyard (left out) or Upper Carniolan, white below and dark timber above under a steep roof. */ style?: 'carniola'; /** How deep the stone goes into a steep hillside, metres. */ foot?: number; houses: { h: number; hotel?: boolean; parts: number[][] }[] }[];
  /** Where a mapped river goes under the village: each mouth's place, the way the water leaves it (`yaw` turns +z out along the open river) and the river's width. */
  culverts?: { x: number; z: number; yaw: number; w: number }[];
  /** The Pasiega cow, a stone statue (Los Machucos' summit), at its mapped place. */
  cow?: { x: number; z: number; /** The wooden fence round it, a closed line. */ fence?: [number, number][] };
  /** A roadside monument to a rider, at its mapped place. */
  monument?: { x: number; z: number; plate: string };
  /** A chapel whose porch spans the road (Pène-Tailhade at Cadéac): the middle of the passage. */
  porch?: { x: number; z: number };
  /** Present when this road uses mapped ground cover instead of a forest everywhere. */
  cover?: TrackCover;
}

/**
 * A road taken from real map data (OpenStreetMap line, published profile, open
 * elevation). Points are about 4 m apart on straights and closer in bends. The road
 * goes up, turns in a loop at the top, comes back down the same way and turns at
 * the bottom, so it is a closed lap like every other route.
 */
export interface TrackDef {
  /** Latitude and longitude of the local origin (x east, z south, metres). */
  origin?: { lat: number; lon: number };
  x: number[];
  z: number[];
  y: number[];
  /** Section index of each point. */
  sec: number[];
  /** OpenStreetMap water and parking, already projected into this track's x/z. */
  places?: TrackPlaces;
  /** Numbered hairpin signs count 'up' from 1 at the foot (Vršič) or 'down' to 1 at the top (Alpe d'Huez). */
  hairpins?: 'up' | 'down';
  /** Published number of hairpins on the climb; the sharpest bends of the real line get the signs. */
  hairpinCount?: number;
  /** Hairpin signs at their real places: [number, x, z], from the foot up. Overrides the bend finder. */
  hairpinSigns?: [number, number, number][];
  /** Stretches of concrete instead of asphalt, metres along the lap (the track up Bola del Mundo). */
  concrete?: { from: number; to: number }[];
  /** Height grids (fine first) in a binary file under src/assets/terrain, loaded when the ride starts. */
  terrain?: { file: string; grids: DemGridInfo[]; cover?: TrackLandCover };
  /** Where the data comes from, for the credits. */
  source?: string;
  /**
   * A real loop (src/routes/real/loops): a closed lap on real roads, not a climb ridden up
   * and back down. Section 2 is then ordinary road, not the way back.
   */
  loop?: boolean;
  /** Where the way out ends and the turn at the top begins (point index), when it lies past the summit (Passo Fedaia). */
  turnAt?: number;
}

/** A built structure on the road. */
export type RoadWorkKind = 'tunnel' | 'gallery' | 'bridge' | 'toll';

/**
 * A tunnel, an avalanche gallery, a bridge or a toll booth. Real roads get them from
 * OpenStreetMap (`src/routes/real/works/<id>.json`, scripts/real-track/works.mjs).
 */
export interface RoadWork {
  kind: RoadWorkKind;
  /** Metres along the lap, on the way up: where it starts and ends. A toll booth has from = to. */
  from: number;
  to: number;
  name?: string;
  /** Bridges: OpenStreetMap `bridge:structure` ('arch', 'beam', ...). */
  structure?: string;
  /** Bridges: published height of the deck over the valley floor, metres (the terrain grid misses narrow gorges). */
  height?: number;
  /** Bridges with no published height: how deep the ground under the deck is laid, metres (ours, not a fact). */
  gully?: number;
  /** Arch bridges: published span of the arch, metres (it springs this far apart, centred on the deck). */
  span?: number;
  /** Toll booth: +1 stands right of travel, -1 left. */
  side?: number;
  /** Toll: no booth, a lift barrier with a payment post on `side` and the guard for its arm across the road (Vršič). */
  barrier?: boolean;
  /** Placed by hand (not in OpenStreetMap), or an override of what OpenStreetMap says: why. */
  note?: string;
  /** Tunnels: a short one under a ski piste or a road on a bank of earth, not through a mountain (low cover, no rock face). */
  underpass?: boolean;
  /** OpenStreetMap way or node ids it comes from. */
  osm?: number[];
  /** Generated roads: stands at the timed start of this climb (by id) instead of at `from`. */
  atClimbStart?: string;
}

/**
 * A road the route does not ride, drawn for the look (real routes: the OpenStreetMap roads that
 * meet or cross it, `src/routes/real/sideroads/<id>.json`, scripts/real-track/sideroads.mjs).
 */
export interface SideRoad {
  /** Drawn width, metres. */
  w: number;
  /** Surface: 0 paved, 1 gravel. */
  s: number;
  /**
   * Bit 1: the first point joins the ridden road (at its edge); bit 2: the last point does.
   * Bit 4: the first point is at a roundabout's ring (`SideRing`); bit 8: the last point is.
   */
  j: number;
  /** One way: 1 in the order of `p`, -1 against it; absent for two-way roads. */
  o?: number;
  /** 1: named in routes.mjs `keepRoads`, so it is drawn though it runs along a hillside. */
  keep?: 1;
  /** A bridge on it, from x0, z0 to x1, z1 (points on `p`): a deck there, the ground under it left alone. */
  bridge?: number[];
  /** Polyline in the route's metres: x0, z0, x1, z1, ... */
  p: number[];
}

/** A roundabout near a real route (sideroads.mjs): its ring's centre, centre-line radius and width, metres. */
export interface SideRing {
  x: number;
  z: number;
  r: number;
  w: number;
}

/**
 * A barrier along a stretch of a real route, from the route's config (routes.mjs `roadside`):
 * metal guardrail, low stone parapet, low concrete wall or wooden rail. `side` +1 right of travel, -1 left, 0 both;
 * `valley` puts it only where the ground falls away on that side.
 */
export interface RoadsideRun {
  from: number;
  to: number;
  kind: 'metal' | 'stone' | 'wood' | 'concrete';
  side: -1 | 0 | 1;
  valley?: boolean;
  /** Why it is there (the source: street-level imagery, a description). */
  note?: string;
}

export interface RouteDef {
  id: string;
  name: string;
  description: string;
  difficulty: Difficulty;
  seed: number;
  startElevation: number;
  sections: SectionDef[];
  climbs: ClimbDef[];
  /** Climbs set by hand for riders going against the lap, besides the climbs' own far sides. */
  reverseSides?: ReverseClimbDef[];
  scenery: SceneryDef;
  /**
   * Valley line in travel order, closed by the builder. When set, the road
   * follows this shape instead of a generated loop. Bends and traced turns
   * sit off the line.
   */
  outline?: { x: number; z: number }[];
  /** Named towns. When set, the usual generated village names are not used. */
  towns?: TownDef[];
  /** A real road line. When set, it replaces the generated shape and elevation. */
  track?: TrackDef;
  /** Tunnels, galleries, bridges and toll booths on this road. */
  works?: RoadWork[];
  /** A real road that narrows to a bike path: from `fromM` metres up the road to its top (and back down). */
  bikePath?: BikePath;
  /** Where the real road is narrower than 7.6 m, metres along the route (real/widths.json, docs/ROAD_WIDTHS.md). */
  widths?: WidthSpan[];
  /** Streets added on top of the villages the route already has. */
  extraTowns?: TownDef[];
  /** Roads the route meets or passes, drawn only (real routes). Replaces the generated side spurs. */
  sideRoads?: SideRoad[];
  /** Roundabouts on or near it, drawn whole (ring, apron, island) by sideRoads.ts. */
  sideRings?: SideRing[];
  /** Barriers along set stretches (real routes), on top of the hairpin rails. */
  roadside?: RoadsideRun[];
  /**
   * Ride the finished loop the other way from the same start. The road stays
   * where it is; only the direction, profile and climbs turn around.
   */
  reversed?: boolean;
  /**
   * A real climb's road: only its published climb is timed. Its way down has no published profile,
   * so it gets no reverse side of its own; a way down on the same road is the same climb.
   */
  publishedClimbsOnly?: boolean;
}
