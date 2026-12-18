# AI descending: what happens and what to change

Status: research only, 2026-12-18. No code changed yet. Waiting for Domen's go-ahead on the proposals below.

## The reports

1. **Free ride.** Coasting downhill at 0.4 W/kg, an AI rider passed at 2.4 W/kg. Pushing 7-8 W/kg did not
   catch him: he stayed about the same distance ahead.
2. **Career.** Descents have caused trouble before. Check every descending parameter.
3. **Hill Climb.** On a short descent inside the climb, the AI riders usually ride away.
4. **Free ride, long descents.** Small groups merge into trains of 20+. The front riders pedal about
   3.4 W/kg, the riders behind show 0.0 W/kg and still follow easily.

## How the AI moves today

All three modes use one physics model (`src/physics/cycling.ts`: `stepSpeed`, `steadySpeed`) for the player
and the AI. Every rider has the same air drag, `DEFAULT_CDA = 0.32`, whatever their size
(`makeBikeParams`). Riders differ only in how their power is chosen, and Career adds a pace lock on top.

| Mode | AI power on a descent | AI speed on a descent |
|---|---|---|
| Free ride | Their fixed FTP at every slope (`decide`, `peloton.ts` ~1190). No taper, no spin-out. | Pure physics, same as you. |
| Free ride buddy | The flat effort on every descent (`buddyWkg`). | Pure physics between climb gates. |
| Hill Climb | Their full climbing effort at every slope, dips included (`decide`, ~1197). | Pure physics, same as you, plus drafting between AI riders. |
| Career | Tapers with the slope (`DESCENT_SHARE`, `road.ts` ~508): 60% of flat at -3%, 20% at -6%, none from -10%. | Pace lock, held within `PHYSICS_SLACK` (0.5 m/s) of their own physics (`peloton.ts` ~184, ~922). |

## What was measured

All numbers come from the real game code (`RideSim`, `stepSpeed`), run headless in a scratch test that
is not in the repo. The player is 72 kg (the starter weight) on an 8 kg bike.

### Free ride: why the gap did not close

The scenario: an AI rider at 2.4 W/kg, 20 m ahead, at the speed his power holds. You start from your
coasting speed at 0.4 W/kg and go to 7.5 W/kg. Free-ride riders at 2.4 W/kg weigh about 78 ± 4 kg
(`bodyMass`: lower W/kg means heavier), so 82 kg is a common case.

Steady speeds, km/h:

| Slope | You, 7.5 W/kg | AI 78 kg, 2.4 W/kg | AI 82 kg, 2.4 W/kg | AI 82 kg, coasting |
|---|---|---|---|---|
| -4% | 62.3 | 53.1 | 54.2 | 45.8 |
| -6% | 68.7 | 61.8 | 63.1 | 57.1 |
| -8% | 74.9 | 69.6 | 71.2 | 66.5 |
| -10% | 80.7 | 76.8 | 78.5 | 74.7 |

Gap to the AI after you start pushing 7.5 W/kg (82 kg AI at 2.4 W/kg):

| Slope | 0 s | 10 s | 20 s | 30 s |
|---|---|---|---|---|
| -4% | 20 m | 28 m | 16 m | caught |
| -6% | 20 m | 28 m | 20 m | 7 m |
| -8% | 20 m | 29 m | 24 m | 16 m |

That matches what you saw. Four things add up:

1. **You start slower.** At 0.4 W/kg you were 6-8 km/h slower than him when he passed. At 60-70 km/h an
   extra 400 W only adds about 0.3 m/s² of acceleration, so it takes 15-20 s just to reach his speed. The
   gap grows for the first 10 s even while you sprint.
2. **Above 60 km/h power buys little speed.** Air drag grows with the cube of speed, so 7.5 against 2.4 W/kg
   is worth only 4-6 km/h on a -8% descent. That part is real physics.
3. **He pedals 2.4 W/kg at 70+ km/h.** A real rider stops pedalling there and tucks: a 53x11 at 110 rpm
   is about 67 km/h. The game's AI keeps pedalling at full power at any speed, which is worth +4.7 km/h
   to him on a -8% descent (71.2 against 66.5). Career AI already stop (`DESCENT_SHARE`); free-ride AI
   and the buddy do not.
