# StepCoda

StepCoda is a free, open-source browser app for making StepMania 5 and ITGmania charts from MP3, OGG or WAV recordings and existing four-panel charts. The player uses one physical four-arrow pad and picks one scale per song and any combination of Classic 1–10 or Modern 1–19 meters. The goal is a song that feels good to sing and dance along to, with recognizable hooks, comfortable foot transitions and time to recover.

Start with the [user guide](docs/guide.md) for controls and file formats. See the [glossary](GLOSSARY.md) and [pattern controls](docs/patterns.md) for terminology.

## Release target

[v0.7.0](https://github.com/dev0x42/StepCoda/releases/tag/v0.7.0) covers Phases 21–25. See the [changelog](CHANGELOG.md) for changes to chart setup, level selection, timing review and playback. [GitHub Pages](https://dev0x42.github.io/StepCoda/) serves the standalone HTML from the latest published release.

Classic 1–10 is the default and uses generator 4.7. Modern 1–19 uses generator 5.2. One scale applies to all charts in a song. A pack may mix scales across songs. A scale change previews a new set. Preserve an explicit Modern scale even if every meter is below 11. Older projects without a scale open as Classic.

Rerolls open [side-by-side comparison](docs/guide.md#reroll-and-compare). Both grids are editable while paused. Recompute differences on both sides and retain only the chosen edits. A successful retry discards both drafts. For edited and imported charts, place the review below **Single view**. Interrupted pans keep their position. Escape during a drag restores its starting position.

## Outstanding playtests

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
- Try **Signal Relay** for the hand-authored demo at meters 4–7. Choose **Generate demo steps** to exercise generation and Record. Its beat zero is at 0.50 s. The left hold spans 4–5 s, with an up tap at 4.50 s. The jump at 8.50 s lands on beat 16 as the tempo changes from 120 to 150 BPM.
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
| Practice and pad setup | `practice.ts`, `judge.ts`, `pad.ts`, `padView.ts`, `calibration.ts` |
| Record | `recorder.ts`, `take.ts` |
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
- **Editing.** Edit is the default. Practice scores keyboard and pad inputs and lets misses scroll past. Use the same snapped color for every head in a row. Apply generated rerolls immediately. Group retries in an open comparison into one undoable version. Choosing either version hides Compare for that meter until a fresh reroll succeeds. Preserve earlier undo entries. During protected review, keep the accepted chart unchanged until explicit approval. Compare at one source time and check locks before restoring a previous version. Preserve other meters, outside notes and holds crossing either loop edge.
- **Beat ranges.** Store ordered, disjoint `[start, end)` ranges in `accepted.locks` by meter. A hold occupies its panel through release. Preserve the complete head row of a crossing hold and all locked rests. Check undo, recording and changes to the chart set. Paste in beats and apply a reviewed result through the meter’s edit history.
- **Inspection.** Loop findings in source seconds through the existing passage player. Use the rolling two-second row count and the same fast runs and recovery delay as effort and stamina. Refresh on edits and undo. Keep inferred preview contacts separate from the original notes used for judging, saving and exporting.
- **Local recovery.** Each changed song has its own browser snapshot under `stepcoda.recovery.v1.`. Validate with the project reader. Keep media bytes, pending comparisons, live takes and undo history out. Keep manual downloads usable when storage fails. Restoring an individual song leaves the pack separate.
- **Practice.** Both input types feed the same judge. Treat buttons independently, reserve axis directions through the release threshold and require a fresh press after reconnecting. Keep device settings under `stepcoda.input.v1.` in local storage. Input offsets are real milliseconds and never change song timing, recording or export. Finalize a loop before scoring its next pass.
- **Record.** Play up to eight beats of lead-in. Record only inside the loop, excluding its end. Show live snapped arrows. Holds need a full beat, with up to ⅛ beat of early release forgiven when the hold fits. Saving an interrupted take replaces only the recorded portion. See [recording rules](docs/guide.md#record-a-loop).
- **Persistence and export.** Reopen accepted notes without regenerating them. Relink project audio by fingerprint. Export one recording and one multi-chart SSC per song. Keep regular difficulty slots distinct for up to five charts. Preserve the original audio format and bytes by default. Shared charts exclude original media by default. Verify linked or included recordings by fingerprint. Explicit speed exports must adjust audio and timing together across all meters.

## Local files and generator checks

The optional `Songs/` library is read-only through Vite dev and preview middleware in `scripts/library.mjs`. Static hosting and portable HTML use browser file selection. Keep personal music, pictures, videos, `Song References/`, projects, test outputs and private packs out of Git and release archives. Only the original Signal Relay MP3 ships. The generator uses aggregate `profiles.json` and `modern.json` and works without the reference collection.

For changes to Classic 8–10, compare the [generator 4.5 results](docs/playtesting.md#generator-45-on-dance-pack-3) using `node scripts/playtest.mjs --pack "/path/to/pack" 0` with FFmpeg. Repeat with seeds 1 and 2. Check short songs in Song References alongside longer pack tracks. Keep the 5–7 paths stable.
