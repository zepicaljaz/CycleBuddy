// Builds a real road for the game from OpenStreetMap + open elevation data.
//   node scripts/real-track/build.mjs vrsic
//   node scripts/real-track/build.mjs alpe
//   node scripts/real-track/build.mjs stelvio
//   node scripts/real-track/build.mjs angliru
//   node scripts/real-track/build.mjs tourmalet
//   node scripts/real-track/build.mjs ventoux
//   node scripts/real-track/build.mjs galibier
//   node scripts/real-track/build.mjs giau
//   node scripts/real-track/build.mjs krvavec
//   node scripts/real-track/build.mjs gavia
//   node scripts/real-track/build.mjs madeleine
//   node scripts/real-track/build.mjs trecime
//   node scripts/real-track/build.mjs covadonga
//   node scripts/real-track/build.mjs mortirolo
//   node scripts/real-track/build.mjs zoncolan
//   node scripts/real-track/build.mjs calobra
//   node scripts/real-track/build.mjs bonette
//   node scripts/real-track/build.mjs loze
//   node scripts/real-track/build.mjs boladelmundo
//   node scripts/real-track/build.mjs hautacam
//   node scripts/real-track/build.mjs grappa
//   node scripts/real-track/build.mjs furka
//   node scripts/real-track/build.mjs machucos
//   node scripts/real-track/build.mjs fedaia
// Output: src/routes/real/tracks/<id>.json (road line, elevation, sections) and
// src/assets/terrain/<id>.bin (height grids around the road), then cover.mjs adds
// src/assets/terrain/<id>.cover.bin (land cover on the same grids). See ATTRIBUTION.md.
import fs from 'node:fs';
import path from 'node:path';
import { areaOf, centre, distanceTo, wings } from './outlines.mjs';
import { fileURLToPath } from 'node:url';
import { demSampler } from './dem.mjs';
import { ROAD_HEIGHT_SOURCES, roadHeights } from './roadheight.mjs';
import { rad, projection } from './geo.mjs';
import { buildCover } from './cover.mjs';
import { buildRivers } from './rivers.mjs';
import { highestLevel } from './lakelevel.mjs';
import { seaRings, simplifyRing } from './sea.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const CONFIGS = {
  grappa: {
    id: 'monte-grappa-semonzo',
    climbId: 'monte-grappa-semonzo',
    // SP 140 (Strada Generale Giardino) from the centre of Semonzo del Grappa, then the SP 149
    // from 18.36 km to Rifugio Bassano. Fetched from Overpass, 24 Dec 2026; the first way is cut
    // at the village centre (the climb's usual 19.1 km).
    osm: 'data/osm/grappa-road.json',
    places: 'data/osm/grappa-places.json',
    from: { lat: 45.8102585, lon: 11.7727543 },
    // Rifugio Bassano, where the SP 149 ends.
    to: { lat: 45.8735761, lon: 11.8028195 },
    // The one-way lane round the hut's west side, open to bikes, back to the SP 149.
    skipWays: [51048402],
    loopBack: [51048402],
    // The cols-cyclisme profile, lined up on the road against the region's 5 m survey: it starts
    // where Strada Generale Giardino does (0.44 km) and ends at the SP 149 junction (18.36 km,
    // 1,675 m; the survey reads 1,675 m there).
    climbStart: { lat: 45.8131282, lon: 11.7706937 },
    summit: { lat: 45.868492, lon: 11.8005378 },
    startElevation: 215,
    summitElevation: 1675,
    // The two dips of the profile, pinned at the survey's low points.
    anchors: [
      { name: 'low point after the tunnel (1,011 m)', km: 9.7, at: { lat: 45.8320549, lon: 11.7752516 } },
      { name: 'low point above Camol (1,336 m)', km: 14.1, at: { lat: 45.8517495, lon: 11.7942676 } },
    ],
    // The village street below the profile and the 0.8 km above it, which no profile covers, from
    // the Regione del Veneto's 5 m LiDAR model.
    runIn: 'veneto',
    climbFromStart: true,
    lidarTail: 'veneto',
    tailInClimb: true,
    // The mountain near the road from the same survey.
    fine: { km: 1.5, cell: 10, lidar: 'veneto' },
    reshape: [
      {
        // Hairpin 5 (3.42 km): the mapped legs run 6.6 m apart, narrower than the road. Opened to the
        // 16 m turn the aerial photo shows.
        from: { lat: 45.8136322, lon: 11.7624495 },
        via: [
          { lat: 45.8135353, lon: 11.7622242 },
          { lat: 45.8134539, lon: 11.7620694 },
          { lat: 45.8133695, lon: 11.7619176 },
          { lat: 45.8132918, lon: 11.7617592 },
          { lat: 45.8132797, lon: 11.7617087 },
          { lat: 45.8132868, lon: 11.7616562 },
          { lat: 45.8133112, lon: 11.7616159 },
          { lat: 45.8133464, lon: 11.7615985 },
          { lat: 45.8133830, lon: 11.7616087 },
          { lat: 45.8134111, lon: 11.7616437 },
          { lat: 45.8134828, lon: 11.7618078 },
          { lat: 45.8135493, lon: 11.7619770 },
          { lat: 45.8136211, lon: 11.7621411 },
        ],
        to: { lat: 45.8137253, lon: 11.7623297 },
      },
      {
        // The SP 149 junction (18.28 km): two mapped ways meet in one node at 22 degrees. The ride turns
        // in a 14.5 m half circle on the wide junction, then lies on the SP 149.
        from: { lat: 45.8686101, lon: 11.8010192 },
        via: [
          { lat: 45.8685591, lon: 11.8009030 },
          { lat: 45.8684989, lon: 11.8008252 },
          { lat: 45.8684815, lon: 11.8007837 },
          { lat: 45.8684809, lon: 11.8007353 },
          { lat: 45.8684972, lon: 11.8006929 },
          { lat: 45.8685261, lon: 11.8006679 },
          { lat: 45.8685598, lon: 11.8006670 },
          { lat: 45.8685894, lon: 11.8006904 },
          { lat: 45.8686563, lon: 11.8007954 },
        ],
        to: { lat: 45.8687376, lon: 11.8009212 },
      },
    ],
    minRadius: 0,
    // Hairpins 1, 2, 3, 4, 6 and 8: mapped 6.9 to 11.1 m apart for a road 7.6 m wide and up to 8 m between
    // the levels, which left a wall between them (or one road over the other, at 8) and no room for the rock.
    legGap: { at: [1210, 2020, 2638, 3017, 3868, 4655], min: 12.8 },
    lotMaxDistance: 25,
    lotMaxSpread: 8,
    // The road's own 28 numbered hairpins, counted up from Semonzo.
    hairpins: 'up',
    hairpinBoards: 'data/osm/grappa-tornanti.json',
    towns: [{ name: 'Semonzo del Grappa', fromM: 0, toM: 700 }],
  },
  gamoniteiro: {
    id: 'gamoniteiro-pola-de-lena',
    climbId: 'gamoniteiro-pola-de-lena',
    // AS-230 from the centre of Pola de Lena toward La Cobertoria, then the narrow road
    // that turns right at 8.7 km and ends at the masts under El Gamoniteiru. Fetched from
    // the OpenStreetMap API, 22 Dec 2026.
    osm: 'data/osm/gamoniteiro-road.json',
    places: 'data/osm/gamoniteiro-places.json',
    from: { lat: 43.1575036, lon: -5.8287808 },
    to: { lat: 43.1878216, lon: -5.9236439 },
    climbStart: { lat: 43.1575036, lon: -5.8287808 },
    summit: { lat: 43.1878216, lon: -5.9236439 },
    startElevation: 307,
    summitElevation: 1772,
    // Road height inside each published kilometre from Spain's 5 m LiDAR model (approved by
    // Domen's brother, 22 Dec 2026). The published height at every kilometre stays; a slope
    // is at most `dev` points from its kilometre's average and never over `max`, the
    // steepest ramp the altimetrias chart prints.
    lidar: { source: 'ign-es', dev: 4, max: 17 },
    // The mountains from the same model: a 10 m grid within 2 km of the road.
    fine: { km: 2, cell: 10, lidar: 'ign-es' },
    minRadius: 0,
    balloonAtEnd: true,
    hairpins: 'up',
    towns: [
      { name: 'Pola de Lena', fromM: 0, toM: 700 },
      { name: 'Palaciós', fromM: 1350, toM: 1700 },
      { name: 'Piedracea', fromM: 1850, toM: 2250 },
    ],
  },
  loze: {
    id: 'loze-brides-les-bains',
    climbId: 'loze-brides-les-bains',
    // D 90c out of Brides-les-Bains, D 90 through Les Allues to Méribel, Route de l'Agentila and
    // Route de l'Altiport (the two-way streets; Rue des Glaciers is one-way downhill), then the
    // paved bike path "Route du Col de la Loze" to the top. Fetched from Overpass, 24 Dec 2026,
    // ways sliced to the ride. 22.5 km on the map against 22.44 published.
    osm: 'data/osm/loze-road.json',
    places: 'data/osm/loze-places.json',
    // The two rivers: the Doron de Bozel in Brides and the Doron des Allues, crossed at 10.6 km.
    streams: 'data/osm/loze-streams.json',
    streamReach: 400,
    // Avenue du Comte Greyfié de Bellecombe where it stands at 589 m, the chart's first height.
    from: { lat: 45.4518398, lon: 6.5662001 },
    // OSM node 262903346, mountain_pass, ele 2304.
    to: { lat: 45.4076192, lon: 6.6026454 },
    climbStart: { lat: 45.4518398, lon: 6.5662001 },
    summit: { lat: 45.4076192, lon: 6.6026454 },
    startElevation: 589,
    summitElevation: 2304,
    // The bike path goes from flat to 20 % and back inside a few hundred metres: the road's shape
    // inside each published kilometre is IGN's survey. The height at every kilometre stays as
    // published, no slope is over the chart's 20 %.
    lidar: { source: 'ign-fr-2m', dev: 14, max: 20 },
    fine: { km: 2, cell: 10, lidar: 'ign-fr-2m' },
    minRadius: 0,
    balloonAtEnd: true,
    // The roundabout above Le Raffort (D 90 / D 98, 11.04 km): up, the first exit, as the ways
    // run; down, three quarters of the way round. Ring from OSM's six ways and IGN's aerial photo.
    ringsDown: [{
      name: 'Route du Plantin', at: { lat: 45.4095436, lon: 6.5630479 }, r: 13,
      // Leaves the way up here, meets the ring at the first angle and goes round to the second
      // (degrees from east toward south; traffic runs the other way), then out by these points.
      from: { lat: 45.4093660, lon: 6.5633600 }, enter: -22, leave: -186,
      out: [{ lat: 45.4094450, lon: 6.5629100 }, { lat: 45.4093920, lon: 6.5629160 }, { lat: 45.4093100, lon: 6.5629080 }, { lat: 45.4092250, lon: 6.5628750 }],
      to: { lat: 45.4091000, lon: 6.5627900 },
    }],
    lotMaxDistance: 25,
    lotMaxSpread: 5,
    // No published numbered series. Signs count up from the foot, on the sharp bends only.
    hairpins: 'up',
    // Metres from the valley end, where OpenStreetMap has houses along the road.
    towns: [
      { name: 'Brides-les-Bains', fromM: 0, toM: 450 },
      { name: 'Les Allues', fromM: 6250, toM: 7400 },
      { name: 'Vanthier', fromM: 8150, toM: 8500 },
      { name: 'Chandon', fromM: 8700, toM: 9200 },
      { name: 'Nantgerel', fromM: 9700, toM: 9980 },
      { name: 'Le Raffort', fromM: 10080, toM: 10550 },
      { name: 'Méribel', fromM: 11450, toM: 15250 },
    ],
    // Le Chandon and Méribel with every house at its own outline and height (IGN BD TOPO), drawn
    // as Savoyard chalets (src/world/chalets.ts). `keep`: metres a house stands from the road at
    // least; `minArea`, `dwellings`: only those (Le Chandon was too big a village to ride past).
    chalets: {
      file: 'data/ign/loze-brides-les-bains-buildings.json',
      hotels: 'data/osm/loze-hotels.json',
      towns: [
        { name: 'Chandon', fromM: 8700, toM: 9200, reach: 170, keep: 32, minArea: 60, dwellings: true },
        { name: 'Méribel', fromM: 11100, toM: 15850, reach: 280, keep: 0, minArea: 28 },
      ],
    },
  },
  vrsic: {
    id: 'vrsic-kranjska-gora',
    climbId: 'vrsic-kranjska-gora',
    // Road 206, plus Borovška cesta from where it leaves the valley road (ref 201).
    osm: ['data/osm/vrsic-206.json', 'data/osm/vrsic-kranjska-gora.json'],
    places: 'data/osm/vrsic-places.json',
    // West end of Borovška cesta. The path is walked from here, then cut back to leadIn.
    from: { lat: 46.4879848, lon: 13.7788728 },
    to: { lat: 46.4331118, lon: 13.7433478 },
    // The published profile starts at the Velika Pišnica bridge (Eriški most in OSM).
    climbStartWay: 'Eriški most',
    // OSM node 16521909, mountain_pass=yes, ele 1611.
    summit: { lat: 46.4347793, lon: 13.7437123 },
    startElevation: 850,
    summitElevation: 1611,
    hairpins: 'up',
    // The ride starts on the way out of Kranjska Gora, this far before Lake Jasna.
    // The streets through the town stay in the OSM file and are not part of the ride.
    leadIn: 500,
    // The published profile stays on section 1, from the bridge, and is the timed climb.
    // No generated town. The ride starts where the road has already left Kranjska Gora.
    towns: [],
    // The Pišnica: along the lake, under the first bridge and under Eriški most (ridden 28 Dec 2026).
    streams: 'data/osm/vrsic-streams.json',
    streamReach: 260,
    // At the first bridge the mapped line runs along under the deck and into the game's abutment (the road's
    // corners are rounded there): it goes under the middle of the span instead. [metres, metres to the right].
    streamVia: [{ osm: 706597805, from: 126, to: 131, via: [[206, 15], [192, 16], [178, 13], [169, 6], [163, -1], [157, -8], [146, -15]] }],
    // Above the bridge the river lies in its own gorge; only what shows from the road is kept.
    noStreams: [{ from: 1900, to: 12000, reach: 400 }],
    // The houses of Jasna, each at its mapped outline.
    chalets: {
      file: 'data/osm/vrsic-jasna-houses.json',
      hotels: 'data/osm/vrsic-jasna-houses.json',
      towns: [{ name: 'Jasna', style: 'carniola', fromM: 200, toM: 1000, reach: 160, keep: 0, minArea: 18 }],
    },
  },
  alpe: {
    id: 'alpe-dhuez-bourg-doisans',
    climbId: 'alpe-dhuez-bourg-doisans',
    osm: 'data/osm/alpe-dhuez-d211.json',
    // Roundabout where the D 211 leaves the D 1091, north edge of Bourg-d'Oisans.
    from: { lat: 45.0593901, lon: 6.0379262 },
    // Top of Avenue du Rif Nel, where it meets the Rond-Point des Pistes.
    to: { lat: 45.0958784, lon: 6.0703245 },
    // The climb is this road from the first metre. The name is on the opening ways.
    climbStartWay: "Route de l'Alpe d'Huez",
    summit: { lat: 45.0958784, lon: 6.0703245 },
    startElevation: 728,
    summitElevation: 1840,
    // Signs count down: 21 at the foot, 1 at the top.
    hairpins: 'down',
    // Distances are metres from the valley end of the road. The resort sits on the
    // last half-kilometre, where the road eases through L'Alpe d'Huez.
    towns: [
      { name: "Bourg-d'Oisans", fromM: 0, toM: 500 },
      { name: "L'Alpe d'Huez", fromM: 14040, toM: 14570 },
    ],
  },
  stelvio: {
    id: 'stelvio-prato',
    climbId: 'stelvio-prato',
    osm: 'data/osm/stelvio-ss38.json',
    // Valley side of Prato, on the SS 38 toward Spondigna. The climb itself
    // starts further up, at climbStart.
    from: { lat: 46.6257813, lon: 10.6046756 },
    // OSM node 4353043451, the pass. The road stops here.
    to: { lat: 46.5286176, lon: 10.4532056 },
    // 25.3 km of SS 38 below the pass: the cols-cyclisme start at the edge of Prato.
    climbStart: { lat: 46.6190336, lon: 10.5965129 },
    summit: { lat: 46.5286176, lon: 10.4532056 },
    startElevation: 916,
    summitElevation: 2758,
    // The hairpins are tighter than the 7 m used on Vršič. Opening them to 7 m
    // cuts 800 m off the climb and still leaves kinks. The Gaussian pass above
    // is enough: it rounds polygon corners and keeps the length.
    minRadius: 0,
    // Signs count down: 48 at the first bend after Gomagoi, 1 at the last bend before the pass.
    hairpins: 'down',
    // Metres from the valley end. Replaced with measured distances after the first build
    // if smoothing moves them.
    // Metres from the valley end of the built road. Centres sit on the SS 38
    // where it passes each place (Prato 1,420 m, Ponte 5,830 m, Gomagoi 7,900 m, Trafoi 11,820 m).
    towns: [
      { name: 'Prato allo Stelvio', fromM: 1000, toM: 1800 },
      { name: 'Ponte di Stelvio', fromM: 5580, toM: 6080 },
      { name: 'Gomagoi', fromM: 7600, toM: 8200 },
      { name: 'Trafoi', fromM: 11450, toM: 12150 },
    ],
  },
  hautacam: {
    id: 'hautacam-ayros-arbouix',
    climbId: 'hautacam-ayros-arbouix',
    // D 13 from its junction with the D 100 in Couture (Ayros-Arbouix), then the D 100, the
    // Route du Hautacam, to the south end of the station platform where the Tour finishes.
    // Fetched from Overpass, 24 Dec 2026; the first and last way are cut there.
    osm: 'data/osm/hautacam-road.json',
    places: 'data/osm/hautacam-places.json',
    from: { lat: 43.0012156, lon: -0.0695739 },
    to: { lat: 42.9741236, lon: -0.0094682 },
    climbStart: { lat: 43.0012156, lon: -0.0695739 },
    summit: { lat: 42.9741236, lon: -0.0094682 },
    startElevation: 456,
    summitElevation: 1520,
    // The climb is known for its uneven slope: ramps of 14 % and a dip at Artalens, inside
    // kilometres of 6 %. The shape inside each published kilometre is IGN's LiDAR HD, so the
    // limits are wide; `max` is the steepest 50 m the survey has. (RGE ALTI, the older model,
    // is no use here: it shows a 30 % ramp and a 12 % drop that are not there.)
    lidar: { source: 'lidarhd-fr', dev: 11, max: 14 },
    fine: { km: 2, cell: 10, lidar: ['lidarhd-fr', 'rgealti-fr'] },
    minRadius: 0,
    hairpins: 'up',
    // Round the paved platform and back onto the D 100 at its north end: read off IGN's aerial
    // photo. The platform is one open asphalt area, so no mapped way is the line across it.
    loopVia: [
      { lat: 42.9740273, lon: -0.0093575 },
      { lat: 42.9739302, lon: -0.0092716 },
      { lat: 42.9738493, lon: -0.0092151 },
      { lat: 42.9737917, lon: -0.0091979 },
      { lat: 42.9737512, lon: -0.0092127 },
      { lat: 42.9737216, lon: -0.0092532 },
      { lat: 42.9737108, lon: -0.0093084 },
      { lat: 42.9737216, lon: -0.0093637 },
      { lat: 42.9737512, lon: -0.0094041 },
      { lat: 42.9737917, lon: -0.0094189 },
      { lat: 42.9738852, lon: -0.0094460 },
      { lat: 42.9739806, lon: -0.0095000 },
      { lat: 42.9740885, lon: -0.0095786 },
      { lat: 42.9742036, lon: -0.0096793 },
      { lat: 42.9743403, lon: -0.0098046 },
      { lat: 42.9744968, lon: -0.0099667 },
      { lat: 42.9746587, lon: -0.0101509 },
      { lat: 42.9748205, lon: -0.0103473 },
      { lat: 42.9749824, lon: -0.0105316 },
      { lat: 42.9751173, lon: -0.0106666 },
      { lat: 42.9752342, lon: -0.0107526 },
      { lat: 42.9753475, lon: -0.0108508 },
      { lat: 42.9754231, lon: -0.0109663 },
      { lat: 42.9754537, lon: -0.0111087 },
    ],
    lotMaxDistance: 30,
    // The two streams that pass under the road's bridges, and the Gave de Pau in the valley.
    streams: 'data/osm/hautacam-streams.json',
    streamReach: 1100,
    // Farms and houses within 45 m of the road outside the five villages, from OpenStreetMap's
    // buildings: [metres, side]. Couture at the start, Artalens's lower houses at 3.6-4.4 km,
    // the farms after Artalens and Saint-André, the Auberge de l'Arrioutou at 11.2 km.
    houses: [
      [90, -1], [150, -1], [185, -1], [300, 1], [335, 1], [1275, -1], [2120, -1], [3605, 1], [4010, 1],
      [4040, -1], [4080, -1], [4110, 1], [4155, 1], [4230, 1], [4230, -1], [4280, 1], [4315, 1], [4385, -1],
      [4415, 1], [5775, -1], [5830, 1], [5915, 1], [6005, -1], [6090, -1], [6830, -1], [6860, -1], [7085, 1],
      [7290, 1], [7315, 1], [7370, -1], [7455, 1], [7695, -1], [8655, 1], [8675, -1], [9140, 1], [9185, -1],
      [9995, -1], [11235, 1], [11255, -1],
    ],
    towns: [
      { name: 'Ayros', fromM: 380, toM: 760 },
      { name: 'Arbouix', fromM: 1380, toM: 1760 },
      { name: 'Souin', fromM: 3150, toM: 3500 },
      { name: 'Artalens', fromM: 4750, toM: 5150 },
      { name: 'Saint-André', fromM: 6400, toM: 6700 },
    ],
  },
  tourmalet: {
    id: 'tourmalet-luz',
    climbId: 'tourmalet-luz',
    osm: 'data/osm/tourmalet-d918.json',
    // Junction in Luz-Saint-Sauveur where Rue de Barèges (D 918) leaves the D 921.
    from: { lat: 42.8732265, lon: -0.0032656 },
    // D 918 endpoint on the pass. OSM mountain_pass node 261767485 (2,115 m) sits here.
    to: { lat: 42.9083884, lon: 0.145297 },
    climbStart: { lat: 42.8732265, lon: -0.0032656 },
    summit: { lat: 42.9083884, lon: 0.145297 },
    startElevation: 711,
    summitElevation: 2115,
    // The bends are not a numbered set. Signs count up from the foot, on the sharp corners only.
    hairpins: 'up',
    // Metres from the valley end. Luz is the opening street, Esterre the next village,
    // Cabadur a short row of houses, Barèges the spa street. Above that the road
    // is open pasture; Super Barèges is a ski name, not a village on the road.
    towns: [
      { name: 'Luz-Saint-Sauveur', fromM: 0, toM: 480 },
      { name: 'Esterre', fromM: 740, toM: 1060 },
      { name: 'Cabadur', fromM: 5450, toM: 6150 },
      { name: 'Barèges', fromM: 6760, toM: 7480 },
    ],
  },
  ventoux: {
    id: 'ventoux-bedoin',
    climbId: 'ventoux-bedoin',
    // D 974 from the roundabout at the edge of Bédoin to the road summit.
    // The north side, past this point, is not part of the ride.
    osm: 'data/osm/ventoux-bedoin.json',
    // Where the D 974 leaves the roundabout that separates it from the D 19.
    from: { lat: 44.1252611, lon: 5.180346 },
    // The vertex beside OpenStreetMap node 1334330072 (ele 1898), the top of the road.
    to: { lat: 44.1733027, lon: 5.2784022 },
    climbStartWay: 'Route du Mont-Ventoux',
    summit: { lat: 44.1733027, lon: 5.2784022 },
    startElevation: 314,
    summitElevation: 1903,
    // No numbered hairpin series. The sharp bends keep signs; the count is not published.
    hairpins: 'down',
    towns: [],
  },
  angliru: {
    id: 'angliru-la-vega',
    climbId: 'angliru-la-vega',
    osm: 'data/osm/angliru-la-vega.json',
    places: 'data/osm/angliru-places.json',
    // Meadows, grass and the hand-mapped woods. CORINE forest in this file is skipped.
    cover: 'data/osm/angliru-landcover.json',
    // Eastern end of the RI-2, where it leaves the valley road in La Vega.
    from: { lat: 43.2307334, lon: -5.8821195 },
    // Dead end of Carretera a L'Angliru, in the summit parking.
    to: { lat: 43.2210451, lon: -5.9420554 },
    // The published profile starts at this same junction.
    climbStart: { lat: 43.2307334, lon: -5.8821195 },
    // The tagged summit node is 12.46 km up. The published climb is 12.55 km, so the
    // profile ends this far past that node, still on the road to the parking.
    summit: { lat: 43.2250208, lon: -5.9392714 },
    startElevation: 322,
    summitElevation: 1570,
    // These bends are tighter than the 7 m used on Vršič. Opening them shortens
    // the climb and rounds the Cueña les Cabres wall. Same choice as the Stelvio.
    minRadius: 0,
    // The mapped road ends in the parking, past the 1,570 m point. Turn there.
    balloonAtEnd: true,
    hairpins: 'down',
    // The road is already out of the village within the first half kilometre.
    towns: [{ name: 'La Vega', fromM: 0, toM: 500 }],
  },
  galibier: {
    id: 'galibier-valloire',
    climbId: 'galibier-valloire',
    // D 902 from Valloire centre to the pass. This file is that chain only.
    // The tunnel is closed to bicycles and is not in it. The last kilometre
    // is the D 902 B over the top.
    osm: 'data/osm/galibier-d902.json',
    places: 'data/osm/galibier-places.json',
    // On the D 902 beside the OpenStreetMap "Valloire - centre" node.
    // 17.99 km of road below the pass; the published profile is 18.02 km.
    from: { lat: 45.1642238, lon: 6.4299563 },
    // OSM node 5541498001, mountain_pass, ele 2642. The road stops here.
    to: { lat: 45.0641384, lon: 6.407857 },
    climbStart: { lat: 45.1642238, lon: 6.4299563 },
    summit: { lat: 45.0641384, lon: 6.407857 },
    startElevation: 1406,
    summitElevation: 2642,
    // No numbered boards. The sharp bends keep signs, counting down toward the pass.
    hairpins: 'down',
    // Metres from the valley end. Valloire is the street through the second
    // roundabout. Plan Lachat and Les Granges are where the guideposts stand.
    towns: [
      { name: 'Valloire', fromM: 0, toM: 1100 },
      { name: 'Plan Lachat', fromM: 9350, toM: 9900 },
      { name: 'Les Granges du Galibier', fromM: 13400, toM: 14100 },
    ],
  },
  giau: {
    id: 'giau-selva',
    climbId: 'giau-selva',
    // SP 638 from Via IV Novembre in Selva di Cadore to the pass.
    // The north side, toward Pocol and Cortina, is not in this file.
    osm: 'data/osm/giau-sp638.json',
    places: 'data/osm/giau-places.json',
    // On Via IV Novembre, just south of the square. The timed climb starts at the junction.
    from: { lat: 46.4512076, lon: 12.036611 },
    // OSM node 141490497, mountain_pass, ele 2236. The road stops here.
    to: { lat: 46.4825196, lon: 12.053666 },
    // 30 m down Via IV Novembre from the SP 638 junction. The mapped climb from the
    // junction itself is 9.76 km (9.71 km after corner rounding). The cols-cyclisme
    // drawing is 10.12 km. These 30 m keep the ridden length inside 4% of that drawing.
    // The rest of the flat village street stays in section 0.
    climbStart: { lat: 46.4560665, lon: 12.0318092 },
    summit: { lat: 46.4825196, lon: 12.053666 },
    startElevation: 1314,
    summitElevation: 2236,
    // The upper bends are wide. Opening anything tighter than 7 m is left off so the
    // 29 tornanti keep the shape OpenStreetMap gives them. Same choice as the Stelvio.
    minRadius: 0,
    // Signs count down: 29 on the way out of Selva, 1 at the last bend before the pass.
    hairpins: 'down',
    towns: [{ name: 'Selva di Cadore', fromM: 0, toM: 680 }],
  },
  krvavec: {
    id: 'krvavec-cerklje',
    climbId: 'krvavec-cerklje',
    // The Pogi Challenge approach: road 639 north from Dvorje into Grad, a right turn
    // onto the Krvavec road (tertiary), then unclassified through Ambrož pod Krvavcem
    // and the ski-area service road to the hotel.
    osm: ['data/osm/krvavec-dvorje.json', 'data/osm/krvavec-grad.json'],
    // South end of road 639 "Dvorje" (way 23318553): the ride rolls in through Dvorje.
    from: { lat: 46.2559588, lon: 14.4878847 },
    // Service road vertex beside the Plaža restaurant (node 252493393).
    to: { lat: 46.3007269, lon: 14.5261189 },
    // The timed climb starts at the Grad crossroads on road 639, where the Pogi Challenge
    // route comes in from Pšata (431 m, 15.2 km to Plaža). The right turn onto the
    // Krvavec road is 300 m further on (node 46.2652045, 14.4941594).
    climbStart: { lat: 46.2627984, lon: 14.4933549 },
    summit: { lat: 46.3007269, lon: 14.5261189 },
    startElevation: 431,
    summitElevation: 1594,
    // Keep the mapped bends. Opening them shortens the climb past the published length.
    minRadius: 0,
    balloonAtEnd: true,
    // No published numbered series. Signs count up on the sharp bends.
    hairpins: 'up',
    // Metres from the valley end of the built road (OSM way lengths): Dvorje on road 639
    // to 470 m, Grad from there past the right turn (1,180 m); Ambrož sits where the
    // road passes the village around 1,085 m.
    towns: [
      { name: 'Dvorje', fromM: 0, toM: 470 },
      { name: 'Grad', fromM: 470, toM: 1250 },
      { name: 'Ambrož pod Krvavcem', fromM: 8600, toM: 9600 },
    ],
  },
  gavia: {
    id: 'gavia-ponte-di-legno',
    climbId: 'gavia-ponte-di-legno',
    // SS 300 from its start in Ponte di Legno to the pass. The Bormio side is not in this file.
    osm: 'data/osm/gavia-ss300.json',
    // Ponte di Legno centre, on Via Quattro Novembre 54 m from the village node. The
    // salite.ch profile starts in the village (1,258 m) and is 1,296 m at km 1, where
    // the streets reach the SS 300 (Via Trento). The shortest legal way through the
    // one-way streets is 1,054 m. The SS 300 south of that junction, down from the
    // SS 42, is not part of the climb and is not in the file.
    from: { lat: 46.2589979, lon: 10.5082438 },
    // SS 300 vertex beside OSM node 828125656 (mountain_pass, ele 2621). The road stops here.
    to: { lat: 46.3434797, lon: 10.4873336 },
    climbStart: { lat: 46.2589979, lon: 10.5082438 },
    summit: { lat: 46.3434797, lon: 10.4873336 },
    startElevation: 1258,
    summitElevation: 2621,
    places: 'data/osm/gavia-places.json',
    // Parking is levelled to the road beside it; a lot further off is left out.
    lotMaxDistance: 25,
    // The marks printed on the salite.ch chart, pinned where they are on the road.
    // Above Sant'Apollonia OSM and the chart agree to within metres. Below it the
    // road is 0.4 km longer than the chart, so that stretch is a little gentler.
    anchors: [
      { name: 'SS 300 at Via Trento (1,296 m)', km: 1, at: { lat: 46.2640344, lon: 10.5171869 } },
      { name: "Sant'Apollonia (1,584 m)", km: 5.5, at: { lat: 46.2966, lon: 10.5065 } },
      { name: 'tunnel, lower portal (2,332 m)', km: 14.2, at: { lat: 46.3274032, lon: 10.48947 } },
      { name: 'tunnel, upper portal (2,377 m)', km: 14.7, at: { lat: 46.3321316, lon: 10.4888726 } },
    ],
    minRadius: 0,
    // No published numbered series. Signs count up from the foot, on the sharp bends only.
    hairpins: 'up',
    // Sant'Apollonia: OSM hamlet node 6721959292, 18 m from the road at about 5,890 m; its
    // church, hotel and a dozen houses stand on the road from about 5,820 m to 6,070 m.
    towns: [
      { name: 'Ponte di Legno', fromM: 0, toM: 1054 },
      { name: "Sant'Apollonia", fromM: 5800, toM: 6100 },
    ],
  },
  madeleine: {
    id: 'madeleine-la-chambre',
    climbId: 'madeleine-la-chambre',
    // D 213 from the centre of La Chambre to the pass. The north side, toward
    // La Léchère, and the road through Montgellafrey are not in this file.
    osm: 'data/osm/madeleine-d213.json',
    places: 'data/osm/madeleine-places.json',
    // OpenStreetMap place node for La Chambre, on Grande Rue. 19.37 km below the pass.
    from: { lat: 45.3589136, lon: 6.2998176 },
    // OSM node 239981829, mountain_pass, tagged 1,993 m. The road stops here.
    to: { lat: 45.4349516, lon: 6.3755223 },
    climbStart: { lat: 45.3589136, lon: 6.2998176 },
    summit: { lat: 45.4349516, lon: 6.3755223 },
    // The cols-cyclisme drawing, which this climb already uses: 495 m to the 2,000 m sign.
    startElevation: 495,
    summitElevation: 2000,
    // The lacets are tighter than 7 m. Opening them shortens the climb and rounds
    // the bends. Same choice as the Stelvio. The light corner rounding stays.
    minRadius: 0,
    // No numbered boards. Signs count up from the foot, on the sharp bends only.
    hairpins: 'up',
    // Metres from the valley end of the built road. Centres are the OpenStreetMap
    // place nodes on the D 213 (La Chambre 0, Saint-Martin 1,775 m, La Côte 3,576 m,
    // l'Épalud 10,623 m). Saint-François-Longchamp is the resort street, from about
    // 1,540 m up to the 1,650 m station where the pasture takes over. Maisons Puges,
    // Montoudras, Le Planet and Les Perelles are OSM hamlet nodes 10-29 m off the road,
    // each with 8-13 buildings within 60 m of it (Overpass, 30 Nov 2026).
    towns: [
      { name: 'La Chambre', fromM: 0, toM: 450 },
      { name: 'Saint-Martin-sur-la-Chambre', fromM: 1570, toM: 1980 },
      { name: 'La Côte', fromM: 3400, toM: 3760 },
      { name: 'Maisons Puges', fromM: 4560, toM: 4830 },
      { name: 'Montoudras', fromM: 5160, toM: 5440 },
      { name: 'Le Planet', fromM: 9440, toM: 9540 },
      { name: "l'Épalud", fromM: 10440, toM: 10840 },
      { name: 'Saint-François-Longchamp', fromM: 13250, toM: 14700 },
      { name: 'Les Perelles', fromM: 15140, toM: 15420 },
    ],
  },
  trecime: {
    id: 'tre-cime-misurina',
    climbId: 'tre-cime-misurina',
    // SP 49 (Via Monte Piana) from the south end of Lago di Misurina, Via Monte Piana
    // up to Lago d'Antorno, Strada per il Rifugio Auronzo (the toll road), then
    // Forcella Longeres to the hut. Ported from the first Tre Cime branch.
    osm: 'data/osm/tre-cime-road.json',
    places: 'data/osm/tre-cime-places.json',
    // SP 49 where it starts at the south end of the lake, in Misurina.
    from: { lat: 46.5766503, lon: 12.2505232 },
    // East end of Forcella Longeres, beside Rifugio Auronzo (OSM way 186519265, ele 2333).
    to: { lat: 46.6122229, lon: 12.2964115 },
    // The salite.ch profile starts where Via Monte Piana leaves the SP 49 at the north end
    // of the lake (1,761 m). The 1.1 km along the lake is Misurina, section 0.
    climbStart: { lat: 46.5861176, lon: 12.2540668 },
    summit: { lat: 46.6122229, lon: 12.2964115 },
    startElevation: 1761,
    summitElevation: 2333,
    // The real one-way loop at the top: from the hut back through the car park to the
    // junction below it, instead of a balloon turn beside the hut.
    loopBack: [1178266940, 1178266939, 306448699, 1178266938, 826563816, 25487507, 1122061320],
    // Only the lots beside the road: the Auronzo car parks, not the trailheads in other valleys.
    lotMaxDistance: 25,
    minRadius: 0,
    // The road along the lake, below the profile, is about level; the 30 m tiles made a dip and a
    // hump of 20 m out of it. Its height, and the ground round the lake, from the Veneto's survey.
    runIn: 'veneto-it',
    lakeGround: { source: 'veneto-it', lakes: ['Lago di Misurina'], reach: 120, fade: 280 },
    // No published numbered series. Signs count up from the foot, on the sharp bends only.
    hairpins: 'up',
    // Misurina: the hotels and houses along the lake road (section 0) up to Albergo
    // Dolomiti at the junction with Via Monte Piana. Built only from its OpenStreetMap
    // houses (buildings.mjs); a generated street put apartment blocks on the shore.
    // The campsite at Alla Baita, 1.5 km in, is not part of it.
    towns: [{ name: 'Misurina', fromM: 0, toM: 1150 }],
  },
  covadonga: {
    id: 'covadonga-cangas',
    climbId: 'covadonga-cangas',
    // AS-262 from Soto de Cangas to Covadonga, then CO-4 to the end of the paved road past
    // Lago de la Ercina. Read from the OpenStreetMap API (22 Dec 2026), ways sliced to the ride.
    osm: 'data/osm/covadonga-road.json',
    places: 'data/osm/covadonga-places.json',
    streams: 'data/osm/covadonga-streams.json',
    from: { lat: 43.3466101, lon: -5.085913 },
    to: { lat: 43.2721962, lon: -4.9826683 },
    // The 16 km cols-cyclisme profile, lined up on the road against IGN's 5 m heights: it
    // starts 0.6 km from the junction (best fit 0.4-0.7) and ends 16.6 km from it.
    climbStart: { lat: 43.341729, lon: -5.0842206 },
    summit: { lat: 43.2755815, lon: -4.999655 },
    startElevation: 78,
    summitElevation: 1092,
    // Past the profile (the dip to Lago Enol and the rise to Ercina) no profile is published:
    // that stretch and the mountains near the road use IGN's MDT05 (5 m).
    lidarTail: 'ign-es',
    // The climb is timed to the road's end at La Ercina, past the published profile's last point.
    tailInClimb: true,
    fine: { km: 4, cell: 25, lidar: 'ign-es' },
    balloonAtEnd: true,
    minRadius: 0,
    lotMaxDistance: 25,
    hairpins: 'up',
    towns: [
      { name: 'Soto de Cangas', fromM: 0, toM: 500 },
      { name: 'La Riera', fromM: 2500, toM: 3000 },
      { name: 'Covadonga', fromM: 5900, toM: 6500 },
    ],
  },
  mangart: {
    id: 'mangart-log-pod-mangartom',
    climbId: 'mangart-log-pod-mangartom',
    // Road 203 from the south end of Log pod Mangartom up past Strmec na Predelu and over the
    // Predel viaduct, then the Mangart road (902) through its five tunnels to the one-way loop
    // at the top. Fetched from Overpass (maps.mail.ru mirror), 8 Dec 2026.
    osm: 'data/osm/mangart-road.json',
    places: 'data/osm/mangart-places.json',
    // South end of way 475051091, the 203 through Log pod Mangartom (Spodnji Log).
    from: { lat: 46.3984904, lon: 13.5954302 },
    // The loop at the top is ridden as the arrows say: up its east side (ways 1191909563 and
    // 23909252) to this node, then round and down its west side (`loopBack`).
    to: { lat: 46.4437218, lon: 13.6418156 },
    skipWays: [1553621298, 1191909562],
    loopBack: [1553621298, 1191909562],
    // The cols-cyclisme Predel chart starts at "Log Pod Mangartom", 645 m: the OSM village node.
    climbStart: { lat: 46.40669, lon: 13.60361 },
    summit: { lat: 46.4437218, lon: 13.6418156 },
    startElevation: 645,
    summitElevation: 2084,
    // The two charts meet at the Mangart turn-off ("bivio Mangart", 1,084 m), the end of the
    // Predel viaduct. Pinned there: the Mangart road is 10 % shorter on the map than on chart 2491.
    anchors: [{ name: 'Mangart turn-off, north end of the Predel viaduct (1,084 m)', km: 5.192, at: { lat: 46.423093, lon: 13.5940569 } }],
    lotMaxDistance: 25,
    minRadius: 0,
    // No published numbered series. Signs count up from the foot, on the sharp bends only.
    hairpins: 'up',
    // Log pod Mangartom from the start of the ride to the village node (Gorenji Log); the
    // houses come from OpenStreetMap (buildings.mjs). Strmec na Predelu: the hamlet node
    // (OSM 89237561) is 19 m off the road at 4.75 km; its houses show where you are.
    towns: [
      { name: 'Log pod Mangartom', fromM: 0, toM: 1250 },
      { name: 'Strmec na Predelu', fromM: 4600, toM: 4900 },
    ],
  },
  mortirolo: {
    id: 'mortirolo-mazzo',
    climbId: 'mortirolo-mazzo',
    // Via Roma junction in Mazzo, Via Mortirolo / Albertinelli / Pedenali / Valle, then the
    // road with the numbered hairpin signs (33 at the foot, 1 near the top) and the SS 42 dir/A
    // to the pass. Slices of the OpenStreetMap ways, in riding order. 12.3 km on the map
    // against 12.4 published. The Strada per San Matteo is a shortcut and not the climb.
    osm: 'data/osm/mortirolo-road.json',
    places: 'data/osm/mortirolo-places.json',
    lotMaxDistance: 25,
    from: { lat: 46.2584994, lon: 10.2545933 },
    // OSM pass node 6594302563 (mountain_pass, ele 1852). The road stops here.
    to: { lat: 46.2478567, lon: 10.2983094 },
    climbStart: { lat: 46.2584994, lon: 10.2545933 },
    summit: { lat: 46.2478567, lon: 10.2983094 },
    startElevation: 552,
    summitElevation: 1852,
    minRadius: 0,
    hairpins: 'down',
    // The real numbered signs, where OpenStreetMap maps them (information boards "N° tornante").
    hairpinBoards: 'data/osm/mortirolo-tornanti.json',
    // The mapped streams within 400 m and the Adda below Mazzo.
    streams: 'data/osm/mortirolo-water.json',
    // The Adda runs about 300 m from the start.
    streamReach: 400,
    // Marco Pantani's monument (OSM historic=memorial), at his hairpin 11 to 8 above the road.
    monument: { lat: 46.2559731, lon: 10.2856994, plate: 'PANTANI' },
    towns: [{ name: 'Mazzo di Valtellina', fromM: 0, toM: 900 }],
    // Asked for by the player; OpenStreetMap maps no building here. [metres up the road, side].
    houses: [[3904, 1], [3955, -1], [3990, -1]],
  },
  zoncolan: {
    id: 'zoncolan-ovaro',
    climbId: 'zoncolan-ovaro',
    // From the SR355 junction in Ovaro (the chart's "bivio SS 355") through Lenzone and
    // Liariis, then Strada Liariis - Monte Zoncolan through its three tunnels to the pass.
    // The road on to Sutrio (SP 123) is not part of the ride. Fetched from Overpass, 22 Dec 2026.
    osm: 'data/osm/zoncolan-road.json',
    places: 'data/osm/zoncolan-places.json',
    // Real stream lines beside and under the road, and the Degano in the valley.
    streams: 'data/osm/zoncolan-streams.json',
    // The Degano runs up to 900 m from the road.
    streamReach: 900,
    from: { lat: 46.4843779, lon: 12.8651301 },
    // OSM node 153440518, Sella del Monte Zoncolan (ele 1733). The road stops here.
    to: { lat: 46.5018302, lon: 12.9268442 },
    climbStart: { lat: 46.4843779, lon: 12.8651301 },
    summit: { lat: 46.5018302, lon: 12.9268442 },
    startElevation: 525,
    summitElevation: 1730,
    // Marks printed on the cols-cyclisme chart, pinned where they are on the map. The map is
    // 2-4 % shorter than the chart below both marks and agrees with it above the upper one.
    anchors: [
      { name: 'Strada Liariis - Monte Zoncolan (675 m)', km: 2.2, at: { lat: 46.4890313, lon: 12.8796417 } },
      { name: 'third tunnel, lower portal (1,664 m)', km: 9.58, at: { lat: 46.5013469, lon: 12.9248791 } },
    ],
    // The steep rock and grass bank on the left before the first tunnel. The 25 m terrain grid
    // has no trace of it; Street View does (checked 22 Dec 2026).
    banks: [{ fromKm: 8.25, toKm: 8.95, side: 'left', height: 28 }],
    // The last hairpin but one is pinched in the mapped line (under 4 m radius): redrawn round.
    reshape: [{
      from: { lat: 46.5020242, lon: 12.9248824 },
      via: [
        { lat: 46.5020459, lon: 12.9247099 },
        { lat: 46.5020650, lon: 12.9245703 },
        { lat: 46.5020962, lon: 12.9244609 },
        { lat: 46.5021715, lon: 12.9244156 },
        { lat: 46.5022468, lon: 12.9244609 },
        { lat: 46.5022780, lon: 12.9245703 },
        { lat: 46.5022865, lon: 12.9246875 },
      ],
      to: { lat: 46.5022317, lon: 12.9250259 },
    }],
    lotMaxDistance: 25,
    minRadius: 0,
    balloonAtEnd: true,
    // No published numbered series. Signs count up from the foot, on the sharp bends only.
    hairpins: 'up',
    // Lenzone's church stands where the chart marks it (km 0.55), Liariis at km 1.7.
    towns: [
      { name: 'Ovaro', fromM: 0, toM: 350 },
      { name: 'Lenzone', fromM: 450, toM: 750 },
      { name: 'Liariis', fromM: 1350, toM: 1950 },
    ],
  },
  fedaia: {
    id: 'fedaia-caprile',
    climbId: 'fedaia-caprile',
    // The SP563 from the SR203 junction in Caprile, then the SP641 through Rocca Pietore, past
    // Sottoguda (the gorge road beside it is for walkers only) and Malga Ciapela to the pass and
    // through the short tunnel behind it. Fetched from Overpass, 24 Dec 2026.
    osm: 'data/osm/fedaia-road.json',
    places: 'data/osm/fedaia-places.json',
    // The Cordevole and the Pettorina, which runs through the gorge beside the road.
    streams: 'data/osm/fedaia-streams.json',
    streamReach: 700,
    from: { lat: 46.439107, lon: 11.9923755 },
    to: { lat: 46.4548310, lon: 11.8861307 },
    // The top is a real loop: out through the 21 m tunnel, back on the old road round the rock.
    skipWays: [253712620, 1190633457, 1201011178, 175585361],
    loopBack: [253712620, 1190633457, 1201011178, 175585361],
    // The two roads meet there almost head-on: the ride turns in an 8 m half circle on the wide
    // junction, starting 10 m before the end of the way, and slides back onto the main road over 22 m.
    loopTurn: { trim: 10, radius: 8, side: 'left', merge: 22 },
    climbStart: { lat: 46.439107, lon: 11.9923755 },
    // By Rifugio Fedaia, 25 m before the short tunnel (the summit arch must not stand in its
    // mouth): 13.99 km, where the profile's
    // 14.0 km and 2,057 m end. OSM's saddle node (2,054 m) is 200 m earlier; laid to that one,
    // the profile's heights drift 10-18 m off the survey, laid to this one they stay within a few.
    summit: { lat: 46.4539637, lon: 11.8875715 },
    startElevation: 1002,
    summitElevation: 2057,
    // Road height inside each published 500 m from the Veneto's 5 m LiDAR survey. The published
    // heights stay. The survey shows a real dip after the long tunnel, which needs a wide `dev`.
    lidar: { source: 'veneto-it', beyond: 'tinitaly', dev: 8, max: 15 },
    // The mountains from the same survey: a 10 m grid within 3 km of the road (the Marmolada's
    // summits). It stops at the regional border on the pass; TINITALY goes on from there.
    // `mend`: two false pits in the survey 180 m right of the first bridge, 976 and 993 m in the bed of
    // the Cordevole at 1,009 m. A river never rises, so they sank it 12 to 17 m all the way through Caprile.
    fine: { km: 3, cell: 10, lidar: ['veneto-it', 'tinitaly'], realHill: true, mend: [[4330, -630], [4330, -620]] },
    lotMaxDistance: 25,
    lotMaxSpread: 6,
    minRadius: 0,
    // No published numbered series. Signs count up from the foot, on the sharp bends only.
    hairpins: 'up',
    // Where OpenStreetMap's houses stand along the road. Sottoguda itself lies on the old road below.
    towns: [
      { name: 'Caprile', fromM: 0, toM: 220 },
      { name: 'Savinèr di Laste', fromM: 300, toM: 800 },
      { name: 'Rocca Pietore', fromM: 1550, toM: 1900 },
      { name: 'Col di Rocca', fromM: 3200, toM: 3950 },
      { name: 'Bosco Verde', fromM: 4100, toM: 4600 },
      { name: 'Pian', fromM: 4750, toM: 5400 },
      { name: 'Sottoguda', fromM: 5500, toM: 5900 },
      { name: 'Malga Ciapela', fromM: 8300, toM: 8900 },
    ],
  },
  calobra: {
    id: 'sa-calobra',
    climbId: 'sa-calobra',
    // Ma-2141 from the port to 140 m past the Coll dels Reis, fetched from Overpass
    // (22 Dec 2026). The last way is cut there: the road goes on down the far side.
    osm: 'data/osm/sa-calobra-road.json',
    places: 'data/osm/sa-calobra-places.json',
    // The port end of way 24286447, the up leg of the one-way loop in Port de Sa Calobra.
    from: { lat: 39.8510274, lon: 2.7991244 },
    // The return leg of that port loop: ridden down it would be against the arrows.
    skipWays: [832717002, 832717003, 493114491, 384143955],
    to: { lat: 39.8262862, lon: 2.8173563 },
    // 9.39 km of mapped road below the pass: the length of the cols-cyclisme profile (62 m).
    climbStart: { lat: 39.8455417, lon: 2.796796 },
    // OSM node 1123226364, Coll dels Reis. Its `ele` tag (682) disagrees with the elevation
    // data (726 m) and the published profile (731 m); the profile wins.
    summit: { lat: 39.8275391, lon: 2.8179856 },
    startElevation: 62,
    summitElevation: 731,
    // The 660 m from the port to the profile's foot, from Spain's 5 m survey: the 30 m tiles
    // put the port at 49 m, cliff and all. The survey reads 21 m at the start and 66 m at the
    // foot of the profile.
    runIn: 'ign-es',
    minRadius: 0,
    hairpins: 'up',
    lotMaxDistance: 25,
    // The lots inside the knot and in the tight bends below sit between two levels of road.
    lotMaxSpread: 8,
    // The climb starts at the port, 660 m below the profile's foot (climbs.json describes it so).
    climbFromStart: true,
    // No car park at the pass: the road goes through its rock cutting there.
    noLotAtSummit: 200,
    // The mountains near the road from Spain's 5 m model, on a 10 m grid: the 30 m tiles
    // flattened the gorge and the rock faces beside the road.
    fine: { km: 1.5, cell: 10, lidar: 'ign-es' },
    // The sea at the port, from the OpenStreetMap coastline.
    sea: 'Mediterranean',
    towns: [{ name: 'Sa Calobra', fromM: 0, toM: 600 }],
  },
  furka: {
    id: 'furka-oberwald',
    climbId: 'furka-oberwald',
    // Road 19 (Furkastrasse) from the south end of Oberwald, where the cycle ban of its valley
    // tunnels ends, through Gletsch and round the Hotel Belvédère to the pass. Overpass, 24 Dec 2026.
    osm: 'data/osm/furka-road.json',
    places: 'data/osm/furka-places.json',
    streams: 'data/osm/furka-streams.json',
    from: { lat: 46.530392, lon: 8.3416956 },
    // OSM node 1457531552, Furkapass.
    to: { lat: 46.5726851, lon: 8.415184 },
    climbStart: { lat: 46.5310765, lon: 8.3423955 },
    summit: { lat: 46.5726851, lon: 8.415184 },
    startElevation: 1369,
    summitElevation: 2429,
    // Every road height from swisstopo's 0.5 m survey (approved by Domen's brother, 24 Dec 2026):
    // the published chart is up to 43 m off the road's own surveyed heights below Gletsch.
    survey: { source: 'swiss-05' },
    // The mountains near the road from the same survey.
    fine: { km: 2, cell: 10, lidar: 'swiss-2' },
    minRadius: 0,
    balloonAtEnd: true,
    hairpins: 'up',
    // Torrents down open rock, not the 3 m brooks of a valley floor.
    streamWidth: 1.4,
    // Asked out after the first ride (27 Dec 2026): the brook that comes down to the road at 1.57 km,
    // and its fall from the other side of the road to the valley floor.
    noStreams: [{ from: 1520, to: 1620, reach: 95 }],
    // The brook at the start runs down the bank of `fixes.survey` there (`pitch`).
    streamBanks: [{ from: 190, to: 320, reach: 24, slope: 0.5 }],
    lotMaxDistance: 25,
    // Switchbacks stand close above each other here: a lot stays when the road nearest to every
    // part of it is one level of road (the wide apron in front of the Hotel Belvédère).
    lotOneLevel: 4,
    towns: [
      { name: 'Oberwald', fromM: 0, toM: 1000 },
      { name: 'Gletsch', fromM: 6550, toM: 7150 },
    ],
  },
  bonette: {
    id: 'bonette-jausiers',
    climbId: 'bonette-jausiers',
    // The C 1, Route de la Bonette, from the D 900 in Jausiers over Lans, Halte 2000, the
    // Restefond barracks and the Col de la Bonette, then up the west side of the one-way loop
    // round the Cime. Fetched from Overpass, 24 Dec 2026.
    osm: 'data/osm/bonette-road.json',
    places: 'data/osm/bonette-places.json',
    streams: 'data/osm/bonette-streams.json',
    from: { lat: 44.42056, lon: 6.7366117 },
    // The road's high point, beside the monument (OSM node "Col de la Cime de la Bonette", 2,802 m).
    to: { lat: 44.3205167, lon: 6.8074635 },
    // The loop is one-way: up its west side, down its east side (way 210588352) to the col.
    skipWays: [210588352],
    loopBack: [210588352, 766352326, 750065682],
    climbStart: { lat: 44.42056, lon: 6.7366117 },
    summit: { lat: 44.3205167, lon: 6.8074635 },
    startElevation: 1213,
    summitElevation: 2802,
    // The published chart (24.0 km) is longer than the mapped road (23.35 km), nearly all of it
    // in the last kilometre and a half. Pinned at the col: 2,715 m, chart km 22.455.
    anchors: [{ name: 'Col de la Bonette (2,715 m)', km: 22.455, at: { lat: 44.3266957, lon: 6.8073748 } }],
    // Ramps inside each published kilometre from France's 1 m survey, the kilometre heights kept.
    // Round the Cime the road is flat, then 13-15 %: more room there. 15 % is the published maximum.
    lidar: { source: 'ign-fr-grid', dev: 4, max: 15, wide: { fromKm: 22.455, dev: 8 } },
    fine: { km: 1.5, cell: 10, lidar: 'ign-fr-grid' },
    minRadius: 0,
    hairpins: 'up',
    lotMaxDistance: 25,
    lotMaxSpread: 8,
    towns: [
      { name: 'Jausiers', fromM: 0, toM: 900 },
      { name: 'Lans', fromM: 3800, toM: 4750 },
      { name: 'La Chalannette', fromM: 5700, toM: 6100 },
    ],
  },
  boladelmundo: {
    id: 'bola-del-mundo-navacerrada',
    climbId: 'bola-del-mundo-navacerrada',
    // The M-601 from the Navacerrada roundabout to the Puerto de Navacerrada, round the pass on
    // the CL-601 and SG-615, then the concrete track (Acceso a la Bola del Mundo) to the masts.
    // Fetched from Overpass, 24 Dec 2026; the ways are cut where the ride leaves them.
    osm: 'data/osm/bola-del-mundo-road.json',
    places: 'data/osm/bola-del-mundo-places.json',
    from: { lat: 40.7227883, lon: -4.0233074 },
    to: { lat: 40.7844829, lon: -3.9794906 },
    // 12.3 km of mapped road below the top, the length La Vuelta gives; 172 m past the roundabout.
    climbStart: { lat: 40.7241094, lon: -4.0231511 },
    summit: { lat: 40.7844829, lon: -3.9794906 },
    startElevation: 1201,
    summitElevation: 2258,
    // The road from the roundabout to the profile's foot, from Spain's 5 m survey.
    runIn: 'ign-es',
    // Road height inside each published kilometre from the same survey (approved by Aljaž, 24 Dec
    // 2026): the chart prints ramps of 16-20 % in kilometres that average 10-13 %.
    lidar: { source: 'ign-es', dev: 8, max: 20 },
    fine: { km: 2, cell: 10, lidar: 'ign-es' },
    minRadius: 0,
    balloonAtEnd: true,
    hairpins: 'up',
    // The track's surface from Calle Dos Castillas up (OSM `surface=concrete`).
    concreteFrom: { lat: 40.7880, lon: -4.00234 },
    lotMaxDistance: 15,
    lotReach: 120,
    lotMaxSpread: 6,
    towns: [
      { name: 'Navacerrada', fromM: 0, toM: 700 },
      { name: 'Puerto de Navacerrada', fromM: 8300, toM: 9350 },
    ],
  },
  machucos: {
    id: 'los-machucos-bustablado',
    climbId: 'los-machucos-bustablado',
    // CA-655 into Bustablado, then Camino de Los Machucos over the river and up to the pass
    // (Overpass, 24 Dec 2026).
    osm: 'data/osm/los-machucos-road.json',
    streams: 'data/osm/los-machucos-streams.json',
    // 165 m before the river bridge where the altimetrias profile starts: the turnaround needs dry ground.
    from: { lat: 43.2798181, lon: -3.6471713 },
    to: { lat: 43.2542087, lon: -3.6676873 },
    climbStart: { lat: 43.280291, lon: -3.6492068 },
    // Collado de la Espina, the end of way 236370429: 8.87 km, as on the chart.
    summit: { lat: 43.2547859, lon: -3.6666844 },
    startElevation: 229,
    summitElevation: 917,
    runIn: 'ign-es',
    // The survey has the real ramps (28 % at 1.05 km, 26 % at 1.17 and 2.25 km), so they are kept:
    // light smoothing, and the limit is the 28 % on the road's own sign.
    lidar: { source: 'ign-es', dev: 30, max: 28, sigma: 6, soften: 6 },
    fine: { km: 1.5, cell: 10, lidar: 'ign-es' },
    minRadius: 0,
    hairpins: 'up',
    towns: [{ name: 'Bustablado', fromM: 60, toM: 720 }],
    // The village's houses and the stone cabins above it.
    huts: { files: ['data/catastro/los-machucos-bustablado.json', 'data/osm/los-machucos-cabins.json'], reach: 200 },
    cow: 'data/osm/los-machucos-monument.json',
  },
};

