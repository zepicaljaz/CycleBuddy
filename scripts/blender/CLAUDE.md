# scripts/blender: low-poly tree and rock models

Python scripts that build the game's region-specific trees and rocks in Blender and
export one small GLB per model to `src/assets/models/`. The game loads them on ride
start (`src/world/propAssets.ts`) and falls back to the code-built props in
`src/world/models.ts` when a model is missing. Same low-poly, flat-shaded look as the
rest of the world: crisp facets, one colour per face, no textures.

## Run

Blender 5.3 CLI, headless, from the repo root. No Blender MCP, no paid or AI 3D generation.

```
blender -b --factory-startup --python scripts/blender/trees.py -- [--preview DIR] [name ...]
blender -b --factory-startup --python scripts/blender/rocks.py -- [--preview DIR] [name ...]
blender -b --factory-startup --python scripts/blender/landmarks.py -- [--preview DIR] [name ...]
blender -b --factory-startup --python scripts/blender/desert_rocks.py -- [--preview DIR] [name ...]
blender -b --factory-startup --python scripts/blender/vineyard.py -- [--preview DIR] [name ...]
blender -b --factory-startup --python scripts/blender/crops.py -- [--preview DIR] [name ...]
blender -b --factory-startup --python scripts/blender/hayrack.py -- [--preview DIR]
blender -b --factory-startup --python scripts/blender/pylon.py -- [--preview DIR]
blender -b --factory-startup --python scripts/blender/railway.py -- [--preview DIR]
blender -b --factory-startup --python scripts/blender/turbine.py -- [--preview DIR]
blender -b --factory-startup --python scripts/blender/skilift.py -- [--preview DIR]
```

- No names = every model in that script. Each run prints triangles, KB and size per model.
- `--preview DIR` renders Workbench sheets (vertex colours, white background):
  `trees.png`, `trees_far.png`, `trees_small.png` (about the size a tree is at 30 m),
  `rocks_boulders.png`, `rocks_scree.png`, `rocks_cliffs.png`. Look at them before
  committing a change.
- Output is deterministic: every model has a fixed seed, so rebuilding unchanged code
  gives the same files. Commit the GLBs with the script change.
- Then `npx vitest run src/world/propAssets.test.ts`.

## Files

| File | What |
|---|---|
| `common.py` | `Model` (verts + faces with one linear colour per face), primitives (`frustum`, `star_cone`, `blob`, `lathe`, `hull`), `xform`, GLB export, preview sheets |
| `trees.py` | One function per species, `far=True` gives the far version |
| `rocks.py` | Boulders (sliced-box convex hulls), scree patches, cliff faces |
| `desert_rocks.py` | Desert sandstone formations from stacked `slab`s (hulls of `rocks.sliced_box`) and the road arch's span (`bent_rock`, a lofted lumpy tube). Far versions are collected while the near one is built (`build()`). `--preview` renders only: `road_arch_saddle.png`, `_near.png`, `_3q.png`, `_front.png` (the road arch over a road), `desert_lineup.png`, `desert_road.png`, `desert_close.png`, `desert_near_far.png`. Prints the road arch's clearance |
| `vineyard.py` | Vineyard bays (post, wires, vine, grapes) and the row-end post. `--preview` renders only (nothing exported): `vine_3q.png`, `vine_side.png` (one bay), `vine_row.png`, `vine_far.png` (five rows of six bays on a slope) |
| `crops.py` | Field crop clumps (wheat, maize, rapeseed, sunflower) and the hay bale. `--preview` renders only (nothing exported): `crops_wheat.png`, `crops_wheat_side.png` (a filled wheat field), `crops_kinds.png` (every kind, ploughed included), `fields_road.png` (fields of mixed sizes from the saddle), `fields_high.png` (from above). The preview also holds the field layout the game should follow (`crop_field`, `sheet`, `furrows`, `meadow`) |
| `hayrack.py` | Double hayrack (kozolec), near and far. `--preview` renders only: `hayrack_3q.png` (near and far side by side), `hayrack_side.png` (gable end), `hayrack_field.png` (two in a meadow from the road), `hayrack_small.png` (both at ~80 m) |
| `pylon.py` | Lattice power pylon at three detail levels (`DETAIL`: full, medium, light) plus far; exports medium as `power_pylon` and far. `--preview` renders only: `pylon_compare.png` / `_small.png` (the three side by side, big and at ~150 m), `pylon_3q.png`, `pylon_side.png`, `pylon_line.png` / `pylon_far.png` (three pylons with sagging cables) |
| `railway.py` | Locomotive and coach bodies (livery painted on convex cells: `painted_side`, `hull_body`), their bogies on their own, and a 12 m track piece cut every 2 m. `--preview` renders only: `rail_loco.png`, `rail_coach.png`, `rail_side.png`, `rail_track.png`, `rail_train.png`, and a train going into a 190 m curve with the game's placing rules (`Arc`): `rail_curve.png`, `rail_curve_top.png`, `rail_curve_in.png` |
| `turbine.py` | Wind turbine tower and its separate rotor, near and far. `--preview` renders only: `turbine_3q.png`, `turbine_side.png`, `turbine_far.png` (near and far), `turbine_farm.png` (three on a ridge from the road) and `_spin_NN.png` frames of the rotor turning at the game's speed (a third of a turn, which loops); Blender's Python has no PIL, so join them into a GIF with the system `python3` and Pillow |
| `landmarks.py` | Russian Chapel, two mountain huts, wayside shrine and cross: boxes, gable/hip prisms, lathed onion domes. Preview `landmarks.png` (front) and `landmarks_turned.png` (back, from above) |
| `skilift.py` | Ski lifts, near and far: chairlift tower (476 triangles), four-seat chair (128) and station (440); cable car tower (204), cabin (292) and station (344); drag lift tower (128) and platter hanger (48). The line runs along X; chairs, cabin and hanger have their origin on the rope. Rope heights and gauges are repeated in `src/world/skiLifts.ts`. `--preview` renders only: `skilift_near.png`, `skilift_far.png` |

