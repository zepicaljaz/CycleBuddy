/** The glasses a rider can choose from. Only names here, no 3D: the website reads this too. The models: riderGlasses.ts. */
export type GlassesId = 'vento' | 'cornice' | 'arco' | 'lama' | 'duetto';

export interface GlassesInfo {
  id: GlassesId;
  name: string;
  blurb: string;
}

// server/profile.js keeps the same list of ids: a new pair goes there too, or the account drops it.
export const GLASSES: readonly GlassesInfo[] = [
  { id: 'cornice', name: 'Cornice', blurb: 'Full frame all round the lens' },
  { id: 'vento', name: 'Vento', blurb: 'Half frame, air slots over the lens' },
  { id: 'arco', name: 'Arco', blurb: 'Extra tall lens under a thin bar' },
  { id: 'lama', name: 'Lama', blurb: 'No frame, cut lens with side vents' },
  { id: 'duetto', name: 'Duetto', blurb: 'Two lenses in a sculpted frame' },
];

/** What everybody wears who never chose. The first one is the free pair (`FREE_GLASSES` in site/offer.ts). */
export const FIRST_GLASSES: GlassesId = GLASSES[0].id;

/** The pair on a look: one that exists, or the first. */
export const wornGlasses = (id: string | undefined): GlassesInfo => GLASSES.find((g) => g.id === id) ?? GLASSES[0];
