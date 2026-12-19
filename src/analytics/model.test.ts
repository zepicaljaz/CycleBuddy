import { describe, expect, it } from 'vitest';
import type { ClimbEffort, RideSummary } from '../storage/types';
import { analyticsHtml, type AnalyticsState } from './view';
import { axisMax, columnChart, curveChart } from './charts';
import {
  careerSegmentsPending,
  completedGoals,
  dayKey,
  delta,
  formatKm,
  formatMoving,
  monthGrid,
  monthlyActivity,
  rideHeadline,
  rideKind,
  rideRows,
  ridesBefore,
  ridesSince,
  groupRowsByWeek,
  segmentCatalog,
  segmentRoutes,
  segmentSeries,
  segmentsByRide,
  sortRideRows,
  totals,
  weeklySeries,
} from './model';
import { getRoute } from '../routes/route';
import { ROUTES } from '../routes/definitions';
import { gradeProfileSvg, powerEvery, riddenElevations, routeElevations, routeProfile, thumbSvg } from './shape';
import type { RideSample } from '../storage/types';

function at(year: number, month: number, day: number, hour = 12): string {
  return new Date(year, month, day, hour).toISOString();
}

function ride(partial: Partial<RideSummary> & Pick<RideSummary, 'id' | 'mode' | 'title' | 'startedAt'>): RideSummary {
  return {
    createdAt: partial.startedAt,
    updatedAt: partial.startedAt,
    routeId: 'alpine',
    routeName: 'Alpe',
    durationSec: 3600,
    movingSec: 3500,
    distanceM: 20000,
    ascentM: 400,
    avgPower: 200,
    maxPower: 400,
    normalizedPower: 220,
    avgCadence: 85,
    avgHeartRate: 140,
    maxHeartRate: 170,
    avgSpeedKmh: 28,
    hasFit: true,
    ...partial,
  };
}

function effort(partial: Partial<ClimbEffort> & Pick<ClimbEffort, 'id' | 'climbId' | 'rideId'>): ClimbEffort {
  return {
    climbName: 'Col',
    routeName: 'Alpe',
    lengthM: 5000,
    createdAt: at(2026, 10, 1),
    timeSec: 1000,
    avgPower: 250,
    wkg: 3.5,
    ...partial,
  };
}

const now = new Date(2026, 10, 16, 18);

describe('ride kinds', () => {
  it('keeps free rides, workouts, hill climbs and career stages apart', () => {
    expect(rideKind(ride({ id: 'a', mode: 'free', title: 'Free ride: Coast', startedAt: at(2026, 10, 1) }))).toBe('free');
    expect(rideKind(ride({ id: 'b', mode: 'train', title: 'Training · Base', startedAt: at(2026, 10, 2) }))).toBe('train');
    expect(rideKind(ride({ id: 'c', mode: 'race', title: 'Hill-climb race: Alpe', startedAt: at(2026, 10, 3) }))).toBe('race');
    expect(rideKind(ride({ id: 'd', mode: 'race', title: 'France Tour · Stage 13', startedAt: at(2026, 10, 4) }))).toBe('career');
  });
});

describe('totals', () => {
  const rides = [
    ride({ id: 'old', mode: 'free', title: 'Free ride: Coast', startedAt: at(2026, 9, 1), distanceM: 10000, ascentM: 100, movingSec: 1000 }),
    ride({ id: 'new', mode: 'train', title: 'Training', startedAt: at(2026, 10, 10), distanceM: 5000, ascentM: 50, movingSec: 400, durationSec: 900 }),
    ride({ id: 'today', mode: 'race', title: 'France Tour · Stage 1', startedAt: at(2026, 10, 16), distanceM: 40000, ascentM: 800, movingSec: 0, durationSec: 5000 }),
  ];

  it('adds distance, climbing and moving time from every ride', () => {
    expect(totals(rides)).toEqual({ sessions: 3, distanceM: 55000, ascentM: 950, movingSec: 6400 });
  });

  it('keeps the last 30 calendar days, including today', () => {
    const recent = ridesSince(rides, now, 30);
    expect(recent.map((item) => item.id)).toEqual(['new', 'today']);
  });

  it('buckets the last 12 months and the current week', () => {
    const months = monthlyActivity(rides, now, 12);
    expect(months).toHaveLength(12);
    expect(months.at(-1)?.key).toBe('2026-11');
    expect(months.at(-1)?.sessions).toBe(2);
    expect(months.find((bucket) => bucket.key === '2026-10')?.sessions).toBe(1);
    const weeks = weeklySeries(rides, now, 12);
    expect(weeks).toHaveLength(12);
    expect(weeks.at(-1)?.sessions).toBe(1);
    const trained = weeks.find((week) => week.key === dayKey(new Date(2026, 10, 9)));
    expect(trained?.sessions).toBe(1);
    expect(trained?.avgPower).toBe(200);
    expect(trained?.distanceM).toBe(5000);
    expect(monthlyActivity(rides, now, 12, 1).at(-1)?.key).toBe('2026-10');
    expect(ridesBefore(rides, now, 30).map((item) => item.id)).toEqual(['old']);
    expect(delta(12, 10).pct).toBeCloseTo(20);
    expect(delta(4, 0).pct).toBeNull();
  });
});

