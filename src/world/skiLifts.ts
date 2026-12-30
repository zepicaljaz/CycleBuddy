import * as THREE from 'three';
import type { LiftKind, RealObjects } from '../routes/real/objects';
import { markRange } from './batch';
import { LodInstances } from './lodInstances';
import { keepShared, material } from './materials';
import { cableMaterial } from './powerLines';
import { propAsset } from './propAssets';
import type { Props } from './props';
import type { RoadTrim } from './roadTrim';
import type { Site } from './site';
import { ROAD_HALF_WIDTH } from './terrainField';

/**
 * Ski lifts (scripts/blender/skilift.py) where OpenStreetMap maps them beside a real road:
 * chairlifts, cable cars and drag lifts, tower by tower on the mapped pylons, with a station at
 * each end, sagging ropes, and chairs and cabins that move. A generated world has none.
 * Rules: docs/WORLD_OBJECTS.md → "Ski lifts".
 */

interface Spec {
  /** Rope height above the ground at a tower and in a station, and half the distance between the sides (m). */
  top: number;
  station: number;
  gauge: number;
  /** Sag as a share of the span. */
  sag: number;
  /** The rope stays this far above the ground along a span, away from the stations. */
  need: number;
  /** A tower may be made this much taller to keep that. */
  stretch: number;
  /** Where the rope starts and leaves a station, metres from its origin toward the line. */
  inner: number;
  outer: number;
  /** Ropes a side, as offsets from the gauge. */
  ropes: number[];
  tower: string;
  end: string;
  /** What hangs from the rope, its size, one every so many metres a side (0: one a side), and its speed. */
  carrier: string;
  carrierScale: number;
  spacing: number;
  speed: number;
  /** Half width of the corridor cut through a wood. */
  clearing: number;
}

// Rope heights and gauges as in scripts/blender/skilift.py.
export const LIFT_SPECS: Record<LiftKind, Spec> = {
  chair: { top: 10, station: 4.2, gauge: 2.6, sag: 0.012, need: 6, stretch: 1.8, inner: -3, outer: 6.6, ropes: [0], tower: 'lift_tower', end: 'lift_station', carrier: 'lift_chair', carrierScale: 1, spacing: 42, speed: 2.4, clearing: 9 },
  gondola: { top: 10, station: 4.2, gauge: 2.6, sag: 0.012, need: 5.5, stretch: 1.8, inner: -3, outer: 6.6, ropes: [0], tower: 'lift_tower', end: 'lift_station', carrier: 'cable_cabin', carrierScale: 0.45, spacing: 70, speed: 4, clearing: 9 },
  cable: { top: 24, station: 8, gauge: 5, sag: 0.018, need: 10, stretch: 1.7, inner: 3, outer: 9.4, ropes: [-0.55, 0.55], tower: 'cable_tower', end: 'cable_station', carrier: 'cable_cabin', carrierScale: 1, spacing: 0, speed: 7, clearing: 11 },
  // A 3S gondola: the cable car's towers and stations, its big cabins circulating.
  tricable: { top: 24, station: 8, gauge: 5, sag: 0.018, need: 10, stretch: 1.7, inner: 3, outer: 9.4, ropes: [-0.55, 0.55], tower: 'cable_tower', end: 'cable_station', carrier: 'cable_cabin', carrierScale: 0.8, spacing: 260, speed: 7, clearing: 11 },
  drag: { top: 6.5, station: 4, gauge: 1.6, sag: 0.008, need: 4.8, stretch: 1.3, inner: 0, outer: 0, ropes: [0], tower: 'drag_tower', end: 'drag_tower', carrier: 'drag_hanger', carrierScale: 1, spacing: 22, speed: 2.5, clearing: 6 },
};

/** A tower mapped this close to the road moves along its line. */
const ROAD_CLEAR = 8;
/** Over the road the ropes stay at least this high: what hangs from them clears a rider. */
const ROAD_NEED = 11;
/** The same right by a station, where the rope comes down to it: a chair's length and a rider under it. */
const STATION_ROAD = 6;
/**
 * Near a station the towers are low: the rope leaves the station's mouth rising at most this much
 * a metre against the ground (about 14°). At full height a tower 15 m out stood over the station
 * and the rope dropped off it like a slide (Loze, 25 Dec 2026).
 */
