/**
 * /career: how a Career season works, told with the game's own numbers. The divisions and their
 * teams (career/teams.ts), the calendar (career/calendar.ts), the bunch pace and team orders set
 * before a race, and the points that bring contract offers (career/classify.ts).
 *
 * Loaded only on /career (home.ts, startSite): the calendar pulls in the route builder, which the
 * other pages don't need. The page writes no team names; the kits show the teams.
 */
import { canEnter, MONTHS, raceKm, RACES, type RaceDef } from '../career/calendar';
import { CONT_OFFER_WEIGHT, cybPoints, offerPoints, PRO_OFFER, WORLD_OFFER, WORLD_OFFER_SECOND } from '../career/classify';
import { teamPicture } from '../career/kitPictures';
import { TEAM_ORDERS } from '../career/teamOrders';
import { DIVISION_LABEL, FOCUS_LABEL, ROSTER_SIZE, TEAMS, teamsIn, type TeamDef } from '../career/teams';
import type { CareerState, Division, Focus, RaceLevel, RaceProfile } from '../career/types';
import { FREE_CAREER_MONTHS } from './offer';
import { escapeHtml as esc, fmtInt } from './roadsView';

const LADDER: Division[] = ['continental', 'pro', 'world'];

const DIVISION_TEXT: Record<Division, string> = {
  continental: 'Every career starts here. Continental and Pro races, one-day races and short stage races, and the championships in October.',
  pro: `A Pro offer comes at ${PRO_OFFER} contract points. Pro teams can start every race on the calendar, World Tour races included.`,
  world: `From ${fmtInt(WORLD_OFFER)} points. The grand tours, the monuments and the strongest riders there are. Continental races are behind you.`,
};

const LEVEL_LABEL: Record<RaceLevel, string> = { world: 'World Tour', pro: 'Pro', continental: 'Continental', champ: 'Championship' };
const PROFILE_LABEL: Record<RaceProfile, string> = { sprint: 'Flat', hilly: 'Hilly', classic: 'Classic', gc: 'Mountains', tt: 'Time trial' };
const JERSEY_LABEL: Record<string, string> = { yellow: 'Leader in yellow', pink: 'Leader in pink', red: 'Leader in red' };

/** The bunch pace a new career starts with (career/season.ts, draftFlat / draftHill / draftMountain). */
const PACE: [string, string, number][] = [['flat', 'Flat', 3.4], ['hill', 'Hills', 3.8], ['mountain', 'Mountains', 4.3]];
const PACE_MAX = 6.2;

/** A race of this level and length: all that `cybPoints` looks at. */
function sample(level: RaceLevel, stages = 1, champ?: RaceDef['champ']): RaceDef {
  return { id: 'sample', name: '', month: 1, day: 1, level, profile: 'hilly', jerseys: 'none', champ, stages: Array.from({ length: stages }, () => ({ segment: '', name: '' })) };
}

interface ResultKind { id: string; label: string; book: 'cyb' | 'cont'; points: number; start: number; note?: string }

/** Results for the contract sum. Pro and Continental races feed the Continental ranking (progress.ts, bookFor). */
const RESULTS: ResultKind[] = [
  { id: 'cont-day', label: 'Continental one-day win', book: 'cont', points: cybPoints(sample('continental'), 'overall', 1), start: 2 },
  { id: 'cont-gc', label: 'Continental stage race, overall win', book: 'cont', points: cybPoints(sample('continental', 4), 'overall', 1), start: 0 },
  { id: 'pro-day', label: 'Pro one-day win', book: 'cont', points: cybPoints(sample('pro'), 'overall', 1), start: 3 },
  { id: 'pro-gc', label: 'Pro stage race, overall win', book: 'cont', points: cybPoints(sample('pro', 5), 'overall', 1), start: 0 },
  { id: 'wt-day', label: 'World Tour one-day win', book: 'cyb', points: cybPoints(sample('world'), 'overall', 1), start: 0, note: 'Pro and World Tour teams' },
  { id: 'wt-ten', label: 'World Tour one-day, 10th', book: 'cyb', points: cybPoints(sample('world'), 'overall', 10), start: 0, note: 'Pro and World Tour teams' },
  { id: 'gt-stage', label: 'Grand tour stage win', book: 'cyb', points: cybPoints(sample('world', 21), 'stage', 1), start: 0, note: 'Pro and World Tour teams' },
  { id: 'worlds', label: 'World road race title', book: 'cyb', points: cybPoints(sample('champ', 1, 'world-road'), 'overall', 1), start: 0 },
];

