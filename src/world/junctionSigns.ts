import * as THREE from 'three';
import { material } from './materials';

/**
 * Road signs at the junctions of a real route, low poly, in vertex colours, one mesh per map
 * cell: a give-way triangle at a side road's mouth, a roundabout warning (blue disc over a
 * give-way triangle) on the ridden road before a roundabout, chevron boards on a roundabout's
 * island facing each road coming in, a keep-right bollard at each end of a splitter island,
 * and a direction board before a junction with a bigger road (no names: bars for the text).
 * Placed by sideRoads.ts; the rules are in docs/REAL_ROADS.md → "Junction signs".
 *
 * Every sign faces `(fx, fz)`: the direction it is read from (toward the traffic it is for).
 */

const CELL = 400;
/** Past this distance a cell of signs is hidden (they are small). */
const RANGE = 900;

const C = {
  post: new THREE.Color(0x8a8d90),
  back: new THREE.Color(0x9a9da0),
  red: new THREE.Color(0xc8202a),
  white: new THREE.Color(0xf2f2ee),
  blue: new THREE.Color(0x1f4fa0),
  green: new THREE.Color(0x1d6b3a),
  black: new THREE.Color(0x1a1a1a),
  ink: new THREE.Color(0x2a2a2e),
};

/** Direction board colours by country (board, text): blue in Italy and the Low Countries, green in the US, else white. */
function boardColours(country: string): [THREE.Color, THREE.Color] {
  if (/^(Italy|Netherlands|Belgium)/.test(country)) return [C.blue, C.white];
  if (/^(USA|United States)/.test(country)) return [C.green, C.white];
  return [C.white, C.ink];
}

type Cell = { pos: number[]; col: number[]; cx: number; cz: number };

export class JunctionSigns {
  private readonly cells = new Map<number, Cell>();
  private cell: Cell = { pos: [], col: [], cx: 0, cz: 0 };
  /** Spots taken, so two signs never stand in one place. */
  private readonly taken: number[] = [];

  constructor(private readonly country: string) {}

  /** True when a sign already stands within `r` metres of (x, z); else takes the spot. */
  private crowded(x: number, z: number, r = 1.5): boolean {
    for (let i = 0; i < this.taken.length; i += 2) if (Math.hypot(this.taken[i] - x, this.taken[i + 1] - z) < r) return true;
    this.taken.push(x, z);
    return false;
  }

  private use(x: number, z: number): void {
    const i = Math.floor(x / CELL);
    const j = Math.floor(z / CELL);
    const k = i * 65536 + j;
    let c = this.cells.get(k);
    if (!c) this.cells.set(k, (c = { pos: [], col: [], cx: (i + 0.5) * CELL, cz: (j + 0.5) * CELL }));
    this.cell = c;
  }

  private tri(a: number[], b: number[], c: number[], col: THREE.Color): void {
    const cell = this.cell;
    for (const v of [a, b, c]) {
      cell.pos.push(v[0] - cell.cx, v[1], v[2] - cell.cz);
      cell.col.push(col.r, col.g, col.b);
    }
  }

  /** A square post from y0 up h, side 2r. */
  private post(x: number, y0: number, z: number, h: number, r = 0.035): void {
    const c = [
      [x - r, z - r],
      [x + r, z - r],
      [x + r, z + r],
      [x - r, z + r],
    ];
    for (let k = 0; k < 4; k++) {
      const [ax, az] = c[k];
      const [bx, bz] = c[(k + 1) % 4];
      // Faces out: going round x → z is clockwise seen from above, so bottom-a, top-a, bottom-b.
      this.tri([ax, y0, az], [ax, y0 + h, az], [bx, y0, bz], C.post);
      this.tri([bx, y0, bz], [ax, y0 + h, az], [bx, y0 + h, bz], C.post);
    }
  }

  /**
   * A flat shape on a sign face: points (u right, v up as the reader sees it) counter-clockwise,
   * centred at (x, y, z), `off` metres toward the reader. `back` draws it facing away instead.
   */
  private shape(pts: number[][], x: number, y: number, z: number, fx: number, fz: number, off: number, col: THREE.Color, back = false): void {
    // The reader looks along -f; their right is (fz, -fx).
    const rx = fz;
    const rz = -fx;
    const p = pts.map(([u, v]) => [x + rx * u + fx * off, y + v, z + rz * u + fz * off]);
    const cu = pts.reduce((s, q) => s + q[0], 0) / pts.length;
    const cv = pts.reduce((s, q) => s + q[1], 0) / pts.length;
    const c = [x + rx * cu + fx * off, y + cv, z + rz * cu + fz * off];
    for (let k = 0; k < p.length; k++) {
      const a = p[k];
      const b = p[(k + 1) % p.length];
      if (back) this.tri(c, b, a, col);
      else this.tri(c, a, b, col);
    }
  }