const STATION_RISE = 0.25;
/** A pylon mapped this close to a station's mouth is part of the station: not drawn. */
const STATION_OWN = 5;
/** Moving chairs and cabins are drawn within this distance of their lift, the full model within NEAR. */
const CARRIER_RANGE = 2500;
const NEAR = 350;
/** Ropes are drawn while their lift is within this distance. */
const ROPE_RANGE = 3500;
/** A cabin waits this long at each end (s). */
const DWELL = 25;
/** Two lifts whose ends are mapped this close to each other share one station building. */
const SHARED = 8;
/** A station whose floor would lie this far under its mapped point (a steep bank) looks for better ground. */
const SINK = 0.8;

/**
 * A station's cutting (`SceneryDef.liftCuttings`): level ground from behind the building to as far out
 * along the line as it takes for what hangs from the ropes to clear the slope by CUT_CLEAR, tried in
 * these lengths (m from the station's origin), then back up to the slope over CUT_BLEND.
 */
const CUT_LENGTHS = [8, 12, 16, 20, 25, 30, 36, 42, 50];
const CUT_CLEAR = 0.8;
const CUT_BLEND = 9;
/** Watched this far out from a station's mouth. */
const CUT_LOOK = 70;

/** The ground a lift stands on. */
export interface LiftGround {
  heightAt(x: number, z: number): number;
  roadDistance(x: number, z: number): number;
}

export interface LiftNode {
  x: number;
  y: number;
  z: number;
  /** Tower height as a share of the model's (1 at the stations). */
  scale: number;
  /** An end station, a support under a station in the middle of a line, or a tower. */
  type: 'end' | 'middle' | 'tower';
}

/**
 * The supports of a lift along its mapped points (x, z): the two ends and every pylon between
 * them. A tower on the road moves along its line. Where a rope would come too close to the
 * ground, the towers either side are made taller, and if that is not enough a tower is added
 * where it comes closest (the terrain grid is coarser than the slope the real lift was built on).
 */
