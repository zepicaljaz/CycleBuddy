import { describe, expect, it } from 'vitest';
import { FrameBudget, LOW_RES_FLOOR, stepsFor, type BudgetPreset } from './frameBudget';

const LOW: BudgetPreset = { pixelRatio: 1, shadowMapSize: 1024, bloom: false };
const MEDIUM: BudgetPreset = { pixelRatio: 1.25, shadowMapSize: 2048, bloom: true };
const HIGH: BudgetPreset = { pixelRatio: 1.5, shadowMapSize: 4096, bloom: true };

/** Draws frames `ms` apart for `seconds`, as a ride would; returns the clock after. */
function ride(b: FrameBudget, now: number, ms: number | (() => number), seconds: number, dpr: number): number {
  const end = now + seconds * 1000;
  while (now < end) {
    now += typeof ms === 'number' ? ms : ms();
    b.frame(now, true, dpr);
  }
  return now;
}

/** Frame time of a computer whose graphics chip is the limit: `full` ms at 1.5x with every step on, less with cuts. */
function chip(b: FrameBudget, full: number, dpr: number): () => number {
  return () => full * (0.25 + (0.5 * b.targetRatio(dpr) ** 2) / 1.5 ** 2 + 0.25 * (1 - b.level / b.steps.length));
}

/** The same, shown on a screen: a frame waits for the next refresh. */
function onScreen(hz: number, cost: () => number): () => number {
  const v = 1000 / hz;
  let ready = 0;
  let shown = 0;
  return () => {
    ready = Math.max(ready, shown - v) + cost();
    const next = Math.max(shown + v, Math.ceil(ready / v) * v);
    const dt = next - shown;
    shown = next;
    return dt;
  };
}

const full = (b: FrameBudget, dpr: number, ratio: number) => {
  expect(b.droppedSteps()).toEqual([]);
  expect(b.targetRatio(dpr)).toBe(ratio);
};

