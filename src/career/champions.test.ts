import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureCareerRoads, RACES, raceById } from './calendar';
import { riderById } from './roster';
import { Career, FIRST_CHAMPIONS } from './season';
import type { Champions } from './types';

const TITLES: [string, keyof Champions][] = [['euro-tt', 'euroTt'], ['euro-road', 'euroRoad'], ['world-tt', 'worldTt'], ['world-road', 'worldRoad']];
/** Any riders who start the France Tour; not a choice of who the champions are. */
const HOLDERS: Required<Champions> = { worldRoad: 'atlas-novarik', worldTt: 'bullion-evrault', euroRoad: 'bullion-evrault', euroTt: 'pearl-rogov' };
const PROFILE = { name: 'You', weightKg: 70, skin: 'light' };

beforeAll(() => ensureCareerRoads());
beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
});
afterEach(() => vi.unstubAllGlobals());

/** A World Tour career about to ride this race, stage counted from 0. */
function before(raceId: string, stageIndex = 0): Career {
  const career = new Career();
  career.create('hive', 'SLO', 3.4, 3.8, 4.3);
  career.state!.active = { raceId, stageIndex, gc: [], sprint: [], kom: [], stageWinners: [] };
  career.state!.champions = { ...HOLDERS };
  return career;
}
/** Who starts in a champion's jersey: rider id to jersey. */
function champions(career: Career): Record<string, string> {
  const field = career.launch(PROFILE)!.field;
  return Object.fromEntries(field.filter((r) => r.colors.kit?.startsWith('champ')).map((r) => [r.body.riderId, r.colors.kit!]));
}

describe('champions', () => {
  it('names only known riders as the first champions', () => {
    for (const id of Object.values(FIRST_CHAMPIONS)) expect(riderById(id), id).toBeTruthy();
    const career = new Career();
    career.create('hive', 'SLO', 3.4, 3.8, 4.3);
    expect(career.state!.champions).toEqual(FIRST_CHAMPIONS);
  });

  it('dresses them by the kind of stage', () => {
    const race = raceById('france-tour')!;
    const trial = race.stages.findIndex((s) => s.segment.includes('tt'));
    expect(trial).toBeGreaterThanOrEqual(0);
    const road = race.stages.findIndex((s) => !s.segment.includes('tt'));
    expect(champions(before('france-tour', road))).toEqual({ 'atlas-novarik': 'champworld', 'bullion-evrault': 'champeuro' });
    expect(champions(before('france-tour', trial))).toEqual({ 'bullion-evrault': 'champworld', 'pearl-rogov': 'champeuro' });
  });

  it('hands each title to the October winner, and keeps it into the next season', () => {
    const career = before('france-tour');
    const state = career.state!;
    state.active = null;
    state.entered = [];
    // The year up to the first championship changes nothing.
    state.done = RACES.filter((r) => r.level !== 'champ').map((r) => r.id);
    expect(state.champions).toEqual(HOLDERS);
    career.simulateAhead();
    const won = Object.fromEntries(TITLES.map(([race, title]) => [title, state.races.find((r) => r.raceId === race)!.winnerId]));
    expect(state.champions).toEqual(won);
    career.acceptOffer(state.offers![0].teamId);
    expect(career.state!.year).toBe(2027);
    expect(career.state!.champions).toEqual(won);
    // Read back from the save, last year's holders do not return.
    const again = new Career();
    again.load();
    expect(again.state!.champions).toEqual(won);
    again.state!.champions = { worldRoad: 'atlas-novarik' };
    again.save();
    again.load();
    expect(again.state!.champions).toEqual({ worldRoad: 'atlas-novarik' });
  });

  it('puts you in the jersey after you win the title yourself', () => {
    const career = before('world-road');
    const row = (riderId: string, time: number) => ({ riderId, name: riderId, teamId: 'hive', country: 'SLO', age: 24, time, sprint: 0, kom: 0, isPlayer: riderId === 'player' });
    career.commit([row('player', 3000), row('hive-vinter', 3010)]);
    expect(career.state!.champions).toEqual({ ...HOLDERS, worldRoad: 'player' });
    career.state!.active = { raceId: 'maple', stageIndex: 0, gc: [], sprint: [], kom: [], stageWinners: [] };
    const launch = career.launch(PROFILE)!;
    expect(launch.playerColors.kit).toBe('champworld');
    expect(launch.field.some((r) => r.colors.kit === 'champworld')).toBe(false);
  });

  it('keeps a title already raced for when an older first-season save is loaded', () => {
    const career = before('maple');
    career.state!.champions = { euroTt: 'grenat-gannotto' };
    career.save();
    const loaded = new Career();
    loaded.load();
    expect(loaded.state!.champions).toEqual({ ...FIRST_CHAMPIONS, euroTt: 'grenat-gannotto' });
  });
});
