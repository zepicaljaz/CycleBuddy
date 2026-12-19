// The menu flyover's camera: one speed, never backwards, no sharp turns (src/world/flyPath.ts).
import { beforeAll, describe, expect, it } from 'vitest';
import { getRouteDef } from '../routes/definitions';
import { getRoute, type Route } from '../routes/route';
import { ensureLoop, realLoopRoute } from '../routes/real/loops';
import { FLY_SPEED, FlyPath, type FlyView } from './flyPath';

const DT = 1 / 30;
const FS = 'node:fs';
const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

interface Flight {
  /** Camera speed, m/s, each frame. */
  speeds: number[];
  /** Sharpest turn of the camera's heading and of its look direction, deg/s. */
  turn: number;
  lookTurn: number;
  /** Frames where the road distance beside the camera went backwards. */
  backwards: number;
  /** Lowest the camera flew above the ground function. */
  clearance: number;
  /** Furthest the camera strayed from the road it is beside, metres across the ground. */
  stray: number;
}

function fly(path: FlyPath, ground: (x: number, z: number) => number, route: Route): Flight {
  const roadLength = route.length;
  const v: FlyView = { x: 0, y: 0, z: 0, lookX: 0, lookY: 0, lookZ: 0, s: 0 };
  const out: Flight = { speeds: [], turn: 0, lookTurn: 0, backwards: 0, clearance: Infinity, stray: 0 };
  const wrapDiff = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  // The camera's heading and look direction a quarter second back and ahead, so a turn is judged
  // over a few metres of flight, not over one frame.
  const lag = Math.round(0.25 / DT);
  const frames: FlyView[] = [];
  for (let u = 0; u < path.length * 1.01; u += FLY_SPEED * DT) frames.push({ ...path.at(u, v) });
  const heading = (a: FlyView, b: FlyView) => Math.atan2(b.z - a.z, b.x - a.x);
  const looking = (a: FlyView) => Math.atan2(a.lookZ - a.z, a.lookX - a.x);
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1];
    const b = frames[i];
    out.clearance = Math.min(out.clearance, b.y - ground(b.x, b.z));
    const road = route.sample(b.s);
    out.stray = Math.max(out.stray, Math.hypot(b.x - road.x, b.z - road.z));
    out.speeds.push(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / DT);
    let ds = b.s - a.s;
    if (ds < -roadLength / 2) ds += roadLength;
    if (ds < 0) out.backwards++;
    if (i >= 2 * lag && i < frames.length - lag) {
      const turn = wrapDiff(heading(frames[i], frames[i + lag]) - heading(frames[i - lag], frames[i]));
      out.turn = Math.max(out.turn, Math.abs(turn) / (lag * DT));
      const spin = wrapDiff(looking(frames[i + lag]) - looking(frames[i - lag]));
      out.lookTurn = Math.max(out.lookTurn, Math.abs(spin) / (2 * lag * DT));
    }
  }
  return out;
}

// A hill field the camera has to clear: up to 160 m high, so the height floor matters.
const hills = (x: number, z: number) => 80 + 80 * Math.sin(x / 900) * Math.cos(z / 700);

const worlds: { name: string; route: () => Route }[] = [
  { name: 'lombardy-lakes (real loop)', route: () => getRoute(realLoopRoute('lombardy-lakes')) },
  { name: 'alpine (generated, 56 hairpins)', route: () => getRoute(getRouteDef('alpine')) },
  { name: 'calobra (generated, coast and hairpins)', route: () => getRoute(getRouteDef('calobra')) },
];

describe('flyover camera path', () => {
  beforeAll(() => ensureLoop('lombardy-lakes'));
  const stats: string[] = [];

  for (const { name, route } of worlds) {
    it(`${name}: one speed, forwards only, gentle turns, above the ground`, () => {
      const r = route();
      const path = new FlyPath(r, hills);
      const f = fly(path, hills, r);
      const sorted = [...f.speeds].sort((a, b) => a - b);
      const at = (p: number) => sorted[Math.floor(p * (sorted.length - 1))];
      stats.push(`${name}: path ${(path.length / 1000).toFixed(1)} km (road ${(r.length / 1000).toFixed(1)}), speed ${at(0).toFixed(1)}..${at(1).toFixed(1)} m/s, turn ${(f.turn * 57.3).toFixed(1)} deg/s, look turn ${(f.lookTurn * 57.3).toFixed(1)} deg/s, backwards ${f.backwards}, clearance ${f.clearance.toFixed(0)} m, furthest from the road ${f.stray.toFixed(0)} m`);
      expect(at(0)).toBeGreaterThan(FLY_SPEED * 0.9);
      expect(at(1)).toBeLessThan(FLY_SPEED * 1.1);
      expect(f.backwards).toBe(0);
      expect(f.turn * 57.3).toBeLessThan(20);
      expect(f.lookTurn * 57.3).toBeLessThan(20);
      expect(f.clearance).toBeGreaterThan(14);
      // It cuts across hairpin stacks (the road beside it can be a switchback away), but stays with the road it shows.
      expect(f.stray).toBeLessThan(450);
    });
  }

  it('starts beside the road distance it is asked for, and the lap closes', () => {
    const r = worlds[0].route();
    const path = new FlyPath(r);
    const v: FlyView = { x: 0, y: 0, z: 0, lookX: 0, lookY: 0, lookZ: 0, s: 0 };
    for (const s of [0, 900, 12345, r.length - 10]) {
      path.at(path.uOfRoad(s), v);
      const d = Math.abs(v.s - s);
      expect(Math.min(d, r.length - d)).toBeLessThan(20);
    }
    const a = path.at(0, { ...v });
    const b = path.at(path.length, { ...v });
    expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(1e-6);
  });

  it.runIf(env.PRINT_FLY === '1')('prints the measurements', async () => {
    const fs = (await import(/* @vite-ignore */ FS)) as { writeFileSync(p: string, s: string): void };
    fs.writeFileSync(env.PRINT_FLY_FILE ?? 'fly.txt', stats.join('\n'));
  });
});
