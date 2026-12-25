import * as THREE from 'three';
import { prepare, type Prepared } from './batch';
import { merge, paint, placement } from './geometry';
import type { Model } from './materials';
import type { Site } from './site';

/**
 * The transmitter station on top of Bola del Mundo: two red and white "rockets" on lattice feet,
 * the square stone tower with its own tube, and the station's grey-roofed hall. Each stands where
 * OpenStreetMap has it (ways 1153442111, 1153442112, 1153442113, 180143703, 1153442114), with the
 * mapped footprints. OpenStreetMap has no heights: those, the shapes and the colours are read off
 * photographs (Wikimedia Commons, "Antenas de la Bola del Mundo" 01 and 02). Low poly, only here.
 */
const TALL = { lat: 40.7852109, lon: -3.9793444 };
const SLIM = { lat: 40.7849012, lon: -3.9791851 };
const STONE_TOWER = { lat: 40.7844747, lon: -3.979869 };
/** The hall's west side as mapped: north and south corner. */
const HALL = [{ lat: 40.785181, lon: -3.979552 }, { lat: 40.784709, lon: -3.979732 }] as const;
/**
 * The real track is 3 m wide and squeezes past the hall's corner; the game's road is 7.6 m. So the
 * west side stands this far back from the mapped one, and the hall is a little less deep than the
 * outline's 28.4 m (the masts behind it stay at their mapped places).
 */
const HALL_BACK = 7;
const HALL_DEPTH = 24.4;
/** The wing on the hall's south end: along that end, and out from it. Smaller than mapped, clear of the turn. */
const WING = { along: 17, out: 9.5 };
/** The low sheds west of the hall: centre and size (east, north). */
const SHEDS = { lat: 40.785072, lon: -3.97975, e: 14, n: 19 };

const WHITE = 0xf1efe9;
const RED = 0xc4343a;
const STONE = 0x8d877c;
const STONE_DARK = 0x6f6a61;
const METAL = 0x9aa2a8;
const METAL_ALT = 0x8b9399;
const SHED = 0x8a3a38;
const WALL = 0xe6e3da;
const DARK = 0x3a3f46;

type Geo = THREE.BufferGeometry;
type Put = (g: Geo, color: number, mat?: Model[number]['mat']) => void;

function parts(build: (put: Put) => void): Prepared {
  const model: Model = [];
  let seed = 23;
  build((g, color, mat = 'matte') => model.push({ geom: paint(g, color, { crease: 0, jitter: 0.02, seed: seed++ }), mat }));
  return prepare(model);
}

const box = (w: number, h: number, d: number, x: number, y0: number, z: number): Geo =>
  new THREE.BoxGeometry(w, h, d).translate(x, y0 + h / 2, z);
const drum = (r0: number, r1: number, y0: number, y1: number, sides = 12): Geo =>
  new THREE.CylinderGeometry(r1, r0, y1 - y0, sides).translate(0, (y0 + y1) / 2, 0);

