# Reading a decimal difficulty

**Target 9 · Estimated 8.6** means you chose 9 and the step pattern falls between the reference profiles for 8 and 9. The game still sees the original 9 in its original slot. The decimal is provisional. A difference of one tenth can help compare revisions, but a dancer may rate both identically.

Expand the estimate to see the largest differences from the target profile. If the harder-chart adjustment changes the displayed decimal, the first row explains it and links to the busiest 16 seconds. The time buttons open the relevant passage with a one-second lead-in. While reviewing a replacement, **Current → New** compares the two versions directly. A change can leave the rounded number unchanged.

## Personal estimates

[Rate a chart on a pad](guide.md#rate-a-chart-on-a-pad) to compare your own experience with the reference. For example, suppose three other Classic recordings each have a reference of 6.0 and you rated each 7.0. For a new chart with the same reference and demands, the personal estimate starts at 6.5. The reference stays 6.0. The original target, generator and export never use this correction.

The [personal estimator](../app/src/personal.ts) uses only the current scale. It excludes the current recording, including all its chart variations. The app identifies recordings by a SHA-256 fingerprint of the original bytes. Renaming a file preserves the match. Changing tags or re-encoding can make the same song look like another recording. Use one copy per song when testing.

- A rating contributes the difference between perceived and reference difficulty, capped at two levels in either direction to limit the effect of a single unusual play.
- Closer reference levels carry more weight. If you flag a challenge, the comparison also considers the relevant demand. Stamina uses active seconds outside recovery, speed uses landings in the busiest two seconds, and technique uses jumps, landings during holds and quick panel returns per minute. These are approximate measures of the demands you felt.
- Weight equals one divided by one plus the absolute level gap and the average relative difference across flagged demands. Without flags, only the level gap matters. The app averages weighted corrections and weights within each recording. This gives each recording at most one vote.
- Three other recordings are required. The reference has the weight of three full votes, so three closely matched recordings can move the estimate halfway toward your ratings. The personal result stays within the scale and rounds to a tenth.
- Confidence is a guide to the sample. A weighted mean absolute deviation above 0.75 levels across recording corrections gives low confidence. Otherwise, less than six full votes gives limited confidence and six or more gives moderate confidence. These are provisional thresholds. The warnings about short samples and sparse references still apply.

**Compare prediction errors** checks every rated chart against the other recordings. At least four different recordings are needed on each scale because one is held out each time. Both columns report the mean absolute error in levels over the same charts. The export checker reports these as `referenceMAE` and `personalMAE`. Use separate songs for follow-up testing if you adjust your ratings or approach based on these results.

## Modern 1–19

StepCoda shows both estimates for the same steps. The selected scale determines the primary estimate and the explanation. The [DDRGuide glossary](https://ddrguide.com/glossary/) describes the modern range. A fixed multiplier would miss differences within a Classic level. For example, the two Classic 10s in our PARANOIA survivor MAX reference match Modern 15 and 16 in the [DDR WORLD directory](https://oshikatsu-techo.com/games/dance-dance-revolution/works/ddr-world/music-notes).

The [Modern profiler](../scripts/modern.mjs) matches local SM singles against published single-player ratings in [part one](https://oshikatsu-techo.com/games/dance-dance-revolution/works/ddr-world/music-notes) and [part two](https://oshikatsu-techo.com/games/dance-dance-revolution/works/ddr-world/music-notes-2) of that directory. It requires a normalized title, difficulty slot and count of distinct landing rows. A jump counts once. It skips conflicting ratings and duplicate matches. A match cannot guarantee identical arrows. We kept supported timing maps and 40–180 active seconds. All charts with the same normalized title stay together in a deterministic split.

Of 959 matched charts across 237 titles, 710 contributed to the [numeric profiles](../app/src/modern.json). The remaining 249 were held out. Chewi’s Simfiles supplied a separate community comparison using the authored ratings. Only the SM copy was read when a song also had an SSC.

| Evaluation set | Charts | Mean absolute error in levels |
| --- | ---: | ---: |
| Held-out matches | 249 | 0.67 |
| Chewi’s Simfiles | 2,489 | 0.84 |

The Modern score uses the effort measurements below, plus the busiest 16 seconds and rhythmic spread within a beat. It interpolates between Modern medians from 2 through 17. The model extrapolates 1 from levels 2–3 and extends the average interval from 13–17 for 18 and 19. It caps the estimate at 19. We had four calibration charts at 17, one at 18 and none at 1 or 19. The community comparison had just four 18s averaging 17.1 and one 19 estimated at 18.7. Treat the ends of the range with care.

Modern generation uses a separate landing rate, subdivision spacing and jump frequency for each target. Higher levels can place sixteenths alongside the main pulse. The generator keeps recovery phrases and checks footwork. Slow music can leave a chart below target. A local check generated all 19 levels for 18 recordings from Chewi’s pack, with 342 successful charts and no identical step sequences on the same recording. This checks generation and leaves pad comfort and musical fit for player feedback.

To check a separate pack, run `node scripts/modern.mjs --audit "/path/to/pack"`. To rebuild profiles, run `node scripts/modern.mjs ratings.json "Song References" "/path/to/second-pack" > profiles.local.json`. Supply a local JSON array of rows like `["Example", "EXPERT", 13, 400]`, with title, uppercase SP slot, published meter and landing count. The reported error uses the currently installed estimator. Keep catalogs, charts and music local.

## Where the number comes from

The [estimator](../app/src/difficulty.ts) scores landings on the actual tempo map. It uses the same inputs for generated, edited, saved and imported charts. It ignores the meter label, seed, style and intended foot when computing the number. The selected meter determines which reference profile explains the result.

| Signal | Measurement |
| --- | --- |
| Pace and peak | Distinct landing times per active second and the busiest two seconds. A jump counts once for speed. |
| Sustained work | Longest run and share of landings in runs of eight or more. Gaps of up to 350 ms connect landings, including jumps and freeze starts. |
| Recovery | Fraction of the active span spent beyond the first half-second of each free gap. Both feet must be free. |
| Coordination | Multi-panel landings per minute, the most in four seconds, fraction of available foot time spent holding, landings during holds and returns to the same panel within 350 ms. |
| Duration | Time from first to last landing. The length adjustment grows with sustained work and tapers off for very short and long charts. Intro and outro silence add no difficulty. |

The Classic calculation uses a weighted sum with pace as the largest input. The same formula scores the ten median [calibration profiles](../app/src/profiles.json) from 635 singles on 167 recordings. The number falls proportionally between neighboring scores. It bottoms out at 1.0 and can extend above 10.0 using the last interval. One landing alone has no measurable pace. A short demo, a long song or an estimate near 10 gets an extra caution.

The weights are provisional design choices. Earlier Alive pad feedback identified fatigue from repeated eighths, difficulty differences with tempo and a particularly demanding 10. That motivated using elapsed time, repeated runs and breaks together. We lack matched pad scores for the current versions. The model cannot infer how a player crosses over, changes feet or uses hands.

## Harder charts

The original formula measures a two-second peak. The additional check asks whether the pace lasts through a longer passage. It counts the most landings in any 16 seconds, including tempo changes and stops in elapsed time. It also measures how often landings fall outside the most common position within a beat and within an eighth note. Moving every arrow by the same grid interval leaves these rhythm measurements unchanged.

The adjustment starts above an unrounded base estimate of 7.25. It scales up to full weight at 8.25 and from 20 to 45 active seconds. It can move the estimate by at most half a meter. Raising the estimate requires more than 56 landings in the busiest 16 seconds. A regular rhythm or short active span can pull the estimate down. Downward adjustments taper off near 10 because that group has few examples. A chart labeled 7 can still change if its measured effort clears the threshold.

We compared both formulas on 788 original Song References charts and 233 Dance Pack 3 charts. The table shows mean absolute error in meters. Lower values are closer to the published rating.

| Published meter | Charts | Original | Revised |
| --- | ---: | ---: | ---: |
| 5–7 | 384 | 0.712 | 0.690 |
| 8 | 105 | 0.596 | 0.568 |
| 9 | 56 | 0.502 | 0.470 |
| 10 | 11 | 0.482 | 0.318 |
| **8–10** | **172** | **0.558** | **0.520** |

These are backtests on known ratings, including the charts used to calculate the profiles. Both collections informed the adjustment. On the 19 harder charts outside the original profile calculation in Song References, error fell from 0.489 to 0.442. Dance Pack 3 supplied another 50 harder charts, where error fell from 0.702 to 0.652. Test fresh songs on a pad before drawing conclusions about player experience, especially for 10s.

Use `node scripts/rate.mjs --pack "Song References"` and the same command with the Dance Pack 3 folder for full-collection results. Each report includes the previous and revised estimates for each chart and summarizes errors by meter under `comparison`.

## Reference check

Run `node scripts/rate.mjs "Song References"` from the project root. All charts of a given recording stay on one side of the [split](../scripts/reference.mjs). This check uses 153 published charts on 41 recordings outside calibration, including both authored DYNAMITE RAVE 9s. Each chart counts once. Timing includes stops in the reference files.

Mean absolute error was **0.63 meters**. The signed mean was **+0.22** and 82% of estimates were within one meter. The published meter is also the target for this check, so repeating the target scores zero error by construction in every populated group. Comparing with independent dancer ratings requires a separate test.

| Meter | Charts | Mean absolute error | Mean estimate minus label |
| --- | ---: | ---: | ---: |
| 1 | 27 | 0.51 | +0.51 |
| 2 | 5 | 0.66 | −0.34 |
| 3 | 21 | 0.59 | +0.13 |
| 4 | 18 | 0.68 | +0.46 |
| 5 | 21 | 0.79 | +0.34 |
| 6 | 18 | 0.82 | +0.19 |
| 7 | 24 | 0.63 | −0.14 |
| 8 | 10 | 0.58 | +0.24 |
| 9 | 9 | 0.29 | +0.07 |
| 10 | 0 | — | — |

| Active seconds | Charts | Mean absolute error |
| --- | ---: | ---: |
| Under 75 | 44 | 0.69 |
| 75 to under 105 | 106 | 0.60 |
| 105 to under 150 | 0 | — |
| 150 and up | 3 | 0.73 |

The 10 profile comes from only six calibration charts. This split contained no evaluation 10s. Only three evaluation charts reached 150 seconds. Keep fresh recordings aside for future tuning and testing.

## Dance Pack 3

This second collection supplies 233 authored singles across 54 songs. Six doubles were excluded. The pack calls every recording `Music.ogg`, so the normal filename split would group all 54 together. Run `node scripts/rate.mjs --pack "/path/to/Dance Pack 3"` to evaluate all its classic singles and print per-chart results. This command reads SM files locally and leaves the profiles unchanged.

The estimator used the original arrows, tempo maps and stops. It treats rolls as holds and ignores mines. The published meter supplies the comparison label. These are ratings of the original charts, with no audio detection or regeneration involved.

| Published meter | Charts | Mean estimate | Mean absolute error |
| ---: | ---: | ---: | ---: |
| 1 | 54 | 1.00 | 0.00 |
| 2 | 12 | 1.20 | 0.82 |
| 3 | 32 | 1.89 | 1.17 |
| 4 | 15 | 3.63 | 0.75 |
| 5 | 26 | 4.66 | 0.88 |
| 6 | 26 | 5.55 | 0.73 |
| 7 | 18 | 7.10 | 0.94 |
| 8 | 25 | 7.44 | 0.69 |
| 9 | 20 | 8.72 | 0.71 |
| 10 | 5 | 9.86 | 0.22 |

Overall, 182 of 233 charts were within one meter. Mean absolute error was 0.643 and signed bias was −0.385. The rating floor of 1 and the 54 beginner charts affect those averages. Among the 68 charts rated 7–10, bias was −0.297. The five 10s ranged from 9.5 to 10.2.

The largest improvement came on the 10s. Error on 8s stayed at 0.692 and error on 7s rose slightly from 0.939 to 0.944. The pack still tends to rate harder than the app predicts. Check mine avoidance and complex footing on a pad.

## Generator 4.4 comparison

Generator 4.4 added landings on strong vocal phrases for meters 7–9 on songs lasting 45–150 seconds. It kept the recovery phrases and the estimator unchanged. This historical table shows mean decimal estimates on 33 recordings before the harder-chart adjustment. Each pair is one recording and one target meter.

| Target | Pairs | 4.3 seed 0 | 4.4 seed 0 | 4.4 seeds 0–2 |
| --- | ---: | ---: | ---: | ---: |
| 7 | 24 | 5.80 | 6.48 | 6.49 |
| 8 | 10 | 7.09 | 7.53 | 7.53 |
| 9 | 8 | 8.13 | 8.34 | 8.35 |

The estimates moved closer to the targets and still averaged about half a meter low. These songs informed tuning. Collect blind pad ratings on fresh songs before changing the weights or increasing sustained effort. Check late-song fatigue separately.

## Check two versions on the pad

Use two saved projects with the same audio fingerprint and an accepted chart at the same meter. Play both full charts before looking at the estimates. Swap the order on a second session. Record a personal meter for each and where the difference was most noticeable. See the [pad log](release.md#check-the-game-and-pad).

For example, to compare the local Alive projects without supplying ratings, run

```sh
node scripts/rate.mjs --pair 9 "test-results/Alive.ddr.json" "test-results/Alive - Sliders.ddr.json"
```

Append the two personal ratings as numbers in project order to compare absolute errors against the fixed target and check agreement on the direction of change. The revised estimator gives the earlier project 8.9 and the version with breaks 7.9. Its pace dropped from 3.70 to 3.17 landings per second and its longest run from 5.89 to 3.39 seconds. Both export as 9.
