# src/game: the app shell and one ride

`app.ts` is the whole game UI: screens, navigation, keys, the render loop, results, top bar, pause dialog. `session.ts` is one ride. No framework: screens are HTML strings set with `innerHTML`, then listeners are wired.

## What lives here
- `app.ts` (`App`): screens (`Screen` union + the `views` record in `render()`), `go(screen)`, the paths under `/play` (`playPath.ts` builds and reads them; `currentPlayPath`, `syncPlayPath`, `applyPlayPath` in `app.ts`): `/play/career`, `/play/hill-climb`, `/play/free-ride[/<list>]`, `/play/training[/<plan>[/road[/<list>]]]`; the My races tab and every other screen stay on `/play`, `loadWorld()` (fetches a real loop's file first), `startRide(mode)`, `loop()`, `advanceSession()`, pause (`showPause`), finish and results.
- The world behind the menus: `MENU_WORLD` (`lombardy-lakes`, a Green Hills real loop chosen for its mix of objects, 2026-12-19) on every app start, with the flyover at `MENU_WORLD_START` (900 m, beside the first lake; the first climb is in the woods). The boot screen stays until every chunk within `SETTLED_RADIUS` (1500 m) of that start is built at its final detail (`waitForTerrain(…, settled)`, `Terrain.progressWithin`, 15 s at most): the start is set in `mountWorld` before the wait, else the wait is for the ground round another place and the lake is still refining when the menu opens. After a ride the menus keep that ride's world. If the loop file cannot be fetched the menu opens on `MENU_WORLD_FALLBACK` (a generated world). Home's "Today's climb" card is separate and does not change the world.
- `session.ts` (`RideSession`): state (`countdown` → `riding` ↔ `paused` → `finished`), physics steps, distance/energy/climbing, trainer commands, climb segments, workout following, FTP test.
- `outOfSaddle.ts` (`OutOfSaddle`): who stands on the pedals (`RiderPose.stand`; the look is `world/riderStand.ts`). The player in every mode: 3 s power (the HUD's number) at 110 % of FTP or more, seated again after 3 s under it, at once under 90 %. AI riders only in road races (`config.career`: Career and Pro race): `outOfSaddle` in `ai/road.ts`, plus the sprint for the win (nobody gets up to sprint once a rider has finished). Physics steps only note their time (`defer`); `riderPoses` settles it once per drawn frame.
- `boot.ts`, `playBoot.ts`: startup (which account owns local data) and the loading screen. `main.ts` (one level up) lazy-loads the game or the site.
- `hillClimbs.ts`: `hillClimbs()` is every Hill climb race: each climb of `HILL_CLIMB_MIN` (3 km) or more on the generated loops, every real-road loop, every Real route and the real climbs, original side and far side (a real climb on one road ridden both ways is one race). `climbKindOf`: real climbs and Real routes are "Real climbs", the rest "CycleBuddy climbs". `hillRoadsReady`/`ensureHillClimbRoads`: the list waits for every track and loop file. `app.ts` caches the list once they are in. `hillClimbs.test.ts` checks it.
- `roadPicker.ts` + `roadDetail.ts` + `roadProfile.ts`: the step where the rider chooses the road, one for Free ride, Hill climb race and Training (`freeView`, `climbView`, `trainView` in `app.ts` give it rows, sorts and the detail to show). List with search and sorting on the left, the chosen road on the right. Each screen keeps its `PickState` (sort, search) in `app.ts`. Only the chosen road's file is fetched (`loadRoad`); until then the index figures show and the rest are dashes. `render()` stops the last picker. A new climb, loop or route shows up by itself. "Ride in reverse" is for laps only (loops, Real routes), never a real climb (decided 2026-12-26).
  - **Fixed layout (decided 2026-12-25):** the homepage's arrangement (`roadPanel`): the name (two lines at most, growing upwards) with the figures in one row on its right, ending on one line; the description under both, over the whole width; the side profile and the road from above side by side, one height; then colours, estimate, best time, credits and a lap's climbs. Where the road's pane is under 830 px the row of figures stands under the name instead. Every part has a reserved height in em (`.rd` in `styles.css`), the em follows the window, and only the profile takes what is left. So nothing moves with a name's or a text's length, and nothing scrolls from 1024 × 768 and 1280 × 650 up. Figures always stand in the same slots, a dash when there is none. A longer name or text than today's longest must be checked there: Vaalserberg (longest name), Krvavec (longest text), Wall Lanes (ten climbs, two tables).
  - **Profile (`roadProfileSvg`):** slices of 25 m on a climb, up to 700 on a lap, coloured with `gradeColor`, the ride's own scale (not the roadbook's `gradeColour`). Under a climb the average of each km. Heights are measured on the ridden road, so figures can differ a little from the published ones the homepage shows; on a real climb the road is as even as its published profile.
- `homeView.ts`: home menu HTML (`homeHtml`, `HOME_KEYS`). `proRaceView.ts` + `quickRace.ts`: Pro race setup page and its stage launch.
- `recorder.ts`: one sample per second, ride stats. `accountProfile.ts`, `climbRecord.ts`, `estimates.ts`: the rider record on the account, climb segments, lap-time estimates.
- `garageView.ts`: the Bike and kit screen (`garageHtml`): jerseys, frames, wheels, colours. Everything is free (Coins were removed 2026-12-26); a click puts a part on. The colours are the ones not on the jersey (`PAINT_FIELDS`); `colors.frameText` is the brand's lettering on the frame, automatic (`decalColor`) until chosen, and choosing a jersey makes it automatic again. What accounts bought with Coins stays stored and unread (`FROM_COINS` in `server/profile.js`).
- `accountProfile.ts` and `server/profile.js` decide alike which copy of a rider wins: the latest save, except that a fresh install (72 kg, 230 W, first look) never replaces a real rider.
- `playerKits.ts`: the eighteen drawn jerseys (`PLAYER_KITS`: id, name, sponsors, the colours that go with it), putting one on (`wearPlayerKit`), and their row on the Equipment screen (`playerKitsHtml`). There are no plain jerseys any more: the first, Aero Club, is the default (`DEFAULT_KIT`), and `settleLook` puts it on every profile without a drawn one. Worn through `profile.colors.kit` in every mode but Career. The riders of Free ride and Training wear them too (`strangerLook`: a jersey and its paint, any bike and wheels), and so do the riders behind the website's front page (`HERO_JERSEYS` in `src/site/homePage.ts`; after a change to its first four, remake the still with `scripts/hero-still.mjs`). Drawn in `playerKitArt.ts` (nature), `playerKitArtMore.ts` (patterns), `playerKitArtCraft.ts` (Kintsugi) and `playerKitArtClub.ts` (seven plain club kits, laid out after a picture the owner chose) with the pens of `career/kitPen.ts` and the tools in `playerKitTools.ts` (patterns that meet at the seams, level lines, scattered pieces); the game loads only the images baked from them.
  - All names on them are invented, and none is a Career team's sponsor. A club kit carries only the club's name, which is the jersey's; its `sponsors` text says what the club is. `playerKits.test.ts` checks that against the teams; a web search checks it against real companies.
  - Change or add one: edit the drawing, look at `/kits.html?own`, run `node scripts/kits/bake.mjs own` on a Mac and open the address it prints, check `/preview.html?scene=kits&own`, commit the images with the drawing. A new one also goes in `PLAYER_KITS` and in `JERSEYS` in `server/profile.js` (else the account drops it). One taken out goes from both lists, with its drawing and its two images; a rider still wearing it gets Aero Club.
  - Lettering on the thigh starts below 13 cm from the waist, or it smears over the hip; text above 10 cm on the chest disappears over the shoulder.
- `descentEfforts.ts`: `isDescentEffort` (a climb time faster than the flat speed for its W/kg in a full draft, +10 %, was ridden downhill) and `removeDescentEfforts`. `App.dropDescentEffortsOnce` runs it once per computer after the first sync (`cb-descent-efforts-cleared`) and saves the rides it touched to the account again; sync and the ride save skip such times too.

## What runs when
- `loop()` every display frame (requestAnimationFrame). Menus draw at ~30 fps (`MENU_FRAME_MS`) on every window size; behind a glass panel that covers ≥ 55 % of the window (`updateMenuCover`, from a `ResizeObserver` on `#panel`, not a layout read) `graphics.lite` turns bloom off, at the same frame rate. Home, the career hub and the garage never count as covered. A ride draws every frame, render `dt` capped at 0.1 s.
- `advanceSession(now, maxSec)` first, every frame: steps the ride to real time in chunks of ≤ 0.1 s, capped at `FRAME_CATCH_UP_SEC` (5 s). Autosaves the active ride every 30 s.
- Hidden tab: frames stop, so a 1 s `setInterval` calls `advanceSession(..., BACKGROUND_CATCH_UP_SEC)` (75 s, because Chrome throttles background timers). `sessionClock` is shared, so nothing is stepped twice.
- `RideSession.update(dt)` splits each chunk into physics steps of ≤ 0.05 s: `sim.step()` (the peloton, `src/ai/CLAUDE.md`) + `meter.update()`. That is the hot path.
- Then `world.update()` every frame; HUD, road-ahead panel, tools, segment announcements and career sync every 100 ms (`hudTimer > 0.1`).

## Rules
- Per frame and per step: no allocations, no string building, no DOM reads. Reuse buffers (`laneUsers`, `garagePose`). See `docs/PERFORMANCE.md`.
- Ride time comes from `advanceSession` only. Never step the session from anywhere else, or a ride gets stepped twice.
- Trainer: free ride and races send `devices.updateGrade(feltGrade * difficulty)` and `setErgWatts(null)`; workouts drive ERG. Pausing calls `devices.releaseToFlat()` (pause, finish, leaving a ride). Keep that in any new exit path.
- Leaving the tab releases the brake and look-back (`visibilitychange`).
- Real-road tracks load on demand (`src/routes/real/CLAUDE.md` → Loading tracks): `await ensureTrack(id)` / `ensureAllTracks()` before `realClimbRoute` or `defById` on a real climb. A screen that needs them renders without them first (index numbers or "Loading") and re-renders when they arrive.
- Escape every user or data string in HTML with `esc()` from `ui/dom.ts`.
- No `alert()`/`prompt()`; no new `confirm()` (the conventions test caps it at 3). Use an in-game dialog.
- `app.ts` is ~3700 lines. Put new screen HTML in its own view module (like `homeView.ts`, `proRaceView.ts`) when it is more than a few lines, so `screens.test.ts` can render it without the app.

## Add a screen
1. Add the name to `Screen` and a function to the `views` record in `render()`.
2. Write the HTML builder as a pure function in its own file; wire listeners after `innerHTML` is set.
3. Navigate with `go('name')` / `data-go="name"` buttons.
4. Add a case to `src/screens.test.ts` (fails on `undefined`, `NaN`, `Infinity` or an empty screen).
5. Update the README map ("Where everything is") if you added a file.

## Add something to a ride
1. State and per-step logic go in `RideSession` (keep `update()` allocation-free).
2. Display goes in the HUD (`src/ui/CLAUDE.md`), updated in the 100 ms block, not every frame.
3. Anything saved goes through `snapshot()` / `summary()` and `storage/`.

## Tests
- `npx vitest run src/screens.test.ts` (every menu screen renders; slow, the pro race case has a 60 s timeout)
- `npx vitest run src/game/quickRace.test.ts src/game/recorder.test.ts src/game/climbRecord.test.ts src/game/accountProfile.test.ts`
- `npx vitest run src/game/playerKits.test.ts`: the drawn jerseys (drawing, images and list agree, sponsors, the default, the riders of a Free ride, the row on the screen). `garageView.test.ts`: the whole screen.
- `npx vitest run src/game/playPath.test.ts`: every path builds, reads back, and an unknown one opens home or the nearest list.
- `npx vitest run src/game/hillClimbs.test.ts`: the Hill climb list (3 km, both sides, categories, one race per real climb).
- `npx vitest run src/game/roadPicker.test.ts`: search, sorting, headings, the panel for a climb and a route both ways round, and the profile's colours.
- `npx vitest run src/game/session.test.ts`: Free ride climb timing against the hill climb start line, and the hill climb clock.
- `npx vitest run src/game/outOfSaddle.test.ts`: when the player and AI riders stand. `PRINT_STAND_RACE=3 npx vitest run --silent=false src/game/outOfSaddle.test.ts` rides a whole Career stage (0 flat .. 3 mountain) and prints who stood, when and for how long (~10 s).
- `app.ts` has no direct tests, and `session.ts` only that one: start a ride and look.

## Traps
- New installs start at 100% trainer difficulty (`defaultProfile`); a saved profile or the account's keeps its own.
- New installs default to the Medium preset (`defaultProfile`); a saved profile keeps its own, and one saved without a quality stays on High (the old default). The preset is the ceiling for the auto step-down in `world/graphics.ts`.
- `advanceSession` resets the clock (returns without stepping) on the first call for a new session; the first frame of a ride steps nothing.
- In `countdown` the sim does not step but the trainer already gets the grade; in `finished` the rider keeps rolling (`rollOn`) but nothing is recorded.
- Hill climb: your time is line to line (`RideSession.raceClock` → `sim.ownClock`): HUD, climb banner, pause, finish card and saved climb time all read it. `sim.time` and `finishTime` count from GO; never show or save those as your climb time. The race sheet is the exception and counts from the gun (`officialTime`): places, live gaps (`sim.splitGap`), the results lists and the saved race result. The back grid rows reach the line at speed, so a clock from each rider's own crossing put you up to 7 s behind riders you were ahead of on the road.
- Reversed Career stages time each named climb from the top down (`trackClimbsBackward`). Those times are dropped on save by `isDescentEffort`; don't save a climb time without passing it.
- Two sets of climb trackers and zones: forward the road's climbs, backwards their reverse sides (`climbTrackersBack`, `climbZonesBack`). Each step resets the set of the other direction, so turning around drops an open timing. A reversed Career stage has only the back set (reverse sides inside the stage). A reverse-side hill climb's `climb.end` is unwrapped (`start - length`), so the race runs toward smaller metres.
- A climb's timer starts when the rider leaves its line (`leftStartLine`), so a Free ride that sets off on the line is timed. Saved times count as a best only over today's length (`sameClimbLength`): a start line can move.
- A time trial records only after the player's `ttStart`; `syncLaneUsers` leaves riders still on the ramp off the road.
- `render()` empties the panel while a session exists; ride UI lives in the HUD and overlay, not in screens.
