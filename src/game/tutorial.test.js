// The tutorial's steps and its geometry. The steps point at the game's own buttons by selector, so a
// renamed button would leave a step with nothing to light: every selector is looked up in the markup.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loopsInRegion } from '../routes/real/loops';
import { rideRegion } from '../routes/regions';
import { homeHtml } from './homeView';
import { placeCard, sheetPath } from './tutorial';
import { FREE_LOOPS } from '../site/offer';
import { listedRoutes } from '../routes/regions';
import { nearestStep, PRACTICE_REGION, PRACTICE_ROAD, partProgress, partStart, stepIndex, TUTORIAL_PARTS, TUTORIAL_STEPS } from './tutorialSteps';

const SRC = fileURLToPath(new URL('..', import.meta.url));
const markup = ['game', 'ui', 'career', 'analytics']
  .flatMap((dir) => readdirSync(path.join(SRC, dir)).filter((f) => f.endsWith('.ts') && !f.includes('.test.') && !f.startsWith('tutorial')).map((f) => readFileSync(path.join(SRC, dir, f), 'utf8')))
  .join('\n');

const context = (extra = {}) => ({
  name: 'Test Rider', weightKg: 72, ftp: 230, trainer: 'off', trainerName: '', hr: 'off', hrName: '', deviceError: null,
  bluetooth: true, bluetoothOn: true, tried: false, hasCareer: false, free: false, keeps: false, touch: false, ...extra,
});
const CONTEXTS = [
  context(),
  context({ name: '', bluetooth: false }),
  context({ bluetoothOn: false }),
  context({ tried: true }),
  context({ tried: true, deviceError: 'Trainer connection failed.' }),
  context({ trainer: 'connecting', hr: 'connecting', tried: true }),
  context({ trainer: 'on', trainerName: 'KICKR 1234', hr: 'on', hrName: 'HRM', hasCareer: true, touch: true }),
  context({ free: true }),
  context({ free: true, keeps: true, hasCareer: true }),
];

