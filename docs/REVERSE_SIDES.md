# Reverse sides

Riding a loop in reverse goes over every col from its other side. That other side is a climb of
its own, with its own length, gradient and gain, so it is a segment of its own: timed, with its
own best, banner and Analytics history. Decided by Domen on 2026-12-18.

## What a reverse side is

`Route.reverseClimbs` (`src/routes/route.ts`, `buildReverseSide`): one per climb that has one,
ridden against the lap (direction -1).

- **Found from the road the game already rides.** From the climb's summit, down the road beyond
  it to the lowest point before the road rises again by 8 m. Nothing is invented: these are the
  heights every rider already climbs and descends.
- **A valley floor ends it.** Once the road levels out (the next 3 km drop less than 15 m, under
  0.5 %), the lowest point is looked for only 3 km further. Monte Grigio (Dolomite Crown) drops
  6.5 km to a valley floor that then sinks 37 m over 23 km before the next rise: without this its
  side ran 30.6 km at 1.8 % and was dropped. A plateau that keeps falling 1 % (Col du Sud) stays
  part of the climb.
- **No flat run-in.** From the bottom, the side starts where the next 400 m rise by 2.5 % or more
  (the reverse-side counterpart of `ClimbDef.startFrac`).
- **Only a real climb.** At least 300 m long and 30 m of gain, over 3 % on average: the same bar
  as a road's own climbs (`loops.test.ts`, "the game times climbs over 3 %"). A gentler far side
  is road, not a segment.
- **The real top.** When the road keeps rising more than 5 m within 300 m past the summit, the
  side comes down from the high point further on: up to 1.5 km on, before the road drops 8 m off
  it, never into the next climb (Cap de Falaise: 29 m more in 600 m, then 200 m down; Salita del
  Gregge, Old La Honda). Such a side has its own summit arch. When the road still climbs on from
  there (it runs into the next climb, or onto a plateau), there is no top and no side.
- **Names and ids.** `<climb> – Reverse side`, id `<climb id>-reverse`. The climb keeps its own
  name and id, so every time saved before stays where it was.
- **Same road, same climb.** On a real climb whose way down is laid onto the way up
  (`Route.retraceOf`: Stelvio, Alpe d'Huez, Ventoux, Tourmalet...), riding backwards climbs the
  same tarmac. That side keeps the climb's id and name: one segment, either way round. It runs from
  where the way down passes the start line to where it passes the summit (or the summit itself, on
  a road with a ring at the top: Mangart, Tre Cime). Times are saved over the climb's own length.
- **Published climbs only on real climbs.** A real climb on a generated road (Mortirolo,
  Zoncolan, Izoard...) comes down an invented road. Timing that as the climb's other side would
  give a real climb invented gradients, so `RouteDef.publishedClimbsOnly` (real climbs and real
  stages) allows no reverse side except the same road.

Coordinates: `start` is the foot (the larger metre mark, unless the side crosses the start line),
`end` the summit, `reverse: true`, `sideOf` the climb's id. `climbAlong(c, s, lapLength)` gives
the metres ridden up either kind of climb, across the start line too.

## Where it shows

- **Free ride, Ride in reverse:** the session times the reverse sides (`climbTrackersBack`);
  turning around (R) drops an open timing and switches to the other direction's climbs. The climb
  banner, the top bar, the ride profile, the route card's profile and climb list, and the start
  points (Below / Top of) all use the reverse sides.
- **Where a reversed lap starts:** the start line is often partway up a reverse side (the far side
  of the col the lap ends on: Passo del Cielo, Sella Ronda and 16 more). Riding from there would
  join that climb partway up, so it could not be timed. The reversed lap starts instead just below
  that side's foot ("Below <climb> – Reverse side", 150 m before it, or half way back to the
  summit before it when that is closer). `clearStart` in `route.ts` does it, for every start point
  either way round. Everything about the reversed lap counts from that point (`lapOrigin`): the
  route card's and the loading screen's profiles, the ride's lap profile, the top bar's progress
  and "km to lap finish", the climb list on the route card, the start points' kilometres and the
  lap time estimate. So the profile begins below the first climb and no climb is drawn in two
  pieces at the chart's ends. A climb joined partway up (after turning around, say) is never timed: its clock
  starts only at its foot.
