/** The helmets a rider can choose from. Only names here, no 3D: the website reads this too. The models: riderHelmet.ts. */
export type HelmetId = 'classico' | 'scafo' | 'cresta' | 'brezza' | 'nido' | 'alveo';

export interface HelmetInfo {
  id: HelmetId;
  name: string;
  blurb: string;
}

// server/profile.js keeps the same list of ids: a new helmet goes there too, or the account drops it.
export const HELMETS: readonly HelmetInfo[] = [
  { id: 'classico', name: 'Classico', blurb: 'Classic, broad vents' },
  { id: 'scafo', name: 'Scafo', blurb: 'Aero, cut-off back' },
  { id: 'cresta', name: 'Cresta', blurb: 'Climbing, open channels' },
  { id: 'brezza', name: 'Brezza', blurb: 'All-round, black lower edge' },
  { id: 'nido', name: 'Nido', blurb: 'Light, many small vents' },
  { id: 'alveo', name: 'Alveo', blurb: 'Half aero, side scoops' },
];

/** What everybody wears who never chose. The first one is the free helmet (`FREE_HELMETS` in site/offer.ts). */
export const FIRST_HELMET: HelmetId = HELMETS[0].id;

/** The helmet on a look: one that exists, or the first. */
export const wornHelmet = (id: string | undefined): HelmetInfo => HELMETS.find((h) => h.id === id) ?? HELMETS[0];
