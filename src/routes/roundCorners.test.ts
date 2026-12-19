import { describe, expect, it } from 'vitest';
import { getRoute, ROUTE_DS } from './route';
import { ensureAllTracks, realClimbRoute } from './real/build';
import { REAL_CLIMBS } from './real/data';
import { ensureAllLoops, ensureLoop, realLoopIds, realLoopRoute, realRouteIds } from './real/loops';
import { cornerRadius, KINK_MAX_MOVE, roundCorners } from './roundCorners';

/** A closed polyline through the corners, sampled every `ds` metres. */
function ring(corners: [number, number][], ds = ROUTE_DS): { x: Float32Array; z: Float32Array } {
  const xs: number[] = [];
  const zs: number[] = [];
  for (let k = 0; k < corners.length; k++) {
    const [ax, az] = corners[k];
    const [bx, bz] = corners[(k + 1) % corners.length];
    const len = Math.hypot(bx - ax, bz - az);
    const steps = Math.round(len / ds);
    for (let j = 0; j < steps; j++) {
      xs.push(ax + ((bx - ax) * j) / steps);
      zs.push(az + ((bz - az) * j) / steps);
    }
  }
  return { x: Float32Array.from(xs), z: Float32Array.from(zs) };
}

/** A stadium: two straights joined by half circles of radius r (hairpins when r is small). */
function stadium(r: number, straight: number, ds = ROUTE_DS): { x: Float32Array; z: Float32Array } {
  const xs: number[] = [];
  const zs: number[] = [];
  const arc = Math.round((Math.PI * r) / ds);
  const run = Math.round(straight / ds);
  for (let j = 0; j < run; j++) { xs.push((j * straight) / run); zs.push(-r); }
  for (let j = 0; j < arc; j++) { const a = -Math.PI / 2 + (Math.PI * j) / arc; xs.push(straight + r * Math.cos(a)); zs.push(r * Math.sin(a)); }
  for (let j = 0; j < run; j++) { xs.push(straight - (j * straight) / run); zs.push(r); }
  for (let j = 0; j < arc; j++) { const a = Math.PI / 2 + (Math.PI * j) / arc; xs.push(r * Math.cos(a)); zs.push(r * Math.sin(a)); }
  return { x: Float32Array.from(xs), z: Float32Array.from(zs) };
}

function tightest(x: Float32Array, z: Float32Array): number {
  let r = Infinity;
  for (let i = 0; i < x.length; i++) r = Math.min(r, cornerRadius(x, z, i));
  return r;
}

describe('round corners', () => {
  it('opens the square corners of a block into arcs, moving the road no more than allowed', () => {
    const { x, z } = ring([[0, 0], [200, 0], [200, 200], [0, 200]]);
    const x0 = Float32Array.from(x);
    const z0 = Float32Array.from(z);
    expect(tightest(x, z)).toBeLessThan(6);
    const { rounded, moved } = roundCorners(x, z, ROUTE_DS);
    expect(rounded).toBe(4);
    expect(moved).toBeLessThan(KINK_MAX_MOVE);
    // A corner made in one node is a kink: it opens to ROUND_RADIUS where that moves the road
    // no more than KINK_MAX_MOVE (a 90° corner moves 5 m at 12 m).
    expect(tightest(x, z)).toBeGreaterThan(10);
    // The arc runs inside the corner: nothing moves outside the block.
    for (let i = 0; i < x.length; i++) {
      expect(x[i]).toBeGreaterThan(-0.01);
      expect(x[i]).toBeLessThan(200.01);
      expect(z[i]).toBeGreaterThan(-0.01);
      expect(z[i]).toBeLessThan(200.01);
    }
    // Only the corners move: the middle of each side stays put.
    expect(Math.hypot(x[50] - x0[50], z[50] - z0[50])).toBeLessThan(1e-4);
  });

  it('rounds an acute kink where two mapped streets meet', () => {
    // Out along x, then back at 137° to the first leg (Steepbank Valley at 13.5 km), and home.
    const turn = (137 * Math.PI) / 180;
    const { x, z } = ring([[0, 0], [150, 0], [150 + 150 * Math.cos(turn), 150 * Math.sin(turn)]]);
    expect(cornerRadius(x, z, 75)).toBeLessThan(6);
    const { rounded, moved } = roundCorners(x, z, ROUTE_DS);
    expect(rounded).toBe(3);
    expect(moved).toBeLessThan(KINK_MAX_MOVE + 1);
    expect(tightest(x, z)).toBeGreaterThan(4);
  });

  it('leaves hairpins as mapped', () => {
    const { x, z } = stadium(5, 300);
    const x0 = Float32Array.from(x);
    const { rounded } = roundCorners(x, z, ROUTE_DS);
    expect(rounded).toBe(0);
    expect(Array.from(x)).toEqual(Array.from(x0));
  });

  it('opens the kink in Alder Halt on Steepbank Valley (13.5 km) and keeps the lap length', async () => {
    await ensureLoop('steepbank-valley');
    const route = getRoute(realLoopRoute('steepbank-valley'));
    let r = Infinity;
    for (let i = Math.round(13480 / ROUTE_DS); i < Math.round(13520 / ROUTE_DS); i++) r = Math.min(r, cornerRadius(route.x, route.z, i));
    // Before (2026-12-19): 2.6 m, an elbow no one rides.
    expect(r).toBeGreaterThan(6);
    expect(route.length).toBe(25138);
  });

  it('leaves no elbow on any real road: a corner under 3.5 m is a hairpin', async () => {
    await ensureAllTracks();
    await ensureAllLoops();
    for (const id of realRouteIds()) await ensureLoop(id);
    const defs = [...realLoopIds().map(realLoopRoute), ...realRouteIds().map(realLoopRoute), ...REAL_CLIMBS.map(realClimbRoute)];
    const elbows: string[] = [];
    for (const def of defs) {
      const r = getRoute(def);
      const n = r.count;
      const head = (i: number) => Math.atan2(r.z[(i + 1) % n] - r.z[i % n], r.x[(i + 1) % n] - r.x[i % n]);
      const turn = (i: number, w: number) => {
        let t = 0;
        for (let k = i - w; k < i + w; k++) {
          const d = head((k + 1 + n) % n) - head((k + n) % n);
          t += d - 2 * Math.PI * Math.round(d / (2 * Math.PI));
        }
        return Math.abs(t);
      };
      // Where a summit loop meets the road again (Mangart, 17.9 km), the way down joins the way
      // up: that join is not rounded, so the two stay one road (roundCorners: `retraced`).
      const join = (i: number) => {
        const on = r.retraceOf;
        if (!on) return false;
        for (let k = i - 5; k < i + 5; k++) if ((on[(k + n) % n] >= 0) !== (on[(k + 1 + n) % n] >= 0)) return true;
        return false;
      };
      for (let i = 0; i < n; i++) {
        if (cornerRadius(r.x, r.z, i) >= 3.5 || join(i)) continue;
        // A hairpin turns 100° and more within 10 m or 30 m either way (inside an S-bend the
        // longer window sees the bends cancel).
        if (Math.max(turn(i, 5), turn(i, 15)) < (100 * Math.PI) / 180) elbows.push(`${def.id} at ${i * ROUTE_DS} m`);
      }
    }
    // Before rounding (2026-12-19) 1,340 corners on 85 roads were tighter than 12 m, down to 2 m.
    // What is left under 5 m is S-bends and corners opened as far as KINK_MAX_MOVE allows.
    expect(elbows).toEqual([]);
  }, 300_000);
});

