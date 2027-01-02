// People on foot: the model, the way they move and the crowd that draws them.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ROUTES } from '../routes/definitions';
import { getRoute } from '../routes/route';
import { mulberry32 } from '../util/math';
import { Crowd, type CrowdMember } from './people';
import { buildFigure, DYES, type Figure, type PersonDetail } from './personModel';
import {
  ACTS, ANKLE_Y, BALL, BONES, FOREARM, getUp, kissRoad, LEG, newPose, PersonPose, run, runCycle, SHIN, THIGH, UPPER_ARM, walk, walkCycle, type Act, type Motion, type Pose,
} from './personPose';
import { planLanes, RoadsideRunners } from './roadsideRunners';
import { ROAD_HALF_WIDTH } from './terrainField';
import { pickSpectator, SPECTATOR_LOOKS, spectatorPerson, type SpectatorKind } from './spectators';

const RIDER: Figure = { build: 'man', top: 'kit', legs: 'kit', shoes: 'race', on: 'helmet', glasses: true };
const FIGURES = [RIDER, ...new Set(Object.values(SPECTATOR_LOOKS).flat().map((l) => l.figure))];
const geoms = (f: Figure, d: PersonDetail) => buildFigure(f, d).map((g) => g.geom);

/** The vertex shader's blend of two bones, on the processor. */
function skin(pose: PersonPose, rig: ArrayLike<number>, o: number, at: THREE.Vector3): THREE.Vector3 {
  const [a, b, k] = [rig[o], rig[o + 1], rig[o + 2]];
  const q = pose.turn[a].clone();
  const other = pose.turn[b];
  const s = q.dot(other) < 0 ? -k : k;
  const dual = (i: number) => {
    const r = pose.turn[i];
    const t = pose.move[i];
    return new THREE.Quaternion(0.5 * (t.x * r.w + t.y * r.z - t.z * r.y), 0.5 * (-t.x * r.z + t.y * r.w + t.z * r.x), 0.5 * (t.x * r.y - t.y * r.x + t.z * r.w), -0.5 * (t.x * r.x + t.y * r.y + t.z * r.z));
  };
  const [da, db] = [dual(a), dual(b)];
  const mix = (x: THREE.Quaternion, y: THREE.Quaternion) => new THREE.Quaternion(x.x * (1 - k) + y.x * s, x.y * (1 - k) + y.y * s, x.z * (1 - k) + y.z * s, x.w * (1 - k) + y.w * s);
  const r = mix(q, other);
  const d = mix(da, db);
  const l = r.length();
  const rv = new THREE.Vector3(r.x, r.y, r.z).divideScalar(l);
  const dv = new THREE.Vector3(d.x, d.y, d.z).divideScalar(l);
  const [rw, dw] = [r.w / l, d.w / l];
  const out = at.clone().add(rv.clone().cross(rv.clone().cross(at).addScaledVector(at, rw)).multiplyScalar(2));
  return out.addScaledVector(dv, 2 * rw).addScaledVector(rv, -2 * dw).addScaledVector(rv.clone().cross(dv), 2);
}

/** Lowest point of a figure in a pose, and the largest stretch of an edge. */
function measure(list: THREE.BufferGeometry[], pose: PersonPose): { low: number; stretch: number } {
  let low = 9;
  let stretch = 0;
  const v = new THREE.Vector3();
  for (const g of list) {
    const p = g.getAttribute('position');
    const rig = g.getAttribute('rig').array;
    const was: THREE.Vector3[] = [];
    const now: THREE.Vector3[] = [];
    for (let i = 0; i < p.count; i++) {
      was.push(v.fromBufferAttribute(p, i).clone());
      now.push(skin(pose, rig, i * 4, was[i]));
      low = Math.min(low, now[i].y);
    }
    const idx = g.getIndex();
    const n = idx ? idx.count : p.count;
    const at = (i: number) => (idx ? idx.getX(i) : i);
    for (let t = 0; t < n; t += 3) for (let e = 0; e < 3; e++) {
      const [a, b] = [at(t + e), at(t + ((e + 1) % 3))];
      stretch = Math.max(stretch, now[a].distanceTo(now[b]) - 2.2 * was[a].distanceTo(was[b]));
    }
  }
  return { low, stretch };
}

describe('the model', () => {
  it('has a place among the bones and a colour for every vertex, at every distance', () => {
    const most = [26000, 6000, 2400, 480];
    for (const f of [...FIGURES, { ...RIDER, top: 'jersey', legs: 'bib' } as Figure]) {
      for (const d of [0, 1, 2, 3] as const) {
        let tris = 0;
        for (const g of geoms(f, d)) {
          const rig = g.getAttribute('rig');
          tris += (g.getIndex()?.count ?? g.getAttribute('position').count) / 3;
          for (let i = 0; i < rig.count; i++) {
            const ok = rig.getX(i) >= 0 && rig.getX(i) < BONES && rig.getY(i) >= 0 && rig.getY(i) < BONES && rig.getZ(i) >= 0 && rig.getZ(i) <= 1 && rig.getW(i) < DYES.length;
            if (!ok) expect.fail(`${JSON.stringify(f)} level ${d}: bad vertex ${i}`);
          }
        }
        expect(tris, `${JSON.stringify(f)} level ${d}`).toBeLessThan(d ? most[d] : f.on === 'helmet' ? 36000 : most[0]);
      }
    }
  });

  it('is one draw call a figure in a crowd', () => {
    for (const f of FIGURES.slice(1)) for (const d of [1, 2, 3] as const) expect(buildFigure(f, d)).toHaveLength(1);
  });
});

