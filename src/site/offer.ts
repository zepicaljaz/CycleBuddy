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
/** Career: the first in-game months of a season are free. The season opens in February. */
export const FREE_CAREER_MONTHS = 2;

/** The Free vs Premium table. `free` is what Free includes; `premium` what Premium adds or includes. */
export const PLAN_ROWS: { what: string; free: string; premium: string }[] = [
  { what: 'Real climbs', free: 'Vršič and Alpe d’Huez', premium: 'All of them' },
  { what: 'Real routes', free: '', premium: 'All of them' },
  { what: 'Landscape loops', free: 'Green Hills', premium: 'All four landscapes, both directions' },
  { what: 'Hill climb races', free: 'On the free climbs', premium: 'Every climb' },
  { what: 'Career', free: 'February and March of a season', premium: 'The whole season, and the next' },
  { what: 'Training', free: 'FTP test and single workouts', premium: 'Every training plan' },
  { what: 'Analytics', free: 'Rides, overview, climb times', premium: 'Fitness, power curve, calendar' },
  { what: 'Trainer, ERG, heart rate, FIT export', free: 'Included', premium: 'Included' },
];
