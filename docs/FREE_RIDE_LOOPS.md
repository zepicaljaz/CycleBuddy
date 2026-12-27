# Free ride: real routes and landscape loops

First written 2026-11-30, reorganised 2026-12-08 into two lists, both lists revised 2026-12-09 (4.1, 5.2),
list A revised again 2026-12-10 (4.6). **Both lists are built** (status in section 2): list B's 13
landscape loops, and eleven real routes in list A (A10 is not to be built; A11 and A12 added 2026-12-24). This file was the brief
for building them; it now also records what was built and why. Read it with `CLAUDE.md`, `docs/REAL_ROADS.md`,
`src/routes/CLAUDE.md`, `src/routes/real/CLAUDE.md` and `scripts/real-track/CLAUDE.md`.

| List | What it is | Names | Nature | Where in Free ride |
|---|---|---|---|---|
| **A. Real routes** | 11 famous real-life loops (10 planned, A10 dropped; A11 and A12 added 2026-12-24), Sella Ronda first, no repeat of a real climb already in the game | Real names, region shown under the name | The real place | New category beside Real climbs |
| **B. Landscape loops** | 13 shorter loops for the existing landscapes | Made up, never a real place | The landscape's look | Inside High Mountains, Green Hills, Limestone Hills, Sprucelands, Desert |

Both lists ride on **real roads with real terrain**: the line, bends, hairpins and the ground
around them come from map and elevation data. That is the point: the generated worlds' climbs
and hairpins do not look realistic. The two lists share one new loop builder.

Companion files (research only, not game data):

| File | What it holds |
|---|---|
| `data/loops/real-routes.json` | List A: measured figures, road line (`path`, lon/lat), height every 100 m, detected climbs |
| `data/loops/real-routes-candidates.json` | List A router waypoints |
| `data/loops/proposals.json` | List B: same fields, plus `gameId`, `gameName`, `landscape`. Keys are the real places (internal). Also two unused spares |
| `data/loops/candidates.json` | List B router waypoints |
| `data/loops/measure.mjs` | The measuring script |
| `data/loops/book/` | Builds the route book page (maps and profiles) from the two JSON files |

**Read this with the route book page** (https://claude.ai/artifact/WHtX5Y8n8jabwmDaQ3CY3s,
private to Domen): both lists, each loop with a top-view map (climbs marked and numbered) and a
height profile on a shared scale. Rebuild it after changing the data:
`node data/loops/book/gen.mjs data/loops <out.html>`, then republish the page.

## Prompt to start the next session

> Read `docs/FREE_RIDE_LOOPS.md`. Both lists are built on `feature/real-routes` (section 2);
> the last round of changes is 4.6. Next: whatever Domen finds when he rides list A, and the open
> points at the end of 4.6. Rebuild a route with the steps in `scripts/real-track/CLAUDE.md`
> (`build-loop.mjs`, `works.mjs`, `buildings.mjs`, `sideroads.mjs`, `check-loop.mjs`,
> `npm run route-index`, its picture). Do not redo the research.

Start it in the main repository folder on `feature/real-routes` (or `main` once it is merged).

---

## 1. What was asked

**2026-11-30.** New, shorter loops for each landscape, so a suitable ride is easier to find, with
terrain like the real climbs:

| Landscape (`regions.ts` id) | Loops | Length | Climbing |
|---|---|---|---|
| High Mountains (`high`) | 1 | 30 km | 800 m, 2 climbs |
| Green Hills (`green`) | 3 | 20–40 km | 300–600 m, 2–3 climbs |
| Limestone Hills (`limestone`) | 2 | 10–30 km | 200–500 m |
| Sprucelands (`spruce`) | 5 | 15–40 km | 100–700 m |
| Desert (`desert`) | 2 | 15–30 km | one flat, one hilly |

The research picked real roads for these. Real-life loops were not the user's first idea.

**2026-12-08, the user's decision:** two separate lists.

- **Real routes:** the 10 most famous real-life loops, Sella Ronda included. Not all of them epic
  mountains.
- **Landscape loops:** the nature must match the landscape, but the road, route and hairpins must
  match the real road. Similar to the loops found on 2026-11-30, **without real names of real
  places**.

## 2. Where things stand (2026-12-10)

- **List B** (13 landscape loops): built 2026-12-09 on `feature/landscape-loops`, merged into
  `feature/real-routes` (7.5, `docs/REAL_ROADS.md` → Real loops).
- **List A** (real routes): nine built on `feature/real-routes` (4.5), changed after Domen's
  ride-through on 2026-12-10 (4.6): A2 is now the Col de Vence loop, A7 is built, A10 is not to be
  built. Every route has its region, side roads, picture and barrier runs. Not merged into `main`
  yet: the pull request waits for Domen's review (`gh` was not logged in, so it opens from
  https://github.com/zepicaljaz/CycleBuddy/compare/main...feature/real-routes).
- The research files in `data/loops/` and the route book describe the plan as measured on 30 m
  data; A2 and A7 there are the old Col d'Èze and the plan for Cheddar. The game's numbers are
  in 4.2, 4.5 and `src/routes/real/routeIndex.json`.

History, 2026-12-08 (before anything was built):

- Research only. No game code, track, terrain or preview image existed for any of these.
- This file, `data/loops/` and its README map line are **uncommitted** (working copy on branch
  `ui/climb-power`). Commit them on their own `docs/` branch before building.
- Since 2026-11-30, `main` gained: `ui/free-ride-tiles` (Real climbs card picture, two-row picker),
  `fix/climb-starts` (a climb can start partway up a road), `fix/road-double-layer` (a retraced
  road is drawn once), hairpin retaining walls, and the real roads Tre Cime, Gavia and Madeleine
  (13 real climbs in `src/routes/real/tracks/`). Re-read `docs/REAL_ROADS.md`.
- **Gradient rule on `main` is unchanged.** Tre Cime was ported to `main` with the published
  profile, not LiDAR (the Veneto server did not answer); `lidar.mjs` exists only on
  `feature/real-road-tre-cime`. So no elevation-data exception exists yet.
- Misurina's houses (Tre Cime) lie on list B's Lakewall Pass. List A no longer reuses an existing
  real road (Ventoux and Vršič were dropped on 2026-12-09).

## 3. Decisions

Answered by the user on 2026-12-09, before building the landscape loops:

| # | Question | Answer |
|---|---|---|
| 1, 2 | **Gradient without a published profile** (list B, and the road between published climbs) | **Open elevation data**: national LiDAR where free, else the best open DEM, smoothed, spikes removed, ramps capped under 16 %. An exception to the house rule for these loops; written into `CLAUDE.md` and `docs/REAL_ROADS.md` with the first loop. List A climbs still follow published profiles where they exist |
| 3 | Length limit | Settled: all routes are inside 12–90 km |
| 4 | **Paved road** | **Yes**: re-route path and gravel stretches on paved road, report how the numbers change |
| 5 | **List B nature** | **The landscape's generated pattern**, not the real land-cover map. The real place gives road, terrain and water only |
| 6 | A flat real route under 12 km | Not wanted now (A7 became a flat loop instead) |
| 7 | Existing generated loops | Stay in their landscapes |
| – | Git | **One branch for everything**: `feature/landscape-loops` from `main` holds this brief, `data/loops/` and the loops; one pull request at the end |

