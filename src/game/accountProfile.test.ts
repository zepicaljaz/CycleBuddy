import { describe, expect, it } from 'vitest';
import type { Profile } from '../storage/types';
import { DEFAULT_COLORS, type RiderColors } from '../world/riders';
import { accountProfileBody, mergeAccountProfile, type AccountProfile } from './accountProfile';

function profile(over: Partial<Omit<Profile, 'colors'>> & { colors?: Partial<RiderColors> } = {}): Profile {
  const { colors, ...rest } = over;
  return {
    id: 'me',
    name: 'Aljaz',
    weightKg: 72,
    ftp: 230,
    difficulty: 50,
    graphics: 'high',
    timeOfDay: 'golden',
    camera: 'chase',
    map: 'ahead',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...rest,
    colors: { ...DEFAULT_COLORS, ...colors },
  };
}

function account(over: Partial<Omit<AccountProfile, 'colors'>> & { colors?: Partial<RiderColors> } = {}): AccountProfile {
  const base = profile();
  const { colors, ...rest } = over;
  return {
    name: base.name,
    weightKg: base.weightKg,
    ftp: base.ftp,
    difficulty: base.difficulty,
    graphics: base.graphics,
    timeOfDay: base.timeOfDay,
    camera: base.camera,
    map: base.map,
    updatedAt: base.updatedAt,
    ...rest,
    colors: { ...base.colors, ...colors },
  };
}

