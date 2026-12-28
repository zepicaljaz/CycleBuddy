// The chapel whose porch spans the road at Cadéac (porchChapel.ts, route aspin-ancizan).
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { ensureLoop, realLoopRoute } from '../routes/real/loops';
import { getRoute, type Route } from '../routes/route';
import { placePorchChapel, PORCH_CLEARANCE, porchChapel, porchDrift, porchSpot } from './porchChapel';
import { Props } from './props';
import { Site, styleFor } from './site';
import { ROAD_HALF_WIDTH, TerrainField } from './terrainField';

let route: Route;
let site: Site;
beforeAll(async () => {
  await ensureLoop('aspin-ancizan');
  route = getRoute(realLoopRoute('aspin-ancizan')).wide;
  const field = new TerrainField({ x: route.x, z: route.z, y: route.y, seed: route.def.seed, scenery: route.def.scenery, places: route.def.track?.places });
  site = new Site(route, field, new Props(), styleFor(route));
});

describe('the porch chapel at Cadéac', () => {
  it('stands over the road at its mapped place', () => {
    const spot = porchSpot(site)!;
    expect(spot.s).toBeGreaterThan(1600);
    expect(spot.s).toBeLessThan(1700);
    expect(porchDrift(site)).toBeLessThan(0.45);
  });

  it('leaves the whole road open under it', () => {
    const p = new THREE.Vector3();
    let inside = 0;
    for (const g of porchChapel().groups) {
      const pos = g.geom.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i);
        if (Math.abs(p.x) < ROAD_HALF_WIDTH + 0.4 && p.y > -1 && p.y < PORCH_CLEARANCE - 0.01) inside++;
      }
    }
    expect(inside).toBe(0);
    expect(PORCH_CLEARANCE).toBeGreaterThan(4);
  });

  it('stops the pavement for its walls and keeps houses off them', () => {
    const gap = placePorchChapel(site)!;
    const { s } = porchSpot(site)!;
    expect(gap[0]).toBeLessThan(s - 4);
    expect(gap[1]).toBeGreaterThan(s + 4);
    for (const side of [-1, 1]) expect(site.freeStrip(s - 3, s + 3, ROAD_HALF_WIDTH + 0.6, ROAD_HALF_WIDTH + 1.4, side)).toBe(false);
  });
});
