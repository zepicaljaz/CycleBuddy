import * as THREE from 'three';
import { climbHairpinFence } from '../routes/regions';
import type { Climb, Route } from '../routes/route';
import { nearWork, ROUTE_DS, WORK_APPROACH } from '../routes/route';
import { wallStones } from '../routes/stone';
import { lerp, mulberry32, smoothstep } from '../util/math';
import { buildWaterfront, placeMappedLakeBoats } from './boats';
import { buildClimbFurniture, isBigClimb, raceGraffiti, type RoadWriting } from './climbs';
import { placeLakeIsland } from './island';
import { placeAlpineHotel } from './alpineHotel';
import { placeModernHotel } from './modernHotel';
import { ventouxAntennaGroup } from './ventouxAntenna';
import { placePorchChapel } from './porchChapel';
import { summitMastGroup } from './summitMasts';
import { placeAlpineRestaurants } from './alpineRestaurant';
import { placeBolaDelMundo } from './bolaDelMundo';
import { placeAlpeDHuez } from './alpeDHuez';
import { placeBonette } from './bonette';
import { placeBelvedere } from './belvedere';
import { placeChalets } from './chalets';
import { placeCovadonga } from './covadonga';
import { placeGrappa } from './grappa';
import { placeRouteLandmarks } from './routeLandmarks';
import { placePasiega } from './pasiega';
import { placeSanPellegrinoValles, placeValleRestaurant } from './sanPellegrinoValles';
import { placeSkiJumps } from './skiJumps';
import { placeMappedLandmarks } from './landmarks';
import { buildFarms, placeMotorhomes } from './farms';
import { concreteFooting, concreteParapet, fencePost, fenceSpan, guardrailBeam, guardrailPost, postLeg, LANE_WALL, laneWall, stoneFooting, stoneParapet, stoneWall, timberRailBeam, timberRailPost, woodPost, woodRails } from './fences';
import { addFlagMotion, colored, flagPole, nationFlag } from './models';
import { Crowd, peopleTime } from './people';
import { clearLanes, planLanes, RoadsideRunners, type Lane, type LanePoint } from './roadsideRunners';
import { pickSpectator, spectatorPerson, type SpectatorKind } from './spectators';
import { Props } from './props';
import type { RealTownHouses } from '../routes/types';
import { buildSettlements, type Signal } from './settlement';
import { buildMappedPlaces } from './mappedPlaces';
import { buildRetainingWalls, stoneOf } from './retainingWallMesh';
import { movedRuns, planRetainingWalls, wallFaces, wallFeet, type RetainingWalls } from './retainingWalls';
import { homesOf } from './mappedHomes';
import { planTrim, type RoadTrim } from './roadTrim';
import { portalViews } from './roadWorks';
import { Site, styleFor } from './site';
import { buildSideBridges } from './sideBridges';
import { buildSideRoads, keepPropsOff, occupySideRoads, planSideRoads } from './sideRoads';
import type { RoadOpening } from './roadMarks';
import { type RoadBeside, asphaltReach, rightVector } from './road';
import { ChunkBuilder } from './terrainChunk';
import { ROAD_HALF_WIDTH, type TerrainField } from './terrainField';
import { textTexture } from './textures';
import { countrysideOf, realSignStyle } from '../routes/countryside';
import { hasRealObjects, realObjectsOf } from '../routes/real/objects';
import { buildCrags, planCrags } from './crags';
import { houseLook } from './houseLooks';
import { DesertRocks, planDesertRocks } from './desertRocks';
import { Fields, planFields } from './fields';
import { Hayracks, planHayracks } from './hayracks';
import { placePoleLines } from './poleLines';
import { PowerLines, planPowerLines } from './powerLines';
import { planRailways, Railways } from './railway';
import { placeRealObjects } from './realObjects';
import { buildRouteSigns, planRouteSigns, signRules, type RouteSigns } from './routeSigns';
import { planVineyards, Vineyards } from './vineyards';
import { planWindFarm, WindTurbines } from './windTurbines';
import { keepOffStations, SkiLifts } from './skiLifts';

function placeOnRoute(route: Route, idx: number, lateral: number) {
  const [rx, rz] = rightVector(route, idx);
  return { x: route.x[idx] + rx * lateral, z: route.z[idx] + rz * lateral };
}

export interface Junction {
  idx: number;
  side: -1 | 1;
  /** A generated spur's length; 0 for a real side road (drawn by sideRoads.ts, not here). */
  length: number;
  /** A real side road: half its width, metres (the gap it needs in rails and pavements). */
  half?: number;
  /** Set where a spur crosses a river: the water's stretch (m out) and the road's level deck. */
  river?: { from: number; to: number; water: number; y: (d: number) => number };
}

export interface Scenery {
  group: THREE.Group;
  /** Traffic light stop lines in the towns. */
  signals: Signal[];
  /** Circles (x, z, r) where trees must not grow. */
  clear: Float32Array;
  /** Paved shelves the terrain mesh must not rise through. See FieldInput.pads. */
  pads: Float32Array;
  /** The walls' footprints, for the ground under them. See FieldInput.walls. */
  underlay: Float32Array;
  /** Buildings and parked vehicles the camera must stay outside of. */
  solids: Float32Array;
  /** Stone retaining walls on the hairpins' banks. The camera and the crowd stay off them. */
  walls: RetainingWalls;
  /** The map from this 7.6 m layout to a narrower road (roadTrim.ts), null on a road of full width. World applies it. */
  trim: RoadTrim | null;
  /** Walls and slopes beside a narrower road, for its shoulder (`buildRoad`). */
  beside: RoadBeside | null;
  /** The side roads the ground is levelled under (TerrainField.setSideRoads); empty without any. */
  sideRoads: Float32Array;
  /** Rock faces the ground rises behind (TerrainField.setCrags); empty without any. */
  cragGround: Float32Array;
  /** How the ridden road's own lines are painted per sample (sideRoads.ts MARK_*), on real routes. */
  roadMarks: Uint8Array | null;
  /** Where a side road's mouth takes over the ridden road's shoulder (road.ts). */
  roadOpenings: RoadOpening[];
  update(dt: number, eye: THREE.Vector3): void;
}

/**
 * Villages, side roads, fences, guardrails, kilometre signs and arches along the route.
 * A corridor keeps the fences and guardrails and skips villages, side roads and arches,
 * for a short homepage excerpt that should stay an empty valley.
 */
