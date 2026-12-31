import * as THREE from 'three';
import { atDetail, loft, merge, outline, paint, v3, type Detail } from './geometry';
import type { Model } from './materials';
import { FIRST_GLASSES, wornGlasses, type GlassesId } from './glasses';
import { frameTube, headPoint, headNormal, insideHead, onHead } from './riderHead';

/*
 * The sports glasses a rider can choose from, in the head frame of riderHead.ts (origin in the
 * cranium, +x out of the face, +y up, +z right). Metres.
 *
 * Every pair is laid on a cylinder round the eyes, as real shield lenses are: a place on it is
 * (s, y), s from 0 in the middle to ±1 at the temples. A pair is its lens outline (upper and lower
 * edge as [s, y] corners, and how its outer edge runs), its colours, and the frame built round it.
 * The frame is white with dark details and takes its colour as a tint, so does the small `trim` part;
 * the lens has its own coat (`tone`), or a plain one that shades whatever colour is chosen.
 * The arms lie on the head over the ears and the pads on the sides of the nose, so they fit whoever
 * wears them. All shapes, names and colours are our own; nothing is copied from a make.
 * riders.ts draws them on the head as layers of their own.
 */

type Pt = readonly [number, number];

const DEG = Math.PI / 180;
const { smoothstep, clamp } = THREE.MathUtils;
const RUBBER = 0x17181b;
/** Takes the frame's colour. */
const FRAME = 0xffffff;

function lin(pts: readonly Pt[], x: number): number {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (x - pts[i - 1][0])) / (pts[i][0] - pts[i - 1][0] || 1);
  }
  return pts[pts.length - 1][1];
}

/** The cylinder a pair is laid on. */
interface Cylinder {
  /** Half depth and half width of its ellipse, and how far round it one side goes (radians). */
  a: number;
  b: number;
  span: number;
}
const CX = -0.003;

const at = (c: Cylinder, s: number, y: number, out = 0): THREE.Vector3 => {
  const f = s * c.span;
  const n = normal(c, s);
  return v3(CX + c.a * Math.cos(f), y, c.b * Math.sin(f)).addScaledVector(n, out);
};
const normal = (c: Cylinder, s: number): THREE.Vector3 => {
  const f = s * c.span;
  return v3(Math.cos(f) / c.a, 0, Math.sin(f) / c.b).normalize();
};

interface Lens extends Cylinder {
  /** Corners of the upper and lower edge on the right half. */
  top: readonly Pt[];
  bottom: readonly Pt[];
  /** Where the outer edge runs: [0 at the top .. 1 at the bottom, s]. */
  outer: readonly Pt[];
  /** Two lenses: where the inner edge of each runs. */
  inner?: readonly Pt[];
  thick: number;
  /** Colour toward the temples and along the lower edge. In the middle: `lens` in glasses.ts. */
  tone: readonly [number, number];
}

const topY = (l: Lens, s: number): number => lin(l.top, Math.abs(s));
const botY = (l: Lens, s: number): number => lin(l.bottom, Math.abs(s));

/** (s, y) of a place on the lens: `u` across (-1..1, or 0..1 over one of two lenses), `f` 0 top .. 1 bottom. */
function place(l: Lens, u: number, f: number, side = 1): Pt {
  const out = lin(l.outer, f);
  const s = l.inner ? lin(l.inner, f) + (out - lin(l.inner, f)) * u : u * out;
  const k = clamp(s, -1, 1);
  return [s * side, topY(l, k) + (botY(l, k) - topY(l, k)) * f];
}

type Coat = readonly [THREE.Color, THREE.Color, THREE.Color];
/**
 * The coat for a chosen colour, times that colour: a little bluer to the sides and warmer below, as mirror
 * coats are. Over 1 because the mirror surface swallows light: with 1 a green lens looked black.
 */
