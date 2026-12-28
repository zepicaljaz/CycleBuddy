// Real roads narrower than 7.6 m (routes/real/widths.json) and the map that moves the world in to them.
import { describe, expect, it } from 'vitest';
import { ensureAllTracks, realClimbRoute } from '../routes/real/build';
import climbs from '../routes/real/climbs.json';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { ensureLoop, realLoopIds, realLoopRoute } from '../routes/real/loops';
import routeIndex from '../routes/real/routeIndex.json';
import widthsJson from '../routes/real/widths.json';
import { FULL_HALF_WIDTH, getRoute, nearWork, ROUTE_DS, SURFACE_NO_CENTRE, SURFACE_UNMARKED, type Route } from '../routes/route';
import { asphaltReach } from './road';
import { planTrim, RoadTrim, trimChunk } from './roadTrim';

await ensureAllTracks();
const widths = widthsJson as Record<string, { from: number; to: number; width: number }[]>;
const load = async (id: string): Promise<Route> => {
  const climb = REAL_CLIMB_MAP.get(id);
  if (climb) return getRoute(realClimbRoute(climb));
  await ensureLoop(id);
  return getRoute(realLoopRoute(id));
};
const planned = (route: Route) => planTrim(route, asphaltReach(route.wide), []);

describe('road widths', () => {
  it('are given for real climbs and real routes only, in order and in the four widths', () => {
    const real = new Set([...climbs.map((c) => c.id), ...Object.keys(routeIndex)]);
    for (const [id, spans] of Object.entries(widths)) {
      expect(real.has(id), id).toBe(true);
      let at = 0;
      for (const s of spans) {
        expect(s.from, id).toBeGreaterThanOrEqual(at);
        expect(s.to, id).toBeGreaterThan(s.from);
        expect([4, 4.8, 5.5, 6.2], id).toContain(s.width);
        at = s.to;
      }
    }
    // The landscape loops are laid on real roads too, but keep the full width for now.
    expect(realLoopIds().filter((id) => !(id in routeIndex) && id in widths)).toEqual([]);
  });

  it.each(Object.keys(widths))('%s has them where the list says, both ways, eased over the change', async (id) => {
    const route = await load(id);
    const trim = route.trim!;
    for (const s of widths[id]) {
      const mid = Math.round((s.from + s.to) / 2 / ROUTE_DS);
      expect(2 * (FULL_HALF_WIDTH - trim[mid]), `${id} at ${mid * ROUTE_DS} m`).toBeCloseTo(s.width, 3);
      const flags = route.surface![mid] & (SURFACE_UNMARKED | SURFACE_NO_CENTRE);
      if (!route.lane) expect(flags).toBe(s.width < 5 ? SURFACE_UNMARKED : s.width < 6 ? SURFACE_NO_CENTRE : 0);
    }
    for (let i = 1; i < route.count; i++) {
      expect(Math.abs(trim[i] - trim[i - 1]), `${id} step at ${i * ROUTE_DS} m`).toBeLessThan(0.2);
      const q = route.retraceOf ? route.retraceOf[i] : -1;
      if (q >= 0) expect(Math.abs(trim[i] - trim[Math.round(q)]), `${id} way down at ${i * ROUTE_DS} m`).toBeLessThan(0.45);
    }
  });

  it('leave a road that is not in the list alone', async () => {
    const route = await load('loze-brides-les-bains');
    expect(route.trim).toBeNull();
    expect(route.wide).toBe(route);
  });
});

