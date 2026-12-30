/**
 * /analytics: what the game's Analytics shows, with the real screens to click through. The six tabs
 * are the game's own (analytics/view.ts) filled by an example rider (exampleRider.ts); under them
 * what each tab answers, a planner that runs a training block through the same formula, and how the
 * numbers are worked out (docs/ANALYTICS.md).
 *
 * Loaded only on /analytics (home.ts, startSite).
 */
import { formChart, loadChart } from '../analytics/charts';
import { CURVE_SECONDS, formBand } from '../analytics/metrics';
import { RIDE_SORT_KEYS, dayKey, ridesInMonth, type RideSortKey } from '../analytics/model';
import { ANALYTICS_PAGES, VOLUME_METRICS, analyticsHtml, ftpTimeline, rideTraceHtml, type AnalyticsPage, type AnalyticsState } from '../analytics/view';
import type { RideSample } from '../storage/types';
import { ZONES } from '../training/workout';
import { seriesOf } from './exampleLoad';
import { EXAMPLE_FTP, EXAMPLE_WEIGHT, exampleRider } from './exampleRider';
import { LOAD_LEGEND, signed } from './homePage';
import { FREE_ANALYTICS } from './offer';

/** The tabs in the game's order, each with the question it answers. */
const TABS: { id: AnalyticsPage; name: string; asks: string; text: string }[] = [
  { id: 'dashboard', name: 'Overview', asks: 'How fresh am I today?', text: 'Form, fitness and fatigue at a glance, this week against last week, your latest rides and your totals.' },
  { id: 'fitness', name: 'Fitness', asks: 'Is the training working?', text: 'Fitness, fatigue and form from six weeks to all time, how much you rode each week, and your power per heartbeat.' },
  { id: 'power', name: 'Power', asks: 'Where did I get stronger?', text: 'Your best power for every length of effort against the period before, an estimate of your FTP, and your time in each zone.' },
  { id: 'rides', name: 'Rides', asks: 'How did that ride go?', text: 'Every ride with its power, heart rate, zones and climb times. Download any of them as a FIT file for Strava or Garmin Connect.' },
  { id: 'segments', name: 'Climbs', asks: 'Was that my best time?', text: 'Every climb you have ridden, grouped by road, with your best time and every attempt since the first.' },
  { id: 'calendar', name: 'Calendar', asks: 'How regular have I been?', text: 'A month at a time, each ride drawn by its power, with the load of every week.' },
];

const isFree = (id: AnalyticsPage) => (FREE_ANALYTICS as readonly string[]).includes(id);

/** How each number is worked out. Kept in step with docs/ANALYTICS.md. */
const MATHS: [string, string, string][] = [
  ['Load', 'How hard a ride was, as one number', 'Time × intensity², where one hour at your FTP is 100. Intensity is normalized power divided by the FTP you had that day.'],
  ['Normalized power', 'What the ride felt like, surges included', 'A 30-second rolling average of your power, raised to the fourth power, averaged, then the fourth root.'],
  ['Fitness', 'What you have built up', 'Your daily load, averaged over 42 days with the latest days counting most.'],
  ['Fatigue', 'What you are carrying', 'The same average over 7 days.'],
  ['Form', 'How fresh you are', 'Yesterday’s fitness minus yesterday’s fatigue.'],
  ['Power curve', 'Your best at every length', `The highest average power for ${CURVE_SECONDS.length} lengths of effort, from 1 second to 2 hours, read from every second you rode.`],
  ['Estimated FTP', 'A hint that it is time to test', '95 % of your best 20 minutes.'],
  ['Efficiency', 'Power per heartbeat', 'Normalized power divided by average heart rate, on rides of 20 minutes or more. Needs a heart rate strap.'],
];

