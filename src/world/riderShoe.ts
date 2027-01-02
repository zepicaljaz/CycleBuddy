import * as THREE from 'three';
import { atDetail, curve, loft, merge, outline, paint, q, sweep, v3, type Detail } from './geometry';
import type { Model } from './materials';

/*
 * A road racing shoe in the foot frame: origin on the pedal axle, +x to the toe, +y up, +z the
 * outside of a right foot (the left one is its mirror image). Metres.
 *
 * The upper is one skin over rings that run from the toe to the collar. Each ring is a flat loop
 * between a point on the sole (or, round the heel, on its back) and a point on top of the foot, so
 * the rings fan out round the front of the ankle: upright in the forefoot, lying down at the collar.
 * A place on the shoe is (u, a): u the ring, a from 0 (sole, back of the heel) to ±1 (top of the
 * foot), + on the outside. Seams, straps, holes, dials and wires are all laid on through `on`.
 */

const WHITE = 0xffffff;
/** Shades of the picked colour: the same slot, darker. */
const TONGUE = 0.05;
const HEEL_CUP = 0.035;
const LINING = 0.03;
const SEAM = 0.42;
const PANEL = 0.7;

/** Rings from the toe to the collar: sole point x, y; top point x, y; half width outside and inside;
 *  middle (z); how square the ring is at the sole and at the top; how far its sides dip. */
const RINGS: readonly (readonly number[])[] = [
  [0.112, 0.026, 0.1125, 0.032, 0.01, 0.01, -0.012, 0.45, 0.5, 0],
  [0.108, 0.021, 0.109, 0.0415, 0.0205, 0.0195, -0.0115, 0.3, 0.5, 0],
  [0.0965, 0.018, 0.097, 0.0505, 0.0325, 0.029, -0.0095, 0.22, 0.5, 0],
  [0.076, 0.016, 0.0755, 0.0578, 0.0425, 0.0375, -0.006, 0.18, 0.5, 0],
  [0.047, 0.015, 0.0455, 0.0645, 0.0485, 0.043, -0.003, 0.16, 0.5, 0],
  [0.015, 0.015, 0.0115, 0.0725, 0.05, 0.0435, -0.001, 0.16, 0.5, 0],
  [-0.018, 0.017, -0.023, 0.085, 0.047, 0.0405, 0, 0.18, 0.5, 0],
  [-0.052, 0.02, -0.0495, 0.0995, 0.0415, 0.0375, 0, 0.21, 0.5, 0],
  [-0.088, 0.022, -0.0615, 0.1105, 0.0375, 0.036, 0, 0.25, 0.48, 0],
  [-0.125, 0.021, -0.0665, 0.117, 0.0355, 0.035, 0, 0.3, 0.46, 0.002],
  [-0.158, 0.021, -0.069, 0.1205, 0.0345, 0.034, 0, 0.36, 0.45, 0.004],
  [-0.1745, 0.03, -0.0697, 0.1225, 0.0335, 0.0333, 0, 0.42, 0.45, 0.007],
  [-0.1795, 0.048, -0.0702, 0.1238, 0.0328, 0.0325, 0, 0.46, 0.45, 0.01],
  [-0.1785, 0.07, -0.0706, 0.1248, 0.0322, 0.032, 0, 0.48, 0.45, 0.0135],
  [-0.1745, 0.092, -0.071, 0.1256, 0.0318, 0.0318, 0, 0.5, 0.45, 0.0175],
  [-0.1715, 0.107, -0.0714, 0.1262, 0.0318, 0.0318, 0, 0.5, 0.45, 0.021],
];
const COLLAR = RINGS.length - 1;

/** Smooth value of a column of `RINGS` between the rings. */
function ringAt(col: number, u: number): number {
  const i = Math.min(COLLAR - 1, Math.max(0, Math.floor(u)));
  const f = Math.min(1, Math.max(0, u - i));
  const at = (k: number) => RINGS[Math.min(COLLAR, Math.max(0, k))][col];
  const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  const m1 = (p2 - p0) / 2;
  const m2 = (p3 - p1) / 2;
  const f2 = f * f;
  const f3 = f2 * f;
  return (2 * f3 - 3 * f2 + 1) * p1 + (f3 - 2 * f2 + f) * m1 + (3 * f2 - 2 * f3) * p2 + (f3 - f2) * m2;
}

