import { describe, expect, it } from 'vitest';
import { TEAMS } from '../career/teams';
import { WORLD_KITS } from '../career/kitArt';
import { MORE_KITS } from '../career/kitArtMore';
import { KIT_IDS, OWN_KIT_IDS } from '../world/kitTextures';
import { DEFAULT_COLORS } from '../world/riders';
import { NATURE_KITS } from './playerKitArt';
import { CLUB_KITS } from './playerKitArtClub';
import { CRAFT_KITS } from './playerKitArtCraft';
import { PATTERN_KITS } from './playerKitArtMore';
import { jerseyNote, paintColors, PLAYER_KITS, playerKitPicture, playerKitsHtml, takeOffPlayerKit, wearPlayerKit } from './playerKits';

const ids = PLAYER_KITS.map((k) => k.id);

describe('the player\'s drawn jerseys', () => {
  it('has a drawing, a baked cloth and a picture for the same eighteen', () => {
    expect(new Set(ids).size).toBe(18);
    expect([...NATURE_KITS, ...PATTERN_KITS, ...CRAFT_KITS, ...CLUB_KITS].map((k) => k.id).sort()).toEqual([...ids].sort());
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
      // A club kit carries the club's own name, which is the jersey's.
      const names = CLUB_KITS.some((c) => c.id === kit.id) ? [kit.name] : kit.sponsors.split(' · ').map((s) => s.split(' ')[0]);
      for (const name of names) expect(career).not.toContain(name.toLowerCase());
    }
  });

  it('gives every jersey its own colours', () => {
    expect(new Set(PLAYER_KITS.map((k) => k.outfit.jersey)).size).toBe(18);
    for (const kit of PLAYER_KITS) for (const color of Object.values(kit.outfit)) expect(color).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('goes on with its shorts, helmet and paint, and keeps the skin and the bike', () => {
    const before = { ...DEFAULT_COLORS, skin: '#8d5a3a', bike: 'corsano' as const, wheelBrand: 'nordvik' as const };
    const on = wearPlayerKit(before, 'koi');
    expect(on).toMatchObject({ kit: 'koi', skin: '#8d5a3a', bike: 'corsano', wheelBrand: 'nordvik', helmet: PLAYER_KITS[1].outfit.helmet });
    expect(wearPlayerKit(before, 'nobody')).toBe(before);
  });

  it('comes off for the look from before it, with today\'s skin and bike', () => {
    const before = { ...DEFAULT_COLORS, frame: '#123456' };
    const on = { ...wearPlayerKit(before, 'melon'), skin: '#8d5a3a', bike: 'corsano' as const };
    const off = takeOffPlayerKit(on, before);
    expect(off).toMatchObject({ frame: '#123456', jersey: DEFAULT_COLORS.jersey, skin: '#8d5a3a', bike: 'corsano' });
    expect(off).not.toHaveProperty('kit');
    // Saved with the jersey on, then opened again: its own plain colours stay.
    expect(takeOffPlayerKit(on, null)).toEqual({ ...on, kit: undefined });
  });

  it('comes off for a plain jersey, stripe or shorts colour, not for the bike\'s', () => {
    const on = wearPlayerKit(DEFAULT_COLORS, 'aurora');
    expect(paintColors(on, { frame: '#ffffff', helmet: '#000000' }).kit).toBe('aurora');
    for (const key of ['jersey', 'jerseyAccent', 'shorts'] as const) expect(paintColors(on, { [key]: '#ffffff' })).not.toHaveProperty('kit');
  });

  it('shows all eighteen to choose from, with the worn one marked', () => {
    const html = playerKitsHtml('dazzle');
    expect(html.match(/data-jersey=/g)).toHaveLength(18);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain('data-jersey="dazzle" aria-pressed="true"');
    expect(html).toContain(jerseyNote('dazzle'));
    expect(playerKitsHtml(undefined)).not.toContain('aria-pressed="true"');
    expect(html).not.toMatch(/undefined|NaN/);
    // The note is plain text: the screen sets it as text when another jersey is picked.
    expect(jerseyNote('roast')).toContain('Roast & Ride');
    expect(playerKitsHtml('roast')).not.toMatch(/&(?!amp;|#39;)/);
  });
});
