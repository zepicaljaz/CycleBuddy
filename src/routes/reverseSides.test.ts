// Reverse sides: the far side of every climb, timed when a loop is ridden backwards.
// `PRINT_SIDES=1 npx vitest run src/routes/reverseSides.test.ts` prints the table of both sides.
import { beforeAll, describe, expect, it } from 'vitest';
import { ROUTES } from './definitions';
import { ensureAllTracks, realClimbRoute } from './real/build';
import { REAL_CLIMBS } from './real/data';
import { ensureAllLoops, ensureLoop, realLoopIds, realLoopRoute, realRouteIds } from './real/loops';
import { RETIRED_ROUTES } from './regions';
import { onLapClimb } from '../ui/profileChart';
import { climbProgress, rideBar } from '../ui/rideBar';
import { climbAlong, climbAscent, climbsFor, getRoute, lapOrigin, REVERSE_SIDE_ID, REVERSE_SIDE_NAME, riddenClimbs, routeStarts, type Climb, type Route } from './route';

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

function roads(): { kind: string; route: Route }[] {
  const list: { kind: string; route: Route }[] = [];
  for (const def of ROUTES) if (!RETIRED_ROUTES.has(def.id)) list.push({ kind: 'loop', route: getRoute(def) });
  for (const id of realLoopIds()) list.push({ kind: 'real loop', route: getRoute(realLoopRoute(id)) });
  for (const id of realRouteIds()) list.push({ kind: 'real route', route: getRoute(realLoopRoute(id)) });
  for (const c of REAL_CLIMBS) list.push({ kind: 'real climb', route: getRoute(realClimbRoute(c)) });
  return list;
}

/** Height along a reverse side, from its start toward its summit, every `step` metres. */
function heights(route: Route, c: Climb, step = 20): number[] {
  const out: number[] = [];
  for (let d = 0; d <= c.length; d += step) out.push(route.elevationAt(c.start - d));
  return out;
}

