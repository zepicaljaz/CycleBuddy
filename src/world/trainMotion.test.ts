import { describe, expect, it } from 'vitest';
import {
  GAUGE,
  MAX_CANT,
  RAIL_TOP,
  TRACK_PIECE,
  TRAIN_CARS,
  TrackLine,
  bendTrackPiece,
  cantAngle,
  placeTrain,
  placeVehicle,
  trainLength,
} from './trainMotion';

/** Points on a circle of radius R round the origin, from angle a0 to a1. */
function arc(R: number, a0: number, a1: number, n = 24) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return { x: R * Math.cos(a), y: 0, z: R * Math.sin(a) };
  });
}

/** Straight in along x, a 90-degree curve of radius R, straight out along z. */
function bend(R: number) {
  const pts = [];
  for (let x = -200; x < 0; x += 20) pts.push({ x, y: 0, z: 0 });
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * (Math.PI / 2);
    pts.push({ x: R * Math.sin(a), y: 0, z: R - R * Math.cos(a) });
  }
  for (let z = R + 20; z <= R + 200; z += 20) pts.push({ x: R, y: 0, z });
  return new TrackLine(pts);
}

const forward = (yaw: number, pitch = 0) => ({ x: Math.cos(-yaw) * Math.cos(pitch), z: Math.sin(-yaw) * Math.cos(pitch) });

describe('TrackLine', () => {
  it('measures a circle: length and radius', () => {
    const R = 300;
    const line = new TrackLine(arc(R, 0, Math.PI / 2, 32));
    expect(line.length).toBeCloseTo((R * Math.PI) / 2, -1);
    const mid = line.at(line.length / 2);
    expect(1 / mid.curvature).toBeGreaterThan(R * 0.97);
    expect(1 / mid.curvature).toBeLessThan(R * 1.03);
    expect(Math.hypot(mid.x, mid.z)).toBeCloseTo(R, 0);
  });

  it('heading and curvature change smoothly through a curve (no kinks)', () => {
    const line = bend(250);
    let last = line.at(0);
    for (let s = 1; s < line.length; s += 1) {
      const p = line.at(s);
      expect(Math.abs(p.heading - last.heading)).toBeLessThan(0.02); // < 1.2 deg per metre
      expect(Math.abs(p.curvature - last.curvature)).toBeLessThan(0.0015);
      last = p;
    }
    // Easing leaves at most a slight pinch where the straight meets the arc.
    expect(line.minRadius()).toBeGreaterThan(0.85 * 250);
  });

  it('gives the grade on a climbing line', () => {
    const line = new TrackLine([{ x: 0, y: 0, z: 0 }, { x: 100, y: 2, z: 0 }, { x: 200, y: 4, z: 0 }]);
    expect(line.at(100).grade).toBeCloseTo(0.02, 3);
  });
});

describe('cant', () => {
  it('leans into the curve, grows with speed and stops at the limit', () => {
    expect(cantAngle(0, 120)).toBe(0);
    expect(cantAngle(1 / 500, 80)).toBeGreaterThan(0);
    expect(cantAngle(-1 / 500, 80)).toBeLessThan(0);
    expect(cantAngle(1 / 500, 100)).toBeGreaterThan(cantAngle(1 / 500, 60));
    const top = Math.asin(MAX_CANT / (GAUGE + 0.065));
    expect(cantAngle(1 / 200, 160)).toBeCloseTo(top, 6);
  });
});

describe('cant along a line', () => {
  it('is zero on the straight, full in the curve, and ramps in over about 60 m', () => {
    const line = bend(250);
    const top = Math.asin(MAX_CANT / (GAUGE + 0.065));
    expect(line.at(50).cant).toBeCloseTo(0, 6);
    const mid = line.at(200 + (250 * Math.PI) / 4);
    expect(mid.cant).toBeCloseTo(top, 4);
    let first = -1;
    let full = -1;
    for (let s = 0; s < line.length && full < 0; s += 0.5) {
      const c = line.at(s).cant;
      if (first < 0 && c > 0.02 * top) first = s;
      if (c > 0.98 * top) full = s;
    }
    expect(full - first).toBeGreaterThan(45);
    expect(full - first).toBeLessThan(70);
  });
});

describe('placeVehicle', () => {
  it('on a straight: body and bogies in line, at rail height', () => {
    const line = new TrackLine([{ x: 0, y: 10, z: 0 }, { x: 200, y: 10, z: 0 }]);
    const { body, bogies } = placeVehicle(line, 100, TRAIN_CARS.coach.pivot);
    expect(body.x).toBeCloseTo(100, 3);
    expect(body.y).toBeCloseTo(10 + RAIL_TOP, 3);
    expect(body.yaw).toBeCloseTo(0, 6);
    expect(body.roll).toBe(0);
    for (const b of bogies) expect(b.yaw).toBeCloseTo(0, 6);
    expect(bogies[1].x - bogies[0].x).toBeCloseTo(2 * TRAIN_CARS.coach.pivot, 2);
  });

  it('on a curve: bogies follow the rails, the body lies on the chord between them', () => {
    const R = 250;
    const line = new TrackLine(arc(R, 0, Math.PI, 48));
    const pivot = TRAIN_CARS.coach.pivot;
    const s = line.length / 2;
    const { body, bogies } = placeVehicle(line, s, pivot);
    // Each bogie on the curve, turned to its tangent.
    for (const b of bogies) {
      expect(Math.hypot(b.x, b.z)).toBeCloseTo(R, 0);
      const f = forward(b.yaw);
      const radial = (f.x * b.x + f.z * b.z) / R;
      expect(Math.abs(radial)).toBeLessThan(0.01);
    }
    // The two bogies turned against each other by the angle the pivots span.
    const spread = Math.abs(bogies[1].yaw - bogies[0].yaw);
    expect(spread).toBeCloseTo((2 * pivot) / R, 2);
    // The body's middle sits inside the curve by the chord's sag, pivot^2 / 2R.
    const rb = (Math.hypot(bogies[0].x, bogies[0].z) + Math.hypot(bogies[1].x, bogies[1].z)) / 2;
    const sag = rb - Math.hypot(body.x, body.z);
    expect(sag).toBeCloseTo((pivot * pivot) / (2 * R), 2);
    // Its long axis is parallel to the chord.
    const cx = bogies[1].x - bogies[0].x;
    const cz = bogies[1].z - bogies[0].z;
    const f = forward(body.yaw);
    expect(Math.abs(f.x * cz - f.z * cx) / Math.hypot(cx, cz)).toBeLessThan(1e-6);
    // Leaning into the curve (centre is to the left of travel: +curvature).
    expect(body.roll).toBeGreaterThan(0);
  });
});

