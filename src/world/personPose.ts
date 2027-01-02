import * as THREE from 'three';

/*
 * How a person on foot moves (the model is personModel.ts, the drawing people.ts).
 *
 * Person frame: +x the way the person faces, +y up, +z the right-hand side, feet on y = 0. Metres,
 * radians. The body is the cyclist's: the same legs, arms and head, standing 1.79 m tall.
 *
 * A pose is a short list of numbers: where the hips are, how the body bends, where each ankle
 * stands and how each arm is held. `PersonPose.solve` turns it into nineteen bones. The legs are
 * always worked out from the hip to the ankle, so a foot on the ground stays where it is whatever
 * the body does, and two poses can be mixed number by number (`mixPose`) without a foot slipping
 * off the ground or a knee jumping.
 */

export const PELVIS = 0;
export const CHEST = 1;
export const HEAD = 2;
/** Upper arm, forearm, hand, fingers: left, right. */
export const ARM = [3, 7] as const;
/** Thigh, shin, foot, toes: left, right. */
export const LEG = [11, 15] as const;
export const BONES = 19;

export const THIGH = 0.44;
export const SHIN = 0.42;
export const UPPER_ARM = 0.29;
export const FOREARM = 0.255;

/** Joints of the model at rest: standing straight, arms straight and out to the sides by `ARM_REST`. The right side; the left is its mirror image. */
export const ANKLE_Y = 0.079;
export const LEG_Z = 0.095;
export const HIP_Y = ANKLE_Y + SHIN + THIGH;
export const WAIST_AT = new THREE.Vector3(-0.004, 1.085, 0);
export const NECK_AT = new THREE.Vector3(-0.012, 1.505, 0);
export const SHOULDER_AT = new THREE.Vector3(-0.012, 1.414, 0.172);
export const ARM_REST = (48 * Math.PI) / 180;
/** From the wrist to where the fingers bend. */
export const PALM = 0.088;
/** The shoe along the ground, from the ankle: back of the heel, where the toes bend. */
export const HEEL = -0.062;
export const BALL = 0.118;

// ---------------------------------------------------------------- the list of numbers

/** Hip centre, then the hips' turn: forward bend, turn to the left, lean to the right. */
export const P_HIP = 0;
/** Back against the hips: the same three. */
export const P_CHEST = 6;
/** Head, in the person's own frame and not the back's, so a runner looks ahead: forward bend, turn to the left, lean to the right. */
export const P_HEAD = 9;
/** Per foot: where the sole stands (the spot under the ankle of the flat foot: x, y, z), rolled up over the toes (below 0 back on the heel), toes out, toes bent up, knee out. */
export const P_FOOT = [12, 19] as const;
/** Per arm: forward, out, turned in, elbow, palm turned, wrist, fist, then a place for the wrist (x, y, z) and how far it goes there, and how flat the hand lies (share, fingers' direction to the inside, fingers down). */
export const P_ARM = [26, 40] as const;
const ARM_N = 14;
export const POSE_N = 54;

export type Pose = Float32Array;
export const newPose = (): Pose => stand(new Float32Array(POSE_N));

/** `out` = a mixed towards b by k (0..1). `out` may be a or b. */
export function mixPose(a: Pose, b: Pose, k: number, out: Pose): Pose {
  for (let i = 0; i < POSE_N; i++) out[i] = a[i] + (b[i] - a[i]) * k;
  return out;
}

/** Eases 0..1 in and out. */
export const ease = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (6 * t - 15) + 10));
const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- feet

/** Ankle of a foot rolled by `heel`, from the flat foot's spot on the ground: it turns over the ball of the foot, or back over the heel. */
const rollX = (heel: number): number => {
  const pivot = heel > 0 ? BALL : HEEL;
  return pivot - pivot * Math.cos(heel) + ANKLE_Y * Math.sin(heel);
};
const rollY = (heel: number): number => (heel > 0 ? BALL : HEEL) * Math.sin(heel) + ANKLE_Y * Math.cos(heel);

/** Puts a foot down at (x, z), its sole `y` over the ground. `heel` lifts the heel (radians) with the toes staying down; below 0 the toes lift and it stands on its heel. */
export function plant(p: Pose, k: number, x: number, z: number, heel = 0, out = 0.12, y = 0): void {
  const o = P_FOOT[k];
  p[o] = x;
  p[o + 1] = y;
  p[o + 2] = z;
  p[o + 3] = heel;
  p[o + 4] = out;
  p[o + 5] = heel > 0 ? heel : 0;
}

/** One arm by its angles. */
export function arm(p: Pose, k: number, swing: number, out: number, elbow: number, twist = 0, pron = 0, wrist = 0, fist = 0.2): void {
  const o = P_ARM[k];
  p[o] = swing;
  p[o + 1] = out;
  p[o + 2] = twist;
  p[o + 3] = elbow;
  p[o + 4] = pron;
  p[o + 5] = wrist;
  p[o + 6] = fist;
  for (let i = 7; i < ARM_N; i++) p[o + i] = 0;
}

/** Takes the wrist to a place in the person's frame; the arm's angles still say which way the elbow points. `flat` lays the palm down, fingers ahead. */
export function reach(p: Pose, k: number, x: number, y: number, z: number, share = 1, flat = 0, inward = 0, down = 0): void {
  const o = P_ARM[k] + 7;
  p[o] = x;
  p[o + 1] = y;
  p[o + 2] = z;
  p[o + 3] = share;
  p[o + 4] = flat;
  p[o + 5] = inward;
  p[o + 6] = down;
}

const body = (p: Pose, x: number, y: number, z: number, lean = 0, turn = 0, roll = 0): void => {
  p[0] = x;
  p[1] = y;
  p[2] = z;
  p[3] = lean;
  p[4] = turn;
  p[5] = roll;
};
const back = (p: Pose, lean: number, turn = 0, roll = 0): void => {
  p[6] = lean;
  p[7] = turn;
  p[8] = roll;
};
const head = (p: Pose, nod: number, turn = 0, roll = 0): void => {
  p[9] = nod;
  p[10] = turn;
  p[11] = roll;
};
export { body as setHips, back as setBack, head as setHead };

// ---------------------------------------------------------------- standing

