/**
 * The example rider on /analytics: half a year of invented rides on the game's real roads, so the
 * page can show the game's own Analytics screens with something in them. The rider and the power are
 * made up; everything after that is the game's: speed from its physics, ride totals from its recorder,
 * load, fitness, power curve and zones from src/analytics. Same rides on every visit (seeded), dated
 * back from today.
 *
 * Loaded only on /analytics. The homepage draws its chart from exampleLoad.ts, the daily load of
 * these same rides (tests/site.test.js keeps the two in step).
 */
import { ftpTimeline, powerData, rideLoad, type PowerData } from '../analytics/metrics';
import type { RouteProfile } from '../analytics/shape';
import { summarizeSamples } from '../game/recorder';
import { makeBikeParams, steadySpeed } from '../physics/cycling';
import type { ClimbEffort, RideSample, RideSummary } from '../storage/types';
import { planById } from '../training/plans';
import { expandBlocks, targetPct } from '../training/workout';
import { mulberry32 } from '../util/math';
import { climbHeights, siteClimbs, siteRoutes } from './roadsView';

export const EXAMPLE_WEIGHT = 72;
/** FTP from each test on, days ago. The first number is where the rider starts. */
const FTP_STEPS: [number, number][] = [[182, 228], [98, 242], [35, 255]];
export const EXAMPLE_FTP = 255;

interface Road {
  id: string;
  name: string;
  /** Heights, evenly spaced from start to finish. */
  heights: number[];
  lengthM: number;
  climbs: { id: string; name: string; fromM: number; toM: number }[];
}

type Plan =
  | { kind: 'climb' | 'race' | 'route'; road: string; effort: number }
  | { kind: 'workout'; plan: string; workout: number }
  | { kind: 'test' };

const ALPE = 'alpe-dhuez-bourg-doisans';
const GIAU = 'giau-selva';
const ANNECY = 'lake-annecy';
const FLAT = 'lake';

/**
 * Days ago, and what was ridden. Three weeks up and one easier, two FTP tests, more rides a week as
 * the half year goes on, and an easier week just now. Effort: average share of FTP.
 */
function schedule(): [number, Plan][] {
  const out: [number, Plan][] = [];
  const climbs = [ALPE, ANNECY, GIAU, ANNECY];
  const plans = ['ftp-builder', 'sweet-spot', 'climber'];
  let session = 0;
  for (let week = 25; week >= 0; week--) {
    const day = week * 7;
    const block = 25 - week;
    const easy = block % 4 === 3 || week === 0;
    const plan = plans[Math.min(plans.length - 1, Math.floor(block / 9))];
    const long = climbs[block % climbs.length];
    if (week === 14 || week === 5) out.push([day, { kind: 'test' }]);
    else out.push([day + 5, { kind: 'workout', plan, workout: session++ }]);
    if (!easy) out.push([day + 3, { kind: 'workout', plan, workout: session++ }]);
    out.push([day + 1, { kind: long === ANNECY ? 'route' : 'climb', road: long, effort: easy ? 0.66 : long === ANNECY ? 0.74 : 0.9 }]);
    if (block % 4 === 2) out.push([day + 2, { kind: 'race', road: ALPE, effort: 0.97 }]);
    else if (!easy && block > 5) out.push([day + 2, { kind: 'route', road: ANNECY, effort: 0.66 }]);
    if (!easy && block > 9) out.push([day + 6, { kind: 'workout', plan, workout: session++ }]);
    if (!easy && block > 13) out.push([day + 4, { kind: 'route', road: ANNECY, effort: 0.7 }]);
    if (!easy && block > 18) out.push([day, { kind: 'climb', road: GIAU, effort: 0.82 }]);
  }
  return out.sort((a, b) => b[0] - a[0]);
}

