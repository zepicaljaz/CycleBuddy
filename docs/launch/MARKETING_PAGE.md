# The marketing page (yourcyclebuddy.com)

The plan for the public homepage, pricing and legal pages for the first published version.
Written 2026-12-20, from a review of the game as it is now, the old page, and competitor
pages (Zwift, Rouvy, FulGaz, MyWhoosh, TrainerRoad). The page is built from this plan on the
branch `ui/marketing-page`.

## What was wrong with the old page

The page (`src/site/home.ts`) had not changed since the first upload. It described a game
that no longer exists:

| Old page said | The game now |
|---|---|
| "Are the climbs real places? No. The roads are made for the game." | 13 real climbs and 9 real routes on their real roads; the landscape loops run on real roads too |
| "Free account. No subscription." "No fee, nothing monthly" | Free tier plus Premium ([PRICING.md](PRICING.md)) |
| Roads described only as flat / hilly / mountain / epic | Free ride is Real climbs, Real routes and four landscapes |
| Hero: a flyover of Passo del Cielo, an invented world that is now retired | The real roads are the selling point |
| "The plans follow the same weeks... Zwift and Rouvy use" | Naming competitors in our own pitch sells them, not us |
| Seven nav links, two of them (Strava, The ride) small topics | Too many choices before the main story |
| A 10-second loading screen before anything can be read | Visitors leave before it ends |
| No pricing, no legal pages, no business details | Required before taking money ([LEGAL.md](LEGAL.md)) |

## What competitors do, and what we take

- **Rouvy / FulGaz** sell "real roads" with filmed video, and route cards that show distance,
  climbing and time but **not gradient**. Our climbs carry a per-kilometre gradient profile
  from published sources. That's what we show that they don't.
- **TrainerRoad**: one plan, "every plan includes every feature", the guarantee repeated next
  to every price, a micro-line of true facts under the main button. Copied.
- **Zwift**: "works with what you already own", plain hardware list. Copied, honestly
  (Chrome or Edge on a Mac or Windows computer; not iPhone or iPad).
- **Not copied:** user counts, ratings, pro riders, press logos, event calendars, app-store
  badges. We have none yet, and faking them breaks the trust rule ([MARKETING.md](MARKETING.md)).

## Principles

1. **Real climbs and real routes are the story.** They come first, take the most room, and are
   interactive.
2. **Every number on the page comes from the game's own data** (climb lengths, gradients, counts
   of routes and races), so the page can't drift from the game again.
3. **Show the game, not stock photos:** the live 3D world, screenshots rendered by the game,
   the game's own gradient colours.
4. **One clear action:** "Start free". Pricing is one table, Free vs Premium.
5. **House rules** (root `CLAUDE.md`): no card grids, no pills, no emoji; big type, tabular
   figures; the low-poly look.
6. **No race or rider names in our copy.** Climbs are named by their places. Race trademarks
   and famous riders would suggest an endorsement we don't have.

## Colours

The page keeps the game's palette: dark navy (`#0c1218`), the orange accent (`#ff7f2a`),
Poppins in capitals for headings, the broadcast-style plates of the ride HUD. The new colour
is the game's own **gradient scale** from the climb profiles (`gradeColour` in
`src/ui/roadbook.ts`: green under 3 %, yellow, orange, red, dark red over 10 %). It colours every
climb profile on the page, so the colour means what it means in the game.

## Page structure

