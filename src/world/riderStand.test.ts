import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { prepare } from './batch';
import type { Detail } from './geometry';
import { FOREARM, UPPER_ARM } from './riderArms';
import { buildBody, FOOT_Z, HIP, LEG_Z, SHIN, THIGH } from './riderBody';
import { THIGH_REST, buildHips } from './riderHips';
import { ankleAt, commitBones, skinned, standLean, standMaterials, StandPose, standToes, writeBones } from './riderStand';

/** `PRINT_STAND=1` prints the measurements. */
const PRINT = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.PRINT_STAND;

const TURNS = Array.from({ length: 72 }, (_, i) => (i / 72) * Math.PI * 2);
const seatedPhi = (k: number, crank: number) => {
  const a = -crank + (k === 0 ? 0 : Math.PI);
  return 0.22 - 0.1 * Math.sin(a) - 0.06 * Math.cos(a);
};
const pose = new StandPose();
const at = (stand: number, crank: number) => pose.solve(stand, crank, standLean(stand, crank));
const ankle = new THREE.Vector3();
const knee = new THREE.Vector3();
const v = new THREE.Vector3();
const degrees = (r: number) => (r * 180) / Math.PI;

/** The vertex shader's blend in TypeScript. */
function carry(p: THREE.Vector3, a: number, b: number, w: number): THREE.Vector3 {
  const dual = (bone: number) => {
    const q = pose.turn[bone];
    const t = pose.move[bone];
    const d = new THREE.Quaternion(t.x, t.y, t.z, 0).multiply(q);
    return { q: [q.x, q.y, q.z, q.w], d: [d.x / 2, d.y / 2, d.z / 2, d.w / 2] };
  };
  const [A, B] = [dual(a), dual(b)];
  const s = A.q.reduce((sum, n, i) => sum + n * B.q[i], 0) < 0 ? -w : w;
  let q = A.q.map((n, i) => n * (1 - w) + B.q[i] * s);
  let d = A.d.map((n, i) => n * (1 - w) + B.d[i] * s);
  const l = Math.hypot(...q);
  q = q.map((n) => n / l);
  d = d.map((n) => n / l);
  const qv = new THREE.Vector3(q[0], q[1], q[2]);
  const dv = new THREE.Vector3(d[0], d[1], d[2]);
  const move = dv.clone().multiplyScalar(q[3]).addScaledVector(qv, -d[3]).add(new THREE.Vector3().crossVectors(qv, dv)).multiplyScalar(2);
  return p.clone().applyQuaternion(new THREE.Quaternion(q[0], q[1], q[2], q[3])).add(move);
}

