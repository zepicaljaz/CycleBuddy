import { FTP_TEST_PLAN, GROUPS, PLANS, TRAINING_METHOD, planById, planStats, type TrainingPlan } from '../training/plans';
import { barsHtml, durationSec, expandBlocks, formatSession, peakPct, prescribedLoad, targetPct, stepAt, zoneAt, ZONES, type WorkoutStep } from '../training/workout';

/** The FTP the zones and the workout chart start from, until the visitor types their own. */
const START_FTP = 250;
/** The plan the workout chart opens on: its first week has a real interval day. */
const START_PLAN = 'climber';

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

function levelBadge(level: TrainingPlan['level']): string {
  const tone = level === 'Beginner' ? 'flat' : level === 'Advanced' ? 'mountain' : 'hilly';
  return `<span class="badge ${tone}">${level}</span>`;
}

function planBlock(plan: TrainingPlan): string {
  const stats = planStats(plan);
  const weeks = plan.weeks.map((week) => {
    const rides = week.workouts.map((workout) => {
      const steps = expandBlocks(workout.blocks);
      const load = prescribedLoad(steps);
      return `
        <li class="plan-workout">
          <div>
            <b>${escapeHtml(workout.name)}</b>
            <span>${escapeHtml(workout.focus)} · ${formatSession(steps.at(-1)?.end ?? 0)} · TSS ${Math.round(load.tss)}</span>
            <p>${escapeHtml(workout.blurb)}</p>
          </div>
          ${barsHtml(steps, undefined, 36)}
        </li>`;
    }).join('');
    return `
      <section class="plan-week">
        <div class="week-head"><h3>${escapeHtml(week.title)}</h3>${week.recovery ? '<span class="badge flat">Easier week</span>' : ''}</div>
        <p>${escapeHtml(week.note)}</p>
        <ul>${rides}</ul>
      </section>`;
  }).join('');
  return `
    <details class="plan-block" id="${plan.id}" data-group="${plan.group}">
      <summary>
        <span class="plan-summary">
          <p class="mode-kicker">${escapeHtml(GROUPS.find((group) => group.id === plan.group)?.label ?? '')} · ${plan.weeks.length} weeks</p>
          <h3>${escapeHtml(plan.name)}</h3>
          <p>${escapeHtml(plan.who)}</p>
        </span>
        <span class="plan-facts">
          ${levelBadge(plan.level)}
          <b>${escapeHtml(stats.hoursLabel)}</b>
          <span>${stats.workouts} workouts</span>
        </span>
      </summary>
      <div class="plan-body">
        <p>${escapeHtml(plan.goal)}</p>
        ${weeks}
        <p><a class="btn primary" href="/play?plan=${plan.id}">Ride this plan</a></p>
      </div>
    </details>`;
}

export function trainingMain(): string {
  return `
    <section class="page-intro">
      <div class="site-wrap">
        <p class="eyebrow">Training plans</p>
        <h1>A plan for every kind of rider</h1>
        <p class="lede">Weeks of workouts for new riders, climbers, sprinters, time trialists, masters, fondos and race weeks. Pick one and ride it on the trainer you already own.</p>
        <div class="hero-actions" id="hero-actions"></div>
      </div>
    </section>
    <section class="site-section" id="how">
      <div class="site-wrap">
        <p class="eyebrow reveal">How a plan is built</p>
        <h2 class="reveal">The same shape as the big training apps</h2>
        <div class="method-grid">
          ${TRAINING_METHOD.map((item) => `<article class="reveal"><b>${escapeHtml(item.title)}</b><span>${escapeHtml(item.text)}</span></article>`).join('')}
        </div>
      </div>
    </section>
    ${tryIt()}
    <section class="site-section" id="catalog">
      <div class="site-wrap">
        <p class="eyebrow reveal">The plans</p>
        <h2 class="reveal">${PLANS.length} plans, from a first spin to a race week</h2>
        <p class="section-lead reveal">Open a plan to see every week and every workout. Targets use the FTP you save in the game. In a workout the trainer holds the watts, and you pick the cadence. A flat road keeps your speed steady. A climb is there when you want the view.</p>
        <article class="ftp-offer reveal" id="ftp-test">
          <div>
            <p class="mode-kicker">FTP test</p>
            <h3>Set your FTP with a 20-minute effort</h3>
            <p>The first time you sign in, you type a number. Ride this when you want a measured one. Go as hard as you can hold for 20 minutes. Your FTP becomes 95% of that average, and every test is saved so you can compare them later.</p>
          </div>
          <a class="btn primary" href="/play?plan=${FTP_TEST_PLAN.id}">Ride the FTP test</a>
        </article>
        <div class="route-sort reveal" id="plan-filters">
          <button class="chip selected" type="button" data-group="all">All</button>
          ${GROUPS.map((group) => `<button class="chip" type="button" data-group="${group.id}">${escapeHtml(group.label)}</button>`).join('')}
        </div>
        <div class="plan-list">
          ${PLANS.map(planBlock).join('')}
        </div>
      </div>
    </section>
    <section class="cta-band">
      <div class="site-wrap cta-inner">
        <div>
          <p class="eyebrow">yourcyclebuddy.com</p>
          <h2>Create a free account and start a plan</h2>
          <p class="section-lead">Set your FTP, pick the plan that matches the rider you are, and ride the first workout.</p>
        </div>
        <div class="hero-actions" id="cta-actions"></div>
      </div>
    </section>`;
}

