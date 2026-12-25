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
  /** The road is open but for these faces (not walled in, as Sa Calobra is): motorhomes and the summits' barriers stay. */
  open?: boolean;
  /** Fresh green tufts on the ledges (a wet range) instead of Mallorca's rosemary and dry grass. */
  tufts?: 'green';
  /**
   * Faces where the survey and the map say rock stands (scripts/real-track/crags.mjs, routes/real/crags.json):
   * from `from` metres along the route, on `side` (-1 left of travel, 1 right), a height every `step` metres.
   */
  faces?: { from: number; side: number; h: number[] }[];
  step?: number;
  /** Set places with rock, on both sides unless `side` says one: metres along the route, face height, gap from the asphalt, overhang. */
  gates?: { from: number; to: number; side?: -1 | 1; height: number; gap: number; overhang?: number; taper?: boolean; note?: string }[];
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
}

/** Where the real road differs from what the rules build (seen on the road or in street imagery): set by hand. */
export interface RoadFixes {
  /** No stone retaining wall: the bank is left a slope. */
  noWalls?: RoadSpan[];
  /** This barrier and no other: a wooden rail or the low stone blocks. */
  rails?: (RoadSpan & { kind: 'wood' | 'blocks' })[];
  /** On the route's set barrier runs (`RouteDef.roadside`) the rail stands instead of the climb's stone blocks. */
  railsFirst?: boolean;
  /** No parking sign. */
  noSigns?: RoadSpan[];
  /** The ground beside the road laid flat (no mound or bank there) out to `reach` metres, rising or falling `slope` metres per metre. */
  flat?: (RoadSpan & { slope: number; reach: number })[];
  /** The ground beside the road as the real height grid has it: no ditch, mound or bank there that the slope does not have. */
  survey?: SurveySpan[];
  /** Round places away from the road where the ground is the survey's own (centre in the route's metres, radius, fading over `fade` more). */
  surveyAt?: { x: number; z: number; r: number; fade: number; note?: string }[];
  /** A stone wall at the road's edge, `height` metres, of `stone`. Its ground: a `survey` stretch with `bank`. */
  walls?: (RoadSpan & { height: number; stone: WallStone })[];
  /** A few bushes beside the road. */
  bushes?: (RoadSpan & { count: number })[];
}

export interface SceneryDef {
  /** The ground falls away from just past the verge as the real ground does, not from a wide flat shelf. */
  tightVerge?: boolean;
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
   * houses only (villages of a few hundred people), `noLights` no traffic lights or apartment blocks.
   */
  houses?: { slate?: boolean; low?: string[]; noLights?: boolean };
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
  /** Height grids (fine first) in a binary file under src/assets/terrain, loaded when the ride starts. */
  terrain?: { file: string; grids: DemGridInfo[]; cover?: TrackLandCover };
  /** Where the data comes from, for the credits. */
  source?: string;
  /**
   * A real loop (src/routes/real/loops): a closed lap on real roads, not a climb ridden up
   * and back down. Section 2 is then ordinary road, not the way back.
   */
  loop?: boolean;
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
  /** Arch bridges: published span of the arch, metres (it springs this far apart, centred on the deck). */
  span?: number;
  /** Toll booth: +1 stands right of travel, -1 left. */
  side?: number;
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
 * metal guardrail, low stone parapet or wooden rail. `side` +1 right of travel, -1 left, 0 both;
 * `valley` puts it only where the ground falls away on that side.
 */
export interface RoadsideRun {
  from: number;
  to: number;
  kind: 'metal' | 'stone' | 'wood';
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