const cfg = CONFIGS[process.argv[2]];
if (!cfg) throw new Error(`usage: build.mjs <${Object.keys(CONFIGS).join('|')}>`);
const research = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/real-climbs.research.json'), 'utf8'));
const climb = research.climbs.find((c) => c.id === cfg.climbId);
if (!climb) throw new Error('climb not in research data: ' + cfg.climbId);

// ---------------------------------------------------------------- road line from OSM ways
const osmFiles = Array.isArray(cfg.osm) ? cfg.osm : [cfg.osm];
const elements = [];
for (const file of osmFiles) {
  const osm = JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
  elements.push(...osm.elements);
}
const ways = elements.filter((w) => w.type === 'way' && w.geometry?.length >= 2);
const key = (p) => `${p.lat.toFixed(7)},${p.lon.toFixed(7)}`;
const adj = new Map();
// `skipWays`: ways the path search must not use (the return leg of a one-way loop, which
// would otherwise be the shorter way to the top, ridden against the arrows).
const skip = new Set(cfg.skipWays ?? []);
for (const w of ways) {
  if (skip.has(w.id)) continue;
  for (const [end, rev] of [[w.geometry[0], false], [w.geometry.at(-1), true]]) {
    if (!adj.has(key(end))) adj.set(key(end), []);
    adj.get(key(end)).push({ w, rev });
  }
}
const prev = new Map([[key(cfg.from), null]]);
const queue = [key(cfg.from)];
while (queue.length) {
  const k = queue.shift();
  for (const { w, rev } of adj.get(k) ?? []) {
    const g = rev ? [...w.geometry].reverse() : w.geometry;
    const nk = key(g.at(-1));
    if (prev.has(nk)) continue;
    prev.set(nk, { k, w, g });
    queue.push(nk);
  }
}
if (!prev.has(key(cfg.to))) throw new Error('no road between from and to');
const chain = [];
for (let k = key(cfg.to); prev.get(k); k = prev.get(k).k) chain.unshift(prev.get(k));
const ll = [];
let climbStartLL = cfg.climbStart ?? null;
for (const seg of chain) {
  if (!climbStartLL && seg.w.tags?.name === cfg.climbStartWay) climbStartLL = seg.g[0];
  for (let i = ll.length ? 1 : 0; i < seg.g.length; i++) ll.push(seg.g[i]);
}
if (!climbStartLL) throw new Error('climb start not found');

