/**
 * The homepage's sections, as HTML strings. The plan behind the order and the wording:
 * docs/launch/MARKETING_PAGE.md. Prices and the free/Premium split come from offer.ts; climb and
 * route numbers from the game's data (roadsView.ts); nothing here is typed in twice.
 */
import wahooLogo from '../../logo/brands/wahoo.png';
import eliteLogo from '../../logo/brands/elite.svg';
import sarisLogo from '../../logo/brands/saris.svg';
import garminLogo from '../../logo/brands/garmin.svg';
import tacxLogo from '../../logo/brands/tacx.png';
import { listedRoutes, RIDE_REGIONS } from '../routes/regions';
import { loopsInRegion } from '../routes/real/loops';
import { PLANS, planById } from '../training/plans';
import { barsHtml, expandBlocks, formatSession } from '../training/workout';
import { BUSINESS, FREE_CAREER_MONTHS, FREE_CLIMBS, PLAN_HIGHLIGHTS, PRICE, money } from './offer';
import {
  GRADE_KEY, climbProfileSvg, escapeHtml as esc, fmtInt, fmtOne, outlineSvg, routeProfileSvg, siteClimbs, siteRoutes,
  type SiteClimb, type SiteRoute,
} from './roadsView';

const CLIMBS = siteClimbs();
const ROUTES = siteRoutes();
const LANDSCAPE_LOOPS = RIDE_REGIONS.reduce((n, region) => n + listedRoutes(region).length + loopsInRegion(region).length, 0);
const FREE = new Set<string>(FREE_CLIMBS);

/** The live hero road: Passo Giau, the bend the Free ride "Real climbs" picture shows. */
export const HERO_CLIMB = 'giau-selva';

export function homeMain(): string {
  return [hero(), numbers(), climbsSection(), routesSection(), howReal(), modes(), career(), training(), setup(), pricing(), faq(), finalCall()].join('');
}

function hero(): string {
  const giau = CLIMBS.find((c) => c.id === HERO_CLIMB);
  return `
    <section class="hero" id="top">
      <img class="hero-still" id="hero-still" src="/route-previews/real-climbs.jpg" alt="" fetchpriority="high" />
      <div class="hero-copy">
        <p class="eyebrow">Indoor cycling in your browser</p>
        <h1 class="hero-title">Ride the<br />real climbs</h1>
        <p class="lede">Alpe d’Huez, the Stelvio, Mont Ventoux, Vršič and more, rebuilt on their real roads from published profiles. Your smart trainer feels every percent.</p>
        <div class="hero-actions" id="hero-actions"></div>
      </div>
      <a class="scroll-cue" href="#climbs">Scroll</a>
      <p class="hero-live" id="hero-live" hidden><span class="live-dot" aria-hidden="true"></span><span>Live in your browser: <b>${esc(giau?.name ?? 'Passo Giau')}</b>, ${esc(giau?.country ?? 'Italy')}</span></p>
    </section>`;
}

function numbers(): string {
  const items: [string, string][] = [
    [String(CLIMBS.length), 'real climbs'],
    [String(ROUTES.length), 'real routes'],
    [String(LANDSCAPE_LOOPS), 'landscape loops'],
    ['<span data-count="races">54</span>', 'career races a season'],
    [String(PLANS.length), 'training plans'],
  ];
  return `
    <section class="numbers" aria-label="What is in the game">
      <dl class="site-wrap numbers-row">
        ${items.map(([n, label]) => `<div><dt>${n}</dt><dd>${label}</dd></div>`).join('')}
      </dl>
    </section>`;
}

function climbTab(c: SiteClimb, i: number): string {
  return `<button type="button" role="tab" id="climb-tab-${c.id}" aria-controls="climb-detail" aria-selected="${i === 0}" data-climb="${c.id}">
      <b>${esc(c.name)}</b><span>${fmtOne(c.lengthKm)} km · ${fmtOne(c.avgGrade)} %${FREE.has(c.id) ? ' · <em>Free</em>' : ''}</span>
    </button>`;
}

