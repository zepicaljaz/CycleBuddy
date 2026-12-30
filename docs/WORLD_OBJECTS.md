# World objects: fields, vineyards, hayracks, power lines, wind turbines, ski lifts, railways, desert rocks, road signs

The Blender models made in December 2026 (`scripts/blender/`) placed in the worlds. The point
(Domen, 2026-12-16): the objects make worlds **differ from each other**. No world has everything;
the rare things (wind turbines, a railway) are in a few worlds only.

## Which world gets what

- **Generated worlds and landscape loops:** the table `COUNTRYSIDE` in
  `src/routes/countryside.ts`, one line per world id (visible loops and retired Career ones).
  A world not in the table gets none of these objects (road signs still go on every road).
  `src/world/countryside.test.ts` checks the table covers every visible world and the rare
  things stay rare (wind turbines in under 30 % of the worlds, hayracks in under a quarter,
  railways in under 40 %, desert rocks in desert worlds only).
- **Real climbs (1:1 tracks) and real routes:** only what OpenStreetMap maps beside the real road,
  never the table. `scripts/real-track/objects.mjs` fetches it once per road
  (`data/osm/objects-<id>.json`) and writes `src/routes/real/objects/<id>.json`; the game loads
  it with the track (`routes/real/objects.ts`) and `world/realObjects.ts` places it. **If OSM
  does not map it, it is not there.** A road with no objects file gets nothing.
- Generated climbs with a real profile (not 1:1) are not real places: they get road signs only.

Everything is placed in `buildScenery` (`world/scenery.ts`) after the towns, farms and
landmarks, so it fits round them (`Site.free` / `occupy`). The ground is levelled under a
railway (`TerrainField.setSideRoads`, same as the side roads).

- **The real-road replacements of generated loops (2026-12-18)** (Alpe du Geant, Giant of Provence, Dolomite Crown, Pebble Shore, Polder Lanes, Cypress Ridges, Headland Run, Almond Coast, Spruce Rim, Timber Ramps, Flanders Lanes, Gritstone Circuit, Wall Lanes) are landscape loops, so they are in the table: each has the line of the loop it replaces (same crops, vines, hayracks, pylons, turbines, railway), one exception: Alpe du Geant 0.3 fields (little flat land). Every new loop with a loop in the table needs its line, else `countryside.test.ts` fails.

## Fields (`world/fields.ts`)

- On flat stretches only: road grade under 3 %, ground within a few metres of level across the
  field. Groups of two or three fields side by side, sometimes a second rank behind.
- **A steep verge does not cost the field** on real routes with `scenery.fieldBands`: the parcel starts behind the bank (`levelBand`) instead of being refused whole.
- Never in towns, on a climb's bends, by a junction, above the farmland's upper limit.
- **Never on a slope** (Domen, 2026-12-18: a wheat field climbed a bank on Pebble Shore and its edge was a cliff). The old rule looked at 25 points per field on the generated height (and, in the test, without the real height grids), so a bank between two points went unseen. Now every cell is judged on the drawn ground (the mesh the rider sees): the fall over 12 m (`SLOPE_SPAN`) may not pass 20 % (`FIELD_SLOPE.max`). Within 70 m of the road one steep cell refuses the whole field (dropped cells left steps in its edge); farther out the cell is left out, and a parcel that loses more than 12 % of its cells is not laid. Real roads' OSM parcels follow the same rule (Ghisallo and Galibier, on steep hillsides, have no field now). `fieldSlope.test.ts` lays the fields of all 119 worlds and real roads on the real height grids and fails if any laid cell is steeper; `FIELD_SLOPE_OFF=1 FIELD_SLOPE_LOG=<file>` measures what a rule lets through. The same rule made the hillier worlds lose fields (3,836 to 2,331 over all worlds; Dolomite Crown 87 to 55, Alpe du Geant 27 to 13).
- A world's fields share one budget, `FIELD_AREA_BUDGET` (60 ha of 2.5 m cells): flat worlds like
  Lowlands and Flanders fill it, so fields past it are left out (on real roads the parcels nearest
  the road come first). Field vertices sit on the drawn ground mesh (`meshY`, corners cached per
  field).
- Crops per world from the table (`crops`): wheat, maize, rapeseed, sunflower, ploughed land,
  meadow with hay bales. Crop clumps fill the band within 50 m (`BAND`) of the field's road side
  (Domen, 2026-12-16: at least 50 m of full crop as the rider passes): three a cell in the first
  6 m (`DENSE`), then 1.15 m apart all the way back (a clump is about 1.5 m across, so they
  overlap and no ground shows). The full model within 45 m of the rider, the simple one to 200 m
  (`TIER_RANGE`). Behind the band the crop is a carpet at the crop's height.
