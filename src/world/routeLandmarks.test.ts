import { describe, expect, it } from 'vitest';
import { ensureLoop, realLoopRoute } from '../routes/real/loops';
import { splitGrids } from '../routes/real/terrain';
import { getRoute } from '../routes/route';
import { Props } from './props';
import { workInput } from './roadWorks';
import { landmarkModels, placeRouteLandmarks, ROUTE_LANDMARKS, views } from './routeLandmarks';
import { EDGE, Site } from './site';
import { TerrainField } from './terrainField';

const FS = 'node:fs';
const fs = await import(/* @vite-ignore */ FS);
const IDS = [...new Set(ROUTE_LANDMARKS.map((q) => q.route))];
await Promise.all(IDS.map(ensureLoop));

describe('landmarks of the real routes', () => {
  it.each(IDS)('%s: every one stands on dry ground, clear of the road, seen from it', (id) => {
    const route = getRoute(realLoopRoute(id)).wide;
    const { scenery, track } = route.def;
    const raw: Uint8Array = fs.readFileSync(new URL(`../assets/terrain/${track!.terrain!.file}`, import.meta.url));
    const dem = splitGrids(new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2), track!.terrain!.grids)!.map(({ info, data }) => ({ ...info, data, scale: 0.1 }));
    const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery, dem, places: track!.places, ...workInput(route) });
    const site = new Site(route, field, new Props(), 'alpine');
    const boxes: number[][] = [];
    const solid = site.solid.bind(site);
    site.solid = (x, z, yaw, d, w, y, h) => { boxes.push([x, z, yaw, d, w, y, h]); solid(x, z, yaw, d, w, y, h); };
    views.length = 0;
    const names = placeRouteLandmarks(site);
    // One that stands away from the road shows over the ground from somewhere on it.
    expect(views.length).toBe(ROUTE_LANDMARKS.filter((q) => q.route === id && q.view).length);
    expect(names).toEqual(expect.arrayContaining(ROUTE_LANDMARKS.filter((q) => q.route === id).map((q) => q.name)));
    expect(boxes.length).toBe(names.length);
    boxes.forEach(([x, z, yaw, d, w, y, h], i) => {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      let near = Infinity;
      for (const u of [-0.5, 0, 0.5]) for (const v of [-0.5, 0, 0.5]) {
        const px = x + c * u * d + s * v * w, pz = z - s * u * d + c * v * w;
        near = Math.min(near, field.roadDistance(px, pz));
        // Its foundations reach the ground, and the ground does not bury it.
        const g = field.heightAt(px, pz);
        expect(y + 4 - g, `${names[i]}: over the ground`).toBeLessThan(12);
        expect(g - (y + 4), `${names[i]}: ground up its walls`).toBeLessThan(Math.max(3.5, h * 0.35));
      }
      expect(near, `${names[i]}: off the road`).toBeGreaterThan(EDGE + 0.5);
      expect(near, `${names[i]}: seen from the road`).toBeLessThan(260);
      expect(field.onLake(x, z), `${names[i]}: on dry ground`).toBe(false);
    });
  });

  it('keeps every model small', () => {
    for (const { name, building } of landmarkModels()) {
      let n = 0;
      for (const p of building.model.groups) n += (p.geom.index?.count ?? p.geom.attributes.position.count) / 3;
      expect(n, name).toBeLessThan(9000);
    }
  });
});
