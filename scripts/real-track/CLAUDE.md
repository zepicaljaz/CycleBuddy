# scripts/real-track: the real-road builder

Offline Node scripts that turn an OpenStreetMap road + a published climb profile + open
elevation data into a 1:1 road for the game. The game only reads the output, so a real road
costs no more to ride than a generated one. Full method, per-road choices and the hairpin
ground rules: `docs/REAL_ROADS.md`.

## What lives here
- `build.mjs`: the builder. `CONFIGS` holds one entry per road (`vrsic`, `alpe`, `stelvio`, `angliru`, `tourmalet`, `ventoux`, `galibier`, `giau`, `krvavec`, `gavia`, `madeleine`, `trecime`, `mangart`).
- `landmarks.mjs`: OSM landmarks next to the road (roads in its `TRACKS` list; Russian Chapel, huts within 180 m, wayside shrines/crosses within 30 m) → `src/routes/real/landmarks.json` in each road's frame. `--fetch` asks Overpass again (maps.mail.ru mirror first); otherwise it reuses `data/osm/landmarks-<id>.json`. Re-run after a road's track is rebuilt (the frame comes from the track's `origin`).
- `buildings.mjs`: OSM buildings around each named town → `src/routes/real/towns/<id>.json` (real street extent, building count, house positions along the road). `--fetch` asks Overpass again (cache `data/osm/buildings-<id>.json`); road ids limit it. Re-run without `--fetch` after a track is rebuilt; with `--fetch` after a town is added or renamed in `CONFIGS`. Rules: `docs/REAL_ROADS.md` → "Towns: as big as the real ones".
- `build-loop.mjs` + `loops.mjs`: real loops (closed laps on real roads, for the Free ride landscapes). `loops.mjs` holds one config per loop (via points from the start, landscape, made-up names, real place names for the test, town spots). The line comes from BRouter (cached in `data/osm/loop-<id>.json`, delete it to route again; dead ends and slip-road circles at junctions are cut), the road height from the DEM (Gaussian, total-variation denoising, Gaussian; bridges carried straight; capped under 15.5 %), lakes from Overpass (cached in `data/osm/loop-<id>-lakes.json`), climbs are found on the profile (named in config order; the build stops if the count differs or the ride starts on a climb), or placed by hand when every config climb has `km: [from, to]` (snapped to the foot and the top within 80 m). It stops on any unpaved or path stretch (paved tracks and cycle roads are fine); `profile: 'car-eco'` in a config keeps the router off cycle paths and farm tracks. Out: `src/routes/real/loops/<id>.json` + `src/assets/terrain/<id>.bin`. Then `npm run loop-index`, a 400×225 still in `public/route-previews/<id>.jpg` (from `/preview.html?scene=road&id=<id>`), and `npx vitest run src/routes/real/loops.test.ts`. Method: `docs/REAL_ROADS.md` → "Real loops".
- `works.mjs`: tunnels, avalanche galleries, bridges (tags on the road's own ways in the files listed in its `ROADS`) and toll booths (`barrier=toll_booth` within 20 m, `--fetch` asks Overpass, cache `data/osm/works-tolls.json`) → `src/routes/real/works/<id>.json`, metres along the track's points on the way up. `GALLERIES` (OSM tunnels that sources call galleries) and `BRIDGE_FACTS` (published bridge height and arch span) are overrides with sources; `EXTRA` adds structures OSM does not map, each with a `note` (the Mangart top-parking barrier). Re-run after a track is rebuilt. Rules: `docs/REAL_ROADS.md` → "Tunnels, galleries, bridges and toll booths"; a road with a tunnel or gallery also follows "Adding a tunnel or gallery" there (tests to extend, what to check in the preview).
- Real routes (list A, own Free ride category): `routes.mjs` (one config each: via points, `lidar` source, climbs with published profiles, `descents`, towns, `surfaceOk`), built by `build-loop.mjs` into `src/routes/real/routes/<id>.json`. `roadheight.mjs`: the national terrain models for the road height (`ROAD_HEIGHT_SOURCES`, `roadHeights`; point services cached in `data/osm/loop-<id>-<source>.json`, tiles in `data/dem-cache/<source>/`). `sea.mjs`: the sea from the OSM coastline. `check-loop.mjs <id>`: turn-by-turn check of a built route or loop. After a build: `works.mjs <id>`, `buildings.mjs <id>`, `sideroads.mjs <id>`, `check-loop.mjs <id>`, `npm run route-index`, and a 400×225 still in `public/route-previews/<id>.jpg` (`tests/conventions.test.js`). Method: `docs/REAL_ROADS.md` → "Real routes (list A)".
  - Config options added 2026-12-10: `region` (shown under the name), `roadside` (barrier runs: `km: [a, b]` or `climb`, `kind` metal/wood/stone, `side`, `valley`, `note` with the source), `roundBends` (spline coarse OSM bends, A6), `woodedHomes` (houses under forest keep the forest cover), per-town `reach` (how far from the road `buildings.mjs` takes houses).
  - `works.mjs`: `NOT_TUNNELS` (OSM tunnels that are really a rail bridge over the road) and `UNDERPASSES` (short passages under a ski slope: low, no hill over them).
- `sideroads.mjs <id>`: the OSM roads within reach of a built route (`--fetch` asks Overpass, cache `data/osm/sideroads-<id>.json`) → `src/routes/real/sideroads/<id>.json`, look only. Width from the way's `width` or `lanes` tags, else its class; bridges up to `SHORT_BRIDGE` (25 m) kept; a way that comes in to the route keeps its own path to the road's edge (`APPROACH`, 40 m). Re-run after a rebuild (no `--fetch` needed: the cache has tags and geometry). Roundabouts (`junction=roundabout|circular` ways joined into closed rings) go out as `rings` [{x, z, r, w}] and their ways are no longer roads; roads coming in stop at the ring's edge (`j` bits 4/8). One-way roads carry `o` (1 along the points, -1 against; from `oneway`), so a mouth where traffic leaves gets no give-way. Before writing, `tidy` drops pieces beside the ridden road, merges dual carriageways into one road (`mergePairs`), drops roads on hillsides (`onSteepSlope`, reads the route's terrain grid: a third of the length on ground over 15 %, or steep across, or zigzagging), slips to a ridden roundabout, carries loose ends near the ridden road on to it (`reachRoad`) and drops stubs and small groups, printing counts per route; its constants (`BESIDE_*`, `PAIR_*`, `RING_PAIR_*`, `REACH_*`, `STUB`, `LONE`, `STEEP*`, `SWITCHBACK*`, `HILL*`, `SLIP`) are explained in `docs/REAL_ROADS.md` → "Tidying the side roads". Rules: `docs/REAL_ROADS.md` → "Side roads (look only)" and "Junctions".
- `route-meta.mjs <id>`: writes region, country, towns, `roadside` and scenery from `routes.mjs` into a built route without routing it again (for changes that do not move the line).
- `dem.mjs`: Terrain Tiles (Terrarium PNG) download, a small PNG decoder, and a bilinear lat/lon sampler.

## Inputs and outputs
- In: `data/osm/<road>.json` (Overpass, `out geom tags`; also `*-places.json` for lakes and parking, `*-landcover.json` for meadows and woods), the climb in `data/real-climbs.research.json` (profile in `source_segments`, `sources`), elevation tiles from `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/` cached in `data/dem-cache/` (gitignored).
- Out: `src/routes/real/tracks/<id>.json` and `src/assets/terrain/<id>.bin`. Format in `src/routes/real/CLAUDE.md`.

## Rebuild a road
1. `node scripts/real-track/build.mjs <key>` (key from `CONFIGS`, e.g. `vrsic`). The first run downloads tiles; later runs use the cache.
2. Read the printed checks: climb length on OSM vs published (aim within ~2 %), road start and summit elevation, DEM error along the climb, balloon closure error at top and bottom, hairpins found vs published.
3. `LENGTH_ONLY=1 node scripts/real-track/build.mjs <key>` prints only the climb length, for quick tuning of `from`/`to`/`climbStart`.
4. Run `npx vitest run src/routes/real/track.test.ts src/routes/real/data.test.ts`.
5. `npm run track-index` if the road's length or climbing changed (`trackIndex.test.ts` says so).
6. Commit the track JSON, `.bin` and `trackIndex.json` together. Never hand-edit the track or `.bin`.

## Add a new road
1. The climb must exist in `data/real-climbs.research.json` and in `src/routes/real/climbs.json` (same id), with published sources.
2. Fetch the OSM ways into `data/osm/<name>.json`.
3. Add a config: `id`/`climbId`, `osm`, `from`/`to` points, `climbStartWay` (way name) or `climbStart` (coordinate), `summit` (a `mountain_pass` node), elevations, `hairpins` 'up' or 'down', `towns` (metres from the valley end), optional `leadIn`, `places`, `cover`, `minRadius`, `anchors`, `lotMaxDistance`, `loopBack` (a real one-way loop at the top instead of the balloon; see `docs/REAL_ROADS.md`), `skipWays` (way ids the path search must not use, e.g. a one-way loop's return leg that `loopBack` rides).
4. Build, check, then add a `describe` for it in `src/routes/real/track.test.ts`.
5. Add the road and its OSM files to `ROADS` in `works.mjs` and run it (tunnels, bridges, toll booths).
6. `npm run track-index` (regenerates `src/routes/real/trackIndex.json`; `trackIndex.test.ts` fails without it). The game finds the road by its file name; tracks load on demand.
7. Add the road to `ATTRIBUTION.md` and a section to `docs/REAL_ROADS.md`.

## Rules
- Road elevation comes from the published profile, never from the terrain tiles (exception: `build-loop.mjs`, decided 2026-12-09, see `docs/REAL_ROADS.md` → Real loops) (30 m data is off by ~13–16 m along hairpin roads and makes fake ramps). Terrain data is only for the mountains and the valley run-in.
- Every data source gets a credit in `ATTRIBUTION.md`. Track files are ODbL-derived; the credit line in `track.source` is built by `creditLine()`.
- Hairpins: the ground must stay a slope (no wall, fin or hole). See `docs/REAL_ROADS.md` → "Hairpins and the ground mesh".
- Don't commit `data/dem-cache/`; `tests/conventions.test.js` fails on it.

Land cover: see docs/REAL_ROADS.md → Land cover (added Nov 2026)

## Traps
- `vic-10m` (Vicmap, A10) needs the `lerc` package (not a dependency yet; ask Domen). The Environment Agency WCS (`ea-uk`, A7) rate-limits hard (429): wait and run again.
- With `lidar`, `demRoad` in `build-loop.mjs` is the road's own ground; the grid pull uses `demTile` (the 30 m tiles under the road). Mixing them up leaves the ground 20-30 m off the road.
- `cover.mjs` writes into the route JSON: a rebuild without cover drops it (`NO_COVER=1` only while tuning).
- `minRadius` defaults to 7 m (bends tighter than that are widened). Some roads set `0` to keep bends as mapped; changing it changes the length and hairpin count.
- `from` and `to` must be exact way end nodes in the OSM file; the path search joins ways only at shared end points (`no road between from and to` otherwise).
- OSM land cover tagged `source=CORINE` is skipped on purpose; only polygons within 400 m of the road are kept.
- Heights are written as unsigned decimetres: below 0 m clamps to 0.
- The script is heavy (1 m resampling, large grids). Run one road at a time.
