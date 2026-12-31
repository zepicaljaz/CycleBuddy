import { LOCK } from '../ui/premium';
import { esc } from '../ui/dom';
import { SKINS } from '../ai/names';
import { BRAND_IDS, brandSpec } from '../world/bikes';
import { GLASSES } from '../world/glasses';
import { HELMETS } from '../world/helmets';
import { DEFAULT_COLORS, type RiderColors } from '../world/riders';

/*
 * The player's own drawn jerseys, for every mode but Career (there you ride in your team's kit).
 * The other riders in Free ride and Training wear them too.
 * Picked in Bike and kit. The drawings are in playerKitArt.ts, playerKitArtMore.ts,
 * playerKitArtCraft.ts, playerKitArtClub.ts and playerKitArtStarter.ts; the game loads the images baked from them (src/assets/kits/own/, scripts/kits/bake.mjs).
 * Every name on them is invented or CycleBuddy's own, and none is a sponsor of a Career team.
 */

/** The colours a drawn jersey brings along: what is not on the drawing, and what shows until it has loaded. */
type Outfit = Pick<RiderColors, 'jersey' | 'jerseyAccent' | 'shorts' | 'helmet' | 'frame' | 'wheels' | 'shoes'>;

export interface PlayerKit {
  id: string;
  name: string;
  /** Who is on the jersey, main sponsor first. For a club kit, what the club is. */
  sponsors: string;
  outfit: Outfit;
}

const kit = (
  id: string, name: string, sponsors: string,
  jersey: string, jerseyAccent: string, shorts: string, helmet: string, frame: string, wheels: string, shoes: string,
): PlayerKit => ({ id, name, sponsors, outfit: { jersey, jerseyAccent, shorts, helmet, frame, wheels, shoes } });

// server/profile.js keeps the same list of ids: a new jersey goes there too, or the account drops it.
export const PLAYER_KITS: readonly PlayerKit[] = [
  // The first one is what a new rider wears.
  kit('starter', 'CycleBuddy', 'Starter jersey', '#f07a2c', '#2d2f32', '#2d2f32', '#f3f2f0', '#f07a2c', '#232528', '#f3f2f0'),
  kit('aero', 'Aero Club', 'Monochrome', '#e5e4df', '#18191b', '#151617', '#e5e4df', '#18191b', '#17181a', '#f6f6f3'),
  kit('melon', 'Melon', 'Zumello juices · Rindaro', '#f9564b', '#1d6b3e', '#123f2a', '#f9564b', '#1d6b3e', '#20232a', '#f3f8df'),
  kit('koi', 'Koi', 'Tanshiro garden pumps · Ponderly', '#f4f0e8', '#e8431f', '#1d2230', '#f4f0e8', '#e8431f', '#1d2230', '#f4f0e8'),
  kit('seventies', 'Seventies', 'Vellutone hi-fi · Tastalina', '#f2e0bd', '#d9652a', '#4a281c', '#f2e0bd', '#d9652a', '#3a221a', '#4a281c'),
  kit('contour', 'Contour', 'Cairnfold maps · Tarnlight', '#2b6b45', '#ff7a2e', '#12291e', '#2f7449', '#ff7a2e', '#1b2420', '#eef3e4'),
  kit('mintchip', 'Mint chip', 'Gelatorre · Waffolino', '#a5e3cc', '#3d2218', '#3d2218', '#a5e3cc', '#3d2218', '#2b1a13', '#f6ead2'),
  kit('azulejo', 'Azulejo', 'Fornazul tiles · Barroluz', '#2450b8', '#f6f7f4', '#17337f', '#f6f7f4', '#2450b8', '#1a2340', '#f6f7f4'),
  kit('terrazzo', 'Terrazzo', 'Terramosa floors · Groutello', '#c4b0ea', '#ff7d66', '#3c1f4d', '#c4b0ea', '#5b2a6e', '#2a1a35', '#faf6ff'),
  kit('sunset', 'Sunset', 'Voltamar synths · Palmatron', '#f0447a', '#ffc23d', '#1c1040', '#5a1f86', '#f0447a', '#1c1040', '#ffb13d'),
  kit('dazzle', 'Dazzle', 'Flimmra · Skewlab', '#17181b', '#e4ff2b', '#101114', '#e4ff2b', '#17181b', '#17181b', '#f6f7f8'),
  kit('aurora', 'Aurora', 'Nattsken lamps · Frostlinja', '#132343', '#4ff0a8', '#0b1122', '#16264a', '#3fdc9c', '#141a2c', '#e9f6f4'),
  kit('kintsugi', 'Kintsugi', 'Mendoro tableware · Glazewick', '#15181f', '#dba83c', '#101319', '#15181f', '#dba83c', '#15181f', '#f1e8d6'),
  // The other club kits. The name of a club kit is the club's, and it is the only name on it.
  kit('roast', 'Roast & Ride', 'Masters club', '#20304a', '#c0663f', '#19273d', '#20304a', '#c0663f', '#1a2233', '#f2efe8'),
  kit('nordic', 'Vélo Nordic', 'Cycling club', '#566268', '#245f4c', '#303d44', '#e4e3de', '#245f4c', '#1e2528', '#e4e3de'),
  kit('summit', 'Summit Amateurs', 'Climbing club', '#1a4e38', '#c6a77b', '#151617', '#1a4e38', '#c6a77b', '#1a1c1b', '#f1e9da'),
  kit('metro', 'Metro Crit Club', 'City bakers', '#5b2125', '#eab033', '#141416', '#5b2125', '#eab033', '#18181a', '#f3efe6'),
  kit('coastal', 'Coastal Velo', 'Seaside club', '#1b546e', '#8dbfd4', '#172840', '#8dbfd4', '#1b546e', '#172033', '#eef2f3'),
  kit('strada', 'Strada Club', 'Cycling club', '#caaf86', '#5a2340', '#491d2b', '#5a2340', '#caaf86', '#26151b', '#f4ecdd'),
];

