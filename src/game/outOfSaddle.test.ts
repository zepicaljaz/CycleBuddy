import { beforeAll, describe, expect, it } from 'vitest';
import { defaultStages, planFor, startersFor, DEFAULT_SLIDERS } from '../ai/raceMeasure';
import { RideSim, type Racer } from '../ai/peloton';
import { brainFor, surgesIn } from '../ai/raceBrain';
import { outOfSaddle, terrainWkg, type RoadPlan } from '../ai/road';
import type { DeviceManager } from '../ble/devices';
import { ensureCareerRoads, RACES, stageCourse } from '../career/calendar';
import { getRouteDef } from '../routes/definitions';
import { getRoute } from '../routes/route';
import type { Profile } from '../storage/types';
import { DEFAULT_COLORS } from '../world/riders';
import { OutOfSaddle, RISE_S } from './outOfSaddle';
import { RideSession } from './session';

/**
 * PRINT_STAND_RACE=0 npx vitest run --silent=false src/game/outOfSaddle.test.ts
 * also rides a whole Career stage (0 flat, 1 hilly, 2 medium, 3 mountain) and prints who stood up, when and for how long.
 */
const PRINT = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.PRINT_STAND_RACE;

const FTP = 250;
const rider = (over: Partial<Racer>) => ({ id: 1, isPlayer: false, mode: 'follow', s: 0, phase: 1, finishTime: null, ...over }) as Racer;

/** Rides the player alone at `watts` for `seconds` and returns how far up they are. */
function ride(standing: OutOfSaddle, seconds: number, watts: number, ftp = FTP): number {
  const player = [rider({ id: 0, isPlayer: true })];
  for (let i = 0; i < Math.round(seconds * 10); i++) {
    standing.effort(0.1, watts, ftp);
    standing.defer(0.1);
    standing.settle(player, undefined);
  }
  return standing.of(0);
}

describe('the player out of the saddle', () => {
  it('stands from 110 % of FTP, not a watt under it', () => {
    expect(ride(new OutOfSaddle(1), 20, 274)).toBe(0);
    expect(ride(new OutOfSaddle(1), 20, 275)).toBe(1);
    expect(ride(new OutOfSaddle(1), 20, 400)).toBe(1);
  });

  it('gets up and sits down over 0.6 s, without a jump', () => {
    const standing = new OutOfSaddle(1);
    let last = 0;
    for (let i = 0; i < 6; i++) {
      const up = ride(standing, 0.1, 300);
      expect(up - last).toBeCloseTo(0.1 / RISE_S, 5);
      last = up;
    }
    expect(last).toBeCloseTo(1, 5);
  });

  it('stays up while the power hovers round the line, and sits 3 s after it', () => {
    const standing = new OutOfSaddle(1);
    ride(standing, 2, 280);
    for (let i = 0; i < 20; i++) {
      expect(ride(standing, 1.5, 262)).toBe(1);
      expect(ride(standing, 0.5, 276)).toBe(1);
    }
    expect(ride(standing, 2.8, 262)).toBe(1);
    expect(ride(standing, 1, 262)).toBe(0);
  });

  it('sits at once when the effort is over', () => {
    const standing = new OutOfSaddle(1);
    ride(standing, 5, 350);
    expect(ride(standing, 0.7, 120)).toBe(0);
  });

  it('stays seated without an FTP', () => {
    expect(ride(new OutOfSaddle(1), 5, 300, 0)).toBe(0);
  });

  it('keeps still when no time has passed (pause)', () => {
    const standing = new OutOfSaddle(1);
    ride(standing, 0.3, 300);
    const up = standing.of(0);
    for (let i = 0; i < 50; i++) standing.settle([rider({ isPlayer: true })], undefined);
    expect(standing.of(0)).toBe(up);
  });
});

describe('AI riders out of the saddle', () => {
  const plan = { startS: 0, finishS: 20_000, dir: 1 } as RoadPlan;

  it('stand for an attack and the sprint, not for the ride in the break after it', () => {
    const field = [rider({ id: 7, s: 5000 })];
    expect(surgesIn(field)).toBeUndefined();
    const brain = brainFor(field, 20_000);
    const up = (mode: Racer['mode'], s = 5000) => outOfSaddle({ id: 7, mode, s }, plan, surgesIn(field));
    expect(up('sprint')).toBe(true);
    // Alone off the front or in the break: the mode is still `attack`, the attack itself is over.
    expect(up('attack')).toBe(false);
    for (const kind of ['attempt', 'bridge', 'climb', 'punch'] as const) {
      brain.surges.set(7, { kind, fromAlong: 5000, lenM: 400, factor: 1.3 });
      expect(up('attack', 5300)).toBe(true);
      expect(up('follow')).toBe(false);
      expect(up('cracked')).toBe(false);
    }
    // A descent attack: the kick, then the tuck.
    brain.surges.set(7, { kind: 'descent', fromAlong: 5000, lenM: 4000, factor: 1.6 });
    expect(up('attack', 5060)).toBe(true);
    expect(up('attack', 5200)).toBe(false);
    // Going with an attack: up to jump onto the wheel, then seated, so the attacker is the one still standing.
    brain.surges.set(7, { kind: 'counter', fromAlong: 5000, lenM: 400, factor: 1.25 });
    expect(up('attack', 5030)).toBe(true);
    expect(up('attack', 5100)).toBe(false);
  });

  it('sprint for the win, not for the places after it', () => {
    const standing = new OutOfSaddle(3);
    const [first, second, late] = [rider({ id: 1, mode: 'sprint' }), rider({ id: 2, mode: 'sprint' }), rider({ id: 3 })];
    const racers = [first, second, late];
    const step = () => {
      standing.defer(1);
      standing.settle(racers, plan);
      return racers.map((_, i) => standing.of(i));
    };
    expect(step()).toEqual([1, 1, 0]);
    // The winner is over the line. The one beside him finishes his sprint; the bunch behind does not start one.
    Object.assign(first, { mode: 'finished', finishTime: 100 });
    late.mode = 'sprint';
    expect(step()).toEqual([0, 1, 0]);
  });

  it('only in a road race', () => {
    const standing = new OutOfSaddle(1);
    const racers = [rider({ mode: 'sprint' })];
    standing.defer(1);
    standing.settle(racers, undefined);
    expect(standing.of(0)).toBe(0);
    standing.defer(1);
    standing.settle(racers, plan);
    expect(standing.of(0)).toBe(1);
  });
});

