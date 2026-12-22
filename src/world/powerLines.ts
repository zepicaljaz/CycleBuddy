import * as THREE from 'three';
import type { Countryside } from '../routes/countryside';
import { ROUTE_DS } from '../routes/route';
import { mulberry32 } from '../util/math';
import { LodInstances } from './lodInstances';
import { keepShared } from './materials';
import type { TownSpan } from './scenery';
import type { Site } from './site';

/**
 * Power lines on lattice pylons (scripts/blender/pylon.py, 33 m, double circuit): a line of towers
 * 280-380 m apart that crosses the road somewhere and runs off over the land on both sides, with
 * seven sagging cables a span (three a side and the earth wire on the peak).
 *
 * They fill the world without being everywhere: a world has two or three lines, each seen for a few
 * kilometres of the ride, hidden past ~3 km. On a real road only the lines OpenStreetMap maps
 * (`power=line` on `power=tower` nodes), tower by tower. Rules: docs/WORLD_OBJECTS.md → "Power lines".
 */

/** Where the cables hang on the tower, in its own frame: arm tips less the insulator, and the peak. */
const ARMS: [number, number][] = [
  [19.0 - 1.7, 4.2],
  [23.5 - 1.7, 5.0],
  [28.0 - 1.7, 4.2],
];
const PEAK = 33.0;
/** Pylons stand at least this far from the road's centre line. */
export const PYLON_CLEAR = 28;
/**
 * The lowest wire stays this far above the ground all along a span, times the tower's scale (a
 * real 400 kV line keeps 8-9 m, a 20 kV one 5 m). A span over a rise that would come closer gets
 * a tower on the rise (2026-12-19: cables ran through the hill on Steepbank Valley at 14.3 km).
 */
export const CABLE_CLEAR = 7;
/** Sag of a well-tensioned conductor, as a share of the span (the earth wire a little less). */
const SAG = 0.026;
const EARTH_SAG = 0.02;
/** The cables of a line are drawn while a tower is within this distance. */
const CABLE_RANGE = 3000;

let cableMat: THREE.LineBasicMaterial | null = null;

/**
 * Cables are one-pixel lines, so far away a dark line reads far too heavy (Domen, 2026-12-16).
 * Close up dark and solid; from CABLE_NEAR out they turn to a pale haze grey and fade, nearly
 * gone by CABLE_FAR, as a 3 cm wire is in real life.
 */
const CABLE_NEAR = 90;
const CABLE_FAR = 1100;

export function cableMaterial(): THREE.LineBasicMaterial {
  const m = new THREE.LineBasicMaterial({ color: 0x34373a, transparent: true, opacity: 0.85, depthWrite: false });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vCableDist;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCableDist = -mvPosition.z;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vCableDist;`)
      .replace(
        '#include <opaque_fragment>',
        `float cableFar = smoothstep(${CABLE_NEAR.toFixed(1)}, ${CABLE_FAR.toFixed(1)}, vCableDist);
        outgoingLight = mix(outgoingLight, vec3(0.72, 0.74, 0.76), cableFar);
        diffuseColor.a *= mix(1.0, 0.1, cableFar);
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'power-cables-fade';
  return m;
}

interface Line {
  towers: { x: number; y: number; z: number; yaw: number; scale: number }[];
  cables: THREE.LineSegments | null;
}

export class PowerLines {
  readonly pylons = new LodInstances('pylons', { near: 520, far: 3300, mat: 'metal', shadows: true, nearShadowsOnly: true });
  readonly group = new THREE.Group();
  readonly lines: Line[] = [];
  /** Lines laid (one per `add`, however many runs it breaks into). */
  private added = 0;
  /** Towers put on rises, and spans left without wires because no tower could stand there. */
  readonly fixes = { towers: 0, breaks: 0 };
  private seenAt = new THREE.Vector2(Infinity, Infinity);

  constructor(readonly site: Site) {
    this.group.name = 'power-lines';
  }

  /** Lines placed. */
  get count(): number {
    return this.added;
  }

  /** Can a pylon stand at (x, z)? */
  standable(x: number, z: number, clear = PYLON_CLEAR): boolean {
    const f = this.site.field;
    if (f.onLake(x, z) || f.blocksProp(x, z) || f.overWater(x, z)) return false;
    if (f.roadDistance(x, z) < clear) return false;
    if (this.site.water !== null && f.heightAt(x, z) < this.site.water + 1) return false;
    return this.site.free(x, z, 0, 12, 12);
  }

