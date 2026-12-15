import { formatDuration } from '../util/math';
export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T => {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`Missing element ${sel}`);
  return el;
};

export const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T[] =>
  Array.from(root.querySelectorAll<T>(sel));

export function html(strings: TemplateStringsArray, ...values: unknown[]): string {
  return strings.reduce((acc, s, i) => acc + s + (i < values.length ? String(values[i] ?? '') : ''), '');
}

export const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function toast(message: string, kind: 'info' | 'error' | 'success' = 'info', ms = 4000): void {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  showToast(el, ms);
}

/** The card for a finished climb: time, average power and W/kg, big enough to read from the saddle. */
export function climbCardHtml(e: { climbName: string; timeSec: number; avgPower: number; wkg: number }, note = ''): string {
  const stat = (label: string, value: string, unit = '') => `<div><small>${label}</small><b>${value}${unit ? `<i>${unit}</i>` : ''}</b></div>`;
  return `<h4>${esc(e.climbName)}</h4>
    <div class="climb-stats">${stat('Time', formatDuration(e.timeSec))}${stat('Avg power', String(Math.round(e.avgPower)), 'W')}${stat('Avg W/kg', e.wkg.toFixed(1))}</div>
    ${note ? `<p>${esc(note)}</p>` : ''}`;
}

export function climbToast(e: Parameters<typeof climbCardHtml>[0], note: string, kind: 'info' | 'success', ms = 10000): void {
  const el = document.createElement('div');
  el.className = `toast climb ${kind}`;
  el.innerHTML = climbCardHtml(e, note);
  showToast(el, ms);
}

/** A new personal best, shown in the middle of the screen at the summit. Clicks pass through. */
export function personalBestPopup(e: Parameters<typeof climbCardHtml>[0], previousSec: number, ms = 9000): void {
  document.querySelector('.pb-popup')?.remove();
  const el = document.createElement('div');
  el.className = 'pb-popup';
  const gain = previousSec - e.timeSec;
  el.innerHTML = `
    <small>Congratulations</small>
    <h3>New personal best</h3>
    <p class="pb-climb">${esc(e.climbName)}</p>
    <b class="pb-time">${formatDuration(e.timeSec)}</b>
    <p>${gain >= 1 ? `${formatDuration(gain)} faster than` : 'Just ahead of'} your old best of ${formatDuration(previousSec)}</p>
    <p class="pb-power">${Math.round(e.avgPower)} W · ${e.wkg.toFixed(1)} W/kg</p>`;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add('out'), ms);
  setTimeout(() => el.remove(), ms + 400);
}

function showToast(el: HTMLElement, ms: number): void {
  let host = document.getElementById('toasts');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toasts';
    document.body.appendChild(host);
  }
  host.appendChild(el);
  setTimeout(() => el.classList.add('out'), ms);
  setTimeout(() => el.remove(), ms + 400);
}

/** Colour for a gradient value (fraction), used by profile charts. */
export function gradeColor(g: number): string {
  const pct = g * 100;
  if (pct < -2) return '#4d9de0';
  if (pct < 2) return '#7cc576';
  if (pct < 5) return '#e8d44d';
  if (pct < 8) return '#f39237';
  if (pct < 11) return '#e2412e';
  return '#9b2c5e';
}
