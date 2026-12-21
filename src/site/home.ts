import { BRAND_LOGO_URL, brandLogo } from '../brand';
import { mulberry32 } from '../util/math';
import type { RiderColors, RiderPose } from '../world/riders';
import { authConfig, currentUser, joinNewsletter, signIn, signInWithGoogle, signOut, signUp, type AccountUser, type AuthConfig } from './auth';
import { climbDetail, homeMain, HERO_CLIMB, HERO_STILL_WIDTHS, routeDetail, seasonStripHtml, TICK } from './homePage';
import { LEGAL_PAGES, legalMain, type LegalPage } from './legal';
import { BUSINESS } from './offer';
import { pricingMain } from './pricingPage';
import { fmtInt, siteClimbs, siteRoutes, type SiteClimb, type SiteRoute } from './roadsView';
import { bindTrainingCatalog, trainingMain } from './trainingPage';
import './site.css';

interface GoogleIdentity {
  accounts: {
    id: {
      initialize(cfg: { client_id: string; callback: (resp: { credential: string }) => void }): void;
      renderButton(el: HTMLElement, cfg: Record<string, string | number>): void;
    };
  };
}

export type SiteKind = 'home' | 'training' | 'pricing' | 'career' | 'legal';

export async function startSite(kind: SiteKind = 'home', legal?: LegalPage): Promise<void> {
  if (kind === 'training') {
    document.title = 'Training plans · CycleBuddy';
    setDescription('CycleBuddy training plans for every kind of rider. Weeks of workouts for FTP, sweet spot, climbing, sprinting, fondos, triathlon and masters.');
  } else if (kind === 'pricing') {
    document.title = 'Pricing · CycleBuddy';
    setDescription(`CycleBuddy pricing. A free plan that stays free, and Premium for every real climb and route, every landscape, the whole Career season and every training plan.`);
  } else if (kind === 'career') {
    document.title = 'Career · CycleBuddy';
    setDescription('Race a CycleBuddy Career season as team leader: three divisions, a calendar of one-day races, stage races and grand tours, team orders, and contract offers from bigger teams.');
  } else if (kind === 'legal' && legal) {
    document.title = `${legal.title} · CycleBuddy`;
    setDescription(legal.summary);
  } else {
    document.title = 'CycleBuddy: ride the real climbs on your smart trainer';
    setDescription('Indoor cycling in your browser. Ride Alpe d’Huez, the Stelvio, Mont Ventoux, Vršič and more on their real roads, race AI riders, train with plans, and race a season as a team leader. Free plan.');
  }
  document.documentElement.classList.add('site');
  if (kind !== 'home') document.documentElement.classList.add('site-plain');
  if (kind === 'training') document.documentElement.classList.add('site-plans');
  const root = document.getElementById('app') as HTMLElement;
  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  // The Career page needs the career calendar, which pulls in the route builder: only /career loads it.
  const careerPage = kind === 'career' ? await import('./careerPage') : null;
  root.innerHTML = pageHtml(kind, legal, careerPage?.careerMain());
  bindTrainingCatalog(root);
  careerPage?.bindCareerPage(root);
  // Settles once the visitor is past the way in (at once without it).
  const introPassed = kind === 'home' ? bindIntro(root) : Promise.resolve();
  if (kind === 'home') bindHome(root);
  if (kind === 'home') bindNewsletter(root);
  if (kind === 'home' || kind === 'pricing') bindBilling(root);

  let user: AccountUser | null = null;
  let config: AuthConfig = { ready: false, googleClientId: '', message: '' };

  const loadAccount = async (): Promise<'ready' | 'down' | 'unavailable'> => {
    try {
      [config, user] = await Promise.all([authConfig(), currentUser()]);
      return config.ready ? 'ready' : 'unavailable';
    } catch (err) {
      config = {
        ready: false,
        googleClientId: '',
        message: err instanceof Error ? err.message : 'The account server is not running.',
      };
      return 'down';
    }
  };

  const auth = document.getElementById('auth') as HTMLElement;
  const form = document.getElementById('auth-form') as HTMLFormElement;
  let mode: 'signin' | 'signup' = 'signup';

  const paint = () => {
    const nav = document.getElementById('nav-actions') as HTMLElement;
    const actions = [...document.querySelectorAll<HTMLElement>('#hero-actions, #cta-actions')];
    if (user) {
      const riding = `<a class="btn primary big" href="/play">Ride now</a>`;
      nav.innerHTML = `<span class="site-user">${escapeHtml(user.name)}</span><a class="btn primary" href="/play">Ride</a><button class="btn ghost" type="button" data-signout>Sign out</button>`;
      for (const el of actions) el.innerHTML = riding;
    } else {
      nav.innerHTML = `<button class="btn ghost" type="button" data-auth="signin">Sign in</button><button class="btn primary" type="button" data-auth="signup">Start free</button>`;
      for (const el of actions) {
        el.innerHTML = el.id === 'hero-actions'
          ? `<button class="btn primary big" type="button" data-auth="signup">Start free</button><a class="btn ghost big" href="#climbs">See the climbs</a>`
          : `<button class="btn primary big" type="button" data-auth="signup">Start free</button>`;
      }
    }
  };
  // Paint the guest buttons at once; the account check below repaints if someone is signed in.
  paint();

  const setMode = (next: 'signin' | 'signup') => {
    mode = next;
    auth.classList.toggle('signup', next === 'signup');
    const title = document.getElementById('auth-title') as HTMLElement;
    const submit = document.getElementById('auth-submit') as HTMLButtonElement;
    const switcher = document.getElementById('auth-switch') as HTMLButtonElement;
    title.textContent = next === 'signup' ? 'Create your free account' : 'Sign in';
    submit.textContent = next === 'signup' ? 'Create account' : 'Sign in';
    switcher.textContent = next === 'signup' ? 'Already riding? Sign in' : 'New here? Create a free account';
    const password = form.elements.namedItem('password') as HTMLInputElement;
    password.autocomplete = next === 'signup' ? 'new-password' : 'current-password';
    clearError();
  };

  const showAccountStatus = () => {
    const setupNote = document.getElementById('auth-setup') as HTMLElement;
    if (!config.ready && config.message) {
      setupNote.textContent = config.message;
      setupNote.classList.remove('hidden');
    } else setupNote.classList.add('hidden');
  };

  const openAuth = async (next: 'signin' | 'signup') => {
    if (!config.ready) await loadAccount();
    setMode(next);
    showAccountStatus();
    auth.classList.remove('hidden');
    const field = (next === 'signup' ? form.elements.namedItem('name') : form.elements.namedItem('email')) as HTMLInputElement;
    field.focus();
  };

  const closeAuth = () => auth.classList.add('hidden');

  const showError = (message: string) => {
    const el = document.getElementById('auth-error') as HTMLElement;
    el.textContent = message;
  };
  const clearError = () => showError('');

  root.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const authButton = target.closest('[data-auth]');
    if (authButton) void openAuth(authButton.getAttribute('data-auth') === 'signup' ? 'signup' : 'signin');
    if (target.closest('[data-signout]')) {
      void signOut()
        .then(async () => {
          // Leave nothing of this account in the browser for the next person.
          const [{ IndexedDbStorage }, { clearLocalAccountData }] = await Promise.all([
            import('../storage/indexedDb'),
            import('../storage/localOwner'),
          ]);
          await clearLocalAccountData(new IndexedDbStorage());
        })
        .catch((err) => console.error(err))
        .finally(() => {
          user = null;
          paint();
        });
    }
    if (target.closest('[data-close-auth]') || target === auth) closeAuth();
  });

  document.getElementById('auth-switch')?.addEventListener('click', () => setMode(mode === 'signin' ? 'signup' : 'signin'));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeAuth();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void (async () => {
      if (!config.ready) await loadAccount();
      if (!config.ready) {
        showAccountStatus();
        showError(config.message || 'Accounts are not connected yet.');
        return;
      }
      const name = (form.elements.namedItem('name') as HTMLInputElement).value.trim();
      const email = (form.elements.namedItem('email') as HTMLInputElement).value.trim();
      const password = (form.elements.namedItem('password') as HTMLInputElement).value;
      const confirm = (form.elements.namedItem('confirm') as HTMLInputElement).value;
      if (mode === 'signup' && password !== confirm) {
        showError('The two passwords do not match.');
        return;
      }
      const submit = document.getElementById('auth-submit') as HTMLButtonElement;
      submit.disabled = true;
      const run = mode === 'signup' ? signUp(name, email, password) : signIn(email, password);
      void run
        .then(() => {
          location.assign('/play');
        })
        .catch((err: unknown) => {
          showError(err instanceof Error ? err.message : 'Could not sign in.');
          submit.disabled = false;
        });
    })();
  });

  const params = new URLSearchParams(location.search);
  const asked = params.get('auth');
  if (asked === 'signin' || asked === 'signup') {
    void openAuth(asked);
    history.replaceState(null, '', location.pathname);
  }
  watchReveal(root);

  // The API listens only after MongoDB connects, so the first page load can miss it.
  void (async () => {
    for (let attempt = 0; attempt < 8; attempt++) {
      const status = await loadAccount();
      if (status !== 'down') break;
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
    paint();
    if (config.googleClientId) void mountGoogle(config.googleClientId, showError);
  })();

  // The live hero (three.js, the world, a real climb's road and terrain) is a few MB. The page
  // shows a still from the game at once and fades the live world in once it is ready. Phones and
  // reduced motion keep the still.
  // Development only: `/?hero-still=<receiver url>` renders the hero's first frame and posts it
  // there as WebP, to make public/site/hero-giau-*.webp (docs/launch/MARKETING_PAGE.md → Hero still).
  const stillTo = import.meta.env.DEV ? new URLSearchParams(location.search).get('hero-still') : null;
  if (kind === 'home' && (wantsLiveHero() || stillTo)) {
    // Its code and data load at once. Building it (new World) then holds the page's main thread for
    // about two seconds in one piece, and the way in's zoom is redrawn on that thread every frame:
    // so it is built once the logo is on screen (its fade-in runs on beside the build) and the
    // page is not being scrolled, or once the visitor is past the way in, whichever comes first.
    const buildWhen = firstScreenShown().then(() => Promise.race([scrollPause(300), introPassed]));
    afterFirstPaint(() => {
      loadWorld(canvas, stillTo, buildWhen).catch((err: unknown) => console.error('The live hero could not load', err));
    });
  }
}

