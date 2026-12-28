// The 20 kV line over Loze's first hairpins (poleLines.ts), on the road's real ground.
import { describe, expect, it } from 'vitest';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { loadRealObjects, realObjectsOf } from '../routes/real/objects';
import { splitGrids } from '../routes/real/terrain';
import { getRoute } from '../routes/route';
import type { DemGrid } from '../routes/types';
import { planPoles, POLE_CLEAR, POLE_ROAD_CLEAR, wireAt, type PolePoints } from './poleLines';
import { Props } from './props';
import { workInput } from './roadWorks';
import { planTowns, townMask } from './scenery';
import { Site, styleFor } from './site';
import { TerrainField } from './terrainField';

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);
const ID = 'loze-brides-les-bains';
await ensureTrack(ID);
const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get(ID)!)).wide;
await loadRealObjects(route);
const t = route.def.track!.terrain!;
const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${t.file}`, import.meta.url));
const u16 = new Uint16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
const dem: DemGrid[] = splitGrids(u16, t.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery: route.def.scenery, places: route.def.track?.places, dem, town: townMask(route, planTowns(route)), ...workInput(route) });
const site = new Site(route, field, new Props(), styleFor(route));
const lines = realObjectsOf(ID)!.poleLines!.map((l) => planPoles(site, l.poles as PolePoints));

describe('the pole line above Brides-les-Bains', () => {
  it('replaces the big lattice lines and crosses the first hairpins', () => {
    expect(realObjectsOf(ID)!.powerLines ?? []).toHaveLength(0);
    expect(lines).toHaveLength(3);
    let crossings = 0;
    for (const poles of lines) for (let i = 0; i + 1 < poles.length; i++) {
      let over = false;
      for (let k = 0; k <= 40; k++) {
        const p = wireAt(poles[i], poles[i + 1], 2, k / 40);
        const n = field.nearestRoad(p.x, p.z);
        if (n && n.d < 4) over = true;
      }
      if (over) crossings++;
    }
    expect(crossings).toBeGreaterThanOrEqual(3);
  });

  it('keeps every wire clear of the ground and the road, and every pole off the asphalt', () => {
    for (const poles of lines) {
      for (const p of poles) expect(field.roadDistance(p.x, p.z)).toBeGreaterThan(5);
      for (let i = 0; i + 1 < poles.length; i++) for (const w of [0, 1, 2]) for (let k = 1; k < 30; k++) {
        const p = wireAt(poles[i], poles[i + 1], w, k / 30);
        expect(p.y - field.heightAt(p.x, p.z)).toBeGreaterThan(POLE_CLEAR - 0.8);
        const n = field.nearestRoad(p.x, p.z);
        if (n && n.d < 4) expect(p.y - route.y[n.i]).toBeGreaterThan(POLE_ROAD_CLEAR - 0.8);
      }
    }
  });
});
