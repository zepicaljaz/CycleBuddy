import * as THREE from 'three';
import { prepare, type Prepared } from './batch';
import { buildBody, buildCarWheel, CarShape, ESTATE_SPEC, faceOut } from './cars';
import { atDetail, curve, merge, paint, q, sweep, tube, v3 } from './geometry';
import type { Model } from './materials';

/** Body colour per race: red in career races, blue in Hill Climb races. */
export const ORGANIZER_PAINT = { career: 0xc62a1f, hillclimb: 0x1f4fa8 } as const;
export type OrganizerLivery = keyof typeof ORGANIZER_PAINT;

const WHITE = 0xf3f3f0;
const YELLOW = 0xf2c000;
const DARK = 0x16171a;
const GREY = 0x8e9197;
const JACKET = 0x2b2e35;
const SKIN = 0xd6a47e;
const AMBER = new THREE.Color(1.2, 0.3, 0);

function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
}

/** Bottom of the side livery, just above the dark sill trim. */
const BAND_LOW = 0.4;
const BAND_HIGH = 0.57;
const EDGE = 0.035;
const DIAG_W = 0.3;
const DIAG_TOP = 0.95;
/** Front edge of the white diagonal over the rear wheel, leaning back as it rises. */
const diag = (y: number) => -0.68 - (y - BAND_LOW) * 0.75;

/** Patches on one side of the body; points that would fall into a wheel arch sit on its edge. */
function sideDecal(S: CarShape, side: number, nu: number, nv: number, f: (u: number, v: number) => [number, number], lift: number) {
  return faceOut(S.decal(nu, nv, (u, v) => {
    const [x, y] = f(u, v);
    return [v3(x, Math.max(y, S.bot(x) + 0.03), side * 3), v3(0, 0, -side)];
  }, lift), v3(0, 0, side));
}

function topDecal(S: CarShape, nu: number, nv: number, f: (u: number, v: number) => [number, number], lift: number) {
  return faceOut(S.decal(nu, nv, (u, v) => {
    const [x, z] = f(u, v);
    return [v3(x, 3, z), v3(0, -1, 0)];
  }, lift), v3(0, 1, 0));
}

const span = (a: number, b: number, t: number) => a + (b - a) * t;

