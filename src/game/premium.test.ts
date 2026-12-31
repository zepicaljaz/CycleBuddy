import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { analyticsHtml } from '../analytics/view';
import { ensureCareerRoads, FIRST_YEAR, RACES } from '../career/calendar';
import { careerHtml } from '../career/panel';
import { Career } from '../career/season';
import { FREE_BIKES, FREE_GLASSES, FREE_HELMETS, FREE_KITS, FREE_RACES } from '../site/offer';
import { DEFAULT_COLORS } from '../world/riders';
import { offerHtml } from '../ui/premium';
import { FIRST_GLASSES, GLASSES } from '../world/glasses';
import { FIRST_HELMET, HELMETS } from '../world/helmets';
import { garageHtml, keptParts, leavingParts, lockedParts } from './garageView';
import { rowsHtml, type PickRow } from './roadPicker';
import * as premium from './premium';

const { analyticsOpen, brandOpen, glassesOpen, helmetOpen, isLocalHost, kitOpen, LOCKS_LIVE, monthOpen, planOpen, premiumFor, raceOpen, roadOpen, setPlayAs } = premium;

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
});
const asFree = () => {
  vi.stubGlobal('location', { hostname: 'localhost' });
  setPlayAs('free');
};
afterEach(() => {
  setPlayAs('premium');
  vi.stubGlobal('location', { hostname: 'localhost' });
});
beforeAll(() => ensureCareerRoads());

describe('who has Premium', () => {
  it('leaves the live site open to everyone while the locks are off', () => {
    expect(LOCKS_LIVE).toBe(false);
    vi.stubGlobal('location', { hostname: 'cyclebuddy.example' });
    setPlayAs('free');
    expect(premium.canSwitchPlan()).toBe(false);
    expect(premium.hasPremium()).toBe(true);
    expect(roadOpen('vrsic')).toBe(true);
  });
  it('goes by the account once the locks are on, and by the switch on localhost', () => {
    expect(premiumFor({ local: false, playing: 'premium', live: true, account: false })).toBe(false);
    expect(premiumFor({ local: false, playing: 'free', live: true, account: true })).toBe(true);
    expect(premiumFor({ local: true, playing: 'free', live: false, account: true })).toBe(false);
    expect(isLocalHost('localhost')).toBe(true);
    expect(isLocalHost('localhost.example.com')).toBe(false);
  });
});

describe('what a free rider can ride', () => {
  it('opens the decided list and nothing else', () => {
    asFree();
    for (const id of FREE_RACES) expect(raceOpen(id)).toBe(true);
    expect(raceOpen('alpe-du-geant-1')).toBe(false);
    expect(roadOpen('no-such-road')).toBe(false);
    expect(planOpen('ftp-test')).toBe(true);
    expect(planOpen('no-such-plan')).toBe(false);
    expect(FREE_KITS.every(kitOpen)).toBe(true);
    expect(FREE_BIKES.every(brandOpen)).toBe(true);
    expect(analyticsOpen('dashboard')).toBe(false);
    expect([1, 3, 4].map((month) => monthOpen(month, FIRST_YEAR, FIRST_YEAR))).toEqual([true, true, false]);
    expect(monthOpen(1, FIRST_YEAR + 1, FIRST_YEAR)).toBe(false);
  });
  it('lists free roads before Premium ones', () => {
    const row = (id: string, name: string, locked: boolean): PickRow => ({ id, name, locked } as PickRow);
    const html = rowsHtml([row('a', 'Aa', true), row('b', 'Bb', false)], { sort: 'distance', desc: false, query: '' }, 'b', 'road');
    expect(html.indexOf('data-road="b"')).toBeLessThan(html.indexOf('data-road="a"'));
    expect(html).toContain('Premium');
    expect(html).toContain('pick-row locked');
  });
  it('has a Premium window that says what it costs', () => {
    const html = offerHtml({ title: 'Ride <it>', text: 'x' }, true);
    expect(html).toContain('Ride &lt;it&gt;');
    expect(html).not.toMatch(/undefined|NaN/);
  });
});

