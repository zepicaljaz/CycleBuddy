/**
 * What the ride gives up when frames run long, and when it takes it back. Pure state: `Graphics`
 * feeds it frame times and applies what it decides (render scale, shadow map size, effects).
 *
 * The aim is a smooth 60 fps, also on a faster screen: a sharp picture at 60 beats a coarse one
 * at 120. First the render scale drops, from the preset's pixel ratio down to 1 device pixel per
 * CSS pixel. At that floor, after 3 s still over budget, the next step in `STEP_ORDER` that the
 * preset has is dropped, one every 3 s. The last step lowers the floor itself (down to
 * `LOW_RES_FLOOR`), and only for a ride that really stutters (`STUTTER_MS`). Keeping up for 10 s
 * brings the last step back (after the scale has climbed back to the floor, for the resolution
 * step), and so on up. Never above the chosen preset; only while riding.
 *
 * Cuts that buy nothing are given back. A browser's 30 fps cap (battery saver) or a slow processor
 * is as slow at the lowest quality as at the highest, so with everything given up and still slow
 * the full preset is tried again: if frames are no longer there, it stays (`Trial`).
 */

export type Step = 'shadows' | 'bloom' | 'shadowsLow' | 'smaa' | 'shadowRate' | 'lowres';

/**
 * In this order, cheapest to lose first:
 * - `shadows`: a 4096² shadow map to 2048² (High and Ultra).
 * - `bloom`: off.
 * - `shadowsLow`: the shadow map to 1024² (Medium and up; Low already has it).
 * - `smaa`: antialiasing off (two full-screen passes).
 * - `shadowRate`: the shadow map is drawn every other frame (half the shadow pass's draw calls).
 * - `lowres`: the floor drops below 1 device pixel per CSS pixel, to `LOW_RES_FLOOR`.
 */
export const STEP_ORDER: readonly Step[] = ['shadows', 'bloom', 'shadowsLow', 'smaa', 'shadowRate', 'lowres'];

export const STEP_SHADOW_SIZE = 2048;
export const LOW_SHADOW_SIZE = 1024;
/** The lowest render scale against the screen (`lowres` step): 0.7 of its pixels each way. */
export const LOW_RES_FLOOR = 0.7;

/** A median frame longer than this is too slow: 60 fps with room for timer noise (and 50 Hz screens). */
export const SLOW_MS = 20.5;
/** Only a ride slower than this (about 36 fps) may go below the screen's own resolution. */
export const STUTTER_MS = 28;
/** The full preset stays if its frames are at most this much longer than with everything given up. */
const NO_GAIN = 1.1;
/** A ride held at the full preset tries the cuts again once frames get this much longer than they were. */
const WORSE = 1.25;
/** How long cuts that did help are kept before the full preset is tried again. */
const TRIAL_AGAIN_MS = 300000;

/** The full preset on trial: what was given up before it, how long frames took then, and the windows since. */
interface Trial {
  level: number;
  scale: number;
  cutMs: number;
  windows: number[];
}

export interface BudgetPreset {
  pixelRatio: number;
  shadowMapSize: number;
  bloom: boolean;
}

/** The steps a preset can give up (only what it has). */
export function stepsFor(q: BudgetPreset): Step[] {
  return STEP_ORDER.filter((s) => {
    if (s === 'shadows') return q.shadowMapSize > STEP_SHADOW_SIZE;
    if (s === 'shadowsLow') return q.shadowMapSize > LOW_SHADOW_SIZE;
    if (s === 'bloom') return q.bloom;
    return true;
  });
}

export function stepLabel(s: Step): string {
  switch (s) {
    case 'shadows':
      return `shadows ${STEP_SHADOW_SIZE}`;
    case 'shadowsLow':
      return `shadows ${LOW_SHADOW_SIZE}`;
    case 'bloom':
      return 'bloom off';
    case 'smaa':
      return 'antialiasing off';
    case 'shadowRate':
      return 'shadows every other frame';
    case 'lowres':
      return `resolution down to ${Math.round(LOW_RES_FLOOR * 100)}%`;
  }
}

