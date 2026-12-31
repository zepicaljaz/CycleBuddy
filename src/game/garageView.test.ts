import { describe, expect, it } from 'vitest';
import { BRANDS } from '../world/bikes';
import { GLASSES } from '../world/glasses';
import { HELMETS } from '../world/helmets';
import { DEFAULT_COLORS } from '../world/riders';
import { GARAGE_PART_IDS, GARAGE_PARTS } from './garageParts';
import { garageHtml, glassesPicture, helmetPicture, isPlural, PALETTE, PART_PAINTS, paintOf, sameLook } from './garageView';
import { DEFAULT_KIT, PLAYER_KITS, wearPlayerKit } from './playerKits';

const look = wearPlayerKit(DEFAULT_COLORS, DEFAULT_KIT.id);

describe('Bike and kit', () => {
  it('lists every part on every page, and marks the open one', () => {
    expect(GARAGE_PART_IDS).toEqual(['jersey', 'helmet', 'glasses', 'shoes', 'skin', 'frame', 'wheels']);
    for (const part of GARAGE_PART_IDS) {
      const html = garageHtml(look, part);
      for (const id of GARAGE_PART_IDS) expect(html).toContain(`data-open="${id}" aria-current="${id === part}"`);
      expect(html).toContain(`<h2>${GARAGE_PARTS[part].title}</h2>`);
      expect(html).toContain('id="save-garage"');
      expect(html).not.toMatch(/undefined|NaN|null/);
    }
  });

  it('shows only the choices of the open part', () => {
    const count = (part: (typeof GARAGE_PART_IDS)[number], hook: RegExp) => (garageHtml(look, part).match(hook) ?? []).length;
    for (const part of GARAGE_PART_IDS) {
      expect(count(part, /data-jersey=/g)).toBe(part === 'jersey' ? PLAYER_KITS.length : 0);
      expect(count(part, /data-glasses=/g)).toBe(part === 'glasses' ? GLASSES.length : 0);
      expect(count(part, /data-part=/g)).toBe(part === 'frame' || part === 'wheels' ? BRANDS.length : 0);
      expect(count(part, /type="color"/g)).toBe(PART_PAINTS[part].length);
    }
  });

  it('has nothing to buy: every frame and wheelset is there to put on', () => {
    for (const part of ['frame', 'wheels'] as const) expect(garageHtml(look, part)).not.toMatch(/coin|buy|locked|owned/i);
  });

  it('offers every colour that is not on the jersey, with its part', () => {
    expect(GARAGE_PART_IDS.flatMap((part) => PART_PAINTS[part].map((f) => f.key))).toEqual(['helmet', 'glassesFrame', 'glassesLens', 'shoes', 'skin', 'frame', 'frameText', 'wheels']);
    for (const part of GARAGE_PART_IDS) for (const f of PART_PAINTS[part]) expect(garageHtml(look, part)).toContain(`data-color="${f.key}" value="${paintOf(look, f.key)}"`);
  });

  it('puts the jersey\'s own colours first, then more colours, then any other', () => {
    const html = garageHtml(look, 'helmet');
    const at = ['From your jersey', `data-value="${DEFAULT_KIT.outfit.jersey}"`, 'More colours', `data-value="${PALETTE[0]}"`, 'Any other colour'].map((s) => html.indexOf(s));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    // Jersey colours mean nothing for skin.
    expect(garageHtml(look, 'skin')).not.toContain('From your jersey');
  });

  it('shows text nobody coloured in one that reads on the frame, and offers the way back to it', () => {
    expect(paintOf({ ...look, frame: '#ffffff', jerseyAccent: '#ffffff' }, 'frameText')).toBe('#141518');
    expect(paintOf({ ...look, frame: '#000000', jerseyAccent: '#000000' }, 'frameText')).toBe('#ffffff');
    expect(paintOf({ ...look, frameText: '#ff0000' }, 'frameText')).toBe('#ff0000');
    expect(garageHtml(look, 'frame')).not.toContain('data-auto');
    expect(garageHtml({ ...look, frameText: '#ff0000' }, 'frame')).toContain('data-auto');
  });

  it('marks what is on the bike', () => {
    const colors = { ...look, bike: 'zentra', wheelBrand: 'nordvik' } as const;
    expect(garageHtml(colors, 'frame')).toContain('data-part="frame" data-id="zentra" aria-pressed="true"');
    expect(garageHtml(colors, 'wheels')).toContain('data-part="wheels" data-id="nordvik" aria-pressed="true"');
    expect(garageHtml(colors, 'frame').match(/On your bike/g)).toHaveLength(1);
    expect(garageHtml(colors, 'jersey')).toContain('Zentra, colours');
    expect(garageHtml(colors, 'jersey')).toContain('38 mm, colour');
  });

  it('has a picture of every pair of glasses, and the first pair on until one is chosen', () => {
    for (const g of GLASSES) expect(glassesPicture(g.id)).toContain(g.id);
    expect(garageHtml(look, 'glasses')).toContain('data-glasses="cornice" aria-pressed="true"');
    const colors = { ...look, glasses: 'lama' } as const;
    expect(garageHtml(colors, 'glasses')).toContain('data-glasses="lama" aria-pressed="true"');
    expect(garageHtml(colors, 'glasses').match(/Wearing/g)).toHaveLength(1);
    expect(garageHtml(colors, 'jersey')).toContain('<small>Lama, colours</small>');
    expect(sameLook(colors, look)).toBe(false);
    expect(sameLook({ ...look, glasses: 'cornice' }, look)).toBe(true);
    expect([isPlural(['Lama glasses']), isPlural(['Koi jersey']), isPlural(['a', 'b'])]).toEqual([true, false, true]);
  });

  it('colours the frame and the lens of the glasses, shows both in the list, and offers the way back', () => {
    const lama = GLASSES.find((g) => g.id === 'lama')!;
    const own = { ...look, glasses: 'lama' } as const;
    expect([paintOf(own, 'glassesFrame'), paintOf(own, 'glassesLens')]).toEqual([lama.frame, lama.lens]);
    // Colours in the list like every other part, not a picture.
    expect(garageHtml(own, 'jersey')).toContain(`<i data-dot="glassesFrame" style="background:${lama.frame}"></i><i data-dot="glassesLens" style="background:${lama.lens}"></i>`);
    expect(garageHtml(own, 'jersey')).not.toContain('assets/glasses');
    expect(garageHtml(own, 'glasses')).not.toContain('data-auto');
    const red = { ...own, glassesLens: '#c8202f' };
    const html = garageHtml(red, 'glasses');
    expect(html).toContain('data-paint="glassesLens" data-value="#c8202f" aria-label="#c8202f" aria-pressed="true"');
    expect(html).toContain('data-auto="glassesLens">Original');
    expect(html).not.toContain('data-auto="glassesFrame"');
    expect(sameLook(red, own)).toBe(false);
    expect(sameLook({ ...red, glassesLens: undefined }, own)).toBe(true);
  });

  it('has a picture of every helmet, the first one on until one is chosen, and its colours under them', () => {
    for (const h of HELMETS) expect(helmetPicture(h.id)).toContain(h.id);
    const first = garageHtml(look, 'helmet');
    expect(first).toContain('data-helmet="classico" aria-pressed="true"');
    expect(first).toContain('<h3>Helmet colour</h3>');
    const colors = { ...look, helmetModel: 'cresta' } as const;
    expect(garageHtml(colors, 'helmet')).toContain('data-helmet="cresta" aria-pressed="true"');
    expect(garageHtml(colors, 'helmet').match(/Wearing/g)).toHaveLength(1);
    expect(garageHtml(colors, 'jersey')).toContain('<small>Cresta, colour</small>');
    expect(sameLook(colors, look)).toBe(false);
    expect(sameLook({ ...look, helmetModel: 'classico' }, look)).toBe(true);
  });

  it('says when the look is not saved yet', () => {
    expect(garageHtml(look, 'helmet', look)).not.toContain('Not saved yet');
    expect(garageHtml({ ...look, helmet: '#123456' }, 'helmet', look)).toContain('Not saved yet');
    // The same look written another way: wheels nobody chose follow the frame.
    expect(sameLook({ ...look, bike: 'zentra', wheelBrand: undefined }, { ...look, bike: 'zentra', wheelBrand: 'zentra' })).toBe(true);
    expect(sameLook({ ...look, frameText: undefined }, look)).toBe(true);
    expect(sameLook({ ...look, bike: 'zentra' }, look)).toBe(false);
  });
});