describe('walking and running', () => {
  const pose = newPose();
  const solved = new PersonPose();
  const gaits = [
    { name: 'walk', pose: walk, cycle: walkCycle, speeds: [1, 1.4, 1.8] },
    { name: 'run', pose: run, cycle: runCycle, speeds: [2.5, 3.5, 4.5] },
  ];
  it('leaves the foot where it landed until it lifts again', () => {
    for (const g of gaits) for (const v of g.speeds) {
      const T = g.cycle(v);
      const ball = new THREE.Vector3();
      let last: THREE.Vector3 | null = null;
      let stood = 0;
      for (let i = 0; i <= 240; i++) {
        const t = (i / 240) * T;
        g.pose(pose, t / T, v);
        solved.solve(pose);
        // The ball of the left foot over the ground.
        solved.carry(LEG[0] + 3, new THREE.Vector3(BALL, 0.006, -0.095), ball);
        ball.x += v * t;
        const flat = pose[12 + 1] === 0 && pose[12 + 3] >= 0;
        if (flat && last) {
          stood++;
          expect(Math.abs(ball.x - last.x), `${g.name} ${v} at ${i}`).toBeLessThan(0.002);
          expect(Math.abs(ball.y), `${g.name} ${v} at ${i}`).toBeLessThan(0.012);
        }
        last = flat ? ball.clone() : null;
      }
      expect(stood, `${g.name} ${v}`).toBeGreaterThan(g.name === 'walk' ? 90 : 45);
    }
  });

  it('comes round without a jump, and never sets a limb back suddenly', () => {
    const a = newPose();
    const b = newPose();
    for (const g of gaits) for (const v of g.speeds) {
      const T = g.cycle(v);
      const [p, q] = [new PersonPose(), new PersonPose()];
      for (let i = 0; i < 120; i++) {
        p.solve(g.pose(a, i / 120, v));
        q.solve(g.pose(b, (i + 1) / 120, v));
        for (let k = 0; k < 2; k++) for (const j of ['ankle', 'knee', 'wrist', 'elbow'] as const) {
          const speed = p[j][k].distanceTo(q[j][k]) / (T / 120);
          expect(speed, `${g.name} ${v} ${j} at ${i}`).toBeLessThan(v * 3.4 + 1.5);
        }
      }
    }
  });

  it('runs with one even bounce a step, the hips never jerked by a leg', () => {
    for (const v of [2.3, 2.9, 3.5, 4.2]) {
      const n = Math.round(runCycle(v) * 240);
      const at = Array.from({ length: n }, (_, i) => solved.solve(run(pose, i / n, v)).hip[0].clone());
      let lows = 0;
      for (let i = 0; i < n; i++) {
        const [a, b, c] = [at[(i + n - 1) % n], at[i], at[(i + 1) % n]];
        if (b.y < a.y && b.y <= c.y) lows++;
        // Metres a second, a second: gravity is 10, a runner's push some 20.
        expect(a.clone().add(c).addScaledVector(b, -2).length() * 240 * 240, `run ${v} at ${i}`).toBeLessThan(110);
      }
      expect(lows, `run ${v}`).toBe(2);
    }
  });

  it('runs off the ground between the steps, walks with a foot always down', () => {
    const air = (g: (typeof gaits)[number], v: number) => {
      let n = 0;
      for (let i = 0; i < 200; i++) {
        g.pose(pose, i / 200, v);
        const up = (o: number) => pose[o + 1] !== 0;
        if (up(12) && up(19)) n++;
      }
      return n / 200;
    };
    expect(air(gaits[0], 1.4)).toBe(0);
    expect(air(gaits[1], 3.5)).toBeGreaterThan(0.2);
  });
});