describe('placeTrain', () => {
  const cars = ['loco', 'coach', 'coach'] as const;

  it('keeps the vehicles coupled, buffers neither apart nor overlapping, round a curve', () => {
    const line = bend(250);
    for (let head = 120; head < line.length - 5; head += 7) {
      const train = placeTrain(line, head, cars);
      for (let i = 1; i < train.length; i++) {
        const a = train[i - 1];
        const b = train[i];
        const la = TRAIN_CARS[a.kind].length / 2;
        const lb = TRAIN_CARS[b.kind].length / 2;
        const fa = forward(a.place.body.yaw);
        const fb = forward(b.place.body.yaw);
        const rearA = { x: a.place.body.x - fa.x * la, z: a.place.body.z - fa.z * la };
        const frontB = { x: b.place.body.x + fb.x * lb, z: b.place.body.z + fb.z * lb };
        const gap = Math.hypot(rearA.x - frontB.x, rearA.z - frontB.z);
        // On a 250 m curve the chord ends swing out a little; they must stay close.
        expect(gap).toBeLessThan(0.35);
      }
    }
  });

  it('measures its length over the buffers', () => {
    expect(trainLength(cars)).toBeCloseTo(19.84 + 2 * 24.84 + 0.2, 6);
  });

  it('moves smoothly: the body turns a little each step through the whole bend', () => {
    const line = bend(250);
    let last = placeTrain(line, 100, cars);
    for (let head = 100.5; head < line.length - 1; head += 0.5) {
      const now = placeTrain(line, head, cars);
      for (let i = 0; i < now.length; i++) {
        expect(Math.abs(now[i].place.body.yaw - last[i].place.body.yaw)).toBeLessThan(0.005);
        expect(Math.abs(now[i].place.body.roll - last[i].place.body.roll)).toBeLessThan(0.002);
      }
      last = now;
    }
  });
});

describe('bendTrackPiece', () => {
  /** Two rail-top points across a piece, every metre. */
  function railPoints() {
    const g = GAUGE / 2 + 0.036;
    const out: number[] = [];
    for (let x = -TRACK_PIECE / 2; x <= TRACK_PIECE / 2; x += 1) out.push(x, RAIL_TOP, -g, x, RAIL_TOP, g);
    return new Float32Array(out);
  }

  it('keeps the gauge on a curve and leans the rails into it', () => {
    const R = 250;
    const line = new TrackLine(arc(R, 0, Math.PI, 48));
    const p = bendTrackPiece(railPoints(), line, line.length / 2);
    for (let i = 0; i < p.length; i += 6) {
      const d = Math.hypot(p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]);
      expect(d).toBeCloseTo(GAUGE + 0.072, 3);
      // +z rail is the inner one here (curving toward +z): it sits lower.
      expect(p[i + 4]).toBeLessThan(p[i + 1]);
      // Both rails on the circle, the outer one further out.
      expect(Math.hypot(p[i], p[i + 2])).toBeGreaterThan(Math.hypot(p[i + 3], p[i + 5]));
    }
  });

  it('pieces join: the end of one piece is the start of the next', () => {
    const line = bend(250);
    const src = railPoints();
    for (let s0 = 220; s0 < line.length - 12; s0 += TRACK_PIECE) {
      const a = bendTrackPiece(src, line, s0);
      const b = bendTrackPiece(src, line, s0 + TRACK_PIECE);
      const n = a.length;
      for (let k = 0; k < 6; k++) expect(a[n - 6 + k]).toBeCloseTo(b[k], 3);
    }
  });

  it('a vehicle on the bent track has its wheels on the rails', () => {
    const R = 250;
    const line = new TrackLine(arc(R, 0, Math.PI, 48));
    const s = line.length / 2;
    const { bogies } = placeVehicle(line, s, TRAIN_CARS.loco.pivot);
    const rails = bendTrackPiece(railPoints(), line, s);
    for (const b of bogies) {
      // Nearest rail-centre pair to the bogie: its midpoint is under the bogie.
      let best = Infinity;
      for (let i = 0; i < rails.length; i += 6) {
        const mx = (rails[i] + rails[i + 3]) / 2;
        const mz = (rails[i + 2] + rails[i + 5]) / 2;
        best = Math.min(best, Math.hypot(mx - b.x, mz - b.z));
      }
      expect(best).toBeLessThan(0.6); // rail points are a metre apart
    }
  });
});
