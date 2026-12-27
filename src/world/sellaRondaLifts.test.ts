// The ski lifts round the Sella Ronda, on the route's real ground: which stand there, clear of the road.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { ensureLoop, realLoopRoute } from '../routes/real/loops';
import { loadRealObjects, realObjectsOf, type RealObjects } from '../routes/real/objects';
import { splitGrids } from '../routes/real/terrain';
import { getRoute } from '../routes/route';
import type { Prepared } from './batch';
import { PROP_MODELS, registerPropAsset, toPropGeometry } from './propAssets';
import { Props } from './props';
import { workInput } from './roadWorks';
import { Site, styleFor } from './site';
import { keepOffStations, ropeOf, SkiLifts } from './skiLifts';
import { TerrainField } from './terrainField';

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);
const MODELS = new URL('../assets/models/', import.meta.url);

let lifts: NonNullable<RealObjects['lifts']>;
let field: TerrainField;
let placed: SkiLifts;
const named = (name: string) => lifts.findIndex((l) => l.name === name);

beforeAll(async () => {
  for (const name of (Object.values(PROP_MODELS).flat() as string[]).filter((n) => /^(lift|cable|drag)_/.test(n))) {
    const u8 = new Uint8Array(fs.readFileSync(new URL(`${name}.glb`, MODELS)));
    registerPropAsset(name, toPropGeometry((await new GLTFLoader().parseAsync(u8.slice().buffer, '')).scene as THREE.Object3D)!);
  }
  await ensureLoop('sella-ronda');
  const route = getRoute(realLoopRoute('sella-ronda')).wide;
  await loadRealObjects(route);
  const real = realObjectsOf('sella-ronda')!;
  lifts = real.lifts!;
  const t = route.def.track!.terrain!;
  const u8 = new Uint8Array(fs.readFileSync(new URL(`../assets/terrain/${t.file}`, import.meta.url)));
  const dem = splitGrids(new Uint16Array(u8.slice().buffer), t.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
  field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery: route.def.scenery, places: route.def.track!.places, dem, ...workInput(route) });
  placed = new SkiLifts(new Site(route, field, new Props(), styleFor(route)));
  for (const l of lifts) placed.add(l, real.liftStations);
}, 60000);

describe('Sella Ronda ski lifts', () => {
  it('has the lifts of all four valleys, none that is gone', () => {
    expect(lifts.length).toBeGreaterThan(85);
    for (const n of ['Dantercëpies I', 'Piz Sella', 'Frara', 'Colfosco', 'Boè', 'Costoratta', 'Funifor Arabba - Portavescovo', 'Lezuo', 'Sass Pordoi', 'Pecol - Col dei Rossi', 'Sasso Levante']) expect(named(n), n).toBeGreaterThanOrEqual(0);
    // Arabba's DMC Europa I and II closed on 19 April 2026; nothing stands there yet.
    expect(lifts.filter((l) => /Europa|Pescoi/.test(l.name ?? ''))).toEqual([]);
    expect(lifts[named('Campitello - Col Rodella')].kind).toBe('tricable');
  });

  it('stands every lift clear of the road, the ropes high over it', () => {
    expect(placed.count).toBe(lifts.length);
    placed.lifts.forEach((l, i) => {
      const name = lifts[i].name ?? String(lifts[i].osm);
      for (const n of l.nodes) expect(field.roadDistance(n.x, n.z), `${name} ${n.type}`).toBeGreaterThan(n.type === 'end' && l.kind !== 'drag' ? 15 : 7.9);
      for (const side of [1, -1] as const) {
        const { p } = ropeOf(l.nodes, l.kind, side);
        for (let k = 0; k < p.length; k += 3) {
          // 11 m, less right by a station (Cherz I): the chairs hang 3 m down and still clear a lorry.
          if (field.roadDistance(p[k], p[k + 2]) < 5) expect(p[k + 1] - field.heightAt(p[k], p[k + 2]), `${name} over the road`).toBeGreaterThan(8.5);
        }
      }
    });
  });

  it('needs no tower under the Sass Pordoi cable car', () => {
    expect(placed.lifts[named('Sass Pordoi')].nodes.length).toBe(2);
  });

  it('puts one building where two lifts share a station', () => {
    const ends = lifts.filter((l) => l.kind !== 'drag').length * 2;
    const before = placed.towers as unknown as { slots: { name: string; total: number }[] };
    placed.build();
    const built = before.slots.filter((s) => /_station$/.test(s.name)).reduce((a, s) => a + s.total, 0);
    // Piz Seteur 1 and 2, Plans and Frara, Dantercëpies I and II.
    expect(built).toBe(ends - 3);
  });

  it('draws no house inside a station, and leaves the one beside it', () => {
    const props = new Props();
    const drawn: number[] = [];
    props.batch.add = (_m: unknown, m: THREE.Matrix4) => void drawn.push(m.elements[12]);
    keepOffStations(props, lifts);
    const house: Prepared = { groups: [{ mat: 'matte', geom: new THREE.BoxGeometry(9, 8, 9) }] };
    const [x, z] = lifts[named('Fodom (Vauz - Pordoi)')].points.at(-1)!;
    props.place(house, new THREE.Matrix4().makeTranslation(x + 2, 0, z));
    expect(drawn.length).toBe(0);
    props.place(house, new THREE.Matrix4().makeTranslation(x + 30, 0, z));
    expect(drawn.length).toBe(1);
  });
});
