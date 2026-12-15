import * as THREE from 'three';
import { prepare, type Prepared } from './batch';
import { loft, merge, paint, surface, v3 } from './geometry';
import type { Model } from './materials';
import { buildCarWheel, WHEEL_BASE_R } from './cars';

function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
}

/** Faceted rounded-rect ring — flat sides, short corner chamfers (reference low-poly look). */
function facetRing(x: number, y0: number, y1: number, hz: number, r: number, cn = 3): THREE.Vector3[] {
  const h = Math.max(0.05, y1 - y0);
  const yA = (y0 + y1) / 2 - h / 2;
  const yB = yA + h;
  const rr = Math.min(r, h * 0.45, hz * 0.45);
  const ring: THREE.Vector3[] = [];
  const corners: [number, number, number, number][] = [
    [yA + rr, hz - rr, -Math.PI / 2, 0],
    [yB - rr, hz - rr, 0, Math.PI / 2],
    [yB - rr, -(hz - rr), Math.PI / 2, Math.PI],
    [yA + rr, -(hz - rr), Math.PI, (Math.PI * 3) / 2],
  ];
  for (const [cy, cz, a0, a1] of corners) {
    for (let i = 0; i <= cn; i++) {
      const a = a0 + ((a1 - a0) * i) / cn;
      ring.push(v3(x, cy + rr * Math.sin(a), cz + rr * Math.cos(a)));
    }
  }
  return ring;
}

function sidePane(x0: number, x1: number, y0: number, y1: number, side: 1 | -1, W: number, d = 0.02): THREE.BufferGeometry {
  const z0 = side * (W - 0.004);
  const z1 = side * (W + d);
  return box(x0, x1, y0, y1, Math.min(z0, z1), Math.max(z0, z1));
}

const WHITE = 0xffffff;
const SKIRT = 0xa8acb2;
const HATCH = 0x9aa0a8;
const TRIM = 0x2a2c31;
const GLASS = 0x1a2026;

/**
 * Coachbuilt alcove motorhome — boxy low-poly, same language as the reference.
 * Hand-built throughout (no smooth traffic-van cab). +x forward, ground at y = 0.
 */