export function planLift(points: [number, number][], kind: LiftKind, ground: LiftGround, middle: (x: number, z: number) => boolean = () => false): LiftNode[] {
  const spec = LIFT_SPECS[kind];
  const node = (x: number, z: number, type: LiftNode['type']): LiftNode => ({ x, y: ground.heightAt(x, z), z, scale: 1, type });
  const ends = [points[0], points[points.length - 1]];
  const fromStation = (x: number, z: number) => Math.min(...ends.map(([ex, ez]) => Math.hypot(ex - x, ez - z)));
  const mapped = points.filter(([x, z], i) => i === 0 || i === points.length - 1 || kind === 'drag' || fromStation(x, z) >= spec.outer + STATION_OWN);
  const nodes = mapped.map(([x, z], i) => {
    if (i === 0 || i === mapped.length - 1) return node(x, z, 'end');
    if (ground.roadDistance(x, z) < ROAD_CLEAR) {
      const [nx, nz] = mapped[i + 1];
      const [px, pz] = mapped[i - 1];
      for (const d of [8, -8, 16, -16, 24, -24]) {
        const [tx, tz] = d > 0 ? [nx, nz] : [px, pz];
        const l = Math.hypot(tx - x, tz - z) || 1;
        const qx = x + ((tx - x) / l) * Math.abs(d);
        const qz = z + ((tz - z) / l) * Math.abs(d);
        if (ground.roadDistance(qx, qz) >= ROAD_CLEAR) return node(qx, qz, 'tower');
      }
    }
    return node(x, z, middle(x, z) ? 'middle' : 'tower');
  });

  const height = (n: LiftNode) => (n.type === 'end' ? spec.station : spec.top * n.scale);
  // The worst place along a span: how much too low the rope is there (m), and where (0-1).
  const worst = (a: LiftNode, b: LiftNode): { short: number; t: number } => {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const span = Math.hypot(dx, dz);
    let out = { short: 0, t: 0.5 };
    if (span < 1) return out;
    const sx = (-dz / span) * spec.gauge;
    const sz = (dx / span) * spec.gauge;
    const steps = Math.max(4, Math.ceil(span / 6));
    for (let k = 1; k < steps; k++) {
      const t = k / steps;
      const x = a.x + dx * t;
      const z = a.z + dz * t;
      // Near a station the chairs come down to the ground to be boarded.
      const fromEnd = Math.min(a.type === 'end' ? t * span : Infinity, b.type === 'end' ? (1 - t) * span : Infinity);
      let need = Math.min(spec.need, 1.5 + fromEnd * 0.2);
      if (ground.roadDistance(x, z) < 7) need = Math.max(need, Math.min(ROAD_NEED, STATION_ROAD + Math.max(0, fromEnd - 20) * STATION_RISE));
      const wire = a.y + height(a) + (b.y + height(b) - a.y - height(a)) * t - span * spec.sag * 4 * t * (1 - t);
      const floor = Math.max(ground.heightAt(x, z), ground.heightAt(x + sx, z + sz), ground.heightAt(x - sx, z - sz));
      const short = need - (wire - floor);
      if (short > out.short) out = { short, t };
    }
    return out;
  };

  /** The most a tower may be scaled where it stands: low by a station. */
  const most = (n: LiftNode): number => {
    const d = fromStation(n.x, n.z);
    const cap = Math.max(spec.station + 0.3, spec.station + (d - spec.outer) * STATION_RISE) / spec.top;
    return n.type === 'tower' ? Math.min(spec.stretch, cap) : spec.stretch;
  };
  const lower = () => nodes.forEach((n) => { if (n.type === 'tower') n.scale = Math.min(n.scale, most(n)); });
  lower();
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i + 1 < nodes.length; i++) {
      const { short } = worst(nodes[i], nodes[i + 1]);
      if (short <= 0) continue;
      for (const k of [i, i + 1]) {
        const n = nodes[k];
        if (n.type !== 'end') n.scale = Math.min(most(n), n.scale + (short + 0.3) / spec.top);
      }
    }
  }
  const limit = nodes.length + 40;
  for (let i = 0; i + 1 < nodes.length && nodes.length < limit; ) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const span = Math.hypot(b.x - a.x, b.z - a.z);
    const { short, t } = worst(a, b);
    if (short <= 0.3 || span < 44) {
      i++;
      continue;
    }
    // Never on the road: the nearest place along the span that is clear of it, or no extra tower.
    const lo = 20 / span;
    const want = Math.min(1 - lo, Math.max(lo, t));
    const clear = (u: number) => u >= lo && u <= 1 - lo && ground.roadDistance(a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u) >= ROAD_CLEAR;
    let u = clear(want) ? want : NaN;
    for (let d = 2; Number.isNaN(u) && d < span; d += 2) u = clear(want + d / span) ? want + d / span : clear(want - d / span) ? want - d / span : NaN;
    if (Number.isNaN(u)) {
      i++;
      continue;
    }
    nodes.splice(i + 1, 0, node(a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u, 'tower'));
    lower();
  }
  return nodes;
}

/** One side's rope as a polyline, with the metres along it at each point. */
interface Rope {
  p: Float32Array;
  at: Float32Array;
  /** Where the carriers start and end: between the two stations' mouths. */
  from: number;
  to: number;
}

export function ropeOf(nodes: LiftNode[], kind: LiftKind, side: 1 | -1, offset = 0): Rope {
  const spec = LIFT_SPECS[kind];
  const lat = side * spec.gauge + offset;
  const unit = (a: LiftNode, b: LiftNode): [number, number] => {
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return [(b.x - a.x) / l, (b.z - a.z) / l];
  };
  // The supports, with each station's two points; `dir` is the way of the line there (first to last).
  const sup: { x: number; y: number; z: number; flat: boolean }[] = [];
  const last = nodes.length - 1;
  nodes.forEach((n, i) => {
    const [dx, dz] = unit(nodes[Math.max(0, i - 1)], nodes[Math.min(last, i + 1)]);
    const push = (along: number, y: number, flat: boolean) => sup.push({ x: n.x + dx * along - dz * lat, y, z: n.z + dz * along + dx * lat, flat });
    if (n.type !== 'end') push(0, n.y + spec.top * n.scale, false);
    else if (i === 0) {
      push(spec.inner, n.y + spec.station, false);
      push(spec.outer, n.y + spec.station, true);
    } else {
      push(-spec.outer, n.y + spec.station, false);
      push(-spec.inner, n.y + spec.station, true);
    }
  });
  const p: number[] = [sup[0].x, sup[0].y, sup[0].z];
  const at: number[] = [0];
  let run = 0;
  let from = 0;
  let to = 0;
  for (let i = 0; i + 1 < sup.length; i++) {
    const a = sup[i];
    const b = sup[i + 1];
    const span = Math.hypot(b.x - a.x, b.z - a.z);
    const inStation = b.flat;
    const steps = inStation ? 1 : Math.max(1, Math.ceil(span / 12));
    if (i === 1) from = run;
    if (i === sup.length - 2) to = run;
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t - (inStation ? 0 : span * spec.sag * 4 * t * (1 - t));
      const z = a.z + (b.z - a.z) * t;
      const n = p.length;
      run += Math.hypot(x - p[n - 3], y - p[n - 2], z - p[n - 1]);
      p.push(x, y, z);
      at.push(run);
    }
  }
  return { p: Float32Array.from(p), at: Float32Array.from(at), from, to };
}

