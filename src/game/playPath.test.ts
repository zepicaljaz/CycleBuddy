import { describe, expect, it } from 'vitest';
import { parsePlayPath, playPath } from './playPath';
import { FTP_TEST_PLAN, PLANS } from '../training/plans';
import { REAL_RIDE, REAL_ROUTES, RIDE_REGIONS, freeCategoryFromSlug, freeCategorySlug } from '../routes/regions';

describe('play paths', () => {
  it('keeps Career and Hill climb where they were', () => {
    expect(playPath({ screen: 'career' })).toBe('/play/career');
    expect(playPath({ screen: 'race' })).toBe('/play/hill-climb');
    expect(parsePlayPath('/play/career').screen).toBe('career');
    expect(parsePlayPath('/play/hill-climb').screen).toBe('race');
  });

  it('puts every other screen on /play', () => {
    for (const screen of ['home', 'history', 'settings', 'pro']) expect(playPath({ screen })).toBe('/play');
    expect(parsePlayPath('/play').screen).toBe('home');
    expect(parsePlayPath('/play/nonsense').screen).toBe('home');
    expect(parsePlayPath('/other').screen).toBe('home');
  });

  it('gives Bike and kit one path of its own, whichever part is open', () => {
    expect(playPath({ screen: 'garage' })).toBe('/play/bike-and-kit');
    expect(parsePlayPath('/play/bike-and-kit').screen).toBe('garage');
    expect(parsePlayPath('/play/bike-and-kit/').screen).toBe('garage');
    expect(parsePlayPath('/play/bike-and-kit/frame').screen).toBe('home');
  });

  it('gives Free ride a path for the cards and for every category, and reads it back', () => {
    expect(playPath({ screen: 'free' })).toBe('/play/free-ride');
    expect(parsePlayPath('/play/free-ride')).toMatchObject({ screen: 'free', freeRegion: null });
    const categories = [REAL_RIDE.id, REAL_ROUTES.id, ...RIDE_REGIONS.map((r) => r.id)];
    expect(categories.map((id) => freeCategorySlug(id))).toEqual(['real-climbs', 'real-routes', 'green-hills', 'limestone-hills', 'sprucelands', 'desert']);
    for (const id of categories) {
      const path = playPath({ screen: 'free', freeRegion: id });
      expect(path).toBe(`/play/free-ride/${freeCategorySlug(id)}`);
      expect(parsePlayPath(path)).toMatchObject({ screen: 'free', freeRegion: id });
      expect(freeCategoryFromSlug(freeCategorySlug(id)!)).toBe(id);
    }
  });

  it('opens the cards for a Free ride category it does not know', () => {
    expect(parsePlayPath('/play/free-ride/high-mountains')).toMatchObject({ screen: 'free', freeRegion: null });
    expect(parsePlayPath('/play/free-ride/green-hills/extra').screen).toBe('home');
  });

  it('gives Training a path for the plans, a plan, and the road list', () => {
    const id = PLANS[0].id;
    expect(playPath({ screen: 'plans' })).toBe('/play/training');
    expect(playPath({ screen: 'plan', plan: id })).toBe(`/play/training/${id}`);
    expect(playPath({ screen: 'plan', plan: FTP_TEST_PLAN.id })).toBe(`/play/training/${FTP_TEST_PLAN.id}`);
    expect(playPath({ screen: 'train-route', plan: id })).toBe(`/play/training/${id}/road`);
    expect(playPath({ screen: 'train-route', plan: id, trainRegion: 'green' })).toBe(`/play/training/${id}/road/green-hills`);
    expect(parsePlayPath('/play/training')).toMatchObject({ screen: 'plans' });
    expect(parsePlayPath(`/play/training/${id}`)).toMatchObject({ screen: 'plan', plan: id });
    expect(parsePlayPath(`/play/training/${id}/road`)).toMatchObject({ screen: 'train-route', plan: id, trainRegion: null });
    expect(parsePlayPath(`/play/training/${id}/road/limestone-hills`)).toMatchObject({ screen: 'train-route', plan: id, trainRegion: 'limestone' });
  });

  it('gives Training the same lists as Free ride, Real climbs and Real routes too', () => {
    expect(playPath({ screen: 'train-route', plan: 'x', trainRegion: REAL_RIDE.id })).toBe('/play/training/x/road/real-climbs');
    expect(playPath({ screen: 'train-route', plan: 'x', trainRegion: REAL_ROUTES.id })).toBe('/play/training/x/road/real-routes');
    expect(parsePlayPath('/play/training/x/road/real-climbs')).toMatchObject({ screen: 'train-route', trainRegion: REAL_RIDE.id });
    expect(parsePlayPath('/play/training/x/road/real-routes')).toMatchObject({ screen: 'train-route', trainRegion: REAL_ROUTES.id });
    expect(parsePlayPath('/play/training/x/road/nowhere')).toMatchObject({ screen: 'train-route', trainRegion: null });
  });

  it('every plan id survives the path', () => {
    for (const plan of [...PLANS, FTP_TEST_PLAN]) {
      expect(parsePlayPath(playPath({ screen: 'plan', plan: plan.id })).plan).toBe(plan.id);
    }
  });
});
