// Hill climb races: riders keep clear of each other. Each rider picks a free line past slower ones,
// moves over to it, and waits behind the wheel ahead only while no line is free. Everything is worked
// out in metres as drawn on the road (`y`, positive to the right of the way the race runs), so a
// narrow road counts as narrow. Free rides, time trials and road races have rules of their own.
import type { Route } from '../routes/route';
import { clamp } from '../util/math';

/** The parts of a `Racer` this needs. */
export interface Spaced {
  s: number;
  v: number;
  lat: number;
  latTarget: number;
  /** Where they started across the road, and come back to. */
  homeLat: number;
  isPlayer: boolean;
  /** Kept to the speed of the wheel ahead a moment ago: they want to be past it. */
  held?: boolean;
}

/** A bike's length, wheel to wheel, and a hand's width. Closer than this along the road, riders are side by side. */
export const BIKE_LENGTH = 1.8;
/** Side by side, riders stay at least this far apart, middle to middle. Bars and elbows are about 0.5 m wide. */
export const BIKE_WIDTH = 0.6;
/** Nearer than this to the same line, a rider is behind the wheel ahead and not beside it. */
const IN_LINE = BIKE_WIDTH - 0.03;
/** A line to ride past somebody leaves this much. */
const PASS_WIDTH = 0.76;
/** The gap a rider sits at behind a wheel they cannot pass. */
const WHEEL_GAP = 2;
/** Looking for a way past starts this many seconds before the wheel ahead is reached. */
const LOOK_S = 4;
/** Nobody looks further up the road than this (m), nor less far than the second. */
const LOOK_MOST = 16;
const LOOK_LEAST = 3;
/** A rider closes in on a wheel this much slower for every metre nearer, m/s. */
const CLOSE_IN = 0.8;
/** The speed a rider held on a wheel is taken to have in hand, m/s. */
const HELD = 0.3;
/** They ease off for it no harder than this, m/s², unless the bikes would touch. */
const EASE = 2;
/** Somebody you are about to run into picks up this fast, m/s². */
const YIELD = 6;
/** Sideways, m/s: at most this, and never more than this share of the speed up the road. */
const SIDE_RATE = 1;
const SIDE_SHARE = 0.4;
/** On a wide road the field keeps off the far left, as it starts. Metres from the middle. */
const LEFT_MOST = 2.6;
const RIGHT_MOST = 2.75;
/** Passing, riders would rather be right of here than over on the left. */
const HOME = 1.4;
/** Back to their own side of the road after a pass, m/s. */
const HOME_RATE = 0.3;
/** A road this much either side of the middle or less has no room to keep off its edge. */
const NARROW = 1.55;
/** Vehicles are parked at both edges past the line (`PARKED` in `world/convoy.ts`): riders keep this much further in there. */
const PARKED_FROM = -30;
const PARKED_ROOM = { left: 0.5, right: 0.9 };

interface Spot {
  r: Spaced;
  /** Metres up the course before this step, and across the road. */
  along: number;
  /** The same after this step, once they have moved. */
  next: number;
  y: number;
  /** Where they are heading across the road. */
  to: number;
  v: number;
}

/** One race's riders and the way they stand apart. Reused every step: nothing is allocated after the first. */
export class Spacing {
  private spots: Spot[] = [];
  private near: Spot[] = [];

  constructor(private route: Route, private dir: 1 | -1, private startS: number, private finishAlong: number) {}

  /** Sets speeds and moves everybody sideways for the next `dt`. `order` is the field, first rider first; without you while you are parked. */
  step(order: readonly Spaced[], dt: number, withPlayer = true): void {
    const { route, dir, spots } = this;
    while (spots.length < order.length) spots.push({ r: order[0], along: 0, next: 0, y: 0, to: 0, v: 0 });
    let n = 0;
    let me = -1;
    for (const r of order) {
      if (r.isPlayer && !withPlayer) continue;
      if (r.isPlayer) me = n;
      const p = spots[n++];
      p.r = r;
      p.along = (r.s - this.startS) * dir;
      p.next = p.along;
      p.y = route.rideOffset(r.s, r.lat, dir) * dir;
      p.to = route.rideOffset(r.s, r.latTarget, dir) * dir;
      p.v = r.v;
    }
    // You first: your speed is your own power's, so the others make way. Then from the front back.
    if (me >= 0) this.move(me, n, dt);
    for (let i = 0; i < n; i++) if (i !== me) this.move(i, n, dt);
  }

