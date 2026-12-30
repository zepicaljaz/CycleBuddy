import { beforeAll, describe, expect, it } from 'vitest';
import { ensureCareerRoads, RACES, raceById } from './calendar';
import { cybPoints } from './classify';
import { careerDay, careerTotals, pointsRanking, proRaceBefore, racePayout, rankIn, ranking, seasonProgress, standingIn, teamProgress, transferWindow, windowDates, winRanking } from './progress';
import { Career } from './season';

function fresh(teamId = 'lottosun'): Career {
  const career = new Career();
  career.create(teamId, 'SLO', 3.4, 3.8, 4.3);
  return career;
}

function rideOpeningClassic(career: Career, playerTime: number): void {
  career.state!.active = { raceId: 'opening-classic', stageIndex: 0, gc: [], sprint: [], kom: [], stageWinners: [] };
  const row = (riderId: string, name: string, time: number, isPlayer = false) => ({
    riderId, name, teamId: 'lottosun', country: 'SLO', age: 24, time, sprint: 0, kom: 0, isPlayer,
  });
  career.commit([row('other', 'A. Rider', 90), row('player', 'You', playerTime, true)]);
}

// Simulating a skipped race measures its stage, which rides a real loop.
beforeAll(() => ensureCareerRoads());

describe('points that open teams', () => {
  it('starts at zero, with 500 next', () => {
    const progress = teamProgress(fresh().state!);
    expect(progress).toMatchObject({ points: 0, best: 0, scale: 2000 });
    expect(progress.steps.map((step) => [step.at, step.opens, step.label])).toEqual([[500, 6, '6 more teams'], [1000, 5, '5 more teams'], [2000, 3, 'all 22 teams']]);
    expect(progress.next).toMatchObject({ at: 500, left: 500, opens: 6 });
  });

  it('counts down to the next mark, and has nothing left past the last', () => {
    const state = fresh().state!;
    state.cyb.player = 623;
    expect(teamProgress(state).next).toMatchObject({ at: 1000, left: 377 });
    state.cyb.player = 2000;
    expect(teamProgress(state).next).toBeNull();
  });

  it('keeps a mark from an earlier season', () => {
    const state = fresh().state!;
    state.bestPoints = 900;
    state.cyb.player = 100;
    expect(teamProgress(state)).toMatchObject({ points: 100, best: 900 });
    expect(teamProgress(state).next).toMatchObject({ at: 1000, left: 900 });
  });
});

describe('race payout', () => {
  it('pays a World Tour win in full and a Pro win at 0.45', () => {
    expect(racePayout(raceById('opening-classic')!)).toEqual({ win: 200, stageWin: 0, tenth: 25 });
    expect(racePayout(raceById('walloon-cup')!)).toEqual({ win: 90, stageWin: 0, tenth: 11 });
  });

  it('pays a stage win in a stage race', () => {
    const race = RACES.find((item) => item.stages.length > 1 && item.level === 'world')!;
    expect(racePayout(race).stageWin).toBe(cybPoints(race, 'stage', 1));
  });
});

describe('the day in the season', () => {
  it('opens the transfer window from August to the last race and after the season, and not before', () => {
    const career = fresh();
    const state = career.state!;
    expect(transferWindow(state)).toBeNull();
    while (career.nextEntered()!.month < 8) career.skipNext();
    expect(careerDay(state).month).toBe(8);
    expect(transferWindow(state)).toBe('summer');
    while (career.nextEntered()!.id !== 'world-road') career.skipNext();
    expect(transferWindow(state)).toBe('summer');
    expect(windowDates(state.year)).toBe('1 August to 11 October');
    while (career.nextEntered()) career.skipNext();
    career.simulateAhead();
    expect(state.seasonOver).toBe(true);
    expect(transferWindow(state)).toBe('season');
  });

  it('points at the Pro race that comes before your next race', () => {
    const career = fresh();
    expect(proRaceBefore(career.state!)).toBeUndefined();
    while (!proRaceBefore(career.state!)) career.skipNext();
    const race = proRaceBefore(career.state!)!;
    expect(race.level).toBe('pro');
    expect(RACES.indexOf(race)).toBeLessThan(RACES.indexOf(career.nextEntered()!));
    career.leaveToSquad(race.id);
    expect(career.state!.done).toContain(race.id);
    expect(career.state!.cyb.player ?? 0).toBe(0);
  });
});

