import { ROAD_HALF, ROUTE_DS } from '../routes/route';
import { lerp, smoothstep } from '../util/math';
import { Noise2D } from '../util/noise';
import { Infields } from './infield';
import type { TrimData } from './roadTrim';
import { SurveyGround } from './surveyGround';
import type { CoverGrid, DemGrid, MapPolygon, SceneryDef, TrackPlaces } from '../routes/types';

export const ROAD_HALF_WIDTH = ROAD_HALF;

/** Plain-data description of a route, so the field can be rebuilt inside a worker. */
export interface FieldInput {
  x: Float32Array;
  z: Float32Array;
  y: Float32Array;
  seed: number;
  scenery: SceneryDef;
  /** 1 where a road sample runs through a town, so trees stay out of the streets. */
  town?: Uint8Array;
  /** The stretch that is a bike path (`Route.narrowSpan`, metres): the hillside's ground comes right up to it. */
  path?: { from: number; to: number } | null;
  /** Circles (x, z, radius) kept free of trees: yards, car parks, fields. */
  clear?: Float32Array;
  /** Real height grids around a real road, fine first. Outside them the terrain is generated. */
  dem?: DemGrid[] | null;
  /** Land-cover classes (LandCover) on the same grids as `dem`, fine first. Null keeps the generated look. */
  cover?: CoverGrid[] | null;
  /**
   * Shelves cut into the mesh so a paved terrace is not pierced by a coarse
   * triangle. Each pad is 12 floats: ax, az, bx, bz, ox, oz, a0, a1, b0, b1,
   * height, blend. (ax, az) and (bx, bz) are unit axes; the shelf is the
   * rectangle [a0, a1] × [b0, b1] around (ox, oz), and the height eases back
   * to the hillside across `blend` metres outside that rectangle.
   */
  pads?: Float32Array;
  /**
   * Retaining walls (retainingWalls.ts) the ground is tucked under, WALL_STRIDE floats per face
   * segment: ax, az, bx, bz, normals at a and b, foot, top and depth at a and b.
   */
  walls?: Float32Array;
  /** Rock faces (world/crags.ts) the ground rises behind, CRAG_STRIDE floats per station. */
  crags?: Float32Array;
  /**
   * Side roads of a real route (sideRoads.ts) the ground is levelled under, one record per road:
   * point count, flat half width, fade, then x, z and road height per point.
   */
  sideRoads?: Float32Array;
  /** OpenStreetMap lakes and parking lots, in the same local metres as the road. */
  places?: TrackPlaces;
  /** Route.work, Route.workDepth and each sample's structure length: tunnels, galleries and bridges. */
  work?: Uint8Array | null;
  /**
   * Route.retraceOf: on a way down that rides the road it came up, the earlier sample each one
   * lies on, else -1. Both passes agree on which side of the road is uphill.
   */
  retraced?: Float32Array | null;
  /** The map that moves the finished ground in to a narrower road (roadTrim.ts), for the workers. The field itself is the 7.6 m road's. */
  trim?: TrimData | null;
  workDepth?: Float32Array | null;
  workLength?: Float32Array | null;
  /** Each sample's bridge height over the valley floor where it is published (RoadWork.height), else 0. */
  workDrop?: Float32Array | null;
  /** 1 on each sample of a tunnel that is an underpass (RoadWork.underpass): low earth cover, no rock face. */
  workLow?: Uint8Array | null;
}

/** A marked bank (TrackPlaces.banks) rises this much per metre out from the verge, */
const BANK_PITCH = 0.9;
/** holds to this far from the road, and has eased back to the real ground by BANK_END. */
const BANK_HOLD = 45;
const BANK_END = 80;
/** Metres over which a bank grows from nothing at its first and last point. */
const BANK_TAPER = 30;

/** Half the width of a tunnel bore: the game's carriageway and a gutter. */
export const BORE_HALF = ROAD_HALF_WIDTH + 0.9;
/** Height of the bore's crown over the road. */
export const BORE_CROWN = 6.2;
/** The ground over a tunnel never comes lower than this over the road (the crown and its rock). */
/** Least height of the mountain over a tunnel or behind a gallery's wall, above the road. */
export const ROOF = BORE_CROWN + 2.4;

/**
 * How a ground square is split into two triangles: true along the 10-01 diagonal, false along
 * 00-11. Along whichever diagonal joins the two corners closer in height, so a crease running
 * across the grid follows the triangles' edges instead of drawing as a sawtooth; where both are
 * alike (flat or even ground) a checkerboard. The chunk builder and `groundMesh` share it, so
 * props sit on the face the rider sees.
 */
export function crossSplit(gx: number, gz: number, h00: number, h10: number, h01: number, h11: number): boolean {
  const main = Math.abs(h00 - h11);
  const cross = Math.abs(h10 - h01);
  if (cross < main - 0.25) return true;
  if (main < cross - 0.25) return false;
  return ((gx + gz) & 1) === 1;
}
/** The hole the ground mesh leaves at a portal, metres in front of it and behind it. */
const MOUTH_OUT = 0.35;
const MOUTH_IN = 6;
/** The same in front of a portal a bridge ends at: the gorge's side climbs to the rock over it there. */
const MOUTH_BRIDGE = 1.4;
/** The rock over one tunnel, or the slope over one gallery, on its own line (TerrainField.overStructure). */
interface Mass {
  gallery: boolean;
  /** First and last road sample inside the structure (the way up). */
  i0: number;
  i1: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Which side of the line (sign of `lateral`) the mountain rises on. */
  up: number;
  /** An underpass (RoadWork.underpass): a bank of earth ROOF over the road, no hump, shoulder or rock face. */
  low?: boolean;
}

/** Deeper than this inside a tunnel the road no longer shapes the ground (TerrainField.buried). */
const BURY = 12;
/** How far the mountain around a tunnel is shaped from its line (metres). */
const MASS_REACH = 110;
/** Over a tunnel the rock rises this much per metre in from a portal (a steep rock face)... */
const MASS_RISE = 0.8;
/** ...up to this much over ROOF, where the real ground does not stand higher anyway. */
const MASS_HUMP = 18;
/** A tunnel's rock across its line, `lat` metres out (uphill positive): a rounded shoulder up, 0.8 down. */
function massSide(lat: number): number {
  const e = Math.abs(lat) - (BORE_HALF + 2);
  if (e <= 0) return 0;
  return lat >= 0 ? MASS_SHOULDER * (1 - Math.exp(-e / 24)) : -e * 0.8;
}

/** The share of a tunnel's raised rock kept `d` metres from its line. */
function massFade(d: number): number {
  return 1 - smoothstep(MASS_REACH - 55, MASS_REACH - 10, d);
}

/** The blur around tunnels (TerrainField.heightAt): neighbours this far each way. */
const SMOOTH_STEP = 6;
/** Metres over which surveyed ground (SceneryDef.surveyGround) starts and stops along the road. */
const SURVEY_FADE = 80;
/** Hairpin legs closer than this (metres) keep the made bank between them on surveyed ground. */
const SURVEY_PAIR = 24;
/** Before a portal the rock face on the uphill side of the road runs back this far (metres)... */
const APPROACH_ROCK = 65;
/** ...standing at this many metres up per metre out from the verge. */
const APPROACH_FACE = 3;
/** Past a portal the face falls this much per metre (the approach road keeps its own ground). */
const MASS_FACE = 0.9;
/** An underpass's bank of earth falls this much per metre out from the bore, across the road. */
const UNDERPASS_FALL = 0.35;
/** How high the rounded shoulder on a tunnel's uphill side rises over its crest (metres). */
const MASS_SHOULDER = 26;

/** The valley under one bridge, on its chord (see TerrainField.underBridge). */
interface Gorge {
  cx: number;
  cz: number;
  tx: number;
  tz: number;
  half: number;
  ya: number;
  yb: number;
  clear: number;
  published: boolean;
  /** Out to here (across the road) the bed is cut; out to `reach` the real ground shows through. */
  bed: number;
  reach: number;
  first: number;
  last: number;
}

/** A road passing under one of the route's own bridges: its samples near the deck (x, y, z each). */
interface Underpass {
  cx: number;
  cz: number;
  pts: Float32Array;
  /** Road samples (x, z) higher up: the deck and the road it carries. */
  high: Float32Array;
}

/** The road under a bridge must be this far below the deck to count as passing under it. */
const UNDER_DROP = 4;
/** Out to this far from the deck's middle the road underneath is given its own floor. */
const UNDER_REACH = 22;

/** A bridge shorter than this is a culvert: parapets, no drop under it. */
export const BRIDGE_MIN_SPAN = 12;
/** The ground beside a car park inside a hairpin (fixes.infields) leaves its level over this many metres. */
const INFIELD_BANK = 7;
/** Half the width of a bridge deck. */
export const DECK_HALF = ROAD_HALF_WIDTH + 0.9;
const W_TUNNEL = 1;
const W_GALLERY = 2;
const W_BRIDGE = 3;

const CLEAR_CELL = 64;
/**
 * Floats per station in FieldInput.crags: the face's foot (x, z), outward (x, z), foot and crest
 * height, then the rise per metre of the slope behind it and where that slope meets the ground
 * (NaN until setCrags has read them off the mountain).
 */
export const CRAG_STRIDE = 8;
/** How far behind a rock face its ground reaches, and the hash cell for that. */
const CRAG_REACH = 60;
/** Where the slope behind a face starts (metres behind its foot), and where the mountain is read. */
const CRAG_BROW = 3.2;
/** Metres behind a face's foot over which ground cut back for it climbs to the crest. */
const CRAG_CUT = [1.4, 3.6];
const CRAG_LOOK = [10, 14, 20, 28, 38, 48];
const CRAG_CELL = 32;

/** Metres over which a set open side (SceneryDef.fixes.openSides) takes over at each end. */
const OPEN_END = 30;
/** A set stretch of flat ground (SceneryDef.fixes.flat). */
interface Flat {
  /** x, z, outward x, outward z, road height and strength (0..1) every 2 m. */
  pts: Float32Array;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  slope: number;
  reach: number;
}
const FLAT_STRIDE = 6;
/** Past its reach the flat ground gives way to the hillside over this much. */
const FLAT_FADE = 28;
/** ...and over this much of road at each end. */
const FLAT_END = 20;

/** An abyss beside the road (SceneryDef.fixes.drops). */
interface Drop {
  /** The stretch itself: x, z, outward x, outward z, road height every 2 m. */
  pts: Float32Array;
  /** Every bit of road the face may not undercut: x, z, height, level ground beside the asphalt, pitch below it. */
  roads: Float32Array;
  depth: number;
  reach: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
const DROP_STRIDE = 5;
/** The brink, metres from the asphalt (the rail stands on it), and how steep the face is below it. */
const DROP_EDGE = 2.4;
const DROP_PITCH = 1.5;
/** Beside any other road the ground stays level this far out, and falls no steeper than this. */
const DROP_KEEP = 9;
const DROP_KEEP_PITCH = 0.9;
/** The brink moves out to that over this many metres of road past each end. */
const DROP_END = 16;
/** The foot of the face falls on this gently, out to here (unless set), then the hillside takes over over the last DROP_FADE (a third of a short reach). */
const DROP_FLOOR = 0.03;
const DROP_REACH = 210;
const DROP_FADE = 50;

/** Floats per segment in FieldInput.walls. */
export const WALL_STRIDE = 14;
const WALL_CELL = 8;
/** The ground is held down to the wall's foot this far in front of the face and this far behind it. */
const WALL_FRONT = 0.9;
/** Hash cell for the side roads' segments, metres. */
const SIDE_CELL = 16;
/** The ground under a side road lies this far below its asphalt (the main road's is 0.32). */
export const SIDE_SINK = 0.22;
/**
 * A side road's mouth: within MOUTH_NEAR of the ridden road's centre line its surface is the ridden
 * road's own (along its grade), MOUTH_UNDER under its asphalt (which is 2 cm over the samples);
 * out to MOUTH_FAR it eases back to its own height. The ground under it does the same.
 */
export const MOUTH_NEAR = ROAD_HALF_WIDTH + 0.4;
export const MOUTH_FAR = ROAD_HALF_WIDTH + 7;
const MOUTH_UNDER = 0.03;

/**
 * A side road's surface height at a point `dMain` from the ridden road whose height there is
 * `mainElev`. On a structure (`work`) only when the two are within 1.5 m: a road joining at a
 * bridge's end meets it, one passing under a bridge or over a tunnel keeps its own height.
 */
export function mouthHeight(own: number, mainElev: number, dMain: number, work = false): number {
  if (dMain >= MOUTH_FAR) return own;
  if (work && Math.abs(own - mainElev) > 1.5) return own;
  const under = mainElev + 0.02 - MOUTH_UNDER;
  return under + (own - under) * smoothstep(MOUTH_NEAR, MOUTH_FAR, dMain);
}
const WALL_BEHIND = 0.5;

const CELL = 8;
const TILE = 64;
const TILE_SIZE = CELL * TILE;
const STAMP_RADIUS = 280;
const IDW_SIGMA = 55;
const COARSE_CELL = 250;
const COARSE_SIGMA = 1300;
const MED_CELL = 100;
const MED_SIGMA = 380;
const HASH_CELL = 32;
/**
 * The rock cut's bank fades out between CUT_FADE and CUT_FADE_END metres from the road.
 * It used to stop dead where `roadCut` stopped finding samples (45 m): the bank dropped
 * by up to 20 m in one metre, a ragged step beside every real road.
 */
const CUT_FADE = 30;
const CUT_FADE_END = 45;
/** `roadCut` averages road samples within this distance; past CUT_FADE_END so the fade never meets it. */
const CUT_REACH = 50;
/** Two legs this far apart in height are a hairpin pair: fine mesh, full bank (legPair). */
const PAIR_MIN_RISE = 2.5;
/** The pair bank fades in from this rise to PAIR_MIN_RISE + 1 m. */
const PAIR_FADE_RISE = 1.5;
/** Where the 0.9 wedges of every carriageway start: the bare shoulder, the narrowest verge. */
const CONE_VERGE = ROAD_HALF_WIDTH + 2.4;
/** How far the ground beside a narrow lane looks for its own legs (`legElev`), metres. */
const LEG_REACH = 60;
/** A narrow lane's hairpin legs closer than this (m) keep the shaped bank between them. */
const LANE_STACK = 28;

/** Closest point on the road to a query point, its distance and the road elevation there. */
type Foot = { x: number; z: number; d: number; elev: number };

interface Tile {
  dist: Float32Array;
  esum: Float32Array;
  wsum: Float32Array;
  /** Real ground under the road (DEM at the open road samples), weighted like esum; and its weights. */
  gsum: Float32Array;
  gw: Float32Array;
  /** Town road samples, weighted like esum (divide by wsum for the share). */
  tsum: Float32Array;
  /** Road sample that owns this cell, or -1. */
  near: Int32Array;
}

const key = (ix: number, iz: number) => (ix + 32768) * 65536 + (iz + 32768);

/**
 * Road samples by HASH_CELL cell, in flat typed arrays. Perf (2026-12-13): the bank, cone and
 * nearest-road searches look up 9-49 cells per call, millions of calls per ride start, and a
 * Map keyed by `key` (above 2^31, so a heap number in V8) cost more than the work in the cell.
 * Same cells, same samples in the same order as the Map it replaces, so every result is
 * bit-identical. Open addressing on the occupied cells only: a long stage spans 100 km, too big
 * for a dense grid in every worker.
 */
class SampleCells {
  /** Samples of cell c: items[start[c]] .. items[start[c + 1] - 1], ascending. */
  readonly start: Int32Array;
  readonly items: Int32Array;
  private readonly keys: Int32Array;
  /** Cell number at each table slot, -1 where the slot is free. */
  private readonly slots: Int32Array;
  private readonly mask: number;
  private readonly shift: number;

  constructor(cells: Map<number, number[]>) {
    let size = 16;
    while (size < cells.size * 2) size *= 2;
    this.mask = size - 1;
    this.shift = 32 - Math.log2(size);
    this.keys = new Int32Array(size);
    this.slots = new Int32Array(size).fill(-1);
    this.start = new Int32Array(cells.size + 1);
    let total = 0;
    for (const list of cells.values()) total += list.length;
    this.items = new Int32Array(total);
    let c = 0;
    let at = 0;
    for (const [k, list] of cells) {
      const ix = Math.floor(k / 65536) - 32768;
      const iz = (k % 65536) - 32768;
      const packed = SampleCells.pack(ix, iz);
      let h = Math.imul(packed, 0x9e3779b1) >>> this.shift;
      while (this.slots[h] >= 0) h = (h + 1) & this.mask;
      this.keys[h] = packed;
      this.slots[h] = c;
      this.start[c] = at;
      for (const i of list) this.items[at++] = i;
      c++;
    }
    this.start[c] = at;
  }

  /** The same 16 bits per axis as `key`, packed into one int32. */
  private static pack(ix: number, iz: number): number {
    return ((ix & 0xffff) << 16) | (iz & 0xffff);
  }

  /** Cell number of (ix, iz), or -1 when no sample is in it. */
  cell(ix: number, iz: number): number {
    const packed = SampleCells.pack(ix, iz);
    let h = Math.imul(packed, 0x9e3779b1) >>> this.shift;
    for (;;) {
      const c = this.slots[h];
      if (c < 0 || this.keys[h] === packed) return c;
      h = (h + 1) & this.mask;
    }
  }
}

/** How far past a river's edge its banks are shaped, m. */
const RIVER_REACH = 14;

interface MapArea {
  x: Float32Array;
  z: Float32Array;
  level: number;
  /** MapPolygon.beside. */
  beside?: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /**
   * Perf: a big ring (a sea cut from the coastline, thousands of points) keeps its edges in
   * buckets, so a height sample tests a few edges instead of all of them. `rows`: edges by
   * 32 m band of z (the inside test); `near`: edges within `reach` of each 32 m cell (the
   * shore distance, which callers only need up to a few metres). Null for small rings.
   */
  reach: number;
  rows: Map<number, number[]> | null;
  near: Map<number, number[]> | null;
}

const BUCKET = 32;
/** ringEdge is exact up to this distance (a lake's: SHORE_REACH); beyond it, a big ring answers Infinity. */
const EDGE_REACH = 16;
const BIG_RING = 64;
/** A lake's shore, metres past its outline: ground up to here comes up to the water and holds it in. */
const SHORE_REACH = 32;
/** How far the shore stands over the water, metres. */
const SHORE_LIFT = 0.5;
/** Level this far past the outline, then it may fall this steeply. */
const SHORE_FLAT = 6;
const SHORE_FALL = 0.3;
/** How far past its outline a gravel lot stays level, metres. */
const LOT_MARGIN = 1.5;
const cellKey = (i: number, j: number) => i * 100003 + j;

function compileArea(p: MapPolygon, reach = EDGE_REACH): MapArea {
  const x = Float32Array.from(p.x);
  const z = Float32Array.from(p.z);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < x.length; i++) {
    minX = Math.min(minX, x[i]);
    maxX = Math.max(maxX, x[i]);
    minZ = Math.min(minZ, z[i]);
    maxZ = Math.max(maxZ, z[i]);
  }
  const area: MapArea = { x, z, level: p.level ?? NaN, beside: p.beside, minX, maxX, minZ, maxZ, reach, rows: null, near: null };
  if (x.length > BIG_RING) {
    const rows = new Map<number, number[]>();
    const near = new Map<number, number[]>();
    const add = (m: Map<number, number[]>, k: number, e: number) => {
      const list = m.get(k);
      if (list) list.push(e);
      else m.set(k, [e]);
    };
    for (let i = 0, j = x.length - 1; i < x.length; j = i++) {
      const z0 = Math.min(z[i], z[j]);
      const z1 = Math.max(z[i], z[j]);
      for (let b = Math.floor(z0 / BUCKET); b <= Math.floor(z1 / BUCKET); b++) add(rows, b, i);
      const x0 = Math.min(x[i], x[j]) - reach;
      const x1 = Math.max(x[i], x[j]) + reach;
      for (let ci = Math.floor(x0 / BUCKET); ci <= Math.floor(x1 / BUCKET); ci++) {
        for (let cj = Math.floor((z0 - reach) / BUCKET); cj <= Math.floor((z1 + reach) / BUCKET); cj++) add(near, cellKey(ci, cj), i);
      }
    }
    area.rows = rows;
    area.near = near;
  }
  return area;
}

function insideAny(areas: MapArea[], x: number, z: number): boolean {
  for (const area of areas) {
    if (x < area.minX || x > area.maxX || z < area.minZ || z > area.maxZ) continue;
    if (ringHas(area, x, z)) return true;
  }
  return false;
}

function ringHas(area: MapArea, x: number, z: number): boolean {
  const xs = area.x;
  const zs = area.z;
  let inside = false;
  if (area.rows) {
    // Only the edges that span this band of z can cross the ray.
    const list = area.rows.get(Math.floor(z / BUCKET));
    if (!list) return false;
    const n = xs.length;
    for (let k = 0; k < list.length; k++) {
      const i = list[k];
      const j = i === 0 ? n - 1 : i - 1;
      const yi = zs[i];
      const yj = zs[j];
      if ((yi > z) !== (yj > z) && x < ((xs[j] - xs[i]) * (z - yi)) / (yj - yi) + xs[i]) inside = !inside;
    }
    return inside;
  }
  for (let i = 0, j = xs.length - 1; i < xs.length; j = i++) {
    const yi = zs[i];
    const yj = zs[j];
    if ((yi > z) !== (yj > z) && x < ((xs[j] - xs[i]) * (z - yi)) / (yj - yi) + xs[i]) inside = !inside;
  }
  return inside;
}

function ringEdge(area: MapArea, x: number, z: number): number {
  const xs = area.x;
  const zs = area.z;
  let best = Infinity;
  if (area.near) {
    // Exact within the area's reach of the shore; farther, Infinity (every caller fades out by then).
    const list = area.near.get(cellKey(Math.floor(x / BUCKET), Math.floor(z / BUCKET)));
    if (!list) return Infinity;
    const n = xs.length;
    for (let k = 0; k < list.length; k++) {
      const i = list[k];
      const j = i === 0 ? n - 1 : i - 1;
      const dx = xs[i] - xs[j];
      const dz = zs[i] - zs[j];
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - xs[j]) * dx + (z - zs[j]) * dz) / l2));
      const ex = xs[j] + dx * t - x;
      const ez = zs[j] + dz * t - z;
      const d2 = ex * ex + ez * ez;
      if (d2 < best) best = d2;
    }
    const d = Math.sqrt(best);
    return d <= area.reach ? d : Infinity;
  }
  for (let i = 0, j = xs.length - 1; i < xs.length; j = i++) {
    const dx = xs[i] - xs[j];
    const dz = zs[i] - zs[j];
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - xs[j]) * dx + (z - zs[j]) * dz) / l2));
    const ex = xs[j] + dx * t - x;
    const ez = zs[j] + dz * t - z;
    const d2 = ex * ex + ez * ez;
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}

/** A Bled-style island: an oval mound in the lake, church facing the near shore. */
export interface LakeIsland {
  x: number;
  z: number;
  /** Yaw that points the church front toward the near shore. */
  yaw: number;
  /** Half-width along the shore, metres. */
  along: number;
  /** Half-width toward the shore, metres. */
  across: number;
}

export interface NearestRoad {
  d: number;
  elev: number;
  /** Index of the nearest road sample. */
  i: number;
}

/**
 * Height field built around the road: the road is carved exactly into the terrain,
 * nearby slopes follow the road elevation (so hairpin stacks form hillsides), and
 * procedural ridges rise further away.
 */
