import * as THREE from 'three';
import { ROUTE_DS, type Route } from '../routes/route';
import { type CragSpec } from '../routes/types';
import { smoothstep } from '../util/math';
import { keepShared } from './materials';
import { skyLit } from './skyLight';
import { ChunkBuilder, paletteFor } from './terrainChunk';
import { CRAG_STRIDE, ROAD_HALF_WIDTH, type TerrainField } from './terrainField';

/**
 * Rock faces standing right beside the road (SceneryDef.crags). Each is a jagged face of its own
 * mesh, like the retaining walls, and the hillside belongs to it: the ground rises behind the
 * face (TerrainField.setCrags) and the face's top is draped onto it in the ground's colours. `faces`
 * come from the survey and the map (scripts/real-track/crags.mjs); a `gate` is a
 * set place where rock stands on both sides (Sa Calobra's sa Bretxa and the cutting at the pass).
 * A face never stands on another stretch of road, a bridge, a tunnel or in a town.
 */

/** Route samples between two cross-sections (2 m). */
const STEP = 1;
/** Heights of the face's points, as shares of its height (the foot is below the road). */
const LEVELS = [0.1, 0.22, 0.36, 0.5, 0.64, 0.76, 0.88];
/** Where a measured face stands, outward of the asphalt. */
const FACE_GAP = 1.5;
/** Lower than this a face is just a bank: the terrain alone. */
const MIN_FACE = 1.2;
/** A gate reads the ground this far out to tell its uphill side. */
const LOOK = 16;
const DEPTHS = [11, 8, 5.5, 3.5];
/** A `thin` gate: a skin of rock on the bank right under the next leg of a hairpin. */
const THIN = [2, 1.2, 0.8];

/** How far behind the brow the lip reaches into the ground: the top seen from there on is the terrain's own. */
const LIP = 3.5;
const OCHRE = new THREE.Color(0xb08c62);
/** Height of one bed of a face in level beds (`strata`), and how far a bed may stand out over the one under it. */
const BED = 1.25;
const LEDGE = 0.75;
/** A broken face leans back this much per metre of height, its blocks standing up to so many metres in or out. */
const LEAN = 0.42;
const BLOCK = 0.85;
const SAND = new THREE.Color(0xa3947a);
const TUFT = [0x6f7f4c, 0x8a8c52, 0xa89a66, 0x5f7046].map((c) => new THREE.Color(c));

const GREEN_TUFT = [0x55752f, 0x6b8a3a, 0x4a6a34, 0x7c9444].map((c) => new THREE.Color(c));

interface Station {
  i: number;
  h: number;
  gap: number;
  over: number;
  depth: number;
  /** Part of a gate: it starts and stops sharply, as a pinnacle does. */
  gate?: boolean;
  /** Level beds of stone (sandstone), some standing out over others. */
  strata?: boolean;
  /** Rubbly rock leaning back in blocks and ledges. */
  broken?: boolean;
  /** Metres over which each end of the face rises out of the bank, curving back into it. */
  ends?: number;
}

export interface CragPlan {
  /** Runs of cross-sections, each on one side (-1 left of travel, +1 right). */
  runs: { side: -1 | 1; st: Station[] }[];
  /** The faces for the ground to rise behind, CRAG_STRIDE floats per station. */
  ground: Float32Array;
  /** x, z, radius of ground nothing grows on. */
  clearings: number[];
  /** Route samples with a face on that side: [left, right]. No rail there. */
  covered: [Uint8Array, Uint8Array];
}

const hash = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Smooth noise 0..1 along a line. */
const wave = (v: number) => {
  const a = Math.floor(v), f = v - a;
  return hash(a, 5) + (hash(a + 1, 5) - hash(a, 5)) * f * f * (3 - 2 * f);
};

/** How high a face stands at one cross-section (`k` also tells the side). */
const topOf = (s: Station, k: number) => s.h * (1 + (wave(k / 5.1 + 7) - 0.5) * 0.14 + (hash(k, 8) - 0.5) * 0.06);

