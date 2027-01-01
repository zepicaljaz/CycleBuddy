# src/analytics: the Analytics page

Training numbers after a ride: overview, fitness/fatigue/form, power curve and zones, every ride, climbs, calendar. Visited mostly on a phone after riding, not on the trainer. What each number means and its sources: [docs/ANALYTICS.md](../../docs/ANALYTICS.md).

## What lives here
- `metrics.ts`: the training maths. Ride load (NP, IF, TSS), FTP on the day (`ftpTimeline`), fitness/fatigue/form (`loadSeries`, 42 and 7 days), form bands, ramp, power curve (`powerData`, `mergeCurves`), FTP estimate, zones, decoupling.
- `model.ts`: ride lists and totals: ride kinds, week and month buckets, sorting, segment (climb) series, `segmentRoutes` (climbs grouped by route, route ridden last first), goals, calendar grid, number formatting. A climb's best and chart use only attempts over the latest attempt's length (`ranked`); the table lists all.
- `view.ts`: the six pages as HTML strings (`analyticsHtml`), ride traces (`rideTraceHtml`), `powerRides`.
- `charts.ts`: SVG charts (load, form, columns, power curve, dots, segments). One `plot()` frame: SVG body with `viewBox` + `preserveAspectRatio="none"`, axis labels as HTML so they stay readable at any width.
- `rideReport.ts`: the report in the window after a ride, workout or race (`rideReport` gives the HTML and the headline; `bindRoadChart` is its only DOM code). `App.fillRideReport` loads it, paints it from this ride, then reads earlier rides' samples for the 12-month bests and paints again. It uses the same maths as the page, so the numbers agree. Anything not recorded is left out, never a dash. `fitness: false` (the Fitness tab is locked) drops fitness and form only: everything about the ride itself is free. Climbs compare with earlier rides and earlier laps of this ride. Classes `rr-*`.
- `icons.ts`: the line icons (`ICONS`, `kindIcon`): 24 px grid, `currentColor`, class `ic`. Use them for what carries meaning (the kind of ride, a unit, an action), not as decoration on every row.
- `shape.ts`: small ride sketches: elevation and grade profiles, power bars by zone. `routeProfile` (a built `Route` to heights plus where each climb lies) and `profileSvg` (grade-coloured side profile, climbs shaded) draw the Climbs page; it takes a structural `ProfileSource` and never imports `route.ts`.

Wired from `game/app.ts` (`loadAnalytics`, `paintAnalytics`, `loadRangePower`).

## Rules
- A climb's reverse side is its own segment (`<id>-reverse`, "<climb> – Reverse side"), sorted next to the climb by name. A real climb's way back down is the same segment as the climb. `RideSummary.reverse` marks a ride that set off against the lap.
- The page is a lazy chunk: `app.ts` loads it with `import('../analytics/view')` and `import('../analytics/model')` on first open. Outside this folder use `import type` only; a value import from here pulls the whole page into the game bundle. The public site is the exception: `/analytics` (`site/analyticsPage.ts`) shows these six tabs with an example rider and repeats the clicks of `app.ts` (`bindAnalytics`), so a new `data-*` control has to be handled in both; the homepage imports only `charts.ts` and `metrics.ts`.
- Pure functions. Pass `now: Date` in (it is on `AnalyticsState`); no `new Date()` or `Date.now()` inside metrics, model or view, so tests and screens stay deterministic.
- Zones come from `ZONES` in `training/workout.ts`. Don't define a second zone table.
- FTP for a ride is the FTP on that day (`ftpTimeline`): a new FTP test must not rewrite older rides' load.
- Samples are heavy. The Power page reads each ride's samples once per visit and keeps only `PowerData` (best efforts, zone seconds), cached in `app.ts` by `rideId:ftp`. Don't keep sample arrays for the whole range.
- UI: one column on a phone, sections divided by rules not boxed in cards, no pills or emoji, numbers in tabular figures (`font-variant-numeric: tabular-nums`, styles in the Analytics block of `src/styles.css`). `esc()` every label that comes from data.
- Rides page: weeks (`groupRowsByWeek`, Monday to Sunday) of one-line rides, classes `rl-*`. A line is one `<button data-more>` (the whole line opens the detail `#detail-<id>`; `app.ts` toggles `hidden`, `aria-expanded` and `is-open`, and swaps the text of `.rl-more-text` between "More details" and "Hide details"). The bordered "More details" label at the end of the line is what tells a player there is more; on a phone it is a full-width bar under the figures. The detail opens with Effort, Power and Body-and-speed, then **Segment times** (`segmentsByRide` in `model.ts`: the ride's named climbs in road order, each with time, power, W/kg and the gap to your best; a time over a different distance than the climb has now is listed with a dash, never compared). On a phone the segment times come first (CSS `order`). The detail holds the FIT and delete buttons (`data-fit`, `data-del`), not the line: two loud buttons on every row hid the numbers. On a phone the line is the name over Distance, Time, Climbing and Load; average and normalized power are in the detail. `rideHeadline` drops the "Free ride:" style prefix because the icon and the sub line already say the kind.
- Climbs page: routes first, one open at a time (`state.routeId`, the same `data-route` buttons close it with `''`), inside it one climb (`state.segmentId`, `data-segment`); a route with one climb is listed like any other, so the page reads the same everywhere. Classes are `ac-*` (plain `.route-*` and `.climb-*` names are taken by the Free ride lists). A route's profile needs the built `Route`, which for a real road means fetching its track first, so `app.ts` reads every listed route's profile in the background, one at a time, open route first (`loadRouteProfiles`), repainting as each arrives, and passes the cache in `AnalyticsContext.profiles`. Rows show a small profile (`thumbSvg`) beside the route and beside each climb, grade-coloured on a fixed metre scale like the Free ride cards (a route: `PROFILE_METRES`; a climb: 300 m, so a short hill is not a strip), the route's timed climbs traced in orange; only an opened climb gets a full one, fitted to its own height.
- Every empty state renders: a rider with no rides, no HR or no power must see a sentence, not "NaN" or a blank chart.

## Common jobs
Add a metric:
1. Write the maths in `metrics.ts` with a test in `metrics.test.ts` (known input, known number).
2. Show it in `view.ts`; add the explanation to the page's folded "What these numbers mean" text.
3. Add how it is worked out (and the source) to `docs/ANALYTICS.md`, and to `MATHS` in `site/analyticsPage.ts` if riders should read it on the website.
4. Run the tests below, including `screens.test.ts`.

Add a chart: build it on `plot()` in `charts.ts` so axes, grid and sizing match the others; give it an `aria` label and an `empty` text.

## Tests
- `npx vitest run src/analytics/metrics.test.ts`: ride load, FTP over time, fitness/fatigue/form, power from samples.
- `npx vitest run src/analytics/model.test.ts`: kinds, totals, segments and goals, calendar, formatting and charts, ride traces, every page.
- `npx vitest run src/analytics/rideReport.test.ts`: the report after a ride.
- `npx vitest run src/screens.test.ts`: each analytics page with rides and with none; fails on "undefined", "NaN", "Infinity" or empty output.

## Traps
- NP itself is computed by the recorder (`game/recorder.ts`) when a ride is saved, not here. A change to NP maths goes there and only affects new rides.
- Form is yesterday's fitness minus yesterday's fatigue (TrainingPeaks convention), not today's.
- `model.ts` imports `ROUTES` from `routes/definitions.ts` (route names and sketches in the climb catalog), so that module is part of this chunk's dependencies.
- The `power` cache key includes the rounded FTP; changing how FTP on the day is found invalidates it, which is intended.
