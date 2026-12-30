import { beforeAll, describe, expect, it } from 'vitest';
import { ensureCareerRoads, RACES, stageCourse } from '../career/calendar';
import { teamById, teamKit } from '../career/teams';
import { RideSim, type Racer } from './peloton';
import { DEFAULT_SLIDERS, planFor, startersFor } from './raceMeasure';
import { terrainWkg } from './road';

/** Changing places in the bunch, the player's lane and the teammates' order, on real Career stages. */
beforeAll(() => ensureCareerRoads());

const RATINGS = { flat: 70, hills: 70, medium: 70, mountain: 70, tt: 70, sprint: 70, recovery: 70, endurance: 70, stamina: 70 };

function ride(raceId: string, stageIndex: number, seed: number, mates?: string) {
  const race = RACES.find((r) => r.id === raceId)!;
  const stage = race.stages[stageIndex];
  const course = stageCourse(stage);
  const plan = planFor(race, stage, DEFAULT_SLIDERS);
  const field = startersFor(race);
  const kit = teamKit(teamById('atlas')!);
  if (mates) for (const f of field) f.body.teammate = f.body.teamId === mates;
  const sim = new RideSim(course.route, {
    startS: course.from, finishS: course.to, aiCount: 0, seed, road: plan, roadField: field,
    playerRoad: mates ? { riderId: 'player', teamId: mates, age: 25, teammate: false, attrs: RATINGS, kit } : undefined,
    player: { name: 'Me', massKg: 72, ftp: 250, colors: kit },
  });
  sim.started = true;
  const along = (r: Racer) => (r.s - plan.startS) * course.dir;
  const order = () => sim.racers.filter((r) => !r.isPlayer).sort((a, b) => along(b) - along(a));
  const slope = (r: Racer) => course.route.gradeAt(r.s) * course.dir;
  let want = 0;
  let next = 0;
  /** The player keeps about 40 riders in front. */
  const step = () => {
    if (sim.time >= next) {
      next = sim.time + 1;
      want = along(order()[40]);
    }
    const off = Math.max(-1, Math.min(1, (want - along(sim.player)) / 15));
    sim.step(0.25, Math.max(0, terrainWkg(plan, slope(sim.player)) * (0.85 + 0.5 * off)) * sim.player.mass, 90);
  };
  return { sim, plan, along, order, slope, step, dir: course.dir, span: Math.abs(plan.finishS - plan.startS) };
}

function correlation(a: number[], b: number[]): number {
  const mean = (x: number[]) => x.reduce((p, c) => p + c, 0) / x.length;
  const [ma, mb] = [mean(a), mean(b)];
  let ab = 0;
  let aa = 0;
  let bb = 0;
  a.forEach((x, i) => {
    ab += (x - ma) * (b[i] - mb);
    aa += (x - ma) ** 2;
    bb += (b[i] - mb) ** 2;
  });
  return ab / Math.sqrt(aa * bb);
}

describe('a flat stage in the bunch', () => {
  it('changes places through the stage and keeps the player on the right, in the draft', () => {
    const g = ride('opening-classic', 0, 1);
    while (g.sim.time < 20) g.step();
    const start = new Map(g.order().map((r, i) => [r.id, i]));
    let right = 0;
    let draft = 0;
    let n = 0;
    while (g.along(g.order()[0]) < g.span * 0.8 && g.sim.time < 4000) {
      g.step();
      if (g.along(g.sim.player) < 1000) continue;
      n++;
      if (g.sim.player.lat * g.dir > 0.4) right++;
      draft += g.sim.player.draft;
    }
    const now = g.order();
    // 1 is the order on the start line, 0 a bunch with no memory of it. Without the shuffling this was 0.95.
    expect(correlation(now.map((r) => start.get(r.id)!), now.map((_, i) => i))).toBeLessThan(0.7);
    expect(right / n).toBeGreaterThan(0.9);
    expect(draft / n).toBeGreaterThan(0.3);
  }, 60_000);
});

describe('teammates to the front', () => {
  it('brings a team from the back of the bunch to the front within a minute, and keeps it there', () => {
    const probe = ride('opening-classic', 0, 1);
    const last = probe.order()[probe.order().length - 1].road!.teamId;
    const g = ride('opening-classic', 0, 1, last);
    while (g.along(g.order()[0]) < g.span * 0.15) g.step();
    const places = () => g.order().map((r, i) => (r.road!.teammate ? i : -1)).filter((i) => i >= 0);
    expect(Math.min(...places())).toBeGreaterThan(20);
    g.sim.manual = true;
    g.sim.paceOn = true;
    const lead = (sec: number) => {
      const until = g.sim.time + sec;
      while (g.sim.time < until) {
        g.sim.paceWkg = terrainWkg(g.plan, g.slope(g.order()[0]));
        g.step();
      }
    };
    lead(60);
    expect(places().filter((i) => i < 10).length).toBeGreaterThanOrEqual(places().length - 1);
    lead(90);
    expect(places().filter((i) => i < 10).length).toBeGreaterThanOrEqual(places().length - 1);
  }, 60_000);
});
