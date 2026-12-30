import { ROAD_GROUP_M } from '../ai/road';
import type { Racer, RideSim } from '../ai/peloton';
import type { DeviceManager } from '../ble/devices';
import type { RideSession } from '../game/session';
import { climbsFor, lapOrigin } from '../routes/route';
import type { RideCamera, RideMap } from '../storage/types';
import { ftpFromTwentyMinutes } from '../training/ftp';
import { barsHtml } from '../training/workout';
import { formatDuration } from '../util/math';
import { ATMOSPHERES, type TimeOfDay } from '../world/atmosphere';
import { CAMERA_LABEL } from '../world/world';
import { $, esc, gradeColor } from './dom';
import { Minimap, type MapMode } from './minimap';
import { ProfileChart, type ChartMarker } from './profileChart';
import { deltaText, type ClimbSplits } from './climbPace';
import { climbAhead, climbProgress, rideBar, type BarClimb } from './rideBar';

const ICON = {
  power: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z" fill="currentColor"/></svg>',
  cadence: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 12 17 8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.3C1 8.3 3.2 4.5 7 4.5c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.8 0 6 3.8 4.6 7.2C19.5 16.4 12 21 12 21z" fill="currentColor"/></svg>',
  speed: '<svg viewBox="0 0 24 24"><path d="M4 17a8 8 0 1 1 16 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="m12 17 4.5-5.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
};

const MAP_NAME: Record<RideMap, string> = {
  ahead: 'Nearby road',
  wide: 'Wider road',
  loop: 'Full loop',
};

/**
 * Whether the Brake light is on. The app reports the rider's own brake every frame and the HUD reports the
 * bike's corner braking at 10 Hz. Each keeps its own say, so a frame with no brake held does not switch off
 * a light the bend has on (it did, and the light blinked).
 */
export class BrakeLight {
  held = false;
  corner = false;
  get lit(): boolean {
    return this.held || this.corner;
  }
}

export class Hud {
  readonly root: HTMLElement;
  private chart: ProfileChart;
  private map: Minimap;
  private lastStandings = 0;
  /** Rows of the live list that fit, and the window size they were counted for (`nearbyRows`). */
  private nearby = STANDINGS_LEAST;
  private nearbyFor = '';
  /** The rider's saved best on a climb, set by the app. */
  bestTime: (climbId: string) => number | undefined = () => undefined;
  /** The rider's own brake and the bike's corner braking: the Brake light shows either (`showBrake`). */
  private brake = new BrakeLight();
  private brakeShown = false;
  /** The real splits of the best ride on a climb, once read from its samples. */
  bestSplits: (climbId: string) => ClimbSplits | null = () => null;
  /** How the best is assumed to have been spread over the climb shown now. */
  private tools: { camera: () => void; time: () => void; map: () => void; reverse: () => void; brake: (held: boolean) => void; lookBack: (held: boolean) => void } | null = null;
  private onOrder: ((kind: 'pace' | 'wait' | 'wkg', value?: number) => void) | null = null;