export class FrameBudget {
  /** Render scale against the preset's pixel ratio. */
  scale = 1;
  /** How many of `steps` are off. */
  level = 0;
  steps: Step[] = [];
  private preset: BudgetPreset | null = null;
  private frameMs: number[] = [];
  private lastFrameAt = 0;
  private windowStart = 0;
  private goodSince = 0;
  /** After a step up that had to come straight back down, stay below it for a while. */
  private ceiling = 1;
  private ceilingUntil = 0;
  // -Infinity: a step at the start of a ride is not a step that just came back (it blocked
  // the way back for 2 minutes when the ride began within 8 s of the page loading).
  private lastStepUp = -Infinity;
  private badAtFloor = 0;
  private lastLevelUp = -Infinity;
  private levelBlockUntil = 0;
  private trial: Trial | null = null;
  private trialBlockUntil = 0;
  /** Medians of the last windows with nothing left to give up. */
  private cutWindows: number[] = [];
  /** The frame time at which cuts were found to buy nothing (0: not held at the full preset). */
  private heldMs = 0;
  private worse = 0;

  /** The user's preset, or a new world with the same one: starts with nothing given up. */
  setPreset(q: BudgetPreset): void {
    this.preset = q;
    this.steps = stepsFor(q);
    this.reset();
  }

  /** Back to the full preset, with nothing remembered: every ride starts here. */
  private reset(): void {
    this.scale = 1;
    this.level = 0;
    this.goodSince = 0;
    this.ceilingUntil = 0;
    this.lastStepUp = -Infinity;
    this.badAtFloor = 0;
    this.lastLevelUp = -Infinity;
    this.levelBlockUntil = 0;
    this.trial = null;
    this.trialBlockUntil = 0;
    this.cutWindows.length = 0;
    this.heldMs = 0;
    this.worse = 0;
  }

  dropped(step: Step): boolean {
    const i = this.steps.indexOf(step);
    return i >= 0 && i < this.level;
  }

  /** The steps now off, for the `?perf` overlay. */
  droppedSteps(): Step[] {
    return this.steps.slice(0, this.level);
  }

  /** The lowest pixel ratio the scale may reach: 1 device pixel per CSS pixel (or the screen's own), lower once `lowres` is off. */
  private floor(dpr: number): number {
    const base = this.screenRatio(dpr);
    return this.dropped('lowres') ? base * LOW_RES_FLOOR : base;
  }

  /** The preset's pixel ratio on this screen. */
  private top(dpr: number): number {
    return Math.min(dpr, this.preset?.pixelRatio ?? 1);
  }

  /** 1 device pixel per CSS pixel, or less where the screen or the preset has less. */
  private screenRatio(dpr: number): number {
    return Math.min(this.top(dpr), 1);
  }

  /** Pixel ratio the scale asks for: the quality cap times the scale, never under the floor. */
  targetRatio(dpr: number): number {
    return Math.max(this.floor(dpr), Math.round(this.top(dpr) * this.scale * 20) / 20);
  }

  private atFloor(dpr: number): boolean {
    return this.targetRatio(dpr) <= this.floor(dpr) + 1e-9;
  }

  /** The scale at which the ratio reaches its floor; going lower changes nothing. */
  private floorScale(dpr: number): number {
    return Math.min(1, this.floor(dpr) / this.top(dpr));
  }

  /**
   * One frame drawn at `now` (ms): the display's own frame time, not the moment the code ran, or
   * uneven work before drawing reads as uneven frames. `adaptive` is false when not riding (menus):
   * everything given up comes back, so the next ride starts at the full preset. Over each 1 s
   * window the median frame time decides: over `SLOW_MS` the scale drops a step; under it for 4 s
   * it climbs a step. A climb that has to come back within 6 s caps the scale there for 60 s.
   * Returns 'ratio' when the pixel ratio changed, 'level' when a step went off or came back
   * (the ratio may have changed too), else null.
   */
  frame(now: number, adaptive: boolean, dpr: number): 'ratio' | 'level' | null {
    const dt = this.lastFrameAt ? now - this.lastFrameAt : 0;
    this.lastFrameAt = now;
    if (!adaptive || dt <= 0 || dt > 250) {
      // Hidden or not riding: start the next window fresh.
      this.frameMs.length = 0;
      this.windowStart = now;
      this.goodSince = 0;
      if (adaptive) return null;
      const lowered = this.level > 0 || this.scale < 1;
      this.reset();
      return lowered ? 'level' : null;
    }
    this.frameMs.push(dt);
    if (now - this.windowStart < 1000) return null;
    const ms = median(this.frameMs);
    this.frameMs.length = 0;
    this.windowStart = now;
    if (this.trial) return this.judgeTrial(this.trial, ms, now);
    const slow = ms > SLOW_MS;
    if (this.heldMs) {
      // Cuts bought nothing at this frame time: stay at the full preset until it changes.
      if (!slow) this.heldMs = 0;
      else {
        this.worse = ms > this.heldMs * WORSE ? this.worse + 1 : 0;
        if (this.worse < 3) return null;
        this.heldMs = 0;
      }
      this.worse = 0;
    }
    return slow ? this.stepDown(ms, now, dpr) : this.stepUp(now, dpr);
  }

