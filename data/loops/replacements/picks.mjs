// The 14 suggested replacements for the generated Free ride loops (Mirror Lake stays as it is, see STAYS), for docs/FREE_RIDE_REPLACEMENTS.html.
// `name: null` keeps the old name (Domen's wish). `old` = id of the generated route (data/loops/replacements/before.json); `key` = measured loop (measured.json,
// from candidates*.json via measure.mjs). The side view of the replacement is always the OLD profile (planned, stretched to the real
// length); build-doc.mjs works out length difference, ground fit, start point and rating. Real places are internal.
export const PICKS = [
  {
    old: 'alpine', key: 'joux-plane', land: 'high', name: null,
    place: 'Samoëns, Col de Joux Plane, Morzine, Les Gets, Taninges · Haute-Savoie, France',
    why: 'A real alpine road with the plot of the old loop: one long climb of hairpins to a high col, a bendy descent, a valley road back. On its own the real climb is 16.5 km and 1,026 m (6.2 %); an easier rise of 6.4 km comes earlier in the loop. The pointy peaks stay: only the road is real.',
    checks: ['About a quarter of the road is main road (the valley road).', 'Steepest 500 m is 11.5 % on the real road; the planned profile’s steepest part would decide in the game.'],
  },
  {
    old: 'provence', key: 'glandon', land: 'high', name: null,
    place: 'Saint-Étienne-de-Cuines, Col du Glandon, Col de la Croix de Fer, Saint-Jean-de-Maurienne · Savoie, France',
    why: 'One real giant: the Glandon and the Croix de Fer make a single climb of 24.2 km and 1,600 m (6.6 %), then a long fast descent and a valley road back to the start. That is the old shape, one long climb with flat in front of it and behind it. Only 4 % main road and no road ridden twice.',
    checks: ['Steepest 500 m is 11.4 %.', 'The flat before and after the climb lies on the valley floor; the real valley is not completely flat.'],
  },
  {
    old: 'dolomite', key: 'tegernsee-t3', land: 'high', name: null,
    place: 'Bad Tölz, Lenggries, Achenpass, Kreuth, Tegernsee · Bavarian Alps, Germany',
    why: 'A real alpine loop of the right length (72.9 km against 72.6 km): from Bad Tölz past Lenggries and over the Achenpass to Kreuth and the Tegernsee valley, and back. The land under it is gentle, between 645 m and 941 m, with only 427 m of real climbing, so the road is flat where the planned profile is flat and the five planned climbs (3.2 to 4.8 km, 1,516 m in all) have no real climbs under them: they come from the planned profile, up to about 300 m away from the real ground. Of the 15, this is the one where the real land helps least. The pointed peaks of the High Mountains landscape stand around it.',
    checks: ['39 % main road, 29 % cycle path and 2 % unpaved: check.', 'The real mountain alternative, Col de Turini and Col de Braus in the Alpes-Maritimes (73.7 km, 1 % main road, two real climbs of 10.3 and 25.6 km), has real ground up to 627 m away from the planned profile (253 m on average, against 70 m here), which would mean much more cutting and raising of the land beside the road.', 'The Dolomites themselves were tried (Fiemme, Costalunga): 97 km, half on main roads. Dropped.', 'Say if you want a different region searched for this one.'],
  },
  {
    old: 'riviera', key: 'ri-c', land: 'green', name: 'Pebble Shore',
    place: 'Rimini, Riccione, Cattolica, Gradara, San Giovanni in Marignano, Saludecio, Morciano di Romagna, Montescudo, Coriano · Adriatic coast and hinterland, Italy',
    why: 'A coast-and-hills loop that never rides a road twice: out along the sea road from Rimini through Riccione and Cattolica, then back through the hills inland (Gradara, San Giovanni in Marignano, Saludecio, Morciano, Coriano). The first version went out to the dead-end headland of Gabicce Monte and came back through the streets of Cattolica, so it crossed itself three times at street level: that is gone. Inland the real roads roll more than the old plan (up to 373 m high), which does not matter for a flat planned profile.',
    checks: ['19 % main road along the coast; no road ridden twice, no crossing and no dead end (checked on the road line).', 'Only one real climb of 50 m (0.9 km, 5.8 %): the rest of the real hills are small rises.'],
  },
  {
    old: 'lowlands', key: 'beve-c', land: 'green', name: 'Polder Lanes',
    place: 'Goes, Kapelle, Kruiningen, Krabbendijke, Yerseke, Wemeldinge, Kattendijke · Zuid-Beveland, Zeeland, Netherlands',
    why: 'A flat polder loop: the road lies between 1 m below and 12 m above sea level, with no main road. A third is dyke and cycle path (paved). The two 60 m rises of the old loop have nothing like them on this ground: they come from the planned profile only. The first version had a 1.4 km stem at its start and end and crossed a cycle path at a junction; this one is a single loop of lanes and dykes with no road used twice.',
    checks: ['The road dips to 1 m below sea level. The builder writes heights as unsigned numbers, so the planned profile has to stay above 0 m (the old loop sits at 4 to 72 m).', 'No road ridden twice, no crossing and no dead end (checked on the road line).', 'Decide whether the two small rises stay (they would be bridge-like humps on flat ground).'],
  },
  {
    old: 'tuscany', key: 'orcia2', land: 'limestone', name: 'Cypress Ridges',
    place: 'Montalcino, Castelnuovo dell’Abate, Castiglione d’Orcia, Bagno Vignoni, Pienza, San Quirico d’Orcia · Val d’Orcia, Tuscany, Italy',
    why: 'Two real vineyard ridges (Montalcino and Pienza) with the Orcia valley between, as the old loop had. The real land is hillier than the old plan: 1,100 m of climbing against 563 m, in three real climbs (7.5 km 387 m, 1.2 km 53 m and 6.6 km 304 m). The short out-and-back needle of the first version, near its end, is gone: the line is a single loop.',
    checks: ['41 % of the road is main road along the valley.', 'Many roads in this country are white gravel: the router found 0 % unpaved, but it needs a check.', 'No road ridden twice, no crossing and no dead end (checked on the road line).'],
  },
  {
    old: 'corsica', key: 'ast-f', land: 'limestone', name: 'Headland Run',
    place: 'Gijón, Candás, Luanco, Avilés, Corvera de Asturias, Llanera · Asturian coast and hinterland, Spain',
    why: 'A coast road across the headlands from Gijón to Luanco and Avilés, and back by the inland roads of Corvera and Llanera, so that no road is ridden twice (the first version went out to dead-end capes and back, and had stems at its start and end). The old loop’s ten short capes come from the planned profile; the real headlands are longer and gentler. Routed for bikes, so it stays off the motorway: the router’s first line ran 24 km on the motorway between Gijón and Avilés, which a bike may not use, and was dropped.',
    checks: ['23 % main road, no motorway; 6 % cycle path, no unpaved road.', 'No road ridden twice, no crossing and no dead end (checked on the road line).', '67.7 km against 70.4 km, 3.8 % shorter.'],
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
    old: 'eifel', key: 'thu-r9', land: 'spruce', name: 'Timber Ramps',
    place: 'Gehlberg, Zella-Mehlis, Oberhof, Suhl, Schmiedefeld am Rennsteig · Thuringian Forest, Germany',
    why: 'A single ring of forest roads in spruce country with almost no main road (4 %): two long real climbs of 10.5 km (412 m) and 10.3 km (259 m) and a short rise of 2.5 km. The old loop’s eight short ramps come from the planned profile. The ground is much hillier than the old Eifel plan (821 m against 232 m). The first version had three out-and-back spurs; this one is a plain ring: no road ridden twice.',
    checks: ['No road ridden twice, no crossing and no dead end (checked on the road line).', 'The Eifel itself (Rursee) was routed: 75 km, 53 % main road. Dropped.', 'Steepest 500 m is 8.7 %.'],
  },
  {
    old: 'flanders', key: 'bavarian2', land: 'spruce', name: null,
    place: 'Zwiesel and Bodenmais · Bavarian Forest, Germany (the far side was routed toward Regen)',
    why: 'Forest lanes with one steady real climb of 2.5 km at 5.2 % and short rises between. Only the start is exactly on the line: Bodenmais is within 900 m and the third waypoint (toward Regen) was not reached, so the rest of the line is the router’s choice. The six steep bergs of the old loop come from the planned profile. The short stem at the start of the first version (0.6 km ridden out and back) is cut.',
    checks: ['The far side of the loop is not checked turn by turn.', '36 % main road.', 'No road ridden twice, no crossing and no dead end (checked on the road line).'],
  },
  {
    old: 'dunes', key: 'fvr-a', land: 'desert', name: null,
    place: 'La Oliva, Puerto del Rosario and the villages of the northern interior · Fuerteventura, Canary Islands, Spain',
    why: 'A dry, bare island loop in the north of Fuerteventura: 41.2 km against 40.0 km, a single ring with no road ridden twice and no spike. The first version ran out to the port of Corralejo and back by two parallel roads, which showed as a long needle: the ring now stays in the open interior. The real land rolls more than the old plan (15 to 386 m, three gentle real climbs of 2.2, 6.3 and 8.6 km at about 3 %), so the old loop’s one rim climb (3 km, 3.6 %) and its flats come from the planned profile. The real land here is open plain: the canyon walls of the Desert look (see below) come from the game world, not from the real land.',
    checks: ['24 % main road; paved all the way; no road ridden twice, no crossing, no needle (checked on the road line).', 'If you would rather have a real road inside a real canyon, say so: Sedona and the Verde Valley were routed, but the lines went out and back on the same roads and 14 % was unpaved. Dropped.'],
  },
  {
    old: 'condroz', key: 'peak-safe', land: 'grass', name: 'Gritstone Circuit',
    place: 'Hathersage, Castleton, Winnats Pass, Peak Forest, Tideswell, Eyam · Peak District, England',
    why: 'Open grass and gritstone moor, four real climbs in 42 km: the same size of loop as the old one (40.7 km), with more real climbing (573 m against 229 m). Only 3 % main road.',
    checks: ['Steepest 500 m is 15.9 %, right at the cap: Winnats Pass is steeper than that in real life and would be capped.', 'Traffic keeps left in England.', '8 % path and 4 % unpaved (the router’s safe-bike profile): check.'],
  },
  {
    old: 'limburg', key: 'limburg-r', land: 'grass', name: 'Wall Lanes',
    place: 'Bocholtz, Voerendaal, Klimmen, Valkenburg, Margraten, Sint Geertruid, Noorbeek, Hombourg, Vaals · South Limburg, Netherlands (and the Belgian border villages)',
    why: 'The rolling hill country of the south of the Netherlands: farmland and quiet lanes with no main road, between 68 m and 268 m. Its own climbs are short and gentle (four of 1.1 to 3.7 km, steepest 500 m is 9.3 %); the old loop’s ten walls of 0.5 km at 8.5 to 9.5 % come from the planned profile. The first version went 3 km out and back along the same valley, which looked like a dead end: this one is a single ring.',
    checks: ['No road ridden twice, no crossing and no dead end (checked on the road line); no overlap with a road already in the game.', '6 % cycle path and 4 % unpaved.', 'Another try, the Flemish Ardennes (61 km), had a worse ground fit (47 %) and 17 % path.'],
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

/** Loops that are not replaced: shown with their old top view and side view. */
export const STAYS = [
  {
    old: 'lake', land: 'green',
    why: 'You like how Mirror Lake circles round the lake, so it stays as it is: the same road, the same side view, nothing to build. Real lake laps were tried for it (Lac de Paladru, Pfäffikersee, Fuschlsee, Irrsee, Staffelsee, Lago di Pusiano, Lago di Annone, Baldeggersee), but the real roads keep back from the water or run on cycle paths, so none rides as close to the lake as this one.',
  },
];
