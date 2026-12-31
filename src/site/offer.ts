/**
 * What the public pages promise: prices, what Free and Premium include, and the business
 * details the legal pages and the footer print. One place, so the pricing table, the hero line,
 * the FAQ and the legal pages never disagree. Decisions and proposals: docs/launch/PRICING.md.
 *
 * The prices here are the PROPOSED ones until the owner confirms them (docs/launch/README.md).
 */

/** True until the business details below are filled in and a lawyer has read Terms and Privacy. Shows a draft notice on every legal page. */
export const LEGAL_DRAFT = true;

/** Printed in the footer and on the legal pages. Placeholders until filled in (Slovenian e-commerce law, ZEPT, asks for all of them). */
export const BUSINESS = {
  name: '[Registered name of the s.p.]',
  address: '[Street, postcode, town], Slovenia',
  email: 'support@yourcyclebuddy.com',
  registrationNo: '[Matična številka]',
  taxNo: '[Davčna številka]',
  vat: 'Not registered for VAT',
  register: 'AJPES, Business Register of Slovenia',
  domain: 'yourcyclebuddy.com',
  /** The out-of-court dispute body the Terms name (Slovenian consumer law asks for one, or for saying there is none). */
  disputeBody: '[Name of the dispute body, or “none”]',
  /** Where the database and the email service keep data (Privacy Policy). */
  dataRegion: '[Region of the database]',
  emailService: '[Name and country of the email service]',
};

/**
 * One launch season price per billing period, kept for as long as the rider stays subscribed, and the
 * regular prices that start on `regularFrom`. The yearly price is always below twelve months, so the
 * page never offers a year that costs more than paying monthly. (PRICING.md's separate founder offer
 * for the first 200 riders is left out until the server can count the places.)
 */
export const PRICE = {
  currency: '€',
  launchMonthly: 4.99,
  launchYearly: 49,
  regularMonthly: 9.99,
  regularYearly: 69,
  regularFrom: '1 May 2027',
  trialDays: 14,
  refundDays: 60,
};

export function money(value: number): string {
  return `${PRICE.currency}${Number.isInteger(value) ? value : value.toFixed(2)}`;
}

/*
 * What the free plan holds, by the game's own ids, decided by the owner on 2026-12-30. The paywall
 * (not built yet) has to lock exactly the rest. tests/site.test.js checks that every id exists and
 * that the words below name it.
 */
/** Real climbs open to every account. Ids from src/routes/real/climbs.json. */
export const FREE_CLIMBS = ['alpe-dhuez-bourg-doisans'] as const;
/** Real routes open to every account (src/routes/real/routeIndex.json). */
export const FREE_ROUTES = ['lake-annecy'] as const;
/** Landscape loops open to every account: Mirror Lake (src/routes/definitions.ts), and four real-road loops (src/routes/real/loopIndex.json). */
export const FREE_LOOPS = ['lake', 'larch-gorge', 'wall-lanes', 'hollow-lake', 'red-mesa'] as const;
/**
 * Hill climb races open to every account: every race (3 km or more, `game/hillClimbs.ts`) on the free
 * climbs, routes and loops above, by climb id. Far sides are Premium, as riding a loop in reverse is.
 */
export const FREE_RACES = ['alpe-dhuez-bourg-doisans', 'hollow-lake-1', 'larch-gorge-1', 'red-mesa-1'] as const;
/** Training plans open to every account (src/training/plans.ts). The FTP test is free too. */
export const FREE_PLANS = ['first-pedals', 'back-to-fitness', 'ftp-builder', 'sweet-spot'] as const;
/** Jerseys (src/game/playerKits.ts), and the makers whose frame and wheels are free (src/world/bikes.ts). */
export const FREE_KITS = ['starter', 'aero', 'melon'] as const;
export const FREE_BIKES = ['montvar', 'corsano'] as const;
/** Glasses (src/world/glasses.ts). Decided 2026-12-31. */
export const FREE_GLASSES = ['cornice'] as const;
/** Helmets (src/world/helmets.ts): the one every rider starts with. Decided 2026-12-31. */
export const FREE_HELMETS = ['classico'] as const;
/** Analytics tabs open to every account (src/analytics/view.ts, AnalyticsPage; 'segments' is Climbs). */
export const FREE_ANALYTICS = ['rides', 'segments', 'calendar'] as const;
/** Career: the first in-game months are free, in a rider's first season only. The season opens in January. */
export const FREE_CAREER_MONTHS = 3;

