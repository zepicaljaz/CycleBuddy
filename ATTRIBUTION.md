# Data credits

Real roads (`src/routes/real/tracks/*.json`, `src/assets/terrain/*.bin`) are built by
`scripts/real-track/build.mjs` from:

- **Lagos de Covadonga:** road line, lakes, parking, rivers, buildings, tunnel and bridges, power lines and ground types © OpenStreetMap contributors (ODbL), read from the OpenStreetMap API. Near terrain and the road height past the published profile: MDT05 © Instituto Geográfico Nacional (CC BY 4.0). Road profile: cols-cyclisme.com.
- **Road lines (Vršič, Alpe d'Huez, the Stelvio from Prato, the D 974 up Mont Ventoux from Bédoin, the D 918 up the Tourmalet from Luz-Saint-Sauveur, the RI-2 and Carretera a L'Angliru from La Vega, the D 902 up the Galibier from Valloire, the SP 638 up Passo Giau from Selva di Cadore, the streets of Ponte di Legno and the SS 300 up the Passo di Gavia, the D 213 up the Col de la Madeleine from La Chambre, road 639 from Dvorje through Grad and on to Plaža on Krvavec, the SP 49 from Misurina and the Strada per il Rifugio Auronzo to Tre Cime di Lavaredo, road 203 from Log pod Mangartom over the Predel viaduct and the Mangart road (Cesta na Mangart) to Mangart Saddle), Lake Jasna, the Vršič parking lots, the Angliru summit parking, the meadows and woods along the Angliru, the Galibier summit parking, the Passo Giau parking, Lago Nero, Lago Bianco and the parking on the Passo di Gavia, the parking on the Col de la Madeleine, and Lago di Misurina, Lago d'Antorno and the parking along the road to Rifugio Auronzo, and the parking on the Mangart road, and the road up the Gamoniteiro from Pola de Lena with its streams and summit masts, and the road up Los Machucos from Bustablado with its river:** © OpenStreetMap contributors,
  available under the Open Database License (ODbL). The track files are derived
  databases and are shared under the same licence. Raw extracts are in `data/osm/`.
- **Vršič's houses and river** (`data/osm/vrsic-jasna-houses.json`, `data/osm/vrsic-streams.json`): the houses of Jasna
  and the Pišnica, © OpenStreetMap contributors, ODbL. House heights are our own estimates.
- **Land cover** (`src/assets/terrain/*.cover.bin`, built by `scripts/real-track/cover.mjs`):
  forests, meadows, scrub, rock, scree, cliffs, glaciers, water and built-up areas from
  © OpenStreetMap contributors (ODbL, as above; derived data under the same licence), with
  the gaps filled from **ESA WorldCover 10 m 2021 v200**: © ESA WorldCover project 2021 /
  Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium.
  Licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). The classes are
  remapped and resampled to the game's 25 m and 100 m grids (see `docs/REAL_ROADS.md`, "Land cover").
- **Landmarks beside the real roads** (`src/routes/real/landmarks.json`, built by
  `scripts/real-track/landmarks.mjs`; Overpass answers in `data/osm/landmarks-<id>.json`):
  the Russian Chapel, mountain huts and refuges, wayside shrines and crosses on Vršič,
  the Galibier, the Stelvio, Passo Giau, the Passo di Gavia, the Col de la Madeleine, Tre Cime di Lavaredo and the Mangart road. © OpenStreetMap contributors, ODbL.
- **Tunnels, avalanche galleries, bridges and toll booths** (`src/routes/real/works/<id>.json`,
  built by `scripts/real-track/works.mjs` from the `tunnel=*` and `bridge=*` tags on the road
  ways in `data/osm/`, and `barrier=toll_booth` nodes cached in `data/osm/works-tolls.json`):
  © OpenStreetMap contributors, ODbL.
- **Towns on the real roads** (`src/routes/real/towns/<id>.json`, built by
  `scripts/real-track/buildings.mjs`; Overpass answers in `data/osm/buildings-<id>.json`):
  how many buildings each real town has, where its street begins and ends, and where along
  the road its houses stand. © OpenStreetMap contributors, ODbL.
- **Houses, garden walls, hedges, fences and rivers beside eight real routes** (`track.places` in
  `src/routes/real/routes/*.json`; answers in `data/osm/homes-`, `barriers-` and `water-<id>.json`, from the
  Overpass and Nominatim services): © OpenStreetMap contributors, ODbL. The models were drawn by hand after
  photographs on Wikimedia Commons; no photograph is included.
