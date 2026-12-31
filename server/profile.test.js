import { describe, expect, it, vi } from 'vitest';
import { PLAYER_KITS } from '../src/game/playerKits';
import { BRAND_IDS } from '../src/world/bikes';
import { GLASSES } from '../src/world/glasses';
import { HELMETS } from '../src/world/helmets';
import { DEFAULT_COLORS } from '../src/world/riders';
import { cleanProfile, mergeProfiles } from './profile.js';

function body(over = {}) {
  return {
    name: 'Aljaz',
    weightKg: 72,
    ftp: 230,
    difficulty: 50,
    colors: { ...DEFAULT_COLORS, bike: 'corsano', wheelBrand: 'nordvik' },
    graphics: 'high',
    timeOfDay: 'golden',
    camera: 'chase',
    map: 'ahead',
    updatedAt: '2026-04-01T00:00:00.000Z',
    ...over,
  };
}

describe('account profile record', () => {
  it('keeps the bike, the wheels and the text on the frame', () => {
    const saved = cleanProfile(body({ colors: { ...body().colors, frameText: '#ABCDEF' } }));
    expect(saved.colors).toMatchObject({ bike: 'corsano', wheelBrand: 'nordvik', frameText: '#abcdef' });
    expect(saved.name).toBe('Aljaz');
    for (const frameText of [undefined, null, 'red', '#12345']) expect(cleanProfile(body({ colors: { ...body().colors, frameText } })).colors).not.toHaveProperty('frameText');
  });

  it('lets every rider have every bike', () => {
    for (const bike of BRAND_IDS) expect(cleanProfile(body({ colors: { ...DEFAULT_COLORS, bike, wheelBrand: bike } })).colors).toMatchObject({ bike, wheelBrand: bike });
  });

  it('keeps every pair of glasses the game has, and drops an unknown one', () => {
    const wearing = (glasses) => cleanProfile(body({ colors: { ...body().colors, glasses } })).colors;
    for (const { id } of GLASSES) expect(wearing(id).glasses).toBe(id);
    for (const glasses of ['goggles', '', null, undefined, ['vento']]) expect(wearing(glasses)).not.toHaveProperty('glasses');
  });

  it('keeps the colours of the glasses, and drops what is no colour', () => {
    const painted = (glassesFrame, glassesLens) => cleanProfile(body({ colors: { ...body().colors, glassesFrame, glassesLens } })).colors;
    expect(painted('#C8202F', '#ffc23d')).toMatchObject({ glassesLens: '#ffc23d' });
    expect(painted('#c8202f', undefined).glassesFrame).toBe('#c8202f');
    for (const bad of ['red', '#12', null, undefined, 5, 'url(x)']) {
      const colors = painted(bad, bad);
      expect(colors).not.toHaveProperty('glassesFrame');
      expect(colors).not.toHaveProperty('glassesLens');
    }
  });

  it('keeps every helmet the game has, and drops an unknown one', () => {
    const wearing = (helmetModel) => cleanProfile(body({ colors: { ...body().colors, helmetModel } })).colors;
    for (const { id } of HELMETS) expect(wearing(id).helmetModel).toBe(id);
    for (const helmetModel of ['bowler', '', null, undefined, ['nido']]) expect(wearing(helmetModel)).not.toHaveProperty('helmetModel');
  });

  it('keeps every drawn jersey the game has, and drops an unknown one', () => {
    const wearing = (kit) => cleanProfile(body({ colors: { ...body().colors, kit } })).colors;
    for (const { id } of PLAYER_KITS) expect(wearing(id).kit).toBe(id);
    expect(wearing('hive')).not.toHaveProperty('kit');
    expect(wearing(undefined)).not.toHaveProperty('kit');
    expect(mergeProfiles(cleanProfile(body()), body({ updatedAt: '2026-04-02T00:00:00.000Z', colors: { ...body().colors, kit: 'koi' } })).colors.kit).toBe('koi');
  });

  it('keeps an optional height and stores a missing or impossible one as unset', () => {
    expect(cleanProfile(body({ heightCm: 171.4 })).heightCm).toBe(171);
    expect(cleanProfile(body()).heightCm).toBeNull();
    expect(cleanProfile(body({ heightCm: 20 })).heightCm).toBeNull();
    expect(cleanProfile(body({ heightCm: '' })).heightCm).toBeNull();
  });

  it('moves height with weight and FTP from the latest real save', () => {
    const prev = cleanProfile(body({ heightCm: 170, updatedAt: '2026-04-01T00:00:00.000Z' }));
    const merged = mergeProfiles(prev, body({ weightKg: 56, heightCm: 168, updatedAt: '2026-04-02T00:00:00.000Z' }));
    expect(merged.weightKg).toBe(56);
    expect(merged.heightCm).toBe(168);
  });

  it('rejects a profile that is not a rider record', () => {
    expect(cleanProfile(null)).toBeNull();
    expect(cleanProfile(body({ weightKg: 10 }))).toBeNull();
    expect(cleanProfile(body({ graphics: 'cinematic' }))).toBeNull();
    expect(cleanProfile(body({ colors: { ...DEFAULT_COLORS, bike: 'made-up' } }))).toBeNull();
    expect(cleanProfile(body({ map: 'satellite' }))).toBeNull();
  });

  it('keeps the wider road as a saved map', () => {
    expect(cleanProfile(body({ map: 'wide' })).map).toBe('wide');
  });

  it('has no Coins, but leaves what an account had from them as it was', () => {
    expect(Object.keys(cleanProfile(body({ coins: 12, ownedFrames: ['montvar'] })))).not.toEqual(expect.arrayContaining(['coins']));
    const old = { ...body(), coins: 25, ownedFrames: ['montvar', 'zentra'], ownedWheels: ['montvar'] };
    // A newer save, and one that loses to what is stored.
    for (const updatedAt of ['2026-08-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z']) {
      const saved = mergeProfiles(old, body({ ftp: 240, updatedAt, coins: 0, ownedFrames: ['montvar'] }));
      expect(saved).toMatchObject({ coins: 25, ownedFrames: ['montvar', 'zentra'], ownedWheels: ['montvar'], colors: { bike: 'corsano' } });
    }
    expect(mergeProfiles(null, body({ coins: 3 }))).not.toHaveProperty('coins');
  });

  it('keeps the saved weight and FTP when a new computer sends the starter rider', () => {
    const saved = mergeProfiles(
      body({ weightKg: 56, ftp: 200 }),
      body({
        weightKg: 72,
        ftp: 230,
        colors: { ...DEFAULT_COLORS },
        updatedAt: '2026-08-01T00:00:00.000Z',
      }),
    );
    expect(saved.weightKg).toBe(56);
    expect(saved.ftp).toBe(200);
    expect(saved.colors.bike).toBe('corsano');
    // The same in either first jersey: today's, and the one new riders wore before.
    for (const kit of ['starter', 'aero']) {
      const fresh = body({ weightKg: 72, ftp: 230, colors: { ...DEFAULT_COLORS, kit }, updatedAt: '2026-08-01T00:00:00.000Z' });
      expect(mergeProfiles(body({ weightKg: 56, ftp: 200 }), fresh).weightKg).toBe(56);
    }
    // The other way round, the real rider replaces a starter saved later.
    const real = body({ weightKg: 56, ftp: 200 });
    expect(mergeProfiles(body({ colors: { ...DEFAULT_COLORS }, updatedAt: '2026-08-01T00:00:00.000Z' }), real).weightKg).toBe(56);
    // One number changed to the starter's is a change like any other.
    expect(mergeProfiles(body({ ftp: 225, colors: { ...DEFAULT_COLORS } }), body({ colors: { ...DEFAULT_COLORS }, updatedAt: '2026-08-01T00:00:00.000Z' })).ftp).toBe(230);
  });

  it('stores a newer weight and FTP from Settings', () => {
    const saved = mergeProfiles(
      body({ weightKg: 56, ftp: 200 }),
      body({ weightKg: 58, ftp: 210, updatedAt: '2026-08-01T00:00:00.000Z' }),
    );
    expect(saved.weightKg).toBe(58);
    expect(saved.ftp).toBe(210);
  });
});