- **Hill climb:** reverse sides of 2.5 km or more are races of their own, run against the lap
  (`climb.end = start - length`; the start grid faces the race direction).
- **Career:** a reversed stage times the reverse sides inside it, never a descent. Its card and
  mountain primes keep finding rises with `risesOnCourse` (scoring unchanged) and name them after
  the reverse side where one exists.
- **Analytics:** each side is its own segment, sorted next to the climb by name.

- **Roadside:** a reverse side has its own furniture, on its riders' right and facing them
  (`buildClimbFurniture` in `src/world/climbs.ts`): kilometre stones (3 km and longer), numbered
  hairpin plates counting down to 1 at the top (`findHairpins` walks the side against the lap; a
  published hairpin count is for the normal side only), a summit sign past the top, and painted
  names on a big side. The signs carry the col's own name. A green start arch stands at its foot,
  "<COL> / Reverse side - climb start", facing its riders, moved up the side (at most 200 m)
  when another arch already stands there (`planArches` in `src/world/scenery.ts`). The summit arch
  is one per col and reads from both sides. A real climb's way back down already has the climb's
  own furniture and gets none twice.

## Times saved before

Reversed Career stages used to time the descents and save them under the climbs' own ids. Those
times stay in the saved data (rides do not record their direction, so they cannot be told apart
reliably). From now on a ride that set off against the lap has `RideSummary.reverse`.

## Checking the sides

`PRINT_SIDES=1 npx vitest run src/routes/reverseSides.test.ts` prints both sides of every climb.
Changing a threshold above moves the sides and their lengths; a time saved over an old length then
stops counting as a best (`sameClimbLength`). Run it, compare with the table below, and update it.

## Every climb, both sides

Length, gain, average and steepest 100 m. "same road": the way back up is the climb itself.
"—": no reverse side.

### Real loops (Free ride landscapes)