- **Real loops** (`src/routes/real/loops/*.json`, `src/assets/terrain/<id>.bin`, built by
  `scripts/real-track/build-loop.mjs`): the road line is OpenStreetMap road, routed through
  the loop's via points with **BRouter** (brouter.de, open-source router over OpenStreetMap
  data); the router's answer is kept in `data/osm/loop-<id>.json`. © OpenStreetMap
  contributors, ODbL, as above. Road height and terrain from the Terrain Tiles below.
  The 28 planned loops (`design: true`, 2026-12-14) and the 13 replacement loops (2026-12-18) follow the same road lines and terrain data,
  but their road height is a planned profile (`scripts/real-track/design/`); their villages,
  rivers and some lakes are made up.
- **Monte Zoncolan** (`tracks/zoncolan-ovaro.json`, `objects/zoncolan-ovaro.json`): the road,
  streams, car parks, towns, shrines, tunnels, ski lifts and power line from Ovaro,
  © OpenStreetMap contributors, ODbL (raw extracts `data/osm/*zoncolan*`). Profile read from the
  cols-cyclisme chart.
- **Hautacam** (`tracks/hautacam-ayros-arbouix.json`, its `.bin`, `objects/`, `towns/` and `works/`):
  the road, streams, bridges, buildings and ski lifts © OpenStreetMap contributors, ODbL (raw
  extracts `data/osm/*hautacam*`). The road's shape within each published kilometre and the
  ground within 2 km of the road from LiDAR HD (gaps from RGE ALTI), and the outline of the
  summit platform and the line round it from BD ORTHO: © IGN, Licence Ouverte 2.0. Kilometre
  gradients read from the 2025 stage chart on cyclingstage.com, checked against cols-cyclisme.com.
