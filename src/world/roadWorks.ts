import * as THREE from 'three';
import { ROUTE_DS, type Route, type RouteSample } from '../routes/route';
import type { RoadWork } from '../routes/types';
import { smoothstep } from '../util/math';
import { colored, merge } from './geometry';
import { keepShared, material } from './materials';
import { skyLit } from './skyLight';
import { ChunkBuilder } from './terrainChunk';
import { BORE_CROWN, BORE_HALF, BRIDGE_MIN_SPAN, DECK_HALF, ROAD_HALF_WIDTH, ROOF, type FieldInput, type TerrainField } from './terrainField';

/**
 * Tunnels, avalanche galleries, bridges and toll booths (Route.works), and the bike's lamp
 * that lights the road inside a tunnel. The ground around them is shaped by TerrainField
 * (`overWork`: the mountain over a bore, the cutting in front of a portal, the drop under a
 * bridge) and the chunk builder leaves the mouth open (`inMouth`). This file draws the
 * structures themselves: low poly, vertex colours, a mesh per surface per ~100 m.
 */

/** Height of the walls before the vault springs. */
const SPRING = 3.0;
/** The portal wall: how far it reaches each side of the bore, and its thickness. */
const PORTAL_WING = 6;
const PORTAL_OUT = 1.3;
const PORTAL_IN = 0.3;
/** Bridge deck thickness under the road, and parapet height and thickness. */
const DECK = 1.4;
const PARAPET_H = 0.95;
const PARAPET_T = 0.3;
/** Meshes are cut every this many metres of road, so each culls and shadows on its own. */
const PIECE = 96;
/** A tunnel darkens from its portal to this deep (vertex colour), so the mouth reads as a hole. */
const DARK_DEPTH = 14;

const ROCK: Record<string, number> = { pale: 0x9a958c, grey: 0x7f7d78, dark: 0x5f5b56 };
const CONCRETE = 0xaaa59b;
const MASONRY = 0x938d82;

// ------------------------------------------------------------------------------------ terrain input

/** Route.work and Route.workDepth for the terrain field, with each sample's structure length. */
export function workInput(route: Route): Pick<FieldInput, 'work' | 'workDepth' | 'workLength' | 'workDrop' | 'workLow' | 'retraced'> {
  const retraced = route.retraceOf ? { retraced: route.retraceOf } : {};
  if (!route.work || !route.workDepth || !route.workIndex) return retraced;
  const len = new Float32Array(route.count);
  const drop = new Float32Array(route.count);
  const low = route.works.some((w) => w.underpass) ? new Uint8Array(route.count) : null;
  for (let i = 0; i < route.count; i++) {
    const k = route.workIndex[i];
    if (k < 0) continue;
    len[i] = route.works[k].to - route.works[k].from;
    drop[i] = route.works[k].height ?? route.works[k].gully ?? 0;
    if (low && route.works[k].underpass) low[i] = 1;
  }
  return { ...retraced, work: route.work, workDepth: route.workDepth, workLength: len, workDrop: drop, ...(low ? { workLow: low } : {}) };
}

/**
 * Clearings (x, z, r triples) on the valley side where the road comes out of a tunnel or
 * gallery: no trees for VIEW_RUN metres past each portal, either way along the road, where
 * the ground falls away, so the rider leaving the dark sees the valley and not a row of
 * trunks (Mangart's second tunnel, Dec 2026). The ground there already falls with the real
 * terrain (TerrainField, the valley side of the bench).
 */
export function portalViews(route: Route, field: TerrainField): number[] {
  const out: number[] = [];
  const seen: RoadWork[] = [];
  for (const w of route.works) {
    if (w.kind !== 'tunnel' && w.kind !== 'gallery') continue;
    if (seen.some((o) => o.kind === w.kind && Math.abs(o.from - w.from) < 1)) continue;
    seen.push(w);
    for (const [at, dir] of [[w.to, 1], [w.from, -1]] as const) {
      for (let a = 8; a <= VIEW_RUN; a += 12) {
        const s = at + dir * a;
        if (s < 0 || s > route.length) continue;
        const i = Math.round(s / ROUTE_DS);
        if (route.work && route.work[i]) break;
        const rx = -route.tz[i], rz = route.tx[i];
        for (const side of [-1, 1]) {
          const fall = route.y[i] - field.heightAt(route.x[i] + rx * side * 40, route.z[i] + rz * side * 40);
          if (fall < 8) continue;
          for (const [d, r] of [[22, 12], [42, 16], [66, 20]]) out.push(route.x[i] + rx * side * d, route.z[i] + rz * side * d, r);
        }
      }
    }
  }
  return out;
}

/** How far past a portal the valley side is kept clear of trees. */
const VIEW_RUN = 160;

// ------------------------------------------------------------------------------------ the lamp

/**
 * The bike's front lamp. One set of uniforms shared by every material that takes it (the road,
 * the bore, the galleries), so turning it on is a uniform change, not a new shader.
 */
const LAMP = {
  lampPos: { value: new THREE.Vector3() },
  lampDir: { value: new THREE.Vector3(1, 0, 0) },
  lampOn: { value: 0 },
};

/** A spot from the handlebar: a warm cone, falling off with distance, gone past ~45 m. */
const LAMP_GLSL = /* glsl */ `
  if (lampOn > 0.0) {
    vec3 lampL = vLampWorld - lampPos;
    float lampD = length(lampL);
    float lampCone = smoothstep(0.78, 0.96, dot(lampL / max(lampD, 0.001), lampDir));
    float lampFall = lampOn / (1.0 + 0.05 * lampD * lampD) * (1.0 - smoothstep(32.0, 46.0, lampD));
    outgoingLight += diffuseColor.rgb * vec3(1.0, 0.95, 0.84) * lampFall * (7.0 * lampCone + 0.3);
  }
`;

/** Adds the lamp to a material (Lambert or Standard). Keeps any onBeforeCompile it already has. */
export function withLamp<T extends THREE.Material>(m: T): T {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    prev.call(m, shader, renderer);
    shader.uniforms.lampPos = LAMP.lampPos;
    shader.uniforms.lampDir = LAMP.lampDir;
    shader.uniforms.lampOn = LAMP.lampOn;
    shader.vertexShader =
      'varying vec3 vLampWorld;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        #ifdef USE_INSTANCING
          vLampWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vLampWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`,
      );
    shader.fragmentShader =
      'varying vec3 vLampWorld;\nuniform vec3 lampPos;\nuniform vec3 lampDir;\nuniform float lampOn;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', `${LAMP_GLSL}\n#include <opaque_fragment>`);
  };
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => key() + '|lamp';
  return m;
}

/**
 * Puts the lamp on the bike: on the bars, aimed along the road and a little down. `on` 0..1.
 * Per frame: no allocations.
 */
export function setLamp(bike: { x: number; y: number; z: number; tx: number; tz: number; grade: number }, on: number): void {
  LAMP.lampOn.value = on;
  if (on <= 0) return;
  const len = Math.hypot(bike.tx, bike.tz) || 1;
  const fx = bike.tx / len;
  const fz = bike.tz / len;
  LAMP.lampPos.value.set(bike.x + fx * 0.7, bike.y + 1.0, bike.z + fz * 0.7);
  // Along the road's pitch, dipped about 6 degrees so the beam lands on the asphalt ahead.
  const dy = bike.grade - 0.1;
  const l = Math.hypot(1, dy);
  LAMP.lampDir.value.set(fx / l, dy / l, fz / l);
}

let boreMat: THREE.MeshLambertMaterial | null = null;

/**
 * The inside of a bore or gallery: Lambert without the sky's light (no daylight reaches in),
 * lit by the dimmed sun and sky, and the lamp. Shared across worlds.
 */