const PLAIN: Coat = [new THREE.Color(1.9, 1.9, 1.9), new THREE.Color(1.15, 1.05, 1.7), new THREE.Color(1.7, 1.15, 1.6)];

function lensPane(l: Lens, detail: Detail, side: number, [mid, edge, low]: Coat): THREE.BufferGeometry {
  const hi = detail === 0;
  // Columns on every corner of the outline, and enough between them for the curve.
  const cols = new Set<number>();
  const n = hi ? 11 : detail === 1 ? 4 : 2;
  const from = l.inner ? 0 : -1;
  for (let i = l.inner ? 0 : -n; i <= n; i++) cols.add(i / n);
  if (hi) for (const [s] of [...l.top, ...l.bottom]) {
    if (l.inner) cols.add(clamp((s - 0.13) / 0.87, 0, 1));
    else for (const k of [1, -1]) cols.add(k * s);
  }
  const us = [...cols].filter((u) => u >= from && u <= 1).sort((x, y) => x - y).filter((u, i, all) => i === 0 || u - all[i - 1] > 0.012);
  // Rows on the corners of the outer edge, and one between them for the colour.
  const rows = hi ? [...new Set([0, 0.25, ...l.outer.map(([f]) => f), 0.78, 1])].sort((x, y) => x - y) : [0, 0.5, 1];
  const h = l.thick / 2;
  // A ring goes down the front of a column and up its back, so the lens is one closed shape.
  const rings = us.map((u) => {
    const front = rows.map((f) => {
      const [s, y] = place(l, u, f, side);
      return at(l, s, y, h);
    });
    const back = [...rows].reverse().map((f) => {
      const [s, y] = place(l, u, f, side);
      return at(l, s, y, -h);
    });
    return [...front, ...back];
  });
  const g = paint(loft(rings, true, true), 0xffffff, { crease: 0.8 });
  // A mirror coat changes colour toward the temples and the lower edge.
  const p = g.getAttribute('position');
  const col = g.getAttribute('color');
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const s = Math.atan2(p.getZ(i) / l.b, (p.getX(i) - CX) / l.a) / l.span;
    const y = p.getY(i);
    c.copy(mid).lerp(edge, smoothstep(Math.abs(s - 0.12), 0.25, 0.95)).lerp(low, 0.75 * smoothstep(-y, -0.006, 0.034));
    col.setXYZ(i, c.r, c.g, c.b);
  }
  return g;
}

/** Bar laid on the cylinder along (s, y) points: `half` high, `deep` out of the lens, `lift` off it. */
function rail(c: Cylinder, path: readonly Pt[], half: number | ((t: number) => number), deep: number | ((t: number) => number), lift: number, color: number, exp = 3.4, sides = 8): THREE.BufferGeometry {
  // Close enough together to follow the lens: a long straight piece would cut through it.
  const fine: Pt[] = [];
  path.forEach(([s, y], i) => {
    const [s0, y0] = path[Math.max(0, i - 1)];
    const n = Math.max(1, Math.ceil(Math.abs(s - s0) / 0.07));
    for (let k = i ? 1 : n; k <= n; k++) fine.push([s0 + ((s - s0) * k) / n, y0 + ((y - y0) * k) / n]);
  });
  const pts = fine.map(([s, y]) => at(c, s, y, lift));
  return paint(frameTube(pts, fine.map(([s]) => normal(c, s)), deep, half, outline(sides, exp)), color, { crease: 0.7 });
}

/** The same bar as a closed loop. */
function loop(c: Cylinder, path: readonly Pt[], half: (i: number) => number, deep: number, lift: number, color: number, sides = 8): THREE.BufferGeometry {
  const n = path.length;
  const pts = path.map(([s, y]) => at(c, s, y, lift));
  const shape = outline(sides, 3.4);
  const T = new THREE.Vector3();
  const B = new THREE.Vector3();
  const rings = pts.map((p, i) => {
    T.subVectors(pts[(i + 1) % n], pts[(i + n - 1) % n]).normalize();
    const N = normal(c, path[i][0]);
    B.crossVectors(T, N).normalize();
    return shape.map(([x, y]) => p.clone().addScaledVector(N, x * deep).addScaledVector(B, y * half(i)));
  });
  rings.push(rings[0].map((p) => p.clone()));
  return paint(loft(rings, false, false), color, { crease: 0.7 });
}

