import * as THREE from 'three';
import { atDetail, merge, paint } from './geometry';
import type { HelmetId } from './helmets';
import type { Model } from './materials';
import { classicHelmet, CRANIUM, helmetInner, rimHeight, shellAngles } from './riderHead';

/*
 * Road helmets in the head frame of riderHead.ts (origin in the cranium, +x out of the face, +y up,
 * +z right). Metres. `classico` is the first one, from riderHead.ts. The other five are one of each
 * kind the professionals race in; no time trial helmets. All shapes and names (helmets.ts) are our
 * own; nothing is copied from a make.
 *
 * Each of the five is a surface over the head: every direction from the cranium's centre has one distance to
 * the outside. A direction is (phi, psi) in degrees: phi in the middle plane from the brow (19) over
 * the top (90) to the nape (198), psi out to the side (0 middle, 75 over the ear); one degree is
 * about 2.2 mm on the shell. The body is a stretched egg, cut off by planes at the back where the
 * kind asks for it. Openings are outlines in (phi, psi), mirrored left and right, cut out of the mesh
 * along their real edge (`Cutter`), with a rounded lip, a wall and a floor. The inside is the padded
 * skull (`helmetInner`), so every helmet fits the same head, straps, ears and glasses.
 */

const DEG = Math.PI / 180;
const C = new THREE.Vector3(CRANIUM.x, CRANIUM.y, 0);
const { clamp, lerp, smoothstep } = THREE.MathUtils;
type Pt = readonly [number, number];

/** An opening: its outline as [phi, psi] corners, how round they are, and how deep it goes. */
interface Vent {
  at: readonly Pt[];
  round: number;
  /** Least and most phi, least and most psi. */
  box: readonly [number, number, number, number];
  /** Depth at its front and back end: 0 on the surface, 1 on the head. */
  floor: readonly [number, number];
  /** Too small to see from a few metres away. */
  small?: boolean;
}

/** Close up, and from 15 m on. Far away everybody has the same one (`farHelmet`). */
type Near = 0 | 1;

interface Shape {
  /** Half axes of the egg from the cranium's centre, how square it is, and how far back its widest part sits. */
  front: number;
  back: number;
  up: number;
  side: number;
  square: number;
  shift: number;
  /** Planes that cut the back off: normal [x, y], distance from the centre, and how soft the edge is. */
  cuts?: readonly { n: Pt; k: number; soft: number }[];
  /** Ridges and creases on top of the egg, metres. */
  relief?: (phi: number, psi: number) => number;
  vents: readonly Vent[];
  /** Below 0: black shell instead of the picked colour. */
  black?: (phi: number, psi: number) => number;
  /** Black lower edge, metres up from the rim over the ears and at the back. */
  edge?: readonly [side: number, back: number];
  /** Struts across the open channels: [phi, from psi, to psi, depth]. */
  struts?: readonly (readonly [number, number, number, number])[];
}

/** Distance to a polygon, negative inside. */
function outlineDistance(at: readonly Pt[], x: number, y: number): number {
  let d = Infinity;
  let inside = false;
  for (let i = 0, j = at.length - 1; i < at.length; j = i++) {
    const [ax, ay] = at[i];
    const [bx, by] = at[j];
    const ex = bx - ax;
    const ey = by - ay;
    const t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey), 0, 1);
    d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t));
    if (ay > y !== by > y && x < (ex * (y - ay)) / ey + ax) inside = !inside;
  }
  return inside ? -d : d;
}

/** The outline is what the eye sees: its corners are rounded inside it. Left and right are the same. */
const ventDistance = (v: Vent, phi: number, psi: number): number => outlineDistance(v.at, phi, Math.abs(psi)) - v.round;
/** Not nearer than this: distance to the box round the outline. */
const boxDistance = ({ box, round }: Vent, phi: number, psi: number): number =>
  Math.hypot(Math.max(box[0] - phi, 0, phi - box[1]), Math.max(box[2] - Math.abs(psi), 0, Math.abs(psi) - box[3])) - round;

/** Smaller of two, eased over `k`. */
const softMin = (a: number, b: number, k: number): number => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
const bump = (d: number, r: number): number => (Math.abs(d) >= r ? 0 : (1 - (d / r) ** 2) ** 2);