export class TerrainField {
  readonly scenery: SceneryDef;
  private readonly rx: Float32Array;
  private readonly rz: Float32Array;
  private readonly ry: Float32Array;
  private readonly n: number;
  private readonly tiles = new Map<number, Tile>();
  private readonly hash: SampleCells;
  /** The same without the road deep inside tunnels (`buried`): what the ground is shaped from. */
  private readonly groundHash: SampleCells;
  /** On a road with narrow lanes or a bike path: the sample of the way up each sample lies on (itself on the way up). */
  private twin: Int32Array | null = null;
  private readonly noise: Noise2D;
  private readonly coarse: Float32Array;
  private readonly coarseW: number;
  private readonly coarseH: number;
  private readonly coarseX0: number;
  private readonly coarseZ0: number;
  private readonly med: Float32Array;
  private readonly medDist: Float32Array;
  private readonly medW: number;
  private readonly medH: number;
  private readonly medX0: number;
  private readonly medZ0: number;
  readonly minRoadY: number;
  private readonly town: Uint8Array | null;
  /** 0..1, how strongly this road sample is cut into a hillside. */
  private cut!: Float32Array;
  /** +1 when the hillside rises to the right of travel. */
  private uphill!: Float32Array;
  /** Simplified centerline, used to tell the lake from the land. */
  private loopPoly: { x: number; z: number }[] | null = null;
  private readonly insideCache = new Map<number, boolean>();
  private clearData: Float32Array | null = null;
  private readonly dem: DemGrid[] | null;
  private readonly demOut = { h: 0, w: 0 };
  private readonly cover: CoverGrid[] | null;
  private readonly clearHash = new Map<number, number[]>();
  /** A small island in a lakeshore route, or null. */
  private island: LakeIsland | null = null;
  /** Paved shelves. See FieldInput.pads. */
  private pads: Float32Array | null = null;
  private padReach: Float32Array = new Float32Array(0);
  /** Retaining walls. See FieldInput.walls. */
  private walls: Float32Array | null = null;
  private readonly wallHash = new Map<number, number[]>();
  private flats: Flat[] = [];
  /** Road height by each corner of a car park inside such a patch. */
  private lotElev = new Map<MapArea, number[]>();
  /** The patches inside hairpins laid smooth between the two legs (SceneryDef.fixes.infields). */
  infields: Infields | null = null;
  /** Rock face stations on `CragSpec.clearFoot`, as offsets into `crags`. */
  private clearFeet: Set<number> | null = null;
  /** Abysses beside the road (SceneryDef.fixes.drops). */
  private drops: Drop[] = [];
  /** Stretches of evenly cut ground (SceneryDef.fixes.evenMesh), as road samples. */
  private even: { i0: number; i1: number; side: number; reach: number; minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  /** Per sample, left and right: 1 where a village's level ground is left out on that side (SceneryDef.fixes.openSides). */
  private openSide: Float32Array | null = null;
  /** Where the ground beside the road follows the survey (SceneryDef.fixes.survey). */
  private survey: SurveyGround | null = null;
  /** Round places where it is the survey's own (SceneryDef.fixes.surveyAt). */
  private readonly surveyAreas: NonNullable<NonNullable<SceneryDef['fixes']>['surveyAt']> | null;
  private crags: Float32Array | null = null;
  private readonly cragHash = new Map<number, number[]>();
  /** Side roads. See FieldInput.sideRoads. */
  private side: Float32Array | null = null;
  /** Per hash cell: pairs of (segment's first point offset, its road's record offset). */
  private readonly sideHash = new Map<number, number[]>();
  private readonly sideOut = { d: 0, y: 0, half: 0, fade: 0, rail: false };
  private readonly lakes: MapArea[] = [];
  private readonly lots: MapArea[] = [];
  private readonly woods: MapArea[] = [];
  /** Radius of the open verge at this road sample, or 0. The way back is included. */
  private openRadius: Float32Array | null = null;
  /** See FieldInput.work. Null on a road without tunnels, galleries or bridges. */
  private readonly work: Uint8Array | null;
  private readonly workDepth: Float32Array | null;
  private readonly workLength: Float32Array | null;
  private readonly workDrop: Float32Array | null;
  private readonly workLow: Uint8Array | null;
  private readonly gorges: Gorge[];
  private readonly underpasses: Underpass[];
  private masses: Mass[] = [];
  /**
   * Per road sample: 1 + the index of the mass whose portal it leads to (its nearest roofed
   * sample is that structure's end), else 0. Such a sample keeps the rock off its own road
   * only outside the portal (overStructure).
   */
  private approach: Uint16Array | null = null;
  /** Tunnel portals (x, z pairs), so the chunk builder only looks for mouths near them. */
  readonly portals: Float32Array;

  private readonly path: { from: number; to: number } | null;

  constructor(input: FieldInput) {
    this.path = input.path ?? null;
    this.town = input.town ?? null;
    this.dem = input.dem?.length ? input.dem : null;
    this.cover = input.cover?.length ? input.cover : null;
    if (input.pads) this.setPads(input.pads);
    if (input.walls) this.setWalls(input.walls);
    if (input.sideRoads) this.setSideRoads(input.sideRoads);
    for (const lake of input.places?.lakes ?? []) this.lakes.push(compileArea(lake, SHORE_REACH));
    this.addRivers(input.places?.rivers ?? []);
    this.addBanks(input.places?.banks ?? []);
    for (const lot of input.places?.lots ?? []) this.lots.push(compileArea(lot));
    for (const wood of input.places?.cover?.wood ?? []) this.woods.push(compileArea(wood));
    if (input.clear) this.setClearings(input.clear);
    this.scenery = input.scenery;
    this.rx = input.x;
    this.rz = input.z;
    this.ry = input.y;
    this.n = input.x.length;
    this.work = input.work && input.workDepth ? input.work : null;
    this.workDepth = this.work ? input.workDepth! : null;
    this.workLength = this.work ? (input.workLength ?? null) : null;
    this.workDrop = this.work ? (input.workDrop ?? null) : null;
    this.workLow = this.work ? (input.workLow ?? null) : null;
    this.portals = this.findPortals();
    this.gorges = this.findGorges();
    this.underpasses = this.findUnderpasses();
    this.markOpenRoad();
    this.noise = new Noise2D(input.seed * 13 + 1);
    if (input.scenery.lakeshore) {
      const poly: { x: number; z: number }[] = [];
      for (let i = 0; i < this.n; i += 6) poly.push({ x: this.rx[i], z: this.rz[i] });
      this.loopPoly = poly;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let sumY = 0;
    let minY = Infinity;
    for (let i = 0; i < this.n; i++) {
      minX = Math.min(minX, this.rx[i]);
      maxX = Math.max(maxX, this.rx[i]);
      minZ = Math.min(minZ, this.rz[i]);
      maxZ = Math.max(maxZ, this.rz[i]);
      sumY += this.ry[i];
      minY = Math.min(minY, this.ry[i]);
    }
    this.minRoadY = minY;
    const meanY = sumY / this.n;

    // Spatial hash of all road samples for exact nearest-road queries.
    const hash = new Map<number, number[]>();
    const groundHash = new Map<number, number[]>();
    for (let i = 0; i < this.n; i++) {
      const k = key(Math.floor(this.rx[i] / HASH_CELL), Math.floor(this.rz[i] / HASH_CELL));
      let arr = hash.get(k);
      if (!arr) hash.set(k, (arr = []));
      arr.push(i);
      // The ground's own hash leaves out the road deep inside a tunnel: the ground there is the
      // mountain, and a road above (Mangart's crosses its own tunnel 45 m higher) keeps its slope.
      if (this.buried(i)) continue;
      let g = groundHash.get(k);
      if (!g) groundHash.set(k, (g = []));
      g.push(i);
    }
    this.hash = new SampleCells(hash);
    this.groundHash = new SampleCells(groundHash);
    this.buildCuts();
    // Where the way down rides the way up it is the same asphalt running the other way, so the
    // uphill side is the other hand. Judged sample by sample the two copies could disagree, and
    // whichever was nearer then cut a 6 m slot in the bank (Mortirolo, 4.96 km).
    if (input.retraced) {
      for (let i = 0; i < this.n; i++) {
        const on = Math.round(input.retraced[i]);
        if (on >= 0 && on < this.n) this.uphill[i] = -this.uphill[on];
      }
      // A bike path counts only along its own stretch: the wide road below it keeps its ground.
      const lane = (i: number) => !!input.scenery.lane || (!!input.path && i * ROUTE_DS >= input.path.from && i * ROUTE_DS <= input.path.to);
      if (input.scenery.lane || input.path) this.twin = Int32Array.from(input.retraced, (on, i) => (on >= 0 && on < this.n && lane(i) ? Math.round(on) % this.n : i));
    }

    // The real ground under each road sample, relative to the road (DEM minus road). On a
    // bridge it is the gorge and is left out (NaN). In a tunnel or gallery the DEM at the road
    // is the mountain on top: there the offset is carried across from the open road at each
    // portal, so the mountain stands above the bench like the rest of the hillside.
    const offset = this.dem ? this.groundOffsets() : null;
    const survey = input.scenery.fixes?.survey;
    if (offset && survey?.length) this.survey = new SurveyGround(survey, { x: this.rx, z: this.rz, y: this.ry, offset, retraced: input.retraced ?? null });
    this.surveyAreas = input.scenery.fixes?.surveyAt ?? null;
    const open = input.scenery.fixes?.openSides;
    if (open?.length) {
      this.openSide = new Float32Array(this.n * 2);
      for (let i = 0; i < this.n; i++) {
        // The way back down is the same road: its sides are the way up's, the other way round.
        const up = input.retraced && input.retraced[i] >= 0 ? Math.round(input.retraced[i]) : -1;
        const s = (up >= 0 ? up : i) * ROUTE_DS;
        for (const q of open) {
          const k = i * 2 + (q.side > 0 === up < 0 ? 1 : 0);
          this.openSide[k] = Math.max(this.openSide[k], smoothstep(q.from - OPEN_END, q.from, s) * (1 - smoothstep(q.to, q.to + OPEN_END, s)));
        }
      }
    }
    // Fine sparse tiles: approximate distance + smoothed road elevation.
    const r = Math.ceil(STAMP_RADIUS / CELL);
    const inv2s2 = 1 / (2 * IDW_SIGMA * IDW_SIGMA);
    let cachedTx = Infinity;
    let cachedTz = Infinity;
    let tile: Tile | undefined;
    for (let i = 0; i < this.n; i += 3) {
      if (this.buried(i)) continue;
      const px = this.rx[i];
      const pz = this.rz[i];
      const py = this.ry[i];
      // The real ground under the road, where there is road on the ground: in a tunnel it is
      // the mountain on top, on a bridge the gorge below.
      const gy = offset ? py + offset[i] : NaN;
      const inTown = this.town !== null && this.town[i] === 1;
      const cx = Math.floor(px / CELL);
      const cz = Math.floor(pz / CELL);
      for (let dz = -r; dz <= r; dz++) {
        const gz = cz + dz;
        const wz = (gz + 0.5) * CELL - pz;
        const tz = Math.floor(gz / TILE);
        const lz = gz - tz * TILE;
        for (let dx = -r; dx <= r; dx++) {
          const gx = cx + dx;
          const wx = (gx + 0.5) * CELL - px;
          const d2 = wx * wx + wz * wz;
          if (d2 > STAMP_RADIUS * STAMP_RADIUS) continue;
          const tx = Math.floor(gx / TILE);
          if (tx !== cachedTx || tz !== cachedTz || !tile) {
            tile = this.tileFor(gx, gz, true)!;
            cachedTx = tx;
            cachedTz = tz;
          }
          const lx = gx - tx * TILE;
          const idx = lz * TILE + lx;
          const d = Math.sqrt(d2);
          if (d < tile.dist[idx]) {
            tile.dist[idx] = d;
            tile.near[idx] = i;
          }
          const w = Math.exp(-d2 * inv2s2);
          tile.esum[idx] += w * py;
          tile.wsum[idx] += w;
          if (gy === gy) {
            tile.gsum[idx] += w * gy;
            tile.gw[idx] += w;
          }
          if (inTown) tile.tsum[idx] += w;
        }
      }
    }

    // Coarse regional elevation so far-away terrain sits at a plausible level.
    const margin = 16000;
    this.coarseX0 = minX - margin;
    this.coarseZ0 = minZ - margin;
    this.coarseW = Math.ceil((maxX - minX + 2 * margin) / COARSE_CELL) + 1;
    this.coarseH = Math.ceil((maxZ - minZ + 2 * margin) / COARSE_CELL) + 1;
    this.coarse = new Float32Array(this.coarseW * this.coarseH);
    const cInv = 1 / (2 * COARSE_SIGMA * COARSE_SIGMA);
    const samples: number[] = [];
    for (let i = 0; i < this.n; i += 50) samples.push(i);
    for (let gz = 0; gz < this.coarseH; gz++) {
      for (let gx = 0; gx < this.coarseW; gx++) {
        const x = this.coarseX0 + gx * COARSE_CELL;
        const z = this.coarseZ0 + gz * COARSE_CELL;
        let es = 0;
        let ws = 0;
        for (const i of samples) {
          const dx = this.rx[i] - x;
          const dz = this.rz[i] - z;
          const d2 = dx * dx + dz * dz;
          if (d2 > 16 * COARSE_SIGMA * COARSE_SIGMA) continue;
          const w = Math.exp(-d2 * cInv);
          es += w * this.ry[i];
          ws += w;
        }
        const eps = 0.05;
        this.coarse[gz * this.coarseW + gx] = (es + meanY * eps) / (ws + eps);
      }
    }

    // Medium-scale elevation: bridges the road corridor and the regional field so
    // valleys next to big climbs don't turn into cliffs.
    const mMargin = 3500;
    this.medX0 = minX - mMargin;
    this.medZ0 = minZ - mMargin;
    this.medW = Math.ceil((maxX - minX + 2 * mMargin) / MED_CELL) + 1;
    this.medH = Math.ceil((maxZ - minZ + 2 * mMargin) / MED_CELL) + 1;
    const esum = new Float32Array(this.medW * this.medH);
    const wsum = new Float32Array(this.medW * this.medH);
    const mInv = 1 / (2 * MED_SIGMA * MED_SIGMA);
    const mr = Math.ceil((MED_SIGMA * 3) / MED_CELL);
    for (let i = 0; i < this.n; i += 10) {
      const cx = Math.round((this.rx[i] - this.medX0) / MED_CELL);
      const cz = Math.round((this.rz[i] - this.medZ0) / MED_CELL);
      for (let dz = -mr; dz <= mr; dz++) {
        const gz = cz + dz;
        if (gz < 0 || gz >= this.medH) continue;
        const wz = this.medZ0 + gz * MED_CELL - this.rz[i];
        for (let dx = -mr; dx <= mr; dx++) {
          const gx = cx + dx;
          if (gx < 0 || gx >= this.medW) continue;
          const wx = this.medX0 + gx * MED_CELL - this.rx[i];
          const w = Math.exp(-(wx * wx + wz * wz) * mInv);
          esum[gz * this.medW + gx] += w * this.ry[i];
          wsum[gz * this.medW + gx] += w;
        }
      }
    }
    // Coarse distance-to-road out to a few km (fine tiles only reach STAMP_RADIUS).
    this.medDist = new Float32Array(this.medW * this.medH).fill(1e5);
    const dr = Math.ceil(mMargin / MED_CELL);
    for (let i = 0; i < this.n; i += 20) {
      const cx = Math.round((this.rx[i] - this.medX0) / MED_CELL);
      const cz = Math.round((this.rz[i] - this.medZ0) / MED_CELL);
      for (let dz = -dr; dz <= dr; dz++) {
        const gz = cz + dz;
        if (gz < 0 || gz >= this.medH) continue;
        const wz = this.medZ0 + gz * MED_CELL - this.rz[i];
        for (let dx = -dr; dx <= dr; dx++) {
          const gx = cx + dx;
          if (gx < 0 || gx >= this.medW) continue;
          const wx = this.medX0 + gx * MED_CELL - this.rx[i];
          const d = Math.sqrt(wx * wx + wz * wz);
          const k = gz * this.medW + gx;
          if (d < this.medDist[k]) this.medDist[k] = d;
        }
      }
    }

    this.med = new Float32Array(this.medW * this.medH);
    for (let gz = 0; gz < this.medH; gz++) {
      for (let gx = 0; gx < this.medW; gx++) {
        const k = gz * this.medW + gx;
        const c = this.coarseAt(this.medX0 + gx * MED_CELL, this.medZ0 + gz * MED_CELL);
        const eps = 0.02;
        this.med[k] = (esum[k] + c * eps) / (wsum[k] + eps);
      }
    }
    this.placeIsland();
    this.masses = this.findMasses();
    const infields = input.scenery.fixes?.infields;
    if (infields?.length) this.infields = new Infields(infields, this.rx, this.rz, this.ry);
    this.even = (input.scenery.fixes?.evenMesh ?? []).map((q) => {
      const i0 = Math.round(q.from / ROUTE_DS), i1 = Math.min(this.n - 1, Math.round(q.to / ROUTE_DS));
      const xs = this.rx.slice(i0, i1 + 1), zs = this.rz.slice(i0, i1 + 1);
      return { i0, i1, side: q.side, reach: q.reach, minX: Math.min(...xs) - q.reach, maxX: Math.max(...xs) + q.reach, minZ: Math.min(...zs) - q.reach, maxZ: Math.max(...zs) + q.reach };
    });
    this.flats = this.findFlats(input.scenery.fixes?.flat ?? []);
    this.drops = this.findDrops(input.scenery.fixes?.drops ?? []);
    // Last: it may read heights.
    if (input.crags) this.setCrags(input.crags);
  }

  /** DEM minus road at each sample (see the fine tiles); NaN on bridges and off the grids. */
  private groundOffsets(): Float32Array {
    const n = this.n;
    const off = new Float32Array(n).fill(NaN);
    const work = this.work;
    for (let i = 0; i < n; i++) {
      if (work && work[i]) continue;
      const g = this.demAt(this.rx[i], this.rz[i]);
      if (g.w > 0.99) off[i] = g.h - this.ry[i];
    }
    if (!work) return off;
    for (let i = 0; i < n; i++) {
      if (work[i] !== W_TUNNEL && work[i] !== W_GALLERY) continue;
      let j = i;
      while (j + 1 < n && work[j + 1] === work[i]) j++;
      const a = i > 0 ? off[i - 1] : NaN;
      const b = j + 1 < n ? off[j + 1] : NaN;
      const oa = a === a ? a : b;
      const ob = b === b ? b : a;
      if (oa === oa) for (let k = i; k <= j; k++) off[k] = lerp(oa, ob, (k - i + 1) / (j - i + 2));
      i = j;
    }
    return off;
  }

  /** Where the lake island sits, when this route has one. */
  islandCenter(): LakeIsland | null {
    return this.island;
  }

  /**
   * A compact island out in the water, toward the middle of the lake but close
   * enough to the start shore that the church is still in view. The loop centre
   * itself is more than two kilometres from the road, past the water the camera draws.
   */
  private placeIsland(): void {
    const sc = this.scenery;
    if (!sc.lakeshore || sc.waterLevel === null || this.n < 4) return;
    const i = Math.min(this.n - 2, Math.round(40 / ROUTE_DS));
    let tx = this.rx[i + 1] - this.rx[i];
    let tz = this.rz[i + 1] - this.rz[i];
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const reach = 680;
    const x = this.rx[i] - tz * reach;
    const z = this.rz[i] + tx * reach;
    if (!this.insideLoop(x, z, true)) return;
    const yaw = Math.atan2(-(this.rz[i] - z), this.rx[i] - x);
    this.island = { x, z, yaw, along: 112, across: 78 };
  }

  private medSample(arr: Float32Array, x: number, z: number, fallback: number): number {
    const fx = (x - this.medX0) / MED_CELL;
    const fz = (z - this.medZ0) / MED_CELL;
    if (fx < 0 || fz < 0 || fx >= this.medW - 1 || fz >= this.medH - 1) return fallback;
    const gx = Math.floor(fx);
    const gz = Math.floor(fz);
    const tx = fx - gx;
    const tz = fz - gz;
    const W = this.medW;
    return lerp(lerp(arr[gz * W + gx], arr[gz * W + gx + 1], tx), lerp(arr[(gz + 1) * W + gx], arr[(gz + 1) * W + gx + 1], tx), tz);
  }

  private medAt(x: number, z: number): number {
    return this.medSample(this.med, x, z, this.coarseAt(x, z));
  }

  private medDistAt(x: number, z: number): number {
    return this.medSample(this.medDist, x, z, 1e5);
  }

  private tileFor(gx: number, gz: number, create: boolean): Tile | undefined {
    const tx = Math.floor(gx / TILE);
    const tz = Math.floor(gz / TILE);
    const k = key(tx, tz);
    let t = this.tiles.get(k);
    if (!t && create) {
      t = {
        dist: new Float32Array(TILE * TILE).fill(1e9),
        esum: new Float32Array(TILE * TILE),
        wsum: new Float32Array(TILE * TILE),
        gsum: new Float32Array(TILE * TILE),
        gw: new Float32Array(TILE * TILE),
        tsum: new Float32Array(TILE * TILE),
        near: new Int32Array(TILE * TILE).fill(-1),
      };
      this.tiles.set(k, t);
    }
    return t;
  }

  private cellValue(gx: number, gz: number, out: { d: number; e: number; w: number; g: number; gw: number; t: number }) {
    const t = this.tileFor(gx, gz, false);
    if (!t) {
      out.d = 1e9;
      out.e = 0;
      out.w = 0;
      out.g = 0;
      out.gw = 0;
      out.t = 0;
      return;
    }
    const lx = gx - Math.floor(gx / TILE) * TILE;
    const lz = gz - Math.floor(gz / TILE) * TILE;
    const idx = lz * TILE + lx;
    out.d = t.dist[idx];
    out.e = t.esum[idx];
    out.w = t.wsum[idx];
    out.g = t.gsum[idx];
    out.gw = t.gw[idx];
    out.t = t.tsum[idx];
  }

  private tmp = [
    { d: 0, e: 0, w: 0, g: 0, gw: 0, t: 0 },
    { d: 0, e: 0, w: 0, g: 0, gw: 0, t: 0 },
    { d: 0, e: 0, w: 0, g: 0, gw: 0, t: 0 },
    { d: 0, e: 0, w: 0, g: 0, gw: 0, t: 0 },
  ];

  /** A high mountain gets the shelf cut on most of its steep road, not just scattered stretches. */
  private largeMountain(): boolean {
    return this.scenery.mountainHeight >= 900;
  }

  /**
   * Another road sample off to one side, ignoring the road we're standing on.
   * Used so a hairpin stack rises toward the leg above it.
   */
  private roadOffToTheSide(i: number, x: number, z: number, minAlong: number): { i: number; d: number; rise: number } | null {
    const n = this.n;
    const cx = Math.floor(x / HASH_CELL);
    const cz = Math.floor(z / HASH_CELL);
    let best = -1;
    let bestD = Infinity;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cell = this.hash.cell(cx + dx, cz + dz);
        if (cell < 0) continue;
        for (let q = this.hash.start[cell], qEnd = this.hash.start[cell + 1]; q < qEnd; q++) {
          const j = this.hash.items[q];
          let along = Math.abs(j - i);
          if (along > n / 2) along = n - along;
          if (along < minAlong) continue;
          const d = Math.hypot(this.rx[j] - x, this.rz[j] - z);
          if (d < bestD) {
            bestD = d;
            best = j;
          }
        }
      }
    }
    if (best < 0) return null;
    return { i: best, d: bestD, rise: this.ry[best] - this.ry[i] };
  }

