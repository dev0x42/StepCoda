# Generator comparisons and pad tests

## First pad session

1. Start with the original **Signal Relay** demo on meter 7. Hold left from 4 to 5 seconds and tap up during the hold. Check the jump at the 8.5-second tempo change against the [listening landmarks](guide.md#listening-and-lane-checks). Note whether any timing error stays constant or grows.
2. Save two versions of a familiar song with distinct titles. Use the same recording, timing map, meter and variation. Change one setting. Export both song ZIPs and [install them in the game](release.md#check-the-game-and-pad).
3. Play both versions at the same speed and offset. Keep assist settings and bar use consistent. Rest between attempts. Rate each chart before checking the estimates. Swap the order on another day.
4. Compare the first and last choruses. Note where you lost the beat, needed more recovery or found a transition especially satisfying. Use a [bookmark](guide.md#loop-compare-and-bookmark-a-passage) to revisit the passage.

For a quick report, copy the following into your notes. A lyric or section name works if the game hides elapsed time. A missed step is easiest to reproduce with the preceding few arrows or the foot that was planted. Include something worth keeping.

```text
Game / theme / pad / speed / bar
Song / meter / order / full song or section / fresh or tired
A felt __    B felt __    Would replay A / B / either / neither
Time or cue / version / what my feet did / what I expected to hear or feel
Best moment / one change I would make
```

## Optional reference checks

Run these commands from a [source checkout](../README.md#help-improve-stepcoda). The app uses bundled profiles. A reference library is optional for development. Audio comparisons need FFmpeg on your path or the `FFMPEG` environment variable set to its executable.

| Goal | Command |
| --- | --- |
| Calculate Classic medians from SM files | `node scripts/profile.mjs "Song References" > profiles.local.json` |
| Compare generated steps with a specific chart | `node scripts/compare.mjs "song.mp3" "song.sm" 7` |
| Compare Classic estimates with authored ratings | `node scripts/rate.mjs --pack "/path/to/pack"` |
| Check generated Classic 8–10 charts against a pack | `node scripts/playtest.mjs --pack "/path/to/pack" 0` |

The profiler groups charts by normalized music filename and sets aside about a fifth of the songs for evaluation. It writes aggregate medians to standard output and the evaluation report to standard error. Check that all ten meters are represented before replacing the app profiles. Keep recordings and individual reports outside Git.

## Repeat locally

Run from the source root with each SM beside its matching recording. Keep the detailed output under the ignored test folder.

```sh
mkdir -p test-results
node scripts/playtest.mjs "Song References" > test-results/benchmark.json
```

The command computes measurements only. It leaves the private recordings and charts untouched. The report includes the generator version, seed, per-meter summaries, individual grids, review times and counts of matched, extra and missed landings. Each landing can match once within 80 ms, regardless of lane. Compare results on the same recordings and check the number of successful pairs before drawing conclusions. The script uses the existing SM singles parser and filename-based evaluation split. It accounts for authored stops in elapsed time and skips the reference-timing generation pass for charts with stops. The FFmpeg 12 kHz mono decode can differ slightly from browser decoding.

Use the [pad log](release.md#check-the-game-and-pad) to record the chart, input foot, issue, time and proposed change. Retest the exact passage and the full song before changing the recommended setting.

## Generator 4.5 on Dance Pack 3

Generator 4.5 looked for one energetic passage leading into a scheduled break. At meter 8 it can connect two eight-beat phrases. At 9 and 10 it can connect up to three. It checks the duration on the actual tempo map and leaves space at the edges. On songs of 100 seconds or more, quieter phrases lose some lower-priority steps. Selecting a Streams frequency, maximum run or minimum recovery takes precedence over this automatic pacing. These changes start at 45 seconds of audio and meter 8.

Auto also allows more frequent freezes at 8–10 and more jumps on strong beats at 9–10. Each jump still needs room to land and move away. The generator keeps the same two-foot checks. Version 4.5 leaves the decimal estimator and previously saved steps alone.

We generated from the audio for 46 recordings, matching the meters of 50 authored singles charts. Each generator used seeds 0, 1 and 2 with recommended settings. The first pass used detected timing. Original notes were used for scoring only. Each value below is a mean over song and meter pairs with equal weight per seed.

| Meter | Charts | Landings/s, original | 4.4 | 4.5 | Longest run, original | 4.4 | 4.5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8 | 25 | 3.16 | 3.40 | 3.33 | 9.83 s | 3.52 s | 6.09 s |
| 9 | 20 | 3.92 | 4.06 | 3.99 | 20.03 s | 5.50 s | 9.45 s |
| 10 | 5 | 4.72 | 5.22 | 5.08 | 23.80 s | 6.78 s | 10.99 s |

Across 150 paired trials the mean absolute difference from the original decreased from 0.436 to 0.401 landings/s and from 11.36 to 10.73 seconds for the longest run. The landing-time F1 score changed little, from 70.2% to 70.5%. Each landing can match one original landing within 80 ms. F1 is twice the matched count divided by the sum of both landing counts. It ignores panel choices. The comparison measures rhythm and exertion. It cannot establish which version feels better to dance.

Repeating generation with the authored tempo maps reduced the pace difference from 0.481 to 0.433 landings/s between versions. This second pass covers 39 charts, excluding 11 with stops. The comparison reader treats rolls as holds and skips mines. Among the 19 upper-meter Song References charts used as a cross-check, the longest-run difference fell from 6.76 to 5.22 seconds, while the difference in freeze counts grew from 6.9 to 7.6. Both collections informed tuning.

The 9s and 10s still have shorter runs and fewer jumps than many originals. On 10s, the mean jump count rose from 13.8 to 22.9 against 58.4 in the originals. Five examples give limited guidance. Pay particular attention to the first step out of the longest run and whether a late chorus feels tiring. Before increasing stamina demands, compare more songs on a pad.

For the [local pack audit](#optional-reference-checks), repeat the command with seeds 0, 1 and 2. The JSON includes each chart under `results[].pairs` with the original, automatic and optional reference-timing passes. Use the per-chart results for means. The command's `summary` reports medians.

## Generator 4.0 results

**Start with the gaps between runs.** In seven of the eight meter 9 recordings, the generated chart had less recovery than the original. Yet the median longest fast run was only 3.55 seconds, compared with 9.26 seconds in the originals. A sequence of short runs can still keep someone working for most of a song. Test a real break before making every run shorter or increasing overall density.

On 2026-12-13 the default generator at seed 0 produced 42 distinct song and meter combinations for 33 recordings. The comparison covers 43 original singles charts. DYNAMITE RAVE has two different 9s. Both are retained in the detailed results. Each recording gets one vote per meter by averaging its originals before taking medians. All 42 combinations generated in both passes. All numbers below are medians, with the original first and the automatic result second.

| Meter | Recordings | Landings/s | Longest fast run | Landings in sustained runs | Recovery | Jumps | Holds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 7 | 24 | 3.21 → 2.81 | 2.15 → 1.18 s | 10.2% → 0.0% | 3.47% → 2.61% | 28 → 18 | 0 → 5 |
| 8 | 10 | 3.81 → 3.38 | 8.95 → 2.14 s | 57.1% → 14.1% | 2.12% → 2.69% | 19 → 17.5 | 0 → 6 |
| 9 | 8 | 4.45 → 4.05 | 9.26 → 3.55 s | 64.5% → 52.0% | 1.80% → 0.16% | 32.25 → 16 | 0 → 5.5 |

- Each simultaneous landing counts once. Fast runs continue while adjacent landings are at most 350 ms apart. Sustained runs have at least eight landings. These include jumps and hold starts. The [Streams pattern](patterns.md) has narrower requirements. Original SM charts do not identify the intended foot, so an exact crossover or alternating-foot count would require guessing.
- Recovery measures only the portion of a free gap beyond half a second, divided by the active chart span. A hold must be released before that gap starts. Zero means no gap met this definition. Rest from a single foot's perspective may differ.
- The analysis is exploratory. The originals vary in style and era. Frequent holds, low jump counts and a different rhythm can all be intentional. Use these figures to select passages to dance. A similarity score cannot decide which version is more fun.
- No meter 10 remained outside calibration. Use fresh songs and full pad sessions for independent evidence at 10. Retain Alive as a separate long-song test. Reserve new recordings for the final comparison once these results inform tuning.

## Timing recheck

For a late start, StepCoda checks earlier passages for at least six strong, regularly spaced attacks. It counts back whole beats only if the earlier grid lines up with the first attack and at least 80% of that pulse sequence. It checks overlapping passages so a pulse train can straddle a boundary. If five or more strong attacks in one passage still precede the grid, it flags the first for review. A quiet introduction can still start late. Long breaks after the first beat can trigger review even when both ends line up.

For a repeatable check, use eight seconds of 120 BPM pulses, sixteen seconds of silence and eight seconds of matching pulses. Expect a warning at 0:08. Generate anyway and verify the first rows fall in the opening eight seconds. Repeat with silence in place of the opening pulses and check that the first beat remains near 0:24.

When many windows disagree with the initial pulse or a complex tempo map has uncertain passages, a second pass looks for sudden changes across frequency bands. It can pick up quiet percussion under louder bass. Compare the detected tempo with the recording before and after each change. A different counting rate can still align with the music.

## Controlled recovery trial

To reproduce the historical trial, keep all patterns on Auto and set only meter 9's minimum recovery to 0.75 seconds. Leave maximum run length on Auto. Save this as a style. Compare it against the default generator on the same analysis and seed with the optional style argument.

```sh
node scripts/playtest.mjs "Song References" --style "Recovery.ddrstyle.json" > test-results/trial.json
```

Use your exported style path and an existing output directory. The report records the style. A style with Follow Recommendations enabled runs Auto. Under each meter, `trial.compared` counts recordings that succeeded in both passes. The `auto` and `trial` values within `trial.medians` use only those recordings. Check individual failures and unchanged meters before comparing medians.

On all eight evaluation recordings with a 9, the trial increased recovery. Median recovery rose from 0.16% to 5.29%, above the originals' 1.80%. Median landings per second went from 4.05 to 3.80 and jumps from 16 to 12.5. The median longest fast run stayed at 3.55 seconds. Other meters' measurements matched. A minimum after every sustained run can remove musical accents. Keep recommendations unchanged until a dancer can compare the tradeoff.

On Alive the browser trial removed 25 of 898 landings including two jumps. All remaining arrows kept their timing and panels. The longest run stayed at 5.89 seconds. Check the [paired estimates](difficulty.md#check-two-versions-on-the-pad) only after collecting ratings. If a pause helps in the last chorus but interrupts earlier phrases, test selective recovery as a separate change. Retest the same cue and one whole song outside the tuning set before adopting a rule.
