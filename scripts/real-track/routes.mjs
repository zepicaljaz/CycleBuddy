// Real routes (list A of docs/FREE_RIDE_LOOPS.md): famous real-life loops with their real
// names, real nature, towns, tunnels and bridges. Built by build-loop.mjs like the landscape
// loops (same fields as loops.mjs), with these differences:
//   - written to src/routes/real/routes/<id>.json, listed in their own Free ride category;
//   - names are the real ones (towns, climbs, lakes);
//   - each climb with a published profile gives `profile`: km gradients from the foot, with
//     `sources`. The road height over the climb follows it (house rule); the road between
//     climbs follows open elevation data (decided 2026-12-09);
//   - `scenery` is the real place's (biome, rock, trees), not a landscape's.
//
// Fields as in loops.mjs, plus:
//   country    shown under the name.
//   climbs[].km       [from, to] on the built line (km from the start), the foot and the top.
//   climbs[].profile  { kmGrades, lastKmLength, gain, sources } from a published profile.
//   towns[].at        [lon, lat] of the village centre on the road; real name.

export const ROUTES = {
  'sella-ronda': {
    code: 'A1',
    name: 'Sella Ronda',
    country: 'Italy',
    region: 'Dolomites',
    description: 'Four Dolomite passes round the Sella massif: Gardena, Campolongo, Pordoi and Sella, with Colfosco, Corvara and Arabba between them.',
    difficulty: 'mountain',
    scenery: { mountainHeight: 1700, treeline: 2150, snowline: 2900, waterLevel: null, forestDensity: 0.7, rockTone: 'pale', flora: 'dolomites', legGround: true, liftCuttings: true, houses: { look: 'ladin' },
      // `legGround` (Aljaž, Dec 2026) took away the mounds beside the road, and with them the drops the
      // rules put stone blocks along: they stay where they stood on the ride ([side, from, to] in metres).
      fixes: { rails: [
        ...[[-1, 6218, 6266], [-1, 6268, 6286], [-1, 6950, 6994], [-1, 7016, 7018], [-1, 7330, 7354], [1, 8738, 8784], [1, 14072, 14100], [1, 16474, 16496], [1, 16642, 16662], [-1, 16752, 16760], [1, 16832, 16844], [1, 17110, 17184], [1, 17428, 17508], [1, 17738, 17784], [1, 22300, 22334], [-1, 25910, 25920], [1, 25996, 26030], [1, 26526, 26528], [1, 26530, 26548], [1, 27562, 27570], [-1, 33428, 33448], [-1, 35590, 35598], [-1, 36580, 36596], [-1, 42924, 42926], [1, 42964, 42990], [-1, 42980, 42982], [1, 43060, 43062], [-1, 45870, 45910], [1, 45900, 45902]].map(([side, from, to]) => ({ from, to, side, kind: 'blocks' })),
        ...[[1, 17706, 17708], [1, 26468, 26470], [1, 26516, 26518], [1, 27548, 27550]].map(([side, from, to]) => ({ from, to, side, kind: 'none' })),
        { from: 45326, to: 45450, side: -1, kind: 'metal' },
        { from: 45780, to: 45870, side: -1, kind: 'metal' },
      ],
        // The climb to the Passo Sella as Aljaž knows it (Dec 2026): the wall that holds the slope, and two abysses.
        survey: [{ from: 42320, to: 42920, side: 1, bank: 2.5 }],
        walls: [{ from: 42320, to: 42920, side: 1, height: 2.4, stone: 'brown' }],
        // Rock, not masonry, under both of them.
        noWalls: [{ from: 45310, to: 45460, side: -1 }, { from: 45760, to: 45890, side: -1 }],
        drops: [{ from: 45330, to: 45440, side: -1, depth: 18 }, { from: 45780, to: 45870, side: -1, depth: 24, reach: 90 }],
      },
      // `open`: the road is not walled in, its motorhomes and summit crowds stay.
      crags: { open: true, tufts: 'green', gates: [{ from: 44980, to: 45020, side: -1, height: 6, gap: 2, ends: 6, note: 'rock beside the climb to the Passo Sella' }] } },
    // The SS48 up from Canazei, which the Passo Sella climb turns off (41.09 km).
    keepRoads: [1231943457, 1231943458],
    profile: 'car-eco',
    // Start on the Sella descent 0.76 km before the Plan de Gralba junction (SS242/SS243), then
    // over Gardena, Campolongo, Pordoi and Sella back to it. In Arabba the line leaves the SP244
    // by Via Boè (way 32123169) straight onto the SR48 west: by the roundabout (one way in, one
    // way out) it went 60 m east and turned back, and the two legs overlapped (Domen, Dec 2026).
    via: [
      [11.7801064, 46.5295425], [11.80512, 46.54605], [11.82884, 46.54993], [11.87241, 46.55196], [11.87382, 46.52117],
      [11.87445, 46.49770], [11.87423, 46.49729], [11.83543, 46.48438], [11.80317, 46.48891], [11.78744, 46.49584], [11.7709, 46.5062],
    ],
    // Feet are the junctions the published profiles start from; tops the mountain_pass nodes.
    // Profiles: heights printed on cols-cyclisme.com profiles, segment ends measured on the image
    // (each segment's printed gradient checked against its end heights).
    climbs: [
      {
        name: 'Passo Gardena', inspiredBy: 'From Plan de Gralba',
        foot: [11.779284, 46.532265], top: [11.8083893, 46.549819],
        profile: {
          points: [[0, 1871], [1.61, 1990], [4.23, 2015], [5.89, 2121]],
          sources: ['https://www.cols-cyclisme.com/dolomites/italie/passo-gardena-depuis-ponte-gardena-c2511.htm', 'https://profils.cols-cyclisme.com/2511.gif', 'https://climbfinder.com/en/climbs/passo-di-gardena-plan-de-gralba'],
          note: 'Last three segments of the profile from Ponte Gardena (Plan de Gralba 1871 m to the pass). Climbfinder gives 286 m of climbing for 250 m net: the 1.0 % segment hides a dip, which the elevation data keeps.',
        },
      },
      {
        name: 'Passo Campolongo', inspiredBy: 'From Corvara',
        foot: [11.87386, 46.55225], top: [11.8723674, 46.5138595],
        profile: {
          points: [[0, 1522], [0.4, 1546], [0.8, 1569], [1.2, 1592], [1.5, 1619], [1.8, 1637], [2.1, 1661], [2.4, 1677], [2.7, 1696], [3.0, 1704], [3.3, 1716], [3.8, 1756], [4.3, 1777], [5.0, 1832], [5.5, 1855], [6.0, 1875]],
          sources: ['https://www.cols-cyclisme.com/dolomites/italie/passo-di-campolongo-depuis-corvara-in-badia-c3436.htm', 'https://profils.cols-cyclisme.com/3436.gif', 'https://www.cyclingdolomites.com/passo-campolongo-from-corvara/'],
        },
      },
      {
        name: 'Passo Pordoi', inspiredBy: 'From Arabba',
        foot: [11.87423, 46.49729], top: [11.8121935, 46.4875517],
        profile: {
          // From the end of Via Boè, 66 m along the SR48 from the crossroads the profile starts at
          // (1601 m; 5.3 % to km 0.45, so 1604.5 m here): every distance 0.066 km shorter.
          points: [[0, 1604.5], [0.384, 1625], [0.934, 1666], [1.324, 1688], [1.974, 1751], [2.934, 1804], [3.434, 1843], [4.124, 1900], [4.624, 1935], [5.674, 2000], [6.424, 2058], [7.224, 2100], [7.824, 2143], [8.314, 2175], [9.324, 2239]],
          sources: ['https://www.cols-cyclisme.com/dolomites/italie/passo-pordoi-depuis-arabba-c1744.htm', 'https://profils.cols-cyclisme.com/1744.gif', 'https://www.cyclingdolomites.com/passo-pordoi-from-arabba/'],
        },
      },
      {
        name: 'Passo Sella', inspiredBy: 'From the Pordoi road above Canazei',
        foot: [11.787394, 46.495893], top: [11.7673265, 46.5080689],
        profile: {
          points: [[0, 1815], [0.51, 1855], [1.01, 1879], [2.21, 1975], [2.51, 1996], [3.0, 2036], [3.2, 2050], [3.5, 2074], [3.8, 2092], [4.6, 2156], [4.8, 2170], [5.3, 2200], [5.5, 2210], [5.71, 2214]],
          sources: ['https://www.cols-cyclisme.com/dolomites/italie/passo-sella-depuis-canazei-c1796.htm', 'https://profils.cols-cyclisme.com/1796.gif'],
          note: 'The part of the profile from Canazei above the Bivio Pordoi (km 5.69 there, 1815 m).',
        },
      },
    ],
    // Descents that are the published climbs of the other side: their road height follows that
    // profile too (counted from the bottom). All four descents have one: on the 30 m elevation
    // data the two without (Campolongo to Arabba, Pordoi to the Sella road) had 14 % pitches
    // over 100 m at the hairpins, on roads published at 5-8 % a km.
    descents: [
      {
        name: 'Passo Campolongo to Arabba', top: [11.8723674, 46.5138595], bottom: [11.87450, 46.49784],
        profile: {
          // From where the line leaves the SP244 for Via Boè, 45 m above the crossroads (5.6 %
          // there): every distance 0.045 km shorter.
          points: [[0, 1593.5], [0.955, 1647], [1.955, 1726], [2.955, 1807], [3.955, 1873]],
          sources: ['https://www.cyclefiesta.com/multimedia/climbs/italy/campolongo-arabba.htm', 'https://www.cyclefiesta.com/multimedia/climbs/italy/images/campolongo-arabba-profile.png', 'https://www.cyclingdolomites.com/passo-campolongo-from-arabba/'],
          note: 'Cyclefiesta from below Arabba (5 km, 1535 m) from its km 1, the Arabba crossroads (1591 m; 1601 m on cyclingdolomites, 3.93 km, 274 m).',
        },
      },
      {
        name: 'Passo Pordoi to the Sella road', top: [11.8121935, 46.4875517], bottom: [11.787394, 46.495893],
        profile: {
          points: [[0, 1815], [0.32, 1837], [1.32, 1907], [2.32, 1973], [3.32, 2038], [4.32, 2103], [5.32, 2175], [6.32, 2239]],
          sources: ['https://www.cyclefiesta.com/multimedia/climbs/italy/pordoi-canazei.htm', 'https://www.cyclefiesta.com/multimedia/climbs/italy/images/pordoi-canazei-profile.png'],
          note: 'Cyclefiesta from Canazei (12 km, 1556 to 2239 m) from the junction with the Sella road (1815 m, where the Sella profile starts; km 5.68 of it).',
        },
      },
      {
        name: 'Passo Gardena to Corvara', top: [11.8083893, 46.549819], bottom: [11.87386, 46.55225],
        profile: {
          points: [[0, 1522], [0.4, 1524], [0.9, 1539], [1.5, 1569], [1.7, 1587], [2.1, 1615], [2.2, 1619], [2.7, 1659], [2.8, 1664], [3.6, 1720], [4.0, 1752], [4.9, 1815], [5.5, 1845], [5.9, 1873], [6.7, 1921], [7.0, 1945], [7.1, 1949], [7.4, 1979], [8.3, 2033], [8.6, 2063], [9.1, 2093], [9.5, 2121]],
          sources: ['https://www.cols-cyclisme.com/dolomites/italie/passo-gardena-depuis-corvara-in-badia-c2512.htm', 'https://profils.cols-cyclisme.com/2512.gif'],
        },
      },
      {
        name: 'Passo Sella to Plan de Gralba', top: [11.7673265, 46.5080689], bottom: [11.779284, 46.532265],
        profile: {
          points: [[0, 1871], [0.5, 1902], [0.95, 1925], [1.45, 1943], [1.95, 1985], [2.45, 2025], [2.95, 2070], [3.45, 2110], [3.95, 2145], [4.35, 2180], [4.95, 2210], [5.45, 2211]],
          sources: ['https://www.cols-cyclisme.com/dolomites/italie/passo-sella-depuis-plan-de-gralba-c1797.htm', 'https://profils.cols-cyclisme.com/1797.gif'],
        },
      },
    ],
    // Real villages on the road (OpenStreetMap place nodes); buildings.mjs finds their real extent.
    // Plan de Gralba is not one: its houses stand on the Val Gardena road west of the junction,
    // which the loop does not ride (OSM: 0 buildings within 150 m of the line there).
    towns: [
      { name: 'Passo Gardena', at: [11.8083893, 46.549819], length: 200 },
      { name: 'Colfosco', at: [11.8548454, 46.5543844], length: 700 },
      { name: 'Corvara', at: [11.8740339, 46.5495743], length: 900 },
      { name: 'Passo Campolongo', at: [11.8723674, 46.5138595], length: 250 },
      { name: 'Arabba', at: [11.87423, 46.49729], length: 600 },
      { name: 'Passo Pordoi', at: [11.8121935, 46.4875517], length: 300 },
      { name: 'Passo Sella', at: [11.7673265, 46.5080689], length: 200 },
    ],
  },
  // The San Pellegrino and the Valles from Predazzo (Aljaž, Dec 2026), clockwise: down-valley road
  // to Moena, through its old centre by the Strada Riccardo Löwy (not the SS48 bypass, so the
  // climb starts where the published profile does), SS346 over the San Pellegrino, right at the
  // Bivio above Falcade onto the SP25 over the Valles, SS50 past Paneveggio, the Lago di
  // Paneveggio and Bellamonte back to Predazzo.
  'san-pellegrino-valles': {
    code: 'A12',
    name: 'San Pellegrino and Valles',
    country: 'Italy',
    region: 'Dolomites',
    description: 'Two Dolomite passes from Predazzo: up the Fiemme valley to Moena, over the San Pellegrino, down towards Falcade and straight up the steep Valles, then home through the Paneveggio spruce forest and past its lake.',
    difficulty: 'mountain',
    // Red spruce to about 1900 m, larch and stone pine to 2100, pasture on both passes; no
    // tower blocks, low houses in the villages. The road
    // lies on the porphyry of the Lagorai and Cima Bocche; the pale Dolomite walls (Pale di San
    // Martino, Marmolada group) stand behind.
    scenery: { mountainHeight: 1700, treeline: 2050, snowline: 2950, waterLevel: null, forestDensity: 0.85, rockTone: 'pale', flora: 'dolomites', tightVerge: true, broadleafBelow: 1000, houses: { look: 'fiemme', looks: { 'Passo San Pellegrino': 'ladin', 'Passo Valles': 'ladin' }, noLights: true, low: ['Forno', 'Bellamonte', 'Paneveggio', 'Passo San Pellegrino', 'Passo Valles'] },
      surveyGround: [[49200, 53700]],
      // From the first ride (Dec 2026): the ground as the survey has it past Moena (only as far as no
      // mapped house loses its level place), and the two stone walls that hold the slope beside Lago
      // di Paneveggio. `railsFirst`: the set rails stand instead of the climbs' stone blocks.
      fixes: {
        railsFirst: true,
        survey: [
          { from: 9396, to: 9495, side: -1, reach: 24 }, { from: 9396, to: 9540, side: 1, reach: 24 }, { from: 9640, to: 9760, side: -1, reach: 24 }, { from: 9640, to: 9760, side: 1, reach: 24 },
          { from: 30860, to: 31120, side: 1 },
          { from: 42870, to: 43365, side: 1, bank: 2.5 }, { from: 44700, to: 44985, side: 1, bank: 2.5 },
        ],
        surveyAt: [{ x: -10150, z: 1140, r: 175, fade: 25, note: 'the ski jumping centre: landings and a flat outrun' }],
        noWalls: [{ from: 9380, to: 9560, side: 1 }],
        walls: [
          { from: 42870, to: 43365, side: 1, height: 2.4, stone: 'brown', note: 'from the gallery on' },
          { from: 44700, to: 44985, side: 1, height: 2.4, stone: 'brown', note: 'where the rock after the long tunnel ends' },
        ],
      } },
    // Barriers as the rider who knows the road described them (first ride, Dec 2026). At a hairpin
    // or corner the rail stands on the outside: right of a left-hand bend, left of a right-hand one.
    roadside: [
      { km: [0.35, 1.35], kind: 'metal', side: 'right', note: 'Predazzo to Forno: most of the way' },
      { km: [1.42, 2.65], kind: 'metal', side: 'right' },
      { km: [2.78, 3.9], kind: 'metal', side: 'right' },
      { km: [3.98, 5.14], kind: 'metal', side: 'right' },
      { km: [5.6, 5.85], kind: 'metal', side: 'right', note: 'Forno to Moena: here and there' },
      { km: [6.55, 6.8], kind: 'metal', side: 'right' },
      { km: [7.62, 7.95], kind: 'metal', side: 'right' },
      { km: [10.4, 11.1], kind: 'metal', side: 'left', note: 'San Pellegrino' },
      { km: [11.25, 11.51], kind: 'metal', side: 'left' },
      { km: [12.25, 12.41], kind: 'stone', side: 'right', note: 'San Pellegrino: a stone parapet' },
      { km: [12.41, 12.92], kind: 'metal', side: 'left', note: 'to the bridge' },
      { km: [13.3, 13.6], kind: 'metal', side: 'right', note: 'on to the pass: steel and timber in turn, over the valley' },
      { km: [14.4, 14.9], kind: 'metal', side: 'right' },
      { km: [15.9, 16.15], kind: 'metal', side: 'right' },
      { km: [17.7, 18.1], kind: 'metal', side: 'right' },
      { km: [13.9, 14.2], kind: 'wood', side: 'right', note: 'the timber ones' },
      { km: [15.2, 15.55], kind: 'wood', side: 'right' },
      { km: [16.7, 17.1], kind: 'wood', side: 'right' },
      { km: [18.65, 19.05], kind: 'wood', side: 'right' },
      { km: [21.25, 24.44], kind: 'metal', side: 'left', note: 'San Pellegrino descent: on the left, but for the outside of the left-hand hairpins' },
      { km: [24.52, 25.0], kind: 'metal', side: 'left' },
      { km: [25.07, 25.37], kind: 'metal', side: 'left' },
      { km: [25.47, 25.6], kind: 'metal', side: 'left' },
      { km: [25.67, 25.94], kind: 'metal', side: 'left' },
      { km: [26.1, 26.5], kind: 'metal', side: 'left' },
      { km: [24.44, 24.52], kind: 'metal', side: 'right', note: 'the outside of those hairpins' },
      { km: [25.0, 25.07], kind: 'metal', side: 'right' },
      { km: [25.37, 25.47], kind: 'metal', side: 'right' },
      { km: [25.6, 25.67], kind: 'metal', side: 'right' },
      { km: [25.94, 26.1], kind: 'metal', side: 'right' },
      { km: [26.56, 27.99], kind: 'metal', side: 'left', note: 'Valles: over the valley, changing sides at each hairpin' },
      { km: [28.29, 30.22], kind: 'metal', side: 'left' },
      { km: [30.82, 33.6], kind: 'metal', side: 'left' },
      { km: [27.99, 28.29], kind: 'metal', side: 'right', note: 'and on the right between them' },
      { km: [30.22, 30.82], kind: 'metal', side: 'right' },
      { km: [33.76, 34.18], kind: 'metal', side: 'right', note: 'the top of the Valles descent' },
      { km: [34.28, 34.37], kind: 'metal', side: 'right', note: 'then only outside the corners: left-hand ones' },
      { km: [34.475, 34.54], kind: 'metal', side: 'right' },
      { km: [34.6, 34.78], kind: 'metal', side: 'right' },
      { km: [37.23, 37.31], kind: 'metal', side: 'right' },
      { km: [39.24, 39.36], kind: 'metal', side: 'right' },
      { km: [39.8, 39.9], kind: 'metal', side: 'right' },
      { km: [34.18, 34.28], kind: 'metal', side: 'left', note: 'and right-hand ones' },
      { km: [34.385, 34.475], kind: 'metal', side: 'left' },
      { km: [34.95, 35.04], kind: 'metal', side: 'left' },
      { km: [37.31, 37.43], kind: 'metal', side: 'left' },
      { km: [38.38, 38.47], kind: 'metal', side: 'left' },
      { km: [39.66, 39.77], kind: 'metal', side: 'left' },
      { km: [40.3, 48.15], kind: 'wood', side: 'left', note: 'by the lake and down to Bellamonte' },
      { km: [51.58, 54.58], kind: 'metal', side: 'left', note: 'the last 3 km' },
    ],
    // Rock at the road, from the same ride.
    rocks: [
      { from: 30835, to: 31080, side: 1, low: 4, high: 10 },
      { from: 44200, to: 44690, side: 1, low: 4.5, high: 12 },
      { from: 46950, to: 47180, side: 1, low: 4.5, high: 11 },
    ],
    // The SP346 goes on left to Piè Falcade where the ride turns up the Valles.
    // The ski jumping centre at 2.06 km: the road off the SS48 with its bridge over the Avisio, up to
    // the car park; and the way in under the roof of the stands to the outrun.
    accessRoads: [
      { ways: [263380194, 26821698, 25916989, 25916990, 26821697], width: 5 },
      { ways: [663151865, 665532419, 665532418], width: 3.5 },
    ],
    keepRoads: [975246141, 975246142, 975246140, 314782640],
    // The ski jumps' plastic mats and the building site round them read as bare rock from space.
    meadows: [{ note: 'ski jumping stadium', ring: [[11.601337, 46.329803], [11.60264, 46.330388], [11.603552, 46.331332], [11.606548, 46.331332], [11.607329, 46.330343], [11.606939, 46.329893], [11.605506, 46.329758], [11.604203, 46.329354], [11.603291, 46.328769], [11.602379, 46.328769], [11.601468, 46.329084], [11.601337, 46.329803]] }],
    // Fewer pylons at the entrance to Moena, where three lines meet at one substation.
    dropPylons: [{ osm: 1532765573 }, { osm: 263053341, from: 8100, to: 8450 }],
    // The two provinces' own laser surveys: Trento 0.5 m up to its border on the San Pellegrino
    // and the Valles, Veneto 5 m between them.
    lidar: ['trento-it', 'veneto-it'],
    fine: { km: 2, cell: 15, lidar: ['trento-it', 'veneto-it'], near: 560 },
    // The printed heights hold at every point of the profiles; between them the road has the
    // survey's own shape, within 5 % of the published grade.
    shapeKm: 0.1,
    shapeGrade: 0.05,
    // The province's map calls much young woodland scrub; the satellite (2021) sees trees there.
    scrubByWorldCover: true,
    lakeMin: 0.35,
    water: {
      file: 'data/osm/san-pellegrino-valles-water.json',
      width: { 'Torrente Avisio': 14, 'Torrente Avisio - La Veisc': 12, 'Torrente Travignolo': 8, 'Rio San Pellegrino': 5, 'Torrente Biois': 5, 'Rio Valles': 4, 'Rio del Lago di Cavia': 3, 'Rif di Valfredda': 3, 'Rio di Vallazza': 3, 'Rio di Juribrutto': 3, 'Rio di Bocche': 3, 'Rio di Viezena': 3 },
      steepest: 0.25,
    },
    profile: 'car-eco',
    via: [
      [11.60201, 46.31252], [11.608, 46.334], [11.657486, 46.37509], [11.665387, 46.373766], [11.79172, 46.37836],
      [11.844693, 46.360151], [11.80026, 46.33861], [11.748485, 46.309609], [11.664894, 46.312503], [11.614552, 46.311476],
    ],
    climbs: [
      {
        name: 'Passo San Pellegrino', inspiredBy: 'From Moena',
        foot: [11.657486, 46.37509], top: [11.7917199, 46.3783576],
        profile: {
          points: [[0, 1166], [1, 1245], [2, 1301], [3, 1357], [4, 1430], [5, 1520], [6, 1605], [7, 1667], [8, 1729], [9, 1801], [10, 1832], [11, 1896], [11.7, 1922]],
          sources: ['https://www.cyclingup.eu/english/Italy_Alps/Passo_San_Pellegrino-west.php', 'https://climbfinder.com/en/climbs/passo-san-pellegrino-moena', 'https://www.visitfiemme.it/'],
          note: 'Published 11.7 km, 758 m, 6.5 %, steepest km 9.9 %, steepest 250 m 13 % (cyclingup.eu). Heights read off its profile every km and checked against its printed gradients; Climbfinder has 1238 to 1918 m from the roundabout above Moena, 10.6 km.',
        },
      },
      {
        name: 'Passo Valles', inspiredBy: 'From Falcade',
        foot: [11.844693, 46.360151], top: [11.8002577, 46.3386138],
        profile: {
          points: [[0, 1407], [1, 1503], [2, 1586], [3, 1671], [4, 1756], [4.5, 1799], [5, 1870], [5.5, 1908], [6, 1930], [6.5, 1977], [7.05, 2032]],
          sources: ['https://climbfinder.com/en/climbs/passo-valles-le-fratte'],
          note: 'Published 7.05 km, 1407 to 2032 m from Le Fratte, 14 % between km 4.5 and 5. Heights read off its profile image.',
        },
      },
    ],
    descents: [
      {
        name: 'Passo San Pellegrino to the Valles junction', top: [11.7917199, 46.3783576], bottom: [11.844693, 46.360151],
        profile: {
          points: [[0, 1407], [0.42, 1439], [1.42, 1557], [2.42, 1658], [3.42, 1749], [4.42, 1838], [5.42, 1907], [5.72, 1918]],
          sources: ['https://climbfinder.com/en/climbs/passo-san-pellegrino-cencenighe'],
          note: 'The top of the 18.3 km profile from Cencenighe, above the junction with the Valles road (km 12.58 there).',
        },
      },
      {
        name: 'Passo Valles to Paneveggio', top: [11.8002577, 46.3386138], bottom: [11.751211, 46.308516],
        profile: {
          points: [[0, 1550], [0.5, 1588], [1, 1623], [1.5, 1645], [2.5, 1670], [3, 1693], [3.5, 1734], [4, 1781], [4.5, 1832], [5, 1877], [5.5, 1927], [6, 1960], [6.5, 2014], [6.73, 2032]],
          sources: ['https://climbfinder.com/en/climbs/passo-valles-paneveggio'],
          note: 'Published 6.73 km, 1550 to 2032 m.',
        },
      },
    ],
    towns: [
      { name: 'Predazzo', at: [11.6026938, 46.3123614], length: 1300 },
      // The same town past the lap's start line, out to the roundabout north of the bridge (0.95 km).
      { name: 'Predazzo', part: 'north', span: [0, 948] },
      { name: 'Forno', at: [11.6274407, 46.3492984], length: 400 },
      { name: 'Moena', at: [11.6592663, 46.3769434], length: 1500 },
      { name: 'Passo San Pellegrino', at: [11.7917199, 46.3783576], length: 700 },
      { name: 'Passo Valles', at: [11.8002577, 46.3386138], length: 200 },
      { name: 'Paneveggio', at: [11.7482419, 46.3096876], length: 200 },
      { name: 'Bellamonte', at: [11.6623676, 46.3135809], length: 1000 },
    ],
  },
  'col-de-vence': {
    code: 'A2',
    name: 'Col de Vence loop',
    country: 'France',
    region: "Côte d'Azur",
    description: 'Behind the Riviera: from Vence up the Col de Vence to the bare limestone plateau, through Coursegoules and Bouyon, down by Le Broc and Carros to Gattières and back under the cliff of the Baou de Saint-Jeannet.',
    difficulty: 'mountain',
    // Replaces the Col d'Èze loop (Domen, Dec 2026: most of it was Nice and the coast towns).
    // The dry limestone Préalpes: Mediterranean ground, grey rock, pine and holm oak.
    scenery: {
      fieldBands: true,
      mountainHeight: 1300, treeline: 1900, snowline: 3200, waterLevel: null, forestDensity: 0.4, biome: 'mediterranean', rockTone: 'limestone', foliageTint: [1.02, 0.94, 0.86], flora: 'mediterranean',
      // Ochre and cream render in Vence and by the Var, bare stone in the hill villages (geotagged photos, docs/REAL_ROUTES_DETAILS.md).
      houses: { noLights: true, look: 'provence', looks: { Coursegoules: 'provence-stone', 'Bézaudun-les-Alpes': 'provence-stone', Bouyon: 'provence-stone', 'Carros-Village': 'provence-stone' } },
      // Everything here is the owner's ride list of 30 Dec 2026, metres of the lap; `side` -1 left of travel, 1 right.
      fixes: {
        drops: [
          { from: 15105, to: 15260, side: 1, depth: 7, reach: 60 },
          { from: 15620, to: 17090, side: 1, depth: 22 },
          { from: 24800, to: 25050, side: -1, depth: 12 },
          { from: 28500, to: 31130, side: 1, depth: 24 },
          { from: 31860, to: 33500, side: -1, depth: 18 },
          { from: 33600, to: 36600, side: -1, depth: 24 },
          { from: 37300, to: 38100, side: -1, depth: 20 },
          { from: 44500, to: 47400, side: -1, depth: 22 },
          { from: 50700, to: 51540, side: -1, depth: 20 },
          { from: 54120, to: 54460, side: -1, depth: 16 },
          { from: 0, to: 440, side: -1, depth: 16 },
        ],
        rails: [
          { from: 15095, to: 15270, side: 1, kind: 'wood' },
          { from: 15620, to: 17090, side: 1, kind: 'stone' },
          { from: 24790, to: 25060, side: -1, kind: 'wood' },
          { from: 28490, to: 29140, side: 1, kind: 'wood' },
          { from: 29140, to: 29820, side: 1, kind: 'concrete' },
          { from: 29820, to: 30460, side: 1, kind: 'wood' },
          { from: 30460, to: 31130, side: 1, kind: 'concrete' },
          { from: 31130, to: 31858, side: 1, kind: 'concrete' },
          { from: 31860, to: 32540, side: -1, kind: 'concrete' },
          { from: 32540, to: 33020, side: -1, kind: 'wood' },
          { from: 33020, to: 33500, side: -1, kind: 'concrete' },
          { from: 33590, to: 36610, side: -1, kind: 'concrete' },
          { from: 37290, to: 38110, side: -1, kind: 'concrete' },
          { from: 44490, to: 45400, side: -1, kind: 'concrete' },
          { from: 45400, to: 46350, side: -1, kind: 'wood' },
          { from: 46350, to: 47410, side: -1, kind: 'concrete' },
          { from: 50690, to: 51550, side: -1, kind: 'concrete' },
          { from: 54110, to: 54460, side: -1, kind: 'concrete' },
          { from: 0, to: 450, side: -1, kind: 'concrete' },
        ],
        walls: [
          { from: 5160, to: 5620, side: -1, height: 2.6, stone: 'cream' },
          { from: 20000, to: 20110, side: -1, height: 2.8, stone: 'limestone' },
          { from: 20190, to: 20330, side: -1, height: 3.2, stone: 'limestone' },
          { from: 20400, to: 20490, side: -1, height: 2.6, stone: 'limestone' },
          { from: 31870, to: 32030, side: 1, height: 2.8, stone: 'limestone' },
        ],
        // The ground behind those walls, and Coursegoules' houses up on the real bank instead of a village terrace.
        survey: [
          { from: 5160, to: 5620, side: -1, bank: 2.6 },
          { from: 19960, to: 20560, side: -1, bank: 2.8 },
          { from: 31870, to: 32030, side: 1, bank: 2.8 },
        ],
        openSides: [{ from: 19900, to: 20660, side: -1 }, { from: 31100, to: 31860, side: 1 }],
        noWalls: [
          { from: 15100, to: 17100, side: 1 }, { from: 24780, to: 25070, side: -1 }, { from: 28480, to: 31140, side: 1 }, { from: 31850, to: 33510, side: -1 },
          { from: 33590, to: 36610, side: -1 }, { from: 37290, to: 38110, side: -1 }, { from: 44490, to: 47410, side: -1 }, { from: 50690, to: 51550, side: -1 },
          { from: 54100, to: 54460, side: -1 }, { from: 0, to: 450, side: -1 },
        ],
        // Not there in real life: two houses at 15.10 km, the mill and a house at 18.66 km, houses at 34.64 km.
        noBuildings: [{ from: 15000, to: 15300, side: 1 }, { from: 18560, to: 18780, side: 1 }, { from: 34500, to: 34800, side: -1 }],
      },
    },
    // Le Cougnet before Vence: the owner asked for about one house every 50 m, not all 266 mapped ones.
    // At 23.80-24.22 km (about ten houses asked for) those behind the trees stand nearer the road.
    homes: { thin: [{ from: 0, to: 2680, every: 50 }], near: [{ from: 23790, to: 24230, max: 24 }] },
    // Rock at the road's edge on the stretches of the same list; its height is the survey's own rise there (rockfaces.mjs).
    rocks: [
      { from: 0, to: 440, side: 1, low: 3, high: 10 },
      { from: 5625, to: 5820, side: -1, low: 3, high: 8 },
      { from: 6570, to: 7050, side: 1, low: 3, high: 9 },
      { from: 8760, to: 8820, side: -1, low: 3, high: 7 },
      { from: 8900, to: 9630, side: 1, low: 1.6, high: 4 },
      { from: 10070, to: 10180, side: -1, low: 3, high: 7 },
      { from: 13200, to: 13270, side: -1, low: 2.6, high: 6 },
      { from: 15210, to: 15270, side: -1, low: 2.6, high: 6 },
      { from: 15620, to: 17090, side: -1, low: 3.2, high: 12 },
      { from: 17900, to: 18100, side: -1, low: 1.6, high: 3.6 },
      { from: 18220, to: 18540, side: -1, low: 2.8, high: 7 },
      { from: 20110, to: 20190, side: -1, low: 2.6, high: 5, town: true },
      { from: 20330, to: 20400, side: -1, low: 2.6, high: 5, town: true },
      { from: 20490, to: 20560, side: -1, low: 2.6, high: 5, town: true },
      { from: 22680, to: 23400, side: -1, low: 1.6, high: 4 },
      { from: 24500, to: 24770, side: -1, low: 1.6, high: 3.6 },
      { from: 25150, to: 25400, side: -1, low: 1.6, high: 3.6 },
      { from: 25840, to: 26900, side: -1, low: 2.8, high: 9 },
      { from: 27570, to: 28150, side: -1, low: 2.8, high: 10 },
      { from: 28500, to: 31130, side: -1, low: 3, high: 12 },
      { from: 32035, to: 33500, side: 1, low: 3, high: 10 },
      { from: 33600, to: 36600, side: 1, low: 5, high: 15 },
      { from: 37300, to: 38100, side: 1, low: 3, high: 10 },
      { from: 44500, to: 47400, side: 1, low: 3, high: 11 },
      { from: 50700, to: 51540, side: 1, low: 3, high: 10 },
      { from: 54120, to: 54460, side: 1, low: 3, high: 10 },
    ],
    lidar: 'ign-fr',
    profile: 'car-eco',
    // Start on the Route de Saint-Jeannet (M2210) above Vence. Into Vence by Avenue Henri Matisse
    // and the one-way Avenue Maréchal Joffre to the crossroads at the foot of the climb, the M2
    // (Avenue Henri Giraud, Route de Coursegoules) over the col, the D8 by Coursegoules and
    // Bézaudun to Bouyon, the D1 and M1 through Le Broc and past Carros-Village, the M2209 to
    // Gattières and the M2210 back by Saint-Jeannet. Every via point sits on that road.
    via: [
      [7.1307, 43.745], [7.113, 43.7276], [7.1072, 43.726], [7.1063, 43.7254], [7.105, 43.7256], [7.1045, 43.739], [7.0746, 43.7612],
      [7.0369, 43.792], [7.0766, 43.7973], [7.0928, 43.8118], [7.1065, 43.8151], [7.1229, 43.8252], [7.14, 43.8195],
      [7.16594, 43.81157], [7.17415, 43.80317], [7.1821, 43.79811], [7.18496, 43.79055], [7.18055, 43.78089], [7.17431, 43.76758],
      [7.17753, 43.75769], [7.17236, 43.75601], [7.16657, 43.74889], [7.15693, 43.74549],
    ],
    // The crossroads at the foot of the climb: a 130 degree turn drawn on a 2 m radius (owner's ride, Dec 2026).
    roundCorners: [{ from: 4046, to: 4118, radius: 9 }],
    // The other way round: up from Carros-Village by Le Broc and Bouyon to the high point beyond Coursegoules (owner, Dec 2026).
    reverseSides: [{ id: 'col-de-vence-carros', name: 'Carros to Coursegoules', inspiredBy: 'From Carros-Village, by Le Broc, Bouyon and Bézaudun', from: 43060, to: 21960 }],
    // The published climb starts in Vence (320 m) at the crossroads of Avenue Maréchal Joffre and
    // Avenue Henri Giraud and follows the M2 to the col (963 m; OSM pass node 962 m).
    climbs: [
      {
        name: 'Col de Vence', inspiredBy: 'From Vence, by the Route de Coursegoules',
        foot: [7.10708, 43.72461], top: [7.07512, 43.76062],
        profile: {
          points: [[0, 320], [0.776, 372], [1.794, 440], [2.445, 470], [3.173, 518], [3.776, 572], [4.476, 625], [5.196, 665], [5.993, 720], [7.094, 798], [7.399, 815], [7.995, 855], [9.097, 930], [9.7, 963]],
          sources: ['https://www.cols-cyclisme.com/prealpes-de-castellane/france/col-de-vence-depuis-vence-c594.htm', 'https://profils.cols-cyclisme.com/594.svg'],
          note: 'Segment end heights printed on the profile (320 to 963 m, 9.70 km, 643 m); segment ends measured on the SVG scale (144.33 px a km), each checked against its printed gradient.',
        },
      },
    ],
    waterways: { 'La Cagne': 5, 'La Lubiane': 3, 'Le Bouyon': 3 },
    towns: [
      { name: 'Vence', at: [7.10708, 43.72461], length: 1600 },
      { name: 'Coursegoules', at: [7.044, 43.793], length: 400 },
      { name: 'Bézaudun-les-Alpes', at: [7.0935, 43.8105], length: 300 },
      { name: 'Bouyon', at: [7.12286, 43.82515], length: 400 },
      { name: 'Le Broc', at: [7.16845, 43.8092], length: 500 },
      { name: 'Carros-Village', at: [7.18419, 43.79326], length: 400 },
      { name: 'Gattières', at: [7.1759, 43.76007], length: 600 },
      { name: 'Saint-Jeannet', at: [7.1443, 43.74339], length: 400 },
    ],
  },
  'soller-valldemossa': {
    code: 'A3',
    name: 'Sóller and Valldemossa',
    country: 'Spain',
    region: 'Mallorca',
    description: "The Serra de Tramuntana: from Sóller along the cliffs to Deià, up to Valldemossa, down to s'Esgleieta and back over the hairpins of the Coll de Sóller.",
    difficulty: 'mountain',
    // Dry Mediterranean ground and grey limestone (Domen, Dec 2026: too green, white tops read
    // as snow). Aleppo pine and holm oak over olive terraces; the Serra is limestone and
    // dolomite, weathered grey (Govern de les Illes Balears, geologia de Mallorca); snow on
    // these hills only in rare storms (2023), so none.
    scenery: { fieldBands: true, mountainHeight: 900, treeline: 1800, snowline: 3200, waterLevel: null, forestDensity: 0.45, biome: 'mediterranean', rockTone: 'limestone', foliageTint: [1.04, 0.9, 0.8], flora: 'mediterranean', houses: { look: 'mallorca' } },
    lidar: 'ign-es',
    sea: 'Mediterranean Sea',
    profile: 'car-eco',
    // Start on the Sóller bypass (Ma-11), out on the Ma-10 by the cliffs, Ma-1130 and Ma-1110
    // through Valldemossa, Ma-1140 and Ma-11 north, the old pass road (Ma-11A, not the tunnel)
    // over the Coll de Sóller, and back to the bypass.
    via: [
      [2.70836, 39.76571], [2.67921, 39.7727], [2.64833, 39.74996], [2.62316, 39.74109], [2.62062, 39.70995],
      [2.64002, 39.67794], [2.67288, 39.66866], [2.69054, 39.7156], [2.68569, 39.72635], [2.69359, 39.73933],
    ],
    // Can Costa: the Ma-10 from below Deià (141 m) to its top (424 m on OSM, 418 on the profile),
    // before Valldemossa. Coll de Sóller: the old road from the roundabout at the tunnel mouth.
    climbs: [
      {
        name: 'Can Costa', inspiredBy: 'From Deià',
        foot: [2.64162, 39.75065], top: [2.60599, 39.7237],
        profile: {
          points: [[0, 141], [1, 200], [2, 268], [3, 308], [4, 355], [5, 376], [6, 406], [6.2, 418]],
          sources: ['https://www.cyclefiesta.com/multimedia/climbs/mallorca/can-costa.htm', 'https://www.cyclefiesta.com/multimedia/climbs/mallorca/images/can-costa-profile.png'],
        },
      },
      {
        name: 'Coll de Sóller', inspiredBy: 'From the Bunyola side',
        foot: [2.69038, 39.71635], top: [2.68624, 39.73116],
        profile: {
          points: [[0, 248], [1, 298], [2, 341], [3, 394], [4, 447], [5, 505]],
          sources: ['https://www.cyclefiesta.com/multimedia/climbs/mallorca/coll-de-soller-bunyola.htm', 'https://www.cyclefiesta.com/multimedia/climbs/mallorca/images/coll-de-soller-bunyola-profile.png', 'https://www.cols-cyclisme.com/sierra-de-tramontana/espagne/coll-de-soller-depuis-bunyola-c1842.htm'],
        },
      },
    ],
    descents: [
      {
        name: 'Coll de Sóller to Sóller', top: [2.68624, 39.73116], bottom: [2.71155, 39.76031],
        profile: {
          points: [[0, 66], [1, 136], [2, 199], [3, 248], [4, 305], [5, 357], [6, 426], [7, 471], [7.7, 505]],
          sources: ['https://www.cyclefiesta.com/multimedia/climbs/mallorca/coll-de-soller.htm', 'https://www.cyclefiesta.com/multimedia/climbs/mallorca/images/coll-de-soller-soller-profile.png'],
        },
      },
    ],
    // Three timed climbs (owner, Dec 2026): the first one climbs from the low point outside Sóller to the top of the cliff road before Deià.
    segments: [
      { id: 'soller-valldemossa-3', name: 'Sóller to Deià', inspiredBy: 'From Sóller, by the Ma-10', at: [1040, 5060] },
      { id: 'soller-valldemossa-1', name: 'Can Costa', inspiredBy: 'From Deià', at: [11816, 17998] },
      { id: 'soller-valldemossa-2', name: 'Coll de Sóller', inspiredBy: 'From the Bunyola side', at: [36756, 41852] },
    ],
    // What lines the road (research Dec 2026; where no source says, the Consell's programme):
    // dry-stone walls on the Ma-10 between Sóller and Deià (BOIB 2014/127, a dry-stone wall
    // contract on that stretch); the Consell's steel barriers clad in timber on the Ma-10,
    // Ma-1110 and Ma-11A (Majorca Daily Bulletin 11.3.2020, Última Hora 21.10.2020, fitted
    // 2021 by CYDSA); traditional dry-stone walls on both sides of the Coll de Sóller from
    // Bunyola (cyclefiesta.com); stone walls both sides on the plain from s'Esgleieta to
    // Bunyola (Domen, Dec 2026). Valley runs stand only where the ground falls away.
    roadside: [
      { km: [0, 11.8], kind: 'stone', side: 'both', valley: true, note: 'Ma-10 Sóller–Deià: dry-stone parapet (BOIB 2014/127)' },
      { climb: 'Can Costa', kind: 'wood', side: 'both', valley: true, note: 'Ma-10: timber-clad barrier (Consell programme 2020-21)' },
      { km: [18, 29.5], kind: 'wood', side: 'both', valley: true, note: 'Ma-10 and Ma-1110 through and below Valldemossa: timber-clad barrier' },
      { km: [29.5, 35.5], kind: 'stone', side: 'both', note: 'The plain by Palmanyola and Bunyola: stone walls both sides (Domen)' },
      { climb: 'Coll de Sóller', kind: 'stone', side: 'both', note: 'Ma-11A from Bunyola: dry-stone walls both sides (cyclefiesta.com)' },
      { km: [41.85, 50.1], kind: 'wood', side: 'both', valley: true, note: 'Ma-11A down to Sóller: timber-clad barrier (Consell programme)' },
    ],
    waterways: { 'es Torrent Major': 5, 'torrent de Biniaraix': 3, 'torrent de sa Coma': 3, 'torrent dels Cinc Ponts': 3, 'torrent de ses Llemes': 2.4 },
    towns: [
      { name: 'Llucalcari', at: [2.65356, 39.76527], length: 250 },
      { name: 'Deià', at: [2.64834, 39.74774], length: 700 },
      { name: 'Valldemossa', at: [2.62303, 39.71085], length: 900 },
      { name: "s'Esgleieta", at: [2.64173, 39.65942], length: 300 },
      { name: 'Sóller', at: [2.70916, 39.7637], length: 900 },
    ],
  },
  ghisallo: {
    code: 'A4',
    name: 'Madonna del Ghisallo loop',
    country: 'Italy',
    region: 'Lake Como',
    description: "Lake Como: along the Lecco shore to above Bellagio, up through Guello and Civenna to the cyclists' chapel at the Ghisallo, down through Magreglio and Valbrona to Onno and back by the lake.",
    difficulty: 'mountain',
    // Hedges: most of the villa and house plots along the lake and up the climb are behind
    // laurel and privet hedges (Domen, Dec 2026).
    scenery: {
      fieldBands: true,
      mountainHeight: 1100, treeline: 1700, snowline: 2600, waterLevel: null, forestDensity: 0.75, flora: 'alps', hedges: 0.8,
      houses: { noLights: true, look: 'como' },
      // The owner's ride list of 30 Dec 2026, metres of the lap; `side` -1 left of travel, 1 right.
      fixes: {
        walls: [{ from: 6300, to: 7020, side: -1, height: 2.6, stone: 'grey' }],
        survey: [{ from: 6300, to: 7020, side: -1, bank: 2.6 }],
      },
    },
    rocks: [
      { from: 880, to: 2750, side: -1, low: 7, high: 18 },
      { from: 4120, to: 5060, side: -1, low: 6, high: 16 },
      { from: 7500, to: 8020, side: -1, low: 1.6, high: 4 },
      { from: 8220, to: 8770, side: -1, low: 1.6, high: 4 },
      // Beyond the ride list: the lake road before Onno, where the height grid rises 85-160 % from the verge (scan of 30 Dec 2026).
      { from: 28820, to: 29250, side: -1, low: 4, high: 14 },
      { from: 32360, to: 32620, side: -1, low: 4, high: 14 },
    ],
    // The tower drawn in the road at 17.30 km stands beside it.
    movePylons: [{ osm: 224653264, from: 17150, to: 17450, clear: 16 }],
    homes: {
      models: { "Chiesa di Sant'Alessandro": 7 },
      // Owner's ride, 30 Dec 2026: the houses at 7.27 km go; the chapel at 8.08 km is a little one of grey stone, turned round.
      skip: [{ from: 7240, to: 7310, side: -1, note: 'asked for after a ride' }],
      set: [{ at: 8084, side: -1, turn: 180, depth: 3.8, width: 3.2, kind: 8 }],
    },
    // Lombardy's DTM 5x5: the 30 m tiles gave 12-15 % pitches on the flat lake road (cliffs and
    // the lake in one cell). Licence to confirm before release (IODL 2.0 or CC BY-NC-SA 3.0 IT).
    lidar: 'rl-it',
    profile: 'car-eco',
    // Start on the lake road (SP583) between Onno and Bellagio, so the ride does not start on a climb.
    via: [
      [9.28512, 45.9282], [9.28226, 45.93727], [9.26748, 45.9672], [9.25398, 45.96623],
      [9.26695, 45.94618], [9.26305, 45.92262], [9.26059, 45.89107], [9.27594, 45.8631], [9.3035, 45.88496], [9.29519, 45.90564],
    ],
    // Two timed climbs: nearly 3 km of flat and falling road by Civenna lie between them (owner, Dec 2026).
    segments: [
      { id: 'ghisallo-lower', name: 'Madonna del Ghisallo – Lower climb', inspiredBy: 'From above Bellagio, through Guello', at: [5932, 10170] },
      { id: 'ghisallo-upper', name: 'Madonna del Ghisallo – Upper climb', inspiredBy: 'From Civenna to the chapel', at: [13110, 14518] },
    ],
    // The published climb starts in Bellagio (232 m). The loop does not go down into the town: the
    // only road in and out is the first 0.74 km of the climb (it would be ridden down and back
    // up, and the town streets are cobbled). So the climb starts where the lake road (SS583)
    // meets the Ghisallo road (SP41), at km 0.74 of the published profile: 8.66 km of it to the
    // chapel, with the dip after Civenna.
    climbs: [
      {
        name: 'Madonna del Ghisallo', inspiredBy: 'From above Bellagio, through Guello and Civenna',
        foot: [9.26036, 45.97252], top: [9.26715, 45.92369],
        profile: {
          points: [[0, 269], [0.26, 282], [1.26, 377], [2.26, 474], [3.26, 563], [4.26, 635], [5.26, 647], [6.26, 634], [7.26, 618], [8.26, 708], [8.66, 758]],
          sources: ['https://www.cyclefiesta.com/multimedia/climbs/italy/madonna-del-ghisallo.htm', 'https://www.cyclefiesta.com/multimedia/climbs/italy/images/madonna-del-ghisallo-profile.png'],
          note: 'The profile from Bellagio (9.4 km, 232 to 758 m) from its km 0.74, the junction with the lake road (5 % first km, so 269 m there).',
        },
      },
    ],
    // Steel guardrail wherever the ground falls away from the road: up the Ghisallo on both
    // sides, and on the lake side of the shore road and the Valbrona descent (Domen: more rails).
    roadside: [
      { km: [5.932, 14.518], kind: 'metal', side: 'both', valley: true, note: 'Guardrail on the falling side of the climb' },
      { km: [0, 45], kind: 'metal', side: 'both', valley: true, note: 'Guardrail where the bank drops (lake side, ravines)' },
    ],
    waterways: { Lambro: 5, 'Torrente Valle di Voglia': 2.6, 'Torrente Lambretto': 2.6, 'Torrente Rezzago': 2.6 },
    towns: [
      { name: 'Vassena', at: [9.28474, 45.93054], length: 300 },
      { name: 'Limonta', at: [9.26799, 45.95709], length: 400 },
      { name: 'San Vito', at: [9.26657, 45.96964], length: 300 },
      { name: 'Guello', at: [9.25681, 45.95441], length: 300 },
      { name: 'Civenna', at: [9.27109, 45.93678], length: 700 },
      { name: 'Magreglio', at: [9.2621, 45.92075], length: 600 },
      { name: 'Barni', at: [9.26514, 45.91128], length: 400 },
      // Both ends of the tunnel (22.09-22.16 km) and the houses out to Canzo: mapped without a gap (owner, Dec 2026).
      { name: 'Asso', span: [20350, 23100] },
      // Valbrona itself is off the road (7 houses on it); the road passes through Osigo.
      { name: 'Osigo', at: [9.29884, 45.87738], length: 300 },
      { name: 'Onno', at: [9.29345, 45.91153], length: 400 },
    ],
  },
  'lake-annecy': {
    code: 'A5',
    name: 'Lake Annecy',
    country: 'France',
    region: 'Haute-Savoie',
    description: 'Round the lake from Annecy: the west shore through Sévrier and Duingt to Doussard, back by Talloires, over the shoulder of the Roc de Chère and through Menthon and Veyrier.',
    difficulty: 'flat',
    // Where the height grid rises 85-190 % from the verge (scan of 30 Dec 2026): below the Semnoz, over the Roc de Chère, under Mont Veyrier.
    rocks: [
      { from: 1720, to: 1895, side: 1, low: 4, high: 14 },
      { from: 21290, to: 21510, side: 1, low: 3, high: 10 },
      { from: 33490, to: 33670, side: 1, low: 3, high: 10 },
    ],
    scenery: { fieldBands: true, roadPaint: 'fr', mountainHeight: 1500, treeline: 1800, snowline: 2600, waterLevel: null, forestDensity: 0.7, rockTone: 'pale', flora: 'alps', houses: { look: 'savoy', looks: { Annecy: 'savoy-town', 'Annecy-le-Vieux': 'savoy-town', 'Les Marquisats': 'savoy-town' } } },
    profile: 'car-eco',
    // On the D1508 all along the west shore (the router took the lanes above it, and a flight
    // of steps at Duingt), the D909a and D909 back on the east shore.
    via: [
      [6.13124, 45.89724], [6.14345, 45.88977], [6.14168, 45.87763], [6.14005, 45.86723], [6.16156, 45.8352],
      [6.19474, 45.82774], [6.2075, 45.8272], [6.21172, 45.80545], [6.21327, 45.79444],
      [6.22807, 45.78058], [6.23074, 45.81354], [6.21188, 45.8434], [6.18739, 45.86627], [6.16361, 45.89772],
    ],
    // The D909 in Veyrier-du-Lac: a 15 m raised table (way 642861423) tagged fine_gravel, on
    // asphalt both sides; the only road along that shore.
    lidar: 'ign-fr',
    surfaceOk: [[6.17703, 45.88414, 'speed table on the D909 in Veyrier-du-Lac']],
    // No published profile for this short climb (only riders' GPS segments, with 30 % spikes):
    // the road height is IGN's 1 m model (`lidar`), which is the road itself.
    climbs: [
      {
        name: 'Côte de Talloires', inspiredBy: 'From the lake at Le Vivier, over the shoulder above Talloires',
        foot: [6.217, 45.83628], top: [6.21418, 45.84675],
        profile: {
          lidar: true,
          sources: ['https://geoservices.ign.fr/rgealti', 'https://bikeclimbs.com/climb/france/auvergne-rhone-alpes/upper-savoy/talloires-montmin/cote-de-talloires'],
          note: 'Heights from IGN RGE ALTI (1 m) every 10 m along the road; the name and the D909a line from Le Vivier from the climb listing.',
        },
      },
    ],
    waterways: { 'Le Thiou': 14, 'Canal Saint-Dominique': 7, 'Le Laudon': 5, "L'Eau Morte": 7, "L'Ire": 4, "L'Aloua": 2.6, 'Canal du Vassé': 8, "Ruisseau d'Entrevernes": 2.4 },
    towns: [
      { name: 'Sévrier', at: [6.14022, 45.86416], length: 600 },
      { name: 'Saint-Jorioz', at: [6.16464, 45.83364], length: 700 },
      { name: 'Duingt', at: [6.20245, 45.82775], length: 400 },
      { name: 'Talloires', at: [6.21667, 45.83997], length: 500 },
      { name: 'Menthon-Saint-Bernard', at: [6.19598, 45.85983], length: 500 },
      { name: 'Veyrier-du-Lac', at: [6.17838, 45.88182], length: 600 },
      // Annecy in three pieces, all the way the road runs through the town (Domen: more houses):
      // Albigny in Annecy-le-Vieux, the town centre along the lake to the finish, and the
      // Marquisats quarter after the start.
      { name: 'Annecy-le-Vieux', at: [6.15852, 45.90544], length: 900 },
      { name: 'Annecy', at: [6.13881, 45.90417], length: 1800 },
      { name: 'Les Marquisats', at: [6.13817, 45.89201], length: 900 },
    ],
  },
  'old-la-honda': {
    code: 'A6',
    name: 'Old La Honda loop',
    country: 'USA',
    region: 'Santa Cruz Mountains, California',
    description: 'Woodside, Portola Road under the oaks, Old La Honda through the redwoods to Skyline, north along the ridge and down Kings Mountain Road back to Woodside.',
    difficulty: 'hilly',
    // Closed redwood and Douglas fir forest up the whole climb (Domen: more forest climbing).
    scenery: { fieldBands: true, roadPaint: 'us', mountainHeight: 700, treeline: 3000, snowline: 5000, waterLevel: null, forestDensity: 0.95, flora: 'redwood', houses: { look: 'california', noLights: true } },
    homes: { whole: true },
    profile: 'car-eco',
    lidar: 'usgs-3dep',
    // OpenStreetMap maps Old La Honda with nodes 20 m apart on average and up to 100 m (way
    // 8940690): bends rounded through every node, not kinks (Domen, Dec 2026: not precise).
    roundBends: true,
    // OpenStreetMap draws residential land over the wooded hillsides along the climb; the
    // houses stand in the redwoods, so the trees stay (cover.mjs woodedHomes).
    woodedHomes: true,
    // From Woodside down Mountain Home Road to Portola Road, Old La Honda (its east side, to the
    // stop sign on Skyline: south of there the same name is the west side down to La Honda
    // Road), Skyline north, Kings Mountain Road down to Woodside Road.
    via: [
      [-122.25402, 37.42961], [-122.25114, 37.41584], [-122.24835, 37.38416], [-122.26291, 37.38121],
      [-122.29775, 37.40121], [-122.29924, 37.43152], [-122.2731, 37.43027], [-122.26187, 37.42736],
    ],
    climbs: [
      {
        name: 'Old La Honda', inspiredBy: 'From the bridge above Portola Road to the stop sign on Skyline',
        foot: [-122.24762, 37.3957], top: [-122.25255, 37.37188],
        profile: {
          points: [[0, 128], [0.51, 162], [1.03, 201], [1.56, 241], [2.09, 277], [2.61, 314], [3.14, 360], [3.65, 390], [4.17, 433], [4.72, 469], [5.23, 503], [5.42, 521]],
          sources: ['https://graphics.stanford.edu/~lucasp/grade/oldlahonda.html'],
          note: 'Altimeter column of the gradiometer page (feet to metres), every ~0.5 km; 5.42 km by odometer, 5.23 km on the mapped road.',
        },
      },
    ],
    waterways: { 'La Honda Creek': 3.6, 'Bear Gulch Creek': 3.6 },
    towns: [
      { name: 'Sky Londa', at: [-122.26275, 37.38355], length: 250 },
      { name: 'Woodside', at: [-122.2575, 37.42852], length: 700 },
    ],
  },
  'cheddar-levels': {
    code: 'A7',
    name: 'Cheddar and the Somerset Levels',
    country: 'England',
    region: 'Somerset',
    description: "From Cheddar along the foot of the Mendips to Draycott, out across the flat Levels with their rhynes and willows to Wedmore, and back by Theale and Clewer to Cheddar.",
    difficulty: 'flat',
    scenery: { fieldBands: true, mountainHeight: 300, treeline: 3000, snowline: 5000, waterLevel: null, forestDensity: 0.25, rockTone: 'pale', flora: 'lowland', houses: { look: 'somerset' },
      // Village lanes between rubble walls (owner, Dec 2026): the walls OpenStreetMap maps at the road's edge in Rodney Stoke
      // (4.01-4.05, 4.20-4.24), Westbury (6.23-6.35) and Cheddar (24.26-24.34), run on as far as photographs show them, and Draycott's.
      fixes: {
        rails: [
          { from: 2720, to: 2880, side: 1, kind: 'stone', height: 1.5 }, { from: 2820, to: 3000, side: -1, kind: 'stone', height: 1.3 },
          { from: 3990, to: 4160, side: 1, kind: 'stone', height: 1.8 }, { from: 4150, to: 4370, side: -1, kind: 'stone', height: 1.7 },
          { from: 6200, to: 6360, side: 1, kind: 'stone', height: 1.7 }, { from: 6130, to: 6290, side: -1, kind: 'stone', height: 1.4 },
          { from: 24240, to: 24345, side: -1, kind: 'stone', height: 1.6 },
        ],
      },
    },
    profile: 'car-eco',
    // The Environment Agency's 1 m LiDAR (`lidar: 'ea-uk'`) answered every request with 429 on
    // 2026-12-09 and 12-10 (not one tile served). The loop has no climb and stays within
    // 5-60 m, so its road height comes from the 30 m tiles with the landscape loops' smoothing
    // (σ 45 m, total variation): rebuild with `lidar: 'ea-uk'` once the service answers.
    via: [
      // Knowle Moor Drove across the moor (paved), then the B3139 to Wedmore and the B3151 back:
      // no grass droves, no out-and-backs into side lanes.
      [-2.7767, 51.2753], [-2.75094, 51.25567], [-2.72085, 51.23572], [-2.733, 51.213], [-2.77543, 51.21326],
      [-2.80359, 51.22567], [-2.80727, 51.24126], [-2.79309, 51.26714], [-2.78805, 51.27393],
    ],
    climbs: [],
    // OpenStreetMap village nodes; the build leaves out any more than 700 m off the road.
    // Open water beside the road (rivers.mjs, water.mjs): the names drawn and their widths, metres. The unnamed drains (rhynes) stay out.
    waterways: { 'River Axe': 8, 'Lower River Axe': 6, 'Cheddar Yeo': 7, 'Cheddar Canal': 9, 'Stoke Brook': 2.5, 'Panborough Drain': 5 },
    reservoirs: true,
    towns: [
      { name: 'Cheddar', at: [-2.77665, 51.27534], length: 900 },
      { name: 'Draycott', at: [-2.75094, 51.25567], length: 600 },
      { name: 'Rodney Stoke', at: [-2.73691, 51.24799], length: 400 },
      { name: 'Westbury-sub-Mendip', at: [-2.72085, 51.23572], length: 500 },
      { name: 'Theale', at: [-2.77154, 51.21373], length: 400 },
      { name: 'Wedmore', at: [-2.81144, 51.2255], length: 700 },
      { name: 'Cocklake', at: [-2.80224, 51.24194], length: 300 },
      { name: 'Hythe', at: [-2.79289, 51.26761], length: 300 },
    ],
  },
  'vaals-three-countries': {
    code: 'A8',
    name: 'Vaalserberg and the three-country point',
    country: 'Netherlands and Belgium',
    region: 'South Limburg',
    description: 'Border lanes above Gemmenich, down into the Geul valley at Epen, over the hills to Vaals and up the Vaalserberg to where the Netherlands, Belgium and Germany meet.',
    difficulty: 'hilly',
    scenery: { fieldBands: true, mountainHeight: 350, treeline: 3000, snowline: 5000, waterLevel: null, forestDensity: 0.45, flora: 'lowland', houses: { look: 'limburg' } },
    profile: 'car-eco',
    lidar: ['ahn-nl', 'wal-be'],
    via: [
      [5.99388, 50.74619], [5.97995, 50.74921], [5.95403, 50.75238], [5.93331, 50.75099], [5.92089, 50.75157], [5.91483, 50.77032], [5.91763, 50.77193],
      [5.96083, 50.76597], [5.96806, 50.78233], [5.98989, 50.77127], [6.01168, 50.76582], [6.01664, 50.76532], [6.01886, 50.7569],
    ],
    climbs: [
      {
        // No published profile for this way up (from the Geul bridge at Terpoorten over Camerig,
        // Groenenweg and Zevenwegenweg to the Rugweg): heights from AHN (0.5 m), checked against
        // the climb listings (4.2 km, 181 m, steepest 100 m 8.3 %).
        name: 'Camerig', inspiredBy: 'Out of the Geul valley at Terpoorten',
        foot: [5.92211, 50.77334], top: [5.96108, 50.76625],
        profile: {
          lidar: true,
          sources: ['https://www.ahn.nl/', 'https://climbfinder.com/en/climbs/camerig', 'https://www.quaeldich.de/paesse/camerig/auffahrt-von-epen/'],
          note: 'Road height from AHN DTM 0.5 m every 10 m; length, gain and steepest 100 m checked against the listings.',
        },
      },
      {
        name: 'Vaalserberg', inspiredBy: 'From Vaalsbroek to the three-country point',
        foot: [5.99719, 50.76867], top: [6.02028, 50.75559],
        profile: {
          points: [[0, 181], [0.25, 187], [0.5, 197], [0.75, 213], [1, 222], [1.25, 233], [1.5, 245], [1.75, 254], [2, 277], [2.25, 295], [2.5, 314], [2.75, 315], [3, 317], [3.25, 319], [3.5, 324]],
          sources: ['https://www.quaeldich.de/paesse/vaalserberg/nordwestauffahrt-von-vaalsbroek/', 'https://www.quaeldich.de/qdtp/anfahrten/22694_11675.json'],
          note: 'quaeldich profile track every 0.25 km to its high point (km 3.5); the track lies on the line within 48 m.',
        },
      },
    ],
    waterways: { Geul: 7, Gueule: 6, Terzieterbeek: 2.4, Tergraatbeek: 2.4 },
    reservoirs: true,
    towns: [
      { name: 'Sippenaeken', at: [5.93331, 50.75099], length: 400 },
      { name: 'Terpoorten', at: [5.91763, 50.77193], length: 250 },
      { name: 'Vaals', at: [6.01005, 50.76796], length: 900 },
      { name: 'Gemmenich', at: [5.99682, 50.74644], length: 700 },
    ],
  },
  'els-angels': {
    code: 'A9',
    name: 'Els Àngels from Girona',
    country: 'Spain',
    region: 'Catalonia',
    description: "From Sant Martí Vell across the plain to Girona, up the GIV-6703 through the oaks and pines to the Àngels pass, down to Madremanya and back through the villages of the plain.",
    difficulty: 'hilly',
    scenery: { fieldBands: true, noCars: true, mountainHeight: 600, treeline: 3000, snowline: 5000, waterLevel: null, forestDensity: 0.6, rockTone: 'pale', flora: 'mediterranean',
      houses: { look: 'catalan', looks: { Girona: 'girona' } },
      // Owner's ride, 30 Dec 2026: low rock on the left and an abyss on the right at 19.42-19.82 and
      // 20.70-21.76 km; the same at the other places where the survey rises left and falls right.
      fixes: {
        railsFirst: true,
        rails: [[19400, 19840], [19860, 20350], [20690, 21770], [22610, 22870], [26290, 26510]].map(([from, to]) => ({ from, to, side: 1, kind: 'metal' })),
        drops: [
          { from: 19420, to: 19820, side: 1, depth: 16 }, { from: 19870, to: 20340, side: 1, depth: 10 }, { from: 20700, to: 21760, side: 1, depth: 18 },
          { from: 22620, to: 22860, side: 1, depth: 12 }, { from: 26300, to: 26500, side: 1, depth: 14 },
        ],
        noWalls: [{ from: 19400, to: 20360, side: 1 }, { from: 20680, to: 21780, side: 1 }, { from: 22600, to: 22880, side: 1 }, { from: 26280, to: 26520, side: 1 }],
      },
    },
    rocks: [
      { from: 19420, to: 19820, side: -1, low: 1.6, high: 4 }, { from: 19870, to: 20340, side: -1, low: 1.6, high: 4 },
      { from: 20700, to: 21760, side: -1, low: 1.6, high: 4.2 }, { from: 22620, to: 22860, side: -1, low: 1.6, high: 3.6 }, { from: 26300, to: 26500, side: -1, low: 1.6, high: 4 },
    ],
    // The C-66 over the tunnel at 8.76 km: a slab of road in the air (owner, Dec 2026).
    dropRoads: [357522589],
    // Bordils and Celrà keep to the street (Domen: "just some", "fewer houses"); no industrial halls.
    homes: { towns: { Bordils: 28, 'Celrà': 38 }, max: { all: 900, Girona: 4000, Bordils: 260, 'Celrà': 500 }, far: { Girona: 130 } },
    profile: 'car-eco',
    lidar: 'ign-es',
    via: [
      // Through Girona on the N-IIa (Devesa, Ronda de Ferran Puig, Carrer de Barcelona) to the
      // C-250, not across the old town's setts.
      [2.92939, 42.02468], [2.90227, 42.03449], [2.85938, 42.02418], [2.82567, 42.01247], [2.818, 41.9835],
      [2.818, 41.979], [2.822, 41.9745], [2.84984, 41.96054], [2.86807, 41.97533], [2.89494, 41.98464], [2.92642, 41.9823],
      [2.95221, 41.99222],
    ],
    climbs: [
      {
        // The published profile (La Creueta to the sanctuary, 11 km, 70 to 485 m) ends up the
        // sanctuary's own spur; the loop goes over the road's high point below it and on to the
        // Coll de Portell. Heights from MDT05 (5 m), checked against the profile's kilometres.
        name: 'Els Àngels', inspiredBy: 'From La Creueta above Girona',
        foot: [2.84345, 41.9641], top: [2.90995, 41.98262],
        profile: {
          lidar: true,
          sources: ['https://www.cyclefiesta.com/multimedia/climbs/catalonia/els-angels-girona.htm', 'https://www.cyclefiesta.com/multimedia/climbs/catalonia/images/els-angels-girona-profile.png', 'https://centrodedescargas.cnig.es/'],
          note: 'Road height from IGN-ES MDT05 every 10 m; the cyclefiesta kilometres (118, 142, 209, 262, 284, 287, 293, 328, 365, 411 m) as the check.',
        },
      },
    ],
    // Up the Àngels road the slope falls away on the right nearly all the way, behind a steel
    // guardrail (Domen, Dec 2026): the whole climb on the right (gaps at junctions).
    roadside: [
      { climb: 'Els Àngels', kind: 'metal', side: 'right', note: 'Guardrail on the valley side of the GIV-6703' },
    ],
    waterways: { 'Riu Ter': 42, Onyar: 18, 'Riera de Galligants': 5, 'El Galligants': 4, 'Riera de Palagret': 3 },
    towns: [
      // The plain road south of Bordils (its station and the houses along the road; the village
      // is 0.8 km north): only the houses beside the road (Domen: "just some").
      { name: 'Bordils', at: [2.91456, 42.03744], length: 900, reach: 28 },
      // Celrà: the street front only, not its back streets and the industrial estate (Domen: fewer houses).
      { name: 'Celrà', at: [2.87661, 42.02831], length: 600, reach: 35 },
      { name: 'Pont Major', at: [2.82487, 42.00614], length: 700 },
      { name: 'Girona', at: [2.81822, 41.97952], length: 2400 },
      // Madremanya and Sant Martí Vell are 260-300 m off the road (2 and 4 houses on it): left out.
    ],
  },
  // The Hourquette d'Ancizan and the Col d'Aspin from Arreau (Domen's brother, Dec 2026; the idea
  // is OpenRunner 8346169). Two mistakes of that drawing are left out: a side street in Ancizan
  // ridden out and back (750 m) and a bend at 1373 m on the Aspin overshot and doubled back
  // (460 m; the IGN aerial photo shows the road simply curves there). Also its 190 m from the
  // Grande Rue over the Neste bridge, ridden both ways. 42.9 km instead of 44.98.
  'aspin-ancizan': {
    code: 'A11',
    name: "Aspin and Hourquette d'Ancizan",
    country: 'France',
    region: 'Pyrenees',
    description: "Two Tour cols from Arreau: the small forest road up the Hourquette d'Ancizan, open pastures and streams down to Payolle, then the Col d'Aspin under the Arbizon and the long meadow descent back to the Aure valley.",
    difficulty: 'mountain',
    // Beech and silver fir with Scots pine below about 1800 m, pasture above and on the cols; dark
    // schist and slate (the Tourmalet's hints, next valley). No snow in summer.
    // The road passes under the porch of the Chapelle Notre-Dame de Pène-Tailhade at Cadéac
    // (OSM building_passage; shape from the culture ministry's record IA65000114).
    porch: [0.3485942, 42.8885268],
    // `tightVerge`: the 10 m ground is the real slope from the verge on, no rock cutting invented beside the climbs.
    scenery: { mountainHeight: 1600, treeline: 1850, snowline: 3200, waterLevel: null, forestDensity: 0.75, houses: { slate: true, look: 'aure', noLights: true, low: ['Cadéac', 'Ancizan', 'Payolle', 'Espiadet'] }, broadleafBelow: 1500, openPasture: 1150, tightVerge: true, noHomes: [[1650, 3200]], surveyGround: [[4500, 5180], [7600, 9040], [13850, 13920], [29850, 41400]], fixes: { noWalls: [-1, 1].map((side) => ({ from: 0, to: 43000, side, note: 'grass and wooded banks at every bend (IGN aerial photos)' })) }, rockTone: 'grey', flora: 'pyrenees' },
    // OSM's `natural=heath` here is grazed grass with a shrub now and then (IGN aerial photo at the
    // Aspin and the Hourquette): the 10 m satellite classes decide those areas instead.
    heathByWorldCover: true,
    // IGN RGE ALTI / LiDAR HD under the road; LiDAR HD ground, 10 m cells, within 1.5 km of it.
    lidar: 'ign-fr-hd',
    fine: { km: 1.5, cell: 10, lidar: 'ign-fr-hd' },
    // The printed heights hold at every point of the profiles; between them the road has the
    // survey's own shape, within 5 % of the published grade.
    shapeKm: 0.1,
    shapeGrade: 0.05,
    profile: 'car-eco',
    // Real rivers: the ones the IGN aerial photo shows as open water beside the road, with their
    // widths measured on it. Left out: streams under tree cover or in a pipe (`tunnel=culvert`).
    water: {
      file: 'data/osm/aspin-ancizan-water.json',
      reach: 260,
      width: {
        "La Neste d'Aure": 19, 'La Neste': 20, 'La Neste du Louron': 13, "L'Adour": 5, "Ruisseau d'Artigou": 2.6,
        'Ruisseau de Camoudiet': 2.8, 'Ruisseau de Soubirou': 2.4, 'Ruisseau du Hourc': 3, "Ruisseau d'Erabat": 3,
      },
    },
    // Rock beside the road at the distances of the owner's ride (2026-12-25), metres of the lap; its
    // height is the survey's own rise there (rockfaces.mjs). `rockGates`: both sides, at the
    // Hourquette's cutting (4 m deep in the survey), as at the Coll dels Reis (Sa Calobra).
    rocks: [
      { from: 4550, to: 4700, side: 1, low: 4, high: 11 },
      { from: 5000, to: 5120, side: -1, low: 3.5, high: 8 },
      { from: 7650, to: 8990, side: -1, low: 2.6, high: 13 },
      { from: 37600, to: 37900, side: -1, low: 3.5, high: 8 },
    ],
    rockGates: [{ from: 13856, to: 13920, height: 5.5, gap: 1.5, taper: true, note: "the cutting at the Hourquette d'Ancizan" }],
    // The D918 from Sainte-Marie-de-Campan, joined at km 23.92 (OSM way 266666301): the hillside rule left it out.
    keepRoads: [266666301],
    // Start on the D929 at the southern edge of Arreau, so the lap ends through the town. The old
    // road through Cadéac (under the chapel), Ancizan's Rue Salcédo, the D30 and D113 over the
    // Hourquette to Payolle, the D918 over the Aspin, the D929 through Arreau.
    via: [
      [0.3534538, 42.901864], [0.3530852, 42.8996124], [0.3515547, 42.8922971], [0.3490604, 42.8892929], [0.3485598, 42.8884977], [0.3475566, 42.8878079],
      [0.3440259, 42.875686], [0.3411431, 42.8718969], [0.3387246, 42.872596], [0.3367065, 42.8688554], [0.3312342, 42.8750494], [0.321815, 42.8818963],
      [0.3374547, 42.8804719], [0.3342426, 42.8862914], [0.3172036, 42.8888599], [0.3214628, 42.8955989], [0.3056589, 42.9011345], [0.2993147, 42.9092133],
      [0.2866923, 42.9087102], [0.2809099, 42.9083906], [0.2866616, 42.9197972], [0.292865, 42.9254668], [0.2803125, 42.9422001], [0.2901359, 42.9420671],
      [0.3029534, 42.9414694], [0.3211141, 42.9445661], [0.3434867, 42.9403627], [0.336863, 42.9401806], [0.3533328, 42.9254783], [0.3453619, 42.9281518],
      [0.3596755, 42.9240087], [0.3465877, 42.9201241], [0.3587414, 42.9147715], [0.3595622, 42.9109517], [0.3578803, 42.9074162],
    ],
    // Heights are the ones printed on the cols-cyclisme.com profiles. Their distances (measured on
    // the chart) agree with the mapped road within about 0.2 km; each height stands where IGN's
    // LiDAR HD ground model reaches it on the road, so chart, survey and map say the same thing.
    climbs: [
      {
        name: "Hourquette d'Ancizan", inspiredBy: 'From Ancizan',
        foot: [0.341193, 42.871922], top: [0.3057703, 42.8999394],
        profile: {
          points: [[0, 759], [0.15, 770], [0.75, 826], [1.02, 850], [1.34, 880], [1.67, 910], [2.49, 980], [2.78, 1008], [3.23, 1050], [3.65, 1087], [5.29, 1190], [6.18, 1260], [6.71, 1300], [7.22, 1340], [7.63, 1370], [8.18, 1410], [8.72, 1450], [9.91, 1540], [10.24, 1564]],
          sources: ['https://www.cols-cyclisme.com/pyrenees-centrales/france/hourquette-d-ancizan-depuis-ancizan-c309.htm', 'https://profils.cols-cyclisme.com/309.gif'],
          note: 'Published 10.30 km, 805 m, 7.82 %, steepest piece 11.2 %.',
        },
      },
      {
        name: "Col d'Aspin", inspiredBy: 'From Payolle',
        foot: [0.285821, 42.943129], top: [0.3273823, 42.9423318],
        profile: {
          points: [[0, 1096], [1.41, 1201], [3.21, 1350], [4.61, 1448], [5.23, 1489]],
          sources: ['https://www.cols-cyclisme.com/pyrenees-centrales/france/col-d-aspin-depuis-sainte-marie-de-campan-c10.htm', 'https://profils.cols-cyclisme.com/10.gif'],
          note: 'The part of the profile from Sainte-Marie-de-Campan above the bridge over the Ruisseau du Hourc (km 7.35 there, 1096 m), where the climbing starts.',
        },
      },
    ],
    descents: [
      {
        name: "Hourquette d'Ancizan to Payolle", top: [0.3057703, 42.8999394], bottom: [0.289097, 42.936392],
        profile: {
          points: [[0, 1125], [0.63, 1150], [1.98, 1250], [2.27, 1275], [2.88, 1310], [3.32, 1350], [4.01, 1400], [4.25, 1420], [4.78, 1450], [5.75, 1380], [6.61, 1420], [6.95, 1430], [8.37, 1541], [8.82, 1564]],
          sources: ['https://www.cols-cyclisme.com/pyrenees-centrales/france/hourquette-d-ancizan-depuis-campan-c310.htm', 'https://profils.cols-cyclisme.com/310.gif'],
          note: 'The profile from Campan above its 1125 m mark (km 13.85 there), with the 70 m rise between 1380 and 1450 m.',
        },
      },
      {
        name: "Col d'Aspin to Arreau", top: [0.3273823, 42.9423318], bottom: [0.359673, 42.910807],
        profile: {
          points: [[0, 704], [1.25, 760], [2.07, 795], [3.09, 870], [4.09, 920], [5.11, 980], [5.95, 1031], [7.06, 1111], [8.05, 1198], [9.05, 1275], [9.97, 1346], [10.98, 1423], [11.85, 1489]],
          sources: ['https://www.cols-cyclisme.com/pyrenees-centrales/france/col-d-aspin-depuis-arreau-c9.htm', 'https://profils.cols-cyclisme.com/9.gif'],
          note: 'Published 12 km, 785 m, 6.5 % from the centre of Arreau.',
        },
      },
    ],
    towns: [
      // The houses stop at the chapel over the road (owner's ride, 2026-12-25): open road to Ancizan.
      { name: 'Cadéac', at: [0.3490604, 42.8892929], length: 700, until: [0.3485942, 42.8885268] },
      { name: 'Ancizan', at: [0.3387246, 42.872596], length: 700 },
      { name: 'Payolle', at: [0.2851182, 42.942531], length: 260 },
      { name: 'Espiadet', at: [0.2879953, 42.9446397], length: 260 },
      { name: 'Arreau', at: [0.3578803, 42.9074162], length: 1100 },
    ],
  },
  'dandenongs-1in20': {
    code: 'A10',
    name: 'The 1 in 20, Dandenong Ranges',
    country: 'Australia',
    region: 'Dandenong Ranges, Victoria',
    description: "From Boronia to The Basin, up the 1 in 20 on Mountain Highway through the mountain ash and tree ferns to Sassafras, down the Tourist Road through Ferny Creek to Upper Ferntree Gully and back along the foot of the hills.",
    difficulty: 'hilly',
    scenery: { mountainHeight: 650, treeline: 3000, snowline: 5000, waterLevel: null, forestDensity: 0.85, rockTone: 'dark', flora: 'gum' },
    profile: 'car-eco',
    // The 30 m tiles read the canopy here (up to 37 m high); Vicmap's 10 m DEM matches the
    // published 1 in 20 at both ends (197.3 and 471.8 m against 197 and 473).
    lidar: 'vic-10m',
    via: [
      // Forest Road to The Basin, the Tourist Road all the way down (not Sherbrooke Road), then
      // Burwood Highway and Dorset Road back, not the side streets.
      [145.2856, -37.8606], [145.31283, -37.85838], [145.3537, -37.86285], [145.34298, -37.87509], [145.34053, -37.87902],
      [145.30426, -37.89234], [145.28462, -37.87989],
    ],
    climbs: [
      {
        name: 'The 1 in 20', inspiredBy: 'Mountain Highway from The Basin to Sassafras',
        foot: [145.31678, -37.8592], top: [145.3537, -37.86285],
        profile: {
          points: [[0, 197], [0.5, 219], [1, 243], [1.5, 268], [2, 291], [2.5, 315], [3, 336], [3.5, 351], [4, 360], [4.5, 372], [5, 397], [5.5, 423], [6, 445], [6.5, 466], [6.65, 473]],
          sources: ['https://theclimbingcyclist.com/climbs/mt-dandenong/the-1-in-20/', 'https://theclimbingcyclist.com/wp-content/uploads/2019/12/1-in-20-profile.png'],
          note: 'Chart read every 0.5 km (chart length 6.65 km; the text says 6.8 km, 274 m, 4 %), from the 60 km/h signs at The Basin to the turn at Sassafras.',
        },
      },
    ],
    towns: [
      { name: 'Boronia', at: [145.28583, -37.86247], length: 700 },
      { name: 'Sassafras', at: [145.3537, -37.86285], length: 500 },
      { name: 'Ferny Creek', at: [145.3417, -37.87834], length: 500 },
      { name: 'Upper Ferntree Gully', at: [145.30763, -37.89342], length: 900 },
    ],
  },
};
