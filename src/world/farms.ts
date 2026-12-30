import * as THREE from 'three';
import { ROUTE_DS } from '../routes/route';
import { lerp, smoothstep } from '../util/math';
import { building } from './buildings';
import { placement, v3 } from './geometry';
import { flume, waterWheel, windmillSails, windmillTower, WINDMILL_HUB } from './mills';
import { material } from './materials';
import { EDGE, Frame, FRONT, patch, type Site } from './site';
import type { Junction, TownSpan } from './scenery';
import type { CropKind } from '../routes/countryside';
import type { Fields } from './fields';
import { parkedTractor, TractorRig } from './tractor';
import { parkedMotorhome } from './motorhome';
import { noHomes } from './settlement';

const GRAVEL = 0x9a8c78;
/** The farm's own field starts this far behind the front of its yard. */
const YARD = 20;

function inTown(towns: TownSpan[], s: number, pad: number): boolean {
  return towns.some((t) => s >= t.s0 - pad && s <= t.s1 + pad);
}

/** A gravel lane from the road's edge out to `end` (lateral metres), opening the verge there. */
export function gravelLane(site: Site, s: number, side: 1 | -1, end: number): void {
  site.openAt(side, s - 2, s + 2);
  const f = new Frame(site, s, side);
  const yAt = (d: number, w: number) => Math.max(site.ground(f.x(d, w), f.z(d, w)) + 0.03, lerp(f.y + 0.01, site.ground(f.x(end, 0), f.z(end, 0)) + 0.03, smoothstep(EDGE, end, d)));
  site.add(
    patch(Math.ceil((end - EDGE) / 3), 2, (u, v) => {
      const d = EDGE - 0.1 + u * (end - EDGE + 0.1);
      const w = (v - 0.5) * 2.6;
      return v3(f.x(d, w), yAt(d, w), f.z(d, w));
    }),
    GRAVEL,
    'ground',
    0.06,
  );
}

/**
 * Farms on the flatter valley floor: a yard, a mill and a tractor ploughing the farm's own field,
 * with a crop field beside it (fields.ts). The old flat-coloured plots under the mill are gone
 * (Domen, 2026-12-16): the farm's land is drawn by `Fields` where the world has crops.
 */