// Local metres: x east, z south, origin at the middle of the road.
const lat0 = ll.reduce((a, p) => a + p.lat, 0) / ll.length;
const lon0 = ll.reduce((a, p) => a + p.lon, 0) / ll.length;
const { toXZ, toLL } = projection(lat0, lon0);

function resample(pts, step) {
  const out = [pts[0]];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    let t = step - carry;
    while (t <= len) {
      out.push({ x: a.x + ((b.x - a.x) * t) / len, z: a.z + ((b.z - a.z) * t) / len });
      t += step;
    }
    carry = len - (t - step);
  }
  return out;
}
const curvature = (p, i) => {
  const a = p[i - 1], b = p[i], c = p[i + 1];
  const h1 = Math.atan2(b.z - a.z, b.x - a.x), h2 = Math.atan2(c.z - b.z, c.x - b.x);
  let d = h2 - h1;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d / Math.hypot(c.x - a.x, c.z - a.z) * 2;
};

// 1 m spacing, a light Gaussian blur to round OSM's polygon corners, then extra
// passes only where a bend is tighter than the road can turn.
let line = resample(ll.map(toXZ), 1);
const blur = (pts, sigma, mask) => {
  const r = Math.ceil(sigma * 3);
  const w = [];
  for (let k = -r; k <= r; k++) w.push(Math.exp(-(k * k) / (2 * sigma * sigma)));
  return pts.map((p, i) => {
    if (mask && !mask[i]) return p;
    if (i < r || i >= pts.length - r) return p;
    let sx = 0, sz = 0, sw = 0;
    for (let k = -r; k <= r; k++) { sx += pts[i + k].x * w[k + r]; sz += pts[i + k].z * w[k + r]; sw += w[k + r]; }
    return { x: sx / sw, z: sz / sw };
  });
};
line = blur(line, 2.5);
// 0 leaves the bends as mapped. 7 m is the usual minimum: tighter than that and
// the 7.6 m carriageway folds on itself. Vršič and Alpe d'Huez use 7.
const MIN_RADIUS = cfg.minRadius ?? 7;
for (let pass = 0; pass < 40 && MIN_RADIUS > 0; pass++) {
  const tight = new Uint8Array(line.length);
  let any = 0;
  for (let i = 1; i < line.length - 1; i++) {
    if (Math.abs(curvature(line, i)) > 1 / MIN_RADIUS) {
      for (let k = -12; k <= 12; k++) if (line[i + k]) tight[i + k] = 1;
      any++;
    }
  }
  if (!any) break;
  line = blur(line, 2, tight);
}
// A centripetal Catmull-Rom through all but the first and last of the points `c` (those two only
// give the direction at the ends), about a point a metre, without the last point itself.
function spline(c) {
  const mix = (a, b, ta, tb, t) => ({ x: a.x + ((b.x - a.x) * (t - ta)) / (tb - ta), z: a.z + ((b.z - a.z) * (t - ta)) / (tb - ta) });
  const piece = [];
  for (let k = 1; k + 2 < c.length; k++) {
    const [p0, p1, p2, p3] = c.slice(k - 1, k + 3);
    const knot = (a, b) => Math.sqrt(Math.hypot(b.x - a.x, b.z - a.z));
    const t1 = knot(p0, p1), t2 = t1 + knot(p1, p2), t3 = t2 + knot(p2, p3);
    const n = Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z));
    for (let s = 0; s < n; s++) {
      const t = t1 + ((t2 - t1) * s) / n;
      const a1 = mix(p0, p1, 0, t1, t), a2 = mix(p1, p2, t1, t2, t), a3 = mix(p2, p3, t2, t3, t);
      const b1 = mix(a1, a2, 0, t2, t), b2 = mix(a2, a3, t1, t3, t);
      piece.push(mix(b1, b2, t1, t2, t));
    }
  }
  return piece;
}
// `reshape`: a bend redrawn through given points where the mapped line is pinched. A centripetal
// Catmull-Rom from `from` through `via` to `to`, tangent to the road on both sides.
for (const r of cfg.reshape ?? []) {
  line = resample(line, 1);
  const nearest = (at) => {
    const p = toXZ(at);
    let bi = 0, bd = Infinity;
    line.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; bi = i; } });
    if (bd > 12) throw new Error(`reshape point is ${bd.toFixed(0)} m off the road`);
    return bi;
  };
  const i = nearest(r.from), j = nearest(r.to);
  if (!(j > i)) throw new Error('reshape runs from `from` to `to` in riding order');
  const piece = spline([line[i - 10], line[i], ...r.via.map(toXZ), line[j], line[j + 10]]);
  line = [...line.slice(0, i), ...piece, ...line.slice(j)];
}
// `legGap`: hairpins whose two legs the map squeezes together (`at`, metres along the road; `min`
// metres between their centre lines). The legs are eased apart, most where they are closest, over
// 90 m either side of the bend; the road beyond stays as mapped.
if (cfg.legGap) {
  line = resample(line, 1);
  for (const at of cfg.legGap.at) {
    const REACH = 90, TURN = 12, first = at - REACH, count = REACH * 2 + 1;
    let moved = 0;
    for (let round = 0; round < 80; round++) {
      const push = Array.from({ length: count }, () => ({ x: 0, z: 0 }));
      let worst = Infinity;
      for (let a = 0; a < REACH - TURN; a++) {
        const p = line[first + a];
        let q = -1, best = Infinity;
        for (let b = REACH + TURN; b < count; b++) {
          const d = Math.hypot(line[first + b].x - p.x, line[first + b].z - p.z);
          if (d < best) { best = d; q = b; }
        }
        worst = Math.min(worst, best);
        if (best >= cfg.legGap.min) continue;
        const o = line[first + q], k = (cfg.legGap.min - best) / 2 / (best || 1);
        push[a] = { x: (p.x - o.x) * k, z: (p.z - o.z) * k };
        if (Math.hypot(push[q].x, push[q].z) < Math.hypot(push[a].x, push[a].z)) push[q] = { x: -push[a].x, z: -push[a].z };
      }
      if (worst >= cfg.legGap.min - 0.1) break;
      // Eased along the road, so the line stays as smooth as it was, and nothing at the ends.
      const eased = push.map((_, i) => {
        let x = 0, z = 0, w = 0;
        for (let k = -24; k <= 24; k++) {
          const v = push[i + k];
          if (!v) continue;
          const g = Math.exp(-(k * k) / 128);
          x += v.x * g; z += v.z * g; w += g;
        }
        const end = Math.min(1, Math.min(i, count - 1 - i) / 25);
        return { x: (x / w) * end, z: (z / w) * end };
      });
      for (let i = 0; i < count; i++) {
        const v = eased[i];
        line[first + i] = { ...line[first + i], x: line[first + i].x + v.x, z: line[first + i].z + v.z };
      }
      moved = Math.max(moved, ...eased.map((v) => Math.hypot(v.x, v.z)));
    }
    console.log(`legs eased apart at ${at} m (steps of at most ${moved.toFixed(1)} m)`);
  }
}
line = resample(line, 1);
const cum = [0];
for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z));
if (cfg.leadIn && cfg.places) {
  const src = JSON.parse(fs.readFileSync(path.join(ROOT, cfg.places), 'utf8'));
  const lake = src.lakes?.[0];
  if (!lake) throw new Error('lead-in needs a lake in ' + cfg.places);
  const ring = projectRing(lake.ring);
  let bestI = 0;
  let bestD = Infinity;
  for (let i = 0; i < line.length; i += 2) {
    const d = ringDistance(line[i].x, line[i].z, ring);
    if (d < bestD) {
      bestD = d;
      bestI = i;
    }
  }
  const startM = cum[bestI] - cfg.leadIn;
  if (!(startM > 1)) throw new Error(`lake is only ${cum[bestI].toFixed(0)} m along the road`);
  const cut = cum.findIndex((c) => c >= startM);
  const at = toLL(line[cut].x, line[cut].z);
  console.log(
    `lead-in: ${lake.name} is ${cum[bestI].toFixed(0)} m along the road, ride starts ${(cum[bestI] - cum[cut]).toFixed(0)} m before it at ${at.lat.toFixed(5)}, ${at.lon.toFixed(5)}`,
  );
  line = line.slice(cut);
  cum.length = 0;
  cum.push(0);
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z));
}
let L = cum.at(-1);

