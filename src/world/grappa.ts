import * as THREE from 'three';
import DATA from '../routes/real/grappa.json';
import { prepare } from './batch';
import { merge, paint, placement } from './geometry';
import type { MatKind, Model } from './materials';
import type { Site } from './site';
import { ROAD_HALF_WIDTH } from './terrainField';

/**
 * What stands beside Monte Grappa outside its town: the inns and farms, the chapel at Campo Croce,
 * the church of Semonzo with its bell tower, the hang-glider ramp, and on the summit the Sacrario
 * (stepped stone tiers with rows of niches, the round chapel with its cross, the Portale Roma and the
 * 14 stones between them), the Caserma Milano and Rifugio Bassano. Every position and size is an
 * OpenStreetMap outline (scripts/real-track/roadside.mjs → routes/real/grappa.json); heights and
 * colours follow street-level imagery and photographs. Low poly, only on this climb.
 */
interface Building { osm: number; kind: string; name?: string; x: number; z: number; l: number; w: number; a: number }
interface Wall { osm: number; retaining?: boolean; x: number[]; z: number[] }
const { buildings: BUILDINGS, walls: WALLS } = DATA as unknown as { buildings: Building[]; walls: Wall[] };

const STONE = 0xdccfb4;
const STONE_DARK = 0xb3a993;
const BRONZE = 0x4b4338;
const PLASTER = [0xeee8da, 0xe6dcc6, 0xf1ede4, 0xd9cfba];
const RUBBLE = 0xa9a08e;
const TILE = [0x9a5a42, 0x8a5340, 0xa3654a];
const TIMBER = 0x5d4a3a;
const SHUTTER = 0x2f6b4c;
const GLASS = 0x39424a;

type Geo = THREE.BufferGeometry;
type Put = (g: Geo, color: number, mat?: MatKind) => void;
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Geo =>
  new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
/** A pitched roof, ridge along x, with its gable ends. */
const gable = (x0: number, x1: number, y: number, rise: number, half: number): Geo => {
  const shape = new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]);
  return new THREE.ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x0, y, 0);
};
const drum = (r0: number, r1: number, y0: number, y1: number, sides: number): Geo =>
  new THREE.CylinderGeometry(r1, r0, y1 - y0, sides).translate(0, (y0 + y1) / 2, 0);

/** Windows in rows down both long sides. */
function windows(l: number, w: number, sills: number[], every = 3.2): Geo {
  const n = Math.max(1, Math.floor((l - 1.6) / every));
  const out: Geo[] = [];
  for (const y of sills) {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * every;
      for (const z of [-w / 2, w / 2]) out.push(box(x - 0.45, x + 0.45, y, y + 1.2, z - 0.06, z + 0.06));
    }
  }
  return merge(out);
}

/** Walls, a pitched roof with eaves and windows; the walls run 4 m into the slope. Returns its height. */
function house(put: Put, l: number, w: number, eaves: number, wall: number, roof: number, shutters = GLASS): number {
  const rise = Math.min(3.2, w * 0.24);
  put(box(-l / 2, l / 2, -4, eaves, -w / 2, w / 2), wall);
  put(gable(-l / 2, l / 2, eaves, rise, w / 2), wall);
  put(gable(-l / 2 - 0.5, l / 2 + 0.5, eaves + 0.12, rise + 0.25, w / 2 + 0.7), roof);
  if (l > 5) put(windows(l, w, eaves > 4.5 ? [1, 3.7] : [1]), shutters);
  return eaves + rise;
}