  /**
   * A line through these tower spots (x, z), in order. `scale` sizes the towers (a 400 kV line's
   * towers are taller than a 110 kV one's). Each tower is turned to the bisector of its spans.
   * A span whose wires would come within CABLE_CLEAR (scaled) of the ground gets a tower where the ground
   * comes closest; where none can stand near there, the line ends at that span and goes on past it
   * as a line of its own.
   */
  add(points: [number, number][], scale = 1): void {
    if (points.length < 2 || !LodInstances.has('power_pylon')) return;
    const pts = points.map(([x, z]) => this.settle(x, z, scale));
    const runs: [number, number][][] = [];
    let run: [number, number][] = [pts[0]];
    for (let i = 0; i + 1 < pts.length; ) {
      const a = pts[i];
      const b = pts[i + 1];
      const low = this.lowSpot(a, b, scale);
      // A metre to spare: the drawn wire is straight pieces, and a tower at a bend turns its arms.
      if (low.gap >= CABLE_CLEAR * scale + 1) {
        run.push(b);
        i++;
        continue;
      }
      const spot = pts.length < points.length * 8 ? this.towerNear(a, b, low.t) : null;
      if (spot) {
        pts.splice(i + 1, 0, spot);
        this.fixes.towers++;
        continue;
      }
      this.fixes.breaks++;
      runs.push(run);
      run = [b];
      i++;
    }
    runs.push(run);
    // A tower left with no wire either side is no line: leave it out.
    for (const r of runs) if (r.length > 1) this.addRun(r, scale);
    this.added++;
  }

  /** How far the ground falls across a tower's feet (m). */
  private relief(x: number, z: number, scale: number): number {
    const f = this.site.field;
    const r = 4.5 * scale;
    const h = [f.heightAt(x, z), f.heightAt(x + r, z), f.heightAt(x - r, z), f.heightAt(x, z + r), f.heightAt(x, z - r)];
    return Math.max(...h) - Math.min(...h);
  }