/** The skin of the foot itself, before anything is laid on it. */
function skinPoint(u: number, a: number, out = new THREE.Vector3()): THREE.Vector3 {
  const r = (c: number) => ringAt(c, u);
  const t = (1 - Math.cos(Math.PI * Math.min(1, Math.abs(a)))) / 2;
  const p = r(7);
  const e = r(8);
  const peak = p / (p + e);
  const s = (Math.pow(t, p) * Math.pow(1 - t, e)) / (Math.pow(peak, p) * Math.pow(1 - peak, e));
  const w = a >= 0 ? r(4) : r(5);
  const y = r(1) + (r(3) - r(1)) * t - r(9) * 4 * t * (1 - t);
  return out.set(r(0) + (r(2) - r(0)) * t, y, r(6) + Math.sign(a) * w * s);
}

const _u0 = new THREE.Vector3();
const _u1 = new THREE.Vector3();
const _a0 = new THREE.Vector3();
const _a1 = new THREE.Vector3();
function skinNormal(u: number, a: number, out = new THREE.Vector3()): THREE.Vector3 {
  const k = Math.min(0.985, Math.max(-0.985, a));
  skinPoint(Math.max(0, u - 0.04), k, _u0);
  skinPoint(Math.min(COLLAR, u + 0.04), k, _u1);
  skinPoint(u, k - 0.012, _a0);
  skinPoint(u, k + 0.012, _a1);
  return out.crossVectors(_u1.sub(_u0), _a1.sub(_a0)).normalize().negate();
}

const { smoothstep } = THREE.MathUtils;

/** Where the opening over the tongue starts, and its edge (|a|) on each side: wider at the ankle, further over on the outside. */
const THROAT = 5.15;
function throatEdge(u: number, side: number): number {
  const k = smoothstep(u, THROAT - 0.35, THROAT + 1.6);
  const open = side > 0 ? 0.2 : 0.235;
  const shut = 0.985;
  return shut - (shut - (1 - open)) * k - 0.05 * smoothstep(u, 9, COLLAR);
}
/** How far the upper stands off the tongue. */
const UPPER = 0.0021;
/** The heel cup: a hard shell over the back of the shoe. */
const CUP_U = 9.6;
const CUP_A = 0.45;
const CUP_TOP = COLLAR - 0.75;
/** The bumper round the toe. */
const TOE_U = 2.6;
const TOE_A = 0.3;

/** A point on the finished shoe, `lift` metres off it. */
function on(u: number, a: number, lift = 0): { p: THREE.Vector3; n: THREE.Vector3 } {
  const n = skinNormal(u, a);
  const cover = u > THROAT && Math.abs(a) > throatEdge(u, Math.sign(a)) ? 0 : UPPER;
  return { p: skinPoint(u, a).addScaledVector(n, cover + lift), n };
}