export function analyticsMain(): string {
  return `
    <section class="page-intro an-intro">
      <div class="site-wrap">
        <p class="eyebrow">Analytics</p>
        <h1>Know if you are getting stronger</h1>
        <p class="lede">Every ride is saved and measured: how hard it was, what it did for your fitness, and how fast you climbed.</p>
        <dl class="cr-facts">
          <div><dt>${CURVE_SECONDS.length}</dt><dd>lengths on your power curve</dd></div>
          <div><dt>${ZONES.length}</dt><dd>power zones</dd></div>
          <div><dt>${FREE_ANALYTICS.length} of ${TABS.length}</dt><dd>tabs free</dd></div>
        </dl>
        <div class="hero-actions" id="hero-actions"></div>
      </div>
    </section>
    <section class="site-section an-look" id="look">
      <div class="site-wrap">
        <p class="eyebrow reveal">Look around</p>
        <h2 class="reveal">These are the real screens</h2>
        <p class="section-lead reveal">The same six tabs you get in the game. Open a ride, pick a climb, change the range. The rider and the rides are an example; the numbers are worked out from them exactly as they will be from yours.</p>
        <div class="an-demo">
          <p class="an-demo-head"><b>Example rider</b><span>${EXAMPLE_WEIGHT} kg</span><span>FTP ${EXAMPLE_FTP} W</span><span>Six months of riding</span></p>
          <div id="an-demo"></div>
        </div>
      </div>
    </section>
    <section class="site-section site-section-alt" id="tabs">
      <div class="site-wrap">
        <p class="eyebrow reveal">The tabs</p>
        <h2 class="reveal">Six tabs, one question each</h2>
        <ul class="an-tabs-list">
          ${TABS.map((tab) => `<li class="reveal"><p class="mode-kicker">${tab.name}<span class="${isFree(tab.id) ? 'free' : ''}">${isFree(tab.id) ? 'Free' : 'Premium'}</span></p><h3>${tab.asks}</h3><p>${tab.text}</p><a class="text-link" href="#look" data-open-tab="${tab.id}">Open ${tab.name}</a></li>`).join('')}
        </ul>
      </div>
    </section>
    ${planner()}
    <section class="site-section site-section-alt" id="numbers">
      <div class="site-wrap">
        <p class="eyebrow reveal">The numbers</p>
        <h2 class="reveal">Nothing is a secret score</h2>
        <p class="section-lead reveal">CycleBuddy uses the power-based training model most cycling software uses, so the numbers read the way you know them. This is how each one is worked out.</p>
        <dl class="an-maths">
          ${MATHS.map(([name, what, how]) => `<div class="reveal"><dt>${name}<span>${what}</span></dt><dd>${how}</dd></div>`).join('')}
        </dl>
        <ul class="an-notes">
          <li class="reveal"><b>A new FTP leaves old rides alone</b><p>Each ride is measured against the FTP you had that day. When a test raises it, your earlier rides keep their load.</p></li>
          <li class="reveal"><b>Bring your earlier rides</b><p>Import FIT files from other apps and they count towards your fitness. Without them it takes about six weeks of riding before form tells you much, and the page says so.</p></li>
          <li class="reveal"><b>Your rides are yours</b><p>Download any ride as a FIT file or delete it. If you stop paying for Premium, your rides stay on your account.</p></li>
        </ul>
      </div>
    </section>
    <section class="cta-band">
      <div class="site-wrap cta-inner">
        <div>
          <p class="eyebrow">Free to start</p>
          <h2>Your first ride starts the chart</h2>
          <p class="section-lead">Rides, Climbs and Calendar are in the free plan. Premium adds Overview, Fitness and Power, worked out from every ride you have saved.</p>
        </div>
        <div class="hero-actions" id="cta-actions"></div>
      </div>
    </section>`;
}

/** The planner's sliders: id, label, smallest, largest, step, start, unit. */
const SLIDERS: [string, string, number, number, number, number, string][] = [
  ['base', 'Fitness today', 10, 100, 1, 35, ''],
  ['rides', 'Rides a week', 2, 7, 1, 4, ''],
  ['load', 'Load per ride', 30, 150, 5, 75, ''],
];
const PLAN_WEEKS = 8;
/** Which days of the week are ridden, by rides a week: spread out, never bunched. */
const RIDE_DAYS: Record<number, number[]> = { 2: [1, 5], 3: [1, 3, 5], 4: [1, 3, 5, 6], 5: [0, 1, 3, 5, 6], 6: [0, 1, 2, 4, 5, 6], 7: [0, 1, 2, 3, 4, 5, 6] };

function planner(): string {
  return `
    <section class="site-section" id="try">
      <div class="site-wrap">
        <p class="eyebrow reveal">Try it</p>
        <h2 class="reveal">Plan ${PLAN_WEEKS} weeks and see your form</h2>
        <p class="section-lead reveal">Say how much you ride and the chart shows where it takes you. An easy hour is a load of about 50, an hour flat out is 100. Then ease off in the last week and watch your form come up for race day.</p>
        <div class="an-plan">
          <div class="an-plan-set">
            ${SLIDERS.map(([id, label, min, max, step, start]) => `<label class="an-slider"><span>${label}</span><output id="plan-${id}-out">${start}</output><input type="range" id="plan-${id}" data-plan-slider min="${min}" max="${max}" step="${step}" value="${start}" /></label>`).join('')}
            <div class="an-last" role="radiogroup" aria-label="The last week">
              <button type="button" role="radio" data-last="ease" aria-checked="true"><b>Ease off in the last week</b><span>A third of the load</span></button>
              <button type="button" role="radio" data-last="same" aria-checked="false"><b>Keep going to the end</b><span>The last week like the others</span></button>
            </div>
          </div>
          <div class="an-plan-out">
            <dl class="an-now" aria-live="polite">
              <div><dt>Fitness</dt><dd id="plan-fitness"></dd></div>
              <div><dt>Fatigue</dt><dd id="plan-fatigue"></dd></div>
              <div><dt>Form on race day</dt><dd id="plan-form"></dd></div>
            </dl>
            <p class="an-advice" id="plan-advice"></p>
            ${LOAD_LEGEND}
            <div id="plan-chart"></div>
            <p class="an-sub-label">Form</p>
            <div id="plan-form-chart"></div>
          </div>
        </div>
      </div>
    </section>`;
}

