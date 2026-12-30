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
import { BRAND_LOGO_URL } from '../brand';
import { LOGO_OUTLINE } from './logoOutline';
import { listedRoutes, RIDE_REGIONS } from '../routes/regions';
import { loopsInRegion } from '../routes/real/loops';
import { loadChart } from '../analytics/charts';
import { formBand } from '../analytics/metrics';
import { PLANS, planById } from '../training/plans';
import { barsHtml, expandBlocks, formatSession } from '../training/workout';
import { BUSINESS, FREE_CAREER_MONTHS, PLAN_HIGHLIGHTS, PRICE, money } from './offer';
import { EXAMPLE_LOAD, seriesOf } from './exampleLoad';
import { roadPanel } from '../ui/roadPanel';
import { climbProfileSvg, escapeHtml as esc, fmtInt, fmtOne, routeProfileSvg, siteClimbs, siteRoutes, type SiteClimb, type SiteRoute } from './roadsView';

const CLIMBS = siteClimbs();
const ROUTES = siteRoutes();
const LANDSCAPE_LOOPS = RIDE_REGIONS.reduce((n, region) => n + listedRoutes(region).length + loopsInRegion(region).length, 0);

/** The live hero road: Passo Giau, the bend the Free ride "Real climbs" picture shows. */
export const HERO_CLIMB = 'giau-selva';
/**
 * The hero still's widths (public/site/hero-giau-<width>.webp): the live hero's first frame,
 * 2.7 times as wide as it is high, made with `/?hero-still=` (home.ts, loadWorld).
 */
export const HERO_STILL_WIDTHS = [1900, 2800, 3780];
/**
 * The jerseys on the hero's riders (game/playerKits.ts), in the order they come up the road; the first
 * four are on it in the still. Eight that differ from far off and are small files (0.8 MB together):
 * the riders are a few pixels high.
 */
export const HERO_JERSEYS = ['aero', 'melon', 'koi', 'sunset', 'strada', 'coastal', 'metro', 'roast'];

export function homeMain(): string {
  return [intro(hero() + numbers()), modes(), climbsSection(), routesSection(), career(), training(), analytics(), setup(), pricing(), faq(), finalCall(), newsletter()].join('');
}

/**
 * The way in: the first screen (the hero and the numbers strip) held in place while the logo
 * comes at you. It opens dark with the logo and "Scroll"; scrolling brings the logo closer, its
 * colour fades and the letters turn into windows onto the climb, then the screen flies into the
 * stem of the "b" until the letter fills it, and the hero's words, the numbers and the nav come in. All of it is tied to the scroll (site.css,
 * "The way in"); home.ts (bindIntro) adds the click on "Scroll" and the fallback for browsers
 * without scroll timelines. Reduced motion: no way in, the page opens on the hero.
 */
function intro(firstScreen: string): string {
  return `
    <div class="intro" id="intro" style="--logo: url('${BRAND_LOGO_URL}')">
      <div class="intro-pin">
        ${firstScreen}
        <div class="intro-veil">
          <div class="intro-stages" aria-hidden="true">
            <div class="intro-stage"><div class="intro-box">
              <svg class="intro-dark" viewBox="0 0 210 30" preserveAspectRatio="none" focusable="false"><path id="intro-cut" d="M-1000-1000H1210V1030H-1000Z ${LOGO_OUTLINE}"/></svg>
              <i class="intro-mark"></i>
            </div></div>
            ${'<div class="intro-stage"><div class="intro-box"><svg class="intro-dark" viewBox="0 0 210 30" preserveAspectRatio="none" focusable="false"><use href="#intro-cut"/></svg></div></div>'.repeat(4)}
          </div>
          <i class="intro-cover" aria-hidden="true"></i>
          <button class="intro-cue" type="button" data-intro-skip><span>Scroll</span><i aria-hidden="true"></i></button>
        </div>
      </div>
      <i class="intro-end" aria-hidden="true"></i>
    </div>`;
}

/** Under the climbs' and the routes' lead: new ones come every week, and the weekly email brings them. */
function weeklyNote(): string {
  return `<p class="weekly-new reveal"><i class="live-dot" aria-hidden="true"></i><span>New climbs and routes every week</span><a class="text-link" href="#newsletter">Get the weekly email</a></p>`;
}

