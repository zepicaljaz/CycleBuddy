# src/career: Career mode

The season: calendar, teams, riders, entries, results, classifications, jerseys, contract offers, and the Career screens. The racing itself is in `src/ai/` (see `src/ai/CLAUDE.md`); the 3D stage roads are in `src/routes/careerWorlds.ts` (generated worlds) and `src/routes/careerLoops.ts` (stretches of the real Free ride loops).

## What lives here
- `season.ts`: `Career` class (state, `load`/`save`, `launch()` builds a ride, `commit()` takes the result rows), `adoptCalendar`, `mergeTime`, `stagePrimes`, rankings, palmarès.
- `types.ts`: `CareerState` (saved, `version: 1`), divisions, race levels and profiles.
- `calendar.ts`: `RACES` (every race and its stages), stage km, terrain bands, `stageWindow`, `punchyStage`, race days and clashes. `stageRoute(world)` builds a stage's road (a real loop or a generated world); `ensureCareerRoads()` fetches the real loops the calendar rides, `careerRoadsReady()` says they are in.
- `teams.ts`, `roster.ts`, `surnames.ts`: teams and divisions; `RIDERS` built once at import from a seeded rng per team; names.
- `squad.ts`: who starts a race: invited teams, `aiField`, `champField`, the player's teammates.
- `simulate.ts`: races the player does not ride, scored from ratings (seeded by year + race id).
- `classify.ts`: points tables (`FINISH_POINTS`, CYB / continental points) and contract offer marks.
- `progress.ts`: read-only numbers for the screens (contract meter, season strip, standings). Never changes state.
- `jerseys.ts`: kit colours, leader's jerseys, national champion kits. Set at the start of a stage from last night's standings; nobody changes during it. Yellow, pink or red goes to this race's own time leader only (pink Italy Tour, red Spanish Tour, yellow every other race of several days), so never two riders in yellow: the winner of a finished tour is back in the team kit.
- `kitArtLeaders.ts`: the five drawn leaders' jerseys (yellow, pink, red, green, polka dots), with our own marks. `/kits.html?leaders` shows them, `node scripts/kits/bake.mjs leaders` bakes them to `src/assets/kits/lead/`, `LEAD_COLORS` in `jerseys.ts` holds their plain colours (helmet, bike, and the jersey until the image is in). The youth and national jerseys are plain colours.
- `kitArtChampions.ts`: the drawn world and European champion's jerseys, in the same folder and `LEAD_COLORS`. `/kits.html?champions` shows them, `node scripts/kits/bake.mjs champions` bakes them. The UCI owns the rainbow colours and bans commercial use, so the stripes are in the owner's order (green, yellow, black, red, blue) and there are no gold stars on the European one (decided 2026-12-27).
- Who wears a champion's jersey: `championsToday` in `jerseys.ts`, after the UCI rules. The road title counts in road races and road stages, the time trial title in time trials. A leader's jersey goes first, then world, then European, then the team kit. At a championship everybody is in national colours, only the reigning world champion keeps the jersey at the European one.
- Who holds the titles: `FIRST_CHAMPIONS` in `season.ts` until the first October (the riders who stand for the real champions of 2026), then each championship hands its title to the winner, ridden or simulated, and it stays into the next year. `load()` gives them to an older save still in its first season.
- `kitArt.ts` (15 teams), `kitArtMore.ts` (the other 7), `kitPen.ts`: all 22 World Tour kits drawn in detail on a cloth atlas (front, back, sleeves, legs, in cm; layout in `src/world/kitAtlas.ts`). Our own names, sponsors and emblems only, never a real team's marks; `modelledOn` is for `/kits.html` and never shown in the game. The game does not run this code: it loads images baked from it (`src/assets/kits/`), because the lettering uses the Mac's fonts.
  - Change or add a kit: edit `kitArt.ts` or `kitArtMore.ts`, look at `/kits.html`, add a new team to `DRAWN_KITS` in `teams.ts` (and set its colours there: jersey = bottles, helmet = the main colour of the drawn jersey's top, frame, and shorts for the moment before the image is in), run `node scripts/kits/bake.mjs` on a Mac and open the address it prints, then check `/preview.html?scene=kits`. Commit the images with the drawing.
  - `teamKit` gives a drawn team's riders `kit: <team id>`. `coat` in `jerseys.ts` (champion's, national, youth) removes it, `wearLead` puts a leader's jersey in its place, and `same` compares it.
  - The real teams behind the kits in `kitArtMore.ts`: North Fuel, Gold Hour and Credit Rouge follow from `KITS` in `src/ai/climbers.ts` (same first colours); the other four were picked by country and theme.
  - The player's own jerseys for the other modes are drawn with the same pens (`src/game/playerKitArt.ts`, `playerKitArtMore.ts`, `playerKitArtCraft.ts`, `playerKitArtClub.ts`): a change to a helper in `kitArt.ts`, `kitArtMore.ts` or `kitPen.ts` changes both sets, so bake both.