const _d = new THREE.Vector3();
const direction = (phi: number, psi: number, out: THREE.Vector3): THREE.Vector3 => {
  const c = Math.cos(psi * DEG);
  return out.set(c * Math.cos(phi * DEG), c * Math.sin(phi * DEG), Math.sin(psi * DEG));
};

/** Distance from the cranium's centre to the outside of the shell. */
function outside(shape: Shape, phi: number, psi: number): number {
  const d = direction(phi, psi, _d);
  const { square: e, shift } = shape;
  const [ax, ay, az] = [d.x > 0 ? shape.front - shift : shape.back + shift, Math.abs(d.y) / shape.up, Math.abs(d.z) / shape.side];
  const yz = ay ** e + az ** e;
  // Newton on the egg's own equation, from just outside it.
  let r = 0.18;
  for (let i = 0; i < 6; i++) {
    const x = d.x * r - shift;
    const px = (Math.abs(x) / ax) ** e;
    const step = (px + yz * r ** e - 1) / (e * ((x === 0 ? 0 : (px / x) * d.x) + yz * r ** (e - 1)));
    r -= step;
    if (Math.abs(step) < 1e-6) break;
  }
  for (const cut of shape.cuts ?? []) {
    const l = Math.hypot(cut.n[0], cut.n[1]);
    const facing = (d.x * cut.n[0] + d.y * cut.n[1]) / l;
    if (facing > 0.05) r = softMin(r, cut.k / facing, cut.soft);
  }
  r += shape.relief?.(phi, Math.abs(psi)) ?? 0;
  return Math.max(r, helmetInner(d) + 0.0085);
}

const surface = (shape: Shape, phi: number, psi: number, out = new THREE.Vector3()): THREE.Vector3 => {
  const r = outside(shape, phi, psi);
  return direction(phi, psi, out).multiplyScalar(r).add(C);
};

/** Outward normal of the shell. */
function normalAt(shape: Shape, phi: number, psi: number): THREE.Vector3 {
  const e = 0.7;
  const a = surface(shape, phi + e, psi).sub(surface(shape, phi - e, psi));
  const b = surface(shape, phi, psi + e).sub(surface(shape, phi, psi - e));
  return a.cross(b).normalize();
}

