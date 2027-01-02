# CycleBuddy

Indoor cycling in the browser. Connect a Bluetooth smart trainer (FTMS or Tacx FE-C) and a
heart-rate strap, and ride low-poly 3D roads that set the trainer's resistance from the
gradient. Free rides, hill-climb races, pro races on real stages, training plans in ERG, and
a career season with a team.

**Current version: 0.9.0** (see [Versions and releases](#versions-and-releases)). The home
screen shows the version and the git commit the running build came from, e.g. `v0.9.0 · 080da92`.

## Contents

1. [Run it](#run-it)
2. [What the game has](#what-the-game-has)
3. [Where everything is](#where-everything-is)
4. [How a ride works](#how-a-ride-works)
5. [Versions and releases](#versions-and-releases)
6. [Where it runs (Vercel)](#where-it-runs-vercel)
7. [Working on it](#working-on-it)
8. [Tests](#tests)
9. [Other docs](#other-docs)

---

## Run it

```bash
git pull                # always start from the latest GitHub version
npm install
npm run dev:local       # private local MongoDB (no Atlas needed) + Vite on http://localhost:5173
npm test                # vitest, all tests
npm run typecheck       # tsc only
npm run build           # tsc + production build into dist/
npm run smoke           # after a build: the production server serves the game
npm start               # production server (after a build)
```

| Script | What it runs |
|---|---|
| `dev:local` | `server/local.js`: a private MongoDB in `.localdb/`, the API on `127.0.0.1:8787`, Vite on `5173` |
| `dev` | `server/dev.js`: API + Vite against the database set in `.env` |
| `start` | `server/index.js` in production: API + the built `dist/` |

- **Browser:** Web Bluetooth needs Chrome or Edge. Without a trainer, click **Virtual** next to
  Trainer in the top bar: the arrow keys set your power.
- **Production settings:** `MONGODB_URI`, `MONGODB_DB`, `SESSION_SECRET`, the Google sign-in
  keys, and `TRUST_PROXY=1` behind a proxy. Template: `.env.example`. The real `.env` is never
  committed.
- **Local test account:** `.localdb/test-account.json` (gitignored).

### Debug switches

| URL | Shows |
|---|---|
| `/play?perf` | fps, frame and CPU time, draw calls, triangles, render resolution, memory |
| `/kits.html` | The 22 drawn World Tour kits, on a hanger and on the game's rider |
| `/kits.html?own` | The player's own nineteen drawn jerseys, the same way |
| `/kits.html?leaders` | The five leaders' jerseys (yellow, pink, red, green, polka dots), the same way |
| `/kits.html?champions` | The world and European champion's jerseys, the same way |
| `/preview.html?scene=kits` | The team kits as the game draws them, from the baked images: `&team=hive` one team, `&lod=1` or `2` the far models, `&own` the player's own jerseys, `&leaders` the leaders' and champions' jerseys |
| `/preview.html?scene=stand` | The seated ride and the ride out of the saddle side by side, with buttons for the view and the speed |
| `/preview.html?scene=riders` | Models up close (riders, bikes, cars, buildings…) |
| `/preview.html?scene=world&route=alpine&s=800` | A whole world with a small group at road position `s` (metres). `window.preview.goto(s)` moves it |
| `/preview.html?scene=road&id=vrsic-kranjska-gora&km=4.5&look=left` | A fixed camera on a real road (High preset, pixel ratio 1, noon, no traffic): `look` = ahead, back, left, right, up-slope, down-slope; `h` camera height (1.7 m), `off` metres right of the centre, `pitch` degrees, `t` time of day. Sets `window.__viewReady` when the terrain is complete |

---

## What the game has

| Key | Mode | What it is |
|---|---|---|
| 1 | Free ride | Free laps on any loop, picked by landscape (Green Hills, Limestone Hills, Sprucelands, Desert), plus Real climbs and Real routes. Loops and Real routes can be ridden in reverse, Real climbs only up. Own links: `/play/free-ride`, `/play/free-ride/<list>` |
| 2 | Hill climb race | Mass start at the foot, first to the top. Every climb of 3 km or more on every road, both sides, at `/play/hill-climb` |
| 3 | Training plans | Training plans and workouts in ERG, FTP tests, on the same lists as Free ride: Real climbs, Real routes and the four landscapes. Own links: `/play/training`, `/play/training/<plan>`, `/play/training/<plan>/road[/<list>]` |
| 4 | Career mode | A season as a team leader: calendar, squad, team orders, classifications, contracts |

Pro race (six stages modelled on real ones, at 25, 50 or 100 % of the day) is built, and off the play menu for now.

Also on the home screen: **Analytics** (overview, fitness, power, rides, climbs, calendar),
**Bike and kit**, **Settings**, **Trainer setup** (help), **Tutorial** (the step-by-step tour every new rider gets the first time, to repeat whole or in parts) and **Credits** (map, terrain and land-cover data and their licences).

- **Real climbs:** `src/routes/real/climbs.json` holds the 26 climbs that have a real road (Stelvio, Alpe d'Huez,
  Ventoux, Tourmalet, Vršič, Mangart, Krvavec, Sa Calobra, Bonette, Bola del Mundo, Hautacam, Furkapass, Los Machucos, Fedaia…; Izoard, Großglockner,
  Planche des Belles Filles, Puy de Dôme and Mur de Huy were taken out until they get one; their research stays in `data/real-climbs.research.json`). Per-km gradients are rebuilt from published profiles,
  each with its sources. The road keeps the published length, gain and hairpin count. A climb
  whose gradients don't add up to its gain is dropped (`checkClimb`). Where a profile opens
  flat, the climb is timed from further up, directly below the climbing (`timedFromKm`).
- **Real road 1:1:** Vršič, Alpe d'Huez, Passo dello Stelvio from Prato, Mont Ventoux from
  Bédoin, Col du Tourmalet from Luz-Saint-Sauveur, Alto de l'Angliru from La Vega, Alto del Gamoniteiro from Pola de Lena, Col du
  Galibier from Valloire, Passo Giau from Selva di Cadore, Passo di Gavia from Ponte di Legno,
  Col de la Madeleine from La Chambre, Tre Cime di Lavaredo from Misurina, Mangart Saddle from
  Log pod Mangartom, Krvavec from Grad to Plaža, Lagos de Covadonga from Soto de Cangas, Passo del
  Mortirolo from Mazzo, Monte Zoncolan from Ovaro, Col de la Loze from Brides-les-Bains,
  Bola del Mundo from Navacerrada, Hautacam from Ayros-Arbouix, Monte Grappa from Semonzo,
  Los Machucos from Bustablado and Passo Fedaia from Caprile
  run on their real roads (OpenStreetMap line, published profile, real terrain). Free ride lists
  them under **Real climbs**. Their mapped tunnels, avalanche galleries, bridges and toll booths
  are built too: in a tunnel the camera goes to first person and the bike's lamp lights the
  road. How they are built: `docs/REAL_ROADS.md`.
- **Time trials:** a start ramp, riders leave one by one (the GC leader last), each on their own
  clock, with a broom car behind the last rider.

---

## Where everything is

```
cyclebuddy/
├── index.html, preview.html   Entry pages: site + game, and the dev model preview
├── kits.html                  Dev page: the drawn World Tour kits, the player's own jerseys (`?own`), the leaders' (`?leaders`) and the champions' (`?champions`), in 3D
├── .gitignore                 Leaves out dependencies, secrets, the local database and build output
├── .env.example               Blank settings. Copy to .env on each computer; .env stays off GitHub
├── .github/CODEOWNERS         Asks DomenZepic to review every pull request
├── src/                       All game code (TypeScript), mapped below
├── server/                    Node API: accounts, sessions, ride sync, static files
├── api/index.js                Vercel: every /api/... request runs the same API handler
├── vercel.json                Vercel: build, page routes, asset caching
├── scripts/real-track/        Offline builder for real roads (OSM + elevation) and their mapped landmarks (landmarks.mjs), town houses (buildings.mjs; Spain's land registry: catastro.mjs, `data/catastro/`; France's BD TOPO outlines: bdtopo.mjs, outlines.mjs, chalets.mjs, `data/ign/`), tunnels, bridges and toll booths (works.mjs); real loops: build-loop.mjs + loops.mjs (planned height profiles in design/); real routes (list A): routes.mjs configs, roadheight.mjs (national 1-10 m terrain models), sea.mjs (coastline to sea), check-loop.mjs (turn-by-turn check), sideroads.mjs (the OSM roads beside a route, look only), rockfaces.mjs (rock at set places beside a route, as high as the survey's slope), homes.mjs (every mapped building beside a route), barriers.mjs (mapped garden walls, hedges and fences), water.mjs (named rivers and streams), round-corner.mjs (opens a corner drawn too tight), objects.mjs (power lines, railways, wind turbines, vineyards, farmland, hayracks and speed limits beside every real road), route-meta.mjs (region, towns, barrier runs and scenery from the config into a built route without routing it again)
├── scripts/blender/           Blender scripts that build the low-poly tree, rock, landmark, desert rock, vineyard, field crop, farm-building, pylon, railway, wind turbine and ski lift models (GLB)
├── scripts/kits/bake.mjs      Bakes the drawn team kits, or with `own` the player's jerseys, `leaders` the leaders' jerseys, `champions` the champions', to the images the riders wear, or `glasses` and `helmets` their pictures for Bike and kit (opens a page, needs a Mac's fonts)
├── scripts/career/            2027 rosters: build-roster.mjs (names + facts in `data/career/` to ratings and the roster page), roster-page.mjs. The game reads the result, `data/career/riders-2027.json`
├── scripts/smoke.mjs          After a build: checks the production server serves the game
├── scripts/track-index.mjs    `npm run track-index`: regenerates the real-road length/climbing index
├── scripts/settle-rivers.mjs  `npm run settle-rivers`: lowers the real roads' rivers into the ground that is drawn (`src/world/settleRivers.ts`)
├── scripts/loop-index.mjs     `npm run loop-index`: regenerates the real loops' index (name, landscape, length, climbing)
├── scripts/viewpoints.mjs     Dev: before/after screenshots of the spots in scripts/viewpoints.json
├── scripts/viewpoints.json    Dev: 4 camera spots per real road (start, hairpin, steepest ground, summit)
├── scripts/site-roads.mjs     Homepage: writes src/site/siteRoads.json (road outlines from above, route height profiles); `--check` fails when it is out of step
├── scripts/hero-still.mjs     Dev: remakes the homepage hero still in public/site from the live hero's first frame (how: in the file)
├── tests/                     House-rule tests (versions, README map, no secrets, no alert()); site.test.js: the homepage's climbs and routes are in step with the game
├── .github/workflows/test.yml Checks every pull request: types, tests, build, smoke
├── data/                      Climb research data and OSM extracts; DEM cache (not in git)
├── data/career/               2027 riders: `riders-2027.names.txt` (our names, types and levels, edit this one), `riders-2027.facts.json` (team, country, birth year, 2026 ranking points, sources), `riders-2027.json` (the result), `champions-2027.json` (who starts the first season in the world and European champion's jerseys)
├── public/route-previews/     Free ride picker pictures: one still per loop, `real-climbs.jpg` for Real climbs and `real-routes.jpg` for Real routes
├── public/site/               Homepage pictures: the hero still at three widths (`hero-giau-<width>.webp`, scripts/hero-still.mjs)
├── logo/                      Logo source files
├── docs/REAL_ROADS.md         How real roads are built
├── docs/ROAD_WIDTHS.md         Which kilometres of each real road are narrower than 7.6 m, and how wide
├── docs/WORLD_OBJECTS.md      Fields, vineyards, hayracks, power lines, wind turbines, railways, desert rocks, road signs: rules and which world gets what
├── docs/REVERSE_SIDES.md      Reverse sides: how each climb's far side is found and timed, and the table of both sides
├── docs/FREE_RIDE_LOOPS.md    Plan: 10 famous real routes (not built) and 13 landscape loops on real roads (built); research data in data/loops/
├── docs/FREE_RIDE_REPLACEMENTS.html  Suggested real roads for 14 of the 15 generated Free ride loops still offered (Mirror Lake stays): same length and same side profile as the old loop, top and side views before and after, dark by default; also the Desert canyon look with pictures (built by data/loops/replacements/build-doc.mjs; research files in that folder: fit.mjs, mae.mjs, reuse.mjs, needles.mjs and turns.mjs check a line, ringloop.mjs makes a ring of waypoints, prep.mjs + addconfigs.mjs turn a pick into a loop config and its planned profile (newloops.mjs holds the names), checkbuilt.mjs, gains.mjs and findneedles.mjs (spurs.json) check the built loops (boost.json), canyon-*.jpg are the Desert look pictures)
├── docs/CAREER_RACING.md      How a Career road race is raced: breaks, chase, climbs, sprints
├── docs/RACE_MEASURING.md     How to measure Career racing, and the numbers so far
├── docs/AI_DESCENDING.md      Why AI riders gained on descents in every mode, measured, and what was changed
├── docs/ANALYTICS.md          What the Analytics page shows and how each number is worked out
├── docs/CAREER_UI.md          Career screens: what they do, decisions, what is open
├── docs/CAREER_UI_PLAN.md     Career screens: the original audit and redesign plan
├── docs/career/ROSTERS_2027.html  Every rider of the 22 teams for 2027 with ratings, to read in a browser (built by scripts/career/build-roster.mjs)
├── docs/previews/locked/     The approved preview of what a rider without Premium sees; built into the game (docs/launch/PRICING.md)
├── docs/previews/career-world-tour.html  The approved preview of Career with World Tour teams only; the game is built from it (docs/CAREER_UI.md)
├── docs/PERFORMANCE.md        Budgets, how to measure, rules for hot paths, log of every perf change
├── docs/launch/              Going paid: pricing, Stripe payments, legal pages, admin backend, player data, marketing, hosting (start at its README.md)
├── README.md                  This file: what is where
├── ARCHITECTURE.md            How the parts fit together
├── CONTRIBUTING.md            How we work: branches, pull requests, versions (read this first)
├── CHANGES.md                 What changed in each version
├── NEXT_STEPS.md              What to do next
├── ATTRIBUTION.md             Data and asset credits (keep current)
├── CLAUDE.md                  Rules for AI-assisted work on this repo
└── vite.config.ts             Build config; stamps version + commit into the build
```

### `src/`, folder by folder

**Entry and app shell**

| File | What it does |
|---|---|
| `main.ts` | Entry point: the public site (homepage, `/pricing`, `/career`, `/analytics`, `/training-plans`, legal pages), or the game at `/play` |
| `brand.ts` | The CycleBuddy logo markup |
| `styles.css` | All game styles. The "Broadcast skin" section at the end styles the HUD, top bar, pause dialog and race brief |
| `game/app.ts` | **The game.** Every screen (HTML strings), navigation, keys, the ride loop, results, Analytics wiring, top bar, pause dialog |
| `game/session.ts` | One ride: state, physics steps, energy, distance, trainer commands, workout following |
| `game/outOfSaddle.ts` | Who rides out of the saddle: the player from 110 % of FTP, AI riders in road races when they attack or sprint for the win |
| `game/boot.ts`, `game/playBoot.ts` | Startup: which account owns local data, the loading screen while `/play` builds |
| `game/homeView.ts` | Home menu: modes 1–4 (Pro race hidden), climb of the day, build stamp |
| `game/tutorial.ts`, `game/tutorialSteps.ts` | The step-by-step tutorial for new riders: the dark sheet with one lit opening, the card, the clicks and keys it lets through; and its steps in four parts (what each says, lights and waits for) |
| `game/playPath.ts` | The paths under `/play`: Career, Hill climb, Free ride (and each list), Training (plans, a plan, its road list) and Bike and kit, and how a path opens its screen |
| `game/hillClimbs.ts` | Hill climb list: every climb of 3 km or more on every road (loops, real-road loops, Real routes, real climbs), both sides, and the two categories (CycleBuddy climbs, Real climbs), each with its reversed climbs apart |
| `game/premium.ts`, `ui/premium.ts`, `ui/premium.css` | Free and Premium in the game: what is locked (off for real players, `LOCKS_LIVE`), the switch on localhost, the lock line and the Premium window |
| `game/roadPicker.ts`, `game/roadDetail.ts`, `game/roadProfile.ts` | Choosing a road in Free ride, Hill climb race and Training plans: the name list with search and sorting on the left; the chosen climb or route on the right, every part in a fixed place; its side profile, measured on the ridden road in the ride's gradient colours |
| `game/raceHistory.ts` | Hill climb → My races: the list of your races and one race in full (power every 2 minutes over the road, your figures, the AI field and finishing order) |
| `game/quickRace.ts`, `game/proRaceView.ts` | Pro race: builds a stage launch, and its setup page |
| `game/recorder.ts` | One sample per second of riding, ride statistics |
| `game/garageView.ts`, `game/garageParts.ts`, `ui/garage.css` | The Bike and kit page: the list of parts (jersey, helmet, glasses, shoes, skin tone, frame, wheels), the choices and colours of the open one, and where the camera stands for each |
| `game/accountProfile.ts`, `climbRecord.ts`, `estimates.ts` | The rider record on the account, climb segments, lap-time estimates |
| `game/playerKits.ts`, `playerKitArt.ts`, `playerKitArtMore.ts`, `playerKitArtCraft.ts`, `playerKitArtClub.ts`, `playerKitArtStarter.ts`, `playerKitTools.ts` | The nineteen drawn jerseys, worn by the player in every mode but Career and by the riders of a Free ride: the list and the choice in Bike and kit, the drawings, and the drawing tools |
| `game/descentEfforts.ts` | Finds climb times that were ridden downhill (old reversed Career stages) and deletes them, here and on the account |

**Riding: devices, physics, AI**

| Folder / file | What it does |
|---|---|
| `ble/` | Web Bluetooth. `devices.ts` owns trainer and HR connections and reconnects; `ftms.ts` and `fec.ts` are the two trainer protocols; `heartRate.ts`; `virtualTrainer.ts` (arrow keys) |
| `physics/cycling.ts` | Speed from power, grade, mass, drag, drafting and braking; air drag by rider size (height and weight) |
| `ai/peloton.ts` | The AI field: pacing, drafting, lanes and packs, attacks, finish and time-trial clocks |
| `ai/powerMeter.ts` | Each rider's power read from how they actually move (speed, grade, draft, acceleration), smoothed like a head unit. Feeds the W/kg tag |
| `ai/road.ts` | Road-race plans and the road AI: terrain W/kg, each rider's move (`decideRoad`), group speeds and the chase (`shapeRoad`), team orders, time-trial start order and gaps |
| `ai/climbers.ts`, `ai/names.ts` | Hill-climb fields, who sprints to the line, and rider names |
| `ai/spacing.ts` | Hill Climb races: keeps riders a bike's length or width apart, on any road width |
| `ai/raceBrain.ts` | Career race state and physiology: the early break, the chase director's limits, surge reserve, sprint and kick power, day form, descending skill. See `docs/CAREER_RACING.md` |
| `ai/raceMeasure.ts` | Measuring tool for Career races: rides a stage headless and reports breaks, gaps, winners, bunch size and power. See `docs/RACE_MEASURING.md` |

**Roads**

| File | What it does |
|---|---|
| `routes/route.ts` | A route: samples a loop every 2 m, smooths the grade, finds the climbs and each climb's reverse side (the far side of the col, timed when the lap is ridden backwards; see `docs/REVERSE_SIDES.md`), reverse travel |
| `routes/corners.ts` | Corner braking: the speed each bend allows and the braking before it, per route and direction, for every rider |
| `routes/retrace.ts` | Real roads: lays the way down onto the way up, so the road is drawn once |
| `routes/roundCorners.ts` | Real roads: turns the mapped elbows (two streets meeting in one node) into arcs, the road moving sideways only. See `docs/REAL_ROADS.md` → Corners |
| `routes/definitions.ts`, `moreWorlds.ts`, `careerWorlds.ts` | Every loop's definition (sections, styles, towns) |
| `routes/countryside.ts` | Which countryside objects each generated world and landscape loop has (fields, vineyards, hayracks, power lines, wind turbines, railway, desert rocks, sign style). See `docs/WORLD_OBJECTS.md` |
| `routes/careerLoops.ts` | Career stages on the real Free ride loops (metre windows of one lap) |
| `routes/flora.ts` | Tree sets per kind of world (Alps, Dolomites, Jura, Pyrenees, uplands, lowland, Mediterranean...): which Blender tree models a generated world grows |
| `routes/regions.ts` | The six Free ride landscapes, the loops in each, and the Real climbs category |
| `routes/sections.ts`, `grades.ts`, `types.ts`, `validate.ts` | Section shapes, gradient resolution, types, definition checks |
| `routes/real/` | Real climbs and stages: `climbs.json`, `stages.json`, checks (`data.ts`), builders (`build.ts`), real tracks (`tracks/`, loaded on demand), real loops in the Free ride landscapes (`loops.ts`, `loops/`, `loopIndex.json`, `npm run loop-index`), real routes in their own Free ride category (`routes/`, `routeIndex.json`, `npm run route-index`), real town houses (`towns/`, loaded with the track), the building plan's random numbers per ridden road (`keptDraws.json`), tunnels, galleries, bridges and toll booths (`works/`, loaded with the track), how wide each real road is where it is narrower than 7.6 m (`widths.json`), the measured rock faces beside Sa Calobra (`crags.json`, built by `scripts/real-track/crags.mjs`), the side roads beside each real route (`sideroads/`, loaded with the route), what OpenStreetMap maps beside each real road for the countryside objects (`objects/`, `objects.ts`, loaded with the road), their length/climbing index (`trackIndex.json`, `npm run track-index`), terrain and land-cover loading (`terrain.ts`) |

**The 3D world** (`world/`)

| File | What it does |
|---|---|
| `world.ts` | Owns the scene: camera modes, the per-frame update, race finish and crowd |
| `flyPath.ts` | The menu flyover's camera path: the road smoothed, flown at one speed, never backwards (pure maths, `flyPath.test.ts`) |
| `graphics.ts`, `frameBudget.ts` | Renderer, quality presets, post-processing; dynamic resolution and the step-down below the preset during rides (`frameBudget.ts`: what is given up, in which order, and when it comes back) |
| `terrain.ts`, `terrainChunk.ts`, `terrainWorker.ts`, `terrainField.ts` | Terrain tiles built in workers with levels of detail and trees; the height field (with real elevation and land cover for real roads; colour and props from the cover map, see `docs/REAL_ROADS.md` → Land cover at runtime, tests in `terrainCover.test.ts`) |
| `scenery.ts` | Roadside: towns, fences (culled per 500 m cell), race crowd (culled per 400 m cell), finish, signs, climb arches (`planArches`, both directions) |
| `crags.ts` | Rock faces standing at the road's edge (`SceneryDef.crags`): where the near terrain rises steeply, and set gates such as Sa Calobra's sa Bretxa |
| `climbs.ts` | Climb furniture: km bornes, hairpin numbers, stone walls, graffiti, on climbs and their reverse sides |
| `riders.ts`, `riderBody.ts`, `riderHips.ts`, `riderArms.ts`, `riderTorso.ts`, `riderStand.ts`, `bikes.ts` | Instanced riders with three levels of detail; riding out of the saddle (`riderStand.ts`); body and bike; the skinned shorts and thighs (one piece, bent at the hips in the vertex shader); sleeves grown out of the jersey and each bare arm one piece to the fingertips; the torso the jersey is lofted from, as a distance field to blend into |
| `kitAtlas.ts`, `riderCloth.ts`, `kitTextures.ts` | The drawn World Tour kits, the leaders' jerseys and the player's own on the riders: the cloth's panels, the jersey and shorts that wear them, and the images on the GPU |
| `riderHead.ts` | The rider's head: face, ears, hair, vented helmet with straps and cradle (fit checked by `riderHead.test.ts`) |
| `glasses.ts`, `riderGlasses.ts` | The five pairs of glasses: names (no 3D, the website reads them too) and models |
| `riderShoe.ts` | The road shoe with its pedal, a left and a right one |
| `helmets.ts`, `riderHelmet.ts` | The six helmets: names (no 3D, the website reads them too) and models; the first one's shape is in `riderHead.ts` |
| `riderPick.ts` | Which rider is under the mouse, found on screen without raycasting |
| `crowdSpace.ts` | Keeps the race crowd out of what is built beside the road: walls, rock, houses, hedges (`clearOfScenery`) |
| `personPose.ts`, `personModel.ts`, `people.ts` | People on foot: how they move (walk, run, stand up, cheer), their model, the crowd's drawing |
| `spectators.ts`, `roadsideRunners.ts` | Who stands beside a race; fans who run beside the riders or walk up the road |
| `fences.ts` | Hairpin fences (metal or stone by region); road rails (steel, timber-clad, stone) |
| `sideRoads.ts` | The OpenStreetMap roads a real route meets or passes (look only), from `routes/real/sideroads/`: a height profile per road, the ground levelled under it (`TerrainField.setSideRoads`), drawn like the ridden road with junctions at its height; splitter islands, give-way lines and the ridden road's markings at junctions |
| `sideBridges.ts` | A long bridge on a side road: deck, railings, abutments (`SideRoad.bridge`) |
| `roundabouts.ts` | A real route's roundabouts (`RouteDef.sideRings`): surface plane, ring, apron, island with planting, or a mini roundabout's painted dome |
| `junctionSigns.ts` | Junction signs, low poly: give-way, roundabout warning, island chevrons, keep-right bollards, direction boards |
| `roadSigns.ts` | European / Italian alpine traffic signs (canvas faces on posts): stop, yield, speed, steep %, S-curve, rocks, bike, pass boards, fingerposts; preview at `/preview.html?scene=signs` |
| `routeSigns.ts` | Road signs placed on every route by the road rules: speed limits at towns (or from OSM on real roads), winding road, steep hill, falling rocks, give way; European, British or American style |
| `fields.ts`, `vineyards.ts`, `hayracks.ts`, `powerLines.ts`, `poleLines.ts`, `windTurbines.ts`, `skiLifts.ts`, `desertRocks.ts`, `lodInstances.ts` | Countryside objects: crop fields, vineyards, hayracks, power lines, wind turbines (turning), ski lifts, desert rocks and the road arch; instanced near/far levels. Which world gets what: `routes/countryside.ts`, rules in `docs/WORLD_OBJECTS.md` |
| `railway.ts` | Railways on the valley floor (bridges, cuttings, tunnel portals, ground levelled under the track) and a train now and then |
| `realObjects.ts` | Puts what OpenStreetMap maps beside a real road (power lines, railways, turbines, vineyards, farmland, hayracks) in its world |
| `roadMarks.ts` | Per-sample bits for how the ridden road's own lines are painted at junctions and roundabouts; `RoadOpening` (a stretch of the ridden road's edge with no shoulder, where a junction mouth joins it) |
| `junctionMouth.ts` | A junction's mouth built as one surface: the ridden road's own frame (along, across), the kerb returns and the grid between them that the side road's asphalt is drawn on |
| `surveyGround.ts`, `infield.ts` | Set stretches of a real road where the ground beside it follows the survey (`fixes.survey`), and the smooth patch inside a hairpin (`fixes.infields`) |
| `retainingWalls.ts`, `retainingWallMesh.ts` | Stone retaining walls on the steep banks of tight hairpins, on every route: the plan (where, how high, off the road), and the stones, capstones and grass benches drawn from it. Which stone on which road: `src/routes/stone.ts` |
| `alpineHotel.ts`, `modernHotel.ts`, `alpineRestaurant.ts`, `ventouxAntenna.ts`, `summitMasts.ts`, `covadonga.ts`, `bolaDelMundo.ts`, `grappa.ts`, `bonette.ts` (the restaurant and a car park on la Bonette), `belvedere.ts` (the Furka's hotel and its hairpin), `pasiega.ts` (Los Machucos: village houses, stone cabins, the cow), `chalets.ts` (chalets and hotels at their real outlines: Méribel, Huez, L'Alpe d'Huez, Jasna), `alpeDHuez.ts` (Alpe d'Huez: inn, churches, gondola hall, the passage under the square, Maison de l'Alpe), `houseKit.ts` (the parts every building is made of), `regionalHouses.ts`, `regionalChurches.ts`, `houseLooks.ts` (house types and colours per region of the real routes), `mappedHomes.ts` (real routes' houses, garden walls and hedges at their mapped place), `routeLandmarks.ts` (the real routes' castles, towers, churches), `sanPellegrinoValles.ts`, `skiJumps.ts`, `porchChapel.ts`, `island.ts`, `buildings.ts`, `settlement.ts`, `site.ts`, `farms.ts`, `mills.ts` | Buildings and places |
| `traffic.ts`, `cars.ts`, `convoy.ts`, `organizerCar.ts`, `motorcycle.ts`, `motorhome.ts`, `tractor.ts`, `boats.ts`, `birds.ts` | Things that move: traffic, the race convoy and broom car, the organiser's estate (red in career, blue in Hill Climb races), boats (also on the mapped lakes of real routes), birds |
| `props.ts`, `batch.ts`, `models.ts`, `geometry.ts`, `materials.ts`, `textures.ts` | Shared model building, merging and instancing |
| `isosurface.ts` | Meshes a blended distance field (surface nets) for organic shapes a loft cannot make in one piece |
| `propAssets.ts` | Loads the Blender tree, rock, landmark, desert rock, vine, crop, farm-building, pylon, wind turbine and ski lift models (`assets/models/`) on ride start; terrain falls back to the code-built ones in `models.ts` |
| `roadTrim.ts`, `trimScene.ts` | Real roads narrower than 7.6 m: the one map that moves everything beside the road in with its edge (also in the terrain workers), and moving the built scene with it |
| `roadWorks.ts` | Tunnels (rock bore, portal walls), avalanche galleries, bridges (parapets, deck, piers, the arch viaduct) and toll booths from `Route.works`, the bike's lamp for tunnels (`withLamp`, `setLamp`) and the tree-free views out of each portal (`portalViews`) |
| `trainMotion.ts` | How a train follows its track (used by `railway.ts`): a smoothed `TrackLine`, cant ramped in over 60 m, bogies on the rails and each body on the chord between them (`placeTrain`), track pieces bent along the line (`bendTrackPiece`) |
| `landmarks.ts` | OpenStreetMap landmarks on the real roads (Russian Chapel, mountain huts, wayside shrines and crosses, the Bonette's barracks and bunkers), from `routes/real/landmarks.json` |
| `skyLight.ts` | The sky's diffuse light as spherical harmonics, added to the matte (Lambert) materials in place of the environment map |
| `atmosphere.ts`, `water.ts`, `mappedPlaces.ts`, `verge.ts`, `road.ts` | Sky, light and fog presets; water; OpenStreetMap lakes and parking lots on a real road; grass verge; road surface |
| `routePreview.ts` | Renders the loop preview stills |
| `perf.ts` | The `?perf` overlay |

**Screens and HUD** (`ui/`)

| File | What it does |
|---|---|
| `hud.ts` | In-ride HUD: metrics, map, key strip, ride stats, standings, profile, group gaps |
| `minimap.ts` | Nearby-road, wider-road and full-loop map |
| `riderTag.ts` | The label over the AI rider under the mouse: W/kg, plus name and overall standing where the ride has them |
| `profileChart.ts` | Elevation profiles (HUD, cards, stages) |
| `roadPanel.ts`, `roadPanel.css` | One climb or route shown whole: figures, side profile and road from above with a dot riding both. The homepage's panel; the road picker takes the road from above and the dot from it |
| `roadAhead.ts`, `roadbook.ts`, `rideBar.ts`, `climbPace.ts` | Road-ahead panel, roadbook profile, lap bar and climb banner numbers, gap to your best |
| `helpContent.ts` | Trainer setup and help text, and the data Credits (home menu → Credits) |
| `dom.ts` | Small DOM helpers (`$`, `esc`) and the gradient colours |
| `menus.css` | Home menu styles |
| `tutorial.css` | The tutorial: dark sheet, light, card |

**Modes, data and the rest**

| Folder | What it does |
|---|---|
| `career/` | `season.ts` (career state, classifications), `calendar.ts` (races, stages, terrain bands), `panel.ts` (career screens incl. the season page and the race brief), `calendarView.ts` (the calendar, races open in its list), `programme.ts` (which races every rider starts), `lists.ts` (jerseys, titles, rider and team tables), `flags.ts` (flags drawn as SVG), `career.css`, `kitPictures.ts` (the drawn team kits as pictures, also on the site's Career page), `progress.ts` (points meter, season marks, transfer window, standings), `simulate.ts` (races you don't ride), `squad.ts`, `roster.ts`, `teams.ts`, `jerseys.ts`, `kitArt.ts` + `kitArtMore.ts` + `kitPen.ts` (drawn World Tour kits), `kitArtLeaders.ts` (drawn leaders' jerseys), `kitArtChampions.ts` (the world and European champion's), `classify.ts` |
| `training/` | Plans, workouts, FTP test, progress ticks |
| `analytics/` | The Analytics page, loaded only when opened: `metrics.ts` (load, fitness/fatigue/form, power curve, zones), `model.ts` (ride lists and totals), `view.ts` (the six pages), `charts.ts` (responsive charts), `shape.ts` (ride profile and power bars), `icons.ts` (line icons: ride kinds, units, actions). See `docs/ANALYTICS.md` |
| `storage/` | IndexedDB with a memory fallback, account ride sync, FIT import/export, backups |
| `site/` | The public pages, without the game: `home.ts` (starts every page: header, footer, sign-in dialog, the homepage's way in, its live 3D hero and its pickers), `homePage.ts` (the homepage sections, opening with the logo you scroll through), `logoOutline.ts` (the logo's letters as one SVG path, cut out of the way in's dark), `roadsView.ts` (real climbs and routes: profiles in the gradient colours, outlines, their lines), `siteRoads.json` (outlines and route profiles, `scripts/site-roads.mjs`), `offer.ts` (prices, Free vs Premium, business details: one place for every page), `pricingPage.ts` (`/pricing`: the whole Free vs Premium comparison), `careerPage.ts` (`/career`: how a season works, with the divisions, the calendar, bunch pace, team orders and a contract sum to try; loaded only there), `analyticsPage.ts` (`/analytics`: the game's six Analytics tabs to click through, what each answers, an eight-week planner, how the numbers are worked out; loaded only there) with `exampleRider.ts` (half a year of invented rides, ridden by the game's physics) and `exampleLoad.ts` (their daily load, light enough for the homepage's chart), `legal.ts` (Terms, Privacy, Cookies, Refunds, Health and safety, Credits), `trainingPage.ts` (`/training-plans`: your zones in watts, a workout to look through minute by minute, every plan), `auth.ts`, `site.css`. Plan and decisions: `docs/launch/MARKETING_PAGE.md` |
| `audio/sound.ts` | Wind, freewheel, crowds, music (from `assets/audio/`) |
| `assets/` | Music, real-road terrain grids, tree, rock, landmark, desert rock, vine, crop, farm-building, pylon, wind turbine and ski lift models (`models/`, built by `scripts/blender/`), the drawn team kits, the player's own jerseys and the leaders' (`kits/`, `kits/own/`, `kits/lead/`, built by `scripts/kits/bake.mjs`) |
| `dev/` | The `preview.html` model and world viewer (`entry.ts` picks the scene; `preview.ts` models, `standScene.ts` seated and out of the saddle side by side, `previewWorld.ts` a world with riders, `previewRoad.ts` a fixed camera on a real road for screenshots, with riders and a save-to-file option for the homepage pictures), and the `kits.html` kit viewer (`kits.ts`, `kitGarment.ts` the empty jersey and shorts, `kitRider.ts` the game's rider wearing a kit). Dev only: not in the game build |
| `util/` | Seeded random numbers, noise, rolling windows |
| `types/` | Type declarations: the build stamp |

### `server/`

| File | What it does |
|---|---|
| `index.js` | HTTP server: accounts, sessions, Google sign-in, profile and ride sync, static files |
| `premium.js`, `grant-premium.js` | Who has Premium; `npm run premium` gives a free Premium account |
| `security.js` | Password hashing (scrypt), rate limits, origin checks against cross-site requests, body and path limits |
| `profile.js` | Checks the rider profile saved on the account |
| `local.js`, `dev.js` | Local and dev launchers |
| `api.test.js` | Runs the server against a throwaway MongoDB: sign-up, profile, rides, two accounts, sign-out |

---

## How a ride works

`app.startRide(mode)` builds a `RideSession` (route, climb, AI field, optional career or
pro-race plan). Each frame `advanceSession` steps it in 0.1 s chunks, the world draws the
riders, and every 100 ms the HUD and road-ahead panel update. The trainer gets the felt grade
(scaled by trainer difficulty) or the ERG target. More in `ARCHITECTURE.md`.

---

## Versions and releases

The GitHub repository is public, so it can be cloned on another computer. The owner adds the
other person as a collaborator so they can push. **`main` is always the version that is built
and played.** Database passwords and API keys stay in `.env` on each computer.

- **Version number:** `version` in `package.json` (and `package-lock.json`). Bump the minor
  (0.9.0 → 0.10.0) for new features, the patch (0.9.0 → 0.9.1) for fixes only.
- **Changelog:** every version gets a section at the top of `CHANGES.md`: what was added, fixed
  and changed, with the measurements for performance work.
- **Tag:** each release is a git tag `vX.Y.Z` on `main`, pushed to GitHub. `git tag` lists them;
  `git checkout v0.9.0` brings any old version back.
- **Build stamp:** `vite.config.ts` writes the version, the short commit and the build date
  into the build, and the home screen shows them (`v0.9.0 · 080da92`). `-dirty` after the commit
  means it was built with uncommitted changes, so it matches no exact commit.

| Version | Tag | What it is |
|---|---|---|
| 0.8.0 | `v0.8.0` | Career mode: the original version from the zip |
| 0.9.0 | `v0.9.0` | Real climbs, Vršič 1:1, pro race, fixes and perf work, merged with the brother's 16 Nov version (Analytics, time-trial ramp, regions, hotels, spectators), new in-game UI |

### Release steps

Version bump and changelog go through a branch and pull request like any change; the tag is
made on `main` after the merge. Full steps in `CONTRIBUTING.md` → Versions.

### Code from someone else's copy (a zip)

Put it on its own branch, made from the commit both copies started from, and name it
`brother-YYYY-MM-DD`. Commit it unchanged, then merge that branch into `main`. Both sides keep
their history and `git log` shows exactly what came from where. The 16 Nov copy is on
`brother-2026-11-16`.

---

## Where it runs (Vercel)

The Vercel project `cyclebuddy` is on Domen's **personal** Vercel account (not the Tasty Dose
one), connected to this GitHub repo.

| What | Where it is live | Who can open it |
|---|---|---|
| `main` | Production: https://cyclebuddy-mu.vercel.app | Anyone |
| Every pull request / branch | A preview URL, posted on the pull request by Vercel | Logged in to Vercel (team members) |

- **What is live = what is on `main`.** A merged pull request is live a minute or two later; an
  open one is only on its preview. The home screen's `v0.9.0 · abc1234` line says which commit a
  deployment is running.
- Vercel serves the built game (`dist/`) itself; `/api/...` runs `server/index.js`'s handler
  through `api/index.js` (a rewrite in `vercel.json`). `npm start` still runs everything on one machine.
- **Settings** (Vercel → cyclebuddy → Settings → Environment Variables): `MONGODB_URI` (Atlas),
  `MONGODB_DB` (`cyclebuddy` in Production, `cyclebuddy-preview` in Preview, so previews never
  touch real accounts), `SESSION_SECRET` (different per environment), `TRUST_PROXY=1`.
  Atlas → Network Access must allow `0.0.0.0/0`: Vercel has no fixed IP address.
- Deploy history and rollbacks: Vercel dashboard → cyclebuddy → Deployments. A broken
  production deploy is undone with "Instant Rollback" on the previous one.

---

## Working on it

**Read `CONTRIBUTING.md` first.** Branches, pull requests, versions and what to check before
a merge are there.

- Start every session with `git pull` on `main`, then make a branch for your change.
- Keep the low-poly look: it is cheap on CPU and GPU.
- While working, run the tests for the file you touch (`npx vitest run <file>`); run the whole
  suite before a release.
- UI: no card grids, pills or emoji. Big type you can read from the saddle, numbers in tabular
  figures.
- Real climb data comes only from published profiles, with sources.

---

## Tests

Every pull request and every push to `main` runs `.github/workflows/test.yml` on GitHub. The
pull request shows a green tick or a red cross; **red means don't merge**. The same checks run
on your computer:

```bash
npm run typecheck && npm test && npm run build && npm run smoke
```

| What | Where | What it catches |
|---|---|---|
| Unit tests | `src/**/*.test.ts` next to the code | Physics, routes, trainers (FTMS), career, peloton, analytics, FIT files |
| Screens | `src/screens.test.ts` | Every menu screen renders with real data: home, analytics, pro race, training, help, every career tab, the race brief. Fails on "undefined", "NaN", "Infinity" or an empty screen |
| Server | `server/api.test.js`, `server/security.test.js`, `server/profile.test.js` | The account server end to end on a throwaway MongoDB; password, origin and profile checks |
| House rules | `tests/conventions.test.js` | Versions agree (package, lock, CHANGES, README); the README map names every folder and file; no `.env`, keys, local database or recordings in git; no new `alert()`/`confirm()`; no emoji; every loop has its preview image |
| Build + smoke | `npm run build`, `scripts/smoke.mjs` | The game compiles and the production server serves `/`, `/play`, every built file and the API |

A new feature comes with a test for it. A bug fix comes with a test that fails without the fix.

### Before/after screenshots

`node scripts/viewpoints.mjs <outDir>` photographs every spot in `scripts/viewpoints.json` (9 real
roads × 4 spots × 2 looks) through `/preview.html?scene=road`, so a change to terrain, rock, trees
or land cover can be compared shot for shot: run it on `main`, then on the branch, into another
folder. Options: `--only <id>[,<id>]`, `--url <running vite>`, `--jobs <pages at once>` (1),
`--timeout <s>` (60). It needs Playwright, which is not a dependency:
`npm i --no-save playwright@1.62` (Chromium build 1234). WebGL runs on the GPU (ANGLE Metal, new
headless mode); the log prints the renderer. A spot takes about 25–60 s on a laptop, the second
look of a spot a few seconds. Screenshots are never committed.

---

## Other docs

| File | What it covers |
|---|---|
| `CONTRIBUTING.md` | How we work: branches, pull requests, versions |
| `ARCHITECTURE.md` | How the code fits together, a ride, the pro race |
| `CHANGES.md` | What changed in each version |
| `NEXT_STEPS.md` | What to do next |
| `docs/REAL_ROADS.md` | Building a real road 1:1 |
| `docs/REAL_ROUTES_DETAILS.md` | Eight older real routes matched to the real places: the ride lists, what was done, what is a guess |
| `docs/ROAD_WIDTHS.md` | Real road widths: the exact list, kilometre by kilometre, with sources |
| `docs/WORLD_OBJECTS.md` | Countryside objects and road signs: where each goes, which worlds have them |
| `docs/ANALYTICS.md` | The Analytics page: metrics, formulas, sources |
| `docs/CAREER_UI.md` | Career screens: what they do, the decisions behind them, what is still open |
| `docs/CAREER_UI_PLAN.md` | The original audit and plan for the career screens |
| `docs/launch/` | Launch and money: decisions, pricing, Stripe, legal pages, admin, marketing, hosting. Read before any of that work |
| `ATTRIBUTION.md` | Credits for map, elevation and other data |
| `data/real-climbs.research.json` | Raw climb research: source segments, notes, references |
