// Preview only, not in the game: the game's own screens as a rider without Premium would see them.
// npx vite, then /docs/previews/locked/index.html. What is free comes from src/site/offer.ts.
import '../../../src/styles.css';
import '../../../src/ui/roadPanel.css';
import '../../../src/career/career.css';
import './locked.css';
import { analyticsHtml, ANALYTICS_PAGES, type AnalyticsPage, type AnalyticsState } from '../../../src/analytics/view';
import { ensureCareerRoads, raceById, RACES, stageRoute, stageWindow } from '../../../src/career/calendar';
import { careerHtml } from '../../../src/career/panel';
import { Career, stagePrimes } from '../../../src/career/season';
import { estimateLap, estimateTime } from '../../../src/game/estimates';
import '../../../src/ui/garage.css';
import { FIRST_PART, type GaragePart } from '../../../src/game/garageParts';
import { garageHtml, partOn, type BikePart } from '../../../src/game/garageView';
import { climbKindOf, ensureHillClimbRoads, hillClimbs, type ClimbKind, type HillClimb } from '../../../src/game/hillClimbs';
import { playerKitById, wearPlayerKit } from '../../../src/game/playerKits';
import { DIFFICULTY_LABEL, type RoadDetail } from '../../../src/game/roadDetail';
import { bindRoadPicker, roadPickerHtml, sortRows, type PickerView, type PickRow, type PickState, type RoadPicker } from '../../../src/game/roadPicker';
import { climbDifficulty, ensureTrack, realClimbRoute, realRoadClimbs, realRoadDifficulty, realRoadStats, trackReady } from '../../../src/routes/real/build';
import { REAL_CLIMB_MAP } from '../../../src/routes/real/data';
import { ensureLoop, isRealLoop, loopReady, loopsInRegion, loopStats, realLoopRoute, realRouteIds, routeStats } from '../../../src/routes/real/loops';
import { ROUTES } from '../../../src/routes/definitions';
import { listedRoutes, REAL_RIDE, REAL_ROUTES, RIDE_REGIONS, rideRegion } from '../../../src/routes/regions';
import { climbAscent, getRoute } from '../../../src/routes/route';
import { EXAMPLE_FTP, EXAMPLE_WEIGHT, exampleRider } from '../../../src/site/exampleRider';
import { FREE_ANALYTICS, FREE_BIKES, FREE_CAREER_MONTHS, FREE_CLIMBS, FREE_KITS, FREE_LOOPS, FREE_PLANS, FREE_RACES, FREE_ROUTES, money, PLAN_HIGHLIGHTS, PRICE } from '../../../src/site/offer';
import { PLANS, planById, planStats } from '../../../src/training/plans';
import { barsHtml, expandBlocks } from '../../../src/training/workout';
import { esc } from '../../../src/ui/dom';
import { drawClimbCard } from '../../../src/ui/profileChart';
import { formatDuration } from '../../../src/util/math';
import { brandSpec } from '../../../src/world/bikes';
import { DEFAULT_COLORS, type RiderColors } from '../../../src/world/riders';

const LOCK = '<svg class="lk" viewBox="0 0 24 24" role="img" aria-label="Premium"><path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5 9.5 18 20 6.5"/></svg>';
const has = (list: readonly string[], id: string) => list.includes(id);

const SCREENS = [
  ['free', 'Free ride'], ['climbs', 'Real climbs'], ['loops', 'Loops'], ['race', 'Hill climb'], ['plans', 'Training'],
  ['calendar', 'Career'], ['march', 'End of March'], ['analytics', 'Analytics'], ['garage', 'Bike and kit'],
] as const;
type Shown = (typeof SCREENS)[number][0] | 'roads' | 'plan';

let premium = false;
let screen: Shown = 'free';
let category: string = REAL_RIDE.id;
let planId = '';
let picker: RoadPicker | null = null;
let drawn = 0;
const picks: Record<string, PickState> = {};
const chosen: Record<string, string> = {};
const reversed = new Set<string>();

const app = document.getElementById('app')!;
app.innerHTML = `<div class="pv-back"></div><div class="pv-bar"><nav aria-label="Preview screens">${SCREENS.map(([id, name]) => `<button type="button" data-pv="${id}">${name}</button>`).join('')}</nav>
  <select aria-label="Preview screen">${SCREENS.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select>
  <div class="bill" role="group" aria-label="See it as"><button type="button" data-as="free">Free rider</button><button type="button" data-as="premium">Premium rider</button></div></div>
  <main id="panel"></main><div id="overlay"></div>`;
const panel = document.getElementById('panel')!;
const overlay = document.getElementById('overlay')!;
const back = app.querySelector<HTMLElement>('.pv-back')!;

const head = (title: string, text = '') => `<div class="panel-head"><h2>${title}</h2>${text ? `<p class="muted">${text}</p>` : ''}</div>`;

function toast(text: string): void {
  document.querySelector('.pv-toast')?.remove();
  const el = document.createElement('div');
  el.className = 'pv-toast';
  el.setAttribute('role', 'status');
  el.textContent = text;
  document.body.append(el);
  setTimeout(() => el.remove(), 3200);
}

// ---- The Premium window

function closeOverlay(): void {
  overlay.innerHTML = '';
}