export function planCrags(route: Route, field: TerrainField, spec: CragSpec, skip: (s: number) => boolean = () => false): CragPlan {
  const n = route.count;
  const ground: number[] = [];
  const plan: CragPlan = { runs: [], ground: new Float32Array(0), clearings: [], covered: [new Uint8Array(n), new Uint8Array(n)] };
  const CELL = 16;
  const hashed = new Map<string, number[]>();
  for (let i = 0; i < n; i++) {
    const k = `${Math.floor(route.x[i] / CELL)},${Math.floor(route.z[i] / CELL)}`;
    const list = hashed.get(k);
    if (list) list.push(i);
    else hashed.set(k, [i]);
  }
  const near = (x: number, z: number, f: (j: number, d: number) => boolean): boolean => {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        for (const j of hashed.get(`${cx + a},${cz + b}`) ?? []) {
          if (f(j, Math.hypot(route.x[j] - x, route.z[j] - z))) return true;
        }
      }
    }
    return false;
  };
  const at = (i: number, lat: number) => ({ x: route.x[i] - route.tz[i] * lat, z: route.z[i] + route.tx[i] * lat });
  /** Whether rock at (x, z), beside sample i, would stand on or over a road. */
  const onRoad = (i: number, x: number, z: number) =>
    near(x, z, (j, d) => d < ROAD_HALF_WIDTH + 0.7 && route.y[j] > route.y[i] - 5);
  // The way down a climb is the same road again: build it once.
  const retraced = (i: number) => near(route.x[i], route.z[i], (j, d) => j < i - 60 && d < 3 && Math.abs(route.y[j] - route.y[i]) < 3);
  const structure = (i: number) => {
    for (let k = -8; k <= 8; k++) if (route.work?.[(i + k + n) % n]) return true;
    return false;
  };
  const dem = (x: number, z: number) => {
    const d = field.demAt(x, z);
    return d.w > 0.5 ? d.h : NaN;
  };
  /** The measured height at metre `m` on `side`, 0 where there is no face. */
  const measured = (m: number, side: number, town = false) => {
    const step = spec.step ?? 5;
    for (const f of spec.faces ?? []) {
      if (f.side !== side || (town && !f.town)) continue;
      const k = (m - f.from) / step;
      if (k < 0 || k > f.h.length - 1) continue;
      const a = Math.floor(k);
      return f.h[a] + (f.h[Math.min(f.h.length - 1, a + 1)] - f.h[a]) * (k - a);
    }
    return 0;
  };

  for (const side of [-1, 1] as const) {
    const all: (Station | null)[] = [];
    for (let i = 0; i < n; i += STEP) {
      const s = i * ROUTE_DS;
      const gate = spec.gates?.find((g) => (!g.side || g.side === side) && s >= g.from && s <= g.to);
      let st: Station | null = null;
      // A stretch set by hand on one side runs on past a bridge (a short one over a stream).
      if (!retraced(i) && (!structure(i) || gate?.side) && (gate || !skip(s) || measured(s, side, true) > 0)) {
        if (gate) {
          const out = at(i, side * (ROAD_HALF_WIDTH + LOOK));
          const rise = dem(out.x, out.z) - dem(route.x[i], route.z[i]);
          // The uphill side stands a little taller, and both are highest in the middle.
          const swell = 0.82 + 0.3 * Math.sin((Math.PI * (s - gate.from)) / (gate.to - gate.from));
          const high = gate.height + ((gate.heightTo ?? gate.height) - gate.height) * ((s - gate.from) / (gate.to - gate.from));
          st = { i, h: high * (rise > 3 ? 1.2 : 0.95) * swell, gap: gate.gap, over: gate.overhang ?? 0, depth: 0, gate: !gate.taper, strata: gate.strata, broken: gate.broken, ends: gate.ends };
        } else {
          const h = measured(s, side);
          if (h >= MIN_FACE) st = { i, h, gap: FACE_GAP, over: 0, depth: 0 };
        }
      }
      if (st) {
        const face = at(i, side * (ROAD_HALF_WIDTH + st.gap));
        // With `cutGround` a face also stands close under the road's next level: a skin over the bank.
        const depth = [...DEPTHS, ...(spec.cutGround ? [2] : []), ...(gate?.thin ? THIN : [])].find((d) => {
          const back = at(i, side * (ROAD_HALF_WIDTH + st!.gap + d));
          const half = at(i, side * (ROAD_HALF_WIDTH + st!.gap + d / 2));
          return !onRoad(i, back.x, back.z) && !onRoad(i, half.x, half.z);
        });
        if (depth === undefined || onRoad(i, face.x, face.z) || field.onLot(face.x, face.z)) st = null;
        else st.depth = depth;
      }
      all.push(st);
    }
    // One missing cross-section does not break a face.
    for (let k = 1; k < all.length - 1; k++) {
      const a = all[k - 1], b = all[k + 1];
      if (!all[k] && a && b) {
        const i = k * STEP;
        const face = at(i, side * (ROAD_HALF_WIDTH + a.gap));
        if (!onRoad(i, face.x, face.z) && !structure(i)) all[k] = { i, h: (a.h + b.h) / 2, gap: (a.gap + b.gap) / 2, over: 0, depth: Math.min(a.depth, b.depth) };
      }
    }
    let run: Station[] = [];
    const flush = () => {
      // Short stubs look like a stray block.
      if (run.length >= 7) {
        const h = run.map((s) => s.h);
        run.forEach((s, k) => {
          s.h = (h[Math.max(0, k - 1)] + h[k] * 2 + h[Math.min(h.length - 1, k + 1)]) / 4;
          const end = Math.min(k, run.length - 1 - k);
          if (s.ends) {
            const t = smoothstep(0, 1, (end * STEP * ROUTE_DS) / s.ends);
            s.h *= 0.04 + 0.96 * t;
            s.gap += (1 - t) * 4;
          } else if (!s.gate) s.h *= [0.25, 0.45, 0.65, 0.8, 0.92][end] ?? 1;
        });
        plan.runs.push({ side, st: run });
        for (const s of run) {
          for (let j = s.i - 1; j <= s.i + STEP; j++) plan.covered[side > 0 ? 1 : 0][(j + n) % n] = 1;
          // Trees keep off the face and its brow; further back they grow on the hillside.
          const brow = at(s.i, side * (ROAD_HALF_WIDTH + s.gap + 2));
          plan.clearings.push(brow.x, brow.z, 3);
          const foot = at(s.i, side * (ROAD_HALF_WIDTH + s.gap));
          ground.push(foot.x, foot.z, -route.tz[s.i] * side, route.tx[s.i] * side, route.y[s.i], route.y[s.i] + topOf(s, s.i + (side > 0 ? 100000 : 0)), NaN, NaN);
        }
      }
      run = [];
    };
    for (const st of all) {
      if (st) run.push(st);
      else flush();
    }
    flush();
  }
  plan.ground = Float32Array.from(ground.slice(0, ground.length - (ground.length % CRAG_STRIDE)));
  return plan;
}