let earthMat: THREE.MeshLambertMaterial | null = null;
/**
 * The ground's own material (TerrainManager's: Lambert, flat, both sides, the sky's light at
 * full strength), drawn a little in front so it never flickers against the terrain under it.
 * The earth on a gallery's roof uses it with the ground's colours, so the two read as one slope.
 */
function earthMaterial(): THREE.MeshLambertMaterial {
  if (!earthMat) {
    earthMat = keepShared(skyLit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })));
  }
  return earthMat;
}

function boreMaterial(): THREE.MeshLambertMaterial {
  if (!boreMat) boreMat = keepShared(withLamp(new THREE.MeshLambertMaterial({ vertexColors: true })));
  return boreMat;
}

// ------------------------------------------------------------------------------------ building

type V = [number, number, number];

/** Triangles in world metres, kept relative to an origin for float precision. */
class Mesher {
  private pos: number[] = [];
  private col: number[] = [];
  constructor(private readonly ox: number, private readonly oz: number) {}

  get empty(): boolean {
    return this.pos.length === 0;
  }

  /** A quad a-b-c-d (in order round it), turned to face `want` (a direction in world space). */
  quad(a: V, b: V, c: V, d: V, want: V, color: THREE.Color): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const flip = nx * want[0] + ny * want[1] + nz * want[2] < 0;
    if (flip) this.push(a, d, c, b, color);
    else this.push(a, b, c, d, color);
  }

  private push(a: V, b: V, c: V, d: V, color: THREE.Color): void {
    for (const p of [a, b, c, a, c, d]) {
      this.pos.push(p[0] - this.ox, p[1], p[2] - this.oz);
      this.col.push(color.r, color.g, color.b);
    }
  }

  mesh(mat: THREE.Material, shadows = true): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.position.set(this.ox, 0, this.oz);
    m.castShadow = shadows;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    return m;
  }
}