describe('the map that moves the world in', () => {
  it.each(['mangart-log-pod-mangartom', 'stelvio-prato', 'sa-calobra', 'gavia-ponte-di-legno', 'furka-oberwald'])('%s: nothing changes order across the road, and it can be undone', async (id) => {
    const route = await load(id), map = planned(route), was = { x: 0, z: 0 }, now = { x: 0, z: 0 }, again = { x: 0, z: 0 };
    let worst = 0;
    for (let i = 20; i < route.count - 20; i += 7) {
      // (Near a bridge or a tunnel another level of road can be the nearest.)
      if (map.data.skip[i] || route.trim![i] < 0.01 || nearWork(route, i, 60)) continue;
      for (const side of [0, 1]) {
        const sign = side ? 1 : -1, nx = -route.tz[i] * sign, nz = route.tx[i] * sign;
        // Up to just before the line half way to the next leg, where the nearest road changes.
        const room = Math.min(map.data.room[side][i], 31.5) - 0.4;
        let last = -1;
        for (let e = 0; e < room; e += 0.4) {
          was.x = route.x[i] + nx * e;
          was.z = route.z[i] + nz * e;
          map.move(was.x, was.z, now);
          const d = (now.x - route.x[i]) * nx + (now.z - route.z[i]) * nz;
          expect(d, `${id} ${i * ROUTE_DS} m, ${e} m out`).toBeGreaterThan(last - 0.02);
          expect(d).toBeLessThan(e + 0.05);
          last = d;
          if (map.back(now.x, now.z, again) && e > 0.5) worst = Math.max(worst, Math.hypot(again.x - was.x, again.z - was.z));
        }
      }
    }
    expect(worst).toBeLessThan(0.6);
  });

  it('puts the asphalt edge where the road is drawn, and leaves the far hillside', async () => {
    const route = await load('gamoniteiro-pola-de-lena'), map = planned(route), out = { x: 0, z: 0 };
    const i = 6000, nx = -route.tz[i], nz = route.tx[i];
    map.move(route.x[i] + nx * FULL_HALF_WIDTH, route.z[i] + nz * FULL_HALF_WIDTH, out);
    const edge = route.place(i * ROUTE_DS, FULL_HALF_WIDTH);
    expect(Math.hypot(out.x - edge.x, out.z - edge.z)).toBeLessThan(0.02);
    expect(Math.hypot(out.x - route.x[i], out.z - route.z[i])).toBeCloseTo(2, 1);
    expect(map.move(route.bounds.maxX + 200, route.bounds.maxZ + 200, out)).toBe(false);
  });

  it('lays the ground between two close legs without a wall as one slope', async () => {
    const route = await load('monte-grappa-semonzo'), map = planned(route), at = { x: 0, z: 0 };
    let seen = 0;
    for (let i = 20; i < route.count - 20; i++) for (const side of [-1, 1]) {
      const s = side > 0 ? 1 : 0;
      if (map.data.bank[s][i] < 0.999 || map.nearest(route.x[i], route.z[i]) !== i) continue;
      const up = map.data.rise[s][i] > route.y[i] ? 1 : -1;
      let last = route.y[i] - 0.3;
      for (let e = map.data.edge[s][i] + 0.1; e < map.data.room[s][i] - 0.2; e += 0.2) {
        map.move(route.x[i] - route.tz[i] * side * e, route.z[i] + route.tx[i] * side * e, at);
        // Whatever step the wide layout had there.
        const y = map.level(route.y[i]);
        expect((y - last) * up).toBeGreaterThan(-0.15);
        last = y;
      }
      seen++;
    }
    expect(seen).toBeGreaterThan(10);
  });

  it('keeps ground tiles watertight and gives the workers the same map', async () => {
    const route = await load('sa-calobra'), map = planned(route), copy = new RoadTrim(structuredClone(map.data));
    const i = 2000, x0 = Math.floor(route.x[i] / 512) * 512, z0 = Math.floor(route.z[i] / 512) * 512;
    // One corner, told by two tiles: local to each.
    const px = route.x[i] + 5, pz = route.z[i] + 5;
    const tile = (ox: number, oz: number) => {
      const p = new Float32Array([px - ox, 1, pz - oz, px - ox, 1, pz - oz + 1, px - ox + 1, 1, pz - oz]);
      const res = { positions: p, normals: new Float32Array(9), props: new Float32Array(0) };
      trimChunk(ox === x0 ? map : copy, res, { x0: ox, z0: oz });
      return [p[0] + ox, p[2] + oz];
    };
    const a = tile(x0, z0), b = tile(x0 - 512, z0);
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(1e-3);
    expect(Math.hypot(a[0] - px, a[1] - pz)).toBeGreaterThan(0.1);
  });
});

describe('riders on a narrower road', () => {
  it('stay on the asphalt and keep their order across it', async () => {
    const route = await load('zoncolan-ovaro');
    const s = 6000, half = FULL_HALF_WIDTH - route.trimAt(s);
    let last = -Infinity;
    for (let lat = -3.6; lat <= 3.6; lat += 0.3) {
      const p = route.place(s, route.rideLat(s, lat, 1)), c = route.place(s, 0);
      const d = (p.x - c.x) * -c.tz + (p.z - c.z) * c.tx;
      expect(Math.abs(d)).toBeLessThan(half - 0.3);
      expect(d).toBeGreaterThan(last);
      last = d;
    }
  });
});
