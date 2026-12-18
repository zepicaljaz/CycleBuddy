import type { RideSample } from '../storage/types';
import { formatDuration } from '../util/math';

/** Where a climb starts and ends, to find it in a saved ride. */
export interface ClimbEnds {
  length: number;
  /** Road height at the start line and at the summit line, in metres. */
  footM: number;
  summitM: number;
}

/** The saved best on a climb: its time, and where it started in its ride if the effort knows. */
export interface BestEffort {
  timeSec: number;
  /** Ride distance at the start line. Efforts saved before this was kept have none. */
  startDistanceM?: number;
}

/** Seconds from the start line to each metre of the climb, as ridden in the best. */
export type ClimbSplits = (metres: number) => number;

/** How far the found stretch may be off the saved time before it is not trusted. */
const TIME_SLACK = (timeSec: number) => Math.max(5, timeSec * 0.03);
/** How far the road heights at the found ends may be off the climb's. */
const HEIGHT_SLACK_M = 25;

/**
 * The real splits of the best ride on a climb, from its one-per-second samples. The banner's
 * gap to your best compares your clock with these at the metre you are on. Null when the
 * climb cannot be found in the samples: then there is no gap to show.
 *
 * A sample holds the ride distance at the end of its second, so its time is t + 1, and the
 * ride starts at distance 0, time 0. The stretch is scaled to the saved time, which counts
 * the seconds the samples skip while stopped.
 */
export function bestSplits(samples: readonly RideSample[], best: BestEffort, climb: ClimbEnds): ClimbSplits | null {
  if (samples.length < 2 || !(best.timeSec > 0) || !(climb.length > 0)) return null;
  const dist = new Float64Array(samples.length + 1);
  const time = new Float64Array(samples.length + 1);
  const alt = new Float64Array(samples.length + 1);
  alt[0] = samples[0].altitude;
  for (let i = 0; i < samples.length; i++) {
    // Distance only grows; keep it so if a sample was rounded down.
    dist[i + 1] = Math.max(dist[i], samples[i].distance);
    time[i + 1] = samples[i].t + 1;
    alt[i + 1] = samples[i].altitude;
  }
  const n = dist.length;
  /** Index of the last point at or before d. */
  const below = (d: number) => {
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (dist[mid] <= d) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  const at = (arr: Float64Array, d: number) => {
    const i = below(d);
    if (i >= n - 1) return arr[n - 1];
    const span = dist[i + 1] - dist[i];
    return span > 0 ? arr[i] + ((arr[i + 1] - arr[i]) * (d - dist[i])) / span : arr[i];
  };
  const fits = (start: number) => {
    const end = start + climb.length;
    if (start < 0 || end > dist[n - 1]) return null;
    const took = at(time, end) - at(time, start);
    if (!(took > 0)) return null;
    const off = Math.abs(took - best.timeSec);
    const heightOff = Math.max(Math.abs(at(alt, start) - climb.footM), Math.abs(at(alt, end) - climb.summitM));
    return off <= TIME_SLACK(best.timeSec) && heightOff <= HEIGHT_SLACK_M ? off + heightOff / 10 : null;
  };

  let start: number | null = null;
  if (best.startDistanceM != null && fits(best.startDistanceM) != null) start = best.startDistanceM;
  else {
    // An older effort: try the stretch ending at each sample, keep the one closest to the saved time.
    let score = Infinity;
    for (let j = 1; j < n; j++) {
      const s = fits(dist[j] - climb.length);
      if (s != null && s < score) {
        score = s;
        start = dist[j] - climb.length;
      }
    }
  }
  if (start == null) return null;
  const from = start;
  const t0 = at(time, from);
  const scale = best.timeSec / (at(time, from + climb.length) - t0);
  return (metres) => (at(time, from + Math.max(0, Math.min(climb.length, metres))) - t0) * scale;
}

/** Seconds behind (+) or ahead (−) of the best, as the banner writes it. */
export function deltaText(delta: number): string {
  const sec = Math.round(Math.abs(delta));
  return sec === 0 ? '0:00' : `${delta < 0 ? '−' : '+'}${formatDuration(sec)}`;
}
