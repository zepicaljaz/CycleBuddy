import { makeBikeParams, steadySpeed } from '../physics/cycling';
import type { ClimbEffort, StorageProvider } from '../storage/types';

/**
 * Climb times that were really ridden downhill. Reversed Career stages used to time each named
 * climb from its summit to its foot and save that under the climb's id, so a descent stood as the
 * climb's best time. Rides do not record their direction, but a descent gives itself away: up any
 * climb a rider is slower than on the flat at the same power, even in a full draft. A time faster
 * than that was ridden down. Domen asked for those times to be deleted (2026-12-18).
 */

/** The most shelter a rider gets in a bunch (physics/cycling.ts caps the group draft here). */
const FULL_DRAFT = 0.45;
/** Room for riding in on momentum and for the sums being rough. */
const MARGIN = 1.1;

/** True when a saved climb time can only have been ridden downhill. Times without a length are kept. */
export function isDescentEffort(e: Pick<ClimbEffort, 'lengthM' | 'timeSec' | 'avgPower' | 'wkg'>): boolean {
  if (!e.lengthM || !(e.timeSec > 0)) return false;
  const speed = e.lengthM / e.timeSec;
  const power = Math.max(0, e.avgPower || 0);
  const mass = power > 0 && e.wkg > 0 ? Math.min(120, Math.max(40, power / e.wkg)) : 72;
  const flat = steadySpeed(power, 0, makeBikeParams(mass), 0, FULL_DRAFT);
  return speed > flat * MARGIN;
}

/**
 * Deletes every descent saved as a climb time on this computer. Returns the rides they belonged
 * to, so the caller can save those rides to the account again without them.
 */
export async function removeDescentEfforts(storage: StorageProvider): Promise<string[]> {
  const rides = new Set<string>();
  for (const e of await storage.listClimbEfforts()) {
    if (!isDescentEffort(e)) continue;
    await storage.deleteClimbEffort(e.id);
    rides.add(e.rideId);
  }
  return [...rides];
}