export function motorhomeModel(): Model {
  const X_REAR = -3.5;
  const X_WALL = 1.28;
  const X_BUNK = 3.0;
  const X_HOOD = 3.12;
  const X_NOSE = 3.52;

  const Y0 = 0.42;
  const Y_SKIRT = 0.88;
  const Y_BELT = 1.1;
  const Y_CAB = 2.0;
  const Y_WIN0 = 1.35;
  const Y_WIN1 = 2.15;
  const Y_ROOF = 2.78;
  const W = 1.06; // cab and coach flush
  const R = 0.17;

  const body: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const head: THREE.BufferGeometry[] = [];
  const tail: THREE.BufferGeometry[] = [];

  // ---- Coach + bunk: one shell, hard floor step at the wall (alcove) ----
  {
    const rings: THREE.Vector3[][] = [];
    const xs: number[] = [];
    for (let i = 0; i <= 8; i++) xs.push(X_REAR + ((X_WALL - 0.02 - X_REAR) * i) / 8);
    xs.push(X_WALL + 0.02);
    for (const x of [1.65, 2.1, 2.45, 2.65, 2.8, 2.9, 2.96, X_BUNK]) xs.push(x);

    for (const x of xs) {
      const rear = THREE.MathUtils.smoothstep(X_REAR + 0.28, X_REAR, x);
      const over = x > X_WALL ? 1 : 0;
      const nose = over ? THREE.MathUtils.smoothstep(2.5, X_BUNK, x) : 0;
      const yBot = over ? Y_CAB + nose * 0.18 : Y0;
      const yTop = Y_ROOF - rear * 0.07 - nose * 0.28;
      const y1 = Math.max(yBot + 0.22, yTop);
      const hz = W * (1 - rear * 0.012 - nose * 0.04);
      rings.push(facetRing(x, yBot, y1, hz, R * (1 - nose * 0.45) + rear * 0.04, 3));
    }
    body.push(loft(rings, true, true));
  }

  // ---- Boxy cab under the bunk (same faceted language) ----
  {
    const lower: THREE.Vector3[][] = [];
    for (const x of [X_WALL + 0.02, 1.75, 2.25, 2.7, X_HOOD, 3.28, 3.4, X_NOSE]) {
      const hood = THREE.MathUtils.smoothstep(2.65, X_NOSE, x);
      lower.push(facetRing(x, Y0 + hood * 0.05, THREE.MathUtils.lerp(Y_BELT, 0.68, hood), W * (1 - hood * 0.04), 0.1, 2));
    }
    body.push(loft(lower, true, true));

    const cabin: THREE.Vector3[][] = [];
    for (const x of [X_WALL + 0.02, 1.75, 2.25, 2.7]) {
      cabin.push(facetRing(x, Y_BELT - 0.02, Y_CAB - 0.02, W * 0.99, 0.1, 2));
    }
    body.push(loft(cabin, true, true));

    glass.push(
      surface(8, 6, (u, v) => {
        const x = X_HOOD - (X_HOOD - 2.7) * v;
        const y = Y_BELT + 0.02 + (Y_CAB - Y_BELT - 0.08) * v;
        const half = W * (0.92 - v * 0.03);
        return v3(x, y, (0.5 - u) * 2 * half);
      }),
    );
    for (const s of [-1, 1] as const) {
      glass.push(sidePane(1.55, 2.55, Y_BELT + 0.06, Y_CAB - 0.12, s, W));
    }
  }

  // ---- Coach glass ----
  glass.push(sidePane(1.7, 2.35, 2.15, 2.55, -1, W));
  glass.push(sidePane(1.7, 2.35, 2.15, 2.55, 1, W));
  glass.push(sidePane(-0.15, 1.05, Y_WIN0, Y_WIN1, -1, W));
  glass.push(sidePane(-2.55, -1.15, Y_WIN0, Y_WIN1, -1, W));
  glass.push(sidePane(0.35, 0.95, 1.55, 2.05, 1, W));
  glass.push(sidePane(-0.85, 0.2, Y_WIN0, Y_WIN1, 1, W));
  glass.push(sidePane(-2.55, -1.35, Y_WIN0, Y_WIN1, 1, W));
  glass.push(box(X_REAR - 0.02, X_REAR + 0.02, 1.45, 2.35, -0.72, 0.72));

  // ---- Door, skirt, hatches ----
  const door = box(0.15, 1.05, Y0 + 0.08, 2.2, W - 0.01, W + 0.025);
  trim.push(box(0.88, 0.98, 1.35, 1.48, W + 0.02, W + 0.04));
  const skirt = box(X_REAR + 0.03, X_WALL - 0.02, Y0 - 0.01, Y_SKIRT, -(W + 0.014), W + 0.014);
  const hatches = [
    sidePane(-2.8, -2.35, 0.52, 0.82, -1, W, 0.015),
    sidePane(-1.9, -1.45, 0.52, 0.82, -1, W, 0.015),
    sidePane(-0.7, -0.25, 0.52, 0.82, -1, W, 0.015),
    sidePane(-2.9, -2.2, 0.5, 0.95, 1, W, 0.015),
  ];

  // ---- Roof vents ----
  body.push(box(-0.55, 0.55, Y_ROOF - 0.01, Y_ROOF + 0.16, -0.45, 0.45));
  trim.push(box(-0.52, 0.52, Y_ROOF + 0.04, Y_ROOF + 0.14, 0.42, 0.48));
  trim.push(box(-0.52, 0.52, Y_ROOF + 0.04, Y_ROOF + 0.14, -0.48, -0.42));
  body.push(box(1.6, 2.05, Y_ROOF - 0.01, Y_ROOF + 0.07, -0.28, 0.28));
  body.push(box(-2.4, -1.95, Y_ROOF - 0.01, Y_ROOF + 0.07, -0.28, 0.28));

  // ---- Nose + mirrors + rear ----
  trim.push(box(X_NOSE - 0.03, X_NOSE + 0.012, 0.56, 0.82, -0.4, 0.4));
  for (const y of [0.62, 0.68, 0.74]) trim.push(box(X_NOSE + 0.005, X_NOSE + 0.014, y, y + 0.015, -0.36, 0.36));
  trim.push(box(X_NOSE - 0.05, X_NOSE + 0.02, 0.34, 0.5, -0.95, 0.95));
  for (const z of [-0.62, 0.62]) {
    head.push(box(X_NOSE - 0.02, X_NOSE + 0.018, 0.76, 0.94, z - 0.14, z + 0.14));
  }
  for (const s of [-1, 1] as const) {
    body.push(box(2.88, 3.02, 1.32, 1.5, s * (W + 0.01), s * (W + 0.15)));
    trim.push(box(2.94, 3.0, 1.25, 1.35, s * W, s * (W + 0.05)));
  }
  trim.push(box(X_REAR - 0.04, X_REAR + 0.04, 0.4, 0.7, -(W - 0.05), W - 0.05));
  for (const z of [-0.7, 0.7]) {
    tail.push(box(X_REAR - 0.03, X_REAR + 0.01, 0.72, 0.95, z - 0.16, z + 0.16));
    tail.push(box(X_REAR - 0.02, X_REAR + 0.01, 2.55, 2.68, z - 0.06, z + 0.06));
  }

  return [
    { geom: merge(body.map((g) => paint(g, WHITE, { crease: 0.88 }))), mat: 'carpaint', tint: 'paint' },
    {
      geom: merge([
        paint(skirt, SKIRT, { crease: 0.45 }),
        paint(door, 0xd8dce0, { crease: 0.4 }),
        ...hatches.map((g) => paint(g, HATCH, { crease: 0.35 })),
      ]),
      mat: 'gloss',
    },
    { geom: merge(glass.map((g) => paint(g, GLASS, { crease: 0.5 }))), mat: 'glass' },
    { geom: merge(trim.map((g) => paint(g, TRIM, { crease: 0.4 }))), mat: 'metal' },
    { geom: merge(head.map((g) => paint(g, new THREE.Color(3.1, 1.8, 0.35), { crease: 0.5 }))), mat: 'glow' },
    { geom: merge(tail.map((g) => paint(g, new THREE.Color(0.9, 0.05, 0.04), { crease: 0.5 }))), mat: 'glow' },
  ];
}

const parked = new Map<string, Prepared>();

/** Parked motorhome with wheels baked in. Tint slot `paint`. */
export function parkedMotorhome(): Prepared {
  let p = parked.get('mh-boxy');
  if (!p) {
    const model: Model = [...motorhomeModel()];
    const spec = { length: 7.1, width: 2.24, wheelbase: 4.15, overhang: 1.05, wheelR: 0.38 };
    const front = spec.length / 2 - spec.overhang;
    const rear = front - spec.wheelbase;
    const track = spec.width / 2 - 0.16;
    const s = spec.wheelR / WHEEL_BASE_R;
    const wheel = buildCarWheel(1);
    for (const x of [front, rear]) {
      for (const side of [-1, 1]) {
        const m = new THREE.Matrix4().makeScale(s, s, s);
        if (side < 0) m.multiply(new THREE.Matrix4().makeRotationY(Math.PI));
        m.setPosition(x, spec.wheelR, side * track);
        for (const part of wheel) model.push({ ...part, geom: part.geom.clone().applyMatrix4(m) });
      }
    }
    parked.set('mh-boxy', (p = prepare(model)));
  }
  return p;
}