| Road | Climb | Normal side | Reverse side |
|---|---|---|---|
| Apennine Spine | Colle Alto | 10.3 km, 562 m, 5.5 %, max 12 % | 5.2 km, 321 m, 6.2 %, max 10 % |
| Apennine Spine | Passo del Corvo | 4.1 km, 315 m, 7.7 %, max 13 % | 5.3 km, 172 m, 3.3 %, max 10 % |
| Massif Plateau | Cote des Hetres | 2.0 km, 115 m, 5.8 %, max 6 % | 2.2 km, 116 m, 5.2 %, max 7 % |
| Massif Plateau | Pas du Renard | 3.5 km, 206 m, 5.9 %, max 6 % | 3.6 km, 213 m, 5.9 %, max 7 % |
| Massif Plateau | Col de la Clairiere | 2.6 km, 163 m, 6.3 %, max 7 % | 1.4 km, 161 m, 11.4 %, max 12 % |
| Massif Plateau | Cote du Hibou | 2.0 km, 102 m, 5.2 %, max 7 % | 1.9 km, 109 m, 5.6 %, max 11 % |
| Belltower Hills | Vine Ramp | 1.0 km, 49 m, 5.0 %, max 9 % | 1.0 km, 45 m, 4.4 %, max 11 % |
| Belltower Hills | Lower Ridge | 2.8 km, 99 m, 3.5 %, max 12 % | — |
| Belltower Hills | Belltower Ridge | 1.3 km, 105 m, 8.1 %, max 15 % | 3.5 km, 107 m, 3.1 %, max 14 % |
| Belltower Hills | Chapel Rise | 1.1 km, 55 m, 4.8 %, max 10 % | 3.7 km, 165 m, 4.4 %, max 15 % |
| Vosges Forest | Col de la Mousse | 4.0 km, 176 m, 4.4 %, max 5 % | 1.0 km, 46 m, 4.6 %, max 6 % |
| Vosges Forest | Cote de la Source | 1.5 km, 71 m, 4.8 %, max 6 % | 1.4 km, 49 m, 3.6 %, max 5 % |
| Vosges Forest | Col des Sangliers | 6.7 km, 452 m, 6.7 %, max 11 % | 6.9 km, 584 m, 8.5 %, max 12 % |
| Vosges Forest | Rampe des Myrtilles | 1.5 km, 77 m, 5.1 %, max 13 % | 2.4 km, 109 m, 4.5 %, max 6 % |
| Catalan Coast | Coll de l Aligot | 5.5 km, 271 m, 4.9 %, max 11 % | 4.9 km, 278 m, 5.7 %, max 7 % |
| Cellar Ridge | Press House Kick | 0.4 km, 41 m, 9.2 %, max 14 % | 1.5 km, 59 m, 4.0 %, max 10 % |
| Cellar Ridge | Vine Ridge | 3.7 km, 140 m, 3.8 %, max 13 % | 2.1 km, 99 m, 4.6 %, max 13 % |
| Cellar Ridge | Cellar Rise | 1.5 km, 69 m, 4.6 %, max 12 % | — |
| Oakwood Hills | Cote de la Scierie | 4.1 km, 255 m, 6.2 %, max 8 % | 3.6 km, 165 m, 4.5 %, max 10 % |
| Oakwood Hills | Col des Charbonniers | 7.2 km, 415 m, 5.8 %, max 12 % | 1.1 km, 61 m, 5.5 %, max 8 % |
| Oakwood Hills | Col du Chene | 2.7 km, 164 m, 6.1 %, max 12 % | 13.3 km, 501 m, 3.8 %, max 12 % |
| Cypress Coast | Salita dell'Eremo | 4.2 km, 355 m, 8.5 %, max 12 % | 6.5 km, 358 m, 5.5 %, max 7 % |
| Cypress Coast | Salita del Faro | 4.2 km, 257 m, 6.2 %, max 13 % | 4.6 km, 258 m, 5.6 %, max 7 % |
| Darkwater Shore | Shore Rise | 1.3 km, 77 m, 6.0 %, max 15 % | 4.7 km, 229 m, 4.9 %, max 15 % |
| Darkwater Shore | Ridge Road | 4.0 km, 225 m, 5.6 %, max 14 % | — |
| Andalusian Sierra | Puerto del Aguila | 3.6 km, 189 m, 5.2 %, max 6 % | 5.5 km, 219 m, 4.0 %, max 9 % |
| Andalusian Sierra | Puerto de las Cabras | 4.0 km, 218 m, 5.4 %, max 11 % | 3.1 km, 95 m, 3.1 %, max 4 % |
| Glen Massif | Cinder Rise | 2.0 km, 95 m, 4.7 %, max 6 % | 2.0 km, 96 m, 4.8 %, max 7 % |
| Glen Massif | Ash Step | 2.0 km, 96 m, 4.8 %, max 5 % | 1.8 km, 92 m, 5.1 %, max 8 % |
| Glen Massif | Clinker Hill | 2.1 km, 96 m, 4.6 %, max 6 % | 1.8 km, 97 m, 5.3 %, max 11 % |
| Glen Massif | Caldera Lip | 2.0 km, 96 m, 4.8 %, max 5 % | 1.9 km, 97 m, 5.2 %, max 7 % |
| Brittany Headlands | Cote du Granit | 4.0 km, 255 m, 6.4 %, max 13 % | 4.5 km, 255 m, 5.7 %, max 7 % |
| Brittany Headlands | Cote des Ajoncs | 4.0 km, 255 m, 6.4 %, max 13 % | 4.5 km, 258 m, 5.7 %, max 6 % |
| Haute Combe | Col du Plan | 5.2 km, 394 m, 7.6 %, max 10 % | 5.3 km, 397 m, 7.4 %, max 11 % |
| Sierra Roja | Coll del Ermita | 3.7 km, 207 m, 5.6 %, max 7 % | — |
| Sierra Roja | La Paret Seca | 2.2 km, 145 m, 6.7 %, max 14 % | 3.0 km, 167 m, 5.6 %, max 7 % |
| Sierra Roja | Coll dels Corbs | 4.4 km, 218 m, 4.9 %, max 6 % | 8.8 km, 380 m, 4.3 %, max 7 % |
| Galician Capes | Alto da Garza | 3.0 km, 205 m, 6.8 %, max 13 % | 3.8 km, 206 m, 5.5 %, max 7 % |
| Hollow Lake | Hollow Climb | 5.2 km, 241 m, 4.7 %, max 15 % | 0.7 km, 40 m, 5.7 %, max 14 % |
| Jura Crest | Cret du Jura | 9.4 km, 738 m, 7.9 %, max 12 % | 9.7 km, 740 m, 7.6 %, max 9 % |
| Lakewall Pass | Lakewall Pass | 8.2 km, 572 m, 7.0 %, max 15 % | 3.9 km, 153 m, 3.9 %, max 14 % |
| Lakewall Pass | Lake Shelf | 2.2 km, 115 m, 5.2 %, max 14 % | 6.5 km, 331 m, 5.1 %, max 15 % |
| Lakewall Pass | Saddle Rise | 2.6 km, 88 m, 3.4 %, max 11 % | — |
| Larch Valley | Larchensattel | 10.1 km, 533 m, 5.3 %, max 11 % | 6.8 km, 320 m, 4.7 %, max 6 % |
| Mistral Valley | Col des Abeilles | 4.0 km, 282 m, 7.0 %, max 11 % | 1.0 km, 36 m, 3.5 %, max 6 % |
| Mistral Valley | Cote du Vieux Moulin | 2.0 km, 145 m, 7.1 %, max 8 % | 3.3 km, 119 m, 3.6 %, max 6 % |
| Lombardy Lakes | Madonna del Lago | 4.9 km, 443 m, 9.0 %, max 13 % | 6.3 km, 444 m, 7.1 %, max 9 % |
| Lombardy Lakes | Passo di Rovere | 5.0 km, 444 m, 8.8 %, max 13 % | 7.7 km, 445 m, 5.8 %, max 9 % |
| Passo del Cielo | Passo del Cielo | 26.4 km, 1997 m, 7.6 %, max 12 % | 22.1 km, 2002 m, 9.0 %, max 13 % |
| Peatland Plateau | Moor Road | 2.0 km, 123 m, 6.2 %, max 15 % | — |
| Pyrenean Crest | Collet du Port | 5.0 km, 247 m, 4.9 %, max 6 % | 3.0 km, 168 m, 5.7 %, max 7 % |
| Pyrenean Crest | Col du Crest | 9.0 km, 380 m, 4.2 %, max 11 % | 1.5 km, 54 m, 3.6 %, max 6 % |
| Pyrenean Crest | Pas del Foc | 3.5 km, 190 m, 5.5 %, max 7 % | 9.6 km, 622 m, 6.5 %, max 10 % |
| Pyrenean Crest | Port del Foc | 5.1 km, 269 m, 5.3 %, max 7 % | 6.0 km, 254 m, 4.3 %, max 7 % |
| Red Canyon | Mesa Grade | 15.5 km, 942 m, 6.1 %, max 10 % | 3.1 km, 108 m, 3.5 %, max 6 % |
| Reservoir Ridge | Fir Ridge | 2.1 km, 110 m, 5.2 %, max 13 % | — |
| Reservoir Ridge | Abbey Climb | 1.3 km, 109 m, 8.1 %, max 15 % | 5.2 km, 294 m, 5.6 %, max 15 % |
| Ardenne Ridges | Cote du Corbeau | 3.4 km, 187 m, 5.5 %, max 5 % | 3.2 km, 188 m, 5.9 %, max 6 % |
| Ardenne Ridges | Cote de la Carriere | 3.0 km, 175 m, 5.8 %, max 6 % | 3.1 km, 178 m, 5.7 %, max 7 % |
| Ardenne Ridges | Mur du Lavoir | 3.5 km, 188 m, 5.3 %, max 14 % | 3.5 km, 189 m, 5.4 %, max 7 % |
| Savoy Alps | Col du Lac | 2.6 km, 130 m, 5.1 %, max 6 % | 3.2 km, 148 m, 4.6 %, max 15 % |
| Savoy Alps | Col de la Neige | 8.5 km, 433 m, 5.1 %, max 11 % | 0.9 km, 63 m, 7.2 %, max 10 % |
| Savoy Alps | Aiguille Blanche | 4.7 km, 335 m, 7.2 %, max 13 % | 7.3 km, 549 m, 7.5 %, max 10 % |
| Scarlet Escarpment | Sandstone Drive | 6.7 km, 318 m, 4.8 %, max 12 % | 3.6 km, 118 m, 3.3 %, max 12 % |
| Sicilian Coast | Salita del Gregge | 2.5 km, 147 m, 5.8 %, max 7 % | 4.9 km, 165 m, 3.3 %, max 8 % |
| Sicilian Coast | Sella Bianca | 2.5 km, 147 m, 5.8 %, max 12 % | 4.4 km, 187 m, 4.3 %, max 8 % |
| Sicilian Coast | Costa del Pastore | 3.6 km, 172 m, 4.8 %, max 6 % | — |
| Sicilian Coast | Monte Asciutto | 8.4 km, 367 m, 4.4 %, max 11 % | 1.4 km, 54 m, 3.9 %, max 6 % |
| Steepbank Valley | Steepbank Wall | 1.9 km, 170 m, 8.8 %, max 15 % | — |
| Steepbank Valley | Hollyside Rise | 0.6 km, 32 m, 5.2 %, max 8 % | — |
| Steepbank Valley | Hollyside Kick | 0.8 km, 59 m, 7.7 %, max 13 % | — |
| Serra Marina | Monte del Serpente | 7.8 km, 671 m, 8.6 %, max 12 % | 6.3 km, 436 m, 7.0 %, max 13 % |
| Twin Cols | Col du Nord | 12.0 km, 897 m, 7.5 %, max 11 % | 5.6 km, 540 m, 9.7 %, max 14 % |
| Twin Cols | Col du Sud | 7.0 km, 548 m, 7.8 %, max 13 % | 20.6 km, 1040 m, 5.0 %, max 10 % |
| Twin Tarns | Tarn Steps | 2.7 km, 171 m, 6.4 %, max 14 % | — |
| Twin Tarns | Greystone Col | 5.0 km, 315 m, 6.3 %, max 13 % | 3.3 km, 197 m, 6.0 %, max 15 % |
| Val d’Argent | Col des Brumes | 4.5 km, 370 m, 8.2 %, max 13 % | 4.3 km, 371 m, 8.6 %, max 10 % |
| Val d’Argent | Col du Coteau | 2.5 km, 169 m, 6.9 %, max 8 % | 3.2 km, 176 m, 5.5 %, max 7 % |
| Val d’Argent | Mur de Lune | 6.1 km, 445 m, 7.3 %, max 14 % | 7.7 km, 446 m, 5.8 %, max 7 % |
| Vineyard Hills | Bric Rosso | 3.9 km, 263 m, 6.7 %, max 9 % | 1.4 km, 69 m, 4.9 %, max 9 % |
| Vineyard Hills | Salita del Torchio | 4.1 km, 258 m, 6.3 %, max 11 % | — |
| Vineyard Hills | Costa dei Noccioli | 3.1 km, 190 m, 6.2 %, max 8 % | 6.3 km, 306 m, 4.9 %, max 10 % |
| Vineyard Hills | Bric del Campanile | 3.5 km, 223 m, 6.3 %, max 13 % | 8.4 km, 339 m, 4.0 %, max 10 % |
| Whitecrag Hill | Whitecrag Climb | 3.8 km, 159 m, 4.1 %, max 12 % | 5.0 km, 168 m, 3.4 %, max 13 % |