  /** A window over budget: less resolution, then the next step, then the full preset on trial. */
  private stepDown(ms: number, now: number, dpr: number): 'ratio' | 'level' | null {
    this.goodSince = 0;
    if (!this.atFloor(dpr)) {
      this.badAtFloor = 0;
      if (now - this.lastStepUp < 6000) {
        this.ceiling = this.scale - 0.1;
        this.ceilingUntil = now + 60000;
      }
      const before = this.targetRatio(dpr);
      // Held at the floor, so the first step below the screen (`lowres`) is one step, not a jump.
      this.scale = Math.max(this.scale - 0.1, this.floorScale(dpr));
      return this.targetRatio(dpr) !== before ? 'ratio' : null;
    }
    this.badAtFloor++;
    this.cutWindows.push(ms);
    if (this.cutWindows.length > 3) this.cutWindows.shift();
    if (this.badAtFloor < 3) return null;
    this.badAtFloor = 0;
    const next = this.steps[this.level];
    if (next && (next !== 'lowres' || ms > STUTTER_MS)) {
      if (now - this.lastLevelUp < 8000) this.levelBlockUntil = now + 120000;
      this.level++;
      return 'level';
    }
    if (now < this.trialBlockUntil || (this.level === 0 && this.scale >= 1)) return null;
    this.trial = { level: this.level, scale: this.scale, cutMs: median(this.cutWindows), windows: [] };
    this.level = 0;
    this.scale = 1;
    return 'level';
  }

  /** The full preset is on trial: compare it with the frame time from just before, on the same bit of road. */
  private judgeTrial(trial: Trial, ms: number, now: number): 'level' | null {
    trial.windows.push(ms);
    if (trial.windows.length < 4) return null;
    this.trial = null;
    this.cutWindows.length = 0;
    // The first window has the hitch of the new shadow map and effects in it.
    const fullMs = median(trial.windows.slice(1));
    if (fullMs <= trial.cutMs * NO_GAIN) {
      this.heldMs = fullMs;
      return null;
    }
    this.level = trial.level;
    this.scale = trial.scale;
    this.trialBlockUntil = now + TRIAL_AGAIN_MS;
    return 'level';
  }

  /** A window that kept up: the steps come back, the last one dropped first, then the resolution. */
  private stepUp(now: number, dpr: number): 'ratio' | 'level' | null {
    this.badAtFloor = 0;
    if (!this.goodSince) this.goodSince = now;
    // With the resolution step off, the scale climbs back to the ordinary floor before the step
    // itself comes back, so the picture sharpens a step at a time instead of all at once.
    const screen = this.screenRatio(dpr);
    const belowFloor = this.steps[this.level - 1] === 'lowres' && this.targetRatio(dpr) < screen - 1e-9;
    if (this.level > 0 && now >= this.levelBlockUntil && !belowFloor) {
      if (now - this.goodSince < 10000) return null;
      this.level--;
      this.lastLevelUp = now;
      this.goodSince = now;
      return 'level';
    }
    let cap = now < this.ceilingUntil ? this.ceiling : 1;
    // Climbing back from below the screen's resolution: up to the screen's own first.
    if (belowFloor) cap = Math.min(cap, screen / this.top(dpr));
    if (now - this.goodSince < 4000 || this.scale >= cap - 1e-6) return null;
    const before = this.targetRatio(dpr);
    this.scale = Math.min(cap, this.scale + 0.1);
    this.lastStepUp = now;
    this.goodSince = now;
    return this.targetRatio(dpr) !== before ? 'ratio' : null;
  }
}

function median(values: readonly number[]): number {
  return [...values].sort((a, b) => a - b)[values.length >> 1];
}
