/**
 * Free Ride landscapes. Each loop is in one group, by how the ground looks:
 * high mountains, wooded hills, limestone, spruce, desert, or open grassland.
 * Real roads are a separate category (`REAL_RIDE`); they are not generated loops.
 */

/** The free-ride list of climbs that use a real road, up and back down the same way. */
export const REAL_RIDE = {
  id: 'real',
  name: 'Real climbs',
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
  line: 'Famous loops on their real roads, with the real passes, villages and tunnels.',
  /** Card photo: Sella Ronda, as the game draws it. */
  image: '/route-previews/real-routes.jpg',
} as const;

export interface RideRegion {
  id: string;
  name: string;
  line: string;
  /** Route id whose still is the card photo, unless `image` is set. Always one of `routes`. */
  cover: string;
  /** Card photo when the route still does not show this landscape. */
  image?: string;
  routes: readonly string[];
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
    id: 'high',
    name: 'High Mountains',
    line: 'High peaks, snow and long cols.',
    cover: 'cielo',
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
    ],
  },
  {
    id: 'green',
    name: 'Green Hills',
    line: 'Trees, lower hills and flatter valleys.',
    cover: 'oakwood',
    image: '/route-previews/green-hills.jpg',
    routes: ['lake', 'riviera', 'lowlands', 'cypress', 'larch', 'mistral', 'oakwood', 'ardennes', 'hills'],
  },
  {
    id: 'limestone',
    name: 'Limestone Hills',
    line: 'Pale rock, pines and fewer trees.',
    cover: 'calobra',
    image: '/route-previews/stone-serpent.jpg',
    routes: ['calobra', 'tuscany', 'sicily', 'catalonia', 'andalucia', 'corsica', 'sierra', 'levante'],
  },
  {
    id: 'spruce',
    name: 'Sprucelands',
    line: 'Dark forest. The trees are spruce.',
    cover: 'vosges',
    image: '/route-previews/black-spruce.jpg',
    routes: ['normandy', 'vosges', 'eifel', 'flanders'],
  },
  {
    id: 'desert',
    name: 'Desert',
    line: 'Sand and bare rock, with almost no trees.',
    cover: 'canyon',
    image: '/route-previews/red-mesa.jpg',
    routes: ['canyon', 'dunes', 'badlands', 'glenmass'],
  },
  {
    id: 'grass',
    name: 'Grasslands',
    line: 'Open grass and moor, with fewer trees.',
    cover: 'highland',
    image: '/route-previews/curlew-moor.jpg',
    routes: ['condroz', 'galicia', 'limburg', 'brittany', 'highland'],
  },
];

export function rideRegion(id: string): RideRegion | undefined {
  return RIDE_REGIONS.find((region) => region.id === id);
}

const BRICK_HAIRPIN_REGIONS = new Set(['limestone', 'desert', 'grass']);

/** Limestone, desert and grassland climbs get a stone wall on hairpins. The other landscapes get a metal rail. */
export function climbHairpinFence(routeId: string): 'metal' | 'stone' {
  const region = RIDE_REGIONS.find((item) => item.routes.includes(routeId));
  return region && BRICK_HAIRPIN_REGIONS.has(region.id) ? 'stone' : 'metal';
}
