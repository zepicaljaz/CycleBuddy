# Admin backend

An owner-only part of the site to see players, fix subscriptions and ride data, and read the
numbers that judge the launch. Built on the existing server (`server/index.js`), not a
separate app.

The detailed guide for later work is [ADMIN_GUIDE.md](ADMIN_GUIDE.md). Where this short plan
and a later owner decision disagree, the guide wins: random player IDs, launch price until
1 May 2027 with no founder-place counter, and no heart rate in admin.

## Rules

- **Owner only.** One admin account (a flag on the user, set directly in the database, never
  through the API). Two-factor login (an authenticator app) for admin. Admin sessions expire
  after 30 minutes idle.
- **Checked on the server** for every admin endpoint. Hiding the admin page in the browser is
  not security; the repo is public, so anyone can read the admin code.
- **Every admin action is logged** in `admin_log`: who, when, which player, what changed (old
  and new value), and the reason. The log can't be edited or deleted from the admin page.
- **Never show passwords** (they are hashed anyway). The most admin can do is send a reset link.
- **No card data.** Stripe holds it. Admin links to the customer in the Stripe dashboard.
- **Heart rate:** only as statistics across riders who gave consent; never one rider's heart
  rate data.
- **Original ride recordings are never overwritten** (see "Ride corrections").
- Admin endpoints under `/api/admin/...`, each through `originAllowed` and JSON only, like
  every write endpoint (`server/CLAUDE.md`).

## For launch

### 1. Players

- Search by email or name.
- List: sign-up date, country, last active, Premium status, number of rides.
- Profile page:
  - Account: email, sign-in method (password / Google), sign-up date, country, last active,
    browser and OS last seen.
  - Riding: rides, hours, km, trainer model(s), FTP, Career progress (in-game month reached),
    Free/Premium content used.
  - Subscription (next section).
  - Private notes (free text, only for the owner).
- Actions: send a password reset link, disable the account (with a reason), export the
  player's data, delete the account (GDPR, see below).

### 2. Subscription per player

- **Stripe status, read-only:** status, plan, period end, a link to the customer in Stripe.
- **Manual grant:** "Premium until [date]", kind (reviewer / goodwill / payment fix / founder /
  test), reason (required). Set, extend, or end it.
- **History:** every Stripe event and every manual change for this player, newest first.
- The rule for Premium is in [PAYMENTS.md](PAYMENTS.md): Stripe active **or** grant still running.

### 3. Payments

A list from `payment_events` (webhooks): new subscriptions, renewals, cancellations, failed
payments, refunds, disputes. Filters by type and date. **Highlighted:** a payment that went
through but whose user did not get Premium (webhook failed or the user couldn't be matched),
and webhook errors. Those are the cases where the owner steps in with a manual grant.

### 4. Numbers

Counted on the server from events, no tracker in the browser ([LEGAL.md](LEGAL.md) → Cookies).

- Today / 7 days / 30 days: visits, sign-ups, active riders, paying riders, trials,
  monthly revenue (from Stripe events), cancellations.
- **The funnel** (the pay test): visit → sign-up → first ride with a trainer → reached the
  paywall (Career, end of March, or a Premium route) → trial → paid. Counts and percentages
  between steps.
- Weekly groups by sign-up week: how many still ride 1, 2, 4 weeks later.
- The pass/fail numbers from [MARKETING.md](MARKETING.md), shown next to the real ones.

### 5. Founder offer and codes

- Founder places used / left (also feeds the pricing page).
- Per reviewer code: who it belongs to, sign-ups, trials, paid.

### 6. GDPR tools

- **Export:** one file with the player's account, profile, rides (also as FIT) and payment
  history from our side.
- **Delete:** removes the account, profile, rides and events tied to them; keeps only what
  the law requires (payment records stay at Stripe). Asks for confirmation; logged.
- **Requests list:** each request, its date, and the deadline (one month).

### 7. Security

Owner-only flag, two-factor login, idle timeout, `admin_log`, rate limit on the admin login.

## Soon after launch

### 8. Errors

- Browser errors reported by the game (a small endpoint storing message, stack, version,
  browser).
- Trainer connection failures by trainer model and browser.
- Slow devices: average frame rate by device class.
- Server errors.

### 9. Feedback

- Bug reports sent from the game.
- Cancellation survey answers (one question when cancelling: why).
- Notes per player.

### 10. What people ride

Most-ridden loops, climbs, routes and workouts; where riders stop in Career; typical ride length.

### 11. Controls

- A message banner (maintenance, news), shown in the game and on the site.
- Switches for the founder offer and for features, without a new release.

## Ride corrections

Players fix the simple things themselves ([PLAYER_DATA.md](PLAYER_DATA.md)). Admin handles
the rest. **The original recording stays as the trainer sent it**; a correction is stored
next to it and logged, so it can always be undone.

| Problem | Admin fix |
|---|---|
| A power spike (e.g. 2,000 W for one second) gives a fake best or climb time | Mark a time range invalid; averages, bests, climb times and fitness are recalculated without it |
| A wrong climb time or personal best | Remove the ride from records. **Times are only ever removed, never typed in** |
| Wrong weight or FTP on a date (W/kg wrong) | Correct the profile value for that date and recalculate |
| A duplicate or unwanted ride | Hide or delete it, at the player's request |
| A ride that didn't save | Recover it from the copy in the player's browser or their backup file (Analytics → Rides → Export backup) |

Data model sketch: each ride keeps `samples` (original), plus optional
`corrections: [{ kind: 'invalidRange' | 'excludeFromRecords' | 'hidden', from, to, reason, by, at }]`.
Everything derived (summary, bests, climb times, fitness) is computed from samples with
corrections applied. Removing a correction brings the original numbers back.

Correcting wrong personal data on request is a GDPR right (rectification). Answer within a month.

Strava: rides reach Strava as a FIT file the player uploads. A wrong ride already on Strava
is fixed or deleted there by the player.