function hero(): string {
  const giau = CLIMBS.find((c) => c.id === HERO_CLIMB);
  return `
    <section class="hero" id="top">
      <img class="hero-still" id="hero-still" src="/site/hero-giau-${HERO_STILL_WIDTHS[0]}.webp" srcset="${HERO_STILL_WIDTHS.map((w) => `/site/hero-giau-${w}.webp ${w}w`).join(', ')}" sizes="max(270vh, 100vw)" alt="" fetchpriority="high" />
      <div class="hero-copy">
        <p class="eyebrow">Indoor cycling in your browser</p>
        <h1 class="hero-title">One trainer.<br />Endless ways to ride.</h1>
        <p class="lede">Ride real climbs and routes, race AI riders to a summit, lead a team through a season or train to a plan. Your smart trainer feels every percent.</p>
        <div class="hero-actions" id="hero-actions"></div>
      </div>
      <a class="scroll-cue" href="#modes">Scroll</a>
      <p class="hero-live" id="hero-live" hidden><span class="live-dot" aria-hidden="true"></span><span>Live in your browser: <b>${esc(giau?.name ?? 'Passo Giau')}</b>, ${esc(giau?.country ?? 'Italy')}</span></p>
    </section>`;
}

/**
 * Under the hero: the game in numbers, each with its orange rule, grouped under the way to ride
 * it belongs to (a small label with a line over its numbers, a link to that section). The Career
 * count is filled in from the calendar.
 */
function numbers(): string {
  const groups: [string, string, [string, string][]][] = [
    ['#modes', 'Free ride and hill climb races', [[String(CLIMBS.length), 'real climbs'], [String(ROUTES.length), 'real routes'], [String(LANDSCAPE_LOOPS), 'landscape loops']]],
    ['#career', 'Career', [['<span data-count="races">54</span>', 'races a season']]],
    ['#training', 'Training', [[String(PLANS.length), 'training plans']]],
  ];
  return `
    <section class="numbers" aria-label="What is in the game">
      <div class="site-wrap numbers-row">
        ${groups.map(([href, mode, items]) => `<div class="ng" style="--n:${items.length}"><a class="ng-mode" href="${href}">${mode}</a><dl>${items.map(([n, label]) => `<div><dt>${n}</dt><dd>${label}</dd></div>`).join('')}</dl></div>`).join('')}
      </div>
    </section>`;
}

function climbTab(c: SiteClimb, i: number): string {
  return `<button type="button" role="tab" id="climb-tab-${c.id}" aria-controls="climb-detail" aria-selected="${i === 0}" data-climb="${c.id}">
      <b>${esc(c.name)}</b><span>${fmtOne(c.lengthKm)} km · ${fmtOne(c.avgGrade)} %</span>
    </button>`;
}

/**
 * A row of tabs that scrolls sideways, with arrows to step through it: room for as many climbs
 * and routes as get added. `body` is the tabs, grouped or not. home.ts binds the arrows.
 */
function picker(label: string, count: string, body: string): string {
  return `
    <div class="picker reveal from-right">
      <div class="picker-head">
        <p class="picker-count">${count}</p>
        <div class="picker-arrows">
          <span class="picker-hint" aria-hidden="true">Scroll</span>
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

export function climbDetail(c: SiteClimb, w = 720, h?: number): string {
  return roadPanel({
    where: esc([c.region, c.country].filter(Boolean).join(', ')),
    name: c.name,
    figures: [
      ['Length', `${fmtOne(c.lengthKm)}<small> km</small>`],
      ['Climbing', `${fmtInt(c.gain)}<small> m</small>`],
      ['Average', `${fmtOne(c.avgGrade)}<small> %</small>`],
      ['Steepest', `${fmtOne(c.maxGrade)}<small> %</small>`],
      ['Hairpins', c.hairpins ? String(c.hairpins) : '–'],
      ['Summit', `${fmtInt(c.summitElevation)}<small> m</small>`],
    ],
    line: c.line,
    profile: climbProfileSvg(c, w, h),
    outline: c.outline,
    mapLabel: `${c.name} from above, foot to summit`,
    mapCaption: 'Foot to summit',
    foot: `<p class="cd-sources"><b>Profile rebuilt from</b> ${c.sources.map(esc).join(', ')}</p>`,
  });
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
    <section class="site-section site-section-alt" id="climbs">
      <div class="site-wrap">
        <p class="eyebrow reveal">Real climbs</p>
        <h2 class="reveal">The climbs you know, kilometre by kilometre</h2>
        <p class="section-lead reveal">Each climb is ridden on its real road. The gradient of every kilometre comes from the climb’s published profile, and we name the sources. When the road kicks up, so does the resistance.</p>
        ${weeklyNote()}
        ${picker('real climbs', `${CLIMBS.length} climbs`, [...groups].map(([country, list]) => `<div class="pk-group"><p class="pk-country">${esc(country)}</p><div class="pk-row">${list.map(({ c, i }) => climbTab(c, i)).join('')}</div></div>`).join(''))}
        <div class="climb-detail reveal grow" id="climb-detail" role="tabpanel" aria-labelledby="climb-tab-${first.id}">${climbDetail(first)}</div>
      </div>
    </section>`;
}

