import type { Profile, RideCamera, RideMap } from '../storage/types';
import type { TimeOfDay } from '../world/atmosphere';
import type { GraphicsQuality } from '../world/graphics';
import { wornGlasses } from '../world/glasses';
import { wornHelmet } from '../world/helmets';
import { DEFAULT_COLORS, type RiderColors } from '../world/riders';
import { isFirstJersey, settleLook } from './playerKits';

/** The rider record stored on the account: the rider, the look and the preferences. */
export interface AccountProfile {
  name: string;
  weightKg: number;
  /** Optional; older accounts have none. */
  heightCm?: number | null;
  ftp: number;
  difficulty: number;
  colors: RiderColors;
  graphics: GraphicsQuality;
  timeOfDay: TimeOfDay;
  camera: RideCamera;
  map: RideMap;
  updatedAt: string;
}

export type AccountProfileFetch =
  | { signedIn: false }
  | { signedIn: true; profile: AccountProfile | null };

/** Fields compared when deciding whether the account copy needs an update. */
function kitKey(profile: Profile): string {
  const colors = profile.colors;
  return JSON.stringify({
    name: profile.name,
    weightKg: profile.weightKg,
    heightCm: profile.heightCm ?? null,
    ftp: profile.ftp,
    difficulty: profile.difficulty,
    colors: {
      jersey: colors.jersey,
      jerseyAccent: colors.jerseyAccent,
      shorts: colors.shorts,
      helmet: colors.helmet,
      frame: colors.frame,
      frameText: colors.frameText ?? null,
      wheels: colors.wheels,
      shoes: colors.shoes,
      skin: colors.skin,
      bike: colors.bike,
      wheelBrand: colors.wheelBrand ?? colors.bike,
      kit: colors.kit ?? null,
      glasses: wornGlasses(colors.glasses).id,
      glassesFrame: colors.glassesFrame ?? null,
      glassesLens: colors.glassesLens ?? null,
      helmetModel: wornHelmet(colors.helmetModel).id,
    },
    graphics: profile.graphics,
    timeOfDay: profile.timeOfDay,
    camera: profile.camera,
    map: profile.map,
  });
}

/** The numbers and the look a brand-new install shows before anyone saves a rider. */
const STARTER_WEIGHT_KG = 72;
const STARTER_FTP = 230;

function starterLook(colors: RiderColors): boolean {
  return isFirstJersey(colors.kit) && colors.bike === 'montvar' && (colors.wheelBrand ?? colors.bike) === 'montvar';
}

/**
 * `profile` is a new computer's untouched rider, not a change to `other`: a rider who edits their own
 * numbers rarely lands on the starter's weight, FTP and look all at once. server/profile.js has the same rule.
 */
function freshInstall(profile: Profile, other: Profile): boolean {
  if (profile.weightKg !== STARTER_WEIGHT_KG || profile.ftp !== STARTER_FTP || !starterLook(profile.colors)) return false;
  return Number(other.weightKg !== STARTER_WEIGHT_KG) + Number(other.ftp !== STARTER_FTP) + Number(!starterLook(other.colors)) > 1;
}

function asProfile(local: Profile, remote: AccountProfile): Profile {
  return {
    ...local,
    name: remote.name,
    weightKg: remote.weightKg,
    heightCm: remote.heightCm ?? local.heightCm ?? null,
    ftp: remote.ftp,
    difficulty: remote.difficulty,
    colors: settleLook({ ...DEFAULT_COLORS, ...remote.colors }),
    graphics: remote.graphics,
    timeOfDay: remote.timeOfDay,
    camera: remote.camera,
    map: remote.map,
    updatedAt: remote.updatedAt,
  };
}

/**
 * Choose the profile this computer should keep.
 * A computer with no saved profile takes the account's. Otherwise the latest save wins, except that
 * the starter rider of a new computer never replaces a real one.
 */
export function mergeAccountProfile(local: Profile, remote: AccountProfile | null, hadLocal: boolean): { profile: Profile; upload: boolean } {
  if (!remote) return { profile: local, upload: hadLocal };
  const account = asProfile(local, remote);
  if (!hadLocal) return { profile: account, upload: false };
  const own = { ...local, colors: settleLook(local.colors) };
  const keepsOwn = kitKey(own) !== kitKey(account) && !freshInstall(own, account)
    && (freshInstall(account, own) || own.updatedAt > account.updatedAt);
  const profile: Profile = keepsOwn ? { ...own, heightCm: own.heightCm ?? null } : account;
  return { profile, upload: keepsOwn };
}

/** Everything the account stores, except the timestamp, so a resave does not look like a change. */
export function riderRecordKey(profile: Profile): string {
  const body = accountProfileBody(profile);
  body.updatedAt = '';
  return JSON.stringify(body);
}

export function accountProfileBody(profile: Profile): AccountProfile {
  return {
    name: profile.name,
    weightKg: profile.weightKg,
    heightCm: profile.heightCm ?? null,
    ftp: profile.ftp,
    difficulty: profile.difficulty,
    colors: settleLook(profile.colors),
    graphics: profile.graphics,
    timeOfDay: profile.timeOfDay,
    camera: profile.camera,
    map: profile.map,
    updatedAt: profile.updatedAt,
  };
}

/** The account profile, or signed-out when there is no session or the server is down. */
export async function fetchAccountProfile(): Promise<AccountProfileFetch> {
  let res: Response;
  try {
    res = await fetch('/api/profile');
  } catch {
    return { signedIn: false };
  }
  if (res.status === 401 || res.status === 503 || !res.ok) return { signedIn: false };
  const data = (await res.json()) as { profile?: AccountProfile | null };
  return { signedIn: true, profile: data.profile ?? null };
}

/** Write the rider profile onto the signed-in account. Returns the profile the account kept. */
export async function pushAccountProfile(profile: Profile): Promise<AccountProfile | null> {
  try {
    const res = await fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(accountProfileBody(profile)),
    });
    if (res.status === 401) return null;
    if (!res.ok) {
      console.error('Could not save the rider profile to the account.');
      return null;
    }
    const data = (await res.json()) as { profile?: AccountProfile | null };
    return data.profile ?? null;
  } catch (err) {
    console.error(err);
    return null;
  }
}
