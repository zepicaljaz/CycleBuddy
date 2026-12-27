import { describe, expect, it } from 'vitest';
import { BRANDS } from '../world/bikes';
import { DEFAULT_COLORS } from '../world/riders';
import { garageHtml, PAINT_FIELDS, paintOf } from './garageView';
import { DEFAULT_KIT, wearPlayerKit } from './playerKits';

const look = wearPlayerKit(DEFAULT_COLORS, DEFAULT_KIT.id);

describe('Bike and kit', () => {
  it('has nothing to buy: every frame and wheelset is there to put on', () => {
    const html = garageHtml(look, null);
    expect(html.match(/data-part="frame"/g)).toHaveLength(BRANDS.length);
    expect(html.match(/data-part="wheels"/g)).toHaveLength(BRANDS.length);
    expect(html).not.toMatch(/coin|buy|locked|owned/i);
    expect(html).not.toMatch(/undefined|NaN/);
  });

  it('offers the colours that are not on the jersey, and the text on the frame', () => {
    expect(PAINT_FIELDS.map((f) => f.key)).toEqual(['helmet', 'frame', 'frameText', 'wheels', 'shoes', 'skin']);
    const html = garageHtml(look, null);
    expect(html.match(/type="color"/g)).toHaveLength(6);
    for (const f of PAINT_FIELDS) expect(html).toContain(`data-color="${f.key}" value="${look[f.key] ?? paintOf(look, f.key)}"`);
  });

  it('shows text nobody coloured in one that reads on the frame', () => {
    expect(paintOf({ ...look, frame: '#ffffff', jerseyAccent: '#ffffff' }, 'frameText')).toBe('#141518');
    expect(paintOf({ ...look, frame: '#000000', jerseyAccent: '#000000' }, 'frameText')).toBe('#ffffff');
    expect(paintOf({ ...look, frameText: '#ff0000' }, 'frameText')).toBe('#ff0000');
  });

  it('marks what is on the bike and says what the last part is', () => {
    const html = garageHtml({ ...look, bike: 'zentra', wheelBrand: 'nordvik' }, 'wheels');
    expect(html).toContain('data-part="frame" data-id="zentra" aria-pressed="true"');
    expect(html).toContain('data-part="wheels" data-id="nordvik" aria-pressed="true"');
    expect(html.match(/Equipped/g)).toHaveLength(2);
    expect(html).toContain('NORDVIK wheels');
  });
});