/** Draws one building about its own centre, long side along x. Returns its height. */
function draw(b: Building, put: Put, k: number): number {
  const { l, w } = b;
  switch (b.kind) {
    case 'hut':
      return house(put, l, w, 2.3, TIMBER, 0x6d665c);
    case 'inn':
      return house(put, l, w, 5.4, PLASTER[2], TILE[1], TIMBER);
    case 'barracks': // low, plastered, green doors and shutters
      return house(put, l, w, 3.4, PLASTER[1], 0x7a6455, SHUTTER);
    case 'refuge': { // white below, timber above, green shutters
      put(box(-l / 2, l / 2, -4, 3, -w / 2, w / 2), PLASTER[2]);
      put(box(-l / 2 - 0.1, l / 2 + 0.1, 3, 5.8, -w / 2 - 0.1, w / 2 + 0.1), TIMBER);
      put(gable(-l / 2 - 0.9, l / 2 + 0.9, 5.8, 2.4, w / 2 + 1), 0x57463b);
      put(windows(l, w, [1], 2.4), SHUTTER);
      put(windows(l, w + 0.2, [3.9], 3.4), GLASS);
      return 8.2;
    }
    case 'church': {
      const nave = l > 15 ? 10 : 6;
      put(box(-l / 2, l / 2, -4, nave, -w / 2, w / 2), PLASTER[1]);
      put(gable(-l / 2 - 0.3, l / 2 + 0.3, nave, w * 0.25, w / 2 + 0.4), TILE[0]);
      if (l > 15) put(windows(l, w, [6.2], 4.5), GLASS);
      return nave + w * 0.25;
    }
    case 'tower': {
      put(box(-l / 2, l / 2, -3, 22, -w / 2, w / 2), RUBBLE);
      put(box(-l / 2 - 0.4, l / 2 + 0.4, 22, 22.8, -w / 2 - 0.4, w / 2 + 0.4), STONE);
      put(box(-l / 2 + 0.3, l / 2 - 0.3, 22.8, 27, -w / 2 + 0.3, w / 2 - 0.3), RUBBLE);
      put(merge([box(-0.9, 0.9, 23.4, 26.2, -w / 2 + 0.2, w / 2 - 0.2), box(-l / 2 + 0.2, l / 2 - 0.2, 23.4, 26.2, -0.9, 0.9)]), 0x2f2c2a);
      put(new THREE.ConeGeometry(l * 0.72, 5.5, 4).rotateY(Math.PI / 4).translate(0, 29.75, 0), TILE[1]);
      return 32;
    }
    case 'chapel':
      put(box(-l / 2, l / 2, -3, 4.2, -w / 2, w / 2), RUBBLE);
      put(gable(-l / 2 - 0.5, l / 2 + 0.5, 4.2, 3, w / 2 + 0.6), 0x6f675d);
      put(merge([box(-0.08, 0.08, 7, 8.6, -0.08, 0.08), box(-0.08, 0.08, 7.9, 8.05, -0.45, 0.45)]), 0x3a3633);
      put(windows(l, w, [1.6], 3), GLASS);
      return 7.2;
    case 'ramp': // the wooden launch ramp, tipped toward the plain
      put(box(-l / 2, l / 2, 0, 0.2, -w / 2, w / 2).rotateZ(0.1).translate(0, 0.7, 0), 0x9a7c56);
      put(merge([-0.4, 0, 0.4].flatMap((u) => [-0.4, 0.4].map((v) => box(u * l - 0.12, u * l + 0.12, -4, 0.7 + u * l * 0.1, v * w - 0.12, v * w + 0.12)))), TIMBER);
      return 1.4;
    case 'stele': // one of the Via Eroica's 14 stones, 2 m tall on the map
      put(box(-l / 2, l / 2, -2, 0.35, -w / 2 - 0.3, w / 2 + 0.3), STONE_DARK);
      put(box(-l / 2 + 0.2, l / 2 - 0.2, 0.35, 2, -w / 2, w / 2), STONE);
      return 2;
    case 'portal': // Portale Roma: a heavy stone gate, open through the middle
      put(merge([box(-l / 2, -1.7, -3, 5.4, -w / 2, w / 2), box(1.7, l / 2, -3, 5.4, -w / 2, w / 2)]), STONE);
      put(box(-l / 2 - 0.3, l / 2 + 0.3, 5.4, 7.4, -w / 2 - 0.3, w / 2 + 0.3), STONE);
      put(box(-l / 2 + 1, l / 2 - 1, 7.4, 8.4, -w / 2 + 0.8, w / 2 - 0.8), STONE_DARK);
      return 8.4;
    case 'sacello': { // the round chapel on the top tier, a dome and the tall white cross
      const r = l / 2;
      put(drum(r + 1.4, r + 1.4, -4, 0.5, 16), STONE_DARK);
      put(drum(r, r, 0.5, 4.6, 16), STONE);
      put(drum(r + 0.35, r + 0.35, 4.6, 5.2, 16), STONE_DARK);
      put(new THREE.SphereGeometry(r * 0.86, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1).translate(0, 5.2, 0), STONE);
      put(merge([0, 1, 2, 3].map((q) => box(-0.8, 0.8, 0.5, 3.2, r - 0.12, r + 0.12).rotateY((q * Math.PI) / 2))), GLASS);
      put(merge([box(-0.28, 0.28, 7.4, 13, -0.28, 0.28), box(-1.7, 1.7, 10.4, 10.96, -0.28, 0.28)]), 0xf2efe8);
      return 13;
    }
    default:
      return house(put, l, w, l * w > 105 ? 5.2 : 3.2, k % 3 === 0 ? RUBBLE : PLASTER[k % PLASTER.length], TILE[k % TILE.length], k % 2 ? TIMBER : SHUTTER);
  }
}

