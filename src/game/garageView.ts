import { esc } from '../ui/dom';
import { BRANDS, decalColor, type BikeBrand, type BrandSpec } from '../world/bikes';
import { GLASSES, wornGlasses } from '../world/glasses';
import { HELMETS, wornHelmet } from '../world/helmets';
import type { RiderColors } from '../world/riders';
import { LOCK } from '../ui/premium';
import { SKINS } from '../ai/names';
import { GARAGE_PART_IDS, GARAGE_PARTS, type GaragePart } from './garageParts';
import { jerseyNote, playerKitById, playerKitPicture, playerKitsHtml } from './playerKits';
import { brandOpen, glassesOpen, helmetOpen, kitOpen } from './premium';

/**
 * The Bike and kit page: the list of everything the rider can change, always all in view, and beside
 * it the choices for the one part that is open. A colour sits with its part. What needs Premium has a
 * lock: it can be tried on, not saved. Styles: ui/garage.css.
 */

export type BikePart = 'frame' | 'wheels';

/** Colours the rider can choose. The jersey, its stripe and the shorts come with the drawn jersey. */
export type PaintKey = 'helmet' | 'glassesFrame' | 'glassesLens' | 'frame' | 'frameText' | 'wheels' | 'shoes' | 'skin';

/** Colours that are there without choosing one, and what the way back to that is called. */
const AUTO: Partial<Record<PaintKey, string>> = { frameText: 'Automatic', glassesFrame: 'Original', glassesLens: 'Original' };

/** The colours that go with each part. */
export const PART_PAINTS: Record<GaragePart, readonly { key: PaintKey; label: string }[]> = {
  jersey: [],
  helmet: [{ key: 'helmet', label: 'Helmet colour' }],
  glasses: [{ key: 'glassesFrame', label: 'Frame colour' }, { key: 'glassesLens', label: 'Lens colour' }],
  shoes: [{ key: 'shoes', label: 'Shoe colour' }],
  skin: [{ key: 'skin', label: 'Skin tone' }],
  frame: [{ key: 'frame', label: 'Frame colour' }, { key: 'frameText', label: 'Text on the frame' }],
  wheels: [{ key: 'wheels', label: 'Wheel colour' }],
};

/** Ready colours beside the jersey's own. Random colours picks from these too. */
export const PALETTE = ['#f3f2f0', '#9aa0a6', '#18191b', '#c8202f', '#f07a2c', '#ffc23d', '#2f8f4e', '#4ff0a8', '#2b8fd6', '#1f3f9a', '#6a2f8f', '#f0447a'] as const;

/** The colour as it shows on the bike. Text nobody chose a colour for takes one that reads on the frame, glasses have their own. */
export function paintOf(colors: RiderColors, key: PaintKey): string {
  const own = wornGlasses(colors.glasses);
  return colors[key] ?? (key === 'glassesFrame' ? own.frame : key === 'glassesLens' ? own.lens : decalColor(colors.frame, colors.jerseyAccent));
}

export function wheelLabel(spec: BrandSpec): string {
  const mm = Math.round(spec.rim * 1000);
  return spec.gumwall ? `${mm} mm gumwall` : `${mm} mm rims`;
}

/** The brand on the bike for a part. */
export const partOn = (colors: RiderColors, part: BikePart): BikeBrand => (part === 'frame' ? colors.bike : colors.wheelBrand ?? colors.bike);

const PARTS: readonly BikePart[] = ['frame', 'wheels'];
const glassesName = (look: RiderColors): string => `${wornGlasses(look.glasses).name} glasses`;
const sameGlasses = (a: RiderColors, b: RiderColors): boolean => wornGlasses(a.glasses) === wornGlasses(b.glasses);
const helmetName = (look: RiderColors): string => `${wornHelmet(look.helmetModel).name} helmet`;
const sameHelmet = (a: RiderColors, b: RiderColors): boolean => wornHelmet(a.helmetModel) === wornHelmet(b.helmetModel);
const partName = (colors: RiderColors, part: BikePart): string => `${BRANDS.find((b) => b.id === partOn(colors, part))!.name} ${part}`;