function setDescription(text: string): void {
  document.querySelector('meta[name="description"]')?.setAttribute('content', text);
}

function wantsLiveHero(): boolean {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (window.innerWidth < 900) return false;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !connection?.saveData;
}

/**
 * The way in (homePage.ts, intro). The motion itself is CSS tied to the scroll (site.css, "The way
 * in"); this adds what CSS can't: "Scroll" rides through it, `.intro-done` once the dark has lifted
 * (the veil stops catching clicks, the nav takes them), a jump past it when the keyboard moves into
 * the hidden first screen, and, in browsers without scroll timelines, --intro-p from the scroll.
 */
function bindIntro(root: HTMLElement): Promise<void> {
  const intro = root.querySelector<HTMLElement>('#intro');
  const pin = intro?.querySelector<HTMLElement>('.intro-pin');
  const end = intro?.querySelector<HTMLElement>('.intro-end');
  const html = document.documentElement;
  if (!intro || !pin || !end || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    html.classList.add('intro-done');
    return Promise.resolve();
  }
  let passed: () => void = () => undefined;
  const introPassed = new Promise<void>((resolve) => {
    passed = resolve;
  });
  // The scroll the first screen is held for: the spacer under it.
  let run = 0;
  const veil = intro.querySelector<HTMLElement>('.intro-veil');
  const measure = () => {
    run = Math.max(0, intro.offsetHeight - pin.offsetHeight);
    if (veil) setZoomDepth(veil);
  };
  measure();
  window.addEventListener('resize', measure);
  const done = () => html.classList.contains('intro-done');
  new IntersectionObserver(([entry]) => {
    if (!entry) return;
    const isDone = !entry.isIntersecting && entry.boundingClientRect.bottom <= 0;
    html.classList.toggle('intro-done', isDone);
    if (isDone) passed();
  }).observe(end);
  intro.querySelector('[data-intro-skip]')?.addEventListener('click', () => {
    window.scrollTo({ top: run, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  document.addEventListener('focusin', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target || done() || target.closest('.intro-cue')) return;
    if (pin.contains(target) || target.closest('.site-nav')) window.scrollTo({ top: run, behavior: 'auto' });
  });
  if (typeof CSS !== 'undefined' && CSS.supports('animation-timeline: scroll()')) return introPassed;
  // No scroll timelines: the same animations, paused, moved by the scroll once a frame.
  const nav = document.querySelector<HTMLElement>('.site-nav');
  let queued = false;
  let last = '';
  const paint = () => {
    queued = false;
    const p = run > 0 ? Math.min(1, Math.max(0, window.scrollY / run)) : 1;
    const value = p.toFixed(4);
    if (value === last) return;
    last = value;
    intro.style.setProperty('--intro-p', value);
    nav?.style.setProperty('--intro-p', value);
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(paint);
  };
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  paint();
  return introPassed;
}

// The b's stem in the logo's own units (viewBox 210 x 30): solid from x 96.95 to 102.7 and from
// y 3.2 down to about 19.5. The zoom aims at its middle (site.css, .intro-zoom transform-origin).
const STEM = { left: 96.95, right: 102.7, top: 3.2, bottom: 19.5, x: 99.83, y: 11.6 };
// Where the zoom steps sit in the zoom (site.css, @keyframes intro-zoom, --z1 to --z15).
// The zoom takes the first ZOOM_END of the run (site.css, .intro-zoom --b); the transform layer
// hands over to the sharp one at HANDOVER times (site.css, @keyframes intro-near).
const ZOOM_END = 0.646;
const HANDOVER = 6;
const ZOOM_STEPS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1];

/**
 * How deep the way in zooms: far enough that the b's stem covers the whole screen, with a little
 * to spare, so the dark goes past the edges instead of fading. Wider screens need more (a laptop
 * about 65, 2560 px wide about 100). Each step is that depth to the power (its place)^1.7: slow
 * at first, then faster and faster.
 */
function setZoomDepth(veil: HTMLElement): void {
  const w = veil.clientWidth;
  const h = veil.clientHeight;
  if (!w || !h) return;
  // --logo-w is registered as a length (site.css), so it reads back in pixels; the same sum as a fallback.
  let logoW = parseFloat(getComputedStyle(veil).getPropertyValue('--logo-w'));
  if (!(logoW > 0)) logoW = window.innerWidth <= 560 ? window.innerWidth * 0.8 : Math.min(980, Math.max(250, window.innerWidth * 0.6));
  const unit = logoW / 210;
  const ox = w / 2 + (STEM.x - 105) * unit;
  const oy = h / 2 + (STEM.y - 15) * unit;
  const depth = 1.06 * Math.max(
    (w - ox) / ((STEM.right - STEM.x) * unit),
    ox / ((STEM.x - STEM.left) * unit),
    oy / ((STEM.y - STEM.top) * unit),
    (h - oy) / ((STEM.bottom - STEM.y) * unit),
  );
  ZOOM_STEPS.forEach((place, i) => veil.style.setProperty(`--z${i + 1}`, (depth ** (place ** 1.7)).toFixed(3)));
  // Where in the run the zoom reaches HANDOVER times: depth^(place^1.7) = HANDOVER.
  const place = (Math.log(HANDOVER) / Math.log(depth)) ** (1 / 1.7);
  veil.style.setProperty('--hand', (place * ZOOM_END).toFixed(4));
}

function watchReveal(root: ParentNode): void {
  const nodes = [...root.querySelectorAll<HTMLElement>('.reveal')];
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || typeof IntersectionObserver === 'undefined') {
    for (const node of nodes) node.classList.add('in');
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in');
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.12 },
  );
  for (const node of nodes) observer.observe(node);
}