export function buildScenery(route: Route, field: TerrainField, towns: TownSpan[] = planTowns(route), corridor = false, writing?: RoadWriting): Scenery {
  const group = new THREE.Group();
  group.name = 'scenery';
  const props = new Props();
  // A real route draws its real side roads (OpenStreetMap) instead of the generated spurs. They
  // level the ground under them first, so everything placed after stands on that ground.
  // A route with a side-road file keeps to it even when it lists no roads (only the main roads
  // are drawn): no generated spurs there.
  const mapped = !!route.def.sideRoads;
  const sidePlan = !corridor && (route.def.sideRoads?.length || route.def.sideRings?.length) ? planSideRoads(route, field) : null;
  // Nothing stands on a side road's asphalt or a mouth's surface: lamps, bins, parked cars, hedges.
  if (sidePlan) keepPropsOff(props, field);
  const spurs = corridor || sidePlan || mapped ? [] : planJunctions(route, field);
  const riverRoads = levelRiverRoads(route, field, spurs);
  // Every place a road joins: the spurs and the real side roads. Rails, fences, pavements and
  // farms leave these open.
  const junctions: Junction[] = sidePlan ? sidePlan.junctions.map((j) => ({ idx: j.idx, side: j.side, length: 0, half: j.half })) : spurs;
  let signals: Signal[] = [];
  let solids: Scenery['solids'] = new Float32Array(0);
  let site: Site | null = null;
  // The ground levelled under side roads (and railways, below), for the field and the workers.
  let levelled: Float32Array = sidePlan ? sidePlan.field : riverRoads;
  // Countryside objects (docs/WORLD_OBJECTS.md): a real road gets only what OSM maps beside it.
  const real = hasRealObjects(route.def.id) ? realObjectsOf(route.def.id) : null;
  const realRoad = hasRealObjects(route.def.id);
  const cs = realRoad ? {} : countrysideOf(route.def);
  const country = { group: new THREE.Group(), update: [] as ((dt: number, eye: THREE.Vector3) => void)[] };
  country.group.name = 'countryside';
  let signs: RouteSigns | null = null;
  // Where a landmark draws the ground beside the asphalt itself (belvedere.ts).
  let ownVerge: RoadOpening[] = [];
  // Rock faces at the road's edge, before anything is built: the ground rises behind them, and
  // nothing is put inside one (they also take no rail, and nothing grows in them).
  const spec = route.def.scenery.crags;
  const crags = spec && !corridor ? planCrags(route, field, spec, (s) => coversTown(towns, s, 25)) : null;
  const cragGround = crags?.ground ?? new Float32Array(0);
  field.setCrags(cragGround);
  if (cragGround.length) {
    const before = props.keepOff;
    props.keepOff = (x, y, z) => field.inCrag(x, z) || !!before?.(x, y, z);
  }
  if (!corridor) {
    group.add(buildJunctions(route, field, spurs));
    site = new Site(route, field, props, styleFor(route));
    if (sidePlan) occupySideRoads(site, sidePlan);
    if (sidePlan) buildSideBridges(site, sidePlan);
    for (const run of crags?.runs ?? []) {
      for (const st of run.st) site.reserveStrip(st.i * ROUTE_DS, st.i * ROUTE_DS + 2, ROAD_HALF_WIDTH + st.gap - 0.2, ROAD_HALF_WIDTH + st.gap + 8, run.side);
    }
    // No house, car park or hut in a tunnel's cutting or against a bridge.
    for (const w of route.works) {
      const pad = w.kind === 'tunnel' || w.kind === 'gallery' ? WORK_APPROACH : w.kind === 'toll' ? 10 : 4;
      for (const side of [-1, 1]) site.reserveStrip(w.from - pad, w.to + pad, ROAD_HALF_WIDTH, ROAD_HALF_WIDTH + 24, side);
    }
    for (const j of spurs) {
      const js = j.idx * ROUTE_DS;
      site.occupyStrip(js - 3.6, js + 3.6, ROAD_HALF_WIDTH, ROAD_HALF_WIDTH + j.length + 1, j.side, 0.5);
    }
    // A railway before anything is built: it levels its bed and keeps its corridor.
    const rail = planRailways(site, cs, real, spurs);
    if (rail.records.length) {
      const all = new Float32Array(levelled.length + rail.records.length);
      all.set(levelled);
      all.set(rail.records, levelled.length);
      levelled = all;
      field.setSideRoads(levelled);
    }
    const railways = new Railways(site, rail.paths);
    country.group.add(railways.group);
    country.update.push((dt, eye) => railways.update(dt, eye));
    placeGrappa(site);
    placeRouteLandmarks(site);
    placeSanPellegrinoValles(site);
    placeValleRestaurant(site);
    placeSkiJumps(site);
    // Before the lift stations claim their ground: the Maison de l'Alpe stands right beside one.
    const passage = placeAlpeDHuez(site);
    if (real?.lifts) keepOffStations(props, real.lifts);
    const gaps = railways.roadGaps();
    // Before the towns: the street is built around a chapel that spans the road.
    const porch = placePorchChapel(site);
    if (porch) for (const side of [-1, 1]) gaps[side].push(porch);
    if (passage) for (const side of [-1, 1]) gaps[side].push(passage);
    signals = buildSettlements(site, towns, junctions, undefined, gaps);
    // Mapped houses that stand apart from any town of the route (Jasna on Vršič, Huez below the resort); a town's own are placed with it.
    // After the country houses, so those stay where they were.
    for (const t of route.def.track?.places?.chalets ?? []) if (!towns.some((q) => q.name === t.town)) placeChalets(site, t.town);
    const fields = new Fields(site);
    // With every real building on the map (mappedHomes.ts) its farms are among them.
    if (!homesOf(route)) buildFarms(site, towns, junctions, realRoad ? undefined : fields, cs.crops, realRoad);
    site.mark('after farms');
    // A road walled in by rock has no room to park a motorhome beside it.
    if (!spec || spec.openRoad || spec.open) placeMotorhomes(site, route.climbs);
    buildWaterfront(site);
    placeMappedLakeBoats(site);
    placeLakeIsland(site);
    placeAlpineHotel(site);
    placeModernHotel(site);
    placeCovadonga(site);
    placeBolaDelMundo(site);
    placeBonette(site);
    ownVerge = placeBelvedere(site);
    placePasiega(site);
    placeAlpineRestaurants(site);
    // After everything hand-placed, so a mapped hut never lands on a pass restaurant or hotel.
    placeMappedLandmarks(site);
    // The countryside: pylons and turbines first (tall, few), then what covers ground.
    const lines = new PowerLines(site);
    const turbines = new WindTurbines(site);
    const lifts = new SkiLifts(site);
    const racks = new Hayracks(site);
    const vines = new Vineyards(site);
    const rocks = new DesertRocks(site);
    // Before the fields and lifts, like the pylons: the poles keep their feet clear.
    if (real?.poleLines) country.group.add(placePoleLines(site, real.poleLines.map((l) => l.poles)));
    if (real) placeRealObjects(real, { fields, vines, racks, lines, turbines, lifts });
    else if (!realRoad) {
      planPowerLines(site, lines, towns, cs);
      planWindFarm(site, turbines, cs);
      planDesertRocks(site, rocks, towns, cs);
      planVineyards(site, vines, towns, cs);
      planHayracks(site, racks, towns, cs);
      planFields(site, fields, towns, junctions, cs);
    }
    country.group.add(lines.build(), lifts.build(), turbines.build(), racks.build(), vines.build(), rocks.build(), fields.build());
    country.update.push((dt, eye) => {
      lines.update(eye);
      lifts.update(dt, eye);
      turbines.update(dt, eye);
      racks.update(eye);
      vines.update(eye);
      rocks.update(eye);
      fields.update(eye);
    });
    // Road signs last: they take the spots left at the verge.
    const style = route.def.track ? realSignStyle(real?.country ?? undefined) : null;
    signs = buildRouteSigns(planRouteSigns(site, towns, spurs, real, signRules(cs, realRoad ? style : null), rail.paths.flatMap((p) => p.crossings ?? [])));
    country.group.add(signs.group);
    solids = site.boxes();
  }
  // Walls last, round everything that is built, and before the clearings: nothing grows on them.
  const built = site;
  const walls = planRetainingWalls(route, field, built ? (x, z) => !built.free(x, z, 0, 1.6, 1.6) : undefined);
  const wallCircles = walls.clearings();
  for (let i = 0; i < wallCircles.length; i += 3) props.clearing(wallCircles[i], wallCircles[i + 1], wallCircles[i + 2]);
  const views = portalViews(route, field);
  for (let i = 0; i < views.length; i += 3) props.clearing(views[i], views[i + 1], views[i + 2]);
  if (crags) {
    for (let i = 0; i < crags.clearings.length; i += 3) props.clearing(crags.clearings[i], crags.clearings[i + 1], crags.clearings[i + 2]);
  }
  const stones = wallStones(route.def);
  const tint = new ChunkBuilder(field, route.def.seed);
  // Where the real road is narrower, how all this moves in to it (world.ts does the moving).
  const trim = route.trim
    ? planTrim(route, asphaltReach(route), [...wallFaces(route, walls), ...(crags?.runs ?? []).flatMap((run) => run.st.map((st) => ({ i: st.i, side: run.side, gap: st.gap })))])
    : null;
  const runs = trim ? movedRuns(route, walls, trim) : walls.runs;
  const stonework = buildRetainingWalls({ runs }, (x, y, z) => tint.faceColor(x, y, z, 1, 1, 0.5), (bend) => stoneOf(stones, bend, route.def.seed));
  group.add(stonework.group);
  const underlay = walls.underlay();
  field.setWalls(underlay);
  const clear = Float32Array.from(props.clear);
  field.setClearings(clear);
  const pads = field.padData();
  // After the walls and pads: the ribbons lie on the ground as it will be drawn.
  const sideRoads = sidePlan ? buildSideRoads(route, field, sidePlan) : null;
  if (sideRoads) group.add(sideRoads.group);
  const roadside = planRoadsideFences(route, junctions, towns, field);
  // The set runs win (SceneryDef.fixes.railsFirst): over a hairpin's own rail and the climb's stone blocks.
  let setRails: Uint8Array[] | undefined;
  if (route.def.scenery.fixes?.railsFirst) {
    for (const run of roadsideRuns(route)) {
      for (const si of [0, 1]) {
        if (run.side && run.side > 0 !== si > 0) continue;
        for (let i = run.a; i <= run.b; i++) if (roadside[si][i]) roadside[si][i] = run.kind | CONFIGURED;
      }
    }
    setRails = roadside.map((m) => m.map((v) => (v & CONFIGURED ? 1 : 0)));
  }
  const furniture = corridor ? null : buildClimbFurniture(route, field, writing, setRails);
  // A bridge has its parapets and a tunnel its walls: no fence in them or in a portal's cutting.
  if (route.work) {
    for (let i = 0; i < route.count; i++) {
      if (route.work[i]) roadside[0][i] = roadside[1][i] = 0;
    }
  }
  const overDrops = route.def.scenery.railOverDrops;
  // A climb's stone walls already guard that side of the road: no second barrier on top.
  if (furniture && !overDrops) {
    for (const si of [0, 1]) for (let i = 0; i < route.count; i++) if (furniture.walls[si][i]) roadside[si][i] = 0;
  }
  // A rail where the rules would lay stone blocks; a configured run (timber, steel) stays as it is.
  if (furniture && overDrops) {
    for (const si of [0, 1]) {
      const rail = Uint8Array.from(furniture.walls[si], (w, i) => (w ? (i * ROUTE_DS < overDrops.woodFrom ? FENCE_METAL : FENCE_WOOD) : 0));
      const none = new Uint8Array(route.count);
      dilateFence(rail, none, (i) => !route.work?.[i], 4);
      cullShortFence(rail, none, 8);
      for (let i = 0; i < route.count; i++) if (rail[i] && !route.work?.[i] && !(roadside[si][i] & CONFIGURED)) roadside[si][i] = rail[i] | CONFIGURED;
    }
  }
  if (crags) {
    for (const si of [0, 1]) for (let i = 0; i < route.count; i++) if (crags.covered[si][i]) roadside[si][i] = 0;
    group.add(buildCrags(route, field, crags));
  }
  // Set stretches (SceneryDef.fixes.rails): a wooden or metal rail or a stone parapet and no other, or only the stone blocks
  // the climb furniture has already put there.
  for (const rail of route.def.scenery.fixes?.rails ?? []) {
    const si = rail.side > 0 ? 1 : 0;
    for (let i = Math.round(rail.from / ROUTE_DS); i < Math.round(rail.to / ROUTE_DS) && i < route.count; i++) {
      roadside[si][i] = rail.kind === 'blocks' || rail.kind === 'none' ? 0 : RUN_KIND[rail.kind] | CONFIGURED | SET;
    }
  }
  const fences = buildFences(route, field, junctions, towns, roadside);
  const roadsideFences = buildRoadsideFences(route, field, junctions, towns, roadside, site?.openings);
  group.add(fences, roadsideFences);
  const cells = [...fenceCells(fences), ...fenceCells(roadsideFences)];
  if (furniture) {
    group.add(furniture.group);
    group.add(buildArches(route, field));
    // No crowd barriers where the summit is a narrow rock cutting.
    if (!crags || spec?.openRoad || spec?.open) group.add(buildCrowds(route, junctions, field, spec?.open ? crags?.covered : undefined));
  }
  group.add(buildMappedPlaces(route, field, site));
  const antenna = ventouxAntennaGroup(route, field);
  if (antenna) group.add(antenna);
  const masts = summitMastGroup(route, field);
  if (masts) group.add(masts);
  group.add(props.build(), country.group);
  const countryUpdate = country.update;
  return {
    group,
    signals,
    clear,
    pads,
    underlay,
    cragGround,
    solids,
    walls,
    trim,
    beside: trim ? { feet: wallFeet(route, runs), bank: trim.data.bank } : null,
    sideRoads: levelled,
    roadMarks: sidePlan ? sidePlan.marks : null,
    roadOpenings: [...(sidePlan ? sidePlan.openings : []), ...ownVerge],
    update: (dt, eye) => {
      props.update(dt, eye);
      stonework.update(eye);
      cullFences(cells, eye);
      sideRoads?.update(eye);
      for (let i = 0; i < countryUpdate.length; i++) countryUpdate[i](dt, eye);
      signs?.update(eye);
    },
  };
}