export interface PlanInput { base: number; rides: number; load: number; ease: boolean }

/** The planned weeks day by day, the last day being race day. Before them, long enough at a steady load to stand at `base`. */
export function planSeries(input: PlanInput, now: Date) {
  const days = PLAN_WEEKS * 7;
  const loads: [number, number][] = [];
  for (let d = 300; d > days; d--) loads.push([d, input.base]);
  for (let week = 0; week < PLAN_WEEKS; week++) {
    const last = week === PLAN_WEEKS - 1;
    for (const day of RIDE_DAYS[input.rides] ?? RIDE_DAYS[4]) loads.push([days - week * 7 - day, input.load * (last && input.ease ? 1 / 3 : 1)]);
  }
  // Dated so the block starts tomorrow and race day comes the day after it ends.
  const raceDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days + 1);
  return seriesOf(loads, raceDay).slice(-(days + 1));
}

export function bindAnalyticsPage(root: HTMLElement): void {
  const demo = root.querySelector<HTMLElement>('#an-demo');
  if (!demo) return;
  bindDemo(root, demo);
  bindPlanner(root);
}

function bindPlanner(root: HTMLElement): void {
  const $ = (id: string) => root.querySelector<HTMLElement>(`#plan-${id}`)!;
  let ease = true;
  const draw = () => {
    const value = (id: string) => Number((root.querySelector(`#plan-${id}`) as HTMLInputElement).value);
    for (const [id, , min, max] of SLIDERS) {
      $(`${id}-out`).textContent = String(value(id));
      $(id).style.setProperty('--fill', `${((value(id) - min) / (max - min)) * 100}%`);
    }
    const series = planSeries({ base: value('base'), rides: value('rides'), load: value('load'), ease }, new Date());
    const race = series[series.length - 1];
    // Fitness as the last planned day left it; form is what race morning starts with.
    const before = series[series.length - 2];
    const band = formBand(race.form);
    $('fitness').innerHTML = `${Math.round(before.fitness)}<small>${signed(before.fitness - value('base'))} in ${PLAN_WEEKS} weeks</small>`;
    $('fatigue').textContent = String(Math.round(before.fatigue));
    $('form').innerHTML = `${signed(race.form)}<small>${band.label}</small>`;
    $('advice').textContent = band.advice;
    $('chart').innerHTML = loadChart(series);
    $('form-chart').innerHTML = formChart(series);
  };
  root.querySelector('#try')?.addEventListener('input', draw);
  root.querySelector('#try')?.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-last]') : null;
    if (!button) return;
    ease = button.dataset.last === 'ease';
    for (const b of root.querySelectorAll('[data-last]')) b.setAttribute('aria-checked', String(b === button));
    draw();
  });
  draw();
  bindTip(root.querySelector<HTMLElement>('.an-plan-out')!);
}

