import * as THREE from 'three';
import type { Climb, Route } from '../routes/route';
import { clamp, mulberry32 } from '../util/math';
import { Person } from './people';
import { ACTS, ease, mixPose, newPose, P_ARM, run, runCycle, stand, walk, walkCycle, type Act } from './personPose';
import type { RoadTrim } from './roadTrim';
import { ROAD_HALF_WIDTH } from './terrainField';
import { pickSpectator, spectatorPerson, type SpectatorKind } from './spectators';

/*
 * Fans on the move along a race's climb: one runs beside the rider for some fifty metres
 * and then cheers them on, another walks up the road and stops to clap while the riders pass.
 * Each has a stretch of verge of their own, checked like the standing crowd's places; only the few
 * nearest the rider are posed and drawn.
 */

/** On the verge, between the asphalt's edge and the first row of the crowd. */
const LANE = ROAD_HALF_WIDTH + 1.25;
const STEP = 1;
/** As many people as are ever posed at once. */
const POOL = 6;
/** They are made ready this far from the rider. */
const REACH = 420;
/** Faster than this nobody keeps up on foot: they stay and cheer. */
const TOO_FAST = 7;
const TOP_SPEED = 5.4;

export interface Lane {
  runs: boolean;
  /** Where it begins along the road, which way the race goes, and its points a metre apart (x, y, z). */
  s: number;
  dir: 1 | -1;
  side: 1 | -1;
  points: Float32Array;
  kind: SpectatorKind;
  look: number;
}
export interface LanePoint {
  x: number;
  y: number;
  z: number;
  lane: number;
  i: number;
}

type Ground = (x: number, z: number, roadY: number) => number | null;

/** Candidates: a stretch every few hundred metres, on ground somebody can stand on all the way. */
export function planLanes(route: Route, climb: Climb, ground: Ground, every: number): { lanes: Lane[]; points: LanePoint[] } {
  const rng = mulberry32(route.def.seed + 577 + Math.round(climb.start));
  const dir = climb.end >= climb.start ? 1 : -1;
  const span = Math.abs(climb.end - climb.start);
  const lanes: Lane[] = [];
  const points: LanePoint[] = [];
  for (let at = 90 + rng() * every * 0.4; at < span - 130; at += every * (0.75 + rng() * 0.5)) {
    const runs = rng() < 0.6;
    const side = rng() < 0.5 ? -1 : 1;
    const who = pickSpectator(rng);
    // Nobody over seventy or under ten beside the wheels.
    const kind = runs && who.kind !== 'woman' ? 'man' : who.kind === 'child' ? 'woman' : who.kind;
    for (const sd of [side, -side] as (1 | -1)[]) {
      const n = Math.floor((runs ? 52 : 44) / STEP);
      const own: LanePoint[] = [];
      for (let i = 0; i < n; i++) {
        const p = route.place(climb.start + dir * (at + i * STEP), sd * LANE);
        const y = ground(p.x, p.z, p.y);
        if (y === null) break;
        own.push({ x: p.x, y, z: p.z, lane: lanes.length, i });
      }
      if (own.length < 30) continue;
      points.push(...own);
      lanes.push({ runs, s: climb.start + dir * at, dir, side: sd, points: new Float32Array(own.flatMap((p) => [p.x, p.y, p.z])), kind, look: who.look });
      break;
    }
  }
  return { lanes, points };
}

/** The lanes as far as they are clear of everything built (`left`: the points that are). */
export function clearLanes(lanes: readonly Lane[], left: readonly LanePoint[]): Lane[] {
  const free = lanes.map(() => new Set<number>());
  for (const p of left) free[p.lane].add(p.i);
  return lanes.flatMap((lane, k) => {
    let n = 0;
    while (free[k].has(n)) n++;
    return n >= 26 ? [{ ...lane, points: lane.points.slice(0, n * 3) }] : [];
  });
}