export function planJunctions(route: Route, field: TerrainField): Junction[] {
  const rng = mulberry32(route.def.seed + 17);
  const out: Junction[] = [];
  const water = route.def.scenery.waterLevel;
  const treeline = route.def.scenery.treeline;
  const noSpurs = route.def.scenery.fixes?.noSpurs;
  let s = 700;
  while (s < route.length - 500) {
    const idx = Math.min(route.count - 1, Math.floor(s / ROUTE_DS));
    const ahead = Math.min(route.count - 1, idx + 20);
    const behind = Math.max(0, idx - 20);
    const dot = route.tx[ahead] * route.tx[behind] + route.tz[ahead] * route.tz[behind];
    const gentle =
      Math.abs(route.grade[idx]) < 0.045 &&
      Math.abs(route.grade[ahead]) < 0.06 &&
      Math.abs(route.grade[behind]) < 0.06;
    const clear = route.hairpin[idx] === 0 && route.hairpin[ahead] === 0 && route.hairpin[behind] === 0 && !nearWork(route, idx, 40);
    if (dot > 0.92 && gentle && clear && route.y[idx] < treeline - 60) {
      const sides: Array<-1 | 1> = rng() < 0.28 ? [-1, 1] : [rng() < 0.5 ? -1 : 1];
      let placed = false;
      for (const side of sides) {
        let length = 42 + rng() * 50;
        // A road that meets a river goes on until it is well over on the other bank (bridged).
        const wet = riverSpan(route, field, idx, side, length + 72);
        if (wet && wet.from < length + 12) length = Math.max(length, wet.to + 30);
        const far = placeOnRoute(route, idx, side * (ROAD_HALF_WIDTH + length));
        const yFar = field.heightAt(far.x, far.z);
        const slope = Math.abs(yFar - route.y[idx]) / length;
        const clearOfRoad = field.roadDistance(far.x, far.z) > 16;
        // Never into a lake; a river is bridged, and the road ends on the far bank.
        const dry = (water === null || yFar > water + 1.5) && !field.overWater(far.x, far.z);
        const kept = noSpurs?.some((q) => q.side === side && s >= q.from && s <= q.to);
        if (slope < 0.14 && clearOfRoad && dry && !kept) {
          out.push({ idx, side, length });
          placed = true;
        }
      }
      s += placed ? 1900 + rng() * 2400 : 320;
    } else {
      s += 180;
    }
  }
  return out;
}

/** Height of a side road: flush with the asphalt at the join, then down onto open ground. */
function spurHeight(routeY: number, terrainY: number, d: number, length: number): number {
  const t = smoothstep(ROAD_HALF_WIDTH, ROAD_HALF_WIDTH + length, d);
  return lerp(routeY + 0.06, Math.max(terrainY + 0.4, routeY - 0.15), t);
}

/** Where the side road from sample `idx` is over a river: metres from the centre line, or null. */
export function riverSpan(route: Route, field: TerrainField, idx: number, side: number, length: number): { from: number; to: number; water: number } | null {
  const [rx, rz] = rightVector(route, idx);
  let from = 0, to = 0, water = -Infinity;
  for (let d = ROAD_HALF_WIDTH; d <= ROAD_HALF_WIDTH + length; d += 1.5) {
    const y = field.riverLevel(route.x[idx] + rx * d * side, route.z[idx] + rz * d * side, 2);
    if (y === null) {
      if (from) break;
      continue;
    }
    from ||= d;
    to = d;
    water = Math.max(water, y);
  }
  return from ? { from, to, water } : null;
}

const DECK_STONE = new THREE.Color(0x9a958a);
const DECK_WOOD = new THREE.Color(0x8a6a45);

/**
 * The side road from sample `idx` that meets a river runs level with the ridden road over it;
 * past the far bank it eases down to the ground. Returns the deck's height at `d` m out.
 */
export function riverRoadHeight(route: Route, field: TerrainField, idx: number, side: number, length: number, wet: { to: number }): (d: number) => number {
  const [rx, rz] = rightVector(route, idx);
  const ground = (d: number) => field.heightAt(route.x[idx] + rx * d * side, route.z[idx] + rz * d * side);
  const level = route.y[idx] + 0.06;
  const off = wet.to + 3, end = ROAD_HALF_WIDTH + length;
  const endY = ground(end) + 0.15;
  return (d) => (d <= off ? level : Math.max(lerp(level, endY, smoothstep(off, end, d)), ground(d) + 0.08));
}

/**
 * Level the ground under the side roads that cross a river, so they run flat from the junction to
 * the bank (the river is cut through afterwards). Returns the data the terrain workers need too.
 */
export function levelRiverRoads(route: Route, field: TerrainField, junctions: Junction[]): Float32Array {
  const data: number[] = [];
  for (const j of junctions) {
    const wet = riverSpan(route, field, j.idx, j.side, j.length);
    if (!wet) continue;
    // Worked out on the ground as it is now, before it is levelled.
    const y = riverRoadHeight(route, field, j.idx, j.side, j.length, wet);
    j.river = { ...wet, y };
    const [rx, rz] = rightVector(route, j.idx);
    const points: number[] = [];
    for (let d = ROAD_HALF_WIDTH; ; d = Math.min(ROAD_HALF_WIDTH + j.length, d + 3)) {
      points.push(route.x[j.idx] + rx * d * j.side, y(d), route.z[j.idx] + rz * d * j.side);
      if (d >= ROAD_HALF_WIDTH + j.length) break;
    }
    // [points, half width, fade, x, y, z, …] per road, as TerrainField.setSideRoads takes it.
    data.push(points.length / 3, 3.4, 6, ...points);
  }
  const out = new Float32Array(data);
  if (out.length) field.setSideRoads(out);
  return out;
}

/** A thin deck with piers where a side road crosses a river, and a wooden fence on both sides. */
function riverRoadParts(
  parts: { m: THREE.Matrix4; color: THREE.Color }[],
  at: (d: number) => THREE.Vector3,
  wet: { from: number; to: number; water: number },
): void {
  const along = new THREE.Vector3(), across = new THREE.Vector3(), up = new THREE.Vector3();
  const box = (color: THREE.Color, a: THREE.Vector3, b: THREE.Vector3, lat: number, rise: number, h: number, w: number) => {
    along.subVectors(b, a);
    const len = along.length();
    along.normalize();
    across.set(-along.z, 0, along.x).normalize();
    up.crossVectors(across, along);
    const m = new THREE.Matrix4().makeBasis(along, up, across);
    m.setPosition(a.clone().add(b).multiplyScalar(0.5).addScaledVector(across, lat).addScaledVector(up, rise));
    parts.push({ m: m.scale(new THREE.Vector3(len + 0.05, h, w)), color });
  };
  const from = wet.from - 3, to = wet.to + 3;
  const pieces = Math.max(1, Math.ceil((to - from) / 2));
  for (let k = 0; k < pieces; k++) {
    const a = at(from + ((to - from) * k) / pieces), b = at(from + ((to - from) * (k + 1)) / pieces);
    box(DECK_STONE, a, b, 0, -0.23, 0.36, 6);
    for (const lat of [-2.85, 2.85]) {
      box(DECK_WOOD, a, b, lat, 0.95, 0.12, 0.08);
      box(DECK_WOOD, a, b, lat, 0.55, 0.12, 0.08);
      // A post at the start of each piece, and one to close the run.
      for (const p of k === pieces - 1 ? [a, b] : [a]) {
        const q = p.clone().addScaledVector(across, lat);
        parts.push({ m: new THREE.Matrix4().makeScale(0.14, 1.1, 0.14).setPosition(q.x, q.y + 0.5, q.z), color: DECK_WOOD });
      }
    }
  }
  // Piers under the deck: one at each bank, one in the middle of a wide river.
  for (const d of to - from > 22 ? [wet.from, (wet.from + wet.to) / 2, wet.to] : [wet.from, wet.to]) {
    const top = at(d), h = Math.max(0.5, top.y - wet.water + 1.5);
    const m = new THREE.Matrix4().lookAt(at(d + 1).setY(top.y), top, new THREE.Vector3(0, 1, 0));
    m.setPosition(top.x, top.y - 0.35 - h / 2, top.z);
    parts.push({ m: m.scale(new THREE.Vector3(5.2, h, 0.8)), color: DECK_STONE });
  }
}

function buildJunctions(route: Route, field: TerrainField, junctions: Junction[]): THREE.Group {
  const group = new THREE.Group();
  if (!junctions.length) return group;
  const pos: number[] = [];
  const col: number[] = [];
  const asphalt = new THREE.Color(0x6a6866);
  const line = new THREE.Color(0xe9e6dc);
  const pushQuad = (a: number[], b: number[], c: number[], d: number[], color: THREE.Color) => {
    const ux = b[0] - a[0];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vz = c[2] - a[2];
    const up = uz * vx - ux * vz >= 0;
    const verts = up ? [a, b, c, b, d, c] : [a, c, b, c, d, b];
    for (const v of verts) {
      pos.push(v[0], v[1], v[2]);
      col.push(color.r, color.g, color.b);
    }
  };

  const bridges: { m: THREE.Matrix4; color: THREE.Color }[] = [];
  for (const j of junctions) {
    const idx = j.idx;
    const [rx, rz] = rightVector(route, idx);
    const tx = route.tx[idx];
    const tz = route.tz[idx];
    const halfW = 2.7;
    const steps = Math.max(4, Math.ceil(j.length / 4));
    const corner = (d: number, w: number, y: number) => [
      route.x[idx] + rx * d * j.side + tx * w,
      y,
      route.z[idx] + rz * d * j.side + tz * w,
    ];
    const wet = j.river;
    const groundAt = (d: number) => field.heightAt(route.x[idx] + rx * d * j.side, route.z[idx] + rz * d * j.side);
    const yAt = wet?.y ?? ((d: number) => spurHeight(route.y[idx], groundAt(d), d, j.length));
    if (wet) riverRoadParts(bridges, (d) => new THREE.Vector3(route.x[idx] + rx * d * j.side, yAt(d), route.z[idx] + rz * d * j.side), wet);
    for (let k = 0; k < steps; k++) {
      const d0 = ROAD_HALF_WIDTH + (j.length * k) / steps;
      const d1 = ROAD_HALF_WIDTH + (j.length * (k + 1)) / steps;
      pushQuad(corner(d0, -halfW, yAt(d0)), corner(d0, halfW, yAt(d0)), corner(d1, -halfW, yAt(d1)), corner(d1, halfW, yAt(d1)), asphalt);
    }
    const stop = ROAD_HALF_WIDTH + 1.5;
    const yStop = yAt(stop) + 0.025;
    pushQuad(
      corner(stop, -halfW + 0.35, yStop),
      corner(stop, halfW - 0.35, yStop),
      corner(stop + 0.4, -halfW + 0.35, yStop),
      corner(stop + 0.4, halfW - 0.35, yStop),
      line,
    );
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geom.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geom,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0,
      envMapIntensity: 0.4,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
  );
  mesh.receiveShadow = true;
  group.add(mesh);

  if (bridges.length) {
    const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.95 }), bridges.length);
    boxes.name = 'river-bridges';
    bridges.forEach((b, i) => {
      boxes.setMatrixAt(i, b.m);
      boxes.setColorAt(i, b.color);
    });
    boxes.castShadow = true;
    boxes.receiveShadow = true;
    boxes.computeBoundingSphere();
    group.add(boxes);
  }

  // The give-way sign at each junction is planned with the other signs (routeSigns.ts); the
  // blank white boards that stood here had no face (Domen, 2026-12-16).
  return group;
}