/** The upper: tongue, sides, toe bumper and heel cup in one skin, shaded per panel. */
function upper(hi: boolean): THREE.BufferGeometry {
  const us: number[] = [];
  if (hi) {
    us.push(0, 0.3, 0.7, 1.15, 1.65, 2.15, TOE_U, TOE_U + 0.02, 3.1, 3.7, 4.3, 4.8, 5.1, 5.18, 5.5, 5.9, 6.4, 6.9, 7.5, 8.1, 8.7, 9.2, CUP_U - 0.02, CUP_U, 10.2, 10.8, 11.4, 12, 12.7, 13.4, CUP_TOP, CUP_TOP + 0.02, COLLAR);
  } else {
    for (let i = 0; i <= q(0, 9); i++) us.push((i / q(0, 9)) * COLLAR);
  }
  // Columns from the sole (0) over the side to the top (1), the same on both sides; one falls on each panel edge.
  const flat = hi ? [0, 0.1, 0.2, TOE_A, TOE_A + 0.003, 0.37, CUP_A, CUP_A + 0.004, 0.54, 0.64, 0.75, 0.87, 0.97] : [0, 0.3, 0.62, 1];
  const pos: number[] = [];
  const idx: number[] = [];
  /** Shade of every triangle, in the order of `idx`. */
  const shades: number[] = [];
  const nrm = new THREE.Vector3();
  const p = new THREE.Vector3();
  const row: { a: number; lift: number }[][] = us.map((u) => {
    const half = (side: number): { a: number; lift: number }[] => {
      if (!hi) return flat.map((f) => ({ a: side * f, lift: UPPER * 0.7 }));
      const edge = throatEdge(u, side);
      const open = smoothstep(u, THROAT - 0.05, THROAT + 0.03);
      const cols = flat.map((f) => {
        const a = f <= CUP_A + 0.01 ? f : CUP_A + (f - CUP_A) * ((edge - CUP_A) / (0.97 - CUP_A));
        const raised = (u >= CUP_U && u <= CUP_TOP && f <= CUP_A) || (u <= TOE_U && f <= TOE_A);
        return { a: side * a, lift: UPPER + (raised ? 0.0011 : 0) };
      });
      // The rolled edge of the upper, the step down to the tongue, and the tongue.
      cols.push({ a: side * (edge + 0.008), lift: UPPER * (1 - 0.35 * open) });
      cols.push({ a: side * (edge + 0.012), lift: UPPER * (1 - open) });
      cols.push({ a: side * (edge + (1 - edge) * 0.55), lift: UPPER * (1 - open) + 0.0006 * open });
      cols.push({ a: side, lift: UPPER * (1 - open) + 0.0012 * open });
      return cols;
    };
    // Round the ring: from the sole up the outside, down the inside.
    const outer = half(1);
    const inner = half(-1);
    return [...outer, ...inner.slice(1, -1).reverse()];
  });
  const n = row[0].length;
  us.forEach((u, i) => {
    for (const c of row[i]) {
      skinPoint(u, c.a, p).addScaledVector(skinNormal(u, c.a, nrm), c.lift);
      pos.push(p.x, p.y, p.z);
    }
  });
  const cols = flat.length;
  // Column of the outside half that position k round the ring mirrors.
  const colOf = (k: number) => (k < n / 2 + 1 ? k : n - k);
  const shade = (u0: number, u1: number, c: number): number => {
    if (!hi) return 1;
    if (u0 >= THROAT + 0.02 && c >= cols + 1) return TONGUE;
    if (u0 >= THROAT - 0.06 && c >= cols - 1) return SEAM;
    if (u0 >= CUP_U && u1 <= CUP_TOP && flat[c] < CUP_A) return HEEL_CUP;
    if (u1 <= TOE_U && flat[c] < TOE_A) return HEEL_CUP;
    return 1;
  };
  for (let i = 0; i + 1 < us.length; i++) {
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n;
      // Nothing under the foot: the sole covers it.
      if (us[i + 1] < 9.3 && Math.max(Math.abs(row[i][k].a), Math.abs(row[i][k2].a)) < 0.105) continue;
      const [a, b, c, d] = [i * n + k, i * n + k2, (i + 1) * n + k, (i + 1) * n + k2];
      idx.push(a, b, c, b, d, c);
      const tone = shade(us[i], us[i + 1], Math.min(colOf(k), colOf(k2)));
      shades.push(tone, tone);
    }
  }
  // The toe's tip.
  const tip = pos.length / 3;
  skinPoint(0, 0.5, p);
  pos.push(p.x + 0.0016, p.y - 0.001, ringAt(6, 0));
  for (let k = 0; k < n; k++) {
    idx.push(tip, (k + 1) % n, k);
    shades.push(hi ? HEEL_CUP : 1);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const out = paint(outward(g), WHITE, { crease: 0.75 });
  const col = out.getAttribute('color');
  for (let i = 0; i < col.count; i++) col.setXYZ(i, shades[Math.floor(i / 3)], shades[Math.floor(i / 3)], shades[Math.floor(i / 3)]);
  return out;
}

