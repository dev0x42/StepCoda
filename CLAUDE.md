# StepCoda

StepCoda is a free, open-source browser app for making StepMania 5 and ITGmania charts from MP3, OGG or WAV recordings and existing four-panel charts. The player uses one physical four-arrow pad and picks one scale per song and any combination of Classic 1–10 or Modern 1–19 meters. The goal is a song that feels good to sing and dance along to, with recognizable hooks, comfortable foot transitions and time to recover.

Start with the [user guide](docs/guide.md) for controls and file formats. See the [glossary](GLOSSARY.md) and [dance patterns](ddr-stepmania-patterns.md) for terminology.

## Session handoff and phase plan

This is the living plan. Update this section when a phase changes. Use [release notes](CHANGELOG.md) and Git history for completed work.

- **Published milestone** — Phase 10, Modern difficulty, shipped in [v0.5.0](https://github.com/dev0x42/StepCoda/releases/tag/v0.5.0). Phase 9 covered public launch. [GitHub Pages](https://dev0x42.github.io/StepCoda/) serves the latest published standalone HTML. A push to main alone leaves the site unchanged.
- **Phase 10** — Classic 1–10 remains the default and uses generator 4.5. Modern 1–19 uses generator 5.0 with separate rhythm and effort profiles. Both estimates use the actual steps. A scale change previews a complete replacement. Preserve the accepted set until the player keeps it. Missing scale fields mean Classic. Modern needs an explicit scale even for a set entirely below 11. Packs may mix songs on different scales.
- **Phase 10 verification** — 119 automated tests plus Chrome coverage for projects, pack ZIPs, switching scales and offline use. See [Modern calibration](docs/difficulty.md#modern-119) for reference matching, error measurements and limitations. Generation produced 342 distinct charts across 18 recordings, one per level per song. This leaves physical pad feel and game import to verify.
- **Development milestone** — Phase 11A–D is implemented locally. See [Review song sections](docs/guide.md#review-song-sections). Classic 4.6 and Modern 5.1 favor the first occurrence’s rhythm and foot-relative panels for up to 16 beats on a confident return. Preserve the final four beats for local fills and transitions. Accepted charts stay intact when applying a corrected map. Use the explicit regeneration preview for a fresh set.
- **Phase 11 checks** — Synthetic repeats, unrelated phrases, a quiet bridge, a four-beat pickup, Signal Relay’s tempo change and local full-song comparisons cover both scales. Check the hook transitions and fatigue on a physical pad before drawing conclusions about feel. The local handoff is in `test-results/phase-11/HANDOFF.md` on the development Mac.
- **Phase 12** — Implemented locally. See [Lock a beat range](docs/guide.md#lock-a-beat-range), [Copy and paste arrows](docs/guide.md#copy-and-paste-arrows) and [Recover a song](docs/guide.md#recover-a-song). The local handoff is in `test-results/phase-12/HANDOFF.md`.
- **Phase 12 checks** — 133 unit tests and the full Chrome suite passed. Tests compare locked rows and untouched meters exactly, paste across Signal Relay’s tempo change, undo and reopen the project. Recovery checks cover disk and localhost, missing storage, an unaccepted reroll, relinking and discard in another tab.
- **Phase 13** — Implemented locally. See [Inspect a chart](docs/guide.md#inspect-a-chart) and the local `test-results/phase-13/HANDOFF.md`. Inspector loops, footwork labels and the intensity timeline are advisory. The editor uses chart assignments. Demo and ZIP previews infer contacts for display only.
- **Phase 13 checks** — 137 unit tests and the full Chrome suite passed. On a synthetic tempo-changing track, all 29 meters matched the effort peak and stayed unchanged after inspection. The local Signal Relay practice project covers four loop types including a hold exit across the tempo change.
- **Phase 14** — Implemented locally. See [Set up a dance pad](docs/guide.md#set-up-a-dance-pad) and the local `test-results/phase-14/HANDOFF.md`. Play accepts keyboard-style pads and gamepad buttons or axes. Calibration and live feedback apply only to Play. Physical pad verification is still open.
- **Phase 14 checks** — 143 unit tests and the full Chrome suite passed. Simulated inputs covered opposing panels, a hold with an axis tap, calibration, disconnects, reconnects, focus loss and repeat scoring. The offline build also passed keyboard calibration with gamepad access and settings writes blocked.
- **Phase 15** — Implemented locally. See [Import existing charts](docs/guide.md#import-existing-charts), [Share charts](docs/guide.md#share-charts) and the local `test-results/phase-15/HANDOFF.md`. SM and SSC singles open for editing. MP3, OGG and WAV recordings retain their original bytes at 100%. A `.stepcoda` share includes audio only when explicitly selected.
- **Phase 15 checks** — All 148 unit tests and the full Chrome suite passed. The offline build reopened SM with OGG Opus, SSC with PCM WAV and a chart-only share after rejecting mismatched audio. Compared 695 singles across 187 local files using a synthetic duration. Another 21 files reported stops or duplicate meters. Test actual songs by ear and check exported ZIPs in StepMania 5 and ITGmania.
- **Phase 16** — Implemented locally. See [Rate a chart on a pad](docs/guide.md#rate-a-chart-on-a-pad), [Personal estimates](docs/difficulty.md#personal-estimates) and the local `test-results/phase-16/HANDOFF.md`. Rate or skip before seeing estimates. Three other recordings on the selected scale unlock a personal estimate. A fourth allows checking held-out errors.
- **Phase 16 checks** — All 154 unit tests, Chrome regression tests and offline checks passed. Reference and personal mean absolute errors on held-out songs were 0.629 and 0.598 for 153 Classic charts, and 0.840 and 0.840 for 2,489 Modern charts. These comparisons used authored meters as a proxy. Real personal ratings still need physical pad testing.
- **Phase 17 · Local chart studio** — [Chart settings](docs/guide.md#find-a-chart-tool) expands above the meter selector. Section corrections work directly in the chart. [Rerolls and comparison](docs/guide.md#reroll-and-compare) use per-meter undo history, shared playback and persistent lock bands. Retain review for edited or imported charts and set changes. See `test-results/phase-17/HANDOFF.md`.
- **Phase 18 · Playtest improvements** — [Reroll loop](docs/guide.md#loop-compare-and-bookmark-a-passage) appears with the meter actions. [Customize](docs/guide.md#patterns-and-variations) collapses independently of Follow Recommendations. [Song sections](docs/guide.md#review-song-sections) exposes the name directly. See `test-results/phase-18/HANDOFF.md`.
- **Phase 19 · Loop comparison** — [Reroll loop](docs/guide.md#loop-compare-and-bookmark-a-passage) opens Previous and New at the first marked beat. Retries keep the original on the left and use one undo entry. See `test-results/phase-19/HANDOFF.md`.
- **Phase 20 · Reroll and compare** — Meter and loop rerolls open [Compare](docs/guide.md#reroll-and-compare) with two editable grids. Use previous and Use new hide Compare independently of the meter’s undo history. The three actions glow red with a steady outline for reduced motion. See the local `test-results/phase-20/HANDOFF.md`.
- **Development branch** — Phases 11–20 and the Phase 20 playtest changes are on `codex/song-structure`. All 158 unit tests, the full Chrome suite and offline checks passed. See the local `test-results/phase-20/Session.md` for playtest feedback. Physical pad feedback is still open. Merging into main and publishing a release are separate steps.

## Phase roadmap

### Phase 11 — Song structure detection and intelligent choreography (implemented)

The goal is a chorus that dancers recognize when it comes back. Keep its signature steps, vary the ending when the music changes and give dancers room to recover during quieter passages.

1. **11A · Detect sections.** Start in `app/src/generate.ts`. It already groups eight-beat phrases and reuses motifs for similar accents. Compare sequences of phrases using rhythm, energy and vocal cues. Produce one beat-based section map for all meters, with repeat groups and confidence. Keep generation unchanged for this step.
2. **11B · Review the map.** Show section boundaries on the waveform. Let the player loop a section, adjust its edges and rename it. Use neutral labels like A, B, A when the musical role is uncertain. Save corrections in the project.
3. **11C · Choreograph sections.** Reprise a hook's rhythm and footing across choruses, with small variations in fills and transitions. Favor sung accents, leave space during breakdowns and respect meter, pattern exclusions, stamina limits and holds crossing boundaries. Fall back to existing phrase generation when confidence is low.
4. **11D · Compare.** Test a repeated chorus, a song without repeats and a tempo change. Compare fixed-seed charts against v0.5.0 on both scales. Check the same hook by ear, inspect transitions for awkward feet and measure run lengths and recovery. Keep accepted charts intact until the player approves a replacement.

### Phase 12 — Advanced editing, section locking, copy/paste and autosave (implemented)

Let players lock a section or a custom beat range per meter before rerolling the rest. Add beat-relative copy/paste with a collision preview and one-step undo. Preserve crossing holds and warn before any change that would invalidate a lock. Then add local recovery snapshots with Restore and Discard, keeping manual project downloads available.

**Verify** by locking a hand-edited chorus, regenerating, pasting across a tempo change, undoing and reopening after a reload. Compare locked notes and untouched meters exactly. Test unavailable browser storage and relinking the original audio.

### Phase 13 — Chart quality inspector, footwork visualization and intensity timeline (implemented)

Start with a list of passages worth checking, such as rapid same-foot repeats, awkward hold exits and long runs without recovery. Make each finding open a loop. Show left and right foot assignments, distinguish inferred footing and mark intentional hand steps. Plot effort over song time using the existing effort and stamina measurements.

**Verify** with known patterns and a quiet passage. Check that findings seek to the correct beats across BPM changes and update after edits and undo. Keep suggestions advisory so inspection never rewrites a chart.

### Phase 14 — Physical dance pad support and improved gameplay (implemented locally)

Add a four-panel input test, mapping and latency calibration for keyboard-style and gamepad inputs. Route both through the existing Play judge. Improve feedback for early and late steps, misses, hold releases and repeated practice of a difficult section.

**Verify** with simulated inputs and a physical pad. Test simultaneous left/right, a hold with free-foot taps, disconnects, focus loss and reconnects. Confirm keyboard play still works and input calibration leaves exported timing alone.

### Phase 15 — Existing chart imports, additional audio formats and chart sharing (implemented locally)

Extend the existing ZIP preview into editable four-panel `.sm` and `.ssc` imports. Show unsupported timing or events before accepting an import and let the player identify ambiguous rating scales. Add audio formats incrementally, starting with OGG and WAV. Offer a chart-only sharing file with audio relinking and an explicit choice to include distributable media.

**Verify** by importing, editing, exporting and reopening supported fixtures. Compare note rows, holds, timing and meters. Test unsupported features, mismatched audio and offline use. Inspect a chart-only package for unintended audio, visuals and local paths.

### Phase 16 — Personalized difficulty calibration (implemented locally)

Collect optional local pad ratings and feedback on stamina, speed and technique before revealing the estimate. Show a separate personal estimate alongside the reference estimate. Keep Classic and Modern ratings separate, explain confidence, and let the player export or reset their profile.

**Verify** on songs held out from fitting. Compare prediction error against the shared estimator on each scale. With sparse feedback, show the shared estimate and explain why. Confirm that resetting restores the baseline and that personal ratings never change exported meters or shared charts.

### Phase 17 — Chart studio workflow (implemented locally)

1. **17A · Reroll** generated meters and loops immediately. Check three successive exports and undo each one. Preserve the review bar for hand-edited steps and set previews.
2. **17B · Compare** previous and current charts at the same audio time. Check changed holds, lock boundaries, scrolling and restoration on desktop and phone widths.
3. **17C · Simplify settings** with an expandable heading and direct section edits. Check clean collapse, draft cancellation and reopening saved changes.

### Phase 18 — Phase 17 playtest improvements (implemented locally)

1. **18A · Group rerolls.** Mark a loop and check the meter actions, then clear it. Verify repeated rerolls on edited charts still use the protected review.
2. **18B · Collapse custom controls.** Check the meter, tab and effective settings across closing and reopening. Verify song and pack generation while collapsed.
3. **18C · Rename sections.** Rename a looping passage from the visible field, keep playback and the marked range, cancel a beat edit and reopen the project.

### Phase 19 — Automatic loop comparison (implemented locally)

1. **19A · Preserve the original.** Join each retry against the same chart and reject repeats of either visible version. Verify one undo restores the original and a failed retry preserves both versions.
2. **19B · Compare at the loop start.** Check section and manual marks, Use previous, Use new and Reroll loop. Phase 20 extends comparison to whole-meter rerolls. Preserve saving and undo for generated charts.
3. **19C · Protect edits.** Verify explicit approval for edited and imported steps, Escape, single-view playback, lock bands, keyboard input and phone layout.

### Phase 20 — Phase 19 playtest improvements (implemented)

1. **20A · Finish the comparison.** Check both choices with earlier undo history. Switch meters, carry unchanged charts through settings and verify a failed reroll leaves the choice intact.
2. **20B · Highlight the choices.** Check three distinct button colors and a slow red pulse on generated and protected comparisons. Keep the labels and colors with reduced motion enabled. Verify desktop and phone widths.

3. **Playtest follow-up · Compare meters and edit both grids.** Preserve the original baseline through retries. Use beat-aligned grids while paused. Pan in the outer and center margins. Track edits separately, recompute rings on both sides, keep only the chosen version and clear both drafts on a successful retry.
4. **Reroll review placement.** On edited and imported charts, show both meter and loop reviews directly below **Single view** in the player. Check its position on desktop and phone, including retries. Return the choices to the top of the editor in single view.
5. **Panning in Edit and Compare.** Check small drags from beat zero, rapid drags around a tempo change and reversing direction at either boundary. Losing pointer capture should keep the last position. Escape should restore the starting position.

## Outstanding Phase 10 playtests

1. **Compare on a pad.** Start with familiar songs. Play Classic 7–10 and Modern 10, 11, 13 and 15 at original speed. Record scale, meter, seed, time, fatigue, vocal alignment and hold exits before checking the estimate. Revisit the [first pad session](docs/playtesting.md#first-pad-session) for late-song recovery.
2. **Investigate outliers.** Modern levels 1, 18 and 19 use extrapolation. Slow songs can land well below the hardest targets. Check original charts with `node scripts/modern.mjs --audit "/path/to/pack"`. Keep fresh evaluation songs separate from tuning data. Compare several seeds and look at sustained runs, recovery and jump load alongside the decimal. Preserve Classic 5–7 behavior.
3. **Check game compatibility.** In StepMania 5 and ITGmania, check a Modern set entirely below 11, one with more than five meters, a mixed pack and a speed-adjusted song. Check Edit slot visibility, exported integers and sync at the start, a tempo change and the end. See the [release guide](docs/release.md).

## Implement new work in phases

1. Read the relevant code, tests and guide. Reproduce the problem or describe the observable behavior the player wants. For a chart issue, capture the song time, scale, meter, seed, speed and preceding steps.
2. Break substantial work into small phases that each deliver a testable behavior. State the scope and how to verify each phase in the conversation. Keep simple fixes to one phase.
3. Implement one phase at a time. Add a regression test, run the relevant checks and fix failures before relying on the change. Verify each phase yourself and continue without waiting for routine sign-off. Ask when a product decision would materially change the result.
4. Finish with the full checks below. Update the relevant guide and this file when the design changes. Summarize what passed and what still needs listening, game import or physical pad testing. Keep completed phase history in Git.

## Run and verify

Use Node.js 24.12 or newer, npm and desktop Google Chrome. Run commands from the repository root.

- Run `npm ci` on a fresh checkout, then `npm run dev`. Use the loopback URL Vite prints.
- Try **Signal Relay** for the hand-authored demo at meters 4–7. Choose **Generate demo steps** to exercise generation and Create. Its beat zero is at 0.50 s. The left hold spans 4–5 s, with an up tap at 4.50 s. The jump at 8.50 s lands on beat 16 as the tempo changes from 120 to 150 BPM.
- Run a focused test with `node --test tests/studio.test.mjs` or the corresponding test file. Run `npm run verify` for unit tests, type checking, production build, inventory checks and the Chrome suite. Rebuild before running `npm run test:browser` separately.
- Run `npm run portable` for the single-file offline build in `release/StepCoda.html`. Keep the browser workers, replaceable encoder, demo audio and notices working from disk. For releases, include both source archives following [the encoder guide](docs/encoder.md). See `scripts/portable.mjs` and `tests/portable-browser.mjs`.
- Browser tests write example downloads to `test-results/`. Use an isolated copy when local playtests could be overwritten. For a distributable build, follow the [release guide](docs/release.md).
- When adding, renaming or removing tracked files, update `scripts/release-files.txt` in sorted order. After staging, `git ls-files | LC_ALL=C sort | diff - scripts/release-files.txt` should print nothing.

## How the app fits together

The UI uses Vite, TypeScript, DOM controls, Canvas and Web Audio. Analysis, generation and export happen in the browser. Source paths below are relative to `app/src/`.

| Area | Start here |
| --- | --- |
| Demo, ZIP preview and opening a song | `main.ts`, `readZip.ts`, `editor.ts`, `../index.html` |
| Editable imports and chart sharing | `simfile.ts`, `importView.ts`, `share.ts`, `transfer.css` |
| Audio, beat detection and corrections | `recording.ts`, `audio.ts`, `analysis.worker.ts`, `analyze.ts`, `vocals.ts`, `timing.ts`, `song.ts` |
| Difficulty scale and level selection | `scale.ts`, `meterPicker.ts`, `difficultyView.ts`, `modern.json`, `profiles.json` |
| Private pad ratings and personal estimates | `ratingView.ts`, `ratings.css`, `ratings.ts`, `personal.ts`, `../../scripts/rate.mjs` |
| Song sections and repeated hooks | `phrases.ts`, `structure.ts`, `structureView.ts`, `generate.ts` |
| Chart generation and effort | `generate.ts`, `customize.ts`, `patterns.ts`, `holds.ts`, `stamina.ts`, `effort.ts`, `difficulty.ts` |
| Settings and saved styles | `preferences.ts`, `presets.ts`, `styleDialog.ts` |
| Edit, rendering and playback | `arrowEditor.ts`, `edit.ts`, `watch.ts`, `rhythm.ts`, `transport.ts` |
| Beat ranges and paste previews | `rangeView.ts`, `locks.ts`, `clipboard.ts`, `editGrid.ts` |
| Chart inspector, footwork and intensity | `inspection.ts`, `inspector.ts`, `watch.ts`, `editGrid.ts`, `effort.ts`, `stamina.ts` |
| Loops, comparisons and bookmarks | `passages.ts`, `section.ts`, `variations.ts`, `comparison.ts`, `reviewBar.ts`, `studio.css` |
| Play and pad setup | `practice.ts`, `judge.ts`, `pad.ts`, `padView.ts`, `calibration.ts` |
| Create | `recorder.ts`, `take.ts` |
| Library, projects and packs | `library.ts`, `project.ts`, `recovery.ts`, `pack.ts`, `packManager.ts` |
| Song banners, backgrounds and timed videos | `visuals.ts`, `visualView.ts` |
| Speed and ZIP downloads | `speed.ts`, `speed.worker.ts`, `stretch.ts`, `export.ts` |

## Design decisions to preserve

- **Timing.** All meters share one tempo map. Notes use beats and lane indices 0–3 in left, down, up, right order. Playback and loop positions use source seconds. Convert with `timeAtBeat` and `beatAtTime` across every BPM change. Use the audio clock for recording. Keep timing corrections separate from playback speed.
- **Musicality.** Favor likely sung accents over an eight-beat phrase, with percussion as the fallback. Vocal cues are acoustic estimates. Listen before assuming a missed accent is a footing problem. Preserve recognizable rhythm across meters and leave breaks in long songs.
- **Song sections.** Section starts are beats. The next start or the recording end determines the exclusive end. Group identity is independent of labels. Projects and packs keep corrections in `settings.sections` for the accepted set and draft separately. Recompute automatic maps from the current grid. The repeat search compares 16-beat windows every four beats and falls back to tempo boundaries beyond 8,192 beats.
- **Generation.** Generate for two feet. Account for occupied panels, free-foot taps and shorter holds inside longer freezes. Allow manual three- or four-panel steps with a warning. Check pattern exclusions across phrase boundaries. Reproduce a failure with a fixed seed and compare several seeds when tuning frequencies.
- **Preferences.** Follow Recommendations, shared choices and per-meter overrides work for songs and packs. For the [nine patterns](docs/patterns.md), Auto follows the profile, 0 forbids a pattern and 1–10 controls how often to try it. Keep freeze activity, run duration and recovery independent. Loading a style leaves accepted steps intact.
- **Difficulty.** Keep the selected integer meter and the [provisional decimal estimate](docs/difficulty.md) separate. Judge effort using real time, tempo, sustained work and recovery. A higher slider setting never changes the target. Evaluate the generator and estimator independently. Keep personal ratings out of generation, projects, song ZIPs and chart sharing. Hold out the entire recording and keep scales separate.
- **Editing.** Edit is the default. Play scores keyboard and pad inputs and lets misses scroll past. Use the same snapped color for every head in a row. Apply generated rerolls immediately. Group retries in an open comparison into one undoable version. Choosing either version hides Compare for that meter until a fresh reroll succeeds. Preserve earlier undo entries. During protected review, keep the accepted chart unchanged until explicit approval. Compare at one source time and check locks before restoring a previous version. Preserve other meters, outside notes and holds crossing either loop edge.
- **Beat ranges.** Store ordered, disjoint `[start, end)` ranges in `accepted.locks` by meter. A hold occupies its panel through release. Preserve the complete head row of a crossing hold and all locked rests. Check undo, recording and changes to the chart set. Paste in beats and apply a reviewed result through the meter’s edit history.
- **Inspection.** Loop findings in source seconds through the existing passage player. Use the rolling two-second row count and the same fast runs and recovery delay as effort and stamina. Refresh on edits and undo. Keep inferred preview contacts separate from the original notes used for judging, saving and exporting.
- **Local recovery.** Each changed song has its own browser snapshot under `stepcoda.recovery.v1.`. Validate with the project reader. Keep media bytes, pending comparisons, live takes and undo history out. Keep manual downloads usable when storage fails. Restoring an individual song leaves the pack separate.
- **Play.** Both input types feed the same judge. Treat buttons independently, reserve axis directions through the release threshold and require a fresh press after reconnecting. Keep device settings under `stepcoda.input.v1.` in local storage. Input offsets are real milliseconds and never change song timing, recording or export. Finalize a loop before scoring its next pass.
- **Create.** Play up to eight beats of lead-in. Record only inside the loop, excluding its end. Show live snapped arrows. Holds need a full beat, with up to ⅛ beat of early release forgiven when the hold fits. Saving an interrupted take replaces only the recorded portion. See [recording rules](docs/guide.md#record-a-loop).
- **Persistence and export.** Reopen accepted notes without regenerating them. Relink project audio by fingerprint. Export one recording and one multi-chart SSC per song. Keep regular difficulty slots distinct for up to five charts. Preserve the original audio format and bytes by default. Shared charts exclude original media by default. Verify linked or included recordings by fingerprint. Explicit speed exports must adjust audio and timing together across all meters.

## Local files and remaining checks

The optional `Songs/` library is read-only through Vite dev and preview middleware in `scripts/library.mjs`. Static hosting and portable HTML use browser file selection. Keep personal music, pictures, videos, `Song References/`, projects, test outputs and private packs out of Git and release archives. Only the original Signal Relay MP3 ships. The generator uses aggregate `profiles.json` and `modern.json` and works without the reference collection.

For changes to Classic 8–10, compare the [generator 4.5 results](docs/playtesting.md#generator-45-on-dance-pack-3) using `node scripts/playtest.mjs --pack "/path/to/pack" 0` with FFmpeg. Repeat with seeds 1 and 2. Check short songs in Song References alongside longer pack tracks. Keep the 5–7 paths stable.