/**
 * A row of tabs that scrolls sideways, with arrows to step through it: room for as many climbs
 * and routes as get added. `body` is the tabs, grouped or not. home.ts binds the arrows.
 */
function picker(label: string, count: string, body: string): string {
  return `
    <div class="picker reveal">
      <div class="picker-head">
        <p class="picker-count">${count}</p>
        <div class="picker-arrows">
          <button type="button" data-step="-1" aria-label="Scroll the ${label} back" disabled>${chevron(-1)}</button>
          <button type="button" data-step="1" aria-label="Scroll the ${label} on">${chevron(1)}</button>
        </div>
      </div>
      <div class="picker-strip" role="tablist" aria-label="${label}">${body}</div>
    </div>`;
}

function chevron(dir: -1 | 1): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${dir < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}"/></svg>`;
}

/**
 * A climb's panel. `profileW`: the width its profile is drawn at; home.ts passes the width it is
 * shown at, so the profile's text keeps its size on every screen.
 */
export function climbDetail(c: SiteClimb, profileW = 720): string {
  const figures: [string, string][] = [
    ['Length', `${fmtOne(c.lengthKm)}<small> km</small>`],
    ['Climbing', `${fmtInt(c.gain)}<small> m</small>`],
    ['Average', `${fmtOne(c.avgGrade)}<small> %</small>`],
    ['Steepest', `${fmtOne(c.maxGrade)}<small> %</small>`],
    ['Hairpins', c.hairpins ? String(c.hairpins) : '–'],
    ['Summit', `${fmtInt(c.summitElevation)}<small> m</small>`],
  ];
  return `
    <div class="road-panel">
      <div class="rp-info">
        <h3>${esc(c.name)}</h3>
        <p class="cd-where">${esc([c.region, c.country].filter(Boolean).join(', '))}${FREE.has(c.id) ? ' · <b class="cd-free">In the free plan</b>' : ''}</p>
        <dl class="cd-figures">${figures.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
        <p class="cd-line">${esc(c.line)}</p>
      </div>
      ${roadMap(c.outline, `${c.name} from above, foot to summit`, 'Foot to summit, north up')}
      <div class="road-profile">
        <p class="readout" aria-live="off"><span data-readout-km>km 0</span><span data-readout-value></span></p>
        ${climbProfileSvg(c, profileW)}
        ${gradeKey()}
      </div>
    </div>
    <p class="cd-sources"><b>Profile rebuilt from</b> ${c.sources.map(esc).join(', ')}</p>`;
}

/** What the profile colours mean: the game's roadbook scale. */
function gradeKey(): string {
  return `<ul class="grade-key" aria-label="Gradient colours">${GRADE_KEY.map((k) => `<li><span style="background:${k.colour}"></span>${k.label}</li>`).join('')}</ul>`;
}

/** The road from above, with the rider dot that follows the profile. */
function roadMap(outline: number[], label: string, caption: string): string {
  return `<figure class="road-map">${outlineSvg(outline, 'road-outline', label)}<figcaption>${caption}</figcaption></figure>`;
}

function climbsSection(): string {
  const groups = new Map<string, { c: SiteClimb; i: number }[]>();
  CLIMBS.forEach((c, i) => {
    const list = groups.get(c.country) ?? [];
    list.push({ c, i });
    groups.set(c.country, list);
  });
  const first = CLIMBS[0];
  return `
    <section class="site-section" id="climbs">
      <div class="site-wrap">
        <p class="eyebrow reveal">Real climbs</p>
        <h2 class="reveal">The climbs you know, kilometre by kilometre</h2>
        <p class="section-lead reveal">Each climb is ridden on its real road. The gradient of every kilometre comes from the climb’s published profile, and we name the sources. When the road kicks up, so does the resistance.</p>
        ${picker('real climbs', `${CLIMBS.length} climbs`, [...groups].map(([country, list]) => `<div class="pk-group"><p class="pk-country">${esc(country)}</p><div class="pk-row">${list.map(({ c, i }) => climbTab(c, i)).join('')}</div></div>`).join(''))}
        <div class="climb-detail reveal" id="climb-detail" role="tabpanel" aria-labelledby="climb-tab-${first.id}">${climbDetail(first)}</div>
      </div>
    </section>`;
}

