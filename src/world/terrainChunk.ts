import { ROUTE_DS } from '../routes/route';
import { LandCover, type Biome, type RockTone, type SceneryDef } from '../routes/types';
import { clamp, lerp, smoothstep } from '../util/math';
import { Noise2D } from '../util/noise';
import { ROAD_HALF_WIDTH, ROOF, crossSplit, type TerrainField } from './terrainField';

/**
 * At a tunnel's mouth the ground is kept only above this height over the road: just under the
 * portal wall's top (ROOF + 1 in roadWorks), so the rock over the portal meets the wall.
 */
const MOUTH_TOP = ROOF + 0.4;
/** ...and, where a bridge ends at the portal, below this depth under the road: the gorge's side. */
const MOUTH_SILL = 0.6;

export interface ChunkRequest {
  id: number;
  x0: number;
  z0: number;
  size: number;
  segs: number;
  treeSpacing: number;
  /** 0 = detailed props near the rider, 1 = simple trees only. */
  propDetail: 0 | 1;
  treeScale: number;
}

export interface ChunkResult {
  id: number;
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  /**
   * x, y, z, scale, rotation, type per instance. type: 0 pine, 1 broadleaf, 2 rock, 3 low shrub / dwarf pine (PROP_SCRUB),
   * 4 cliff face (PROP_CLIFF), 5 scree patch (PROP_SCREE). A cliff's rotation turns its +Z front downhill.
   */
  props: Float32Array;
  /**
   * r, g, b per prop: the ground colour under it (linear, as the terrain draws it), for props that
   * take their tint from the ground (scrub). 0, 0, 0 for the rest.
   */
  propTints: Float32Array;
  minY: number;
  maxY: number;
}

/** How far off the road's middle a boulder must lie to leave the verge free, where a race crowd stands. */
const boulderClear = (scale: number): number => ROAD_HALF_WIDTH + 3.5 + 1.2 * scale;

/** Prop type for scrub and dwarf pine. terrain.ts picks the model for this slot. */
export const PROP_SCRUB = 3;
/** Prop type for a cliff face (Blender cliff_face_*), front (+Z) turned downhill. Not wind-swayed. */
export const PROP_CLIFF = 4;
/** Prop type for a scree patch (Blender scree_patch_*), on land-cover scree only. Not wind-swayed. */
export const PROP_SCREE = 5;
/**
 * Half the width of the widest cliff model (cliff_face_b, 18 m) per unit of scale. A face keeps its
 * centre this far plus a margin off the asphalt, so no end of it reaches the road.
 */
export const CLIFF_HALF_WIDTH = 9;
/**
 * Bare rock (class 4) this steep (rise over run over 20 m of DEM, ~45 deg) gets the odd cliff face too.
 * OSM maps few cliff lines (Giau's towers are almost all "bare rock"), and a 30 m DEM smooths a
 * vertical wall to 45-60 deg, so steep bare rock is where the real walls are.
 */
export const STEEP_ROCK = 1.0;

const srgb = (hex: number): [number, number, number] => {
  const f = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return [f((hex >> 16) & 255), f((hex >> 8) & 255), f(hex & 255)];
};

/**
 * Loose limestone rubble where a route sets screeLine. A step darker and greyer
 * than the pale scree colour, with a darker patch mixed in, so the slope reads
 * as gravel rather than snow. Other limestone routes keep pal.scree.
 */
const GRAVEL = srgb(0xbab4a8);
const GRAVEL_DARK = srgb(0x8f8a82);

interface Palette {
  grassLow: RGB;
  grassHigh: RGB;
  forest: RGB;
  rock: RGB;
  rockDark: RGB;
  scree: RGB;
  snow: RGB;
  sand: RGB;
  verge: RGB;
  seabed: RGB;
}

const BIOMES: Record<Biome, Palette> = {
  // Dry Mediterranean hills (Mallorca's Serra de Tramuntana, the Préalpes behind Nice): olive
  // and straw grass, a dark olive floor under pine and holm oak, grey limestone, red-brown verges.
  mediterranean: {
    grassLow: srgb(0x8d8a50),
    grassHigh: srgb(0xa29862),
    forest: srgb(0x46522f),
    rock: srgb(0x8c887f),
    rockDark: srgb(0x66625b),
    scree: srgb(0x958f85),
    snow: srgb(0xeef3f8),
    sand: srgb(0xdcc994),
    verge: srgb(0x9c7a58),
    seabed: srgb(0x2f8f96),
  },
  alpine: {
    grassLow: srgb(0x6f9a3a),
    grassHigh: srgb(0x8f9c4e),
    forest: srgb(0x36592c),
    rock: srgb(0x7f776c),
    rockDark: srgb(0x5a534a),
    scree: srgb(0x968d80),
    snow: srgb(0xeef3f8),
    sand: srgb(0xdcc994),
    verge: srgb(0x8f7f62),
    seabed: srgb(0x5d7d6e),
  },
  limestone: {
    grassLow: srgb(0x7f9a44),
    grassHigh: srgb(0x98a052),
    forest: srgb(0x355e38),
    rock: srgb(0xc4bdae),
    rockDark: srgb(0x958d80),
    scree: srgb(0xd3ccbd),
    snow: srgb(0xeef3f8),
    sand: srgb(0xe6d2a2),
    verge: srgb(0xb5a078),
    seabed: srgb(0x2f8f96),
  },
  desert: {
    grassLow: srgb(0xe0b45e),
    grassHigh: srgb(0xc47a3c),
    forest: srgb(0x8a7840),
    rock: srgb(0xc45a38),
    rockDark: srgb(0x7a3a2c),
    scree: srgb(0xe8c98a),
    snow: srgb(0xeef3f8),
    sand: srgb(0xf0d7a4),
    verge: srgb(0xc4a574),
    seabed: srgb(0xc4a574),
  },
  moor: {
    grassLow: srgb(0x6a7040),
    grassHigh: srgb(0x8a6848),
    forest: srgb(0x3e5238),
    rock: srgb(0x7a736c),
    rockDark: srgb(0x524c48),
    scree: srgb(0xb2aaa0),
    snow: srgb(0xe6eef4),
    sand: srgb(0xc4b492),
    verge: srgb(0x6e6248),
    seabed: srgb(0x3a5560),
  },
  spruce: {
    grassLow: srgb(0x1c4428),
    grassHigh: srgb(0x214e30),
    forest: srgb(0x1c4428),
    rock: srgb(0x6e6862),
    rockDark: srgb(0x48443f),
    scree: srgb(0xa89f94),
    snow: srgb(0xe8eef4),
    sand: srgb(0xb4a888),
    verge: srgb(0x1c4428),
    seabed: srgb(0x2e4a46),
  },
};

type RGB = [number, number, number];

/**
 * Rock colours by the road's real rock (SceneryDef.rockTone): rock, rockDark, scree. 'pale' is the
 * limestone and dolomite set (pale grey with a little warmth, not cream); 'grey' a grey-brown for schist and granite (Galibier's calc-schists, the
 * Tourmalet's Palaeozoic schists); 'dark' for black shale.
 */
const ROCK_TONES: Record<RockTone, [RGB, RGB, RGB]> = {
  pale: [srgb(0xc4bdae), srgb(0x958d80), srgb(0xd3ccbd)],
  grey: [srgb(0x6f685f), srgb(0x4b463f), srgb(0x857d72)],
  dark: [srgb(0x5c5a58), srgb(0x3c3a39), srgb(0x84817c)],
  // Weathered grey limestone (Serra de Tramuntana): mid grey, so a bare top never reads as snow.
  limestone: [srgb(0x8c887f), srgb(0x66625b), srgb(0x958f85)],
};
/** Terra rossa, the red-brown soil between the olives on Mediterranean limestone. */
const RED_SOIL = srgb(0x9a6a48);

/** Dry high-alpine grass, late summer (see coverColor). */
const ALPINE_DRY = srgb(0x7d7650);
/** Bare glacier ice where it is too steep for snow. */
const ICE = srgb(0x9fb4c4);

/**
 * Spacing of the shape lattice: the mountain's curvature and aspect are read over 32 and 64 m,
 * on a world-aligned grid, so every mesh size (8 m beside the rider, 64 m far) and both sides
 * of a chunk edge see the same ridges and hollows.
 */
const SHAPE_STEP = 32;

/**
 * The large shape of the ground at a point. curv: mean of the neighbours minus the point over
 * the distance (32 and 64 m, averaged), positive in hollows and gullies, negative on ridges and
 * crests; about ±0.3 on a sharp 30° ridge. north: how much the slope faces north (-z), the
 * normal's -z component (0 flat, up to ~0.7 on a 45° north face; negative facing south).
 */
interface Shape {
  curv: number;
  north: number;
  /** Up component of the ground's normal over 64 m (1 flat): the large slope, without the small bumps. */
  ny: number;
}

const NODE: Shape = { curv: 0, north: 0, ny: 1 };
/** Shape at a lattice node from its height, the four neighbours at 1 step and at 2 steps (W, E, N = -z, S = +z). */
function shapeNode(h: number, w1: number, e1: number, n1: number, s1: number, w2: number, e2: number, n2: number, s2: number): Shape {
  const S = SHAPE_STEP;
  const lap1 = (w1 + e1 + n1 + s1) / 4 - h;
  const lap2 = (w2 + e2 + n2 + s2) / 4 - h;
  NODE.curv = 0.5 * (lap1 / S + lap2 / (2 * S));
  const gx = (e1 - w1) / (2 * S);
  const gz = (s1 - n1) / (2 * S);
  const len = Math.sqrt(1 + gx * gx + gz * gz);
  NODE.north = gz / len;
  NODE.ny = 1 / len;
  return NODE;
}

const TONED = new Map<string, Palette>();
/** The biome's palette with the road's rock tone, cached per biome and tone. */
export function paletteFor(sc: Pick<SceneryDef, 'biome' | 'rockTone'>): Palette {
  const biome = sc.biome ?? 'alpine';
  const base = BIOMES[biome];
  if (!sc.rockTone || biome === 'desert') return base;
  const key = `${biome}:${sc.rockTone}`;
  let p = TONED.get(key);
  if (!p) {
    const [rock, rockDark, scree] = ROCK_TONES[sc.rockTone];
    p = { ...base, rock, rockDark, scree };
    TONED.set(key, p);
  }
  return p;
}

const SCRUB = new Map<Palette, RGB>();
/**
 * Ground under scrub, dwarf pine and heath: between the forest floor and the
 * high grass, a step darker, so a band of krummholz reads apart from both the
 * wood below and the meadow above.
 */
function scrubColor(pal: Palette): RGB {
  let c = SCRUB.get(pal);
  if (!c) {
    c = [0, 0, 0];
    mix(pal.forest, pal.grassHigh, 0.4, c);
    c[0] *= 0.9;
    c[1] *= 0.9;
    c[2] *= 0.9;
    SCRUB.set(pal, c);
  }
  return c;
}