describe('a ride', () => {
  it('puts the player out of the saddle in the pose, and back after it', () => {
    let watts = 200;
    const devices = {
      currentPower: () => watts, currentCadence: () => 85, currentHeartRate: () => null, updateGrade() {}, setErgWatts() {}, releaseToFlat() {},
    } as unknown as DeviceManager;
    const profile = { name: 'Me', weightKg: 75, ftp: FTP, difficulty: 100, colors: { ...DEFAULT_COLORS } } as Profile;
    const session = new RideSession({ mode: 'free', route: getRoute(getRouteDef('dunes')), profile, startS: 0, aiCount: 0, seed: 1 });
    const world = { poseAt: <T>(_s: number, _lat: number, out: T) => out };
    const at = session.sim.racers.findIndex((r) => r.isPlayer);
    const after = (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) session.update(1 / 60, devices);
      return session.riderPoses(world);
    };
    expect(after(10)[at].stand).toBe(0);
    watts = 320;
    const poses = after(5);
    expect(poses[at].stand).toBe(1);
    expect(poses.every((p, i) => i === at || p.stand === 0)).toBe(true);
    watts = 180;
    expect(after(6)[at].stand).toBe(0);
  });
});

describe.runIf(PRINT)('a whole Career stage', () => {
  beforeAll(() => ensureCareerRoads());

  it('prints who stood up', { timeout: 600_000 }, () => {
    for (const spec of defaultStages().slice(Number(PRINT), Number(PRINT) + 1)) {
      const race = RACES.find((r) => r.id === spec.raceId)!;
      const stage = race.stages[spec.stageIndex];
      const plan = planFor(race, stage, DEFAULT_SLIDERS);
      const course = stageCourse(stage);
      const sim = new RideSim(course.route, {
        startS: course.from, finishS: course.to, aiCount: 0, seed: 3, road: plan, roadField: startersFor(race),
        player: { name: 'Measure', massKg: 72, ftp: 250, colors: DEFAULT_COLORS },
      });
      sim.started = true;
      const standing = new OutOfSaddle(sim.racers.length);
      const since = new Map<number, { t: number; km: number; kind: string }>();
      const spells: { kind: string; t: number; km: number; sec: number }[] = [];
      let most = 0;
      let share = 0;
      let samples = 0;
      const dt = 0.25;
      for (let t = 0; t < 7200 && sim.racers.some((r) => !r.isPlayer && r.finishTime == null); t += dt) {
        sim.step(dt, terrainWkg(plan, course.route.gradeAt(sim.player.s) * sim.player.direction) * 72, 90);
        standing.defer(dt);
        standing.settle(sim.racers, plan);
        let up = 0;
        let inAttackMode = 0;
        sim.racers.forEach((r, i) => {
          if (r.mode === 'attack') inAttackMode++;
          const on = standing.of(i) > 0.5;
          if (on) up++;
          const from = since.get(i);
          if (on && !from) since.set(i, { t, km: Math.abs(r.s - course.from) / 1000, kind: r.mode === 'sprint' ? 'sprint' : surgesIn(sim.racers)?.get(r.id)?.kind ?? '?' });
          if (!on && from) {
            spells.push({ ...from, sec: t - from.t });
            since.delete(i);
          }
        });
        most = Math.max(most, up);
        if (inAttackMode) {
          samples++;
          if (up) share++;
        }
      }
      const kinds = [...new Set(spells.map((s) => s.kind))].map((kind) => {
        const of = spells.filter((s) => s.kind === kind);
        const secs = of.map((s) => s.sec).sort((a, b) => a - b);
        const kms = of.map((s) => s.km);
        return `  ${kind}: ${of.length} times, ${secs[0].toFixed(1)}-${secs[secs.length - 1].toFixed(1)} s (middle ${secs[secs.length >> 1].toFixed(1)}), km ${Math.min(...kms).toFixed(1)}-${Math.max(...kms).toFixed(1)}`;
      });
      console.log(`${spec.name} (${spec.km.toFixed(1)} km, ${spec.finish} finish)\n${kinds.join('\n')}\n  most up at once ${most}; someone was up ${Math.round((100 * share) / Math.max(1, samples))} % of the time anyone was off the front`);
    }
  });
});
