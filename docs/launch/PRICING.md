# Pricing: Free and Premium

What is free, what is paid, what it costs and how to say it on the pricing page.
Decisions are marked **Decided**; proposals still to confirm are marked **Proposed**.

## Principles

- **The free tier is the advertising.** It must feel like a complete small game, never a
  broken one. A rider who only ever uses the free tier should still recommend it.
- **Never lock the hardware.** Trainer connection, ERG, heart rate strap, FTP test and
  saving rides always work for free. A trainer that feels limited makes people leave.
- **Never take away what a player made.** Rides, analytics history and the Career save stay
  when Premium ends; only Premium content locks ([PLAYER_DATA.md](PLAYER_DATA.md)).
- **Every number on the pricing page is true.** See "Wording rules" below.

## Free vs Premium

| Area | Free (forever) | Premium |
|---|---|---|
| Free ride: landscape loops | **Decided:** five loops: Mirror Lake, Larch Valley, Wall Lanes, Hollow Lake, Red Canyon | Every loop in all four landscapes, reverse direction |
| Free ride: real climbs (1:1 roads) | **Decided:** Alpe d'Huez only | Every real climb |
| Free ride: real routes | **Decided:** Lake Annecy | All |
| Hill climb race | **Decided:** every race on the free climb and the free loops: Alpe d'Huez, Hollow Climb, Larchensattel, Mesa Grade | Every climb |
| Career mode | **Decided:** every race in **January, February and March of the first season** | The whole season, future seasons |
| Training | **Decided:** four plans: First Pedal Strokes, Back to Fitness, FTP Builder, Sweet Spot Block. The FTP test stays free | All training plans |
| Analytics | **Decided:** the Rides, Climbs and Calendar tabs | Overview, Fitness and Power too |
| Bike and kit | **Decided:** the CycleBuddy (every new rider's), Aero Club and Melon jerseys, Montvar and Corsano frames and wheels, the Cornice glasses and the Classico helmet, the one every rider starts with (2026-12-31) | Every jersey, helmet, frame, wheelset and pair of glasses |
| Trainer, ERG, HR strap, FIT export, account sync | Free | Free |
| Climb splits vs your best ride | **Proposed:** on the free climbs | Everywhere |

The free plan was decided by the owner on 2026-12-30. `src/site/offer.ts` holds it by the game's ids
(`FREE_CLIMBS`, `FREE_ROUTES`, `FREE_LOOPS`, `FREE_RACES`, `FREE_PLANS`, `FREE_KITS`, `FREE_BIKES`, `FREE_ANALYTICS`,
`FREE_CAREER_MONTHS`). **The game has the locks since 2026-12-30, switched off for real players**
(`LOCKS_LIVE` in `src/game/premium.ts`): see "Locks in the game" below. Every workout in the game belongs to a plan, so "single
workouts" are no longer listed as free on their own.

Reverse is Premium (decided 2026-12-30): riding the free loops the other way round, and the far sides of
Larchensattel and Mesa Grade in Hill climb race.

### Career paywall moment

The free part ends at the end of March in the first season. It should land just before something the
player wants: the first big stage race, or the team's goal race. The screen at that moment:

- says plainly what happened ("Your season continues in April").
- shows the player's standing so far.
- offers Premium (launch price) and the trial.
- says the season is **saved and frozen**, not lost, if they don't pay now.

### How locked content looks

Approved 2026-12-30 and built into the game. The preview it came from: `docs/previews/locked/` (run Vite,
open `/docs/previews/locked/index.html`).

Decided 2026-12-30: locked Career months keep their lock, but a free rider can open every race in them
and look at its stages, profiles and favourites. Only riding it is Premium.

### Locks in the game

- Off for everyone on the live site while `LOCKS_LIVE` is false. On localhost only, "Playing as Free /
  Premium" in the top bar shows the game as either rider.
- A lock only stops a rider from starting something. Rides, results, analytics data and the Career save are
  never changed by it, and a race under way can always be finished.
- A rider without Premium opens Analytics on Rides, because Overview is locked.
- Free Premium accounts (owner, testers; no payment, no end date): `npm run premium -- add <email>`, also
  `remove <email>` and `list`. Stored on the account (`premiumGrant`), sent as `premium` by `/api/auth/me`.

**Before `LOCKS_LIVE` goes true:** give our own accounts Premium on the live database; build payments and
set `premium` from them; check Premium on the server too (the locks run in the browser and can be got
round there), including a new jersey, helmet, bike or pair of glasses outside the free plan; decide whether a free rider may turn
round during a ride on a free loop (today they can).

### A jersey, helmet, bike or pair of glasses that is not in the free plan

Decided 2026-12-30: a rider without Premium who already wears or rides one keeps it until they change
it. Once changed, they cannot pick it again without Premium. The server has to allow the saved choice
to stay and refuse a new choice outside the free plan.

## Prices

| Plan | Price | Status |
|---|---|---|
| Monthly, regular | **€9.99** | Proposed |
| Yearly, regular | **€69 – €79** (about 2 months free; push this in autumn) | Proposed |
| Monthly, launch season | **€4.99** until the regular price starts | Proposed |
| Founder | **€49 for the first year**, then a locked-in low price for as long as they stay subscribed. Limited to the first **200–300** riders | Proposed |
| Trial | **14 days** of full Premium, on top of the free tier | Proposed |

- **Regular price date:** proposed **1 May 2027**. Whatever date is printed, the price
  **must really change** then.
- **Founding riders keep their price** for as long as the subscription runs without a gap.
- **No lifetime deal.** Server and content costs keep running.
- **Summer pause** (later, not at launch): pause instead of cancel from April to September,
  keeping the account and the price.

Competitors for reference (check before publishing anything that names them):
Zwift about $20/month, Rouvy about €15/month, TrainerRoad about $22/month,
MyWhoosh free.

### Prices include VAT

Under Managed Payments Stripe adds or includes VAT per country ([PAYMENTS.md](PAYMENTS.md)).
Prices shown to EU consumers must **include VAT**. Decide in Stripe whether €4.99 is the final
price (VAT inside, our share varies by country) or VAT is added on top (the final price varies).
For consumers, **VAT inside** is the normal, clearer choice.

## Wording rules (EU)

- **No "50 % OFF" against a price nobody ever paid.** The EU Price Indication Directive says a
  price reduction must be shown against the **lowest price charged in the previous 30 days**.
  An invented "was" price is misleading pricing.
- **Allowed and recommended:** an introductory price with a stated future price.
- No invented user counts, reviews, testimonials or "trusted by" logos. Quotes only from real
  reviewers and riders, with permission.
- Say clearly that the subscription **renews automatically** and how to cancel, next to the
  buy button.
- Say clearly **which browsers work** (Chrome and Edge; not Safari, not iPad) before payment.

### Draft copy for the pricing page

> **Launch season price: €4.99 / month**
> Regular price €9.99 / month from 1 May 2027.
> Founding riders keep this price for as long as they stay subscribed.
>
> Renews every month. Cancel any time in your account; you keep Premium until the end of the
> period you paid for. 14 days free first.
>
> Works in Chrome and Edge on a Mac or Windows computer with Bluetooth. Not on iPhone or iPad yet.

## Pricing page layout

Follow the UI rules in the root `CLAUDE.md`: no card grids, no pills, no emoji, big type,
tabular figures. A suggested layout:

1. One headline line and the launch price, big.
2. A two-column comparison table (Free / Premium) with the rows from the table above, in plain
   words.
3. The founder offer, with how many places are left (a real count from the server).
4. Short FAQ: cancel, refund (60 days, see [LEGAL.md](LEGAL.md)), browsers, trainers, what
   happens to my rides if I stop paying.
5. Footer: business details, Terms, Privacy, Cookies, Refunds, Credits.