/** Triangles turned to face away from the shoe's own middle line. */
function outward(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  const idx = g.getIndex()!;
  let vol = 0;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const mid = v3(-0.04, 0.05);
  for (let t = 0; t < idx.count; t += 3) {
    a.fromBufferAttribute(p, idx.getX(t)).sub(mid);
    b.fromBufferAttribute(p, idx.getX(t + 1)).sub(mid);
    c.fromBufferAttribute(p, idx.getX(t + 2)).sub(mid);
    vol += a.dot(b.cross(c));
  }
  if (vol < 0) for (let t = 0; t < idx.count; t += 3) {
    const k = idx.getX(t + 1);
    idx.setX(t + 1, idx.getX(t + 2));
    idx.setX(t + 2, k);
  }
  return g;
}

/** Flat band laid on the shoe along (u, a) points. */
function band(path: [number, number][], samples: number, half: number, lift: number, thick = 0.0005): THREE.BufferGeometry {
  const T = new THREE.Vector3();
  const S = new THREE.Vector3();
  const pts = curve(path.map(([u, a]) => v3(u, a * 10)), samples).map((s) => on(s.x, s.y / 10, lift));
  const rings = pts.map(({ p, n }, i) => {
    T.subVectors(pts[Math.min(pts.length - 1, i + 1)].p, pts[Math.max(0, i - 1)].p).normalize();
    S.crossVectors(n, T).normalize();
    const c = (s: number, h: number) => p.clone().addScaledVector(S, s * half).addScaledVector(n, h);
    return [c(1, -0.0012), c(0.82, thick), c(-0.82, thick), c(-1, -0.0012)];
  });
  return loft(rings, true, true);
}

/** Round wire through points. */
function wire(points: THREE.Vector3[], r: number, sides = 4): THREE.BufferGeometry {
  const T = new THREE.Vector3();
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const shape = outline(sides, 2);
  return loft(points.map((p, i) => {
    T.subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
    A.set(0, 1, 0).addScaledVector(T, -T.y).normalize();
    B.crossVectors(T, A);
    return shape.map(([c, s]) => p.clone().addScaledVector(A, c * r).addScaledVector(B, s * r));
  }), true, true);
}

/** Stands a model built along +y on the shoe at (u, a), its x axis toward the toe. */
function stand(g: THREE.BufferGeometry, u: number, a: number, lift: number): THREE.BufferGeometry {
  const { p, n } = on(u, a, lift);
  const x = v3(1, 0, 0).addScaledVector(n, -n.x).normalize();
  const z = new THREE.Vector3().crossVectors(x, n);
  return g.applyMatrix4(new THREE.Matrix4().makeBasis(x, n, z).setPosition(p));
}

/** Closing dial: a base, a grooved knob and a metal cap. */
function dial(u: number, a: number): THREE.BufferGeometry[] {
  const teeth = 14;
  const knob: THREE.Vector3[][] = [0, 0.0034, 0.0046].map((y, i) =>
    Array.from({ length: teeth * 2 }, (_, k) => {
      const r = (k % 2 ? 0.0079 : 0.0088) - (i === 2 ? 0.0011 : 0);
      const f = (k / (teeth * 2)) * Math.PI * 2;
      return v3(Math.cos(f) * r, y, Math.sin(f) * r);
    }));
  return [
    paint(stand(new THREE.CylinderGeometry(0.0094, 0.0108, 0.0032, 16).translate(0, 0.0006, 0), u, a, 0), 0x17181b, { crease: 0.6 }),
    paint(stand(loft(knob, false, true).translate(0, 0.002, 0), u, a, 0), 0x2b2d32, { crease: 0.35 }),
    paint(stand(new THREE.CylinderGeometry(0.0052, 0.0058, 0.0009, 14).translate(0, 0.0069, 0), u, a, 0), 0xb9bec6, { crease: 0.5 }),
  ];
}