// The real one-way loop at the top (`loopBack`): way ids in riding order from `to` back
// onto the line. The ride goes round it to rejoin the road, instead of a balloon turn.
let back = null;
if (cfg.loopBack) {
  const byId = new Map(ways.map((w) => [w.id, w]));
  let at = cfg.to;
  const backLL = [cfg.to];
  for (const id of cfg.loopBack) {
    const w = byId.get(id);
    if (!w) throw new Error('loop way missing: ' + id);
    const g = key(w.geometry[0]) === key(at) ? w.geometry : key(w.geometry.at(-1)) === key(at) ? [...w.geometry].reverse() : null;
    if (!g) throw new Error(`loop way ${id} does not continue from the previous one`);
    if (w.tags?.oneway === 'yes' && g !== w.geometry) throw new Error(`loop rides one-way ${id} the wrong way`);
    backLL.push(...g.slice(1));
    at = g.at(-1);
  }
  const end = toXZ(at);
  let join = 0, bestJ = Infinity;
  line.forEach((p, i) => { const d = Math.hypot(p.x - end.x, p.z - end.z); if (d < bestJ) { bestJ = d; join = i; } });
  if (bestJ > 3) throw new Error(`loop ends ${bestJ.toFixed(1)} m off the road`);
  // Round the car-park corners like the road; both ends sit exactly on the line.
  let pts = resample(blur(resample(backLL.map(toXZ), 1), 2.5), 1);
  // `loopTurn`: the loop road leaves the end of the road almost back the way it came. Stop `trim`
  // metres short, turn in a half circle of `radius`, and pick the loop road up where it runs on
  // from there; at its other end ease onto the road over `merge` metres instead of a corner.
  const turn = cfg.loopTurn;
  if (turn) {
    line = line.slice(0, line.length - turn.trim);
    cum.length = line.length;
    L = cum.at(-1);
    const a = line.at(-1), b = line.at(-6);
    let h = Math.atan2(a.z - b.z, a.x - b.x);
    const s = turn.side === 'left' ? -1 : 1, arc = [{ ...a }];
    const n = Math.round(Math.PI * turn.radius);
    for (let k = 0; k < n; k++) { h += (s * Math.PI) / n / 2; const p = arc.at(-1); arc.push({ x: p.x + Math.cos(h), z: p.z + Math.sin(h) }); h += (s * Math.PI) / n / 2; }
    const e = arc.at(-1);
    // The first point of the loop road ahead of the turn's end, at least 15 m off.
    const on = pts.findIndex((p) => { const dx = p.x - e.x, dz = p.z - e.z; return dx * Math.cos(h) + dz * Math.sin(h) >= 15; });
    if (on < 0) throw new Error('loopTurn: the loop road is not ahead of the turn');
    // Cubic ease between two points with their headings.
    const ease = (p, hp, q, hq) => {
      const d = Math.hypot(q.x - p.x, q.z - p.z), out = [];
      for (let k = 1; k < Math.ceil(d); k++) {
        const t = k / Math.ceil(d), t2 = t * t, t3 = t2 * t, f = 2 * t3 - 3 * t2 + 1, g = t3 - 2 * t2 + t, i = -2 * t3 + 3 * t2, j = t3 - t2;
        out.push({ x: f * p.x + g * d * Math.cos(hp) + i * q.x + j * d * Math.cos(hq), z: f * p.z + g * d * Math.sin(hp) + i * q.z + j * d * Math.sin(hq) });
      }
      return out;
    };
    const dir = (l, i, k) => Math.atan2(l[i + k].z - l[i].z, l[i + k].x - l[i].x);
    const off = pts.length - 1 - turn.merge;
    const down = join - turn.merge; // further down the road
    const hd = Math.atan2(line[down - 4].z - line[down].z, line[down - 4].x - line[down].x);
    pts = [...arc, ...ease(e, h, pts[on], dir(pts, on, 4)), ...pts.slice(on, off + 1), ...ease(pts[off], dir(pts, off - 4, 4), line[down], hd), { ...line[down] }];
    join = down;
    pts = resample(pts, 1);
    pts.push({ ...line[join] });
  } else {
    pts[0] = { ...line.at(-1) };
    pts.push({ ...line[join] });
  }
  back = { pts, join };
  let len = 0;
  for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z);
  console.log(`loop back: ${len.toFixed(0)} m from the end of the road, rejoins it ${(L - cum[join]).toFixed(0)} m below the end`);
}