/** The terrain's own material (terrain.ts), laid a touch over it where the two meet. */
let shared: THREE.Material | null = null;
const groundLike = () =>
  (shared ??= keepShared(skyLit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }))));

/**
 * The faces as one mesh per run: bare rock in the terrain's own stone at the foot, taking on the
 * colour of the ground above it higher up, and a top that lies on the raised hillside in exactly
 * the ground's colours. Flat facets and the ground's material, so light falls the same on both.
 */
export function buildCrags(route: Route, field: TerrainField, plan: CragPlan): THREE.Group {
  const group = new THREE.Group();
  group.name = 'crags';
  const tuft = new THREE.IcosahedronGeometry(1, 0).getAttribute('position');
  const tint = new ChunkBuilder(field, route.def.seed);
  // High bare rock (la Bonette): no ochre scars, nothing growing on it.
  const bare = !!route.def.scenery.crags?.bare;
  const pal = paletteFor(field.scenery);
  const stone = new THREE.Color(), dark = new THREE.Color(), turf = new THREE.Color(), out3 = new THREE.Color();
  stone.setRGB(...(pal.rock as [number, number, number]));
  dark.setRGB(...(pal.rockDark as [number, number, number]));
  // Ochre is limestone's: iron washed out of it. Grey granite has none.
  const scars = field.scenery.rockTone !== 'grey';
  const green = route.def.scenery.crags?.tufts === 'green';
  const tufts = green ? GREEN_TUFT : TUFT;
  type P = [number, number, number];
  const groundAt = (x: number, z: number) => field.groundMesh(x, z, 8).y;
  for (const { side, st } of plan.runs) {
    // In level beds each bed is two rings at one distance from the road, the next bed's another.
    const beds = st.some((s) => s.strata) ? Math.max(4, Math.min(14, Math.round(Math.max(...st.map((s) => s.h)) / BED))) : 0;
    const levels = beds ? Array.from({ length: beds * 2 }, (_, q) => ((q >> 1) + (q % 2 ? 0.97 : 0.03)) / (beds + 0.4)) : LEVELS;
    const low = new Map(st.map((s) => [s.i, s.h]));
    const rubble = st.some((s) => s.broken);
    const pos: number[] = [];
    const col: number[] = [];
    const ox = route.x[st[0].i], oz = route.z[st[0].i];
    /** Wind each facet to face `out`; `paint` gets its middle and how level it is. */
    const tri = (a: P, b: P, c: P, out: P, paint: (x: number, y: number, z: number, ny: number) => THREE.Color) => {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const front = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0;
      for (const p of front ? [a, b, c] : [a, c, b]) pos.push(p[0] - ox, p[1], p[2] - oz);
      const ny = Math.abs(n[1]) / (Math.hypot(n[0], n[1], n[2]) || 1);
      const color = paint((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3, ny);
      for (let k = 0; k < 3; k++) col.push(color.r, color.g, color.b);
    };
    const groundColour = (into: THREE.Color, x: number, y: number, z: number, ny: number) => into.setRGB(...(tint.faceColor(x, y, z, ny, 1, 0.5) as [number, number, number]));
    /** Bare stone, `f` of the way up the face: streaked darker, the odd ochre scar, turning to ground at the top. */
    const rock = (i: number, r: number, f: number) => (x: number, y: number, z: number, ny = 0) => {
      if (beds) {
        const b = Math.min(beds, r >> 1);
        out3.copy(stone).lerp(SAND, 0.2 + 0.65 * hash(b, st[0].i)).lerp(dark, 0.55 * wave(i / 5.3 + b * 23)).multiplyScalar((r % 2 ? 0.96 : 1.04) * (0.93 + hash(i, r) * 0.14));
        // Grass and rubble lie on the wider ledges.
        if (ny > 0.75 && hash(i >> 2, b) < 0.45) out3.lerp(groundColour(turf, x, y, z, 0.8), 0.7);
        return out3.lerp(groundColour(turf, x, y, z, 0.8), smoothstep(0.9, 1, f));
      }
      if (rubble) {
        // Block by block, lighter on the ledges, with grass where one is wide enough.
        out3.copy(stone).lerp(dark, 0.75 * hash((i + r * 2) >> 2, r + 61)).multiplyScalar(0.86 + hash(i, r + 7) * 0.26);
        if (ny > 0.62 && hash(i >> 1, r + 90) < 0.5) out3.lerp(groundColour(turf, x, y, z, 0.8), 0.75);
        const low1 = 1 - smoothstep(0.8, 2, low.get(i) ?? 9);
        return out3.lerp(groundColour(turf, x, y, z, 0.8), Math.max(low1, smoothstep(0.8, 1, f)));
      }
      out3.copy(stone).lerp(dark, wave(i / 4.1 + Math.floor(r / 2) * 23) * 0.8).multiplyScalar(0.92 + hash(i, r) * 0.16);
      if (scars && !bare && wave(i / 3.7 + Math.floor(r / 3) * 17) > 0.8) out3.lerp(OCHRE, 0.55);
      // In green country a face's low ends are turf: bare stone lying flat there looks like a plank.
      const grown = green ? 1 - smoothstep(0.8, 2, low.get(i) ?? 9) : 0;
      return out3.lerp(groundColour(turf, x, y, z, 0.8), Math.max(grown, smoothstep(0.62, 0.95, f)));
    };
    // As the terrain paints itself: one shade of its own jitter to a patch about its polygons' size.
    const soil = (i: number) => (x: number, y: number, z: number, ny: number) => out3.setRGB(...(tint.faceColor(x, y, z, ny, 1, hash(Math.floor(i / 2), 77)) as [number, number, number]));
    const bush = (p: P, r: number, color: THREE.Color) => {
      for (let v = 0; v < tuft.count; v++) {
        pos.push(p[0] - ox + tuft.getX(v) * r, p[1] + tuft.getY(v) * r * 0.7, p[2] - oz + tuft.getZ(v) * r);
        col.push(color.r, color.g, color.b);
      }
    };
    const rings = st.map((s, order) => {
      const i = s.i;
      const k = i + (side > 0 ? 100000 : 0);
      const j = (q: number, a: number) => (hash(k, q) - 0.5) * a;
      const p = (lat: number, up: number): P => {
        const off = side * (ROAD_HALF_WIDTH + lat);
        const v: P = [route.x[i] - route.tz[i] * off, route.y[i] + up, route.z[i] + route.tx[i] * off];
        // On a bend the face's point can swing over the road further along: push it back off.
        // (The route's own samples either side, which a plain nearest-point search can pass over.)
        for (let n = 0; n < 12; n++) {
          let at = -1, d = ROAD_HALF_WIDTH + 0.75;
          for (let k = -12; k <= 12; k++) {
            const j = (i + k + route.count) % route.count;
            const e = Math.hypot(v[0] - route.x[j], v[2] - route.z[j]);
            if (e < d && v[1] > route.y[j] - 2 && v[1] < route.y[j] + 6 + s.h) {
              at = j;
              d = e;
            }
          }
          if (at < 0) break;
          // Straight away from that stretch of road, whichever way this face runs.
          v[0] += ((v[0] - route.x[at]) / (d || 1)) * 0.3;
          v[2] += ((v[2] - route.z[at]) / (d || 1)) * 0.3;
        }
        return v;
      };
      const along = (q: number, a: number): P => {
        const v = j(q, a);
        return [route.tx[i] * v, 0, route.tz[i] * v];
      };
      const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
      // A low face is smoother and leans less than a tall one.
      const skin = s.depth < 2;
      const rough = Math.min(1, s.h / 7) * (skin ? 0.3 : 1);
      // Buttresses and gullies down the face, a few metres wide, the same at every height.
      const rib = (wave(k / 4.3) * 1.5 + wave(k / 1.9 + 31) * 0.6) * rough;
      const top = topOf(s, k);
      // Foot, then the face (never nearer the road than the foot but for a set overhang).
      const face = levels.map((f, q) => {
        if (beds) {
          const b = q >> 1;
          const out = f * 1.5 * rough + rib * 0.7 * (0.3 + f) + (hash(b, st[0].i + 9) - 0.5) * 2 * LEDGE * rough + (wave(k / 6.7 + b * 13) - 0.5) * 0.9 * rough + j(b, 0.35);
          return p(s.gap + Math.max(-0.3, out), top * f);
        }
        if (rubble) {
          // Each course of blocks breaks at other places along the road than the one under it.
          const block = (hash((k + q * 3) >> 2, q + 60) - 0.4) * BLOCK + j(q, 0.45);
          return add(p(s.gap + Math.max(-0.2, f * s.h * LEAN + (block + rib * 0.35 * f) * rough), top * (f + j(q + 20, 0.09))), along(q + 40, 1.1));
        }
        const lat = Math.max(-0.3, f * 1.3 * rough + rib * f + ((wave(k / 2.2 + q * 13) - 0.5) * 1.4 + j(q, 0.7)) * rough) - s.over * f * f * 1.3;
        return add(p(s.gap + lat, top * (f + j(q + 20, 0.07))), along(q + 40, 0.9));
      });
      const back = (skin ? s.depth : rubble ? 2.7 : 2) + rib * 0.4;
      const brow = p(s.gap + back, top);
      brow[1] = Math.max(brow[1], groundAt(brow[0], brow[2]) + 0.25);
      // The lip: back from the brow and just under the ground, so the terrain's polygons take over.
      const lip = p(s.gap + back + (skin ? 0.5 : LIP), 0);
      lip[1] = Math.min(groundAt(lip[0], lip[2]) - 0.35, brow[1] + 0.6);
      const ring = [p(s.gap, -1), ...face, brow, lip] as P[];
      // The tip of an end that rises out of the bank stays under the ground.
      if (s.ends && Math.min(order, st.length - 1 - order) < 3) for (const v of ring) v[1] = Math.min(v[1], groundAt(v[0], v[2]) - 0.3);
      return ring;
    });
    const crest = levels.length + 1;
    const last = rings[0].length - 1;
    for (let q = 0; q + 1 < rings.length; q++) {
      const i = st[q].i;
      // (Level: the underside of a bed standing out over the one below faces down.)
      const toward: P = [side * route.tz[i], beds ? 0 : 0.25, -side * route.tx[i]];
      for (let r = 0; r < last; r++) {
        const a = rings[q][r], b = rings[q][r + 1], c = rings[q + 1][r + 1], d = rings[q + 1][r];
        const face = r < crest;
        const out: P = face ? toward : [0, 1, 0];
        const paint = (n: number) => (face ? rock(i, n, r / crest) : soil(i));
        const flip = hash(i, r) < 0.5;
        tri(a, b, flip ? c : d, out, paint(r));
        tri(flip ? a : b, c, d, out, paint(r + 1));
      }
      // Rosemary, mastic and dry grass on the brow and the odd ledge.
      if (bare) continue;
      if (hash(i, 40) < 0.35) bush(rings[q][crest], 0.4 + hash(i, 41) * 0.6, tufts[Math.floor(hash(i, 42) * tufts.length)]);
      if (hash(i, 43) < (rubble ? 0.4 : 0.14)) bush(rings[q][2 + Math.floor(hash(i, 46) * 4)], 0.3 + hash(i, 44) * 0.3, tufts[Math.floor(hash(i, 45) * tufts.length)]);
    }
    for (const [q, dir] of [[0, -1], [rings.length - 1, 1]] as const) {
      // An end that rises out of the bank has no side to close.
      if (st[q].ends) continue;
      const i = st[q].i;
      const out: P = [route.tx[i] * dir, 0, route.tz[i] * dir];
      const ring = rings[q];
      const base: P = [ring[last][0], ring[0][1], ring[last][2]];
      for (let r = 0; r < last; r++) tri(base, ring[r], ring[r + 1], out, rock(i, r + 20, r / crest));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, groundLike());
    m.position.set(ox, 0, oz);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  return group;
}