/** Lower and upper share of FTP for each zone, from the shared ZONES table. */
function zoneRanges(): { name: string; color: string; from: number; to: number }[] {
  return ZONES.map((zone, i) => ({ name: zone.name, color: zone.color, from: i === 0 ? 0 : ZONES[i - 1].max, to: zone.max }));
}

/** Your FTP, your zones in watts, and one workout to look through minute by minute. */
function tryIt(): string {
  const zones = zoneRanges().map((zone, i) => `<li style="--zone:${zone.color}">
      <i style="width:${Math.min(100, ((Number.isFinite(zone.to) ? zone.to : 1.75) / 1.75) * 100).toFixed(1)}%"></i>
      <b>${escapeHtml(zone.name)}</b>
      <span>${i === 0 ? `under ${Math.round(zone.to * 100)} %` : Number.isFinite(zone.to) ? `${Math.round(zone.from * 100)}–${Math.round(zone.to * 100) - 1} %` : `${Math.round(zone.from * 100)} % and up`}</span>
      <output data-zone="${i}"></output>
    </li>`).join('');
  const plans = GROUPS.map((group) => `<optgroup label="${escapeHtml(group.label)}">${PLANS.filter((plan) => plan.group === group.id).map((plan) => `<option value="${plan.id}"${plan.id === START_PLAN ? ' selected' : ''}>${escapeHtml(plan.name)}</option>`).join('')}</optgroup>`).join('');
  return `
    <section class="site-section site-section-alt" id="try">
      <div class="site-wrap">
        <p class="eyebrow reveal">Try it</p>
        <h2 class="reveal">Your FTP, your watts</h2>
        <p class="section-lead reveal">Type your FTP and every zone and every interval turns into the watts you would ride. Then look through any workout from any plan, minute by minute.</p>
        <div class="tr-tools reveal">
          <div class="tr-zones">
            <label class="tr-ftp">Your FTP <input type="number" id="try-ftp" min="80" max="600" step="1" value="${START_FTP}" inputmode="numeric" /> W</label>
            <ol class="tr-zone-list" aria-label="Power zones">${zones}</ol>
          </div>
          <div class="tr-workout">
            <div class="tr-pick">
              <label>Plan <select id="try-plan">${plans}</select></label>
              <div class="tr-weeks" id="try-weeks" role="group" aria-label="Week"></div>
            </div>
            <div class="tr-rides" id="try-rides" role="group" aria-label="Workout"></div>
            <div class="tr-chart-head"><b id="try-name"></b><span id="try-facts"></span></div>
            <div class="tr-chart" id="try-chart" tabindex="0" role="slider" aria-label="Time in the workout" aria-valuemin="0">
              <svg id="try-svg" viewBox="0 0 1000 220" preserveAspectRatio="none" aria-hidden="true"></svg>
              <span class="tr-cursor" id="try-cursor"></span>
              <span class="tr-ftp-tag" id="try-ftp-tag">FTP</span>
            </div>
            <div class="tr-readout" aria-live="polite">
              <div><small>Minute</small><b id="try-time"></b></div>
              <div><small>Target</small><b id="try-watts"></b></div>
              <div><small>Zone</small><b id="try-zone"></b></div>
              <div><small>Cadence</small><b id="try-cadence"></b></div>
              <p id="try-text"></p>
            </div>
            <p class="tr-note">Move along the chart or tap it. The arrow keys work too. <a class="text-link" id="try-ride" href="/play?plan=${START_PLAN}">Ride this plan</a></p>
          </div>
        </div>
      </div>
    </section>`;
}

