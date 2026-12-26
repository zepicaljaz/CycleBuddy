import * as THREE from 'three';
import { merge, paint } from './geometry';
import type { MatKind } from './materials';
import type { Site } from './site';

/**
 * The ski jumping stadium outside Predazzo, on the right of the San Pellegrino and Valles loop at
 * about 2.1-2.5 km. Every jump stands on its OpenStreetMap outline (way ids below): the two big
 * hills, the 60 m hill to their right and the three small ones for children. The slope under them is
 * the laser-scanned ground, which already has the landing hills in it, so a landing is a sheet of green
 * mats laid on it between its two mapped edges; the inrun runs on supports above it. The big hills and
 * the 60 m hill run out into one flat bowl, drawn on its mapped outline (way/257604380) with boards
 * round it and the stands behind them. The road in, with its bridge over the Avisio, is a side road
 * (routes.mjs `accessRoads`, sideBridges.ts). The look (pale green mats, white and blue side boards,
 * the stepped judges' tower, tall masts with square lamp racks, wooden fences) follows street
 * photos; heights of masts and buildings are judged from those. No event marks, no names.
 */
interface Jump {
  osm: string;
  /** Top and end (the take-off) of the inrun, [lon, lat]. */
  top: [number, number];
  table: [number, number];
  /** Metres of landing slope past the take-off. */
  landing: number;
  /** Half width of the inrun. */
  inrun: number;
  /** The landing's two mapped edges, from the take-off down, as many points each. None: it shares its neighbour's. */
  edges?: [[number, number][], [number, number][]];
  /** Take-off and start above the ground. */
  lift: [number, number];
  /** The size of the hill: a line across the landing this far down. */
  k: number;
  board: number;
  cabin: boolean;
}

const PALE = 0xc6cccb;

export const SKI_JUMPS: readonly Jump[] = [
  {
    osm: 'way/663138445', top: [11.606411, 46.330356], table: [11.605115, 46.330109], landing: 162, inrun: 2.3, lift: [3, 6], k: 98, board: PALE, cabin: true,
    edges: [
      [[11.605112, 46.330134], [11.60453, 46.330061], [11.603946, 46.329978], [11.602907, 46.329803]],
      [[11.605134, 46.330074], [11.604528, 46.329923], [11.604027, 46.329791], [11.603276, 46.329652]],
    ],
  },
  {
    osm: 'way/663138446', top: [11.607023, 46.330221], table: [11.605538, 46.329943], landing: 186, inrun: 2.5, lift: [3.2, 11], k: 125, board: 0x2f6da8, cabin: true,
    edges: [
      [[11.605514, 46.32998], [11.604875, 46.329902], [11.604229, 46.329805], [11.603276, 46.329652]],
      [[11.605545, 46.329899], [11.604914, 46.329747], [11.60414, 46.329541], [11.603051, 46.329359]],
    ],
  },
  {
    osm: 'way/663158904', top: [11.603663, 46.327955], table: [11.603213, 46.328423], landing: 98, inrun: 1.7, lift: [2.2, 5], k: 60, board: PALE, cabin: true,
    edges: [
      [[11.603261, 46.328441], [11.602579, 46.32921], [11.602505, 46.329373]],
      [[11.603179, 46.328414], [11.602487, 46.329088], [11.602301, 46.329284]],
    ],
  },
  {
    osm: 'way/663138463', top: [11.603526, 46.328688], table: [11.603122, 46.328931], landing: 48, inrun: 1.2, lift: [1.4, 2.4], k: 33, board: PALE, cabin: false,
    edges: [
      [[11.603111, 46.328984], [11.602748, 46.329211], [11.602604, 46.329314]],
      [[11.603057, 46.328941], [11.602681, 46.329156], [11.602485, 46.329306]],
    ],
  },
  {
    osm: 'way/663138462', top: [11.603343, 46.328877], table: [11.603044, 46.329084], landing: 30, inrun: 1, lift: [1, 1.8], k: 19, board: PALE, cabin: false,
  },
  {
    osm: 'way/663138461', top: [11.603181, 46.329034], table: [11.603031, 46.329115], landing: 26, inrun: 0.9, lift: [0.7, 1.2], k: 10, board: PALE, cabin: false,
    edges: [
      [[11.603034, 46.329124], [11.602829, 46.329266], [11.60268, 46.32937]],
      [[11.602994, 46.329091], [11.602759, 46.329224], [11.602604, 46.329314]],
    ],
  },
];

/** Judges' tower (way/1474711295): the middle of its lower and upper end. */
const TOWER: [number, number][] = [[11.604086, 46.330248], [11.604496, 46.330307]];

/** Mapped floodlight masts by the outrun (nodes 6207504886-89, 6207504906-07), then the ones a rider sees up the slopes in photos. [lon, lat, height] */
const MASTS: [number, number, number][] = [
  [11.602523, 46.330019, 34], [11.603057, 46.330145, 30], [11.603695, 46.330226, 26], [11.604672, 46.330244, 24],
  [11.601832, 46.329758, 34], [11.601624, 46.329542, 34],
];
/** Masts along a jump: [jump index, metres from the start, metres to its right, height]. */
const HILL_MASTS: [number, number, number, number][] = [[1, 40, 16, 16], [1, 125, 19, 18], [1, 190, 24, 20], [2, 45, -12, 14], [2, 110, -15, 16], [2, 80, 14, 16]];

