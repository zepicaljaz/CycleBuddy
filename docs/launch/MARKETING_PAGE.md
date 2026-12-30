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
| "Are the climbs real places? No. The roads are made for the game." | 18 real climbs and 9 real routes on their real roads; the landscape loops run on real roads too |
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
3. **Show the game, not stock photos:** the live 3D world, the roads' real profiles and shapes
   from above, the game's own gradient colours.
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

**One column for the whole page.** Every section, the numbers strip and the footer use the hero's
width: 7 % of the screen in from each side, so on any screen (a 2560 px monitor too) they line up
with the hero's words on the left and its "Scroll" cue on the right. Past 2200 px of content the
column stays 2200 px and sits in the middle, the hero's words with it. Text inside keeps a
readable length (headings, leads, the setup steps); the FAQ stays a centred column and the legal
pages a narrow one. On a wide screen (1800 px and up) each price plan puts its list beside the
price, and the climb and route profiles and the workout bars grow taller.

| # | Section | What it does |
|---|---|---|
| 0 | **The way in** | The page opens dark with the CycleBuddy logo in the middle and "Scroll" under it (a thin line with light running down it). Scrolling holds the first screen in place for about two and a half screens of scrolling while the logo comes at you: it grows, its colours fade so the letters become windows onto the climb behind, and it flies on into the stem of the "b" until the letter fills the screen (the dark never fades), then the hero's words, the numbers and the nav come in. Clicking "Scroll" rides through it. See "The way in" below |
| 1 | **Nav** | Logo · Real climbs · Real routes · Career (the `/career` page) · Training · Analytics (the `/analytics` page) · Pricing · FAQ · Sign in · **Start free** |
| 2 | **Hero** | "One trainer. Endless ways to ride." One line under it names all of the game: real climbs and routes, hill climb races, a Career season, training plans. **Start free** / See the climbs, and a "Scroll" cue with a line at the bottom right on a desktop. Nothing else: the hero is short (title at most 80 px) so the numbers strip below shows on the first screen, on a laptop and on a phone. Behind it a still at once, then the live 3D world of a real climb with riders in eight of the game's drawn jerseys (`HERO_JERSEYS`, `src/site/homePage.ts`: light files that differ from far off), captioned with the road's real name ("Live in your browser: Passo Giau"). The still is the live world's first frame, from the same camera with the riders where they start, rendered at 3780 × 1400 and laid out exactly like the world's canvas, so the fade from one to the other can't be seen. The world waits for its whole ground before the fade and holds still until the fade is over. Remake it with `scripts/hero-still.mjs` when the look, the camera or the first four jerseys change |
| 3 | **Numbers strip** | Five numbers from the game's data, each with an orange rule, grouped under the way to ride they belong to (a small label with a line over the group, a link to its section): real climbs, real routes and landscape loops under "Free ride and hill climb races", races a season under "Career", training plans under "Training" |
| 4 | **Ways to ride** | "Game modes: How do you want to ride today?" (no count: the hero says "Endless ways to ride"), one plain line, then Free ride, Hill climb race, Career, Training in four columns divided by thin rules (no card grid), each with a small line drawing: a road over hills, riders racing to a summit, the season's months, a workout's intervals |
| 5 | **Real climbs** (the main section) | A climb explorer: the climbs in one row that scrolls sideways ("Scroll" with a short line and two small arrows at the right, grouped by country), so more can be added without the section growing; above it a line, "New climbs and routes every week", with a green dot and a link to the weekly email; the chosen one, full width under the row, shows its length, climbing, average and steepest gradient, hairpins and summit height, one line about the road, the road from above (foot to summit), its kilometre-by-kilometre profile in the gradient colours, and **where the profile comes from** (the sources, named). A climb timed from 2 km or more up its road (Covadonga) is shown from the timed start. No Free marks on the climbs: this section shows them all alike, and what is free is on the pricing. A rider dot rides up the profile and along the road from above at the same time; pointing at either shows that kilometre |
| 6 | **Real routes** | The famous loops in the same sideways row, shown the same way: country, length, climbing, the road from above, its profile with the passes marked, and the dot riding round both. The same "New climbs and routes every week" line |
| 7 | **Career** | "Career mode: Your single-player pro career", saying at once it is you against an AI peloton, no other players needed. The calendar January to October as a strip, races per month, the free months marked. Team orders, jerseys, contracts. **How Career works** opens `/career` |
| 8 | **Training** | "18 training plans, built on your FTP", saying plainly what ERG does (the trainer sets each interval's power). Short: plans in ERG, FTP test, one workout drawn as power bars. Link to the full plans page |
| 9 | **Analytics** | "See what your rides add up to": the game's own fitness chart for an example rider (last 12 weeks, with fitness, fatigue and form today), beside it three questions Analytics answers. Marked as an example. **Look inside Analytics** opens `/analytics` |
| 10 | **Your setup** | What you need: smart trainer (Bluetooth FTMS, or FE-C), Chrome or Edge on Mac or Windows. Trainer brands. No virtual trainer: it is switched off for players at launch. Rides to Strava or Garmin as FIT files |
| 11 | **Pricing** | The two plans only: launch price with the regular price and its date, monthly / yearly, four ticked lines each. A link to **/pricing** for the rest |
| 12 | **FAQ** | 9 questions (none about riding without a trainer: the virtual trainer is off at launch), true for the game as it is, in one centred column, each question centred in its row, rows divided by thin rules (no boxes); a line to write to us under them |
| 13 | **Final call** | Start free |
| 14 | **Weekly email** | "What's new, every week": the new climbs and routes, what changed, what is coming. An email field and **Sign me up**, a line under it (one email a week, one-click unsubscribe, never shared, Privacy Policy). Saved by `POST /api/newsletter`; sending is not built yet ([OPERATIONS.md](OPERATIONS.md) → Email) |
| 15 | **Footer** | Business details, Terms, Privacy, Cookies, Refunds, Health and safety, Credits, contact |

**Motion as you scroll.** The sections come in as they scroll into view, tied to the scroll itself
and slow enough to watch: each moves over 60 % of the screen's height of scrolling (or, for a
tall block, 48 % of its way across the screen), so a line settles a little above the middle
(near the bottom of the page that would never finish, so the final call and the email take a
shorter way):
eyebrows and headlines slide in from the left, the lines under them follow a step behind, the
climb and route pickers come from the right and their panels grow into place, the four ways to
ride rise one after another with their drawings rolling in from the left, the Career months come
in from the right and the four steps ride in from the left one by one, the workout's bars rise,
the setup steps come from the left, the Free plan from the left and Premium from the right, the
questions rise one by one, and the final call and the email form meet from both sides.