## Models

| Name | Tris (near / far) | Size at scale 1 | What it is |
|---|---|---|---|
| `spruce_a` | 202 / 72 | 10.5 m, 5.1 m wide | Norway spruce, eight dense dark drooping tiers, branch tips to the ground |
| `spruce_b` | 170 / 72 | 11.6 m, 3.4 m wide | Narrow high-altitude spruce, green from 0.65 m |
| `larch` | 150 / 72 | 10.4 m, 4.2 m wide | Soft yellow-green cone from 1.2 m: overlapping drooping tiers, no trunk between them |
| `mugo` | 160 / 60 | 1.9 m tall, 3.5 m wide | Dwarf mountain pine mound (scrub) |
| `scots_pine` | 140 / 68 | 10.9 m | Orange upper trunk, one irregular flat-topped crown of touching clumps over the upper third |
| `aleppo_pine` | 131 / 34 | 8.8 m, 8.4 m wide | Mediterranean umbrella pine; the limbs and crown sit on the leaning trunk's top (they floated 0.5 m off it before 2026-12-18) |
| `cypress` | 106 / 30 | 11.2 m, 2 m wide | Italian columnar cypress |
| `beech` | 168 / 68 | 11.6 m | Grey trunk, fresh-green crown from ~3 m, widest low down |
| `holm_oak` | 113 / 50 | 7.3 m, 6.8 m wide | Dense round dark-olive crown; the trunk runs up inside it (it ended below the crown, which floated, before 2026-12-18) |
| `boulder_a`..`e` | 32-46 | 1.4-3.1 m | Angular limestone / granite: block, slab, shard, split, chunky |
| `scree_patch_a`, `_b` | 144 | 5.5-6 m across, 0.4 m tall | 12 small flat stones as one mesh |
| `cliff_face_a`, `_b`, `_c` | 84 / 112 / 72 | 14x10, 18x14, 11x8 m | Rock face with ledges (green tops), ribs, ragged top |
| `vine_a`, `vine_b` | 292 / 102 | 2.4 m bay, 0.8 m deep, 2 m tall | One bay of a vineyard row: post at -X, two wires to +X, twisted trunk, two cordon arms on the 0.85 m wire, 7 touching leaf clumps (4 low, 3 on the 1.55 m wire), 4 grape bunches. Far: 2 long clumps along the row |
| `vine_post` | 10 | 1.95 m | Row-end post at the last bay's +X end (no far version) |
| `crop_wheat` | 298 / 98 | 1.3 m across, 1.2 m | Five tufts of 2-3 stalks, segmented golden ears (two square rings turned 45 degrees), two bent leaves |
| `crop_maize` | 260 / 90 | 2.1 m across, 2.4 m | Five plants, wide arching leaves, pale tassel, a cob |
| `crop_rapeseed` | 216 / 80 | 1.7 m across, 1.4 m | Three low flat dark-green mounds, six yellow flower heads on stems |
| `crop_sunflower` | 174 / 60 | 1.2 m across, 2.1 m | Three plants, leaves, heads facing -Y (three.js +Z) |
| `hay_bale` | 32 | 1.5 m across, 1.2 m long | Round bale lying along X (no far version) |

