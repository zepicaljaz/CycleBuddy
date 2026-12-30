# src/ui: HUD and ride panels

What the rider sees during a ride, plus shared DOM helpers. Menu screens are built in `game/app.ts`, `game/*View.ts`, `career/panel.ts` and `analytics/view.ts`, but the same look rules apply there.

## What lives here
- `hud.ts` (`Hud`): metrics (power, W/kg, cadence, HR, speed), brake/draft flags (the Draft and Brake flags sit side by side in `.hud-flags`, Draft first so it never moves when Brake appears; the Brake light is `BrakeLight`: on for the rider's own brake, set by the app every frame, or the bike's corner braking, set by the 10 Hz update; never write the light from one source alone), map, top bar (climb or lap), ride stats, standings / coach side panel, profile, group gaps, countdown. While climbing, the big climb banner at the bottom right (`updateClimb`, `.hud-climb`) stands in for the top bar; career stages keep both, workouts have no banner. The map stays on the left; the standings list shows as many riders around you as fit above the banner, 3 to 11 (`nearbyRows` measures the panel once per window size, `standingsRoom` counts); rows sit closer on windows 900 px tall or less. Check a change there at 1480×722, 1024×768, 820×1100 and 375×812: every row on one line, nothing under the banner.
- `minimap.ts` (`Minimap`): nearby road, wider road and full loop maps.
- `profileChart.ts` (`ProfileChart`, `CssSize`): elevation profiles for the HUD, cards, loading screen and stages. All share one height scale (`profileScale`: a chart is `PROFILE_METRES` high), so never fit a route's profile to its own range.
- `roadPanel.ts` + `roadPanel.css` (`roadPanel`, `climbProfileSvg`, `routeProfileSvg`, `outlineSvg`, `mountRoadPanel`, `bindRide`): one climb or route shown whole, side profile and road from above with a dot riding both. The homepage (`src/site/`) uses all of it; the road picker has its own panel and finer profile (`game/roadDetail.ts`, `game/roadProfile.ts`) and takes `outlineSvg`, `mountRoadPanel` and `bindRide` from here, so after a change to those look at both. It is the one exception to the shared height scale: each profile is fitted to its own frame, with its heights written on it. The profile is SVG drawn at the size its frame is shown, and drawn again when that changes; the dot stops by itself when the panel leaves the page.
- `roadAhead.ts` (`RoadAhead`): grade, next pitch, km to the top, zone. It sits in the left column between the metrics and the map.
- `climbPace.ts`: the banner's gap to your best (`bestSplits`). It reads the best ride's samples and gives your time at each metre of the climb as you really rode it; `game/app.ts` loads them at ride start (`loadBestSplits`) and after a new best on the ride. Never compare with a modelled or even-paced rider: with no samples the gap is `--`.
- `roadbook.ts`: roadbook profile (`drawRoadbook`). `rideBar.ts`: lap bar and the climb banner's numbers (`climbAhead`, `climbProgress`). "To climb" is the uphill metres still ahead (`Route.ascentOver`), never summit height minus height now: that rises in a dip. Both take the climbs of the way the rider faces (`climbsFor(route, direction)`): turned around, the banner and bar show the reverse sides, never a climb as a descent. A whole lap (route card, loading screen, the ride's lap chart, the top bar) is drawn and counted from `lapOrigin(route, direction)`, not metre 0: reversed, the start line can be partway up a climb, and the lap starts below it instead. Climb highlights come from `onLapClimb` / `climbRuns` per chart slice, so a climb across the start line is one piece. `riderTag.ts`: label over the AI rider under the mouse.
- `helpContent.ts`: trainer setup and help text (`HELP_SECTIONS`), and the `credits` section the data licences need (home → Credits opens Help on it; keep it in step with `ATTRIBUTION.md`, `screens.test.ts` checks the must-haves). On the ride screen of a road built from map data (`route.def.track`) the HUD shows "© OpenStreetMap contributors" small under the profile (`#h-credit`).
- `dom.ts`: `$`, `$$`, `esc`, `toast`, `climbToast` (finished climb: time, watts, W/kg), `personalBestPopup` (a beaten best), `gradeColor`.
- `tutorial.css`: the tutorial over the screens (`game/tutorial.ts`). Its steps light HUD panels and buttons by id or class; rename one and its step in `game/tutorialSteps.ts` changes too.
- `menus.css`: home menu styles. Most HUD styles are in `src/styles.css` → "Broadcast skin" section.

## Look rules
- Big type, readable from the saddle at 2 m. Numbers that change use tabular figures (`font-variant-numeric: tabular-nums`) so they don't jitter.
- No card grids, no pills, no emoji (the conventions test fails on emoji in `src/`, `styles.css`, `menus.css`). Typographic marks like ★ are fine.
- Keep the broadcast look: display font, uppercase headings, glass panels already in `styles.css`. Reuse classes before adding new ones.
- Escape every name or user string with `esc()`.
- The four play menus (Free ride, Hill climb race, Training plans with its plan and route pages, Career mode) share one window: the full screen width minus an edge gap, the same top and bottom gaps, the same head, body and foot spacing. The numbers are `--win-side`, `--win-top`, `--win-bottom` and `--win-pad`, set on `#panel` in `styles.css` ("play menus" rules, with tablet at 1000 px, phone at 760 px). A new play menu joins the `:is(.screen-…)` lists there; never give one screen its own width or phone offsets. Check all four at desktop, tablet (768) and phone (375) widths.

## Update rules
- The HUD and road-ahead panel update at 10 Hz (called from `app.ts` every 100 ms), never per frame. The standings side panel refreshes every 400 ms.
- Only write what changed: `Hud.text()`, `html()`, `style()` and `RoadAhead.set()` compare against the last written value and skip the DOM write. Use them for every new field; never set `textContent`/`innerHTML` directly in `update()`.
- Cache element lookups (`Hud.node()`); no `querySelector` per update.
- Canvases: draw the static part once to an offscreen canvas keyed by what it depends on (route id, range, direction, size), then blit it and draw only the moving marker. `Minimap.loopCache` and `ProfileChart.cache` do this; key changes on resize.
- Read element sizes through `CssSize` (ResizeObserver), not `clientWidth` per draw, to avoid forced layout.
- Per-frame and per-update cost rules: `docs/PERFORMANCE.md`.

## Add a HUD field
1. Add the element to the `Hud` constructor markup with an `id`.
2. In `update()`, compute the string and write it with `this.text('#id', value)` (or `style`).
3. Style it in the "Broadcast skin" section of `src/styles.css`, tabular figures for numbers.
4. If it needs data from the ride, add a getter on `RideSession`, not a calculation over the field in the HUD.

## Tests
- `npx vitest run src/ui/minimap.test.ts src/ui/hud.test.ts src/ui/rideBar.test.ts src/ui/riderTag.test.ts`
- `npx vitest run src/screens.test.ts` for menu screens and the help text.

## Traps
- `ProfileChart.draw()` samples 301 elevations and builds the `ys` array on every call, before it checks the cache key; only the drawing is cached.
- `Hud.updateSide()` rebuilds the side panel with `innerHTML` every 400 ms without the changed-value check, so listeners inside it are lost each time; wire clicks on a parent.
- `CssSize` reads 0 until the ResizeObserver fires on hidden elements; `ProfileChart` clamps to 10 px.
- The climb panel is the same height for every climb: the name never wraps at full size (`fitClimbName` in `hud.ts` shrinks it, or gives two small lines) and the grade badge has one width.
