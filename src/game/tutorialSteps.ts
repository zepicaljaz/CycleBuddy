/**
 * What the tutorial says and lights, step by step. Data only: `tutorial.ts` draws it and moves it on.
 *
 * A step names the place it plays in (`at`), the control it lights (`target`) and what takes it on:
 * a click on that control (`go: 'click'`), a key, or the card's own Next. The tutorial finds its
 * way back to `at` by itself, so a step can count on its screen being open.
 *
 * `tutorial.test.ts` checks that every target still exists in the game's own markup.
 */
import { PLAN_FEATURES } from '../site/offer';
import { esc } from '../ui/dom';

/** Where the rider is. `busy`: a road is loading or a ride is being closed. */
export type TutorialPlace =
  | 'home' | 'free' | 'free-list' | 'race' | 'plans' | 'career' | 'history' | 'garage' | 'settings' | 'help'
  | 'ride' | 'pause' | 'results' | 'busy' | 'other';

export type TutorialPart = 'setup' | 'ride' | 'modes' | 'rest';

export const TUTORIAL_PARTS: { id: TutorialPart; title: string; line: string }[] = [
  { id: 'setup', title: 'Connect your bike', line: 'Your numbers, trainer and heart rate' },
  { id: 'ride', title: 'Your first ride', line: 'Choose a road, ride it, pause and finish' },
  { id: 'modes', title: 'Races, training, career', line: 'The other three ways to ride' },
  { id: 'rest', title: 'Everything else', line: 'Analytics, your jersey, settings and help' },
];

/** The road of the practice ride, and the landscape it is listed in. */
export const PRACTICE_REGION = 'green';
/** In the free plan (docs/launch/PRICING.md), so the tutorial never sends a new rider to a locked road. */
export const PRACTICE_ROAD = 'larch-gorge';

export type Link = 'off' | 'connecting' | 'on';

export interface TutorialContext {
  name: string;
  weightKg: number;
  ftp: number;
  trainer: Link;
  trainerName: string;
  hr: Link;
  hrName: string;
  /** The last thing a device reported going wrong. */
  deviceError: string | null;
  /** The browser can talk to Bluetooth devices at all (Chrome and Edge). */
  bluetooth: boolean;
  /** Bluetooth on this computer is switched on. */
  bluetoothOn: boolean;
  /** Pair was clicked in this step. */
  tried: boolean;
  hasCareer: boolean;
  /** A rider without Premium, where the locks are on (premium.ts). */
  free: boolean;
  /** Without Premium, but wearing or riding a Premium part from before: it is gone once changed. */
  keeps: boolean;
  /** No keyboard to press Esc on. */
  touch: boolean;
}

export interface StepView {
  title: string;
  /** Card text, HTML. */
  body: string;
  /** What to do now, HTML. Shown with the pointer (or key) mark. */
  act?: string;
  /** Label of the card's own button. Without one, only the lit control (or the key) goes on. */
  next?: string;
  /** A quiet way past the step. `to` names the step it goes to, else the one after. */
  skip?: { label: string; to?: string };
  /** One line on how it is going: connecting, connected, failed. */
  live?: { text: string; tone: 'wait' | 'ok' | 'bad' };
  /** The lit control can be used. Default: only when a click on it is what the step waits for. */
  open?: boolean;
  /** Lit instead of the step's own `target`. */
  light?: string[];
}

export interface TutorialStep {
  id: string;
  part: TutorialPart;
  at: TutorialPlace;
  /** Selectors of what is lit: one box round all of them that are on screen. None: the card stands alone. */
  target?: string[];
  /** The step is only for these riders. Left out: for everybody. Never on the first step of a part. */
  when?(c: TutorialContext): boolean;
  /** A click on the lit control goes on. */
  go?: 'click';
  /** Only a click on this inside the lit area counts. */
  clickOn?: string;
  /** This key goes on (and still does its job in the game). */
  key?: string;
  /** Milliseconds with the light up after the click, to see what it did. */
  linger?: number;
  view(c: TutorialContext): StepView;
}

