import { describe, expect, it } from 'vitest';
import { makeBikeParams, steadySpeed } from '../physics/cycling';
import { MemoryStorage } from '../storage/memoryStorage';
import type { ClimbEffort } from '../storage/types';
import { isDescentEffort, removeDescentEfforts } from './descentEfforts';

/** A time over `lengthM` at `kmh`, at `wkg` for a rider of `mass`. */
function effort(lengthM: number, kmh: number, wkg: number, mass = 70, id = 'e', rideId = 'r'): ClimbEffort {
  return {
    id,
    climbId: 'c',
    climbName: 'Climb',
    lengthM,
    rideId,
    createdAt: '2026-12-01T10:00:00.000Z',
    timeSec: lengthM / (kmh / 3.6),
    avgPower: wkg * mass,
    wkg,
  };
}

describe('descents saved as climb times', () => {
  it('keeps every time that could have been ridden up, even fast in a bunch', () => {
    // Up the gentlest climbs, in the best draft, at any W/kg, for light and heavy riders.
    for (const mass of [56, 72, 85]) {
      for (const grade of [0.02, 0.03, 0.05, 0.08]) {
        for (const wkg of [1.5, 3, 4.5, 6]) {
          const v = steadySpeed(wkg * mass, grade, makeBikeParams(mass), 0, 0.45) * 3.6;
          expect(isDescentEffort(effort(2000, v, wkg, mass))).toBe(false);
        }
      }
    }
    // A short ramp ridden in on momentum from a descent: 300 m at 40 km/h on 3 W/kg. (A time is
    // deleted at 3 W/kg only above about 46 km/h, at 5 W/kg above about 56.)
    expect(isDescentEffort(effort(300, 40, 3))).toBe(false);
  });

  it('finds the climbs timed from the top down', () => {
    // Coasting down at 55 km/h, 1.2 W/kg.
    expect(isDescentEffort(effort(5000, 55, 1.2))).toBe(true);
    // Pedalling hard down: 65 km/h at 5.5 W/kg.
    expect(isDescentEffort(effort(5000, 65, 5.5))).toBe(true);
    // A gentle descent at 40 km/h with no power at all.
    expect(isDescentEffort(effort(3000, 40, 0))).toBe(true);
  });

  it('keeps old times saved without a length', () => {
    expect(isDescentEffort({ ...effort(5000, 60, 1), lengthM: undefined })).toBe(false);
  });

  it('deletes the descents and says which rides to save again', async () => {
    const storage = new MemoryStorage();
    await storage.saveClimbEffort(effort(5000, 18, 4, 70, 'up', 'ride-a'));
    await storage.saveClimbEffort(effort(5000, 60, 1, 70, 'down', 'ride-b'));
    await storage.saveClimbEffort(effort(3000, 55, 1, 70, 'down-2', 'ride-b'));
    const rides = await removeDescentEfforts(storage);
    expect(rides).toEqual(['ride-b']);
    expect((await storage.listClimbEfforts()).map((e) => e.id)).toEqual(['up']);
  });
});