/** The bowl the hills run out into (way/257604380): its rim round to the 60 m hill, then the feet of the small hills and the big landing. */
export const OUTRUN: readonly [number, number][] = [
  [11.602907, 46.329803], [11.602309, 46.329701], [11.60218, 46.329667], [11.601954, 46.329578], [11.601886, 46.329565], [11.601832, 46.329553],
  [11.601772, 46.329523], [11.601732, 46.329489], [11.601726, 46.329455], [11.601736, 46.329411], [11.601779, 46.32929], [11.601801, 46.329239],
  [11.601826, 46.329211], [11.601886, 46.329187], [11.601979, 46.329187], [11.602044, 46.329186], [11.602087, 46.329179], [11.602437, 46.329114],
  [11.602487, 46.329088], [11.602579, 46.32921], [11.602681, 46.329156], [11.602759, 46.329224], [11.602829, 46.329266], [11.602928, 46.32932],
  [11.603051, 46.329359], [11.603276, 46.329652],
];
/** Points of OUTRUN with boards along them; the way in from the car park opens between the 15th and the 16th. */
const RIM: readonly [number, number][] = [[0, 14], [15, 17]];

/** Stands round the outrun, each a line along its front row (on the map) and how many rows deep. */
const STANDS: readonly { osm: string; front: readonly [number, number][]; rows: number }[] = [
  { osm: 'way/663138449', front: [[11.601961, 46.329612], [11.601854, 46.329593], [11.601778, 46.329566], [11.601719, 46.329523], [11.601685, 46.32947], [11.601678, 46.329414], [11.601702, 46.329347]], rows: 7 },
  { osm: 'way/663138450', front: [[11.601709, 46.329302], [11.601741, 46.329223], [11.601779, 46.329164], [11.601856, 46.32914], [11.601931, 46.329119]], rows: 8 },
  { osm: 'way/263403528', front: [[11.60209, 46.329101], [11.602208, 46.329087], [11.602415, 46.329062], [11.60252, 46.329021]], rows: 19 },
];

/** The centre's buildings on their mapped outlines: height of the walls, and of the ground floor's window band (0: none). */
const HOUSES: readonly { osm: string; ring: readonly [number, number][]; h: number; wall: number; band: number }[] = [
  { osm: 'way/663138448', ring: [[11.602053, 46.32991], [11.60209, 46.329894], [11.601886, 46.329671], [11.601849, 46.329687]], h: 2.8, wall: 0xd9d3c4, band: 1.2 },
  { osm: 'way/663138479', ring: [[11.60252, 46.330153], [11.603075, 46.330119], [11.603068, 46.330062], [11.602513, 46.330096]], h: 3.4, wall: 0xd9d3c4, band: 1.2 },
  { osm: 'way/663138447', ring: [[11.603251, 46.330177], [11.603366, 46.33021], [11.603415, 46.330126], [11.6033, 46.330094]], h: 6, wall: 0x8a6a4b, band: 1.4 },
  { osm: 'way/1163083799', ring: [[11.603138, 46.329089], [11.603071, 46.329132], [11.603111, 46.329162], [11.603178, 46.329119]], h: 3, wall: 0x8a6a4b, band: 0 },
  { osm: 'way/663138451', ring: [[11.601703, 46.329064], [11.601819, 46.329042], [11.601835, 46.329011], [11.601786, 46.328867], [11.601596, 46.328901], [11.601482, 46.329225], [11.601644, 46.32925]], h: 4.4, wall: 0xcfc8b8, band: 1.6 },
];

/** The roof over the stadium building and the way in beside it (way/263403529), and its free corners, which stand on posts. */
const ROOF: { ring: readonly [number, number][]; posts: readonly [number, number][] } = {
  ring: [[11.602047, 46.32882], [11.602092, 46.328938], [11.601962, 46.328957], [11.601747, 46.328994], [11.601671, 46.329254], [11.601484, 46.329224], [11.601598, 46.328901], [11.601788, 46.328866]],
  posts: [[11.602035, 46.328832], [11.602075, 46.328932], [11.60199, 46.328945], [11.601965, 46.32884]],
};

/** The wooden fences on the grass bank between the river and the outrun: their distance from the stadium's edge line. */
const BANK: [number, number][] = [[11.60143, 46.32935], [11.60153, 46.32966], [11.60176, 46.32995], [11.60212, 46.33021]];

const MATS = 0x74a37c, DECK = 0xd3d8d6, STEEL = 0x8b9196, CONCRETE = 0xb7b3aa, TIMBER = 0x7d5a3c, GLASS = 0x33454f;
const deg = Math.PI / 180;

type V = [number, number, number];

/** Loose triangles, painted and handed to the batch as one piece. */
class Sheet {
  private p: number[] = [];
  tri(a: V, b: V, c: V): void {
    this.p.push(...a, ...b, ...c);
  }
  quad(a: V, b: V, c: V, d: V): void {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }
  /** Seen from both sides. */
  both(a: V, b: V, c: V, d: V): void {
    this.quad(a, b, c, d);
    this.quad(d, c, b, a);
  }
  geom(color: number, seed = 1, jitter = 0.03): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.computeVertexNormals();
    return paint(g, color, { crease: 0, jitter, seed });
  }
}

export interface JumpLine {
  /** Start of the inrun, unit vector down it. */
  x: number;
  z: number;
  ux: number;
  uz: number;
  /** Metres of inrun and of the whole jump. */
  table: number;
  end: number;
}

