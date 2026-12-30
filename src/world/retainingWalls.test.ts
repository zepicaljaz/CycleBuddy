import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getRouteDef, ROUTES } from '../routes/definitions';
import { ensureAllTracks, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, ROUTE_DS, type Route } from '../routes/route';
import { REAL_CLIMBS } from '../routes/real/data';
import { STONE_ROADS, WALL_STONES, wallStones } from '../routes/stone';
import { buildRetainingWalls, stoneOf } from './retainingWallMesh';
import { bendMiddles, hairpinZone, movedRuns, planRetainingWalls, type RetainingWalls, wallFaces } from './retainingWalls';
import { asphaltReach } from './road';
import { workInput } from './roadWorks';
import { planTrim } from './roadTrim';
import { buildRaceCrowd, standAt } from './scenery';
import { ChunkBuilder } from './terrainChunk';
import { ROAD_HALF_WIDTH, TerrainField } from './terrainField';

// Real-road tracks load on demand in the game; these tests build them synchronously.
await ensureAllTracks();

const fs = (globalThis as unknown as { process: { getBuiltinModule(m: string): { readFileSync(u: URL): Uint8Array } } }).process.getBuiltinModule('node:fs');

interface Built {
  route: Route;
  /** The field the plan was made on, and the same one with the ground tucked under the walls. */
  bare: TerrainField;
  field: TerrainField;
  walls: RetainingWalls;
}

