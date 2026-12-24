import { describe, expect, it } from 'vitest';
import { getRoute, ROUTE_DS } from '../routes/route';
import { ensureAllTracks, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import rock from './belvedereRock.json';
import { ROAD_HALF_WIDTH } from './terrainField';

await ensureAllTracks();

describe('the Hotel Belvedere on the Furka', () => {
  const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('furka-oberwald')!));
  const [ox, oz] = [1374.61, -2010.18];

  it('keeps the surveyed rock off the road and credits the survey', () => {
    expect(rock.source).toMatch(/swisstopo/i);
    expect(rock.dm).toHaveLength(rock.foot.length * rock.deep);
    let near = Infinity;
    for (const [x, z] of rock.foot) {
      for (let i = Math.round(14200 / ROUTE_DS); i < Math.round(14800 / ROUTE_DS); i++) near = Math.min(near, Math.hypot(route.x[i] - ox - x, route.z[i] - oz - z));
    }
    expect(near).toBeGreaterThan(ROAD_HALF_WIDTH);
  });
});