/** Standing at ease, arms hanging, weight moving slowly from one leg to the other. `t` in seconds. */
export function stand(p: Pose, t = 0, calm = 1): Pose {
  const w = Math.sin(t * 0.9) * calm;
  const breath = Math.sin(t * 1.9);
  body(p, -0.004, HIP_Y - 0.022 - 0.006 * Math.abs(w), 0.016 * w, 0.01, 0, 0.035 * w);
  back(p, 0.03 + 0.008 * breath, 0.02 * w, -0.045 * w);
  head(p, 0.02, 0, 0.01 * w);
  for (let k = 0; k < 2; k++) {
    const side = k ? 1 : -1;
    plant(p, k, k ? 0.02 : -0.02, side * 0.088);
    p[P_FOOT[k] + 6] = 0.12;
    arm(p, k, 0.06 + 0.02 * breath, 0.1 + 0.01 * breath, 0.24, 0.16);
  }
  return p;
}

// ---------------------------------------------------------------- walking and running

/** Smooth curve through (ts, vs), flat past both ends. */
function along(ts: readonly number[], vs: readonly number[], t: number): number {
  const n = ts.length;
  if (t <= ts[0]) return vs[0];
  if (t >= ts[n - 1]) return vs[n - 1];
  let i = 0;
  while (t > ts[i + 1]) i++;
  const slope = (k: number): number => (k <= 0 || k >= n - 1 ? 0 : (vs[k + 1] - vs[k - 1]) / (ts[k + 1] - ts[k - 1]));
  return hermite(vs[i], slope(i), vs[i + 1], slope(i + 1), (t - ts[i]) / (ts[i + 1] - ts[i]), ts[i + 1] - ts[i]);
}

/** Cubic from value a with slope ma to value b with slope mb, over `h`. */
function hermite(a: number, ma: number, b: number, mb: number, s: number, h: number): number {
  const s2 = s * s;
  const s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * a + (s3 - 2 * s2 + s) * ma * h + (3 * s2 - 2 * s3) * b + (s3 - s2) * mb * h;
}

/** A way of going on foot. Everything is over one whole cycle (left step and right step). */
interface Gait {
  /** Share of the cycle a foot is on the ground. */
  duty: number;
  /** Where the flat foot is under the body halfway through its time on the ground. */
  under: number;
  /** Foot's turn while it is on the ground: share of that time, radians (heel up is +, toes up is -). */
  rollT: readonly number[];
  roll: readonly number[];
  /** Foot in the air, by share of the time in the air: its turn, and the ankle's height between its first and last. */
  airT: readonly number[];
  airRoll: readonly number[];
  airY: readonly number[];
  /** How far the ankle hangs back from a straight glide forward while it is in the air. */
  lag: number;
  track: number;
}

const WALK: Gait = {
  duty: 0.605,
  under: -0.1,
  rollT: [0, 0.07, 0.14, 0.5, 0.68, 0.84, 1],
  roll: [-0.34, -0.16, 0, 0, 0.18, 0.62, 1.16],
  airT: [0, 0.16, 0.36, 0.58, 0.8, 1],
  airRoll: [1.16, 1.1, 0.52, 0.04, -0.3, -0.34],
  airY: [0, 0.222, 0.18, 0.118, 0.122, 0],
  lag: 0.06,
  track: 0.062,
};
/**
 * Running: on the ground as in walking; in the air the leg goes by its joints, as a person's does at about 3.5 m/s.
 * Share of the time in the air: thigh ahead of the upright, bend of the knee, heel up (degrees).
 */
const RUN = {
  duty: 0.312,
  under: -0.1,
  rollT: [0, 0.1, 0.2, 0.5, 0.7, 0.86, 1],
  roll: [-0.14, -0.05, 0, 0.05, 0.27, 0.66, 1.06],
  track: 0.046,
  airT: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1],
  thigh: [-22, -24, -15.5, -2, 14.5, 27.5, 36.5, 39, 36.5, 31, 27],
  knee: [20, 36, 59, 80.5, 94, 95.5, 83.5, 60.5, 37, 24, 18],
  heel: [60.7, 71, 82, 86, 79, 64, 41, 16, -5, -11, -8],
} as const;

/**
 * One foot at share `u` of its cycle (0 is where it lands), for a person who covers `stride` metres a cycle.
 * On the ground the spot it stands on moves back exactly as fast as the person moves ahead.
 */
function step(p: Pose, k: number, g: Gait, duty: number, u: number, stride: number): void {
  u -= Math.floor(u);
  const o = P_FOOT[k];
  const side = k ? 1 : -1;
  const from = g.under + (stride * duty) / 2;
  p[o + 2] = side * g.track;
  p[o + 4] = 0.1;
  p[o + 6] = 0.06;
  if (u < duty) {
    const heel = along(g.rollT, g.roll, u / duty);
    p[o] = from - stride * u;
    p[o + 1] = 0;
    p[o + 3] = heel;
    p[o + 5] = Math.max(0, heel);
    return;
  }
  const s = (u - duty) / (1 - duty);
  const last = g.roll.length - 1;
  const air = 1 - duty;
  const x0 = from - stride * duty + rollX(g.roll[last]);
  const x1 = from + rollX(g.roll[0]);
  const heel = along(g.airT, g.airRoll, s);
  // Leaves and meets the ground going back with it; hangs behind first, then swings through.
  const x = hermite(x0, -stride * 0.55, x1, -stride * 0.55, s, air);
  p[o] = x - g.lag * Math.sin(Math.PI * s) ** 2 * (1 - 0.55 * s) - rollX(heel);
  const ys = g.airY;
  const n = ys.length - 1;
  const y0 = rollY(g.roll[last]);
  const y1 = rollY(g.roll[0]);
  _ys.length = n + 1;
  for (let i = 0; i <= n; i++) _ys[i] = i === 0 ? y0 : i === n ? y1 : ys[i];
  p[o + 1] = along(g.airT, _ys, s) - rollY(heel);
  p[o + 3] = heel;
  p[o + 5] = Math.max(0, g.roll[last] * (1 - ease(s / 0.36)));
  p[o + 2] = side * (g.track + 0.012 * Math.sin(Math.PI * s));
}
const _ys: number[] = [];