| `ruska_kapelica` | 429 | 9.5 x 6.3 m, 13.5 m to the cross | Russian Chapel on Vršič: dark log walls on a stone plinth, steep grey shingle roof, octagonal drum + big onion dome, porch tower + small dome; door end at +X |
| `mountain_hut_a` | 242 | 11.8 x 9.8 m, 10.4 m | Small hut: stone ground floor, board upper floor, steep gable, front balcony (+Z), green shutters |
| `mountain_hut_b` | 430 | 18.4 x 14.7 m, 13.2 m | Big dom/refuge: two stone storeys, board top floor, hipped roof, front terrace, lean-to at -X |
| `wayside_shrine` | 68 | 1.9 x 2 m, 4.2 m | Whitewashed kapelica, blue niche facing +Z, gable toward the road |
| `wayside_cross` | 58 | 1.7 x 0.9 m, 4.2 m | Wooden crucifix with a little roof, on a stone foot |
| `desert_road_arch` | 612 / 200 | 29.5 x 8 m, 15 m | Road arch: one bent rock heavy over a fat leg of four big boulders (-X), thin over a crooked column of five (+X); road along Y, 13 m clear, >= 7.5 m headroom |
| `desert_arch` | 292 / 132 | 13.3 x 3.8 m, 8.5 m | Roadside arch: stacked legs, a span of five chunks |
| `desert_hoodoo` | 222 / 84 | 5.8 m, 7.2 m | Uneven stack under a wide flat cap, skirt of blocks |
| `desert_spire` | 208 / 60 | 5.5 m, 9.8 m | Three tapered stacked chunks, leaning blocks at the foot |
| `desert_pillar` | 162 | 5.4 m, 6.4 m | Stout stack of shifted blocks |
| `desert_mushroom` | 88 | 5.7 m, 5.1 m | Narrow stem under a broad table cap |
| `desert_window` | 184 | 6.6 m, 4.9 m | Two block pillars and a lintel |
| `desert_rubble` | 310 / 72 | 8.3 m, 3.5 m | Heap of fallen blocks round a broken stump |
| `desert_stones` | 140 | 5 m patch, 0.7 m | Nine small stones as one mesh |

## Desert rocks

- After Domen's reference sheet (2026-12-15): layered orange sandstone, every formation
  stacked from blocks. Strata colour by height (`STRATA`, 1.3 m bands), lighter tops.
- The road arch is the one Domen shaped: "too organized" (a neat ring of blocks) became
  one big bent rock across two legs that differ, and "bigger on one side and thinner on
  the other so it won't look so mirrored": heavy over the fat leg, thin over the column,
  crown off-centre. The road runs along Y (three.js Z); `propAssets.test.ts` checks no
  rock within 6.5 m of the centre line below 7.5 m.
- Far versions come from the same blocks (each block's 8 sliced corners, blocks under
  1.9 m dropped, rubble 1.5 m; the span with half its rings and a four-point section),
  so the layout matches the near model exactly. Formations under 200 triangles have none.
- Budgets: families `desert_rock` (60-400), `desert_stones` (30-200), `desert_road_arch`
  (300-1,000); 64 KB files and bases down to -0.65 m like the landmarks.

## Vineyards

- A row is bays along X every 2.4 m (`vine_a` / `vine_b` alternating) and one `vine_post`
  at its +X end; rows about 2.5 m apart. Leaf clumps of a bay reach its posts, so a row
  reads as one line of leaves; far versions keep that with two long clumps along X (no
  random spin on them, or they stand across the row like small trees).
- Leaves are touching clumps, like the trees (Domen, 2026-12-15: preferred over a
  single lofted hedge, which looked like a sausage). Nothing floats above the top wire.
