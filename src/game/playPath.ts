/**
 * The paths of the game screens under /play, one per place the rider can be sent a link to:
 *
 *   /play                                    home, and every screen without a path of its own
 *   /play/career                             Career
 *   /play/hill-climb                         Hill climb race
 *   /play/free-ride                          Free ride: the landscape cards
 *   /play/free-ride/<category>               Free ride: one list (real-climbs, real-routes, green-hills, ...)
 *   /play/training                           Training plans
 *   /play/training/<plan>                    one plan
 *   /play/training/<plan>/road               Training: the road for the chosen workout
 *   /play/training/<plan>/road/<list>        Training: the roads of one list (a landscape, real-climbs, real-routes)
 *   /play/bike-and-kit                       Bike and kit, whichever part is open
 *
 * Pure, so `playPath.test.ts` can check it without the app. `app.ts` owns the history calls.
 */
import { freeCategoryFromSlug, freeCategorySlug } from '../routes/regions';

export type PlayScreen = 'home' | 'career' | 'race' | 'free' | 'plans' | 'plan' | 'train-route' | 'garage';

/** Where the rider is, as far as the path can say. */
export interface PlayView {
  screen: PlayScreen;
  /** Free ride: the open category id (a landscape id, `real` or `real-routes`), or null for the cards. */
  freeRegion: string | null;
  /** Training: the plan the path names. */
  plan: string | null;
  /** Training: the list id the path names (a landscape, `real` or `real-routes`). */
  trainRegion: string | null;
}

const HOME: PlayView = { screen: 'home', freeRegion: null, plan: null, trainRegion: null };

/** The path of a screen. `plan` and the regions only count on the screens that use them. */
export function playPath(view: { screen: string; freeRegion?: string | null; plan?: string | null; trainRegion?: string | null }): string {
  switch (view.screen) {
    case 'career':
      return '/play/career';
    case 'race':
      return '/play/hill-climb';
    case 'free': {
      const slug = view.freeRegion ? freeCategorySlug(view.freeRegion) : null;
      return slug ? `/play/free-ride/${slug}` : '/play/free-ride';
    }
    case 'plans':
      return '/play/training';
    case 'plan':
      return view.plan ? `/play/training/${encodeURIComponent(view.plan)}` : '/play/training';
    case 'train-route': {
      if (!view.plan) return '/play/training';
      const base = `/play/training/${encodeURIComponent(view.plan)}/road`;
      const slug = view.trainRegion ? freeCategorySlug(view.trainRegion) : null;
      return slug ? `${base}/${slug}` : base;
    }
    case 'garage':
      return '/play/bike-and-kit';
    default:
      return '/play';
  }
}

/** The screen a path opens. A path it does not know opens home. */
export function parsePlayPath(pathname: string): PlayView {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] !== 'play') return HOME;
  const [, section, a, b, c] = parts;
  if (section === 'career' && !a) return { ...HOME, screen: 'career' };
  if (section === 'hill-climb' && !a) return { ...HOME, screen: 'race' };
  if (section === 'bike-and-kit' && !a) return { ...HOME, screen: 'garage' };
  if (section === 'free-ride' && !b) {
    if (!a) return { ...HOME, screen: 'free' };
    const id = freeCategoryFromSlug(a);
    return id ? { ...HOME, screen: 'free', freeRegion: id } : { ...HOME, screen: 'free' };
  }
  if (section === 'training') {
    if (!a) return { ...HOME, screen: 'plans' };
    const plan = safeDecode(a);
    if (!b) return { ...HOME, screen: 'plan', plan };
    if (b === 'road' && parts.length <= 5) {
      return { ...HOME, screen: 'train-route', plan, trainRegion: c ? freeCategoryFromSlug(c) : null };
    }
    return { ...HOME, screen: 'plan', plan };
  }
  return HOME;
}

function safeDecode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}
