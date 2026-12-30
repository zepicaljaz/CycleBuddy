import { describe, expect, it } from 'vitest';
import { BrakeLight, standingsRoom, ttStartCue } from './hud';

describe('time trial start countdown', () => {
  it('counts the whole wait under the stage, and the last 10 seconds in the centre', () => {
    expect(ttStartCue(false, 0, 40)).toEqual({ big: null, wait: null });
    expect(ttStartCue(true, 0, 40)).toEqual({ big: null, wait: '0:40' });
    expect(ttStartCue(true, 30.2, 40)).toEqual({ big: '10', wait: '0:10' });
    expect(ttStartCue(true, 37.1, 40)).toEqual({ big: '3', wait: '0:03' });
    expect(ttStartCue(true, 40, 40)).toEqual({ big: 'GO!', wait: null });
    expect(ttStartCue(true, 42, 40)).toEqual({ big: null, wait: null });
  });

  it('keeps the opening GO when you are the first rider', () => {
    expect(ttStartCue(true, 0.2, 0)).toEqual({ big: 'GO!', wait: null });
    expect(ttStartCue(true, 3, 0)).toEqual({ big: null, wait: null });
  });
});

describe('Brake light', () => {
  it('stays on for a bend while the app reports no brake held every frame', () => {
    const light = new BrakeLight();
    light.corner = true;
    for (let frame = 0; frame < 20; frame++) {
      light.held = false;
      expect(light.lit).toBe(true);
    }
  });

  it('shows the riders own brake, and goes dark when neither is on', () => {
    const light = new BrakeLight();
    expect(light.lit).toBe(false);
    light.held = true;
    expect(light.lit).toBe(true);
    light.held = false;
    light.corner = true;
    expect(light.lit).toBe(true);
    light.corner = false;
    expect(light.lit).toBe(false);
  });
});

describe('live standings', () => {
  it('shows as many riders as the window has room for, never fewer than three', () => {
    expect(standingsRoom(308, 40, 21, 15)).toBe(9);
    expect(standingsRoom(226, 40, 21, 15)).toBe(5);
    expect(standingsRoom(600, 40, 25, 15)).toBe(11);
    expect(standingsRoom(90, 40, 21, 15)).toBe(3);
    // Whatever it says fits.
    for (let space = 180; space < 420; space += 7) {
      const n = standingsRoom(space, 40, 21, 15);
      if (n > 3) expect(40 + (n + 2) * 21 + 30).toBeLessThanOrEqual(space);
    }
  });
});