- `panel.ts`: every Career screen as an HTML string (`careerHtml`, `seasonUpdateHtml`). `kitFigure(team)` draws a team's jersey, `kitMini(teamId)` the small one beside a name; a new list of riders or teams uses it. The results screen after a race (`showResults` in `game/app.ts`) uses it too.
- `kitPictures.ts`: `teamPicture(teamId)`, the baked front view of a drawn kit (`src/assets/kits/figures/`), for these screens and the site's `/career` page.
- `teamOrders.ts`: the three team orders and what the teammates do. The race brief and the site's `/career` page both show them.

The public `/career` page (`src/site/careerPage.ts`) reads `RACES`, `TEAMS`, `cybPoints`/`offerPoints` and the offer marks straight from here, so it changes with the game. It shows kits (the drawn World Tour ones as pictures, the others as sketches in the team's colours) and writes no team names; the drawn kits carry their own lettering.

Docs: [docs/CAREER_UI.md](../../docs/CAREER_UI.md) (screens and decisions), [docs/CAREER_RACING.md](../../docs/CAREER_RACING.md) (how a stage is raced).

## Rules
- Career state lives in `localStorage` under `cyclebuddy-career`. `storage/localOwner.ts` clears it when another account takes the device, so keep that key name.
- Saves from older builds must keep loading. A new `CareerState` field is optional or gets a default in `Career.load()` (`parsed.x = parsed.x ?? ...`). Only bump `version` with a migration; a mismatched version silently drops the career.
- Everything is seeded (`mulberry32`, `hashString`). No `Math.random()`: the same year and race must simulate the same way, and the roster must be the same on every device.
- Race and stage names are made up. No race trademarks (see root `CLAUDE.md`).
- Screens: HTML strings, `esc()` anything that comes from data, no card grids, pills or emoji; numbers in tabular figures. `progress.ts` stays read-only.
- Terrain bands use the Free ride tags: climbing per 10 km under 50 m flat, 50–150 hilly, 150–250 medium mountain, 250 and more mountain (decided 2026-12-14). A shared edge goes to the higher band.
- A race named for a place rides that place's road (Vineyard Day on Vineyard Hills).
- A reversed stage times the climbs' reverse sides (`Route.reverseClimbs` inside the stage), not their descents. Its card and mountain primes still find the rises with `risesOnCourse` (scoring unchanged) but name them after the reverse side where one exists (`reverseSideName`).
- Most stages ride the real Free ride loops (decided 2026-12-17). The retired invented worlds keep their roads for old rides but have no stages. Every Career screen measures every stage, so the app waits for `ensureCareerRoads()` before drawing the Career view (`app.ts` `bindCareer`), and tests that touch `RACES` call it in `beforeAll`.

## Common jobs
Add a race:
1. Add a `RaceDef` to `RACES` in `calendar.ts` with stages pointing at existing segment ids from `routes/careerWorlds.ts` (`segmentById` throws on an unknown id).
2. Check it doesn't clash with races the same teams ride (`sharesDay`, `resolveClashes`).
3. `adoptCalendar` ticks it on for existing saves; nothing else is needed for old careers.
4. Run `npx vitest run src/career/career.test.ts src/screens.test.ts`.

Add a stage road: add the segment in `routes/careerLoops.ts` (a real loop, in metres) or `routes/careerWorlds.ts` (a generated world, in sections); see `src/routes/CLAUDE.md`. Then reference it here.

Change points or offers: edit `classify.ts`, update the tables in `docs/CAREER_UI.md`, run `progress.test.ts` and `career.test.ts`.

## Tests
- `npx vitest run src/career/career.test.ts`: season, results, time trials, fast-forward, pack shape; simulated finishes follow the ratings.
  Its `career stage roads` test fails when a stage rides a retired world, or a road Free ride does not list under the same name, or two Free ride roads share a name.
- `npx vitest run src/career/champions.test.ts`: the first season's champions, their jerseys in a race, the October handover, older saves.
- `npx vitest run src/career/progress.test.ts`: contract meter, payouts, season strip, standings, totals.
- `npx vitest run src/screens.test.ts`: every Career tab renders without "undefined", "NaN" or an empty screen.

## Traps
- `RIDERS` is built at import time. Changing roster maths changes every rider in existing saves (ids stay, ratings move). To make one rider into somebody else, add a line to `REMADE` in `roster.ts`: it changes that rider only.
- Saved results are not re-simulated: a save from an older build keeps its old results (see "Races you do not ride" in `docs/CAREER_UI.md`).
- `calendar.ts` imports `routes/route.ts` and `routes/definitions.ts`; `stageKm` reads section lengths (or `loopIndex.json` for a real loop) without building the road, keep it that way in loops over `RACES`.
- A stage on a real loop throws until its loop is fetched (`realLoopRoute`). `stageWindow`, `stageCourse`, `simulateRace`, `aiField` and the screens all build roads: await `ensureCareerRoads()` first.
- `Career.load()` swallows errors and leaves `state = null`, so a load bug looks like "no career". Check the console and the saved JSON.
- The Pro race (`game/quickRace.ts`) reuses Career races and rosters with no career state; `app.quickRide` stops it from writing results. Test both when changing `launch()`.