/** Wires from a dial over the tongue: out to a guide on the inside, back, and out again. */
function laces(dialU: number, dialA: number, us: [number, number, number]): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const inA = (u: number) => -(throatEdge(u, -1) - 0.028);
  const outA = (u: number) => throatEdge(u, 1) - 0.03;
  const cross = (u0: number, a0: number, u1: number, a1: number) => {
    // Over the top of the foot: past |a| = 1 the wire comes down the other side.
    const from = a0 < 0 ? a0 + 2 : a0;
    const to = a1 < 0 ? a1 + 2 : a1;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const f = i / 8;
      const a = from + (to - from) * f;
      const over = smoothstep(f, 0, 0.18) * smoothstep(1 - f, 0, 0.18);
      pts.push(on(u0 + (u1 - u0) * f, a > 1 ? a - 2 : a, 0.001 + 0.0024 * over).p);
    }
    out.push(paint(wire(pts, 0.0008), 0x9aa0a8, { crease: 1.2 }));
  };
  const [a, b, c] = us;
  cross(dialU, dialA - 0.03, a, inA(a));
  cross(a, inA(a), b, outA(b));
  cross(b, outA(b), c, inA(c));
  const guide = (u: number, at: number) => paint(stand(new THREE.BoxGeometry(0.0105, 0.0026, 0.0052).translate(0, 0.0008, 0), u, at, 0), 0x1a1b1e, { crease: 0.4 });
  out.push(guide(a, inA(a) + 0.012), guide(b, outA(b) - 0.012), guide(c, inA(c) + 0.012));
  return out;
}

/** Rows of small round holes that let the air in, as dark dots on the leather. */
function holes(): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const dot = (u: number, a: number, r: number) => out.push(paint(stand(new THREE.CircleGeometry(r, 6).rotateX(-Math.PI / 2), u, a, 0.00022), 0x101113));
  for (const side of [1, -1]) {
    for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) dot(3.05 + i * 0.3 + k * 0.14, side * (0.56 + k * 0.075), 0.00115);
    for (let i = 0; i < 4; i++) dot(7.9 + i * 0.42, side * (0.5 + i * 0.035), 0.00115);
  }
  // Two slots over the toes, where the wind goes in.
  for (const a of [0.87, -0.87]) out.push(paint(band([[2.75, a], [3.3, a * 0.995], [3.9, a * 1.01]], 5, 0.0011, 0.0003, 0.0002), 0x0c0d0f, { crease: 0.5 }));
  return out;
}

/** Outline of the sole: x, half width outside and inside, middle, underside, top. */
const SOLE: readonly (readonly number[])[] = [
  [-0.1805, 0.008, 0.008, 0, 0.0155, 0.03],
  [-0.1765, 0.0205, 0.02, 0, 0.0105, 0.0325],
  [-0.166, 0.029, 0.028, 0, 0.0085, 0.0315],
  [-0.148, 0.0335, 0.032, 0, 0.008, 0.029],
  [-0.12, 0.0345, 0.0325, 0, 0.0095, 0.0275],
  [-0.09, 0.0345, 0.031, 0, 0.0125, 0.0275],
  [-0.055, 0.0385, 0.0325, 0, 0.0125, 0.0262],
  [-0.02, 0.0455, 0.0385, 0, 0.0108, 0.0238],
  [0.015, 0.0498, 0.0432, -0.001, 0.01, 0.0222],
  [0.047, 0.0486, 0.0432, -0.003, 0.0103, 0.0225],
  [0.076, 0.0428, 0.0378, -0.006, 0.0122, 0.0245],
  [0.0965, 0.0328, 0.0293, -0.0095, 0.0148, 0.0272],
  [0.1085, 0.021, 0.02, -0.0115, 0.0175, 0.0298],
  [0.1145, 0.011, 0.0105, -0.012, 0.0215, 0.0315],
];

