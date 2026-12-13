import { describe, expect, it } from 'vitest';
import { getRoute, ROUTE_DS } from '../route';
import { findHairpins } from '../../world/climbs';
import { countHairpins } from './build.test';
import { ensureAllTracks, realClimbRoute, realStageRoute } from './build';
import { checkClimb, REAL_CLIMB_MAP, REAL_CLIMBS, REAL_STAGES } from './data';
import climbsJson from './climbs.json';
import stagesJson from './stages.json';
import type { RealClimb } from './types';

// Real-road tracks load on demand in the game (routes/real/build.ts); these tests build them synchronously.
await ensureAllTracks();

describe('real climb data', () => {
  it('keeps every researched climb and stage', () => {
    for (const c of climbsJson as unknown as RealClimb[]) expect(checkClimb(c), c.id).toBeNull();
    expect(REAL_CLIMBS.length).toBe(climbsJson.length);
    expect(REAL_STAGES.length).toBe(stagesJson.length);
  });

  /**
   * Roads whose published chart is longer than the mapped road. Mangart: cols-cyclisme 2491 gives
   * the Mangart road 12.2 km from the junction; every way of it in OpenStreetMap, the ring at the
   * top included, adds up to 11.7 km and the ridden line is 11.0 km. The chart's heights are kept,
   * so the climb is 7.5 % short and a little steeper (docs/REAL_ROADS.md → Mangart).
   */
  const LENGTH_TOLERANCE: Record<string, number> = { 'mangart-log-pod-mangartom': 0.08 };

  it('builds each climb to its published length, gain and hairpin count', () => {
    for (const c of REAL_CLIMBS) {
      const route = getRoute(realClimbRoute(c));
      const climb = route.climbs.find((x) => x.id === c.id)!;
      expect(climb, c.id).toBeTruthy();
      // The road carries the whole published profile, from the foot of section 1 to the summit.
      const foot = Math.round(climb.foot / ROUTE_DS);
      expect(climb.foot, `${c.id} foot`).toBe(route.sectionStart[1]);
      expect(Math.abs((climb.end - climb.foot) / 1000 - c.lengthKm) / c.lengthKm, `${c.id} length`).toBeLessThan(LENGTH_TOLERANCE[c.id] ?? 0.04);
      expect(Math.abs(route.y[foot] - c.startElevation), `${c.id} profile start`).toBeLessThan(8);
      expect(Math.abs(climb.summitElevation - route.y[foot] - c.gain) / c.gain, `${c.id} gain`).toBeLessThan(0.06);
      // The timed climb starts `timedFromKm` up that profile and ends at the same summit.
      const skipped = (c.timedFromKm ?? 0) / c.lengthKm;
      expect(Math.abs(climb.start - climb.foot - skipped * (climb.end - climb.foot)), `${c.id} start line`).toBeLessThan(5);
      expect(climb.length, `${c.id} timed length`).toBe(climb.end - climb.start);
      if (c.hairpinsKnown) {
        // A real road keeps its published signs on the sharpest bends. The plain
        // turn counter also sees the finish-street corners, which are not numbered.
        // Over the whole road: some bends sit below the timed start line.
        const found = route.def.track?.hairpinCount ? findHairpins(route, climb).length : countHairpins(route, climb.foot, climb.end);
        expect(Math.abs(found - c.hairpins), `${c.id} hairpins`).toBeLessThanOrEqual(route.def.track ? 0 : 1);
      }
    }
  });

  it('starts every timed climb directly below the climbing', () => {
    for (const c of REAL_CLIMBS) {
      const route = getRoute(realClimbRoute(c));
      const climb = route.climbs.find((x) => x.id === c.id)!;
      // No flat opening: at least 3 % over the first 500 m from the start line.
      const opening = (route.elevationAt(climb.start + 500) - route.elevationAt(climb.start)) / 500;
      expect(opening, `${c.id} first 500 m`).toBeGreaterThan(0.03);
    }
  });

  it('times Grossglockner from the Ferleiten toll gate', () => {
    // The toll gate is at 1,115-1,145 m, about 12.5 km below Fuscher Törl.
    const glockner = getRoute(realClimbRoute(REAL_CLIMBS.find((c) => c.id === 'grossglockner-fusch')!)).climbs[0];
    expect(glockner.startElevation).toBeGreaterThan(1100);
    expect(glockner.startElevation).toBeLessThan(1180);
    expect(Math.abs(glockner.length - 12_450)).toBeLessThan(150);
  });

  it('builds every stage with its finish inside the loop', () => {
    for (const s of REAL_STAGES) {
      const sr = realStageRoute(s, REAL_CLIMB_MAP);
      const route = getRoute(sr.def);
      const finish = route.sectionStart[sr.finishSection];
      expect(finish / 1000, s.id).toBeGreaterThan(s.totalKm * 0.9);
      expect(finish / 1000, s.id).toBeLessThan(s.totalKm * 1.1);
    }
  });
});