/** A stable 0..1 hash of two integers. */
function hash(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const tmp: RouteSample = { x: 0, y: 0, z: 0, tx: 1, tz: 0, grade: 0 };

/** A point beside the road at s, `lat` metres right of the centre line and `up` over the road. */
function at(route: Route, s: number, lat: number, up: number): V {
  route.place(s, lat, tmp);
  return [tmp.x, tmp.y + up, tmp.z];
}

/** Metres along the road from `a` to `b` in steps of about `step`, ends included. */
function stations(a: number, b: number, step = ROUTE_DS): number[] {
  const n = Math.max(1, Math.ceil((b - a) / step));
  const out: number[] = [];
  for (let k = 0; k <= n; k++) out.push(a + ((b - a) * k) / n);
  return out;
}

/** The bore's cross-section, left floor to right floor over the vault: [lateral, height]. */
function boreProfile(): [number, number][] {
  const out: [number, number][] = [
    [-BORE_HALF, -0.6],
    [-BORE_HALF, 1.5],
    [-BORE_HALF, SPRING],
  ];
  const n = 8;
  for (let k = 1; k < n; k++) {
    const t = Math.PI - (Math.PI * k) / n;
    out.push([BORE_HALF * Math.cos(t), SPRING + (BORE_CROWN - SPRING) * Math.sin(t)]);
  }
  out.push([BORE_HALF, SPRING], [BORE_HALF, 1.5], [BORE_HALF, -0.6]);
  return out;
}

/** Splits [a, b] into pieces of about PIECE metres. */
function pieces(a: number, b: number): [number, number][] {
  const n = Math.max(1, Math.round((b - a) / PIECE));
  const out: [number, number][] = [];
  for (let k = 0; k < n; k++) out.push([a + ((b - a) * k) / n, a + ((b - a) * (k + 1)) / n]);
  return out;
}

function inRoute(route: Route, w: RoadWork): boolean {
  return w.to >= 0 && w.from <= route.length;
}

/** The tunnel's rock bore, rough-hewn and unlined, darker the deeper in. */
function buildBore(route: Route, w: RoadWork, rock: number, out: THREE.Object3D[]): void {
  const profile = boreProfile();
  const base = new THREE.Color(rock);
  const c = new THREE.Color();
  for (const [p0, p1] of pieces(w.from, w.to)) {
    const s = stations(p0, p1);
    const mid = at(route, (p0 + p1) / 2, 0, 0);
    const m = new Mesher(mid[0], mid[2]);
    const ring = (si: number): V[] =>
      profile.map(([lat, up], k) => {
        // Hewn rock: every point pushed out a little, never in (the road's width stays clear).
        const edge = k === 0 || k === profile.length - 1;
        const rough = edge ? 0 : hash(Math.round(s[si] / ROUTE_DS) + 7, k) * 0.35;
        const outward = Math.hypot(lat, up - 2) || 1;
        return at(route, s[si], lat + (lat / outward) * rough, up + (up > SPRING ? ((up - 2) / outward) * rough : 0));
      });
    let prev = ring(0);
    for (let i = 1; i < s.length; i++) {
      const cur = ring(i);
      const depth = Math.min((s[i - 1] + s[i]) / 2 - w.from, w.to - (s[i - 1] + s[i]) / 2);
      const dark = 1 - 0.62 * smoothstep(0, DARK_DEPTH, depth);
      const axis = at(route, (s[i - 1] + s[i]) / 2, 0, 2);
      for (let k = 0; k + 1 < profile.length; k++) {
        const a = prev[k], b = prev[k + 1], cc = cur[k + 1], d = cur[k];
        const cx = (a[0] + cc[0]) / 2, cy = (a[1] + cc[1]) / 2, cz = (a[2] + cc[2]) / 2;
        c.copy(base).multiplyScalar(dark * (0.86 + hash(i * 31 + Math.round(s[i]), k) * 0.22));
        m.quad(a, b, cc, d, [axis[0] - cx, axis[1] - cy, axis[2] - cz], c);
      }
      prev = cur;
    }
    out.push(m.mesh(boreMaterial()));
  }
}

/**
 * The wall a portal is set in: stone, wider and higher than the bore, with the bore's
 * outline as its hole. `s` is the portal; `outward` +1 at the exit, -1 at the entrance.
 */
function buildPortal(route: Route, s: number, outward: number, out: THREE.Object3D[]): void {
  const shape = new THREE.Shape();
  const wing = BORE_HALF + PORTAL_WING;
  shape.moveTo(-wing, -1);
  shape.lineTo(wing, -1);
  shape.lineTo(wing - 0.6, ROOF + 1);
  shape.lineTo(-wing + 0.6, ROOF + 1);
  shape.closePath();
  const hole = new THREE.Path();
  const profile = boreProfile();
  hole.moveTo(profile[0][0], profile[0][1]);
  for (let k = 1; k < profile.length; k++) hole.lineTo(profile[k][0], profile[k][1]);
  hole.closePath();
  shape.holes.push(hole);
  const depth = PORTAL_OUT + PORTAL_IN;
  const geom = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
  // Local x across the road (to the left, so the frame stays right-handed), y up, z along the road.
  const start = outward > 0 ? s - PORTAL_IN : s - PORTAL_OUT;
  route.place(start, 0, tmp);
  const fx = tmp.tx, fz = tmp.tz;
  const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(fz, 0, -fx), new THREE.Vector3(0, 1, 0), new THREE.Vector3(fx, 0, fz));
  basis.setPosition(0, tmp.y, 0);
  geom.applyMatrix4(basis);
  const mesh = new THREE.Mesh(colored(geom, MASONRY, 0.08, Math.round(s)), material('rough'));
  mesh.position.set(tmp.x, 0, tmp.z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  out.push(mesh);
}

/**
 * An avalanche gallery: a wall on the uphill side, a concrete roof, and pillars on the
 * valley side where the daylight comes in.
 */
function buildGallery(route: Route, field: TerrainField, w: RoadWork, out: THREE.Object3D[], tint: ChunkBuilder): void {
  const midS = (w.from + w.to) / 2;
  const l = at(route, midS, -14, 0);
  const r = at(route, midS, 14, 0);
  const uphill = field.heightAt(r[0], r[2]) > field.heightAt(l[0], l[2]) ? 1 : -1;
  const conc = new THREE.Color(CONCRETE);
  const dark = new THREE.Color(CONCRETE).multiplyScalar(0.55);
  const roofLow = BORE_CROWN - 0.6;
  const roofHigh = BORE_CROWN + 0.2;
  const reach = BORE_HALF + 0.5;
  for (const [p0, p1] of pieces(w.from - 0.5, w.to + 0.5)) {
    const s = stations(p0, p1);
    const mid = at(route, (p0 + p1) / 2, 0, 0);
    const m = new Mesher(mid[0], mid[2]);
    for (let i = 1; i < s.length; i++) {
      const a = s[i - 1], b = s[i];
      const inward: V = [0, 0, 0];
      const centre = at(route, (a + b) / 2, 0, 2);
      const wallA0 = at(route, a, uphill * BORE_HALF, -0.6), wallA1 = at(route, a, uphill * BORE_HALF, roofLow);
      const wallB0 = at(route, b, uphill * BORE_HALF, -0.6), wallB1 = at(route, b, uphill * BORE_HALF, roofLow);
      inward[0] = centre[0] - wallA0[0];
      inward[2] = centre[2] - wallA0[2];
      m.quad(wallA0, wallA1, wallB1, wallB0, inward, dark);
      // Roof: underside, top and the valley edge.
      const uA = at(route, a, uphill * reach, roofLow), vA = at(route, a, -uphill * reach, roofLow);
      const uB = at(route, b, uphill * reach, roofLow), vB = at(route, b, -uphill * reach, roofLow);
      m.quad(uA, vA, vB, uB, [0, -1, 0], dark);
      const uA2 = at(route, a, uphill * reach, roofHigh), vA2 = at(route, a, -uphill * reach, roofHigh);
      const uB2 = at(route, b, uphill * reach, roofHigh), vB2 = at(route, b, -uphill * reach, roofHigh);
      m.quad(uA2, vA2, vB2, uB2, [0, 1, 0], conc);
      m.quad(vA, vA2, vB2, vB, [-inward[0], 0, -inward[2]], conc);
    }
    // Pillars on the valley side every 5 m.
    for (let p = p0 + 1.5; p < p1 - 0.3; p += 5) {
      const lat = -uphill * (BORE_HALF + 0.2);
      for (const [da, db, la, lb] of [
        [-0.3, 0.3, -0.3, -0.3],
        [0.3, 0.3, -0.3, 0.3],
        [0.3, -0.3, 0.3, 0.3],
        [-0.3, -0.3, 0.3, -0.3],
      ]) {
        const a0 = at(route, p + da, lat + la, -0.8), a1 = at(route, p + da, lat + la, roofLow);
        const b0 = at(route, p + db, lat + lb, -0.8), b1 = at(route, p + db, lat + lb, roofLow);
        const c = at(route, p, lat, 0);
        m.quad(a0, a1, b1, b0, [(a0[0] + b0[0]) / 2 - c[0], 0, (a0[2] + b0[2]) / 2 - c[2]], conc);
      }
    }
    out.push(m.mesh(boreMaterial()));
    // Earth over the roof and the slope behind the wall: an avalanche gallery is buried in the
    // mountainside, its roof under a layer of earth the snow slides over. From a thin lip at the
    // valley edge of the roof the cover thickens toward the wall and then follows the ground the
    // terrain field makes up the slope, just under it. The chunk builder leaves out ground
    // triangles that would cut through the wall (underGallery); this closes that gap from above.
    // Its colour is the ground's (ChunkBuilder.faceColor with the quad's own height and slope),
    // so cover and slope are one surface: a fixed green read as a second meadow. Read at least
    // COVER_TINT_LAT from the road, past the worn tan verge the ground has beside the asphalt.
    const fill = new Mesher(mid[0], mid[2]);
    const earth = new THREE.Color();
    const cut = new THREE.Color(0x77705a);
    const rows = s.map((st) => coverHeights(route, field, st, uphill, roofHigh));
    for (let i = 1; i < s.length; i++) {
      for (let k = 1; k < COVER_LATS.length; k++) {
        const a0 = at(route, s[i - 1], uphill * COVER_LATS[k - 1], rows[i - 1][k - 1]), a1 = at(route, s[i - 1], uphill * COVER_LATS[k], rows[i - 1][k]);
        const b0 = at(route, s[i], uphill * COVER_LATS[k - 1], rows[i][k - 1]), b1 = at(route, s[i], uphill * COVER_LATS[k], rows[i][k]);
        const ny = quadUp(a0, a1, b1);
        const p = at(route, (s[i - 1] + s[i]) / 2, uphill * Math.max(COVER_TINT_LAT, (COVER_LATS[k - 1] + COVER_LATS[k]) / 2), 0);
        const c = tint.faceColor(p[0], (a0[1] + b1[1]) / 2, p[2], ny, 1, hash(Math.round(s[i]), k));
        earth.setRGB(c[0], c[1], c[2]);
        fill.quad(a0, a1, b1, b0, [0, 1, 0], earth);
      }
      // The lip's edge over the valley, so the cover has a thickness from below.
      const e0 = at(route, s[i - 1], -uphill * reach, roofHigh - 0.05), e1 = at(route, s[i], -uphill * reach, roofHigh - 0.05);
      const t0 = at(route, s[i - 1], -uphill * reach, rows[i - 1][0]), t1 = at(route, s[i], -uphill * reach, rows[i][0]);
      const o = at(route, s[i], -uphill * (reach + 1), 0);
      fill.quad(e0, t0, t1, e1, [o[0] - e1[0], 0, o[2] - e1[2]], cut);
    }
    out.push(fill.mesh(earthMaterial()));
  }
  buildGalleryHead(route, field, w.from - 0.5, -1, uphill, roofLow, roofHigh, out);
  buildGalleryHead(route, field, w.to + 0.5, 1, uphill, roofLow, roofHigh, out);
}

/** Across the road from a gallery's valley edge up the slope behind its wall (times `uphill`). */
const COVER_LATS = [-(BORE_HALF + 0.5), -(BORE_HALF + 0.5) + 1.2, 0, BORE_HALF + 0.5, BORE_HALF + 3, BORE_HALF + 6.5, BORE_HALF + 10, BORE_HALF + 14];
/** The earth's colour is read no nearer the road than this (metres across, uphill). */
const COVER_TINT_LAT = ROAD_HALF_WIDTH + 4.5;
/** The earth's thickness over the roof at the first four of COVER_LATS. */
const COVER_LIFT = [0.05, 0.55, 0.9, 1.3];

/** The top of a gallery's earth cover at station `st`, over the road, at each of COVER_LATS. */
function coverHeights(route: Route, field: TerrainField, st: number, uphill: number, roofHigh: number): number[] {
  const road = at(route, st, 0, 0)[1];
  const ys: number[] = [];
  for (let k = 0; k < COVER_LATS.length; k++) {
    if (k < COVER_LIFT.length) ys.push(roofHigh + COVER_LIFT[k]);
    else {
      const g = at(route, st, uphill * COVER_LATS[k], 0);
      ys.push(Math.max(ys[k - 1] - 0.9 * (COVER_LATS[k] - COVER_LATS[k - 1]), field.heightAt(g[0], g[2]) - road - 0.25));
    }
  }
  return ys;
}

/** The up component of the unit normal of the plane through a, b, c. */
function quadUp(a: V, b: V, c: V): number {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  return Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1);
}

