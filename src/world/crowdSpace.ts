// Keeps the race crowd out of whatever stands beside the road. The crowd is placed by rules (which
// lane, how steep, no retaining wall), but rock, walls, houses and hedges come from a dozen builders
// and more are added over time. So the finished scenery itself is asked: anyone whose body a triangle
// of it passes through is left out. Runs once, when a race is set up.
import * as THREE from 'three';
import type { RoadTrim } from './roadTrim';

/** What a figure takes up: this far round its feet, between these heights over them. Kerbs and grass are lower. */
const BODY = { radius: 0.3, from: 0.35, to: 1.75 };
const CELL = 4;

interface Standing {
  x: number;
  y: number;
  z: number;
}

const cellOf = (v: number): number => Math.floor(v / CELL);
const keyOf = (i: number, j: number): number => (i + 0x8000) * 0x10000 + (j + 0x8000);

/** Corners of the triangle cut to the body's heights (at most five), as x, z pairs. */
const cut = new Float64Array(20);
const half = new Float64Array(30);

/** Whether the triangle in `t` (x, y, z three times) passes through a body standing at `p`. */
export function meetsBody(t: ArrayLike<number>, p: Standing): boolean {
  const lo = p.y + BODY.from, hi = p.y + BODY.to;
  // Clip to the part above `lo`, then to the part below `hi`.
  let n = 0;
  for (let k = 0; k < 3; k++) {
    const a = k * 3, b = ((k + 1) % 3) * 3;
    const ay = t[a + 1] - lo, by = t[b + 1] - lo;
    if (ay >= 0) n = put(half, n, t[a], t[a + 1], t[a + 2]);
    if (ay >= 0 !== by >= 0) {
      const f = ay / (ay - by);
      n = put(half, n, t[a] + (t[b] - t[a]) * f, lo, t[a + 2] + (t[b + 2] - t[a + 2]) * f);
    }
  }
  let m = 0;
  for (let k = 0; k < n; k++) {
    const a = k * 3, b = ((k + 1) % n) * 3;
    const ay = hi - half[a + 1], by = hi - half[b + 1];
    if (ay >= 0) { cut[m * 2] = half[a]; cut[m * 2 + 1] = half[a + 2]; m++; }
    if (ay >= 0 !== by >= 0) {
      const f = ay / (ay - by);
      cut[m * 2] = half[a] + (half[b] - half[a]) * f;
      cut[m * 2 + 1] = half[a + 2] + (half[b + 2] - half[a + 2]) * f;
      m++;
    }
  }
  if (!m) return false;
  // From above: the body's middle is inside what is left, or an edge comes within its radius.
  let inside = false;
  for (let k = 0, q = m - 1; k < m; q = k++) {
    const ax = cut[q * 2] - p.x, az = cut[q * 2 + 1] - p.z, bx = cut[k * 2] - p.x, bz = cut[k * 2 + 1] - p.z;
    const ex = bx - ax, ez = bz - az;
    const l2 = ex * ex + ez * ez;
    const f = l2 > 0 ? Math.min(1, Math.max(0, -(ax * ex + az * ez) / l2)) : 0;
    if ((ax + ex * f) ** 2 + (az + ez * f) ** 2 < BODY.radius * BODY.radius) return true;
    if (az > 0 !== bz > 0 && ax - (az * ex) / ez > 0) inside = !inside;
  }
  return inside;
}

function put(to: Float64Array, n: number, x: number, y: number, z: number): number {
  to[n * 3] = x;
  to[n * 3 + 1] = y;
  to[n * 3 + 2] = z;
  return n + 1;
}

/**
 * Those of `list` who stand clear of every mesh under `root`. `list` is laid out on the full road;
 * on a narrower one `trim` says where each ends up, as the scenery under `root` has already been moved.
 */
export function clearOfScenery<T extends Standing>(list: readonly T[], root: THREE.Object3D, trim: RoadTrim | null = null): T[] {
  if (!list.length) return [];
  const at: Standing[] = list.map((p) => {
    const to = { x: p.x, z: p.z };
    trim?.move(p.x, p.z, to);
    return { x: to.x, y: p.y, z: to.z };
  });
  const cells = new Map<number, number[]>();
  at.forEach((p, i) => {
    // Filed under every cell the body reaches into.
    for (let a = cellOf(p.x - BODY.radius); a <= cellOf(p.x + BODY.radius); a++) {
      for (let b = cellOf(p.z - BODY.radius); b <= cellOf(p.z + BODY.radius); b++) {
        const k = keyOf(a, b);
        const l = cells.get(k);
        if (l) l.push(i);
        else cells.set(k, [i]);
      }
    }
  });
  const out = new Uint8Array(list.length);
  const t = new Float64Array(9);
  const triangle = () => {
    const x0 = Math.min(t[0], t[3], t[6]), x1 = Math.max(t[0], t[3], t[6]);
    const z0 = Math.min(t[2], t[5], t[8]), z1 = Math.max(t[2], t[5], t[8]);
    const y0 = Math.min(t[1], t[4], t[7]), y1 = Math.max(t[1], t[4], t[7]);
    const ask = (p: number) => {
      const q = at[p];
      if (!out[p] && y1 > q.y + BODY.from && y0 < q.y + BODY.to && meetsBody(t, q)) out[p] = 1;
    };
    const i0 = cellOf(x0), i1 = cellOf(x1), j0 = cellOf(z0), j1 = cellOf(z1);
    // Perf: a sea or a lake is a few triangles kilometres long, over far more cells than there are people.
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > at.length) {
      for (let p = 0; p < at.length; p++) ask(p);
      return;
    }
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const l = cells.get(keyOf(i, j));
        if (l) for (const p of l) ask(p);
      }
    }
  };
  /** Whether anyone stands in the sphere's square. */
  const near = (s: THREE.Sphere): boolean => {
    if (s.radius > 40) return true;
    for (let i = cellOf(s.center.x - s.radius); i <= cellOf(s.center.x + s.radius); i++) {
      for (let j = cellOf(s.center.z - s.radius); j <= cellOf(s.center.z + s.radius); j++) if (cells.has(keyOf(i, j))) return true;
    }
    return false;
  };
  const sphere = new THREE.Sphere();
  const own = new THREE.Matrix4();
  const geometry = (g: THREE.BufferGeometry, m: THREE.Matrix4) => {
    const pos = g.getAttribute('position');
    if (!pos) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (!near(sphere.copy(g.boundingSphere!).applyMatrix4(m))) return;
    const e = m.elements;
    const index = g.index;
    const n = index ? index.count : pos.count;
    for (let i = 0; i + 2 < n; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = index ? index.getX(i + k) : i + k;
        const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
        t[k * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
        t[k * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        t[k * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      }
      triangle();
    }
  };
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isMesh) return;
    if (!mesh.isInstancedMesh) return geometry(mesh.geometry, mesh.matrixWorld);
    // Moved every frame (trains, cabins): not where they will be.
    if (mesh.instanceMatrix.usage === THREE.DynamicDrawUsage) return;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, own);
      geometry(mesh.geometry, own.premultiply(mesh.matrixWorld));
    }
  });
  return list.filter((_, i) => !out[i]);
}
