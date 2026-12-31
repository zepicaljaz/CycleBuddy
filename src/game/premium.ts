// Who has Premium, and what a rider without it can ride. What is free: `site/offer.ts`.
//
// The locks are built but off: `LOCKS_LIVE` is false, so every real player has everything. On
// localhost a switch in the top bar shows the game as either rider. Before LOCKS_LIVE goes true the
// server has to check Premium too (docs/launch/PRICING.md): these checks run in the browser, and a
// browser can be told anything.
import {
  FREE_ANALYTICS, FREE_BIKES, FREE_CAREER_MONTHS, FREE_CLIMBS, FREE_GLASSES, FREE_HELMETS, FREE_KITS, FREE_LOOPS, FREE_PLANS, FREE_RACES, FREE_ROUTES,
} from '../site/offer';
import { FTP_TEST_PLAN } from '../training/plans';

/** Whether players without Premium meet the locks on the live site. */
export const LOCKS_LIVE = false;

export type PlayAs = 'free' | 'premium';
const KEY = 'cb-play-as';

/** This page runs on the developer's own computer, where the switch shows. */
export function isLocalHost(host: string): boolean {
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.localhost');
}

export const canSwitchPlan = (): boolean => typeof location !== 'undefined' && isLocalHost(location.hostname);

let accountPremium = false;
let playing: PlayAs = 'premium';
if (canSwitchPlan()) {
  try {
    if (localStorage.getItem(KEY) === 'free') playing = 'free';
  } catch {
    // No storage: the switch still works until the page is closed.
  }
}

/** What the account server says about this rider (`premium` in /api/auth/me). */
export function setAccountPremium(on: boolean): void {
  accountPremium = on;
}

export const playAs = (): PlayAs => playing;

export function setPlayAs(as: PlayAs): void {
  playing = as;
  try {
    localStorage.setItem(KEY, as);
  } catch {
    // As above.
  }
}

/** The rule behind `hasPremium`, on its own so a test can read it. */
export function premiumFor(at: { local: boolean; playing: PlayAs; live: boolean; account: boolean }): boolean {
  if (at.local) return at.playing === 'premium';
  return !at.live || at.account;
}

export const hasPremium = (): boolean =>
  premiumFor({ local: canSwitchPlan() || typeof location === 'undefined', playing, live: LOCKS_LIVE, account: accountPremium });

const free = (list: readonly string[], id: string | undefined): boolean => hasPremium() || (!!id && list.includes(id));
const FREE_ROADS: readonly string[] = [...FREE_CLIMBS, ...FREE_ROUTES, ...FREE_LOOPS];

/** A climb, route or loop in Free ride and Training. */
export const roadOpen = (id: string): boolean => free(FREE_ROADS, id);
/** A Hill climb race, by climb id. */
export const raceOpen = (climbId: string): boolean => free(FREE_RACES, climbId);
export const planOpen = (id: string): boolean => id === FTP_TEST_PLAN.id || free(FREE_PLANS, id);
export const analyticsOpen = (page: string): boolean => free(FREE_ANALYTICS, page);
export const kitOpen = (id: string | undefined): boolean => free(FREE_KITS, id);
export const glassesOpen = (id: string | undefined): boolean => free(FREE_GLASSES, id);
export const helmetOpen = (id: string | undefined): boolean => free(FREE_HELMETS, id);
export const brandOpen = (id: string | undefined): boolean => free(FREE_BIKES, id);
/** A Career month: January to March of the first season (`firstYear`) are free. */
export const monthOpen = (month: number, year: number, firstYear: number): boolean => hasPremium() || (year === firstYear && month <= FREE_CAREER_MONTHS);
