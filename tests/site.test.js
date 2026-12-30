import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { REAL_CLIMBS } from '../src/routes/real/data';
import { realRouteIds } from '../src/routes/real/loops';
import { RACES } from '../src/career/calendar';
import { TEAMS } from '../src/career/teams';
import { playerKitById } from '../src/game/playerKits';
import { careerMain } from '../src/site/careerPage';
import { HERO_JERSEYS, HERO_STILL_WIDTHS, homeMain } from '../src/site/homePage';
import { logoOutline, LOGO_OUTLINE } from '../src/site/logoOutline';
import { LEGAL_PAGES, legalMain } from '../src/site/legal';
import { analyticsMain, planSeries } from '../src/site/analyticsPage';
import { EXAMPLE_LOAD, seriesOf } from '../src/site/exampleLoad';
import { EXAMPLE_FTP, EXAMPLE_WEIGHT, exampleDays, exampleRider } from '../src/site/exampleRider';
import { ANALYTICS_PAGES, analyticsHtml } from '../src/analytics/view';
import { FREE_ANALYTICS, FREE_BIKES, FREE_CLIMBS, FREE_KITS, FREE_LOOPS, FREE_PLANS, FREE_RACES, FREE_ROUTES, PLAN_FEATURES, PRICE_NOTES } from '../src/site/offer';
import { ensureHillClimbRoads, hillClimbs } from '../src/game/hillClimbs';
import { ROUTES } from '../src/routes/definitions';
import { loopStats, routeStats } from '../src/routes/real/loops';
import { RETIRED_ROUTES } from '../src/routes/regions';
import { brandSpec } from '../src/world/bikes';
import { pricingMain } from '../src/site/pricingPage';
import { siteClimbs, siteRoutes } from '../src/site/roadsView';
import { trainingMain } from '../src/site/trainingPage';
import { planById, PLANS } from '../src/training/plans';

// The homepage's real climbs and routes (src/site): data in step with the game.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('homepage roads', () => {
  it('siteRoads.json is in step with the real roads', () => {
    // Throws (exit 1) when the file differs from what scripts/site-roads.mjs would write.
    execFileSync(process.execPath, [path.join(root, 'scripts/site-roads.mjs'), '--check'], { stdio: 'pipe' });
  });

  it('shows every real climb, each with its own line and its road from foot to summit', () => {
    const shown = siteClimbs().map((c) => c.id);
    expect([...shown].sort()).toEqual(REAL_CLIMBS.map((c) => c.id).sort());
    for (const c of siteClimbs()) {
      expect(c.line.length, c.id).toBeGreaterThan(40);
      expect(c.outline.length, c.id).toBeGreaterThan(100);
      // Not the track's way up and back down: the rider dot on the map follows the profile, foot to summit.
      const o = c.outline;
      expect(Math.hypot(o[0] - o[o.length - 2], o[1] - o[o.length - 1]), c.id).toBeGreaterThan(200);
    }
  });

  it('shows a climb with a long run-in from its timed start', () => {
    const data = REAL_CLIMBS.find((c) => c.id === 'covadonga-cangas');
    const shown = siteClimbs().find((c) => c.id === 'covadonga-cangas');
    expect(shown.lengthKm).toBeCloseTo(data.lengthKm - data.timedFromKm, 6);
    expect(shown.kmGrades).toEqual(data.kmGrades.slice(data.timedFromKm));
    expect(shown.gain).toBe(shown.summitElevation - shown.startElevation);
    expect(shown.avgGrade).toBe(7.2);
  });

  it('shows every real route with its road and profile', () => {
    const shown = siteRoutes();
    expect(shown.map((r) => r.id).sort()).toEqual(realRouteIds().sort());
    for (const r of shown) {
      expect(r.outline.length, r.id).toBeGreaterThan(100);
      expect(r.profile.length, r.id).toBeGreaterThan(100);
    }
  });

  it('names no race or rider in its own copy', () => {
    const lines = siteClimbs().map((c) => c.line).join(' ');
    for (const word of ['Tour de France', 'Giro', 'Vuelta', 'Pantani', 'Coppi', 'Merckx', 'Zwift', 'Rouvy']) expect(lines).not.toContain(word);
  });
});