**Left out:** "How real is real" (how the roads are built, in four steps): the climbs section
already says the gradients come from published profiles, and the footer says where the roads,
gradients and terrain come from, with a link to Credits. Also left out: the "While you ride" spec list (arches, jersey colours), the Strava block with its
logo, the difficulty badges section, and the hill-climb rule details. They are true but small,
and they pushed the real roads down the page.

## The way in

Decided 2026-12-21: the live 3D hero takes a few seconds to load, and the still before it was too
noticeable as the first thing on the page. The page now opens on the logo instead, and the climb
first shows through the letters, so neither the wait nor the fade from still to live world is
the first impression.

- **How it works** (`homePage.ts`, `intro`; `site.css`, "The way in"; `home.ts`, `bindIntro`): the
  hero and the numbers strip sit in a sticky box with a spacer of 260vh under it (`--intro-run`).
  Over them, the dark with the logo's letters cut out of it (an inline SVG: a rectangle far
  bigger than any screen, then the letters' outlines from the logo file, `logoOutline.ts`, holes
  inside letters filled again by even-odd) and the logo in its colours on top, in the same box.
  Each step is a CSS animation tied to the page's scroll, with `--a` and `--b` saying where in
  the run it starts and ends.
- **Into the b** (decided 2026-12-21): the dark stays to the end. The zoom grows the logo's box
  around the middle of the b's stem (x 99.83, y 11.6 of the 210 by 30 logo; the stem is solid
  from x 96.95 to 102.7 and y 3.2 to about 19.5) until the stem covers the whole screen, over
  the first 168vh of scrolling (65 % of the run); the hero's words, the numbers and the nav then take the rest, slowly, one after another. How deep that is depends on the screen (a laptop about 65 times,
  2560 px wide about 100, a phone about 50): `bindIntro` (`setZoomDepth`) works it out with 6 %
  to spare and sets the steps `--z1` to `--z15`, each the full depth to the power (its place)^1.7,
  slow at first, then faster and faster. Then the hero's words, the numbers and the nav come in.