/** Premium's monthly/yearly switch (homePage.ts, pricePlans). */
function bindBilling(root: HTMLElement): void {
  root.querySelector('.billing')?.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-billing]') : null;
    if (!button) return;
    const which = button.dataset.billing;
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-billing]')) b.setAttribute('aria-pressed', String(b === button));
    for (const el of root.querySelectorAll<HTMLElement>('[data-show]')) el.hidden = el.dataset.show !== which;
  });
}

/** The weekly email form: sends the address, then says where the email will go, or what went wrong. */
function bindNewsletter(root: HTMLElement): void {
  const form = root.querySelector<HTMLFormElement>('#news-form');
  const input = form?.querySelector<HTMLInputElement>('input[name="email"]');
  const note = form?.querySelector<HTMLElement>('#news-note');
  const button = form?.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (!form || !input || !note || !button) return;
  const plain = note.innerHTML;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = input.value.trim();
    if (!email) return;
    button.disabled = true;
    note.classList.remove('error');
    note.innerHTML = plain;
    try {
      await joinNewsletter(email);
      form.innerHTML = `<p class="news-done" role="status" tabindex="-1">${TICK}<span>You’re on the list. The weekly email will come to <b>${escapeHtml(email)}</b>.</span></p>`;
      form.querySelector<HTMLElement>('.news-done')?.focus();
    } catch (err) {
      note.classList.add('error');
      note.textContent = err instanceof Error && err.message ? err.message : 'Could not sign you up. Please try again.';
      button.disabled = false;
    }
  });
}