interface Lift {
  kind: LiftKind;
  nodes: LiftNode[];
  /** Metres between the two sides' carriers along the rope, the two ropes they ride, and their size across. */
  sides: [Rope, Rope];
  width: number;
  /** Centre and radius (x, z). */
  x: number;
  z: number;
  r: number;
  lines: THREE.LineSegments | null;
}

/** A lift's end: where its station stands, the way its line leaves it, and the building's model. */
interface Station {
  model: string;
  node: LiftNode;
  dx: number;
  dz: number;
}

interface Carriers {
  near: THREE.InstancedMesh;
  far: THREE.InstancedMesh | null;
  nn: number;
  nf: number;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _y = new THREE.Vector3(0, 1, 0);

/** The station models' own outline: along the line (x) and across it (z), metres. The operator's hut is on one side. */
const stationBox = (kind: LiftKind): [number, number, number, number] => (LIFT_SPECS[kind].end === 'cable_station' ? [-9.8, 9.8, -8.2, 8.2] : [-7, 6.6, -6.8, 3.4]);
/** The ground a station building takes: length along the line and width (m). */
const stationSize = (kind: LiftKind): [number, number] => (LIFT_SPECS[kind].end === 'cable_station' ? [20, 17] : [15, 12]);

/**
 * Draws no static prop inside a lift station, set before the towns are built: a station is often
 * mapped as a plain building too, and the town puts a house on it. Only what overlaps goes; the
 * town is laid out as before (its places and random numbers do not change).
 */
export function keepOffStations(props: Props, lifts: NonNullable<RealObjects['lifts']>): void {
  // Centre x, z, the line's direction x, z, and the outline.
  const boxes: number[][] = [];
  for (const l of lifts) {
    if (l.kind === 'drag' || l.points.length < 2) continue;
    const last = l.points.length - 1;
    for (const [i, j] of [[0, 1], [last, last - 1]]) {
      const [x, z] = l.points[i];
      const len = Math.hypot(l.points[j][0] - x, l.points[j][1] - z) || 1;
      boxes.push([x, z, (l.points[j][0] - x) / len, (l.points[j][1] - z) / len, ...stationBox(l.kind)]);
    }
  }
  const before = props.keepOff;
  props.keepOff = (x, y, z) => {
    for (const b of boxes) {
      const dx = x - b[0];
      const dz = z - b[1];
      const along = dx * b[2] + dz * b[3];
      const across = dz * b[2] - dx * b[3];
      if (along > b[4] && along < b[5] && across > b[6] && across < b[7]) return true;
    }
    return !!before?.(x, y, z);
  };
}

let ropeMat: THREE.LineBasicMaterial | null = null;

export class SkiLifts {
  readonly towers = new LodInstances('ski-lifts', { near: 650, far: 5000, mat: 'matte', shadows: true, nearShadowsOnly: true });
  readonly group = new THREE.Group();
  readonly lifts: Lift[] = [];
  private stations: Station[] = [];
  private trim: RoadTrim | null = null;
  private carriers = new Map<string, Carriers>();
  private time = 0;
  private seenAt = new THREE.Vector2(Infinity, Infinity);