  constructor(host: HTMLElement) {
    this.root = document.createElement('div');
    this.root.id = 'hud';
    this.root.innerHTML = `
      <div class="hud-left">
        <div class="hud-metrics glass">
          <div class="metric big"><span class="ico">${ICON.power}</span><div><b id="h-power">0</b><small>W</small><div class="sub" id="h-wkg">0.0 W/kg</div></div></div>
          <div class="metric"><span class="ico">${ICON.cadence}</span><b id="h-cad">0</b><small>rpm</small></div>
          <div class="metric"><span class="ico heart">${ICON.heart}</span><b id="h-hr">--</b><small>bpm</small></div>
          <div class="metric"><span class="ico">${ICON.speed}</span><b id="h-speed">0.0</b><small>km/h</small></div>
          <div class="hud-flags"><div class="hud-draft" id="h-draft">DRAFT</div><div class="hud-brake" id="h-brake">BRAKE</div></div>
        </div>
        <div class="hud-map glass"><canvas id="h-map"></canvas></div>
      </div>
      <div class="hud-climb glass" id="h-climb" hidden>
        <div class="climb-head">
          <div><h4 id="h-climb-name"></h4><p id="h-climb-starts"></p></div>
          <span class="climb-grade" id="h-climb-grade"></span>
        </div>
        <div class="climb-nums">
          <div><small>To summit</small><b><span id="h-climb-km"></span><i>km</i></b></div>
          <div><small>To climb</small><b><span id="h-climb-m"></span><i>m</i></b></div>
          <div><small>Climb power</small><b><span id="h-climb-w"></span><i>W</i></b></div>
        </div>
        <div class="climb-nums climb-times">
          <div><small>Climb time</small><b id="h-climb-time"></b></div>
          <div><small>Vs best</small><b id="h-climb-delta"></b></div>
          <div><small>Your best</small><b id="h-climb-best"></b></div>
        </div>
        <div class="climb-track"><div class="fill" id="h-climb-fill"></div><div class="mark" id="h-climb-mark"></div></div>
        <div class="climb-ends"><span>Start</span><span id="h-climb-top"></span></div>
      </div>
      <div class="hud-top glass" id="h-top">
        <div class="hud-top-title" id="h-title"></div>
        <div class="hud-progress"><div class="bar" id="h-bar"></div><div class="marker" id="h-marker"></div></div>
        <div class="hud-top-sub"><span id="h-left"></span><span class="grade" id="h-grade">0.0%</span></div>
        <div class="hud-tt-start" id="h-tt-start" hidden><span>Your start</span><b id="h-tt-start-time"></b></div>
      </div>
      <div class="hud-ride glass">
        <div><small>Time</small><b id="h-time">0:00</b></div>
        <div><small>Distance</small><b id="h-dist">0.00 km</b></div>
        <div><small>Elevation</small><b id="h-alt">0 m</b></div>
        <div><small>Avg power</small><b id="h-avg">0 W</b></div>
        <div><small>Avg speed</small><b id="h-avgs">0.0 km/h</b></div>
      </div>
      <div class="hud-side glass" id="h-side-wrap">
        <div id="h-side"></div>
        <div id="h-orders" class="hidden">
          <button type="button" data-order="pace"><span>Teammates to the front</span></button>
          <label class="order-wkg">Their effort <b id="h-order-wkg">3.5</b> W/kg
            <input id="h-order-slider" type="range" min="1" max="6.5" step="0.1" value="3.5" />
          </label>
          <button type="button" data-order="wait"><span>Riders in the breakaway wait</span></button>
        </div>
      </div>
      <div class="hud-tools glass">
        <button type="button" data-tool="camera"><kbd>C</kbd><span id="h-tool-camera">Chase camera</span></button>
        <button type="button" data-tool="time"><kbd>T</kbd><span id="h-tool-time">Golden hour</span></button>
        <button type="button" data-tool="map"><kbd>M</kbd><span id="h-tool-map">Nearby road</span></button>
        <button type="button" data-tool="reverse" class="is-dim"><kbd>R</kbd><span id="h-tool-reverse">Turn around</span></button>
        <button type="button" data-tool="lookback"><kbd>L</kbd><span id="h-tool-lookback">Look back</span></button>
        <button type="button" data-tool="brake"><kbd>B</kbd><span id="h-tool-brake">Brake</span></button>
      </div>
      <div class="hud-bottom glass">
        <div class="hud-elev"><span id="h-elev-a"></span><span id="h-elev-b"></span></div>
        <div class="hud-profile">
          <div class="hud-gaps" id="h-gaps"></div>
          <canvas id="h-profile"></canvas>
        </div>
      </div>
      <div class="hud-hint" id="h-hint"></div>
      <div class="hud-credit" id="h-credit" hidden>&copy; OpenStreetMap contributors</div>
      <div class="hud-countdown" id="h-countdown"></div>
      <div class="hud-status" id="h-status"></div>
    `;
    host.appendChild(this.root);
    this.chart = new ProfileChart($('#h-profile', this.root) as HTMLCanvasElement);
    this.map = new Minimap($('#h-map', this.root) as HTMLCanvasElement);
    this.root.querySelector('.hud-tools')?.addEventListener('click', (event) => {
      const tool = (event.target as HTMLElement).closest('button')?.dataset.tool;
      if (tool === 'camera') this.tools?.camera();
      else if (tool === 'time') this.tools?.time();
      else if (tool === 'map') this.tools?.map();
      else if (tool === 'reverse') this.tools?.reverse();
    });
    // Brake and Look back are held for as long as the row is pressed.
    const holdRow = (tool: 'brake' | 'lookback', action: (held: boolean) => void) => {
      const row = this.root.querySelector<HTMLButtonElement>(`[data-tool="${tool}"]`);
      let holding = false;
      const hold = (held: boolean) => {
        if (holding === held) return;
        holding = held;
        action(held);
      };
      row?.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        hold(true);
      });
      const release = () => hold(false);
      window.addEventListener('pointerup', release);
      window.addEventListener('pointercancel', release);
    };
    holdRow('brake', (held) => this.tools?.brake(held));
    holdRow('lookback', (held) => this.tools?.lookBack(held));
    this.root.querySelector('#h-orders')?.addEventListener('click', (event) => {
      const kind = (event.target as HTMLElement).closest('button')?.dataset.order;
      if (kind === 'pace' || kind === 'wait') this.onOrder?.(kind);
    });
    this.root.querySelector<HTMLInputElement>('#h-order-slider')?.addEventListener('input', (event) => {
      const value = Number((event.target as HTMLInputElement).value);
      $('#h-order-wkg', this.root).textContent = value.toFixed(1);
      this.onOrder?.('wkg', value);
    });
  }

  bindOrders(handler: (kind: 'pace' | 'wait' | 'wkg', value?: number) => void): void {
    this.onOrder = handler;
  }

  /** Team orders sit under the live standings. Hidden outside a career road stage. */
  setOrders(show: boolean, pace: boolean, wkg: number, wait: boolean): void {
    const box = $('#h-orders', this.root);
    box.classList.toggle('hidden', !show);
    box.querySelector('[data-order="pace"]')?.classList.toggle('on', pace);
    box.querySelector('[data-order="wait"]')?.classList.toggle('on', wait);
    $('#h-order-wkg', this.root).textContent = wkg.toFixed(1);
    const slider = this.root.querySelector<HTMLInputElement>('#h-order-slider');
    if (slider && document.activeElement !== slider && slider.value !== wkg.toFixed(1)) slider.value = wkg.toFixed(1);
  }

  /** Clicks on the camera, time and map rows. Brake and Look back are held for as long as the row is pressed. */
  bindTools(tools: { camera: () => void; time: () => void; map: () => void; reverse: () => void; brake: (held: boolean) => void; lookBack: (held: boolean) => void }): void {
    this.tools = tools;
  }

  setMap(mode: MapMode): void {
    this.map.setMode(mode);
  }

  mapMode(): RideMap {
    return this.map.current();
  }

  /** Names on the shortcut rows under the ride stats. */
  setTools(camera: RideCamera, time: TimeOfDay, map: RideMap): void {
    this.text('#h-tool-camera', CAMERA_LABEL[camera]);
    this.text('#h-tool-time', ATMOSPHERES[time].label);
    this.text('#h-tool-map', MAP_NAME[map]);
  }

  /**
   * The rider's own brake (B key or the Brake row), set by the app every frame. The light shows it or the
   * bike's corner braking: the two are kept apart so a frame that says "no brake held" does not switch
   * off the light for a bend, which is what made it blink.
   */
  setBrake(on: boolean): void {
    this.brake.held = on;
    this.showBrake();
  }

  /** Lights the Brake badge and the Brake row while the rider brakes or the bike slows itself for a bend. */
  private showBrake(): void {
    const on = this.brake.lit;
    if (on === this.brakeShown) return;
    this.brakeShown = on;
    this.node('#h-brake').classList.toggle('on', on);
    this.root.querySelector('[data-tool="brake"]')?.classList.toggle('is-on', on);
  }

  /** Highlights the Look back row while the view is turned. */
  setLookBack(on: boolean): void {
    this.root.querySelector('[data-tool="lookback"]')?.classList.toggle('is-on', on);
  }

  /** R is hidden in a race, and faded until the bike is stopped. */
  setReverse(show: boolean, ready: boolean): void {
    const btn = this.root.querySelector<HTMLButtonElement>('[data-tool="reverse"]');
    if (!btn) return;
    btn.hidden = !show;
    btn.classList.toggle('is-dim', !ready);
  }

  show(v: boolean): void {
    this.root.classList.toggle('hidden', !v);
  }

  toggle(): void {
    this.root.classList.toggle('collapsed');
  }

  /** Switch the minimap: nearby road, wider road, then the whole loop. */
  toggleMap(): string {
    return this.map.toggle();
  }

  update(session: RideSession, devices: DeviceManager, now: number): void {
    const p = session.player;
    const route = session.route;
    const weight = session.config.profile.weightKg;
    const pw = Math.round(session.power3s);
    // Roads built from map data credit it on screen (ODbL; the full list is under Credits).
    this.hide('#h-credit', !route.def.track);
    this.text('#h-power', String(pw));
    const trainCue = session.config.mode === 'train' ? session.workoutCue(session.config.profile.ftp) : null;
    if (trainCue) {
      const tol = Math.max(12, trainCue.watts * 0.06);
      this.style('#h-power', 'color', Math.abs(pw - trainCue.watts) <= tol ? '#b6ffd0' : pw < trainCue.watts ? '#ffd0a8' : '#ffb4ae');
      this.text('#h-wkg', `target ${trainCue.watts} W`);
    } else {
      this.style('#h-power', 'color', '');
      this.text('#h-wkg', `${(pw / weight).toFixed(1)} W/kg`);
    }
    this.text('#h-cad', String(Math.round(devices.currentCadence())));
    const hr = devices.currentHeartRate();
    this.text('#h-hr', hr > 0 ? String(hr) : '--');
    this.text('#h-speed', (p.v * 3.6).toFixed(1));
    // Lit for the rider's own brake and while the bike slows itself for a bend (corner braking).
    this.brake.corner = session.sim.playerCornering;
    this.showBrake();
    this.node('#h-draft').classList.toggle('on', p.draft > 0.08);

    this.map.draw(session);

    const grade = session.feltGrade(0);
    const gradeFill = gradeColor(grade);
    const gradeInk = gradeFill === '#f39237' ? '#fff' : '#111';
    this.text('#h-grade', `${(grade * 100).toFixed(1)}%`);
    this.style('#h-grade', 'background', gradeFill);
    this.style('#h-grade', 'color', gradeInk);
    this.text('#h-climb-grade', `${(grade * 100).toFixed(1)}%`);
    this.style('#h-climb-grade', 'background', gradeFill);
    this.style('#h-climb-grade', 'color', gradeInk);
    this.updateClimb(session);

    // Top bar: current climb or lap info. A race always runs forward.
    const s = route.wrap(p.s);
    if (session.config.mode === 'train') {
      const cue = trainCue;
      const dur = session.config.workout?.durationSec ?? 1;
      const frac = Math.max(0, Math.min(1, session.rideTime / dur));
      this.text('#h-title', cue ? `${cue.zone} · ${cue.watts} W` : session.config.workout?.workoutName ?? 'Workout');
      this.style('#h-bar', 'width', `${frac * 100}%`);
      this.style('#h-marker', 'left', `${frac * 100}%`);
      this.text('#h-left', cue ? `${formatDuration(cue.leftSec)} in this block · ${formatDuration(cue.workoutLeftSec)} left` : '');
    } else if (session.config.mode === 'race') {
      const climb = session.config.climb!;
      const cs = p.s;
      const rideDir: 1 | -1 = climb.end >= climb.start ? 1 : -1;
      const along = (cs - climb.start) * rideDir;
      const frac = Math.max(0, Math.min(1, along / climb.length));
      const left = Math.max(0, climb.length - along);
      const title = session.config.career?.title ?? climb.name;
      this.text('#h-title', along < 0 ? `${title} starts in ${Math.round(-along)} m` : title);
      this.style('#h-bar', 'width', `${frac * 100}%`);
      this.style('#h-marker', 'left', `${frac * 100}%`);
      const still = climbProgress(climb, cs, (from, metres, dir) => route.ascentOver(from, metres, dir)).mToClimb;
      this.text('#h-left', session.config.career
        ? careerCountdown(session, cs)
        : `${(left / 1000).toFixed(1)} km to summit · ${still} m to climb`);
    } else {
      const bar = rideBar({
        s: p.s,
        length: route.length,
        direction: p.direction,
        name: route.def.name,
        lap: session.lap,
        climbs: climbsFor(route, p.direction),
        ascentOver: (from, metres, dir) => route.ascentOver(from, metres, dir),
        origin: lapOrigin(route, p.direction),
      });
      this.text('#h-title', bar.title);
      this.style('#h-bar', 'width', `${bar.frac * 100}%`);
      this.style('#h-marker', 'left', `${bar.frac * 100}%`);
      this.text('#h-left', bar.detail);
    }

    this.text('#h-time', formatDuration(session.config.mode === 'race' ? session.raceClock : session.rideTime));
    this.text('#h-dist', `${(session.distance / 1000).toFixed(2)} km`);
    this.text('#h-alt', `+${Math.round(session.climbedM)} m`);
    this.text('#h-avg', `${Math.round(session.avgPower)} W`);
    this.text('#h-avgs', `${session.avgSpeedKmh.toFixed(1)} km/h`);

    // Profile
    const markers: ChartMarker[] = [];
    if (session.config.mode === 'race') {
      const c = session.config.climb!;
      const rideDir: 1 | -1 = c.end >= c.start ? 1 : -1;
      for (const r of session.sim.racers) {
        if (r.isPlayer || (session.config.career?.road.timeTrial && session.sim.time < r.ttStart)) continue;
        const past = (r.s - c.end) * rideDir > 0;
        markers.push({ s: past ? c.end : r.s, color: 'rgba(255,255,255,0.75)', size: 2 });
      }
      for (const feature of session.config.career?.road.features ?? []) {
        markers.push({
          s: feature.s,
          color: feature.kind === 'sprint' ? '#3ddc84' : '#ff4d4d',
          size: 4,
          label: feature.kind === 'sprint' ? 'S' : 'M',
        });
      }
      markers.push({ s: p.s, color: '#ff7f2a', size: 5 });
      const lo = Math.min(c.start, c.end);
      const hi = Math.max(c.start, c.end);
      const backward = c.end < c.start;
      this.chart.draw(route, lo - (backward ? 100 : 150), hi + (backward ? 150 : 100), markers, { reverse: backward });
      this.html('#h-gaps', session.config.career && !session.config.career.road.timeTrial ? groupGaps(session) : '');
      // Top label: the higher of start and finish; bottom label: the lower.
      const high = Math.max(c.startElevation, c.summitElevation);
      const low = Math.min(c.startElevation, c.summitElevation);
      this.text('#h-elev-a', `${Math.round(high)} m`);
      this.text('#h-elev-b', `${Math.round(low)} m`);
    } else {
      markers.push({ s, color: '#ff7f2a', size: 5 });
      // The lap from where it is ridden from (`lapOrigin`): backwards that can be below a climb, not the line.
      const origin = lapOrigin(route, p.direction);
      if (p.direction < 0) this.chart.draw(route, origin - route.length, origin, markers, { wrap: true, reverse: true });
      else this.chart.draw(route, origin, origin + route.length, markers, { wrap: true });
      this.text('#h-gaps', '');
      this.text('#h-elev-a', `Lap ${session.lap}`);
      this.text('#h-elev-b', `${(route.length / 1000).toFixed(1)} km`);
    }

    if (now - this.lastStandings > 400) {
      this.lastStandings = now;
      this.updateSide(session);
    }

    const trial = session.config.career?.road.timeTrial === true;
    const cue = trial ? ttStartCue(session.sim.started, session.sim.time, session.player.ttStart) : { big: null, wait: null };
    if (session.state === 'countdown') {
      this.style('#h-countdown', 'display', 'flex');
      this.text('#h-countdown', String(Math.ceil(session.countdown)));
    } else if (cue.big) {
      this.style('#h-countdown', 'display', 'flex');
      this.text('#h-countdown', cue.big);
    } else if (!trial && session.sim.started && session.sim.time < 1.5 && session.config.mode === 'race') {
      this.style('#h-countdown', 'display', 'flex');
      this.text('#h-countdown', 'GO!');
    } else {
      this.style('#h-countdown', 'display', 'none');
    }
    const waiting = cue.wait != null;
    if (this.written.get('#h-tt-start|hidden') !== String(waiting)) {
      this.written.set('#h-tt-start|hidden', String(waiting));
      this.node('#h-tt-start').hidden = !waiting;
    }
    this.text('#h-tt-start-time', cue.wait ?? '');

    if (session.config.career && this.mapMode() === 'loop') this.text('#h-tool-map', 'This stage');
    this.html('#h-hint', session.inOpenEffort
      ? `Your power for 20 minutes. ${devices.isVirtual ? '<kbd>&uarr;</kbd>/<kbd>&darr;</kbd> change watts. ' : ''}The road sets the resistance.`
      : session.config.mode === 'train' && session.erg
      ? `ERG <b>${trainCue?.watts ?? 0} W</b> &nbsp;<kbd>&uarr;</kbd>/<kbd>&darr;</kbd> nudge the target &nbsp;<kbd>E</kbd> slope`
      : devices.isVirtual
        ? `Virtual trainer: <b>${devices.virtualPower} W</b> &nbsp;<kbd>&uarr;</kbd>/<kbd>&darr;</kbd> change power`
        : '');
    const st = devices.status;
    const status =
      st.trainer === 'reconnecting'
        ? 'Trainer connection lost, reconnecting...'
        : st.trainer === 'disconnected'
          ? 'No trainer connected. Press Esc and connect your trainer.'
          : '';
    this.text('#h-status', status);
    this.style('#h-status', 'display', status ? 'block' : 'none');
  }

  // Ten updates a second wrote some twenty values each time, most of them unchanged.
  // Each write dirties layout; only real changes reach the DOM now.
  private els = new Map<string, HTMLElement>();
  private written = new Map<string, string>();

  private node(sel: string): HTMLElement {
    let el = this.els.get(sel);
    if (!el) this.els.set(sel, (el = $(sel, this.root)));
    return el;
  }

  /**
   * A long climb name is set smaller on its one line; one too long even for that takes two small
   * lines, which fit the same head. The panel is the same height for every climb.
   */
  private fitClimbName(name: string): void {
    const key = `${name}|${window.innerWidth}x${window.innerHeight}`;
    if (this.written.get('climb-name|fit') === key) return;
    const el = this.node('#h-climb-name');
    // Not laid out yet: try again on the next update.
    if (!el.clientWidth) return;
    this.written.set('climb-name|fit', key);
    el.style.fontSize = '';
    el.classList.remove('two-lines');
    if (el.scrollWidth <= el.clientWidth) return;
    const size = parseFloat(getComputedStyle(el).fontSize);
    const fit = Math.floor(((size * el.clientWidth) / el.scrollWidth) * 10) / 10;
    if (fit >= 17) el.style.fontSize = `${fit}px`;
    else el.classList.add('two-lines');
  }

  private text(sel: string, value: string): void {
    const key = `${sel}|text`;
    if (this.written.get(key) === value) return;
    this.written.set(key, value);
    this.node(sel).textContent = value;
  }

  private html(sel: string, value: string): void {
    const key = `${sel}|html`;
    if (this.written.get(key) === value) return;
    this.written.set(key, value);
    this.node(sel).innerHTML = value;
  }

  private hide(sel: string, hidden: boolean): void {
    const key = `${sel}|hidden`;
    if (this.written.get(key) === String(hidden)) return;
    this.written.set(key, String(hidden));
    this.node(sel).hidden = hidden;
  }

  private style(sel: string, prop: 'color' | 'background' | 'width' | 'left' | 'display', value: string): void {
    const key = `${sel}|${prop}`;
    if (this.written.get(key) === value) return;
    this.written.set(key, value);
    this.node(sel).style[prop] = value;
  }

  /** Coach styling on the side panel, written only when it changes. */
  private sideCoach(on: boolean): void {
    if (this.written.get('#h-side-wrap|coach') === String(on)) return;
    this.written.set('#h-side-wrap|coach', String(on));
    this.node('#h-side-wrap').classList.toggle('coach', on);
  }

  // Perf: runs every 400 ms. The panel's HTML goes through html(), which writes only when the string
  // changed, so an unchanged board does not rebuild its DOM and dirty layout.
  /**
   * The big climb banner. A hill climb shows its own climb from start to finish; other rides
   * show a named climb from 500 m before its foot: riding forward the road's climbs, turned
   * around their reverse sides. It stands in for the top bar, except in a career stage, where
   * that bar carries the stage. A workout has no banner: the coach panel fills the right side.
   */
  private updateClimb(session: RideSession): void {
    const { mode, career } = session.config;
    const hillClimb = mode === 'race' && !career;
    const { route } = session;
    const s = route.wrap(session.player.s);
    const climb = hillClimb
      ? session.config.climb!
      : mode !== 'train' ? climbAhead(climbsFor(route, session.player.direction), s, route.length) : null;
    this.hide('#h-climb', !climb);
    this.hide('#h-top', climb != null && !career);
    if (!climb) return;
    const at = hillClimb
      ? climbProgress(climb, session.player.s, (from, metres, dir) => route.ascentOver(from, metres, dir))
      : climbProgress(climb, s, (from, metres, dir) => route.ascentOver(from, metres, dir), route.length);
    const watts = session.climbPowerOn(climb.id);
    this.text('#h-climb-name', climb.name);
    this.fitClimbName(climb.name);
    this.text('#h-climb-starts', at.startsIn > 0 ? `Starts in ${at.startsIn} m` : '');
    this.text('#h-climb-km', at.kmToSummit.toFixed(1));
    this.text('#h-climb-m', String(at.mToClimb));
    this.text('#h-climb-w', watts == null ? '--' : String(Math.round(watts)));
    const pct = `${(at.frac * 100).toFixed(1)}%`;
    this.style('#h-climb-fill', 'width', pct);
    this.style('#h-climb-mark', 'left', pct);
    this.text('#h-climb-top', `Summit ${Math.round(climb.summitElevation)} m`);
    this.updateClimbTime(session, climb, Math.max(0, climb.length - at.kmToSummit * 1000));
  }

  /** The banner's clock, best and gap to the best. `along` is metres ridden up the climb. */
  private updateClimbTime(session: RideSession, climb: BarClimb & { id: string }, along: number): void {
    const elapsed = session.climbElapsed(climb.id);
    const best = this.bestTime(climb.id);
    this.text('#h-climb-time', elapsed == null ? '--' : formatDuration(elapsed));
    this.text('#h-climb-best', best == null ? '--' : formatDuration(best));
    // The gap is to where you were in your best ride at this metre, read from its samples.
    const splits = best != null ? this.bestSplits(climb.id) : null;
    const delta = elapsed != null && splits ? elapsed - splits(along) : null;
    this.text('#h-climb-delta', delta == null ? '--' : deltaText(delta));
    this.style('#h-climb-delta', 'color', delta == null || Math.round(Math.abs(delta)) === 0 ? '' : delta < 0 ? 'var(--ok)' : 'var(--danger)');
  }

  /**
   * How many riders around you the live list has room for: down to the climb banner, or as far as
   * the panel may reach. Perf: the layout is read once per window size, not on every update.
   */
  private nearbyRows(): number {
    const key = `${window.innerWidth}x${window.innerHeight}|${this.node('#h-climb').hidden}`;
    if (this.nearbyFor === key) return this.nearby;
    const panel = this.node('#h-side-wrap');
    const row = panel.querySelector<HTMLElement>('.row');
    // Nothing to measure before the first list is drawn: start short, the next update fills it.
    if (!row || !row.offsetHeight) return STANDINGS_LEAST;
    const box = panel.getBoundingClientRect();
    const style = getComputedStyle(panel);
    const banner = this.node('#h-climb').getBoundingClientRect();
    const reach = parseFloat(style.maxHeight) || window.innerHeight;
    const space = banner.height ? Math.min(reach, banner.top - box.top - 10) : reach;
    const head = row.getBoundingClientRect().top - box.top + panel.scrollTop + parseFloat(style.paddingBottom);
    this.nearby = standingsRoom(space, head, row.offsetHeight, panel.querySelector<HTMLElement>('.skip')?.offsetHeight ?? 15);
    this.nearbyFor = key;
    return this.nearby;
  }

  private updateSide(session: RideSession) {
    if (session.config.mode === 'train') {
      this.sideCoach(true);
      const workout = session.config.workout;
      const cue = session.workoutCue(session.config.profile.ftp);
      const compliance = session.compliance;
      if (!workout || !cue) {
        this.html('#h-side', '');
        return;
      }
      if (workout.ftpProtocol === 'twenty' && (session.inOpenEffort || session.ftpEstimate != null)) {
        const done = session.ftpEstimate != null;
        const average = session.twentyAverage;
        const shown = done ? session.ftpEstimate : average == null ? null : Math.round(average);
        const liveFtp = !done && average != null ? ftpFromTwentyMinutes(average) : null;
        this.html('#h-side', `
          <div class="side-title">${esc(workout.planName)}</div>
          <div class="coach-target"><b>${shown == null ? '—' : shown}</b><span>${done ? 'W · FTP' : 'W · 20-min average'}</span></div>
          <p class="coach-text">${done ? `Test done. 20-minute average was ${session.ftpAverage ?? shown} W. Spin easy. This becomes your FTP when the ride is saved.` : 'As hard as you can hold, right to the end. Keep it even.'}</p>
          ${done ? '' : `<div class="kv"><span>FTP at this pace</span><b>${liveFtp == null ? '—' : `${liveFtp} W`}</b></div>`}
          <div class="kv"><span>This block</span><b>${formatDuration(cue.leftSec)}</b></div>
          <div class="kv"><span>Workout left</span><b>${formatDuration(cue.workoutLeftSec)}</b></div>
          <p class="coach-next">${done ? 'Cool down, then save the ride.' : 'FTP is 95% of this average.'}</p>
          ${barsHtml(workout.steps, session.rideTime, 42)}
        `);
        return;
      }
      this.html('#h-side', `
        <div class="side-title">${esc(workout.planName)}</div>
        <div class="coach-target"><b>${cue.watts}</b><span>W · ${esc(cue.zone)}</span></div>
        <p class="coach-text">${esc(cue.text)}</p>
        <div class="kv"><span>Cadence</span><b>${esc(cue.cadence)}</b></div>
        <div class="kv"><span>This block</span><b>${formatDuration(cue.leftSec)}</b></div>
        <div class="kv"><span>Workout left</span><b>${formatDuration(cue.workoutLeftSec)}</b></div>
        <div class="kv"><span>Block</span><b>${cue.index + 1} / ${cue.count}</b></div>
        <div class="kv"><span>${session.erg ? 'ERG' : 'Slope'}</span><b>${session.erg ? `${Math.round(session.ergBias * 100)}%` : 'Road'}</b></div>
        ${compliance == null ? '' : `<div class="kv"><span>On target</span><b>${Math.round(compliance * 100)}%</b></div>`}
        <p class="coach-next">Next: ${esc(cue.next)}</p>
        ${barsHtml(workout.steps, session.rideTime, 42)}
      `);
      return;
    }
    this.sideCoach(false);
    if (session.config.mode !== 'race') {
      const efforts = session.newEfforts.slice(-3).reverse();
      this.html('#h-side', `
        <div class="side-title">Ride</div>
        <div class="kv"><span>Lap</span><b>${session.lap}</b></div>
        <div class="kv"><span>Lap progress</span><b>${((session.route.wrap(session.playerS) / session.route.length) * 100).toFixed(0)}%</b></div>
        <div class="kv"><span>Energy</span><b>${Math.round(session.energyJ / 1000)} kJ</b></div>
        <div class="kv"><span>Difficulty</span><b>${session.config.profile.difficulty}%</b></div>
        ${efforts.length ? `<div class="side-title small">Climbs completed</div>${efforts.map((e) => `<div class="kv"><span>${esc(e.climbName)}</span><b>${formatDuration(e.timeSec)}</b></div>`).join('')}` : ''}
      `);
      return;
    }
    const st = session.sim.standings();
    const me = st.indexOf(session.player);
    const trial = session.config.career?.road.timeTrial === true;
    const leaders = session.config.career?.leaders;
    const points = leaders
      ? `<div class="kv"><span>Time</span><b>${esc(leaders.time || '—')}</b></div><div class="kv"><span>Sprint</span><b>${esc(leaders.sprint || '—')}</b></div><div class="kv"><span>Mountains</span><b>${esc(leaders.mountains || '—')}</b></div>`
      : '';
    const rideDir: 1 | -1 = session.player.direction < 0 ? -1 : 1;
    const mates = session.config.career
      ? session.sim.racers.filter((r) => r.road?.teammate && !r.isPlayer).sort((a, b) => (b.s - a.s) * rideDir)
      : [];
    const energy = mates.length
      ? `<div class="side-title small">Team stamina</div>${mates.map((r) => {
        const left = Math.round((r.energy ?? 1) * 100);
        const tone = left < 30 ? 'low' : left < 55 ? 'mid' : 'ok';
        return `<div class="energy-row"><span>${esc(r.name)}</span><span class="energy-bar ${tone}" title="${left}%"><i style="width:${left}%"></i></span></div>`;
      }).join('')}`
      : '';
    const board = session.config.career ? '' : standingsBoard(session.sim, st, me, this.nearbyRows());
    const prime = primeBoard(session);
    const still = trial ? session.sim.racers.filter((r) => r.finishTime == null).length : 0;
    const waiting = trial && session.sim.time < session.player.ttStart;
    const title = trial
      ? waiting
        ? `Your start in ${formatDuration(Math.ceil(session.player.ttStart - session.sim.time))}`
        : session.player.finishTime != null
          ? `Your time ${formatDuration(session.player.finishTime)} · ${still} still riding`
          : 'Time trial'
      : `Position <b>${me + 1}</b> / ${st.length}`;
    this.html('#h-side', `
      <div class="side-title">${title}</div>
      ${board}
      ${points}
      ${energy}
      ${prime}
    `);
  }
}