/** `other` is something free to do instead, so the window is never a dead end. */
function offer(title: string, text: string, other?: { label: string; go: () => void }): void {
  let yearly = false;
  const paint = () => {
    const price = yearly ? PRICE.launchYearly : PRICE.launchMonthly;
    const per = yearly ? 'year' : 'month';
    overlay.innerHTML = `<div class="modal glass premium" role="dialog" aria-modal="true" aria-labelledby="pr-title">
      <p class="kick">Premium</p><h2 id="pr-title">${esc(title)}</h2><p>${esc(text)}</p>
      <ul>${PLAN_HIGHLIGHTS.premium.map((line) => `<li>${TICK}${esc(line)}</li>`).join('')}</ul>
      <div class="premium-price"><b>${money(price)} <small>/ ${per}</small></b><div class="bill" role="group" aria-label="Pay"><button type="button" data-bill="m" aria-pressed="${!yearly}">Monthly</button><button type="button" data-bill="y" aria-pressed="${yearly}">Yearly</button></div></div>
      <p class="fine">Nothing to pay for ${PRICE.trialDays} days, then ${money(price)} a ${per} until you cancel. Launch price: it stays yours for as long as you stay subscribed.</p>
      <div class="lock-acts"><button class="btn primary" type="button" data-try>Try free for ${PRICE.trialDays} days</button>${other ? `<button class="btn" type="button" data-other>${esc(other.label)}</button>` : ''}<button class="btn" type="button" data-close>Not now</button></div>
    </div>`;
    overlay.querySelectorAll<HTMLElement>('[data-bill]').forEach((b) => b.addEventListener('click', () => { yearly = b.dataset.bill === 'y'; paint(); }));
    overlay.querySelector('[data-close]')!.addEventListener('click', closeOverlay);
    overlay.querySelector('[data-try]')!.addEventListener('click', () => { closeOverlay(); toast('In the game this opens the payment page.'); });
    overlay.querySelector('[data-other]')?.addEventListener('click', () => { closeOverlay(); other!.go(); });
    overlay.querySelector<HTMLElement>('[data-try]')!.focus({ preventScroll: true });
  };
  paint();
}
overlay.addEventListener('click', (e) => { if (e.target === overlay) closeOverlay(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeOverlay(); });

const lockFoot = (title: string, text: string, other = '') => `<div class="lock-foot"><p><b>${LOCK}${esc(title)}</b><span>${esc(text)}</span></p><div class="lock-acts">${other ? `<button class="btn" type="button" data-instead>${esc(other)}</button>` : ''}<button class="btn primary big" type="button" data-unlock>Unlock with Premium</button></div></div>`;

// ---- Roads

type Road = PickRow & { description: string };
const short = (full: string) => full.replace(/\s*\(.*\)$/, '');

function roadsIn(id: string): Road[] {
  if (id === REAL_RIDE.id) {
    return realRoadClimbs().map((c) => {
      const stats = realRoadStats(c.id);
      return { id: c.id, name: short(c.name), description: c.description, difficulty: realRoadDifficulty(c), lengthM: stats?.climbLength ?? 0, gainM: stats?.climbAscent ?? 0, country: c.country, region: c.region };
    });
  }
  const loop = (key: string): Road => {
    const place = routeStats(key);
    const s = loopStats(key) ?? place!;
    return { id: key, name: s.name, description: s.description, difficulty: s.difficulty, lengthM: s.length, gainM: s.ascent, country: place?.country, region: place?.region };
  };
  if (id === REAL_ROUTES.id) return realRouteIds().map(loop);
  const region = rideRegion(id)!;
  const listed = new Set(listedRoutes(region));
  const made = ROUTES.filter((def) => listed.has(def.id)).map((def) => {
    const r = getRoute(def);
    return { id: def.id, name: def.name, description: def.description, difficulty: def.difficulty, lengthM: r.length, gainM: r.totalAscent };
  });
  return [...made, ...loopsInRegion(region).map(loop)];
}

const freeRoad = (id: string) => premium || has([...FREE_CLIMBS, ...FREE_ROUTES, ...FREE_LOOPS], id);

function worlds(): string {
  const card = (id: string, name: string, image: string, noun: string, real = false) => {
    const rows = roadsIn(id);
    const open = rows.filter((r) => freeRoad(r.id));
    const count = `${rows.length} ${noun}s`;
    const note = premium ? count : open.length ? `${count}, <span class="region-free">${open.length} free</span>` : `${LOCK} ${count}`;
    return `<button class="region-card ${real ? 'region-real' : ''}" type="button" data-region="${id}"><img src="${image}" alt="" /><span class="region-copy"><b>${esc(name)}</b><small>${note}</small></span></button>`;
  };
  return `${head('Free Ride', 'Choose a landscape, or the real climbs.')}<div class="panel-body"><div class="region-grid free-worlds">
    ${card(REAL_RIDE.id, REAL_RIDE.name, REAL_RIDE.image, 'climb', true)}${card(REAL_ROUTES.id, REAL_ROUTES.name, REAL_ROUTES.image, 'route', true)}
    ${RIDE_REGIONS.map((r) => card(r.id, r.name, r.image ?? `/route-previews/${r.cover}.jpg`, 'loop')).join('')}</div></div>`;
}

/** Marks the locked rows and puts the free ones on top. The game's picker draws the list again on every search and sort. */
function lockRows(list: HTMLElement, isFree: (id: string) => boolean): void {
  if (premium) return;
  const watch = new MutationObserver(() => mark());
  const mark = () => {
    watch.disconnect();
    const rows = [...list.querySelectorAll<HTMLElement>('[data-road]')];
    for (const row of rows) {
      if (isFree(row.dataset.road!) || row.classList.contains('locked')) continue;
      row.classList.add('locked');
      row.querySelector('.pick-name b')!.insertAdjacentHTML('afterbegin', LOCK);
    }
    if (rows.length && !list.querySelector('.pick-group')) {
      const open = rows.filter((row) => isFree(row.dataset.road!));
      const shut = rows.filter((row) => !isFree(row.dataset.road!));
      const title = (text: string, n: number) => {
        const p = document.createElement('p');
        p.className = 'pick-group';
        p.innerHTML = `${text} <span>${n}</span>`;
        return p;
      };
      list.replaceChildren(...(open.length ? [title('Free', open.length), ...open] : []), ...(shut.length ? [title('Premium', shut.length), ...shut] : []));
    }
    watch.observe(list, { childList: true });
  };
  mark();
}

function wirePicker(view: PickerView, isFree: (id: string) => boolean, detail: (id: string) => RoadDetail | null, load: (id: string) => Promise<unknown>, foot: (id: string) => void): void {
  lockRows(panel.querySelector('.pick-list')!, isFree);
  picker = bindRoadPicker(panel.querySelector('.road-picker')!, view, {
    detail,
    load: async (id) => { await load(id); },
    onSelect: (id) => { chosen[screen + category] = id; foot(id); },
    onReverse: (id, on) => {
      if (on && !premium) {
        picker?.redraw();
        offer('Both directions are in Premium', 'Riding a loop the other way round turns every descent into a climb.');
        return;
      }
      if (on) reversed.add(id); else reversed.delete(id);
      picker?.redraw();
    },
  });
  foot(view.selected);
}

function roads(): void {
  const rows = roadsIn(category);
  const noun: [string, string] = category === REAL_RIDE.id ? ['climb', 'climbs'] : category === REAL_ROUTES.id ? ['route', 'routes'] : ['loop', 'loops'];
  const name = category === REAL_RIDE.id ? REAL_RIDE.name : category === REAL_ROUTES.id ? REAL_ROUTES.name : rideRegion(category)!.name;
  const line = category === REAL_RIDE.id ? REAL_RIDE.line : category === REAL_ROUTES.id ? '' : rideRegion(category)!.line;
  const state = (picks[category] ??= { sort: 'distance', desc: false, query: '' });
  const open = rows.find((r) => freeRoad(r.id));
  const selected = chosen[screen + category] ?? open?.id ?? rows[0].id;
  const view: PickerView = { rows, sorts: ['distance', 'elevation', 'type'], state, selected, noun };
  panel.innerHTML = `${head(esc(name), line)}<div class="panel-body pick-body">${roadPickerHtml(view)}</div><div class="panel-foot stack free-foot"></div>`;
  const foot = (id: string) => {
    const row = rows.find((r) => r.id === id)!;
    const el = panel.querySelector('.panel-foot')!;
    if (freeRoad(id)) {
      el.innerHTML = '<button class="btn big" id="start-free">Start ride</button>';
      el.querySelector('button')!.addEventListener('click', () => toast('In the game this starts the ride.'));
      return;
    }
    const instead = open ? { label: `Ride ${open.name} free`, go: () => { chosen[screen + category] = open.id; render(); } } : undefined;
    el.innerHTML = lockFoot(`${row.name} is in Premium`, `Every ${noun[0]} opens with it. The first ${PRICE.trialDays} days are free.`, instead?.label);
    el.querySelector('[data-instead]')?.addEventListener('click', instead?.go ?? (() => {}));
    el.querySelector('[data-unlock]')!.addEventListener('click', () => offer(`Ride ${row.name}`, 'This road opens with Premium, together with every other one in the game.', instead));
  };
  const real = category === REAL_RIDE.id;
  const ready = (id: string) => trackReady(id) && loopReady(id);
  wirePicker(view, freeRoad, (id) => {
    const row = rows.find((r) => r.id === id);
    if (!row) return null;
    const c = REAL_CLIMB_MAP.get(id);
    const def = isRealLoop(id) ? (ready(id) ? realLoopRoute(id) : null) : c ? (ready(id) ? realClimbRoute(c) : null) : ROUTES.find((d) => d.id === id)!;
    const route = def ? getRoute(def) : null;
    const climb = real ? route?.climbs[0] : undefined;
    const seconds = route ? (climb ? estimateTime(route, climb.start, climb.end, 230, 72, 0.72, null) : estimateLap(route, 230, 72, 0.72, reversed.has(id), null)) : 0;
    return {
      id, name: row.name, where: [[row.region, row.country].filter(Boolean).join(', ') || name, DIFFICULTY_LABEL[row.difficulty]].join(' · '), line: row.description,
      lengthM: row.lengthM, gainM: row.gainM, route, kind: real ? 'climb' : 'lap', climb, best: () => undefined, reverse: reversed.has(id), hairpins: c?.hairpins,
      picture: real ? undefined : `/route-previews/${id}.jpg`, estimate: { label: climb || real ? 'Est. climb' : 'Est. lap', time: route ? formatDuration(seconds) : '' },
      controls: real ? undefined : `<label class="rd-reverse"><input type="checkbox" data-reverse ${reversed.has(id) ? 'checked' : ''} /> Ride in reverse${premium ? '' : ` ${LOCK}`}</label>`,
      note: 'Time estimated at 72% of your FTP (166 W).',
    };
  }, (id) => (isRealLoop(id) ? ensureLoop(id) : ensureTrack(id)), foot);
}

// ---- Hill climb race

let kind: ClimbKind = 'real';
const freeRace = (id: string) => premium || has(FREE_RACES, id);

async function race(turn: number): Promise<void> {
  panel.innerHTML = `${head('Hill-Climb Race')}<div class="panel-body"><p class="muted">Loading the roads…</p></div>`;
  await ensureHillClimbRoads();
  if (turn !== drawn) return;
  const all = hillClimbs();
  const rowOf = ({ route, climb }: HillClimb): PickRow => {
    const c = REAL_CLIMB_MAP.get(route.def.id);
    const place = c ?? routeStats(route.def.id);
    return { id: climb.id, name: short(climb.name), lengthM: climb.length, gainM: climbAscent(route, climb), grade: climb.avgGrade, difficulty: c ? realRoadDifficulty(c) : climbDifficulty(climb.gain), country: place?.country, region: place?.region, loop: c ? undefined : route.def.name };
  };
  const of = (k: ClimbKind) => all.filter((item) => climbKindOf(item.route) === k);
  const rows = of(kind).map(rowOf);
  const state = (picks.race ??= { sort: 'distance', desc: true, query: '' });
  const free = sortRows(rows.filter((r) => freeRace(r.id)), 'distance', true)[0];
  const at = chosen[screen + category];
  const selected = rows.some((r) => r.id === at) ? at : free.id;
  const kinds = ([['real', 'Real climbs'], ['ours', 'CycleBuddy climbs']] as const).map(([k, label]) => `<button type="button"${k === kind ? ' class="active"' : ''} aria-pressed="${k === kind}" data-kind="${k}">${label}<span>${of(k).length}</span></button>`).join('');
  const view: PickerView = { rows, sorts: ['distance', 'elevation', 'grade', 'type'], state, selected, noun: ['climb', 'climbs'], above: `<div class="climb-kinds" role="group" aria-label="Which climbs">${kinds}</div>` };
  panel.innerHTML = `${head('Hill-Climb Race', 'Mass start at the bottom, finish at the summit.')}<div class="panel-body pick-body">${roadPickerHtml(view)}</div><div class="panel-foot race-foot"></div>`;
  panel.querySelectorAll<HTMLElement>('[data-kind]').forEach((b) => b.addEventListener('click', () => { kind = b.dataset.kind as ClimbKind; render(); }));
  wirePicker(view, freeRace, (id) => {
    const item = all.find((x) => x.climb.id === id);
    if (!item) return null;
    const { route, climb } = item;
    const row = rowOf(item);
    const c = REAL_CLIMB_MAP.get(route.def.id);
    return {
      id, kind: 'climb', best: () => undefined, name: row.name, where: [row.loop ? `On ${row.loop}` : [row.region, row.country].filter(Boolean).join(', '), DIFFICULTY_LABEL[row.difficulty]].join(' · '),
      line: c ? c.description : climb.inspiredBy.replace(/\.?$/, '.'), lengthM: climb.length, gainM: row.gainM, route, climb, hairpins: c?.hairpins,
      estimate: { label: 'Your est.', time: formatDuration(estimateTime(route, climb.start, climb.end, 230, 72, 1, null)) }, note: 'Time estimated at your FTP (230 W).',
    };
  }, async () => {}, (id) => {
    const el = panel.querySelector('.panel-foot')!;
    if (freeRace(id)) {
      el.innerHTML = '<button class="btn primary big" type="button" style="margin-left:auto">Start race</button>';
      el.querySelector('button')!.addEventListener('click', () => toast('In the game this starts the race.'));
      return;
    }
    const row = rows.find((r) => r.id === id)!;
    const instead = { label: `Race ${free.name} free`, go: () => { chosen[screen + category] = free.id; render(); } };
    el.innerHTML = lockFoot(`Racing ${row.name} is in Premium`, 'You can race four climbs for free. Premium opens all of them.', instead.label);
    el.querySelector('[data-instead]')!.addEventListener('click', instead.go);
    el.querySelector('[data-unlock]')!.addEventListener('click', () => offer(`Race up ${row.name}`, 'Premium opens every Hill climb race, from both sides of the mountain.', instead));
  });
}

// ---- Training

const freePlan = (id: string) => premium || has(FREE_PLANS, id);

function plans(): void {
  const card = (plan: (typeof PLANS)[number]) => {
    const s = planStats(plan);
    return `<button class="route-card plan-card ${freePlan(plan.id) ? '' : 'locked'}" data-plan="${plan.id}"><div class="route-card-head"><b>${esc(plan.name)}</b>${freePlan(plan.id) ? `<span class="badge ${plan.level === 'Beginner' ? 'flat' : plan.level === 'Advanced' ? 'mountain' : 'hilly'}">${plan.level}</span>` : `<span class="lock-tag">${LOCK}Premium</span>`}</div>
      <p>${esc(plan.who)}</p><div class="stats"><span><small>Length</small>${s.weeks} weeks</span><span><small>Hours</small>${esc(s.hoursLabel.replace(/^About /, '').replace(' a week', ''))}</span><span><small>Workouts</small>0/${s.workouts}</span></div></button>`;
  };
  const open = PLANS.filter((p) => freePlan(p.id));
  const shut = PLANS.filter((p) => !freePlan(p.id));
  panel.innerHTML = `${head('Training Plans', 'The FTP test measures the number the plans use. Every interval after that is a percent of it.')}<div class="panel-body">
    ${shut.length ? `<h3 class="plan-split" style="margin-top:0;border-top:0;padding-top:0">Free <small>${open.length} plans, and the FTP test</small></h3>` : ''}<button class="route-card plan-card ftp-test-card" type="button" data-ftp><div class="route-card-head"><b>FTP Test</b><span class="badge hilly">20 min</span></div><p>Ride as hard as you can hold for 20 minutes. Your FTP becomes 95% of that average, and every test is saved so you can compare them.</p></button><div class="route-grid" style="margin-top:14px">${open.map(card).join('')}</div>
    ${shut.length ? `<h3 class="plan-split">Premium <small>${shut.length} more plans. Open any of them to read every week.</small></h3><div class="route-grid">${shut.map(card).join('')}</div>` : ''}</div>`;
  panel.querySelector('[data-ftp]')!.addEventListener('click', () => toast('The FTP test stays as it is, free for everyone.'));
  panel.querySelectorAll<HTMLElement>('[data-plan]').forEach((b) => b.addEventListener('click', () => { planId = b.dataset.plan!; go('plan'); }));
}

function plan(): void {
  const p = planById(planId)!;
  const s = planStats(p);
  panel.innerHTML = `${head(esc(p.name), `${p.level} · ${s.weeks} weeks · ${esc(s.hoursLabel)} · FTP 230 W`)}<div class="panel-body"><p>${esc(p.goal)}</p>
    ${p.weeks.map((w) => `<section class="week-block"><div class="week-head"><h3>${esc(w.title)}</h3></div><p class="muted">${esc(w.note)}</p>${w.workouts.map((o) => `<div class="workout-row"><div class="route-card-head"><b>${esc(o.name)}</b><span class="badge hilly">${esc(o.focus)}</span></div><p>${esc(o.blurb)}</p>${barsHtml(expandBlocks(o.blocks))}</div>`).join('')}</section>`).join('')}</div>
    <div class="panel-foot stack">${freePlan(p.id) ? '<button class="btn primary big" type="button" data-start>Continue to route selection</button>' : lockFoot(`${p.name} is in Premium`, `Read every week here. Riding it opens with Premium.`, 'See the free plans')}</div>`;
  panel.querySelector('[data-start]')?.addEventListener('click', () => toast('In the game this goes on to the road.'));
  panel.querySelector('[data-instead]')?.addEventListener('click', () => go('plans'));
  panel.querySelector('[data-unlock]')?.addEventListener('click', () => offer(`Start ${p.name}`, `${s.weeks} weeks, set from your own FTP. Premium opens every training plan.`, { label: 'See the free plans', go: () => go('plans') }));
}

// ---- Career

let career: Career | null = null;

/** A season ridden to the end of March: the player wins or places in the one-day races, the rest is simulated. */
async function season(): Promise<Career> {
  if (career) return career;
  await ensureCareerRoads();
  const c = new Career();
  c.create('lottosun', 'SLO', 3.4, 3.8, 4.3);
  const row = (riderId: string, name: string, time: number, isPlayer = false) => ({ riderId, name, teamId: 'lottosun', country: 'SLO', age: 24, time, sprint: 0, kom: 0, isPlayer });
  const places = [1, 6, 3, 9, 4, 2];
  for (let n = 0; ; ) {
    const next = c.nextEntered();
    if (!next || next.month > FREE_CAREER_MONTHS) break;
    if (next.stages.length > 1) { c.skipNext(); continue; }
    const place = places[n++ % places.length];
    c.state!.active = { raceId: next.id, stageIndex: 0, gc: [], sprint: [], kom: [], stageWinners: [] };
    c.commit([...Array.from({ length: 12 }, (_, i) => i + 1 === place ? row('player', 'You', 9000 + i * 4, true) : row(`x${i}`, `Rider ${i + 1}`, 9000 + i * 4))]);
  }
  c.tab = 'calendar';
  career = c;
  return c;
}

const careerOffer = () => offer('Your season continues in April', 'Ride the rest of this season and every season after it. Your team, points and results stay as they are.', { label: 'Back to your season', go: () => {} });

async function calendar(turn: number): Promise<void> {
  panel.innerHTML = '<div class="panel-body"><p class="muted">Loading the stage roads…</p></div>';
  const c = await season();
  if (turn !== drawn) return;
  c.tab = 'calendar';
  c.calendarMonth ??= premium ? null : FREE_CAREER_MONTHS;
  panel.innerHTML = careerHtml(c, 'You');
  if (!premium) {
    panel.querySelectorAll<HTMLElement>('.cw-mrow').forEach((line) => {
      const button = line.querySelector<HTMLElement>('button[data-month]')!;
      if (Number(button.dataset.month) <= FREE_CAREER_MONTHS) return;
      line.classList.add('locked');
      button.insertAdjacentHTML('beforeend', LOCK);
    });
    if ((c.calendarMonth ?? 0) > FREE_CAREER_MONTHS) {
      panel.querySelectorAll('.cw-races input[type=checkbox]').forEach((box) => { box.outerHTML = LOCK; });
      panel.querySelector('.cw-races')!.insertAdjacentHTML('beforebegin', `<div class="cw-lockline"><span>${LOCK}January to March of your first season are free. You can look at every race here, and ride them with Premium.</span><button class="btn primary" type="button" data-unlock>Unlock with Premium</button></div>`);
      // An open race shows everything: favourites, stages, profiles. Only what rides it is Premium.
      const own = panel.querySelector('.cw-choice');
      const open = RACES.find((r) => r.id === c.browseRace);
      const line = open ? `<div class="cw-lockline"><span>${LOCK}Riding ${esc(open.name)} is in Premium.</span><button class="btn primary" type="button" data-unlock>Unlock with Premium</button></div>` : '';
      if (own) {
        // A Pro race asks who rides it, the rider or the second squad: that choice waits too.
        if (own.nextElementSibling && !own.nextElementSibling.matches('.cw-cols')) own.nextElementSibling.remove();
        own.outerHTML = line;
      } else panel.querySelector('.stage-detail')?.closest('section')?.insertAdjacentHTML('beforebegin', line);
      panel.querySelectorAll('[data-unlock]').forEach((b) => b.addEventListener('click', careerOffer));
    }
  }
  requestAnimationFrame(() => panel.querySelectorAll<HTMLCanvasElement>('canvas.stage-profile').forEach((canvas) => {
    const [id, index] = (canvas.dataset.stage ?? '').split(':');
    const raceOf = raceById(id);
    const stage = raceOf?.stages[Number(index)];
    if (!raceOf || !stage) return;
    const span = stageWindow(stage);
    drawClimbCard(canvas, stageRoute(span.routeId), span.start, span.end, stagePrimes(stage, raceOf.stages.length === 1), 0, span.reverse);
  }));
  panel.querySelectorAll<HTMLElement>('[data-career]').forEach((el) => el.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (el.dataset.career === 'month') { c.calendarMonth = Number(el.dataset.month); c.browseRace = null; render(true); return; }
    if (el.dataset.career === 'race') {
      const id = el.dataset.race!;
      const from = el.dataset.from;
      c.browseRace = c.browseRace === id && from !== 'year' ? null : id;
      if (from === 'year') c.calendarMonth = raceById(id)!.month;
      render(true);
      if (from) requestAnimationFrame(() => requestAnimationFrame(() => panel.querySelector(`.cw-race[data-race="${id}"]`)?.scrollIntoView({ block: from === 'end' ? 'center' : 'start' })));
      return;
    }
    toast('This part is not in the preview.');
  }));
}

