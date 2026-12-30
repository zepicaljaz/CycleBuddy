import * as THREE from 'three';
import { ROUTE_DS, type Route } from '../routes/route';
import { InstancedModel } from './batch';
import { ESTATE_SPEC, wheelMatrices } from './cars';
import { motorcycle } from './motorcycle';
import { organizerCar, organizerWheel, ORGANIZER_PAINT, type OrganizerLivery } from './organizerCar';
import { placement } from './geometry';
import type { LaneUser } from './traffic';
import { smoothstep } from '../util/math';
import { ROAD_HALF_WIDTH, type TerrainField } from './terrainField';

const _m = new THREE.Matrix4();
const _wheels = Array.from({ length: 4 }, () => new THREE.Matrix4());
const TAIL_GAP = 14;

/**
 * Where the race vehicles stop when a race finishes on top of a climb: metres past the line, on which
 * side of the road the race runs (1 right), and how far their middle stands from the asphalt's edge.
 * `PARKED_ROOM` in `ai/spacing.ts` keeps Hill climb riders clear of them.
 */
export const PARKED = {
  org: { past: 26, side: 1, inset: 0.1 },
  nose: { past: 14, side: -1, inset: 0.2 },
  tail: { past: 6, side: -1, inset: 0.2 },
} as const;
/** They pull over to the edge over the last metres, and brake this hard (m/s²). */
const PULL_OVER_M = 22;
const BRAKE = 1.2;

/** A finish on top of a climb: the last kilometre rises at least this much, m. */
const TOP_RISE_M = 30;

/**
 * Whether a Career race ends on top of a climb, where the vehicles stay, and not on the flat, where they
 * drive on. A Hill Climb race always does, also where the last kilometre is nearly level (Ghisallo).
 */
export function finishesOnTop(route: Route, s: number, dir: 1 | -1): boolean {
  return route.elevationAt(s) - route.elevationAt(s - dir * 1000) >= TOP_RISE_M;
}

/** `want`, or `stop` where that is past it. */
function shortOf(want: number, dir: 1 | -1, stop?: number): number {
  return stop != null && (want - stop) * dir > 0 ? stop : want;
}

/**
 * One step of a vehicle toward the place it wants to be, at `most` m/s. `stop` is where it stays for
 * good: it never goes past it, and slows down for it. Without one it follows the riders wherever they go.
 */
export function driveTo(at: number, want: number, most: number, dt: number, dir: 1 | -1, stop?: number): number {
  const goal = shortOf(want, dir, stop);
  if (stop != null) {
    const left = (stop - at) * dir;
    if (left <= 0) return at;
    if ((goal - at) * dir > 0) most = Math.min(most, Math.sqrt(2 * BRAKE * left) + 0.2);
  }
  const d = goal - at;
  return at + Math.sign(d) * Math.min(Math.abs(d), most * dt);
}

/** Which way the race runs along the road: 1 towards higher metres, -1 on a reverse side or a stage ridden back. */
export function convoyDir(riders: LaneUser[], ramp?: { s: number; dir: 1 | -1 }): 1 | -1 {
  return ramp?.dir ?? riders[0]?.dir ?? 1;
}

/** Where the tail bike sits. In a time trial it waits at the ramp until the last rider leaves, then follows that rider. */
export function tailAnchor(riders: LaneUser[], ramp?: { s: number; dir: 1 | -1 }): number | null {
  if (ramp) {
    const broom = riders.find((rider) => rider.broom);
    const dir = broom?.dir ?? ramp.dir;
    const anchor = broom ? broom.s : ramp.s;
    return anchor - dir * TAIL_GAP;
  }
  if (!riders.length) return null;
  // The back of the field is the lowest metre going up the road, the highest going the other way.
  const dir = convoyDir(riders);
  let last = riders[0].s;
  for (const rider of riders) if (rider.s * dir < last * dir) last = rider.s;
  return last - dir * TAIL_GAP;
}

/** Race vehicles: director's car, a camera bike on the nose, another on the tail. */
export class RaceConvoy {
  readonly group = new THREE.Group();
  private org = new InstancedModel(organizerCar(), 1);
  private orgWheels = new InstancedModel(organizerWheel(), 4);
  private nose = new InstancedModel(motorcycle(true), 1);
  private tail = new InstancedModel(motorcycle(true), 1);
  private on = false;
  private orgS = 0;
  private noseS = 0;
  private tailS = 0;
  private spin = 0;
  private init = false;
  /** The finish the vehicles stay at, or null to drive on with the riders. */
  private finish: { s: number } | null = null;

  constructor() {
    this.group.name = 'race-convoy';
    this.group.add(this.org.group, this.orgWheels.group, this.nose.group, this.tail.group);
    this.hide();
  }

