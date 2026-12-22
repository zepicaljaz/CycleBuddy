import * as THREE from 'three';
import { ROUTE_DS, type Route } from '../routes/route';
import { LandCover, type CragSpec } from '../routes/types';
import { material } from './materials';
import { ROAD_HALF_WIDTH, type TerrainField } from './terrainField';

/**
 * Rock faces standing right beside the road (SceneryDef.crags). The terrain keeps its flat verge
 * and gentle slopes; these are a separate mesh in front of it, like the retaining walls. `auto`
 * puts one wherever the real ground (the near DEM) rises steeply beside the road; a `gate` is a
 * set place where rock stands on both sides (Sa Calobra's sa Bretxa and the cutting at the pass).
 * A face never stands on another stretch of road, a bridge, a tunnel or in a town.
 */

/** Route samples between two cross-sections (2 m). */
const STEP = 1;
/** Heights of the face's points, as shares of its height (the foot is below the road). */
const LEVELS = [0.1, 0.22, 0.36, 0.5, 0.64, 0.76, 0.88];
/** Where an automatic face stands, outward of the asphalt. */
const AUTO_GAP = 1.5;
/** The DEM is read this far out for the rise beside the road. */
const LOOK = 16;
const MIN_RISE = 6.5;
/** Lower where the map has rock or a cliff there. */
const MIN_RISE_ROCK = 4;
const DEPTHS = [11, 8, 5.5, 3.5];

const ROCK = [0xc6bca6, 0xb2a892, 0xd6ccb4, 0x9d9584, 0xc2b296, 0x878073].map((c) => new THREE.Color(c));
const OCHRE = [0xb98a58, 0xa06f45, 0xc6a070].map((c) => new THREE.Color(c));
const TUFT = [0x6f7f4c, 0x8a8c52, 0xb3a266, 0x5f7046].map((c) => new THREE.Color(c));

interface Station {
  i: number;
  h: number;
  gap: number;
  over: number;
  depth: number;
  /** Part of a gate: it starts and stops sharply, as a pinnacle does. */
  gate?: boolean;
}