async function march(turn: number): Promise<void> {
  panel.innerHTML = '<div class="panel-body"><p class="muted">Loading the stage roads…</p></div>';
  const c = await season();
  if (turn !== drawn) return;
  const s = c.state!;
  const next = RACES.filter((r) => r.month === FREE_CAREER_MONTHS + 1 && r.level !== 'pro').slice(0, 5);
  const MONTH = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const mine = s.races.filter((r) => r.year === s.year).flatMap((r) => { const i = (r.time ?? []).findIndex((x) => x.riderId === 'player'); return i < 0 ? [] : [{ id: r.raceId, place: i + 1 }]; });
  const th = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
  panel.innerHTML = `<div class="season-stop"><div><p class="kick">31 March ${s.year}, the free part ends here</p><h2>Your season continues in April</h2>
    <p>${esc(next[0].name)} is next. With Premium you ride it, the rest of the season and every season after.</p>
    <div class="lock-acts"><button class="btn primary big" type="button" data-unlock>Try free for ${PRICE.trialDays} days</button><button class="btn" type="button" data-look>See the calendar</button></div>
    <p class="muted">Your season is saved. If you wait, it stays exactly here until you come back.</p></div>
    <div><div class="season-figs"><p><b>${mine.length}</b><span>races ridden</span></p><p><b>${mine.filter((r) => r.place === 1).length}</b><span>wins</span></p><p><b>${mine.filter((r) => r.place <= 3).length}</b><span>podiums</span></p><p><b>${Math.round(s.cyb.player ?? 0)}</b><span>points</span></p></div>
    <h3>Your best so far</h3><table>${[...mine].sort((a, b) => a.place - b.place).slice(0, 3).map((r) => `<tr><td>${esc(RACES.find((x) => x.id === r.id)!.name)}</td><td>${th(r.place)}</td></tr>`).join('')}</table>
    <h3 style="margin-top:26px">Waiting in ${MONTH[next[0].month]}</h3><table>${next.slice(0, 4).map((r) => `<tr><td>${esc(r.name)}</td><td>${r.day} ${MONTH[r.month]}</td></tr>`).join('')}</table></div></div>`;
  panel.querySelector('[data-unlock]')!.addEventListener('click', careerOffer);
  panel.querySelector('[data-look]')!.addEventListener('click', () => { c.calendarMonth = FREE_CAREER_MONTHS + 1; go('calendar'); });
}

