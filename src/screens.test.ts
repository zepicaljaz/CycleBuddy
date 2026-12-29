// Every menu screen renders. Screens are HTML strings, so each one is built here with real
// data (a fresh career, sample rides) and checked for the marks of a broken template:
// "undefined", "NaN", "[object Object]", "Infinity", or an empty page.
import { beforeAll, describe, expect, it } from 'vitest';
import { analyticsHtml, type AnalyticsPage, type AnalyticsState } from './analytics/view';
import { Career } from './career/season';
import { ensureCareerRoads, RACES } from './career/calendar';
import { ridersOf } from './career/roster';
import { TEAM_LEVELS, TEAMS } from './career/teams';
import { careerHtml, seasonUpdateHtml } from './career/panel';
import type { CareerTab } from './career/season';
import { homeHtml, HOME_KEYS } from './game/homeView';
import { loadChoice, proRaceHtml } from './game/proRaceView';
import { RACE_LENGTHS } from './game/quickRace';
import { REAL_STAGES } from './routes/real/data';
import { trainingMain } from './site/trainingPage';
import type { ClimbEffort, RideSummary } from './storage/types';
import { HELP_SECTIONS } from './ui/helpContent';

const BROKEN = /\bundefined\b|\bNaN\b|\[object Object\]|\bInfinity\b/;

/** The text and attributes of a screen, with the place a broken value was found. */
function expectClean(html: string, where: string): void {
  expect(html.length, `${where} rendered nothing`).toBeGreaterThan(40);
  const hit = html.match(BROKEN);
  if (hit) {
    const at = hit.index ?? 0;
    expect.fail(`${where} shows "${hit[0]}": …${html.slice(Math.max(0, at - 80), at + 40)}…`);
  }
}

function ride(id: string, mode: RideSummary['mode'], daysAgo: number, extra: Partial<RideSummary> = {}): RideSummary {
  const when = new Date(Date.UTC(2026, 10, 16 - daysAgo, 7, 30)).toISOString();
  return {
    id,
    createdAt: when,
    updatedAt: when,
    startedAt: when,
    mode,
    routeId: 'alpine',
    routeName: 'Alpine Pass',
    title: mode === 'race' ? 'Krvavec' : 'Alpine Pass',
    durationSec: 3600,
    movingSec: 3500,
    distanceM: 28_000,
    ascentM: 640,
    avgPower: 190,
    maxPower: 520,
    normalizedPower: 205,
    avgCadence: 86,
    avgHeartRate: 142,
    maxHeartRate: 171,
    avgSpeedKmh: 28,
    hasFit: false,
    ...extra,
  };
}

const RIDES: RideSummary[] = [
  ride('ride-free-0001', 'free', 1, { laps: 2 }),
  ride('ride-race-0002', 'race', 3, { race: { position: 4, field: 76, finishTimeSec: 3400, winnerTimeSec: 3300 } }),
  ride('ride-train-003', 'train', 9),
  ride('ride-free-0004', 'free', 40),
];
const EFFORTS: ClimbEffort[] = [
  { id: 'eff-1', climbId: 'krvavec', climbName: 'Krvavec', rideId: 'ride-race-0002', createdAt: RIDES[1].startedAt, timeSec: 3400, avgPower: 230, wkg: 3.2, lengthM: 11_600 },
];

function state(page: AnalyticsPage): AnalyticsState {
  return {
    page,
    sortKey: 'date',
    sortDesc: true,
    kind: 'all',
    year: 2026,
    month: 10,
    day: null,
    segmentId: '',
    routeId: '',
    range: '3m',
    volume: 'time',
    now: new Date(Date.UTC(2026, 10, 16, 12)),
  };
}