const mix = (a: RGB, b: RGB, t: number, out: RGB): RGB => {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
  return out;
};

const hash2 = (x: number, z: number): number => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export class ChunkBuilder {
  private noise: Noise2D;

  private readonly col: RGB = [0, 0, 0];
  private readonly tmp: RGB = [0, 0, 0];
  private readonly grass: RGB = [0, 0, 0];
  private readonly dry: RGB = [0, 0, 0];
  private readonly part: RGB = [0, 0, 0];
  private readonly bare: RGB = [0, 0, 0];
  private readonly rockTmp: RGB = [0, 0, 0];
  private readonly shapeOut: Shape = { curv: 0, north: 0, ny: 1 };
  /** Curvature, aspect and large slope on a SHAPE_STEP lattice over the chunk being built (prepareShape). */
  private lattice: { gx0: number; gz0: number; gx1: number; gz1: number; curv: Float32Array; north: Float32Array; ny: Float32Array } | null = null;
  private readonly coverW = new Float32Array(10);
  /** Land-cover class that decided the last faceColor (LandCover), or for a road without cover 4 on rock and 0 elsewhere. For tests. */
  lastKind = 0;

  constructor(private field: TerrainField, seed: number) {
    this.noise = new Noise2D(seed * 31 + 5);
  }

  /**
   * Colour of one flat triangle. (cx, cy, cz) is its centre, ny the up
   * component of its own normal, aoV the concavity shade and jitter a 0..1
   * per-face value that keeps the facets visible.
   *
   * Steepness for colour is not the triangle's own normal when the road has
   * real ground: one 8 m triangle flips across the rock threshold where the
   * invented facets tilt it, the bank beside the road (0.9) read as 70 % rock,
   * and a 64 m far triangle is smoother than the same slope up close, so rock
   * popped with distance. demNormalY reads the DEM at a fixed 25 m span
   * instead. Generated roads (no DEM) keep the triangle normal, unchanged.
   */
  faceColor(cx: number, cy: number, cz: number, ny: number, aoV: number, jitter: number): RGB {
    const field = this.field;
    const dn = field.demNormalY(cx, cz);
    const nyC = dn.w > 0 ? lerp(ny, dn.ny, dn.w) : ny;
    if (field.hasCover && field.coverMix(cx, cz, this.coverW) > 0) return this.coverColor(cx, cy, cz, nyC, ny, aoV, jitter);
    return this.generatedColor(cx, cy, cz, nyC, aoV, jitter);
  }

  /**
   * Colour from the land-cover map: what is really there, with the mountain's own shape on top.
   * The map's classes decide the base (forest floor, scrub, turf, rock, scree, cliff, glacier).
   * WorldCover calls thin high turf "grassland" up to the summits, so above the treeline the
   * turf breaks up with height (alpineCover): first on ridges, steep ground and north faces,
   * last in south-facing hollows, and what shows through is rock or scree by steepness and shape
   * (bareColor). Snow lies above the road's snowline, lower on north faces and in hollows.
   * Above a road's screeLine (Ventoux) the thin grass and krummholz are pale gravel.
   * Each class of the four surrounding nodes is mixed by distance, so a class edge is a short
   * blend and not a 25 m staircase.
   */
  private coverColor(cx: number, cy: number, cz: number, nyC: number, ny: number, aoV: number, jitter: number): RGB {
    const sc = this.field.scenery;
    const n = this.noise;
    const biome = sc.biome ?? 'alpine';
    const pal = paletteFor(sc);
    const w = this.coverW;
    const col = this.col;
    const part = this.part;
    const shape = this.shapeAt(cx, cz);
    const grass = this.grassColor(pal, cx, cy, cz, biome, shape.north);
    const steep = smoothstep(0.7, 0.45, nyC);
    const patch = n.noise(cx / 16, cz / 16) * 0.5 + 0.5;
    const bare = this.bareColor(pal, cx, cy, cz, nyC, shape.curv, patch, this.bare);
    col[0] = col[1] = col[2] = 0;
    let best = 0;
    let kind = 0;
    const green = this.greenAt(cy);
    for (let k = 1; k < 10; k++) {
      const wk = w[k];
      if (wk <= 0) continue;
      if (wk > best) {
        best = wk;
        kind = k;
      }
      switch (k) {
        case LandCover.forest:
          // The floor of a closed wood is in the canopy's shade: close to the trees' own green, so
          // a wooded slope reads as one dark canopy and not as trees pinned on a lawn. Above the
          // treeline the map's "tree cover" is krummholz (dwarf pine, alder): scrub ground.
          mix(grass, pal.forest, 0.86, part);
          if (cy > sc.treeline - 150) mix(part, mix(grass, scrubColor(pal), 0.75, this.rockTmp), smoothstep(sc.treeline - 150, sc.treeline + 50, cy), part);
          break;
        case LandCover.scrub:
          mix(grass, scrubColor(pal), 0.75, part);
          break;
        case LandCover.rock:
          mix(bare, this.rockColor(pal, cx, cy, cz, nyC, shape.curv, this.tmp), 0.75, part);
          break;
        case LandCover.scree:
          if (sc.screeLine != null) mix(GRAVEL, GRAVEL_DARK, patch * 0.55, part);
          else {
            mix(pal.scree, pal.rock, patch * 0.35, part);
            // Below the alpine zone "bare / sparse vegetation" is stony ground with grass in it, not a
            // clean stone sheet: soft 40 m patches of dry grass, fewer the higher it is.
            // Mediterranean limestone: garrigue (rosemary, carritx grass, dwarf palm) between the
            // stones, more of it and in its own darker olive, so a bare top reads grey-green.
            const med = biome === 'mediterranean';
            const tuft = smoothstep(med ? 0.2 : 0.35, 0.75, n.noise(cx / 40 + 7, cz / 40) * 0.5 + 0.5) * (med ? 0.65 : 0.45) * (1 - smoothstep(sc.treeline + 200, sc.treeline + 700, cy));
            const dry = this.dry;
            if (med) mix(grass, scrubColor(pal), 0.6, dry);
            else {
              dry[0] = grass[0] * 0.95;
              dry[1] = grass[1] * 0.82;
              dry[2] = grass[2] * 0.7;
            }
            mix(part, dry, tuft, part);
          }
          break;
        case LandCover.cliff:
          this.rockColor(pal, cx, cy, cz, nyC, shape.curv, part);
          mix(part, pal.rockDark, 0.35 + steep * 0.3, part);
          break;
        case LandCover.glacier:
          // Ice shows blue-grey where it is too steep to hold snow (seracs, crevassed falls).
          mix(pal.snow, ICE, smoothstep(0.85, 0.6, nyC) * 0.6, part);
          break;
        default:
          // Meadow, and also water and built-up: rivers and lakes have their own
          // surface, towns their own houses; the ground under them stays grass.
          part[0] = grass[0];
          part[1] = grass[1];
          part[2] = grass[2];
      }
      // La Bonette's open slopes: the map says bare, the photos say grass with stones in it.
      if (green > 0 && (k === LandCover.scree || k === LandCover.rock)) {
        const from = k === LandCover.scree ? 0.26 : 0.4;
        const tn = clamp(n.fbm(cx / 50 - 9, cz / 50 + 23, 3) * 0.85 + 0.5, 0, 1);
        const t = green * smoothstep(from, from + 0.2, tn) * smoothstep(0.62, 0.8, nyC);
        mix(part, grass, t, part);
      }
      col[0] += part[0] * wk;
      col[1] += part[1] * wk;
      col[2] += part[2] * wk;
    }
    this.lastKind = kind;
    const open = w[LandCover.meadow] + w[LandCover.scrub];
    const vegW = open + w[LandCover.forest];
    // Above the screeLine (Ventoux's bare limestone top) grass, scrub and the dwarf pine's
    // floor turn to gravel over 150 m: WorldCover calls the stony summit "grassland" and
    // "tree cover", and it rode green.
    let gravel = 0;
    if (sc.screeLine != null && vegW > 0) {
      gravel = smoothstep(sc.screeLine - 30, sc.screeLine + 150, cy) * (open * 0.85 + w[LandCover.forest] * 0.7);
      if (gravel > 0) mix(col, mix(GRAVEL, GRAVEL_DARK, patch * 0.55, this.tmp), gravel, col);
    }
    // Where the vegetation on the map gives way to the bare mountain: high up, on steep ground,
    // on ridges. Woods hold on steeper ground than turf; a steep cut beside the road at a hairpin
    // (the face itself steeper than about 40°) shows rock whatever the map says.
    let rocky = 0;
    if (vegW > 0 && biome !== 'desert') {
      const turfKeep = this.alpineCover(cx, cy, cz, nyC, shape, false);
      const woodKeep = this.alpineCover(cx, cy, cz, nyC, shape, true);
      const cutFrom = sc.turfSlopes ? 0.62 : 0.78;
      let cut = 0;
      if (sc.greenBanks) {
        // Only a real wall between two levels of road is rock, by its slope over 8 m and not each
        // facet's own: rock and grass by turns, triangle by triangle, read as torn ground.
        if (ny < 0.62 && this.field.roadDistance(cx, cz) < 40) cut = 1.6 * smoothstep(0.52, 0.42, this.wideNy(cx, cz));
      } else if (sc.openPasture == null && ny < cutFrom && this.field.roadDistance(cx, cz) < 40) cut = smoothstep(cutFrom, cutFrom - 0.23, ny) * (0.7 + 0.6 * patch);
      const lose = Math.min(0.95, Math.max(1 - turfKeep, cut)) * open + Math.min(0.95, Math.max(1 - woodKeep, cut * 0.6)) * w[LandCover.forest];
      rocky = lose * (1 - gravel);
      if (rocky > 0) mix(col, bare, rocky, col);
    }
    const bareW = w[LandCover.rock] + w[LandCover.scree] + w[LandCover.cliff];
    const snow = biome === 'desert' ? 0 : this.snowCover(cx, cy, cz, nyC, shape) * Math.min(1, bareW + w[LandCover.glacier] + rocky + 0.35 * open);
    mix(col, pal.snow, snow, col);
    this.waterAndVerge(col, pal, cx, cy, cz);
    // Slope darkens vegetation a little (a steep wood is in its own shade); it never turns it grey.
    const veg = Math.max(0, 1 - bareW - w[LandCover.glacier] - rocky - gravel);
    const slopeShade = 1 - 0.12 * smoothstep(0.92, 0.62, nyC) * veg;
    const shade = aoV * (0.94 + jitter * 0.12) * (1 - snow * 0.05) * slopeShade * this.shapeShade(shape.curv, snow);
    col[0] *= shade;
    col[1] *= shade;
    col[2] *= shade;
    return col;
  }

  /** The generated look: treeline, forest noise, slope rock, the same alpine zones above the trees. Used where there is no land-cover data. */
  private generatedColor(cx: number, cy: number, cz: number, ny: number, aoV: number, jitter: number): RGB {
    const field = this.field;
    const sc = field.scenery;
    const col = this.col;
    const tmp = this.tmp;
    const n = this.noise;
    const biome = sc.biome ?? 'alpine';
    const pal = paletteFor(sc);
    const arid = biome === 'desert';
    const shape = this.shapeAt(cx, cz);
    const treeline = sc.treeline + n.noise(cx / 700, cz / 700) * 120;
    this.grassColor(pal, cx, cy, cz, biome, shape.north);
    col[0] = this.grass[0];
    col[1] = this.grass[1];
    col[2] = this.grass[2];
    const forestN = n.fbm(cx / 850, cz / 850, 2);
    if (arid) {
      const dune = n.noise(cx / 160, cz / 160) * 0.5 + 0.5;
      mix(col, pal.sand, dune * 0.5, col);
    } else {
      const cover = field.groundCover(cx, cz, cy);
      let forest = smoothstep(1 - sc.forestDensity * 1.25, 1.1 - sc.forestDensity, forestN * 0.5 + 0.5) * (1 - smoothstep(treeline - 120, treeline + 40, cy));
      if (cover === 'pasture') forest = 0;
      else if (cover === 'wood') forest = Math.max(forest, 0.82);
      mix(col, pal.forest, forest * 0.85, col);
    }
    const patch = n.noise(cx / 16, cz / 16) * 0.5 + 0.5;
    const screeAt = sc.screeLine;
    const onScree = screeAt != null && cy > screeAt - 25;
    // Above the trees the turf breaks up into rock and scree with height, as on the land-cover roads.
    let alpine = 0;
    if (!arid) {
      alpine = 1 - this.alpineCover(cx, cy, cz, 1, shape, false);
      if (sc.pasture) alpine *= 0.25;
      if (alpine > 0) {
        const paleScree = !sc.pasture && sc.mountainHeight > 1000 && sc.treeline < 1700;
        const bare = this.bareColor(pal, cx, cy, cz, Math.min(ny, 0.95), shape.curv, patch, this.bare);
        if (paleScree) mix(bare, pal.scree, 0.5, bare);
        mix(col, screeAt != null ? GRAVEL : bare, alpine * 0.9, col);
      }
    }
    // Loose gravel takes over across a short band. Steep faces stay that colour
    // instead of turning into dark rock. The patch keeps a rubble slope from
    // reading as one flat sheet of snow.
    if (screeAt != null) {
      mix(GRAVEL, GRAVEL_DARK, patch * 0.55, tmp);
      mix(col, tmp, smoothstep(screeAt - 25, screeAt + 30, cy), col);
    }
    // Rock from about 31° (fully at 47°) up high and on cuts beside the road; lower down woods and
    // turf hold on 35-40° slopes, so the rock starts later there (about 39°, fully at 53°).
    const nearRoad = field.roadDistance(cx, cz) < 40;
    // Height for the rock rule from the real ground where there is one, so a face gets the same class
    // at every mesh size (a 64 m triangle's centre sits metres off the 8 m one's).
    const dem = field.demAt(cx, cz);
    const demW = dem.w;
    const yRef = demW > 0 ? lerp(cy, dem.h, demW) : cy;
    const low = arid || nearRoad ? 0 : 1 - smoothstep(treeline - 700, treeline - 100, yRef);
    // Away from the road, generated ground (no DEM) is judged by its slope over 64 m: an 8 m facet
    // of the small bumps on a 30° wooded slope is not a cliff. Cuts beside the road keep the face's own.
    if (!nearRoad && !arid && demW <= 0) ny = Math.max(ny, Math.min(1, shape.ny + 0.04));
    const rocky = smoothstep(lerp(0.86, 0.78, low), lerp(0.68, 0.6, low), ny) * (arid ? 1.15 : 1) * (onScree ? 0.28 : 1);
    this.lastKind = rocky >= 0.5 ? LandCover.rock : 0;
    mix(col, arid ? mix(pal.rock, pal.rockDark, smoothstep(0.7, 0.45, ny), tmp) : this.rockColor(pal, cx, cy, cz, ny, shape.curv, tmp), Math.min(1, rocky), col);
    const snow = arid ? 0 : this.snowCover(cx, cy, cz, ny, shape);
    mix(col, pal.snow, snow, col);
    this.waterAndVerge(col, pal, cx, cy, cz);
    const shade = aoV * (0.94 + jitter * 0.12) * (1 - snow * 0.05) * (arid ? 1 : this.shapeShade(shape.curv, snow));
    col[0] *= shade;
    col[1] *= shade;
    col[2] *= shade;
    return col;
  }

  /**
   * Turf colour: lush in the valley, yellow-green at the treeline, and thin and dry above it
   * (late summer). Sunny south faces are a touch drier, shady north faces a touch greener.
   * Written to this.grass.
   */
  private grassColor(pal: Palette, cx: number, cy: number, cz: number, biome: Biome, north: number): RGB {
    const sc = this.field.scenery;
    const grass = mix(pal.grassLow, pal.grassHigh, smoothstep(sc.treeline - 900, sc.treeline + 150, cy), this.grass);
    if (biome === 'desert') return grass;
    if (biome === 'mediterranean') {
      // Dry grass with red soil showing through in 90 m patches; never the alpine summer green.
      const soil = smoothstep(0.45, 0.85, this.noise.noise(cx / 90 - 31, cz / 90 + 17) * 0.5 + 0.5) * 0.32;
      mix(grass, RED_SOIL, soil, grass);
      const k = 0.95 + 0.1 * (this.noise.noise(cx / 70 + 13, cz / 70 - 5) * 0.5 + 0.5);
      grass[0] *= k;
      grass[1] *= k;
      grass[2] *= k;
      return grass;
    }
    // High alpine grass is thin and dry by late summer: from 150 m above the treeline it fades
    // towards an olive brown, up to 70 % 600 m up.
    mix(grass, ALPINE_DRY, 0.7 * (1 - 0.55 * this.greenAt(cy)) * smoothstep(sc.treeline + 50, sc.treeline + 600, cy) + 0.08 * Math.max(0, -north), grass);
    // Meadow patchiness at 70 m: lusher swales and drier knolls, so a lawn is not one flat green.
    const lush = this.noise.noise(cx / 70 + 13, cz / 70 - 5) * 0.5 + 0.5;
    const k = 0.93 + 0.12 * lush + 0.05 * Math.max(0, north);
    grass[0] *= k * (1.04 - 0.08 * lush);
    grass[1] *= k;
    grass[2] *= k * (0.96 + 0.04 * lush);
    return grass;
  }

  /**
   * How much of the ground holds vegetation (1 = all of it) where the map says turf or wood,
   * from altitude above the treeline, steepness and the mountain's shape:
   * - Closed turf reaches about 200 m above the treeline, broken turf up to about 800 m, then
   *   it is rock and scree (the subnival zone) with the odd green patch. Rock knolls break
   *   through the turf from just below the treeline.
   * - South faces hold it up to ~180 m higher and north faces lose it lower (sun, snow cover).
   *   Ridges and crests (convex) are blown bare first; hollows keep their soil longest.
   * - Turf does not hold on very steep ground: from about 40° the rock shows, from about 55° it
   *   is all rock. Lower down it holds on steeper ground, and woods steeper still.
   * nyC is the ground's steepness (DEM where the road has one).
   */
  private alpineCover(cx: number, cy: number, cz: number, nyC: number, shape: Shape, wood: boolean): number {
    const sc = this.field.scenery;
    const n = this.noise;
    const tl = sc.treeline + n.noise(cx / 700, cz / 700) * 120;
    const yEff = cy + 180 * shape.north - clamp(shape.curv * 900, -220, 220) + n.fbm(cx / 120, cz / 120, 2) * 140;
    let high = wood ? 1 : 1 - smoothstep(tl + 200, tl + 800, yEff);
    // Up to `greenTo` the turf holds as it does low down, but for the odd knoll and what is really steep.
    const green = this.greenAt(cy);
    if (green > 0 && !wood) high = lerp(high, 1, green);
    // Rock outcrops break through the turf from just below the treeline up: knolls and steps where
    // the soil is thin, more of them on convex ground.
    if (!wood) {
      const knoll = smoothstep(0.6, 0.82, n.fbm(cx / 90 + 31, cz / 90 - 17, 2) * 0.5 + 0.5 + Math.max(0, -shape.curv) * 0.8);
      high *= 1 - 0.7 * (1 - 0.6 * green) * knoll * (sc.closedTurf ? smoothstep(tl + 150, tl + 500, cy) : smoothstep(tl - 50, tl + 400, cy));
    }
    // Lower down (valley and forest belt) vegetation holds on steeper ground.
    // A road with turfSlopes (grazed limestone pasture) keeps its turf as steep as a wood, at any height.
    const low = 1 - smoothstep(tl - 900, tl - 100, cy);
    const steepTurf = wood || sc.turfSlopes;
    const lo = steepTurf ? 0.5 : lerp(0.66, 0.58, low);
    const hi = steepTurf ? 0.7 : lerp(0.86, 0.78, low);
    const steepKeep = smoothstep(lerp(lo, 0.52, green), lerp(hi, 0.74, green), nyC);
    const keep = high * steepKeep;
    if (keep >= 1 || keep <= 0) return keep;
    // Patches, not a blend: broken turf is green turf and grey stone side by side, not one
    // olive-grey. A 50 m noise field against the fraction kept, with a soft edge.
    const tn = clamp(n.fbm(cx / 50 - 9, cz / 50 + 23, 3) * 0.85 + 0.5, 0, 1);
    return 1 - smoothstep(keep - 0.12, keep + 0.12, tn);
  }

  /** How level the ground is over 8 m (the y of its normal). */
  private wideNy(x: number, z: number): number {
    const f = this.field;
    const gx = (f.heightAt(x + 4, z) - f.heightAt(x - 4, z)) / 8;
    const gz = (f.heightAt(x, z + 4) - f.heightAt(x, z - 4)) / 8;
    return 1 / Math.sqrt(1 + gx * gx + gz * gz);
  }

  /** 1 below the scenery's `greenTo`, easing to 0 over the 50 m above it. */
  private greenAt(cy: number): number {
    const to = this.field.scenery.greenTo;
    return to === undefined ? 0 : 1 - smoothstep(to, to + 50, cy);
  }

  /**
   * The bare mountain where nothing grows: rock on steep ground and crests, scree (paler, loose)
   * on the gentler slopes and in the gullies below them, with patches of each in the other.
   */
  private bareColor(pal: Palette, cx: number, cy: number, cz: number, nyC: number, curv: number, patch: number, out: RGB): RGB {
    const n = this.noise;
    const steepness = smoothstep(0.88, 0.62, nyC);
    const blocks = n.noise(cx / 55 - 3, cz / 55 + 11) * 0.5 + 0.5;
    const rockiness = clamp(steepness * 1.15 + Math.max(0, -curv) * 2.2 - Math.max(0, curv) * 1.6 + (blocks - 0.5) * 0.7, 0, 1);
    const rock = this.rockColor(pal, cx, cy, cz, nyC, curv, this.rockTmp);
    mix(pal.scree, pal.rock, 0.25 + patch * 0.35, out);
    // Debris fans of different age and rock: fresher paler tongues, older darker lichen-covered ones.
    const fan = n.noise(cx / 120 + 5, cz / 120 - 8);
    const k = 1 + fan * 0.12;
    out[0] *= k;
    out[1] *= k;
    out[2] *= k * (1 - 0.03 * fan);
    return mix(out, rock, rockiness, out);
  }

  /**
   * Rock face colour: the road's rock tone, darker the steeper it is, with faint horizontal strata
   * every 10-15 m, dark water streaks down the gullies and a warmer weathered tone on the ledges.
   */
  private rockColor(pal: Palette, cx: number, cy: number, cz: number, nyC: number, curv: number, out: RGB): RGB {
    const n = this.noise;
    const steep = smoothstep(0.8, 0.45, nyC);
    mix(pal.rock, pal.rockDark, 0.15 + steep * 0.55, out);
    const band = Math.sin(cy / 6.5 + n.noise(cx / 260, cz / 260) * 4) * 0.5 + 0.5;
    const streak = smoothstep(0.03, 0.2, curv) * steep;
    const ledge = smoothstep(0.75, 0.9, nyC) * 0.08;
    const k = (0.94 + band * 0.1) * (1 - 0.22 * streak);
    out[0] *= k * (1 + ledge);
    out[1] *= k * (1 + ledge * 0.6);
    out[2] *= k;
    return out;
  }

  /**
   * Snow cover (0..1): above the road's snowline on ground not too steep to hold it, the line
   * lower on north faces and in hollows; and late-lying patches a few hundred metres below it
   * in north-facing hollows, as in late summer.
   */
  private snowCover(cx: number, cy: number, cz: number, nyC: number, shape: Shape): number {
    const sc = this.field.scenery;
    const n = this.noise;
    const line = sc.snowline + n.noise(cx / 500, cz / 500) * 140 - 220 * Math.max(0, shape.north) + 120 * Math.max(0, -shape.north) - clamp(shape.curv * 1200, -150, 250);
    // Snow holds up to about 55-60°, so steep peaks still carry it on their faces.
    const holds = smoothstep(0.4, 0.68, nyC);
    const field = smoothstep(line - 40, line + 60, cy);
    const lingering = smoothstep(line - 380, line - 200, cy) * smoothstep(0.06, 0.18, shape.curv) * smoothstep(0.05, 0.25, shape.north) * smoothstep(0.1, 0.4, n.noise(cx / 90, cz / 90));
    return Math.max(field, lingering) * holds;
  }

  /**
   * Shade from the large shape: gullies and hollows a little darker, crests a little lighter, so a
   * mountainside shows its ribs and couloirs from far off, where the mesh is too coarse to.
   */
  private shapeShade(curv: number, snow: number): number {
    return 1 - clamp(curv * 0.9, -0.08, 0.12) * (1 - snow * 0.6);
  }

  /** Terrain shape at a point, from the chunk's lattice (or sampled when there is none). */
  private shapeAt(x: number, z: number): Shape {
    const out = this.shapeOut;
    const S = SHAPE_STEP;
    const fx = x / S;
    const fz = z / S;
    const gx = Math.floor(fx);
    const gz = Math.floor(fz);
    const tx = fx - gx;
    const tz = fz - gz;
    const L = this.lattice;
    if (L && gx >= L.gx0 && gz >= L.gz0 && gx + 1 <= L.gx1 && gz + 1 <= L.gz1) {
      const W = L.gx1 - L.gx0 + 1;
      const i = (gz - L.gz0) * W + (gx - L.gx0);
      const a = (1 - tx) * (1 - tz), b = tx * (1 - tz), c = (1 - tx) * tz, d = tx * tz;
      out.curv = L.curv[i] * a + L.curv[i + 1] * b + L.curv[i + W] * c + L.curv[i + W + 1] * d;
      out.north = L.north[i] * a + L.north[i + 1] * b + L.north[i + W] * c + L.north[i + W + 1] * d;
      out.ny = L.ny[i] * a + L.ny[i + 1] * b + L.ny[i + W] * c + L.ny[i + W + 1] * d;
      return out;
    }
    // No lattice here (a single face asked outside a build): the same nodes, sampled.
    let curv = 0;
    let north = 0;
    let ny = 0;
    for (let k = 0; k < 4; k++) {
      const nx = gx + (k & 1);
      const nz = gz + (k >> 1);
      const wgt = (k & 1 ? tx : 1 - tx) * (k >> 1 ? tz : 1 - tz);
      if (wgt <= 0) continue;
      const h = (di: number, dj: number) => this.groundH((nx + di) * S, (nz + dj) * S);
      const node = shapeNode(h(0, 0), h(-1, 0), h(1, 0), h(0, -1), h(0, 1), h(-2, 0), h(2, 0), h(0, -2), h(0, 2));
      curv += node.curv * wgt;
      north += node.north * wgt;
      ny += node.ny * wgt;
    }
    out.curv = curv;
    out.north = north;
    out.ny = ny;
    return out;
  }

  /** Ground height for the shape lattice: the real ground where the road has it, else the field. */
  private groundH(x: number, z: number): number {
    const d = this.field.demAt(x, z);
    return d.w >= 0.999 ? d.h : this.field.heightAt(x, z);
  }

  /** Builds the shape lattice (SHAPE_STEP, world-aligned) over a chunk and one node around it. */
  private prepareShape(x0: number, z0: number, size: number): void {
    const S = SHAPE_STEP;
    const gx0 = Math.floor(x0 / S) - 1;
    const gz0 = Math.floor(z0 / S) - 1;
    const gx1 = Math.ceil((x0 + size) / S) + 1;
    const gz1 = Math.ceil((z0 + size) / S) + 1;
    const W = gx1 - gx0 + 1;
    const H = gz1 - gz0 + 1;
    // Heights with two more nodes around for the wide curvature.
    const HW = W + 4;
    const hh = new Float32Array(HW * (H + 4));
    for (let j = 0; j < H + 4; j++) for (let i = 0; i < HW; i++) hh[j * HW + i] = this.groundH((gx0 - 2 + i) * S, (gz0 - 2 + j) * S);
    const curv = new Float32Array(W * H);
    const north = new Float32Array(W * H);
    const nyA = new Float32Array(W * H);
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const o = (j + 2) * HW + (i + 2);
        const node = shapeNode(hh[o], hh[o - 1], hh[o + 1], hh[o - HW], hh[o + HW], hh[o - 2], hh[o + 2], hh[o - 2 * HW], hh[o + 2 * HW]);
        curv[j * W + i] = node.curv;
        north[j * W + i] = node.north;
        nyA[j * W + i] = node.ny;
      }
    }
    this.lattice = { gx0, gz0, gx1, gz1, curv, north, ny: nyA };
  }

  /** Lake shore sand and seabed, and the worn verge beside the asphalt. Same for both looks. */
  private waterAndVerge(col: RGB, pal: Palette, cx: number, cy: number, cz: number): void {
    const sc = this.field.scenery;
    if (sc.waterLevel !== null) {
      if (cy < sc.waterLevel + 3) mix(col, pal.sand, smoothstep(sc.waterLevel + 3, sc.waterLevel + 0.5, cy), col);
      if (cy < sc.waterLevel - 1.5) mix(col, pal.seabed, smoothstep(sc.waterLevel - 1.5, sc.waterLevel - 6, cy), col);
    }
    const d = this.field.roadDistance(cx, cz);
    // The hillside over a tunnel or on a gallery's roof is not the road's verge.
    if (d < ROAD_HALF_WIDTH + 3.5 && !(cy > this.field.roofedRoad(cx, cz) + 3)) {
      // Not between the legs of a hairpin. There the bank rises or falls within a few
      // metres of the asphalt, and the tan, blended across flat-shaded faces several metres
      // wide, read as a see-through road with the hillside under it (Vršič, Nov 2026). The
      // road's own gravel strip still edges it. Fades with the bank, so a bend has no seam.
      // On a narrow lane or a bike path the grass comes right up to the road.
      const near = smoothstep(ROAD_HALF_WIDTH + 3.5, ROAD_HALF_WIDTH + 1, d) * (sc.lane || this.field.besidePath(cx, cz) ? 0 : 0.8) * (1 - this.field.hairpinWeight(cx, cz));
      if (sc.screeLine != null && cy > sc.screeLine + 15) mix(col, GRAVEL, near * 0.35, col);
      else mix(col, pal.verge, near, col);
    }
  }

  build(req: ChunkRequest): ChunkResult {
    const { x0, z0, size, segs } = req;
    const field = this.field;
    // Memory: the field's bank-search caches would otherwise grow with every chunk this worker builds.
    field.trimCaches();
    const step = size / segs;
    this.prepareShape(x0, z0, size);
    const W = segs + 3; // includes a one-vertex border for curvature
    // Full precision: a plain cell's edge and a finer neighbour's seam interpolate the same corner
    // heights, and stored as 32-bit floats here they came out a hair apart (a slit).
    const H = new Float64Array(W * W);
    let minY = Infinity;
    let maxY = -Infinity;
    for (let j = 0; j < W; j++) {
      for (let i = 0; i < W; i++) {
        const h = field.heightAt(x0 + (i - 1) * step, z0 + (j - 1) * step);
        H[j * W + i] = h;
        if (i > 0 && j > 0 && i < W - 1 && j < W - 1) {
          minY = Math.min(minY, h);
          maxY = Math.max(maxY, h);
        }
      }
    }
    const hAt = (i: number, j: number) => H[(j + 1) * W + (i + 1)];
    // Concavity-based ambient occlusion per vertex
    const ao = (i: number, j: number) => {
      const c = hAt(i, j);
      const lap = (hAt(i - 1, j) + hAt(i + 1, j) + hAt(i, j - 1) + hAt(i, j + 1)) / 4 - c;
      return clamp(1 - (lap / step) * 1.6, 0.62, 1.08);
    };

    // Hairpin banks refine the grid, so the buffers grow instead of being counted up front.
    // Perf: typed buffers that double when full (a near chunk on a hairpin road is ~180k triangles;
    // number[] pushes and a per-triangle array were a measurable part of its build).
    let cap = Math.max(4096, segs * segs * 2 * 9 * 2);
    let positions = new Float32Array(cap);
    let normals = new Float32Array(cap);
    let colors = new Float32Array(cap);
    let len = 0;
    const grow = (a: Float32Array, n: number) => {
      const b = new Float32Array(n);
      b.set(a);
      return b;
    };

    // Positions are chunk-local; colour is decided in world space (land cover, road distance,
    // noise). Passing the local centre read every chunk's cover from the 512 m square at the
    // origin, which is why mapped rock and scree came out green.
    const faceColor = (cx: number, cy: number, cz: number, ny: number, aoV: number, jitter: number): RGB =>
      this.faceColor(cx + x0, cy, cz + z0, ny, aoV, jitter);

    // A tunnel's mouth: the ground there would be a curtain from the road up to the mountain
    // over the bore. Only chunks near a portal look; the portal wall frames the hole.
    const portals = field.portals;
    let mouth = false;
    for (let k = 0; k < portals.length; k += 2) {
      if (portals[k] > x0 - 24 && portals[k] < x0 + size + 24 && portals[k + 1] > z0 - 24 && portals[k + 1] < z0 + size + 24) mouth = true;
    }
    // An avalanche gallery: the slope behind its wall rises to the roof, and a ground triangle
    // with one corner inside would cut through the wall. Only chunks near a gallery look.
    const gallery = field.galleryNear(x0, z0, size);
    const inGallery = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number): boolean => {
      const top = Math.max(ay, by, cy);
      for (let k = 0; k < 3; k++) {
        const x = (k === 0 ? ax : k === 1 ? bx : cx) + x0;
        const z = (k === 0 ? az : k === 1 ? bz : cz) + z0;
        const road = field.underGallery(x, z);
        if (road === road && top > road + 1) return true;
      }
      return false;
    };
    // Clip a triangle to y >= top (`up` -1: to y <= top) and push what is left (0, 1 or 2 triangles, same winding).
    let clipping = false;
    const poly: number[] = [];
    const clipAbove = (
      ax: number, ay: number, az: number,
      bx: number, by: number, bz: number,
      cx: number, cy: number, cz: number,
      top: number, aoV: number, jitter: number,
      col: RGB | null = null, up = 1,
    ) => {
      poly.length = 0;
      const vs = [ax, ay, az, bx, by, bz, cx, cy, cz];
      for (let k = 0; k < 3; k++) {
        const p = k * 3, q = ((k + 1) % 3) * 3;
        const pIn = (vs[p + 1] - top) * up >= 0, qIn = (vs[q + 1] - top) * up >= 0;
        if (pIn) poly.push(vs[p], vs[p + 1], vs[p + 2]);
        if (pIn !== qIn) {
          const t = (top - vs[p + 1]) / (vs[q + 1] - vs[p + 1]);
          poly.push(vs[p] + (vs[q] - vs[p]) * t, top, vs[p + 2] + (vs[q + 2] - vs[p + 2]) * t);
        }
      }
      if (poly.length < 9) return;
      clipping = true;
      for (let k = 3; k + 5 < poly.length; k += 3) {
        pushTri(poly[0], poly[1], poly[2], poly[k], poly[k + 1], poly[k + 2], poly[k + 3], poly[k + 4], poly[k + 5], aoV, jitter, col);
      }
      clipping = false;
    };
    const pushTri = (
      ax: number, ay: number, az: number,
      bx: number, by: number, bz: number,
      cx: number, cy: number, cz: number,
      aoV: number, jitter: number,
      col: RGB | null = null,
    ) => {
      // A piece of a split triangle (col set) was tested as the whole triangle.
      if (col === null && gallery && inGallery(ax, ay, az, bx, by, bz, cx, cy, cz)) return;
      if (mouth && !clipping) {
        let road = field.mouthRoad((ax + bx + cx) / 3 + x0, (az + bz + cz) / 3 + z0);
        if (road !== road) road = field.mouthRoad(ax + x0, az + z0);
        if (road !== road) road = field.mouthRoad(bx + x0, bz + z0);
        if (road !== road) road = field.mouthRoad(cx + x0, cz + z0);
        if (road === road) {
          // A triangle at a tunnel's mouth would cut across the bore: keep only its part above
          // the portal wall's top, so the rock face over the portal has no hole in it.
          clipAbove(ax, ay, az, bx, by, bz, cx, cy, cz, road + MOUTH_TOP, aoV, jitter, col);
          // Where a bridge ends at the portal the same triangles are the gorge's side: that part stays, under the deck.
          if (field.mouthOverGorge(ax + x0, az + z0)) clipAbove(ax, ay, az, bx, by, bz, cx, cy, cz, road - MOUTH_SILL, aoV, jitter, col, -1);
          return;
        }
      }
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      const c = col ?? faceColor((ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3, ny, aoV, jitter);
      if (len + 9 > cap) {
        cap *= 2;
        positions = grow(positions, cap);
        normals = grow(normals, cap);
        colors = grow(colors, cap);
      }
      const o = len;
      positions[o] = ax; positions[o + 1] = ay; positions[o + 2] = az;
      positions[o + 3] = bx; positions[o + 4] = by; positions[o + 5] = bz;
      positions[o + 6] = cx; positions[o + 7] = cy; positions[o + 8] = cz;
      for (let k = 0; k < 9; k += 3) {
        normals[o + k] = nx; normals[o + k + 1] = ny; normals[o + k + 2] = nz;
        colors[o + k] = c[0]; colors[o + k + 1] = c[1]; colors[o + k + 2] = c[2];
      }
      len += 9;
      if (ay < minY) minY = ay;
      if (by < minY) minY = by;
      if (cy < minY) minY = cy;
      if (ay > maxY) maxY = ay;
      if (by > maxY) maxY = by;
      if (cy > maxY) maxY = cy;
    };

    // Where a finer grid meets this cell, its edge gets the finer grid's points, on this cell's
    // own straight edge. Without them each extra point of the finer side is a T-junction: a slit
    // between the two meshes, a few millimetres to 8 cm wide, that showed as a dotted line of sky
    // and skirt along every refined patch (Dec 2026). With them both sides share every vertex.
    // The heights come from the edge's low end (smaller x or z) with the same arithmetic as
    // stitchEdge's coarse side, so the two meet bit for bit. Same plane, so the ground's shape,
    // and the props that sit on it (TerrainField.groundMesh), do not change.
    const ring: number[] = [];
    const ringCol: RGB = [0, 0, 0];
    // Points strictly inside the edge p -> q split in `m` equal parts, in that order.
    const edgePoints = (px: number, py: number, pz: number, qx: number, qy: number, qz: number, m: number) => {
      if (m <= 1) return;
      const up = px < qx || pz < qz;
      const lx = up ? px : qx, ly = up ? py : qy, lz = up ? pz : qz;
      const hx = up ? qx : px, hy = up ? qy : py, hz = up ? qz : pz;
      for (let k = 1; k < m; k++) {
        const t = (up ? k : m - k) / m;
        ring.push(lx + (hx - lx) * t, ly * (1 - t) + hy * t, lz + (hz - lz) * t);
      }
    };
    // A ground triangle whose edges may carry a finer neighbour's points (`mAB`, `mBC`, `mCA` parts
    // per edge, 1 = none): split into a fan round its centre, one colour for the whole triangle.
    const fanTri = (
      ax: number, ay: number, az: number,
      bx: number, by: number, bz: number,
      cx: number, cy: number, cz: number,
      mAB: number, mBC: number, mCA: number,
      aoV: number, jitter: number,
    ) => {
      if (mAB <= 1 && mBC <= 1 && mCA <= 1) {
        pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, aoV, jitter);
        return;
      }
      if (gallery && inGallery(ax, ay, az, bx, by, bz, cx, cy, cz)) return;
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nyRaw = uz * vx - ux * vz;
      const ny = nyRaw / (Math.hypot(uy * vz - uz * vy, nyRaw, ux * vy - uy * vx) || 1);
      const c = faceColor((ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3, ny, aoV, jitter);
      ringCol[0] = c[0]; ringCol[1] = c[1]; ringCol[2] = c[2];
      ring.length = 0;
      // Only one edge split (the usual case): fan from the corner across from it, no centre point
      // and two triangles fewer. Each piece keeps the triangle's winding.
      const one = (mAB > 1 ? 1 : 0) + (mBC > 1 ? 1 : 0) + (mCA > 1 ? 1 : 0) === 1;
      if (one) {
        let px = ax, py = ay, pz = az, qx = bx, qy = by, qz = bz, ox = cx, oy = cy, oz = cz, m = mAB;
        if (mBC > 1) { px = bx; py = by; pz = bz; qx = cx; qy = cy; qz = cz; ox = ax; oy = ay; oz = az; m = mBC; }
        else if (mCA > 1) { px = cx; py = cy; pz = cz; qx = ax; qy = ay; qz = az; ox = bx; oy = by; oz = bz; m = mCA; }
        ring.push(px, py, pz);
        edgePoints(px, py, pz, qx, qy, qz, m);
        ring.push(qx, qy, qz);
        for (let k = 0; k + 5 < ring.length; k += 3) {
          pushTri(ring[k], ring[k + 1], ring[k + 2], ring[k + 3], ring[k + 4], ring[k + 5], ox, oy, oz, aoV, jitter, ringCol);
        }
        return;
      }
      ring.push(ax, ay, az);
      edgePoints(ax, ay, az, bx, by, bz, mAB);
      ring.push(bx, by, bz);
      edgePoints(bx, by, bz, cx, cy, cz, mBC);
      ring.push(cx, cy, cz);
      edgePoints(cx, cy, cz, ax, ay, az, mCA);
      const gx = (ax + bx + cx) / 3, gy = (ay + by + cy) / 3, gz = (az + bz + cz) / 3;
      // pushTri (and its clipping at a tunnel mouth) never touches `ring` or `ringCol`.
      const n = ring.length;
      for (let k = 0; k < n; k += 3) {
        const k2 = (k + 3) % n;
        pushTri(gx, gy, gz, ring[k], ring[k + 1], ring[k + 2], ring[k2], ring[k2 + 1], ring[k2 + 2], aoV, jitter, ringCol);
      }
    };

    // One ground square (chunk-local corner lx, lz, side q), split on the same diagonal as
    // TerrainField.groundMesh so props sit on the face the rider sees. mS/mN/mW/mE: parts a finer
    // neighbour splits the south (z = lz), north, west (x = lx) and east edge into.
    const quad = (
      lx: number, lz: number, q: number, gx: number, gz: number,
      h00: number, h10: number, h01: number, h11: number,
      aoA: number, aoB: number, jA: number, jB: number,
      mS: number, mN: number, mW: number, mE: number,
    ) => {
      if (crossSplit(gx, gz, h00, h10, h01, h11)) {
        fanTri(lx, h00, lz, lx, h01, lz + q, lx + q, h10, lz, mW, 1, mS, aoA, jA);
        fanTri(lx + q, h10, lz, lx, h01, lz + q, lx + q, h11, lz + q, 1, mN, mE, aoB, jB);
      } else {
        fanTri(lx, h00, lz, lx, h01, lz + q, lx + q, h11, lz + q, mW, mN, 1, aoA, jA);
        fanTri(lx, h00, lz, lx + q, h11, lz + q, lx + q, h10, lz, 1, mE, mS, aoB, jB);
      }
    };

    // The fine bank grid meets a coarser cell along a shared edge. The coarse
    // side is the straight line between the corners; the fine side follows the
    // slope. A ribbon between the two edges closes it. It is not a wall dropped
    // below the ground: that reads as the zigzag cliff. Only the finer cell emits
    // it, so both chunks agree. Every segment where the two differ at all gets
    // one: the coarse cell carries the same points (`quad`), so no slit is left.
    const stitchEdge = (ax: number, az: number, bx: number, bz: number, fine: number, coarse: number) => {
      const at = (t: number) => field.heightAt(ax + (bx - ax) * t, az + (bz - az) * t);
      const coarseH: number[] = [];
      for (let k = 0; k <= coarse; k++) coarseH.push(at(k / coarse));
      // Perf: the fine side's heights once (they were sampled twice, for the test and the ribbon).
      const fineH = new Float64Array(fine + 1);
      for (let k = 0; k <= fine; k++) fineH[k] = at(k / fine);
      const coarseAt = (k: number) => {
        const u = (k / fine) * coarse;
        const i = Math.min(coarse - 1, Math.floor(u + 1e-9));
        const f = u - i;
        return coarseH[i] * (1 - f) + coarseH[Math.min(coarse, i + 1)] * f;
      };
      for (let k = 0; k < fine; k++) {
        const y0 = fineH[k];
        const y1 = fineH[k + 1];
        const c0 = coarseAt(k);
        const c1 = coarseAt(k + 1);
        // Equal once stored as 32-bit floats: the two meshes share that point, and the ribbon's
        // triangle on that end would have no area.
        const same0 = Math.fround(y0) === Math.fround(c0);
        const same1 = Math.fround(y1) === Math.fround(c1);
        if (same0 && same1) continue;
        const t0 = k / fine;
        const t1 = (k + 1) / fine;
        const xA = ax + (bx - ax) * t0;
        const zA = az + (bz - az) * t0;
        const xB = ax + (bx - ax) * t1;
        const zB = az + (bz - az) * t1;
        if (!same0) pushTri(xA - x0, y0, zA - z0, xB - x0, y1, zB - z0, xA - x0, c0, zA - z0, 0.92, 0.35);
        if (!same1) pushTri(xB - x0, y1, zB - z0, xB - x0, c1, zB - z0, xA - x0, c0, zA - z0, 0.92, 0.35);
      }
    };

    // Grid level of every cell and of the ring of cells round the chunk: how many parts each
    // edge is split into (1 for a plain cell). Read by a cell and by its four neighbours.
    const LW = segs + 2;
    const level = new Int32Array(LW * LW);
    for (let j = -1; j <= segs; j++) {
      for (let i = -1; i <= segs; i++) {
        const sub = field.meshStep(x0 + i * step, z0 + j * step, step);
        level[(j + 1) * LW + (i + 1)] = sub < step - 1e-3 ? Math.max(1, Math.round(step / sub)) : 1;
      }
    }
    const lv = (i: number, j: number) => level[(j + 1) * LW + (i + 1)];

    let sub_h = new Float64Array(0);
    // Positions are chunk-local (relative to x0/z0) to keep float precision.
    for (let j = 0; j < segs; j++) {
      for (let i = 0; i < segs; i++) {
        const wx = x0 + i * step;
        const wz = z0 + j * step;
        const n = lv(i, j);
        const nS = lv(i, j - 1), nN = lv(i, j + 1), nW = lv(i - 1, j), nE = lv(i + 1, j);
        if (n > 1) {
          const q = step / n;
          // Perf: each corner of the refined cell is sampled once and shared by the quads around it
          // (heightAt is ~20 us on a real road; four calls per quad was most of a near chunk's build).
          const m = n + 1;
          if (sub_h.length < m * m) sub_h = new Float64Array(m * m);
          for (let jj = 0; jj <= n; jj++) for (let ii = 0; ii <= n; ii++) sub_h[jj * m + ii] = field.heightAt(wx + ii * q, wz + jj * q);
          // A finer neighbour splits each of this cell's small edges on that side.
          const mS = nS > n ? Math.round(nS / n) : 1;
          const mN = nN > n ? Math.round(nN / n) : 1;
          const mW = nW > n ? Math.round(nW / n) : 1;
          const mE = nE > n ? Math.round(nE / n) : 1;
          for (let jj = 0; jj < n; jj++) {
            for (let ii = 0; ii < n; ii++) {
              const o = jj * m + ii;
              const sx = wx + ii * q;
              const sz = wz + jj * q;
              const gx = Math.floor(sx / q);
              const gz = Math.floor(sz / q);
              quad(
                sx - x0, sz - z0, q, gx, gz,
                sub_h[o], sub_h[o + 1], sub_h[o + m], sub_h[o + m + 1],
                0.92, 0.92, hash2(gx, gz * 2), hash2(gx, gz * 2 + 1),
                jj === 0 ? mS : 1, jj === n - 1 ? mN : 1, ii === 0 ? mW : 1, ii === n - 1 ? mE : 1,
              );
            }
          }
          // This cell is the finer one: it closes the step to a coarser neighbour.
          if (nS < n) stitchEdge(wx, wz, wx + step, wz, n, nS);
          if (nN < n) stitchEdge(wx, wz + step, wx + step, wz + step, n, nN);
          if (nW < n) stitchEdge(wx, wz, wx, wz + step, n, nW);
          if (nE < n) stitchEdge(wx + step, wz, wx + step, wz + step, n, nE);
          continue;
        }
        const xa = i * step;
        const za = j * step;
        const h00 = hAt(i, j), h10 = hAt(i + 1, j), h01 = hAt(i, j + 1), h11 = hAt(i + 1, j + 1);
        const a00 = ao(i, j), a10 = ao(i + 1, j), a01 = ao(i, j + 1), a11 = ao(i + 1, j + 1);
        const gx = Math.floor(wx / step);
        const gz = Math.floor(wz / step);
        const split = crossSplit(gx, gz, h00, h10, h01, h11);
        quad(
          xa, za, step, gx, gz, h00, h10, h01, h11,
          split ? (a00 + a01 + a10) / 3 : (a00 + a01 + a11) / 3,
          split ? (a10 + a01 + a11) / 3 : (a00 + a11 + a10) / 3,
          hash2(gx, gz * 2), hash2(gx, gz * 2 + 1),
          nS, nN, nW, nE,
        );
      }
    }

    // Skirts hide cracks between chunks of different resolution.
    const skirt = Math.max(8, step * 1.5);
    // The skirt follows the ground's own edge: where the cell or its neighbour is refined, through
    // the fine points. A straight line between the coarse corners stands above the ground there,
    // across the road where the edge runs from the verge up a steep bank.
    // Over a tunnel or gallery it ends above the roof: a chunk border across the bore hung its
    // skirt inside it, a grey sheet in the rider's way (Passo Valles, 28.62 km).
    const roofs = field.structureNear(x0, z0, size);
    const hang = (ax: number, az: number, ha: number, bx: number, bz: number, hb: number) => {
      let foot = -Infinity;
      if (roofs) {
        const parts = Math.max(1, Math.ceil((Math.abs(bx - ax) + Math.abs(bz - az)) / 2));
        for (let k = 0; k <= parts; k++) {
          const road = field.roofedRoad(ax + ((bx - ax) * k) / parts + x0, az + ((bz - az) * k) / parts + z0);
          if (road === road) foot = Math.max(foot, road + MOUTH_TOP);
        }
      }
      const la = Math.min(ha, Math.max(ha - skirt, foot)), lb = Math.min(hb, Math.max(hb - skirt, foot));
      if (la === ha && lb === hb) return;
      pushTri(ax, ha, az, bx, hb, bz, ax, la, az, 0.8, 0.5);
      pushTri(bx, hb, bz, bx, lb, bz, ax, la, az, 0.8, 0.5);
    };
    /** The border edge from corner a to corner b, of cell (i, j), with (oi, oj) the cell across it. */
    const edge = (ia: number, ja: number, ib: number, jb: number, i: number, j: number, oi: number, oj: number) => {
      const parts = Math.max(lv(i, j), lv(oi, oj));
      let px = ia * step, pz = ja * step, ph: number = hAt(ia, ja);
      for (let p = 1; p <= parts; p++) {
        const x = (ia + ((ib - ia) * p) / parts) * step, z = (ja + ((jb - ja) * p) / parts) * step;
        const h = p === parts ? hAt(ib, jb) : field.heightAt(x0 + x, z0 + z);
        hang(px, pz, ph, x, z, h);
        px = x;
        pz = z;
        ph = h;
      }
    };
    for (let k = 0; k < segs; k++) {
      edge(k + 1, 0, k, 0, k, 0, k, -1);
      edge(k, segs, k + 1, segs, k, segs - 1, k, segs);
      edge(0, k, 0, k + 1, 0, k, -1, k);
      edge(segs, k + 1, segs, k, segs - 1, k, segs, k);
    }

    const props = this.scatterProps(req);
    return {
      id: req.id,
      positions: positions.slice(0, len),
      normals: normals.slice(0, len),
      colors: colors.slice(0, len),
      props,
      propTints: this.groundTints(req, props),
      minY,
      maxY,
    };
  }

  /**
   * The ground colour under each scrub prop, so a bush sits in its own ground's green (a dry yellow
   * one on high grass, a dark one in the wood) instead of one dark green everywhere. Sampled flat,
   * without the facet jitter and concavity shade; terrain.ts blends it into the instance tint.
   */
  private groundTints(req: ChunkRequest, props: Float32Array): Float32Array {
    const n = props.length / 6;
    const out = new Float32Array(n * 3);
    const kind = this.lastKind;
    for (let i = 0; i < n; i++) {
      if (props[i * 6 + 5] !== PROP_SCRUB) continue;
      const x = req.x0 + props[i * 6];
      const z = req.z0 + props[i * 6 + 2];
      // A road that matches bushes to the ground colours them by the slope they stand on.
      const slope = this.field.scenery.bushTint === undefined ? 0 : this.field.groundMesh(x, z, req.size / req.segs).slope;
      const c = this.faceColor(x, props[i * 6 + 1], z, 1 / Math.hypot(1, slope), 1, 0.5);
      out[i * 3] = c[0];
      out[i * 3 + 1] = c[1];
      out[i * 3 + 2] = c[2];
    }
    this.lastKind = kind;
    return out;
  }

  private scatterProps(req: ChunkRequest): Float32Array {
    const sp = req.treeSpacing;
    if (!(sp > 0)) return new Float32Array(0);
    const field = this.field;
    const sc = field.scenery;
    const n = this.noise;
    const out: number[] = [];
    const gx0 = Math.ceil(req.x0 / sp);
    const gz0 = Math.ceil(req.z0 / sp);
    const gx1 = Math.floor((req.x0 + req.size) / sp);
    const gz1 = Math.floor((req.z0 + req.size) / sp);
    for (let gz = gz0; gz < gz1; gz++) {
      for (let gx = gx0; gx < gx1; gx++) {
        const r1 = hash2(gx * 7 + 3, gz * 13 + 1);
        const r2 = hash2(gx * 11 + 5, gz * 3 + 7);
        const r3 = hash2(gx * 5 + 9, gz * 17 + 2);
        const x = (gx + r1 * 0.9) * sp;
        const z = (gz + r2 * 0.9) * sp;
        const d = field.roadDistance(x, z);
        if (d < ROAD_HALF_WIDTH + 5) continue;
        if (field.onLake(x, z) && field.heightAt(x, z) < (sc.waterLevel ?? 0) + 2.4) continue;
        if (field.blocksProp(x, z) || field.cleared(x, z)) continue;
        if (d < ROAD_HALF_WIDTH + 24) {
          const near = field.nearestRoad(x, z);
          if (near && field.isTown(near.i)) continue;
        }
        const hx = field.heightAt(x + 3, z);
        const hz = field.heightAt(x, z + 3);
        const h = field.heightAt(x, z);
        const slope = Math.hypot(hx - h, hz - h) / 3;
        // Sit on the triangle the rider sees. The raw sample can be several
        // metres above that face on a climb, which leaves the prop in the air.
        const ground = field.groundMesh(x, z, req.size / req.segs);
        const sink = Math.min(ground.slope, 1.5) * 0.35;
        if (sc.waterLevel !== null && ground.y < sc.waterLevel + 2) continue;
        const treeline = sc.treeline + n.noise(x / 700, z / 700) * 120;
        const cls = field.hasCover ? field.coverAt(x, z) : 0;
        if (cls !== 0 && (sc.biome ?? 'alpine') !== 'desert') {
          this.coverProp(out, req, cls, x, z, d, h, treeline, ground, r1, r2, r3, hash2(gx, gz));
          continue;
        }
        const forestN = n.fbm(x / 850, z / 850, 2) * 0.5 + 0.5;
        const cover = field.groundCover(x, z, h);
        let density = smoothstep(1 - sc.forestDensity * 1.25, 1.1 - sc.forestDensity, forestN);
        if (cover === 'wood') density = Math.max(density, 0.9);
        const altFade = cover === 'pasture' ? 0 : 1 - smoothstep(treeline - 200, treeline + 30, h);
        const biome = sc.biome ?? 'alpine';
        const lx = x - req.x0;
        const lz = z - req.z0;
        if (biome === 'desert') {
          if (slope < 0.55 && r3 < 0.03) {
            out.push(lx, ground.y - 0.15 - sink, lz, (0.55 + r1 * 0.4) * Math.min(req.treeScale, 1.1), r1 * Math.PI * 2, r2 > 0.78 ? 1 : 0);
          } else if (req.propDetail === 0 && (r3 > 0.94 || (slope > 0.22 && r3 > 0.72)) && d > boulderClear(0.55 + r2 * 1.5)) {
            out.push(lx, ground.y - 0.35 - sink, lz, 0.55 + r2 * 1.5, r1 * Math.PI * 2, 2);
          }
          continue;
        }
        const keep = (density * 0.85 + (biome === 'moor' ? 0.03 : 0.07)) * altFade * (1 - smoothstep(0.6, 1.0, slope)) * (biome === 'moor' ? 0.55 : 1);
        if (r3 < keep) {
          const broadleaf = sc.broadleaf ? true : biome === 'spruce' ? false : biome === 'moor' ? n.noise(x / 300 + 40, z / 300) > 0.72 : h < 1100 && n.noise(x / 300 + 40, z / 300) > 0.15;
          let scale = (0.75 + hash2(gx, gz) * 0.6) * req.treeScale * (altFade < 0.5 ? 0.8 : 1);
          if (biome === 'moor' && !broadleaf) scale *= 0.45;
          out.push(lx, ground.y - 0.3 - sink, lz, scale, r1 * Math.PI * 2, broadleaf ? 1 : 0);
        } else if (req.propDetail === 0 && r3 > (sc.screeLine != null && h > sc.screeLine ? 0.96 : 0.985) - slope * 0.05 && d > boulderClear(0.6 + r2 * 1.4)) {
          out.push(lx, ground.y - 0.4 - sink, lz, 0.6 + r2 * 1.4, r1 * Math.PI * 2, 2);
        }
      }
    }
    if (field.hasCover && (sc.biome ?? 'alpine') !== 'desert' && sc.cliffProps !== false) this.cliffs(out, req);
    this.setBushes(out, req);
    this.setTrees(out, req);
    return new Float32Array(out);
  }

  /** The few bushes set by hand (SceneryDef.fixes.bushes), a little way back from the verge. */
  private setBushes(out: number[], req: ChunkRequest): void {
    const field = this.field;
    for (const q of field.scenery.fixes?.bushes ?? []) {
      for (let k = 0; k < q.count; k++) {
        const r1 = hash2(k * 7 + 1, Math.round(q.from)), r2 = hash2(k * 13 + 5, Math.round(q.from));
        const i = Math.round((q.from + ((k + 0.2 + r1 * 0.6) / q.count) * (q.to - q.from)) / ROUTE_DS);
        const a = field.roadPoint(i - 1), p = field.roadPoint(i), b = field.roadPoint(i + 1);
        const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const lat = q.side * (ROAD_HALF_WIDTH + 2.5 + r2 * 4);
        const x = p.x - ((b.z - a.z) / l) * lat;
        const z = p.z + ((b.x - a.x) / l) * lat;
        if (x < req.x0 || x >= req.x0 + req.size || z < req.z0 || z >= req.z0 + req.size) continue;
        if (field.roadDistance(x, z) < ROAD_HALF_WIDTH + 2) continue;
        const ground = field.groundMesh(x, z, req.size / req.segs);
        out.push(x - req.x0, ground.y - 0.15, z - req.z0, (0.8 + r1 * 0.7) * req.treeScale, r2 * Math.PI * 2, PROP_SCRUB);
      }
    }
  }

  /** Scattered trees and bushes set by hand (SceneryDef.fixes.trees), where nothing else stands. */
  private setTrees(out: number[], req: ChunkRequest): void {
    const field = this.field;
    for (const q of field.scenery.fixes?.trees ?? []) {
      const all = q.count + q.bushes;
      for (let k = 0; k < all; k++) {
        const r1 = hash2(k * 7 + 3, Math.round(q.from) + 11), r2 = hash2(k * 13 + 1, Math.round(q.from) + 5), r3 = hash2(k * 5 + 9, Math.round(q.from) + 23);
        const i = Math.round((q.from + r1 * (q.to - q.from)) / ROUTE_DS);
        const a = field.roadPoint(i - 1), p = field.roadPoint(i), b = field.roadPoint(i + 1);
        const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const lat = q.side * (q.near + r2 * (q.far - q.near));
        const x = p.x - ((b.z - a.z) / l) * lat;
        const z = p.z + ((b.x - a.x) / l) * lat;
        if (x < req.x0 || x >= req.x0 + req.size || z < req.z0 || z >= req.z0 + req.size) continue;
        if (field.roadDistance(x, z) < q.near - 0.5 || field.blocksProp(x, z) || field.cleared(x, z) || field.onLake(x, z)) continue;
        const ground = field.groundMesh(x, z, req.size / req.segs);
        const bush = k >= q.count;
        const scale = (bush ? 0.8 + r3 * 0.8 : 0.65 + r3 * 0.55) * req.treeScale;
        out.push(x - req.x0, ground.y - (bush ? 0.15 : 0.35) - Math.min(ground.slope, 1.5) * 0.3, z - req.z0, scale, r3 * 40, bush ? PROP_SCRUB : hash2(k, 3) < q.broadleaf ? 1 : 0);
      }
    }
  }

  /**
   * Trees, shrubs and boulders from the land-cover map. Forest keeps its trees
   * on steep ground up to about 45° (real alpine woods grow on 30-40° slopes;
   * the generated look thinned them from about 31°, which left bare grey
   * faces). Meadow gets the odd lone tree below the treeline, scrub low bushes,
   * and boulders lie only on rock, scree and cliff, and at the foot of a cliff.
   * Glacier, water and built-up ground stay empty. The steepness here is the
   * DEM's over 25 m, so a road bank does not thin a wood.
   */
  private scrubPts: number[] | null = null;

  private coverProp(
    out: number[], req: ChunkRequest, cls: number, x: number, z: number, d: number, h: number, treeline: number,
    ground: { y: number; slope: number }, r1: number, r2: number, r3: number, rs: number,
  ): void {
    const field = this.field;
    const sc = field.scenery;
    const lx = x - req.x0;
    const lz = z - req.z0;
    const dn = field.demNormalY(x, z);
    // Rise over run of the real slope; without a DEM, the face under the prop.
    const tan = dn.w > 0.5 ? Math.sqrt(Math.max(0, 1 - dn.ny * dn.ny)) / dn.ny : ground.slope;
    const sink = Math.min(ground.slope, 1.5) * 0.35;
    const biome = sc.biome ?? 'alpine';
    const broadleafAt = () =>
      sc.broadleaf ? true : biome === 'spruce' ? false : biome === 'moor' ? this.noise.noise(x / 300 + 40, z / 300) > 0.72 : h < (sc.broadleafBelow ?? 1100) && this.noise.noise(x / 300 + 40, z / 300) > 0.15;
    const tree = (keep: number) => {
      if (r3 >= keep) return false;
      // A bushy stretch: four trees in five are a low shrub instead, and more shrubs beside them.
      if (sc.scrubSpans && this.scrubby(x, z) && r2 < 0.88) {
        out.push(lx, ground.y - 0.15 - sink * 0.5, lz, (0.9 + r2 * 0.8) * req.treeScale, r1 * Math.PI * 2, PROP_SCRUB);
        return true;
      }
      const broadleaf = broadleafAt();
      // Trees shrink in the last 200 m below the treeline, as they do up there.
      const high = h > treeline - 200;
      let scale = (0.75 + rs * 0.6) * req.treeScale * (high ? 0.8 : 1);
      if (biome === 'moor' && !broadleaf) scale *= 0.45;
      out.push(lx, ground.y - 0.3 - sink, lz, scale, r1 * Math.PI * 2, broadleaf ? 1 : 0);
      return true;
    };
    // Ventoux above its screeLine: the odd dwarf pine on bare stone, not a band of scrub.
    const bareTop = sc.screeLine != null ? 1 - 0.7 * smoothstep(sc.screeLine, sc.screeLine + 150, h) : 1;
    if (cls === LandCover.forest) {
      // Above the road's real treeline (noisy by +-120 m) WorldCover's "tree cover" is krummholz:
      // dwarf pine and green alder, not tall conifers. Galibier's above 2,000 m, the Stelvio's
      // above 2,100 m grew full spruces before.
      if (h > treeline) {
        if (r3 < 0.45 * bareTop * (1 - smoothstep(1.0, 1.4, tan))) out.push(lx, ground.y - 0.15 - sink * 0.5, lz, (0.8 + r2 * 0.6) * req.treeScale, r1 * Math.PI * 2, PROP_SCRUB);
        return;
      }
      tree((0.9 * 0.85 + 0.07) * (1 - smoothstep(0.9, 1.1, tan)));
      return;
    }
    if (cls === LandCover.meadow) {
      if (sc.scrubSpans && r3 < 0.3 && this.scrubby(x, z)) {
        out.push(lx, ground.y - 0.15 - sink * 0.5, lz, (0.7 + r2 * 0.8) * req.treeScale, r1 * Math.PI * 2, PROP_SCRUB);
        return;
      }
      if (h < treeline && tree((sc.openPasture != null && h > sc.openPasture ? 0.004 : 0.03) * (1 - smoothstep(0.7, 1.0, tan)))) return;
      if (req.propDetail === 0 && this.nearCliff(x, z)) this.boulder(out, req, x, z, d, ground, r1, r2, r3, 0.12, 'foot');
      return;
    }
    if (cls === LandCover.scrub) {
      if (r3 < 0.55 * bareTop * (1 - smoothstep(1.0, 1.4, tan))) {
        // A low bush now; the dwarf pine model goes into the PROP_SCRUB slot in terrain.ts.
        const scale = (0.9 + r2 * 0.7) * req.treeScale;
        out.push(lx, ground.y - 0.15 - sink * 0.5, lz, scale, r1 * Math.PI * 2, PROP_SCRUB);
        return;
      }
      if (req.propDetail === 0 && this.nearCliff(x, z)) this.boulder(out, req, x, z, d, ground, r1, r2, r3, 0.12, 'foot');
      return;
    }
    if (req.propDetail !== 0) return;
    if (cls === LandCover.rock) this.boulder(out, req, x, z, d, ground, r1, r2, r3, this.nearCliff(x, z) ? 0.2 : 0.07, 'rock');
    else if (cls === LandCover.scree && sc.cliffProps !== false) {
      // Open scree is rubble: stones, not boulders. Blocks only where a cliff drops them.
      const cliff = this.nearCliff(x, z);
      this.boulder(out, req, x, z, d, ground, r1, r2, r3, cliff ? 0.25 : 0.12, cliff ? 'rock' : 'stone');
      this.screePatch(out, req, x, z, d, ground, r1, r2, r3);
    }
    // On the face itself a few: a boulder does not stay on a wall.
    else if (cls === LandCover.cliff && ground.slope < 1.3) this.boulder(out, req, x, z, d, ground, r1, r2, r3, 0.04, 'rock');
  }

  /** Whether the nearest bit of road, within 300 m, is on one of the scenery's bushy stretches. */
  private scrubby(x: number, z: number): boolean {
    const spans = this.field.scenery.scrubSpans!;
    if (!this.scrubPts) {
      // A road point every 40 m up to the end of the last stretch, and whether it is on one.
      this.scrubPts = [];
      const end = Math.max(...spans.map((q) => q[1]));
      for (let s = 0; s <= end; s += 40) {
        const p = this.field.roadPoint(Math.round(s / ROUTE_DS));
        this.scrubPts.push(p.x, p.z, spans.some(([from, to]) => s >= from && s <= to) ? 1 : 0);
      }
    }
    const pts = this.scrubPts;
    let best = 300 * 300;
    let bushy = 0;
    for (let k = 0; k < pts.length; k += 3) {
      const d2 = (pts[k] - x) ** 2 + (pts[k + 1] - z) ** 2;
      if (d2 < best) {
        best = d2;
        bushy = pts[k + 2];
      }
    }
    return bushy === 1;
  }

  /**
   * A scree patch (Blender scree_patch_*: a dozen flat stones, ~6 m across, 0.4 m tall) on scree
   * only, sparse (5 % of prop points, from the bottom of r3, so it never shares a point with a
   * boulder). The patch is level and the slope is not, so it is sunk until its downhill edge
   * meets the ground: the uphill stones go under, the rest lie on the surface. Off the asphalt by
   * its whole radius.
   */
  private screePatch(
    out: number[], req: ChunkRequest, x: number, z: number, d: number,
    ground: { y: number; slope: number }, r1: number, r2: number, r3: number,
  ): void {
    if (r3 >= 0.05) return;
    const scale = 0.8 + r2 * 0.6;
    if (d < ROAD_HALF_WIDTH + 2 + 3 * scale) return;
    const sink = 0.1 + Math.min(ground.slope, 1.0) * 3 * scale;
    out.push(x - req.x0, ground.y - sink, z - req.z0, scale, r1 * Math.PI * 2, PROP_SCREE);
  }

  /**
   * Cliff faces (Blender cliff_face_*) on OSM cliff lines (class 6) and on the steepest bare rock
   * (class 4 at STEEP_ROCK or more), sampled on their own world grid so they do not depend on the
   * tree spacing: 12.5 m near the rider, 18 m on the coarser near tiles, 25 m on far tiles (bigger
   * faces there). Each face turns its front (+Z) downhill, so its width runs along the contour, which
   * is along the cliff line. Its base sits 1.5 m per unit of scale below the lowest ground under its
   * front and both ends, so no corner floats. The centre stays CLIFF_HALF_WIDTH x scale plus 3 m off
   * the road, so no part of it can reach the asphalt.
   */
  private cliffs(out: number[], req: ChunkRequest): void {
    const f = this.field;
    const step = req.propDetail === 0 ? 12.5 : req.size > 512 ? 25 : 18;
    const big = req.size > 512 ? 1.3 : 1;
    const cell = req.size / req.segs;
    const gx0 = Math.ceil(req.x0 / step), gz0 = Math.ceil(req.z0 / step);
    const gx1 = Math.floor((req.x0 + req.size) / step), gz1 = Math.floor((req.z0 + req.size) / step);
    const e = 10;
    for (let gz = gz0; gz < gz1; gz++) {
      for (let gx = gx0; gx < gx1; gx++) {
        const r1 = hash2(gx * 31 + 7, gz * 17 + 3);
        const r2 = hash2(gx * 13 + 1, gz * 29 + 5);
        const r3 = hash2(gx * 7 + 11, gz * 5 + 13);
        const x = (gx + (r1 - 0.5) * 0.5) * step;
        const z = (gz + (r2 - 0.5) * 0.5) * step;
        const cls = f.coverAt(x, z);
        if (cls !== LandCover.cliff && cls !== LandCover.rock) continue;
        // The real ground's slope (the DEM alone): heightAt adds the invented facets and bumps, which
        // tip a 37° slope past STEEP_ROCK and swing the downhill direction about.
        const gxH = this.demH(x + e, z) - this.demH(x - e, z);
        const gzH = this.demH(x, z + e) - this.demH(x, z - e);
        const tan = Math.hypot(gxH, gzH) / (2 * e);
        // A mapped cliff on ground the DEM sees as nearly flat has no downhill to face.
        if (cls === LandCover.cliff ? tan < 0.25 || r3 > 0.5 : tan < STEEP_ROCK || r3 > 0.3) continue;
        const scale = (0.9 + r3 * 0.8) * big;
        const half = CLIFF_HALF_WIDTH * scale;
        if (f.roadDistance(x, z) < ROAD_HALF_WIDTH + 3 + half) continue;
        if (f.blocksProp(x, z) || f.cleared(x, z)) continue;
        const dx = -gxH / (tan * 2 * e);
        const dz = -gzH / (tan * 2 * e);
        // three.js turns +Z by angle a about Y to (sin a, 0, cos a): atan2(dx, dz) points it downhill.
        const rot = Math.atan2(dx, dz) + (r1 - 0.5) * 0.3;
        let y = f.groundMesh(x, z, cell).y;
        y = Math.min(
          y,
          f.groundMesh(x + dx * 4 * scale, z + dz * 4 * scale, cell).y,
          f.groundMesh(x + dz * half, z - dx * half, cell).y,
          f.groundMesh(x - dz * half, z + dx * half, cell).y,
        );
        out.push(x - req.x0, y - 1.5 * scale, z - req.z0, scale, rot, PROP_CLIFF);
      }
    }
  }

  /** DEM height where the road has real ground there, else the field's height. */
  private demH(x: number, z: number): number {
    const d = this.field.demAt(x, z);
    return d.w > 0.5 ? d.h : this.field.heightAt(x, z);
  }

  /** A cliff node within one fine cell (25 m) of this point, not counting the point's own node. */
  private nearCliff(x: number, z: number): boolean {
    const f = this.field;
    const s = 25;
    return f.coverAt(x + s, z) === LandCover.cliff || f.coverAt(x - s, z) === LandCover.cliff || f.coverAt(x, z + s) === LandCover.cliff || f.coverAt(x, z - s) === LandCover.cliff;
  }

  /**
   * One boulder with probability `chance` (taken from the top of r3, so it
   * never competes with a tree roll). `foot`: at a cliff foot, 2-6 m. `rock`: on
   * bare rock or scree under a cliff, 1.5-4.5 m. `stone`: on open scree, 0.3-1.2 m (scree is rubble; a field
   * of 5 m blocks read wrong on Ventoux's summit). It is sunk by a
   * fraction of its own size that grows with the slope, so the downhill edge
   * does not hang in the air (the model is about 1.4 wide and 0.8 tall per unit
   * of scale). It keeps its whole width off the asphalt.
   */
  private boulder(
    out: number[], req: ChunkRequest, x: number, z: number, d: number,
    ground: { y: number; slope: number }, r1: number, r2: number, r3: number, chance: number, size: 'foot' | 'rock' | 'stone',
  ): void {
    if (r3 <= 1 - chance) return;
    const scale = size === 'foot' ? 0.8 + r2 * 1.8 : size === 'rock' ? 0.6 + r2 * 1.4 : 0.13 + r2 * 0.35;
    if (d < ROAD_HALF_WIDTH + 2 + 1.4 * scale || (scale > 0.5 && d < boulderClear(scale))) return;
    const sink = scale * (0.2 + 0.85 * Math.min(ground.slope, 0.8));
    out.push(x - req.x0, ground.y - sink, z - req.z0, scale, r1 * Math.PI * 2, 2);
  }
}
