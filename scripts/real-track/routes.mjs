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
    description: 'Four Dolomite passes round the Sella massif: Gardena, Campolongo, Pordoi and Sella, with Colfosco, Corvara and Arabba between them.',
    difficulty: 'mountain',
    scenery: { mountainHeight: 1700, treeline: 2150, snowline: 2900, waterLevel: null, forestDensity: 0.7, rockTone: 'pale', flora: 'dolomites' },
    profile: 'car-eco',
    // Start on the Sella descent 0.76 km before the Plan de Gralba junction (SS242/SS243), then
    // over Gardena, Campolongo, Pordoi and Sella back to it.
    via: [
      [11.7801064, 46.5295425], [11.80512, 46.54605], [11.82884, 46.54993], [11.87241, 46.55196], [11.87382, 46.52117],
      [11.87489, 46.49772], [11.87423, 46.49729], [11.83543, 46.48438], [11.80317, 46.48891], [11.78744, 46.49584], [11.7709, 46.5062],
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
        foot: [11.87506, 46.49745], top: [11.8121935, 46.4875517],
        profile: {
          points: [[0, 1601], [0.45, 1625], [1.0, 1666], [1.39, 1688], [2.04, 1751], [3.0, 1804], [3.5, 1843], [4.19, 1900], [4.69, 1935], [5.74, 2000], [6.49, 2058], [7.29, 2100], [7.89, 2143], [8.38, 2175], [9.39, 2239]],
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
        name: 'Passo Campolongo to Arabba', top: [11.8723674, 46.5138595], bottom: [11.87506, 46.49745],
        profile: {
          points: [[0, 1591], [1, 1647], [2, 1726], [3, 1807], [4, 1873]],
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
      { name: 'Arabba', at: [11.8740902, 46.4971763], length: 600 },
      { name: 'Passo Pordoi', at: [11.8121935, 46.4875517], length: 300 },
      { name: 'Passo Sella', at: [11.7673265, 46.5080689], length: 200 },
    ],
  },
  'col-d-eze': {
    code: 'A2',
    name: "Col d'Èze from Nice",
    country: 'France',
    description: "The Côte d'Azur: along the sea to Nice, up the Grande Corniche to the Col d'Èze and La Turbie above Monaco, and down to the coast at Èze-sur-Mer.",
    difficulty: 'mountain',
    scenery: { mountainHeight: 700, treeline: 1800, snowline: 3200, waterLevel: null, forestDensity: 0.35, rockTone: 'pale', flora: 'mediterranean' },
    // The sea from the OpenStreetMap coastline (sea.mjs), not the generated worlds' sea.
    lidar: 'ign-fr',
    sea: 'Mediterranean Sea',
    profile: 'car-eco',
    // Start on the coast road (Basse Corniche) at Èze-sur-Mer, west through Beaulieu and
    // Villefranche to Nice, up the Grande Corniche, over La Turbie and down to the coast.
    via: [
      [7.35422, 43.72084], [7.32668, 43.70442], [7.30562, 43.69449], [7.28397, 43.69875], [7.29525, 43.71095], [7.298, 43.71829],
      [7.34265, 43.72608], [7.36923, 43.73325], [7.39933, 43.74226], [7.39906, 43.72702], [7.38696, 43.72362],
    ],
    // The published climb starts on Boulevard Bischoffsheim (17 m) and follows the Grande
    // Corniche (M2564) past the Col des Quatre Chemins to the col (507 m).
    climbs: [
      {
        name: "Col d'Èze", inspiredBy: 'From Nice, by the Grande Corniche',
        foot: [7.29279, 43.70831], top: [7.3466312, 43.7340405],
        profile: {
          points: [[0, 17], [1.0, 93], [1.5, 136], [2.11, 182], [2.73, 219], [3.5, 270], [4.59, 292], [5.5, 329], [6.2, 391], [7.0, 434], [7.81, 490], [10.0, 507]],
          sources: ['https://www.cols-cyclisme.com/alpes-maritimes/france/col-d-eze-depuis-nice-c1066.htm', 'https://profils.cols-cyclisme.com/1066.gif'],
        },
      },
    ],
    towns: [
      { name: 'Beaulieu-sur-Mer', at: [7.33375, 43.7088], length: 900 },
      { name: 'Villefranche-sur-Mer', at: [7.30997, 43.70423], length: 1000 },
      { name: 'Nice', at: [7.28514, 43.6986], length: 2400 },
      { name: 'La Turbie', at: [7.40113, 43.7453], length: 700 },
      { name: "Cap-d'Ail", at: [7.39694, 43.72305], length: 900 },
      { name: 'Èze-sur-Mer', at: [7.35959, 43.723], length: 700 },
    ],
  },
  'soller-valldemossa': {
    code: 'A3',
    name: 'Sóller and Valldemossa',
    country: 'Spain (Mallorca)',
    description: "The Serra de Tramuntana: from Sóller along the cliffs to Deià, up to Valldemossa, down to s'Esgleieta and back over the hairpins of the Coll de Sóller.",
    difficulty: 'mountain',
    scenery: { mountainHeight: 900, treeline: 1800, snowline: 3200, waterLevel: null, forestDensity: 0.45, rockTone: 'pale', flora: 'mediterranean' },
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
    description: "Lake Como: along the Lecco shore to above Bellagio, up through Guello and Civenna to the cyclists' chapel at the Ghisallo, down through Magreglio and Valbrona to Onno and back by the lake.",
    difficulty: 'mountain',
    scenery: { mountainHeight: 1100, treeline: 1700, snowline: 2600, waterLevel: null, forestDensity: 0.75, flora: 'alps' },
    // Lombardy's DTM 5x5: the 30 m tiles gave 12-15 % pitches on the flat lake road (cliffs and
    // the lake in one cell). Licence to confirm before release (IODL 2.0 or CC BY-NC-SA 3.0 IT).
    lidar: 'rl-it',
    profile: 'car-eco',
    // Start on the lake road (SP583) between Onno and Bellagio, so the ride does not start on a climb.
    via: [
      [9.28512, 45.9282], [9.28226, 45.93727], [9.26748, 45.9672], [9.25398, 45.96623],
      [9.26695, 45.94618], [9.26305, 45.92262], [9.26059, 45.89107], [9.27594, 45.8631], [9.3035, 45.88496], [9.29519, 45.90564],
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
    towns: [
      { name: 'Vassena', at: [9.28474, 45.93054], length: 300 },
      { name: 'Limonta', at: [9.26799, 45.95709], length: 400 },
      { name: 'San Vito', at: [9.26657, 45.96964], length: 300 },
      { name: 'Guello', at: [9.25681, 45.95441], length: 300 },
      { name: 'Civenna', at: [9.27109, 45.93678], length: 700 },
      { name: 'Magreglio', at: [9.2621, 45.92075], length: 600 },
      { name: 'Barni', at: [9.26514, 45.91128], length: 400 },
      { name: 'Asso', at: [9.26076, 45.87314], length: 600 },
      // Valbrona itself is off the road (7 houses on it); the road passes through Osigo.
      { name: 'Osigo', at: [9.29884, 45.87738], length: 300 },
      { name: 'Onno', at: [9.29345, 45.91153], length: 400 },
    ],
  },
  'lake-annecy': {
    code: 'A5',
    name: 'Lake Annecy',
    country: 'France',
    description: 'Round the lake from Annecy: the west shore through Sévrier and Duingt to Doussard, back by Talloires, over the shoulder of the Roc de Chère and through Menthon and Veyrier.',
    difficulty: 'flat',
    scenery: { mountainHeight: 1500, treeline: 1800, snowline: 2600, waterLevel: null, forestDensity: 0.7, rockTone: 'pale', flora: 'alps' },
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
    towns: [
      { name: 'Sévrier', at: [6.14022, 45.86416], length: 600 },
      { name: 'Saint-Jorioz', at: [6.16464, 45.83364], length: 700 },
      { name: 'Duingt', at: [6.20245, 45.82775], length: 400 },
      { name: 'Talloires', at: [6.21667, 45.83997], length: 500 },
      { name: 'Menthon-Saint-Bernard', at: [6.19598, 45.85983], length: 500 },
      { name: 'Veyrier-du-Lac', at: [6.17838, 45.88182], length: 600 },
      { name: 'Annecy', at: [6.14397, 45.90507], length: 1600 },
    ],
  },
  'old-la-honda': {
    code: 'A6',
    name: 'Old La Honda loop',
    country: 'USA (California)',
    description: 'Woodside, Portola Road under the oaks, Old La Honda through the redwoods to Skyline, north along the ridge and down Kings Mountain Road back to Woodside.',
    difficulty: 'hilly',
    scenery: { mountainHeight: 700, treeline: 3000, snowline: 5000, waterLevel: null, forestDensity: 0.8, flora: 'redwood' },
    profile: 'car-eco',
    lidar: 'usgs-3dep',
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
    towns: [
      { name: 'Sky Londa', at: [-122.26275, 37.38355], length: 250 },
      { name: 'Woodside', at: [-122.2575, 37.42852], length: 700 },
    ],
  },
  'cheddar-levels': {
    code: 'A7',
    name: 'Cheddar and the Somerset Levels',
    country: 'England',
    description: "From Cheddar along the foot of the Mendips to Draycott, out across the flat Levels with their rhynes and willows to Wedmore, and back by Theale and Clewer to Cheddar.",
    difficulty: 'flat',
    scenery: { mountainHeight: 300, treeline: 3000, snowline: 5000, waterLevel: null, forestDensity: 0.25, rockTone: 'pale', flora: 'lowland' },
    profile: 'car-eco',
    lidar: 'ea-uk',
    via: [
      // Knowle Moor Drove across the moor (paved), then the B3139 to Wedmore and the B3151 back:
      // no grass droves, no out-and-backs into side lanes.
      [-2.7767, 51.2753], [-2.75094, 51.25567], [-2.72085, 51.23572], [-2.733, 51.213], [-2.77543, 51.21326],
      [-2.80359, 51.22567], [-2.80727, 51.24126], [-2.79309, 51.26714], [-2.78805, 51.27393],
    ],
    climbs: [],
    towns: [],
  },
  'vaals-three-countries': {
    code: 'A8',
    name: 'Vaalserberg and the three-country point',
    country: 'Netherlands and Belgium',
    description: 'Border lanes above Gemmenich, down into the Geul valley at Epen, over the hills to Vaals and up the Vaalserberg to where the Netherlands, Belgium and Germany meet.',
    difficulty: 'hilly',
    scenery: { mountainHeight: 350, treeline: 3000, snowline: 5000, waterLevel: null, forestDensity: 0.45, flora: 'lowland' },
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
    country: 'Spain (Catalonia)',
    description: "From Sant Martí Vell across the plain to Girona, up the GIV-6703 through the oaks and pines to the Àngels pass, down to Madremanya and back through the villages of the plain.",
    difficulty: 'hilly',
    scenery: { mountainHeight: 600, treeline: 3000, snowline: 5000, waterLevel: null, forestDensity: 0.6, rockTone: 'pale', flora: 'mediterranean' },
    profile: 'car-eco',
    lidar: 'ign-es',
    via: [
      // Through Girona on the N-IIa (Devesa, Ronda de Ferran Puig, Carrer de Barcelona) to the
      // C-250, not across the old town's setts.
      [2.92957, 42.02419], [2.90227, 42.03449], [2.85938, 42.02418], [2.82567, 42.01247], [2.818, 41.9835],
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
    towns: [
      { name: 'Celrà', at: [2.87661, 42.02831], length: 600 },
      { name: 'Pont Major', at: [2.82487, 42.00614], length: 700 },
      { name: 'Girona', at: [2.81822, 41.97952], length: 2400 },
      // Madremanya and Sant Martí Vell are 260-300 m off the road (2 and 4 houses on it): left out.
    ],
  },
  'dandenongs-1in20': {
    code: 'A10',
    name: 'The 1 in 20, Dandenong Ranges',
    country: 'Australia (Victoria)',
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
