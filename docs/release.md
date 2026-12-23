# Release and playtest guide

Before building, update the version in `package.json`, `package-lock.json`, the [notices](../THIRD-PARTY-NOTICES.txt) and the [encoder guide](encoder.md). Check the [changelog](../CHANGELOG.md) and the link in the app footer against the intended release tag.

## Build from a clean copy

Start from a fresh clone or unpack the source ZIP into an empty folder. Use Node.js 24.12 or newer, npm and desktop Google Chrome. Run the commands in the folder containing `package.json`. The first install needs access to npm or a populated npm cache.

```sh
npm ci
npm run release
```

The release command runs unit tests, builds the site, then drives Chrome against the production build. The site test permits requests only to its temporary loopback server. A separate test opens the portable HTML in an empty folder with Chrome offline, generates demo steps, reopens a saved project, loads an MP3 and exports a speed-adjusted ZIP. It blocks service workers, external DNS resolution and WebSockets, and fails on external requests. It does not change your system network settings.

Local runs open the folder chooser and select a real test directory. On GitHub's Linux runner the browser opens the chooser but Playwright times out transferring a directory. CI sets `STEPCODA_TEST_FILELIST=1` to supply the same files and nested paths through a browser FileList. Both runs exercise the library's change handler, search, relinking and preview. Check native folder selection locally before release.

For an optional full-song check, set `DDR_TEST_TRACK` to the path of a local MP3 when running `npm run test:browser` after the build. The optional `DDR_TEST_ZIP` check expects the Alive fixture with a meter 9 chart.

The original demo is included in the repository. To recreate the fixture, run `python3 scripts/make_fixture.py --ffmpeg /path/to/ffmpeg` with a build that includes libmp3lame.

Check the files in `test-results/` after the default run.

| Playable file | Editable project | Expected result |
| --- | --- | --- |
| Signal Relay.zip | Hand-authored demo in app/src/song.ts | Four charts and a tempo change at beat 16 |
| Review - Mix.zip | Review - Mix.ddr.json | Generated meters 7–10, no jumps, beat 8 pinned and meter 9 rerolled |
| Demo pack.zip | Demo pack.ddrpack.json | Friday Night group with two versions of Signal Relay, three meters each and an edit on one 9 |

Reopen either editable project using `app/public/audio/signal-relay.mp3`. One copy of that recording reconnects both versions in the demo pack. The pack contains two versions to exercise folder naming when titles match. Test outputs are disposable and will be overwritten on the next run.

## Review what ships

For a player who wants to start immediately, share **StepCoda.html** with access to the [app and encoder sources](encoder.md). Open it directly in desktop Chrome. It contains the demo, styles, scripts, worker modules and license notices. The original LAME module is independently replaceable. To substitute a compatible module, replace the base64 value after `data:text/javascript;base64,` in the `portableEncoder` declaration with the base64 of the replacement ES module. Test a speed-adjusted export after replacing it.