/** A route's panel; `profileW` as for the climbs. */
export function routeDetail(r: SiteRoute, profileW = 720): string {
  const passes = r.climbs.map((c) => c.name);
  const loop = Math.hypot(r.outline[0] - r.outline[r.outline.length - 2], r.outline[1] - r.outline[r.outline.length - 1]) < 30;
  return `
    <div class="road-panel">
      <div class="rp-info rd-copy">
        <p class="rd-where">${esc([r.region, r.country].filter(Boolean).join(', '))}</p>
        <h3>${esc(r.name)}</h3>
        <dl class="rd-figures">
          <div><dt>Length</dt><dd>${fmtOne(r.lengthKm)}<small> km</small></dd></div>
          <div><dt>Climbing</dt><dd>${fmtInt(r.ascent)}<small> m</small></dd></div>
          <div><dt>Climbs</dt><dd>${passes.length || '–'}</dd></div>
        </dl>
        <p>${esc(r.description)}</p>
      </div>
      ${roadMap(r.outline, `${r.name} from above`, loop ? 'The whole loop, north up' : 'Start to finish, north up')}
      <div class="road-profile">
        <p class="readout" aria-live="off"><span data-readout-km>km 0</span><span data-readout-value></span></p>
        ${routeProfileSvg(r, profileW)}
        ${gradeKey()}
      </div>
    </div>`;
}

function routesSection(): string {
  const first = ROUTES[0];
  return `
    <section class="site-section site-section-alt" id="routes">
      <div class="site-wrap">
        <p class="eyebrow reveal">Real routes</p>
        <h2 class="reveal">Famous loops, on their real roads</h2>
        <p class="section-lead reveal">Whole rides with the real passes, villages, tunnels and bridges on the way. Ride the four Dolomite passes of the Sella Ronda, the cliffs of Mallorca, or the shore of Lake Annecy.</p>
        ${picker('real routes', `${ROUTES.length} routes`, `<div class="pk-row">${ROUTES.map((r, i) => `<button type="button" role="tab" id="route-tab-${r.id}" aria-controls="route-detail" aria-selected="${i === 0}" data-route="${r.id}"><b>${esc(r.name)}</b><span>${esc(r.country)} · ${fmtOne(r.lengthKm)} km</span></button>`).join('')}</div>`)}
        <div class="route-detail reveal" id="route-detail" role="tabpanel" aria-labelledby="route-tab-${first.id}">${routeDetail(first)}</div>
      </div>
    </section>`;
}

function howReal(): string {
  const steps: [string, string][] = [
    ['The real road', 'The line of the road comes from OpenStreetMap: every bend, hairpin and junction where it really is.'],
    ['The published gradient', 'Each climb’s kilometres are rebuilt from its published profile, and a climb whose gradients don’t add up to its known height gain is left out.'],
    ['The real mountain', 'The ground around the road comes from open elevation data, with the forests, lakes, villages and pastures that are really there.'],
    ['What you meet on the way', 'Numbered hairpins with their walls, tunnels, avalanche galleries, bridges and toll booths, built where the map has them.'],
  ];
  return `
    <section class="site-section" id="how">
      <div class="site-wrap how-real">
        <div>
          <p class="eyebrow reveal">How real is real</p>
          <h2 class="reveal">Built from the map, not made up</h2>
          <p class="section-lead reveal">The world is drawn low-poly on purpose, so it runs smoothly on an ordinary laptop. The road under your wheels is the real one.</p>
          <p class="reveal"><a class="text-link" href="/credits">See every data source and licence</a></p>
        </div>
        <ol class="how-steps">${steps.map(([t, s], i) => `<li class="reveal"><span class="how-n">0${i + 1}</span><div><b>${t}</b><p>${s}</p></div></li>`).join('')}</ol>
      </div>
    </section>`;
}