- Budget as trees (family `vine` in `propAssets.test.ts`, 10-300 triangles); posts go
  0.1 m into the ground.

## Crops and fields

- A clump is about 1.5 m square; fields tile it about 0.93 m apart (clumps overlap), turned
  by quarter turns (sunflowers never: every head faces the same way, as in a real field).
- Near the rider a field is filled with clumps edge to edge and nothing else. A flat or
  jagged crop surface inside a field read as a box (Domen, 2026-12-15), so the carpet
  (`sheet`: a peak in every 0.8 m cell, outer edge at half height) is for far fields only,
  with one row of clumps round it.
- Cost: a filled field is about 345 triangles per square metre (a 46 x 30 m field is
  ~0.5 M). In the game fill only a band along the road side (10-15 m) and put the carpet
  behind it, where the band hides its edge from the saddle; carpet only further out.
- Ploughed land is low ridges (`furrows`), a meadow is green with `hay_bale`s: no clumps.
- Budget: family `crop` (100-300 triangles, far at most half) and `bale` in
  `propAssets.test.ts`.
| `hayrack` | 766 / 230 | 8.9 x 4 m, 6.5 m | Double hayrack (kozolec): two rows of four posts on stone footings, three bays along X, seven rungs a row sticking out past the ends, knee braces, open gable trusses, five staggered shingle courses; hay bundles folded over the rungs, mostly on the front (+Z). Far: no footings, braces or trusses, four rungs a row, one roof plate a slope, three bundles |

## Farm buildings

- Hayrack approved by Domen from the preview on 2026-12-15 ("Looks right, export"),
  modelled on his reference picture. One or two per farm, so a building's budget:
  family `hayrack` in `propAssets.test.ts` (300-900 triangles, 64 KB), footings 0.25 m
  below z = 0 like the landmarks.
- Cost: hay about 240 triangles (ten folded bundles, convex hulls of 14 points each),
  rungs and braces about 160, roof about 110. A lighter or hay-free variant would drop
  bundles and the truss rafters first.
- Long axis X, front (hay side) -Y = three.js +Z, origin at the ground centre.
  Static: never under the wind-sway material. Not placed in any world yet.
| `power_pylon` | 872 / 384 | 7.5 x 10.5 m, 33.4 m | Galvanised lattice pylon, double circuit: four legs on concrete footings, five panels of zigzag bracing, three crossarms a side (middle longest), two-disc brown insulator strings, pointed peak with the earth wire. Far: four panels, three bars an arm, rod insulators |

## Pylons

