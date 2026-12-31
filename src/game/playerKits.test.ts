import { describe, expect, it } from 'vitest';
import { RideSim } from '../ai/peloton';
import { TEAMS } from '../career/teams';
import { WORLD_KITS } from '../career/kitArt';
import { MORE_KITS } from '../career/kitArtMore';
import { getRouteDef } from '../routes/definitions';
import { Route } from '../routes/route';
import { mulberry32 } from '../util/math';
import { GLASSES } from '../world/glasses';
import { HELMETS } from '../world/helmets';
import { KIT_IDS, OWN_KIT_IDS } from '../world/kitTextures';
import { DEFAULT_COLORS } from '../world/riders';
import { NATURE_KITS } from './playerKitArt';
import { CLUB_KITS } from './playerKitArtClub';
import { CRAFT_KITS } from './playerKitArtCraft';
import { PATTERN_KITS } from './playerKitArtMore';
import { STARTER_KITS } from './playerKitArtStarter';
import { DEFAULT_KIT, jerseyNote, PLAYER_KITS, playerKitById, playerKitPicture, playerKitsHtml, settleLook, strangerLook, wearPlayerKit } from './playerKits';

const ids = PLAYER_KITS.map((k) => k.id);

describe('the player\'s drawn jerseys', () => {
  it('has a drawing, a baked cloth and a picture for the same nineteen', () => {
    expect(new Set(ids).size).toBe(19);
    expect([...STARTER_KITS, ...NATURE_KITS, ...PATTERN_KITS, ...CRAFT_KITS, ...CLUB_KITS].map((k) => k.id).sort()).toEqual([...ids].sort());
    expect([...OWN_KIT_IDS]).toEqual([...ids].sort());
    for (const id of ids) expect(playerKitPicture(id)).toContain(id);
  });

  it('shares no id with a team, and leaves the teams their own array', () => {
    for (const id of ids) {
      expect(TEAMS.some((t) => t.id === id)).toBe(false);
      expect(KIT_IDS).not.toContain(id);
    }
    expect(playerKitPicture(KIT_IDS[0])).toBeUndefined();
  });

  it('uses no sponsor or name of a Career team', () => {
    const career = JSON.stringify(TEAMS).toLowerCase() + [...WORLD_KITS, ...MORE_KITS].map((k) => k.draw.toString()).join(' ').toLowerCase();
    for (const kit of PLAYER_KITS) {
      // A club kit carries the club's own name, which is the jersey's, and the starter jersey ours.
      const names = [...STARTER_KITS, ...CLUB_KITS].some((c) => c.id === kit.id) ? [kit.name] : kit.sponsors.split(' · ').map((s) => s.split(' ')[0]);
      for (const name of names) expect(career).not.toContain(name.toLowerCase());
    }
  });

  it('gives every jersey its own colours', () => {
    expect(new Set(PLAYER_KITS.map((k) => k.outfit.jersey)).size).toBe(19);
    for (const kit of PLAYER_KITS) for (const color of Object.values(kit.outfit)) expect(color).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('goes on with its shorts, helmet and paint, and keeps the skin and the bike', () => {
    const before = { ...DEFAULT_COLORS, skin: '#8d5a3a', bike: 'corsano' as const, wheelBrand: 'nordvik' as const };
    const on = wearPlayerKit(before, 'koi');
    expect(on).toMatchObject({ kit: 'koi', skin: '#8d5a3a', bike: 'corsano', wheelBrand: 'nordvik', helmet: playerKitById('koi')!.outfit.helmet });
    expect(wearPlayerKit(before, 'nobody')).toBe(before);
  });

  it('starts everybody in the CycleBuddy jersey, with nothing on without a drawn jersey', () => {
    expect(DEFAULT_KIT.id).toBe('starter');
    // Never touched: the whole outfit. A removed jersey: the same, its paint matched that jersey.
    const fresh = wearPlayerKit(DEFAULT_COLORS, 'starter');
    expect(settleLook({ ...DEFAULT_COLORS })).toEqual(fresh);
    expect(settleLook({ ...DEFAULT_COLORS, helmet: '#123456', kit: 'comic' })).toEqual(fresh);
    // Plain colours from before: the jersey changes, the helmet, bike and shoes they chose stay.
    const old = settleLook({ ...DEFAULT_COLORS, jersey: '#ff6fae', frame: '#ff6fae', helmet: '#ffffff', bike: 'zentra', wheelBrand: undefined });
    expect(old).toMatchObject({ kit: 'starter', jersey: fresh.jersey, shorts: fresh.shorts, frame: '#ff6fae', helmet: '#ffffff', bike: 'zentra', wheelBrand: 'zentra' });
    // A drawn jersey stays as it is, own colours included, and so does the first jersey of before.
    const aero = wearPlayerKit(DEFAULT_COLORS, 'aero');
    expect(settleLook(aero)).toEqual(aero);
    const koi = { ...wearPlayerKit(DEFAULT_COLORS, 'koi'), helmet: '#000000', frameText: '#abcdef' };
    expect(settleLook(koi)).toEqual(koi);
    // Glasses stay with any jersey; a pair the game does not have comes off, and the first one is worn.
    expect(settleLook(wearPlayerKit({ ...koi, glasses: 'arco', glassesLens: '#c8202f' }, 'melon'))).toMatchObject({ glasses: 'arco', glassesLens: '#c8202f' });
    expect(settleLook({ ...koi, glasses: 'goggles' as 'arco' })).toEqual(koi);
    expect(settleLook(wearPlayerKit({ ...koi, helmetModel: 'nido' }, 'melon')).helmetModel).toBe('nido');
    expect(settleLook({ ...koi, helmetModel: 'bowler' as 'nido' })).toEqual(koi);
  });

  it('goes back to its own colours when chosen again', () => {
    const on = wearPlayerKit(DEFAULT_COLORS, 'aurora');
    expect(wearPlayerKit({ ...on, helmet: '#000000', frame: '#ffffff', frameText: '#ff0000' }, 'aurora')).toEqual(on);
  });

  it('dresses the riders of a Free ride, every jersey among them', () => {
    const rng = mulberry32(7);
    const looks = Array.from({ length: 400 }, () => strangerLook(rng));
    expect(new Set(looks.map((l) => l.kit)).size).toBe(19);
    expect(new Set(looks.map((l) => l.bike)).size).toBe(5);
    // Every helmet and pair of glasses too, none much rarer than the others.
    for (const { id } of HELMETS) expect(looks.filter((l) => l.helmetModel === id).length).toBeGreaterThan(40);
    for (const { id } of GLASSES) expect(looks.filter((l) => l.glasses === id).length).toBeGreaterThan(50);
    for (const look of looks) expect(look).toMatchObject(playerKitById(look.kit)!.outfit);
    const ride = new RideSim(new Route(getRouteDef('alpine')), {
      startS: 0, finishS: Infinity, aiCount: 48, seed: 3, freeRide: true,
      player: { name: 'Me', massKg: 72, ftp: 230, colors: wearPlayerKit(DEFAULT_COLORS, 'koi') },
    });
    expect(ride.racers).toHaveLength(49);
    for (const r of ride.racers) expect(ids).toContain(r.colors.kit);
  });

  it('shows all nineteen to choose from, with the worn one marked', () => {
    const html = playerKitsHtml('dazzle');
    expect(html.match(/data-jersey=/g)).toHaveLength(19);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain('data-jersey="dazzle" aria-pressed="true"');
    expect(playerKitsHtml(undefined)).not.toContain('aria-pressed="true"');
    expect(html.indexOf('data-jersey="starter"')).toBe(html.indexOf('data-jersey='));
    expect(html).not.toMatch(/undefined|NaN/);
    expect(jerseyNote('dazzle')).toContain('Flimmra · Skewlab');
    expect(playerKitsHtml('roast')).toContain('Roast &amp; Ride');
    expect(playerKitsHtml('roast')).not.toMatch(/&(?!amp;|#39;)/);
  });
});
