/**
 * The tutorial: a dark sheet over the whole game with one lit opening, and a card that says what to
 * do. The rider clicks the real buttons through the opening; everything else is dark and takes no
 * clicks and no keys. What each step says and lights is in `tutorialSteps.ts`.
 *
 * It never drives the game itself except to get back on track: when the screen is not the one the
 * step plays on (the browser's Back button, a road that failed to load), it asks the host to open it.
 */
import { esc } from '../ui/dom';
import {
  nearestStep, partProgress, partStart, stepIndex, TUTORIAL_PARTS, TUTORIAL_STEPS,
  type StepView, type TutorialContext, type TutorialPart, type TutorialPlace, type TutorialStep,
} from './tutorialSteps';

export interface Box { x: number; y: number; w: number; h: number }

export interface TutorialHost {
  place(): TutorialPlace;
  /** Opens a menu screen. */
  open(place: TutorialPlace): void;
  /** Pauses the ride, as Esc does. */
  pause(): void;
  /** Ends the practice ride without saving and goes to the menu. */
  endRide(): void;
  context(): Omit<TutorialContext, 'tried' | 'bluetoothOn' | 'touch'>;
  /** The tutorial is over: to the end, or left on the way. */
  ended(completed: boolean): void;
}

/** Why the first card shows: a new rider, one who asked for it again, or one who closed the page half way. */
export type TutorialOpening = 'first' | 'again' | 'resume';

/** Cleared with the rest of an account's data (storage/localOwner.ts). */
const KEY = 'cb-tutorial';
/** Set while the rider's first form is open, so a reload brings the form back and not a rider nobody filled in. */
const NEW_RIDER = 'new';

function remember(value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, value);
  } catch {
    // Private mode without storage: the tutorial just does not resume after a reload.
  }
}

/** What an earlier visit left open: the rider's first form, a part of the tutorial, or nothing. */
export function tutorialLeftOpen(): 'new' | TutorialPart | null {
  try {
    const value = localStorage.getItem(KEY);
    if (value === NEW_RIDER) return 'new';
    return TUTORIAL_PARTS.find((part) => part.id === value)?.id ?? null;
  } catch {
    return null;
  }
}

export const rememberNewRider = (): void => remember(NEW_RIDER);

const GAP = 20;
const EDGE = 14;

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(Math.max(lo, hi), n));

const overlap = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/**
 * Where the card goes: beside the light where it fits (right, left, below, above), lined up with it.
 * Under it first for the top bar. A light too big to stand beside gets the card in the corner that hides the least of it.
 */
export function placeCard(target: Box | null, card: { w: number; h: number }, view: { w: number; h: number }): { x: number; y: number; side: 'right' | 'left' | 'below' | 'above' | 'over' | 'middle' } {
  const { w, h } = card;
  if (!target) return { x: Math.round((view.w - w) / 2), y: Math.round(Math.max(EDGE, (view.h - h) / 2)), side: 'middle' };
  const maxX = view.w - w - EDGE;
  const maxY = view.h - h - EDGE;
  const alongY = Math.round(clamp(target.y + target.h / 2 - h / 2, EDGE, maxY));
  const alongX = Math.round(clamp(target.x + target.w / 2 - w / 2, EDGE, maxX));
  const right = Math.round(target.x + target.w + GAP);
  const left = Math.round(target.x - GAP - w);
  const below = Math.round(target.y + target.h + GAP);
  const above = Math.round(target.y - GAP - h);
  // A control in the top bar: under it, so the card does not cover the rest of the bar.
  if (target.y < 40 && target.h < 90 && below <= maxY) return { x: alongX, y: below, side: 'below' };
  if (right <= maxX) return { x: right, y: alongY, side: 'right' };
  if (left >= EDGE) return { x: left, y: alongY, side: 'left' };
  if (below <= maxY) return { x: alongX, y: below, side: 'below' };
  if (above >= EDGE) return { x: alongX, y: above, side: 'above' };
  const corners = [
    { x: maxX, y: maxY }, { x: EDGE, y: maxY }, { x: maxX, y: EDGE }, { x: EDGE, y: EDGE },
  ].map((c) => ({ x: Math.round(Math.max(EDGE, c.x)), y: Math.round(Math.max(EDGE, c.y)) }));
  let best = corners[0];
  let least = Infinity;
  for (const c of corners) {
    const hidden = overlap(target, { ...c, w, h });
    if (hidden < least - 1) {
      least = hidden;
      best = c;
    }
  }
  return { ...best, side: 'over' };
}