describe('menu screens render', () => {
  it('home: every mode, the climb of the day and the build stamp', () => {
    const html = homeHtml({ name: 'Test Rider', weightKg: 72, ftp: 230, trainer: 'No trainer yet' }, '<svg></svg>');
    expectClean(html, 'home');
    for (const mode of HOME_KEYS) expect(html).toContain(`data-go="${mode.go}"`);
    expect(HOME_KEYS.map((mode) => mode.title)).toEqual(['Free ride', 'Hill climb race', 'Training plans', 'Career mode']);
    expect(HOME_KEYS.map((mode) => mode.key)).toEqual(['1', '2', '3', '4']);
    expect(html).not.toContain('data-go="pro"');
    expect(html).toMatch(/class="hm-build"[^>]*>v\d+\.\d+\.\d+ · /);
  });

  it('home: a rider with no weight or FTP yet still renders numbers', () => {
    expectClean(homeHtml({ name: '', weightKg: 0, ftp: 0, trainer: '' }, ''), 'home (empty rider)');
  });

  for (const page of ['dashboard', 'fitness', 'power', 'rides', 'segments', 'calendar'] as AnalyticsPage[]) {
    it(`analytics ${page}: with rides and with none`, () => {
      expectClean(analyticsHtml(RIDES, EFFORTS, state(page)), `analytics ${page}`);
      expectClean(analyticsHtml([], [], state(page)), `analytics ${page} (no rides)`);
    });
  }

  it('pro race setup: every stage, and every length of one', { timeout: 60_000 }, () => {
    for (const stage of REAL_STAGES) {
      expectClean(proRaceHtml({ ...loadChoice(), stageId: stage.id }, 3.2), `pro race ${stage.id}`);
    }
    for (const { id: length } of RACE_LENGTHS) {
      expectClean(proRaceHtml({ ...loadChoice(), length }, 3.2), `pro race length ${length}`);
    }
  });

  it('training plans page', () => {
    expectClean(trainingMain(), 'training plans');
  });

  it('trainer setup help', () => {
    expect(HELP_SECTIONS.length).toBeGreaterThan(0);
    for (const section of HELP_SECTIONS) expectClean(section.html, `help ${section.id}`);
  });

  it('credits the map, terrain and land cover data, reachable from the home menu (ATTRIBUTION.md)', () => {
    const credits = HELP_SECTIONS.find((section) => section.id === 'credits');
    expect(credits, 'a Credits section in Help').toBeDefined();
    for (const must of ['OpenStreetMap contributors', 'Open Database License', 'Terrain Tiles', 'Copernicus', 'ESA WorldCover', 'CC BY 4.0', 'IGN', 'CNIG', 'Regione Lombardia', 'SPW', 'State of Victoria']) {
      expect(credits!.html, must).toContain(must);
    }
    expect(homeHtml({ name: 'A', weightKg: 70, ftp: 250, trainer: '' }, '')).toContain('data-go="credits"');
  });
});

