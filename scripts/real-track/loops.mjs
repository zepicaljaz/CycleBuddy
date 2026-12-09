// Real loops: closed laps on real roads, built by build-loop.mjs. Research, real places and
// measurements: docs/FREE_RIDE_LOOPS.md and data/loops/. Landscape loops (list B) carry
// made-up names only: the real place names stay in comments here and in the docs.
//
// Fields:
//   via        [lon, lat] in riding order, the first is the start. The road between them is
//              asked from BRouter (OpenStreetMap) and cached in data/osm/loop-<id>.json.
//   landscape  Free ride landscape id (regions.ts); the loop takes that landscape's nature.
//   climbs     names in riding order, one per climb the builder finds (it stops if the count differs).
//   towns      made-up names at real village centres; `length` is the street in metres.
//   realPlaces names of the real places, for the test that none shows in the game.
//   minRadius  bends tighter than this are widened (metres), as in build.mjs.

export const LOOPS = {
  'belltower-hills': {
    // G1. Real road: Goriška Brda (Slovenia) with a few km in Italy (Giasbana). Start at the foot of
    // the descent after the second climb, near Giasbana.
    code: 'G1',
    // Real places on the road. Never shown in the game; loops.test.ts checks that.
    realPlaces: ['Goriška', 'Brda', 'Vipolže', 'Dobrovo', 'Biljana', 'Šmartno', 'Kojsko', 'Cerovo', 'Hum', 'Giasbana', 'Collio', 'Medana', 'Plešivo', 'Slovenia', 'Italy'],
    name: 'Belltower Hills',
    description: 'Vineyard ridges and hilltop villages: a long climb to the bell towers on the crest, two short rises, and quiet lanes between the vines.',
    difficulty: 'hilly',
    landscape: 'green',
    scenery: { mountainHeight: 460, treeline: 1600, snowline: 3200, waterLevel: null, forestDensity: 0.6, flora: 'lowland' },
    via: [
      [13.56013, 45.96415], [13.54919, 45.96339], [13.53586, 45.97388], [13.53071, 45.98559], [13.53004, 45.99925],
      [13.54556, 46.00549], [13.56469, 46.01188], [13.5785, 46.00052], [13.58196, 45.98756], [13.56151, 45.98017],
      [13.56703, 45.96721],
    ],
    climbs: [
      { name: 'Vine Ramp', inspiredBy: 'Short rise out of the valley through vineyards' },
      { name: 'Belltower Ridge', inspiredBy: 'Long climb along a vineyard ridge to a walled hill village' },
      { name: 'Chapel Rise', inspiredBy: 'Short rise between hilltop hamlets' },
    ],
    towns: [
      // Vipolže, Dobrovo, Šmartno, Kojsko, Hum, Gornje Cerovo, Giasbana.
      { name: 'Vineford', at: [13.53729, 45.97517], length: 350 },
      { name: 'Castlebrook', at: [13.52737, 45.99741], length: 500 },
      { name: 'Belltower', at: [13.5557, 46.00583], length: 300 },
      { name: 'Larkhill', at: [13.57457, 46.00665], length: 450 },
      { name: 'Hollin', at: [13.57968, 45.99575], length: 250 },
      { name: 'Upper Oakley', at: [13.5638, 45.98261], length: 250 },
      { name: 'Brookfield', at: [13.5584, 45.96513], length: 250 },
    ],
  },
};
