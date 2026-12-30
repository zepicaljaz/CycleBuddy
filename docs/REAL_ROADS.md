# Real roads (1:1 climbs)

How Vršič was put into the game on its real road, why it was done this way, and how to
add the next one.

## What is real and what isn't

| Part | Source | Real? |
|---|---|---|
| Road line (every bend, all hairpins) | OpenStreetMap: Borovška cesta from the valley road, then road 206 | Yes |
| Ride start | Borovška cesta at the edge of Kranjska Gora, about 500 m before Lake Jasna | Yes |
| Gradient of the published climb | Published profile (27 pieces), from the Pišnica bridge to the pass | Yes |
| Profile start and summit | OSM bridge "Eriški most" (850 m) and OSM pass node 16521909 (1611 m) | Yes |
| Valley before the bridge | Terrain Tiles, smoothed. Not a published profile | Elevation only |
| Lake Jasna | OpenStreetMap way 36736687 | Yes |
| Parking | OpenStreetMap ways 704414695 (Ajdovska deklica viewpoint) and 704414681 (Erjavčeva koča) | Yes |
| Mountains around the road | Terrain Tiles (SRTM / Copernicus EU-DEM, ~30 m data) | Yes, in low-poly |
| Hairpin signs 1–24 | The 24 sharpest bends of the real line | Positions approximate |
| Houses of Jasna, the Pišnica | OpenStreetMap (`data/osm/vrsic-jasna-houses.json`, `vrsic-streams.json`) | Outlines and line yes; house heights estimated |
| Forests, meadows, other houses | OSM land cover; lone houses are generated | Partly |

## The pipeline

`node scripts/real-track/build.mjs vrsic` does everything offline. The game only reads the
results, so riding costs no more CPU or GPU than a generated road.

1. **Road line.** Reads `data/osm/vrsic-206.json` (road 206) and
   `data/osm/vrsic-kranjska-gora.json` (Borovška cesta from the valley road, fetched
   from the OpenStreetMap API). Joins the ways from that junction to just over the pass,
   then drops the streets through Kranjska Gora. The ride starts about 500 m before Lake Jasna.
   The north stub of road 206, past the junction, is not on the ride.
2. **Smoothing.** Resamples to 1 m, rounds OSM's polygon corners (Gaussian, σ 2.5 m),
   then widens only bends tighter than 7 m radius. More smoothing shortens every hairpin;
   7 m keeps the climb within 1.3 % of the published length (9.12 vs 9.24 km).
3. **Elevation of the road.** The published profile, not the terrain data. 30 m terrain
   data along a hairpin road is off by about 16 m on average and makes fake ramps. The
   run-in from town uses the terrain data, smoothed over 300 m. Grade steps between profile
   pieces are softened over ~30 m.
4. **Closing the lap.** Every route in the game is a loop, so the road turns in a balloon
   loop (60° in, 300° round, 60° out, radius 16 m; closes exactly) at the top and the
   bottom and comes back down the same line. Up and down share the asphalt: the game lays
   the way down onto the way up and draws it once (see "One road up and down").
5. **Terrain grids.** 25 m grid within 4 km of the road, 100 m grid out to 15 km (view
   distance is 6–15 km). Near the road the terrain is pulled onto the road's elevation
   (fades out by 600 m), so the road sits on a bench and not in a trench.
6. **Output.**
   - `src/routes/real/tracks/<id>.json`: points every 4 m on straights, denser in bends
     (no more than 4° between points), elevation, section per point (0 valley,
     1 published climb, 2 descent). Vršič also stores `places`: Lake Jasna and the
     two parking lots, projected with the same origin as the road
     (`data/osm/vrsic-places.json`).
   - `src/assets/terrain/<id>.bin`: both grids as unsigned 16-bit decimetres.
   - `src/assets/terrain/<id>.cover.bin`: land cover per grid point (see "Land cover").

The script prints its checks: climb length vs published, start and summit elevation,
terrain error, loop closure and hairpin count.

## In the game

- `RouteDef.track` (`src/routes/types.ts`): when set, `Route` builds from the points
  instead of sections (`src/routes/route.ts`, `trackPath`). Grades come from the real
  elevation; hairpin flags from real bends.
- `realClimbRoute` (`src/routes/real/build.ts`) uses a track when one exists for the climb id.
- Tracks load on demand, not at start (they are ~150–300 kB of JSON each). Every
  `tracks/<id>.json` is its own chunk; `ensureTrack(id)` / `ensureAllTracks()` fetch them.
  The file name is the climb id. `hasRealRoad` and `realRoadClimbs` only need the file
  names, and the Free ride list sorts and shows length and climbing from
  `src/routes/real/trackIndex.json` until the tracks arrive. `realClimbRoute` throws for a
  real road whose track is not fetched yet (it would otherwise cache a generated road
  under the same id).
- `loadRouteTerrain` (`src/routes/real/terrain.ts`) fetches the `.bin` before the world is
  built (`App.mountWorld`). Other routes never download it.
- `TerrainField.demAt` (`src/world/terrainField.ts`): real height inside the grids,
  blending to generated terrain at the edges. Road cuts face the side that is really higher.
- `findHairpins` (`src/world/climbs.ts`): with `track.hairpinCount`, keeps the N
  sharpest bends; `track.hairpins: 'up'` numbers them from the foot.
- The timed climb lies on section 1, the published profile. A road may start before it
  (Vršič rides out of Kranjska Gora to the bridge); that stretch is not timed.
- `track.places` is carved into `TerrainField` after the road blend, and drawn by
  `src/world/mappedPlaces.ts`. The water is only the lake polygon.
- Test: `src/routes/real/track.test.ts` (start, published length, 24 hairpins, lake and lots).

## Vršič after the first ride

29 Dec 2026 (Aljaž). Metres are the ride's own, from its start. Checked against street-level images.

- **Jasna** (0.2-1.0 km): 111 mapped houses and two hotels as chalets with `style: 'carniola'` in the
  build config (white render, dark timber gables, steep tiled roofs). OSM gives no heights here: they are
  estimated from use and size. `scenery.ts` places a `places.chalets` list whose name is no town of the
  route. A small shed on steep ground is left out: it came out as a tower.
- **Gate** at 1.10 km: `EXTRA` in `works.mjs`, a toll with `barrier: true` (a lift arm and a post, no
  cabin). In force since 15 June 2026. OSM has it about 130 m further up, marked "exact location to be
  determined"; the ride's metre is used.
- **The Pišnica** under the bridges at 0.13-0.19 and 1.48-1.53 km (`streams`, `noStreams`). At the first
  one the mapped line ran into the abutment, since the road's corners are rounded there: `streamVia`
  takes it under the middle of the span. Nothing is published on that bridge's height:
  `gully` (13 m, `BRIDGE_GULLIES` in `works.mjs`) is the deck over the river bed in the road's own grid.
- **2.80 km**: two generated farms (one from the way back down) stood there: `noBuildings`, once in the
  lap's metres. `noFences` keeps new pasture fences from growing where a building went.
- **Rock** right 4.60-4.77 km: a gate with `broken: true`, blocks and ledges leaning back. Its `survey`
  stretch has no `pitch`: with one, the ground beside a 5.5 m road rose in front of the rock and showed
  as a pleated curtain (`Road widths` moves both in).
- **Walls** left 5.45-5.49 km (2.6 m, then 1.5 m) and right 8.86-8.99 km (2.3 m), with a `survey` bank of
  24 m reach at the wall's own height. `runsOn: true` on the second: the rules' own wall starts right after it, and neither steps down.
- **Trees** 8.03-8.16 km, both sides; none at the car park after it.
- `keptDraws.json` marks each lone yard (`yard 0`...), so the houses are the ones that were ridden past.
  The invented house at 1.41 km is gone: it stood in the river.
- After `build.mjs vrsic`, the committed track keeps its own `terrain.cover`: a build with `NO_COVER=1`
  leaves it out, so only `places` and `source` were taken over.

Test: `src/world/vrsic.test.ts`.

## Lakes: the water and the shore

A lake must never hang in the air, or the road beside it run under it.

- **Level** (`scripts/real-track/lakelevel.mjs`, used by both builders). No higher than the middle
  height of the ground along its shore, and at least 0.8 m under the lowest road within 40 m. The
  road rule is left out where the terrain grid shows the lake as level water (heights inside the
  outline within 1.6 m): such a survey is right about the bank too, and a road may really drop past
  a lake (Zingari, Siguret, Eissaupres). `node scripts/real-track/lakelevel.mjs` checks every built
  road; `--write` lowers a lake that stands too high without a rebuild.
- **Shore** (`TerrainField.raiseShore`). Ground lower than the water comes up to 0.5 m over it, level
  for 6 m past the outline, then falls away at 0.3 and is the plain ground again 32 m out. It only
  raises, and beside a lower road it starts from that road's verge. A river's channel stops short of
  the bank (`offShore`).
- Test: `src/world/lakes.test.ts`, every built road, route and loop with a lake.

## Where the timed climb starts

The start line sits directly below the climbing, in the hill climb race and in Free ride
alike: both read `climb.start`. Where a published profile opens on a flat or gentle
stretch (under about 3 %), or the climb is timed further up, it is timed from a break in
that profile: `timedFromKm` in `src/routes/real/climbs.json`. The 3 % rule wins over a
recognised start: Mont Ventoux's record times are taken from the Bédoin roundabout, and
the game starts 1.29 km above it, where the climbing begins. The road, its gradients,
signs, kilometre stones and walls stay as published; only the start line, and the length,
climbing and average measured from it, move. `data.test.ts` fails for a climb that gains
under 3 % over the first 500 m from its line. Times saved over the old distance are listed
in Analytics but not counted as a best.

| Climb | Timed from | What is below the line | Timed climb |
|---|---|---|---|
| Vršič | the Pišnica bridge (profile foot) | about 1.5 km of road before the profile | 9.1 km, 761 m |
| Alpe d'Huez | km 0.7 | -2 % to 1 % | 13.9 km, 1,111 m |
| Passo dello Stelvio | km 1.0 | 1.8 % | 24.2 km, 1,824 m |
| Mont Ventoux | km 1.29 | 0.6 %, a 200 m ramp, 1.4 % | 20.0 km, 1,565 m |
| Krvavec | km 0.31 | 1.6 % | 14.9 km, 1,158 m |
| Tre Cime di Lavaredo | km 0.39, Camping Alla Baita | -1 % past the campsite | 6.7 km, 576 m |
| Cime de la Bonette | km 1.0 | 2.2 % through Jausiers | 22.3 km, 1,568 m |