describe('career screens render', () => {
  // Stages on the real Free ride loops need their files before they build.
  beforeAll(() => ensureCareerRoads());

  it('team pick, before a career exists: every team by level, the marked one, your country, pace folded away', () => {
    const career = new Career();
    let html = careerHtml(career);
    expectClean(html, 'career pick');
    for (const level of TEAM_LEVELS) expect(html).toContain(`<h4>${level.title}</h4>`);
    expect((html.match(/data-career="draft-team"/g) ?? []).length).toBe(TEAMS.length);
    expect(html).toContain('Start with this team');
    expect(html).toContain('data-career="nation"');
    expect(html).toContain('<details class="pick-pace">');
    career.draftTeam = 'atlas';
    html = careerHtml(career);
    expect(html).toContain('Opens at 2000 points');
    expect(html).toMatch(/data-career="create" data-team="atlas" disabled/);
  });

  it('the season review, and the teams to choose from', () => {
    const career = new Career();
    career.create('lottosun', 'SLO', 3.4, 3.8, 4.3);
    const row = (riderId: string, name: string, time: number, isPlayer = false) => ({
      riderId, name, teamId: 'lottosun', country: 'SLO', age: 24, time, sprint: 0, kom: 0, isPlayer,
    });
    career.state!.active = { raceId: 'opening-classic', stageIndex: 0, gc: [], sprint: [], kom: [], stageWinners: [] };
    career.commit([row('player', 'You', 80, true), row('other', 'A. Rider', 90)]);
    while (career.nextEntered()) career.skipNext();
    career.simulateAhead();
    career.state!.cyb.player = 1123;
    expect(career.tab).toBe('transfer');
    const html = careerHtml(career, 'Test Rider');
    expectClean(html, 'career season review');
    expect(html).toContain('Season 2027 is over');
    expect(html).toContain('New teams that want you');
    expect(html).toContain('877 points short');
    expect(html).toContain('This starts season 2028.');
    expect((html.match(/data-career="transfer-team"/g) ?? []).length).toBe(TEAMS.length);
  });

  it('transfers with the window closed: the button says so', () => {
    const career = new Career();
    career.create('lottosun', 'SLO', 3.4, 3.8, 4.3);
    career.tab = 'transfer';
    const html = careerHtml(career, 'Test Rider');
    expectClean(html, 'career transfers, closed');
    expect(html).toMatch(/data-career="sign"[^>]*disabled>The window is closed/);
  });

  it('every tab of a new career', () => {
    const career = new Career();
    career.create('lottosun', 'SLO', 3.4, 3.8, 4.3);
    const tabs: CareerTab[] = ['hub', 'calendar', 'rankings', 'record', 'team', 'teams', 'transfer'];
    for (const tab of tabs) {
      career.tab = tab;
      expectClean(careerHtml(career, 'Test Rider'), `career ${tab}`);
    }
  });

  it('all teams: every jersey and its stars, and a team page with its riders, titles and flags', () => {
    const career = new Career();
    career.create('lottosun', 'SLO', 3.4, 3.8, 4.3);
    career.tab = 'teams';
    let html = careerHtml(career, 'Test Rider');
    expect(html.match(/class="cw-fig"/g)).toHaveLength(TEAMS.length);
    const order = [...html.matchAll(/data-career="browse" data-team="(\w+)"/g)].map((hit) => hit[1]);
    expect(order.slice(0, 4)).toEqual(['atlas', 'hive', 'bullion', 'crimson']);
    for (const team of TEAMS) {
      career.browseTeam = team.id;
      html = careerHtml(career, 'Test Rider');
      expectClean(html, `career team ${team.id}`);
      expect((html.match(/class="cw-flag"/g) ?? []).length, team.id).toBe(ridersOf(team.id).length);
    }
    career.browseTeam = 'atlas';
    career.riderSort = 'tt';
    html = careerHtml(career, 'Test Rider');
    expect(html).toContain('World Champion');
    expect(html).toContain('data-key="tt" aria-pressed="true"');
  });

  it('every race opens in the calendar with its stages, a choice for a Pro race and its result once it is held', () => {
    const career = new Career();
    career.create('lottosun', 'SLO', 3.4, 3.8, 4.3);
    career.tab = 'calendar';
    const ticked = career.state!.entered;
    for (const race of RACES) {
      career.calendarMonth = race.month;
      career.browseRace = race.id;
      const html = careerHtml(career, 'Test Rider');
      expectClean(html, `career race ${race.id}`);
      expect((html.match(new RegExp(`data-stage="${race.id}:`, 'g')) ?? []).length, race.id).toBe(race.stages.length);
      expect((html.match(/aria-expanded="true"/g) ?? []).length, race.id).toBe(1);
      expect(html.includes('data-career="pro-ride"'), race.id).toBe(race.level === 'pro');
      // Favourites for every race still to come, ticked or not.
      for (const entered of [[], [race.id]]) {
        career.state!.entered = entered;
        const favs = careerHtml(career, 'Test Rider').match(/<p class="cw-favs">(.*?)<\/p>/)?.[1] ?? '';
        expect((favs.match(/<span>/g) ?? []).length, `${race.id} ${entered.length}`).toBe(6);
      }
    }
    career.state!.entered = ticked;
    career.skipNext();
    career.tab = 'calendar';
    career.calendarMonth = 1;
    career.browseRace = 'opening-classic';
    const html = careerHtml(career, 'Test Rider');
    expectClean(html, 'career race, held');
    expect(html).toContain(' won.');
    career.browseRace = null;
    expect(careerHtml(career, 'Test Rider')).not.toContain('stage-profile');
  });

  it('the season page mid-season: next race, points meter, season strip, a stage race in progress', () => {
    const career = new Career();
    career.create('lottosun', 'SLO', 3.4, 3.8, 4.3);
    const row = (riderId: string, name: string, time: number, isPlayer = false) => ({
      riderId, name, teamId: 'lottosun', country: 'SLO', age: 24, time, sprint: 0, kom: 0, isPlayer,
    });
    career.state!.active = { raceId: 'opening-classic', stageIndex: 0, gc: [], sprint: [], kom: [], stageWinners: [] };
    career.commit([row('other', 'A. Rider', 90), row('player', 'You', 100, true)]);
    career.state!.cyb = { player: 120 };
    career.tab = 'hub';
    let html = careerHtml(career, 'Test Rider');
    expectClean(html, 'career season page');
    expect(html).toContain('Next race');
    expect(html).toContain('role="meter"');
    expect(html).toContain('<strong>380 more</strong> opens 6 teams');
    expect(html).toContain('Opening Classic, 24 January: you were 2nd');
    expect(html).not.toContain('menu-card');

    const stageRace = career.state!.entered.map((id) => RACES.find((race) => race.id === id)!).find((race) => race.stages.length > 1)!;
    const gcRow = (riderId: string, name: string, value: number) => ({ riderId, name, teamId: 'lottosun', country: 'SLO', age: 24, value });
    career.state!.active = {
      raceId: stageRace.id, stageIndex: 1, sprint: [], kom: [], stageWinners: [],
      gc: [gcRow('other', 'A. Rider', 3600), gcRow('player', 'You', 3642)],
    };
    html = careerHtml(career, 'Test Rider');
    expectClean(html, 'career season page, stage race');
    expect(html).toContain('Continue the race');
    expect(html).toContain('2nd overall, 0:42 behind');
  });

  it('the season page when nothing is ticked', () => {
    const career = new Career();
    career.create('lottosun', 'SLO', 3.4, 3.8, 4.3);
    for (const id of [...career.state!.entered]) career.setEnter(id, false);
    const html = careerHtml(career, 'Test Rider');
    expectClean(html, 'career season page, empty');
    expect(html).toContain('Open the calendar');
  });

  it('the calendar: a row a month, your races ticked, your place', () => {
    const career = new Career();
    career.create('lottosun', 'SLO', 3.4, 3.8, 4.3);
    const row = (riderId: string, name: string, time: number, isPlayer = false) => ({
      riderId, name, teamId: 'lottosun', country: 'SLO', age: 24, time, sprint: 0, kom: 0, isPlayer,
    });
    career.state!.active = { raceId: 'opening-classic', stageIndex: 0, gc: [], sprint: [], kom: [], stageWinners: [] };
    career.commit([row('other', 'A. Rider', 90), row('player', 'You', 100, true)]);
    const off = career.state!.entered.find((id) => id !== career.nextEntered()?.id && RACES.find((race) => race.id === id)?.month === 2)!;
    career.setEnter(off, false);
    career.tab = 'calendar';
    career.calendarMonth = 2;
    const html = careerHtml(career, 'Test Rider');
    expectClean(html, 'career calendar');
    expect((html.match(/class="cw-mrow/g) ?? []).length).toBe(10);
    expect(html).toContain(`data-race="${career.nextEntered()!.id}" aria-label="Ride ${RACES.find((race) => race.id === career.nextEntered()!.id)!.name}" checked`);
    expect(html).not.toMatch(new RegExp(`data-race="${off}" aria-label="[^"]*" checked`));
    career.calendarMonth = 1;
    const january = careerHtml(career, 'Test Rider');
    expect(january).toContain('<b>2nd</b>');
    expect(january).toContain('Won by A. Rider');
  });

  it('standings and record mid-season: where you are, your row, your totals', () => {
    const career = new Career();
    career.create('lottosun', 'SLO', 3.4, 3.8, 4.3);
    const row = (riderId: string, name: string, time: number, isPlayer = false) => ({
      riderId, name, teamId: 'lottosun', country: 'SLO', age: 24, time, sprint: 0, kom: 0, isPlayer,
    });
    career.state!.active = { raceId: 'opening-classic', stageIndex: 0, gc: [], sprint: [], kom: [], stageWinners: [] };
    career.commit([row('other', 'A. Rider', 90), row('player', 'You', 100, true)]);
    career.simulateAhead();
    career.tab = 'rankings';
    for (const table of ['riders', 'teams', 'wins'] as const) {
      career.rankTable = table;
      const html = careerHtml(career, 'Test Rider');
      expectClean(html, `career standings ${table}`);
      expect(html, table).toContain('<tr class="me');
    }
    career.rankTable = 'riders';
    expect(careerHtml(career, 'Test Rider')).toContain('Test Rider');
    career.tab = 'record';
    const record = careerHtml(career, 'Test Rider');
    expectClean(record, 'career record');
    expect(record).toContain('class="record-totals"');
    expect(record).toContain('Opening Classic');
  });

  it('the race brief: stats, pace, teammates table, team orders, start', () => {
    const career = new Career();
    career.create('lottosun', 'SLO', 3.4, 3.8, 4.3);
    career.openBrief();
    expect(career.tab).toBe('brief');
    const html = careerHtml(career, 'Test Rider');
    expectClean(html, 'career brief');
    expect(html).toContain('class="brief-stats"');
    expect(html).toContain('data-career="diff-flat"');
    expect(html).toContain('Team orders');
    expect(html).toContain('data-career="start"');
    expect((html.match(/data-career="tactic"/g) ?? []).length).toBe(3);
  });

  it('the brief says what the race pays, and the gap in a stage race', () => {
    const career = new Career();
    career.create('lottosun', 'SLO', 3.4, 3.8, 4.3);
    const stageRace = career.state!.entered.map((id) => RACES.find((race) => race.id === id)!).find((race) => race.stages.length > 1)!;
    const gcRow = (riderId: string, name: string, value: number) => ({ riderId, name, teamId: 'lottosun', country: 'SLO', age: 24, value });
    career.state!.active = {
      raceId: stageRace.id, stageIndex: 2, sprint: [], kom: [], stageWinners: [],
      gc: [gcRow('other', 'A. Rider', 3600), gcRow('player', 'You', 3605)],
      squad: [],
    };
    career.tab = 'brief';
    const html = careerHtml(career, 'Test Rider');
    expectClean(html, 'career brief, stage race');
    expect(html).toContain('class="brief-stake"');
    expect(html).toContain('Win the race <b>420</b>');
    expect(html).toContain('2nd overall, 0:05 behind');
    expect(html).toContain('opens 6 teams');
  });

  it('the brief from stage 2: your squad with place and gap, you and teammates marked in the standings', () => {
    const career = new Career();
    career.create('lottosun', 'SLO', 3.4, 3.8, 4.3);
    const stageRace = career.state!.entered.map((id) => RACES.find((race) => race.id === id)!).find((race) => race.stages.length > 1)!;
    const mate = ridersOf('lottosun')[0];
    const gcRow = (riderId: string, name: string, teamId: string, value: number) => ({ riderId, name, teamId, country: 'SLO', age: 24, value });
    const gc = [gcRow('a', 'A. Leader', 'atlas', 3600)];
    for (let i = 0; i < 10; i++) gc.push(gcRow(`f${i}`, `F. Rider${i}`, 'atlas', 3610 + i));
    gc.push(gcRow('player', 'You', 'lottosun', 3700), gcRow(mate.id, 'M. Mate', 'lottosun', 3783));
    career.state!.active = { raceId: stageRace.id, stageIndex: 1, sprint: [], kom: [], stageWinners: [], gc, squad: [mate.id] };
    career.tab = 'brief';
    const html = careerHtml(career, 'Test Rider');
    expectClean(html, 'career brief, squad standing');
    expect(html).toContain('class="squad-gc"><b>12th</b> +1:40');
    expect(html).toContain('<b>13th</b> +3:03');
    expect(html).toMatch(/<tr class="me"><td class="pos">12<\/td>/);
    expect(html).toMatch(/<tr class="teammate"><td class="pos">13<\/td>/);
    expect(html).toContain('<tr class="gap"');
  });

  it('standings show the top twelve and the riders around you', () => {
    const career = new Career();
    career.create('lottosun', 'SLO', 3.4, 3.8, 4.3);
    career.state!.cyb = { player: 10 };
    ridersOf('atlas').forEach((rider, i) => { career.state!.cyb[rider.id] = 50 + i; });
    career.tab = 'rankings';
    const html = careerHtml(career, 'Test Rider');
    expectClean(html, 'standings, around you');
    // Twelve, then the two in front of you and you: nobody is behind.
    expect((html.match(/<tr class="/g) ?? []).length).toBe(15);
    expect((html.match(/cw-gap/g) ?? []).length).toBe(1);
  });

  it('the season line on the race results', () => {
    const update = { gained: 27, points: 117, rankBefore: 41, rankAfter: 18, next: { at: 500, opens: 6, label: '6 more teams', left: 383 }, from: 0.03, to: 0.04 };
    const html = seasonUpdateHtml(update, 'Next race: Harbour Race, 28 February');
    expectClean(html, 'season update');
    expect(html).toContain('+27');
    expect(html).toContain('<b>41</b> → <b>18</b>');
    expect(html).toContain('683 more</strong> opens 6 teams');
    const first = seasonUpdateHtml({ ...update, rankBefore: null, next: null });
    expectClean(first, 'season update, first points');
    expect(first).toContain('18th in the standings');
  });
});