function bar(a: THREE.Vector3, b: THREE.Vector3, r: number): Geo {
  const along = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.CylinderGeometry(r, r, along.length(), 4, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** The rocket's four-legged lattice foot, half width h0 at the ground to h1 at `top`, in red and white bays. */
function foot(put: Put, h0: number, h1: number, top: number, bays: number): void {
  const corner = (k: number, y: number) => {
    const half = h0 + ((h1 - h0) * y) / top;
    return new THREE.Vector3(k === 0 || k === 3 ? -half : half, y, k < 2 ? -half : half);
  };
  for (let b = 0; b < bays; b++) {
    const y0 = (top * b) / bays;
    const y1 = (top * (b + 1)) / bays;
    const bars: Geo[] = [];
    for (let k = 0; k < 4; k++) {
      const next = (k + 1) % 4;
      bars.push(bar(corner(k, y0), corner(k, y1), 0.2), bar(corner(k, y1), corner(next, y1), 0.12));
      bars.push(bar(corner(k, y0), corner(next, y1), 0.09), bar(corner(next, y0), corner(k, y1), 0.09));
    }
    put(merge(bars), b % 2 ? WHITE : RED, 'paint');
  }
  put(box(h0 * 2 + 1.4, 6, h0 * 2 + 1.4, 0, -5.9, 0), STONE, 'rough');
}

/** The tallest one: thick banded tube, a red cone and a thin red spike. */
export const tallRocket = (): Prepared => parts((put) => {
  foot(put, 2.9, 1.7, 9.5, 4);
  put(drum(2.1, 2.1, 9.3, 9.7), METAL, 'paint');
  const bands = [9.7, 15, 20.3, 25.6, 30.9];
  for (let k = 0; k < 4; k++) put(drum(1.6, 1.6, bands[k], bands[k + 1]), k % 2 ? WHITE : RED, 'paint');
  put(drum(1.6, 0.3, 30.9, 33.4), RED, 'paint');
  put(drum(0.22, 0.12, 33.4, 40, 6), RED, 'paint');
});

/** The slimmer one: a white then red tube, a white cone with a red tip, red drum aerials at the side. */
export const slimRocket = (): Prepared => parts((put) => {
  foot(put, 2.4, 1.3, 13, 5);
  put(drum(1.6, 1.6, 12.8, 13.2), METAL, 'paint');
  put(drum(1.15, 1.15, 13.2, 19.5), WHITE, 'paint');
  put(drum(1.15, 1.15, 19.5, 25.5), RED, 'paint');
  put(drum(1.15, 0.35, 25.5, 28.2), WHITE, 'paint');
  put(drum(0.35, 0.08, 28.2, 29.6, 8), RED, 'paint');
  for (const y of [6.5, 9, 11.5]) {
    put(new THREE.CylinderGeometry(0.75, 0.75, 0.7, 10).rotateZ(Math.PI / 2).translate(-3, y, 0), RED, 'paint');
    put(box(1.4, 0.15, 0.15, -2.1, y, 0), METAL, 'paint');
  }
});

/** The square stone tower: a metal roof that flares at the eaves, and a short tube on it. */
export const stoneTower = (): Prepared => parts((put) => {
  put(box(9, 6, 9, 0, -5.8, 0), STONE_DARK, 'rough');
  put(box(8.6, 9.2, 8.6, 0, 0, 0), STONE, 'rough');
  for (const y of [2.4, 5.8]) {
    put(merge([-1, 1].flatMap((s) => [-2.2, 0, 2.2].flatMap((t) => [box(0.12, 1.3, 0.9, s * 4.31, y, t), box(0.9, 1.3, 0.12, t, y, s * 4.31)]))), DARK, 'paint');
  }
  // Four-sided frusta: a shallow flare, then the steep pyramid.
  const roof = (half0: number, half1: number, y0: number, y1: number) => drum(half0 * Math.SQRT2, half1 * Math.SQRT2, y0, y1, 4).rotateY(Math.PI / 4);
  put(roof(5.3, 3.5, 9.1, 10.3), METAL, 'paint');
  put(roof(3.5, 1.1, 10.3, 15), METAL_ALT, 'paint');
  put(drum(0.9, 0.9, 15, 18.6), RED, 'paint');
  put(drum(0.9, 0.9, 18.6, 22.2), WHITE, 'paint');
  put(new THREE.SphereGeometry(0.9, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 22.2, 0), RED, 'paint');
});

/** The hall: a low stone wall under a big hipped metal roof. Long side along x, `len` metres. */
const hall = (len: number, depth: number): Prepared => parts((put) => {
  put(box(len, 6, depth, 0, -6, 0), STONE_DARK, 'rough');
  put(box(len - 1, 3, depth - 1, 0, 0, 0), STONE, 'rough');
  const n = Math.round(len / 5);
  put(merge(Array.from({ length: n }, (_, k) => -len / 2 + ((k + 0.5) * len) / n).flatMap((x) => [box(1.6, 1, 0.1, x, 1.3, depth / 2 - 0.47), box(1.6, 1, 0.1, x, 1.3, -depth / 2 + 0.47)])), DARK, 'paint');
  // The hip: eaves rectangle up to a ridge, as one low solid.
  const l = len / 2 + 0.6;
  const d = depth / 2 + 0.6;
  const r = len / 2 - depth * 0.42;
  const quads: [number, number, number][][] = [
    [[-l, 2.9, d], [l, 2.9, d], [r, 9.4, 1.2], [-r, 9.4, 1.2]],
    [[l, 2.9, -d], [-l, 2.9, -d], [-r, 9.4, -1.2], [r, 9.4, -1.2]],
    [[l, 2.9, d], [l, 2.9, -d], [r, 9.4, -1.2], [r, 9.4, 1.2]],
    [[-l, 2.9, -d], [-l, 2.9, d], [-r, 9.4, 1.2], [-r, 9.4, -1.2]],
    [[-r, 9.4, 1.2], [r, 9.4, 1.2], [r, 9.4, -1.2], [-r, 9.4, -1.2]],
    [[-l, 2.9, -d], [l, 2.9, -d], [l, 2.9, d], [-l, 2.9, d]],
  ];
  quads.forEach((p, k) => {
    const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    // One quad as two triangles, with the attributes every painted part has.
    const six = [p[0], p[1], p[2], p[0], p[2], p[3]];
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(six.flat(), 3));
    out.setAttribute('uv', new THREE.BufferAttribute((g.getAttribute('uv').array as Float32Array).slice(0, 12), 2));
    out.computeVertexNormals();
    put(out, k % 2 ? METAL_ALT : METAL, 'paint');
  });
});

/** The white flat-roofed block on the hall's end. */
const wing = (w: number, d: number): Prepared => parts((put) => {
  put(box(w, 6, d, 0, -5.9, 0), STONE_DARK, 'rough');
  put(box(w, 5.2, d, 0, 0, 0), WALL);
  put(box(w + 0.6, 0.4, d + 0.6, 0, 5.2, 0), METAL, 'paint');
  put(merge([-0.32, 0, 0.32].flatMap((t) => [box(1.5, 1.2, 0.1, t * w, 2.6, d / 2 + 0.03), box(1.5, 1.2, 0.1, t * w, 2.6, -d / 2 - 0.03)])), DARK, 'paint');
});

/** Two dark red barrel-roofed sheds side by side. */
const sheds = (w: number, d: number): Prepared => parts((put) => {
  put(box(w, 6, d, 0, -5.9, 0), STONE_DARK, 'rough');
  for (const s of [-1, 1]) {
    const r = d / 4 - 0.3;
    put(new THREE.CylinderGeometry(r, r, w - 1, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 0, (s * d) / 4), SHED, 'paint');
  }
});

interface Footprint { x: number; z: number; yaw: number; d: number; w: number }

/** Where the station's buildings stand: middle, yaw, and size along the model's x (`d`) and z (`w`). */
export function bolaBuildings(origin: { lat: number; lon: number }): Record<'tall' | 'slim' | 'tower' | 'hall' | 'wing' | 'sheds', Footprint> {
  const toXZ = (p: { lat: number; lon: number }) => ({
    x: ((p.lon - origin.lon) * Math.PI / 180) * Math.cos((origin.lat * Math.PI) / 180) * 6371000,
    z: -((p.lat - origin.lat) * Math.PI / 180) * 6371000,
  });
  const n = toXZ(HALL[0]);
  const s = toXZ(HALL[1]);
  const len = Math.hypot(s.x - n.x, s.z - n.z);
  const ux = (s.x - n.x) / len;
  const uz = (s.z - n.z) / len;
  // The hall lies east of its west side: (uz, -ux) points that way.
  const back = HALL_BACK + HALL_DEPTH / 2;
  const hall = { x: (n.x + s.x) / 2 + uz * back, z: (n.z + s.z) / 2 - ux * back, yaw: Math.atan2(-uz, ux), d: len, w: HALL_DEPTH };
  const south = len / 2 + WING.out / 2 - 0.6;
  return {
    tall: { ...toXZ(TALL), yaw: 0, d: 7, w: 7 },
    slim: { ...toXZ(SLIM), yaw: Math.PI, d: 6, w: 6 },
    tower: { ...toXZ(STONE_TOWER), yaw: 0, d: 9, w: 9 },
    hall,
    wing: { x: hall.x + ux * south, z: hall.z + uz * south, yaw: hall.yaw + Math.PI / 2, d: WING.along, w: WING.out },
    sheds: { ...toXZ(SHEDS), yaw: 0, d: SHEDS.e, w: SHEDS.n },
  };
}

export function placeBolaDelMundo(site: Site): void {
  const { route, field } = site;
  const origin = route.def.track?.origin;
  if (!origin || !route.climbs.some((c) => c.id === 'bola-del-mundo-navacerrada')) return;
  /** Stands a model on the highest ground under its footprint. */
  const stand = (model: Prepared, { x, z, yaw, d, w }: Footprint) => {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    let y = -Infinity;
    for (const u of [-0.5, 0, 0.5]) for (const v of [-0.5, 0, 0.5]) y = Math.max(y, field.heightAt(x + u * d * c + v * w * s, z - u * d * s + v * w * c));
    site.props.place(model, placement(x, y, z, yaw));
    site.occupy(x, z, yaw, d, w);
  };
  const at = bolaBuildings(origin);
  stand(tallRocket(), at.tall);
  stand(slimRocket(), at.slim);
  stand(stoneTower(), at.tower);
  stand(hall(at.hall.d, at.hall.w), at.hall);
  stand(wing(at.wing.d, at.wing.w), at.wing);
  stand(sheds(at.sheds.d, at.sheds.w), at.sheds);
}