/** The dark sheet's outline: the whole window with a rounded opening. The same commands every time, so CSS can move it. */
export function sheetPath(view: { w: number; h: number }, hole: Box): string {
  const r = Math.min(4, hole.w / 2, hole.h / 2);
  const { x, y, w, h } = hole;
  const n = (v: number) => v.toFixed(1);
  return `M0 0H${n(view.w)}V${n(view.h)}H0Z` +
    `M${n(x + r)} ${n(y)}H${n(x + w - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + w)} ${n(y + r)}V${n(y + h - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + w - r)} ${n(y + h)}` +
    `H${n(x + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y + h - r)}V${n(y + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)}Z`;
}

const POINTER = '<svg class="tu-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3l12.5 9.2-5.6.9 3.3 6-2.7 1.5-3.3-6.1L6 18.6z" fill="currentColor"/></svg>';

const MENU_PLACES: readonly TutorialPlace[] = ['home', 'free', 'free-list', 'race', 'plans', 'career', 'history', 'garage', 'settings', 'help'];

const TICK_MS = 100;
/** How long the game may take over a click before the tutorial steps in and opens the screen itself. */
const PATIENCE_MS = 900;
/** After this long with nothing to light, the card shows anyway with a way on. Never a dead end. */
const NO_TARGET_MS = 8000;

export class Tutorial {
  private layer: HTMLElement;
  private sheet: HTMLElement;
  private ring: HTMLElement;
  private card: HTMLElement;
  /** -1: the opening card. */
  private index = -1;
  private opening: TutorialOpening = 'first';
  private resumePart: TutorialPart = 'setup';
  private asking = false;
  private timer = 0;
  /** When the place or the target went missing. 0: all there. */
  private lostSince = 0;
  private tried = false;
  private bluetoothOn = true;
  private leavingStep = 0;
  private written = { html: '', path: '', ring: '', card: '' };
  private readonly onKeyDown = (e: KeyboardEvent) => this.key(e);
  private readonly onClick = (e: MouseEvent) => this.click(e);
  private readonly onResize = () => this.tick();
  private readonly touch = typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches;

