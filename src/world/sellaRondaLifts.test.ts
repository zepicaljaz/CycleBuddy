// The ski lifts round the Sella Ronda, on the route's real ground: which stand there, clear of the road
// and of the ground, and the ground beside the road itself.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { ensureLoop, realLoopRoute } from '../routes/real/loops';
import { loadRealObjects, realObjectsOf, type RealObjects } from '../routes/real/objects';
import { splitGrids } from '../routes/real/terrain';
import { getRoute, type Route } from '../routes/route';
import type { Prepared } from './batch';
import { PROP_MODELS, propAsset, registerPropAsset, toPropGeometry } from './propAssets';
import { Props } from './props';
import { workInput } from './roadWorks';
import { Site, styleFor } from './site';
import { keepOffStations, LIFT_SPECS, ropeOf, SkiLifts } from './skiLifts';
import { TerrainField } from './terrainField';

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);
const MODELS = new URL('../assets/models/', import.meta.url);

let lifts: NonNullable<RealObjects['lifts']>;
let field: TerrainField;
let route: Route;
let placed: SkiLifts;
const named = (name: string) => lifts.findIndex((l) => l.name === name);

beforeAll(async () => {
  for (const name of (Object.values(PROP_MODELS).flat() as string[]).filter((n) => /^(lift|cable|drag)_/.test(n))) {
    const u8 = new Uint8Array(fs.readFileSync(new URL(`${name}.glb`, MODELS)));
    registerPropAsset(name, toPropGeometry((await new GLTFLoader().parseAsync(u8.slice().buffer, '')).scene as THREE.Object3D)!);
  }
  await ensureLoop('sella-ronda');
  route = getRoute(realLoopRoute('sella-ronda')).wide;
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

  it('runs no cabin or chair through the ground (the first ride: Vauz, km 28.95)', () => {
    const cut = field.padData().length / 12;
    expect(cut).toBeGreaterThan(30);
    placed.lifts.forEach((l, i) => {
      if (l.kind === 'drag') return;
      const spec = LIFT_SPECS[l.kind];
      const g = propAsset(spec.carrier)!;
      if (!g.boundingBox) g.computeBoundingBox();
      const hang = -g.boundingBox!.min.y * spec.carrierScale;
      let low = Infinity;
      for (const { p, at, from, to } of l.sides) {
        for (let k = 0; k + 1 < at.length; k++) {
          for (let t = 0; t < 1; t += 0.25) {
            const s = at[k] + (at[k + 1] - at[k]) * t;
            if (s < from || s > to) continue;
            const on = (q: number) => p[3 * k + q] + (p[3 * k + 3 + q] - p[3 * k + q]) * t;
            low = Math.min(low, on(1) - hang - field.heightAt(on(0), on(2)));
          }
        }
      }
      // At the platform a chair's foot rest touches it; by Arabba's road there is no room to dig further.
      expect(low, lifts[i].name ?? undefined).toBeGreaterThan(-0.9);
      if (/Fodom|Alpenrose/.test(lifts[i].name ?? '')) expect(low, lifts[i].name ?? undefined).toBeGreaterThan(-0.1);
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

describe('Sella Ronda ground beside the road', () => {
  /** How far a cross-section rises and comes down again (m). */
  const mound = (h: number[]) => Math.max(0, ...h.slice(1, -1).map((v, k) => Math.min(v - Math.min(...h.slice(0, k + 1)), v - Math.min(...h.slice(k + 2)))));

  it('has no mounds the real slope does not have (the first ride: right side, km 12.12-12.43)', () => {
    const high: string[] = [];
    for (const side of [-1, 1]) {
      for (let s = 0; s < route.length; s += 10) {
        // The bank of the pond at km 37.5, and the slope between two legs of the hairpin at 46.03.
        if ((s > 37400 && s < 37700) || s === 46030 || route.work?.[Math.round(s / 2)]) continue;
        const c = route.place(s, 0), under = field.demAt(c.x, c.z).h;
        const game: number[] = [], real: number[] = [];
        for (let d = 7; d <= 62; d += 2.5) {
          const p = route.place(s, side * d);
          const near = field.nearestRoad(p.x, p.z);
          if (!near || near.d < d - 3) break;
          game.push(field.heightAt(p.x, p.z) - c.y);
          real.push(field.demAt(p.x, p.z).h - under);
        }
        if (mound(game) - mound(real) > 3) high.push(`${s} ${side > 0 ? 'right' : 'left'}`);
      }
    }
    expect(high).toEqual([]);
    // It stood up to 7.8 m over the road. At 12.12 the real hillside is 11 m over it: the ground climbs there.
    for (let s = 12130; s <= 12430; s += 10) {
      for (let d = 7; d <= 60; d += 3) {
        const p = route.place(s, d);
        const near = field.nearestRoad(p.x, p.z)!;
        if (near.d > d - 3) expect(field.heightAt(p.x, p.z) - route.elevationAt(s), `${s} m, ${d} m out`).toBeLessThan(1.5);
      }
    }
  });
});