describe('frame budget', () => {
  it('gives each preset only the steps it has', () => {
    expect(stepsFor(LOW)).toEqual(['smaa', 'shadowRate', 'lowres']);
    expect(stepsFor(MEDIUM)).toEqual(['bloom', 'shadowsLow', 'smaa', 'shadowRate', 'lowres']);
    expect(stepsFor(HIGH)).toEqual(['shadows', 'bloom', 'shadowsLow', 'smaa', 'shadowRate', 'lowres']);
  });

  it('drops the resolution to the screen first, then the steps in order, then below the screen, and takes them back in reverse', () => {
    const b = new FrameBudget();
    b.setPreset(HIGH);
    const dpr = 2;
    expect(b.targetRatio(dpr)).toBe(1.5);
    // Too slow at every level, but every cut helps.
    const slow = chip(b, 90, dpr);
    let now = 0;
    const order: string[] = [];
    const ratios: number[] = [150];
    for (let i = 0; i < 45; i++) {
      const before = b.level;
      now = ride(b, now, slow, 1, dpr);
      if (b.level > before) order.push(b.steps[b.level - 1]);
      const r = Math.round(b.targetRatio(dpr) * 100);
      if (ratios[ratios.length - 1] !== r) ratios.push(r);
      if (b.level > 0 && b.level < b.steps.length) expect(r).toBe(100);
      if (r === 70) break;
    }
    expect(order).toEqual(['shadows', 'bloom', 'shadowsLow', 'smaa', 'shadowRate', 'lowres']);
    expect(ratios).toEqual([150, 135, 120, 105, 100, 85, 70]);

    // Keeping up again: first the resolution climbs back to the screen, then the steps come back,
    // the last one dropped first, then the resolution above the screen.
    let sawFull = false;
    const back: string[] = [];
    for (let i = 0; i < 400 && (b.level > 0 || b.targetRatio(dpr) < 1.5); i++) {
      const lv = b.level;
      now = ride(b, now, 16, 1, dpr);
      if (b.level < lv) {
        back.push(b.steps[b.level]);
        if (b.steps[b.level] === 'lowres') sawFull = b.targetRatio(dpr) >= 1 - 1e-9;
      }
      if (b.level > 0) expect(b.targetRatio(dpr)).toBeLessThanOrEqual(1 + 1e-9);
    }
    expect(back).toEqual(['lowres', 'shadowRate', 'smaa', 'shadowsLow', 'bloom', 'shadows']);
    expect(sawFull).toBe(true);
    expect(b.targetRatio(dpr)).toBe(1.5);
  });

  it('on Low with a plain screen goes below the screen a step at a time, never under 70 %', () => {
    const b = new FrameBudget();
    b.setPreset(LOW);
    const slow = chip(b, 150, 1);
    let now = 0;
    const seen = new Set<number>();
    for (let i = 0; i < 280; i++) {
      now = ride(b, now, slow, 1, 1);
      seen.add(Math.round(b.targetRatio(1) * 100));
    }
    expect([...seen].sort((x, y) => y - x)).toEqual([100, 90, 80, 70]);
    expect(b.droppedSteps()).toEqual(['smaa', 'shadowRate', 'lowres']);
    expect(b.targetRatio(1)).toBeCloseTo(LOW_RES_FLOOR, 6);
  });

  it('keeps the full preset at a smooth 60 fps, on a 60 Hz and on a 120 Hz screen', () => {
    for (const hz of [60, 120]) {
      const b = new FrameBudget();
      b.setPreset(HIGH);
      ride(b, 0, 1000 / hz, 60, 2);
      full(b, 2, 1.5);
      // 120 Hz and then 60: the computer is busier, the ride is still smooth.
      ride(b, 60000, 1000 / 60, 120, 2);
      full(b, 2, 1.5);
      // The same with real drawing times: 14 ms never makes 120 fps.
      const c = new FrameBudget();
      c.setPreset(HIGH);
      ride(c, 0, onScreen(hz, () => 14), 120, 2);
      full(c, 2, 1.5);
    }
  });

  it('is not misled by uneven frames that average 60 fps', () => {
    const b = new FrameBudget();
    b.setPreset(HIGH);
    let i = 0;
    const frames = [24.7, 8.7, 16.7, 16.7, 16.7];
    ride(b, 0, () => frames[i++ % frames.length], 120, 2);
    full(b, 2, 1.5);
  });

  it('leaves 50 Hz screens alone', () => {
    const b = new FrameBudget();
    b.setPreset(MEDIUM);
    ride(b, 0, 20, 120, 2);
    full(b, 2, 1.25);
  });

  it('takes the full preset back when the cuts buy nothing (30 fps cap, slow processor)', () => {
    for (const ms of [1000 / 30, 25, 45]) {
      for (const preset of [LOW, MEDIUM, HIGH]) {
        const b = new FrameBudget();
        b.setPreset(preset);
        let now = ride(b, 0, ms, 60, 2);
        full(b, 2, preset.pixelRatio);
        // And it stays there.
        for (let i = 0; i < 600; i++) {
          now = ride(b, now, ms, 1, 2);
          full(b, 2, preset.pixelRatio);
        }
      }
    }
  });

  it('tries the cuts again when a capped ride gets slower still', () => {
    const b = new FrameBudget();
    b.setPreset(HIGH);
    const now = ride(b, 0, 1000 / 30, 60, 2);
    full(b, 2, 1.5);
    ride(b, now, chip(b, 90, 2), 60, 2);
    expect(b.level).toBeGreaterThan(0);
  });

  it('keeps cuts that help, and does not go below the screen for a ride that only runs under 60', () => {
    // 40 ms at the full preset, about 23 ms with the steps off: better, but no reason for a coarse picture.
    const b = new FrameBudget();
    b.setPreset(HIGH);
    const slow = chip(b, 44, 2);
    let now = ride(b, 0, slow, 60, 2);
    let cut = 0;
    for (let i = 0; i < 600; i++) {
      now = ride(b, now, slow, 1, 2);
      expect(b.targetRatio(2)).toBeGreaterThanOrEqual(1);
      expect(b.dropped('lowres')).toBe(false);
      if (b.level > 0) cut++;
    }
    // The full preset gets a short trial now and then, no more.
    expect(cut).toBeGreaterThan(580);
  });

  it('recovers after other programs kept the computer busy', () => {
    const b = new FrameBudget();
    b.setPreset(HIGH);
    let now = ride(b, 0, 1000 / 60, 30, 2);
    now = ride(b, now, chip(b, 90, 2), 60, 2);
    expect(b.level).toBeGreaterThan(0);
    ride(b, now, 1000 / 60, 180, 2);
    full(b, 2, 1.5);
  });

  it('changes nothing while not riding, or for a computer that keeps up', () => {
    const b = new FrameBudget();
    b.setPreset(MEDIUM);
    let now = 0;
    for (let i = 0; i < 3000; i++) b.frame((now += 40), false, 1);
    expect(b.level).toBe(0);
    expect(b.targetRatio(1.25)).toBe(1.25);
    now = ride(b, now, 16, 60, 1.25);
    expect(b.level).toBe(0);
    expect(b.targetRatio(1.25)).toBe(1.25);
  });

  it('starts every ride and every preset with nothing given up', () => {
    const b = new FrameBudget();
    b.setPreset(MEDIUM);
    let now = ride(b, 0, chip(b, 90, 1), 20, 1);
    expect(b.level).toBeGreaterThan(2);
    // Back in the menu: told once, so the shadow map and effects are put back.
    expect(b.frame((now += 33), false, 1)).toBe('level');
    expect(b.frame((now += 33), false, 1)).toBe(null);
    full(b, 1, 1);
    ride(b, now, chip(b, 90, 1), 20, 1);
    expect(b.level).toBeGreaterThan(2);
    b.setPreset(MEDIUM);
    full(b, 1, 1);
  });
});
