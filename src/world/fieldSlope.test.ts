import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { COUNTRYSIDE, countrysideOf } from '../routes/countryside';
import { getRouteDef } from '../routes/definitions';
import { ensureAllTracks, realClimbRoute } from '../routes/real/build';
import { splitGrids } from '../routes/real/terrain';
import type { DemGrid } from '../routes/types';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { ensureLoop, isRealLoop, realLoopRoute } from '../routes/real/loops';
import { hasRealObjects, loadRealObjects, REAL_OBJECT_ROADS, realObjectsOf } from '../routes/real/objects';
import { getRoute, type Route } from '../routes/route';
import { FIELD_SLOPE, Fields, planFields } from './fields';
import { Hayracks } from './hayracks';
import { PowerLines } from './powerLines';
import { PROP_MODELS, registerPropAsset, toPropGeometry } from './propAssets';
import { Props } from './props';
import { placeRealObjects } from './realObjects';
import { SkiLifts } from './skiLifts';
import { planJunctions, planTowns } from './scenery';
import { Site, styleFor } from './site';
import { TerrainField } from './terrainField';
import { Vineyards } from './vineyards';
import { WindTurbines } from './windTurbines';

// The Blender models from disk (the game fetches them; Node cannot): the placers skip a model
// that is not loaded, so without this every test here would pass on empty worlds.
const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);
const DIR = new URL('../assets/models/', import.meta.url);
const wanted = new Set<string>([...PROP_MODELS.vineyard, ...PROP_MODELS.crops, ...PROP_MODELS.farm, ...PROP_MODELS.pylons, ...PROP_MODELS.railway, ...PROP_MODELS.turbines, ...PROP_MODELS.desert, ...PROP_MODELS.desertArch]);
for (const f of fs.readdirSync(DIR) as string[]) {
  const name = f.replace(/\.glb$/, '');
  if (!f.endsWith('.glb') || !wanted.has(name.replace(/_far$/, ''))) continue;
  const u8 = new Uint8Array(fs.readFileSync(new URL(f, DIR)));
  const gltf = await new GLTFLoader().parseAsync(u8.slice().buffer, '');
  const g = toPropGeometry(gltf.scene as THREE.Object3D);
  if (g) registerPropAsset(name, g);
}
await ensureAllTracks();


/**
 * Crop fields never lie on a slope (Domen, 2026-12-18: a wheat field climbed a bank on Pebble Shore, its edge a cliff).
 * Every world with a countryside line and every real road with mapped farmland, on the ground the game draws (the real
 * height grids where the road has them): no cell of a laid field is steeper than FIELD_SLOPE.max.
 */
function groundOf(route: Route): DemGrid[] | undefined {
  const t = route.def.track?.terrain;
  if (!t) return undefined;
  const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${t.file}`, import.meta.url));
  const u16 = new Uint16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  return splitGrids(u16, t.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
}

async function routeOf(id: string): Promise<Route> {
  if (REAL_CLIMB_MAP.has(id)) return getRoute(realClimbRoute(REAL_CLIMB_MAP.get(id)!)).wide;
  if (isRealLoop(id)) {
    await ensureLoop(id);
    return getRoute(realLoopRoute(id)).wide;
  }
  return getRoute(getRouteDef(id));
}

// The project ships no Node types (see propAssets.test.ts): the environment comes in untyped. FIELD_SLOPE_OFF=1 measures the old rule.
const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const LOG = env.FIELD_SLOPE_LOG;
if (env.FIELD_SLOPE_OFF) FIELD_SLOPE.max = Infinity;

describe('crop fields and slopes', () => {
  const ids = [...new Set([...Object.keys(COUNTRYSIDE), ...REAL_OBJECT_ROADS])];
  for (const id of ids) {
    it(`${id}: no field on a slope`, async () => {
      const route = await routeOf(id);
      const real = hasRealObjects(id) ? (await loadRealObjects(route), realObjectsOf(id)) : null;
      const dem = groundOf(route);
      const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery: route.def.scenery, places: route.def.track?.places, dem });
      const site = new Site(route, field, new Props(), styleFor(route));
      const towns = planTowns(route);
      const fields = new Fields(site);
      if (real) {
        placeRealObjects(real, { fields, vines: new Vineyards(site), racks: new Hayracks(site), lines: new PowerLines(site), turbines: new WindTurbines(site), lifts: new SkiLifts(site) });
      } else {
        planFields(site, fields, towns, planJunctions(route, field), countrysideOf(route.def));
      }
      if (LOG) fs.appendFileSync(LOG, `${id} [${route.def.id} ${Math.round(route.length)} real=${!!real}] fields ${fields.count} cells ${fields.candidateCells} dropped ${fields.droppedCells} hist ${[...fields.slopeHist].join(',')} steepest ${(fields.steepest * 100).toFixed(1)} laid ${(fields.steepestLaid * 100).toFixed(1)}\n`);
      expect(fields.steepestLaid, `${id}: steepest ground under a laid field cell`).toBeLessThanOrEqual(FIELD_SLOPE.max + 1e-9);
    }, 120_000);
  }
});
