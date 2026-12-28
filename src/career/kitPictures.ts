/** Pictures of the drawn team kits, front view (baked by scripts/kits/bake.mjs). The Career screens and the site's /career page show them. */
const PICTURES = import.meta.glob('../assets/kits/figures/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
/** The two champion's jerseys, front view. Taken once from `/kits.html?champions`; the bake does not write them. */
const CHAMPIONS = import.meta.glob('../assets/kits/lead/figures/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** The address of a team's picture, or undefined for a team without a drawn kit. */
export const teamPicture = (teamId: string): string | undefined => PICTURES[`../assets/kits/figures/${teamId}.webp`];

/** The address of a champion's jersey: `champworld` or `champeuro`. */
export const championPicture = (id: 'champworld' | 'champeuro'): string => CHAMPIONS[`../assets/kits/lead/figures/${id}.webp`];