describe('pricing page', () => {
  it('names everything in the free plan as the game does', () => {
    const free = (what) => {
      const row = PLAN_FEATURES.flatMap((group) => group.rows).find((r) => r.what === what);
      return String(row.free).replace(/’/g, "'");
    };
    const loop = (id) => (RETIRED_ROUTES.has(id) ? undefined : ROUTES.find((r) => r.id === id)?.name ?? loopStats(id)?.name);
    const lists = [
      ['Real climbs', FREE_CLIMBS, (id) => siteClimbs().find((c) => c.id === id)?.name],
      ['Real routes', FREE_ROUTES, (id) => routeStats(id)?.name],
      ['Landscape loops', FREE_LOOPS, loop],
      ['Training plans', FREE_PLANS, (id) => planById(id)?.name],
      ['Jerseys', FREE_KITS, (id) => playerKitById(id)?.name],
    ];
    for (const [what, ids, name] of lists) for (const id of ids) {
      expect(name(id), id).toBeTruthy();
      expect(free(what), id).toContain(name(id));
    }
    for (const id of FREE_BIKES) expect(free('Frames and wheels').toUpperCase()).toContain(brandSpec(id).name);
    for (const id of FREE_ANALYTICS) expect(ANALYTICS_PAGES).toContain(id);
  });

  it('names every Hill climb race on the free roads', async () => {
    await ensureHillClimbRoads();
    const roads = [...FREE_CLIMBS, ...FREE_ROUTES, ...FREE_LOOPS];
    const races = hillClimbs().filter(({ route, climb }) => roads.includes(route.def.id) && !climb.sideOf).map(({ climb }) => climb);
    expect(races.map((c) => c.id).sort()).toEqual([...FREE_RACES].sort());
    const row = PLAN_FEATURES.flatMap((group) => group.rows).find((r) => r.what.startsWith('Hill climb races'));
    for (const c of races) expect(String(row.free).replace(/’/g, "'")).toContain(c.name);
  }, 60000);

  it('compares every feature and says how paying works', () => {
    const html = pricingMain();
    const rows = PLAN_FEATURES.flatMap((group) => group.rows);
    expect((html.match(/<th scope="row">/g) ?? []).length).toBe(rows.length);
    for (const row of rows) expect(html).toContain(row.what.replace(/&/g, '&amp;'));
    for (const note of PRICE_NOTES) expect(html).toContain(note.title);
    // A feature in Free is in Premium too.
    for (const row of rows) if (row.free) expect(row.premium, row.what).toBeTruthy();
  });
});

describe('weekly email', () => {
  it('the climbs and the routes say new ones come every week, and point to the sign-up', () => {
    const html = homeMain();
    for (const id of ['climbs', 'routes']) {
      const section = html.slice(html.indexOf(`id="${id}"`), html.indexOf('</section>', html.indexOf(`id="${id}"`)));
      expect(section, id).toMatch(/class="weekly-new[^"]*"[^]*every week[^]*href="#newsletter"/);
    }
  });

  it('the homepage ends with the sign-up form, and the Privacy Policy covers it', () => {
    const html = homeMain();
    expect(html).toContain('id="newsletter"');
    expect(html).toMatch(/<form class="news-form[^"]*" id="news-form">[^]*type="email"[^]*required[^]*href="\/privacy"/);
    const privacy = LEGAL_PAGES.find((p) => p.slug === 'privacy');
    expect(privacy?.body()).toMatch(/weekly email/);
  });
});