export const playerKitById = (id: string | undefined): PlayerKit | undefined => (id ? PLAYER_KITS.find((k) => k.id === id) : undefined);

/** What a new rider wears, and one whose saved look has no drawn jersey. */
export const DEFAULT_KIT = PLAYER_KITS[0];
/** What a new rider wore before: installs nobody touched since still have it. */
const OLD_DEFAULT = 'aero';
export const isFirstJersey = (id: string | undefined): boolean => !id || id === DEFAULT_KIT.id || id === OLD_DEFAULT;

/** Puts a drawn jersey on, with its shorts, helmet, shoes and paint. Skin and the bike's brand stay. */
export function wearPlayerKit(colors: RiderColors, id: string): RiderColors {
  const pick = playerKitById(id);
  if (!pick) return colors;
  const next = { ...colors, ...pick.outfit, kit: pick.id };
  // Back to the colour that reads on this frame.
  delete next.frameText;
  return next;
}

/**
 * A saved look as it is worn now: always in a drawn jersey, on brands that exist. A look from when
 * jerseys had plain colours gets the default jersey and keeps the helmet, bike and shoes it chose.
 */
export function settleLook(colors: RiderColors): RiderColors {
  const bike = brandSpec(colors.bike).id;
  const look = { ...colors, bike, wheelBrand: colors.wheelBrand ? brandSpec(colors.wheelBrand).id : bike };
  if (!GLASSES.some((g) => g.id === look.glasses)) delete look.glasses;
  if (!HELMETS.some((h) => h.id === look.helmetModel)) delete look.helmetModel;
  if (playerKitById(look.kit)) return look;
  const chosen = !look.kit && (['helmet', 'frame', 'wheels', 'shoes'] as const).some((key) => look[key] !== DEFAULT_COLORS[key]);
  if (!chosen) return wearPlayerKit(look, DEFAULT_KIT.id);
  const { jersey, jerseyAccent, shorts } = DEFAULT_KIT.outfit;
  return { ...look, jersey, jerseyAccent, shorts, kit: DEFAULT_KIT.id };
}

/** Another rider out on the road: one of the same jerseys (any, or the one given), on any bike, in any helmet and glasses. */
export function strangerLook(rng: () => number, jersey?: PlayerKit): RiderColors {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];
  const kit = jersey ?? pick(PLAYER_KITS);
  const [bike, wheelBrand] = [pick(BRAND_IDS), pick(BRAND_IDS)];
  // Out of what is already drawn: one more number would change every rider after this one.
  const [k, b, w] = [PLAYER_KITS.indexOf(kit), BRAND_IDS.indexOf(bike), BRAND_IDS.indexOf(wheelBrand)];
  return {
    ...kit.outfit, kit: kit.id, bike, wheelBrand, skin: pick(SKINS),
    glasses: GLASSES[(k + 2 * b + w) % GLASSES.length].id,
    helmetModel: HELMETS[(k + b + 3 * w) % HELMETS.length].id,
  };
}

/** Pictures of the jerseys, front view (baked by scripts/kits/bake.mjs). */
const FIGURES = import.meta.glob('../assets/kits/own/figures/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const playerKitPicture = (id: string | undefined): string | undefined => (playerKitById(id) ? FIGURES[`../assets/kits/own/figures/${id}.webp`] : undefined);

/** The jerseys on the Bike and kit screen. `worn` is the drawn jersey the rider has on, if any; `locked` the ones that need Premium. */
export function playerKitsHtml(worn: string | undefined, locked: (id: string) => boolean = () => false): string {
  const now = playerKitById(worn);
  return `
    <div class="jersey-rail">
      ${PLAYER_KITS.map((k) => `<button type="button" class="jersey-pick${locked(k.id) ? ' locked' : ''}" data-jersey="${k.id}" aria-pressed="${k === now}"><img src="${playerKitPicture(k.id) ?? ''}" alt="" width="216" height="288"><span>${esc(k.name)}</span>${locked(k.id) ? LOCK : ''}</button>`).join('')}
    </div>`;
}

/** What is on the jersey and what it brings along, as plain text. */
export function jerseyNote(worn: string | undefined): string {
  const now = playerKitById(worn);
  return now
    ? `${now.sponsors}. A jersey also sets the helmet, shoe and bike colours that go with it. You can change those after.`
    : 'You wear these in every mode but Career, where you ride in your team\'s jersey.';
}
