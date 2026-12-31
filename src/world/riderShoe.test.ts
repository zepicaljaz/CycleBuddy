import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ANKLE } from './riderBody';
import { buildShoe } from './riderShoe';

const count = (g: THREE.BufferGeometry) => g.getAttribute('position').count / 3;

describe('rider shoe', () => {
  it('stays within its triangle budget at every detail level', () => {
    for (const [detail, most] of [[0, 5600], [1, 420], [2, 300]] as const) {
      const model = buildShoe(detail, 1);
      expect(model.reduce((n, p) => n + count(p.geom), 0), `detail ${detail}`).toBeLessThan(most);
      for (const p of model) for (const v of p.geom.getAttribute('position').array) expect(Number.isFinite(v)).toBe(true);
    }
  });

  it('is the size of a real shoe, with the ankle joint in its collar', () => {
    const box = new THREE.Box3().setFromBufferAttribute(buildShoe(0, 1, false)[0].geom.getAttribute('position') as THREE.BufferAttribute);
    const size = box.getSize(new THREE.Vector3());
    expect(size.x).toBeGreaterThan(0.27);
    expect(size.x).toBeLessThan(0.31);
    expect(size.z).toBeGreaterThan(0.085);
    expect(size.z).toBeLessThan(0.108);
    expect(box.containsPoint(ANKLE)).toBe(true);
  });

  it('faces outward, and the left shoe is the mirror image of the right', () => {
    const volume = (g: THREE.BufferGeometry) => {
      const p = g.getAttribute('position');
      const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      let v = 0;
      for (let i = 0; i < p.count; i += 3) v += a.fromBufferAttribute(p, i).dot(b.fromBufferAttribute(p, i + 1).cross(c.fromBufferAttribute(p, i + 2))) / 6;
      return v;
    };
    const [right, left] = [buildShoe(0, 1, false), buildShoe(0, -1, false)];
    right.forEach((part, i) => {
      expect(volume(part.geom), `part ${i}`).toBeGreaterThan(0);
      expect(volume(left[i].geom)).toBeCloseTo(volume(part.geom), 9);
      const [r, l] = [part.geom, left[i].geom].map((g) => new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute));
      expect(l.max.z).toBeCloseTo(-r.min.z, 9);
    });
  });
});