- **Five stages:** a layer moved by the browser's compositor is drawn once and then stretched, so
  one layer at 40 times its size blurred the stem's edge over 40 pixels. The zoom is five layers
  the size of the screen (`.intro-stage`), each with the logo drawn bigger than in the last (the
  full depth to the power n/5, `--s1` to `--s4`, set by `setZoomDepth`). All follow the same zoom,
  and each is stretched at most about 2.5 times before the next takes over. The next is on just
  before the last goes off, by opacity, so the page never shows through.
- **Why it stays smooth:** every step animates only `transform` and `opacity` (a test checks the
  keyframes), so Chrome and Edge, and Safari from 26, run all of it on the compositor beside the
  scrolling. Building the 3D world (`new World`) holds the page's main thread for about two
  seconds in one piece (measured 2026-12-21 on the dev server). Until 2026-12-30 the zoom from 6
  times on was redrawn on that thread: when it was held, the logo froze and the page scrolled on
  behind its letters. **Never put a step of the way in on the main thread again.** The world's
  code and data load at once, and it is built when the logo is on screen and the page has not been
  scrolled for 0.3 s, or once the visitor is past the way in, whichever comes first (`home.ts`,
  `startSite`). Until it is built the letters show the still (the world's own first frame).
- **Browsers without scroll timelines** (Firefox today): the same animations, paused, moved by
  `--intro-p` that `bindIntro` sets from the scroll once a frame; the sections come in once as they
  scroll into view, played over 1.8 s.
- **Reduced motion:** no way in and no motion; the page opens on the hero, as before.
- **Done:** past 66 % of the run (the stem covers the screen at 65 %) `html.intro-done` is set: the
  veil is hidden and the nav takes clicks. A keyboard user tabbing into the first screen or the nav jumps past it.
- The page must scroll on the viewport: `body` is not a scroll box on the site (`overflow:
  visible`), and the page clips sideways with `overflow-x: clip` on `.site-page`, or neither sticky
  nor the scroll timelines would work.

## The pricing page

`/pricing` (`src/site/pricingPage.ts`): the same two plans, then Free and Premium side by side
in groups (Ride, Race, Train, Analytics, Bike and kit, Trainer and data) with ticks and dashes, then "How
paying works": trial, launch price kept, cancel any time, refund, nothing lost, VAT and Stripe.
Every line comes from `src/site/offer.ts` (`PLAN_FEATURES`, `PLAN_HIGHLIGHTS`, `PRICE_NOTES`).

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
If the founder offer comes back, it needs that count on the page (PRICING.md, Pricing page layout). The free plan is decided (2026-12-30): PRICING.md, Free vs Premium.

## Climbs and routes: shape and profile, no pictures

Each climb and route is shown by its shape from above and its side profile, not by a picture.
Pictures rendered by the game were tried (2026-12-20) and dropped: low-poly mountain roads look
much alike in a still, while the shape of the road and its profile tell one climb from another
at a glance. The live hero is the one place the 3D world is shown.

The outlines and route profiles are `src/site/siteRoads.json` (`node scripts/site-roads.mjs`;
`tests/site.test.js` fails when it is out of step with the real roads). A climb's outline runs
from its foot to its summit, a route's the whole way round, with evenly spaced points, so the
rider dot can sit at the same fraction of the way on the map and on the profile
(`bindRide` in `src/ui/roadPanel.ts`). Climbs and routes share one panel (`roadPanel` in the same
file; the game's road picker has its own panel since 2026-12-25): a head with the name
on the left and the figures in one slim row on the right, one line about the road, then the
profile and the road from above side by side in two frames of the same height, each with a
caption bar (the profile's carries the readout), and the colour key and sources along the
bottom. The profile is drawn at the size its frame is shown (`mountRoadPanel`,
drawn again when that size changes), so its text keeps its size on every screen. On a phone the
two frames stack.

## Before publishing

- [ ] Owner confirms the prices (`src/site/offer.ts`). The free tier is decided.
- [ ] Business details filled in, Terms and Privacy read by a lawyer, `LEGAL_DRAFT` off.
- [ ] Payments and the paywall are live, or the pricing section says when Premium opens.
- [ ] The domain is final (the page says yourcyclebuddy.com).
- [ ] Fonts served from our own domain (Poppins and Roboto now load from Google Fonts, which
      sends every visitor's IP address to Google; EU courts have fined that) or Google Fonts named
      in the Privacy Policy. Self-hosting is the cleaner fix.
- [ ] The link preview picture (`og:image` in `index.html`) points at the final domain.

## The Career page (/career)

How a season works, in four steps, each one something to try. Every number comes from the game
(`src/site/careerPage.ts` reads `src/career/`), so the page changes with it.

1. **Pick a team.** The 22 World Tour teams in four levels: open from the start, from 500, 1000 and
   2000 points. Picking a level shows its teams' kits as the game draws them. The page writes no team
   names; the drawn kits have theirs on the chest.
2. **Choose your races.** The season by month, each race a mark in its level's colour; pick a
   month to see its races (date, level, one day or stages, profile, distance, the grand tours'
   leader's jersey). The free months are marked.
3. **Race them.** Bunch pace: the three sliders from the race brief, in W/kg, turned into watts for
   the weight you type. Team orders: the three orders, each drawn on a sketch of a stage (where the
   teammates work). The sketch is a drawing, not a real road.
4. **Move up.** A points sum: add results (World Tour and Pro wins, stage race wins, a grand tour
   stage, the world title) and see which teams they open, against the 500, 1000 and 2000 marks.

Then the free months and **Start free**.

## The training plans page: Try it

Above the plans, **Your FTP, your watts**: type an FTP and the eight zones show their watts. Beside
it a workout explorer: any plan, any week, any workout, drawn in zone colours with FTP dashed.
Moving along the chart (or tapping it, or the arrow keys) shows the minute, the target in watts,
the zone, the cadence and the step's words. It opens on the main set of the plan's first hard day.

## The Analytics page (/analytics)

What the game's Analytics shows, with the real screens (`src/site/analyticsPage.ts`):

1. **Look around.** The game's own six tabs, all working: open a ride, pick a climb, change the range.
   The rider is an example and the page says so. Their half year of rides is invented, then ridden by
   the game's physics on real roads and measured by the game's formulas (`src/site/exampleRider.ts`), so
   every number agrees with every other. Saving, deleting and backups are left out.
2. **Six tabs, one question each.** What each tab answers, and whether it is Free or Premium (from
   `FREE_ANALYTICS`).
3. **Try it.** Eight weeks of training: fitness today, rides a week, load per ride, and whether the last
   week is easy. The chart and the form on race day come from the game's formula.
4. **The numbers.** How each one is worked out, in step with `docs/ANALYTICS.md`.

The page does not say Analytics works on a phone: the FAQ says phones are not supported yet, and nobody
has tried the signed-in game on one for this.
