/** Pictures of the drawn team kits, front view (baked by scripts/kits/bake.mjs). The Career screens and the site's /career page show them. */
const PICTURES = import.meta.glob('../assets/kits/figures/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** The address of a team's picture, or undefined for a team without a drawn kit. */
export const teamPicture = (teamId: string): string | undefined => PICTURES[`../assets/kits/figures/${teamId}.webp`];
