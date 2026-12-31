import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Model } from './materials';
import { GLASSES } from './glasses';
import { HELMETS } from './helmets';
import { buildFrame, buildLens } from './riderGlasses';
import { buildHead, CRANIUM, helmetInner, rimHeight } from './riderHead';
import { buildHelmet, farHelmet, helmetVents } from './riderHelmet';

const C = new THREE.Vector3(CRANIUM.x, CRANIUM.y, 0);
const DETAILS = [0, 1] as const;
const helmets = HELMETS.map(({ id }) => ({ id, at: { 0: buildHelmet(id, 0), 1: buildHelmet(id, 1) } }));

function points(g: THREE.BufferGeometry): THREE.Vector3[] {
  const p = g.getAttribute('position');
  return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i));
}
const size = (m: Model): number => m.reduce((n, p) => n + p.geom.getAttribute('position').count / 3, 0);
/** The shell itself: the picked colour and the black parts. Close up the inside is a part of its own. */
const shellOf = (m: Model): THREE.BufferGeometry[] => m.filter((p) => p.mat !== 'matte').map((p) => p.geom);

describe('road helmets', () => {
  it('are built at every detail level within their triangle budget', () => {
    const budget = { 0: 13000, 1: 2500 };
    for (const { id, at } of helmets) {
      for (const d of DETAILS) {
        expect(size(at[d]), `${id} ${d}`).toBeLessThan(budget[d]);
        for (const part of at[d]) {
          for (const name of ['position', 'normal', 'color']) {
            const a = part.geom.getAttribute(name).array;
            expect(a.every(Number.isFinite), `${id} ${d} ${name}`).toBe(true);
          }
        }
      }
    }
  });

  it('are one mesh from a few metres on, and one for all far away', () => {
    for (const { id, at } of helmets) expect(at[1].map((p) => p.tint), id).toEqual(['helmet']);
    const far = farHelmet();
    expect(far.map((p) => p.tint)).toEqual(['helmet']);
    expect(size(far)).toBeLessThan(250);
  });

  it('are road helmets by the 2026 rules: three openings or more, ears free, no longer or wider than allowed', () => {
    for (const { id, at } of helmets) {
      if (id !== 'classico') expect(helmetVents(id), id).toBeGreaterThanOrEqual(3);
      const box = new THREE.Box3();
      for (const g of shellOf(at[0])) box.union(new THREE.Box3().setFromPoints(points(g)));
      const s = box.getSize(new THREE.Vector3());
      expect(s.x, `${id} long`).toBeLessThan(0.3);
      expect(s.y, `${id} high`).toBeLessThan(0.21);
      expect(s.z, `${id} wide`).toBeLessThan(0.225);
    }
  });

  it('clear the skull, the hair and the ears', () => {
    const head = buildHead(0);
    const ears = new THREE.Box3().setFromPoints(points(head.ears).filter((p) => p.z > 0));
    for (const { id, at } of helmets) {
      for (const d of DETAILS) {
        for (const g of shellOf(at[d])) {
          for (const p of points(g)) {
            const dir = p.clone().sub(C);
            const r = dir.length();
            expect(r - helmetInner(dir.normalize()), `${id} ${d} at ${p.toArray().map((x) => x.toFixed(3))}`).toBeGreaterThan(-0.0005);
            p.z = Math.abs(p.z);
            expect(ears.containsPoint(p), `${id} ${d} in the ear`).toBe(false);
          }
        }
      }
    }
  });

  it('have no flipped face in the shell', () => {
    const t = new THREE.Triangle();
    const n = new THREE.Vector3();
    for (const { id, at } of helmets) {
      for (const d of DETAILS) {
        // From a few metres on the inside is in the same mesh and faces the head, so only close up.
        for (const g of d === 0 ? shellOf(at[d]) : []) {
          const p = points(g);
          for (let i = 0; i < p.length; i += 3) {
            t.set(p[i], p[i + 1], p[i + 2]);
            if (t.getArea() < 1e-8) continue;
            const out = p[i].clone().add(p[i + 1]).add(p[i + 2]).divideScalar(3).sub(C).normalize();
            expect(t.getNormal(n).dot(out), `${id} ${d}`).toBeGreaterThan(-0.2);
          }
        }
      }
    }
  });

  it('are the same on the left and on the right', () => {
    for (const { id, at } of helmets) {
      for (const g of shellOf(at[0])) {
        const key = (p: THREE.Vector3, side: number) => [p.x, p.y, p.z * side].map((x) => Math.round(x * 2500)).join();
        const p = points(g);
        const right = new Set(p.map((q) => key(q, 1)));
        const missing = p.filter((q) => !right.has(key(q, -1))).length;
        // Rounding puts a few points on the other side of a step.
        expect(missing / p.length, id).toBeLessThan(0.12);
      }
    }
  });

  it('leave room for every pair of glasses', () => {
    for (const { id: pair } of GLASSES) {
      for (const part of [...buildLens(pair, 0), ...buildFrame(pair)]) {
        for (const p of points(part.geom)) {
          if (p.y < rimHeight(Math.atan2(p.z, p.x - C.x)) + 0.004) continue;
          const dir = p.clone().sub(C);
          const r = dir.length();
          expect(helmetInner(dir.normalize()) - r, `${pair} at ${p.toArray().map((x) => x.toFixed(3))}`).toBeGreaterThan(-0.0005);
        }
      }
    }
  });
});