/** A team's jersey: the game's own picture where the kit is drawn (World Tour), else body in its colour, a band in the accent, shorts below. */
function kit(team: TeamDef): string {
  const picture = teamPicture(team.id);
  if (picture) return `<img class="cr-kit drawn" src="${esc(picture)}" alt="" width="66" height="88" loading="lazy">`;
  const { jersey, accent, shorts } = team.kit;
  return `<svg class="cr-kit" viewBox="0 0 40 44" aria-hidden="true">
    <path d="M13 3 L5 7 L1 17 L8 20 L10 15 L10 31 L30 31 L30 15 L32 20 L39 17 L35 7 L27 3 Q20 8 13 3 Z" fill="${esc(jersey)}"/>
    <path d="M10 18 L30 18 L30 23 L10 23 Z" fill="${esc(accent)}"/>
    <path d="M10 31 L30 31 L31 41 L22 41 L20 36 L18 41 L9 41 Z" fill="${esc(shorts)}"/>
  </svg>`;
}

function divisions(): string {
  const panel = (division: Division, i: number) => {
    const teams = teamsIn(division);
    const focus = (Object.keys(FOCUS_LABEL) as Focus[])
      .map((f) => [f, teams.filter((t) => t.focus === f).length] as const)
      .filter(([, n]) => n > 0)
      .map(([f, n]) => `${n} ${FOCUS_LABEL[f].toLowerCase()}`)
      .join(' · ');
    const open = RACES.filter((race) => canEnter(race.level, division)).length;
    return `<div class="cr-div-panel" id="div-${division}" role="tabpanel" aria-labelledby="div-tab-${division}"${i === 0 ? '' : ' hidden'}>
      <dl class="cr-figures">
        <div><dt>${teams.length}</dt><dd>teams</dd></div>
        <div><dt>${ROSTER_SIZE[division]}</dt><dd>riders a team</dd></div>
        <div><dt>${open}<small> of ${RACES.length}</small></dt><dd>races open</dd></div>
      </dl>
      <p>${esc(DIVISION_TEXT[division])}</p>
      <p class="cr-kits-head">Their kits <span>${esc(focus)}</span></p>
      <div class="cr-kits">${teams.map(kit).join('')}</div>
    </div>`;
  };
  return `
    <section class="site-section" id="divisions">
      <div class="site-wrap">
        <p class="eyebrow reveal">Step 1 · Pick a team</p>
        <h2 class="reveal">Three divisions, ${TEAMS.length} teams</h2>
        <p class="section-lead reveal">You lead a Continental team in your first season. Every team has its own riders, with their own strengths, and its own kit. Pick a division to see it.</p>
        <div class="cr-divisions reveal">
          <div class="cr-ladder" role="tablist" aria-label="Divisions">
            ${[...LADDER].reverse().map((d) => `<button type="button" role="tab" id="div-tab-${d}" aria-controls="div-${d}" aria-selected="${d === 'continental'}" data-division="${d}" class="cr-rung cr-rung-${d}">
              <b>${DIVISION_LABEL[d]}</b><span>${d === 'continental' ? 'Where you start' : d === 'pro' ? `${PRO_OFFER} points` : `${fmtInt(WORLD_OFFER)} points`}</span>
            </button>`).join('')}
          </div>
          <div class="cr-div-panels">${LADDER.map(panel).join('')}</div>
        </div>
      </div>
    </section>`;
}

function raceRow(race: RaceDef): string {
  const stages = race.stages.length > 1 ? `${race.stages.length} stages` : 'One day';
  const extra = race.jerseys !== 'none' ? ` · ${JERSEY_LABEL[race.jerseys]}` : '';
  return `<li class="cr-race lvl-${race.level}" data-level="${race.level}">
    <time>${MONTHS[race.month].slice(0, 3)} ${race.day}</time>
    <b>${esc(race.name)}</b>
    <span class="cr-race-level"><i class="lvl-${race.level}"></i>${LEVEL_LABEL[race.level]}</span>
    <span>${stages} · ${PROFILE_LABEL[race.profile]}${extra}</span>
    <span class="cr-race-km">${fmtInt(Math.round(raceKm(race)))} km</span>
    <em class="cr-race-shut">Not your division</em>
  </li>`;
}

