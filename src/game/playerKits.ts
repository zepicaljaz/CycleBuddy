import type { RiderColors } from '../world/riders';

/*
 * The player's own drawn jerseys, for every mode but Career (there you ride in your team's kit).
 * Picked in Bike and kit. The drawings are in playerKitArt.ts, playerKitArtMore.ts and
 * playerKitArtCraft.ts; the game loads the images baked from them (src/assets/kits/own/, scripts/kits/bake.mjs).
 * Every name on them is invented, and none is a sponsor of a Career team.
 */

/** The colours a drawn jersey brings along: what is not on the drawing, and what shows until it has loaded. */
type Outfit = Pick<RiderColors, 'jersey' | 'jerseyAccent' | 'shorts' | 'helmet' | 'frame' | 'wheels' | 'shoes'>;

export interface PlayerKit {
  id: string;
  name: string;
  /** Who is on the jersey, main sponsor first. */
  sponsors: string;
  outfit: Outfit;
}

const kit = (
  id: string, name: string, sponsors: string,
  jersey: string, jerseyAccent: string, shorts: string, helmet: string, frame: string, wheels: string, shoes: string,
): PlayerKit => ({ id, name, sponsors, outfit: { jersey, jerseyAccent, shorts, helmet, frame, wheels, shoes } });

// server/profile.js keeps the same list of ids: a new jersey goes there too, or the account drops it.
export const PLAYER_KITS: readonly PlayerKit[] = [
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
  kit('comic', 'Comic', 'Blimzap fizz · Inkwhomp comics', '#ffd21f', '#ee2f2a', '#15141a', '#ffd21f', '#1fb5ea', '#15141a', '#fffdf3'),
  kit('octopus', 'Octopus', 'Octavello diving gear · Brinwhistle', '#22b5b3', '#ff6f4d', '#07323f', '#ff6f4d', '#118093', '#0a2a35', '#ffe0cc'),
  kit('glass', 'Stained glass', 'Vetralune windows · Leadwyn', '#1f3fc4', '#ffb01f', '#1d1733', '#7a2ea8', '#d3173a', '#17131f', '#ffb01f'),
  kit('knit', 'Knit', 'Garnvika yarn · Vottelund mittens', '#c5202e', '#f7eeda', '#14503f', '#c5202e', '#14503f', '#1c2622', '#f7eeda'),
  kit('kintsugi', 'Kintsugi', 'Mendoro tableware · Glazewick', '#15181f', '#dba83c', '#101319', '#15181f', '#dba83c', '#15181f', '#f1e8d6'),
];

export const playerKitById = (id: string | undefined): PlayerKit | undefined => (id ? PLAYER_KITS.find((k) => k.id === id) : undefined);

/** Puts a drawn jersey on, with its shorts, helmet, shoes and paint. Skin and the bike's brand stay. */
export function wearPlayerKit(colors: RiderColors, id: string): RiderColors {
  const pick = playerKitById(id);
  return pick ? { ...colors, ...pick.outfit, kit: pick.id } : colors;
}

/** Colours that are on the drawing: choosing one of these takes the drawn jersey off. */
const DRAWN: readonly (keyof RiderColors)[] = ['jersey', 'jerseyAccent', 'shorts'];

/** Changes some colours. A plain jersey, stripe or shorts colour replaces the drawn jersey. */
export function paintColors(colors: RiderColors, change: Partial<RiderColors>): RiderColors {
  const next = { ...colors, ...change };
  if (DRAWN.some((key) => change[key] !== undefined)) delete next.kit;
  return next;
}

/** Takes the drawn jersey off: back to the look from before it, or to its own plain colours. */
export function takeOffPlayerKit(colors: RiderColors, before: RiderColors | null): RiderColors {
  const next = before ? { ...before, skin: colors.skin, bike: colors.bike, wheelBrand: colors.wheelBrand } : { ...colors };
  delete next.kit;
  return next;
}

/** Pictures of the jerseys, front view (baked by scripts/kits/bake.mjs). */
const FIGURES = import.meta.glob('../assets/kits/own/figures/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const playerKitPicture = (id: string | undefined): string | undefined => (playerKitById(id) ? FIGURES[`../assets/kits/own/figures/${id}.webp`] : undefined);

/** The jerseys on the Bike and kit screen. `worn` is the drawn jersey the rider has on, if any. */
export function playerKitsHtml(worn: string | undefined): string {
  const now = playerKitById(worn);
  return `
    <div class="jersey-rail">
      ${PLAYER_KITS.map((k) => `<button type="button" class="jersey-pick" data-jersey="${k.id}" aria-pressed="${k === now}"><img src="${playerKitPicture(k.id) ?? ''}" alt="" width="216" height="288" decoding="async"><span>${k.name}</span></button>`).join('')}
    </div>
    <p class="muted small" id="jersey-note">${jerseyNote(worn)}</p>`;
}

export function jerseyNote(worn: string | undefined): string {
  const now = playerKitById(worn);
  return now
    ? `${now.name}: ${now.sponsors}. Choose it again to take it off.`
    : 'You wear these in every mode but Career, where you ride in your team\'s jersey.';
}