  /**
   * A tower spot on ground it can stand on. A mapped tower on a mountainside can land where the
   * terrain is steeper than the real slope (a cliff, a road cutting): standing on its lowest foot,
   * its arms then hang inside the hill. Such a tower moves up to 30 m to the flattest ground near
   * it, off the road and out of the water.
   */
  private settle(x: number, z: number, scale: number): [number, number] {
    const most = 5 * scale;
    let best = this.relief(x, z, scale);
    if (best <= most) return [x, z];
    const f = this.site.field;
    let bx = x;
    let bz = z;
    for (let r = 6; r <= 30 && best > most; r += 6) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const px = x + Math.cos(a) * r;
        const pz = z + Math.sin(a) * r;
        if (f.onLake(px, pz) || f.overWater(px, pz) || f.blocksProp(px, pz) || f.roadDistance(px, pz) < 12) continue;
        const rel = this.relief(px, pz, scale);
        if (rel < best) {
          best = rel;
          bx = px;
          bz = pz;
        }
      }
    }
    return [bx, bz];
  }

  /** Where along a span (0-1) its lowest wire comes closest to the ground, and how close (m). */
  lowSpot(a: [number, number], b: [number, number], scale: number): { t: number; gap: number } {
    const f = this.site.field;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const span = Math.hypot(dx, dz);
    if (span < 1) return { t: 0.5, gap: Infinity };
    // A tower at a bend faces between its spans: its lowest foot, whichever way it turns.
    const foot = (x: number, z: number) => Math.min(this.footY(x, z, 0, scale), this.footY(x, z, Math.PI / 4, scale));
    const ya = foot(a[0], a[1]) + ARMS[0][0] * scale;
    const yb = foot(b[0], b[1]) + ARMS[0][0] * scale;
    // The low wires hang either side of the tower's middle.
    const sx = (-dz / span) * ARMS[0][1] * scale;
    const sz = (dx / span) * ARMS[0][1] * scale;
    const sag = span * SAG;
    let t0 = 0.5;
    let gap = Infinity;
    const steps = Math.max(4, Math.ceil(span / 4));
    // From tower to tower: on a slope the wire can leave the arm inside the hill.
    for (let j = 0; j <= steps; j++) {
      const t = j / steps;
      const x = a[0] + dx * t;
      const z = a[1] + dz * t;
      const wire = ya + (yb - ya) * t - sag * 4 * t * (1 - t);
      const ground = Math.max(f.heightAt(x, z), f.heightAt(x + sx, z + sz), f.heightAt(x - sx, z - sz));
      if (wire - ground < gap) {
        gap = wire - ground;
        t0 = t;
      }
    }
    return { t: t0, gap };
  }

  /**
   * A tower spot near `t` along the span a-b, at least 40 m from both ends, or null. It may stand a
   * few metres off the line (the wires then turn slightly there) and 14 m from the road, as a
   * mapped tower can.
   */
  private towerNear(a: [number, number], b: [number, number], t: number): [number, number] | null {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const span = Math.hypot(dx, dz);
    if (span < 90) return null;
    const ux = dx / span;
    const uz = dz / span;
    for (const d of [0, 12, -12, 24, -24, 36, -36, 50, -50]) {
      const along = Math.min(span - 40, Math.max(40, span * t + d));
      for (const off of [0, 8, -8]) {
        const x = a[0] + ux * along - uz * off;
        const z = a[1] + uz * along + ux * off;
        if (this.standable(x, z, 14)) return [x, z];
      }
    }
    return null;
  }

  /** Legs bed 0.3 m into the ground: a tower stands on the lowest of its four feet. */
  private footY(x: number, z: number, yaw: number, scale: number): number {
    const c = Math.cos(yaw) * 4.5 * scale;
    const s = Math.sin(yaw) * 4.5 * scale;
    const f = this.site.field;
    return Math.min(f.heightAt(x + c, z - s), f.heightAt(x - c, z + s), f.heightAt(x + s, z + c), f.heightAt(x - s, z - c), f.heightAt(x, z));
  }

  private addRun(points: [number, number][], scale: number): void {
    const site = this.site;
    const towers: Line['towers'] = [];
    for (let i = 0; i < points.length; i++) {
      const [x, z] = points[i];
      const a = points[Math.max(0, i - 1)];
      const b = points[Math.min(points.length - 1, i + 1)];
      // Bisector of the two spans: the line runs along the model's X.
      const yaw = points.length > 1 ? Math.atan2(-(b[1] - a[1]), b[0] - a[0]) : 0;
      const y = this.footY(x, z, yaw, scale);
      towers.push({ x, y, z, yaw, scale });
      this.pylons.block(x, z);
      this.pylons.add('power_pylon', new THREE.Matrix4().makeRotationY(yaw).scale(new THREE.Vector3(scale, scale, scale)).setPosition(x, y, z));
      site.occupy(x, z, yaw, 10 * scale, 10 * scale, 2);
      site.solid(x, z, yaw, 8 * scale, 8 * scale, y, PEAK * scale);
    }
    // A cleared strip under the line through any wood, as on a real line.
    for (let i = 0; i + 1 < towers.length; i++) {
      const a = towers[i];
      const b = towers[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      for (let d = 0; d <= len; d += 18) site.props.clearing(a.x + ((b.x - a.x) * d) / len, a.z + ((b.z - a.z) * d) / len, 13 * a.scale);
    }
    this.lines.push({ towers, cables: null });
  }

  /** Every wire of a line as segment end points in world space (x, y, z, x, y, z, ...). */
  cablePoints(line: Line): number[] {
    const pos: number[] = [];
    const SEG = 10;
    const ends = (t: Line['towers'][number], side: number, k: number): THREE.Vector3 => {
      // Cable point k (0-2 arms, 3 the peak) on `side` (+1/-1 along the model's Z).
      const c = Math.cos(t.yaw);
      const s = Math.sin(t.yaw);
      const [h, reach] = k < 3 ? ARMS[k] : [PEAK, 0];
      // Model +Z in world x/z is (sin yaw, cos yaw).
      return new THREE.Vector3(t.x + s * reach * side * t.scale, t.y + h * t.scale, t.z + c * reach * side * t.scale);
    };
    for (let i = 0; i + 1 < line.towers.length; i++) {
      const a = line.towers[i];
      const b = line.towers[i + 1];
      const span = Math.hypot(b.x - a.x, b.z - a.z);
      for (let k = 0; k < 4; k++) {
        for (const side of k < 3 ? [1, -1] : [1]) {
          const p = ends(a, side, k);
          const q = ends(b, side, k);
          const sag = span * (k < 3 ? SAG : EARTH_SAG);
          let prev = p;
          for (let j = 1; j <= SEG; j++) {
            const t = j / SEG;
            const cur = new THREE.Vector3().lerpVectors(p, q, t);
            cur.y -= sag * 4 * t * (1 - t);
            pos.push(prev.x, prev.y, prev.z, cur.x, cur.y, cur.z);
            prev = cur;
          }
        }
      }
    }
    return pos;
  }

  /** The cables as one set of line segments per power line: a sagging curve per wire per span. */
  private cables(line: Line): THREE.LineSegments {
    const pos = this.cablePoints(line);
    if (!cableMat) cableMat = keepShared(cableMaterial());
    const geom = new THREE.BufferGeometry();
    // Kept relative to the first tower, for precision far from the origin.
    const o = line.towers[0];
    for (let i = 0; i < pos.length; i += 3) {
      pos[i] -= o.x;
      pos[i + 2] -= o.z;
    }
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geom.computeBoundingSphere();
    const seg = new THREE.LineSegments(geom, cableMat);
    seg.position.set(o.x, 0, o.z);
    seg.matrixAutoUpdate = false;
    seg.updateMatrix();
    seg.name = 'power-cables';
    return seg;
  }

  build(): THREE.Group {
    this.group.add(this.pylons.build());
    for (const line of this.lines) {
      line.cables = this.cables(line);
      this.group.add(line.cables);
    }
    return this.group;
  }

  update(eye: THREE.Vector3): void {
    this.pylons.update(eye);
    const mx = eye.x - this.seenAt.x;
    const mz = eye.z - this.seenAt.y;
    if (mx * mx + mz * mz < 400) return;
    this.seenAt.set(eye.x, eye.z);
    const r2 = CABLE_RANGE * CABLE_RANGE;
    for (const line of this.lines) {
      if (!line.cables) continue;
      let near = false;
      for (const t of line.towers) {
        const dx = t.x - eye.x;
        const dz = t.z - eye.z;
        if (dx * dx + dz * dz < r2) {
          near = true;
          break;
        }
      }
      line.cables.visible = near;
    }
  }
}