/** Somebody from the pool on their lane. */
class Fan {
  readonly person: Person;
  lane: Lane | null = null;
  /** Metres along the lane, speed, and how far through a pair of steps. */
  u = 0;
  v = 0;
  private phase = 0;
  private yaw = 0;
  private clock = 0;
  private still = 1;
  private done = false;
  private act: Act = 'clap';
  private flag = false;

  constructor(readonly figureKey: string, kind: SpectatorKind, look: number) {
    const { figure, colors } = spectatorPerson(kind, look);
    this.person = new Person(figure, colors, 1);
    this.flag = figure.holds === 'flag';
    this.person.group.matrixAutoUpdate = false;
  }

  take(lane: Lane): void {
    this.lane = lane;
    this.u = this.v = 0;
    this.done = false;
    this.still = 1;
    this.act = this.flag ? 'flag' : lane.runs ? 'cheer' : 'clap';
    this.yaw = this.facing(0, -0.6);
  }

  /** Which way to look: along the lane turned this far to the road (1 straight at it, below 0 back down to whoever comes). */
  private facing(u: number, toRoad: number): number {
    const { points, side } = this.lane!;
    const i = Math.min(points.length / 3 - 2, Math.floor(u / STEP)) * 3;
    const ahead = Math.atan2(-(points[i + 5] - points[i + 2]), points[i + 3] - points[i]);
    return ahead + side * (toRoad < 0 ? 2.25 : 1.2 * toRoad);
  }

  /** `gap`: metres the rider is past the lane's start. */
  update(dt: number, gap: number, speed: number): void {
    const lane = this.lane!;
    const length = (lane.points.length / 3 - 1) * STEP;
    const past = gap - this.u;
    // Far off again: back to where they began, for the next lap.
    if (Math.abs(past) > 200 && this.u > 0) return this.take(lane);
    let want = 0;
    const room = length - this.u - (this.v * this.v) / (2 * 2.4);
    if (room > 0.3 && !this.done) {
      if (!lane.runs) want = past > -28 && past < 9 ? 0 : 1.25;
      else if (past > -Math.max(6, speed * 1.8) && past < 7 && speed < TOO_FAST && speed > 1.5) want = clamp(speed + (past + 1.2) * 0.5, 0, TOP_SPEED);
      else if (this.u > 2) this.done = true;
    } else if (this.u > 2) this.done = true;
    this.v = want > this.v ? Math.min(want, this.v + dt * (lane.runs ? 3.2 : 1)) : Math.max(want, this.v - dt * 2.4);
    this.u = Math.min(length, this.u + this.v * dt);
    const v = this.v;
    const running = ease((v - 1.9) / 0.9);
    this.phase += dt / (walkCycle(Math.max(0.7, v)) * (1 - running) + runCycle(Math.max(2, v)) * running);
    this.clock += dt;
    this.still += ((v > 0.25 ? 0 : 1) - this.still) * (1 - Math.exp(-dt * 7));

    // Turning: along the road on the move, to the riders when standing.
    let turn = this.facing(this.u, v > 0.25 ? 0 : past < 2 ? -1 : past < 6 ? 1 : 0.45) - this.yaw;
    turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
    this.yaw += clamp(turn * 5, -4, 4) * dt;

    const pose = this.person.pose;
    if (this.still > 0.995) ACTS[this.act].pose(pose, this.clock / ACTS[this.act].seconds);
    else {
      const moving = Math.max(v, 0.5);
      if (running <= 0) walk(pose, this.phase, moving);
      else if (running >= 1) run(pose, this.phase, moving);
      else mixPose(walk(_a, this.phase, moving), run(_b, this.phase, moving), running, pose);
      ACTS[this.act].pose(_a, this.clock / ACTS[this.act].seconds);
      // The flag stays up on the run.
      if (this.flag) for (let i = P_ARM[1]; i < P_ARM[1] + ARM_N; i++) pose[i] = _a[i];
      if (this.still > 0.005) mixPose(pose, _a, ease(this.still), pose);
      // Starting and stopping the legs hardly swing.
      const small = 1 - ease(v / 0.9);
      if (small > 0 && this.still < 0.995) mixPose(pose, stand(_b, this.clock, 1), small * (1 - this.still), pose);
    }
    this.person.update();
    this.put();
  }

