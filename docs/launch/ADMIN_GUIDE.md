# Admin backend guide

This is the working explanation of the CycleBuddy admin backend. Read it before changing
the preview, the admin page, or any `/api/admin` endpoint.

Shorter plan: [ADMIN.md](ADMIN.md). Payments rule: [PAYMENTS.md](PAYMENTS.md). Player
self-service: [PLAYER_DATA.md](PLAYER_DATA.md). Launch decisions: [README.md](README.md).

The owner is one person. The admin is for that owner only.

## Two things that look similar

| Thing | Path | What it is |
|---|---|---|
| Preview | `docs/previews/admin.html` | Clickable example. Fake players, fake numbers, no database, no Stripe. Password `preview`, code `482193`. |
| Live admin | `/admin` and `/admin.html` | The real owner page. It talks to `/api/admin/...` and to the real database. |

Do not put example players into the live database. Do not make the preview call the API.
The preview is how the owner checks the look and the wording. The live admin is the product.

Local preview, when the review Vite is running: `http://127.0.0.1:5176/docs/previews/admin.html`.
Local live admin, when `npm run dev` or `npm run dev:local` is running: `/admin.html` on the
Vite port, with `/api` proxied to the account server.

## Decisions the owner already made

These override older lines in `ADMIN.md` and `PRICING.md` when they disagree.

- Player IDs are random, not sequential. Format `CB-XXXX-XXXX`, Crockford-style alphabet,
  last character is a check character so a typing mistake is caught. Example shape:
  `CB-GGFS-RXJF`. Internal Mongo `_id` stays private.
- Launch price is €4.99 a month or €49 a year until 1 May 2027, for every new rider.
  There is no 200-place founder offer in the admin.
- Heart rate is not shown in admin. Not on a player, not as a chart, not as a ride sample.
  A later change needs a policy change first.
- Career month is only in the player's browser. Admin must say that Career progress is
  unknown until Career is synced. Do not invent a Career month.
- Country is Stripe billing country. If Stripe has not collected it, write `Not collected`.
  Do not guess country from language or IP.
- Refunds, invoices, receipts, card changes and disputes stay in the Stripe dashboard.
  Admin links to the customer. It does not copy those tools.
- With Managed Payments, Stripe / Link is the merchant of record.
- Never edit `stripe.*` by hand. The next webhook would overwrite the edit.
- Premium is decided on the server: Stripe `active` or `trialing` with a future period end,
  or a grant whose `until` is still in the future. The old hand grant
  `premiumGrant.active === true` still counts, so accounts already given Premium keep it.
- A grant needs `until`, `kind` and `reason`. Kinds: reviewer, goodwill, payment fix, test.
- Players change weight, height and FTP themselves in Settings. Admin handles historical
  corrections and GDPR.
- Original ride samples are never overwritten. A correction sits beside the samples.
- After a delete, the audit log keeps the player ID only.
- No impersonation. The owner never signs in as the player.
- Preview database and production database stay separate.
- Owner login data is not stored in the repo, not in the preview, and not in chat.

## Rules that never bend

- Owner only. The admin flag is set in the database by a setup command, never by a public API.
- Two-factor login with an authenticator app. Password alone is not enough.
- Admin session ends after 30 minutes idle.
- Every `/api/admin` endpoint checks the admin session on the server. Hiding the page is
  not security. The repo is public.
- Every admin read and every admin write is logged in `admin_log`. The log cannot be edited
  or deleted from the admin page.
- Never show a password, a password hash, a TOTP secret after setup, a card number, or a
  newsletter unsubscribe token.
- Never print `.env`, `MONGODB_URI`, `SESSION_SECRET`, `STRIPE_SECRET_KEY`,
  `STRIPE_WEBHOOK_SECRET`, or the test-account password.
- Heart rate stays out of admin responses.
- Write endpoints go through `originAllowed` and JSON, except the Stripe webhook, which
  has no browser Origin and is checked with `STRIPE_WEBHOOK_SECRET` instead.
- UI: dark navy `#0c1218`, orange `#ff7f2a`, Poppins uppercase headings, Roboto body,
  two-color logo, `ADMIN` under the logo, orange primary buttons, white secondary buttons,
  tabular numbers. No card grids, no pills, no emoji.

## How the owner signs in

1. The owner opens `/admin`.
2. The page asks for email, password and the 6-digit authenticator code.
3. The server checks that the account exists, that `admin.enabled` is true, that the
   password matches, and that the code matches the stored TOTP secret.
4. On success the server sets an HttpOnly admin cookie, separate from the player cookie
   `cb_session`.
5. Each admin request refreshes the idle clock. After 30 minutes with no request, the
   session is dead and the page returns to sign-in.
6. Five bad attempts lock that email and that IP for 15 minutes.
7. Sign out deletes the admin session and clears the cookie.

Where the login data lives:

- Email and password hash: the `users` document, same scrypt hash as a normal account.
- Admin flag: `users.admin.enabled`, set only by `npm run admin -- enable <email>`.
- TOTP secret: `users.admin.totpSecret`, written by the same setup command. The command
  prints the secret and the `otpauth://` line once, so the owner can add it to an
  authenticator app. After that the secret is never sent to the browser.
- Session: `admin_sessions`, random id, signed cookie, expiry and last-seen time.

The setup command uses `MONGODB_URI` and `MONGODB_DB` from the environment. It must not
print those values.

If the owner account uses Google and has no password, set a password before enabling admin,
or add a password through the setup command. Admin sign-in is password plus authenticator
code.

## What each page is for

### Today

The inbox. Only items that need a person:

- a payment that succeeded but is not linked to a player
- a GDPR export or delete request, with the one-month deadline
- a failed renewal, while Premium stays on for the grace period
- an open dispute
- a webhook that failed signature or timed out

Clicking a row opens the player, Payments, or Requests.

### Players

Search by player ID, email or name. Filter by plan and by situation. Twenty rows a page.

The list shows ID, name, email, sign-up date, last seen, plan, and ride count.

Opening a profile is logged. The profile shows:

- account: email, sign-in method, sign-up, billing country, last seen, browser if known
- riding: rides, hours, km, trainer if a ride recorded one, FTP, weight, height
- subscription: Stripe status read-only, grant, and why Premium is on or off
- rides, with a path into a correction
- private owner note

Actions: give or end a grant, create a password-reset link, disable the account with a
reason, export the player's data, delete the account.

The reset link is shown to the owner because the email service is not sending yet. The
owner sends it. The token is single-use.

### Payments

The list comes from `payment_events`, written by Stripe webhooks.

Match player is only for a paid invoice that could not be tied to an account. Matching
links the Stripe customer to the player and writes a payment-fix grant. It does not write
`stripe.*` fields.

What the owner does in the two yellow states:

**Signature or timeout.** Stripe tried to deliver a webhook, and our server either rejected
the signature or did not answer in time.

1. Open Stripe → Developers → Webhooks and read that delivery.
2. If the signature failed, check that `STRIPE_WEBHOOK_SECRET` is the secret for that
   endpoint. Do not paste the secret into chat or the repo.
3. If the server timed out, Stripe retries. Wait, then look again.
4. Check whether anyone paid and did not get Premium. If so, match the player and give a
   payment-fix grant.
5. Do not edit `stripe.*` by hand.

**Check Stripe.** A dispute is open. With Managed Payments, Stripe and Link handle it.
Open the dispute in the Stripe dashboard. Do not refund from admin. After Stripe closes
the case, check whether Premium should stay.

A failed card shows `Retrying`. Stripe retries for some days. Premium stays on during that
grace period. The player needs to update the card in Stripe.

### Numbers

Counted on the server. No third-party tracker.

Ranges: Today, 7 days, 30 days, 90 days, 180 days, this year, last 365 days, all time.
Comparison with the previous period is on by default. All time has no comparison.

Grain, so a rise or drop is visible:

- Today: by hour
- 7 days, 30 days, this year: by day
- 90 days, 180 days, last 365 days, all time: by week

The chart and the table under it use the same points. Those points add up to the headline
totals. On a dense chart, x labels are sparse. Hovering the line shows the hour, day or
week under the mouse, with visits and sign-ups, and the previous period when comparison
is on.

Headlines: visits, sign-ups, rode with a trainer, active riders, paying riders now, trials
now. Revenue this month comes from Stripe payment events. Owner, tester and reviewer
accounts should be left out of the real launch numbers.

The funnel is visit → sign-up → first trainer ride → reached the paywall → trial → paid.
A count and a percentage sit together. The percentage is smaller and muted, so it is not
read as a second count.

Retention is by sign-up week: still riding after 1, 2 and 4 weeks. The pay test numbers
come from [MARKETING.md](MARKETING.md). Judge them at the end of March 2027.

Until the site records visits, visit counts stay at zero. Sign-ups and rides can still be
counted from accounts and saved rides.

### Launch

Shows the launch price and the date it ends. Reviewer grants live here as a count and a
list. There is no founder-place counter.

### Requests

GDPR export and delete requests. Each has a date and a deadline one month later.

Export: account, profile, rides, and payment history from our side. Career is not included
while it lives only in the browser. Heart rate is left out.

Delete: ask the owner to type the player email. If a Stripe subscription is still active,
cancel it in Stripe first. Delete the account, profile, rides and events tied to the
player. Stripe keeps payment records. The log keeps the player ID only.

### Log

Append only. Newest first. Search by player ID, action or detail. A write keeps the old
and the new value, and the reason.

### Later

This page is for after launch. Day-one work is Today, Players, Payments, Numbers, Launch
and Requests. Later is:

- Health: last Stripe webhook, last saved ride, backup note, database size if the driver
  can report it
- Errors: browser errors, trainer connection failures, slow devices, server errors
- Feedback: bug reports and the one-question cancel survey
- What people ride: most-ridden roads and plans, typical ride length, Career stop only
  when Career is synced