/** Big centre count for the last 10 seconds, and the smaller clock from the first rider until you. */
export function ttStartCue(started: boolean, time: number, ttStart: number): { big: string | null; wait: string | null } {
  if (!started) return { big: null, wait: null };
  if (ttStart <= 0) return { big: time < 1.5 ? 'GO!' : null, wait: null };
  const until = ttStart - time;
  if (until > 0) {
    const left = Math.ceil(until);
    return { big: left <= 10 ? String(left) : null, wait: formatDuration(left) };
  }
  if (time < ttStart + 1.5) return { big: 'GO!', wait: null };
  return { big: null, wait: null };
}

function careerCountdown(session: RideSession, s: number): string {
  const plan = session.config.career?.road;
  if (!plan) return '';
  const dir: 1 | -1 = plan.dir === -1 ? -1 : 1;
  const remain = (mark: number) => (mark - s) * dir;
  const ahead = plan.features.filter((feature) => remain(feature.s) > 8).sort((a, b) => remain(a.s) - remain(b.s));
  const sprint = ahead.find((feature) => feature.kind === 'sprint');
  const climb = ahead.find((feature) => feature.kind === 'kom');
  const parts: string[] = [];
  if (sprint) parts.push(`Sprint ${(remain(sprint.s) / 1000).toFixed(1)} km`);
  if (climb) parts.push(`${climb.name} ${(remain(climb.s) / 1000).toFixed(1)} km`);
  parts.push(`Finish ${(Math.max(0, remain(plan.finishS)) / 1000).toFixed(1)} km`);
  return parts.join(' · ');
}

