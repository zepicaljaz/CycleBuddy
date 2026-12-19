// Climb arches: a start arch at the foot of every climb and of every reverse side, facing its riders.
import { beforeAll, describe, expect, it } from 'vitest';
import { ROUTES } from '../routes/definitions';
import { ensureAllLoops, realLoopIds, realLoopRoute } from '../routes/real/loops';
import { RETIRED_ROUTES } from '../routes/regions';
import { getRoute, type Route } from '../routes/route';
import { planArches, sharesTop } from './scenery';

describe('climb arches', () => {
  let roads: Route[] = [];
  beforeAll(async () => {
    await ensureAllLoops();
    roads = [
      ...ROUTES.filter((d) => !RETIRED_ROUTES.has(d.id)).map((d) => getRoute(d)),
      ...realLoopIds().map((id) => getRoute(realLoopRoute(id))),
    ];
  }, 120_000);

  it('puts a start arch at the foot of every reverse side, facing against the lap', () => {
    let sides = 0;
    for (const route of roads) {
      const arches = planArches(route);
      for (const side of route.reverseClimbs) {
        if (side.id === side.sideOf) continue;
        sides++;
        const col = route.climbs.find((c) => c.id === side.sideOf)!;
        const arch = arches.find((a) => a.face < 0 && a.label === col.name.toUpperCase() && a.sub.includes(`${(side.length / 1000).toFixed(1)} km`));
        expect(arch, `${route.def.id} ${side.name}`).toBeDefined();
        // On the foot, or up to 200 m up the side when another arch stands there.
        const up = (((side.start - arch!.s) % route.length) + route.length) % route.length;
        expect(up, `${route.def.id} ${side.name}`).toBeLessThanOrEqual(200);
      }
    }
    expect(sides).toBeGreaterThan(80);
  });

  it('keeps one summit arch per top and no reverse-side arch on top of another', () => {
    for (const route of roads) {
      const arches = planArches(route);
      // One per col, plus one for each reverse side that tops out further on.
      const ownTops = route.reverseClimbs.filter((c) => c.id !== c.sideOf && !sharesTop(route, c));
      expect(arches.filter((a) => a.name?.startsWith('summit-arch:')).length).toBe(route.climbs.length + ownTops.length);
      for (const c of ownTops) expect(arches.find((a) => a.name === `summit-arch:${c.id}`)?.s).toBe(c.end);
      const L = route.length;
      for (const a of arches.filter((x) => x.face < 0)) {
        for (const b of arches) {
          if (a === b) continue;
          const d = Math.abs(a.s - b.s);
          expect(Math.min(d, L - d), `${route.def.id} ${a.label} / ${b.label}`).toBeGreaterThanOrEqual(25);
        }
      }
    }
  });
});