// ---- Analytics

const now = new Date();
const an: AnalyticsState = { page: 'dashboard', sortKey: 'date', sortDesc: true, kind: 'all', year: now.getFullYear(), month: now.getMonth(), day: null, segmentId: 'all', routeId: '', range: '3m', volume: 'time', now };
let rider: ReturnType<typeof exampleRider> | null = null;
const AN_LOCK: Partial<Record<AnalyticsPage, [string, string]>> = {
  dashboard: ['See how fresh you are today', 'Form, fitness and fatigue at a glance, and this week against the last. Your rides so far are already counted.'],
  fitness: ['See if the training is working', 'Your fitness, fatigue and form from six weeks to all time. Your rides so far are already counted.'],
  power: ['See where you got stronger', 'Your best power from one second to two hours, and your time in every zone. Your rides so far are already counted.'],
};

function analytics(): void {
  rider ??= exampleRider(now);
  const open = premium || has(FREE_ANALYTICS, an.page);
  panel.innerHTML = `${head('Analytics', 'Free rides, training, hill climbs and career stages saved on your account.')}<div class="panel-body analytics-body">${analyticsHtml(rider.rides, rider.efforts, an, { ftp: EXAMPLE_FTP, weightKg: EXAMPLE_WEIGHT, samples: new Map(), power: rider.power, profiles: rider.profiles })}</div>`;
  if (!premium) panel.querySelectorAll<HTMLElement>('[data-analytics]').forEach((b) => { if (!has(FREE_ANALYTICS, b.dataset.analytics!)) b.insertAdjacentHTML('beforeend', LOCK); });
  if (!open) {
    const main = panel.querySelector<HTMLElement>('.analytics-main')!;
    main.inert = true;
    const box = document.createElement('div');
    box.className = 'an-lock';
    main.replaceWith(box);
    const [title, text] = AN_LOCK[an.page]!;
    box.innerHTML = `<div class="an-lock-msg"><span class="lock-tag">${LOCK}Premium</span><h3>${title}</h3><p>${text}</p><div class="lock-acts"><button class="btn primary big" type="button" data-unlock>Unlock with Premium</button><button class="btn" type="button" data-rides>Your rides</button></div></div>`;
    box.append(main);
    box.querySelector('[data-unlock]')!.addEventListener('click', () => offer(title, text, { label: 'Your rides', go: () => { an.page = 'rides'; render(); } }));
    box.querySelector('[data-rides]')!.addEventListener('click', () => { an.page = 'rides'; render(); });
  }
  panel.querySelectorAll<HTMLElement>('[data-analytics]').forEach((b) => b.addEventListener('click', () => {
    if (!ANALYTICS_PAGES.includes(b.dataset.analytics as AnalyticsPage)) return;
    an.page = b.dataset.analytics as AnalyticsPage;
    render();
  }));
}

