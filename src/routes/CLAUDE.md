# src/routes: roads

A route is a closed loop. It is either **generated** (a list of sections: length, grades,
style) or **real** (a traced OpenStreetMap line with the published profile, see
`real/CLAUDE.md`). `Route` samples either one every 2 m (`ROUTE_DS`) and is what the
physics, AI, world and HUD read.

## What lives here
- `types.ts`: `RouteDef`, `SectionDef`, `SectionStyle` (straight, winding, hairpins, traced), `ClimbDef`, `TrackDef`, `DemGrid`, scenery, towns and `RoadWork` (tunnel, gallery, bridge, toll booth).
- `route.ts`: `Route` (turtle path or `trackPath`, grades, loop closing, climbs, reverse travel), `getRoute` (cached by id), `routeStarts`, `riddenClimbs`, `excerptRoute`. Structures: `Route.works`, per sample `work` / `workDepth` / `workIndex` (null on a road without tunnels, galleries or bridges; the way down is marked like the way up), `coveredAt(s)`, `nearWork(route, i, reach)`.
- `corners.ts`: corner braking. `cornerTable(route)` (cached per `Route` in a `WeakMap`): per sample and direction, the fastest a rider may go for the bends ahead. `RideSim.brakeForBends` applies it to every rider each step. Rules and numbers: `docs/AI_DESCENDING.md` → D.
- `retrace.ts`: on a real road the way down is laid onto the way up (`layOntoRoad`, `Route.retraceOf`), so it is one road to draw. Rules in `docs/REAL_ROADS.md` → "One road up and down".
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
- `npx vitest run src/routes/route.test.ts`: every loop in `ROUTES`: length 12–90 km, closes in position and elevation, under 16 %, climbs match their sections (±6 %), 5 distinct start points, reversible, never folds or crosses itself, roads above water, every loop in exactly one landscape.
- Real roads: `npx vitest run src/routes/real` (see `real/CLAUDE.md`).

## Traps
- `getRoute` caches by `def.id` forever. Two defs with the same id get the first one's `Route`. Tests that tweak a def must change its id or build `new Route(def)`.
- `route.test.ts` builds every loop, so it is slow. Run it once you're done, not on every edit.
- Changing a shared helper in `sections.ts` or the closing logic in `route.ts` moves every loop; the preview stills in `public/route-previews/` then no longer match. There is no script that renders them (`renderRoutePreview` in `src/world/routePreview.ts` has no caller): on the dev server, import that module in the browser console and save what it returns for each route. Landscape tile covers (`cielo`, `calobra`, `vosges`, `canyon`, `highland`) are `TILE_STILL_WIDTH` (1280×720), the other loops `LOOP_STILL_WIDTH` (640×360). Override `devicePixelRatio` to 2 first so edges are smoothed. `green-hills.jpg` (960×540) is a separate picture that this does not reproduce.
