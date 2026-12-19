# src/routes: roads

A route is a closed loop. It is either **generated** (a list of sections: length, grades,
style) or **real** (a traced OpenStreetMap line with the published profile, see
`real/CLAUDE.md`). `Route` samples either one every 2 m (`ROUTE_DS`) and is what the
physics, AI, world and HUD read.

## What lives here
- `types.ts`: `RouteDef`, `SectionDef`, `SectionStyle` (straight, winding, hairpins, traced), `ClimbDef`, `TrackDef`, `DemGrid`, scenery, towns and `RoadWork` (tunnel, gallery, bridge, toll booth).
- `route.ts`: `Route` (turtle path or `trackPath`, grades, loop closing, climbs, reverse sides, reverse travel), `getRoute` (cached by id), `routeStarts` (forward or reversed), `riddenClimbs`, `climbsFor(route, direction)`, `climbAlong` (metres from a climb's start, either way, across the start line), `excerptRoute`. Structures: `Route.works`, per sample `work` / `workDepth` / `workIndex` (null on a road without tunnels, galleries or bridges; the way down is marked like the way up), `coveredAt(s)`, `nearWork(route, i, reach)`.
- `corners.ts`: corner braking. `cornerTable(route)` (cached per `Route` in a `WeakMap`): per sample and direction, the fastest a rider may go for the bends ahead. `RideSim.brakeForBends` applies it to every rider each step. The grip rises with the bend's radius (`cornerGrip`) and an S-bend's curves count as wider (`sBendFactor`); braking ahead is `CORNER_DECEL` (2.8, the game's brake; 2.2 was tried and cancels the looser bends); a cut under `CORNER_SLACK` is skipped. The player's Brake light (`playerCornering`) holds 0.6 s after the last cut so it does not blink. Rules and numbers: `docs/AI_DESCENDING.md` → D.
- `retrace.ts`: on a real road the way down is laid onto the way up (`layOntoRoad`, `Route.retraceOf`), so it is one road to draw. Rules in `docs/REAL_ROADS.md` → "One road up and down".
- `roundCorners.ts`: on a real road every corner tighter than `ROUND_RADIUS` (12 m) becomes a circular arc, run by `Route` after sampling and before `layOntoRoad`. Moves the road at most `ROUND_MAX_MOVE` (3.5 m), a kink (the whole turn within `KINK_LENGTH`, 12 m) up to `KINK_MAX_MOVE` (8 m); hairpins (`ROUND_MAX_TURN`, 120° within 60 m; a kink up to `KINK_MAX_TURN`, 165°) and anything touching a retraced sample are left as mapped. Points move sideways only: `s` and the sample count stay, so everything placed by distance stays put. Why and numbers: `docs/REAL_ROADS.md` → "Corners: no elbows".
- `sections.ts`: section helpers: `climb`, `profile`, `steady`, `level`, `rolling`, `descent`, `lakeside`; styles `bend`, `winding`, `hairpins`, `larchBends`.
- `grades.ts`: km pieces to 100 m grade steps (`kmPieces`, `piecesToGrades`, `piecesGain`).
- `definitions.ts`: the hand-written loops plus `...CAREER_WORLDS` = `ROUTES`; `getRouteDef` falls back to `ROUTES[0]` for an unknown id.
- `moreWorlds.ts`, `careerWorlds.ts`: spec-built worlds and career worlds, with `STAGE_SEGMENTS` (stretches of a world used as stages). A retired world (`RETIRED_ROUTES`) keeps its road but has no segments.
- `careerLoops.ts`: `LOOP_SEGMENTS`, Career stages on the real Free ride loops, as metre windows (`fromM`/`toM`) of one lap. Added to `STAGE_SEGMENTS`.
- `flora.ts`: `FLORA` tree sets and `flora(name)`. Every generated world with forest sets `scenery.trees: flora('...')` (a `moreWorlds` spec: `flora: '...'`), so a Mediterranean coast grows Aleppo pine and holm oak and not spruce. Desert, moor and spruce-biome worlds keep their biome's own set.
- `regions.ts`: the six Free ride landscapes (`RETIRED_ROUTES`: replaced invented loops, hidden from every road picker, kept so old rides still open; 2026-12-18 added the 13 that real-road loops replace, see `docs/REAL_ROADS.md`; Mirror Lake and Dune Sea are still invented; Career rides the real loops, `careerLoops.ts`), `REAL_RIDE` and `REAL_ROUTES` categories and their pictures, `climbHairpinFence` (stone or metal by landscape). The picture (`public/route-previews/real-climbs.jpg`, 1200×712) is `/preview.html?scene=road&id=giau-selva&km=5.55&t=golden` in a 1600×950 window, camera moved through `window.preview`: 30 m back from km 5.55, 23 m above the road, aimed 18 m below the road at km 6.1, FOV 55, near plane 2. The Real routes picture (`real-routes.jpg`, 1200×712) is the Ghisallo card's view at full size: `/preview.html?scene=road&id=ghisallo&km=0.39&t=golden&h=30&pitch=-10` in a 1200×712 viewport, the canvas saved once the terrain and trees are in (`__viewReady`; keep the Browser pane visible, a hidden page stops streaming terrain).
- `validate.ts`: `routeDefProblems`, run by `getRoute` (throws on a broken def).
- `countryside.ts`: `COUNTRYSIDE`, which countryside objects each generated world and landscape loop has (fields and crops, vineyards, big vineyards, hayracks, power lines, wind turbines, railway, desert rocks, road arch, sign style); `countrysideOf(def)`, `realSignStyle(country)`. Real roads are not in it (they get what OSM maps). Keep the rare things rare: no world has everything (`world/countryside.test.ts`). A new world gets a line here. Rules: `docs/WORLD_OBJECTS.md`.
- `real/`: real climbs, stages and real roads. Own CLAUDE.md.

## Rules
- Every route is a loop. `buildGrades` closes the elevation by scaling descents, or the non-climb ascents, so a designed climb keeps its exact profile.
- Trainer limit: every sample stays under 16 % (`route.test.ts`). Descents are capped at -15.2 % when scaled.
- At most 255 sections (section index is a `Uint8Array`). Grades within ±30 %.
- `ClimbDef.inspiredBy` says in plain words what a climb is modelled on. Never a race trademark as a name.
- Reverse sides (`Route.reverseClimbs`, `buildReverseSide`): each climb's far side, ridden against the lap. `reverse: true`, `start` = its foot (the larger metre mark unless it crosses the start line), `end` = the summit, id `<climb id>-reverse`, name `<climb> – Reverse side`. Found from the built road's heights, over 3 % or none: down to the lowest point before an 8 m rise or a 3 km valley floor, from the real high point when the road climbs on past the summit (so a side's `end` can lie past its climb's). A way down laid onto the way up (`retraceOf`) is the same climb: same id and name. `RouteDef.publishedClimbsOnly` (real climbs and real stages) gives no other reverse side: their ways down have no published profile. How and why: `docs/REVERSE_SIDES.md`. Changing the thresholds moves saved segments: a side's length changes, and old times stop counting as bests (`sameClimbLength`).
- No start point is partway up a climb of its direction (`clearStart`): a reversed lap whose start line is on a reverse side starts just below that side's foot, named "Below <side>" instead of "Kilometre 0" (`reverseSides.test.ts`). `lapOrigin(route, direction)` is that point (cached per route): the climb order (`riddenClimbs`), start-point kilometres, profiles and the top bar count from it.
- `Climb.start` is where both ride modes time from. `ClimbDef.startFrac` moves it past a gentle run-in; `Climb.foot` stays at the bottom of the road section.
- Real climb gradients come only from published profiles with sources (`real/`). Generated loops are fictional; don't put a real climb's name on one.
- `Route.sample(s, out)` and `place(s, lateral, out)` take an `out` object. In per-frame or per-step code pass a reused one; don't allocate. See `docs/PERFORMANCE.md`.

## Add a Free ride loop
1. Write the `RouteDef` in `definitions.ts` (or a spec in `moreWorlds.ts`): unique `id`, `seed`, sections, climbs (section ranges), scenery (with a tree set from `flora.ts` that fits the place), towns.
2. Add the id to exactly one landscape in `regions.ts` (`RIDE_REGIONS`). `route.test.ts` fails if a loop is in none or two.
3. Add `public/route-previews/<id>.jpg` (400×225). `tests/conventions.test.js` fails without it.
4. Add new files to the README map. Run `npx vitest run src/routes/route.test.ts`.

## Add a career stage
1. A stage is a stretch of one road. On a real loop (the usual case): add it to `LOOP_SEGMENTS` in `careerLoops.ts` with `fromM`/`toM` in metres along the lap, `kind` road or tt, `finish`. The window never crosses the loop's start line (the race code needs start < finish); a summit finish ends at the end of a climb section; a sprint stage takes in no listed climb. On a generated world: a `StageSegment` in `STAGE_SEGMENTS` (`careerWorlds.ts`) or a `moreWorlds.ts` spec, with `from`/`to` = section indices.
2. A new generated world is in `ROUTES` too, so it also needs a landscape in `regions.ts` and a preview still.
3. Point a calendar stage at the segment id in `src/career/calendar.ts` (`segmentById` throws on an unknown id). Run `npx vitest run src/career/career.test.ts src/routes/route.test.ts`.

## Tests
- `npx vitest run src/routes/reverseSides.test.ts`: every road's reverse sides climb over 3 % from start to summit, have their own ids (or the climb's on a retraced road), are listed in riding order; most loop climbs have one. `PRINT_SIDES=1` prints both sides of every climb (the table Domen checks after a threshold change).
- `npx vitest run src/routes/route.test.ts`: every loop in `ROUTES`: length 12–90 km, closes in position and elevation, under 16 %, climbs match their sections (±6 %), 5 distinct start points, reversible, never folds or crosses itself, roads above water, every loop in exactly one landscape.
- Real roads: `npx vitest run src/routes/real` (see `real/CLAUDE.md`).
- `npx vitest run src/routes/roundCorners.test.ts`: the arc fillet on a square, an acute kink and hairpins; Steepbank's Alder Halt corner over 6 m; no corner under 3.5 m on any real road outside a hairpin or a summit loop's join (a few seconds).

## Traps
- Real roads are rounded (`roundCorners.ts`), so a real road's line is not the track file's line: up to 8 m off at a kink. World-coordinate data (side roads, roundabouts, OSM objects; real-town houses are placed by distance and side, so they follow the road) stands by the mapped line; anything that must meet the ridden road reads the `Route`, not the track file. On an arc the samples sit closer than 2 m apart (down to about 1.4 m) while `s` still counts 2 m.
- `getRoute` caches by `def.id` forever. Two defs with the same id get the first one's `Route`. Tests that tweak a def must change its id or build `new Route(def)`.
- `route.test.ts` builds every loop, so it is slow. Run it once you're done, not on every edit.
- Changing a shared helper in `sections.ts` or the closing logic in `route.ts` moves every loop; the preview stills in `public/route-previews/` then no longer match. There is no script that renders them (`renderRoutePreview` in `src/world/routePreview.ts` has no caller): on the dev server, import that module in the browser console and save what it returns for each route. Landscape tile covers (`cielo`, `calobra`, `vosges`, `canyon`, `highland`) are `TILE_STILL_WIDTH` (1280×720), the other loops `LOOP_STILL_WIDTH` (640×360). Override `devicePixelRatio` to 2 first so edges are smoothed. `green-hills.jpg` (960×540) is a separate picture that this does not reproduce.