describe('segments and goals', () => {
  const rides = [
    ride({ id: 'free', mode: 'free', title: 'Free ride: Coast', startedAt: at(2026, 10, 1) }),
    ride({
      id: 'ftp',
      mode: 'train',
      title: 'Training · FTP Test · 20-minute FTP test',
      startedAt: at(2026, 10, 2),
      workout: { planId: 'ftp-test', workoutId: 'ftp-20', name: '20-minute FTP test', compliance: 100, ftpEstimate: 240, completed: true },
    }),
    ride({
      id: 'hill',
      mode: 'race',
      title: 'Hill-climb race: Alpe',
      startedAt: at(2026, 10, 3),
      race: { position: 4, field: 80, finishTimeSec: 2400, winnerTimeSec: 2200 },
    }),
    ride({
      id: 'stage',
      mode: 'race',
      title: 'France Tour · Stage 13',
      startedAt: at(2026, 10, 4),
      race: { position: 12, field: 150, finishTimeSec: 9000, winnerTimeSec: 8800 },
    }),
  ];
  const efforts = [
    effort({ id: 'e1', climbId: 'alpe', climbName: 'Alpe', rideId: 'free', timeSec: 1200, avgPower: 200, lengthM: 10000, createdAt: at(2026, 10, 1) }),
    effort({ id: 'e2', climbId: 'alpe', climbName: 'Alpe', rideId: 'hill', timeSec: 1000, avgPower: 300, lengthM: 10000, createdAt: at(2026, 10, 3) }),
  ];

  it('weights segment power by the time spent on each climb', () => {
    const rows = rideRows(rides, [
      effort({ id: 'a', climbId: 'one', rideId: 'free', timeSec: 10, avgPower: 100 }),
      effort({ id: 'b', climbId: 'two', rideId: 'free', timeSec: 30, avgPower: 200 }),
    ]);
    expect(rows.find((row) => row.ride.id === 'free')?.segmentPower).toBe(175);
  });

  it('puts the fastest attempt first in the chart order and the newest first in the table', () => {
    const [series] = segmentSeries(efforts, rides);
    expect(series.climbName).toBe('Alpe');
    expect(series.best.timeSec).toBe(1000);
    expect(series.attempts.map((attempt) => attempt.effort.id)).toEqual(['e1', 'e2']);
    expect(series.rows[0].effort.id).toBe('e2');
    expect(series.rows[0].speedKmh).toBeCloseTo(36);
    expect(series.rows[0].rideTitle).toBe('Hill-climb race: Alpe');
  });

  it('does not rank a time ridden before the start line moved', () => {
    const moved = [
      effort({ id: 'old', climbId: 'alpe', climbName: 'Alpe', rideId: 'free', timeSec: 900, lengthM: 10700, createdAt: at(2026, 10, 1) }),
      effort({ id: 'new', climbId: 'alpe', climbName: 'Alpe', rideId: 'hill', timeSec: 1000, lengthM: 10000, createdAt: at(2026, 10, 3) }),
    ];
    const [series] = segmentSeries(moved, rides);
    expect(series.best.id).toBe('new');
    expect(series.ranked.map((attempt) => attempt.effort.id)).toEqual(['new']);
    expect(series.attempts).toHaveLength(2);
  });

  it('keeps a climb and its reverse side as two segments, listed side by side', () => {
    const sides = [
      effort({ id: 'n1', climbId: 'twin-cols-1', climbName: 'Col du Nord', routeId: 'twin-cols', routeName: 'Twin Cols', rideId: 'free', timeSec: 2400, lengthM: 12000 }),
      effort({ id: 'z1', climbId: 'twin-cols-2', climbName: 'Col du Sud', routeId: 'twin-cols', routeName: 'Twin Cols', rideId: 'free', timeSec: 1500, lengthM: 7000 }),
      effort({ id: 'r1', climbId: 'twin-cols-1-reverse', climbName: 'Col du Nord – Reverse side', routeId: 'twin-cols', routeName: 'Twin Cols', rideId: 'hill', timeSec: 1300, lengthM: 5600 }),
    ];
    const series = segmentSeries(sides, rides);
    expect(series.map((item) => item.climbName)).toEqual(['Col du Nord', 'Col du Nord – Reverse side', 'Col du Sud']);
    expect(series[1].best.timeSec).toBe(1300);
    expect(series[0].best.timeSec).toBe(2400);
    const catalog = segmentCatalog(sides);
    expect(catalog.routes).toHaveLength(1);
    expect(catalog.segments.map((item) => item.climbId)).toEqual(['twin-cols-1', 'twin-cols-1-reverse', 'twin-cols-2']);
  });

  it('sorts missing segment power to the end', () => {
    const sorted = sortRideRows(rideRows(rides, efforts), 'segmentPower', true);
    expect(sorted.at(-1)?.segmentPower).toBeNull();
    expect(sorted[0].ride.id).toBe('hill');
  });

  it('counts finished plans, workouts and races as goals', () => {
    const goals = completedGoals(rides);
    expect(goals.map((goal) => goal.kind)).toEqual(['race', 'race', 'plan', 'workout']);
    expect(goals.find((goal) => goal.kind === 'plan')?.title).toBe('FTP Test');
    expect(goals.find((goal) => goal.id === 'race-stage')?.detail).toBe('Career · P12 of 150');
    expect(completedGoals([ride({ id: 'open', mode: 'train', title: 'Training', startedAt: at(2026, 10, 1), workout: { planId: 'ftp-test', workoutId: 'ftp-20', name: '20-minute FTP test', compliance: null, ftpEstimate: null, completed: false } })])).toEqual([]);
  });

  it('notices when a saved career stage has no climb records yet', () => {
    expect(careerSegmentsPending(rides, efforts)).toBe(true);
    expect(careerSegmentsPending(rides, [...efforts, effort({ id: 'e3', climbId: 'lune', rideId: 'stage' })])).toBe(false);
  });
});