describe('out of the saddle', () => {
  it('starts from the seated rider exactly', () => {
    at(0, 1.3);
    for (const q of pose.turn) expect(Math.abs(q.w)).toBeCloseTo(1, 6);
    for (const m of pose.move) expect(m.length()).toBeLessThan(1e-6);
    expect(standLean(0, 1.3)).toBe(0);
  });

  it('keeps both feet on the pedals and both hands on the hoods, no limb stretched or locked', () => {
    let leg = [9, 0];
    let arm = [9, 0];
    for (const crank of TURNS) {
      at(1, crank);
      for (const k of [0, 1]) {
        ankleAt(k, crank, seatedPhi(k, crank) + standToes(1), ankle);
        const d = pose.hip[k].distanceTo(ankle);
        leg = [Math.min(leg[0], d), Math.max(leg[1], d)];
        pose.knee(k, ankle, knee);
        expect(knee.distanceTo(pose.hip[k])).toBeCloseTo(THIGH, 3);
        expect(knee.distanceTo(ankle)).toBeCloseTo(SHIN, 3);
        const reach = pose.shoulder[k].distanceTo(pose.wrist[k]);
        arm = [Math.min(arm[0], reach), Math.max(arm[1], reach)];
        expect(pose.elbow[k].distanceTo(pose.shoulder[k])).toBeCloseTo(UPPER_ARM, 3);
        expect(pose.elbow[k].distanceTo(pose.wrist[k])).toBeCloseTo(FOREARM, 3);
      }
    }
    if (PRINT) console.log('leg', leg, 'of', THIGH + SHIN, 'arm', arm, 'of', UPPER_ARM + FOREARM);
    expect(leg[1]).toBeLessThan(THIGH + SHIN - 0.004);
    expect(arm[1]).toBeLessThan(UPPER_ARM + FOREARM - 0.004);
  });

  it('reaches the pedals all the way up from the saddle', () => {
    let worst = 0;
    for (let s = 0; s <= 1; s += 0.05) {
      for (const crank of TURNS) {
        at(s, crank);
        for (const k of [0, 1]) worst = Math.max(worst, pose.hip[k].distanceTo(ankleAt(k, crank, seatedPhi(k, crank) + standToes(s), ankle)));
      }
    }
    if (PRINT) console.log('leg on the way up', worst);
    expect(worst).toBeLessThan(THIGH + SHIN - 0.001);
  });

  it('takes the hips well off the saddle and keeps the knees clear of the top tube', () => {
    let out = 9;
    let angles = [999, -999];
    for (const crank of TURNS) {
      at(1, crank);
      for (const k of [0, 1]) {
        expect(pose.hip[k].x - HIP.x).toBeGreaterThan(0.2);
        pose.knee(k, ankleAt(k, crank, seatedPhi(k, crank) + standToes(1), ankle), knee);
        out = Math.min(out, (k ? 1 : -1) * knee.z);
        v.subVectors(knee, pose.hip[k]).normalize().applyQuaternion(pose.turn[0].clone().invert());
        const a = degrees(Math.atan2(v.y, v.x));
        angles = [Math.min(angles[0], a), Math.max(angles[1], a)];
      }
    }
    if (PRINT) console.log('knee out', out, 'thigh angles to the hips', angles);
    expect(out).toBeGreaterThan(0.075);
    void FOOT_Z;
  });

  for (const detail of [0, 1, 2] as Detail[]) {
    it(`bends the upper body without tearing, detail ${detail}`, () => {
      const body = buildBody(detail);
      let tris = 0;
      for (const model of [body.jersey, body.body]) {
        for (const g of skinned(prepare(model), detail).groups) {
          const pos = g.geom.getAttribute('position');
          const rig = g.geom.getAttribute('rig');
          let longest = 1;
          let where = '';
          for (const crank of [0, 0.35, 1.6, 2.4, Math.PI, 3.5, 4.7]) {
            at(1, crank);
            for (let t = 0; t < pos.count; t += 3) {
              tris++;
              const p = [0, 1, 2].map((i) => new THREE.Vector3().fromBufferAttribute(pos, t + i));
              const n = p.map((q, i) => carry(q, rig.getX(t + i), rig.getY(t + i), rig.getZ(t + i)));
              for (let e = 0; e < 3; e++) {
                const rest = p[e].distanceTo(p[(e + 1) % 3]);
                const grown = n[e].distanceTo(n[(e + 1) % 3]);
                if (rest < 0.004) continue;
                if (grown / rest > longest) (longest = grown / rest), (where = `${p[e].toArray().map((c) => c.toFixed(3))} ${rig.getX(t + e)}>${rig.getY(t + e)} ${rig.getZ(t + e).toFixed(2)}`);
              }
            }
          }
          if (PRINT) console.log(detail, g.mat, g.tint, longest.toFixed(2), where);
          expect(longest).toBeLessThan(2.6);
        }
      }
      expect(tris).toBeGreaterThan(100);
    });
  }

  it('uploads the bones of every standing rider, not only when there is one', () => {
    const shader = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '', fragmentShader: '' };
    standMaterials().depth.onBeforeCompile(shader as never, null as never);
    const map = shader.uniforms.boneMap.value;
    const { width, height } = map.image;
    for (const riders of [1, 2, 30, height]) {
      for (let row = 0; row < riders; row++) writeBones(row, at(1, row));
      const version = map.version;
      commitBones(riders);
      expect(map.version).toBeGreaterThan(version);
      // three.js sends a range as one line of texels, so one that runs over a row's end never arrives. No ranges: all of it.
      const sent = map.updateRanges.length ? new Set<number>() : new Set(Array.from({ length: height }, (_, row) => row));
      for (const { start, count } of map.updateRanges) {
        const row = Math.floor(start / 4 / width);
        expect((start / 4) % width + count / 4).toBeLessThanOrEqual(width);
        if (count === width * 4) sent.add(row);
      }
      for (let row = 0; row < riders; row++) expect(sent.has(row)).toBe(true);
    }
  });

  it('stretches the shorts over the open hip within bounds', () => {
    const geom = buildHips(0).shorts[0].geom;
    const pos = geom.getAttribute('position');
    const w = geom.getAttribute('hipW');
    let longest = 1;
    let shortest = 1;
    let tight = '';
    for (const crank of TURNS.filter((_, i) => i % 6 === 0)) {
      at(1, crank);
      const turns = [0, 1].map((k) => {
        pose.knee(k, ankleAt(k, crank, seatedPhi(k, crank) + standToes(1), ankle), knee);
        const dir = knee.clone().sub(pose.hip[k]).normalize().applyQuaternion(pose.turn[0].clone().invert());
        return new THREE.Quaternion().setFromUnitVectors(THIGH_REST[k], dir);
      });
      const bent = (i: number) => {
        const a = Math.abs(w.getX(i));
        const k = w.getX(i) < 0 ? 0 : 1;
        const q = turns[k];
        const pivot = new THREE.Vector3(HIP.x, HIP.y, k ? LEG_Z : -LEG_Z);
        return new THREE.Vector3().fromBufferAttribute(pos, i).sub(pivot).applyQuaternion(new THREE.Quaternion(q.x * a, q.y * a, q.z * a, 1 - a + q.w * a).normalize()).add(pivot);
      };
      for (let t = 0; t < pos.count; t += 3) {
        const p = [0, 1, 2].map((i) => new THREE.Vector3().fromBufferAttribute(pos, t + i));
        const n = [0, 1, 2].map((i) => bent(t + i));
        for (let e = 0; e < 3; e++) {
          const rest = p[e].distanceTo(p[(e + 1) % 3]);
          if (rest < 0.004) continue;
          const r = n[e].distanceTo(n[(e + 1) % 3]) / rest;
          longest = Math.max(longest, r);
          if (r < shortest) (shortest = r), (tight = `${p[e].toArray().map((c) => c.toFixed(3))} ${w.getX(t + e).toFixed(2)} at ${crank.toFixed(2)}`);
        }
      }
    }
    if (PRINT) console.log('shorts', longest, shortest, tight);
    // The front of the hip opens further than in the saddle, and the fold under the seat closes.
    expect(longest).toBeLessThan(3.3);
    expect(shortest).toBeGreaterThan(0.01);
  });

  it('carries the glasses with the head: seated they do not move, standing they go where the helmet goes', () => {
    const [row] = [new THREE.Matrix4()];
    const at = new THREE.Vector3(0.35, 1.49, 0.04);
    pose.solve(0, 0.7, 0);
    expect(at.clone().applyMatrix4(pose.headMatrix(row)).distanceTo(at)).toBeLessThan(1e-6);
    pose.solve(1, 0.7, 0);
    const up = at.clone().applyMatrix4(pose.headMatrix(row));
    expect(up.y - at.y).toBeGreaterThan(0.05);
    expect(up.distanceTo(at)).toBeLessThan(0.6);
  });
});
