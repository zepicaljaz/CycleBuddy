// The look of what is locked: the lock, the line that takes the Start button's place, and the Premium window.
// The styles are in premium.css, which the game loads (app.ts): the website uses modules that draw LOCK.
import { money, PLAN_HIGHLIGHTS, PRICE } from '../site/offer';
import { esc } from './dom';

export const LOCK = '<svg class="lk" viewBox="0 0 24 24" role="img" aria-label="Premium"><path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5 9.5 18 20 6.5"/></svg>';

/** Something free to do instead, so the window is never a dead end. */
export interface Instead {
  label: string;
  go: () => void;
}

export interface Offer {
  title: string;
  text: string;
  instead?: Instead;
}

export function offerHtml(offer: Offer, yearly: boolean): string {
  const price = yearly ? PRICE.launchYearly : PRICE.launchMonthly;
  const per = yearly ? 'year' : 'month';
  return `<div class="modal glass premium" role="dialog" aria-modal="true" aria-labelledby="premium-title">
      <p class="kick">Premium</p>
      <h2 id="premium-title">${esc(offer.title)}</h2>
      <p>${esc(offer.text)}</p>
      <ul>${PLAN_HIGHLIGHTS.premium.map((line) => `<li>${TICK}${esc(line)}</li>`).join('')}</ul>
      <div class="premium-price"><b>${money(price)} <small>/ ${per}</small></b><div class="bill" role="group" aria-label="Pay"><button type="button" data-bill="month" aria-pressed="${!yearly}">Monthly</button><button type="button" data-bill="year" aria-pressed="${yearly}">Yearly</button></div></div>
      <p class="fine">Nothing to pay for ${PRICE.trialDays} days, then ${money(price)} a ${per} until you cancel. Launch price: it stays yours for as long as you stay subscribed.</p>
      <div class="lock-acts"><button class="btn primary" type="button" data-premium="try">Try free for ${PRICE.trialDays} days</button>${offer.instead ? `<button class="btn" type="button" data-premium="instead">${esc(offer.instead.label)}</button>` : ''}<button class="btn" type="button" data-premium="close">Not now</button></div>
    </div>`;
}

/** Opens the Premium window in the game's overlay. Esc, "Not now" and a click beside it close it. */
export function openOffer(overlay: HTMLElement, offer: Offer, onTry: () => void): void {
  let yearly = false;
  const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const onKey = (event: KeyboardEvent) => {
    // Another window took the overlay: these keys are no longer ours.
    if (!overlay.querySelector('.modal.premium')) return stop();
    if (event.key === 'Escape') close();
    // The game's own shortcuts stay quiet behind the window.
    if (event.key !== 'Tab' && event.key !== 'Enter' && event.key !== ' ') event.stopPropagation();
  };
  const onBeside = (event: MouseEvent) => {
    if (event.target === overlay) close();
  };
  const stop = () => {
    window.removeEventListener('keydown', onKey, true);
    overlay.removeEventListener('click', onBeside);
  };
  const close = () => {
    stop();
    overlay.innerHTML = '';
    if (back?.isConnected) back.focus({ preventScroll: true });
  };
  const paint = (focus: string) => {
    overlay.innerHTML = offerHtml(offer, yearly);
    for (const button of overlay.querySelectorAll<HTMLElement>('[data-bill]')) {
      button.addEventListener('click', () => {
        yearly = button.dataset.bill === 'year';
        paint(`[data-bill="${button.dataset.bill}"]`);
      });
    }
    const on = (what: string, run: () => void) => overlay.querySelector(`[data-premium="${what}"]`)?.addEventListener('click', () => {
      close();
      run();
    });
    on('try', onTry);
    on('instead', () => offer.instead?.go());
    on('close', () => {});
    overlay.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
  };
  window.addEventListener('keydown', onKey, true);
  overlay.addEventListener('click', onBeside);
  paint('[data-premium="try"]');
}

/** What stands where Start would be. */
export function lockFootHtml(title: string, text: string, instead = ''): string {
  return `<div class="lock-foot"><p><b>${LOCK}${esc(title)}</b><span>${esc(text)}</span></p><div class="lock-acts">${instead ? `<button class="btn" type="button" data-instead>${esc(instead)}</button>` : ''}<button class="btn primary big" type="button" data-unlock>Unlock with Premium</button></div></div>`;
}

/** Under a landscape's name: how many roads it has and how many of them are free. */
export function countHtml(total: number, open: number, noun: string): string {
  const all = `${total} ${noun}${total === 1 ? '' : 's'}`;
  if (open === total) return all;
  return open ? `${all}, <span class="region-free">${open} free</span>` : `${LOCK} ${all}`;
}