---|---|---|
| 1 | **Gradient between published climbs.** Climbs with a published profile follow it (house rule). The flat and rolling road between them has no published profile. Use elevation data there (LiDAR where free, else Terrain Tiles smoothed), as the valley run-ins of existing real roads already do? | Yes, and write it into `CLAUDE.md` and `docs/REAL_ROADS.md`. It is Domen's rule, so it needs Domen's yes |
| 2 | **List B climbs** mostly have no published profile (they are small hills). Elevation data for the whole loop, checked against any published figure? | Yes, same exception, Domen's yes |
| 3 | **Length limit.** Settled 2026-12-09: Vršič and Predil (92 km) was dropped; the longest route is now 52.7 km, inside 12–90 km | – |
| 4 | **Paved road.** Some list B loops use paths (section 6.2). Move them to paved road even if length changes? | Yes |
| 5 | **List B nature.** Use the real land-cover map for *where* forest and open ground are (with the landscape's trees and colours), or the landscape's generated pattern? | Real map: it fits the real road. The colours and trees still come from the landscape |
| 6 | **A flat real route.** The famous flat loops (Central Park about 10 km, Richmond Park about 11 km) are under the 12 km minimum. Add one as two laps? | Ask; not in the 10 |
| 7 | **Existing generated loops** stay in their landscapes | Keep them |

**List A, answered by the user on 2026-12-09** (before building the real routes):

| Question | Answer |
|---|---|
| Precision | Every turn on the real road; real terrain, nature, tunnels, villages; nothing to see through. Check each route turn by turn before showing it |
| Tunnels | Use the tunnels and galleries built for Mangart (`works.mjs`, `roadWorks.ts`; `docs/REAL_ROADS.md` → "Adding a tunnel or gallery") |
| Order | All ten, then the user reviews them together |
| Git | `feature/real-routes`, from `feature/landscape-loops` with `feature/real-road-mangart` merged in |
| Trees outside Europe | New low-poly models: redwood (A6), tree fern and gum tree (A10) |

---

## 4. List A: real routes

### 4.1 Changes asked on 2026-12-09

| Route | Decision |
|---|---|
| A1 Sella Ronda | Keep; **start moved** to just before the foot of Passo Gardena |
| A2 Mont Ventoux loop | **Replaced**: Ventoux is already a real climb. Now Col d'Èze from Nice |
| A3 Vršič and Predil | **Replaced**: too long (92 km). Now Sóller and Valldemossa, Mallorca (52.7 km) |
| A4 Madonna del Ghisallo | Keep; **start moved** to km 30, on the lake road, so it does not start on a climb |
| A5–A10 | **Replaced**: the router did not follow the real circuits (Innsbruck, Zürich, Box Hill, Valkenburg, Flanders, Montréal). The new loops were each measured on their real roads |

Second round, same day:

| Route | Decision |
|---|---|
| A1, A3, A4, A5, A6 | Keep as they are |
| A2 Col d'Èze | **Start moved** to km 25, on the coast road near Èze, so the ride does not start with the climb |
| A7 Cheddar Gorge | **Replaced by a flat loop**: Cheddar and the Somerset Levels, 24.5 km, 106 m |
| A8 Vaalserberg | **Start moved** to km 5 (this also takes the Vaalserberg off the start line) |
| A9 Els Àngels | **Start moved** to km 25 |
| A10 Dandenongs | **Start moved** to km 25. The user asked whether the flat, dead-straight road is a glitch: it is not. From km 23.7 to 29.8 of the measured line the loop runs on two straight suburban main roads (Montrose west, then south) on the plain below the hills, 119–136 m. A curvier way back down Basin–Olinda Road is possible if wanted |

The user's rules from this round: no loop that repeats a real climb already in the game (Ventoux,
Vršič, Mur de Huy and the rest in `src/routes/real/climbs.json`), keep routes well under 90 km,
and do not start on a climb. The dropped routes stay in `real-routes.json` with a `dropped` note.

### 4.2 Summary

As built (2026-12-10; game numbers from `routeIndex.json`; the research numbers were within about
±10 % of these):