### Real routes

| Road | Climb | Normal side | Reverse side |
|---|---|---|---|
| Col de Vence loop | Col de Vence | 9.7 km, 643 m, 6.6 %, max 9 % | 1.2 km, 40 m, 3.4 %, max 7 % |
| Els Àngels from Girona | Els Àngels | 10.9 km, 387 m, 3.5 %, max 8 % | 9.4 km, 394 m, 4.2 %, max 12 % |
| Madonna del Ghisallo loop | Madonna del Ghisallo | 8.6 km, 488 m, 5.7 %, max 13 % | 8.2 km, 313 m, 3.8 %, max 12 % |
| Lake Annecy | Côte de Talloires | 1.7 km, 106 m, 6.2 %, max 9 % | 2.8 km, 89 m, 3.2 %, max 7 % |
| Old La Honda loop | Old La Honda | 5.2 km, 393 m, 7.5 %, max 10 % | 2.0 km, 91 m, 4.5 %, max 7 % |
| Sella Ronda | Passo Gardena | 5.8 km, 249 m, 4.3 %, max 10 % | 8.8 km, 597 m, 6.8 %, max 11 % |
| Sella Ronda | Passo Campolongo | 6.0 km, 352 m, 5.9 %, max 9 % | 3.9 km, 279 m, 7.2 %, max 8 % |
| Sella Ronda | Passo Pordoi | 9.1 km, 634 m, 6.9 %, max 10 % | 6.4 km, 423 m, 6.6 %, max 9 % |
| Sella Ronda | Passo Sella | 5.5 km, 398 m, 7.2 %, max 11 % | 5.3 km, 340 m, 6.4 %, max 9 % |
| Sóller and Valldemossa | Can Costa | 6.2 km, 277 m, 4.5 %, max 7 % | 0.9 km, 45 m, 5.3 %, max 10 % |
| Sóller and Valldemossa | Coll de Sóller | 5.1 km, 257 m, 5.0 %, max 6 % | 8.6 km, 473 m, 5.5 %, max 7 % |
| Vaalserberg and the three-country point | Camerig | 4.4 km, 161 m, 3.7 %, max 8 % | 2.2 km, 74 m, 3.5 %, max 8 % |
| Vaalserberg and the three-country point | Vaalserberg | 3.5 km, 143 m, 4.0 %, max 9 % | 2.8 km, 114 m, 4.1 %, max 7 % |