- No colour base (Domen, 2026-12-16). The carpet runs down to the ground at the field's edge
  (raised there it floated and the ground under it showed as a frame), the ground under the crop
  is the crop's own shade at the stalks' feet, not brown soil, and the carpet is one colour over
  the whole field (`CARPET_SHADE`), so from afar the band is not a strip of another colour. The
  shade at the edge is set per corner of the outline, so it follows the edge line.
- Edges: a field's cells are dropped one by one where something stands (checked per 10 m block,
  then per cell in a block that has something), and the cells at its edge are snapped onto the line
  they were cut by: the road's level line, a side road's edge, the field's own outline. What is
  left of steps is eased straight (`smoothStairs`: two corners turning opposite ways less than 6 m
  apart), and the front along the road is pulled onto the clear line where a cell was missing
  (never where something stands, never folding a corner). A row of clumps stands along the drawn
  edge all round (`EDGE_ROW`), so the crop ends on the edge line, not in the lattice's steps.
- `Fields.jogs` lists every step left in an edge within the band and 15 m behind it, `ragged`
  every front point left behind the clear line (where something stands). Checked on every
  generated world and real route (2026-12-16); `countryside.test.ts` holds it.
- One piece: a field cut in two by a river, a road or another object keeps only its largest piece
  (`keepLargest`), so no field lies on both banks of a river.
- The old coloured plots under the farms and mills are gone. A farm gets a ploughed field behind
  the yard, and 70 % of the time a crop field (`buildFarms`). The farm's tractor drives up and down
  the ploughed field (nose first along its path, tilted with the ground under its wheels) only
  where that field is even (`evenGround`: under 6 % and no bump); the parked one only on a level
  pad. No tractor on a hillside.
- Real roads: OSM `landuse=farmland` / `meadow` near the road (within 320 m), crop picked by
  country (`countryCrops` in `realObjects.ts`).

## Vineyards (`world/vineyards.ts`)

- Vineyards come as estates: a farmhouse by the road with a gravel lane, and its parcels in a
  block behind it (ranks back from the road, files along it, 4 m tracks between), so it is clear
  which house a vineyard belongs to. All rows of an estate run the same way, down the slope at
  its middle.
