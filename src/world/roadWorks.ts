import * as THREE from 'three';
import { ROUTE_DS, type Route, type RouteSample } from '../routes/route';
import type { RoadWork } from '../routes/types';
import { smoothstep } from '../util/math';
import { colored, merge } from './geometry';
import { keepShared, material } from './materials';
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
export function workInput(route: Route): Pick<FieldInput, 'work' | 'workDepth' | 'workLength' | 'workDrop'> {
  if (!route.work || !route.workDepth || !route.workIndex) return {};
  const len = new Float32Array(route.count);
  const drop = new Float32Array(route.count);
  for (let i = 0; i < route.count; i++) {
    const k = route.workIndex[i];
    if (k < 0) continue;
    len[i] = route.works[k].to - route.works[k].from;
    drop[i] = route.works[k].height ?? 0;
  }
  return { work: route.work, workDepth: route.workDepth, workLength: len, workDrop: drop };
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
function buildGallery(route: Route, field: TerrainField, w: RoadWork, out: THREE.Object3D[]): void {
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
    const fill = new Mesher(mid[0], mid[2]);
    const earth = new THREE.Color(0x8f9c62);
    const cut = new THREE.Color(0x77705a);
    const lats = [-reach, -reach + 1.2, 0, reach, BORE_HALF + 3, BORE_HALF + 6.5, BORE_HALF + 10, BORE_HALF + 14];
    const lift = [0.05, 0.55, 0.9, 1.3];
    const rows = s.map((st) => {
      const road = at(route, st, 0, 0)[1];
      const ys: number[] = [];
      for (let k = 0; k < lats.length; k++) {
        if (k < lift.length) ys.push(roofHigh + lift[k]);
        else {
          const g = at(route, st, uphill * lats[k], 0);
          ys.push(Math.max(ys[k - 1] - 0.9 * (lats[k] - lats[k - 1]), field.heightAt(g[0], g[2]) - road - 0.25));
        }
      }
      return ys;
    });
    for (let i = 1; i < s.length; i++) {
      for (let k = 1; k < lats.length; k++) {
        const a0 = at(route, s[i - 1], uphill * lats[k - 1], rows[i - 1][k - 1]), a1 = at(route, s[i - 1], uphill * lats[k], rows[i - 1][k]);
        const b0 = at(route, s[i], uphill * lats[k - 1], rows[i][k - 1]), b1 = at(route, s[i], uphill * lats[k], rows[i][k]);
        fill.quad(a0, a1, b1, b0, [0, 1, 0], earth);
      }
      // The lip's edge over the valley, so the cover has a thickness from below.
      const e0 = at(route, s[i - 1], -uphill * reach, roofHigh - 0.05), e1 = at(route, s[i], -uphill * reach, roofHigh - 0.05);
      const t0 = at(route, s[i - 1], -uphill * reach, rows[i - 1][0]), t1 = at(route, s[i], -uphill * reach, rows[i][0]);
      const o = at(route, s[i], -uphill * (reach + 1), 0);
      fill.quad(e0, t0, t1, e1, [o[0] - e1[0], 0, o[2] - e1[2]], cut);
    }
    out.push(fill.mesh(material('ground')));
  }
  // The gallery's two ends get the same portal wall as a tunnel, but only on the uphill side:
  // the hole is the gallery's opening. Its parts beyond the road on the valley side would
  // stand in the air, so a gallery has none and its roof edge is the end.
}

/**
 * A bridge: parapets on both sides, and from BRIDGE_MIN_SPAN on, a deck edge, an underside
 * and (long beam bridges) piers down to the ground. An arch bridge gets a concrete vault.
 */
function buildBridge(route: Route, field: TerrainField, w: RoadWork, out: THREE.Object3D[]): void {
  const len = w.to - w.from;
  const open = len >= BRIDGE_MIN_SPAN;
  const conc = new THREE.Color(CONCRETE);
  const shade = new THREE.Color(CONCRETE).multiplyScalar(0.7);
  for (const [p0, p1] of pieces(w.from - 1, w.to + 1)) {
    const s = stations(p0, p1);
    const mid = at(route, (p0 + p1) / 2, 0, 0);
    const m = new Mesher(mid[0], mid[2]);
    for (let i = 1; i < s.length; i++) {
      const a = s[i - 1], b = s[i];
      for (const side of [-1, 1]) {
        const inner = side * (DECK_HALF - PARAPET_T);
        const outer = side * DECK_HALF;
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
  const m = new Mesher(at(route, (w.from + w.to) / 2, 0, 0)[0], at(route, (w.from + w.to) / 2, 0, 0)[2]);
  if (w.structure === 'arch' && len >= 40) buildArch(route, field, w, m, shade, conc);
  else if (len >= 40) {
    // Piers every ~28 m, as wide as the deck less a metre each side.
    const n = Math.ceil(len / 28);
    for (let k = 1; k < n; k++) buildPier(route, field, w.from + (len * k) / n, m, shade);
  }
  if (!m.empty) out.push(m.mesh(material('rough')));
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
  const [matte, glass, arm] = boothParts();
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
  for (const w of route.works) {
    if (!inRoute(route, w)) continue;
    if (w.kind === 'tunnel') {
      buildBore(route, w, rock, parts);
      buildPortal(route, w.from, -1, parts);
      buildPortal(route, w.to, 1, parts);
    } else if (w.kind === 'gallery') buildGallery(route, field, w, parts);
    else if (w.kind === 'bridge') buildBridge(route, field, w, parts);
    else if (w.kind === 'toll') buildToll(route, w, parts);
  }
  if (parts.length) group.add(...parts);
  return group;
}
