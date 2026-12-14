# DDR Song Creator — application plan

Build an open-source, locally runnable web app that turns full MP3s into playable StepMania 5 songs for one physical four-arrow pad. The player chooses one or more classic DDR meters from 1–10 per song, previews the generated steps, and downloads a single song or a named song pack.

**Release walkthrough.** Choose a song, select 7, 8, 9, and 10, and set Jumps to 0. Listen to the beat click at the first verse and the last chorus. Watch the 7, try the chorus of the 9 with arrow keys, and generate another 9 if the footwork feels awkward. Download once. In StepMania, find one song, select each of the four meters, and hear the same accents land where they did in the browser.

The player experience below reflects the design interview. Algorithms, engineering targets, and build order are proposed starting points to validate during development.

The workflow includes the [Phase 8 player review](./IMPLEMENTATION_PLAN.md#8-editor-play-and-live-chart-creation). See the [README](./README.md) for controls in the current build.

## Player workflow

| Stage | What the player can do | Behavior |
| --- | --- | --- |
| Choose music | Drop or browse for an MP3. Review the title and artist. | Keep the original file on the device. Use available metadata, fall back to the filename, and allow corrections before export. Decode the full track, show progress by stage, and support cancellation. |
| Choose charts | Select any combination of meters 1–10. | Show the numeric meter and familiar difficulty label. Use the reference collection to calibrate each meter. |
| Set preferences | Leave **Follow Recommendations** on, or expand individual pattern controls. | Start with shared defaults. Override individual meters for songs and packs. Reuse personal styles and four starting presets across both screens. |
| Generate | Choose Generate. With reliable timing, open Edit by default. | Analyze the song once and compose each chart against the shared beat grid. If confidence drops in a passage, open the timing check at that passage, let the player audition or correct it, then continue. The click and timing controls are also available on demand. |
| Review | Switch meter, watch in Edit, practice in Play or record a loop in Create. | Regenerating one meter replaces only that chart. Preview changes to settings before accepting them. Reroll a chart or loop repeatedly against the same original. Keep once, discard or undo. Use [beat-snapped loops, section rerolls and bookmarks](./README.md#loop-compare-and-bookmark-a-passage) for focused playtests. |
| Build a pack | Name a pack, add songs, and return to any entry to edit, practice or remove it. | Show the meters and review status for each song. Save the whole pack between sessions. |
| Export | Download a song or the whole pack as one ZIP and extract it into StepMania’s Songs directory. | Include one MP3 and one multi-chart SSC per song. Default to original speed. An explicit speed export pairs rendered audio with adjusted timing. Export the exact variations and edits the player kept. |
| Save and reopen | Save a local project, test the export on a pad, and reopen the project later with the matching MP3. | Restore the accepted steps and timing corrections so the player can revisit the same passage they danced. |

## Rhythm and timing

1. **Decode once.** Keep the original MP3 bytes for export. Decode for playback, derive a lower-rate mono analysis signal, and pass it to a background worker. Web Audio decodes complete files and resamples to the context’s sample rate. Track positions in seconds so sample indices from the two rates never get mixed. [Web Audio decoding](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/decodeAudioData)
2. **Find the pulse and its phase.** Measure changes in energy across frequency bands. Use the spacing of strong onsets to propose several tempos, including half- and double-time candidates. Score each against accent alignment across the song. Estimate the location of beat zero separately. In the BUTTERFLY reference, the display rounds to 135 BPM, the timing uses 134.940 BPM, the offset is −7.353 seconds, and the Beginner chart leaves opening measures empty. These are four distinct pieces of information. [BUTTERFLY simfile](./Song%20References/BUTTERFLY/BUTTERFLY.sm)
3. **Detect timing changes.** Fit a steady grid first and inspect the residual timing error in successive windows. Introduce a tempo segment when a sustained change improves alignment. Thirty of the 208 reference SM files have multiple BPM entries. Some authored changes serve gameplay effects, so compare the proposed grid with the audible pulse before treating a reference segment as ground truth.
4. **Let the player correct the grid.** Offer a global offset nudge, half/double BPM, and editable beat anchors in drifting sections. An anchor pairs a known beat with a position in the recording. Preserve confirmed anchors, fit positive tempo segments between them, and audition the transitions. Highlight regions where the grid remains uncertain. Sparse percussion or a live recording can require manual anchors. Recheck affected charts after a timing change and clearly identify which previews need regeneration.
5. **Find phrases and accents.** Use beat-aligned changes in energy, timbre, and repeated musical material to propose phrase boundaries and recurring hooks. Begin with phrase-length windows when boundaries are ambiguous. Favor likely sung and spoken accents on playable subdivisions by default. Estimate them locally from the recording without transcribing lyrics. Keep the pulse underneath and let percussion lead when vocal cues are sparse. Offer Vocal focus from 0 to 10 for each meter.
6. **Compose an intensity curve.** Plan the dancer’s entrance, verse, build, chorus, break, and finish wherever those sections occur. Give repeated hooks a recognizable rhythm and room for a variation at the end. Leave space during silence. Use the full MP3 even if the last meaningful step precedes a long fade.

## Reference-based difficulty and footwork

The local gallery has 209 song folders and 791 singles charts across 208 SM files and one DWI file. Start the calibration tool with the 788 SM singles. This captures every meter and keeps the initial parser small. The table gives the observed sample sizes, which matter when tuning the extremes. [Song References](./Song%20References/)

| Classic meter | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| SM singles charts | 130 | 36 | 92 | 94 | 104 | 105 | 105 | 80 | 36 | 6 |

Build an offline profiler that reads an optional local reference directory and calculates distributions by meter. Measure steps per active second, peak density over short windows, subdivision mix, longest sustained run, recovery time, jump rate, hold occupancy, and inferred footing. Account for BPM when comparing two eighth-note runs. Hold out entire songs for evaluation so alternate difficulties of the same recording stay together. Ship compact aggregate profiles and a reproducible profiling command. Six examples at meter 10 justify individual pad reviews before setting its difficulty targets.

**Compose rhythm before choosing panels.** For each phrase, pick the important musical accents, add subdivisions within the target meter’s range, and reserve space for recovery. Construct higher meters around the same hook with deliberate variations. For example, a 7 might play the four main chorus accents, an 8 might add a pickup, a 9 might add gallops matching a drum fill, and a 10 might sustain an alternating run into the final accent. This illustrates progression for one phrase. Other phrases can stay identical, especially through a break.

**Rate the full song.** Evaluate peak demand, the duration of hard passages, and the length and placement of recoveries across the recording. On a five-minute 9, a demanding chorus can recur while the verses give the dancer room to recover. If successive choruses push the full-song effort beyond the meter, shorten a run or lighten the approach to a chorus, then play the full chart to reassess it.

**Track both feet across phrase boundaries.** Recommended footwork assumes a screen-facing dancer who prefers to alternate feet. Use deliberate crossovers where the meter and preferences allow them. An occasional same-foot reposition is acceptable when there is time to execute it. Flag forced fast double-steps and exits that leave the dancer facing away. At each event keep a small set of candidate foot placements, including occupied hold panels, time since each foot moved, and the intended exit stance. Reject placements requiring a third contact, impossible overlaps, or a disabled technique. Score the remaining transitions for alternation, travel time, pattern preferences, and entry into the next passage. Carry viable exits forward. If a phrase has no playable continuation, simplify the rhythm or choose another placement. Store intended footing for validation even though the arrows ultimately let the dancer choose their own feet.

**Evaluate the finished chart.** Recompute pattern counts across phrase seams and compare the resulting effort profile with the reference meter. Consider speed, stamina, coordination, and recovery together. BUMBLE BEE has 29 jumps on Medium 5 and nine on Hard 7. Its harder chart uses finer accents, which is why jumps can be disabled across a four-chart set without flattening its progression. If a requested meter cannot be reached with the selected exclusions, report which constraint limited that meter. Keep the successful charts available for preview and export. For a 7/8/9/10 request with three successes, label the download with the three included meters and offer a retry for the 10. A retry uses the current settings. If the player changes shared preferences, identify any accepted charts affected and let the player review replacements before adopting the new set. Keep the previous accepted set recoverable. [BUMBLE BEE simfile](./Song%20References/BUMBLE%20BEE/BUMBLE%20BEE.sm)

## Pattern controls

**Phase 7b.** Follow Recommendations uses the meter profile and phrase. Each of the nine patterns accepts Auto or 0–10. Zero forbids the pattern. Higher levels ask the generator to try it more often where it fits. Holds at 10 on a meter 7 still targets a 7. Count freeze starts separately from steps during freezes. Stream frequency, maximum fast-run duration and minimum recovery after a sustained run are independent choices. The time limits use seconds. Shared defaults and per-meter overrides apply to songs and packs. See the [pattern guide](./docs/patterns.md).

**Phase 7c.** The song editor and pack defaults share a browser library of [named styles](./README.md#save-and-reuse-a-style). Import and export one JSON style at a time. Preview the settings and affected meters before applying a style. Keep the recording, timing, selected meters and steps intact. Each project and queued song stores its own settings.

**Phase 7d.** The [provisional estimate](./docs/difficulty.md) updates with the chart and shows timed examples of what makes it harder or easier. The exported meter and slot stay fixed. See the [Phase 7 implementation sequence](./IMPLEMENTATION_PLAN.md#7-playtesting-and-refinement).

| Control | How to recognize it in the generated chart |
| --- | --- |
| Jumps | Two simultaneous step heads. Check continuing holds separately when counting occupied feet. |
| Holds | One panel has a head and a later release. Reserve its foot for the full duration. Allow the free foot to tap other available panels during the hold, with enough time to move and recover. |
| Streams | A sustained run of closely spaced alternating steps. Measure its duration in beats and the speed required in seconds. |
| Staircases | A contiguous sequence across adjacent positions in the chart’s panel order, including the reverse direction. |
| Triples | An isolated three-step burst with space around it. Three steps inside a long stream do not create an additional burst. |
| Gallops | A short pair on different panels with a longer gap between pairs or before the next accent. |
| Jacks | Closely spaced repeated hits on one panel. Define the time threshold so widely separated taps on the same arrow remain available. |
| Drills | A sustained alternation between two panels at a regular short interval. A passage can qualify as both drill and stream. |
| Crossovers | The intended alternating-foot path steps across the body. With 0 selected, verify a comfortable uncrossed path through the whole passage. |

The [pattern guide](./docs/patterns.md) records the thresholds used by the [executable examples](./tests/patterns.test.mjs). Use the same detectors during generation and final validation. Overlapping patterns honor every exclusion. For example, a sustained drill that qualifies as a stream is ineligible with Streams set to 0. Automatic generation uses two feet. Players can add hand steps in Edit. Authored spins, brackets, rolls and hazards remain future work.

## Browser design and preview

Use a TypeScript web app built with Vite as the starting stack. Keep beat analysis, footwork generation, and SSC serialization independent of the UI so a contributor can run them against fixtures. Start with a rules-based generator and reference-derived profiles. It gives pattern exclusions, individual chart regeneration, and timing corrections behaviors that can be tested directly.

| Shared data | Contents and ownership |
| --- | --- |
| Song and analysis | Source file, editable metadata, duration, onset features, phrase boundaries, beat grid, confidence, and manual anchors. Analyze once per song. |
| Generation settings | Selected meters, shared pattern overrides, generator version, and a separate variation seed per meter. Rerolling the 9 advances only its seed. |
| Chart | Meter, label, ordered beat positions, panel events, hold endpoints, intended footing, and timing/settings revision. Preview and export consume the same accepted chart. |
| Session | Current meter, playhead, previous variation, active job, and reviewed results. Discard obsolete worker responses after a new file, settings change, or cancellation. |
| Song pack | A name and an ordered list of entries. Each entry has a stable ID, its own song project and a link to the matching local audio. A title change keeps the same entry. |

**Edit** opens on the paused grid. Playing scrolls four lanes against the music. Use the audio clock for note position, click scheduling, and seeking. Reconstruct hold state when starting inside a passage. A delayed animation frame should move arrows to the current song position on the next frame. [Web Audio clock](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/currentTime)

**Open ZIP** loads an existing DDR Song Creator export for muted browser review, using the saved notes and timing.

**Play** lets missed arrows travel past the targets and offscreen. It adds arrow-key input and early/on time/late/miss feedback. Judge each key press against the closest eligible note on that lane. Ignore OS key repeat, handle two-key jumps within a defined judgment window, and track key release for holds. Pause and release held input when focus leaves the preview. Keep any device-latency correction local to keyboard judgments so it cannot shift the exported song. Support restarting the current passage and switching between meters at the same playhead position.

**Create** records arrow-key taps, jumps and holds for a selected loop of one meter. Play up to eight beats of music before Loop Start, then capture one pass. Display the snapped colors immediately. A freeze lasts at least one beat. Allow corrections before Save and preserve the unplayed portion if recording stops early. Replay starts a fresh take. Revert restores the original. Preserve crossing holds, other meters and every step outside the loop.

**Song speed** adjusts the whole song from 75% to 125% in 1% increments, with pitch preserved by default and a 100% reset. Keep timing correction independent. Practicing at another speed leaves normal downloads unchanged.

**Resource handling.** Transfer the analysis signal to the worker, release obsolete buffers when replacing a song, and provide a clear recovery message for an unreadable MP3 or insufficient memory. Benchmark a full-length track early. Set supported length and file-size guidance from those measurements. Bundle runtime assets so a local session can generate and export with external network access disabled.

### Save project / Open project

Save a versioned local project file with the source audio fingerprint, title and artist, corrected beat grid and anchors, shared preferences, requested meters, and the exact accepted events for each completed chart. Keep generation seeds and the generator version for subsequent variations. Save the actual events so a change to the generator cannot alter a chart the player already tested.

On open, ask for the MP3 and verify its fingerprint. A renamed copy with identical bytes should work. If a different recording is selected, keep the project intact and prompt for the matching file. Restore the accepted charts directly so Edit, Play and ZIP export use the saved arrows. The StepMania ZIP is the playable song. The project file carries the editable decisions for a later session.

### Editing the grid

Phase 8 combines watching and editing in **Edit**. Grabbing the moving grid pauses at that point. Drag either margin to scroll and work inside the lanes to place steps. Keep the same song position when switching modes. Retain bookmarks in a collapsible list beside the loop controls.

- Drag a new arrow from the palette into a lane, click an empty grid position to add a tap, or drag an existing arrow to change its time or direction. Show a snapped ghost before drop. Select an arrow to remove it with Delete or a visible Remove action. Offer keyboard movements by lane and grid step.
- Select a tap and drag the white handle down to create a hold. Drag the release handle to resize it, or return it to the head to make a tap. Shift+↓ and Shift+↑ adjust the release by a single row.
- Snap to the nearest sixteenth or thirty-second note in musical time using the current tempo map and offset. Draw horizontal guides at every quarter note, with a stronger line on half notes. Use the coarsest matching division for each arrow, counted from the start of a four-beat measure.

| Color | Position | 32nd slots in a four-beat measure, counting from zero |
| --- | --- | --- |
| Red | Half note | 0, 16 |
| Blue | Other quarter note | 8, 24 |
| Yellow | Other eighth note | 4, 12, 20, 28 |
| Green | Other sixteenth note | 2, 6, 10, 14, 18, 22, 26, 30 |
| Purple | Other 32nd note | All odd slots |

Use this palette across Edit, Play and Create. Both panels of a jump share a color. A hold keeps the head color along its entire length.

Label the snapped beat and subdivision as well as showing color. Allow up to four simultaneous heads on distinct panels in manual edits. Warn when a row uses three or four panels, including active holds through their release. Keep the edit and show the count of hand steps for that meter. Reject lane collisions and invalid holds, preserve hold duration on moves, and flag awkward footing. Keep edits scoped to one meter, support undo and redo, and protect accepted edits when regenerating. Save, reopen, preview, and export must all use the edited events.

### Song packs

**Start with one song or several.** Choose **Add to pack** from Edit to put the current project into a new or open pack. Alternatively, choose **New pack**, give it a name such as *Friday Night*, then add saved song projects or select several MP3s. Offer starting meters and pattern preferences for the batch. Each song gets its own copy so changing one song leaves the others alone. The single-song workflow stays available without creating a pack.

**Work through the list.** Show title, artist, available meters, progress and the next action for each song. Process new recordings one at a time. If a song needs timing review or generation fails, flag that entry and continue with the next song. Let the player retry just that entry. Warn about matching audio before adding a second version. Distinct recordings with the same title are valid.

**Edit in place.** Open a song with the same timing tools and Edit, Play and Create modes as a standalone song. **Update pack song** applies its metadata, corrected tempo map, meter choices and kept steps to that entry. Resolve any pending comparison first. On leaving with changes, offer to update the entry, discard changes or stay. Return to the same place in the list. Allow renaming the pack, reordering songs for review, and removing an entry with Undo. Removing a song leaves the original MP3 and separately saved projects untouched.

**Continue later.** **Save pack project** downloads a versioned `.ddrpack.json` containing the name, entry order, last selection and each song's project data, including drafts and audio fingerprints. Keep MP3s separate, as with single-song projects. **Open pack project** restores the list immediately. Let the player select all matching MP3s together in any order. Match by fingerprint, including renamed files, and show which songs still need audio. A missing file leaves the other songs available to edit.

**Download pack ZIP** shows the final song and chart counts, estimated size and any problems by song. Require a name and at least one song. Each entry needs matching audio and at least one accepted chart. Resolve drafts, incomplete meters and pending reviews by editing, explicitly accepting the available charts or removing the song. Never silently omit an entry. Download the complete pack in one file. The saved pack project remains the editable source for the next revision.

## StepMania export

For a speed-adjusted export, render one new audio copy for the chosen song and scale its entire timing map. Keep note and hold beats fixed. Account for MP3 priming in the exported offset. Check the decoded duration before packaging a song or pack. Use the source MP3 unchanged at 100%.

Use one pack folder at the ZIP root. Keep the existing `DDR Song Creator` folder for individual downloads. For a named pack, use the chosen name and one subfolder per song. Extracting `Friday Night.zip` into the game's Songs directory should produce this layout.

```text
Friday Night/
  Alive (Nightmare)/
    music.mp3
    music.ssc
  Signal Relay/
    music.mp3
    music.ssc
```

Preview the final folder names. When cleaned names collide, including case-only differences, append the artist and then a number as needed. Keep the displayed song titles intact. Write song files directly into the archive. Include no nested ZIPs or project files. Explain how to replace a previous installation of the pack so removed or renamed entries do not linger.

Write title, artist, relative music filename, offset, BPM segments, and one dance-single note block per selected meter. Encode taps and paired hold heads/tails on an exact beat grid. Convert the internal beat-zero timestamp to the SSC offset convention in one tested function. Retain enough precision in tempo segments and offset to keep the final chorus aligned. Sanitize user-entered names for both archive paths and SSC fields. Verify that the music reference resolves after extraction. [StepMania SSC format](https://github.com/stepmania/stepmania/wiki/ssc)

Meter and named difficulty are distinct. Keep the player’s 1–10 meter intact. Assign distinct regular slots in order of increasing meter for up to five charts. The default set uses Easy 7, Medium 8, Hard 9 and Challenge 10. Simply Love hides Edit charts from the normal list, so reserve named Edits for selections larger than five and flag those meters in the preview. StepMania can convert ordinary duplicate slots to Edit itself, and its standard difficulty display uses the description for an Edit chart. Test the actual selection screen for 7/8/9/10 and for all ten meters before freezing the export mapping. [Difficulty-slot handling](https://github.com/stepmania/stepmania/blob/5_1-new/src/SongUtil.cpp#L275-L304) · [Chart-row labels](https://github.com/stepmania/stepmania/blob/5_1-new/src/StepsDisplay.cpp#L184-L193)

## Build order and release checks

Use the [implementation plan](./IMPLEMENTATION_PLAN.md) for the task sequence, hands-on checks, and pass conditions for each milestone.

| Milestone | What to build | Evidence to proceed |
| --- | --- | --- |
| 1. Play one exported song | Create an original short MP3 with known beat times, a pickup, a repeated hook, and a tempo change. Hand-author four tiny charts, a minimal Watch preview, and the ZIP writer. | Import on desktop StepMania 5. Select and start each of 7/8/9/10. Compare the opening, tempo transition, and last accent against the browser. Verify hold lengths and panel order. |
| 2. Recover the beat grid | Implement browser analysis, the click track, confidence display, offset controls, and beat anchors. Measure a full-length recording on a documented desktop/browser. | Recover the known fixture tempo and beat positions. As an initial target, keep error within 30 ms on marked beats in the fixture. Audition first/middle/last sections on held-out recordings. Correct a deliberately drifting grid without moving an earlier confirmed anchor. |
| 3. Generate a danceable difficulty ladder | Build the reference profiler, phrase planner, two-foot placement, and per-meter validation. | Play generated singles on a pad. Check that the hook is recognizable, transitions are comfortable, breaks allow recovery, and adjacent high meters feel distinct. Record the song, meter, passage, and issue for each failed playtest. |
| 4. Add preferences and variations | Expose all nine controls, exclusion validation, independent seeds, and settings-change handling. | With all four meters selected, Jumps at 0 yields zero jumps anywhere. Across a fixed set of eligible songs and seeds, 10 produces more occurrences than 2. Rerolling the 9 preserves the other three charts event for event. Undo restores the previous 9. Force the 10 to fail validation and verify the ZIP still contains the three successful meters with all exclusions honored. |
| 5. Complete review and export | Implement Play, seeking, retry, holds and jumps, metadata editing, Save project / Open project, import guidance, and export of accepted variations. | Run the release walkthrough. Test repeated keys, focus loss, seeking into a hold, cancellation, a corrupt file, and all ten meters in one ZIP. Save, close, reopen with the matching MP3, and compare each accepted chart and corrected beat grid with the original. Try a mismatched MP3 and recover by selecting the correct file. Reparse exported charts and compare events and timing with the accepted previews. |
| 5b. Edit arrows | Add arrow placement, dragging, deletion, snapping, subdivision colors, guides, and undo. | Verify all 32 positions on both sides of a tempo change, including jumps and resized holds. Reopen the project and compare edited steps with the export. |
| 5c. Build song packs | Create and rename a pack, queue MP3s, add existing projects, edit or remove entries, save and reopen the pack, and download one ZIP. | Reopen a pack with renamed audio, recover a missing track and verify every exported song against its accepted project. Check the named group in-game. |
| 6. Package for contributors | Provide a local run command, production build, test command, original fixture, and optional local reference-profiling instructions. Include a code license chosen by the maintainer and attribution for bundled dependencies. | A fresh checkout builds and exercises the full fixture workflow without the private gallery or a cloud account. Verify the public package contains only intended assets. Optionally serve the same static build on Cloudflare. [Cloudflare static hosting](https://developers.cloudflare.com/workers/static-assets/) |
| 7. Playtest and refine | Compare against the [baseline](./docs/playtesting.md). Add sliders, saved styles, effort estimates, looped A/B rerolls and bookmarks. | Reopen a saved style on a second recording, verify unchanged steps outside a reroll and check recovery, phrasing and fatigue on the pad. |
| 8. Refine editing and play | Simplify chart and loop actions, add four built-in styles, calibrate difficulty, combine watching and editing, and add Play, Create and song speed. | Verify the [nine stages](./IMPLEMENTATION_PLAN.md#8-editor-play-and-live-chart-creation), including reroll comparisons, keyboard recording, original-speed preservation and adjusted audio sync. |

Use the bundled original song for reproducible timing and import checks. Use the private reference gallery to calibrate the musical and physical feel. For release, record an actual StepMania import and a pad playtest of a full song alongside automated results. Keyboard play can reveal a misplaced accent; only the pad session can tell whether the dancer comes out of a chorus on a comfortable foot.

### Listening and pad acceptance

Use a steady dance track, a vocal-led pop song, a syncopated track, and a recording with tempo drift to exercise different musical decisions. The project owner will also choose personal songs they genuinely want to play once the generator is usable. For each, identify a passage worth dancing, try it in Edit or Play, then dance the full chart at the advertised meter. Include a long song so accumulated fatigue is observable.

| Ask after dancing | What to record for revision |
| --- | --- |
| Could I hear why my feet were doing that? | Note the timestamp, the audible cue, and where the arrows placed the accent. |
| Did an awkward transition break my flow? | Record the meter, incoming foot, offending steps, and where the dancer should be facing on exit. |
| Would I choose to play this again at this meter? | Identify the passage that affected replay value. If the issue is fatigue, record where it accumulated and where recovery would have helped. |

Keep the saved project with each finding. Reopen it with the same MP3 to reproduce the passage, revise the generator, and dance the resulting chart again.