/** Loose triangles with their own normals and shades. */
class Soup {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];

  /** Turned so that it faces the way its normals point. */
  tri(p: readonly THREE.Vector3[], n: readonly THREE.Vector3[], c: readonly THREE.Color[]): void {
    const face = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0]));
    if (face.lengthSq() < 1e-16) return;
    const mean = n[0].clone().add(n[1]).add(n[2]);
    for (const i of face.dot(mean) < 0 ? [0, 2, 1] : [0, 1, 2]) {
      this.pos.push(p[i].x, p[i].y, p[i].z);
      this.nor.push(n[i].x, n[i].y, n[i].z);
      this.col.push(c[i].r, c[i].g, c[i].b);
    }
  }

  quad(p: readonly THREE.Vector3[], n: readonly THREE.Vector3[], c: readonly THREE.Color[]): void {
    this.tri([p[0], p[1], p[2]], [n[0], n[1], n[2]], [c[0], c[1], c[2]]);
    this.tri([p[0], p[2], p[3]], [n[0], n[2], n[3]], [c[0], c[2], c[3]]);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

const grey = (k: number): THREE.Color => new THREE.Color(k, k, k);
const FULL = grey(1);
const BLACK = new THREE.Color(0x17181b);
/** Foam in the openings, and deep down in them. */
const FOAM = new THREE.Color(0x222428);
const DEEP = new THREE.Color(0x0b0c0e);
const EDGE = new THREE.Color(0x1d1e21);

/**
 * Rows front to back and columns side to side of the mesh. Not any number: where a cell spans two small
 * openings its lip turns inside out. These have no such place on any helmet (riderHelmet.test.ts).
 * The far one has more columns than rows because the openings run front to back.
 */
const GRID: Record<Near, readonly [number, number]> = { 0: [50, 42], 1: [16, 28] };
/** Rounded lip of an opening, degrees. */
const LIP = 0.75;

/** A corner of the mesh: a grid point, or where an edge of the grid crosses an outline. */
interface Corner {
  phi: number;
  psi: number;
  /** Distance to the nearest opening, below 0 inside one. */
  f: number;
  top?: THREE.Vector3;
  n?: THREE.Vector3;
  /** On an outline: the way into the opening, and the lower end of the lip. */
  into?: THREE.Vector3;
  lip?: THREE.Vector3;
  low?: THREE.Vector3;
  shade?: THREE.Color;
}

function shell(shape: Shape, detail: Near): { colour: THREE.BufferGeometry; black: THREE.BufferGeometry; dark: THREE.BufferGeometry } {
  const vents = shape.vents.filter((v) => detail === 0 || !v.small);
  const cut = (phi: number, psi: number): number => {
    let d = 90;
    for (const v of vents) if (boxDistance(v, phi, psi) < d) d = Math.min(d, ventDistance(v, phi, psi));
    return d;
  };
  const p = new THREE.Vector3();
  const black = (phi: number, psi: number): number => {
    let d = shape.black?.(phi, Math.abs(psi)) ?? 1;
    if (shape.edge) {
      surface(shape, phi, psi, p);
      const a = Math.atan2(p.z, p.x - C.x);
      const round = Math.abs(a) / Math.PI;
      const h = shape.edge[0] * smoothstep(round, 0.1, 0.3) + (shape.edge[1] - shape.edge[0]) * smoothstep(round, 0.55, 0.85);
      d = Math.min(d, (p.y - rimHeight(a) - h) * 100);
    }
    return d;
  };
  const colour = new Soup();
  const second = new Soup();
  const dark = new Soup();
  const [rows, cols] = GRID[detail];

  /** How deep the opening is there. */
  const depth = (phi: number, psi: number): number => {
    let best = vents[0];
    let d = Infinity;
    for (const v of vents) {
      const e = boxDistance(v, phi, psi) < d ? ventDistance(v, phi, psi) : d;
      if (e < d) [best, d] = [v, e];
    }
    return lerp(best.floor[0], best.floor[1], clamp((phi - best.box[0]) / (best.box[1] - best.box[0]), 0, 1));
  };
  const top = (c: Corner) => (c.top ??= surface(shape, c.phi, c.psi));
  const norm = (c: Corner) => (c.n ??= normalAt(shape, c.phi, c.psi));
  const sink = (c: Corner): void => {
    if (c.low) return;
    let { phi, psi } = c;
    if (c.f === 0) {
      const e = 0.3;
      const gx = cut(phi + e, psi) - cut(phi - e, psi);
      const gy = cut(phi, psi + e) - cut(phi, psi - e);
      const l = Math.hypot(gx, gy) || 1;
      phi -= (gx / l) * LIP;
      psi -= (gy / l) * LIP;
      const at = surface(shape, phi, psi);
      c.into = at.clone().sub(top(c)).normalize();
      c.lip = at.addScaledVector(norm(c), -Math.min(0.0017, 0.4 * depth(phi, psi) * 0.02));
    }
    const k = depth(phi, psi);
    const r = outside(shape, phi, psi);
    const inner = helmetInner(direction(phi, psi, _d)) + 0.002;
    c.low = direction(phi, psi, new THREE.Vector3()).multiplyScalar(lerp(r, inner, k)).add(C);
    c.shade = FOAM.clone().lerp(DEEP, smoothstep(k, 0.3, 0.9));
  };

  const grid: Corner[][] = [];
  for (let i = 0; i <= rows; i++) {
    grid.push([]);
    for (let j = 0; j <= cols; j++) {
      const [phi, psi] = shellAngles(i / rows, (2 * j) / cols - 1).map((a) => a / DEG);
      const f = cut(phi, psi);
      grid[i].push({ phi, psi, f: f === 0 ? 1e-6 : f });
    }
  }
  /** Where `g` is 0 between two corners. */
  const between = (a: Corner, b: Corner, g: (phi: number, psi: number) => number, onVent: boolean): Corner => {
    let lo = 0;
    let hi = 1;
    const sign = g(a.phi, a.psi) < 0;
    for (let i = 0; i < 12; i++) {
      const t = (lo + hi) / 2;
      if (g(lerp(a.phi, b.phi, t), lerp(a.psi, b.psi, t)) < 0 === sign) lo = t;
      else hi = t;
    }
    const t = (lo + hi) / 2;
    return { phi: lerp(a.phi, b.phi, t), psi: lerp(a.psi, b.psi, t), f: onVent ? 0 : 1 };
  };
  const crossings = new Map<Corner, Map<Corner, Corner>>();
  const crossing = (a: Corner, b: Corner): Corner => {
    const [p, q] = a.phi < b.phi || (a.phi === b.phi && a.psi < b.psi) ? [a, b] : [b, a];
    let row = crossings.get(p);
    if (!row) crossings.set(p, (row = new Map()));
    let c = row.get(q);
    if (!c) row.set(q, (c = between(p, q, cut, true)));
    return c;
  };
  const fan = (list: readonly Corner[], draw: (tri: readonly Corner[]) => void) => {
    for (let k = 1; k + 1 < list.length; k++) draw([list[0], list[k], list[k + 1]]);
  };
  const paintTop = (list: readonly Corner[]): void => {
    const g = list.map((c) => black(c.phi, c.psi));
    const put = (to: Soup, shade: THREE.Color, part: readonly Corner[]) => fan(part, (t) => to.tri(t.map(top), t.map(norm), [shade, shade, shade]));
    if (g.every((x) => x >= 0)) return put(colour, FULL, list);
    if (g.every((x) => x < 0)) return put(second, BLACK, list);
    const [bright, not]: [Corner[], Corner[]] = [[], []];
    list.forEach((c, k) => {
      const m = (k + 1) % list.length;
      (g[k] < 0 ? not : bright).push(c);
      if (g[k] < 0 !== g[m] < 0) {
        const mid = between(c, list[m], black, false);
        bright.push(mid);
        not.push(mid);
      }
    });
    put(colour, FULL, bright);
    put(second, BLACK, not);
  };
  const cell = (t: readonly Corner[]): void => {
    if (t.every((c) => c.f > 0)) return paintTop(t);
    const floor = (list: readonly Corner[]) => {
      list.forEach(sink);
      fan(list, (p) => {
        const n = p.map((c) => direction(c.phi, c.psi, new THREE.Vector3()));
        dark.tri(p.map((c) => c.low!), n, p.map((c) => c.shade!));
      });
    };
    if (t.every((c) => c.f < 0)) return floor(t);
    const [out, inn]: [Corner[], Corner[]] = [[], []];
    const ends: Corner[] = [];
    t.forEach((c, k) => {
      const next = t[(k + 1) % 3];
      (c.f < 0 ? inn : out).push(c);
      if (c.f < 0 !== next.f < 0) {
        const mid = crossing(c, next);
        out.push(mid);
        inn.push(mid);
        ends.push(mid);
      }
    });
    paintTop(out);
    floor(inn);
    const [a, b] = ends;
    const lipOf = black((a.phi + b.phi) / 2, (a.psi + b.psi) / 2) < 0 ? { to: second, shade: BLACK } : { to: colour, shade: FULL };
    if (detail === 0) {
      lipOf.to.quad([top(a), top(b), b.lip!, a.lip!], [norm(a), norm(b), b.into!, a.into!], [lipOf.shade, lipOf.shade, lipOf.shade, lipOf.shade]);
      dark.quad([a.lip!, b.lip!, b.low!, a.low!], [a.into!, b.into!, b.into!, a.into!], [FOAM, FOAM, DEEP, DEEP]);
    } else {
      dark.quad([top(a), top(b), b.low!, a.low!], [a.into!, b.into!, b.into!, a.into!], [FOAM, FOAM, DEEP, DEEP]);
    }
  };
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const [a, b, c, d] = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]];
      // The same way round on the left and on the right.
      if (j < cols / 2) {
        cell([a, b, c]);
        cell([a, c, d]);
      } else {
        cell([a, b, d]);
        cell([b, c, d]);
      }
    }
  }

  // The edge all round: down from the shell, round, and in to the padding.
  const loop: Corner[] = [
    ...grid[0],
    ...grid.slice(1).map((r) => r[cols]),
    ...grid[rows].slice(0, -1).reverse(),
    ...grid.slice(1, -1).reverse().map((r) => r[0]),
  ];
  const steps = detail === 0 ? 4 : 2;
  const rim = loop.map((c) => {
    const inner = direction(c.phi, c.psi, new THREE.Vector3()).multiplyScalar(helmetInner(direction(c.phi, c.psi, _d))).add(C);
    const across = inner.clone().sub(top(c));
    // Down and out of the shell: square to its thickness, away from the top of the head.
    const inward = grid[Math.round(rows / 2)][Math.round(cols / 2)];
    const down = top(c).clone().sub(top(inward));
    down.addScaledVector(across, -down.dot(across) / across.lengthSq()).normalize();
    return Array.from({ length: steps + 1 }, (_, k) => {
      const a = (Math.PI * k) / steps;
      const p = top(c).clone().addScaledVector(across, (1 - Math.cos(a)) / 2).addScaledVector(down, 0.0042 * Math.sin(a));
      const n = across.clone().normalize().multiplyScalar(-Math.cos(a)).addScaledVector(down, Math.sin(a)).normalize();
      return { p, n: k === 0 ? norm(c) : n };
    });
  });
  loop.forEach((c, k) => {
    const m = (k + 1) % loop.length;
    const isBlack = black(c.phi, c.psi) < 0;
    for (let s = 0; s < steps; s++) {
      const [to, shade] = s < steps / 2 - 0.6 ? (isBlack ? [second, BLACK] : [colour, FULL]) : [dark, EDGE];
      const [a, b] = [rim[k], rim[m]];
      to.quad([a[s].p, b[s].p, b[s + 1].p, a[s + 1].p], [a[s].n, b[s].n, b[s + 1].n, a[s + 1].n], [shade, shade, shade, shade]);
    }
  });
  // The inside of the shell, facing the head: a low view past the edge must not see through it.
  const every = detail === 0 ? 5 : 4;
  const lining = (i: number, j: number) => {
    const c = grid[i][j];
    const d = direction(c.phi, c.psi, new THREE.Vector3());
    return { p: d.clone().multiplyScalar(helmetInner(d)).add(C), n: d.clone().negate() };
  };
  for (let i = 0; i < rows; i += every) {
    for (let j = 0; j < cols; j += every) {
      const [i2, j2] = [Math.min(rows, i + every), Math.min(cols, j + every)];
      const q = [lining(i, j), lining(i2, j), lining(i2, j2), lining(i, j2)];
      dark.quad(q.map((x) => x.p), q.map((x) => x.n), [EDGE, EDGE, EDGE, EDGE]);
    }
  }
  return { colour: colour.geometry(), black: second.geometry(), dark: dark.geometry() };
}

