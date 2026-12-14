# StepCoda

This is a working local web app for making StepMania 5 and ITGmania charts from full MP3s. The player uses one physical four-arrow pad and picks any combination of classic DDR meters 1–10. The goal is a song that feels good to sing and dance along to, with recognizable hooks, comfortable foot transitions and time to recover.

Start with the [user guide](docs/guide.md) for controls and file formats. See the [glossary](GLOSSARY.md) and [dance patterns](ddr-stepmania-patterns.md) for terminology.

## Implement new work in phases

1. Read the relevant code, tests and guide. Reproduce the problem or describe the observable behavior the player wants. For a chart issue, capture the song time, meter, seed, speed and preceding steps.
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
| Audio, beat detection and corrections | `audio.ts`, `analysis.worker.ts`, `analyze.ts`, `vocals.ts`, `timing.ts`, `song.ts` |
| Chart generation and effort | `generate.ts`, `customize.ts`, `patterns.ts`, `holds.ts`, `stamina.ts`, `effort.ts`, `difficulty.ts` |
| Settings and saved styles | `preferences.ts`, `presets.ts`, `styleDialog.ts` |
| Edit, rendering and playback | `arrowEditor.ts`, `edit.ts`, `watch.ts`, `rhythm.ts`, `transport.ts` |
| Loops, comparisons and bookmarks | `passages.ts`, `section.ts`, `variations.ts` |
| Play and Create | `practice.ts`, `judge.ts`, `recorder.ts`, `take.ts` |
| Library, projects and packs | `library.ts`, `project.ts`, `pack.ts`, `packManager.ts` |
| Song banners, backgrounds and timed videos | `visuals.ts`, `visualView.ts` |
| Speed and ZIP downloads | `speed.ts`, `speed.worker.ts`, `stretch.ts`, `export.ts` |

## Design decisions to preserve

- **Timing.** All meters share one tempo map. Notes use beats and lane indices 0–3 in left, down, up, right order. Playback and loop positions use source seconds. Convert with `timeAtBeat` and `beatAtTime` across every BPM change. Use the audio clock for recording. Keep timing corrections separate from playback speed.
- **Musicality.** Favor likely sung accents over an eight-beat phrase, with percussion as the fallback. Vocal cues are acoustic estimates. Listen before assuming a missed accent is a footing problem. Preserve recognizable rhythm across meters and leave breaks in long songs.
- **Generation.** Generate for two feet. Account for occupied panels, free-foot taps and shorter holds inside longer freezes. Allow manual three- or four-panel steps with a warning. Check pattern exclusions across phrase boundaries. Reproduce a failure with a fixed seed and compare several seeds when tuning frequencies.
- **Preferences.** Follow Recommendations, shared choices and per-meter overrides work for songs and packs. For the [nine patterns](docs/patterns.md), Auto follows the profile, 0 forbids a pattern and 1–10 controls how often to try it. Keep freeze activity, run duration and recovery independent. Loading a style leaves accepted steps intact.
- **Difficulty.** Keep the selected integer meter and the [provisional decimal estimate](docs/difficulty.md) separate. Judge effort using real time, tempo, sustained work and recovery. A higher slider setting never changes the target. Evaluate the generator and estimator independently.
- **Editing.** Edit is the default. Play scores arrow keys and lets misses scroll past. Use the same snapped color for every head in a row. Keep repeated rerolls relative to the accepted chart. Apply a kept change as one undoable edit. Preserve other meters, outside notes and holds crossing either loop edge.
- **Create.** Play up to eight beats of lead-in. Record only inside the loop, excluding its end. Show live snapped arrows. Holds need a full beat, with up to ⅛ beat of early release forgiven when the hold fits. Saving an interrupted take replaces only the recorded portion. See [recording rules](docs/guide.md#record-a-loop).
- **Persistence and export.** Reopen accepted notes without regenerating them. Relink project audio by fingerprint. Export one MP3 and one multi-chart SSC per song. Keep regular difficulty slots distinct for up to five charts. Preserve the original MP3 by default. Explicit speed exports must adjust audio and timing together across all meters.

## Local files and remaining checks

The optional `Songs/` library is read-only through Vite dev and preview middleware in `scripts/library.mjs`. Static hosting and portable HTML use browser file selection. Keep personal music, pictures, videos, `Song References/`, projects, test outputs and private packs out of Git and release archives. Only the original Signal Relay MP3 ships. The generator uses aggregate `profiles.json` and works without the reference collection.

For changes to 8–10, compare the [generator 4.5 results](docs/playtesting.md#generator-45-on-dance-pack-3) using `node scripts/playtest.mjs --pack "/path/to/pack" 0` with FFmpeg. Repeat with seeds 1 and 2. Check short songs in Song References alongside longer pack tracks. Keep the 5–7 paths stable.

Phases 1–8 are implemented. The [harder-chart adjustment](docs/difficulty.md#harder-charts) uses measured effort, independent of the meter label. Keep the before-and-after checks for 5–7 and 8–10 on both reference collections. The main outstanding work is validation on real music and hardware. Start with the [pad comparisons](docs/playtesting.md#first-pad-session), especially late-song fatigue on Alive 9. Check vocal placement, free-foot exits, fresh meter 10 examples and speed-adjusted sync in both games. Rate charts before looking at the estimates. Keep fresh evaluation songs separate from tuning data. Browser checks alone cannot establish musical fit or comfort.