/** Points along the upper edge from s0 to s1, `up` over it. */
const along = (l: Lens, edge: (l: Lens, s: number) => number, s0: number, s1: number, n: number, up = 0): Pt[] => {
  const corners = (edge === topY ? l.top : l.bottom).flatMap(([s]) => [s, -s]).filter((s) => s > Math.min(s0, s1) && s < Math.max(s0, s1));
  const all = [...Array.from({ length: n + 1 }, (_, i) => s0 + ((s1 - s0) * i) / n), ...corners].sort((a, b) => (s1 > s0 ? a - b : b - a));
  return all.filter((s, i) => i === 0 || Math.abs(s - all[i - 1]) > 0.006).map((s) => [s, edge(l, s) + up] as Pt);
};

/** Outline of a lens, clockwise from its upper inner corner, corners cut a little so the rim turns smoothly. */
function rim(l: Lens, side: number): Pt[] {
  const out: Pt[] = [];
  const n = 7;
  const u0 = l.inner ? 0 : -1;
  const across = [...Array.from({ length: n * 2 + 1 }, (_, i) => u0 + ((1 - u0) * i) / (n * 2)), ...l.bottom.flatMap(([s]) => (l.inner ? [clamp((s - 0.13) / 0.87, 0, 1)] : [s, -s]))].sort((a, b) => a - b).filter((u, i, all) => i === 0 || u - all[i - 1] > 0.035);
  const inside = across.filter((u) => u > u0 + 0.02 && u < 0.98);
  const corner = l.inner ? [0.045] : [];
  for (const u of inside) out.push(place(l, u, 0, side));
  for (const f of [0.08, 0.3, 0.5, 0.7, 0.92]) out.push(place(l, 1, f, side));
  for (const u of inside.filter((u) => !corner.length || u > 0.08).reverse()) out.push(place(l, u, 1, side));
  for (const u of corner) out.push(place(l, u, 1, side));
  // The lower corner by the nose is the sharp one: the rim goes right round it.
  for (const f of [l.inner ? 0.985 : 0.92, 0.7, 0.5, 0.3, 0.08]) out.push(place(l, u0, f, side));
  return out;
}

/** A closed path drawn in by `by` metres, for a line along the inside of a rim. */
function inset(c: Cylinder, path: readonly Pt[], by: (i: number) => number): Pt[] {
  const m = c.span * 0.1; // metres per s, near enough
  const n = path.length;
  return path.map(([s, y], i) => {
    const [a, b] = [path[(i + n - 1) % n], path[(i + 1) % n]];
    const [dx, dy] = [(b[0] - a[0]) * m, b[1] - a[1]];
    const k = by(i) / (Math.hypot(dx, dy) || 1);
    return [s + (dy * k) / m, y - dx * k];
  });
}

interface Arm {
  /** Where it leaves the lens, and its height there. */
  s: number;
  y: number;
  /** Half height at the hinge and over the ear. */
  front: number;
  back: number;
  color: number;
  /** A gap through the front half: two thin bars instead of one. */
  open?: boolean;
}

