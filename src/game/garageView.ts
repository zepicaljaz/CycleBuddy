import { esc } from '../ui/dom';
import { BRANDS, decalColor, type BikeBrand, type BrandSpec } from '../world/bikes';
import type { RiderColors } from '../world/riders';
import { playerKitsHtml } from './playerKits';

/** The Bike and kit screen: jerseys, frame, wheels and the colours that are the rider's to choose. Everything is free. */

export type BikePart = 'frame' | 'wheels';

/** Colours the rider can choose. The jersey, its stripe and the shorts come with the drawn jersey. */
export type PaintKey = 'helmet' | 'frame' | 'frameText' | 'wheels' | 'shoes' | 'skin';

export const PAINT_FIELDS: readonly { key: PaintKey; label: string }[] = [
  { key: 'helmet', label: 'Helmet' },
  { key: 'frame', label: 'Bike frame' },
  { key: 'frameText', label: 'Text on the frame' },
  { key: 'wheels', label: 'Wheels' },
  { key: 'shoes', label: 'Shoes' },
  { key: 'skin', label: 'Skin tone' },
];

/** The colour as it shows on the bike. Text nobody chose a colour for takes one that reads on the frame. */
export const paintOf = (colors: RiderColors, key: PaintKey): string => colors[key] ?? decalColor(colors.frame, colors.jerseyAccent);

export function wheelLabel(spec: BrandSpec): string {
  const mm = Math.round(spec.rim * 1000);
  return spec.gumwall ? `${mm} mm gumwall` : `${mm} mm rims`;
}

/** The brand on the bike for a part. */
export const partOn = (colors: RiderColors, part: BikePart): BikeBrand => (part === 'frame' ? colors.bike : colors.wheelBrand ?? colors.bike);

function partRows(colors: RiderColors, part: BikePart): string {
  const on = partOn(colors, part);
  return BRANDS.map((b) => {
    const font = `font:${b.font.replace(/\d+px/, '18px')};letter-spacing:${(b.spacing / 48).toFixed(2)}px`;
    return `<button type="button" class="part-row" data-part="${part}" data-id="${b.id}" aria-pressed="${b.id === on}"><b style="${font}">${esc(b.name)}</b><span>${esc(part === 'frame' ? b.model : wheelLabel(b))}</span><em>${b.id === on ? 'Equipped' : ''}</em></button>`;
  }).join('');
}

/** What the last part picked is. */
function partNote(colors: RiderColors, part: BikePart | null): string {
  if (!part) return '';
  const brand = BRANDS.find((b) => b.id === partOn(colors, part))!;
  const copy = part === 'frame' ? `${brand.model}. ${brand.blurb}` : `${wheelLabel(brand)}. These wheels fit any frame.`;
  return `<div class="part-note"><b>${esc(brand.name)} ${part}</b><span class="muted small">${esc(copy)}</span></div>`;
}

/** The screen under its title. `picked` is the part chosen last. */
export function garageHtml(colors: RiderColors, picked: BikePart | null): string {
  return `
      <div class="panel-body">
        <h3>Jerseys</h3>
        ${playerKitsHtml(colors.kit)}
        <h3>Frame</h3>
        <div class="part-list">${partRows(colors, 'frame')}</div>
        <h3>Wheels</h3>
        <div class="part-list">${partRows(colors, 'wheels')}</div>
        <h3>Colours</h3>
        <div class="color-grid">
          ${PAINT_FIELDS.map((f) => `<label class="color-field"><span>${f.label}</span><input type="color" data-color="${f.key}" value="${paintOf(colors, f.key)}" /></label>`).join('')}
        </div>
        <div class="row-buttons"><button class="btn" id="random-colors" type="button">Random colours</button></div>
      </div>
      <div class="panel-foot stack">${partNote(colors, picked)}<div class="part-actions"><button class="btn primary" id="save-garage" type="button">Save look</button></div></div>`;
}