// `loopVia`: the same, over a paved platform where no single way is the line to ride (Hautacam's
// car park): guide points from `to` round to the last one, which lies on the road below.
if (cfg.loopVia) {
  const via = cfg.loopVia.map(toXZ);
  let join = 0, bestJ = Infinity;
  line.forEach((p, i) => { const d = Math.hypot(p.x - via.at(-1).x, p.z - via.at(-1).z); if (d < bestJ) { bestJ = d; join = i; } });
  if (bestJ > 5) throw new Error(`loop ends ${bestJ.toFixed(1)} m off the road`);
  const pts = resample([...spline([line.at(-11), line.at(-1), ...via.slice(0, -1), line[join], line[join - 12]]), { ...line[join] }], 1);
  pts[0] = { ...line.at(-1) };
  pts.push({ ...line[join] });
  back = { pts, join };
  let tight = 0;
  for (let k = 3; k + 4 < pts.length; k++) tight = Math.max(tight, Math.abs(curvature(pts, k)));
  console.log(`loop over the platform: ${pts.length} m from the end of the road, rejoins it ${(L - cum[join]).toFixed(0)} m below the end, tightest bend ${(1 / tight).toFixed(1)} m`);
}

// ---------------------------------------------------------------- elevation
const lineBox = { south: 90, north: -90, west: 180, east: -180 };
for (const p of ll) {
  lineBox.south = Math.min(lineBox.south, p.lat); lineBox.north = Math.max(lineBox.north, p.lat);
  lineBox.west = Math.min(lineBox.west, p.lon); lineBox.east = Math.max(lineBox.east, p.lon);
}
const grow = (b, km) => {
  const dLat = km / 111.2, dLon = km / (111.2 * Math.cos(rad(lat0)));
  return { south: b.south - dLat, north: b.north + dLat, west: b.west - dLon, east: b.east + dLon };
};
const cache = path.join(ROOT, 'data/dem-cache');
const FINE_KM = 4, COARSE_KM = 15;
const demFine = await demSampler(grow(lineBox, FINE_KM + 0.5), 13, cache);
const demCoarse = await demSampler(grow(lineBox, COARSE_KM + 0.5), 11, cache);
const demAtXZ = (x, z, dem = demFine) => { const p = toLL(x, z); return dem(p.lat, p.lon); };

// Where the climb starts and ends on the line.
const cs = toXZ(climbStartLL);
let s0 = 0, best = Infinity;
line.forEach((p, i) => { const d = Math.hypot(p.x - cs.x, p.z - cs.z); if (d < best) { best = d; s0 = cum[i]; } });
// The summit: the mapped pass point, or else the highest point of the DEM in the last 1.5 km.
let s1 = L, top = -Infinity;
if (cfg.summit) {
  const sp = toXZ(cfg.summit);
  let bestS = Infinity;
  line.forEach((p, i) => { const d = Math.hypot(p.x - sp.x, p.z - sp.z); if (d < bestS) { bestS = d; s1 = cum[i]; } });
  top = demAtXZ(sp.x, sp.z);
} else {
  for (let i = 0; i < line.length; i += 5) {
    if (cum[i] < L - 1500) continue;
    const h = demAtXZ(line[i].x, line[i].z);
    if (h > top) { top = h; s1 = cum[i]; }
  }
}
const climbLen = s1 - s0;
if (process.env.LENGTH_ONLY) { console.log(`climb ${(climbLen / 1000).toFixed(3)} km`); process.exit(0); }
const pubLen = climb.length_km * 1000;
console.log(`road ${(L / 1000).toFixed(2)} km · climb on OSM ${(climbLen / 1000).toFixed(2)} km vs published ${(pubLen / 1000).toFixed(2)} km (${(((climbLen - pubLen) / pubLen) * 100).toFixed(1)} %) · DEM summit ${top.toFixed(0)} m`);

// Road elevation. Climb: the published segments laid along the real line.
// Before it: the DEM, smoothed, eased onto the climb's start elevation.
const segs = climb.source_segments; // [fromKm, toKm, grade%]
const scale = climbLen / (segs.at(-1)[1] * 1000);
const yAt = new Float64Array(line.length);
const demRoad = line.map((p) => demAtXZ(p.x, p.z));
const smooth = (arr, half) => arr.map((_, i) => {
  let s = 0, n = 0;
  for (let k = Math.max(0, i - half); k <= Math.min(arr.length - 1, i + half); k++) { s += arr[k]; n++; }
  return s / n;
});
// `lidarTail`: the national terrain model's heights under the road (the tail and the run-in).
if (cfg.lidarTail) {
  const h = await roadHeights(cfg.lidarTail, line.map((p) => { const g = toLL(p.x, p.z); return [g.lon, g.lat]; }), cache);
  h.forEach((v, i) => { if (Number.isFinite(v)) demRoad[i] = v; });
}
const demSmooth = smooth(demRoad, 150);
const i0 = cum.findIndex((c) => c >= s0);
const i1 = cum.findIndex((c) => c >= s1 - 0.5);
// `runIn`: the road before the climb from a national terrain model (roadheight.mjs),
// sampled every 10 m and smoothed over 50 m, in place of the smoothed 30 m tiles.
let lead = demSmooth;
if (cfg.runIn) {
  const at = [];
  for (let i = 0; i < i0; i += 10) at.push(i);
  at.push(i0);
  const h = await roadHeights(cfg.runIn, at.map((i) => { const p = toLL(line[i].x, line[i].z); return [p.lon, p.lat]; }), cache);
  if (h.some((v) => !Number.isFinite(v))) throw new Error('run-in: no height from ' + cfg.runIn);
  const dense = [];
  for (let i = 0, k = 0; i <= i0; i++) {
    while (k < at.length - 2 && i > at[k + 1]) k++;
    dense.push(h[k] + ((h[k + 1] - h[k]) * (i - at[k])) / (at[k + 1] - at[k] || 1));
  }
  lead = smooth(dense, 25);
  console.log(`run-in from ${cfg.runIn}: ${lead[0].toFixed(0)} m to ${lead[i0].toFixed(0)} m over ${s0.toFixed(0)} m`);
}
const shift = cfg.startElevation - lead[i0];
for (let i = 0; i <= i0; i++) yAt[i] = s0 > 0 ? lead[i] + shift * (cum[i] / s0) : cfg.startElevation;
// Published marks pinned to the line (`anchors`): [profile km, metres along the road].
// Without anchors the profile is stretched evenly. With them, each stretch between two
// marks is stretched on its own, and its grades are scaled so the published elevation
// at every mark is kept.
const marks = [[0, s0]];
for (const a of cfg.anchors ?? []) {
  const p = toXZ(a.at);
  let bestA = Infinity, at = 0;
  line.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bestA) { bestA = d; at = cum[i]; } });
  if (bestA > 40) throw new Error(`anchor ${a.name} is ${bestA.toFixed(0)} m off the road`);
  console.log(`anchor ${a.name}: profile km ${a.km} at ${((at - s0) / 1000).toFixed(2)} km of road (${bestA.toFixed(0)} m off)`);
  marks.push([a.km, at]);
}
marks.push([segs.at(-1)[1], s1]);
for (let k = 1; k < marks.length; k++) if (!(marks[k][0] > marks[k - 1][0] && marks[k][1] > marks[k - 1][1])) throw new Error('anchors out of order');
const profileKm = (s) => {
  let k = 1;
  while (k < marks.length - 1 && s > marks[k][1]) k++;
  const [ka, sa] = marks[k - 1], [kb, sb] = marks[k];
  return { km: ka + ((kb - ka) * (s - sa)) / (sb - sa), stretch: ((kb - ka) * 1000) / (sb - sa) };
};
let elev = cfg.startElevation;
let seg = 0;
for (let i = i0 + 1; i < line.length; i++) {
  const { km, stretch } = cfg.anchors ? profileKm(cum[i]) : { km: (cum[i] - s0) / scale / 1000, stretch: 1 };
  while (seg < segs.length - 1 && km > segs[seg][1]) seg++;
  const g = i <= i1 ? (segs[seg][2] / 100) * stretch : 0;
  elev += g * (cum[i] - cum[i - 1]);
  yAt[i] = elev;
}
// `lidar`: inside each published piece the road takes the shape the national terrain model
// gives it; the heights at both ends of the piece stay as published.
/** Bridges and tunnels as [from, to] indices of the line, a bridge that runs into a tunnel as one. */
const spans = [];
/** Avalanche galleries (`covered=yes`), whose roof the survey takes for the ground. */
const roofs = [];
if (cfg.lidar) {
  const STEP = 5;
  // Metres of smoothing: 12 suits most roads, less keeps short ramps.
  const SIGMA = cfg.lidar.sigma ?? 12;
  const idx = [];
  for (let i = i0; i <= i1; i += STEP) idx.push(i);
  if (idx.at(-1) !== i1) idx.push(i1);
  const at = idx.map((i) => { const p = toLL(line[i].x, line[i].z); return [p.lon, p.lat]; });
  const raw = await roadHeights(cfg.lidar.source, at, cache);
  // `beyond`: past the survey's edge at the top, the shape of another model, joined on at its height.
  let end = raw.length - 1;
  while (end > 0 && !Number.isFinite(raw[end])) end--;
  if (end < raw.length - 1 && cfg.lidar.beyond) {
    const more = await roadHeights(cfg.lidar.beyond, at.slice(end), cache);
    for (let k = 1; k < more.length; k++) raw[end + k] = raw[end] + more[k] - more[0];
    console.log(`lidar: the last ${(raw.length - 1 - end) * STEP} m from ${cfg.lidar.beyond}`);
  }
  // A short hole in the survey is carried straight; a long one stops the build.
  for (let k = 0; k < raw.length; k++) {
    if (Number.isFinite(raw[k])) continue;
    let b = k;
    while (b < raw.length && !Number.isFinite(raw[b])) b++;
    if (k === 0 || b === raw.length || (b - k) * STEP > 90) throw new Error(`the LiDAR model has a hole of ${(b - k) * STEP} m along the road`);
    for (let j = k; j < b; j++) raw[j] = raw[k - 1] + ((raw[b] - raw[k - 1]) * (j - k + 1)) / (b - k + 1);
    console.log(`lidar: hole of ${(b - k) * STEP} m at ${((cum[idx[k]] - s0) / 1000).toFixed(2)} km carried straight`);
  }
  const dense = new Float64Array(line.length);
  for (let k = 1; k < idx.length; k++) {
    for (let i = idx[k - 1]; i <= idx[k]; i++) dense[i] = raw[k - 1] + ((raw[k] - raw[k - 1]) * (i - idx[k - 1])) / (idx[k] - idx[k - 1]);
  }
  // A bare-earth model has the river under a bridge, not the deck, and the mountain over a
  // tunnel, not the road in it, and an avalanche gallery's roof: carry them straight, a bridge that
  // runs into a tunnel as one.
  for (const way of chain) {
    if (!way.w.tags?.bridge && !way.w.tags?.tunnel && way.w.tags?.covered !== 'yes') continue;
    const ends = [way.g[0], way.g.at(-1)].map((ll2) => {
      const q = toXZ(ll2);
      let bi = 0, bd = Infinity;
      line.forEach((p, i) => { const d = Math.hypot(p.x - q.x, p.z - q.z); if (d < bd) { bd = d; bi = i; } });
      return bi;
    }).sort((a, b) => a - b);
    const from = Math.max(i0, ends[0] - 10), to = Math.min(i1, ends[1] + 10);
    if (way.w.tags.covered === 'yes') roofs.push([ends[0], ends[1]]);
    if (spans.length && from <= spans.at(-1)[1]) spans.at(-1)[1] = Math.max(to, spans.at(-1)[1]);
    else if (to > from) spans.push([from, to]);
  }
  for (const [a, b] of spans) {
    for (let i = a + 1; i < b; i++) dense[i] = dense[a] + ((dense[b] - dense[a]) * (i - a)) / (b - a);
  }
  const part = dense.slice(i0, i1 + 1);
  const soft = part.map((_, i) => {
    let s = 0, w = 0;
    for (let k = -3 * SIGMA; k <= 3 * SIGMA; k++) {
      const j = i + k;
      if (j < 0 || j >= part.length) continue;
      const g = Math.exp(-(k * k) / (2 * SIGMA * SIGMA));
      s += part[j] * g; w += g;
    }
    return s / w;
  });
  const published = yAt.slice();
  const bounds = segs.map(([, to]) => {
    let i = i0;
    while (i < i1 && (cfg.anchors ? profileKm(cum[i]).km : (cum[i] - s0) / scale / 1000) < to - 1e-9) i++;
    return i;
  });
  let a = i0, clipped = 0, worst = 0;
  segs.forEach(([fromKm], n) => {
    const dev = cfg.lidar.wide && fromKm >= cfg.lidar.wide.fromKm - 1e-9 ? cfg.lidar.wide.dev : cfg.lidar.dev;
    const b = n === segs.length - 1 ? i1 : bounds[n];
    const avg = (published[b] - published[a]) / (cum[b] - cum[a]);
    const lo = avg - dev / 100, hi = Math.min(avg + dev / 100, Math.max(avg, cfg.lidar.max / 100));
    const lidarAvg = (soft[b - i0] - soft[a - i0]) / (cum[b] - cum[a]);
    const g = [];
    for (let i = a + 1; i <= b; i++) g.push(avg + (soft[i - i0] - soft[i - 1 - i0]) / (cum[i] - cum[i - 1]) - lidarAvg);
    clipped += g.filter((v) => v < lo || v > hi).length;
    const target = published[b] - published[a];
    for (let pass = 0; pass < 60; pass++) {
      let rise = 0;
      for (let k = 0; k < g.length; k++) { g[k] = Math.max(lo, Math.min(hi, g[k])); rise += g[k] * (cum[a + k + 1] - cum[a + k]); }
      const err = target - rise;
      if (Math.abs(err) < 0.01) break;
      const free = g.map((v, k) => (err > 0 ? v < hi - 1e-9 : v > lo + 1e-9) ? k : -1).filter((k) => k >= 0);
      const room = free.reduce((s, k) => s + cum[a + k + 1] - cum[a + k], 0);
      for (const k of free) g[k] += err / room;
    }
    for (let k = 0; k < g.length; k++) { yAt[a + k + 1] = yAt[a + k] + g[k] * (cum[a + k + 1] - cum[a + k]); worst = Math.max(worst, g[k]); }
    a = b;
  });
  for (let i = i1 + 1; i < line.length; i++) yAt[i] = yAt[i1];
  console.log(`lidar road shape: ${((clipped / (i1 - i0)) * 100).toFixed(1)} % of metres held to the limits, steepest ${(worst * 100).toFixed(1)} %`);
}
// Soften the steps between segments over ~30 m, keeping the overall rise.
const grades = [];
for (let i = 1; i < line.length; i++) grades.push((yAt[i] - yAt[i - 1]) / (cum[i] - cum[i - 1] || 1));
const gs = smooth(grades, cfg.lidar?.soften ?? 15);
const y = [yAt[0]];
for (let i = 1; i < line.length; i++) y.push(y[i - 1] + gs[i - 1] * (cum[i] - cum[i - 1]));
const drift = cfg.summitElevation - y[i1];
for (let i = i0; i < line.length; i++) y[i] += drift * Math.min(1, (cum[i] - s0) / climbLen);
console.log(`road elevation: start ${y[i0].toFixed(0)} m, summit ${y[i1].toFixed(0)} m, DEM along the climb off by ${(Math.sqrt(line.slice(i0, i1).reduce((a, p, k) => a + (y[i0 + k] - demRoad[i0 + k]) ** 2, 0) / (i1 - i0))).toFixed(1)} m (rms)`);
// `lidarTail`: the road goes on past the published profile; its height there is the terrain
// model's, eased from the profile's last point.
if (cfg.lidarTail) {
  const h = smooth(demRoad, 40);
  for (let i = i1 + 1; i < line.length; i++) y[i] = y[i1] + h[i] - h[i1];
  const tail = y.slice(i1);
  console.log(`tail past the profile: ${((cum.at(-1) - s1) / 1000).toFixed(2)} km, ${Math.min(...tail).toFixed(0)}-${Math.max(...tail).toFixed(0)} m, ends ${y.at(-1).toFixed(0)} m`);
}
// `survey`: every height of the road from a national terrain model fine enough to hold the road
// itself (0.5-1 m), in place of a published profile: the mean of three points across the asphalt
// every 2 m, bridges and tunnels carried straight, eased over about 25 m.
if (cfg.survey) {
  const at = [];
  for (let i = 0; i < line.length; i += 2) at.push(i);
  if (at.at(-1) !== line.length - 1) at.push(line.length - 1);
  const pts = at.flatMap((i) => {
    const a = line[Math.max(0, i - 3)], b = line[Math.min(line.length - 1, i + 3)], l = Math.hypot(b.x - a.x, b.z - a.z);
    return [-1.5, 0, 1.5].map((o) => { const p = toLL(line[i].x - ((b.z - a.z) / l) * o, line[i].z + ((b.x - a.x) / l) * o); return [p.lon, p.lat]; });
  });
  const h = await roadHeights(cfg.survey.source, pts, cache);
  if (h.some((v) => !Number.isFinite(v))) throw new Error('the survey has holes along the road');
  const dense = new Float64Array(line.length);
  const mean = at.map((_, k) => (h[3 * k] + h[3 * k + 1] + h[3 * k + 2]) / 3);
  for (let k = 1; k < at.length; k++) for (let i = at[k - 1]; i <= at[k]; i++) dense[i] = mean[k - 1] + ((mean[k] - mean[k - 1]) * (i - at[k - 1])) / (at[k] - at[k - 1]);
  // A bare-earth model has the stream under a bridge and the hill over a tunnel.
  const near = (p) => { const q = toXZ(p); let bi = 0, bd = Infinity; line.forEach((r, i) => { const d = Math.hypot(r.x - q.x, r.z - q.z); if (d < bd) { bd = d; bi = i; } }); return bi; };
  for (const way of chain) {
    if (!way.w.tags?.bridge && !way.w.tags?.tunnel) continue;
    const [p, q] = [near(way.g[0]), near(way.g.at(-1))].sort((x, y2) => x - y2);
    const a = Math.max(0, p - 6), b = Math.min(line.length - 1, q + 6);
    for (let i = a + 1; i < b; i++) dense[i] = dense[a] + ((dense[b] - dense[a]) * (i - a)) / (b - a);
  }
  for (let i = 0; i < line.length; i++) {
    let sum = 0, w = 0;
    for (let k = -30; k <= 30; k++) {
      const j = Math.max(0, Math.min(line.length - 1, i + k)), g = Math.exp(-(k * k) / (2 * 10 * 10));
      sum += dense[j] * g; w += g;
    }
    y[i] = sum / w;
  }
  let steep = 0, off = 0;
  for (let i = 25; i < line.length; i++) steep = Math.max(steep, (y[i] - y[i - 25]) / 25);
  for (let i = 0; i < line.length; i++) off += (y[i] - dense[i]) ** 2;
  console.log(`survey ${cfg.survey.source}: start ${y[0].toFixed(1)} m, climb foot ${y[i0].toFixed(1)} m, top ${y[i1].toFixed(1)} m, steepest 25 m ${(steep * 100).toFixed(1)} %, easing moved it ${Math.sqrt(off / line.length).toFixed(2)} m (rms)`);
  for (let i = 25, last = -1e9; i < line.length; i++) {
    const g = (y[i] - y[i - 25]) / 25;
    if ((g > 0.13 || g < -0.03) && cum[i] - last > 60) { last = cum[i]; const p = toLL(line[i].x, line[i].z); console.log(`  !! ${(g * 100).toFixed(1)} % at ${(cum[i] / 1000).toFixed(2)} km (${p.lat.toFixed(6)}, ${p.lon.toFixed(6)})`); }
  }
  const row = [];
  for (let s = s0; s < s1; s += 500) { const a = cum.findIndex((c) => c >= s), b = Math.min(i1, a + 500); row.push(`${((s - s0) / 1000).toFixed(1)}: ${y[a].toFixed(0)} m ${(((y[b] - y[a]) / (cum[b] - cum[a])) * 100).toFixed(1)}%`); }
  console.log(row.join(' | '));
}
// The loop back has no published profile: it runs evenly from the summit down to where it
// rejoins the road. It is not part of the timed climb.
if (back) {
  const d = [0];
  for (let k = 1; k < back.pts.length; k++) d.push(d[k - 1] + Math.hypot(back.pts[k].x - back.pts[k - 1].x, back.pts[k].z - back.pts[k - 1].z));
  const ya = y.at(-1), yb = y[back.join];
  back.y = d.map((v) => ya + ((yb - ya) * v) / d.at(-1));
  // Over a paved platform the loop and the road share one surface: the loop takes the terrain
  // model's shape, eased onto the road at both ends. (An even slope put it 6 m below the road
  // beside it on Hautacam.)
  if (cfg.loopVia && cfg.lidar) {
    const model = async (pts) => {
      const h = await roadHeights(cfg.lidar.source, pts.map((p) => { const g = toLL(p.x, p.z); return [g.lon, g.lat]; }), cache);
      if (h.some((v) => !Number.isFinite(v))) throw new Error('the terrain model has holes along the loop');
      return smooth(h, 12);
    };
    // The road is off the model by what its published profile asks for; the loop beside it is
    // off by the same, or the platform would have a step between the two.
    const near = line.slice(back.join);
    const off = (await model(near)).map((v, k) => y[back.join + k] - v);
    const shared = back.pts.map((p) => {
      let best = 0, bd = Infinity;
      near.forEach((q, k) => { const dd = Math.hypot(q.x - p.x, q.z - p.z); if (dd < bd) { bd = dd; best = k; } });
      return off[best];
    });
    const eased = smooth(shared, 12);
    const h = smooth((await model(back.pts)).map((v, k) => v + eased[k]), 20);
    const ra = ya - h[0], rb = yb - h.at(-1);
    back.y = h.map((v, k) => v + ra * Math.max(0, 1 - d[k] / 40) + rb * Math.max(0, 1 - (d.at(-1) - d[k]) / 40));
  } else if (cfg.lidar && !cfg.loopTurn) {
    // The survey's own shape on the way round, moved to meet the road at both ends.
    const raw = smooth([...await roadHeights(cfg.lidar.source, back.pts.map((p) => { const g = toLL(p.x, p.z); return [g.lon, g.lat]; }), cache)], 25);
    if (raw.some((v) => !Number.isFinite(v))) throw new Error('the LiDAR model has holes on the loop back');
    back.y = raw.map((v, k) => v + (ya - raw[0]) * (1 - d[k] / d.at(-1)) + ((yb - raw.at(-1)) * d[k]) / d.at(-1));
  }
  // `loopTurn` joins the road at a shallow angle, so the two are one surface for a while: there
  // the loop has the road's own height, and runs evenly down to that from the turn.
  if (cfg.loopTurn) {
    const APART = 11;
    const beside = back.pts.map((p) => {
      let best = 0, bd = Infinity;
      for (let i = Math.max(0, back.join - 40); i < line.length; i++) { const q = Math.hypot(line[i].x - p.x, line[i].z - p.z); if (q < bd) { bd = q; best = i; } }
      return { d: bd, y: y[best] };
    });
    let m = back.pts.length - 1;
    while (m > 0 && beside[m - 1].d < APART) m--;
    const h = d.map((v, k) => (k >= m ? beside[k].y : ya + ((beside[m].y - ya) * v) / d[m]));
    // Round the change of slope before the join, never the join itself.
    const r = smooth(h, 8);
    back.y = h.map((v, k) => (k >= m || k < 9 ? v : r[k]));
    console.log(`loop back: meets the road's surface ${(d.at(-1) - d[m]).toFixed(0)} m before it joins, at ${beside[m].y.toFixed(1)} m`);
  }
  let steep = 0;
  for (let k = 10; k < d.length; k++) steep = Math.max(steep, Math.abs(back.y[k] - back.y[k - 10]) / (d[k] - d[k - 10]));
  console.log(`loop back: ${ya.toFixed(0)} m to ${yb.toFixed(0)} m, ${(((ya - yb) / d.at(-1)) * 100).toFixed(1)} % down, steepest ${(steep * 100).toFixed(1)} % over 10 m`);
}