function project(site: Site): (p: readonly [number, number] | readonly number[]) => { x: number; z: number } {
  const o = site.route.def.track!.origin!;
  return ([lon, lat]) => ({ x: (lon - o.lon) * deg * Math.cos(o.lat * deg) * 6371000, z: -(lat - o.lat) * deg * 6371000 });
}

export function jumpLine(site: Site, j: Jump): JumpLine {
  const at = project(site);
  const a = at(j.top), b = at(j.table);
  const table = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: a.x, z: a.z, ux: (b.x - a.x) / table, uz: (b.z - a.z) / table, table, end: table + j.landing };
}

/** The drawn ground at a point, whichever tile size draws it. */
function drawn(site: Site, x: number, z: number): number {
  const near = Math.max(site.ground(x, z), site.field.groundMesh(x, z, 8).y);
  // From afar a hollow is drawn as a chord over it.
  return Math.min(near + 1.2, Math.max(near, site.field.groundMesh(x, z, 16).y, site.field.groundMesh(x, z, 32).y));
}

/**
 * Height of the inrun's deck every `step` metres from its start: about 35 degrees, then a curve to
 * the 11 degrees of a real take-off, raised as a whole where the slope would come through it.
 */
export function inrunProfile(length: number, start: number, table: number, ground: (s: number) => number, step: number): number[] {
  const n = Math.round(length / step);
  const flat = 0.19, lip = Math.min(6, length * 0.08), bend = length * 0.35;
  const rest = length - lip - bend;
  // Rise = flat·lip + bend·(flat + m)/2 + m·rest.
  const m = Math.max(flat, (start - table - flat * lip - (flat * bend) / 2) / (bend / 2 + rest));
  const out: number[] = [];
  let up = 0;
  for (let k = 0; k <= n; k++) {
    const s = (k * length) / n, d = length - s;
    const c = Math.min(Math.max(0, d - lip), bend);
    const y = table + flat * Math.min(d, lip) + flat * c + ((m - flat) * c * c) / (2 * bend) + m * Math.max(0, d - lip - bend);
    out.push(y);
    up = Math.max(up, ground(s) + 0.7 - y);
  }
  return out.map((y) => y + up);
}

function buildJump(site: Site, j: Jump, seed: number): void {
  const L = jumpLine(site, j);
  const at = (s: number, w: number): [number, number] => [L.x + L.ux * s - L.uz * w, L.z + L.uz * s + L.ux * w];
  const g = (s: number, w: number) => drawn(site, ...at(s, w));
  const v = (s: number, w: number, y: number): V => {
    const [x, z] = at(s, w);
    return [x, y, z];
  };
  const across = (s: number, half: number) => Math.max(...[-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((q) => g(s, q * half)));
  const add = (sheet: Sheet, color: number, mat: MatKind = 'matte', jitter = 0.03) => site.props.addWorld(sheet.geom(color, seed, jitter), mat);

  // The inrun.
  const step = Math.min(6, L.table / 4), n = Math.round(L.table / step), hi = j.inrun;
  const deckY = inrunProfile(L.table, across(0, hi) + j.lift[1], across(L.table, hi) + j.lift[0], (s) => across(s, hi), step);
  const deck = new Sheet(), side = new Sheet(), legs: THREE.BufferGeometry[] = [];
  const rail = hi > 1.4 ? 1 : 0.6, deep = hi > 1.4 ? 0.9 : 0.4;
  for (let k = 0; k < n; k++) {
    const s0 = (k * L.table) / n, s1 = ((k + 1) * L.table) / n, y0 = deckY[k], y1 = deckY[k + 1];
    deck.quad(v(s0, hi, y0), v(s1, hi, y1), v(s1, -hi, y1), v(s0, -hi, y0));
    for (const w of [-hi, hi]) side.both(v(s0, w, y0 - deep), v(s1, w, y1 - deep), v(s1, w, y1 + rail), v(s0, w, y0 + rail));
    side.quad(v(s0, -hi, y0 - deep), v(s1, -hi, y1 - deep), v(s1, hi, y1 - deep), v(s0, hi, y0 - deep));
    if (k % 2 === 0) for (const w of [-hi * 0.75, hi * 0.75]) {
      const low = g(s0, w) - 1.5, top = y0 - deep;
      if (top - low < 2.2) continue;
      const [x, z] = at(s0, w);
      legs.push(new THREE.BoxGeometry(0.5, top - low, 0.5).translate(x, (top + low) / 2, z));
    }
  }
  // The take-off's front, down to the knoll.
  const yT = deckY[n];
  const front = new Sheet();
  front.both(v(L.table, -hi, g(L.table, -hi) - 1.5), v(L.table, hi, g(L.table, hi) - 1.5), v(L.table, hi, yT), v(L.table, -hi, yT));
  add(deck, DECK);
  add(side, 0xb4bbbd, 'matte', 0.05);
  add(front, CONCRETE);
  if (legs.length) site.props.addWorld(paint(merge(legs.map((l) => l.toNonIndexed())), STEEL, { crease: 0 }), 'matte');
  if (j.cabin) {
    // The start house: a box on the same supports, a window band looking down the hill.
    const y = deckY[0], yaw = Math.atan2(-L.uz, L.ux), [cx, cz] = at(-3.2, 0);
    const put = (d: number, h: number, w: number, up: number, along: number, color: number) =>
      site.props.addWorld(paint(new THREE.BoxGeometry(d, h, w).translate(along, up + h / 2, 0).rotateY(yaw).translate(cx, y, cz), color, { crease: 0 }), 'matte');
    const low = g(-3, 0) - 2 - y;
    put(5.5, -low - 0.9, 2.6, low, 0, CONCRETE);
    put(6.4, 4.2, hi * 2 + 2.6, -0.9, 0, 0xdfe3e2);
    put(0.2, 1.3, hi * 2 + 1.6, 1.4, 3.2, GLASS);
    put(7.6, 0.4, hi * 2 + 3.6, 3.3, 0.3, 0x40505c);
  }

  if (j.edges) buildLanding(site, j, seed);

  // Nothing else is built or grows on it.
  const yaw = Math.atan2(-L.uz, L.ux);
  const [ix, iz] = at(L.table / 2 - 3, 0), [lx, lz] = at(L.table + j.landing / 2, 0);
  site.occupy(ix, iz, yaw, L.table + 8, hi * 2 + 3, 4);
  site.occupy(lx, lz, yaw, j.landing, j.k > 90 ? 30 : j.k * 0.24 + 4, 4);
}

/** A line through `pts` at even steps: `n` + 1 points. */
function along(pts: { x: number; z: number }[], n: number): { x: number; z: number }[] {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  let i = 1;
  return Array.from({ length: n + 1 }, (_, k) => {
    const s = (k / n) * cum[cum.length - 1];
    while (i < pts.length - 1 && cum[i] < s) i++;
    const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1]);
    return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, z: pts[i - 1].z + (pts[i].z - pts[i - 1].z) * t };
  });
}