/** One running foot at share `u` of its cycle; the hips are already in the pose. */
function stride(p: Pose, k: number, duty: number, u: number, length: number, v: number): void {
  u -= Math.floor(u);
  const o = P_FOOT[k];
  const side = k ? 1 : -1;
  const from = RUN.under + (length * duty) / 2;
  p[o + 2] = side * RUN.track;
  p[o + 4] = 0.1;
  p[o + 6] = 0.04;
  if (u < duty) {
    const heel = along(RUN.rollT, RUN.roll, u / duty);
    p[o] = from - length * u;
    p[o + 1] = 0;
    p[o + 3] = heel;
    p[o + 5] = Math.max(0, heel);
    return;
  }
  const air = 1 - duty;
  const s = (u - duty) / air;
  // Faster lifts the knee and the heel higher.
  const kt = 0.72 + (0.28 * v) / 3.5;
  const kk = 0.76 + (0.24 * v) / 3.5;
  // The joints lead, but the foot leaves the ground and meets it again with the ground's own place and speed: no jerk at either end.
  const E = 1e-3;
  misfit(1, p[0], from, length, duty, k ? 0.5 : 0, kt, kk, _off);
  misfit(1 - E, p[0], from, length, duty, k ? 0.5 : 0, kt, kk, _b);
  const vx0 = ((_off.x - _b.x) / (E * duty)) * air;
  const vy0 = ((_off.y - _b.y) / (E * duty)) * air;
  misfit(0, p[0], from, length, duty, k ? 0.5 : 0, kt, kk, _on);
  misfit(E, p[0], from, length, duty, k ? 0.5 : 0, kt, kk, _b);
  const vx1 = ((_b.x - _on.x) / (E * duty)) * air;
  const vy1 = ((_b.y - _on.y) / (E * duty)) * air;
  const near = 1 - ease(s / 0.55);
  const far = ease((s - 0.45) / 0.55);
  const go = s < LEAVE ? s * (1 - s / LEAVE) ** 2 : 0;
  const come = s > 1 - LAND ? (s - 1) * (1 - (1 - s) / LAND) ** 2 : 0;
  const heel = (along(RUN.airT, RUN.heel, s) * Math.PI) / 180;
  swingLeg(s, kt, kk, _a);
  p[o] = p[0] + _a.x + _off.x * near + _on.x * far + vx0 * go + vx1 * come - rollX(heel);
  p[o + 1] = Math.max(0, p[1] + _a.y + _off.y * near + _on.y * far + vy0 * go + vy1 * come - rollY(heel));
  // A leg in the air never pulls the hips down: it bends instead.
  const ax = p[o] + rollX(heel) - p[0];
  const ay = p[o + 1] + rollY(heel) - p[1];
  const away = Math.hypot(ax, ay);
  const most = (THIGH + SHIN) * 0.972;
  const over = away - most;
  if (over > -0.02) {
    const cut = over > 0.02 ? over : (over + 0.02) ** 2 / 0.08;
    const keep = (ease(s / 0.12) * ease((1 - s) / 0.1) * cut) / away;
    p[o] -= ax * keep;
    p[o + 1] -= ay * keep;
  }
  p[o + 3] = heel;
  p[o + 5] = Math.max(0, RUN.roll[RUN.roll.length - 1] * (1 - ease(s / 0.36)));
  p[o + 2] = side * (RUN.track + 0.02 * Math.sin(Math.PI * s));
}
/** Share of the time in the air over which the foot takes up its own speed, and comes back to the ground's. */
const LEAVE = 0.15;
const LAND = 0.11;
const _off = { x: 0, y: 0 };
const _on = { x: 0, y: 0 };
const _a = { x: 0, y: 0 };
const _b = { x: 0, y: 0 };
/** How far the ground's place for the ankle is from where the joints have it, at share `at` of the time on the ground (near 1 the foot leaves, near 0 it lands). */
function misfit(at: number, hipX: number, from: number, length: number, duty: number, shift: number, kt: number, kk: number, out: { x: number; y: number }): void {
  const w = at * duty;
  const heel = along(RUN.rollT, RUN.roll, at);
  swingLeg(at < 0.5 ? 1 : 0, kt, kk, out);
  out.x = from - length * w + rollX(heel) - hipX - out.x;
  out.y = rollY(heel) - runHip(w + shift) - out.y;
}
/** Height of a runner's hips. Down once into each step, up once between the two: a second dip is what makes a runner look broken. */
const runHip = (u: number): number => HIP_Y - 0.068 - 0.029 * Math.cos(2 * TAU * (u - 0.145));
/** Ankle from the hip for the leg's two angles in the air. */
function swingLeg(s: number, kt: number, kk: number, out: { x: number; y: number }): void {
  const thigh = (along(RUN.airT, RUN.thigh, s) * kt * Math.PI) / 180;
  const shin = thigh - (along(RUN.airT, RUN.knee, s) * kk * Math.PI) / 180;
  out.x = THIGH * Math.sin(thigh) + SHIN * Math.sin(shin);
  out.y = -THIGH * Math.cos(thigh) - SHIN * Math.cos(shin);
}

/** Lowers the hips where a leg would not reach its foot: that is what makes a walker sink with both feet spread. */
function within(p: Pose, soft = 0.03): void {
  const most = (THIGH + SHIN) * 0.992;
  for (let k = 0; k < 2; k++) {
    const o = P_FOOT[k];
    const roll = rollX(p[o + 3]);
    const dx = p[o] + roll - p[0];
    const dz = p[o + 2] - p[2] - (k ? LEG_Z : -LEG_Z);
    const top = p[o + 1] + rollY(p[o + 3]) + Math.sqrt(Math.max(0, most * most - dx * dx - dz * dz)) - 0.004;
    const h = Math.max(0, soft - Math.abs(p[1] - top)) / soft;
    p[1] = Math.min(p[1], top) - (h * h * soft) / 4;
  }
}

/** Seconds a cycle (two steps) takes at this speed. */
export const walkCycle = (v: number): number => 1.03 * Math.pow(1.4 / Math.max(0.4, v), 0.48);
export const runCycle = (v: number): number => 0.7 * Math.pow(3.5 / Math.max(1.5, v), 0.18);

/** Walking at `v` metres a second; `u` is the share of the cycle, 0 where the left heel lands. */
export function walk(p: Pose, u: number, v = 1.4): Pose {
  const stride = v * walkCycle(v);
  const big = Math.min(1.25, stride / 1.5);
  const a = u * TAU;
  const duty = WALK.duty * Math.pow(1.4 / Math.max(1, v), 0.2);
  const mid = a - duty * Math.PI;
  const swing = Math.cos(a - 0.15);
  // Lowest with both feet down, highest over the standing leg; over to that leg as it carries.
  body(p, 0.008 * Math.sin(2 * a), HIP_Y - 0.036 - 0.02 * big * Math.cos(2 * (a - 0.16)), -0.019 * Math.cos(mid), 0.05, -0.075 * big * swing, 0.055 * Math.cos(mid - 0.35));
  back(p, 0.02 + 0.012 * Math.cos(2 * a), 0.15 * big * swing, -0.065 * Math.cos(mid - 0.35));
  head(p, 0.03, 0.01 * swing, 0);
  step(p, 0, WALK, duty, u, stride);
  step(p, 1, WALK, duty, u + 0.5, stride);
  within(p);
  for (let k = 0; k < 2; k++) {
    // Each arm goes with the other side's leg, and its elbow bends a little more in front.
    const s = (k ? 1 : -1) * Math.cos(a - 0.42);
    arm(p, k, 0.05 + 0.4 * big * s, 0.1, 0.3 + 0.17 * big * (0.5 + 0.5 * (k ? 1 : -1) * Math.cos(a - 0.8)), 0.2, 0, 0, 0.45);
  }
  return p;
}

