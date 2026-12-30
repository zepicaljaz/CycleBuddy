/**
 * The daily load behind the site's fitness charts, light enough for the homepage: no roads, no
 * physics, only days and load. The list is the load of the example rider's rides
 * (exampleRider.ts, `exampleDays`); tests/site.test.js says when it has to be copied again.
 */
import { loadSeries, type DayLoad } from '../analytics/metrics';
import type { RideSummary } from '../storage/types';

/** [days ago, load] of each ride, oldest first. */
export const EXAMPLE_LOAD: [number, number][] = [
  [180, 47], [178, 37], [176, 110], [173, 37], [171, 28], [169, 78], [166, 53], [164, 44], [163, 115], [162, 90],
  [159, 48], [155, 66], [152, 29], [150, 63], [148, 109], [145, 48], [143, 49], [141, 74], [138, 32], [136, 28],
  [135, 121], [134, 89], [131, 40], [127, 66], [124, 10], [122, 73], [121, 64], [120, 107], [117, 37], [115, 54],
  [114, 64], [113, 77], [111, 40], [110, 28], [108, 63], [107, 120], [106, 88], [99, 65], [98, 60], [97, 77],
  [96, 64], [94, 31], [93, 63], [92, 103], [90, 34], [89, 44], [87, 73], [86, 62], [85, 77], [83, 11],
  [82, 31], [81, 69], [80, 41], [79, 110], [78, 83], [75, 53], [71, 63], [69, 28], [68, 37], [67, 69],
  [66, 53], [65, 67], [64, 103], [62, 65], [61, 63], [60, 68], [59, 41], [58, 63], [57, 74], [55, 41],
  [54, 36], [53, 70], [52, 49], [51, 114], [50, 85], [47, 62], [43, 63], [41, 54], [39, 68], [38, 42],
  [37, 64], [36, 104], [35, 62], [35, 69], [34, 43], [33, 58], [32, 66], [31, 64], [30, 61], [29, 74],
  [28, 75], [27, 33], [26, 60], [25, 66], [24, 75], [23, 105], [22, 79], [21, 74], [19, 49], [15, 61],
  [13, 58], [12, 46], [11, 69], [10, 31], [9, 61], [8, 100], [7, 72], [5, 37], [1, 62],
];

/** Fitness, fatigue and form day by day, by the game's own formula, for rides given as [days ago, load]. */
export function seriesOf(loads: readonly (readonly [number, number])[], now: Date): DayLoad[] {
  // An hour at FTP is 100: a ride of that intensity with this load lasts load x 36 seconds.
  const rides = loads.map(([daysAgo, load]) => ({
    startedAt: new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, 12).toISOString(),
    durationSec: load * 36,
    normalizedPower: 200,
  }) as RideSummary);
  return loadSeries(rides, () => 200, now);
}