/** What a plan includes: true (a tick), false (not in it), or words when it is only a part. */
export type Included = boolean | string;

/** The Free vs Premium comparison on /pricing, in groups. */
export const PLAN_FEATURES: { group: string; rows: { what: string; free: Included; premium: Included }[] }[] = [
  {
    group: 'Ride',
    rows: [
      { what: 'Real climbs', free: 'Alpe d’Huez', premium: 'Every climb' },
      { what: 'Real routes', free: 'Lake Annecy', premium: 'Every route' },
      { what: 'Landscape loops', free: 'Mirror Lake, Larch Valley, Wall Lanes, Hollow Lake and Red Canyon', premium: 'Every loop in all four landscapes, both directions' },
    ],
  },
  {
    group: 'Race',
    rows: [
      { what: 'Hill climb races against AI riders', free: 'Alpe d’Huez, Hollow Climb, Larchensattel and Mesa Grade', premium: 'On every climb' },
      { what: 'Career', free: 'Every race in January, February and March of your first season', premium: 'The whole season, and every season after' },
    ],
  },
  {
    group: 'Train',
    rows: [
      { what: 'FTP test', free: true, premium: true },
      { what: 'Training plans', free: 'First Pedal Strokes, Back to Fitness, FTP Builder and Sweet Spot Block', premium: 'Every plan' },
    ],
  },
  {
    group: 'Analytics',
    rows: [
      { what: 'Rides, Climbs and Calendar', free: true, premium: true },
      { what: 'Overview, Fitness and Power', free: false, premium: true },
    ],
  },
  {
    group: 'Bike and kit',
    rows: [
      { what: 'Jerseys', free: 'CycleBuddy, Aero Club and Melon', premium: 'Every jersey' },
      { what: 'Helmets', free: 'Classico', premium: 'Every helmet' },
      { what: 'Glasses', free: 'Cornice', premium: 'Every pair' },
      { what: 'Frames and wheels', free: 'Montvar and Corsano', premium: 'Every frame and wheelset' },
    ],
  },
  {
    group: 'Trainer and data',
    rows: [
      { what: 'Smart trainers over Bluetooth (FTMS and FE-C)', free: true, premium: true },
      { what: 'ERG mode', free: true, premium: true },
      { what: 'Heart rate', free: true, premium: true },
      { what: 'FIT export for Strava and Garmin Connect', free: true, premium: true },
    ],
  },
];

/** The short lists in the two price blocks (homepage and /pricing). Premium's starts "Everything in Free, and". */
export const PLAN_HIGHLIGHTS = {
  free: ['Alpe d’Huez, Lake Annecy and five landscape loops', 'Hill climb races on Alpe d’Huez and three loop climbs', 'January to March of your first Career season', 'Four training plans and the FTP test', 'Analytics: Rides, Climbs and Calendar'],
  premium: ['Every real climb and real route', 'Every landscape loop, both directions', 'The whole Career season, and every season after', 'Every training plan and all of Analytics', 'Every jersey, helmet, frame, wheelset and pair of glasses'],
};

/** How paying works, on /pricing under the comparison. */
export const PRICE_NOTES: { title: string; text: string }[] = [
  { title: `${PRICE.trialDays} days of Premium, free`, text: `Ride all of Premium for ${PRICE.trialDays} days before your first payment.` },
  { title: 'The launch price stays yours', text: `Subscribe before ${PRICE.regularFrom} and keep the launch price for as long as you stay subscribed.` },
  { title: 'Cancel any time', text: 'In your account, whenever you like. Premium stays until the end of the period you paid for; until then it renews automatically.' },
  { title: `${PRICE.refundDays} days to change your mind`, text: `Write to us within ${PRICE.refundDays} days of a payment and we refund it in full.` },
  { title: 'Nothing is lost', text: 'Stop paying and your rides and analytics stay on your account. Your Career season waits where you left it.' },
  { title: 'VAT included, paid through Stripe', text: 'The price you see is the price you pay. Stripe handles the payment; we never see your card.' },
];
