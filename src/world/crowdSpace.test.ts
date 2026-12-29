// The race crowd stands clear of what is built beside the road.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { splitGrids } from '../routes/real/terrain';
import { getRoute } from '../routes/route';
import { planCrags } from './crags';
import { clearOfScenery, meetsBody } from './crowdSpace';
import { workInput } from './roadWorks';
import { buildRaceCrowd } from './scenery';
import { TerrainField } from './terrainField';

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);

const feet = { x: 0, y: 100, z: 0 };
/** An upright triangle `x` m in front of the feet, from `y0` to `y1` over them. */
const wall = (x: number, y0: number, y1: number) => [x, 100 + y0, -3, x, 100 + y0, 3, x, 100 + y1, 0];

describe('a body beside a wall', () => {
  it('is met by what passes through it, not by what is under, over or beside it', () => {
    expect(meetsBody(wall(0.1, 0, 3), feet)).toBe(true);
    expect(meetsBody(wall(0.5, 0, 3), feet)).toBe(false);
    expect(meetsBody(wall(0.1, 0, 0.2), feet), 'a kerb').toBe(false);
    expect(meetsBody(wall(0.1, 2, 3), feet), 'a balcony').toBe(false);
    expect(meetsBody([-9, 101, -9, 9, 101, -9, 0, 101, 9], feet), 'a slab round the waist').toBe(true);
    expect(meetsBody([-9, 100, -9, 9, 100, -9, 0, 100, 9], feet), 'the ground').toBe(false);
  });

  it('is left out of the crowd, whether the wall is a mesh or one of many copies', () => {
    const crowd = [0, 2, 4, 6].map((x) => ({ x, y: 0, z: 0 }));
    const box = new THREE.BoxGeometry(0.4, 2, 3);
    const root = new THREE.Group();
    const one = new THREE.Mesh(box);
    one.position.set(2, 1, 0);
    const copies = new THREE.InstancedMesh(box, undefined, 1);
    copies.setMatrixAt(0, new THREE.Matrix4().makeTranslation(6, 1, 0));
    root.add(one, copies);
    expect(clearOfScenery(crowd, root).map((p) => p.x)).toEqual([0, 4]);
  });
});

describe('a sea beside the crowd', () => {
  it('costs no more than the people on its shore, and drowns only those in it', () => {
    const crowd = Array.from({ length: 4000 }, (_, i) => ({ x: i * 2, y: i < 10 ? -1 : 3, z: 0 }));
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000).rotateX(-Math.PI / 2));
    const start = performance.now();
    expect(clearOfScenery(crowd, sea)).toHaveLength(3990);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe('the crowd on Monte Grappa', () => {
  it('stands in no rock face', async () => {
    await ensureTrack('monte-grappa-semonzo');
    const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('monte-grappa-semonzo')!)).wide;
    const { scenery, track } = route.def;
    const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${track!.terrain!.file}`, import.meta.url));
    const words = new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
    const dem = splitGrids(words, track!.terrain!.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
    const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery, dem, places: track!.places, ...workInput(route) });
    const climb = route.climbs[0];
    const before = buildRaceCrowd(route, climb, field, 'normal', null);
    field.setCrags(planCrags(route, field, scenery.crags!).ground);
    const crowd = buildRaceCrowd(route, climb, field, 'normal', null);
    const inRock = (list: { x: number; z: number }[]) => list.filter((p) => field.inCrag(p.x, p.z)).length;
    expect(inRock(before), 'the rock is where people used to stand').toBeGreaterThan(5);
    expect(inRock(crowd)).toBe(0);
    expect(crowd.length).toBeGreaterThan(before.length * 0.5);
  });
});
