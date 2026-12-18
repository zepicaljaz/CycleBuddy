/**
 * What the ride gives up when frames run long, and when it takes it back. Pure state: `Graphics`
 * feeds it frame times and applies what it decides (render scale, shadow map size, effects).
 *
 * First the render scale drops, from the preset's pixel ratio down to 1 device pixel per CSS
 * pixel. At that floor, after 3 s still over budget, the next step in `STEP_ORDER` that the preset
 * has is dropped, one every 3 s. The last step lowers the floor itself, so a slow computer renders
 * below the screen's own resolution (down to `LOW_RES_FLOOR`) instead of stuttering. Keeping up for
 * 10 s brings the last step back (after the scale has climbed back to the floor, for the
 * resolution step), and so on up. Never above the chosen preset; only while riding.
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
  /**
   * Perf: the display's frame interval, so a 120 Hz screen aims at 120 fps (8.3 ms) and a 60 Hz one
   * at 60. The shortest 10th-percentile frame of any 1 s window so far (frames are never shorter
   * than the refresh), never under 6 ms (165 Hz). Starts at 60 Hz and resets with the quality.
   */
  vsyncMs = 1000 / 60;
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

  /**
   * The user's preset (or a new world with the same one). A different preset starts with
   * nothing stepped down; the same preset keeps the steps the last ride needed.
   */
  setPreset(q: BudgetPreset): void {
    if (q !== this.preset) {
      this.level = 0;
      this.levelBlockUntil = 0;
    }
    this.preset = q;
    this.steps = stepsFor(q);
    this.level = Math.min(this.level, this.steps.length);
    this.badAtFloor = 0;
    this.scale = 1;
    this.ceilingUntil = 0;
    this.vsyncMs = 1000 / 60;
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
    const base = Math.min(dpr, this.preset?.pixelRatio ?? 1, 1);
    return this.dropped('lowres') ? base * LOW_RES_FLOOR : base;
  }

  /** Pixel ratio the scale asks for: the quality cap times the scale, never under the floor. */
  targetRatio(dpr: number): number {
    const top = Math.min(dpr, this.preset?.pixelRatio ?? 1);
    return Math.max(this.floor(dpr), Math.round(top * this.scale * 20) / 20);
  }

  private atFloor(dpr: number): boolean {
    return this.targetRatio(dpr) <= this.floor(dpr) + 1e-9;
  }

  /** The scale at which the ratio reaches its floor; going lower changes nothing. */
  private floorScale(dpr: number): number {
    const top = Math.min(dpr, this.preset?.pixelRatio ?? 1);
    return Math.min(1, this.floor(dpr) / top);
  }

  /**
   * One frame drawn at `now` (ms). `adaptive` is false when not riding (menus, pause): the next
   * window starts fresh. Over each 1 s window the median frame time decides, against the
   * display's frame interval: over 1.2 intervals (20 ms at 60 Hz) the scale drops a step; at or
   * under 1.05 intervals (keeping up) for 4 s it climbs a step. A climb that has to come back
   * within 6 s caps the scale there for 60 s. Returns 'ratio' when the pixel ratio changed,
   * 'level' when a step went off or came back, else null.
   */
  frame(now: number, adaptive: boolean, dpr: number): 'ratio' | 'level' | null {
    const dt = this.lastFrameAt ? now - this.lastFrameAt : 0;
    this.lastFrameAt = now;
    if (!adaptive || dt <= 0 || dt > 250) {
      // Paused, hidden or not riding: start the next window fresh.
      this.frameMs.length = 0;
      this.windowStart = now;
      this.goodSince = 0;
      return null;
    }
    this.frameMs.push(dt);
    if (now - this.windowStart < 1000) return null;
    const sorted = this.frameMs.sort((a, b) => a - b);
    const median = sorted[sorted.length >> 1];
    if (sorted.length >= 20) this.vsyncMs = Math.max(6, Math.min(this.vsyncMs, sorted[Math.floor(sorted.length * 0.1)]));
    this.frameMs.length = 0;
    this.windowStart = now;
    const before = this.targetRatio(dpr);
    const slow = median > this.vsyncMs * 1.2;
    const keepingUp = median <= this.vsyncMs * 1.05;
    if (slow && this.atFloor(dpr)) {
      // Resolution has nothing left to give: after 3 s like this, drop the next step.
      this.goodSince = 0;
      this.badAtFloor++;
      if (this.badAtFloor >= 3 && this.level < this.steps.length) {
        if (now - this.lastLevelUp < 8000) this.levelBlockUntil = now + 120000;
        this.level++;
        this.badAtFloor = 0;
        return 'level';
      }
      return null;
    }
    this.badAtFloor = 0;
    // With the resolution step off, the scale climbs back to the ordinary floor before the step
    // itself comes back, so the picture sharpens a step at a time instead of all at once.
    const belowFloor = this.dropped('lowres') && this.steps[this.level - 1] === 'lowres' && this.targetRatio(dpr) < Math.min(dpr, this.preset?.pixelRatio ?? 1, 1) - 1e-9;
    if (keepingUp && this.level > 0 && now >= this.levelBlockUntil && !belowFloor) {
      // Steps come back before resolution climbs, the last one dropped first.
      if (!this.goodSince) this.goodSince = now;
      if (now - this.goodSince >= 10000) {
        this.level--;
        this.lastLevelUp = now;
        this.goodSince = now;
        return 'level';
      }
      return null;
    }
    if (slow) {
      this.goodSince = 0;
      if (now - this.lastStepUp < 6000) {
        this.ceiling = this.scale - 0.1;
        this.ceilingUntil = now + 60000;
      }
      this.scale = Math.max(0.3, this.scale - 0.1);
    } else if (keepingUp) {
      if (!this.goodSince) this.goodSince = now;
      let cap = now < this.ceilingUntil ? this.ceiling : 1;
      // Climbing back from below the screen's resolution: up to the screen's own first.
      if (belowFloor) cap = Math.min(cap, Math.min(dpr, this.preset?.pixelRatio ?? 1, 1) / Math.min(dpr, this.preset?.pixelRatio ?? 1));
      if (now - this.goodSince >= 4000 && this.scale < cap - 1e-6) {
        this.scale = Math.min(cap, this.scale + 0.1);
        this.lastStepUp = now;
        this.goodSince = now;
      }
    } else this.goodSince = 0;
    // Below the floor the scale changes nothing; held there, the next step down (or the first
    // step below the screen once `lowres` is off) is one step, not a jump.
    this.scale = Math.max(this.scale, this.floorScale(dpr));
    return this.targetRatio(dpr) !== before ? 'ratio' : null;
  }
}