describe('limbs', () => {
  const all: { name: string; at: (p: Pose, u: number) => Pose }[] = [
    { name: 'walk', at: (p, u) => walk(p, u) },
    { name: 'run', at: (p, u) => run(p, u) },
    ...(Object.keys(ACTS) as Act[]).map((a) => ({ name: a, at: (p: Pose, u: number) => ACTS[a].pose(p, u) })),
    ...([['up', getUp()], ['kiss', kissRoad()]] as [string, Motion][]).map(([name, m]) => ({ name, at: (p: Pose, u: number) => m.at(u * m.seconds, p) })),
  ];
  // An arm straight up opens the armpit, and the cloth under it with it: that is the most any edge is pulled.
  it('keep their length, and nothing sinks into the road or hovers over it', () => {
    const pose = newPose();
    const solved = new PersonPose();
    const bodies = [geoms(RIDER, 2), geoms(SPECTATOR_LOOKS.man[1].figure, 2), geoms(SPECTATOR_LOOKS.child[0].figure, 2)];
    for (const { name, at } of all) for (let i = 0; i <= 12; i++) {
      solved.solve(at(pose, i / 12));
      for (let k = 0; k < 2; k++) {
        const where = `${name} at ${i}/12`;
        expect(solved.hip[k].distanceTo(solved.knee[k]), where).toBeCloseTo(THIGH, 3);
        expect(solved.knee[k].distanceTo(solved.ankle[k]), where).toBeCloseTo(SHIN, 3);
        expect(solved.shoulder[k].distanceTo(solved.elbow[k]), where).toBeCloseTo(UPPER_ARM, 3);
        expect(solved.elbow[k].distanceTo(solved.wrist[k]), where).toBeCloseTo(FOREARM, 3);
      }
      for (const b of bodies) {
        const { low, stretch } = measure(b, solved);
        expect(low, `${name} at ${i}/12`).toBeGreaterThan(-0.03);
        if (name !== 'run' && name !== 'jump') expect(low, `${name} at ${i}/12`).toBeLessThan(0.02);
        expect(stretch, `${name} at ${i}/12`).toBeLessThan(0.26);
      }
    }
  });

  it('end a kiss with the lips on the road, and a climb to the feet standing', () => {
    const pose = newPose();
    const solved = new PersonPose();
    solved.solve(kissRoad().at(1, pose));
    const mouth = solved.carry(2, new THREE.Vector3(0.109, 1.59, 0), new THREE.Vector3());
    expect(mouth.y).toBeGreaterThan(0);
    expect(mouth.y).toBeLessThan(0.03);
    solved.solve(getUp().at(9, pose));
    expect(solved.hip[0].y).toBeGreaterThan(0.9 * (ANKLE_Y + SHIN + THIGH));
  });
});

describe('the crowd', () => {
  it('draws the people before the camera and no one behind it, each in their own colours', () => {
    const people: CrowdMember[] = Array.from({ length: 200 }, (_, i) => ({ x: 0, y: 0, z: i * 2 - 200, yaw: 0, scale: 1, phase: 0, ...spectatorPerson('man', i) }));
    const crowd = new Crowd(people);
    const camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 5000);
    camera.position.set(0, 1.6, -1);
    camera.lookAt(0, 1.6, 50);
    camera.updateMatrixWorld();
    crowd.update(camera);
    const shown: number[] = [];
    crowd.group.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (!m.isInstancedMesh) return;
      for (let i = 0; i < m.count; i++) shown.push(m.instanceMatrix.array[i * 16 + 14]);
    });
    expect(shown.filter((z) => z > 10)).toHaveLength(people.filter((p) => p.z > 10).length);
    expect(shown.filter((z) => z < -12)).toHaveLength(0);
  });

  it('asks for two random numbers a person, so nobody else on the climb moves', () => {
    const rng = mulberry32(5);
    let n = 0;
    for (let i = 0; i < 50; i++) pickSpectator(() => (n++, rng()));
    expect(n).toBe(100);
    for (const kind of Object.keys(SPECTATOR_LOOKS) as SpectatorKind[]) for (let i = 0; i < 9; i++) expect(spectatorPerson(kind, i, i).move).toBeTruthy();
  });
});

describe('fans on the move', () => {
  const made = getRoute(ROUTES.find((r) => !r.track && getRoute(r).climbs.some((c) => c.length > 2500))!);
  it('run beside a rider, stop on their stretch, and never step onto the road', () => {
    const climb = made.climbs.find((c) => c.length > 2500)!;
    const { lanes } = planLanes(made, climb, (_x, _z, y) => y, 300);
    expect(lanes.length).toBeGreaterThan(5);
    const runners = new RoadsideRunners(lanes, made.length);
    const before = new Map<number, number>();
    let most = 0;
    let moved = 0;
    for (let t = 0; t < 400; t += 1 / 30) {
      const s = climb.start + t * 4.6;
      runners.update(1 / 30, s);
      for (const { lane, u, v } of runners.state) {
        expect(u).toBeLessThanOrEqual(lane.points.length / 3 - 1);
        const last = before.get(lane.s);
        if (last !== undefined && u > 0) expect(Math.abs(u - last)).toBeLessThan(0.25);
        before.set(lane.s, u);
        if (lane.runs) most = Math.max(most, v);
        if (u > 20) moved++;
      }
    }
    expect(runners.state.length).toBeLessThanOrEqual(6);
    expect(most).toBeGreaterThan(4);
    expect(moved).toBeGreaterThan(100);
    for (const { points } of lanes) for (let i = 0; i < points.length; i += 3) {
      let d = 1e9;
      for (let j = 0; j < made.count; j++) d = Math.min(d, Math.hypot(made.x[j] - points[i], made.z[j] - points[i + 2]));
      if (d < ROAD_HALF_WIDTH + 1) expect.fail(`on the road: ${d}`);
    }
    runners.dispose();
  });
});
