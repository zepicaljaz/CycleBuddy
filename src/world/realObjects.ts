import type { CropKind } from '../routes/countryside';
import type { RealObjects } from '../routes/real/objects';
import type { Fields } from './fields';
import type { Hayracks } from './hayracks';
import type { PowerLines } from './powerLines';
import type { SkiLifts } from './skiLifts';
import type { Vineyards } from './vineyards';
import type { WindTurbines } from './windTurbines';

/**
 * Puts what OpenStreetMap maps beside a real road where it is mapped (src/routes/real/objects/,
 * scripts/real-track/objects.mjs): farmland as crop fields, vineyards, hayracks at their outline,
 * power lines tower by tower, wind turbines, ski lifts. Nothing invented: a road where OSM maps no power line
 * has none. The railways go through railway.ts (they level the ground first).
 * Rules: docs/WORLD_OBJECTS.md → "Real roads".
 */

/** What OSM's `crop` tag says grows, in the game's crops; null when it is not one of them. */
export function cropOf(tag: string | null): CropKind | null {
  if (!tag) return null;
  const t = tag.toLowerCase();
  if (/wheat|barley|cereal|grain|rye|oat|triticale|spelt/.test(t)) return 'wheat';
  if (/maize|corn/.test(t)) return 'maize';
  if (/rape|canola/.test(t)) return 'rapeseed';
  if (/sunflower/.test(t)) return 'sunflower';
  if (/grass|hay|meadow|clover|alfalfa|lucerne|fodder/.test(t)) return 'meadow';
  if (/potato|vegetable|beet|onion|carrot|cabbage|soy|bean/.test(t)) return 'plough';
  return null;
}

/** The usual crops of a country's farmland, for fields OSM does not say the crop of. */
export function countryCrops(country: string | null): CropKind[] {
  const c = country ?? '';
  if (/Slovenia|Austria/.test(c)) return ['maize', 'maize', 'wheat', 'meadow', 'plough', 'rapeseed'];
  if (/France/.test(c)) return ['wheat', 'wheat', 'maize', 'sunflower', 'rapeseed', 'plough'];
  if (/Italy/.test(c)) return ['maize', 'maize', 'wheat', 'meadow', 'plough'];
  if (/Spain/.test(c)) return ['wheat', 'wheat', 'sunflower', 'plough'];
  if (/England|Scotland|Wales|United Kingdom/.test(c)) return ['wheat', 'rapeseed', 'meadow', 'meadow', 'plough'];
  if (/Netherlands|Belgium|Germany/.test(c)) return ['maize', 'wheat', 'meadow', 'plough', 'plough'];
  return ['meadow', 'plough', 'wheat'];
}

/** Power line towers by voltage: a 400 kV line's are taller than a 20 kV one's. */
export function towerScale(kv: number | null): number {
  if (kv === null) return 0.9;
  if (kv >= 200) return 1.15;
  if (kv >= 100) return 0.95;
  if (kv >= 30) return 0.75;
  return 0.6;
}

/** The longest edge's direction: fields are ploughed along their length. */
function longAxis(ring: [number, number][]): [number, number] {
  let best = 0;
  let ax = 1;
  let az = 0;
  for (let i = 0; i + 1 < ring.length; i++) {
    const dx = ring[i + 1][0] - ring[i][0];
    const dz = ring[i + 1][1] - ring[i][1];
    const l = Math.hypot(dx, dz);
    if (l > best) {
      best = l;
      ax = dx / l;
      az = dz / l;
    }
  }
  return [ax, az];
}

export function placeRealObjects(
  real: RealObjects,
  o: { fields: Fields; vines: Vineyards; racks: Hayracks; lines: PowerLines; turbines: WindTurbines; lifts: SkiLifts },
): void {
  // Power lines first: their towers keep the fields, vines and racks off their feet.
  for (const l of real.powerLines) o.lines.add(l.towers, towerScale(l.kv));
  for (const l of real.lifts ?? []) o.lifts.add(l, real.liftStations);
  // Turbines face the prevailing westerly.
  for (const t of real.turbines) o.turbines.add(t.x, t.z, Math.PI);
  for (const h of real.hayracks) o.racks.place(h.x, h.z, -h.angle, h.length, h.width);
  for (const v of real.vineyards) {
    let cx = 0;
    let cz = 0;
    for (const [x, z] of v.ring) {
      cx += x;
      cz += z;
    }
    const d = o.vines.downhill(cx / v.ring.length, cz / v.ring.length, 20);
    // Rows run down the slope; on the flat along the parcel's length.
    const [ax, az] = d.slope > 0.04 ? [d.dx, d.dz] : longAxis(v.ring);
    o.vines.plant(v.ring, ax, az);
  }
  const mix = countryCrops(real.country);
  // Nearest parcels first: the world's field budget goes to what the rider sees.
  for (const f of [...real.farmland].sort((a, b) => a.nearest - b.nearest)) {
    const crop = cropOf(f.crop) ?? mix[Math.abs(f.osm) % mix.length];
    const [ax, az] = longAxis(f.ring);
    o.fields.fill(f.ring, ax, az, crop, 12, 200);
  }
}