function calendar(): string {
  const months = [...new Set(RACES.map((race) => race.month))].sort((a, b) => a - b);
  const first = months[0];
  const byMonth = months.map((month) => ({ month, races: RACES.filter((race) => race.month === month).sort((a, b) => a.day - b.day) }));
  const tabs = byMonth.map(({ month, races }, i) => `<button type="button" role="tab" id="month-tab-${month}" aria-controls="month-${month}" aria-selected="${i === 0}" data-month="${month}" class="cr-month${month < first + FREE_CAREER_MONTHS ? ' free' : ''}">
      <span class="cr-marks">${races.map((race) => `<i class="lvl-${race.level}" data-level="${race.level}"></i>`).join('')}</span>
      <b>${MONTHS[month].slice(0, 3)}</b><span class="cr-month-count" data-count="${month}">${races.length}</span>
    </button>`).join('');
  const lists = byMonth.map(({ month, races }, i) => `<div class="cr-month-list" id="month-${month}" role="tabpanel" aria-labelledby="month-tab-${month}"${i === 0 ? '' : ' hidden'}>
      <p class="cr-month-name">${MONTHS[month]}${month < first + FREE_CAREER_MONTHS ? ' <span>In the free plan</span>' : ''}</p>
      <ol>${races.map(raceRow).join('')}</ol>
    </div>`).join('');
  const switcher = LADDER.map((d) => `<button type="button" data-division="${d}" aria-pressed="${d === 'continental'}">${DIVISION_LABEL[d]}</button>`).join('');
  return `
    <section class="site-section site-section-alt" id="season">
      <div class="site-wrap">
        <p class="eyebrow reveal">Step 2 · Choose your races</p>
        <h2 class="reveal">${RACES.length} races from February to October</h2>
        <p class="section-lead reveal">One-day races, week-long tours, three grand tours with their leader’s jerseys, and the European and World championships to close the season. When two races fall on the same day, you choose one. ${MONTHS[first]} and ${MONTHS[first + FREE_CAREER_MONTHS - 1]} are free.</p>
        <div class="cr-season reveal">
          <div class="cr-season-top">
            <div class="billing cr-switch" role="group" aria-label="Your division">${switcher}</div>
            <p class="cr-open" id="season-open" aria-live="polite"></p>
          </div>
          <div class="cr-months" role="tablist" aria-label="Months">${tabs}</div>
          <div class="cr-month-lists">${lists}</div>
          <p class="cr-key"><span><i class="lvl-continental"></i>Continental</span><span><i class="lvl-pro"></i>Pro</span><span><i class="lvl-world"></i>World Tour</span><span><i class="lvl-champ"></i>Championship</span><span><i class="free"></i>In the free plan</span></p>
        </div>
      </div>
    </section>`;
}

/** A schematic stage (150 units long, not a real road): rolling roads, then either a flat run to the line or a last climb. */
const STAGE_KM = 150;
const FLAT_STAGE = 'M0 150 C60 146 90 132 140 134 S230 150 290 140 S380 118 430 124 S520 146 580 142 S690 128 740 136 S860 150 1000 148';
const CLIMB_STAGE = 'M0 150 C60 146 90 132 140 134 S230 150 290 140 S380 118 430 124 S520 146 580 142 S690 128 740 136 S810 150 830 146 C880 120 940 70 1000 36';
/** Where on that stage the teammates do their job, in km. */
const ORDER_SPAN: Record<CareerState['tactic'], { from: number; to: number; climb: boolean; label: string }> = {
  control: { from: 0, to: STAGE_KM - 0.8, climb: false, label: 'On the front all day' },
  sprint: { from: STAGE_KM - 8, to: STAGE_KM - 0.3, climb: false, label: 'The lead-out' },
  climb: { from: 125, to: STAGE_KM - 0.4, climb: true, label: 'The last climb' },
};