function nearJunction(junctions: Junction[], idx: number, side: number, samples: number): boolean {
  for (const j of junctions) {
    const reach = j.half === undefined ? samples : samples + Math.ceil(j.half / ROUTE_DS);
    if (j.side === side && Math.abs(j.idx - idx) <= reach) return true;
  }
  return false;
}

export interface TownSpan {
  s0: number;
  s1: number;
  name: string;
  /** A real town's mapped houses, positions from `mid` (real roads, src/routes/real/towns/). */
  real?: RealTownHouses;
  /** Where the real town's middle is on the route (its positions are measured from here). */
  mid?: number;
  /** Goes on past the lap's start line as another span of the same name: no name board there. */
  joined?: boolean;
  /** A mountain village (planned loops), see `TownDef.village`. */
  village?: boolean;
}

export const TOWN_NAMES = ['Aldeno', 'Brenta', 'Colle Verde', 'Lago', 'Monteluce', 'Osteria', 'Rivamonte', 'San Pietro', 'Valdora', 'Ponte'];

function coversTown(towns: TownSpan[], s: number, pad = 0): boolean {
  return towns.some((t) => s >= t.s0 - pad && s <= t.s1 + pad);
}

function townSpans(route: Route, named: { section: number; along: number; length: number; name: string; real?: RealTownHouses; village?: boolean }[] | undefined): TownSpan[] {
  if (!named?.length) return [];
  const spans: TownSpan[] = named.map((t) => {
    const centre = (route.sectionStart[t.section] ?? 0) + t.along;
    const half = t.length / 2;
    let s0 = centre - half;
    let s1 = centre + half;
    if (s0 < 0) {
      s1 -= s0;
      s0 = 0;
    }
    if (s1 > route.length) {
      s0 = Math.max(0, s0 - (s1 - route.length));
      s1 = route.length;
    }
    // A village set to start further up (SceneryDef.fixes.townFrom): its houses keep their places round the same middle.
    const from = route.def.scenery.fixes?.townFrom?.[t.name];
    if (from !== undefined && from < s1) s0 = from;
    return t.real ? { s0, s1, name: t.name, real: t.real, mid: centre } : { s0, s1, name: t.name, ...(t.village ? { village: true } : {}) };
  });
  for (const a of spans) if (a.s0 < 1) for (const b of spans) if (b !== a && b.name === a.name && b.s1 > route.length - 1) a.joined = b.joined = true;
  return spans;
}

/** Two or three valley streets the road actually passes through. Named extras are added on top. */
/**
 * Route samples in or near a town (24 m past each end): the field keeps the road's bench flat
 * through them. A real road comes back down the same way it went up and the town is planned on
 * the way up, so the way down through the same streets is marked too, or trees would grow in
 * them wherever the descent happens to be the nearest road sample.
 */
export function townMask(route: Route, towns: TownSpan[]): Uint8Array {
  const town = new Uint8Array(route.count);
  for (const span of towns) {
    const a = Math.max(0, Math.floor((span.s0 - 24) / ROUTE_DS));
    const b = Math.min(route.count - 1, Math.ceil((span.s1 + 24) / ROUTE_DS));
    for (let i = a; i <= b; i++) town[i] = 1;
  }
  if (!route.def.track) return town;
  const cell = 16;
  const keyOf = (x: number, z: number) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  const cells = new Set<string>();
  for (let i = 0; i < route.count; i++) if (town[i]) cells.add(keyOf(route.x[i], route.z[i]));
  if (!cells.size) return town;
  for (let i = 0; i < route.count; i++) if (!town[i] && cells.has(keyOf(route.x[i], route.z[i]))) town[i] = 1;
  return town;
}

export function planTowns(route: Route): TownSpan[] {
  const named = townSpans(route, route.def.towns);
  // A real road with no named town stays open. Generated loops still get valley towns.
  const base = named.length ? named : route.def.track ? [] : generatedTowns(route);
  const extra = townSpans(route, route.def.extraTowns).filter(
    (town) => !base.some((other) => town.s0 < other.s1 + 40 && town.s1 > other.s0 - 40),
  );
  return extra.length ? [...base, ...extra] : base;
}

function generatedTowns(route: Route): TownSpan[] {
  const water = route.def.scenery.waterLevel;
  const treeline = route.def.scenery.treeline;
  const pick = (maxGrade: number, want: number): TownSpan[] => {
    const rng = mulberry32(route.def.seed + 55 + Math.round(maxGrade * 1000));
    const towns: TownSpan[] = [];
    let s = 1600;
    while (s < route.length - 1600 && towns.length < want) {
      const idx = Math.min(route.count - 1, Math.floor(s / ROUTE_DS));
      let ok = route.y[idx] < treeline - 70 && (water === null || route.y[idx] > water + 8);
      for (let k = 0; k < 100 && ok; k += 8) {
        const i = Math.min(route.count - 1, idx + k);
        if (Math.abs(route.grade[i]) > maxGrade || route.hairpin[i]) ok = false;
      }
      if (ok) {
        const len = 160 + rng() * 100;
        towns.push({
          s0: s,
          s1: Math.min(route.length - 400, s + len),
          name: TOWN_NAMES[Math.floor(rng() * TOWN_NAMES.length)],
        });
        s += len + 6500 + rng() * 4500;
      } else {
        s += 260;
      }
    }
    return towns;
  };
  const gentle = pick(0.028, 3);
  return gentle.length >= 2 ? gentle : pick(0.048, 3);
}

/** Pasture fences set back from the verge on gentle sections. Posts about every 2 m, three rails. */
function buildFences(route: Route, field: TerrainField, junctions: Junction[], towns: TownSpan[], roadside: Uint8Array[]): THREE.Group {
  const rng = mulberry32(route.def.seed + 41);
  const posts: THREE.Matrix4[][] = [[], [], []];
  const rails: THREE.Matrix4[] = [];
  const treeline = route.def.scenery.treeline;
  const water = route.def.scenery.waterLevel;
  const open = route.def.scenery.fixes?.noFences ?? [];
  const step = 1;
  for (const side of [-1, 1] as const) {
    let i = 80;
    while (i < route.count - 80) {
      const run = Math.floor((70 + rng() * 150) / ROUTE_DS);
      const gap = Math.floor((22 + rng() * 50) / ROUTE_DS);
      const lateral = side * (ROAD_HALF_WIDTH + 5.2 + rng() * 2.4);
      const end = Math.min(route.count - 1, i + run);
      let prev: THREE.Vector3 | null = null;
      let sinceGate = 0;
      for (let k = i; k <= end; k += step) {
        sinceGate += step * ROUTE_DS;
        if (sinceGate > 46 && sinceGate < 64) {
          prev = null;
          continue;
        }
        if (sinceGate >= 64) sinceGate = 0;
        if (Math.abs(route.grade[k]) > 0.04 || route.hairpin[k] || route.y[k] > treeline - 40 || route.work?.[k]) {
          prev = null;
          continue;
        }
        const si = side > 0 ? 1 : 0;
        let taken = false;
        for (let d = -14; d <= 14; d++) {
          const j = k + d;
          if (j > 0 && j < route.count && roadside[si][j]) {
            taken = true;
            break;
          }
        }
        if (taken) {
          prev = null;
          continue;
        }
        if (nearJunction(junctions, k, side, 8) || coversTown(towns, k * ROUTE_DS, 14) || open.some((q) => q.side === side && k * ROUTE_DS >= q.from && k * ROUTE_DS <= q.to)) {
          prev = null;
          continue;
        }
        const p = placeOnRoute(route, k, lateral);
        if (field.onLake(p.x, p.z) || field.blocksProp(p.x, p.z) || field.cleared(p.x, p.z) || field.inCrag(p.x, p.z)) {
          prev = null;
          continue;
        }
        const dist = field.roadDistance(p.x, p.z);
        if (dist < ROAD_HALF_WIDTH + 3 || dist > 22) {
          prev = null;
          continue;
        }
        const outer = placeOnRoute(route, k, side * (Math.abs(lateral) + 6));
        if (route.y[k] - field.heightAt(outer.x, outer.z) > 1.4) {
          prev = null;
          continue;
        }
        const y = field.surfaceHeight(p.x, p.z) - 0.02;
        if (water !== null && y < water + 1) {
          prev = null;
          continue;
        }
        const [rx, rz] = rightVector(route, k);
        const toward = new THREE.Vector3(-rx * side, 0, -rz * side);
        const cur = new THREE.Vector3(p.x, y, p.z);
        const n = posts[0].length + posts[1].length + posts[2].length;
        posts[n % 3].push(fencePost(cur, toward));
        if (prev && prev.distanceTo(cur) < 4.5) {
          const along = cur.clone().sub(prev);
          rails.push(fenceSpan(prev.clone().add(cur).multiplyScalar(0.5), along, toward, along.length()));
        }
        prev = cur;
      }
      i = end + gap;
    }
  }
  const group = new THREE.Group();
  group.name = 'pasture-fence';
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92 });
  posts.forEach((list, variant) => addInstances(group, woodPost(variant), mat, list));
  addInstances(group, woodRails(), mat, rails);
  return group;
}

/** Fence instances are split into map cells this wide, so each cell is culled on its own. */
const FENCE_CELL = 500;
/** Fence cells further than this from the camera are hidden: a fence there is under a pixel. */
const FENCE_RANGE = 1000;

interface FenceCell {
  mesh: THREE.InstancedMesh;
  cx: number;
  cz: number;
}

/**
 * One InstancedMesh per map cell, not one for the whole loop. A single mesh spanning the
 * loop has one bounding sphere that is always in view, so every bay was drawn (and shadowed)
 * every frame. Per cell, the camera and the sun cull what is out of view, and `cullFences`
 * hides what is too far away.
 */