function primeBoard(session: RideSession): string {
  const plan = session.config.career?.road;
  if (!plan) return '';
  const time = session.sim.time;
  const live = plan.features.filter((feature) => feature.scored.length > 0 && (feature.doneAt == null || time - feature.doneAt < 9));
  const feature = live.find((item) => item.doneAt == null) ?? live[live.length - 1];
  if (!feature) return '';
  const age = feature.doneAt == null ? 0 : time - feature.doneAt;
  const opacity = age < 5 ? 1 : Math.max(0, 1 - (age - 5) / 4);
  const title = feature.kind === 'sprint' ? 'Sprint' : 'Mountains';
  const rows = feature.scored.map((row, index) => `<div class="prime-row"><span>${index + 1}</span><b>${esc(row.name)}</b><span>${row.pts}</span></div>`).join('');
  return `<div class="prime-board" style="opacity:${opacity.toFixed(2)}"><div class="side-title small">${title} · ${esc(feature.name)}</div>${rows}</div>`;
}

const JERSEY_PIP: Record<string, { color: string; title: string }> = {
  Y: { color: '#ffe100', title: 'Yellow jersey' },
  P: { color: '#f4a3c7', title: 'Pink jersey' },
  R: { color: '#e10600', title: 'Red jersey' },
  S: { color: '#128a3e', title: 'Points jersey' },
  M: { color: '#d0121a', title: 'Mountains jersey' },
  W: { color: '#f4f4f4', title: 'Youth jersey' },
  C: { color: 'linear-gradient(#35a03f 20%, #f3cf2b 20% 40%, #232427 40% 60%, #d8232a 60% 80%, #2a72c8 80%)', title: 'World champion' },
  E: { color: '#1d57b3', title: 'European champion' },
};