const cache = new Map<string, Built>();
function build(id: string): Built {
  let b = cache.get(id);
  if (b) return b;
  const real = REAL_CLIMB_MAP.get(id);
  const route = getRoute(real ? realClimbRoute(real) : getRouteDef(id)).wide; // laid out at 7.6 m, then moved in (roadTrim.ts)
  let dem = null;
  const t = real ? route.def.track!.terrain! : null;
  if (t) {
    const raw = fs.readFileSync(new URL(`../assets/terrain/${t.file}`, import.meta.url));
    const words = new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
    dem = splitGrids(words, t.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
  }
  const input = { x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery: route.def.scenery, dem, ...workInput(route) }; // as the game: it knows the way back down is the same road
  const bare = new TerrainField(input);
  const walls = planRetainingWalls(route, bare);
  const field = new TerrainField({ ...input, walls: walls.underlay(), clear: Float32Array.from(walls.clearings()) });
  cache.set(id, (b = { route, bare, field, walls }));
  return b;
}

const ROADS = ['vrsic-kranjska-gora', 'stelvio-prato', 'alpe-dhuez-bourg-doisans', 'giau-selva', 'alpine'];

describe('retaining walls', () => {
  it('stand on hairpin roads, real and generated, and not on flat ones', () => {
    for (const id of ROADS) expect(build(id).walls.count, id).toBeGreaterThan(id === 'alpine' ? 5 : 20);
    expect(build('lake').walls.count).toBe(0);
    expect(hairpinZone(build('lake').route).some((v) => v === 1)).toBe(false);
  });

  it('are built once on a road that comes back down the same way', () => {
    const { route, walls } = build('vrsic-kranjska-gora');
    const zone = hairpinZone(route);
    // The ride turns round at the top, half way along. The way down adds nothing but the turn itself.
    const half = Math.ceil(route.count * 0.52);
    const down = zone.subarray(half).reduce((a, v) => a + v, 0);
    expect(down).toBeLessThan(zone.reduce((a, v) => a + v, 0) * 0.05);
    expect(walls.count).toBeGreaterThan(0);
  });

  for (const id of ROADS) {
    it(`${id}: stay off every carriageway, stone and bench`, () => {
      const { field, walls } = build(id);
      let bad = 0;
      for (const run of walls.runs) {
        for (const n of run.nodes) {
          expect(Number.isFinite(n.x + n.z + n.top + n.base + n.low + n.depth)).toBe(true);
          expect(Math.hypot(n.nx, n.nz)).toBeCloseTo(1, 3);
          // With room, the capstones lean up to half a metre out over the face. Squeezed between two
          // carriageways (tight) the stones keep to the face, and where the two asphalts overlap on
          // the map the wall stands on the line between them.
          const front = 0.5 - 0.38 * n.tight;
          if (field.roadDistance(n.x + n.nx * front, n.z + n.nz * front) < ROAD_HALF_WIDTH + 0.25 - 1.1 * n.tight) bad++;
          if (field.roadDistance(n.x, n.z) < ROAD_HALF_WIDTH + 0.75 - 1.35 * n.tight) bad++;
          const back = n.depth - 0.1;
          if (field.roadDistance(n.x - n.nx * back, n.z - n.nz * back) < ROAD_HALF_WIDTH - 0.15 - 0.5 * n.tight) bad++;
        }
      }
      expect(bad).toBe(0);
    });

    it(`${id}: tiers are wall height, with their feet in the ground and their benches in the slope`, () => {
      const { bare, field, walls } = build(id);
      let nodes = 0;
      let floating = 0;
      let open = 0;
      for (const run of walls.runs) {
        for (const n of run.nodes) {
          nodes++;
          expect(n.top - n.low).toBeGreaterThan(0.2);
          expect(n.top - n.low).toBeLessThan(13);
          // The second tier stands on the bench of the first, which the field does not know.
          if (run.tier === 0 && field.heightAt(n.x + n.nx * 0.3, n.z + n.nz * 0.3) < n.base) floating++;
          if (run.kind === 'cut' && bare.heightAt(n.x - n.nx * n.depth, n.z - n.nz * n.depth) < n.top - 0.4) open++;
        }
      }
      expect(floating / nodes).toBeLessThan(0.015);
      expect(open / nodes).toBeLessThan(0.04);
    });

    it(`${id}: the ground stays behind the face and under the road it always had`, () => {
      const { route, bare, field, walls } = build(id);
      let checked = 0;
      let poking = 0;
      for (const run of walls.runs) {
        if (run.tier > 0) continue;
        for (let k = 2; k < run.nodes.length - 2; k += 3) {
          const n = run.nodes[k];
          checked++;
          if (field.heightAt(n.x - n.nx * 0.2, n.z - n.nz * 0.2) > n.low + 0.3) poking++;
        }
      }
      expect(checked).toBeGreaterThan(10);
      expect(poking / checked).toBeLessThan(0.02);
      const zone = hairpinZone(route);
      let moved = 0;
      for (let i = 0; i < route.count; i += 5) {
        if (!zone[i]) continue;
        for (const lat of [-3.6, 0, 3.6]) {
          const x = route.x[i] - route.tz[i] * lat;
          const z = route.z[i] + route.tx[i] * lat;
          moved = Math.max(moved, Math.abs(bare.heightAt(x, z) - field.heightAt(x, z)));
        }
      }
      expect(moved).toBeLessThan(0.15);
    });

    it(`${id}: no spectator on a wall, a bench, a steep bank or another lane`, () => {
      const { route, field, walls } = build(id);
      const climb = route.climbs[0];
      const people = buildRaceCrowd(route, climb, field, 'grand', walls);
      const before = buildRaceCrowd(route, climb, field, 'grand', null);
      expect(people.length).toBeGreaterThan(100);
      expect(people.length).toBeLessThanOrEqual(before.length);
      for (const p of people) {
        expect(walls.covers(p.x, p.z, 0.5)).toBe(false);
        expect(field.roadDistance(p.x, p.z)).toBeGreaterThan(ROAD_HALF_WIDTH + 1);
        expect(field.groundMesh(p.x, p.z).slope).toBeLessThanOrEqual(0.5);
      }
    });
  }

  it('leave no cliff bare: the near-vertical banks of the hairpins are walled to their ends', () => {
    for (const [id, most] of [['stelvio-prato', 0.12], ['vrsic-kranjska-gora', 0.12], ['alpe-dhuez-bourg-doisans', 0.12], ['tourmalet-luz', 0.15]] as const) {
      const { route, bare, walls } = build(id);
      const zone = hairpinZone(route);
      // Rock faces, abysses and cleared walls asked for at set metres after a ride are bare on purpose.
      const { crags, fixes } = route.def.scenery;
      // So is the bank over a low wall set by hand, and either seen from the next leg above or below.
      const asked = [...(crags?.gates ?? []), ...(fixes?.drops ?? []), ...(fixes?.noWalls ?? []), ...(fixes?.walls ?? [])];
      const askedAt = asked.flatMap((q) => {
        const out: { x: number; z: number; nx: number; nz: number }[] = [];
        for (let i = Math.round((q.from - 10) / ROUTE_DS); i <= (q.to + 10) / ROUTE_DS; i += 2) for (const side of q.side ? [q.side] : [-1, 1]) out.push({ x: route.x[i], z: route.z[i], nx: -route.tz[i] * side, nz: route.tx[i] * side });
        return out;
      });
      const onAsked = (x: number, z: number) => askedAt.some((q) => {
        const dx = x - q.x, dz = z - q.z;
        return dx * q.nx + dz * q.nz > 0 && dx * dx + dz * dz < 17 * 17;
      });
      let cliff = 0;
      let open = 0;
      for (let i = 0; i < route.count; i += 2) {
        if (!zone[i]) continue;
        for (const side of [-1, 1]) {
          if (asked.some((q) => q.side === side && i * ROUTE_DS >= q.from - 10 && i * ROUTE_DS <= q.to + 10)) continue;
          let steep = 0;
          let exposed = 0;
          const hs: number[] = [];
          const on: boolean[] = [];
          for (let u = ROAD_HALF_WIDTH + 0.2; u < 17; u += 0.5) {
            const x = route.x[i] - route.tz[i] * side * u;
            const z = route.z[i] + route.tx[i] * side * u;
            const near = bare.nearestRoad(x, z)!;
            const next = u > ROAD_HALF_WIDTH + 0.5 && near.d < ROAD_HALF_WIDTH && Math.abs(near.elev - route.y[i]) > 0.8;
            hs.push(next ? near.elev - 0.3 : bare.heightAt(x, z));
            on.push(walls.covers(x, z, 0.4));
            const k = hs.length - 1;
            // About 53 degrees over a metre.
            if (k >= 2 && Math.abs(hs[k] - hs[k - 2]) > 1.35) {
              const d = Math.abs(hs[k] - hs[k - 1]);
              steep += d;
              if (!on[k] && !on[k - 1] && !on[k - 2] && !onAsked(x, z)) exposed += d;
            }
            if (next) break;
          }
          if (steep > 1.8) cliff++;
          if (steep > 1.8 && exposed > 1.2) open++;
        }
      }
      expect(cliff, id).toBeGreaterThan(50);
      expect(open / cliff, id).toBeLessThan(most);
    }
  });

  it('are squeezed flat where the next carriageway is right there', () => {
    const { walls } = build('stelvio-prato');
    const tight = walls.runs.flatMap((r) => r.nodes).filter((n) => n.tight > 0.9);
    expect(tight.length).toBeGreaterThan(20);
    // No room behind them: the bench ends at the next road's edge.
    expect(Math.min(...tight.map((n) => n.depth))).toBeLessThan(0.6);
  });

  it('only on steep banks beside the road, at a bend', () => {
    for (const id of ROADS) {
      const { route, bare, walls } = build(id);
      const bends = bendMiddles(route);
      for (const run of walls.runs) {
        // (900 on: a wall set by hand, fixes.walls, where the real road has one.)
        if (run.tier > 0 || run.bend >= 900) continue;
        expect(run.bend).toBeLessThan(bends.length);
        // The slope behind the face up to three metres in, at its typical node.
        const slopes = run.nodes
          .map((n) => {
            const d = Math.min(3.4, Math.max(0.6, n.depth));
            return Math.abs(bare.heightAt(n.x - n.nx * d, n.z - n.nz * d) - bare.heightAt(n.x + n.nx * 0.2, n.z + n.nz * 0.2)) / (d + 0.2);
          })
          .sort((a, b) => a - b);
        expect(slopes[slopes.length >> 1], `${id} bend ${run.bend}`).toBeGreaterThan(0.4);
        const far = run.nodes.map((n) => bare.roadDistance(n.x, n.z)).sort((a, b) => a - b);
        expect(far[far.length >> 1]).toBeLessThan(21);
        // No stub in the grass.
        const a = run.nodes[0];
        const b = run.nodes[run.nodes.length - 1];
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(4);
      }
    }
  });

  it('are built of the stone of their road, the same at every wall of a hairpin', () => {
    const ids = new Set([...ROUTES.map((r) => r.id), ...REAL_CLIMBS.map((c) => c.id)]);
    for (const id of STONE_ROADS) expect(ids, id).toContain(id);
    const seen = new Set<string>();
    for (const def of [...ROUTES, ...REAL_CLIMBS.map((c) => realClimbRoute(c))]) {
      const stones = wallStones(def);
      expect(stones.length).toBeGreaterThan(1);
      const picked = new Set(Array.from({ length: 60 }, (_, bend) => stoneOf(stones, bend, def.seed)));
      // Every stone on the list turns up, and nothing else.
      expect([...picked].sort()).toEqual([...new Set(stones)].sort());
      for (const s of picked) seen.add(s);
    }
    expect([...seen].sort()).toEqual([...WALL_STONES].sort());
    expect(wallStones(realClimbRoute(REAL_CLIMB_MAP.get('ventoux-bedoin')!))).toContain('cream');
    const { walls } = build('vrsic-kranjska-gora');
    const lower = walls.runs.find((r) => r.tier === 0 && walls.runs.some((o) => o.tier === 1 && o.bend === r.bend))!;
    expect(stoneOf(['grey', 'slate'], lower.bend, 1)).toBe(stoneOf(['grey', 'slate'], lower.bend, 1));
  });

  it('nobody stands on the steep bank between two legs', () => {
    const { field, walls } = build('vrsic-kranjska-gora');
    const run = walls.runs.find((r) => r.kind === 'cut' && r.nodes.length > 30)!;
    const n = run.nodes[run.nodes.length >> 1];
    expect(standAt(field, walls, n.x - n.nx, n.z - n.nz, n.low)).toBeNull();
    // And without the wall the bank is still too steep to stand on half way up it.
    const bare = build('vrsic-kranjska-gora').bare;
    expect(standAt(bare, null, n.x - n.nx * 2, n.z - n.nz * 2, n.low)).toBeNull();
  });

  it('nothing grows on a wall', () => {
    const { route, field, walls } = build('alpine');
    const builder = new ChunkBuilder(field, route.def.seed);
    const n = walls.runs[walls.count >> 1].nodes[4];
    const size = 256;
    const x0 = Math.floor(n.x / size) * size;
    const z0 = Math.floor(n.z / size) * size;
    const chunk = builder.build({ id: 0, x0, z0, size, segs: 32, treeSpacing: 6, propDetail: 0, treeScale: 1 });
    let near = 0;
    for (let i = 0; i < chunk.props.length; i += 6) {
      const x = x0 + chunk.props[i];
      const z = z0 + chunk.props[i + 2];
      if (walls.covers(x, z, 8)) near++;
      expect(walls.covers(x, z, 0)).toBe(false);
    }
    expect(near).toBeGreaterThan(0);
  });

  it('lift the camera: easing up in front of the face, level on the bench, nothing elsewhere', () => {
    const { route, walls } = build('vrsic-kranjska-gora');
    const run = walls.runs.find((r) => r.kind === 'cut' && r.nodes.length > 30)!;
    const n = run.nodes[run.nodes.length >> 1];
    const at = (d: number) => walls.topAt(n.x - n.nx * d, n.z - n.nz * d);
    expect(at(0.5)).toBeGreaterThan(n.top - 0.6);
    expect(at(-1)).toBeLessThan(at(0.5));
    expect(at(-1)).toBeGreaterThan(n.base);
    for (let i = 0; i < route.count; i += 7) expect(walls.covers(route.x[i], route.z[i])).toBe(false);
  });

  it('draw as finite, outward-facing meshes in small cells, with stones streamed and freed', () => {
    const { walls } = build('vrsic-kranjska-gora');
    const grass: [number, number, number] = [0.1, 0.3, 0.05];
    const built = buildRetainingWalls(walls, () => grass, (bend) => WALL_STONES[bend % WALL_STONES.length]);
    expect(built.tris.core).toBeGreaterThan(1000);
    expect(built.tris.bench).toBeGreaterThan(500);
    const upFront = built.group.children.length;
    for (const o of built.group.children as THREE.Mesh[]) {
      const p = o.geometry.getAttribute('position').array as Float32Array;
      expect(p.every((v) => Number.isFinite(v))).toBe(true);
      expect(o.geometry.boundingSphere!.radius).toBeLessThan(110);
    }
    // The benches face up.
    const bench = (built.group.children as THREE.Mesh[]).find((m) => (m.material as THREE.Material).side === THREE.DoubleSide)!;
    const flat = bench.geometry.toNonIndexed();
    flat.computeVertexNormals();
    const ny = flat.getAttribute('normal');
    let down = 0;
    for (let i = 0; i < ny.count; i++) if (ny.getY(i) < 0) down++;
    expect(down).toBe(0);
    const n = walls.runs[0].nodes[0];
    const eye = new THREE.Vector3(n.x, n.top, n.z);
    for (let f = 0; f < 400; f++) built.update(eye);
    const near = built.group.children.length;
    expect(near).toBeGreaterThan(upFront);
    for (const o of built.group.children as THREE.Mesh[]) expect((o.geometry.getAttribute('position').array as Float32Array).every((v) => Number.isFinite(v))).toBe(true);
    // A whole view's worth of stones stays a small part of a frame.
    let tris = 0;
    for (const o of built.group.children.slice(upFront) as THREE.Mesh[]) tris += o.geometry.getIndex()!.count / 3;
    expect(tris).toBeLessThan(450_000);
    built.update(eye.set(n.x + 20000, n.top, n.z));
    expect(built.group.children.length).toBe(upFront);
  });

  it('move in whole to a narrower road, off its asphalt, with their stones as big as before', () => {
    const { route, walls } = build('stelvio-prato');
    const trim = planTrim(route, asphaltReach(route), wallFaces(route, walls));
    const runs = movedRuns(route, walls, trim);
    expect(runs.length).toBe(walls.runs.length);
    let moved = 0;
    let near = 0;
    runs.forEach((run, r) => run.nodes.forEach((n, k) => {
      const was = walls.runs[r].nodes[k];
      const d = Math.hypot(n.x - was.x, n.z - was.z);
      if (d > 0.3) moved++;
      expect(d).toBeLessThan(5);
      // Height, foot in the ground and the way it faces stay; the bench only reaches further back.
      expect([n.top, n.low, n.base, n.nx, n.nz]).toEqual([was.top, was.low, was.base, was.nx, was.nz]);
      expect(n.depth).toBeGreaterThan(0);
      const i = trim.nearest(n.x, n.z);
      if (i < 0) return;
      const off = Math.hypot(n.x - route.x[i], n.z - route.z[i]) - (ROAD_HALF_WIDTH - route.trim![i]);
      if (off < 0.15) near++;
    }));
    expect(moved).toBeGreaterThan(200);
    expect(near).toBe(0);
  });

  it('bend no more sharply beside a narrower road than they did', () => {
    const { route, walls } = build('mortirolo-mazzo');
    const runs = movedRuns(route, walls, planTrim(route, asphaltReach(route), wallFaces(route, walls)));
    const turn = (n: { x: number; z: number }[], k: number): number => {
      const ax = n[k].x - n[k - 1].x, az = n[k].z - n[k - 1].z, bx = n[k + 1].x - n[k].x, bz = n[k + 1].z - n[k].z;
      return Math.atan2(ax * bz - az * bx, ax * bx + az * bz);
    };
    runs.forEach((run, r) => {
      for (let k = 1; k < run.nodes.length - 1; k++) {
        const more = Math.abs(turn(run.nodes, k) - turn(walls.runs[r].nodes, k));
        expect(more * 57.3, `wall ${r}, foot ${k}`).toBeLessThan(12);
      }
    });
  });

  it('is the same plan every time', () => {
    const { route, bare, walls } = build('alpine');
    const again = planRetainingWalls(route, bare);
    expect(again.count).toBe(walls.count);
    expect(again.underlay()).toEqual(walls.underlay());
    expect(ROUTE_DS).toBe(2);
  });
});
