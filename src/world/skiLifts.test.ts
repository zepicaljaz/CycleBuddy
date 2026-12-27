import { describe, expect, it } from 'vitest';
import { LIFT_SPECS, planLift, ropeOf, type LiftGround, type LiftNode } from './skiLifts';

/** A slope rising 0.3 m per metre along +x, with a ridge 12 m high at x = 300; no road near. */
const ground = (road: (x: number, z: number) => number = () => 999): LiftGround => ({
  heightAt: (x) => x * 0.3 + Math.max(0, 12 - Math.abs(x - 300) * 0.2),
  roadDistance: road,
});

/** The lowest clearance of either side's rope, leaving out 40 m by each station. */
function lowest(nodes: LiftNode[], kind: 'chair' | 'cable' | 'drag', g: LiftGround): number {
  let low = Infinity;
  const a = nodes[0];
  const b = nodes[nodes.length - 1];
  for (const side of [1, -1] as const) {
    const { p } = ropeOf(nodes, kind, side);
    for (let i = 0; i + 5 < p.length; i += 3) {
      for (const t of [0, 0.5, 1]) {
        const x = p[i] + (p[i + 3] - p[i]) * t;
        const z = p[i + 2] + (p[i + 5] - p[i + 2]) * t;
        if (Math.hypot(x - a.x, z - a.z) < 40 || Math.hypot(x - b.x, z - b.z) < 40) continue;
        low = Math.min(low, p[i + 1] + (p[i + 4] - p[i + 1]) * t - g.heightAt(x, z));
      }
    }
  }
  return low;
}

describe('ski lifts', () => {
  const line: [number, number][] = [[0, 0], [100, 0], [200, 0], [400, 0], [500, 0]];

  it('stands a support on every mapped point, stations at the ends', () => {
    const nodes = planLift(line, 'chair', ground());
    expect(nodes[0].type).toBe('end');
    expect(nodes[nodes.length - 1].type).toBe('end');
    for (const [x] of line) expect(nodes.some((n) => Math.abs(n.x - x) < 0.01)).toBe(true);
  });

  it('keeps the ropes off a ridge between two mapped towers, with taller or extra towers', () => {
    const g = ground();
    for (const kind of ['chair', 'cable', 'drag'] as const) {
      const nodes = planLift(line, kind, g);
      expect(lowest(nodes, kind, g), kind).toBeGreaterThan(LIFT_SPECS[kind].need - 0.6);
      for (const n of nodes) expect(n.scale, kind).toBeLessThanOrEqual(LIFT_SPECS[kind].stretch);
    }
  });

  it('moves a tower off the road', () => {
    const g = ground((x, z) => Math.hypot(x - 200, z));
    const nodes = planLift(line, 'chair', g);
    for (const n of nodes) expect(g.roadDistance(n.x, n.z)).toBeGreaterThanOrEqual(8);
  });

  it('runs a rope from station to station, the carriers between their mouths', () => {
    const rope = ropeOf(planLift(line, 'chair', ground()), 'chair', 1);
    expect(rope.from).toBeGreaterThan(0);
    expect(rope.to).toBeGreaterThan(rope.from + 450);
    expect(rope.at[rope.at.length - 1]).toBeGreaterThan(rope.to);
    // The two sides run apart by twice the gauge.
    const other = ropeOf(planLift(line, 'chair', ground()), 'chair', -1);
    expect(Math.abs(rope.p[2] - other.p[2])).toBeCloseTo(2 * LIFT_SPECS.chair.gauge, 1);
  });

  it('keeps the towers low by a station: the rope never drops steeply into it', () => {
    const flat: LiftGround = { heightAt: (x) => x * 0.2, roadDistance: () => 999 };
    for (const kind of ['chair', 'gondola', 'cable'] as const) {
      const spec = LIFT_SPECS[kind];
      // Pylons mapped 8, 18 and 30 m out from the stations, as OpenStreetMap often has them.
      const nodes = planLift([[0, 0], [8, 0], [18, 0], [120, 0], [270, 0], [382, 0], [400, 0]], kind, flat);
      expect(nodes.some((n) => n.x === 8), kind).toBe(false);
      for (const side of [1, -1] as const) {
        const { p, at, from, to } = ropeOf(nodes, kind, side);
        for (let i = 0; i + 1 < at.length; i++) {
          if (at[i] < from || at[i + 1] > to) continue;
          const run = Math.hypot(p[3 * i + 3] - p[3 * i], p[3 * i + 5] - p[3 * i + 2]);
          const slope = (p[3 * i + 4] - p[3 * i + 1]) / run;
          expect(Math.abs(slope - 0.2), `${kind} at ${p[3 * i].toFixed(0)} m`).toBeLessThan(0.55);
        }
      }
      expect(spec.top).toBeGreaterThan(spec.station);
    }
  });
});