| # | Id | Name in game | Region, country | km | m up | Height m | Type | Climbs (ride order) |
|---|---|---|---|---|---|---|---|---|
| A1 | `sella-ronda` | Sella Ronda | Dolomites, Italy | 51.2 | 1,650 | 1526–2240 | Mountain | Gardena, Campolongo, Pordoi, Sella |
| A2 | `col-de-vence` | Col de Vence loop | Côte d'Azur, France | 54.5 | 889 | 265–1023 | Mountain | Col de Vence (replaced `col-d-eze` on 2026-12-10) |
| A3 | `soller-valldemossa` | Sóller and Valldemossa | Mallorca, Spain | 50.1 | 989 | 14–498 | Mountain, coast | Can Costa, Coll de Sóller |
| A4 | `ghisallo` | Madonna del Ghisallo loop | Lake Como, Italy | 33.1 | 697 | 205–765 | Mountain, lake | Madonna del Ghisallo |
| A5 | `lake-annecy` | Lake Annecy | Haute-Savoie, France | 37.5 | 200 | 448–555 | Flat, lake | Côte de Talloires |
| A6 | `old-la-honda` | Old La Honda loop | Santa Cruz Mountains, California, USA | 30.2 | 740 | 107–710 | Hilly, forest | Old La Honda |
| A7 | `cheddar-levels` | Cheddar and the Somerset Levels | Somerset, England | 24.4 | 109 | 6–61 | Flat | none |
| A8 | `vaals-three-countries` | Vaalserberg and the three-country point | South Limburg, Netherlands and Belgium | 25.1 | 432 | 113–326 | Hilly | Camerig, Vaalserberg |
| A9 | `els-angels` | Els Àngels from Girona | Catalonia, Spain | 39.9 | 500 | 48–467 | Hilly | Els Àngels |
| A10 | `dandenongs-1in20` | The 1 in 20, Dandenong Ranges | Victoria, Australia | – | – | – | – | **Not built** (Domen, 2026-12-10: don't create it) |
| A12 | `san-pellegrino-valles` | San Pellegrino and Valles | Dolomites, Italy | 54.6 | 1534 | 1013–2032 | Mountain | Passo San Pellegrino, Passo Valles |

Names are places, not race trademarks.

### 4.3 How far to trust the numbers

- These are the **research** numbers (the as-built ones are in 4.2 and 4.5).
- A1 and A4 measured 2026-12-08, the rest 2026-12-09, with BRouter (`fastbike`) and about 30 m
  SRTM. Climbing is our own count, smoothed over about 280 m. Expect about ±10 %.
- All ten follow their real roads. Points to check are in each sheet: A3 (router went out and back
  before the cut), A8 (waypoints missed by up to 600 m).
- Climb detection merged A6's Old La Honda with the Skyline rise; the split is given by hand below. Published profiles must replace these figures before building (house rule).
- Short places where the line passes within 30 m of itself on A2 and A3 are hairpins, not glitches.

| Route | Marked unpaved | Path / track / cycleway | Main road |
|---|---|---|---|
| A2 Col d'Èze (dropped) | 0 % | 2 % | 3 % |
| A3 Sóller | 9 | 13 | 10 |
| A5 Lake Annecy | 0 | **15** | 23 |
| A6 Old La Honda | 0 | 1 | 0 |
| A7 Cheddar Levels | 0 | 2 | 30 |
| A8 Vaals | 3 | 9 | 0 |
| A9 Els Àngels | 3 | 5 | 7 |
| A10 Dandenongs (not built) | 2 | 5 | 67 |

(Shares from the router's way tags on the uncut route. A1 and A4 are almost all main road.)

### 4.4 Route sheets

Climbs are `start km · length · gain · average · top height`, counted from the start the game
uses. Via points (lon,lat) are every tenth of the measured line, from its first point.

#### A1 `sella-ronda`: Sella Ronda, build first

- Dolomites, Italy. Four passes round the Sella massif. 99 % main road (SS48, SS242, SS243,
  SR244). Paved.
- **Start:** `11.78227,46.53198`, 1902 m, just before the foot of Passo Gardena on the Plan de
  Gralba side (km 26 of the measured line, which starts in Arabba).
- Order: Gardena → Colfosco, Corvara → Campolongo → Arabba → Pordoi → Sella → back to the start.
- Climbs: Gardena `0.4 · 5.7 km · 244 m · 4.2 % · 2118`; Campolongo `15.2 · 6 km · 354 m ·
  5.9 % · 1877` (from Corvara); Pordoi `25.2 · 9.2 km · 638 m · 6.9 % · 2237` (from Arabba);
  Sella `40.8 · 5.5 km · 427 m · 7.7 % · 2241`.
- Via: `11.87409,46.49719` `11.83543,46.48438` `11.80317,46.48891` `11.78744,46.49584`
  `11.7709,46.5062` `11.78189,46.52971` `11.80512,46.54605` `11.82884,46.54993`
  `11.87241,46.55196` `11.87382,46.52117`
- Published profiles to find: all four passes from these sides (cols-cyclisme, salite.ch).
- Scenery: `alpine`, `rockTone: 'pale'` (dolomite), larch, spruce; treeline about 2,100 m; open
  meadows and ski slopes at the passes. Towns: Plan de Gralba, Colfosco, Corvara, Arabba. Many
  hairpins: numbered signs where published.
- Elevation: Bolzano (South Tyrol) and Trento DTMs; check licences.

#### A2 `col-de-vence`: Col de Vence loop

- Côte d'Azur, France. Replaces the Col d'Èze loop (Domen, 2026-12-10): most of that one ran
  through Nice and the coast towns, which the game's towns cannot draw well.
- Vence → the M2 (Avenue Henri Giraud, Route de Coursegoules) over the Col de Vence (963 m) →
  the bare limestone plateau → D8 by Coursegoules and Bézaudun to Bouyon → D1/M1 through Le Broc
  past Carros-Village → M2209 to Gattières → M2210 under the Baou de Saint-Jeannet back to Vence.
  Secondary and tertiary roads only.
- **Start:** `7.1307,43.745`, on the Route de Saint-Jeannet above Vence, so the ride does not
  start on the climb.
- Climb: Col de Vence from Vence, 9.70 km, 320 to 963 m, from the cols-cyclisme profile c594
  (segment ends read off its SVG). Foot: the crossroads of Avenue Maréchal Joffre and Avenue Henri
  Giraud `7.10708,43.72461`; top: the OSM pass node `7.07512,43.76062`. In Vence the line rounds
  one block by the one-way Avenue Joffre, as the traffic does.
- Scenery: `mediterranean` ground (dry grass, grey limestone), Aleppo pine and holm oak.
  Elevation: IGN RGE ALTI 1 m.

#### A3 `soller-valldemossa`: Sóller and Valldemossa

- Mallorca, Spain. Sóller → Ma-10 along the cliffs → Deià → Valldemossa → inland to Bunyola →
  Coll de Sóller (old pass road, Ma-11a, many hairpins) → Sóller. The motorway tunnel is not for
  bikes; the loop must take the pass.
- Climbs: out of Sóller `1.4 · 4.2 km · 202 m · 4.8 % · 222`; a rise before Deià `8.5 · 2.3 km ·
  60 m · 2.6 %` (not timed); Deià to Valldemossa `12.1 · 6.5 km · 290 m · 4.5 % · 422`;
  Coll de Sóller from Bunyola `29.8 · 13.9 km · 387 m · 2.8 % · 496` (the pass itself is the
  steep last part; split it with a published profile).
- Via: `2.71473,39.76649` `2.67921,39.7727` `2.64833,39.74996` `2.62316,39.74109`
  `2.62062,39.70995` `2.64002,39.67794` `2.67288,39.66866` `2.69524,39.70073`
  `2.68569,39.72635` `2.69359,39.73933`
- Check turn by turn: the router went out and back to waypoints (70.3 km before the cut, 52.7
  after), and the Coll de Sóller waypoint was 930 m off. Sa Calobra is already a real climb on the
  same island; this loop does not use it.
- Scenery: Mediterranean, olive terraces, pale limestone (Serra de Tramuntana), the sea.
  As built: Mediterranean ground, stone and timber rails (4.6).
- Elevation: IGN Spain MDT (CNIG).

#### A4 `ghisallo`: Madonna del Ghisallo loop

- Lake Como, Italy. Bellagio → Civenna → Madonna del Ghisallo → Magreglio → Valbrona → down to
  Onno → lake road (SP583) back to Bellagio.
- **Start:** `9.28512,45.9282`, 206 m, on the lake road (km 30 of the measured line, which starts
  in Bellagio), so the ride does not start on a climb.
- Climbs: a rise on the lake road `3.0 · 2.8 km · 72 m · 2.6 %` (not timed); Bellagio to Civenna
  `9.3 · 7.7 km · 456 m · 5.9 % · 656`, a short dip, then Ghisallo `18.5 · 1.8 km · 135 m · 7.4 %
  · 754`.
- Via: `9.26187,45.98751` `9.25398,45.96623` `9.26695,45.94618` `9.26305,45.92262`
  `9.26059,45.89107` `9.27594,45.8631` `9.3035,45.88496` `9.29519,45.90564`
  `9.28226,45.93727` `9.26748,45.9672`
- The lake road runs right beside Lake Como: needs the lake as water (`places.lakes`; the
  polygon is huge, cut it to the view distance). The chapel at the top is a landmark.
- Scenery: `alpine` colours, broadleaf (chestnut, beech), cypress near the lake.

#### A5 `lake-annecy`: Lake Annecy

- Haute-Savoie, France. Annecy → west shore (Sévrier, Duingt) → Doussard at the south end → east
  shore (Talloires, Menthon, Veyrier) → Annecy. Flat, with one short climb above the lake.
- Climbs: `26.4 · 1.9 km · 103 m · 5.4 % · 553` above Talloires.
- Via: `6.12896,45.8992` `6.14075,45.86921` `6.16115,45.83967` `6.20293,45.82716`
  `6.21327,45.79444` `6.22807,45.78058` `6.23074,45.81354` `6.21188,45.8434`
  `6.18739,45.86627` `6.16361,45.89772`
- About 15 % is tagged cycle path (the west-shore greenway): build on the D1508 beside it.
- Scenery: lake as water all the way round, `alpine`, limestone mountains (Tournette) around.
- Elevation: IGN RGE ALTI.

#### A6 `old-la-honda`: Old La Honda loop

- California, USA (Woodside, Bay Area). Woodside → Portola Road → Old La Honda Road through the
  redwoods → Skyline Boulevard (SR 35) north along the ridge → Kings Mountain Road down →
  Woodside. Old La Honda is the Bay Area's benchmark climb.
- Climbs: the finder merged them: `2.1 · 14.6 km · 632 m · 4.3 % · 723`. Old La Honda itself is
  about km 4.3 to 8.5, about 350 m at about 8 % (published: about 5.4 km at 7.3 %, to verify);
  then Skyline rises gently to 723 m.
- Via: `-122.25055,37.42803` `-122.24547,37.40686` `-122.24649,37.38956` `-122.25907,37.38132`
  `-122.27858,37.38896` `-122.29593,37.4002` `-122.3167,37.4169` `-122.30252,37.42869`
  `-122.29354,37.43674` `-122.27673,37.43072`
- Scenery: redwood and oak forest, open grass on the ridge. A new tree model (redwood) may be
  needed. Elevation: USGS 3DEP (first US road: check negative longitudes and the projection).

#### A7 `cheddar-levels`: Cheddar and the Somerset Levels (flat)

- Somerset, England. Replaces the Cheddar Gorge loop on 2026-12-09: the user wanted A7 flat.
  Cheddar → A371 along the foot of the Mendips (Draycott, Rodney Stoke) → Westbury-sub-Mendip →
  lanes south across the moors (Bleadney, Panborough) → B3139 west through Theale → Wedmore →
  north past Cocklake → Cheddar. 24.5 km, 106 m, 5–63 m. Router 27.7 km uncut; no stretch ridden
  twice.
- Climbs: none. The highest point (63 m) is on the A371 near Rodney Stoke; Wedmore sits on a low
  ridge.
- Via: `-2.77669,51.27531` `-2.75478,51.25918` `-2.73318,51.24369` `-2.70601,51.23141`
  `-2.72075,51.22063` `-2.74416,51.2056` `-2.77319,51.21349` `-2.80028,51.22512`
  `-2.8043,51.24137` `-2.79474,51.26183`
- Traffic keeps left. About a third on the A371 and B-roads. The dropped gorge loop stays in
  `real-routes.json` (`cheddar-gorge`) if a hilly English route is wanted later.
- Scenery: flat wet moorland with ditches (rhynes) and willows, the Mendip escarpment and the
  gorge to the north. Elevation planned: Environment Agency LiDAR (open). **As built
  (2026-12-10):** the EA server refused every request (429), so the ground is the 30 m tiles,
  smoothed; land cover is WorldCover only (Overpass was down).

#### A8 `vaals-three-countries`: Vaalserberg and the three-country point

- Limburg, Netherlands, and Belgium. Vaals → Vaalserberg to the point where the Netherlands,
  Belgium and Germany meet (the highest point of the Netherlands) → down through the Belgian
  border lanes → the Geul valley near Epen → back over the hills to Vaals.
- **Start:** `5.99693,50.74819`, 226 m, in the Belgian border lanes (km 5 of the measured line,
  which starts in Vaals).
- Climbs: out of the Geul valley `5.6 · 4.4 km · 151 m · 3.4 % · 273`; Vaalserberg
  `15.0 · 3.3 km · 132 m · 4.1 % · 313`, then down to Vaals and on to the start.
- Via: `6.01599,50.76778` `6.01886,50.7569` `6.00802,50.7505` `5.97995,50.74921`
  `5.95403,50.75238` `5.93511,50.75887` `5.9456,50.76712` `5.96083,50.76597`
  `5.96806,50.78233` `5.98989,50.77127`
- Check: waypoints were up to 600 m off. Scenery: green hills, farmland, broadleaf.
- Elevation: AHN (Netherlands) and Wallonia LiDAR (Belgium), both open.

#### A9 `els-angels`: Els Àngels from Girona

- Catalonia, Spain. Girona → GI-531 up to the Els Àngels sanctuary → down to Madremanya → Sant
  Martí Vell → back across the plain to Girona. The pro riders' training climb out of Girona.
- **Start:** `2.92957,42.02419`, 77 m, near Sant Martí Vell (km 25 of the measured line, which
  starts in Girona). The ride goes back across the plain to Girona, then up.
- Climbs: Els Àngels `18.2 · 11.3 km · 388 m · 3.4 % · 467`.
- Via: `2.82042,41.98139` `2.84984,41.96054` `2.86807,41.97533` `2.89494,41.98464`
  `2.92642,41.9823` `2.95221,41.99222` `2.93316,42.02229` `2.90227,42.03449`
  `2.85938,42.02418` `2.82567,42.01247`
- Scenery: Mediterranean oak and pine on the hill, farmland on the plain. The sanctuary is a
  landmark. Elevation: ICGC (Catalonia, open).

#### A10 `dandenongs-1in20`: The 1 in 20, Dandenong Ranges

**Not to be built** (Domen, 2026-12-10). The sheet stays as research.

- Melbourne, Australia. Upper Ferntree Gully → the 1 in 20 (Mount Dandenong Tourist Road) through
  the tree ferns → Sassafras → Olinda → down to Montrose → back along the foot of the hills.
- **Start:** `145.31707,-37.81817`, 129 m, on the plain west of Montrose (km 25 of the measured
  line, which starts in Upper Ferntree Gully).
- The flat, dead-straight road is real, not a glitch: from about km 23.7 to 29.8 of the measured
  line (the first 5 km of the ride) the loop runs on two straight suburban main roads, west from
  Montrose then south, 119–136 m. A curvier way down Basin–Olinda Road could replace it.
- Climbs: the 1 in 20 `9.4 · 7.7 km · 413 m · 5.4 % · 532`; rise to Olinda `18.6 · 2.7 km · 91 m ·
  3.3 % · 570`.
- Via: `145.30857,-37.8928` `145.33005,-37.88619` `145.34767,-37.87034` `145.36777,-37.85767`
  `145.35882,-37.83165` `145.38206,-37.81602` `145.35558,-37.81501` `145.32103,-37.81708`
  `145.30011,-37.84385` `145.29748,-37.86908`
- Traffic keeps left. Scenery: tall eucalyptus (mountain ash) and tree ferns; new tree models may
  be needed. Elevation: Victoria's open DEM (Vicmap); first southern-hemisphere road: check the
  projection.

---


### 4.5 As built (2026-12-09, updated 2026-12-10)

The route sheets above are the plan as measured on 30 m data. The routes were then built from
`scripts/real-track/routes.mjs` (one config each), turn by turn:

- **Line.** BRouter `car-eco` through the via points, checked with the names of every way along it.
  Each stretch more than 8 m from the roads it should follow was looked at and the via moved
  (A2 harbour road, A5 one-way pair, steps and gravel lanes, A6 the wrong side of Old La Honda,
  A7 grass droves, A8 a gravel track and steps, A9 the C-66 expressway and the old town's setts,
  A10 side streets beside Burwood Highway and Dorset Road). Out-and-back spurs are cut.
- **Road height.** National terrain models at 1–10 m, sampled every 10 m (`roadheight.mjs`),
  instead of the 30 m tiles, which mix lakes, cliffs, forest canopy and the far side of a bend
  into the road. Bridges and tunnels from OpenStreetMap are carried straight.
- **Published profiles** lie over each climb (and the Sella Ronda descents) where one exists;
  the elevation model shapes kilometres longer than 1 km within ±3 % of the published grade.
  Where none exists (Côte de Talloires, Camerig, Els Àngels from Girona, whose published
  profile ends up the sanctuary spur) the climb keeps the high-resolution road height,
  checked against the published length, gain and steepest 100 m.

| # | km | m up | Climbs | Road height | Check against published |
|---|---|---|---|---|---|
| A1 | 51.2 | 1,650 | Gardena, Campolongo, Pordoi, Sella | 30 m + profiles all round | every climb and descent on a profile |
| A2 | 54.5 | 889 | Col de Vence (replaced Col d'Èze, 2026-12-10) | IGN RGE ALTI 1 m | 9.67 km / 643 m vs 9.70 / 643 |
| A3 | 50.1 | 989 | Can Costa, Coll de Sóller | IGN-ES MDT05 | 2–8 m per climb |
| A4 | 33.1 | 697 | Madonna del Ghisallo | Lombardy DTM 5 m | 8.59 km vs 8.66; 489 m; DTM alone 479 m |
| A5 | 37.5 | 200 | Côte de Talloires | IGN RGE ALTI 1 m | 1.70 km 6.2 % vs listings 1.64 km 6.2 % |
| A6 | 30.2 | 740 | Old La Honda | USGS 3DEP 1 m | 393 m vs lidar 400; steepest 100 m 9.9 % |
| A7 | 24.4 | 109 | none | 30 m Terrain Tiles, smoothed (EA server answers 429 to every request) | flat; built 2026-12-10 |
| A8 | 25.1 | 432 | Camerig, Vaalserberg | AHN 0.5 m + Wallonia 0.5 m | Vaalserberg AHN 139 m vs 143; Camerig steepest 100 m 8.5 % vs 8.3 % |
| A9 | 39.9 | 500 | Els Àngels | IGN-ES MDT05 | km 0–10 333 m vs 341; Madremanya side 12.3 % vs 11.5 % |
| A10 | | | The 1 in 20 | Vicmap 10 m | not to be built (Domen, 2026-12-10) |
| A11 | 42.8 | 1343 | Hourquette d'Ancizan, Col d'Aspin | IGN LiDAR HD | 10.22 km vs 10.24, 805 m vs 805; 5.23 km vs 5.23, 393 m vs 393; built 2026-12-24 |
| A12 | 54.6 | 1534 | Passo San Pellegrino, Passo Valles | Trento LiDAR 0.5 m + Veneto LiDAR 5 m | 11.71 km vs 11.70, 756 m vs 756 (survey alone 754); 7.12 km vs 7.05, 625 m vs 625 (survey 623); built 2026-12-24 |

Checks after the last rebuild (2026-12-10):

- **Structures.** Only carriageways count as the route's own bridges and tunnels, and only when
  they run along the line (`works.mjs`, `build-loop.mjs`). Before that, a car park ramp
  (A9 "Parking SABA"), footway tunnels at Annecy and path bridges on the Sella were carried
  straight or drawn as tunnels. Now (2026-12-10): A1 2 short passages under the ski slopes near
  the top of Pordoi, drawn as low underpasses (`UNDERPASSES`); A2 none (7 bridges); A4 2 tunnels;
  A5 none; A9 1 (the 19 m C-255 underpass; the OSM "tunnel" at km 2 is the railway bridge over
  the road, `NOT_TUNNELS`).
- **Line on the map.** `check-loop.mjs` per route: worst distance from the mapped road 1.1–3.2 m
  (A2 Col de Vence 1.6 m). No route crosses or runs over itself (`routes.test.ts`, since the A1
  and A9 start loops were found on 2026-12-10).
  Sharp turns, close passes (stacked hairpins) and stretches where the road leaves the 30 m
  ground grid by more than 4 m were each looked at. The large grid gaps (Ghisallo km 1.7–2.3,
  up to 30 m) are lake roads under cliffs that the 30 m grid smears; the game carves the road
  into the ground there, and the preview shows slope, guard rail and lake, no gaps.
- **Preview.** The Gardena climb, the Pordoi side from above, the Ghisallo lake road and its
  boats, the Mallorca ridges and rails, the Old La Honda forest from above, the Els Àngels
  guardrail, Vence and the Annecy shore (2026-12-10; the Col d'Èze checks went with the route). Real routes take 40–50 s to stream in the preview page: wait for
  `__viewReady` before judging a view.
- **Towns.** Built from the mapped houses (`realTowns.test.ts`): 40–100 % of them stand,
  except the perched villages of A2 (Coursegoules, Bouyon, Le Broc, Gattières, 24–32 %), packed
  on steep spurs where the game's houses need more room than the mapped footprints. A village
  never builds more than OSM maps (garages only while there is room). Madremanya and Sant Martí
  Vell (A9) are left out: their villages are 260–300 m off the road.
- **Side roads, barrier runs, pictures** (2026-12-10): see 4.6.

To check with Domen: the Lombardy DTM licence (IODL 2.0 or CC BY-NC-SA 3.0 IT); climbs timed
on lidar instead of a published profile (Talloires, Camerig, Els Àngels); Blender for the new
trees (until then `redwood` in `flora.ts` uses a stand-in). The `lerc` package is no longer
needed (A10 dropped).

### 4.6 Changes asked on 2026-12-10

Domen rode the routes through and asked for these. All built and checked in the preview.

**All routes**
- **Side roads.** The OSM roads a route meets or passes are drawn on the ground, look only
  (`sideroads.mjs`, `src/world/sideRoads.ts`, 450–1,060 per route). Junctions reach the road's
  edge; houses and trees keep off them. Roads on bridges or in tunnels are left out.
- **Region** under each name: Dolomites, Côte d'Azur, Mallorca, Lake Como, Haute-Savoie, Santa
  Cruz Mountains, Somerset, South Limburg, Catalonia (config `region`, shown on the card).
- **Pictures**: a 400×225 still per route in `public/route-previews/<id>.jpg`, and a new category
  picture `real-routes.jpg` (1200×712). Changed 2026-12-11 (Domen: the Sella shots were bare grass, "the world looks empty"): the category picture is the Ghisallo card's view at full size (`id=ghisallo&km=0.39&t=golden&h=30&pitch=-10`, 1200×712 viewport), and the Sella Ronda card looks back down the Passo Gardena road through the forest: camera 50 m left of the road at km 3.6, 75 m up, aimed 75 m below a point 105 m left of the road at km 1.6, FOV 55, golden hour, the 1200×712 canvas cropped to 16:9 and scaled to 400×225.
- **No route crosses or runs over itself** (new test in `routes.test.ts`).

**Per route**
- **A1 Sella Ronda.** The via at Arabba moved onto the road, so the start no longer loops over
  itself (Pordoi profile shifted 66 m, Campolongo descent 45 m to match). The two OSM tunnels
  near the top of Pordoi (km 34) carry ski slopes over the road: `works.mjs` `UNDERPASSES`,
  drawn low with no hill over them.
- **A2.** The Col d'Èze loop ran mostly through Nice. Replaced by the **Col de Vence** loop
  (Domen picked it): Vence, the col (9.67 km, 643 m; cols-cyclisme.com c594 gives 9.70 / 643),
  the plateau through Coursegoules, Bézaudun, Bouyon, down by Le Broc, Carros-Village, Gattières
  and Saint-Jeannet. Bézaudun has only 3 mapped houses near the road. The perched villages
  (Coursegoules, Bouyon, Le Broc, Gattières) are packed on steep spurs: 24–32 % of their mapped
  buildings fit (`realTowns.test.ts` exceptions); Vence, Carros and Saint-Jeannet 42–50 %.
- **A3 Mallorca.** Biome `mediterranean`: olive-brown grass, red soil patches, grey limestone
  (`rockTone: 'limestone'`) with garrigue on the ridges, no pale tops; foliage tinted duller
  (`scenery.foliageTint`). Barrier runs (`roadside`): dry-stone parapet on the Ma-10 Sóller–Deià
  (BOIB 2014/127), timber-clad barrier on the Ma-10 and Ma-1110 by Valldemossa and down the
  Ma-11A (Consell de Mallorca programme), stone walls both sides on the plain at km 29.5–35.5
  and up the Coll de Sóller.
- **A4 Ghisallo.** Steel guardrail on the valley side along the lake road and the climb; hedges
  round gardens (`scenery.hedges`); rowing, motor and sailing boats with a few jetties on the lake
  (`placeMappedLakeBoats`, about one every 330 m of shore road).
- **A5 Annecy.** Boats as A4; the town takes houses farther from the road (`reach`),
  301 instead of 95.
- **A6 Old La Honda.** The line was within 1 m of OSM, but OSM's nodes are 20–100 m apart there,
  so bends are splined (`roundBends`). Houses under the forest keep the forest cover
  (`woodedHomes`): the climb is now forest all the way (was 40–60 % built-up).
- **A7 Cheddar and the Somerset Levels.** Built (24.4 km, 109 m up). The Environment Agency
  LiDAR server refused every request, so the ground is the 30 m tiles smoothed (σ 45 m); the
  loop is flat, so it matters little. Land cover is WorldCover only (Overpass was down).
- **A8.** Left as it is.
- **A9 Els Àngels.** The start no longer loops over itself. The "tunnel" 2 km out is the railway
  bridge over the road (`NOT_TUNNELS`); only the 19 m C-255 underpass is left. A few houses
  along the flat by Bordils (its 38 mapped houses, no extra garages: a village never builds more
  than OSM maps), fewer in Celrà (58 instead of 100). Steel
  guardrail on the right side the whole climb.
- **A10.** Not built (Domen: don't).

Still to check: the Lombardy DTM licence; climbs timed on lidar (Talloires, Camerig, Els Àngels);
A7's height on 30 m data until the EA server answers.

## 5. List B: landscape loops

### 5.1 Rules for this list

- **Road and terrain are real.** The line, bends, hairpins, gradient and the shape of the ground
  come from the real place.
- **Nature is the landscape's.** Biome colours, tree models (`flora.ts` set of the landscape),
  rock tone, treeline and snowline follow the landscape the loop is in. Whether the real
  land-cover map decides where forest and open ground are is decision 5.
- **No real names anywhere the rider sees:** route id, name, description, climb names,
  `inspiredBy`, town names, landmark names, signs. OpenStreetMap town names must be replaced by
  made-up ones. Real places are named only in this file and in `data/loops/`.
  The credit "Road and terrain © OpenStreetMap contributors" is enough for the licence.
- Climbs get made-up names in the style of the existing loops; `inspiredBy` in plain words
  ("Short vineyard climb"), never the real climb.
- The names below do not clash with any existing loop or climb name (checked 2026-12-08).

### 5.2 Changes asked on 2026-12-09

The user went through the route book and decided, per loop:

| Loop | Decision |
|---|---|
| H1 Lakewall Pass | **Start moved** to km 25 of the first plan, on top of the third rise: a long gentle way down first, then the pass |
| G1 Belltower Hills | **Start moved** to the foot of the descent after the second climb. The user said about km 15; that descent ends at km 17, so km 17 |
| G2 Steepbank Valley | **Start moved** to km 20, halfway down the descent after the long drag |
| G3 Cellar Ridge | **Start moved** to km 15 |
| L1 | **Replaced.** The old loop (Gordes and Sénanque, "Abbey Gorge") had 460 m on 14 km. Rule from the user: about 14 km may have at most 200 m. New loop: Whitecrag Hill, 13.3 km, 172 m |
| L2 Drystone Plateau | Keep as is |
| S1 Peatland Plateau | Keep. The "separate road" on the map was a routing glitch: the line went 0.8 km down a side road and back. Removed from the data; now 13.7 km |
| S2 Darkwater Shore, S3 Hollow Lake, S5 Twin Tarns | Keep as is |
| S4 Reservoir Ridge | **Start moved** to km 15 |
| D1 Sunflat Basin | Keep. A 0.25 km out-and-back glitch of the same kind was removed; now 21.1 km |
| D2 Scarlet Escarpment | **Start moved** to km 15, so the ride does not start on the climb |

"km X" means km X of the first plan's line (`path` in `proposals.json`, which still starts at
the old start). `startKm` and `startLonLat` in `proposals.json` hold the new start; the route
book draws every loop from it. Climb positions in 5.5 are counted from the new start. Via points
stay on the same line and only show its shape and direction.

The same out-and-back check found glitches in three real routes too (Vršič–Predil km 42.8–45.7,
Box Hill km 13.3–14.7, Valkenburg km 17.3–17.9). They are not fixed: list A changes are still to
come from the user.

### 5.3 Summary

| Code | Game id | Name in game | Landscape | km | m up | Height m | Climbs | Start | Against the request | Real place (internal) |
|---|---|---|---|---|---|---|---|---|---|---|
| H1 | `lakewall-pass` | Lakewall Pass | High Mountains | 38.1 | 800 | 1222–1805 | 2 | moved | 8 km long | Cortina, Tre Croci, Misurina |
| G1 | `belltower-hills` | Belltower Hills | Green Hills | 20.4 | 360 | 59–298 | 3 | moved | fits | Goriška Brda |
| G2 | `steepbank-valley` | Steepbank Valley | Green Hills | 25.8 | 450 | 121–345 | 2 | moved | fits | Remouchamps, La Redoute |
| G3 | `cellar-ridge` | Cellar Ridge | Green Hills | 32.3 | 440 | 175–339 | 2 | moved | fits | Jeruzalem hills |
| L1 | `whitecrag-hill` | Whitecrag Hill | Limestone Hills | 13.3 | 170 | 7–180 | 1 | | fits the 200 m rule | Maussane, Les Baux-de-Provence |
| L2 | `drystone-plateau` | Drystone Plateau | Limestone Hills | 25.9 | 250 | 215–310 | rolling | | fits | Kras, Štanjel |
| S1 | `peatland-plateau` | Peatland Plateau | Sprucelands | 13.7 | 190 | 1039–1165 | 1 | | 1.3 km short | Kvilda, Šumava |
| S2 | `darkwater-shore` | Darkwater Shore | Sprucelands | 17.9 | 90–130 | 908–963 | flat | | at the 100 m floor | Schluchsee |
| S3 | `hollow-lake` | Hollow Lake | Sprucelands | 20.8 | 320 | 834–1068 | gentle | | fits | Titisee, Breitnau |
| S4 | `reservoir-ridge` | Reservoir Ridge | Sprucelands | 36.5 | 440 | 755–1129 | 1 | moved | fits | Schluchsee, St. Blasien |
| S5 | `twin-tarns` | Twin Tarns | Sprucelands | 34.9 | 670 | 645–953 | 2 | | fits | Gérardmer, La Bresse |
| D1 | `sunflat-basin` | Sunflat Basin | Desert | 21.1 | 60 | 157–203 | flat | | flat one | Borrego Springs |
| D2 | `scarlet-escarpment` | Scarlet Escarpment | Desert | 23.7 | 410 | 1123–1455 | 1 long | moved | hilly one | Red Rock Canyon |

Not used, kept in `proposals.json` without a game id: `gordes-senanque` (the dropped L1),
`croix-fry` (30.5 km, 840 m, one climb; could replace H1) and `route-des-cretes` (needs sea).

### 5.4 How far to trust the numbers

- Measured 2026-11-30 (Whitecrag Hill 2026-12-09) with BRouter (`fastbike`) and about 30 m SRTM.
  Expect about ±10 %.
- The router went out and back to some waypoints. The script cut those dead ends (`km`,
  `ascentM`, `path` and climbs are after cutting). The cut loops were **not** checked turn by turn.
  Build from `path` and the via points, not from `waypointsUsed`, and start at `startKm` where set.
- Climb detection: split where the road drops 25 m below its high; kept from 50 m and 2.5 %.
- Surface shares come from the router's way tags **on the uncut route**, so they may be too high:

| Loop | Marked unpaved | Path / track / cycleway | Main road |
|---|---|---|---|
| Lakewall Pass | 25 % | 39 % | 36 % |
| Belltower Hills | 6 | 6 | 0 |
| Steepbank Valley | 1 | 1 | 22 |
| Cellar Ridge | 1 | 1 | 0 |
| Whitecrag Hill | 5 | 5 | 0 |
| Drystone Plateau | 7 | 6 | 0 |
| Peatland Plateau | 3 | 10 | 0 |
| Darkwater Shore | **33** | **55** | 16 |
| Hollow Lake | 7 | **28** | 9 |
| Reservoir Ridge | 0 | 8 | 29 |
| Twin Tarns | 0 | 3 | 26 |
| Sunflat Basin | 0 | 0 | 0 |
| Scarlet Escarpment | 12 | 9 | 13 |

```bash
WHERE=1 node data/loops/measure.mjs data/loops/candidates.json goriska-brda
```

(The script and `candidates.json` use the real-place keys. It writes `data/loops/results.json`;
do not commit that.)

### 5.5 Loop sheets

Same format as 4.3. "Real road" is internal. "In game" is what the rider sees. Where a start
moved, climbs count from the new start.

#### H1 Lakewall Pass (High Mountains)

- Real road: Cortina d'Ampezzo → SR48 to Passo Tre Croci → SP49 past Lake Misurina → Carbonin →
  SS51 over Cimabanche → Cortina.
- **Start:** top of the rise to Cimabanche, `12.18103,46.61923`, 1529 m (km 25 of the first plan).
  The ride goes about 13 km gently down to the valley town, then up the pass.
- Climbs: `13.2 · 8.4 km · 583 m · 6.9 % · 1805` (the pass); `25.5 · 2.9 km · 111 m · 3.8 % · 1757`
  (above the lake); `34.4 · 3.4 km · 94 m · 2.8 % · 1528` up to the finish (under 3 %, not timed).
- Via: `12.13568,46.54045` `12.16572,46.54486` `12.19754,46.55568` `12.23573,46.55934`
  `12.25371,46.58729` `12.23207,46.61041` `12.20643,46.6209` `12.16378,46.61239`
  `12.12098,46.59833` `12.12408,46.56906`
- Fix: the router came back on the old railway cycle path; use the SS51. Re-measure.
- In game: high-mountain look; the lake stays (it shapes the road). Made-up names for the pass,
  the lake village and the valley town. Misurina's real houses exist in the Tre Cime data:
  positions may be reused, names may not.

#### G1 Belltower Hills (Green Hills)

- Real road: Vipolže → Dobrovo → Biljana → Šmartno → Kojsko → Gornje Cerovo → Hum →
  Giasbana (Italy) → Vipolže.
- **Start:** foot of the descent after the second climb, `13.56013,45.96415`, 70 m (km 17 of the
  first plan; the user said about 15, but the descent runs on to 17).
- Climbs: `2.0 · 1.3 km · 52 m · 3.9 % · 111`; `5.7 · 5.5 km · 227 m · 4.1 % · 298`;
  `14.5 · 1.5 km · 57 m · 3.9 % · 251`, then down to the finish.
- Via: `13.53586,45.97388` `13.53071,45.98559` `13.53004,45.99925` `13.54556,46.00549`
  `13.56469,46.01188` `13.5785,46.00052` `13.58196,45.98756` `13.56151,45.98017`
  `13.56703,45.96721` `13.54919,45.96339`
- Check the border crossing is a rideable road. Hilltop villages as made-up towns.
- Elevation: ARSO LiDAR 1 m; the Italian stretch needs Friuli Venezia Giulia data.

#### G2 Steepbank Valley (Green Hills)

- Real road: Remouchamps → Rue de la Redoute → Sur la Heid → Warnoumont → N30 → Awan → Fond du
  Val → Pavillonchamps → N30 → N633 → Remouchamps.
- **Start:** halfway down the descent after the long drag, `5.66796,50.45306`, 187 m (km 20 of
  the first plan). About 2.5 km more downhill, the valley, then the wall.
- Climbs: `2.7 · 6.1 km · 185 m · 3.0 % · 312`, the valley run-in and the wall (the wall itself
  about km 6.8 to 8.7, about 175 m at about 9 %); `13.5 · 8.4 km · 224 m · 2.7 % · 345`, the
  long drag (under the 3 % climb rule, see 7.4), then down to the finish.
- Via: `5.71207,50.4795` `5.6991,50.49217` `5.67184,50.49295` `5.67383,50.47538`
  `5.65542,50.46122` `5.66193,50.44483` `5.68567,50.43764` `5.67301,50.44437`
  `5.6733,50.45708` `5.68208,50.4744`
- Check the sharp turn back near via 7. Ramps above 16 % are capped.
- Elevation: SPW Wallonia LiDAR.
- **Built (2026-12-09):** 25.1 km, 448 m. Timed climbs placed by hand: Steepbank Wall
  km 6.29–8.22 (1.9 km, 8.8 %), ending on the hilltop before the village; the second climb
  (valley floor to the plateau) as two short segments at the user's request, Hollyside Rise
  km 13.25–13.86 (0.6 km, 5.2 %) and Hollyside Kick km 13.98–14.76 (0.8 km, 7.7 %), split
  where the road eases to about 3.5 % at km 13.9. The long drag at km 19–21 is not timed.

#### G3 Cellar Ridge (Green Hills)

- Real road: Ljutomer → Železne Dveri → Jeruzalem → Vuzmetinci → Veliki Brebrovnik → Svetinje →
  Ivanjkovci → Žerovinci → Mekotnjak → Kamenščak → Ljutomer.
- **Start:** `16.20057,46.43949`, 247 m (km 15 of the first plan).
- Climbs: `17.8 · 5.5 km · 164 m · 3.0 % · 339` (ramps near 12 %); `26.1 · 1.8 km · 79 m · 4.5 % · 307`.
- Via: `16.19802,46.51794` `16.1879,46.49849` `16.18881,46.47486` `16.21749,46.46378`
  `16.22046,46.44576` `16.19319,46.43996` `16.17209,46.45823` `16.15546,46.47353`
  `16.15045,46.49647` `16.16216,46.5139`
- Elevation: ARSO LiDAR 1 m.

#### L1 Whitecrag Hill (Limestone Hills), new 2026-12-09

- Replaces Abbey Gorge (Gordes and Sénanque: 460 m on 14 km, nearly half path). The user's rule:
  a loop of about 14 km has at most 200 m.
- Real road: Alpilles, Provence. Maussane-les-Alpilles → lanes south through the olive groves →
  Paradou → up to Les Baux-de-Provence on its limestone spur → down east to Maussane. 13.3 km,
  172 m, 7–180 m. Router 16.1 km uncut; no out-and-back left after the cut.
- Climbs: `4.5 · 4.4 km · 159 m · 3.6 % · 180`, steepest 500 m 7.1 %, steepening near the top.
  Flat before, one descent after.
- Via: `4.80757,43.72036` `4.80016,43.71054` `4.78941,43.70673` `4.78139,43.71458`
  `4.7835,43.72499` `4.78174,43.73492` `4.79054,43.74133` `4.79993,43.74482`
  `4.80608,43.73768` `4.80398,43.72876`
- Check: 5 % tagged path; confirm every stretch is paved and open to bikes, and which way the one-way
  streets near Les Baux run. Look for a published profile of the climb to Les Baux.
- In game: limestone look; the village on the rock as a made-up name, no real landmark names.
- Elevation: IGN RGE ALTI.

#### L2 Drystone Plateau (Limestone Hills)

- Real road: Štanjel → Kobjeglava → Tomačevica → Komen → Pliskovica → Krajna vas → Skopo →
  Kopriva → Štanjel (roads 614, 618, 204).
- Climbs: none; rolling between 215 and 310 m (see 7.4).
- Via: `13.84357,45.82256` `13.81434,45.81447` `13.78131,45.81595` `13.75612,45.80993`
  `13.77079,45.79261` `13.78157,45.77374` `13.81008,45.76507` `13.82897,45.76316`
  `13.8347,45.7827` `13.84471,45.80318`
- Elevation: ARSO LiDAR 1 m.

#### S1 Peatland Plateau (Sprucelands)

- Real road: Kvilda → road 169 → Horská Kvilda → forest road towards Filipova Huť → road 16910 →
  Kvilda.
- 13.7 km, 189 m. The first plan was 15.3 km: its line went 0.8 km down a side road towards
  Filipova Huť and came back the same way (a router waypoint, not a planned road). Removed
  2026-12-09.
- Climbs: `4.9 · 3.1 km · 127 m · 4.1 % · 1165`.
- Via: `13.57943,49.01925` `13.57643,49.0318` `13.57883,49.04281` `13.56962,49.05187`
  `13.55283,49.0488` `13.54115,49.04327` `13.52891,49.03436` `13.5485,49.02786`
  `13.55242,49.02663` `13.56817,49.02094`
- The cut removed large detours (router 29.7 km): confirm the middle section is a paved,
  bike-legal road, else redesign. 1.3 km under the 15 km asked for.
- Elevation: ČÚZK DMR 5G.

#### S2 Darkwater Shore (Sprucelands)

- Real road: Schluchsee → B500 → Aha → south-west shore path → dam → Seebrugg → Schluchsee.
- Climbs: none; 93 m by our count, 127 m by the router.
- Via: `8.17701,47.81857` `8.15618,47.82353` `8.1364,47.83178` `8.11681,47.83499`
  `8.129,47.82694` `8.13853,47.81373` `8.15883,47.81218` `8.17603,47.80234`
  `8.19147,47.80052` `8.18534,47.80757`
- The south-west shore is a gravel path with no road: decision 4. If refused, replace the loop
  (at least 15 km and 100 m).
- The lake as a `places` lake. Elevation: LGL Baden-Württemberg DGM.

#### S3 Hollow Lake (Sprucelands)

- Real road: Titisee → Hinterzarten → B500 → Breitnau → Weißtannenweg → Schildwende → Jostal →
  Neustadt → Titisee.
- Climbs: none over 2.5 %; a steady rise of about 150 m between km 5 and 11.
- Via: `8.14781,47.90421` `8.13085,47.90459` `8.10731,47.9053` `8.09429,47.91936`
  `8.09554,47.93704` `8.11743,47.93494` `8.13957,47.93163` `8.16575,47.93417`
  `8.18589,47.92386` `8.1662,47.91317`
- Check the path share. Lake as water. Elevation: as S2.

#### S4 Reservoir Ridge (Sprucelands)

- Real road: Schluchsee → B500 → L146 Äule → Menzenschwand → L149 → St. Blasien → Häusern → B500 →
  Seebrugg → Schluchsee.
- **Start:** `8.07427,47.80955`, 846 m (km 15 of the first plan).
- Climbs: `26.0 · 5.1 km · 195 m · 3.8 % · 1129`.
- Via: `8.17701,47.81857` `8.13384,47.8328` `8.10458,47.8355` `8.07668,47.8213`
  `8.07281,47.81296` `8.09588,47.78562` `8.12716,47.76339` `8.16527,47.75358`
  `8.1818,47.77409` `8.19357,47.80016`
- Check tunnels and bridges. Shares the lake road with S2: give the lake and towns the same
  made-up names in both.

#### S5 Twin Tarns (Sprucelands)

- Real road: Gérardmer → D417 → Xonrupt-Longemer → D67A / D67 past Longemer and Retournemer →
  D34D → D34C → La Bresse → D486 over Col de Grosse Pierre → Gérardmer.
- Climbs: about `8 · 6 km · 200 m · 3 %`; `24.1 · 4.3 km · 308 m · 7.1 % · 953`.
- Via: `6.87748,48.07037` `6.91604,48.08096` `6.94808,48.06767` `6.9871,48.05646`
  `6.97581,48.04229` `6.94811,48.01942` `6.91473,48.00151` `6.87417,48.00702`
  `6.88795,48.02452` `6.8677,48.04286`
- Two lakes (the builder wants the shore within 40 m of the road). The large Gérardmer lake is at
  the start too. Elevation: IGN RGE ALTI.

#### D1 Sunflat Basin (Desert, flat)

- Real road: Borrego Springs: Christmas Circle → Borrego Springs Road north → Henderson Canyon
  Road → Borrego Valley Road south → Tilting T Drive → back.
- 21.1 km. A 0.25 km out-and-back near km 16 (a router waypoint) was removed 2026-12-09.
- Climbs: none.
- Via: `-116.37514,33.256` `-116.37516,33.28071` `-116.3666,33.29746` `-116.35374,33.30067`
  `-116.34871,33.2791` `-116.34831,33.26413` `-116.34782,33.24882` `-116.34793,33.23182`
  `-116.36482,33.23155` `-116.36586,33.25007`
- The mountain ring around the valley must show (far grid). Elevation: USGS 3DEP. Builder and
  sampler were only used in Europe: check negative longitudes and the projection.

#### D2 Scarlet Escarpment (Desert, hilly)

- Real road: Red Rock Canyon Scenic Drive (one-way) → SR 159 → back to the start.
- **Start:** `-115.46747,36.13819`, 1254 m (km 15 of the first plan), so the ride does not start
  on the climb (replaces the earlier idea of starting at its foot).
- Climbs: `8.5 · 7.6 km · 328 m · 4.3 % · 1451`; a short rise of about 0.9 km and 55 m earlier.
- Via: `-115.42302,36.13226` `-115.43619,36.1499` `-115.45385,36.15897` `-115.46489,36.17172`
  `-115.47583,36.16321` `-115.48879,36.15478` `-115.47145,36.14205` `-115.47335,36.12983`
  `-115.45659,36.11694` `-115.43929,36.11931`
- Close the 118 m gap at the ends on real road. Elevation: USGS 3DEP.

---

## 6. What still has to be checked per loop

### 6.1 Both lists

1. Fetch the OSM ways along the line (Overpass, `out geom tags`) into `data/osm/loop-<id>.json`.
2. Every way rideable by bike, paved, legal in the ride direction. Note tunnels and bridges.
3. Record length and climbing against the tables. Tell the user if a loop leaves its limits.
4. Published profiles: search for each climb (cols-cyclisme, salite.ch, climbbybike, the race
   organiser). Keep the source URL. Required for list A; use where they exist for list B.

### 6.2 Known problems

- Paths: Lakewall Pass (the stretch after the new start), Darkwater Shore, Hollow Lake; a little on
  Whitecrag Hill.
- Peatland Plateau is 13.7 km after the glitch fix, under the 15 km asked for.
- Lakewall Pass is 8 km over the 30 km target.
- List A: A3 (cut route) and A8 (missed waypoints) were checked turn by turn when built (4.5).

---

## 7. Build plan

### 7.1 Builder (new work in `scripts/real-track/`)

`build.mjs` makes **one climb, up and back down**, closed by balloon turns (plus `loopBack` for
Tre Cime's one-way top loop). Loops need their own mode, for example `build-loop.mjs`, reusing
`dem.mjs`, `geo.mjs`, `cover.mjs` and the smoothing and grid code. Move shared code into a module
only if the existing tracks come out byte-identical.

- Line: join ways at shared nodes into a closed ring, resample to 1 m, smooth as in
  `REAL_ROADS.md`. Round 90° junction corners (radius about 7 m) without cutting real hairpins.
- Elevation: published profiles on the climbs; between them per decisions 1 and 2. Interpolate
  across bridges and tunnels. End height equals start height (spread the drift). Keep every
  grade under about 15.5 % and print where it was capped.
- Sections: each climb its own section range, no climb wrapping the start, at most 255.
- Terrain: 25 m grid within 4 km and 100 m grid to 15 km, pulled onto the road. Long routes (A1,
  A3) make big grids: keep each file under 5 MB (`tests/conventions.test.js`), split or coarsen
  if needed. About 1.3 MB per short loop.
- Then land cover (`cover.mjs`), town houses (`buildings.mjs`), optional `landmarks.mjs`. They
  read `src/routes/real/tracks/`; make them accept loops. For list B, write made-up town names
  over the OSM ones.
- Output: `src/routes/real/loops/<id>.json`, `src/assets/terrain/<id>.bin`, `.cover.bin`. **Not**
  in `tracks/`: that folder means "climb id in `climbs.json`", and `trackIndex.test.ts` and
  `ensureTrack` depend on it.

### 7.2 Game integration

| Where | Change |
|---|---|
| `src/routes/types.ts` | Reuse `TrackDef`. A loop file adds name, description, difficulty, sections, climbs, scenery, towns |
| `src/routes/real/` (new `loops.ts`) | Lazy glob, `ensureLoop(id)`, `loopRoute(id)`. Never import a loop JSON statically. `trackClimbRoute` assumes one climb on section 1: do not reuse it as is |
| Loop index JSON | Name, length, ascent, difficulty per loop, so lists draw before files arrive (like `trackIndex.json`), with a test that it is current |
| `src/routes/regions.ts` | List A: a `REAL_ROUTES` category like `REAL_RIDE`, with a card picture. List B: `loops?: readonly string[]` on `RideRegion`; do **not** put them in `routes` (`route.test.ts` expects that to equal `ROUTES`) |
| `src/game/app.ts` | Region cards, `defById`, `freeRow`, `sortedFreeRoutes`, prefetch, `startRide` await; the training road picker |
| `getRouteDef` | Falls back to `ROUTES[0]` for an unknown id. Resolve loop ids first everywhere |
| `src/analytics/model.ts` | Ride names come from `ROUTES`: include loops |
| `climbHairpinFence` | Reads `region.routes`: include `loops`. List A: decide by place |
| Saved rides, climb records, estimates | Check each works with a loop id |
| `public/route-previews/<id>.jpg` | 400×225 per loop; extend the conventions test. Check whether `src/world/routePreview.ts` (no caller yet) can render these |

Perf rules apply: lazy loading, nothing new in the boot chunk (`docs/PERFORMANCE.md`).

### 7.3 Nature for list B

The landscape's biome palette and `flora.ts` tree set replace the real place's. `scenery` is set
per landscape (biome, trees, rockTone, treeline, snowline), not from the real place. With
decision 5 "real map", the cover grid still says forest / meadow / rock / water; the colours and
models of each class come from the landscape. Desert: `terrainChunk.ts` skips cover props and the
rock blend for `biome: 'desert'`; check D1 and D2 look right.

### 7.4 Tests

`route.test.ts` rules for generated loops: 12–90 km; closes within 4 m and 1 m; grades under
16 %; each climb over 3 % and within 6 % of its sections; 5 start points (Below / Top of); reversible;
no fold; road never within 16 m of itself. Write `loops.test.ts` with limits that fit real road
(see `track.test.ts`):

- Real hairpins break the 16 m rule.
- Under 3 %: Lakewall Pass's third rise, Steepbank Valley's long drag, Hollow Lake. Cellar Ridge's
  first climb is exactly 3.0 %.
- No climb: Drystone Plateau, Darkwater Shore, Hollow Lake, Sunflat Basin. Check `routeStarts`,
  hill-climb race and the profile UI with an empty `climbs` list.
- First roads outside Europe: A6 (USA) and A10 (Australia, southern hemisphere), and list B's desert
  loops. Check negative longitudes and latitudes in the builder and sampler.
- List B: a test that no rider-visible string contains a real place name from `proposals.json`.

### 7.5 Order

1. **A1 Sella Ronda**, end to end, then stop for the user to look (`npm run dev:local`).
2. **B: Belltower Hills (G1)** as the first landscape loop, to check the landscape look on real
   terrain. Stop for the user.
   **Built 2026-12-09** (`scripts/real-track/build-loop.mjs belltower-hills`): 20.3 km, about
   400 m as the game counts it, three climbs as measured. Method in `docs/REAL_ROADS.md` → Real loops.
   The user asked to build the landscape loops first, before A1.
   **All thirteen landscape loops built 2026-12-09** on `feature/landscape-loops`: table,
   method and changes in `docs/REAL_ROADS.md` → Real loops. Changes against the research
   numbers in 5.3: Drystone Plateau 27.5 km (+1.6, car roads instead of a farm track), Twin
   Tarns 36.3 km (+1.4, paved road round the far side), climbing mostly below the router's
   figures after denoising. Darkwater Shore (S2) has no paved road round the far shore, so it
   rides the near shore and comes back through the next valley north (21.6 km, 403 m; the
   user asked for normal road). After the user rode them, the climbs were placed by hand
   (start at the foot, end on the top, long ones split, a short bump timed), Hollow Lake was
   turned round so its descent is a climb, and the start loops on Hollow Lake and Sunflat
   Basin were removed. Towns more than 700 m from the road are left out.
   Second round: H1 and G1 approved as they are; Steepbank Valley's second climb got two
   short timed segments (see G2 above).
3. A4, A2, A3 (mountains by the lake and the sea).
4. List B: Cellar Ridge, Drystone Plateau, Lakewall Pass, Twin Tarns, Reservoir Ridge, Hollow
   Lake, Peatland Plateau, Darkwater Shore, Steepbank Valley, Whitecrag Hill.
5. A5, A7, A9, A8 (Europe, gentler), then A6 and A10 (outside Europe, new tree models).
   **List A built 2026-12-09/10** on `feature/real-routes`, all at once as the user asked: A1–A6,
   A8, A9 on 2026-12-09, A2 replaced by the Col de Vence and A7 built on 2026-12-10; A10 dropped
   (4.5, 4.6).
6. Desert: Scarlet Escarpment, Sunflat Basin (US elevation data, desert look).

## 8. Project rules that apply

- `git fetch origin && git pull --ff-only` on `main` first. New branch such as
  `feature/real-routes`, sub-branches for big pieces. Commit or push only when asked. Run the
  tests; if they pass, merge the pull request (no review needed).
- Targeted tests while working (`npx vitest run <file>`); full `npm test` once before the PR. No
  headless browsers or perf runs unless asked. Build one road at a time.
- Low-poly look. No race trademarks as names. UI: no card grids, pills or emoji.
- New data source → `ATTRIBUTION.md` in the same commit. OSM-derived tracks are ODbL. Ask the
  user before downloading elevation data.
- Update `README.md` ("Where everything is"), `docs/REAL_ROADS.md`, area `CLAUDE.md` files and
  `CHANGES.md`. Never commit `data/dem-cache/`, `.env`, `.localdb/`.
- No deploy or publish without asking.

## 9. Done means, per loop

- [ ] Paved, legal, closed real road; length and climbing inside the limits or accepted by the user
- [ ] Gradient source approved, credited and written down; grades under the trainer limit
- [ ] Start at a sensible place; climbs named and none wrapping the start
- [ ] Terrain, land cover, lakes and towns in; no walls, fins, holes or floating road
- [ ] List A: real names and sources. List B: landscape nature, no real names anywhere visible
- [ ] Listed in its category or landscape with length, climbing and a preview image; rides both ways
- [ ] Tests added and passing; docs and credits updated
- [ ] User has seen it in the game