/** A route's panel, laid out as a climb's. */
export function routeDetail(r: SiteRoute, w = 720, h?: number): string {
  const loop = Math.hypot(r.outline[0] - r.outline[r.outline.length - 2], r.outline[1] - r.outline[r.outline.length - 1]) < 30;
  return roadPanel({
    where: esc([r.region, r.country].filter(Boolean).join(', ')),
    name: r.name,
    figures: [
      ['Length', `${fmtOne(r.lengthKm)}<small> km</small>`],
      ['Climbing', `${fmtInt(r.ascent)}<small> m</small>`],
      ['Climbs', String(r.climbs.length || '–')],
    ],
    line: r.description,
    profile: routeProfileSvg(r, w, h),
    outline: r.outline,
    mapLabel: `${r.name} from above`,
    mapCaption: loop ? 'The whole loop' : 'Start to finish',
    foot: '',
  });
}

function routesSection(): string {
  const first = ROUTES[0];
  return `
    <section class="site-section" id="routes">
      <div class="site-wrap">
        <p class="eyebrow reveal">Real routes</p>
        <h2 class="reveal">Famous loops, on their real roads</h2>
        <p class="section-lead reveal">Whole rides with the real passes, villages, tunnels and bridges on the way. Ride the four Dolomite passes of the Sella Ronda, the cliffs of Mallorca, or the shore of Lake Annecy.</p>
        ${weeklyNote()}
        ${picker('real routes', `${ROUTES.length} routes`, `<div class="pk-row">${ROUTES.map((r, i) => `<button type="button" role="tab" id="route-tab-${r.id}" aria-controls="route-detail" aria-selected="${i === 0}" data-route="${r.id}"><b>${esc(r.name)}</b><span>${esc(r.country)} · ${fmtOne(r.lengthKm)} km</span></button>`).join('')}</div>`)}
        <div class="route-detail reveal grow" id="route-detail" role="tabpanel" aria-labelledby="route-tab-${first.id}">${routeDetail(first)}</div>
      </div>
    </section>`;
}