  constructor(readonly site: Site) {
    this.group.name = 'ski-lifts';
    // Beside a narrower road the ropes move in with everything else: chairs and cabins follow them.
    this.group.userData.trim = (map: RoadTrim) => (this.trim = map);
  }

  get count(): number {
    return this.lifts.length;
  }

  add(lift: NonNullable<RealObjects['lifts']>[number], stations: NonNullable<RealObjects['liftStations']> = []): void {
    const spec = LIFT_SPECS[lift.kind];
    // Ends inside a hall over the road (SceneryDef.fixes.liftHalls): the ropes run in at its floor, no station of our own.
    const halls = this.site.route.def.scenery.fixes?.liftHalls ?? [];
    const hall = (x: number, z: number) => halls.find((h) => Math.hypot(h.x - x, h.z - z) < h.reach);
    if (halls.length && lift.points.every(([x, z]) => hall(x, z))) return;
    if (lift.points.length < 2 || !LodInstances.has(spec.tower)) return;
    const site = this.site;
    const mid = (x: number, z: number) => stations.some((s) => Math.hypot(s.x - x, s.z - z) < s.length / 2 + 4);
    const nodes = planLift(lift.kind === 'drag' ? lift.points : this.onLevelGround(lift.points), lift.kind, site.field, mid);
    const last = nodes.length - 1;
    if (lift.kind !== 'drag' && site.route.def.scenery.liftCuttings) this.cutStations(nodes, lift.kind);
    nodes.forEach((n, i) => {
      const prev = nodes[Math.max(0, i - 1)];
      const next = nodes[Math.min(last, i + 1)];
      // The line runs along a model's +X; a station's line leaves toward +X.
      const flip = i === last && n.type === 'end' ? -1 : 1;
      const yaw = Math.atan2(-(next.z - prev.z) * flip, (next.x - prev.x) * flip);
      this.towers.block(n.x, n.z);
      const inHall = n.type === 'end' ? hall(n.x, n.z) : undefined;
      if (inHall) {
        n.y = site.route.elevationAt(inHall.m) + inHall.floor - spec.station;
        return;
      }
      if (n.type === 'end' && lift.kind !== 'drag') {
        // The ropes enter the station at the height it stands at.
        n.y = this.footing(n, yaw);
        this.stations.push({ model: spec.end, node: n, dx: Math.cos(yaw), dz: -Math.sin(yaw) });
        const big = spec.end === 'cable_station';
        site.occupy(n.x, n.z, yaw, ...stationSize(lift.kind), 2);
        site.solid(n.x, n.z, yaw, big ? 18 : 13, big ? 15 : 7, n.y, big ? 13 : 7);
        site.props.clearing(n.x, n.z, big ? 18 : 14);
        return;
      }
      if (n.type === 'middle') this.place(spec.end, n.x, this.footing(n, yaw), n.z, yaw, 1);
      const scale = n.type === 'end' ? spec.station / spec.top : n.scale;
      this.place(spec.tower, n.x, n.y, n.z, yaw, scale);
      const wide = spec.tower === 'cable_tower' ? 14 : 2;
      site.occupy(n.x, n.z, yaw, 4, wide, 1);
      site.solid(n.x, n.z, yaw, 1.5, wide, n.y, spec.top * scale);
    });
    // The corridor a lift cuts through a wood.
    for (let i = 0; i < last; i++) {
      const a = nodes[i];
      const b = nodes[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      for (let d = 0; d <= len; d += spec.clearing) site.props.clearing(a.x + ((b.x - a.x) * d) / len, a.z + ((b.z - a.z) * d) / len, spec.clearing);
    }
    let x = 0;
    let z = 0;
    for (const n of nodes) {
      x += n.x / nodes.length;
      z += n.z / nodes.length;
    }
    this.lifts.push({
      kind: lift.kind,
      nodes,
      sides: [ropeOf(nodes, lift.kind, 1), ropeOf(nodes, lift.kind, -1)],
      // A two-seat chair is narrower, a six-seat one wider, than the model's four.
      width: lift.kind === 'chair' && lift.seats ? Math.min(1.35, Math.max(0.6, lift.seats / 4)) : 1,
      x,
      z,
      r: Math.max(...nodes.map((n) => Math.hypot(n.x - x, n.z - z))),
      lines: null,
    });
  }

  /**
   * `planLift` keeps the rope off the ground, but near a station a chair or a cabin hangs lower than
   * that: on a slope rising from the station's mouth it ran through the hillside (Vauz, km 28.95).
   * There the station digs a level cutting, never into a road. Towers in it keep their tops.
   */
  private cutStations(nodes: LiftNode[], kind: LiftKind): void {
    const spec = LIFT_SPECS[kind];
    const f = this.site.field;
    const box = propAsset(spec.carrier);
    if (!box) return;
    if (!box.boundingBox) box.computeBoundingBox();
    const hang = -box.boundingBox!.min.y * spec.carrierScale;
    const last = nodes.length - 1;
    for (const [i, j] of [[0, 1], [last, last - 1]]) {
      const n = nodes[i];
      const len = Math.hypot(nodes[j].x - n.x, nodes[j].z - n.z) || 1;
      const ux = (nodes[j].x - n.x) / len;
      const uz = (nodes[j].z - n.z) / len;
      const floor = this.footing(n, Math.atan2(-uz, ux));
      const own = n.y;
      n.y = floor;
      // The least room under the carriers past the mouth, on either side's rope.
      const room = () => {
        let low = Infinity;
        for (const side of [1, -1] as const) {
          const { p } = ropeOf(nodes, kind, side);
          for (let k = 0; k + 5 < p.length; k += 3) {
            for (let t = 0; t < 1; t += 0.25) {
              const x = p[k] + (p[k + 3] - p[k]) * t;
              const z = p[k + 2] + (p[k + 5] - p[k + 2]) * t;
              const out = (x - n.x) * ux + (z - n.z) * uz;
              if (out < spec.outer || out > spec.outer + CUT_LOOK) continue;
              // At the mouth a chair is boarded with its feet on the ground.
              const want = Math.min(CUT_CLEAR, (out - spec.outer) * 0.05);
              low = Math.min(low, p[k + 1] + (p[k + 4] - p[k + 1]) * t - hang - f.heightAt(x, z) - want);
            }
          }
        }
        return low;
      };
      const before = f.padData();
      let best = room();
      let keep = before;
      if (best < 0) {
        // Behind the building too, or where a road is in the way only in front of it and narrower.
        for (const [a0, half, blend] of [[-8, spec.gauge + 3.5, CUT_BLEND], [4, spec.gauge + 1.8, 5]]) {
          for (const a1 of CUT_LENGTHS) {
            if (best >= 0 || a1 > len + 20 || this.cutsRoad(n, ux, uz, a0, a1, half, blend, floor)) break;
            const pads = new Float32Array(before.length + 12);
            pads.set(before);
            pads.set([ux, uz, -uz, ux, n.x, n.z, a0, a1, -half, half, floor - 0.3, blend], before.length);
            f.setPads(pads);
            const now = room();
            if (now > best + 0.05) {
              best = now;
              keep = pads;
            }
            // The next one is judged on the ground without this one.
            f.setPads(before);
          }
        }
        f.setPads(keep);
      }
      n.y = own;
      if (keep === before) continue;
      for (const t of nodes) {
        if (t.type !== 'tower') continue;
        const y = f.heightAt(t.x, t.z);
        if (y >= t.y - 0.05 || Math.hypot(t.x - n.x, t.z - n.z) > 80) continue;
        t.scale += (t.y - y) / spec.top;
        t.y = y;
      }
    }
  }

  /** Whether a station's cutting would take ground from under the ridden road or a side road. */
  private cutsRoad(n: LiftNode, ux: number, uz: number, a0: number, a1: number, half: number, blend: number, floor: number): boolean {
    const f = this.site.field;
    for (let a = a0 - blend; a <= a1 + blend; a += 3) {
      for (let b = -half - blend; b <= half + blend; b += 3) {
        const x = n.x + ux * a - uz * b;
        const z = n.z + uz * a + ux * b;
        if (f.heightAt(x, z) > floor - 0.3 && (f.roadDistance(x, z) < ROAD_HALF_WIDTH + 3 || f.onSideRoad(x, z, 1.5))) return true;
      }
    }
    return false;
  }

  /** The line with a station on a steep bank moved up to 9 m along it, to the nearest ground that carries it. */
  private onLevelGround(points: [number, number][]): [number, number][] {
    const out = points.slice();
    const last = points.length - 1;
    for (const [i, j] of [[0, 1], [last, last - 1]]) {
      const [x, z] = points[i];
      const l = Math.hypot(points[j][0] - x, points[j][1] - z) || 1;
      const ux = (points[j][0] - x) / l;
      const uz = (points[j][1] - z) / l;
      const f = this.site.field;
      const sink = (d: number) => {
        const y = f.heightAt(x + ux * d, z + uz * d);
        return y - this.footing({ x: x + ux * d, y, z: z + uz * d }, Math.atan2(-uz, ux));
      };
      if (sink(0) <= SINK) continue;
      const d = [-3, 3, -6, 6, -9, 9].find((k) => k < l - 15 && sink(k) <= SINK && f.roadDistance(x + ux * k, z + uz * k) > 15);
      if (d) out[i] = [x + ux * d, z + uz * d];
    }
    return out;
  }

  /** A station's floor: bedded so its walls (2.5 m below the floor) reach the low corner. */
  private footing(n: Pick<LiftNode, 'x' | 'y' | 'z'>, yaw: number): number {
    const c = Math.cos(yaw) * 6;
    const s = Math.sin(yaw) * 6;
    const f = this.site.field;
    const low = Math.min(f.heightAt(n.x + c, n.z - s), f.heightAt(n.x - c, n.z + s), f.heightAt(n.x + s / 2, n.z + c / 2), f.heightAt(n.x - s / 2, n.z - c / 2));
    return Math.min(n.y, low + 2.2);
  }

  private place(model: string, x: number, y: number, z: number, yaw: number, scaleY: number): void {
    this.towers.add(model, new THREE.Matrix4().makeRotationY(yaw).scale(new THREE.Vector3(1, scaleY, 1)).setPosition(x, y, z));
  }

  /** One building per station: where two lifts meet, one along both lines. */
  private buildStations(): void {
    const left = [...this.stations];
    for (let a = left.shift(); a; a = left.shift()) {
      let { dx, dz } = a;
      const k = left.findIndex((b) => b.model === a!.model && Math.hypot(b.node.x - a!.node.x, b.node.z - a!.node.z) < SHARED);
      if (k >= 0) {
        const [b] = left.splice(k, 1);
        // One line comes in and the other goes on, or both leave the same way.
        const same = dx * b.dx + dz * b.dz > 0 ? 1 : -1;
        dx = b.dx + same * dx;
        dz = b.dz + same * dz;
      }
      const yaw = Math.atan2(-dz, dx);
      this.towers.block(a.node.x, a.node.z);
      this.place(a.model, a.node.x, a.node.y, a.node.z, yaw, 1);
    }
  }

  build(): THREE.Group {
    this.buildStations();
    this.group.add(this.towers.build());
    const totals = new Map<string, number>();
    for (const l of this.lifts) {
      const model = LIFT_SPECS[l.kind].carrier;
      totals.set(model, (totals.get(model) ?? 0) + 2 * this.perSide(l));
      l.lines = this.ropes(l);
      this.group.add(l.lines);
    }
    for (const [model, n] of totals) {
      const mesh = (far: boolean): THREE.InstancedMesh | null => {
        // `propAsset` hands back the near model when there is no far one.
        const g = propAsset(model, far);
        if (!g || (far && g === propAsset(model))) return null;
        const m = new THREE.InstancedMesh(g, material('matte'), n);
        m.name = `ski-lifts:${model}${far ? ':far' : ''}:moving`;
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.frustumCulled = false;
        m.castShadow = !far;
        m.count = 0;
        m.visible = false;
        this.group.add(m);
        return m;
      };
      const near = mesh(false);
      if (near) this.carriers.set(model, { near, far: mesh(true), nn: 0, nf: 0 });
    }
    return this.group;
  }

  private perSide(l: Lift): number {
    const spec = LIFT_SPECS[l.kind];
    if (!spec.spacing) return 1;
    return Math.max(1, Math.floor((l.sides[0].to - l.sides[0].from) / spec.spacing));
  }

  /** Every rope of a lift as one set of line segments, kept relative to its centre. */
  private ropes(l: Lift): THREE.LineSegments {
    const pos: number[] = [];
    for (const side of [1, -1] as const) {
      for (const offset of LIFT_SPECS[l.kind].ropes) {
        const { p } = ropeOf(l.nodes, l.kind, side, offset);
        for (let i = 0; i + 5 < p.length; i += 3) pos.push(p[i] - l.x, p[i + 1], p[i + 2] - l.z, p[i + 3] - l.x, p[i + 4], p[i + 5] - l.z);
      }
    }
    if (!ropeMat) ropeMat = keepShared(cableMaterial());
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geom.computeBoundingSphere();
    const seg = new THREE.LineSegments(geom, ropeMat);
    seg.position.set(l.x, 0, l.z);
    seg.matrixAutoUpdate = false;
    seg.updateMatrix();
    seg.name = 'lift-ropes';
    return seg;
  }

  update(dt: number, eye: THREE.Vector3): void {
    this.towers.update(eye);
    this.time += dt;
    const mx = eye.x - this.seenAt.x;
    const mz = eye.z - this.seenAt.y;
    if (mx * mx + mz * mz > 400) {
      this.seenAt.set(eye.x, eye.z);
      for (const l of this.lifts) if (l.lines) l.lines.visible = Math.hypot(l.x - eye.x, l.z - eye.z) < l.r + ROPE_RANGE;
    }
    for (const c of this.carriers.values()) c.nn = c.nf = 0;
    for (const l of this.lifts) {
      if (Math.hypot(l.x - eye.x, l.z - eye.z) > l.r + CARRIER_RANGE) continue;
      const spec = LIFT_SPECS[l.kind];
      const c = this.carriers.get(spec.carrier);
      if (!c) continue;
      const n = this.perSide(l);
      for (let s = 0; s < 2; s++) {
        const rope = l.sides[s];
        const len = rope.to - rope.from;
        // One side goes up the line, the other comes back.
        const way = s === 0 ? 1 : -1;
        for (let k = 0; k < n; k++) {
          let d: number;
          if (spec.spacing) {
            const u = (((k * len) / n + this.time * spec.speed) % len + len) % len;
            d = way > 0 ? rope.from + u : rope.to - u;
          } else {
            // A cable car's two cabins shuttle past each other, waiting at the ends.
            const trip = len / spec.speed;
            const phase = this.time % (2 * (trip + DWELL));
            const u = phase < trip + DWELL ? Math.min(1, phase / trip) : 1 - Math.min(1, (phase - trip - DWELL) / trip);
            d = rope.from + len * (way > 0 ? u : 1 - u);
          }
          this.hang(c, rope, d, way, spec.carrierScale, l.width, eye);
        }
      }
    }
    for (const c of this.carriers.values()) {
      for (const [mesh, n] of [[c.near, c.nn], [c.far, c.nf]] as const) {
        if (!mesh) continue;
        mesh.count = n;
        mesh.visible = n > 0;
        if (n) markRange(mesh.instanceMatrix, n * 16);
      }
    }
  }

  /** One carrier `d` metres along a rope, facing the way it travels. */
  private hang(c: Carriers, rope: Rope, d: number, way: number, scale: number, width: number, eye: THREE.Vector3): void {
    const { p, at } = rope;
    let lo = 0;
    let hi = at.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (at[mid] <= d) lo = mid;
      else hi = mid;
    }
    const t = (d - at[lo]) / (at[hi] - at[lo] || 1);
    const i = lo * 3;
    const j = hi * 3;
    _p.set(p[i] + (p[j] - p[i]) * t, p[i + 1] + (p[j + 1] - p[i + 1]) * t, p[i + 2] + (p[j + 2] - p[i + 2]) * t);
    this.trim?.move(_p.x, _p.z, _p);
    // What hangs from a rope hangs straight down: only its heading turns.
    _q.setFromAxisAngle(_y, Math.atan2(-(p[j + 2] - p[i + 2]) * way, (p[j] - p[i]) * way));
    _s.set(scale, scale, scale * width);
    _m.compose(_p, _q, _s);
    const dx = _p.x - eye.x;
    const dz = _p.z - eye.z;
    if (dx * dx + dz * dz < NEAR * NEAR || !c.far) c.near.setMatrixAt(c.nn++, _m);
    else c.far.setMatrixAt(c.nf++, _m);
  }
}