function jerseyPips(badges: string[]): string {
  if (!badges.length) return '';
  return `<span class="gap-pips">${badges.map((badge) => {
    const pip = JERSEY_PIP[badge] ?? { color: '#fff', title: 'Leader jersey' };
    return `<i class="gap-pip" style="background:${pip.color}" title="${esc(pip.title)}"></i>`;
  }).join('')}</span>`;
}

/** Riders kept in the live classification besides the pinned leader and last place. */
const STANDINGS_NEARBY = 11;
/** On the smallest windows: you and the riders either side. */
const STANDINGS_LEAST = 3;

/** Leader on the first row, last place on the last row, and the riders around you between them. */
function standingsBoard(sim: RideSim, st: Racer[], me: number, nearby: number): string {
  if (me < 0 || st.length === 0) return '';
  const leader = st[0];
  const ranks = standingRanks(st.length, me, nearby);
  let prev = -1;
  const rows: string[] = [];
  for (const rank of ranks) {
    if (prev >= 0 && rank > prev + 1) rows.push('<div class="skip">···</div>');
    rows.push(standingRow(st[rank], rank, liveGap(sim, leader, st[rank]), rank === st.length - 1));
    prev = rank;
  }
  return rows.join('');
}

/**
 * Riders around you that fit in `space` px of panel: `head` px go to the title and padding, and the
 * leader, the last rider and the two gaps in the list are always there.
 */
