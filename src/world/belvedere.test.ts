import { describe, expect, it } from 'vitest';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { getRoute, ROUTE_DS } from '../routes/route';
import { ROAD_HALF_WIDTH } from './terrainField';

await ensureTrack('furka-oberwald');

describe('the Hotel Belvedere on the Furka', () => {
  const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('furka-oberwald')!)).wide;
  // The hotel's point on the road's own map, and the direction of its long axis (belvedere.ts).
  const [ox, oz] = [1374.61, -2010.18], [ax, az] = [0.6, 0.8];

  it('stands inside its hairpin: the road runs round it and never through it', () => {
    let below = false, round = false, above = false;
    for (let i = Math.round(14300 / ROUTE_DS); i < Math.round(14640 / ROUTE_DS); i++) {
      const u = (route.x[i] - ox) * ax + (route.z[i] - oz) * az, v = -(route.x[i] - ox) * az + (route.z[i] - oz) * ax;
      // The bend is drawn as its own curve (belvedere.ts), a little outside the route's line.
      // The stone block: 39 m long, 10.7 m deep.
      const out = Math.hypot(Math.max(-16.55 - u, 0, u - 22.5), Math.max(-4.35 - v, 0, v - 6.35));
      expect(out, `${i * ROUTE_DS} m`).toBeGreaterThan(ROAD_HALF_WIDTH - 0.6);
      if (out > 25) continue;
      if (u > -10 && u < 20) { if (v > 0) below = true; else above = true; }
      if (u < -20) round = true;
    }
    expect([below, round, above]).toEqual([true, true, true]);
  });
});
