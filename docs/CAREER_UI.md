# Career mode UI: what is built, and why

What the Career screens do now, the decisions behind them, and what is still open. Update it when
they change. Career became **World Tour only** on 2026-12-27 (branch `feature/career-world-tour`);
the owner approved every screen as a preview first, kept in
[previews/career-world-tour.html](previews/career-world-tour.html). The first makeover (November
2026) and its audit are in `docs/CAREER_UI_PLAN.md`.

Goal: a rider opens Career and knows in five seconds **where they are in the season, what
the next race is worth, and how many points open a stronger team.**

House rules that shaped it (`CLAUDE.md`): no card grids, no pills, no emoji; big type you
can read from the saddle; numbers in tabular figures; keep the low-poly look.

---

## The season, in short

- 22 World Tour teams with their 2027 riders under our own names (`data/career/`). No Pro or
  Continental teams.
- 29 World Tour races, 17 Pro races and 4 championships, January to October. The first season is 2027.
- **Pro races**: every team sends seven riders of its bottom twelve (`proRaces`). They are off your
  calendar until you tick one or choose "Ride it with them". Left to the second squad, you get the
  result and no points.
- **One points total.** A World Tour one-day win pays 200 (10th 25), a race of several days 420 and
  45 a stage. Pro races pay 0.45 of that (win 90, 10th 11).
- **Points in one season open teams, and they stay open**: 8 teams at 0, 6 at 500, 5 at 1000, 3 at 2000
  (`TEAM_LEVELS` in `teams.ts`). Staying is always possible.
- **Change teams** from 1 August to the last race of the season, between races (the points come along, you ride for the new team from the next
  race) or after the season, which starts the next one.
- The champions of the first season come from `data/career/champions-2027.json`.

---

## Where the code is

| File | What it holds |
|---|---|
| `src/career/panel.ts` | The screens as HTML strings: team pick, season page, standings, my team, all teams, transfers, record, race brief, and `seasonUpdateHtml` (the line on the race results) |
| `src/career/calendarView.ts` | The calendar of the year, and a race opened in its list |
| `src/career/programme.ts` | Who a team sends to which race: the season plan of every rider |
| `src/career/lists.ts` | What the lists share: jerseys, flags, titles, stars, rating colours, fixed columns, the rider table, the team table and its panel |
| `src/career/flags.ts` | Flags drawn as SVG, and the names of the nations |
| `src/career/progress.ts` | Read-only numbers: `teamProgress`, `careerDay`, `transferWindow`, `proRaceBefore`, `racePayout`, `seasonProgress`, `seasonUpdate`, `standingIn`, `ranking`, `winRanking`, `careerTotals` |
| `src/career/classify.ts` | The points tables |
| `src/career/season.ts` | `Career`: state, saves (`adoptWorldTour` moves an old one over), `signTeam`, `leaveToSquad`, and what the screens remember (tab, month, team, sort) |
| `src/career/simulate.ts` | Races you do not ride. `quality()` is the rating score for a finish |
| `src/game/app.ts` | Career clicks (`bindCareer`), and the race results with the season line and teammate rows |
| `src/career/career.css` | Every Career screen but the race brief and the record, which are in `src/styles.css` |
| Tests | `src/career/*.test.ts` (`transfers.test.ts`: joining teams and old saves), `src/screens.test.ts` (every career screen) |

---

## The screens

### Choose a team
- The teams by level, each a list: small jersey, name, three best riders, then Mountain, Hills, Sprint,
  Time trial and Average. Each number is the average of the team's **three best** riders in that skill;
  Average is the mean of those four. Averages of the whole team were tried and dropped: they made
  every team look the same.
- On the right the marked team: jersey, its best rider for each kind of road, your country, and
  **Start with this team**, or "Opens at N points".
- Bunch pace is folded under the list.

### Season page (the career home)
- Team, date, and the pages: Calendar, Standings, My team, All teams, Transfers. Page names are in
  capitals on every Career page.
- **Next race** with its profile and what it pays; a **Pro race before that**, when there is one.
- **Teams you can join**: points this season, what the next mark opens, and a meter with the marks at
  500, 1000 and 2000. From August a button to the transfer window.
- **Season**: a mark a race, month by month. Circles are World Tour, squares Pro.
- At the bottom, quietly: your record and Download save.

### Calendar
- The year as a board: a row a month, a column a day, World Tour above and Pro below. Filled = you ride
  it, outline = you skip it. A click on a race opens it in the list underneath, a click on a month goes to that
  month's list. Buttons beside the month's name go to the month before and after.
- The list: tick, name, dates, a warning when another race has the same days, terrain, the profile of
  the hardest day, stages, and what a win pays. Your place and the winner once it is held.
