// Real loops: closed laps on real roads, built by build-loop.mjs. Research, real places and
// measurements: docs/FREE_RIDE_LOOPS.md and data/loops/. Landscape loops (list B) carry
// made-up names only: the real place names stay in comments here and in the docs.
//
// Fields:
//   via        [lon, lat] in riding order, the first is the start. The road between them is
//              asked from BRouter (OpenStreetMap) and cached in data/osm/loop-<id>.json.
//   design     true: road height and climbs come from design/<id>.json (a planned profile laid over
//              the real line; heights may differ from the ground by hundreds of metres).
//   landscape  Free ride landscape id (regions.ts); the loop takes that landscape's nature.
//   climbs     names in riding order, one per climb the builder finds (it stops if the count differs).
//   towns      made-up names at real village centres; `length` is the street in metres.
//   realPlaces names of the real places, for the test that none shows in the game.
//   minRadius  bends tighter than this are widened (metres), as in build.mjs.
//   profile    BRouter profile, default fastbike. car-eco where the bike route takes gravel or a
//              footpath; it keeps to roads (via points it cannot reach become dead ends, cut).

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
      { name: 'Vine Ramp', inspiredBy: 'Short rise out of the valley through vineyards', km: [2.25, 3.25] },
      { name: 'Lower Ridge', inspiredBy: 'Stepped climb from the valley onto a vineyard ridge', km: [6.5, 9.25] },
      { name: 'Belltower Ridge', inspiredBy: 'Steep last climb to a walled hill village', km: [9.75, 11.0] },
      { name: 'Chapel Rise', inspiredBy: 'Short rise between hilltop hamlets', km: [14.45, 15.75] },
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
  'steepbank-valley': {
    // G2. Real road: remouchamps-redoute (see docs/FREE_RIDE_LOOPS.md).
    code: 'G2',
    realPlaces: ['Remouchamps', 'Aywaille', 'Redoute', 'Heid', 'Warnoumont', 'Awan', 'Pavillonchamps', 'Amblève', 'Ardennes', 'Liège', 'Belgium'],
    name: 'Steepbank Valley',
    description: 'A wooded valley with a long drag out of it and a steep wall above the river town, then a fast run back down the valley.',
    difficulty: 'hilly',
    landscape: 'green',
    scenery: { mountainHeight: 460, treeline: 1600, snowline: 3200, waterLevel: null, forestDensity: 0.7, flora: 'lowland' },
    via: [[5.66796, 50.45306], [5.67722, 50.46402], [5.68208, 50.4744], [5.69949, 50.47938], [5.70916, 50.48142], [5.70713, 50.48957], [5.69261, 50.48639], [5.67423, 50.49284], [5.6711, 50.48392], [5.67444, 50.47461], [5.66623, 50.46443], [5.64993, 50.45891], [5.66193, 50.44483], [5.67201, 50.43729], [5.69269, 50.43798], [5.68231, 50.44096], [5.66801, 50.44335]],
    climbs: [
      { name: 'Steepbank Wall', inspiredBy: 'Steep wall out of a river valley to the hill above the next village', km: [6.25, 8.3] },
      { name: 'Hollyside Rise', inspiredBy: 'Steady wooded rise out of the valley floor', km: [13.25, 13.8] },
      { name: 'Hollyside Kick', inspiredBy: 'Steep ramp through the woods to the plateau', km: [14.05, 14.7] },
    ],
    towns: [
      { name: 'Riverbend', at: [5.7126, 50.47948], length: 500 },
      { name: 'Heathside', at: [5.68935, 50.48281], length: 250 },
      { name: 'Alder Halt', at: [5.67287, 50.47286], length: 250 },
      { name: 'Pinefold', at: [5.6724, 50.44719], length: 250 },
    ],
  },
  'cellar-ridge': {
    // G3. Real road: jeruzalem-hills (see docs/FREE_RIDE_LOOPS.md).
    code: 'G3',
    realPlaces: ['Ljutomer', 'Jeruzalem', 'Železne', 'Dveri', 'Vuzmetinci', 'Brebrovnik', 'Svetinje', 'Ivanjkovci', 'Žerovinci', 'Mekotnjak', 'Kamenščak', 'Prlekija', 'Slovenia'],
    name: 'Cellar Ridge',
    description: 'Vineyard ridges above a plain: a long drag with steep ramps up to the crest, quiet lanes along the top, and a short sharp rise near the end.',
    difficulty: 'hilly',
    landscape: 'green',
    scenery: { mountainHeight: 460, treeline: 1600, snowline: 3200, waterLevel: null, forestDensity: 0.7, flora: 'lowland' },
    profile: 'car-eco',
    via: [[16.20057, 46.43949], [16.18951, 46.44292], [16.17885, 46.45272], [16.17189, 46.45684], [16.158, 46.461], [16.15546, 46.47353], [16.15045, 46.4842], [16.14905, 46.49545], [16.1558, 46.50344], [16.15814, 46.51474], [16.17487, 46.51585], [16.1922, 46.51752], [16.19186, 46.5043], [16.18692, 46.49195], [16.18941, 46.48222], [16.19274, 46.47271], [16.2058, 46.46565], [16.22128, 46.46194], [16.22918, 46.45259], [16.21892, 46.44679]],
    climbs: [
      { name: 'Press House Kick', inspiredBy: 'Short steep kick between vineyards', km: [3.95, 4.3] },
      { name: 'Vine Ridge', inspiredBy: 'Long drag with steep ramps up to a vineyard crest', km: [19.45, 23.25] },
      { name: 'Cellar Rise', inspiredBy: 'Short sharp rise through vineyards', km: [26.2, 27.75] },
    ],
    towns: [
      { name: 'Marketon', at: [16.1313, 46.52214], length: 600 },
      { name: 'Irongate', at: [16.19501, 46.49724], length: 250 },
      { name: 'Crestholm', at: [16.18753, 46.47651], length: 300 },
      { name: 'Eastvine', at: [16.22828, 46.46443], length: 250 },
      { name: 'Broadvine', at: [16.19629, 46.44804], length: 250 },
      { name: 'Saintfield', at: [16.16976, 46.46227], length: 250 },
      { name: 'Ivy Cross', at: [16.15403, 46.46179], length: 300 },
      { name: 'Lowmead', at: [16.15249, 46.48955], length: 250 },
    ],
  },
  'whitecrag-hill': {
    // L1. Real road: les-baux-alpilles (see docs/FREE_RIDE_LOOPS.md).
    code: 'L1',
    realPlaces: ['Maussane', 'Alpilles', 'Paradou', 'Baux', 'Provence', 'France'],
    name: 'Whitecrag Hill',
    description: 'A short loop through olive groves to a village on a white rock spur: one steady climb that steepens near the top, then a quick way down.',
    difficulty: 'hilly',
    landscape: 'limestone',
    scenery: { mountainHeight: 600, treeline: 1400, snowline: 4000, waterLevel: null, forestDensity: 0.3, biome: 'limestone', flora: 'mediterranean' },
    via: [[4.80757, 43.72036], [4.79956, 43.70867], [4.78508, 43.70813], [4.78502, 43.72003], [4.77849, 43.73081], [4.79001, 43.73862], [4.79838, 43.7442], [4.80638, 43.73606], [4.80524, 43.72715]],
    climbs: [
      { name: 'Whitecrag Climb', inspiredBy: 'Steady climb through olive groves to a village on a rock spur', km: [5.0, 8.75] },
    ],
    towns: [
      { name: 'Olivet', at: [4.80551, 43.72104], length: 500 },
      { name: 'Millstone', at: [4.78431, 43.71741], length: 350 },
      { name: 'Whitecrag', at: [4.79503, 43.74365], length: 250 },
    ],
  },
  'drystone-plateau': {
    // L2. Real road: kras-plateau (see docs/FREE_RIDE_LOOPS.md).
    code: 'L2',
    realPlaces: ['Štanjel', 'Kobjeglava', 'Tomačevica', 'Komen', 'Pliskovica', 'Krajna', 'Skopo', 'Kopriva', 'Kras', 'Karst', 'Slovenia'],
    name: 'Drystone Plateau',
    description: 'A high stony plateau of drystone walls and stone villages: rolling lanes with no long climb, never quite flat.',
    difficulty: 'hilly',
    landscape: 'limestone',
    scenery: { mountainHeight: 600, treeline: 1400, snowline: 4000, waterLevel: null, forestDensity: 0.3, biome: 'limestone', flora: 'mediterranean' },
    profile: 'car-eco',
    via: [[13.84357, 45.82256], [13.82736, 45.81715], [13.80867, 45.81437], [13.79072, 45.81446], [13.77241, 45.8165], [13.76473, 45.80353], [13.77255, 45.79162], [13.78146, 45.78116], [13.78784, 45.77162], [13.80472, 45.76605], [13.82166, 45.7602], [13.82897, 45.76316], [13.82733, 45.77475], [13.83429, 45.78596], [13.84086, 45.79822], [13.84822, 45.80996]],
    climbs: [],
    towns: [
      { name: 'Stonehold', at: [13.84825, 45.81787], length: 400 },
      { name: 'Kestrel', at: [13.80936, 45.81468], length: 300 },
      { name: 'Thornwall', at: [13.77434, 45.81707], length: 250 },
      { name: 'Greystead', at: [13.7487, 45.8152], length: 450 },
      { name: 'Flintby', at: [13.78291, 45.77283], length: 250 },
      { name: 'Edgewick', at: [13.80378, 45.76805], length: 250 },
      { name: 'Scarp', at: [13.82406, 45.77306], length: 250 },
      { name: 'Nettlecombe', at: [13.83423, 45.78243], length: 250 },
    ],
  },
  'peatland-plateau': {
    // S1. Real road: kvilda-plateau (see docs/FREE_RIDE_LOOPS.md).
    code: 'S1',
    realPlaces: ['Kvilda', 'Horská', 'Filipova', 'Šumava', 'Bohemian', 'Czech'],
    name: 'Peatland Plateau',
    description: 'A short loop on a high moorland plateau of spruce and peat bogs: one steady climb to the top of the moor and a gentle run home.',
    difficulty: 'hilly',
    landscape: 'spruce',
    scenery: { mountainHeight: 1100, treeline: 1450, snowline: 1900, waterLevel: null, forestDensity: 0.78, biome: 'spruce' },
    via: [[13.57943, 49.01925], [13.57643, 49.0318], [13.5778, 49.04499], [13.56486, 49.05388], [13.54967, 49.04725], [13.53319, 49.04053], [13.53293, 49.02756], [13.56817, 49.02094]],
    climbs: [
      { name: 'Moor Road', inspiredBy: 'Steady climb onto a high moor', km: [5.48, 7.4] },
    ],
    towns: [
      { name: 'Moorbridge', at: [13.57927, 49.01923], length: 400 },
      { name: 'High Moor', at: [13.55797, 49.05761], length: 300 },
    ],
  },
  'darkwater-shore': {
    // S2. Real road: schluchsee-shore (see docs/FREE_RIDE_LOOPS.md). The far shore is a gravel
    // path and the paved road above it is a dead end, so (decided 2026-12-09) the loop rides the
    // near shore and comes back through the next valley north and over the hills.
    code: 'S2',
    realPlaces: ['Schluchsee', 'Aha', 'Altglashütten', 'Lenzkirch', 'Fischbach', 'Bärental', 'Feldberg', 'Black Forest', 'Schwarzwald', 'Germany'],
    name: 'Darkwater Shore',
    description: 'Along the shore of a dark reservoir in the spruce, over into the next valley and back across the hills to the water.',
    difficulty: 'hilly',
    landscape: 'spruce',
    scenery: { mountainHeight: 1100, treeline: 1450, snowline: 1900, waterLevel: null, forestDensity: 0.78, biome: 'spruce' },
    profile: 'car-eco',
    via: [[8.17701, 47.81857], [8.15618, 47.82353], [8.1364, 47.83178], [8.12369, 47.85375], [8.20228, 47.8682]],
    climbs: [
      { name: 'Shore Rise', inspiredBy: 'Steep rise from a reservoir shore into the next valley', km: [6.45, 7.75] },
      { name: 'Ridge Road', inspiredBy: 'Steady forest climb over the hills between two valleys', km: [12.75, 16.8] },
    ],
    towns: [
      { name: 'Damford', at: [8.17704, 47.81859], length: 600 },
      { name: 'Reedby', at: [8.1335, 47.83335], length: 300 },
      { name: 'Brookfold', at: [8.11126, 47.85613], length: 400 },
      { name: 'Bleakwood', at: [8.20228, 47.8682], length: 500 },
    ],
  },
  'hollow-lake': {
    // S3. Real road: titisee-breitnau (see docs/FREE_RIDE_LOOPS.md).
    code: 'S3',
    realPlaces: ['Titisee', 'Hinterzarten', 'Breitnau', 'Schildwende', 'Jostal', 'Neustadt', 'Black Forest', 'Schwarzwald', 'Germany'],
    name: 'Hollow Lake',
    description: 'Round a forest lake and up onto the high farms above it: a long climb up a wooded valley, open meadows on the top, and a fast run back down to the lake.',
    difficulty: 'hilly',
    landscape: 'spruce',
    scenery: { mountainHeight: 1100, treeline: 1450, snowline: 1900, waterLevel: null, forestDensity: 0.78, biome: 'spruce' },
    profile: 'car-eco',
    // Ridden the other way round from the lake road (asked 2026-12-09), so the long descent is the climb.
    via: [[8.1439, 47.90676], [8.17068, 47.9166], [8.18589, 47.92386], [8.17367, 47.9353], [8.15513, 47.93284], [8.13713, 47.93177], [8.12034, 47.93526], [8.10095, 47.93699], [8.09761, 47.93111], [8.0953, 47.91808], [8.10436, 47.90671], [8.12198, 47.90115]],
    climbs: [{ name: 'Hollow Climb', inspiredBy: 'Long forest valley climb up to high farms', km: [3.88, 9.16] }],
    towns: [
      { name: 'Lakeside', at: [8.153, 47.903], length: 500 },
      { name: 'Firholm', at: [8.10362, 47.90637], length: 500 },
      { name: 'Hightann', at: [8.07703, 47.93995], length: 350 },
      { name: 'Newstead', at: [8.21072, 47.9168], length: 600 },
    ],
  },
  'reservoir-ridge': {
    // S4. Real road: schluchsee-st-blasien (see docs/FREE_RIDE_LOOPS.md).
    code: 'S4',
    realPlaces: ['Schluchsee', 'Äule', 'Menzenschwand', 'Blasien', 'Häusern', 'Seebrugg', 'Black Forest', 'Schwarzwald', 'Germany'],
    name: 'Reservoir Ridge',
    description: 'Along a reservoir, over a forest ridge to a valley with a great domed abbey, and back up through the spruce to the water.',
    difficulty: 'hilly',
    landscape: 'spruce',
    scenery: { mountainHeight: 1100, treeline: 1450, snowline: 1900, waterLevel: null, forestDensity: 0.78, biome: 'spruce' },
    via: [[8.07427, 47.80955], [8.08162, 47.79738], [8.09366, 47.78792], [8.10797, 47.77855], [8.11989, 47.76868], [8.13364, 47.75988], [8.15158, 47.75552], [8.16587, 47.75382], [8.18539, 47.75785], [8.18297, 47.77062], [8.18155, 47.78292], [8.1822, 47.79554], [8.19722, 47.79967], [8.18534, 47.80757], [8.17844, 47.81703], [8.16178, 47.82294], [8.14382, 47.82918], [8.1308, 47.8358], [8.1095, 47.83937], [8.10458, 47.8355], [8.0952, 47.83052], [8.08176, 47.82511], [8.07471, 47.8206], [8.07125, 47.82319]],
    climbs: [
      { name: 'Fir Ridge', inspiredBy: 'Forest road up from a reservoir', km: [8.25, 10.45] },
      { name: 'Abbey Climb', inspiredBy: 'Steep forest wall at the top of an abbey valley', km: [29.2, 30.6] },
    ],
    towns: [
      { name: 'Damford', at: [8.17704, 47.81859], length: 600 },
      { name: 'Firwick', at: [8.09895, 47.83091], length: 250 },
      { name: 'Upper Glen', at: [8.07104, 47.82186], length: 400 },
      { name: 'Domeley', at: [8.13143, 47.76021], length: 600 },
      { name: 'Fernhouse', at: [8.172, 47.754], length: 350 },
      { name: 'Weirbridge', at: [8.19561, 47.80194], length: 250 },
    ],
  },
  'twin-tarns': {
    // S5. Real road: gerardmer-la-bresse (see docs/FREE_RIDE_LOOPS.md).
    code: 'S5',
    realPlaces: ['Gérardmer', 'Xonrupt', 'Longemer', 'Retournemer', 'Bresse', 'Grosse Pierre', 'Vosges', 'France'],
    name: 'Twin Tarns',
    description: 'Two dark mountain lakes in a spruce valley, up the valley to a mill town and over a forest col: one long climb and a steep one.',
    difficulty: 'hilly',
    landscape: 'spruce',
    scenery: { mountainHeight: 1100, treeline: 1450, snowline: 1900, waterLevel: null, forestDensity: 0.78, biome: 'spruce' },
    profile: 'car-eco',
    via: [[6.87748, 48.07037], [6.89242, 48.07941], [6.91022, 48.08272], [6.92787, 48.08162], [6.944, 48.07318], [6.95455, 48.06336], [6.97363, 48.06152], [6.98766, 48.05504], [6.98343, 48.05074], [6.97618, 48.04334], [6.96527, 48.03468], [6.95573, 48.02324], [6.94136, 48.01309], [6.92927, 48.00388], [6.91028, 48.00229], [6.89104, 48.00472], [6.87503, 48.00656], [6.88416, 48.01306], [6.89271, 48.02282], [6.86306, 48.0351], [6.86859, 48.04712]],
    climbs: [
      { name: 'Tarn Steps', inspiredBy: 'Stepped climb from the lakes up the valley', km: [10.55, 13.25] },
      { name: 'Greystone Col', inspiredBy: 'Steep forest col above a mill town', km: [23.95, 29.0] },
    ],
    towns: [
      { name: 'Tarnbridge', at: [6.8777, 48.07058], length: 700 },
      { name: 'Twinmere', at: [6.92668, 48.08128], length: 400 },
      { name: 'Millbrook', at: [6.87669, 48.00663], length: 600 },
    ],
  },
  'sunflat-basin': {
    // D1. Real road: borrego-springs (see docs/FREE_RIDE_LOOPS.md).
    code: 'D1',
    realPlaces: ['Borrego', 'Henderson', 'Tilting', 'Christmas Circle', 'Anza', 'California'],
    name: 'Sunflat Basin',
    description: 'Flat roads across a desert basin ringed by bare mountains: straight lines, long views and no climb at all.',
    difficulty: 'flat',
    landscape: 'desert',
    scenery: { mountainHeight: 900, treeline: 2400, snowline: 6000, waterLevel: null, forestDensity: 0.02, biome: 'desert' },
    via: [[-116.37498, 33.2595], [-116.37499, 33.27033], [-116.37517, 33.28421], [-116.3666, 33.29746], [-116.35374, 33.30067], [-116.34871, 33.2791], [-116.3485, 33.26968], [-116.34807, 33.25637], [-116.34809, 33.23968], [-116.34793, 33.23182], [-116.35843, 33.23557], [-116.36586, 33.25007], [-116.36673, 33.25666]],
    climbs: [],
    towns: [
      { name: 'Sunflat', at: [-116.35695, 33.25486], length: 600 },
    ],
  },
  'scarlet-escarpment': {
    // D2. Real road: red-rock-canyon (see docs/FREE_RIDE_LOOPS.md).
    code: 'D2',
    realPlaces: ['Red Rock', 'Calico', 'Willow', 'White Rock', 'Las Vegas', 'Nevada', 'Mojave'],
    name: 'Scarlet Escarpment',
    description: 'A one-way scenic drive below red sandstone cliffs: one long climb to the top of the escarpment and a long fast way down.',
    difficulty: 'hilly',
    landscape: 'desert',
    scenery: { mountainHeight: 900, treeline: 2400, snowline: 6000, waterLevel: null, forestDensity: 0.02, biome: 'desert' },
    via: [[-115.46747, 36.13819], [-115.47361, 36.13073], [-115.46112, 36.1223], [-115.45046, 36.1144], [-115.44115, 36.11863], [-115.431, 36.1268], [-115.42515, 36.13563], [-115.43296, 36.14697], [-115.44376, 36.15742], [-115.45753, 36.15998], [-115.46229, 36.16963], [-115.4708, 36.16955], [-115.47707, 36.16287], [-115.48599, 36.15381], [-115.48045, 36.14801], [-115.47145, 36.14205]],
    climbs: [
      { name: 'Sandstone Drive', inspiredBy: 'Long climb below red sandstone cliffs', km: [8.95, 15.5] },
    ],
    towns: [

    ],
  },
  'lakewall-pass': {
    // H1. Real road: cortina-misurina (see docs/FREE_RIDE_LOOPS.md).
    code: 'H1',
    realPlaces: ['Cortina', 'Ampezzo', 'Tre Croci', 'Misurina', 'Carbonin', 'Schluderbach', 'Cimabanche', 'Dolomit', 'Italy'],
    name: 'Lakewall Pass',
    description: 'Down a long gentle valley to a mountain town, then up a high pass among pale peaks and past a lake: one big climb and a fast way home.',
    difficulty: 'mountain',
    landscape: 'high',
    scenery: { mountainHeight: 1700, treeline: 2100, snowline: 2700, waterLevel: null, forestDensity: 0.72, flora: 'dolomites' },
    profile: 'car-eco',
    via: [[12.18103, 46.61923], [12.1318, 46.60038], [12.12277, 46.57144], [12.13458, 46.54689], [12.13712, 46.54479], [12.15141, 46.54377], [12.16329, 46.54339], [12.17136, 46.54678], [12.18838, 46.55158], [12.19729, 46.5574], [12.21525, 46.55743], [12.23277, 46.55716], [12.24515, 46.56599], [12.25181, 46.57857], [12.25341, 46.59147], [12.24272, 46.59788], [12.23493, 46.60886], [12.21197, 46.62096]],
    climbs: [
      { name: 'Lakewall Pass', inspiredBy: 'Long mountain pass among pale peaks' },
      { name: 'Lake Shelf', inspiredBy: 'Short climb above a mountain lake' },
      { name: 'Saddle Rise', inspiredBy: 'Gentle rise to a high valley saddle' },
    ],
    towns: [
      { name: 'Ampleford', at: [12.13232, 46.56851], length: 900 },
      { name: 'Lakeholm', at: [12.25203, 46.57853], length: 350 },
      { name: 'Coalbrook', at: [12.21769, 46.62046], length: 250 },
    ],
  },
  'passo-del-cielo': {
    // High Mountains, planned on 2026-12-14; replaces the generated 'cielo'. Heights: design/passo-del-cielo.json.
    code: 'M-cielo',
    realPlaces: ['Brides', 'Bozel', 'Courchevel', 'Méribel', 'Loze', 'Vanoise', 'France'],
    name: 'Passo del Cielo',
    description: 'A valley start, then one long climb to the high pass and the long way down.',
    difficulty: 'epic',
    landscape: 'high',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 1700, treeline: 2100, snowline: 2650, waterLevel: null, forestDensity: 0.56, flora: 'larchAlps' },
    via: [[6.56650, 45.45250], [6.64600, 45.44300], [6.63450, 45.41550], [6.61700, 45.40400], [6.56650, 45.39700]],
    climbs: [
      { name: 'Passo del Cielo', inspiredBy: 'One long high pass, about two hours at 3.5 W/kg', ramps: [[9.5,600,11],[17.4,500,12],[23.6,700,10.5]] },
    ],
    towns: [
      { name: 'Borgo Fiume', km: 0.25, length: 180, village: true },
      { name: 'Prato Alto', km: 6.4, length: 200, village: true },
      { name: 'Malga Verde', km: 13.2, length: 170, village: true },
      { name: 'Rifugio Stelle', km: 22.0, length: 160, village: true },
      { name: 'Val Serena', km: 38.0, length: 210, village: true },
      { name: 'Ponte Chiaro', km: 46.8, length: 220, village: true },
    ],
  },
  'twin-cols': {
    // High Mountains, planned on 2026-12-14; replaces the generated 'twins'. Heights: design/twin-cols.json.
    code: 'M-twins',
    realPlaces: ['Predazzo', 'Valles', 'Rolle', 'San Martino', 'Falcade', 'Dolomit', 'Italy'],
    name: 'Twin Cols',
    description: 'Two high passes one after the other, with a long valley to reach them.',
    difficulty: 'mountain',
    landscape: 'high',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 1500, treeline: 2000, snowline: 2550, waterLevel: null, forestDensity: 0.56, flora: 'alps' },
    via: [[11.87200, 46.35600], [11.79300, 46.33700], [11.66600, 46.31500], [11.60200, 46.31100], [11.65900, 46.37700], [11.78800, 46.37800]],
    climbs: [
      { name: 'Col du Nord', inspiredBy: 'A long alpine pass, first of the pair', ramps: [[7.8,500,11]] },
      { name: 'Col du Sud', inspiredBy: 'A shorter, steeper second pass', ramps: [[4.6,400,13]] },
    ],
    river: 9,
    towns: [
      { name: 'Pieve Bianca', km: 4.0, length: 220, village: true },
      { name: 'Acquaviva', km: 13.5, length: 200, village: true },
      { name: 'Larici', km: 22.5, length: 160, village: true },
      { name: 'Fontanelle', km: 32.0, length: 190, village: true },
      { name: 'Casera Sud', km: 37.8, length: 160, village: true },
      { name: 'San Lume', km: 49.0, length: 220, village: true },
    ],
  },
  'val-dargent': {
    // High Mountains, planned on 2026-12-14; replaces the generated 'argent'. Heights: design/val-dargent.json.
    code: 'M-argent',
    realPlaces: ['Thônes', 'Grand-Bornand', 'Clusaz', 'Aravis', 'Manigod', 'France'],
    name: 'Val d’Argent',
    description: 'A long flat valley and three steady climbs.',
    difficulty: 'medium',
    landscape: 'high',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 1780, treeline: 2050, snowline: 2550, waterLevel: null, forestDensity: 0.56, flora: 'alps' },
    via: [[6.32500, 45.88200], [6.37400, 45.86000], [6.42400, 45.90400], [6.42700, 45.94200], [6.37500, 45.95500], [6.33800, 45.93000]],
    climbs: [
      { name: 'Col des Brumes', inspiredBy: 'The first col above the valley', ramps: [[2.8,300,13]] },
      { name: 'Col du Coteau', inspiredBy: 'A short step' },
      { name: 'Mur de Lune', inspiredBy: 'The longest climb, last of the lap', ramps: [[3.4,400,14]] },
    ],
    river: 9,
    towns: [
      { name: 'Argentel', km: 3.0, length: 220, village: true },
      { name: 'La Clairière', km: 8.0, length: 190, village: true },
      { name: 'Les Brumettes', km: 12.6, length: 160, village: true },
      { name: 'Val Menthe', km: 18.0, length: 190, village: true },
      { name: 'Pré Rond', km: 25.5, length: 220, village: true },
      { name: 'Les Granges', km: 33.0, length: 160, village: true },
      { name: 'Clos Fleuri', km: 40.0, length: 200, village: true },
    ],
  },
  'pyrenean-crest': {
    // High Mountains, planned on 2026-12-14; replaces the generated 'pyrenees'. Heights: design/pyrenean-crest.json.
    code: 'M-pyrenees',
    realPlaces: ['Cerdagne', 'Cerdanya', 'Puigcerdà', 'Font-Romeu', 'Llívia', 'France', 'Spain'],
    name: 'Pyrenean Crest',
    description: 'A high plateau with four moderate climbs and open bends.',
    difficulty: 'medium',
    landscape: 'high',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 1860, treeline: 2000, snowline: 2480, waterLevel: null, forestDensity: 0.45, flora: 'pyrenees' },
    via: [[2.02800, 42.45900], [2.09500, 42.47200], [2.10000, 42.50000], [2.04000, 42.50500], [1.97400, 42.49900], [1.93900, 42.48000], [1.93800, 42.43200], [1.99000, 42.41200], [2.04000, 42.43500]],
    climbs: [
      { name: 'Collet du Port', inspiredBy: 'The first step' },
      { name: 'Col du Crest', inspiredBy: 'A longer, gentle climb', ramps: [[6.0,400,10.5]] },
      { name: 'Pas del Foc', inspiredBy: 'A short rise' },
      { name: 'Port del Foc', inspiredBy: 'The last climb of the lap' },
    ],
    towns: [
      { name: 'Sola Nova', km: 3.0, length: 200, village: true },
      { name: 'Font Clara', km: 9.8, length: 160, village: true },
      { name: 'Vila Alta', km: 13.6, length: 200, village: true },
      { name: 'Pratsec', km: 20.0, length: 160, village: true },
      { name: 'El Serrat', km: 26.5, length: 210, village: true },
      { name: 'Coma Freda', km: 36.0, length: 200, village: true },
      { name: 'Les Pedres', km: 44.0, length: 160, village: true },
      { name: 'Bell Prat', km: 49.5, length: 190, village: true },
    ],
  },
  'savoy-alps': {
    // High Mountains, planned on 2026-12-14; replaces the generated 'savoy'. Heights: design/savoy-alps.json.
    code: 'M-savoy',
    realPlaces: ['Chartreuse', 'Saint-Pierre', 'Entremont', 'Saint-Laurent', 'Grenoble', 'France'],
    name: 'Savoy Alps',
    description: 'Three climbs through forest and meadow, the last one the steepest.',
    difficulty: 'medium',
    landscape: 'high',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 1860, treeline: 1900, snowline: 2300, waterLevel: null, forestDensity: 0.56, flora: 'alps' },
    via: [[5.81500, 45.34200], [5.85600, 45.41600], [5.75000, 45.43700], [5.73500, 45.38800], [5.78500, 45.36000]],
    climbs: [
      { name: 'Col du Lac', inspiredBy: 'A short first climb' },
      { name: 'Col de la Neige', inspiredBy: 'The long middle climb', ramps: [[5.4,500,10.5]] },
      { name: 'Aiguille Blanche', inspiredBy: 'A steep last climb', ramps: [[3.0,400,13]] },
    ],
    river: 6,
    towns: [
      { name: 'Saint-Amandier', km: 3.0, length: 210, village: true },
      { name: 'Les Sapinets', km: 8.4, length: 150, village: true },
      { name: 'Grand Pré', km: 14.0, length: 220, village: true },
      { name: 'La Verrière', km: 22.5, length: 160, village: true },
      { name: 'Fontaine-Noire', km: 28.2, length: 190, village: true },
      { name: 'Le Replat', km: 31.5, length: 150, village: true },
      { name: 'Bourg Clair', km: 36.8, length: 210, village: true },
    ],
  },
  'apennine-spine': {
    // High Mountains, planned on 2026-12-14; replaces the generated 'apennine'. Heights: design/apennine-spine.json.
    code: 'M-apennine',
    realPlaces: ['Sibillini', 'Amandola', 'Montemonaco', 'Comunanza', 'Italy'],
    name: 'Apennine Spine',
    description: 'Rolling ridge roads with a long climb and a short steep one.',
    difficulty: 'medium',
    landscape: 'high',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 1720, treeline: 1800, snowline: 2300, waterLevel: null, forestDensity: 0.56, flora: 'uplands' },
    via: [[13.35700, 42.97900], [13.33000, 42.89900], [13.33200, 42.84200], [13.39000, 42.88000], [13.42000, 42.94000]],
    climbs: [
      { name: 'Colle Alto', inspiredBy: 'A long steady forest pass', ramps: [[6.5,500,11.5]] },
      { name: 'Passo del Corvo', inspiredBy: 'A short steep pass', ramps: [[2.6,400,13]] },
    ],
    towns: [
      { name: 'Castelnero', km: 4.0, length: 220, village: true },
      { name: 'Fonte Lupa', km: 10.0, length: 200, village: true },
      { name: 'Pian del Faggio', km: 15.2, length: 190, village: true },
      { name: 'Selva Cupa', km: 21.5, length: 160, village: true },
      { name: 'Borgo Vento', km: 29.8, length: 200, village: true },
      { name: 'Le Querce', km: 34.5, length: 150, village: true },
      { name: 'Rocca Mite', km: 44.0, length: 220, village: true },
    ],
  },
  'jura-crest': {
    // High Mountains, planned on 2026-12-14; replaces the generated 'jura'. Heights: design/jura-crest.json.
    code: 'M-jura',
    realPlaces: ['Saint-Claude', 'Septmoncel', 'Lamoura', 'France'],
    name: 'Jura Crest',
    description: 'A wide flat valley, one long climb to the crest and a fast descent.',
    difficulty: 'medium',
    landscape: 'high',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 1280, treeline: 1550, snowline: 2000, waterLevel: null, forestDensity: 0.45, flora: 'jura' },
    via: [[5.86400, 46.38800], [5.91500, 46.37100], [5.97500, 46.39900], [5.92000, 46.42000], [5.88000, 46.41000]],
    climbs: [
      { name: 'Cret du Jura', inspiredBy: 'One long steady climb to the crest', ramps: [[5.6,500,12]] },
    ],
    river: 7,
    towns: [
      { name: 'Bellefontaine', km: 3.5, length: 220, village: true },
      { name: 'Les Rochettes', km: 9.0, length: 210, village: true },
      { name: 'Combe aux Buis', km: 17.0, length: 160, village: true },
      { name: 'La Haute Loge', km: 24.5, length: 180, village: true },
      { name: 'Vieux Moulin', km: 29.0, length: 210, village: true },
    ],
  },
  'lombardy-lakes': {
    // High Mountains, planned on 2026-12-14; replaces the generated 'lombardy'. Heights: design/lombardy-lakes.json.
    code: 'M-lombardy',
    realPlaces: ['Varese', 'Cittiglio', 'Vararo', 'Laveno', 'Gavirate', 'Italy'],
    name: 'Lombardy Lakes',
    description: 'Flat roads by the water and two equal steep climbs.',
    difficulty: 'mountain',
    landscape: 'high',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 1560, treeline: 1750, snowline: 2200, waterLevel: null, forestDensity: 0.45, flora: 'alps' },
    via: [[8.67500, 45.90000], [8.70000, 45.89300], [8.73700, 45.89000], [8.74000, 45.86000], [8.66000, 45.85000], [8.63000, 45.87000]],
    climbs: [
      { name: 'Madonna del Lago', inspiredBy: 'The first chapel climb', ramps: [[3.2,300,12.5]] },
      { name: 'Passo di Rovere', inspiredBy: 'The second climb through the oak woods', ramps: [[3.4,400,13]] },
    ],
    lakes: [[1.0, 2.6, 220], [4.6, 7.0, 300], [31.9, 33.1, 220]],
    towns: [
      { name: 'Riva Quieta', km: 3.0, length: 220, village: true },
      { name: 'Castagneto', km: 8.2, length: 200, village: true },
      { name: 'Cascina Alta', km: 12.2, length: 150, village: true },
      { name: 'Sponda Verde', km: 18.0, length: 220, village: true },
      { name: 'Rovereto Basso', km: 23.5, length: 150, village: true },
      { name: 'Porto Sereno', km: 30.5, length: 220, village: true },
    ],
  },
  'haute-combe': {
    // High Mountains, planned on 2026-12-14; replaces the generated 'hautecombe'. Heights: design/haute-combe.json.
    code: 'M-hautecombe',
    realPlaces: ['Sallanches', 'Cordon', 'Combloux', 'France'],
    name: 'Haute Combe',
    description: 'A short lap: valley road and one steep climb.',
    difficulty: 'mountain',
    landscape: 'high',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 1760, treeline: 1680, snowline: 2300, waterLevel: null, forestDensity: 0.45, biome: 'alpine', flora: 'alps' },
    via: [[6.63300, 45.93500], [6.60600, 45.92150], [6.62200, 45.91000], [6.64400, 45.90300]],
    climbs: [
      { name: 'Col du Plan', inspiredBy: 'A short steep climb above the valley' },
    ],
    river: 4,
    towns: [
      { name: 'Les Aulnes', km: 2.0, length: 200, village: true },
      { name: 'Mont Joyeux', km: 8.0, length: 150, village: true },
      { name: 'La Combette', km: 13.2, length: 200, village: true },
    ],
  },
  'beech-plateau': {
    // Green Hills, planned on 2026-12-14; replaces the generated 'massif'. Heights: design/beech-plateau.json.
    code: 'G-beech',
    realPlaces: ['Lans-en-Vercors', 'Villard-de-Lans', 'Autrans', 'Méaudre', 'Vercors', 'France'],
    name: 'Beech Plateau',
    description: 'Beech woods and high meadows: four short climbs across a quiet plateau.',
    difficulty: 'medium',
    landscape: 'green',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 900, treeline: 1500, snowline: 2600, waterLevel: null, forestDensity: 0.55, flora: 'uplands' },
    via: [[5.55100, 45.07000], [5.59000, 45.12700], [5.54500, 45.17100], [5.52900, 45.12700], [5.49000, 45.05000]],
    climbs: [
      { name: 'Cote des Hetres', inspiredBy: 'A short climb through the beeches' },
      { name: 'Pas du Renard', inspiredBy: 'The gap above the meadows' },
      { name: 'Col de la Clairiere', inspiredBy: 'The climb to the clearing' },
      { name: 'Cote du Hibou', inspiredBy: 'The last kick before home' },
    ],
    river: 6,
    towns: [
      { name: 'Les Hetres', km: 3.0, length: 200, village: true },
      { name: 'Pre Fontaine', km: 8.6, length: 210, village: true },
      { name: 'La Clairiere', km: 17.0, length: 220, village: true },
      { name: 'Grand Sapin', km: 24.0, length: 180, village: true },
      { name: 'Combe Claire', km: 33.5, length: 210, village: true },
    ],
  },
  'vintner-hills': {
    // Green Hills, planned on 2026-12-14; replaces the generated 'hills'. Heights: design/vintner-hills.json.
    code: 'G-vintner',
    realPlaces: ['Barolo', 'Monforte', 'La Morra', 'Dogliani', 'Alba', 'Langhe', 'Italy'],
    name: 'Vintner Hills',
    description: 'Open hills with four climbs between hilltop villages.',
    difficulty: 'medium',
    landscape: 'green',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 420, treeline: 1600, snowline: 3000, waterLevel: null, forestDensity: 0.45, flora: 'lowland' },
    via: [[7.94300, 44.61100], [7.93400, 44.63800], [8.03000, 44.69500], [8.03000, 44.65100], [8.07500, 44.57500], [7.96700, 44.58300]],
    climbs: [
      { name: 'Bric Rosso', inspiredBy: 'The climb through the red vines' },
      { name: 'Salita del Torchio', inspiredBy: 'The wine press climb', ramps: [[2.2,400,11]] },
      { name: 'Costa dei Noccioli', inspiredBy: 'The hazel grove ridge' },
      { name: 'Bric del Campanile', inspiredBy: 'The bell tower climb', ramps: [[2.4,300,13]] },
    ],
    river: 6,
    towns: [
      { name: 'Borgo Vigna', km: 2.5, length: 220, village: true },
      { name: 'Castelrosso', km: 12.5, length: 220, village: true },
      { name: 'Pieve Alta', km: 22.0, length: 200, village: true },
      { name: 'Tre Filari', km: 28.0, length: 160, village: true },
      { name: 'San Torchio', km: 38.0, length: 220, village: true },
      { name: 'Molino Basso', km: 48.5, length: 200, village: true },
    ],
  },
  'rook-valleys': {
    // Green Hills, planned on 2026-12-14; replaces the generated 'ardennes'. Heights: design/rook-valleys.json.
    code: 'G-rook',
    realPlaces: ['Durbuy', 'Hotton', 'Ourthe', 'Barvaux', 'La Roche', 'Belgium'],
    name: 'Rook Valleys',
    description: 'Wooded river valleys and three short hard climbs on the ridges.',
    difficulty: 'medium',
    landscape: 'green',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 420, treeline: 1600, snowline: 3000, waterLevel: null, forestDensity: 0.6, flora: 'jura' },
    via: [[5.68700, 50.48200], [5.57500, 50.47900], [5.52700, 50.43300], [5.58000, 50.40000], [5.66000, 50.44000]],
    climbs: [
      { name: 'Cote du Corbeau', inspiredBy: 'The first ridge climb' },
      { name: 'Cote de la Carriere', inspiredBy: 'The quarry climb' },
      { name: 'Mur du Lavoir', inspiredBy: 'The steep one past the wash house', ramps: [[1.8,300,14]] },
    ],
    river: 10,
    towns: [
      { name: 'Pont aux Corbeaux', km: 3.5, length: 220, village: true },
      { name: 'Vieux Lavoir', km: 9.5, length: 200, village: true },
      { name: 'Les Ardoises', km: 17.0, length: 210, village: true },
      { name: 'Bois le Comte', km: 30.5, length: 170, village: true },
      { name: 'La Passerelle', km: 37.0, length: 180, village: true },
    ],
  },
  'charcoal-woods': {
    // Green Hills, planned on 2026-12-14; replaces the generated 'oakwood'. Heights: design/charcoal-woods.json.
    code: 'G-charcoal',
    realPlaces: ['Beaujeu', 'Chiroubles', 'Avenas', 'Fleurie', 'Beaujolais', 'France'],
    name: 'Charcoal Woods',
    description: 'Wooded slopes: one long col and two shorter climbs.',
    difficulty: 'medium',
    landscape: 'green',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 620, treeline: 1600, snowline: 3000, waterLevel: null, forestDensity: 0.55, flora: 'uplands' },
    via: [[4.59000, 46.15300], [4.66000, 46.18500], [4.63000, 46.21200], [4.60000, 46.20000], [4.53500, 46.19000], [4.54500, 46.15500]],
    climbs: [
      { name: 'Cote de la Scierie', inspiredBy: 'The sawmill climb' },
      { name: 'Col des Charbonniers', inspiredBy: 'The charcoal burners\' col', ramps: [[4.4,450,12]] },
      { name: 'Col du Chene', inspiredBy: 'The climb to the old oak', ramps: [[1.8,300,12]] },
    ],
    river: 5,
    towns: [
      { name: 'La Scierie', km: 3.5, length: 200, village: true },
      { name: 'Chene Rond', km: 12.0, length: 210, village: true },
      { name: 'Hameau Noir', km: 20.5, length: 180, village: true },
      { name: 'Les Fours', km: 25.0, length: 170, village: true },
      { name: 'Vigne Haute', km: 34.5, length: 220, village: true },
    ],
  },
  'lavender-ridge': {
    // Green Hills, planned on 2026-12-14; replaces the generated 'mistral'. Heights: design/lavender-ridge.json.
    code: 'G-lavender',
    realPlaces: ['Gigondas', 'Malaucène', 'Suzette', 'Beaumes', 'Dentelles', 'France'],
    name: 'Lavender Ridge',
    description: 'Dry open ridges with two sharp climbs.',
    difficulty: 'medium',
    landscape: 'green',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 640, treeline: 1600, snowline: 3000, waterLevel: null, forestDensity: 0.45, flora: 'provenceMountain' },
    via: [[5.03100, 44.12100], [5.06400, 44.16000], [5.13200, 44.17450], [5.09900, 44.13700]],
    climbs: [
      { name: 'Col des Abeilles', inspiredBy: 'The beekeepers col', ramps: [[2.4,350,11]] },
      { name: 'Cote du Vieux Moulin', inspiredBy: 'The windmill climb' },
    ],
    towns: [
      { name: 'Mas Lavande', km: 2.5, length: 200, village: true },
      { name: 'Roque Haute', km: 8.0, length: 200, village: true },
      { name: 'Les Ruchers', km: 15.5, length: 180, village: true },
      { name: 'Font Claire', km: 24.0, length: 220, village: true },
    ],
  },
  'larch-gorge': {
    // Green Hills, planned on 2026-12-14; replaces the generated 'larch'. Heights: design/larch-gorge.json.
    code: 'G-larch',
    realPlaces: ['Imst', 'Tarrenz', 'Nassereith', 'Hahntennjoch', 'Tirol', 'Austria'],
    name: 'Larch Gorge',
    description: 'Long valley roads beside the river and one long, steady climb through larch woods.',
    difficulty: 'hilly',
    landscape: 'green',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 1300, treeline: 1800, snowline: 2300, waterLevel: null, forestDensity: 0.55, flora: 'larchAlps' },
    via: [[10.95000, 47.29000], [10.92000, 47.30500], [10.83800, 47.31800], [10.81000, 47.27500], [10.88000, 47.25000]],
    climbs: [
      { name: 'Larchensattel', inspiredBy: 'The long climb through the larches', ramps: [[6.2,500,11]] },
    ],
    river: 14,
    towns: [
      { name: 'Bachweiler', km: 4.0, length: 220, village: true },
      { name: 'Lindenhof', km: 11.0, length: 220, village: true },
      { name: 'Sageau', km: 17.5, length: 200, village: true },
      { name: 'Oberwald', km: 27.5, length: 160, village: true },
      { name: 'Muhlgrund', km: 36.0, length: 220, village: true },
      { name: 'Steinbruck', km: 45.0, length: 210, village: true },
    ],
  },
  'cypress-island': {
    // Green Hills, planned on 2026-12-14; replaces the generated 'cypress'. Heights: design/cypress-island.json.
    code: 'G-cypress',
    realPlaces: ['Portoferraio', 'Marciana', 'Procchio', 'Elba', 'Italy'],
    name: 'Cypress Island',
    description: 'Cypresses, umbrella pines and two climbs, the first one steep.',
    difficulty: 'medium',
    landscape: 'green',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 620, treeline: 1600, snowline: 3000, waterLevel: null, forestDensity: 0.45, flora: 'cypressCoast' },
    via: [[10.33000, 42.81300], [10.27000, 42.79200], [10.24500, 42.75000], [10.30500, 42.76500]],
    climbs: [
      { name: 'Salita dell\'Eremo', inspiredBy: 'The hermitage climb', ramps: [[2.6,400,12]] },
      { name: 'Salita del Faro', inspiredBy: 'The lighthouse climb', ramps: [[2.8,300,12.5]] },
    ],
    towns: [
      { name: 'Cala Bianca', km: 3.0, length: 220, village: true },
      { name: 'Poggio Verde', km: 7.0, length: 160, village: true },
      { name: 'Due Cipressi', km: 14.5, length: 220, village: true },
      { name: 'Marina Quieta', km: 26.0, length: 220, village: true },
    ],
  },
  'hermit-sierra': {
    // Limestone Hills, planned on 2026-12-14; replaces the generated 'sierra'. Heights: design/hermit-sierra.json.
    code: 'L-hermit',
    realPlaces: ['Falset', 'Gratallops', 'Porrera', 'Priorat', 'Spain'],
    name: 'Hermit Sierra',
    description: 'Dry limestone ridges with three climbs and short fast drops between them.',
    difficulty: 'medium',
    landscape: 'limestone',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 760, treeline: 1400, snowline: 4000, waterLevel: null, forestDensity: 0.3, biome: 'mediterranean', flora: 'mediterraneanMountain' },
    via: [[0.77600, 41.19300], [0.81100, 41.21300], [0.85700, 41.18900], [0.79500, 41.17500]],
    climbs: [
      { name: 'Coll del Ermita', inspiredBy: 'The hermitage climb' },
      { name: 'La Paret Seca', inspiredBy: 'The dry wall', ramps: [[1,300,14]] },
      { name: 'Coll dels Corbs', inspiredBy: 'The long ridge climb' },
    ],
    towns: [
      { name: 'Els Bancals', km: 2.2, length: 200, village: true },
      { name: 'La Font Vella', km: 10.5, length: 220, village: true },
      { name: 'Roca Alta', km: 18.0, length: 200, village: true },
      { name: 'Mas del Vent', km: 27.0, length: 200, village: true },
    ],
  },
  'eagle-sierra': {
    // Limestone Hills, planned on 2026-12-14; replaces the generated 'andalucia'. Heights: design/eagle-sierra.json.
    code: 'L-eagle',
    realPlaces: ['Zahara', 'Grazalema', 'Algodonales', 'Andalusia', 'Spain'],
    name: 'Eagle Sierra',
    description: 'A sierra loop with two steady climbs under grey rock.',
    difficulty: 'medium',
    landscape: 'limestone',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 900, treeline: 1500, snowline: 4000, waterLevel: null, forestDensity: 0.3, biome: 'mediterranean', flora: 'mediterraneanMountain' },
    via: [[-5.39000, 36.83900], [-5.40500, 36.87500], [-5.34000, 36.85000]],
    climbs: [
      { name: 'Puerto del Aguila', inspiredBy: 'The first pass' },
      { name: 'Puerto de las Cabras', inspiredBy: 'The goat pass', ramps: [[2.4,350,11]] },
    ],
    river: 4,
    towns: [
      { name: 'Los Olmos', km: 3.0, length: 200, village: true },
      { name: 'La Venta Clara', km: 8.0, length: 180, village: true },
      { name: 'El Mirlo', km: 17.5, length: 220, village: true },
      { name: 'Tres Fuentes', km: 30.0, length: 200, village: true },
    ],
  },
  'buzzard-hills': {
    // Limestone Hills, planned on 2026-12-14; replaces the generated 'catalonia'. Heights: design/buzzard-hills.json.
    code: 'L-buzzard',
    realPlaces: ['Calonge', 'Romanya', 'Palafrugell', 'Girona', 'Catalonia', 'Spain'],
    name: 'Buzzard Hills',
    description: 'Rolling wooded hills with one long, even climb.',
    difficulty: 'hilly',
    landscape: 'limestone',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 480, treeline: 1400, snowline: 4000, waterLevel: null, forestDensity: 0.45, biome: 'mediterranean', flora: 'mediterranean' },
    via: [[3.03000, 41.78500], [2.95000, 41.82000], [2.96000, 41.90000], [3.07000, 41.86000]],
    climbs: [
      { name: 'Coll de l Aligot', inspiredBy: 'The long even climb', ramps: [[3.6,300,10.5]] },
    ],
    river: 5,
    towns: [
      { name: 'Sant Roc', km: 3.5, length: 220, village: true },
      { name: 'Can Pruna', km: 10.0, length: 200, village: true },
      { name: 'Vallmora', km: 26.0, length: 220, village: true },
      { name: 'El Pedregar', km: 32.0, length: 180, village: true },
    ],
  },
  'shepherd-road': {
    // Limestone Hills, planned on 2026-12-14; replaces the generated 'sicily'. Heights: design/shepherd-road.json.
    code: 'L-shepherd',
    realPlaces: ['Scopello', 'Castellammare', 'Custonaci', 'Sicily', 'Italy'],
    name: 'Shepherd Road',
    description: 'A long loop over open limestone country, ending on the big climb.',
    difficulty: 'medium',
    landscape: 'limestone',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 800, treeline: 1400, snowline: 4000, waterLevel: null, forestDensity: 0.25, biome: 'mediterranean', flora: 'mediterranean' },
    via: [[12.88000, 38.02700], [12.82200, 38.07200], [12.79000, 38.02000], [12.71500, 38.03000], [12.79000, 37.98000]],
    climbs: [
      { name: 'Salita del Gregge', inspiredBy: 'The flock climb' },
      { name: 'Sella Bianca', inspiredBy: 'The white saddle', ramps: [[1.6,300,12]] },
      { name: 'Costa del Pastore', inspiredBy: 'The shepherd slope' },
      { name: 'Monte Asciutto', inspiredBy: 'The long dry mountain', ramps: [[5.2,500,11]] },
    ],
    towns: [
      { name: 'Borgo Secco', km: 5.0, length: 200, village: true },
      { name: 'Pietralunga', km: 14.0, length: 200, village: true },
      { name: 'Fonte Ovile', km: 23.0, length: 180, village: true },
      { name: 'San Lazzaro', km: 34.0, length: 220, village: true },
      { name: 'Rocca Bassa', km: 52.0, length: 200, village: true },
    ],
  },
  'stone-serpent': {
    // Limestone Hills, planned on 2026-12-14; replaces the generated 'calobra'. Heights: design/stone-serpent.json.
    code: 'L-serpent',
    realPlaces: ['Erice', 'Trapani', 'Valderice', 'Sicily', 'Italy'],
    name: 'Stone Serpent',
    description: 'One great winding climb of nearly eight kilometres, and a long way down.',
    difficulty: 'medium',
    landscape: 'limestone',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 900, treeline: 1400, snowline: 4000, waterLevel: null, forestDensity: 0.25, biome: 'mediterranean', flora: 'mediterranean' },
    via: [[12.51500, 38.01500], [12.58600, 38.03700], [12.67500, 38.07800], [12.60000, 38.07000]],
    climbs: [
      { name: 'Monte del Serpente', inspiredBy: 'The coiling road to the top', ramps: [[5.6,500,12]] },
    ],
    towns: [
      { name: 'Piano Grande', km: 4.0, length: 220, village: true },
      { name: 'Cava Antica', km: 12.0, length: 200, village: true },
      { name: 'Tre Ulivi', km: 21.0, length: 200, village: true },
      { name: 'Porta del Monte', km: 27.0, length: 160, village: true },
      { name: 'Valle Chiara', km: 41.0, length: 200, village: true },
    ],
  },
  'black-spruce': {
    // Planned on 2026-12-14; replaces the generated 'vosges'. Heights: design/black-spruce.json.
    code: 'S-black',
    realPlaces: ['Hohwald', 'Vosges', 'Alsace', 'Barr', 'Andlau', 'France'],
    name: 'Black Spruce Cols',
    description: 'Four climbs through dark spruce forest, the long col in the middle.',
    difficulty: 'medium',
    landscape: 'spruce',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 1100, treeline: 1450, snowline: 1900, waterLevel: null, forestDensity: 0.62, biome: 'spruce' },
    via: [[7.41900, 48.38700], [7.32600, 48.40600], [7.27500, 48.39600], [7.29000, 48.36000], [7.35000, 48.35000], [7.44000, 48.39000]],
    climbs: [
      { name: 'Col de la Mousse', inspiredBy: 'The opening col' },
      { name: 'Cote de la Source', inspiredBy: 'The short step' },
      { name: 'Col des Sangliers', inspiredBy: 'The long col', ramps: [[4.2,400,11]] },
      { name: 'Rampe des Myrtilles', inspiredBy: 'The last kick', ramps: [[0.9,300,13]] },
    ],
    river: 6,
    towns: [
      { name: 'Sapinval', km: 8.0, length: 200, village: true },
      { name: 'Les Scieries', km: 20.0, length: 220, village: true },
      { name: 'Pont Noir', km: 34.0, length: 200, village: true },
    ],
  },
  'ember-fields': {
    // Planned on 2026-12-14; replaces the generated 'glenmass'. Heights: design/ember-fields.json.
    code: 'D-ember',
    realPlaces: ['Femes', 'Yaiza', 'Lanzarote', 'Canary', 'Spain'],
    name: 'Ember Fields',
    description: 'A short loop over bare volcanic country, four even climbs.',
    difficulty: 'medium',
    landscape: 'desert',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 1100, treeline: 2400, snowline: 6000, waterLevel: null, forestDensity: 0.02, biome: 'desert' },
    via: [[-13.76600, 28.95200], [-13.74500, 28.91500], [-13.80000, 28.89000], [-13.82500, 28.93000]],
    climbs: [
      { name: 'Cinder Rise', inspiredBy: 'The first step' },
      { name: 'Ash Step', inspiredBy: 'The second step' },
      { name: 'Clinker Hill', inspiredBy: 'The third step' },
      { name: 'Caldera Lip', inspiredBy: 'The last step' },
    ],
    towns: [
      { name: 'Los Hornos', km: 0.6, length: 160, village: true },
      { name: 'Casa Ceniza', km: 9.8, length: 180, village: true },
    ],
  },
  'red-mesa': {
    // Planned on 2026-12-14; replaces the generated 'canyon'. Heights: design/red-mesa.json.
    code: 'D-mesa',
    realPlaces: ['Colorado', 'Rimrock', 'Fruita', 'Grand Junction', 'Monument Canyon', 'United States'],
    name: 'Red Mesa',
    description: 'One fifteen kilometre climb up to the mesa, then the long way down.',
    difficulty: 'medium',
    landscape: 'desert',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 1100, treeline: 2400, snowline: 6000, waterLevel: null, forestDensity: 0.02, biome: 'desert' },
    via: [[-108.72700, 39.13400], [-108.70000, 39.05500], [-108.64000, 39.03300], [-108.66500, 39.10500]],
    climbs: [
      { name: 'Mesa Grade', inspiredBy: 'The long road up the mesa', ramps: [[9.4,500,10]] },
    ],
    towns: [
      { name: 'Dry Fork', km: 6.0, length: 200, village: true },
      { name: 'Juniper Wells', km: 44.0, length: 200, village: true },
    ],
  },
  'gypsum-gulches': {
    // Planned on 2026-12-14; replaces the generated 'badlands'. Heights: design/gypsum-gulches.json.
    code: 'D-gypsum',
    realPlaces: ['Tabernas', 'Almeria', 'Andalusia', 'Spain'],
    name: 'Gypsum Gulches',
    description: 'Rolling desert road through dry gullies, with no long climb.',
    difficulty: 'hilly',
    landscape: 'desert',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 1100, treeline: 2400, snowline: 6000, waterLevel: null, forestDensity: 0.02, biome: 'desert' },
    via: [[-2.39300, 37.05100], [-2.32000, 37.07000], [-2.30000, 37.12000], [-2.40000, 37.10000]],
    climbs: [
    ],
    towns: [
      { name: 'Pozo Seco', km: 5.0, length: 180, village: true },
      { name: 'El Yeso', km: 19.0, length: 200, village: true },
    ],
  },
  'curlew-moor': {
    // Planned on 2026-12-14; replaces the generated 'highland'. Heights: design/curlew-moor.json.
    code: 'G-curlew',
    realPlaces: ['Isle of Man', 'Manx', 'Ramsey', 'Douglas', 'Peel'],
    name: 'Curlew Moor',
    description: 'A flat, open loop across the moor, good for a steady ride.',
    difficulty: 'flat',
    landscape: 'grass',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 520, treeline: 900, snowline: 1700, waterLevel: null, forestDensity: 0.12, biome: 'moor' },
    via: [[-4.38400, 54.32200], [-4.47000, 54.30000], [-4.52000, 54.33000], [-4.44000, 54.37000]],
    climbs: [
    ],
    river: 4,
    towns: [
      { name: 'Peatside', km: 4.0, length: 220, village: true },
      { name: 'Curlew Ford', km: 15.0, length: 220, village: true },
    ],
  },
  'granite-coves': {
    // Planned on 2026-12-14; replaces the generated 'brittany'. Heights: design/granite-coves.json.
    code: 'G-granite',
    realPlaces: ['Plouha', 'Brittany', 'Bretagne', 'Brieuc', 'France'],
    name: 'Granite Coves',
    description: 'Open grass and heath with two sharp climbs.',
    difficulty: 'medium',
    landscape: 'grass',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 420, treeline: 900, snowline: 1700, waterLevel: null, forestDensity: 0.18, biome: 'moor' },
    via: [[-2.83300, 48.64800], [-2.93000, 48.67700], [-2.95000, 48.72500], [-2.99000, 48.69000], [-2.89000, 48.64000]],
    climbs: [
      { name: 'Cote du Granit', inspiredBy: 'The first ramp', ramps: [[2.3,300,13]] },
      { name: 'Cote des Ajoncs', inspiredBy: 'The gorse hill', ramps: [[2.2,300,13]] },
    ],
    towns: [
      { name: 'Porz Louarn', km: 2.0, length: 200, village: true },
      { name: 'Lann Vraz', km: 15.0, length: 220, village: true },
      { name: 'Ker an Avel', km: 27.0, length: 180, village: true },
    ],
  },
  'heron-estuary': {
    // Planned on 2026-12-14; replaces the generated 'galicia'. Heights: design/heron-estuary.json.
    code: 'G-heron',
    realPlaces: ['Cambados', 'Galicia', 'Rias', 'Pontevedra', 'Spain'],
    name: 'Heron Estuary',
    description: 'Easy green lanes and one short climb.',
    difficulty: 'hilly',
    landscape: 'grass',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (user, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 460, treeline: 900, snowline: 1700, waterLevel: null, forestDensity: 0.2, biome: 'moor' },
    via: [[-8.81000, 42.51000], [-8.79000, 42.56000], [-8.73000, 42.54500], [-8.75000, 42.49000]],
    climbs: [
      { name: 'Alto da Garza', inspiredBy: 'The only climb', ramps: [[1.8,300,12.5]] },
    ],
    river: 4,
    towns: [
      { name: 'Ribeira Mansa', km: 3.0, length: 220, village: true },
      { name: 'O Cruceiro', km: 20.0, length: 200, village: true },
    ],
  },
  'alpe-du-geant': {
    // High Mountains, built on 2026-12-18 from the suggested replacements (docs/FREE_RIDE_REPLACEMENTS.html); replaces the generated 'alpine'.
    // The road is Samoëns, Col de Joux Plane, Morzine, Les Gets, Taninges · Haute-Savoie, France. The line is the cached data/osm/loop-<id>.json (waypoints every ~1.5 km along the measured replacement); heights: design/alpe-du-geant.json (the old loop's profile laid on it).
    code: 'M-geant',
    realPlaces: ['Samoëns', 'Col de Joux Plane', 'Morzine', 'Les Gets', 'Taninges', 'Haute-Savoie', 'France', 'Alps', 'Joux Plane'],
    name: 'Alpe du Geant',
    description: 'Classic alpine loop: one long climb of tight hairpins, a bendy descent and a rolling valley back.',
    difficulty: 'mountain',
    landscape: 'high',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (as the 28 planned loops, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 1860, treeline: 1900, snowline: 2300, waterLevel: null, forestDensity: 0.56, flora: 'alps' },
    via: [
      [6.63777, 46.10109], [6.65635, 46.09738], [6.67335, 46.09113], [6.69181, 46.08763], [6.71061, 46.08446],
      [6.72596, 46.08375], [6.71399, 46.09039], [6.70904, 46.09605], [6.70353, 46.10370], [6.71476, 46.10404],
      [6.71262, 46.10869], [6.70509, 46.11243], [6.71216, 46.11791], [6.71210, 46.12962], [6.69822, 46.12929],
      [6.69662, 46.13889], [6.70923, 46.13746], [6.70507, 46.14888], [6.70304, 46.15943], [6.70937, 46.16546],
      [6.70772, 46.17691], [6.70459, 46.18078], [6.69115, 46.18835], [6.68158, 46.18277], [6.67866, 46.17064],
      [6.66947, 46.15920], [6.65646, 46.14991], [6.64280, 46.14242], [6.62917, 46.13435], [6.62120, 46.12365],
      [6.60451, 46.11834], [6.59892, 46.10937], [6.60058, 46.10665], [6.61979, 46.10561]
    ],
    climbs: [
      { name: 'Alpe du Geant', inspiredBy: 'One long climb of tight hairpins, about an hour at 3.5 W/kg' },
    ],
    river: 6,
    towns: [
      { name: 'Les Granges Hautes', km: 3.9, length: 200, village: true },
      { name: 'Pre Neuf', km: 11.1, length: 200, village: true },
      { name: 'La Combe Claire', km: 22.4, length: 200, village: true },
      { name: 'Chalet du Lac', km: 28.2, length: 200, village: true },
      { name: 'Val Perdu', km: 37.3, length: 200, village: true },
      { name: 'Les Epiceas', km: 45.2, length: 200, village: true },
    ],
  },
  'giant-of-provence': {
    // High Mountains, built on 2026-12-18 from the suggested replacements (docs/FREE_RIDE_REPLACEMENTS.html); replaces the generated 'provence'.
    // The road is Saint-Étienne-de-Cuines, Col du Glandon, Col de la Croix de Fer, Saint-Jean-de-Maurienne · Savoie, France. The line is the cached data/osm/loop-<id>.json (waypoints every ~1.5 km along the measured replacement); heights: design/giant-of-provence.json (the old loop's profile laid on it).
    code: 'M-provence',
    realPlaces: ['Saint-Étienne-de-Cuines', 'Col du Glandon', 'Col de la Croix de Fer', 'Saint-Jean-de-Maurienne', 'Savoie', 'France', 'Maurienne', 'Alps', 'Glandon', 'Croix de Fer'],
    name: 'Giant of Provence',
    description: 'One giant bendy climb of more than twenty kilometres, with flat valley road before it and after it.',
    difficulty: 'mountain',
    landscape: 'high',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (as the 28 planned loops, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 2100, treeline: 2000, snowline: 2450, waterLevel: null, forestDensity: 0.56, flora: 'alps' },
    via: [
      [6.35205, 45.30140], [6.35304, 45.29021], [6.34701, 45.27918], [6.34237, 45.27073], [6.33004, 45.26079],
      [6.32201, 45.24935], [6.31526, 45.23753], [6.30982, 45.22720], [6.30625, 45.22963], [6.30423, 45.22629],
      [6.30637, 45.21400], [6.30579, 45.20227], [6.29640, 45.19357], [6.28183, 45.19635], [6.26714, 45.20324],
      [6.25427, 45.21235], [6.24018, 45.21984], [6.22319, 45.22075], [6.21724, 45.22511], [6.21608, 45.22761],
      [6.21464, 45.22921], [6.20346, 45.22749], [6.19114, 45.23664], [6.17597, 45.24053], [6.17134, 45.24261],
      [6.18084, 45.25036], [6.19346, 45.25921], [6.19800, 45.26826], [6.20839, 45.27713], [6.21834, 45.28778],
      [6.22998, 45.29604], [6.24479, 45.29998], [6.25531, 45.30759], [6.26452, 45.31507], [6.27134, 45.32021],
      [6.28243, 45.32973], [6.29002, 45.34028], [6.30391, 45.33626], [6.31646, 45.32655], [6.32523, 45.31532],
      [6.34034, 45.31188]
    ],
    climbs: [
      { name: 'Giant of Provence', inspiredBy: 'One long climb to the summit, about 1.7 hours at 3.5 W/kg', ramps: [[2.2,500,12.5],[12.7,500,13],[19.8,500,12]] },
    ],
    river: 6,
    towns: [
      { name: 'La Fontaine Haute', km: 5.1, length: 200, village: true },
      { name: 'Pont Rouge', km: 13.6, length: 200, village: true },
      { name: 'Les Melezes', km: 26.9, length: 200, village: true },
      { name: 'Combe Noire', km: 36.1, length: 200, village: true },
      { name: 'Hameau du Col', km: 48.3, length: 200, village: true },
      { name: 'Plan Fleuri', km: 55.7, length: 200, village: true },
    ],
  },
  'dolomite-crown': {
    // High Mountains, built on 2026-12-18 from the suggested replacements (docs/FREE_RIDE_REPLACEMENTS.html); replaces the generated 'dolomite'.
    // The road is Bad Tölz, Lenggries, Achenpass, Kreuth, Tegernsee · Bavarian Alps, Germany. The line is the cached data/osm/loop-<id>.json (waypoints every ~1.5 km along the measured replacement); heights: design/dolomite-crown.json (the old loop's profile laid on it).
    code: 'M-crown',
    realPlaces: ['Bad Tölz', 'Lenggries', 'Achenpass', 'Kreuth', 'Tegernsee', 'Bavarian Alps', 'Germany', 'Alps', 'Austria'],
    name: 'Dolomite Crown',
    description: 'A flat valley, then five climbs of three to five kilometres with a valley between them. Monte Grigio is the queen.',
    difficulty: 'mountain',
    landscape: 'high',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (as the 28 planned loops, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 1700, treeline: 1850, snowline: 2400, waterLevel: null, forestDensity: 0.56, flora: 'alps' },
    via: [
      [11.62058, 47.58448], [11.60396, 47.58306], [11.58719, 47.58199], [11.56829, 47.58556], [11.54935, 47.58621],
      [11.56217, 47.59342], [11.57580, 47.60216], [11.58729, 47.61287], [11.59524, 47.62480], [11.59394, 47.63811],
      [11.58897, 47.65046], [11.58590, 47.66358], [11.57899, 47.67598], [11.57314, 47.68845], [11.56979, 47.70144],
      [11.56697, 47.71465], [11.57058, 47.72761], [11.56709, 47.74046], [11.56143, 47.75291], [11.56529, 47.76192],
      [11.58255, 47.76010], [11.60135, 47.76221], [11.62081, 47.76183], [11.63837, 47.76780], [11.65701, 47.77024],
      [11.67568, 47.77031], [11.69261, 47.76364], [11.70928, 47.75690], [11.72710, 47.75303], [11.73820, 47.74533],
      [11.73984, 47.73243], [11.74895, 47.72070], [11.75520, 47.70966], [11.76662, 47.70027], [11.76801, 47.69047],
      [11.75909, 47.68077], [11.74999, 47.66962], [11.74919, 47.65672], [11.74509, 47.64359], [11.74547, 47.63026],
      [11.73342, 47.62287], [11.71391, 47.62238], [11.69450, 47.61909], [11.67540, 47.61553], [11.65807, 47.61213],
      [11.64028, 47.60880], [11.63618, 47.59653], [11.63291, 47.58426]
    ],
    spurs: [[11.5503355, 47.5864978, 11.5502735, 47.5865521]], // a finger the router rode out and back, 7 m beside the road (Dolomite Crown km 5.9)
    climbs: [
      { name: 'Sella Chiara', inspiredBy: 'The first climb, after the flat valley' },
      { name: 'Passo Nevoso', inspiredBy: 'The second climb' },
      { name: 'Forcella Rosa', inspiredBy: 'The third climb' },
      { name: 'Sella Grigia', inspiredBy: 'The fourth climb, straight before the queen' },
      { name: 'Monte Grigio', inspiredBy: 'The queen of the loop' },
    ],
    river: 6,
    towns: [
      { name: 'Birkfeld', km: 6.1, length: 200, village: true },
      { name: 'Hirschau', km: 18.2, length: 200, village: true },
      { name: 'Almwiese', km: 31.3, length: 200, village: true },
      { name: 'Larchbach', km: 42.9, length: 200, village: true },
      { name: 'Tannhof', km: 53.9, length: 200, village: true },
      { name: 'Weidmoos', km: 66.8, length: 200, village: true },
    ],
  },
  'pebble-shore': {
    // Green Hills, built on 2026-12-18 from the suggested replacements (docs/FREE_RIDE_REPLACEMENTS.html); replaces the generated 'riviera'.
    // The road is Rimini, Riccione, Cattolica, Gradara, San Giovanni in Marignano, Saludecio, Morciano di Romagna, Montescudo, Coriano · Adriatic coast and hinterland, Italy. The line is the cached data/osm/loop-<id>.json (waypoints every ~1.5 km along the measured replacement); heights: design/pebble-shore.json (the old loop's profile laid on it).
    code: 'G-pebble',
    realPlaces: ['Rimini', 'Riccione', 'Cattolica', 'Gradara', 'San Giovanni in Marignano', 'Saludecio', 'Morciano di Romagna', 'Montescudo', 'Coriano', 'Adriatic coast', 'hinterland', 'Italy', 'Adriatic', 'Romagna', 'Marche'],
    name: 'Pebble Shore',
    description: 'A fast coastal loop that stays almost flat, with one short headland climb. Most of the road is within about 1 %.',
    difficulty: 'flat',
    landscape: 'green',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (as the 28 planned loops, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    profile: 'car-eco',
    scenery: { mountainHeight: 420, treeline: 1600, snowline: 3000, waterLevel: null, forestDensity: 0.4, flora: 'lowland' },
    via: [
      [12.69327, 43.89709], [12.67800, 43.89904], [12.67363, 43.90938], [12.66484, 43.91466], [12.64902, 43.91460],
      [12.63151, 43.91329], [12.61304, 43.91395], [12.59529, 43.91701], [12.57766, 43.91941], [12.56189, 43.91426],
      [12.55318, 43.91918], [12.54238, 43.92031], [12.54122, 43.93038], [12.54896, 43.94061], [12.56257, 43.94873],
      [12.57218, 43.95956], [12.58110, 43.97027], [12.59699, 43.96889], [12.60392, 43.97551], [12.60534, 43.98826],
      [12.60177, 44.00022], [12.59697, 44.01271], [12.58573, 44.02261], [12.58098, 44.03451], [12.58205, 44.04146],
      [12.59800, 44.03680], [12.61214, 44.02820], [12.62614, 44.01946], [12.63336, 44.00807], [12.64388, 43.99979],
      [12.65663, 43.99217], [12.67267, 43.98754], [12.68659, 43.97879], [12.70171, 43.97108], [12.71496, 43.96399],
      [12.73260, 43.96324], [12.74823, 43.96062], [12.75205, 43.95327], [12.74660, 43.94211], [12.73329, 43.93448],
      [12.72281, 43.92529], [12.71642, 43.91380], [12.70050, 43.90827]
    ],
    climbs: [
      { name: 'Pebble Kicker', inspiredBy: 'A short headland climb' },
    ],
    river: 5,
    towns: [
      { name: 'Borgo Mare', km: 5.3, length: 200, village: true },
      { name: 'Torre Sabbia', km: 14.3, length: 200, village: true },
      { name: 'Villa Pineta', km: 26.6, length: 200, village: true },
      { name: 'Case Bianche', km: 37.2, length: 200, village: true },
      { name: 'Poggio Alto', km: 47.8, length: 200, village: true },
      { name: 'Fornace', km: 58.6, length: 200, village: true },
    ],
  },
  'polder-lanes': {
    // Green Hills, built on 2026-12-18 from the suggested replacements (docs/FREE_RIDE_REPLACEMENTS.html); replaces the generated 'lowlands'.
    // The road is Goes, Kapelle, Kruiningen, Krabbendijke, Yerseke, Wemeldinge, Kattendijke · Zuid-Beveland, Zeeland, Netherlands. The line is the cached data/osm/loop-<id>.json (waypoints every ~1.5 km along the measured replacement); heights: design/polder-lanes.json (the old loop's profile laid on it).
    code: 'G-polder',
    realPlaces: ['Goes', 'Kapelle', 'Kruiningen', 'Krabbendijke', 'Yerseke', 'Wemeldinge', 'Kattendijke', 'Zuid-Beveland', 'Zeeland', 'Netherlands', 'Beveland', 'Oosterschelde'],
    name: 'Polder Lanes',
    description: 'A fast flat plain of dykes and lanes. Two short bridge rises sit together in the middle of the loop.',
    difficulty: 'flat',
    landscape: 'green',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (as the 28 planned loops, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 120, treeline: 1600, snowline: 3000, waterLevel: null, forestDensity: 0.18, flora: 'lowland' },
    via: [
      [4.04617, 51.49795], [4.02860, 51.50319], [4.00855, 51.49852], [4.00361, 51.50611], [3.99915, 51.51753],
      [3.98228, 51.52057], [3.96168, 51.51861], [3.94658, 51.52161], [3.93165, 51.51841], [3.91351, 51.51497],
      [3.90276, 51.50689], [3.90025, 51.49857], [3.92049, 51.49677], [3.94011, 51.49317], [3.96019, 51.49143],
      [3.96109, 51.47924], [3.98057, 51.47981], [3.99018, 51.47052], [4.00823, 51.46926], [4.01763, 51.45853],
      [4.03290, 51.44984], [4.04993, 51.44346], [4.06900, 51.43783], [4.08978, 51.43584], [4.10986, 51.43106],
      [4.10497, 51.43916], [4.08602, 51.44589], [4.07443, 51.45659], [4.05544, 51.46176], [4.04834, 51.47300],
      [4.04912, 51.48604]
    ],
    climbs: [
      { name: 'Harbour Rise', inspiredBy: 'A short rise over a bridge' },
      { name: 'Dike Top', inspiredBy: 'The second bridge rise, straight after' },
    ],
    towns: [
      { name: 'Dijkhoek', km: 4.7, length: 200, village: true },
      { name: 'Molenpolder', km: 14.1, length: 200, village: true },
      { name: 'Kreekdorp', km: 22.3, length: 200, village: true },
      { name: 'Zandweg', km: 32.7, length: 200, village: true },
      { name: 'Oudland', km: 42.5, length: 200, village: true },
    ],
  },
  'cypress-ridges': {
    // Limestone Hills, built on 2026-12-18 from the suggested replacements (docs/FREE_RIDE_REPLACEMENTS.html); replaces the generated 'tuscany'.
    // The road is Montalcino, Castelnuovo dell’Abate, Castiglione d’Orcia, Bagno Vignoni, Pienza, San Quirico d’Orcia · Val d’Orcia, Tuscany, Italy. The line is the cached data/osm/loop-<id>.json (waypoints every ~1.5 km along the measured replacement); heights: design/cypress-ridges.json (the old loop's profile laid on it).
    code: 'L-cypress',
    realPlaces: ['Montalcino', 'Castelnuovo dell’Abate', 'Castiglione d’Orcia', 'Bagno Vignoni', 'Pienza', 'San Quirico d’Orcia', 'Val d’Orcia', 'Tuscany', 'Italy', 'Toscana', 'Orcia', 'Siena'],
    name: 'Cypress Ridges',
    description: 'Two vineyard ridges with a valley between them. The run-in and the road home stay on the flat.',
    difficulty: 'flat',
    landscape: 'limestone',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (as the 28 planned loops, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    profile: 'car-eco',
    scenery: { mountainHeight: 620, treeline: 1400, snowline: 4000, forestDensity: 0.35, flora: 'cypressCoast', waterLevel: null, biome: 'mediterranean' },
    via: [
      [11.65342, 43.09171], [11.66349, 43.08535], [11.67735, 43.07766], [11.67503, 43.07508], [11.67795, 43.06642],
      [11.68542, 43.05677], [11.68549, 43.04464], [11.68803, 43.03210], [11.68279, 43.02880], [11.66524, 43.03239],
      [11.64723, 43.03462], [11.62923, 43.03338], [11.62618, 43.02445], [11.61911, 43.01522], [11.62171, 43.00731],
      [11.61347, 43.00202], [11.60385, 42.99203], [11.60022, 42.97915], [11.58644, 42.97178], [11.57915, 42.97273],
      [11.56943, 42.97209], [11.55866, 42.97624], [11.54764, 42.97566], [11.54114, 42.98452], [11.53181, 42.98907],
      [11.52111, 42.99627], [11.52662, 43.00878], [11.52008, 43.02032], [11.50835, 43.02958], [11.49998, 43.04050],
      [11.49704, 43.05014], [11.49008, 43.05738], [11.50277, 43.05176], [11.51797, 43.04989], [11.52212, 43.06035],
      [11.53764, 43.06637], [11.54865, 43.06667], [11.56594, 43.06445], [11.58111, 43.06922], [11.59340, 43.06002],
      [11.60957, 43.06296], [11.62016, 43.07311], [11.62919, 43.08211], [11.64511, 43.08168]
    ],
    climbs: [
      { name: 'Poggio Alto', inspiredBy: 'The first ridge' },
      { name: 'Colle di Vino', inspiredBy: 'The second ridge' },
    ],
    river: 5,
    towns: [
      { name: 'Podere Alto', km: 6, length: 200, village: true },
      { name: 'Cipressi', km: 16.6, length: 200, village: true },
      { name: 'Borgo Vigna', km: 26.2, length: 200, village: true },
      { name: 'Pieve Vecchia', km: 39.1, length: 200, village: true },
      { name: 'Fonte Chiara', km: 50, length: 200, village: true },
      { name: 'Colle Rosso', km: 61.1, length: 200, village: true },
    ],
  },
  'almond-coast': {
    // Limestone Hills, built on 2026-12-18 from the suggested replacements (docs/FREE_RIDE_REPLACEMENTS.html); replaces the generated 'levante'.
    // The road is Dénia, Xàbia, Cap de la Nau, Moraira, Calp, Benissa · Costa Blanca, Spain. The line is the cached data/osm/loop-<id>.json (waypoints every ~1.5 km along the measured replacement); heights: design/almond-coast.json (the old loop's profile laid on it).
    code: 'L-almond',
    realPlaces: ['Dénia', 'Xàbia', 'Cap de la Nau', 'Moraira', 'Calp', 'Benissa', 'Costa Blanca', 'Spain', 'Alicante', 'Valencia'],
    name: 'Almond Coast',
    description: 'Long flat sea roads. Col del Far and Costa Alta stay together. Cap de Marina sits on its own, near the end of the loop.',
    difficulty: 'hilly',
    landscape: 'limestone',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (as the 28 planned loops, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 800, treeline: 1400, snowline: 4000, forestDensity: 0.25, flora: 'mediterranean', waterLevel: null, biome: 'mediterranean' },
    via: [
      [0.14321, 38.72795], [0.13970, 38.71636], [0.13580, 38.70370], [0.13303, 38.69103], [0.12556, 38.68598],
      [0.11202, 38.67943], [0.10218, 38.67540], [0.09383, 38.67165], [0.08472, 38.66540], [0.07754, 38.65631],
      [0.06566, 38.64779], [0.05015, 38.64617], [0.05131, 38.64954], [0.06016, 38.66005], [0.06937, 38.67097],
      [0.07427, 38.68320], [0.08048, 38.69504], [0.07886, 38.70719], [0.07155, 38.71662], [0.05677, 38.71600],
      [0.04605, 38.72013], [0.03587, 38.72775], [0.02354, 38.73549], [0.01953, 38.74576], [0.02443, 38.75299],
      [0.03870, 38.75880], [0.05152, 38.76499], [0.06447, 38.77230], [0.07719, 38.77994], [0.07242, 38.78997],
      [0.06970, 38.80272], [0.06174, 38.81443], [0.06606, 38.82608], [0.07937, 38.83252], [0.09271, 38.83774],
      [0.10757, 38.83911], [0.11973, 38.83521], [0.13412, 38.82900], [0.14366, 38.81868], [0.14731, 38.81406],
      [0.15697, 38.80390], [0.15763, 38.79416], [0.16643, 38.78900], [0.17938, 38.78310], [0.18638, 38.77096],
      [0.19544, 38.76159], [0.20299, 38.75088], [0.21119, 38.74102], [0.21250, 38.73911], [0.20000, 38.74425],
      [0.18814, 38.74835], [0.17768, 38.75398], [0.16592, 38.74590], [0.15279, 38.73785]
    ],
    climbs: [
      { name: 'Col del Far', inspiredBy: 'The first of two climbs together' },
      { name: 'Costa Alta', inspiredBy: 'The second, straight after' },
      { name: 'Cap de Marina', inspiredBy: 'A climb on its own, near the end' },
    ],
    river: 4,
    towns: [
      { name: 'Cala Blanca', km: 6.6, length: 200, village: true },
      { name: 'Els Ametlers', km: 18.6, length: 200, village: true },
      { name: 'Penya Roja', km: 34.9, length: 200, village: true },
      { name: 'Mas Nou', km: 45.9, length: 200, village: true },
      { name: 'Raco del Sol', km: 61.1, length: 200, village: true },
      { name: 'Marjal', km: 72.4, length: 200, village: true },
    ],
  },
  'spruce-rim': {
    // Sprucelands, built on 2026-12-18 from the suggested replacements (docs/FREE_RIDE_REPLACEMENTS.html); replaces the generated 'normandy'.
    // The road is Wernigerode, Schierke, Braunlage, Torfhaus, Bad Harzburg, Ilsenburg · Harz, Germany. The line is the cached data/osm/loop-<id>.json (waypoints every ~1.5 km along the measured replacement); heights: design/spruce-rim.json (the old loop's profile laid on it).
    code: 'S-rim',
    realPlaces: ['Wernigerode', 'Schierke', 'Braunlage', 'Torfhaus', 'Bad Harzburg', 'Ilsenburg', 'Harz', 'Germany', 'Lower Saxony', 'Saxony-Anhalt'],
    name: 'Spruce Rim',
    description: 'Two spruce ridges with a forest valley between them, and long flat roads on either side for the sprints.',
    difficulty: 'flat',
    landscape: 'spruce',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (as the 28 planned loops, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    profile: 'car-eco',
    scenery: { mountainHeight: 1100, treeline: 1450, snowline: 1900, waterLevel: null, forestDensity: 0.62, biome: 'spruce' },
    via: [
      [10.67377, 51.88605], [10.67445, 51.87304], [10.68401, 51.86537], [10.70210, 51.85947], [10.72093, 51.85465],
      [10.73903, 51.84847], [10.75658, 51.84090], [10.77558, 51.83623], [10.78224, 51.83467], [10.76615, 51.82771],
      [10.74915, 51.82033], [10.73514, 51.81130], [10.73509, 51.79893], [10.73952, 51.78701], [10.73625, 51.78084],
      [10.72571, 51.77008], [10.71533, 51.75917], [10.69950, 51.75861], [10.68497, 51.75515], [10.69002, 51.74647],
      [10.67624, 51.73924], [10.65600, 51.73796], [10.63550, 51.73448], [10.61672, 51.72784], [10.60787, 51.73514],
      [10.59024, 51.74020], [10.57276, 51.74705], [10.55442, 51.75288], [10.54689, 51.76542], [10.55167, 51.77763],
      [10.54628, 51.79044], [10.53682, 51.80206], [10.52584, 51.81256], [10.52200, 51.82535], [10.52960, 51.83724],
      [10.53843, 51.84707], [10.55139, 51.85627], [10.55870, 51.86865], [10.56513, 51.88115], [10.57699, 51.88465],
      [10.59284, 51.88710], [10.60866, 51.89628], [10.62887, 51.90035], [10.65010, 51.90076], [10.66562, 51.89798]
    ],
    climbs: [
      { name: 'Spruce Ridge', inspiredBy: 'The first ridge' },
      { name: 'Rim Climb', inspiredBy: 'The second ridge' },
    ],
    river: 6,
    towns: [
      { name: 'Kohlerplatz', km: 5.6, length: 200, village: true },
      { name: 'Fichtenau', km: 16.7, length: 200, village: true },
      { name: 'Moorwinkel', km: 29.6, length: 200, village: true },
      { name: 'Silbergrund', km: 38.7, length: 200, village: true },
      { name: 'Klippenhof', km: 50.4, length: 200, village: true },
      { name: 'Bergwiese', km: 61.2, length: 200, village: true },
    ],
  },
  'timber-ramps': {
    // Sprucelands, built on 2026-12-18 from the suggested replacements (docs/FREE_RIDE_REPLACEMENTS.html); replaces the generated 'eifel'.
    // The road is Gehlberg, Zella-Mehlis, Oberhof, Suhl, Schmiedefeld am Rennsteig · Thuringian Forest, Germany. The line is the cached data/osm/loop-<id>.json (waypoints every ~1.5 km along the measured replacement); heights: design/timber-ramps.json (the old loop's profile laid on it).
    code: 'S-timber',
    realPlaces: ['Gehlberg', 'Zella-Mehlis', 'Oberhof', 'Suhl', 'Schmiedefeld am Rennsteig', 'Thuringian Forest', 'Germany', 'Thuringia', 'Rennsteig'],
    name: 'Timber Ramps',
    description: 'Rolling forest roads with eight short ramps of 200 to 500 m at 6 to 8 %. A few come in pairs. The rest are separated by flat.',
    difficulty: 'flat',
    landscape: 'spruce',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (as the 28 planned loops, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    profile: 'car-eco',
    scenery: { mountainHeight: 1100, treeline: 1450, snowline: 1900, waterLevel: null, forestDensity: 0.62, biome: 'spruce' },
    via: [
      [10.69201, 50.60217], [10.68974, 50.61165], [10.69915, 50.62159], [10.69623, 50.63387], [10.67933, 50.64092],
      [10.66979, 50.65164], [10.65875, 50.65897], [10.66898, 50.66518], [10.68468, 50.66647], [10.68495, 50.67891],
      [10.70032, 50.68336], [10.71284, 50.69155], [10.72361, 50.69337], [10.73462, 50.68494], [10.73469, 50.67318],
      [10.74495, 50.66340], [10.75594, 50.65343], [10.77320, 50.65355], [10.77627, 50.64110], [10.78697, 50.63158],
      [10.79754, 50.62746], [10.81436, 50.62868], [10.82873, 50.62133], [10.82356, 50.61007], [10.80950, 50.60844],
      [10.79046, 50.60758], [10.77970, 50.61815], [10.76424, 50.61457], [10.74517, 50.61560], [10.73182, 50.61523],
      [10.72382, 50.61372], [10.70781, 50.61209], [10.70726, 50.60280]
    ],
    climbs: [
      { name: 'Honberg', inspiredBy: 'A short ramp, the first of a pair' },
      { name: 'Pinnerberg', inspiredBy: 'The second of the pair' },
      { name: 'Wolfsberg', inspiredBy: 'A ramp after a flat' },
      { name: 'Krausberg', inspiredBy: 'A short ramp' },
      { name: 'Muhlenberg', inspiredBy: 'The first of a pair' },
      { name: 'Hochstein', inspiredBy: 'The second of the pair' },
      { name: 'Drachenberg', inspiredBy: 'A ramp after a flat' },
      { name: 'Kasberg', inspiredBy: 'The last ramp' },
    ],
    river: 6,
    towns: [
      { name: 'Holzbach', km: 4.1, length: 200, village: true },
      { name: 'Waldhaus', km: 12.4, length: 200, village: true },
      { name: 'Kiefernfeld', km: 21.1, length: 200, village: true },
      { name: 'Rodeland', km: 29.4, length: 200, village: true },
      { name: 'Sagemuhle', km: 37.2, length: 200, village: true },
      { name: 'Buchhain', km: 46.2, length: 200, village: true },
    ],
  },
  'flanders-lanes': {
    // Sprucelands, built on 2026-12-18 from the suggested replacements (docs/FREE_RIDE_REPLACEMENTS.html); replaces the generated 'flanders'.
    // The road is Zwiesel and Bodenmais · Bavarian Forest, Germany (the far side was routed toward Regen). The line is the cached data/osm/loop-<id>.json (waypoints every ~1.5 km along the measured replacement); heights: design/flanders-lanes.json (the old loop's profile laid on it).
    code: 'S-flanders',
    realPlaces: ['Zwiesel', 'Bodenmais', 'Bavarian Forest', 'Germany', 'Regen', 'Bavaria', 'Bohemian'],
    name: 'Flanders Lanes',
    description: 'Flat lanes broken by short steep bergs. One classic finishes in town, another on the last hill.',
    difficulty: 'hilly',
    landscape: 'spruce',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (as the 28 planned loops, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    profile: 'car-eco',
    scenery: { mountainHeight: 1100, treeline: 1450, snowline: 1900, waterLevel: null, forestDensity: 0.62, biome: 'spruce' },
    via: [
      [12.98910, 49.02058], [12.99088, 49.03119], [12.99518, 49.04241], [13.01299, 49.04668], [13.03177, 49.05080],
      [13.04894, 49.05681], [13.06717, 49.06120], [13.08516, 49.06418], [13.10089, 49.05618], [13.11376, 49.04635],
      [13.12084, 49.03403], [13.13154, 49.02369], [13.14656, 49.01526], [13.16544, 49.01667], [13.18393, 49.01638],
      [13.19896, 49.00976], [13.21537, 49.01058], [13.21992, 49.00298], [13.20828, 48.99426], [13.19062, 48.98983],
      [13.17271, 48.98758], [13.16153, 48.98167], [13.14632, 48.97380], [13.13193, 48.96503], [13.11317, 48.96575],
      [13.09490, 48.97021], [13.07941, 48.97852], [13.06597, 48.98748], [13.05145, 48.99599], [13.03247, 48.99891],
      [13.01480, 48.99809], [13.00255, 48.99124], [12.98569, 48.98720], [12.98171, 48.99674], [12.98293, 49.00951]
    ],
    climbs: [
      { name: 'Berg van Zand', inspiredBy: 'The first berg' },
      { name: 'Muur van Kerk', inspiredBy: 'A short steep wall' },
      { name: 'Kop van Eik', inspiredBy: 'A longer berg' },
      { name: 'Paterheuvel', inspiredBy: 'A berg behind a flat' },
      { name: 'Oude Kassei', inspiredBy: 'A classic berg that finishes in town' },
      { name: 'Kapelberg', inspiredBy: 'The last berg, on the last hill' },
    ],
    river: 6,
    towns: [
      { name: 'Zandhoek', km: 4.3, length: 200, village: true },
      { name: 'Kerkdreef', km: 13.8, length: 200, village: true },
      { name: 'Molenstraat', km: 22.2, length: 200, village: true },
      { name: 'Eikenhof', km: 31.9, length: 200, village: true },
      { name: 'Veldwijk', km: 39.7, length: 200, village: true },
      { name: 'Heuvelrand', km: 48.8, length: 200, village: true },
    ],
  },
  'gritstone-circuit': {
    // Grasslands, built on 2026-12-18 from the suggested replacements (docs/FREE_RIDE_REPLACEMENTS.html); replaces the generated 'condroz'.
    // The road is Hathersage, Castleton, Winnats Pass, Peak Forest, Tideswell, Eyam · Peak District, England. The line is the cached data/osm/loop-<id>.json (waypoints every ~1.5 km along the measured replacement); heights: design/gritstone-circuit.json (the old loop's profile laid on it).
    code: 'R-gritstone',
    realPlaces: ['Hathersage', 'Castleton', 'Winnats Pass', 'Peak Forest', 'Tideswell', 'Eyam', 'Peak District', 'England', 'Derbyshire', 'United Kingdom'],
    name: 'Gritstone Circuit',
    description: 'A short loop with four climbs: a steep wall, a ridge climb, a ramp and a long rise.',
    difficulty: 'flat',
    landscape: 'grass',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (as the 28 planned loops, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    profile: 'safety',
    scenery: { mountainHeight: 520, forestDensity: 0.12, treeline: 900, snowline: 1700, waterLevel: null, biome: 'moor' },
    via: [
      [-1.68938, 53.33755], [-1.66861, 53.33222], [-1.65324, 53.32577], [-1.64361, 53.31366], [-1.63975, 53.30129],
      [-1.64178, 53.28933], [-1.65475, 53.28046], [-1.67526, 53.28404], [-1.69420, 53.29031], [-1.71630, 53.28840],
      [-1.73551, 53.29337], [-1.75612, 53.28794], [-1.77223, 53.27851], [-1.79238, 53.28150], [-1.80424, 53.29009],
      [-1.81193, 53.30267], [-1.81562, 53.31095], [-1.83380, 53.31804], [-1.84928, 53.32763], [-1.82993, 53.33217],
      [-1.81195, 53.34022], [-1.79227, 53.34145], [-1.77385, 53.34132], [-1.75394, 53.34157], [-1.73615, 53.34666],
      [-1.71884, 53.35173], [-1.70280, 53.34487]
    ],
    climbs: [
      { name: 'Gritstone Wall', inspiredBy: 'A short steep wall' },
      { name: 'Moor Edge', inspiredBy: 'A ridge climb' },
      { name: 'Cairn Ramp', inspiredBy: 'A steady ramp' },
      { name: 'Heather Rise', inspiredBy: 'A long rise' },
    ],
    river: 4,
    towns: [
      { name: 'Edgeley', km: 4.4, length: 200, village: true },
      { name: 'Millstone Hollow', km: 12.1, length: 200, village: true },
      { name: 'Heatherside', km: 20.8, length: 200, village: true },
      { name: 'Cairn Row', km: 27.6, length: 200, village: true },
      { name: 'Stanbrook', km: 37.4, length: 200, village: true },
    ],
  },
  'wall-lanes': {
    // Grasslands, built on 2026-12-18 from the suggested replacements (docs/FREE_RIDE_REPLACEMENTS.html); replaces the generated 'limburg'.
    // The road is Bocholtz, Voerendaal, Klimmen, Valkenburg, Margraten, Sint Geertruid, Noorbeek, Hombourg, Vaals · South Limburg, Netherlands (and the Belgian border villages). The line is the cached data/osm/loop-<id>.json (waypoints every ~1.5 km along the measured replacement); heights: design/wall-lanes.json (the old loop's profile laid on it).
    code: 'R-walls',
    realPlaces: ['Bocholtz', 'Voerendaal', 'Klimmen', 'Valkenburg', 'Margraten', 'Sint Geertruid', 'Noorbeek', 'Hombourg', 'Vaals', 'South Limburg', 'Netherlands', 'and the Belgian border villages', 'Limburg', 'Belgium'],
    name: 'Wall Lanes',
    description: 'Mostly flat lanes, broken by ten short walls of about 500 m at 8 to 10 %. Some walls sit one after another. Others have a flat road between them.',
    difficulty: 'flat',
    landscape: 'grass',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (as the 28 planned loops, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 320, forestDensity: 0.2, treeline: 900, snowline: 1700, waterLevel: null, biome: 'moor' },
    via: [
      [5.89121, 50.73887], [5.87916, 50.73058], [5.86524, 50.73177], [5.85554, 50.74365], [5.84572, 50.75221],
      [5.82793, 50.75882], [5.81694, 50.76800], [5.80505, 50.77332], [5.80860, 50.78498], [5.80473, 50.79695],
      [5.80484, 50.80972], [5.81894, 50.81847], [5.80483, 50.82643], [5.81603, 50.83118], [5.82126, 50.84202],
      [5.82250, 50.85332], [5.83044, 50.86490], [5.84471, 50.86813], [5.86515, 50.86802], [5.88376, 50.86849],
      [5.90095, 50.86679], [5.91752, 50.85945], [5.93210, 50.86273], [5.94495, 50.85379], [5.96355, 50.84744],
      [5.97930, 50.83938], [5.99018, 50.82904], [5.99915, 50.81869], [5.99998, 50.80738], [5.99537, 50.79474],
      [5.99163, 50.78534], [5.98914, 50.77474], [5.99915, 50.76549], [6.00121, 50.75337], [5.98752, 50.74410],
      [5.97046, 50.74131], [5.95401, 50.73676], [5.93567, 50.73061], [5.91951, 50.72282], [5.90401, 50.72822]
    ],
    climbs: [
      { name: 'Mergelwand', inspiredBy: 'The first wall' },
      { name: 'Kalkberg', inspiredBy: 'The second wall, straight after' },
      { name: 'Heuvelwand', inspiredBy: 'The third wall, straight after' },
      { name: 'Akkerberg', inspiredBy: 'A wall on its own' },
      { name: 'Leemberg', inspiredBy: 'A wall on its own' },
      { name: 'Wijnberg', inspiredBy: 'A wall' },
      { name: 'Beekwand', inspiredBy: 'The second of two together' },
      { name: 'Molenberg', inspiredBy: 'The third of three together' },
      { name: 'Bronberg', inspiredBy: 'A wall behind a flat' },
      { name: 'Kruisberg', inspiredBy: 'The last wall' },
    ],
    river: 4,
    towns: [
      { name: 'Holleweg', km: 5.1, length: 200, village: true },
      { name: 'Kasteelhof', km: 15.3, length: 200, village: true },
      { name: 'Heuvelhof', km: 25.8, length: 200, village: true },
      { name: 'Akkerrand', km: 36.9, length: 200, village: true },
      { name: 'Mergelkuil', km: 45.8, length: 200, village: true },
      { name: 'Windmolen', km: 56, length: 200, village: true },
    ],
  },
  'headland-run': {
    // Limestone Hills, built on 2026-12-18 from the suggested replacements (docs/FREE_RIDE_REPLACEMENTS.html); replaces the generated 'corsica'.
    // The road is Gijón, Candás, Luanco, Avilés, Corvera de Asturias, Llanera · Asturian coast and hinterland, Spain. The line is the cached data/osm/loop-<id>.json (waypoints every ~1.5 km along the measured replacement); heights: design/headland-run.json (the old loop's profile laid on it).
    code: 'L-headland',
    realPlaces: ['Gijón', 'Candás', 'Luanco', 'Avilés', 'Corvera de Asturias', 'Llanera', 'Asturian coast', 'hinterland', 'Spain', 'Asturias', 'Cantabrian', 'Gijon'],
    name: 'Headland Run',
    description: 'A long coast with ten short capes of 300 to 800 m at 6 to 10 %. Some capes follow straight on. Others wait behind a flat stretch.',
    difficulty: 'flat',
    landscape: 'limestone',
    design: true,
    // The planned line, gravel stretches ridden as asphalt (as the 28 planned loops, 2026-12-14). The line itself is
    // the cached data/osm/loop-<id>.json: do not delete it to route again.
    allPaved: true,
    scenery: { mountainHeight: 480, treeline: 1400, snowline: 4000, forestDensity: 0.4, flora: 'mediterranean', waterLevel: null, biome: 'mediterranean' },
    via: [
      [-5.84626, 43.59379], [-5.86302, 43.58978], [-5.87525, 43.58051], [-5.88556, 43.57096], [-5.90164, 43.56620],
      [-5.91188, 43.55633], [-5.91780, 43.55240], [-5.90605, 43.54633], [-5.89833, 43.53665], [-5.88441, 43.53120],
      [-5.87177, 43.52353], [-5.86861, 43.51097], [-5.85946, 43.49963], [-5.84728, 43.48957], [-5.84796, 43.48019],
      [-5.84629, 43.47249], [-5.84646, 43.46299], [-5.82858, 43.46388], [-5.81212, 43.46559], [-5.79997, 43.47228],
      [-5.78790, 43.48000], [-5.78778, 43.49288], [-5.78418, 43.50351], [-5.76911, 43.50317], [-5.75295, 43.50720],
      [-5.74046, 43.51256], [-5.72568, 43.51740], [-5.71474, 43.52451], [-5.69839, 43.52990], [-5.68651, 43.52783],
      [-5.67619, 43.53542], [-5.68577, 43.54049], [-5.70397, 43.53838], [-5.72036, 43.53757], [-5.72983, 43.54743],
      [-5.73837, 43.55715], [-5.74278, 43.56912], [-5.75364, 43.57781], [-5.76262, 43.58864], [-5.77323, 43.59302],
      [-5.77816, 43.60400], [-5.79012, 43.60757], [-5.79947, 43.61412], [-5.81546, 43.60752], [-5.83053, 43.59996]
    ],
    climbs: [
      { name: 'Cape Rise', inspiredBy: 'A short cape on the coast road' },
      { name: 'Punta Brava', inspiredBy: 'A short cape, straight after' },
      { name: 'Cove Wall', inspiredBy: 'A steep wall above the cove' },
      { name: 'Lighthouse Ramp', inspiredBy: 'A cape behind a flat stretch' },
      { name: 'Cliff Road', inspiredBy: 'A cape on the cliff road' },
      { name: 'Gull Rise', inspiredBy: 'A short rise' },
      { name: 'Quarry Wall', inspiredBy: 'A short steep wall' },
      { name: 'Sea Pass', inspiredBy: 'A cape with a sea view' },
      { name: 'Bell Cape', inspiredBy: 'The ninth cape' },
      { name: 'Dune Kicker', inspiredBy: 'The last cape' },
    ],
    river: 5,
    towns: [
      { name: 'La Punta', km: 4.4, length: 200, village: true },
      { name: 'Playa Honda', km: 16.9, length: 200, village: true },
      { name: 'Casas del Cabo', km: 27.9, length: 200, village: true },
      { name: 'Vega Alta', km: 39.3, length: 200, village: true },
      { name: 'El Molino', km: 50.7, length: 200, village: true },
      { name: 'Llosa Nueva', km: 61.8, length: 200, village: true },
    ],
  },
};