function raceDay(): string {
  const orders = (Object.keys(TEAM_ORDERS) as CareerState['tactic'][]);
  const pace = PACE.map(([id, label, value]) => `<label class="cr-pace-row">
      <span>${label}</span>
      <input type="range" min="1" max="${PACE_MAX}" step="0.1" value="${value}" data-pace="${id}" aria-label="${label} pace in watts per kilo" />
      <b data-wkg="${id}">${value.toFixed(1)}</b><small>W/kg</small>
      <output data-watts="${id}"></output>
    </label>`).join('');
  const span = ORDER_SPAN.control;
  const x = (km: number) => (km / STAGE_KM) * 1000;
  return `
    <section class="site-section" id="race-day">
      <div class="site-wrap">
        <p class="eyebrow reveal">Step 3 · Race them</p>
        <h2 class="reveal">You set the pace, your team does the work</h2>
        <p class="section-lead reveal">Every race is ridden on your smart trainer against a full bunch of riders. Before the start you choose how hard they race and what your teammates do.</p>
        <div class="cr-raceday">
          <div class="cr-pace reveal">
            <h3>Bunch pace</h3>
            <p>How hard the bunch rides on the flat, on hills and in the mountains, in watts per kilo. Set it near your own level and the climbs decide the race. You can change it before every race.</p>
            <label class="cr-weight">Your weight <input type="number" min="40" max="150" step="1" value="72" id="pace-kg" inputmode="numeric" /> kg</label>
            <div class="cr-pace-rows">${pace}</div>
          </div>
          <div class="cr-orders reveal">
            <h3>Team orders</h3>
            <div class="cr-order-pick" role="radiogroup" aria-label="Team orders">
              ${orders.map((o, i) => `<button type="button" role="radio" aria-checked="${i === 0}" data-order="${o}"><b>${esc(TEAM_ORDERS[o][0])}</b><span>${esc(TEAM_ORDERS[o][1])}</span></button>`).join('')}
            </div>
            <figure class="cr-stage">
              <svg viewBox="0 0 1000 190" preserveAspectRatio="none" role="img" aria-labelledby="order-label">
                <rect class="cr-band" id="order-band" x="0" y="0" width="1000" height="160" style="transform: translateX(${x(span.from)}px) scaleX(${(x(span.to) - x(span.from)) / 1000})"/>
                <path class="cr-ground" id="order-ground" d="${FLAT_STAGE} L1000 160 L0 160 Z"/>
                <path class="cr-line" id="order-line" d="${FLAT_STAGE}"/>
                <line class="cr-finish" x1="998" y1="10" x2="998" y2="160"/>
              </svg>
              <figcaption><span>Start</span><b id="order-label">${esc(span.label)}</b><span>Finish</span></figcaption>
            </figure>
          </div>
        </div>
      </div>
    </section>`;
}

function contract(): string {
  const rows = RESULTS.map((r) => `<li class="cr-result">
      <div><b>${esc(r.label)}</b><span>${r.points} ${r.book === 'cyb' ? 'CYB' : 'Continental'} ranking points${r.note ? ` · ${esc(r.note)}` : ''}</span></div>
      <div class="cr-stepper">
        <button type="button" data-step="${r.id}" data-by="-1" aria-label="One fewer: ${esc(r.label)}">&minus;</button>
        <output data-count-of="${r.id}">${r.start}</output>
        <button type="button" data-step="${r.id}" data-by="1" aria-label="One more: ${esc(r.label)}">+</button>
      </div>
    </li>`).join('');
  const scale = WORLD_OFFER_SECOND;
  const mark = (at: number, label: string) => `<span class="cr-mark" style="left:${((at / scale) * 100).toFixed(2)}%"><b>${fmtInt(at)}</b><small>${label}</small></span>`;
  return `
    <section class="site-section site-section-alt" id="contract">
      <div class="site-wrap">
        <p class="eyebrow reveal">Step 4 · Move up</p>
        <h2 class="reveal">Results bring contract offers</h2>
        <p class="section-lead reveal">Every result earns ranking points. World Tour races and the championships count in full, Pro and Continental races at ${Math.round(CONT_OFFER_WEIGHT * 100)} %. Offers come at the end of the season, and your own team always wants you back. Add results to see where a season takes you.</p>
        <div class="cr-contract reveal">
          <ul class="cr-results">${rows}</ul>
          <div class="cr-sum" aria-live="polite">
            <p class="cr-sum-label">Contract points</p>
            <p class="cr-sum-big" id="contract-total">0</p>
            <p class="cr-sum-how" id="contract-how"></p>
            <div class="cr-meter"><i id="contract-fill"></i>${mark(PRO_OFFER, 'Pro')}${mark(WORLD_OFFER, 'World Tour')}${mark(WORLD_OFFER_SECOND, 'Two World Tour')}</div>
            <p class="cr-sum-line" id="contract-line"></p>
            <button class="cr-reset" type="button" id="contract-reset">Start again</button>
          </div>
        </div>
      </div>
    </section>`;
}