function sole(hi: boolean): THREE.BufferGeometry[] {
  const rows = hi ? SOLE : SOLE.filter((_, i) => i % 3 === 1 || i === 0 || i === SOLE.length - 1);
  // Half a section: under, edge, the wall leaning in, the top edge against the upper.
  const half: [number, number][] = hi ? [[0.55, 0], [0.86, 0.06], [1.02, 0.42], [1.045, 0.8], [1.0, 1]] : [[0.8, 0], [1.03, 1]];
  const rings = rows.map(([x, wo, wi, zc, y0, y1]) => [
    ...half.map(([w, h]) => v3(x, y0 + (y1 - y0) * h, zc + wo * w)),
    ...[...half].reverse().map(([w, h]) => v3(x, y0 + (y1 - y0) * h, zc - wi * w)),
  ]);
  const plate = paint(loft(rings, true, true), 0x17181b, { crease: 0.6 });
  if (!hi) return [plate];
  const out = [plate];
  const pad = (from: number, to: number, w: number, drop: number, color: number) => {
    const n = 5;
    const at = (x: number, c: number) => {
      let i = 1;
      while (i < SOLE.length - 1 && SOLE[i][0] < x) i++;
      const f = (x - SOLE[i - 1][0]) / (SOLE[i][0] - SOLE[i - 1][0]);
      return SOLE[i - 1][c] + (SOLE[i][c] - SOLE[i - 1][c]) * f;
    };
    const r = Array.from({ length: n + 1 }, (_, i) => {
      const x = from + ((to - from) * i) / n;
      const y = at(x, 4);
      const e = 1 - 0.35 * Math.abs((2 * i) / n - 1) ** 3;
      const zo = at(x, 3) + at(x, 1) * w * e;
      const zi = at(x, 3) - at(x, 2) * w * e;
      return [v3(x, y + 0.004, zo), v3(x, y - drop, zo * 0.94), v3(x, y - drop, zi * 0.94), v3(x, y + 0.004, zi)];
    });
    out.push(paint(loft(r, true, true), color, { crease: 0.4 }));
  };
  // Rubber under the heel and the toe, and the air intake ahead of the cleat.
  pad(-0.172, -0.13, 0.86, 0.0032, 0x3a3c42);
  pad(0.088, 0.111, 0.8, 0.0026, 0x3a3c42);
  out.push(paint(new THREE.BoxGeometry(0.004, 0.002, 0.03).translate(0.078, 0.0118, -0.006), 0x050506, { crease: 0.3 }));
  // Bright line where the sole meets the upper on the outside of the arch.
  return out;
}

/** Three-bolt cleat: a wide nose at the front, a tail at the back, soft corners that grip the floor. */
function cleat(): THREE.BufferGeometry[] {
  const shape = (pts: [number, number][], h: number, y: number) => {
    const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
    return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, y + h, 0);
  };
  const out = [
    paint(shape([[0.037, 0.0115], [0.031, 0.0195], [0.006, 0.0285], [-0.012, 0.0275], [-0.026, 0.0155], [-0.026, -0.0155], [-0.012, -0.0275], [0.006, -0.0285], [0.031, -0.0195], [0.037, -0.0115]], 0.0075, 0.0042), 0x8d9299, { crease: 0.4 }),
  ];
  for (const s of [1, -1]) {
    out.push(paint(new THREE.BoxGeometry(0.013, 0.0052, 0.0065).rotateY(s * 0.35).translate(0.009, 0.0068, s * 0.0275), 0xb3261e, { crease: 0.3 }));
    out.push(paint(new THREE.BoxGeometry(0.009, 0.0052, 0.012).rotateY(-s * 0.5).translate(-0.0225, 0.0068, s * 0.0175), 0xb3261e, { crease: 0.3 }));
  }
  return out;
}

/** The pedal body as it was. */
const pedal = (): THREE.BufferGeometry[] => [
  paint(new THREE.BoxGeometry(0.078, 0.014, 0.072).translate(0.004, -0.003, 0), 0x222328, { crease: 0.4 }),
  paint(new THREE.BoxGeometry(0.028, 0.01, 0.058).translate(0.046, 0.002, 0), 0x222328, { crease: 0.4 }),
];

/** Padded collar: rolls over the edge and down inside the shoe. */
function collar(hi: boolean): THREE.BufferGeometry {
  const n = hi ? 32 : 10;
  const rings = [
    { u: COLLAR, k: 0, y: 0 },
    { u: COLLAR, k: 0.03, y: 0.0022 },
    { u: COLLAR, k: 0.12, y: 0.0024 },
    { u: COLLAR, k: 0.19, y: -0.002 },
    { u: COLLAR, k: 0.24, y: -0.016 },
  ].filter((_, i) => hi || i === 0 || i >= 3);
  const mid = skinPoint(COLLAR, 0).add(skinPoint(COLLAR, 1)).multiplyScalar(0.5);
  const nrm = new THREE.Vector3();
  const g = loft(rings.map((r) => Array.from({ length: n }, (_, i) => {
    const f = (i / n) * 2;
    const a = f <= 1 ? f : f - 2;
    const p = skinPoint(r.u, a).addScaledVector(skinNormal(r.u - 0.3, a, nrm), UPPER);
    p.x += (mid.x - p.x) * r.k;
    p.z += (mid.z - p.z) * r.k * 1.6;
    p.y += r.y;
    return p;
  })), false, false);
  return g;
}

