# src/world: the 3D world

Everything drawn in a ride or behind the menus. Three.js, low-poly, vertex colours. Keep it that way: the look is cheap on CPU and GPU on purpose. Per-frame cost rules: `docs/PERFORMANCE.md`.

## What lives here
- `world.ts`: owns the scene, camera modes and `World.update()` (the per-frame entry). `dispose()` / `disposeObject()` free GPU memory but keep `SHARED_MATERIALS`.
- `graphics.ts`: renderer, `QUALITY` presets (low/medium/high/ultra, incl. terrain distances), post-processing, dynamic resolution while riding, the auto quality step-down below the chosen preset (shadow map 2048 → bloom off, only while riding, never above the preset), and `lite` (bloom out of the chain behind a covering menu panel). Reversed depth buffer where `EXT_clip_control` exists (logarithmic depth otherwise); under reversed depth the sun's shadow bias is positive. No ambient occlusion pass (removed for speed). It also owns the sun's shadow map size (`setQuality(settings, sun)`). One `Graphics` is reused across worlds.
- `terrainField.ts`: the height field (generated, or real DEM grids on real roads), road cut/bank, lakes, pads, clearings, `ROAD_HALF_WIDTH`.
- `road.ts`: the asphalt, lines, gravel shoulders and earth edge, in 4 m segments. Skips the way back down a real road (`route.retraceOf`; never draw the same stretch twice) and trims shoulders only against road that is drawn. `roadPatch` cuts a rectangle along the road's own triangles: paint anything on the asphalt with it (painted names do), not with a flat quad at the centre-line height, and give its material `ON_ROAD_DEPTH`, or the road's polygon offset draws over it at a distance. The inner edge is drawn in where a bend would fold the road (`asphaltReach`).
- `terrain.ts` (`TerrainManager`), `terrainChunk.ts` (`ChunkBuilder`), `terrainWorker.ts`: tiles built in 2–3 workers with LOD and trees; buffers are transferred back. Near detailed chunks draw props per model (`byModel`) with `castShadow` off, and cast shadows through `ShadowCaster` sub-cells (128 m, sharing the matrices) that only the sun's shadow frustum sees. Tree models by distance (`ChunkSpec.models`): LOD0 chunks (`'swap'`) draw detailed trees per 256 m quadrant within `propNearDistance` of the rider and the simple ones past it (`propState` / `setPropDetail`, 30 m hysteresis); LOD1 chunks draw simple trees; LOD2 and far chunks draw 4–8-triangle `distant` trees. Tree shadows always use the simple model. Rocks, cliffs and scree keep their models.
- `skyLight.ts`: `setSkyLight` projects the sky (atmosphere's `skyRadiance`) onto 9 spherical-harmonic coefficients; `skyLit(material, envIntensity)` adds them to a `MeshLambertMaterial`. Ground, trees, rocks, clouds and the matte / rough / foliage / ground / marks material kinds are Lambert with it; glossy kinds stay `MeshStandardMaterial` with the env map.
  - Prop types (worker → `propGeomsFor` slot): 0 conifer, 1 broadleaf, 2 boulder, 3 scrub (`mugo`), 4 cliff face (`PROP_CLIFF`), 5 scree patch (`PROP_SCREE`). 2/4/5 draw with `rockMaterial` (no wind sway, grey tints × `ROCK_TINT`) but are ordinary `byModel` entries, so they share the sub-cell shadows and the frozen matrices. Cliffs and scree exist only on real roads with land cover and only as Blender models (no fallback). Placement rules: `docs/REAL_ROADS.md` → "Land cover at runtime".
  - Ground colour (`ChunkBuilder.faceColor`, world coordinates: the chunk's own positions are local, add `x0`/`z0`): land cover where there is one, otherwise the generated rules. Above the trees `alpineCover` turns turf into rock/scree patches by height, steepness, aspect (north faces bare ~180 m lower) and curvature (ridges bare, hollows keep turf); `snowCover` lowers the line on north faces and in hollows. Aspect, curvature and the 64 m slope come from a 32 m lattice per chunk (`prepareShape`). Generated ground away from the road judges rock on the 64 m slope, so 8 m bumps on a wooded 30° slope stay green.
  - Per-road hints from `climbs.json`: `scenery.rockTone` (ground rock colours via `paletteFor`, prop tint) and `scenery.trees` (model names for slots 0/1). Source them in the climb's `sceneryNote`. Generated worlds take `scenery.trees` from `src/routes/flora.ts`.
- `materials.ts`: `MatKind` (matte, rough, gloss, satin, paint, carpaint, metal, chrome, glass, glow, rubber, cloth, foliage, ground, marks), `material(kind)` cache, `Part` / `Model` (geometry + surface + optional tint slot).
- `geometry.ts`: builders (`paint`, `colored`, `merge`, `loft`, `sweep`, `tube`, `placement`...) and detail levels: `Detail` 0/1/2, `atDetail()`, `q(close, mid)`.
- `batch.ts`: `prepare()` (merge a model per surface), `StaticBatch` (bake static things into one mesh per surface per map cell, cull by cell), `InstancedModel` (many copies, per-instance matrix + tint, `commit()` uploads only used slots).
- `props.ts`: `Props` = a `StaticBatch(240)` + tree clearings + animated updaters (only within `UPDATE_RANGE` 1500 m); shared prop models.
- `scenery.ts`, `site.ts`, `settlement.ts`, `buildings.ts`: roadside, towns and the `Site` placement helper (`at`, `ground`, `free`, `occupy`, `solid`). Real towns (`TownSpan.real`, from `routes/real/towns/`) put a house at each mapped one; under `REAL_VILLAGE` street-front houses they are houses and yards only (`buildRealVillage`). Generated towns keep the full street.
- `climbs.ts`, `fences.ts`, `spectators.ts`: climb furniture, hairpin fences, crowds.
- `riders.ts`, `riderBody.ts`, `bikes.ts`, `riderPick.ts`: instanced riders with three detail levels; mouse picking without raycasts.
  - `riderTorso.ts`: the torso's centre line and section tables (the jersey is lofted from them), and `torsoField`, the same torso as a distance field so the shorts and sleeves can blend into it.
  - `riderArms.ts`: sleeves and bare arms, static with the body. Each sleeve is the jersey's torso and a tapered upper arm blended and meshed by `isosurface.ts` (deltoid and armpit fillet; the part inside the jersey is dropped), cut at the hem with the cuff band split off for the accent colour. Each bare arm is one sweep from inside the sleeve round the elbow to the fingertips, flattening into the hand. `riderArms.test.ts` checks the hem, the cuff, no gap at the jersey, the mirror and the joints.
  - `riderHips.ts`: shorts and thighs to the knee as one skinned piece (no skeleton). Waist, seat and thighs are blended distance fields meshed by `isosurface.ts` (left half, cut at the centre line and the hem, mirrored). Each vertex has a hip weight; the vertex shader turns it about its hip joint by that share of the thigh's turn, which `riders.ts` sets per rider (`HipPose`) from the same knee solve the shins use. The shadow pass bends the same way (`customDepthMaterial`). `riderHips.test.ts` holds the seat still on the saddle, the hem moving with the thigh, the waist inside the jersey and the stretch over a whole pedal stroke.
  - `riderHead.ts`: the head in its own frame (origin in the cranium, +x to the face), placed by `riderBody.ts` with `HEAD` and `HEAD_TILT`. The skin is a loft of horizontal sections (two half superellipses each); above the brow they are one egg, `CRANIUM`, and the helmet's inner surface is that egg grown by `PAD`, so the shell fits the hair by construction. Nose, brow, eye sockets, cheekbones, lips and chin are reliefs on the sections (`relief`). Hair is a shell over the skin down to a hairline by angle. Straps, the cradle and the glasses' arms are laid on the skin through `headPoint`/`headNormal` (and `jawUnderside` under the chin). The helmet is a four-sided patch (brow edge, back edge, the two sides over the ears) on angles round the cranium; vents are whole grid cells, sunk to a dark floor with walls. Close up: 40 columns, ears, vents, straps, cradle, glasses frame and arms. Mid: the three big vent pairs only. Far: shell, lens band, skin. Surfaces: shell `satin` with the helmet tint, liner/hair/straps `matte`, frame `gloss`, lens `glass`.
- Landmarks: `alpineHotel.ts`, `modernHotel.ts`, `alpineRestaurant.ts`, `ventouxAntenna.ts`, `island.ts`, `mappedPlaces.ts` (OSM lakes, car parks), `landmarks.ts` (OSM-mapped Russian Chapel, mountain huts, wayside shrines and crosses on the real roads; Blender models).
- Movers: `traffic.ts`, `cars.ts`, `convoy.ts`, `motorcycle.ts`, `motorhome.ts`, `tractor.ts`, `boats.ts`, `birds.ts`. `perf.ts` = the `?perf` overlay.

## Rules
- Per frame (`World.update` and everything it calls): no allocations. Reuse module-level scratch objects (`_v`, `_m`, `tmpPose`), no `new THREE.*`, no array literals, no closures, no string keys.
- Static things: bake into a `StaticBatch` / `Props.place()`, or set `matrixAutoUpdate = false` and call `updateMatrix()` once.
- Share materials: use `material(kind)`. A material you cache yourself at module level must go through `keepShared()`, or `World.dispose` destroys it and the next world recompiles it.
- Colour lives in vertex colours; per-instance colour goes in a `tint` slot (geometry white where tinted), not in a new material.
- Low poly: use `q(close, mid)` for segment counts so detail levels 1 and 2 come out cheaper.
- Animated props register `props.onUpdate(f, at)` with a position so they sleep out of range.
- Hairpins: the ground must stay a slope (no wall, fin or hole). Rules in `docs/REAL_ROADS.md` → "Hairpins and the ground mesh".

## Add a model
1. Build a `Model` (list of `Part`s) from `geometry.ts` helpers; one `MatKind` per part, `tint` for recolourable parts.
2. `prepare()` it once and cache the `Prepared` at module level (see `ventouxAntenna.ts` `built`).
3. Many moving copies: `InstancedModel`, set matrices, `count`, then `commit()` each frame. Static copies: `props.place(prepared, placement(...), tints)`.
4. Add a scene to `src/dev/preview.ts` and look at it.

## Add a landmark
1. Write `placeX(site)` that finds its climb by id (`site.route.climbs.find(...)`) and returns on every other route.
2. Pick a side with `site.ground`, place with `site.props.place`, then reserve space: `site.occupy` (no buildings/trees), `site.solid` (collision box), `site.props.clearing` (no trees).
3. A flat terrace needs a pad: `field.setPads(...)` (see `alpineHotel.ts`).
4. Call it from `buildScenery` in `scenery.ts`.

A real landmark that OpenStreetMap maps (hut, chapel, shrine) goes through `landmarks.ts` instead, no new placer:
1. Make the model in `scripts/blender/landmarks.py` (rules in `scripts/blender/CLAUDE.md`) and add its name to `PROP_MODELS.landmarks` and its size to `LANDMARK_MODELS`.
2. Teach `classify()` in `scripts/real-track/landmarks.mjs` the OSM tags (and the road in `TRACKS`), run it with `--fetch` once, then without; it writes `src/routes/real/landmarks.json` with the OSM id as the source.
3. `placeMappedLandmarks` (called from `buildScenery` after the hand-placed buildings) seats it at the mapped point: outline angle and size from OSM, front/door toward the road, moved straight away from the road only to clear the verge (`MAX_SHIFT`), skipped where `site.free` says something is built, terrace pad cut at most `MAX_CUT` deep. `src/world/landmarks.test.ts` checks source, distance and clearance per road.
4. Landmarks need the prop models (`preloadPropAssets`): rides and `?scene=road` have them, the home page and route previews do not, and simply show no landmarks.

## Dev preview
`npm run dev:local`, then `/preview.html?scene=<name>`: riders, cars, buildings, farm, spectators, fences, hotel, modern, restaurant, waterfront. Riders: `&brand=<id>` one bike, `&lod=1|2` far models, `&crank=<rad>` or `preview.crank(a)` in the console holds the pedals (`preview.crank()` pedals again), `preview.cam(x, y, z, lx, ly, lz)` places the camera. `?scene=world&route=<id>&q=ultra&time=noon&cam=chase&riders=6` loads a whole world. `&still` pauses.

## Tests
- `npx vitest run src/world/terrainField.test.ts` (road sits on terrain, lakes, tree seating, hairpin banks per real road, and with the real height grids: no step 40-60 m out, no teeth on Ventoux's summit; slow-ish)
- `npx vitest run src/world/terrainCover.test.ts src/routes/real/sceneryHints.test.ts` (land cover: colours, props by class, cliffs face downhill and keep off the road, scree only on scree, dwarf pine above the treeline, hints valid and sourced; pins roads without cover)
- `npx vitest run src/world/landmarks.test.ts src/world/propAssets.test.ts` (mapped landmarks: sources, placement, model budgets; ~2 min)
- `npx vitest run src/world/realTowns.test.ts` (real towns: extent, building count no bigger than OSM, before/after table; slow, ~3 min)
- `npx vitest run src/world/road.test.ts` (every real road: one layer of asphalt, no gaps, descent on the drawn road, turnarounds, shoulders, names on top; a few seconds)
- `npx vitest run src/world/climbs.test.ts src/world/fences.test.ts src/world/traffic.test.ts src/world/convoy.test.ts src/world/riderPick.test.ts`
- `npx vitest run src/world/riderHips.test.ts src/world/riderArms.test.ts` (rider shorts, thighs and arms: mesh, weights, jersey cover, stretch through the stroke, sleeve hem and no gap at the shoulder; a second or two)
- `npx vitest run src/world/riderHead.test.ts` (head: triangle budgets, outward faces, no flipped shell face, helmet clears skull/hair/ears and sits close, lens off the face, glasses touch the nose and the head, straps on the skin with their tops under the shell; under a second)
- Rendering has no tests: look at it in the preview, and check `/play?perf` (fps, draw calls, triangles) for perf work.

## Quality and shadows (perf)
- The chosen preset is the ceiling. While riding, once dynamic resolution is at its floor and frames stay over 1.2 display frames for 3 s (20 ms at 60 Hz, 10 ms at 120 Hz; the frame interval is learned from the fastest frames), `Graphics` drops the 4096² shadow map to 2048², then bloom; after 10 s keeping up it brings them back in reverse, before resolution. A step up that falls back within 8 s blocks the next try for 2 minutes. `?perf` shows the level on the `quality` line.
- Menus behind a big glass panel (career, settings, plans, analytics on a laptop) draw at 10 fps with `graphics.lite` (bloom out). App decides it from the panel size (`updateMenuCover`); no panel is opaque, so it never stops drawing.
- Shadows: a new kind of static prop that casts shadows should get bounds no bigger than ~128 m (or go through `ShadowCaster`), or the shadow pass draws all of it wherever the shadow camera is. Set the sun's shadow map size through `Graphics.setQuality`, not on the light.
- Dev preview: `&adaptive` turns on dynamic resolution and the step-down as in a ride; `&perf` adds the overlay.

## Traps
- `ShadowCaster` draws only when the frustum is the one in `terrain.shadowView` (World sets it to `sun.shadow.getFrustum()`). A new world or a replaced sun must set it again, or near props lose their shadows.
- The main thread and every worker build their own `TerrainField` from the same `FieldInput`. `World` creates the main field first, `buildScenery` then sets clearings and pads on it (`setClearings`, `setPads`) and copies them into `input` before `TerrainManager` starts the workers. Anything new that changes heights must reach both, or trees and buildings sit on a different ground than the one drawn.
- `StaticBatch` stores positions cell-local (float precision far from the origin) and files a model by its matrix translation. For world-space geometry use `Props.addWorld()`, which recentres it first.
- `models.ts` and `geometry.ts` both export `colored()`; the `models.ts` one has its own `merge` that does not skip empty parts.
- `InstancedModel` defaults to `frustumCulled = false`; call `finalize()` for static instances so they cull.
- The rider's shorts and thighs are posed in the vertex shader (`riderHips.ts`). Anything that draws them with another material (an outline, a depth or normal pass, `scene.overrideMaterial`) must add the same bend, or it sees both thighs at mid stroke.
- The shorts' waist runs a few centimetres up under the jersey, and the sleeves' fillets start inside it. Change the jersey's hem (`JERSEY_HEM`), widths, rings or side counts (`riderTorso.ts`), and run `riderHips.test.ts` and `riderArms.test.ts`: they check both stay covered at every detail level.
- `isosurface` keeps each vertex in its own grid cell and picks each quad's diagonal by the surface normal; a blend narrower than about 1.5 cells still folds into slivers, which are dropped and leave pinholes. Keep fillets (`K_*`) wider than that at the coarse levels (see `kShoulder` in `riderArms.ts`).
- The helmet is fitted to `CRANIUM` in `riderHead.ts`, and the face table joins it at the brow. Change the skull, `PAD`, the rim heights (`RIM_Y`), the face sections above the ears, or move straps or glasses, and run `riderHead.test.ts`: it checks the shell clears the hair and ears at every detail level and the straps and glasses sit on the skin.