function addInstances(group: THREE.Group, geom: THREE.BufferGeometry, mat: THREE.Material, matrices: THREE.Matrix4[]): void {
  const size = FENCE_CELL;
  if (!matrices.length) return;
  const cells = new Map<string, THREE.Matrix4[]>();
  for (const m of matrices) {
    const key = `${Math.floor(m.elements[12] / size)},${Math.floor(m.elements[14] / size)}`;
    const list = cells.get(key);
    if (list) list.push(m);
    else cells.set(key, [m]);
  }
  for (const [key, list] of cells) {
    const [ix, iz] = key.split(',').map(Number);
    const mesh = new THREE.InstancedMesh(geom, mat, list.length);
    list.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    mesh.matrixAutoUpdate = false;
    mesh.userData.fenceCell = { cx: (ix + 0.5) * size, cz: (iz + 0.5) * size };
    group.add(mesh);
  }
}

function fenceCells(root: THREE.Object3D): FenceCell[] {
  const out: FenceCell[] = [];
  root.traverse((o) => {
    const cell = o.userData.fenceCell as { cx: number; cz: number } | undefined;
    if (cell && (o as THREE.InstancedMesh).isInstancedMesh) out.push({ mesh: o as THREE.InstancedMesh, cx: cell.cx, cz: cell.cz });
  });
  return out;
}

function cullFences(cells: FenceCell[], eye: THREE.Vector3): void {
  const r = FENCE_RANGE + FENCE_CELL * 0.71;
  const r2 = r * r;
  for (const c of cells) {
    const dx = c.cx - eye.x;
    const dz = c.cz - eye.z;
    c.mesh.visible = dx * dx + dz * dz < r2;
  }
}

function climbAt(route: Route, s: number): number {
  for (let i = 0; i < route.climbs.length; i++) {
    const c = route.climbs[i];
    const lo = Math.min(c.foot, c.end);
    const hi = Math.max(c.foot, c.end);
    if (s >= lo && s <= hi) return i;
  }
  return -1;
}

/** The finish chute already has its own barriers, so the verge fence stops short of the summit. */
function nearFinish(route: Route, s: number): boolean {
  for (const c of route.climbs) {
    const dir = c.end >= c.start ? 1 : -1;
    const toEnd = (c.end - s) * dir;
    if (toEnd > -22 && toEnd < 250) return true;
  }
  return false;
}

const FENCE_METAL = 1;
const FENCE_STONE = 2;
const FENCE_WOOD = 3;
const FENCE_CONCRETE = 4;
const CONFIGURED = 8;
/** A rail on a set stretch: it stands however the verge falls. */
const SET = 16;
const RUN_KIND = { metal: FENCE_METAL, stone: FENCE_STONE, wood: FENCE_WOOD, concrete: FENCE_CONCRETE } as const;
/** A configured run on the valley side: the ground this far out from the road's edge... */
const VALLEY_OUT = 6;
/** ...lies at least this much below the road, */
const VALLEY_DROP = 1.6;
/** or the ground this far out lies this much below it (past the levelled bench). */
const VALLEY_FAR = 16;
const VALLEY_FAR_DROP = 3.5;

/**
 * Sample ranges of a real route's configured barrier runs (`RouteDef.roadside`), in this
 * route's travel direction: metres along the track's own points, like `works`.
 */
function roadsideRuns(route: Route): { a: number; b: number; kind: number; side: number; valley: boolean }[] {
  const runs = route.def.roadside;
  const t = route.def.track;
  if (!runs?.length || !t) return [];
  let total = 0;
  for (let i = 1; i < t.x.length; i++) total += Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]);
  if (t.loop) total += Math.hypot(t.x[0] - t.x[t.x.length - 1], t.z[0] - t.z[t.z.length - 1]);
  const n = route.count;
  const scale = n / total;
  return runs.map((r) => {
    let a = Math.round(r.from * scale);
    let b = Math.round(r.to * scale);
    let side = r.side;
    if (route.def.reversed) {
      [a, b] = [n - b, n - a];
      side = -side as -1 | 0 | 1;
    }
    return { a: Math.max(0, a), b: Math.min(n - 1, b), kind: RUN_KIND[r.kind], side, valley: !!r.valley };
  });
}

/**
 * Outside of a tight bend, +1 to the right of travel. 0 on a straight.
 * Facing +Z, right is -X, so a right turn has a positive tangent cross and
 * its outside (the side a rider would leave the road) is to the left.
 */
function hairpinOutside(route: Route): Int8Array {
  const n = route.count;
  const local = new Int8Array(n);
  const out = new Int8Array(n);
  for (let i = 2; i < n - 2; i++) {
    const a = i - 2;
    const b = i + 2;
    const dot = route.tx[a] * route.tx[b] + route.tz[a] * route.tz[b];
    if (dot >= 0.88) continue;
    const cross = route.tx[a] * route.tz[b] - route.tz[a] * route.tx[b];
    local[i] = cross >= 0 ? -1 : 1;
  }
  for (let i = 0; i < n; i++) {
    if (local[i]) {
      out[i] = local[i];
      continue;
    }
    for (let d = 1; d <= 3; d++) {
      const left = i - d >= 0 ? local[i - d] : 0;
      const right = i + d < n ? local[i + d] : 0;
      if (left) {
        out[i] = left;
        break;
      }
      if (right) {
        out[i] = right;
        break;
      }
    }
  }
  return out;
}

function dilateFence(mark: Uint8Array, force: Uint8Array, allow: (i: number) => boolean, radius: number): void {
  const srcM = mark.slice();
  const srcF = force.slice();
  for (let i = 0; i < mark.length; i++) {
    if (!srcM[i]) continue;
    const kind = srcM[i];
    for (let d = -radius; d <= radius; d++) {
      const j = i + d;
      if (j < 0 || j >= mark.length || mark[j] || !allow(j)) continue;
      mark[j] = kind;
      if (srcF[i]) force[j] = 1;
    }
  }
}

function cullShortFence(mark: Uint8Array, force: Uint8Array, minLen: number): void {
  let i = 0;
  while (i < mark.length) {
    if (!mark[i]) {
      i++;
      continue;
    }
    let j = i;
    let forced = false;
    while (j < mark.length && mark[j]) {
      if (force[j]) forced = true;
      j++;
    }
    if (!forced && j - i < minLen) {
      for (let k = i; k < j; k++) mark[k] = 0;
    }
    i = j;
  }
}

/**
 * One fence on the outside of a climb hairpin, in front of the race crowd.
 * High mountains, green hills and sprucelands get the metal rail.
 * Limestone, desert and grassland get the stone wall. The inside of the bend stays open.
 */
export function planRoadsideFences(route: Route, junctions: Junction[], towns: TownSpan[], field?: TerrainField): Uint8Array[] {
  const n = route.count;
  const marks = [new Uint8Array(n), new Uint8Array(n)];
  const forced = [new Uint8Array(n), new Uint8Array(n)];
  const outside = hairpinOutside(route);
  const kind = climbHairpinFence(route.def.id) === 'stone' ? FENCE_STONE : FENCE_METAL;
  const allow = (i: number, side: number) => {
    const s = i * ROUTE_DS;
    return climbAt(route, s) >= 0 && !coversTown(towns, s, 18) && !nearJunction(junctions, i, side, 5) && !nearFinish(route, s);
  };
  for (let i = 1; i < n - 1; i++) {
    const bend = outside[i];
    if (!bend || !allow(i, bend)) continue;
    const si = bend > 0 ? 1 : 0;
    marks[si][i] = kind;
    forced[si][i] = 1;
  }
  for (const side of [-1, 1] as const) {
    const si = side > 0 ? 1 : 0;
    dilateFence(marks[si], forced[si], (i) => allow(i, side) && outside[i] === 0, 2);
  }
  for (let i = 0; i < n; i++) {
    if (outside[i] > 0) marks[0][i] = 0;
    else if (outside[i] < 0) marks[1][i] = 0;
  }
  for (const side of [-1, 1] as const) cullShortFence(marks[side > 0 ? 1 : 0], forced[side > 0 ? 1 : 0], 8);
  // A real route's configured runs (routes.mjs `roadside`): a guardrail, parapet or timber rail
  // along a stretch, on one side or both, or only where the ground falls away (`valley`).
  // Not in towns, at a junction or by a climb's finish; a hairpin's own rail stays.
  const runs = field ? roadsideRuns(route) : [];
  for (const run of runs) {
    for (const side of [-1, 1] as const) {
      if (run.side && run.side !== side) continue;
      const si = side > 0 ? 1 : 0;
      const mark = new Uint8Array(n);
      for (let i = run.a; i <= run.b; i++) {
        const s = i * ROUTE_DS;
        if (marks[si][i] || route.work?.[i] || coversTown(towns, s, 18) || nearJunction(junctions, i, side, 4) || nearFinish(route, s)) continue;
        if (run.valley) {
          // The bench beside the road is levelled, so look past it too.
          const near = placeOnRoute(route, i, side * (ROAD_HALF_WIDTH + VALLEY_OUT));
          const nearDrop = route.y[i] - field!.heightAt(near.x, near.z);
          const far = placeOnRoute(route, i, side * (ROAD_HALF_WIDTH + VALLEY_FAR));
          if (nearDrop < VALLEY_DROP && route.y[i] - field!.heightAt(far.x, far.z) < VALLEY_FAR_DROP) continue;
        }
        mark[i] = run.kind;
      }
      // Close gaps of up to 30 m in a valley run (one bump in the slope), then drop pieces under 16 m.
      if (run.valley) {
        const none = new Uint8Array(n);
        dilateFence(mark, none, (i) => i >= run.a && i <= run.b && !marks[si][i] && !route.work?.[i] && !coversTown(towns, i * ROUTE_DS, 18) && !nearJunction(junctions, i, side, 4), 7);
      }
      cullShortFence(mark, new Uint8Array(n), 8);
      // Bit 8: a configured run (its posts may stand on legs down a falling verge).
      for (let i = 0; i < n; i++) if (mark[i] && !marks[si][i]) marks[si][i] = mark[i] | CONFIGURED;
    }
  }
  return marks;
}