Starts checked against (Nov 2026): [Ventoux, fr.wikipedia](https://fr.wikipedia.org/wiki/Cyclisme_au_mont_Ventoux)
(roundabout at 309 m, 21.4 km, below the game's line on purpose); Großglockner from Ferleiten,
[a 2017 report of the hill climb's short course](https://team-bikeworks.at/glocknerkoenig-classic-und-glocknerkoenig-light/)
(1,115 m, 12.5 km to Fuscher Törl); Vršič, the cols-cyclisme profile from the bridge (the
amateur race times 11 km from Kranjska Gora, below where our road begins). Lagos de
Covadonga is timed from km 5 of the cols-cyclisme profile (see its section below).

## Alpe d'Huez

Built with `node scripts/real-track/build.mjs alpe`. Same rules as Vršič. The choices
that are particular to this road:

- The line is the D 211 from the roundabout where it leaves the D 1091, at the north
  edge of Bourg-d'Oisans, to the top of Avenue du Rif Nel. That is the published
  profile: 14.59 km, 728 m to 1,840 m. After smoothing, the line is 14.60 km.
- Through the resort the road is Route d'Huez, Route de la Poste, Route du Signal,
  then Avenue de l'Étendard and up Avenue du Rif Nel. It does not continue toward
  the Col de Sarenne.
- The 21 bends are numbered down, 21 at the foot and 1 at the top. A corner in the
  flat streets after bend 1 is not given a number.
- The turn at each end is the same small balloon as Vršič, so the ride comes back
  down this road and can climb it again.
- Towns: single houses of Bourg-d'Oisans along the first 700 m, Huez (8.71-9.10, 9.44-9.66 and
  9.90-10.01 km), and L'Alpe d'Huez from 11.55 km, ridden through from 12.34 km to the finish.

### After the first ride (2026-12-29)

Every spot the ride named is in `climbs.json` (`crags.gates`, `fixes`) at the metre it was named, and
in `src/world/alpeDHuez.test.ts`. What the numbers do not say:

- **Rock and walls** at 25 stretches. Rock heights are read off street-level photographs, not
  measured. `noWalls` clears the rules' own walls first, so rock and wall never stand in one place;
  the ground behind each rises to its top. A gate can now taper (`heightTo`: 7.08-7.28 km gets lower
  and lower) or be a skin under the road above (`thin`: 7.00-7.04 km).
- **3.43-3.84 km:** a concrete parapet (`rails` kind `concrete`) and an abyss (`drops`). On a climb
  whose lap comes back down the same road, that way back used to count as another leg and held the
  ground up, in places as a level shelf; `findDrops` now leaves it out.
- **Foot of the climb:** `fixes.homes` lists the 28 houses that stand by the road there, from BD TOPO,
  as single houses in gardens; `trees` fills the rest. A town with `homes` builds no street.
- **Huez and the resort:** every house at its outline (`chalets`, see "Chalets"), written by
  `node scripts/real-track/chalets.mjs alpe-dhuez-bourg-doisans` without rebuilding the road.
- **The "tunnel" at 12.88 km** is a passage under a square on stilts, not a bore. Way 93975010 is in
  `NOT_TUNNELS` (`works.mjs`), so no mountain is laid over it; `placePassage` draws the deck. The ground
  before it follows the survey (RGE ALTI, `fixes.flat`): up 18 % on the left, down 18 % on the right.
- **Built for this road** (`src/world/alpeDHuez.ts`): the inn and Saint-Pierre at La Garde, Saint-Ferréol
  with its graveyard, the gondola hall over the road at 10.82 km, the passage, the Maison de l'Alpe.
  The two churches are drawn after [Saint-Ferréol](https://www.alpes-isere.com/?p=36446) and
  [Saint-Pierre](https://alpes-isere.com/?p=36440), the inn after
  [Auberge de la Garde](https://www.alpes-isere.com/sit/auberge-de-la-garde-6560959/).
- **Ski lifts:** 40 mapped lifts. `fixes.liftHalls`: a lift that ends in a hall drawn by hand gets no
  station of its own, its ropes run in at the hall's floor.

### After the second ride (2026-12-30)

- **Abysses** (`drops`) on the left at 1.10-1.48 km and on the right at 1.98-2.18 km, the second behind a
  concrete parapet. The ground there was a level shelf with a ridge 3 m high at 22 m out, in front of the
  real drop.
- **7.12 km:** the upper leg is only 10-13 m from the lower one. The rock under it is lower than its edge, one
  concrete rail runs from 7.08 to 7.30 km, and the rock below goes on behind a stone wall (7.02-7.06 km)
  instead of ending in a cleft.
- **Fewer houses in Huez:** `apart` in `chalets.mjs` keeps only houses that far from each other, the biggest
  first (21 m in the lower part, 28 of 69 stay; 20 m along the upper street, 28 of 62).
- **Ground under the houses** at 11.53-11.73 km, 12.59-12.88 km, below the road at 13.00-13.19 km and in Huez
  is the survey's (`survey`, reach 88), in place of banks against the walls. Houses of a town with `foot`
  have their stone 3 m into the ground. The white wing of the Maison de l'Alpe goes down to its lowest ground.
- **The footbridge at 12.89 km** ends in a house of our own at deck height (`BRIDGE_HOUSE`). In reality it goes on
  to a square between the buildings.
- **Gone:** the motorhome over the drop at 1.65 km (`noMotorhomes`; its random numbers are still drawn, so the
  others stay) and the side road at 10.79 km. `spurs: false` keeps the rules from putting one of their own on
  the climb.

## Passo dello Stelvio

Built with `node scripts/real-track/build.mjs stelvio`. Same rules as Vršič, with these choices:

- The line is the SS 38 from the valley side of Prato allo Stelvio to the OpenStreetMap pass
  (node 4353043451, 2,758 m). It stops at the pass.
- The published profile starts where that road is 25.3 km below the pass. That is the
  cols-cyclisme profile: 916 m at the edge of Prato, 1,842 m of climbing, 48 hairpins. After
  the corner rounding the profile is 25.21 km on the road, and each full kilometre is within
  0.3 points of the published gradient. It is timed from km 1 (see above).
- The signs count down. 48 and 47 are the pair after Gomagoi, 46 and 45 are in Trafoi, and 1
  is the last bend before the pass.
- The turn at the pass and the turn on the valley side of Prato are the same small balloon as
  Vršič, so the ride comes back down this road and can climb it again.
- Towns, measured from the valley end: Prato allo Stelvio (a short street at the foot, about 800 m), Ponte di Stelvio, Gomagoi, Trafoi.
- The extra opening of bends tighter than 7 m is left off (`minRadius: 0`). On this road those
  passes cut about 800 m out of the climb and kinked the apexes. The light rounding of
  OpenStreetMap's polygon corners stays. A bend can be tighter than the 7.6 m carriageway;
  that is the shape of these hairpins.

## Mont Ventoux from Bédoin

Built with `node scripts/real-track/build.mjs ventoux`. Same rules as Vršič, with these choices:

- The line is the D 974, Route du Mont-Ventoux, from the roundabout where it leaves the D 19
  at the edge of Bédoin to the top of the road. After the corner rounding the climb is 21.26 km
  against the published 21.30 km. On a full kilometre the gradient misses the cols-cyclisme
  figure by at most 0.2 points.
- The road continues past the summit and down toward Malaucène. The ride stops at the
  OpenStreetMap vertex beside node 1334330072 (the road summit, tagged 1,898 m). The profile
  ends at 1,903 m, which is the cols-cyclisme figure for that same point. The north side and
  the road from Sault are not in the file the builder reads (`data/osm/ventoux-bedoin.json`,
  cut from the full D 974 fetch in `data/osm/ventoux-d974.json`).
- Places on that line: the hairpin at Saint-Estève near km 5.7 (about 541 m), the Virage du
  Bois near km 10.4, and Chalet Reynard near km 15.2, where the D 164 from Sault joins and
  the forest ends. There is no numbered hairpin series. The sharp bends still get signs.
- The turn at the summit and the turn at the Bédoin roundabout are the same small balloon as
  Vršič, so the ride comes back down this road and can climb it again.
- The mountain is the limestone colours, and the treeline is 1,500 m, so the forest holds
  through the middle of the climb. The loose gravel takes over at 1,520 m, just above
  where the trees stop past Chalet Reynard. From there the ground and the bank beside
  the road are that stone, a light grey rather than the pale scree colour, and the grass
  tufts stop. The forest floor below is unchanged.
- The summit road at the published 1,903 m runs 10-18 m above the height grids, which
  round the top off; near the road the ground follows the road, so this only shows
  further out. The top loop hangs
  23 m over the road 30 m below the last bend, so the ground between them is a steep
  bank (a balloon is symmetric about the road, so swinging it the other way does not move it).
- The transmitter stands off the asphalt on the north side of the finish: a concrete
  tower with the red and white mast. It is kept on the summit bench. Further north the
  terrain grid drops below the road.

## Col du Tourmalet from Luz-Saint-Sauveur

Built with `node scripts/real-track/build.mjs tourmalet`. Same rules as Vršič, with these choices:

- The line is the D 918 from the junction in Luz-Saint-Sauveur where Rue de Barèges leaves the D 921, up the Bastan valley, through Barèges, to the pass. It stops there. The east side toward La Mongie is in the OpenStreetMap extract and is not part of the ride. The old road over the Pont de la Gaubie (Voie Laurent Fignon) is a different way and is not included. Through Barèges the street is Rue Ramond, which OpenStreetMap does not tag with the road number; that one way is in the file so the D 918 stays one road.
- The summit is the D 918 vertex on OpenStreetMap mountain_pass node 261767485, tagged 2,115 m. The cols-cyclisme profile is 19.00 km from 711 m to 2,115 m, 1,404 m of climbing. After the corner rounding the ridden climb is 18.83 km (0.9 % short). On a full kilometre the gradient stays within a tenth of a point of that profile. The 30 m terrain is about 33 m off along the road, so it is used for the mountains and not for the slope.
- There is no published numbered hairpin series. Signs count up from the foot, on the sharp bends of this line only.
- The turn at the pass and the turn at the Luz junction are the same small balloon as Vršič, so the ride comes back down this road and can climb it again.
- The slopes match the valley. Below about 1,300 m the gorge is woodland and pasture together, so the forest is patchy rather than a solid stand. From Barèges up, the D 918 runs through grazed grass and the ski slopes: the Street View at about 1,400 m is open hillside, with a few trees in the gullies and rock on the steep faces. The treeline is set there, and the ground above it stays grass.
- Towns, measured from the valley end: Luz-Saint-Sauveur on the opening street, Esterre, Cabadur (the houses on the road above the gorge), and Barèges as the short spa street around the village centre. Super Barèges is the name of the ski area above the village. The road there has no town.

## Alto de l'Angliru from La Vega

Built with `node scripts/real-track/build.mjs angliru`. Same rules as Vršič, with these choices:

- The line is the RI-2 out of La Vega, then the RI-5 through Porció, then Carretera a L'Angliru to the dead end in the summit parking. Side streets in the village stay out of the file. The published climb is 12.55 km on that line, from the valley junction at 322 m. OpenStreetMap node 2052976081 (named Angliru, tagged 1,570 m) is about 130 m short of that distance; the profile ends further along the same road, where the terrain is 1,574 m. On a full kilometre the gradient stays within 0.4 points of the cols-cyclisme profile.
- The road keeps going, almost level, for about 500 m more to the summit parking (way 205547894). The turn is there, so the ride comes back down this road and can climb it again. The 30 m terrain is about 16 m off along the climb, so it is used for the mountains and not for the slope.
- Cuesta Les Cabanes is on the road just after the flat kilometre at Viapará. La Cueña Les Cabres is the node at the start of the 17.5 % kilometre. That kilometre is the published average. The 23.5 % ramp quoted inside it is not a separate piece on the cols-cyclisme profile, so the road rides the 17.5 %.
- There is no published numbered hairpin series. Signs count down, on the sharp bends of this line only.
- La Vega is the opening half kilometre. The summit parking is the OpenStreetMap polygon, paved flat beside the road.
- The treeline is 1,500 m, so the summit parking stays open. The one open stretch below that is the flat kilometre at Viapará, from 5 km to 6 km: Street View there is pasture, and the trees stay off the verge for 80 m either side. Above 6 km the woods are the usual forest again. OpenStreetMap's hand-mapped cover is in `data/osm/angliru-landcover.json`. It does not draw that shelf as meadow. The forest polygons tagged EU CORINE land cover 2006 are a coarse class and are not used.

## Alto del Gamoniteiro from Pola de Lena

Built with `node scripts/real-track/build.mjs gamoniteiro`. Same rules as Vršič, with these choices:

- The line is the AS-230 from the centre of Pola de Lena toward La Cobertoria, then the narrow
  road that turns right at 8.7 km and ends below the masts of El Gamoniteiru: 15.04 km on the
  map against the published 15.11 km. It follows the town's one-way streets. The way ids are in
  `data/osm/gamoniteiro-road.json`, fetched from the OpenStreetMap API.
- The profile is the altimetrias chart (height at every kilometre, 307 m to 1,772 m). Altigraphs
  agrees within 0.5 points on every kilometre.
- **Road shape inside each kilometre from LiDAR** (approved exception, 22 Dec 2026): Spain's
  MDT05 5 m model, IGN. The published height at every kilometre stays; a slope is at most
  4 points from its kilometre's average and never over 17 %, the steepest ramp the chart
  prints. About 13 % of the metres are held to those limits. The chart's heights and the LiDAR
  heights differ by at most 4 m at each kilometre. Bridges are carried straight
  (`cfg.lidar` in `build.mjs`).
- **Mountains:** a 10 m grid within 2 km of the road from the same model (`cfg.fine`), Terrain
  Tiles at 100 m beyond.
- The summit is a dead end, so the ride turns there in the usual balloon and comes back down;
  the same at Pola de Lena.
- **Water:** OpenStreetMap's Río Naredo and El Reguerón, the stretches within 200 m of the road
  (`places.rivers`, built from `rivers` in the places file). The water sits on the ground and
  never runs uphill.
- **Masts:** the two `man_made=tower` nodes on the summit (`places.masts`,
  `world/summitMasts.ts`). Their height in the game is its own; OpenStreetMap gives none.
- **No tunnels.** OSM's one `tunnel=yes` way at 0.25 km is the railway crossing over the road
  (`NOT_TUNNELS`). One bridge at 5.15 km.
- No landmarks (huts, shrines) are mapped beside the road, so it is not in `landmarks.mjs`.
- Towns from OpenStreetMap's buildings: Pola de Lena, Palaciós, Piedracea.
- Scenery: beech woods and grazed limestone karst above about 1,300 m (`sceneryNote`). The road
  is drawn 7.6 m wide like every road; the real upper road is narrower.

**Changes after the first ride (2026-12-22):** tracks side by side share one height (`levelBeside`) and one set of barriers outside them all; the crossing test compares both sides against one road sample (on a road ridden up and down it used to mix the two ways and lose a crossing). Palaciós and Piedracea have 6 and 5 houses OpenStreetMap does not map (`ADDED` in `buildings.mjs`). A stream falling faster than 1 in 4 is not drawn (it stood as a blue wall at km 5.7). Past the elevation data the ground goes on at the edge's height, on every real road: the generated mountains showed there as sharp peaks. The summit masts follow a photo (heights read off it).

## Furkapass from Oberwald

Built with `node scripts/real-track/build.mjs furka`. Same rules as Vršič, with these choices:

- The line is road 19 from the south end of Oberwald through Gletsch and round the Hotel
  Belvédère to the pass (OSM node 1457531552): 17.12 km, 1,369 to 2,429 m, up and down the same
  road, with the usual balloon at both ends. Timed from 0.7 km (`timedFromKm`).
- **Every road height is the survey's** (`survey: { source: 'swiss-05' }`, approved exception,
  24 Dec 2026): swisstopo's 0.5 m swissALTI3D under the road, bridges and the tunnel carried
  straight. The published chart is up to 43 m off those heights below Gletsch. The gradients in
  `climbs.json` come from the built road.
- **Mountains:** a 10 m grid within 2 km of the road from the 2 m swissALTI3D (`fine`).
- One 46 m tunnel at 4.71 km and ten bridges. The half-bridge under the hotel's valley side
  (OSM way 1589936769) is not a bridge over anything: `NOT_BRIDGES` in `works.mjs`.
- **Car parks between stacked levels** (`lotOneLevel: 4`): a lot stays when the road nearest to
  each of its corners is one level (within 4 m), and carries that height as `beside`, so
  `TerrainField.paveLot` never lifts it to the switchback above. All are asphalt
  (`fixes.pavedLots`), held at the road's own height at its edge.
- No hut, chapel or shrine is mapped beside the road, so it is not in `landmarks.mjs`.
- Streams are torrents, drawn 1.4 m wide (`streamWidth`; 3 m elsewhere).
- Rock faces from `crags.mjs furka-oberwald` (`lidar: 'swiss-2'`, rise 4.1 m). Grey rock gets no
  ochre streaks (`crags.ts`).
- **The Hotel Belvédère and its hairpin** (`world/belvedere.ts`, only on this climb):
  - The outline, eaves (2,281.1 m), ridge (2,287.2 m) and restaurant roof (2,275.0 m) are measured
    on swissSURFACE3D; windows, shutters, letters, balconies, awning and stone follow photographs.
    The places of the valley-side balconies are read off one photograph: an estimate.
  - The rock over the uphill road is the climb's own kind of face (`crags.mjs`, `set`). The first
    version was the survey's own shape in a 2 m lattice; on the ride it did not match the rest.
  - The bend is drawn again as a smooth curve on top of the road's 4 m pieces, which showed as
    corners. It stays within 2 cm of the asphalt's height and 22 cm of its outer edge.
  - Around it the game's own furniture is off (`fixes`: `noWalls`, `rails` of kind `none`,
    `noSigns`, `noPaint`, `noPlates`): the hotel's stone wall and brown fence stand there. No road
    sign on its pavement (`Site.reserveStrip`).
- **After the first ride (27 Dec 2026)**, in `climbs.json`, `crags.mjs` and the build config, tested in
  `world/furka.test.ts`. Rock and drops are where the ride asked for them; street imagery was not checked.
  - Rock (`set` in `crags.mjs`): left 4.13-4.22, 14.50-14.64 and 15.17-15.37 km, right 7.52-7.87 and
    8.78-8.80 km (7.50-7.52 is the mapped car park). A `crags.gates` face at 4.76 km starts at the tunnel's mouth.
  - Drops and ditches (`fixes.survey`): right 5.36-5.57 and 14.72-14.93 km, left 7.88-8.46 (from 8.36 the hill is on the left), 9.06-9.24,
    11.74-12.29, 13.30-13.48, 13.56-13.68 and 15.16-15.45 km. `noWalls` over the same stretches: a
    changed bank grows stone walls the ride never saw.
  - Second ride (same day): the railway is out (`fixes.noRailway`). The main line dives under the road at
    0.37 km, and its tunnel mouth stood on the asphalt; nothing is built where it ran. Right 6.99-7.32 km
    falls to the river as surveyed (`survey`, `noWalls`). The opened slope made room for a generated side road
    and a house that were not there on the ride: `fixes.noSpurs`, `noBuildings`.
  - `crags.clearFoot` (12.29-12.72 km and the hotel): round the outside of a bend the ground behind one
    piece of a face came out in front of the next.
  - `fixes.infields` (12.73-12.87 km, `world/infield.ts`): the car park inside the bridge's bend. The
    patch between the two legs is one smooth surface, the gully is dug on the outside only, and the
    asphalt runs up to the parapet.
  - `fixes.evenMesh` (0.84-1.13 km left): 2 m triangles at the verge, then 4 m out to 130 m.
  - Start: the hillside left of 0.19-0.32 km (`openSides`, `survey`); the brook follows that bank and goes
    under the ground at the verge (`streamBanks`). No brook at 1.57 km (`noStreams`).
  - `noBuildings`: the house the ski lift ran through (0.80 km) and two windmills (4.41 km). A house or farm
    can be placed from the way back down: its span is then in metres of the lap, on the other side.
  - Every other building is the one that stood there on the ride (`keptDraws.json`).

## Los Machucos from Bustablado

Built with `node scripts/real-track/build.mjs machucos` (then `works.mjs`, `objects.mjs`,
`crags.mjs`, `buildings.mjs` with the id). Same rules as Vršič, with these choices:

- **Line:** the CA-655 through Bustablado and Camino de Los Machucos to the Collado de la Espina,
  8.85 km on the map against 8.87 km on the chart. The ride turns at the pass in the usual balloon
  and comes back down the same road.
- **Timed climb:** 7.3 km, from the first steep ramp in the village at km 0.23 (`timedFromKm`; the
  player's choice after the first ride, the pro race's 6.8 km start at km 0.75) to the monument to
  the Pasiega cow at km 7.55 (`timedToKm`), the race's finish. `ClimbDef.endFrac` ends the climb there; `Climb.roadEnd` is
  where the road stops climbing for good, so the 1.3 km on to the pass still belongs to it.
- **Profile:** the altimetrias chart's height at every kilometre; the shape inside each kilometre
  from MDT05 5 m, as on the Gamoniteiro. The survey has the known ramps, so it is smoothed
  lightly (`sigma` and `soften` 6 m) and limited at 28 %, the figure on the road's own sign.
- **Narrow lane** (`SceneryDef.lane`): 4.8 m wide above the river, no lines. The real one is about
  3.5 to 4 m; a group needs the rest. `Route.laneLat` presses every rider, car and painted name
  into it, so the race code keeps its 7.6 m road. Its edge, all along
  this road (the player's choice after three rides): no gravel shoulder and no strip beside it, only
  the asphalt's own side, 0.15 m wide and 0.27 m high everywhere, in the browns of any other road's
  edge (`LIP_OUT`, `LIP_DOWN`). The ground lies 0.3 m under the asphalt along it: the way back down
  no longer counts as a carriageway of its own there (`TerrainField.twin`; on a ramp it pulled the
  ground up to a metre lower), and a rock face's ground stops at the lane. Where a coarse ground
  triangle still dips, grass in the ground's own colour and light fills in (mesh `lane-bank`).
- **Concrete** (`concrete`): the two grooved ramps OpenStreetMap tags `surface=concrete` and the ford
  the chart draws grey. Three cattle grids (`cattleGrids`) from the chart. Other short concrete
  patches may exist; nothing published places them.
- **Village and cabins:** OpenStreetMap has three houses in Bustablado, so the outlines come from
  Spain's land registry (`catastro.mjs`). `places.huts` holds every building within 200 m at its
  real outline: dwellings become houses, the rest stone cabins, ruins only walls
  (`world/pasiega.ts`). A road with `house` outlines gets no invented village street.
- **River:** Río Bustablado, 5 m wide, under the village in its mapped culvert (`places.culverts`:
  a stone mouth at each end). The side streams are left out. Two bridges, no tunnels.
- **No side roads** (`spurs: false`): only lanes and farm tracks meet it, which are not drawn, and
  the generated spurs would be roads that do not exist.
- **Edges:** wooden rails and earth banks, no masonry at the hairpins and no stone blocks
  (`fixes.noWalls`, `roadBlocks: false`; route photos on altimetrias.net).
- **Ground between hairpin legs on a lane** (`TerrainField.legElev`): without walls in front of it the
  ground has to be right by itself. It starts from the leg it lies by, not from the mean of all legs
  nearby (that was a ditch up to 6 m deep), and follows the survey from there. The shaped hairpin
  bank stays only between legs closer than about 30 m (`LANE_STACK`). Test: "no ditch beside the
  narrow lane" in `terrainField.test.ts`. Only roads with `lane` are touched.
- **The cow** at its mapped point, after a photo; which way it faces is a guess.
- **Rock:** ten faces, 0.58 km, where the 5 m survey is steep enough at the road, and three mapped
  cliffs (`crags.mjs`).

## Monte Zoncolan from Ovaro

Built with `node scripts/real-track/build.mjs zoncolan`. Same rules as Vršič, with these choices:

- The line is from the SR355 junction in Ovaro through Lenzone and Liariis, up the Strada
  Liariis-Monte Zoncolan to the summit parking: 9.87 km on the map against the chart's 10.2 km
  (Italian sources quote 10.1). The way ids are in `data/osm/zoncolan-road.json`.
- The profile is the cols-cyclisme chart (525 m to 1,730 m), its printed piece gradients. The
  chart's landmarks at km 2.2 (start of the Strada Liariis) and km 9.58 (the third tunnel) pin
  the profile to the map (`anchors`). Because the mapped road is 3 % shorter, the pieces are
  squeezed and ride a little steeper: the 20.3 % piece is about 21 %.
- The summit is a dead end for the game: the ride turns in the usual balloon and comes back
  down the same road; the same in Ovaro.
- **Tunnels:** the three near the summit (147, 68 and 113 m) and the short bridge between the
  second and third, from OSM.
- **Water:** only the Torrente Degano (`data/osm/zoncolan-streams.json`, drawn by
  `rivers.mjs`, `streamReach` 900 m; OSM gives no width, 16 m is the game's). OpenStreetMap also
  maps small mountain streams along the road (Rio Strighi, Rio Muss); the player found no water
  there (at about 1, 1.6 and 8.7 km), so they are left out.
- **Bank before the tunnels** (`banks`): from 8.25 to 8.95 km a steep rock and grass wall stands
  on the left. The 25 m terrain grid shows level or falling ground there; Street View shows the
  wall (checked 22 Dec 2026). Up to 28 m at 0.9 per metre from the verge; its height is the
  game's.
- **Hairpin at 9.6 km** (`reshape`): the mapped line turns on under 4 m there. Redrawn through
  seven guide points to about 11 m, the road's length kept within a metre.
- **Ski lifts:** the chairlifts, the Funifor cable car and the Arvenis drag lift, tower by
  tower (`objects/zoncolan-ovaro.json`, `docs/WORLD_OBJECTS.md` → "Ski lifts").
- Towns from OpenStreetMap's buildings: Ovaro, Lenzone, Liariis. Six car parks, three wayside
  shrines and one power line.
  Liariis's village square (`Piazza Pantò`, mapped as parking) is left out: it slopes, and a
  parked car hung in the air on it.
- Not built: OSM's information boards along the climb, which carry the names of real riders.
- Scenery: forest to about 1,800 m, ski pastures, grey limestone (`sceneryNote`). The road is
  drawn 7.6 m wide like every road; the real one is much narrower.

## Col de la Loze from Brides-les-Bains

Built with `node scripts/real-track/build.mjs loze`. Same rules as Vršič, with these choices:

- **Line:** D 90c out of Brides-les-Bains, the bridge over the D 915, the D 90 through Les Allues,
  Vanthier, Chandon, Nantgerel and Le Raffort, the bridge over the Doron des Allues, Méribel by the Route
  de l'Agentila and the Route de l'Altiport, then the Route du Belvédère and the bike path to the
  col: 22.43 km on the map against the published 22.44 km. The way through Méribel follows the
  one-way streets and was checked against a rider's published GPS track. Way ids:
  `data/osm/loze-road.json`.
- **Profile:** the cols-cyclisme chart, 589 to 2,304 m, every kilometre kept. The shape inside
  each kilometre is IGN's RGE ALTI (`lidar`, source `ign-fr-grid`), held to 14 points from the
  kilometre's average and to 20 %, the published maximum; 0.4 % of the metres are held. The two
  agree within about 11 m at every kilometre.
- **Ground:** a 10 m grid within 2 km of the road from the same model (`fine`), Terrain Tiles
  at 100 m beyond. Built from 2 m tiles of the model (`ign-fr-2m` in `roadheight.mjs`), so a
  rebuild gives the same heights.
- **Up and down the same road.** The ride turns in a balloon at the col and at Brides. The one
  place where the two differ is the roundabout at 11.04 km (`ringsDown`): on the way up the ride
  takes the first exit, on the way down it goes three quarters round, as the traffic does.
- **Junctions:** 30 side roads and 3 roundabouts (`sideroads/loze-brides-les-bains.json`). The ways are
  picked by hand (`PICKED` in `sideroads.mjs`), from the OSM ways that meet the ride. At 1 km the D 90c
  joins from the right on the upper road and the ride turns hard left. `sideRoads.test.ts` checks them
  like a real route's, without the hillside rule: these are real mountain roads.
- **Bike path** (`bikePath` in climbs.json): from 15.41 km, where OpenStreetMap maps a paved
  cycleway 4 m wide closed to cars. See "Bike paths" below.
- **Water:** the Doron de Bozel and the Doron des Allues. Smaller streams are not drawn: most run
  in pipes under the resort.
- **No tunnel on the ride.** The Route du Belvédère's own tunnel passes under the path near 15.5 km
  and is not drawn, nor is the D 915 under the first bridge.
- **Lifts:** 55 mapped ski lifts (`objects/loze-brides-les-bains.json`).
- **Power line:** only the 20 kV line on wooden poles and a few steel masts over the first hairpins
  (`POLE_LINES` in `objects.mjs`, `docs/WORLD_OBJECTS.md` → "Pole lines"). The six big lattice lines the
  map has in the valley were taken out after the first ride.
- **Chandon and Méribel** stand house by house at their real outlines, as chalets (`chalets` in the
  config, `world/chalets.ts`): see "Chalets" below. Chandon has 28 houses, none within 32 m of the road.
  Méribel has 513 houses and 9 hotels.
- **Towns** from OpenStreetMap's buildings. The churches of Brides, Les Allues and Méribel
  stand at their mapped place along the road (`CHURCHES` in `buildings.mjs`), the game's own model.
  Small chapels are left out: the only chapel model is the Russian one on Vršič.
- No hut or shrine is mapped close enough to the road, so it is not in `landmarks.mjs`.
- Treeline 1,900 m, measured on the land-cover grid (`sceneryNote`). The trees between Méribel's houses
  (`fixes.trees`) follow the IGN aerial photo in number and kind; each tree's place is approximate.

### Chalets

- `node scripts/real-track/bdtopo.mjs loze-brides-les-bains 8700 15850` fetches the building outlines and
  heights of IGN's BD TOPO into `data/ign/loze-brides-les-bains-buildings.json`. Hotels come from
  OpenStreetMap (`data/osm/loze-hotels.json`).
- `chalets: { file, hotels, towns: [{ name, fromM, toM, reach, keep, minArea }] }` in `build.mjs`: every
  building within `reach` of that stretch, `keep` metres or more off the road, goes to `places.chalets`.
  `outlines.mjs` cuts an outline into rectangles (a main wing and its side wings).
- `world/chalets.ts` builds each from its wings and measured height: a stone ground floor, timber
  boards above (some with a rendered storey), a low slate roof with wide eaves, balconies, shutters,
  stone piers. A hotel gets a porch and a board that says HOTEL, no name. A house that would stand on the
  road, a side road or water moves back up to 5 m or is left out.
- `chalets.mjs <id>` writes the chalets into a built track and touches nothing else (`build.mjs` calls the
  same code). Alpe d'Huez uses it: `ALPE_CHALETS`, old villages `low` (eaves capped), the resort not.
- Rebuild order: `build.mjs loze`, `works.mjs`, `buildings.mjs`, `objects.mjs`, `sideroads.mjs` (each with
  `loze-brides-les-bains`), then `npm run track-index`.

### Bike paths

`bikePath: { fromM, half }` narrows a road from `fromM` metres to its top and back down
(`Route.narrow`, `Route.halfWidth`). The flat bench under the road keeps its full 7.6 m, so the
ground, walls, rails and trees around it are placed as on every road; only the drawing changes
(`world/road.ts`): asphalt `half` metres each side, dashed centre line, no edge lines, and the low brown
side of a narrow lane (see "Los Machucos"; the player's choice after two rides), then the ground itself:
no gravel and no strip beside it. The ground lies 0.25-0.36 m under the asphalt there
(`TerrainField.twin`, only along the path) and the side runs 0.4 m down (`PATH_LIP_DOWN`), so its foot
is always under the grass. It tapers over 24 m. A bend is cut
into pieces that turn at most 8° each (`CUT_TURN`), on a curve through the samples, so a hairpin is round. The race still runs on the full
width: `Route.rideLat` moves the files in when a rider is drawn, so gaps between riders stay.
Cars turn round where it begins (`world/traffic.ts`). Its tight bends are rounded with a smaller arc
where the usual one would squeeze the road (`PATH_MIN_ARC` in `routes/roundCorners.ts`).

## Hautacam from Ayros-Arbouix

Built with `node scripts/real-track/build.mjs hautacam`, 24 Dec 2026. Same rules as Vršič, with
these choices:

- The line is the D 13 from its junction with the D 100 in Ayros-Arbouix, then the D 100 to the
  south end of the station platform: 13.66 km on the map against 13.6 km published.
- The profile is the 2025 stage chart, kilometre by kilometre (456 m to 1,520 m). The shape inside
  each kilometre is IGN's LiDAR HD (`lidarhd-fr` in `roadheight.mjs`), limited to 14 %: ramps up
  to 13.7 % and a dip at Artalens. RGE ALTI, the older model, is no use for this road: it shows a
  30 % ramp and a 12 % drop that are not there. PJAMM quotes 18.5 % for the steepest 100 yards;
  the survey does not show it.
- **The top** (`loopVia`): the ride circles the paved station platform (308 m, about 9 m radius at
  the far end) and rejoins the D 100 211 m below the finish, then goes down the way it came. OSM
  maps the platform as an area with no way across it, so the guide points and the platform's
  outline were read off IGN's aerial photo. The loop takes the survey's height plus the road's own
  correction beside it; an even slope had put it 6 m below the road next to it.
- **The platform** is a `paved` lot: tarmac from the asphalt's edge at the road's height.
- **Villages:** Ayros, Arbouix, Souin, Artalens, Saint-André. OSM maps so many houses at Arbouix
  and Artalens that they came out as towns with flats and traffic lights; `RURAL` in
  `buildings.mjs` keeps them farms along a country road, as in street imagery.
- **Tunnels:** none. **Bridges:** two short stream bridges (16 and 14 m), from OSM.
- **Walls and rails:** no guardrail on the open upper road. The rules had put retaining walls at
  seven places above km 8.7; street imagery (Sept 2024) shows grass, bracken or heather banks at
  the five that could be seen, so `fixes.noWalls` takes them all out. At km 12.1 and 13.2 the
  imagery did not load: not checked. One low stone parapet at km 9.6.
- **After the first ride (26 Dec 2026)**, in `climbs.json`, tested in `world/hautacam.test.ts` (street
  imagery of Sept 2024 agrees with all four):
  - Rock on the left (`crags.gates`): a low bank at 1.04-1.23 km, about 3 m, and a cut face at
    2.55-2.68 km, 4-5 m. `crags.openRoad`: rock at a few set places does not take the summit crowd
    and the parked motorhomes off the road, as a `crags` entry otherwise does.
  - The 2.15 km bend is in the woods: the invented farm's windmill and the farmhouse mapped there
    are out (`fixes.noBuildings`, which also takes out Souin's one house on the right). A building left out
    still draws its random numbers (`Site.ghost`), so every other house on the climb is the one that
    stood there before.
  - Souin's right side: a village's ground is held level about 90 m out on both sides, which hid the
    valley. `fixes.openSides` leaves that out on one side, and `survey` takes the slope up to the
    road's edge: 4 m down at 10 m out, 10 m at 25 m, 34 m at 90 m.
  - A stone parapet (`rails` of kind `stone`, `stoneParapet`) runs 3.20-3.51 km. The real one is
    solid masonry in parts (3.24 and 3.36 km), stone posts with rails in others (3.30, 3.42 and
    3.48 km), and a wooden rail before the village (3.16-3.20 km).

## Passo Fedaia from Caprile

Built with `node scripts/real-track/build.mjs fedaia`. Same rules as Vršič, with these choices:

- **Line:** the SP563 from the SR203 junction in Caprile, then the SP641 to the pass, 13.98 km on the
  map to the summit by Rifugio Fedaia (published 14.0). The ride does not use the old road through
  the Sottoguda gorge (walkers only). The summit is 25 m before the short tunnel, so that the arch
  does not stand in its mouth. OSM's saddle node is 160 m earlier; laid to that one, the published
  heights drift 10-18 m off the survey.
- **Profile:** CyclingCols, a height every 500 m (1,002 to 2,057 m). Timed from 0.5 km (Savinèr): the
  first 500 m are 1.4 %. `lidar` shapes the road between those heights from the Veneto's 5 m survey
  (`veneto-it`, tiles listed in `data/veneto-lidar5-tiles.json`), at most 15 %. The published heights
  win where the two differ: at 7.8-8.1 km the survey is up to 13 m lower (a real dip before the
  gallery that the chart smooths out), so the game's road is almost level there.
- **Survey holes** up to 90 m along the road are carried straight; bridges, tunnels and `covered=yes`
  galleries too. The survey measures a gallery's roof as ground, so its cells go down to the road.
- **Top:** a real loop (`loopBack` + `loopTurn`): through the 21 m tunnel, an 8 m half circle on the
  junction behind it, back on the old road outside the rock, eased onto the main road over 22 m.
  `track.turnAt` is where the way out ends, so `works.mjs` finds the tunnel past the summit.
- **Ground:** 10 m grid within 3 km of the road. The survey ends at the regional border on the pass;
  TINITALY (10 m) goes on from there, moved onto the survey's height along the seam and faded over
  400 m (`fillFrom`). `realHill`: the ground under bridges and over tunnels is not pulled to the road,
  which keeps the gorge under the bridge at 7.04 km its real 54 m deep.
- **Water:** the Cordevole and the Pettorina, and Lago di Fedaia. No small mountain streams.
- **Barriers** (`roadside`): OpenStreetMap's guard rails and walls at 11.3-12.2 km, the rest from
  street-level images: steel rail on the drops, low pale stone walls on the uphill side. No retaining
  terraces at 13.34-13.62 (right).
- `turfSlopes` (as on Monte Grappa) keeps the steep mapped meadows green, and `closedTurf` keeps the
  generated rock knolls 150 m above the treeline: they made the green slopes under the pass grey.
- Left out, on a slope in the survey: five car parks (listed in `data/osm/fedaia-places.json`).
- **After the first ride (26 Dec 2026)**, in `climbs.json`, tested in `world/fedaia.test.ts` (street
  images checked for each):
  - Start: Caprile's park between the road and the Cordevole, 112-220 m left (`fixes.parks`). Up to
    378 m the houses on that side stand across the river, alone (`fixes.setBack`): their plots and drives
    ran over the water to the road.
  - The river: two false cells in the survey (976 and 993 m, 180 m right of the first bridge) had sunk
    it 12-17 m all through Caprile, since a river never rises. `fine.mend` in the build config gives such
    cells the mean of their neighbours.
  - Stone walls (`fixes.walls`) with the survey's slope behind them (`fixes.survey` with `bank`): right
    1.17-1.83 km (3.6 m, then 1.6 m under Rocca Pietore, whose houses on that side stand up the slope),
    left 6.43-6.48 km, right 13.36-13.97 km. No crowd rails where a set wall stands.
  - Rock right 2.80-2.90 km (`crags.gates`, `openRoad`). A `survey` stretch behind rock needs the same
    `pitch` as the stretches it meets: `pitch` is averaged along the road, and one without it lay flat.
  - Col di Rocca starts at 3.5 km (`fixes.townFrom`, its houses before that in `noBuildings`); the left
    side falls away from 3.1 km (`openSides`, `survey`) behind a steel rail.
  - The tunnel at 7.06 km: a bridge runs straight into it, so no sample of the approach lay between the
    two, `findPortals` found no portal and the ground stood across the opening. The portal is now also
    where a bridge meets a tunnel; the gorge's side under the deck stays (`mouthOverGorge`).
  - No farm and mill at 7.89 km. Steel rails at 8.70-8.77 (both), 10.10-11.14 (left), 12.80-13.24 (both).
  - Every other house is the one that stood there on the ride: `routes/real/keptDraws.json`, below.

**`keptDraws.json`: a road's houses stay the same when its fixes change.** Towns, yards and farms draw
from one row of random numbers, so a park, a slope or a house moved early on changed every house after
it, all the way up. `Site.mark(name)` names a place in the building plan (each town, each mapped house,
the country houses, the farms). For a road in this file the numbers go on from where they stood at that
place before its fixes. To add a road: run `buildScenery` on the version that was ridden, before any
edit, and save `site.marks` under the route's id. If its towns are mapped again
(`buildings.mjs --fetch`), take the road out or record it anew.

## Sella Ronda after the first ride

27 Dec 2026 (Aljaž): ground rising beside the road, longest on the right at 12.12-12.43 km, and a gondola
at 28.95 km whose cabins went through the slope. A scan of the lap (cross-sections every 10 m, both sides, 7-62 m
out, compared with the height grid) found 214 mounds over 1.2 m, up to 8 m, all from three rules:

- the ground started from the mean height of the hairpin legs nearby, metres over the lower one;
- the bank between two legs also rose outside the bend's mouth, toward a leg 45 m off;
- the rock cut's bank was laid on top of a hillside that already rises by itself.

`scenery.legGround` corrects all three. What is left are swells of 2-2.8 m, 30-40 m out, mostly on the flat round
Corvara, a pond's bank at 37.5 km and the slope between two legs at 46.03 km. The houses are kept by
`keptDraws.json`, the stone blocks along the road by `fixes.rails`; the retaining walls that held up a mound went
with it. Lifts: `scenery.liftCuttings`, `docs/WORLD_OBJECTS.md` → "Ski lifts". Do not run `route-meta.mjs` for this
route without need: it moves the towns by 1-2 m, and the houses with them.

From the same ride, the climb to the Passo Sella (test: `sellaRondaRide.test.ts`):

- 41.09 km: the SS48 from Canazei, two mapped ways through `keepRoads`.
- 42.32-42.92 km, right: `fixes.walls`, 2.4 m of brown stone, with `fixes.survey` so the real slope rises behind it.
- 44.98-45.02 km, left: a `crags.gates` rock, 6 m; `crags.open` keeps the motorhomes and the summit crowd.
- 45.33-45.44 and 45.78-45.87 km, left: `fixes.drops`, 18 and 24 m deep, with a metal rail and `noWalls` (the rules
  put masonry on such an edge). These depths are chosen for the look, not surveyed. At the start of the second one
  the road's own lower leg is 16 m away, so the drop there is only 5-13 m.

`fixes.drops` (`TerrainField.fallAway`) only lowers. The brink is 2.4 m from the asphalt, the face falls 1.5 m per
metre, and every road nearby holds the ground up with a cone, so no other leg is undercut. A leg on the other side
of the ridden road is left out of that, or it would push the brink out. `reach` is where the hillside is its own
again: keep it short above another leg. Set the rail a few metres past both ends, or the rules lay a short row of
stone blocks there. Compare the stone blocks on the neighbouring bends before and after, and set lost ones back.

## Col du Galibier from Valloire

Built with `node scripts/real-track/build.mjs galibier`. Same rules as Vršič, with these choices:

- The line is the D 902 from the centre of Valloire to OpenStreetMap pass node 5541498001 (2,642 m). It stops at the pass. The file is that chain only. The Tunnel du Galibier is tagged `bicycle=no` and is not in it. The last kilometre is the D 902 B, the open road over the top.
- The published profile is the cols-cyclisme chart from Saint-Michel-de-Maurienne, cut at "Valloire (centre)": 18.02 km, 1,406 m to 2,642 m. After the corner rounding the line is 17.93 km, half a percent short. On a full kilometre the gradient stays within 0.4 points of that profile. The 30 m terrain is about 8 m off along the climb, so it is used for the mountains and not for the slope.
- There is no published numbered hairpin series. Signs count down, on the sharp bends of this line only. The lacets start above Plan Lachat. The last of them are on the open road above the tunnel.
- The turn at the pass and the turn in Valloire are the same small balloon as Vršič, so the ride comes back down this road and can climb it again.
- Towns, measured from the valley end: Valloire on the opening street through the second roundabout, Plan Lachat where the guidepost stands (about 9.6 km, 1,967 m), and Les Granges du Galibier (about 13.7 km, 2,300 m).
- The summit parking is the OpenStreetMap gravel polygon beside the pass.

## Passo Giau from Selva di Cadore

Built with `node scripts/real-track/build.mjs giau`. Same rules as Vršič, with these choices:

- The line is the SP 638 from Via IV Novembre in Selva di Cadore to OpenStreetMap pass node 141490497 (2,236 m). It stops at the pass. The north side, toward Pocol and Cortina, is not in the file.
- The timed climb starts 30 m down Via IV Novembre from the junction where the SP 638 leaves the valley road. OpenStreetMap measures 9.76 km from that junction to the pass, 9.74 km after the corner rounding. The cols-cyclisme drawing is 10.12 km, from 1,314 m to 2,236 m, 922 m of climbing. The ridden climb stays inside 4% of that drawing, and the gain is the published 922 m. On a full kilometre the gradient stays within 0.8 points of the drawing. The 30 m terrain is about 14 m off along the road, so it is used for the mountains and not for the slope.
- The 29 tornanti are numbered down, 29 on the way out of the village and 1 at the last bend before the pass. The bends stay as mapped (`minRadius: 0`). The three avalanche galleries are the `tunnel=yes` ways on this line; `works.mjs` builds them as galleries (`GALLERIES`), after the published descriptions ("3 gallerie per la protezione dalle valanghe", it.wikipedia; "three short avalanche galleries", PJAMM).
- The turn at the pass and the turn on Via IV Novembre are the same small balloon as Vršič, so the ride comes back down this road and can climb it again.
- Towns, measured from the valley end: Selva di Cadore on the opening street (the square is about 160 m along). The pass is not a town. There is one restaurant there, the same cabin used on the cols, and the OpenStreetMap parking stays. Rifugio Fedare is beside the road at about 1,990 m. It is not a town.
- Parking from OpenStreetMap: three lots at the pass, and the lot at Rifugio Piezza (Da Aurelio) at about 2,150 m. The mountain is the limestone colours. The treeline is 2,000 m, so the forest holds to Fedare and the top is open meadow. Woods and houses are still generated.

## Passo di Gavia from Ponte di Legno

Built with `node scripts/real-track/build.mjs gavia`. Same rules as Vršič, with these choices:

- The climb is the salite.ch profile (salite.ch 004817, "Passo Gavia, da Ponte di Legno"):
  17.39 km from 1,258 m to 2,621 m, 1,363 m of climbing, 28 pieces. The chart is in the
  research sources. Its start is the village, not the SS 300. Where the SS 300 leaves the
  SS 42 it is up on the hillside (about 1,360 m) and drops into the valley, so the chart
  does not use it. The chart is 1,296 m at km 1, and that is where the streets from the
  centre meet the SS 300 (Via Trento, terrain 1,296 m). The first kilometre is 3.8 %, so
  the climb is timed from the foot of the profile (no `timedFromKm`).
- The line starts on Via Quattro Novembre in the centre of Ponte di Legno, 54 m from the
  OpenStreetMap village node, and follows the shortest legal way through the one-way
  streets (Via Undici Febbraio, Via Quattro Novembre, Corso Milano, Piazza Ventisette
  Settembre, Corso Trieste, Via Trento): 1,054 m. Then the SS 300 to the vertex beside
  OpenStreetMap pass node 828125656 (2,621 m). It stops there. The Bormio side is not in
  the file, nor is the SS 300 below Via Trento. The file holds slices of the OSM street ways.
- The chart prints marks, and the builder pins them where they are on the road (`anchors`):
  km 1 at Via Trento, Sant'Apollonia at km 5.5 (1,584 m), the tunnel from km 14.2 (2,332 m)
  to km 14.7 (2,377 m), and the pass. Between two marks the profile is stretched on its own
  and its grades are scaled, so the published height is kept at every mark. Above
  Sant'Apollonia the map and the chart agree to within metres (the tunnel is 530 m on the
  map and 500 m on the chart). Below it the road is 0.4 km longer than the chart says, so
  those kilometres ride 4 to 7 % gentler than the printed gradients. The whole climb is
  17.78 km, 2.2 % longer than published. The terrain is 14 m off along the road (rms); it
  is used for the mountains and not for the slope.
- The tunnel (534 m, `tunnel=yes`) is a real bore in the game: the mountain stays over it, the
  camera goes to first person and the bike's lamp lights the road (see "Tunnels, galleries,
  bridges and toll booths").
- There is no published numbered hairpin series. Signs count up from the foot, on the sharp
  bends of this line only. The bends stay as mapped (`minRadius: 0`).
- The turn at the pass and the turn in the village are the same small balloon as Vršič, so
  the ride comes back down this road and can climb it again.
- Ponte di Legno is the opening kilometre of streets (its OpenStreetMap houses run to
  about 1,175 m). Sant'Apollonia is the hamlet at the salite.ch km 5.5 mark: OpenStreetMap
  hamlet node 6721959292 is 18 m from the road, and its church, hotel and houses line the
  road from 5,821 m to 5,984 m (16 buildings, 10 on the street front). The other places on
  the map (Pezzo, Plazzo, Case Silizzi) are more than 100 m off the road. Rifugio Bonetta is the grey stone restaurant on the pass
  (`placeAlpineRestaurants`), and the OpenStreetMap parking there
  stays. The other lot on the pass (36 m off) and the five at Sant'Apollonia (more than
  200 m off the road) are left out (`lotMaxDistance: 25`).
- Lago Nero and Lago Bianco are the OpenStreetMap outlines. They are 183 m and 166 m off
  the road, so their water level comes from the terrain grid inside the outline (`offRoad`
  in the places file), not from the road: Lago Bianco 2,603 m (OSM 2,611 m), Lago Nero
  2,369 m (OSM 2,395 m; the 30 m terrain has it lower, and the water follows the ground
  the rider sees).
- Land cover is the usual `cover.mjs` grid (OpenStreetMap, then ESA WorldCover). The
  treeline (2,100 m) is where that grid's forest ends along this road: 90 % of the forest
  cells within 4 km are below 2,050 m, 95 % below 2,140 m. Near grid: forest 26 %, meadow
  42 %, rock 14 %, scree 11 %, glacier 3 %; OpenStreetMap decides 57 % of it. The OpenStreetMap
  answer was fetched on 30 Nov 2026.
- The snowline (2,950 m) is measured the same way: half the ice in that grid lies above
  2,960 m (10 % below 2,730 m). ISPRA's geology of the climb says only remnants of the
  glaciers are left on the higher parts.
- Rock and walls: ISPRA describes the climb's rock as mostly phyllite and mica schist, with
  less gneiss and granite. The rock tone is grey, and the retaining walls are slate, grey,
  rust and granite (`src/routes/stone.ts`). Trees: the south side is in the Stelvio National
  Park, where Norway spruce is the most common tree and larch takes over toward the upper
  edge of the forest, so the conifers are spruce_a and larch, half each. Sources in the
  climb's `sceneryNote`.
- Landmarks from OpenStreetMap: two wayside shrines within 30 m of the road. The Madonna
  delle Vette statue at the pass (node 2412974879) is 82 m off and is not placed. The
  memorial chapel 7 m from the road near Ponte dei Buoi (way 712705598, `building=chapel`)
  is not a kind `landmarks.mjs` reads yet.

## Passo del Mortirolo from Mazzo di Valtellina

Built with `node scripts/real-track/build.mjs mortirolo`. Same rules as Vršič, with these choices:

- The line starts at the Via Roma junction in Mazzo, goes through Via Mortirolo, Via
  Albertinelli, Via Pedenali and Via Valle to the "Inizio salita Mortirolo" board, then the
  road with the numbered signs and the SS 42 dir/A to OpenStreetMap pass node 6594302563.
  The shortest way (Strada per San Matteo) is 1 km short and is not the climb.
  12.25 km against the published 12.4 km (1.2 % short). The data is from
  api.openstreetmap.org (map call), 22 Dec 2026, stored as slices of the ways.
- **Hand-placed houses** (`houses`, [metres up the road, side]): three at km 3.90 to 3.99,
  asked for by the player where the map has no building. `track.places.houses`, built with
  their yards by `placedHouses` in `world/settlement.ts`.
- **Hairpin signs** stand where OpenStreetMap maps the real boards (`hairpinBoards`,
  `data/osm/mortirolo-tornanti.json`): 33 at the foot, 1 near the top. Board 31 is not mapped
  and stands on the sharpest bend between 32 and 30. `track.hairpinSigns` overrides the
  bend finder (`findHairpins`), so another road with mapped boards gets the same.
- **Streams** (`streams`, `data/osm/mortirolo-water.json`, `rivers.mjs`): the mapped streams
  and the Adda within 400 m (`streamReach`), drawn as `places.rivers`. Ways mapped in a
  tunnel are left out of the file. None comes nearer the road than about 70 m, so most are
  hidden in the woods.
- **Pantani's monument** (`monument`): at its OpenStreetMap place, drawn in
  `mappedPlaces.ts` (a stone block, the name and a steel cyclist; not a copy of the real one).
- No tunnels, galleries or bridges are mapped on the line. Mazzo is built from its mapped
  buildings. Rock: grey (Scisti di Edolo). Treeline 2,050 m, measured from the land cover.
- Up and down are the same road, with the usual balloon turns.

## Col de la Madeleine from La Chambre

Built with `node scripts/real-track/build.mjs madeleine`. Same rules as Vršič, with these choices:

- The line is the D 213 from the centre of La Chambre, where OpenStreetMap places the town
  on Grande Rue, to pass node 239981829. It stops there. The north side toward La Léchère is
  not in the file. The quieter road through Montgellafrey is a different road and is not
  included. The valley road below the town, the D 927 at the Carrefour de la Madeleine, is
  not on the ride.
- The summit node is tagged 1,993 m. The cols-cyclisme drawing used for this climb runs
  19.39 km from 495 m to the 2,000 m sign, 1,505 m of climbing. OpenStreetMap measures
  19.37 km between those two points, 19.33 km after the corner rounding (0.3 % short), so
  no `anchors` are needed. On a full kilometre the gradient stays within 0.2 points of that
  drawing. The first kilometre is 6.7 %, so the climb is timed from the foot (no
  `timedFromKm`). The 30 m terrain is about 29 m off along the road (rms), and its height at
  the pass node is 1,991 m, so it is used for the mountains and not for the slope.
- The bends stay as mapped (`minRadius: 0`). There is no published numbered hairpin series.
  Signs count up from the foot, on the sharp bends of this line only (29 found). One way on
  the road is tagged `tunnel=avalanche_protector`, about 8 km up; it is drawn as a 23 m
  avalanche gallery (see "Tunnels, galleries, bridges and toll booths").
- The turn at the pass and the turn in La Chambre are the same small balloon as Vršič, so
  the ride comes back down this road and can climb it again.
- Towns, from the OpenStreetMap buildings (`buildings.mjs`), measured from the valley end:
  La Chambre (houses to about 1.0 km), Saint-Martin-sur-la-Chambre (1.0-2.0 km), La Côte
  (about 3.5-3.7 km, 772 m, the point labelled on the drawing), Maisons Puges (4.5-4.8 km,
  14 buildings), Montoudras (5.2-5.4 km, 27), Le Planet (9.4-9.5 km, 25), l'Épalud (about
  10.4-10.7 km), Saint-François-Longchamp, the resort street, 13.5-14.6 km, and Les Perelles
  above it (15.1-15.4 km, 32). The four hamlets were added on 30 Nov 2026: each is an
  OpenStreetMap hamlet node 10-29 m off the D 213 with houses along the road, and without a
  town their houses were not drawn. The pass is not a town.
  OpenStreetMap's La Banquise 2000 and Le Chalet d'Augustine stand beside it
  (`landmarks.mjs`), and the summit parking is the OpenStreetMap polygon beside the pass.
- Land cover is the usual `cover.mjs` grid, OpenStreetMap then ESA WorldCover. The first
  build was WorldCover only (every public Overpass server answered 502/504 that night); the
  OpenStreetMap layer was added on 30 Nov 2026. 84 OSM areas imported from CORINE (among
  them the woods above l'Épalud) are left out as usual. Near grid: forest 49 %, meadow 37 %,
  rock 5 %, scree 3 %, built 3.5 %, water 0.5 %, scrub 0.5 %, cliff 0.3 % (148 OSM cliff
  lines); OpenStreetMap decides 51 % of it. Most of the new rock is OSM's bare rock on the
  crests above 2,200 m, more than a kilometre from the road, which WorldCover had called
  grass (2,200-2,400 m: rock 3 % → 19 %). Within 4 km of the road, by height: 55 % forest
  at 400-800 m (La Chambre, its fields and the valley floor), 92 % at 800-1,200 m, 77 % at
  1,200-1,600 m, 46 % at 1,600-1,800 m, 3 % at 2,000-2,200 m (85 % meadow). The treeline
  (1,750 m) is where that forest ends: 90 % of the forest cells are below 1,720 m, 95 %
  below 1,830 m. The open slopes above it are pasture.
- The rock is dark shale (`rockTone: 'dark'`). The D 213 climbs the Bugeon valley, which
  follows a band of soft Upper Lias and Middle Jurassic clay shales; on the slopes the road
  crosses, Aalenian clay shales prevail, in bands that are more or less limy. The Lauzière's
  granite and gneiss are on the far (west) bank. Source: geol-alp.com (Maurice Gidon), pages
  "Maurienne : rive droite" and "Col de la Madeleine, vallée du Bugeon". The retaining walls
  are built of the same: slate for the shales, grey for the limier bands (`stone.ts`).
- Trees (`scenery.trees`): spruce (`spruce_a` twice, `spruce_b`) and beech. The ONF
  management plans of the four communal forests along the road are mostly broadleaf low
  down and mixed higher up: La Chambre oak 73 %, Saint-Martin-sur-la-Chambre ash 68 %,
  Montaimont (396 ha, the largest) spruce 36 %, ash 35 %, silver fir 9 %, maple and beech
  7 % each, larch 1 %, Saint-François-Longchamp sycamore maple 48 %, spruce 20 %. The spruce
  models stand for spruce and fir; beech stands for ash, maple and oak (there are no models
  for them). Larch, in the default alpine set, is left out. The game still puts broadleaf
  trees only below about 1,100 m (`terrainChunk.ts`), so the maple and ash up to the resort
  are drawn as spruce: there is no per-road hint for a higher broadleaf belt yet, and
  `broadleaf: true` would drop the spruce altogether.
- Ported in Nov 2026 from the first Madeleine branch, which had its own 10 m tree-cover
  format (`worldcover.mjs`); that format was replaced by `cover.mjs` and was not brought
  over. The road line, places, towns and checks are the same.

## Tre Cime di Lavaredo from Misurina

Built with `node scripts/real-track/build.mjs trecime`. Same rules as Vršič, with these choices:

- Ported from the first Tre Cime branch (`feature/real-road-tre-cime`, Nov 2026): its
  OpenStreetMap line, lakes and parking, the real loop at the top and the scenery values. That
  branch took the road height from the Regione del Veneto LiDAR survey (DTM 5 m) and added a
  10 m terrain grid. The Veneto geoportal (idt2.regione.veneto.it) did not answer when this
  port was built (30 Nov 2026), so this road follows the house rule like the others: the
  published profile for the road, Terrain Tiles for the mountains. The LiDAR reader
  (`lidar.mjs`) is still on that branch.
- The climb is the salite.ch profile 006309 ("Tre Cime di Lavaredo (Rif. Auronzo), da
  Misurina"): 7.2 km from 1,761 m to 2,333 m, 18 pieces read off the chart (the height is
  printed at every break). The Giro gives the same 7.2 km (547 m, up to 18 %). The
  cols-cyclisme drawing used before (7.89 km to 2,349 m) starts further down the lake and
  tops out above the paved road.
- The line is the SP 49 (Via Monte Piana) from its south end in Misurina along the lake,
  Via Monte Piana up past Lago d'Antorno, the Strada per il Rifugio Auronzo (the toll road)
  and Forcella Longeres to the hut. The profile starts where Via Monte Piana leaves the lake
  road at the north end of the lake, 1.13 km into the ride; the lake road is section 0. OSM
  measures 7.12 km from there to the hut, 1.1 % short of the chart.
- The chart's marks sit where they are on the map: Camping Alla Baita at about 0.38 km, the
  plateau by Lago d'Antorno at 1.39 km (its bus stop is at 1.41 km), the hut at the end. Only
  the toll gate disagrees: the chart prints it at 2.44 km and 1,847 m, OSM's booth is at
  2.27 km, where the road is 1,854 m (OSM's guidepost there says 1,851 m). No `anchors`.
- Timed from km 0.39, the campsite: the first 400 m run 1 % down along the shore (see
  "Where the timed climb starts").
- The top is the real one-way loop (`loopBack`): up Forcella Longeres to Rifugio Auronzo,
  where the climb ends at 2,333 m, then back through the car-park aisles to the junction
  below the hut (331 m) and down the same road. The loop has no published profile: its height
  runs evenly from the hut to where it rejoins the road, 2,309 m (7.4 % down). It is not timed.
  The bottom turn, in Misurina, is the usual small balloon.
- The terrain is 9 m off the road along the climb (rms); it is used for the mountains and not
  for the slope. At the hut the 30 m tiles are 24 m under the published height, and the ground
  near the road is pulled onto the road as on every road.
- The lake road (section 0, below the published profile) has its height from the Regione del
  Veneto LiDAR survey (`runIn: 'veneto-it'`, 28 Dec 2026): about level, 1,749 to 1,751 m along the
  shore, then up to the profile's 1,761 m (the survey reads 1,760 m there). The 30 m tiles had made
  a dip to 1,744 m and a hump to 1,766 m out of it. The ground round the lake is the survey's too
  (`lakeGround`: 120 m past the shore, blended out over 280 m; the tiles were up to 36 m off).
  The climb and the ground along it are unchanged. The nine tiles came from the first branch's
  download.
- Lago di Misurina and Lago d'Antorno are the OpenStreetMap outlines, their water by the rules
  in "Lakes: the water and the shore": 1,748.2 m and 1,864.5 m. The survey has them at 1,747.6 m
  and 1,867.8 m (OSM says 1,754 m for Misurina).
- Parking: only the lots within 25 m of the road or the loop (`lotMaxDistance`), among them
  Rifugio Auronzo P1 and the lay-bys along the toll road. P2-P4, further off, are left out.
- Misurina is a town only as its OpenStreetMap houses (`buildings.mjs`; a generated street
  put apartment blocks on the shore): the hotels and houses along the lake road, 105-969 m
  from the valley end, 60 buildings, 37 houses, 27 on the street front, so it is built as a
  village of houses and yards (29 in the game). Through the middle of the street the lake
  meets the road on the right, and the street-front houses there are all on the left. Albergo Dolomiti at
  the junction and the campsite are outside the street. `landmarks.mjs` adds Rifugio Auronzo,
  Ristorante Alla Baita by the campsite and a wayside cross at the foot. The hut stands inside
  the one-way loop, whose lane runs along its south wall; at its mapped size (27 × 23 m) it
  has no room beside a 7.6 m road, so it is drawn a step smaller (`planLandmarks` tries
  smaller down to 0.75 before leaving a hut out; here 1.05, about 22 × 16 m). The toll booth
  is OSM's (3.40 km), drawn with its barrier up (`works.mjs`).
- There is no published numbered hairpin series. Signs count up from the foot on the sharp
  bends; the builder finds 10 bends over 120°. The bends stay as mapped (`minRadius: 0`).
- Land cover is the usual `cover.mjs` grid, OpenStreetMap then ESA WorldCover. The first build
  was WorldCover only (Overpass down); on 1 Dec 2026 the one-query answer still timed out on
  every server, so the same query was fetched from maps.mail.ru in 3 × 3 tiles (the slow ones
  again in 2 × 2), merged by element id into `data/cover-cache/osm/tre-cime-misurina.json`,
  and `cover.mjs` built from that cache. OSM decides 93 % of the near grid: forest 45 %, rock
  19 %, mugo scrub 14 %, meadow 11 %, scree 10 %. By height: 68 % forest at 1,600-1,800 m,
  59 % at 1,800-2,000 m (21 % mugo), 14 % at 2,000-2,200 m (rock 27 %, mugo 29 %), none above;
  within 800 m of the hut 50 % rock and scree, 19 % mugo, 29 % grass (WorldCover alone had
  59 % grass and 8 % forest there). The treeline (2,000 m) is where that forest ends: 90 % of
  the forest cells within 4 km are below 1,975 m, 95 % below 2,020 m. No `screeLine`: the
  stone at the top is mapped, so the grass between it stays grass.
- Scenery hints (`climbs.json`, sourced in `sceneryNote`): pale dolomite (`rockTone`), the
  Dolomia Principale of the Tre Cime; trees larch, larch and the high-altitude `spruce_b`
  (the Drei Zinnen park's lower slopes are larch, spruce and mountain pine woods and larch
  meadows; the mountain pine is the `mugo` on scrub cells); snowline 3,000 m, the snow line
  given for the Alps. The retaining walls are limestone and cream (`stone.ts`), like Giau.

## Mangart Saddle from Log pod Mangartom

Built with `node scripts/real-track/build.mjs mangart`. Same rules as Vršič, with these choices:

- Replaces the old generated `mangart-predel-junction` entry (the Mangart road from the Predel
  junction only). The climb is now the whole ride from Log pod Mangartom, 17.4 km from 645 m to
  2,084 m, joined from two cols-cyclisme charts at the junction (1,084 m): chart 1961 from Log
  up road 203 to the junction (km 0-5.19), chart 2491 from the junction to the saddle. Chart
  2491's own lower part (4.4 km at 1-3 % from 597 m) is another road and is not used. Both
  charts are in `sources`; the join is in the research file's `notes`.
- The line: road 203 from Log (the village node is `climbStart`), over the Predel viaduct
  (Viadukt Predel, 106 m, `bridge:structure=arch`, the concrete arch that replaced the bridge
  the 2000 landslide took; 85 m arch, 60 m over the gorge, `BRIDGE_FACTS` in `works.mjs`), then the Mangart road (Cesta na Mangart, ref 902) to the saddle.
  One `anchor` pins the junction (km 5.19) to its map point, so the lower chart holds exactly.
- OSM is shorter than the chart on the Mangart road: the chart gives it 12.2 km, every mapped
  way of it (the ring at the top included) adds up to 11.7 km, and the ridden line is 11.0 km.
  The heights stay the chart's, so the climb is 16.1 km on the road (7.5 % short of 17.4) and
  the Mangart road rides about 9 % on average where the chart prints 8.3 %. `data.test.ts`
  allows 8 % for this road only (`LENGTH_TOLERANCE`) and says why.
- The summit is the chart's 2,084 m (house rule: the profile wins). Wikipedia gives the saddle
  2,072 m and the road 2,055 m; the 30 m terrain says 2,029 m at the road's top. The terrain
  is 23 m off along the road (rms), so it is used for the mountains and not for the slope.
- The top is the real one-way ring under the saddle (`loopBack`, `skipWays`): 994 m up to the
  top of the road and 699 m back down to where it rejoins, then down the same road. `skipWays`
  keeps the path search from riding the return leg the wrong way up. The ring has no
  published profile: its height runs evenly back down (2,084 to 2,010 m, 10.6 %). Not timed.
- One way on the upper road (OSM 691384316, 592 m, about 15.2 km up) is tagged `access=no`
  with a lift gate: the road is closed beyond about km 9 since the June 2026 notice. The game
  rides it anyway, as the road was built.
- Five unlit rock tunnels on the Mangart road (OSM `tunnel=yes`): 137 m at 9.9 km, 283 m at
  11.0 km, 35 m at 11.8 km, 183 m at 12.1 km, 133 m at 14.4 km (metres along the track, from
  Log). The toll booth is OSM's node, 8.26 km, left of the road. A second barrier stands just
  past the top parking (OSM lot at 15.21-15.23 km), 15.24 km: OSM maps none there, so it is placed by hand
  (`EXTRA` in `works.mjs`, with a `note`; asked for in Dec 2026). Bridges: 50 m at 1.24 km,
  26 m, the viaduct, and two short ones on the Mangart road. There is no bridge near 12 km:
  what looked like one was the road at 11.54 km crossing 22 m over the second tunnel on a
  thin fin of ground; it now runs on the mountain over the tunnel (see "Ground over tunnels
  and galleries").
- The steepest bit: climbfinder gives "steepest 100 m 18.8 %", but no published source says
  where it is, and the charts the climb is built from print 0.5-1.1 km averages. The game
  does not invent a ramp to show it (house rule: gradients only from published profiles).
- The real road is 3.5-4 m wide; the game's is 7.6 m, so the bores are sized to the game's
  road (`BORE_HALF`), not the real ones (about 4 m wide, 2.2 m `maxheight`).
- 20 bends over 120° are found; there is no published numbered series (`hairpinsKnown: false`).
  Signs count up from the foot. The bends stay as mapped (`minRadius: 0`).
- Log pod Mangartom is built from its OpenStreetMap houses (`buildings.mjs`: 176 buildings,
  131 on the street front, 19-1,362 m from the valley end). Strmec na Predelu, the hamlet
  under the Predel road (OSM node 89237561, 19 m off the road at 4.75 km), is a town too
  (4,555-4,902 m, 31 buildings, 30 houses on the road): it tells the rider where they are.
  Real towns get no tower block (one 40 m tower stood over Log pod Mangartom). `landmarks.mjs` adds three wayside
  shrines and crosses beside the road (the mountain hut at the saddle is further than 180 m).
- Land cover: OpenStreetMap then ESA WorldCover. Overpass timed out on the one query for the
  first build (WorldCover only); the rebuild on 8 Dec 2026 got the answer from maps.mail.ru.
  OSM decides 68 % of the near grid: forest 59 %, meadow 26 %, scrub 5 %, rock 5 %, scree 4 %,
  cliffs 1 %. Treeline 1,600 m, measured from that grid (90 % of the forest cells within 4 km
  below 1,556 m, 95 % below 1,658 m). Biome limestone, as Vršič. No rock tone or tree models:
  no source read names them (`sceneryNote`).

## Lagos de Covadonga from Soto de Cangas

Built with `node scripts/real-track/build.mjs covadonga`. Same rules as Vršič, with these choices:

- The line is the AS-262 from the junction in Soto de Cangas to Covadonga (6.2 km), then the CO-4 to the end of the paved road past Lago de la Ercina (18.9 km in all). The road file was cut from the OpenStreetMap API on 22 Dec 2026 (Overpass was down), ways sliced to the ridden part; lakes, parking, rivers, buildings, landmarks, objects and ground types came from the same API.
- The published profile is the cols-cyclisme chart (16 km, 78 m to 1,092 m) and names no start point on a map. Lined up against IGN's 5 m heights it fits best 0.4-0.7 km past the junction (rms about 10 m), so it is pinned from road km 0.6 to km 16.6. The road measures 15.96 km there against 16.00 published. It is timed from km 5 of the profile, about 600 m below the basilica, to the end of the road at Lago de la Ercina: 13.3 km.
- **Past the profile the height is surveyed, not published** (`lidarTail`): the last 2.3 km follow IGN MDT05 (5 m), smoothed over 80 m: 1,092 m up to 1,103 m, down to Lago Enol at 1,066 m, up to Ercina at 1,115 m. They are part of the timed climb (`tailInClimb`; `kmGrades` 17 to the end in `climbs.json` are these measured heights). With the finish at 1,092 m the ride counted as on its way back for 2.3 km, so the mini map painted the return leg's colours over the road still being climbed.
- The "Mirador de los Canónigos" car park was left out of the places file (asked for, Dec 2026). No farm tractors (`tractors: false`); village houses set back from the road get no drive or hedged plot (`backGardens: false`), which striped the fields of Soto.
- The near terrain grid (25 m, within 4 km) is MDT05 too (`lidar: 'ign-es'`); the far grid is Terrain Tiles.
- **Rivers** (`streams`, `rivers.mjs`): OpenStreetMap rivers and streams within 220 m, as `track.places.rivers`. Water heights are sampled from the road's own near grid and only fall downstream. Widths are the way's `width` tag, else 9 m for a river and 3 m for a stream.
- One 27 m tunnel at 2.5 km and two short bridges on the AS-262. The CO-4 has none.
- The bends stay as mapped (`minRadius: 0`). The balloon turns at both ends mean the ride comes back down this road.
- The basilica and the Santa Cueva chapel with its waterfall (`world/covadonga.ts`) stand at their OpenStreetMap positions. The models are low-poly likenesses, not surveys; the end of the nave the towers stand on was not checked against photos.
- No boats on Lago Enol or Lago de la Ercina (`boats.ts`): they are in the national park.

## Sa Calobra (Coll dels Reis)

Built with `node scripts/real-track/build.mjs calobra`. Same rules as Vršič, with these choices:

- The line is the Ma-2141 from Port de Sa Calobra (the up leg of the port's one-way loop) to
  140 m past the Coll dels Reis, where the last way in `data/osm/sa-calobra-road.json` is cut.
  The turnaround at the pass and at the port is the usual small balloon.
- The profile is cols-cyclisme's 9.39 km, 62 to 731 m. The mapped road below the pass gives 9.36 km.
  OSM tags the pass node `ele=682`; the elevation data (724-726 m) agrees with the profile, so
  the profile wins.
- The 665 m from the port to the profile's foot take their height from Spain's MDT05 (`runIn`):
  23 m at the start, 66 m at the foot, shifted to meet 62 m. The 30 m tiles put the port at 49 m.
- The climb is timed from the port (`climbFromStart`: the run-in is part of section 1), so
  `climbs.json` describes 10.03 km from 23 m, its per-km figures taken from the built road.
  `build.mjs` still builds from the published profile in the research file.
- The sea is the OpenStreetMap coastline (`sea`, as on the real routes).
- Three short bridges from `works.mjs`. OSM also tags a 28 m tunnel 2.5 km in; the road is open
  there (`NOT_TUNNELS`).
- **The knot (Nus de sa Corbata).** The road turns round and passes under its own 13 m bridge,
  about 540 m below the pass; the two are 10 m apart in height. The nearest road in plan is as
  often the deck as the road below, so `TerrainField.underOwnBridge` sets the ground there by
  the road below. With `underpassArch`, `buildKnotArch` (`roadWorks.ts`) draws the masonry
  arch and its long wing walls, and no earth bank is left in front of them.
- The near terrain is MDT05 on a 10 m grid within 1.5 km (`fine`). The road's gradient is
  still the published profile.
- Car parks between two road levels more than 8 m apart are left out (`lotMaxSpread`), and any
  at the pass (`noLotAtSummit`).
- **Rock at the road** (`crags`, `world/crags.ts`): placed from measurements, not by a rule in
  the game. `node scripts/real-track/crags.mjs sa-calobra` reads MDT05 beside the road every
  5 m on each side, and the cliffs OpenStreetMap maps (`data/osm/sa-calobra-walls.json`). A face
  stands where the ground rises 4.1 m or more 4 m from the edge (3.1 m from 2.5 to 8.5 km, 2 m
  beside a mapped cliff; `rise` and `mid` in the script), as high as the slope behind it, never
  inside a hairpin (or within 20 m of one), smoothed along the road and tapered over 15 m at each
  end: about 5.3 km of roadside, median 7.5 m, at most 15 m (`routes/real/crags.json`). The
  lower threshold mid-climb was set by eye after a ride: the strict rule left too little rock.
  What the real road has and the data does not is set by hand (rides, 2026-12-23): `set` and
  `clear` in the script (rock on the left only from 3.45 to 3.58 km, none on the right at
  7.21-7.34), and `gates` in `climbs.json`: sa Bretxa (OpenStreetMap node, 2.67 km, its right
  side running on to 2.74), smaller passages at 2.94 and 3.23 (their right sides running on to
  2.99, past the little bridge, and 3.29), 4.24, 5.56 and 5.65 km, and the cutting at the Coll
  dels Reis. The ground rises behind
  each face, so it is the hillside's own edge. Signs move in front of the rock; walls, fences,
  props and buildings are left out where it stands (`TerrainField.inCrag`).
  `tightVerge` lets the ground fall from just past the verge, not from
  a 28 m shelf. `cliffProps: false` drops the generic cliff models and scree patches.
- Also: timber rail on the drops (`roadside`), stone rather than metal on the bends, bushes
  instead of most trees from 4.9 to 6.1 km and from 6.5 km up (`scrubSpans`), in the ground's own
  colour (`bushTint`), no summit crowd barriers.
- **Set places** (`fixes` in `climbs.json`), from rides on the real road; do not undo them on a
  rebuild. Take out only what a ride named, at the distances it named; everything else stays. No
  retaining walls at 6.41-6.49 (left), 7.44-7.50 (left), 7.86-7.92 (right), nor the two that grew
  beside those changes (2.90-2.93 and 7.29-7.50, right), with a few bushes on the first three.
  Only a wooden rail on the left at 6.00-6.38 and 7.20-7.36; only the stone blocks at 8.99-9.06
  and 9.21-9.28. No parking sign at 2.7-2.8. Flat ground at 7.20-7.34: the field's blend of a
  higher switchback raised a mound there that the survey does not have.
- Ground: `mediterranean` with `limestone` rock, as on the Sóller and Valldemossa real route.
- Land cover: OpenStreetMap and ESA WorldCover.

## Cime de la Bonette from Jausiers

Built with `node scripts/real-track/build.mjs bonette`. Same rules as Vršič, with these choices:

- The line is the D64/C1 from Jausiers over the Col de la Bonette (2,715 m) and up the one-way
  ring round the Cime to its high point, 2,802 m: 23.28 km on OpenStreetMap, 24.0 on the chart
  (3 % shorter, so the chart's kilometres are squeezed by that much). Bends stay as mapped
  (`minRadius: 0`).
- The top is the real ring (`loopBack`, `skipWays`): down the south side 876 m, back to the col,
  then the same road down to Jausiers. The bottom is the usual small balloon.
- Heights: the published kilometres, with the shape inside each from RGE ALTI (`lidar`, source
  `ign-fr-grid` in `roadheight.mjs`: raw height tiles, about 4 m, because the point service answers
  429). The col is an anchor (chart km 22.455). On the ring the survey may move the road further
  (`lidar.wide`), and the descent of the ring takes the survey's shape too. The published maximum is
  15 %; the steepest metres are 14.6 %, the steepest 100 m 13.0 %, at 22.45 km.
- Timed from km 1.0: the first kilometre through Jausiers averages 2.2 %.
- Ground: a 10 m grid from RGE ALTI within 1.5 km of the road (`fine`), 30 m tiles beyond.
- Water: the permanent streams mapped within 230 m and the Lac des Eissaupres (2,312 m). Dry beds
  and culverts are left out. A stream the map draws on through the lake stops at the shore and starts
  again on the other side (`rivers.mjs`), and the lake has no boats.
- Five bridges, no tunnel and no gallery (`works.mjs`).
- Rock (`crags.mjs`): 20 faces, 1.1 km of roadside, almost all above 21 km. The rule is Sa Calobra's
  strict one everywhere, plus `bare`: the land cover behind the verge must be rock, scree or cliff,
  so a cut bank under grass stays a bank. In game `crags.bare` leaves out the ochre and the bushes.
- Buildings: Halte 2000 (a hut), the Caserne de Restefond (its own model: three blocks in a U round
  a courtyard, 47 x 44 m) and the bunkers and blockhouses within 100 m of the road (`bunker`), at
  their mapped place, size and angle. Their heights and openings are not mapped: they are drawn.
  The barracks stand 7 m back and at 94 % of their size, because the game's road is wider than the real
  one, on their terrace with the front walls running 6.5 m down (`BARRACKS_SINK`).
- Rock colour is `dark`, read off the IGN aerial photo; treeline and trees in the climb's `sceneryNote`.
- The stele at the top is not modelled (the cross at the col is).

### After the first ride (2026-12-25)

Panoramax street photos (2024 and 2026) and the IGN aerial cover the whole road; both were looked at
only as a reference. Distances are metres from the start, left and right going up. All of it is data in the
climb's `fixes`, `crags.gates` and `greenTo` (`climbs.json`), so other roads can use the same options.

- **Ground as surveyed** (`fixes.survey`, `world/surveyGround.ts`). Between stacked hairpin legs the
  height field starts from the mean height of the legs, which left a ditch above the road and a mound
  below it. On the named stretches the height grid is laid along the road instead, each leg shifting it to
  its own height. `start`: the slope begins further out (behind a rock face); `bank`: the ground stands at
  least that high behind a set wall. Use this, not `flat`, for a "dip beside the road".
- **Walls** (`fixes.walls`, `fixes.noWalls`): built at 1.69-1.78 km and 6.88-7.01 km, left; none at
  7.84-7.98 right, 8.95-9.02 left, 11.28-11.42 right. The one at 6.88 km was asked for after the ride: the
  2024 photos show an earth bank there.
- **Rock** (`crags.gates`): 8.24-8.34 km (level beds, `strata`), 11.86-12.02 and 14.89-15.00 km, all left.
  `ends` lets a face rise out of the bank over that many metres. A gate must cover any measured face it
  touches (`crags.json`), or the measured part starts again at full height where the gate stops.
- **Bridge at 12.48 km** (`fixes.arches`): one round stone arch with the stream under it. The game's gully is
  8.5 m deep there so that the arch fits.
- **Places**: the Plan d'eau de Siguret (OSM way 93926829) at the start; the car parks at 1.38 and 15.67 km
  are drawn up to the road, larger than mapped (`note` in `data/osm/bonette-places.json`, `fixes.joinLots`).
  `world/bonette.ts` has the first one's tables, bins and fence, and the restaurant at 18.70 km: two stone
  buildings at their mapped place and size, everything else about them drawn freely.
- **Fewer houses** (`FEWER` in `buildings.mjs`): Jausiers thinned from 0.29 to 0.91 km, Lans ends at 4.24 km,
  La Chalannette is three houses.
- **Greener** (`greenTo: 2677`, the road's height at 21.5 km): grass over most of the rock and scree below
  it, fading over 50 m. Above it nothing changed.
- **Rebuilding changes the summit.** `build.mjs` has since learned to fit the ground to the way down too, so a
  rebuild moves about 15,000 cells of the grid above 22 km by up to 20 m. The committed `.bin` is the one that was
  ridden; look at the summit again after a rebuild.

## Bola del Mundo from Navacerrada

Built with `node scripts/real-track/build.mjs boladelmundo`. Same rules as Vršič, with these choices:

- The line is the M-601 from the roundabout at Navacerrada to the Puerto de Navacerrada, round the
  pass on the CL-601 and SG-615, then the Acceso a la Bola del Mundo to its end under the masts
  (`data/osm/bola-del-mundo-road.json`, the ridden ways in order). The climb starts 171 m after the
  roundabout: 12.27 km on the map against the published 12.3 km. Bends as mapped (`minRadius: 0`).
- The profile is the altimetrias chart: a height at every kilometre, 1,201 to 2,258 m. The survey
  agrees within 3 to 9 m at each of them.
- **Road shape inside each kilometre from the survey** (approved by Domen's brother, 24 Dec 2026): Spain's
  MDT05 5 m model, as on the Gamoniteiro. The published heights stay; a slope is at most 8 points
  from its kilometre's average and never over 20 %, the steepest ramp the chart prints. The first
  171 m come from the same model (`runIn`).
- **Concrete** (`concreteFrom` → `track.concrete` → `Route.concrete`): from the pass to the top, the
  turn there and the way down, 3.2 km (OSM `surface=concrete`). `buildRoad` draws pale slabs with a
  joint every 4 m and no painted lines.
- **Ground beside the road** (`tightVerge` and `naturalBanks`): the hillside starts at the verge.
  With the usual 28 m shelf a dark step ran beside the track wherever the slope is steep, and between
  two hairpin legs the level bench met the slope in a row of teeth. `naturalBanks` lets the bank there
  only raise the ground, never cut it.
- **Mountains:** a 10 m grid within 2 km of the road from the same model, Terrain Tiles beyond.
- **Summit** (`world/bolaDelMundo.ts`): the transmitter station from its OpenStreetMap outlines. Heights,
  shapes and colours are read off photographs; OpenStreetMap gives no heights.
- **Water:** the reservoirs within 2 km (`offRoad` lakes). The four streams beside the road (Golondrina,
  Judío, Regajo de los Baldíos, Fraguilla) are tagged `intermittent` and run in pipes under it, so
  they are not drawn. The bridge at 5.2 km is over one of them.
- **No road tunnels.** The railway tunnel under the pass is out of sight.
- **Car parks:** only those within 15 m of the road, cut off 120 m from it (`lotReach`): a lot is paved
  level with the road, and the big one at the pass drops 50 m down the hill at its far end.
- Landmark: Refugio Cumbres at the pass. The Virgen de las Nieves shrine and the Cristo Montañero
  cross stand too far off the track (98 m and 54 m; the limit is 30 m).
- Scenery: `mediterranean` ground (dry grass) with grey rock, Scots pine to about 1,950 m, low bushes
  above (`sceneryNote`). The road is drawn 7.6 m wide like every road; the real track is narrower.
- **After the first ride (25 Dec 2026)**, in `climbs.json` → `fixes`, tested in `world/bolaDelMundo.test.ts`:
  - `rails` from 1.80 to 8.15 km as listed after the ride. Where the right side has one "half the time",
    it stands outside the left-hand bends. Nothing was named between 6.03 and 6.11 km.
  - `survey` at the four broken spots: `naturalBanks` had left a flat shelf of changing width that ended
    in a step of up to 9 m. `noWalls` and the `none` / `blocks` rails from 9.9 km up keep walls and stone
    blocks as they were before the smoothing.
  - Puerto de Navacerrada starts at 8.3 km (`STARTS` in `buildings.mjs`); its dense street starts at 8.7.
  - The summit hall's west side stands 7 m back from the map and its wing is smaller: the real track is
    3 m wide and squeezes past the corner, the game's road is 7.6 m. The masts are where the map has them.

## Monte Grappa from Semonzo

Built with `node scripts/real-track/build.mjs grappa`. Same rules as Vršič, with these choices:

- The line is the SP 140 (Strada Generale Giardino) from the centre of Semonzo to the SP 149, then
  the SP 149 to Rifugio Bassano: 19.04 km, 185 to 1,731 m, the usual 19.1 km and 1,540 m. The
  turn at the top is the real one-way lane round the hut (`loopBack`), the one in Semonzo a small
  balloon. The way down is the way up.
- The profile is the cols-cyclisme chart (18.1 km, 215 to 1,675 m; 17.84 km on the map), lined up at
  its ends and at its two dips (`anchors`). It covers the road from 0.44 km to the SP 149. The village street before
  it and the last 0.76 km take their height from the Regione del Veneto's 5 m LiDAR model
  (`runIn`, `lidarTail`). The chart sits up to about 15 m above that survey near 10 km; the chart
  was kept, as on every road.
- The mountain within 1.5 km is the same survey on a 10 m grid (`fine`), and `tightVerge` lets it
  start at the road's edge. With the usual wide shelf 29 % of the ground 12-60 m beside the upper
  road was more than 5 m off the survey, with it 15 %.
- **Hairpins:** the road's own 28 numbers. OSM does not map the boards, so the signs stand at the
  bends' apexes (`data/osm/grappa-tornanti.json`): 7, 20, 21 and 22 fall on published distances and
  heights, 23 to 28 are the six sharp bends above them.
- **Tunnels:** 23 m at 9.75 km (OSM) and 27 m at 10.03 km, which OSM misses and street-level
  imagery shows (`EXTRA` in `works.mjs`).
- **Rock** (`crags.mjs monte-grappa-semonzo`): measured on the survey like Sa Calobra's, with a
  highest face per stretch (`cap`) after the photos: 2-3 m banks low down and in the pastures, up to 12 m on the
  shelf at 9.3-10.7 km. Two banks the survey misses are `set` from photos (15.57 and 16.21 km).
- **Walls and rails, from street-level imagery of 2025 and older:** no tiered stone walls
  (`fixes.noWalls` on the whole climb: OSM maps one retaining wall and no photo shows any), no stone blocks above the drops but a guardrail (`railOverDrops`: steel, and
  timber from 16.4 km), and `roadside` runs where a photo shows one. A run's ends are
  estimated from the photo, not measured.
- **Pasture:** `turfSlopes` keeps the steep grazed slopes green. The rules turned everything over
  about 40° to bare rock.
- **The summit** (`world/grappa.ts`, `routes/real/grappa.json` from
  `node scripts/real-track/roadside.mjs`): the memorial's terraces on their mapped lines, the chapel,
  the avenue's steles, the Portale Roma, Caserma Milano, Rifugio Bassano, and Semonzo's church and
  tower, low-poly, on their OSM outlines. Fronts are simplified. The partisan monument in its cave
  below the road (18.49 km) is not drawn.
- **Water:** three mapped ponds. There is no river or stream beside the road.

### After the first ride (2026-12-26)

- **Ditches, mounds and torn ground** had one cause: beside stacked hairpins the ground started from the mean
  height of the legs near it, a false bank toward the valley and a false ditch toward the hill. At 12 m
  out, 68 % (left) and 54 % (right) of the ground was over 3 m off the survey. `fixes.survey` now
  runs from 0.76 to 18.9 km on both sides, but for the tunnels (9.66-10.13 km): 9 % and 8 %, most
  of it at the tunnels. Its new `pitch` (1.05) lets the bank leave the verge at most that steep, where
  it used to catch up with a 40° hillside in a 60° band.
- **`greenBanks`**: a steep bank beside the road is rock only where it is a wall by its slope over
  8 m, not facet by facet: grey teeth in the grass read as torn ground.
- **Rock where the ride named it**, all along the uphill side: 0.76-1.18, 1.24-2.00, 2.05-2.62, 2.67-2.99,
  3.05-3.40, 3.45-3.84, 4.29-4.55, 5.44-5.80, 5.89-6.11, 11.83-12.21 and 15.02-15.16 km (`set` with
  `height`). The heights (2.4-4.4 m low down) are estimates, not measured. Where the next level of the
  road stands within 15 m, the face reaches up to it.
- **`crags.cutGround`** (Grappa only): the ground stays at the road's level up to the foot of a face
  and climbs behind it, a face may be a 2 m skin under the road above, and it neither lifts the ground
  beyond that road nor takes its rail.
- **Hairpins:** 5 (3.43 km) and the bend at the SP 149 (18.28 km) are redrawn through points off the
  aerial photo (`reshape`). At 1, 2, 3, 4, 6 and 8 the map has the two levels 6.9 to 11.1 m
  apart, for a road 7.6 m wide: `legGap` eases them to 12.8 m, at most about 5 m of shift.
- **SP 149 from Caupo** passes the bend at 18.28 km (`PICKED` in `sideroads.mjs`), look only.
- Between hairpins 6 and 7 the rock is as it was; only the ground was smoothed with the rest.

## Corners: no elbows

OpenStreetMap maps a village junction as two streets meeting in one node. The builders keep
a real road's bends as mapped (`MIN_RADIUS` 0), so where a route turns from one street into the
next, the ridden road turned through a kink of 2-4 m radius: an elbow no one rides, drawn as a
sharp corner in the asphalt. Domen found the first on Steepbank Valley at 13.5 km (Alder Halt,
137° in one node, 2.6 m), 2026-12-19.

`src/routes/roundCorners.ts`, run by `Route` on every track route after sampling:

- A corner is a run of samples whose radius (through samples 2 and 4 either side) is under
  `ROUND_RADIUS`, 12 m: a village street corner is 8-12 m.
- It becomes a circular arc tangent to the road 10 m before and after it, as wide as 12 m or
  narrower where that would move the road more than `ROUND_MAX_MOVE` (3.5 m) at its middle.
  A kink, the whole turn within 12 m, may move 8 m (`KINK_MAX_MOVE`): a 137° corner cannot open
  at all within 3.5 m. The joins are eased with a few passes of neighbour averaging.
- Left as mapped: hairpins and turnarounds (120° within 60 m; a kink up to 165°), and any corner
  touching a sample of a way down that is laid onto the way up (`findRetraced` runs on the mapped
  line first; the way down then takes the rounded way up's shape).
- Points move sideways only. Each keeps its index, so `s`, the lap length and everything placed
  by distance (climbs, works, towns, segments) stay. Real-town houses are placed by distance and
  side, so they move with the road; side roads and roundabouts are world positions and keep
  clear (`sideRoads.test.ts`).

Numbers (2026-12-19): 1,340 corners rounded on 85 roads; worst move 9.7 m (a kink's join);
Steepbank's corner 8.4 m. What is left under 5 m is S-bends and corners opened as far as the
limit allows (3.8 m at worst), and where Mangart's summit loop meets the road again. The test
(`roundCorners.test.ts`) fails on any corner under 3.5 m outside a hairpin.

## Road widths

The game's road is 7.6 m wide. Where the real one is narrower, `src/routes/real/widths.json` gives its width: per road
id, `from`/`to` in metres from the start line on the way up (valley included), `width` 4.0, 4.8, 5.5 or 6.2 m. The list,
its sources and what was measured: `docs/ROAD_WIDTHS.md`. Landscape loops have none, on purpose (owner, 27 December
2026). Bike paths (Loze) and lanes (Los Machucos) are older, separate mechanisms.

- **Route.** `RouteDef.widths` becomes `Route.trim`: metres lost on each side per sample, eased over about 40 m at each
  change, the same on the way down. A stretch that runs to the top or the start line goes on round the turn there.
  `place` presses offsets onto the narrower asphalt and moves what lies past its edge in; `rideLat` keeps riders apart
  on it. Racing, drafting and lanes still count in the 7.6 m road.
- **Lines.** None at 4.0 and 4.8 m, edge lines only at 5.5 m, all of them from 6.2 m.
- **The world is laid out on the 7.6 m road and then moved in.** `route.wide` is the same road at full width. Ground,
  banks, walls, rock, rails, houses, trees and tunnels are planned on it by all their usual rules, so every approved
  spot stays what it was. Then `world/roadTrim.ts` moves every vertex with **one continuous map**: the verge moves in
  whole, and the move fades out to nothing 32 m from the road, or half way to the next leg of a hairpin. Things that
  touched still touch, so no crevasse can open. **Never move one kind of thing on its own**: that is what opens gaps.
- **Walls and rock** at the road's edge also close up the strip in front of them, to `FACE_OFF` (`planTrim`'s `faces`).
  Stone walls move as lines before their stones are laid (`movedRuns`): foot and bench go where the map says, the
  stones keep their size. Moved stone by stone, the tops between two hairpin legs were drawn out into wide slabs.
  Between two legs that nearly touch the map leaves things half way; a wall goes on to the lower road's edge, or a
  green strip is left at its foot (Mangart km 7.0). Neighbouring feet share their way in over `EVEN` 7 m, or the wall
  gets kinks where only a part of it follows the edge (Sóller km 3.8).
- **Two legs that nearly touched, with no wall between:** the ground went up in one step there. Drawn out over the
  wider gap its corners stood as teeth, so it is one even slope from the lower road to the upper (`RoadTrim.level`,
  `TrimData.bank`; Grappa km 16.2). Not beside a wall, a rock face, a tunnel or a bridge.
- **What is placed every frame** near the road (trains, lift chairs) keeps the map (`userData.trim` on its group) and
  puts each position through it, so it stays on the track or rope that moved.
- **Shoulder** 0.5 m instead of 1.4 m. Beside another leg of a hairpin, where the two full roads' shoulders met, it runs
  on to the middle, or onto the top of the wall that holds the upper leg up (`narrowShoulder` in `road.ts`): gravel as
  far as the stone blocks, grass behind them. The blocks (`climbs.ts`) keep to their own leg's edge.
- A tunnel, gallery or bridge moves with its own stretch of road only (`trimWorks`).
- The terrain workers get the map as `FieldInput.trim` and move finished tiles (`trimChunk`). `TerrainField` itself is
  always the 7.6 m road's: at run time ask it through `RoadTrim.back` (`World.groundAt` does).

**Changing or adding a width**: edit the list in `docs/ROAD_WIDTHS.md` and `widths.json` together, run
`src/world/roadTrim.test.ts`, and look at the change, the hairpins, tunnels and bridges in `/preview.html?scene=road`.
**A new test that lays a world out on a real road uses `route.wide`**, as `World` does.

## One road up and down

The track file holds the way down as its own points, thinned at other places than the way
up, so the two lines differ by a few centimetres (at worst 0.4 m sideways; as 4 m road
pieces, the two surfaces were up to 0.3 m apart in height). Drawn both, as the game did until Nov 2026, the two
copies crossed each other on every real road: two greys in patches, a doubled centre
line, painted names half under the asphalt, and gravel shoulders trimmed away on about
80 % of each climb, because the shoulder code took the way back for the next leg of a
hairpin.

Now (`src/routes/retrace.ts`):

- `findRetraced` marks every sample that runs within 0.5 m of an earlier stretch of road
  for 50 m or more. A shorter overlap is a turnaround loop touching itself and stays road
  of its own.
- `Route` moves those samples onto the earlier line and height, before grades are worked
  out, so riders go down on exactly the road they came up. `route.retraceOf` says where
  each one lies. `excerptRoute` marks the piece it cuts anew.
- `buildRoad` draws no segment whose two ends are both marked, and the shoulder trim
  reads only unmarked samples.
- Where a turnaround loop crosses its own neck, both arms are one grey, and neither
  paints a line or lays gravel across the other.
- Painted names are cut along the road's own triangles (`roadPatch` in `road.ts`), so no
  letter dips under the asphalt in a bend. This goes for generated roads too.

Three more things hid names or spoiled the tightest bends, found by looking at the game:

- The road is drawn toward the camera with a polygon offset (`ROAD_DEPTH`), so paint
  lifted 4.5 cm still vanished a few dozen metres ahead and on steep bits. Anything
  painted on the asphalt uses `ON_ROAD_DEPTH` as well as a lift. A height check alone
  cannot catch this.
- Where a bend is tighter than half the road's width (11 segments on four real roads) the
  asphalt folded over on the inside. `asphaltReach` draws the inner edge in to where the
  segment's ends would cross.
- A word across a bend under 10 m radius is squashed on the inside until it cannot be
  read. `placeRoadPaint` (`climbs.ts`) slides it up to 32 m to open road, or drops it.

`src/world/road.test.ts` holds all of it on every real road.

## Tunnels, galleries, bridges and toll booths

`scripts/real-track/works.mjs` reads the same OSM files `build.mjs` used (tunnel and bridge are
tags on the road's own ways) and writes `src/routes/real/works/<id>.json`: each structure as
metres along the track's own points on the way up, with its OSM ids, kind and length. Toll
booths are `barrier=toll_booth` nodes within 20 m of the road (`--fetch` asks Overpass, cached
in `data/osm/works-tolls.json`). Re-run it after a track is rebuilt. Kinds:

- `tunnel=yes` (and every other tunnel value but `building_passage` and `culvert`): a tunnel.
  `tunnel=avalanche_protector`: a gallery. `bridge=*`: a bridge (`bridge:structure` kept).
  Pieces of one structure mapped as two ways less than 4 m apart are one.
- On the roads now: Mangart 5 tunnels and the Predel viaduct; Stelvio 25 m and 348 m; Gavia
  534 m; Alpe d'Huez 49 m; Zoncolan 147, 68 and 113 m; Fedaia 258 and 21 m; Monte Grappa 23 and 27 m (the
  second is not in OSM: `EXTRA`). Galleries: Fedaia 273 m (`covered=yes` in OSM,
  so listed in `GALLERIES`), Madeleine 23 m, and Giau 41, 40 and 179 m. OSM tags
  Giau's as `tunnel=yes`, but every description calls them avalanche galleries, so `works.mjs`
  overrides those three ways (`GALLERIES`, sources in the script). A way OSM gets wrong like
  that goes in `GALLERIES` with its source. A bridge's height over the valley floor and its
  arch span, where published, go in `BRIDGE_FACTS` (with sources) and onto the work as `height`
  and `span`: the 25 m terrain grid smooths a narrow gorge away (under the Predel viaduct it
  shows 15 m, the published figure is 60 m). Only the Predel viaduct has them. Toll booths:
  Mangart and Tre Cime (OSM), and the Großglockner on its generated road
  (`tollAtTimedStart` in `climbs.json`: the booth stands at the timed start).

In the game:

- `Route.works` (metres along the lap), and per sample `Route.work` (tunnel, gallery, bridge),
  `workDepth` (metres inside from the nearer end, negative on the 30 m approach of a portal)
  and `workIndex`. The way back down gets the same marks (`retraceOf`). `coveredAt(s)` says
  whether a rider is under a roof.
- Ground (`TerrainField.overWork`): over a tunnel the mountain stays at least 8.6 m over the
  road (crown 6.2 m plus rock), falling away beside it; the 30 m in front of a portal is a
  cutting that deepens to the portal; a gallery does that on the uphill side only. Under a
  bridge of 12 m or more (`TerrainField.underBridge`) the ground is a gully across the road,
  shaped on the bridge's chord (not on the nearest road sample, which left walls where two
  samples met): deepest under the middle of the span and rising to the abutments like an
  arch, cut into the slopes either side and fading out. Its depth is the published `height`,
  else the real valley floor if lower, else 2.5 m + 12 % of the span. Around it the real
  elevation shows through the fill that keeps ground near a road at road height, fading out
  past the ends; another road nearby keeps its ground. At a tunnel's mouth (`inMouth`, from
  0.35 m in front of a portal to 6 m inside, across the bore) the chunk builder keeps only the
  part of each ground triangle above the portal wall's top. At a gallery it leaves out ground
  triangles with a corner inside it or within 2.5 m behind its wall that reach more than 1 m
  over the road (`underGallery`), and the earth on the gallery's roof closes the gap from
  above. The full rules: "Ground over tunnels and galleries".
- Meshes (`src/world/roadWorks.ts`): the bore is rough-hewn rock in the road's rock tone,
  darker from the portal in (the asphalt too, `road.ts`), so the mouth reads as a hole; stone
  portal walls with the bore's outline as the hole; galleries an uphill wall, a roof,
  pillars on the valley side, earth on the roof in the ground's own colours, and a stone
  headwall at each end; bridges parapets on both sides, from 12 m a deck edge and
  underside (no gravel shoulder or earth bank outside the parapets, `road.ts`), from 40 m
  piers every ~28 m, and the arch viaduct a concrete vault with cross walls, springing the
  published `span` apart; the toll booth a cabin with its barrier raised. Each mesh covers at most ~100 m of road.
- Ride: inside a tunnel or gallery (and 18 m past it) a ride camera turns to first person and
  back. The sky light fades in a tunnel (a gallery a little) and comes back toward the exit;
  the bike's lamp (a shader term on the road and bore materials, `withLamp`, one set of
  uniforms, no recompiles) turns on 20 m before a portal. The camera and the motorbikes keep
  to the road under a roof (`TerrainField.roofedRoad`), not to the mountain over it.
- Nothing else stands in them: no fences, stone wall blocks, hairpin plates or side roads on
  a structure or a portal's approach; a km stone moves just past it; buildings, car parks and
  huts keep 24 m off (`Site.reserveStrip`, trees stay).
- Structures OSM does not map go in `EXTRA` in `works.mjs`, per road, each with a `note`
  saying why (no OSM id): the Mangart top-parking barrier, Vršič's lift gate (`barrier: true`: an arm and a post, no cabin).
- Tests: `src/routes/real/works.test.ts` (files, marks up and down, excerpts, Großglockner),
  `src/world/structureGround.test.ts` (every tunnel and gallery on every real road, see
  "Ground over tunnels and galleries")
  and the Mangart block in `track.test.ts` (portals where OSM has them, ground over the bores,
  the gorge under the viaduct 50 m deep or more and nowhere steeper than 4:1).
- Looked at in the browser (Dec 2026): `?scene=world&route=<id>&s=<m>&cam=chase` rides into a
  tunnel or gallery with the first-person camera and the lamp; `preview.free(...)` puts the
  camera beside or under a structure.

## Ground over tunnels and galleries

A road goes into a tunnel because the mountain is too steep and too high to carry it round:
the tunnel sits in the middle of a steep slope, and the portal is a hole in a rock face (the
Street View of Mangart's first tunnel: rock straight up on one side, the valley on the
other). An avalanche gallery is buried in the slope: its roof carries the hillside, so the
snow slides over it. Four rounds of feedback (Dec 2026) found the opposite in the game; the
list below is what each round found, the rules after it are what holds now, and "Adding a
tunnel or gallery" is the checklist for the next one.
`src/world/structureGround.test.ts` checks the rules below on every real road with a tunnel
or gallery; add a new road to its `ROADS` list.

What went wrong:

- Tunnels stood "in the middle of nowhere": a box of ground over the bore with a lid on top,
  cut off by a vertical plane at each portal, while the real mountain round it was flattened.
  The road bench (the flat ground at road height out to ~40 m) flattened the mountain the
  DEM has there (Mangart's second tunnel runs 47 m under the slope).
- Walls inside the bore: ground triangles shaped by the nearest road sample, sagging into
  the vault where another road passes over.
- Deformed ground around 11.5 km on Mangart: the road there runs 45 m above the second
  tunnel, 14 m to one side. The ground took the tunnel's road as its nearest road and pulled
  the slope down to it, leaving an 8 m sheer face at the upper road's verge.
- Galleries with no ground on the roof: the slope stopped at the back wall.
- (Third round) A hole above every portal: the chunk builder dropped every ground triangle
  touching the mouth, and with the mountain higher those triangles reached far above the
  9.6 m portal wall, so the slope behind showed through.
- Ground over the road at 11.97 km: that stretch runs 40 m beside the fourth tunnel after a
  hairpin, was taken for the tunnel's own approach road, and the rock was allowed over it.
- Three-tier stone retaining walls on the cut out of the second tunnel ("walls again").
- No rock before tunnel 3's portal: the DEM there is 12-20 m below the road on both sides,
  so the steep face only began at the portal.
- Sawtooth "combs" of pale triangles along steep creases (11.5 km, the summit): each 8 m
  ground square was split on a fixed checkerboard diagonal, so a crease across the grid
  zig-zagged.

The rules (`TerrainField`: `buried`, `groundHash`, `findMasses`, `overStructure`, `openCap`;
`roadWorks.ts` `buildGallery`, `portalViews`):

1. **The road deep inside a tunnel does not shape the ground.** More than `BURY` (12 m) in
   from a portal a tunnel's road is left out of the ground's own spatial hash and of the fine
   tiles (road height, DEM under the road): no bench, cut, bank or cap from it. Over the bore
   the ground is the mountain, and a road above keeps its own slope. The near 12 m at each
   portal stay, for the cutting in front of it. `nearestRoad(x, z)` (cameras, props,
   `roofedRoad`, `inMouth`) still sees every sample.
2. **The real mountain stands over a tunnel.** The fine tiles carry the DEM under each open
   road sample; in a tunnel that offset is carried across from the portals
   (`groundOffsets`). Near the road the ground keeps the DEM's rise above that (uphill, from
   4 m past the verge) and its fall (valley side, from 8 m). Over a tunnel the whole DEM rise
   is laid onto the road's own ground at any distance (`mountain`), faded in from 25 m before
   each portal.
3. **At least a rock shape, on the structure's own line.** Each tunnel and gallery (the way
   down shares the way up's) is one mass, shaped on its nearest sample of that structure,
   never the nearest road, and measured from the nearer portal while that sample is within
   10 m of it. A tunnel: `ROOF` (8.6 m) over the bore, rising in from each portal at 0.8 per
   metre to 18 m more; on the uphill side (from the DEM, 40 m out, per tunnel) a rounded
   shoulder up to 26 m (`massSide`), on the valley side a fall of 0.8 from 2 m past the
   bore; the raised part fades out toward the 110 m reach (`massFade`), so it has no ridge or
   edge sharper than the 8 m mesh can draw. Past each portal a face falls at 0.9 per metre
   (1.35 on the valley side): the portal is in a face, not at the end of a box. The roof over
   the bore itself is kept whatever road runs below (checked on the 8 m mesh from 4 m inside
   each portal).
4. **A rock face before each portal.** Uphill of the road leading into a tunnel, measured
   across that road (`nearestApproach`), the face the portal is cut into stands full height
   for 35 m before the portal and dies away by 65 m (`APPROACH_ROCK`), fading out 30-60 m
   from the road. Against its own approach road it may stand at 3 in 1 from just past the
   verge (`APPROACH_FACE`), so the rider rides along a rock wall into the tunnel, as at the
   real third tunnel. The approach road is the open road within 64 m along the road of a
   roofed sample (either leg), never road that merely passes near a portal after a hairpin.
5. **No stone retaining walls within 120 m of a tunnel** (`nearTunnel` in
   `retainingWalls.ts`): the cut there is the mountain's rock.
6. **Every open road keeps its ground** (`openCap`): each open road sample allows the rock
   its own height − 0.4 m, plus 1 m per metre past its verge. The minimum over all samples
   is continuous: no seam where the nearest road changes. Samples under a roof are left out,
   and so is the road into a tunnel's own portal for points inside it. For a gallery, roads
   more than 2 m below it (a hairpin leg on the valley side) do not count. The test checks
   the centre and both edges of every open sample on every road with a tunnel.
7. **In front of a portal the cutting is on the uphill side only.** The valley side stays
   open, as on the real roads.
8. **A gallery is buried in the slope.** Behind its back wall the ground starts at the roof
   and climbs at 0.45 per metre, handing over to the real slope 6-30 m out (no ridge: an
   earlier turn down at 0.7 left a ridge and a trough that drew as a line of grey steps on
   Giau), fading out 20 m past its ends. On the roof the gallery mesh carries a layer of
   earth: a thin lip at the valley edge, thickening to the wall, then following the ground up
   the slope just under it. The ground mesh leaves out triangles that would cut the wall, out
   to 2.5 m behind it (`underGallery`; at 0.5 m a vertex between the wall and the slope's
   start stood at road height and drew a near-vertical face through the earth); the earth
   layer closes that gap. The earth has the ground's own colour and material
   (`ChunkBuilder.faceColor` per quad, read at least 8.3 m from the road, past the tan verge),
   so cover and slope are one surface. Each end has a stone headwall like a tunnel portal
   (`buildGalleryHead`): a lintel over the opening up to just above the earth, and a wing up
   the slope behind the wall into the ground, so the end shows no daylight under the earth.
   The valley side stays open: the pillars look out over it.
9. **The valley side falls with the real ground** near the road, from the DEM under the road
   (`fine().under`, open samples only), so a road the profile puts off the DEM gets no
   embankment. Not near a town (`fine().town`): houses stand on the bench.
10. **A view out of every portal.** For 160 m past each portal the valley side has no trees
   where the ground falls 8 m or more within 40 m (`portalViews`).
11. **No hole over a portal.** The chunk builder keeps the part of each ground triangle at a
   tunnel's mouth that lies above the portal wall's top (`MOUTH_TOP`, ROOF + 0.4 over the
   road; `mouthRoad`) and drops only the part below, which the wall covers.
12. **Smooth creases.** Each ground square is split along the diagonal joining its two
   corners closer in height (`crossSplit`, shared by the chunk builder and `groundMesh`), so
   a crease across the grid follows the triangle edges instead of drawing as a sawtooth.
   Around tunnels (within the reach of a tunnel's rock, from 12 m off any road and away from
   the bore) the ground gets a light blur over 6 m (`SMOOTH_STEP`).
13. **Check it in the browser** from the road before each portal and from inside each bore,
   and compare with street-level photos of the real portal.

Hairpin banks that met it: at the inside of a tight bend the nearest road jumps from one
stretch to the other and each can have its own partner leg (Mangart's summit ring: an 8 m
step 25 m off the road). The bank is now interpolated between road samples (`bankAt`),
blended with the other stretch's bank over the last 6 m before the switch
(`otherStretch`), and two near-tied partner legs are blended where they would put the bank
metres apart (`otherLegs`).

## Adding a tunnel or gallery

Tunnels and galleries are data plus shared rules: nothing in the ground or the meshes is set
per structure. Done right, a new one on any real road needs no code. The steps:

1. **Get it into the works file.** It must be on the road's own OSM ways (`tunnel=*`,
   `tunnel=avalanche_protector`). Add the road and its OSM files to `ROADS` in
   `scripts/real-track/works.mjs` and run `node scripts/real-track/works.mjs`. Check
   `src/routes/real/works/<id>.json`: kind, `from` and `to` (metres along the way up) and
   length against the published length.
   - OSM calls it a tunnel but sources call it a gallery (open on the valley side, pillars):
     add the way to `GALLERIES` with its source. Giau's three are like that.
   - Not on OSM at all: an `EXTRA` entry with a `note` saying why and what it is based on.
   - Re-run after every track rebuild: the metres follow the track's points.
2. **Add the road to `ROADS` in `src/world/structureGround.test.ts`**, and its tunnel and
   gallery lengths to "lists the mapped tunnels" in `src/routes/real/works.test.ts`. Run both, and
   `npx vitest run src/world/retainingWalls.test.ts src/world/terrainField.test.ts`.
3. **Look at it in the browser** (below). The tests catch ground in a bore, a lid instead of
   a mountain, rock over an open road and a missing slope behind a gallery. They do not catch
   a hole over a portal, a colour seam or an odd ridge, so the look is part of the job.
4. **Compare with photos** of the real portal (Street View, Mapillary): which side the rock
   is on, how steep, how far before the portal it starts. If the game is wrong, change a
   shared rule (and check every road with a structure again), never a per-structure fix.
5. **Docs:** the road's own section (its structures and anything special), the "On the
   roads now" list above, and `CHANGES.md`.

### Looking at it

`npm run dev:local`, then
`/preview.html?scene=world&route=<id>&s=<metres just before it>&v=0.01&cam=chase&riders=1`.
Load near the structure: chunks far from the load point are the coarse distant ones and look
wrong. Wait about 12 s, then in the console:

```js
const p = window.preview, r = p.route; p.pause(true);
// camera at metre a, `up` above the road, `lat` to the left; looking at metre b
const look = (a, b, up = 4, lat = 0) => { const i = Math.round(a / 2), j = Math.round(b / 2);
  p.free(r.x[i] - r.tz[i] * lat, r.y[i] + up, r.z[i] + r.tx[i] * lat, r.x[j], r.y[j] + 3, r.z[j]); };
```

Then look from these places at each structure, both ways:

| Camera | What should be true |
|---|---|
| On the road 30-45 m before each portal, 3-5 m up | Rock straight up on the uphill side from well before the portal; rock above the portal wall with no gap or sky in it; the valley side open |
| Inside the bore or gallery, 1.6 m up | No ground in the vault, no wall across the road, a view out of each end |
| 15-20 m above the road before it (the chase camera's view) | Over a tunnel a mountainside, not a box; over a gallery one slope from the roof up, the same colour as the ground beside it |
| Beside each end, 8 m uphill, 9 m up | A gallery's headwall closes the end: no daylight between the earth, the wall and the slope |
| From the valley side, 25 m out | No ridge, step or line of grey teeth along the top; no stone retaining walls near a tunnel |
| Any road that passes above or beside it (after a hairpin) | The road keeps its own verge and slope: no rock over it, no sheer face at its edge |

Workers keep the old code after an edit: reload the page fully, not with hot reload.

### If you see this, look here

| What you see | Cause it had | Where |
|---|---|---|
| Sky or slope showing through above a portal | Ground triangles at the mouth dropped whole | `inMouth`, `mouthRoad`, `clipAbove` / `MOUTH_TOP` in `terrainChunk.ts` |
| A box over the bore, ending in a vertical cut | Rock shaped on the nearest road; mountain flattened by the road bench | `findMasses`, `overStructure`, `mountain` (rules 2-3) |
| Walls or sheets inside the bore | Ground shaped by a road deep inside the tunnel | `buried`, `groundHash` (rule 1); the bore check in `structureGround.test.ts` |
| Rock over a road beside the tunnel | That road taken for the tunnel's approach | approach flags in `findMasses` (index-based, 64 m), `openCap` (rule 6) |
| The rock only starts at the portal | DEM lower than the road there | `nearestApproach`, `APPROACH_ROCK`, `APPROACH_FACE` (rule 4) |
| Stone retaining walls in the cut by a portal | Hairpin walls planned there | `nearTunnel`, `TUNNEL_ROCK` in `retainingWalls.ts` (rule 5) |
| Sawtooth combs of pale triangles along a crease | Fixed checkerboard diagonals | `crossSplit` (rule 12) |
| A second green on a gallery's roof | Fixed earth colour, or the tan verge colour | `buildGallery` earth colour, `COVER_TINT_LAT` (rule 8) |
| Daylight at a gallery's end | No headwall | `buildGalleryHead` |
| Grey steps along the top of a gallery | Ground poking through the earth behind the wall; a ridge in the slope | `underGallery` (2.5 m), the gallery branch of `overStructure` (rule 8) |

### Numbers

| Constant | Value | What |
|---|---|---|
| `ROAD_HALF_WIDTH` | 3.8 m | Asphalt half width |
| `BORE_HALF` | 4.7 m | Bore and gallery half width |
| `BORE_CROWN` | 6.2 m | Top of the vault over the road |
| `ROOF` | 8.6 m | Least rock over the road in a tunnel; where a gallery's slope starts |
| `MOUTH_TOP` | 9.0 m | Ground at a mouth is kept above this (the portal wall's top is 9.6 m) |
| `BURY` | 12 m | A tunnel's road further in than this does not shape the ground |
| `MASS_RISE`, `MASS_HUMP` | 0.8, 18 m | Rock rising in from each portal, and how much higher it gets |
| `MASS_SHOULDER` | 26 m | Highest rounded shoulder on a tunnel's uphill side |
| `MASS_FACE` | 0.9 | Fall per metre past a portal (1.35 on the valley side) |
| `MASS_REACH` | 110 m | How far the rock reaches across |
| `APPROACH_ROCK`, `APPROACH_FACE` | 65 m, 3 in 1 | The rock face before a portal: length and steepest slope |
| `SMOOTH_STEP` | 6 m | The blur round tunnels |
| `TUNNEL_ROCK` | 120 m | No retaining walls this close to a tunnel |
| `PORTAL_WING` | 6 m | Portal wall reaches this far past the bore each side |
| `COVER_TINT_LAT` | 8.3 m | A gallery's earth takes its colour no nearer the road than this |

Change one of these and every road with a structure changes: run `structureGround.test.ts`
and look at Mangart (five tunnels, roads above and beside them) and Giau (three galleries,
one 179 m long) again.

## Hairpins and the ground mesh

The grass is an 8 m grid. On a straight the bank starts about 18 m out, so a
triangle that covers the asphalt stays flat, and the rock cut rises at about
0.9 (the same pitch the rest of the mountain uses beside the road).

A hairpin breaks the flat shelf. The next leg comes back between about 7 m
(the Stelvio wall) and about 50 m away (the open bends above Valloire), and several metres higher. Snapping the ground to whichever
road is nearest turns that gap into a vertical step, and on a square grid the
top of the step zigzags instead of following the bend. Stretching the flat
shelf until it covers the other leg does the same thing from the other side:
it buried the lower road and left the upper rail in the air. Do not do that.

`TerrainField` fills the gap with the same kind of bank. From just outside each
verge the ground rises toward the other carriageway, at 0.9 where there is
room and steeper only when the legs are too close for that pitch. The crest is
a fixed distance out from the lower road, so it follows the bend. The cells
that contain the bank drop to 1 m (`meshStep`), to 0.5 m when the gap between
the two asphalts is under 1.6 m, and to 0.25 m when it is under 0.8 m, plus
the cell beside them. A 2 m or 4 m cell still bridges the lane on this wall.
A town does not turn this off: Trafoi sits on the bends. Where the next
carriageway is closer than the gravel shoulder, that shoulder stops halfway
between them, so it does not run into the terrace above. An 8 m cell within
about 10 m of the asphalt whose corners span more than a metre, and any cell
within about 40 m whose face is steeper than the cut, is refined to 1 m too.
Cells coarser than 16 m stay coarse. This is decided when the world is built, so the
next road gets it without a change to the builder.

Where the way down rides the road it came up (`Route.retraceOf`), its samples take the uphill
side of the first pass, turned round (`FieldInput.retraced`, passed by `workInput`). Judged
sample by sample the two copies could disagree, and the nearer one left 6 m slots beside
hairpins. Do not drop the second pass from the ground hash instead: the ground over other
climbs' tunnels then stands above the road.

The fine edge follows the slope and the coarse edge is the straight line
between the same corners. On a steep face that crack is a hole you can see
through, and on gentle ground it is still a dotted slit of sky along every
refined cell. The chunk builder makes the mesh watertight in two parts:

- The coarse cell carries the finer neighbour's points on its own edge
  (`quad` / `fanTri`): a triangle on that edge becomes a fan round its centre
  through every point, each at the coarse edge's height there, so no vertex of
  one cell sits in the middle of the other's edge.
- The finer cell closes the step between its edge and the coarse straight
  line with a ribbon (`stitchEdge`) wherever the two differ, however little.

Corner heights are kept at full precision (`H` is a `Float64Array`), so both
cells compute exactly the same vertex. Do not hide the crack by dropping a
wall below the ground. That wall is the zigzag cliff. `terrainSeams.test.ts`
counts open edges on refined chunks of a generated world and two real roads:
it must stay at zero.

Three things that still turned up on the ridden roads, usually at the hairpins,
and that the mesh above is there to stop. Do not undo them when the next road
is built. They are in `TerrainField`, so a new road gets them on its own.

- A wall tight against the asphalt. The verge stays flat for about 18 m so the
  cell on the road stays level, then the ground has to catch a hillside that is
  already several metres higher, or a valley that is already lower, because the
  next leg of the hairpin sits in the same height stamp. Blending that whole
  offset across the next 4 m is a cliff at the edge of the bench. Leave the
  verge flat, then climb or drop at 0.9 until the hillside is actually met.
  The real mountain takes over further out, where there is room for the slope.
  Do not apply another road's cone inside this verge: on a tight stack that
  cone is the lower terrace, and it pulls the rail down through the asphalt.
- A step where the pair of legs is dropped. The bank used to stop at a fixed
  distance (about 56 m, and again at 76 m). One metre further on, the ground
  fell back to the verge blend and jumped by the whole terrace. Fade the slope
  out between about 70 m and 95 m of separation, including when the point sits
  directly between the legs, and let the search extend past the end of that
  fade so the cutoff itself is not a step. Keeping a full-weight slope out to
  100 m is the opposite fault: that grabs a road across the valley and switches
  it on in one metre.
- A triangular fin, and a floating block, on the bank. The nearest carriageway
  flips from the lower leg to the upper one as you cross the gap. If the bank
  is mixed with that shelf, or the flat shelf snaps to whichever road is
  nearer, the height flips with it. One corner of an 8 m cell stays on the
  verge and the opposite corner is up on the next terrace. The diagonal is the
  fin, and the crack where the fine cells meet the coarse ones is the hole.
  Between the legs the bank owns the height. Where the 0.9 wedges of the
  nearby carriageways still overlap, the ground stays inside that overlap, so
  a different choice of feet cannot step outside it. A closer stack has no
  overlap and the bank is allowed to be steeper. The rock-cut strength is
  blended across the carriageways in range: snapping to one sample's cut, where
  the other leg is cut harder, is the same step. The nearest-road search has
  to cover two hash cells, or a road 35 m away is missed and the nearest sample
  jumps to the terrace on the other side. Do not paper over the fin with a
  vertical skirt.
- A ragged step 45-50 m from every real road (found Nov 2026: 260-1,400 jumps
  of over 3 m in one metre per road, up to 20 m). `roadCut` only sees road
  samples within its reach and was 0 past it, while the bank it drives was meant
  to fade out to 120 m. The cut now fades by the exact road distance between
  `CUT_FADE` (30 m) and `CUT_FADE_END` (45 m), inside `CUT_REACH` (50 m), and the
  shoulder (`verge`) narrows with the same fade, linearly. `roadCut` is cached on a
  2 m lattice and blended between the four nearest points: a plain lookup is a
  stair, and through the verge each tread steps the bank.
- A row of teeth where the cut is weak (Ventoux's bare summit). The shoulder's own
  0.9 floor starts at `verge`, the shared wedges started at `clear`, 11 m further
  out, and lifted the ground back by up to 10 m there. The wedges now start at
  `CONE_VERGE`, the narrowest shoulder, for every point, so they never undercut a
  floor and do not change when the nearest road does. The cache holds that one
  verge and shifts by 0.9 per metre for a wider one. The clamp fades in with the
  overlap instead of switching at 1 m, and where the wedges cross it holds the
  ground between them; picking the cap or the floor by which side the ground was
  on flipped it by the whole gap.
- A hairpin bank that switched on in one metre. `legPair` needs the two legs 2.5 m
  apart in height, and where they differ by about that much (outside Ventoux's
  summit loop) the bank jumped from nothing to 70-96 % weight: an 8 m step. The
  fine mesh still uses 2.5 m, but `pairBank` now fades in from 1.5 to 3.5 m of rise.
  Still open: where the nearest road changes from one that has a pair to one that
  has none (the summit loop's neck, three pieces of road within 25 m), a 3 m step.
- A see-through road edge in hairpins (Vršič 16 and 18, Nov 2026). The worn verge tint
  (`waterAndVerge` in `terrainChunk.ts`) painted the bank between the legs; blended
  across big flat-shaded faces it read as a translucent road over the hillside. It now
  fades out with `hairpinWeight` (the pair bank's weight). Under it was a real gap:
  `shoulderReach` trims the gravel strip to nothing where another leg is close, and the
  ground falls ~0.7 m at the asphalt edge there, so a low camera saw under the road.
  `buildRoad` now adds an earth bank along the outermost edge (`SKIRT_OUT` 0.3 m out,
  `SKIRT_DOWN` 1.2 m down); on ordinary roadsides it sits under the grass.
- `terrainField.test.ts` checks the first two with the real height grids loaded
  (the hairpin tests above run without them).

### Retaining walls

Since Nov 2026 the steep banks of tight hairpins are covered by stone walls, on every route. The
rules above still hold: the ground stays a slope, and the walls are a mesh of their own.

- **Where** (`hairpinZone`): a bend of 126° or more within 60 m, 28 m either side of it, and the legs
  within 90 m that run along another leg 2.2-26 m above or below and at most 30 m away. The ride back
  down a real road is the same line and is skipped. A ray goes out from the road on both sides, every
  2 m in bends and 4 m on straights, and finds the first steep bank (`castRay`). A wall follows its bank
  up to 140 m out of that zone, until the bank ends.
- **Only where the ground needs it** (`needsWall`, `isWall`): the bank's first 3 m of height must be
  steep, about 36° between two legs when it starts beside the road, 42° and 4 m high when it starts
  12-20 m out, 42° and 3 m high with a toe within 9.5 m on an open hillside. At least 60 % of the rays
  must pass, over 20 m of road (32 m when it starts well off the road). The first version asked for 24°
  within 21 m and put walls on gentle slopes and below the road. Generated worlds have wide verges and legs that fan out, so few of their bends qualify.
- **Stone** (`src/routes/stone.ts`): eleven kinds, from light limestone to dark basalt. Each road lists
  the rock of its own hills (no source was found for the walls themselves); one hairpin is one kind.
  `preview.html?scene=walls` shows them all.
- **Shape** (`buildRuns`): a tier's face stands where the slope reaches the tier's foot, and a level
  bench runs back from its top until the slope swallows it, so the staircase always covers the slope.
  Tiers are 3.7 m, two at most between stacked legs, one on an open hillside, one below a road with
  nothing under it. The ends step down course by course and turn back into the slope. Between stacked
  legs the top bench runs on to the verge of the road above.
- **Cliffs** (`full`: about 48° or more over the whole bank) are walled up to their crest: one tall wall
  where the bank has no depth, up to three tiers of 5.2 m where it has. What the road below cannot wall,
  because its rays fan apart round the outside of a bend, the road above walls from its edge down.
- **Narrow gaps** (Stelvio's stacks, where the next asphalt is 0-4 m away): the ray stops at the exact
  edge of the next carriageway (`edge`). The face moves in to 0.4 m from the lane, or onto the line
  between the two where they all but touch, the bench ends at the next edge, and `tight` keeps the
  stones and capstones flush.
- **Clearances**: elsewhere the face is at least 1 m off the asphalt, the bench 0.35 m; off buildings
  (`site.free`), car parks, lakes and other walls' faces. Pieces that end up nearer after smoothing are
  cut out (`offTheRoad`).
- **Checked**: `retainingWalls.test.ts` walks every hairpin of four real roads, both sides, and allows
  12-15 % of the spots with a near-vertical bank (53° over a metre) to show more than 1.2 m of bare cliff.
  Stelvio went from a third to about 6 %.
- **Ground**: `TerrainField.setWalls` holds the ground at the wall's foot in front of the face and under
  the bench behind it. Without that, the metre-wide triangles of a Stelvio bank poke through the stone.
  It only lowers ground the wall hides, and goes to the workers on `FieldInput.walls`.
- **Around it**: `clearings()` keeps trees, rocks, verge grass and pasture fences off, `covers()` the race
  crowd, `topAt()` is the ground the camera stays above.

## Krvavec from Grad to Plaža

Built with `node scripts/real-track/build.mjs krvavec`. Same rules as Vršič, with these choices:

- The line follows the Pogi Challenge approach: road 639 north from Dvorje into Grad
  (Cerklje na Gorenjskem), a right turn onto the Krvavec road, then through Ambrož pod
  Krvavcem and Planina Jezerca and the ski-area service road to Plaža beside Hotel
  Krvavec. Tracks toward Zvoh and the gondola stay out. The 922 street north of the turn
  is not ridden (until Nov 2026 the ride started at its far end and came down it, which
  put the start 45 m too high and made the turn a left one).
- The published profile is the Pogi Challenge / CyclingCols road (timed from 310 m up it,
  where the 12 % starts): 15.2 km from the Grad
  crossroads on road 639 (431 m, where the Pogi Challenge route comes in from Pšata) to
  Plaža (1,594 m). The right turn off road 639 comes 300 m in. The ride starts 0.9 km
  before, on road 639 at the south end of Dvorje (section 0, terrain eased onto 431 m).
  On the built line the climb is 15.23 km (0.2 % long). Two checks put the start there:
  the terrain at the crossroads reads 432 m against the published 431 m, and the
  distance to Plaža matches. The published Pogi Challenge GPX (cyclinginslovenia.com
  route 220: 9.1 km of neutral convoy from Klanc, then 15.1 km of climb) reaches Grad on
  the same road. On a full kilometre the gradient stays inside a point of the CyclingCols
  profile. The 30 m terrain is about 13 m off along the road, so it is used for the
  mountains and not for the slope.
- There is no published numbered hairpin series. Signs count up from the foot, on
  the sharp bends of this line only. The bends stay as mapped (`minRadius: 0`).
- The turn at Plaža and the turn at the start in Dvorje are the same small balloon as
  Vršič, so the ride comes back down this road and can climb it again.
- Towns, measured from the valley end: Dvorje to 470 m, Grad from there past the
  right turn, Ambrož pod Krvavcem where the road passes the village around 1,085 m. The pastures above
  Jezerca stay open (`pastureAbove` 1,400 m).

## Land cover

What the ground really is, per terrain grid point: forest, meadow, rock, scree, ice.
Without it the game can only guess from slope, which greys out steep meadows and road
banks and puts rock where there is none. Built offline by `scripts/real-track/cover.mjs`.

**Sources** (credits in `ATTRIBUTION.md`):

- **OpenStreetMap**, one Overpass query per road over the near grid plus 2 km (the whole
  far grid is too heavy a query for the public servers). Polygons that reach into that box
  come back whole. Multipolygon relations are included (most big forests are relations);
  they are filled even-odd over all member ways, so outer and inner rings never need
  joining, and a relation whose rings don't close is skipped. Areas imported from CORINE
  Land Cover (`source=*CORINE*`, coarse 2006 blobs in France and Spain) are left out, as
  in the Angliru's `places.cover`; WorldCover is sharper there.
- **ESA WorldCover 10 m 2021 v200** for everything OSM leaves open. Read straight from the
  public Cloud-Optimised GeoTIFF tiles with HTTP range requests (only the window around
  the road, a few MB), with the `geotiff` dev dependency. Each cell takes the majority of
  the 10 m pixels inside it (3×3 samples per 25 m cell, 10×10 per 100 m cell).

Raw answers are cached in `data/cover-cache/` (gitignored, never commit it or any `.tif`).
The script tries the public Overpass servers in turn (overpass-api.de, kumi.systems,
private.coffee, maps.mail.ru) with backoff. On the night the cover was first built the
first three answered 504 for an hour and maps.mail.ru took ~20 s per road; `--fetch-osm`
runs one worker per server and leaves the answers in the cache for the real run.

**Format.** `src/assets/terrain/<id>.cover.bin`: one unsigned byte per grid point, the
same grids as the heights in `<id>.bin` (25 m near, then 100 m far, back to back), same
row-major order (`index = j * w + i`, the point at `x0 + i·cell`, `z0 + j·cell`, x east,
z south). A byte describes the cell centred on its grid point. The track JSON gets
`terrain.cover = { file, grids, sources }`; `grids` is a copy of `terrain.grids`.

| Byte | Class | From OSM | From WorldCover |
|---|---|---|---|
| 0 | unknown | | no data |
| 1 | forest | `natural=wood`, `landuse=forest` | 10 tree cover, 95 mangroves |
| 2 | meadow / grass | `natural=grassland\|fell`, `landuse=meadow\|grass\|farmland` | 30 grassland, 40 cropland, 90 wetland, 100 moss and lichen |
| 3 | scrub / dwarf pine / heath | `natural=scrub\|heath` | 20 shrubland |
| 4 | bare rock | `natural=bare_rock` | 60 bare, slope over 35° |
| 5 | scree | `natural=scree\|shingle`, 1–2 cells below a cliff | 60 bare, slope up to 35° |
| 6 | cliff | `natural=cliff` (a line) | |
| 7 | glacier / snow | `natural=glacier` | 70 snow and ice, from 2,500 m up |
| 8 | water | `natural=water`, `waterway=riverbank`, `water=*` | 80 water |
| 9 | built-up | `landuse=residential\|farmyard\|industrial\|commercial\|retail` | 50 built-up |

WorldCover 60 ("bare / sparse vegetation") is split by slope from the height grid: loose
stones don't rest on faces steeper than ~35°, so those are rock and the rest is scree. The
treeline is not used for this: above it both are common (Ventoux's summit is a gentle stone
field, the Stelvio's ridges steep rock).

WorldCover 70 ("snow and ice") also catches snow that lay late into summer 2021. Glaciers
here don't reach below ~2,500 m, so "snow" lower than that is treated as bare ground (rock
or scree by the same slope rule). Without this the Stelvio had ~11,000 near points of
"glacier" between 1,400 and 2,500 m.

**Merge rule, per cell:** OSM cliff > OSM specific ground (glacier, water, bare rock, scree,
built-up) > scree below an OSM cliff > OSM forest / scrub / meadow > WorldCover > 0.
Within one OSM tier the smaller polygon wins (a scree field inside a bare-rock area, a
clearing inside a forest). Cliff lines mark every cell they cross as 6, then the next cells
downhill (2 on the 25 m grid, 1 on the 100 m grid; downhill from the heights, or OSM's
"low side on the right" where the 30 m terrain is too smooth to tell) as 5.

The Angliru's hand-picked `places.cover` polygons (open ground and woods along the road)
are separate and untouched.

**Run it:**

```
node scripts/real-track/cover.mjs stelvio-prato     # one road
node scripts/real-track/cover.mjs --all             # every track in src/routes/real/tracks
node scripts/real-track/cover.mjs --all --fetch-osm # only download + cache the Overpass answers
node scripts/real-track/cover.mjs --all --no-osm    # WorldCover only (Overpass down)
```

It prints the class shares per grid and how much of it OSM decided. `terrain.cover.sources`
says which sources a road actually used. Test: `src/routes/real/cover.test.ts` (format, and
loose checks that Ventoux's summit is stone, the Stelvio has rock and ice, Vršič has forest
low and rock high, the Tourmalet is grass above the trees, the Angliru is meadow and wood).

**A new road** gets its cover at the end of `build.mjs` automatically. If the network failed
there, run `node scripts/real-track/cover.mjs <id>` afterwards. Add the id to `ROADS` in
`cover.test.ts`.

## Towns: as big as the real ones

Each named town on a real road is built from OpenStreetMap's buildings, not as a generic
street. `node scripts/real-track/buildings.mjs` (add `--fetch` to ask Overpass again,
and road ids to do only those) reads each track's `towns`, fetches the buildings around
that stretch into `data/osm/buildings-<id>.json` (centre and `building=*` only, those
within 150 m of the road), and writes `src/routes/real/towns/<id>.json`:

- **Extent.** Street-front houses (centre within 60 m of the road's centre line) are
  grouped along the road; a gap over 80 m ends a village. The groups that reach the
  configured span are the street. In a place with 20 or more of them, each end is trimmed
  to where at least 4 stand within the next 100 m (a village frays out into lone farms).
  Never past halfway to the next town. These `fromM`/`toM` replace the track's own.
- **Houses.** Every building is counted (`osm.all`); garages, sheds, roofs, kiosks and
  the like are not built as houses. The rest are listed as street front
  `[metres from the middle, side]` and back row `[metres from the middle, signed distance]`.
- **In the game** (`settlement.ts`): a town with fewer than 40 street-front houses is a
  hamlet or village: each house with its yard at its mapped place, name boards, nothing
  else (no lights, crossings, pavements, car park, side street). A bigger town keeps the
  square, lights and pavements, but puts a house where each mapped one stands, back-row
  houses at their mapped distance, and a tower block only from 120 street-front houses.
  A house that does not fit (slope, junction, square) is nudged up to 6 m, then dropped.
- **After rebuilding a track** run the script again without `--fetch`: positions are
  measured on the track's line. A town renamed or added in `build.mjs` needs `--fetch`.
  `src/world/realTowns.test.ts` checks each town against its file (slow, ~3 min).

## Real loops

Closed laps on real roads for the Free ride landscapes (plan, decisions and every loop's
research: `docs/FREE_RIDE_LOOPS.md`). Built with
`node scripts/real-track/build-loop.mjs <id>` from a config in `scripts/real-track/loops.mjs`.
What differs from the real climbs:

- **The line.** BRouter routes through the config's via points, the first being the start
  (profile `fastbike`, or `car-eco` where `fastbike` takes cycle paths or farm tracks:
  Cellar Ridge, Drystone Plateau, Hollow Lake, Twin Tarns, Lakewall Pass). Its answer
  (OpenStreetMap geometry and way tags) is kept in `data/osm/loop-<id>.json`; delete it to
  route again. A dead end ridden out and back is cut, and so is a turn the router takes
  through a junction's slip-road loop (the line crosses itself within 800 m: the circle is cut
  at the crossing). The build stops on anything not paved:
  a surface of gravel, dirt, ground, grass and the like, a footway, bridleway or steps, or a
  track, path or cycleway without `surface=asphalt|concrete|paved`. So paved farm lanes and
  cycle roads count (Peatland Plateau uses asphalt forest lanes). Via points are moved until
  the router stays on paved road and does not double back. Corners are rounded as on the
  climbs (1 m points, Gaussian blur 2.5 m, bends widened to 7 m), on a closed ring.
- **The road height.** A loop has no published profile, so (decided by Domen, 2026-12-09) the
  height comes from the terrain data: Terrain Tiles sampled every metre along the line. The
  30 m data is noisy along a road on a slope, and plain smoothing kept the noise as fake
  climbing (Reservoir Ridge came out 765 m against 443 m measured on the router's profile).
  So: Gaussian σ 15 m, then total-variation denoising on 5 m points (Chambolle, λ 300,
  `TV_LAMBDA` to tune), which flattens small bumps and keeps real climbs, then Gaussian σ 45 m
  (`SIGMA_Y`). Bridges and tunnels (from the way tags) are carried in a straight line. Where
  20 m would be over 15.5 % the profile is smoothed again there, and a forward/back grade
  clamp is the last resort. National LiDAR can replace the tiles where it is free and
  reachable (the Slovenian ARSO portal was down). Expect about ±10 % on the climbing.
- **Climbs** are found on that profile (the same rule as `data/loops/measure.mjs`: split where
  the road drops 25 m below its high, flat ends trimmed, kept from 50 m and 2.5 %). Only those
  over 3 % on average are timed; gentler ones are printed as "rise" and stay plain road. The
  config names them in riding order; the build stops if it finds a different number, or if
  the ride starts on one. A config can instead place every climb by hand (`km: [from, to]`,
  set from the profile after a ride-through): the start moves to the foot within 80 m (the
  last point within 0.5 m of the low, so not onto the flat before it), the end to the first
  point of the top, and each must still average over 3 %. That is how a climb is cut to its
  steep part, split at a flat middle, or a short bump is timed (Cellar Ridge, 0.44 km; the
  Hill climb race lists climbs of 3 km or more, since 2026-12-19 on the real loops too).
  Each climb is a section; the road between climbs is a section.
- **Nature is the landscape's** (decision 5): the loop file carries the landscape's scenery
  values and tree set, and no land-cover grid, so forest and meadow follow the generated
  pattern. The real ground shape and water stay.
- **Lakes.** OpenStreetMap `natural=water` over 2 ha within 300 m of the road (Overpass,
  cached in `data/osm/loop-<id>-lakes.json`; rivers left out, multipolygons joined). Water
  level: the median of the terrain inside the outline (over water the data is the flat
  surface), never above the road beside it less 0.8 m (`lakelevel.mjs`). A polygon the road crosses is left
  out (a bridge or a bad outline). They are `track.places.lakes`, drawn and carved like the
  real climbs' lakes; the label is plain ("lake 1"), no real name.
- **Names are made up.** Towns are streets at the real village centres with made-up names;
  a village whose centre is more than 700 m from the road is left out. `realPlaces` in the
  config lists the real names, and `loops.test.ts` fails if one shows.
- **Terrain grids** as on the climbs (25 m within 4 km, 100 m to 15 km, pulled onto the road).
- **In the game** a loop is listed in its landscape after the generated loops (from
  `loopIndex.json` until the file arrives). The track has `loop: true`: the minimap does not
  treat section 2 as the way back. Card picture: `public/route-previews/<id>.jpg`, a
  400×225 still of `/preview.html?scene=road&id=<id>&km=..&h=30&pitch=-10&t=golden` in an
  800×450 window.

### Planned profiles (all 28 planned loops, 2026-12-14)

The user approved loops on real roads whose **gradients are designed**, not measured: climbs follow
the real road's variation around a chosen average, flat stretches are flatter than the ground. This
is an exception to "never invent gradients", for these landscape loops only (they show no real
place names). `design: true` in `loops.mjs`; the numbers are in `scripts/real-track/design/`.
The line is the real road of the approved plan. Where part of it is gravel, it rides as asphalt
(the user, 2026-12-14); no detour. Heights can differ from the elevation data by hundreds of metres, so the ground
is shaped to the road (see `build-loop.mjs`).
- Green Hills (2026-12-14): seven loops (`beech-plateau`, `vintner-hills`, `rook-valleys`,
  `charcoal-woods`, `lavender-ridge`, `larch-gorge`, `cypress-island`) replace `massif` (moved from
  High Mountains), `hills`, `ardennes`, `oakwood`, `mistral`, `larch`, `cypress`. Two lines were
  trimmed where they crossed themselves at two heights: a 1.5 km triangle on Rook Valleys (its
  first climb ends at that junction) and a 180 m loop across the start of Beech Plateau.
  Larch Gorge, Charcoal Woods and Lavender Ridge were routed with BRouter `car-eco`, as planned.
- Limestone Hills (2026-12-14): five loops (`hermit-sierra`, `eagle-sierra`, `buzzard-hills`,
  `shepherd-road`, `stone-serpent`) replace `sierra`, `andalucia`, `catalonia`, `sicily`, `calobra`.
  They use the `mediterranean` ground colours (dry olive and straw) so they read apart from Green
  Hills. Hand changes: on Stone Serpent a 1.9 km loop at the summit that rode one road twice was cut
  (the climb ends at that junction, 690 m) and six planned points on the descent were dropped where
  they made a 15 % pitch; on Shepherd Road the two legs of the tight turn near km 19.4 were pushed up
  to 15 m apart in `data/osm/loop-shepherd-road.json` (the road was buried there). Stone Serpent was
  routed with `car-eco`. Eagle Sierra's mapped reservoir lies under the planned road and is left out.
- Sprucelands, Desert and Grasslands (2026-12-14): `black-spruce` replaces `vosges`; `ember-fields`,
  `red-mesa`, `gypsum-gulches` replace `glenmass`, `canyon`, `badlands`; `curlew-moor`,
  `granite-coves`, `heron-estuary` replace `highland`, `brittany`, `galicia`. Black Spruce, Ember
  Fields and Red Mesa were routed with `car-eco`. Two tight turns were widened in the cached line
  because the road was buried or in the air there: Red Mesa near km 23 (up to 13 m) and Black Spruce
  near km 32 (up to 10 m). Gypsum Gulches and Curlew Moor have no timed climb.


### Replacements of the generated Free ride loops (2026-12-18)

Domen asked for real-road replacements of the generated loops still offered in Free ride, with
the **same length and the same side profile** as the old loop (Career stages are ridden on the
old ones, which stay defined but hidden: `RETIRED_ROUTES` in `routes/regions.ts`). The
suggestions, with top and side views before and after, are in `docs/FREE_RIDE_REPLACEMENTS.html`;
the research and the pipeline are in `data/loops/replacements/`. Mirror Lake stays as it is.
Built so far (13): Alpe du Geant, Giant of Provence, Dolomite Crown, Pebble Shore, Polder Lanes,
Cypress Ridges, Headland Run, Almond Coast, Spruce Rim, Timber Ramps, Flanders Lanes, Gritstone
Circuit, Wall Lanes. Dune Sea is held back (see below).
- **Design loops.** Each is a `design: true`, `allPaved: true` loop (rules above): the road height
  is the OLD loop's profile (`before.json`, 100 m samples) stretched to the real length and laid
  at the real ground's level (shifted by the median difference, never below 3 m), with each old
  climb's foot and top on the line. The real ground only shapes the terrain around the road.
- **Pipeline.** `measure.mjs` routes and measures a candidate; `picks.mjs` + `build-doc.mjs` choose
  the start and direction that fit best (`placements.json`); `prep.mjs` routes the cleaned line again
  with a waypoint every ~1.5 km (so the builder gets the same road, with the way tags), writes
  `data/osm/loop-<id>.json` and `scripts/real-track/design/<id>.json`, and keeps the waypoints,
  steep ramps and village kilometres in `prep-<id>.json`; `addconfigs.mjs` writes the config into
  `loops.mjs` from `newloops.mjs` (names, scenery, climb and village names); then `build-loop.mjs`,
  `npm run loop-index`, a still, `checkbuilt.mjs` (length, climbing, side-view gap, crossings, road
  ridden twice, sharpest turn) and `gains.mjs`.
- **Motorways.** A bike may not ride one. `car-eco` routes on them (the first Dune Sea and Headland
  Run lines had 8 and 24 km of motorway, not counted as "main road" at first). `measure.mjs` now
  reports `motorwayKm` and `ringloop.mjs` penalises it; Headland Run is routed with `fastbike`.
  A waypoint that lands on a motorway beside the lane makes the router detour to the next
  junction: `prep.mjs` drops such waypoints and routes again (it prints the detours).
- **Short climbs lose height.** The builder smooths the 100 m plan (σ 60 m) before it lays the
  pitches, so a 500 m wall of 43 m came out at 33 m. `gains.mjs --update` writes a factor per climb
  into `boost.json` (built gain against the old climb's), `prep.mjs` raises the plan along the
  climb by it and lets the extra height go again over 70 % of the way to the next climb (150 to 1500 m: a quicker release made the descent after a top steeper than the plan and Wall Lanes broke the 16 % limit). Long climbs need none.
- **Needles (road drawn twice).** The router can ride out along a finger of lane to a waypoint and back, so two legs of the line run side by side: Dolomite Crown km 5.9 had them 7 m apart for 120 m (Domen saw two roads laid over each other, 2026-12-18). The builder cuts a finger where the legs are the same vertices (`dead end cut`) but not when they are two parallel ways. `findneedles.mjs` (legs within 16 m, under 4 m apart in height, 60 m or more) lists them and writes `spurs.json`; `addconfigs.mjs` puts them into the config as `spurs: [[lonA, latA, lonB, latB]]` and `build-loop.mjs` goes from A straight to B (`spur cut`). `loops.test.ts` "has no road running level beside itself" fails on any loop, old or new, that still has one. A hairpin is no needle (its legs are at different heights and part at once).
- **Villages and pass restaurants.** `src/world/villages.test.ts` builds every village and wants a restaurant with its car park on a climb of each loop that has one: the climb ids go in `PASS_STOPS` (`world/alpineRestaurant.ts`), here the highest climb of each loop; the test also counts the loops with villages.
- **Checks on the built loops** (`checkbuilt.mjs`): every length within 5 % of the old loop and
  the side view within 9 m (mean) of it; no crossing and no road ridden twice.

### The landscape loops (built 2026-12-09)

Length and climbing as the game counts them. Real places stay in `scripts/real-track/loops.mjs`.

| Loop | Landscape | km | m up | Timed climbs (km, %) | Lakes |
|---|---|---|---|---|---|
| Belltower Hills | Green Hills | 20.3 | 366 | Vine Ramp 1.0 km 5.0, Lower Ridge 2.8 km 3.5, Belltower Ridge 1.3 km 8.1, Chapel Rise 1.2 km 4.8 | – |
| Steepbank Valley | Green Hills | 25.1 | 448 | Steepbank Wall 1.9 km 8.8, Hollyside Rise 0.6 km 5.2, Hollyside Kick 0.8 km 7.7 | – |
| Cellar Ridge | Green Hills | 32.1 | 419 | Press House Kick 0.4 km 9.2, Vine Ridge 3.7 km 3.8, Cellar Rise 1.5 km 4.6 | 1 |
| Whitecrag Hill | Limestone Hills | 13.2 | 183 | Whitecrag Climb 3.8 km 4.1 | – |
| Drystone Plateau | Limestone Hills | 27.5 | 254 | none | – |
| Peatland Plateau | Sprucelands | 13.6 | 202 | Moor Road 2.0 km 6.2 | – |
| Darkwater Shore | Sprucelands | 21.6 | 403 | Shore Rise 1.3 km 6.1, Ridge Road 4.0 km 5.6 | 2 |
| Hollow Lake | Sprucelands | 18.9 | 304 | Hollow Climb 5.2 km 4.7 | – |
| Reservoir Ridge | Sprucelands | 36.2 | 546 | Fir Ridge 2.1 km 5.2, Abbey Climb 1.3 km 8.1 | 3 |
| Twin Tarns | Sprucelands | 36.3 | 716 | Tarn Steps 2.7 km 6.3, Greystone Col 5.0 km 6.3 | 2 |
| Sunflat Basin | Desert | 20.6 | 54 | none | – |
| Scarlet Escarpment | Desert | 23.5 | 408 | Sandstone Drive 6.7 km 4.8 | – |
| Lakewall Pass | High Mountains | 38.2 | 843 | Lakewall Pass, Lake Shelf, Saddle Rise (found) | 2 |

Darkwater Shore: the reservoir's far shore is a gravel path and the paved road above it, like
the roads up to the hill villages north and east, is a dead end. So the loop rides the near
shore, goes into the next valley north and comes back over the hills (decided 2026-12-09).
Hollow Lake is ridden the other way round from the lake road, so its long descent is the
climb; two slip-road circles at main-road junctions (km 1.3 and km 15.6) are cut; its own lake is more than 300 m from the road, so it is not drawn. Sunflat Basin
starts on a straight north of the town roundabout, not on it.

### Belltower Hills (G1, Green Hills)

Real road: the vineyard hills of Goriška Brda in Slovenia, with a few km in Italy. 20.3 km,
about 400 m of climbing as the game counts it, 59–304 m. Start at the foot of the descent after
the old second climb (`13.56013,45.96415`), so the ride opens on the valley lane. Climbs: 1.3 km
at 4.2 %, 6.8 km at 3.5 % to the crest village, 1.3 km at 5.0 %. The steepest stretch is a
13–14 % descent from the last hilltop hamlet (km 17.4–17.8). Routed through ten via points on
the measured line: the first plan's waypoints sat on gravel tracks and the router rode two
dead ends. Seven villages, all renamed.

After the first rides (user, 2026-12-14):

- **Steady pitches.** A climb is blocks of about 600 m at one gradient each (the planned profile's average there, in half percents, at most 2 % off the climb's average, kept off the colour edges at 5, 8 and 11 %), blended over ~100 m. Foot and top keep their heights.
- **Steep ramps.** `ramps` in a climb's config adds 400-700 m at 10.5-13 % to the longer climbs.
- **Centimetre heights.** Rounded to 10 cm with points 4 m apart, the drawn gradient jumped by 1-2 %.
- **Rounder bends.** A hairpin is widened outward (its legs move apart near the apex, so the switchback stays), then corners open to 11 m and hairpins to 8 m radius. Blurring alone cut the tops off the switchbacks.
- **Rails.** The ground beside a planned road is level, so barriers follow the road's shape: the outside of every bend of 35° or more on a slope, and 220 m runs on the downhill side of each climb.
- **Villages.** Made-up mountain villages every 5-10 km, on the climbs too: church square, car park, small park, a shop, houses with gardens. No lights or pavements. The high passes have a restaurant with a car park (`world/alpineRestaurant.ts`).
- Water and houses (user, 2026-12-14). Ground between stretches of road at different heights is
  blended by distance and no step is over 45°. A lake from OSM is kept only where the planned ground
  gives it a flat bed (one was cut 170 m deep at a summit). Lombardy Lakes has two made-up lakes
  beside the road. Rivers (`river` in `loops.mjs`) run 30–70 m from the road on flat stretches,
  always downhill, on five loops; a side road crosses one level with the ridden road, with wooden fences over the water (the
  ridden road never crosses a river). A detour that rode the same road twice (Jura Crest, 2.5 km) is cut. Single houses and farms stand along the roads between villages.


## Real routes (list A)

Famous loops on their real roads, with their real names, towns, tunnels and bridges, in a Free
ride category of their own ("Real routes"). Same builder as the loops
(`node scripts/real-track/build-loop.mjs <id>`), configs in `scripts/real-track/routes.mjs`,
output in `src/routes/real/routes/<id>.json`. Plan, decisions and the as-built table:
`docs/FREE_RIDE_LOOPS.md` §4. What differs from a landscape loop:

- **Road height from a national terrain model** (`lidar` in the config, sources in
  `scripts/real-track/roadheight.mjs`): IGN RGE ALTI 1 m (France), MDT05 5 m (Spain), the
  Lombardy DTM 5 m, USGS 3DEP (1 m in the Bay Area), AHN 0.5 m (Netherlands), Wallonia 0.5 m,
  the Environment Agency 1 m (England), Vicmap 10 m (Victoria). Sampled every 10 m; a list of
  sources fills the gaps of the first (Vaals: AHN, then Wallonia). Less smoothing than the 30 m
  data needs (σ 12 m, λ 40). Why: the tiles mix lakes, cliffs and forest canopy into the road
  (a 13 % pitch on the flat Annecy shore road; 20-37 m of canopy on the Dandenongs).
- **Bridges and tunnels** from OpenStreetMap (Overpass, ways tagged bridge or tunnel within
  20 m, cached in `data/osm/route-<id>-works.json`): a point within 5 m of such a way and
  running along it is on the structure; runs of 3 m or more are carried straight. `works.mjs`
  reads the same file for the tunnels, galleries and bridges the game draws.
- **Published profiles over the climbs** (and descents, `descents` in the config) where one
  exists; kilometres longer than 1 km take their shape from the terrain model within ±3 % of
  the published grade, the printed heights at both ends stay. A climb with no published
  profile from that side keeps the terrain model (`profile: { lidar: true, sources }`) and is
  checked against the published length, gain and steepest 100 m (Talloires, Camerig, Els
  Àngels). With profiles all the way round (Sella Ronda, `allRound`) the leftover height is
  spread over the lap.
- **Grids pulled onto the road** by the difference between the road and the 30 m tiles under
  it (not the terrain model under it, which is the road), leaving out bridges and tunnels, so
  the ground near the road is the same survey as the road and a deck does not lift its valley.
- **Real nature**: land cover (`cover.mjs`, run at the end of the build; `NO_COVER=1` skips),
  real towns with their OpenStreetMap houses (`buildings.mjs <id> --fetch`), the sea from the
  OSM coastline (`sea.mjs`), lakes as on the loops but with their names kept internal.
- **Order after a (re)build:** `build-loop.mjs` (with cover) → `works.mjs <id>` →
  `buildings.mjs <id>` → `check-loop.mjs <id>` (strays from the mapped road, every turn over
  60° with its roads, close passes, road against the ground grid, steepest 20 m) →
  `npm run route-index`.
- `surfaceOk: [[lon, lat, why]]` excuses a stretch the paved check flags within 30 m of a point
  (a speed table mapped as fine gravel in Veyrier-du-Lac).
- **Labels.** `region` (Dolomites, Mallorca, Lake Como...) and `country` go into the route file
  and `routeIndex.json`; the Free ride card shows them under the name. `route-meta.mjs <id>`
  writes the labels, towns, `roadside` and scenery from `routes.mjs` into a built file without
  routing it again (use it when only those changed).
- **Rounded bends** (`roundBends: true`): a centripetal Catmull-Rom curve through every mapped
  node instead of straight pieces between them, where OSM maps a winding road with nodes far
  apart (Old La Honda: 20 m on average, up to 100 m). It passes through each node.
- **Wooded homes** (`woodedHomes: true`, `cover.mjs`): residential land under WorldCover tree
  cover stays forest (houses in the redwoods above Woodside); elsewhere it is built ground.
- **Not a tunnel / underpass** (`works.mjs`): `NOT_TUNNELS` drops a way OSM tags as a tunnel
  that is a bridge over the road (the railway over the GIV-6701 at Bordils). `UNDERPASSES`
  marks a short tunnel under a ski piste (the two below the Passo Pordoi): `RoadWork.underpass`,
  and the field shapes a low bank of earth `ROOF` over the road, level over the portal wings (7 m past the bore) and then falling at 0.35 to both sides
  and 0.9 past the portals, with no hump, shoulder, approach rock face or DEM mountain.
- **Towns** may set `reach` (metres): only houses that close to the road are kept (Celrà's
  street front, Bordils' houses on the plain road). Industrial sheds are not houses.
  `buildings.mjs` fetches a town missing from its cache on its own.

### Aspin and Hourquette d'Ancizan (A11, 2026-12-24)

42.83 km, 1,343 m up, from Arreau: Cadéac, Ancizan, the D113 over the Hourquette, Payolle, the D918
over the Aspin, back through Arreau. The idea is OpenRunner 8346169 (44.98 km); its drawing goes up a
side street in Ancizan and back (750 m), overshoots a bend on the Aspin and doubles back (460 m), and
rides 190 m of Arreau twice. Those are left out. The lap starts on the D929 at the southern edge of
Arreau and ends through the town, not through the Grande Rue.

- **Heights:** the printed heights of the cols-cyclisme profiles (309, 10, 310, 9), each placed where
  the LiDAR HD survey reaches it on the road; between them the survey's shape (`shapeKm`, `shapeGrade`).
- **Ground:** `fine: {km: 1.5, cell: 10, lidar: 'ign-fr-hd'}`. A lidar grid is pulled to the road by its
  own error, not by the 30 m tiles' (`rf` in `build-loop.mjs`). `tightVerge` is needed with such a grid:
  the default rock cutting beside climbs (a 14 m shelf, then a 45° bank) hid the real slope.
- **Cover:** OSM `natural=heath` here is grazed grass on the aerial photo, so `heathByWorldCover` leaves
  it to the satellite classes. `openPasture: 1150` (next to no lone trees on mapped meadow, steep grass
  banks stay green), `broadleafBelow: 1500` (beech), `fixes.noWalls` for the whole lap (grass banks at
  every bend).
- **Water:** `water: {file, width, reach}`: only rivers seen as open water on the photo, with their
  measured widths. **No tunnels**, six bridges.
- **Villages:** `houses: {slate, low, noLights}`: slate roofs, low houses in the villages, no traffic
  lights or apartment blocks.
- **The chapel over the road at Cadéac** (`porch` in the config, `world/porchChapel.ts`): the passage is
  3.8 m wide in reality; the game's road has one width, so the porch is widened to 8.6 m.

Changed after the first ride (2026-12-25, all at the ride's distances):

- **Open country from the chapel to Ancizan:** Cadéac's houses stop at the chapel (`until` on the town,
  `buildings.mjs`), and `scenery.noHomes` keeps the game's own lone houses and farms out of 1.65-3.2 km.
- **Rock** (`rocks`, `rockGates`; `rockfaces.mjs`, written by `route-meta.mjs`, drawn by `world/crags.ts`):
  right 4.55-4.70 km, left 5.00-5.12, left 7.65-8.99, left 37.60-37.90, and both sides at the
  Hourquette's cutting (4 m deep in the survey), as at Sa Calobra's pass. Where it stands is the ride's
  word; its height is the ground's own rise 11 m out in the LiDAR grid, so the long stretch runs
  between about 2.5 and 12.5 m. `crags.open` keeps motorhomes and summit barriers on a road that is not
  walled in; `crags.tufts: 'green'` is a wet range's grass.
- **The D918 from the west at 23.92 km** (`keepRoads`, OSM way 266666301): the side road rule "nothing on
  a hillside" had dropped it.
- **Ground beside the Aspin descent** (`scenery.surveyGround`): beside hairpins the ground was built on the
  mean height of every leg nearby, up to 9 m off either road, with a made 0.9 bank between the legs. That
  drew a ditch along one leg and a mound along the other (31.1 and 31.7 km). On a `surveyGround` stretch
  the ground is the survey's own slope, and only legs under about 30 m apart keep the made bank. Set for
  the rock stretches and 29.85-41.4 km. Over the whole lap it would take the 20 m spots more than 4 m off
  the survey from 2,462 to 477 (of 4,280); the rest of the lap is left as ridden.

### Side roads (look only)

The roads the route meets or passes, from OpenStreetMap, drawn so a real route is not a lone
ribbon through the fields. They are never ridden, but a paved one is built like the ridden road:
on its own levelled bench, a little proud of the ground, joined to the ridden road at its height.

- **Data:** `node scripts/real-track/sideroads.mjs [id] [--fetch]`. One Overpass query for
  every highway within 400 m of the line (cache `data/osm/sideroads-<id>.json`, with tags and
  geometry, so a re-run needs no `--fetch`), kept within its class's reach of the route
  (motorway to tertiary 400 m, residential 220 m, service and track 140 m). Only the main roads
  are written (`MAIN`: motorway, trunk, primary, secondary and their links; Domen, 2026-12-16:
  the lanes, streets and tracks got in the way of the countryside objects). A route whose file
  lists no road still gets no generated spurs. Not kept: tunnels,
  bridges longer than 25 m (`SHORT_BRIDGE`; a culvert or a brook's bridge stays, so the road does
  not break there) and other layers, areas, parking aisles, drive-throughs, private service
  roads, footways, paths and cycle paths. Width: the way's `width` (or `width:carriageway`)
  tag between 2.5 and 12 m, else `lanes` × 3 m, else the class (primary 7, secondary 6.5,
  tertiary 6, unclassified and residential 5, service 3.5, driveway 3, track 3). Paved from
  `surface`, else a track's `tracktype=grade1`, else paved for roads for cars. The part of a way
  on the ridden road's asphalt (within 3.8 m + 0.2 of its line) is cut; a way that comes in to
  the road keeps its own path to the road's edge for up to 40 m (`APPROACH`), so a lane running
  alongside before it turns in still reaches the junction (`j` bit 1 start, bit 2 end). Output
  `src/routes/real/sideroads/<id>.json`: `{roads: [{w, s (1 gravel), j, p: [x, z, ...]}], rings:
  [{x, z, r, w}]}` (roundabouts: see "Junctions" below). Re-run after a rebuild (positions are in
  the route's frame).
- **Profile** (`planSideRoads`, first thing in `buildScenery`): every 4 m along the road the
  ground's height plus `SIDE_SINK` (0.22 m), smoothed along the road (Gaussian, 10 m paved, 6 m
  gravel). Wider roads go first. A road takes exact heights ("pins"): at a junction the ridden
  road's (its asphalt is 2 cm over that, so the mouth lies just under it), and where it runs onto
  an earlier, wider side road that road's height less 1.5 cm (never within 8 m of a junction with
  the ridden road, which wins there). Between two pins the change is eased from one to the next;
  past the outer ones it fades over 14 to 80 m, no steeper than 10 %.
- **Ground** (`TerrainField.setSideRoads`, `FieldInput.sideRoads` for the workers): within the
  road's half width plus 1.3 m (0.5 m for gravel) the ground is `SIDE_SINK` under the road,
  easing back to the hillside over 9 m (4 m for gravel). Not on the ridden road's own shelf
  (within 3.8 + 0.6 to 2.4 m of it, faded), not over a tunnel or gallery and round its portals,
  and applied after the structures, so a road over a tunnel's hill lies on that hill.
  Within `MOUTH_FAR` (3.8 + 7 m) of the ridden road the bench follows the ridden road instead
  (`mouthHeight`): its own height along its grade from `MOUTH_NEAR` (3.8 + 0.4 m) in, easing to the
  side road's out to `MOUTH_FAR`. On a structure only where the two are within 1.5 m (a road at a
  bridge's end meets it; one under a bridge or over a tunnel keeps its height).
  `meshStep` refines an 8 or 16 m ground cell to 4 m, or 2 m, where its two triangles would stray
  more than 0.12 m above the bench (or 0.3 m below) on the road (`sideMesh`, cached; the chunk
  builder stitches it to coarse neighbours). That adds about 5–10 thousand triangles per square
  kilometre round the rider.
- **Drawing** (`buildSideRoads`): sections every 4 m. Paved: asphalt (same colours as the ridden
  road), a 0.8 m gravel shoulder dropping 0.15 m and an earth edge 0.3 m out and 1 m down into the
  ground; a dashed centre line from 5.5 m wide, edge lines from 6.5 m. Gravel: a plain strip with
  a low edge in its own colour. Where the drawn ground still pokes through the middle of the
  asphalt a section is lifted to clear it, eased over three sections each way (under 1 % of
  sections; the edges are left alone, a higher road alongside is a bank against the verge). At a
  junction with the ridden road the mouth flares out by up to 3 m (1 m gravel) over 9 m, on each
  side only as far as that side faces the ridden road (a shallow merge would otherwise spread over
  the grass), the shoulder narrows to nothing, and a last section runs 1.4 m on toward the ridden
  road's centre under its asphalt. Within `MOUTH_FAR` of the ridden road the strips are cut into
  ~1 m cells and every corner takes `mouthHeight` from the ridden road's nearest point (searched
  round the section's nearest sample, `MainRoad`): on its asphalt the mouth lies 1 cm under it at
  that very spot, so on a graded or bending road no corner of a flared mouth comes up through it
  (a flat section across the mouth did, by the grade times the flare). Where another road's surface is on a shoulder, that shoulder
  is left out (the two meet asphalt to asphalt). Sections whose edges would cross on a tight bend
  are drawn in (`unfold`, like `asphaltReach`). One mesh per 400 m cell, hidden past 1.8 km.
- **Around them:** each junction is a `Junction` with `half` (the mouth's width): no yard, rail,
  fence or summit chute rail across it; `occupySideRoads` keeps houses and trees off the road
  and its shoulders. Nothing stands on a side road, its shoulder or a mouth's surface
  (`field.onSideRoad`, part of `blocksProp`):
  - Every static prop (`Props.place`, guard set by `keepPropsOff`): its footprint's centre and
    corners (the model's box) must be off the asphalt and half a metre of bench, unless 3 m or
    more above or below it. Lamps, bins, parked cars (a yard's car at Els Àngels, an apartment
    block's at Sella), hedges, fence bays and houses.
  - Town pavements are tested every metre and leave out any stretch over a side road; the
    town's name boards move out (up to 30 m) to where neither post stands in one.
  - Bridge parapets and their kerb stop where a side road's surface at deck height comes in
    (a road passing under keeps them): the parapet ran into the mouth after Ghisallo's first
    bridge.
  - Arches (start, climb start, summit, 1 km banner) move along the road (nearest first, up to
    40 m) until both legs are clear: Ghisallo's climb-start arch stood across a roundabout. The
    race finish arch stays on its line; its barriers leave mouths open.
  - Hairpin plates move round their bend, the summit board up to 60 m past the line, kilometre
    stones on past a mouth; a climb's stone wall blocks leave it out; fence and rail posts skip it.
  - A town's traffic lights and their zebras move along the street (up to 36 m from its centre)
    to the first spot where no pole stands in a side road's mouth and no zebra crosses one; a
    town with no such spot has no lights.
- **Test:** `src/world/sideRoads.test.ts`, every real route: towns, farms, motorhomes and car
  parks built on the field World builds put no geometry 0.25 to 2.5 m above a side road's
  asphalt; under 1 % of sections with drawn
  ground over the asphalt and never by 1 m, under 2 % lifted, under 3 % with the earth edge short
  of the ground, every junction at the ridden road's height, and every asphalt vertex of every side
  road: under the ridden road's asphalt wherever it is on it, and the drawn ground under it beside
  the ridden road; every roundabout island, splitter island and sign clear of the ridden road's
  asphalt, and no centre line where it rides a roundabout.

### Tidying the side roads (`tidy` in `sideroads.mjs`)

OpenStreetMap maps every carriageway, slip and turning circle, and cutting ways at the ridden
road leaves pieces. Drawn as they came, a route had short roads ending in the grass, roads
stopping a few metres short of the ridden road, a second carriageway running beside it, side
roads zigzagging up hillsides no one would drive, and four-lane roads drawn as two strips
(reported 2026-12-10). The builder tidies each route's roads before writing them, in this order,
and prints what it did per route:

- **Beside the ridden road:** way points within `BESIDE_GAP` (10 m) of its edge and running
  along it (|cos| > 0.92) are not drawn (the ridden road's other carriageway, a frontage lane);
  a piece under 60 m cut off by that is dropped.
- **Dual carriageways as one road** (`mergePairs`): two one-way roads in opposite directions,
  within 26 m and within ~30° of parallel, for at least 20 m, become one two-way road on their
  midline (the shift smoothed over 10 m each way, an end on a roundabout put back on its edge);
  the second one's paired part is dropped and what is left of it is kept as its own pieces.
  Ring arms (both ending on the same roundabout, an entry and an exit round a splitter island)
  pair from 32 m apart and at any angle up to ~70°. So a four-lane road is one road of the wider
  one's width, not two.
- **Small closed loops** (turning circles that simplify to a point) are left out.
- **Hillsides** (`onSteepSlope`, on the route's terrain grid): a road over 30 m with 35 % of its
  length on ground falling more than 15 % (`HILL`, the fall line over 20 m), with 40 % on ground
  steeper than 45 % across it, or with two hairpins or more (turning back over 120° within 20 m)
  on ground 20 % steep across it on average. Whether or not it joins the ridden road: with no
  houses drawn along them, real lanes wandering up a meadow or a wooded slope looked like scars
  (Ghisallo km 3.6, reported twice). This leaves a lot fewer roads on the mountain routes (Col de
  Vence 438 → 119, Ghisallo 379 → 111, Sella Ronda 287 → 127) and few changes on the flat ones.
- **Slips** (`SLIP`, 45 m): a link under 45 m between the ridden road and a roundabout the ridden
  road goes through (it is part of that junction, drawn by the ring and the mouth).
- **Loose ends carried on** (`looseEnds`, `reachRoad`): an end touching no road or ring within
  20 m of the ridden road's edge is carried on to it, 2 m steps turning toward it (at most 0.21
  rad a step, 45 m in all), and joins it (`j` bit 1 or 2).
- **Stubs**: a road under 60 m (`STUB`) with a loose end, one under 120 m (`LONE`) with both ends
  loose, and a group of roads joined only to each other and the ridden road under 60 m in all
  (`smallGroups`; not one on a roundabout). Repeated (up to 8 rounds) until nothing changes, as
  dropping one can leave the next loose.

Test: `sideRoads.test.ts` (every route: no loose end shorter than 59 m, no loose end within
3.8 + 12 m of the ridden road, no side road running beside it for 30 m or more, none with
45 % of its length on ground over 15 % on the terrain grid).

### Junctions: roundabouts, splitter islands, markings and signs

Drawing every OpenStreetMap way as its own strip made a mess where several meet: a roundabout
mapped as five ring ways came out as five short roads with their own shoulders, flares and
centre lines over each other, and the second carriageway of a split approach as a road
overlapping the ridden one with gravel and earth between them. Junctions are now drawn as built.
Dimensions from the US roundabout guide (FHWA / NCHRP 672) and the British DMRB CD 123: single-lane
roundabouts 27 to 55 m across, mini ones under 24 m; a mountable apron round the island for
lorries; splitter islands at least 15 m long; give-way control at a minor road, its line at the
edge of the major carriageway.

- **Roundabouts** (`sideroads.mjs` → `rings` in the side-road file, `RouteDef.sideRings`;
  `world/roundabouts.ts`). Ways tagged `junction=roundabout|circular` are joined end to end into
  rings; a ring that goes at least 85 % of the way round (`RING_CLOSED`) is one roundabout: its
  centre, the radius of its centre line and its width (tags, kept between 6 and 9 m). Its ways are
  no longer roads, and every road that comes in stops 0.3 m inside its outer edge (`j` bit 4 at
  the start, 8 at the end) with a flared mouth toward its centre. In the game (`planRing`) the
  ring's surface is a plane fitted to the ridden road where it rides round it (to the ground
  elsewhere, no steeper than 7 %), so it meets the ridden road flush, and near the ridden road it
  takes its height (`mouthHeight`) like a mouth. The island is as big as the ring allows but its
  kerb keeps 0.6 m off the ridden road's asphalt: a 1.4 m apron of setts behind a 7 cm kerb, then
  grass behind a 20 cm kerb, a low mound, a tree on a big island and shrubs round it. Under 1.2 m
  of room it is a mini roundabout with a painted white dome (left out where the ridden road
  covers the middle). A white edge line runs round the outside, broken where a road comes in;
  shoulder and earth edge like a side road's. The ground is levelled under ring and island (the
  island's bench tilts with the ring). The arms take the ring's height (pins, like a wider road).
- **The ridden road through a roundabout** (`plan.marks`, `world/roadMarks.ts`, `buildRoad(route,
  marks)`): no centre line, and on the island's side no edge line, gravel shoulder or bank (the
  ring's asphalt runs on to the apron). Rails, fences and pavements leave it open (a `Junction`
  over the run, both sides).
- **Splitter islands** (`isleBeside`, `islandStrip`): where a paved side road runs beside the
  ridden road (within 0.9 of parallel, at the same level) 0.5 to 6 m apart edge to edge (the
  other carriageway of a split approach, a slip lane), the gap is an island: kerbs 15 cm high
  along both sides and across both ends, grass on top (paved under 2 m wide), its kerb 0.12 m off
  the ridden road's edge. Closer than 0.5 m the two are one carriageway: the side road's asphalt
  runs on 0.6 m in under the ridden road's edge, with no shoulder between them.
- **Markings:** a broken edge line on the ridden road across every paved mouth (2 m on, 2 m off),
  and a give-way line (0.5 m dashes) across the lane coming in at the mouth of every road 4.5 m
  wide or more, at the ridden road's (or ring's) edge: the lane on the right of the way in, on the
  left where they drive on the left (`drivesLeft`: England and the rest of that list), the whole
  width on a road with no centre line.
- **Signs** (`world/junctionSigns.ts`, one mesh per 400 m cell, hidden past 900 m): a give-way
  triangle a section back from each of those mouths, beside the lane coming in; a roundabout
  warning (blue disc with three arrows over a give-way triangle) 30 m before each roundabout on
  the ridden road, both ways; a chevron board on the island facing every road coming in; a
  keep-right bollard at each end of a splitter island wide enough; a direction board 50 m before
  a junction with a road 6 m wide or more, both ways, arrow toward its side, bars for the text (no
  names), blue in Italy and the Low Countries, green in the US, white elsewhere. A sign stands
  only where it is clear of every road and verge (and 1 m off the ridden road's asphalt), never
  on a structure, and never two in one spot.

### Junction mouths: one surface from the ridden road's edge

A flared end laid over the ridden road left both faults a rider sees at once: gravel and earth
showing in the corners between the two roads, and two layers of asphalt fighting where they
overlapped (reported at Sóller km 34.3 and at the Passo Gardena gantry on the Sella Ronda,
2026-12-10). A paved mouth is now built the way a junction is built: the ridden road's edge is
opened, two kerb returns curve from it into the side road's edges, and one surface fills the
space between, stitched to the ridden road's edge on one side and to the side road's own section
on the other. Code: `world/junctionMouth.ts` (shape), `world/sideRoads.ts` (`planSideRoads`,
`drawMouth`), `world/road.ts` (openings).

- **The ridden road's frame** (`RoadFrame`): a point is (s, v), metres along the ridden road and
  out from its centre on the junction's side, mapped exactly as `road.ts` draws it (`roadPoint`:
  the 4 m segments, the inner edge drawn in on a tight bend), and back by Newton's method. Every
  side-road section the mouth uses must map back within 5 cm; the mouth stops at the first that
  does not (the frame folds deep inside a hairpin) and needs at least three.
- **Kerb returns** (`kerbReturn`): on each side a circle tangent to the ridden road's edge
  (v = 3.8 m) and to the side road's edge. Radii from the usual curb returns: 6 m on a road 5.5 m
  wide or more (least 2.2), 4 m on a lane, 2.5 m on a track (least 0.8), cut by a fifth until the
  circle fits within 40 m along the edge and its tangent within six sections of the side road. A
  side road that stops short of the ridden road is carried on to it first (`reachMain`, up to
  16 m, turning at most 25° per 4 m step).
- **The surface** (`mouthGrid`): a Coons patch in (s, v) between the ridden road's edge, 0.3 m in
  under its asphalt (`MOUTH_TUCK`), the two returns and the side road's section at the cut (the
  first section clear of both returns and 1 m off the edge, at most 18 sections in). Smoothed,
  and refused (plain flared end instead) if any cell folds. Heights: on the ridden road's
  asphalt the drawn plane there, 5 mm under it; out from it the side road's own height, eased in
  between `MOUTH_NEAR` and `MOUTH_FAR`. The side road's material has a weaker polygon offset than
  the ridden road's (`SIDE_DEPTH`), so where the two meet the ridden road's asphalt is on top.
- **Openings** (`RoadOpening`, `buildRoad(route, marks, openings)`): along the mouth (sA to sB)
  the ridden road draws no gravel shoulder or earth edge on that side; the mouth's own verge
  starts from the ridden road's edge section there (`roadEdgeSection`) and turns into the side
  road's shoulder at the cut. Its edge line is broken across the mouth (`plan.marks`).
- **Two ways into one mouth** (a road mapped as two ways meeting at the junction): the second
  ends in the first's mouth, 4 cm under its surface, with no mouth of its own; the mouth's verge
  is not drawn over it.
- **No give-way where traffic leaves:** a one-way road whose traffic runs away from the junction
  (`o` in the side-road file, from the way's `oneway` tag) gets no give-way line or sign. A
  slip road that joins at under ~35° (`TAPER_COS`) is a taper: no flare, no give-way.
- **Ground:** the field gets a bench along each return and across every other row of the
  surface, so no ground comes up through it.
- **At a roundabout** (`RingFrame`): the same mouth, in the ring's own frame instead of the
  ridden road's. s runs round the ring's outer edge, v out from it, through a log-polar map
  (s = -θ·ro, v = half + ro·ln(ρ/ro), ro the outer radius), which keeps angles, so the kerb
  returns are still circles. The ring's shoulder, skirt and edge line are left out across each
  opening (`PlannedRing.openings`). About two arms in three get one (Annecy 24 of 27); the
  rest are too short or meet another mouth or the ridden road's own arm, and keep the flared end.
- **Where it is not built** (about one paved join in six): roads that run along the ridden one
  instead of leaving it, ones too short or folding back within a few metres, and returns that do
  not fit. Those keep the flared end tucked under the ridden road's asphalt.
- **Test:** `sideRoads.test.ts` checks every asphalt vertex of every side road against the
  ridden road's drawn surface (at least 2 mm under it wherever it is on it), the drawn ground
  under the mouth beside it, and islands and kerbs clear of its asphalt.

### Barrier runs (`roadside`)

What lines a real road on set stretches, with the reason in `note`:
`roadside: [{ km: [a, b] | climb: '<name>', kind: 'metal' | 'stone' | 'wood', side: 'left' |
'right' | 'both', valley?: true, note }]`. `valley` puts it only where the ground 6 m out
falls 1.6 m or more below the road, or 16 m out 3.5 m (past the levelled bench) (gaps up to 30 m closed, pieces under 16 m dropped).
Never in a town, at a junction, by a climb's finish or on a structure; a hairpin's own rail
stays. Posts on a falling verge stand on legs down to the ground; a stone parapet there on a
masonry footing. `wood` is the timber-clad steel barrier of scenic roads (Mallorca). Sources
per route are in its `routes.mjs` comment.

### Eight older routes matched to the real places (2026-12-30)

Cheddar, Annecy, Vaals, Els Àngels, Ghisallo, Old La Honda, Vence and Sóller: houses at every mapped
building in the region's own style, landmarks, rivers, fields, rock and abysses from the ride lists. The
lists, the method and the open guesses are in `docs/REAL_ROUTES_DETAILS.md`; the order the scripts run in
is in `scripts/real-track/CLAUDE.md`.

### San Pellegrino and Valles (A12, 2026-12-24)

54.6 km, 1,534 m up, clockwise from Predazzo: SS48 to Moena, its old centre by the Strada Riccardo
Löwy and the Strada de Sèn Pelegrin (not the bypass: the published climb starts in the centre), SS346
over the San Pellegrino, right at the junction above Falcade, SP25 over the Valles, SS50 past
Paneveggio and Bellamonte.

- **Heights:** cyclingup.eu (San Pellegrino) and Climbfinder (Valles, both descents), read off their
  profile images; between the printed heights the survey's own shape (`shapeKm`, `shapeGrade`). The
  two surveys alone give 1918 and 2031 m at the passes (signs: 1918 and 2032). Predazzo to Moena and
  Paneveggio to Predazzo have no published profile and follow the survey.
- **Surveys:** Trento to its border on both passes, Veneto between them; where they overlap their
  middle difference is 0.3 m. The Veneto one has short holes on the Valles side (longest 200 m).
- **Ground:** `fine: {km: 2, cell: 15, near: 560}` with `tightVerge`.
- **Water:** the named rivers only; the small mapped streams and anything falling faster than 1 in 4
  are left out.
- **Forest:** OpenStreetMap's areas over the satellite land cover; where the map says scrub and the
  2021 satellite sees trees, forest (`scrubByWorldCover`).
- **Tunnels:** 22 m on the SP25 and 534 m on the SS50 by the lake; the 39 m one at 42.82 km is a
  gallery (`GALLERIES` in `works.mjs`: OpenStreetMap says tunnel, a rider of the road says gallery),
  and the ski piste crosses over the road at 11.13 km (`EXTRA`, an underpass). **Not in:** a rockfall
  gallery of about 100 m was being built at the long tunnel's Rolle end in 2025; its completion was
  not confirmed and OpenStreetMap does not map it. Add it to `GALLERIES` in `works.mjs` once it is.
- **Buildings:** `world/sanPellegrinoValles.ts`. The churches of Bellamonte and Paneveggio are plain
  models of the mapped size; which side of Forte Buso faces the valley is a guess. The restaurant
  stands on the left at 27.68 km as asked; OpenStreetMap has the Ristorante Dolomiti at 27.85 km.
- **Ski jumps** (`world/skiJumps.ts`): the stadium outside Predazzo, right of the road at 2.1-2.5 km,
  six jumps on their mapped outlines. The survey already holds the landing hills, so the mats are laid
  on it; inruns, judges' tower, stands and masts are models (heights judged from street photos).
  The big hills' landings run between their two mapped edges down to the outrun, a flat bowl on its
  mapped outline (way 257604380) with boards round it, open where the road comes in; stands, houses
  and the roof (way 263403529) are on their mapped outlines too. `fixes.surveyAt` gives the whole
  centre the survey's own ground: the usual ground beside a road tilted the outrun by 6 m. Mapped
  but not built: the gondola station building, the metal footbridge, the path behind the stands.
- **The road to the ski jumps** (`accessRoads`): off the SS48 at 2.06 km, right, over the Avisio on a
  34 m bridge (way 25916989; `world/sideBridges.ts`) to the car park, and a second one under the roof
  to the outrun.
- **Predazzo in two parts:** the start line is in the middle of the town, so it is two entries, the
  second with `part: 'north'` and `span: [0, 948]`, out to the roundabout. No name board stands on the
  start line (`TownSpan.joined`). From about 720 m on the map has a few big buildings with gaps; ten
  street-front houses there are **added by choice** (`ADDED` in `buildings.mjs`), not mapped.
  `meadows` in `routes.mjs`: the satellite reads the plastic mats as bare rock, so rock and scree
  inside that ring become grass (`cover.mjs`).
- **Set places, from the first ride (2026-12-25); do not undo them on a rebuild.** All in the A12 entry
  of `routes.mjs`, written by `route-meta.mjs` (run it after a rebuild):
  - `roadside`: every barrier with its side. On the Valles descent a corner's rail stands on the
    **outside**: left of a right-hand bend, right of a left-hand one (the test checks the turn).
    `fixes.railsFirst`: these rails stand instead of the climbs' own stone blocks and hairpin rail.
  - `fixes.survey`: the survey's own slope at 9.40-9.54 (both sides), 9.64-9.76 (both) and 30.86-31.12
    km (right). A longer span at Moena took houses away: they lose their level place. `noWalls`
    9.38-9.56 right, where a stone wall would grow. `surveyGround` 49.2-53.7 km: the shaped banks
    below Bellamonte; four hairpin walls went with the steep banks they held.
  - `fixes.walls`: brick-brown stone walls, right, at 42.87-43.37 and 44.70-44.99 km.
  - `rocks`: right, at 30.84-31.08, 44.20-44.69 and 46.95-47.18 km.
  - `keepRoads`: the SP346 on toward Falcade at the foot of the Valles climb. `dropPylons`: one of the
    two parallel lines at the entrance to Moena (by OSM way, whole or between two distances).
  - Test: `src/world/sanPellegrinoVallesRide.test.ts`.

## Adding the next road

1. Fetch the OSM ways for the road into `data/osm/<name>.json` (Overpass; ask
   for `out geom tags`).
2. Add a config to `CONFIGS` in `scripts/real-track/build.mjs`: OSM file, `from` and `to`
   points, the way where the climb starts (or a `climbStart` coordinate, when the
   profile begins in the middle of a way), the summit point (look for a
   `mountain_pass` node), elevations, how the hairpins are numbered, and `towns`
   (name, `fromM`, `toM`, metres from the valley end of the road). A resort at
   the top is one of those towns, on the stretch where the road actually passes
   through it.
3. The climb must already exist in `data/real-climbs.research.json` with its profile
   (`source_segments`) and sources.
4. Run the script. Check that the length is within ~2 % of the published value and that
   the hairpin count matches. Add a test like `track.test.ts`.
   Options for a road that needs them: `anchors` (marks printed on the published chart,
   pinned where they are on the line, so the published height holds at each one),
   `offRoad` on a lake in the places file (water level from the terrain inside the
   outline, for a lake that is not beside the road) and `lotMaxDistance` (leave out
   parking that is not beside the road). The Passo di Gavia uses all three. `loopBack`
   (way ids from `to` back onto the line) rides a real one-way loop at the top instead of
   the balloon turn; Tre Cime uses it round Rifugio Auronzo.
5. The script ends by building the land cover (see "Land cover"). Check its printed class
   shares look like the mountain, and add the id to `ROADS` in `src/routes/real/cover.test.ts`.
6. `npm run track-index`: regenerates `src/routes/real/trackIndex.json` (climb length and climbing
   per road, for the Free ride list). `src/routes/real/trackIndex.test.ts` fails when a track
   was added or rebuilt and the index was not. That is the whole wiring: the game finds the
   road by its file name (`tracks/<id>.json` = climb id) and fetches it when it is needed.
   Merging two branches that each added a road: take either index, then run
   `npm run track-index` again.
7. `node scripts/real-track/works.mjs` (add the road and its OSM files to `ROADS` first):
   tunnels, galleries, bridges and toll booths. `--fetch` asks Overpass for toll booths again.
   A road with a tunnel or gallery: follow "Adding a tunnel or gallery".

## Land cover at runtime

How the game uses a road's land-cover grid (`terrain.cover` in the track
JSON, `<id>.cover.bin` beside the heights). Where the data comes from is the
data section; this is what the terrain does with it.

- **Loading.** `loadRouteTerrain` fetches the cover with the heights, once per
  file, and puts it on `route.cover`. A missing or broken file leaves it null
  and the road keeps the generated look. The world passes it to the terrain
  workers in `FieldInput.cover`. Heights now stay unsigned decimetres
  (`DemGrid.scale = 0.1`) instead of a Float32 copy per worker.
- **Reading.** `TerrainField.coverAt(x, z)`: fine grid first, then far, the
  nearest node (node (i, j) sits at x0 + i·cell, z0 + j·cell, like the
  heights), and a node with 0 falls through to the coarser grid. `coverMix`
  gives the four surrounding nodes' weights per class, for colour.
- **Slope for colour.** On a road with a DEM the steepness that colours a face
  is the DEM's over 25 m around the face centre (`demNormalY`), not the
  triangle's own normal. The invented facets and bumps stay in the geometry
  never decide the class, and a face has the same class on the 8 m mesh
  beside the rider and the 64 m far tiles. One exception for the rock blend
  (below): within 40 m of the road a face steeper than about 40° (a cut at a
  hairpin) greys by its own normal. Generated roads keep the triangle
  normal and look exactly as before (`terrainCover.test.ts` pins that).
- **Colour.** Where cover is known: rock and cliff are the only grey (darker
  the steeper the real ground), scree the pale stone (the gravel colour where
  the road sets `screeLine`), glacier snow, forest the forest floor, scrub a
  darker olive, meadow, water and built-up the altitude grass. **Steep ground
  shows its rock** (Nov 2026, the brother's playtest: everything read as grass,
  unlike the homepage valley): on meadow and scrub, from about 35° of real slope
  (DEM over 25 m) the rock colour blends in, fully grey (up to 92 %, in 16 m
  noise patches) from about 50°; a little less below the treeline-900 m, and
  the forest floor at 45 % of that (its trees stay). Steep cuts beside the road
  (the face over ~40°, within 40 m) grey the same way. Above that, slope
  darkens vegetation by up to 12 %. **Above `screeLine`** (Ventoux) meadow,
  scrub and the dwarf-pine floor fade to the pale gravel over 150 m (85 % / 70 %),
  and the dwarf pine there thins to 30 %: WorldCover maps the bare summit as
  grass and tree cover, and it rode green. **Bushes** (slot 3) take 60 % of
  their tint from the ground colour under them (`propTints`, sampled in the
  worker; a step darker than the ground), so a bush on dry high grass is olive
  and one in the wood dark. Seasonal snow above `snowline` settles only
  on bare classes. Lake sand and the worn verge are as before. The
  treeline/noise look runs only where cover is 0. Scree (WorldCover's "bare /
  sparse vegetation" under 35°) gets soft 40 m patches of dry grass, up to 45 %,
  so a high slope reads as stony grass, not one pale sheet; a road with
  `screeLine` (Ventoux) keeps its bare gravel.
- **Rock tone.** `scenery.rockTone` ('pale' limestone/dolomite, 'grey' schist
  or granite, 'dark' shale, 'limestone' the weathered mid-grey of the Mediterranean ranges,
  so a bare top does not read as snow) replaces the biome's rock, dark rock and scree
  colours (`paletteFor` in `terrainChunk.ts`) and tints the rock props
  (`ROCK_TINT` in `terrain.ts`). Omitted keeps the biome's.
- **Props.** Forest keeps its trees up to about 45° of real slope (they shrink
  in the last 200 m below the treeline). Above the road's (noisy) treeline a
  forest cell grows dwarf pine instead: WorldCover's "tree cover" up there is
  krummholz, and full spruces stood at 2,300 m on the Galibier. Meadow gets the
  odd lone tree below the treeline. Scrub gets the Blender `mugo` in prop slot 3
  (`PROP_SCRUB`; `scrubGeom` is the fallback). Boulders only on rock, scree and
  cliff faces under ~52°, plus the ground within 25 m of a cliff node (the cliff
  foot, bigger and denser). Open scree away from cliffs gets stones of
  0.3-1.2 m instead (scree is rubble; Ventoux's summit read as a field of
  5 m blocks). Pale-limestone roads tint the mid-grey Blender rocks up to the
  pale ground rock (`ROCK_TINT.pale`). They keep their whole width off the asphalt and sink
  by 20-88 % of their size with the slope so the downhill edge does not float.
  Glacier, water and built-up stay empty.
- **Cliff faces** (`PROP_CLIFF`, slot 4, `cliff_face_a`–`c`): on cliff cells
  (OSM cliff lines) where the DEM is steeper than 0.25, half the points of their
  own 12.5 m grid (18 m on coarser near tiles, 25 m and 1.3x bigger on far
  tiles), and on 30 % of bare-rock points steeper than `STEEP_ROCK` (rise over
  run 1.0, ~45°): OSM maps few cliffs (Giau's towers are "bare rock") and a 30 m
  DEM smooths a wall to 45-60°. The slope is the DEM's alone over 20 m (the
  invented bumps would tip a 37° slope over the line). The front (+Z) turns
  downhill (`atan2(dx, dz)` ±0.15 rad), so the width runs along the contour;
  the base is 1.5 m per unit of scale below the lowest ground under the front
  and both ends, and the centre stays `CLIFF_HALF_WIDTH` (9 m) x scale + 3 m off
  the road. Cliffs, scree and boulders draw with a plain rock material: the
  trees' wind sway grows with height and would bend a 14 m face.
- **Scree patches** (`PROP_SCREE`, slot 5, `scree_patch_a`/`b`): on scree cells
  only, 5 % of the near prop points, sunk until the downhill edge meets the
  slope, off the road by their radius. Cliffs and scree have no code-built
  fallback; without the Blender models the slots draw nothing.
- **Tree models per road.** `scenery.trees` (`conifers` for slot 0,
  `broadleaves` for slot 1; Blender names, a name twice is twice as common)
  replaces the biome's set. Ventoux: holm oak, beech, larch, spruce_b for the
  Atlas cedar; Vršič: beech, larch, some spruce; Stelvio: larch, spruce_b for
  stone pine; Alpe d'Huez: mostly larch; Tre Cime: larch, some spruce_b. Each road's `sceneryNote` cites the
  source; `sceneryHints.test.ts` checks the names exist and reach the route.
- **Mediterranean ground** (`biome: 'mediterranean'`, Mallorca, Col de Vence): olive and straw
  grass with patches of red-brown soil, a dark olive forest floor, grey limestone; houses in the
  Mediterranean style. `scenery.foliageTint` multiplies tree and bush colours (Mallorca's dusty
  olive-grey pines and oaks).
- **Treeline.** Cover wins over `treeline` wherever it is known, except that
  forest above it grows dwarf pine (above). Roads without cover still need the
  scenery hints in `climbs.json` (with a `sceneryNote` giving the sources).

## Credits and licence

See `ATTRIBUTION.md`. The track files are derived from OpenStreetMap (ODbL): if the app
goes public, show "© OpenStreetMap contributors" and share the track data under the
same licence.