4. **Heavy riders get the same air drag as light ones.** With one CdA for everyone, an 82 kg rider coasts
   about 6% faster than a 72 kg rider (74.7 against 70.4 km/h at -10%). Real heavy riders are bigger and
   push more air, which cancels part of that advantage.

In the full free-ride field (80 riders, six seeds, a -3% to -10% descent on Alpine), every rider who
passed you while you coasted was caught in the end at 7.5 W/kg. But that took 30-45 s, and 60-100 s when
the passer rode 3.6-4.8 W/kg. A sprint of 7-8 W/kg rarely lasts that long, so in a real ride you give up
before you catch him.

Nothing else held you back: the player's power is not capped or smoothed, there is no cornering brake for
anyone, and `keepClear` only holds you behind a rider you are not faster than.

#### Why 3-4 times the power is not 3-4 times the push

On a descent, gravity pedals too, and much harder than either rider. On a -8% descent at 71 km/h, gravity
puts about **1,400 W** into an 82 kg rider and bike (90 kg), and about 1,300 W into you (80 kg with the bike,
at your 75 km/h).

| | Your legs | Gravity | Total |
|---|---|---|---|
| You, 7.5 W/kg | 540 W | ~1,300 W | ~1,840 W |
| AI, 2.4 W/kg, 82 kg | 197 W | ~1,400 W | ~1,600 W |

So you push about 15% more in total, not 3-4 times more. Air drag grows with the cube of speed, so that is
4-6 km/h. Uphill it is the other way: gravity works against both of you, and 3 times the power is close to
3 times the speed. This is why riders stop pedalling on steep descents.

The fixes below do not change this physics. They remove what the AI get that a real rider would not:
pedalling at 80 km/h and a heavy rider's free speed. With them, at 7.5 W/kg you catch the 2.4 W/kg rider in
about 15 s. To catch faster than that, pedalling on descents would have to count for more than physics.
That is possible as a game choice, but this doc does not recommend it.

### Free ride: groups merge into long trains on descents

You saw groups merge on long descents into trains of 20 or more. The riders at the front pedal about
3.4 W/kg, and the riders behind show 0.0 W/kg and still follow easily. Measured in the full free-ride
field (80 riders, Alpine, 4 minutes down a -3% to -11% descent, seeds 1 and 3):

- **32-38% of the AI riders are held back by the wheel ahead at any moment**, on average 15 km/h slower
  than their own power and draft would take them. On the flat this does not happen.
- Groups grow and mix: a solo 4.4 W/kg rider and solo 1.9 W/kg riders in one group of 7-8 for over two
  minutes; another group of 10 with riders from 1.5 to 4.5 W/kg.

Four things cause it:

1. **Speeds converge on a descent.** Power counts for little there (see above), so riders of very
   different W/kg ride at nearly the same speed, and groups that were far apart on the flat drift
   together.
2. **Weight decides, not power.** The clearest case: a 70 kg rider at 4.4 W/kg was held for minutes behind
   an 83 kg rider at 1.9 W/kg. On that -11% slope the heavy, weak rider's solo speed is higher (88.6
   against 85.5 km/h), so the strong rider is not allowed to pass. With air drag by body size (fix 3), the
   two are level (79.2 and 79.4 km/h at sea level).
3. **Anyone sits on anyone's wheel.** `keepClear` (`peloton.ts` ~1358) holds a rider 0.35-2.35 m behind
   any rider who is not 0.35 m/s faster solo, strangers included. In that draft (0.30-0.45) they could go
   much faster, so they stay glued on and the train grows. A real stranger does not tailgate someone at
   80 km/h; they leave a gap and lose the draft.
4. **The 0.0 W/kg is the tag, not the rider.** The tag works W/kg out from how a rider moves
   (`powerMeter.ts`). A rider held in the draft on a descent needs no power to hold that speed, so it reads
   0.0. The rider is actually still pedalling their full effort (2-5 W/kg in the samples) and the legs
   keep turning. What the tag shows is what a real rider would do there; the rider's own power is what is
   wrong.

