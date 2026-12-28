import { describe, expect, it } from 'vitest';
import { climbAhead, climbProgress, distanceAhead, rideBar, type BarClimb } from './rideBar';

const climbs: BarClimb[] = [
  { name: 'Oak Ridge', start: 4300, end: 7800, length: 3500, startElevation: 200, summitElevation: 400 },
  { name: 'Chapel Wall', start: 14000, end: 16800, length: 2800, startElevation: 180, summitElevation: 360 },
  { name: 'Long Meadow', start: 23000, end: 28000, length: 5000, startElevation: 160, summitElevation: 410 },
];
const length = 39000;
/** An even 10 % the whole way. */
const ascentOver = (_s: number, metres: number) => metres * 0.1;

function bar(s: number, direction: 1 | -1, list: BarClimb[] = climbs) {
  return rideBar({ s, length, direction, name: 'Oakwood Hills', lap: 1, climbs: list, ascentOver });
}

describe('ride bar', () => {
  it('counts the next climb forward and fills the lap from the start', () => {
    const atStart = bar(0, 1);
    expect(atStart.title).toBe('Oakwood Hills · Lap 1');
    expect(atStart.frac).toBe(0);
    expect(atStart.detail).toBe('Next climb: Oak Ridge in 4.3 km');

    const closer = bar(2000, 1);
    expect(closer.frac).toBeCloseTo(2000 / length);
    expect(closer.detail).toBe('Next climb: Oak Ridge in 2.3 km');
  });

  it('follows the new direction after turning around', () => {
    // Turned around, the climbs are the reverse sides: here the far side of Long Meadow.
    const back: BarClimb[] = [{ name: 'Long Meadow – Reverse side', start: 31000, end: 28000, length: 3000, startElevation: 250, summitElevation: 410, reverse: true }];
    const turned = bar(2000, -1, back);
    expect(turned.frac).toBeCloseTo((length - 2000) / length);
    expect(turned.detail).toBe('Next climb: Long Meadow – Reverse side in 10.0 km');

    const further = bar(1000, -1, back);
    expect(further.frac).toBeGreaterThan(turned.frac);
    expect(further.detail).toBe('Next climb: Long Meadow – Reverse side in 9.0 km');
    expect(distanceAhead(1000, 23000, length, -1)).toBe(17000);
  });

  it('climbs toward the summit going forward', () => {
    const on = bar(6000, 1);
    expect(on.title).toBe('Oak Ridge');
    expect(on.frac).toBeCloseTo(1700 / 3500);
    expect(on.detail).toBe('1.8 km to summit · 180 m to climb');
  });

  it('climbs a reverse side when riding the lap the other way, and the bar still advances', () => {
    // The far side of Oak Ridge: from its foot at 11 000 m back down the metres to the summit at 7800 m.
    const side: BarClimb = { name: 'Oak Ridge – Reverse side', start: 11000, end: 7800, length: 3200, startElevation: 210, summitElevation: 400, reverse: true };
    const approach = bar(11400, -1, [side]);
    expect(approach.title).toBe('Oak Ridge – Reverse side starts in 400 m');
    expect(approach.frac).toBe(0);
    const on = bar(9000, -1, [side]);
    expect(on.title).toBe('Oak Ridge – Reverse side');
    expect(on.frac).toBeCloseTo(2000 / 3200);
    expect(on.detail).toBe('1.2 km to summit · 120 m to climb');
    expect(bar(8000, -1, [side]).frac).toBeGreaterThan(on.frac);
    // Past the summit, going down the climb's own side, there is no banner.
    expect(bar(7000, -1, [side]).title).toBe('Oakwood Hills · Lap 1');
  });

  it('follows a reverse side across the start line', () => {
    const side: BarClimb = { name: 'Gate Rise – Reverse side', start: 600, end: 38200, length: 1400, startElevation: 150, summitElevation: 220, reverse: true };
    expect(climbAhead([side], 300, length)?.name).toBe('Gate Rise – Reverse side');
    expect(climbAhead([side], 38500, length)?.name).toBe('Gate Rise – Reverse side');
    expect(climbAhead([side], 38100, length)).toBeNull();
    expect(climbProgress(side, 38800, ascentOver, length).kmToSummit).toBeCloseTo(0.6);
  });

  it('measures the lap finish back to the start when there is no climb', () => {
    const flat = (s: number, direction: 1 | -1) => rideBar({
      s, length: 15000, direction, name: 'Mirror Lake', lap: 1, climbs: [], ascentOver,
    });
    expect(flat(1000, 1).detail).toBe('14.0 km to lap finish');
    const back = flat(1000, -1);
    expect(back.detail).toBe('1.0 km to lap finish');
    expect(back.frac).toBeCloseTo(14000 / 15000);
    expect(flat(0, -1).detail).toBe('15.0 km to lap finish');
  });
});

describe('climb banner', () => {
  it('appears 500 m before the foot and goes at the summit', () => {
    expect(climbAhead(climbs, 3700, length)).toBeNull();
    expect(climbAhead(climbs, 3900, length)?.name).toBe('Oak Ridge');
    expect(climbAhead(climbs, 7800, length)?.name).toBe('Oak Ridge');
    expect(climbAhead(climbs, 7801, length)).toBeNull();
  });

  it('counts down to the foot, then to the summit', () => {
    expect(climbProgress(climbs[0], 3900, ascentOver)).toEqual({ frac: 0, startsIn: 400, kmToSummit: 3.5, mToClimb: 350 });
    const on = climbProgress(climbs[0], 6000, ascentOver);
    expect(on.startsIn).toBe(0);
    expect(on.kmToSummit).toBeCloseTo(1.8);
    expect(on.frac).toBeCloseTo(1700 / 3500);
  });

  it('asks for the road left on the climb, the way it is ridden', () => {
    const asked: number[][] = [];
    const spy = (s: number, metres: number, direction: 1 | -1) => (asked.push([s, metres, direction]), 0);
    climbProgress(climbs[0], 3900, spy, length); // Still below the foot: the whole climb.
    climbProgress(climbs[0], 6000, spy, length);
    climbProgress(climbs[0], 7900, spy, length); // Past the summit: nothing left.
    climbProgress({ ...climbs[0], start: 7800, end: 4300 }, 6800, spy);
    climbProgress({ ...climbs[0], start: 600, end: 36100, reverse: true }, 38800, spy, length);
    expect(asked).toEqual([[4300, 3500, 1], [6000, 1800, 1], [7900, 0, 1], [6800, 2500, -1], [-200, 2700, -1]]);
  });

  it('follows a hill climb that runs against the route, a reverse side too', () => {
    const back: BarClimb = { ...climbs[0], start: 7800, end: 4300 };
    const on = climbProgress(back, 6800, ascentOver);
    expect(on.frac).toBeCloseTo(1000 / 3500);
    expect(on.kmToSummit).toBeCloseTo(2.5);
    // A reverse-side hill climb: its finish is unwrapped, past 0.
    const side: BarClimb = { ...climbs[0], start: 900, end: -2600, reverse: true };
    expect(climbProgress(side, -100, ascentOver).kmToSummit).toBeCloseTo(2.5);
  });
});

