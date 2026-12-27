// A building's outline as a few rectangles: the smallest one round it when it nearly fills that,
// else its wings, the largest rectangle inside first, then the largest in what is left.

/** Metres a cell when an outline is cut into wings. */
const CELL = 0.5;
const MAX_WINGS = 5;
/** An outline filling this share of its rectangle is a plain house. */
const PLAIN = 0.84;

export const areaOf = (p) => {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i].x * q.z - q.x * p[i].z; }
  return Math.abs(a) / 2;
};

/** Middle of the box round an outline. */
export const centre = (p) => ({
  x: (Math.min(...p.map((q) => q.x)) + Math.max(...p.map((q) => q.x))) / 2,
  z: (Math.min(...p.map((q) => q.z)) + Math.max(...p.map((q) => q.z))) / 2,
});

const inside = (p, x, z) => {
  let hit = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if (p[i].z > z !== p[j].z > z && x < ((p[j].x - p[i].x) * (z - p[i].z)) / (p[j].z - p[i].z) + p[i].x) hit = !hit;
  }
  return hit;
};

/** Metres from a point to an outline, 0 inside. */
export function distanceTo(p, q) {
  if (inside(p, q.x, q.z)) return 0;
  let best = Infinity;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(a.x + dx * t - q.x, a.z + dz * t - q.z));
  }
  return best;
}

/** The largest rectangle of set cells: [i0, k0, i1, k1), by the row-histogram sweep. */
function largest(grid, w, h) {
  const run = new Array(w).fill(0);
  let best = null, size = 0;
  for (let k = 0; k < h; k++) {
    for (let i = 0; i < w; i++) run[i] = grid[k * w + i] ? run[i] + 1 : 0;
    const stack = [];
    for (let i = 0; i <= w; i++) {
      const v = i < w ? run[i] : 0;
      let from = i;
      while (stack.length && stack[stack.length - 1][1] >= v) {
        const [at, high] = stack.pop();
        if (high * (i - at) > size) { size = high * (i - at); best = [at, k - high + 1, i, k + 1]; }
        from = at;
      }
      stack.push([from, v]);
    }
  }
  return best;
}

/** Rectangles {x, z, l, w, yaw} (l >= w, l along yaw: +x turned about y as three.js does), biggest first. */
export function wings(p) {
  let box = null;
  for (let i = 0; i < p.length; i++) {
    const b = p[(i + 1) % p.length];
    const len = Math.hypot(b.x - p[i].x, b.z - p[i].z);
    if (len < 1) continue;
    const ux = (b.x - p[i].x) / len, uz = (b.z - p[i].z) / len;
    const a = p.map((q) => q.x * ux + q.z * uz), c = p.map((q) => -q.x * uz + q.z * ux);
    const a0 = Math.min(...a), a1 = Math.max(...a), c0 = Math.min(...c), c1 = Math.max(...c);
    if (!box || (a1 - a0) * (c1 - c0) < box.area) box = { area: (a1 - a0) * (c1 - c0), a0, a1, c0, c1, ux, uz };
  }
  if (!box) return [];
  const { ux, uz } = box;
  const rect = (a0, a1, c0, c1) => {
    const am = (a0 + a1) / 2, cm = (c0 + c1) / 2, long = a1 - a0 >= c1 - c0;
    return { x: am * ux - cm * uz, z: am * uz + cm * ux, l: Math.max(a1 - a0, c1 - c0), w: Math.min(a1 - a0, c1 - c0), yaw: long ? Math.atan2(-uz, ux) : Math.atan2(-ux, -uz) };
  };
  const ok = (r) => r.w >= 3.5 && r.l >= 4;
  if (areaOf(p) / box.area >= PLAIN) return [rect(box.a0, box.a1, box.c0, box.c1)].filter(ok);
  const w = Math.ceil((box.a1 - box.a0) / CELL), h = Math.ceil((box.c1 - box.c0) / CELL);
  const grid = new Uint8Array(w * h);
  let left = 0;
  for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) {
    const a = box.a0 + (i + 0.5) * CELL, c = box.c0 + (k + 0.5) * CELL;
    if (inside(p, a * ux - c * uz, a * uz + c * ux)) { grid[k * w + i] = 1; left++; }
  }
  const all = left;
  const out = [];
  while (out.length < MAX_WINGS && left > all * 0.08) {
    const r = largest(grid, w, h);
    if (!r) break;
    const [i0, k0, i1, k1] = r;
    for (let k = k0; k < k1; k++) for (let i = i0; i < i1; i++) { grid[k * w + i] = 0; left--; }
    const q = rect(box.a0 + i0 * CELL, box.a0 + i1 * CELL, box.c0 + k0 * CELL, box.c0 + k1 * CELL);
    if (!ok(q)) break;
    out.push(q);
  }
  return out;
}