  private move(i: number, n: number, dt: number): void {
    const { route, dir, spots, near } = this;
    const p = spots[i];
    near.length = 0;
    for (let j = i - 1; j >= 0 && spots[j].along - p.along < LOOK_MOST; j--) near.push(spots[j]);
    for (let j = i + 1; j < n && p.along - spots[j].along < LOOK_MOST; j++) near.push(spots[j]);
    const reach = route.rideReach(p.r.s) * 0.99;
    // Off the edge line where the road has the room.
    const most = Math.max(Math.min(reach, NARROW), reach - 0.3);
    let right = Math.min(most, RIGHT_MOST), left = -Math.min(most, LEFT_MOST);
    if (p.along > this.finishAlong + PARKED_FROM) {
      right = Math.min(right, reach - PARKED_ROOM.right);
      left = Math.max(left, PARKED_ROOM.left - reach);
    }
    // The room between the riders alongside: nobody moves across one of them.
    let lo = -Infinity, hi = Infinity;
    for (const o of near) {
      const gap = o.along - p.along;
      const off = o.y - p.y;
      const inLine = Math.abs(off) < IN_LINE;
      const rightOf = off > 0 || (off === 0 && gap > 0);
      if (Math.abs(gap) >= BIKE_LENGTH) {
        // Nor cuts in right in front of somebody faster, or onto a wheel they would have to brake for.
        const closing = gap < 0 ? o.v - p.v : p.v - o.v;
        if (inLine || closing <= 0 || Math.abs(gap) >= WHEEL_GAP + closing / CLOSE_IN) continue;
      } else if (inLine && Math.abs(gap) > BIKE_LENGTH / 2) {
        // Half on a wheel: the rider behind drops back (`hold`), and nobody moves further in.
        if (rightOf) hi = Math.min(hi, p.y);
        else lo = Math.max(lo, p.y);
        continue;
      }
      if (rightOf) hi = Math.min(hi, o.y - BIKE_WIDTH);
      else lo = Math.max(lo, o.y + BIKE_WIDTH);
    }
    let to = clamp(p.to, left, right);
    if (this.cost(p, to) > 0) to = this.pick(p, to, left, right, lo, hi);
    else {
      // Clear road: ease back to their own side, as long as it is clear there too.
      const home = clamp(clamp(route.rideOffset(p.r.s, p.r.homeLat, dir) * dir, left, right), lo, hi);
      const back = to + clamp(home - to, -HOME_RATE * dt, HOME_RATE * dt);
      if (lo <= hi && Math.abs(home - to) > 0.1 && this.cost(p, to + clamp(home - to, -0.4, 0.4)) === 0) to = back;
    }
    p.to = to;
    const side = Math.min(SIDE_RATE, Math.max(0.05, p.v * SIDE_SHARE)) * dt;
    // Squeezed from both sides, the middle of what there is.
    const goal = lo > hi ? (lo + hi) / 2 : clamp(to, lo, hi);
    p.y += clamp(goal - p.y, -side, side);
    if (!p.r.isPlayer) this.hold(p, dt);
    p.next = p.along + p.v * dt;
    p.r.v = p.v;
    p.r.lat = route.latForOffset(p.r.s, p.y * dir, dir);
    p.r.latTarget = route.latForOffset(p.r.s, p.to * dir, dir);
  }

  /** How much is in the way on the line `y`: 0 for a clear one. */
  private cost(p: Spot, y: number): number {
    let sum = 0;
    for (const o of this.near) {
      const gap = o.along - p.along;
      const off = Math.min(Math.abs(o.y - y), Math.abs(o.to - y));
      if (off >= PASS_WIDTH) continue;
      const beside = Math.abs(gap) < BIKE_LENGTH;
      // You coming up from behind count as somebody in the way: the line is yours.
      // Held on a wheel the speeds are the same, so being held counts as catching it.
      const closing = gap > 0 ? Math.max(p.v - o.v, p.r.held ? HELD : 0) : o.r.isPlayer ? o.v - p.v : 0;
      const look = clamp(closing * LOOK_S + WHEEL_GAP, LOOK_LEAST, LOOK_MOST);
      if (!beside && (closing < 0.05 || Math.abs(gap) > look)) continue;
      if (beside && off >= BIKE_WIDTH + 0.02) continue;
      sum += 1 + 2 * (1 - Math.abs(gap) / LOOK_MOST) * (1 - off / PASS_WIDTH);
    }
    return sum;
  }

  /** The best line across the road: clear, not far, and rather to the right than over on the left. */
  private pick(p: Spot, now: number, left: number, right: number, lo: number, hi: number): number {
    let best = now, least = Infinity;
    const consider = (y: number) => {
      if (y < left || y > right) return;
      // Out of reach for now: somebody is alongside on the way there.
      const barred = y < lo || y > hi ? 0.8 : 0;
      const c = this.cost(p, y) * 2 + Math.abs(y - p.y) * 0.5 + Math.max(0, HOME - y) * 0.12 + barred + (y === now ? 0 : 0.15);
      if (c < least) {
        least = c;
        best = y;
      }
    };
    consider(now);
    consider(left);
    consider(right);
    for (const o of this.near) {
      consider(o.y - PASS_WIDTH);
      consider(o.y + PASS_WIDTH);
      if (o.to !== o.y) {
        consider(o.to - PASS_WIDTH);
        consider(o.to + PASS_WIDTH);
      }
    }
    return best;
  }

  /** Keeps a rider off the wheel ahead while they are still in its line. */
  private hold(p: Spot, dt: number): void {
    let top = Infinity, wall = Infinity, least = 0;
    for (const o of this.near) {
      if (Math.abs(o.y - p.y) >= IN_LINE) continue;
      const gap = o.along - p.along;
      if (gap > 0) {
        top = Math.min(top, o.v + (gap - WHEEL_GAP) * CLOSE_IN);
        // Too near already, they drop back at a walk, not to a stop.
        wall = Math.min(wall, Math.max(o.v - 1, (o.next - BIKE_LENGTH - p.along) / dt));
      } else if (o.r.isPlayer) {
        // You on their wheel with no line past yet: they pick up until there is one.
        least = Math.max(least, o.v + (gap + WHEEL_GAP) * CLOSE_IN);
      }
    }
    if (least > p.v) p.v = Math.min(least, p.v + YIELD * dt);
    p.r.held = p.v > top;
    if (p.v > top) p.v = Math.max(top, p.v - EASE * dt);
    if (p.v > wall) p.v = Math.max(wall, 0);
  }
}