/** The game's Analytics with the example rider: the same clicks as in game/app.ts (bindAnalytics), without saving, deleting or files. */
function bindDemo(root: HTMLElement, demo: HTMLElement): void {
  const now = new Date();
  const rider = exampleRider(now);
  const ftpOf = ftpTimeline(rider.rides, EXAMPLE_FTP);
  const samples = new Map<string, RideSample[]>();
  const read = (id: string) => {
    const got = samples.get(id) ?? rider.samples(id);
    samples.set(id, got);
    return got;
  };
  const state: AnalyticsState = { page: 'dashboard', sortKey: 'date', sortDesc: true, kind: 'all', year: now.getFullYear(), month: now.getMonth(), day: null, segmentId: 'all', routeId: '', range: '3m', volume: 'time', now };

  const paint = () => {
    if (state.page === 'calendar') for (const ride of ridesInMonth(rider.rides, state.year, state.month)) read(ride.id);
    demo.innerHTML = analyticsHtml(rider.rides, rider.efforts, state, { ftp: EXAMPLE_FTP, weightKg: EXAMPLE_WEIGHT, samples, power: rider.power, profiles: rider.profiles });
  };
  /** A new tab opens at its top, wherever the last one was scrolled to. */
  const open = (page: AnalyticsPage) => {
    state.page = page;
    paint();
    if (demo.getBoundingClientRect().top < 60) demo.closest('.an-demo')?.scrollIntoView({ block: 'start', behavior: 'instant' });
  };
  const sortBy = (key: string | undefined) => {
    if (!RIDE_SORT_KEYS.includes(key as RideSortKey)) return;
    state.sortDesc = state.sortKey === key ? !state.sortDesc : key !== 'name';
    state.sortKey = key as RideSortKey;
  };
  const detail = (button: HTMLElement, id: string) => {
    const row = demo.querySelector<HTMLElement>(`#detail-${id}`);
    const ride = rider.rides.find((r) => r.id === id);
    if (!row || !ride) return;
    row.hidden = !row.hidden;
    button.setAttribute('aria-expanded', String(!row.hidden));
    button.classList.toggle('is-open', !row.hidden);
    const label = button.querySelector('.rl-more-text');
    if (label) label.textContent = row.hidden ? 'More details' : 'Hide details';
    if (row.hidden || row.dataset.ready) return;
    const trace = rideTraceHtml(read(id), ftpOf(ride), EXAMPLE_WEIGHT);
    for (const part of ['profile', 'power', 'extra'] as const) {
      const slot = row.querySelector(`[data-detail-${part}]`);
      if (slot) slot.innerHTML = trace[part];
    }
    row.dataset.ready = '1';
  };

  demo.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button') : null;
    if (!button || button.disabled) return;
    const d = button.dataset;
    if (d.more) return detail(button, d.more);
    if (d.analytics) {
      if (!ANALYTICS_PAGES.includes(d.analytics as AnalyticsPage)) return;
      open(d.analytics as AnalyticsPage);
      demo.querySelector<HTMLElement>(`[data-analytics="${d.analytics}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (d.day) {
      const [year, month] = d.day.split('-').map(Number);
      const jump = d.jump === '1';
      state.day = state.day === d.day && !jump ? null : d.day;
      state.year = year;
      state.month = month - 1;
      if (jump) return open('calendar');
    } else if (d.ride) {
      const ride = rider.rides.find((r) => r.id === d.ride);
      if (!ride) return;
      state.day = dayKey(new Date(ride.startedAt));
      paint();
      demo.querySelector(`#cal-ride-${d.ride}`)?.scrollIntoView({ block: 'center' });
      return;
    } else if (d.cal) {
      if (d.cal !== 'month') {
        const next = new Date(state.year, state.month + (d.cal === 'prev' ? -1 : 1), 1);
        state.year = next.getFullYear();
        state.month = next.getMonth();
      }
      state.day = null;
    } else if (d.kind) state.kind = d.kind as AnalyticsState['kind'];
    else if (d.sort) sortBy(d.sort);
    else if (d.range) state.range = d.range as AnalyticsState['range'];
    else if (d.volume && VOLUME_METRICS.includes(d.volume as AnalyticsState['volume'])) state.volume = d.volume as AnalyticsState['volume'];
    else if (d.segment) state.segmentId = d.segment;
    else if (d.route !== undefined) { state.routeId = d.route; state.segmentId = 'all'; }
    else return;
    // Repainting drops the button that had the focus: give it to its new self.
    const [name, value] = Object.entries(d)[0] ?? [];
    paint();
    if (name) demo.querySelector<HTMLElement>(`button[data-${name}="${value}"]`)?.focus({ preventScroll: true });
  });
  demo.addEventListener('change', (event) => {
    if (!(event.target instanceof HTMLSelectElement) || !event.target.matches('[data-sort-select]')) return;
    sortBy(event.target.value);
    paint();
  });
  root.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-open-tab]') : null;
    if (!link) return;
    state.page = link.dataset.openTab as AnalyticsPage;
    paint();
  });
  paint();
  bindTip(demo);
}

/** The label that follows the pointer over a chart ([data-tip], as in the game). */
function bindTip(area: HTMLElement): void {
  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  tip.hidden = true;
  document.body.append(tip);
  let slot: Element | null = null;
  const show = (event: PointerEvent) => {
    const hit = event.target instanceof Element ? event.target.closest('[data-tip]') : null;
    const next = hit?.closest('.chart-slot') ?? null;
    if (next !== slot) {
      slot?.classList.remove('is-active');
      next?.classList.add('is-active');
      slot = next;
    }
    tip.hidden = !hit;
    if (!hit) return;
    tip.textContent = hit.getAttribute('data-tip');
    const left = event.clientX + 14 + tip.offsetWidth > window.innerWidth - 8 ? event.clientX - 14 - tip.offsetWidth : event.clientX + 14;
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${Math.max(8, event.clientY - tip.offsetHeight - 12)}px`;
  };
  area.addEventListener('pointermove', show);
  area.addEventListener('pointerdown', show);
  const hide = () => {
    tip.hidden = true;
    slot?.classList.remove('is-active');
    slot = null;
  };
  area.addEventListener('pointerleave', hide);
  window.addEventListener('scroll', hide, { passive: true });
}