  /**
 * On steeper stretches, cut the road into a hillside: one side rises beside
 * the verge, the other falls away. Open stretches stay as they are.
 * On a large mountain the cut starts past the verge, so the slope does not
 * cross the asphalt, and the range behind it keeps climbing.
   */
  private buildCuts(): void {
    const n = this.n;
    const large = this.largeMountain();
    this.cut = new Float32Array(n);
    this.uphill = new Float32Array(n);
    const raw = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ds = Math.hypot(this.rx[j] - this.rx[i], this.rz[j] - this.rz[i]) || 1;
      raw[i] = (this.ry[j] - this.ry[i]) / ds;
    }
    const half = 18;
    for (let i = 0; i < n; i++) {
      const j = (i + 4) % n;
      let tx = this.rx[j] - this.rx[i];
      let tz = this.rz[j] - this.rz[i];
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      const ang = this.noise.noise(this.rx[i] / 1600, this.rz[i] / 1600) * Math.PI;
      const dot = -tz * Math.cos(ang) + tx * Math.sin(ang);
      let uphill: number = dot >= 0 ? 1 : -1;
      if (large) {
        let bestSide = 0;
        let bestRise = 2.5;
        for (const side of [-1, 1]) {
          const hit = this.roadOffToTheSide(i, this.rx[i] + -tz * side * 26, this.rz[i] + tx * side * 26, 18);
          if (hit && hit.d < 70 && hit.rise > bestRise) {
            bestRise = hit.rise;
            bestSide = side;
          }
        }
        if (bestSide !== 0) uphill = bestSide;
      }
      this.uphill[i] = uphill;
      let g = 0;
      for (let k = -half; k <= half; k++) g += raw[(i + k + n) % n];
      g /= half * 2 + 1;
      const steep = smoothstep(large ? 0.02 : 0.04, large ? 0.045 : 0.065, Math.abs(g));
      const vary = this.noise.fbm(this.rx[i] / 650, this.rz[i] / 650, 2);
      const presence = large ? smoothstep(-0.95, -0.25, vary) : smoothstep(-0.45, 0.2, vary);
      const cut = steep * presence;
      this.cut[i] = this.town && this.town[i] ? 0 : large ? Math.min(1, Math.max(cut, steep * 0.85)) : cut;
      if (this.dem) {
        // Real ground: the hillside rises on whichever side really is higher, and the
        // road is cut in where the slope across it is steep.
        const lx = -tz * 40;
        const lz = tx * 40;
        const left = this.demAt(this.rx[i] + lx, this.rz[i] + lz);
        const lw = left.w;
        const lh = left.h;
        const right = this.demAt(this.rx[i] - lx, this.rz[i] - lz);
        if (lw > 0.5 && right.w > 0.5) {
          this.uphill[i] = lh >= right.h ? 1 : -1;
          const across = Math.abs(lh - right.h) / 80;
          this.cut[i] = this.town && this.town[i] ? 0 : smoothstep(0.12, 0.4, across);
        }
      }
    }
    if (large && !this.dem) {
      const src = Float32Array.from(this.uphill);
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let k = -8; k <= 8; k++) s += src[(i + k + n) % n];
        if (Math.abs(s) >= 5) this.uphill[i] = s > 0 ? 1 : -1;
      }
    }
    for (let i = 0; i < n; i += 2) {
      if (this.cut[i] < 0.05) continue;
      const j = (i + 4) % n;
      let tx = this.rx[j] - this.rx[i];
      let tz = this.rz[j] - this.rz[i];
      const len = Math.hypot(tx, tz) || 1;
      const side = this.uphill[i];
      const reach = large ? 22 : 16;
      const px = this.rx[i] + (-tz / len) * side * reach;
      const pz = this.rz[i] + (tx / len) * side * reach;
      const hit = large ? this.roadOffToTheSide(i, px, pz, 16) : null;
      const near = large ? hit : this.nearestRoad(px, pz);
      if (!near) continue;
      let along = Math.abs(near.i - i);
      if (along > n / 2) along = n - along;
      if (!large) {
        if (along > 20 && near.d < 11) {
          for (let k = -4; k <= 4; k++) this.cut[(i + k + n) % n] = 0;
        }
        continue;
      }
      const rise = this.ry[near.i] - this.ry[i];
      if (along > 16 && near.d < 16 && rise < 3) {
        for (let k = -2; k <= 2; k++) this.cut[(i + k + n) % n] *= 0.35;
      }
    }
  }

  /** True where the nearest road is the bike path (`FieldInput.path`). */
  besidePath(x: number, z: number): boolean {
    const path = this.path;
    if (!path) return false;
    const near = this.nearestRoad(x, z);
    return !!near && near.i * ROUTE_DS >= path.from && near.i * ROUTE_DS <= path.to;
  }

  /** Inside the loop and off the asphalt, so trees and fences stay on the land side. */
  onLake(x: number, z: number): boolean {
    if (!this.scenery.lakeshore || !this.loopPoly) return false;
    return this.insideLoop(x, z, true);
  }

  /** River segments (x0, z0, y0, half0, x1, z1, y1, half1), and which lie near each 64 m cell. */
  private riverSegs: number[] = [];
  private riverCells = new Map<number, number[]>();
  private readonly riverHit = { d: 0, y: 0, half: 0 };

  /** TrackPlaces.banks with each point's distance along it and the box it can reach. */
  private readonly banks: { x: number[]; z: number[]; y: number[]; s: number[]; side: number; height: number; x0: number; x1: number; z0: number; z1: number }[] = [];

  private addBanks(banks: NonNullable<TrackPlaces['banks']>): void {
    for (const b of banks) {
      const s = [0];
      for (let i = 1; i < b.x.length; i++) s.push(s[i - 1] + Math.hypot(b.x[i] - b.x[i - 1], b.z[i] - b.z[i - 1]));
      this.banks.push({ ...b, s, x0: Math.min(...b.x) - BANK_END, x1: Math.max(...b.x) + BANK_END, z0: Math.min(...b.z) - BANK_END, z1: Math.max(...b.z) + BANK_END });
    }
  }

  /** The ground raised where a marked bank stands. Never lowers it. */
  private steepBank(x: number, z: number, h: number): number {
    for (const b of this.banks) {
      if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
      let best = BANK_END, lat = 0, along = 0, road = 0;
      for (let i = 1; i < b.x.length; i++) {
        const ax = b.x[i - 1], az = b.z[i - 1], dx = b.x[i] - ax, dz = b.z[i] - az;
        const len2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
        const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
        if (d >= best) continue;
        best = d;
        lat = (((x - ax) * dz - (z - az) * dx) / Math.sqrt(len2)) * b.side;
        along = b.s[i - 1] + (b.s[i] - b.s[i - 1]) * t;
        road = b.y[i - 1] + (b.y[i] - b.y[i - 1]) * t;
      }
      const verge = ROAD_HALF_WIDTH + 1.6;
      if (best >= BANK_END || best < verge || lat <= verge) continue;
      const top = road - 0.3 + Math.min((lat - verge) * BANK_PITCH, b.height);
      if (top <= h) continue;
      const taper = smoothstep(0, BANK_TAPER, along) * smoothstep(0, BANK_TAPER, b.s[b.s.length - 1] - along);
      h += (top - h) * taper * (1 - smoothstep(BANK_HOLD, BANK_END, best));
    }
    return h;
  }

  private addRivers(rivers: { x: number[]; z: number[]; y: number[]; w: number[] }[]): void {
    for (const r of rivers) {
      for (let i = 1; i < r.x.length; i++) {
        const at = this.riverSegs.length;
        this.riverSegs.push(r.x[i - 1], r.z[i - 1], r.y[i - 1], r.w[i - 1] / 2, r.x[i], r.z[i], r.y[i], r.w[i] / 2);
        const reach = RIVER_REACH + Math.max(r.w[i - 1], r.w[i]) / 2;
        for (let cx = Math.floor((Math.min(r.x[i - 1], r.x[i]) - reach) / 64); cx <= Math.floor((Math.max(r.x[i - 1], r.x[i]) + reach) / 64); cx++) {
          for (let cz = Math.floor((Math.min(r.z[i - 1], r.z[i]) - reach) / 64); cz <= Math.floor((Math.max(r.z[i - 1], r.z[i]) + reach) / 64); cz++) {
            const key = cx * 100003 + cz;
            const list = this.riverCells.get(key);
            if (list) list.push(at);
            else this.riverCells.set(key, [at]);
          }
        }
      }
    }
  }

  /** The nearest river within reach: distance to its centre, its water height and half width. Shared object. */
  private riverAt(x: number, z: number): { d: number; y: number; half: number } | null {
    const list = this.riverCells.get(Math.floor(x / 64) * 100003 + Math.floor(z / 64));
    if (!list) return null;
    const s = this.riverSegs;
    let best = Infinity;
    const hit = this.riverHit;
    for (const k of list) {
      const dx = s[k + 4] - s[k], dz = s[k + 5] - s[k + 1];
      const t = Math.max(0, Math.min(1, ((x - s[k]) * dx + (z - s[k + 1]) * dz) / (dx * dx + dz * dz || 1)));
      const d = (x - s[k] - dx * t) ** 2 + (z - s[k + 1] - dz * t) ** 2;
      if (d >= best) continue;
      best = d;
      hit.y = s[k + 2] + (s[k + 6] - s[k + 2]) * t;
      hit.half = s[k + 3] + (s[k + 7] - s[k + 3]) * t;
    }
    hit.d = Math.sqrt(best);
    return hit;
  }

  /** The water height of a river within `margin` m of (x, z), or null. */
  riverLevel(x: number, z: number, margin = 0): number | null {
    if (!this.riverSegs.length) return null;
    const r = this.riverAt(x, z);
    return r && r.d < r.half + margin ? r.y : null;
  }

  /** A river's channel: the bed under the water, banks just above it on both sides. Not under the road. */
  private carveRiver(x: number, z: number, h: number, d: number): number {
    if (!this.riverSegs.length || d < ROAD_HALF_WIDTH + 2) return h;
    const r = this.riverAt(x, z);
    if (!r || r.d > r.half + RIVER_REACH) return h;
    const bank = Math.max(h, r.y + 0.5);
    const target = r.d < r.half + 5
      ? lerp(r.y - 1.3, bank, smoothstep(r.half - 2, r.half + 5, r.d))
      : lerp(bank, h, smoothstep(r.half + 5, r.half + RIVER_REACH, r.d));
    const cut = lerp(h, target, smoothstep(ROAD_HALF_WIDTH + 2, ROAD_HALF_WIDTH + 7, d));
    return cut < h && this.lakes.length ? lerp(h, cut, this.offShore(x, z, cut)) : cut;
  }

  /** 0 on the bank of a lake that ground at height `y` would let out (a stream leaves the lake there, lower), 1 past it. */
  private offShore(x: number, z: number, y: number): number {
    let w = 1;
    for (const a of this.lakes) {
      if (y >= a.level + SHORE_LIFT || x < a.minX - SHORE_REACH || x > a.maxX + SHORE_REACH || z < a.minZ - SHORE_REACH || z > a.maxZ + SHORE_REACH) continue;
      const e = ringEdge(a, x, z);
      if (ringHas(a, x, z)) {
        // Under the water the bed may be as deep as it likes, clear of the shore.
        w = Math.min(w, smoothstep(6, 14, e));
      } else w = Math.min(w, smoothstep(SHORE_FLAT + 2, SHORE_REACH / 2, e));
    }
    return w;
  }

  /** Inside a mapped lake or a river. The carriageway itself is not water. */
  overWater(x: number, z: number): boolean {
    if (this.riverSegs.length) {
      const r = this.riverAt(x, z);
      if (r && r.d < r.half + 1.5 && this.roadDistance(x, z) >= ROAD_HALF_WIDTH + 2) return true;
    }
    if (!this.lakes.length) return false;
    let inside = false;
    for (const a of this.lakes) {
      if (x < a.minX || x > a.maxX || z < a.minZ || z > a.maxZ) continue;
      if (ringHas(a, x, z)) {
        inside = true;
        break;
      }
    }
    return inside && this.roadDistance(x, z) >= ROAD_HALF_WIDTH + 2;
  }

  /** Inside a mapped parking lot, including where it meets the verge. */
  onLot(x: number, z: number): boolean {
    for (const a of this.lots) {
      if (x < a.minX || x > a.maxX || z < a.minZ || z > a.maxZ) continue;
      if (ringHas(a, x, z)) return true;
    }
    return false;
  }

  /** Mapped water or a parking lot: no trees, grass or buildings. */
  blocksProp(x: number, z: number): boolean {
    return this.overWater(x, z) || this.onLot(x, z) || this.onSideRoad(x, z);
  }

  /** On a side road, its shoulder or a junction mouth's surface (its flat bench), `pad` metres more. */
  onSideRoad(x: number, z: number, pad = 0): boolean {
    const s = this.sideRoadAt(x, z);
    return !!s && s.d < s.half + pad;
  }

  /**
   * The shore of a mapped lake holds its water: ground lower than the water comes up to just over
   * it, level for a few metres and then falling away to the ground as it was. The bumps added to the
   * height grid, and the grid's own error, left the shore up to several metres under the water, and
   * the lake stood in the air. Never over a road beside it.
   */
  private raiseShore(x: number, z: number, h: number, d: number, roadElev: number): number {
    if (d < ROAD_HALF_WIDTH + 2) return h;
    for (const a of this.lakes) {
      const top = a.level + SHORE_LIFT;
      if (h >= top || x < a.minX - SHORE_REACH || x > a.maxX + SHORE_REACH || z < a.minZ - SHORE_REACH || z > a.maxZ + SHORE_REACH) continue;
      const e = ringEdge(a, x, z);
      let floor = top;
      let w = 1;
      if (!ringHas(a, x, z)) {
        if (e >= SHORE_REACH) continue;
        floor -= Math.max(0, e - SHORE_FLAT) * SHORE_FALL;
        w = 1 - smoothstep(SHORE_REACH / 2, SHORE_REACH, e);
      }
      // A road lower than the water keeps its verge: the bank rises from there.
      if (d < 100) floor = Math.min(floor, roadElev - 0.4 + (d - ROAD_HALF_WIDTH - 2) * 0.9);
      if (floor > h) h += (floor - h) * w;
    }
    return h;
  }

  /** The bed of a mapped lake, under the water. The road itself stays at the road. */
  private carveLake(x: number, z: number, h: number, d: number): number {
    if (!this.lakes.length || d < ROAD_HALF_WIDTH + 2) return h;
    for (const a of this.lakes) {
      if (x < a.minX || x > a.maxX || z < a.minZ || z > a.maxZ) continue;
      if (!ringHas(a, x, z)) continue;
      const bed = a.level - 1.7;
      const t = smoothstep(0, 8, ringEdge(a, x, z));
      const target = h + (bed - h) * t;
      if (target < h) h = target;
    }
    return h;
  }

  /** A car park inside a hairpin (fixes.infields): level with its own leg of the road, and a gentle bank to the other leg. */
  private paveInfield(a: MapArea, x: number, z: number, h: number): number {
    if (!this.infields!.has(x, z)) return h;
    const edge = ringHas(a, x, z) ? 0 : ringEdge(a, x, z);
    if (edge > INFIELD_BANK) return h;
    let elev = this.lotElev.get(a);
    if (!elev) this.lotElev.set(a, (elev = Array.from(a.x, (ax, i) => this.nearestRoad(ax, a.z[i])?.elev ?? a.beside ?? h)));
    let sum = 0, weight = 0;
    for (let i = 0; i < a.x.length; i++) {
      const w = 1 / ((a.x[i] - x) ** 2 + (a.z[i] - z) ** 2 + 1);
      sum += w * elev[i];
      weight += w;
    }
    // Its road side is the infield's own surface: that one meets the asphalt.
    const near = this.nearestRoad(x, z);
    const level = (sum / weight - 0.12 - h) * smoothstep(ROAD_HALF_WIDTH + 1, ROAD_HALF_WIDTH + 4, near ? near.d : Infinity);
    return h + level * (1 - smoothstep(0, INFIELD_BANK, edge));
  }

  /** A gravel lot follows the road beside it, so the hillside does not rise through it. */
  private paveLot(x: number, z: number, h: number, d: number, roadElev: number): number {
    if (!this.lots.length || d < ROAD_HALF_WIDTH + 2) return h;
    for (const a of this.lots) {
      const far = EDGE_REACH - 0.5;
      if (x < a.minX - far || x > a.maxX + far || z < a.minZ - far || z > a.maxZ + far) continue;
      if (this.infields?.has(a.x[0], a.z[0])) {
        h = this.paveInfield(a, x, z, h);
        continue;
      }
      // Beside one of two stacked levels of road it follows its own, not the one above it.
      if (a.beside !== undefined && Math.abs(roadElev - a.beside) > 3.5) continue;
      const inside = ringHas(a, x, z);
      const edge = inside ? 0 : ringEdge(a, x, z);
      // Level a little past the outline, then a bank that is longer the more it has to climb.
      const bank = Math.min(far - LOT_MARGIN, Math.max(3.5, Math.abs(h - roadElev) * 1.6));
      if (!inside && edge > LOT_MARGIN + bank) continue;
      const t = inside ? 1 : 1 - smoothstep(LOT_MARGIN, LOT_MARGIN + bank, edge);
      h += (roadElev - h) * t;
    }
    return h;
  }

  /** True when the point is inside the road loop. The lake route uses this for the shore. */
  private insideLoop(x: number, z: number, nearRoad: boolean): boolean {
    if (!this.loopPoly) return false;
    if (nearRoad) return this.rayInside(x, z);
    const ix = Math.floor(x / 24);
    const iz = Math.floor(z / 24);
    const k = (ix + 80000) * 200000 + (iz + 80000);
    const cached = this.insideCache.get(k);
    if (cached !== undefined) return cached;
    const inside = this.rayInside((ix + 0.5) * 24, (iz + 0.5) * 24);
    this.insideCache.set(k, inside);
    return inside;
  }

  private rayInside(px: number, pz: number): boolean {
    const poly = this.loopPoly;
    if (!poly) return false;
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const zi = poly[i].z;
      const zj = poly[j].z;
      if (zi > pz !== zj > pz) {
        const xi = poly[i].x;
        const xj = poly[j].x;
        if (px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) inside = !inside;
      }
    }
    return inside;
  }

  /** Signed metres to the right of travel at road sample i. */
  private lateral(i: number, x: number, z: number): number {
    const j = (i + 4) % this.n;
    let tx = this.rx[j] - this.rx[i];
    let tz = this.rz[j] - this.rz[i];
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    return (x - this.rx[i]) * -tz + (z - this.rz[i]) * tx;
  }

  /** Road sample stamped into the fine tile, or -1 outside the corridor. */
  private stampedNear(x: number, z: number): number {
    const fx = x / CELL - 0.5;
    const fz = z / CELL - 0.5;
    const gx = Math.floor(fx);
    const gz = Math.floor(fz);
    let bestD = 1e8;
    let best = -1;
    for (let dz = 0; dz <= 1; dz++) {
      for (let dx = 0; dx <= 1; dx++) {
        const cellX = gx + dx;
        const cellZ = gz + dz;
        const t = this.tileFor(cellX, cellZ, false);
        if (!t) continue;
        const lx = cellX - Math.floor(cellX / TILE) * TILE;
        const lz = cellZ - Math.floor(cellZ / TILE) * TILE;
        const cell = lz * TILE + lx;
        if (t.near[cell] >= 0 && t.dist[cell] < bestD) {
          bestD = t.dist[cell];
          best = t.near[cell];
        }
      }
    }
    return best;
  }

  /** Bilinear lookup of approximate road distance and smoothed road elevation. */
  private fine(x: number, z: number): { d: number; elev: number; w: number; under: number; town: number } {
    const fx = x / CELL - 0.5;
    const fz = z / CELL - 0.5;
    const gx = Math.floor(fx);
    const gz = Math.floor(fz);
    const tx = fx - gx;
    const tz = fz - gz;
    const [a, b, c, d] = this.tmp;
    this.cellValue(gx, gz, a);
    this.cellValue(gx + 1, gz, b);
    this.cellValue(gx, gz + 1, c);
    this.cellValue(gx + 1, gz + 1, d);
    const missing = a.d >= 1e8 || b.d >= 1e8 || c.d >= 1e8 || d.d >= 1e8;
    const dist = missing ? 1e9 : lerp(lerp(a.d, b.d, tx), lerp(c.d, d.d, tx), tz);
    const e = lerp(lerp(a.e, b.e, tx), lerp(c.e, d.e, tx), tz);
    const w = lerp(lerp(a.w, b.w, tx), lerp(c.w, d.w, tx), tz);
    const g = lerp(lerp(a.g, b.g, tx), lerp(c.g, d.g, tx), tz);
    const gw = lerp(lerp(a.gw, b.gw, tx), lerp(c.gw, d.gw, tx), tz);
    // NaN where no open road is near: no real ground to compare with.
    const town = lerp(lerp(a.t, b.t, tx), lerp(c.t, d.t, tx), tz);
    return { d: dist, elev: w > 1e-9 ? e / w : 0, w, under: gw > 1e-4 && gw > w * 0.5 ? g / gw : NaN, town: w > 1e-9 ? town / w : 0 };
  }

  coarseAt(x: number, z: number): number {
    const fx = Math.max(0, Math.min(this.coarseW - 1.001, (x - this.coarseX0) / COARSE_CELL));
    const fz = Math.max(0, Math.min(this.coarseH - 1.001, (z - this.coarseZ0) / COARSE_CELL));
    const gx = Math.floor(fx);
    const gz = Math.floor(fz);
    const tx = fx - gx;
    const tz = fz - gz;
    const W = this.coarseW;
    const c = this.coarse;
    return lerp(lerp(c[gz * W + gx], c[gz * W + gx + 1], tx), lerp(c[(gz + 1) * W + gx], c[(gz + 1) * W + gx + 1], tx), tz);
  }

  /**
   * The road's height as seen from beside it: every road sample within LEG_REACH, weighted by
   * distance so steeply that a point 10 m from one leg hardly sees another 25 m off. Unlike "the
   * nearest leg" it never jumps, and the way back down on top of the way up changes nothing.
   */
  private legElev(x: number, z: number, nearest: number): number {
    const cx = Math.floor(x / HASH_CELL);
    const cz = Math.floor(z / HASH_CELL);
    const span = Math.ceil(LEG_REACH / HASH_CELL);
    const table = this.groundHash;
    let e = 0;
    let w = 0;
    for (let dz = -span; dz <= span; dz++) {
      for (let dx = -span; dx <= span; dx++) {
        const cell = table.cell(cx + dx, cz + dz);
        if (cell < 0) continue;
        for (let q = table.start[cell], qEnd = table.start[cell + 1]; q < qEnd; q++) {
          const i = table.items[q];
          const bx = this.rx[i] - x, bz = this.rz[i] - z;
          const near = 1 / (bx * bx + bz * bz + 1) - 1 / (LEG_REACH * LEG_REACH);
          if (near <= 0) continue;
          const k = near * near * near;
          w += k;
          e += k * this.ry[i];
        }
      }
    }
    return w > 0 ? e / w : nearest;
  }

  /**
   * The nearest point of another stretch of road within `reach`: more than 12 samples along
   * from `roadI` and seen from (x, z) at more than 60° from it, so it is across a bend, not
   * the same stretch further on (nor the way back down laid on top of it).
   */
  private otherStretch(x: number, z: number, roadI: number, reach: number): { i: number; d: number; elev: number } | null {
    const cx = Math.floor(x / HASH_CELL);
    const cz = Math.floor(z / HASH_CELL);
    const ax = this.rx[roadI] - x, az = this.rz[roadI] - z;
    const al = Math.hypot(ax, az) || 1;
    let best = -1;
    let bestD2 = reach * reach;
    const span = Math.ceil(reach / HASH_CELL);
    for (let dz = -span; dz <= span; dz++) {
      for (let dx = -span; dx <= span; dx++) {
        const cell = this.groundHash.cell(cx + dx, cz + dz);
        if (cell < 0) continue;
        for (let q = this.groundHash.start[cell], qEnd = this.groundHash.start[cell + 1]; q < qEnd; q++) {
          const i = this.groundHash.items[q];
          const along = Math.abs(i - roadI);
          if (Math.min(along, this.n - along) <= 12) continue;
          const bx = this.rx[i] - x, bz = this.rz[i] - z;
          const d2 = bx * bx + bz * bz;
          if (d2 >= bestD2) continue;
          if ((ax * bx + az * bz) / (al * (Math.sqrt(d2) || 1)) > 0.5) continue;
          bestD2 = d2;
          best = i;
        }
      }
    }
    if (best < 0) return null;
    return { i: best, d: Math.sqrt(bestD2), elev: this.ry[best] };
  }

  /** Exact distance to the road centreline and the road elevation there (within ~32 m). */
  /** A tunnel's road more than BURY metres in from a portal: under the mountain, not on the ground. */
  private buried(i: number): boolean {
    return this.work !== null && this.work[i] === W_TUNNEL && this.workDepth![i] > BURY;
  }

  nearestRoad(x: number, z: number, ground = false): NearestRoad | null {
    const table = ground ? this.groundHash : this.hash;
    const cx = Math.floor(x / HASH_CELL);
    const cz = Math.floor(z / HASH_CELL);
    let best = -1;
    let bestD2 = Infinity;
    // Two cells, not one. From the edge of a cell a road 35 m away sits in the
    // cell beyond the neighbour, and missing it makes the nearest road jump
    // to the terrace on the other side.
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const cell = table.cell(cx + dx, cz + dz);
        if (cell < 0) continue;
        for (let q = table.start[cell], qEnd = table.start[cell + 1]; q < qEnd; q++) {
          const i = table.items[q];
          const ddx = this.rx[i] - x;
          const ddz = this.rz[i] - z;
          const d2 = ddx * ddx + ddz * ddz;
          if (d2 < bestD2) {
            bestD2 = d2;
            best = i;
          }
        }
      }
    }
    if (best < 0) return null;
    let resD = Math.sqrt(bestD2);
    let resE = this.ry[best];
    for (const o of [-1, 1]) {
      const j = (best + o + this.n) % this.n;
      const ax = this.rx[best];
      const az = this.rz[best];
      const bx = this.rx[j];
      const bz = this.rz[j];
      const vx = bx - ax;
      const vz = bz - az;
      const len2 = vx * vx + vz * vz;
      if (len2 < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / len2));
      const px = ax + vx * t;
      const pz = az + vz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < resD) {
        resD = d;
        resE = this.ry[best] + (this.ry[j] - this.ry[best]) * t;
      }
    }
    return { d: resD, elev: resE, i: best };
  }

  /** Replace the paved shelves. Pass the same array on FieldInput for the workers. */
  setPads(data: Float32Array): void {
    this.pads = data;
    this.padReach = padReach(data);
  }

  padData(): Float32Array {
    return this.pads ?? new Float32Array(0);
  }

  /**
   * Memory: the hairpin bank search keeps its answers per 1 m cell (`legCache`, `coneCache`,
   * `cutCache`, ...), and nothing ever dropped them. A worker that built a dozen near chunks on
   * Passo Giau held 2.4 million entries (about 200 MB), and each of the 2-3 workers has its own
   * field, so a long ride on a hairpin road grew towards a gigabyte. Past CACHE_BUDGET entries
   * they are dropped, between chunks (`ChunkBuilder.build`) and after the scenery is placed: the
   * next queries work them out again. About one chunk's worth stays, so a chunk and the ring
   * round it still share their answers.
   */
  trimCaches(budget = CACHE_BUDGET): boolean {
    if (this.cacheEntries() <= budget) return false;
    this.legCache.clear();
    this.coneCache.clear();
    this.coneFloorCache.clear();
    this.cutCache.clear();
    this.bankCache.clear();
    this.sideCache.clear();
    this.insideCache.clear();
    return true;
  }

  /** Entries held by the caches `trimCaches` drops. */
  cacheEntries(): number {
    return this.legCache.size + this.coneCache.size + this.coneFloorCache.size + this.cutCache.size + this.bankCache.size + this.sideCache.size + this.insideCache.size;
  }

  /** Tuck the ground under these walls. Pass the same array on FieldInput for the workers. */
  setWalls(data: Float32Array): void {
    this.walls = data.length ? data : null;
    this.wallHash.clear();
    // Cell sizes were chosen from the heights without the walls.
    this.bankCache.clear();
    for (let i = 0; i + WALL_STRIDE <= data.length; i += WALL_STRIDE) {
      const pad = Math.max(data[i + 12], data[i + 13]) + WALL_FRONT;
      const x0 = Math.min(data[i], data[i + 2]) - pad;
      const x1 = Math.max(data[i], data[i + 2]) + pad;
      const z0 = Math.min(data[i + 1], data[i + 3]) - pad;
      const z1 = Math.max(data[i + 1], data[i + 3]) + pad;
      for (let ix = Math.floor(x0 / WALL_CELL); ix <= Math.floor(x1 / WALL_CELL); ix++) {
        for (let iz = Math.floor(z0 / WALL_CELL); iz <= Math.floor(z1 / WALL_CELL); iz++) {
          const k = key(ix, iz);
          const list = this.wallHash.get(k);
          if (list) list.push(i);
          else this.wallHash.set(k, [i]);
        }
      }
    }
  }

  /** Raise the ground behind these rock faces. Pass the same array on FieldInput for the workers. */
  setCrags(data: Float32Array): void {
    // Read the mountain as it is without them: the slope from each brow that just clears it, so
    // it runs from the top of the rock into the hillside with no hollow between. Done once, on
    // the main thread; the workers get the same array with the answers in it.
    this.crags = null;
    for (let i = 0; i + CRAG_STRIDE <= data.length; i += CRAG_STRIDE) {
      if (!Number.isNaN(data[i + 6])) continue;
      let slope = -0.75, join = CRAG_BROW + 6;
      for (const lat of CRAG_LOOK) {
        const rise = (this.heightAt(data[i] + data[i + 2] * lat, data[i + 1] + data[i + 3] * lat) - data[i + 5]) / (lat - CRAG_BROW);
        if (rise > slope) {
          slope = rise;
          join = lat;
        }
      }
      data[i + 6] = Math.min(1.1, slope);
      data[i + 7] = join;
    }
    this.crags = data.length ? data : null;
    this.cragHash.clear();
    this.bankCache.clear();
    const clear = this.scenery.crags?.clearFoot;
    this.clearFeet = clear?.length ? new Set() : null;
    for (const q of clear ?? []) {
      for (let i = Math.round(q.from / ROUTE_DS); i <= Math.min(this.n - 1, Math.round(q.to / ROUTE_DS)); i++) {
        for (let o = 0; o + CRAG_STRIDE <= data.length; o += CRAG_STRIDE) {
          if (Math.hypot(data[o] - this.rx[i], data[o + 1] - this.rz[i]) < ROAD_HALF_WIDTH + 4 && this.lateral(i, data[o], data[o + 1]) * q.side > 0) this.clearFeet!.add(o);
        }
      }
    }
    for (let i = 0; i + CRAG_STRIDE <= data.length; i += CRAG_STRIDE) {
      for (let ix = Math.floor((data[i] - CRAG_REACH) / CRAG_CELL); ix <= Math.floor((data[i] + CRAG_REACH) / CRAG_CELL); ix++) {
        for (let iz = Math.floor((data[i + 1] - CRAG_REACH) / CRAG_CELL); iz <= Math.floor((data[i + 1] + CRAG_REACH) / CRAG_CELL); iz++) {
          const k = key(ix, iz);
          const list = this.cragHash.get(k);
          if (list) list.push(i);
          else this.cragHash.set(k, [i]);
        }
      }
    }
  }

  /**
   * Where the bank is as steep as the rock (two levels of a hairpin close together), the ground
   * came up through the face and hid it. It stays at the road's level to the foot of the face and
   * climbs behind it (`CragSpec.cutGround`).
   */
  private cutToCrag(list: number[], x: number, z: number, h: number, only?: Set<number>): number {
    const c = this.crags!;
    let top = -Infinity;
    for (const i of list) {
      const dx = x - c[i], dz = z - c[i + 1];
      if (only && !only.has(i)) continue;
      if (dx * dx + dz * dz > 64 || Math.abs(dx * c[i + 3] - dz * c[i + 2]) > 1.6) continue;
      const lat = dx * c[i + 2] + dz * c[i + 3];
      if (lat < -3) continue;
      if (lat >= CRAG_CUT[1]) return h;
      top = Math.max(top, c[i + 4] + (c[i + 5] - c[i + 4]) * smoothstep(CRAG_CUT[0], CRAG_CUT[1], lat));
    }
    if (top === -Infinity || top >= h) return h;
    // Never from under the road above.
    const near = this.nearestRoad(x, z);
    return near && near.d < ROAD_HALF_WIDTH + 0.6 ? h : top;
  }

  /**
   * The hillside a rock face belongs to: behind it the ground climbs to the crest (under the
   * face's own draped top) and runs on in one straight slope up to where it meets the mountain
   * (cragSlope), or gently down where the mountain falls away. It only raises, never in front of
   * a face, and never onto a road.
   */
  private raiseCrag(x: number, z: number, h: number): number {
    const list = this.cragHash.get(key(Math.floor(x / CRAG_CELL), Math.floor(z / CRAG_CELL)));
    if (!list) return h;
    const c = this.crags!;
    if (this.scenery.crags?.cutGround) h = this.cutToCrag(list, x, z, h);
    let best = h;
    // With `cutGround` a face reaching up to the road above does not lift the ground beyond that road.
    const cut = this.scenery.crags?.cutGround;
    let own: ReturnType<TerrainField['nearestRoad']> | undefined;
    for (const i of list) {
      const dx = x - c[i], dz = z - c[i + 1];
      const lat = dx * c[i + 2] + dz * c[i + 3];
      if (lat < 0.8 || lat > CRAG_REACH) continue;
      // Past a face's end (or round a bend) the shoulder slopes away.
      const past = Math.max(0, Math.abs(dx * c[i + 3] - dz * c[i + 2]) - 1.5);
      const foot = c[i + 4], crest = c[i + 5];
      const slope = c[i + 6], join = c[i + 7];
      let t = lat < CRAG_BROW ? foot + (crest - foot) * smoothstep(0.8, CRAG_BROW, lat) : crest + slope * (lat - CRAG_BROW);
      t -= past * 0.9;
      // Beyond the meeting point the mountain is its own again.
      if (t > h) t = h + (t - h) * (1 - smoothstep(join, join + 12, lat));
      if (cut && t > best) {
        if (own === undefined) own = this.nearestRoad(x, z);
        if (own && own.elev > c[i + 4] + 3) continue;
      }
      if (t > best) best = t;
    }
    // Round the outside of a bend a point in front of this stretch of face lies behind the plane of the
    // next one, and its ground came out through the rock (12.3 km on the Furka).
    if (best > h && this.clearFeet?.size) best = Math.max(h, this.cutToCrag(list, x, z, best, this.clearFeet));
    if (best <= h) return h;
    const near = this.nearestRoad(x, z);
    // Steep, as the face in front is: anything gentler holds the ground down behind the brow.
    if (near && near.elev < best) best = Math.min(best, near.elev - 0.3 + Math.max(0, near.d - (ROAD_HALF_WIDTH + 1.3)) * 5);
    return Math.max(h, best);
  }

  /** Whether this point is inside a rock face or just behind it: nothing is built or parked there. */
  inCrag(x: number, z: number, front = 0.3): boolean {
    const list = this.cragHash.get(key(Math.floor(x / CRAG_CELL), Math.floor(z / CRAG_CELL)));
    if (!list) return false;
    const c = this.crags!;
    // The verge of the road above a face that reaches up to it is that road's, and keeps its rail.
    const cut = this.scenery.crags?.cutGround;
    let own: ReturnType<TerrainField['nearestRoad']> | undefined;
    return list.some((i) => {
      const dx = x - c[i], dz = z - c[i + 1];
      const lat = dx * c[i + 2] + dz * c[i + 3];
      if (lat <= -front || lat >= 8 || Math.abs(dx * c[i + 3] - dz * c[i + 2]) >= 1.5) return false;
      if (!cut) return true;
      if (own === undefined) own = this.nearestRoad(x, z);
      return !own || own.elev <= c[i + 4] + 3;
    });
  }

  /** Whether a rock face stands within `reach` of this point. */
  private nearCragFace(x: number, z: number, reach: number): boolean {
    const list = this.cragHash.get(key(Math.floor(x / CRAG_CELL), Math.floor(z / CRAG_CELL)));
    if (!list) return false;
    return list.some((i) => (x - this.crags![i]) ** 2 + (z - this.crags![i + 1]) ** 2 < reach * reach);
  }

  /** Level the ground under these side roads. Pass the same array on FieldInput for the workers. */
  setSideRoads(data: Float32Array): void {
    this.side = data.length ? data : null;
    this.sideHash.clear();
    this.bankCache.clear();
    this.sideCache.clear();
    for (let o = 0; o < data.length; o += 3 + data[o] * 3) {
      const n = data[o];
      const reach = data[o + 1] + Math.abs(data[o + 2]);
      for (let k = 0; k + 1 < n; k++) {
        const a = o + 3 + k * 3;
        const x0 = Math.min(data[a], data[a + 3]) - reach;
        const x1 = Math.max(data[a], data[a + 3]) + reach;
        const z0 = Math.min(data[a + 2], data[a + 5]) - reach;
        const z1 = Math.max(data[a + 2], data[a + 5]) + reach;
        for (let ix = Math.floor(x0 / SIDE_CELL); ix <= Math.floor(x1 / SIDE_CELL); ix++) {
          for (let iz = Math.floor(z0 / SIDE_CELL); iz <= Math.floor(z1 / SIDE_CELL); iz++) {
            const kk = key(ix, iz);
            const list = this.sideHash.get(kk);
            if (list) list.push(a, o);
            else this.sideHash.set(kk, [a, o]);
          }
        }
      }
    }
  }

  /**
   * The side road nearest (x, z) within its flat half width plus fade: distance from its centre
   * line, its asphalt height there, its flat half width and fade. Null elsewhere. The result is
   * shared scratch.
   */
  sideRoadAt(x: number, z: number): { d: number; y: number; half: number; fade: number; rail: boolean } | null {
    const data = this.side;
    if (!data) return null;
    const list = this.sideHash.get(key(Math.floor(x / SIDE_CELL), Math.floor(z / SIDE_CELL)));
    if (!list) return null;
    let best = Infinity;
    let by = 0;
    let bo = -1;
    for (let e = 0; e < list.length; e += 2) {
      const a = list[e];
      const o = list[e + 1];
      const ax = data[a];
      const az = data[a + 2];
      const dx = data[a + 3] - ax;
      const dz = data[a + 5] - az;
      const l2 = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + dx * t - x;
      const pz = az + dz * t - z;
      const d = Math.sqrt(px * px + pz * pz);
      // Measured from the edge of the flat, so a wide road wins over a lane beside it.
      const edge = d - data[o + 1];
      if (edge < best && d < data[o + 1] + Math.abs(data[o + 2])) {
        best = edge;
        by = data[a + 1] + (data[a + 4] - data[a + 1]) * t;
        bo = o;
      }
    }
    if (bo < 0) return null;
    const out = this.sideOut;
    out.half = data[bo + 1];
    out.fade = Math.abs(data[bo + 2]);
    out.rail = data[bo + 2] < 0;
    out.d = best + out.half;
    out.y = by;
    return out;
  }

  /**
   * The ground under and beside a side road: flat SIDE_SINK under its asphalt across its flat half
   * width, easing back to the hillside across its fade. Off the ridden road's own shelf, which
   * keeps its ground (the side road meets it at its height anyway).
   */
  private underSideRoad(x: number, z: number, h: number, dMain: number, roadI: number, roadElev: number): number {
    const s = this.sideRoadAt(x, z);
    if (!s) return h;
    // At a mouth the bench follows the ridden road's grade, as the drawn mouth does (not over a structure).
    // A railway's bed (its record's fade negative, `railway.ts`) keeps its own height: at a level
    // crossing its ballast lies below the road's top right up to the asphalt's edge, where the
    // road's verge would come up over it.
    const own = roadI >= 0 && !s.rail ? mouthHeight(s.y, roadElev, dMain, !!this.work?.[roadI]) : s.y;
    let w = 1 - smoothstep(s.half, s.half + s.fade, s.d);
    const verge = smoothstep(ROAD_HALF_WIDTH + 0.6, ROAD_HALF_WIDTH + 2.4, dMain);
    w *= s.rail ? lerp(verge, smoothstep(ROAD_HALF_WIDTH, ROAD_HALF_WIDTH + 0.3, dMain), 1 - smoothstep(s.half - 1, s.half + 0.5, s.d)) : verge;
    // Over a tunnel or gallery and round its portals the rock is shaped for the ridden road.
    if (w > 0 && roadI >= 0 && this.work && (this.work[roadI] === W_TUNNEL || this.work[roadI] === W_GALLERY)) {
      w *= smoothstep(BORE_HALF + 4, BORE_HALF + 14, dMain);
    }
    if (w <= 0) return h;
    return h + (own - SIDE_SINK - h) * w;
  }

  /** The bench height under a side road at (x, z), with the mouth's warp toward the ridden road. */
  private sideShelf(x: number, z: number, y: number): number {
    const n = this.nearestRoad(x, z, true);
    if (!n) return y - SIDE_SINK;
    return mouthHeight(y, n.elev, n.d, !!this.work?.[n.i]) - SIDE_SINK;
  }

  /**
   * The ground in front of a retaining wall's face lies at its foot, and behind it stays under the
   * bench, rising to it only near its back edge. Without this a steep bank's triangles, a metre
   * wide, poke through the stone. Only lowers ground the wall hides.
   */
  private underWall(x: number, z: number, h: number): number {
    const list = this.wallHash.get(key(Math.floor(x / WALL_CELL), Math.floor(z / WALL_CELL)));
    if (!list) return h;
    const d = this.walls!;
    for (let q = 0; q < list.length; q++) {
      const i = list[q];
      const ex = d[i + 2] - d[i];
      const ez = d[i + 3] - d[i + 1];
      const len2 = ex * ex + ez * ez;
      if (len2 < 1e-6) continue;
      const px = x - d[i];
      const pz = z - d[i + 1];
      let t = (px * ex + pz * ez) / len2;
      // The bench fans out behind a bend.
      let nx = d[i + 4] + d[i + 6];
      let nz = d[i + 5] + d[i + 7];
      const nl = Math.sqrt(nx * nx + nz * nz) || 1;
      nx /= nl;
      nz /= nl;
      const inn = -(px * nx + pz * nz);
      if (inn < -WALL_FRONT) continue;
      const slack = (0.25 + 0.3 * Math.max(0, inn)) / Math.sqrt(len2);
      if (t < -slack || t > 1 + slack) continue;
      t = Math.max(0, Math.min(1, t));
      const back = Math.max(WALL_BEHIND, d[i + 12] + (d[i + 13] - d[i + 12]) * t - 1.1);
      if (inn > back) continue;
      const low = d[i + 8] + (d[i + 9] - d[i + 8]) * t + 0.03;
      let cap = low;
      if (inn > WALL_BEHIND) {
        const top = d[i + 10] + (d[i + 11] - d[i + 10]) * t - 0.45;
        if (top > low) cap = low + ((top - low) * (inn - WALL_BEHIND)) / (back - WALL_BEHIND);
      }
      if (cap < h) h = cap;
    }
    return h;
  }

  setClearings(data: Float32Array): void {
    this.clearData = data;
    this.clearHash.clear();
    for (let i = 0; i < data.length; i += 3) {
      const x = data[i];
      const z = data[i + 1];
      const r = data[i + 2];
      for (let ix = Math.floor((x - r) / CLEAR_CELL); ix <= Math.floor((x + r) / CLEAR_CELL); ix++) {
        for (let iz = Math.floor((z - r) / CLEAR_CELL); iz <= Math.floor((z + r) / CLEAR_CELL); iz++) {
          const k = key(ix, iz);
          let list = this.clearHash.get(k);
          if (!list) this.clearHash.set(k, (list = []));
          list.push(i);
        }
      }
    }
  }

  /** True on a road sample whose verge is kept open, including the way back down it. */
  isOpenRoad(index: number): boolean {
    return (this.openRadius?.[index] ?? 0) > 0;
  }

  /**
   * What grows here. A mapped wood stands. A point whose nearest road sample is
   * an open stretch, and which sits inside that stretch's radius, is grazed.
   * Everywhere else keeps the generated forest.
   */
  groundCover(x: number, z: number, y: number): 'wood' | 'pasture' | 'forest' {
    if (insideAny(this.woods, x, z)) return 'wood';
    const near = this.openRadius ? this.nearestRoad(x, z) : null;
    if (near && near.d <= (this.openRadius?.[near.i] ?? 0)) return 'pasture';
    const line = this.scenery.pastureAbove;
    if (line != null && y >= line) return 'pasture';
    return 'forest';
  }

  /** Mark the open stretches, and the samples that come back down the same road. */
  private markOpenRoad(): void {
    const spans = this.scenery.openAlong;
    if (!spans?.length) return;
    const radius = new Float32Array(this.n);
    for (const span of spans) {
      const a = Math.max(0, Math.floor(span.fromM / ROUTE_DS));
      const b = Math.min(this.n - 1, Math.ceil(span.toM / ROUTE_DS));
      for (let i = a; i <= b; i++) radius[i] = Math.max(radius[i], span.radius);
    }
    const marked: number[] = [];
    for (let i = 0; i < this.n; i += 2) if (radius[i] > 0) marked.push(i);
    for (let i = 0; i < this.n; i++) {
      if (radius[i] > 0) continue;
      for (const j of marked) {
        const dx = this.rx[i] - this.rx[j];
        const dz = this.rz[i] - this.rz[j];
        if (dx * dx + dz * dz < 25 * 25) {
          radius[i] = radius[j];
          break;
        }
      }
    }
    this.openRadius = radius;
  }

  /** True inside a clearing, where no trees grow. */
  cleared(x: number, z: number): boolean {
    const data = this.clearData;
    if (!data) return false;
    const list = this.clearHash.get(key(Math.floor(x / CLEAR_CELL), Math.floor(z / CLEAR_CELL)));
    if (!list) return false;
    for (const i of list) {
      const dx = x - data[i];
      const dz = z - data[i + 1];
      if (dx * dx + dz * dz < data[i + 2] * data[i + 2]) return true;
    }
    return false;
  }

  /** True when this road sample is inside a town street. */
  isTown(index: number): boolean {
    return this.town !== null && this.town[index] === 1;
  }

  /** Approximate distance to the nearest road (cheap). */
  roadDistance(x: number, z: number): number {
    const f = this.fine(x, z);
    if (f.d < 30) {
      const n = this.nearestRoad(x, z);
      if (n) return n.d;
    }
    return this.blendDistance(f.d, x, z);
  }

  /** Fine distance near the road, coarse distance field further out. */
  private blendDistance(fineD: number, x: number, z: number): number {
    const edge = STAMP_RADIUS - 20;
    return fineD < edge ? fineD : Math.max(edge, this.medDistAt(x, z));
  }

  /**
   * Real ground height at a point, and how much of it to use (1 inside the grids,
   * fading to 0 at their outer edge). The fine grid fades into the coarse one.
   */
  demAt(x: number, z: number): { h: number; w: number } {
    const out = this.demOut;
    out.h = 0;
    out.w = 0;
    const grids = this.dem;
    if (!grids) return out;
    let h = 0;
    let w = 0;
    for (let k = grids.length - 1; k >= 0; k--) {
      const g = grids[k];
      const fx = (x - g.x0) / g.cell;
      const fz = (z - g.z0) / g.cell;
      if (fx < 0 || fz < 0 || fx >= g.w - 1 || fz >= g.h - 1) continue;
      const edge = Math.min(fx, fz, g.w - 1 - fx, g.h - 1 - fz) * g.cell;
      const t = smoothstep(0, k === grids.length - 1 ? 3000 : 800, edge);
      const gx = Math.floor(fx);
      const gz = Math.floor(fz);
      const tx = fx - gx;
      const tz = fz - gz;
      const d = g.data;
      const W = g.w;
      const v = lerp(lerp(d[gz * W + gx], d[gz * W + gx + 1], tx), lerp(d[(gz + 1) * W + gx], d[(gz + 1) * W + gx + 1], tx), tz) * (g.scale ?? 1);
      if (w === 0) {
        h = v;
        w = t;
      } else {
        h = lerp(h, v, t);
        w = Math.max(w, t);
      }
    }
    out.h = h;
    out.w = w;
    return out;
  }

  /** The widest grid's height at the nearest point it covers. */
  private demEdgeAt(x: number, z: number): number {
    const g = this.dem![this.dem!.length - 1];
    const fx = Math.max(0, Math.min(g.w - 1.001, (x - g.x0) / g.cell));
    const fz = Math.max(0, Math.min(g.h - 1.001, (z - g.z0) / g.cell));
    const i = Math.floor(fz) * g.w + Math.floor(fx);
    const tx = fx % 1;
    const d = g.data;
    return lerp(lerp(d[i], d[i + 1], tx), lerp(d[i + g.w], d[i + g.w + 1], tx), fz % 1) * (g.scale ?? 1);
  }

  /** True when this road has real ground heights. */
  get hasDem(): boolean {
    return this.dem !== null;
  }

  /** True when this road has a land-cover map. */
  get hasCover(): boolean {
    return this.cover !== null;
  }

  /**
   * Steepness of the real ground, as the up component of its normal (1 flat,
   * 0.7 about 45°), and how much real ground there is here (0..1, as demAt).
   * Taken from the DEM 12.5 m either side of the point, so it is the same
   * whatever the mesh cell is (8 m beside the rider, 64 m on the far tiles),
   * and the invented facets and bumps on top of the DEM never flip it.
   * Road banks are not in the DEM either: a bank takes the colour of the slope
   * it was cut into. Returns w = 0 without a DEM.
   */
  demNormalY(x: number, z: number): { ny: number; w: number } {
    const out = this.demNyOut;
    out.ny = 1;
    out.w = 0;
    if (!this.dem) return out;
    const s = 12.5;
    const c = this.demAt(x, z);
    const w = c.w;
    if (w <= 0) return out;
    const e = this.demAt(x + s, z).h;
    const wv = this.demAt(x - s, z).h;
    const so = this.demAt(x, z + s).h;
    const no = this.demAt(x, z - s).h;
    const gx = (e - wv) / (2 * s);
    const gz = (so - no) / (2 * s);
    out.ny = 1 / Math.sqrt(1 + gx * gx + gz * gz);
    out.w = w;
    return out;
  }
  private readonly demNyOut = { ny: 1, w: 0 };

  /**
   * Land-cover class at a point (LandCover), or 0. The fine grid wins, then the
   * far one; inside a grid the nearest node counts (node (i, j) sits exactly at
   * x0 + i·cell, z0 + j·cell, like the heights). A node with no data (0) falls
   * through to the coarser grid.
   */
  coverAt(x: number, z: number): number {
    const grids = this.cover;
    if (!grids) return 0;
    for (const g of grids) {
      const i = Math.round((x - g.x0) / g.cell);
      const j = Math.round((z - g.z0) / g.cell);
      if (i < 0 || j < 0 || i >= g.w || j >= g.h) continue;
      const v = g.data[j * g.w + i];
      if (v !== 0) return v;
    }
    return 0;
  }

  /**
   * How much of each class is around a point: bilinear weights of the four
   * surrounding nodes, summed per class into `out` (length 10). Nodes with no
   * data are left out and the rest rescaled. Returns the weight that was found
   * (0 when nothing is known here). Used for colour, so a class edge is a short
   * blend instead of a staircase of 25 m squares.
   */
  coverMix(x: number, z: number, out: Float32Array): number {
    out.fill(0);
    const grids = this.cover;
    if (!grids) return 0;
    for (const g of grids) {
      const fx = (x - g.x0) / g.cell;
      const fz = (z - g.z0) / g.cell;
      if (fx < 0 || fz < 0 || fx > g.w - 1 || fz > g.h - 1) continue;
      const gx = Math.min(g.w - 2, Math.floor(fx));
      const gz = Math.min(g.h - 2, Math.floor(fz));
      const tx = fx - gx;
      const tz = fz - gz;
      const d = g.data;
      const W = g.w;
      const a = d[gz * W + gx];
      const b = d[gz * W + gx + 1];
      const c = d[(gz + 1) * W + gx];
      const e = d[(gz + 1) * W + gx + 1];
      let sum = 0;
      // Unrolled: this runs once per terrain triangle.
      let wt = (1 - tx) * (1 - tz);
      if (a !== 0 && a <= 9 && wt > 0) { out[a] += wt; sum += wt; }
      wt = tx * (1 - tz);
      if (b !== 0 && b <= 9 && wt > 0) { out[b] += wt; sum += wt; }
      wt = (1 - tx) * tz;
      if (c !== 0 && c <= 9 && wt > 0) { out[c] += wt; sum += wt; }
      wt = tx * tz;
      if (e !== 0 && e <= 9 && wt > 0) { out[e] += wt; sum += wt; }
      if (sum <= 1e-6) continue;
      for (let k = 1; k < 10; k++) out[k] /= sum;
      return 1;
    }
    return 0;
  }

  heightAt(x: number, z: number): number {
    const h = this.rawHeightAt(x, z);
    if (!this.masses.length || !this.nearMass(x, z)) return h;
    // Around tunnels the ground is steep, and a crease narrower than the 8 m ground mesh draws
    // as a comb of steep triangles. A light blur over 6 m smooths it, away from the road (it
    // must stay exactly on its bench) and from the bore (its roof is checked to the decimetre).
    const near = this.nearestRoad(x, z);
    if (!near || near.d < ROAD_HALF_WIDTH + 8) return h;
    if (this.work && (this.work[near.i] === W_TUNNEL || this.work[near.i] === W_GALLERY) && this.workDepth![near.i] > -6 && near.d < BORE_HALF + 8) return h;
    const k = SMOOTH_STEP;
    const avg = (this.rawHeightAt(x + k, z) + this.rawHeightAt(x - k, z) + this.rawHeightAt(x, z + k) + this.rawHeightAt(x, z - k)) / 4;
    const w = 0.5 * smoothstep(ROAD_HALF_WIDTH + 8, ROAD_HALF_WIDTH + 16, near.d);
    return h + (avg - h) * w;
  }

  /** How far the ground beside road sample `i` is the survey's own (SceneryDef.surveyGround), 0..1. */
  private surveyAt(i: number): number {
    const spans = this.scenery.surveyGround;
    if (!spans) return 0;
    const s = i * ROUTE_DS;
    let w = 0;
    for (const [from, to] of spans) w = Math.max(w, smoothstep(from - SURVEY_FADE, from, s) * (1 - smoothstep(to, to + SURVEY_FADE, s)));
    return w;
  }

  private findFlats(spans: NonNullable<NonNullable<SceneryDef['fixes']>['flat']>): Flat[] {
    return spans.map((q) => {
      const pts: number[] = [];
      const flat: Flat = { pts: new Float32Array(0), minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, slope: q.slope, reach: q.reach };
      for (let s = q.from - FLAT_END; s <= q.to + FLAT_END; s += ROUTE_DS) {
        const i = Math.round(s / ROUTE_DS);
        if (i < 1 || i >= this.n - 1) continue;
        const tx = this.rx[i + 1] - this.rx[i - 1], tz = this.rz[i + 1] - this.rz[i - 1];
        const l = Math.hypot(tx, tz) || 1;
        const w = smoothstep(q.from - FLAT_END, q.from, s) * (1 - smoothstep(q.to, q.to + FLAT_END, s));
        pts.push(this.rx[i], this.rz[i], (-tz / l) * q.side, (tx / l) * q.side, this.ry[i], w);
        const out = q.reach + FLAT_FADE;
        flat.minX = Math.min(flat.minX, this.rx[i] - out);
        flat.maxX = Math.max(flat.maxX, this.rx[i] + out);
        flat.minZ = Math.min(flat.minZ, this.rz[i] - out);
        flat.maxZ = Math.max(flat.maxZ, this.rz[i] + out);
      }
      flat.pts = Float32Array.from(pts);
      return flat;
    });
  }

  /**
   * The set stretches where the ground beside the road is laid flat (SceneryDef.fixes.flat): no
   * mound or bank there, only a gentle rise or fall from the verge. It lowers the ground, never
   * raises it, fades out past its reach and over 20 m at both ends, and leaves the bank of a road
   * higher or lower alone.
   */
  private layFlat(x: number, z: number, h: number): number {
    for (const f of this.flats) {
      if (x < f.minX || x > f.maxX || z < f.minZ || z > f.maxZ) continue;
      const p = f.pts;
      let best = Infinity, k = 0;
      for (let i = 0; i < p.length; i += FLAT_STRIDE) {
        const d2 = (p[i] - x) ** 2 + (p[i + 1] - z) ** 2;
        if (d2 < best) {
          best = d2;
          k = i;
        }
      }
      const lat = (x - p[k]) * p[k + 2] + (z - p[k + 1]) * p[k + 3];
      // Past the last point (beyond an end) it is not this stretch any more.
      const along = Math.abs((x - p[k]) * p[k + 3] - (z - p[k + 1]) * p[k + 2]);
      if (lat <= ROAD_HALF_WIDTH + 1.2 || along > 6) continue;
      let w = p[k + 5] * (1 - smoothstep(f.reach, f.reach + FLAT_FADE, lat));
      const near = this.nearestRoad(x, z);
      if (near && Math.abs(near.elev - p[k + 4]) > 4) w *= smoothstep(8, 24, near.d);
      if (w <= 0) continue;
      const target = p[k + 4] - 0.3 + f.slope * Math.max(0, lat - (ROAD_HALF_WIDTH + 2));
      if (target < h) h += (target - h) * w;
    }
    return h;
  }

  private findDrops(spans: NonNullable<NonNullable<SceneryDef['fixes']>['drops']>): Drop[] {
    return spans.map((q) => {
      const reach = q.reach ?? DROP_REACH;
      const drop: Drop = { pts: new Float32Array(0), roads: new Float32Array(0), depth: q.depth, reach, minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
      const pts: number[] = [];
      for (let i = Math.max(1, Math.round(q.from / ROUTE_DS)); i <= Math.min(this.n - 2, Math.round(q.to / ROUTE_DS)); i++) {
        const tx = this.rx[i + 1] - this.rx[i - 1], tz = this.rz[i + 1] - this.rz[i - 1];
        const l = Math.hypot(tx, tz) || 1;
        pts.push(this.rx[i], this.rz[i], (-tz / l) * q.side, (tx / l) * q.side, this.ry[i]);
        drop.minX = Math.min(drop.minX, this.rx[i] - reach);
        drop.maxX = Math.max(drop.maxX, this.rx[i] + reach);
        drop.minZ = Math.min(drop.minZ, this.rz[i] - reach);
        drop.maxZ = Math.max(drop.maxZ, this.rz[i] + reach);
      }
      const roads: number[] = [];
      for (let i = 0; i < this.n; i++) {
        if (this.rx[i] < drop.minX - 40 || this.rx[i] > drop.maxX + 40 || this.rz[i] < drop.minZ - 40 || this.rz[i] > drop.maxZ + 40) continue;
        const past = Math.max(0, q.from - i * ROUTE_DS, i * ROUTE_DS - q.to);
        // A leg on the other side of this road (the hairpin above it) stands on that side's own ground.
        if (past > 40) {
          let best = Infinity, lat = 0;
          for (let k = 0; k < pts.length; k += DROP_STRIDE) {
            const dx = this.rx[i] - pts[k], dz = this.rz[i] - pts[k + 1];
            if (dx * dx + dz * dz >= best) continue;
            best = dx * dx + dz * dz;
            lat = dx * pts[k + 2] + dz * pts[k + 3];
          }
          // ...and the way back down this very road (a real climb's lap) is no other leg: it has the same brink.
          if (lat < 0 || best < 9) continue;
        }
        const keep = smoothstep(0, DROP_END, past);
        roads.push(this.rx[i], this.rz[i], this.ry[i], ROAD_HALF_WIDTH + lerp(DROP_EDGE, DROP_KEEP, keep), lerp(DROP_PITCH, DROP_KEEP_PITCH, keep));
      }
      drop.pts = Float32Array.from(pts);
      drop.roads = Float32Array.from(roads);
      return drop;
    });
  }

  /**
   * The abysses (SceneryDef.fixes.drops): past the brink the ground is a rock face down to `depth`,
   * then runs on nearly level until the real slope is as low. Held up by a cone from every road
   * nearby, so no other leg of a hairpin, and no end of the stretch, stands over the edge.
   */
  private fallAway(x: number, z: number, h: number): number {
    for (const f of this.drops) {
      if (x < f.minX || x > f.maxX || z < f.minZ || z > f.maxZ) continue;
      const p = f.pts;
      let best = Infinity, k = 0;
      for (let i = 0; i < p.length; i += DROP_STRIDE) {
        const d2 = (p[i] - x) ** 2 + (p[i + 1] - z) ** 2;
        if (d2 < best) {
          best = d2;
          k = i;
        }
      }
      const lat = (x - p[k]) * p[k + 2] + (z - p[k + 1]) * p[k + 3];
      if (lat <= ROAD_HALF_WIDTH || lat >= f.reach) continue;
      // Past an end it opens out like a fan, so the sides of the cut are slopes too.
      const along = Math.abs((x - p[k]) * p[k + 3] - (z - p[k + 1]) * p[k + 2]);
      const w = (1 - smoothstep(2, 14 + lat * 0.7, along)) * (1 - smoothstep(f.reach - Math.min(DROP_FADE, f.reach / 3), f.reach, lat));
      if (w <= 0) continue;
      let target = p[k + 4] - 0.3 - f.depth - lat * DROP_FLOOR;
      if (target >= h) continue;
      const r = f.roads;
      for (let i = 0; i < r.length; i += DROP_STRIDE) {
        const top = r[i + 2] - 0.3;
        if (top <= target) continue;
        const d = Math.hypot(r[i] - x, r[i + 1] - z);
        target = Math.max(target, top - Math.max(0, d - r[i + 3]) * r[i + 4]);
      }
      if (target < h) h += (target - h) * w;
    }
    return h;
  }

  /** Inside the box where some tunnel's rock is shaped. */
  private nearMass(x: number, z: number): boolean {
    for (const m of this.masses) {
      if (m.gallery) continue;
      if (x > m.minX - MASS_REACH && x < m.maxX + MASS_REACH && z > m.minZ - MASS_REACH && z < m.maxZ + MASS_REACH) return true;
    }
    return false;
  }

  private rawHeightAt(x: number, z: number): number {
    const sc = this.scenery;
    // Not round a tunnel: its mountain is shaped with the wide shelf and rock cut.
    const tight = !!sc.tightVerge && !(this.masses.length && this.nearMass(x, z));
    const f = this.fine(x, z);
    let d = this.blendDistance(f.d, x, z);
    let roadElev = f.elev;
    let roadI = -1;
    if (d < 110) {
      const n = this.nearestRoad(x, z, true);
      if (n && n.d < 100) {
        d = n.d;
        roadElev = n.elev;
        roadI = n.i;
      }
    }
    if (roadI < 0 && d < 180) roadI = this.stampedNear(x, z);
    const survey = tight && roadI >= 0 ? this.surveyAt(roadI) : 0;
    const coarse = this.coarseAt(x, z);
    const med = this.medAt(x, z);
    // A narrow lane's hairpins have no stone walls to hide the ground beside them (`noWalls`), and
    // `f.elev` is the mean of every leg nearby: 9 m under the upper leg of a steep pair, a ditch
    // along its uphill side (Los Machucos). There the ground starts from the leg it lies by, the
    // same shift for the road's own ground (`under`), so the DEM's rise and fall stay true.
    let shift = 0;
    // With `legGround` the same holds beside every hairpin of a wide road: that mean lay 5-8 m over the
    // lower legs, a long mound along the valley side (Sella Ronda, 12.12-12.43 km).
    if ((sc.lane || sc.legGround) && roadI >= 0 && f.w > 1e-6 && d < LEG_REACH - 4) {
      shift = (this.legElev(x, z, roadElev) - f.elev) * (1 - smoothstep(LEG_REACH * 0.6, LEG_REACH - 4, d));
    }
    const local = f.w > 1e-6 ? f.elev + shift : med;
    const base = lerp(lerp(local, med, smoothstep(70, 270, d)), coarse, smoothstep(600, 2800, d));

    const noise = this.noise;
    const ridge = noise.ridged(x / 3600, z / 3600, 5);
    // Large mountains start climbing again just past the verge, so a roadside
    // bank runs on into the range instead of sitting on a flat shelf.
    const large = this.largeMountain();
    const rise = smoothstep(large ? 55 : 30, large ? 1400 : 2600, d);
    const mtn = sc.mountainHeight * rise * Math.sqrt(rise) * (ridge * 1.35 - 0.1);
    const hills = noise.fbm(x / 420, z / 420, 3) * (16 + sc.mountainHeight * 0.03) * smoothstep(8, 160, d);
    const bumps = noise.noise(x / 60, z / 60) * 2.2 * smoothstep(10, 40, d);
    let natural = base + mtn + hills + bumps;
    let mountain = NaN;
    // With `legGround`: the real hillside's height here, the most a rock cut's bank may rise to.
    let hillside = Infinity;
    if (this.dem) {
      // Real ground. Near the road it gives way to the road's own elevation so the
      // asphalt sits on a bench; low-poly facets come from a little noise.
      const real = this.demAt(x, z);
      // Far out, where the real ground runs out (`demAt` fades at the grids' edge), the map goes on
      // at the edge's own height. The made-up mountains stood there as a ring of sharp peaks, higher
      // than anything real, on a climb with a big rise (Gamoniteiro, 2026-12-22).
      if (real.w < 1) natural = lerp(natural, this.demEdgeAt(x, z) + hills + bumps, smoothstep(600, 2800, d));
      if (real.w > 0) {
        const far = smoothstep(40, 220, d);
        let ground = lerp(local, real.h, far);
        // Where the real ground falls away below the road (the valley side), the ground
        // falls with it from a few metres past the verge: the DEM's own drop, measured from
        // the DEM under the road, so a road built above or below the DEM does not get an
        // embankment. Without it the bench stayed level 40 m out and hid the valley
        // (Mangart after the second tunnel). The 0.9 floor below keeps it from being a wall.
        // The same on the uphill side: the mountain rises above the road as the DEM rises
        // above the road's own ground, from the verge, instead of a bench level with the road
        // for 40 m (a tunnel then stood in the middle of nowhere). Over a tunnel `under` is
        // carried across from the portals, so the mountain the bore goes through is the DEM's.
        // Not in a town: its houses stand on the bench. The town's share of the nearby road
        // (any leg of it) turns both off smoothly, but for a side set open (Souin's valley side).
        const open = this.openSide && roadI >= 0 ? this.openSide[roadI * 2 + (this.lateral(roadI, x, z) > 0 ? 1 : 0)] : 0;
        const rel = (real.h - f.under - shift) * (1 - Math.min(1, f.town * 4) * (1 - open));
        if (rel < 0) {
          const fall = tight ? smoothstep(ROAD_HALF_WIDTH + 1.5, ROAD_HALF_WIDTH + 18, d) : smoothstep(ROAD_HALF_WIDTH + 8, 60, d);
          ground += rel * fall * (1 - far);
        }
        else if (rel > 0) ground += rel * smoothstep(ROAD_HALF_WIDTH + 4, 45, d) * (1 - far);
        // A survey fine enough to be the ground itself (SceneryDef.surveyGround): the slope as
        // measured, in place of the sum above. `local` is the mean of every leg nearby, metres off
        // each of them beside a hairpin, which left a ditch along one leg and a mound along the other.
        if (survey > 0) ground = lerp(ground, real.h + (local - f.under) * (1 - far), survey * (1 - Math.min(1, f.town * 4)));
        const facets = noise.fbm(x / 160, z / 160, 2) * 4 * smoothstep(20, 140, d);
        if (sc.legGround && f.under === f.under) hillside = lerp(local + Math.max(0, real.h - f.under - shift), real.h, far) + facets + bumps;
        natural = lerp(natural, ground + facets + bumps, real.w);
        // The same ground with the whole of the DEM's rise over the road's own ground, at any
        // distance: the mountain a tunnel goes through (overStructure).
        if (this.masses.length && f.under === f.under && real.w > 0.99) mountain = lerp(local + real.h - f.under, real.h, far) + facets + bumps;
      }
    }

    if (sc.waterLevel !== null && !sc.lakeshore) {
      const sea = smoothstep(-0.05, 0.35, noise.fbm(x / 6500 + 17.3, z / 6500 - 4.1, 2));
      natural -= (Math.max(60, base - sc.waterLevel + 40) * sea) * smoothstep(120, 700, d);
    }

    let shaped = natural;
    // The cut blended across the carriageways in range, faded out by the exact distance
    // (roadCut's 2 m cache would turn a fade into stairs).
    // A tight verge has no wide rock bench: its rock stands at the road (world/crags.ts).
    const cutNear = roadI >= 0 && !tight ? this.roadCut(x, z) : 0;
    const cutFade = 1 - smoothstep(CUT_FADE, CUT_FADE_END, d);
    const cut = cutNear * cutFade;
    // The near terrain grid is 8 m. The bank has to start far enough out that a
    // triangle covering the asphalt stays flat, or the slope cuts through the road.
    // A hairpin's other leg is closer than that. pairBank joins the two legs with
    // the same kind of slope used here, and meshStep only refines those cells.
    const clear = ROAD_HALF_WIDTH + 14;
    if (cut > 0.05 && roadI >= 0) {
      const rising = this.lateral(roadI, x, z) * this.uphill[roadI] >= 0 ? 1 : -1;
      const along = Math.max(0, d - clear);
      if (large) {
        // Above the gravel line the bank is the same loose stone as the hillside:
        // a gentler rise that keeps going, and a little more fall on the downhill side.
        const gravel = sc.screeLine != null && roadElev > sc.screeLine;
        if (rising > 0) {
          const toe = Math.min(along, gravel ? 18 : 10) * (gravel ? 0.55 : 0.9);
          const fade = (1 - smoothstep(gravel ? 46 : 32, gravel ? 120 : 78, d)) * cut;
          // Laid on top of a slope that rises by itself, the bank stood over it and came down again
          // behind: a mound. It is steep only until it meets the real hillside.
          shaped = Math.max(natural, Math.min(natural + toe * fade, hillside));
        } else {
          const drop = Math.min(along, gravel ? 14 : 12) * (gravel ? 0.28 : 0.16);
          const fade = (1 - smoothstep(gravel ? 40 : 34, gravel ? 96 : 80, d)) * cut;
          shaped = natural - drop * fade;
        }
      } else if (rising > 0) {
        const target = roadElev - 0.3 + Math.min(along * (0.62 + 0.28 * cut), 9 + 16 * cut);
        const keep = (1 - smoothstep(clear + 40, clear + 150, d)) * cut;
        shaped = lerp(natural, Math.max(natural, target), keep);
      } else {
        const target = roadElev - 0.3 - Math.min(along * (0.38 + 0.24 * cut), 5 + 12 * cut);
        const keep = (1 - smoothstep(clear + 12, clear + 80, d)) * cut;
        shaped = lerp(natural, Math.min(natural, target), keep);
      }
    }

    const shoulder = cut > 0.05 ? clear + 4 : ROAD_HALF_WIDTH + (tight ? 9 : 24);
    const blendStart = cut > 0.05 ? clear : ROAD_HALF_WIDTH + 1.2;
    const w = smoothstep(blendStart, shoulder, d);
    let h = lerp(roadElev - 0.3, shaped, w);
    // A grid vertex on the asphalt stays at the road, even when the bank beside it is steep.
    if (roadI >= 0 && d < ROAD_HALF_WIDTH + 1.6) h = roadElev - 0.3;
    // The blend above is only a few metres wide, and beside a hairpin `shaped` is
    // already the next terrace. Dumping that offset across the blend is a wall at
    // the verge. Climb away from the flat shelf at the cut pitch, and let the
    // hillside take over further out, where the run is long enough.
    let verge = ROAD_HALF_WIDTH + 2.4;
    let pitched = h;
    if (roadI >= 0 && d < 160) {
      // The shoulder narrows with the same fade, linearly: through smoothstep(0, 0.35, cut)
      // it would lose 11 m in the last few metres of the fade.
      verge = lerp(ROAD_HALF_WIDTH + 2.4, clear, smoothstep(0, 0.35, cutNear) * cutFade);
      const own = roadElev - 0.3 + Math.max(0, d - verge) * 0.9;
      // A lower road's cone is only an upper bound past this road's own verge.
      // Inside the verge it punches a hole through the shoulder: the rail's
      // triangle then sits in the air.
      let cap = own;
      if (d > verge) cap = Math.min(own, this.coneCap(x, z, verge));
      const floor = roadElev - 0.3 - Math.max(0, d - verge) * 0.9;
      if (pitched > cap) pitched = lerp(cap, pitched, smoothstep(70, 150, d));
      // The downhill side had the same fault: the valley is already low at the
      // verge, and blending it in over 4 m is a wall you fall off. Drop at 0.9.
      if (pitched < floor) pitched = lerp(floor, pitched, smoothstep(70, 150, d));
    }
    // Between the two legs the bank owns the ground. Mixing it with the shelf
    // lets the nearest road flip to the terrace above, which is a step, and on
    // the grid that step is a triangular fin. A town turns the rock cut off,
    // but the two carriageways are still there.
    if (roadI >= 0 && d < 80) {
      h = d >= ROAD_HALF_WIDTH + 1.6 ? this.bankAt(x, z, d, roadI, roadElev, pitched, hillside) : pitched;
      // On the inside of a tight bend the nearest road jumps from one stretch to the other, and
      // each can have a different partner leg (Mangart's summit ring: an 8 m step 25 m off the
      // road). Blend with the other stretch's bank over the last 6 m before the switch, so both
      // sides meet at the same height.
      if (d >= ROAD_HALF_WIDTH + 1.6) {
        const o = this.otherStretch(x, z, roadI, d + 6);
        if (o) {
          const h2 = this.bankAt(x, z, o.d, o.i, o.elev, pitched, hillside);
          h = lerp(h2, h, 0.5 + 0.5 * smoothstep(0, 6, o.d - d));
        }
      }
    } else {
      h = pitched;
    }
    // The bank can still step when the nearest carriageway flips and a different
    // pair of feet is chosen. Every nearby road owns a 0.9 wedge. The ground
    // stays inside the overlap, which is continuous. A stack closer than that
    // pitch has no overlap; the bank is allowed to be steeper there.
    // The wedges start at the narrowest shoulder, the same for every point, so they do
    // not change when the nearest road does. They used to start at `clear`: where the
    // cut is weak this road's own floor starts nearer, at `verge`, and the wedge lifted
    // the ground back by up to 10 m at `clear`, which the 8 m grid drew as a row of
    // teeth (Ventoux's summit). From the narrowest shoulder they never undercut the floor.
    if (roadI >= 0 && d > CONE_VERGE && d < 150) {
      const hi = this.coneCap(x, z, CONE_VERGE);
      const lo = this.coneFloor(x, z, CONE_VERGE);
      // Fade the clamp out as the wedges stop overlapping. Switching it off at a
      // fixed gap flipped neighbouring grid points between clamped and free. Where
      // the wedges cross (floor above cap) hold the ground between the two: picking
      // one by which side of the cap the ground is on flipped it by the gap.
      const k = 1 - smoothstep(1, 5, lo - hi);
      if (k > 0) {
        const t = smoothstep(70, 150, d);
        const held = Math.min(Math.max(h, Math.min(lo, hi)), Math.max(lo, hi));
        h = lerp(h, lerp(held, h, t), k);
      }
    }
    // The nearest carriageway can be the one above this lane. Hold the ground
    // down to every carriageway the point actually sits on, or that lane is buried.
    if (roadI >= 0 && d < ROAD_HALF_WIDTH + 0.85) h = Math.min(h, this.carriagewayCap(x, z, roadI, roadElev));
    if (sc.lakeshore && sc.waterLevel !== null && d > clear) {
      const water = sc.waterLevel;
      if (this.insideLoop(x, z, d < clear + 48)) {
        const bed = water - 1.4;
        const t = smoothstep(clear, clear + 8, d);
        h = lerp(roadElev - 0.3, bed, t);
      } else if (h < water + 2.5) {
        h = water + 2.5;
      }
    }
    // A low beach by the start arch, so a pier there can sit just above the boats.
    if (sc.lakeshore && sc.waterLevel !== null && roadI >= 0 && d > ROAD_HALF_WIDTH + 10) {
      const len = this.n * ROUTE_DS;
      const along = roadI * ROUTE_DS;
      const fromStart = Math.min(along, len - along);
      const cove = 1 - smoothstep(80, 170, fromStart);
      if (cove > 0 && this.insideLoop(x, z, true)) {
        const water = sc.waterLevel;
        const edge = ROAD_HALF_WIDTH + 10;
        const beach = ROAD_HALF_WIDTH + 18;
        const shelf = water + 0.7;
        const t = smoothstep(edge, beach, d);
        let shoreH = lerp(roadElev - 0.3, shelf, t);
        const bed = water - 1.4;
        shoreH = lerp(shoreH, bed, smoothstep(beach, beach + 12, d));
        h = lerp(h, shoreH, cove);
      }
    }
    if (this.survey && this.dem) {
      const real = this.demAt(x, z);
      if (real.w > 0.99) h = this.survey.at(x, z, h, real.h);
    }
    if (this.surveyAreas && this.dem) for (const a of this.surveyAreas) {
      const r = Math.hypot(x - a.x, z - a.z);
      if (r >= a.r + a.fade) continue;
      const real = this.demAt(x, z);
      // Beside the ridden road its own verge and bank stay, whatever the circle reaches.
      if (real.w > 0.99) h = lerp(h, real.h, (1 - smoothstep(a.r, a.r + a.fade, r)) * smoothstep(12, 40, d));
    }
    if (this.walls && roadI >= 0) h = this.underWall(x, z, h);
    if (this.work && roadI >= 0 && this.work[roadI]) h = this.overWork(x, z, h, d, roadI, roadElev);
    if (this.banks.length) h = this.steepBank(x, z, h);
    if (this.masses.length) h = this.overStructure(x, z, h, mountain);
    if (this.gorges.length) h = this.underBridge(x, z, h, d, roadI);
    if (this.underpasses.length) h = this.underOwnBridge(x, z, h);
    if (this.lakes.length) h = this.raiseShore(x, z, h, d, roadElev);
    // After the structures: a side road over a tunnel's hill lies on that hill.
    if (this.side) h = this.underSideRoad(x, z, h, roadI >= 0 ? d : Infinity, roadI, roadElev);
    h = this.carveLake(x, z, h, d);
    h = this.carveRiver(x, z, h, d);
    if (this.flats.length) h = this.layFlat(x, z, h);
    if (this.drops.length) {
      const low = this.fallAway(x, z, h);
      // A stream at the foot of the abyss: its channel again in the ground as it is now, or it is a slit no triangle shows.
      h = low < h ? this.carveRiver(x, z, low, d) : low;
    }
    if (this.infields) h = this.infields.at(x, z, h);
    if (this.crags) h = this.raiseCrag(x, z, h);
    // A rock face's ground may not climb over a narrow lane's edge: its low side is in sight all along.
    if (this.crags && this.twin && roadI >= 0 && d < ROAD_HALF_WIDTH) h = Math.min(h, roadElev - 0.3);
    h = this.applyPads(x, z, this.raiseIsland(x, z, h, d));
    h = this.paveLot(x, z, h, d, roadElev);
    return h;
  }

  /**
   * Tunnels and galleries, one entry each (the way back down carries the same marks and is
   * skipped), which side the mountain rises on, and the open road samples that lead to each
   * portal (`approach`).
   */
  private findMasses(): Mass[] {
    const work = this.work;
    const depth = this.workDepth;
    const out: Mass[] = [];
    if (!work || !depth) return out;
    const n = this.n;
    const roofed = (i: number) => (work[i] === W_TUNNEL || work[i] === W_GALLERY) && depth[i] > 0;
    for (let i = 0; i < n; i++) {
      if (!roofed(i) || (i > 0 && roofed(i - 1) && work[i - 1] === work[i])) continue;
      let j = i;
      while (j + 1 < n && roofed(j + 1) && work[j + 1] === work[i]) j++;
      const mx = (this.rx[i] + this.rx[j]) / 2, mz = (this.rz[i] + this.rz[j]) / 2;
      if (out.some((m) => Math.hypot((this.rx[m.i0] + this.rx[m.i1]) / 2 - mx, (this.rz[m.i0] + this.rz[m.i1]) / 2 - mz) < 8)) continue;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      // The side the real ground rises on, 40 m out, over the whole structure.
      let lean = 0;
      for (let k = i; k <= j; k++) {
        minX = Math.min(minX, this.rx[k]);
        maxX = Math.max(maxX, this.rx[k]);
        minZ = Math.min(minZ, this.rz[k]);
        maxZ = Math.max(maxZ, this.rz[k]);
        const q = Math.min(n - 1, k + 2), p = Math.max(0, k - 2);
        let tx = this.rx[q] - this.rx[p], tz = this.rz[q] - this.rz[p];
        const len = Math.hypot(tx, tz) || 1;
        tx /= len;
        tz /= len;
        const ax = this.rx[k] - tz * 40, az = this.rz[k] + tx * 40;
        const bx = this.rx[k] + tz * 40, bz = this.rz[k] - tx * 40;
        const side = Math.sign(this.lateral(k, ax, az)) || 1;
        if (this.dem) lean += (this.demAt(ax, az).h - this.demAt(bx, bz).h) * side;
        else lean += this.uphill[k];
      }
      out.push({ gallery: work[i] === W_GALLERY, i0: i, i1: j, minX, maxX, minZ, maxZ, up: lean >= 0 ? 1 : -1, ...(this.workLow?.[i] ? { low: true } : {}) });
    }
    // The road leading out of each portal: open samples up to 64 m along the road from a roofed
    // one (on either leg), not road that merely passes near a portal after a hairpin.
    if (out.length) {
      this.approach = new Uint16Array(n);
      const run = 32;
      for (let q = 0; q < n; q++) {
        if (roofed(q)) continue;
        let k = -1;
        for (let t = 1; t <= run && k < 0; t++) {
          if (q - t >= 0 && roofed(q - t)) k = q - t;
          else if (q + t < n && roofed(q + t)) k = q + t;
        }
        if (k < 0) continue;
        for (let mi = 0; mi < out.length; mi++) {
          const m = out[mi];
          if (work[m.i0] !== work[k]) continue;
          let hit = false;
          for (let j = m.i0; j <= m.i1 && !hit; j++) hit = Math.abs(this.rx[j] - this.rx[k]) < 6 && Math.abs(this.rz[j] - this.rz[k]) < 6;
          if (hit) {
            this.approach[q] = mi + 1;
            break;
          }
        }
      }
    }
    return out;
  }

  /** The nearest sample of the road leading into mass `mi`'s portals, within 64 m, or -1. */
  private nearestApproach(x: number, z: number, mi: number): number {
    const approach = this.approach!;
    const cx = Math.floor(x / HASH_CELL);
    const cz = Math.floor(z / HASH_CELL);
    let best = -1;
    let bestD = 64 * 64;
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const cell = this.groundHash.cell(cx + dx, cz + dz);
        if (cell < 0) continue;
        for (let q = this.groundHash.start[cell], qEnd = this.groundHash.start[cell + 1]; q < qEnd; q++) {
          const i = this.groundHash.items[q];
          if (approach[i] !== mi + 1) continue;
          const d2 = (this.rx[i] - x) ** 2 + (this.rz[i] - z) ** 2;
          if (d2 < bestD) {
            bestD = d2;
            best = i;
          }
        }
      }
    }
    return best;
  }

  /**
   * The highest the ground may stand here and leave every open road its own ground: each road
   * sample within reach allows its height − 0.4 m, plus 1 m per metre past its verge (a cutting
   * beside it). The minimum of these wedges is continuous, so it leaves no seam where the
   * nearest road changes. Left out: samples under a roof, roads more than 2 m below `floor`
   * (a road below a gallery is not under its slope), and the road leading into mass `own`'s
   * portals for points inside that portal (`inside` metres in): there the bore is.
   */
  private openCap(x: number, z: number, floor: number, own: number, inside: number, face = false): number {
    const work = this.work!;
    const depth = this.workDepth!;
    const approach = this.approach;
    const cx = Math.floor(x / HASH_CELL);
    const cz = Math.floor(z / HASH_CELL);
    let cap = Infinity;
    const lift = Math.max(0, inside) * 2.5;
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const cell = this.hash.cell(cx + dx, cz + dz);
        if (cell < 0) continue;
        for (let q = this.hash.start[cell], qEnd = this.hash.start[cell + 1]; q < qEnd; q++) {
          const i = this.hash.items[q];
          if ((work[i] === W_TUNNEL || work[i] === W_GALLERY) && depth[i] > 0) continue;
          const e = this.ry[i];
          if (e < floor - 2) continue;
          const ddx = this.rx[i] - x, ddz = this.rz[i] - z;
          const dist = Math.sqrt(ddx * ddx + ddz * ddz);
          let c = e - 0.4 + Math.max(0, dist - ROAD_HALF_WIDTH - 2);
          if (approach && approach[i] === own + 1) {
            // The road into the portal is cut into the rock: on the uphill side the face beside
            // it stands at 3 in 1 (`face`).
            if (face) c = e - 0.4 + Math.max(0, dist - ROAD_HALF_WIDTH - 1.2) * APPROACH_FACE;
            c += lift;
          }
          if (c < cap) cap = c;
        }
      }
    }
    return cap;
  }

  /**
   * The mountain a tunnel goes through and the slope an avalanche gallery stands under, shaped
   * on the structure's own line, never on the nearest road sample: nearest-road shaping leaves
   * a seam wherever two roads' areas meet, and at a tunnel that seam is a wall in the bore.
   *
   * Tunnel: the real mountain (`mountain`, the DEM lifted onto the road's own ground, see the
   * fine tiles) where it stands, and at least a rock shape: ROOF over the bore, rising in from
   * each portal at MASS_RISE up to MASS_HUMP, a rounded shoulder up the uphill side
   * (MASS_SHOULDER), falling at 0.8 on the valley side, fading out toward MASS_REACH; past each
   * portal a face falling at MASS_FACE (1.5 times that on the valley side, which stays open),
   * and uphill of the road leading in a rock face for APPROACH_ROCK metres before the portal. Gallery: the slope climbs from its roof on the
   * uphill side at 0.45, handing over to the real slope 6-30 m out (no ridge), fading out
   * 20 m past its ends.
   * Everything stays under `openCap`: every open road keeps its ground.
   */
  private overStructure(x: number, z: number, h: number, mountain: number): number {
    for (let mi = 0; mi < this.masses.length; mi++) {
      const m = this.masses[mi];
      const reach = m.gallery ? 60 : MASS_REACH;
      if (x < m.minX - reach || x > m.maxX + reach || z < m.minZ - reach || z > m.maxZ + reach) continue;
      let best = -1;
      let bestD = Infinity;
      for (let k = m.i0; k <= m.i1; k++) {
        const dx = x - this.rx[k], dz = z - this.rz[k];
        const dd = dx * dx + dz * dz;
        if (dd < bestD) {
          bestD = dd;
          best = k;
        }
      }
      if (best < 0 || bestD > reach * reach) continue;
      // Measured from the nearer portal while the nearest sample is within 10 m of it: past a
      // portal the nearest sample need not be the end one (a road curving away beside it).
      const a = best - m.i0 <= m.i1 - best ? (best - m.i0 <= 5 ? m.i0 : -1) : m.i1 - best <= 5 ? m.i1 : -1;
      let beyond = 0;
      if (a >= 0) {
        const b = a === m.i0 ? Math.min(m.i1, a + 2) : Math.max(m.i0, a - 2);
        const tx = this.rx[a] - this.rx[b], tz = this.rz[a] - this.rz[b];
        const len = Math.hypot(tx, tz) || 1;
        beyond = ((x - this.rx[a]) * tx + (z - this.rz[a]) * tz) / len;
      }
      const inside = Math.min(best - m.i0, m.i1 - best) * ROUTE_DS - Math.max(0, beyond);
      const lat = this.lateral(best, x, z) * m.up;
      const base = this.ry[best];
      const dl = Math.abs(lat);
      let cover: number;
      let faceSide = lat >= 0;
      if (m.low) {
        // An underpass: the piste runs over the roof on a bank of earth that meets the real
        // slope on both sides, falling at UNDERPASS_FALL past the portals and to the valley.
        // No hump, no shoulder, no rock face before the portals, no DEM mountain laid over it.
        if (beyond > 20) continue;
        // Level over the bore and the portal's wings (BORE_HALF + 6 m), then falling away.
        const e = Math.max(0, dl - (BORE_HALF + 7));
        const v = ROOF - Math.max(0, beyond) * MASS_FACE - e * UNDERPASS_FALL;
        if (v <= 0) continue;
        cover = base + v;
      } else if (m.gallery) {
        if (beyond > 20 || lat < 0) continue;
        const e = dl - (BORE_HALF + 0.6);
        if (e < 0) continue;
        // From the roof up at 0.45 per metre, handing over to the real slope 6-30 m out. It used
        // to turn down at 0.7 after 22 m: a ridge along the gallery with a trough behind it,
        // drawn as a line of grey steps (Giau's long gallery).
        const fade = beyond > 0 ? 1 - smoothstep(0, 20, beyond) : 1;
        const lift = base + (ROOF + e * 0.45) * fade - h;
        if (lift <= 0) continue;
        cover = h + lift * (1 - smoothstep(6, 30, e));
      } else {
        if (beyond > APPROACH_ROCK) continue;
        // The rock on the structure's line: ROOF over the bore, rising inward from the portals,
        // past a portal a face falling away. Uphill a rounded shoulder, valley side a fall of
        // 0.8; both fade out toward the reach, so the shape has no ridge or edge sharper than
        // the 8 m ground mesh can draw without a comb of steep triangles.
        cover = -Infinity;
        if (beyond <= 45) {
          const crest = ROOF + Math.min(MASS_HUMP, Math.max(0, inside) * MASS_RISE) - Math.max(0, beyond) * (lat < 0 ? MASS_FACE * 1.5 : MASS_FACE);
          const v = crest + massSide(lat);
          cover = base + (v > 0 ? v * massFade(dl) : v);
        }
        // Uphill of the road leading in, measured across that road: the rock face the portal
        // is cut into starts well before it, full height for APPROACH_ROCK - 30 m, then dying
        // away, and fading out 30-60 m from that road.
        if (beyond > 0 && a >= 0 && this.approach) {
          const q = this.nearestApproach(x, z, mi);
          if (q >= 0) {
            const k = Math.min(this.n - 1, q + 2), p = Math.max(0, q - 2);
            let tx = this.rx[k] - this.rx[p], tz = this.rz[k] - this.rz[p];
            const dx = this.rx[Math.min(m.i1, a + 2)] - this.rx[Math.max(m.i0, a - 2)];
            const dz = this.rz[Math.min(m.i1, a + 2)] - this.rz[Math.max(m.i0, a - 2)];
            if (tx * dx + tz * dz < 0) {
              tx = -tx;
              tz = -tz;
            }
            const len = Math.hypot(tx, tz) || 1;
            const la = (((x - this.rx[q]) * -tz + (z - this.rz[q]) * tx) / len) * m.up;
            faceSide = la >= 0;
            if (la > 0) {
              const keep = 1 - smoothstep(APPROACH_ROCK - 30, APPROACH_ROCK, beyond);
              const face = this.ry[q] + (ROOF + massSide(la)) * keep * massFade(la);
              const wa = 1 - smoothstep(30, 60, la);
              if (face > cover) cover = cover === -Infinity ? lerp(h, face, wa) : cover + (face - cover) * wa;
            }
          }
        }
        if (cover === -Infinity) continue;
        // The real mountain, faded in from 25 m before each portal and out toward the reach.
        if (mountain === mountain) {
          const w = smoothstep(-25, 5, inside) * (1 - smoothstep(MASS_REACH - 40, MASS_REACH, dl));
          if (w > 0) cover = Math.max(cover, lerp(h, mountain, w));
        }
      }
      if (cover <= h) continue;
      cover = Math.min(cover, this.openCap(x, z, m.gallery ? base : -Infinity, mi, m.gallery ? 0 : inside, !m.gallery && faceSide));
      // The roof over the bore itself is never given up, whatever road runs close below.
      if (!m.gallery && beyond <= 0 && dl <= BORE_HALF + 2) cover = Math.max(cover, base + ROOF);
      if (cover > h) h = cover;
    }
    return h;
  }

  /**
   * The bridges with a drop under them, one entry each (the way back down a real road carries
   * the same marks and is skipped): the chord from end to end, its heights and the depth.
   */
  private findGorges(): Gorge[] {
    const work = this.work;
    const depth = this.workDepth;
    const out: Gorge[] = [];
    if (!work || !depth) return out;
    const n = this.n;
    for (let i = 0; i < n; i++) {
      if (work[i] !== W_BRIDGE || depth[i] <= 0 || (i > 0 && work[i - 1] === W_BRIDGE && depth[i - 1] > 0)) continue;
      let j = i;
      while (j + 1 < n && work[j + 1] === W_BRIDGE && depth[j + 1] > 0) j++;
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, j + 1);
      const len = this.workLength?.[i] ?? (b - a) * ROUTE_DS;
      if (len < BRIDGE_MIN_SPAN) continue;
      const ax = this.rx[a], az = this.rz[a], bx = this.rx[b], bz = this.rz[b];
      const cx = (ax + bx) / 2, cz = (az + bz) / 2;
      if (out.some((g) => Math.hypot(g.cx - cx, g.cz - cz) < 6)) continue;
      const half = Math.hypot(bx - ax, bz - az) / 2;
      if (half < 1) continue;
      const drop = this.workDrop?.[i] ?? 0;
      const arch = this.scenery.fixes?.arches?.find((q) => q.at >= i * ROUTE_DS && q.at <= j * ROUTE_DS);
      const clear = drop > 0 ? drop : arch ? arch.clear : Math.min(30, 2.5 + len * 0.12);
      out.push({
        cx, cz, tx: (bx - ax) / (2 * half), tz: (bz - az) / (2 * half), half,
        ya: this.ry[a], yb: this.ry[b], clear, published: drop > 0,
        bed: DECK_HALF + Math.max(40, clear * 1.2), reach: DECK_HALF + Math.max(60, clear * 2.5), first: i, last: j,
      });
    }
    return out;
  }

  /**
   * The valley under a bridge: a gully across the road, deepest under the middle of the span and
   * rising to the abutments like an arch, cut into the slope on both sides and fading out. It is
   * shaped on the bridge's own chord, not on the nearest road sample, so it has no seams. A
   * published height (a gorge the terrain grid smooths away) sets the depth; otherwise the real
   * ground, if lower, or a clearance by span. Other roads near it keep their ground.
   */
  private underBridge(x: number, z: number, h: number, d: number, roadI: number): number {
    for (const g of this.gorges) {
      const px = x - g.cx, pz = z - g.cz;
      const t = px * g.tx + pz * g.tz;
      const at = Math.abs(t);
      if (at >= g.half + g.reach * 0.5) continue;
      const nn = Math.abs(px * g.tz - pz * g.tx);
      if (nn >= g.reach) continue;
      // Another road (or the road past the abutments) keeps its own ground.
      let keep = 1;
      const own = roadI >= g.first && roadI <= g.last;
      if (!own && roadI >= 0 && !(this.work![roadI] === W_BRIDGE && this.workDepth![roadI] > 0)) {
        keep = smoothstep(ROAD_HALF_WIDTH + 2, ROAD_HALF_WIDTH + 16, d);
      }
      if (keep <= 0) continue;
      const u = Math.max(-1, Math.min(1, t / g.half));
      const across = 1 - u * u;
      const top = lerp(g.ya, g.yb, (u + 1) / 2);
      let low = top - (0.3 + g.clear) * across;
      // No road on the ground here: the real valley shows through the fill that keeps the
      // ground near a road at the road's height. It fades out past the ends and across.
      let base = h;
      if (this.dem) {
        const real = this.demAt(x, z);
        if (real.w > 0.5) {
          if (!g.published) low = Math.min(low, lerp(low, real.h, real.w));
          const open = (1 - smoothstep(g.half * 0.5, g.half + g.reach * 0.5, at)) * (1 - smoothstep(g.reach * 0.6, g.reach, nn)) * keep;
          base = Math.min(h, lerp(h, real.h, real.w * open));
        }
      }
      if (at >= g.half) {
        h = base;
        continue;
      }
      const cut = Math.max(0, top - low);
      const wl = (1 - smoothstep(DECK_HALF + 2, g.bed, nn)) * keep;
      h = Math.min(base, Math.max(low, base - cut * wl));
    }
    return h;
  }

  /**
   * Bridges the route itself passes under (Sa Calobra's knot): for each, the road samples
   * that run beneath it, close to the deck in plan and well below it.
   */
  private findUnderpasses(): Underpass[] {
    const out: Underpass[] = [];
    for (const g of this.gorges) {
      const top = Math.min(g.ya, g.yb);
      const under = (i: number) => this.work![i] === 0 && top - this.ry[i] >= UNDER_DROP;
      let passes = false;
      for (let i = 0; i < this.n && !passes; i++) {
        const px = this.rx[i] - g.cx, pz = this.rz[i] - g.cz;
        passes = under(i) && Math.abs(px * g.tx + pz * g.tz) < g.half && Math.abs(px * g.tz - pz * g.tx) < ROAD_HALF_WIDTH;
      }
      if (!passes) continue;
      const pts: number[] = [];
      for (let i = 0; i < this.n; i++) {
        if (under(i) && Math.hypot(this.rx[i] - g.cx, this.rz[i] - g.cz) < UNDER_REACH) pts.push(this.rx[i], this.ry[i], this.rz[i]);
      }
      const high: number[] = [];
      for (let i = 0; i < this.n; i++) {
        if (!under(i) && Math.hypot(this.rx[i] - g.cx, this.rz[i] - g.cz) < UNDER_REACH + 8) high.push(this.rx[i], this.rz[i]);
      }
      out.push({ cx: g.cx, cz: g.cz, pts: Float32Array.from(pts), high: Float32Array.from(high) });
    }
    return out;
  }

  /**
   * The ground where the road passes under its own bridge. The nearest road in plan is as
   * often the deck as the road below it, so the ground there is set by the road below: flat
   * under its width, no pit beside it, and free to rise to the abutments further out.
   */
  /** The road's point at sample `i` (clamped to the route). */
  roadPoint(i: number): { x: number; z: number } {
    const k = Math.max(0, Math.min(this.n - 1, i));
    return { x: this.rx[k], z: this.rz[k] };
  }

  private underOwnBridge(x: number, z: number, h: number): number {
    for (const u of this.underpasses) {
      if (Math.abs(x - u.cx) > UNDER_REACH || Math.abs(z - u.cz) > UNDER_REACH) continue;
      let near = Infinity;
      let floor = 0;
      for (let k = 0; k < u.pts.length; k += 3) {
        const d = Math.hypot(x - u.pts[k], z - u.pts[k + 2]);
        if (d < near) {
          near = d;
          floor = u.pts[k + 1] - 0.45;
        }
      }
      // Fades back to the ground as it was toward the edge of the reach.
      const w = 1 - smoothstep(UNDER_REACH * 0.6, UNDER_REACH, Math.hypot(x - u.cx, z - u.cz));
      if (w <= 0 || near > 14) continue;
      // Flat out past the walls (ROAD_HALF_WIDTH + 1.4), so no ground triangle leans into the arch.
      if (near <= ROAD_HALF_WIDTH + 3) return lerp(h, floor, w);
      // An arch's long wings stand along the upper road's edges: no earth bank in front of them.
      if (this.scenery.underpassArch) {
        let up = Infinity;
        for (let k = 0; k < u.high.length; k += 2) up = Math.min(up, Math.hypot(x - u.high[k], z - u.high[k + 1]));
        // Under the deck's own width the walls hide the ground, so it may already fall there.
        const clear = smoothstep(1, 2.5, up);
        const cap = floor + 0.8 + Math.max(0, near - 10) * 0.9;
        if (h > cap) h = lerp(h, cap, clear * w);
      }
      const lowest = floor - Math.max(0, near - 8) * 0.9;
      if (h < lowest) h = lerp(h, lowest, w);
    }
    return h;
  }

  /** Portals of the tunnels: where the depth into a tunnel crosses zero, or a bridge ends and the tunnel starts. */
  private findPortals(): Float32Array {
    const out: number[] = [];
    const work = this.work;
    const depth = this.workDepth;
    if (!work || !depth) return new Float32Array(0);
    for (let i = 0; i < this.n; i++) {
      const j = (i + 1) % this.n;
      // A bridge straight into a tunnel (Fedaia, 7.06 km): the samples go from one structure to the
      // other with no approach between, each deep in its own, and the portal is where they meet.
      const met = (work[i] === W_BRIDGE && work[j] === W_TUNNEL) || (work[i] === W_TUNNEL && work[j] === W_BRIDGE);
      if (!met) {
        if (work[i] !== W_TUNNEL || work[j] !== W_TUNNEL) continue;
        if ((depth[i] <= 0) === (depth[j] <= 0)) continue;
      }
      const t = met ? depth[i] / (depth[i] + depth[j] || 1) : depth[i] / (depth[i] - depth[j]);
      const x = this.rx[i] + (this.rx[j] - this.rx[i]) * t;
      const z = this.rz[i] + (this.rz[j] - this.rz[i]) * t;
      // The way back down passes the same portal: keep one.
      let dup = false;
      for (let k = 0; k < out.length; k += 2) if (Math.hypot(out[k] - x, out[k + 1] - z) < 3) dup = true;
      if (!dup) out.push(x, z);
    }
    return Float32Array.from(out);
  }

  /**
   * Metres into the structure at a point beside road sample i, from its nearer end (negative
   * on a tunnel's approach). Between samples it follows the road, so a portal is a line across
   * it and not a 2 m step.
   */
  private depthAt(i: number, x: number, z: number): number {
    const depth = this.workDepth!;
    const work = this.work!;
    const n = this.n;
    const a = (i + n - 1) % n;
    const b = (i + 1) % n;
    let tx = this.rx[b] - this.rx[a];
    let tz = this.rz[b] - this.rz[a];
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const t = (x - this.rx[i]) * tx + (z - this.rz[i]) * tz;
    const j = t >= 0 ? b : a;
    if (work[j] !== work[i] || depth[j] < -1e3) return depth[i];
    const step = Math.hypot(this.rx[j] - this.rx[i], this.rz[j] - this.rz[i]) || 1;
    return depth[i] + ((depth[j] - depth[i]) * Math.abs(t)) / step;
  }

  /**
   * The ground at a tunnel, gallery or bridge. A tunnel keeps the mountain over the road (at
   * least ROOF, falling away at the 0.9 pitch of the cuts beside it) and its approach is a
   * cutting that deepens toward the portal; the road and its verge stay open. A gallery does
   * the same on the uphill side only: its valley side is open under the roof. Under a bridge
   * the ground drops to the real valley floor, or at least clear of the deck.
   */
  private overWork(x: number, z: number, h: number, d: number, roadI: number, roadElev: number): number {
    const kind = this.work![roadI];
    const depth = this.depthAt(roadI, x, z);
    if (kind === W_BRIDGE) return h; // the gorge under it: underBridge
    if (kind !== W_TUNNEL && kind !== W_GALLERY) return h;
    const uphill = this.lateral(roadI, x, z) * this.uphill[roadI] >= 0;
    const slope = Math.max(0, d - (BORE_HALF + 3)) * 0.9;
    if (depth > 0) {
      if (kind === W_GALLERY && (!uphill || d < BORE_HALF + 0.6)) return h;
      return Math.max(h, roadElev + ROOF - slope);
    }
    // In front of a portal the cutting is on the uphill side only: the valley side stays open,
    // so a rider coming out of a tunnel on a balcony road sees down the valley.
    if (!uphill) return h;
    const f = 1 + depth / 30;
    if (f <= 0) return h;
    const side = smoothstep(BORE_HALF + 1.2, BORE_HALF + 4.5, d);
    return Math.max(h, roadElev - 0.3 + (ROOF + 0.3) * f * f * side - slope);
  }

  /** True where the ground mesh leaves the hole for a tunnel's mouth (the portal wall frames it). */
  inMouth(x: number, z: number): boolean {
    return this.mouthRoad(x, z) === this.mouthRoad(x, z);
  }

  /** The road's height where `inMouth` is true, otherwise NaN. */
  mouthRoad(x: number, z: number): number {
    if (!this.portals.length) return NaN;
    let near = false;
    for (let k = 0; k < this.portals.length; k += 2) {
      const dx = this.portals[k] - x;
      const dz = this.portals[k + 1] - z;
      if (dx * dx + dz * dz < 12 * 12) near = true;
    }
    if (!near) return NaN;
    const n = this.nearestRoad(x, z);
    if (!n || n.d > BORE_HALF + 0.7) return NaN;
    if (this.work![n.i] === W_BRIDGE) return this.bridgeMouth(n.i, x, z) ? n.elev : NaN;
    if (this.work![n.i] !== W_TUNNEL) return NaN;
    const depth = this.depthAt(n.i, x, z);
    return depth > -MOUTH_OUT && depth < MOUTH_IN ? n.elev : NaN;
  }

  /** True on the last metres of a bridge that ends at a tunnel's portal (Fedaia's, over the gorge at 7.06 km). */
  private bridgeMouth(i: number, x: number, z: number): boolean {
    for (const j of [i - 1, i + 1]) {
      if (j < 0 || j >= this.n || this.work![j] !== W_TUNNEL) continue;
      const dx = this.rx[j] - this.rx[i], dz = this.rz[j] - this.rz[i];
      const step = Math.hypot(dx, dz) || 1;
      const left = step - ((x - this.rx[i]) * dx + (z - this.rz[i]) * dz) / step;
      if (this.workDepth![j] - left > -MOUTH_BRIDGE) return true;
    }
    return false;
  }

  /** True where a mouth's ground has a gorge under it: what lies below the bridge's deck stays. */
  mouthOverGorge(x: number, z: number): boolean {
    for (let k = 0; k < this.portals.length; k += 2) {
      if (Math.hypot(this.portals[k] - x, this.portals[k + 1] - z) >= 12) continue;
      const n = this.nearestRoad(this.portals[k], this.portals[k + 1]);
      if (!n) continue;
      for (const i of [n.i - 2, n.i - 1, n.i, n.i + 1, n.i + 2]) if (this.work![i] === W_BRIDGE) return true;
    }
    return false;
  }

  /**
   * The road's height when a point is under the roof of a tunnel or gallery (or just in front
   * of its portal), otherwise NaN. The ground there is the mountain over the bore: a camera kept
   * above `heightAt` would sit on top of it.
   */
  roofedRoad(x: number, z: number): number {
    if (!this.work) return NaN;
    const n = this.nearestRoad(x, z);
    if (!n || n.d > BORE_HALF + 0.5) return NaN;
    const k = this.work[n.i];
    if (k !== W_TUNNEL && k !== W_GALLERY) return NaN;
    return this.depthAt(n.i, x, z) > -1.5 ? n.elev : NaN;
  }

  /**
   * The road's height when a point is inside an avalanche gallery (between its wall and its
   * pillars, or within 2.5 m behind the wall), otherwise NaN. Ground triangles reaching from here up the slope behind the wall
   * would show through it as spikes; the chunk builder leaves them out (the gallery's backfill
   * covers the gap from above).
   */
  underGallery(x: number, z: number): number {
    if (!this.work) return NaN;
    const n = this.nearestRoad(x, z);
    // Out to 2.5 m past the wall: the slope behind it starts at the roof 0.6 m past the wall, so
    // a ground vertex in between sat at road height and drew a near-vertical face poking
    // through the earth on the roof (Giau's long gallery, a line of grey steps).
    if (!n || n.d > BORE_HALF + 2.5 || this.work[n.i] !== W_GALLERY) return NaN;
    return this.depthAt(n.i, x, z) > -1 ? n.elev : NaN;
  }

  /** True when a gallery runs through or near the square [x0, x0 + size] × [z0, z0 + size]. */
  galleryNear(x0: number, z0: number, size: number): boolean {
    const work = this.work;
    if (!work) return false;
    for (let i = 0; i < this.n; i++) {
      if (work[i] !== W_GALLERY) continue;
      const x = this.rx[i], z = this.rz[i];
      if (x > x0 - 16 && x < x0 + size + 16 && z > z0 - 16 && z < z0 + size + 16) return true;
    }
    return false;
  }

  /** True when a tunnel or gallery runs through or near the square [x0, x0 + size] × [z0, z0 + size]. */
  structureNear(x0: number, z0: number, size: number): boolean {
    const work = this.work;
    if (!work) return false;
    for (let i = 0; i < this.n; i++) {
      if (work[i] !== W_GALLERY && work[i] !== W_TUNNEL) continue;
      const x = this.rx[i], z = this.rz[i];
      if (x > x0 - 16 && x < x0 + size + 16 && z > z0 - 16 && z < z0 + size + 16) return true;
    }
    return false;
  }

  /** True when a point is over a tunnel, well inside it: the ground there is out of sight above the bore. */
  private deepInTunnel(x: number, z: number): boolean {
    if (!this.work) return false;
    const n = this.nearestRoad(x, z);
    if (!n || n.d > BORE_HALF + 3 || this.work[n.i] !== W_TUNNEL) return false;
    return this.depthAt(n.i, x, z) > 4;
  }

  /** Keep a paved shelf under its asphalt. Only lowers ground that rises through it. */
  private applyPads(x: number, z: number, h: number): number {
    const pads = this.pads;
    if (!pads) return h;
    for (let i = 0; i + 12 <= pads.length; i += 12) {
      const dx = x - pads[i + 4];
      const dz = z - pads[i + 5];
      const reach = this.padReach[i / 12];
      if (dx > reach || dx < -reach || dz > reach || dz < -reach) continue;
      const a = dx * pads[i] + dz * pads[i + 1];
      const b = dx * pads[i + 2] + dz * pads[i + 3];
      const outside = Math.hypot(Math.max(0, pads[i + 6] - a, a - pads[i + 7]), Math.max(0, pads[i + 8] - b, b - pads[i + 9]));
      const blend = pads[i + 11];
      if (outside >= blend) continue;
      const cap = pads[i + 10];
      const limit = cap + (h - cap) * (outside / blend);
      if (limit < h) h = limit;
    }
    return h;
  }

  /** Steep little island with a flat lawn on top, so a church can sit above the water. */
  private raiseIsland(x: number, z: number, h: number, d: number): number {
    const island = this.island;
    const water = this.scenery.waterLevel;
    if (!island || water === null || d < 80) return h;
    const dx = x - island.x;
    const dz = z - island.z;
    if (dx * dx + dz * dz > 160 * 160) return h;
    const fx = Math.cos(island.yaw);
    const fz = -Math.sin(island.yaw);
    const toward = dx * fx + dz * fz;
    const beside = dx * fz - dz * fx;
    const across = island.across * (toward > 0 ? 0.9 : 1.14);
    const e = Math.hypot(toward / across, beside / island.along);
    if (e > 1.1) return h;
    const bank = 1 - smoothstep(0.68, 0.98, e);
    const top = lerp(water - 0.2, water + 6.6, bank);
    const mask = 1 - smoothstep(0.96, 1.08, e);
    return lerp(h, top, mask);
  }

  /** Scratch feet for footInto in the bank search (never held across a call to another search). */
  private readonly footA: Foot = { x: 0, z: 0, d: 0, elev: 0 };
  private readonly footB: Foot = { x: 0, z: 0, d: 0, elev: 0 };
  /** otherLeg cache: road sample, then the 1 m cell the query sits in. -1 means none. */
  private readonly legCache = new Map<number, Float64Array>();
  private readonly bankCache = new Map<number, number>();
  private readonly sideCache = new Map<number, number>();
  /** Lowest 0.9 cone of the carriageways near a 1 m cell. */
  private readonly coneCache = new Map<number, number>();
  private readonly coneFloorCache = new Map<number, number>();
  private readonly cutCache = new Map<number, number>();

  /**
   * Rock-cut strength near this point, blended across every carriageway in
   * range. Snapping to the nearest sample's cut flips the bank by several
   * metres where two hairpin legs meet and one of them is cut harder.
   */
  private roadCut(x: number, z: number): number {
    // Cached on a 2 m lattice and blended between its four nearest points: the plain
    // lookup was a stair of 2 m treads, and through the verge each tread stepped the
    // bank by up to 2 m.
    const fx = x * 0.5;
    const fz = z * 0.5;
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const tz = fz - iz;
    const a = this.roadCutAt(ix, iz);
    const b = this.roadCutAt(ix + 1, iz);
    const c = this.roadCutAt(ix, iz + 1);
    const d = this.roadCutAt(ix + 1, iz + 1);
    return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
  }

  /** The cut blend at lattice point (ix, iz) of the 2 m roadCut lattice. */
  private roadCutAt(ix: number, iz: number): number {
    const ck = (ix + 100000) * 400000 + (iz + 100000);
    const hit = this.cutCache.get(ck);
    if (hit !== undefined) return hit;
    const x = ix * 2;
    const z = iz * 2;
    const cx = Math.floor(x / HASH_CELL);
    const cz = Math.floor(z / HASH_CELL);
    let csum = 0;
    let wsum = 0;
    // The two hash cells either side reach at least 64 m, past CUT_REACH. heightAt fades
    // the result out by the exact road distance before the reach ends.
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const cell = this.groundHash.cell(cx + dx, cz + dz);
        if (cell < 0) continue;
        for (let q = this.groundHash.start[cell], qEnd = this.groundHash.start[cell + 1]; q < qEnd; q++) {
          const i = this.groundHash.items[q];
          const ddx = this.rx[i] - x;
          const ddz = this.rz[i] - z;
          const d2 = ddx * ddx + ddz * ddz;
          if (d2 > CUT_REACH * CUT_REACH) continue;
          const w = 1 / (16 + d2);
          csum += this.cut[i] * w;
          wsum += w;
        }
      }
    }
    const cut = wsum > 0 ? csum / wsum : 0;
    this.cutCache.set(ck, cut);
    return cut;
  }

  /**
   * Closest sample on another leg of the road. Far enough along not to be this
   * bend, and far enough in height not to be the return carriageway a metre away.
   * -1 when there isn't one within the search.
   */
  private otherLeg(i: number, x: number, z: number): number {
    return this.otherLegs(i, x, z)[0];
  }

  /**
   * The best other leg and the runner-up on a different leg, with their scores:
   * [best, bestScore, second, secondScore] (-1 / Infinity when there is none). Where two
   * legs score nearly the same, pairBank blends both: picking one flipped the bank by metres
   * when the point moved one (below Mangart's summit, a 9 m step).
   */
  private otherLegs(i: number, x: number, z: number): Float64Array {
    const q = (Math.round(x) + 20000) * 100000 + (Math.round(z) + 20000);
    const k = i * 1e10 + q;
    const cached = this.legCache.get(k);
    if (cached) return cached;
    const n = this.n;
    const here = this.footInto(i, x, z, this.footA);
    const hereX = here.x, hereZ = here.z, hereD = here.d;
    const cand = this.legCandidates(x, z);
    const feet = this.legFeet;
    let best = -1;
    // The closest other sample is often a wiggle of this same bend. The leg
    // that matters is the one this point actually sits between.
    let bestScore = Infinity;
    const scores: number[] = [];
    for (let c = 0; c < this.legCandN; c++) {
      const j = cand[c];
      let along = Math.abs(j - i);
      if (along > n / 2) along = n - along;
      const dy = Math.abs(this.ry[j] - this.ry[i]);
      // A few samples along this carriageway are this same bend. The next
      // terrace of a tight hairpin can be that close in index too, so only
      // skip the ones that have not actually climbed.
      if (along < 16 && dy < 8) continue;
      if (dy < 2.5) continue;
      // Perf: each foot is worked out once per point and kept for the next sample's search.
      const f = c * 4;
      if (feet[f + 2] < 0) {
        const there = this.footInto(j, x, z, this.footB);
        feet[f] = there.x;
        feet[f + 1] = there.z;
        feet[f + 2] = there.d;
      }
      const thereX = feet[f], thereZ = feet[f + 1], thereD = feet[f + 2];
      if (thereD > 80) continue;
      const sep = Math.sqrt((hereX - thereX) * (hereX - thereX) + (hereZ - thereZ) * (hereZ - thereZ));
      if (sep < 6.5 || sep > 100) continue;
      const slack = hereD + thereD - sep;
      if (slack > 20) continue;
      const score = slack * 3 + sep;
      scores.push(j, score);
      if (score < bestScore) {
        bestScore = score;
        best = j;
      }
    }
    let second = -1;
    let secondScore = Infinity;
    for (let q = 0; q < scores.length; q += 2) {
      const j = scores[q];
      let along = Math.abs(j - best);
      if (along > n / 2) along = n - along;
      if (along <= 12) continue;
      if (scores[q + 1] < secondScore) {
        secondScore = scores[q + 1];
        second = j;
      }
    }
    const out = Float64Array.of(best, bestScore, second, secondScore);
    this.legCache.set(k, out);
    return out;
  }

  /**
   * The ground road samples otherLegs weighs for the point (x, z): every one within 80 m plus a
   * step, in the hash's order. Perf (2026-12-13): bankAt asks otherLegs for two neighbouring
   * road samples at the same point, and pairBank may ask again for the runner-up. The samples in
   * reach and their feet (footInto) depend on the point alone, so the second search reuses both
   * instead of scanning 49 cells and projecting onto every sample again (half the bank search's
   * time on Stelvio). Same samples, same order, same numbers: the ground is bit-identical.
   * The feet (x, z, d per sample, d = -1 until worked out) are in legFeet.
   */
  private legCandidates(x: number, z: number): Int32Array {
    if (x === this.legQX && z === this.legQZ) return this.legCand;
    this.legQX = x;
    this.legQZ = z;
    const cx = Math.floor(x / HASH_CELL);
    const cz = Math.floor(z / HASH_CELL);
    // A sample further than this from the point cannot have its foot within 80 m.
    const far = 80 + this.longestStep();
    const far2 = far * far;
    const g = this.groundHash;
    let m = 0;
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const cell = g.cell(cx + dx, cz + dz);
        if (cell < 0) continue;
        for (let q = g.start[cell], qEnd = g.start[cell + 1]; q < qEnd; q++) {
          const j = g.items[q];
          const ddx = this.rx[j] - x;
          const ddz = this.rz[j] - z;
          if (ddx * ddx + ddz * ddz > far2) continue;
          if (m === this.legCand.length) {
            const grown = new Int32Array(m * 2);
            grown.set(this.legCand);
            this.legCand = grown;
            const feet = new Float64Array(m * 8);
            feet.set(this.legFeet);
            this.legFeet = feet;
          }
          this.legCand[m] = j;
          this.legFeet[m * 4 + 2] = -1;
          m++;
        }
      }
    }
    this.legCandN = m;
    return this.legCand;
  }
  private legQX = NaN;
  private legQZ = NaN;
  private legCand = new Int32Array(512);
  private legCandN = 0;
  private legFeet = new Float64Array(512 * 4);

  /**
   * The ground beside a road may not sit above a 0.9 slope from any carriageway
   * nearby. Using only the nearest road releases that slope as a wall when a
   * higher bend becomes the nearest one.
   */
  private coneCap(x: number, z: number, verge: number): number {
    // Cached once, from CONE_VERGE. Callers pass a wider verge only for a point already
    // past it, so every carriageway in the min is past it too, and widening the verge
    // lowers each cap by the same 0.9 per metre: shift the cached value. (A cache slot
    // per verge, rounded, stepped the bank wherever the verge varies.)
    const shift = Math.max(0, verge - CONE_VERGE) * 0.9;
    const ck = (Math.round(x) + 100000) * 400000 + (Math.round(z) + 100000);
    const hit = this.coneCache.get(ck);
    if (hit !== undefined) return hit - shift;
    verge = CONE_VERGE;
    const reach = 85;
    const reach2 = reach * reach;
    let cap = Infinity;
    let floor = -Infinity;
    const step = this.longestStep();
    const climb = this.longestClimb();
    const cx = Math.floor(x / HASH_CELL);
    const cz = Math.floor(z / HASH_CELL);
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const cell = this.groundHash.cell(cx + dx, cz + dz);
        if (cell < 0) continue;
        for (let q = this.groundHash.start[cell], qEnd = this.groundHash.start[cell + 1]; q < qEnd; q++) {
          const i = this.groundHash.items[q];
          const ddx = this.rx[i] - x;
          const ddz = this.rz[i] - z;
          const d2 = ddx * ddx + ddz * ddz;
          if (d2 > reach2) continue;
          // Perf: the foot is at most one step nearer than the sample, and one step's climb off
          // its height. A sample that cannot lower the cap or raise the floor is skipped.
          const least = Math.max(0, Math.sqrt(d2) - step - verge) * 0.9 - climb - 0.3;
          if (this.ry[i] + least >= cap && this.ry[i] - least - 0.6 <= floor) continue;
          const f = this.footInto(i, x, z, this.footA);
          if (f.d > reach) continue;
          const rise = Math.max(0, f.d - verge) * 0.9;
          const extra = Math.max(0, f.d - 60) * 2;
          const base = f.elev - 0.3;
          const c = base + rise + extra;
          const fl = base - rise - extra;
          if (c < cap) cap = c;
          if (fl > floor) floor = fl;
        }
      }
    }
    if (!Number.isFinite(cap)) cap = 1e9;
    if (!Number.isFinite(floor)) floor = -1e9;
    this.coneCache.set(ck, cap);
    this.coneFloorCache.set(ck, floor);
    return cap - shift;
  }

  /** Highest 0.9 floor of the carriageways near this point. Filled with coneCap. */
  private coneFloor(x: number, z: number, verge: number): number {
    const ck = (Math.round(x) + 100000) * 400000 + (Math.round(z) + 100000);
    this.coneCap(x, z, CONE_VERGE);
    return (this.coneFloorCache.get(ck) ?? -1e9) + Math.max(0, verge - CONE_VERGE) * 0.9;
  }

  /** Closest point on the road segment through sample i. */
  private foot(i: number, x: number, z: number): Foot {
    return this.footInto(i, x, z, { x: 0, z: 0, d: 0, elev: 0 });
  }

  /**
   * foot() into a caller's scratch object. Perf: the hairpin bank search calls it for every road
   * sample within ~100 m of every new 1 m cell (half of a cold near chunk's build went to the two
   * small objects it allocated per call).
   */
  private footInto(i: number, x: number, z: number, out: Foot): Foot {
    let px = this.rx[i];
    let pz = this.rz[i];
    let elev = this.ry[i];
    // Perf: Math.sqrt, not Math.hypot (several times slower in V8, and this is the hottest call).
    let best2 = (x - px) * (x - px) + (z - pz) * (z - pz);
    let best = Math.sqrt(best2);
    const n = this.n;
    for (let o = -1; o <= 1; o += 2) {
      // Perf (2026-12-13): a branch, not `% n`, and no square root for a segment that is not
      // nearer. sqrt never decreases, so d2 >= best2 can never give dist < best: same result.
      let j = i + o;
      if (j < 0) j += n;
      else if (j >= n) j -= n;
      const vx = this.rx[j] - this.rx[i];
      const vz = this.rz[j] - this.rz[i];
      const len2 = vx * vx + vz * vz;
      if (len2 < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((x - this.rx[i]) * vx + (z - this.rz[i]) * vz) / len2));
      const qx = this.rx[i] + vx * t;
      const qz = this.rz[i] + vz * t;
      const d2 = (x - qx) * (x - qx) + (z - qz) * (z - qz);
      if (d2 >= best2) continue;
      const dist = Math.sqrt(d2);
      if (dist < best) {
        best2 = d2;
        best = dist;
        px = qx;
        pz = qz;
        elev = this.ry[i] + (this.ry[j] - this.ry[i]) * t;
      }
    }
    out.x = px;
    out.z = pz;
    out.d = best;
    out.elev = elev;
    return out;
  }

  /** Largest height change between neighbouring road samples. */
  private maxClimb = -1;
  private longestClimb(): number {
    if (this.maxClimb < 0) {
      let m = 0;
      for (let k = 0; k < this.n; k++) m = Math.max(m, Math.abs(this.ry[(k + 1) % this.n] - this.ry[k]));
      this.maxClimb = m;
    }
    return this.maxClimb;
  }

  /** Longest step between neighbouring road samples: foot(j).d is at least |p - sample j| minus this. */
  private maxStep = -1;
  private longestStep(): number {
    if (this.maxStep < 0) {
      let m = 0;
      for (let k = 0; k < this.n; k++) {
        const j = (k + 1) % this.n;
        m = Math.max(m, Math.hypot(this.rx[j] - this.rx[k], this.rz[j] - this.rz[k]));
      }
      this.maxStep = m;
    }
    return this.maxStep;
  }

  /**
   * The two carriageways of a hairpin, when the point sits in the ground between
   * them. `shelf` is how far the flat verge reaches before the bank starts.
   */
  private legPair(x: number, z: number, roadI: number, minRise = PAIR_MIN_RISE, partner = -2): {
    sep: number;
    rise: number;
    shelf: number;
    slack: number;
    dLow: number;
    lowElev: number;
    highElev: number;
  } | null {
    // A town sets the rock cut to zero. The two carriageways are still a pair,
    // and without this the grass cell stays 8 m and crosses the street.
    if (roadI < 0) return null;
    const j = partner === -2 ? this.otherLeg(roadI, x, z) : partner;
    if (j < 0) return null;
    const a = this.foot(roadI, x, z);
    const b = this.foot(j, x, z);
    const sep = Math.hypot(a.x - b.x, a.z - b.z);
    // Stelvio's stacked bends come back about 7 m apart. Closer than that and the
    // two carriageways are the same road. Wider than about 70 m is a different
    // hillside, and pairBank fades the slope out before that. The open bends
    // above Valloire come back about 50 m apart.
    if (sep < 6.5 || sep > 100) return null;
    const rise = Math.abs(a.elev - b.elev);
    // A low terrace still lifts an 8 m triangle across the lane. 2.5 m is enough
    // for the fine mesh; the bank itself fades in below that (pairBank).
    if (rise < minRise) return null;
    const slack = a.d + b.d - sep;
    // A wide bend sits off the straight line between its feet, so the gap
    // between the two distances is a few metres even in the middle of the bank.
    if (slack > (sep >= 30 ? 20 : 14)) return null;
    const lowA = a.elev <= b.elev;
    // Same pitch as the rock cut on a straight: 0.9 rise per metre. The verge
    // keeps whatever is left, but never so little that the bank covers the rail.
    const wantRun = rise / 0.9;
    const minShelf = sep >= 24 ? ROAD_HALF_WIDTH + 2.6 : ROAD_HALF_WIDTH + 1.6;
    const shelf = Math.max(minShelf, Math.min(ROAD_HALF_WIDTH + 14, (sep - wantRun) * 0.5));
    return {
      sep,
      rise,
      shelf,
      slack,
      dLow: lowA ? a.d : b.d,
      lowElev: (lowA ? a.elev : b.elev) - 0.3,
      highElev: (lowA ? b.elev : a.elev) - 0.3,
    };
  }

  /** Coarsest grid that still keeps every asphalt triangle on the flat shelf. */
  private bankMesh(sep: number): number {
    // Gap between the two asphalts. A triangle reaches about its diagonal past
    // the lane, so a 1 m cell still crosses the lane when the next one is close.
    // Any coarser cell can still bridge the lane: one corner sits on the next
    // terrace, or down the hillside, and the diagonal crosses the asphalt.
    const gap = sep * 0.5 - ROAD_HALF_WIDTH;
    if (gap < 0.8) return 0.25;
    if (gap < 1.6) return 0.5;
    return 1;
  }

  /**
   * Lowest carriageway this point sits on, as a ground height. The nearest
   * centreline can be the terrace above, which would lift the grass through
   * the lane underneath.
   */
  private carriagewayCap(x: number, z: number, roadI: number, roadElev: number): number {
    const limit = ROAD_HALF_WIDTH + 0.85;
    let cap = roadElev;
    const twin = this.twin;
    const reach2 = (limit + 4) * (limit + 4);
    const cx = Math.floor(x / HASH_CELL);
    const cz = Math.floor(z / HASH_CELL);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cell = this.groundHash.cell(cx + dx, cz + dz);
        if (cell < 0) continue;
        for (let q = this.groundHash.start[cell], qEnd = this.groundHash.start[cell + 1]; q < qEnd; q++) {
          const i = this.groundHash.items[q];
          let along = Math.abs(i - roadI);
          if (along > this.n / 2) along = this.n - along;
          if (along < 12) continue;
          // The way down on the same asphalt is no other carriageway: its samples a few metres down a
          // ramp pulled the ground up to a metre under a lane's edge, which has no gravel to hide it.
          if (twin && Math.abs(twin[i] - twin[roadI]) < 12) continue;
          const ddx = this.rx[i] - x;
          const ddz = this.rz[i] - z;
          if (ddx * ddx + ddz * ddz > reach2) continue;
          const f = this.footInto(i, x, z, this.footA);
          if (f.d <= limit && f.elev < cap) cap = f.elev;
        }
      }
    }
    return cap - 0.3;
  }

  /** How strongly the bank between two hairpin legs shapes the ground here (0 elsewhere). */
  hairpinWeight(x: number, z: number): number {
    const n = this.nearestRoad(x, z);
    if (!n) return 0;
    return this.pairBank(x, z, n.d, n.i, n.elev)?.w ?? 0;
  }

  /**
   * The ground with the hairpin bank (pairBank) laid over `under`, interpolated between the
   * two road samples either side of the point's foot. Taken at the nearest sample alone, the
   * bank's weight could jump between two samples 2 m apart (a 9 m step below Mangart's summit).
   */
  private bankAt(x: number, z: number, d: number, roadI: number, roadElev: number, under: number, hillside = Infinity): number {
    const n = this.n;
    const up = (roadI + 1) % n;
    const down = (roadI - 1 + n) % n;
    const along = (j: number) => {
      const vx = this.rx[j] - this.rx[roadI], vz = this.rz[j] - this.rz[roadI];
      const l2 = vx * vx + vz * vz;
      return l2 < 1e-6 ? 0 : ((x - this.rx[roadI]) * vx + (z - this.rz[roadI]) * vz) / l2;
    };
    const tUp = along(up);
    const j = tUp > 0 ? up : down;
    const t = Math.min(0.5, Math.max(0, tUp > 0 ? tUp : along(down)));
    const at = (i: number, elev: number) => {
      const b = this.pairBank(x, z, d, i, elev, under, Math.max(under, hillside));
      // On real slopes (naturalBanks) the bank only ever raises: no level bench cut into the hill.
      return b ? lerp(under, this.scenery.naturalBanks ? Math.max(b.h, under) : b.h, b.w) : under;
    };
    const h0 = at(roadI, roadElev);
    return t > 0.001 ? lerp(h0, at(j, this.ry[j]), t) : h0;
  }

  /**
   * Height of the bank between two hairpin legs, and how strongly it replaces
   * the ordinary shelf. Null when this point is not between two legs.
   * The slope runs from the lower verge up to the upper verge. Where the gap
   * is wide it rises at 0.9, like the other cuts; where the legs are close it
   * uses the whole gap so there is no vertical step left over. The crest is a
   * fixed distance from the lower road, so it follows the bend.
   */
  private pairBank(x: number, z: number, d: number, roadI: number, roadElev: number, under = roadElev, most = Infinity): { h: number; w: number } | null {
    if (d > 70 || roadI < 0) return null;
    const legs = this.otherLegs(roadI, x, z);
    const survey = this.surveyAt(roadI);
    const one = this.pairBankWith(d, roadElev, this.legPair(x, z, roadI, PAIR_FADE_RISE, legs[0]), survey, most);
    const gap = legs[3] - legs[1];
    if (legs[2] < 0 || !(gap < 3)) return one;
    // Two legs nearly tie: blend them, the better one more as its lead grows. Only where the
    // two would put the bank metres apart (a step); elsewhere the best leg alone, as before.
    const two = this.pairBankWith(d, roadElev, this.legPair(x, z, roadI, PAIR_FADE_RISE, legs[2]), survey, most);
    const dh = Math.abs((one?.w ?? 0) * ((one?.h ?? under) - under) - (two?.w ?? 0) * ((two?.h ?? under) - under));
    const mix = smoothstep(3, 5, dh);
    if (mix <= 0) return one;
    const t = 1 - mix * (0.5 - 0.5 * smoothstep(0, 3, gap));
    const w1 = (one?.w ?? 0) * t;
    const w2 = (two?.w ?? 0) * (1 - t);
    const w = w1 + w2;
    if (w < 0.02) return null;
    return { h: ((one?.h ?? 0) * w1 + (two?.h ?? 0) * w2) / w, w };
  }

  private pairBankWith(d: number, roadElev: number, pair: ReturnType<TerrainField['legPair']>, survey = 0, most = Infinity): { h: number; w: number } | null {
    if (!pair) return null;
    // A few metres of slack is the bend sitting off the straight line between
    // its feet. Fading there lets the nearest-road shelf show through, and that
    // shelf flips to the terrace above: a step beside the lane. Hold the slope
    // until the point is clearly beside the pair, not between the legs.
    // The same fade applies as the legs get further apart than a normal stack.
    // Cutting the pair off at a fixed distance drops the ground onto the verge wall.
    const slack0 = pair.sep >= 30 ? 8 : 4;
    const slack1 = pair.sep >= 30 ? 18 : 12;
    // Fade with separation even when the point sits between the legs. Keeping a
    // full-weight slope out to 100 m hands the ground to a road across the
    // valley, and it switches on in one metre at the edge of the search.
    // 75 m stacks (the open bends) stay on the slope. The weight is already
    // gone before the search stops finding the pair, so the cutoff is not a step.
    const far = smoothstep(72, 96, pair.sep);
    // Fade in with the rise as well. Off below 2.5 m and full above it, the bank
    // switched on in one metre where two legs differ by about that much (outside
    // Ventoux's summit loop, an 8 m step).
    const low = smoothstep(PAIR_FADE_RISE, PAIR_MIN_RISE + 1, pair.rise);
    // A narrow lane's ground is the 5 m survey's own slope from leg to leg (`legElev`); wide of a
    // tight stack this bank's flat shelf beside the upper leg stood in it as a step 16 m out.
    const lane = this.scenery.lane ? 1 - smoothstep(LANE_STACK, LANE_STACK + 10, pair.sep) : 1;
    // On surveyed ground only legs too close for the survey's cells need a made bank.
    const measured = 1 - survey * smoothstep(SURVEY_PAIR, SURVEY_PAIR + 10, pair.sep);
    const w = (1 - far) * low * lane * (1 - smoothstep(slack0, slack1, pair.slack)) * measured;
    if (w < 0.02) return null;
    const toeEnd = Math.min(pair.sep - pair.shelf, pair.shelf + pair.rise / 0.9);
    const crest = Math.max(pair.shelf + 0.8, toeEnd);
    const t = smoothstep(pair.shelf, crest, pair.dLow);
    let bh = lerp(pair.lowElev, pair.highElev, t);
    // The flat shelf is the lower road's. Snapping to the upper road just because
    // it is nearer puts that terrace's height down beside the lower asphalt.
    if (d <= pair.shelf && roadElev <= pair.lowElev + 1) bh = pair.lowElev;
    // Outside a bend's mouth the bank climbed toward a leg 45 m off and faded out before it got there:
    // a mound. Between legs that far apart it stands no higher than the real hillside (`legGround`).
    if (bh > most) bh = lerp(bh, most, smoothstep(LANE_STACK, LANE_STACK + 10, pair.sep));
    return { h: bh, w };
  }

  /**
   * Size of the grass cells covering this square. Between two hairpin legs the
   * bank is steeper than one coarse triangle can show without crossing the
   * asphalt, so those cells (and one neighbour, so the join is not the bank)
   * drop to 1 m, 0.5 m or 0.25 m. The height itself is the slope; the finer
   * grid only samples it. The chunk builder stitches the fine edge to the
   * coarse one, or the join is a hole in the face. Steps coarser than 16 m
   * stay coarse.
   */
  meshStep(x0: number, z0: number, step: number): number {
    if (step <= 1 || step > 16) return step;
    let want = this.cellBankMesh(x0, z0, step);
    if (step > 2) {
      want = Math.min(want, this.cellBankMesh(x0 + step, z0, step));
      want = Math.min(want, this.cellBankMesh(x0 - step, z0, step));
      want = Math.min(want, this.cellBankMesh(x0, z0 + step, step));
      want = Math.min(want, this.cellBankMesh(x0, z0 - step, step));
    }
    // A river's channel is narrower than an 8 m triangle.
    if (this.riverSegs.length && want > 4 && step >= 8) {
      const r = this.riverAt(x0 + step / 2, z0 + step / 2);
      if (r && r.d < r.half + 5 + step * 0.7) want = 4;
    }
    // A side road's cell alone: the chunk builder stitches it to its coarse neighbours.
    // Decided once, on the 8 or 16 m grid: groundMesh asks again on the finer one and must get it.
    if (this.side && want > 2 && step >= 8) want = Math.min(want, this.sideMesh(x0, z0, step));
    if (this.even.length && step <= 8) {
      // By the 8 m cell it lies in, so groundMesh, which asks again on the finer grid, gets the same answer.
      const reach = this.evenAt(Math.floor(x0 / 8) * 8 + 4, Math.floor(z0 / 8) * 8 + 4);
      if (reach > 0) want = reach > ROAD_HALF_WIDTH + 8 ? 4 : 2;
    }
    // Rock faces: 4 m triangles, so the ground turns up behind a face and not through it.
    if (this.crags && want > 4 && step === 8 && this.nearCragFace(x0 + 4, z0 + 4, 14)) want = 4;
    return want < step ? want : step;
  }

  /** Metres from the road on a stretch of `fixes.evenMesh`, 0 anywhere else. */
  private evenAt(x: number, z: number): number {
    for (const e of this.even) {
      if (x < e.minX || x > e.maxX || z < e.minZ || z > e.maxZ) continue;
      let best = e.reach, side = 0;
      for (let i = e.i0; i <= e.i1; i += 2) {
        const d = Math.hypot(this.rx[i] - x, this.rz[i] - z);
        if (d < best) { best = d; side = this.lateral(i, x, z); }
      }
      if (best < e.reach && side * e.side > 0) return best;
    }
    return 0;
  }

  /**
   * Finest bank grid this cell needs, or 32 when the cell is not between two legs.
   * The samples include the real corners. A triangle uses those vertices, and a
   * point just inside the cell can miss the terrace that the corner sits on.
   */
  private cellBankMesh(x0: number, z0: number, step: number): number {
    const k = ((Math.round(x0) + 100000) * 400000 + (Math.round(z0) + 100000)) * 8 + Math.round(step);
    const cached = this.bankCache.get(k);
    if (cached !== undefined) return cached;
    // Over a tunnel the ground lies flat on its rock, out of sight: no fine mesh.
    if (this.work && this.deepInTunnel(x0, z0) && this.deepInTunnel(x0 + step, z0) && this.deepInTunnel(x0, z0 + step) && this.deepInTunnel(x0 + step, z0 + step)) {
      this.bankCache.set(k, 32);
      return 32;
    }
    const pts: [number, number][] = [
      [x0 + step * 0.5, z0 + step * 0.5],
      [x0, z0],
      [x0 + step, z0],
      [x0, z0 + step],
      [x0 + step, z0 + step],
    ];
    let mesh = 32;
    let roadElev = 0;
    let onRoad = false;
    for (const [x, z] of pts) {
      const n = this.nearestRoad(x, z);
      if (!n || n.d > 34) continue;
      if (n.d < ROAD_HALF_WIDTH + 2) {
        onRoad = true;
        roadElev = n.elev;
      }
      const pair = this.legPair(x, z, n.i);
      if (!pair) continue;
      mesh = Math.min(mesh, this.bankMesh(pair.sep));
    }
    // A corner off the shelf, high or low, pulls the diagonal across the lane.
    // The same diagonal, one corner still on the flat verge and the next one up
    // the bank, is the triangular fin beside a hairpin. Refine any cell near the
    // road whose corners span that step. A coarser cell further out stays coarse.
    let near = onRoad;
    if (!near) {
      for (const [x, z] of pts) {
        const n = this.nearestRoad(x, z);
        if (n && n.d < 40) {
          near = true;
          break;
        }
      }
    }
    if (near && mesh > 1) {
      let lo = Infinity;
      let hi = -Infinity;
      let besideLane = onRoad;
      for (const [x, z] of pts) {
        const y = this.heightAt(x, z);
        if (y < lo) lo = y;
        if (y > hi) hi = y;
        if (!besideLane) {
          const n = this.nearestRoad(x, z);
          if (n && n.d < 10) besideLane = true;
        }
      }
      const span = hi - lo;
      // A cell that touches the lane, or a face steeper than the cut, cannot
      // stay one triangle: the diagonal is the fin, and it crosses the rail.
      if ((besideLane && span > 1.2) || span > step * 1.15) mesh = 1;
    }
    if (onRoad && mesh > 1) {
      const shelf = roadElev - 0.3;
      for (const [x, z] of pts) {
        const y = this.heightAt(x, z);
        if (y - shelf > 0.35 || shelf - y > 0.8) {
          mesh = 1;
          break;
        }
      }
    }
    this.bankCache.set(k, mesh);
    return mesh;
  }

  /**
   * A cell a side road crosses keeps its triangles flat under the asphalt: one corner up the bank
   * and the diagonal runs through the road. 4 m where a corner is off the road's bench, 2 m where
   * it is well off. Cells beside it stay as they are.
   */
  private sideMesh(x0: number, z0: number, step: number): number {
    const k = ((Math.round(x0) + 100000) * 400000 + (Math.round(z0) + 100000)) * 8 + Math.round(step);
    const cached = this.sideCache.get(k);
    if (cached !== undefined) return cached;
    const want = this.sideMeshOf(x0, z0, step);
    this.sideCache.set(k, want);
    return want;
  }

  private sideMeshOf(x0: number, z0: number, step: number): number {
    // How far the cell's two triangles stray from the road's bench, on points of the road.
    let h00 = NaN;
    let h10 = 0;
    let h01 = 0;
    let h11 = 0;
    let split = false;
    let off = 0;
    for (let b = 0; b <= 4; b++) {
      for (let a = 0; a <= 4; a++) {
        const u = a / 4;
        const v = b / 4;
        const s = this.sideRoadAt(x0 + u * step, z0 + v * step);
        if (!s || s.d > s.half) continue;
        if (h00 !== h00) {
          h00 = this.heightAt(x0, z0);
          h10 = this.heightAt(x0 + step, z0);
          h01 = this.heightAt(x0, z0 + step);
          h11 = this.heightAt(x0 + step, z0 + step);
          split = crossSplit(Math.floor(x0 / step), Math.floor(z0 / step), h00, h10, h01, h11);
        }
        let y: number;
        if (split) y = u + v <= 1 ? h00 * (1 - u - v) + h10 * u + h01 * v : h11 * (u + v - 1) + h10 * (1 - v) + h01 * (1 - u);
        else y = u <= v ? h00 * (1 - v) + h01 * (v - u) + h11 * u : h00 * (1 - u) + h10 * (u - v) + h11 * v;
        const shelf = this.sideShelf(x0 + u * step, z0 + v * step, s.y);
        off = Math.max(off, y - shelf, shelf - y - 0.3);
      }
    }
    if (off > 1 && step > 2) return 2;
    if (off > 0.12 && step > 4) return 4;
    return 32;
  }

  /**
   * Height of the grass mesh. Vertices sit on a grid aligned with the terrain
   * chunks, and the diagonal matches the chunk builder, so a paved surface set
   * to this height stays on top of the grass instead of letting a coarse
   * triangle poke through.
   */
  surfaceHeight(x: number, z: number, step = 8): number {
    return this.groundMesh(x, z, step).y;
  }

  /**
   * The grass triangle under a point: its height, and how steep that face is
   * (rise over run). A raw height sample can sit well above this face where a
   * climb bends inside one grid cell, which is how a tree ends up in the air.
   */
  groundMesh(x: number, z: number, step = 8): { y: number; slope: number } {
    const i = Math.floor(x / step);
    const j = Math.floor(z / step);
    const x0 = i * step;
    const z0 = j * step;
    const fine = this.meshStep(x0, z0, step);
    if (fine < step - 1e-3) return this.groundMesh(x, z, fine);
    const u = (x - x0) / step;
    const v = (z - z0) / step;
    const h00 = this.heightAt(x0, z0);
    const h10 = this.heightAt(x0 + step, z0);
    const h01 = this.heightAt(x0, z0 + step);
    const h11 = this.heightAt(x0 + step, z0 + step);
    let y: number;
    let dhdx: number;
    let dhdz: number;
    if (crossSplit(i, j, h00, h10, h01, h11)) {
      if (u + v <= 1) {
        y = h00 * (1 - u - v) + h10 * u + h01 * v;
        dhdx = h10 - h00;
        dhdz = h01 - h00;
      } else {
        y = h11 * (u + v - 1) + h10 * (1 - v) + h01 * (1 - u);
        dhdx = h11 - h01;
        dhdz = h11 - h10;
      }
    } else if (u <= v) {
      y = h00 * (1 - v) + h01 * (v - u) + h11 * u;
      dhdx = h11 - h01;
      dhdz = h01 - h00;
    } else {
      y = h00 * (1 - u) + h10 * (u - v) + h11 * v;
      dhdx = h10 - h00;
      dhdz = h11 - h10;
    }
    return { y, slope: Math.hypot(dhdx, dhdz) / step };
  }
}

export const TERRAIN_TILE_SIZE = TILE_SIZE;

/** How far each pad reaches from its origin, blend included: a route may have dozens, asked for at every point. */
function padReach(pads: Float32Array): Float32Array {
  const out = new Float32Array(Math.floor(pads.length / 12));
  for (let k = 0; k < out.length; k++) {
    const p = k * 12;
    out[k] = Math.hypot(Math.max(Math.abs(pads[p + 6]), Math.abs(pads[p + 7])), Math.max(Math.abs(pads[p + 8]), Math.abs(pads[p + 9]))) + pads[p + 11] + 0.01;
  }
  return out;
}

/** Entries the bank search's caches may hold before `trimCaches` drops them (about one Giau chunk's worth, ~25 MB). */
export const CACHE_BUDGET = 300_000;

/** For mapArea.test.ts: the polygon tests, big-ring buckets included. */
export const mapAreaForTest = { compileArea, ringHas, ringEdge };
