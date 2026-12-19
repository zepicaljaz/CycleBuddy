import { makeBikeParams, steadySpeed } from '../physics/cycling';
import { lapOrigin, type Route } from '../routes/route';

/**
 * Estimated riding time between two route distances at a fraction of FTP. `s1` before `s0`
 * rides toward smaller metres (a reverse side). Riders ease off on descents, like real riders do.
 */
export function estimateTime(route: Route, s0: number, s1: number, ftp: number, massKg: number, intensity: number, heightCm: number | null = null): number {
  const bike = makeBikeParams(massKg, undefined, heightCm);
  const step = 100;
  const dir = s1 >= s0 ? 1 : -1;
  const span = Math.abs(s1 - s0);
  let t = 0;
  for (let done = 0; done < span; done += step) {
    const d = Math.min(step, span - done);
    const s = s0 + dir * done;
    const g = (route.elevationAt(s + dir * d) - route.elevationAt(s)) / d;
    const p = ftp * (g < -0.02 ? intensity * 0.4 : g > 0.04 ? Math.min(1, intensity * 1.12) : intensity);
    const v = Math.max(1.5, Math.min(steadySpeed(p, g, bike, route.elevationAt(s)), 20));
    t += d / v;
  }
  return t;
}

/** One full lap. Riding the loop backwards changes the time, because speed depends on the grade. */
export function estimateLap(route: Route, ftp: number, massKg: number, intensity: number, reverse = false, heightCm: number | null = null): number {
  if (!reverse) return estimateTime(route, 0, route.length, ftp, massKg, intensity, heightCm);
  const bike = makeBikeParams(massKg, undefined, heightCm);
  const step = 100;
  let t = 0;
  let travelled = 0;
  let s = lapOrigin(route, -1);
  while (travelled < route.length - 1e-6) {
    const d = Math.min(step, route.length - travelled);
    const s2 = route.wrap(s - d);
    const g = (route.elevationAt(s2) - route.elevationAt(s)) / d;
    const p = ftp * (g < -0.02 ? intensity * 0.4 : g > 0.04 ? Math.min(1, intensity * 1.12) : intensity);
    const v = Math.max(1.5, Math.min(steadySpeed(p, g, bike, route.elevationAt(s)), 20));
    t += d / v;
    s = s2;
    travelled += d;
  }
  return t;
}