/** Arms over the ears with soft rubber ends. */
function arms(c: Cylinder, arm: Arm): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const { points, normals } = onHead(
      [[70, arm.y + 0.0008], [80, arm.y * 0.6 + 0.0171 * 0.4], [90, 0.0168], [100, 0.0172], [110, 0.0145], [120, 0.0068], [127, -0.004]].map(([a, y]) => [side * a * DEG, y]),
      12,
      0.0036,
    );
    const start = [at(c, side * arm.s, arm.y, 0.0006), at(c, side * (arm.s + 0.07), arm.y, 0.0004)];
    const pts = [...start, ...points];
    const axes = [normal(c, side * arm.s), normal(c, side * (arm.s + 0.07)), ...normals];
    const split = 9;
    const n = split - 1;
    const height = (t: number) => arm.front + (arm.back - arm.front) * smoothstep(t, 0, 0.85);
    const main = pts.slice(0, split);
    const mainAxes = axes.slice(0, split);
    if (arm.open) {
      // Two bars that part behind the hinge and meet again over the temple.
      for (const k of [1, -1]) {
        const shifted = main.map((p, i) => {
          const gap = Math.sin(Math.PI * clamp((i - 0.6) / (n * 0.62), 0, 1));
          return p.clone().add(v3(0, k * (arm.front * 0.3 + gap * 0.0012), 0));
        });
        out.push(paint(frameTube(shifted, mainAxes, (t) => 0.0019 - 0.0006 * t, (t) => height(t) * (0.72 - 0.34 * Math.sin(Math.PI * clamp(t / 0.62, 0, 1))), outline(6, 3.2)), arm.color, { crease: 0.7 }));
      }
    } else {
      out.push(paint(frameTube(main, mainAxes, (t) => 0.0021 - 0.0007 * t, height, outline(6, 3.4)), arm.color, { crease: 0.7 }));
    }
    const tip = pts.slice(split - 2);
    out.push(paint(frameTube(tip, axes.slice(split - 2), 0.0019, (t) => arm.back * (1.12 + 0.25 * Math.sin(Math.PI * t)), outline(6, 2.6)), RUBBER, { crease: 0.9 }));
  }
  return out;
}

/** Section angle at which the skin at height y is `z` out from the middle. */
function noseAngle(y: number, z: number): number {
  let lo = 0;
  let hi = 0.5;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (headPoint(mid, y).z < z) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Soft pads down both sides of the nose, and the piece that holds them to the lens. */
function nosepiece(c: Cylinder, y0: number, y1: number, color = RUBBER, rims?: Lens): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const holder: THREE.Vector3[] = [];
  for (const side of [-1, 1]) {
    const pts: THREE.Vector3[] = [];
    const axes: THREE.Vector3[] = [];
    for (let i = 0; i <= 5; i++) {
      const y = y0 + ((y1 - y0) * i) / 5;
      const th = side * noseAngle(y, 0.0083 + 0.0032 * (i / 5));
      const n = headNormal(th, y);
      n.y = 0;
      n.normalize();
      // Out along the normal until neither edge of the pad cuts into the slope of the nose.
      const p = headPoint(th, y).addScaledVector(n, 0.0011);
      const wide = new THREE.Vector3().crossVectors(n, v3(0, 1, 0)).multiplyScalar(0.0031);
      const free = (k: number) => {
        const e = p.clone().addScaledVector(wide, k).addScaledVector(n, -0.0011);
        return !insideHead(e.x, e.y, e.z);
      };
      for (let step = 0; step < 24 && !(free(1) && free(-1) && free(0)); step++) p.addScaledVector(n, 0.00015);
      pts.push(p);
      axes.push(n);
    }
    out.push(paint(frameTube(pts, axes, 0.0011, (t) => 0.0018 + 0.0012 * Math.sin(Math.PI * t), outline(6, 2.4)), color, { crease: 1 }));
    if (rims) {
      // Two lenses: each pad stands on a short post off its own rim.
      const [s, y] = place(rims, 0, 0.42, side);
      const from = pts[2].clone();
      const to = at(c, s, y, 0);
      out.push(paint(frameTube([from, from.clone().lerp(to, 0.5), to], [v3(0, 1, 0), v3(0, 1, 0), v3(0, 1, 0)], 0.0011, 0.0009, outline(5, 2)), color, { crease: 1 }));
      continue;
    }
    const top = [pts[1].clone(), pts[1].clone().lerp(at(c, side * 0.075, y0 + 0.002, -0.001), 0.5), at(c, side * 0.075, y0 + 0.002, -0.001)];
    if (side < 0) holder.push(...top);
    else holder.push(at(c, 0, y0 + 0.0045, -0.001), ...top.reverse());
  }
  if (rims) return out;
  const axes = holder.map(() => v3(0, 1, 0));
  out.push(paint(frameTube(holder, axes, 0.0016, 0.0012, outline(6, 3)), color, { crease: 0.9 }));
  return out;
}

