# Launch: plan, money and legal

Everything decided about taking CycleBuddy from a free game to a paid one. Written 2026-12-20
from a planning conversation between the owner and Claude. **Read this folder before building
the pricing page, the paywall, Stripe, the admin backend or the legal pages.**

| File | What it covers |
|---|---|
| [PRICING.md](PRICING.md) | Free vs Premium, prices, the launch price, the founder offer, trial, wording rules |
| [PAYMENTS.md](PAYMENTS.md) | Stripe Managed Payments, products, webhooks, how Premium is decided, VAT and the s.p. |
| [LEGAL.md](LEGAL.md) | Every legal page and notice, with what each must say |
| [ADMIN.md](ADMIN.md) | The owner-only admin backend, manual grants, ride corrections, GDPR tools |
| [ADMIN_GUIDE.md](ADMIN_GUIDE.md) | Detailed admin guide: decisions, login, each page, payment states, data, files |
| [PLAYER_DATA.md](PLAYER_DATA.md) | What players can fix themselves, what happens to data when Premium ends |
| [MARKETING.md](MARKETING.md) | Positioning, competitors, reviewers, channels, the pay test and its numbers |
| [OPERATIONS.md](OPERATIONS.md) | Hosting (Vercel / Hostinger), database, backups, email, support, FAQ, name |

## Decisions so far

- **Owner:** one person, the sole creator, as a *normirani s.p.* (Slovenian sole trader on flat-rate
  expenses), **not registered for VAT**.
- **Model:** freemium plus subscription. A free tier forever, Premium unlocks the whole game.
- **Career:** every race in **January, February and March of the first season** is free (in-game months). Decided 2026-12-30, with the rest of the free plan ([PRICING.md](PRICING.md)).
- **The paywall is on from launch day.** Launch is meant as a test of whether players will pay.
  If the response is bad, the owner stops investing time and AI money for another year.
- **Launch:** planned for the week of **2026-12-27**, in the middle of the indoor season.
- **Launch price:** cheaper this winter, shown honestly as a launch price with the future
  regular price and its date. **No fake "50 % OFF".**
- **Trust first:** no fake reviews, user counts, company history or "was" prices.
- **Payments:** Stripe, using **Managed Payments** (Stripe is the seller and handles VAT).
  The owner sets up the account step by step with Claude.
- **Reviewers:** get comped full accounts from the start, each with their own code.
- **Admin backend:** owner-only, with manual subscription grants, a change log and ride-data
  corrections.
- **Players fix simple ride data themselves** (delete, hide, rename, weight, FTP).
- **Heart rate is health data:** shown in admin only as statistics across riders, only for
  riders who agreed.
- **Legal pages:** Terms, Privacy, Cookies, Imprint, Refunds, Credits, health notice. Written
  when the game is complete, **live before the paywall takes money**.
- **Hosting:** the owner would like the site on Hostinger. Open: see [OPERATIONS.md](OPERATIONS.md).

## Launch checklist

Order of work for the launch week. Tick in the pull request that does it.

1. [x] Decide the free tier exactly ([PRICING.md](PRICING.md) → "Free vs Premium").
2. [ ] Legal pages and the health notice ([LEGAL.md](LEGAL.md)).
3. [ ] Check the MongoDB Atlas tier and turn on backups ([OPERATIONS.md](OPERATIONS.md)).
4. [ ] Email: sending service, domain records, a support address.
5. [ ] Stripe account and Managed Payments approval ([PAYMENTS.md](PAYMENTS.md)). Apply early, since approval can take days.
6. [ ] Premium check on the server, the paywall screens and the pricing page.
7. [ ] Admin backend, launch part ([ADMIN.md](ADMIN.md) → "For launch").
8. [ ] Funnel events and the numbers to judge the test ([MARKETING.md](MARKETING.md)).
9. [ ] Strava logo use checked, or replaced with plain text.
10. [ ] Help/FAQ page ([OPERATIONS.md](OPERATIONS.md)).
11. [ ] Reviewer codes and press kit.

If Stripe approval is not through on launch day: launch with the free tier and the founder
sign-up list, and switch the paywall on the day approval comes.

## Questions for the accountant

- As a *normirani s.p.* selling to Stripe's company (Link, LLC, USA) through Managed Payments,
  do I need a Slovenian VAT identification number (*identifikacijska številka za DDV*)?
- Where is my revenue limit for staying a *normirani s.p.*, and when do I have to register
  for VAT?
- How is the payout from Stripe booked: as one sale to Link, LLC, or per customer?
