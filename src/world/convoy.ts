import * as THREE from 'three';
import { ROUTE_DS, type Route } from '../routes/route';
import { InstancedModel } from './batch';
import { ESTATE_SPEC, wheelMatrices } from './cars';
import { motorcycle } from './motorcycle';
import { organizerCar, organizerWheel, ORGANIZER_PAINT, type OrganizerLivery } from './organizerCar';
import { placement } from './geometry';
import type { LaneUser } from './traffic';
import { ROAD_HALF_WIDTH, type TerrainField } from './terrainField';

const _m = new THREE.Matrix4();
const _wheels = Array.from({ length: 4 }, () => new THREE.Matrix4());
const TAIL_GAP = 14;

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

  constructor() {
    this.group.name = 'race-convoy';
    this.group.add(this.org.group, this.orgWheels.group, this.nose.group, this.tail.group);
    this.hide();
  }

  /** Career races get the red car, Hill Climb races the blue one. */
  setEnabled(on: boolean, livery: OrganizerLivery = 'hillclimb'): void {
    this.on = on;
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
    if (!this.init) {
      this.orgS = wantOrg;
      this.noseS = wantNose;
      this.tailS = wantTail;
      this.init = true;
    }
    const chase = (cur: number, want: number, max: number) => {
      const d = want - cur;
      const step = Math.sign(d) * Math.min(Math.abs(d), max * dt);
      return cur + step;
    };
    const orgWas = this.orgS;
    this.orgS = chase(this.orgS, wantOrg, 18);
    this.noseS = chase(this.noseS, wantNose, 20);
    this.tailS = chase(this.tailS, wantTail, 18);
    this.spin += ((this.orgS - orgWas) * dir) / ESTATE_SPEC.wheelR;
    this.place(this.org, route, field, this.orgS, 1.55 * dir, dir);
    wheelMatrices(ESTATE_SPEC, _m, this.spin, _wheels);
    for (let i = 0; i < 4; i++) this.orgWheels.setMatrix(i, _wheels[i]);
    this.orgWheels.count = 4;
    this.orgWheels.commit();
    this.place(this.nose, route, field, this.noseS, -1.35 * dir, dir);
    this.place(this.tail, route, field, this.tailS, -1.35 * dir, dir);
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