function buildRoadsideFences(route: Route, field: TerrainField, junctions: Junction[], towns: TownSpan[], marks: Uint8Array[], openings: Site['openings'] = []): THREE.Group {
  const n = route.count;
  // A drive, lane or car park entrance leaves the road here: the rail stops short of it.
  const opened = (s: number, side: number) => openings.some((o) => o.side === side && s >= o.s0 - 0.8 && s <= o.s1 + 0.8);

  const metalPosts: THREE.Matrix4[] = [];
  const metalBeams: THREE.Matrix4[] = [];
  const metalLegs: THREE.Matrix4[] = [];
  const woodPosts: THREE.Matrix4[][] = [[], [], []];
  const woodBeams: THREE.Matrix4[] = [];
  const woodLegs: THREE.Matrix4[] = [];
  const stones: THREE.Matrix4[][] = [[], [], [], []];
  // A set stretch's own parapet (fixes.rails `stone`): masonry, not the dry-stone blocks.
  const parapets: THREE.Matrix4[][] = [[], [], [], []];
  const lanes: THREE.Matrix4[][] = [[], [], [], []];
  const laneRails = (route.def.scenery.fixes?.rails ?? []).filter((q) => q.kind === 'stone' && q.height);
  const footings: THREE.Matrix4[] = [];
  const concrete: THREE.Matrix4[][] = [[], [], [], []];
  const concreteFeet: THREE.Matrix4[] = [];
  for (const side of [-1, 1] as const) {
    const mark = marks[side > 0 ? 1 : 0];
    let prev: { x: number; y: number; z: number; kind: number } | null = null;
    for (let i = 0; i < n; i++) {
      const kind = mark[i] & 7;
      const configured = (mark[i] & CONFIGURED) !== 0;
      if (!kind) {
        prev = null;
        continue;
      }
      const s = i * ROUTE_DS;
      // (A set barrier stands in a village too: Souin's parapet on Hautacam, the steel rail in Malga Ciapela.)
      const parapet = (mark[i] & SET) !== 0;
      if ((!parapet && coversTown(towns, s, 18)) || nearJunction(junctions, i, side, configured ? 4 : 5) || nearFinish(route, s) || opened(s, side)) {
        prev = null;
        continue;
      }
      const solid = kind === FENCE_STONE || kind === FENCE_CONCRETE;
      const setback = solid ? 0.7 : 0.78;
      const lateral = side * (ROAD_HALF_WIDTH + setback);
      const p = placeOnRoute(route, i, lateral);
      const [rx, rz] = rightVector(route, i);
      const ox = p.x + rx * side;
      const oz = p.z + rz * side;
      // Another carriageway owns this spot, or the bank falls away within a metre.
      // A rail post here would hang over the next leg of a stacked hairpin. A configured run
      // (a valley-side rail) stands on the falling verge: its posts get legs to the ground,
      // and only another road right below stops it.
      const drop = (x: number, z: number) => route.y[i] - field.heightAt(x, z);
      const set = (mark[i] & SET) !== 0;
      const blocked = configured
        ? field.roadDistance(ox, oz) < ROAD_HALF_WIDTH + (set ? 0.8 : 1.2) || (!set && drop(p.x, p.z) > 1.6)
        : drop(p.x, p.z) > 1.2 || drop(ox, oz) > 1.2;
      const rock = placeOnRoute(route, i, side * (ROAD_HALF_WIDTH + 1.8));
      // (A set rail also stands where the back of another bend's rock reaches it.)
      if ((!set && field.inCrag(rock.x, rock.z)) || field.onLake(p.x, p.z) || field.blocksProp(p.x, p.z) || field.roadDistance(p.x, p.z) < ROAD_HALF_WIDTH + 0.4 || blocked) {
        prev = null;
        continue;
      }
      const toward = new THREE.Vector3(-rx * side, 0, -rz * side);
      const t = Math.min(1, Math.max(0, (Math.abs(lateral) - ROAD_HALF_WIDTH) / 1.4));
      const y = route.y[i] + 0.02 - 0.22 * t - 0.02;
      const below = y - field.heightAt(p.x, p.z);
      if (kind === FENCE_METAL || kind === FENCE_WOOD) {
        const post = fencePost(new THREE.Vector3(p.x, y, p.z), toward);
        if (kind === FENCE_METAL) metalPosts.push(post);
        else woodPosts[i % 3].push(post);
        // A leg down to the ground where the verge falls away under the post.
        if (below > 0.04) {
          const leg = post.clone().multiply(new THREE.Matrix4().makeScale(1, below + 0.25, 1));
          (kind === FENCE_METAL ? metalLegs : woodLegs).push(leg);
        }
      }
      if (prev && prev.kind === kind) {
        const dx = p.x - prev.x;
        const dy = y - prev.y;
        const dz = p.z - prev.z;
        const dist = Math.hypot(dx, dy, dz);
        const max = solid ? 2.7 : 3.4;
        if (dist > 0.8 && dist < max) {
          const mid = new THREE.Vector3((p.x + prev.x) / 2, (y + prev.y) / 2, (p.z + prev.z) / 2);
          const along = new THREE.Vector3(dx, dy, dz);
          if (kind === FENCE_METAL) metalBeams.push(fenceSpan(mid, along, toward, dist));
          else if (kind === FENCE_WOOD) woodBeams.push(fenceSpan(mid, along, toward, dist));
          else {
            const span = fenceSpan(mid, along, toward, dist / 2);
            const cast = kind === FENCE_CONCRETE;
            const lane = laneRails.find((q) => q.side === side && s >= q.from && s <= q.to);
            if (lane) lanes[i % 4].push(span.clone().multiply(new THREE.Matrix4().makeScale(1, lane.height! / LANE_WALL, 1)));
            else (cast ? concrete : parapet ? parapets : stones)[(i + (side > 0 ? 1 : 0)) % 4].push(span);
            // A parapet on a falling verge stands on a masonry footing down to the ground.
            const under = mid.y - Math.min(field.heightAt(p.x, p.z), field.heightAt(prev.x, prev.z));
            if (configured && under > 0.08) (cast ? concreteFeet : footings).push(span.clone().multiply(new THREE.Matrix4().makeScale(1, under + 0.3, 1)));
          }
        }
      }
      prev = { x: p.x, y, z: p.z, kind };
    }
  }

  const group = new THREE.Group();
  group.name = 'roadside-fence';
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.68, metalness: 0.16 });
  const stone = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.97 });
  const wood = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
  addInstances(group, guardrailPost(), metal, metalPosts);
  addInstances(group, guardrailBeam(), metal, metalBeams);
  addInstances(group, postLeg(0.086, 0.074, 0xb7bcc3, -0.055), metal, metalLegs);
  woodPosts.forEach((list, variant) => addInstances(group, timberRailPost(variant), wood, list));
  addInstances(group, timberRailBeam(), wood, woodBeams);
  addInstances(group, postLeg(0.15, 0.15, 0x7b5b39), wood, woodLegs);
  stones.forEach((list, variant) => addInstances(group, stoneWall(variant), stone, list));
  parapets.forEach((list, variant) => addInstances(group, stoneParapet(variant), stone, list));
  const tones = houseLook(route.def.scenery.houses?.look)?.walls?.stonecottage;
  lanes.forEach((list, variant) => addInstances(group, laneWall(variant, tones), stone, list));
  addInstances(group, stoneFooting(), stone, footings);
  concrete.forEach((list, variant) => addInstances(group, concreteParapet(variant), stone, list));
  addInstances(group, concreteFooting(), stone, concreteFeet);
  return group;
}

export interface Spectator {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  kind: SpectatorKind;
  look: number;
}

/** Small summit rails, open where a road joins. Spectators and flags are added only for a hill-climb race. */
function buildCrowds(route: Route, junctions: Junction[], field: TerrainField, rock?: [Uint8Array, Uint8Array]): THREE.Group {
  const rails: { x: number; y: number; z: number; yaw: number; color: number }[] = [];

  for (const climb of route.climbs) {
    const chute = climb.length >= 8000 ? 130 : climb.length >= 3000 ? 85 : 48;
    for (const side of [-1, 1]) {
      for (let d = 1.5; d < chute; d += 1.8) {
        const idx = Math.floor(route.wrap(climb.end - d) / ROUTE_DS) % route.count;
        if (nearJunction(junctions, idx, side, 1) || rock?.[side > 0 ? 1 : 0][idx]) continue;
        // A set retaining wall stands there (Fedaia's low wall up to the pass).
        const at = idx * ROUTE_DS;
        if (route.def.scenery.fixes?.walls?.some((q) => q.side === side && at >= q.from - 2 && at <= q.to + 2)) continue;
        const p = placeOnRoute(route, idx, side * (ROAD_HALF_WIDTH + 0.95));
        // Open where the ride comes back onto its own road (Fedaia's loop joins below the summit).
        if (field.roadDistance(p.x, p.z) < ROAD_HALF_WIDTH + 0.3) continue;
        rails.push({
          x: p.x,
          y: route.y[idx],
          z: p.z,
          yaw: Math.atan2(-route.tz[idx], route.tx[idx]),
          color: Math.floor(d / 1.8) % 2 === 0 ? 0xf4f4f4 : 0xd22525,
        });
      }
    }
  }

  const group = new THREE.Group();
  group.name = 'crowd';

  if (rails.length) {
    const rail = new THREE.InstancedMesh(
      colored(new THREE.BoxGeometry(1.7, 0.16, 0.1).translate(0, 0.92, 0), 0xffffff),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 }),
      rails.length,
    );
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Color();
    rails.forEach((r, i) => {
      q.setFromAxisAngle(up, r.yaw);
      m.compose(new THREE.Vector3(r.x, r.y, r.z), q, new THREE.Vector3(1, 1, 1));
      rail.setMatrixAt(i, m);
      rail.setColorAt(i, c.set(r.color));
    });
    rail.name = 'summit-rails';
    rail.castShadow = true;
    rail.receiveShadow = true;
    rail.computeBoundingSphere();
    group.add(rail);
  }
  return group;
}

/** The race crowd as people who move (people.ts): what each does comes from where they stand, so it is the same every time. */
function raceCrowd(people: readonly Spectator[]): Crowd {
  return new Crowd(people.map((p) => {
    const r = mulberry32(Math.round(p.x * 131) ^ Math.round(p.z * 977));
    const n = Math.floor(r() * 6);
    return { x: p.x, y: p.y, z: p.z, yaw: p.yaw, scale: p.scale, phase: r(), tempo: 0.88 + 0.24 * r(), ...spectatorPerson(p.kind, p.look, n) };
  }));
}

export type CrowdLevel = 'quiet' | 'normal' | 'busy' | 'grand';

/** Race crowd: thick at the foot and the summit, a thinner line in between. */
function approachDir(climb: Climb): 1 | -1 {
  return climb.end >= climb.start ? 1 : -1;
}

/** Spectators keep this far in front of a retaining wall or a rock face. */
const STAND_CLEAR = 0.6;
/** A bank steeper than this (rise over run) is no place to stand. */
const STAND_SLOPE = 0.5;
/** Nor is ground this far above or below the road at the rider's elbow. */
const STAND_RISE = 1.1;