/** The climb and route pickers, the profile readout and rider, the season strip. */
function bindHome(root: HTMLElement): void {
  const climbs = siteClimbs();
  const routes = siteRoutes();
  const climbPanel = root.querySelector<HTMLElement>('#climb-detail');
  const routePanel = root.querySelector<HTMLElement>('#route-detail');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const tabs = (list: Element | null, attr: string, show: (id: string) => void) => {
    if (!list) return;
    const buttons = () => [...list.querySelectorAll<HTMLButtonElement>(`[${attr}]`)];
    const select = (button: HTMLButtonElement, focus: boolean) => {
      for (const b of buttons()) {
        b.setAttribute('aria-selected', String(b === button));
        b.tabIndex = b === button ? 0 : -1;
      }
      if (focus) button.focus();
      button.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
      show(button.getAttribute(attr) ?? '');
    };
    for (const b of buttons()) b.tabIndex = b.getAttribute('aria-selected') === 'true' ? 0 : -1;
    list.addEventListener('click', (event) => {
      const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>(`[${attr}]`) : null;
      if (button) select(button, false);
    });
    list.addEventListener('keydown', (event) => {
      const e = event as KeyboardEvent;
      const all = buttons();
      const at = all.indexOf(document.activeElement as HTMLButtonElement);
      if (at < 0) return;
      const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      select(all[(at + step + all.length) % all.length], true);
    });
  };

  // A climb's rider takes about 12 s from foot to summit; a route's about 24 s round the loop.
  const rideClimb = (panel: HTMLElement, c: SiteClimb) => {
    const total = c.kmGrades.length - 1 + c.lastKmLength;
    const pieces = [...panel.querySelectorAll<SVGPathElement>('.climb-profile [data-km]')];
    return bindRide(panel, c.outline, 12, reduce, (f) => {
      const km = f * total;
      const i = Math.min(c.kmGrades.length - 1, Math.floor(km));
      pieces.forEach((piece, k) => piece.classList.toggle('on', k === i));
      return [`km ${km.toFixed(1)}`, `${c.kmGrades[i].toFixed(1)} %`];
    });
  };
  const rideRoute = (panel: HTMLElement, r: SiteRoute) =>
    bindRide(panel, r.outline, 24, reduce, (f) => {
      const p = r.profile;
      const at = f * (p.length - 1);
      const i = Math.min(p.length - 2, Math.floor(at));
      const h = p[i] + (p[i + 1] - p[i]) * (at - i);
      return [`km ${(f * r.lengthKm).toFixed(1)}`, `${fmtInt(h)} m`];
    });

  // One panel (climbs or routes): draws the chosen road, its profile at the width it is shown at,
  // and draws it again when that width changes by more than a little (a window resized, a phone turned).
  const panel = <T extends { id: string }>(el: HTMLElement | null, list: T[], tabPrefix: string, html: (item: T, w: number, h: number) => string, ride: (el: HTMLElement, item: T) => () => void) => {
    if (!el || !list[0]) return (_id: string) => {};
    let current = list[0];
    let width = 720;
    let height = 240;
    let stop: (() => void) | null = null;
    // The profile's frame: its size comes from the page's layout, not from the drawing in it
    // (up to 2000 px wide: the page's column is 2200 px on the widest screens).
    const frame = () => el.querySelector<HTMLElement>('.rp-profile .rp-body');
    const shownWidth = () => Math.round(Math.max(280, Math.min(2000, frame()?.clientWidth || 720)));
    const shownHeight = () => Math.round(Math.max(150, Math.min(400, frame()?.clientHeight || 240)));
    const draw = (item: T, animate: boolean) => {
      current = item;
      stop?.();
      width = shownWidth();
      height = shownHeight();
      el.innerHTML = html(item, width, height);
      // The frame can change once the new panel is laid out (the first draw): measure again.
      if (Math.abs(shownWidth() - width) > 4 || Math.abs(shownHeight() - height) > 4) {
        width = shownWidth();
        height = shownHeight();
        el.innerHTML = html(item, width, height);
      }
      el.setAttribute('aria-labelledby', `${tabPrefix}${item.id}`);
      if (animate) replay(el);
      stop = ride(el, item);
    };
    draw(current, false);
    let timer = 0;
    new ResizeObserver(() => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (Math.abs(shownWidth() - width) / width > 0.04 || Math.abs(shownHeight() - height) > 6) draw(current, false);
      }, 150);
    }).observe(el);
    return (id: string) => {
      const item = list.find((entry) => entry.id === id);
      if (item) draw(item, true);
    };
  };
  const showClimb = panel(climbPanel, climbs, 'climb-tab-', climbDetail, rideClimb);
  tabs(root.querySelector('#climbs .picker-strip'), 'data-climb', showClimb);
  const showRoute = panel(routePanel, routes, 'route-tab-', routeDetail, rideRoute);
  tabs(root.querySelector('#routes .picker-strip'), 'data-route', showRoute);

  for (const el of root.querySelectorAll<HTMLElement>('.picker')) bindPicker(el, reduce);

  // The season strip needs the career calendar, which pulls in the route builder: load it after the page is up.
  afterFirstPaint(() => {
    void import('../career/calendar').then(({ RACES }) => {
      const strip = root.querySelector('#season-strip');
      const byMonth = new Map<number, { name: string; level: string }[]>();
      for (const race of RACES) {
        const list = byMonth.get(race.month) ?? [];
        list.push({ name: race.name, level: race.level });
        byMonth.set(race.month, list);
      }
      const perMonth = [...byMonth].sort((a, b) => a[0] - b[0]).map(([month, races]) => ({ month, races }));
      if (strip) strip.innerHTML = seasonStripHtml(perMonth);
      for (const el of root.querySelectorAll('[data-count="races"]')) el.textContent = String(RACES.length);
    });
  });
}

