import { describe, expect, it } from 'vitest';
import { RideSim } from '../ai/peloton';
import { BRAKE_DECEL } from '../physics/cycling';
import { DEFAULT_COLORS } from '../world/riders';
import { cornerLimit, cornerSpeed, cornerTable } from './corners';
import { getRouteDef } from './definitions';
import { ROUTE_DS, Route } from './route';

describe('corner braking', () => {
  const route = new Route(getRouteDef('alpine'));
  const table = cornerTable(route);

  it('takes a tight hairpin at about 29 km/h and a wide bend much faster', () => {
    expect(cornerSpeed(8) * 3.6).toBeGreaterThan(26);
    expect(cornerSpeed(8) * 3.6).toBeLessThan(32);
    expect(cornerSpeed(40) * 3.6).toBeGreaterThan(55);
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
    const reach = 2 * BRAKE_DECEL * ROUTE_DS + 1e-3;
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
    for (let t = 0; t < 60 && toBend() > -30; t += 0.05) {
      sim.step(0.05, 400, 90);
      braked ||= sim.playerCornering;
      // The limit is applied before the rider moves on, so it can lag one step of braking.
      expect(sim.player.v).toBeLessThanOrEqual(cornerLimit(route, sim.player.s, -1) + BRAKE_DECEL * 0.05 + 1e-6);
      if (Math.abs(toBend()) < 2) slowest = Math.min(slowest, sim.player.v);
    }
    expect(braked).toBe(true);
    expect(slowest * 3.6).toBeLessThan(40);
    expect(slowest).toBeLessThan(table.backward[tight] + 0.6);
  });
});