/**
 * The four ways to ride, side by side, each with a small line drawing of what it is: a road over
 * hills, riders racing to a summit, a season of races, a workout's intervals. Drawn in SVG, in the
 * page's colours; no pictures, no icons font.
 */
function modes(): string {
  const glyph = (body: string) => `<svg class="mode-glyph" viewBox="0 0 120 48" aria-hidden="true">${body}</svg>`;
  const freeRide = glyph('<path class="mg-fill" d="M2 40 L18 30 L30 34 L46 18 L58 24 L74 10 L90 22 L104 16 L118 26 L118 46 L2 46Z"/><path class="mg-line" d="M2 40 L18 30 L30 34 L46 18 L58 24 L74 10 L90 22 L104 16 L118 26"/><circle class="mg-dot" cx="46" cy="18" r="4"/>');
  const hillClimb = glyph('<path class="mg-fill" d="M2 44 L96 10 L118 10 L118 46 L2 46Z"/><path class="mg-line" d="M2 44 L96 10 L118 10"/><path class="mg-flag" d="M104 10 V0 H114 L111 3.5 L114 7 H104"/><circle class="mg-dot" cx="84" cy="14.4" r="4"/><circle class="mg-rival" cx="70" cy="19.5" r="3.4"/><circle class="mg-rival" cx="60" cy="23.1" r="3.4"/>');
  const heights = [14, 22, 18, 30, 26, 34, 22, 28, 40];
  const career = glyph(heights.map((h, i) => `<rect class="${i < FREE_CAREER_MONTHS ? 'mg-on' : 'mg-off'}" x="${2 + i * 13}" y="${46 - h}" width="11" height="${h}"/>`).join(''));
  const blocks: [number, number, string][] = [[0, 16, 'z1'], [16, 12, 'z4'], [28, 6, 'z1'], [34, 12, 'z4'], [46, 6, 'z1'], [52, 12, 'z4'], [64, 6, 'z1'], [70, 12, 'z5'], [82, 8, 'z1'], [90, 28, 'z2']];
  const zoneH: Record<string, number> = { z1: 12, z2: 20, z4: 34, z5: 44 };
  const training = glyph(blocks.map(([x, w, z]) => `<rect class="mg-${z}" x="${x + 2}" y="${46 - zoneH[z]}" width="${w - 1}" height="${zoneH[z]}"/>`).join(''));
  const rows: [string, string, string, string, string, string][] = [
    [freeRide, 'Free ride', 'Any road, your pace', `The real climbs, the real routes and ${LANDSCAPE_LOOPS} landscape loops. Start at the foot or anywhere along the road.`, '#climbs', 'See the climbs'],
    [hillClimb, 'Hill climb race', 'First to the top wins', 'A mass start against AI riders you pick, with live gaps on the way up. Every climb of 3 km or more, both sides.', '/play/hill-climb', 'Race a climb'],
    [career, 'Career', 'A season as team leader', 'Pick a team, choose your races, tell your teammates when to ride, and earn a contract.', '#career', 'See the season'],
    [training, 'Training', 'Plans that hold the watts', 'Weeks of workouts in ERG and an FTP test, every interval set from your own FTP.', '#training', 'See the plans'],
  ];
  return `
    <section class="site-section site-section-alt" id="modes">
      <div class="site-wrap">
        <p class="eyebrow reveal">Four ways to ride</p>
        <h2 class="reveal">Pick what today needs</h2>
        <ul class="mode-cols">
          ${rows.map(([art, kicker, title, text, href, go]) => `<li class="reveal">${art}<p class="mode-kicker">${kicker}</p><h3>${title}</h3><p>${text}</p><a class="text-link" href="${href}">${go}</a></li>`).join('')}
        </ul>
      </div>
    </section>`;
}

