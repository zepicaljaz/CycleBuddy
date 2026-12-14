import { makeBikeParams, steadySpeed } from '../physics/cycling';
import { formatDuration } from '../util/math';

/**
 * A saved best holds only the total time. To compare on the way up, the best is assumed
 * ridden at an even effort: this gives the share of the total time used by each point of
 * the climb, so steep parts count for more than flat ones.
 */
export function climbShares(args: {
  start: number;
  end: number;
  massKg: number;
  watts: number;
  gradeAt: (s: number) => number;
  elevationAt: (s: number) => number;
}): (s: number) => number {
  const length = Math.abs(args.end - args.start);
  const dir = args.end >= args.start ? 1 : -1;
  const bike = makeBikeParams(args.massKg);
  const n = Math.max(1, Math.ceil(length / 50));
  const step = length / n;
  const times = [0];
  for (let i = 0; i < n; i++) {
    const at = args.start + dir * (i + 0.5) * step;
    const v = Math.max(1, steadySpeed(args.watts, args.gradeAt(at) * dir, bike, args.elevationAt(at)));
    times.push(times[i] + step / v);
  }
  return (s) => {
    const x = Math.max(0, Math.min(n, ((s - args.start) * dir) / step));
    const i = Math.min(n - 1, Math.floor(x));
    return (times[i] + (times[i + 1] - times[i]) * (x - i)) / times[n];
  };
}

/** Seconds behind (+) or ahead (−) of the best, as the banner writes it. */
export function deltaText(delta: number): string {
  const sec = Math.round(Math.abs(delta));
  return sec === 0 ? '0:00' : `${delta < 0 ? '−' : '+'}${formatDuration(sec)}`;
}
