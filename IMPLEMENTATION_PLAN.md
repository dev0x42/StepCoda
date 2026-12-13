# DDR Song Creator implementation plan

**First build target:** open a local webpage, watch four hand-authored charts for one original MP3, download the ZIP, and play each chart in StepMania 5. Using known music and known steps makes an incorrect offset, reversed panel, or missing difficulty diagnosable before automatic generation enters the picture.

Each phase extends the same running app. The [application plan](./PLAN.md) defines the product and the musical intent. Use this document to choose the next piece to build and decide when it works. Phases 1 and 2 are implemented. Phase 3 supports meters 1–10. Phases 4 and 5 are implemented. Phase 5b adds the interactive arrow editor. Phase 5c implements song packs. Phase 6 packages the source and static site for local use. Phase 7 has a measured baseline and customizable pattern and stamina settings. Phase 7c adds reusable styles. Phase 7d adds provisional effort estimates. Phase 7e adds passage loops, section rerolls, A/B comparisons and bookmarks. Phase 7f has a controlled recovery trial ready for pad testing. The in-game checks below remain open before release. Browser and file-format checks pass. The Phase 4 pacing changes await a pad comparison. Direct StepMania 5 gameplay verification remains open.

**Current build** — [Phase 8](#8-editor-play-and-live-chart-creation) implements the nine player review stages. The [verification notes](#phase-8-verification) separate software checks from listening, game import and pad feedback.

## 1. Play one song end to end

- [x] Create a short original MP3 with a pickup, repeated hook, and one tempo change. Keep an independently authored answer key with beat numbers, expected times in the **encoded MP3**, a jump, and a hold crossing a measure boundary.
- [x] Set up the local TypeScript app. Represent notes in beats with explicit lanes and hold endpoints. Implement one beat-to-song-time conversion. Read four small fixture charts labeled 7–10 into this representation. Their meters exercise game selection at this stage.
- [x] Build a minimal Watch screen with audio playback and a meter selector. Export the same charts through the real ZIP download. Include one audio file, one SSC, and the pack/song folder structure.

**Pass when** StepMania 5 lists one song with four selectable meters and starts each one. Compare the left/down/up/right order, jump, hold release, tempo transition, and last accent in the game and browser against the answer key. Check all ten meter slots as a separate export case. Record the game version and any theme-specific selection behavior.

**Verification record.** The production browser check played, paused, sought, switched meters, and downloaded the ZIP. Automated tests recovered each SSC event and exercised all ten selection slots. An independent decode of the MP3 measured the downbeat, tempo-change accent, and final accent within 1 ms of their score times. ITGmania 1.3.0 imported the browser ZIP into an isolated library as one song with Hard 7, Edit 8, Edit 9, and Challenge 10. Its cache retained the offset and both BPM segments. Direct selection and playback in desktop StepMania 5 remain to be checked. The [fixture answer key](./README.md#listening-and-lane-checks) gives the comparison points.

## 2. Find and correct the beat of an uploaded MP3

- [x] Replace fixture timing input with a local MP3 picker, decoding, background analysis, BPM and offset estimation, and a click track. Add progress, cancellation, and recovery after a failed decode.
- [x] Add half/double BPM, offset nudging, tempo segments, and editable anchors. For confident results, open Watch directly. For uncertain results, seek to the first questionable passage and let the player hear it.
- [x] Exercise the upload-to-preview path using simple diagnostic beat markers. Measure analysis time, memory where observable, and UI responsiveness on a full-length MP3. Record track duration, browser, and hardware with the results.

**Pass when** the fixture’s marked beats fall within the proposed 30 ms timing target, including after the tempo change. On a separate recording, listen near the start, middle, and end. Correct a drifting passage while preserving an earlier confirmed anchor. Cancel one analysis and select another file while it runs. Only the second song’s result should appear.

**Verification record.** Chrome recovered Signal Relay’s beat zero at 0.500 s and its change from 120 to 150 BPM at beat 16. Synthetic tests cover gradual acceleration and deceleration, an abrupt slowdown and speedup, and double time within a 30 ms tolerance. The browser test inserted 110 BPM at beat 20, checked the resulting SSC, and removed the change. Anchor, undo, corrupt input, cancellation, and track replacement checks passed.

On a Mac14,10 running macOS 26.6.2 and headless Chrome 159, analysis of the 246.86-second Alive MP3 took 795 ms including file selection and decode. The page sampled 48 animation frames and a peak of about 16 MiB of reported JS heap during that run. Native audio buffers and the worker require additional memory. Playback advanced near the beginning, middle, and end. The strong accents lined up with the estimated grid in successive 15-second windows. Listening and pad review remain open.

NONSTOP H provided a real tempo-change check. The three main detected tempos rounded to 136, 160, and 190 BPM. Section boundaries differed from the authored chart. WILD RUSH produced double-time counts early and missed late transitions. Keep automatic changes reviewable and extend these cases when refining the detector.

## 3. Generate charts worth dancing

**Alive playtest.** The player rated the first chart closer to 6 and called out its 37 identical left-right jumps. The comparison ZIP keeps that pattern as Medium 6. The revised Hard 7 uses 785 arrows, 13 holds, and 50 jumps covering all six pairs. It adds 32 sixteenth-note pickups in active phrases and keeps recovery phrases open. ITGmania 1.3.0 imported both at 101.8037 BPM. The player enjoyed the revision and rated it 7.25–7.5. Use it as an upper-range 7 at this tempo. Keep the exported meter at 7.

**Tempo calibration.** The player expects the same footwork at a faster tempo could feel like an 8. The revised chart averages 3.03 distinct step rows per second from first to last step, counting a jump as one row. At 130 BPM the identical beat sequence would reach 3.87 rows per second, with 115 ms between sixteenths instead of 147 ms. The medians across constant-tempo singles without stops are 3.20 for meter 7 (96 charts) and 3.72 for meter 8 (58 charts). Evaluate local spacing, sustained runs, jump transitions, and recovery through each tempo change. The 130 BPM comparison is a calculation pending a faster-song playtest.

**Reference calibration.** The [offline profiler](./README.md#optional-reference-checks) grouped 788 singles charts by recording. It used 635 charts from 167 songs for calibration and reserved 153 charts from 41 songs. The calibration medians for 7 through 10 are 3.13, 3.70, 4.44 and 6.09 step rows per second. Only six 10s were available, all in calibration. Generator 3.1 uses density and jump rates as guides, preserves the tested 7 and limits fast bursts according to the seconds available between steps. The profiler also measures peak rows over two seconds, the longest run with gaps up to 350 ms, free time beyond 500 ms per gap, hold occupancy, subdivision shares and the minimum same-foot repeats inferred from outside panels.

**Paired check.** BUMBLE BEE was excluded from these aggregate medians. The audio-only pass estimated 138.003 BPM against 137.970. Its beat zero was 0.019 s against 1.807 s, about four beats earlier. The two occurrences of an authored rhythm at 19.20 and 26.16 s had 12 and 10 of 14 row times within 80 ms of a generated step. The generated 7 had 259 arrows, 15 jumps, six holds and 2.82 rows/s. The authored 7 had 266 arrows, nine jumps, no holds and 3.28 rows/s. The generated chart used fewer offbeat rows (22% versus 46%) and less free recovery time (1.3% versus 7.9%). Check whether longer rests and stronger syncopation fit better on the pad. This track also informed earlier exploratory work, so use another reserved song for a fresh comparison.

**Alive multi-meter check, generator 3.1, seed 0.** Chrome exported one SSC with the original MP3. The timing and meter 7 note data match the previous browser download exactly. ITGmania 1.3.0 imported all four slots and reported the counts below. Each chart uses all six jump pairs and 13 holds.

| Meter | Game slot | Arrows | Jumps | Step rows/s |
| ---: | --- | ---: | ---: | ---: |
| 7 | Hard | 785 | 50 | 3.03 |
| 8 | Edit | 903 | 37 | 3.57 |
| 9 | Edit | 1,088 | 46 | 4.29 |
| 10 | Challenge | 1,264 | 37 | 5.05 |

The browser tests also cover selecting 2, 5 and 9 together, all ten meters, switching during playback and preserving manual BPM changes. Tests on changing tempos check that single steps alternate across phrases, held panels and feet remain reserved, and each chart is identical whether generated alone or in a set. Physical effort and musical fit still need human review.

- [x] Make one complete chart at one meter first. Pick a repeated hook, place its principal accents, choose panels using both feet’s positions, validate the transitions, and export. Dance it before extending the algorithm across all ten meters.
- [x] Profile the local SM singles by meter. Split calibration and evaluation by song. Compare speed, sustained effort, recovery, and coordination. Keep the reference files outside the public build.
- [ ] For an optional paired evaluation, give the generator only the held-out reference MP3 (for example BUMBLE BEE), then compare its generated singles chart with the reference at the same meter. Check beat alignment, accents in a repeated phrase, jump/hold counts, sustained density, and places to recover. Dance both charts and record which transitions fit the music. Exclude all charts of that song from calibration. Use Alive as a separate personal listening and pad test.
- [x] Generate several meters from one phrase map. Evaluate entry and exit footing across phrase boundaries, occupied holds, recovery time, and cumulative effort. Save the seed and generator version with a failing example.

**ITG pad feedback and correction, generator 3.2, seed 0.** The player saw only 7 and 10 with the 3.1 export and rated the 10 around 10–10.5. Keep the 10 at the top of the classic scale and avoid increasing its density. Simply Love's list function returned only 7 and 10 for the earlier imported charts with a regular difficulty selected. The revised export uses Easy 7, Medium 8, Hard 9 and Challenge 10. Running the same theme function with the new ITGmania import returned all four meters for every regular selection. The live game window still needs confirmation. Automated tests cover all 1,023 nonempty meter selections. More than five charts require Edit slots, which the preview identifies.

**Hold Test.** Meters 6 and up can start a hold on the preceding step so the free foot taps the next accent. Keep the release and recovery gap unchanged. The Alive test preserves the original panels, step times, jump counts and all 13 releases per chart. Seven holds on the 7 and nine each on the 8, 9 and 10 have a tap during the hold. At about 6.07 seconds on the 8, hold Down, tap Up around 6.36 seconds and release Down around 6.95 seconds.

- [ ] Confirm all four meters appear on the pad setup. Compare 8 and 9 during the same hook and check the free-foot taps. Record perceived meter, timestamp, awkward transitions and full-song fatigue.

**Pass when** generated charts for 7/8/9/10 import and play, automated checks find valid holds and a viable two-foot path, and a pad playtest can distinguish adjacent meters while recognizing the same hook. Use one of the owner’s chosen songs as soon as this phase is playable. Dance a full-length chart to assess fatigue. Record the meter, timestamp, and musical cue for any passage that needs revision.

## 4. Make preferences and variations trustworthy

- [x] Implement each of the nine pattern definitions with short positive, negative, and phrase-boundary examples. Apply the definitions to completed charts as well as candidate phrases.
- [x] Add Recommended, None, Rare, Sometimes, and Often. Validate overlapping settings, then add independent seeds, comparison, Keep, Undo, and partial results for multi-meter generation.

**Pass when** every None setting yields zero occurrences under its documented definition. On a fixed batch of eligible songs and seeds, Often produces more of the selected pattern than Rare. With meters 7–10 selected, reroll the 9 and compare the other three charts event for event. Undo the 9 and recover its original steps. Exercise a failed 10 and download the three valid charts with every exclusion honored.

**Phase 4 verification.** Seed 0 is the recommended version. Frequency tests cover nine detectors over three tempos, three seeds and four meters, including overlaps and phrase joins. A separate local comparison used the MP3s for LOVE THIS FEELIN', CONGA FEELING, A and SAKURA. Each pattern occurred more often in aggregate on Often than Rare. This is an eligibility test for the controls. It does not establish correct beat detection on those recordings.

Chrome compared SSC blocks before and after rerolling 9 with Jumps set to None. Only the 9 changed. Undo restored the exact original SSC. With Streams set to None on Alive, the 10 failed the density check. Retry preserved the settings and the downloaded SSC contained the successful 7, 8 and 9. The [control definitions](./docs/patterns.md) describe the current safeguards.

**Pad feedback.** The earlier Alive set felt roughly half a meter high, particularly the 9 because of continuous eighth notes. Generator 4.0 breaks up long runs while preserving downbeats and free-foot taps. At fast tempos a whole beat can be shorter than 350 ms, so the generator also leaves some weak beats open. The figures below use the same original MP3 and active span of 242.82 seconds. A sustained run here includes eight or more landings spaced at most 350 ms apart.

| Meter guide | Old → new arrows | Old → new longest run | New sustained row share | Reference median |
| --- | ---: | ---: | ---: | ---: |
| [7](./docs/meters/7.md) | 785 → 714 | 7.07 → 2.95 s | 20% | 19% |
| [8](./docs/meters/8.md) | 903 → 789 | 17.09 → 4.13 s | 58% | 50% |
| [9](./docs/meters/9.md) | 1,088 → 944 | 17.68 → 5.89 s | 66% | 65% |
| [10](./docs/meters/10.md) | 1,264 → 1,173 | 17.68 → 8.84 s | 86% | 97% |

- [ ] Compare the Phase 4 set on a physical pad. Focus on the late chorus of meter 9, whether the 7 is distinct from 6, and whether the 10 stays challenging through the finish.

## 5. Review, save, and reproduce the result

**Quiet review.** Keyboard practice works on the demo, generated charts and exports reopened with Open ZIP. A browser check opened the actual Phase 4 Alive ZIP muted, switched to 9 and played a passage. The fixture covers arrow input, seeking, retry and focus loss. Timing, holds and jump judgments have separate unit tests. ZIP playback is read-only. Use a project file for editable settings.

**Save and reopen.** Generator 4.0 and project format 1 were checked in local Chrome with Signal Relay and Alive. The fixture exercised a pinned tempo map, custom jump settings, a kept meter 9 variation, changes to the song details, wrong audio, cancellation, a draft alongside accepted steps and a renamed MP3. The browser compared the parsed export with each saved chart and verified identical SSC output after calibration and reopening. Alive resumed at 0:34 on meter 9. The four charts matched the Phase 4 ZIP in timing, lanes and hold endpoints. A seek into a hold skipped the earlier head without a miss.

- [x] Add keyboard Play to Watch. Judge taps, jumps, and hold releases against the shared song clock. Cover seeking, passage retry, key repeat, and focus loss. Keep keyboard latency adjustments separate from song timing.
- [x] Add metadata editing and Save project / Open project. Persist versioned chart events, accepted variations, timing corrections, preferences, and the source audio fingerprint. Restore the project with the matching MP3.
- [x] Run the complete player workflow. Check keyboard navigation and focus through file selection, pattern settings, playback controls, and download.

**Pass when** a player can try a chorus, save, close, reopen with a renamed copy of the same MP3, and export the same notes and corrected timing. Reparse the SSC and compare its events to the reviewed charts. Try the wrong recording, recover with the correct one, and seek into a hold. Verify that keyboard calibration leaves exported timestamps intact.

## 5b. Edit arrows from Watch

**Implemented.** Open a generated or saved chart in Watch and choose **Edit arrows**. The [editor controls](./README.md#edit-arrows-from-watch) follow the [interaction and color rules](./PLAN.md#edit-from-watch). New arrows start as taps. The white handle creates or resizes holds and the arrow head moves a whole hold. The optional edited flag in project format 1 preserves replacement warnings across sessions.

**Verification.** The production build, 56 unit tests and Chrome browser suite passed with generator 4.0. The unit checks cover 64 consecutive 32nd-note subdivisions around the tempo transition and rounding at half a grid step. Chrome exercised mouse and keyboard edits, moved a hold across the 120 to 150 BPM change in Signal Relay, rejected a collision and checked cancelled drops. After reopening the edited project, the exported SSC matched the saved notes and tempo map for all meters. On Alive at 0:34 the browser deleted one meter 9 arrow, undid the edit, compared all four charts with the original project and resumed playback. Physical pad review remains open.

- [x] Add paused Edit mode with quarter-note guides and a stronger half-note line. Map pointer position through the tempo map and snap to the nearest sixteenth or 32nd. Show the landing lane, beat, subdivision and arrow color before committing.
- [x] Use the same beat-based colors in Watch and Edit, including purple 32nds. Check both heads of a jump on the Watch canvas. Create and resize holds by dragging the handle or using Shift with the vertical arrow keys. Verify tap conversion, cancellation, undo, free-foot steps, invalid releases and export.
- [x] Support click to add, palette drag, dragging an existing note in time or across lanes, and selection with Remove or Delete. Provide keyboard movement and undo/redo. Check collisions, jumps, holds, and footing. Keep the original when a drop is invalid or cancelled.
- [x] Allow manual three- and four-panel steps with a warning at the affected beat. Count active holds and keep automatic generation limited to two feet. Test undo, redo, project recovery, ZIP playback and keyboard judgments for hand steps.
- [x] Persist edits per meter. Make replacement of edited work explicit when generating another variation.

**Pass when** a player can add, move, recolor through snapping, delete, and undo notes across a tempo change. Test all 32 positions per measure, including nearest-grid rounding and measure boundaries. Verify that the edited meter survives reopening and SSC export, and all other meters retain their events.

## 5c. Create, revise and download song packs

The [song pack workflow](./PLAN.md#song-packs) reuses the single-song editor, project validation, audio analysis and SSC writer. See [pack instructions](./README.md#build-a-song-pack) for saving, relinking and installing a revision.

**Browser verification.** Chrome saved and reopened a cancelled batch, retried the unfinished song and continued past a broken MP3. Editing meter 9 in Signal Relay preserved the other meters and the entire Alive project. The test reopened the pack, linked renamed MP3s, checked missing audio and replayed the edited passage. It unpacked the downloaded ZIP and compared each recording's fingerprint, tempo map, lanes and hold endpoints with the corresponding project. Unit tests also cover duplicate folder names and cancelled exports.

**Memory sample.** During a two-song production build test in Chrome, sampled JavaScript heap usage peaked at 259 MiB during batch work and 120 MiB during export of a 9.7 MiB ZIP. These are observations from one run. They exclude some browser and audio allocations and do not establish a maximum pack size.

**Import record.** ITGmania 1.3.0 loaded Friday Night as one group in a clean, portable test library. Its cache recorded Signal Relay with 7, 8 and 9, and Alive (Nightmare) with 7, 8, 9 and 10. The test used a muted engine and inspected the song cache. StepMania 5 was unavailable locally.

### 1. Assemble and edit a pack

- [x] Create and rename a pack. Add the current song from Watch or load an existing song project. Keep independent project snapshots keyed by stable entry IDs. Show title, artist, meters and status. Support reorder, remove and undo.
- [x] Open an entry in the existing editor and return to the list with Update, Discard or Stay. Resolve pending variations before updating. Mark unsaved pack changes and guard against losing them when opening another pack.

**Check** with Alive and Signal Relay. Edit a meter 9 arrow in Alive, change its title and return. Confirm that Signal Relay and the other Alive meters retain their original events. Cancel an edit, remove and restore a song, and check keyboard focus after each action.

### 2. Generate several songs

- [x] Queue multiple MP3s with starting meter and pattern settings. Offer a duplicate warning by fingerprint. Process one recording at a time, release inactive decoded audio, and route worker results to the correct entry and job. Show progress and support cancellation, timing review and per-song retry.
- [x] Continue past a corrupt file, uncertain beat map or failed meter. Keep successful charts available. Prevent a cancelled job or a removed entry from changing another song.

**Check** with two playable MP3s and a broken file between them. Cancel and retry a job, then confirm the successful songs keep their steps and settings.

### 3. Save and reopen the whole pack

- [x] Add a versioned `.ddrpack.json` file with the pack name, ordered entries, last selection and complete song projects. Reuse project validation and preserve drafts, anchors, variations, manual edits and playheads. Restore unfinished jobs as resumable entries. Validate before replacing the open pack.
- [x] Allow bulk MP3 selection and match files by SHA-256. Show missing or mismatched audio per entry, keep other entries usable and allow relinking later.

**Check** by closing the page, reopening the pack, selecting renamed MP3s in reverse order and withholding one recording. Edit a linked song, reconnect the missing one and compare every saved chart and tempo map with the originals.

### 4. Export and verify the pack

- [x] Share the single-song file writer. Preview the sanitized pack and song paths, resolve duplicate names, and validate the song and meter counts. Surface missing audio, empty packs and unresolved charts with a direct way to fix each issue.
- [x] Download one ZIP with a single named root and one MP3 and multi-chart SSC per song folder. Show progress, allow cancellation and preserve the pack on failure. Measure peak memory on a multi-song export before documenting practical size limits.
- [x] In the browser test, unpack the actual download, resolve each SSC music path, compare audio fingerprints and reparse all meters, notes, holds and timing. Include duplicate titles, different meter sets, an edited chart and a removed song. Recheck standalone downloads and single-song ZIP preview.

- [ ] Confirm the group on the StepMania 5 selection screen and play the edited passage in both games on a pad.

**Pass when** a player can build *Friday Night*, save it, reopen it, revise one song, remove another and add a replacement. Extract the ZIP into a clean test library. Confirm the named group contains exactly the remaining songs in ITGmania and StepMania 5, and play the edited passage. Document how to install an updated pack without leaving stale folders.

## 6. Release a reproducible local build

- [x] Document the local run, test, and production-build commands. Ship the original fixture and compact calibration profiles. Check the public package inventory, dependency attribution, and chosen code license.
- [x] From a fresh checkout without the private gallery, run the documented commands and generate a song. After local setup, exercise the production build with external network access disabled.
- [ ] Repeat the release walkthrough on desktop StepMania 5 and a physical pad using personal selections. Across the evaluation set, include steady dance music, vocal-driven accents, syncopation, and tempo drift. A static host such as Cloudflare is an optional deployment check.

**Pass when** a fresh checkout produces playable single-song and pack ZIPs with corresponding editable projects, and the owner can reopen a personal song after a pad session and reproduce the passage they want to revisit.

**Release candidate 0.1.0, generator 4.0.** The [release and playtest guide](./docs/release.md) covers the two archives and the remaining in-game checks. The MIT license includes the original Signal Relay demo. The site contains seven files including the license and third-party notices. The source inventory excludes personal audio, the reference gallery and test outputs. Regenerating the ten aggregate profiles from 635 calibration charts reproduced the 2,790-byte file exactly.

**Clean checkout verification.** Revision `f4ec5e6` installed from the npm cache without a gallery or personal MP3. Both local servers served the original demo. All 62 unit tests and the production browser suite passed. The source ZIP (70 files) and static ZIP (seven files) matched the working build by SHA-256. The browser saved and reopened Review - Mix and the two-song demo pack. A separate, muted ITGmania 1.3.0 library loaded the two individual songs with meters 7–10 and both Friday Night entries with meters 7–9. The import check inspected the game cache.

**Personal recording check.** On macOS arm64 with Node 26.7, npm 11.19 and Chrome 159, the isolated build reopened Alive at 0:34 on meter 9, restored an edited step and verified the original charts with 714, 789, 944 and 1,173 arrows. The browser completed the single-song and pack workflows with only the local server allowed. StepMania 5 was unavailable. The full-song pad session and post-session replay remain open.

## 7. Playtesting and refinement

The first comparison, pattern controls, reusable styles, provisional effort estimates and passage review are implemented. Keep generator 4.0, seed 0 and the Phase 6 Alive project as baselines. Validate timing, physical effort and musical choices separately. The [playtest report](./docs/playtesting.md) records the method, results and first three passages.

### 7a. Establish a baseline and choose passages

- [x] Run the full held-out comparison on 33 recordings at meters 7–9. Generate from audio alone, then rerun with the original tempo map to isolate timing effects. Compare 42 generated song and meter combinations against 43 authored charts. Preserve both DYNAMITE RAVE 9s and give each recording equal weight per meter.
- [x] Measure landings per second, longest fast run, sustained workload, recovery, jumps, holds and one-to-one timing matches. Flag unexpected tempo changes, half-time interpretations and passages that need listening. Keep the calibration songs separate. No independent reference 10 is available in this collection.
- [x] Prepare three private pairs for Watch and game import. Reopen BUMBLE BEE 7 at 0:17, LUV TO ME (AMD MIX) 8 at 0:26 and MY FIRE (UKS Remix) 9 at 0:51. Chrome played both versions of each and restored the generated projects at those positions. ITGmania 1.3.0 loaded all six entries in a muted test library.
- [ ] Listen to the same passage on each version, alternating which version goes first. Record the cue, the incoming foot, the transition out and where a natural break belongs. Investigate the tempo choices on Let the beat hit em!, L'amour et la liberte and NONSTOP I before drawing conclusions about their steps.

**First experiment.** Seven of eight generated 9s had less recovery than the original, even with a median longest run of 3.55 seconds against 9.26 seconds. Try giving the dancer a distinct break after a demanding phrase. Compare that with cutting the run shorter. Keep the meter, song, timing and random seed fixed. Check whether late-song fatigue improves without losing the hook.

### 7b. Give players independent control over pattern frequency and stamina

- [x] Keep **Follow Recommendations** as the default in single-song and pack generation. Give each of the nine [patterns](./docs/patterns.md) an **Auto** option and an accessible integer slider from 0 to 10. Include Jumps, Holds (freezes), Streams, Staircases, Triples, Gallops, Jacks, Drills and Crossovers. Show a short example, current value and reset action. Support keyboard and touch.
- [x] Use the slider to control how often generation tries a pattern at suitable musical opportunities. **0** forbids the pattern, **5** is a moderate preference and **10** seeks frequent use. Auto follows the meter and phrase. It can behave differently from 5. Never convert a slider level to a difficulty. A 7 with Holds at 10 should feature many freezes while targeting a 7. Show achieved counts, rate per active minute and reasons a request could not be met.
- [x] Apply shared preferences first, then explicit per-meter overrides. Distinguish inheriting a shared choice from choosing Auto for just this meter. Show what is overridden, allow reset and snapshot the effective settings for each queued song. Changing only the 9 must preserve the 7, 8 and 10, including manual edits and variation seeds.
- [x] Separate **Holds** (freeze starts) from **Steps during freezes** (free-foot activity). Reserve the held foot through release. With activity at zero, keep the other foot resting during the hold. At higher levels, allow suitable taps on other panels. Never synthesize a third contact. Retain manual hand steps and their warning.
- [x] Separate **Streams** frequency from **Maximum fast run** and **Minimum recovery after a sustained run**. Each time control accepts Auto or seconds. Use elapsed time across BPM changes. Count all landings including jumps and freeze starts toward run length. Start a free recovery gap only once both feet are available. Display the achieved longest run and gap, and locate violations in Watch. Use the existing eight-landing and 350 ms definitions for initial testing.
- [x] Resolve overlapping patterns and exclusions on the final chart, including phrase boundaries. If constraints are incompatible, identify the affected meter and offer a targeted change. Preserve accepted steps and other successful meters. Keep distinct values for zero, Auto and inheritance throughout serialization. Read legacy named settings, projects, pack entries and pending jobs without regenerating saved notes.

**Verification with generator 4.1.** Replaying the 33 recordings on Auto reproduced the notes in all 42 generator 4.0 charts. The slider test covered 5,280 chart requests across four tempos, four meters, three seeds and all eleven levels of nine patterns plus free-foot activity. Each successive level increased aggregate use. No accepted chart contained a forbidden match. Twelve requests with Streams at 0 failed the minimum density check. A separate test checks jumps, holds and recovery through a tempo change.

The production build and Chrome suites passed with the demo and Alive. Checks covered keyboard controls, meter-specific regeneration, preserving manual edits and variation counters, reopening projects, and restoring queued pack settings. On Alive, only meter 9 changed. A 3.5 s maximum and 1 s minimum yielded a 3.39 s longest run and 1.03 s shortest recovery. Meters 7, 8 and 10 matched the saved project exactly. Check fatigue and musical phrasing on the pad before using these values as recommendations.

### 7c. Save and load generation styles

- [x] Offer named local presets in the song editor and pack defaults. Save, load, rename, duplicate, update and delete a style. Provide versioned JSON import and export for backup, moving browsers and sharing. Handle unavailable browser storage with file-based save and load.
- [x] Store recommendation mode, nine pattern preferences, free-foot activity, run and recovery settings and optional per-meter overrides. Exclude music, filenames, fingerprints, chart events, selected meters, random seeds, personal notes and timing. Store a copy of the effective settings in each project so a later preset change cannot alter an earlier song.
- [x] Preview changed settings and affected meters before applying a preset. Leave charts in place until explicit generation and review. For packs, apply defaults to future additions. Validate unknown versions, out-of-range values and name conflicts before changing the library. Offer a way back to the previous settings.

**Verification.** Saved a style from Signal Relay with Holds 10, Jumps 0 and a custom 9. Reloaded, exported from pack settings and imported it into a fresh Chrome session with Alive. Applying it changed only the draft preferences. Selected meters, timing and accepted charts matched the original, and Undo restored the previous draft. Exporting the earlier Alive slider settings and applying them to Signal Relay proposed new steps for meter 9 alone.

The browser checks cover renaming, duplicating, updating, deleting, omitting overrides, pack isolation, a narrow screen, malformed files, duplicate names, blocked reads and failed writes. Unit checks cover the versioned format, excluded song data, invalid ranges, Auto, inheritance and reactivating custom settings. See [how to save and reuse a style](./README.md#save-and-reuse-a-style).

### 7d. Explain the effort of a finished chart

- [x] Show **Target 7 · Estimated 7.3** as the display format. The selected integer remains the SSC meter unless the player explicitly changes it. Estimate effort from the actual chart after generation, rerolls and manual edits. Explain the main contributors with timestamps, such as repeated long runs, few breaks, a jump cluster or steps during holds.
- [x] Use reference profiles and pad ratings to assess the effects of tempo, peak speed, sustained effort, recovery, coordination and total duration. Keep the estimate provisional. Show one decimal for comparing versions. Pad tests still need to establish how accurate the estimates are. Show uncertainty when evidence is sparse, especially at 10.
- [x] Evaluate on whole recordings excluded from tuning. Compare estimate errors by meter and duration with simply predicting the target. Preserve the selected export slot and chart number independently of the estimate.
- [ ] Compare each version's estimate and unchanged target with independent paired dancer ratings. Record agreement on the direction of change. Use the [paired test command](./docs/difficulty.md#check-two-versions-on-the-pad) after dancing both versions.

**Verification.** The [held-out check](./docs/difficulty.md#reference-check) covered 153 singles on 41 recordings. Mean absolute difference from the published rating was 0.64 meters. The earlier Alive 9 estimated 8.6 and the version with extra breaks estimated 7.8. Each retained meter 9. Earlier pad impressions informed the workload measures. The current pair still needs pad feedback.

Tests compare freeze activity at 7 and two 9s with equal density and different breaks. They cover tempo changes, slider independence, manual edits and undo, switching reroll previews, project reload, ZIP playback and unchanged SSC slots. Chrome reopened both Alive projects at desktop and mobile widths and checked the timestamp links.

### 7e. Loop, compare, reroll and bookmark a passage

- [x] Mark a start and end in Watch, snap to musical beats, preview a short lead-in and repeat in Watch or keyboard practice. Use one clock for A/B playback. Switching versions at the same song time keeps the meter, zoom and loop. Reset judgments cleanly at each pass.
- [x] Regenerate only the selected interval of the selected meter. Keep notes outside it and holds crossing either edge intact. Validate incoming and outgoing feet, held lanes, pattern exclusions and recovery across both joins. If no valid transition fits, keep the original and explain why. Offer **Keep**, **Discard** and **Undo**. Include manual edits in the comparison before replacing them.
- [x] Bookmark the current moment with a button or shortcut outside text fields. Capture the song time, meter, variation, loop bounds and a quick tag such as “too tiring”, “awkward feet” or “missed accent”. Include optional notes. Persist bookmarks in editable song and pack projects. Reopen the referenced passage or tell the player if the chart has changed. Keep annotations out of playable SSCs and style presets.

**Implementation.** The [passage controls](./README.md#loop-compare-and-bookmark-a-passage) use song seconds and snap through the active BPM map. The editable player loops on the audio clock. Practice skips lead-in heads. A/B switching keeps the playhead fixed. The generator uses song context for up to eight candidate variations of the chosen meter. It takes only complete events inside the marked interval, keeps the original boundary holds and validates the joins before showing B.

**Verification.** Chrome repeated the Signal Relay tempo change and song ending, checked practice resets, blur and seeking, switched A/B during a loop, and exercised Keep, Discard, Undo and saved project reopening. Pack checks verified that a private note survived project reload and stayed out of SSC. Tests cover both crossing holds, incoming and outgoing contacts, exclusions, recovery gaps and older projects.

On Alive, 237 of 245 eight-beat selections across the original 7–10 and the slider-adjusted 9 produced a different valid chart. Eight returned no proposal. Every accepted proposal preserved outside events. A separate local project, `test-results/Alive - Passage review.ddr.json`, keeps the original charts and marks two meter 9 passages at 2:10.7–2:24.9 and 3:40.3–3:49.7. Both reopened and produced playable previews in Chrome. These checks establish event preservation and browser behavior. Pad feedback is still needed.

### 7f. Refine recommendations through pad tests

- [x] Prepare a [pad session and feedback template](./docs/playtesting.md#first-pad-session). The private pack contains Signal Relay, two versions of Alive and three reference pairs. A muted portable ITGmania import loaded all nine entries and all 18 expected charts. This checks discovery and meter visibility in the cache. Gameplay, audio sync and physical effort still need a dancer.
- [x] Compare a saved style with Auto on the same analysis and seed. The [recovery trial](./docs/playtesting.md#controlled-recovery-trial) changed only the meter 9 minimum gap. It removed 25 landings in Alive and left 7, 8 and 10 identical. All eight evaluation 9s gained recovery, with fewer jumps overall. Keep Auto as the baseline.

- [ ] Dance both versions of the three comparison passages and then the full charts. Use [the pad log](./docs/release.md#check-the-game-and-pad) or a saved bookmark. Rate musical fit, comfortable transitions, recovery, perceived meter and desire to play again. Check the first and last chorus of Alive at 7–10, especially the late 9. Do not raise the 10 based on density alone.
- [ ] Include a steady track, vocal-led track, syncopation, a tempo change and a long song. Add fresh meter 10 examples outside calibration. Keep a final set of recordings out of tuning. Record the game, theme and pad, and finish the outstanding StepMania 5 and ITGmania checks.
- [ ] Turn each reproducible issue into a small regression case. Change one timing or choreography rule at a time. Rerun the paired measurements, test unchanged settings and exclusions, and compare old and new results at the bookmarked time and over a full playthrough.

**Pass when** the player can reproduce a style on another song, compare two versions of a difficult passage, recover an earlier chart, and describe the effect of a change after dancing it. Record improvements and regressions separately. Keep the earlier recommendation when listening and pad evidence do not support the change.

### 7g. Browse local songs and test packs

- [x] Scan the private [Songs folder](./README.md#browse-the-local-song-library) on demand, including subfolders. Search by name, refresh after copying files, and offer a folder picker for static hosting.
- [x] Open an MP3 for generation, preview one song from an exported ZIP or extracted pack, and match editable song and pack projects to the correct audio. Keep saved projects and recordings unchanged on disk.
- [x] Check library browsing at phone width, missing and mismatched audio, protected edits, and the local Phase 7 comparison files. Keep personal library contents out of source and static site builds.

### 7h. Vary the free foot during holds

- [x] Generator 4.2 keeps quiet freezes and single taps, adds several taps and jump holds from meter 7, and allows shorter holds inside a longer one from meter 8. Preserve the landing times, the main release and requested recovery. Respect pattern exclusions and two-foot play across BPM changes.
- [x] Count every hold head, show examples in the pattern report and verify independent releases through SSC export, preview and keyboard practice. Saved charts retain their existing steps.
- [ ] Dance the new examples alongside the original Alive charts. Check whether the short releases feel distinct and whether the free foot exits comfortably. Keep the recovery A/B pair unchanged.

### 7i. Follow vocal phrasing

- [x] Generator 4.3 estimates vocal accents locally and favors them in new charts and rerolls. Keep the tempo map independent, fall back to the beat in sparse passages and respect stamina limits. Give songs, packs and presets a Vocal focus control with Auto (8/10), per-meter overrides and the previous rhythm at 0.
- [x] Check the detector on a synthetic track with 32 known offbeat accents over drums. Meter 7 hit 24 on Auto and 8 at 0. Drum-only steps stayed identical. Both settings generated all 42 song and meter combinations across 33 reference recordings at meters 7–9. Median landing rates changed by less than 0.04 per second at each meter. This checks pacing. The recordings have no independent syllable labels.
- [x] Reopen the new Alive project, verify all three bookmarks and exported steps, and reproduce the earlier hold variation charts at Vocal focus 0 on meters 7–10.
- [ ] Sing along to the bookmarked passages and compare with the beat-led charts. Mark any stressed syllable that feels early, late or missing, any instrument that distracts from the vocal, and any awkward break or exit on the pad.

### 7j. Editor navigation and timing checks

- [x] Keep the Pack Name label clear of the focus outline. In Edit arrows, drag up or down beside either edge of the grid to move through the song. Preserve lane edits, hold handles and undo history. Check desktop and touch input across the tempo change and at both ends of the song.
- [x] Investigate the three tempo choices from 7a. On uncertain recordings, compare the first tempo map with one derived from changes across frequency bands. Test a buried pulse with and without a speedup. Recheck all 42 combinations, the browser exports and the saved Alive comparison. See the [timing results](./docs/playtesting.md#timing-recheck).
- [ ] Listen to the six bookmarked loops across three private timing projects. Check the speedup in L'amour et la liberte and the counting rate in NONSTOP I. Compare musical fit on the pad before changing choreography.

## 8. Editor, play and live chart creation

**Status** — Implemented locally with generator 4.4. The starting point is [2985c38](https://github.com/dev0x42/ddr-song-creator/commit/2985c389daa0360950f57e95a773b61d349c8d43), generator 4.3. All 94 tests and the production build passed there. The open Phase 7 listening and pad checks still apply. Checked boxes track implementation. Human acceptance is recorded separately below.

Build one stage at a time. Keep a playable app at each stop. For each stage, record the revision, input, checks run, results and outstanding human checks before moving on. Use the bundled Signal Relay for repeatable tests. Keep personal recordings, generated test files and pad logs local.

| Stage | What you can try at the end |
| --- | --- |
| 8a | Find settings directly above Download and see which meters a change affects. |
| 8b | Reroll a chart or a loop several times, compare and keep just one result. |
| 8c | Try a built-in style on one song or future pack additions. |
| 8d | Compare difficulty trials at normal speed with the current generator. |
| 8e | Watch and edit on one screen. |
| 8f | Play with the keyboard and see misses scroll past the targets. |
| 8g | Practice slower or faster with the original pitch. |
| 8h | Record a replacement passage by playing it. |
| 8i | Export a speed-adjusted song or pack after audio validation. |

Stages 8a–8c can ship individually. Record the 8d baseline before changing any generation rules. Pad ratings can continue while 8e–8h progress. Build the common workspace before routing keys to Play and Create. Prove playback timing before recording at different speeds or rendering audio.

### 8a. Make the main actions predictable

- [x] Replace the diagonal brand mark with a matched **← →** jump. Draw two original, same-colour arrows aligned on one row in the existing badge. Keep the app name readable, hide decorative shapes from screen readers and check the compact header alongside Song Packs and Mute audio.
- [x] Put **Change meters, patterns & timing** immediately above **Download song ZIP** in visual and keyboard order, including when editing a pack entry. Keep Save project and Add to pack or Update pack song available.
- [x] Use the action table below in the settings screen. Derive the label and affected-meter message from the same comparison used to build the preview. Preserve a saved preference change even when the effective values produce identical steps. Avoid an empty comparison or a duplicate return button.

| Situation | Button | Result |
| --- | --- | --- |
| First generation | Generate charts | Build the requested meters. Explain partial failures and allow retry. |
| No draft changes | Back to chart | Resume the same meter and position without advancing any seed. |
| Only preferences changed with no effect on existing charts | Apply settings | Save the new choices and preserve all steps, edits and variation history. |
| Meter selection, effective settings or timing changed | Preview changes | List added, removed and regenerated meters. Timing changes affect the shared grid. Offer Keep new set, Restore previous and set-level Undo. |
| Same settings, another idea wanted | Reroll | On the chart screen, request a new variation of the active meter. Loop Reroll has a smaller scope. |

**Pass when** an edited 7 survives a change to the 9, the no-change path consumes no seed, a meter removal can be restored, and a timing change previews every affected meter. Check the header and controls at 375 px and desktop widths with keyboard and pointer.

### 8b. Reroll repeatedly without committing

- [x] Keep **Reroll** next to **Keep** and **Discard** throughout whole-chart comparison. Show the active meter and whether the player is viewing the original A or proposal B. **Keep** always accepts B, even when viewing A. Make this clear in the label. A/B switches at the current song time.
- [x] Put **Loop Start**, **Loop End**, **Loop Clear** and **Loop Reroll** together. Show the selected times and a separate repeat toggle. Disable unavailable actions with a reason. In a loop comparison keep **Loop Reroll**, **Keep**, **Discard** and A/B in that group. Avoid duplicate decisions elsewhere. Do not hide the group after the first attempt.
- [x] Model comparison scope explicitly in `variations.ts`, `passages.ts` and `editor.ts`. Freeze the original, meter, timing and loop bounds. Generate every new B from A, advancing only this meter's variation counter. Skip identical proposals with a bounded search. Failure leaves the last valid B available. Keep playback, loop, playhead and zoom stable, including when alternating A/B on each pass.
- [x] Preserve notes outside the interval and complete rows with holds crossing either edge. Check feet, pattern exclusions and recovery across both joins. While comparing, resolve the proposal before moving bounds, clearing the loop, editing, switching scope or exporting. Keep makes one undoable change. Discard returns to A. Both preserve the marked loop. Loop Clear then removes the range and stops repetition without touching steps.
- [x] **Keep bookmarks.** Retain the existing shortcut, tags, notes, saved ranges and project/pack data. Keep the list collapsed by default, separate from the loop decisions. Preserve the existing changed-chart warning. A bookmark on a discarded B must never silently open a different chart as if it matched. Suppress shortcuts while typing or recording.

**Pass when** the saved timing examples still reopen their loops and three successive whole-chart rerolls and three loop rerolls work without accepting an intermediate result. Exercise A/B during playback, an invalid next attempt, Keep → Undo, Discard and another reroll. Verify notes, holds, seeds and unaffected meters after project reload. Check the ZIP against the accepted events. Repeat across the Signal Relay speedup and a manually edited passage.

### 8c. Include four ready-to-use styles

- [x] Add **Built-in** and **My styles** groups to the shared Styles dialog for songs and pack defaults. Select by stable identity so a personal style with the same name remains accessible. Built-ins work with empty or blocked browser storage. Allow preview, apply, duplicate to a personal copy and JSON export. Only personal copies can be renamed, updated or deleted.
- [x] Use the existing preference format with Follow Recommendations off. Leave unspecified values, including Vocal focus and run limits, on Auto. Preview affected meters and any overrides that would be replaced. Allow Undo. Applying a style changes the draft or future pack additions. Regenerating and accepting steps remains explicit.
- [x] Start with these trial settings. Explain the effect in plain language and show the actual counts after generation. If the target move could not fit, explain the relevant meter, spacing or footwork limit. Never silently raise the meter or force a move.

| Style | Starting sliders | What to check |
| --- | --- | --- |
| Stamina | Streams 10, Jumps 2, Holds 2 | More sustained stepping with fewer interruptions. |
| Jump Around | Jumps 9, Streams 3, Holds 3 | More two-foot accents with varied panel pairs and room to land. |
| Crossover Practice | Crossovers 10, Jumps 2, Holds 2 | Readable alternating entries and exits. Current generation starts crossovers at 7. |
| Workout | Streams 9, Jacks 8, Jumps 6, Drills 6 | Sustained effort with repeat hits and drills. Jacks start at 6 and need enough spacing. |

**Planning check** — With the existing generator, automatic timing and seed 0, all four settings generated all 42 song and meter pairs on 33 local recordings at 7–9. Mean streams went from 4.36 on Auto to 9.17 on Stamina. Mean jumps went from 16.98 to 21.83 on Jump Around. Crossover Practice produced crossovers on 37 charts. Workout produced jacks on 13 and drills on 32. These are starting values for testing.

**Pass when** the shared dialog works on phone and desktop, a built-in copy survives a refresh and round-trip import, and applying or undoing it preserves accepted steps, pending jobs and existing user styles. Repeat the pattern comparison across several seeds and after the difficulty changes. Check the busiest examples on the pad.

### 8d. Bring generated difficulty closer to the selected meter

The review identified two problems. Some charts feel about half a meter easy to play, and the decimal can also read low. Measure each separately at normal speed.

| Evidence at the start of Phase 8 | Interpretation |
| --- | --- |
| Generator 4.3, Auto, seed 0 on the [timing recheck](./docs/playtesting.md#timing-recheck) set | Mean estimates of 5.80, 7.09 and 8.13 at targets 7, 8 and 9 across 24, 10 and 8 distinct song and meter pairs respectively. Each recording gets one vote per meter. These are model outputs. |
| Saved Alive vocal version | Estimates of 6.9, 7.7, 8.7 and 9.4 at 7–10. Long-song fatigue and tempo matter. Earlier versions of the 9 and 10 could already feel taxing. |
| [Published-chart check](./docs/difficulty.md#reference-check) | On 153 authored charts the estimator averaged 0.22 above the published rating, with mean absolute error of 0.64. There were no independent 10s. A blanket +0.5 correction could make this worse. |

- [x] **Baseline.** Extend the local audit in `scripts/playtest.mjs` to report unrounded aggregate error and distribution by requested meter, tempo band and length. Compare the same recordings, timing, seeds and settings. Report failures and counts. Keep the original authored comparison separate. The 33 recordings have informed tuning, so reserve fresh songs, particularly 10s, for the final check.
- [x] **Chart trial.** Freeze the estimator. First try filling missed vocal accents in underactive phrases of 7s. Compare with adding short alternating runs where spacing allows. Change one rule per trial. Measure pace, peak speed, recovery after runs, rapid repeats, jumps and free-foot load. Keep the change that improves fit without tiring the player too early. Then evaluate 8 and 9 separately, checking the final chorus. Keep 10 conservative until fresh evidence arrives. Smoke-test 1–6.
- [x] **Guardrails.** Keep requested meters, pattern exclusions, timing, hold exits, two-foot validation and explicit stamina caps. Preserve intentional styles. Surface a short explanation when the song or settings limit effort. Leave saved charts and unaffected meters intact. Version any changed generation rules.
- [ ] **Estimation trial.** Freeze the charts. Use `scripts/rate.mjs` to compare the estimator with published labels and separately with independent dancer ratings. Review systematic residuals by length, tempo and meter. Adjust weights only where they improve accuracy on fresh examples. Keep the selected meter out of the scoring formula and preserve honest decimals for hand edits.
- [ ] **Pad check.** Try A and B in alternating order with estimates hidden, same rate and adequate rest. Record a personal meter, musical fit and the earliest tiring or awkward moment. Include the first and last choruses of Alive and fresh shorter songs.

**Pass when** the same-seed generation comparison moves the affected groups closer to target, preserves meter ordering and passes all exclusions and stamina checks. For pad acceptance, aim for median signed error within ±0.25 on the affected meters and lower mean absolute error than the baseline, without a new late-song fatigue problem. Report sample sizes, missing 10s and ties. Keep pad acceptance open if ratings are insufficient. A stronger score alone cannot close this stage.

### 8e. Make Edit the default chart workspace

- [x] Replace the Watch/Edit switch and keyboard practice checkbox with one **Edit · Play · Create** selector on editable songs and pack entries. Keep one player, meter selector, playhead, zoom, snap setting and marked range. Use a clearly labeled play/pause transport in all three modes. Offer only available preview and Play actions for the read-only demo and ZIPs.
- [x] Model the mode separately from playback and pending decisions. Route keyboard events to exactly one owner. Text fields, sliders and dialogs retain their keys. Switching modes pauses, releases held keys and preserves position. Never silently discard a take or proposal. Avoid simultaneous set previews, chart proposals and takes.
- [x] In **Edit**, show the snapped grid while paused. During playback scroll the same chart with arrow timing, hold state and loop controls visible. Grabbing the moving grid pauses and anchors the same musical moment. A pause click alone must leave notes unchanged. A drag started in a margin remains navigation. Preserve palette entry, moving, hold handles, hand warnings, snap choices and undo/redo.
- [x] Keep the loop group accessible while editing, playing back and comparing. Preserve valid marks when seeking or changing meter. Recheck bounds after a timing edit and explain a cleared range if it no longer fits. Keep paused, playing and comparison layouts stable, including at narrow widths.

**Pass when** a player can watch, pause, drag the grid, add a jump and a hold, loop it, reroll twice, discard, undo the edit and return to the same song time without switching to a Watch screen. Verify this sequence in a pack entry and a standalone project.

### 8f. Give keyboard practice its own Play mode

- [x] Move judgment, hit/miss counts, keyboard offset, retry and loop practice into **Play**. Keys here never change steps. Track individual note outcomes in `judge.ts` and `practice.ts` so `watch.ts` can distinguish a hit, an unjudged note, a miss and a held or dropped freeze. Pressed lanes alone cannot distinguish these cases.
- [x] Give the lanes enough space above the targets. Hit arrows respond and disappear. An unhit arrow continues smoothly past the target and off the top, including while the late window remains open. Count each miss once. A partly hit jump shows only its missed side continuing. Never pin a missed hold head to a target. Keep a correctly held tail visible through release.
- [x] Preserve the current ±135 ms hit window and release tolerance initially. Ignore key repeat. Reset stale judgments and keys on seek, blur, loop restart, retry, meter change and mode exit. Skip heads in the lead-in or before the start of practice.

**Pass when** browser checks sample the same missed arrow below, above and off the targets. Exercise hits, late hits, partial jumps, unpressed holds and early releases across a loop wrap. Check the demo and an exported ZIP too. Saving afterwards must reproduce the accepted notes exactly.

### 8g. Let the player adjust song speed

- [x] Adjust **75%–125%** in 1% steps, with a one-click 100% reset. Preserve pitch by default so vocals stay in key. Use one playback rate across a song's meters. Show how to return to the original rate.
- [x] Separate **Song speed** from **Correct timing**. The BPM and pin tools fix where beats fall on a recording. Speed changes the music and arrows together. Display both the percentage and effective BPM at the playhead, including through a speedup. At 105%, 120 BPM becomes 126 and 150 becomes 157.5.
- [x] Use one conversion between source seconds and elapsed playback time. Keep notes, hold ends, marked bounds, anchors, project playhead and audio fingerprint in the original coordinates. At rate `r`, one real second advances `r` source seconds. Rebase at the current source position when changing speed. Reschedule music, click track, loop passes and visuals from the same clock. Keep keyboard windows and device offsets in real milliseconds.
- [x] Verify both the Web Audio path for projects and the demo/ZIP preview path. Keep pitch and rate behavior consistent across supported browsers, or clearly disable an unsupported setting. Keep everything local. Preview speed does not change generation seeds, the target meter or the default download. Show a separate estimate at the chosen speed using scaled timing so the impact is visible.

**Pass when** the click, arrows and music stay together through pause, seek, a mid-song rate change, a hold and ten loop wraps at slow, normal and fast settings. Changing the rate and returning to 100% leaves accepted steps and normal exports identical. Check the actual sound of voices and drum hits, along with automated timing.

### 8h. Record one loop in Create

**Select range → Count in → Record → Review → Replay, Save or Revert**

- [x] Accept a range from Edit or set Loop Start and Loop End in Create. Show the chosen meter, duration, snap and recording rate. Enable Record only for a valid nonempty range with no unresolved preview. Lock the range, rate and meter through recording and review. Allow a slower take for learning the rhythm.
- [x] Snapshot the original chart. In a temporary copy, clear only replaceable notes starting at or after Loop Start and before Loop End. Reuse the boundary rules from `section.ts`. Display and protect incoming holds and complete rows with outgoing holds. Preserve every note outside the range, the other meters, metadata, pattern preferences and variation counters.
- [x] Give a short audible and visible count-in, including when the range starts at zero. Play the music and record exactly one pass. Ignore count-in input, OS repeats and keys already held when recording starts until released. Use audio-clock timestamps for presses and releases, independent of animation frames. Display a live preview of captured notes.
- [x] Convert each timestamp to source seconds using the active rate. Compensate for an adjustable recording offset in real milliseconds, separate from practice scoring. Convert through the tempo map and snap to the active 1/16 or 1/32 grid. Group close presses on distinct lanes into one row. Measure each release independently. Try a 35 ms grouping window capped at half a grid row, and a 180 ms hold threshold, as starting points for keyboard testing. A release snapping to the head remains a tap.
- [x] Keep new events inside the loop. If a key stays down at the end, release at the last valid grid point inside it and flag the trim. Flag duplicate hits on one lane or conflicts with protected holds. Never move a note outside the range or overwrite a protected lane. Allow three or four panels with the existing hand warning. Provide paused grid corrections to the draft before saving and block invalid collisions until resolved.
- [x] At the end, stop capture and loop the take for review. **Replay** clears just the temporary take and restarts the count-in. **Save** commits the replacement as one undoable manual edit and returns to Edit with the range selected. **Revert** exits with the original intact. Keep project saving and ZIP download distinct from Save take. An empty or interrupted take must never silently erase steps.
- [x] On blur, device interruption or stop, release inputs and return to review with the incomplete take clearly marked. Guard navigation, new project loads, pack updates and exports until the take is resolved. After Save, update the estimate, counts, warnings and dirty state. Keep the accepted take through single and pack project reload and SSC export.

**Pass when** a timed key sequence across Signal Relay's tempo change reproduces the intended beats at normal and reduced speed. Include a tap, a jump, a long hold, shorter holds on the free foot, a hand step and a held key at the loop edge. Test an empty pass, repeated Replay, blur, Revert, Save → Undo → Redo and an export round trip. Compare protected events and other meters exactly.

### 8i. Offer speed-adjusted song and pack downloads

- [x] Keep **Original speed** as the default. Offer **Export at 105%** with the actual selected percentage, resulting BPM range, duration and estimated effort. Show each song's choice in the pack summary. Use the same rate for all meters in one song. Label changed songs clearly and avoid duplicate folders. Keep the selected SSC meter and slot.
- [x] First prove that a locally bundled audio processor and MP3 encoder can deliver the chosen pitch behavior, acceptable sound, transients and timing. Review licenses and attribution before bundling. The current exporter copies MP3 bytes. Keep that path at 100%. For other rates render a new copy from the original, process one song at a time off the UI thread, allow cancellation and report failures by title. Preserve the source, project fingerprint and accepted notes. Never package mismatched music and steps.
- [x] For rate `r`, multiply every tempo by `r`, divide the source beat-zero time and duration by `r`, and preserve all beat positions, including tempo changes and hold ends. Write SSC offset as the negative of the resulting beat-zero time after accounting for measured processing or encoder delay. Check sample preview times and bounds. Recompute from source on every export to avoid compounding changes.
- [x] Share the rendering and timing path across standalone ZIP and pack output. Verify decode, import, cancellation and retry on a mixed-rate pack. Use a distinct project setting for a deliberate export choice so practicing slowly can never silently slow down a pack. Hold this feature back if audio quality, licensing or synchronization fails. Keep preview and original-speed export usable.

**Pass when** the 105% version of Signal Relay plays its beat-16 change at about 8.095 s (8.500 s at 100%), with the original hold still crossing the same beats. Independently decode the exported audio and compare known markers to SSC times within the project's 30 ms target, including start, changes and end. Check a long vocal song for drift, a mixed-rate pack for unchanged original entries and both games for import and pad sync.

### Phase 8 end-to-end check

- [x] Run `npm test`, `npm run build` and `npm run test:browser` from a clean copy with the bundled demo. Run the private recording suite separately. Verify the source and site inventories exclude personal material. Record memory and responsiveness for a long track and a mixed pack, especially during pitch processing.
- [x] Open a song at 7–10. Apply Jump Around and generate charts. Change only the 9, compare three loop rerolls, keep one and save a bookmark. Practice the loop at 85%, record a replacement, correct a hold, save and reopen the pack. Confirm the saved steps, original audio link and bookmark behavior. Try 105% playback and export both original and faster copies. Verify unchanged meters, audio timing and game selection.
- [x] Update the README, keyboard help, style examples, release checklist and relevant browser tests as each stage ships. Report browser checks, listening tests, game import and pad results separately.


### Phase 8 verification

Local changes on top of 2985c38, generator 4.4. A clean install passed all 101 tests, the production build, the source and site inventory checks and the Chrome suite with Signal Relay. A separate Chrome run exercised Alive and a previously exported ZIP. Browser downloads used isolated temporary copies. Private audio and projects stay out of the source and site inventories.

| Stage | Software evidence |
| --- | --- |
| 8a–8c | Chrome covered settings and project round trips, repeated chart and loop proposals, bookmarks, built-in and personal styles, pack defaults, blocked storage and narrow screens. A failed repeat search leaves the prior proposal available. |
| 8d | On the same 33 recordings and 42 reference pairs, seeds 0–2 gave 126 charts per style with no failures. Mean streams rose from 8.88 on Auto to 14.05 on Stamina. Mean jumps rose from 15.48 to 19.98 on Jump Around. Crossover Practice averaged 6.21 crossovers. Workout averaged 4.91 jacks and 5.75 drills. |
| 8e–8f | Chrome covered the editor, keyboard, pack entries, ZIP playback, grid navigation, 32nds and undo. Rendering tests follow a partial jump above and off the targets. On the live Chrome canvas a missed demo arrow moved from y=99.5 through y=77 past a target at y=86.4, then left the screen. Judgment tests cover late hits, misses and dropped holds in real milliseconds. |
| 8g | Simulated the Web Audio clock at 75%, 100% and 125% through ten wraps per rate, including clicks across the tempo change. A 440 Hz test stayed within 1 Hz at five speeds. Chrome exercised both playback paths. |
| 8h | Recorded across the demo tempo change at 85%. Tested interruption, empty replay, revert, independent holds, hand steps, boundaries, correction, Save, Undo, Redo and persistence. |
| 8i | Chrome generated original and 105% MP3/SSC downloads and a mixed-rate pack, including cancellation and retry. The release check compares the separate LAME module byte for byte with the installed package. |

**Difficulty results.** The new rule adds landings on strong vocal phrases in songs lasting 45–150 seconds at meters 7–9. It keeps recovery phrases and the long-song and meter 10 rules. A broader trial lost jumps on a test chart and was rejected. The estimator stayed fixed. Its authored-chart check on 153 charts still has a mean absolute error of 0.641 and a bias of +0.216. There were no independent 10s. No fresh dancer ratings are available.

| Target | Distinct pairs | 4.3 seed 0 | 4.4 seed 0 | 4.4 seeds 0–2 |
| --- | ---: | ---: | ---: | ---: |
| 7 | 24 | 5.80 | 6.48 | 6.49 |
| 8 | 10 | 7.09 | 7.53 | 7.53 |
| 9 | 8 | 8.13 | 8.34 | 8.35 |

The generated charts still tend to read light. In a separate ordering check across 33 recordings, four meters and three seeds, one 7 and 8 both rounded to 7.5. There were no reversed decimal ratings. These songs informed tuning. Fresh pad ratings are needed before changing estimator weights or adding more sustained effort.

**Audio checks.** FFmpeg independently decoded both original and adjusted MP3s at 12 kHz. Relative to the scaled grid plus 1,105 priming samples at 44.1 kHz, five Signal Relay waveform matches at source times 0.5, 4, 8.5, 12.5 and 14.9 seconds were within 7 ms. Eight matches spanning 3.416–238 seconds of Alive were within 10 ms. On this Mac the 105% Alive preview took roughly 0.35 s to prepare and the ZIP took about 9 s. The browser reported about 200 MB of JS heap after export. The private pack run sampled about 287 MB during generation and 132 MB during original-speed export. These observations depend on hardware and garbage collection.

**Still open.** Listen for pitch and drum artifacts, especially at 75% and 125%. Check both games for import, MP3 decoder offset and pad sync. Compare first and last choruses and rate fresh charts blind on the pad. Automated results cannot establish comfort or musical fit.

## Working practices

| When | What to do |
| --- | --- |
| Before tuning an algorithm | Write down one observable failure and a small input that reproduces it. For timing errors, check the known grid first. For awkward steps, record the preceding phrase so the incoming foot is reproducible. |
| On each code change | Run fast checks for beat/time conversion, serialization, and the behaviors already implemented. Keep one end-to-end fixture test on the real browser download path. Use fixed seeds for reproducible generation and a batch of seeds to evaluate pattern frequencies. |
| After timing or exporter changes | Replay the fixture in StepMania. An exporter and its own parser can agree on the same mistake. The independent beat markers and game import expose that failure. |
| After choreography changes | Compare the changed passage on a pad and listen to its musical cue. Check a held-out song as well. Automate measurable defects and keep timestamped dancer feedback for judgments about flow. |
| At a phase boundary | Record the build revision, input or fixture, environment, checks run, and remaining issues in the change description. If a pass condition fails, fix and rerun that case before building a feature that depends on it. |
