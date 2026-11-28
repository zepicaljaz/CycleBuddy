// Prefetching a road's grids from the menu and loading them on ride start share one download.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Route } from '../route';
import { ensureTrack, realClimbRoute } from './build';
import { REAL_CLIMB_MAP } from './data';
import { loadRouteTerrain, prefetchTerrain } from './terrain';

describe('real terrain loading', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('a prefetch from the menu is the download the ride uses', async () => {
    const c = REAL_CLIMB_MAP.get('giau-selva')!;
    await ensureTrack(c.id);
    const def = realClimbRoute(c);
    const t = def.track!.terrain!;
    const cells = (gs: { w: number; h: number }[]) => gs.reduce((a, g) => a + g.w * g.h, 0);
    const fetch = vi.fn(async (url: string) => {
      const cover = String(url).includes('.cover.');
      const n = cover ? cells(t.cover!.grids) : cells(t.grids) * 2;
      return new Response(new Uint8Array(n));
    });
    vi.stubGlobal('fetch', fetch);
    prefetchTerrain(t);
    prefetchTerrain(t);
    const route = new Route(def);
    await loadRouteTerrain(route);
    expect(fetch).toHaveBeenCalledTimes(t.cover ? 2 : 1);
    expect(route.terrain?.length).toBe(t.grids.length);
    if (t.cover) expect(route.cover?.length).toBe(t.cover.grids.length);
  });

  it('does nothing for a road without grids', () => {
    expect(() => prefetchTerrain(undefined)).not.toThrow();
  });
});
