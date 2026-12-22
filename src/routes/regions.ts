/**
 * Free Ride landscapes. Each loop is in one group, by how the ground looks:
 * green hills (the former High Mountains and Green Hills), limestone hills (the former
 * Limestone Hills and Grasslands), sprucelands, or desert. Domen merged six into four, 2026-12-19.
 * Real roads are a separate category (`REAL_RIDE`); they are not generated loops.
 */

/** The free-ride list of climbs that use a real road, up and back down the same way. */
export const REAL_RIDE = {
  id: 'real',
  name: 'Real climbs',
  /** The Free ride sub-link: /play/free-ride/real-climbs. */
  slug: 'real-climbs',
  line: 'Published climbs on their real roads. Ride up, turn at the top, and come back down the same way.',
  /** Card photo: a bend on Passo Giau, as the game draws it (camera in `src/routes/CLAUDE.md`). */
  image: '/route-previews/real-climbs.jpg',
} as const;
/**
 * The free-ride list of real routes: famous loops ridden on their real roads, with their real
 * names, towns, tunnels and bridges (src/routes/real/loops.ts, `realRouteIds`). Plan:
 * docs/FREE_RIDE_LOOPS.md, list A.
 */
export const REAL_ROUTES = {
  id: 'real-routes',
  name: 'Real routes',
  /** The Free ride sub-link: /play/free-ride/real-routes. */
  slug: 'real-routes',
  line: 'Famous loops on their real roads, with the real passes, villages and tunnels.',
  /** Card photo: Sella Ronda, as the game draws it. */
  image: '/route-previews/real-routes.jpg',
} as const;

export interface RideRegion {
  id: string;
  /** The Free ride and Training sub-link: /play/free-ride/<slug>. */
  slug: string;
  name: string;
  line: string;
  /** Route id whose still is the card photo, unless `image` is set. Always one of `routes`. */
  cover: string;
  /** Card photo when the route still does not show this landscape. */
  image?: string;
  routes: readonly string[];
  /**
   * The landscape ids (the `landscape` of a real loop, `loopIndex.json`) listed here. A region can take
   * several: a loop keeps the nature (trees, colours, rock) of its own landscape, and the menu groups them.
   */
  landscapes: readonly string[];
}

/**
 * Invented loops replaced by real-road loops (2026-12-14 and 2026-12-18). Not offered anywhere a rider picks a road; the definitions stay so
 * old rides and their analytics still open. Career rides the real loops instead (careerLoops.ts, since 2026-12-17).
 */
export const RETIRED_ROUTES: ReadonlySet<string> = new Set(['cielo', 'twins', 'jura', 'savoy', 'hautecombe', 'lombardy', 'apennine', 'argent', 'pyrenees',
  'massif', 'hills', 'ardennes', 'oakwood', 'mistral', 'larch', 'cypress',
  'calobra', 'sicily', 'catalonia', 'andalucia', 'sierra',
  'vosges', 'glenmass', 'canyon', 'badlands', 'highland', 'brittany', 'galicia',
  // 2026-12-18: replaced by real-road loops with the same profile (Dune Sea, 'dunes', is not replaced yet; Mirror Lake stays)
  'alpine', 'provence', 'dolomite', 'riviera', 'lowlands', 'tuscany', 'corsica', 'levante', 'normandy', 'eifel', 'flanders', 'condroz', 'limburg']);

/** The invented loops of a landscape that a rider can pick. */
export function listedRoutes(region: RideRegion): string[] {
  return region.routes.filter((id) => !RETIRED_ROUTES.has(id));
}

export const RIDE_REGIONS: readonly RideRegion[] = [
  {
    id: 'green',
    slug: 'green-hills',
    name: 'Green Hills',
    line: 'High peaks, trees, lower hills and flatter valleys.',
    cover: 'oakwood',
    image: '/route-previews/green-hills.jpg',
    landscapes: ['high', 'green'],
    routes: [
      'alpine',
      'provence',
      'cielo',
      'twins',
      'jura',
      'massif',
      'savoy',
      'hautecombe',
      'lombardy',
      'apennine',
      'argent',
      'dolomite',
      'pyrenees',
      'lake',
      'riviera',
      'lowlands',
      'cypress',
      'larch',
      'mistral',
      'oakwood',
      'ardennes',
      'hills',
    ],
  },
  {
    id: 'limestone',
    slug: 'limestone-hills',
    name: 'Limestone Hills',
    line: 'Pale rock, pines, open grass and moor, with fewer trees.',
    cover: 'calobra',
    image: '/route-previews/stone-serpent.jpg',
    landscapes: ['limestone', 'grass'],
    routes: [
      'calobra',
      'tuscany',
      'sicily',
      'catalonia',
      'andalucia',
      'corsica',
      'sierra',
      'levante',
      'condroz',
      'galicia',
      'limburg',
      'brittany',
      'highland',
    ],
  },
  {
    id: 'spruce',
    slug: 'sprucelands',
    name: 'Sprucelands',
    line: 'Dark forest. The trees are spruce.',
    cover: 'vosges',
    image: '/route-previews/black-spruce.jpg',
    landscapes: ['spruce'],
    routes: ['normandy', 'vosges', 'eifel', 'flanders'],
  },
  {
    id: 'desert',
    slug: 'desert',
    name: 'Desert',
    line: 'Sand and bare rock, with almost no trees.',
    cover: 'canyon',
    image: '/route-previews/scarlet-escarpment.jpg',
    landscapes: ['desert'],
    routes: ['canyon', 'dunes', 'badlands', 'glenmass'],
  },
];

export function rideRegion(id: string): RideRegion | undefined {
  return RIDE_REGIONS.find((region) => region.id === id);
}

const BRICK_HAIRPIN_REGIONS = new Set(['limestone', 'desert']);

/** Limestone (with the grassland loops in it) and desert climbs get a stone wall on hairpins. The other landscapes get a metal rail. */
export function climbHairpinFence(routeId: string): 'metal' | 'stone' {
  const region = RIDE_REGIONS.find((item) => item.routes.includes(routeId));
  // Sa Calobra's bends have stone walls, not metal rails.
  return routeId === 'sa-calobra' || (region && BRICK_HAIRPIN_REGIONS.has(region.id)) ? 'stone' : 'metal';
}

/** A Free ride category (a landscape, Real climbs or Real routes) from its sub-link slug. */
export function freeCategoryFromSlug(slug: string): string | null {
  if (slug === REAL_RIDE.slug) return REAL_RIDE.id;
  if (slug === REAL_ROUTES.slug) return REAL_ROUTES.id;
  return RIDE_REGIONS.find((region) => region.slug === slug)?.id ?? null;
}

/** The sub-link slug of a Free ride category id. */
export function freeCategorySlug(id: string): string | null {
  if (id === REAL_RIDE.id) return REAL_RIDE.slug;
  if (id === REAL_ROUTES.id) return REAL_ROUTES.slug;
  return rideRegion(id)?.slug ?? null;
}