/**
 * The headwall at one end of a gallery, as at a tunnel's portal: the same stone, a lintel over
 * the opening from the roof's underside to just above the earth, and a wing up the slope
 * behind the wall down into the ground. Without it the end showed the cover as a thin sheet
 * with daylight between it, the wall and the slope. `outward` +1 at the exit, -1 at the
 * entrance; the wall stands just outside the gallery's end.
 */
function buildGalleryHead(route: Route, field: TerrainField, end: number, outward: number, uphill: number, roofLow: number, roofHigh: number, out: THREE.Object3D[]): void {
  const THICK = 0.8;
  const inner = end, outer = end + outward * THICK;
  const top = coverHeights(route, field, end, uphill, roofHigh).map((y) => y + 0.35);
  // Stations across: the valley edge, the gallery's wall, then the earth's stations uphill.
  // The wing ends where the earth has met the slope (it follows the ground from there on).
  const lats = [COVER_LATS[0] - 0.3, ...COVER_LATS.slice(1, 3), BORE_HALF, ...COVER_LATS.slice(3, 6)];
  const topAt = (lat: number): number => {
    if (lat <= COVER_LATS[0]) return top[0];
    for (let k = 1; k < COVER_LATS.length; k++) {
      if (lat <= COVER_LATS[k]) return top[k - 1] + ((top[k] - top[k - 1]) * (lat - COVER_LATS[k - 1])) / (COVER_LATS[k] - COVER_LATS[k - 1]);
    }
    return top[top.length - 1];
  };
  // Below: the opening's top over the road, then down into the ground behind the wall.
  const lintel = roofLow - 0.35;
  const bottomAt = (lat: number, wing: boolean): number => {
    if (!wing) return lintel;
    const g = at(route, end, uphill * lat, 0);
    return Math.min(-0.6, field.heightAt(g[0], g[2]) - at(route, end, 0, 0)[1] - 1);
  };
  const m = new Mesher(at(route, end, 0, 0)[0], at(route, end, 0, 0)[2]);
  const stone = new THREE.Color(MASONRY);
  const shade = new THREE.Color();
  const along = at(route, outer, 0, 0), back = at(route, inner, 0, 0);
  const out3: V = [along[0] - back[0], 0, along[2] - back[2]];
  const in3: V = [-out3[0], 0, -out3[2]];
  for (let k = 1; k < lats.length; k++) {
    const l0 = lats[k - 1], l1 = lats[k];
    const wing = l0 >= BORE_HALF;
    const t0 = topAt(l0), t1 = topAt(l1), b0 = bottomAt(l0, wing), b1 = bottomAt(l1, wing);
    shade.copy(stone).multiplyScalar(0.9 + hash(Math.round(end) + 3, k) * 0.16);
    for (const [st, want] of [[outer, out3], [inner, in3]] as [number, V][]) {
      m.quad(at(route, st, uphill * l0, b0), at(route, st, uphill * l0, t0), at(route, st, uphill * l1, t1), at(route, st, uphill * l1, b1), want, shade);
    }
    // Coping along the top, and the underside of the lintel over the opening.
    m.quad(at(route, outer, uphill * l0, t0), at(route, inner, uphill * l0, t0), at(route, inner, uphill * l1, t1), at(route, outer, uphill * l1, t1), [0, 1, 0], shade);
    if (!wing) m.quad(at(route, outer, uphill * l0, b0), at(route, inner, uphill * l0, b0), at(route, inner, uphill * l1, b1), at(route, outer, uphill * l1, b1), [0, -1, 0], shade);
  }
  // The two ends: over the valley, and where the wing runs into the slope.
  for (const [lat, sideOut] of [[lats[0], -1], [lats[lats.length - 1], 1]] as [number, number][]) {
    const wing = lat >= BORE_HALF;
    const t = topAt(lat), b = bottomAt(lat, wing);
    const o = at(route, end, uphill * (lat + sideOut), 0), c0 = at(route, end, uphill * lat, 0);
    m.quad(at(route, inner, uphill * lat, b), at(route, inner, uphill * lat, t), at(route, outer, uphill * lat, t), at(route, outer, uphill * lat, b), [o[0] - c0[0], 0, o[2] - c0[2]], shade);
  }
  out.push(m.mesh(material('rough')));
}

/**
 * A bridge: parapets on both sides, and from BRIDGE_MIN_SPAN on, a deck edge, an underside
 * and (long beam bridges) piers down to the ground. An arch bridge gets a concrete vault.
 */
function buildBridge(route: Route, field: TerrainField, w: RoadWork, out: THREE.Object3D[]): void {
  const len = w.to - w.from;
  const open = len >= BRIDGE_MIN_SPAN;
  const stone = route.def.scenery.fixes?.arches?.find((q) => q.at >= w.from && q.at <= w.to);
  if (stone) {
    buildStoneArch(route, field, w, stone.at, out);
    return;
  }
  const conc = new THREE.Color(CONCRETE);
  const shade = new THREE.Color(CONCRETE).multiplyScalar(0.7);
  // A side road coming in at the bridge's end (its surface at the deck's height, not a road
  // passing under): the parapet and its kerb stop short of its mouth.
  const inMouth = (s: number, lat: number) => {
    const p = at(route, s, lat, 0);
    const side = field.sideRoadAt(p[0], p[2]);
    return !!side && side.d < side.half + 0.6 && Math.abs(side.y - p[1]) < 2;
  };
  for (const [p0, p1] of pieces(w.from - 1, w.to + 1)) {
    const s = stations(p0, p1);
    const mid = at(route, (p0 + p1) / 2, 0, 0);
    const m = new Mesher(mid[0], mid[2]);
    for (let i = 1; i < s.length; i++) {
      const a = s[i - 1], b = s[i];
      for (const side of [-1, 1]) {
        const inner = side * (DECK_HALF - PARAPET_T);
        const outer = side * DECK_HALF;
        if ([a, (a + b) / 2, b].some((t) => inMouth(t, outer) || inMouth(t, inner))) continue;
        const foot = open ? -DECK : -0.15;
        const iA0 = at(route, a, inner, 0), iA1 = at(route, a, inner, PARAPET_H);
        const iB0 = at(route, b, inner, 0), iB1 = at(route, b, inner, PARAPET_H);
        const oA0 = at(route, a, outer, foot), oA1 = at(route, a, outer, PARAPET_H);
        const oB0 = at(route, b, outer, foot), oB1 = at(route, b, outer, PARAPET_H);
        const c = at(route, (a + b) / 2, 0, 0);
        const toward: V = [c[0] - iA0[0], 0, c[2] - iA0[2]];
        m.quad(iA0, iA1, iB1, iB0, toward, conc);
        m.quad(iA1, oA1, oB1, iB1, [0, 1, 0], conc);
        m.quad(oA0, oA1, oB1, oB0, [-toward[0], 0, -toward[2]], conc);
        // The kerb between the road's edge and the parapet, so no shoulder or skirt shows.
        const kA = at(route, a, side * ROAD_HALF_WIDTH, 0.04), kB = at(route, b, side * ROAD_HALF_WIDTH, 0.04);
        const kA2 = at(route, a, inner, 0.04), kB2 = at(route, b, inner, 0.04);
        m.quad(kA, kA2, kB2, kB, [0, 1, 0], shade);
      }
      if (open) {
        const lA = at(route, a, -DECK_HALF, -DECK), rA = at(route, a, DECK_HALF, -DECK);
        const lB = at(route, b, -DECK_HALF, -DECK), rB = at(route, b, DECK_HALF, -DECK);
        m.quad(lA, rA, rB, lB, [0, -1, 0], shade);
      }
    }
    out.push(m.mesh(material('rough')));
  }
  if (!open) return;
  buildAbutments(route, field, w, out);
  const m = new Mesher(at(route, (w.from + w.to) / 2, 0, 0)[0], at(route, (w.from + w.to) / 2, 0, 0)[2]);
  if (w.structure === 'arch' && len >= 40) buildArch(route, field, w, m, shade, conc);
  else if (len >= 40) {
    // Piers every ~28 m, as wide as the deck less a metre each side.
    const n = Math.ceil(len / 28);
    for (let k = 1; k < n; k++) buildPier(route, field, w.from + (len * k) / n, m, shade);
  }
  if (!m.empty) out.push(m.mesh(material('rough')));
}