/** A landing's surface: `v(k, t)` on step k of m (they follow the edges, so a step runs aslant), t from edge to edge. */
function landingSurface(site: Site, j: Jump) {
  const at = project(site), big = j.inrun > 1.4;
  const m = Math.round(j.landing / 5), [A, B] = j.edges!.map((e) => along(e.map(at), m));
  const p = (k: number, t: number) => ({ x: A[k].x + (B[k].x - A[k].x) * t, z: A[k].z + (B[k].z - A[k].z) * t });
  // Height at both edges per step: the straight line across that fits the ground best, raised clear of it.
  const Q = big ? 12 : 6;
  const fit = (k: number): [number, number] => {
    const h = Array.from({ length: Q + 1 }, (_, q) => drawn(site, p(k, q / Q).x, p(k, q / Q).z));
    const mean = h.reduce((a, y) => a + y, 0) / (Q + 1);
    let xy = 0, xx = 0;
    h.forEach((y, q) => { xy += (q / Q - 0.5) * (y - mean); xx += (q / Q - 0.5) ** 2; });
    const tilt = xy / xx, up = Math.max(...h.map((y, q) => y - mean - tilt * (q / Q - 0.5)));
    return [mean + up - tilt / 2 + 0.35, mean + up + tilt / 2 + 0.35];
  };
  const raw = A.map((_, k) => fit(k));
  const ys = raw.map((y, k) => [0, 1].map((e) => Math.max(y[e], ((raw[k - 1] ?? y)[e] + 2 * y[e] + (raw[k + 1] ?? y)[e]) / 4)));
  // Faces up whichever way the edges are given.
  const right = (B[0].x - A[0].x) * (A[1].z - A[0].z) - (B[0].z - A[0].z) * (A[1].x - A[0].x) > 0;
  // The last metres of the big hills run out onto the bowl's own ground.
  const run = big ? 5 : 0;
  const v = (k: number, t: number, up = 0): V => {
    const q = p(k, t), flat = ys[k][0] + (ys[k][1] - ys[k][0]) * t, w = run ? Math.max(0, k - (m - run)) / run : 0;
    return [q.x, up + (w ? flat + (drawn(site, q.x, q.z) + 0.27 - flat) * w * w * (3 - 2 * w) : flat), q.z];
  };
  return { big, m, A, B, p, v, right };
}

/**
 * The red lines across a big hill, each from edge to edge as points of its upper and lower side:
 * level, as they look on the real hill, not along the landing's own aslant steps.
 */
export function landingLines(site: Site, j: Jump): [V, V][][] {
  const { big, m, v } = landingSurface(site, j), N = 24;
  return (big ? [j.k * 0.72, j.k * 0.84] : []).map((down) => {
    const mid = (down / j.landing) * m, k0 = Math.floor(mid);
    const on = (k: number, t: number): V => {
      const i = Math.min(m - 1, Math.max(0, Math.floor(k))), a = v(i, t, 0.1), b = v(i + 1, t, 0.1);
      return [0, 1, 2].map((e) => a[e] + (b[e] - a[e]) * (k - i)) as V;
    };
    const y = on(mid, 0.5)[1];
    return Array.from({ length: N + 1 }, (_, q): [V, V] => {
      const t = q / N;
      // The step nearest the middle's where this column of the hill comes down through that height.
      let i = 0;
      for (let k = 0; k < m; k++) if (v(k, t, 0.1)[1] >= y && v(k + 1, t, 0.1)[1] < y && (!i || Math.abs(k - k0) < Math.abs(i - k0))) i = k;
      const a = v(i, t, 0.1), b = v(i + 1, t, 0.1), k = i + (a[1] - y) / (a[1] - b[1]);
      return [on(k, t), on(k + 0.7 / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), t)];
    });
  });
}

