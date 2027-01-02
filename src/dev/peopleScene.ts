import * as THREE from 'three';
import { Crowd, peopleTime, Person, SPEED, type Move } from '../world/people';
import { getUp, kissRoad, run, runCycle, walk, walkCycle, ACTS, type Act, type Pose } from '../world/personPose';
import type { Figure, PersonDetail } from '../world/personModel';
import { SPECTATOR_LOOKS, spectatorPerson, type SpectatorKind } from '../world/spectators';

export const RIDER_ON_FOOT: Figure = { build: 'man', top: 'jersey', legs: 'bib', shoes: 'race', on: 'helmet', glasses: true, stripe: true };

/**
 * People on foot: everybody in the crowd with what they do. `&figure=rider|man|woman|elder|child` one figure,
 * `&move=<walk|stroll|run|jog|cheer|...>` all of them doing that (one figure also up, kiss: getting up, kissing the road), `&sheet=8` that movement as so many moments side by side,
 * `&lod=1|2|3` the far models, `&kit=<id>` the cyclist in a drawn jersey, `&go` walkers and runners really move along.
 */
export function peopleScene(scene: THREE.Scene, camera: THREE.PerspectiveCamera, look: (x: number, y: number, z: number, lx: number, ly: number, lz: number) => void, params: URLSearchParams): (dt: number, t: number) => void {
  const lod = Number(params.get('lod') ?? 0) as PersonDetail;
  const move = params.get('move') as Move | null;
  const which = params.get('figure') ?? 'rider';
  const kit = params.get('kit') ?? undefined;
  const one = (): Person => {
    if (which === 'rider') return new Person({ ...RIDER_ON_FOOT, ...(kit ? { top: 'kit', legs: 'kit', stripe: false } : {}) } as Figure, { top: 0xf8d714, accent: 0x1c1e23, hat: 0xf8d714 }, lod, kit);
    const p = spectatorPerson(which as SpectatorKind, Number(params.get('look') ?? 0));
    return new Person(p.figure, p.colors, lod);
  };
  const motions = { up: getUp(), kiss: kissRoad() };
  const motion = motions[params.get('move') as keyof typeof motions];
  const pose = (p: Pose, u: number): Pose => (motion ? motion.at(u * motion.seconds, p) : move === 'walk' || move === 'stroll' ? walk(p, u, SPEED[move]) : move === 'run' || move === 'jog' ? run(p, u, SPEED[move]) : ACTS[(move ?? 'watch') as Act].pose(p, u));
  const sheet = Number(params.get('sheet') ?? 0);
  if (sheet) {
    const people = Array.from({ length: sheet }, one);
    const gap = Number(params.get('gap') ?? 1.15);
    people.forEach((p, i) => {
      p.group.position.set((i - (sheet - 1) / 2) * gap, 0.005, 0);
      scene.add(p.group);
    });
    look(0, 1, (sheet * gap) / 1.15 + 0.6, 0, 0.9, 0);
    let held = NaN;
    return () => {
      const h = Number(params.get('at') ?? 0);
      // A drawn jersey may still be on its way.
      if (h === held) return people.forEach((p) => p.update());
      held = h;
      people.forEach((p, i) => {
        pose(p.pose, motion ? i / Math.max(1, sheet - 1) : h + i / sheet);
        p.update();
      });
    };
  }
  if (params.has('figure')) {
    const person = one();
    person.group.position.y = 0.005;
    scene.add(person.group);
    look(2.3, 1.35, 2.3, 0, 0.92, 0);
    const cycle = motion ? motion.seconds : move === 'walk' || move === 'stroll' ? walkCycle(SPEED[move]!) : move === 'run' || move === 'jog' ? runCycle(SPEED[move]!) : ACTS[(move ?? 'watch') as Act].seconds;
    const still = params.get('at');
    return (_dt, t) => {
      pose(person.pose, still ? Number(still) : motion ? Math.min(1, (t % (cycle + 1)) / cycle) : t / cycle);
      person.update();
      if (params.has('go')) person.group.position.x = ((t * (SPEED[move!] ?? 0) + 6) % 12) - 6;
    };
  }
  const acts = Object.keys(ACTS) as Act[];
  const all = (Object.keys(SPECTATOR_LOOKS) as SpectatorKind[]).flatMap((kind) => SPECTATOR_LOOKS[kind].map((_, i) => ({ kind, i })));
  const crowd = new Crowd(all.map(({ kind, i }, n) => {
    const p = spectatorPerson(kind, i);
    return { x: 0, y: 0.005, z: n * 1.1, yaw: 0, scale: 1, ...p, move: move ?? p.move ?? acts[n % acts.length], phase: (n * 0.37) % 1 };
  }));
  scene.add(crowd.group);
  look(6.5, 1.6, all.length * 0.55, 0, 0.9, all.length * 0.55);
  return (_dt, t) => {
    peopleTime.value = t;
    crowd.update(camera);
  };
}