  private put(): void {
    const { points } = this.lane!;
    const n = points.length / 3;
    const i = Math.min(n - 2, Math.floor(this.u / STEP));
    const k = this.u / STEP - i;
    const o = i * 3;
    const at = (c: number): number => points[o + c] + (points[o + 3 + c] - points[o + c]) * k;
    const rise = (points[o + 4] - points[o + 1]) / STEP;
    const ahead = Math.atan2(-(points[o + 5] - points[o + 2]), points[o + 3] - points[o]);
    this.person.place(at(0), at(1), at(2), this.yaw, rise * Math.cos(this.yaw - ahead), -rise * Math.sin(this.yaw - ahead));
  }
}
const ARM_N = P_ARM[1] - P_ARM[0];
const _a = newPose();
const _b = newPose();

export class RoadsideRunners {
  readonly group = new THREE.Group();
  private readonly fans: Fan[] = [];
  private lastS = NaN;
  private speed = 0;

  constructor(readonly lanes: readonly Lane[], private readonly lap: number) {
    this.group.name = 'roadside-runners';
    // On a narrower road the verge moves in (trimScene.ts).
    this.group.userData.trim = (trim: RoadTrim) => {
      for (const { points } of lanes) for (let i = 0; i < points.length; i += 3) {
        if (!trim.move(points[i], points[i + 2], _to)) continue;
        points[i] = _to.x;
        points[i + 2] = _to.z;
      }
    };
  }

  /** Metres from the lane's start to the rider, the way the race goes, the short way round the lap. */
  private gap(lane: Lane, s: number): number {
    const d = (s - lane.s) * lane.dir;
    return d - Math.round(d / this.lap) * this.lap;
  }

  /** `s`: the rider on screen. */
  update(dt: number, s: number): void {
    if (!this.lanes.length) return;
    if (dt > 0 && !Number.isNaN(this.lastS)) {
      const moved = (s - this.lastS) * this.lanes[0].dir;
      // A jump (another lap, a skipped stretch) is no speed.
      const now = Math.abs(moved) > 30 ? this.speed : moved / dt;
      this.speed += (now - this.speed) * (1 - Math.exp(-dt * 3));
    }
    this.lastS = s;
    // Lanes are in order along the climb: whoever is out of reach makes room for the nearest without anybody.
    for (const fan of this.fans) if (fan.lane && Math.abs(this.gap(fan.lane, s)) > REACH) {
      fan.lane = null;
      fan.person.group.visible = false;
    }
    for (const lane of this.lanes) if (Math.abs(this.gap(lane, s)) < REACH * 0.9) this.fill(lane);
    for (const fan of this.fans) if (fan.lane) fan.update(Math.min(dt, 0.1), this.gap(fan.lane, s), this.speed);
  }

  private fill(lane: Lane): void {
    for (const fan of this.fans) if (fan.lane === lane) return;
    const key = `${lane.kind}${lane.look}`;
    let fan: Fan | undefined;
    for (const f of this.fans) if (!f.lane && f.figureKey === key) fan = f;
    if (!fan) {
      if (this.fans.length >= POOL) {
        const i = this.fans.findIndex((f) => !f.lane);
        if (i < 0) return;
        this.fans[i].person.dispose();
        this.fans.splice(i, 1);
      }
      this.fans.push((fan = new Fan(key, lane.kind, lane.look)));
      this.group.add(fan.person.group);
    }
    fan.person.group.visible = true;
    fan.take(lane);
  }

  /** How far each has come, for the tests. */
  get state(): { lane: Lane; u: number; v: number }[] {
    return this.fans.flatMap((f) => (f.lane ? [{ lane: f.lane, u: f.u, v: f.v }] : []));
  }

  dispose(): void {
    for (const f of this.fans) f.person.dispose();
    this.fans.length = 0;
  }
}
const _to = { x: 0, z: 0 };
