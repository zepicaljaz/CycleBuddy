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
};
