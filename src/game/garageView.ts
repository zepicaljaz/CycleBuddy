import { esc } from '../ui/dom';
import { BRANDS, decalColor, type BikeBrand, type BrandSpec } from '../world/bikes';
import type { RiderColors } from '../world/riders';
import { LOCK } from '../ui/premium';
import { playerKitById, playerKitsHtml } from './playerKits';
import { brandOpen, kitOpen } from './premium';

/** The Bike and kit screen: jerseys, frame, wheels and the colours that are the rider's to choose. What needs Premium has a lock: it can be tried on, not saved. */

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

const PARTS: readonly BikePart[] = ['frame', 'wheels'];
const partName = (colors: RiderColors, part: BikePart): string => `${BRANDS.find((b) => b.id === partOn(colors, part))!.name} ${part}`;

/** What `look` has that needs Premium and the rider did not already have (`from`): tried on, not to be saved. */
export function lockedParts(look: RiderColors, from: RiderColors): string[] {
  return [
    ...(look.kit !== from.kit && !kitOpen(look.kit) ? [`${playerKitById(look.kit)?.name ?? ''} jersey`] : []),
    ...PARTS.filter((part) => partOn(look, part) !== partOn(from, part) && !brandOpen(partOn(look, part))).map((part) => partName(look, part)),
  ];
}

/** The Premium parts the rider had and `look` no longer has: gone for good without Premium. */
export const leavingParts = (look: RiderColors, from: RiderColors): string[] => lockedParts(from, look);

/** The Premium parts the rider still has from before. Decided 2026-12-30: they stay until changed. */
export function keptParts(look: RiderColors, from: RiderColors): string[] {
  return [
    ...(look.kit === from.kit && !kitOpen(from.kit) ? [`${playerKitById(from.kit)?.name ?? ''} jersey`] : []),
    ...PARTS.filter((part) => partOn(look, part) === partOn(from, part) && !brandOpen(partOn(from, part))).map((part) => partName(from, part)),
  ];
}

function partRows(colors: RiderColors, part: BikePart, from: RiderColors): string {
  const on = partOn(colors, part);
  return BRANDS.map((b) => {
    const font = `font:${b.font.replace(/\d+px/, '18px')};letter-spacing:${(b.spacing / 48).toFixed(2)}px`;
    const locked = !brandOpen(b.id) && b.id !== partOn(from, part);
    return `<button type="button" class="part-row${locked ? ' locked' : ''}" data-part="${part}" data-id="${b.id}" aria-pressed="${b.id === on}"><b style="${font}">${esc(b.name)}</b><span>${esc(part === 'frame' ? b.model : wheelLabel(b))}</span><em>${locked ? LOCK : b.id === on ? 'Equipped' : ''}</em></button>`;
  }).join('');
}

/** What the last part picked is. */
function partNote(colors: RiderColors, part: BikePart | null): string {
  if (!part) return '';
  const brand = BRANDS.find((b) => b.id === partOn(colors, part))!;
  const copy = part === 'frame' ? `${brand.model}. ${brand.blurb}` : `${wheelLabel(brand)}. These wheels fit any frame.`;
  return `<div class="part-note"><b>${esc(brand.name)} ${part}</b><span class="muted small">${esc(copy)}</span></div>`;
}

/** The screen under its title. `picked` is the part chosen last, `from` the look the rider came in with. */
export function garageHtml(colors: RiderColors, picked: BikePart | null, from: RiderColors = colors): string {
  return `
      <div class="panel-body">
        <h3>Jerseys</h3>
        ${playerKitsHtml(colors.kit, (id) => !kitOpen(id) && id !== from.kit)}
        <h3>Frame</h3>
        <div class="part-list">${partRows(colors, 'frame', from)}</div>
        <h3>Wheels</h3>
        <div class="part-list">${partRows(colors, 'wheels', from)}</div>
        <h3>Colours</h3>
        <div class="color-grid">
          ${PAINT_FIELDS.map((f) => `<label class="color-field"><span>${f.label}</span><input type="color" data-color="${f.key}" value="${paintOf(colors, f.key)}" /></label>`).join('')}
        </div>
        <div class="row-buttons"><button class="btn" id="random-colors" type="button">Random colours</button></div>
      </div>
      <div class="panel-foot stack"><div class="lock-slot"></div>${partNote(colors, picked)}<div class="part-actions"><button class="btn primary" id="save-garage" type="button">Save look</button></div></div>`;
}