- Controls: a banner for the game and the site, and planned feature switches
- Weekly email list: find or remove an address on request. The token is never shown.
  Nothing sends the weekly mail until the email service exists.

## Data the server stores

Existing collections stay: `users`, `sessions`, `rides`, `newsletter`.

Added for admin:

| Collection | What it holds |
|---|---|
| `admin_sessions` | Owner admin sessions, idle timeout |
| `admin_log` | Every admin read and write |
| `events` | First-party funnel events: visit, trainer, paywall, trial start |
| `payment_events` | Stripe webhook events for the Payments list |
| `gdpr_requests` | Export and delete requests |
| `errors` | Browser and server errors for Later |
| `feedback` | Bug reports and cancel-survey answers |
| `settings` | Banner text and feature switches |

On a user, admin may read and write:

- `code`: public player ID
- `admin`: `{ enabled, totpSecret, totpConfirmedAt }`
- `grant`: `{ until, kind, reason, at }`
- `stripe`: written only by webhooks
- `disabled`, `disabledReason`
- `note`: owner note
- `lastSeenAt`, `lastBrowser`
- `premiumGrant`: old hand grant, still honoured

A ride may gain `corrections: [{ kind, from, to, reason, by, at }]`. Kinds:
`invalidRange`, `excludeFromRecords`, `hidden`. Samples stay as recorded.

## Premium check

`hasPremium(user)` in `server/premium.js` is the only server rule.

Premium is true when the account is not disabled and one of these is true:

- `grant.until` is in the future
- `stripe.status` is `active` or `trialing` and `stripe.currentPeriodEnd` is in the future
- `stripe.status` is `past_due` and `stripe.graceUntil` is in the future
- old `premiumGrant.active === true`

`/api/auth/me` returns that result as `premium`. The browser must not be trusted.

## Stripe webhook

`POST /api/stripe/webhook`

- Read the raw body.
- Check `Stripe-Signature` with `STRIPE_WEBHOOK_SECRET`.
- If the secret is missing, answer 503 and store a webhook error for admin.
- If the signature fails or the timestamp is too old, answer 400 and store
  `Signature or timeout`.
- Ignore an event id already stored.
- Write `payment_events`.
- Update `users.stripe` only from the webhook.
- Link the customer with `client_reference_id` when Checkout sends our user id.
- Answer 200 quickly.

Handled events: `checkout.session.completed`, `customer.subscription.created`,
`customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`,
`invoice.payment_failed`, `charge.refunded`, `charge.dispute.created`.

If Stripe keys are not configured, the webhook endpoint stays closed and Payments shows
an empty list plus a note. Admin grants still work.

## Funnel events

`POST /api/events` accepts a small JSON body `{ kind, path }` from our own pages. Allowed
kinds: `visit`, `trainer`, `paywall`. The server stores time, kind, path, and the signed-in
user id when there is one. No third-party cookie. Sign-up is recorded by the server when
an account is created. A saved ride counts as a trainer ride when the ride used a trainer
or, until that field exists, when a ride is saved.

## Ride corrections

The player profile lists rides. A correction:

- marks a time range invalid
- removes the ride from records
- hides the ride
- corrects weight or FTP for that ride date

Times are never typed in. Removing a correction brings the original numbers back. The
change is logged.

## Files

| File | Role |
|---|---|
| `admin.html` | Live admin page |
| `server/admin.js` | `/api/admin/...` |
| `server/totp.js` | Authenticator codes |
| `server/player-code.js` | Public player IDs |
| `server/stripe-webhook.js` | Stripe webhook |
| `server/events.js` | Funnel events and banner read |
| `server/admin-setup.js` | `npm run admin -- enable <email>` |
| `server/premium.js` | Premium rule |
| `docs/previews/admin.html` | Example preview only |
| `docs/launch/ADMIN.md` | Short plan |
| `docs/launch/ADMIN_GUIDE.md` | This guide |

`server/index.js` sends `/api/admin`, `/api/events`, `/api/stripe/webhook` and `/api/banner`
to those modules. Production and Vercel must serve `admin.html` at `/admin` and
`/admin.html`, not the game `index.html`.

## What an agent should not do

- Do not commit unless the owner asks.
- Do not deploy.
- Do not push to `main`.
- Do not put secrets in the repo or in a reply.
- Do not show heart rate.
- Do not invent country, Career month, or Stripe status.
- Do not edit `stripe.*` from admin.
- Do not treat the preview password as the real owner password.
- Do not seed the live database with the 80 preview players.

## How to check the work

- Preview hover: open Numbers, choose 30 days, move the mouse across the visits chart.
  The tip must show that day's visits and sign-ups.
- Live admin: enable an owner account, sign in with password and authenticator code,
  open Players, open a profile, give a grant, confirm the log row, sign out.
- A normal player cookie must not open `/api/admin/players`.
- `npx vitest run server/admin.test.js server/totp.test.js server/player-code.test.js`