/** Running at `v` metres a second. */
export function run(p: Pose, u: number, v = 3.5): Pose {
  const length = v * runCycle(v);
  const big = Math.min(1.15, length / 2.45);
  const a = u * TAU;
  // Faster is shorter on the ground.
  const duty = RUN.duty * Math.pow(3.5 / Math.max(2, v), 0.8);
  const mid = a - duty * Math.PI;
  const swing = Math.cos(a - 0.1);
  body(p, 0, runHip(u), -0.012 * Math.cos(mid), 0.13, -0.12 * big * swing, 0.06 * Math.cos(mid - 0.3));
  back(p, 0.1 + 0.018 * Math.cos(2 * mid), 0.29 * big * swing, -0.07 * Math.cos(mid - 0.3));
  head(p, 0.06 + 0.014 * Math.cos(2 * mid - 0.7), 0.03 * swing, 0.008 * Math.cos(mid));
  stride(p, 0, duty, u, length, v);
  stride(p, 1, duty, u + 0.5, length, v);
  within(p, 0.006);
  for (let k = 0; k < 2; k++) {
    // From the elbow far back and the hand at the hip to the hand before the breastbone.
    const side = k ? 1 : -1;
    const s = side * Math.cos(a - 0.3);
    arm(p, k, -0.34 + 0.54 * big * s, 0.2 - 0.04 * s, 1.72 + 0.2 * side * Math.cos(a - 0.7), 0.42 + 0.16 * s, 0.15, 0.06 * side * Math.cos(a - 1.2), 0.86);
  }
  return p;
}

// ---------------------------------------------------------------- at the roadside

/** What a fan does. Each is a loop of `seconds`. */
export type Act = 'watch' | 'cheer' | 'clap' | 'wave' | 'fist' | 'flag' | 'photo' | 'jump' | 'lean' | 'point';