describe('legal pages', () => {
  const body = (slug) => LEGAL_PAGES.find((p) => p.slug === slug).body();
  it('Privacy says what the GDPR asks for', () => {
    for (const title of ['Who is responsible', 'What we collect and why', 'Who gets your data', 'Data outside the EU', 'How long we keep it', 'Your rights', 'Children']) {
      expect(body('privacy'), title).toContain(`<h2>${title}</h2>`);
    }
  });

  it('Cookies lists everything the game stores in the browser', () => {
    const files = execFileSync('git', ['grep', '-hoE', "(KEY|STORE|cookieName|key) = '(cb[-_]|cyclebuddy-)[a-z_-]+'", '--', 'src', 'server'], { cwd: root, encoding: 'utf8' });
    const names = [...files.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(5);
    // (`cb-play-as` is the switch on the developer's own computer: no player's browser ever has it.)
    for (const name of names) if (name !== 'cb-play-as') expect(body('cookies'), name).toContain(name);
  });

  it('a long page lists its sections, each link to a heading', () => {
    const html = legalMain(LEGAL_PAGES.find((p) => p.slug === 'terms'));
    const links = [...html.matchAll(/href="#(s\d+)"/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(15);
    for (const id of links) expect(html).toContain(`<h2 id="${id}">`);
  });
});

describe('hero still', () => {
  it('every width the homepage asks for is in public/site', () => {
    const html = homeMain();
    for (const w of HERO_STILL_WIDTHS) {
      expect(existsSync(path.join(root, `public/site/hero-giau-${w}.webp`)), String(w)).toBe(true);
      expect(html).toContain(`/site/hero-giau-${w}.webp ${w}w`);
    }
  });

  it('its riders wear jerseys the game has, each once', () => {
    expect(new Set(HERO_JERSEYS).size).toBe(HERO_JERSEYS.length);
    for (const id of HERO_JERSEYS) expect(playerKitById(id), id).toBeDefined();
  });

  it('the climbs list shows every climb the same way, with no Free tag', () => {
    const html = homeMain();
    const section = html.slice(html.indexOf('id="climbs"'), html.indexOf('</section>', html.indexOf('id="climbs"')));
    expect(section).not.toMatch(/>Free</);
  });
});

describe('the way in', () => {
  it('holds the hero and the numbers strip under the logo, with a Scroll button', () => {
    const html = homeMain();
    const pin = html.slice(html.indexOf('class="intro-pin"'), html.indexOf('class="intro-end"'));
    expect(pin).toContain('class="hero"');
    expect(pin).toContain('class="numbers"');
    expect(pin).toContain('class="intro-dark"');
    expect(pin).toContain('class="intro-mark"');
    expect(pin).toMatch(/<button class="intro-cue" type="button" data-intro-skip>/);
    expect(html).toMatch(/class="intro" id="intro" style="--logo: url\('[^']+'\)"/);
  });

  // The properties one @keyframes block animates.
  const animated = (css, name) => {
    const at = css.indexOf(`@keyframes ${name} `);
    expect(at, name).toBeGreaterThan(-1);
    let depth = 0;
    let end = css.indexOf('{', at);
    for (; end < css.length; end++) {
      if (css[end] === '{') depth++;
      if (css[end] === '}' && --depth === 0) break;
    }
    const inner = css.slice(css.indexOf('{', at) + 1, end);
    return [...new Set([...inner.matchAll(/((?:--)?[a-z][a-z0-9-]*)\s*:/g)].map((m) => m[1]))];
  };

  it('moves only transform and opacity as you scroll, so the compositor can run it while the page is still loading', () => {
    const css = readFileSync(path.join(root, 'src/site/site.css'), 'utf8');
    const names = ['intro-zoom', 'intro-stage-1', 'intro-stage-2', 'intro-stage-3', 'intro-stage-4', 'intro-stage-5', 'intro-out', 'intro-fade', 'intro-rise', 'intro-nav', 'intro-cue-out', 'reveal-in', 'bars-rise'];
    for (const name of names) {
      const props = animated(css, name);
      expect(props.length, name).toBeGreaterThan(0);
      for (const prop of props) expect(['transform', 'opacity'], `${name}: ${prop}`).toContain(prop);
    }
    // Every stage of the zoom is on before the one under it goes off, so the page never shows through.
    const stage = (n) => {
      const line = css.split('\n').find((l) => l.startsWith(`@keyframes intro-stage-${n} `));
      return [...line.matchAll(/([\d.]+)%(?:, ([\d.]+)%)? \{ opacity: 1; \}/g)].map((m) => [Number(m[1]), Number(m[2] ?? m[1])])[0];
    };
    for (let n = 1; n < 5; n++) expect(stage(n + 1)[0], `stage ${n + 1}`).toBeLessThan(stage(n)[1]);
    expect(stage(5)[1]).toBe(100);
    expect((homeMain().match(/class="intro-stage"/g) ?? []).length).toBe(5);
  });

  it('cuts the letters out of the dark from the logo file itself', () => {
    // Ten letters, each opened with an absolute move so they can follow one another.
    expect(LOGO_OUTLINE.match(/(^| )M /g)).toHaveLength(10);
    expect(logoOutline('<path d="m 1,2 3,4 z" /><path d="m 5,6 c 1,1 2,2 3,3 z" />')).toBe('M 1,2 l 3,4 z M 5,6 c 1,1 2,2 3,3 z');
    const html = homeMain();
    expect(html).toContain(`<path id="intro-cut" d="M-1000-1000H1210V1030H-1000Z ${LOGO_OUTLINE}"/>`);
    expect(html).toContain('<use href="#intro-cut"/>');
  });
});

describe('career page', () => {
  it('lists every race of the season once, and every team by its kit, without team names', () => {
    const html = careerMain();
    expect((html.match(/<li class="cr-race /g) ?? []).length).toBe(RACES.length);
    for (const race of RACES) expect(html, race.id).toContain(race.name);
    expect((html.match(/class="cr-kit( drawn)?"/g) ?? []).length).toBe(TEAMS.length);
    for (const team of TEAMS) expect(html, team.id).not.toContain(`>${team.name}<`);
  });

  it('shows the World Tour in its drawn kits, loaded only when they come into view', () => {
    const html = careerMain();
    const drawn = html.match(/<img class="cr-kit drawn"[^>]*>/g) ?? [];
    expect(drawn).toHaveLength(TEAMS.length);
    for (const img of drawn) expect(img).toMatch(/alt="".*loading="lazy"/);
    for (const team of TEAMS) expect(html, team.id).toContain(`/${team.id}.webp`);
  });
});

describe('training page', () => {
  it('the workout explorer offers every plan and the zones list every zone', () => {
    const html = trainingMain();
    expect(html).toContain('id="try"');
    for (const plan of PLANS) expect(html, plan.id).toContain(`<option value="${plan.id}"`);
    expect((html.match(/data-zone="/g) ?? []).length).toBe(8);
  });
});

describe('analytics page', () => {
  const now = new Date(2026, 11, 30, 20);

  it('exampleLoad.ts holds the load of the example rider\u2019s rides', () => {
    // Different: copy what exampleDays() returns into EXAMPLE_LOAD.
    expect(exampleDays(now)).toEqual(EXAMPLE_LOAD);
  });

  it('every tab opens with the example rider, whole and without a gap', () => {
    const rider = exampleRider(now);
    expect(rider.rides.every((ride) => new Date(ride.startedAt) <= now)).toBe(true);
    for (const page of ANALYTICS_PAGES) {
      const state = { page, sortKey: 'date', sortDesc: true, kind: 'all', year: 2026, month: 11, day: null, segmentId: 'all', routeId: '', range: '3m', volume: 'time', now };
      const html = analyticsHtml(rider.rides, rider.efforts, state, { ftp: EXAMPLE_FTP, weightKg: EXAMPLE_WEIGHT, samples: new Map(), power: rider.power, profiles: rider.profiles });
      expect(html, page).not.toMatch(/\bundefined\b|\bNaN\b|\bInfinity\b|empty-note|plot-empty/);
    }
    // The page says which tabs are free, from offer.ts.
    expect((analyticsMain().match(/<span class="free">Free<\/span>/g) ?? []).length).toBe(FREE_ANALYTICS.length);
  });

  it('is on the homepage between Training and Your setup', () => {
    const html = homeMain();
    const at = ['training', 'analytics', 'setup'].map((id) => html.indexOf(`<section class="site-section${id === 'analytics' ? ' site-section-alt' : ''}" id="${id}">`));
    expect(at[0]).toBeGreaterThan(-1);
    expect(at[1]).toBeGreaterThan(at[0]);
    expect(at[2]).toBeGreaterThan(at[1]);
    expect(html).toContain('href="/analytics"');
    expect(seriesOf(EXAMPLE_LOAD, now).at(-1).fitness).toBeGreaterThan(20);
  });

  it('the planner starts at the fitness you set, and easing off brings form up', () => {
    const plan = { base: 35, rides: 4, load: 75 };
    const eased = planSeries({ ...plan, ease: true }, now);
    const same = planSeries({ ...plan, ease: false }, now);
    expect(eased).toHaveLength(57);
    expect(eased[0].fitness).toBeCloseTo(35, -1);
    expect(eased.at(-1).form).toBeGreaterThan(same.at(-1).form + 5);
  });
});