### Career: the AI ride 0.46 m/s faster than their own physics on every descent

North Week stage 3 (Slenaken, three 12% descents), full field of 140, seed 1. On every descent steeper
than -3%, the AI rode on average **0.46 m/s above their own physics (max 0.50)**. That is the
`PHYSICS_SLACK` allowance used almost all the time, not only while closing up to a wheel as its comment
intends.

- The rule (`peloton.ts` ~896 and ~922): `free` is stepped from `min(free, v + 0.5)` and the speed is
  capped at `free + 0.5`. When the pace lock wants more than physics, which it does on every descent,
  the rider sits at `free + 0.5` all the way down.
- 0.46 m/s is 1.7 km/h. On a 2-minute descent that is about 55 m, on a 10-minute one about 280 m, or
  15 s. A player at the same power and the same draft cannot hold the bunch, and once 5 m off the back the
  draft is gone (`draftFromGap` gives 3% at 10 m and nothing at 12 m), so the gap grows fast.
- The earlier fix ("Career racing: fair summits and descents" in `CHANGES.md`) cut the extra acceleration
  from 0.9 to about 0.1 m/s² over a summit. That figure is right, but on a long descent this constant
  speed bonus remained and was not measured.

Also checked, no change needed:

- The bunch pedals by `DESCENT_SHARE` and stops from -10%. This is sound and matches what riders do.
- Descent attacks (`road.ts` ~1511) set a speed floor of 102% of the bunch plus skill, but the slack cap
  above still bounds it, so they cannot go faster than physics + 0.5 m/s. Fixing the slack fixes this too.
- Chasing groups pedal on descents below `SPIN_OUT` (60 km/h). Good.
- The bunch's target speed comes from the front rider's mass and bike. Heavy riders at the front make the
  bunch a little faster downhill, the same effect as point 4 above.

### Hill Climb: why AI ride away on the dips

AI riders hold their full climbing effort the whole way up, dips included, and they draft each other.
On a climb at 10 km/h the draft is worth almost nothing, so the AI look like solo riders. On a dip at
50-60 km/h a group of AI gets 33-45% less air drag (up to 0.45 with several wheels, `computeDrafting`).

Steady speed on a dip, km/h:

| Slope | AI 62 kg, 5 W/kg, alone | Same, in draft 0.33 | Same, in draft 0.45 | You 72 kg, 5 W/kg | You, 3 W/kg |
|---|---|---|---|---|---|
| -2% | 47.4 | 55.1 | 59.4 | 50.0 | 44.3 |
| -3% | 50.9 | 59.7 | 64.6 | 53.9 | 48.8 |
| -4% | 54.4 | 64.1 | 69.6 | 57.6 | 53.0 |

So on a 300 m dip at -3%, a group of AI at 62 km/h takes about 17 s and you, alone, easing to 3 W/kg as
the trainer goes light, take about 22 s. That loses 5 s and about 65 m per dip, and they stay ahead up the next
ramp. Riders in the real world do gain in a group on a dip. Two things here are not realistic, though:
the AI never ease off on a descent (unlike Career), and they hold 5 W/kg even on a steep dip at 60+ km/h.

## Proposed changes

In order of impact. Each one can be done and measured on its own.

### 1. One descent-power rule for every AI rider (Free ride, buddy, Hill Climb)

Free-ride riders, the buddy and hill-climb riders taper their power with the slope and stop pedalling
above `SPIN_OUT` (60 km/h), as Career riders already do. Use one shared function in `road.ts`, e.g.
`descentPower(effort, grade, speed)`.

- **Free ride and buddy:** the Career table (`DESCENT_SHARE`): 60% of their effort at -3%, 20% at -6%,
  none from -10%, and none above 60 km/h.
- **Hill Climb:** a gentler taper, because a race against the clock keeps pushing on short dips. For
  example 100% to -1%, 85% at -3%, 50% at -5%, none from -8% or above 60 km/h. To be agreed.