// ---------------------------------------------------------------- the loop: up, turn, back down, turn
// A balloon loop at each end, so the descent is the same road back.
function balloon(at, heading, side, radius) {
  const pts = [];
  let h = heading, x = at.x, z = at.z;
  const arc = (ang, r) => {
    const n = Math.ceil((Math.abs(ang) * r) / 1);
    for (let k = 0; k < n; k++) {
      h += ang / n / 2; x += Math.cos(h) * Math.abs(ang) * r / n; z += Math.sin(h) * Math.abs(ang) * r / n; h += ang / n / 2;
      pts.push({ x, z });
    }
  };
  const a = Math.PI / 3; // 60° closes a balloon of equal radii exactly
  arc(side * a, radius);
  arc(-side * (Math.PI + 2 * a), radius);
  arc(side * a, radius);
  return pts;
}
const headingAt = (i, back) => Math.atan2(line[i].z - line[i - back].z, line[i].x - line[i - back].x);
const topEnd = cfg.balloonAtEnd || back ? line.length - 1 : Math.min(line.length - 1, i1 + 40);
const topLoop = back ? null : balloon(line[topEnd], headingAt(topEnd, 8), 1, 16);
const botLoop = balloon(line[0], headingAt(8, 8) + Math.PI, 1, 16);
const err = (lp, at) => Math.hypot(lp.at(-1).x - at.x, lp.at(-1).z - at.z).toFixed(2);
console.log(`balloon closure error: top ${back ? 'real loop' : err(topLoop, line[topEnd])} m, bottom ${err(botLoop, line[0])} m`);

// `ringsDown`: a roundabout ridden the way the traffic runs. The way up takes its short side (the
// mapped ways); the way down leaves it, goes round the ring and comes back to it. Its heights are
// the survey's, off by what the road beside it is off, so the ring is one surface.
const detours = [];
for (const q of cfg.ringsDown ?? []) {
  const nearest = (at) => { const p = toXZ(at); let bi = 0, bd = Infinity; line.forEach((r, i) => { const d = Math.hypot(r.x - p.x, r.z - p.z); if (d < bd) { bd = d; bi = i; } }); if (bd > 6) throw new Error(`${q.name}: ${bd.toFixed(0)} m off the road`); return bi; };
  const a = nearest(q.from), b = nearest(q.to), c = toXZ(q.at);
  if (!(a > b)) throw new Error(`${q.name}: \`from\` is above \`to\``);
  const ring = [];
  for (let deg = q.enter; deg > q.leave; deg -= 9) ring.push(deg);
  const on = [...ring, q.leave].map((deg) => ({ x: c.x + Math.cos(rad(deg)) * q.r, z: c.z + Math.sin(rad(deg)) * q.r }));
  let pts = spline([line[a + 8], line[a], ...on, ...(q.out ?? []).map(toXZ), line[b], line[b - 8]]);
  pts = resample([...pts, line[b]], 1).slice(1);
  const heights = async (list) => { const h = await roadHeights(cfg.lidar.source, list.map((p) => { const g = toLL(p.x, p.z); return [g.lon, g.lat]; }), cache); if (h.some((v) => !Number.isFinite(v))) throw new Error(`${q.name}: no survey`); return [...h]; };
  const by = line.slice(b, a + 1);
  const off = (await heights(by)).reduce((s, v, k) => s + y[b + k] - v, 0) / by.length;
  const h = smooth(await heights(pts), 8).map((v) => v + off);
  const ra = y[a] - h[0], rb = y[b] - h.at(-1), n = h.length - 1;
  const yy = h.map((v, k) => v + ra * Math.max(0, 1 - k / 25) + rb * Math.max(0, 1 - (n - k) / 25));
  let steep = 0;
  for (let k = 5; k <= n; k++) steep = Math.max(steep, Math.abs(yy[k] - yy[k - 5]) / 5);
  detours.push({ a, b, pts, y: yy });
  console.log(`way down round ${q.name}: ${pts.length} m instead of ${a - b}, off the survey ${off.toFixed(1)} m, ends ${ra.toFixed(2)} / ${rb.toFixed(2)} m, steepest ${(steep * 100).toFixed(1)} %`);
}
/** The way back down the same line from index `from`, round the roundabouts on it. */
const pushDown = (from) => {
  for (let i = from; i >= 1; i--) {
    push(line[i], y[i], 2);
    const d = detours.find((q) => q.a === i);
    if (!d) continue;
    d.pts.slice(0, -1).forEach((p, k) => push(p, d.y[k], 2));
    i = d.b + 1;
  }
};

const loop = [];
const push = (p, yy, sec) => loop.push({ x: p.x, z: p.z, y: yy, sec });
for (let i = 0; i <= topEnd; i++) push(line[i], y[i], i < i0 ? 0 : i <= i1 || cfg.tailInClimb ? 1 : 2);
if (back) {
  // Round the real loop to where it rejoins the road, then down the same road.
  for (let k = 1; k < back.pts.length - 1; k++) push(back.pts[k], back.y[k], 2);
  pushDown(back.join);
} else {
  for (const p of topLoop) push(p, y[topEnd], 2);
  pushDown(topEnd - 1);
}
for (const p of botLoop.slice(0, -1)) push(p, y[0], 2);

// Every 4 m on straights, every metre or so in bends (no more than 4° between points).
const out5 = [];
/** Where the way up ends and the loop at the top begins (index into the track's points). */
let turnAt = 0;
let acc = 0;
let lastH = null;
for (let i = 0; i < loop.length; i++) {
  if (i > 0) acc += Math.hypot(loop[i].x - loop[i - 1].x, loop[i].z - loop[i - 1].z);
  const prevOut = out5.at(-1);
  let turn = 0;
  if (prevOut && i + 1 < loop.length) {
    const h = Math.atan2(loop[i + 1].z - loop[i].z, loop[i + 1].x - loop[i].x);
    if (lastH !== null) { turn = h - lastH; while (turn > Math.PI) turn -= 2 * Math.PI; while (turn < -Math.PI) turn += 2 * Math.PI; }
  }
  if (i === topEnd) turnAt = out5.length;
  if (i === 0 || acc >= 4 || Math.abs(turn) > (4 * Math.PI) / 180 || loop[i].sec !== loop[i - 1].sec || i === loop.length - 1) {
    out5.push(loop[i]);
    acc = 0;
    if (i + 1 < loop.length) lastH = Math.atan2(loop[i + 1].z - loop[i].z, loop[i + 1].x - loop[i].x);
  }
}
console.log(`loop ${out5.length} points, ${(loop.length / 1000).toFixed(1)} km`);

// Bends: where the line turns over 120° within 110 m.
let pins = 0;
{
  const head = [];
  for (let i = i0; i + 2 < line.length && i < i1; i += 2) head.push(Math.atan2(line[i + 2].z - line[i].z, line[i + 2].x - line[i].x));
  let k = 0;
  const unwrap = [head[0]];
  for (let j = 1; j < head.length; j++) { let d = head[j] - head[j - 1]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; unwrap.push(unwrap[j - 1] + d); }
  while (k < unwrap.length - 55) {
    if (Math.abs(unwrap[k + 55] - unwrap[k]) > (120 * Math.PI) / 180) { pins++; k += 55; } else k++;
  }
}
console.log(`hairpins found on the climb: ${pins} (published ${climb.hairpins})`);

// ---------------------------------------------------------------- height grids, pulled onto the road
/**
 * Fills the cells the first survey has no data for (past a regional border) from a second model.
 * The two differ by a few metres, so near the seam the second is moved onto the first by the
 * difference found along the edge, fading out over SEAM metres: no step in the ground.
 */
async function fillFrom(source, own, g) {
  const SEAM = 400, B = 100;
  const edge = [], holes = [];
  for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) {
    const k = j * g.w + i;
    if (!own[k]) { holes.push(k); continue; }
    if ((i > 0 && !own[k - 1]) || (i < g.w - 1 && !own[k + 1]) || (j > 0 && !own[k - g.w]) || (j < g.h - 1 && !own[k + g.w])) edge.push(k);
  }
  const heights = (list) => roadHeights(source, list.map((k) => { const p = toLL(g.x0 + (k % g.w) * g.cell, g.z0 + Math.floor(k / g.w) * g.cell); return [p.lon, p.lat]; }), cache);
  const ze = await heights(edge), zh = await heights(holes);
  const hash = new Map();
  edge.forEach((k, n) => {
    if (!Number.isFinite(ze[n])) return;
    const x = (k % g.w) * g.cell, z = Math.floor(k / g.w) * g.cell, at = `${Math.floor(x / B)},${Math.floor(z / B)}`;
    if (!hash.has(at)) hash.set(at, []);
    hash.get(at).push({ x, z, r: g.data[k] - ze[n] });
  });
  let filled = 0, off = 0;
  for (const list of hash.values()) for (const e of list) off += e.r * e.r;
  holes.forEach((k, n) => {
    if (!Number.isFinite(zh[n])) return;
    const x = (k % g.w) * g.cell, z = Math.floor(k / g.w) * g.cell, cx = Math.floor(x / B), cz = Math.floor(z / B);
    let ws = 0, rs = 0, d2min = Infinity;
    for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) for (const e of hash.get(`${cx + a},${cz + b}`) ?? []) {
      const d2 = (e.x - x) ** 2 + (e.z - z) ** 2, wgt = 1 / (d2 + 25);
      ws += wgt; rs += wgt * e.r; d2min = Math.min(d2min, d2);
    }
    const t = Math.min(1, Math.sqrt(d2min) / SEAM);
    g.data[k] = zh[n] + (ws ? (rs / ws) * (1 - t * t * (3 - 2 * t)) : 0);
    filled++;
  });
  console.log(`grid ${g.cell} m: ${((filled / (g.w * g.h)) * 100).toFixed(1)} % from ${source}, ${Math.sqrt(off / edge.length).toFixed(1)} m (rms) off along the seam before blending`);
}
async function grid(dem, km, cell, lidar) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of line) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  const m = km * 1000;
  const x0 = Math.floor((minX - m) / cell) * cell, z0 = Math.floor((minZ - m) / cell) * cell;
  const w = Math.ceil((maxX + m - x0) / cell) + 1, h = Math.ceil((maxZ + m - z0) / cell) + 1;
  const data = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) data[j * w + i] = demAtXZ(x0 + i * cell, z0 + j * cell, dem);
  if (lidar) {
    // The national model where it answers; the 30 m tiles fill any gap.
    let got = 0;
    const own = Array.isArray(lidar) ? new Uint8Array(w * h) : null;
    for (let j = 0; j < h; j++) {
      const pts = [];
      for (let i = 0; i < w; i++) { const p = toLL(x0 + i * cell, z0 + j * cell); pts.push([p.lon, p.lat]); }
      const z = await roadHeights(Array.isArray(lidar) ? lidar[0] : lidar, pts, cache);
      for (let i = 0; i < w; i++) if (Number.isFinite(z[i])) { data[j * w + i] = z[i]; got++; if (own) own[j * w + i] = 1; }
    }
    console.log(`grid ${cell} m: ${((got / (w * h)) * 100).toFixed(1)} % from ${Array.isArray(lidar) ? lidar[0] : lidar}`);
    if (own) await fillFrom(lidar[1], own, { x0, z0, cell, w, h, data });
    // Cells the survey has wrong (`fine.mend`, [x, z] in metres): the mean of the good cells round each.
    const bad = new Set((cfg.fine?.mend ?? []).map(([x, z]) => Math.round((z - z0) / cell) * w + Math.round((x - x0) / cell)));
    for (const k of bad) {
      const round = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1].map((d) => k + d).filter((q) => !bad.has(q));
      data[k] = round.reduce((a, q) => a + data[q], 0) / round.length;
    }
  }
  return { x0, z0, cell, w, h, data };
}
const fine = await grid(demFine, cfg.fine?.km ?? FINE_KM, cfg.fine?.cell ?? 25, cfg.fine?.lidar);
const coarse = await grid(demCoarse, COARSE_KM, 100);
// Near the road, move the terrain onto the road's elevation (the DEM is 30 m data
// and can't hold a road bench). Fades out by 600 m.
{
  const samples = [];
  const onGrid = (x, z) => {
    const fx = Math.max(0, Math.min(fine.w - 1.001, (x - fine.x0) / fine.cell)), fz = Math.max(0, Math.min(fine.h - 1.001, (z - fine.z0) / fine.cell));
    const i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, v = fine.data, k = j * fine.w + i;
    return (v[k] * (1 - a) + v[k + 1] * a) * (1 - b) + (v[k + fine.w] * (1 - a) + v[k + fine.w + 1] * a) * b;
  };
  const under = cfg.fine?.lidar ? line.map((p) => onGrid(p.x, p.z)) : demRoad;
  // `realHill`: the survey has the hill over a tunnel and the bed under a bridge; both stay as they are.
  const own = (i) => cfg.fine?.realHill && spans.some(([a, b]) => i > a + 14 && i < b - 14);
  for (let i = 0; i < line.length; i += 8) if (!own(i)) samples.push({ x: line[i].x, z: line[i].z, r: y[i] - under[i] });
  for (let k = 0; back && k < back.pts.length; k += 8) samples.push({ x: back.pts[k].x, z: back.pts[k].z, r: back.y[k] - (cfg.fine?.lidar ? onGrid(back.pts[k].x, back.pts[k].z) : demAtXZ(back.pts[k].x, back.pts[k].z)) });
  const H = 100;
  const hash = new Map();
  for (const s of samples) { const k = `${Math.floor(s.x / H)},${Math.floor(s.z / H)}`; if (!hash.has(k)) hash.set(k, []); hash.get(k).push(s); }
  for (const g of [fine, coarse]) {
    for (let j = 0; j < g.h; j++) {
      for (let i = 0; i < g.w; i++) {
        const x = g.x0 + i * g.cell, z = g.z0 + j * g.cell;
        const cx = Math.floor(x / H), cz = Math.floor(z / H);
        let ws = 0, rs = 0, dmin = Infinity;
        for (let a = -6; a <= 6; a++) for (let b = -6; b <= 6; b++) {
          for (const s of hash.get(`${cx + a},${cz + b}`) ?? []) {
            const d2 = (s.x - x) ** 2 + (s.z - z) ** 2;
            dmin = Math.min(dmin, d2);
            const wgt = Math.exp(-d2 / (2 * 90 * 90));
            ws += wgt; rs += wgt * s.r;
          }
        }
        if (ws < 1e-9) continue;
        const d = Math.sqrt(dmin);
        const fade = d < 150 ? 1 : d > 600 ? 0 : 1 - ((d - 150) / 450) ** 2 * (3 - 2 * ((d - 150) / 450));
        g.data[j * g.w + i] += (rs / ws) * fade;
      }
    }
    // A gallery's roof is not ground: the cells on it go down to the road.
    if (cfg.fine?.realHill) for (const [a, b] of roofs) for (let k = a; k <= b; k += 2) {
      const R = 8, p = line[k];
      for (let j = Math.ceil((p.z - R - g.z0) / g.cell); j <= (p.z + R - g.z0) / g.cell; j++) for (let i = Math.ceil((p.x - R - g.x0) / g.cell); i <= (p.x + R - g.x0) / g.cell; i++) {
        if (Math.hypot(g.x0 + i * g.cell - p.x, g.z0 + j * g.cell - p.z) <= R) g.data[j * g.w + i] = Math.min(g.data[j * g.w + i], y[k]);
      }
    }
  }
}
// `lakeGround`: round the named lakes the near ground is a survey's own, `reach` metres past the
// outline, blended into the 30 m tiles over `fade` metres more. After the pull: the survey already
// meets a road that has its heights (`runIn`).
if (cfg.lakeGround) {
  const { source, lakes: names, reach, fade } = cfg.lakeGround;
  for (const lake of JSON.parse(fs.readFileSync(path.join(ROOT, cfg.places), 'utf8')).lakes.filter((l) => names.includes(l.name))) {
    const ring = projectRing(lake.ring), cells = [];
    for (let k = 0; k < fine.data.length; k++) {
      const x = fine.x0 + (k % fine.w) * fine.cell, z = fine.z0 + Math.floor(k / fine.w) * fine.cell;
      const d = insideRing(x, z, ring) ? 0 : ringDistance(x, z, ring);
      if (d < reach + fade) cells.push({ k, x, z, t: Math.max(0, d - reach) / fade });
    }
    const h = await roadHeights(source, cells.map(({ x, z }) => { const p = toLL(x, z); return [p.lon, p.lat]; }), cache);
    let most = 0;
    cells.forEach(({ k, t }, i) => {
      if (!Number.isFinite(h[i])) return;
      if (t === 0) most = Math.max(most, Math.abs(h[i] - fine.data[k]));
      fine.data[k] += (h[i] - fine.data[k]) * (1 - t * t * (3 - 2 * t));
    });
    console.log(`ground round ${lake.name} from ${source}: ${cells.length} cells, the tiles were up to ${most.toFixed(1)} m off`);
  }
}
const toU16 = (g) => Uint16Array.from(g.data, (v) => Math.max(0, Math.min(65535, Math.round(v * 10))));
const f16 = toU16(fine), c16 = toU16(coarse);
const bin = Buffer.concat([Buffer.from(f16.buffer), Buffer.from(c16.buffer)]);
fs.mkdirSync(path.join(ROOT, 'src/assets/terrain'), { recursive: true });
fs.writeFileSync(path.join(ROOT, `src/assets/terrain/${cfg.id}.bin`), bin);