export function careerMain(): string {
  const first = Math.min(...RACES.map((race) => race.month));
  return `
    <section class="page-intro cr-intro">
      <div class="site-wrap">
        <p class="eyebrow">Career</p>
        <h1>Race a season as team leader</h1>
        <p class="lede">Pick a team, choose your races, tell your teammates when to ride, and earn a contract with a bigger team. Every race is on your smart trainer, against a full bunch.</p>
        <dl class="cr-facts">
          <div><dt>3</dt><dd>divisions</dd></div>
          <div><dt>${TEAMS.length}</dt><dd>teams</dd></div>
          <div><dt>${RACES.length}</dt><dd>races a season</dd></div>
          <div><dt>${FREE_CAREER_MONTHS}</dt><dd>months free</dd></div>
        </dl>
        <div class="hero-actions" id="hero-actions"></div>
      </div>
    </section>
    ${divisions()}
    ${calendar()}
    ${raceDay()}
    ${contract()}
    <section class="cta-band">
      <div class="site-wrap cta-inner">
        <div>
          <p class="eyebrow">Free to start</p>
          <h2>${MONTHS[first]} and ${MONTHS[first + FREE_CAREER_MONTHS - 1]} are on us</h2>
          <p class="section-lead">Create a free account, pick your team and ride the first two months of a season. Premium opens the rest of it, and the seasons after.</p>
        </div>
        <div class="hero-actions" id="cta-actions"></div>
      </div>
    </section>`;
}

/** Tabs: the button with `attr` = value is selected, its panel shown, the others hidden. */
function selectTab(root: ParentNode, attr: string, value: string, panelId: (v: string) => string): void {
  for (const tab of root.querySelectorAll<HTMLElement>(`[role="tab"][${attr}]`)) {
    const on = tab.getAttribute(attr) === value;
    tab.setAttribute('aria-selected', String(on));
    const panel = document.getElementById(panelId(tab.getAttribute(attr) ?? ''));
    if (panel) panel.hidden = !on;
  }
}

