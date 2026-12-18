import { describe, expect, it } from 'vitest';
import { FrameBudget, LOW_RES_FLOOR, stepsFor, type BudgetPreset } from './frameBudget';

const LOW: BudgetPreset = { pixelRatio: 1, shadowMapSize: 1024, bloom: false };
const MEDIUM: BudgetPreset = { pixelRatio: 1.25, shadowMapSize: 2048, bloom: true };
const HIGH: BudgetPreset = { pixelRatio: 1.5, shadowMapSize: 4096, bloom: true };

/** Draws frames `ms` apart for `seconds`, as a ride would; returns the clock after. */
function ride(b: FrameBudget, now: number, ms: number, seconds: number, dpr: number): number {
  const end = now + seconds * 1000;
  while (now < end) {
    now += ms;
    b.frame(now, true, dpr);
  }
  return now;
}

describe('frame budget', () => {
  it('gives each preset only the steps it has', () => {
    expect(stepsFor(LOW)).toEqual(['smaa', 'shadowRate', 'lowres']);
    expect(stepsFor(MEDIUM)).toEqual(['bloom', 'shadowsLow', 'smaa', 'shadowRate', 'lowres']);
    expect(stepsFor(HIGH)).toEqual(['shadows', 'bloom', 'shadowsLow', 'smaa', 'shadowRate', 'lowres']);
  });

  it('drops the resolution to the screen first, then the steps in order, then below the screen', () => {
    const b = new FrameBudget();
    b.setPreset(HIGH);
    const dpr = 2;
    expect(b.targetRatio(dpr)).toBe(1.5);
    // 30 ms frames on a 60 Hz screen: too slow at every level.
    let now = ride(b, 0, 30, 6, dpr);
    expect(b.targetRatio(dpr)).toBe(1);
    expect(b.level).toBe(0);
    const order: string[] = [];
    for (let i = 0; i < 40 && b.level < b.steps.length; i++) {
      const before = b.level;
      now = ride(b, now, 30, 1, dpr);
      if (b.level > before) order.push(b.steps[b.level - 1]);
    }
    expect(order).toEqual(['shadows', 'bloom', 'shadowsLow', 'smaa', 'shadowRate', 'lowres']);
    now = ride(b, now, 30, 20, dpr);
    expect(b.targetRatio(dpr)).toBeCloseTo(LOW_RES_FLOOR, 6);
    // Never lower than that, however long it stays slow.
    now = ride(b, now, 50, 60, dpr);
    expect(b.targetRatio(dpr)).toBeCloseTo(LOW_RES_FLOOR, 6);
    expect(b.level).toBe(b.steps.length);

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

  it('on Low with a plain screen has only antialiasing, the shadow rate and the resolution to give', () => {
    const b = new FrameBudget();
    b.setPreset(LOW);
    let now = ride(b, 0, 40, 30, 1);
    expect(b.droppedSteps()).toEqual(['smaa', 'shadowRate', 'lowres']);
    now = ride(b, now, 40, 10, 1);
    expect(b.targetRatio(1)).toBeCloseTo(LOW_RES_FLOOR, 6);
    // A step at a time: 0.9, 0.8, 0.7 (never all at once).
    const b2 = new FrameBudget();
    b2.setPreset(LOW);
    let t = 0;
    const seen = new Set<number>();
    for (let i = 0; i < 40; i++) {
      t = ride(b2, t, 40, 1, 1);
      seen.add(Math.round(b2.targetRatio(1) * 100));
    }
    expect([...seen].sort((x, y) => y - x)).toEqual([100, 90, 80, 70]);
    expect(now).toBeGreaterThan(0);
  });

  it('goes below the screen a step at a time on a high-density screen too', () => {
    const b = new FrameBudget();
    b.setPreset(HIGH);
    let now = 0;
    const seen: number[] = [];
    for (let i = 0; i < 80; i++) {
      now = ride(b, now, 30, 1, 2);
      const r = Math.round(b.targetRatio(2) * 100);
      if (seen[seen.length - 1] !== r) seen.push(r);
    }
    expect(seen).toEqual([150, 135, 120, 105, 100, 85, 70]);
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

  it('a new preset starts with nothing given up; the same preset keeps what the last ride needed', () => {
    const b = new FrameBudget();
    b.setPreset(MEDIUM);
    ride(b, 0, 40, 30, 1);
    expect(b.level).toBeGreaterThan(2);
    const kept = b.level;
    b.setPreset(MEDIUM);
    expect(b.level).toBe(kept);
    b.setPreset(HIGH);
    expect(b.level).toBe(0);
  });
});
