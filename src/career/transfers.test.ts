// Joining teams: which are open, the window from August to the last race, the end of the season, and saves from before
// Career was World Tour only.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureCareerRoads, FIRST_YEAR } from './calendar';
import { Career, FIRST_CHAMPIONS } from './season';

const KEY = 'cyclebuddy-career';
let kept: Map<string, string>;
beforeAll(() => ensureCareerRoads());
beforeEach(() => {
  kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
});
afterEach(() => vi.unstubAllGlobals());

function fresh(): Career {
  const career = new Career();
  career.create('lottosun', 'SLO', 3.4, 3.8, 4.3);
  return career;
}
const toAugust = (career: Career) => { while (career.nextEntered()!.month < 8) career.skipNext(); };
const toTheEnd = (career: Career) => { while (career.nextEntered()) career.skipNext(); career.simulateAhead(); };

describe('joining a team', () => {
  it('starts a career only with an open team', () => {
    const career = new Career();
    career.create('atlas', 'SLO', 3.4, 3.8, 4.3);
    expect(career.state).toBeNull();
    career.create('pinkedu', 'SLO', 3.4, 3.8, 4.3);
    expect(career.state).toMatchObject({ teamId: 'pinkedu', year: FIRST_YEAR });
  });

  it('changes teams from August to the last race, with the points, and not before', () => {
    const career = fresh();
    career.state!.cyb.player = 900;
    expect(career.signTeam('cobalt')).toBe(false);
    toAugust(career);
    expect(career.signTeam('crimson')).toBe(false);
    expect(career.signTeam('cobalt')).toBe(true);
    expect(career.state).toMatchObject({ teamId: 'cobalt', year: FIRST_YEAR });
    expect(career.state!.cyb.player).toBe(900);
    expect(career.tab).toBe('team');
    // Still open in October, for the last race.
    while (career.nextEntered()!.id !== 'world-road') career.skipNext();
    expect(career.signTeam('pearl')).toBe(true);
    expect(career.state).toMatchObject({ teamId: 'pearl', year: FIRST_YEAR });
  });

  it('waits for your choice after the last race, then starts the next season', () => {
    const career = fresh();
    toTheEnd(career);
    expect(career.state!.seasonOver).toBe(true);
    career.state!.cyb.player = 1900;
    expect(career.signTeam('hive')).toBe(false);
    expect(career.signTeam('crimson')).toBe(true);
    expect(career.state).toMatchObject({ teamId: 'crimson', year: FIRST_YEAR + 1, bestPoints: 1900, cyb: {}, done: [] });
    expect(career.state!.seasonOver).toBeFalsy();
    // The mark holds in a later season with few points.
    toAugust(career);
    expect(career.signTeam('movara')).toBe(true);
  });
});

describe('a save from before World Tour only', () => {
  /** A Pro rider in the middle of 2026, as the older build saved it. */
  const old = () => ({
    version: 1, year: 2026, teamId: 'oakfuel', nation: 'ITA', flatWkg: 3.2, hillWkg: 3.6, mountainWkg: 4, ttWkg: 4.6, tactic: 'control',
    entered: ['north-week'], seenRaces: ['north-week'], declined: [], done: ['opening-classic'], skipped: [], active: null,
    cyb: { player: 300, 'atlas-novarik': 900 }, cont: { player: 800 }, teamPoints: { atlas: 900 }, wins: {}, offers: [],
    races: [{ raceId: 'opening-classic', year: 2026, name: 'Opening Classic', winnerId: 'player', winnerName: 'You', winnerTeam: 'Oak', playerPlace: 1 }],
    palmares: [{ year: 2026, raceId: 'opening-classic', name: 'Opening Classic', place: 1, kind: 'one-day' }], history: [], stageNotes: [], champions: { worldRoad: 'atlas-novarik', euroTt: 'player' },
  });

  it('moves to a new season, keeps the results, and asks for a team', () => {
    kept.set(KEY, JSON.stringify(old()));
    const career = new Career();
    career.load();
    const state = career.state!;
    expect(state).toMatchObject({ year: 2027, mustPick: true, bestPoints: 900, nation: 'ITA', flatWkg: 3.2, cyb: {}, done: [], champions: { ...FIRST_CHAMPIONS, euroTt: 'player' } });
    expect(state.palmares).toHaveLength(1);
    expect(career.tab).toBe('pick');
    expect(career.draftNation).toBe('ITA');
    // 300 and 0.75 of 800: the 500 mark is open, the last is not.
    career.create('atlas', 'ITA', 3.4, 3.8, 4.3);
    expect(state.mustPick).toBe(true);
    career.create('cobalt', 'ITA', 3.4, 3.8, 4.3);
    expect(career.state).toMatchObject({ teamId: 'cobalt', mustPick: false, flatWkg: 3.2 });
  });

  it('is only moved once', () => {
    kept.set(KEY, JSON.stringify({ ...old(), teamId: 'hive' }));
    const career = new Career();
    career.load();
    expect(career.state).toMatchObject({ year: 2027, teamId: 'hive' });
    expect(career.state!.mustPick).toBeFalsy();
    career.state!.cyb.player = 55;
    career.save();
    career.load();
    expect(career.state).toMatchObject({ year: 2027, cyb: { player: 55 } });
  });
});