export function buildFarms(home: Site, towns: TownSpan[], junctions: Junction[], fields?: Fields, crops?: readonly CropKind[], real = false): void {
  const { route, rng } = home;
  const treeline = route.def.scenery.treeline;
  const tractors = route.def.scenery.tractors !== false;
  let next = 1400;
  home.mark('farms');
  let farms = 0;
  while (next < route.length - 1200 && farms < 5) {
    const idx = Math.floor(next / ROUTE_DS);
    let flat = Math.abs(route.grade[idx]) < 0.035 && !route.hairpin[idx] && route.y[idx] < treeline - 140 && !home.field.isOpenRoad(idx);
    for (let k = -40; k <= 40 && flat; k += 10) {
      if (Math.abs(route.grade[(idx + k + route.count) % route.count]) > 0.05) flat = false;
    }
    if (!flat || noHomes(route.def.scenery, next) || inTown(towns, next, 180) || junctions.some((j) => Math.abs(j.idx * ROUTE_DS - next) < 80)) {
      next += 380;
      continue;
    }
    const side: 1 | -1 = rng() < 0.5 ? 1 : -1;
    // A farm the real road does not have (SceneryDef.fixes.noBuildings) is left out whole.
    const site = home.keptEmpty(next, side) ? home.ghost() : home;
    const lat0 = FRONT + 8;
    const lat1 = lat0 + 28 + rng() * 18;
    const along = 42 + rng() * 28;
    // The farm's own land: ploughed where the tractor works, a crop beside it. Without crops
    // (desert, moor) the yard stands in the grass, as before, on even ground only.
    if (fields && crops?.length) {
      // Behind the yard (houses, barn and silo stand in its first 18 m).
      if (!fields.rect(next, side, lat0 + YARD, lat1 + YARD, along, 'plough')) {
        next += 420;
        continue;
      }
      if (rng() < 0.7) fields.rect(next + along * 0.85 + 3, side, lat0 + YARD, lat1 + YARD - 4, along * 0.7, crops[Math.floor(rng() * crops.length)]);
    } else if (!site.freeStrip(next - along / 2, next + along / 2, lat0 + YARD, lat1 + YARD, side)) {
      next += 420;
      continue;
    } else site.occupyStrip(next - along / 2, next + along / 2, lat0 + YARD, lat1 + YARD, side, 2);
    gravelLane(site, next, side, lat0 + 4);
    const yardS = next + (rng() - 0.5) * 10;
    const barn = building('barn', Math.floor(rng() * 4));
    const farmhouse = building('farmhouse', Math.floor(rng() * 4));
    const silo = building('silo', Math.floor(rng() * 3));
    site.put(farmhouse, yardS, side, lat0 + 2, { bury: 1.3 });
    site.put(barn, yardS + 14, side, lat0 + 10, { bury: 1.2 });
    site.put(silo, yardS + 20, side, lat0 + 8, { bury: 1 });
    if (levelPad(site, yardS + 8, side, lat0 + 6)) {
      const p = site.at(yardS + 8, side * (lat0 + 6));
      const scheme = Math.floor(rng() * 4);
      if (tractors) site.props.place(parkedTractor(scheme), placement(p.x, site.ground(p.x, p.z), p.z, site.facing(yardS, side) + 0.4));
    }

    const millS = next - along * 0.35;
    const millLat = lat0 + 6;
    const millAt = site.at(millS, side * millLat);
    const millY = site.ground(millAt.x, millAt.z);
    if ((site.water === null || millY > site.water + 2) && !site.field.onLake(millAt.x, millAt.z) && !site.field.overWater(millAt.x, millAt.z)) {
      const yaw = site.facing(millS, side);
      site.props.place(windmillTower(Math.floor(rng() * 2)), placement(millAt.x, millY, millAt.z, yaw));
      site.occupy(millAt.x, millAt.z, yaw, 10, 10, 4);
      site.solid(millAt.x, millAt.z, yaw, 10, 10, millY, 16);
      const sails = new THREE.Group();
      for (const g of windmillSails().groups) {
        const m = new THREE.Mesh(g.geom, material(g.mat));
        m.castShadow = g.mat !== 'cloth';
        sails.add(m);
      }
      const hub = WINDMILL_HUB.clone().applyMatrix4(placement(millAt.x, millY, millAt.z, yaw));
      sails.position.copy(hub);
      sails.rotation.y = yaw;
      site.props.group.add(sails);
      site.props.onUpdate((dt) => {
        sails.rotateX(-dt * 0.55);
      }, millAt);
    }
    // A water wheel turns in a stream at the yard, never in a lake (Domen, 2026-12-16: a mill stood
    // in Lake Como on the Ghisallo). A real road maps no such mill, so it gets none.
    if (site.water !== null && !real) {
      const wheelAt = site.at(next + 8, side * (lat0 + 2));
      const wet = [-4, 0, 4].some((d) => {
        const q = site.at(next + 8 + d, side * (lat0 + 2));
        return site.field.onLake(q.x, q.z);
      });
      if (!wet && Math.abs(site.ground(wheelAt.x, wheelAt.z) - site.water) < 4) {
        site.props.place(flume(7, 4.1), placement(wheelAt.x, site.water, wheelAt.z, site.facing(next, side)));
        const wheel = new THREE.Group();
        for (const g of waterWheel().groups) {
          const m = new THREE.Mesh(g.geom, material(g.mat));
          m.castShadow = true;
          wheel.add(m);
        }
        wheel.position.set(wheelAt.x, site.water + 1.4, wheelAt.z);
        wheel.rotation.y = site.facing(next, side);
        site.props.group.add(wheel);
        site.props.onUpdate((dt) => {
          wheel.rotateZ(dt * 0.7);
        }, wheelAt);
      }
    }

    // The tractor ploughs the farm's field, only where that field is even (no tractor on a hillside).
    const f = new Frame(site, next, side);
    const pathLat0 = lat0 + YARD + 5;
    const pathLat1 = lat1 + YARD - 4;
    const half = along * 0.32;
    if (tractors && evenGround(site, f, pathLat0, pathLat1, half)) {
      const rig = new TractorRig(Math.floor(rng() * 4));
      site.props.group.add(rig.group);
      let travelled = rng() * 40;
      const up = pathLat1 - pathLat0;
      const loop = up * 2 + half * 4;
      // Headings in the field's frame: Frame.yaw(a, b) points +x (the tractor's front) along
      // a across the road and b along it.
      const out = f.yaw(1, 0);
      const ahead = f.yaw(0, 1);
      const back = f.yaw(-1, 0);
      const behind = f.yaw(0, -1);
      site.props.onUpdate((dt) => {
        travelled += dt * 2.4;
        const d = travelled % loop;
        let lat: number;
        let alongOff: number;
        let yaw: number;
        let steer = 0;
        if (d < up) {
          lat = pathLat0 + d;
          alongOff = -half;
          yaw = out;
        } else if (d < up + half * 2) {
          lat = pathLat1;
          alongOff = -half + (d - up);
          yaw = ahead;
          steer = 0.15;
        } else if (d < up * 2 + half * 2) {
          lat = pathLat1 - (d - up - half * 2);
          alongOff = half;
          yaw = back;
        } else {
          lat = pathLat0;
          alongOff = half - (d - up * 2 - half * 2);
          yaw = behind;
          steer = 0.15;
        }
        const x = f.x(lat, alongOff);
        const z = f.z(lat, alongOff);
        // Pitch and roll with the ground under the wheels (+x front, +z left in the model).
        const cx = Math.cos(yaw);
        const sz = -Math.sin(yaw);
        const front = site.ground(x + cx * 1.5, z + sz * 1.5);
        const rear = site.ground(x - cx * 0.9, z - sz * 0.9);
        const left = site.ground(x - sz * 0.9, z + cx * 0.9);
        const right = site.ground(x + sz * 0.9, z - cx * 0.9);
        const pitch = Math.atan2(front - rear, 2.4);
        const roll = -Math.atan2(left - right, 1.8);
        rig.pose(x, Math.min(front, rear, left, right), z, yaw, pitch, roll, travelled, steer);
      }, { x: f.x(0.5 * (pathLat0 + pathLat1), 0), z: f.z(0.5 * (pathLat0 + pathLat1), 0) });
    }

    farms++;
    next += 2800 + rng() * 2400;
  }
}