describe('calendar', () => {
  it('starts the month on Monday and keeps a ride on its local day', () => {
    const rides = [ride({ id: 'mon', mode: 'free', title: 'Free ride: Coast', startedAt: at(2026, 10, 16) })];
    const days = monthGrid(2026, 10, rides);
    expect(days[0].date.getDate()).toBe(26);
    expect(days[0].date.getMonth()).toBe(9);
    const ridden = days.find((day) => day.rides.length > 0);
    expect(ridden?.key).toBe('2026-11-16');
    expect(ridden?.inMonth).toBe(true);
  });
});

describe('formatting and charts', () => {
  it('prints headline numbers and a tidy axis', () => {
    expect(formatKm(1234567)).toBe('1,235 km');
    expect(formatKm(12500)).toBe('12.5 km');
    expect(formatMoving(0)).toBe('0s');
    expect(formatMoving(90)).toBe('2m');
    expect(formatMoving(3720)).toBe('1h 02m');
    expect(axisMax(0)).toBe(1);
    expect(axisMax(3)).toBe(5);
    expect(axisMax(120)).toBe(200);
    const cols = columnChart(
      [
        { label: 'A', value: 0, title: 'A' },
        { label: 'B', value: 120, title: 'B\nload 120', text: '120' },
      ],
      'Weekly load',
      'Nothing yet',
      (value) => String(value),
    );
    expect(cols).toContain('data-tip="B&#10;load 120"');
    expect(cols).toContain('height:80.0%');
    expect(columnChart([{ label: 'A', value: 0, title: 'A' }], 'x', 'Nothing yet', String)).toContain('Nothing yet');
    const curve = curveChart(
      [
        { sec: 1, watts: 800, rideId: 'a', at: null },
        { sec: 60, watts: 400, rideId: 'a', at: null },
      ],
      [],
      80,
    );
    expect(curve).toContain('class="chart-guide"');
    expect(curve).toContain('10.00 W/kg');
  });
});