/** White and yellow race livery, a yellow number board reading 01 and the yellow windscreen banner. */
function livery(S: CarShape): { white: THREE.BufferGeometry[]; yellow: THREE.BufferGeometry[]; dark: THREE.BufferGeometry[] } {
  const white: THREE.BufferGeometry[] = [];
  const yellow: THREE.BufferGeometry[] = [];
  const dark: THREE.BufferGeometry[] = [];
  const bandFront = S.front - S.arch - 0.02;
  for (const side of [-1, 1]) {
    white.push(sideDecal(S, side, q(40, 16), 3, (u, v) => {
      const y = span(BAND_LOW, BAND_HIGH, v);
      return [span(diag(y) - DIAG_W, bandFront, u), y];
    }, 0.0005));
    yellow.push(sideDecal(S, side, q(40, 16), 1, (u, v) => {
      const y = span(BAND_HIGH, BAND_HIGH + EDGE, v);
      return [span(diag(y), bandFront, u), y];
    }, 0.0008));
    white.push(sideDecal(S, side, 3, q(14, 6), (u, v) => {
      const y = span(BAND_LOW, DIAG_TOP, v);
      return [span(diag(y) - DIAG_W, diag(y), u), y];
    }, 0.0005));
    yellow.push(sideDecal(S, side, 1, q(10, 5), (u, v) => {
      const y = span(BAND_HIGH, DIAG_TOP, v);
      return [span(diag(y), diag(y) + EDGE, u), y];
    }, 0.0008));
    yellow.push(sideDecal(S, side, 1, q(12, 6), (u, v) => {
      const y = span(BAND_LOW, DIAG_TOP, v);
      return [span(diag(y) - DIAG_W - EDGE, diag(y) - DIAG_W, u), y];
    }, 0.0008));

    // Number board on the front door. Seen from either side the digits read 01, front to back on the right.
    const [b0, b1] = [0.12, 0.44];
    const bx = (t: number) => (side > 0 ? span(b0, b1, t) : span(b1, b0, t));
    const rect = (t0: number, t1: number, y0: number, y1: number, lift: number) =>
      sideDecal(S, side, 1, 1, (u, v) => [bx(span(t0, t1, u)), span(y0, y1, v)], lift);
    yellow.push(rect(0, 1, 0.63, 0.86, 0.0012));
    for (const [t0, t1, y0, y1] of [
      [0.16, 0.44, 0.67, 0.695], [0.16, 0.44, 0.795, 0.82], [0.16, 0.22, 0.67, 0.82], [0.38, 0.44, 0.67, 0.82],
      [0.62, 0.69, 0.67, 0.82], [0.55, 0.62, 0.78, 0.82],
    ]) dark.push(rect(t0, t1, y0, y1, 0.0022));
    // Sponsor board on the rear door.
    white.push(sideDecal(S, side, 1, 1, (u, v) => [span(-0.8, -0.44, u), span(0.72, 0.82, v)], 0.0012));
  }

  // Bonnet stripes, white with yellow edges.
  for (const side of [-1, 1]) {
    const run = (f0: number, f1: number) => topDecal(S, q(16, 8), 1, (u, v) => {
      const x = span(1.08, 2.12, u);
      return [x, side * S.width(x) * span(f0, f1, v)];
    }, 0.0006);
    white.push(run(0.5, 0.65));
    yellow.push(run(0.65, 0.69), run(0.46, 0.5));
  }

  // Banner across the top of the windscreen, laid along the glass.
  const [[bx0, by0], [tx, ty]] = ESTATE_SPEC.screen;
  const along = v3(tx - bx0, ty - by0).normalize();
  const out = v3(along.y, -along.x);
  if (out.y < 0) out.negate();
  yellow.push(faceOut(S.decal(q(10, 5), 2, (u, v) => {
    const f = span(0.8, 0.95, v);
    const x = span(bx0, tx, f);
    const y = span(by0, ty, f);
    const halfZ = S.cabinHalf(x, f) * 0.84;
    return [v3(x, y, (u - 0.5) * 2 * halfZ).addScaledVector(out, 2), out.clone().negate()];
  }, 0.009), out));
  return { white, yellow, dark };
}

/** One racing spare wheel, axle along z: tyre, deep carbon rim, spokes and hub. */
function spareWheel(x: number, y: number, z: number, r: number): { rubber: THREE.BufferGeometry[]; carbon: THREE.BufferGeometry[]; metal: THREE.BufferGeometry[] } {
  const seg = q(28, 14);
  const rubber: THREE.BufferGeometry[] = [new THREE.TorusGeometry(r - 0.014, 0.014, q(6, 4), seg).translate(x, y, z)];
  const carbon: THREE.BufferGeometry[] = [new THREE.TorusGeometry(r - 0.05, 0.024, q(6, 4), seg).scale(1, 1, 0.75).translate(x, y, z)];
  const metal: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.022, 0.022, 0.1, 8).rotateX(Math.PI / 2).translate(x, y, z)];
  const spokes = q(16, 8);
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2;
    const dz = k % 2 ? 0.03 : -0.03;
    metal.push(tube(v3(x + Math.cos(a) * 0.02, y + Math.sin(a) * 0.02, z + dz), v3(x + Math.cos(a) * (r - 0.07), y + Math.sin(a) * (r - 0.07), z), 0.0035, 0.0035, 3, false));
  }
  return { rubber, carbon, metal };
}