describe('season progress', () => {
  it('lists the ticked races of a new season, the first one next', () => {
    const career = fresh();
    const season = seasonProgress(career.state!);
    const all = season.months.flatMap((month) => month.races);
    expect(season.ridden).toBe(0);
    expect(season.total).toBe(career.state!.entered.length);
    expect(all).toHaveLength(RACES.length);
    expect(all.filter((race) => race.status === 'next')).toHaveLength(1);
    expect(all.find((race) => race.status === 'next')?.id).toBe(career.nextEntered()?.id);
    expect(season.current).toBe(all.find((race) => race.status === 'next')?.month);
    expect(season.best).toBeNull();
  });

  it('marks a ridden race with the place, and moves next on', () => {
    const career = fresh();
    rideOpeningClassic(career, 100);
    const season = seasonProgress(career.state!);
    const all = season.months.flatMap((month) => month.races);
    expect(all.find((race) => race.id === 'opening-classic')).toMatchObject({ status: 'ridden', place: 2 });
    expect(season).toMatchObject({ ridden: 1, podiums: 1, topTen: 1, wins: 0, best: { place: 2, race: 'Opening Classic' } });
    expect(all.find((race) => race.status === 'next')?.id).toBe(career.nextEntered()?.id);
  });

  it('shows a skipped race, and leaves it out of the count', () => {
    const career = fresh();
    const before = seasonProgress(career.state!).total;
    const id = career.nextEntered()!.id;
    career.skipNext();
    const season = seasonProgress(career.state!);
    expect(season.months.flatMap((month) => month.races).find((race) => race.id === id)?.status).toBe('skipped');
    expect(season.total).toBe(before - 1);
  });

  it('marks a race you left out as raced without you', () => {
    const career = fresh();
    const all = seasonProgress(career.state!).months.flatMap((month) => month.races);
    expect(all.find((race) => race.id === 'walloon-cup')).toMatchObject({ status: 'off', pro: true });
  });
});

describe('season update after a stage', () => {
  it('reports the points a ridden race added and the ranking it scores in', () => {
    const career = fresh();
    career.state!.cyb = { player: 40, rival: 100, back: 10 };
    career.state!.active = { raceId: 'opening-classic', stageIndex: 0, gc: [], sprint: [], kom: [], stageWinners: [] };
    const row = (riderId: string, name: string, time: number, isPlayer = false) => ({
      riderId, name, teamId: 'lottosun', country: 'SLO', age: 24, time, sprint: 0, kom: 0, isPlayer,
    });
    const result = career.commit([row('player', 'You', 90, true), row('other', 'A. Rider', 100)]);
    const race = RACES.find((item) => item.id === 'opening-classic')!;
    expect(result.season).not.toBeNull();
    expect(result.season!.rankBefore).toBe(2);
    expect(result.season!.points).toBe(40 + racePayout(race).win);
    expect(result.season!.gained).toBe(racePayout(race).win);
    expect(result.season!.to).toBeGreaterThan(result.season!.from);
  });

  it('has no update for a stage that was not counted', () => {
    const career = fresh();
    career.state!.active = { raceId: 'opening-classic', stageIndex: 0, gc: [], sprint: [], kom: [], stageWinners: [] };
    expect(career.commit([]).season).toBeNull();
  });

  it('ranks nobody without points', () => {
    expect(rankIn({})).toBeNull();
    expect(rankIn({ player: 5, a: 9, b: 5, c: 1 })).toBe(2);
  });
});

describe('standings', () => {
  const map: Record<string, number> = { player: 30 };
  for (let i = 0; i < 14; i++) map[`r${i}`] = 100 - i * 5;

  it('says your place, how many are ranked, and the gap to 10th', () => {
    const mine = standingIn(map);
    expect(mine).toMatchObject({ place: 15, of: 15, points: 30 });
    expect(mine.toTen).toBe(map.r9 - 30);
    expect(mine.toNext).toBe(map.r13 - 30);
  });

  it('is not ranked without points, and leads with the most', () => {
    expect(standingIn({ a: 4 }).place).toBeNull();
    expect(standingIn({ player: 9, a: 4 })).toMatchObject({ place: 1, toNext: null, toTen: null });
  });

  it('lists you without points too, last and without a place', () => {
    const list = ranking({ a: 10, b: 5 }, ['player']);
    expect(list.map((row) => [row.id, row.place])).toEqual([['a', 1], ['b', 2], ['player', null]]);
  });

  it('lists nobody, you included, until the first points and wins of the season', () => {
    const state = fresh().state!;
    expect(pointsRanking(state)).toEqual([]);
    expect(winRanking(state)).toEqual([]);
    state.cyb = { a: 10 };
    expect(pointsRanking(state).map((row) => row.id)).toEqual(['a', 'player']);
  });

  it('gives tied riders the same place', () => {
    expect(ranking({ a: 10, b: 10, c: 5 }).map((row) => row.place)).toEqual([1, 1, 3]);
  });

  it('counts race and stage wins together, and always lists you', () => {
    const state = fresh().state!;
    state.wins = { a: 2, b: 1 };
    state.stageWins = { b: 3 };
    expect(winRanking(state)).toMatchObject([
      { id: 'b', place: 1, races: 1, stages: 3, value: 4 },
      { id: 'a', place: 2, races: 2, stages: 0, value: 2 },
      { id: 'player', place: null, value: 0 },
    ]);
  });
});

describe('career totals', () => {
  it('counts wins, podiums, top 10s, stages and seasons', () => {
    const career = fresh();
    rideOpeningClassic(career, 80);
    const state = career.state!;
    state.palmares.push({ year: state.year - 1, raceId: 'x', name: 'Old Race', place: 3, kind: 'one-day' });
    const totals = careerTotals(state);
    expect(totals).toMatchObject({ raceWins: 1, podiums: 2, topTen: 2, stages: 1, seasons: 2, stageWins: 0 });
  });
});