describe('ride traces', () => {
  it('splits power into timed blocks and colours the road by its gradient', () => {
    const samples: RideSample[] = Array.from({ length: 600 }, (_, t) => ({
      t,
      power: [120, 160, 210, 280][Math.floor(t / 180)] ?? 280,
      cadence: 90,
      heartRate: 140,
      speed: 8,
      distance: t * 8,
      altitude: 100 + t * 0.2,
      grade: 0.03,
    }));
    const bins = powerEvery(samples, 250, 180);
    expect(bins.map((bin) => Math.round(bin.avgPower))).toEqual([120, 160, 210, 280]);
    expect(bins.map((bin) => bin.minutes)).toEqual([0, 3, 6, 9]);
    expect(bins[0].zone).toBe('Recovery');
    expect(bins[2].zone).toBe('Tempo');
    expect(powerEvery(samples, 250, 120)).toHaveLength(5);
    expect(riddenElevations(samples).length).toBeGreaterThan(2);
    expect(riddenElevations([])).toEqual([]);
    const climb = gradeProfileSvg([
      { t: 0, power: 200, cadence: 80, heartRate: 140, speed: 5, distance: 0, altitude: 100, grade: 0.09 },
      { t: 20, power: 200, cadence: 80, heartRate: 150, speed: 5, distance: 100, altitude: 109, grade: 0.09 },
    ]);
    const descent = gradeProfileSvg([
      { t: 0, power: 80, cadence: 90, heartRate: 110, speed: 12, distance: 0, altitude: 200, grade: -0.05 },
      { t: 10, power: 80, cadence: 90, heartRate: 110, speed: 12, distance: 100, altitude: 195, grade: -0.05 },
    ]);
    expect(climb).toContain('#e2412e');
    expect(descent).toContain('#4d9de0');
    expect(climb).not.toContain('#3cba78');
  });

  it('draws a route thumbnail from its gradients and lists that route’s segments', () => {
    const elevations = routeElevations({ startElevation: 100, sections: [{ length: 1000, grades: [10], style: { kind: 'straight' } }] });
    expect(elevations[0]).toBe(100);
    expect(elevations.at(-1)).toBeCloseTo(200);
    const catalog = segmentCatalog([
      effort({ id: 'e1', climbId: 'alpe', climbName: 'Alpe', rideId: 'free', routeId: 'riviera', routeName: 'Riviera' }),
      effort({ id: 'e2', climbId: 'crest', climbName: 'Crest', rideId: 'free', routeId: 'alpine', routeName: 'Alpine' }),
    ]);
    expect(catalog.routes.map((route) => route.id).sort()).toEqual(['alpine', 'riviera']);
    expect(catalog.segments.find((segment) => segment.climbId === 'alpe')?.routeId).toBe('riviera');
    expect(catalog.routes.find((route) => route.id === 'riviera')?.difficulty).toBeTruthy();
  });
});