/**
 * Where the route passes under this bridge (Sa Calobra's knot): masonry walls either side of
 * the road below, up to the deck under it and stepping down with the bank past it. They hold
 * the cutting the deck spans, so the lower road runs between stone and not between turf.
 */
function buildAbutments(route: Route, field: TerrainField, w: RoadWork, out: THREE.Object3D[]): void {
  const mid = at(route, (w.from + w.to) / 2, 0, 0);
  let under = -1;
  let near = ROAD_HALF_WIDTH;
  for (let i = 0; i < route.count; i++) {
    if (route.work![i] || mid[1] - route.y[i] < 4) continue;
    const d = Math.hypot(route.x[i] - mid[0], route.z[i] - mid[2]);
    if (d < near) [under, near] = [i, d];
  }
  if (under < 0) return;
  // With a masonry arch its faces and vault are the whole structure: no separate abutments.
  if (field.scenery.underpassArch) {
    buildKnotArch(route, field, w, under, out);
    return;
  }
  const s0 = under * ROUTE_DS;
  const soffit = mid[1] - DECK;
  const face = ROAD_HALF_WIDTH + 1.4;
  const back = face + 2.2;
  const stone = [0xb4ab97, 0xa39a87, 0xbfb6a1, 0x968e7d].map((c) => new THREE.Color(c));
  const cap = new THREE.Color(0xc6bfae);
  const m = new Mesher(mid[0], mid[2]);
  const REACH = 18;
  for (const side of [-1, 1]) {
    // How high the wall stands at each station: to the deck under it, else with its bank.
    const top = (t: number) => {
      const s = s0 + t;
      const road = at(route, s, 0, 0)[1];
      const p = at(route, s, side * (back + 0.6), 0);
      const bank = field.heightAt(p[0], p[2]) - road;
      const full = soffit - road;
      const deck = 1 - smoothstep(DECK_HALF + 1, DECK_HALF + 5, Math.abs(t));
      const ends = 1 - smoothstep(REACH - 6, REACH, Math.abs(t));
      return Math.max(0.6, Math.min(full, Math.max(bank, full * deck)) * (deck + (1 - deck) * ends));
    };
    const st = stations(-REACH, REACH, 2);
    for (let i = 1; i < st.length; i++) {
      const a = st[i - 1], b = st[i];
      const ha = top(a), hb = top(b);
      const c = at(route, s0 + (a + b) / 2, 0, 0);
      const fa = at(route, s0 + a, side * face, 0);
      const toward: V = [c[0] - fa[0], 0, c[2] - fa[2]];
      // Courses about a metre high, each stone its own shade.
      const courses = Math.max(1, Math.round(Math.max(ha, hb)));
      for (let k = 0; k < courses; k++) {
        const lo = k / courses, hi = (k + 1) / courses;
        const color = stone[Math.floor(hash(i * 7 + k, side + under) * stone.length)];
        m.quad(
          at(route, s0 + a, side * face, k ? lo * ha : -0.8), at(route, s0 + a, side * face, hi * ha),
          at(route, s0 + b, side * face, hi * hb), at(route, s0 + b, side * face, k ? lo * hb : -0.8),
          toward, color,
        );
      }
      m.quad(at(route, s0 + a, side * face, ha), at(route, s0 + a, side * back, ha), at(route, s0 + b, side * back, hb), at(route, s0 + b, side * face, hb), [0, 1, 0], cap);
      m.quad(at(route, s0 + a, side * back, -0.8), at(route, s0 + a, side * back, ha), at(route, s0 + b, side * back, hb), at(route, s0 + b, side * back, -0.8), [-toward[0], 0, -toward[2]], stone[1]);
    }
  }
  if (!m.empty) out.push(m.mesh(material('rough')));
}

/**
 * The masonry arch of a knot (SceneryDef.underpassArch, the Nus de sa Corbata): a rubble wall
 * along each edge of the upper road with a round opening over the lower one, a dressed stone
 * ring and frame round it, a coping on top and the barrel vault between the two faces.
 */