// ---- Bike and kit

/** This rider still has a Premium frame from before: they keep it until they change it. */
let saved: RiderColors = { ...wearPlayerKit({ ...DEFAULT_COLORS }, 'aero'), bike: 'falcora', wheelBrand: 'montvar' };
let look: RiderColors = saved;
let part: GaragePart = FIRST_PART;

const kitFree = (id: string) => premium || has(FREE_KITS, id);
const bikeFree = (id: string) => premium || has(FREE_BIKES, id);

function garage(): void {
  const body = panel.querySelector('.panel-body');
  const top = body?.scrollTop ?? 0;
  panel.innerHTML = `${garageHtml(look, part)}`;
  panel.querySelector('.panel-body')!.scrollTop = top;
  if (!premium) {
    panel.querySelectorAll<HTMLElement>('[data-jersey]').forEach((b) => { if (!kitFree(b.dataset.jersey!)) { b.classList.add('locked'); b.insertAdjacentHTML('beforeend', LOCK); } });
    panel.querySelectorAll<HTMLElement>('[data-part]').forEach((b) => {
      const owned = b.dataset.id === partOn(saved, b.dataset.part as BikePart);
      if (bikeFree(b.dataset.id!) || owned) return;
      b.classList.add('locked');
      b.querySelector('em')!.innerHTML = LOCK;
    });
  }
  // What is on the bike now that needs Premium, and is not what the rider already had.
  const locked: string[] = [];
  if (!kitFree(look.kit!) && look.kit !== saved.kit) locked.push(`the ${playerKitById(look.kit)!.name} jersey`);
  for (const p of ['frame', 'wheels'] as const) if (!bikeFree(partOn(look, p)) && partOn(look, p) !== partOn(saved, p)) locked.push(`the ${brandSpec(partOn(look, p)).name} ${p}`);
  const leaving = (['frame', 'wheels'] as const).filter((p) => !bikeFree(partOn(saved, p)) && partOn(look, p) !== partOn(saved, p));
  const keep = !premium && (['frame', 'wheels'] as const).filter((p) => !bikeFree(partOn(saved, p)) && partOn(look, p) === partOn(saved, p));
  const foot = panel.querySelector('.panel-foot')!;
  if (locked.length) {
    const list = locked.join(' and ');
    foot.innerHTML = `<p style="margin:0">You are trying on ${esc(list)}. Premium lets you ride with ${locked.length > 1 ? 'them' : 'it'}.</p><div class="part-actions"><button class="btn" type="button" data-undo>Take off</button><button class="btn primary" type="button" data-unlock>Unlock with Premium</button></div>`;
    foot.querySelector('[data-undo]')!.addEventListener('click', () => { look = saved; garage(); });
    foot.querySelector('[data-unlock]')!.addEventListener('click', () => offer('Ride in the look you picked', 'Premium opens every jersey, frame and wheelset.', { label: 'Keep my look', go: () => { look = saved; garage(); } }));
  } else if (keep && keep.length) {
    foot.insertAdjacentHTML('afterbegin', `<p style="margin:0">Your ${esc(brandSpec(partOn(saved, keep[0])).name)} ${keep.length > 1 ? 'frame and wheels are' : `${keep[0]} is`} from Premium. ${keep.length > 1 ? 'They stay' : 'It stays'} yours until you change ${keep.length > 1 ? 'them' : 'it'}.</p>`);
  }
  panel.querySelectorAll<HTMLElement>('[data-jersey]').forEach((b) => b.addEventListener('click', () => { look = { ...wearPlayerKit(look, b.dataset.jersey!) }; garage(); }));
  panel.querySelectorAll<HTMLElement>('[data-open]').forEach((b) => b.addEventListener('click', () => { part = b.dataset.open as GaragePart; garage(); }));
  panel.querySelectorAll<HTMLElement>('[data-part]').forEach((b) => b.addEventListener('click', () => {
    part = b.dataset.part as BikePart;
    const id = b.dataset.id as RiderColors['bike'];
    look = part === 'frame' ? { ...look, wheelBrand: look.wheelBrand ?? look.bike, bike: id } : { ...look, wheelBrand: id };
    garage();
  }));
  panel.querySelector('#save-garage')?.addEventListener('click', () => {
    const save = () => { saved = look; closeOverlay(); garage(); toast('Look saved.'); };
    if (premium || !leaving.length) return save();
    const what = leaving.map((p) => `${brandSpec(partOn(saved, p)).name} ${p}`).join(' and ');
    overlay.innerHTML = `<div class="modal glass premium" role="alertdialog" aria-modal="true" aria-labelledby="lv"><h2 id="lv">Leave your ${esc(what)}?</h2><p>It is from Premium. Once you change it, you can only pick it again with Premium.</p><div class="lock-acts" style="margin-top:22px"><button class="btn primary" type="button" data-keep>Keep it</button><button class="btn" type="button" data-leave>Change anyway</button></div></div>`;
    overlay.querySelector('[data-keep]')!.addEventListener('click', () => { look = saved; closeOverlay(); garage(); });
    overlay.querySelector('[data-leave]')!.addEventListener('click', save);
  });
}