/** A tractor's field: the ground over its whole path falls less than 6 % and has no bump. */
function evenGround(site: Site, f: Frame, lat0: number, lat1: number, half: number): boolean {
  let lo = Infinity;
  let hi = -Infinity;
  for (let a = 0; a <= 4; a++) {
    for (let b = 0; b <= 4; b++) {
      const lat = lat0 + ((lat1 - lat0) * a) / 4;
      const w = -half + (2 * half * b) / 4;
      const y = site.ground(f.x(lat, w), f.z(lat, w));
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
  }
  return hi - lo < 0.5 + Math.max(lat1 - lat0, 2 * half) * 0.06;
}

/** A parked van needs a level pad, not the face of a roadside bank. */
function levelPad(site: Site, s: number, side: 1 | -1, lat: number): boolean {
  const here = site.at(s, side * lat);
  const y = site.ground(here.x, here.z);
  const road = site.at(s, 0);
  const roadY = site.ground(road.x, road.z);
  if (y - roadY > 1.1 || roadY - y > 1.6) return false;
  const further = site.at(s, side * (lat + 7));
  if (site.ground(further.x, further.z) - y > 1.4) return false;
  const nose = site.at(s + 5, side * lat);
  const tail = site.at(s - 5, side * lat);
  if (Math.abs(site.ground(nose.x, nose.z) - y) > 1.1) return false;
  if (Math.abs(site.ground(tail.x, tail.z) - y) > 1.1) return false;
  return true;
}

/** Motorhomes parked on the verge of climbs, for race days. */
export function placeMotorhomes(site: Site, climbs: { start: number; end: number }[]): void {
  const { rng } = site;
  for (const climb of climbs) {
    const len = climb.end - climb.start;
    if (len < 400) continue;
    for (let k = 0; k < 3; k++) {
      const s = climb.start + 80 + rng() * Math.min(len - 120, 900);
      const prefer: 1 | -1 = rng() < 0.5 ? 1 : -1;
      const other: 1 | -1 = prefer === 1 ? -1 : 1;
      const lat = EDGE + 3.4 + rng() * 1.2;
      let placed = false;
      for (const side of [prefer, other]) {
        if (!levelPad(site, s, side, lat)) continue;
        const p = site.at(s, side * lat);
        if (site.field.onLake(p.x, p.z) || site.field.blocksProp(p.x, p.z)) continue;
        if (!site.free(p.x, p.z, site.facing(s, side), 8, 3.2)) continue;
        const y = site.ground(p.x, p.z);
        if (site.water !== null && y < site.water + 1.2) continue;
        // (Its place stays taken and its numbers drawn, so the others stand where they were.)
        const none = site.route.def.scenery.fixes?.noMotorhomes?.some((q) => q.side === side && s >= q.from && s <= q.to);
        const props = none ? { place: () => {} } : site.props;
        props.place(parkedMotorhome(), placement(p.x, y, p.z, site.facing(s, side) + Math.PI * (rng() < 0.5 ? 1 : 0)), {
          paint: rng() < 0.5 ? 0xf1f2f3 : rng() < 0.5 ? 0xe8d9a8 : 0x7a1528,
        });
        site.occupy(p.x, p.z, site.facing(s, side), 8, 3.2, 2);
        if (!none) site.solid(p.x, p.z, site.facing(s, side), 8, 3.2, y, 3.6);
        placed = true;
        break;
      }
      if (!placed) continue;
    }
  }
}
