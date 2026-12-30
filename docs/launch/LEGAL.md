# Legal pages and notices

What each page must say. This is a brief for writing the pages, **not legal advice**: have a
lawyer read the finished Terms and Privacy Policy once. All pages must be **live before the
paywall takes money**; Stripe's Managed Payments review looks at them too.

The business: a Slovenian *normirani s.p.*, not registered for VAT. Slovenian law applies.
Language: English first; consider Slovenian versions, since a Slovenian business selling to
Slovenian consumers is expected to offer Slovenian.

## Where it stands (2026-12-30)

Terms, Privacy, Cookies and Refunds are written in full (`src/site/legal.ts`), after checking
which topics Rouvy's pages cover. The wording is our own. They stay marked as drafts
(`LEGAL_DRAFT` in `src/site/offer.ts`). Before that is switched off:

**Fill in** (`BUSINESS` in `offer.ts`): name, address, registration and tax number; the database
region; the email service; the out-of-court dispute body, or "none" (Slovenian traders must name
the one they recognise on the website and in the terms, see
[gov.si](https://www.gov.si/en/topics/resolution-of-consumer-disputes/)).

**Build**, because the pages promise it and the game does not do it yet:

- Asking for consent before heart rate is first saved. Today it is saved without asking.
- The health notice before the first ride.
- The unsubscribe link and the confirmation email of the weekly email.
- Deleting accounts after 3 years without a sign-in, with the warning email.
- Premium itself: checkout wording, cancelling in the account, renewal and price emails.
- The EU withdrawal function ("withdrawal button", Directive 2023/2673, since 2026-06-19): check
  whether Stripe's Managed Payments, as the seller, provides it, or we must.

Accounts are deleted by hand, on a request by email: the pages say so. When Settings → Account
can do it, change Terms ("Ending your account") and Privacy ("Your rights").

**Decide with the lawyer:** the liability limit (what was paid in the last 12 months), keeping
support emails for 2 years, answering complaints within 8 days, 30 days' notice of changes.

**Google:** the fonts, and the sign-in button on every public page, load from Google before a
visitor does anything. Privacy and Cookies say so. Serving the fonts ourselves and loading the
button only when the sign-in window opens would remove it, and make "no cookie banner" safer.

**Usage events** are not built, so the pages say there are no analytics. Add them to Privacy and
Cookies in the same pull request that builds them.

## Pages

| Page | URL (proposed) | Linked from |
|---|---|---|
| Terms of Use | `/terms` | Footer, sign-up, checkout button |
| Privacy Policy | `/privacy` | Footer, sign-up |
| Cookies | `/cookies` | Footer |
| Refunds | `/refunds` | Footer, pricing page |
| Business details (imprint) | `/about` or in the footer itself | Footer, every page |
| Credits | the in-game Credits screen, plus `/credits` on the site | Footer, home screen |
| Health and safety | shown before the first ride; also `/safety` | First ride, Terms |

## Business details (imprint)

Required on the website for a business offering services online (Slovenian e-commerce law,
ZEPT). Put them in the footer of every page:

- The s.p.'s full registered name
- Address
- Email (a support address, see [OPERATIONS.md](OPERATIONS.md))
- Registration number (*matična številka*) and the register (AJPES)
- Tax number (*davčna številka*), with "not registered for VAT"

## Terms of Use

Because of Managed Payments, the **sale** is between the player and Stripe's company (Link,
LLC), on their terms. Our Terms cover **using the game and what Premium includes**. Read
Link's buyer terms when setting up and keep ours consistent with them (refunds, withdrawal).

Sections:

1. **Who we are:** business details, contact.
2. **Accounts:** one person per account; keep the password safe; true email. **Minimum age
   15** (the age of digital consent in Slovenia, ZVOP-2); younger only with a parent's consent.
3. **The game:** what Free includes, what Premium includes (link the pricing page). Content
   can change over time; we don't promise any specific future content.
4. **Premium subscription:**
   - Sold and billed through Stripe (Link, LLC) as merchant of record.
   - **Renews automatically** every month or year until cancelled.
   - Cancel any time; Premium stays until the end of the paid period.
   - Trial: what happens at its end (converts to paid only if a card was given and the player
     didn't cancel).
   - **Price changes:** announced at least 30 days ahead by email; the player can cancel
     before. Founding riders keep their price while the subscription runs without a gap.
5. **Refunds:** see the Refunds page.
6. **Right of withdrawal (14 days, EU consumers):** for digital content the right ends once
   the player starts using Premium, **only if** they agreed to that and acknowledged it at
   checkout and got a confirmation. Checkout needs a checkbox:
   *"I want Premium to start now and understand that I lose my 14-day right of withdrawal
   once it starts."* Check whether Stripe Checkout under Managed Payments already handles this.
7. **Fair use:** no cheating or faking rides, no attacking or overloading the service, no
   reselling accounts. The source code being visible on GitHub gives no licence to run or sell
   it (see [OPERATIONS.md](OPERATIONS.md) → "Repository licence").
8. **Your data and rides:** they stay yours; we use them as the Privacy Policy says. Players
   can export and delete them.
9. **Map and terrain data:** comes from third parties under their licences (link Credits).
10. **Health:** link the health notice. The player rides at their own risk and follows the
    trainer maker's instructions.
11. **Availability:** best effort, no guarantee of uptime; maintenance can happen.
12. **Liability:** limited as far as law allows. Never excluded for intent, gross negligence,
    or injury caused by us, and consumer rights are not reduced.
13. **Ending the account:** the player can delete it any time; we can close accounts that
    break these Terms, with a reason.
14. **Changes to the Terms:** announced by email and in the game in advance.
15. **Law and disputes:** Slovenian law; consumers keep the protection of their own country's
    law and courts. (The EU online dispute resolution (ODR) platform closed in 2025, so no ODR
    link is needed. Check this when writing.)

## Privacy Policy (GDPR)

1. **Controller:** the s.p., business details, contact email.
2. **What we collect and why:**

| Data | Why | Legal basis |
|---|---|---|
| Email, name, password hash, Google account id (Google sign-in) | The account | Contract |
| Profile: weight, height, FTP, kit, settings | The game: physics, W/kg, training | Contract |
| Rides: power, cadence, speed, distance, time, climbs, career progress | Saving and analysing rides | Contract |
| **Heart rate** | Shown in rides and analytics | **Explicit consent** (health data, GDPR art. 9). Ask before the first HR strap is saved; the game works without it |
| Subscription status (no card data; Stripe has that) | Premium access | Contract |
| IP address, browser, device, error reports | Security, rate limits, fixing bugs | Legitimate interest |
| Usage events (visits, sign-ups, rides, paywall views) | Improving the game, the funnel | Legitimate interest; cookie-free, not sold, not used for ads |
| Support emails, survey answers | Answering the player | Contract / legitimate interest |
| Email address for the weekly email, sign-up date (no account needed) | The weekly email about what is new | Consent, given on sign-up; withdrawn by the unsubscribe link or by email. Kept until unsubscribed, then deleted |

3. **Who processes it for us:** Vercel (hosting, USA), MongoDB Atlas (database; give the
   region), Stripe / Link, LLC (payments, as an independent controller for the sale), Google
   (only if the player uses Google sign-in), the email service, Hostinger (if used). Transfers
   to the USA are covered by the EU–US Data Privacy Framework or standard contractual clauses.
   Check each provider's status when writing.
4. **We never sell data** and show no ads.
5. **How long we keep it:** while the account exists. Accounts inactive for (proposed)
   3 years: warn by email, then delete. Payment records: as long as tax law requires (Stripe
   keeps the invoices).
6. **Rights:** access, correction, deletion, export (portability), objection, withdrawing
   consent (HR) at any time. We answer **within one month**. How: in the game (Settings →
   Account) or by email.
7. **Complaints:** the Slovenian Information Commissioner (*Informacijski pooblaščenec*,
   www.ip-rs.si).
8. **Children:** under 15 only with a parent's consent.
9. **Security:** passwords hashed (scrypt), HTTPS, owner-only admin with two-factor login.
10. **Changes:** announced in advance.

## Cookies

Aim: **only necessary storage, so no cookie banner is needed.**

| What | Kind | Purpose |
|---|---|---|
| Session cookie | Cookie, 30 days | Keeps you signed in (necessary) |
| Local storage: rides, settings, caches | Browser storage | Rides saved even when offline, your settings (necessary for the service you asked for) |
| Analytics | **None in the browser**: events counted on our server, no cookie, no tracker | Funnel numbers |
| Stripe Checkout | Stripe's cookies on Stripe's pages | Payment and fraud checks |
| Google sign-in | Google's cookies, only when used | Sign-in |

If a third-party tracker (Google Analytics, Meta Pixel, ad pixels) is ever added, a consent
banner with an equal "Reject" button becomes required first.

## Refunds

**Proposed policy:** a full refund of the last payment if asked **within 60 days** of it, no
questions asked (Stripe Managed Payments requires refunds to be possible for 60 days anyway).
After a refund, Premium ends. Asked by email or through the support page; done in the Stripe
dashboard. Plain wording on the page, e.g.:

> Not happy? Write to us within 60 days of a payment and we'll refund it in full. No questions.

## Health and safety notice

Shown once before the first ride (the player taps "I understand"; store the date on the
account), and reachable from Help and the Terms.

Must say, in plain words:

- Indoor cycling is hard exercise. If you have a heart condition, high blood pressure, are
  pregnant, are recovering from an illness or injury, or are unsure, ask a doctor first.
- Stop at once if you feel chest pain, dizziness, unusual breathlessness or faintness.
- In ERG mode and workouts the trainer sets the resistance; lower it or stop pedalling if it
  is too hard.
- Set up the trainer and bike as the maker says, on a stable floor, with enough cooling and
  water.
- Power, heart rate, FTP and calories in the game are estimates, not medical measurements.

## Credits

The in-game Credits screen already lists map, terrain and land-cover data with licences.
OpenStreetMap's ODbL needs that attribution **visible to players**, so also link it from the
website footer. Keep it in step with `ATTRIBUTION.md`.

## Checkout wording

Next to the buy button:

- "Renews every month at €X until you cancel. Cancel any time."
- The withdrawal checkbox (above), unless Stripe Checkout already shows an equivalent.
- Links to Terms, Privacy and Refunds.
- "Works in Chrome and Edge. Not on iPhone or iPad yet."

## Trademarks

- Race names stay out of product names (root `CLAUDE.md`); place and climb names are fine.
- Don't name competitors in ads in a misleading way. A factual price comparison is allowed in
  the EU only if it is accurate and current.
- The Strava logo: see [OPERATIONS.md](OPERATIONS.md).