export function standingsRoom(space: number, head: number, row: number, skip: number): number {
  const rows = Math.floor((space - head - 2 * row - 2 * skip) / row);
  return Math.max(STANDINGS_LEAST, Math.min(STANDINGS_NEARBY, rows));
}

function standingRanks(count: number, me: number, nearby = STANDINGS_NEARBY): number[] {
  if (count <= nearby + 2) return Array.from({ length: count }, (_, i) => i);
  const last = count - 1;
  const half = Math.floor(nearby / 2);
  let from = Math.max(0, me - half);
  let to = Math.min(last, from + nearby - 1);
  from = Math.max(0, to - nearby + 1);
  const ranks = new Set<number>([0, last]);
  for (let i = from; i <= to; i++) ranks.add(i);
  return [...ranks].sort((a, b) => a - b);
}

function standingRow(rider: Racer, rank: number, gap: string, last: boolean): string {
  const classes = ['row'];
  if (rider.isPlayer) classes.push('me');
  else if (rank === 0 || last) classes.push('pin');
  const jersey = /^#[0-9a-fA-F]{3,8}$/.test(rider.colors.jersey) ? rider.colors.jersey : '#888';
  const country = rider.isPlayer ? '' : esc(rider.country);
  return `<div class="${classes.join(' ')}"><span class="pos">${rank + 1}</span><span class="dot" style="background:${jersey}"></span><span class="name">${esc(rider.name)}</span><span class="ctry">${country}</span><span class="gap">${gap}</span></div>`;
}

