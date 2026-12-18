// The 15 suggested replacements for the generated Free ride loops, for docs/FREE_RIDE_REPLACEMENTS.html.
// `old` = id of the generated route (data/loops/replacements/before.json); `key` = measured loop (measured.json,
// from candidates*.json via measure.mjs). Real places are internal: the game shows only the made-up names.
export const PICKS = [
  {
    old: 'alpine', key: 'joux-plane', land: 'high', name: 'Cirque Hairpins', match: 'Strong',
    place: 'Samoëns, Col de Joux Plane, Morzine, Les Gets, Taninges · Haute-Savoie, France',
    why: 'Same shape as the old loop: one long climb of tight hairpins, a bendy descent, then a valley road back. Length and climbing are within 10 % of the old loop. The pointy peaks stay: the landscape keeps its look.',
    checks: ['Hairpin count and how tight they are: check turn by turn.', 'About a quarter of the road is main road (the valley road).'],
  },
  {
    old: 'provence', key: 'turini-braus', land: 'high', name: 'Long Col Loop', match: 'Strong',
    place: 'Sospel, Moulinet, Col de Turini, Peïra-Cava, L’Escarène, Col de Braus · Alpes-Maritimes, France',
    why: 'The old loop was one 21.8 km bendy climb with the hairpins on the way down. Here the long climb is 25.6 km at 5 % and the way down passes over a second col with real hairpins. Almost no main road.',
    checks: ['Steepest 500 m is 13.3 %: under the 16 % trainer limit, but close.', '73.7 km: 12 km longer than the old loop.'],
  },
  {
    old: 'dolomite', key: 'aure-aspin', land: 'high', name: 'Cairn Passes', match: 'Weak: shorter',
    place: 'Arreau, Col d’Aspin, Hourquette d’Ancizan · Hautes-Pyrénées, France',
    why: 'Three climbs with a valley between them, on quiet roads. It is 41 km, not 72.6 km, and has three climbs, not five. A longer version that adds the Azet side was routed (67 km, +1,676 m) but rides 15 % of its road twice, so it is not shown.',
    checks: ['Too short for the old Dolomite Crown slot. Say if you want a second, longer high-mountain loop searched for.', 'The Dolomites themselves were tried (Fiemme, Costalunga): 97 km, half on main roads. Dropped.'],
  },
  {
    old: 'lake', key: 'joux-lake', land: 'green', name: 'Reedwater Loop', match: 'Fair',
    place: 'Lac de Joux · Vallée de Joux, Vaud, Switzerland',
    why: 'A flat lap of a real mountain lake, 23 km on quiet roads: none of it is main road, none is ridden twice. Climbing is 134 m against 45 m before, nearly all of it one short rise of 0.9 km (7.1 %) away from the shore. Roads keep a little off the water, so about a quarter of the lap is within 80 m of the shore and the rest a few hundred metres away. The first real lake tried (Aiguebelette) has no road all the way round it, so it was dropped.',
    checks: ['8 % cycle path and 4 % unpaved on the lap: check.', 'The lake is drawn from the map data; look in the preview at how much of the lap has water beside it.', '23 km against 15 km before; the old loop was a 15 km lap.'],
  },
  {
    old: 'riviera', key: 'romagna', land: 'green', name: 'Pebble Shore', match: 'Fair',
    place: 'Rimini, Riccione, Cattolica, Gabicce Monte, Pesaro · Adriatic coast, Italy',
    why: 'A fast, flat coast road with one real headland climb (the road up to Gabicce Monte, 2.1 km at 5.7 %), then back along the plain. The old loop was almost flat with one short climb: same idea.',
    checks: ['84 km: 22 km longer than the old loop. It could be shortened (not routed).', 'A third is the coast main road.'],
  },
  {
    old: 'lowlands', key: 'walcheren-eco', land: 'green', name: 'Dyke Lanes', match: 'Weak: no bridge rises',
    place: 'Middelburg, Veere, Domburg, Westkapelle, Vlissingen · Walcheren, Zeeland, Netherlands',
    why: 'A real flat northern plain: sea dykes and polder lanes, only 9 % main road. It has no climb at all, so the two bridge rises of the old loop are gone.',
    checks: ['The road lies between 1 m below and 12 m above sea level. The builder writes heights as unsigned numbers, so the bit below 0 m would clamp: it needs an offset.', '38.6 km against 48.5 km before: could be lengthened with a second lap or by adding the next peninsula.'],
  },
  {
    old: 'tuscany', key: 'orcia2', land: 'limestone', name: 'Cypress Ridges', match: 'Fair',
    place: 'Montalcino, Castelnuovo dell’Abate, Castiglione d’Orcia, Bagno Vignoni, Pienza, San Quirico d’Orcia · Val d’Orcia, Tuscany, Italy',
    why: 'Two real vineyard ridges (Montalcino and Pienza) with the Orcia valley between, as the old loop had. The real land is hillier: 1,105 m of climbing against 563 m.',
    checks: ['Difficulty moves from flat to hilly.', '41 % of the road is main road along the valley.', 'Many roads in this country are white gravel: the router found 0 % unpaved, but it needs a check.'],
  },
  {
    old: 'corsica', key: 'asturias', land: 'limestone', name: 'Headland Run', match: 'Fair',
    place: 'Gijón, Candás, Luanco, Avilés · Asturian coast, Spain',
    why: 'A coast road that crosses a string of headlands: six short climbs of 1.2 to 3 km at 3 to 5 %. The old loop had ten capes of 300 to 800 m at 6 to 10 %, so the real climbs are longer and gentler.',
    checks: ['The detour out to the cape lighthouse is a dead end and is not ridden.', 'A quarter is main road.'],
  },
  {
    old: 'levante', key: 'xabia-nao', land: 'limestone', name: 'Almond Coast', match: 'Strong',
    place: 'Dénia, Xàbia, Cap de la Nau, Moraira, Calp, Benissa · Costa Blanca, Spain',
    why: 'Almost a copy of the old numbers: 82 km and 1,012 m against 77.4 km and 1,008 m. Long sea roads and four climbs of 1.6 to 7.8 km, with 1 % main road and 1 % ridden twice.',
    checks: ['82 km is close to the 90 km limit.', 'Steepest 500 m is 10.5 %.'],
  },
  {
    old: 'normandy', key: 'harz-eco', land: 'spruce', name: 'Spruce Rim', match: 'Fair',
    place: 'Wernigerode, Schierke, Braunlage, Torfhaus, Bad Harzburg, Ilsenburg · Harz, Germany',
    why: 'Real spruce country: a long climb out of the valley to Schierke (12.9 km, +371 m), the road on to the Torfhaus ridge at 821 m, and flat valley roads at the other end for sprints. The chalk capes of the old loop do not exist here; the shape of the ride does.',
    checks: ['37 % main road.', 'The long climb averages only 2.9 %.'],
  },
  {
    old: 'eifel', key: 'sauerland', land: 'spruce', name: 'Timber Ramps', match: 'Weak: longer',
    place: 'Schmallenberg, Winterberg, Bad Berleburg · Sauerland, Germany',
    why: 'Rolling forest roads, no big climb: 791 m over 70 km. The old loop had eight short ramps in 50 km. The ramps are not visible in 30 m elevation data, so they would be added in the planned profile.',
    checks: ['69.6 km against 50.2 km before: the loop would be shortened.', '28 % main road.', 'The Eifel itself (Rursee) was routed: 75 km, 53 % main road. Dropped.'],
  },
  {
    old: 'flanders', key: 'bavarian2', land: 'spruce', name: 'Woodland Lanes', match: 'Weak: unchecked',
    place: 'Zwiesel and Bodenmais · Bavarian Forest, Germany (the far side was routed toward Regen)',
    why: 'Forest lanes with one steady climb of 2.5 km at 5.2 % and short rises between. Only the start is exactly on the line: Bodenmais is within 900 m and the third waypoint (toward Regen) was not reached, so the rest of the line is the router’s choice.',
    checks: ['The far side of the loop is not checked turn by turn.', '36 % main road.', 'Flanders Lanes had six short steep bergs; this loop has one real climb.'],
  },
  {
    old: 'dunes', key: 'fuert2', land: 'desert', name: 'Sandwind Loop', match: 'Fair',
    place: 'Corralejo, Lajares, La Oliva · Fuerteventura, Canary Islands, Spain',
    why: 'A dry, bare island loop: 39 km, no road ridden twice. The old loop had a small rim climb; this one rolls up to 241 m with no timed climb.',
    checks: ['No climb of 50 m or more: add a hand-placed one if you want a timed climb.', '25 % main road. Near Corralejo the line goes out and back on two parallel roads, which reads as a spur on the map.'],
  },
  {
    old: 'condroz', key: 'peak-safe', land: 'grass', name: 'Gritstone Circuit', match: 'Fair',
    place: 'Hathersage, Castleton, Winnats Pass, Peak Forest, Tideswell, Eyam · Peak District, England',
    why: 'Open grass and gritstone moor, four climbs in 42 km: the same size of loop as the old one (40.7 km) with more climbing (573 m against 229 m). Only 3 % main road.',
    checks: ['Steepest 500 m is 15.9 %, right at the cap: Winnats Pass is steeper than that in real life and would be capped.', 'Traffic keeps left in England.', '8 % path and 4 % unpaved (the router’s safe-bike profile): check.'],
  },
  {
    old: 'limburg', key: 'flemish-ardennes', land: 'grass', name: 'Wall Lanes', match: 'Weak: walls not visible',
    place: 'Oudenaarde, Kluisbergen, Ronse, Geraardsbergen, Zottegem · Flemish Ardennes, Belgium',
    why: 'The real home of short walls on farm lanes, in open farmland that suits the grass landscape. The elevation data cannot show 500 m walls, so the profile looks nearly flat (only 389 m): the walls would come from the planned profile.',
    checks: ['A fifth of the line is cycle path. A car-profile version has no path but is 57 % main road.', '69.7 km against 60.4 km before.'],
  },
];

export const LAND = {
  high: { name: 'High Mountains', note: 'Keeps the high pointed mountains: only the road changes.' },
  green: { name: 'Green Hills', note: 'Trees, lower hills, flatter valleys.' },
  limestone: { name: 'Limestone Hills', note: 'Pale rock and pines, Mediterranean colours.' },
  spruce: { name: 'Sprucelands', note: 'Dark spruce forest.' },
  desert: { name: 'Desert', note: 'Sand and bare rock.' },
  grass: { name: 'Grasslands', note: 'Open grass and moor.' },
};