| # | Section | What it does |
|---|---|---|
| 1 | **Nav** | Logo · Real climbs · Real routes · Career · Training · Pricing · FAQ · Sign in · **Start free** |
| 2 | **Hero** | "Ride the real climbs." One line: the real roads, in the browser, with your smart trainer. **Start free** / See the climbs. Nothing else: the hero is short (title at most 80 px) so the numbers strip below shows on the first screen, on a laptop and on a phone. Behind it a still from the game at once, then the live 3D world of a real climb with riders, captioned with the road's real name ("Live in your browser: Passo Giau") |
| 3 | **Numbers strip** | Real climbs, real routes, landscape loops, Career races, training plans: counted from the game's data |
| 4 | **Real climbs** (the main section) | A climb explorer: the 13 climbs in a list; the chosen one shows its kilometre-by-kilometre profile in the gradient colours, length, climbing, average and steepest gradient, hairpins, start and summit height, a picture from the game, and **where the profile comes from** (the sources, named). A marker rides up the profile |
| 5 | **Real routes** | The 9 famous loops: picture from the game, the road's outline from above, its profile with the passes marked, length and climbing, country |
| 6 | **How real is real** | Four steps: the road line from OpenStreetMap; gradients rebuilt from published profiles; terrain from open elevation data; hairpins, tunnels, galleries, bridges built in. Your trainer feels every percent. Link to Credits |
| 7 | **Ways to ride** | Free ride, Hill climb race, Career, Training as a plain list with a picture each (no card grid) |
| 8 | **Career** | A season as team leader. The calendar February to October as a strip, races per month, the free months marked. Team orders, jerseys, contracts |
| 9 | **Training** | Short: plans in ERG, FTP test, one workout drawn as power bars. Link to the full plans page |
| 10 | **Your setup** | What you need: smart trainer (Bluetooth FTMS, or FE-C), Chrome or Edge on Mac or Windows. Trainer brands. Try without a trainer (virtual trainer). Rides to Strava or Garmin as FIT files |
| 11 | **Pricing** | Free vs Premium table. Launch price with the regular price and its date. Monthly / yearly. Trial, cancel any time, 60-day refund, renews automatically |
| 12 | **FAQ** | 10 questions, true for the game as it is |
| 13 | **Final call** | Start free |
| 14 | **Footer** | Business details, Terms, Privacy, Cookies, Refunds, Health and safety, Credits, contact |

**Left out:** the "While you ride" spec list (arches, jersey colours), the Strava block with its
logo, the difficulty badges section, and the hill-climb rule details. They are true but small,
and they pushed the real roads down the page.

## Legal pages

`/terms`, `/privacy`, `/cookies`, `/refunds`, `/safety`, `/credits`, written from
[LEGAL.md](LEGAL.md). Business details come from one place (`src/site/offer.ts`) with
placeholders until they're filled in. Each page shows **"Draft: not in force yet"** until
`LEGAL_DRAFT` there is switched off, after the business details are in and a lawyer has read
Terms and Privacy.

## Prices on the page

All prices and the free/Premium split live in `src/site/offer.ts`. They are the **proposed**
numbers from [PRICING.md](PRICING.md) until the owner confirms them:
launch season prices €4.99 a month or €49 a year, kept for as long as the rider stays subscribed
(regular €9.99 a month and €69 a year from 1 May 2027), 14-day trial, 60-day refund.

One change from PRICING.md: the page shows **one launch price per billing period** instead of a
separate founder offer. Shown beside €4.99 a month, a €69 year (€5.75 a month) would cost more
than paying monthly, and "the first 200 riders" is a promise only a server-side count can keep.
If the founder offer comes back, it needs that count on the page (PRICING.md, Pricing page layout). Free: Vršič and Alpe d'Huez, the Green Hills loops, the first two
months of a Career season (February and March), the FTP test and single workouts.

## Pictures

Rendered by the game through `/preview.html?scene=road` (the same camera the Free ride
pictures use), 1280 × 720, with a small group of riders: `public/site/climbs/<id>.jpg` (a low
camera behind the riders, at a hairpin where the road has one) and `public/site/routes/<id>.jpg`
(the route card view, high above the road). Every camera spot is in `scripts/site-shots.json`;
`node scripts/site-shots.mjs` prints the addresses and saves what the open pages send back.
`tests/site.test.js` fails when a climb or route has no picture. The road outlines and route
profiles are `src/site/siteRoads.json` (`node scripts/site-roads.mjs`; the same test fails when
it is out of step with the real roads).

## Before publishing

- [ ] Owner confirms prices and the free tier (`src/site/offer.ts`).
- [ ] Business details filled in, Terms and Privacy read by a lawyer, `LEGAL_DRAFT` off.
- [ ] Payments and the paywall are live, or the pricing section says when Premium opens.
- [ ] The domain is final (the page says yourcyclebuddy.com).
- [ ] Fonts served from our own domain (Poppins and Roboto now load from Google Fonts, which
      sends every visitor's IP address to Google; EU courts have fined that) or Google Fonts named
      in the Privacy Policy. Self-hosting is the cleaner fix.
- [ ] The link preview picture (`og:image` in `index.html`) points at the final domain.