- **Passo Fedaia** (`tracks/fedaia-caprile.json`, its `.bin`, `objects/fedaia-caprile.json`): the road,
  rivers, lake, car parks, towns, huts, tunnels, gallery, bridges, guard rails, ski lifts and power
  lines, © OpenStreetMap contributors, ODbL (raw extracts `data/osm/*fedaia*`). The road's shape
  within each published 500 m and the ground within 3 km of the road from the DTM LIDAR 5M,
  © Regione del Veneto (idt2.regione.veneto.it), IODL 2.0; west of the regional border on the pass
  from TINITALY 1.1, INGV (https://doi.org/10.13127/tinitaly/1.1), CC BY 4.0. Profile read from the CyclingCols chart.
- **Alto del Gamoniteiro** (`tracks/gamoniteiro-pola-de-lena.json`, its `.bin`): the road's
  shape within each published kilometre and the ground within 2 km of the road from MDT05 5 m,
  © Instituto Geográfico Nacional de España (CNIG), CC BY 4.0. Profile read from the
  altimetrias.net chart, checked against altigraphs.com.
- **Cime de la Bonette** (`tracks/bonette-jausiers.json`, its `.bin`, `objects/bonette-jausiers.json`): the
  road, streams, lakes, car parks, villages, restaurant, bridges, barracks, bunkers and power line from Jausiers,
  © OpenStreetMap contributors, ODbL (raw extracts `data/osm/*bonette*`). The road's shape within each
  published kilometre, the ring round the Cime, the ground within 1.5 km of the road and the rock
  beside it from RGE ALTI, © IGN, Licence Ouverte 2.0. The profile's sources are in `climbs.json`.
- **Col de la Loze** (`tracks/loze-brides-les-bains.json`, its `.bin`, `objects/`, `towns/`): the road,
  bike path, streams, car parks, buildings, churches, bridges, ski lifts and power lines from
  Brides-les-Bains © OpenStreetMap contributors, ODbL (raw extracts `data/osm/*loze*`). The road's shape
  within each published kilometre and the ground within 2 km of the road from RGE ALTI, © IGN,
  Licence Ouverte 2.0. The houses of Le Chandon and Méribel (outlines and heights)
  from BD TOPO, © IGN, Licence Ouverte 2.0; side roads, roundabouts, hotels and the pole line from
  OpenStreetMap. Profile read from the cols-cyclisme chart.
- **Alpe d'Huez** (`tracks/alpe-dhuez-bourg-doisans.json`, `objects/`): the houses of
  Bourg-d'Oisans, La Garde, Huez and the resort (outlines and heights) from BD TOPO, ground heights at
  the passage from RGE ALTI, © IGN, Licence Ouverte 2.0; ski lifts and hotels
  © OpenStreetMap contributors, ODbL (raw extracts `data/osm/*alpe*`). The inn, the churches, the
  hall, the passage and the hotel are our own models; no picture of them is in the game.
- **Bola del Mundo** (`tracks/bola-del-mundo-navacerrada.json`, its `.bin`, `towns/`, `objects/`): the
  road, car parks, reservoirs, houses, ski lifts, power lines, railway and the summit station's
  outlines, © OpenStreetMap contributors, ODbL (raw extracts `data/osm/*bola-del-mundo*`). The road's
  shape within each published kilometre, the road before the climb and the ground within 2 km from
  MDT05 5 m, © Instituto Geográfico Nacional de España (CNIG), CC BY 4.0. Profile read from the
  altimetrias.net chart. The summit station's shapes and colours were modelled after photographs on
  Wikimedia Commons ("Antenas de la Bola del Mundo"); no photograph is used in the game.
- **Monte Grappa** (`tracks/monte-grappa-semonzo.json`, its `.bin`, `crags.json`, `grappa.json`): the
  road, buildings, memorial walls, ponds and car parks, © OpenStreetMap
  contributors, ODbL (raw extracts `data/osm/grappa-*.json`, `data/osm/sideroads-monte-grappa-semonzo.json`). The ground within 1.5 km, the rock
  beside the road and the road height below and above the published profile: DTM LIDAR 5M,
  © Regione del Veneto, IODL 2.0. Profile read from the cols-cyclisme chart.
- **Tre Cime di Lavaredo, the road along Lago di Misurina and the ground round the lake:** DTM LIDAR 5M,
  © Regione del Veneto (idt2.regione.veneto.it), IODL 2.0.
- **Furkapass from Oberwald** (`tracks/furka-oberwald.json`, its `.bin`, `crags.json`,
  `src/world/belvedere.ts`): road line, towns, streams, car parks, bridges and the tunnel
  © OpenStreetMap contributors, ODbL (raw extracts `data/osm/*furka*`). Road heights and
  gradients, the ground within 2 km of the road and the rock beside it: swissALTI3D, ©swisstopo.
  The size and roof heights of the Hotel Belvédère (`src/world/belvedere.ts`) were measured on
  swissSURFACE3D, ©swisstopo. Both are open government data, free to use with the source named.
  The hotel's look is modelled by hand after photographs; no photograph is in the game.
- **Los Machucos** (`tracks/los-machucos-bustablado.json`, its `.bin`, `works/`, `objects/`): the
  road, bridges, concrete stretches, river, cabins, cliffs and the monument from
  © OpenStreetMap contributors, ODbL (raw extracts `data/osm/*los-machucos*`). The road's shape within
  each published kilometre, the ground within 1.5 km and the rock faces from MDT05 5 m,
  © Instituto Geográfico Nacional de España (CNIG), CC BY 4.0. Houses and cabins
  (`data/catastro/los-machucos-bustablado.json`): outlines from the INSPIRE Buildings service of the
  Dirección General del Catastro (Spain). Profile read from the altimetrias.net chart. The cow
  is modelled after a photo on Wikimedia Commons (File:Vacapasiegamachucos.jpg); no part of the
  photo is in the game.
- **Real routes** (`src/routes/real/routes/*.json`, list A, built by
  `scripts/real-track/build-loop.mjs` with `scripts/real-track/roadheight.mjs`): road line,
  bridges, tunnels, coastline and lakes from OpenStreetMap via BRouter and Overpass (ODbL, as
  above). Road height from the national terrain models, sampled every 10 m along the road:
  - France (Col de Vence, Lake Annecy): IGN RGE ALTI 1 m, © IGN, Licence Ouverte 2.0.
  - France (Aspin and Hourquette d'Ancizan): the road's shape and the ground within 1.5 km (10 m cells) from IGN LiDAR HD, gaps from RGE ALTI, © IGN, Licence Ouverte 2.0. The porch chapel at Cadéac is modelled from the culture ministry's record IA65000114 (pop.culture.gouv.fr); no picture of it is in the game.
  - Spain (Mallorca, Els Àngels, and the run-in from the port to Sa Calobra's climb, and the rock faces beside it): MDT05, © Instituto Geográfico Nacional (CNIG), CC BY 4.0.
  - Italy (Madonna del Ghisallo): DTM 5x5, © Regione Lombardia (geoportale.regione.lombardia.it).
  - Italy (San Pellegrino and Valles): the road's shape and the ground within 560 m of it from the
    LiDAR DTM 2014/2018 (0.5 m), © Provincia autonoma di Trento, CC BY 4.0
    (siat.provincia.tn.it/stem), and east of the provincial border the DTM LIDAR 5M, © Regione del
    Veneto, IODL 2.0 (idt2.regione.veneto.it). Its churches, refuge and fort are modelled after
    photos on Wikimedia Commons; no picture is in the game.
  - USA (Old La Honda): USGS 3D Elevation Program, public domain.
  - Netherlands (Vaals): AHN DTM 0.5 m, Rijkswaterstaat, CC0.
  - Belgium (Gemmenich): Relief de la Wallonie, MNT 2021-2022, © SPW, CC BY 4.0.
  - England (Cheddar): the Environment Agency LiDAR server refused every request (429), so the
    Cheddar loop is built on the Terrain Tiles below (30 m, smoothed). It is flat (109 m up).
  - Australia (Dandenongs): Vicmap Elevation 10 m DEM, © State of Victoria, CC BY 4.0.
  Climb and descent heights where a profile is published (figures only, read from the charts or
  kilometre tables): cyclefiesta.com, cols-cyclisme.com and cyclingdolomites.com (Sella Ronda
  passes, Col de Vence (cols-cyclisme.com c594), Aspin and Hourquette d'Ancizan (cols-cyclisme.com 309, 10, 310, 9), Mallorca, Ghisallo, Els Àngels), quaeldich.de
  (Vaalserberg from Vaalsbroek), Stanford's Old La Honda profile, theclimbingcyclist.com (the 1
  in 20), cyclingup.eu and climbfinder.com (San Pellegrino and Valles), checked against climbfinder.com and bikeclimbs.com listings. Every source is listed on
  its climb in `scripts/real-track/routes.mjs`.
  Side roads drawn beside each route (`src/routes/real/sideroads/`, `scripts/real-track/sideroads.mjs`):
  OpenStreetMap via Overpass, ODbL, as above. Where the Mallorca roads have stone parapets and
  timber-clad rails: the Consell de Mallorca road programmes and BOIB 2014/127 (notes on each
  run in `routes.mjs`).
- **Countryside objects beside the real roads** (`src/routes/real/objects/`, `scripts/real-track/objects.mjs`):
  power lines and towers, railways, wind turbines, ski lifts, vineyards, farmland, hayracks and speed limits
  from OpenStreetMap via Overpass. © OpenStreetMap contributors, ODbL, as above.
- **Terrain:** Terrain Tiles on AWS Open Data (Mapzen/Tilezen). Sources include SRTM
  (NASA, public domain) and EU-DEM, produced using Copernicus data and information
  funded by the European Union.
- **Road profiles (gradients):** the published climb profiles listed in
  `data/real-climbs.research.json` for each climb. Mangart Saddle from Log pod Mangartom joins
  two cols-cyclisme.com profiles at the Predel junction: 1961 (Log pod Mangartom to the
  junction) and 2491 (the junction to the saddle). Figures only.
- **Scenery hints on the Passo di Gavia** (rock tone, wall stone, tree models, snowline; quoted
  in its `sceneryNote` in `src/routes/real/climbs.json`): ISPRA, the geology of the Ponte di
  Legno - Passo Gavia climb (isprambiente.gov.it, 2014), and the Italian Wikipedia article
  "Parco nazionale dello Stelvio" (CC BY-SA 4.0) for its forests. Short quotes, facts only.
- **Col de la Madeleine scenery hints** (`sceneryNote` in `src/routes/real/climbs.json`):
  the rock from Maurice Gidon's geol-alp.com (pages "Maurienne : rive droite" and "Col de la
  Madeleine, vallée du Bugeon"), the tree species from the Office national des forêts'
  published management plans (fiches de synthèse) of the communal forests of La Chambre,
  Saint-Martin-sur-la-Chambre, Montaimont and Saint-François-Longchamp. Facts only, no text
  or images copied beyond short quotes.

The game shows these credits under Help → Credits (home menu → Credits, `src/ui/helpContent.ts`),
and "© OpenStreetMap contributors" on the ride screen of every road built from map data. A new
source goes into both this file and that list.
