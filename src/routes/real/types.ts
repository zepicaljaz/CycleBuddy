import type { BikePath, Biome, ConcreteSpan, CragSpec, LaneSpan, RoadFixes, RoadsideRun, RockTone, TreeHints } from '../types';

/**
 * A real, named climb. The profile is the published average gradient of each
 * kilometre from the foot, so the road you ride matches the one on the mountain:
 * same length, same gain, same steep kilometres.
 */
export interface RealClimb {
  id: string;
  name: string;
  /** The side you ride, named after the town at the foot. */
  side: string;
  country: string;
  region: string;
  lengthKm: number;
  startElevation: number;
  summitElevation: number;
  gain: number;
  avgGrade: number;
  maxGrade: number;
  /** Real hairpin count, or 0 when the road has none worth counting. */
  hairpins: number;
  /** True when the count is published. Otherwise it is an estimate from the climb's size. */
  hairpinsKnown?: boolean;
  /** How the max grade was measured, and the steeper short ramps riders quote. */
  maxGradeNote?: string | null;
  /** Average gradient of each kilometre, foot to summit. The last one may be a partial km. */
  kmGrades: number[];
  /** Length of the last entry in kmGrades, in km (1 when the climb ends on a whole km). */
  lastKmLength: number;
  /**
   * Km along the profile where the timed climb starts, past a gentle opening, so the start line
   * sits directly below the climbing. Hill climb and Free ride both time from here. The road and
   * its gradients are unchanged. Omitted: timed from the foot.
   */
  timedFromKm?: number;
  /** Km along the profile where the timed climb ends, for a finish before the road's top (Los Machucos: the race's line at the monument). Omitted: timed to the top. */
  timedToKm?: number;
  /** A toll gate stands where the timed climb starts (generated roads; real roads take theirs from OpenStreetMap). */
  tollAtTimedStart?: boolean;
  /** Where along the climb the hairpins sit: 'top' (most in the upper part), 'bottom', 'even', 'steep'. */
  hairpinsWhere?: 'top' | 'bottom' | 'even' | 'steep';
  description: string;
  famousFor: string;
  /** Where the scenery hints below come from (treeline, snowline…), with sources. Not used by the game. */
  sceneryNote?: string;
  /** Scenery hints. Treeline and snowline are real elevations. */
  biome?: Biome;
  treeline?: number;
  snowline?: number;
  /** 0..1. How much of the ground below the treeline is woodland. Omitted uses the usual alpine forest. */
  forestDensity?: number;
  /** The slopes above the treeline are grazed grass, not scree. */
  pasture?: boolean;
  /** Steep turf stays green up high too (SceneryDef.turfSlopes). */
  turfSlopes?: boolean;
  /** Steep banks beside the road stay green (SceneryDef.greenBanks). */
  greenBanks?: boolean;
  /** Unmapped ground from this elevation up is grazed and grows no trees. */
  pastureAbove?: number;
  /** Valley trees are broadleaf. */
  broadleaf?: boolean;
  /** False: no farm tractors on this road. */
  tractors?: boolean;
  /** False: set-back village houses get no drive or hedged plot. */
  backGardens?: boolean;
  /** Bare rock colour where it differs from the biome's ('pale' limestone, 'grey' schist/granite, 'dark' shale). Source it in sceneryNote. */
  rockTone?: RockTone;
  /** Multiplies tree and bush colours (Mallorca's dusty greens). */
  foliageTint?: [number, number, number];
  /** Rock faces, cliff models, bushy stretches, the arch under a knot, and barriers: see SceneryDef and RoadsideRun. */
  crags?: CragSpec;
  tightVerge?: boolean;
  /** The road above here is a paved bike path, closed to cars. Source it in sceneryNote. */
  bikePath?: BikePath;
  naturalBanks?: boolean;
  /** Rails above the drops, not stone blocks (SceneryDef.railOverDrops). */
  railOverDrops?: { woodFrom: number };
  /** Narrow lanes and concrete ramps, metres along the route: see SceneryDef. */
  lane?: LaneSpan[];
  concrete?: ConcreteSpan[];
  cattleGrids?: number[];
  roadBlocks?: boolean;
  /** `false`: no generated side spurs (the map has only lanes and farm tracks there). */
  spurs?: boolean;
  cliffProps?: boolean;
  scrubSpans?: [number, number][];
  bushTint?: number;
  closedTurf?: boolean;
  /** More grass than rock below this height (SceneryDef.greenTo). */
  greenTo?: number;
  fixes?: RoadFixes;
  underpassArch?: boolean;
  roadside?: RoadsideRun[];
  /** Tree models for this road (conifers: slot 0, broadleaves: slot 1). Source the species in sceneryNote. */
  trees?: TreeHints;
  /** Metres from the start of the road where the verge is open ground. */
  openAlong?: { fromM: number; toM: number; radius: number }[];
  /** Where the ground turns to loose gravel, in metres. Trees still follow the treeline. */
  screeLine?: number;
  /** Lake or sea next to the foot. */
  waterLevel?: number | null;
  sources: string[];
}

/** One thing that happens on a stage, at a kilometre from the stage start. */
export type StagePoint =
  | { km: number; type: 'climb'; climb: string; category?: 'HC' | '1' | '2' | '3' | '4' }
  | {
      km: number;
      type: 'climb';
      climb: { name: string; lengthKm: number; avgGrade: number; kmGrades?: number[] };
      category?: 'HC' | '1' | '2' | '3' | '4';
    }
  | { km: number; type: 'sprint'; name: string };

export type StageFinish = 'summit' | 'descent' | 'sprint' | 'hill';

/** A famous kind of pro stage, built from real climbs. `km` of a climb is where its summit is. */
export interface RealStage {
  id: string;
  name: string;
  /** The real race day this is modelled on, in plain words. */
  inspiredBy: string;
  description: string;
  totalKm: number;
  startElevation: number;
  finish: StageFinish;
  /** Character of the road between the named climbs. */
  terrain: 'flat' | 'rolling' | 'hilly' | 'mountain';
  points: StagePoint[];
  biome?: Biome;
  treeline?: number;
  snowline?: number;
}