  private static ngon(n: number, r: number, rot = 0): number[][] {
    const out: number[][] = [];
    for (let k = 0; k < n; k++) {
      const a = rot + (k / n) * Math.PI * 2;
      out.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return out;
  }

  /** A plate: its face in `col` (with `inner` shapes over it), grey on the back. */
  private plate(outline: number[][], x: number, y: number, z: number, fx: number, fz: number, col: THREE.Color): void {
    this.shape(outline, x, y, z, fx, fz, 0.04, col);
    this.shape(outline, x, y, z, fx, fz, 0.035, C.back, true);
  }

  /** Give-way: a red-bordered white triangle, point down, on a post. Ground at y. */
  giveWay(x: number, y: number, z: number, fx: number, fz: number, top = 2.1): void {
    if (this.crowded(x, z)) return;
    this.use(x, z);
    this.post(x, y - 0.3, z, top + 0.3);
    this.triangle(x, y + top - 0.4, z, fx, fz);
  }

  /** Stop: a red octagon with a white rim and the word in white blocks, on a post. Ground at y. */
  stop(x: number, y: number, z: number, fx: number, fz: number, top = 2.1): void {
    if (this.crowded(x, z)) return;
    this.use(x, z);
    this.post(x, y - 0.3, z, top + 0.3);
    const cy = y + top - 0.4;
    this.plate(JunctionSigns.ngon(8, 0.46, Math.PI / 8), x, cy, z, fx, fz, C.white);
    this.shape(JunctionSigns.ngon(8, 0.41, Math.PI / 8), x, cy, z, fx, fz, 0.045, C.red);
    // S T O P, one white block each (too small to read letters at riding distance anyway).
    for (let k = 0; k < 4; k++) {
      const u = -0.27 + k * 0.18;
      this.shape([[u - 0.065, -0.08], [u + 0.065, -0.08], [u + 0.065, 0.08], [u - 0.065, 0.08]], x, cy, z, fx, fz, 0.05, C.white);
    }
  }

  private triangle(x: number, cy: number, z: number, fx: number, fz: number): void {
    const s = 0.45;
    const tri = (k: number) => [
      [0, -s * k],
      [s * 1.15 * k, s * 0.85 * k],
      [-s * 1.15 * k, s * 0.85 * k],
    ];
    this.plate(tri(1), x, cy, z, fx, fz, C.red);
    this.shape(tri(0.62), x, cy + 0.03, z, fx, fz, 0.045, C.white);
  }

  /** Roundabout ahead: a blue disc with three white arrows round, over a give-way triangle. */
  roundabout(x: number, y: number, z: number, fx: number, fz: number, leftHand: boolean): void {
    if (this.crowded(x, z)) return;
    this.use(x, z);
    this.post(x, y - 0.3, z, 2.9);
    this.triangle(x, y + 1.75, z, fx, fz);
    const cy = y + 2.5;
    this.plate(JunctionSigns.ngon(14, 0.34), x, cy, z, fx, fz, C.blue);
    // Three arrowheads round the disc, turning anticlockwise (clockwise where they drive on the left).
    const dir = leftHand ? -1 : 1;
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.5;
      const u = Math.cos(a) * 0.19;
      const v = Math.sin(a) * 0.19;
      // Tangent, in the turning direction.
      const tu = -Math.sin(a) * dir;
      const tv = Math.cos(a) * dir;
      const head = [
        [u + tu * 0.1, v + tv * 0.1],
        [u - tu * 0.05 - tv * 0.08, v - tv * 0.05 + tu * 0.08],
        [u - tu * 0.05 + tv * 0.08, v - tv * 0.05 - tu * 0.08],
      ];
      this.shape(head, x, cy, z, fx, fz, 0.045, C.white);
    }
  }