/**
 * A sideways picker (homePage.ts, picker): the arrows scroll it most of a width at a time and
 * switch off at either end, and the strip fades at an edge with more beyond it.
 */
function bindPicker(el: HTMLElement, reduce: boolean): void {
  const strip = el.querySelector<HTMLElement>('.picker-strip');
  const back = el.querySelector<HTMLButtonElement>('[data-step="-1"]');
  const on = el.querySelector<HTMLButtonElement>('[data-step="1"]');
  if (!strip) return;
  const update = () => {
    const atStart = strip.scrollLeft <= 2;
    const atEnd = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 2;
    if (back) back.disabled = atStart;
    if (on) on.disabled = atEnd;
    strip.classList.toggle('more-before', !atStart);
    strip.classList.toggle('more-after', !atEnd);
    el.classList.toggle('fits', atStart && atEnd);
  };
  el.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-step]') : null;
    if (!button) return;
    strip.scrollBy({ left: Number(button.dataset.step) * strip.clientWidth * 0.8, behavior: reduce ? 'auto' : 'smooth' });
  });
  strip.addEventListener('scroll', update, { passive: true });
  new ResizeObserver(update).observe(strip);
  update();
}

/** Plays the panel's swap animation again (the new road draws itself). */
function replay(panel: HTMLElement): void {
  panel.classList.remove('swap');
  void panel.offsetWidth;
  panel.classList.add('swap');
}

/**
 * A road's profile and its outline from above, tied together: a rider dot rides both while the
 * panel is on screen, and pointing at the profile or the map moves it there. The profile's x is
 * distance (read off its `.pline`), and the outline's points are evenly spaced along the road, so
 * one fraction of the way places the dot on both. `read` fills the readout for a fraction and
 * lights what goes with it. Returns a stop function for when the road changes.
 */