/** Thin struts that hold the ribs of an open helmet together. */
function struts(shape: Shape): THREE.BufferGeometry[] {
  return (shape.struts ?? []).flatMap(([phi, from, to, deep]) =>
    [-1, 1].map((side) => {
      const end = (psi: number) => {
        const d = direction(phi, psi * side, new THREE.Vector3());
        return d.clone().multiplyScalar(lerp(outside(shape, phi, psi * side), helmetInner(d), deep)).add(C);
      };
      const [a, b] = [end(from), end(to)];
      const g = new THREE.CylinderGeometry(0.0013, 0.0013, a.distanceTo(b), 5, 1, true);
      const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      return paint(g.applyQuaternion(turn).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), 0x3a3d43, { crease: 1.5 });
    }),
  );
}

// ---------------------------------------------------------------------------------------------
// The five helmets

/** An outline with its corners cut, so the openings have no hard points. */
const eased = (at: readonly Pt[], k = 0.17): Pt[] =>
  at.flatMap(([x, y], i): Pt[] => {
    const [px, py] = at[(i + at.length - 1) % at.length];
    const [nx, ny] = at[(i + 1) % at.length];
    // On the middle line the two halves meet: no cut there.
    if (y === 0) return [[x, y]];
    return [[x + (px - x) * k, y + (py - y) * k], [x + (nx - x) * k, y + (ny - y) * k]];
  });