describe('analytics pages', () => {
  const rides = [
    ride({ id: 'free', mode: 'free', title: 'Free ride: Coast', startedAt: at(2026, 10, 16) }),
    ride({ id: 'work', mode: 'train', title: 'Training · Base · Endurance', startedAt: at(2026, 10, 15), workout: { planId: 'base', workoutId: 'e1', name: 'Endurance', compliance: 90, ftpEstimate: null, completed: true } }),
    ride({ id: 'hill', mode: 'race', title: 'Hill-climb race: Alpe', startedAt: at(2026, 10, 14), race: { position: 2, field: 60, finishTimeSec: 1800, winnerTimeSec: 1700 } }),
    ride({ id: 'stage', mode: 'race', title: 'France Tour · Stage 13', startedAt: at(2026, 10, 13), race: { position: 8, field: 140, finishTimeSec: 8000, winnerTimeSec: 7600 } }),
  ];
  const efforts = [effort({ id: 'e1', climbId: 'alpe', climbName: 'Alpe d’Huez', rideId: 'hill', createdAt: at(2026, 10, 14) })];
  const state = (page: AnalyticsState['page']): AnalyticsState => ({
    page,
    sortKey: 'date',
    sortDesc: true,
    kind: 'all',
    year: 2026,
    month: 10,
    day: null,
    segmentId: 'all',
    routeId: '',
    range: '3m',
    volume: 'time',
    now,
  });

  it('builds the dashboard, the ride table, the segment chart and the calendar from the same rides', () => {
    const dashboard = analyticsHtml(rides, efforts, state('dashboard'));
    for (const tab of ['Overview', 'Fitness', 'Power', 'Rides', 'Climbs', 'Calendar']) expect(dashboard).toContain(`>${tab}</button>`);
    expect(dashboard).toContain('Form today');
    expect(dashboard).toContain('This week');
    expect(dashboard).toContain('Weekly load');
    expect(dashboard).toContain('Recent rides');
    expect(dashboard).toContain('Totals');
    // A short history says form reads low. The explanations stay folded until tapped.
    expect(dashboard).toContain('Still learning your fitness');
    expect(dashboard).not.toContain('<details class="an-explain" open>');
    expect(dashboard).toContain('What these numbers mean');
    expect(dashboard).toContain('data-tip=');
    expect(dashboard).toContain('France Tour · Stage 13');

    const fitness = analyticsHtml(rides, efforts, state('fitness'));
    expect(fitness).toContain('Fitness and fatigue');
    expect(fitness).toContain('data-range="6w"');
    expect(fitness).toContain('data-volume="load"');
    expect(fitness).toContain('Week by week');
    expect(fitness).toContain('Aerobic efficiency');

    const power = analyticsHtml(rides, efforts, state('power'));
    expect(power).toContain('Best power');
    expect(power).toContain('Power curve');
    expect(power).toContain('Time in zones');

    const table = analyticsHtml(rides, efforts, state('rides'));
    for (const column of ['Date', 'Name', 'Distance', 'Time', 'Climbing', 'Avg W', 'NP', 'Load']) {
      expect(table).toContain(column);
    }
    expect(table).toContain('Free ride');
    expect(table).toContain('Training');
    expect(table).toContain('Hill climb');
    expect(table).toContain('Career');
    expect(table).toContain('Export backup');
    expect(table).toContain('Power on climbs');
    expect(table).toContain('data-sort-select');
    expect(table).toContain('What these numbers mean');
    // Weeks first, then one opening line per ride with its detail and actions beside it.
    expect(table).toContain('class="rl-week"');
    expect(table).toContain('class="rl-line"');
    expect(table).toContain('data-fit="free"');
    expect(table).toContain('data-del="free"');
    expect(table).not.toContain('ride-table');

    // Routes come first and stay closed until opened.
    const closed = analyticsHtml(rides, efforts, state('segments'));
    expect(closed).toContain('data-route="name:alpe"');
    expect(closed).toContain('aria-expanded="false"');
    expect(closed).not.toContain('Hill-climb race: Alpe');
    const segments = analyticsHtml(rides, efforts, { ...state('segments'), routeId: 'name:alpe', segmentId: 'alpe' });
    expect(segments).toContain('data-route=""');
    // Even a route with one climb lists it, and the climb opens on a click.
    expect(segments).toContain('class="ac-climb-head"');
    expect(segments).toContain('Alpe d’Huez');
    expect(segments).not.toContain('id="route-find"');
    expect(segments).toContain('Speed');
    expect(segments).toContain('W/kg');
    expect(segments).toContain('Hill-climb race: Alpe');

    const calendar = analyticsHtml(rides, efforts, state('calendar'));
    expect(calendar).toContain('Free ride: Coast');
    expect(calendar).toContain('data-day="2026-11-16"');
    expect(calendar).toContain('Result');
  });
});