/** Small block on the lens or frame: `w` across, `h` high, `d` out of it, leaning `lean` radians. */
function block(c: Cylinder, s: number, y: number, w: number, h: number, d: number, lift: number, color: number, lean = 0): THREE.BufferGeometry {
  const n = normal(c, s);
  const m = new THREE.Matrix4().makeBasis(n, v3(0, 1, 0), new THREE.Vector3().crossVectors(n, v3(0, 1, 0))).setPosition(at(c, s, y, lift));
  return paint(new THREE.BoxGeometry(d, h, w).rotateX(lean).applyMatrix4(m), color, { crease: 0.4 });
}

interface Pair {
  lens: Lens;
  frame: (l: Lens) => THREE.BufferGeometry[];
  /** The part in a second colour, if it has one. */
  trim?: (l: Lens) => THREE.BufferGeometry[];
  /** Cut into the lens: in its colour. */
  onLens?: (l: Lens) => THREE.BufferGeometry[];
}

const mirrored = (f: (side: number) => THREE.BufferGeometry[]): THREE.BufferGeometry[] => [...f(-1), ...f(1)];

const PAIRS: Record<GlassesId, Pair> = {
  // Half frame: a strong brow bar, long air slots between it and the lens, open below.
  vento: {
    lens: {
      a: 0.1072, b: 0.0905, span: 1.08, thick: 0.0024,
      top: [[0, 0.0212], [0.13, 0.0212], [0.16, 0.0172], [0.54, 0.0158], [0.575, 0.0188], [0.82, 0.0168], [1, 0.0148]],
      bottom: [[0, -0.0028], [0.05, -0.0042], [0.085, -0.0105], [0.15, -0.0275], [0.2, -0.0335], [0.29, -0.0352], [0.62, -0.0338], [0.84, -0.0245], [1, -0.0155]],
      outer: [[0, 1.0], [0.5, 0.995], [1, 0.965]],
      tone: [0xe8262c, 0xa423c4],
    },
    frame: (l) => [
      rail(l, Array.from({ length: 27 }, (_, i) => {
        const s = -1.03 + (2.06 * i) / 26;
        return [s, 0.0232 - 0.0064 * Math.abs(s) ** 2.1] as Pt;
      }), (t) => 0.0021 + 0.0022 * smoothstep(Math.abs(2 * t - 1), 0.7, 1), 0.0027, 0.0008, FRAME),
      block(l, 0, 0.0232, 0.02, 0.0062, 0.0062, 0.0008, FRAME),
      ...mirrored((k) => [
        // The post between the two slots, and the plate where the arm folds.
        block(l, k * 0.35, 0.0188, 0.0035, 0.0048, 0.0034, 0.0004, FRAME, k * 0.5),
        block(l, k * 1.0, 0.0134, 0.0085, 0.0126, 0.0052, 0.0006, FRAME),
      ]),
      ...arms(l, { s: 1.02, y: 0.0136, front: 0.0056, back: 0.0027, color: FRAME, open: true }),
      ...nosepiece(l, -0.0035, -0.021),
    ],
    trim: (l) => [block(l, 0, 0.0232, 0.011, 0.0022, 0.0066, 0.0008, FRAME)],
  },

  // Full frame: one strong rim all the way round, squared at the lower corners.
  cornice: {
    lens: {
      a: 0.1088, b: 0.0915, span: 1.06, thick: 0.0022,
      top: [[0, 0.0212], [0.35, 0.0205], [0.7, 0.0188], [1, 0.0162]],
      bottom: [[0, -0.0022], [0.055, -0.004], [0.1, -0.0135], [0.165, -0.0275], [0.23, -0.0318], [0.6, -0.0315], [0.8, -0.0285], [1, -0.0165]],
      outer: [[0, 1.0], [0.5, 1.01], [1, 0.95]],
      tone: [0x2743d8, 0x8a35ee],
    },
    frame: (l) => {
      const path = rim(l, 1);
      const low = (i: number) => smoothstep(-path[i][1], 0.004, 0.03) * smoothstep(Math.abs(path[i][0]), 0.2, 0.5);
      const half = (i: number) => 0.0021 + 0.0011 * low(i) + 0.0008 * smoothstep(path[i][1], 0.01, 0.016);
      return [
        loop(l, path, half, 0.003, 0.0006, FRAME),
        // A dark line inside the rim, against the lens.
        loop(l, inset(l, path, (i) => half(i) + 0.0001), () => 0.0008, 0.0024, 0.0006, 0x202226, 4),
        block(l, 0, 0.0218, 0.017, 0.0024, 0.0072, 0.0008, 0x202226),
        ...mirrored((k) => [
          block(l, k * 1.015, 0.0092, 0.0075, 0.0155, 0.006, 0.0006, FRAME),
          // Cuts in the lower rim that let the damp out.
          ...[0.44, 0.52, 0.6].map((s) => block(l, k * s, -0.0322, 0.0042, 0.0018, 0.0072, 0.0006, 0x202226)),
        ]),
        ...arms(l, { s: 1.04, y: 0.0112, front: 0.0062, back: 0.0029, color: FRAME }),
        ...mirrored((k) => [armStripe(l, k, 0.0112, 0x202226)]),
        ...nosepiece(l, -0.003, -0.02),
      ];
    },
  },

  // Extra tall: round at the top and the bottom, a thin notched bar, guards on the lower corners.
  arco: {
    lens: {
      a: 0.1105, b: 0.0915, span: 1.05, thick: 0.0024,
      top: [[0, 0.0278], [0.2, 0.0276], [0.4, 0.0262], [0.6, 0.0232], [0.78, 0.0208], [0.9, 0.0184], [1, 0.0158]],
      bottom: [[0, -0.0028], [0.05, -0.0045], [0.09, -0.012], [0.15, -0.0262], [0.21, -0.0335], [0.3, -0.0375], [0.42, -0.0392], [0.58, -0.0385], [0.74, -0.0338], [0.88, -0.0255], [1, -0.0145]],
      outer: [[0, 1.0], [0.5, 1.02], [1, 0.95]],
      tone: [0x3fd06a, 0x18a894],
    },
    frame: (l) => [
      rail(l, along(l, topY, -1.02, 1.02, 20, 0.0004), 0.0013, 0.0024, 0.0004, FRAME),
      ...Array.from({ length: 15 }, (_, i) => ((i - 7) / 7) * 0.6).map((s) => block(l, s, topY(l, s) + 0.0016, 0.0042, 0.0028, 0.0046, 0.0004, FRAME)),
      ...mirrored((k) => [block(l, k * 1.0, 0.0118, 0.009, 0.0125, 0.0052, 0.0006, FRAME)]),
      ...arms(l, { s: 1.02, y: 0.0126, front: 0.0048, back: 0.0027, color: FRAME }),
      ...nosepiece(l, -0.0035, -0.022),
    ],
    trim: (l) => mirrored((k) => {
      const guard = along(l, botY, 0.56, 0.99, 8).map(([s, y]) => [k * s * (1 - 0.05 * smoothstep(s, 0.8, 1)), y + 0.0008] as Pt);
      return [
        rail(l, guard, (t) => 0.0016 + 0.0022 * Math.sin(Math.PI * clamp(t * 0.8 + 0.15, 0, 1)), 0.0026, 0.0006, FRAME),
        armStripe(l, k, 0.0126, FRAME),
      ];
    }),
  },

  // No frame: a thick cut lens, stepped at the temple, with three vents at each end.
  lama: {
    lens: {
      a: 0.1078, b: 0.0912, span: 1.08, thick: 0.003,
      top: [[0, 0.0208], [0.09, 0.0208], [0.14, 0.0236], [0.5, 0.0226], [0.8, 0.0198], [0.9, 0.0172], [1, 0.0162]],
      bottom: [[0, -0.0035], [0.045, -0.0048], [0.085, -0.0125], [0.15, -0.0272], [0.2, -0.0315], [0.48, -0.0318], [0.54, -0.0342], [0.78, -0.0312], [0.92, -0.0222], [1, -0.0212]],
      outer: [[0, 0.99], [0.44, 0.985], [0.54, 0.935], [0.72, 0.965], [1, 1.03]],
      tone: [0x86a3c2, 0x5a6fa0],
    },
    frame: (l) => [
      ...mirrored((k) => [
        ...[0, 1, 2].map((i) => block(l, k * (0.76 + i * 0.045), 0.0048 - i * 0.0004, 0.0017, 0.0135 - i * 0.002, 0.0008, 0.0015, 0x0c0d10, -k * 0.5)),
        // Clamp that holds the arm to the bare lens.
        block(l, k * 0.965, 0.0118, 0.0125, 0.0074, 0.0056, 0.0004, FRAME),
      ]),
      block(l, 0, 0.0198, 0.0165, 0.0032, 0.0048, 0.0002, FRAME),
      ...arms(l, { s: 1.0, y: 0.0122, front: 0.0036, back: 0.0025, color: FRAME }),
      ...nosepiece(l, -0.0042, -0.022, FRAME),
    ],
    trim: (l) => mirrored((k) => [block(l, k * 0.965, 0.0118, 0.0045, 0.003, 0.0064, 0.0004, FRAME)]),
    // Bright line where the lens is cut thinner along its lower third.
    onLens: (l) => mirrored((k) => [
      rail(l, [[0.2, -0.0215], [0.46, -0.0222], [0.54, -0.0248], [0.74, -0.0228], [0.88, -0.0158]].map(([s, y]) => [k * s, y] as Pt), 0.0007, 0.0006, 0.0016, 0xc3d3e6, 2, 4),
    ]),
  },

  // Two lenses: each in its own rim, swept up to the temples, joined over the nose.
  duetto: {
    lens: {
      a: 0.108, b: 0.0912, span: 1.08, thick: 0.0022,
      top: [[0, 0.0178], [0.12, 0.0194], [0.4, 0.0216], [0.72, 0.0204], [1, 0.017]],
      bottom: [[0, -0.012], [0.13, -0.0235], [0.2, -0.0305], [0.3, -0.0336], [0.6, -0.0336], [0.82, -0.0252], [0.94, -0.0125], [1, -0.006]],
      inner: [[0, 0.085], [0.35, 0.105], [1, 0.2]],
      outer: [[0, 1.0], [0.6, 0.97], [1, 0.9]],
      tone: [0xb93be0, 0xff9a4a],
    },
    frame: (l) => [
      ...mirrored((k) => {
        const path = rim(l, k);
        return [
          loop(l, path, (i) => 0.0015 + 0.0016 * smoothstep(path[i][1], 0.006, 0.017) + 0.0009 * smoothstep(Math.abs(path[i][0]), 0.72, 0.95), 0.0027, 0.0006, FRAME),
          block(l, k * 1.0, 0.0126, 0.0085, 0.0125, 0.0055, 0.0006, FRAME),
        ];
      }),
      rail(l, [[-0.13, 0.0176], [-0.06, 0.0162], [0, 0.0156], [0.06, 0.0162], [0.13, 0.0176]], 0.0031, 0.0029, 0.0006, FRAME),
      ...arms(l, { s: 1.02, y: 0.0138, front: 0.0052, back: 0.0027, color: FRAME }),
      ...nosepiece(l, -0.001, -0.02, RUBBER, l),
    ],
    // Raised blade along the brow, sweeping into the arm.
    trim: (l) => mirrored((k) => [
      rail(l, [[0.14, 0.0224], [0.4, 0.0246], [0.72, 0.0234], [0.92, 0.0204], [1.05, 0.0172]].map(([s, y]) => [k * s, y] as Pt), (t) => 0.0009 + 0.0013 * t, 0.0036, 0.0012, FRAME),
    ]),
  },
};

