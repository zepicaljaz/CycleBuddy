/**
 * The legal pages: Terms, Privacy, Cookies, Refunds, Health and safety, Credits. Written from the
 * brief in docs/launch/LEGAL.md. They are drafts until LEGAL_DRAFT in offer.ts is switched off,
 * after the business details are filled in and a lawyer has read Terms and Privacy.
 */
import { HELP_SECTIONS } from '../ui/helpContent';
import { BUSINESS, LEGAL_DRAFT, PRICE, money } from './offer';

export interface LegalPage {
  slug: string;
  title: string;
  summary: string;
  updated: string;
  body: () => string;
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
const mail = `<a href="mailto:${BUSINESS.email}">${BUSINESS.email}</a>`;

function who(): string {
  return `<p>CycleBuddy is run by ${esc(BUSINESS.name)}, ${esc(BUSINESS.address)} (registration no. ${esc(BUSINESS.registrationNo)}, tax no. ${esc(BUSINESS.taxNo)}, ${esc(BUSINESS.vat.charAt(0).toLowerCase() + BUSINESS.vat.slice(1))}; ${esc(BUSINESS.register)}). Contact: ${mail}.</p>`;
}

export const LEGAL_PAGES: LegalPage[] = [
  {
    slug: 'terms',
    title: 'Terms of Use',
    summary: 'The rules for using CycleBuddy and what Premium includes.',
    updated: '20 December 2026',
    body: () => `
      <h2>1. Who we are</h2>
      ${who()}
      <h2>2. Your account</h2>
      <p>One account is for one person. Use a real email address and keep your password to yourself. You must be at least 15 years old to create an account; younger riders need a parent’s consent.</p>
      <h2>3. The game</h2>
      <p>The free plan and Premium include what the <a href="/#pricing">pricing table</a> lists. We add and improve roads and modes over time and may change content, but we don’t promise any particular future content.</p>
      <h2>4. Premium</h2>
      <ul>
        <li>Premium is sold and billed through Stripe (Link, LLC) as merchant of record, on its terms of sale. The receipt says “Sold through Link”.</li>
        <li><b>It renews automatically</b> every month or year until you cancel. Cancel any time in your account; Premium stays until the end of the period you paid for.</li>
        <li>A free trial turns into a paid subscription at its end only if you gave a payment method and did not cancel.</li>
        <li>We announce price changes at least 30 days ahead by email, so you can cancel before. Founding riders keep their price for as long as their subscription runs without a gap.</li>
      </ul>
      <h2>5. Refunds</h2>
      <p>See the <a href="/refunds">refund policy</a>: a full refund within ${PRICE.refundDays} days of a payment.</p>
      <h2>6. Right of withdrawal</h2>
      <p>If you live in the EU you can normally withdraw from an online purchase within 14 days. For digital content that right ends once Premium starts, if you asked for it to start at once and confirmed at checkout that you understand this. Our ${PRICE.refundDays}-day refund applies either way.</p>
      <h2>7. Fair use</h2>
      <p>Don’t fake rides or results, attack or overload the service, or sell or share accounts. The source code being visible on GitHub gives no licence to run, copy or sell the game.</p>
      <h2>8. Your rides and data</h2>
      <p>Your rides stay yours. We use them as the <a href="/privacy">Privacy Policy</a> says. You can export them and delete your account at any time.</p>
      <h2>9. Map and terrain data</h2>
      <p>The roads and terrain are built from third-party data under their own licences, listed in the <a href="/credits">Credits</a>.</p>
      <h2>10. Health</h2>
      <p>You ride at your own risk. Read the <a href="/safety">health and safety notice</a>, and set up your trainer as its maker says.</p>
      <h2>11. Availability</h2>
      <p>We do our best to keep CycleBuddy running but can’t promise it is never down. Maintenance can interrupt it.</p>
      <h2>12. Liability</h2>
      <p>Our liability is limited as far as the law allows. It is never limited for intent, gross negligence or injury we cause, and these terms don’t reduce your rights as a consumer.</p>
      <h2>13. Ending your account</h2>
      <p>You can delete your account at any time. We can close an account that breaks these terms, and we tell you why.</p>
      <h2>14. Changes to these terms</h2>
      <p>We announce changes by email and in the game before they apply.</p>
      <h2>15. Law and disputes</h2>
      <p>Slovenian law applies. As a consumer you keep the protection of the law and courts of the country you live in.</p>`,
  },
  {
    slug: 'privacy',
    title: 'Privacy Policy',
    summary: 'What CycleBuddy collects, why, who processes it, and your rights.',
    updated: '21 December 2026',
    body: () => `
      <h2>Who is responsible</h2>
      ${who()}
      <h2>What we collect and why</h2>
      <table class="legal-table">
        <thead><tr><th>Data</th><th>Why</th><th>Legal basis</th></tr></thead>
        <tbody>
          <tr><td>Email, name, password (stored only as a scrypt hash), Google account id if you sign in with Google</td><td>Your account</td><td>Contract</td></tr>
          <tr><td>Weight, height, FTP, kit, settings</td><td>The game: speed on the road, watts per kilo, workouts</td><td>Contract</td></tr>
          <tr><td>Rides: power, cadence, speed, distance, time, climbs</td><td>Saving and analysing your rides</td><td>Contract</td></tr>
          <tr><td>Heart rate</td><td>Shown in your rides and analytics</td><td>Your explicit consent, asked before it is first saved. The game works without it, and you can withdraw consent at any time</td></tr>
          <tr><td>Subscription status (never card details: Stripe holds those)</td><td>Premium access</td><td>Contract</td></tr>
          <tr><td>IP address, browser, device, error reports</td><td>Security, rate limits, fixing bugs</td><td>Legitimate interest</td></tr>
          <tr><td>Usage events (visits, sign-ups, rides, upgrade screens seen)</td><td>Improving the game</td><td>Legitimate interest. Counted on our own server, without cookies or trackers, never sold or used for ads</td></tr>
          <tr><td>Support emails</td><td>Answering you</td><td>Contract or legitimate interest</td></tr>
          <tr><td>Your email address for the weekly email, and when you signed up (you don’t need an account)</td><td>Sending you what is new in the game, once a week</td><td>Your consent, given when you sign up. Withdraw it with the unsubscribe link in any email, or write to us</td></tr>
        </tbody>
      </table>
      <h2>Who processes it for us</h2>
      <p>Vercel (hosting), MongoDB Atlas (database), Stripe and Link, LLC (payments; for the sale itself Stripe acts as an independent controller), Google (only when you use Google sign-in) and our email service. Some are in the United States; transfers there are covered by the EU–US Data Privacy Framework or standard contractual clauses.</p>
      <p>We never sell your data, and there are no ads.</p>
      <h2>How long we keep it</h2>
      <p>For as long as your account exists. If you don’t sign in for 3 years we email you, and delete the account 30 days later unless you sign in. Payment records are kept as long as tax law requires. The weekly email address is kept until you unsubscribe, then deleted.</p>
      <h2>Your rights</h2>
      <p>You can see, correct, export and delete your data, object to how we use it, and withdraw consent for heart rate or the weekly email at any time. Most of this is in the game (Settings and Analytics); for anything else write to ${mail}. We answer within one month.</p>
      <p>You can also complain to the Slovenian Information Commissioner (<a href="https://www.ip-rs.si" rel="noopener">Informacijski pooblaščenec</a>).</p>
      <h2>Children</h2>
      <p>Riders under 15 need a parent’s consent.</p>
      <h2>Security</h2>
      <p>Passwords are hashed, every page is served over HTTPS, and only the owner can open the admin tools, with two-factor sign-in.</p>
      <h2>Changes</h2>
      <p>We announce changes to this policy before they apply.</p>`,
  },
  {
    slug: 'cookies',
    title: 'Cookies',
    summary: 'CycleBuddy uses only what it needs to run. No trackers, no ads.',
    updated: '20 December 2026',
    body: () => `
      <p>CycleBuddy stores only what it needs to work, so there is no cookie banner. There are no advertising or tracking cookies.</p>
      <table class="legal-table">
        <thead><tr><th>What</th><th>Kind</th><th>Why</th></tr></thead>
        <tbody>
          <tr><td>Session</td><td>Cookie, 30 days</td><td>Keeps you signed in</td></tr>
          <tr><td>Rides, settings, Career season, caches</td><td>Storage in your browser</td><td>Rides are kept even if the connection drops; your settings and Career season are remembered</td></tr>
          <tr><td>Visit counts</td><td>None in your browser</td><td>Counted on our own server, without a cookie</td></tr>
          <tr><td>Checkout</td><td>Stripe’s cookies, on Stripe’s pages</td><td>Payment and fraud checks</td></tr>
          <tr><td>Google sign-in</td><td>Google’s cookies, only if you use it</td><td>Signing in</td></tr>
        </tbody>
      </table>
      <p>If we ever add anything that needs your consent, we will ask first, with a “Reject” button as easy to press as “Accept”.</p>`,
  },
  {
    slug: 'refunds',
    title: 'Refunds',
    summary: `A full refund within ${PRICE.refundDays} days of a payment. No questions asked.`,
    updated: '20 December 2026',
    body: () => `
      <p class="legal-lead">Not happy? Write to ${mail} within ${PRICE.refundDays} days of a payment and we refund it in full. No questions asked.</p>
      <ul>
        <li>The refund goes back to the card or account you paid with. Your bank may take a few days to show it.</li>
        <li>After a refund, Premium ends. Your rides and analytics stay on your account.</li>
        <li>To stop future payments without a refund, cancel in your account. Premium stays until the end of the period you paid for.</li>
        <li>Prices: Premium is ${money(PRICE.launchMonthly)} a month or ${money(PRICE.launchYearly)} a year at launch (regular prices ${money(PRICE.regularMonthly)} a month and ${money(PRICE.regularYearly)} a year from ${PRICE.regularFrom}), VAT included. A rider who subscribes at a launch price keeps it for as long as the subscription runs without a break.</li>
      </ul>`,
  },
  {
    slug: 'safety',
    title: 'Health and safety',
    summary: 'Indoor cycling is hard exercise. Read this before your first ride.',
    updated: '20 December 2026',
    body: () => `
      <p class="legal-lead">Indoor cycling is hard exercise. Please read this before your first ride.</p>
      <ul>
        <li>If you have a heart condition or high blood pressure, are pregnant, are recovering from an illness or injury, or are not sure, ask a doctor before you start.</li>
        <li>Stop at once if you feel chest pain, dizziness, unusual shortness of breath or faintness.</li>
        <li>In ERG mode and workouts the trainer sets the resistance. Lower the target or stop pedalling if it is too hard.</li>
        <li>Set up your trainer and bike as the maker says, on a stable floor, with a fan and water within reach.</li>
        <li>Power, heart rate, FTP and calories in the game are estimates, not medical measurements.</li>
      </ul>`,
  },
  {
    slug: 'credits',
    title: 'Credits',
    summary: 'The map, terrain and climb data CycleBuddy is built from, and their licences.',
    updated: '20 December 2026',
    body: () => HELP_SECTIONS.find((s) => s.id === 'credits')?.html.replace(/<h3>/g, '<h2>').replace(/<\/h3>/g, '</h2>') ?? '',
  },
];

export function legalPage(slug: string): LegalPage | undefined {
  return LEGAL_PAGES.find((p) => p.slug === slug);
}

export function legalMain(page: LegalPage): string {
  const draft = LEGAL_DRAFT && page.slug !== 'credits' && page.slug !== 'safety';
  return `
    <article class="legal site-wrap">
      <p class="eyebrow">CycleBuddy</p>
      <h1>${esc(page.title)}</h1>
      <p class="legal-updated">Last updated ${page.updated}</p>
      ${draft ? '<p class="legal-draft"><b>Draft: not in force yet.</b> This page will apply when Premium opens.</p>' : ''}
      <div class="legal-body">${page.body()}</div>
    </article>`;
}
