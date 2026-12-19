# AI descending: what happens and what to change

Status: built, 2026-12-18. Domen chose A, B (with a height field), C2, D (corner braking) and E; what was
built and the numbers after are under "What was built". The measurements below are from before the change.
The first proposals are kept in the appendix for their detail.

## The reports

1. **Free ride.** Coasting downhill at 0.4 W/kg, an AI rider passed at 2.4 W/kg. Pushing 7-8 W/kg did not
   catch him: he stayed about the same distance ahead.
2. **Career.** Descents have caused trouble before. Check every descending parameter.
3. **Hill Climb.** On a short descent inside the climb, the AI riders usually ride away.
4. **Free ride, long descents.** Small groups merge into trains of 20+. The front riders pedal about
   3.4 W/kg, the riders behind show 0.0 W/kg and still follow easily.
5. **Free ride, 56 kg rider.** Descending at 5.2 W/kg, a group whose front riders rode 4.8 W/kg passed.
   Sitting in their draft at more W/kg than their front riders, you could not come past.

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

### Is the physics wrong? The formulas no, the descents yes

The physics formulas give real-world numbers. A 72 kg rider on the flat rides 34.0 km/h at 200 W, 36.9 at
250 W and 39.5 at 300 W, and coasts at 49 km/h on -5%, 63 km/h on -8% and 70 km/h on -10%. Online bike
speed calculators with the same position give about the same.

What is not real is the descent around the formulas. Four things make it too uniform, so groups glue
together:

1. **No corners.** Every descent is ridden flat out at top speed from top to bottom. That is exactly where
   power counts least and weight and air drag count most. On a real descent every hairpin brings everyone
   down to about 30 km/h. Accelerating out of it is where power, and W/kg, count most: the stronger rider
   gains on every exit, and groups string out and break up.
2. **Strangers tailgate** at 0.35-2.35 m and get 30-45% draft (`keepClear`, a rule, not physics).
3. **One air drag for everyone**, which favours heavy riders and costs light ones.
4. **AI pedal at 80 km/h.**

3 km at -7% (time, lower is better):

| | No corners | No corners, drag by size | Hairpin every 600 m, drag by size | Hairpin every 300 m, drag by size |
|---|---|---|---|---|
| You, 56 kg, 5.2 W/kg | 175.7 s | 169.6 s | 194.0 s | 218.2 s |
| AI 75 kg, 4.8 W/kg | 158.8 s | 159.8 s | 188.0 s | 214.4 s |
| AI 82 kg, 2.4 W/kg | **163.0 s** | 166.1 s | 196.7 s | 224.3 s |
| You, 56 kg, coasting | 206.2 s | 198.0 s | 224.3 s | 249.4 s |