/** The landing: a sheet of mats between the mapped edges, flat from edge to edge and just over the slope, boards down both sides. */
function buildLanding(site: Site, j: Jump, seed: number): void {
  const { big, m, A, B, p, v, right } = landingSurface(site, j);
  const bowl = OUTRUN.map(project(site));
  const inBowl = (q: { x: number; z: number }) => bowl.reduce((on, a, i) => {
    const b = bowl[(i + 1) % bowl.length];
    return a.z > q.z !== b.z > q.z && q.x < ((b.x - a.x) * (q.z - a.z)) / (b.z - a.z) + a.x ? !on : on;
  }, false);
  const mats = new Sheet(), boards = new Sheet(), lines = new Sheet();
  const tall = big ? 0.8 : 0.4, cols = big ? 8 : 2;
  const face = (sheet: Sheet, a: V, b: V, c: V, d: V) => (right ? sheet.quad(a, b, c, d) : sheet.quad(d, c, b, a));
  const low = (k: number, t: number): V => { const q = p(k, t); return [q.x, site.ground(q.x, q.z) - 1, q.z]; };
  for (let k = 0; k < m; k++) {
    for (let q = 0; q < cols; q++) face(mats, v(k, q / cols), v(k + 1, q / cols), v(k + 1, (q + 1) / cols), v(k, (q + 1) / cols));
    // No boards where a hill has run out into the bowl.
    for (const t of [0, 1]) if (!inBowl(p(k + 1, t ? 0.9 : 0.1))) boards.both(low(k, t), low(k + 1, t), v(k + 1, t, tall), v(k, t, tall));
  }
  for (let k = 1; k <= m; k += 3) site.props.clearing(p(k, 0.5).x, p(k, 0.5).z, Math.hypot(A[k].x - B[k].x, A[k].z - B[k].z) / 2 + 3);
  // The foot, down onto the outrun.
  for (let q = 0; q < cols; q++) mats.both(low(m, q / cols), low(m, (q + 1) / cols), v(m, (q + 1) / cols), v(m, q / cols));
  for (const line of landingLines(site, j)) for (let q = 1; q < line.length; q++) face(lines, line[q - 1][0], line[q - 1][1], line[q][1], line[q][0]);
  site.props.addWorld(mats.geom(MATS, seed, 0.05), 'matte');
  site.props.addWorld(boards.geom(j.board, seed, 0.04), 'matte');
  if (big) site.props.addWorld(lines.geom(0xb5322c, seed), 'matte');
}

/** The outrun: turf on the surveyed bowl in two mown tones, boards along its rim. */
function buildOutrun(site: Site): void {
  const ring = OUTRUN.map(project(site));
  const G = 4, xs = ring.map((q) => q.x), zs = ring.map((q) => q.z);
  const h = (x: number, z: number) => drawn(site, x, z) + 0.22;
  const turf = [new Sheet(), new Sheet()];
  // Cut into the ground mesh's own squares, so no corner of the ground comes through.
  const clip = (poly: { x: number; z: number }[], inside: (q: { x: number; z: number }) => number) => poly.flatMap((a, i) => {
    const b = poly[(i + 1) % poly.length], da = inside(a), db = inside(b);
    const cut = { x: a.x + ((b.x - a.x) * da) / (da - db), z: a.z + ((b.z - a.z) * da) / (da - db) };
    return [...(da >= 0 ? [a] : []), ...(da >= 0 !== db >= 0 ? [cut] : [])];
  });
  for (let x = Math.floor(Math.min(...xs) / G) * G; x < Math.max(...xs); x += G) for (let z = Math.floor(Math.min(...zs) / G) * G; z < Math.max(...zs); z += G) {
    let poly = clip(ring, (q) => q.x - x);
    poly = clip(poly, (q) => x + G - q.x);
    poly = clip(poly, (q) => q.z - z);
    poly = clip(poly, (q) => z + G - q.z);
    if (poly.length < 3) continue;
    const sheet = turf[Math.floor(z / (G * 2)) & 1];
    for (const t of THREE.ShapeUtils.triangulateShape(poly.map((q) => new THREE.Vector2(q.x, q.z)), [])) {
      let [a, b, c] = t.map((k) => poly[k]);
      if ((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x) > 0) [b, c] = [c, b];
      sheet.tri([a.x, h(a.x, a.z), a.z], [b.x, h(b.x, b.z), b.z], [c.x, h(c.x, c.z), c.z]);
    }
  }
  turf.forEach((t, k) => site.props.addWorld(t.geom(k ? 0x86b06c : 0x7ba663, 7, 0.03), 'matte'));

  const boards = [new Sheet(), new Sheet()];
  for (const [from, to] of RIM) {
    const line = ring.slice(from, to + 1);
    let len = 0;
    for (let i = 1; i < line.length; i++) len += Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z);
    const n = Math.max(1, Math.round(len / 3)), pts = along(line, n);
    for (let k = 0; k < n; k++) {
      const a = pts[k], b = pts[k + 1], ya = h(a.x, a.z), yb = h(b.x, b.z);
      // Mostly white, every fourth one blue.
      boards[k % 4 === 3 ? 1 : 0].both([a.x, ya - 1.2, a.z], [b.x, yb - 1.2, b.z], [b.x, yb + 1.1, b.z], [a.x, ya + 1.1, a.z]);
    }
  }
  boards.forEach((b, k) => site.props.addWorld(b.geom(k ? 0x2f6da8 : 0xe3e6e4, 9, 0.02), 'matte'));
  const mid = project(site)([11.60222, 46.3294]);
  site.occupy(mid.x, mid.z, 0, 92, 62, 2);
  for (const x of [-36, -12, 12, 36]) for (const z of [-14, 14]) site.props.clearing(mid.x + x, mid.z + z, 21);
}