export const ACTS: Record<Act, { seconds: number; pose: (p: Pose, u: number) => Pose }> = {
  /** Arms down, looking up and down the road. */
  watch: {
    seconds: 8,
    pose: (p, u) => {
      const a = u * TAU;
      stand(p, 0, 0);
      body(p, -0.004, HIP_Y - 0.028, 0.024 * Math.sin(a), 0.01, 0.03 * Math.sin(a), 0.045 * Math.sin(a));
      back(p, 0.03 + 0.01 * Math.sin(4 * a), 0.1 * Math.sin(a + 0.5), -0.05 * Math.sin(a));
      head(p, 0.04, 0.42 * Math.sin(a + 0.9), 0.03 * Math.sin(a));
      for (let k = 0; k < 2; k++) arm(p, k, 0.05 + 0.025 * Math.sin(4 * a + k), 0.11, 0.28, 0.2);
      return p;
    },
  },
  /** Both arms up, shaking the fists, bouncing at the knees. */
  cheer: {
    seconds: 1.5,
    pose: (p, u) => {
      const a = u * TAU;
      const b = Math.sin(2 * a);
      stand(p, 0, 0);
      body(p, 0, HIP_Y - 0.06 + 0.034 * b, 0.014 * Math.sin(a), 0.02, 0.04 * Math.sin(a), 0.03 * Math.sin(a));
      back(p, -0.05 - 0.03 * b, 0.05 * Math.sin(a), -0.02 * Math.sin(a));
      head(p, -0.08, 0.06 * Math.sin(a), 0.03 * Math.sin(a));
      for (let k = 0; k < 2; k++) {
        plant(p, k, k ? 0.04 : -0.03, (k ? 1 : -1) * 0.13, 0.16 + 0.15 * b);
        arm(p, k, 2.55 + 0.18 * Math.sin(2 * a + k * 0.5), 0.42, 0.66 + 0.34 * Math.sin(2 * a + 1.2 + k * 0.4), 0.15, 0.5, 0, 1);
      }
      return p;
    },
  },
  clap: {
    seconds: 1.2,
    pose: (p, u) => {
      const a = u * TAU;
      // Three claps a loop: together quickly, apart slowly.
      const c = (u * 3) % 1;
      const open = c < 0.3 ? 1 - ease(c / 0.3) : ease((c - 0.3) / 0.7);
      stand(p, 0, 0);
      body(p, 0, HIP_Y - 0.028, 0.014 * Math.sin(a), 0.02, 0, 0.03 * Math.sin(a));
      back(p, 0.03 + 0.02 * (1 - open), 0.03 * Math.sin(a), -0.03 * Math.sin(a));
      head(p, 0.0, 0.05 * Math.sin(a), 0.02 * Math.sin(a));
      for (let k = 0; k < 2; k++) {
        const side = k ? 1 : -1;
        arm(p, k, 0.5, 0.24, 1.5, 0.35, 0, -0.1, 0.05);
        reach(p, k, 0.3, 1.24 + 0.012 * open, side * (0.032 + 0.115 * open));
      }
      return p;
    },
  },
  /** One open hand high, side to side; the other hangs. */
  wave: {
    seconds: 2.4,
    pose: (p, u) => {
      const a = u * TAU;
      const w = Math.sin(3 * a);
      stand(p, 0, 0);
      body(p, 0, HIP_Y - 0.03, 0.02 * Math.sin(a), 0.01, 0.03 * Math.sin(a), 0.045 * Math.sin(a));
      back(p, 0.0, 0.05 * Math.sin(a), -0.06 * Math.sin(a) - 0.03 * w);
      head(p, -0.02, 0.1 * Math.sin(a), 0.03 * w);
      arm(p, 0, 0.1, 0.13, 0.35, 0.25);
      arm(p, 1, 0.5, 2.35 + 0.22 * w, 0.34, 0, 1.35, 0.1 * w, 0.02);
      return p;
    },
  },
  /** One fist pumping. */
  fist: {
    seconds: 1.3,
    pose: (p, u) => {
      const a = u * TAU;
      const h = Math.sin(2 * a);
      stand(p, 0, 0);
      body(p, 0, HIP_Y - 0.05 + 0.02 * h, 0.01, 0.03, 0.05 * Math.sin(a), 0.03);
      back(p, 0.02 - 0.05 * h, 0.16 + 0.05 * h, -0.03);
      head(p, -0.04, 0.05 * Math.sin(a), 0.02);
      plant(p, 0, 0.13, -0.11);
      plant(p, 1, -0.12, 0.11, 0.1 + 0.08 * h);
      arm(p, 0, 0.45, 0.2, 1.5, 0.3, 0, 0, 0.9);
      arm(p, 1, 2.35 + 0.3 * h, 0.28, 1.25 - 0.6 * h, 0.1, 0.3, 0, 1);
      return p;
    },
  },
  /** A flag on a stick, over the head and back. */
  flag: {
    seconds: 2.6,
    pose: (p, u) => {
      const a = u * TAU;
      const w = Math.sin(2 * a);
      stand(p, 0, 0);
      body(p, 0, HIP_Y - 0.036, 0.022 * w, 0.01, 0.04 * w, 0.05 * w);
      back(p, -0.02, 0.06 * w, -0.1 * w);
      head(p, -0.03, 0.06 * w, 0.03 * w);
      plant(p, 0, 0.02, -0.14);
      plant(p, 1, 0.0, 0.14);
      arm(p, 0, 0.15, 0.2, 0.55, 0.3, 0, 0, 0.6);
      arm(p, 1, 1.95 + 0.12 * Math.cos(2 * a), 0.45 - 0.42 * w, 0.5, 0.1, 0, 0.35 * Math.sin(2 * a - 0.9), 0.9);
      return p;
    },
  },
  /** A phone in both hands at eye height, following the riders. */
  photo: {
    seconds: 6,
    pose: (p, u) => {
      const a = u * TAU;
      const turn = 0.16 * Math.sin(a);
      stand(p, 0, 0);
      body(p, 0, HIP_Y - 0.03, 0.01 * Math.sin(a), 0.02, 0.3 * turn, 0.02 * Math.sin(a));
      back(p, 0.03 + 0.008 * Math.sin(3 * a), 0.7 * turn, 0);
      head(p, 0.02, turn, 0.01);
      hold(p, 0.3, 1.58, 0.062, turn);
      return p;
    },
  },
  /** Off the ground, both arms up: children. */
  jump: {
    seconds: 0.95,
    pose: (p, u) => {
      // Crouch, push off, fly, land.
      const down = Math.exp(-(((u - 0.14) / 0.1) ** 2)) + 0.75 * Math.exp(-(((u - 0.86) / 0.09) ** 2));
      const f = (u - 0.28) / 0.46;
      const air = f > 0 && f < 1 ? 4 * f * (1 - f) : 0;
      const toes = clamp01(1 - Math.abs(u - 0.28) / 0.12) + clamp01(1 - Math.abs(u - 0.74) / 0.08);
      stand(p, 0, 0);
      body(p, 0, HIP_Y - 0.03 - 0.13 * down + 0.16 * air + 0.05 * clamp01(toes), 0, 0.03 + 0.18 * down, 0, 0);
      back(p, 0.02 + 0.12 * down - 0.08 * air, 0, 0);
      head(p, -0.06, 0, 0);
      for (let k = 0; k < 2; k++) {
        const side = k ? 1 : -1;
        plant(p, k, 0, side * 0.1, 0.55 * clamp01(toes) + 0.75 * clamp01(air * 2), 0.12, 0.13 * air);
        arm(p, k, 2.5 - 1.1 * down + 0.2 * air, 0.4, 0.7 + 0.4 * down - 0.35 * air, 0.1, 0.4, 0, 1);
      }
      return p;
    },
  },
  /** Bent forward, shouting, hands round the mouth. */
  lean: {
    seconds: 2,
    pose: (p, u) => {
      const a = u * TAU;
      const h = Math.sin(2 * a);
      stand(p, 0, 0);
      body(p, -0.03, HIP_Y - 0.06 + 0.012 * h, 0, 0.16, 0.04 * Math.sin(a), 0);
      back(p, 0.14 + 0.05 * h, 0.05 * Math.sin(a), 0);
      head(p, 0.0 + 0.04 * h, 0.08 * Math.sin(a), 0);
      plant(p, 0, 0.16, -0.1);
      plant(p, 1, -0.14, 0.11, 0.18);
      for (let k = 0; k < 2; k++) {
        arm(p, k, 0.9, 0.5, 2.0, 0.5, 0, 0, 0.25);
        reach(p, k, 0.27 + 0.03 * h, 1.45, (k ? 1 : -1) * 0.085);
      }
      return p;
    },
  },
  /** "There they come": one arm out along the road. */
  point: {
    seconds: 3.2,
    pose: (p, u) => {
      const a = u * TAU;
      const h = Math.sin(2 * a);
      stand(p, 0, 0);
      body(p, 0, HIP_Y - 0.032, 0.02, 0.01, -0.16, 0.03);
      back(p, 0.02, -0.2 + 0.03 * Math.sin(a), -0.03);
      head(p, 0, -0.5 + 0.06 * Math.sin(a), 0);
      arm(p, 0, 0.3, 0.22, 1.2, 0.4, 0, 0, 0.5);
      arm(p, 1, 1.42 + 0.06 * h, 0.42, 0.12, 0, 0, 0, 0.5);
      return p;
    },
  },
};

/** Both hands at a thing held in front of the face or the chest, `half` metres either side of its middle, turned with the body. */
export function hold(p: Pose, x: number, y: number, half: number, turn = 0): void {
  for (let k = 0; k < 2; k++) {
    const side = k ? 1 : -1;
    arm(p, k, 0.9, 0.5, 2.0, 0.55, 0, 0, 0.55);
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    reach(p, k, x * c + side * half * s, y - 0.06, side * half * c - x * s);
  }
}

// ---------------------------------------------------------------- down on the ground and up again

/** Height of the knee joint with the knee on the ground, and of the wrist with the hand flat on it. */
export const KNEE_DOWN = 0.058;
export const WRIST_DOWN = 0.045;
const TUCKED = 1.25;

