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

/** Real climbs open to every account. Ids from src/routes/real/climbs.json. */
export const FREE_CLIMBS = ['vrsic-kranjska-gora', 'alpe-dhuez-bourg-doisans'] as const;
/** The Free ride landscape open to every account (src/routes/regions.ts). */
export const FREE_LANDSCAPE = 'green';
/** Career: the first in-game months of a season are free. The season opens in January. */
export const FREE_CAREER_MONTHS = 3;

/** What a plan includes: true (a tick), false (not in it), or words when it is only a part. */
export type Included = boolean | string;

/** The Free vs Premium comparison on /pricing, in groups. */
export const PLAN_FEATURES: { group: string; rows: { what: string; free: Included; premium: Included }[] }[] = [
  {
    group: 'Ride',
    rows: [
      { what: 'Real climbs', free: 'Vršič and Alpe d’Huez', premium: 'Every climb' },
      { what: 'Real routes', free: false, premium: 'Every route' },
      { what: 'Landscape loops', free: 'Green Hills', premium: 'All four landscapes, both directions' },
    ],
  },
  {
    group: 'Race',
    rows: [
      { what: 'Hill climb races against AI riders', free: 'On the free climbs', premium: 'On every climb' },
      { what: 'Career', free: 'January to March of a season', premium: 'The whole season, and the next' },
    ],
  },
  {
    group: 'Train',
    rows: [
      { what: 'FTP test', free: true, premium: true },
      { what: 'Single workouts', free: true, premium: true },
      { what: 'Training plans', free: false, premium: 'Every plan' },
    ],
  },
  {
    group: 'Analytics',
    rows: [
      { what: 'Rides, overview and climb times', free: true, premium: true },
      { what: 'Fitness, power curve and calendar', free: false, premium: true },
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
  free: ['Vršič and Alpe d’Huez', 'The Green Hills loops', 'January to March of a Career season', 'The FTP test and single workouts'],
  premium: ['Every real climb and real route', 'All four landscapes, both directions', 'The whole Career season, and the next', 'Every training plan and all of Analytics'],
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
