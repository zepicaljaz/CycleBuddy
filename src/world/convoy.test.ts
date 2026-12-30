import { describe, expect, it } from 'vitest';
import { getRouteDef } from '../routes/definitions';
import { Route } from '../routes/route';
import { convoyDir, driveTo, finishesOnTop, PARKED, tailAnchor } from './convoy';
import type { LaneUser } from './traffic';

function rider(s: number, broom = false, dir: 1 | -1 = 1): LaneUser {
  return { s, lat: 0.5, speed: 12, dir, broom };
}

describe('time trial tail bike', () => {
  it('waits at the ramp until the last rider leaves, then follows that rider', () => {
    const ramp = { s: 1000, dir: 1 as const };
    const early = [rider(1040), rider(1010)];
    expect(tailAnchor(early, ramp)).toBe(986);
    expect(tailAnchor([...early, rider(1000, true)], ramp)).toBe(986);
    expect(tailAnchor([...early, rider(1180, true)], ramp)).toBe(1166);
  });

  it('follows the back of a road race', () => {
    expect(tailAnchor([rider(500), rider(480), rider(510)])).toBe(466);
  });
});

describe('reverse side', () => {
  it('runs the way the riders run', () => {
    expect(convoyDir([rider(500)])).toBe(1);
    expect(convoyDir([rider(500, false, -1)])).toBe(-1);
    expect(convoyDir([], { s: 100, dir: -1 })).toBe(-1);
  });

  it('keeps the tail bike behind the back of the field, at the higher metre', () => {
    const field = [rider(500, false, -1), rider(480, false, -1), rider(510, false, -1)];
    expect(tailAnchor(field)).toBe(524);
  });
});

describe('a finish on top of a climb', () => {
  it('is the summit of a climb, from either side, and not its foot', () => {
    const route = new Route(getRouteDef('alpine'));
    const climb = route.climbs[0];
    expect(finishesOnTop(route, climb.end, 1)).toBe(true);
    expect(finishesOnTop(route, climb.start, -1)).toBe(false);
    for (const side of route.reverseClimbs) expect(finishesOnTop(route, side.end, -1), side.id).toBe(true);
  });

  it.each([1, -1] as const)('keeps the car there while the riders roll on down the other side (way %i)', (dir) => {
    const line = 5000, stop = line + dir * PARKED.org.past, dt = 0.05;
    let lead = line - dir * 300, car = lead + dir * 48, speed = 6, hardest = 0, behind = Infinity;
    for (let t = 0; t < 600; t += dt) {
      lead += dir * 6 * dt;
      const was = car;
      car = driveTo(car, lead + dir * 48, 18, dt, dir, stop);
      const v = ((car - was) * dir) / dt;
      expect(v).toBeGreaterThanOrEqual(0);
      hardest = Math.max(hardest, speed - v);
      speed = v;
      expect((car - stop) * dir).toBeLessThanOrEqual(1e-6);
      if ((line - lead) * dir > 0) behind = Math.min(behind, (car - lead) * dir);
    }
    expect(car).toBeCloseTo(stop, 1);
    // It slows down for it, and the riders do not run into it on the way.
    expect(hardest).toBeLessThan(0.3);
    expect(behind).toBeGreaterThan(20);
  });

  it('follows the riders where there is no such finish', () => {
    expect(driveTo(100, 200, 18, 1, 1)).toBe(118);
    expect(driveTo(100, 90, 18, 1, 1)).toBe(90);
  });
});