/** One knee on the ground at x = `knee`, the foot behind it on its toes. */
function kneelOn(p: Pose, k: number, knee: number, z: number): void {
  const shin = Math.sqrt(SHIN ** 2 - (rollY(TUCKED) - KNEE_DOWN) ** 2);
  plant(p, k, knee - shin - rollX(TUCKED), z, TUCKED, 0);
  p[P_FOOT[k] + 6] = 0;
}
/** Hips at `x` and as high as a thigh from a knee on the ground at `knee` allows. */
const hipOver = (knee: number, x: number): number => KNEE_DOWN + Math.sqrt(Math.max(0, THIGH ** 2 - (x - knee) ** 2));
/** A hand flat on the ground. */
function handDown(p: Pose, k: number, x: number, z: number, inward = 0.15): void {
  arm(p, k, 1.3, 0.35, 0.5, 0.3, 0, 0, 0);
  reach(p, k, x, WRIST_DOWN, (k ? 1 : -1) * z, 1, 1, inward, -0.06);
}

/** Both knees down, body upright. */
export function kneelUp(p: Pose): Pose {
  stand(p, 0, 0);
  body(p, -0.03, hipOver(0, -0.03), 0, 0.06);
  back(p, 0.1);
  head(p, 0.35);
  for (let k = 0; k < 2; k++) {
    kneelOn(p, k, 0, (k ? 1 : -1) * 0.1);
    arm(p, k, 0.35, 0.16, 0.5, 0.2);
  }
  return p;
}
/** On hands and knees. */
export function allFours(p: Pose): Pose {
  stand(p, 0, 0);
  body(p, -0.06, hipOver(0, -0.06), 0, 1.02);
  back(p, 0.42);
  head(p, 0.95);
  for (let k = 0; k < 2; k++) {
    kneelOn(p, k, 0, (k ? 1 : -1) * 0.11);
    handDown(p, k, 0.5, 0.2);
  }
  return p;
}
/** On the knees with the lips to the ground, hips back over the heels. */
export function kissGround(p: Pose): Pose {
  stand(p, 0, 0);
  body(p, -0.3, hipOver(0, -0.3), 0, 1.5);
  back(p, 0.82);
  head(p, 1.32);
  for (let k = 0; k < 2; k++) {
    kneelOn(p, k, 0, (k ? 1 : -1) * 0.13);
    handDown(p, k, 0.36, 0.25, 0.25);
  }
  return p;
}
/** The right knee down, the left foot in front, a hand on the knee. */
export function oneKnee(p: Pose): Pose {
  stand(p, 0, 0);
  body(p, 0.02, hipOver(0, 0.02), 0, 0.2);
  back(p, 0.34);
  head(p, 0.25);
  kneelOn(p, 1, 0, 0.1);
  plant(p, 0, 0.4, -0.13);
  arm(p, 0, 1.0, 0.25, 0.9, 0.3, 0, 0, 0.3);
  reach(p, 0, 0.4, 0.55, -0.15);
  handDown(p, 1, 0.34, 0.24);
  p[P_ARM[1] + 10] = 0.75;
  return p;
}
/** A movement through set poses at set times: smooth, never past a pose and back, still where two poses agree (a foot that stands stands). */
export class Motion {
  readonly seconds: number;
  private readonly times: number[];
  private readonly values: Pose[];
  private readonly slopes: Pose[];

  constructor(keys: readonly [time: number, pose: Pose][]) {
    this.times = keys.map(([t]) => t);
    this.values = keys.map(([, v]) => v);
    this.seconds = this.times[this.times.length - 1];
    const n = keys.length;
    this.slopes = this.values.map((v, k) => v.map((_, i) => {
      if (k === 0 || k === n - 1) return 0;
      const h0 = this.times[k] - this.times[k - 1];
      const h1 = this.times[k + 1] - this.times[k];
      const a = (v[i] - this.values[k - 1][i]) / h0;
      const b = (this.values[k + 1][i] - v[i]) / h1;
      if (a * b <= 0) return 0;
      const [w0, w1] = [2 * h1 + h0, h1 + 2 * h0];
      return (w0 + w1) / (w0 / a + w1 / b);
    }));
  }

  at(t: number, out: Pose): Pose {
    const { times, values, slopes } = this;
    const n = times.length;
    if (t <= times[0]) return out.set(values[0]), out;
    if (t >= times[n - 1]) return out.set(values[n - 1]), out;
    let k = 0;
    while (t > times[k + 1]) k++;
    const h = times[k + 1] - times[k];
    const s = (t - times[k]) / h;
    for (let i = 0; i < POSE_N; i++) out[i] = hermite(values[k][i], slopes[k][i], values[k + 1][i], slopes[k + 1][i], s, h);
    return out;
  }
}

const key = (make: (p: Pose) => void): Pose => {
  const p = newPose();
  make(p);
  return p;
};
/** From hands and knees to the feet: a foot under the body, a push off the knee, the other foot beside it. Ends standing `RISE` metres ahead. */
export const RISE = 0.34;
export const getUp = (): Motion => new Motion([
  [0, key(allFours)],
  [0.24, key((p) => {
    allFours(p);
    body(p, -0.03, hipOver(0, -0.03), 0.02, 0.86, 0, 0.1);
    back(p, 0.36);
    head(p, 0.7);
    plant(p, 0, 0.0, -0.16, 0.5, 0.25, 0.1);
    handDown(p, 0, 0.47, 0.22);
  })],
  [0.52, key(oneKnee)],
  [0.84, key((p) => {
    oneKnee(p);
    body(p, 0.17, 0.66, -0.03, 0.5);
    back(p, 0.34);
    head(p, 0.3);
    plant(p, 1, p[P_FOOT[1]] + 0.03, 0.1, 0.98, 0.05);
    reach(p, 0, 0.4, 0.6, -0.15);
    arm(p, 1, 0.1, 0.25, 0.5, 0.2);
  })],
  [1.1, key((p) => {
    stand(p, 0, 0);
    body(p, 0.3, 0.84, -0.05, 0.3, 0, -0.06);
    back(p, 0.2);
    head(p, 0.18);
    plant(p, 0, 0.4, -0.13);
    plant(p, 1, 0.06, 0.1, 0.5, 0.08, 0.09);
    arm(p, 0, 0.3, 0.2, 0.55, 0.2);
    arm(p, 1, -0.05, 0.22, 0.4, 0.2);
  })],
  [1.42, key((p) => {
    stand(p, 0, 0);
    body(p, RISE, HIP_Y - 0.03, 0.005, 0.05);
    back(p, 0.06);
    head(p, 0.05);
    plant(p, 0, 0.4, -0.13);
    plant(p, 1, 0.3, 0.11, 0.02);
  })],
  [1.75, key((p) => {
    stand(p, 0, 0);
    body(p, RISE, HIP_Y - 0.02, 0.0, 0.01);
    plant(p, 0, 0.4, -0.13);
    plant(p, 1, 0.3, 0.11);
  })],
]);
/** From upright on the knees down to the ground for a kiss, and up a little. */
export const kissRoad = (): Motion => new Motion([
  [0, key(kneelUp)],
  [0.38, key((p) => mixHands(p))],
  [0.8, key(kissGround)],
  [1.2, key(kissGround)],
  [1.75, key((p) => {
    allFours(p);
    body(p, -0.12, hipOver(0, -0.12), 0, 0.95);
    back(p, 0.35);
    head(p, 0.55);
    for (let k = 0; k < 2; k++) handDown(p, k, 0.36, 0.25, 0.25);
  })],
]);
function mixHands(p: Pose): void {
  allFours(p);
  body(p, -0.14, hipOver(0, -0.14), 0, 1.0);
  back(p, 0.4);
  head(p, 1.1);
  for (let k = 0; k < 2; k++) handDown(p, k, 0.36, 0.25, 0.25);
}
// ---------------------------------------------------------------- from pose to bones

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _d = new THREE.Vector3();
const _n = new THREE.Vector3();
const _bx = new THREE.Vector3();
const _by = new THREE.Vector3();
const _bz = new THREE.Vector3();
const _m = new THREE.Matrix4();