export interface CragPlan {
  /** Runs of cross-sections, each on one side (-1 left of travel, +1 right). */
  runs: { side: -1 | 1; st: Station[] }[];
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

export function planCrags(route: Route, field: TerrainField, spec: CragSpec, skip: (s: number) => boolean = () => false): CragPlan {
  const n = route.count;
  const plan: CragPlan = { runs: [], clearings: [], covered: [new Uint8Array(n), new Uint8Array(n)] };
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

  for (const side of [-1, 1] as const) {
    const all: (Station | null)[] = [];
    for (let i = 0; i < n; i += STEP) {
      const s = i * ROUTE_DS;
      const gate = spec.gates?.find((g) => s >= g.from && s <= g.to);
      let st: Station | null = null;
      if (!retraced(i) && !structure(i) && (gate || !skip(s))) {
        const base = dem(route.x[i], route.z[i]);
        const far = at(i, side * (ROAD_HALF_WIDTH + LOOK));
        const mid = at(i, side * (ROAD_HALF_WIDTH + LOOK / 2));
        // The rise a little out as well, so a face at the verge is not missed.
        const rise = Math.max(dem(far.x, far.z) - base, (dem(mid.x, mid.z) - base) * 1.6);
        if (gate) {
          // The uphill side stands a little taller, and both are highest in the middle.
          const swell = 0.82 + 0.3 * Math.sin((Math.PI * (s - gate.from)) / (gate.to - gate.from));
          st = { i, h: gate.height * (rise > 3 ? 1.2 : 0.95) * swell, gap: gate.gap, over: gate.overhang ?? 0, depth: 0, gate: !gate.taper };
        } else if (spec.auto) {
          const c = field.coverAt(mid.x, mid.z);
          const rocky = c === LandCover.rock || c === LandCover.cliff || c === LandCover.scree;
          if (rise > (rocky ? MIN_RISE_ROCK : MIN_RISE)) st = { i, h: Math.min(14, Math.max(3.5, rise * 0.95)), gap: AUTO_GAP, over: 0, depth: 0 };
        }
      }
      if (st) {
        const face = at(i, side * (ROAD_HALF_WIDTH + st.gap));
        const depth = DEPTHS.find((d) => {
          const back = at(i, side * (ROAD_HALF_WIDTH + st!.gap + d));
          const half = at(i, side * (ROAD_HALF_WIDTH + st!.gap + d / 2));
          return !onRoad(i, back.x, back.z) && !onRoad(i, half.x, half.z);
        });
        if (depth === undefined || onRoad(i, face.x, face.z)) st = null;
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
          if (!s.gate) s.h *= [0.25, 0.45, 0.65, 0.8, 0.92][end] ?? 1;
        });
        plan.runs.push({ side, st: run });
        for (const s of run) {
          for (let j = s.i - 1; j <= s.i + STEP; j++) plan.covered[side > 0 ? 1 : 0][(j + n) % n] = 1;
          for (let d = 1; d <= s.depth; d += 3) {
            const p = at(s.i, side * (ROAD_HALF_WIDTH + s.gap + d));
            plan.clearings.push(p.x, p.z, 3);
          }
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
  return plan;
}

/** The faces as one mesh per run, each facet its own shade of limestone, with tufts on the ledges. */
export function buildCrags(route: Route, field: TerrainField, plan: CragPlan): THREE.Group {
  const group = new THREE.Group();
  group.name = 'crags';
  const tuft = new THREE.IcosahedronGeometry(1, 0).toNonIndexed().getAttribute('position');
  for (const { side, st } of plan.runs) {
    const pos: number[] = [];
    const col: number[] = [];
    const ox = route.x[st[0].i], oz = route.z[st[0].i];
    type P = [number, number, number];
    const tri = (a: P, b: P, c: P, color: THREE.Color, out: P) => {
      // Wind each facet to face `out`, the side it is seen from.
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const dot = (u[1] * v[2] - u[2] * v[1]) * out[0] + (u[2] * v[0] - u[0] * v[2]) * out[1] + (u[0] * v[1] - u[1] * v[0]) * out[2];
      for (const p of dot >= 0 ? [a, b, c] : [a, c, b]) pos.push(p[0] - ox, p[1], p[2] - oz);
      for (let k = 0; k < 3; k++) col.push(color.r, color.g, color.b);
    };
    const bush = (p: P, r: number, color: THREE.Color) => {
      for (let v = 0; v < tuft.count; v++) {
        pos.push(p[0] - ox + tuft.getX(v) * r, p[1] + tuft.getY(v) * r * 0.7, p[2] - oz + tuft.getZ(v) * r);
        col.push(color.r, color.g, color.b);
      }
    };
    const rings = st.map((s) => {
      const i = s.i;
      const k = i + (side > 0 ? 100000 : 0);
      const j = (q: number, a: number) => (hash(k, q) - 0.5) * a;
      const p = (lat: number, up: number): P => {
        const off = side * (ROAD_HALF_WIDTH + lat);
        return [route.x[i] - route.tz[i] * off, route.y[i] + up, route.z[i] + route.tx[i] * off];
      };
      const along = (q: number, a: number): P => {
        const v = j(q, a);
        return [route.tx[i] * v, 0, route.tz[i] * v];
      };
      const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
      // Buttresses and gullies down the face, a few metres wide, the same at every height.
      const rib = wave(k / 4.3) * 1.5 + wave(k / 1.9 + 31) * 0.6;
      const top = s.h * (1 + (wave(k / 3.1 + 7) - 0.5) * 0.28 + j(8, 0.14));
      const back = p(s.gap + s.depth, 0);
      back[1] = Math.min(field.heightAt(back[0], back[2]), route.y[i] + s.h * 0.9) - 0.8;
      // Foot, the face (never nearer the road than the foot but for a set overhang), crest, back.
      const face = LEVELS.map((f, q) => {
        const lat = Math.max(-0.3, f * 1.3 + rib * f + (wave(k / 2.2 + q * 13) - 0.5) * 1.4 + j(q, 0.7)) - s.over * f * f * 1.3;
        return add(p(s.gap + lat, top * (f + j(q + 20, 0.07))), along(q + 40, 0.9));
      });
      return [
        p(s.gap, -1),
        ...face,
        p(s.gap + Math.min(s.depth * 0.45, 2 + rib * 0.6), top),
        p(s.gap + s.depth * 0.7, top * (0.8 + j(9, 0.3))),
        back,
      ] as P[];
    });
    // Patches of colour a few facets across: pale limestone, grey weathering, ochre where it broke off.
    const shade = (i: number, r: number) => {
      if (wave(i / 3.7 + Math.floor(r / 3) * 17) > 0.72) return OCHRE[Math.floor(hash(i, r) * OCHRE.length)];
      const patch = Math.floor(wave(i / 5.3 + Math.floor(r / 4) * 29) * (ROCK.length - 1));
      return ROCK[hash(i, r + 3) < 0.6 ? patch : Math.floor(hash(i, r) * ROCK.length)];
    };
    const last = rings[0].length - 1;
    const crest = last - 2;
    for (let q = 0; q + 1 < rings.length; q++) {
      const i = st[q].i;
      const toward: P = [side * route.tz[i], 0.25, -side * route.tx[i]];
      const away: P = [-toward[0], 0.6, -toward[2]];
      for (let r = 0; r < last; r++) {
        const a = rings[q][r], b = rings[q][r + 1], c = rings[q + 1][r + 1], d = rings[q + 1][r];
        const out: P = r < crest ? toward : r === crest ? [0, 1, 0] : away;
        const flip = hash(i, r) < 0.5;
        tri(a, b, flip ? c : d, shade(i, r), out);
        tri(flip ? a : b, c, d, shade(i, r + 1), out);
      }
      // Rosemary, mastic and dry grass on the crest and the odd ledge.
      if (hash(i, 40) < 0.45) bush(rings[q][crest], 0.45 + hash(i, 41) * 0.7, TUFT[Math.floor(hash(i, 42) * TUFT.length)]);
      if (hash(i, 43) < 0.22) bush(rings[q][2 + Math.floor(hash(i, 46) * 4)], 0.3 + hash(i, 44) * 0.35, TUFT[Math.floor(hash(i, 45) * TUFT.length)]);
    }
    for (const [q, dir] of [[0, -1], [rings.length - 1, 1]] as const) {
      const i = st[q].i;
      const out: P = [route.tx[i] * dir, 0, route.tz[i] * dir];
      const ring = rings[q];
      const end = ring.length - 1;
      const base: P = [ring[end][0], ring[0][1], ring[end][2]];
      for (let r = 0; r < end; r++) tri(base, ring[r], ring[r + 1], shade(i, r + 20), out);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material('rough'));
    m.position.set(ox, 0, oz);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  return group;
}