function buildKnotArch(route: Route, field: TerrainField, w: RoadWork, under: number, out: THREE.Object3D[]): void {
  const sUp = (w.from + w.to) / 2;
  const top = at(route, sUp, 0, 0);
  const low = at(route, under * ROUTE_DS, 0, 0);
  const tx = route.tx[under], tz = route.tz[under];
  // Sideways from the lower road.
  const across = (p: V) => -tz * (p[0] - low[0]) + tx * (p[2] - low[2]);
  const R = ROAD_HALF_WIDTH + 1.4;
  const spring = Math.max(1.2, top[1] - low[1] - DECK - 0.7 - R);
  const arch = (q: number) => low[1] + spring + Math.sqrt(Math.max(0, R * R - q * q));
  const rubble = [0xb09c78, 0x9c8a68, 0xbdaa85, 0x8b7a5c, 0xa6936f].map((c) => new THREE.Color(c));
  const dressed = [0xcdb88f, 0xbfa97e].map((c) => new THREE.Color(c));
  const coping = new THREE.Color(0xd3c7ab);
  const m = new Mesher(top[0], top[2]);
  const WING = 22;
  const faces: V[][] = [];
  for (const side of [-1, 1]) {
    // A hand's width proud of the deck's own side, so the two never flicker through each other.
    const p = (t: number, y: number, proud = 0.07): V => {
      const q = at(route, sUp + t, side * (DECK_HALF + proud), 0);
      return [q[0], y, q[2]];
    };
    const outward = (t: number): V => {
      const a = p(t, 0), c = at(route, sUp + t, 0, 0);
      return [a[0] - c[0], 0, a[2] - c[2]];
    };
    // Where the lower road's centre line passes under this face.
    let mid = 0;
    for (let t = -WING; t <= WING; t += 0.25) if (Math.abs(across(p(t, 0))) < Math.abs(across(p(mid, 0)))) mid = t;
    /** The point along this face at `q` metres sideways of the lower road. */
    const tAt = (q: number) => {
      let best = mid;
      for (let t = mid - 14; t <= mid + 14; t += 0.1) if (Math.abs(across(p(t, 0)) - q) < Math.abs(across(p(best, 0)) - q)) best = t;
      return best;
    };
    const st = stations(mid - WING, mid + WING, 0.6);
    const crest = (t: number) => at(route, sUp + t, 0, 0)[1] + PARAPET_H - 0.25 * smoothstep(8, WING, Math.abs(t - mid));
    for (let i = 1; i < st.length; i++) {
      const a = st[i - 1], b = st[i];
      const foot = (t: number) => {
        const q = across(p(t, 0));
        if (Math.abs(q) < R) return arch(q);
        const g = p(t, 0);
        return Math.min(crest(t) - 0.6, field.heightAt(g[0], g[2]) - 1.2, low[1] - 0.8);
      };
      const fa = foot(a), fb = foot(b);
      const courses = Math.max(1, Math.round(Math.max(crest(a) - fa, crest(b) - fb) / 0.55));
      for (let k = 0; k < courses; k++) {
        const color = rubble[Math.floor(hash(i * 11 + k, side + 3) * rubble.length)];
        const y = (t: number, f: number, n: number) => f + ((crest(t) - f) * n) / courses;
        m.quad(p(a, y(a, fa, k)), p(a, y(a, fa, k + 1)), p(b, y(b, fb, k + 1)), p(b, y(b, fb, k)), outward(a), color);
      }
      // The coping along the top.
      m.quad(p(a, crest(a), 0.18), p(a, crest(a) + 0.22, 0.18), p(b, crest(b) + 0.22, 0.18), p(b, crest(b), 0.18), outward(a), coping);
      m.quad(p(a, crest(a) + 0.22, 0.18), p(a, crest(a) + 0.22, -PARAPET_T), p(b, crest(b) + 0.22, -PARAPET_T), p(b, crest(b) + 0.22, 0.18), [0, 1, 0], coping);
    }
    // The dressed frame: a pilaster each side of the opening.
    for (const q of [-(R + 1.1), R + 1.1]) {
      const t = tAt(q), a = t - 0.45, b = t + 0.45;
      const y0 = low[1] - 0.8, y1 = crest(t) + 0.5;
      for (let y = y0, k = 0; y < y1; y += 0.6, k++) {
        const h = Math.min(y + 0.56, y1);
        m.quad(p(a, y, 0.22), p(a, h, 0.22), p(b, h, 0.22), p(b, y, 0.22), outward(t), dressed[k % 2]);
      }
      for (const [edge, dir] of [[a, -1], [b, 1]] as const) {
        const d = p(edge + dir, 0), c = p(edge, 0);
        m.quad(p(edge, y0, 0.22), p(edge, y1, 0.22), p(edge, y1), p(edge, y0), [d[0] - c[0], 0, d[2] - c[2]], dressed[1]);
      }
      m.quad(p(a, y1, 0.22), p(b, y1, 0.22), p(b, y1), p(a, y1), [0, 1, 0], coping);
    }
    // The ring of voussoirs, with a taller keystone.
    const STONES = 19;
    for (let k = 0; k < STONES; k++) {
      const a = (k / STONES) * Math.PI + 0.012, b = ((k + 1) / STONES) * Math.PI - 0.012;
      const v = (th: number, r: number) => p(tAt(-Math.cos(th) * r), low[1] + spring + Math.sin(th) * r, 0.16);
      const r1 = R + (k === (STONES - 1) / 2 ? 1.1 : 0.75);
      m.quad(v(a, R), v(a, r1), v(b, r1), v(b, R), outward(mid), dressed[k % 2]);
    }
    // Jambs below the ring.
    for (const q of [-R, R]) {
      const t = tAt(q), t2 = tAt(q + Math.sign(q) * 0.75);
      m.quad(p(t, low[1] - 0.8, 0.16), p(t, low[1] + spring, 0.16), p(t2, low[1] + spring, 0.16), p(t2, low[1] - 0.8, 0.16), outward(mid), dressed[1]);
    }
    // The opening's outline, for the vault.
    const ring: V[] = [p(tAt(-R), low[1] - 0.8)];
    for (let k = 0; k <= STONES; k++) {
      const q = -Math.cos((k / STONES) * Math.PI) * R;
      ring.push(p(tAt(q), arch(q)));
    }
    ring.push(p(tAt(R), low[1] - 0.8));
    faces.push(ring);
  }
  // The vault: each face's opening joined to the other's, matched by side of the lower road.
  const [a, b] = faces;
  const other = across(a[0]) * across(b[0]) > 0 ? b : [...b].reverse();
  for (let k = 1; k < a.length; k++) {
    const mx = (a[k][0] + a[k - 1][0] + other[k][0] + other[k - 1][0]) / 4;
    const my = (a[k][1] + a[k - 1][1]) / 2;
    const mz = (a[k][2] + a[k - 1][2] + other[k][2] + other[k - 1][2]) / 4;
    const along = tx * (mx - low[0]) + tz * (mz - low[2]);
    const inward: V = [low[0] + tx * along - mx, low[1] + spring - my, low[2] + tz * along - mz];
    m.quad(a[k - 1], a[k], other[k], other[k - 1], inward, rubble[k % rubble.length]);
  }
  if (!m.empty) out.push(m.mesh(material('rough')));
}

/**
 * A short masonry bridge (SceneryDef.fixes.arches, la Bonette's at 12.47 km): a coursed grey wall on
 * each side down into the gully with one round arch over the stream at `mid`, buttresses beside it,
 * a ring of cut stones, the vault through, a stone kerb and a thin metal railing on top.
 */