/** The commissaire standing in the sunroof with a megaphone to his mouth, left elbow on the roof. */
function commissaire(x: number, yr: number, z: number): Model {
  const sph = (rx: number, ry: number, rz: number) => new THREE.SphereGeometry(1, q(12, 8), q(9, 6)).scale(rx, ry, rz);
  const arm = (pts: THREE.Vector3[], r: number) => sweep(curve(pts, q(8, 4)), () => [r, r], { sides: q(7, 5) });
  const jacket = [
    sph(0.13, 0.28, 0.2).translate(x, yr + 0.12, z),
    sph(0.1, 0.07, 0.17).translate(x, yr + 0.33, z),
    arm([v3(x, yr + 0.34, z - 0.16), v3(x + 0.1, yr + 0.24, z - 0.25), v3(x + 0.2, yr + 0.43, z - 0.08)], 0.045),
    arm([v3(x, yr + 0.34, z + 0.16), v3(x + 0.04, yr + 0.08, z + 0.32), v3(x + 0.3, yr + 0.05, z + 0.3)], 0.045),
  ];
  const skin = [
    new THREE.CylinderGeometry(0.045, 0.05, 0.1, q(8, 6)).translate(x, yr + 0.41, z),
    sph(0.1, 0.115, 0.095).translate(x + 0.01, yr + 0.52, z),
    sph(0.04, 0.035, 0.04).translate(x + 0.21, yr + 0.45, z - 0.06),
    sph(0.045, 0.03, 0.04).translate(x + 0.34, yr + 0.05, z + 0.3),
  ];
  const cap = [
    new THREE.SphereGeometry(1, q(12, 8), q(5, 3), 0, Math.PI * 2, 0, Math.PI / 2).scale(0.106, 0.075, 0.1).translate(x, yr + 0.56, z),
  ];
  const dark = [
    new THREE.CylinderGeometry(0.085, 0.085, 0.012, q(10, 6), 1, false, 0, Math.PI).scale(1.15, 1, 1).translate(x + 0.04, yr + 0.565, z),
    box(x + 0.1, x + 0.118, yr + 0.515, yr + 0.545, z - 0.07, z + 0.07),
  ];
  const horn = [
    tube(v3(x + 0.12, yr + 0.5, z - 0.04), v3(x + 0.44, yr + 0.53, z - 0.08), 0.028, 0.085, q(10, 6)),
    box(x + 0.18, x + 0.22, yr + 0.43, yr + 0.5, z - 0.07, z - 0.04),
  ];
  return [
    { geom: merge(jacket.map((g) => paint(g, JACKET, { crease: 1 }))), mat: 'cloth' },
    { geom: merge(skin.map((g) => paint(g, SKIN, { crease: 1 }))), mat: 'matte' },
    { geom: merge(cap.map((g) => paint(g, 0xe8e8e4, { crease: 1 }))), mat: 'satin' },
    { geom: merge(dark.map((g) => paint(g, DARK, { crease: 0.6 }))), mat: 'gloss' },
    { geom: merge(horn.map((g) => paint(g, 0xeeeeea, { crease: 0.9 }))), mat: 'satin' },
  ];
}