/**
 * The ground under a spectator's feet, or null where nobody can stand: on a retaining wall or its
 * bench, in a rock face or right up against it, on a steep bank, on the next carriageway of a stacked
 * hairpin. Houses, garden walls, posts and the rest are asked of the finished scenery (crowdSpace.ts).
 */
export function standAt(field: TerrainField, walls: RetainingWalls | null, x: number, z: number, roadY: number): number | null {
  if (walls?.covers(x, z, STAND_CLEAR) || field.inCrag(x, z, STAND_CLEAR)) return null;
  const near = field.nearestRoad(x, z);
  if (near && near.d < ROAD_HALF_WIDTH + 1.2) return null;
  // The road centre sits above the grass. Plant the feet on the triangle the camera sees.
  const ground = field.groundMesh(x, z);
  return ground.slope <= STAND_SLOPE && Math.abs(ground.y - roadY) <= STAND_RISE ? ground.y : null;
}

export function buildRaceCrowd(route: Route, climb: Climb, field: TerrainField, level: CrowdLevel = 'normal', walls: RetainingWalls | null = null): Spectator[] {
  const tune = {
    quiet: { band: 180, denseStep: 4.8, thinStep: 22, thinSkip: 0.55, rows: 1 },
    normal: { band: 420, denseStep: 2.2, thinStep: 7.5, thinSkip: 0.28, rows: 2 },
    busy: { band: 560, denseStep: 1.9, thinStep: 9, thinSkip: 0.18, rows: 2 },
    grand: { band: 900, denseStep: 1.55, thinStep: 11, thinSkip: 0.08, rows: 3 },
  }[level];
  const rng = mulberry32(route.def.seed + 91 + Math.round(climb.start));
  const people: Spectator[] = [];
  const spawn = (s: number, lateral: number) => {
    const sample = route.place(s, lateral);
    const side = Math.sign(lateral) || 1;
    const along = (rng() - 0.5) * 0.7;
    const who = pickSpectator(rng);
    const x = sample.x + sample.tx * along;
    const z = sample.z + sample.tz * along;
    const y = standAt(field, walls, x, z, sample.y);
    if (y === null) return;
    people.push({
      x,
      y,
      z,
      yaw: Math.atan2(side * sample.tx, side * sample.tz) + (rng() - 0.5) * 0.35,
      scale: who.kind === 'child' ? 0.96 + rng() * 0.06 : 0.98 + rng() * 0.06,
      kind: who.kind,
      look: who.look,
    });
  };
  const dir = approachDir(climb);
  const span = Math.abs(climb.end - climb.start);
  for (const side of [-1, 1]) {
    let traveled = 8;
    while (traveled < span - 6) {
      const s = climb.start + dir * traveled;
      const fromStart = traveled;
      const fromEnd = span - traveled;
      const dense = Math.min(fromStart, fromEnd) < tune.band;
      const step = dense ? tune.denseStep : tune.thinStep;
      if (!dense && rng() < tune.thinSkip) {
        traveled += step;
        continue;
      }
      const rows = dense && tune.rows > 1
        ? [ROAD_HALF_WIDTH + 1.95, ROAD_HALF_WIDTH + 3.2, ...(tune.rows > 2 ? [ROAD_HALF_WIDTH + 4.5] : [])]
        : [ROAD_HALF_WIDTH + 2.15 + (rng() - 0.5) * 0.8];
      for (const lat of rows) {
        if (rng() < (dense ? 0.06 : 0)) continue;
        spawn(s, side * lat);
      }
      traveled += step;
    }
  }
  return people;
}

function addFlags(group: THREE.Group, flags: { x: number; y: number; z: number; yaw: number; nation: number }[]): void {
  if (!flags.length) return;
  const poles = new THREE.InstancedMesh(flagPole(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25 }), flags.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  flags.forEach((f, i) => {
    q.setFromAxisAngle(up, f.yaw);
    m.compose(new THREE.Vector3(f.x, f.y, f.z), q, new THREE.Vector3(1, 1, 1));
    poles.setMatrixAt(i, m);
  });
  poles.castShadow = true;
  poles.computeBoundingSphere();
  group.add(poles);
  const byNation = new Map<number, typeof flags>();
  for (const f of flags) {
    const list = byNation.get(f.nation) ?? [];
    list.push(f);
    byNation.set(f.nation, list);
  }
  for (const [nation, list] of byNation) {
    const flagMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
    addFlagMotion(flagMat, peopleTime);
    const cloths = new THREE.InstancedMesh(nationFlag(nation), flagMat, list.length);
    list.forEach((f, i) => {
      q.setFromAxisAngle(up, f.yaw);
      m.compose(new THREE.Vector3(f.x, f.y, f.z), q, new THREE.Vector3(1, 1, 1));
      cloths.setMatrixAt(i, m);
    });
    cloths.castShadow = true;
    cloths.computeBoundingSphere();
    group.add(cloths);
  }
}

/** Flags along the last part of a hill-climb, behind the fences. */
function buildRaceFlags(route: Route, climb: Climb): { x: number; y: number; z: number; yaw: number; nation: number }[] {
  const rng = mulberry32(route.def.seed + 113 + Math.round(climb.end));
  const dir = approachDir(climb);
  const flags: { x: number; y: number; z: number; yaw: number; nation: number }[] = [];
  for (const side of [-1, 1]) {
    for (let d = 8; d < 150; d += 7) {
      const sample = route.place(climb.end - dir * d, side * (ROAD_HALF_WIDTH + 1.45));
      flags.push({
        x: sample.x,
        y: sample.y,
        z: sample.z,
        yaw: Math.atan2(-sample.tz, sample.tx) + (dir < 0 ? Math.PI : 0),
        nation: Math.floor(rng() * 8),
      });
    }
  }
  return flags;
}

function makeArch(route: Route, s: number, label: string, sub: string, color: string, face: 1 | -1 = 1): THREE.Group {
  const sample = route.sample(s);
  const arch = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  // Built to the road's own width: moved in with the verge its lettering would be squeezed.
  const width = (ROAD_HALF_WIDTH - (route.trim ? route.trimAt(s) : 0)) * 2 + 2.4;
  arch.userData.fits = true;
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.2, 0.6), mat);
    pillar.position.set(0, 2.6, (side * width) / 2);
    pillar.castShadow = true;
    arch.add(pillar);
  }
  const tex = textTexture(
    [
      { text: label, size: 60, color: '#ffffff', weight: '800' },
      { text: sub, size: 26, color: 'rgba(255,255,255,0.85)', weight: '600' },
    ],
    color,
    1024,
    160,
  );
  const bannerMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
  // local +x is the direction of travel; the -x face is what approaching riders read
  const banner = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.4, width + 0.6), [bannerMat, bannerMat, mat, mat, mat, mat]);
  banner.position.set(0, 5.4, 0);
  banner.castShadow = true;
  arch.add(banner);
  arch.position.set(sample.x, sample.y, sample.z);
  arch.rotation.y = Math.atan2(-sample.tz, sample.tx) + (face < 0 ? Math.PI : 0);
  return arch;
}

/** Green arches for the intermediate sprints of a career stage. */
export function buildPrimeArches(route: Route, marks: { s: number; name: string }[], face: 1 | -1 = 1): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prime-arches';
  for (const mark of marks) {
    group.add(makeArch(route, mark.s, 'SPRINT', mark.name, '#128a3e', face));
  }
  return group;
}

/**
 * Where an arch at s stands: s itself, or the nearest spot within 40 m whose two legs (and a
 * metre round them) are clear of every side road, junction mouth and roundabout.
 */
export function archSpot(route: Route, field: TerrainField, s: number): number {
  const leg = ROAD_HALF_WIDTH + 1.2;
  const clear = (t: number) => {
    for (const side of [-1, 1]) {
      for (const ds of [-1, 0, 1]) {
        const p = placeOnRoute(route, Math.round(route.wrap(t + ds) / ROUTE_DS) % route.count, side * leg);
        if (field.onSideRoad(p.x, p.z, 1)) return false;
      }
    }
    return true;
  };
  for (let d = 0; d <= 40; d += 2) {
    for (const t of d ? [s + d, s - d] : [s]) if (clear(t)) return t;
  }
  return s;
}

export interface ArchPlan {
  s: number;
  label: string;
  sub: string;
  color: string;
  /** -1: put up for riders going against the lap (a reverse side's start). */
  face: 1 | -1;
  /** Object name, for arches a race hides. */
  name?: string;
}

/** Two arches closer than this read as one muddle: the later one moves. */
const ARCH_GAP = 25;

/** Whether a reverse side tops out at its climb's summit (under the climb's summit arch). */
export function sharesTop(route: Route, side: Climb): boolean {
  // A climb of its own (RouteDef.reverseSides) has its own top.
  if (!side.sideOf) return false;
  const col = route.climbs.find((k) => k.id === side.sideOf);
  if (!col) return true;
  const d = Math.abs(route.wrap(col.end) - route.wrap(side.end));
  return Math.min(d, route.length - d) < ARCH_GAP;
}

/**
 * The start/finish arch, a start arch at the foot of every climb and of every reverse side (facing
 * its riders, who come the other way), and a summit arch on each top: one per col, both sides read
 * it; a reverse side whose top is further on (the road climbs on past the climb's summit) has its
 * own. A real climb's way back down is the same climb and gets no arch of its own.
 */
export function planArches(route: Route): ArchPlan[] {
  const L = route.length;
  const sides = route.reverseClimbs.filter((c) => c.id !== c.sideOf);
  const nearLine = (s: number) => Math.min(s, Math.abs(L - s)) < 40;
  const climbAtStart = [...route.climbs, ...sides].some((c) => nearLine(c.start));
  const out: ArchPlan[] = [];
  if (!climbAtStart) out.push({ s: 0, label: 'CYCLEBUDDY', sub: `${route.def.name} - start / finish`, color: '#ff7f2a', face: 1 });
  const grade = (c: Climb) => `${(c.length / 1000).toFixed(1)} km @ ${(c.avgGrade * 100).toFixed(1)}%`;
  for (const c of route.climbs) {
    out.push({ s: c.start, label: c.name.toUpperCase(), sub: `Climb start - ${grade(c)}`, color: '#2d6a3e', face: 1 });
    out.push({ s: c.end, label: 'SUMMIT', sub: `${c.name} - ${Math.round(c.summitElevation)} m`, color: '#c8102e', face: 1, name: `summit-arch:${c.id}` });
  }
  const gap = (a: number, b: number) => {
    const d = Math.abs(route.wrap(a) - route.wrap(b));
    return Math.min(d, L - d);
  };
  for (const c of sides) {
    const col = route.climbs.find((k) => k.id === c.sideOf);
    if (!sharesTop(route, c)) {
      out.push({ s: c.end, label: 'SUMMIT', sub: `${col?.name ?? c.name} - ${Math.round(c.summitElevation)} m`, color: '#c8102e', face: -1, name: `summit-arch:${c.id}` });
    }
    // On the foot, or moved up the side, clear of an arch already standing there.
    let s = c.start;
    for (let d = 0; d <= 200 && out.some((a) => gap(a.s, s) < ARCH_GAP); d += 5) s = route.wrap(c.start - d);
    out.push({ s, label: (col?.name ?? c.name).toUpperCase(), sub: `Reverse side - climb start - ${grade(c)}`, color: '#2d6a3e', face: -1 });
  }
  return out;
}