  /** Career races get the red car, Hill Climb races the blue one. `finish`: a finish on top, where they stay. */
  setEnabled(on: boolean, livery: OrganizerLivery = 'hillclimb', finish: { s: number } | null = null): void {
    this.on = on;
    this.finish = finish;
    this.init = false;
    if (on) this.org.setTint(0, 'paint', ORGANIZER_PAINT[livery]);
    else this.hide();
  }

  private hide(): void {
    for (const model of [this.org, this.orgWheels, this.nose, this.tail]) {
      model.count = 0;
      model.commit();
    }
  }

  update(dt: number, route: Route, field: TerrainField, riders: LaneUser[], ramp?: { s: number; dir: 1 | -1 }): void {
    if (!this.on || !riders.length) {
      if (this.org.count) this.hide();
      return;
    }
    // Everything is laid out along the way the race runs: in front of the leaders is higher metres
    // going up the road and lower metres on a reverse side.
    const dir = convoyDir(riders, ramp);
    let lead = riders[0].s;
    let last = riders[0].s;
    for (const r of riders) {
      if (r.s * dir > lead * dir) lead = r.s;
      if (r.s * dir < last * dir) last = r.s;
    }
    const wantOrg = lead + dir * 48;
    const wantNose = lead + dir * 18;
    const wantTail = tailAnchor(riders, ramp) ?? last - dir * TAIL_GAP;
    // Riders roll on down the other side after the line (they are hidden there): nobody drives after them.
    const line = ramp ? undefined : this.finish?.s;
    const orgStop = line == null ? line : line + dir * PARKED.org.past;
    const noseStop = line == null ? line : line + dir * PARKED.nose.past;
    const tailStop = line == null ? line : line + dir * PARKED.tail.past;
    if (!this.init) {
      this.orgS = shortOf(wantOrg, dir, orgStop);
      this.noseS = shortOf(wantNose, dir, noseStop);
      this.tailS = shortOf(wantTail, dir, tailStop);
      this.init = true;
    }
    const orgWas = this.orgS;
    this.orgS = driveTo(this.orgS, wantOrg, 18, dt, dir, orgStop);
    this.noseS = driveTo(this.noseS, wantNose, 20, dt, dir, noseStop);
    this.tailS = driveTo(this.tailS, wantTail, 18, dt, dir, tailStop);
    this.spin += ((this.orgS - orgWas) * dir) / ESTATE_SPEC.wheelR;
    this.place(this.org, route, field, this.orgS, this.across(route, this.orgS, 1.55, PARKED.org, dir, orgStop), dir);
    wheelMatrices(ESTATE_SPEC, _m, this.spin, _wheels);
    for (let i = 0; i < 4; i++) this.orgWheels.setMatrix(i, _wheels[i]);
    this.orgWheels.count = 4;
    this.orgWheels.commit();
    this.place(this.nose, route, field, this.noseS, this.across(route, this.noseS, -1.35, PARKED.nose, dir, noseStop), dir);
    this.place(this.tail, route, field, this.tailS, this.across(route, this.tailS, -1.35, PARKED.tail, dir, tailStop), dir);
  }

  /** Where across a full road a vehicle drives: its own lane, then over to the edge where it stops. */
  private across(route: Route, s: number, lane: number, spot: { side: number; inset: number }, dir: 1 | -1, stop?: number): number {
    if (stop == null) return lane * dir;
    const near = smoothstep(PULL_OVER_M, 0, Math.abs(stop - s));
    const edge = spot.side * ROAD_HALF_WIDTH * (1 - spot.inset / route.drawnHalf(s));
    return (lane + (edge - lane) * near) * dir;
  }

  /** Leaves the placed matrix in `_m`. `dir` is the way the vehicle faces along the road (-1: against the metres). */
  private place(model: InstancedModel, route: Route, field: TerrainField, s: number, lat: number, dir: 1 | -1): void {
    // On a bike path the car and bikes move in with the asphalt.
    const half = route.halfWidth(Math.floor(route.wrap(s) / ROUTE_DS) % route.count);
    const p = route.place(s, (lat * half) / ROAD_HALF_WIDTH);
    // Under a tunnel's roof the ground is the mountain over the bore: ride on the road.
    const roofed = route.work ? field.roofedRoad(p.x, p.z) : NaN;
    const y = roofed === roofed ? p.y : Math.max(p.y, field.heightAt(p.x, p.z));
    placement(p.x, y, p.z, Math.atan2(-p.tz, p.tx) + (dir < 0 ? Math.PI : 0), 1, Math.atan(p.grade) * dir, 0, _m);
    model.count = 1;
    model.setMatrix(0, _m);
    model.commit();
  }
}