function clock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** The top of the chart as a share of FTP: a little over the hardest step, FTP always in view. */
function chartTop(steps: WorkoutStep[]): number {
  return Math.max(1.2, peakPct(steps) + 0.08);
}

/** The workout as zone-coloured shapes, one per step; ramps slope. A dashed line marks FTP. */
function chartSvg(steps: WorkoutStep[]): string {
  const dur = durationSec(steps) || 1;
  const top = chartTop(steps);
  const x = (t: number) => ((t / dur) * 1000).toFixed(2);
  const y = (pct: number) => (220 - (pct / top) * 210).toFixed(2);
  const ftpLine = `<line class="tr-ftp-line" x1="0" x2="1000" y1="${y(1)}" y2="${y(1)}"/>`;
  return steps.map((step) => {
    const color = zoneAt((step.fromPct + step.toPct) / 2).color;
    return `<polygon points="${x(step.start)},220 ${x(step.start)},${y(step.fromPct)} ${x(step.end)},${y(step.toPct)} ${x(step.end)},220" fill="${color}"${step.open ? ' class="open"' : ''}/>`;
  }).join('') + ftpLine;
}

function bindTryIt(root: ParentNode): void {
  const ftpInput = root.querySelector<HTMLInputElement>('#try-ftp');
  const planSelect = root.querySelector<HTMLSelectElement>('#try-plan');
  const chart = root.querySelector<HTMLElement>('#try-chart');
  if (!ftpInput || !planSelect || !chart) return;
  const $ = (id: string) => root.querySelector<HTMLElement>(`#${id}`);
  const ranges = zoneRanges();
  let plan = planById(START_PLAN) ?? PLANS[0];
  let week = 0;
  let ride = 0;
  let steps: WorkoutStep[] = [];
  let at = 0;

  const ftp = () => Math.min(600, Math.max(80, Math.round(Number(ftpInput.value) || START_FTP)));
  const watts = (pct: number) => Math.round(pct * ftp());

  const drawZones = () => {
    ranges.forEach((zone, i) => {
      const out = root.querySelector(`[data-zone="${i}"]`);
      if (!out) return;
      out.textContent = i === 0 ? `under ${watts(zone.to)} W` : Number.isFinite(zone.to) ? `${watts(zone.from)}–${watts(zone.to) - 1} W` : `${watts(zone.from)} W and up`;
    });
  };

  const drawReadout = () => {
    const dur = durationSec(steps);
    const step = stepAt(steps, at);
    if (!step) return;
    const pct = targetPct(steps, at);
    $('try-time')!.textContent = clock(at);
    $('try-watts')!.textContent = step.open ? 'All out' : `${watts(pct)} W`;
    $('try-zone')!.textContent = step.open ? 'Your best' : zoneAt(pct).name;
    $('try-cadence')!.textContent = step.cadence;
    $('try-text')!.textContent = `${step.text}${step.open ? '' : ` · ${Math.round(pct * 100)} % of FTP`}`;
    $('try-cursor')!.style.left = `${(at / (dur || 1)) * 100}%`;
    chart.setAttribute('aria-valuemax', String(Math.round(dur)));
    chart.setAttribute('aria-valuenow', String(Math.round(at)));
    chart.setAttribute('aria-valuetext', `${clock(at)}, ${step.open ? 'all out' : `${watts(pct)} watts`}`);
  };

  const drawRide = () => {
    const workout = plan.weeks[week]?.workouts[ride];
    if (!workout) return;
    steps = expandBlocks(workout.blocks);
    const load = prescribedLoad(steps);
    $('try-svg')!.innerHTML = chartSvg(steps);
    $('try-name')!.textContent = workout.name;
    $('try-facts')!.textContent = `${workout.focus} · ${formatSession(durationSec(steps))} · TSS ${Math.round(load.tss)}`;
    $('try-ftp-tag')!.style.top = `${(1 - (1 / chartTop(steps)) * (210 / 220)) * 100}%`;
    // Open on the main set: hard and long counts, so a long sweet spot block beats an 8-second opener.
    const weight = (step: WorkoutStep) => ((step.fromPct + step.toPct) / 2) * Math.sqrt(step.end - step.start);
    const main = steps.reduce((best, step) => (weight(step) > weight(best) ? step : best), steps[0]);
    at = main ? main.start + Math.min(60, (main.end - main.start) / 2) : 0;
    drawReadout();
    for (const b of root.querySelectorAll<HTMLElement>('[data-ride]')) b.setAttribute('aria-pressed', String(Number(b.dataset.ride) === ride));
  };

  const drawWeek = () => {
    const rides = plan.weeks[week]?.workouts ?? [];
    $('try-rides')!.innerHTML = rides.map((w, i) => `<button type="button" data-ride="${i}" aria-pressed="${i === ride}"><b>${escapeHtml(w.name)}</b><span>${escapeHtml(w.focus)}</span></button>`).join('');
    for (const b of root.querySelectorAll<HTMLElement>('[data-week]')) b.setAttribute('aria-pressed', String(Number(b.dataset.week) === week));
    drawRide();
  };

  const drawPlan = () => {
    $('try-weeks')!.innerHTML = plan.weeks.map((_, i) => `<button type="button" data-week="${i}" aria-pressed="${i === week}">${i + 1}</button>`).join('');
    $('try-ride')!.setAttribute('href', `/play?plan=${plan.id}`);
    drawWeek();
  };

  planSelect.addEventListener('change', () => {
    plan = planById(planSelect.value) ?? plan;
    week = 0;
    ride = Math.max(0, plan.weeks[0]?.workouts.findIndex((w) => w.focus !== 'Endurance') ?? 0);
    drawPlan();
  });
  root.querySelector('#try')?.addEventListener('click', (event) => {
    const el = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-week], [data-ride]') : null;
    if (!el) return;
    if (el.dataset.week) { week = Number(el.dataset.week); ride = 0; drawWeek(); }
    else if (el.dataset.ride) { ride = Number(el.dataset.ride); drawRide(); }
  });
  ftpInput.addEventListener('input', () => { drawZones(); drawReadout(); });

  const seek = (clientX: number) => {
    const box = chart.getBoundingClientRect();
    at = Math.min(1, Math.max(0, (clientX - box.left) / box.width)) * durationSec(steps);
    drawReadout();
  };
  chart.addEventListener('pointermove', (event) => seek(event.clientX));
  chart.addEventListener('pointerdown', (event) => seek(event.clientX));
  chart.addEventListener('keydown', (event) => {
    const by = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 30 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -30 : 0;
    if (!by) return;
    event.preventDefault();
    at = Math.min(durationSec(steps) - 1, Math.max(0, at + by));
    drawReadout();
  });

  ride = Math.max(0, plan.weeks[0]?.workouts.findIndex((w) => w.focus !== 'Endurance') ?? 0);
  drawZones();
  drawPlan();
}

export function bindTrainingCatalog(root: ParentNode): void {
  bindTryIt(root);
  const bar = root.querySelector('#plan-filters');
  if (!bar) return;
  bar.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-group]') : null;
    if (!(button instanceof HTMLButtonElement)) return;
    const group = button.dataset.group ?? 'all';
    for (const chip of bar.querySelectorAll('[data-group]')) chip.classList.toggle('selected', chip === button);
    for (const plan of root.querySelectorAll<HTMLElement>('.plan-block')) {
      plan.hidden = group !== 'all' && plan.dataset.group !== group;
    }
  });
  const openFromHash = () => {
    const id = location.hash.replace('#', '');
    const el = id ? document.getElementById(id) : null;
    if (!(el instanceof HTMLDetailsElement)) return;
    el.hidden = false;
    el.open = true;
    el.scrollIntoView({ block: 'start' });
  };
  openFromHash();
  window.addEventListener('hashchange', openFromHash);
}