  /** A chevron board on a roundabout's island: white, black chevrons pointing the way round. */
  chevrons(x: number, y: number, z: number, fx: number, fz: number, leftHand: boolean): void {
    if (this.crowded(x, z, 1)) return;
    this.use(x, z);
    const cy = y + 1.0;
    this.post(x - fz * 0.45, y - 0.2, z + fx * 0.45, 1.4);
    this.post(x + fz * 0.45, y - 0.2, z - fx * 0.45, 1.4);
    this.plate([[-0.6, -0.2], [0.6, -0.2], [0.6, 0.2], [-0.6, 0.2]], x, cy, z, fx, fz, C.white);
    // Traffic turns right in front of the island (left where they drive on the left).
    const d = leftHand ? -1 : 1;
    for (const u0 of [-0.36, 0, 0.36]) {
      const pts = [
        [u0 - 0.1 * d, -0.15],
        [u0 + 0.06 * d, 0],
        [u0 - 0.1 * d, 0.15],
        [u0 - 0.02 * d, 0.15],
        [u0 + 0.14 * d, 0],
        [u0 - 0.02 * d, -0.15],
      ];
      // Two quads (the chevron's arms), each counter-clockwise.
      const a = [pts[0], pts[5], pts[4], pts[1]];
      const b = [pts[1], pts[4], pts[3], pts[2]];
      for (const q of [a, b]) this.shape(d > 0 ? q : q.slice().reverse(), x, cy, z, fx, fz, 0.045, C.black);
    }
  }

  /** A keep-right bollard at a splitter island's end: a short post, a blue disc with a white arrow. */
  keepRight(x: number, y: number, z: number, fx: number, fz: number, leftHand: boolean): void {
    if (this.crowded(x, z, 2)) return;
    this.use(x, z);
    this.post(x, y - 0.2, z, 1.25, 0.05);
    const cy = y + 0.95;
    this.plate(JunctionSigns.ngon(12, 0.24), x, cy, z, fx, fz, C.blue);
    // Arrow down to the right (left where they drive on the left).
    const d = leftHand ? -1 : 1;
    // Drawn for the right and mirrored (and turned round to stay counter-clockwise) for the left.
    const shaft = [
      [-0.13, 0.07],
      [0.01, -0.07],
      [0.07, -0.01],
      [-0.07, 0.13],
    ];
    const head = [
      [0.12, -0.12],
      [0.12, 0.0],
      [0.0, -0.12],
    ];
    for (const q of [shaft, head]) {
      const m = q.map(([u, v]) => [u * d, v]);
      this.shape(d > 0 ? m : m.reverse(), x, cy, z, fx, fz, 0.045, C.white);
    }
  }

  /**
   * A direction board before a junction: an arrow-shaped board pointing to the side the road
   * goes off (`side` +1 right as the reader sees it), two lines of "text" bars, on two posts.
   */
  direction(x: number, y: number, z: number, fx: number, fz: number, side: number): void {
    if (this.crowded(x, z, 3)) return;
    this.use(x, z);
    const [board, ink] = boardColours(this.country);
    const w = 1.1;
    const h = 0.42;
    const cy = y + 2.0;
    this.post(x - fz * 0.7, y - 0.3, z + fx * 0.7, 2.75, 0.045);
    this.post(x + fz * 0.7, y - 0.3, z - fx * 0.7, 2.75, 0.045);
    const s = side >= 0 ? 1 : -1;
    // Pointed at the side it shows: a pentagon, counter-clockwise.
    let pts = [
      [-w * s, -h],
      [(w - 0.3) * s, -h],
      [(w + 0.05) * s, 0],
      [(w - 0.3) * s, h],
      [-w * s, h],
    ];
    if (s < 0) pts = pts.reverse();
    this.plate(pts, x, cy, z, fx, fz, board);
    for (const [v, len] of [[0.16, 1.2], [-0.14, 0.9]] as const) {
      const u0 = -w * s + 0.2 * s;
      const u1 = u0 + len * s;
      const lo = Math.min(u0, u1);
      const hi = Math.max(u0, u1);
      this.shape([[lo, v - 0.06], [hi, v - 0.06], [hi, v + 0.06], [lo, v + 0.06]], x, cy, z, fx, fz, 0.045, ink);
    }
  }

  /** The signs' meshes, and their per-frame update (hides cells past RANGE). */
  build(): { group: THREE.Group; update(eye: THREE.Vector3): void } {
    const group = new THREE.Group();
    group.name = 'junction-signs';
    const mat = material('matte');
    const meshes: THREE.Mesh[] = [];
    for (const c of this.cells.values()) {
      if (!c.pos.length) continue;
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3));
      geom.setAttribute('color', new THREE.Float32BufferAttribute(c.col, 3));
      geom.computeVertexNormals();
      geom.computeBoundingSphere();
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(c.cx, 0, c.cz);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      group.add(mesh);
      meshes.push(mesh);
    }
    const r2 = RANGE * RANGE;
    return {
      group,
      update(eye) {
        for (let i = 0; i < meshes.length; i++) {
          const m = meshes[i];
          const dx = m.position.x - eye.x;
          const dz = m.position.z - eye.z;
          m.visible = dx * dx + dz * dz < r2;
        }
      },
    };
  }
}
