# Operations: hosting, database, email, support

## Hosting: Vercel and Hostinger

The owner would like the site on Hostinger. What the app needs:

- The built game (`dist/`): static files, any host can serve them.
- **The API** (`server/index.js`): a Node server (accounts, rides, and soon Stripe webhooks,
  Premium checks, admin). On Vercel it runs as a function through `api/index.js`
  ([README](../../README.md) → "Where it runs").
- MongoDB Atlas, which stays where it is whatever the host.

| Option | Works? | Notes |
|---|---|---|
| **A. Domain at Hostinger, app stays on Vercel** (DNS records point the domain at Vercel) | **Yes, recommended** | Nothing to move. Hostinger keeps the domain and can also provide the mailbox (support@...). Vercel gives HTTPS for the domain |
| B. Hostinger shared web hosting | **Static only**: the game would load, but sign-in, rides, payments and admin would not work | Shared hosting runs PHP, not our Node server |
| C. Hostinger Node.js hosting (on some plans) or a Hostinger VPS | Possible: `npm start` serves the game and the API on one machine | More to run yourself: updates, restarts, HTTPS, logs, deploys. Check the plan supports a long-running Node app and outgoing connections to Atlas |
| D. Marketing site on Hostinger (e.g. a site builder) and the game on Vercel at `app.<domain>` | Yes | Two places to keep in step; the game already has its own home page (`src/site/home.ts`) |

**Recommendation: A.** Decide before launch which domain the game lives on; Stripe, Google
sign-in (allowed origins), `originAllowed` in `server/security.js` and the email sender all
need the final domain.

Vercel plan: the personal (Hobby) plan is for non-commercial use. **A paid product needs
Vercel Pro**. Check Vercel's current terms and upgrade before charging.

## Repository licence

The GitHub repo is public and has no LICENSE file. That means no one has the right to reuse
the code. Still, anyone can run it, and client-side locks can be removed. Before launch:

- either make the repository private,
- or add a licence that allows reading but not running or selling it (source-available).

Either way, **Premium is checked on the server** ([PAYMENTS.md](PAYMENTS.md)). The data in
`data/` and the track files derived from OpenStreetMap stay under ODbL whatever the code
licence is ([`ATTRIBUTION.md`](../../ATTRIBUTION.md)).

## Database (MongoDB Atlas)

- **Check the tier.** The free tier (M0) has 512 MB of storage and **no automatic backups**.
  Rides with power every second fill that fast. A paid tier (Flex or M10) has backups.
- **Turn on backups** and test a restore once. Losing paying riders' rides is the worst way
  to lose trust.
- Region: note it for the Privacy Policy; an EU region is simplest under GDPR.
- Indexes for the admin queries (users by email, rides by user and date, events by date).

## Email

- **Sending service** (e.g. Resend, Postmark) for welcome, password reset, trial ending,
  payment failed (Stripe can send its own), price change notices, GDPR replies.
- **Domain records** (SPF, DKIM, DMARC) at the domain's DNS so mail doesn't land in spam.
- **Support mailbox:** support@<domain> (Hostinger email works here), on the site footer and
  in the game.
- Secrets (API keys) go into the Vercel environment, never the repo.
- **The weekly email** (the homepage's sign-up, `#newsletter`). Built: the form, and
  `POST /api/newsletter` keeps the address in the `newsletter` collection (address, when it was
  given, which wording it agreed to, `confirmed: false`, an unsubscribe token; no IP, no name).
  Still to build with the sending service, before the first weekly email: a confirmation email
  for each new address (double opt-in; only `confirmed` addresses get the weekly email), a
  one-click unsubscribe link in every email (it deletes the address, as the Privacy Policy
  says), and the sending itself. The service needs to send bulk mail with an unsubscribe header
  (e.g. Brevo, Resend, Buttondown); an EU one keeps the addresses in the EU.

## Support

- One address, an answer within 2 working days (say so on the help page).
- Saved replies for: refund, cancel, trainer won't connect, ride didn't save, wrong data,
  delete my account.
- Bug reports from the game land in admin ([ADMIN.md](ADMIN.md) → Feedback).

## Help / FAQ page

1. Which trainers work (FTMS and FE-C over Bluetooth), heart-rate straps.
2. **Browsers: Chrome and Edge** on a Mac or Windows computer with Bluetooth (what the game
   supports). Not Safari, Firefox, iPhone or iPad. Say this first.
3. What's free, what's Premium.
4. How to cancel; refunds; what happens to my rides.
5. Getting rides onto Strava or Garmin (FIT export).
6. Calibration, ERG, FTP test.
7. Privacy in one paragraph and a link.

## Strava logo

`src/site/home.ts` shows the Strava logo. Strava's brand guidelines limit how the logo may be
used by apps. Check them; if the use doesn't fit, write "export your rides to Strava and Garmin"
as plain text instead.

## The name

Search "CycleBuddy" in the EU trademark register (EUIPO eSearch, TMview) for classes 9
(software) and 41 (games, entertainment, training). If no one holds it, consider registering
it once money comes in. Make sure the domain matches.

## Monitoring

- Uptime check on the home page and `/api/auth/config` (a free uptime service).
- Stripe webhook failures show in Stripe's dashboard and in admin.
- Vercel → Deployments: "Instant Rollback" undoes a bad release.