The command `npm run portable` builds just the portable copy from the verified static assets. Run `npm run release` to create the HTML file, app source ZIP, static site ZIP and `SHA256SUMS` in `release/`. Build the encoder archive separately before [publishing](#publish-the-browser-app). The source archive contains only the paths in [the release inventory](../scripts/release-files.txt). Add new source files to that list in sorted order. For a Git checkout, compare `git ls-files` with the inventory before pushing. A new dependency or a change to the demo recording requires a review of the notices or expected recording hash. Keep personal audio, charts, project saves, screenshots and exports outside the inventory. Only the three reviewed Signal Relay screenshots belong in the guide. When replacing one, inspect it for personal data and update its SHA-256 in `scripts/release.mjs`.

The site archive contains the contents of `dist/`. Check for the HTML page, script, stylesheet, analysis and speed workers, separate unmodified LAME encoder module, original demo MP3, license and third-party notices. For static hosting, serve this directory over HTTPS. To test the site ZIP without Node.js, extract it into its own empty folder, open a terminal there and run the following command with Python 3.

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Visit [the local site](http://127.0.0.1:4173/) and stop the server with Ctrl+C. The site ZIP needs a web server to load its separate modules. Use the standalone HTML for direct opening. For a manual offline check, disconnect from the internet while leaving the local server running, reload, then generate, edit, save, reopen and export a song and a pack.

To verify the HTML and both app ZIPs on a Mac, run `shasum -a 256 -c SHA256SUMS` inside `release/`. To compare builds, repeat the release command from the same sources with the same toolchain and compare the two checksum files. The archives use fixed timestamps. Browser test downloads and temporary screenshots are excluded.

## Check the upload files

Keep the complete build and its four-entry checksum file in a local folder. Stage the three public downloads and their own `SHA256SUMS` in a separate folder named for the tag, such as `release/v0.7.0/`. Verify the checksums in both folders. Open the staged HTML offline and check that **App and encoder source** points to the intended release tag.

Extract the app source ZIP into an empty folder and run `npm ci` and `npm run release` there. Compare the rebuilt HTML, source ZIP and site ZIP with the original files. Follow the [encoder guide](encoder.md#build-and-replace-the-module) from the extracted encoder ZIP and check its rebuilt module against the one in the site ZIP.

## Publish the browser app

[GitHub Pages](https://dev0x42.github.io/StepCoda/) serves the same HTML as the latest download. The [Pages workflow](../.github/workflows/pages.yml) runs when a regular versioned release is published. It verifies the HTML and both source archives against `SHA256SUMS`, then uploads just the HTML as `index.html`. Pull requests, pushes to main, drafts and prereleases leave the live site alone.

Build the [matching encoder archive](encoder.md#maintainer-checks) after the app build. Check all four entries in `SHA256SUMS`. For the standard release, keep the site ZIP locally and omit its line from the published checksum file. Attach `StepCoda.html`, `stepcoda-<version>-source.zip`, `lamejs-1.2.7-source.zip` and the matching `SHA256SUMS` to the draft. Verify the uploaded files and the target commit before publishing.

After publishing, check the latest download and both source archives while signed out. Verify the downloaded checksums against the reviewed files. For a retry or a change to which release is Latest, run **Actions → Publish StepCoda on GitHub Pages → Run workflow** from `main`. The workflow always reads the current latest release. Confirm that the public page matches the released HTML and can generate and export the demo in a fresh browser.

For a new repository, select GitHub Actions as the Pages source, allow the `main` branch and `v*` tags in the `github-pages` environment, and update the site links for your account.

## Check the game and pad

1. In a separate StepMania 5 test library, extract Signal Relay.zip under `Songs/`. Reload songs and try each of 4, 5, 6 and 7. Check the [timing landmarks](guide.md#listening-and-lane-checks), including the hold and tempo change. Extract Demo pack.zip there too and check both entries in Friday Night. Test the all-ten-meter case separately and record which Edit slots the theme shows.
2. Choose a steady dance song, a vocal-led song, a syncopated song and a recording with tempo drift. Include one full-length song to check fatigue. Keep each MP3 and its project together locally.
3. Generate 7–10 with **Jumps** set to **0**. Check the first verse and last chorus against the click. Watch 7 and practice the chorus of 9 on the keyboard. Try a variation of 9. Save the project at the passage, download the ZIP and check all four meters in the game.
4. Dance the full chart at the chosen meter. Record a timestamp, musical cue, incoming foot and any missed accent, awkward exit or missing recovery. Reopen the project with the matching MP3 and verify the same meter and passage. Retest after an edit. Compare the edited pack passage in StepMania 5 and ITGmania.

5. Use Record at 85% to record across the demo tempo change. Replay, correct a hold, save and undo. Reopen a project and compare the recording with the SSC. Export both a normal song and a 105% version in one pack. Confirm that the original MP3 remains byte-identical. Check the 105% version in both games at the beginning, at beat 16 and in the final phrase. Compare pitch and transients by ear on a longer vocal song.
6. Check that the site inventory verifies the separate encoder against the locked package. Keep the LGPL and GPL texts, attribution and source information in the bundled third-party notices when distributing the site.

Keep a local copy of this table with each playtest. Leave recordings and personal findings out of the source archive.

| Revision and game/theme | Track and meter | Time and cue | Footing, effort and proposed change | Reopen and retest |
| --- | --- | --- | --- | --- |
| | | | | |