describe('tutorial steps', () => {
  it('every step says something, and there is always a way on', () => {
    expect(new Set(TUTORIAL_STEPS.map((step) => step.id)).size).toBe(TUTORIAL_STEPS.length);
    for (const step of TUTORIAL_STEPS) {
      for (const c of CONTEXTS) {
        const view = step.view(c);
        const all = `${view.title}${view.body}${view.act ?? ''}${view.live?.text ?? ''}`;
        expect(all, step.id).not.toMatch(/undefined|NaN|Infinity|\[object/);
        expect(view.title.length, step.id).toBeGreaterThan(3);
        const pairing = step.id.startsWith('pair') && [c.trainer, c.hr].includes('connecting');
        expect(!!(view.next || view.skip || step.go || step.key || pairing), `${step.id} has no way on`).toBe(true);
        if ((step.go && view.open !== false) || step.key) expect(view.act, `${step.id} says what to do`).toBeTruthy();
      }
    }
  });

  it('never mentions the virtual trainer: published versions have none', () => {
    for (const step of TUTORIAL_STEPS) {
      for (const c of CONTEXTS) expect(JSON.stringify(step.view(c)), step.id).not.toMatch(/virtual|arrow key|keyboard-controlled/i);
    }
  });

  it('the trainer and the heart rate strap can both be skipped', () => {
    const at = (id) => TUTORIAL_STEPS[stepIndex(id)];
    expect(at('wake').view(context()).skip?.to).toBe('pair-hr');
    expect(at('pair-trainer').view(context()).skip).toBeTruthy();
    expect(at('pair-hr').view(context()).skip).toBeTruthy();
    // Without Bluetooth in the browser the card goes on by itself, and Pair cannot be clicked.
    const none = at('pair-trainer').view(context({ bluetooth: false }));
    expect(none.next).toBeTruthy();
    expect(none.open).toBe(false);
    // A connected trainer is never dropped by a click on Re-pair.
    expect(at('pair-trainer').view(context({ trainer: 'on' })).open).toBe(false);
  });

  it('every skip leads to a step', () => {
    for (const step of TUTORIAL_STEPS) for (const c of CONTEXTS) {
      const to = step.view(c).skip?.to;
      if (to) expect(stepIndex(to), to).toBeGreaterThan(stepIndex(step.id));
    }
  });

  it('the parts are in order and each starts on the menu', () => {
    const order = TUTORIAL_STEPS.map((step) => TUTORIAL_PARTS.findIndex((part) => part.id === step.part));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    for (const part of TUTORIAL_PARTS) expect(TUTORIAL_STEPS[partStart(part.id)].at).toBe('home');
    for (const c of CONTEXTS) {
      expect(partProgress(0, c).step).toBe(1);
      const last = partProgress(TUTORIAL_STEPS.length - 1, c);
      expect(last.step).toBe(last.of);
    }
  });

  it('every control it lights is still in the game', () => {
    const home = homeHtml({ name: 'A', weightKg: 70, ftp: 250, trainer: '' }, '');
    for (const step of TUTORIAL_STEPS) {
      for (const sel of [...(step.target ?? []), ...(step.clickOn ? [step.clickOn] : [])]) {
        for (const [, id] of sel.matchAll(/#([\w-]+)/g)) expect(markup, `${step.id}: #${id}`).toContain(`id="${id}"`);
        for (const [, cls] of sel.matchAll(/\.([a-z][\w-]*)/g)) expect(markup, `${step.id}: .${cls}`).toMatch(new RegExp(`class(Name)?="?[^"\n]*\\b${cls}\\b|className = '[^']*\\b${cls}\\b`));
        for (const [, attr] of sel.matchAll(/\[([\w-]+)/g)) expect(markup, `${step.id}: [${attr}]`).toContain(attr);
        if (step.at === 'home' && sel.startsWith('.hm-') && sel.includes('data-go')) expect(home, step.id).toContain(/data-go="[a-z]+"/.exec(sel)[0]);
      }
    }
    expect(home).toContain('data-tutorial');
  });

  it('explains the lock to a rider without Premium, once, and to nobody else', () => {
    const seen = (c) => {
      const steps = [];
      for (let i = nearestStep(0, 1, c); TUTORIAL_STEPS[i]; i = nearestStep(i + 1, 1, c)) steps.push(TUTORIAL_STEPS[i]);
      return steps;
    };
    const ids = (c) => seen(c).map((step) => step.id);
    const words = (c) => seen(c).map((step) => { const v = step.view(c); return `${v.title} ${v.body}`; }).join(' ');
    const rich = context();
    const free = context({ free: true });
    expect(ids(rich)).not.toContain('locks');
    expect(words(rich)).not.toMatch(/Premium|\block\b|free plan| is free| are free/);
    expect(ids(free).filter((id) => id === 'locks')).toHaveLength(1);
    expect(ids(free).length).toBe(ids(rich).length + 1);
    for (const part of ['Alpe d’Huez is free.', 'Free to race: Alpe d’Huez', 'January, February and March of your first season is free.', 'Rides, Climbs and Calendar are free.']) expect(words(free)).toContain(part);
    // It never sells: no price, no trial.
    expect(words(free)).not.toMatch(/€|trial|subscri|unlock/i);
    // Back from the step after it lands on it, or on the one before for a rider who does not get it.
    const road = stepIndex('road');
    expect(TUTORIAL_STEPS[nearestStep(road - 1, -1, free)].id).toBe('locks');
    expect(TUTORIAL_STEPS[nearestStep(road - 1, -1, rich)].id).toBe('list');
  });

  it('never makes a rider give up a Premium part they still have', () => {
    const c = context({ free: true, keeps: true });
    const jersey = TUTORIAL_STEPS[stepIndex('jersey')];
    expect(jersey.view(c)).toMatchObject({ open: false, next: 'Next' });
    expect(TUTORIAL_STEPS[nearestStep(stepIndex('jersey') + 1, 1, c)].id).toBe('garage-back');
    expect(jersey.clickOn).toContain(':not(.locked)');
  });

  it('the practice road is free, in a landscape that has locked ones too', () => {
    expect(FREE_LOOPS).toContain(PRACTICE_ROAD);
    const region = rideRegion(PRACTICE_REGION);
    expect([...listedRoutes(region), ...loopsInRegion(region)].some((id) => !FREE_LOOPS.includes(id))).toBe(true);
  });

  it('the practice road is in the landscape it sends you to', () => {
    expect(rideRegion(PRACTICE_REGION)?.name).toBe('Green Hills');
    expect(loopsInRegion(rideRegion(PRACTICE_REGION))).toContain(PRACTICE_ROAD);
  });
});

describe('where the card goes', () => {
  const card = { w: 420, h: 320 };
  const inside = (at, view, c = card) =>
    at.x >= 0 && at.y >= 0 && at.x + c.w <= view.w && at.y + c.h <= view.h;

  it('beside the light and never over it, wherever there is room', () => {
    const view = { w: 1440, h: 900 };
    const left = placeCard({ x: 40, y: 300, w: 500, h: 60 }, card, view);
    expect(left.side).toBe('right');
    const right = placeCard({ x: 1100, y: 800, w: 300, h: 60 }, card, view);
    expect(right.side).toBe('left');
    const wide = placeCard({ x: 10, y: 10, w: 1400, h: 80 }, card, view);
    expect(wide.side).toBe('below');
    const foot = placeCard({ x: 10, y: 780, w: 1400, h: 100 }, card, view);
    expect(foot.side).toBe('above');
    for (const at of [left, right, wide, foot]) expect(inside(at, view)).toBe(true);
    expect(placeCard(null, card, view)).toMatchObject({ x: 510, y: 290, side: 'middle' });
  });

  it('stays in the window on a phone and over a light that fills it', () => {
    const phone = { w: 375, h: 667 };
    const small = { w: 347, h: 300 };
    for (const box of [{ x: 10, y: 10, w: 355, h: 640 }, { x: 10, y: 60, w: 355, h: 60 }, { x: 10, y: 600, w: 355, h: 60 }]) {
      expect(inside(placeCard(box, small, phone), phone, small)).toBe(true);
    }
  });

  it('the opening keeps the same outline commands at every size, so it can move smoothly', () => {
    const commands = (p) => p.replace(/[-\d. ]+/g, ' ');
    const view = { w: 1440, h: 900 };
    const a = sheetPath(view, { x: 40, y: 300, w: 500, h: 60 });
    const none = sheetPath(view, { x: 720, y: 450, w: 0, h: 0 });
    expect(a).not.toMatch(/NaN/);
    expect(commands(none)).toBe(commands(a));
  });
});