- Effect in the free-ride case above: you catch the 2.4 W/kg rider in 15-20 s instead of 30-45+ s (the
  gap at -6% goes 20, 15, caught).

### 2. Career: the slack only while closing up to a wheel

Keep `PHYSICS_SLACK` for what it was meant for, closing a small gap to the wheel ahead, and remove the
constant bonus:

- give the allowance only to a rider who has a wheel within `ROAD_GROUP_M` ahead and is behind their place
  in the group, never to the front of a group, a break or an attacker;
- lower it to about 0.15 m/s, or let it fade out after a few seconds.

Target: AI speed minus own physics on descents at or below +0.1 m/s on average (0.46 today). Measure with
`MEASURE=1 npx vitest run src/ai/raceMeasure.test.ts` before and after, and check that the bunch does not
split on descents. That was the reason the slack exists.

### 3. Air drag that grows with body size (all modes, player included)

CdA from body mass instead of one value for everyone: 0.32 at 72 kg, rising about 0.4% per kilo
(frontal area after Bassett et al., 1999, *Med. Sci. Sports Exerc.* 31(11), with mass to the power 0.425
and height held fixed). A 85 kg rider gets about 0.34, a 60 kg rider 0.30.

- It cuts the heavy rider's coasting advantage from about +8% to about +5% at 85 kg against 72 kg.
- After the group measurements I now recommend it: without it a heavy 1.9 W/kg rider outruns a light
  4.4 W/kg one on a steep descent, and that is what builds the mixed trains.
- **Side effects, so this is your call:** heavy riders, sprinters included, get about 2% slower on the flat at
  the same watts, and so does a player heavier than 72 kg; a lighter player gets a little faster. Career flat racing
  shifts a little and needs measuring. The starter weight (72 kg) stays exactly as today.

### 4. Free ride: strangers keep a gap, and a held rider eases off

- **A gap behind strangers.** A free-ride rider behind someone from another group (or alone) who cannot
  pass them keeps a gap that grows with speed, about 1 s of road: 8 m at 30 km/h, 20 m at 72 km/h. That
  is out of the draft, so they ride at their own speed and do not glue on. Riders in the same group still
  ride close together, as they do now. That stops trains of 20+ strangers. It does not touch you: you can
  still sit on any wheel.
- **A held rider eases off.** While a rider is held behind a wheel, their power drops to what holds that
  speed, and comes back when they are free. Their legs then match the tag (0.0 W/kg means freewheeling),
  and a rider eased off in a train is not counted as pushing 5 W/kg.
- Measure after: the share of held riders on the Alpine descent (32-38% today) and the biggest group size.

### 5. Optional, not recommended yet

- **Tuck when coasting** (lower CdA, for example 0.27, when not pedalling above about 50 km/h, for the
  player and the AI). This is realistic, but it makes coasting nearly as fast as pedalling and so takes
  away most of the reward for pushing on a descent.
- **Cap AI-to-AI draft in hill climbs at 0.33** (no extra for several wheels). Only if the Hill Climb dips
  still feel unfair after change 1. You can sit in their draft too.
- **Spin-out for the player** (less drive above about 67 km/h). This is realistic, but you are doing the
  work on the trainer, so we leave it out.

## How to test it (when the code changes)

- Unit tests for the shared descent power (taper and spin-out) next to the existing ones in
  `src/ai/terrain.test.ts`.
- A free-ride test in `src/ai/peloton.test.ts`: an 82 kg AI at 2.4 W/kg, 20 m ahead on a -6% descent,
  a 72 kg player at 7.5 W/kg catches him within 25 s.
- A hill-climb test on a climb with a dip: a player at the median AI W/kg loses no more than about 1 s per
  dip to an AI group.
- Career: `raceMeasure` before and after (a few minutes, with Domen's OK because the laptop lags), plus a
  check that an equal-power player in the bunch reaches the bottom of a descent in the bunch.
- Update `docs/CAREER_RACING.md` (Descents, Tuning knobs), `src/ai/CLAUDE.md` and `CHANGES.md` in the
  same commit.