/**
 * Power lines for a generated world or landscape loop: each crosses the road at a spot away from
 * towns and bends, roughly square to it, and runs on 2-3.2 km each way in spans of 280-380 m,
 * turning a few degrees at some towers. A tower that would stand on the road, water, a side road
 * or a building moves along the line until it stands clear, or the line ends there.
 */
export function planPowerLines(site: Site, lines: PowerLines, towns: TownSpan[], cs: Countryside): void {
  const { route } = site;
  const n = powerLineCount(cs, route.length);
  if (n <= 0) return;
  const rng = mulberry32(route.def.seed + 4127);
  const used: number[] = [];
  for (let l = 0; l < n; l++) {
    for (let attempt = 0; attempt < 40; attempt++) {
      // Lines spread round the loop: the second one well away from the first.
      const s = (route.length * (l + 0.15 + rng() * 0.7)) / n;
      if (used.some((u) => Math.abs(u - s) < route.length / (n * 2.5))) continue;
      const idx = Math.floor(s / ROUTE_DS) % route.count;
      if (route.hairpin[idx] || towns.some((t) => s > t.s0 - 150 && s < t.s1 + 150) || route.work?.[idx]) continue;
      const p = site.at(s, 0);
      const across = Math.atan2(p.tx, -p.tz) + (rng() - 0.5) * 1.0;
      const pts = walkLine(lines, p.x, p.z, across, rng);
      if (pts.length < 5) continue;
      lines.add(pts, 1);
      used.push(s);
      break;
    }
  }
}

/** How many lines a world of this road length (m) gets: its minimum, or one every `powerLineEvery` km. */
export function powerLineCount(cs: Countryside, length: number): number {
  const min = cs.powerLines ?? 0;
  if (min <= 0) return 0;
  return cs.powerLineEvery ? Math.max(min, Math.round(length / 1000 / cs.powerLineEvery)) : min;
}

/** Tower spots out from (x, z) both ways along `heading` (radians, from +x toward +z). */
function walkLine(lines: PowerLines, x: number, z: number, heading: number, rng: () => number): [number, number][] {
  const half = (dir: number): [number, number][] => {
    const out: [number, number][] = [];
    let h = heading + (dir < 0 ? Math.PI : 0);
    // The first tower stands off the road on this side, half a span out.
    let cx = x;
    let cz = z;
    const reach = 2000 + rng() * 1200;
    let gone = 0;
    let first = true;
    while (gone < reach) {
      const span = first ? 60 + rng() * 80 : 280 + rng() * 100;
      first = false;
      if (rng() < 0.25) h += (rng() - 0.5) * 0.28;
      let placed = false;
      // Past the first tower, a span that would bring the wires down to the ground is shortened,
      // or turns a little, so the next tower stands on the rise (as a real line's does).
      const clears = (px: number, pz: number) => !out.length || lines.lowSpot([cx, cz], [px, pz], 1).gap >= CABLE_CLEAR + 1;
      search: for (const k of [1, 0.75, 0.55, 0.4]) {
        for (const turn of k === 1 ? [0] : [0, 0.15, -0.15]) {
          for (const shift of k === 1 ? [0, 25, -25, 50, -50, 80] : [0, 15, -15]) {
            const d = Math.max(90, span * k + shift);
            const px = cx + Math.cos(h + turn) * d;
            const pz = cz + Math.sin(h + turn) * d;
            if (lines.standable(px, pz) && clears(px, pz)) {
              out.push([px, pz]);
              cx = px;
              cz = pz;
              h += turn;
              gone += d;
              placed = true;
              break search;
            }
          }
        }
      }
      if (!placed) break;
    }
    return out;
  };
  const a = half(1);
  const b = half(-1);
  return [...b.reverse(), ...a];
}