/** The tiers' height above the ground in front of them, metres (three rows of niches). */
const TIER = 4;
const LEDGE = 4.5;

/**
 * One curved wall of the memorial: a stone face with rows of bronze-fronted niches on the side away
 * from the chapel and a paved ledge behind it, level all the way round as the real tiers are.
 */
function placeWall(site: Site, wall: Wall, centre: { x: number; z: number }): void {
  const n = wall.x.length;
  const length = wall.x.reduce((sum, x, i) => (i ? sum + Math.hypot(x - wall.x[i - 1], wall.z[i] - wall.z[i - 1]) : 0), 0);
  const tier = !wall.retaining && length > 30;
  const mx = wall.x.reduce((a, b) => a + b, 0) / n;
  const mz = wall.z.reduce((a, b) => a + b, 0) / n;
  /** Unit vector from a point toward the chapel. */
  const inward = (x: number, z: number): [number, number] => {
    const d = Math.hypot(centre.x - x, centre.z - z) || 1;
    return [(centre.x - x) / d, (centre.z - z) / d];
  };
  const foot = wall.x.map((x, i) => {
    const [ix, iz] = inward(x, wall.z[i]);
    return site.ground(x - ix * 1.5, wall.z[i] - iz * 1.5);
  });
  const base = [...foot].sort((a, b) => a - b)[Math.floor(n / 2)];
  const height = tier ? TIER : wall.retaining ? 5 : 1.1;
  // A tier is level; the low walls and the one beside the road follow the ground.
  const top = (i: number) => (tier ? Math.max(base + height, foot[i] + 1) : foot[i] + height);
  const face: number[] = [];
  const quad = (out: number[], a: number[], b: number[], c: number[], d: number[]) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
  const niches: number[] = [];
  const deep = tier ? LEDGE : 0.7;
  for (let i = 0; i + 1 < n; i++) {
    const p = [i, i + 1].map((k) => {
      const [ix, iz] = inward(wall.x[k], wall.z[k]);
      return { x: wall.x[k] - mx, z: wall.z[k] - mz, ix, iz, lo: foot[k] - 3, hi: top(k) };
    });
    // Front seen from outside: wind it so that its normal points away from the chapel.
    const turn = (p[1].x - p[0].x) * p[0].iz - (p[1].z - p[0].z) * p[0].ix < 0;
    const [a, b] = turn ? p : [p[1], p[0]];
    const back = (q: typeof a, y: number) => [q.x + q.ix * deep, y, q.z + q.iz * deep];
    quad(face, [a.x, a.lo, a.z], [b.x, b.lo, b.z], [b.x, b.hi, b.z], [a.x, a.hi, a.z]);
    quad(face, [a.x, a.hi, a.z], [b.x, b.hi, b.z], back(b, b.hi), back(a, a.hi));
    quad(face, back(b, b.lo), back(a, a.lo), back(a, a.hi), back(b, b.hi));
    if (i === 0 || i === n - 2) {
      const e = i === 0 ? p[0] : p[1];
      const q = [[e.x, e.lo, e.z], back(e, e.lo), back(e, e.hi), [e.x, e.hi, e.z]];
      quad(face, q[0], q[1], q[2], q[3]);
      quad(face, q[3], q[2], q[1], q[0]);
    }
    if (!tier) continue;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const [ux, uz] = [(b.x - a.x) / (len || 1), (b.z - a.z) / (len || 1)];
    const count = Math.max(1, Math.round(len / 1.7));
    for (let k = 0; k < count; k++) {
      const u = ((k + 0.5) / count) * len;
      const [cx, cz] = [a.x + ux * u - a.ix * 0.12, a.z + uz * u - a.iz * 0.12];
      // Rows down from the brow, as many as the face has room for (the ground falls away at the ends).
      const floor = a.lo + 3 + (b.lo - a.lo) * (u / (len || 1));
      for (let y = Math.min(a.hi, b.hi) - 1.15, row = 0; row < 7 && y > floor + 0.4; y -= 1.15, row++) {
        // An arched front: a square with its top corners cut.
        const at = (s: number, v: number) => [cx + ux * s, y + v, cz + uz * s];
        quad(niches, at(-0.42, 0), at(0.42, 0), at(0.42, 0.45), at(-0.42, 0.45));
        quad(niches, at(-0.42, 0.45), at(0.42, 0.45), at(0.2, 0.75), at(-0.2, 0.75));
      }
    }
  }
  const model: Model = [];
  const add = (points: number[], color: number, seed: number) => {
    if (!points.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.computeVertexNormals();
    model.push({ geom: paint(g, color, { crease: 0, jitter: 0.03, seed }), mat: 'matte' });
  };
  add(face, STONE, wall.osm % 97);
  add(niches, BRONZE, 5);
  site.props.place(prepare(model), placement(mx, 0, mz));
}

/** Before the town's houses, so the church stands where it is mapped and they keep clear of it. */
export function placeGrappa(site: Site): number {
  if (!site.route.def.track || !site.route.climbs.some((c) => c.id === 'monte-grappa-semonzo')) return 0;
  let placed = 0;
  BUILDINGS.forEach((b, k) => {
    const yaw = -b.a;
    const memorial = b.kind === 'stele' || b.kind === 'sacello' || b.kind === 'portal';
    const ground = site.survey(b.x, b.z, yaw, b.l, b.w, ROAD_HALF_WIDTH + 0.4);
    if (!ground || (!memorial && b.kind !== 'church' && !site.free(b.x, b.z, yaw, b.l, b.w))) return;
    // The ground floor sits a little under the highest ground, but never leaves a tall blank base.
    const y = Math.min(ground.hi - 0.2, ground.lo + 2.4);
    const model: Model = [];
    let seed = 7 + k;
    const h = draw(b, (g, color, mat = 'matte') => model.push({ geom: paint(g, color, { crease: 0, jitter: 0.02, seed: seed++ }), mat }), k);
    site.props.place(prepare(model), placement(b.x, y, b.z, yaw));
    site.occupy(b.x, b.z, yaw, b.l, b.w, b.kind === 'stele' ? 1.5 : 2.5);
    site.solid(b.x, b.z, yaw, b.l, b.w, y, h);
    placed++;
  });
  const chapel = BUILDINGS.find((b) => b.kind === 'sacello')!;
  for (const wall of WALLS) placeWall(site, wall, chapel);
  // Grass and stone, no trees, on the memorial's hilltop.
  for (const [dx, dz] of [[0, 0], [-28, 22], [28, 22], [0, 42], [0, -5]]) site.props.clearing(chapel.x + dx, chapel.z + dz, 42);
  return placed;
}