/** Time behind the first row, from split times. It does not follow anyone's speed at this moment. */
function liveGap(sim: RideSim, leader: Racer, rider: Racer): string {
  if (rider === leader) return '';
  const gap = sim.splitGap(leader, rider);
  if (gap === null || Math.abs(gap) < 0.5) return '<i>s.t.</i>';
  return `${gap < 0 ? '−' : '+'}${formatDuration(Math.abs(gap))}`;
}

/** Every group's time gap to the player. The player's own group is marked. Groups are split the way the AI splits them. */
function groupGaps(session: RideSession): string {
  const dir: 1 | -1 = session.player.direction < 0 ? -1 : 1;
  const riders = session.sim.racers.filter((r) => r.finishTime == null).sort((a, b) => (b.s - a.s) * dir);
  if (riders.length < 2) return '';
  const groups: { count: number; front: number; back: number; v: number; mine: boolean; badges: string[] }[] = [];
  for (const r of riders) {
    const badge = r.road?.badge ?? '';
    const group = groups[groups.length - 1];
    if (!group || (group.back - r.s) * dir > ROAD_GROUP_M) groups.push({ count: 1, front: r.s, back: r.s, v: Math.max(2, r.v), mine: r.isPlayer, badges: badge ? [badge] : [] });
    else {
      group.count += 1;
      group.back = r.s;
      group.v = Math.max(group.v, r.v);
      group.mine = group.mine || r.isPlayer;
      if (badge && !group.badges.includes(badge)) group.badges.push(badge);
    }
  }
  const player = session.player;
  const speed = Math.max(2, player.v);
  return groups.slice(0, 8).map((group) => {
    const pips = jerseyPips(group.badges);
    if (group.mine) return `<span class="gap-chip me"><b>${esc(session.player.name)}</b><small>${group.count}</small>${pips}</span>`;
    const ahead = (group.back - player.s) * dir > 0;
    const metres = ahead ? (group.back - player.s) * dir : (player.s - group.front) * dir;
    const sign = ahead ? '−' : '+';
    return `<span class="gap-chip"><b>${sign}${formatDuration(metres / speed)}</b><small>${group.count}</small>${pips}</span>`;
  }).join('');
}