- Every lattice bar is a 3-sided open prism (6 triangles), so the lattice is the cost.
  Domen chose the medium level (2026-12-15: "I can't afford the game to lag because of
  electricity pylon"); full (1,804) stays in the script for comparison only.
- Line along Blender X, crossarms along Y, origin between the legs, legs and footings
  0.3 m below z = 0 (bedded into a slope). Cables are not part of the model: the cable
  points (insulator bottoms, apex) come from `pylon()`; real spans are 250-400 m.
- In the game: one batch per line, far model past a few hundred metres, simple shadows.
  Budget: family `pylon` in `propAssets.test.ts` (300-1,000 triangles, 64 KB).

| `train_loco` | 522 / 152 | 19.8 m over buffers, 3.2 m wide, 5.2 m to the raised pantograph | Electric locomotive body: red, dark skirt, long white band with diagonal kicks, raked split windscreen, two pantographs (one raised) |
| `train_coach` | 390 / 118 | 24.8 m, 3.1 m, 3.6 m | Passenger coach body: red with the white diagonal band, six windows a side, gangway ends |
| `train_bogie_loco`, `_coach` | 134 / 28 | 3.2 x 2.3 m | Two axles, four wheels, side frames; origin at the pivot on the rail tops |
| `rail_track` | 360 / 108 | 12 x 4.8 m, rail tops 0.59 m | Embankment, ballast, 18 sleepers, two rails; ends open so pieces join |

## Railway

- After Domen's reference pictures (2026-12-15): a red/white electric locomotive, a red
  coach with a white diagonal band, ballasted track on an earth embankment. Generic
  livery, no real operator's branding.
- **Bodies and bogies are separate models** so the train turns like a real one: each
  bogie follows the rails, the body hangs between the two pivots (loco +-5.3 m, coach
  +-8.4 m from the middle). Body origin on the rail tops, long axis X (front +X), its
  lowest point the underframe at 0.55 m. If a length or pivot changes, change
  `TRAIN_CARS` in `src/world/trainMotion.ts` (a test compares them).
- **Track bends**: rails and bed are cut every 2 m (`TRACK_SEG`) so the game can move
  each vertex onto a curve (`bendTrackPiece`). Rail tops at 0.59 m (`RAIL_TOP`), gauge
  1.435 m. Sleepers sit in the gravel; the far version has none.
- Far versions: bodies keep the shape and the main livery bands, no handrails, grilles,
  buffers or pantographs; bogies are six-sided wheel faces and plain frames.
- Budgets (families `train_body`, `train_bogie`, `rail_track` in `propAssets.test.ts`):
  bodies 200-800 triangles, bogies 60-250, track 150-500, files under 64 KB.
| `wind_turbine` | 166 / 24 | 6.3 x 9.9 m, 46 m | 40 m ten-sided white tower in three sections on a concrete ring, door at the foot, faceted nacelle (longer behind the tower) with two masts. Far: six sides, box nacelle |
| `wind_turbine_rotor` | 180 / 84 | 38 m across | Blunt spinner and three twisted 22 m blades, widest near the root, grey tips. Origin at the hub, turns about Blender Y (three.js Z) |

## Wind turbines

- Two models so the game can turn the rotor every frame like the windmill sails in
  `src/world/farms.ts`: put `wind_turbine_rotor` at `WIND_TURBINE_HUB` (`propAssets.ts`,
  three.js (0, 42.2, 4.3); Blender `HUB` in `turbine.py`) and rotate it about its Z axis
  at `WIND_TURBINE_SPIN` (1 rad/s, about 10 rpm). If the tower or hub moves, change both.
- Domen's decisions (2026-12-15): "make sure it is slowly rotating"; after the first
  preview (60 m tower, 32 m blades) "they look kinda thin", so the turbine is two-thirds
  that size with the tower, nacelle and hub kept as wide and the blades wider. The lowest
  blade tip is 20 m off the ground.
- Budget: families `turbine` (100-400 triangles) and `turbine_rotor` (80-300) in
  `propAssets.test.ts`; the tower base goes 0.3 m below y = 0, the rotor test checks the
  hub is at the origin. Rotor faces Blender -Y = three.js +Z.

## Landmarks

- One copy each per road, so the budget is richer than for props: chapel <= 1,500
  triangles, huts <= 800, wayside pieces <= 200, files under 64 KB (checked by
  `propAssets.test.ts`, families `chapel`, `hut`, `wayside`).
- Walls go 0.6 m (wayside 0.4 m) below z = 0, so the game can seat a building on its
  lowest corner and the downhill side is bedded in. Everything else on z >= 0.
- Front (balcony, door, niche) faces Blender -Y = three.js +Z; the long axis is X. The
  chapel's door is at +X. `src/world/landmarks.ts` matches X to the OSM outline's long
  axis and turns the front (or door end) toward the road, and scales huts to the outline
  (0.75-1.5 per axis), so keep huts near their nominal 10 x 7.4 / 14 x 10 m walls. If a
  model's size changes, update `LANDMARK_MODELS` there (a test compares them).
- Colours: weathered wood 0x4b3727 / 0x6b4c32, grey shingle 0x6c6964, dark domes
  0x3b3734, stone 0x9a948a.

## Rules

- **Canopies reach low** (playtest, Nov 2026: "the crowns sit too high"). Spruce is green
  to the ground, larch from ~1.2 m, beech from ~3 m, Scots pine over the upper half. A
  long bare trunk reads as a lollipop from the saddle. The code-built fallbacks in
  `models.ts` (home page, previews) follow the same rule.
- **A crown is one mass** (playtest, Nov 2026: "some trees, what the hell is that"). Tiers
  overlap (each taller than the gap to the next) and droop; clumps touch. Flat whorls with
  trunk between them read as stacked umbrellas, separate clumps on bare limbs as clouds.

- **Budgets** (checked by `src/world/propAssets.test.ts`): trees 100-300 triangles and a
  `<name>_far` at most half of that (aim for 40 %); boulders, scree and cliffs 30-150;
  every file under 30 KB. About 100 bytes per triangle, so 300 triangles is the ceiling.
- **Naming**: lower snake case, `family_variant` (`boulder_c`, `cliff_face_b`), far
  versions `<name>_far`. The file name is the name the game asks for.
- **Axes and origin**: build in Blender Z up, metres, origin at the ground centre, base
  on z = 0. The exporter writes +Y up. Cliff fronts face Blender -Y = three.js +Z.
- **Colours**: write sRGB hex like `models.ts` and convert with `common.hex_rgb` (stored
  linear, which is what glTF COLOR_0 and three.js `Color(hex)` both use). Take greens and
  greys from the existing palettes (`models.ts`, `terrainChunk.ts` PALETTES) so new props
  sit with the ground. One colour per face; variation comes from a small per-face jitter
  (5-7 %) and lighting by normal (tops lighter, undersides darker), never from noise
  textures. Moor trees stay olive-dark (a bright crown reads as a different green than the
  moor grass).
- **Only POSITION, NORMAL, COLOR_0** in the GLB: no UVs, no materials, no textures.
  Blender's exporter only quantises through Draco or meshopt, which need a decoder in the
  game; at about 10 KB a model that is not worth it (meshopt took spruce_a from 16 to
  10 KB), so the files are plain.
- **Winding**: three.js culls back faces. `Model.add` warns about inward faces for parts
  that are convex around their centre; pass `check=False` only for parts that are not
  (drooping tiers, cliff grids). Previews render with backface culling on, so a hole shows.
- **Far versions** keep the silhouette and colour (what reads at a distance) and drop
  detail: fewer tiers, fewer segments, no limbs. Nothing may float: if limbs go, the
  trunk must reach the crown.

## In the game

- `src/world/propAssets.ts`: `preloadPropAssets()` loads every GLB once (GLTFLoader is a
  dynamic import, each GLB a separate hashed asset, nothing in the boot chunk) and never
  rejects; failures are logged once. `propAsset(name, far?)` returns the geometry
  (non-indexed `position`, `normal`, `color`, Float32, like `models.ts`) or null; with
  `far` it returns `<name>_far`, else the near one. `PROP_MODELS` lists names by family.
- Awaited in `src/game/app.ts` next to `loadRouteTerrain` before the ride's `World` is
  built. Worlds built without it (home page, route previews) use the code-built props.
- `src/world/terrain.ts` `propGeomsFor`: per biome, each prop slot (0 conifer,
  1 broadleaf, 2 rock) is a list of models; a prop picks one by its position. Near chunks
  use the near models, far chunks `_far`. A slot falls back to the code-built prop only
  when none of its models loaded.
  - alpine: spruce_a x2, spruce_b, larch / beech / boulders a-e
  - limestone: spruce_a, larch, scots_pine / beech / boulders
  - spruce: spruce_a x2, spruce_b / (same) / boulders
  - moor: code-built olive shrub / holm_oak / boulders
  - desert: unchanged (code-built shrub, cactus, warm rock)
  - every biome but desert also has slot 3 `mugo` (land-cover scrub, and forest above
    the treeline), slot 4 `cliff_face_a-c` and slot 5 `scree_patch_a/b` (land-cover
    cliffs and scree on real roads, no code-built fallback).
  - a road's `scenery.trees` hint (climbs.json) replaces slots 0/1 by name, e.g. Ventoux
    holm_oak/beech + larch/spruce_b, Sa Calobra aleppo_pine/holm_oak, Krvavec spruce/beech.
    `broadleaf: true` (Angliru) puts every tree in slot 1.
  - generated worlds set `scenery.trees` from `src/routes/flora.ts` (`FLORA`): Alps,
    larch Alps, Dolomites, Jura, Pyrenees, uplands, lowland, Provence mountain,
    Mediterranean (aleppo_pine + holm_oak), Mediterranean mountain, cypress coast
    (aleppo_pine, cypress + holm_oak). Each world only grows trees that belong together.
- Cliffs and scree (and boulders) draw with a plain `rockMaterial` in `terrain.ts`, not
  the wind-sway prop material (sway grows with height above 2 m and would bend a 14 m
  cliff). Cliffs face +Z and the worker turns each so +Z points downhill.
- `aleppo_pine` and `cypress` grow on the Mediterranean worlds (Riviera, Cypress Coast,
  Serra Marina, Mistral, Levante, Tuscany, Sicily, Catalonia, Andalusia, Corsica, Sierra
  Roja) and on Sa Calobra.