### Real climbs

| Road | Climb | Normal side | Reverse side |
|---|---|---|---|
| Passo dello Stelvio | Passo dello Stelvio | 24.2 km, 1824 m, 7.5 %, max 10 % | same road |
| Alpe d'Huez | Alpe d'Huez | 13.9 km, 1111 m, 8.0 %, max 12 % | same road |
| Mont Ventoux | Mont Ventoux | 20.0 km, 1565 m, 7.8 %, max 12 % | same road |
| Col du Tourmalet | Col du Tourmalet | 18.8 km, 1404 m, 7.5 %, max 10 % | same road |
| Col du Galibier | Col du Galibier | 17.9 km, 1236 m, 6.9 %, max 11 % | same road |
| Passo del Mortirolo | Passo del Mortirolo | 12.4 km, 1300 m, 10.4 %, max 14 % | — |
| Monte Zoncolan | Monte Zoncolan | 10.3 km, 1211 m, 11.8 %, max 17 % | — |
| Passo di Gavia | Passo di Gavia | 17.8 km, 1363 m, 7.7 %, max 12 % | same road |
| Passo Giau | Passo Giau | 9.7 km, 922 m, 9.5 %, max 11 % | same road |
| Tre Cime di Lavaredo (Rifugio Auronzo) | Tre Cime di Lavaredo (Rifugio Auronzo) | 6.7 km, 575 m, 8.5 %, max 18 % | same road |
| Alto de l'Angliru | Alto de l'Angliru | 12.5 km, 1248 m, 9.9 %, max 18 % | same road |
| Sa Calobra (Coll dels Reis) | Sa Calobra (Coll dels Reis) | 9.4 km, 660 m, 7.0 %, max 12 % | — |
| Col d'Izoard | Col d'Izoard | 16.0 km, 1100 m, 6.9 %, max 10 % | — |
| La Planche des Belles Filles | La Planche des Belles Filles | 5.6 km, 462 m, 8.2 %, max 10 % | — |
| Vršič | Vršič | 9.1 km, 761 m, 8.3 %, max 13 % | same road |
| Mangart Saddle road (Mangartsko sedlo) | Mangart Saddle road (Mangartsko sedlo) | 16.1 km, 1439 m, 8.9 %, max 11 % | same road |
| Krvavec | Krvavec | 14.9 km, 1158 m, 7.8 %, max 13 % | same road |
| Großglockner High Alpine Road (Fuscher Törl) | Großglockner High Alpine Road (Fuscher Törl) | 12.5 km, 1246 m, 10.0 %, max 12 % | — |
| Col de la Madeleine | Col de la Madeleine | 19.3 km, 1505 m, 7.8 %, max 13 % | same road |
| Mur de Huy (Chemin des Chapelles) | Mur de Huy (Chemin des Chapelles) | 1.4 km, 131 m, 9.6 %, max 11 % | — |
| Lagos de Covadonga | Lagos de Covadonga | 11.1 km, 936 m, 8.4 %, max 13 % | — |
| Puy de Dôme | Puy de Dôme | 4.1 km, 481 m, 11.8 %, max 14 % | — |