Today, with no corners and one air drag for everyone, the 82 kg rider at 2.4 W/kg beats you at 5.2 W/kg by
almost 13 s. With air drag by size the gap shrinks to 3.5 s. With hairpins every 300 m you beat him by 6 s,
and you lose only 4 s to the 75 kg rider at 4.8 W/kg instead of 17 s. (The model corners at 30 km/h and
brakes at 2.8 m/s², the game's own brake.)

### Free ride: a 56 kg rider and a 4.8 W/kg group

**W/kg decides climbs. On the flat and on descents, watts against air drag decide, plus weight downhill.**
That is real cycling, not a bug: the AI at 4.8 W/kg and 75 kg push 360 W, and at 5.2 W/kg you push 291 W.
You had the higher W/kg but 20% fewer watts. A real 56 kg rider is also passed by that group on a fast
descent.

The game makes it worse than real life, though:

| Slope | You, 56 kg, 5.2 W/kg: today / drag by size | AI 66 kg, 4.8 W/kg | AI 72 kg, 4.8 W/kg | AI 78 kg, 4.8 W/kg |
|---|---|---|---|---|
| 0% | 39.4 / 40.5 | 40.4 / 40.8 | 41.5 / 41.5 | 42.6 / 42.3 |
| -4% | 52.7 / 54.6 | 55.3 / 56.0 | 57.2 / 57.2 | 59.0 / 58.3 |
| -8% | 64.7 / 67.3 | 68.6 / 69.6 | 71.1 / 71.1 | 73.5 / 72.6 |

- At 56 kg the game gives you the air drag of a 72 kg rider (CdA 0.32). Scaled by size it would be about
  0.293, which is worth 1-2.6 km/h to you. Of all players, you lose most to the one-drag-for-all rule.
- In their draft you could not come past because `keepClear` also applies to you: behind a rider who is
  not 0.35 m/s faster than you solo, your speed is capped at theirs. That part is fair. Out of the draft
  you are 3-6 km/h slower than them, so a pass would not stick, and in real life you would be on the
  brakes in their wheel. With corners, you would gain on them out of every hairpin.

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

## How other indoor apps handle descents

Checked 2026-12-18. Zwift's rules are documented by Zwift staff and by Zwift Insider's tests. Rouvy's and
RGT's are from their own announcements. MyWhoosh says little.

| | Zwift | Rouvy | RGT | MyWhoosh |
|---|---|---|---|---|
| Brakes for corners | **No.** Discussed, never released. | **Yes, automatic** since Sept 2024. Corner speed from the road's curvature; you speed up again as you pedal out. Off for the first and last 500 m of a route. The old 72 km/h cap was removed at the same time. | **Yes, automatic.** Corner speed from the bend angle, forces, the rider's line and pedal strike. Sold as "the concertina effect" and a place to attack. | Not stated |
| Air drag by rider size | **Yes**, frontal area from height and weight, after a published study. A 203 cm rider is about 5.7% slower than a 153 cm rider at the same weight and power on the flat. | Not stated | Not stated | Not stated |
| Tuck | Supertuck from 58 km/h, -3% and under 11 W. In races it cuts drag by roughly 25%; in other rides it only lifts a small coasting brake. | Not stated | Not stated | Not stated |
| Coasting on descents | A slight brake when you coast downhill, outside races only. | Not stated | Not stated | Not stated |
| Pedalling hard on descents | Not capped. Zwift: "We didn't want to disincentivize people to pedal." | Not stated | Not stated | Says the power needed for a given speed matches outdoors, descents included |
| Draft on descents | Since Nov 2025 the draft follows the slope: much easier to hold a wheel downhill (you can sit on a supertucking rider at 0 W), and packs are 10-15% faster on steep descents. | Not stated | "Sticky draft" braking keeps you off the wheel ahead; you get past with much more power or speed. | Draft depends on speed, gradient and place in the group; less draft at lower speed |
| AI riders on descents | RoboPacers: up to about 20% less power downhill, up to 10% more uphill (reported by riders, not by Zwift). | Not checked | Not checked | Not checked |

What this means for us:

- **Corners:** the apps are split. Rouvy and RGT brake, Zwift does not. Rouvy is the closest to us: real
  roads, and it brakes from the curvature automatically.
- **Big groups on descents are normal in these apps.** Zwift made the downhill draft stronger on purpose in
  2025, and RGT holds you behind the wheel ahead as we do. Our long trains are not a bug in themselves.
  They come from no corners, one air drag for everyone, and the Career slack.
- **Air drag by size is standard.** Zwift has had it for years. It uses height as well as weight; our
  profile has no height today.
- **Your Free ride case, Zwift-style** (AI ease off 20% downhill, air drag by size, no corners). The gap to
  the 2.4 W/kg rider after you start pushing 7.5 W/kg:

  | Slope | Today: 0 / 10 / 20 / 30 s | Zwift-style |
  |---|---|---|
  | -4% | 20 / 28 / 16 m / caught | 20 / 21 / 2 m / caught |
  | -6% | 20 / 28 / 20 / 7 m | 20 / 21 / 7 m / caught |
  | -8% | 20 / 29 / 24 / 16 m | 20 / 22 / 11 m / caught |

  You catch him within about 25 s. Our own stronger taper (no pedalling above 60 km/h) catches him in
  about 15 s.

Sources for the table above:
[Zwift Insider: race descent dynamics](https://zwiftinsider.com/updated-race-descent-dynamics),
[Zwift Insider: supertuck tests](https://zwiftinsider.com/tt-supertucking/),
[Zwift: drafting update, Nov 2025](https://forums.zwift.com/t/drafting-update-november-2025/659439/1),
[Zwift Insider: drafting update](https://zwiftinsider.com/drafting-update/),
[Zwift Insider: height speed tests](https://zwiftinsider.com/speed-tests-height/),
[Cycling Weekly: how fair is Zwift racing](https://www.cyclingweekly.com/news/product-news/how-fair-is-zwift-racing-455774/amp),
[Zwift Insider: RoboPacers](https://zwiftinsider.com/robopacers),
[Rouvy: Corner Braking](https://support.rouvy.com/hc/en-us/articles/30790985241745-Corner-Braking),
[BikeRadar: Rouvy autumn 2024](https://www.bikeradar.com/news/rouvy-autumn-2024-updates),
[RGT: physics and corner braking](https://docs.google.com/document/d/1QskARa3vbRUxhljeHHxXTW5UWB82weCtGVC7ri17C0Y),
[MyWhoosh: ride dynamics](https://mywhoosh.com/ride-dynamics).

## Proposed changes, revised after comparing the apps

| # | Change | Other apps | Recommendation |
|---|---|---|---|
| A | **Career slack bug:** the AI ride 0.46 m/s over their own physics on every descent. Give the allowance only while closing up to a wheel, about 0.15 m/s. | No app gives AI free speed. | Do it. It is a bug. |
| B | **Air drag by size**, all riders and you. 0.32 at 72 kg; about 0.293 at your 56 kg. | Zwift does it (height and weight). | Do it. Optional extra: a height field in the profile, as Zwift uses. Without it, height is fixed at 178 cm. |
| C | **AI ease off on descents**, Free ride, buddy and Hill Climb. Two options: **C1 Zwift-style**, up to 20% less from -4%; **C2 ours**, Career's table and no pedalling above 60 km/h. Career keeps its table either way. | Zwift's pacers: up to 20% less. | C1 to match Zwift; C2 is more like real riders. Your choice. |
| D | **Corners:** everyone, you included, slows automatically for hairpins and tight bends, speed from the curvature, off for the first and last 500 m, as Rouvy does. | Rouvy and RGT yes, Zwift no. | Your call. I'd do it, Rouvy-style, after A to C. |
| E | **A held rider eases off:** a rider stuck behind a wheel drops to the power that speed needs, so the tag and the legs agree (0.0 W/kg means freewheeling). | Zwift: you sit on a wheel at 0 W downhill. | Do it. Small. |

Dropped, because no app does it:
- **Strangers keep a 1 s gap** (old fix 4). Zwift and RGT both let you sit on anyone's wheel, and Zwift made
  it easier downhill in 2025. A, B and D already take out what makes our trains unrealistic.
- **Tuck.** Zwift's supertuck is much criticised: riders who pedal get dropped by a group that tucks. Not now.
- **A spin-out limit for you.** No app caps pedalling.

## What was built

| # | What | Where |
|---|---|---|
| A | The Career speed lock gives at most 0.15 m/s over a rider's own physics (`PHYSICS_SLACK`, was 0.5), and only to a rider closing up to the wheel ahead (gap of 4-16 m, `markClosing`). Everyone else rides their own physics on descents. | `ai/peloton.ts` |
| B | Air drag by size for every rider, you included: frontal area from height and weight (Bassett et al. 1999), 0.32 at 72 kg and 178 cm. New optional **Height** in Settings and onboarding, saved with the account (`Profile.heightCm`, 120-220 cm). Without it, height is guessed from weight. Your buddy copies your bike. | `physics/cycling.ts` (`riderCda`, `riderHeightM`, `makeBikeParams`), `game/app.ts`, `server/profile.js` |
| C2 | Free ride riders, the buddy and Hill Climb riders ease off downhill (`descentEffortShare`): Career's table on descents (100% to -1%, 60% at -3%, 30% at -5%, nothing from -10%), a gentler one on hill-climb dips (85% at -3%, 50% at -5%, nothing from -8%), and no pedalling past 62 km/h (fading from 55). Career keeps its own table. | `ai/road.ts`, `ai/peloton.ts` (`decide`, `applyBuddyPower`) |
| D | Corner braking for everyone, you included: the speed a bend allows is sqrt(0.6 g x radius) on a line 3 m wider than the centre line, with braking at 2.8 m/s² before it (second pass 2026-12-19: grip rises with radius, S-bends count wider, see the end of this doc). A tight hairpin is about 29 km/h, most of a road sets no limit. Off for the first and last 500 m of a race, as in Rouvy. The Brake light on the HUD lights while it brakes you. | `routes/corners.ts`, `RideSim.brakeForBends`; HUD in `ui/hud.ts` |
| E | A free-ride rider held behind a wheel eases off to what that speed takes in the draft, so the tag shows what the legs do. They still plan to pass from the effort they want. | `RideSim.keepClear`, `planFreeLanes` |

After the change, with the same scratch tests as above:

| Measured | Before | After |
|---|---|---|
| Free ride: 72 kg AI at 2.4 W/kg, 20 m ahead on -6%; you at 7.5 W/kg | gap 20 -> 29 -> 24 -> 16 m over 30 s | caught after about 15 s, 37 m ahead at 30 s, 110 m after a minute |
| Free ride, long descent: time a rider is held by the wheel ahead | 32-38% | 10-11% |
| Free ride, long descent: biggest group after 150 s | trains forming | 5-8 riders |
| Career, Slenaken: AI speed above their own physics on descents steeper than -3% | mean 0.46 m/s, max 0.50 | mean 0.06, max 0.15 |
| Hill Climb, -3% dip: AI group at 5 W/kg in the draft vs you alone at 5 W/kg | 65 vs 54 km/h | 58 vs 58 km/h |
| Corner speeds, tightest bend: generated loops / real landscape loops / real roads (Stelvio, Mangart, Vrsic, Alpe d'Huez) | none | 31 / 26-31 / 25 km/h; on the real roads 8-12% of the road is under 45 km/h |

Tests: `src/routes/corners.test.ts`, "free ride and hill climb: easing off downhill" in `src/ai/terrain.test.ts`,
"lets a rider pushing three times the W/kg catch a free rider down a descent" in `src/ai/peloton.test.ts`,
"air drag by rider size" in `src/physics/cycling.test.ts`, height in `server/profile.test.js` and
`src/game/accountProfile.test.ts`. The Career measuring tool (`MEASURE=1`) was not run: it takes minutes and the
laptop lags; run it before tuning Career descents again.

**Descent times deleted** (Domen, 2026-12-18). Reversed Career stages had saved descents as climb times,
which made those climbs' best times impossible to beat. `src/game/descentEfforts.ts` finds them from the
physics: up any climb you are slower than on the flat at the same W/kg in a full draft, so a time more than
10 % faster than that was ridden down (at 3 W/kg: above about 46 km/h, at 5 W/kg above 56). Each computer
deletes them once after its first sync and saves the rides they came from to the account again, so the
account copy loses them too. Sync and saving a new ride skip them. Times saved without a length are kept.

What to watch when riding: corner braking makes every descent with hairpins slower for everyone, so times on
those roads go up (in the hairpin test above, a 3 km, -7% descent with a hairpin every 300 m: 176 s without corners, about 218 s with them). Best times
set before this change on such roads are faster than anyone can ride now.

## How to test it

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

## Appendix: the first proposals in detail (before comparing the apps)

In order of impact. Each one can be done and measured on its own.

#### 1. One descent-power rule for every AI rider (Free ride, buddy, Hill Climb)

Free-ride riders, the buddy and hill-climb riders taper their power with the slope and stop pedalling
above `SPIN_OUT` (60 km/h), as Career riders already do. Use one shared function in `road.ts`, e.g.
`descentPower(effort, grade, speed)`.

- **Free ride and buddy:** the Career table (`DESCENT_SHARE`): 60% of their effort at -3%, 20% at -6%,
  none from -10%, and none above 60 km/h.
- **Hill Climb:** a gentler taper, because a race against the clock keeps pushing on short dips. For
  example 100% to -1%, 85% at -3%, 50% at -5%, none from -8% or above 60 km/h. To be agreed.
- Effect in the free-ride case above: you catch the 2.4 W/kg rider in 15-20 s instead of 30-45+ s (the
  gap at -6% goes 20, 15, caught).

#### 2. Career: the slack only while closing up to a wheel

Keep `PHYSICS_SLACK` for what it was meant for, closing a small gap to the wheel ahead, and remove the
constant bonus:

- give the allowance only to a rider who has a wheel within `ROAD_GROUP_M` ahead and is behind their place
  in the group, never to the front of a group, a break or an attacker;
- lower it to about 0.15 m/s, or let it fade out after a few seconds.

Target: AI speed minus own physics on descents at or below +0.1 m/s on average (0.46 today). Measure with
`MEASURE=1 npx vitest run src/ai/raceMeasure.test.ts` before and after, and check that the bunch does not
split on descents. That was the reason the slack exists.

#### 3. Air drag that grows with body size (all modes, player included)

CdA from body mass instead of one value for everyone: 0.32 at 72 kg, rising about 0.4% per kilo
(frontal area after Bassett et al., 1999, *Med. Sci. Sports Exerc.* 31(11), with mass to the power 0.425
and height held fixed). A 85 kg rider gets about 0.34, a 60 kg rider 0.30.

- It cuts the heavy rider's coasting advantage from about +8% to about +5% at 85 kg against 72 kg.
- After the group measurements I now recommend it: without it a heavy 1.9 W/kg rider outruns a light
  4.4 W/kg one on a steep descent, and that is what builds the mixed trains.
- **Side effects, so this is your call:** heavy riders, sprinters included, get about 2% slower on the flat at
  the same watts, and so does a player heavier than 72 kg; a lighter player gets a little faster. Career flat racing
  shifts a little and needs measuring. The starter weight (72 kg) stays exactly as today.

#### 4. Free ride: strangers keep a gap, and a held rider eases off

- **A gap behind strangers.** A free-ride rider behind someone from another group (or alone) who cannot
  pass them keeps a gap that grows with speed, about 1 s of road: 8 m at 30 km/h, 20 m at 72 km/h. That
  is out of the draft, so they ride at their own speed and do not glue on. Riders in the same group still
  ride close together, as they do now. That stops trains of 20+ strangers. It does not touch you: you can
  still sit on any wheel.
- **A held rider eases off.** While a rider is held behind a wheel, their power drops to what holds that
  speed, and comes back when they are free. Their legs then match the tag (0.0 W/kg means freewheeling),
  and a rider eased off in a train is not counted as pushing 5 W/kg.
- Measure after: the share of held riders on the Alpine descent (32-38% today) and the biggest group size.

#### 5. Corners: everyone slows for hairpins and tight bends

The route already stores the direction of the road every 2 m and marks hairpins (`Route.tx/tz`,
`Route.hairpin`), so the bend radius can be read ahead.

- Corner speed from the bend radius: `v = sqrt(a * R)`, with `a` the sideways grip a rider uses, about
  0.6 g (a 31° lean). A 10 m hairpin gives about 28 km/h, a 30 m bend about 48 km/h, and gentle bends
  change nothing. Worked out once per route into a speed table, not per step.
- Everyone brakes ahead of the bend at the game's own brake (`BRAKE_DECEL`, 2.8 m/s²), the player
  automatically too. You can still brake harder yourself. With a manual brake only, the AI would brake and
  you would fly through, which is unfair both ways.
- Career: the bunch's pace lock must respect the same table, or the pace lock drags riders through the
  bend.
- This is the change that makes descents feel like descents: power matters out of every bend, groups string
  out, and a light, strong rider gains. It is also the biggest of these changes. Do it after fixes 1-4 and
  measure again.
- A HUD hint ("Hairpin, 28 km/h") is optional, so the slowdown does not come as a surprise.

#### 6. Optional, not recommended yet

- **Tuck when coasting** (lower CdA, for example 0.27, when not pedalling above about 50 km/h, for the
  player and the AI). This is realistic, but it makes coasting nearly as fast as pedalling and so takes
  away most of the reward for pushing on a descent.
- **Cap AI-to-AI draft in hill climbs at 0.33** (no extra for several wheels). Only if the Hill Climb dips
  still feel unfair after change 1. You can sit in their draft too.
- **Spin-out for the player** (less drive above about 67 km/h). This is realistic, but you are doing the
  work on the trainer, so we leave it out.


## Corner braking, second pass (2026-12-19)

Domen found the automatic braking right for tight hairpins but too eager on smooth bends, and the Brake
light blinking. Changes, all in `routes/corners.ts` and `RideSim.brakeForBends`:

- **Grip rises with the radius.** 0.6 g up to a 12 m radius (a hairpin stays about 29 km/h), rising in a
  straight line to 0.9 g from 45 m (`cornerGrip`). A 25 m bend is 51 km/h (was 46), 40 m 68 (was 57),
  60 m 85 (was 69).
- **S-bends are ridden straighter** (`sBendFactor`). A curve of over 12 m radius with a curve the other
  way (at least 0.15 rad over 12 m) within 40 m counts as up to 1.5 times wider, fully from 25 m. A
  chicane or a hairpin pair at 12 m or under keeps its speed. Only the table changes: `buildTable` looks
  for the opposite curve with a short loop per sample, once per route.
- **A cut under 0.5 m/s (1.8 km/h) is left alone** (`CORNER_SLACK`): no brake, no light.
- **The Brake light holds 0.6 s after the last cut** (`PLAYER_CORNER_HOLD_S`). It blinked because a rider
  held at the limit is cut on one step and a hair under it on the next, and the HUD samples at 10 Hz.
  The main cause was in the HUD: the app set the Brake row off every frame (no brake key held) and the
  10 Hz HUD update set it on again. `BrakeLight` (`ui/hud.ts`) now keeps the rider's brake and the bend's
  brake apart; the light is on if either is.
- **Braking ahead stays at 2.8 m/s².** A softer 2.2 was tried: the braking then starts further back and
  the road under 60 km/h grows back by as much as the looser bends took off.

Measured on Alpine, both directions (share of road with an allowed speed under 50 / 60 / 70 km/h):
before 13.1 / 20.5 / 28.2 %, now 12.0 / 17.9 / 25.5 %; bends alone (no braking ahead) 10.2 / 13.0 / 14.4 %
before, 9.0 / 10.4 / 12.1 % now. Mean speed shaved below 70 km/h: 5.3 km/h before, 4.7 now. The grip
ramp is the knob for more: `CORNER_GRIP_WIDE` and `WIDE_RADIUS_M`.

Tests: `routes/corners.test.ts` (grip ramp, S-bend against a single bend and a chicane, the light not
blinking on the way into a hairpin).