export function bindCareerPage(root: HTMLElement): void {
  const page = root.querySelector('.cr-intro');
  if (!page) return;

  // Divisions and the calendar share one division: picking it in either place sets both.
  const setDivision = (division: Division) => {
    selectTab(root, 'data-division', division, (d) => `div-${d}`);
    for (const b of root.querySelectorAll<HTMLButtonElement>('.cr-switch [data-division]')) b.setAttribute('aria-pressed', String(b.dataset.division === division));
    let open = 0;
    for (const row of root.querySelectorAll<HTMLElement>('.cr-race')) {
      const ok = canEnter(row.dataset.level as RaceLevel, division);
      row.classList.toggle('shut', !ok);
      if (ok) open++;
    }
    for (const mark of root.querySelectorAll<HTMLElement>('.cr-marks i')) mark.classList.toggle('shut', !canEnter(mark.dataset.level as RaceLevel, division));
    const note = root.querySelector('#season-open');
    if (note) note.innerHTML = `<b>${open}</b> of ${RACES.length} races are open to ${division === 'world' ? 'a World Tour' : `a ${DIVISION_LABEL[division]}`} team`;
  };
  root.addEventListener('click', (event) => {
    const el = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-division], [data-month], [data-order], [data-step], #contract-reset') : null;
    if (!el) return;
    if (el.dataset.division) setDivision(el.dataset.division as Division);
    else if (el.dataset.month) selectTab(root, 'data-month', el.dataset.month, (m) => `month-${m}`);
    else if (el.dataset.order) setOrder(el.dataset.order as CareerState['tactic']);
    else if (el.dataset.step) step(el.dataset.step, Number(el.dataset.by));
    else if (el.id === 'contract-reset') { for (const r of RESULTS) counts[r.id] = 0; drawContract(); }
  });
  // Arrow keys move along a tab row, as in the climbs list on the homepage.
  root.addEventListener('keydown', (event) => {
    const tab = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[role="tab"]') : null;
    if (!tab || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    const tabs = [...(tab.parentElement?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])];
    const back = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    const next = tabs[(tabs.indexOf(tab) + (back ? -1 : 1) + tabs.length) % tabs.length];
    event.preventDefault();
    next.focus();
    next.click();
  });

  // Bunch pace: watts for the rider's weight.
  const kg = root.querySelector<HTMLInputElement>('#pace-kg');
  const drawPace = () => {
    const weight = Math.min(150, Math.max(40, Number(kg?.value) || 72));
    for (const input of root.querySelectorAll<HTMLInputElement>('[data-pace]')) {
      const id = input.dataset.pace ?? '';
      const wkg = Number(input.value);
      const label = root.querySelector(`[data-wkg="${id}"]`);
      const watts = root.querySelector(`[data-watts="${id}"]`);
      if (label) label.textContent = wkg.toFixed(1);
      if (watts) watts.textContent = `${fmtInt(Math.round(wkg * weight))} W`;
      input.style.setProperty('--fill', `${((wkg - 1) / (PACE_MAX - 1)) * 100}%`);
    }
  };
  root.addEventListener('input', (event) => {
    if (event.target instanceof HTMLInputElement && (event.target.dataset.pace || event.target === kg)) drawPace();
  });
  drawPace();

  // Team orders: where on the stage the teammates work.
  const setOrder = (order: CareerState['tactic']) => {
    for (const b of root.querySelectorAll<HTMLElement>('[data-order]')) b.setAttribute('aria-checked', String(b.dataset.order === order));
    const span = ORDER_SPAN[order];
    const x = (km: number) => (km / STAGE_KM) * 1000;
    const band = root.querySelector<SVGRectElement>('#order-band');
    if (band) band.style.transform = `translateX(${x(span.from)}px) scaleX(${(x(span.to) - x(span.from)) / 1000})`;
    const d = span.climb ? CLIMB_STAGE : FLAT_STAGE;
    root.querySelector('#order-line')?.setAttribute('d', d);
    root.querySelector('#order-ground')?.setAttribute('d', `${d} L1000 160 L0 160 Z`);
    const label = root.querySelector('#order-label');
    if (label) label.textContent = span.label;
  };

  // Contract: the sum offers look at, against the marks.
  const counts: Record<string, number> = Object.fromEntries(RESULTS.map((r) => [r.id, r.start]));
  const step = (id: string, by: number) => {
    counts[id] = Math.max(0, Math.min(30, (counts[id] ?? 0) + by));
    drawContract();
  };
  const drawContract = () => {
    let cyb = 0;
    let cont = 0;
    for (const r of RESULTS) {
      const out = root.querySelector(`[data-count-of="${r.id}"]`);
      if (out) out.textContent = String(counts[r.id]);
      if (r.book === 'cyb') cyb += r.points * counts[r.id];
      else cont += r.points * counts[r.id];
    }
    const total = offerPoints(cyb, cont);
    const set = (id: string, html: string) => { const el = root.querySelector(`#${id}`); if (el) el.innerHTML = html; };
    set('contract-total', fmtInt(total));
    set('contract-how', `${fmtInt(cyb)} CYB + ${Math.round(CONT_OFFER_WEIGHT * 100)} % of ${fmtInt(cont)} Continental`);
    set('contract-line', total >= WORLD_OFFER_SECOND
      ? 'Two World Tour teams want you.'
      : total >= WORLD_OFFER
        ? `A World Tour team wants you. <b>${fmtInt(WORLD_OFFER_SECOND - total)}</b> more and a second one joins in.`
        : total >= PRO_OFFER
          ? `Pro teams want you. <b>${fmtInt(WORLD_OFFER - total)}</b> more for the World Tour.`
          : `<b>${fmtInt(PRO_OFFER - total)}</b> more for a Pro offer.`);
    const fill = root.querySelector<HTMLElement>('#contract-fill');
    if (fill) fill.style.width = `${Math.min(100, (total / WORLD_OFFER_SECOND) * 100).toFixed(1)}%`;
    for (const m of root.querySelectorAll<HTMLElement>('.cr-mark')) m.classList.toggle('passed', total >= Number(m.querySelector('b')?.textContent?.replace(/\D/g, '')));
  };
  drawContract();
  setDivision('continental');
}
