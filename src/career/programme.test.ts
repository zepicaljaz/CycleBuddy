// Season programmes: start lists differ from race to race and year to year, and nobody rides everything.
import { beforeAll, describe, expect, it } from 'vitest';
import { ensureCareerRoads, raceById, raceDays, RACES } from './calendar';
import { RIDERS } from './roster';
import { Career, newSeed } from './season';
import { simulateRace } from './simulate';
import { aiField, eligibleMates, squadFor, startMateCount } from './squad';
import { TEAMS } from './teams';

const YEARS = [2027, 2028, 2029, 2030, 2031, 2032];
const races = RACES.filter((race) => race.level !== 'champ');
const field = (id: string, year: number, seed?: number) => aiField(raceById(id)!, null, false, undefined, { year, seed }).map((slot) => slot.rider.id);

describe('season programmes', () => {
  beforeAll(() => ensureCareerRoads());

  it('fills every start list, and nobody starts two races on one day', () => {
    for (const year of YEARS) {
      const booked = new Set<string>();
      for (const race of races) {
        const ids = field(race.id, year);
        expect(new Set(ids).size, `${race.id} ${year}`).toBe(TEAMS.length * (startMateCount(race) + 1));
        for (const id of ids) {
          for (const { month, day } of raceDays(race, year)) {
            const key = `${id} ${month}-${day}`;
            expect(booked.has(key), `${key} ${race.id} ${year}`).toBe(false);
            booked.add(key);
          }
        }
      }
    }
  });

  it('lets nobody ride everything, and everybody ride something', () => {
    for (const year of YEARS) {
      const starts = new Map<string, number>();
      for (const race of races) for (const id of field(race.id, year)) starts.set(id, (starts.get(id) ?? 0) + 1);
      expect(Math.max(...starts.values())).toBeLessThan(races.length * 0.6);
      expect(starts.size).toBeGreaterThan(RIDERS.length * 0.97);
      expect(starts.get('atlas-tpogacnik')).toBeLessThan(22);
    }
  });

  it('starts Pogacnik in the France Tour every year, and at most two grand tours', () => {
    const tours = ['france-tour', 'italy-tour', 'spanish-tour'];
    for (let year = 2027; year < 2067; year++) {
      const ridden = tours.filter((id) => field(id, year).includes('atlas-tpogacnik'));
      expect(ridden[0], `${year}`).toBe('france-tour');
      expect(ridden.length, `${year}`).toBeLessThan(3);
    }
  });

  it('gives every career start lists and results of its own, that stay the same all season', () => {
    const seeds = [11, 12, 13, 14, 15, 16];
    expect(new Set(seeds.map((seed) => field('ardenne-peak', 2027, seed).join())).size).toBe(seeds.length);
    expect(field('ardenne-peak', 2027, 11)).toEqual(field('ardenne-peak', 2027, 11));
    const winners = (seed: number) => races.filter((race) => race.level === 'world').map((race) => simulateRace(race, 2027, 'SLO', seed).overall[0].riderId).join();
    expect(new Set(seeds.map(winners)).size).toBe(seeds.length);
    for (const seed of seeds) expect(field('france-tour', 2027, seed)).toContain('atlas-tpogacnik');
  });

  it('keeps the luck of a career in its save, and a career without one as it was', () => {
    const career = new Career();
    career.create('lottosun', 'SLO', 3.4, 3.8, 4.3);
    expect(career.state!.seed).toBeUndefined();
    expect(squadFor('atlas', raceById('ardenne-peak')!, 8, career.state!).map((rider) => rider.id)).toEqual(field('ardenne-peak', 2027).filter((id) => id.startsWith('atlas-')));
    career.create('lottosun', 'SLO', 3.4, 3.8, 4.3, newSeed());
    const seed = career.state!.seed!;
    expect(Number.isInteger(seed) && seed > 0).toBe(true);
    career.skipNext();
    const race = raceById('opening-classic')!;
    expect(career.state!.races[0].winnerId).toBe(simulateRace(race, 2027, 'SLO', seed).overall[0].riderId);
    expect(JSON.parse(JSON.stringify(career.state)).seed).toBe(seed);
  });

  it('changes the start list from year to year, the same way every time', () => {
    const lists = YEARS.map((year) => field('ardenne-peak', year).join());
    expect(new Set(lists).size).toBe(YEARS.length);
    expect(simulateRace(raceById('italy-tour')!, 2029, 'SLO').overall[0].riderId).toBe(simulateRace(raceById('italy-tour')!, 2029, 'SLO').overall[0].riderId);
  });

  it('leaves room for other winners', () => {
    const winners = (id: string) => new Set(Array.from({ length: 20 }, (_, i) => simulateRace(raceById(id)!, 2027 + i, 'SLO').overall[0].riderId)).size;
    for (const id of ['italy-tour', 'spanish-tour', 'alpine-week', 'basque-week', 'san-mare']) expect(winners(id), id).toBeGreaterThan(2);
  });

  it('offers you only teammates who are free, the planned ones first', () => {
    for (const race of races.slice(0, 12)) {
      const pool = eligibleMates('atlas', race, { year: 2027 });
      expect(squadFor('atlas', race, 7, { year: 2027 })).toEqual(pool.slice(0, 7));
      for (const other of races) {
        if (other === race) continue;
        const days = new Set(raceDays(other, 2027).map((slot) => `${slot.month}-${slot.day}`));
        if (!raceDays(race, 2027).some((slot) => days.has(`${slot.month}-${slot.day}`))) continue;
        const away = new Set(field(other.id, 2027));
        expect(pool.some((rider) => away.has(rider.id)), `${race.id} and ${other.id}`).toBe(false);
      }
    }
  });
});
