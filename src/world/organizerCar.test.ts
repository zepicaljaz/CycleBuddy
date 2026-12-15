import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ESTATE_SPEC } from './cars';
import { organizerCar, organizerWheel, ORGANIZER_PAINT } from './organizerCar';

const triangles = (groups: { geom: THREE.BufferGeometry }[]) =>
  groups.reduce((n, g) => n + g.geom.getAttribute('position').count / 3, 0);

describe('organiser car', () => {
  const car = organizerCar();

  it('stays within its triangle budget', () => {
    expect(triangles(car.groups)).toBeLessThan(32_000);
    expect(triangles(organizerWheel().groups)).toBeLessThan(2_000);
  });

  it('has a recolourable body and different paint for career and Hill Climb races', () => {
    expect(car.groups.some((g) => g.tint === 'paint' && g.mat === 'carpaint')).toBe(true);
    expect(ORGANIZER_PAINT.career).not.toBe(ORGANIZER_PAINT.hillclimb);
  });

  it('sits on the ground with the spare wheels and the commissaire on the roof', () => {
    const box = new THREE.Box3();
    for (const g of car.groups) {
      g.geom.computeBoundingBox();
      box.union(g.geom.boundingBox!);
    }
    expect(box.min.y).toBeGreaterThanOrEqual(-0.01);
    expect(box.max.x - box.min.x).toBeLessThan(ESTATE_SPEC.length + 0.2);
    // Mirrors stand about 15 cm out each side.
    expect(box.max.z - box.min.z).toBeLessThan(ESTATE_SPEC.width + 0.35);
    expect(box.max.y).toBeGreaterThan(2.1);
    expect(box.max.y).toBeLessThan(2.4);
  });

  it('builds once', () => {
    expect(organizerCar()).toBe(car);
  });
});