function roads(): Map<string, Road> {
  const out = new Map<string, Road>();
  for (const id of [ALPE, GIAU]) {
    const climb = siteClimbs().find((c) => c.id === id);
    if (!climb) continue;
    const points = climbHeights(climb);
    const lengthM = points[points.length - 1].km * 1000;
    const heights = Array.from({ length: 200 }, (_, i) => {
      const km = (i / 199) * (lengthM / 1000);
      const at = Math.max(1, points.findIndex((p) => p.km >= km - 1e-9));
      const [a, b] = [points[at - 1], points[at]];
      return a.y + ((km - a.km) / (b.km - a.km)) * (b.y - a.y);
    });
    out.set(id, { id, name: climb.name, heights, lengthM, climbs: [{ id, name: climb.name, fromM: 0, toM: lengthM }] });
  }
  const annecy = siteRoutes().find((r) => r.id === ANNECY);
  if (annecy) {
    const lengthM = annecy.lengthKm * 1000;
    out.set(ANNECY, { id: ANNECY, name: annecy.name, heights: annecy.profile, lengthM, climbs: annecy.climbs.map((c, i) => ({ id: `${ANNECY}-${i + 1}`, name: c.name, fromM: c.from * lengthM, toM: c.to * lengthM })) });
  }
  // Workouts are ridden round Mirror Lake, which is flat: only its length and height matter here.
  out.set(FLAT, { id: FLAT, name: 'Mirror Lake', heights: [22, 22], lengthM: 15000, climbs: [] });
  return out;
}

function heightAt(road: Road, m: number): number {
  const x = (Math.min(road.lengthM, Math.max(0, m)) / road.lengthM) * (road.heights.length - 1);
  const i = Math.min(road.heights.length - 2, Math.floor(x));
  return road.heights[i] + (x - i) * (road.heights[i + 1] - road.heights[i]);
}

export function exampleFtp(daysAgo: number): number {
  return FTP_STEPS.reduce((ftp, [from, value]) => (daysAgo < from ? value : ftp), FTP_STEPS[0][1]);
}

const bike = makeBikeParams(EXAMPLE_WEIGHT);

/** One ride, second by second. */
function ride(road: Road, plan: Plan, daysAgo: number, seed: number): RideSample[] {
  const rng = mulberry32(seed);
  const ftp = exampleFtp(daysAgo);
  const steps = plan.kind === 'workout' ? workoutOf(plan).steps : [];
  const loop = plan.kind === 'workout' || plan.kind === 'test';
  // 20 minutes easy, 20 minutes flat out, 10 minutes easy.
  const seconds = plan.kind === 'test' ? 3000 : plan.kind === 'workout' ? Math.floor(steps[steps.length - 1]?.end ?? 0) : 4 * 3600;
  const testWatts = nextFtp(daysAgo) / 0.95;
  const out: RideSample[] = [];
  let distance = 0;
  let wander = 0;
  let surge = 0;
  // Fitter over the half year: fewer heartbeats for the same watts.
  const hrAtFtp = 172;
  let hr = 96;
  for (let t = 0; t < seconds; t++) {
    const altitude = heightAt(road, loop ? distance % road.lengthM : distance);
    const grade = loop ? 0 : (heightAt(road, distance + 40) - heightAt(road, distance - 40)) / 80;
    let target: number;
    if (plan.kind === 'test') target = t < 1200 ? ftp * 0.58 : t < 2400 ? testWatts : ftp * 0.5;
    else if (plan.kind === 'workout') target = targetPct(steps, t) * ftp;
    else {
      // Harder uphill, easier down; now and then a surge, and a sprint for the line.
      const left = road.lengthM - distance;
      if (surge <= 0 && rng() < 0.0011) surge = 12 + rng() * 50;
      surge -= 1;
      const uphill = plan.kind === 'route' ? Math.max(-0.6, Math.min(0.28, grade * 6)) : 0;
      target = ftp * (plan.effort + uphill + (surge > 0 ? 0.3 : 0));
      if (left < 130 && plan.effort > 0.7) target = ftp * 2.3;
    }
    wander = wander * 0.95 + (rng() - 0.5) * 0.045;
    const power = Math.max(0, Math.round(target * (1 + wander)));
    const speed = Math.min(16, Math.max(1.5, steadySpeed(power, grade, bike, altitude)));
    distance += speed;
    const drift = 1 + (t / 3600) * 0.028;
    const steady = 62 + (hrAtFtp - 62) * (power / ftp) ** 0.85 * (1 - 0.0002 * (182 - daysAgo)) * drift;
    hr += (Math.min(188, steady) - hr) * 0.022;
    out.push({ t, power, cadence: power > 0 ? Math.round(88 - Math.max(0, grade) * 140 + wander * 40) : 0, heartRate: Math.round(hr), speed, distance, altitude, grade });
    if (!loop && distance >= road.lengthM) break;
  }
  return out;
}