/** What `look` has that needs Premium and the rider did not already have (`from`): tried on, not to be saved. */
export function lockedParts(look: RiderColors, from: RiderColors): string[] {
  return [
    ...(look.kit !== from.kit && !kitOpen(look.kit) ? [`${playerKitById(look.kit)?.name ?? ''} jersey`] : []),
    ...(!sameHelmet(look, from) && !helmetOpen(wornHelmet(look.helmetModel).id) ? [helmetName(look)] : []),
    ...(!sameGlasses(look, from) && !glassesOpen(wornGlasses(look.glasses).id) ? [glassesName(look)] : []),
    ...PARTS.filter((part) => partOn(look, part) !== partOn(from, part) && !brandOpen(partOn(look, part))).map((part) => partName(look, part)),
  ];
}

/** The Premium parts the rider had and `look` no longer has: gone for good without Premium. */
export const leavingParts = (look: RiderColors, from: RiderColors): string[] => lockedParts(from, look);

/** The Premium parts the rider still has from before. Decided 2026-12-30: they stay until changed. */
export function keptParts(look: RiderColors, from: RiderColors): string[] {
  return [
    ...(look.kit === from.kit && !kitOpen(from.kit) ? [`${playerKitById(from.kit)?.name ?? ''} jersey`] : []),
    ...(sameHelmet(look, from) && !helmetOpen(wornHelmet(from.helmetModel).id) ? [helmetName(from)] : []),
    ...(sameGlasses(look, from) && !glassesOpen(wornGlasses(from.glasses).id) ? [glassesName(from)] : []),
    ...PARTS.filter((part) => partOn(look, part) === partOn(from, part) && !brandOpen(partOn(from, part))).map((part) => partName(from, part)),
  ];
}

/** "A, B and C". */
export const listOf = (parts: string[]): string => parts.join(', ').replace(/, ([^,]*)$/, ' and $1');
/** Whether to say "them": several parts, or a pair of glasses. */
export const isPlural = (parts: string[]): boolean => parts.length > 1 || !!parts[0]?.endsWith('glasses');

/** Whether two looks are the same on the road. Wheels nobody chose follow the frame; a helmet and glasses nobody chose are the first ones. */
export function sameLook(a: RiderColors, b: RiderColors): boolean {
  if (partOn(a, 'wheels') !== partOn(b, 'wheels') || !sameGlasses(a, b) || !sameHelmet(a, b)) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)] as (keyof RiderColors)[]);
  keys.delete('wheelBrand');
  keys.delete('glasses');
  keys.delete('helmetModel');
  return [...keys].every((key) => a[key] === b[key]);
}