- A click on a row opens the race in place, one at a time, and a second click closes it: the favourites on its
  start list (or the result once it is held), then every stage with its side profile and climbs. No page of its
  own, so no way back to look for (the owner's wish, 2026-12-27). The favourites are on every race still to come,
  ridden by you or not. A Pro race also asks whether you leave it to the
  second squad or ride it.

### Standings
- Three lists: **Riders** (the top 12 and the riders around you, a double line at the gap), **Teams**
  (all 22) and **Wins** (races, stages, both together; Pro races count). Riders and Wins stay empty, without
  your name too, until the first points and the first win of the season.

### My team, All teams
- My team: the World Tour squad with you on top, and the second squad.
- All teams: three to a row, each with its jersey, one to five stars, rider count and three best riders.
  Atlas Emirates, Yellow Hive, Red Bullion and Crimson Trek come first (the owner's order), the others
  by strength. A click opens the team: its titles in words and every rider with ratings, sorted by the
  column you press.
- A champion's jersey has a column of its own, and every column keeps its width, so nothing moves with
  what a row holds.

### Transfers
- Your team, the teams your points opened, the ones open to everybody, and how many points the others
  need. After the season it opens with how the season went.

### Race brief (Next race)
Top to bottom:
1. Race name and stats (date, distance, climbing, terrain, stage).
2. Your overall place and gap (from stage 2), what the race pays, your points and what the next mark
   opens, with **Start stage** (and Skip this race on stage 1) on the right.
3. Stage profile and bunch pace, with riders to watch beside them.
4. Teammates: on stage 1 the picker; from stage 2 you and your teammates in overall order,
   each with place and time to the leader. Then team orders.
5. **Current results · after stage N of M**: overall, sprint and mountains, the top 8 then
   you and your teammates further down in place, side by side when there is room.

### Race results (after a career stage)
- A season line under the stats: **+27 points**, the ranking move
  ("Standings 41 → 18"), total and what the next mark opens, a small meter
  (grey: where you were, orange: what this race added) and the next stage or race.
- Your row orange, teammates marked white in every table.

### Record
- Career totals first: race wins, stage wins, podiums, top 10s, stages ridden, seasons.
- Your results season by season: top 10s overall (podiums in orange), every stage you rode
  in a fold. Then the podium history of every race, as before.

### Jerseys on the screens
- A team is shown with its jersey and shorts (`kitFigure`), a name in a list with a small jersey in front of it
  (`kitMini`), both from the same baked pictures. A single team's list has the big one at the top instead.
- Leaders' jerseys show on the road only. Champions' jerseys also show as small pictures in the Title column.
- The results screen after a race is shared (`showResults` in `game/app.ts`). A Pro race and a Hill Climb show the teams'
  jerseys too, and you in your own colours (`plainMini`). With four tables side by side the jersey is
  34 px wide and the columns are tight: every rider's name fits from 1440 px.

### Layout on every screen
- Career screens use the whole screen width (16 px each side) and lay themselves out for the
  space they get. Checked at 1920, 1280, 875 px and phone width; nothing scrolls sideways.
- Thin scrollbar on the career panels, sitting against the content.

---

## Decisions

| Decision | Why |
|---|---|
| **World Tour only, and levels between the teams** | Every team is a real one's likeness and worth riding for; points still give a season a goal |
| **Marks at 500, 1000 and 2000 in one season** | Picked by the owner, 2026-12-29. They were 800, 1800 and 3000, and 3000 took top results all year |
| Pro races off by default, at 0.45 of the points | They are the second squad's; riding them helps, but the World Tour decides |
| One points total, no second ranking | One number to follow |
| A team once opened stays open | A weaker season never takes something away |
| Teammate rows use class `teammate`, never `mate` | `.mate` is the teammate picker's 5-column grid; reusing it broke the tables |

---

## Races you do not ride

`simulateRace` scores every AI rider from their ratings for the day's terrain:

| Finish | Score |
|---|---|
| Sprint | sprint 40 %, flat 28 %, hills 16 %, endurance 16 % |
| Hill | hills 38 %, medium 22 %, sprint 14 %, endurance 14 %, flat 12 % (punchy hills use the punch rating) |
| Mountain | mountain 46 %, medium 20 %, endurance 16 %, stamina 10 %, time trial 8 % |
| Time trial | time trial 72 %, flat 16 %, endurance 12 % (mountain TT mixes time trial and mountain) |

A one-day classic over short walls is scored as a punchy hill even when its last metres are flat (Flandres Monument).

### Who starts

Nobody rides everything (the owner's wish, 2026-12-27). Every team plans its year in `programme.ts`, seeded by
the career and the year (every new career draws its own luck, a season under way never changes): leaders (best rating 85 and up) skip the France Tour 1 time in 10, a classic 3 in 10, another one-day race
4 in 10, a week-long race or another grand tour 55 in 100; everybody else half as often. Nobody starts two races on one
day, more than two grand tours or more than 22 races, and the days already planned count against a rider, so
helpers take turns. Pogacnik starts the France Tour every year (`ALWAYS`) and sits out the sprint races. The
championships are not part of the plan. On your own team you choose from the riders who are free.

Over 40 simulated seasons: Pogacnik rides about 14 races a year and wins the France Tour every time, about half of
the other mountain races and 60 % of the hilly classics. The Italy Tour has 6 different winners, the Spanish Tour 12.
Pogacnik leads the season's standings in 23 of the 40 years, Evrault in 17. In races ridden with you the live AI is
more open: with everybody starting, Pogacnik won 4 of 15 test rides over the hilly classics and the Worlds.

In stage races fatigue lowers the score each day (less for riders with good recovery). A
small random spread (±1.6 on ratings of about 60–95) is added. Riders who share a bunch time
keep the order they crossed the line.

Tests in `career.test.ts` hold this: in every race the finish order follows the rating order
(rank correlation above 0.75, above 0.6 for flat sprints, median above 0.85) and the winner
is in the best-rated tenth of the field; no race comes out in name order.

---

## Still open

- Terrain badges are pill-shaped; make them plain coloured text or a left rule.