describe('rides list', () => {
  const list = [
    ride({ id: 'a', mode: 'free', title: 'Free ride: Cypress Coast', startedAt: at(2026, 10, 16) }),
    ride({ id: 'b', mode: 'train', title: 'Training · Base · Endurance', startedAt: at(2026, 10, 15) }),
    ride({ id: 'c', mode: 'race', title: 'Hill-climb race: Passo dello Stelvio', startedAt: at(2026, 10, 14), race: { position: 3, field: 60, finishTimeSec: 3000, winnerTimeSec: 2900 } }),
    ride({ id: 'd', mode: 'race', title: 'France Tour · Stage 13', startedAt: at(2026, 9, 28) }),
  ];
  const state: AnalyticsState = {
    page: 'rides',
    sortKey: 'date',
    sortDesc: true,
    kind: 'all',
    year: 2026,
    month: 10,
    day: null,
    segmentId: 'all',
    routeId: '',
    range: '3m',
    volume: 'time',
    now,
  };

  it('names a ride by its place or session, since the list already shows its kind', () => {
    expect(rideHeadline(list[0])).toBe('Cypress Coast');
    expect(rideHeadline(list[1])).toBe('Base · Endurance');
    expect(rideHeadline(list[2])).toBe('Passo dello Stelvio');
    expect(rideHeadline(list[3])).toBe('France Tour · Stage 13');
    expect(rideHeadline({ mode: 'free', title: 'Free ride:' })).toBe('Free ride:');
  });

  it('groups rides by Monday-to-Sunday week with their totals, the newest week first', () => {
    const weeks = groupRowsByWeek(sortRideRows(rideRows(list, []), 'date', true), now);
    expect(weeks.map((week) => week.label)).toEqual(['This week', 'Last week', expect.stringMatching(/–/)]);
    expect(weeks.map((week) => week.rows.map((row) => row.ride.id))).toEqual([['a'], ['b', 'c'], ['d']]);
    expect(weeks[1].totals.sessions).toBe(2);
    expect(weeks[1].totals.distanceM).toBe(40000);
    expect(weeks[1].load).toBeCloseTo(weeks[1].rows[0].load.tss + weeks[1].rows[1].load.tss);
  });

  it('shows the page in weeks by date and flat under any other sort, and keeps the kind icon and result on each line', () => {
    const byDate = analyticsHtml(list, [], state);
    expect(byDate.match(/class="rl-week"/g)).toHaveLength(3);
    expect(byDate).toContain('This week');
    expect(byDate).toContain('P3 of 60');
    for (const kind of ['free', 'train', 'race']) expect(byDate).toContain(`rl-icon kind-${kind}`);
    expect(byDate).toContain('<svg class="ic"');
    const flat = analyticsHtml(list, [], { ...state, sortKey: 'distance' });
    expect(flat).not.toContain('class="rl-week"');
    expect(flat.match(/class="rl-line"/g)).toHaveLength(4);
    const some = analyticsHtml(list, [], { ...state, kind: 'train' });
    expect(some.match(/class="rl-line"/g)).toHaveLength(1);
    expect(analyticsHtml([list[0]], [], { ...state, kind: 'train' })).toContain('No rides in this view yet.');
  });
});

describe('segment times on a ride', () => {
  const list = [
    ride({ id: 'old', mode: 'free', title: 'Free ride: Coast', startedAt: at(2026, 10, 2) }),
    ride({ id: 'new', mode: 'free', title: 'Free ride: Coast', startedAt: at(2026, 10, 15) }),
    ride({ id: 'flat', mode: 'free', title: 'Free ride: Flat', startedAt: at(2026, 10, 14) }),
  ];
  const efforts = [
    effort({ id: 'n2', rideId: 'new', climbId: 'b', climbName: 'Second climb', createdAt: at(2026, 10, 15, 14), timeSec: 600, lengthM: 2000 }),
    effort({ id: 'n1', rideId: 'new', climbId: 'a', climbName: 'First climb', createdAt: at(2026, 10, 15, 13), timeSec: 1100 }),
    effort({ id: 'o1', rideId: 'old', climbId: 'a', climbName: 'First climb', createdAt: at(2026, 10, 2, 13), timeSec: 1000 }),
    // Ridden over 3 km before the start line moved: listed, never compared.
    effort({ id: 'o2', rideId: 'old', climbId: 'b', climbName: 'Second climb', createdAt: at(2026, 10, 2, 14), timeSec: 500, lengthM: 3000 }),
    effort({ id: 'bad', rideId: 'old', climbId: 'c', climbName: 'Broken', createdAt: at(2026, 10, 2, 15), timeSec: 0 }),
  ];

  it('lists a ride\'s climbs in the order they were ridden, with the best marked and the gap to it', () => {
    const map = segmentsByRide(efforts, list);
    expect(map.get('new')?.map((item) => item.effort.id)).toEqual(['n1', 'n2']);
    const [first, second] = map.get('new')!;
    expect(first).toMatchObject({ best: false, offBestSec: 100 });
    expect(second).toMatchObject({ best: true, offBestSec: null });
    expect(map.get('old')?.[0]).toMatchObject({ best: true, offBestSec: null });
  });

  it('does not compare a time ridden over a different distance, and skips a time that is not one', () => {
    const old = segmentsByRide(efforts, list).get('old')!;
    expect(old.map((item) => item.effort.id)).toEqual(['o1', 'o2']);
    expect(old[1]).toMatchObject({ best: false, offBestSec: null });
  });

  it('has no entry for a ride without timed climbs', () => {
    expect(segmentsByRide(efforts, list).has('flat')).toBe(false);
  });

  it('shows them in the ride detail, under a More details button, or says there are none', () => {
    const state: AnalyticsState = { page: 'rides', sortKey: 'date', sortDesc: true, kind: 'all', year: 2026, month: 10, day: null, segmentId: 'all', routeId: '', range: '3m', volume: 'time', now };
    const html = analyticsHtml(list, efforts, state);
    expect(html).toContain('class="rl-more-text">More details</span>');
    expect(html).toContain('Segment times');
    expect(html).toContain('First climb');
    expect(html).toContain('18:20');
    expect(html).toContain('+1:40');
    expect(html).toContain('rl-seg-pb');
    expect(html).toContain('No named climb was timed on this ride.');
    expect(analyticsHtml(list, [], state).match(/No named climb was timed on this ride\./g)).toHaveLength(3);
  });
});