- Sunny slopes (south, east, west; never north; 4-32 % at the estate's middle), below the
  farmland's upper limit. A parcel with a river or lake between it and the house, or water or a
  slope over 45 % inside it, is left out: no estate on both banks of a river.
- `bigVineyards` (both Vineyard Hills, `hills` and `vintner-hills`): estates of 2-3 ranks by 3-4
  files of 55-80 m parcels, 200-550 m apart. Other warm worlds: a small estate (1-2 by 1-2
  parcels) every 0.7-1.8 km of suitable slope.
- Real roads: OSM `landuse=vineyard`, e.g. Mont Ventoux from Bédoin (the vineyards at the foot).

## Hayracks (`world/hayracks.ts`)

- Alpine farmland worlds only, a few per 10 km (`hayracks` in the table), 14-70 m from the road
  on even ground, sometimes two side by side.
- Real roads: only where OSM maps `building=hayrack`, at the mapped spot, turned and sized to the
  outline (a long kozolec is several racks in a line). Krvavec and Mangart have one each.

## Power lines (`world/powerLines.ts`)

- In all but a few wild worlds (Cypress Island, Stone Serpent, Whitecrag Hill, Hollow Lake, the
  canyon deserts, Curlew Moor). One line for every so many km of road (`powerLineEvery`, Domen
  2026-12-17: pylons were still too rare): plains and valleys 6 km, hills and coasts 8 km, high
  mountains and deserts 12 km; at least `powerLines` (2-3) on short loops. So 2-11 lines a
  world. Each crosses the road roughly square to it away from towns and bends, 2-3.2 km each
  way, pylons 280-380 m apart. Cables hidden beyond 3 km. `powerLineCount` gives the number.
- Cables are one-pixel lines, so they fade with distance (`cableMaterial`): dark and solid within
  90 m, then lighter grey and fainter, nearly gone by 1.1 km.
- Real roads: OSM `power=line` on `power=tower` nodes, tower by tower (low lines on poles are
  left out). Pylon size from the `voltage` tag (`towerScale`).
- **The lowest wire keeps `CABLE_CLEAR` (7 m) times the tower's scale above the ground** all
  along every span (2026-12-19: wires went through the hill on Steepbank Valley at 14.3 km, 20 m
  under; Beech Plateau 106 m). `lowSpot` checks each span every 4 m, tower to tower, with a metre
  to spare. A generated line picks a shorter span (down to 40 %) or turns 0.15 rad, so the next
  tower stands on the rise. A mapped line gets a tower where the wire comes closest
  (`towerNear`: 40 m from either end, up to 8 m off the line, 14 m from the road). A mapped
  tower whose feet differ by more than 5 m (our terrain steeper than the real slope) moves up
  to 30 m to the flattest ground (`settle`). Where no tower can stand, the line breaks there: no
  wire on that span, and a tower with no wire either side is left out. `PowerLines.fixes` counts
  both; `PRINT_LINES=1 npx vitest run src/world/powerLines.test.ts` prints them per road
  (0-10 spans without wires on any road, 2026-12-19).

## Pole lines (`world/poleLines.ts`)

- Medium-voltage lines (20 kV) on single poles, pole by pole where OSM maps them (`power=minor_line`):
  wooden poles with a crossarm and three wires, a slim lattice mast where the map has a tower.
- Only the lines picked for a road (`POLE_LINES` in `objects.mjs`, written as `poleLines`). A road with
  picks gets none of the big lattice lines. So far Loze: the line over its first hairpins.
- Wires stay 5 m over the ground and 7 m over the road; a pole is made up to 1.5 times taller, then one
  is added in the span. Poles stand 5.6 m or more from the road's centre line.
- Test: `npx vitest run src/world/poleLines.test.ts`.

## Ski lifts (`world/skiLifts.ts`)

- Real roads only, where OSM maps them (`aerialway`): cable cars, gondolas, chairlifts and drag
  lifts (platter, T-bar, rope tow) within 2.2 km. Magic carpets, goods ropeways and zip lines
  are left out. Every road whose objects were fetched since has them; a road fetched before lifts existed gets them with
  `objects.mjs --lifts <id>`, which asks for the lifts only and leaves the rest of the road's objects as they are
  (`--fetch` asks for everything again).
- A tower on every mapped `aerialway=pylon`, a station at each end (drag lifts: a short tower),
  a station building under the rope where a line has a middle station.
- The ropes stay off the ground: the 25 m terrain is coarser than the real slope, so towers
  either side of a low span are made taller (chairs at most 1.8 times), then one is added.
  A tower mapped within 8 m of the road moves along its line; over the road the rope is at
  least 11 m up (6 m next to a station).
- Into a station the rope comes down gently: a mapped pylon within 5 m of the station's mouth belongs to
  the station and is not drawn, and the last towers are kept low (a tall one there was the first thing
  seen on the Loze's first ride).
- A station on a bank too steep for it moves up to 9 m along its line to ground that carries it
  (`onLevelGround`); the ropes enter at the height the building stands at.
- Two lifts whose ends are mapped on one point share one building, turned along both lines
  (`buildStations`).
- A station is often mapped as a plain building too, and the town put a house on it: nothing static
  is drawn inside a station's outline (`keepOffStations`). The town's layout does not change:
  reserving the ground instead moved houses all round the lap, as they share one random sequence.
- A gondola with cabins for 24 or more is a 3S (`tricable`): the cable car's tall towers and stations,
  with big cabins that circulate.
- `planLift` keeps the rope off the ground, not what hangs from it: on a slope rising from a station's
  mouth the cabins ran through the hillside. With `scenery.liftCuttings` (Sella Ronda only so far) such a
  station digs a level cutting, 8 to 50 m long, as short as clears the chairs or cabins, then a ramp back up
  (`cutStations`, a `TerrainField` pad: it only lowers). Never under the ridden road or a side road; there a
  narrower one is tried. A tower in the cutting keeps its top.
- A corridor is cut through any wood under the line.
- Chairs and drag hangers circulate, a cable car's two cabins shuttle and wait at the ends;
  drawn within 2.5 km, ropes within 3.5 km. A chair's width follows `aerialway:occupancy`.
- **Sella Ronda** (2026-12-26): 93 lifts, checked by name, seats and length against the lists of
  Alta Badia, Arabba, Val Gardena and Canazei on skiresort.info and the operators' news. Lezuo is
  the 2025 gondola and Campitello - Col Rodella the 2025 3S. Arabba's DMC Europa I and II are not
  there: closed on 19 April 2026 (funiviearabba.it), the replacement not built. When it opens and
  OSM has it, run `objects.mjs --lifts sella-ronda`. All lifts run, also the winter ones.
- Test: `npx vitest run src/world/skiLifts.test.ts src/world/sellaRondaLifts.test.ts`.

## Wind turbines (`world/windTurbines.ts`)

- Fourteen worlds (the open ridges, plateaus and windy plains: Apennine Spine, Jura Crest,
  Lowlands, Levante, Eagle Sierra, Shepherd Road, Eifel, Curlew Moor, Heron Estuary, Flanders,
  Limburg, Normandy, Peatland Plateau, Drystone Plateau; and Jura in Career). One group for
  about every 15 km of road (`WIND_FARM_EVERY`, Domen 2026-12-17: still too rare), each on its
  own stretch of the loop: 7-23 turbines a world.
- A group stands on a rise 160-520 m from the road, where the rider sees it (on far hills they
  were barely visible), turbines 260-340 m apart in a row square to the wind (bending up to
  0.5 rad to follow the crest), none further than 750 m from the road. Of the six best rises
  the one that fits the longest row wins: on the single best one the row often stopped after
  one turbine. All face the same wind. Rotors turn (`WIND_TURBINE_SPIN`) within 6 km.
- Real roads: OSM `generator:source=wind`, only where OSM shows a big turbine (output from
  500 kW, 50 m tall or a 30 m rotor) or a group (two more within 1.5 km). A lone generator with
  no size is often a small one on a hut or farm, and the model is a big one, so it is left out
  (near Vršič, Krvavec and Sóller). Only Vaals has them: the wind parks by Aachen.

## Railway and trains (`world/railway.ts`)

- About fifteen worlds with long flat valleys (`railway: true`). One line a world, on the
  valley floor beside the road (45-135 m off it), mostly in view for 2-6 km of the ride.
- How a generated line is found: a stretch where the road is level for at least ~500 m and the
  ground beside it is about the road's height; the line runs parallel, eased so no curve is
  under 190 m radius, then leaves the road on both sides until it is far away (over 1.5 km) or
  goes into a hill.
- Profile: the valley floor beside the road, followed outward at no more than 3 %. Where the
  ground rises faster the line is in a cutting, and at the end of the line a tunnel portal (a
  line never tunnels under a small hump: it is in a cutting or the place is refused). Where the
  ground falls away it is on an embankment, past 5 m on a bridge. Never across the sea or a lake
  (a short river bridge only), and refused if it is mostly bridge.
- The ground is levelled under the track (3.2 m each side, eased over 16 m), so nothing
  overlaps; houses and trees are kept off it.
- Trains: one at a time, only while the rider is within 1 km of the line: first after 40-190 s,
  then every 140-360 s. 4-7 cars, 80-120 km/h, running past the rider and on; hidden inside a
  tunnel. Not too often.
- Real roads: OSM `railway=rail`, `narrow_gauge`, `light_rail` (no sidings, not disused or
  abandoned) within 3 km: e.g. the line along the
  Maurienne at La Chambre (Madeleine), the Stelvio's foot at Prato. Track only where mapped.
  Ways split in OSM are joined end to end when they continue the same way (`joinLines`; the two
  tracks of a double line are not joined into a loop).
- A real line's height (`realPath`): from the sample nearest the road outward, the ground eased at
  no more than 2.5 % and 120 m radius (`anchoredProfile`), never the mean of the ground's ups and
  downs (that put Sóller's line in the sky). An OSM bridge stays a bridge only over water or with
  4 m of air under it, an OSM tunnel a tunnel only under 8 m of rock; elsewhere the ground is
  levelled to the track, so it never dips under the grass and out again. The line ends where it
  would hang more than 45 m in the air. A line left mostly as tunnel portals, or whose ends stop
  in the open near the road, is left out. Sóller: the Palma-Sóller railway is real, but its line
  mostly runs in tunnels the height grid cannot hold, so it is not drawn.
- **Level crossings** (Domen, 2026-12-16: level crossings only, no rail bridges over the road).
  Where a real line crosses the ridden road (`crossingsOf`: it changes sides there) its profile is
  pinned to the road's height, rail tops flush with the asphalt, easing away at no more than 3 %
  (`pinProfile`); a line that cannot join two crossings at that grade is left out. Where the road
  itself is a bridge the line runs on under it, no crossing. Where OSM maps the line in a tunnel
  under the road (Girona's high-speed line, three levels down) the whole tunnel stays one and the
  road gets no crossing, gate or sign. The track runs on right up to the road
  on every side: its pieces go on under the road, every vertex over the asphalt pushed under the
  road's top (`UNDER_TOP`), and on the asphalt the crossing's own rails and grooves are drawn on
  the road (Domen, 2026-12-16: sleepers all the way to the road, nothing of them above it). In a
  town the pavement stops at the track on each side where the bed actually meets it (at an angle
  that is metres from the road's middle; `Railways.roadGaps` → `buildSettlements`). The ground
  under the bed is levelled right up to the asphalt's edge and kept at the bed's own height there
  (the record's fade is negative: `TerrainField.underSideRoad` does not lift it to the road's
  verge as it does a side road's), so no bank comes up over the ballast and no hedge grows on the
  track. Checked at every crossing on every route (Els Àngels is the only one with any). One set of barriers for the tracks that cross together (a double line): on
  each side, for the traffic coming in, a half barrier (red and white arm), a St Andrew's cross
  and a lamp box, placed back until clear of every track. The arms come down when a train's front
  is 420 m off and go up once its tail is past. A level-crossing sign (gate in a red triangle; the
  round RXR sign in the US) 150 m before the first of crossings close together.
- Dev: in the world preview, `preview.world.scene.getObjectByName('railway').userData.railways.soon()`
  sends the next train as soon as you are near the line.

## Desert rocks (`world/desertRocks.ts`)

- Desert worlds only (Dunes, Ember Fields, Gypsum Gulches, Red Mesa, Scarlet Escarpment,
  Sunflat Basin, Glenmass, Canyon, Badlands).
- Every rock takes the ground's colour at its feet (a shade darker), so it does not stand out.
- Big formations 60-580 m from the road, small stones and rubble from the verge out. Seated so
  they never hang over a drop.
- `roadArch` (Gypsum Gulches, Red Mesa, Scarlet Escarpment, Canyon): one sandstone arch over the
  road on a straight, legs on ground about the road's height, never on a climb's start or end,
  in a town or near a tunnel or bridge. Tinted like the other rocks.

## Road signs (`world/routeSigns.ts`)

On every road, by the road rules, on the right (the left in the UK), facing the traffic they
are for. Style by country: European (km/h), British (mph, the national speed limit sign),
American (yellow diamonds, black-on-white speed limits). Retraced real roads (up and back down
the same road) get signs for the way up only.

- **Speed limits.** Real roads: from OSM `maxspeed` along the road (a sign where it changes, both
  directions). Elsewhere by towns: entering a town the urban limit (50 km/h, 30 mph, 25 mph),
  leaving it the rural one; the same for the other direction.
- **Bends**, measured on the line (`findBends`: a bend is where the road turns faster than 60° in
  40 m; its turn is the line's whole turn over it). **Double bend** (first right or first left)
  120 m before a series of two or more hairpins (130° or more) or a real S, two bends the
  opposite way each of 55° or more, the second within 150 m. **Bend right / left** before a sharp
  bend (75° or more) on its own, outside towns. Nothing before gentle curves.
- **Steep hill** (with the %) at the foot of a climb of 7 % or more, **falling rocks** where a
  cliff rises over the road (at most every 2.5 km).
- **Give way or stop** where a side road meets the ridden road, facing the traffic coming out of
  it: stop where a driver there sees little of the road (`shortView`: a bend within 80 m, or a
  crest), give way elsewhere (Vienna Convention). Generated spurs here; real side roads in
  `sideRoads.ts` with `JunctionSigns.stop` / `giveWay`.
- **Distance boards** 70 m past each town: the next one or two towns along the route and how far,
  only names the route already has (white with a black rim in Europe, green in the US with miles).
  `distanceRow` lays out each row: a row that does not fit shrinks name and distance to one
  letter size, or breaks a long name over two lines at the space or hyphen nearest the middle
  where that keeps it bigger (2026-12-19: "Pinefold" ran under "10 km"). Every town name of every
  road is checked in `routeSigns.test.ts`, letters at least 12 cm.
  Two posts, 1.2 times life size.
- The faces are painted on one canvas atlas, posts merged per 600 m cell, drawn within 1.5 km.
  Signs are drawn 1.45 times life size (`GROW`) so they can be read from the saddle; their backs
  are dark galvanised grey, never a blank white board.
- The old blank white boards at generated junctions are gone; the give-way here replaces them.

## Tests

- `npx vitest run src/world/countryside.test.ts` (table, rarity, a few generated worlds built as
  in a ride: railway, turbines, rocks, fields, hayracks, signs beside the road; real roads only
  get what OSM maps; about 15 s)
- `npx vitest run src/world/trainMotion.test.ts`
