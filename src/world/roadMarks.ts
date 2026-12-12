/**
 * How the ridden road's own lines are painted at a sample (bits, per sample; sideRoads.ts sets
 * them, road.ts paints by them): no centre line, an edge line broken across a side road's mouth,
 * or left out (a roundabout's island side). Own file so road.ts does not import sideRoads.ts.
 */
export const MARK_NO_CENTRE = 1;
export const MARK_LEFT_BROKEN = 2;
export const MARK_RIGHT_BROKEN = 4;
export const MARK_LEFT_OFF = 8;
export const MARK_RIGHT_OFF = 16;

/**
 * A side road's mouth on the ridden road: from s0 to s1 metres along (s0 < s1; may run past
 * either end of the lap) on `side` (-1 left, 1 right) the mouth's own surface and kerb returns
 * take over, so road.ts draws no shoulder or bank there.
 */
export interface RoadOpening {
  side: number;
  s0: number;
  s1: number;
}