describe('profile timestamps', () => {
  it('stores updatedAt as ISO and never in the future', () => {
    expect(cleanProfile(body({ updatedAt: 'Wed, 01 Apr 2026 10:00:00 GMT' })).updatedAt).toBe('2026-04-01T10:00:00.000Z');
    const future = cleanProfile(body({ updatedAt: '9999-01-01T00:00:00.000Z' }));
    expect(Date.parse(future.updatedAt)).toBeLessThanOrEqual(Date.now());
    expect(Date.parse(cleanProfile(body({ updatedAt: 12 })).updatedAt)).toBeLessThanOrEqual(Date.now());
  });

  it('compares times as dates, not strings', () => {
    // As strings '2026-05-01T00:00:00+02:00' sorts after '2026-04-30T23:30:00.000Z', but it is earlier.
    const saved = mergeProfiles(
      body({ weightKg: 60, ftp: 220, updatedAt: '2026-04-30T23:30:00.000Z' }),
      body({ weightKg: 61, ftp: 221, updatedAt: '2026-05-01T00:00:00+02:00' }),
    );
    expect(saved.weightKg).toBe(60);
  });

  it('a far-future timestamp from a client cannot pin its settings forever', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-06-01T00:00:00.000Z'));
      const poisoned = mergeProfiles(null, body({ weightKg: 60, updatedAt: '9999-01-01T00:00:00.000Z' }));
      vi.setSystemTime(new Date('2026-06-02T00:00:00.000Z'));
      const saved = mergeProfiles(poisoned, body({ weightKg: 64, updatedAt: '2026-06-02T00:00:00.000Z' }));
      expect(saved.weightKg).toBe(64);
    } finally {
      vi.useRealTimers();
    }
  });
});