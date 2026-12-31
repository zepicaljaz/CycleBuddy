/** The glasses a rider can choose from. Only names here, no 3D: the website reads this too. The models: riderGlasses.ts. */
export type GlassesId = 'vento' | 'cornice' | 'arco' | 'lama' | 'duetto';

export interface GlassesInfo {
  id: GlassesId;
  name: string;
  blurb: string;
  /** Its own colours, worn until others are chosen: the frame, a small part on it, and the middle of the lens. */
  frame: string;
  trim: string;
  lens: string;
}

// server/profile.js keeps the same list of ids: a new pair goes there too, or the account drops it.
export const GLASSES: readonly GlassesInfo[] = [
  { id: 'cornice', name: 'Cornice', blurb: 'Full frame all round', frame: '#f1f2f4', trim: '#f1f2f4', lens: '#3d93ff' },
  { id: 'vento', name: 'Vento', blurb: 'Half frame, air slots', frame: '#141518', trim: '#d9dde2', lens: '#ff7a1f' },
  { id: 'arco', name: 'Arco', blurb: 'Extra tall, thin bar', frame: '#16171a', trim: '#d8ef3c', lens: '#ffd042' },
  { id: 'lama', name: 'Lama', blurb: 'No rim, side vents', frame: '#202227', trim: '#e0522a', lens: '#d7e4f0' },
  { id: 'duetto', name: 'Duetto', blurb: 'Two lenses', frame: '#2b2f36', trim: '#3bd0c4', lens: '#ff5fa0' },
];

/** What everybody wears who never chose. The first one is the free pair (`FREE_GLASSES` in site/offer.ts). */
export const FIRST_GLASSES: GlassesId = GLASSES[0].id;

/** The pair on a look: one that exists, or the first. */
export const wornGlasses = (id: string | undefined): GlassesInfo => GLASSES.find((g) => g.id === id) ?? GLASSES[0];