// ---------------------------------------------------------------- town length and mapped places
if (cfg.townEnd) {
  const sp = toXZ(cfg.townEnd);
  let bestS = Infinity;
  let at = 0;
  line.forEach((p, i) => {
    const d = Math.hypot(p.x - sp.x, p.z - sp.z);
    if (d < bestS) {
      bestS = d;
      at = cum[i];
    }
  });
  if (bestS > 40) throw new Error(`town end is ${bestS.toFixed(0)} m off the road`);
  cfg.towns[0].fromM = 0;
  cfg.towns[0].toM = Math.round(at);
  console.log(`town ${cfg.towns[0].name} 0–${cfg.towns[0].toM} m (marker ${bestS.toFixed(0)} m off the line)`);
}

function projectRing(latlon) {
  const x = [];
  const z = [];
  for (const [lat, lon] of latlon) {
    const p = toXZ({ lat, lon });
    x.push(p.x);
    z.push(p.z);
  }
  if (x.length > 3 && Math.hypot(x[0] - x.at(-1), z[0] - z.at(-1)) < 0.05) {
    x.pop();
    z.pop();
  }
  return {
    x: x.map((v) => Math.round(v * 10) / 10),
    z: z.map((v) => Math.round(v * 10) / 10),
  };
}
function insideRing(px, pz, ring) {
  let inside = false;
  const xs = ring.x;
  const zs = ring.z;
  for (let i = 0, j = xs.length - 1; i < xs.length; j = i++) {
    if ((zs[i] > pz) !== (zs[j] > pz) && px < ((xs[j] - xs[i]) * (pz - zs[i])) / (zs[j] - zs[i] || 1e-9) + xs[i]) inside = !inside;
  }
  return inside;
}
function ringDistance(px, pz, ring) {
  let best = Infinity;
  const xs = ring.x;
  const zs = ring.z;
  for (let i = 0, j = xs.length - 1; i < xs.length; j = i++) {
    const dx = xs[i] - xs[j];
    const dz = zs[i] - zs[j];
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((px - xs[j]) * dx + (pz - zs[j]) * dz) / l2));
    best = Math.min(best, Math.hypot(px - (xs[j] + dx * t), pz - (zs[j] + dz * t)));
  }
  return best;
}
let places = undefined;
if (cfg.places) {
  const src = JSON.parse(fs.readFileSync(path.join(ROOT, cfg.places), 'utf8'));
  const lakes = [];
  for (const lake of src.lakes ?? []) {
    const ring = projectRing(lake.ring);
    const near = [];
    let shore = Infinity;
    for (let i = 0; i < line.length; i += 3) {
      const d = ringDistance(line[i].x, line[i].z, ring);
      shore = Math.min(shore, d);
      if (d < 40) near.push(y[i]);
    }
    if (lake.offRoad) {
      // Not beside the road: the water sits on the terrain grid. Over a lake the
      // elevation data is the flat water surface, so a low percentile of the grid
      // inside the outline is the surface, a little under the shore.
      const hs = [];
      const bx0 = Math.min(...ring.x), bx1 = Math.max(...ring.x), bz0 = Math.min(...ring.z), bz1 = Math.max(...ring.z);
      for (let gz = Math.ceil((bz0 - fine.z0) / fine.cell); fine.z0 + gz * fine.cell <= bz1; gz++) {
        for (let gx = Math.ceil((bx0 - fine.x0) / fine.cell); fine.x0 + gx * fine.cell <= bx1; gx++) {
          const x = fine.x0 + gx * fine.cell, z = fine.z0 + gz * fine.cell;
          if (gx < 0 || gz < 0 || gx >= fine.w || gz >= fine.h || !insideRing(x, z, ring)) continue;
          hs.push(fine.data[gz * fine.w + gx]);
        }
      }
      if (hs.length < 3) throw new Error(`${lake.name}: too few terrain cells inside the outline`);
      hs.sort((a, b) => a - b);
      const level = Math.round((hs[Math.floor(hs.length * 0.25)] - 0.3) * 10) / 10;
      console.log(`lake ${lake.name}: ${shore.toFixed(0)} m from the road, water ${level.toFixed(1)} m on the terrain (OSM ele ${lake.ele ?? '?'}, ${hs.length} cells)`);
      lakes.push({ name: lake.name, level, ...ring });
      continue;
    }
    if (!near.length) throw new Error(`${lake.name} is not beside the road`);
    near.sort((a, b) => a - b);
    // The road beside a lake need not be level here: never over the lowest of it, or over the shore.
    const level = Math.min(Math.round((near[Math.floor(near.length / 2)] - 0.8) * 10) / 10, highestLevel(ring, line.map((p) => p.x), line.map((p) => p.z), y, fine));
    console.log(`lake ${lake.name}: shore ${shore.toFixed(1)} m from the road centre, water ${level.toFixed(1)} m`);
    lakes.push({ name: lake.name, level, ...ring });
  }
  const lots = [];
  for (const lot of src.lots) {
    let ring = projectRing(lot.ring);
    // A lot is paved level with the road. One that runs far up or down a hillside is only kept
    // this near the road (`lotReach`), or its far end stands as a cliff (Puerto de Navacerrada).
    if (cfg.lotReach != null) {
      const x = [], z = [];
      ring.x.forEach((ax, k) => {
        const m = (k + 1) % ring.x.length;
        const n = Math.max(1, Math.ceil(Math.hypot(ring.x[m] - ax, ring.z[m] - ring.z[k]) / 5));
        for (let s = 0; s < n; s++) {
          const px = ax + ((ring.x[m] - ax) * s) / n, pz = ring.z[k] + ((ring.z[m] - ring.z[k]) * s) / n;
          if (line.some((q, i) => i % 4 === 0 && Math.hypot(q.x - px, q.z - pz) < cfg.lotReach)) { x.push(Math.round(px * 10) / 10); z.push(Math.round(pz * 10) / 10); }
        }
      });
      // Points added only to find the cut: keep the corners.
      const keep = x.map((_, k) => { const a = (k + x.length - 1) % x.length, b = (k + 1) % x.length; return Math.abs((x[b] - x[a]) * (z[k] - z[a]) - (z[b] - z[a]) * (x[k] - x[a])) > 0.3 * Math.hypot(x[b] - x[a], z[b] - z[a]); });
      if (x.length) ring = { x: x.filter((_, k) => keep[k]), z: z.filter((_, k) => keep[k]) };
    }
    let shore = Infinity;
    for (let i = 0; i < line.length; i += 2) shore = Math.min(shore, ringDistance(line[i].x, line[i].z, ring));
    for (let k = 0; back && k < back.pts.length; k += 2) shore = Math.min(shore, ringDistance(back.pts[k].x, back.pts[k].z, ring));
    // A lot is paved level with the road beside it, so with `lotMaxDistance` only lots that touch the road are kept.
    if (cfg.lotMaxDistance != null && shore > cfg.lotMaxDistance) {
      console.log(`lot ${lot.name}: road ${shore.toFixed(1)} m, too far, left out`);
      continue;
    }
    // A lot between two levels of road (inside a loop or a hairpin) is paved at one of them and
    // tears the ground at the other: with `lotMaxSpread` it is left out.
    if (cfg.noLotAtSummit != null) {
      const top = toXZ(cfg.summit);
      if (ringDistance(top.x, top.z, ring) < cfg.noLotAtSummit) {
        console.log(`lot ${lot.name}: at the summit, left out`);
        continue;
      }
    }
    if (cfg.lotMaxSpread != null) {
      const near = [];
      for (let i = 0; i < line.length; i += 2) if (ringDistance(line[i].x, line[i].z, ring) < 20) near.push(y[i]);
      const spread = near.length ? Math.max(...near) - Math.min(...near) : 0;
      if (spread > cfg.lotMaxSpread) {
        console.log(`lot ${lot.name}: between road levels ${spread.toFixed(0)} m apart, left out`);
        continue;
      }
    }
    let beside = null;
    if (cfg.lotOneLevel != null) {
      const bx0 = Math.min(...ring.x), bx1 = Math.max(...ring.x), bz0 = Math.min(...ring.z), bz1 = Math.max(...ring.z);
      let lo = Infinity, hi = -Infinity;
      for (let x = bx0; x <= bx1; x += 3) for (let z = bz0; z <= bz1; z += 3) {
        if (!insideRing(x, z, ring)) continue;
        let bd = Infinity, by = 0;
        for (let i = 0; i < line.length; i += 2) { const d = Math.hypot(line[i].x - x, line[i].z - z); if (d < bd) { bd = d; by = y[i]; } }
        lo = Math.min(lo, by); hi = Math.max(hi, by);
      }
      if (lo <= hi) beside = Math.round((lo + hi) * 5) / 10;
      if (hi - lo > cfg.lotOneLevel) {
        console.log(`lot ${lot.name}: beside road levels ${(hi - lo).toFixed(0)} m apart, left out`);
        continue;
      }
    }
    if (lot.viewpoint) {
      const p = toXZ(lot.viewpoint);
      const d = ringDistance(p.x, p.z, ring);
      const inside = insideRing(p.x, p.z, ring);
      if (!inside && d > 8) throw new Error(`${lot.name} viewpoint is ${d.toFixed(1)} m from its parking lot`);
      console.log(`lot ${lot.name}: viewpoint ${inside ? 'inside' : d.toFixed(1) + ' m from'} the lot, road ${shore.toFixed(1)} m`);
    } else console.log(`lot ${lot.name}: road ${shore.toFixed(1)} m`);
    if (lot.hut) {
      const p = toXZ(lot.hut);
      const d = ringDistance(p.x, p.z, ring);
      if (d > 100) throw new Error(`${lot.name} is ${d.toFixed(0)} m from the hut`);
    }
    lots.push({ name: lot.name, ...ring, ...(lot.paved ? { paved: true } : {}), ...(beside != null ? { beside } : {}) });
  }
  places = { lakes, lots };
  // Mapped rivers and streams near the road, a point every 20 m, the water on the ground
  // and never running uphill. Only the stretches within 200 m of the road are kept.
  const rivers = [];
  for (const r of src.rivers ?? []) {
    let pts = resample(r.line.map(([lat, lon]) => toXZ({ lat, lon })), 20);
    const ground = (p) => demAtXZ(p.x, p.z);
    if (ground(pts[0]) < ground(pts.at(-1))) pts = pts.reverse();
    const near = pts.map((p) => line.some((q, i) => i % 10 === 0 && Math.hypot(q.x - p.x, q.z - p.z) < 200));
    let run = [];
    const flush = () => {
      // A stream falling faster than 1 in 4 is a wooded gully from the road: drawn, it stood as a
      // blue wall like a waterfall (Gamoniteiro km 5.7, Domen's brother, 2026-12-22).
      const steep = run.length > 2 && Math.abs(ground(run[0]) - ground(run.at(-1))) > (run.length - 1) * 20 * 0.25;
      if (run.length > 2 && !steep) {
        let level = Infinity;
        const w = r.kind === 'river' ? 11 : 2.5;
        rivers.push({ x: [], z: [], y: [], w: [] });
        for (const p of run) {
          level = Math.min(level, ground(p) - 0.4);
          let bi = 0, bd = Infinity;
          for (let i = 0; i < line.length; i += 4) { const d = Math.hypot(line[i].x - p.x, line[i].z - p.z); if (d < bd) { bd = d; bi = i; } }
          const yw = bd < 40 ? Math.min(level, y[bi] - 1) : level;
          const last = rivers.at(-1);
          last.x.push(Math.round(p.x * 10) / 10); last.z.push(Math.round(p.z * 10) / 10);
          last.y.push(Math.round(yw * 10) / 10); last.w.push(w);
          level = Math.min(level, yw);
        }
        console.log(`water ${r.name || r.kind}: ${(run.length * 20 / 1000).toFixed(2)} km, ${rivers.at(-1).y[0]} to ${rivers.at(-1).y.at(-1)} m`);
      }
      run = [];
    };
    pts.forEach((p, i) => (near[i] ? run.push(p) : flush()));
    flush();
  }
  if (rivers.length) places.rivers = rivers;
  if (src.masts) places.masts = src.masts.map((m) => { const p = toXZ(m); return { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10 }; });
}

// Houses placed by hand, where the player wants them and the map has none.
if (cfg.houses) {
  places ??= { lakes: [], lots: [] };
  places.houses = cfg.houses.map(([s, side]) => ({ s, side }));
}

if (cfg.streams) {
  const src = JSON.parse(fs.readFileSync(path.join(ROOT, cfg.streams), 'utf8'));
  if (!places) places = { lakes: [], lots: [] };
  // Under the ground (a culvert): no water, a stone mouth at each end, opening away from it.
  const culverts = src.elements.filter((e) => e.tags?.tunnel === 'culvert');
  if (culverts.length) {
    const r1 = (v) => Math.round(v * 10) / 10;
    places.culverts = culverts.flatMap((e) => {
      const p = e.geometry.map(toXZ);
      return [[p[0], p[1]], [p.at(-1), p.at(-2)]].map(([a, b]) => ({ x: r1(a.x), z: r1(a.z), yaw: Math.round(Math.atan2(a.x - b.x, a.z - b.z) * 1000) / 1000, w: Number(e.tags.width) || 4 }));
    });
  }
  // `noStreams`: no water within `reach` metres of these stretches of the road (metres of the ride).
  let run = 0;
  const along = line.map((p, i) => (run += i ? Math.hypot(p.x - line[i - 1].x, p.z - line[i - 1].z) : 0));
  const onStretch = (list, p) => {
    if (!list) return undefined;
    let d = Infinity, s = 0;
    for (let i = 0; i < line.length; i++) { const q = Math.hypot(line[i].x - p.x, line[i].z - p.z); if (q < d) { d = q; s = along[i]; } }
    return list.find((q) => s >= q.from && s <= q.to && d <= q.reach);
  };
  const dry = (p) => !!onStretch(cfg.noStreams, p);
  // `streamBanks`: there the water follows a bank laid at `slope` down to the verge.
  const bank = (p) => onStretch(cfg.streamBanks, p)?.slope ?? 0;
  // `streamVia`: between two of a stream's points it goes by these places beside the road instead.
  const beside = ([m, lat]) => {
    const i = Math.max(1, along.findIndex((s) => s >= m)), a = line[i - 1], b = line[i], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: b.x - ((b.z - a.z) / l) * lat, z: b.z + ((b.x - a.x) / l) * lat };
  };
  for (const v of cfg.streamVia ?? []) {
    const e = src.elements.find((q) => q.id === v.osm);
    e.geometry = [...e.geometry.slice(0, v.from + 1), ...v.via.map(beside), ...e.geometry.slice(v.to)];
  }
  places.rivers = buildRivers(src.elements.filter((e) => !culverts.includes(e)), { toXZ: (q) => ('x' in q ? q : toXZ(q)), grid: fine, reach: cfg.streamReach, streamWidth: cfg.streamWidth, lakes: places.lakes, road: line.map((p, i) => ({ x: p.x, z: p.z, y: y[i] })).filter((_, i) => i % 4 === 0), dry, bank });
  console.log(`rivers: ${places.rivers.length} stretches, ${places.rivers.reduce((a, r) => a + r.x.length, 0)} points`);
}