function buildStoneArch(route: Route, field: TerrainField, w: RoadWork, mid: number, out: THREE.Object3D[]): void {
  const c0 = at(route, mid, 0, 0);
  const m = new Mesher(c0[0], c0[2]);
  const rail = new Mesher(c0[0], c0[2]);
  const rubble = [0x8b8a84, 0x7b7a76, 0x9a978e, 0x6e6e6b, 0x918c80].map((c) => new THREE.Color(c));
  const cut = [0xaaa69b, 0x9b978d].map((c) => new THREE.Color(c));
  const steel = new THREE.Color(0x7d8388);
  const from = w.from - 1.5, to = w.to + 1.5;
  const FACE = DECK_HALF + 0.05;
  const KERB = 0.35;
  const ground = (s: number, lat: number) => {
    const p = at(route, s, lat, 0);
    return field.heightAt(p[0], p[2]) - p[1];
  };
  const bed = Math.min(ground(mid, -FACE), ground(mid, FACE), ground(mid, 0));
  // Round, as wide as the height leaves it, its crown a little under the deck.
  const crown = -DECK - 0.55;
  const R = Math.max(1.6, Math.min(4, (crown - bed) * 0.52));
  const spring = crown - R;
  const arch = (d: number) => spring + Math.sqrt(Math.max(0, R * R - d * d));
  // Stations at the jambs too, so the opening is cut clean.
  const st = [...new Set([...stations(from, to, 0.7), mid - R, mid + R])].sort((a, b) => a - b);
  for (const side of [-1, 1]) {
    const p = (s: number, y: number, proud = 0) => at(route, s, side * (FACE + proud), y);
    const outward = (s: number): V => {
      const a = at(route, s, 0, 0), b = at(route, s, side, 0);
      return [b[0] - a[0], 0, b[2] - a[2]];
    };
    for (let i = 1; i < st.length; i++) {
      const a = st[i - 1], b = st[i];
      if (b - a < 1e-3) continue;
      const over = Math.abs((a + b) / 2 - mid) < R;
      const fa = over ? arch(a - mid) : Math.min(ground(a, side * FACE), ground(a, side * (FACE + 1))) - 1.2;
      const fb = over ? arch(b - mid) : Math.min(ground(b, side * FACE), ground(b, side * (FACE + 1))) - 1.2;
      // Level courses, clipped to the foot or the arch.
      const COURSE = 0.55;
      for (let k = 0, y = KERB; y > Math.min(fa, fb); y -= COURSE, k++) {
        const lo = y - COURSE;
        const color = rubble[Math.floor(hash((i >> (k % 2)) * 11 + k * 5, side + 3) * rubble.length)];
        if (y <= fa && y <= fb) break;
        m.quad(p(a, Math.max(lo, Math.min(fa, y))), p(a, Math.max(y, fa)), p(b, Math.max(y, fb)), p(b, Math.max(lo, Math.min(fb, y))), outward((a + b) / 2), color);
      }
      // Kerb: top, inner side and the strip out from the road's edge.
      const t = (s: number, lat: number, y: number) => at(route, s, side * lat, y);
      const inner = DECK_HALF - PARAPET_T;
      m.quad(t(a, inner, KERB), p(a, KERB, 0.12), p(b, KERB, 0.12), t(b, inner, KERB), [0, 1, 0], cut[i % 2]);
      m.quad(p(a, KERB - 0.2, 0.12), p(a, KERB, 0.12), p(b, KERB, 0.12), p(b, KERB - 0.2, 0.12), outward(a), cut[i % 2]);
      const inw = outward(a);
      m.quad(t(a, inner, 0), t(a, inner, KERB), t(b, inner, KERB), t(b, inner, 0), [-inw[0], 0, -inw[2]], cut[i % 2]);
      m.quad(t(a, ROAD_HALF_WIDTH, 0.04), t(a, inner, 0.04), t(b, inner, 0.04), t(b, ROAD_HALF_WIDTH, 0.04), [0, 1, 0], cut[1]);
    }
    const box = (to3: Mesher, s0: number, s1: number, y0: number, y1: number, proud: number, back: number, color: THREE.Color) => {
      const o = outward((s0 + s1) / 2), along = at(route, s1, 0, 0), start = at(route, s0, 0, 0);
      const f: V = [along[0] - start[0], 0, along[2] - start[2]];
      to3.quad(p(s0, y0, proud), p(s0, y1, proud), p(s1, y1, proud), p(s1, y0, proud), o, color);
      to3.quad(p(s0, y0, back), p(s0, y1, back), p(s1, y1, back), p(s1, y0, back), [-o[0], 0, -o[2]], color);
      to3.quad(p(s0, y0, back), p(s0, y1, back), p(s0, y1, proud), p(s0, y0, proud), [-f[0], 0, -f[2]], color);
      to3.quad(p(s1, y0, back), p(s1, y1, back), p(s1, y1, proud), p(s1, y0, proud), f, color);
      to3.quad(p(s0, y1, back), p(s0, y1, proud), p(s1, y1, proud), p(s1, y1, back), [0, 1, 0], color);
    };
    // Buttresses either side of the arch.
    for (const s of [mid - R - 1.9, mid + R + 1.9]) {
      if (s < from + 1 || s > to - 1) continue;
      const foot = ground(s, side * (FACE + 0.6)) - 1;
      for (let y = foot, k = 0; y < KERB - 0.3; y += 0.6, k++) box(m, s - 0.55, s + 0.55, y, Math.min(KERB - 0.25, y + 0.57), 0.45, 0, cut[k % 2]);
    }
    // The ring of cut stones and its jambs.
    const STONES = 17;
    const ring = (th: number, r: number) => p(mid - Math.cos(th) * r, spring + Math.sin(th) * r, 0.1);
    for (let k = 0; k < STONES; k++) {
      const a = (k / STONES) * Math.PI + 0.012, b = ((k + 1) / STONES) * Math.PI - 0.012;
      m.quad(ring(a, R), ring(a, R + 0.6), ring(b, R + 0.6), ring(b, R), outward(mid), cut[k % 2]);
    }
    for (const e of [-1, 1]) {
      const a = mid + e * R, b = mid + e * (R + 0.6);
      m.quad(p(a, bed - 1.2, 0.1), p(a, spring, 0.1), p(b, spring, 0.1), p(b, bed - 1.2, 0.1), outward(mid), cut[1]);
    }
    // The railing: posts and two rails.
    const posts = Math.max(2, Math.round((to - from) / 2));
    for (let k = 0; k <= posts; k++) {
      const s = Math.min(to - 0.05, Math.max(from + 0.05, from + ((to - from) * k) / posts));
      box(rail, s - 0.035, s + 0.035, KERB, 1.15, -0.12, -0.19, steel);
    }
    const rs = stations(from, to, 2);
    for (let i = 1; i < rs.length; i++) for (const y of [0.72, 1.1]) box(rail, rs[i - 1], rs[i], y, y + 0.05, -0.13, -0.18, steel);
  }
  // The vault and its side walls, from face to face.
  const line: [number, number][] = [[mid - R, bed - 1.2]];
  const ARC = 14;
  for (let k = 0; k <= ARC; k++) line.push([mid - Math.cos((k / ARC) * Math.PI) * R, spring + Math.sin((k / ARC) * Math.PI) * R]);
  line.push([mid + R, bed - 1.2]);
  const axis = at(route, mid, 0, spring);
  for (let k = 1; k < line.length; k++) {
    const [sa, ya] = line[k - 1], [sb, yb] = line[k];
    const q = at(route, (sa + sb) / 2, 0, (ya + yb) / 2);
    const inward: V = [axis[0] - q[0], k === 1 || k === line.length - 1 ? 0 : axis[1] - q[1], axis[2] - q[2]];
    m.quad(at(route, sa, -FACE, ya), at(route, sb, -FACE, yb), at(route, sb, FACE, yb), at(route, sa, FACE, ya), inward, rubble[k % rubble.length]);
  }
  out.push(m.mesh(material('rough')), rail.mesh(material('metal')));
}

/** The lowest ground under a pier's footprint. */
function groundUnder(route: Route, field: TerrainField, s: number, half: number): number {
  let g = Infinity;
  for (const ds of [-0.8, 0.8]) for (const lat of [-half, 0, half]) {
    const p = at(route, s + ds, lat, 0);
    g = Math.min(g, field.heightAt(p[0], p[2]));
  }
  return g;
}

function buildPier(route: Route, field: TerrainField, s: number, m: Mesher, color: THREE.Color): void {
  const half = DECK_HALF - 1;
  const ground = groundUnder(route, field, s, half);
  const road = at(route, s, 0, 0)[1];
  const top = -DECK;
  const bottom = ground - road - 1;
  if (top - bottom < 1.5) return;
  const c = at(route, s, 0, 0);
  const corners: [number, number][] = [[-0.8, -half], [0.8, -half], [0.8, half], [-0.8, half]];
  for (let k = 0; k < 4; k++) {
    const [da, la] = corners[k];
    const [db, lb] = corners[(k + 1) % 4];
    const a0 = at(route, s + da, la, bottom), a1 = at(route, s + da, la, top);
    const b0 = at(route, s + db, lb, bottom), b1 = at(route, s + db, lb, top);
    m.quad(a0, a1, b1, b0, [(a0[0] + b0[0]) / 2 - c[0], 0, (a0[2] + b0[2]) / 2 - c[2]], color);
  }
}

/**
 * The concrete vault of an arch viaduct: it springs from the valley sides a few metres in from
 * each end and rises to just under the deck, with a cross wall every 5 m holding the deck up.
 */
function buildArch(route: Route, field: TerrainField, w: RoadWork, m: Mesher, color: THREE.Color, light: THREE.Color): void {
  // A published span springs that far apart, centred on the deck; otherwise just in from the ends.
  const inset = w.span && w.span < w.to - w.from ? (w.to - w.from - w.span) / 2 : 3;
  const a = w.from + inset;
  const b = w.to - inset;
  const half = DECK_HALF - 0.9;
  const springA = groundUnder(route, field, a, half) - at(route, a, 0, 0)[1];
  const springB = groundUnder(route, field, b, half) - at(route, b, 0, 0)[1];
  const crown = -DECK - 0.2;
  const curve = (s: number) => {
    const u = (s - a) / (b - a);
    const spring = springA + (springB - springA) * u;
    return spring + (crown - spring) * (1 - (2 * u - 1) * (2 * u - 1));
  };
  const rib = 1.6;
  const s = stations(a, b, 2);
  for (let i = 1; i < s.length; i++) {
    const p = s[i - 1], q = s[i];
    const yp = curve(p), yq = curve(q);
    const tl0 = at(route, p, -half, yp), tr0 = at(route, p, half, yp), tl1 = at(route, q, -half, yq), tr1 = at(route, q, half, yq);
    const bl0 = at(route, p, -half, yp - rib), br0 = at(route, p, half, yp - rib), bl1 = at(route, q, -half, yq - rib), br1 = at(route, q, half, yq - rib);
    m.quad(tl0, tr0, tr1, tl1, [0, 1, 0], light);
    m.quad(bl0, br0, br1, bl1, [0, -1, 0], color);
    const c = at(route, (p + q) / 2, 0, (yp + yq) / 2);
    m.quad(tl0, bl0, bl1, tl1, [tl0[0] - c[0], 0, tl0[2] - c[2]], color);
    m.quad(tr0, br0, br1, tr1, [tr0[0] - c[0], 0, tr0[2] - c[2]], color);
  }
  // Cross walls from the vault to the deck, where the gap is worth one.
  for (let p = a + 4; p < b - 2; p += 5) {
    const y = curve(p);
    if (-DECK - y < 0.8) continue;
    for (const [da, sign] of [[-0.35, -1], [0.35, 1]] as const) {
      const l0 = at(route, p + da, -half, y), l1 = at(route, p + da, -half, -DECK);
      const r0 = at(route, p + da, half, y), r1 = at(route, p + da, half, -DECK);
      const f = at(route, p + sign, 0, 0), c = at(route, p, 0, 0);
      m.quad(l0, l1, r1, r0, [f[0] - c[0], 0, f[2] - c[2]], color);
    }
    for (const side of [-1, 1]) {
      const a0 = at(route, p - 0.35, side * half, y), a1 = at(route, p - 0.35, side * half, -DECK);
      const b0 = at(route, p + 0.35, side * half, y), b1 = at(route, p + 0.35, side * half, -DECK);
      const c = at(route, p, 0, 0);
      m.quad(a0, a1, b1, b0, [a0[0] - c[0], 0, a0[2] - c[2]], color);
    }
  }
}