/** The ankle in its sock, from inside the shoe up to the joint the shin turns on. */
function ankle(): THREE.BufferGeometry[] {
  return [new THREE.SphereGeometry(1, q(18, 8), q(12, 5)).scale(0.05, 0.045, 0.0305).translate(-0.1195, 0.081, 0)];
}

/**
 * One shoe with its cleat and pedal. `side` 1 is the right foot; the left is its mirror image, so
 * the dials are on the outside of both.
 */
export function buildShoe(detail: Detail, side: 1 | -1, withPedal = true): Model {
  return atDetail(detail, () => {
    const hi = detail === 0;
    const skin: THREE.BufferGeometry[] = [upper(hi)];
    const hard: THREE.BufferGeometry[] = [...sole(hi)];
    const inner = paint(collar(hi), WHITE, { crease: 1 });
    // The rolled edge is the shoe's own colour, the lining inside is dark.
    const y = inner.getAttribute('position');
    const c = inner.getAttribute('color');
    for (let i = 0; i < c.count; i += 3) {
      const deep = hi && i < c.count * 0.25 ? SEAM : LINING;
      for (let v = 0; v < 3 && i + v < y.count; v++) c.setXYZ(i + v, deep, deep, deep);
    }
    skin.push(inner);
    if (hi) {
      // Welded support lines from the sole to the dials, and one along the outside of the toe box.
      const line = (path: [number, number][], half: number, k: number) => {
        const g = paint(band(path, 10, half, 0), new THREE.Color(k, k, k), { crease: 0.7 });
        skin.push(g);
      };
      for (const s of [1, -1]) {
        // Support straps under the dials, wide where they leave the sole.
        line([[5.75, s * 0.2], [6.1, s * 0.4], [6.3, s * 0.58], [6.2, s * (throatEdge(6.2, s) - 0.05)]], 0.0034, PANEL);
        line([[7.0, s * 0.22], [7.6, s * 0.42], [8.0, s * 0.58], [8.1, s * (throatEdge(8.1, s) - 0.05)]], 0.0034, PANEL);
        // Edge of the shell from the front of the tongue round the ball of the foot, and the welt over the sole.
        line([[4.75, s * 0.965], [4.6, s * 0.8], [4.75, s * 0.62], [5.1, s * 0.45], [5.3, s * 0.3], [5.35, s * 0.19]], 0.0008, SEAM);
        line([[2.7, s * 0.33], [3.8, s * 0.345], [4.9, s * 0.315], [5.6, s * 0.25]], 0.0008, SEAM);
        // Piping along the collar.
        line([[13.6, s * 0.12], [13.7, s * 0.35], [13.75, s * 0.55], [13.6, s * 0.7]], 0.0009, SEAM);
      }
      hard.push(...dial(6.05, throatEdge(6.05, 1) - 0.085), ...dial(8.35, throatEdge(8.35, 1) - 0.11));
      hard.push(...laces(6.05, throatEdge(6.05, 1) - 0.085, [5.62, 5.45, 5.32]));
      hard.push(...laces(8.35, throatEdge(8.35, 1) - 0.11, [7.7, 7.2, 6.75]));
      hard.push(...holes());
      // Loop to pull the shoe on by.
      const loop = curve([v3(-0.176, 0.094, 0), v3(-0.1802, 0.104, 0), v3(-0.1812, 0.1135, 0), v3(-0.1768, 0.1195, 0), v3(-0.1705, 0.1165, 0), v3(-0.168, 0.108, 0)], 10);
      hard.push(paint(sweep(loop, () => [0.0052, 0.0009], { sides: 6, exp: 5 }), 0x24262b, { crease: 0.8 }));
      hard.push(...cleat());
    } else {
      hard.push(paint(new THREE.BoxGeometry(0.052, 0.009, 0.046).translate(0.006, 0.008, 0), 0x8d9299, { crease: 0.4 }));
    }
    if (withPedal) hard.push(...pedal());
    const model: Model = [
      { geom: merge(skin), mat: 'gloss', tint: 'shoes' },
      { geom: merge(hard), mat: 'gloss' },
      { geom: merge(ankle().map((g) => paint(g, WHITE, { crease: 1.2 }))), mat: 'cloth', tint: 'socks' },
    ];
    if (side < 0) for (const part of model) mirror(part.geom);
    return model;
  });
}

