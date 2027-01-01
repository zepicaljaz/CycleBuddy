import { describe, expect, it } from 'vitest';
import type { ClimbEffort, RideSample, RideSummary } from '../storage/types';
import { summarizeSamples } from '../game/recorder';
import { powerData } from './metrics';
import { compareClimbs, comparePower, comparedRides, pointText, rideHeadline, rideReport, roadPoints, type RideReportInput } from './rideReport';

const NOW = new Date(2027, 0, 1, 18, 0);
const BROKEN = /\bundefined\b|\bNaN\b|\[object Object\]|\bInfinity\b/;

/** Ten minutes at 150 W on the flat, then twenty at 240 W up an 8 % climb. */
function samples(extra: Partial<RideSample> = {}, scale = 1): RideSample[] {
  let distance = 0;
  let altitude = 500;
  return Array.from({ length: 1800 }, (_, t) => {
    const climbing = t >= 600;
    const speed = climbing ? 4 : 9;
    distance += speed;
    altitude += climbing ? speed * 0.08 : 0;
    return { t, power: (climbing ? 240 : 150) * scale, cadence: 85, heartRate: 0, speed, distance, altitude, grade: climbing ? 0.08 : 0, ...extra };
  });
}

function ride(id: string, daysAgo: number, list = samples()): RideSummary {
  const at = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - daysAgo, 9);
  return { ...summarizeSamples(id, at, list, { mode: 'free', routeId: 'x', routeName: 'X', title: 'X' }) };
}

function climb(id: string, rideId: string, timeSec: number, extra: Partial<ClimbEffort> = {}): ClimbEffort {
  return { id, climbId: 'c1', climbName: 'Col <Test>', rideId, createdAt: NOW.toISOString(), timeSec, avgPower: 240, wkg: 3.3, lengthM: 4800, startDistanceM: 5400, ...extra };
}

function input(extra: Partial<RideReportInput> = {}): RideReportInput {
  const summary = ride('now', 0);
  return { summary, samples: samples(), rides: [summary], climbs: [], efforts: [], power: new Map(), ftp: 220, weightKg: 72, climbPower: null, saved: true, fitness: true, now: NOW, ...extra };
}

describe('the road chart', () => {
  it('cuts the ride by distance and keeps its power, gradient and climb', () => {
    const points = roadPoints(samples(), [climb('a', 'now', 1200)]);
    expect(points).toHaveLength(150);
    expect(points[0].watts).toBeCloseTo(150);
    expect(points[0].climb).toBe('');
    expect(points[140].watts).toBeCloseTo(240);
    expect(points[140].climb).toBe('Col <Test>');
    expect(points[149].km).toBeLessThan(10.2);
  });
  it('has nothing to draw for a rider who never moved or barely started', () => {
    expect(roadPoints(samples().map((s) => ({ ...s, distance: 0 })))).toEqual([]);
    expect(roadPoints(samples().slice(0, 5))).toEqual([]);
  });
  it('reads a point without naming what was not recorded', () => {
    const text = pointText(roadPoints(samples())[140], 220);
    expect(text).toContain('240 W');
    expect(text).toContain('8.0%');
    expect(text).not.toContain('bpm');
  });
});

describe('climbs against your best', () => {
  it('compares with earlier rides and earlier laps, never with itself', () => {
    const first = climb('a', 'now', 1180);
    const second = climb('b', 'now', 1150);
    const saved = [first, second, climb('old', 'before', 1200), climb('moved', 'before', 600, { lengthM: 2000 })];
    expect(compareClimbs([first, second], saved, 'now').map((c) => c.before)).toEqual([1200, 1180]);
    expect(compareClimbs([first], [first], 'now')[0].before).toBeNull();
  });
});

describe('power against your last twelve months', () => {
  it('leaves out this ride, older rides and efforts longer than the ride', () => {
    const now = ride('now', 0);
    const past = comparedRides(now, [now, ride('a', 20), ride('old', 500)], NOW);
    expect(past.map((r) => r.id)).toEqual(['a']);
    const rows = comparePower(powerData(samples(), 220), past, new Map([['a', powerData(samples({}, 0.9), 220)]]));
    expect(rows.map((r) => r.sec)).toEqual([5, 60, 300, 1200]);
    expect(rows[3].watts).toBeCloseTo(240);
    expect(rows[3].before).toBeCloseTo(216);
  });
});

describe('the headline', () => {
  const power = [{ sec: 300, watts: 250, before: 240 }, { sec: 1200, watts: 230, before: 229.8 }];
  it('puts a faster climb first, then the longest beaten power', () => {
    expect(rideHeadline([{ effort: climb('a', 'now', 1179), before: 1200 }], power, 9)).toBe('New best on Col <Test>, 0:21 faster');
    expect(rideHeadline([{ effort: climb('a', 'now', 1250), before: 1200 }], power, 9)).toBe('Your best 5 min in 12 months: 250 W, before 240 W');
  });
  it('stays empty on a first climb or with hardly any rides to compare', () => {
    expect(rideHeadline([{ effort: climb('a', 'now', 1200), before: null }], power, 1)).toBe('');
  });
});

describe('the report', () => {
  it('shows every part of a full ride and escapes names', () => {
    const made = rideReport(input({ climbs: [climb('a', 'now', 1179)], efforts: [climb('old', 'b', 1200)], climbPower: 240 }));
    for (const part of ['Your power on the road', 'Time in zones', 'Best power', 'Climbs', 'Your training', 'Fitness']) expect(made.html).toContain(part);
    expect(made.html).toContain('Col &lt;Test&gt;');
    expect(made.html).not.toMatch(BROKEN);
    expect(made.headline).toContain('0:21 faster');
    expect(made.html).not.toContain('heart rate</dt>');
  });
  it('leaves out power with no power, and training for a practice ride', () => {
    const none = samples({ power: 0, cadence: 0 });
    const summary = ride('now', 0, none);
    const made = rideReport(input({ summary, samples: none, rides: [], saved: false }));
    expect(made.html).not.toMatch(BROKEN);
    expect(made.html).not.toContain('Best power');
    expect(made.html).not.toContain('Your training');
  });
  it('keeps fitness and form for riders with the Fitness tab, the rest for everybody', () => {
    const made = rideReport(input({ fitness: false }));
    expect(made.html).toContain('Load this week');
    expect(made.html).toContain('Best power');
    expect(made.html).not.toContain('<dt>Fitness</dt>');
    expect(made.html).not.toContain('Form tomorrow');
  });
  it('names tomorrow’s form once there are six weeks of riding', () => {
    const summary = ride('now', 0);
    const made = rideReport(input({ summary, rides: [ride('first', 60), ride('mid', 10), summary] }));
    expect(made.html).toContain('Form tomorrow');
  });
  it('marks the twelve-month bests as still being read', () => {
    const summary = ride('now', 0);
    expect(rideReport(input({ summary, rides: [summary, ride('a', 5)], power: null })).html).toContain('…');
  });
});
