import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { REAL_CLIMBS } from '../src/routes/real/data';
import { realRouteIds } from '../src/routes/real/loops';
import { RACES } from '../src/career/calendar';
import { TEAMS, teamsIn } from '../src/career/teams';
import { playerKitById } from '../src/game/playerKits';
import { careerMain } from '../src/site/careerPage';
import { HERO_JERSEYS, HERO_STILL_WIDTHS, homeMain } from '../src/site/homePage';
import { logoOutline, LOGO_OUTLINE } from '../src/site/logoOutline';
import { LEGAL_PAGES } from '../src/site/legal';
import { FREE_CLIMBS, PLAN_FEATURES, PRICE_NOTES } from '../src/site/offer';
import { pricingMain } from '../src/site/pricingPage';
import { siteClimbs, siteRoutes } from '../src/site/roadsView';
import { trainingMain } from '../src/site/trainingPage';
import { PLANS } from '../src/training/plans';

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

  it('the free climbs are real climbs', () => {
    for (const id of FREE_CLIMBS) expect(REAL_CLIMBS.some((c) => c.id === id), id).toBe(true);
  });

  it('names no race or rider in its own copy', () => {
    const lines = siteClimbs().map((c) => c.line).join(' ');
    for (const word of ['Tour de France', 'Giro', 'Vuelta', 'Pantani', 'Coppi', 'Merckx', 'Zwift', 'Rouvy']) expect(lines).not.toContain(word);
  });
});

describe('pricing page', () => {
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

  it('moves only transform and opacity as you scroll, so the compositor can run it, but for the zoom', () => {
    const css = readFileSync(path.join(root, 'src/site/site.css'), 'utf8');
    const names = ['intro-near', 'intro-out', 'intro-fade', 'intro-rise', 'intro-nav', 'intro-cue-out', 'reveal-in', 'bars-rise'];
    for (const name of names) {
      const props = animated(css, name);
      expect(props.length, name).toBeGreaterThan(0);
      for (const prop of props) expect(['transform', 'opacity'], `${name}: ${prop}`).toContain(prop);
    }
    // Past 6 times the zoom moves one number that sizes the logo's box (redrawn sharp each frame),
    // and the two layers hand over by visibility.
    expect(animated(css, 'intro-zoom')).toEqual(['--zoom']);
    expect(animated(css, 'intro-hide')).toEqual(['visibility']);
    expect(animated(css, 'intro-show')).toEqual(['visibility']);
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
    expect(drawn).toHaveLength(teamsIn('world').length);
    for (const img of drawn) expect(img).toMatch(/alt="".*loading="lazy"/);
    for (const team of teamsIn('world')) expect(html, team.id).toContain(`/${team.id}.webp`);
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