/** What the free plan has of something, in the words of the pricing table, so the two never disagree. */
const freePart = (what: string): string => {
  const row = PLAN_FEATURES.flatMap((group) => group.rows).find((r) => r.what === what);
  return typeof row?.free === 'string' ? row.free : '';
};
const freeTabs = PLAN_FEATURES.find((group) => group.group === 'Analytics')?.rows.find((row) => row.free === true)?.what ?? '';

/** A line only a rider without Premium gets. */
const ifFree = (c: TutorialContext, line: string): string => (c.free ? `<p>${line}</p>` : '');

const wkg = (c: TutorialContext) => (c.ftp / Math.max(30, c.weightKg)).toFixed(2);

const pairRow = (kind: 'trainer' | 'hr') => `#devices [data-act="connect-${kind}"]`;

/** Both Pair steps: before, during and after the browser's own window. */
function pairView(c: TutorialContext, kind: 'trainer' | 'hr'): StepView {
  const trainer = kind === 'trainer';
  const state = trainer ? c.trainer : c.hr;
  const name = trainer ? c.trainerName : c.hrName;
  const skip = { label: trainer ? 'Skip, no trainer here' : 'Skip, no heart rate strap' };
  const box = [`#devices .dev:nth-child(${trainer ? 1 : 2})`];
  const title = trainer ? 'Connect your trainer' : 'Add your heart rate';
  if (state === 'on') {
    return {
      title: trainer ? 'Trainer connected' : 'Heart rate connected',
      body: trainer
        ? '<p>From now on your watts move the rider, and the trainer gets harder when the road goes up.</p>'
        : '<p>Your heart rate shows on the ride screen and is saved with every ride.</p>',
      live: { text: name ? `${name} is connected` : 'Connected', tone: 'ok' },
      next: 'Next',
      open: false,
      light: box,
    };
  }
  if (!c.bluetooth) {
    return {
      title,
      body: `<p>This browser cannot connect Bluetooth devices. Open CycleBuddy in <b>Google Chrome</b> or <b>Microsoft Edge</b> on a computer, and use <b>Pair</b> up here.</p>`,
      next: 'Carry on without',
      open: false,
    };
  }
  const steps = trainer
    ? '<p>Your browser opens a small window with the trainers near you.</p><ol><li>Click <b>Pair</b>.</li><li>Choose your trainer in that window.</li><li>Confirm with the window’s own Pair button.</li></ol>'
    : '<p>This one is optional. It works the same way: put the strap on, click <b>Pair</b>, choose it in the window and confirm.</p>';
  const live: StepView['live'] = state === 'connecting'
    ? { text: 'Waiting for your choice, then connecting…', tone: 'wait' }
    : c.tried
      ? { text: c.deviceError ?? 'Nothing was connected. Click Pair to try again.', tone: 'bad' }
      : !c.bluetoothOn
        ? { text: 'Bluetooth is off on this computer. Turn it on first.', tone: 'bad' }
        : undefined;
  return { title, body: steps, act: 'Click <b>Pair</b>', live, skip: state === 'connecting' ? undefined : skip, open: state !== 'connecting', light: state === 'connecting' ? box : undefined };
}

const back = (id: string, part: TutorialPart, at: TutorialPlace, body: string): TutorialStep => ({
  id, part, at, target: ['#nav-back'], go: 'click',
  view: () => ({ title: 'Go back', body, act: 'Click <b>Back</b>' }),
});