/** A mast with a square rack of lamps, turned to the outrun. */
function mast(x: number, y: number, z: number, h: number, yaw: number): [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry] {
  const wide = h > 22 ? 5 : 3, rows = h > 22 ? 3 : 2;
  const seat = (g: THREE.BufferGeometry) => g.rotateY(yaw).translate(x, y, z);
  const rack: THREE.BufferGeometry[] = [], lamps: THREE.BufferGeometry[] = [];
  for (let r = 0; r < rows; r++) {
    rack.push(new THREE.BoxGeometry(0.18, 0.18, wide).translate(0, h - r * 1.1, 0));
    for (let k = 0; k < wide; k++) lamps.push(new THREE.BoxGeometry(0.35, 0.6, 0.65).rotateZ(-0.5).translate(0.3, h + 0.35 - r * 1.1, k - (wide - 1) / 2));
  }
  rack.push(new THREE.BoxGeometry(1.1, 0.12, wide).translate(-0.4, h - rows * 1.1, 0));
  return [seat(new THREE.CylinderGeometry(0.28, h > 22 ? 0.6 : 0.4, h + 2, 7).translate(0, h / 2 - 1, 0)), seat(merge(rack.map((g) => g.toNonIndexed()))), seat(merge(lamps.map((g) => g.toNonIndexed())))];
}