const v = (outline: readonly Pt[], round: number, front: number, back = front, small = false): Vent => {
  const at = eased(outline);
  const [phi, psi] = [at.map((p) => p[0]), at.map((p) => p[1])];
  return { at, box: [Math.min(...phi), Math.max(...phi), Math.min(...psi), Math.max(...psi)], round, floor: [front, back], small };
};

const SHAPES: Record<Exclude<HelmetId, 'classico'>, Shape> = {
  // Long and smooth. Three tall mouths in front, a slot low on each side, and the back cut off square
  // with two wide exhausts in a black frame.
  scafo: (() => {
    const exhaust: Pt[] = [[163, 4], [163.5, 25], [181, 19], [184, 4]];
    const shape: Shape = {
      front: 0.126, back: 0.166, up: 0.1415, side: 0.1055, square: 2.12, shift: -0.012,
      cuts: [{ n: [-1, -0.16], k: 0.1385, soft: 0.012 }],
      relief: (phi, psi) => 0.0026 * bump(psi - 41 + Math.max(0, phi - 90) * 0.13, 8) * smoothstep(phi, 62, 100) * (1 - smoothstep(phi, 150, 166)),
      vents: [
        v([[31, 1.2], [33, 7], [62, 9], [67, 6], [64, 1.2]], 1.2, 0.95, 0.75),
        v([[33, 18], [38, 30], [60, 34], [84, 30], [66, 21]], 1.6, 0.95, 0.35),
        v([[42, 50], [58, 54], [88, 55.5], [64, 50.5]], 0.9, 0.8, 0.2, true),
        v(exhaust, 1.6, 0.8),
      ],
    };
    shape.black = (phi, psi) => outlineDistance(exhaust, phi, psi) - 4.6;
    return shape;
  })(),
  // Five ribs with open channels between them the whole way back, a big window behind each ear.
  cresta: {
    front: 0.123, back: 0.137, up: 0.1465, side: 0.104, square: 2.05, shift: -0.004,
    cuts: [{ n: [-1, 0.12], k: 0.1325, soft: 0.02 }],
    relief: (_phi, psi) => 0.0022 * (bump(psi, 6) + bump(psi - 17, 6) + bump(psi - 35.5, 7)),
    vents: [
      v([[28, 4.6], [30, 12], [90, 13.2], [146, 11], [148, 4.2], [90, 4]], 1.2, 0.95),
      v([[31, 20], [36, 30], [92, 31.5], [140, 28.5], [142, 21.5], [90, 21.2]], 1.4, 0.95),
      v([[41, 42], [52, 50], [84, 51.5], [106, 47], [86, 42.5]], 1.2, 0.9, 0.7, true),
      v([[122, 41], [118, 55], [146, 50], [152, 38]], 1.6, 0.9, 0.9),
      v([[160, 4.6], [159, 14], [181, 11], [183, 4.6]], 1.4, 0.9, 0.8),
      v([[158, 22], [155, 31], [172, 27], [177, 19]], 1.4, 0.9, 0.8, true),
    ],
    struts: [[62, 3, 14, 0.42], [62, 20, 33, 0.42], [92, 3, 14, 0.42], [92, 20, 33, 0.42], [120, 3, 13, 0.42], [120, 20, 31, 0.42]],
  },
  // Short and round, three rows of slanted openings.
  brezza: {
    edge: [0.0085, 0.021],
    front: 0.1235, back: 0.1345, up: 0.1445, side: 0.1045, square: 2.08, shift: -0.004,
    relief: (phi, psi) => 0.0018 * bump(psi - 20 - (phi - 60) * 0.05, 6) * (1 - smoothstep(phi, 150, 170)),
    vents: [
      v([[29, 0], [31, 4.5], [54, 6.5], [66, 0]], 1.1, 0.95, 0.8),
      v([[31, 12], [34, 23], [61, 27], [69, 19], [56, 13.5]], 1.4, 0.95, 0.8),
      v([[36, 33], [44, 44], [66, 47], [78, 40], [62, 34.5]], 1.4, 0.95, 0.8),
      v([[78, 6], [73, 13.5], [106, 17], [114, 8]], 1.3, 0.9, 0.8),
      v([[84, 25.5], [78, 33.5], [106, 38.5], [118, 28.5]], 1.4, 0.9, 0.8),
      v([[92, 47], [80, 54], [104, 57], [116, 48]], 1.1, 0.85, 0.6, true),
      v([[127, 5], [120, 15], [150, 18], [155, 6]], 1.4, 0.9, 0.8),
      v([[131, 28], [124, 40], [146, 42], [154, 28]], 1.5, 0.9, 0.8),
      v([[167, 4], [164, 13], [184, 11], [186, 4]], 1.2, 0.85, 0.85, true),
      v([[163, 22], [159, 32], [177, 26], [180, 19]], 1.3, 0.85, 0.85, true),
    ],
  },
  // Thin ribs and many small openings, staggered from row to row.
  nido: {
    edge: [0.006, 0.0085],
    front: 0.121, back: 0.129, up: 0.143, side: 0.1025, square: 2.02, shift: -0.003,
    relief: (_phi, psi) => 0.0017 * (bump(psi - 6.8, 4) + bump(psi - 20.2, 4) + bump(psi - 33.6, 4) + bump(psi - 46, 4)),
    vents: [
      ...([[29, 52], [60, 86], [94, 120], [128, 153], [163, 184]] as const).map(([a, b]) => v([[a, 0], [a + 5, 2.6], [b - 5, 2.6], [b, 0]], 1.5, 0.92)),
      ...([[31, 60], [68, 97], [105, 134], [142, 170]] as const).map(([a, b]) => v([[a, 11.6], [a + 3, 15.6], [b - 3, 15.6], [b, 13], [b - 6, 11]], 1.5, 0.92)),
      ...([[33, 55], [63, 89], [97, 122], [130, 154], [163, 181]] as const).map(([a, b]) => v([[a, 25], [a + 3, 29], [b - 3, 29], [b, 26], [b - 6, 24.6]], 1.5, 0.92)),
      ...([[38, 64], [73, 100], [109, 135], [143, 164]] as const).map(([a, b]) => v([[a, 38.4], [a + 4, 42.4], [b - 3, 42], [b, 39], [b - 6, 37.8]], 1.4, 0.92, 0.92, true)),
      ...([[52, 80], [90, 118]] as const).map(([a, b]) => v([[a, 50], [a + 6, 54], [b - 4, 54.5], [b, 51], [b - 8, 49.6]], 1.2, 0.85, 0.6, true)),
    ],
  },
  // A closed crown in the picked colour over a black lower shell; air goes in at the brow and through
  // a long scoop on each side, and out under the edge at the back.
  alveo: {
    front: 0.1255, back: 0.153, up: 0.1405, side: 0.106, square: 2.14, shift: -0.008,
    cuts: [{ n: [-1, -0.42], k: 0.1345, soft: 0.01 }],
    relief: (phi, psi) => 0.0026 * bump(psi, 9) * smoothstep(phi, 70, 110) * (1 - smoothstep(phi, 140, 158)),
    vents: [
      v([[28, 0], [28.5, 8], [45, 11], [49, 0]], 1.3, 0.95, 0.6),
      v([[29, 16], [33, 30], [52, 35], [57, 25], [48, 17.5]], 1.4, 0.95, 0.55),
      v([[68, 36], [66, 45], [104, 47.5], [128, 41], [108, 36.5]], 1.3, 0.12, 0.95),
      v([[171, 0], [171, 8.5], [184, 7.5], [185, 0]], 1.3, 0.85),
      v([[169, 14.5], [165, 27], [177, 22.5], [182, 13.5]], 1.3, 0.85, 0.85, true),
    ],
    black: (phi, psi) => 40.5 + 7 * smoothstep(phi, 20, 60) - 9 * smoothstep(phi, 95, 150) - psi - 60 * smoothstep(phi, 160, 172),
  },
};