/** `out` = turned left by `turn`, bent forward by `lean`, leant right by `roll`. */
function turned(out: THREE.Quaternion, lean: number, turn: number, roll: number): THREE.Quaternion {
  out.setFromAxisAngle(Y, turn);
  out.multiply(_r.setFromAxisAngle(Z, -lean));
  return out.multiply(_r.setFromAxisAngle(X, roll));
}

/** A limb bone's own frame: y up the bone (away from where it points), z the joint's hinge. */
function limbFrame(dir: THREE.Vector3, hinge: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  _by.copy(dir).normalize().negate();
  _bz.copy(hinge).addScaledVector(_by, -hinge.dot(_by)).normalize();
  _bx.crossVectors(_by, _bz);
  return out.setFromRotationMatrix(_m.makeBasis(_bx, _by, _bz));
}

/** Middle joint of a two-bone limb from `a` towards `b`, bent towards `bend`. Pulls `b` in where it is out of reach. */
function joint(a: THREE.Vector3, b: THREE.Vector3, l1: number, l2: number, bend: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  _d.subVectors(b, a);
  let d = _d.length();
  _d.divideScalar(d || 1);
  const most = (l1 + l2) * 0.9995;
  const least = Math.abs(l1 - l2) + 0.02;
  if (d > most || d < least) {
    d = d > most ? most : least;
    b.copy(a).addScaledVector(_d, d);
  }
  _n.copy(bend).addScaledVector(_d, -bend.dot(_d));
  if (_n.lengthSq() < 1e-8) _n.set(_d.y, -_d.x, 0);
  _n.normalize();
  const cos = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  return out.copy(a).addScaledVector(_d, cos * l1).addScaledVector(_n, Math.sqrt(1 - cos * cos) * l1);
}

const REST_ARM = [-1, 1].map((side) => new THREE.Quaternion().setFromAxisAngle(X, side * ARM_REST));

/** Joints of the model at rest, for the left (0) or right (1) side. */
export const restArm = (k: number): { s: THREE.Vector3; e: THREE.Vector3; w: THREE.Vector3; f: THREE.Vector3; dir: THREE.Vector3 } => {
  const side = k ? 1 : -1;
  const dir = new THREE.Vector3(0, -Math.cos(ARM_REST), side * Math.sin(ARM_REST));
  const s = SHOULDER_AT.clone().setZ(side * SHOULDER_AT.z);
  const e = s.clone().addScaledVector(dir, UPPER_ARM);
  const w = e.clone().addScaledVector(dir, FOREARM);
  return { s, e, w, f: w.clone().addScaledVector(dir, PALM), dir };
};
const ARMS = [restArm(0), restArm(1)];
const HIP_REST = new THREE.Vector3(0, HIP_Y, 0);
const _rest = new THREE.Vector3();

/** One person's bones. Make one and reuse it: `solve` allocates nothing. */
export class PersonPose {
  /** Each bone's turn and move from the model at rest. */
  readonly turn = Array.from({ length: BONES }, () => new THREE.Quaternion());
  readonly move = Array.from({ length: BONES }, () => new THREE.Vector3());
  /** Posed joints [left, right]. */
  readonly hip = [new THREE.Vector3(), new THREE.Vector3()];
  readonly knee = [new THREE.Vector3(), new THREE.Vector3()];
  readonly ankle = [new THREE.Vector3(), new THREE.Vector3()];
  readonly shoulder = [new THREE.Vector3(), new THREE.Vector3()];
  readonly elbow = [new THREE.Vector3(), new THREE.Vector3()];
  readonly wrist = [new THREE.Vector3(), new THREE.Vector3()];

  private readonly bend = new THREE.Vector3();
  private readonly hinge = new THREE.Vector3();
  private readonly upper = new THREE.Quaternion();
  private readonly fore = new THREE.Quaternion();
  private readonly hand = new THREE.Quaternion();
  private readonly flat = new THREE.Quaternion();
  private readonly dir = new THREE.Vector3();

  private pin(bone: number, rest: THREE.Vector3, posed: THREE.Vector3): void {
    this.move[bone].copy(rest).applyQuaternion(this.turn[bone]).negate().add(posed);
  }

  /** Where a bone takes a point of the model at rest. */
  carry(bone: number, rest: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    return out.copy(rest).applyQuaternion(this.turn[bone]).add(this.move[bone]);
  }

  /** A bone as a matrix, for things worn or held. */
  matrix(bone: number, out: THREE.Matrix4): THREE.Matrix4 {
    return out.makeRotationFromQuaternion(this.turn[bone]).setPosition(this.move[bone]);
  }

  solve(p: Pose): this {
    const { turn } = this;
    turned(turn[PELVIS], p[3], p[4], p[5]);
    this.pin(PELVIS, HIP_REST, _w.set(p[0], p[1], p[2]));
    this.carry(PELVIS, WAIST_AT, _w);
    turned(_q, p[6], p[7], p[8]);
    turn[CHEST].copy(turn[PELVIS]).multiply(_q);
    this.pin(CHEST, WAIST_AT, _w);
    this.carry(CHEST, NECK_AT, _w);
    turned(turn[HEAD], p[9], p[10], p[11]);
    this.pin(HEAD, NECK_AT, _w);
    for (let k = 0; k < 2; k++) {
      this.leg(p, k);
      this.armBones(p, k);
    }
    return this;
  }