describe('bike and kit', () => {
  const free = { ...DEFAULT_COLORS, kit: FREE_KITS[0], bike: FREE_BIKES[0], wheelBrand: FREE_BIKES[0] } as typeof DEFAULT_COLORS;
  const rich = { ...free, kit: 'kintsugi' };
  it('lets a free rider try on, not keep', () => {
    asFree();
    expect(lockedParts(rich, free)).toHaveLength(1);
    expect(garageHtml(free, 'jersey')).toContain('jersey-pick locked');
    expect(garageHtml(free, 'frame')).toContain('bk-row locked');
    // Tried on: the way to Premium and the way back take the place of Save.
    const trying = garageHtml(rich, 'jersey', free);
    expect(trying).toContain('Premium lets you ride with');
    expect(trying).toContain('data-undo');
    expect(trying).not.toContain('save-garage');
  });
  it('has one free pair of glasses; the others can be tried on, and one from before stays', () => {
    asFree();
    expect(GLASSES.filter((g) => glassesOpen(g.id)).map((g) => g.id)).toEqual(['cornice']);
    // What everybody wears who never chose has to be free.
    expect(FREE_GLASSES).toContain(FIRST_GLASSES);
    const arco = { ...free, glasses: 'arco' } as const;
    expect(garageHtml(free, 'glasses').match(/bk-row locked/g)).toHaveLength(4);
    expect(lockedParts(arco, free)).toEqual(['Arco glasses']);
    expect(garageHtml(arco, 'glasses', free)).toContain('Arco glasses. Premium lets you ride with them.');
    expect(lockedParts({ ...free, glasses: 'cornice' }, free)).toEqual([]);
    // Their colours are free, as all colours are.
    expect(lockedParts({ ...free, glassesFrame: '#c8202f', glassesLens: '#ffc23d' }, free)).toEqual([]);
    expect(keptParts(arco, arco)).toEqual(['Arco glasses']);
    expect(leavingParts(free, arco)).toEqual(['Arco glasses']);
  });
  it('has the first helmet free; the other five can be tried on, and one from before stays', () => {
    asFree();
    expect(HELMETS.filter((h) => helmetOpen(h.id)).map((h) => h.id)).toEqual(['classico']);
    expect(FREE_HELMETS).toContain(FIRST_HELMET);
    const nido = { ...free, helmetModel: 'nido' } as const;
    expect(garageHtml(free, 'helmet').match(/bk-row locked/g)).toHaveLength(5);
    expect(lockedParts(nido, free)).toEqual(['Nido helmet']);
    expect(garageHtml(nido, 'helmet', free)).toContain('Nido helmet. Premium lets you ride with it.');
    // Its colour is free, whichever it is.
    expect(lockedParts({ ...free, helmet: '#123456', helmetModel: 'classico' }, free)).toEqual([]);
    expect(keptParts(nido, nido)).toEqual(['Nido helmet']);
    expect(leavingParts(free, nido)).toEqual(['Nido helmet']);
  });
  it('keeps a Premium part the rider already has, until it is changed', () => {
    asFree();
    expect(lockedParts(rich, rich)).toEqual([]);
    expect(keptParts(rich, rich)).toHaveLength(1);
    expect(leavingParts(free, rich)).toHaveLength(1);
    expect(leavingParts(rich, free)).toEqual([]);
    expect(garageHtml(rich, 'jersey', rich)).toContain('yours until you change');
    expect(garageHtml(rich, 'jersey', rich)).toContain('save-garage');
  });
  it('locks nothing with Premium', () => {
    expect(lockedParts(rich, free)).toEqual([]);
    for (const part of ['jersey', 'frame', 'wheels'] as const) expect(garageHtml(free, part)).not.toContain('locked');
  });
});

describe('Career without Premium', () => {
  const career = () => {
    store.delete('cyclebuddy-career');
    const c = new Career();
    c.create('lottosun', 'SI', 3.4, 3.8, 4.3, 7);
    return c;
  };
  const toApril = (c: Career) => {
    for (const race of RACES.filter((r) => r.month <= 3)) if (!c.state!.done.includes(race.id)) c.state!.done.push(race.id);
  };
  it('is open until the end of March, then waits in April', () => {
    asFree();
    const c = career();
    expect(c.stopped()).toBeNull();
    toApril(c);
    expect(c.stopped()!.month).toBeGreaterThan(3);
    const html = careerHtml(c);
    expect(html).toContain('Your season continues in April');
    expect(html).not.toMatch(/undefined|NaN/);
  });
  it('changes nothing in a season that waits', () => {
    asFree();
    const c = career();
    toApril(c);
    const before = JSON.stringify(c.state);
    c.simulateAhead();
    c.openBrief();
    c.leaveToSquad(RACES.find((race) => race.month > 3 && race.level === 'pro')!.id);
    c.setEnter(c.nextEntered()!.id, false);
    c.skipNext();
    expect(JSON.stringify(c.state)).toBe(before);
    setPlayAs('premium');
    expect(c.stopped()).toBeNull();
    c.openBrief();
    expect(c.state!.active).not.toBeNull();
  });
  it('lets a race under way be finished', () => {
    asFree();
    const c = career();
    const race = RACES.find((r) => r.month > 3 && r.stages.length > 2)!;
    c.state!.active = { raceId: race.id, stageIndex: 1, gc: [], sprint: [], kom: [], stageWinners: [] } as never;
    expect(c.stopped()).toBeNull();
  });
  it('shows a locked month and its races, without a way to enter', () => {
    asFree();
    const c = career();
    c.tab = 'calendar';
    c.calendarMonth = 5;
    c.browseRace = RACES.find((r) => r.month === 5)!.id;
    const html = careerHtml(c);
    expect(html).toContain('is in Premium.');
    expect(html).toContain('cw-profile');
    expect(html).not.toContain('data-career="enter"');
    setPlayAs('premium');
    expect(careerHtml(c)).not.toContain('class="lk"');
  });
});

it('covers a locked Analytics tab and leaves the others alone', () => {
  const state = { page: 'dashboard', kind: 'all', year: 2026, month: 11, day: null, segmentId: '', routeId: '', range: '6w', volume: 'time', now: new Date() } as never;
  const context = { ftp: 250, weightKg: 72, samples: new Map(), power: new Map() };
  expect(analyticsHtml([], [], state, { ...context, locked: ['dashboard'] })).toContain('an-lock-msg');
  expect(analyticsHtml([], [], state, context)).not.toContain('an-lock');
});
