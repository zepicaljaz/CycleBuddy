import * as THREE from 'three';
import type { KitArt } from '../career/kitArt';
import { teamById, teamKit } from '../career/teams';
import { HIP, LEG_Z } from '../world/riderBody';
import { buildKitJersey, buildKitShorts } from '../world/riderCloth';
import { RiderRenderer, type RiderPose } from '../world/riders';
import { setSkyLight } from '../world/skyLight';

/*
 * The game's own rider (nearest detail level, one fixed pose) wearing a kit straight from its
 * drawing, for the kit preview. In the game the same meshes wear the baked images.
 */

/** The shorts, bent to the thighs' pose as the game's vertex shader does. */
function bentShorts(turn: [THREE.Quaternion, THREE.Quaternion]): THREE.BufferGeometry {
  const out = buildKitShorts(0)[0].geom;
  const w = out.getAttribute('hipW');
  const P = out.getAttribute('position');
  const N = out.getAttribute('normal');
  const v = new THREE.Vector3();
  const r = new THREE.Quaternion();
  for (let i = 0; i < P.count; i++) {
    const k = w.getX(i);
    const to = turn[k < 0 ? 0 : 1];
    const f = Math.abs(k);
    r.set(to.x * f, to.y * f, to.z * f, 1 - f + to.w * f).normalize();
    const pivot = new THREE.Vector3(HIP.x, HIP.y, k < 0 ? -LEG_Z : LEG_Z);
    v.fromBufferAttribute(P, i).sub(pivot).applyQuaternion(r).add(pivot);
    P.setXYZ(i, v.x, v.y, v.z);
    v.fromBufferAttribute(N, i).applyQuaternion(r);
    N.setXYZ(i, v.x, v.y, v.z);
  }
  return out;
}

type Lod = Record<'jersey' | 'shorts', { model: { meshes: { mesh: THREE.InstancedMesh; tint?: string }[] } }>;

/** One rider and bike per team, sharing the cloth meshes. */
export class KitRider {
  readonly group = new THREE.Group();
  private readonly renderer = new RiderRenderer(1);
  private readonly cloth: THREE.Mesh[];

  constructor(material: THREE.Material) {
    setSkyLight((d, out) => out.setScalar(0.62 + 0.3 * d.y), 1);
    this.dress({ team: 'hive' });
    const lod = (this.renderer as unknown as { lods: Lod[] }).lods[0];
    const hidden = new THREE.MeshBasicMaterial({ visible: false });
    for (const layer of [lod.jersey, lod.shorts]) for (const m of layer.model.meshes) m.mesh.material = hidden;
    const at = lod.shorts.model.meshes[0].mesh.geometry;
    const turn = ['hipL', 'hipR'].map((n) => {
      const a = at.getAttribute(n);
      return new THREE.Quaternion(a.getX(0), a.getY(0), a.getZ(0), a.getW(0));
    }) as [THREE.Quaternion, THREE.Quaternion];
    this.cloth = [buildKitJersey(0)[0].geom, bentShorts(turn)].map((g) => new THREE.Mesh(g, material));
    this.group.add(this.renderer.group, ...this.cloth);
  }

  dress(kit: Pick<KitArt, 'team'>): void {
    // Without `kit`, so the plain cloth is there to take the pose from; it is hidden under the drawn one.
    this.renderer.setColors([{ ...teamKit(teamById(kit.team)!), kit: undefined }]);
    const pose: RiderPose = { x: 0, y: 0, z: 0, tx: 1, tz: 0, grade: 0, crank: Math.PI, wheel: 0.3, effort: 0, visible: true };
    this.renderer.update([pose], new THREE.Vector3(1, 1, 1));
  }

  set material(m: THREE.Material) {
    for (const c of this.cloth) c.material = m;
  }
}