/**
 * A toll booth beside the road with its barrier raised: a small cabin with a window band and a
 * flat roof, and a striped arm standing up from its post. Local frame: x along the road, z
 * away from it (the booth is at +z), y up from the road.
 */
function boothParts(): THREE.BufferGeometry[] {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number) =>
    colored(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex, 0.04, Math.round(x * 10 + y * 7 + z * 3));
  const matte: THREE.BufferGeometry[] = [
    box(2.8, 0.35, 2.4, 0, -0.1, 3.4, CONCRETE),
    box(2.4, 2.3, 2.0, 0, 1.2, 3.4, 0xe8e4da),
    box(3.0, 0.22, 2.6, 0, 2.46, 3.4, 0x5c5f63),
    box(0.3, 1.05, 0.3, 1.9, 0.52, 0.6, 0xd8d6d0),
  ];
  const glass = [box(2.42, 0.8, 2.02, 0, 1.55, 3.4, 0x30404c)];
  // The raised arm: red and white bands, up from the pivot at 1.05 m, leaning a little back.
  const arm: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 8; k++) {
    arm.push(colored(new THREE.BoxGeometry(0.11, 0.62, 0.08).translate(1.9, 1.35 + k * 0.62, 0.6), k % 2 ? 0xf2f2ee : 0xc8202a));
  }
  const tilt = new THREE.Matrix4().makeRotationX(0.12);
  const armGeom = merge(arm);
  armGeom.translate(-1.9, -1.05, -0.6).applyMatrix4(tilt).translate(1.9, 1.05, 0.6);
  return [merge(matte), merge(glass), armGeom];
}

/**
 * The lift barrier on Vršič: a slim dark payment post with a lit screen, the barrier's cabinet with
 * its arm raised, and across the road the banded steel hoop the lowered arm rests behind.
 * Same frame as the booth; the far side of the road is at -z.
 */
function barrierParts(): THREE.BufferGeometry[] {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number) =>
    colored(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex, 0.03, Math.round(x * 10 + y * 7 + z * 3));
  const DARK = 0x2c2f33, ORANGE = 0xe2622a, STEEL = 0xb4b8ba, RED = 0xc8202a, WHITE = 0xf2f2ee;
  const matte: THREE.BufferGeometry[] = [
    // A kerbed island under the post and the cabinet, on the verge.
    box(4.4, 0.4, 1.2, 0.4, -0.06, 0.95, CONCRETE),
    // The payment post, its rounded head and the orange band on it.
    box(0.42, 1.35, 0.34, -1.1, 0.8, 0.95, DARK),
    colored(new THREE.CylinderGeometry(0.21, 0.21, 0.34, 8).rotateX(Math.PI / 2).translate(-1.1, 1.47, 0.95), DARK, 0.03, 5),
    box(0.44, 0.09, 0.36, -1.1, 0.62, 0.95, ORANGE),
    // The barrier's cabinet.
    box(0.36, 1.05, 0.34, 1.9, 0.62, 0.95, WHITE),
    box(0.38, 0.1, 0.36, 1.9, 1.18, 0.95, DARK),
  ];
  // The hoop across the road: two legs and a bar, in red and white bands.
  const far = -2 * ROAD_HALF_WIDTH - 0.75;
  for (const x of [1.35, 2.45]) for (let k = 0; k < 4; k++) matte.push(box(0.1, 0.3, 0.1, x, 0.05 + k * 0.3, far, k % 2 ? RED : WHITE));
  matte.push(box(1.2, 0.1, 0.1, 1.9, 1.15, far, STEEL));
  const glass = [box(0.3, 0.26, 0.03, -1.1, 1.28, 0.77, 0x9fc4d8), box(0.03, 0.26, 0.24, -1.32, 1.28, 0.95, 0x9fc4d8)];
  // The arm, raised: white with red bands.
  const arm: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 9; k++) arm.push(colored(new THREE.BoxGeometry(0.12, 0.62, 0.07).translate(0, 0.25 + k * 0.62, 0), k % 3 === 1 ? RED : WHITE));
  const armGeom = merge(arm);
  armGeom.applyMatrix4(new THREE.Matrix4().makeRotationX(-0.14)).translate(1.9, 1.05, 0.7);
  return [merge(matte), merge(glass), armGeom];
}

function buildToll(route: Route, w: RoadWork, out: THREE.Object3D[]): void {
  const side = (w.side ?? 1) >= 0 ? 1 : -1;
  route.place(w.from, side * (ROAD_HALF_WIDTH - 0.1), tmp);
  // Local z points away from the road on the booth's side, x along the road.
  const fx = tmp.tx, fz = tmp.tz;
  const awayX = -fz * side, awayZ = fx * side;
  const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(fx, 0, fz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(awayX, 0, awayZ));
  // makeBasis with (forward, up, away) is left-handed on the right side of the road: mirror x there.
  if (basis.determinant() < 0) basis.makeBasis(new THREE.Vector3(-fx, 0, -fz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(awayX, 0, awayZ));
  basis.setPosition(tmp.x, tmp.y, tmp.z);
  const [matte, glass, arm] = w.barrier ? barrierParts() : boothParts();
  const mats = [material('matte'), material('glass'), material('satin')];
  [matte, glass, arm].forEach((g, k) => {
    const mesh = new THREE.Mesh(g, mats[k]);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(basis);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    out.push(mesh);
  });
}

/** Every structure on the road, as one group. Empty on a road without any. */
export function buildRoadWorks(route: Route, field: TerrainField): THREE.Group {
  const group = new THREE.Group();
  group.name = 'road-works';
  const rock = ROCK[route.def.scenery.rockTone ?? 'grey'] ?? ROCK.grey;
  const parts: THREE.Object3D[] = [];
  // The ground's colours, for the earth on gallery roofs.
  const tint = new ChunkBuilder(field, route.def.seed);
  for (const [k, w] of route.works.entries()) {
    if (!inRoute(route, w)) continue;
    const first = parts.length;
    if (w.kind === 'tunnel') {
      buildBore(route, w, rock, parts);
      buildPortal(route, w.from, -1, parts);
      buildPortal(route, w.to, 1, parts);
    } else if (w.kind === 'gallery') buildGallery(route, field, w, parts, tint);
    else if (w.kind === 'bridge') buildBridge(route, field, w, parts);
    else if (w.kind === 'toll') buildToll(route, w, parts);
    // Which structure it is: on a narrower road each moves in with its own stretch (trimScene.ts).
    for (let p = first; p < parts.length; p++) parts[p].userData.work = k;
  }
  if (parts.length) group.add(...parts);
  return group;
}