  constructor(ui: HTMLElement, private host: TutorialHost, opening: TutorialOpening, part: TutorialPart = 'setup') {
    this.opening = opening;
    this.resumePart = part;
    this.layer = document.createElement('div');
    this.layer.id = 'tutorial';
    this.layer.innerHTML = `
      <div class="tu-sheet"></div>
      <div class="tu-ring" aria-hidden="true"></div>
      <section class="tu-card" role="dialog" aria-live="polite" aria-labelledby="tu-title" tabindex="-1"></section>`;
    this.sheet = this.layer.querySelector('.tu-sheet')!;
    this.ring = this.layer.querySelector('.tu-ring')!;
    this.card = this.layer.querySelector('.tu-card')!;
    ui.appendChild(this.layer);
    // A click in the dark: nothing happens there, so point back at the light.
    this.sheet.addEventListener('click', () => this.nudge());
    this.ring.addEventListener('click', () => this.nudge());
    // The dark never takes the focus, so Enter still presses the card's button after a stray click.
    for (const el of [this.sheet, this.ring]) el.addEventListener('mousedown', (e) => e.preventDefault());
    this.card.addEventListener('click', (e) => this.cardClick(e));
    window.addEventListener('keydown', this.onKeyDown, true);
    window.addEventListener('click', this.onClick, true);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('scroll', this.onResize, true);
    // Known only by asking. A browser that cannot say counts as on.
    void navigator.bluetooth?.getAvailability?.().then((on) => (this.bluetoothOn = on)).catch(() => undefined);
    this.timer = window.setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  /** True while the step that starts the practice ride, or one inside it, is on. */
  get practising(): boolean {
    const step = this.step;
    return !!step && step.part === 'ride';
  }

  private get step(): TutorialStep | null {
    return this.index < 0 ? null : TUTORIAL_STEPS[this.index];
  }

  private context(): TutorialContext {
    return { ...this.host.context(), tried: this.tried, bluetoothOn: this.bluetoothOn, touch: this.touch };
  }

  // ------------------------------------------------------------ moving on

  private goTo(index: number): void {
    window.clearTimeout(this.leavingStep);
    this.leavingStep = 0;
    this.layer.classList.remove('is-watching');
    index = nearestStep(index, 1, this.context());
    if (index >= TUTORIAL_STEPS.length) {
      this.end(true);
      return;
    }
    this.index = index;
    this.asking = false;
    this.tried = false;
    this.lostSince = 0;
    remember(TUTORIAL_STEPS[index].part);
    this.written.html = '';
    this.scrolled = false;
    this.tick();
  }

  private scrolled = false;

  /** On from this step, after the game has handled the click or key that did it. */
  private advance(linger = 0): void {
    if (this.leavingStep) return;
    const next = this.index + 1;
    // The light goes up for a moment, so the rider sees what the button did.
    if (linger) this.layer.classList.add('is-watching');
    this.leavingStep = window.setTimeout(() => this.goTo(next), linger);
  }

  /** Starts a part at its first step, on the menu. */
  private startPart(part: TutorialPart): void {
    this.leaveRide();
    const at = TUTORIAL_STEPS[partStart(part)].at;
    if (this.host.place() !== at) this.host.open(at);
    this.goTo(partStart(part));
  }

  private leaveRide(): void {
    const place = this.host.place();
    if (place === 'ride' || place === 'pause' || place === 'results') this.host.endRide();
  }

  end(completed: boolean): void {
    this.leaveRide();
    window.clearInterval(this.timer);
    window.clearTimeout(this.leavingStep);
    window.removeEventListener('keydown', this.onKeyDown, true);
    window.removeEventListener('click', this.onClick, true);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('scroll', this.onResize, true);
    this.layer.remove();
    remember(null);
    this.host.ended(completed);
  }

  // ------------------------------------------------------------ keeping up with the game

  private tick(): void {
    const step = this.step;
    if (!step) {
      this.show(this.openingHtml(), null, false);
      return;
    }
    if (this.leavingStep) return;
    const now = performance.now();
    const place = this.host.place();
    // A road is loading: the loading screen is the picture, not the tutorial.
    this.layer.classList.toggle('is-away', place === 'busy');
    if (place === 'busy') {
      this.lostSince = 0;
      return;
    }
    const context = this.context();
    if ((step.id === 'pair-trainer' && context.trainer === 'connecting') || (step.id === 'pair-hr' && context.hr === 'connecting')) {
      this.tried = true;
      context.tried = true;
    }
    if (this.asking) {
      this.show(this.leaveHtml(step), null, false);
      return;
    }
    if (place !== step.at) {
      this.lostSince ||= now;
      this.dark();
      if (now - this.lostSince > PATIENCE_MS) this.recover(step, place);
      return;
    }
    const view = step.view(context);
    const lights = view.light ?? step.target;
    const target = this.targetBox(lights);
    if (lights && !target) {
      this.lostSince ||= now;
      if (now - this.lostSince < NO_TARGET_MS) {
        this.dark();
        return;
      }
      // What the step lights never came. Say it without the light, with a way on.
      this.show(this.stepHtml(step, { ...view, act: undefined, next: view.next ?? 'Next' }), null, false);
      return;
    }
    this.lostSince = 0;
    this.show(this.stepHtml(step, view), target, view.open ?? step.go === 'click');
  }

  /** The step's screen is not open. Go there, or to the nearest step that can get there. */
  private recover(step: TutorialStep, place: TutorialPlace): void {
    this.lostSince = 0;
    const riding = place === 'ride' || place === 'pause' || place === 'results';
    if (MENU_PLACES.includes(step.at)) {
      if (riding) this.host.endRide();
      this.host.open(step.at);
      return;
    }
    if (!riding) {
      // The ride never started, or is gone.
      this.host.open('free-list');
      this.goTo(stepIndex('start'));
      return;
    }
    if (step.at === 'pause' && place === 'ride') this.host.pause();
    else if (step.at === 'ride' && place === 'pause') this.goTo(stepIndex('difficulty'));
    else if (place === 'results') this.goTo(stepIndex('results'));
    else if (step.at === 'results') this.goTo(stepIndex('finish'));
  }

  /** One box round everything the step lights. */
  private targetBox(lights: string[] | undefined): Box | null {
    if (!lights) return null;
    const found: HTMLElement[] = [];
    for (const sel of lights) {
      for (const el of document.querySelectorAll<HTMLElement>(sel)) {
        const r = el.getBoundingClientRect();
        if (r.width > 1 && r.height > 1) {
          found.push(el);
          break;
        }
      }
    }
    if (!found.length) return null;
    if (!this.scrolled) {
      this.scrolled = true;
      const r = found[0].getBoundingClientRect();
      const tall = r.height > window.innerHeight * 0.8;
      if (r.top < 0 || r.bottom > window.innerHeight || this.clipped(found[0])) found[0].scrollIntoView({ block: tall ? 'start' : 'center' });
    }
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const el of found) {
      const r = el.getBoundingClientRect();
      x0 = Math.min(x0, r.left);
      y0 = Math.min(y0, r.top);
      x1 = Math.max(x1, r.right);
      y1 = Math.max(y1, r.bottom);
    }
    const pad = 6;
    x0 = Math.max(3, x0 - pad);
    y0 = Math.max(3, y0 - pad);
    x1 = Math.min(window.innerWidth - 3, x1 + pad);
    y1 = Math.min(window.innerHeight - 3, y1 + pad);
    if (x1 <= x0 || y1 <= y0) return null;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  /** Partly out of sight inside a list that scrolls. */
  private clipped(el: HTMLElement): boolean {
    const r = el.getBoundingClientRect();
    for (let p = el.parentElement; p; p = p.parentElement) {
      const o = getComputedStyle(p).overflowY;
      if (o !== 'auto' && o !== 'scroll') continue;
      const box = p.getBoundingClientRect();
      if (r.top < box.top || r.bottom > box.bottom) return true;
    }
    return false;
  }

  // ------------------------------------------------------------ drawing

  /** Between two steps: all dark, no card. */
  private dark(): void {
    this.card.hidden = true;
    this.ring.hidden = true;
    this.written.html = '';
    this.written.card = '';
    this.setSheet(null);
  }

  private setSheet(hole: Box | null): void {
    const view = { w: window.innerWidth, h: window.innerHeight };
    const path = sheetPath(view, hole ?? { x: view.w / 2, y: view.h / 2, w: 0, h: 0 });
    if (path === this.written.path) return;
    this.written.path = path;
    this.sheet.style.clipPath = `path(evenodd, "${path}")`;
  }

  private show(html: string, target: Box | null, open: boolean): void {
    const fresh = html !== this.written.html;
    if (fresh) {
      const label = this.card.hidden ? null : (document.activeElement as HTMLElement | null)?.dataset?.tu;
      this.written.html = html;
      this.card.innerHTML = html;
      this.card.hidden = false;
      this.card.classList.toggle('is-opening', this.index < 0);
      // Enter goes on: the card's main button has the focus, or the card itself when the light is to be clicked.
      const focus = (label ? this.card.querySelector<HTMLElement>(`[data-tu="${label}"]`) : null) ?? this.card.querySelector<HTMLElement>('.tu-go') ?? this.card;
      focus.focus({ preventScroll: true });
    }
    this.setSheet(target);
    this.ring.hidden = !target;
    if (target) {
      const ring = `${target.x}px,${target.y}px,${target.w}px,${target.h}px,${open}`;
      if (ring !== this.written.ring) {
        this.written.ring = ring;
        Object.assign(this.ring.style, { left: `${target.x}px`, top: `${target.y}px`, width: `${target.w}px`, height: `${target.h}px` });
        // Closed, the ring lies over the light like glass: to look at, not to click.
        this.ring.classList.toggle('is-open', open);
      }
    }
    const at = placeCard(target, { w: this.card.offsetWidth, h: this.card.offsetHeight }, { w: window.innerWidth, h: window.innerHeight });
    const spot = `${at.x},${at.y}`;
    if (spot !== this.written.card) {
      const first = this.written.card === '';
      this.written.card = spot;
      if (first) this.card.classList.add('is-placed');
      this.card.style.transform = `translate(${at.x}px, ${at.y}px)`;
      if (first) requestAnimationFrame(() => this.card.classList.remove('is-placed'));
    }
  }

  /** Four bars, one per part, filled as far as the rider is. */
  private barHtml(): string {
    const { step, of } = partProgress(this.index, this.context());
    const at = TUTORIAL_PARTS.findIndex((part) => part.id === this.step!.part);
    const bars = TUTORIAL_PARTS.map((_, i) => `<i><b style="width:${i < at ? 100 : i > at ? 0 : Math.round((step / of) * 100)}%"></b></i>`).join('');
    return `<div class="tu-bar" aria-hidden="true">${bars}</div>
      <p class="tu-where"><span>${TUTORIAL_PARTS[at].title}</span><span class="tu-count">Step ${step} of ${of}</span><button type="button" class="tu-quiet" data-tu="ask">Leave</button></p>`;
  }

  private stepHtml(step: TutorialStep, view: StepView): string {
    const prev = TUTORIAL_STEPS[nearestStep(this.index - 1, -1, this.context())];
    const canGoBack = prev && prev.part === step.part && prev.at === step.at;
    const foot = canGoBack || view.skip || view.next;
    return `${this.barHtml()}
      <h2 id="tu-title">${view.title}</h2>
      <div class="tu-body">${view.body}</div>
      ${view.live ? `<p class="tu-live is-${view.live.tone}"><i aria-hidden="true"></i>${esc(view.live.text)}</p>` : ''}
      ${view.act ? `<p class="tu-act">${step.target ? POINTER : ''}<span>${view.act}</span></p>` : ''}
      ${foot ? `<div class="tu-foot">
        ${canGoBack ? '<button type="button" class="tu-quiet" data-tu="back">Previous</button>' : ''}
        ${view.skip ? `<button type="button" class="tu-quiet" data-tu="skip">${view.skip.label}</button>` : ''}
        ${view.next ? `<button type="button" class="btn tu-go" data-tu="next">${view.next}</button>` : ''}
      </div>` : ''}`;
  }

  private openingHtml(): string {
    const { name } = this.host.context();
    const first = this.opening === 'first';
    const resume = this.opening === 'resume';
    const title = resume ? 'Carry on with the tutorial?' : first ? `Welcome${name ? `, ${esc(name)}` : ''}` : 'Tutorial';
    const line = resume
      ? 'You were part of the way through. Start again from the part you were in, or choose another.'
      : first
        ? 'We walk through the whole game together, one button at a time. The button you need is lit and the rest is dark. Click it and we go on.'
        : 'Go through all of it again, or choose only the part you need.';
    const rows = TUTORIAL_PARTS.map((part, i) => {
      const inside = `<b>${i + 1}</b><span><strong>${part.title}</strong><small>${part.line}</small></span>`;
      // The first time it runs from the start; later each part can be opened on its own.
      return first ? `<li>${inside}</li>` : `<li><button type="button" data-tu="part" data-part="${part.id}"${resume && part.id === this.resumePart ? ' class="is-here"' : ''}>${inside}</button></li>`;
    }).join('');
    return `
      <h2 id="tu-title">${title}</h2>
      <p class="tu-lead">${line}</p>
      <ol class="tu-parts">${rows}</ol>
      <div class="tu-foot">
        <button type="button" class="tu-quiet" data-tu="leave">${first ? 'Skip the tutorial' : resume ? 'No, leave it' : 'Close'}</button>
        <button type="button" class="btn tu-go" data-tu="start">${resume ? 'Carry on' : first ? 'Start the tutorial' : 'Start from the beginning'}</button>
      </div>`;
  }

  private leaveHtml(step: TutorialStep): string {
    const at = TUTORIAL_PARTS.findIndex((part) => part.id === step.part);
    const next = TUTORIAL_PARTS[at + 1];
    const place = this.host.place();
    const riding = place === 'ride' || place === 'pause' || place === 'results';
    return `
      <h2 id="tu-title">Leave the tutorial?</h2>
      <div class="tu-body"><p>You can start it again at any time with <b>Tutorial</b> in the menu.${riding ? ' The practice ride ends too.' : ''}</p></div>
      <div class="tu-foot tu-foot-stack">
        <button type="button" class="btn tu-go" data-tu="stay">Stay in the tutorial</button>
        ${next ? `<button type="button" class="tu-quiet" data-tu="part" data-part="${next.id}">Skip to “${next.title}”</button>` : ''}
        <button type="button" class="tu-quiet" data-tu="leave">Leave the tutorial</button>
      </div>`;
  }

  // ------------------------------------------------------------ clicks and keys

  private cardClick(e: MouseEvent): void {
    const button = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-tu]') : null;
    if (!button || this.leavingStep) return;
    const step = this.step;
    switch (button.dataset.tu) {
      case 'start':
        this.startPart(this.opening === 'resume' ? this.resumePart : 'setup');
        return;
      case 'part':
        this.startPart(button.dataset.part as TutorialPart);
        return;
      case 'leave':
        this.end(false);
        return;
      case 'ask':
        this.asking = true;
        this.tick();
        return;
      case 'stay':
        this.asking = false;
        this.tick();
        return;
      case 'back':
        this.goTo(nearestStep(this.index - 1, -1, this.context()));
        return;
      case 'skip': {
        const to = step?.view(this.context()).skip?.to;
        this.goTo(to ? stepIndex(to) : this.index + 1);
        return;
      }
      case 'next':
        // The pause step's own button stands in for the key where there is no keyboard.
        if (step?.key === 'escape' && this.host.place() === 'ride') this.host.pause();
        this.goTo(this.index + 1);
    }
  }