function career(): string {
  return `
    <section class="career-band" id="career">
      <div class="site-wrap">
        <p class="eyebrow reveal">Career</p>
        <h2 class="reveal">Lead the team. Your legs are the engine.</h2>
        <p class="section-lead reveal">Start with a Continental team and race a full season of one-day races and stage races, February to October. Win points, wear the leader’s jersey, and earn an offer from a bigger team.</p>
        <div class="season-strip reveal" id="season-strip" aria-label="The season, races per month"></div>
        <ul class="season-key reveal" aria-label="Race levels"><li><i class="lvl-continental"></i>Continental</li><li><i class="lvl-pro"></i>Pro</li><li><i class="lvl-world"></i>Top tier</li><li><i class="lvl-champ"></i>Championships</li></ul>
        <p class="season-note reveal">The first ${FREE_CAREER_MONTHS === 2 ? 'two months' : `${FREE_CAREER_MONTHS} months`} of every season are in the free plan.</p>
        <ol class="career-steps">
          <li class="reveal"><span>01</span><div><b>Pick a team</b><p>Three divisions, each team with its own riders and strengths.</p></div></li>
          <li class="reveal"><span>02</span><div><b>Choose your races</b><p>Classics, hilly days, sprints and week-long tours, with points, mountains and young rider jerseys.</p></div></li>
          <li class="reveal"><span>03</span><div><b>Race them</b><p>The bunch stays together until the climbs, then the strongest go. Your teammates pull when you tell them.</p></div></li>
          <li class="reveal"><span>04</span><div><b>Beat the best riders</b><p>Results bring offers from bigger teams. Move up to the top tier and race the strongest riders there are.</p></div></li>
        </ol>
      </div>
    </section>`;
}

/** Called once the career calendar has loaded: the strip of races per month. */
export function seasonStripHtml(perMonth: { month: number; races: { name: string; level: string }[] }[]): string {
  const names = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const first = Math.min(...perMonth.map((m) => m.month));
  return perMonth
    .map((m) => {
      const free = m.month < first + FREE_CAREER_MONTHS;
      const marks = m.races.map((r) => `<i class="lvl-${esc(r.level)}" title="${esc(r.name)}"></i>`).join('');
      return `<div class="sm${free ? ' free' : ''}"><div class="sm-marks">${marks}</div><b>${names[m.month]}</b><span>${m.races.length} ${m.races.length === 1 ? 'race' : 'races'}</span></div>`;
    })
    .join('');
}

function training(): string {
  const plan = planById('climber');
  const workout = plan?.weeks[0]?.workouts.find((w) => w.focus !== 'Endurance') ?? plan?.weeks[0]?.workouts[0];
  const steps = workout ? expandBlocks(workout.blocks) : [];
  return `
    <section class="site-section" id="training">
      <div class="site-wrap split-copy">
        <div>
          <p class="eyebrow reveal">Training</p>
          <h2 class="reveal">${PLANS.length} plans, and the trainer holds the watts</h2>
          <p class="section-lead reveal">From a first spin to a race week: plans for climbers, time trialists, masters, fondos and more. Every interval is a percent of your FTP, so the plan fits you. Ride the FTP test when you want a measured number.</p>
          <p class="reveal"><a class="btn primary" href="/training-plans">See all ${PLANS.length} plans</a></p>
        </div>
        ${workout ? `<figure class="workout-figure reveal">
          <figcaption><span class="mode-kicker">${esc(plan?.name ?? '')}, week 1</span><b>${esc(workout.name)}</b><span>${esc(workout.focus)} · ${formatSession(steps.at(-1)?.end ?? 0)}</span></figcaption>
          ${barsHtml(steps, undefined, 64)}
          <p>${esc(workout.blurb)}</p>
        </figure>` : ''}
      </div>
    </section>`;
}