/** A trainer on the same foot, for people who do not ride: cloth upper, laces, thick rubber sole that stands on `TRAINER_Y`. */
export function buildTrainer(detail: Detail, side: 1 | -1): Model {
  return atDetail(detail, () => {
    const us = detail === 0 ? [0, 0.35, 0.8, 1.4, 2.1, 2.9, 3.7, 4.5, 5.3, 6.2, 7.1, 8, 9, 10, 11, 12, 13, 13.6] : detail === 1 ? [0, 1.1, 2.9, 5.2, 7.5, 10, 13.2] : [0, 2.9, 7.5, 13.2];
    const n = q(24, 8);
    const nrm = new THREE.Vector3();
    const rings = us.map((u) => Array.from({ length: n }, (_, i) => {
      const f = (i / n) * 2;
      const a = f <= 1 ? f : f - 2;
      return skinPoint(u, a).addScaledVector(skinNormal(Math.max(0.3, u), a, nrm), u < 0.5 ? 0.002 : 0.0035);
    }));
    const upperSkin = paint(loft(rings, true, true), WHITE, { crease: 0.9 });
    const rows = detail === 0 ? SOLE : SOLE.filter((_, i) => i % 3 === 1 || i === 0 || i === SOLE.length - 1);
    const sole = loft(rows.map(([x, wo, wi, zc]) => {
      const k = x > 0.1 ? 1.16 : 1.1;
      const lift = Math.max(0, x - 0.07) * 0.22 + Math.max(0, -0.16 - x) * 0.3;
      const pts: [number, number][] = detail === 0 ? [[0.86, 0], [1, 0.2], [1.02, 0.62], [0.97, 1]] : [[0.94, 0], [1, 1]];
      const at = (s: number, [w, h]: [number, number]) => v3(x * (x > 0 ? 1.03 : 1.015), TRAINER_Y + lift + (0.029 + 0.006 * smoothstep(-x, 0.02, 0.15)) * h, zc + s * (s > 0 ? wo : wi) * k * w);
      return [...pts.map((p) => at(1, p)), ...[...pts].reverse().map((p) => at(-1, p))];
    }), true, true);
    const white: THREE.BufferGeometry[] = [paint(sole, 0xefece4, { crease: 0.6 })];
    if (detail === 0) for (const u of [5.5, 6.3, 7.1, 7.9, 8.7]) white.push(paint(stand(new THREE.BoxGeometry(0.0065, 0.004, 0.042 - (u - 5.5) * 0.002), u, 1, 0.001), 0xf7f6f1, { crease: 0.5 }));
    const model: Model = [
      { geom: upperSkin, mat: 'matte', tint: 'shoes' },
      { geom: merge(white), mat: 'matte' },
      { geom: merge(ankle().map((g) => paint(g, WHITE, { crease: 1.2 }))), mat: 'cloth', tint: 'socks' },
    ];
    if (side < 0) for (const part of model) mirror(part.geom);
    return model;
  });
}
/** Height of the ground under a trainer, and under a race shoe's sole, in the foot frame. */
export const TRAINER_Y = 0.006;

/** Mirror image across the foot's middle plane, faces still outward. */
function mirror(g: THREE.BufferGeometry): void {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const c = g.getAttribute('color');
  for (let i = 0; i < p.count; i++) {
    p.setZ(i, -p.getZ(i));
    n.setZ(i, -n.getZ(i));
  }
  const swap = (at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number, k: number) => {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    at.setXYZ(i, at.getX(k), at.getY(k), at.getZ(k));
    at.setXYZ(k, x, y, z);
  };
  for (let i = 0; i + 2 < p.count; i += 3) for (const at of [p, n, c]) swap(at, i + 1, i + 2);
}
