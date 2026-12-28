import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { countrysideOf } from '../routes/countryside';
import { ROUTES } from '../routes/definitions';
import { ensureAllTracks, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { ensureAllLoops, ensureLoop, realLoopIds, realLoopRoute, realRouteIds } from '../routes/real/loops';
import { hasRealObjects, loadRealObjects, REAL_OBJECT_ROADS, realObjectsOf } from '../routes/real/objects';
import { getRoute, type Route } from '../routes/route';
import { splitGrids } from '../routes/real/terrain';
import type { DemGrid, RouteDef } from '../routes/types';
import { CABLE_CLEAR, PowerLines, planPowerLines } from './powerLines';
import { PROP_MODELS, registerPropAsset, toPropGeometry } from './propAssets';
import { Props } from './props';
import { towerScale } from './realObjects';
import { workInput } from './roadWorks';
import { planTowns, townMask } from './scenery';
import { Site, styleFor } from './site';
import { TerrainField } from './terrainField';

// The pylon model from disk: without it the placer skips every line.
const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);
const DIR = new URL('../assets/models/', import.meta.url);
for (const name of PROP_MODELS.pylons) {
  const u8 = new Uint8Array(fs.readFileSync(new URL(`${name}.glb`, DIR)));
  const gltf = await new GLTFLoader().parseAsync(u8.slice().buffer, '');
  const g = toPropGeometry(gltf.scene as THREE.Object3D);
  if (g) registerPropAsset(name, g);
}
await ensureAllTracks();
const out = (s: string) => (globalThis as { process?: { env: Record<string, string | undefined>; stderr: { write(s: string): void } } }).process?.env.PRINT_LINES && (globalThis as any).process.stderr.write(s + '\n');
await ensureAllLoops();
for (const id of realRouteIds()) await ensureLoop(id);

/**
 * How close each road's wires come to the clearance their towers need (CABLE_CLEAR times the
 * tower's scale), as drawn: every segment end and middle. Below 0, a wire is too low.
 */
function lowestWire(route: Route, lines: PowerLines, field: TerrainField): { gap: number; at: string; lines: number } {
  let gap = Infinity;
  let at = '';
  for (const line of lines.lines) {
    const need = CABLE_CLEAR * line.towers[0].scale;
    const p = lines.cablePoints(line);
    for (let k = 0; k < p.length; k += 6) {
      for (const t of [0, 0.5, 1]) {
        const x = p[k] + (p[k + 3] - p[k]) * t;
        const y = p[k + 1] + (p[k + 4] - p[k + 1]) * t;
        const z = p[k + 2] + (p[k + 5] - p[k + 2]) * t;
        const g = y - field.heightAt(x, z) - need;
        if (g < gap) {
          gap = g;
          at = `(${Math.round(x)}, ${Math.round(z)}), ${(g + need).toFixed(1)} m up`;
        }
      }
    }
  }
  void route;
  let spans = 0;
  for (const line of lines.lines) spans += Math.max(0, line.towers.length - 1);
  out(`${route.def.id}: ${lines.count} lines, ${spans} spans, ${lines.fixes.towers} towers added, ${lines.fixes.breaks} spans left without wires, lowest wire ${at}`);
  return { gap, at, lines: lines.count };
}

/** The real ground under a real road (src/assets/terrain), as the game loads it. */
function demOf(route: Route): DemGrid[] | null {
  const t = route.def.track?.terrain;
  if (!t) return null;
  const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${t.file}`, import.meta.url));
  const u16 = new Uint16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  return splitGrids(u16, t.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
}

function lay(def: RouteDef, real: boolean) {
  const route = getRoute(def).wide;
  const towns = planTowns(route);
  const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: def.seed, scenery: def.scenery, town: townMask(route, towns), dem: demOf(route), places: def.track?.places, ...workInput(route) });
  const site = new Site(route, field, new Props(), styleFor(route));
  const lines = new PowerLines(site);
  if (real) for (const l of realObjectsOf(def.id)?.powerLines ?? []) lines.add(l.towers, towerScale(l.kv));
  else planPowerLines(site, lines, towns, countrysideOf(def));
  return lowestWire(route, lines, field);
}

describe('power line cables stay clear of the ground', () => {
  // Lines placed by the planner: generated worlds (retired ones still open old rides) and the
  // landscape loops on real roads, which OpenStreetMap objects do not come with.
  const generated = [...ROUTES, ...realLoopIds().map(realLoopRoute)].filter((d) => !hasRealObjects(d.id) && (countrysideOf(d).powerLines ?? 0) > 0);
  for (const def of generated) {
    it(def.id, () => {
      const r = lay(def, false);
      expect(r.lines, `${def.id}: lines planned`).toBeGreaterThan(0);
      expect(r.gap, `${def.id}: lowest wire at ${r.at}`).toBeGreaterThan(-1);
    });
  }
  const loops = new Set([...realLoopIds(), ...realRouteIds()]);
  for (const id of REAL_OBJECT_ROADS) {
    it(`${id} (OpenStreetMap)`, async () => {
      const def = loops.has(id) ? realLoopRoute(id) : realClimbRoute(REAL_CLIMB_MAP.get(id)!);
      await loadRealObjects(getRoute(def));
      if (!realObjectsOf(id)?.powerLines.length) return;
      const r = lay(def, true);
      expect(r.lines).toBeGreaterThan(0);
      expect(r.gap, `${id}: lowest wire at ${r.at}`).toBeGreaterThan(-1);
    });
  }
});