function bindRide(panel: HTMLElement, outline: number[], seconds: number, reduce: boolean, read: (f: number) => [string, string]): () => void {
  const svg = panel.querySelector<SVGSVGElement>('.climb-profile, .route-profile');
  const line = svg?.querySelector<SVGPathElement>('.pline');
  const rider = svg?.querySelector<SVGGElement>('.prider');
  const map = panel.querySelector<SVGSVGElement>('.road-outline');
  const mapRider = map?.querySelector<SVGGElement>('.o-rider');
  const kmLabel = panel.querySelector<HTMLElement>('[data-readout-km]');
  const valueLabel = panel.querySelector<HTMLElement>('[data-readout-value]');
  if (!svg || !line || !rider) return () => {};
  const nums = (line.getAttribute('d')?.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const xs = nums.filter((_, i) => i % 2 === 0);
  const ys = nums.filter((_, i) => i % 2 === 1);
  const x0 = xs[0];
  const span = xs[xs.length - 1] - x0;
  const lineY = (x: number) => {
    let i = 1;
    while (i < xs.length - 1 && xs[i] < x) i++;
    const t = xs[i] === xs[i - 1] ? 0 : (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
    return ys[i - 1] + (ys[i] - ys[i - 1]) * Math.max(0, Math.min(1, t));
  };
  const n = outline.length / 2 - 1;
  const show = (fraction: number) => {
    const f = Math.max(0, Math.min(1, fraction));
    const x = x0 + f * span;
    rider.setAttribute('transform', `translate(${x.toFixed(1)} ${lineY(x).toFixed(1)})`);
    if (mapRider && n > 0) {
      const at = f * n;
      const i = Math.min(n - 1, Math.floor(at));
      const t = at - i;
      const mx = outline[2 * i] + (outline[2 * i + 2] - outline[2 * i]) * t;
      const my = outline[2 * i + 1] + (outline[2 * i + 3] - outline[2 * i + 1]) * t;
      mapRider.setAttribute('transform', `translate(${mx.toFixed(1)} ${my.toFixed(1)})`);
    }
    const [km, value] = read(f);
    if (kmLabel) kmLabel.textContent = km;
    if (valueLabel) valueLabel.textContent = value;
  };
  let pointer: number | null = null;
  let fraction = 0;
  const point = (f: number) => {
    pointer = f;
    show(f);
  };
  const leave = () => {
    if (pointer !== null) fraction = pointer;
    pointer = null;
  };
  const onProfile = (event: PointerEvent) => {
    const b = svg.getBoundingClientRect();
    const x = ((event.clientX - b.left) / b.width) * svg.viewBox.baseVal.width;
    point(Math.max(0, Math.min(1, (x - x0) / span)));
  };
  svg.addEventListener('pointermove', onProfile);
  svg.addEventListener('pointerdown', onProfile);
  svg.addEventListener('pointerleave', leave);
  if (map && n > 0) {
    // On the map: the nearest point of the road to the pointer.
    const onMap = (event: PointerEvent) => {
      const m = map.getScreenCTM();
      if (!m) return;
      const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(m.inverse());
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i <= n; i++) {
        const d = (outline[2 * i] - p.x) ** 2 + (outline[2 * i + 1] - p.y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      point(best / n);
    };
    map.addEventListener('pointermove', onMap);
    map.addEventListener('pointerdown', onMap);
    map.addEventListener('pointerleave', leave);
  }
  show(0);
  if (reduce) return () => {};
  let visible = false;
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false;
  });
  observer.observe(panel);
  let raf = 0;
  let last = performance.now();
  // Then a short pause at the finish before it starts again.
  const tick = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (visible && pointer === null) {
      fraction += dt / seconds;
      if (fraction > 1.12) fraction = 0;
      show(Math.min(1, fraction));
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(raf);
    observer.disconnect();
  };
}

function pageHtml(kind: SiteKind, legal?: LegalPage, careerHtml?: string): string {
  const here = (path: string) => ((kind === 'training' && path === '/training-plans') || (kind === 'pricing' && path === '/pricing') || (kind === 'career' && path === '/career') ? ' aria-current="page"' : '');
  const anchor = (hash: string) => (kind === 'home' ? hash : `/${hash}`);
  const main = kind === 'training' ? trainingMain() : kind === 'pricing' ? pricingMain() : kind === 'career' && careerHtml ? careerHtml : kind === 'legal' && legal ? legalMain(legal) : homeMain();
  return `
    <a class="skip-link" href="#main">Skip to the content</a>
    <div class="site-page">
      <header class="site-nav">
        <a class="brand" href="/" aria-label="CycleBuddy home">${brandLogo()}</a>
        <nav class="site-links" aria-label="Main">
          <a href="${anchor('#climbs')}">Real climbs</a>
          <a href="${anchor('#routes')}">Real routes</a>
          <a href="/career"${here('/career')}>Career</a>
          <a href="/training-plans"${here('/training-plans')}>Training</a>
          <a href="${kind === 'home' ? '#pricing' : '/pricing'}"${here('/pricing')}>Pricing</a>
          <a href="${anchor('#faq')}">FAQ</a>
        </nav>
        <div class="site-nav-actions" id="nav-actions"></div>
      </header>
      <main id="main">${main}</main>
      ${footerHtml()}
    </div>
    <div id="auth" class="auth-layer hidden">
      <div class="auth-card glass" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button class="auth-close" type="button" data-close-auth aria-label="Close">&times;</button>
        <h2 id="auth-title">Sign in</h2>
        <p id="auth-setup" class="auth-setup hidden"></p>
        <div class="google-signin hidden" id="google-signin">
          <span class="btn google" aria-hidden="true"><svg class="google-mark" viewBox="0 0 18 18"><path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"/><path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.964 10.706A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.706V4.962H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.038l3.007-2.332z"/><path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.962L3.964 7.294C4.672 5.163 6.656 3.58 9 3.58z"/></svg>Continue with Google</span>
          <div id="google-slot"></div>
        </div>
        <p class="auth-or hidden" id="auth-or">or</p>
        <form id="auth-form" class="form">
          <label class="auth-name">Name <input name="name" maxlength="40" autocomplete="name" /></label>
          <label>Email <input name="email" type="email" autocomplete="email" required /></label>
          <label>Password <input name="password" type="password" autocomplete="current-password" minlength="8" required /></label>
          <label class="auth-confirm">Confirm password <input name="confirm" type="password" autocomplete="new-password" /></label>
          <p id="auth-error" class="auth-error"></p>
          <button class="btn primary" id="auth-submit" type="submit">Sign in</button>
        </form>
        <p class="auth-terms">By creating an account you agree to the <a href="/terms">Terms</a> and the <a href="/privacy">Privacy Policy</a>.</p>
        <button class="auth-switch" id="auth-switch" type="button">New here? Create a free account</button>
      </div>
    </div>`;
}

function footerHtml(): string {
  const legal = LEGAL_PAGES.map((p) => `<li><a href="/${p.slug}">${p.title}</a></li>`).join('');
  return `
    <footer class="site-footer">
      <div class="site-wrap footer-grid">
        <div class="footer-brand">
          ${brandLogo()}
          <p>Ride the real climbs on your smart trainer, in your browser.</p>
          <p class="footer-real">Roads from OpenStreetMap, gradients from published profiles, terrain from open elevation data. <a href="/credits">Sources and licences</a></p>
        </div>
        <nav aria-label="The game"><p>The game</p><ul>
          <li><a href="/#climbs">Real climbs</a></li><li><a href="/#routes">Real routes</a></li><li><a href="/career">Career</a></li>
          <li><a href="/training-plans">Training plans</a></li><li><a href="/pricing">Pricing</a></li><li><a href="/#faq">FAQ</a></li>
        </ul></nav>
        <nav aria-label="Legal"><p>Legal</p><ul>${legal}</ul></nav>
        <div><p>Contact</p><ul><li><a href="mailto:${BUSINESS.email}">${BUSINESS.email}</a></li></ul></div>
      </div>
      <div class="site-wrap footer-business">
        <span>${escapeHtml(BUSINESS.name)}</span>
        <span>${escapeHtml(BUSINESS.address)}</span>
        <span>Registration no. ${escapeHtml(BUSINESS.registrationNo)}</span>
        <span>Tax no. ${escapeHtml(BUSINESS.taxNo)}</span>
        <span>${escapeHtml(BUSINESS.vat)}</span>
        <span>Map data &copy; OpenStreetMap contributors</span>
      </div>
    </footer>`;
}

async function mountGoogle(clientId: string, showError: (message: string) => void): Promise<void> {
  const wrap = document.getElementById('google-signin');
  const slot = document.getElementById('google-slot');
  const or = document.getElementById('auth-or');
  if (!wrap || !slot) return;
  try {
    await loadScript('https://accounts.google.com/gsi/client');
    const google = (window as unknown as { google?: GoogleIdentity }).google;
    if (!google) throw new Error('Google sign-in did not load.');
    google.accounts.id.initialize({
      client_id: clientId,
      callback: (resp) => {
        void signInWithGoogle(resp.credential)
          .then(() => location.assign('/play'))
          .catch((err: unknown) => showError(err instanceof Error ? err.message : 'Google sign-in failed.'));
      },
    });
    const auth = document.getElementById('auth');
    const authHidden = auth?.classList.contains('hidden') ?? false;
    if (auth && authHidden) {
      auth.style.visibility = 'hidden';
      auth.classList.remove('hidden');
    }
    wrap.classList.remove('hidden');
    const width = Math.max(240, Math.min(400, Math.floor(wrap.clientWidth)));
    if (auth && authHidden) {
      auth.classList.add('hidden');
      auth.style.visibility = '';
    }
    google.accounts.id.renderButton(slot, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      width,
    });
    or?.classList.remove('hidden');
  } catch (err) {
    slot.replaceChildren();
    wrap.classList.add('hidden');
    or?.classList.add('hidden');
    console.error(err);
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load Google sign-in.'));
    document.head.appendChild(script);
  });
}

