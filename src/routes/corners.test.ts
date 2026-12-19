import { describe, expect, it } from 'vitest';
import { RideSim } from '../ai/peloton';
import { DEFAULT_COLORS } from '../world/riders';
import { CORNER_DECEL, CORNER_SLACK, cornerLimit, cornerSpeed, cornerTable, sBendFactor } from './corners';
import { getRouteDef } from './definitions';
import { ROUTE_DS, Route } from './route';

describe('corner braking', () => {
  const route = new Route(getRouteDef('alpine'));
  const table = cornerTable(route);

  it('takes a tight hairpin at about 29 km/h and a wide bend much faster', () => {
    expect(cornerSpeed(8) * 3.6).toBeGreaterThan(26);
    expect(cornerSpeed(8) * 3.6).toBeLessThan(32);
    expect(cornerSpeed(40) * 3.6).toBeGreaterThan(62);
  });

  it('lets a smooth bend through faster than the old flat grip did', () => {
    // 0.6 g flat gave 46 km/h at 25 m and 57 km/h at 40 m.
    expect(cornerSpeed(25) * 3.6).toBeGreaterThan(48);
    expect(cornerSpeed(60) * 3.6).toBeGreaterThan(80);
    // The grip only ever rises with the radius.
    let last = 0;
    for (let r = 5; r <= 200; r += 5) {
      expect(cornerSpeed(r)).toBeGreaterThan(last);
      last = cornerSpeed(r);
    }
  });

  it('rides an S-bend straighter than a single bend of the same radius, but not a tight chicane', () => {
    const slowest = (radius: number, s: boolean) => {
      const t = cornerTable(roadFromBends(radius, s));
      let low = Infinity;
      for (let i = 0; i < t.forward.length; i++) low = Math.min(low, t.forward[i]);
      return low;
    };
    // A medium S: the same two curves are faster than one curve alone.
    expect(slowest(25, true)).toBeGreaterThan(slowest(25, false) * 1.08);
    // A tight chicane keeps the speed of its single bend.
    expect(slowest(9, true)).toBeCloseTo(slowest(9, false), 1);
    expect(sBendFactor(8)).toBe(1);
    expect(sBendFactor(40)).toBeCloseTo(1.5, 5);
  });

  it('slows riders for the tight bends and leaves most of the road fast', () => {
    let slowest = Infinity;
    let under45 = 0;
    for (let i = 0; i < route.count; i++) {
      slowest = Math.min(slowest, table.forward[i]);
      if (table.forward[i] * 3.6 < 45) under45++;
    }
    expect(slowest * 3.6).toBeGreaterThan(24);
    expect(slowest * 3.6).toBeLessThan(40);
    expect(under45 / route.count).toBeGreaterThan(0);
    expect(under45 / route.count).toBeLessThan(0.15);
  });

  it('never asks for harder braking than the brake gives, either way round', () => {
    const reach = 2 * CORNER_DECEL * ROUTE_DS + 1e-3;
    const n = route.count;
    for (let i = 0; i < n; i++) {
      const f = table.forward[i];
      const fNext = table.forward[(i + 1) % n];
      if (fNext !== Infinity) expect(f * f).toBeLessThanOrEqual(fNext * fNext + reach);
      const b = table.backward[i];
      const bNext = table.backward[(i - 1 + n) % n];
      if (bNext !== Infinity) expect(b * b).toBeLessThanOrEqual(bNext * bNext + reach);
    }
    expect(cornerLimit(route, 0, 1)).toBe(table.forward[0]);
  });

  it('brakes the player for a hairpin on a descent', () => {
    // Alpine's tightest hairpin is on a climb; ridden the other way round it is a descent.
    let tight = 0;
    for (let i = 0; i < route.count; i++) if (table.backward[i] < table.backward[tight]) tight = i;
    expect(route.grade[tight]).toBeGreaterThan(0.03);
    const sim = new RideSim(route, {
      startS: 0,
      finishS: Infinity,
      aiCount: 0,
      freeRide: true,
      seed: 1,
      startDirection: -1,
      player: { name: 'Me', massKg: 72, ftp: 250, colors: DEFAULT_COLORS },
    });
    sim.started = true;
    const at = tight * ROUTE_DS;
    sim.player.s = route.wrap(at + 300);
    sim.player.v = 20;
    const toBend = () => route.wrap(sim.player.s - at + 1000) - 1000;
    let slowest = Infinity;
    let braked = false;
    let darkWhileBraking = 0;
    let litIn = false;
    for (let t = 0; t < 60 && toBend() > -30; t += 0.05) {
      sim.step(0.05, 400, 90);
      // From the first cut in the last 80 m, the rider is held at the limit all the way in: the light does not blink.
      if (toBend() > 2 && toBend() < 80) {
        if (sim.playerCornering) litIn = true;
        else if (litIn) darkWhileBraking++;
      }
      braked ||= sim.playerCornering;
      // The limit is applied before the rider moves on, so it can lag one step of braking, and a cut
      // under CORNER_SLACK is left alone.
      expect(sim.player.v).toBeLessThanOrEqual(cornerLimit(route, sim.player.s, -1) + CORNER_SLACK + CORNER_DECEL * 0.05 + 1e-6);
      if (Math.abs(toBend()) < 2) slowest = Math.min(slowest, sim.player.v);
    }
    expect(braked).toBe(true);
    expect(litIn).toBe(true);
    expect(darkWhileBraking).toBe(0);
    expect(slowest * 3.6).toBeLessThan(40);
    expect(slowest).toBeLessThan(table.backward[tight] + 0.6 + CORNER_SLACK);
  });
});

/**
 * A flat road of straights and circular bends, for the S-bend test: 150 m straight, a 90° bend of this
 * radius, then (an S) a 90° bend the other way straight after it, or (not an S) 150 m of straight, and 150 m out.
 */
function roadFromBends(radius: number, s: boolean): Route {
  const pts: { x: number; z: number; tx: number; tz: number }[] = [];
  let x = 0;
  let z = 0;
  let heading = 0;
  const turn = (angle: number) => {
    const steps = Math.max(1, Math.round((Math.abs(angle) * radius) / ROUTE_DS));
    for (let k = 0; k < steps; k++) {
      heading += angle / steps;
      x += Math.cos(heading) * ROUTE_DS;
      z += Math.sin(heading) * ROUTE_DS;
      pts.push({ x, z, tx: Math.cos(heading), tz: Math.sin(heading) });
    }
  };
  const straight = (m: number) => {
    for (let k = 0; k < m / ROUTE_DS; k++) {
      x += Math.cos(heading) * ROUTE_DS;
      z += Math.sin(heading) * ROUTE_DS;
      pts.push({ x, z, tx: Math.cos(heading), tz: Math.sin(heading) });
    }
  };
  straight(150);
  turn(Math.PI / 2);
  if (s) turn(-Math.PI / 2);
  else straight(150);
  straight(150);
  return {
    count: pts.length,
    x: Float32Array.from(pts, (p) => p.x),
    z: Float32Array.from(pts, (p) => p.z),
    tx: Float32Array.from(pts, (p) => p.tx),
    tz: Float32Array.from(pts, (p) => p.tz),
  } as unknown as Route;
}
