// No river in the air, on any real road: the water lies in the ground the game draws.
// `npm run settle-rivers [-- <id>]` (sets SETTLE_RIVERS) lowers them after a road, its abysses or its water change.
import { describe, expect, it } from 'vitest';
import { ensureAllTracks, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { ensureLoop, realLoopRoute } from '../routes/real/loops';
import { splitGrids } from '../routes/real/terrain';
import { getRoute } from '../routes/route';
import { planCrags } from './crags';
import { workInput } from './roadWorks';
import { planTowns, townMask } from './scenery';
import { settleRivers } from './settleRivers';
import { TerrainField } from './terrainField';

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);
const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const file = (dir: string, id: string) => new URL(`../routes/real/${dir}/${id}.json`, import.meta.url);
const withRivers = (dir: string): [string, string][] => fs.readdirSync(new URL(`../routes/real/${dir}`, import.meta.url))
  .filter((f: string) => f.endsWith('.json') && fs.readFileSync(file(dir, f.replace('.json', '')), 'utf8').includes('"rivers"'))
  .map((f: string) => [f.replace('.json', ''), dir]);
const ROADS = [...withRivers('routes'), ...withRivers('loops'), ...withRivers('tracks')];
await Promise.all(ROADS.filter(([, d]) => d !== 'tracks').map(([id]) => ensureLoop(id as never)));
await ensureAllTracks();

type River = { x: number[]; z: number[]; y: number[]; w: number[] };

function world(id: string, dir: string, rivers: River[] | null) {
  const route = getRoute(dir === 'tracks' ? realClimbRoute(REAL_CLIMB_MAP.get(id)!) : realLoopRoute(id as never)).wide;
  const { scenery } = route.def, track = route.def.track!;
  const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${track.terrain!.file}`, import.meta.url));
  const dem = splitGrids(new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2), track.terrain!.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
  const places = { ...track.places!, rivers: rivers ?? undefined };
  const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery, town: townMask(route, planTowns(route)), dem, places, ...workInput(route) });
  if (scenery.crags?.faces?.length) field.setCrags(planCrags(route, field, scenery.crags).ground);
  return field;
}

/** How far the water at point `i` stands over its lower bank or its bed, m; under the road's own bank not asked. */
function over(field: TerrainField, r: River, i: number): number | null {
  if (field.roadDistance(r.x[i], r.z[i]) < 14) return null;
  const a = Math.max(0, i - 1), b = Math.min(r.x.length - 1, i + 1);
  const dx = r.x[b] - r.x[a], dz = r.z[b] - r.z[a], l = Math.hypot(dx, dz) || 1;
  const g = (o: number) => {
    const x = r.x[i] - (dz / l) * o, z = r.z[i] + (dx / l) * o;
    // In a tight bend that spot is the same stream again, or one as high that joins it: water, not a bank.
    const water = o ? field.riverLevel(x, z, 5) : null;
    return water !== null && field.riverLevel(x, z, 2.6) !== null && water > r.y[i] - 0.4 ? Infinity : field.heightAt(x, z);
  };
  const half = r.w[i] / 2;
  return Math.max(r.y[i] - Math.min(g(half + 3), g(-half - 3)), r.y[i] - g(0) - 2.4);
}

describe('rivers lie in the ground', () => {
  it.each(ROADS)('%s (%s)', (id, dir) => {
    if (env.SETTLE_RIVERS) {
      if (env.SETTLE_RIVERS !== 'all' && !env.SETTLE_RIVERS.split(',').includes(id)) return;
      const json = JSON.parse(fs.readFileSync(file(dir, id), 'utf8'));
      const places = (json.track ?? json).places;
      const rivers: River[] = places.rivers;
      const bare = world(id, dir, null);
      let settled = settleRivers(bare, rivers);
      // Where two streams meet, the lower one's channel cuts the other's bank: down to it, a few rounds.
      for (let round = 0; round < 6; round++) {
        const field = world(id, dir, settled);
        let low = 0;
        for (const r of settled) r.y = r.y.map((y, i) => { const o = over(field, r, i) ?? 0; if (o <= 0.2) return y; low++; return Math.round((y - o) * 10) / 10; });
        if (!low) break;
        settled = settleRivers(bare, settled);
      }
      // Two points that will not settle where a brook drops into a bigger one: it ends just before.
      const last = world(id, dir, settled);
      settled = settled.flatMap((r) => {
        const cut = r.y.map((_, i) => (over(last, r, i) ?? 0) > 0.35);
        const parts: number[][] = [[]];
        cut.forEach((c, i) => (c ? parts.push([]) : parts.at(-1)!.push(i)));
        return parts.length === 1 ? [r] : parts.filter((p) => p.length >= 5).map((p) => ({ x: p.map((i) => r.x[i]), z: p.map((i) => r.z[i]), y: p.map((i) => r.y[i]), w: p.map((i) => r.w[i]) }));
      });
      const count = (l: { x: number[] }[]) => l.reduce((a, r) => a + r.x.length, 0);
      console.log(`${id}: ${rivers.length} pieces (${count(rivers)} points) -> ${settled.length} (${count(settled)})`);
      places.rivers = settled;
      fs.writeFileSync(file(dir, id), JSON.stringify(json));
      return;
    }
    const rivers = getRoute(dir === 'tracks' ? realClimbRoute(REAL_CLIMB_MAP.get(id)!) : realLoopRoute(id as never)).wide.def.track!.places!.rivers!;
    const field = world(id, dir, rivers);
    const wrong: string[] = [];
    let n = 0;
    for (const r of rivers) for (let i = 1; i < r.x.length - 1; i++) {
      const o = over(field, r, i);
      if (o === null) continue;
      n++;
      if (o > 0.4) wrong.push(`${o.toFixed(1)} m at ${r.x[i]},${r.z[i]}, ${field.roadDistance(r.x[i], r.z[i]).toFixed(0)} m off the road`);
    }
    // And it shows: the drawn ground, in triangles of 4 or 8 m, lies under the water, not over it.
    let all = 0, seen = 0;
    for (const r of rivers) for (let i = 0; i < r.x.length; i++) {
      const off = field.roadDistance(r.x[i], r.z[i]);
      if (off < 14 || off > 250) continue;
      all++;
      if (field.surfaceHeight(r.x[i], r.z[i], 8) < r.y[i]) seen++;
    }
    if (all > 30) expect(seen / all).toBeGreaterThan(0.7);
    if (env.PRINT_RIVERS) console.log(`${id}: ${wrong.length} of ${n}, ${((100 * seen) / Math.max(1, all)).toFixed(0)} % shows ${wrong.slice(0, 4).join(' | ')}`);
    expect(wrong, 'run `npm run settle-rivers`').toEqual([]);
  });
});