describe('account profile', () => {
  it('uploads a local rider when the account has none yet', () => {
    const local = profile({ colors: { bike: 'corsano' } });
    const merged = mergeAccountProfile(local, null, true);
    expect(merged.upload).toBe(true);
    expect(merged.profile.colors.bike).toBe('corsano');
  });

  it('carries a drawn jersey to the account and to the next computer', () => {
    const local = profile({ colors: { kit: 'koi' }, updatedAt: '2026-02-01T00:00:00.000Z' });
    expect(accountProfileBody(local).colors.kit).toBe('koi');
    const up = mergeAccountProfile(local, account(), true);
    expect(up.upload).toBe(true);
    expect(up.profile.colors.kit).toBe('koi');
    expect(mergeAccountProfile(profile(), account({ colors: { kit: 'koi' } }), false).profile.colors.kit).toBe('koi');
  });

  it('carries the glasses too, and does not count the first pair as a change', () => {
    const local = profile({ colors: { glasses: 'lama' }, updatedAt: '2026-02-01T00:00:00.000Z' });
    expect(mergeAccountProfile(local, account(), true)).toMatchObject({ upload: true, profile: { colors: { glasses: 'lama' } } });
    expect(mergeAccountProfile(profile(), account({ colors: { glasses: 'lama' } }), false).profile.colors.glasses).toBe('lama');
    expect(mergeAccountProfile(profile({ colors: { glasses: 'cornice' }, updatedAt: '2026-02-01T00:00:00.000Z' }), account(), true).upload).toBe(false);
  });

  it('carries the colours of the glasses', () => {
    const local = profile({ colors: { glassesFrame: '#c8202f', glassesLens: '#ffc23d' }, updatedAt: '2026-02-01T00:00:00.000Z' });
    expect(mergeAccountProfile(local, account(), true)).toMatchObject({ upload: true, profile: { colors: { glassesFrame: '#c8202f', glassesLens: '#ffc23d' } } });
    expect(mergeAccountProfile(profile(), account({ colors: { glassesLens: '#ffc23d' } }), false).profile.colors.glassesLens).toBe('#ffc23d');
  });

  it('carries the helmet too, and does not count the first one as a change', () => {
    const local = profile({ colors: { helmetModel: 'scafo' }, updatedAt: '2026-02-01T00:00:00.000Z' });
    expect(mergeAccountProfile(local, account(), true)).toMatchObject({ upload: true, profile: { colors: { helmetModel: 'scafo' } } });
    expect(mergeAccountProfile(profile(), account({ colors: { helmetModel: 'scafo' } }), false).profile.colors.helmetModel).toBe('scafo');
    expect(mergeAccountProfile(profile({ colors: { helmetModel: 'classico' }, updatedAt: '2026-02-01T00:00:00.000Z' }), account(), true).upload).toBe(false);
  });

  it('does not upload a brand new computer over an empty account', () => {
    const merged = mergeAccountProfile(profile(), null, false);
    expect(merged.upload).toBe(false);
  });

  it('loads the look from the account onto a new computer, whatever the bike', () => {
    const remote = account({
      colors: { bike: 'falcora', wheelBrand: 'nordvik', kit: 'koi', helmet: '#112233', frameText: '#445566' },
      updatedAt: '2026-02-01T00:00:00.000Z',
    });
    const merged = mergeAccountProfile(profile({ updatedAt: '2026-06-01T00:00:00.000Z' }), remote, false);
    expect(merged.upload).toBe(false);
    expect(merged.profile.colors).toMatchObject({ bike: 'falcora', wheelBrand: 'nordvik', kit: 'koi', helmet: '#112233', frameText: '#445566' });
  });

  it('puts the first jersey on an account from before the drawn ones, without saving it unasked', () => {
    const remote = account({ colors: { frame: '#abcdef' }, updatedAt: '2026-02-01T00:00:00.000Z' });
    const merged = mergeAccountProfile(profile({ colors: { frame: '#abcdef' } }), remote, true);
    expect(merged.profile.colors).toMatchObject({ kit: 'starter', frame: '#abcdef' });
    expect(merged.upload).toBe(false);
  });

  it('keeps the latest look, and uploads a change of the text on the frame', () => {
    const look = { kit: 'melon', bike: 'zentra' } as const;
    const remote = account({ colors: look, updatedAt: '2026-02-01T00:00:00.000Z' });
    const newer = mergeAccountProfile(profile({ colors: { ...look, frameText: '#ffffff' }, updatedAt: '2026-03-01T00:00:00.000Z' }), remote, true);
    expect(newer.upload).toBe(true);
    expect(newer.profile.colors.frameText).toBe('#ffffff');
    const older = mergeAccountProfile(profile({ colors: { kit: 'koi' }, updatedAt: '2026-01-01T00:00:00.000Z' }), remote, true);
    expect(older.upload).toBe(false);
    expect(older.profile.colors.kit).toBe('melon');
  });

  it('loads weight and FTP from the account onto a new computer', () => {
    const remote = account({ name: 'AljazZ', weightKg: 56, ftp: 200, updatedAt: '2026-02-01T00:00:00.000Z' });
    const merged = mergeAccountProfile(profile({ weightKg: 72, ftp: 230, updatedAt: '2026-08-01T00:00:00.000Z' }), remote, false);
    expect(merged.upload).toBe(false);
    expect(merged.profile.weightKg).toBe(56);
    expect(merged.profile.ftp).toBe(200);
    expect(merged.profile.name).toBe('AljazZ');
  });

  it('knows an untouched install in either first jersey, today\'s and the one of before', () => {
    const remote = account({ weightKg: 56, ftp: 200, updatedAt: '2026-02-01T00:00:00.000Z' });
    for (const kit of ['starter', 'aero']) {
      const merged = mergeAccountProfile(profile({ weightKg: 72, ftp: 230, colors: { kit }, updatedAt: '2026-08-01T00:00:00.000Z' }), remote, true);
      expect(merged.upload).toBe(false);
      expect(merged.profile.weightKg).toBe(56);
    }
  });

  it('loads height from the account with weight, and sends it back', () => {
    const remote = account({ weightKg: 56, heightCm: 169, ftp: 200, updatedAt: '2026-02-01T00:00:00.000Z' });
    const merged = mergeAccountProfile(profile({ updatedAt: '2026-08-01T00:00:00.000Z' }), remote, false);
    expect(merged.profile.heightCm).toBe(169);
    expect(accountProfileBody(merged.profile).heightCm).toBe(169);
  });

  it('does not let the starter weight and FTP replace the saved rider', () => {
    const local = profile({ name: 'Aljaz', weightKg: 72, ftp: 230, updatedAt: '2026-08-01T00:00:00.000Z' });
    const remote = account({
      name: 'AljazZ',
      weightKg: 56,
      ftp: 200,
      updatedAt: '2026-02-01T00:00:00.000Z',
    });
    const merged = mergeAccountProfile(local, remote, true);
    expect(merged.upload).toBe(false);
    expect(merged.profile.weightKg).toBe(56);
    expect(merged.profile.ftp).toBe(200);
    expect(merged.profile.name).toBe('AljazZ');
  });

  it('uploads a newer weight and FTP from Settings', () => {
    const local = profile({ weightKg: 58, ftp: 210, updatedAt: '2026-08-01T00:00:00.000Z' });
    const remote = account({ weightKg: 56, ftp: 200, updatedAt: '2026-02-01T00:00:00.000Z' });
    const merged = mergeAccountProfile(local, remote, true);
    expect(merged.upload).toBe(true);
    expect(merged.profile.weightKg).toBe(58);
    expect(merged.profile.ftp).toBe(210);
  });

  it('takes a rider who really is 72 kg or 230 W at their word', () => {
    const remote = account({ weightKg: 72, ftp: 225, updatedAt: '2026-02-01T00:00:00.000Z' });
    const merged = mergeAccountProfile(profile({ weightKg: 72, ftp: 230, updatedAt: '2026-03-01T00:00:00.000Z' }), remote, true);
    expect(merged.upload).toBe(true);
    expect(merged.profile.ftp).toBe(230);
  });
});
