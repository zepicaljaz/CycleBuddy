import { brandLogo } from '../brand';
import { bluetoothSupported, DeviceManager, type DeviceStatus } from '../ble/devices';
import { ROUTES, getRouteDef } from '../routes/definitions';
import { parsePlayPath, playPath, type PlayView } from './playPath';
import { listedRoutes, REAL_RIDE, REAL_ROUTES, RIDE_REGIONS, rideRegion } from '../routes/regions';
import { climbAscent, getRoute, routeStarts, type Climb, type Route } from '../routes/route';
import { loadRouteTerrain, prefetchTerrain } from '../routes/real/terrain';
import { loadRealObjects } from '../routes/real/objects';
import { preloadPropAssets } from '../world/propAssets';
import type { RouteDef } from '../routes/types';
import { deleteAccountRide, publishRide, syncAccountRides } from '../storage/accountRides';
import { isDescentEffort, removeDescentEfforts } from './descentEfforts';
import { clearLocalAccountData } from '../storage/localOwner';
import { exportBackup, importBackup } from '../storage/backup';
import { downloadBytes, rideFileName } from '../storage/download';
import { IndexedDbStorage } from '../storage/indexedDb';
import type { AnalyticsPage, AnalyticsState, VolumeMetric } from '../analytics/view';
import type { AnalyticsRange, PowerData } from '../analytics/metrics';
import type { RideKind, RideSortKey } from '../analytics/model';
import type { RouteProfile } from '../analytics/shape';
import type { ClimbEffort, Profile, RideCamera, RideSample, RideSummary, StorageProvider } from '../storage/types';
import { formatDuration, uuid } from '../util/math';
import { ATMOSPHERES, type TimeOfDay } from '../world/atmosphere';
import type { BikeBrand } from '../world/bikes';
import { fetchAccountProfile, mergeAccountProfile, pushAccountProfile, riderRecordKey } from './accountProfile';
import { FIRST_PART, GARAGE_PARTS, type GaragePart } from './garageParts';
import { garageHtml, isPlural, keptParts, leavingParts, listOf, lockedParts, PALETTE, sameLook, type BikePart, type PaintKey } from './garageView';
import { Graphics, QUALITY, type GraphicsQuality } from '../world/graphics';
import { KIT_IDS, loadKits, OWN_KIT_IDS } from '../world/kitTextures';
import { DEFAULT_KIT, playerKitPicture, settleLook, wearPlayerKit } from './playerKits';
import type { GlassesId } from '../world/glasses';
import type { HelmetId } from '../world/helmets';
import { DEFAULT_COLORS, type RiderColors, type RiderPose } from '../world/riders';
import type { RoadWriting } from '../world/climbs';
import { CAMERA_LABEL, RIDE_CAMERAS, World, type CameraMode } from '../world/world';
import type { LaneUser } from '../world/traffic';
import { $, $$, climbToast, personalBestPopup, esc, toast } from '../ui/dom';
import { HELP_SECTIONS } from '../ui/helpContent';
import { Hud } from '../ui/hud';
import { drawClimbCard, drawLoadProfile, primeUnder } from '../ui/profileChart';
import { hidePlayBoot } from './playBoot';
import { activateWorkout, FTP_TEST_PLAN, GROUPS, nextWorkout, planById, planStats, PLANS, workoutPeakWatts, type PlanGroup, type TrainingPlan } from '../training/plans';
import type { ActiveWorkout, Workout } from '../training/workout';
import { compareFtpTests, formatFtpDate, ftpChangeLabel, ftpInRange, ftpTestsFromRides, ftpTrend, type ComparedFtpTest } from '../training/ftp';
import { progressFromRides, workoutKey } from '../training/progress';
import { barsHtml, expandBlocks, formatSession, prescribedLoad } from '../training/workout';
import { estimateLap, estimateTime } from './estimates';
import { RideSession, type SessionMode } from './session';
import { careerRoadsReady, ensureCareerRoads, formatDate, raceById, raceDays, stageRoute, stageWindow } from '../career/calendar';
import { startMateCount } from '../career/squad';
import { teamCode } from '../career/teams';
import { careerHtml, kitMini, miniImg, plainMini, seasonUpdateHtml, teamIdByName } from '../career/panel';
import type { SeasonUpdate } from '../career/progress';
import { Career, stagePrimes, type CareerLaunch, newSeed } from '../career/season';
import type { RaceClassifications, StageResultRow } from '../career/season';
import { summarizeSamples } from './recorder';
import { sound } from '../audio/sound';
import { REAL_CLIMB_MAP, REAL_CLIMBS } from '../routes/real/data';
import type { RealClimb } from '../routes/real/types';
import { bestSplits, type ClimbEnds, type ClimbSplits } from '../ui/climbPace';
import { climbDifficulty, ensureTrack, hasRealRoad, realClimbRoute, realRoadClimbs, realRoadDifficulty, realRoadStats, trackReady } from '../routes/real/build';
import { ensureLoop, isRealLoop, loopReady, loopStats, loopsInRegion, realLoopRoute, realRouteIds, routeStats } from '../routes/real/loops';
import { climbKindOf, climbsOf, ensureHillClimbRoads, hillClimbs, hillRoadsReady, isReversed, type ClimbKind, type HillClimb } from './hillClimbs';
import { drawRoadbook } from '../ui/roadbook';
import { sourceHosts } from '../ui/roadPanel';
import { DIFFICULTY_LABEL, type RoadDetail } from './roadDetail';
import { analyticsOpen, canSwitchPlan, hasPremium, planOpen, playAs, raceOpen, roadOpen, setPlayAs } from './premium';
import { countHtml, lockFootHtml, LOCK, openOffer, type Instead, type Offer } from '../ui/premium';
import { bindRoadPicker, matchesQuery, roadPickerHtml, sortRows, type PickerView, type PickRow, type PickSort, type PickState, type RoadPicker } from './roadPicker';
import { sameClimbLength } from './climbRecord';
import { HOME_KEYS, homeHtml, paintTodayFacts } from './homeView';
import { bindProRace, loadChoice, proRaceHtml } from './proRaceView';
import { launchQuickRace } from './quickRace';
import { raceDetailHtml, raceListHtml, raceRows, type RaceRow } from './raceHistory';
import { RoadAhead } from '../ui/roadAhead';
import { RiderTag, tagLines, type TagMode } from '../ui/riderTag';
import { pickRider } from '../world/riderPick';
import { rememberNewRider, Tutorial, tutorialLeftOpen, type TutorialOpening } from './tutorial';
import { PRACTICE_REGION, PRACTICE_ROAD, type Link, type TutorialPart, type TutorialPlace } from './tutorialSteps';
import '../ui/menus.css';
import '../ui/tutorial.css';
import '../ui/roadPanel.css';
import '../career/career.css';
import '../ui/premium.css';
import '../ui/garage.css';

type Screen = 'home' | 'free' | 'race' | 'pro' | 'plans' | 'plan' | 'train-route' | 'garage' | 'history' | 'settings' | 'help' | 'credits' | 'career';
type PlanFilter = PlanGroup | 'all';

/** Most ride time one frame may catch up after a stall. */
const FRAME_CATCH_UP_SEC = 5;
/**
 * Most ride time the hidden-tab timer may catch up at once. Chrome can slow
 * background timers to once a minute after a few minutes, so this is generous.
 */
const BACKGROUND_CATCH_UP_SEC = 75;

/**
 * The world behind the menus when the app opens (a real-road Green Hills loop picked for its mix of
 * objects: fields, vineyards, a railway and its train, pylons, two lakes, six towns, with mountains
 * behind; Domen, 2026-12-19). Once a ride has been ridden the menus show that ride's world instead.
 */
const MENU_WORLD = 'lombardy-lakes';
/**
 * Where the menu flyover starts on `MENU_WORLD` (metres along the road). Not the first climb, which
 * is in the woods: here the road runs beside the first lake, then Riva Quieta (3.3 km) and the second
 * lake (4.5-7.1 km) come up within five minutes of flying.
 */
const MENU_WORLD_START = 900;
/** The menu does not open until the ground within this many metres of the flyover's start is built at its final detail. */
const SETTLED_RADIUS = 1500;
/** A generated world (no file to fetch) for when `MENU_WORLD`'s loop file cannot be fetched. */
const MENU_WORLD_FALLBACK = 'lake';

function cssEscape(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(value);
  return value.replace(/[^a-zA-Z0-9_-]/g, (char) => `\\${char}`);
}
/** A road of a Free ride or Training list, with its line. */
type RoadRow = PickRow & { description: string };

/** Hill climb setup lists real mountain roads apart from the climbs on our generated loops. */
const CLIMB_KINDS: { id: ClimbKind; label: string }[] = [
  { id: 'ours', label: 'CycleBuddy climbs' },
  { id: 'real', label: 'Real climbs' },
];
const DEVICE_STATE: Record<string, string> = {
  disconnected: 'Not connected',
  connecting: 'Connecting…',
  reconnecting: 'Reconnecting…',
};

/**
 * Trainer and heart rate as two read-outs with their actions beside them. The virtual trainer
 * says how to drive it instead of repeating its name.
 */
function devicesHtml(s: DeviceStatus, virtual: boolean): string {
  const trainer = s.trainer !== 'connected'
    ? DEVICE_STATE[s.trainer] ?? s.trainer
    : virtual ? 'Virtual · arrow keys' : `${s.trainerName}${s.trainerProtocol ? ` · ${s.trainerProtocol}` : ''}`;
  const hr = s.hr === 'connected' ? s.hrName || 'Connected' : DEVICE_STATE[s.hr] ?? s.hr;
  const pair = s.trainer === 'connected' && !virtual ? 'Re-pair' : 'Pair';
  return `
    <div class="dev ${s.trainer}">
      <i aria-hidden="true"></i>
      <span class="dev-read"><small>Trainer</small><b>${esc(trainer)}</b></span>
      <span class="dev-acts">
        <button type="button" data-act="connect-trainer" title="Any Bluetooth smart trainer (FTMS). Older Tacx trainers connect too.">${pair}</button>
        ${virtual && s.trainer === 'connected' ? '' : '<button type="button" data-act="virtual" title="Ride without a trainer: arrow keys set your power.">Virtual</button>'}
      </span>
    </div>
    <div class="dev ${s.hr}">
      <i aria-hidden="true"></i>
      <span class="dev-read"><small>Heart rate</small><b>${esc(hr)}</b></span>
      <span class="dev-acts"><button type="button" data-act="connect-hr">${s.hr === 'connected' ? 'Re-pair' : 'Pair'}</button></span>
    </div>`;
}

/** The Analytics page (charts, calendar, segment analyzer) loads when it is first opened. */
type AnalyticsModule = typeof import('../analytics/view') & typeof import('../analytics/model');
let analyticsModule: AnalyticsModule | null = null;
async function loadAnalytics(): Promise<AnalyticsModule> {
  if (!analyticsModule) {
    const [view, model] = await Promise.all([import('../analytics/view'), import('../analytics/model')]);
    analyticsModule = { ...view, ...model };
  }
  return analyticsModule;
}
/** The report after a ride shares its maths with the Analytics page and loads the same way. */
const loadRideReport = () => import('../analytics/rideReport');
/** Only called once the page has painted, which loads the module first. */
function an(): AnalyticsModule {
  if (!analyticsModule) throw new Error('Analytics is not loaded yet');
  return analyticsModule;
}

/** FIT export/import (@garmin/fitsdk, ~600 kB) loads on first use, not with the app. */
const loadFit = () => import('../storage/fit');

/** A FIT file for the ride, or null if the encoder could not load. The ride is still saved; the FIT is rebuilt from samples on download. */
async function encodeFitLazy(summary: RideSummary, samples: RideSample[]): Promise<Uint8Array | null> {
  try {
    return (await loadFit()).encodeFit(summary, samples);
  } catch (err) {
    console.error('Could not build the FIT file', err);
    return null;
  }
}


/** A saved look that is still the old Falcora starter kit has not chosen a bike. */
function withCurrentDefaultBike(profile: Profile, saved: Profile | null): Profile {
  if (saved?.colors?.bike !== 'falcora') return profile;
  const previous = { ...DEFAULT_COLORS, bike: 'falcora' as const };
  const untouched = (Object.keys(previous) as (keyof RiderColors)[]).every((key) => key === 'wheelBrand' || saved.colors[key] === previous[key]);
  return untouched ? { ...profile, colors: { ...profile.colors, bike: 'montvar' } } : profile;
}

function defaultProfile(): Profile {
  const now = new Date().toISOString();
  return {
    id: 'me',
    name: '',
    weightKg: 72,
    ftp: 230,
    // New riders feel the full gradient; Settings, the pause menu and [ ] change it.
    difficulty: 100,
    colors: wearPlayerKit(DEFAULT_COLORS, DEFAULT_KIT.id),
    // New installs start on Medium (laptops run hot on High); saved profiles keep their own choice.
    graphics: 'medium',
    timeOfDay: 'golden',
    camera: 'chase',
    map: 'ahead',
    createdAt: now,
    updatedAt: now,
  };
}

/** "Tre Cime di Lavaredo (Rifugio Auronzo)": the list shows the name without the note, and the search still finds it. */
function shortName(full: string): { name: string; also?: string } {
  const note = /^(.*?)\s*\((.*)\)$/.exec(full);
  return note ? { name: note[1], also: note[2] } : { name: full };
}

/** The small line over a road's name: where it is, then its type. */
function placeLine(place: string | undefined, row: PickRow): string {
  return [place, DIFFICULTY_LABEL[row.difficulty]].filter(Boolean).join(' · ');
}

function sameRoadWriting(a: RoadWriting | undefined, b: RoadWriting | undefined): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a.dir === b.dir && a.from === b.from && a.to === b.to && a.side?.start === b.side?.start && a.side?.end === b.side?.end;
}

/** "Koi jersey, ZENTRA frame and ZENTRA wheels". */

const REVERSE_OFFER: Offer = { title: 'Both directions are in Premium', text: 'Riding a loop the other way round turns every descent into a climb.' };

export class App {
  private storage: StorageProvider = new IndexedDbStorage();
  private devices = new DeviceManager();
  private profile: Profile = defaultProfile();
  private graphics: Graphics | null = null;
  private world: World | null = null;
  private session: RideSession | null = null;
  private hud: Hud;
  private screen: Screen = 'home';
  private ui: HTMLElement;
  private panel: HTMLElement;
  private overlay: HTMLElement;
  private last = performance.now();
  /** Time the ride has been stepped up to. Shared by frames and the hidden-tab timer, so nothing is stepped twice. */
  private sessionClock = performance.now();
  private clockSession: RideSession | null = null;
  private hudTimer = 0;
  private autosaveTimer = 0;
  /** Rider positions handed to traffic each frame. Reused, so a frame does not allocate one object per rider. */
  private laneUsers: LaneUser[] = [];
  private cameraIndex = 0;
  private savedCamera: CameraMode | null = null;
  /** B key and the Brake shortcut are tracked separately, so releasing one does not cancel the other. */
  private brakeKey = false;
  private brakePointer = false;
  /** True while either brake control is held during a ride. */
  private braking = false;
  private lookYaw = 0;
  private lookPitch = 0;
  /** Held key (L): the view swings half a turn to look behind, then returns when it is released. */
  private lookBack = false;
  private draggingLook = false;
  /** Mouse over the 3D view, in canvas pixels. Null when the mouse is elsewhere or the pointer is a finger. */
  private hoverAt: { x: number; y: number; left: number; top: number } | null = null;
  /** The canvas box for the hover tag, cleared on resize. See canvasRect. */
  private canvasBox: { left: number; top: number; width: number; height: number } | null = null;
  /** What syncOverlayPointer last wrote to the canvas. Null forces the next write. */
  private overlayOpen: boolean | null = null;
  private riderTag!: RiderTag;
  private lookPointer = -1;
  /** Clicks before this time are the tail of a press already handled, including after a confirm dialog. */
  private overlayIgnoreUntil = 0;
  private dragX = 0;
  private dragY = 0;
  private dragYaw = 0;
  private dragPitch = 0;
  private selectedRoute = MENU_WORLD;
  private planFilter: PlanFilter = 'all';
  private selectedPlan = 'ftp-builder';
  private selectedWorkout = '';
  private trainRoute = 'riviera';
  /** Landscape open on the training road screen. Empty shows the landscape cards. */
  private trainRegion: string | null = null;
  private doneKeys = new Set<string>();
  private ftpHistory: ComparedFtpTest[] = [];
  private pendingPlan = '';
  private afterRide: Screen = 'home';
  private finishing = false;
  /** Sort and search of the Free ride list. It opens with the least climbing first. */
  private freePick: PickState = { sort: 'elevation', desc: false, query: '' };
  /** The same for the Training road list, flattest first so a steady ERG lap is easy to find. */
  private trainPick: PickState = { sort: 'type', desc: false, query: '' };
  /** The road picker on the open screen (Free ride, Hill climb race, Training). */
  private roadPicker: RoadPicker | null = null;
  private prefetchTimer = 0;
  /** World chosen on the Free Ride picker. Null shows the world cards. */
  private freeRegion: string | null = null;
  /** Loops the rider chose to ride backwards. Each loop has its own tick. */
  private reverseRoutes = new Set<string>();
  /** Sort and search of the Hill climb list, longest first. */
  private climbPick: PickState = { sort: 'distance', desc: true, query: '' };
  private climbRoute = '';
  /** The Hill climb races, built once every road is fetched (`allClimbs`). */
  private climbList: HillClimb[] | null = null;
  /** Which of the two climb lists is open; null until the screen first shows one. */
  private climbKind: ClimbKind | null = null;
  /** "Show reversed climbs": both lists hold only the climbs' far sides. Off, only their own sides. */
  private climbReversed = false;
  /** The climb last picked in each list (kind and way round), so switching back and forth keeps it. */
  private climbPicks = new Map<string, string>();
  private selectedClimb = '';
  /** The look the rider opened Bike and kit with, or saved there last. Null outside that screen. */
  private garageFrom: RiderColors | null = null;
  /** The look as last saved. Null until Bike and kit first opens: nothing else changes the look. */
  private savedLook: RiderColors | null = null;
  /** Every saved climb time, for the best on the climb shown. */
  private climbEfforts: ClimbEffort[] = [];
  private startIndex = 0;
  private segmentBests = new Map<string, number>();
  /**
   * Real splits of each best on the ride's climbs, for the banner's gap. A value is read from
   * its ride's samples once (or, for a best set on this ride, once the samples reach the summit).
   */
  private bestSplitReaders = new Map<string, { splits: ClimbSplits | null; read: (() => ClimbSplits | null) | null }>();
  private seenEfforts = 0;
  private aiCount = 75;
  private aiTop = 4.5;
  private aiBottom = 3;
  private buddyOn = false;
  private buddyFlat = 2.8;
  private buddyHill = 3.2;
  private buddyMountain = 3.6;
  private wakeLock: WakeLockSentinel | null = null;
  private career = new Career();
  private pendingLaunch: CareerLaunch | null = null;
  private careerNext = false;
  /** The ride in progress is a one-off pro race: no career result, back to the race page after. */
  private quickRide = false;
  private roadAhead!: RoadAhead;
  private proChoice = loadChoice();
  private careerSheets: RaceClassifications | null = null;
  /** Points, ranking and contract after the stage just ridden. Shown on the race results. */
  private careerSeason: SeasonUpdate | null = null;
  private careerListening = false;
  private garagePose: RiderPose = { x: 0, y: 0, z: 0, tx: 1, tz: 0, grade: 0, crank: 0, wheel: 0, effort: 0, visible: true };
  /** The part that is open in Bike and kit. */
  private garagePart: GaragePart = FIRST_PART;
  /** Where the pointer was while it turns the rider there. Null: not held. */
  private garageDrag: number | null = null;
  private loading = false;
  /** The step-by-step tutorial, while it runs (tutorial.ts). */
  private tutorial: Tutorial | null = null;
  /** The ride in progress is the tutorial's: nothing of it is saved. */
  private practiceRide = false;
  /** The practice ride was started with no trainer: the virtual one pedals, and goes when the ride ends. */
  private practiceStandIn = false;
  /** Hill climb screen: set up a race, or look back at the ones ridden. */
  private raceTab: 'new' | 'history' = 'new';
  /** The race open in full, by ride id. Null shows the list. */
  private raceOpen: string | null = null;
  /** Saved races. Null until read, and again after a ride is saved. */
  private raceRides: RideSummary[] | null = null;
  private raceEfforts: ClimbEffort[] = [];
  private raceSamples = new Map<string, RideSample[]>();
  private raceListScroll = 0;
  private racesLoading = false;
  private analyticsPage: AnalyticsPage = 'dashboard';
  private analyticsSort: RideSortKey = 'date';
  private analyticsSortDesc = true;
  private analyticsKind: RideKind | 'all' = 'all';
  private analyticsYear = new Date().getFullYear();
  private analyticsMonthIndex = new Date().getMonth();
  private analyticsDay: string | null = null;
  private analyticsSegment = 'all';
  private analyticsRouteId = '';
  /** Side profile of each route opened on the Climbs page. Null: none to show (an unknown road). */
  private analyticsProfiles = new Map<string, RouteProfile | null>();
  private analyticsProfileLoading = new Set<string>();
  private analyticsRange: AnalyticsRange = '3m';
  private analyticsVolume: VolumeMetric = 'time';
  /** Best efforts and zone time per ride, keyed by ride id and the FTP they were scored with. */
  private analyticsPower = new Map<string, PowerData>();
  private analyticsPowerLoading = false;
  private analyticsRides: RideSummary[] = [];
  private analyticsEfforts: ClimbEffort[] = [];
  private analyticsSamples = new Map<string, RideSample[]>();

