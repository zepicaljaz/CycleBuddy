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
    summary: 'The rules for using CycleBuddy, what Premium includes, and your rights.',
    updated: '30 December 2026',
    body: () => `
      <p class="legal-lead">These terms are the agreement between you and CycleBuddy. They cover the website, the game, your account and Premium. By creating an account you agree to them. If you don’t agree, please don’t use CycleBuddy.</p>
      <h2>Who we are</h2>
      ${who()}
      <p>In these terms “we” and “us” mean that business, “CycleBuddy” means the website and the game, and “you” means the person using it.</p>
      <h2>Who can use CycleBuddy</h2>
      <ul>
        <li>You must be at least 15 years old to create an account. If you are younger, a parent or guardian must agree first and write to us at ${mail}.</li>
        <li>If you are under 18, ask a parent or guardian before you buy Premium.</li>
        <li>CycleBuddy is for your own personal use. If you want to use it in a gym, a studio, at an event or in any other business, ask us first.</li>
      </ul>
      <h2>What you need</h2>
      <p>You need a compatible smart trainer, a bike, and a current version of Chrome or Edge on a Mac or Windows computer with Bluetooth and an internet connection. CycleBuddy does not run on iPhone, iPad, Safari or Firefox. The equipment and the connection are yours to provide and pay for. The free plan is the best way to check that everything works before you pay.</p>
      <h2>Your account</h2>
      <ul>
        <li>One account is for one person. Don’t share, sell or give it away.</li>
        <li>Give a real email address that you can read. We use it for messages about your account.</li>
        <li>Keep your password to yourself. If you think someone else has used your account, write to us at once.</li>
        <li>You can also sign in with Google. Google’s own terms then apply to that sign-in.</li>
      </ul>
      <h2>The game and its plans</h2>
      <p>The free plan and Premium include what the <a href="/pricing">pricing page</a> lists. We add and improve roads and modes over time. Buy Premium for what is in it today, not for something you hope will come later.</p>
      <p>The roads are models of real roads, built from published climb profiles and open map data. They can differ from the real road and are not for navigation or for planning a ride outside. Riders, teams and races in the game are invented, and CycleBuddy is not connected to any race organiser, team, federation or trainer maker.</p>
      <p>Jerseys, bikes, results, points and other things you get in the game are part of the game. They have no money value and can’t be sold, swapped or paid out.</p>
      <h2>Premium: price and payment</h2>
      <ul>
        <li>Premium is sold and billed through Stripe (Link, LLC) as merchant of record, on its terms of sale. The receipt says “Sold through Link”. These terms cover using the game.</li>
        <li>The price, the billing period and the tax are shown before you pay. Prices on this site include VAT.</li>
        <li>Premium opens as soon as the payment or the free trial is confirmed.</li>
        <li>A free trial turns into a paid subscription at its end only if you gave a payment method and did not cancel. One trial per person.</li>
        <li>If a renewal payment fails, we or Stripe tell you. If it is still unpaid after that, Premium ends and your account goes back to the free plan.</li>
      </ul>
      <h2>Renewal, cancelling and price changes</h2>
      <ul>
        <li><b>Premium renews automatically</b> every month or year until you cancel.</li>
        <li>You can cancel at any time. Premium stays until the end of the period you paid for, and nothing more is charged.</li>
        <li>We announce price changes at least 30 days ahead by email, so you can cancel before the new price starts.</li>
        <li>Riders who subscribe at the launch price keep it for as long as their subscription runs without a break.</li>
        <li>When Premium ends, your rides and results stay on your account. Only the Premium roads and modes lock.</li>
      </ul>
      <h2>Right of withdrawal and refunds</h2>
      <p>If you are a consumer in the EU you can normally withdraw from an online purchase within 14 days, without giving a reason. For digital content that right ends once Premium starts, if you asked for it to start at once and confirmed at checkout that you understand this.</p>
      <p>Whether or not that right still applies, you get a full refund if you ask within ${PRICE.refundDays} days of a payment. How to ask, and a withdrawal form you can use, are on the <a href="/refunds">Refunds</a> page.</p>
      <h2>Fair use</h2>
      <p>Please don’t:</p>
      <ul>
        <li>fake rides, power or results;</li>
        <li>attack, overload or probe the service, or get round its limits or the Premium lock;</li>
        <li>use bots or scripts to copy roads, pictures or data from CycleBuddy in bulk;</li>
        <li>use someone else’s account, or pretend to be someone else;</li>
        <li>use CycleBuddy for anything against the law.</li>
      </ul>
      <p>If you find a security problem, please tell us at ${mail} before you tell anyone else.</p>
      <h2>What belongs to us, and what you may do with it</h2>
      <p>The game, its code, its 3D world, drawings, jerseys, texts, name and logo belong to us or to the people who licensed them to us. While you have an account you may use them to play the game, for yourself. You may not copy, sell, rent or change the game, or build another product from it, unless the law allows it or we agree in writing. The source code being visible on GitHub gives no licence to run, copy or sell it.</p>
      <p>You are welcome to share screenshots and videos of your own rides, also on channels that earn money.</p>
      <p>Map, terrain and climb data come from third parties under their own licences, listed in the <a href="/credits">Credits</a>. Nothing in these terms limits the rights those licences give you.</p>
      <h2>Your rides, files and ideas</h2>
      <p>Your rides stay yours, and so do the ride files you import. You allow us to store and process them so the game can save, show and analyse them for you, and for nothing else. The <a href="/privacy">Privacy Policy</a> says how.</p>
      <p>You can download a ride as a FIT file, or all of them as a backup, under Analytics, Rides. Please keep a copy of rides you care about.</p>
      <p>If you send us an idea or a suggestion, we may use it in the game without paying for it.</p>
      <h2>Other companies’ services</h2>
      <p>Trainers, heart-rate straps, browsers, Google sign-in, Strava, Garmin Connect and the pages of Stripe are run by other companies on their own terms. We are not responsible for how they work.</p>
      <h2>Health and safety</h2>
      <p>Indoor cycling is hard exercise. Read the <a href="/safety">health and safety notice</a> before you ride, ask a doctor if you are not sure, and stop if you feel unwell. Set up your trainer and bike as their makers say. CycleBuddy is a game and a training tool. It gives no medical advice, and its numbers are estimates.</p>
      <h2>Updates, tests and availability</h2>
      <ul>
        <li>CycleBuddy runs in your browser, so you always get the newest version. We update it to fix faults, keep it safe and add to it.</li>
        <li>We may change how the game works for these reasons, at no cost to you. If a change clearly makes Premium worse for you, we tell you ahead by email, and you can end Premium within 30 days and get back the money for the time you have not used.</li>
        <li>Parts marked as a test or beta can have faults.</li>
        <li>We do our best to keep CycleBuddy running but can’t promise it is never down. We announce longer planned work ahead when we can.</li>
      </ul>
      <h2>If something doesn’t work</h2>
      <p>Write to ${mail} and say what happened, on which computer, browser and trainer. The law gives you rights if a digital service is not as promised: we must put it right free of charge and in a reasonable time. If we can’t, you can ask for a lower price or end the contract and get money back.</p>
      <h2>Our liability</h2>
      <p>We are liable without limit for harm we cause on purpose or by gross negligence, for injury or death we cause, and wherever the law does not let us limit it. Your legal rights as a consumer stay as they are.</p>
      <p>Beyond that, as far as the law allows:</p>
      <ul>
        <li>we are not liable for loss that neither of us could expect when you agreed to these terms, for lost profit or business, or for things outside our control, such as a failure of the internet, your trainer or your computer;</li>
        <li>our total liability is limited to what you paid for CycleBuddy in the 12 months before the harm.</li>
      </ul>
      <h2>Ending your account</h2>
      <ul>
        <li>You can stop using CycleBuddy at any time. To delete your account and its data, write to ${mail} from the email address of the account. Cancel Premium first, so that it does not renew.</li>
        <li>We can block or close an account that seriously or repeatedly breaks these terms. We tell you why, and unless the breach is serious we warn you first. If you think we are wrong, answer and we look at it again.</li>
        <li>If we close your account for another reason, or stop CycleBuddy altogether, we tell you at least 30 days ahead, so you can download your rides, and pay back the money for the Premium time you have not used.</li>
        <li>An account nobody has signed in to for 3 years can be deleted, after a warning by email. See the <a href="/privacy">Privacy Policy</a>.</li>
      </ul>
      <h2>Changes to these terms</h2>
      <p>We may change these terms when the game, our costs, our suppliers or the law change. We tell you by email or in the game at least 30 days before a change that matters to you, unless the law needs it sooner. If you don’t agree, you can end your account before it applies and get back the money for the Premium time you have not used.</p>
      <h2>Law, complaints and disputes</h2>
      <ul>
        <li>Slovenian law applies. If you are a consumer, you also keep the protection of the law of the country you live in, and you can go to the courts there.</li>
        <li>Please write to ${mail} first. Most things can be solved that way. We answer a complaint within 8 days.</li>
        <li>If we can’t agree, a consumer can turn to an out-of-court dispute body. The one we recognise: ${esc(BUSINESS.disputeBody)}. The list of these bodies is on <a href="https://www.gov.si/en/topics/resolution-of-consumer-disputes/" rel="noopener">gov.si</a>.</li>
      </ul>
      <h2>The small print</h2>
      <p>If one part of these terms is not valid, the rest still applies. If we don’t act on a breach at once, we can still act on it later. We may pass this agreement on to a business that takes over CycleBuddy; we tell you before, and your rights stay the same. You can save or print this page at any time.</p>`,
  },
  {
    slug: 'privacy',
    title: 'Privacy Policy',
    summary: 'What CycleBuddy collects, why, who processes it, how long it is kept, and your rights.',
    updated: '30 December 2026',
    body: () => `
      <p class="legal-lead">In short: we keep what the game needs to work, we show no ads, and we never sell your data. Heart rate is saved only if you agree.</p>
      <h2>Who is responsible</h2>
      ${who()}
      <p>That business is the controller of your data under the EU’s General Data Protection Regulation (GDPR). For anything about your data, write to ${mail}.</p>
      <h2>What we collect and why</h2>
      <table class="legal-table">
        <thead><tr><th>Data</th><th>Why</th><th>Legal basis</th></tr></thead>
        <tbody>
          <tr><td>Email, name, password (stored only as a scrypt hash), when the account was made</td><td>Your account and messages about it</td><td>Contract</td></tr>
          <tr><td>If you sign in with Google: your Google account id, name and email. We never see your Google password</td><td>Signing you in</td><td>Contract</td></tr>
          <tr><td>Sign-in sessions</td><td>Keeping you signed in</td><td>Contract</td></tr>
          <tr><td>Weight, height (if you give it), FTP, bike, jersey and game settings</td><td>The game: speed on the road, watts per kilo, workouts</td><td>Contract</td></tr>
          <tr><td>Rides: power, cadence, speed, distance, height and gradient for each second, date and time, route, climb times, race and workout results, and ride files you import</td><td>Saving and analysing your rides</td><td>Contract</td></tr>
          <tr><td>Heart rate</td><td>Shown in your rides and analytics</td><td>Your explicit consent, asked before it is first saved. The game works without it, and you can withdraw consent at any time</td></tr>
          <tr><td>Premium: plan, status, renewal date and Stripe’s customer number (never card details: Stripe holds those)</td><td>Opening Premium, refunds, accounts</td><td>Contract, and the law on tax and accounting</td></tr>
          <tr><td>IP address, browser and time of a request</td><td>Security, stopping sign-in attacks, finding faults</td><td>Legitimate interest: keeping the service safe and working</td></tr>
          <tr><td>What you write to us</td><td>Answering you</td><td>Contract, or legitimate interest if you have no account</td></tr>
          <tr><td>Your email address for the weekly email, and when and to what wording you signed up (you don’t need an account)</td><td>Sending you what is new in the game, once a week</td><td>Your consent, given when you sign up. Withdraw it with the unsubscribe link in any email, or write to us</td></tr>
        </tbody>
      </table>
      <p>The data comes from you, from your trainer and heart-rate strap while you ride, and from Google if you sign in with it. An account needs a name and an email, and the game needs a weight and an FTP to work out your speed. Everything else is up to you.</p>
      <h2>What we don’t collect</h2>
      <ul>
        <li>No location. You ride a road in the game; we never ask where you are.</li>
        <li>No advertising ids, and no analytics or advertising trackers.</li>
        <li>No card or bank numbers.</li>
        <li>Your Career season is kept only in your browser, not on our server.</li>
      </ul>
      <h2>Heart rate</h2>
      <p>Heart rate says something about your health, so the law protects it more. We save it only with your explicit consent, use it only to show it to you, and never share it. If you change your mind, write to ${mail} and we stop saving it and delete what is stored. Rides saved before that keep everything else.</p>
      <h2>Who gets your data</h2>
      <p>We never sell your data. These companies process it, each only for its own part:</p>
      <table class="legal-table">
        <thead><tr><th>Company</th><th>What for</th><th>Where</th></tr></thead>
        <tbody>
          <tr><td>Vercel</td><td>Running the website and the server</td><td>USA and other regions</td></tr>
          <tr><td>MongoDB Atlas</td><td>The database: accounts and rides</td><td>${esc(BUSINESS.dataRegion)}</td></tr>
          <tr><td>Stripe and Link, LLC</td><td>Selling Premium, payments, tax and fraud checks. For the sale they decide themselves how data is used, under Stripe’s privacy policy</td><td>EU and USA</td></tr>
          <tr><td>Google</td><td>Google sign-in, and the site’s fonts. Your browser loads the fonts, and the sign-in button on the public pages, from Google, which then sees your IP address and browser</td><td>EU and USA</td></tr>
          <tr><td>Our email service</td><td>Messages about your account and the weekly email</td><td>${esc(BUSINESS.emailService)}</td></tr>
        </tbody>
      </table>
      <p>We also give data to an authority or a court when the law makes us, and to advisers such as an accountant when they need it. If someone takes over CycleBuddy, your data can go with it under the same promises, and we tell you before.</p>
      <h2>Data outside the EU</h2>
      <p>Some of these companies are in the United States. Data goes there under the EU–US Data Privacy Framework if the company is certified for it, or otherwise under the European Commission’s standard contractual clauses. Write to us if you want to know which one applies or to see the clauses.</p>
      <h2>How long we keep it</h2>
      <table class="legal-table">
        <thead><tr><th>Data</th><th>Kept</th></tr></thead>
        <tbody>
          <tr><td>Account, rider and rides</td><td>As long as your account exists. A ride you delete is removed at once</td></tr>
          <tr><td>An account nobody signs in to</td><td>After 3 years we email you, and delete it 30 days later unless you sign in</td></tr>
          <tr><td>Sign-in sessions</td><td>30 days, or until you sign out</td></tr>
          <tr><td>Heart rate</td><td>Until you withdraw consent, or delete the ride or the account</td></tr>
          <tr><td>Weekly email address</td><td>Until you unsubscribe</td></tr>
          <tr><td>Messages to us</td><td>2 years after the last one</td></tr>
          <tr><td>Payment records</td><td>As long as tax law requires</td></tr>
          <tr><td>Technical logs</td><td>As long as our hosting company keeps them for security, usually a few days or weeks</td></tr>
        </tbody>
      </table>
      <p>When we delete something, copies in backups go when those backups are replaced.</p>
      <h2>Your rights</h2>
      <ul>
        <li><b>See</b> your data and get a copy of it.</li>
        <li><b>Correct</b> it. Your weight, height and FTP are in Settings.</li>
        <li><b>Delete</b> it: one ride under Analytics, or the whole account by writing to us.</li>
        <li><b>Take it with you</b>: download any ride as a FIT file, or all of them as a backup, under Analytics, Rides.</li>
        <li><b>Limit</b> how we use it while a question about it is open.</li>
        <li><b>Object</b> to use based on legitimate interest.</li>
        <li><b>Withdraw consent</b> for heart rate or the weekly email at any time. What was done before stays lawful.</li>
      </ul>
      <p>Write to ${mail}. It costs nothing, and we answer within one month. We may ask you to write from the email address of your account, so that nobody else gets your data.</p>
      <p>You can also complain to the Slovenian Information Commissioner (<a href="https://www.ip-rs.si" rel="noopener">Informacijski pooblaščenec</a>) or to the data protection authority of the country you live or work in.</p>
      <h2>No automatic decisions</h2>
      <p>The game works out numbers from your rides, such as your FTP or your place in a race against AI riders. They only matter in the game. We make no automatic decisions about you that have legal or similar effects.</p>
      <h2>Children</h2>
      <p>CycleBuddy is not made for children. Riders under 15 need the consent of a parent or guardian, who can write to ${mail} to give it, take it back, or have the data deleted. If we learn that a younger child has an account without it, we delete the account.</p>
      <h2>Security</h2>
      <p>Passwords are stored only as a hash, every page is served over HTTPS, sign-in attempts are limited, and each account can open only its own rides. No service is ever perfectly safe. If something happens that puts your data at high risk, we tell you without delay, and we report it to the Information Commissioner within 72 hours where the law asks for it.</p>
      <h2>Emails from us</h2>
      <p>We write to you about your account, your payments and changes to these pages. You can’t switch those off while you have an account. The weekly email is separate: you get it only if you signed up for it.</p>
      <h2>Links to other sites</h2>
      <p>Our pages link to sites such as Strava, Garmin Connect and the sources in the Credits. Their own privacy policies apply there.</p>
      <h2>Changes</h2>
      <p>We change this policy when the game or the law changes. The date at the top shows the last change, and we announce changes that matter to you by email or in the game before they apply. If we want to use your data for something new that needs your consent, we ask first.</p>`,
  },
  {
    slug: 'cookies',
    title: 'Cookies',
    summary: 'The one cookie CycleBuddy sets, what it keeps in your browser, and how to remove it.',
    updated: '30 December 2026',
    body: () => `
      <p class="legal-lead">CycleBuddy has one cookie of its own: the one that keeps you signed in. There are no advertising or analytics cookies.</p>
      <h2>What cookies and browser storage are</h2>
      <p>A cookie is a small text a website saves in your browser and gets back on your next visit. Browser storage is similar, but stays on your computer and is not sent along with every page. We use both only for things you asked for, such as staying signed in or keeping a ride safe. The law does not ask for consent for that, so there is no cookie banner.</p>
      <h2>Our cookie</h2>
      <table class="legal-table">
        <thead><tr><th>Name</th><th>Why</th><th>How long</th></tr></thead>
        <tbody>
          <tr><td>cb_session</td><td>Keeps you signed in. Set when you sign in; scripts on the page can’t read it</td><td>30 days, or until you sign out</td></tr>
        </tbody>
      </table>
      <h2>Storage in your browser</h2>
      <table class="legal-table">
        <thead><tr><th>Name</th><th>Why</th><th>How long</th></tr></thead>
        <tbody>
          <tr><td>cyclebuddy (database)</td><td>Your rider, your rides, and the ride in progress, so nothing is lost if the connection drops</td><td>Until you sign out</td></tr>
          <tr><td>cyclebuddy-career</td><td>Your Career season. It is kept only here</td><td>Until you sign out</td></tr>
          <tr><td>cb-owner, cb-synced-ride-ids</td><td>Which account the rides belong to, and which are already saved on it</td><td>Until you sign out</td></tr>
          <tr><td>cb-sound, cb-pro-race</td><td>Your sound settings and your last Pro race choices</td><td>Until you clear them</td></tr>
          <tr><td>cb-tutorial</td><td>How far you are in the tutorial, so it goes on after a reload</td><td>Until the tutorial ends, or you sign out</td></tr>
          <tr><td>cb-local-rides-cleared, cb-descent-efforts-cleared</td><td>Remember that a one-time clean-up of old data is done</td><td>Until you clear them</td></tr>
          <tr><td>cb-plan</td><td>Opens the training plan you picked on the website</td><td>Until the game opens it, or you close the tab</td></tr>
        </tbody>
      </table>
      <h2>Other companies</h2>
      <table class="legal-table">
        <thead><tr><th>Who</th><th>When</th><th>Why</th></tr></thead>
        <tbody>
          <tr><td>Google sign-in</td><td>The button is loaded with our public pages. Google can set or read its own cookies when it loads and when you use it</td><td>Signing in with Google</td></tr>
          <tr><td>Google Fonts</td><td>On every page. It sets no cookies, but Google sees your IP address</td><td>The typefaces of the site</td></tr>
          <tr><td>Stripe</td><td>Only on Stripe’s own pages, when you pay</td><td>Payment and fraud checks</td></tr>
        </tbody>
      </table>
      <p>Their own policies say more: <a href="https://policies.google.com/technologies/cookies" rel="noopener">Google</a>, <a href="https://stripe.com/legal/cookies-policy" rel="noopener">Stripe</a>.</p>
      <h2>How to remove them</h2>
      <p>Signing out removes our cookie, and your rides, rider and Career season from this browser. Rides saved on your account come back when you sign in again. <b>A Career season does not</b>, because it is kept only in the browser.</p>
      <p>You can also delete or block cookies and site data in your browser’s settings, under privacy. If you block them for CycleBuddy, you can’t sign in and rides can’t be kept on your computer.</p>
      <h2>If this changes</h2>
      <p>If we ever add something that needs your consent, we ask first, with a “Reject” button as easy to press as “Accept”, and list it here. Questions: ${mail}. What we do with your data in general is in the <a href="/privacy">Privacy Policy</a>.</p>`,
  },
  {
    slug: 'refunds',
    title: 'Refunds',
    summary: `A full refund within ${PRICE.refundDays} days of a payment. No questions asked.`,
    updated: '30 December 2026',
    body: () => `
      <p class="legal-lead">Not happy? Write to ${mail} within ${PRICE.refundDays} days of a payment and we refund it in full. No questions asked.</p>
      <ul>
        <li>The refund goes back to the card or account you paid with. Your bank may take a few days to show it.</li>
        <li>After a refund, Premium ends. Your rides and analytics stay on your account.</li>
        <li>To stop future payments without a refund, cancel in your account. Premium stays until the end of the period you paid for.</li>
        <li>Prices: Premium is ${money(PRICE.launchMonthly)} a month or ${money(PRICE.launchYearly)} a year at launch (regular prices ${money(PRICE.regularMonthly)} a month and ${money(PRICE.regularYearly)} a year from ${PRICE.regularFrom}), VAT included. A rider who subscribes at a launch price keeps it for as long as the subscription runs without a break.</li>
      </ul>
      <h2>Withdrawing from a purchase in the EU</h2>
      <p>Consumers in the EU normally have 14 days to withdraw from an online purchase (see the <a href="/terms">Terms</a>). Any clear message to ${mail} is enough. You can use this form, but you don’t have to:</p>
      <blockquote class="legal-form">
        <p>To: ${esc(BUSINESS.name)}, ${esc(BUSINESS.address)}, ${BUSINESS.email}</p>
        <p>I withdraw from my contract for CycleBuddy Premium.</p>
        <p>Ordered on: …<br />My name: …<br />My address: …<br />Email of my account: …<br />Date: …</p>
      </blockquote>
      <p>We confirm by email that we got it, and the money goes back the way you paid within 14 days.</p>`,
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

/** Numbers the headings of a long page and lists them at its top, each a link to its section. */
function withContents(body: string): string {
  const titles: string[] = [];
  const numbered = body.replace(/<h2>(.*?)<\/h2>/g, (_, title: string) => `<h2 id="s${titles.push(title)}">${titles.length}. ${title}</h2>`);
  if (titles.length < 8) return body;
  return `<nav class="legal-toc" aria-label="On this page"><ol>${titles.map((title, i) => `<li><a href="#s${i + 1}">${title}</a></li>`).join('')}</ol></nav>${numbered}`;
}

export function legalMain(page: LegalPage): string {
  const draft = LEGAL_DRAFT && page.slug !== 'credits' && page.slug !== 'safety';
  return `
    <article class="legal site-wrap">
      <p class="eyebrow">CycleBuddy</p>
      <h1>${esc(page.title)}</h1>
      <p class="legal-updated">Last updated ${page.updated}</p>
      ${draft ? '<p class="legal-draft"><b>Draft: not in force yet.</b> This page will apply when Premium opens.</p>' : ''}
      <div class="legal-body">${page.slug === 'credits' ? page.body() : withContents(page.body())}</div>
    </article>`;
}