describe('reverse sides', () => {
  let all: { kind: string; route: Route }[] = [];
  beforeAll(async () => {
    await Promise.all([ensureAllLoops(), ensureAllTracks(), ...realRouteIds().map(ensureLoop)]);
    all = roads();
  }, 120_000);

  it('counts To climb down to 0 on every climb, both ways, and never up in a dip', () => {
    let dips = 0;
    for (const { route } of all) {
      for (const dir of [1, -1] as const) {
        for (const c of climbsFor(route, dir)) {
          const label = `${route.def.id} ${c.name}`;
          const topY = route.elevationAt(c.start + dir * c.length);
          // The menus' climbing is where the ride's count starts.
          const atFoot = climbProgress(c, c.start, (from, metres, way) => route.ascentOver(from, metres, way), route.length);
          expect(atFoot.mToClimb, label).toBe(Math.round(climbAscent(route, c)));
          let last = Infinity;
          let lastY = -Infinity;
          for (let d = 0; d <= c.length; d += 25) {
            const s = route.wrap(c.start + dir * d);
            const left = climbProgress(c, s, (from, metres, way) => route.ascentOver(from, metres, way), route.length).mToClimb;
            const y = route.elevationAt(s);
            if (y < lastY - 1) dips++;
            if (left > last) expect(left, `${label} at ${d} m`).toBeLessThanOrEqual(last);
            // Never less than the height still missing to the top (rounded to a metre).
            if (left < topY - y - 0.6) expect(left, `${label} at ${d} m`).toBeGreaterThan(topY - y - 0.6);
            last = left;
            lastY = y;
          }
          expect(route.ascentOver(c.end, 0, dir), label).toBe(0);
          expect(last, label).toBeLessThan(10);
        }
      }
    }
    // The roads do have dips on their climbs, or this test shows nothing.
    expect(dips).toBeGreaterThan(0);
  });

  it('prints both sides of every climb (PRINT_SIDES=1)', () => {
    if (!env.PRINT_SIDES) return;
    const rows: string[] = [];
    const fmt = (c: Climb) => `${(c.length / 1000).toFixed(1)} km, ${Math.round(c.gain)} m, ${(c.avgGrade * 100).toFixed(1)} %, max ${(c.maxGrade * 100).toFixed(0)} %`;
    for (const { kind, route } of all) {
      for (const c of route.climbs) {
        const side = route.reverseClimbs.find((r) => r.sideOf === c.id);
        rows.push(`${kind}\t${route.def.name}\t${c.name}\t${fmt(c)}\t${side ? (side.id === c.id ? 'same road' : fmt(side)) : '—'}`);
      }
    }
    console.log(rows.join('\n'));
  });

  it('each reverse side climbs over 3 % against the lap, under 16 %, from its start to its summit', () => {
    for (const { route } of all) {
      for (const side of route.reverseClimbs) {
        const label = `${route.def.id}: ${side.name}`;
        expect(side.reverse, label).toBe(true);
        expect(side.length, label).toBeGreaterThanOrEqual(300);
        expect(side.avgGrade, label).toBeGreaterThan(0.03);
        const h = heights(route, side);
        expect(h[h.length - 1] - h[0], label).toBeGreaterThan(0.03 * side.length - 5);
        expect(climbAlong(side, side.start, route.length), label).toBe(0);
        expect(Math.abs(climbAlong(side, side.end, route.length) - side.length), label).toBeLessThan(ROUTE_STEP);
        expect(climbAlong(side, side.start + 50, route.length), label).toBeLessThan(0);
      }
    }
  });

  it('a reverse side is its own segment, except on a road that comes back down the same way', () => {
    for (const { kind, route } of all) {
      const ids = new Set(route.climbs.map((c) => c.id));
      for (const side of route.reverseClimbs) {
        // A climb set for the other way round alone (`reverseSides`: Carros to Coursegoules) is no climb's far side.
        if (route.def.reverseSides?.some((r) => r.id === side.id)) {
          expect(side.sideOf).toBeUndefined();
          expect(ids.has(side.id)).toBe(false);
          expect(side.avgGrade).toBeGreaterThan(0.02);
          continue;
        }
        expect(ids.has(side.sideOf!)).toBe(true);
        if (route.retraceOf && side.id === side.sideOf) continue;
        expect(side.id).toBe(side.sideOf + REVERSE_SIDE_ID);
        expect(side.name.endsWith(REVERSE_SIDE_NAME)).toBe(true);
        expect(ids.has(side.id), `${kind} ${route.def.id}`).toBe(false);
      }
    }
  });

  it('most loop climbs have a reverse side', () => {
    const loops = all.filter((r) => r.kind === 'real loop');
    const climbs = loops.reduce((n, r) => n + r.route.climbs.length, 0);
    const sides = loops.reduce((n, r) => n + r.route.reverseClimbs.length, 0);
    expect(sides / climbs).toBeGreaterThan(0.6);
  });

  it('a real climb ridden backwards is the same climb, on its way down', () => {
    for (const { kind, route } of all) {
      if (kind !== 'real climb' || !route.retraceOf) continue;
      const c = route.climbs[0];
      const side = route.reverseClimbs.find((r) => r.sideOf === c.id);
      expect(side?.id, route.def.id).toBe(c.id);
      expect(Math.abs(side!.length - c.length), route.def.id).toBeLessThan(c.length * 0.1);
    }
  });

  it('lists reverse sides in the order a backwards ride meets them', () => {
    for (const { route } of all) {
      const list = riddenClimbs(route, true);
      const L = route.length;
      // Counted from where the reversed lap starts (`lapOrigin`).
      const met = (c: Climb) => (((lapOrigin(route, -1) - c.start) % L) + L) % L;
      for (let i = 1; i < list.length; i++) expect(met(list[i])).toBeGreaterThanOrEqual(met(list[i - 1]));
    }
  });

  it('never starts a ride partway up a climb, either way round', () => {
    let moved = 0;
    for (const { kind, route } of all) {
      if (kind === 'real climb') continue;
      for (const dir of [1, -1] as const) {
        const starts = routeStarts(route, dir < 0);
        for (const start of starts) {
          for (const c of climbsFor(route, dir)) {
            const along = climbAlong(c, start.s, route.length);
            expect(along > 0 && along < c.length, `${route.def.id} ${dir} ${start.name} on ${c.name}`).toBe(false);
          }
        }
        // A lap whose start line is partway up a climb starts just below it, and says so.
        if (starts[0].name !== 'Kilometre 0') {
          moved++;
          const c = climbsFor(route, dir).find((k) => starts[0].name === `Below ${k.name}`);
          expect(c, `${route.def.id} ${starts[0].name}`).toBeDefined();
          const along = climbAlong(c!, starts[0].s, route.length);
          expect(along, route.def.id).toBeLessThanOrEqual(0);
          expect(along, route.def.id).toBeGreaterThanOrEqual(-150);
        }
      }
    }
    // Passo del Cielo, Sella Ronda and more start their reversed lap partway up the far side of a col.
    expect(moved).toBeGreaterThan(10);
  });

  it('draws and lists a reversed lap from where it is ridden from', () => {
    for (const { kind, route } of all) {
      if (kind === 'real climb') continue;
      for (const dir of [1, -1] as const) {
        const origin = lapOrigin(route, dir);
        const id = `${route.def.id} ${dir}`;
        // The first start point, the profiles and the top bar all begin here, never on a climb.
        expect(routeStarts(route, dir < 0)[0].s, id).toBeCloseTo(origin, 6);
        expect(onLapClimb(route, route.wrap(origin + dir * 1), dir), id).toBe(false);
        const bar = rideBar({ s: origin, length: route.length, direction: dir, name: '', lap: 1, climbs: [], ascentOver: () => 0, origin });
        expect(bar.frac, id).toBe(0);
        // The climb list starts with the first climb ridden from there.
        const list = riddenClimbs(route, dir < 0);
        if (!list.length) continue;
        const ahead = (c: Climb) => (((c.start - origin) * dir) % route.length + route.length) % route.length;
        expect(Math.min(...list.map(ahead)), id).toBe(ahead(list[0]));
      }
    }
  });

  it('finds the far side below a long flat valley and past a summit the road climbs on from', () => {
    const find = (road: string, climb: string) => {
      const route = all.find((x) => x.route.def.name === road)!.route;
      const c = route.climbs.find((k) => k.name === climb)!;
      return { route, c, side: route.reverseClimbs.find((k) => k.sideOf === c.id) };
    };
    // 6.5 km down, then 23 km of valley floor: the side ends at the valley, not 30 km away.
    const grigio = find('Dolomite Crown', 'Monte Grigio');
    expect(grigio.side).toBeDefined();
    expect(grigio.side!.length).toBeLessThan(8000);
    expect(grigio.side!.avgGrade).toBeGreaterThan(0.07);
    // The road climbs 29 m on past the summit, then drops 200 m: the side tops out up there.
    const falaise = find('Spruce Rim', 'Rim Climb');
    expect(falaise.side).toBeDefined();
    expect(falaise.side!.summitElevation).toBeGreaterThan(falaise.c.summitElevation + 20);
  });
});

const ROUTE_STEP = 2.5;