/** A coloured line along the front of an arm. */
function armStripe(c: Cylinder, side: number, y: number, color: number): THREE.BufferGeometry {
  const { points, normals } = onHead([[72, y + 0.001], [80, y * 0.6 + 0.0171 * 0.4], [88, 0.0167]].map(([a, h]) => [side * a * DEG, h]), 5, 0.0036 + 0.0014);
  const pts = [at(c, side * 1.12, y, 0.0022), ...points];
  return paint(frameTube(pts, [normal(c, side * 1.12), ...normals], 0.0005, (t) => 0.0014 - 0.0007 * t, outline(6, 3)), color, { crease: 0.7 });
}

/** The lens of a pair, in the head frame: in its own coat, or `plain` to take a chosen colour (slot `lens`). */
export function buildLens(id: GlassesId, detail: Detail, plain = false): Model {
  return atDetail(detail, () => {
    const { lens, onLens } = PAIRS[id];
    const coat: Coat = plain ? PLAIN : [new THREE.Color(wornGlasses(id).lens), new THREE.Color(lens.tone[0]), new THREE.Color(lens.tone[1])];
    const sides = lens.inner ? [-1, 1] : [1];
    const geom = merge([...sides.map((side) => lensPane(lens, detail, side, coat)), ...(detail === 0 && onLens ? onLens(lens) : [])]);
    return [plain ? { geom, mat: 'mirror', tint: 'lens' } : { geom, mat: 'mirror' }];
  });
}