// `banks`: steep ground beside the road that the terrain grid is too coarse to show, as a line
// along the road (kilometres of the ride), the side it rises on and how high.
if (cfg.banks) {
  if (!places) places = { lakes: [], lots: [] };
  places.banks = cfg.banks.map((b) => {
    const at = [];
    for (let i = 0, next = b.fromKm * 1000; i < line.length; i++) {
      if (cum[i] < next || cum[i] > b.toKm * 1000) continue;
      at.push(i);
      next = cum[i] + 8;
    }
    const r1 = (v) => Math.round(v * 10) / 10;
    return { x: at.map((i) => r1(line[i].x)), z: at.map((i) => r1(line[i].z)), y: at.map((i) => r1(y[i])), side: b.side === 'left' ? 1 : -1, height: b.height };
  });
}

// `huts`: the buildings beside the road at their real outlines (land registry first, then
// OpenStreetMap's), each as the smallest rectangle round it: centre, length, width, turn.
// Dwellings (the registry's use) are houses, the rest stone cabins and barns.
if (cfg.huts) {
  if (!places) places = { lakes: [], lots: [] };
  const huts = [];
  for (const file of cfg.huts.files) for (const b of JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8')).buildings) {
    const p = b.outline.map(([lat, lon]) => toXZ({ lat, lon }));
    let box = null;
    for (let i = 1; i < p.length; i++) {
      const len = Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z);
      if (len < 1) continue;
      const ux = (p[i].x - p[i - 1].x) / len, uz = (p[i].z - p[i - 1].z) / len;
      const a = p.map((q) => q.x * ux + q.z * uz), c = p.map((q) => -q.x * uz + q.z * ux);
      const a0 = Math.min(...a), a1 = Math.max(...a), c0 = Math.min(...c), c1 = Math.max(...c);
      if (box && (a1 - a0) * (c1 - c0) >= box.area) continue;
      const am = (a0 + a1) / 2, cm = (c0 + c1) / 2, long = a1 - a0 >= c1 - c0;
      box = { area: (a1 - a0) * (c1 - c0), x: am * ux - cm * uz, z: am * uz + cm * ux, l: long ? a1 - a0 : c1 - c0, w: long ? c1 - c0 : a1 - a0, yaw: long ? Math.atan2(-uz, ux) : Math.atan2(-ux, -uz) };
    }
    if (!box || box.w < 3 || box.l < 4 || box.l > 30) continue;
    let bi = 0, bd = Infinity;
    for (let i = 0; i < line.length; i++) { const q = Math.hypot(line[i].x - box.x, line[i].z - box.z); if (q < bd) { bd = q; bi = i; } }
    if (bd > cfg.huts.reach) continue;
    // The same building on both maps; a terrace's houses stand wall to wall and all stay.
    if (huts.some((q) => Math.hypot(q.x - box.x, q.z - box.z) < Math.min(q.w, box.w) * 0.7)) continue;
    const r1 = (v) => Math.round(v * 10) / 10;
    huts.push({ x: r1(box.x), z: r1(box.z), l: r1(box.l), w: r1(box.w), yaw: Math.round(box.yaw * 1000) / 1000, ...(b.condition === 'ruin' || b.kind === 'ruins' ? { ruin: true } : /residential|publicServices|retail/.test(b.use ?? '') ? { house: true } : {}) });
  }
  places.huts = huts;
  console.log(`huts: ${huts.length}, ${huts.filter((q) => q.house).length} houses, ${huts.filter((q) => q.ruin).length} ruins`);
}

// `chalets`: whole towns with each house at its outline and height, an L or a stepped block as
// several wings (outlines.mjs). Sheds and churches are left out.
if (cfg.chalets) {
  if (!places) places = { lakes: [], lots: [] };
  const { buildings } = JSON.parse(fs.readFileSync(path.join(ROOT, cfg.chalets.file), 'utf8'));
  const { hotels } = JSON.parse(fs.readFileSync(path.join(ROOT, cfg.chalets.hotels), 'utf8'));
  const spots = hotels.map((q) => toXZ(q));
  const r1 = (v) => Math.round(v * 10) / 10;
  const taken = new Set();
  places.chalets = cfg.chalets.towns.map((t) => {
    const houses = [];
    for (const b of buildings) {
      if (taken.has(b.id) || b.light || b.use === 'Religieux') continue;
      if (t.dwellings && b.use !== 'Résidentiel') continue;
      const p = b.outline.slice(0, -1).map(([lat, lon]) => toXZ({ lat, lon }));
      const c = centre(p);
      let bd = Infinity, bi = 0;
      for (let i = 0; i < line.length; i++) { const q = Math.hypot(line[i].x - c.x, line[i].z - c.z); if (q < bd) { bd = q; bi = i; } }
      if (cum[bi] < t.fromM || cum[bi] > t.toM || bd > t.reach || bd < t.keep) continue;
      // Far from the road only what shows: no garages.
      if (areaOf(p) < (bd > 180 ? Math.max(70, t.minArea) : t.minArea)) continue;
      const parts = wings(p);
      if (!parts.length) continue;
      taken.add(b.id);
      houses.push({ id: b.id, p, area: areaOf(p), s: cum[bi], out: { h: r1(b.h ?? (b.floors ?? 2) * 3), parts: parts.map((q) => [r1(q.x), r1(q.z), r1(q.l), r1(q.w), Math.round(q.yaw * 1000) / 1000]) } });
    }
    // A hotel is the biggest building within 12 m of where the map has it.
    for (const q of spots) {
      const near = houses.filter((g) => distanceTo(g.p, q) < 12).sort((g, k) => k.area - g.area);
      if (near.length) near[0].out.hotel = true;
    }
    houses.sort((g, k) => g.s - k.s || (g.id < k.id ? -1 : 1));
    console.log(`chalets ${t.name}: ${houses.length} houses, ${houses.reduce((n, g) => n + g.out.parts.length, 0)} wings, ${houses.filter((g) => g.out.hotel).length} hotels`);
    return { town: t.name, ...(t.style ? { style: t.style } : {}), houses: houses.map((g) => g.out) };
  });
}

// `cow`: the Pasiega cow statue and the fence round it (OpenStreetMap node and way).
if (cfg.cow) {
  if (!places) places = { lakes: [], lots: [] };
  const els = JSON.parse(fs.readFileSync(path.join(ROOT, cfg.cow), 'utf8')).elements;
  const r1 = (v) => Math.round(v * 10) / 10;
  const p = toXZ(els.find((e) => e.type === 'node'));
  places.cow = { x: r1(p.x), z: r1(p.z), fence: els.find((e) => e.type === 'way').geometry.map(toXZ).map((q) => [r1(q.x), r1(q.z)]) };
}

// Numbered hairpin signs at their mapped places. A number missing between two mapped signs
// stands on the sharpest bend of the road between them.
let hairpinSigns;
if (cfg.hairpinBoards) {
  const { boards } = JSON.parse(fs.readFileSync(path.join(ROOT, cfg.hairpinBoards), 'utf8'));
  const at = new Map();
  for (const b of boards) {
    const p = toXZ(b);
    let bestD = Infinity, bi = 0;
    line.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bestD) { bestD = d; bi = i; } });
    if (bestD > 25) throw new Error(`hairpin sign ${b.number} is ${bestD.toFixed(0)} m off the road`);
    at.set(b.number, bi);
  }
  const top = Math.max(...at.keys());
  for (let n = 1; n <= top; n++) {
    if (at.has(n)) continue;
    const lo = at.get(n + 1), hi = at.get(n - 1);
    if (lo === undefined || hi === undefined) throw new Error(`hairpin sign ${n} has no mapped neighbours`);
    let bi = lo, turn = -1;
    for (let i = lo + 40; i < hi - 40; i++) {
      let t = 0;
      for (let k = i - 20; k < i + 20; k++) t += curvature(line, k);
      if (Math.abs(t) > turn) { turn = Math.abs(t); bi = i; }
    }
    at.set(n, bi);
    console.log(`hairpin sign ${n} is not mapped: placed on the sharpest bend between ${n + 1} and ${n - 1}`);
  }
  hairpinSigns = [...at].sort((a, b) => a[1] - b[1]).map(([n, i]) => [n, Math.round(line[i].x * 10) / 10, Math.round(line[i].z * 10) / 10]);
  console.log(`hairpin signs ${hairpinSigns.length}, ${(cum[at.get(top)] / 1000).toFixed(2)}-${(cum[at.get(1)] / 1000).toFixed(2)} km`);
}

// The sea (a road on a coast): the OpenStreetMap coastline over the whole terrain box, as a
// mapped water area at 0 m, like the real routes (sea.mjs, build-loop.mjs).
if (cfg.sea) {
  const a = toLL(coarse.x0, coarse.z0);
  const b = toLL(coarse.x0 + (coarse.w - 1) * coarse.cell, coarse.z0 + (coarse.h - 1) * coarse.cell);
  const box = { west: Math.min(a.lon, b.lon), east: Math.max(a.lon, b.lon), south: Math.min(a.lat, b.lat), north: Math.max(a.lat, b.lat) };
  const coastFile = path.join(ROOT, `data/osm/${cfg.id}-coast.json`);
  if (!fs.existsSync(coastFile)) {
    const m = 0.05;
    const q = `[out:json][timeout:120];way[natural=coastline](${box.south - m},${box.west - m},${box.north + m},${box.east + m});out geom;`;
    let text = '';
    for (let k = 0; k < 9 && !text.startsWith('{'); k++) {
      const host = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'][k % 3];
      try { text = await (await fetch(host, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'User-Agent': 'route-research/1.0', 'Content-Type': 'application/x-www-form-urlencoded' } })).text(); } catch { /* next */ }
      if (!text.startsWith('{')) await new Promise((r) => setTimeout(r, 5000));
    }
    if (!text.startsWith('{')) throw new Error('Overpass did not answer for the coastline; try again later');
    fs.writeFileSync(coastFile, text);
  }
  const dropped = [];
  const rings = seaRings(JSON.parse(fs.readFileSync(coastFile, 'utf8')).elements.filter((w) => w.geometry), box, dropped);
  for (const d of new Set(dropped)) console.log(`!! sea: ${d}`);
  if (!places) places = { lakes: [], lots: [] };
  for (const ringLL of rings) {
    const full = projectRing(ringLL.map(([lon, lat]) => [lat, lon]));
    // 3 m is well under a terrain cell; the coast keeps its coves.
    const r = simplifyRing(full.x, full.z, 3);
    console.log(`${cfg.sea}: ${r.x.length} points (${full.x.length} before simplifying)`);
    places.lakes.push({ name: cfg.sea, level: 0, ...r });
  }
}

const OPEN_COVER = new Set(['meadow', 'grass', 'grassland', 'farmland', 'scrub']);
if (cfg.cover) {
  const src = JSON.parse(fs.readFileSync(path.join(ROOT, cfg.cover), 'utf8'));
  const open = [];
  const wood = [];
  for (const el of src.elements ?? []) {
    if (el.type !== 'way' || !el.geometry?.length) continue;
    const tags = el.tags ?? {};
    if (String(tags.source ?? '').includes('CORINE')) continue;
    const kind = tags.landuse || tags.natural;
    const cls = kind === 'forest' || kind === 'wood' ? 'wood' : OPEN_COVER.has(kind) ? 'open' : null;
    if (!cls) continue;
    const ring = projectRing(el.geometry.map((p) => [p.lat, p.lon]));
    if (ring.x.length < 3) continue;
    let shore = Infinity;
    let inside = false;
    for (let i = 0; i < line.length; i += 4) {
      shore = Math.min(shore, ringDistance(line[i].x, line[i].z, ring));
      if (!inside && insideRing(line[i].x, line[i].z, ring)) inside = true;
    }
    const dist = inside ? 0 : shore;
    if (dist > 400) continue;
    const poly = { name: tags.name || kind, ...ring };
    (cls === 'wood' ? wood : open).push(poly);
    console.log(`cover ${cls} ${poly.name}: ${dist.toFixed(0)} m, ${ring.x.length} pts`);
  }
  if (!places) places = { lakes: [], lots: [] };
  places.cover = { open, wood };
  console.log(`cover kept ${open.length} open and ${wood.length} wood (CORINE forest left out)`);
}

if (cfg.monument) {
  const p = toXZ(cfg.monument);
  if (!places) places = { lakes: [], lots: [] };
  places.monument = { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, plate: cfg.monument.plate };
}

function creditLine(places) {
  const bits = ['Road line'];
  if (places?.lakes?.length) bits.push('lake');
  if (places?.rivers?.length) bits.push('water');
  if (places?.cover && (places.cover.open.length || places.cover.wood.length)) bits.push('land cover');
  if (places?.lots?.length) bits.push('parking');
  const what = bits.length === 1 ? bits[0] : `${bits.slice(0, -1).join(', ')} and ${bits.at(-1)}`;
  return `${what} © OpenStreetMap contributors (ODbL). `;
}

// `concreteFrom`: from this point to the top, and round the turn there, the road is concrete.
let concrete;
if (cfg.concreteFrom) {
  const p = toXZ(cfg.concreteFrom);
  let bestC = Infinity, at = 0;
  line.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bestC) { bestC = d; at = cum[i]; } });
  if (bestC > 20) throw new Error(`concreteFrom is ${bestC.toFixed(0)} m off the road`);
  concrete = [{ from: Math.round(at), to: Math.round(cum[topEnd] + (topLoop ? topLoop.length : 0)) }];
  console.log(`concrete from ${(at / 1000).toFixed(2)} km to the top, ${(cum[topEnd] - at).toFixed(0)} m`);
}

// ---------------------------------------------------------------- track file
const r1 = (v) => Math.round(v * 10) / 10;
// Timed from the very bottom: the run-in is part of the climb (section 1), not a lead-in to it.
if (cfg.climbFromStart) for (const p of out5) if (p.sec === 0) p.sec = 1;
const secLen = [0, 0, 0];
for (let i = 1; i < out5.length; i++) secLen[out5[i].sec] += Math.hypot(out5[i].x - out5[i - 1].x, out5[i].z - out5[i - 1].z);
const track = {
  id: cfg.id,
  source:
    creditLine(places) +
    'Terrain: Terrain Tiles (SRTM, Copernicus EU-DEM). ' +
    (cfg.survey ? `Road heights and near ground: ${ROAD_HEIGHT_SOURCES[cfg.survey.source].credit}. ` : '') +
    (cfg.lidar?.source === 'ign-es' ? 'Road shape and near ground: MDT05 5 m, © Instituto Geográfico Nacional de España (CC BY 4.0). ' : '') +
    (cfg.lidar && cfg.lidar.source !== 'ign-es' ? `Road shape and near ground: ${[...new Set([cfg.lidar.source, ...[cfg.fine?.lidar ?? []].flat()])].map((s) => ROAD_HEIGHT_SOURCES[s].credit).join('; ')}. ` : '') +
    (cfg.lidarTail === 'veneto' ? `Near ground and the road outside the profile: ${ROAD_HEIGHT_SOURCES.veneto.credit}. ` : '') +
    (cfg.lidarTail === 'ign-es' ? 'Near ground and the road past the profile: MDT05 5 m, © Instituto Geográfico Nacional (CC BY 4.0). ' : '') +
    (cfg.runIn === 'veneto-it' ? `Road before the climb and ground round the lake: ${ROAD_HEIGHT_SOURCES['veneto-it'].credit}. ` : '') +
    (cfg.runIn === 'ign-es' ? 'Run-in heights: MDT05, © Instituto Geográfico Nacional (CC BY 4.0). ' : '') +
    (cfg.survey ? 'Published climb: ' : 'Road profile: ') +
    climb.sources[0],
  origin: { lat: +lat0.toFixed(7), lon: +lon0.toFixed(7) },
  ...(places ? { places } : {}),
  ...(concrete ? { concrete } : {}),
  hairpins: cfg.hairpins,
  ...(typeof climb.hairpins === 'number' ? { hairpinCount: climb.hairpins } : {}),
  ...(hairpinSigns ? { hairpinSigns } : {}),
  town: cfg.towns[0],
  towns: cfg.towns,
  sections: secLen.map((v) => Math.round(v)),
  x: out5.map((p) => r1(p.x)),
  z: out5.map((p) => r1(p.z)),
  // Surveyed heights keep the centimetre: 10 cm steps every 4 m would show as 2 % kinks.
  y: out5.map((p) => (cfg.survey ? Math.round(p.y * 100) / 100 : r1(p.y))),
  sec: out5.map((p) => p.sec),
  // A real loop at the top: the road past the summit is still the way out (works.mjs reads it).
  ...(back && cfg.loopTurn ? { turnAt } : {}),
  terrain: {
    file: `${cfg.id}.bin`,
    grids: [fine, coarse].map(({ x0, z0, cell, w, h }) => ({ x0, z0, cell, w, h })),
  },
};
fs.mkdirSync(path.join(ROOT, 'src/routes/real/tracks'), { recursive: true });
fs.writeFileSync(path.join(ROOT, `src/routes/real/tracks/${cfg.id}.json`), JSON.stringify(track));
console.log(`wrote track (${(JSON.stringify(track).length / 1024).toFixed(0)} KB) and terrain (${(bin.length / 1024).toFixed(0)} KB, fine ${fine.w}×${fine.h}, coarse ${coarse.w}×${coarse.h})`);

// ---------------------------------------------------------------- land cover
// Real forest / meadow / rock / scree / ice / water per grid point (cover.mjs). Needs the
// network (Overpass + ESA WorldCover); if that fails the road is still built, and
// `node scripts/real-track/cover.mjs <id>` can be run again later.
try {
  if (!process.env.NO_COVER) await buildCover(cfg.id);
} catch (e) {
  console.log(`!! land cover not built (${e.message}); run: node scripts/real-track/cover.mjs ${cfg.id}`);
}