// ---- The frame

function go(to: Shown): void {
  screen = to;
  history.replaceState(null, '', `#${to}`);
  render();
}

function render(keepScroll = false): void {
  drawn += 1;
  picker?.stop();
  picker = null;
  closeOverlay();
  const top = keepScroll ? panel.scrollTop : 0;
  const tab = screen === 'plan' ? 'plans' : screen === 'roads' ? 'free' : screen;
  app.querySelectorAll<HTMLElement>('[data-pv]').forEach((b) => (b.dataset.pv === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  app.querySelector('select')!.value = tab;
  app.querySelectorAll<HTMLElement>('[data-as]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.as === 'premium') === premium)));
  back.style.backgroundImage = `url(/route-previews/${screen === 'garage' ? 'lake-annecy' : 'green-hills'}.jpg)`;
  app.querySelector('.pv-ride')?.remove();
  const cls: Record<Shown, string> = { free: 'free', climbs: 'free', loops: 'free', roads: 'free', race: 'race', plans: 'plans', plan: 'plan', calendar: 'career', march: 'career', analytics: 'history', garage: 'garage' };
  panel.className = `screen-${cls[screen]} glass`;
  if (screen === 'free') {
    panel.innerHTML = worlds();
    panel.querySelectorAll<HTMLElement>('[data-region]').forEach((b) => b.addEventListener('click', () => { category = b.dataset.region!; go('roads'); }));
  } else if (screen === 'climbs') { category = REAL_RIDE.id; roads(); }
  else if (screen === 'loops') { category = 'green'; roads(); }
  else if (screen === 'roads') roads();
  else if (screen === 'race') void race(drawn);
  else if (screen === 'plans') plans();
  else if (screen === 'plan') plan();
  else if (screen === 'calendar') void calendar(drawn).then(() => { panel.scrollTop = top; });
  else if (screen === 'march') void march(drawn);
  else if (screen === 'analytics') analytics();
  else {
    panel.innerHTML = '';
    garage();
    back.insertAdjacentHTML('afterend', '<p class="pv-ride">In the game your rider stands here in the look you picked, locked or not.</p>');
  }
}

app.querySelectorAll<HTMLElement>('[data-pv]').forEach((b) => b.addEventListener('click', () => go(b.dataset.pv as Shown)));
app.querySelector('select')!.addEventListener('change', (e) => go((e.target as HTMLSelectElement).value as Shown));
app.querySelectorAll<HTMLElement>('[data-as]').forEach((b) => b.addEventListener('click', () => { premium = b.dataset.as === 'premium'; render(); }));

const first = location.hash.slice(1);
if (SCREENS.some(([id]) => id === first)) screen = first as Shown;
render();