/** Organiser's estate, +x forward, ground at y = 0, wheels not included. Tint slots `paint` (body) and `brake`. */
function organizerModel(): Model {
  const S = new CarShape(ESTATE_SPEC);
  const model: Model = buildBody(ESTATE_SPEC, 0);
  return atDetail(0, () => {
    const { white, yellow, dark } = livery(S);
    const metal: THREE.BufferGeometry[] = [];
    const carbon: THREE.BufferGeometry[] = [];
    const rubber: THREE.BufferGeometry[] = [];
    const grey: THREE.BufferGeometry[] = [];
    const amber: THREE.BufferGeometry[] = [];
    const roofAt = (x: number) => S.roof(x);
    const railZ = (x: number) => S.cabinHalf(x, 1) * 0.82;

    // Crossbars on the roof rails: one for the light bar, two for the wheel trays.
    const bars = [-0.62, -1.16, -1.8];
    const barTop = (x: number) => roofAt(x) + 0.085;
    for (const x of bars) {
      const z = railZ(x) + 0.02;
      metal.push(box(x - 0.03, x + 0.03, roofAt(x) + 0.055, barTop(x), -z, z));
      for (const s of [-1, 1]) metal.push(box(x - 0.04, x + 0.04, roofAt(x) + 0.03, roofAt(x) + 0.07, s * z - 0.03, s * z + 0.03));
    }

    // Light bar: amber ends, a grey siren box in the middle, horn speakers front and back.
    const lx = bars[0];
    const ly = barTop(lx);
    metal.push(box(lx - 0.12, lx + 0.12, ly, ly + 0.05, -0.55, 0.55));
    for (const s of [-1, 1]) amber.push(box(lx - 0.11, lx + 0.11, ly + 0.05, ly + 0.15, s > 0 ? 0.22 : -0.55, s > 0 ? 0.55 : -0.22));
    grey.push(box(lx - 0.1, lx + 0.1, ly + 0.05, ly + 0.14, -0.22, 0.22));
    for (const dir of [1, -1]) {
      const z = dir * 0.1;
      grey.push(box(lx - 0.05, lx + 0.05, ly + 0.14, ly + 0.2, z - 0.05, z + 0.05));
      grey.push(new THREE.CylinderGeometry(0.08, 0.03, 0.18, 4, 1, false, Math.PI / 4).scale(1, 1, 0.7).rotateZ(-dir * Math.PI / 2).translate(lx + dir * 0.13, ly + 0.17, z));
    }

    // Two spare wheels side by side on trays, joined by a bar through the hubs.
    const wx = -1.48;
    const r = 0.34;
    const tray = barTop(bars[1]) + 0.03;
    const hub = tray + r;
    for (const z of [-0.3, 0.3]) {
      metal.push(box(bars[2] - 0.05, bars[1] + 0.05, tray - 0.03, tray, z - 0.035, z + 0.035));
      for (const dz of [-0.05, 0.05]) metal.push(box(wx - 0.015, wx + 0.015, tray, hub, z + dz - 0.01, z + dz + 0.01));
      const w = spareWheel(wx, hub, z, r);
      rubber.push(...w.rubber);
      carbon.push(...w.carbon);
      metal.push(...w.metal);
    }
    metal.push(tube(v3(wx, hub, -0.42), v3(wx, hub, 0.42), 0.012, 0.012, 6));

    // Open sunroof over the front seats, and the commissaire standing in it.
    dark.push(topDecal(S, 4, 4, (u, v) => [span(-0.36, 0.16, u), span(-0.4, 0.26, v)], 0.004));
    const px = -0.1;
    for (const part of commissaire(px, roofAt(px), -0.1)) model.push(part);

    model.push(
      { geom: merge([...white.map((g) => paint(g, WHITE, { crease: 0.7 })), ...yellow.map((g) => paint(g, YELLOW, { crease: 0.7 }))]), mat: 'carpaint' },
      { geom: merge(dark.map((g) => paint(g, DARK, { crease: 0.6 }))), mat: 'gloss' },
      { geom: merge(metal.map((g) => paint(g, 0x24262b, { crease: 0.6 }))), mat: 'metal' },
      { geom: merge(carbon.map((g) => paint(g, 0x1b1c20, { crease: 0.9 }))), mat: 'gloss' },
      { geom: merge(rubber.map((g) => paint(g, 0x1c1c1e, { crease: 0.9 }))), mat: 'rubber' },
      { geom: merge(grey.map((g) => paint(g, GREY, { crease: 0.6 }))), mat: 'satin' },
      { geom: merge(amber.map((g) => paint(g, AMBER, { crease: 0.6 }))), mat: 'glow' },
    );
    return model;
  });
}

let body: Prepared | null = null;
let wheel: Prepared | null = null;

/** The organiser's car body. Tint `paint` with `ORGANIZER_PAINT`. */
export function organizerCar(): Prepared {
  return (body ??= prepare(organizerModel()));
}

/** Road wheel with black rims, at `WHEEL_BASE_R`; place with `wheelMatrices(ESTATE_SPEC, ...)`. */
export function organizerWheel(): Prepared {
  if (!wheel) {
    const model = buildCarWheel(0).map((part) => {
      if (part.mat !== 'metal') return part;
      return { ...part, geom: paint(part.geom, 0x2a2c30, { crease: 0.9 }) };
    });
    wheel = prepare(model);
  }
  return wheel;
}
