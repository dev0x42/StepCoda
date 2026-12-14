# Generator comparisons and pad tests

## Generator 4.5 on Dance Pack 3

Auto now looks for one energetic passage leading into a scheduled break. At meter 8 it can connect two eight-beat phrases. At 9 and 10 it can connect up to three. It checks the duration on the actual tempo map and leaves space at the edges. On songs of 100 seconds or more, quieter phrases lose some lower-priority steps. Selecting a Streams frequency, maximum run or minimum recovery takes precedence over this automatic pacing. These changes start at 45 seconds of audio and meter 8.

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

For the [local pack audit](../README.md#optional-reference-checks), repeat the command with seeds 0, 1 and 2. The JSON includes each chart under `results[].pairs` with the original, automatic and optional reference-timing passes. Use the per-chart results for means. The command's `summary` reports medians. The browser still takes MP3s for generation.

## Phase 7 baseline

**Start with the gaps between runs.** In seven of the eight meter 9 recordings, the generated chart had less recovery than the original. Yet the median longest fast run was only 3.55 seconds, compared with 9.26 seconds in the originals. A sequence of short runs can still keep someone working for most of a song. Test a real break before making every run shorter or increasing overall density.

## First pad session

Start whenever the app is ready for your own full test. The shortest useful report is **two felt ratings, a preference or tie and one moment that explains why**. Split the list across sessions. Keep speed, offset, assist settings and bar use consistent. Record the game, theme and pad once. If the second attempt started with tired legs, say so.

The private **Songs/Phase 7/Phase 7 Pad Test.zip** has one group folder. Extract it under `Songs/`, so each song folder under `Songs/Phase 7 Pad Test/` contains an MP3 and SSC. Reload songs. This local pack and its answer key stay outside the repository. To make a similar test with your own music, export two projects and song ZIPs with distinct A and B titles. Keep the same MP3, timing map, meter and variation. Change one setting and ask someone to shuffle the labels.

1. **00 Signal Relay, 7** takes 16 seconds. Hold left from 4 to 5 seconds, tap up during it, then check the jump at the tempo change at 8.5 seconds. If timing seems off, note whether the error stays constant or grows after the switch. Check the [other landmarks](../README.md#listening-and-lane-checks) before judging choreography.
2. **01 Alive, 9** is the priority. Dance both full charts with enough rest to start each fresh. Give each a personal meter before looking at estimates or the key. Compare the run and exit around 2:11–2:25 and the late phrase around 3:40–3:50. Were you still hearing the accents? Could you recover without losing the rhythm? Where did the song first feel too tiring? A tie is useful. On a repeat day, swap the order.
3. **02–04** are the three shorter [reference pairs](#first-three-comparisons). Use the same meter for each pair. Try B first on alternate songs. Each pair includes a generated chart and a chart from the library. Timing may differ too. Record an early or late beat separately from an awkward step.
4. **Alive, 7, 8 and 10** only need one version apiece. They match across A and B. Compare the first and last choruses. Tell us which transition between meters feels too small or too big. Rate the 10 when fresh. Save a new song with a 10 for an independent check after tuning.

For a quick report, copy the following into your notes. A lyric or section name works if the game hides elapsed time. A missed step is easiest to reproduce with the preceding few arrows or the foot that was planted. Include something worth keeping.

```text
Game / theme / pad / speed / bar
Song / meter / order / full song or section / fresh or tired
A felt __    B felt __    Would replay A / B / either / neither
Time or cue / version / what my feet did / what I expected to hear or feel
Best moment / one change I would make
```

For a closer look, open **Library** in two tabs. Select **Phase 7 Pad Test.zip** in each tab and choose a different version of the same song. The two Alive projects also have matching passage bookmarks. Relink either project to the same MP3 to loop the passage or save feedback. The A and B song labels identify the two exported charts. The editor's A/B buttons compare the open chart with a new section reroll.

## First three comparisons

Use the same recording and timestamp for each pair. Start with the reference on one song and the generated chart on the next. Give each a provisional rating before looking at the counts.

| Song and meter | Start at | What to listen and feel for |
| --- | --- | --- |
| BUMBLE BEE · 7 | 0:17 | Listen for the recurring rhythm at 0:19.20 and 0:26.16. The generated chart hits 10 of the 14 original row times within 80 ms in both passages. Does the second phrase feel related to the first? Over the whole song the generator added 16 jumps and six holds, compared with nine jumps and no holds in the original. |
| LUV TO ME (AMD MIX) · 8 | 0:26 | The original sustains a run from 0:28.31 for 12.27 seconds. The longest generated run anywhere in the song is 1.17 seconds. Do the interruptions help your feet reset or break the groove? |
| MY FIRE (UKS Remix) · 9 | 0:51 | The original starts an 8.87-second run at 0:53.51. The generated chart has 16 jumps across the song compared with one in the original. Try the whole song. Where would you move a jump or add a rest? |

The six reference and generated charts are also in the A/B pack above. Check the private answer key after playing. To revise the generated charts, open **Phase 7 Generated.ddrpack.json** from **Library**. The test recordings and projects under `Songs/` are private and excluded from source releases.

## Generator 4.0 results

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

## Timing and choreography

Pass one used MP3 analysis, the requested meters and default preferences. The second pass supplied the SM offset and BPM map, retaining attacks extracted from the MP3. Neither pass used authored arrows to choose steps. On the original timing maps, the median longest runs were 1.18, 1.91 and 3.44 seconds at 7, 8 and 9. Shorter runs persist even after replacing automatic timing.

The analyzer flagged passages in 24 of 33 songs. This run kept the automatic output for diagnosis. A review flag alone does not prove the timing is wrong. Check these cases with the beat click.

- **Let the beat hit em! (BM IIDX version), 7** — 165 BPM detected against 110.03 BPM authored. One-to-one matches within 80 ms rose from 100 to 155 of 185 original rows when using the reference grid. Compare the first verse before tuning any patterns.
- **L'amour et la liberte (DDR ver.), 8** — the detector chose a constant 193.35 BPM. The reference moves from 140.02 to 145.01 at beat 32. Check both sides of the switch. A count of nearby steps alone can favor an incorrect, denser grid.
- **NONSTOP I, 7 and 8** — compare each of the five authored segments against the seven detected segments, listening for half-time and double-time interpretations. A different counting rate can still align with a pulse.

## Timing recheck

When many windows disagree with the initial pulse or a complex tempo map has uncertain passages, a second pass looks for sudden changes across frequency bands. It can pick up quiet percussion under louder bass. The second map must explain at least 25% more of this evidence, reduce uncertain windows and avoid moving the first beat more than two seconds later. Existing projects keep their saved timing.

All 42 song and meter combinations generated again. The command-line comparison changed five tempo maps across 33 recordings. These songs helped diagnose the timing errors, so use fresh recordings for an independent evaluation. Chrome and FFmpeg can decode slightly different audio. The following examples use Chrome for playback and FFmpeg for the one-to-one landing counts within 80 ms.

| Local Library project | What to check |
| --- | --- |
| Timing - Let the beat hit em! · 7 | The verse loop starts at 0:08.7. Both decoders now find about 110 BPM. Matching landings went from 99 to 146 of 185. |
| Timing - L'amour et la liberte · 8 | The loop starts at 0:10.3. The change from roughly 140 to 145 BPM lands at beat 32, about 0:13.7. Matching landings went from 187 to 181 of 308. Check whether the first few steps after the switch follow the music. |
| Timing - NONSTOP I · 8 | Check the four changes around 0:57.6, 1:21.6, 1:37.6 and 1:51.3. The five sections count about 200, 160, 120, 140 and 130 BPM. The authored second and last sections use 80 and 260 BPM. Matching landings rose from 298 to 321 on the 7 and fell from 379 to 351 on the 8. Try both meters before judging the transitions. |

The three editable examples and their MP3s stay in the private Songs folder. Search for **Timing -** in the Library. Open the project and choose a bookmark to restore its loop. Audio sync, preferred counting rate and pad feel still need listening and playtesting.

## Repeat locally

Use the [reference setup](../README.md#optional-reference-checks) with FFmpeg. Run from the source root with each SM beside its matching MP3. Keep the detailed output under the ignored test folder.

```sh
mkdir -p test-results/phase7
node scripts/playtest.mjs "Song References" > test-results/phase7/benchmark.json
```

The command computes measurements only. It leaves the private recordings and charts untouched. The report includes the generator version, seed, per-meter summaries, individual grids, review times and counts of matched, extra and missed landings. Each landing can match once within 80 ms, regardless of lane. Compare results on the same recordings and check the number of successful pairs before drawing conclusions. The script uses the existing SM singles parser and filename-based evaluation split. It accounts for authored stops in elapsed time and skips the reference-timing generation pass for charts with stops. The FFmpeg 12 kHz mono decode can differ slightly from browser decoding.

Use the [pad log](release.md#check-the-game-and-pad) to record the chart, input foot, issue, time and proposed change. Retest the exact passage and the full song before changing the recommended setting.

## Controlled recovery trial

For the first refinement, keep all patterns on Auto and set only meter 9's minimum recovery to 0.75 seconds. Leave maximum run length on Auto. Save this as a style. Compare it against the default generator on the same analysis and seed with the optional style argument.

```sh
node scripts/playtest.mjs "Song References" --style test-results/phase7f/Recovery.ddrstyle.json > test-results/phase7f/trial.json
```

Use your exported style path and an existing output directory. The report records the style. A style with Follow Recommendations enabled runs Auto. Under each meter, `trial.compared` counts recordings that succeeded in both passes. The `auto` and `trial` values within `trial.medians` use only those recordings. Check individual failures and unchanged meters before comparing medians.

On all eight evaluation recordings with a 9, the trial increased recovery. Median recovery rose from 0.16% to 5.29%, above the originals' 1.80%. Median landings per second went from 4.05 to 3.80 and jumps from 16 to 12.5. The median longest fast run stayed at 3.55 seconds. Other meters' measurements matched. A minimum after every sustained run can remove musical accents. Keep recommendations unchanged until a dancer can compare the tradeoff.

On Alive the browser trial removed 25 of 898 landings including two jumps. All remaining arrows kept their timing and panels. The longest run stayed at 5.89 seconds. Check the [paired estimates](difficulty.md#check-two-versions-on-the-pad) only after collecting ratings. If a pause helps in the last chorus but interrupts earlier phrases, test selective recovery as a separate change. Retest the same cue and one whole song outside the tuning set before adopting a rule.