/**
 * The way in drawn: its logo and the hero still decoded and on screen (at most 3.5 s). Building the
 * world holds the page for a few seconds, and what isn't drawn by then waits until it is done: the
 * visitor would look at a dark screen. The logo's and "Scroll"'s fade-ins need not be over: they
 * run on the compositor, beside the build.
 */
async function firstScreenShown(): Promise<void> {
  const logo = new Image();
  logo.src = BRAND_LOGO_URL;
  const still = document.getElementById('hero-still');
  const decoded = [logo, still].map((img) => (img instanceof HTMLImageElement ? img.decode().catch(() => undefined) : undefined));
  await Promise.race([Promise.all(decoded), new Promise((resolve) => window.setTimeout(resolve, 3500))]);
  // The frame that draws them, and the one after it.
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

/** Settles once the page has not been scrolled for `ms` (at once counted from now). */
function scrollPause(ms: number): Promise<void> {
  return new Promise((resolve) => {
    let timer = 0;
    const done = () => {
      window.removeEventListener('scroll', wait);
      resolve();
    };
    const wait = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(done, ms);
    };
    window.addEventListener('scroll', wait, { passive: true });
    wait();
  });
}

function afterFirstPaint(run: () => void): void {
  requestAnimationFrame(() => {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(run, { timeout: 800 });
    else window.setTimeout(run, 50);
  });
}

/** Where the hero camera sits on the hero climb: the bend of the Free ride "Real climbs" picture. */
const HERO_KM = 5.55;
/** Where it looks: up the bends above. */
const HERO_LOOK_KM = 6.1;

/** The crossfade from the still to the live world (site.css, .hero-still), in seconds. */
const HERO_FADE_S = 1.6;

/**
 * The live hero: the hero climb with riders, behind the page. It opens on exactly the picture of
 * the still (public/site/hero-giau-*.webp): the same camera, the same riders where they start,
 * the whole ground loaded. Camera and riders hold still until the fade from the still is over,
 * then the riders climb and the camera drifts. With `stillTo` (development, `/?hero-still=`) it
 * renders that first frame and posts it there instead: scripts/hero-still.mjs takes it. Remake the
 * still whenever the world's look or the hero's camera changes.
 */