describe('climbs grouped by route', () => {
  const rides = [ride({ id: 'r1', mode: 'free', title: 'Free ride: Coast', startedAt: at(2026, 10, 10) })];
  const efforts = [
    effort({ id: 'a1', climbId: 'alpe', climbName: 'Alpe', rideId: 'r1', routeId: 'riviera', routeName: 'Riviera', createdAt: at(2026, 10, 1) }),
    effort({ id: 'a2', climbId: 'alpe', climbName: 'Alpe', rideId: 'r1', routeId: 'riviera', routeName: 'Riviera', createdAt: at(2026, 10, 5) }),
    effort({ id: 'c1', climbId: 'crest', climbName: 'Crest', rideId: 'r1', routeId: 'riviera', routeName: 'Riviera', createdAt: at(2026, 10, 3) }),
    effort({ id: 'p1', climbId: 'pass', climbName: 'Pass', rideId: 'r1', routeId: 'alpine', routeName: 'Alpine', createdAt: at(2026, 10, 8) }),
  ];
  const state: AnalyticsState = {
    page: 'segments',
    sortKey: 'date',
    sortDesc: true,
    kind: 'all',
    year: 2026,
    month: 10,
    day: null,
    segmentId: 'all',
    routeId: '',
    range: '3m',
    volume: 'time',
    now,
  };
  // A 4 km road with two timed climbs, one metre of height per 20 m driven.
  const source = {
    length: 4000,
    count: 2000,
    y: Float32Array.from({ length: 2000 }, (_, i) => 100 + i),
    climbs: [
      { id: 'crest', name: 'Crest', start: 2000, end: 3000 },
      { id: 'alpe', name: 'Alpe', start: 200, end: 1200 },
    ],
  };

  it('puts every climb under its route, the route ridden last first', () => {
    const groups = segmentRoutes(efforts, rides);
    expect(groups.map((group) => group.id)).toEqual(['alpine', 'riviera']);
    const riviera = groups[1];
    expect(riviera.climbs.map((series) => series.climbId).sort()).toEqual(['alpe', 'crest']);
    expect(riviera.attempts).toBe(3);
    expect(riviera.lastAt).toBe(at(2026, 10, 5));
  });

  it('reads a route profile: the lap, and each climb with its own heights', () => {
    const profile = routeProfile(source);
    expect(profile.lengthM).toBe(4000);
    expect(profile.elevations).toHaveLength(160);
    expect(profile.elevations[0]).toBe(100);
    expect(profile.elevations.at(-1)).toBeGreaterThan(profile.elevations[0]);
    const alpe = profile.climbs.find((climb) => climb.id === 'alpe');
    expect(alpe?.fromM).toBe(200);
    expect(alpe?.elevations[0]).toBeLessThan(alpe?.elevations.at(-1) ?? 0);
    expect(routeProfile({ ...source, count: 0 }).elevations).toEqual([]);
  });

  it('reads the profile of a built route, climbs at the metres the game times them from', () => {
    const def = ROUTES.find((route) => route.climbs.length >= 2) ?? ROUTES[0];
    const route = getRoute(def);
    const profile = routeProfile(route);
    expect(profile.lengthM).toBeCloseTo(route.length);
    expect(profile.climbs.map((climb) => climb.id)).toEqual(route.climbs.map((climb) => climb.id));
    const first = profile.climbs[0];
    const climb = route.climbs[0];
    expect(first.fromM).toBe(climb.start);
    expect(first.elevations[0]).toBeCloseTo(climb.startElevation, 0);
    expect(first.elevations.at(-1)).toBeCloseTo(climb.summitElevation, 0);
  });

  it('draws small profiles on one metre scale, so relief shows and a flat road stays flat', () => {
    const ys = (svg: string) => [...svg.matchAll(/ L[\d.]+,([\d.]+) L[\d.]+,([\d.]+) L/g)].flatMap((m) => [Number(m[1]), Number(m[2])]);
    const flat = Array.from({ length: 40 }, () => 300);
    const steep = Array.from({ length: 40 }, (_, i) => 300 + i * 30);
    const mild = Array.from({ length: 40 }, (_, i) => 300 + i * 3);
    const top = (values: number[]) => Math.min(...ys(thumbSvg(values, 10000)));
    // Higher on screen is a smaller y: steeper relief reaches higher, on the same scale.
    expect(top(steep)).toBeLessThan(top(mild));
    expect(top(mild)).toBeLessThan(top(flat) + 0.01);
    expect(thumbSvg(steep, 10000)).toContain('fill="#');
    expect(thumbSvg([1], 10000)).toBe('');
    // Climbs are traced when given; the rest is dimmed.
    const marked = thumbSvg(steep, 10000, [{ from: 2000, to: 4000 }]);
    expect(marked).toContain('stroke="#ff7f2a"');
    expect(marked).toContain('fill-opacity="0.28"');
  });

  it('lists routes closed, then opens one with its profile and its climbs in road order', () => {
    const closed = analyticsHtml(rides, efforts, state);
    // Known routes carry the game's own name and difficulty, not the name saved with the effort.
    expect(closed).toContain('Riviera Coast');
    expect(closed).toContain('Alpe du Geant');
    expect(closed).toContain('2 climbs · 3 attempts');
    expect(closed).not.toContain('class="ac-climb-head"');
    const profiles = new Map([['riviera', routeProfile(source)]]);
    const open = analyticsHtml(rides, efforts, { ...state, routeId: 'riviera' }, { ftp: 250, weightKg: 70, samples: new Map(), power: new Map(), profiles });
    // A small profile beside the route (its profile is read) and each of its climbs; no big route profile.
    expect(open.match(/class="ac-thumb"/g)).toHaveLength(3);
    expect(open).not.toContain('ac-profile-route');
    expect(open.indexOf('>Alpe<')).toBeLessThan(open.indexOf('>Crest<'));
    // No climb is open yet: no attempts table.
    expect(open).not.toContain('an-attempts');
    const climb = analyticsHtml(rides, efforts, { ...state, routeId: 'riviera', segmentId: 'crest' }, { ftp: 250, weightKg: 70, samples: new Map(), power: new Map(), profiles });
    expect(climb).toContain('class="ac-profile-climb"');
    expect(climb).toContain('% average');
    expect(climb).toContain('an-attempts');
  });

  it('shows no profile, and no broken numbers, for a route whose road is not known', () => {
    const html = analyticsHtml(rides, efforts, { ...state, routeId: 'name:unknown' });
    expect(html).not.toContain('NaN');
    const real = [effort({ id: 'z', climbId: 'z1', climbName: 'Z', rideId: 'r1', routeId: 'real-road', routeName: 'Real road' }), effort({ id: 'y', climbId: 'z2', climbName: 'Y', rideId: 'r1', routeId: 'real-road', routeName: 'Real road' })];
    const open = analyticsHtml(rides, real, { ...state, routeId: 'real-road' });
    expect(open).toContain('>Z<');
    expect(open).not.toContain('class="ac-thumb"');
  });
});
