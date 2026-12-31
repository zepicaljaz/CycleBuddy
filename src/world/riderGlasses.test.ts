import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { merge } from './geometry';
import { GLASSES } from './glasses';
import { buildFrame, buildLens, farLens, glassesTints } from './riderGlasses';
import { buildHead, CRANIUM, helmetInner, insideHead, rimHeight } from './riderHead';

const C = new THREE.Vector3(CRANIUM.x, CRANIUM.y, 0);
const points = (g: THREE.BufferGeometry): THREE.Vector3[] => {
  const p = g.getAttribute('position');
  return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i));
};
const head = buildHead(0);
const skin = points(head.skin);
const faces = Array.from({ length: skin.length / 3 }, (_, i) => new THREE.Triangle(skin[i * 3], skin[i * 3 + 1], skin[i * 3 + 2]));
const _q = new THREE.Vector3();
const toSkin = (p: THREE.Vector3): number => faces.reduce((d, t) => Math.min(d, t.closestPointToPoint(p, _q).distanceTo(p)), Infinity);
const where = (p: THREE.Vector3) => p.toArray().map((v) => (v * 1000).toFixed(1)).join(', ');

it('has one white lens for all from afar, tinted in a colour of each pair', () => {
  const [far, ...more] = farLens();
  expect(more).toHaveLength(0);
  expect(far.tint).toBe('lens');
  expect(Array.from(far.geom.getAttribute('color').array).every((v) => v === 1)).toBe(true);
  expect(far.geom.getAttribute('position').count / 3).toBeLessThan(100);
  expect(new Set(GLASSES.map((g) => glassesTints(g.id).lens.getHex())).size).toBe(GLASSES.length);
});

it('takes a chosen colour for the frame and for the lens, and keeps its own until then', () => {
  for (const g of GLASSES) {
    const hex = (frame?: string, lens?: string) => Object.values(glassesTints(g.id, frame, lens)).map((c) => `#${c.getHexString()}`);
    expect(hex()).toEqual([g.frame, g.trim, g.lens]);
    const [frame, trim, lens] = hex('#c8202f', '#2f8f4e');
    expect([frame, lens]).toEqual(['#c8202f', '#2f8f4e']);
    // The second colour goes with the chosen one, and still shows on it.
    expect(trim).not.toBe(g.trim);
    for (const f of ['#000000', '#ffffff', '#c8202f']) {
      const [a, b] = Object.values(glassesTints(g.id, f)).map((c) => c.r + c.g + c.b);
      expect(Math.abs(a - b), `${g.id} ${f}`).toBeGreaterThan(0.2);
    }
    const [own, plain] = [false, true].map((p) => buildLens(g.id, 0, p)[0]);
    expect([own.tint, plain.tint]).toEqual([undefined, 'lens']);
    expect(plain.geom.getAttribute('position').array).toEqual(own.geom.getAttribute('position').array);
    for (const part of buildFrame(g.id)) expect(['glasses', 'glassesTrim']).toContain(part.tint);
  }
});

describe.each(GLASSES.map((g) => g.id))('glasses: %s', (id) => {
  const lens = buildLens(id, 0)[0].geom;
  const frame = merge(buildFrame(id).map((p) => p.geom.clone()));

  it('stays within its triangle budget at every detail level', () => {
    for (const [detail, most] of [[0, 3400], [1, 160], [2, 100]] as const) {
      const n = [...buildLens(id, detail), ...(detail === 0 ? buildFrame(id) : [])].reduce((s, p) => s + p.geom.getAttribute('position').count / 3, 0);
      expect(n, `detail ${detail}`).toBeLessThan(most);
      expect(n).toBeGreaterThan(0);
    }
  });

  it('keeps the lens clear of the face', () => {
    let least = Infinity;
    for (const p of points(lens)) {
      expect(insideHead(p.x, p.y, p.z), `lens in the face at ${where(p)}`).toBe(false);
      least = Math.min(least, toSkin(p));
    }
    expect(least).toBeGreaterThan(0.0008);
  });

  it('rests on the nose and over both ears, and never inside the head', () => {
    const all = points(frame);
    for (const p of all) expect(insideHead(p.x, p.y, p.z), `frame in the head at ${where(p)}`).toBe(false);
    for (const side of [-1, 1]) {
      expect(all.some((p) => p.z * side > 0 && p.z * side < 0.014 && p.x > 0.08 && toSkin(p) < 0.0013), 'pad on the nose').toBe(true);
      const arm = all.filter((p) => p.z * side > 0.05 && p.x < -0.02);
      expect(Math.min(...arm.map(toSkin))).toBeLessThan(0.006);
    }
  });

  it('fits under the helmet', () => {
    for (const p of [...points(lens), ...points(frame)]) {
      if (p.y < rimHeight(Math.atan2(p.z, p.x - C.x)) + 0.002) continue;
      const d = p.clone().sub(C);
      expect(helmetInner(d.clone().normalize()) - d.length(), `through the shell at ${where(p)}`).toBeGreaterThan(-0.0005);
    }
  });
});