function buildArches(route: Route, field: TerrainField): THREE.Group {
  const group = new THREE.Group();
  for (const a of planArches(route)) {
    const arch = makeArch(route, archSpot(route, field, a.s), a.label, a.sub, a.color, a.face);
    if (a.name) arch.name = a.name;
    group.add(arch);
  }
  return group;
}

const RACE_FENCE_BEFORE = 250;
const RACE_FENCE_AFTER = 18;

/**
 * Race-only finish for one climb: barriers up the last part, a line and arch at the
 * summit, and a red flag over the road one kilometre out.
 */
const ROAD_NAMES = ['ALLEZ', 'FORZA', 'VAMOS', 'HUP HUP', 'GO GO', 'TIFOSI', 'PUREZA', 'ANIMO'];

function roadWriting(route: Route, climb: Climb): THREE.Group {
  const group = new THREE.Group();
  const rng = mulberry32(route.def.seed + 71 + Math.round(climb.start));
  const names = [climb.name.split(' ')[0].toUpperCase(), ...ROAD_NAMES];
  const dir = approachDir(climb);
  const span = Math.abs(climb.end - climb.start);
  let d = 40;
  while (d < Math.min(span - 30, 380)) {
    const s = climb.end - dir * d;
    const sample = route.sample(s);
    const text = names[Math.floor(rng() * names.length)];
    const tex = textTexture([{ text, size: 72, color: '#f4f1ea', weight: '900' }], 'rgba(0,0,0,0)', 512, 128);
    tex.premultiplyAlpha = true;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -12 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.15).rotateX(-Math.PI / 2), mat);
    mesh.position.set(sample.x, sample.y + 0.04, sample.z);
    mesh.rotation.y = Math.atan2(-sample.tz, sample.tx) + (dir < 0 ? Math.PI : 0);
    mesh.rotation.z = Math.atan(sample.grade);
    group.add(mesh);
    d += 28 + rng() * 22;
  }
  return group;
}

/** A fan on the move about every so many metres of a race's climb. */
const RUNNERS_EVERY: Record<CrowdLevel, number> = { quiet: 700, normal: 320, busy: 240, grand: 180 };

/** The crowd without those a runner would brush past. */
function besideLanes(people: readonly Spectator[], lanes: readonly Lane[]): Spectator[] {
  const near = new Set<string>();
  const key = (x: number, z: number): string => `${Math.round(x)},${Math.round(z)}`;
  const at: number[] = [];
  for (const { points } of lanes) for (let i = 0; i < points.length; i += 3) {
    at.push(points[i], points[i + 2]);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) near.add(key(points[i] + a, points[i + 2] + b));
  }
  return people.filter((p) => {
    if (!near.has(key(p.x, p.z))) return true;
    for (let i = 0; i < at.length; i += 2) if (Math.hypot(at[i] - p.x, at[i + 1] - p.z) < 0.66) return false;
    return true;
  });
}

/** Leaves out whoever would stand in the scenery already built (`clearOfScenery`, given by World). */
export type ClearOf = <T extends { x: number; y: number; z: number }>(list: readonly T[]) => T[];

export function buildRaceFinish(route: Route, climb: Climb, field: TerrainField, crowd: CrowdLevel = 'normal', namesOnRoad = false, walls: RetainingWalls | null = null, clear: ClearOf = (list) => [...list]): { group: THREE.Group; people: Crowd; runners: RoadsideRunners } {
  const group = new THREE.Group();
  group.name = 'race-finish';
  // Everybody is asked at once: going through the scenery is the slow part.
  const plan = planLanes(route, climb, (x, z, roadY) => standAt(field, walls, x, z, roadY), RUNNERS_EVERY[crowd]);
  const free = clear<{ x: number; y: number; z: number }>([...buildRaceCrowd(route, climb, field, crowd, walls), ...plan.points]);
  const lanes = clearLanes(plan.lanes, free.filter((p): p is LanePoint => 'lane' in p));
  const runners = new RoadsideRunners(lanes, route.length);
  const people = raceCrowd(besideLanes(free.filter((p): p is Spectator => 'kind' in p), lanes));
  group.add(people.group, runners.group);
  // A flag's foot takes no more room than a spectator's, and stands no more in a wall or a rock.
  addFlags(group, clear(buildRaceFlags(route, climb).filter((f) => !walls?.covers(f.x, f.z) && !field.inCrag(f.x, f.z))));
  // A race already paints the climbs. This only fills a finish that has none.
  if (!namesOnRoad) {
    if (approachDir(climb) > 0) {
      const named = route.climbs.find((c) => c.id === climb.id);
      if (!named || !isBigClimb(named)) {
        const writing = raceGraffiti(route, Math.max(climb.start + 30, climb.end - 380), climb.end - 40, route.def.seed + 71 + Math.round(climb.start));
        if (writing) group.add(writing);
      }
    } else group.add(roadWriting(route, climb));
  }

  const panelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xd0121a, roughness: 0.5, metalness: 0.25 });
  const panelGeom = colored(new THREE.BoxGeometry(2.02, 0.82, 0.08).translate(0, 0.62, 0), 0xffffff);
  const railGeom = new THREE.BoxGeometry(2.02, 0.07, 0.1).translate(0, 1.06, 0);
  const matrices: THREE.Matrix4[] = [];
  const colors: THREE.Color[] = [];
  const q = new THREE.Quaternion();
  const qYaw = new THREE.Quaternion();
  const qPitch = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const zAxis = new THREE.Vector3(0, 0, 1);
  const pos = new THREE.Vector3();
  const white = new THREE.Color(0xf4f4f4);
  const red = new THREE.Color(0xd0121a);
  const lat = ROAD_HALF_WIDTH + 0.62;
  const dir = approachDir(climb);
  for (const side of [-1, 1]) {
    for (let d = -RACE_FENCE_AFTER; d <= RACE_FENCE_BEFORE; d += 2.05) {
      const s = climb.end - dir * d;
      if ((s - climb.start) * dir < 8) continue;
      const sample = route.place(s, side * lat);
      // Open across a side road's mouth.
      if (field.onSideRoad(sample.x, sample.z, 0.6) || field.inCrag(sample.x, sample.z)) continue;
      pos.set(sample.x, sample.y, sample.z);
      qYaw.setFromAxisAngle(up, Math.atan2(-sample.tz, sample.tx) + (dir < 0 ? Math.PI : 0));
      qPitch.setFromAxisAngle(zAxis, Math.atan(sample.grade));
      q.multiplyQuaternions(qYaw, qPitch);
      matrices.push(new THREE.Matrix4().compose(pos, q, new THREE.Vector3(1, 1, 1)));
      colors.push(Math.floor(d / 2.05) % 2 === 0 ? white : red);
    }
  }
  if (matrices.length) {
    const panels = new THREE.InstancedMesh(panelGeom, panelMat, matrices.length);
    const rails = new THREE.InstancedMesh(railGeom, railMat, matrices.length);
    const c = new THREE.Color();
    matrices.forEach((m, i) => {
      panels.setMatrixAt(i, m);
      rails.setMatrixAt(i, m);
      panels.setColorAt(i, c.copy(colors[i]));
    });
    for (const mesh of [panels, rails]) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }

  const line = new THREE.Group();
  const pitched = new THREE.Group();
  const lineMat = new THREE.MeshStandardMaterial({
    color: 0xf7f7f7,
    roughness: 0.7,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -6,
  });
  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a1a,
    roughness: 0.8,
    polygonOffset: true,
    polygonOffsetFactor: -8,
    polygonOffsetUnits: -8,
  });
  const span = ROAD_HALF_WIDTH * 2 - 0.5;
  const depth = 4.2;
  const base = new THREE.Mesh(new THREE.BoxGeometry(depth, 0.03, span), lineMat);
  base.position.y = 0.05;
  pitched.add(base);
  const cols = 8;
  const rows = 4;
  const cellX = depth / rows;
  const cellZ = span / cols;
  const checker = new THREE.BoxGeometry(cellX * 0.94, 0.03, cellZ * 0.94);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if ((row + col) % 2 === 0) continue;
      const square = new THREE.Mesh(checker, blackMat);
      square.position.set((row + 0.5) * cellX - depth / 2, 0.07, (col + 0.5) * cellZ - span / 2);
      pitched.add(square);
    }
  }
  const atLine = route.sample(climb.end);
  pitched.rotation.z = Math.atan(atLine.grade);
  line.add(pitched);
  line.position.set(atLine.x, atLine.y, atLine.z);
  line.rotation.y = Math.atan2(-atLine.tz, atLine.tx) + (dir < 0 ? Math.PI : 0);
  group.add(line);

  const finish = makeArch(route, climb.end, 'FINISH', `${climb.name.toUpperCase()}  ·  ${Math.round(climb.summitElevation)} m`, '#c8102e', dir);
  finish.name = 'race-arch';
  group.add(finish);

  const ride = Math.abs(climb.end - climb.start);
  const flammeS = archSpot(route, field, climb.start + dir * Math.max(40, ride - 1000));
  const flamme = makeArch(route, flammeS, '1 KM', 'TO THE FINISH', '#9d0c18', dir);
  flamme.name = 'flamme-rouge';
  // The flamme rouge itself: a big red triangle hanging under the banner, point down,
  // on the side the riders come from (-x).
  const flagGeom = new THREE.BufferGeometry();
  flagGeom.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        -0.2, 4.66, -0.85,
        -0.2, 4.66, 0.85,
        -0.24, 3.32, 0,
      ],
      3,
    ),
  );
  flagGeom.computeVertexNormals();
  const flag = new THREE.Mesh(
    flagGeom,
    new THREE.MeshStandardMaterial({
      color: 0xff1a1a,
      emissive: 0x8a0000,
      emissiveIntensity: 0.35,
      roughness: 0.45,
      side: THREE.DoubleSide,
    }),
  );
  flag.castShadow = true;
  flamme.add(flag);
  group.add(flamme);

  return { group, people, runners };
}
