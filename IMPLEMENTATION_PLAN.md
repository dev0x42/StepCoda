# DDR Song Creator implementation plan

**First build target:** open a local webpage, watch four hand-authored charts for one original MP3, download the ZIP, and play each chart in StepMania 5. Using known music and known steps makes an incorrect offset, reversed panel, or missing difficulty diagnosable before automatic generation enters the picture.

Each phase extends the same running app. The [application plan](./PLAN.md) defines the product and the musical intent. Use this document to choose the next piece to build and decide when it works. Phases 1 and 2 are implemented. Phase 3 supports meters 1–10. Phases 4 and 5 are implemented. Phase 5b adds the interactive arrow editor. Phase 5c implements song packs. Phase 6 packages the source and static site for local use. The in-game checks below remain open before release. Browser and file-format checks pass. The Phase 4 pacing changes await a pad comparison. Direct StepMania 5 gameplay verification remains open.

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

## Working practices

| When | What to do |
| --- | --- |
| Before tuning an algorithm | Write down one observable failure and a small input that reproduces it. For timing errors, check the known grid first. For awkward steps, record the preceding phrase so the incoming foot is reproducible. |
| On each code change | Run fast checks for beat/time conversion, serialization, and the behaviors already implemented. Keep one end-to-end fixture test on the real browser download path. Use fixed seeds for reproducible generation and a batch of seeds to evaluate pattern frequencies. |
| After timing or exporter changes | Replay the fixture in StepMania. An exporter and its own parser can agree on the same mistake. The independent beat markers and game import expose that failure. |
| After choreography changes | Compare the changed passage on a pad and listen to its musical cue. Check a held-out song as well. Automate measurable defects and keep timestamped dancer feedback for judgments about flow. |
| At a phase boundary | Record the build revision, input or fixture, environment, checks run, and remaining issues in the change description. If a pass condition fails, fix and rerun that case before building a feature that depends on it. |
