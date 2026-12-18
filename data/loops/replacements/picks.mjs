// The 15 suggested replacements for the generated Free ride loops, for docs/FREE_RIDE_REPLACEMENTS.html.
// `old` = id of the generated route (data/loops/replacements/before.json); `key` = measured loop (measured.json,
// from candidates*.json via measure.mjs). The side view of the replacement is always the OLD profile (planned, stretched to the real
// length); build-doc.mjs works out length difference, ground fit, start point and rating. Real places are internal.
export const PICKS = [
  {
    old: 'alpine', key: 'joux-plane', land: 'high', name: 'Cirque Hairpins',
    place: 'Samoëns, Col de Joux Plane, Morzine, Les Gets, Taninges · Haute-Savoie, France',
    why: 'A real alpine road with the plot of the old loop: one long climb of hairpins to a high col, a bendy descent, a valley road back. On its own the real climb is 16.5 km and 1,026 m (6.2 %); an easier rise of 6.4 km comes earlier in the loop. The pointy peaks stay: only the road is real.',
    checks: ['About a quarter of the road is main road (the valley road).', 'Steepest 500 m is 11.5 % on the real road; the planned profile’s steepest part would decide in the game.'],
  },
  {
    old: 'provence', key: 'glandon', land: 'high', name: 'Long Col Loop',
    place: 'Saint-Étienne-de-Cuines, Col du Glandon, Col de la Croix de Fer, Saint-Jean-de-Maurienne · Savoie, France',
    why: 'One real giant: the Glandon and the Croix de Fer make a single climb of 24.2 km and 1,600 m (6.6 %), then a long fast descent and a valley road back to the start. That is the old shape, one long climb with flat in front of it and behind it. Only 4 % main road and no road ridden twice.',
    checks: ['Steepest 500 m is 11.4 %.', 'The flat before and after the climb lies on the valley floor; the real valley is not completely flat.'],
  },
  {
    old: 'dolomite', key: 'tegernsee-t3', land: 'high', name: 'Saddle Passes',
    place: 'Bad Tölz, Lenggries, Achenpass, Kreuth, Tegernsee · Bavarian Alps, Germany',
    why: 'A real alpine loop of the right length (72.9 km against 72.6 km): from Bad Tölz past Lenggries and over the Achenpass to Kreuth and the Tegernsee valley, and back. The land under it is gentle, between 645 m and 941 m, with only 427 m of real climbing, so the road is flat where the planned profile is flat and the five planned climbs (3.2 to 4.8 km, 1,516 m in all) have no real climbs under them: they come from the planned profile, up to about 300 m away from the real ground. Of the 15, this is the one where the real land helps least. The pointed peaks of the High Mountains landscape stand around it.',
    checks: ['39 % main road, 29 % cycle path and 2 % unpaved: check.', 'The real mountain alternative, Col de Turini and Col de Braus in the Alpes-Maritimes (73.7 km, 1 % main road, two real climbs of 10.3 and 25.6 km), has real ground up to 627 m away from the planned profile (253 m on average, against 70 m here), which would mean much more cutting and raising of the land beside the road.', 'The Dolomites themselves were tried (Fiemme, Costalunga): 97 km, half on main roads. Dropped.', 'Say if you want a different region searched for this one.'],
  },
  {
    old: 'lake', key: 'paladru2', land: 'green', name: 'Reedwater Loop',
    place: 'Lac de Paladru · Isère, France',
    why: 'A 14 km lap of the valley round a real lake, flat like the old loop: it stays between 494 m and 531 m, no main road, nothing ridden twice. The real road keeps back from the water, so the lake is seen at a short distance, not beside the road.',
    checks: ['Only 11 % of the road is within 80 m of the water. Seven other lake laps were routed: Pfäffikersee, Fuschlsee, Irrsee, Staffelsee, Lago di Pusiano, Lago di Annone, Baldeggersee. They had 2 to 17 % beside the water, and six of them had 20 to 64 % cycle path. Lac de Joux was best, at 24 % beside the water, but is 23 km.', 'Look in the preview at how the lake is drawn for this loop.'],
  },
  {
    old: 'riviera', key: 'romagna-f', land: 'green', name: 'Pebble Shore',
    place: 'Rimini, Cattolica, Gabicce Monte, Coriano · Adriatic coast and hinterland, Italy',
    why: 'A coast-plain loop with the real Gabicce Monte headland climb (2 km, 116 m, 5.9 %) on the way, as the old loop had one short climb. Inland the real roads roll more than the old plan (up to 177 m high), which does not matter for a flat planned profile.',
    checks: ['9 % main road; 6 % ridden twice, at the start and the end of the loop.'],
  },
  {
    old: 'lowlands', key: 'beveland-c', land: 'green', name: 'Polder Lanes',
    place: 'Goes, Kapelle, Yerseke, Krabbendijke, Kruiningen, Wemeldinge · Zuid-Beveland, Zeeland, Netherlands',
    why: 'A flat polder loop: the road lies between 1 m below and 12 m above sea level, with no main road. A third is dyke and cycle path (paved). The two 60 m rises of the old loop have nothing like them on this ground: they come from the planned profile only.',
    checks: ['The road dips to 1 m below sea level. The builder writes heights as unsigned numbers, so the planned profile has to stay above 0 m (the old loop sits at 4 to 72 m).', '8 % of the line is ridden twice, at the start and the end.', 'Decide whether the two small rises stay (they would be bridge-like humps on flat ground).'],
  },
  {
    old: 'tuscany', key: 'orcia2', land: 'limestone', name: 'Cypress Ridges',
    place: 'Montalcino, Castelnuovo dell’Abate, Castiglione d’Orcia, Bagno Vignoni, Pienza, San Quirico d’Orcia · Val d’Orcia, Tuscany, Italy',
    why: 'Two real vineyard ridges (Montalcino and Pienza) with the Orcia valley between, as the old loop had. The real land is hillier than the old plan: 1,105 m of climbing against 563 m.',
    checks: ['41 % of the road is main road along the valley.', 'Many roads in this country are white gravel: the router found 0 % unpaved, but it needs a check.'],
  },
  {
    old: 'corsica', key: 'asturias', land: 'limestone', name: 'Headland Run',
    place: 'Gijón, Candás, Luanco, Avilés · Asturian coast, Spain',
    why: 'A coast road that crosses a string of headlands: six real climbs of 1.2 to 3 km at 3 to 5 %. The old loop’s ten short capes come from the planned profile; the real headlands are longer and gentler.',
    checks: ['The detour out to the cape lighthouse is a dead end and is not ridden.', 'A quarter is main road; 8 % is ridden twice.'],
  },
  {
    old: 'levante', key: 'xabia-nao', land: 'limestone', name: 'Almond Coast',
    place: 'Dénia, Xàbia, Cap de la Nau, Moraira, Calp, Benissa · Costa Blanca, Spain',
    why: 'Almost the old numbers: 82 km and 1,012 m of real climbing against 77.4 km and 1,008 m planned. Long sea roads and four real climbs of 1.6 to 7.8 km, with 1 % main road and 1 % ridden twice.',
    checks: ['82 km is close to the 90 km limit.', 'Steepest 500 m is 10.5 %.'],
  },
  {
    old: 'normandy', key: 'harz-eco', land: 'spruce', name: 'Spruce Rim',
    place: 'Wernigerode, Schierke, Braunlage, Torfhaus, Bad Harzburg, Ilsenburg · Harz, Germany',
    why: 'Real spruce country: a long climb out of the valley to Schierke (12.9 km, +371 m), a ridge road up to 821 m, and flat valley roads at the other end. The chalk capes of the old loop do not exist here; the planned profile puts its two capes on the line.',
    checks: ['37 % main road.', 'The long climb averages only 2.9 %.'],
  },
  {
    old: 'eifel', key: 'thuringia', land: 'spruce', name: 'Timber Ramps',
    place: 'Oberhof, Zella-Mehlis, Suhl, Schmiedefeld am Rennsteig · Thuringian Forest, Germany',
    why: 'Forest roads in spruce country with almost no main road (3 %): two long real climbs of 9.9 km (406 m) and 10.4 km (260 m) and some short rises. The old loop’s eight short ramps come from the planned profile. The ground is much hillier than the old Eifel plan (818 m against 232 m).',
    checks: ['8 % ridden twice.', 'The Eifel itself (Rursee) was routed: 75 km, 53 % main road. Dropped.'],
  },
  {
    old: 'flanders', key: 'bavarian2', land: 'spruce', name: 'Woodland Lanes',
    place: 'Zwiesel and Bodenmais · Bavarian Forest, Germany (the far side was routed toward Regen)',
    why: 'Forest lanes with one steady real climb of 2.5 km at 5.2 % and short rises between. Only the start is exactly on the line: Bodenmais is within 900 m and the third waypoint (toward Regen) was not reached, so the rest of the line is the router’s choice. The six steep bergs of the old loop come from the planned profile.',
    checks: ['The far side of the loop is not checked turn by turn.', '36 % main road.'],
  },
  {
    old: 'dunes', key: 'fuert2', land: 'desert', name: 'Sandwind Loop',
    place: 'Corralejo, Lajares, La Oliva · Fuerteventura, Canary Islands, Spain',
    why: 'A dry, bare island loop: 39.4 km, no road ridden twice, rolling up to 241 m with no real climb of 50 m. The old loop’s rim climb (3 km, 3.6 %) comes from the planned profile.',
    checks: ['25 % main road. Near Corralejo the line goes out and back on two parallel roads, which reads as a spur on the map.'],
  },
  {
    old: 'condroz', key: 'peak-safe', land: 'grass', name: 'Gritstone Circuit',
    place: 'Hathersage, Castleton, Winnats Pass, Peak Forest, Tideswell, Eyam · Peak District, England',
    why: 'Open grass and gritstone moor, four real climbs in 42 km: the same size of loop as the old one (40.7 km), with more real climbing (573 m against 229 m). Only 3 % main road.',
    checks: ['Steepest 500 m is 15.9 %, right at the cap: Winnats Pass is steeper than that in real life and would be capped.', 'Traffic keeps left in England.', '8 % path and 4 % unpaved (the router’s safe-bike profile): check.'],
  },
  {
    old: 'limburg', key: 'limburg-f', land: 'grass', name: 'Wall Lanes',
    place: 'Margraten, Eijsden, Gulpen, Vaals, Simpelveld · South Limburg, Netherlands',
    why: 'The rolling hill country of the south of the Netherlands: farmland and quiet lanes with no main road, between 55 m and 206 m. Its own climbs are short and gentle (steepest 500 m is 8.7 %); the old loop’s ten walls of 0.5 km at 8.5 to 9.5 % come from the planned profile.',
    checks: ['4 % of the line shares a road with the real route “Vaals three countries”, near Vaals.', '19 % cycle path and 11 % ridden twice.', 'Another try, the Flemish Ardennes (61 km), had a worse ground fit (47 %) and 17 % path.'],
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