async function loadWorld(canvas: HTMLCanvasElement, stillTo: string | null = null, buildWhen: Promise<unknown> = Promise.resolve()): Promise<void> {
  const [{ World }, { getRoute }, { ensureTrack, realClimbRoute }, { REAL_CLIMB_MAP }, { loadRouteTerrain }, { loadRealObjects }, { preloadPropAssets }, { TEAMS, teamColors }, { BRAND_IDS }] = await Promise.all([
    import('../world/world'),
    import('../routes/route'),
    import('../routes/real/build'),
    import('../routes/real/data'),
    import('../routes/real/terrain'),
    import('../routes/real/objects'),
    import('../world/propAssets'),
    import('../ai/names'),
    import('../world/bikes'),
  ]);
  const climb = REAL_CLIMB_MAP.get(HERO_CLIMB);
  if (!climb) return;
  await ensureTrack(climb.id);
  const route = getRoute(realClimbRoute(climb));
  await Promise.all([loadRouteTerrain(route), preloadPropAssets(), loadRealObjects(route)]);
  // Everything is loaded; building it holds the page (see startSite).
  await buildWhen;
  const anchor = route.wrap(HERO_KM * 1000);
  const world = new World(route, canvas, null, 'high', 'golden', { riderCapacity: 16 });
  // The frame of the Free ride "Real climbs" picture (src/routes/CLAUDE.md): 30 m back down the road,
  // 23 m above it, looking up the bends at km 6.1. It drifts a few metres so the picture breathes.
  world.holdPreview(anchor);
  world.setTrafficEnabled(false);
  const eye = route.place(route.wrap(anchor - 30), 0);
  const aim = route.place(route.wrap(HERO_LOOK_KM * 1000), 0);
  const rightX = -eye.tz;
  const rightZ = eye.tx;
  const frame = (t: number) => {
    const side = Math.sin(t * 0.09) * 5;
    const lift = Math.sin(t * 0.07 + 0.6) * 2;
    world.holdFrame(eye.x + rightX * side, eye.y + 23 + lift, eye.z + rightZ * side, aim.x, aim.y - 18, aim.z);
  };
  frame(0);
  const rng = mulberry32(5505);
  const pool = 12;
  // Riders are born just below the frame and dropped above the bends it looks at.
  const bornAt = anchor - 45;
  const hideAt = route.wrap(HERO_LOOK_KM * 1000 + 260);
  const dress = (): RiderColors => {
    const team = TEAMS[Math.floor(rng() * TEAMS.length)];
    const colors = teamColors(team, rng);
    if (rng() < 0.6) colors.wheelBrand = BRAND_IDS[Math.floor(rng() * BRAND_IDS.length)];
    return colors;
  };
  const kits = Array.from({ length: pool }, dress);
  world.setRiderColors(kits);
  world.resize();
  const poses: RiderPose[] = kits.map(() => ({ ...blankPose() }));
  const slots = kits.map(() => ({ s: bornAt, speed: 4.5, lat: 0.4, alive: false, phase: 0 }));

  const spawnGroup = (lead: number) => {
    const free = slots.map((slot, i) => (slot.alive ? -1 : i)).filter((i) => i >= 0);
    if (!free.length) return;
    const count = Math.min(free.length, rng() < 0.45 ? 1 : rng() < 0.8 ? 2 : 3);
    // Climbing speed on a 9 % road.
    const speed = 4 + rng() * 1.4;
    const lane = (rng() - 0.5) * 1.2;
    for (let k = 0; k < count; k++) {
      const i = free[k];
      const slot = slots[i];
      slot.alive = true;
      slot.speed = speed + (rng() - 0.5) * 0.3;
      slot.lat = lane + (k - (count - 1) / 2) * (0.7 + rng() * 0.3);
      slot.s = lead - k * (2.6 + rng() * 1.6);
      slot.phase = rng() * Math.PI * 2;
      world.riders.setRiderColors(i, dress());
    }
  };
  const open = (i: number, s: number, lat: number) => {
    const slot = slots[i];
    slot.alive = true;
    slot.s = s;
    slot.speed = 4.2 + rng() * 1;
    slot.lat = lat;
    slot.phase = rng() * Math.PI * 2;
  };
  open(0, anchor + 60, 0.35);
  open(1, anchor + 210, -0.2);
  open(2, anchor + 214, 0.5);
  open(3, anchor + 420, 0.1);
  let spawnIn = 4;
  let crank = 0;

  const hero = document.querySelector('.hero');
  let heroOn = true;
  if (hero) {
    new IntersectionObserver(([entry]) => {
      heroOn = entry?.isIntersecting ?? true;
    }).observe(hero);
  }
  window.addEventListener('resize', () => world.resize());

  const started = performance.now();
  let shown = false;
  let shownAt = 0;
  let last = started;
  let readyFrames = 0;
  let grabbed = false;
  const loop = (now: number) => {
    const raw = Math.min(0.1, (now - last) / 1000);
    last = now;
    // Seconds of motion: none until the still has faded out.
    const moving = shown && !stillTo ? (now - shownAt) / 1000 - HERO_FADE_S : -1;
    const dt = moving > 0 ? raw : 0;
    if (heroOn) {
      crank += dt * 6.4;
      spawnIn -= dt;
      const covered = slots.some((slot) => slot.alive && slot.s < anchor + 120);
      if (spawnIn <= 0 || !covered) {
        spawnGroup(bornAt);
        spawnIn = 6 + rng() * 5;
      }
      poses.forEach((pose, i) => {
        const slot = slots[i];
        if (!slot.alive) {
          pose.visible = false;
          return;
        }
        slot.s += slot.speed * dt;
        if (slot.s > hideAt) {
          slot.alive = false;
          pose.visible = false;
          return;
        }
        world.poseAt(slot.s, slot.lat, pose);
        pose.crank = crank + slot.phase;
        pose.wheel = (slot.s / 0.34) % (Math.PI * 2);
        pose.effort = 0.55;
        pose.visible = true;
      });
      frame(Math.max(0, moving));
      world.update(raw, anchor, 0, poses);
      // The whole ground in, so the live picture is the still's (at most 25 s).
      const loaded = world.loadProgress >= 0.99 ? ++readyFrames : (readyFrames = 0);
      if (stillTo && !grabbed && loaded > 90) {
        grabbed = true;
        void saveStill(canvas, stillTo);
      }
      if (!stillTo && !shown && ((loaded > 10 && now - started > 1200) || now - started > 25000)) {
        shown = true;
        shownAt = now;
        document.documentElement.classList.add('hero-live-on');
        const caption = document.getElementById('hero-live');
        if (caption) caption.hidden = false;
      }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

/** Development: the frame just drawn, at each still width, posted to `to` as WebP. */
async function saveStill(canvas: HTMLCanvasElement, to: string): Promise<void> {
  const full = document.createElement('canvas');
  full.width = canvas.width;
  full.height = canvas.height;
  full.getContext('2d')?.drawImage(canvas, 0, 0);
  for (const width of HERO_STILL_WIDTHS) {
    const out = document.createElement('canvas');
    out.width = width;
    out.height = Math.round((width * full.height) / full.width);
    const ctx = out.getContext('2d');
    if (!ctx) continue;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(full, 0, 0, out.width, out.height);
    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/webp', 0.86));
    if (blob) await fetch(`${to.replace(/\/$/, '')}/hero-giau-${width}.webp`, { method: 'POST', body: blob });
  }
  console.log(`hero still: ${full.width}×${full.height} saved`);
}

function blankPose(): RiderPose {
  return { x: 0, y: 0, z: 0, tx: 1, tz: 0, grade: 0, crank: 0, wheel: 0, effort: 0, visible: false };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}