function setup(): string {
  return `
    <section class="site-section site-section-alt" id="setup">
      <div class="site-wrap">
        <p class="eyebrow reveal">Your setup</p>
        <h2 class="reveal">You already have what you need</h2>
        <ol class="setup-steps">
          <li class="reveal"><span>01</span><div><b>A smart trainer</b><p>Any trainer that speaks Bluetooth FTMS, and older Tacx trainers with FE-C. A heart rate strap if you have one.</p>
            <div class="logo-row">
              <span class="logo-plate"><img src="${wahooLogo}" alt="Wahoo" /></span>
              <span class="logo-plate"><img src="${eliteLogo}" alt="Elite" /></span>
              <span class="logo-plate"><img src="${sarisLogo}" alt="Saris" /></span>
              <span class="logo-plate"><img src="${garminLogo}" alt="Garmin" /></span>
              <span class="logo-plate"><img src="${tacxLogo}" alt="Tacx" /></span>
            </div></div></li>
          <li class="reveal"><span>02</span><div><b>Chrome or Edge</b><p>On a Mac or Windows computer with Bluetooth. Nothing to install. iPhone, iPad, Safari and Firefox can’t pair a trainer from the browser.</p></div></li>
          <li class="reveal"><span>03</span><div><b>An account</b><p>Sign up with email or Google, pair the trainer from the top bar, and pick a climb. Your rides are saved to your account, and you can download each one as a FIT file for Strava or Garmin Connect.</p></div></li>
        </ol>
        <p class="fine reveal">No trainer yet? Pick the virtual trainer in the top bar and set your power with the arrow keys.</p>
      </div>
    </section>`;
}

/** A tick, drawn (no icon font, no emoji). */
export const TICK = '<svg class="tick" viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 10.5l3.8 3.8L15.8 6"/></svg>';

/**
 * The two price blocks, with the launch price and a short list of what each plan holds. The
 * homepage and /pricing both show them; home.ts binds the monthly/yearly switch.
 */
export function pricePlans(): string {
  const perMonth = (yearly: number) => money(Math.round((yearly / 12) * 100) / 100);
  const list = (items: string[]) => `<ul class="plan-ticks">${items.map((item) => `<li>${TICK}<span>${esc(item)}</span></li>`).join('')}</ul>`;
  return `
    <div class="price-plans reveal">
      <div class="price-plan">
        <p class="mode-kicker">Free</p>
        <p class="price-big">${money(0)}</p>
        <p class="price-sub">For as long as you like. No card needed.</p>
        ${list(PLAN_HIGHLIGHTS.free)}
        <button class="btn ghost big" type="button" data-auth="signup">Start free</button>
      </div>
      <div class="price-plan premium">
        <div class="price-top">
          <p class="mode-kicker">Premium</p>
          <div class="billing" role="group" aria-label="Billing">
            <button type="button" data-billing="monthly" aria-pressed="true">Monthly</button>
            <button type="button" data-billing="yearly" aria-pressed="false">Yearly</button>
          </div>
        </div>
        <div data-show="monthly">
          <p class="price-big">${money(PRICE.launchMonthly)}<small> / month</small></p>
          <p class="price-sub"><b>Launch season price.</b> Regular price ${money(PRICE.regularMonthly)} a month from ${PRICE.regularFrom}. Subscribe before then and keep this price for as long as you stay subscribed.</p>
        </div>
        <div data-show="yearly" hidden>
          <p class="price-big">${money(PRICE.launchYearly)}<small> / year</small></p>
          <p class="price-sub"><b>Launch season price</b>, ${perMonth(PRICE.launchYearly)} a month, billed once a year. Regular price ${money(PRICE.regularYearly)} a year from ${PRICE.regularFrom}. Subscribe before then and keep this price for as long as you stay subscribed.</p>
        </div>
        <p class="plan-ticks-head">Everything in Free, and</p>
        ${list(PLAN_HIGHLIGHTS.premium)}
        <button class="btn primary big" type="button" data-auth="signup">Try Premium free for ${PRICE.trialDays} days</button>
      </div>
    </div>`;
}