/** The frame of a pair for close up, in the head frame: slot `glasses`, and `glassesTrim` for a part in a second colour. */
export function buildFrame(id: GlassesId): Model {
  return atDetail(0, () => {
    const { lens, frame, trim } = PAIRS[id];
    const model: Model = [{ geom: merge(frame(lens)), mat: 'gloss', tint: 'glasses' }];
    if (trim) model.push({ geom: merge(trim(lens)), mat: 'gloss', tint: 'glassesTrim' });
    return model;
  });
}

/**
 * Colours for `glasses`, `glassesTrim` and `lens`. A trim made for the pair's own frame may clash with
 * another, so on a chosen colour it is a lighter or darker shade of that.
 */
export function glassesTints(id: string | undefined, frame?: string, lens?: string): Record<'glasses' | 'glassesTrim' | 'lens', THREE.Color> {
  const own = wornGlasses(id);
  const color = new THREE.Color(frame ?? own.frame);
  const light = 0.21 * color.r + 0.72 * color.g + 0.07 * color.b;
  const trim = !frame ? new THREE.Color(own.trim) : light < 0.2 ? color.clone().lerp(new THREE.Color(1, 1, 1), 0.45) : color.clone().multiplyScalar(0.3);
  return { glasses: color, glassesTrim: trim, lens: new THREE.Color(lens ?? own.lens) };
}

/** One lens for every pair, for the far model: a few pixels wide there, so only its colour differs. */
export function farLens(): Model {
  const white = new THREE.Color(1, 1, 1);
  return atDetail(2, () => [{ geom: lensPane(PAIRS[FIRST_GLASSES].lens, 2, 1, [white, white, white]), mat: 'mirror', tint: 'lens' }]);
}