  private leg(p: Pose, k: number): void {
    const { turn } = this;
    const side = k ? 1 : -1;
    const o = P_FOOT[k];
    const [thigh, shin, foot, toes] = [LEG[k], LEG[k] + 1, LEG[k] + 2, LEG[k] + 3];
    const hip = this.carry(PELVIS, _rest.set(0, HIP_Y, side * LEG_Z), this.hip[k]);
    const roll = rollX(p[o + 3]);
    const ankle = this.ankle[k].set(p[o] + roll * Math.cos(p[o + 4]), p[o + 1] + rollY(p[o + 3]), p[o + 2] + side * roll * Math.sin(p[o + 4]));
    // The knee points ahead of the hips, a little out.
    const out = p[o + 6];
    this.bend.set(Math.cos(out), 0.0, side * Math.sin(out)).applyQuaternion(turn[PELVIS]);
    const knee = joint(hip, ankle, THIGH, SHIN, this.bend, this.knee[k]);
    // The hinge lies across the leg, square to the way the knee points.
    this.hinge.crossVectors(this.bend, _v.subVectors(ankle, hip)).negate().normalize();
    limbFrame(_v.subVectors(knee, hip), this.hinge, turn[thigh]);
    this.pin(thigh, _rest.set(0, HIP_Y, side * LEG_Z), hip);
    limbFrame(_v.subVectors(ankle, knee), this.hinge, turn[shin]);
    this.pin(shin, _rest.set(0, ANKLE_Y + SHIN, side * LEG_Z), knee);
    turn[foot].setFromAxisAngle(Y, -side * p[o + 4]);
    turn[foot].multiply(_r.setFromAxisAngle(Z, -p[o + 3]));
    this.pin(foot, _rest.set(0, ANKLE_Y, side * LEG_Z), ankle);
    this.carry(foot, _rest.set(BALL, 0.012, side * LEG_Z), _v);
    turn[toes].copy(turn[foot]).multiply(_r.setFromAxisAngle(Z, p[o + 5]));
    this.pin(toes, _rest, _v);
  }

  private armBones(p: Pose, k: number): void {
    const { turn, upper, fore, hand } = this;
    const side = k ? 1 : -1;
    const o = P_ARM[k];
    const rest = ARMS[k];
    const [b0, b1, b2, b3] = [ARM[k], ARM[k] + 1, ARM[k] + 2, ARM[k] + 3];
    // The shoulder itself goes up with a raised arm.
    const lift = Math.max(0, -Math.cos(p[o]) * Math.cos(p[o + 1]) * 0.5 + 0.5);
    const shoulder = this.carry(CHEST, _rest.copy(rest.s).add(_v.set(0.008 * lift, 0.05 * lift - 0.004, -side * 0.022 * lift)), this.shoulder[k]);
    upper.copy(turn[CHEST]).multiply(_r.setFromAxisAngle(Z, p[o])).multiply(_r.setFromAxisAngle(X, -side * p[o + 1])).multiply(_r.setFromAxisAngle(Y, side * p[o + 2]));
    const elbow = this.elbow[k].set(0, -UPPER_ARM, 0).applyQuaternion(upper).add(shoulder);
    fore.copy(upper).multiply(_r.setFromAxisAngle(Z, p[o + 3]));
    const wrist = this.wrist[k].set(0, -FOREARM, 0).applyQuaternion(fore).add(elbow);
    const share = p[o + 10];
    if (share > 1e-3) {
      // The elbow keeps to the side the angles put it on.
      this.hinge.set(0, 0, 1).applyQuaternion(upper);
      this.bend.subVectors(elbow, _v.addVectors(shoulder, wrist).multiplyScalar(0.5));
      wrist.lerp(_w.set(p[o + 7], p[o + 8], p[o + 9]), share);
      joint(shoulder, wrist, UPPER_ARM, FOREARM, this.bend, elbow);
      this.dir.subVectors(elbow, shoulder).normalize();
      _w.subVectors(wrist, elbow).normalize();
      _v.crossVectors(this.dir, _w);
      // A nearly straight arm has no plane of its own: keep the angles' one.
      this.hinge.multiplyScalar(0.04).add(_v);
      limbFrame(this.dir, this.hinge, upper);
      limbFrame(_w, this.hinge, fore);
    }
    hand.copy(fore).multiply(_r.setFromAxisAngle(Y, side * p[o + 4])).multiply(_r.setFromAxisAngle(X, side * p[o + 5]));
    const flat = p[o + 11];
    if (flat > 1e-3) {
      // Fingers ahead, palm to the ground. The hand's own y runs up the arm, its palm looks to the inside.
      const inward = p[o + 12];
      const down = p[o + 13];
      _by.set(-Math.cos(inward) * Math.cos(down), Math.sin(down), side * Math.sin(inward) * Math.cos(down));
      _bz.set(0, side, 0).addScaledVector(_by, -side * _by.y).normalize();
      _bx.crossVectors(_by, _bz);
      this.flat.setFromRotationMatrix(_m.makeBasis(_bx, _by, _bz));
      hand.slerp(this.flat, flat);
    }
    const back = REST_ARM[k];
    turn[b0].copy(upper).multiply(back);
    this.pin(b0, rest.s, shoulder);
    turn[b1].copy(fore).multiply(back);
    this.pin(b1, rest.e, elbow);
    turn[b2].copy(hand).multiply(back);
    this.pin(b2, rest.w, wrist);
    this.carry(b2, rest.f, _w);
    turn[b3].copy(hand).multiply(_r.setFromAxisAngle(X, side * 2.6 * p[o + 6])).multiply(back);
    this.pin(b3, rest.f, _w);
  }
}

/** The middle of a closed hand and which way a stick in it points, as a matrix in the model's rest frame: +y along the stick to the thumb's side, +x away from the palm. */
export function gripMatrix(k: number, out = new THREE.Matrix4()): THREE.Matrix4 {
  const side = k ? 1 : -1;
  const { w, dir } = ARMS[k];
  const inward = new THREE.Vector3(0, -Math.sin(ARM_REST), -side * Math.cos(ARM_REST));
  const thumb = new THREE.Vector3(1, 0, 0);
  const at = w.clone().addScaledVector(dir, 0.085).addScaledVector(inward, 0.026);
  const x = dir.clone();
  return out.makeBasis(x, thumb, new THREE.Vector3().crossVectors(x, thumb)).setPosition(at);
}