  /**
   * Every click passes here first. One on the card is the card's. One on the lit control goes on to the game.
   * Any other is stopped, and one on something locked (premium.ts) too: the opening is on the move for a moment between steps, over other buttons.
   */
  private click(e: MouseEvent): void {
    const target = e.target instanceof Element ? e.target : null;
    if (!target || this.layer.contains(target)) return;
    const step = this.step;
    const lit = !!step && !this.asking && !this.leavingStep && this.isOpen && !!step.target?.some((sel) => target.closest(sel)) && !target.closest('.locked');
    if (!lit) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (step!.go === 'click' && (!step!.clickOn || target.closest(step!.clickOn))) this.advance(step!.linger);
  }

  private get isOpen(): boolean {
    return !this.ring.hidden && this.ring.classList.contains('is-open');
  }

  private key(e: KeyboardEvent): void {
    // The browser's own shortcuts are not ours to stop.
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const step = this.step;
    const key = e.key.toLowerCase();
    if (key === 'tab') {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.tab(e.shiftKey);
      return;
    }
    const playing = !!step && !this.asking && !this.leavingStep && this.host.place() === step.at;
    if (playing && step.key === key) {
      if (e.repeat) e.stopImmediatePropagation();
      else this.advance(step.linger);
      return;
    }
    // Enter and Space press what has the focus, which is only ever the card or the light.
    if ((key === 'enter' || key === ' ') && e.target instanceof Element && this.canFocus(e.target)) return;
    e.stopImmediatePropagation();
    if (key === 'escape') {
      e.preventDefault();
      if (!step) return;
      this.asking = !this.asking;
      this.tick();
    } else if (key === 'enter' || key === ' ') e.preventDefault();
  }