### Generated loops (Free ride landscapes)

| Road | Climb | Normal side | Reverse side |
|---|---|---|---|
| Riviera Coast | Cap Ferrat Kicker | 1.7 km, 73 m, 4.4 %, max 5 % | 1.7 km, 79 m, 4.6 %, max 6 % |
| Alpe du Geant | Alpe du Geant | 13.7 km, 1152 m, 8.4 %, max 11 % | — |
| Giant of Provence | Giant of Provence | 21.8 km, 1737 m, 8.0 %, max 14 % | 21.9 km, 1775 m, 8.1 %, max 11 % |
| Dune Sea | Mesa Rim | 3.0 km, 109 m, 3.6 %, max 5 % | 3.2 km, 118 m, 3.7 %, max 5 % |
| Lowland Plain | Harbour Rise | 1.7 km, 60 m, 3.5 %, max 4 % | 1.8 km, 59 m, 3.2 %, max 6 % |
| Lowland Plain | Dike Top | 1.6 km, 60 m, 3.7 %, max 5 % | 2.0 km, 59 m, 3.0 %, max 8 % |
| Dolomite Crown | Sella Chiara | 3.2 km, 206 m, 6.5 %, max 7 % | 2.4 km, 185 m, 7.7 %, max 14 % |
| Dolomite Crown | Passo Nevoso | 3.6 km, 245 m, 6.8 %, max 8 % | 4.1 km, 265 m, 6.5 %, max 14 % |
| Dolomite Crown | Forcella Rosa | 3.8 km, 274 m, 7.2 %, max 8 % | 2.6 km, 209 m, 8.0 %, max 15 % |
| Dolomite Crown | Sella Grigia | 3.6 km, 264 m, 7.3 %, max 8 % | 2.4 km, 189 m, 7.8 %, max 12 % |
| Dolomite Crown | Monte Grigio | 4.8 km, 377 m, 7.9 %, max 9 % | 6.8 km, 513 m, 7.5 %, max 15 % |
| Flanders Lanes | Berg van Zand | 0.8 km, 58 m, 6.8 %, max 8 % | — |
| Flanders Lanes | Muur van Kerk | 0.6 km, 56 m, 10.2 %, max 12 % | — |
| Flanders Lanes | Kop van Eik | 1.2 km, 80 m, 6.7 %, max 8 % | — |
| Flanders Lanes | Paterheuvel | 0.8 km, 68 m, 8.7 %, max 10 % | — |
| Flanders Lanes | Oude Kassei | 0.9 km, 74 m, 7.8 %, max 10 % | — |
| Flanders Lanes | Kapelberg | 0.6 km, 60 m, 10.0 %, max 13 % | — |
| Levante Coast | Col del Far | 5.4 km, 372 m, 6.9 %, max 8 % | 3.0 km, 280 m, 9.4 %, max 15 % |
| Levante Coast | Costa Alta | 4.2 km, 290 m, 6.9 %, max 8 % | 3.0 km, 269 m, 9.1 %, max 15 % |
| Levante Coast | Cap de Marina | 3.8 km, 286 m, 7.5 %, max 9 % | 4.0 km, 375 m, 9.4 %, max 15 % |
| Normandy Coast | Cote de Caux | 2.4 km, 154 m, 6.4 %, max 8 % | 3.5 km, 201 m, 5.8 %, max 12 % |
| Normandy Coast | Cap de Falaise | 2.6 km, 184 m, 7.0 %, max 8 % | 2.8 km, 242 m, 8.6 %, max 11 % |
| Tuscan Hills | Poggio Alto | 2.8 km, 185 m, 6.6 %, max 7 % | 3.4 km, 214 m, 6.2 %, max 11 % |
| Tuscan Hills | Colle di Vino | 3.5 km, 240 m, 6.8 %, max 8 % | 4.1 km, 252 m, 6.2 %, max 11 % |
| Limburg Bergs | Berg van Eijs | 0.5 km, 43 m, 8.5 %, max 9 % | 0.5 km, 42 m, 8.5 %, max 9 % |
| Limburg Bergs | Keutelberg | 0.5 km, 44 m, 8.8 %, max 10 % | 0.5 km, 47 m, 9.7 %, max 11 % |
| Limburg Bergs | Pietersberg | 0.5 km, 47 m, 9.5 %, max 11 % | 0.5 km, 48 m, 9.1 %, max 10 % |
| Limburg Bergs | Rasberg | 0.5 km, 42 m, 8.3 %, max 9 % | 0.8 km, 43 m, 5.4 %, max 9 % |
| Limburg Bergs | Gulperberg | 0.5 km, 42 m, 8.4 %, max 9 % | 0.8 km, 46 m, 5.8 %, max 10 % |
| Limburg Bergs | Kauberg | 0.5 km, 46 m, 9.2 %, max 10 % | 0.4 km, 48 m, 11.2 %, max 13 % |
| Limburg Bergs | Eperberg | 0.5 km, 44 m, 8.8 %, max 10 % | 0.4 km, 43 m, 11.0 %, max 12 % |
| Limburg Bergs | Camerig | 0.5 km, 48 m, 9.6 %, max 11 % | 0.7 km, 50 m, 7.1 %, max 11 % |
| Limburg Bergs | Wijlreberg | 0.5 km, 42 m, 8.4 %, max 9 % | 0.5 km, 42 m, 8.0 %, max 9 % |
| Limburg Bergs | Slenaken | 0.5 km, 44 m, 8.7 %, max 10 % | 0.5 km, 48 m, 9.1 %, max 10 % |
| Condroz Circuit | Mur de Huyon | 0.3 km, 31 m, 10.3 %, max 12 % | 0.6 km, 32 m, 5.2 %, max 11 % |
| Condroz Circuit | Côte de Trixhe | 0.6 km, 42 m, 7.0 %, max 8 % | 0.9 km, 43 m, 4.8 %, max 7 % |
| Condroz Circuit | Rampe de Modave | 0.5 km, 43 m, 8.7 %, max 10 % | 0.5 km, 43 m, 8.8 %, max 10 % |
| Condroz Circuit | Côte d'Esneux | 1.6 km, 77 m, 4.9 %, max 6 % | 1.9 km, 81 m, 4.3 %, max 5 % |
| Corsican Capes | Col de Sulle | 0.4 km, 32 m, 8.1 %, max 9 % | 0.4 km, 32 m, 8.0 %, max 9 % |
| Corsican Capes | Bocca di Vezzu | 0.7 km, 43 m, 6.2 %, max 7 % | 0.7 km, 46 m, 6.4 %, max 7 % |
| Corsican Capes | Mur de Tegime | 0.3 km, 32 m, 9.1 %, max 10 % | 0.4 km, 35 m, 9.1 %, max 11 % |
| Corsican Capes | Côte de Barbaggio | 0.6 km, 39 m, 7.1 %, max 8 % | 0.6 km, 42 m, 7.1 %, max 9 % |
| Corsican Capes | Col de la Serra | 0.8 km, 52 m, 6.5 %, max 7 % | 1.1 km, 56 m, 5.3 %, max 8 % |
| Corsican Capes | Rampe de Patrimonio | 0.3 km, 26 m, 8.6 %, max 9 % | — |
| Corsican Capes | Côte de Nonza | 0.7 km, 45 m, 6.7 %, max 8 % | 0.9 km, 47 m, 5.2 %, max 8 % |
| Corsican Capes | Mur de Pino | 0.5 km, 37 m, 8.2 %, max 9 % | 0.7 km, 40 m, 5.9 %, max 10 % |
| Corsican Capes | Col de Sainte Lucie | 0.8 km, 49 m, 6.5 %, max 7 % | 0.8 km, 55 m, 7.1 %, max 8 % |
| Corsican Capes | Côte de Luri | 0.5 km, 44 m, 8.8 %, max 9 % | 0.6 km, 44 m, 7.9 %, max 9 % |
| Eifel Ramps | Honberg | 0.3 km, 16 m, 6.5 %, max 8 % | — |
| Eifel Ramps | Pinnerberg | 0.4 km, 25 m, 6.2 %, max 7 % | — |
| Eifel Ramps | Wolfsberg | 0.5 km, 38 m, 7.6 %, max 8 % | 0.8 km, 42 m, 5.6 %, max 9 % |
| Eifel Ramps | Krausberg | 0.2 km, 14 m, 6.5 %, max 7 % | — |
| Eifel Ramps | Mühlenberg | 0.3 km, 23 m, 6.6 %, max 7 % | — |
| Eifel Ramps | Hochstein | 0.5 km, 32 m, 6.7 %, max 8 % | 0.7 km, 34 m, 4.6 %, max 8 % |
| Eifel Ramps | Drachenberg | 0.3 km, 21 m, 7.1 %, max 8 % | — |
| Eifel Ramps | Kasberg | 0.2 km, 13 m, 6.6 %, max 7 % | — |