const satin = (parts: THREE.BufferGeometry[]): Model => [{ geom: merge(parts), mat: 'satin', tint: 'helmet' }];

/**
 * A helmet without its straps (those are on the head), in the head frame. From 15 m on it is one mesh:
 * the dark parts are so dark that the picked colour does not show on them.
 */
export function buildHelmet(id: HelmetId, detail: Near): Model {
  return atDetail(detail, () => {
    if (id === 'classico') {
      const { shell: top, liner } = classicHelmet(detail);
      return detail === 0 ? [...satin([top]), { geom: liner, mat: 'matte' }] : satin([top, liner]);
    }
    const { colour, black, dark } = shell(SHAPES[id], detail);
    if (detail === 1) return satin([colour, black, dark]);
    const model: Model = [...satin([colour]), { geom: merge([dark, ...struts(SHAPES[id])]), mat: 'matte' }];
    if (black.getAttribute('position').count) model.push({ geom: black, mat: 'gloss' });
    return model;
  });
}

/** One for everybody far away, whatever they wear. */
export function farHelmet(): Model {
  return atDetail(2, () => {
    const { shell: top, liner } = classicHelmet(2);
    return satin([top, liner]);
  });
}

/** How many openings a helmet has, both sides counted. */
export function helmetVents(id: Exclude<HelmetId, 'classico'>): number {
  return SHAPES[id].vents.reduce((n, vent) => n + (vent.at.some((p) => p[1] === 0) ? 1 : 2), 0);
}