  private lit(): HTMLElement[] {
    const step = this.step;
    if (!step?.target || this.asking || !this.isOpen) return [];
    const inside = step.clickOn ?? 'button, input, select, a[href]';
    return step.target.flatMap((sel) => [...document.querySelectorAll<HTMLElement>(sel)])
      .flatMap((el) => [...(el.matches(inside) ? [el] : []), ...el.querySelectorAll<HTMLElement>(inside)])
      .filter((el) => el.offsetParent !== null);
  }

  private canFocus(el: Element): boolean {
    return this.card.contains(el) || this.lit().includes(el as HTMLElement);
  }

  /** Tab goes round the light and the card, never into the dark. */
  private tab(backward: boolean): void {
    const stops = [...this.lit(), ...this.card.querySelectorAll<HTMLElement>('button')];
    if (!stops.length) return;
    const at = stops.indexOf(document.activeElement as HTMLElement);
    const to = at < 0 ? (backward ? stops.length - 1 : 0) : (at + (backward ? -1 : 1) + stops.length) % stops.length;
    stops[to].focus({ preventScroll: true });
  }

  private nudge(): void {
    const el = this.isOpen ? this.ring : this.card;
    el.classList.remove('is-nudged');
    void el.offsetWidth;
    el.classList.add('is-nudged');
  }
}