/** The FTP a test on this day finds. */
function nextFtp(daysAgo: number): number {
  return exampleFtp(daysAgo - 1);
}

function workoutOf(plan: Extract<Plan, { kind: 'workout' }>) {
  const def = planById(plan.plan)!;
  const all = def.weeks.flatMap((week) => week.workouts);
  const workout = all[plan.workout % all.length];
  return { def, workout, steps: expandBlocks(workout.blocks) };
}

export interface ExampleRider {
  rides: RideSummary[];
  efforts: ClimbEffort[];
  power: Map<string, PowerData>;
  profiles: Map<string, RouteProfile>;
  /** A ride's seconds, worked out again when a screen asks: keeping all of them would be some 300,000. */
  samples(id: string): RideSample[];
}

export function exampleRider(now: Date): ExampleRider {
  const map = roads();
  const rides: RideSummary[] = [];
  const efforts: ClimbEffort[] = [];
  const power = new Map<string, PowerData>();
  const again = new Map<string, () => RideSample[]>();
  schedule().forEach(([daysAgo, plan], i) => {
    const road = map.get(plan.kind === 'workout' || plan.kind === 'test' ? FLAT : plan.road);
    if (!road) return;
    const id = `example-${i + 1}`;
    const make = () => ride(road, plan, daysAgo, 4100 + i * 7);
    const samples = make();
    again.set(id, make);
    // Early evening, but never later than now for a ride today.
    const evening = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, 17, 40);
    const startedAt = evening > now ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 5) : evening;
    const ftp = exampleFtp(daysAgo);
    const place = 3 + ((i * 5) % 9);
    const training = plan.kind === 'workout' ? workoutOf(plan) : null;
    const summary = summarizeSamples(id, startedAt, samples, {
      mode: plan.kind === 'race' ? 'race' : training || plan.kind === 'test' ? 'train' : 'free',
      routeId: road.id,
      routeName: road.name,
      title: plan.kind === 'test' ? 'Training · FTP Test' : training ? `Training · ${training.def.name} · ${training.workout.name}` : plan.kind === 'race' ? `Hill-climb race: ${road.name}` : `Free ride: ${road.name}`,
      ...(plan.kind === 'race' ? { race: { position: place, field: 40, finishTimeSec: samples.length, winnerTimeSec: samples.length - place * 41 } } : {}),
      ...(plan.kind === 'test'
        ? { workout: { planId: 'ftp-test', workoutId: 'example', name: 'FTP Test', compliance: null, ftpEstimate: nextFtp(daysAgo), ftpKind: 'twenty' as const, previousFtp: ftp, completed: true } }
        : {}),
    });
    rides.push(summary);
    power.set(id, powerData(samples, ftp));
    for (const climb of plan.kind === 'workout' || plan.kind === 'test' ? [] : road.climbs) {
      const on = samples.filter((s) => s.distance > climb.fromM && s.distance <= climb.toM + 20);
      if (!on.length) continue;
      const avgPower = on.reduce((sum, s) => sum + s.power, 0) / on.length;
      efforts.push({ id: `${id}-${climb.id}`, climbId: climb.id, climbName: climb.name, routeId: road.id, routeName: road.name, lengthM: climb.toM - climb.fromM, rideId: id, createdAt: summary.startedAt, timeSec: on.length, avgPower, wkg: avgPower / EXAMPLE_WEIGHT });
    }
  });
  const profiles = new Map<string, RouteProfile>();
  for (const road of map.values()) {
    if (!road.climbs.length) continue;
    const between = (from: number, to: number, points: number) => Array.from({ length: points }, (_, i) => heightAt(road, from + ((to - from) * i) / (points - 1)));
    profiles.set(road.id, { lengthM: road.lengthM, elevations: between(0, road.lengthM, 160), climbs: road.climbs.map((c) => ({ ...c, elevations: between(c.fromM, c.toM, 64) })) });
  }
  return { rides, efforts, power, profiles, samples: (id) => again.get(id)?.() ?? [] };
}

/** Days ago and load of every ride: what exampleLoad.ts holds for the homepage. */
export function exampleDays(now: Date): [number, number][] {
  const { rides } = exampleRider(now);
  const ftpOf = ftpTimeline(rides, EXAMPLE_FTP);
  return schedule().map(([daysAgo], i) => [daysAgo, Math.round(rideLoad(rides[i], ftpOf(rides[i])).tss)]);
}