function pricing(): string {
  return `
    <section class="site-section" id="pricing">
      <div class="site-wrap">
        <p class="eyebrow reveal">Pricing</p>
        <h2 class="reveal">Start free. Go Premium for the whole game.</h2>
        ${pricePlans()}
        <p class="price-more reveal"><a class="text-link" href="/pricing">Compare Free and Premium in full</a></p>
      </div>
    </section>`;
}

function faq(): string {
  const items: [string, string][] = [
    ['What is CycleBuddy?', 'An indoor cycling game that runs in your browser. Connect your smart trainer and ride real climbs, real routes and landscape loops, race AI riders up a hill, follow a training plan, or race a season as a team leader.'],
    ['Is it free?', `Yes, the free plan stays free: Vršič, Alpe d’Huez, the Green Hills loops, the first two months of a Career season, the FTP test and single workouts. Premium unlocks everything for ${money(PRICE.launchMonthly)} a month or ${money(PRICE.launchYearly)} a year at launch.`],
    ['Are the climbs really the real roads?', 'Yes. The road follows the real road line from OpenStreetMap, and each kilometre’s gradient comes from the climb’s published profile. The sources are named for every climb. The world around the road is low-poly, so it runs on an ordinary laptop.'],
    ['What do I need?', 'A smart trainer, and Chrome or Edge on a Mac or Windows computer with Bluetooth. There is nothing to install.'],
    ['Which trainers work?', 'Trainers that speak Bluetooth FTMS, which most smart trainers from the last few years do, including Wahoo, Elite, Saris, Garmin and Tacx. Older Tacx trainers that use FE-C over Bluetooth connect too. A trainer that only speaks ANT+ will not appear.'],
    ['Does it work on a phone or tablet?', 'Not yet. CycleBuddy is made for Chrome or Edge on a Mac or Windows computer. iPhone and iPad browsers can’t connect to a trainer over Bluetooth.'],
    ['Can I try it without a trainer?', 'Yes. Choose the virtual trainer in the top bar and change your power with the arrow keys.'],
    ['How do I cancel, and what happens to my rides?', 'Cancel any time in your account. Premium stays until the end of the period you paid for. Your rides and analytics stay on your account and your Career season waits where you left it; only the Premium roads and modes lock until you come back.'],
    ['Can I get a refund?', `Yes. Write to us within ${PRICE.refundDays} days of a payment and we refund it in full.`],
    ['Can I put my rides on Strava or Garmin?', 'Yes. Download any ride as a FIT file under Analytics, Rides, then upload it on Strava or Garmin Connect.'],
  ];
  return `
    <section class="site-section site-section-alt" id="faq">
      <div class="site-wrap faq-center">
        <p class="eyebrow reveal">FAQ</p>
        <h2 class="reveal">Questions before you ride</h2>
        <div class="faq reveal">${items.map(([q, a]) => `<details><summary><span>${esc(q)}</span><i aria-hidden="true"></i></summary><p>${esc(a)}</p></details>`).join('')}</div>
        <p class="faq-more reveal">Something else? Write to <a href="mailto:${BUSINESS.email}">${BUSINESS.email}</a></p>
      </div>
    </section>`;
}

export function finalCall(): string {
  return `
    <section class="cta-band">
      <div class="site-wrap cta-inner">
        <div>
          <h2>Your first climb is free</h2>
          <p class="section-lead">Create an account, pair your trainer, and ride Vršič or Alpe d’Huez tonight.</p>
        </div>
        <div class="hero-actions" id="cta-actions"></div>
      </div>
    </section>`;
}