/** Pictures of the glasses and helmets (baked by `node scripts/kits/bake.mjs glasses`, and `helmets`). */
const PICTURES = import.meta.glob(['../assets/glasses/*.webp', '../assets/helmets/*.webp'], { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const glassesPicture = (id: string): string | undefined => PICTURES[`../assets/glasses/${id}.webp`];
export const helmetPicture = (id: string): string | undefined => PICTURES[`../assets/helmets/${id}.webp`];

const brandOf = (colors: RiderColors, part: BikePart): BrandSpec => BRANDS.find((b) => b.id === partOn(colors, part))!;

/** One line of the list: the part, what is on now, and its picture or colours. */
function listRow(colors: RiderColors, id: GaragePart, open: GaragePart): string {
  const brand = id === 'frame' || id === 'wheels' ? brandOf(colors, id) : null;
  const now = id === 'jersey' ? playerKitById(colors.kit)?.name ?? ''
    : id === 'glasses' ? `${wornGlasses(colors.glasses).name}, colours`
    : id === 'helmet' ? `${wornHelmet(colors.helmetModel).name}, colour`
    : !brand ? 'Colour'
      : id === 'frame' ? `${brand.name[0]}${brand.name.slice(1).toLowerCase()}, colours` : `${Math.round(brand.rim * 1000)} mm, colour`;
  const mark = id === 'jersey'
    ? `<img src="${playerKitPicture(colors.kit) ?? ''}" alt="" width="39" height="52">`
    : `<span class="bk-dots">${PART_PAINTS[id].map((f) => `<i data-dot="${f.key}" style="background:${paintOf(colors, f.key)}"></i>`).join('')}</span>`;
  return `<button class="bk-part" type="button" data-open="${id}" aria-current="${id === open}"><span class="bk-now"><b>${GARAGE_PARTS[id].title}</b><small>${esc(now)}</small></span>${mark}</button>`;
}

function listHtml(colors: RiderColors, open: GaragePart): string {
  const group = (name: 'Rider' | 'Bike') => `<h3>${name}</h3>${GARAGE_PART_IDS.filter((id) => GARAGE_PARTS[id].group === name).map((id) => listRow(colors, id, open)).join('')}`;
  return `<nav class="bk-parts" aria-label="What to change"><h2>Bike and kit</h2>${group('Rider')}${group('Bike')}</nav>`;
}

function swatches(colors: RiderColors, key: PaintKey, choice: readonly string[]): string {
  const on = paintOf(colors, key).toLowerCase();
  return `<div class="bk-swatches">${choice.map((c) => `<button class="bk-swatch" type="button" data-paint="${key}" data-value="${c}" aria-label="${c}" aria-pressed="${c.toLowerCase() === on}" style="background:${c}"></button>`).join('')}</div>`;
}

/** The jersey's own colours, then more colours, then a box for any other. */
function paintHtml(colors: RiderColors, key: PaintKey, label: string, titled: boolean): string {
  const auto = AUTO[key] && colors[key] ? `<button class="bk-auto" type="button" data-auto="${key}">${AUTO[key]}</button>` : '';
  const outfit = playerKitById(colors.kit)?.outfit;
  const own = outfit ? [...new Set([outfit.jersey, outfit.jerseyAccent, outfit.shorts])] : [];
  const choice = key === 'skin'
    ? swatches(colors, key, SKINS)
    : `${own.length ? `<div class="bk-own"><p class="bk-from">From your jersey</p>${swatches(colors, key, own)}</div>` : ''}<p class="bk-from">More colours</p>${swatches(colors, key, PALETTE)}`;
  return `<div class="bk-paint">${titled ? `<div class="bk-sub"><h3>${label}</h3>${auto}</div>` : ''}${choice}
    <label class="bk-any"><input type="color" data-color="${key}" value="${paintOf(colors, key)}">Any other colour</label></div>`;
}

function brandRows(colors: RiderColors, part: BikePart, from: RiderColors): string {
  const on = partOn(colors, part);
  return `<div class="bk-rows">${BRANDS.map((b) => {
    const font = `font:${b.font.replace(/\d+px/, '22px')};letter-spacing:${(b.spacing / 40).toFixed(2)}px`;
    const locked = !brandOpen(b.id) && b.id !== partOn(from, part);
    return `<button type="button" class="bk-row${locked ? ' locked' : ''}" data-part="${part}" data-id="${b.id}" aria-pressed="${b.id === on}"${part === 'frame' ? ` title="${esc(`${b.model}. ${b.blurb}`)}"` : ''}><b style="${font}">${esc(b.name)}</b><span>${esc(part === 'frame' ? b.line : wheelLabel(b))}</span><em>${locked ? LOCK : b.id === on ? 'On your bike' : ''}</em></button>`;
  }).join('')}</div>`;
}

/** Things to wear with a picture of each: `hook` is the attribute a click is known by. */
function wearRows<T extends { id: string; name: string; blurb: string }>(hook: string, list: readonly T[], on: T, had: T, open: (id: string) => boolean, picture: (id: string) => string | undefined): string {
  return `<div class="bk-rows is-pictures">${list.map((x) => {
    const locked = !open(x.id) && x !== had;
    return `<button type="button" class="bk-row${locked ? ' locked' : ''}" ${hook}="${x.id}" aria-pressed="${x === on}"><img src="${picture(x.id) ?? ''}" alt="" width="132" height="74"><span><b>${x.name}</b>${x.blurb}</span><em>${locked ? LOCK : x === on ? 'Wearing' : ''}</em></button>`;
  }).join('')}</div>`;
}

const helmetRows = (colors: RiderColors, from: RiderColors): string =>
  wearRows('data-helmet', HELMETS, wornHelmet(colors.helmetModel), wornHelmet(from.helmetModel), helmetOpen, helmetPicture);
const glassesRows = (colors: RiderColors, from: RiderColors): string =>
  wearRows('data-glasses', GLASSES, wornGlasses(colors.glasses), wornGlasses(from.glasses), glassesOpen, glassesPicture);

const LEAD: Record<GaragePart, string> = {
  jersey: '',
  helmet: 'On in every ride. In Career, in your team\'s colour.',
  glasses: 'You keep them on in every ride, Career too.',
  shoes: '',
  skin: 'For your face, arms and legs.',
  frame: 'Every bike rides the same. Pick the one you like.',
  wheels: 'These wheels fit any frame, and all roll the same.',
};

function choicesHtml(colors: RiderColors, part: GaragePart, from: RiderColors): string {
  const title = `<h2>${GARAGE_PARTS[part].title}</h2>`;
  if (part === 'jersey') {
    return `${title}<p class="bk-lead"><b>${esc(playerKitById(colors.kit)?.name ?? '')}.</b> ${esc(jerseyNote(colors.kit))}</p>${playerKitsHtml(colors.kit, (id) => !kitOpen(id) && id !== from.kit)}`;
  }
  const rows = part === 'frame' || part === 'wheels' ? brandRows(colors, part, from) : part === 'glasses' ? glassesRows(colors, from) : part === 'helmet' ? helmetRows(colors, from) : '';
  // Under a list the colours need a title of their own.
  return `${title}<p class="bk-lead">${LEAD[part]}</p>${rows}${PART_PAINTS[part].map((f) => paintHtml(colors, f.key, f.label, !!rows)).join('')}`;
}

/** Save, or while something from Premium is only tried on, how to open it or take it off. */
function footHtml(colors: RiderColors, from: RiderColors, saved: RiderColors): string {
  const locked = lockedParts(colors, from);
  if (locked.length) {
    return `<div class="panel-foot bk-foot is-trying"><p>You are trying on the ${esc(listOf(locked))}. Premium lets you ride with ${isPlural(locked) ? 'them' : 'it'}.</p><button class="btn" type="button" data-undo>Take off</button><button class="btn primary" type="button" data-unlock>Unlock with Premium</button></div>`;
  }
  const kept = keptParts(colors, from);
  const many = isPlural(kept);
  const line = kept.length ? `<p class="bk-kept">${many ? 'These are' : 'This is'} from Premium: your ${esc(listOf(kept))}. ${many ? 'They stay' : 'It stays'} yours until you change ${many ? 'them' : 'it'}.</p>` : '';
  return `<div class="panel-foot bk-foot">${line}<p id="look-state">${sameLook(colors, saved) ? '' : 'Not saved yet'}</p><button class="btn" id="random-colors" type="button">Random colours</button><button class="btn primary" id="save-garage" type="button">Save look</button></div>`;
}

/**
 * The whole page. `part` is the one that is open, `from` the look the rider came in with (what of it
 * needs Premium stays theirs), `saved` the look as it was last saved.
 */
export function garageHtml(colors: RiderColors, part: GaragePart, from: RiderColors = colors, saved: RiderColors = from): string {
  return `<div class="bk">${listHtml(colors, part)}
      <section class="panel-body bk-body is-${part}" aria-label="${GARAGE_PARTS[part].title}">${choicesHtml(colors, part, from)}</section>
      ${footHtml(colors, from, saved)}</div>`;
}