export const TUTORIAL_STEPS: TutorialStep[] = [
  // ------------------------------------------------------------ Connect your bike
  {
    id: 'rider', part: 'setup', at: 'home', target: ['.hm-rider'],
    view: (c) => ({
      title: 'This is you',
      body: `<p><b>${c.ftp} W</b> is your FTP, the power you can hold for about an hour. Divided by your ${c.weightKg} kg it gives <b>${wkg(c)} W/kg</b>, the number that decides how fast you climb.</p><p>You can change both in Settings at any time.</p>`,
      next: 'Next',
    }),
  },
  {
    id: 'wake', part: 'setup', at: 'home', target: ['#devices'],
    view: (c) => c.trainer === 'on'
      ? { title: 'Your devices', body: '<p>Your trainer and heart rate strap always show up here, on every menu. A green mark means connected.</p>', next: 'Next' }
      : {
          title: 'Get your trainer ready',
          body: '<p>Your trainer and heart rate strap connect up here. Before you start:</p><ol><li>Plug the trainer in and pedal a few turns to wake it.</li><li>Turn Bluetooth on in this computer.</li><li>Close every other app that uses the trainer. It can talk to only one at a time.</li></ol>',
          next: 'My trainer is on',
          skip: { label: 'I have no trainer nearby', to: 'pair-hr' },
        },
  },
  { id: 'pair-trainer', part: 'setup', at: 'home', target: [pairRow('trainer')], view: (c) => pairView(c, 'trainer') },
  { id: 'pair-hr', part: 'setup', at: 'home', target: [pairRow('hr')], view: (c) => pairView(c, 'hr') },

  // ------------------------------------------------------------ Your first ride
  {
    id: 'open-free', part: 'ride', at: 'home', target: ['.hm-item[data-go="free"]'], go: 'click',
    view: () => ({
      title: 'Go for a short ride',
      body: '<p>In Free ride you choose any road and ride it at your own pace. We take one for practice. It is not saved, and you can stop when you like.</p>',
      act: 'Click <b>Free ride</b>',
    }),
  },
  {
    id: 'landscape', part: 'ride', at: 'free', target: [`[data-region="${PRACTICE_REGION}"]`], go: 'click',
    view: () => ({
      title: 'Choose where to ride',
      body: '<p><b>Real climbs</b> and <b>Real routes</b> are real roads, built from maps. The four others are landscapes with loops to ride lap after lap.</p>',
      act: 'Click <b>Green Hills</b>',
    }),
  },
  {
    id: 'list', part: 'ride', at: 'free-list', target: ['.pick-side'],
    view: () => ({
      title: 'The list of roads',
      body: '<p>Every road in Green Hills, with its length and its climbing. Search by name at the top, or sort by distance, elevation or type. Click the same sort again to turn it round.</p>',
      next: 'Next',
    }),
  },
  {
    // The one step on what a lock means. It explains and never sells.
    id: 'locks', part: 'ride', at: 'free-list', target: ['.pick-row.locked'], when: (c) => c.free,
    view: () => ({
      title: 'Roads with a lock',
      body: '<p>A lock means the road is part of Premium. You can still choose it here and look at its profile, its map and its climbs.</p><p>You will see the same lock on races, plans, jerseys and bikes. Everything without a lock is free.</p>',
      next: 'Next',
    }),
  },
  {
    id: 'road', part: 'ride', at: 'free-list', target: [`[data-road="${PRACTICE_ROAD}"]`], go: 'click',
    view: () => ({
      title: 'Choose your road',
      body: '<p>Larch Valley has long, easy valley roads and one real climb further on. A good one to begin with.</p>',
      act: 'Click <b>Larch Valley</b>',
    }),
  },
  {
    id: 'details', part: 'ride', at: 'free-list', target: ['.pick-detail'],
    view: () => ({
      title: 'See it before you ride it',
      body: '<p>The road from the side and from above. The colours are the gradient: green is easy, orange is hard, red and purple are very steep.</p><p>The time is an estimate from your own FTP and weight. Your best times stand here too.</p>',
      next: 'Next',
    }),
  },
  {
    id: 'starts', part: 'ride', at: 'free-list', target: ['.starts', '.buddy-setup'],
    view: () => ({
      title: 'Start point and a buddy',
      body: '<p>Set off from the start line, or straight from the foot or the top of a climb.</p><p><b>Ride with a buddy</b> brings one rider along, at the effort you set for flat roads, hills and mountains.</p>',
      next: 'Next',
    }),
  },
  {
    id: 'start', part: 'ride', at: 'free-list', target: ['#start-free'], go: 'click',
    view: (c) => ({
      title: 'Ready to roll',
      body: c.trainer === 'on'
        ? '<p>The road loads first, then a short countdown, and you are off. Get on the bike.</p>'
        : '<p>The road loads first, then a short countdown, and you are off. With no trainer connected the bike moves by itself this once, only to show you the ride screen. Your own rides need a smart trainer.</p>',
      act: 'Click <b>Start ride</b>',
    }),
  },
  {
    id: 'numbers', part: 'ride', at: 'ride', target: ['.hud-metrics'],
    view: (c) => ({
      title: 'Your numbers',
      body: `<p>From the top: power in watts with your W/kg under it, cadence, heart rate and speed.</p><p>${c.trainer === 'on' ? 'Pedal, and they follow your legs.' : 'With a trainer connected they follow your legs.'} <b>Draft</b> lights up when another rider shelters you from the wind.</p>`,
      next: 'Next',
    }),
  },
  {
    id: 'ahead', part: 'ride', at: 'ride', target: ['.road-ahead'],
    view: () => ({
      title: 'The road ahead',
      body: '<p>The big number is the gradient under your wheels. Below it is the next kilometre, so you see a climb before it starts. The last line is your power zone.</p>',
      next: 'Next',
    }),
  },
  {
    id: 'map', part: 'ride', at: 'ride', target: ['.hud-map'],
    view: () => ({
      title: 'The map',
      body: '<p>The road around you, coloured by gradient. Key <kbd>M</kbd> switches between the nearby road, a wider stretch and the full loop.</p>',
      next: 'Next',
    }),
  },
  {
    id: 'top', part: 'ride', at: 'ride', target: ['.hud-ride', '#h-top'],
    view: () => ({
      title: 'Your ride so far',
      body: '<p>Time, distance, metres climbed, average power and average speed. The bar under it shows how far round the lap you are. On a climb a big panel takes over, with the metres left to the top.</p>',
      next: 'Next',
    }),
  },
  {
    id: 'profile', part: 'ride', at: 'ride', target: ['.hud-bottom'],
    view: () => ({
      title: 'The whole lap',
      body: '<p>The lap from the side. The orange dot is you.</p>',
      next: 'Next',
    }),
  },
  {
    id: 'camera', part: 'ride', at: 'ride', target: ['[data-tool="camera"]'], go: 'click', key: 'c', linger: 1700,
    view: () => ({
      title: 'Change the view',
      body: '<p>There are five cameras: chase, close, aerial, helicopter and first person. You can also hold the left mouse button and drag to look around.</p>',
      act: 'Click the <b>camera</b> button or press <kbd>C</kbd>',
    }),
  },
  {
    id: 'tools', part: 'ride', at: 'ride', target: ['.hud-tools'],
    view: () => ({
      title: 'Buttons on the ride',
      body: '<p>Each has its own key. <kbd>T</kbd> time of day, <kbd>M</kbd> map, <kbd>L</kbd> hold to look back, <kbd>B</kbd> hold to brake. <kbd>R</kbd> turns you round once you have stopped. <kbd>H</kbd> hides everything on the screen and brings it back.</p>',
      next: 'Next',
    }),
  },
  {
    id: 'pause', part: 'ride', at: 'ride', key: 'escape',
    view: (c) => ({
      title: 'Pause or stop',
      body: '<p>There is no button for this on the ride screen, so remember the key.</p>',
      act: 'Press <kbd class="tu-key">Esc</kbd>',
      next: c.touch ? 'Pause' : undefined,
    }),
  },
  {
    id: 'difficulty', part: 'ride', at: 'pause', target: ['.pause-diff'],
    view: () => ({
      title: 'Trainer difficulty',
      body: '<p>How much of the real gradient you feel in your legs. At 100% an 8% climb feels like 8%, at 50% like 4%. It never changes your speed in the game.</p>',
      next: 'Next',
    }),
  },
  {
    id: 'finish', part: 'ride', at: 'pause', target: ['#p-finish'], go: 'click',
    view: () => ({
      title: 'Finish the ride',
      body: '<p><b>Resume</b> rides on. <b>Discard</b> throws the ride away. <b>Finish &amp; save</b> ends it and keeps it on your account. This one was practice, so nothing is kept.</p>',
      act: 'Click <b>Finish &amp; save</b>',
    }),
  },
  {
    id: 'results', part: 'ride', at: 'results', target: ['#overlay .race-stats'],
    view: () => ({
      title: 'Your result',
      body: '<p>Every ride ends here: your totals, then your power along the road, time in zones, best power and climbs as you scroll down. A saved ride also has a <b>Download .fit</b> button, a file you can upload to Strava or Garmin Connect.</p>',
      next: 'Next',
    }),
  },
  {
    id: 'to-menu', part: 'ride', at: 'results', target: ['#res-done'], go: 'click',
    view: () => ({ title: 'That was a ride', body: '<p>You now know how to choose a road, ride it and finish it.</p>', act: 'Click <b>Back to menu</b>' }),
  },

  // ------------------------------------------------------------ Races, training, career
  {
    id: 'open-race', part: 'modes', at: 'home', target: ['.hm-item[data-go="race"]'], go: 'click',
    view: () => ({
      title: 'Race up a climb',
      body: '<p>Everybody starts together at the foot. First to the top wins.</p>',
      act: 'Click <b>Hill climb race</b>',
    }),
  },
  {
    id: 'race-list', part: 'modes', at: 'race', target: ['.pick-side'],
    view: (c) => ({
      title: 'Choose a climb',
      body: `<p>Two lists at the top: <b>CycleBuddy climbs</b> on our own loops and <b>Real climbs</b> on real roads. Tick <b>Show reversed climbs</b> to race up the other side of them. Search and sort work as in Free ride.</p>${ifFree(c, `Free to race: ${freePart('Hill climb races against AI riders')}.`)}`,
      next: 'Next',
    }),
  },
  {
    id: 'race-field', part: 'modes', at: 'race', target: ['.race-foot'],
    view: (c) => ({
      title: 'Choose your rivals',
      body: `<p>Set how many riders start, and how strong the best and the slowest are. You are at ${wkg(c)} W/kg, so put the two on either side of that for a close race.</p><p><b>Start race</b> begins it. Not now, we go on.</p>`,
      next: 'Next',
    }),
  },
  {
    id: 'race-mine', part: 'modes', at: 'race', target: ['.race-tabs'],
    view: () => ({ title: 'Your races', body: '<p>Every race you finish is kept under <b>My races</b>, with your place and your time.</p>', next: 'Next' }),
  },
  back('race-back', 'modes', 'race', '<p>This button takes you one step back on every screen. <kbd>Esc</kbd> goes straight to the menu.</p>'),
  {
    id: 'open-plans', part: 'modes', at: 'home', target: ['.hm-item[data-go="plans"]'], go: 'click',
    view: () => ({ title: 'Train with a plan', body: '<p>Workouts where the trainer holds the watts for you.</p>', act: 'Click <b>Training plans</b>' }),
  },
  {
    id: 'ftp-test', part: 'modes', at: 'plans', target: ['.ftp-test-card'],
    view: (c) => ({
      title: 'Start with the FTP test',
      body: `<p>Every workout is a percent of your FTP, now ${c.ftp} W. If that was a guess, ride this test once: 20 minutes as hard as you can hold. The result replaces your number by itself.</p>`,
      next: 'Next',
    }),
  },
  {
    id: 'plan-list', part: 'modes', at: 'plans', target: ['.route-sort', '.route-grid'],
    view: (c) => ({
      title: 'Choose a plan',
      body: c.free
        ? '<p>Open a plan, select a workout, then choose a road for it. The game ticks off what you have done and shows the next one.</p><p>The free plans come first. You can open the ones with a lock too and read every week.</p>'
        : '<p>Open a plan, select a workout, then choose any road for it. The game ticks off what you have done and shows the next one.</p>',
      next: 'Next',
    }),
  },
  back('plans-back', 'modes', 'plans', '<p>One mode left.</p>'),
  {
    id: 'open-career', part: 'modes', at: 'home', target: ['.hm-item[data-go="career"]'], go: 'click',
    view: () => ({ title: 'Ride a season', body: '<p>Career is a full year of racing for a team.</p>', act: 'Click <b>Career mode</b>' }),
  },
  {
    id: 'career', part: 'modes', at: 'career', target: ['#panel'],
    view: (c) => c.hasCareer
      ? {
          title: 'Your season',
          body: '<p>Your next race is here, with the calendar, the standings, your team and transfers one click away. Good results earn points, and points open stronger teams.</p>' + ifFree(c, `${freePart('Career')} is free.`),
          next: 'Next',
        }
      : {
          title: 'Pick a team, race a year',
          body: '<p>Choose a team and the country you ride for, then <b>Start with this team</b>. You get a calendar of races, teammates who work for you, and points for results. Points open stronger teams.</p><p>Take your time with this later.</p>' + ifFree(c, `${freePart('Career')} is free.`),
          next: 'Next',
        },
  },
  back('career-back', 'modes', 'career', '<p>Those are all four ways to ride.</p>'),

  // ------------------------------------------------------------ Everything else
  {
    id: 'today', part: 'rest', at: 'home', target: ['.hm-today'],
    view: (c) => ({
      title: 'Climb of the day',
      body: `<p>A different real climb every day, with the time you would need for it. <b>Ride it now</b> takes you straight to it.</p>${ifFree(c, `${freePart('Real climbs')} is free. You can look at the others.`)}`,
      next: 'Next',
    }),
  },
  {
    id: 'open-analytics', part: 'rest', at: 'home', target: ['.hm-quiet[data-go="history"]'], go: 'click',
    view: () => ({ title: 'Look back at your rides', body: '<p>Every ride you save ends up here.</p>', act: 'Click <b>Analytics</b>' }),
  },
  {
    id: 'analytics', part: 'rest', at: 'history', target: ['.an-tabs'],
    view: (c) => ({
      title: 'Your progress',
      body: `<p>Fitness, power, every ride, your times on every climb, and a calendar. It fills up from your first saved ride.</p>${ifFree(c, `${freeTabs} are free.`)}`,
      next: 'Next',
    }),
  },
  back('analytics-back', 'rest', 'history', '<p>Next, how you look on the road.</p>'),
  {
    id: 'open-garage', part: 'rest', at: 'home', target: ['.hm-quiet[data-go="garage"]'], go: 'click',
    view: () => ({ title: 'Make the rider yours', body: '<p>Jerseys, frames, wheels and colours.</p>', act: 'Click <b>Bike and kit</b>' }),
  },
  {
    id: 'jersey', part: 'rest', at: 'garage', target: ['#panel .panel-body'], go: 'click', clickOn: '[data-jersey]:not(.locked)', linger: 1700,
    // Whoever still has a Premium part from before only looks: the tutorial never costs them it.
    view: (c) => c.keeps ? {
      title: 'Your look',
      body: '<p>The list on the left has it all: jersey, helmet, glasses, shoes, frame, wheels and their colours. What you wear now is from Premium and stays yours until you change it.</p>',
      next: 'Next',
      open: false,
    } : ({
      title: 'Put on a jersey',
      body: `<p>You see it on your rider at once. Helmet, glasses, shoes, frame and wheels are in the list on the left.</p>${ifFree(c, 'The jerseys without a lock are free.')}`,
      act: 'Click a <b>jersey</b> you like',
      skip: { label: 'Keep the one I have', to: 'garage-back' },
    }),
  },
  {
    id: 'save-look', part: 'rest', at: 'garage', target: ['#save-garage'], go: 'click', when: (c) => !c.keeps,
    view: () => ({ title: 'Keep it', body: '<p>Your look is saved on your account, so it is there on every computer you sign in on.</p>', act: 'Click <b>Save look</b>' }),
  },
  back('garage-back', 'rest', 'garage', '<p>Two more stops.</p>'),
  {
    id: 'open-settings', part: 'rest', at: 'home', target: ['.hm-quiet[data-go="settings"]'], go: 'click',
    view: () => ({ title: 'Settings', body: '<p>Your weight and FTP live here.</p>', act: 'Click <b>Settings</b>' }),
  },
  {
    id: 'settings', part: 'rest', at: 'settings', target: ['#panel .panel-body'],
    view: () => ({
      title: 'Set it up your way',
      body: '<p>Keep your weight and FTP up to date. Lower down are trainer difficulty, graphics quality and sound. If the picture stutters, try a lower quality first. After a change, click <b>Save settings</b>.</p>',
      next: 'Next',
    }),
  },
  back('settings-back', 'rest', 'settings', '<p>Almost done.</p>'),
  {
    id: 'help', part: 'rest', at: 'home', target: ['.hm-quiet[data-go="help"]'],
    view: () => ({
      title: 'When something does not work',
      body: '<p><b>Trainer setup</b> has the full connection guide, every keyboard shortcut and help for the common problems.</p>',
      next: 'Next',
    }),
  },
  {
    id: 'again', part: 'rest', at: 'home', target: ['[data-tutorial]'],
    view: () => ({
      title: 'Repeat the tutorial',
      body: '<p>The tutorial stays here. You can repeat all of it, or only the part you need.</p>',
      next: 'Next',
    }),
  },
  {
    id: 'done', part: 'rest', at: 'home',
    view: (c) => ({
      title: c.name ? `Ready, ${esc(c.name)}` : 'You are ready',
      body: c.trainer === 'on'
        ? '<p>Your trainer is connected and you know your way around. Choose a road and enjoy the ride.</p>'
        : '<p>You know your way around. When your trainer is near, click <b>Pair</b> next to Trainer at the top, then choose a road.</p>',
      next: 'Start riding',
    }),
  },
];

export const stepIndex = (id: string): number => TUTORIAL_STEPS.findIndex((step) => step.id === id);

/** The first step of a part. */
export const partStart = (part: TutorialPart): number => TUTORIAL_STEPS.findIndex((step) => step.part === part);

/** Whether a rider gets this step. */
export const stepFor = (step: TutorialStep, c: TutorialContext): boolean => step.when?.(c) ?? true;

/** The nearest step this rider gets, from `index` on (`by` 1) or back (-1). Past either end when there is none. */
export function nearestStep(index: number, by: 1 | -1, c: TutorialContext): number {
  while (TUTORIAL_STEPS[index] && !stepFor(TUTORIAL_STEPS[index], c)) index += by;
  return index;
}

/** "Step 3 of 17" of its own part, counting the steps this rider gets. */
export function partProgress(index: number, c: TutorialContext): { step: number; of: number } {
  const own = TUTORIAL_STEPS.filter((step) => step.part === TUTORIAL_STEPS[index].part && stepFor(step, c));
  return { step: own.indexOf(TUTORIAL_STEPS[index]) + 1, of: own.length };
}
