import * as THREE from 'three';
import { prepare, type Prepared } from './batch';
import { merge, paint, placement } from './geometry';
import type { Model } from './materials';
import type { Site } from './site';

/**
 * The sanctuary at the foot of the Lagos de Covadonga climb: the pink limestone basilica
 * with its two spired towers, and the chapel of the Santa Cueva with the waterfall under it.
 * Both stand where OpenStreetMap has them (ways 94842350 and 362382526), 160 m and more
 * off the road. Low poly, one of each, only on this climb.
 */
const BASILICA = { lat: 43.308838, lon: -5.053327, axis: (12 * Math.PI) / 180 };
const CUEVA = { lat: 43.306967, lon: -5.053886, axis: (114 * Math.PI) / 180 };

const STONE = 0xc99f93;   // the pink limestone
const TRIM = 0xe3cfc2;
const ROOF = 0x9a4d3c;
const DARK = 0x3a3038;
const WATER = 0xdcecef;

type Geo = THREE.BufferGeometry;
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Geo =>
  new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
/** A pitched roof with its ridge along x. */
const gable = (x0: number, x1: number, y: number, rise: number, half: number, z = 0): Geo => {
  const shape = new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]);
  return new THREE.ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x0, y, z);
};
const spire = (x: number, z: number, y: number, r: number, h: number, sides: number): Geo =>
  new THREE.ConeGeometry(r, h, sides).rotateY(Math.PI / sides).translate(x, y + h / 2, z);

function parts(build: (put: (g: Geo, color: number, mat?: Model[number]['mat']) => void) => void): Prepared {
  const model: Model = [];
  let seed = 11;
  build((g, color, mat = 'matte') => model.push({ geom: paint(g, color, { crease: 0, jitter: 0.02, seed: seed++ }), mat }));
  return prepare(model);
}

/** The nave runs along x with the two-tower front at the -x end. */
function basilica(): Prepared {
  return parts((put) => {
    put(box(-25, 25, -12, 0.4, -14, 14), TRIM);                       // the terrace it stands on
    put(box(-18, 18, 0.4, 14, -7, 7), STONE);                         // nave
    put(gable(-18, 18, 14, 5, 7.4), ROOF);
    put(box(-18, 16, 0.4, 8, -11, 11), STONE);                        // aisles
    put(box(-18.2, 16.2, 8, 8.8, -11.3, 11.3), ROOF);
    put(box(6, 14, 0.4, 14, -12.5, 12.5), STONE);                     // transept
    put(gable(-12.5, 12.5, 14, 4, 4.4).rotateY(Math.PI / 2).translate(10, 0, 0), ROOF);
    put(new THREE.CylinderGeometry(6, 6, 13, 8).translate(18, 6.9, 0), STONE); // apse
    put(spire(18, 0, 13.4, 6.4, 3.5, 8), ROOF);
    for (const z of [-8.5, 8.5]) {
      put(box(-23, -16, 0.4, 25, z - 3.5, z + 3.5), STONE);           // tower
      put(box(-23.4, -15.6, 17, 17.8, z - 3.9, z + 3.9), TRIM);
      put(box(-23.4, -15.6, 25, 26, z - 3.9, z + 3.9), TRIM);
      put(spire(-19.5, z, 26, 4.6, 15, 8), TRIM);
      put(merge([box(-23.1, -22.9, 19.5, 23.5, z - 1.4, z - 0.3), box(-23.1, -22.9, 19.5, 23.5, z + 0.3, z + 1.4)]), DARK);
    }
    put(box(-19, -16.5, 0.4, 16, -5, 5), STONE);                      // front between the towers
    put(gable(-19, -16.5, 16, 3.5, 5.2), ROOF);
    put(new THREE.CylinderGeometry(1.9, 1.9, 0.2, 12).rotateZ(Math.PI / 2).translate(-19.05, 11.5, 0), DARK); // rose window
    put(merge([-3, 0, 3].map((z) => box(-19.1, -18.9, 0.4, 4.6, z - 1, z + 1))), DARK); // doors
  });
}

/** The chapel on its ledge, the rock under it and the fall down to the pool. */
function cueva(): Prepared {
  return parts((put) => {
    put(box(-5, 5, -22, 0, -4, 1.5), 0x9b968c, 'rough');              // the rock face it stands on
    put(box(-3.2, 3.2, 0, 4, -2.2, 1.2), TRIM);
    put(gable(-3.4, 3.4, 4, 2, 2, -0.5), ROOF);
    put(merge([-1.6, 0, 1.6].map((x) => box(x - 0.45, x + 0.45, 0.3, 2.4, 1.2, 1.3))), DARK);
    put(box(-0.9, 0.9, -20, -1, 1.5, 1.9), WATER, 'paint');
    put(box(-2, 2, -20.4, -19.8, 1.5, 4.5), WATER, 'paint');
  });
}

export function placeCovadonga(site: Site): void {
  const origin = site.route.def.track?.origin;
  if (!origin || !site.route.climbs.some((c) => c.id === 'covadonga-cangas')) return;
  const toXZ = (p: { lat: number; lon: number }) => ({
    x: ((p.lon - origin.lon) * Math.PI / 180) * Math.cos((origin.lat * Math.PI) / 180) * 6371000,
    z: -((p.lat - origin.lat) * Math.PI / 180) * 6371000,
  });

  const b = toXZ(BASILICA);
  const yaw = -BASILICA.axis;
  // On the highest ground under it: the terrace's skirt hides the drop on the low side.
  let y = -Infinity;
  for (const u of [-18, 0, 18]) {
    for (const v of [-10, 0, 10]) {
      y = Math.max(y, site.field.heightAt(b.x + u * Math.cos(BASILICA.axis) - v * Math.sin(BASILICA.axis), b.z + u * Math.sin(BASILICA.axis) + v * Math.cos(BASILICA.axis)));
    }
  }
  site.props.place(basilica(), placement(b.x, y, b.z, yaw));
  site.occupy(b.x, b.z, yaw, 52, 30);

  const c = toXZ(CUEVA);
  // The chapel's front faces the road, which passes north of it.
  const h = site.field.heightAt(c.x, c.z);
  site.props.place(cueva(), placement(c.x, h + 6, c.z, Math.PI));
  site.occupy(c.x, c.z, Math.PI, 12, 12);
}