  constructor(private canvas: HTMLCanvasElement, root: HTMLElement) {
    this.ui = root;
    this.ui.innerHTML = `
      <header id="topbar">
        <button id="nav-back" class="top-back" type="button" hidden>Back</button>
        <div class="brand">${brandLogo()}</div>
        <p class="home-rider" id="home-rider" hidden></p>
        <div class="top-actions">
          <div class="devices" id="devices"></div>
          ${canSwitchPlan() ? '<button class="top-link play-as" id="play-as" type="button" title="Only on localhost: see the game with or without Premium"></button>' : ''}
          <button class="top-link" id="sign-out" type="button">Sign out</button>
        </div>
      </header>
      <main id="panel"></main>
      <p class="garage-hint" aria-hidden="true">Drag to turn the rider</p>
      <div id="overlay"></div>
      <div id="loading" class="hidden" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="Loading the map">
        <div class="load-stage">
          ${brandLogo()}
          <canvas id="load-profile" class="load-profile" aria-hidden="true"></canvas>
        </div>
      </div>
    `;
    this.panel = $('#panel', this.ui);
    this.overlay = $('#overlay', this.ui);
    this.hud = new Hud(this.ui);
    this.hud.bestTime = (climbId) => this.segmentBests.get(climbId);
    this.hud.bestSplits = (climbId) => {
      const r = this.bestSplitReaders.get(climbId);
      if (!r) return null;
      if (!r.splits && r.read) r.splits = r.read();
      return r.splits;
    };
    this.riderTag = new RiderTag(this.ui);
    const left = this.ui.querySelector<HTMLElement>('#hud .hud-left');
    this.roadAhead = new RoadAhead(left ?? this.ui);
    const metrics = left?.querySelector('.hud-metrics');
    if (left && metrics) left.insertBefore(left.lastElementChild!, metrics.nextSibling);
    this.hud.bindTools({
      camera: () => this.cycleCamera(),
      time: () => this.cycleTime(),
      map: () => this.cycleMap(),
      reverse: () => this.session?.turnAround(),
      brake: (held) => {
        this.brakePointer = held;
        this.applyBrake();
      },
      lookBack: (held) => {
        if (!held || (this.session && this.world && !this.uiBlocksLook())) this.setLookBack(held);
      },
    });
    this.hud.bindOrders((kind, value) => this.onTeamOrder(kind, value));
    this.hud.show(false);
    this.devices.subscribe((s) => this.renderDevices(s));
    $('#nav-back', this.ui).addEventListener('click', () => this.onNavBack());
    this.paintPlayAs();
    this.ui.querySelector('#play-as')?.addEventListener('click', () => this.switchPlan());
    $('#sign-out', this.ui).addEventListener('click', () => {
      void fetch('/api/auth/signout', { method: 'POST' })
        .then(() => clearLocalAccountData(this.storage))
        .catch((err) => console.error(err))
        .finally(() => location.assign('/'));
    });
    window.addEventListener('resize', () => {
      this.canvasBox = null;
      this.world?.resize();
      this.updateMenuCover();
    });
    // The canvas can also change size without a window resize (shown again after display: none).
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => {
        this.canvasBox = null;
      }).observe(this.canvas);
      // Perf: the panel's size, kept without reading layout; it decides the covered-menu frame rate.
      new ResizeObserver((entries) => {
        const box = entries[entries.length - 1]?.borderBoxSize?.[0];
        const rect = entries[entries.length - 1]?.contentRect;
        this.panelArea = box ? box.inlineSize * box.blockSize : rect ? rect.width * rect.height : 0;
        this.updateMenuCover();
      }).observe(this.panel);
    }
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('pointerdown', () => {
      sound.unlock();
      if (!this.session) sound.setMusic('menu');
    }, { capture: true });
    window.addEventListener('keyup', (e) => {
      if (e.key.toLowerCase() === 'b') {
        this.brakeKey = false;
        this.applyBrake();
      }
      if (e.key.toLowerCase() === 'l') this.setLookBack(false);
    });
    window.addEventListener('blur', () => {
      this.releaseBrake();
      this.setLookBack(false);
    });
    // The ride view used to keep the pointer, so a press on the pause dialog
    // never reached the button. While a dialog is open, the press is handled
    // here, before the canvas can take it.
    window.addEventListener('pointerup', (e) => this.onOverlayPointer(e), true);
    this.canvas.addEventListener('pointerdown', (e) => {
      this.onLookDown(e);
      if (e.button === 0 && this.screen === 'garage' && !this.session) this.garageDrag = e.clientX;
    });
    window.addEventListener('pointermove', (e) => {
      this.onLookMove(e);
      this.onGarageMove(e);
      this.onHover(e);
    });
    document.addEventListener('pointerleave', () => {
      this.hoverAt = null;
    });
    window.addEventListener('pointerup', (e) => {
      if (e.button !== 0) return;
      this.garageDrag = null;
      this.draggingLook = false;
      if (this.lookPointer === e.pointerId) this.lookPointer = -1;
    });
    window.addEventListener('pointercancel', () => {
      this.garageDrag = null;
      this.draggingLook = false;
      this.lookPointer = -1;
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') {
        this.releaseBrake();
        this.setLookBack(false);
      }
      if (document.visibilityState === 'visible' && this.session) void this.requestWakeLock();
    });
    window.addEventListener('popstate', () => this.onPlayPath());
  }

  async start(): Promise<void> {
    const saved = await this.storage.getProfile();
    this.profile = this.profileFromSave(saved);
    const migratedStarter = saved?.colors?.bike === 'falcora' && this.profile.colors.bike === 'montvar';
    const fromAccount = await this.syncAccountProfile(saved != null);
    this.applySavedView();
    if (migratedStarter && !fromAccount && this.profile.colors.bike === 'montvar') void this.saveProfile();
    if (!this.profile.name) {
      try {
        const res = await fetch('/api/auth/me');
        if (res.ok) {
          const data = (await res.json()) as { user?: { name?: string } };
          const name = data.user?.name?.trim();
          if (name) {
            this.profile.name = name.slice(0, 24);
            void this.saveProfile();
          }
        }
      } catch {
        // The ride still starts if the account server is down.
      }
    }
    this.devices.riderWeightKg = this.profile.weightKg;
    this.career.load();
    await this.forgetLocalRidesOnce();
    // A sync failure (server or database down) must not stop the app from starting.
    const syncing = syncAccountRides(this.storage)
      .catch((err) => console.error('Ride sync failed', err))
      .then(() => this.dropDescentEffortsOnce());
    this.selectedRoute = MENU_WORLD;
    this.pendingPlan = this.takePlanLink();
    requestAnimationFrame(() => this.loop());
    // Frames stop in a background tab. Keep the ride clock, the ride file and the
    // workout going once a second until the tab is visible again.
    window.setInterval(() => {
      if (document.hidden) this.advanceSession(performance.now(), BACKGROUND_CATCH_UP_SEC);
    }, 1000);
    let menuReady = false;
    try {
      // The world behind the menus. If the loop's file cannot be fetched, the menu still opens on a generated world.
      await this.loadWorld(this.selectedRoute, this.selectedRoute === MENU_WORLD ? MENU_WORLD_START : undefined).catch(async (err) => {
        console.error('Menu world failed to load', err);
        this.selectedRoute = MENU_WORLD_FALLBACK;
        await this.loadWorld(this.selectedRoute, 0);
      });
      await syncing;
      this.render();
      const onPath = parsePlayPath(location.pathname);
      if (onPath.screen !== 'home') {
        this.applyPlayPath(onPath);
        this.render();
      }
      menuReady = true;
      // Warm the FIT encoder while the rider is in the menu, so saving a ride never waits on it.
      window.setTimeout(() => void loadFit().catch(() => undefined), 3000);
    } finally {
      hidePlayBoot(!menuReady);
    }
    // A first visit fills in the rider and then gets the tutorial. Closed half way, the next visit goes on from there.
    const leftOpen = tutorialLeftOpen();
    if ((!saved && !fromAccount) || leftOpen === 'new') this.showOnboarding();
    else {
      if (this.pendingPlan) this.go('plan');
      await this.checkRecovery();
      if (leftOpen && !this.overlay.firstChild) this.startTutorial('resume', leftOpen);
    }
  }

  /** A link from the training page, including one saved through the sign-in redirect. */
  private takePlanLink(): string {
    const fromUrl = new URLSearchParams(location.search).get('plan');
    const stored = sessionStorage.getItem('cb-plan');
    const id = fromUrl || stored || '';
    if (fromUrl || stored) sessionStorage.removeItem('cb-plan');
    if (fromUrl) history.replaceState(null, '', '/play');
    if (!id || !planById(id)) return '';
    this.selectedPlan = id;
    return id;
  }

  // ---------------------------------------------------------------- world & loop

  /** `menuStart`: the flyover's first metre; the menu then waits for the ground round it to be final, not only most of it. */
  private async loadWorld(routeId: string, menuStart?: number): Promise<void> {
    if (this.world?.route.def.id === routeId && !this.world.roadWriting) return;
    // A real loop's file is its own chunk: fetch it before the route is built.
    if (isRealLoop(routeId)) await ensureLoop(routeId);
    await this.mountWorld(getRoute(this.defById(routeId)), undefined, undefined, menuStart);
  }

  private async mountWorld(route: Route, onProgress?: (visual: number) => void, writing?: RoadWriting, menuStart?: number): Promise<void> {
    await new Promise((r) => setTimeout(r, 30));
    await Promise.all([loadRouteTerrain(route), preloadPropAssets(), loadRealObjects(route)]);
    this.world?.dispose();
    this.world = new World(route, this.canvas, this.graphics, this.profile.graphics, this.profile.timeOfDay, { roadWriting: writing });
    this.graphics = this.world.graphicsRef;
    this.world.setRiderColors([this.profile.colors]);
    // Set before the wait, so the terrain that is waited for is the terrain round the first frame.
    this.world.setFlyoverStart(menuStart ?? route.climbs[0]?.start ?? 0);
    this.world.resize();
    await this.waitForTerrain(onProgress, menuStart !== undefined);
  }

  /**
   * Terrain streams in after the world exists. 0.7 of it is far enough along to ride. The menu
   * (`settled`) also waits for every chunk within `SETTLED_RADIUS` of the camera, at its final
   * detail: the near ground is built coarse first and refined, and a lake or a road edge changes
   * shape while that happens.
   */
  private waitForTerrain(onProgress?: (visual: number) => void, settled = false): Promise<void> {
    const started = performance.now();
    return new Promise((resolve) => {
      const check = () => {
        const loaded = this.world?.loadProgress ?? 0;
        onProgress?.(Math.min(1, loaded / 0.7));
        const elapsed = performance.now() - started;
        const near = !settled || (this.world?.loadProgressWithin(SETTLED_RADIUS) ?? 0) >= 1;
        if ((loaded > 0.7 && near && elapsed > 800) || elapsed > (settled ? 15000 : 20000)) {
          onProgress?.(1);
          resolve();
        } else {
          window.setTimeout(check, 80);
        }
      };
      check();
    });
  }

  private paintRideLoad(route: Route, climb: Climb | undefined, visual: number, reverse = false): void {
    const loadingEl = $('#loading', this.ui);
    const canvas = $<HTMLCanvasElement>('#load-profile', this.ui);
    const span = climb ? { start: climb.start, end: climb.end } : undefined;
    drawLoadProfile(canvas, route, visual, span, reverse);
    loadingEl.setAttribute('aria-valuenow', String(Math.round(Math.max(0, Math.min(1, visual)) * 100)));
    loadingEl.setAttribute('aria-label', `Loading ${climb ? climb.name : route.def.name}`);
  }

  /** Logo and the selected road's side profile. The colour fills with the map. */
  private async presentRideLoad(route: Route, climb?: Climb, reverse = false, writing?: RoadWriting): Promise<void> {
    const loadingEl = $('#loading', this.ui);
    loadingEl.classList.remove('hidden', 'is-leaving');
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const paint = (visual: number) => this.paintRideLoad(route, climb, visual, reverse);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const same = this.world?.route.def.id === route.def.id && sameRoadWriting(this.world.roadWriting, writing);
    if (same) {
      paint(reduce ? 1 : 0);
      if (!reduce) await this.sweepRideLoad(paint, 700);
    } else {
      paint(0);
      await this.mountWorld(route, paint, writing);
      paint(1);
    }
    await new Promise((r) => setTimeout(r, reduce ? 80 : 180));
  }

  private sweepRideLoad(paint: (visual: number) => void, ms: number): Promise<void> {
    const started = performance.now();
    return new Promise((resolve) => {
      const step = (now: number) => {
        const t = Math.min(1, (now - started) / ms);
        paint(t);
        if (t < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }

  private dismissRideLoad(): void {
    const loadingEl = $('#loading', this.ui);
    const done = () => {
      loadingEl.classList.add('hidden');
      loadingEl.classList.remove('is-leaving');
      this.loading = false;
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      done();
      return;
    }
    loadingEl.classList.add('is-leaving');
    window.setTimeout(done, 360);
  }

  private abortRideLoad(): void {
    const loadingEl = $('#loading', this.ui);
    loadingEl.classList.add('hidden');
    loadingEl.classList.remove('is-leaving');
    this.loading = false;
  }

  /**
   * Steps the ride up to `now` in chunks of at most 0.1 s, so slow frames and
   * background tabs do not lose ride time. `maxSec` caps one catch-up.
   */
  private advanceSession(now: number, maxSec: number): void {
    const s = this.session;
    if (s !== this.clockSession) {
      // A new ride starts its clock here.
      this.clockSession = s;
      this.sessionClock = now;
      return;
    }
    if (!s) {
      this.sessionClock = now;
      return;
    }
    let left = Math.min(maxSec, Math.max(0, (now - this.sessionClock) / 1000));
    this.sessionClock = now;
    this.applyBrake();
    while (left > 1e-6 && this.session === s) {
      const h = Math.min(0.1, left);
      s.update(h, this.devices, this.braking);
      left -= h;
      this.autosaveTimer += h;
    }
    if (this.session === s && this.autosaveTimer > 30 && s.state !== 'finished') {
      this.autosaveTimer = 0;
      const snap = s.snapshot();
      void this.storage.saveActiveRide({ id: 'current', summary: snap.summary, samples: snap.samples, savedAt: new Date().toISOString() });
    }
  }

  private syncLaneUsers(s: RideSession, trial = false): LaneUser[] {
    const racers = s.sim.racers;
    const out = this.laneUsers;
    // In a time trial the last rider off the ramp is the broom: the tail car follows them.
    // Riders still waiting on the ramp are not on the road yet.
    let broom = -1;
    let broomAt = -1;
    if (trial) {
      for (const r of racers) {
        if (r.ttStart >= broomAt) {
          broomAt = r.ttStart;
          broom = r.id;
        }
      }
    }
    let n = 0;
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      if (trial && s.sim.time < r.ttStart) continue;
      const u = out[n] ?? (out[n] = { s: 0, lat: 0, speed: 0, dir: 1, broom: false });
      u.s = r.s;
      u.lat = r.lat;
      u.speed = r.v;
      u.dir = r.direction;
      u.broom = r.id === broom;
      n++;
    }
    out.length = n;
    return out;
  }

  /** Menus and the garage draw at about 30 fps on every window size. A ride draws every display frame. */
  private static readonly MENU_FRAME_MS = 1000 / 30;
  /**
   * Share of the window a glass panel must cover to count as covering it. Perf: behind
   * such a panel the scene is blurred and 82 % dimmed, so bloom is left out
   * (`Graphics.lite`). The frame rate stays the same: the scene still moves in the margins
   * and through the glass, and fewer frames read as lag.
   */
  private static readonly COVER_SHARE = 0.55;
  private panelArea = 0;
  private panelGlass = false;
  private menuCovered = false;

  private updateMenuCover(): void {
    const view = window.innerWidth * window.innerHeight;
    this.menuCovered = this.panelGlass && view > 0 && this.panelArea >= App.COVER_SHARE * view;
  }

  private loop() {
    const now = performance.now();
    this.syncOverlayPointer();
    this.advanceSession(now, FRAME_CATCH_UP_SEC);
    // Perf: the AI power meter reads the riders once per drawn frame, not every physics substep.
    // A hidden tab draws no frames, so its catch-up never reads it (the first frame back settles it in one go).
    this.session?.settleMeter();
    const world = this.world;
    // A 2 ms allowance, so a 60 Hz display lands on every second frame and not every third.
    if (world && !this.session && now - this.last < App.MENU_FRAME_MS - 2) {
      requestAnimationFrame(() => this.loop());
      return;
    }
    // Rendering stays capped; the ride itself catches up to real time.
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (world) {
      const s = this.session;
      // Dynamic resolution only while riding; the menus run at a fixed 30 fps.
      world.graphicsRef.adaptive = !!s;
      world.graphicsRef.lite = !s && this.menuCovered;
      if (s) {
        const poses = s.riderPoses(world);
        const trial = s.config.career?.road.timeTrial === true;
        const riders = this.syncLaneUsers(s, trial);
        const waiting = trial && s.sim.time < s.player.ttStart;
        const focusS = s.watchingFinish ? s.sim.finishLine : waiting ? s.sim.opts.startS : s.player.s;
        const spin = s.watchingFinish ? (s.sim.raceDir() > 0 ? Math.PI : 0) : s.sim.facingAngle();
        const ramp = trial ? { s: s.sim.opts.startS, dir: s.sim.raceDir() } : undefined;
        world.update(dt, focusS, s.drawLat(s.player), poses, riders, spin, ramp);
        this.updateRiderTag(s, poses, world);
        this.updateSound(s, dt);
        this.hudTimer += dt;
        if (this.hudTimer > 0.1) {
          this.hudTimer = 0;
          this.hud.update(s, this.devices, now);
          this.roadAhead.update(s, now);
          this.refreshTools();
          this.announceSegments(s);
          this.syncCareerRide(s);
        }
      } else {
        this.riderTag.hide();
        const garageS = 40;
        world.poseAt(garageS, 0, this.garagePose);
        this.garagePose.visible = this.screen === 'garage';
        this.garagePose.crank += dt * (this.screen === 'garage' ? 3 : 0);
        this.garagePose.wheel += dt * (this.screen === 'garage' ? 7.5 : 0);
        world.update(dt, garageS, 0, [this.garagePose]);
      }
    }
    requestAnimationFrame(() => this.loop());
  }

  // ---------------------------------------------------------------- devices bar

  private renderDevices(s: DeviceStatus) {
    const el = document.getElementById('devices');
    if (!el) return;
    el.innerHTML = this.devicesView(s);
    const paused = this.overlay.querySelector('.pause-devices');
    if (paused) paused.innerHTML = this.devicesView(s);
    $$('[data-act]', el).forEach((b) => b.addEventListener('click', () => this.onDeviceAction(b.dataset.act!)));
    if (s.error) toast(s.error, 'error', 7000);
  }

  /** While the tutorial runs, the virtual trainer is not shown: published versions have none. */
  private devicesView(s: DeviceStatus): string {
    const hide = !!this.tutorial && this.devices.isVirtual;
    return devicesHtml(hide ? { ...s, trainer: 'disconnected' } : s, this.devices.isVirtual && !hide);
  }

  private onDeviceAction(act: string) {
    if (act === 'connect-trainer') {
      if (!bluetoothSupported()) {
        toast('Web Bluetooth is not available. Please open CycleBuddy in Google Chrome or Microsoft Edge.', 'error', 7000);
        return;
      }
      void this.devices.connectTrainer();
    } else if (act === 'connect-hr') void this.devices.connectHeartRate();
    else if (act === 'virtual') {
      this.devices.useVirtualTrainer(Math.round(this.profile.ftp * 0.7));
      toast('Virtual trainer on: use the Up/Down arrow keys to change power.', 'info');
    }
  }

  // ---------------------------------------------------------------- screens

  /** The path of where the rider is now (`playPath.ts`): Career, Hill climb, Free ride and Training have their own. */
  private currentPlayPath(): string {
    return playPath({ screen: this.screen, freeRegion: this.freeRegion, plan: this.selectedPlan, trainRegion: this.trainRegion });
  }

  /** Puts the path of the current screen in the address bar, as a new history entry unless `replace`. */
  private syncPlayPath(replace = false): void {
    const want = this.currentPlayPath();
    const now = location.pathname.replace(/\/$/, '') || '/';
    if (now === want) return;
    if (replace) history.replaceState({ screen: this.screen }, '', want);
    else history.pushState({ screen: this.screen }, '', want);
  }

  private onPlayPath(): void {
    if (this.session) {
      this.syncPlayPath();
      return;
    }
    if ((location.pathname.replace(/\/$/, '') || '/') === this.currentPlayPath()) return;
    this.applyPlayPath(parsePlayPath(location.pathname));
    this.render();
  }

  /**
   * Opens the screen a path names. A path that names something the app cannot show (a plan that
   * is not there, a road list with no workout chosen) opens the nearest screen that works, and
   * the address bar is corrected to match.
   */
  private applyPlayPath(view: PlayView): void {
    let screen: Screen = view.screen;
    if (screen === 'plan' || screen === 'train-route') {
      if (view.plan && planById(view.plan)) this.selectedPlan = view.plan;
      else screen = 'plans';
    }
    // The road list needs the workout chosen on the plan page, which a fresh page load does not have.
    if (screen === 'train-route' && !this.selectedTrainWorkout()) screen = 'plan';
    if (screen === 'career' && this.screen === 'home') this.enterCareer();
    if (screen === 'race') this.enterHillClimb();
    if (screen === 'free') {
      this.freeRegion = view.freeRegion;
      if (this.freeRegion) this.pickFreeRoute();
    }
    if (screen === 'train-route') {
      this.trainRegion = view.trainRegion;
      if (this.trainRegion) this.pickTrainRoad();
    }
    this.screen = screen;
    this.syncPlayPath(true);
    if (screen === 'plans' || screen === 'plan') void this.openTraining();
  }

  /** Opens Hill climb on its New race tab. */
  private enterHillClimb(): void {
    this.raceTab = 'new';
    this.raceOpen = null;
    this.raceRides = null;
    this.raceSamples.clear();
  }

  /** The play menu opens the season menu. A prepared race stays on the Continue card. */
  private enterCareer(): void {
    const state = this.career.state;
    if (state) this.career.tab = state.mustPick ? 'pick' : state.seasonOver ? 'transfer' : 'hub';
  }

  /**
   * `freeRegion` opens Free ride inside that landscape. With no region, Free ride
   * starts on the landscape cards.
   */
  private go(screen: Screen, freeRegion?: string) {
    if (screen === 'history' && this.screen === 'home') {
      const today = new Date();
      // A rider without Premium starts on a tab they can read.
      this.analyticsPage = analyticsOpen('dashboard') ? 'dashboard' : 'rides';
      this.analyticsYear = today.getFullYear();
      this.analyticsMonthIndex = today.getMonth();
      this.analyticsDay = null;
    }
    if (screen === 'race' && this.screen === 'home') this.enterHillClimb();
    if (screen === 'free' && this.screen !== 'free') this.freeRegion = freeRegion ?? null;
    if (screen === 'career' && this.screen === 'home') this.enterCareer();
    this.screen = screen;
    this.syncPlayPath();
    if (screen === 'plans' || screen === 'plan') {
      void this.openTraining();
      return;
    }
    this.render();
  }

  private async openTraining() {
    const screen = this.screen;
    const rides = await this.storage.listRides();
    if (this.screen !== screen) return;
    this.doneKeys = progressFromRides(rides);
    this.ftpHistory = compareFtpTests(ftpTestsFromRides(rides));
    this.render();
  }

  private render() {
    this.syncNavBack();
    this.roadPicker?.stop();
    this.roadPicker = null;
    if (this.session) {
      this.panel.innerHTML = '';
      return;
    }
    if (this.screen === 'garage') {
      this.garageFrom ??= this.profile.colors;
      this.savedLook ??= this.profile.colors;
    } else {
      this.leaveGarage();
      this.garagePart = FIRST_PART;
      this.garageDrag = null;
      this.world?.setRiderColors([this.profile.colors]);
    }
    if (this.world) {
      this.world.cameraMode = this.screen === 'garage' ? 'garage' : 'flyover';
      // Nothing drives past the rider while they look at the bike.
      this.world.setTrafficEnabled(this.screen !== 'garage');
      this.world.setGarageShot(GARAGE_PARTS[this.garagePart].shot);
    }
    const views: Record<Screen, () => string> = {
      home: () => this.viewHome(),
      // Perf: many stages ride real loops, fetched on demand; the screens measure every stage, so they wait (bindCareer).
      career: () => careerRoadsReady() ? careerHtml(this.career, this.profile.name || 'You') : '<div class="panel-body"><p class="muted">Loading the stage roads…</p></div>',
      free: () => this.viewFree(),
      race: () => this.viewRace(),
      pro: () => proRaceHtml(this.proChoice, this.profile.ftp / Math.max(30, this.profile.weightKg)),
      plans: () => this.viewPlans(),
      plan: () => this.viewPlan(),
      'train-route': () => this.viewTrainRoute(),
      garage: () => this.viewGarage(),
      history: () => '<div class="panel-body"><p>Loading...</p></div>',
      settings: () => this.viewSettings(),
      help: () => this.viewHelp(),
      // The data credits the map and terrain licences ask for: the help screen, on its Credits tab.
      credits: () => this.viewHelp('credits'),
    };
    const careerHub = this.screen === 'career' && this.career.tab === 'hub' && !this.career.stopped();
    this.panel.className = `screen-${this.screen}${careerHub ? ' career-hub' : ''}`;
    // Home, the career hub and the garage are see-through or a side panel; every other screen is a glass panel.
    this.panelGlass = this.screen !== 'home' && this.screen !== 'garage' && !careerHub;
    this.updateMenuCover();
    this.panel.innerHTML = views[this.screen]();
    const rider = document.getElementById('home-rider');
    if (rider) {
      if (this.screen === 'home') {
        const p = this.profile;
        rider.hidden = false;
        rider.textContent = `${p.name || 'Rider'} · ${p.weightKg} kg · FTP ${p.ftp} W · ${(p.ftp / p.weightKg).toFixed(2)} W/kg`;
        rider.hidden = true; // the new menu shows the rider line itself
      } else rider.hidden = true;
    }
    $$('[data-go]', this.panel).forEach((b) => b.addEventListener('click', () => this.go(b.dataset.go as Screen)));
    $$('[data-tutorial]', this.panel).forEach((b) => b.addEventListener('click', () => this.startTutorial('again')));
    const binders: Partial<Record<Screen, () => void>> = {
      free: () => this.bindFree(),
      career: () => this.bindCareer(),
      race: () => this.bindRace(),
      pro: () => bindProRace(this.panel, this.proChoice, () => this.render(), () => this.startQuickRace()),
      home: () => this.bindHome(),
      plans: () => this.bindPlans(),
      plan: () => this.bindPlan(),
      'train-route': () => this.bindTrainRoute(),
      garage: () => this.bindGarage(),
      settings: () => this.bindSettings(),
      help: () => this.bindHelp(),
      credits: () => this.bindHelp(),
      history: () => void this.renderHistory(),
    };
    binders[this.screen]?.();
  }

  /** One Back button, in the top-left of the bar. A plan returns to the plan list. A road screen returns to its landscape, then to the plan. A career page returns to the season. */
  private syncNavBack(): void {
    const button = $<HTMLButtonElement>('#nav-back', this.ui);
    button.hidden = !!this.session || this.screen === 'home';
  }

  private onNavBack(): void {
    if (this.screen === 'race' && this.raceTab === 'history' && this.raceOpen) {
      this.raceOpen = null;
      this.render();
      return;
    }
    if (this.screen === 'free' && this.freeRegion) {
      this.freeRegion = null;
      this.syncPlayPath();
      this.render();
      return;
    }
    if (this.screen === 'train-route') {
      if (this.trainRegion) {
        this.trainRegion = null;
        this.syncPlayPath();
        this.render();
        return;
      }
      this.go('plan');
      return;
    }
    if (this.screen === 'plan') {
      this.go('plans');
      return;
    }
    if (this.screen === 'career' && this.career.state && this.career.tab !== 'hub' && this.career.tab !== 'pick') {
      if (this.career.tab === 'teams' && this.career.browseTeam) {
        this.career.browseTeam = null;
        this.render();
        return;
      }
      this.career.tab = 'hub';
      this.render();
      return;
    }
    this.go('home');
  }

  // ---- Premium

  /** The switch on localhost (`premium.ts`): the game as a rider with or without Premium. */
  private paintPlayAs(): void {
    const button = this.ui.querySelector('#play-as');
    if (button) button.innerHTML = `Playing as <b>${playAs() === 'free' ? 'Free' : 'Premium'}</b>`;
  }

  private switchPlan(): void {
    if (this.session || this.loading) return;
    this.leaveGarage();
    setPlayAs(playAs() === 'free' ? 'premium' : 'free');
    this.paintPlayAs();
    if (!hasPremium()) {
      // What was chosen as a Premium rider may be locked now.
      this.reverseRoutes.clear();
      if (!raceOpen(this.selectedClimb)) this.selectedClimb = '';
      this.climbPicks.clear();
      this.climbReversed = false;
      if (this.freeRegion) this.pickFreeRoute();
      if (this.trainRegion) this.pickTrainRoad();
    }
    this.overlay.innerHTML = '';
    this.render();
  }

  private offerPremium(offer: Offer): void {
    openOffer(this.overlay, offer, () => toast(canSwitchPlan() ? 'Payment is not built yet. The switch in the top bar plays as Premium.' : 'Premium is not on sale yet.', 'info', 5000));
  }

  /** Puts the lock line where the Start button is, or takes it away (`offer` null). */
  private paintLock(offer: (Offer & { foot: string; under: string }) | null): void {
    const slot = this.panel.querySelector<HTMLElement>('.lock-slot');
    if (!slot) return;
    slot.closest('.panel-foot')?.classList.toggle('is-locked', !!offer);
    slot.innerHTML = offer ? lockFootHtml(offer.foot, offer.under, offer.instead?.label) : '';
    if (!offer) return;
    slot.querySelector('[data-instead]')?.addEventListener('click', () => offer.instead?.go());
    slot.querySelector('[data-unlock]')!.addEventListener('click', () => this.offerPremium(offer));
  }

  /** The lock line for a road in Free ride or Training. Null: it can be ridden. */
  private roadLock(row: PickRow | undefined, rows: readonly PickRow[], category: string, choose: (id: string) => void): (Offer & { foot: string; under: string }) | null {
    if (!row || !row.locked) return null;
    const open = rows.find((item) => !item.locked);
    const instead: Instead | undefined = open && { label: `Ride ${open.name} free`, go: () => choose(open.id) };
    return {
      foot: `${row.name} is in Premium`,
      under: `Every ${this.roadNoun(category)[0]} opens with it. The first 14 days are free.`,
      title: `Ride ${row.name}`,
      text: 'This road opens with Premium, together with every other one in the game.',
      instead,
    };
  }

  /**
   * The last check before any ride: what the menus lock cannot be started another way either.
   * Null: it can be ridden.
   */
  private lockedRide(mode: SessionMode, launch: CareerLaunch | null): Offer | null {
    if (hasPremium()) return null;
    const text = 'It opens with Premium, together with everything else in the game.';
    if (launch) return !('quick' in launch) && this.career.stopped() ? this.careerOffer() : null;
    if (mode === 'race') return raceOpen(this.selectedClimb) ? null : { title: 'This race is in Premium', text };
    if (mode === 'train' && !planOpen(this.selectedPlan)) return { title: 'This plan is in Premium', text };
    if (!roadOpen(mode === 'train' ? this.trainRoute : this.selectedRoute)) return { title: 'This road is in Premium', text };
    return mode === 'free' && this.reverseRoutes.has(this.selectedRoute) ? REVERSE_OFFER : null;
  }

  private careerOffer(): Offer {
    const race = this.career.stopped();
    return {
      title: race ? `Ride ${race.name}` : 'Ride the whole season',
      text: 'Ride the rest of this season and every season after it. Your team, points and results stay as they are.',
    };
  }

  private header(title: string, subtitle = ''): string {
    return `<div class="panel-head"><h2>${title}</h2>${subtitle ? `<p class="muted">${subtitle}</p>` : ''}</div>`;
  }

  private viewHome(): string {
    const trainer = this.devices.hasTrainer ? 'Trainer connected' : 'No trainer yet';
    return homeHtml({ name: this.profile.name, weightKg: this.profile.weightKg, ftp: this.profile.ftp, trainer }, brandLogo());
  }

  private bindHome(): void {
    const canvas = this.panel.querySelector<HTMLCanvasElement>('[data-climb-profile]');
    const c = canvas ? REAL_CLIMBS.find((x) => x.id === canvas.dataset.climbProfile) : undefined;
    if (canvas && c) {
      // Perf: a real road's track is fetched on demand, so the home menu draws its profile once it arrives.
      void ensureTrack(c.id)
        .then(() => {
          if (!canvas.isConnected) return;
          const route = getRoute(realClimbRoute(c));
          const climb = route.climbs[0];
          if (!climb) return;
          // The card opens on the published figures; the game may time the climb from further up.
          paintTodayFacts(this.panel, climb, climbAscent(route, climb), this.profile.ftp / Math.max(30, this.profile.weightKg));
          requestAnimationFrame(() => drawRoadbook(canvas, route, { from: climb.start, to: climb.end, binM: 1000, compact: true }));
        })
        .catch(() => undefined);
    }
    this.panel.querySelector<HTMLElement>('[data-ride-climb]')?.addEventListener('click', (e) => {
      const id = (e.currentTarget as HTMLElement).dataset.rideClimb ?? '';
      const climb = REAL_CLIMB_MAP.get(id);
      if (climb) {
        this.selectedRoute = climb.id;
        this.startIndex = 0;
      }
      this.go('free', REAL_RIDE.id);
    });
  }

  private startQuickRace(): void {
    const launch = launchQuickRace({
      ...this.proChoice,
      ftpWkg: this.profile.ftp / Math.max(30, this.profile.weightKg),
      colors: { ...this.profile.colors },
    });
    if (!launch) {
      toast('That stage could not be built.', 'error');
      return;
    }
    this.pendingLaunch = launch;
    void this.startRide('race');
  }

  // ---- Free ride

  private defById(id: string): RouteDef {
    if (isRealLoop(id)) return realLoopRoute(id);
    const climb = REAL_CLIMB_MAP.get(id);
    if (climb) return realClimbRoute(climb);
    return getRouteDef(id);
  }

  /**
   * A generated loop's row. The rows of real roads come from the generated indexes, equal to what
   * the built road measures (`trackIndex.test.ts`, `loops.test.ts`), so a list needs no files.
   */
  private generatedRow(def: RouteDef): RoadRow {
    const r = getRoute(def);
    return { id: def.id, name: def.name, description: def.description, difficulty: def.difficulty, lengthM: r.length, gainM: r.totalAscent };
  }

  /** A real road comes back down the way it went up, so its row gives the figures of the climb alone. */
  private realClimbRow(c: RealClimb): RoadRow {
    const stats = realRoadStats(c.id);
    const route = stats ? undefined : getRoute(realClimbRoute(c));
    const climb = route?.climbs[0];
    return {
      id: c.id,
      ...shortName(c.name),
      description: c.description,
      difficulty: realRoadDifficulty(c),
      lengthM: stats?.climbLength ?? climb?.length ?? 0,
      gainM: stats?.climbAscent ?? (route && climb ? climbAscent(route, climb) : 0),
      country: c.country,
      region: c.region,
    };
  }

  private loopRow(id: string): RoadRow {
    const place = routeStats(id);
    const stats = loopStats(id) ?? place!;
    return {
      id, name: stats.name, description: stats.description, difficulty: stats.difficulty, lengthM: stats.length, gainM: stats.ascent, country: place?.country, region: place?.region,
    };
  }

  /** The road behind this id can be built now (its real track or real loop is fetched, or it needs none). */
  private roadReady(id: string): boolean {
    return trackReady(id) && loopReady(id);
  }

  /** The roads of a Free ride or Training list: Real climbs, Real routes or a landscape. */
  private roadsIn(category: string): RoadRow[] {
    return this.rowsOf(category).map((row) => (roadOpen(row.id) ? row : { ...row, locked: true }));
  }

  /** The first road of a list as it is sorted now: a free one, for a rider without Premium. */
  private firstRoad(rows: readonly RoadRow[], pick: PickState): RoadRow | undefined {
    const sorted = sortRows(rows, pick.sort, pick.desc) as RoadRow[];
    return sorted.find((row) => !row.locked) ?? sorted[0];
  }

  private rowsOf(category: string): RoadRow[] {
    if (category === REAL_RIDE.id) return realRoadClimbs().map((c) => this.realClimbRow(c));
    // Real routes: famous loops on their real roads (src/routes/real/loops.ts, routes/).
    if (category === REAL_ROUTES.id) return realRouteIds().map((id) => this.loopRow(id));
    const region = rideRegion(category);
    if (!region) return [];
    const listed = new Set(listedRoutes(region));
    // Real loops: real roads in this landscape's nature (src/routes/real/loops.ts).
    return [...ROUTES.filter((def) => listed.has(def.id)).map((def) => this.generatedRow(def)), ...loopsInRegion(region).map((id) => this.loopRow(id))];
  }

  private freeRoads(): RoadRow[] {
    const rows = this.roadsIn(this.freeRegion ?? '');
    // Ride it now can pick a published climb that has no 1:1 road yet. Show that one here so the rider can start it.
    const chosen = this.freeRegion === REAL_RIDE.id ? REAL_CLIMB_MAP.get(this.selectedRoute) : undefined;
    if (chosen && !rows.some((row) => row.id === chosen.id)) rows.push({ ...this.realClimbRow(chosen), locked: !roadOpen(chosen.id) });
    return rows;
  }

  /** A landscape's loops have no country: they show no real places. */
  private roadSorts(category: string): PickSort[] {
    return this.specialRegion(category) ? ['distance', 'elevation', 'type', 'country'] : ['distance', 'elevation', 'type'];
  }

  private roadNoun(category: string): [string, string] {
    return category === REAL_RIDE.id ? ['climb', 'climbs'] : category === REAL_ROUTES.id ? ['route', 'routes'] : ['loop', 'loops'];
  }

  /**
   * The right side of a Free ride or Training list for one road: the way up of a real climb, the
   * whole lap of anything else. Before the road's file is here, its name and index figures.
   */
  private roadDetail(row: RoadRow, category: string, reverse = false): RoadDetail {
    const real = category === REAL_RIDE.id;
    const route = this.roadReady(row.id) ? getRoute(this.defById(row.id)) : null;
    const published = REAL_CLIMB_MAP.get(row.id);
    return {
      id: row.id,
      name: row.name,
      where: placeLine([row.region, row.country].filter(Boolean).join(', ') || rideRegion(category)?.name, row),
      line: row.description,
      lengthM: row.lengthM,
      gainM: row.gainM,
      route,
      kind: real ? 'climb' : 'lap',
      climb: real ? route?.climbs[0] : undefined,
      best: (climb) => this.bestOn(climb),
      reverse,
      hairpins: published?.hairpins,
      sources: published ? sourceHosts(published.sources ?? []) : undefined,
      picture: real ? undefined : `/route-previews/${row.id}.jpg`,
    };
  }

  /** Your best time on a climb, at today's length (its start line can have moved). */
  private bestOn(climb: Climb): ClimbEffort | undefined {
    let best: ClimbEffort | undefined;
    for (const e of this.climbEfforts) {
      if (e.climbId === climb.id && sameClimbLength(e.lengthM, climb.length) && (!best || e.timeSec < best.timeSec)) best = e;
    }
    return best;
  }

  /** Your best times are read when a road list opens; the panel shows them once they are here. */
  private loadBestTimes(picker: RoadPicker): void {
    void this.storage.listClimbEfforts().then((efforts) => {
      this.climbEfforts = efforts;
      if (this.roadPicker === picker && efforts.length) picker.redraw();
    });
  }

  private freeDetail(id: string): RoadDetail | null {
    const category = this.freeRegion ?? '';
    const row = this.freeRoads().find((item) => item.id === id);
    if (!row) return null;
    const reverse = this.reverseRoutes.has(id);
    const detail = this.roadDetail(row, category, reverse);
    const { ftp, weightKg } = this.profile;
    const height = this.profile.heightCm ?? null;
    const { route, climb } = detail;
    detail.estimate = { label: climb || detail.kind === 'climb' ? 'Est. climb' : 'Est. lap', time: '' };
    if (route) {
      const seconds = climb ? estimateTime(route, climb.start, climb.end, ftp, weightKg, 0.72, height) : estimateLap(route, ftp, weightKg, 0.72, reverse, height);
      detail.estimate.time = formatDuration(seconds);
    }
    // A real climb is ridden up: no other way round to choose.
    if (detail.kind === 'lap') detail.controls = `<label class="rd-reverse"><input type="checkbox" data-reverse ${reverse ? 'checked' : ''} /> Ride in reverse${hasPremium() ? '' : ` ${LOCK}`}</label>`;
    detail.note = `Time estimated at 72% of your FTP (${Math.round(ftp * 0.72)} W).`;
    return detail;
  }

  private freeView(): PickerView {
    const category = this.freeRegion ?? '';
    return { rows: this.freeRoads(), sorts: this.roadSorts(category), state: this.freePick, selected: this.selectedRoute, noun: this.roadNoun(category) };
  }

  private viewFree(): string {
    if (this.freeRegion && !this.specialRegion(this.freeRegion) && !rideRegion(this.freeRegion)) this.freeRegion = null;
    if (!this.freeRegion) return this.viewFreeWorlds();
    return this.viewFreeRoutes();
  }

  private regionCards(): string {
    return RIDE_REGIONS.map((region) => {
      const ids = [...listedRoutes(region), ...loopsInRegion(region)];
      const loops = countHtml(ids.length, ids.filter(roadOpen).length, 'loop');
      return `
        <button class="region-card" type="button" data-region="${region.id}">
          <img src="${region.image ?? `/route-previews/${region.cover}.jpg`}" alt="" width="400" height="225" decoding="async" loading="lazy" />
          <span class="region-copy"><b>${esc(region.name)}</b><small>${loops}</small></span>
        </button>`;
    }).join('');
  }

  private viewFreeWorlds(): string {
    return `
      ${this.header('Free Ride', 'Choose a landscape, or the real climbs.')}
      <div class="panel-body">
        <div class="region-grid free-worlds">${this.realClimbCard()}${this.realRoutesCard()}${this.regionCards()}</div>
      </div>`;
  }

  private realClimbCard(): string {
    const climbs = realRoadClimbs();
    const label = countHtml(climbs.length, climbs.filter((c) => roadOpen(c.id)).length, 'climb');
    return `
        <button class="region-card region-real" type="button" data-region="${REAL_RIDE.id}">
          <img src="${REAL_RIDE.image}" alt="" width="1200" height="712" decoding="async" loading="lazy" />
          <span class="region-copy"><b>${esc(REAL_RIDE.name)}</b><small>${label}</small></span>
        </button>`;
  }

  /** Real climbs and Real routes are categories of their own, not landscapes. */
  private specialRegion(id: string): boolean {
    return id === REAL_RIDE.id || id === REAL_ROUTES.id;
  }

  private realRoutesCard(): string {
    const count = realRouteIds().length;
    if (!count) return '';
    const label = countHtml(count, realRouteIds().filter(roadOpen).length, 'route');
    return `
        <button class="region-card region-real" type="button" data-region="${REAL_ROUTES.id}">
          <img src="${REAL_ROUTES.image}" alt="" width="1200" height="712" decoding="async" loading="lazy" />
          <span class="region-copy"><b>${esc(REAL_ROUTES.name)}</b><small>${label}</small></span>
        </button>`;
  }

  private viewFreeRoutes(): string {
    const category = this.trainCategory(this.freeRegion);
    return `
      ${this.header(category?.name ?? 'Free Ride', category?.line ?? 'Choose a loop and where to start.')}
      <div class="panel-body pick-body">${roadPickerHtml(this.freeView())}</div>
      <div class="panel-foot stack free-foot">
        <div class="lock-slot"></div>
        <div class="buddy-setup">
          <label class="check"><input type="checkbox" id="buddy-on" ${this.buddyOn ? 'checked' : ''} /> Ride with a buddy</label>
          <div class="buddy-efforts" id="buddy-efforts" ${this.buddyOn ? '' : 'hidden'}>
            <label><span>Flat</span><b id="buddy-flat-label">${this.buddyReadout(this.buddyFlat)}</b>
              <input type="range" min="1" max="6" step="0.1" value="${this.buddyFlat}" id="buddy-flat" />
            </label>
            <label><span>Hills 2–5%</span><b id="buddy-hill-label">${this.buddyReadout(this.buddyHill)}</b>
              <input type="range" min="1" max="6" step="0.1" value="${this.buddyHill}" id="buddy-hill" />
            </label>
            <label><span>Mountains &gt;5%</span><b id="buddy-mountain-label">${this.buddyReadout(this.buddyMountain)}</b>
              <input type="range" min="1" max="6" step="0.1" value="${this.buddyMountain}" id="buddy-mountain" />
            </label>
          </div>
        </div>
        <div class="starts"></div>
        <button class="btn big" id="start-free">Start ride</button>
      </div>`;
  }

  /** W/kg and the watts that effort is at the player's weight. */
  private buddyReadout(wkg: number): string {
    const watts = Math.round(wkg * this.profile.weightKg);
    return `${wkg.toFixed(1)} W/kg · ${watts}\u00a0W`;
  }

  /**
   * Perf: fetches what a ride on this road needs (track, height grids, land cover, tree and rock
   * models) while the rider is still choosing, so Start only builds the world. All of it is cached;
   * calling it again for the same road costs nothing.
   */
  private prefetchRide(id: string): void {
    void preloadPropAssets();
    if (isRealLoop(id)) {
      void ensureLoop(id)
        .then(() => prefetchTerrain(realLoopRoute(id).track?.terrain))
        .catch(() => undefined);
      return;
    }
    const c = REAL_CLIMB_MAP.get(id);
    if (!c || !hasRealRoad(id)) return;
    void ensureTrack(id)
      .then(() => prefetchTerrain(realClimbRoute(c).track?.terrain))
      .catch(() => undefined);
  }

  /** The same, once the rider has stopped on a road: going down the list by key fetches nothing big. */
  private prefetchSoon(id: string): void {
    clearTimeout(this.prefetchTimer);
    this.prefetchTimer = window.setTimeout(() => {
      if (!this.session) this.prefetchRide(id);
    }, 500);
  }

  private loadRoad(id: string): Promise<void> {
    return Promise.all([ensureTrack(id), ensureLoop(id)]).then(() => undefined);
  }

  private roadLoadFailed(): void {
    toast('Could not load that road. Check the connection.', 'error');
  }

  /** Keeps the selected road in the open Free ride list: the first road of it when the selection is elsewhere. */
  private pickFreeRoute(): void {
    const routes = this.freeRoads();
    if (routes.some((row) => row.id === this.selectedRoute && !row.locked)) return;
    const first = this.firstRoad(routes, this.freePick);
    if (!first) return;
    this.selectedRoute = first.id;
    this.startIndex = 0;
  }

  private bindFree() {
    if (this.freeRegion) this.prefetchRide(this.selectedRoute);
    $$('[data-region]', this.panel).forEach((el) =>
      el.addEventListener('click', () => {
        const id = el.dataset.region;
        if (!id || (!this.specialRegion(id) && !rideRegion(id))) return;
        this.freeRegion = id;
        this.freePick.query = '';
        this.pickFreeRoute();
        this.syncPlayPath();
        this.render();
      }),
    );
    if (!this.freeRegion) return;
    this.roadPicker = bindRoadPicker($('.road-picker', this.panel), this.freeView(), {
      detail: (id) => this.freeDetail(id),
      load: (id) => this.loadRoad(id),
      onLoaded: () => this.paintStarts(),
      onLoadError: () => this.roadLoadFailed(),
      onSelect: (id) => {
        this.selectedRoute = id;
        this.startIndex = 0;
        this.prefetchSoon(id);
        this.paintStarts();
        this.paintFreeLock();
      },
      onReverse: (id, reverse) => {
        if (reverse && !hasPremium()) {
          // After the picker has drawn the box again, unticked, and put the focus on it.
          setTimeout(() => this.offerPremium(REVERSE_OFFER));
          return;
        }
        if (reverse) this.reverseRoutes.add(id);
        else this.reverseRoutes.delete(id);
        // The other way round the starts are the feet and summits of the reverse sides.
        this.startIndex = 0;
        this.paintStarts();
      },
    });
    this.loadBestTimes(this.roadPicker);
    this.paintStarts();
    this.paintFreeLock();
    const buddyOn = $<HTMLInputElement>('#buddy-on', this.panel);
    const efforts = $('#buddy-efforts', this.panel);
    buddyOn.addEventListener('change', () => {
      this.buddyOn = buddyOn.checked;
      efforts.hidden = !this.buddyOn;
    });
    const bindBuddy = (id: string, labelId: string, set: (n: number) => void) => {
      const slider = $<HTMLInputElement>(id, this.panel);
      slider.addEventListener('input', () => {
        const n = Math.round(Number(slider.value) * 10) / 10;
        set(n);
        $(labelId, this.panel).textContent = this.buddyReadout(n);
      });
    };
    bindBuddy('#buddy-flat', '#buddy-flat-label', (n) => (this.buddyFlat = n));
    bindBuddy('#buddy-hill', '#buddy-hill-label', (n) => (this.buddyHill = n));
    bindBuddy('#buddy-mountain', '#buddy-mountain-label', (n) => (this.buddyMountain = n));
    $('#start-free', this.panel).addEventListener('click', () => void this.startRide('free'));
  }

  private paintFreeLock(): void {
    const rows = this.freeRoads();
    this.paintLock(this.roadLock(rows.find((row) => row.id === this.selectedRoute), rows, this.freeRegion ?? '', (id) => {
      this.selectedRoute = id;
      this.startIndex = 0;
      this.render();
    }));
  }

  /** Swap the start chips on their own; the list and the road beside it stay. */
  private paintStarts() {
    const host = $('.starts', this.panel);
    if (!this.roadReady(this.selectedRoute)) {
      host.innerHTML = ''; // filled when the road's file arrives (onLoaded)
      return;
    }
    const starts = routeStarts(getRoute(this.defById(this.selectedRoute)), this.reverseRoutes.has(this.selectedRoute));
    if (this.startIndex >= starts.length) this.startIndex = 0;
    host.innerHTML =
      `<span class="muted">Start</span>` +
      starts.map((st, i) => `<button class="chip ${i === this.startIndex ? 'selected' : ''}" data-start="${i}">${esc(st.name)}</button>`).join('');
    $$('[data-start]', host).forEach((el) =>
      el.addEventListener('click', () => {
        this.startIndex = Number(el.dataset.start);
        $$('[data-start]', host).forEach((x) => x.classList.toggle('selected', Number(x.dataset.start) === this.startIndex));
      }),
    );
  }

  // ---- Race

  /** Every Hill climb race (`hillClimbs`), built once every road is fetched; `getRoute` caches the routes, this caches the list. */
  private allClimbs(): HillClimb[] {
    if (this.climbList) return this.climbList;
    const list = hillClimbs();
    if (hillRoadsReady()) this.climbList = list;
    return list;
  }

  /** The loops (ours) or routes (real) that hold climbs of the picked kind, for the filter. */
  private climbLoops(): { id: string; name: string; count: number }[] {
    const kind = this.climbKind ?? 'ours';
    const counts = new Map<string, { name: string; count: number }>();
    for (const { route } of climbsOf(this.allClimbs(), kind, this.climbReversed)) {
      // A famous real climb is its own road: only roads that hold several climbs are filtered.
      if (REAL_CLIMB_MAP.has(route.def.id)) continue;
      const row = counts.get(route.def.id) ?? { name: route.def.name, count: 0 };
      row.count += 1;
      counts.set(route.def.id, row);
    }
    return [...counts.entries()]
      .map(([id, row]) => ({ id, name: row.name, count: row.count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** The climbs of the open kind and way round (and loop, when one is picked). */
  private raceClimbs(): HillClimb[] {
    if (this.climbRoute && !this.climbLoops().some((loop) => loop.id === this.climbRoute)) this.climbRoute = '';
    const kind = this.climbKind ?? 'ours';
    const loop = this.climbRoute;
    return climbsOf(this.allClimbs(), kind, this.climbReversed).filter((item) => !loop || item.route.def.id === loop);
  }

  private climbRow({ route, climb }: HillClimb): PickRow {
    const published = REAL_CLIMB_MAP.get(route.def.id);
    const place = published ?? routeStats(route.def.id);
    return {
      id: climb.id,
      ...(published ? shortName(climb.name) : { name: climb.name }),
      lengthM: climb.length,
      gainM: climbAscent(route, climb),
      grade: climb.avgGrade,
      difficulty: published ? realRoadDifficulty(published) : climbDifficulty(climb.gain),
      country: place?.country,
      region: place?.region,
      loop: published ? undefined : route.def.name,
      locked: !raceOpen(climb.id),
    };
  }

  private climbDetail(id: string): RoadDetail | null {
    const item = this.allClimbs().find((entry) => entry.climb.id === id);
    if (!item) return null;
    const { route, climb } = item;
    const row = this.climbRow(item);
    const published = REAL_CLIMB_MAP.get(route.def.id);
    const { ftp, weightKg } = this.profile;
    // On a route the route's name says where; its region would make the line too long.
    const place = [row.loop ? undefined : row.region, row.country].filter(Boolean).join(', ');
    const about = climb.inspiredBy.replace(/\.?$/, '.');
    return {
      id,
      kind: 'climb',
      best: () => this.bestOn(climb),
      name: row.name,
      where: placeLine(row.loop ? `On ${row.loop}${place ? `, ${place}` : ''}` : place, row),
      line: published ? published.description : about,
      lengthM: climb.length,
      gainM: climbAscent(route, climb),
      route,
      climb,
      hairpins: published?.hairpins,
      sources: published ? sourceHosts(published.sources ?? []) : undefined,
      estimate: { label: 'Your est.', time: formatDuration(estimateTime(route, climb.start, climb.end, ftp, weightKg, 1.0, this.profile.heightCm ?? null)) },
      note: `Time estimated at your FTP (${Math.round(ftp)} W).`,
    };
  }

  /** Opens the list of another kind or way round, on the climb last picked there. */
  private openClimbs(kind: ClimbKind, reversed: boolean): void {
    const key = (k: ClimbKind, back: boolean) => `${k}|${back}`;
    if (this.climbKind) this.climbPicks.set(key(this.climbKind, this.climbReversed), this.selectedClimb);
    this.climbKind = kind;
    this.climbReversed = reversed;
    // An empty pick would fall back to the default climb, which is one of ours.
    this.selectedClimb = this.climbPicks.get(key(kind, reversed)) ?? this.firstClimb();
    this.render();
  }

  /** The switch between the two kinds of climb. Its counts follow the search, so a match in the other list is not missed. */
  private climbKindsHtml(): string {
    const all = this.allClimbs();
    return CLIMB_KINDS.map((item) => {
      const on = item.id === this.climbKind;
      const count = climbsOf(all, item.id, this.climbReversed).filter((entry) => matchesQuery(this.climbRow(entry), this.climbPick.query)).length;
      return `<button type="button"${on ? ' class="active"' : ''} aria-pressed="${on}" data-climb-kind="${item.id}">${item.label}<span>${count}</span></button>`;
    }).join('');
  }

  private climbView(): PickerView {
    const ours = this.climbKind === 'ours';
    const loops = this.climbLoops();
    const total = loops.reduce((sum, loop) => sum + loop.count, 0);
    const options = loops
      .map((loop) => `<option value="${esc(loop.id)}"${loop.id === this.climbRoute ? ' selected' : ''}>${esc(loop.name)} (${loop.count})</option>`)
      .join('');
    return {
      rows: this.raceClimbs().map((item) => this.climbRow(item)),
      sorts: ['distance', 'elevation', 'grade', 'type', ours ? 'loop' : 'country'],
      state: this.climbPick,
      selected: this.selectedClimb,
      noun: ['climb', 'climbs'],
      above: `<div class="climb-kinds" role="group" aria-label="Which climbs">${this.climbKindsHtml()}</div>`,
      beside: `<label class="climb-reversed"><input type="checkbox" id="climb-reversed"${this.climbReversed ? ' checked' : ''} /> Show reversed climbs</label>`,
      below: loops.length
        ? `<label class="climb-loop">${ours ? 'Loop' : 'Route'}
            <select id="climb-route">
              <option value=""${this.climbRoute === '' ? ' selected' : ''}>${ours ? 'All loops' : 'All routes'} (${total})</option>
              ${options}
            </select>
          </label>`
        : '',
    };
  }

  private raceTabsHtml(): string {
    const count = this.raceRowsNow()?.length ?? '';
    const tab = (id: 'new' | 'history', label: string) =>
      `<button type="button" data-race-tab="${id}"${this.raceTab === id ? ' class="active" aria-current="page"' : ''}>${label}</button>`;
    return `<nav class="an-tabs race-tabs" aria-label="Hill climb">${tab('new', 'New race')}${tab('history', `My races <span id="race-count">${count}</span>`)}</nav>`;
  }

  private raceRowsNow(): RaceRow[] | null {
    if (!this.raceRides) return null;
    const climbs = new Map(this.allClimbs().map((item) => [item.climb.id, item.climb]));
    return raceRows(this.raceRides, this.raceEfforts, (id) => {
      const c = climbs.get(id);
      return c ? { name: c.name, lengthM: c.length, gainM: c.gain, avgGrade: c.avgGrade } : null;
    });
  }

  private viewRaceHistory(): string {
    const rows = this.raceRowsNow();
    const open = rows?.find((row) => row.ride.id === this.raceOpen);
    const body = open
      ? raceDetailHtml(open, this.raceSamples.get(open.ride.id) ?? null, this.profile.ftp)
      : raceListHtml(rows);
    return `
      ${this.header('Hill-Climb Race', 'Every Hill climb race saved on your account.')}
      ${this.raceTabsHtml()}
      <div class="panel-body hill-body">${body}</div>`;
  }

  /** Reads the saved races: what is on this computer first, then again after the account's rides arrive. */
  private async loadRaces(): Promise<void> {
    if (this.racesLoading) return;
    this.racesLoading = true;
    try {
      await this.readRaces();
      await syncAccountRides(this.storage).catch((err) => console.error('Ride sync failed', err));
      await this.readRaces();
    } catch (err) {
      console.error('Reading your races failed', err);
    } finally {
      this.racesLoading = false;
    }
  }

  private async readRaces(): Promise<void> {
    const [rides, efforts] = await Promise.all([this.storage.listRides(), this.storage.listClimbEfforts()]);
    const changed = !this.raceRides || this.raceRides.map((r) => r.id).join() !== rides.map((r) => r.id).join();
    this.raceRides = rides;
    this.raceEfforts = efforts;
    if (this.screen !== 'race' || this.session) return;
    if (this.raceTab === 'history') {
      if (changed) this.render();
    } else {
      // Only the count: redrawing the setup page would lose your place in the climbs.
      const count = this.panel.querySelector('#race-count');
      if (count) count.textContent = String(this.raceRowsNow()?.length ?? '');
    }
  }

  private async loadRaceSamples(id: string): Promise<void> {
    if (this.raceSamples.has(id)) return;
    const samples = (await this.storage.getRideSamples(id)) ?? [];
    this.raceSamples.set(id, samples);
    if (this.screen === 'race' && !this.session && this.raceTab === 'history' && this.raceOpen === id) this.render();
  }

  private bindRaceTabs(): void {
    $$('[data-race-tab]', this.panel).forEach((button) =>
      button.addEventListener('click', () => {
        const tab = button.dataset.raceTab === 'history' ? 'history' : 'new';
        if (tab === this.raceTab && !this.raceOpen) return;
        this.raceTab = tab;
        this.raceOpen = null;
        this.raceListScroll = 0;
        this.render();
      }),
    );
  }

  private bindRaceHistory(): void {
    const body = this.panel.querySelector<HTMLElement>('.hill-body');
    if (body && !this.raceOpen) body.scrollTop = this.raceListScroll;
    $$('[data-race-open]', this.panel).forEach((button) =>
      button.addEventListener('click', () => {
        this.raceListScroll = body?.scrollTop ?? 0;
        this.raceOpen = button.dataset.raceOpen ?? null;
        this.render();
      }),
    );
    this.panel.querySelector('[data-race-back]')?.addEventListener('click', () => {
      this.raceOpen = null;
      this.render();
    });
    if (this.raceOpen) void this.loadRaceSamples(this.raceOpen);
  }

  private viewRace(): string {
    // Perf: real-road tracks are fetched on demand; this list measures every climb, so it waits for them (bindRace).
    if (!hillRoadsReady()) return `${this.header('Hill-Climb Race')}<div class="panel-body"><p class="muted">Loading the roads…</p></div>`;
    if (this.raceTab === 'history') return this.viewRaceHistory();
    const all = this.allClimbs();
    if (!this.selectedClimb || !all.some((item) => item.climb.id === this.selectedClimb)) {
      const start = hasPremium() ? 'alpe-du-geant-1' : 'alpe-dhuez-bourg-doisans';
      this.selectedClimb = all.find((item) => item.climb.id === start)?.climb.id ?? all[0]?.climb.id ?? '';
    }
    const picked = all.find((item) => item.climb.id === this.selectedClimb);
    if (!this.climbKind && picked) this.climbReversed = isReversed(picked);
    this.climbKind ??= picked ? climbKindOf(picked.route) : 'ours';
    const climbs = this.raceClimbs();
    if (climbs.length && !climbs.some((item) => item.climb.id === this.selectedClimb)) this.selectedClimb = this.firstClimb();
    return `
      ${this.header('Hill-Climb Race', 'Mass start at the bottom, finish at the summit. The best climber holds your strongest W/kg. Everyone else is spread in even steps down to your slowest.')}
      ${this.raceTabsHtml()}
      <div class="panel-body pick-body">${roadPickerHtml(this.climbView())}</div>
      <div class="panel-foot race-foot">
        <div class="lock-slot"></div>
        <div class="race-setup">
          <div class="effort-grid">
            <label class="field">AI riders <b id="ai-count-label">${this.aiCount}</b>
              <input type="range" min="50" max="100" step="5" value="${this.aiCount}" id="ai-count" />
            </label>
            <label class="field">Strongest <b id="ai-top-label">${this.aiTop.toFixed(1)}</b> W/kg
              <input type="range" min="1.5" max="6.5" step="0.1" value="${this.aiTop}" id="ai-top" />
            </label>
            <label class="field">Slowest <b id="ai-bot-label">${this.aiBottom.toFixed(1)}</b> W/kg
              <input type="range" min="1" max="6" step="0.1" value="${this.aiBottom}" id="ai-bot" />
            </label>
          </div>
          <p class="muted small">Riders are the best climbers from Career, named like T. Pogacnik, who holds the strongest W/kg and never blows up. Between a quarter and a third of the field lose power in the last 30% of the climb. A shorter field leaves out the weaker climbers, and riders with a similar rating can change places.</p>
        </div>
        <button class="btn primary big" id="start-race">Start race</button>
      </div>`;
  }

  /** The top climb of the open list as it is sorted now. */
  private firstClimb(): string {
    const rows = sortRows(this.raceClimbs().map((item) => this.climbRow(item)), this.climbPick.sort, this.climbPick.desc);
    return (rows.find((row) => !row.locked) ?? rows[0])?.id ?? '';
  }

  private paintRaceLock(): void {
    const rows = this.raceClimbs().map((item) => this.climbRow(item));
    const row = rows.find((item) => item.id === this.selectedClimb);
    if (!row?.locked) {
      this.paintLock(null);
      return;
    }
    // A free race of this list, else Alpe d'Huez on the other one.
    const open = this.allClimbs().filter((item) => raceOpen(item.climb.id));
    const found = open.find((item) => rows.some((r) => r.id === item.climb.id)) ?? open[0];
    this.paintLock({
      foot: `Racing ${row.name} is in Premium`,
      under: `You can race ${open.length} climbs for free. Premium opens all of them.`,
      title: `Race up ${row.name}`,
      text: 'Premium opens every Hill climb race, from both sides of the mountain.',
      instead: found && {
        label: `Race ${this.climbRow(found).name} free`,
        go: () => {
          this.selectedClimb = found.climb.id;
          this.climbKind = climbKindOf(found.route);
          this.climbReversed = isReversed(found);
          this.climbRoute = '';
          this.render();
        },
      },
    });
  }

  private bindRace() {
    if (!hillRoadsReady()) {
      void ensureHillClimbRoads()
        .then(() => {
          if (!this.session && this.screen === 'race') this.render();
        })
        .catch(() => toast('Could not load the real roads. Check the connection.', 'error'));
      return;
    }
    this.bindRaceTabs();
    if (!this.raceRides) void this.loadRaces();
    if (this.raceTab === 'history') {
      this.bindRaceHistory();
      return;
    }
    const picker = bindRoadPicker($('.road-picker', this.panel), this.climbView(), {
      detail: (id) => this.climbDetail(id),
      load: () => ensureHillClimbRoads(),
      onSelect: (id) => {
        this.selectedClimb = id;
        this.paintRaceLock();
      },
      onQuery: () => {
        const kinds = this.panel.querySelector('.climb-kinds');
        if (kinds) kinds.innerHTML = this.climbKindsHtml();
      },
    });
    this.roadPicker = picker;
    this.paintRaceLock();
    // The switch is drawn again as you search, so its clicks are caught on the row.
    this.panel.querySelector('.climb-kinds')?.addEventListener('click', (event) => {
      const button = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-climb-kind]') : null;
      if (!button) return;
      const kind: ClimbKind = button.dataset.climbKind === 'real' ? 'real' : 'ours';
      if (kind !== this.climbKind) this.openClimbs(kind, this.climbReversed);
    });
    this.panel.querySelector<HTMLInputElement>('#climb-reversed')?.addEventListener('change', (event) => {
      this.openClimbs(this.climbKind ?? 'ours', (event.target as HTMLInputElement).checked);
      // The screen is drawn again: the keyboard stays on the tick box.
      this.panel.querySelector<HTMLInputElement>('#climb-reversed')?.focus();
    });
    this.panel.querySelector<HTMLSelectElement>('#climb-route')?.addEventListener('change', () => {
      this.climbRoute = $<HTMLSelectElement>('#climb-route', this.panel).value;
      this.render();
    });
    const slider = $<HTMLInputElement>('#ai-count', this.panel);
    slider.addEventListener('input', () => {
      this.aiCount = Number(slider.value);
      $('#ai-count-label', this.panel).textContent = slider.value;
    });
    const top = $<HTMLInputElement>('#ai-top', this.panel);
    const bot = $<HTMLInputElement>('#ai-bot', this.panel);
    const paintEfforts = () => {
      $('#ai-top-label', this.panel).textContent = this.aiTop.toFixed(1);
      $('#ai-bot-label', this.panel).textContent = this.aiBottom.toFixed(1);
      top.value = String(this.aiTop);
      bot.value = String(this.aiBottom);
    };
    top.addEventListener('input', () => {
      this.aiTop = Number(top.value);
      if (this.aiBottom > this.aiTop) this.aiBottom = this.aiTop;
      paintEfforts();
    });
    bot.addEventListener('input', () => {
      this.aiBottom = Number(bot.value);
      if (this.aiTop < this.aiBottom) this.aiTop = this.aiBottom;
      paintEfforts();
    });
    $('#start-race', this.panel).addEventListener('click', () => void this.startRide('race'));
    this.loadBestTimes(picker);
  }

  // ---- Training plans

  private viewPlans(): string {
    const plans = this.planFilter === 'all' ? PLANS : PLANS.filter((plan) => plan.group === this.planFilter);
    const card = (plan: TrainingPlan) => {
      const open = planOpen(plan.id);
      const stats = planStats(plan);
      const done = plan.weeks.reduce((n, week) => n + week.workouts.filter((workout) => this.doneKeys.has(workoutKey(plan.id, workout.id))).length, 0);
      return `
        <button class="route-card plan-card${open ? '' : ' locked'}" data-plan="${plan.id}">
          <div class="route-card-head"><b>${esc(plan.name)}</b>${open ? `<span class="badge ${plan.level === 'Beginner' ? 'flat' : plan.level === 'Advanced' ? 'mountain' : 'hilly'}">${plan.level}</span>` : `<span class="lock-tag">${LOCK}Premium</span>`}</div>
          <p>${esc(plan.who)}</p>
          <div class="stats">
            <span><small>Length</small>${stats.weeks} weeks</span>
            <span><small>Hours</small>${esc(stats.hoursLabel.replace(/^About /, '').replace(' a week', ''))}</span>
            <span><small>Workouts</small>${done}/${stats.workouts}</span>
          </div>
        </button>`;
    };
    const grid = (list: TrainingPlan[]) => `<div class="route-grid">${list.map(card).join('')}</div>`;
    const open = plans.filter((plan) => planOpen(plan.id));
    const shut = plans.filter((plan) => !planOpen(plan.id));
    const cards = shut.length
      ? `${open.length ? `<h3 class="plan-split">Free</h3>${grid(open)}` : ''}<h3 class="plan-split">Premium <small>Open any of them to read every week.</small></h3>${grid(shut)}`
      : grid(open);
    const filters = [{ id: 'all' as const, label: 'All' }, ...GROUPS];
    const last = this.ftpHistory[0];
    return `
      ${this.header('Training Plans', 'The FTP test measures the number the plans use. Every interval after that is a percent of it.')}
      <div class="panel-body">
        <button class="route-card plan-card ftp-test-card" data-plan="${FTP_TEST_PLAN.id}">
          <div class="route-card-head"><b>FTP Test</b><span class="badge hilly">20 min</span></div>
          <p>Ride as hard as you can hold for 20 minutes. Your FTP becomes 95% of that average, and every test is saved so you can compare them.</p>
          <div class="stats">
            <span><small>Your FTP</small>${this.profile.ftp} W</span>
            <span><small>Tests</small>${this.ftpHistory.length}</span>
            <span><small>Latest</small>${last ? `${last.ftp} W` : 'Not yet'}</span>
          </div>
        </button>
        <div class="route-sort">
          ${filters.map((item) => `<button class="chip ${item.id === this.planFilter ? 'selected' : ''}" data-group="${item.id}">${item.label}</button>`).join('')}
        </div>
        ${cards}
      </div>`;
  }

  private bindPlans() {
    $$('[data-group]', this.panel).forEach((el) =>
      el.addEventListener('click', () => {
        const group = el.dataset.group as PlanFilter;
        if (this.planFilter === group) return;
        this.planFilter = group;
        this.render();
      }),
    );
    $$('[data-plan]', this.panel).forEach((el) =>
      el.addEventListener('click', () => {
        this.selectedPlan = el.dataset.plan!;
        this.go('plan');
      }),
    );
  }

  private viewPlan(): string {
    const plan = planById(this.selectedPlan);
    if (!plan) return `${this.header('Training Plans')}<div class="panel-body"><p>That plan is not in the list.</p></div>`;
    if (plan.id === FTP_TEST_PLAN.id) return this.viewFtpTest();
    const stats = planStats(plan);
    const upcoming = nextWorkout(plan, this.doneKeys);
    const ftp = this.profile.ftp;
    const fallback = upcoming?.workout.id ?? plan.weeks[0]?.workouts[0]?.id ?? '';
    const inPlan = plan.weeks.some((week) => week.workouts.some((workout) => workout.id === this.selectedWorkout));
    if (!inPlan && fallback) this.selectedWorkout = fallback;
    const weeks = plan.weeks.map((week) => {
      const rows = week.workouts.map((workout) => {
        const steps = expandBlocks(workout.blocks);
        const load = prescribedLoad(steps);
        const done = this.doneKeys.has(workoutKey(plan.id, workout.id));
        const isNext = upcoming?.workout.id === workout.id;
        const chosen = workout.id === this.selectedWorkout;
        return `
          <button type="button" class="workout-row${done ? ' done' : ''}${chosen ? ' selected' : ''}" data-workout="${workout.id}">
            <div class="route-card-head">
              <b>${esc(workout.name)}</b>
              <span class="workout-marks">${isNext ? '<span class="badge hilly">Next</span>' : ''}${done ? '<span class="badge flat">Done</span>' : ''}<span class="badge hilly">${esc(workout.focus)}</span></span>
            </div>
            <p>${esc(workout.blurb)}</p>
            <div class="stats">
              <span><small>Time</small>${formatSession(steps.at(-1)?.end ?? 0)}</span>
              <span><small>TSS</small>${Math.round(load.tss)}</span>
              <span><small>Up to</small>${workoutPeakWatts(workout, ftp)} W</span>
            </div>
            ${barsHtml(steps)}
          </button>`;
      }).join('');
      return `
        <section class="week-block">
          <div class="week-head"><h3>${esc(week.title)}</h3>${week.recovery ? '<span class="badge flat">Easier week</span>' : ''}</div>
          <p class="muted">${esc(week.note)}</p>
          ${rows}
        </section>`;
    }).join('');
    return `
      ${this.header(plan.name, `${plan.level} · ${stats.weeks} weeks · ${esc(stats.hoursLabel)} · FTP ${ftp} W`)}
      <div class="panel-body">
        <p>${esc(plan.goal)}</p>
        <p class="muted small">Select a workout, the same way you select a road in Free Ride. ERG holds the target. Arrow keys nudge it by 1%. Press E and the road sets the resistance. A flat road keeps your speed steady.</p>
        ${weeks}
      </div>
      <div class="panel-foot stack">
        <div class="lock-slot"></div>
        <button class="btn primary big" id="continue-route" type="button">Continue to route selection</button>
      </div>`;
  }

  private viewFtpTest(): string {
    const workout = FTP_TEST_PLAN.weeks[0].workouts[0];
    this.selectedWorkout = workout.id;
    const ftp = this.profile.ftp;
    const trend = ftpTrend(this.ftpHistory);
    const rows = this.ftpHistory.map((test) => {
      const wkg = test.weightKg ? (test.ftp / test.weightKg).toFixed(2) : '—';
      const tone = test.delta == null || test.delta === 0 ? '' : test.delta > 0 ? ' up' : ' down';
      return `<tr><td>${esc(formatFtpDate(test.at))}</td><td>${test.kind === 'twenty' ? '20 min' : 'Ramp'}</td><td>${test.average != null ? `${test.average} W` : '—'}</td><td>${test.ftp} W</td><td>${wkg}</td><td class="${tone.trim()}">${esc(ftpChangeLabel(test.delta))}</td></tr>`;
    }).join('');
    const history = this.ftpHistory.length
      ? `<p>${esc(trend ?? '')}</p><div class="ftp-history-wrap"><table class="ftp-history"><thead><tr><th>Date</th><th>Test</th><th>20-min avg</th><th>FTP</th><th>W/kg</th><th>Change</th></tr></thead><tbody>${rows}</tbody></table></div>`
      : `<p class="muted">No tests yet. Your FTP is the ${ftp} W you entered. Finish this test and that number is replaced.</p>`;
    return `
      ${this.header('FTP Test', `Your FTP is ${ftp} W until you finish the 20 minutes.`)}
      <div class="panel-body">
        <p>Sign-in asks for a number, and that number stays until you complete this test. Warm up for eight minutes. Then ride 20 minutes at the hardest pace you can hold to the end. The trainer does not hold a target during those 20 minutes, so the power is yours. Five easy minutes follow.</p>
        <p>Your FTP becomes <b>95%</b> of the average power from the 20 minutes. That is the usual way to turn a 20-minute effort into the power you could hold for about an hour. The new number replaces the one on your profile, and this test is saved with the others.</p>
        <h3>Saved tests</h3>
        ${history}
      </div>
      <div class="panel-foot stack">
        <button class="btn primary big" id="continue-route" type="button">Continue to route selection</button>
      </div>`;
  }

  private bindPlan() {
    const plan = planById(this.selectedPlan);
    if (!plan) return;
    if (!planOpen(plan.id)) {
      this.paintLock({
        foot: `${plan.name} is in Premium`,
        under: 'You can read every week here. Riding it opens with Premium.',
        title: `Start ${plan.name}`,
        text: `${plan.weeks.length} weeks, set from your own FTP. Premium opens every training plan.`,
        instead: { label: 'See the free plans', go: () => this.go('plans') },
      });
    }
    const chosen = this.panel.querySelector<HTMLElement>('.workout-row.selected');
    chosen?.scrollIntoView({ block: 'nearest' });
    $$('[data-workout]', this.panel).forEach((el) => {
      el.addEventListener('mousedown', () => {
        const body = $('.panel-body', this.panel);
        const scroll = body.scrollTop;
        requestAnimationFrame(() => {
          body.scrollTop = scroll;
        });
      });
      el.addEventListener('click', () => {
        const id = el.dataset.workout;
        if (!id || id === this.selectedWorkout) return;
        this.selectedWorkout = id;
        $$('[data-workout]', this.panel).forEach((row) => row.classList.toggle('selected', row.dataset.workout === id));
      });
    });
    this.panel.querySelector('#continue-route')?.addEventListener('click', () => {
      if (!this.selectedWorkout || !planOpen(this.selectedPlan)) return;
      this.trainRegion = null;
      this.go('train-route');
    });
  }

  private selectedTrainWorkout(): { plan: TrainingPlan; workout: Workout } | null {
    const plan = planById(this.selectedPlan);
    const workout = plan?.weeks.flatMap((week) => week.workouts).find((item) => item.id === this.selectedWorkout);
    if (!plan || !workout) return null;
    return { plan, workout };
  }

  private trainWorkoutLine(plan: TrainingPlan, workout: Workout): string {
    const steps = expandBlocks(workout.blocks);
    const time = formatSession(steps.at(-1)?.end ?? 0);
    const focus = workout.focus.toLowerCase() === plan.name.toLowerCase() ? '' : `${workout.focus} · `;
    return `${plan.name} · ${focus}${time} · up to ${workoutPeakWatts(workout, this.profile.ftp)} W`;
  }

  /** Name and line of a Free ride or Training list: a landscape, Real climbs or Real routes. */
  private trainCategory(id: string | null): { id: string; name: string; line: string } | undefined {
    if (id === REAL_RIDE.id) return REAL_RIDE;
    if (id === REAL_ROUTES.id) return REAL_ROUTES;
    return id ? rideRegion(id) : undefined;
  }

  /** Keeps the training road in the open landscape: the first road of it when the choice is elsewhere. */
  private pickTrainRoad(): void {
    if (!this.trainCategory(this.trainRegion)) return;
    const roads = this.roadsIn(this.trainRegion!);
    if (!roads.some((row) => row.id === this.trainRoute && !row.locked)) this.trainRoute = this.firstRoad(roads, this.trainPick)?.id ?? this.trainRoute;
  }

  private trainView(category: string): PickerView {
    return { rows: this.roadsIn(category), sorts: this.roadSorts(category), state: this.trainPick, selected: this.trainRoute, noun: this.roadNoun(category) };
  }

  private viewTrainRoute(): string {
    const picked = this.selectedTrainWorkout();
    if (!picked) {
      return `${this.header('Choose a road')}<div class="panel-body"><p>Pick a workout first.</p></div>`;
    }
    const { plan, workout } = picked;
    const line = this.trainWorkoutLine(plan, workout);
    const region = this.trainCategory(this.trainRegion);
    if (!region) {
      return `
        ${this.header(workout.name, line)}
        <div class="panel-body">
          <p>${esc(workout.blurb)}</p>
          <p class="muted small">Choose real climbs, real routes or a landscape, then a road. The workout stays the same on every road. A flat road keeps your speed steady.</p>
          <div class="region-grid free-worlds">${this.realClimbCard()}${this.realRoutesCard()}${this.regionCards()}</div>
        </div>`;
    }
    const road = this.roadsIn(region.id).find((row) => row.id === this.trainRoute);
    return `
      ${this.header(workout.name, `${line} · ${region.name}`)}
      <div class="panel-body pick-body">${roadPickerHtml(this.trainView(region.id))}</div>
      <div class="panel-foot stack train-foot">
        <div class="lock-slot"></div>
        <button class="btn primary big" id="start-train" type="button" ${road ? '' : 'disabled'}>${road ? `Start on ${esc(road.name)}` : 'No road here yet'}</button>
      </div>`;
  }

  private bindTrainRoute() {
    $$('[data-region]', this.panel).forEach((el) =>
      el.addEventListener('click', () => {
        const region = this.trainCategory(el.dataset.region ?? '');
        if (!region) return;
        this.trainRegion = region.id;
        this.trainPick.query = '';
        this.pickTrainRoad();
        this.syncPlayPath();
        this.render();
      }),
    );
    const region = this.trainCategory(this.trainRegion);
    if (!region || !this.selectedTrainWorkout()) return;
    // Perf: the list shows from the road indexes; only the chosen road's files are fetched before Start.
    this.prefetchRide(this.trainRoute);
    const view = this.trainView(region.id);
    const paintLock = (at: string) =>
      this.paintLock(this.roadLock(view.rows.find((row) => row.id === at), view.rows, region.id, (id) => {
        this.trainRoute = id;
        this.render();
      }));
    this.roadPicker = bindRoadPicker($('.road-picker', this.panel), view, {
      detail: (id) => {
        const row = this.roadsIn(region.id).find((item) => item.id === id);
        return row ? this.roadDetail(row, region.id) : null;
      },
      load: (id) => this.loadRoad(id),
      onLoadError: () => this.roadLoadFailed(),
      onSelect: (id) => {
        this.trainRoute = id;
        this.prefetchSoon(id);
        const start = this.panel.querySelector<HTMLButtonElement>('#start-train');
        const row = view.rows.find((item) => item.id === id);
        if (start && row) start.textContent = `Start on ${row.name}`;
        paintLock(id);
      },
    });
    paintLock(this.trainRoute);
    this.loadBestTimes(this.roadPicker);
    this.panel.querySelector<HTMLButtonElement>('#start-train')?.addEventListener('click', () => void this.startRide('train'));
  }

  // ---- Garage

  private paintBike() {
    this.world?.setRiderColors([this.profile.colors]);
  }

  private viewGarage(): string {
    return garageHtml(this.profile.colors, this.garagePart, this.garageFrom ?? undefined, this.savedLook ?? undefined);
  }

  /**
   * Leaving Bike and kit. Without Premium, a look that was only tried on comes off again, and a
   * Premium part the rider still had is not lost by looking at another one.
   */
  private leaveGarage(): void {
    const from = this.garageFrom;
    this.garageFrom = null;
    if (!from || hasPremium()) return;
    if (lockedParts(this.profile.colors, from).length || leavingParts(this.profile.colors, from).length) this.profile.colors = from;
  }

  /** Back to the look the rider came in with. */
  private resetGarage(): void {
    if (this.garageFrom) this.profile.colors = this.garageFrom;
    this.refreshGarage();
  }

  private async saveLook(): Promise<void> {
    this.overlay.innerHTML = '';
    await this.saveProfile();
    if (this.screen === 'garage') {
      this.garageFrom = this.profile.colors;
      this.refreshGarage();
    }
    toast('Your look has been saved.', 'success');
  }

  /** A Premium part that goes cannot be picked again without Premium, so say so first. */
  private confirmLeaving(parts: string[]): void {
    const many = isPlural(parts);
    this.overlay.innerHTML = `<div class="modal glass premium" role="alertdialog" aria-modal="true" aria-labelledby="leave-title"><h2 id="leave-title">Leave your ${esc(listOf(parts))}?</h2><p>${many ? 'They are' : 'It is'} from Premium. Once you change ${many ? 'them' : 'it'}, you can only pick ${many ? 'them' : 'it'} again with Premium.</p><div class="lock-acts"><button class="btn primary" type="button" data-keep>Keep ${many ? 'them' : 'it'}</button><button class="btn" type="button" data-leave>Change anyway</button></div></div>`;
    this.overlay.querySelector('[data-keep]')!.addEventListener('click', () => {
      this.overlay.innerHTML = '';
      this.resetGarage();
    });
    this.overlay.querySelector('[data-leave]')!.addEventListener('click', () => void this.saveLook());
    this.overlay.querySelector<HTMLElement>('[data-keep]')!.focus();
  }

  /** Draws the page and the rider again. */
  private refreshGarage() {
    this.redrawGarage();
    this.paintBike();
  }

  /** Draws the page again as it was scrolled, with the focus on the same control. */
  private redrawGarage(top = this.panel.querySelector('.bk-body')?.scrollTop ?? 0) {
    const nameOf = (el: Element | null) => (el instanceof HTMLElement && this.panel.contains(el) ? el.id + JSON.stringify(el.dataset) : '');
    const focused = nameOf(document.activeElement);
    this.render();
    const body = this.panel.querySelector('.bk-body');
    if (body) body.scrollTop = top;
    if (focused) $$('button, input', this.panel).find((el) => nameOf(el) === focused)?.focus({ preventScroll: true });
  }

  private bindGarage() {
    const look = (next: RiderColors) => {
      this.profile.colors = next;
      this.refreshGarage();
    };
    $$('[data-open]', this.panel).forEach((b) =>
      b.addEventListener('click', () => {
        const part = b.dataset.open as GaragePart;
        if (part === this.garagePart) return;
        this.garagePart = part;
        this.redrawGarage(0);
      }),
    );
    $$('[data-paint]', this.panel).forEach((b) => b.addEventListener('click', () => look({ ...this.profile.colors, [b.dataset.paint as PaintKey]: b.dataset.value! })));
    $$<HTMLInputElement>('[data-color]', this.panel).forEach((input) => {
      const key = input.dataset.color as PaintKey;
      // Drawing the page again would close the browser's colour window, so that waits until it is closed.
      input.addEventListener('input', () => {
        this.profile.colors = { ...this.profile.colors, [key]: input.value };
        const dot = this.panel.querySelector<HTMLElement>(`[data-dot="${key}"]`);
        if (dot) dot.style.background = input.value;
        const state = this.panel.querySelector('#look-state');
        if (state && this.savedLook) state.textContent = sameLook(this.profile.colors, this.savedLook) ? '' : 'Not saved yet';
        this.paintBike();
      });
      input.addEventListener('change', () => this.refreshGarage());
    });
    $$('[data-jersey]', this.panel).forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.jersey!;
        this.profile.colors = wearPlayerKit(this.profile.colors, id);
        this.redrawGarage();
        // The old jersey stays on until the new one can be drawn. A ride that started meanwhile has its own riders.
        void loadKits([id]).then(() => {
          if (this.profile.colors.kit === id && !this.session) this.paintBike();
        });
      }),
    );
    $$('[data-part]', this.panel).forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.id as BikeBrand;
        // Wheels nobody chose follow the frame, so name them before the frame changes.
        const { bike, wheelBrand = bike } = this.profile.colors;
        look({ ...this.profile.colors, ...((b.dataset.part as BikePart) === 'frame' ? { bike: id, wheelBrand } : { wheelBrand: id }) });
      }),
    );
    $$('[data-glasses]', this.panel).forEach((b) => b.addEventListener('click', () => look({ ...this.profile.colors, glasses: b.dataset.glasses as GlassesId })));
    $$('[data-helmet]', this.panel).forEach((b) => b.addEventListener('click', () => look({ ...this.profile.colors, helmetModel: b.dataset.helmet as HelmetId })));
    $$('[data-auto]', this.panel).forEach((b) =>
      b.addEventListener('click', () => {
        const colors = { ...this.profile.colors };
        delete colors[b.dataset.auto as 'frameText' | 'glassesFrame' | 'glassesLens'];
        look(colors);
      }),
    );
    this.panel.querySelector('#random-colors')?.addEventListener('click', () => {
      const any = () => PALETTE[Math.floor(Math.random() * PALETTE.length)];
      const { frameText: _, ...rest } = this.profile.colors;
      look({ ...rest, helmet: any(), glassesFrame: any(), glassesLens: any(), frame: any(), shoes: any() });
    });
    const undo = () => this.resetGarage();
    this.panel.querySelector('[data-undo]')?.addEventListener('click', undo);
    this.panel.querySelector('[data-unlock]')?.addEventListener('click', () =>
      this.offerPremium({ title: 'Ride in the look you picked', text: 'Premium opens every jersey, helmet, frame, wheelset and pair of glasses.', instead: { label: 'Keep my look', go: undo } }));
    this.panel.querySelector('#save-garage')?.addEventListener('click', () => {
      const leaving = this.garageFrom ? leavingParts(this.profile.colors, this.garageFrom) : [];
      if (leaving.length) this.confirmLeaving(leaving);
      else void this.saveLook();
    });
  }

  // ---- Settings

  private viewSettings(): string {
    const p = this.profile;
    const opts = <T extends string>(entries: [T, string][], value: T) =>
      entries.map(([k, label]) => `<option value="${k}" ${k === value ? 'selected' : ''}>${label}</option>`).join('');
    return `
      ${this.header('Settings')}
      <div class="panel-body form">
        <h3>Profile</h3>
        <label>Name <input id="s-name" value="${esc(p.name)}" maxlength="24" placeholder="Your name" /></label>
        <div class="two">
          <label>Weight (kg) <input id="s-weight" type="number" min="35" max="150" step="0.5" value="${p.weightKg}" /></label>
          <label>FTP (W) <input id="s-ftp" type="number" min="80" max="550" step="1" value="${p.ftp}" /></label>
        </div>
        <div class="two">
          <label>Height (cm) <input id="s-height" type="number" min="120" max="220" step="1" value="${p.heightCm ?? ''}" placeholder="Optional" /></label>
        </div>
        <p class="muted small">Height and weight set how much air you push. A bigger rider is slower on the flat and on descents at the same watts. Leave height empty to use a typical height for your weight.</p>
        <p class="muted small">The power you can hold for about an hour. The number you type here is used until you finish the 20-minute FTP test in Training Plans. That test replaces it.</p>
        <h3>Trainer difficulty: <b id="s-diff-label">${p.difficulty}%</b></h3>
        <input id="s-diff" type="range" min="0" max="100" step="5" value="${p.difficulty}" />
        <p class="muted small">How much of the real gradient the trainer simulates. 100% = real feel, 50% = an 8% climb feels like 4%. Speed in the game always uses the real gradient.</p>
        <h3>Graphics</h3>
        <div class="two">
          <label>Quality <select id="s-quality">${opts(Object.entries(QUALITY).map(([k, v]) => [k as GraphicsQuality, v.label]), p.graphics)}</select></label>
          <label>Time of day <select id="s-tod">${opts(Object.entries(ATMOSPHERES).map(([k, v]) => [k as TimeOfDay, v.label]), p.timeOfDay)}</select></label>
        </div>
        <p class="muted small">Medium is a good choice for laptops. Ultra needs a strong graphics card.</p>
        <h3>Sound</h3>
        <div class="sound-rows">
          <label>Volume <input id="s-vol" type="range" min="0" max="1" step="0.05" value="${sound.settings.master}" /></label>
          <label>Music <input id="s-music" type="range" min="0" max="1" step="0.05" value="${sound.settings.music}" /></label>
          <label>Road and crowd <input id="s-fx" type="range" min="0" max="1" step="0.05" value="${sound.settings.effects}" /></label>
          <label class="check"><input id="s-mute" type="checkbox" ${sound.settings.muted ? 'checked' : ''} /> Mute everything</label>
        </div>
        <p class="muted small">Wind and the freewheel follow your speed. Crowds get louder near the top. Sound changes apply at once.</p>
      </div>
      <div class="panel-foot"><button class="btn primary" id="s-save">Save settings</button></div>`;
  }

  private bindSettings() {
    const vol = (id: string, key: 'master' | 'music' | 'effects') =>
      $<HTMLInputElement>(id, this.panel).addEventListener('input', (e) => sound.saveSettings({ [key]: Number((e.target as HTMLInputElement).value) }));
    vol('#s-vol', 'master');
    vol('#s-music', 'music');
    vol('#s-fx', 'effects');
    $<HTMLInputElement>('#s-mute', this.panel).addEventListener('change', (e) => sound.saveSettings({ muted: (e.target as HTMLInputElement).checked }));
    const diff = $<HTMLInputElement>('#s-diff', this.panel);
    diff.addEventListener('input', () => ($('#s-diff-label', this.panel).textContent = `${diff.value}%`));
    $<HTMLSelectElement>('#s-quality', this.panel).addEventListener('change', (e) => {
      this.profile.graphics = (e.target as HTMLSelectElement).value as GraphicsQuality;
      this.world?.setQuality(this.profile.graphics);
    });
    $<HTMLSelectElement>('#s-tod', this.panel).addEventListener('change', (e) => {
      this.profile.timeOfDay = (e.target as HTMLSelectElement).value as TimeOfDay;
      this.world?.setTimeOfDay(this.profile.timeOfDay);
      this.refreshTools();
    });
    $('#s-save', this.panel).addEventListener('click', async () => {
      const weight = Number($<HTMLInputElement>('#s-weight', this.panel).value);
      const ftp = Number($<HTMLInputElement>('#s-ftp', this.panel).value);
      const heightText = $<HTMLInputElement>('#s-height', this.panel).value.trim();
      const height = heightText === '' ? null : Number(heightText);
      if (!(weight >= 35 && weight <= 150) || !(ftp >= 80 && ftp <= 550)) {
        toast('Please enter a weight between 35-150 kg and an FTP between 80-550 W.', 'error');
        return;
      }
      if (height !== null && !(height >= 120 && height <= 220)) {
        toast('Please enter a height between 120-220 cm, or leave it empty.', 'error');
        return;
      }
      this.profile.name = $<HTMLInputElement>('#s-name', this.panel).value.trim();
      this.profile.weightKg = weight;
      this.profile.heightCm = height === null ? null : Math.round(height);
      this.profile.ftp = Math.round(ftp);
      this.profile.difficulty = Number(diff.value);
      await this.saveProfile();
      toast('Settings saved.', 'success');
      this.go('home');
    });
  }

  // ---- Help

  private viewHelp(open = HELP_SECTIONS[0].id): string {
    return `
      ${this.header('Help & Setup')}
      <div class="panel-body help">
        <p class="help-tutorial"><span>The tutorial shows you the whole game, one button at a time.</span><button class="btn" type="button" data-tutorial>Start the tutorial</button></p>
        <div class="tabs">${HELP_SECTIONS.map((s) => `<button class="tab ${s.id === open ? 'active' : ''}" data-tab="${s.id}">${s.title}</button>`).join('')}</div>
        ${HELP_SECTIONS.map((s) => `<article class="help-section ${s.id === open ? '' : 'hidden'}" data-section="${s.id}">${s.html}</article>`).join('')}
      </div>`;
  }

  private bindHelp() {
    $$('[data-tab]', this.panel).forEach((t) =>
      t.addEventListener('click', () => {
        $$('[data-tab]', this.panel).forEach((x) => x.classList.toggle('active', x === t));
        $$('[data-section]', this.panel).forEach((s) => s.classList.toggle('hidden', s.dataset.section !== t.dataset.tab));
      }),
    );
  }

  // ---- History

  private async renderHistory() {
    try {
      await syncAccountRides(this.storage);
    } catch (err) {
      console.error('Ride sync failed', err);
    }
    if (this.screen !== 'history') return;
    const [rides, efforts] = await Promise.all([this.storage.listRides(), this.storage.listClimbEfforts()]);
    if (this.screen !== 'history') return;
    this.analyticsRides = rides;
    this.analyticsEfforts = efforts;
    this.paintAnalytics(false);
  }

  private analyticsState(): AnalyticsState {
    return {
      page: this.analyticsPage,
      sortKey: this.analyticsSort,
      sortDesc: this.analyticsSortDesc,
      kind: this.analyticsKind,
      year: this.analyticsYear,
      month: this.analyticsMonthIndex,
      day: this.analyticsDay,
      segmentId: this.analyticsSegment,
      routeId: this.analyticsRouteId,
      range: this.analyticsRange,
      volume: this.analyticsVolume,
      now: new Date(),
    };
  }

  private async paintAnalytics(keepScroll: boolean): Promise<void> {
    if (this.screen !== 'history') return;
    await loadAnalytics();
    if (this.screen !== 'history') return;
    if (this.analyticsPage === 'calendar') await this.ensureMonthSamples();
    if (this.screen !== 'history') return;
    const missingPower = this.analyticsPage === 'power' && analyticsOpen('power') && this.missingPowerRides().length > 0;
    const scroller = this.panel.querySelector('.panel-body');
    const top = keepScroll ? (scroller?.scrollTop ?? 0) : 0;
    this.panel.innerHTML = `
      ${this.header('Analytics', 'Free rides, training, hill climbs and career stages saved on your account.')}
      <div class="panel-body analytics-body">
        ${an().analyticsHtml(this.analyticsRides, this.analyticsEfforts, this.analyticsState(), {
          ftp: this.profile.ftp,
          weightKg: this.profile.weightKg,
          samples: this.analyticsSamples,
          power: this.ridePowerMap(),
          powerLoading: missingPower,
          profiles: this.analyticsProfiles,
          locked: an().ANALYTICS_PAGES.filter((page) => !analyticsOpen(page)),
        })}
      </div>`;
    const next = this.panel.querySelector('.panel-body');
    if (next) next.scrollTop = top;
    this.bindAnalytics();
    if (missingPower) void this.loadRangePower();
    this.loadRouteProfiles();
  }

  private powerKey(ride: RideSummary, ftpOf: (ride: RideSummary) => number): string {
    return `${ride.id}:${Math.round(ftpOf(ride))}`;
  }

  /** Power data of the saved rides, keyed by ride id only. */
  private ridePowerMap(): Map<string, PowerData> {
    const ftpOf = an().ftpTimeline(this.analyticsRides, this.profile.ftp);
    const out = new Map<string, PowerData>();
    for (const ride of this.analyticsRides) {
      const data = this.analyticsPower.get(this.powerKey(ride, ftpOf));
      if (data) out.set(ride.id, data);
    }
    return out;
  }

  private missingPowerRides(): RideSummary[] {
    const ftpOf = an().ftpTimeline(this.analyticsRides, this.profile.ftp);
    return an()
      .powerRides(this.analyticsRides, this.analyticsRange, new Date())
      .filter((ride) => !this.analyticsPower.has(this.powerKey(ride, ftpOf)));
  }

  /** Reads the samples of every ride in the range once, and keeps only the numbers the Power page needs. */
  private async loadRangePower(): Promise<void> {
    if (this.analyticsPowerLoading) return;
    this.analyticsPowerLoading = true;
    try {
      const ftpOf = an().ftpTimeline(this.analyticsRides, this.profile.ftp);
      for (const ride of this.missingPowerRides()) {
        if (this.screen !== 'history' || this.analyticsPage !== 'power') return;
        const samples = this.analyticsSamples.get(ride.id) ?? (await this.storage.getRideSamples(ride.id)) ?? [];
        this.analyticsPower.set(this.powerKey(ride, ftpOf), an().powerData(samples, ftpOf(ride)));
      }
    } catch (err) {
      console.error('Reading ride power failed', err);
    } finally {
      this.analyticsPowerLoading = false;
    }
    if (this.screen === 'history' && this.analyticsPage === 'power' && !this.missingPowerRides().length) void this.paintAnalytics(true);
  }

  private bindAnalytics(): void {
    const lock = this.panel.querySelector<HTMLElement>('.an-lock-msg');
    if (lock) {
      this.panel.querySelector<HTMLElement>('.an-lock > .analytics-main')!.inert = true;
      const rides = () => {
        this.analyticsPage = 'rides';
        void this.paintAnalytics(false);
      };
      lock.querySelector('[data-instead]')!.addEventListener('click', rides);
      lock.querySelector('[data-unlock]')!.addEventListener('click', () =>
        this.offerPremium({ title: lock.querySelector('h3')!.textContent ?? '', text: lock.querySelector('p')!.textContent ?? '', instead: { label: 'Your rides', go: rides } }));
    }
    $$('[data-analytics]', this.panel).forEach((button) =>
      button.addEventListener('click', () => {
        const page = button.dataset.analytics;
        if (!an().ANALYTICS_PAGES.includes(page as AnalyticsPage)) return;
        if (page === this.analyticsPage) return;
        this.analyticsPage = page as AnalyticsPage;
        this.paintAnalytics(false);
      }),
    );
    $$('[data-kind]', this.panel).forEach((button) =>
      button.addEventListener('click', () => {
        const kind = button.dataset.kind;
        this.analyticsKind = kind === 'free' || kind === 'train' || kind === 'race' || kind === 'career' ? kind : 'all';
        this.paintAnalytics(true);
      }),
    );
    $$('[data-sort]', this.panel).forEach((button) =>
      button.addEventListener('click', () => {
        const key = button.dataset.sort;
        if (!an().RIDE_SORT_KEYS.includes(key as RideSortKey)) return;
        if (this.analyticsSort === key) this.analyticsSortDesc = !this.analyticsSortDesc;
        else {
          this.analyticsSort = key as RideSortKey;
          this.analyticsSortDesc = key !== 'name' && key !== 'type';
        }
        this.paintAnalytics(true);
      }),
    );
    this.panel.querySelector<HTMLSelectElement>('[data-sort-select]')?.addEventListener('change', (event) => {
      const key = (event.target as HTMLSelectElement).value;
      if (!an().RIDE_SORT_KEYS.includes(key as RideSortKey)) return;
      this.analyticsSort = key as RideSortKey;
      this.analyticsSortDesc = key !== 'name' && key !== 'type';
      this.paintAnalytics(true);
    });
    $$('[data-range]', this.panel).forEach((button) =>
      button.addEventListener('click', () => {
        const range = button.dataset.range;
        if (range !== '6w' && range !== '3m' && range !== '6m' && range !== '1y' && range !== 'all') return;
        if (range === this.analyticsRange) return;
        this.analyticsRange = range;
        this.paintAnalytics(true);
      }),
    );
    $$('[data-volume]', this.panel).forEach((button) =>
      button.addEventListener('click', () => {
        const metric = button.dataset.volume;
        if (!an().VOLUME_METRICS.includes(metric as VolumeMetric)) return;
        this.analyticsVolume = metric as VolumeMetric;
        this.paintAnalytics(true);
      }),
    );
    $$('[data-segment]', this.panel).forEach((button) =>
      button.addEventListener('click', () => {
        const menu = button.closest('.finder-menu');
        if (menu instanceof HTMLElement) menu.hidden = true;
        this.analyticsSegment = button.dataset.segment || 'all';
        this.paintAnalytics(true);
      }),
    );
    $$('[data-route]', this.panel).forEach((button) =>
      button.addEventListener('click', () => {
        const menu = button.closest('.finder-menu');
        if (menu instanceof HTMLElement) menu.hidden = true;
        const next = button.dataset.route || '';
        if (next !== this.analyticsRouteId) this.analyticsSegment = 'all';
        this.analyticsRouteId = next;
        this.paintAnalytics(true);
      }),
    );
    $$('[data-cal]', this.panel).forEach((button) =>
      button.addEventListener('click', () => {
        if (button.hasAttribute('disabled')) return;
        if (button.dataset.cal === 'month') {
          this.analyticsDay = null;
          this.paintAnalytics(true);
          return;
        }
        const next = new Date(this.analyticsYear, this.analyticsMonthIndex + (button.dataset.cal === 'prev' ? -1 : 1), 1);
        const today = new Date();
        if (next.getFullYear() > today.getFullYear() || (next.getFullYear() === today.getFullYear() && next.getMonth() > today.getMonth())) return;
        this.analyticsYear = next.getFullYear();
        this.analyticsMonthIndex = next.getMonth();
        this.analyticsDay = null;
        this.paintAnalytics(true);
      }),
    );
    $$('[data-day]', this.panel).forEach((button) =>
      button.addEventListener('click', () => {
        const key = button.dataset.day;
        if (!key) return;
        const [year, month] = key.split('-').map(Number);
        if (!year || !month) return;
        this.analyticsYear = year;
        this.analyticsMonthIndex = month - 1;
        this.analyticsDay = this.analyticsDay === key && !button.dataset.jump ? null : key;
        if (button.dataset.jump) this.analyticsPage = 'calendar';
        this.paintAnalytics(false);
      }),
    );
    $$('[data-ride]', this.panel).forEach((button) =>
      button.addEventListener('click', () => {
        const id = button.dataset.ride;
        const ride = this.analyticsRides.find((item) => item.id === id);
        if (!ride) return;
        const at = new Date(ride.startedAt);
        const key = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
        const sameDay = this.analyticsDay === key;
        this.analyticsDay = key;
        const reveal = () => {
          const card = this.panel.querySelector(`#cal-ride-${cssEscape(id!)}`);
          card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          card?.classList.add('is-focus');
        };
        if (sameDay) reveal();
        else void this.paintAnalytics(false).then(reveal);
      }),
    );
    this.bindChartTip();
    if (this.analyticsPage !== 'rides') return;
    const rides = this.analyticsRides;
    $$('[data-fit]', this.panel).forEach((b) =>
      b.addEventListener('click', async () => {
        const id = b.dataset.fit!;
        const ride = rides.find((r) => r.id === id);
        if (!ride) return;
        let fit = await this.storage.getRideFit(id);
        if (!fit) {
          const samples = await this.storage.getRideSamples(id);
          if (samples?.length) fit = await encodeFitLazy(ride, samples);
        }
        if (fit) downloadBytes(fit, rideFileName(ride));
        else toast('No data recorded for this ride.', 'error');
      }),
    );
    $$('[data-more]', this.panel).forEach((button) =>
      button.addEventListener('click', async () => {
        const id = button.dataset.more;
        if (!id) return;
        const row = this.panel.querySelector<HTMLElement>(`#detail-${cssEscape(id)}`);
        if (!row) return;
        const open = row.hasAttribute('hidden');
        row.toggleAttribute('hidden', !open);
        button.setAttribute('aria-expanded', open ? 'true' : 'false');
        button.classList.toggle('is-open', open);
        const label = button.querySelector('.rl-more-text');
        if (label) label.textContent = open ? 'Hide details' : 'More details';
        if (!open || row.dataset.ready === '1') return;
        const samples = this.analyticsSamples.get(id) ?? (await this.storage.getRideSamples(id)) ?? [];
        this.analyticsSamples.set(id, samples);
        if (!row.isConnected) return;
        const ride = rides.find((item) => item.id === id);
        const ftp = ride ? an().ftpTimeline(rides, this.profile.ftp)(ride) : this.profile.ftp;
        const trace = an().rideTraceHtml(samples, ftp, this.profile.weightKg);
        const profile = row.querySelector('[data-detail-profile]');
        const power = row.querySelector('[data-detail-power]');
        const extra = row.querySelector('[data-detail-extra]');
        if (profile) profile.innerHTML = trace.profile;
        if (power) power.innerHTML = trace.power;
        if (extra) extra.innerHTML = trace.extra;
        row.dataset.ready = '1';
      }),
    );
    $$('[data-del]', this.panel).forEach((b) =>
      b.addEventListener('click', async () => {
        if (!confirm('Delete this ride from your account?')) return;
        try {
          await deleteAccountRide(this.storage, b.dataset.del!);
        } catch (err) {
          toast((err as Error).message, 'error');
          return;
        }
        void this.renderHistory();
      }),
    );
    $('#backup-export', this.panel).addEventListener('click', async () => {
      const json = await exportBackup(this.storage);
      downloadBytes(json, `CycleBuddy_backup_${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
    });
    $<HTMLInputElement>('#backup-import', this.panel).addEventListener('change', async (e) => {
      const input = e.target as HTMLInputElement;
      const files = [...(input.files ?? [])];
      input.value = '';
      if (!files.length) return;
      try {
        let n = 0;
        for (const file of files) {
          if (file.name.toLowerCase().endsWith('.fit')) {
            const bytes = new Uint8Array(await file.arrayBuffer());
            const { summary, samples } = (await loadFit()).rideFromFit(bytes, file.name);
            await this.storage.saveRide(summary, samples, bytes);
            n += 1;
          } else {
            n += await importBackup(this.storage, await file.text());
            this.profile = this.profileFromSave(await this.storage.getProfile());
          }
        }
        await syncAccountRides(this.storage, { uploadAllLocal: true });
        toast(`Imported ${n} ${n === 1 ? 'ride' : 'rides'}.`, 'success');
        void this.renderHistory();
      } catch (err) {
        toast(`Import failed: ${(err as Error).message}`, 'error');
        void this.renderHistory();
      }
    });
  }

  private async ensureMonthSamples(): Promise<void> {
    const rides = an().ridesInMonth(this.analyticsRides, this.analyticsYear, this.analyticsMonthIndex);
    await Promise.all(
      rides.map(async (ride) => {
        if (this.analyticsSamples.has(ride.id)) return;
        this.analyticsSamples.set(ride.id, (await this.storage.getRideSamples(ride.id)) ?? []);
      }),
    );
  }

  private bindChartTip(): void {
    const tip = this.panel.querySelector<HTMLElement>('.chart-tip');
    if (!tip) return;
    // The panel is transformed and blurred, which traps a fixed tip and clips it.
    for (const old of document.querySelectorAll('body > .chart-tip')) old.remove();
    document.body.appendChild(tip);
    let current: Element | null = null;
    const place = (event: PointerEvent, hit: Element) => {
      const gap = 10;
      const width = tip.offsetWidth;
      const height = tip.offsetHeight;
      const mark = Number(hit.getAttribute('data-x'));
      const svg = hit instanceof SVGGraphicsElement ? hit.ownerSVGElement : null;
      let anchor = event.clientX;
      if (svg && Number.isFinite(mark)) {
        const point = svg.createSVGPoint();
        point.x = mark;
        point.y = 0;
        anchor = point.matrixTransform(svg.getScreenCTM() ?? svg.createSVGMatrix()).x;
      }
      const card = hit.closest('.chart-card')?.getBoundingClientRect();
      const limit = Math.min(window.innerWidth - 8, card ? card.right - 6 : window.innerWidth - 8);
      let x = anchor + gap;
      let y = event.clientY - height - gap;
      if (y < 8) y = event.clientY + gap;
      if (x + width > limit) x = anchor - width - gap;
      tip.style.left = `${Math.max(8, x)}px`;
      tip.style.top = `${Math.max(8, Math.min(y, window.innerHeight - height - 8))}px`;
    };
    const show = (event: Event) => {
      const hit = (event.target as Element | null)?.closest?.('[data-tip]');
      if (!(hit instanceof Element)) {
        tip.hidden = true;
        current?.closest('.chart-slot')?.classList.remove('is-active');
        current = null;
        return;
      }
      if (hit === current && !tip.hidden) return;
      current?.closest('.chart-slot')?.classList.remove('is-active');
      current = hit;
      hit.closest('.chart-slot')?.classList.add('is-active');
      tip.textContent = hit.getAttribute('data-tip') ?? '';
      tip.hidden = false;
      place(event as PointerEvent, hit);
    };
    this.panel.addEventListener('pointerover', show);
    this.panel.addEventListener('pointermove', show);
    this.panel.addEventListener('pointerleave', () => {
      tip.hidden = true;
      current?.closest('.chart-slot')?.classList.remove('is-active');
      current = null;
    });
  }

  /**
   * Reads the side profile of every route on the Climbs page, one at a time (a real road fetches its track
   * first, and building a route is not free), repainting as each arrives. The open route goes first.
   */
  private loadRouteProfiles(): void {
    if (this.analyticsPage !== 'segments' || this.analyticsProfileLoading.size) return;
    const ids = an().segmentRoutes(this.analyticsEfforts, this.analyticsRides).map((group) => group.id);
    const todo = [...ids.filter((id) => id === this.analyticsRouteId), ...ids.filter((id) => id !== this.analyticsRouteId)].filter((id) => !this.analyticsProfiles.has(id));
    if (!todo.length) return;
    this.analyticsProfileLoading.add('queue');
    void (async () => {
      for (const id of todo) {
        let profile: RouteProfile | null = null;
        try {
          profile = await this.routeProfileOf(id);
        } catch (err) {
          console.error('Could not read the route profile', err);
        }
        this.analyticsProfiles.set(id, profile);
        // Let the page take input between two routes.
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (this.screen !== 'history' || this.analyticsPage !== 'segments') break;
        await this.paintAnalytics(true);
      }
      this.analyticsProfileLoading.delete('queue');
    })();
  }

  private async routeProfileOf(id: string): Promise<RouteProfile | null> {
    // An effort saved without a route id carries only a name: nothing to look up.
    if (id.startsWith('name:')) return null;
    if (isRealLoop(id)) await ensureLoop(id);
    else if (REAL_CLIMB_MAP.has(id) && hasRealRoad(id)) await ensureTrack(id);
    const def = this.defById(id);
    // `defById` falls back to the first route for an id it does not know (a stage, a removed loop).
    if (def.id !== id) return null;
    return an().routeProfile(getRoute(def));
  }

  // ---------------------------------------------------------------- onboarding & recovery

  private showOnboarding() {
    rememberNewRider();
    this.overlay.innerHTML = `
      <div class="modal glass">
        <h2>Welcome to CycleBuddy</h2>
        <p>Tell us a little about yourself so the climbing physics and AI riders match you.</p>
        <div class="form">
          <label>Name <input id="o-name" maxlength="24" placeholder="Your name" value="${esc(this.profile.name)}" /></label>
          <div class="two">
            <label>Weight (kg) <input id="o-weight" type="number" min="35" max="150" step="0.5" value="${this.profile.weightKg}" /></label>
            <label>FTP (W) <input id="o-ftp" type="number" min="80" max="550" value="${this.profile.ftp}" /></label>
          </div>
          <div class="two">
            <label>Height (cm) <input id="o-height" type="number" min="120" max="220" step="1" value="${this.profile.heightCm ?? ''}" placeholder="Optional" /></label>
          </div>
          <p class="muted small">FTP is the power you can hold for about an hour. Not sure? 2.5-3.0 W/kg &times; your weight is a good start. You can measure it later with the 20-minute FTP test in Training Plans.</p>
        </div>
        <div class="modal-actions"><button class="btn primary" id="o-save">Continue</button></div>
      </div>`;
    $('#o-save', this.overlay).addEventListener('click', async () => {
      const weight = Number($<HTMLInputElement>('#o-weight', this.overlay).value);
      const ftp = Number($<HTMLInputElement>('#o-ftp', this.overlay).value);
      const heightText = $<HTMLInputElement>('#o-height', this.overlay).value.trim();
      const height = heightText === '' ? null : Number(heightText);
      if (!(weight >= 35 && weight <= 150) || !(ftp >= 80 && ftp <= 550)) {
        toast('Please enter a weight between 35-150 kg and an FTP between 80-550 W.', 'error');
        return;
      }
      if (height !== null && !(height >= 120 && height <= 220)) {
        toast('Please enter a height between 120-220 cm, or leave it empty.', 'error');
        return;
      }
      this.profile.name = $<HTMLInputElement>('#o-name', this.overlay).value.trim();
      this.profile.weightKg = weight;
      this.profile.heightCm = height === null ? null : Math.round(height);
      this.profile.ftp = Math.round(ftp);
      await this.saveProfile();
      this.overlay.innerHTML = '';
      this.go('home');
      this.startTutorial('first');
    });
  }

  /** The step-by-step tutorial: on a first visit, and again from the menu or from Help. */
  private startTutorial(opening: TutorialOpening, part?: TutorialPart): void {
    if (this.tutorial || this.session || this.loading) return;
    if (!raceOpen(this.selectedClimb)) {
      // The step on the riders of a race needs one that can be started: the screen opens on a free climb.
      this.selectedClimb = '';
      this.climbKind = null;
      this.climbReversed = false;
      this.climbRoute = '';
    }
    this.tutorial = new Tutorial(this.ui, {
      place: () => this.tutorialPlace(),
      open: (place) => this.openTutorialPlace(place),
      pause: () => this.showPause(),
      endRide: () => this.endSession(),
      context: () => {
        const s = this.devices.status;
        const link = (state: DeviceStatus['trainer']): Link => (state === 'connected' ? 'on' : state === 'disconnected' ? 'off' : 'connecting');
        const career = this.career.state;
        return {
          name: this.profile.name,
          weightKg: this.profile.weightKg,
          ftp: this.profile.ftp,
          // The virtual trainer is nobody's trainer: the tutorial still offers to connect a real one.
          trainer: this.devices.isVirtual ? 'off' : link(s.trainer),
          trainerName: s.trainerName,
          hr: link(s.hr),
          hrName: s.hrName,
          deviceError: s.error,
          bluetooth: bluetoothSupported(),
          hasCareer: !!career && !career.mustPick,
          free: !hasPremium(),
          keeps: keptParts(this.profile.colors, this.profile.colors).length > 0,
        };
      },
      ended: () => {
        this.tutorial = null;
        // A plan chosen on the website waited for the tutorial.
        if (this.pendingPlan) this.go('plan');
        this.pendingPlan = '';
      },
    }, opening, part);
  }

  private tutorialPlace(): TutorialPlace {
    if (this.session) {
      if (this.overlay.querySelector('#res-done')) return 'results';
      if (this.loading || this.finishing) return 'busy';
      return this.overlay.querySelector('.modal.pause') ? 'pause' : 'ride';
    }
    if (this.loading) return 'busy';
    if (this.screen === 'free') return this.freeRegion ? 'free-list' : 'free';
    const places: Partial<Record<Screen, TutorialPlace>> = { home: 'home', race: 'race', plans: 'plans', career: 'career', history: 'history', garage: 'garage', settings: 'settings', help: 'help' };
    return places[this.screen] ?? 'other';
  }

  /** Puts the menu where a step of the tutorial needs it. */
  private openTutorialPlace(place: TutorialPlace): void {
    if (place === 'free-list') {
      this.freePick.query = '';
      this.selectedRoute = PRACTICE_ROAD;
      this.startIndex = 0;
      if (this.screen === 'free') this.go('home');
      this.go('free', PRACTICE_REGION);
      return;
    }
    if (place === 'free') {
      this.freeRegion = null;
      this.go('free');
      return;
    }
    if (place === 'race') this.enterHillClimb();
    if (place === 'home' || place === 'race' || place === 'plans' || place === 'career' || place === 'history' || place === 'garage' || place === 'settings' || place === 'help') this.go(place);
  }

  /** Rides saved before accounts lived only in this browser. Drop that history once. */
  private async forgetLocalRidesOnce(): Promise<void> {
    const key = 'cb-local-rides-cleared';
    if (localStorage.getItem(key)) return;
    await this.storage.clearRideHistory();
    localStorage.setItem(key, '1');
  }

  /**
   * Once per computer: delete the descents that reversed Career stages saved as climb times, here and
   * in the account (each ride they came from is saved again without them). See game/descentEfforts.ts.
   * Runs after the first sync, so the account's copies are downloaded (and skipped) first.
   */
  private async dropDescentEffortsOnce(): Promise<void> {
    const key = 'cb-descent-efforts-cleared';
    if (localStorage.getItem(key)) return;
    try {
      const rides = await removeDescentEfforts(this.storage);
      let pushed = true;
      for (const id of rides) {
        try {
          await publishRide(this.storage, id);
        } catch {
          // Signed out or offline: try again next start, the local copies are gone already.
          pushed = false;
        }
      }
      if (pushed) localStorage.setItem(key, '1');
    } catch (err) {
      console.error('Clearing descent times failed', err);
    }
  }

  private async checkRecovery() {
    const snap = await this.storage.getActiveRide();
    if (!snap || snap.samples.length < 60) {
      if (snap) await this.storage.clearActiveRide();
      return;
    }
    this.overlay.innerHTML = `
      <div class="modal glass">
        <h2>Unfinished ride found</h2>
        <p>It looks like your last ride (${esc(snap.summary.title)}, ${formatDuration(snap.samples.length)}) was not finished. Save it to your history?</p>
        <div class="modal-actions">
          <button class="btn ghost" id="r-discard">Discard</button>
          <button class="btn primary" id="r-save">Save ride</button>
        </div>
      </div>`;
    $('#r-discard', this.overlay).addEventListener('click', async () => {
      await this.storage.clearActiveRide();
      this.overlay.innerHTML = '';
    });
    $('#r-save', this.overlay).addEventListener('click', async () => {
      const s = snap.summary;
      const summary = summarizeSamples(s.id, new Date(s.startedAt), snap.samples, {
        mode: s.mode, routeId: s.routeId, routeName: s.routeName, climbId: s.climbId, title: `${s.title} (recovered)`, laps: s.laps,
      });
      await this.storage.saveRide(summary, snap.samples, await encodeFitLazy(summary, snap.samples));
      try {
        await publishRide(this.storage, summary.id);
      } catch (err) {
        console.error(err);
      }
      await this.storage.clearActiveRide();
      this.overlay.innerHTML = '';
      toast('Ride recovered and saved.', 'success');
    });
  }

  private async saveProfile() {
    this.profile.updatedAt = new Date().toISOString();
    this.savedLook = this.profile.colors;
    await this.storage.saveProfile(this.profile);
    this.devices.riderWeightKg = this.profile.weightKg;
    await this.publishProfile();
  }

  /** Send the local profile, then keep whatever the account decided was the latest. */
  private async publishProfile(): Promise<void> {
    const stored = await pushAccountProfile(this.profile);
    if (!stored) return;
    const merged = mergeAccountProfile(this.profile, stored, true);
    if (riderRecordKey(merged.profile) === riderRecordKey(this.profile)) return;
    this.profile = merged.profile;
    this.savedLook = this.profile.colors;
    await this.storage.saveProfile(this.profile);
    this.devices.riderWeightKg = this.profile.weightKg;
    this.world?.setRiderColors([this.profile.colors]);
    if (this.screen === 'garage') this.refreshGarage();
  }

  /**
   * The rider and the look live on the account.
   * A computer with a later save uploads it. A new computer downloads.
   * A fresh default does not replace a rider that is already saved.
   */
  private async syncAccountProfile(hadLocal: boolean): Promise<boolean> {
    const remote = await fetchAccountProfile();
    if (!remote.signedIn) return false;
    if (!remote.profile && !hadLocal) return false;
    const merged = mergeAccountProfile(this.profile, remote.profile, hadLocal);
    const before = riderRecordKey(this.profile);
    this.profile = merged.profile;
    this.savedLook = null;
    if (riderRecordKey(this.profile) !== before) await this.storage.saveProfile(this.profile);
    if (merged.upload) await this.publishProfile();
    return remote.profile != null;
  }

  /** Merge a stored profile. A look from before the drawn jerseys gets the first one. */
  private profileFromSave(saved: Profile | null): Profile {
    if (!saved) return defaultProfile();
    const merged = { ...defaultProfile(), ...saved, colors: { ...DEFAULT_COLORS, ...saved.colors } };
    // A save without a quality was drawn at the old default, High; keep it there.
    if (!saved.graphics) merged.graphics = 'high';
    if (!saved.colors?.wheelBrand) delete merged.colors.wheelBrand;
    if (!RIDE_CAMERAS.includes(merged.camera)) merged.camera = 'chase';
    if (merged.map !== 'ahead' && merged.map !== 'wide' && merged.map !== 'loop') merged.map = 'ahead';
    const profile = withCurrentDefaultBike(merged, saved);
    return { ...profile, colors: settleLook(profile.colors) };
  }

  /** Brake while B is held or the Brake row is pressed, and only during a ride. */
  private applyBrake(): void {
    this.braking = (this.brakeKey || this.brakePointer) && this.session?.state === 'riding';
    this.hud.setBrake(this.braking);
  }

  private releaseBrake(): void {
    this.brakeKey = false;
    this.brakePointer = false;
    this.applyBrake();
  }

  /** Restore the camera and map from the last ride. */
  private applySavedView(): void {
    const camera = RIDE_CAMERAS.indexOf(this.profile.camera);
    this.cameraIndex = camera < 0 ? 0 : camera;
    this.hud.setMap(this.profile.map);
    this.refreshTools();
  }

  private refreshTools(): void {
    const camera = RIDE_CAMERAS[this.cameraIndex] ?? 'chase';
    this.hud.setTools(camera, this.profile.timeOfDay, this.hud.mapMode());
    const riding = this.session !== null && this.session.config.mode !== 'race';
    this.hud.setReverse(riding, this.session?.canTurnAround() ?? false);
  }

  private cycleCamera(): void {
    if (!this.session || !this.world) return;
    this.cameraIndex = (this.cameraIndex + 1) % RIDE_CAMERAS.length;
    const camera: RideCamera = RIDE_CAMERAS[this.cameraIndex];
    this.world.cameraMode = camera;
    this.profile.camera = camera;
    this.resetLook();
    this.world.snapCamera();
    toast(CAMERA_LABEL[camera], 'info', 1200);
    this.refreshTools();
    void this.saveProfile();
  }

  private cycleTime(): void {
    if (!this.world) return;
    const keys = Object.keys(ATMOSPHERES) as TimeOfDay[];
    const at = keys.indexOf(this.profile.timeOfDay);
    this.profile.timeOfDay = keys[(at < 0 ? 0 : at + 1) % keys.length];
    this.world.setTimeOfDay(this.profile.timeOfDay);
    toast(ATMOSPHERES[this.profile.timeOfDay].label, 'info', 1500);
    this.refreshTools();
    void this.saveProfile();
  }

  private cycleMap(): void {
    if (!this.session) return;
    const label = this.hud.toggleMap();
    this.profile.map = this.hud.mapMode();
    toast(label, 'info', 1200);
    this.refreshTools();
    void this.saveProfile();
  }

  // ---------------------------------------------------------------- rides

  private async startRide(mode: SessionMode) {
    if (this.loading) return;
    const launch = mode === 'race' ? this.pendingLaunch : null;
    const locked = this.lockedRide(mode, launch);
    if (locked) {
      this.pendingLaunch = null;
      this.offerPremium(locked);
      return;
    }
    this.practiceRide = mode === 'free' && !!this.tutorial?.practising;
    if (this.practiceRide && !this.devices.hasTrainer) {
      this.devices.useVirtualTrainer(Math.round(this.profile.ftp * 0.7));
      this.practiceStandIn = true;
    }
    if (!this.devices.hasTrainer) {
      this.overlay.innerHTML = `
        <div class="modal glass">
          <h2>No trainer connected</h2>
          <p>Connect any Bluetooth smart trainer (Wahoo, Elite, Saris, Garmin, Tacx and others that use FTMS). An older Tacx that only speaks FE-C works too. Or ride with the keyboard-controlled virtual trainer.</p>
          <div class="modal-actions">
            <button class="btn ghost" id="m-cancel">Cancel</button>
            <button class="btn ghost" id="m-virtual">Use virtual trainer</button>
            <button class="btn primary" id="m-connect">Connect trainer</button>
          </div>
        </div>`;
      $('#m-cancel', this.overlay).addEventListener('click', () => {
        this.pendingLaunch = null;
        this.overlay.innerHTML = '';
      });
      $('#m-virtual', this.overlay).addEventListener('click', () => {
        this.devices.useVirtualTrainer(Math.round(this.profile.ftp * 0.7));
        this.overlay.innerHTML = '';
        void this.startRide(mode);
      });
      $('#m-connect', this.overlay).addEventListener('click', async () => {
        await this.devices.connectTrainer();
        if (this.devices.hasTrainer) {
          this.overlay.innerHTML = '';
          void this.startRide(mode);
        }
      });
      return;
    }

    if (!launch && (mode === 'race' || mode === 'free' || mode === 'train')) {
      // Perf: real-road tracks are fetched on demand (routes/real/build.ts). The menus already
      // fetched them, so this is normally instant; it guards a ride started any other way.
      this.loading = true;
      try {
        const id = mode === 'train' ? this.trainRoute : this.selectedRoute;
        await (mode === 'race' ? ensureHillClimbRoads() : Promise.all([ensureTrack(id), ensureLoop(id)]));
      } catch {
        toast('Could not load that road. Check the connection and try again.', 'error');
        return;
      } finally {
        this.loading = false;
      }
    }
    let route: Route;
    let climb: Climb | undefined;
    let workout: ActiveWorkout | undefined;
    if (launch) {
      route = launch.route;
      climb = launch.climb;
    } else if (mode === 'race') {
      const found = this.allClimbs().find((c) => c.climb.id === this.selectedClimb)!;
      route = found.route;
      climb = found.climb;
    } else if (mode === 'train') {
      const plan = planById(this.selectedPlan);
      const found = plan?.weeks.flatMap((week) => week.workouts).find((item) => item.id === this.selectedWorkout);
      if (!plan || !found) return;
      workout = activateWorkout(plan, found);
      route = getRoute(this.defById(this.trainRoute));
    } else {
      route = getRoute(this.defById(this.selectedRoute));
    }
    this.loading = true;
    try {
      const writing: RoadWriting | undefined = mode === 'race'
        ? {
            dir: launch?.plan.dir === -1 ? -1 : 1,
            from: launch ? launch.plan.startS : climb?.start,
            to: launch ? launch.plan.finishS : climb?.end,
            // A Hill Climb on a climb's reverse side: its names are on that side's own road.
            side: !launch && climb?.reverse ? climb : undefined,
          }
        : undefined;
      // The jerseys come in with the road, so nobody changes theirs at the start.
      void loadKits(mode !== 'race' ? OWN_KIT_IDS : launch ? [launch.playerColors.kit, ...launch.field.map((r) => r.colors.kit)] : KIT_IDS);
      await this.presentRideLoad(route, climb, mode === 'free' && this.reverseRoutes.has(route.def.id), writing);
      const starts = routeStarts(route, mode === 'free' && this.reverseRoutes.has(route.def.id));
      const session = new RideSession({
        mode,
        route,
        climb,
        workout,
        aiCount: this.aiCount,
        topWkg: this.aiTop,
        bottomWkg: this.aiBottom,
        profile: { ...this.profile, colors: launch ? launch.playerColors : { ...this.profile.colors } },
        career: launch ? { title: launch.title, road: launch.plan, field: launch.field, playerBody: launch.playerBody, leaders: launch.leaders } : undefined,
        startS: mode === 'free' ? starts[Math.min(this.startIndex, starts.length - 1)].s : mode === 'train' ? 0 : undefined,
        startDirection: mode === 'free' && this.reverseRoutes.has(this.selectedRoute) ? -1 : undefined,
        buddy: mode === 'free' && this.buddyOn
          ? { flat: this.buddyFlat, hill: this.buddyHill, mountain: this.buddyMountain }
          : undefined,
      });
      await loadKits(session.sim.racers.map((r) => r.colors.kit));
      this.quickRide = !!launch && 'quick' in launch;
      this.finishSting = false;
      this.afterRide = launch ? (this.quickRide ? 'pro' : 'career') : mode === 'train' ? 'plan' : mode === 'race' ? 'race' : 'home';
      this.pendingLaunch = null;
      this.seenEfforts = 0;
      this.bestSplitReaders.clear();
      void this.storage.listClimbEfforts().then((list) => {
        this.segmentBests.clear();
        // A real climb's way back down is the same climb: its own climb's length counts.
        const lengths = new Map([...route.reverseClimbs, ...route.climbs].map((c) => [c.id, c.length]));
        const bests = new Map<string, ClimbEffort>();
        for (const e of list) {
          const length = lengths.get(e.climbId);
          if (length !== undefined && !sameClimbLength(e.lengthM, length)) continue;
          const prev = bests.get(e.climbId);
          if (prev === undefined || e.timeSec < prev.timeSec) bests.set(e.climbId, e);
        }
        for (const [id, e] of bests) this.segmentBests.set(id, e.timeSec);
        // Both ways round: a reverse side has its own best. A real climb's way back down shares its id.
        const climbs = mode === 'race' && climb && !launch ? [climb] : [...route.climbs, ...route.reverseClimbs.filter((r) => !route.climbs.some((c) => c.id === r.id))];
        for (const c of climbs) {
          const e = bests.get(c.id);
          if (e) void this.loadBestSplits(session, c, e);
        }
      });
      session.onFinish = () => {
        if (session.config.mode === 'train') void this.finishRide();
        else void this.onRaceFinished();
      };
      session.onLine = () => { void this.onTimeTrialLine(); };
      session.onWatched = () => { void this.afterFinishWatch(); };
      this.session = session;
      this.world!.setRiderColors(session.sim.racers.map((r) => r.colors));
      // Moving cars only in training: Free ride and races keep the road clear. Parked ones are scenery.
      this.world!.setTrafficEnabled(mode === 'train');
      this.world!.setRaceClimb(mode === 'race' ? climb ?? null : null, launch?.crowd ?? 'normal', launch ? 'career' : 'hillclimb');
      const sprints = mode === 'race' ? (launch?.plan.features ?? []).filter((feature) => feature.kind === 'sprint').map((feature) => ({ s: feature.s, name: feature.name })) : [];
      this.world!.setPrimeArches(sprints, launch?.plan.dir === -1 ? -1 : 1);
      this.world!.cameraMode = RIDE_CAMERAS[this.cameraIndex];
      this.hud.setMap(this.profile.map);
      this.refreshTools();
      this.world!.snapCamera();
      this.hud.show(true);
      this.ui.classList.add('riding');
      this.panel.innerHTML = '';
      this.autosaveTimer = 0;
      void this.requestWakeLock();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      this.dismissRideLoad();
      sound.setMusic(mode === 'race' ? 'ride' : 'off');
      if (mode === 'race') sound.play('startHorn');
      if (mode === 'train') toast('ERG is on. Arrow keys nudge the target by 1%. Press E and the road sets the resistance.', 'info', 5200);
    } catch (err) {
      console.error(err);
      this.abortRideLoad();
      if (!this.session) toast('The road could not be loaded.', 'error');
    }
  }

  private async requestWakeLock() {
    try {
      this.wakeLock = (await navigator.wakeLock?.request('screen')) ?? null;
    } catch {
      this.wakeLock = null;
    }
  }

  private showPause() {
    const s = this.session;
    if (!s) return;
    this.releaseLook();
    s.pause();
    // The session stops writing to the trainer while paused, so leave it on a flat road.
    this.devices.releaseToFlat();
    const clockTime = s.config.mode === 'race' ? s.raceClock : s.rideTime;
    this.overlay.innerHTML = `
      <div class="modal pause" role="dialog" aria-label="Paused">
        <header class="pause-head">
          <h2>Paused</h2>
          <span class="muted">Esc to ride on</span>
        </header>
        <dl class="pause-stats">
          <div><dt>Time</dt><dd>${formatDuration(clockTime)}</dd></div>
          <div><dt>Distance</dt><dd>${(s.distance / 1000).toFixed(2)}<small>km</small></dd></div>
          <div><dt>Avg power</dt><dd>${Math.round(s.avgPower)}<small>W</small></dd></div>
        </dl>
        <label class="pause-diff">
          <span>Trainer difficulty</span>
          <input id="p-diff" type="range" min="0" max="100" step="5" value="${s.config.profile.difficulty}" />
          <b id="p-diff-label">${s.config.profile.difficulty}%</b>
        </label>
        ${s.config.mode === 'train' ? `<label class="pause-erg"><input type="checkbox" id="p-erg" ${s.erg ? 'checked' : ''}/><span><b>ERG mode</b> The trainer holds the target. Bias ${Math.round(s.ergBias * 100)}%, arrow keys change it by 1%. Difficulty applies when ERG is off.</span></label>` : ''}
        <div class="pause-devices">${this.devicesView(this.devices.status)}</div>
        <div class="pause-actions">
          <button class="pause-discard" type="button" id="p-discard">Discard ride</button>
          <button class="btn" type="button" id="p-finish">${s.config.mode === 'race' ? 'Abandon & save' : 'Finish & save'}</button>
          <button class="btn primary" type="button" id="p-resume">Resume</button>
        </div>
      </div>`;
    const diff = $<HTMLInputElement>('#p-diff', this.overlay);
    diff.addEventListener('input', () => {
      s.config.profile.difficulty = Number(diff.value);
      this.profile.difficulty = Number(diff.value);
      $('#p-diff-label', this.overlay).textContent = `${diff.value}%`;
    });
    diff.addEventListener('change', () => void this.saveProfile());
    const erg = this.overlay.querySelector<HTMLInputElement>('#p-erg');
    erg?.addEventListener('change', () => {
      s.erg = erg.checked;
      if (!s.erg) this.devices.setErgWatts(null);
    });
    // Delegated, so the read-outs can re-render while the dialog is open.
    $('.pause-devices', this.overlay).addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
      if (!act) return;
      e.preventDefault();
      e.stopPropagation();
      this.onDeviceAction(act);
    });
    this.bindOverlayButton('#p-resume', () => this.resume());
    this.bindOverlayButton('#p-finish', () => void this.finishRide());
    this.bindOverlayButton('#p-discard', () => {
      if (!confirm('Discard this ride? It will not be saved.')) return;
      void this.discardRide();
    });
    this.syncOverlayPointer();
  }

  /** Keep the 3D view from taking presses while a dialog is open. */
  private syncOverlayPointer(): void {
    // Perf: runs every frame. Check for a child instead of serializing the overlay's HTML, and touch the
    // canvas only when the state changes (releaseLook clears overlayOpen when it sets the class itself).
    const open = this.overlay.firstChild !== null;
    if (open === this.overlayOpen) return;
    this.overlayOpen = open;
    this.canvas.classList.toggle('ui-open', open);
    this.canvas.style.pointerEvents = open ? 'none' : '';
  }

  /**
   * A press on the pause dialog. The scene can still be the event target, so the
   * button is found from the cursor position as well as from the event.
   */
  private onOverlayPointer(e: Event): void {
    if (!this.overlay.innerHTML) return;
    // The tutorial lies over the dialog: a press on its card or in its dark is not one on the button under it.
    if (e.target instanceof Element && e.target.closest('#tutorial')) return;
    if (e.type === 'pointerup' && (e as PointerEvent).button !== 0) return;
    const button = this.overlayButtonAt(e);
    if (!button) return;
    e.preventDefault();
    e.stopPropagation();
    button.click();
  }

  private overlayButtonAt(e: Event): HTMLButtonElement | null {
    const direct = e.target instanceof Element ? e.target.closest('button') : null;
    if (direct instanceof HTMLButtonElement && this.overlay.contains(direct)) return direct;
    const pe = e as PointerEvent;
    if (!Number.isFinite(pe.clientX) || !Number.isFinite(pe.clientY)) return null;
    this.syncOverlayPointer();
    for (const node of document.elementsFromPoint(pe.clientX, pe.clientY)) {
      if (!(node instanceof Element) || node === this.canvas) continue;
      const hit = node.closest('button');
      if (hit instanceof HTMLButtonElement && this.overlay.contains(hit)) return hit;
    }
    return null;
  }

  private bindOverlayButton(sel: string, fn: () => void): void {
    $(sel, this.overlay).addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (performance.now() < this.overlayIgnoreUntil) return;
      // Hold through a blocking confirm(). A short window afterwards swallows the
      // extra click the browser sends for the same press once the dialog closes.
      this.overlayIgnoreUntil = Number.POSITIVE_INFINITY;
      try {
        fn();
      } finally {
        this.overlayIgnoreUntil = performance.now() + 300;
      }
    });
  }

  private resume() {
    this.overlay.innerHTML = '';
    this.syncOverlayPointer();
    // The next update sends the grade or ERG target again.
    this.devices.resumeControl();
    this.session?.resume();
  }

  private async onRaceFinished() {
    const s = this.session;
    if (!s) return;
    this.showFinishSplash(s);
    await this.holdSplash();
    if (this.session === s && s.state === 'finished') await this.finishRide();
  }

  /** Time trial: place and time first, then the finish line if riders are still behind. */
  private async onTimeTrialLine() {
    const s = this.session;
    if (!s) return;
    this.showFinishSplash(s);
    await this.holdSplash();
    if (this.session !== s) return;
    this.clearFinishSplash();
    s.beginFinishWatch();
    if (this.world) {
      this.savedCamera = this.world.cameraMode;
      this.world.cameraMode = 'aerial';
      this.world.snapCamera();
    }
    this.hud.show(true);
  }

  private async afterFinishWatch() {
    const s = this.session;
    if (!s || !this.world) return;
    if (this.savedCamera) this.world.cameraMode = this.savedCamera;
    this.savedCamera = null;
    s.watchingFinish = false;
    await this.finishRide();
  }

  private holdSplash(): Promise<void> {
    return new Promise((resolve) => {
      let settled = false;
      let timer = 0;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        this.overlay.removeEventListener('pointerdown', finish);
        resolve();
      };
      timer = window.setTimeout(finish, 5200);
      this.overlay.addEventListener('pointerdown', finish);
    });
  }

  private clearFinishSplash(): void {
    this.overlay.classList.remove('finish-splash');
    this.overlay.innerHTML = '';
    this.syncOverlayPointer();
  }

  /** Place and time, full screen, while the rider keeps rolling through the banner. */
  private showFinishSplash(s: RideSession) {
    this.releaseLook();
    const st = s.sim.standings();
    const place = st.indexOf(s.player) + 1;
    // Time trials are timed from each rider's own start crossing. A hill climb shows your time line to
    // line, the one it saves and the banner shows; its places and gaps count from the gun.
    const p = s.player;
    const chip = p.finishTime != null && p.startTime != null && (s.config.career?.road.timeTrial ?? false) ? p.finishTime - p.startTime : null;
    const lineToLine = s.config.mode === 'race' && !s.config.career;
    const time = formatDuration(lineToLine ? s.raceClock : p.officialTime ?? chip ?? p.finishTime ?? s.rideTime);
    this.overlay.classList.add('finish-splash');
    this.hud.show(false);
    this.overlay.innerHTML = `
      <div class="finish-splash-card">
        <small>${esc(s.config.climb?.name ?? 'Summit')}</small>
        <div class="place">${place}<span>${ordinal(place)}</span></div>
        <span class="of">of ${st.length}</span>
        <span class="time">${time}</span>
      </div>`;
  }

  /** A climb's length and road heights at its lines, to find it in a saved ride. */
  private climbEnds(route: Route, c: Climb): ClimbEnds {
    return { length: c.length, footM: route.elevationAt(c.start), summitM: route.elevationAt(c.end) };
  }

  /** Reads the real splits of a best from its ride's samples, for the banner's gap. */
  private async loadBestSplits(session: RideSession, c: Climb, e: ClimbEffort): Promise<void> {
    const samples = await this.storage.getRideSamples(e.rideId).catch(() => null);
    if (this.session !== session || !samples) return;
    // A best set on this ride since the list was read wins.
    if (this.bestSplitReaders.has(c.id)) return;
    this.bestSplitReaders.set(c.id, { splits: bestSplits(samples, e, this.climbEnds(session.route, c)), read: null });
  }

  private announceSegments(s: RideSession): void {
    while (this.seenEfforts < s.newEfforts.length) {
      const e = s.newEfforts[this.seenEfforts];
      this.seenEfforts++;
      const best = this.segmentBests.get(e.climbId);
      if (best === undefined || e.timeSec < best - 0.05) {
        // Beating an earlier time is celebrated; a first time on the climb gets the usual card.
        if (best === undefined) climbToast(e, 'New best', 'success');
        else personalBestPopup(e, best);
        this.segmentBests.set(e.climbId, e.timeSec);
        // The next lap is measured against this one, from this ride's samples.
        const c = s.route.climbs.find((x) => x.id === e.climbId) ?? s.route.reverseClimbs.find((x) => x.id === e.climbId);
        const ends = c ? this.climbEnds(s.route, c) : null;
        this.bestSplitReaders.set(e.climbId, { splits: null, read: ends ? () => bestSplits(s.recorder.samples, e, ends) : null });
      } else {
        climbToast(e, e.timeSec > best + 0.5 ? `${formatDuration(e.timeSec - best)} off your best` : '', 'info');
      }
    }
  }

  private async finishRide() {
    const s = this.session;
    if (!s || this.finishing) return;
    this.finishing = true;
    this.devices.releaseToFlat();
    s.coasting = false;
    s.pause();
    // A career stage left before the line is not counted, so there is nothing to fast-forward.
    if (s.config.mode === 'race' && !(s.config.career && s.player.finishTime == null)) {
      s.sim.simulateToEnd();
      const clock = s.player.finishTime ?? s.sim.time;
      const dir = s.sim.raceDir();
      const trial = !!s.config.career?.road.timeTrial;
      for (const r of s.sim.racers) {
        // You get no guessed time: leaving before the line is a race you did not finish.
        if (r.finishTime != null || r.isPlayer) continue;
        const left = Math.max(0, (s.sim.finishLine - r.s) * dir);
        const arrival = s.sim.time + left / 7 + 30;
        r.finishTime = trial ? Math.max(1, arrival - r.ttStart) : clock + left / 7 + 30;
        r.officialTime = r.finishTime;
      }
    }
    this.careerNext = false;
    this.careerSheets = null;
    this.careerSeason = null;
    if (s.config.career && !this.quickRide && s.player.finishTime != null) {
      const result = this.career.commit(this.careerRows(s));
      this.careerNext = result.another;
      this.careerSheets = result.classifications;
      this.careerSeason = result.season;
      if (result.headline) toast(result.headline, 'success', 5200);
    }
    const summary = s.summary();
    const hillRecord = s.hillClimbRecord();
    if (summary.race && hillRecord) summary.race.hill = hillRecord;
    const samples = s.recorder.samples;
    let saved: 'account' | 'local' | false = false;
    const climbs = s.newEfforts.filter((e) => !isDescentEffort(e));
    if (samples.length >= 10 && !this.practiceRide) {
      const fit = await encodeFitLazy(summary, samples);
      await this.storage.saveRide(summary, samples, fit);
      this.raceRides = null;
      const climb = s.config.climb;
      if (s.config.mode === 'race' && climb && s.player.finishTime !== null && !s.config.career) {
        climbs.push({
          id: uuid(),
          climbId: climb.id,
          climbName: climb.name,
          routeId: s.route.def.id,
          routeName: s.route.def.name,
          lengthM: climb.length,
          rideId: summary.id,
          createdAt: new Date().toISOString(),
          // Line to line, like the result on screen and a Free ride's climb time.
          timeSec: s.raceClock,
          avgPower: summary.avgPower,
          wkg: summary.avgPower / s.config.profile.weightKg,
        });
      }
      // A reversed Career stage times each climb from the top down: that is no climb time.
      for (const e of climbs) await this.storage.saveClimbEffort({ ...e, rideId: summary.id });
      try {
        await publishRide(this.storage, summary.id);
        saved = 'account';
      } catch (err) {
        console.error(err);
        saved = 'local';
      }
      const estimate = summary.workout?.ftpKind === 'twenty' ? summary.workout.ftpEstimate : null;
      if (estimate != null && ftpInRange(estimate)) {
        this.profile.ftp = estimate;
        await this.saveProfile();
      }
    }
    await this.storage.clearActiveRide();
    this.showResults(s, summary, saved, climbs);
  }

  private async discardRide() {
    await this.storage.clearActiveRide();
    this.endSession();
  }

  private ftpResultNote(workout: RideSummary['workout'], saved: boolean, stoppedRamp = false): string {
    if (!workout) return '';
    if (workout.ftpKind === 'twenty') {
      if (workout.ftpEstimate == null) return '<p>The 20 minutes were not finished, so your FTP is unchanged.</p>';
      const average = workout.ftpAverage ?? workout.ftpEstimate;
      if (!saved) return `<p>You averaged <b>${average} W</b> for 20 minutes, which comes out as <b>${workout.ftpEstimate} W</b>. The ride was not saved, so your FTP stays ${this.profile.ftp} W.</p>`;
      if (this.profile.ftp === workout.ftpEstimate) {
        const was = workout.previousFtp;
        const change = was != null && was !== workout.ftpEstimate ? ` It was ${was} W.` : '';
        return `<p>You averaged <b>${average} W</b> for 20 minutes. FTP is 95% of that average: <b>${workout.ftpEstimate} W</b>. That is your FTP now.${change}</p>`;
      }
      return `<p>You averaged <b>${average} W</b> for 20 minutes, which comes out as <b>${workout.ftpEstimate} W</b>. That is outside 80–550 W, so your FTP stays ${this.profile.ftp} W. The test is still saved.</p>`;
    }
    if (workout.ftpEstimate == null) return '';
    const how = stoppedRamp ? 'You stopped while the ramp was still rising.' : 'You held the whole ramp.';
    return `<p>${how} Estimated FTP is 75% of your best minute of power: <b>${workout.ftpEstimate} W</b>.</p>`;
  }

  private showResults(s: RideSession, summary: RideSummary, saved: 'account' | 'local' | false, climbs: ClimbEffort[]) {
    this.releaseLook();
    this.overlay.classList.remove('finish-splash');
    this.hud.show(true);
    const race = s.config.mode === 'race';
    const train = s.config.mode === 'train';
    const workout = summary.workout;
    let raceStage = '';
    let raceClasses = '';
    const hill = race && !s.config.career;
    if (race) {
      const st = s.sim.standings();
      const me = st.indexOf(s.player);
      // Your teammates get their own highlight, so you can find them in the lists.
      const myTeam = s.config.career && !this.quickRide ? this.career.state?.teamId ?? '' : '';
      const clockOf = (r: (typeof st)[number]) => r.officialTime ?? r.finishTime;
      const winner = clockOf(st[0]) ?? 0;
      const rows = st
        .map((r, i) => ({ r, i }))
        .filter(({ i }) => hill || s.config.career || i < 10 || Math.abs(i - me) <= 2)
        .map(({ r, i }) => {
          const time = clockOf(r) !== null ? formatDuration(clockOf(r) ?? 0) : 'DNF';
          const gap = clockOf(r) !== null && i > 0 ? (Math.abs((clockOf(r) ?? 0) - winner) < 0.05 ? 's.t.' : `+${formatDuration((clockOf(r) ?? 0) - winner)}`) : '';
          const side = r.isPlayer ? '' : s.config.career ? teamCode(r.team) : r.country;
          const name = r.isPlayer ? (this.profile.name || r.name) : r.name;
          const teamId = r.isPlayer ? myTeam : r.road?.teamId ?? teamIdByName(r.team);
          const mate = !!myTeam && !r.isPlayer && teamId === myTeam;
          // Outside a career you have no team: your own jersey or colours.
          const own = playerKitPicture(r.colors.kit);
          const kit = own ? miniImg(own) : kitMini(teamId) || plainMini(r.colors.jersey, r.colors.jerseyAccent);
          return `<tr class="${r === s.player ? 'me' : mate ? 'teammate' : ''}"><td class="pos">${i + 1}</td><td class="rider" title="${esc(name)}">${kit}${esc(name)}</td><td>${esc(side)}</td><td class="num">${time}</td><td class="num">${gap}</td></tr>`;
        })
        .join('');
      const place = s.player.finishTime !== null ? `You finished <b>${me + 1}${ordinal(me + 1)}</b> of ${st.length}` : 'You did not finish';
      const sideHead = s.config.career ? 'Team' : '';
      raceStage = `<section class="race-stage"><h3>${place}</h3><div class="race-scroll"><table class="standings times"><thead><tr><th class="pos">#</th><th class="rider">Rider</th><th${sideHead ? '' : ' aria-label="Country"'}>${sideHead}</th><th class="num">Time</th><th class="num">Gap</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
      const sheets = s.config.career ? this.careerSheets : null;
      const classTable = (title: string, list: { riderId: string; name: string; teamId: string; value: number }[], unit: 'time' | 'pts') => {
        const leader = list[0]?.value ?? 0;
        const body = list.map((row, i) => {
          const value = unit === 'time' ? formatDuration(row.value) : String(row.value);
          const gap = unit === 'time' && i > 0 ? (Math.abs(row.value - leader) < 0.05 ? 's.t.' : `+${formatDuration(row.value - leader)}`) : '';
          const gapCell = unit === 'time' ? `<td class="num">${gap}</td>` : '';
          const rowClass = row.riderId === 'player' ? 'me' : myTeam && row.teamId === myTeam ? 'teammate' : '';
          return `<tr class="${rowClass}"><td class="pos">${i + 1}</td><td class="rider" title="${esc(row.name)}">${kitMini(row.teamId)}${esc(row.name)}</td><td>${esc(teamCode(row.teamId))}</td><td class="num">${value}</td>${gapCell}</tr>`;
        }).join('') || `<tr><td class="empty" colspan="${unit === 'time' ? 5 : 4}">No points yet</td></tr>`;
        const gapHead = unit === 'time' ? '<th class="num">Gap</th>' : '';
        return `<section class="race-class"><h3>${title}</h3><div class="race-scroll"><table class="standings ${unit === 'time' ? 'times' : 'points'}"><thead><tr><th class="pos">#</th><th class="rider">Rider</th><th>Team</th><th class="num">${unit === 'time' ? 'Time' : 'Pts'}</th>${gapHead}</tr></thead><tbody>${body}</tbody></table></div></section>`;
      };
      if (sheets) {
        raceClasses = `<section class="race-classes"><h3>Standings after stage ${sheets.done} of ${sheets.stages}</h3><div class="finish-classes">${classTable('Time', sheets.time, 'time')}${classTable('Sprint', sheets.sprint, 'pts')}${classTable('Mountains', sheets.mountains, 'pts')}</div></section>`;
      }
    }
    const km = (summary.distanceM / 1000).toFixed(2);
    const stat = (label: string, value: string, unit = '') => `<div><small>${label}</small><b>${value}${unit ? `<small>${unit}</small>` : ''}</b></div>`;
    const raceStats = `<div class="race-stats">${stat('Time', formatDuration(summary.durationSec))}${stat('Distance', km, 'km')}${stat('Elevation', `+${Math.round(summary.ascentM)}`, 'm')}${stat('Avg power', String(Math.round(summary.avgPower)), 'W')}${stat('Avg speed', summary.avgSpeedKmh.toFixed(1), 'km/h')}${summary.normalizedPower > 0 ? stat('Norm. power', String(Math.round(summary.normalizedPower)), 'W') : ''}${summary.avgHeartRate ? stat('Avg HR', String(Math.round(summary.avgHeartRate)), 'bpm') : ''}</div>`;
    const workoutLine = train && workout ? `<p>${workout.compliance == null ? 'Workout saved.' : `You held the target on <b>${Math.round(workout.compliance)}%</b> of the steady efforts.`} ${workout.completed ? 'It is ticked off on the plan.' : 'It stays unticked, because the ride ended early.'}</p>` : '';
    const savedLine = saved === 'account' ? 'Saved to your account.' : saved === 'local' ? 'Saved on this computer. It will be added to your account the next time you open the game online.' : this.practiceRide ? 'Practice ride: not saved.' : 'Ride too short to save.';
    const notes = `${workoutLine}${this.ftpResultNote(workout, saved !== false, s.stoppedTheRamp)}`;
    const fit = saved ? '<button class="btn" id="res-fit">Download .fit</button>' : '';
    const done = `<button class="btn ${s.config.career && this.careerNext ? '' : 'primary'}" id="res-done">${this.quickRide ? 'Back to races' : s.config.career ? 'Back to career' : 'Back to menu'}</button>`;
    const next = s.config.career && this.careerNext ? '<button class="btn primary" id="res-next">Next stage</button>' : '';
    const useFtp = saved && workout?.ftpEstimate && workout.ftpKind !== 'twenty' ? `<button class="btn" id="res-ftp">Use ${workout.ftpEstimate} W as FTP</button>` : '';
    const analytics = saved && !race ? '<button class="btn" id="res-analytics">All analytics</button>' : '';
    const seasonLine = s.config.career && this.careerSeason ? this.careerSeasonHtml(this.careerSeason) : '';
    const title = race ? 'Race results' : train ? 'Workout complete' : 'Ride complete';
    // The buttons stay in the bar; everything under it scrolls.
    this.overlay.innerHTML = `<div class="modal glass race-results${race ? '' : ' ride-done'}${raceClasses ? ' has-classes' : ''}">
      <div class="race-results-bar"><h2>${title}</h2><div class="modal-actions">${useFtp}${fit}${analytics}${next}${done}</div></div>
      <div class="results-body" tabindex="0" role="region" aria-label="${title}">
        <p class="results-head"><span>${esc(summary.title)}</span><b id="res-headline"></b></p>
        ${raceStats}${seasonLine}
        ${race ? `<div class="race-results-main">${raceStage}${raceClasses}</div>` : ''}
        ${notes ? `<div class="results-notes">${notes}</div>` : ''}
        <div id="res-report" class="ride-report"></div>
        <p class="results-saved">${savedLine}</p>
      </div>
    </div>`;
    void this.fillRideReport(s, summary, saved !== false, climbs);
    this.revealRaceRows();
    if (saved && workout?.ftpEstimate && workout.ftpKind !== 'twenty') {
      const estimate = workout.ftpEstimate;
      this.bindOverlayButton('#res-ftp', () => {
        this.profile.ftp = estimate;
        void this.saveProfile().then(() => toast(`FTP set to ${estimate} W.`, 'success'));
      });
    }
    if (saved) {
      this.bindOverlayButton('#res-fit', () => {
        void this.storage.getRideFit(summary.id).then((fit) => {
          if (fit) downloadBytes(fit, rideFileName(summary));
        });
      });
    }
    if (analytics) {
      this.bindOverlayButton('#res-analytics', () => {
        this.afterRide = 'history';
        this.analyticsPage = analyticsOpen('dashboard') ? 'dashboard' : 'rides';
        this.endSession();
      });
    }
    this.bindOverlayButton('#res-done', () => this.endSession());
    if (s.config.career && this.careerNext) {
      this.bindOverlayButton('#res-next', () => {
        this.endSession();
        this.startCareerStage();
      });
    }
  }

  /**
   * The ride report under the totals. The first paint needs only this ride; the twelve-month bests come
   * from every earlier ride's samples, so they are read after it and painted in.
   */
  private async fillRideReport(s: RideSession, summary: RideSummary, saved: boolean, climbs: ClimbEffort[]): Promise<void> {
    const samples = s.recorder.samples;
    if (samples.length < 10) return;
    const box = this.overlay.querySelector<HTMLElement>('#res-report');
    const headline = this.overlay.querySelector<HTMLElement>('#res-headline');
    if (!box || !headline) return;
    try {
      const [report, , rides, efforts] = await Promise.all([loadRideReport(), loadAnalytics(), this.storage.listRides(), this.storage.listClimbEfforts()]);
      if (!box.isConnected) return;
      const now = new Date();
      const all = saved && !rides.some((ride) => ride.id === summary.id) ? [...rides, summary] : rides;
      const ftpOf = an().ftpTimeline(all, this.profile.ftp);
      const paint = (power: Map<string, PowerData> | null) => {
        const made = report.rideReport({
          summary,
          samples,
          rides: all,
          climbs,
          efforts,
          power,
          ftp: this.profile.ftp,
          weightKg: s.config.profile.weightKg,
          // A hill climb race is all climb, so its average power already says it.
          climbPower: s.config.mode === 'race' && !s.config.career ? null : s.climbAvgPower,
          saved,
          fitness: analyticsOpen('fitness'),
          now,
        });
        box.innerHTML = made.html;
        headline.textContent = made.headline;
        report.bindRoadChart(box, made.points, ftpOf(summary));
      };
      paint(null);
      const power = new Map<string, PowerData>();
      for (const ride of report.comparedRides(summary, all, now)) {
        const key = this.powerKey(ride, ftpOf);
        let data = this.analyticsPower.get(key);
        if (!data) {
          data = an().powerData((await this.storage.getRideSamples(ride.id)) ?? [], ftpOf(ride));
          // The rider may already be back in the menu.
          if (!box.isConnected) return;
          this.analyticsPower.set(key, data);
        }
        power.set(ride.id, data);
      }
      paint(power);
    } catch (err) {
      // The totals and the buttons are already on screen.
      console.error('Ride report failed', err);
    }
  }

  /** The season line under the race stats: what this stage did to the ranking and the points. */
  private careerSeasonHtml(update: SeasonUpdate): string {
    const state = this.career.state;
    const active = state?.active;
    const race = active ? raceById(active.raceId) : this.career.nextEntered();
    let next = '';
    if (active && race) next = `Next: ${race.name}, stage ${active.stageIndex + 1} of ${race.stages.length}`;
    else if (race && state) {
      const day = raceDays(race, state.year)[0];
      next = `Next race: ${race.name}${day ? `, ${formatDate(day.month, day.day)}` : ''}`;
    }
    return seasonUpdateHtml(update, next);
  }

  /** Keep the player's row on screen in each results list. */
  private revealRaceRows(): void {
    const settle = () => {
      const seen = new Set<HTMLElement>();
      this.overlay.querySelectorAll('tr.me').forEach((row) => {
        const scroller = scrollingAncestor(row, this.overlay);
        if (!scroller || seen.has(scroller)) return;
        seen.add(scroller);
        const rowBox = row.getBoundingClientRect();
        const box = scroller.getBoundingClientRect();
        if (box.height < 8) return;
        scroller.scrollTop += rowBox.top - box.top - (box.height - rowBox.height) / 2;
      });
    };
    requestAnimationFrame(() => requestAnimationFrame(settle));
    void document.fonts?.ready?.then(() => requestAnimationFrame(settle));
  }

  private updateSound(s: RideSession, dt: number): void {
    const p = s.sim.player;
    const climb = s.config.climb;
    const race = s.config.mode === 'race';
    let crowd = 0;
    let toFinish: number | null = null;
    if (race && climb) {
      const dir = climb.end >= climb.start ? 1 : -1;
      toFinish = (climb.end - p.s) * dir;
      const t = ((p.s - climb.start) * dir) / Math.max(1, climb.length);
      if (t > 0 && t < 1.02) crowd = Math.min(1, 0.15 + 0.85 * t * t);
      // A big field stretches the crowd over the whole climb, not just the top.
      if (s.config.career) crowd = Math.max(crowd, t > 0 && t < 1 ? 0.35 : 0);
    }
    sound.updateRide({ speed: p.v, power: s.power3s, grade: 0, crowd, toFinish, paused: s.state !== 'riding' }, dt);
    if (race && toFinish !== null) sound.setMusic(toFinish < 1000 ? 'finale' : crowd > 0.2 ? 'climb' : 'ride');
    if (race && p.finishTime != null && !this.finishSting) {
      this.finishSting = true;
      sound.play('kom');
    }
  }

  private finishSting = false;

  private syncCareerRide(s: RideSession): void {
    // A one-off pro race has no team of your own, so no team orders.
    const road = s.config.career && !s.config.career.road.timeTrial && !this.quickRide;
    this.hud.setOrders(!!road, s.sim.paceOn, s.sim.paceWkg, s.sim.waitOn);
    if (!s.config.career) return;
    for (const text of s.sim.drainEvents()) toast(text, 'info', 4200);
  }

  private onTeamOrder(kind: 'pace' | 'wait' | 'wkg', value?: number): void {
    const sim = this.session?.sim;
    if (!sim || !this.session?.config.career) return;
    sim.manual = true;
    if (kind === 'wkg' && value != null) {
      sim.paceWkg = value;
      sim.paceOn = true;
      return;
    }
    if (kind === 'pace') {
      sim.paceOn = !sim.paceOn;
      const left = sim.racers.some((r) => r.road?.teammate && r.finishTime == null);
      if (sim.paceOn && !left) toast('No teammates left in the race.', 'info');
      return;
    }
    sim.waitOn = !sim.waitOn;
    const ahead = sim.racers.some((r) => r.road?.teammate && r.finishTime == null && r.s > sim.player.s + 15);
    if (sim.waitOn && !ahead) toast('No teammate is up the road.', 'info');
  }

  private careerRows(s: RideSession): StageResultRow[] {
    const teamId = this.career.state?.teamId ?? '';
    const age = this.career.state?.age ?? 24;
    return s.sim.standings().flatMap((r) => {
        const time = r.officialTime || r.finishTime;
      if (time == null) return [];
      return [{
        riderId: r.isPlayer ? 'player' : r.road?.riderId ?? r.name,
        name: r.isPlayer ? (this.profile.name || 'You') : r.name,
        teamId: r.isPlayer ? teamId : r.road?.teamId ?? '',
        country: r.isPlayer ? (this.career.state?.nation ?? '') : r.country,
        age: r.isPlayer ? age : r.road?.age ?? 28,
        time,
        sprint: r.sprintPts,
        kom: r.komPts,
        isPlayer: r.isPlayer,
      }];
    });
  }

  private startCareerStage(): void {
    const launch = this.career.launch({
      name: this.profile.name || 'You',
      weightKg: this.profile.weightKg,
      skin: this.profile.colors.skin,
      bike: this.profile.colors,
    });
    if (!launch) {
      toast('That stage is not ready.', 'error');
      return;
    }
    this.pendingLaunch = launch;
    void this.startRide('race');
  }

  private paintCareerStages(): void {
    if (this.screen !== 'career') return;
    this.panel.querySelectorAll<HTMLCanvasElement>('canvas.stage-profile').forEach((canvas) => {
      const [raceId, indexRaw] = (canvas.dataset.stage ?? '').split(':');
      const race = raceById(raceId);
      const stage = race?.stages[Number(indexRaw)];
      if (!race || !stage) return;
      const span = stageWindow(stage);
      drawClimbCard(canvas, stageRoute(span.routeId), span.start, span.end, stagePrimes(stage, race.stages.length === 1), 0, span.reverse);
    });
  }

  /** Draw a Career page again after a tick or a choice on it, where it was scrolled to and with the focus kept. */
  private renderCareer(): void {
    const top = this.panel.scrollTop;
    const at = document.activeElement?.closest<HTMLElement>('[data-career]');
    const keys = at && this.panel.contains(at) ? Object.entries(at.dataset) : [];
    this.render();
    this.panel.scrollTop = top;
    if (!keys.length) return;
    const same = [...this.panel.querySelectorAll<HTMLElement>('[data-career]')].find((el) => keys.every(([key, value]) => el.dataset[key] === value));
    (same instanceof HTMLTableRowElement ? same.querySelector<HTMLElement>('button') : same)?.focus({ preventScroll: true });
  }

  /**
   * Opens a race in the calendar's list, or closes the open one. From its row it opens where it is. From the
   * year above (`year`), the Season page (`hub`) or the button under its stages (`end`) the list moves to it.
   */
  private openCareerRace(id: string, from: string | undefined): void {
    const race = raceById(id);
    if (!race) return;
    const close = this.career.browseRace === id && from !== 'year' && from !== 'hub';
    this.career.browseRace = close ? null : id;
    this.career.proRide = !!this.career.state?.entered.includes(id);
    this.career.tab = 'calendar';
    if (from === 'year' || from === 'hub') this.career.calendarMonth = race.month;
    this.renderCareer();
    if (from) this.panel.querySelector(`.cw-race[data-race="${id}"]`)?.scrollIntoView({ block: from === 'end' ? 'center' : 'start' });
  }

  private bindCareer(): void {
    if (!careerRoadsReady()) {
      void ensureCareerRoads()
        .then(() => {
          if (!this.session && this.screen === 'career') this.render();
        })
        .catch(() => toast('Could not load the stage roads. Check the connection.', 'error'));
      return;
    }
    requestAnimationFrame(() => this.paintCareerStages());
    const read = (key: string) => Number(this.panel.querySelector<HTMLInputElement>(`[data-career="${key}"]`)?.value);
    this.panel.querySelectorAll<HTMLInputElement>('[data-career^="draft-"], [data-career^="diff-"]').forEach((input) => {
      input.addEventListener('input', () => {
        const label = this.panel.querySelector(`[data-for="${input.dataset.career}"]`);
        if (label) label.textContent = Number(input.value).toFixed(1);
      });
    });
    if (this.careerListening) return;
    this.careerListening = true;
    const tip = document.createElement('div');
    tip.id = 'prime-tip';
    tip.hidden = true;
    this.ui.appendChild(tip);
    const hideTip = () => {
      tip.hidden = true;
    };
    this.panel.addEventListener('pointermove', (event) => {
      const canvas = event.target instanceof HTMLCanvasElement && event.target.classList.contains('stage-profile') ? event.target : null;
      if (!canvas) {
        hideTip();
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const hit = primeUnder(canvas, event.clientX - rect.left, event.clientY - rect.top);
      canvas.style.cursor = hit ? 'pointer' : '';
      if (!hit) {
        hideTip();
        return;
      }
      tip.innerHTML = `<b>${esc(hit.name)}</b><span>${hit.points.join(', ')} pts</span>`;
      tip.hidden = false;
      const width = tip.offsetWidth;
      const height = tip.offsetHeight;
      const roomLeft = event.clientX - width - 12;
      const left = roomLeft >= 8 ? roomLeft : Math.min(event.clientX + 14, window.innerWidth - width - 8);
      const above = event.clientY - height - 10;
      tip.style.left = `${Math.max(8, left)}px`;
      tip.style.top = `${above > 8 ? above : Math.min(event.clientY + 14, window.innerHeight - height - 8)}px`;
    });
    this.panel.addEventListener('pointerleave', hideTip);
    this.panel.addEventListener('change', (event) => {
      const target = event.target;
      if (target instanceof HTMLSelectElement && target.dataset.career === 'nation') this.career.draftNation = target.value;
      if (!(target instanceof HTMLInputElement)) return;
      if (target.dataset.career === 'enter' && target.dataset.race) {
        const note = this.career.setEnter(target.dataset.race, target.checked);
        if (note) toast(note, 'info', 4600);
        if (this.career.browseRace === target.dataset.race) this.career.proRide = target.checked;
        this.renderCareer();
      }
      if (target.dataset.career === 'pro-ride') {
        this.career.proRide = target.dataset.ride === '1';
        this.renderCareer();
      }
      if (target.dataset.career === 'tactic' && target.dataset.tactic) {
        this.career.setTactic(target.dataset.tactic as 'sprint' | 'climb' | 'control');
      }
      if (target.dataset.career === 'squad' && target.dataset.rider) {
        const note = this.career.toggleSquad(target.dataset.rider);
        if (note) toast(note, 'info');
        this.render();
      }
      if (target.dataset.career === 'diff-tt') {
        this.career.setTimeTrial(read('diff-tt') || 4.6);
      } else if (target.dataset.career?.startsWith('diff-')) {
        this.career.setDifficulty(read('diff-flat') || 3.4, read('diff-hill') || 3.8, read('diff-mountain') || 4.3);
      }
    });
    this.panel.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-career]');
      if (!button || button instanceof HTMLInputElement || button instanceof HTMLSelectElement) return;
      const act = button.dataset.career;
      if (act === 'premium') {
        const race = button.dataset.race ? raceById(button.dataset.race) : undefined;
        this.offerPremium(race ? { ...this.careerOffer(), title: `Ride ${race.name}` } : this.careerOffer());
      } else if (act === 'tab' && button.dataset.tab) {
        this.career.browseTeam = null;
        this.career.transferTeam = null;
        this.career.browseRace = null;
        this.career.tab = button.dataset.tab as typeof this.career.tab;
        this.render();
      } else if (act === 'browse') {
        this.career.browseTeam = button.dataset.team || null;
        this.render();
      } else if (act === 'sort' && button.dataset.key != null) {
        this.career.riderSort = button.dataset.key;
        this.renderCareer();
      } else if (act === 'draft-team' && button.dataset.team) {
        this.career.draftTeam = button.dataset.team;
        this.renderCareer();
      } else if (act === 'transfer-team' && button.dataset.team) {
        this.career.transferTeam = button.dataset.team;
        this.renderCareer();
      } else if (act === 'race' && button.dataset.race) {
        this.openCareerRace(button.dataset.race, button.dataset.from);
      } else if (act === 'ride-pro' && this.career.browseRace) {
        const id = this.career.browseRace;
        const note = this.career.setEnter(id, true);
        if (note) toast(note, 'info', 4600);
        // It is next on your calendar: straight to its brief. Otherwise it waits there.
        if (button.dataset.now) {
          this.career.openBrief();
          this.render();
        } else this.renderCareer();
      } else if (act === 'leave-pro' && this.career.browseRace) {
        this.career.setEnter(this.career.browseRace, false);
        if (button.dataset.now) this.career.leaveToSquad(this.career.browseRace);
        this.render();
      } else if (act === 'create') {
        this.career.create(this.career.draftTeam, this.career.draftNation, read('draft-flat') || 3.4, read('draft-hill') || 3.8, read('draft-mountain') || 4.3, newSeed());
        this.render();
      } else if (act === 'brief') {
        this.career.openBrief();
        this.career.tab = 'brief';
        this.render();
      } else if (act === 'advance') {
        const notes = this.career.simulateAhead();
        toast(notes.length ? notes.slice(0, 3).join(' · ') : 'Nothing to simulate.', 'info', 5000);
        this.render();
      } else if (act === 'rank-table' && button.dataset.table) {
        this.career.rankTable = button.dataset.table as typeof this.career.rankTable;
        this.renderCareer();
      } else if (act === 'skip') {
        this.career.skipNext();
        toast('Race skipped. No points.', 'info');
        this.render();
      } else if (act === 'start') {
        const active = this.career.state?.active;
        const race = active ? raceById(active.raceId) : undefined;
        const need = race ? startMateCount(race) : 0;
        if (active && active.stageIndex === 0 && active.squad && active.squad.length !== need) {
          toast(`Choose ${need} teammates before the start.`, 'info');
          return;
        }
        this.startCareerStage();
      } else if (act === 'sign' && button.dataset.team) {
        const name = this.career.signTeam(button.dataset.team) ? this.career.team()?.name : '';
        if (name) toast(`You ride for ${name}.`, 'success');
        this.render();
      } else if (act === 'download') {
        const raw = localStorage.getItem('cyclebuddy-career') ?? '';
        const blob = new Blob([raw], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `cyclebuddy-career-${this.career.state?.year ?? 'save'}.json`;
        link.click();
        URL.revokeObjectURL(url);
      } else if (act === 'month') {
        this.career.calendarMonth = Number(button.dataset.month) || null;
        this.career.browseRace = null;
        this.renderCareer();
        if (button.dataset.from) this.panel.querySelector('.cw-turn')?.scrollIntoView({ block: 'start' });
      } else if (act === 'reset') {
        if (confirm('Delete this career and start again?')) {
          this.career.reset();
          this.render();
        }
      }
    });
  }

  private endSession() {
    this.session = null;
    sound.stopRide();
    sound.setMusic('menu');
    this.resetLook();
    this.overlay.innerHTML = '';
    this.syncOverlayPointer();
    this.hud.show(false);
    this.ui.classList.remove('riding');
    void this.wakeLock?.release();
    this.wakeLock = null;
    this.finishing = false;
    this.devices.releaseToFlat();
    if (this.practiceStandIn && this.devices.isVirtual) this.devices.disconnectTrainer();
    this.practiceStandIn = false;
    this.practiceRide = false;
    this.world?.setTrafficEnabled(true);
    this.world?.setRaceClimb(null);
    this.world?.setPrimeArches([]);
    this.world?.setRiderColors([this.profile.colors]);
    const back = this.afterRide;
    this.afterRide = 'home';
    this.go(back);
  }

  /** Bike and kit: a drag on the picture turns the rider. */
  private onGarageMove(e: PointerEvent): void {
    if (this.garageDrag === null || this.screen !== 'garage' || this.session) return;
    this.world?.turnGarage((e.clientX - this.garageDrag) * 0.009);
    this.garageDrag = e.clientX;
  }

  private onLookDown(e: PointerEvent): void {
    if (e.button !== 0 || !this.session || !this.world || this.uiBlocksLook()) return;
    if (e.target !== this.canvas) return;
    this.draggingLook = true;
    this.lookPointer = e.pointerId;
    this.dragX = e.clientX;
    this.dragY = e.clientY;
    this.dragYaw = this.lookYaw;
    this.dragPitch = this.lookPitch;
  }

  private onLookMove(e: MouseEvent): void {
    if (!this.draggingLook || !this.session || !this.world) return;
    const locked = document.pointerLockElement === this.canvas;
    const dx = (locked ? e.movementX : e.clientX - this.dragX) / window.innerWidth;
    const dy = (locked ? e.movementY : e.clientY - this.dragY) / window.innerHeight;
    const tau = Math.PI * 2;
    const yaw = locked ? this.lookYaw + dx * 2.4 : this.dragYaw + dx * 2.4;
    const pitch = locked ? this.lookPitch - dy * 1.4 : this.dragPitch - dy * 1.4;
    this.lookYaw = ((yaw + Math.PI) % tau + tau) % tau - Math.PI;
    this.lookPitch = Math.max(-0.42, Math.min(0.48, pitch));
    this.world.setMouseLook(this.lookYaw, this.lookPitch);
  }

  /** Hold L to look behind. The turn is eased in the world; the mouse look stays as it was and comes back on release. */
  private setLookBack(on: boolean): void {
    if (this.lookBack === on) return;
    this.lookBack = on;
    this.world?.setLookBack(on);
    this.hud.setLookBack(on);
  }

  private resetLook(): void {
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.lookBack = false;
    this.hud.setLookBack(false);
    this.releaseLook();
    this.world?.setLookBack(false);
    this.world?.setMouseLook(0, 0);
  }

  /** Drop the captured cursor so overlay buttons receive the click. */
  private releaseLook(): void {
    this.draggingLook = false;
    if (this.lookPointer >= 0 && this.canvas.hasPointerCapture(this.lookPointer)) {
      this.canvas.releasePointerCapture(this.lookPointer);
    }
    this.lookPointer = -1;
    if (document.pointerLockElement) document.exitPointerLock();
    this.canvas.classList.add('ui-open');
    // The class was set here, outside syncOverlayPointer: let the next frame write the state again.
    this.overlayOpen = null;
  }

  private onHover(e: PointerEvent): void {
    if (e.pointerType === 'touch' || e.target !== this.canvas) {
      this.hoverAt = null;
      return;
    }
    const rect = this.canvasRect();
    this.hoverAt = { x: e.clientX - rect.left, y: e.clientY - rect.top, left: rect.left, top: rect.top };
  }

  /** W/kg over the AI rider under the mouse. What else it shows depends on the kind of ride. */
  private updateRiderTag(s: RideSession, poses: RiderPose[], world: World): void {
    const at = this.hoverAt;
    if (!at || this.draggingLook || this.uiBlocksLook() || s.state === 'countdown') {
      this.riderTag.hide();
      return;
    }
    const racers = s.sim.racers;
    const box = this.canvasRect();
    const pick = pickRider(poses, world.camera, box.width, box.height, at.x, at.y, (i) => !racers[i] || racers[i].isPlayer);
    if (!pick) {
      this.riderTag.hide();
      return;
    }
    const r = racers[pick.index];
    const mode: TagMode = s.config.mode === 'free' ? 'free' : s.config.mode === 'train' ? 'train' : s.config.career ? 'career' : 'hillclimb';
    const lines = tagLines(mode, { name: r.name, gcRank: r.road?.gcRank, gcGap: r.road?.gcGap }, s.wkgOf(pick.index));
    this.riderTag.show(lines, pick.x + at.left, pick.y + at.top);
  }

  /**
   * The 3D canvas's box, read once and kept until it is resized.
   * Perf: the hover tag used to read layout on every pointer move and every frame (clientWidth after
   * the HUD's writes forces a layout). The canvas is fixed to the viewport, so only a resize moves it.
   */
  private canvasRect(): { left: number; top: number; width: number; height: number } {
    if (!this.canvasBox) {
      const r = this.canvas.getBoundingClientRect();
      // clientWidth/Height, as pickRider was given before: the box inside any border.
      this.canvasBox = { left: r.left, top: r.top, width: this.canvas.clientWidth, height: this.canvas.clientHeight };
    }
    return this.canvasBox;
  }

  private uiBlocksLook(): boolean {
    // Runs every frame: check the state first, and the overlay's children instead of serializing its HTML.
    return this.session?.state === 'paused' || this.session?.state === 'finished' || this.overlay.firstChild !== null;
  }

  // ---------------------------------------------------------------- keyboard

  private onKey(e: KeyboardEvent) {
    sound.unlock();
    if (this.loading) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    const s = this.session;
    const key = e.key.toLowerCase();
    const menuKey = !s && this.screen === 'home' && !this.overlay.innerHTML ? HOME_KEYS.find((m) => m.key === key) : undefined;
    if (menuKey) {
      this.go(menuKey.go as Screen);
      return;
    }
    if (key === 'escape') {
      this.releaseLook();
      if (!s) {
        if (this.screen !== 'home' && !this.overlay.innerHTML) this.go('home');
        return;
      }
      if (s.state === 'finished') return;
      if (s.state === 'paused') this.resume();
      else this.showPause();
    } else if (key === 'c' && s && this.world) {
      this.cycleCamera();
    } else if (key === 'h' && s) {
      this.hud.toggle();
    } else if (key === 'm' && s) {
      this.cycleMap();
    } else if (key === 't' && this.world) {
      this.cycleTime();
    } else if (key === 'l' && s && this.world && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (!this.uiBlocksLook()) this.setLookBack(true);
    } else if (key === 'b') {
      this.brakeKey = true;
      this.applyBrake();
    } else if (key === 'r' && s) {
      s.turnAround();
    } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && s?.config.mode === 'train' && s.erg && !s.inOpenEffort && s.state !== 'finished') {
      e.preventDefault();
      s.nudgeErg((e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 0.05 : 0.01));
      toast(`ERG ${Math.round(s.ergBias * 100)}%`, 'info', 800);
    } else if (key === 'e' && s?.inOpenEffort) {
      toast('These 20 minutes are your own power. The road sets the resistance.', 'info', 1600);
    } else if (key === 'e' && s?.config.mode === 'train' && s.state !== 'finished') {
      s.erg = !s.erg;
      if (!s.erg) this.devices.setErgWatts(null);
      toast(s.erg ? 'ERG on. The trainer holds the target.' : 'Slope mode. The road sets the resistance.', 'info', 1600);
    } else if ((key === '[' || key === ']') && s) {
      const d = Math.max(0, Math.min(100, s.config.profile.difficulty + (key === ']' ? 10 : -10)));
      s.config.profile.difficulty = d;
      this.profile.difficulty = d;
      toast(`Trainer difficulty ${d}%`, 'info', 1500);
      void this.saveProfile();
    }
  }
}

function scrollingAncestor(node: Element, stop: Element): HTMLElement | null {
  let parent = node.parentElement;
  while (parent && parent !== stop) {
    const overflow = getComputedStyle(parent).overflowY;
    if (overflow === 'auto' || overflow === 'scroll') return parent;
    parent = parent.parentElement;
  }
  return null;
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return s[(v - 20) % 10] || s[v] || s[0];
}
