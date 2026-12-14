# Reading a decimal difficulty

**Target 9 · Estimated 8.6** means you chose 9 and the step pattern falls between the reference profiles for 8 and 9. The game still sees the original 9 in its original slot. The decimal is provisional. A difference of one tenth can help compare revisions, but a dancer may rate both identically.

Expand the estimate to see the four largest differences from the target profile. The time buttons open the relevant passage with a one-second lead-in. While reviewing a replacement, **Current → New** compares the two versions directly. A change can leave the rounded number unchanged.

## Where the number comes from

The [estimator](../app/src/difficulty.ts) scores landings on the actual tempo map. It uses the same inputs for generated, edited, saved and imported charts. It ignores the meter label, seed, style and intended foot when computing the number. The selected meter determines which reference profile explains the result.

| Signal | Measurement |
| --- | --- |
| Pace and peak | Distinct landing times per active second and the busiest two seconds. A jump counts once for speed. |
| Sustained work | Longest run and share of landings in runs of eight or more. Gaps of up to 350 ms connect landings, including jumps and freeze starts. |
| Recovery | Fraction of the active span spent beyond the first half-second of each free gap. Both feet must be free. |
| Coordination | Multi-panel landings per minute, the most in four seconds, fraction of available foot time spent holding, landings during holds and returns to the same panel within 350 ms. |
| Duration | Time from first to last landing. The length adjustment grows with sustained work and tapers off for very short and long charts. Intro and outro silence add no difficulty. |

The calculation uses a weighted sum with pace as the largest input. The same formula scores the ten median [calibration profiles](../app/src/profiles.json) from 635 singles on 167 recordings. The number falls proportionally between neighboring scores. It bottoms out at 1.0 and can extend above 10.0 using the last interval. One landing alone has no measurable pace. A short demo, a long song or an estimate near 10 gets an extra caution.

The weights are provisional design choices. Earlier Alive pad feedback identified fatigue from repeated eighths, difficulty differences with tempo and a particularly demanding 10. That motivated using elapsed time, repeated runs and breaks together. We lack matched pad scores for the current versions. The model cannot infer how a player crosses over, changes feet or uses hands.

## Reference check

Run `node scripts/rate.mjs "Song References"` from the project root. All charts of a given recording stay on one side of the [split](../scripts/reference.mjs). This check uses 153 published charts on 41 recordings outside calibration, including both authored DYNAMITE RAVE 9s. Each chart counts once. Timing includes stops in the reference files.

Mean absolute error was **0.64 meters**. The signed mean was **+0.22** and 81% of estimates were within one meter. The published meter is also the target for this check, so repeating the target scores zero error by construction in every populated group. Comparing with independent dancer ratings requires a separate test.

| Meter | Charts | Mean absolute error | Mean estimate minus label |
| --- | ---: | ---: | ---: |
| 1 | 27 | 0.51 | +0.51 |
| 2 | 5 | 0.66 | −0.34 |
| 3 | 21 | 0.59 | +0.13 |
| 4 | 18 | 0.68 | +0.46 |
| 5 | 21 | 0.79 | +0.34 |
| 6 | 18 | 0.86 | +0.22 |
| 7 | 24 | 0.63 | −0.13 |
| 8 | 10 | 0.63 | +0.21 |
| 9 | 9 | 0.33 | 0.00 |
| 10 | 0 | — | — |

| Active seconds | Charts | Mean absolute error |
| --- | ---: | ---: |
| Under 75 | 44 | 0.72 |
| 75 to under 105 | 106 | 0.61 |
| 105 to under 150 | 0 | — |
| 150 and up | 3 | 0.70 |

The 10 profile comes from only six calibration charts. No independent 10 was available. Only three evaluation charts reached 150 seconds. Keep fresh recordings aside for future tuning and testing.

## Generator 4.4 comparison

Generator 4.4 added landings on strong vocal phrases for meters 7–9 on songs lasting 45–150 seconds. It kept the recovery phrases and the estimator unchanged. The table shows mean decimal estimates on 33 recordings. Each pair is one recording and one target meter.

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

Append the two personal ratings as numbers in project order to compare absolute errors against the fixed target and check agreement on the direction of change. The earlier project estimated 8.6. The version with breaks estimated 7.8. Its pace dropped from 3.70 to 3.17 landings per second and its longest run from 5.89 to 3.39 seconds. Both export as 9.