/**
 * The game modes, side by side, each with a small line drawing of what it is: a road over hills,
 * riders racing to a summit, a season of races, a workout's intervals. Drawn in SVG, in the page's
 * colours; no pictures, no icons font. The headline gives no count: the hero says "Endless ways to ride".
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
    [freeRide, 'Free ride', 'Any road, at your own pace', `The real climbs, the real routes and ${LANDSCAPE_LOOPS} landscape loops. Start at the foot or anywhere along the road.`, '#climbs', 'See the climbs'],
    [hillClimb, 'Hill climb race', 'First to the top wins', 'A mass start against AI riders you pick, with live gaps on the way up. Every climb of 3 km or more, both sides.', '/play/hill-climb', 'Race a climb'],
    [career, 'Career', 'A season as team leader', 'Pick a team, choose your races, tell your teammates when to ride, and earn a contract.', '#career', 'See the season'],
    [training, 'Training', 'Workouts set from your FTP', 'Training plans, single workouts and an FTP test. In ERG mode your trainer sets the power of every interval.', '#training', 'See the plans'],
  ];
  return `
    <section class="site-section" id="modes">
      <div class="site-wrap">
        <p class="eyebrow reveal">Game modes</p>
        <h2 class="reveal">How do you want to ride today?</h2>
        <p class="section-lead reveal">Ride at your own pace, race other riders to the top of a climb, race a season with a team, or follow a training plan.</p>
        <ul class="mode-cols">
          ${rows.map(([art, kicker, title, text, href, go], i) => `<li class="reveal" style="--i:${i}">${art}<p class="mode-kicker">${kicker}</p><h3>${title}</h3><p>${text}</p><a class="text-link" href="${href}">${go}</a></li>`).join('')}
        </ul>
      </div>
    </section>`;
}

function career(): string {
  return `
    <section class="career-band" id="career">
      <div class="site-wrap">
        <p class="eyebrow reveal">Career mode</p>
        <h2 class="reveal">Your single-player pro career</h2>
        <p class="section-lead reveal">Just you against an AI peloton: no other players needed. Lead a World Tour team through a full season of one-day races and stage races, January to October. Win points, wear the leader’s jersey, and open the way to stronger teams.</p>
        <div class="season-strip reveal" id="season-strip" aria-label="The season, races per month"></div>
        <ul class="season-key reveal" aria-label="Race levels"><li><i class="lvl-world"></i>World Tour</li><li><i class="lvl-pro"></i>Pro</li><li><i class="lvl-champ"></i>Championships</li></ul>
        <p class="season-note reveal">January, February and March of your first season are in the free plan.</p>
        <ol class="career-steps">
          <li class="reveal from-left" style="--i:0"><span>01</span><div><b>Pick a team</b><p>22 World Tour teams, each with its own riders and strengths.</p></div></li>
          <li class="reveal from-left" style="--i:1"><span>02</span><div><b>Choose your races</b><p>Classics, hilly days, sprints and week-long tours, with points, mountains and young rider jerseys.</p></div></li>
          <li class="reveal from-left" style="--i:2"><span>03</span><div><b>Race them</b><p>The bunch stays together until the climbs, then the strongest go. Your teammates pull when you tell them.</p></div></li>
          <li class="reveal from-left" style="--i:3"><span>04</span><div><b>Beat the best riders</b><p>Your points open stronger teams. Sign with them from August to the last race, or after the season, up to the best three in the world.</p></div></li>
        </ol>
        <p class="career-more reveal"><a class="btn primary" href="/career">How Career works</a></p>
      </div>
    </section>`;
}

/** Called once the career calendar has loaded: the strip of races per month. */
export function seasonStripHtml(perMonth: { month: number; races: { name: string; level: string }[] }[]): string {
  const names = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const first = Math.min(...perMonth.map((m) => m.month));
  return perMonth
    .map((m, i) => {
      const free = m.month < first + FREE_CAREER_MONTHS;
      const marks = m.races.map((r) => `<i class="lvl-${esc(r.level)}" title="${esc(r.name)}"></i>`).join('');
      return `<div class="sm${free ? ' free' : ''}" style="--i:${i}"><div class="sm-marks">${marks}</div><b>${names[m.month]}</b><span>${m.races.length} ${m.races.length === 1 ? 'race' : 'races'}</span></div>`;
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
          <h2 class="reveal">${PLANS.length} training plans, built on your FTP</h2>
          <p class="section-lead reveal">From a first spin to a race week: plans for climbers, time trialists, masters, fondos and more. Every interval is a percentage of your FTP, and in ERG mode your smart trainer sets that power for you, so you only have to pedal. Ride the FTP test when you want a measured number.</p>
          <p class="reveal"><a class="btn primary" href="/training-plans">See all ${PLANS.length} plans</a></p>
        </div>
        ${workout ? `<figure class="workout-figure reveal from-right">
          <figcaption><span class="mode-kicker">${esc(plan?.name ?? '')}, week 1</span><b>${esc(workout.name)}</b><span>${esc(workout.focus)} · ${formatSession(steps.at(-1)?.end ?? 0)}</span></figcaption>
          ${barsHtml(steps, undefined, 64)}
          <p>${esc(workout.blurb)}</p>
        </figure>` : ''}
      </div>
    </section>`;
}

/** Key of the fitness chart, on the homepage and /analytics (the game's own classes, styles.css). */
export const LOAD_LEGEND = '<div class="an-legend" aria-hidden="true"><span><i class="key fitness"></i>Fitness</span><span><i class="key fatigue"></i>Fatigue</span><span><i class="key load"></i>Load per day</span></div>';

/** A number with its sign, a real minus. */
export function signed(value: number): string {
  const rounded = Math.round(value);
  return rounded > 0 ? `+${rounded}` : rounded < 0 ? `−${Math.abs(rounded)}` : '0';
}

/** What the rides add up to: the game's own fitness chart, for the example rider of /analytics. */
function analytics(): string {
  const series = seriesOf(EXAMPLE_LOAD, new Date());
  const today = series[series.length - 1];
  const points: [string, string][] = [
    ['Am I getting fitter?', 'Fitness, fatigue and form for every day, worked out from how long and how hard you rode.'],
    ['Where did I get stronger?', 'Your best power from a one-second sprint to two hours, against the weeks before.'],
    ['Was that my best time?', 'Every named climb is timed on every ride, with the gap to your best.'],
  ];
  return `
    <section class="site-section site-section-alt" id="analytics">
      <div class="site-wrap">
        <p class="eyebrow reveal">Analytics</p>
        <h2 class="reveal">See what your rides add up to</h2>
        <p class="section-lead reveal">Every ride is saved to your account and turned into numbers you can use. See how fresh you are, what improved, and how each climb went.</p>
        <div class="an-band">
          <figure class="an-figure reveal grow">
            <figcaption>
              <span class="mode-kicker">Example rider, last 12 weeks</span>
              <dl class="an-now">
                <div><dt>Fitness</dt><dd>${Math.round(today.fitness)}</dd></div>
                <div><dt>Fatigue</dt><dd>${Math.round(today.fatigue)}</dd></div>
                <div><dt>Form</dt><dd>${signed(today.form)}<small>${formBand(today.form).label}</small></dd></div>
              </dl>
            </figcaption>
            ${LOAD_LEGEND}
            ${loadChart(series.slice(-84))}
          </figure>
          <ul class="an-points">
            ${points.map(([title, text], i) => `<li class="reveal from-right" style="--i:${i}"><b>${title}</b><p>${text}</p></li>`).join('')}
          </ul>
        </div>
        <p class="an-more reveal"><a class="btn primary" href="/analytics">Look inside Analytics</a></p>
      </div>
    </section>`;
}

function setup(): string {
  return `
    <section class="site-section" id="setup">
      <div class="site-wrap">
        <p class="eyebrow reveal">Your setup</p>
        <h2 class="reveal">You already have what you need</h2>
        <ol class="setup-steps">
          <li class="reveal from-left" style="--i:0"><span>01</span><div><b>A smart trainer</b><p>Any trainer that speaks Bluetooth FTMS, and older Tacx trainers with FE-C. A heart rate strap if you have one.</p>
            <div class="logo-row">
              <span class="logo-plate"><img src="${wahooLogo}" alt="Wahoo" /></span>
              <span class="logo-plate"><img src="${eliteLogo}" alt="Elite" /></span>
              <span class="logo-plate"><img src="${sarisLogo}" alt="Saris" /></span>
              <span class="logo-plate"><img src="${garminLogo}" alt="Garmin" /></span>
              <span class="logo-plate"><img src="${tacxLogo}" alt="Tacx" /></span>
            </div></div></li>
          <li class="reveal from-left" style="--i:1"><span>02</span><div><b>Chrome or Edge</b><p>On a Mac or Windows computer with Bluetooth. Nothing to install. iPhone, iPad, Safari and Firefox can’t pair a trainer from the browser.</p></div></li>
          <li class="reveal from-left" style="--i:2"><span>03</span><div><b>An account</b><p>Sign up with email or Google, pair the trainer from the top bar, and pick a climb. Your rides are saved to your account, and you can download each one as a FIT file for Strava or Garmin Connect.</p></div></li>
        </ol>
      </div>
    </section>`;
}

/** A tick, drawn (no icon font, no emoji). */
export const TICK = '<svg class="tick" viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 10.5l3.8 3.8L15.8 6"/></svg>';

/**
 * The two price blocks, with the launch price and a short list of what each plan holds. The
 * homepage and /pricing both show them; home.ts binds the monthly/yearly switch. Each block is the
 * price (.plan-price), the list (.plan-what) and the button: on a wide screen the list goes beside
 * the price (site.css).
 */
export function pricePlans(): string {
  const perMonth = (yearly: number) => money(Math.round((yearly / 12) * 100) / 100);
  const list = (items: string[]) => `<ul class="plan-ticks">${items.map((item) => `<li>${TICK}<span>${esc(item)}</span></li>`).join('')}</ul>`;
  return `
    <div class="price-plans">
      <div class="price-plan reveal from-left">
        <div class="plan-price">
          <p class="mode-kicker">Free</p>
          <p class="price-big">${money(0)}</p>
          <p class="price-sub">For as long as you like. No card needed.</p>
        </div>
        <div class="plan-what">${list(PLAN_HIGHLIGHTS.free)}</div>
        <button class="btn ghost big" type="button" data-auth="signup">Start free</button>
      </div>
      <div class="price-plan premium reveal from-right">
        <div class="plan-price">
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
        </div>
        <div class="plan-what">
          <p class="plan-ticks-head">Everything in Free, and</p>
          ${list(PLAN_HIGHLIGHTS.premium)}
        </div>
        <button class="btn primary big" type="button" data-auth="signup">Try Premium free for ${PRICE.trialDays} days</button>
      </div>
    </div>`;
}

function pricing(): string {
  return `
    <section class="site-section site-section-alt" id="pricing">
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
    ['Is it free?', `Yes, the free plan stays free: Alpe d’Huez, the Lake Annecy route, five landscape loops, hill climb races on Alpe d’Huez and three climbs on those loops, January to March of your first Career season, four training plans, the FTP test, and your rides, climbs and calendar in Analytics. Premium unlocks everything for ${money(PRICE.launchMonthly)} a month or ${money(PRICE.launchYearly)} a year at launch.`],
    ['Are the climbs really the real roads?', 'Yes. The road follows the real road line from OpenStreetMap, and each kilometre’s gradient comes from the climb’s published profile. The sources are named for every climb. The world around the road is low-poly, so it runs on an ordinary laptop.'],
    ['What do I need?', 'A smart trainer, and Chrome or Edge on a Mac or Windows computer with Bluetooth. There is nothing to install.'],
    ['Which trainers work?', 'Trainers that speak Bluetooth FTMS, which most smart trainers from the last few years do, including Wahoo, Elite, Saris, Garmin and Tacx. Older Tacx trainers that use FE-C over Bluetooth connect too. A trainer that only speaks ANT+ will not appear.'],
    ['Does it work on a phone or tablet?', 'Not yet. CycleBuddy is made for Chrome or Edge on a Mac or Windows computer. iPhone and iPad browsers can’t connect to a trainer over Bluetooth.'],
    ['How do I cancel, and what happens to my rides?', 'Cancel any time in your account. Premium stays until the end of the period you paid for. Your rides and analytics stay on your account and your Career season waits where you left it; only what is in Premium locks until you come back. You keep the jersey and bike you have on until you change them.'],
    ['Can I get a refund?', `Yes. Write to us within ${PRICE.refundDays} days of a payment and we refund it in full.`],
    ['Can I put my rides on Strava or Garmin?', 'Yes. Download any ride as a FIT file under Analytics, Rides, then upload it on Strava or Garmin Connect.'],
  ];
  return `
    <section class="site-section" id="faq">
      <div class="site-wrap faq-center">
        <p class="eyebrow reveal">FAQ</p>
        <h2 class="reveal">Questions before you ride</h2>
        <div class="faq">${items.map(([q, a]) => `<details class="reveal"><summary><span>${esc(q)}</span><i aria-hidden="true"></i></summary><p>${esc(a)}</p></details>`).join('')}</div>
        <p class="faq-more reveal">Something else? Write to <a href="mailto:${BUSINESS.email}">${BUSINESS.email}</a></p>
      </div>
    </section>`;
}

/**
 * The weekly email, at the bottom of the homepage: an address and a button. home.ts sends it to
 * /api/newsletter (server/index.js), which keeps the address and when it was given.
 */
function newsletter(): string {
  return `
    <section class="site-section site-section-alt news-band" id="newsletter">
      <div class="site-wrap news-inner">
        <div class="news-copy">
          <p class="eyebrow reveal">Weekly email</p>
          <h2 class="reveal">What’s new, every week</h2>
          <p class="section-lead reveal">The new climbs and routes, what changed in the game, and what is coming next. One short email a week.</p>
        </div>
        <form class="news-form reveal from-right" id="news-form">
          <label class="sr-only" for="news-email">Your email</label>
          <div class="news-row">
            <input id="news-email" name="email" type="email" autocomplete="email" placeholder="Your email" maxlength="120" required />
            <button class="btn primary big" type="submit">Sign me up</button>
          </div>
          <p class="news-note" id="news-note" aria-live="polite">One email a week and nothing else. Unsubscribe in one click from any email. We never share your address (<a href="/privacy">Privacy Policy</a>).</p>
        </form>
      </div>
    </section>`;
}

export function finalCall(): string {
  return `
    <section class="cta-band">
      <div class="site-wrap cta-inner">
        <div class="reveal from-left">
          <h2>Your first climb is free</h2>
          <p class="section-lead">Create an account, pair your trainer, and ride Alpe d’Huez tonight.</p>
        </div>
        <div class="hero-actions reveal from-right" id="cta-actions"></div>
      </div>
    </section>`;
}