/** Places the stadium; returns the jumps standing (a test counts them). */
export function placeSkiJumps(site: Site): number {
  if (site.route.def.id !== 'san-pellegrino-valles' || !site.route.def.track?.origin) return 0;
  const at = project(site);
  SKI_JUMPS.forEach((j, k) => buildJump(site, j, 31 + k));
  const world = (g: THREE.BufferGeometry, color: number, mat: MatKind = 'matte') => site.props.addWorld(paint(g, color, { crease: 0, jitter: 0.02 }), mat);

  // The judges' tower: rooms stepping up the slope beside the big hills, a tall block at the foot.
  {
    const a = at(TOWER[0]), b = at(TOWER[1]);
    const len = Math.hypot(b.x - a.x, b.z - a.z), yaw = Math.atan2(-(b.z - a.z), b.x - a.x);
    const wood: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [], roof: THREE.BufferGeometry[] = [], pale: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 4; k++) {
      const t = (k + 0.5) / 4, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = site.ground(x, z), h = k === 0 ? 20 : 7.5;
      const seat = (g: THREE.BufferGeometry) => g.rotateY(yaw).translate(x, y, z).toNonIndexed();
      const d = len / 4;
      (k === 0 ? pale : wood).push(seat(new THREE.BoxGeometry(d, h + 5, 6.6).translate(0, (h - 5) / 2, 0)));
      roof.push(seat(new THREE.BoxGeometry(d + 0.8, 0.35, 7.6).translate(0, h + 0.17, 0)));
      for (let y0 = h - 2.6; y0 > (k === 0 ? 6 : 4); y0 -= 3.4) for (const e of [-1, 1]) glass.push(seat(new THREE.BoxGeometry(d - 1.4, 1.5, 0.1).translate(0, y0 + 0.75, e * 3.33)));
      if (k === 0) for (let y0 = h - 2.6; y0 > 6; y0 -= 3.4) glass.push(seat(new THREE.BoxGeometry(0.1, 1.5, 5.2).translate(-d / 2 - 0.03, y0 + 0.75, 0)));
      if (k === 0) site.solid(x, z, yaw, d, 6.6, y, h);
    }
    world(merge(wood), 0x6d4a33);
    world(merge(pale), 0xcfccc2);
    world(merge(roof), 0x4a5054);
    world(merge(glass), GLASS);
    site.occupy((a.x + b.x) / 2, (a.z + b.z) / 2, yaw, len, 8, 2);
  }

  buildOutrun(site);

  const run = at([11.6023, 46.3295]);
  const TREAD = 0.88;
  for (const s of STANDS) {
    const line = s.front.map(at);
    // Away from the outrun at every point of the front row, mitred so the rows of two stretches meet.
    const e = Math.hypot(line[0].x + (line[1].z - line[0].z) - run.x, line[0].z - (line[1].x - line[0].x) - run.z) > Math.hypot(line[0].x - run.x, line[0].z - run.z) ? 1 : -1;
    const normal = (i: number) => {
      const a = line[i], b = line[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
      return { x: ((b.z - a.z) / l) * e, z: (-(b.x - a.x) / l) * e };
    };
    const out = line.map((_, i) => {
      const a = normal(Math.max(0, i - 1)), b = normal(Math.min(line.length - 2, i));
      const x = a.x + b.x, z = a.z + b.z, k = 2 / (x * x + z * z);
      return { x: x * k, z: z * k };
    });
    const p = (i: number, d: number, y: number): V => [line[i].x + out[i].x * d, y, line[i].z + out[i].z * d];
    const g = (i: number, d: number) => drawn(site, line[i].x + out[i].x * d, line[i].z + out[i].z * d);
    const rows = new Sheet(), seats = new Sheet(), back = new Sheet(), rail: THREE.BufferGeometry[] = [];
    // One height per row for the whole stand: 40 cm up each, or on the bank where that is steeper.
    const tops: number[][] = line.map(() => []);
    for (let r = 0; r < s.rows; r++) line.forEach((_, i) => tops[i].push(Math.max(r ? tops[i][r - 1] + 0.4 : g(i, 0) + 0.5, g(i, (r + 1) * TREAD) + 0.15)));
    for (let i = 0; i + 1 < line.length; i++) {
      for (let r = 0; r < s.rows; r++) {
        const d0 = r * TREAD, d1 = d0 + TREAD, ya = tops[i][r], yb = tops[i + 1][r];
        const la = r ? tops[i][r - 1] : ya - 2.5, lb = r ? tops[i + 1][r - 1] : yb - 2.5;
        rows.both(p(i, d0, la), p(i + 1, d0, lb), p(i + 1, d0, yb), p(i, d0, ya));
        rows.both(p(i, d0, ya), p(i + 1, d0, yb), p(i + 1, d1, yb), p(i, d1, ya));
        // The bench on it.
        seats.both(p(i, d0 + 0.45, ya + 0.32), p(i + 1, d0 + 0.45, yb + 0.32), p(i + 1, d0 + 0.8, yb + 0.32), p(i, d0 + 0.8, ya + 0.32));
        seats.both(p(i, d0 + 0.45, ya + 0.12), p(i + 1, d0 + 0.45, yb + 0.12), p(i + 1, d0 + 0.45, yb + 0.32), p(i, d0 + 0.45, ya + 0.32));
      }
      // The back: a concrete foot, timber boarding over it, a rail along the top.
      const D = s.rows * TREAD, ya = tops[i][s.rows - 1], yb = tops[i + 1][s.rows - 1];
      const fa = Math.min(ya, g(i, D) + 0.7), fb = Math.min(yb, g(i + 1, D) + 0.7);
      rows.both(p(i, D, fa - 3), p(i + 1, D, fb - 3), p(i + 1, D, fb), p(i, D, fa));
      back.both(p(i, D + 0.06, fa), p(i + 1, D + 0.06, fb), p(i + 1, D + 0.06, yb + 0.5), p(i, D + 0.06, ya + 0.5));
      const a = new THREE.Vector3(...p(i, D, ya)), b = new THREE.Vector3(...p(i + 1, D, yb)), l = a.distanceTo(b), n = Math.max(1, Math.round(l / 2.5));
      const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), b.clone().sub(a).normalize());
      const c = a.clone().lerp(b, 0.5);
      rail.push(new THREE.BoxGeometry(l + 0.08, 0.09, 0.09).applyQuaternion(turn).translate(c.x, c.y + 1.15, c.z).toNonIndexed());
      for (let k = 0; k <= n; k++) {
        const q = a.clone().lerp(b, k / n);
        rail.push(new THREE.BoxGeometry(0.08, 1.2, 0.08).translate(q.x, q.y + 0.58, q.z).toNonIndexed());
        // Boards' uprights, so a long back is not one blank face.
        const o = out[i], foot = fa + ((fb - fa) * k) / n;
        if (q.y - foot > 0.4) rail.push(new THREE.BoxGeometry(0.16, q.y - foot, 0.16).translate(q.x + o.x * 0.1, (q.y + foot) / 2, q.z + o.z * 0.1).toNonIndexed());
      }
      const m = p(i, D / 2, 0), w = p(i + 1, D / 2, 0);
      site.occupy((m[0] + w[0]) / 2, (m[2] + w[2]) / 2, Math.atan2(-(w[2] - m[2]), w[0] - m[0]), l, D, 1);
    }
    // Both ends closed.
    for (const i of [0, line.length - 1]) for (let r = 0; r < s.rows; r++) {
      const d0 = r * TREAD, d1 = d0 + TREAD, y = tops[i][r];
      rows.both(p(i, d0, g(i, d0) - 1.5), p(i, d1, g(i, d1) - 1.5), p(i, d1, y), p(i, d0, y));
    }
    site.props.addWorld(rows.geom(CONCRETE, 5), 'matte');
    site.props.addWorld(seats.geom(0xd7dad8, 5), 'matte');
    site.props.addWorld(back.geom(0x8a6a4b, 5, 0.06), 'matte');
    world(merge(rail), STEEL);
  }

  /** Straight walls on an outline, from `low` to `high`, and a flat top (and underside) `over` metres wider. */
  const box = (ring: { x: number; z: number }[], low: number, high: number): THREE.BufferGeometry => {
    const sheet = new Sheet();
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      sheet.both([a.x, low, a.z], [b.x, low, b.z], [b.x, high, b.z], [a.x, high, a.z]);
    });
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(ring.map((q) => new THREE.Vector2(q.x, q.z)), [])) for (const y of [low, high]) {
      const t = [a, b, c].map((k): V => [ring[k].x, y, ring[k].z]);
      sheet.tri(t[0], t[1], t[2]);
      sheet.tri(t[2], t[1], t[0]);
    }
    return sheet.geom(0xffffff);
  };
  const grown = (ring: { x: number; z: number }[], by: number) => {
    const cx = ring.reduce((a, q) => a + q.x, 0) / ring.length, cz = ring.reduce((a, q) => a + q.z, 0) / ring.length;
    return ring.map((q) => { const l = Math.hypot(q.x - cx, q.z - cz); return { x: q.x + ((q.x - cx) / l) * by, z: q.z + ((q.z - cz) / l) * by }; });
  };
  for (const h of HOUSES) {
    const ring = h.ring.map(at), ys = ring.map((q) => site.ground(q.x, q.z)), y = (Math.max(...ys) + Math.min(...ys)) / 2, low = Math.min(...ys) - 1.5;
    world(box(ring, low, y + h.h), h.wall);
    if (h.osm !== 'way/663138451') world(box(grown(ring, 0.8), y + h.h, y + h.h + 0.35), 0x6b4b36);
    const glass: THREE.BufferGeometry[] = [], area = ring.reduce((a, q, i) => { const b = ring[(i + 1) % ring.length]; return a + q.x * b.z - b.x * q.z; }, 0);
    let long = 0, yaw = 0;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], l = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / l, dz = (b.z - a.z) / l, e = Math.sign(area) * 0.04;
      if (l > long) [long, yaw] = [l, Math.atan2(-dz, dx)];
      if (!h.band || l < 5) return;
      // Windows in bays, a pier between them.
      const n = Math.max(1, Math.round((l - 1) / 3.6)), w = (l - 1) / n;
      for (let k = 0; k < n; k++) {
        const s = 0.5 + w * (k + 0.5);
        glass.push(new THREE.BoxGeometry(w - 0.7, h.band, 0.1).rotateY(Math.atan2(-dz, dx)).translate(a.x + dx * s + dz * e, y + h.h - 0.5 - h.band / 2, a.z + dz * s - dx * e).toNonIndexed());
      }
    });
    if (glass.length) world(merge(glass), GLASS);
    // The box round it along its longest wall.
    const c = Math.cos(yaw), n = Math.sin(yaw), us = ring.map((q) => q.x * c - q.z * n), vs = ring.map((q) => q.x * n + q.z * c);
    const u = (Math.max(...us) + Math.min(...us)) / 2, v = (Math.max(...vs) + Math.min(...vs)) / 2, d = Math.max(...us) - Math.min(...us), w = Math.max(...vs) - Math.min(...vs);
    site.occupy(u * c + v * n, -u * n + v * c, yaw, d, w, 2);
    site.solid(u * c + v * n, -u * n + v * c, yaw, d, w, y, h.h);
  }
  {
    // The roof, on the building's walls and on posts over the way in.
    const hall = HOUSES[HOUSES.length - 1].ring.map(at).map((q) => site.ground(q.x, q.z));
    const y = (Math.max(...hall) + Math.min(...hall)) / 2 + HOUSES[HOUSES.length - 1].h;
    const top = Math.max(y, ...ROOF.posts.map(at).map((q) => site.ground(q.x, q.z) + 3.4));
    world(box(grown(ROOF.ring.map(at), 0.6), y, top + 0.45), 0x5b646a);
    world(merge(ROOF.posts.map(at).map((q) => { const g = site.ground(q.x, q.z) - 1; return new THREE.BoxGeometry(0.35, y - g, 0.35).translate(q.x, (y + g) / 2, q.z).toNonIndexed(); })), STEEL);
  }

  // Masts, all looking at the outrun.
  const mid = at([11.6031, 46.32975]);
  const poles: THREE.BufferGeometry[] = [], racks: THREE.BufferGeometry[] = [], lamps: THREE.BufferGeometry[] = [];
  const spots = MASTS.map(([lon, lat, h]) => ({ ...at([lon, lat]), h }));
  for (const [k, s, w, h] of HILL_MASTS) {
    const L = jumpLine(site, SKI_JUMPS[k]);
    spots.push({ x: L.x + L.ux * s - L.uz * w, z: L.z + L.uz * s + L.ux * w, h });
  }
  for (const s of spots) {
    const [p, r, l] = mast(s.x, site.ground(s.x, s.z), s.z, s.h, Math.atan2(-(mid.z - s.z), mid.x - s.x));
    poles.push(p.toNonIndexed());
    racks.push(r);
    lamps.push(l);
    site.occupy(s.x, s.z, 0, 1.5, 1.5, 1.5);
  }
  world(merge(poles), 0xa7adb1);
  world(merge(racks), STEEL);
  world(merge(lamps), 0xe8edee);

  // Two wooden fences along the grass bank toward the road.
  const wood: THREE.BufferGeometry[] = [];
  const line = BANK.map(at);
  for (const back of [0, 9]) for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / l, uz = (b.z - a.z) / l;
    const n = Math.max(1, Math.round(l / 2.5));
    const p = (k: number) => {
      const x = a.x + ux * ((k * l) / n) - uz * back, z = a.z + uz * ((k * l) / n) + ux * back;
      return new THREE.Vector3(x, drawn(site, x, z), z);
    };
    for (let k = 0; k < n; k++) {
      const q = p(k), r = p(k + 1);
      if (site.field.overWater(q.x, q.z) || site.field.overWater(r.x, r.z) || site.field.onSideRoad(q.x, q.z, 1.5) || site.field.onSideRoad(r.x, r.z, 1.5) || !site.free(q.x, q.z, 0, 1, 1)) continue;
      wood.push(new THREE.BoxGeometry(0.16, 1.5, 0.16).translate(q.x, q.y + 0.45, q.z).toNonIndexed());
      for (const up of [0.55, 1.0]) {
        const d = r.clone().sub(q);
        const bar = new THREE.BoxGeometry(d.length(), 0.14, 0.06);
        bar.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.clone().normalize()));
        wood.push(bar.translate((q.x + r.x) / 2, (q.y + r.y) / 2 + up, (q.z + r.z) / 2).toNonIndexed());
      }
    }
  }
  if (wood.length) world(merge(wood), TIMBER);
  return SKI_JUMPS.length;
}
