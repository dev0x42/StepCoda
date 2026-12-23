# StepCoda

Turn an MP3, OGG or WAV recording into a four-arrow dance chart for **StepMania 5** or **ITGmania**. Generate a few difficulties, try the chorus on your keyboard and record your own steps where you want the song to feel different.

## [Open StepCoda in your browser →](https://dev0x42.github.io/StepCoda/)

**Free and open source.** Open the app in desktop Chrome. No installation or account needed. Your songs stay on your device.

For offline use, download the single HTML file and open it in Chrome.

[![Download StepCoda.html](docs/download.svg)](https://github.com/dev0x42/StepCoda/releases/latest/download/StepCoda.html)

[Latest release and source files](https://github.com/dev0x42/StepCoda/releases/latest) · [User guide](docs/guide.md) · [What's new](CHANGELOG.md)

## Make your first chart

1. [Open StepCoda](https://dev0x42.github.io/StepCoda/) and choose **Make charts from audio**. Clear recordings open with Classic 7–10 ready to play. If StepCoda flags a passage, [check the beat](docs/guide.md#check-the-beat) before generating. To experiment with the included song, choose **Generate demo steps**.
2. Pick a level under **Viewing** and press **▶ Play**. Check **Levels in ZIP** to see which charts will download. Open **Chart settings** to choose one or several levels on **Classic 1–10** or **Modern 1–19**, then preview and keep your changes.
3. Choose **Download ZIP**, extract it into your game's `Songs/` folder and reload songs. Choose **Save project** as well if you'd like to edit it later. Keep the original recording alongside your project.

![Editing a meter 9 chart for Signal Relay with colour-coded arrows and the 1/16 grid](docs/screenshots/editor.png)

## Make it your own

[Import existing SM or SSC charts](docs/guide.md#import-existing-charts), loop a tricky part, [compare rerolls side by side](docs/guide.md#reroll-and-compare) or record a take with the arrow keys.

| [Patterns and timing](docs/guide.md#patterns-and-variations) | [Song packs](docs/guide.md#build-a-song-pack) |
| --- | --- |
| [![Jump and hold sliders alongside the beat waveform](docs/screenshots/generator.png)](docs/screenshots/generator.png) | [![Friday Night pack with four charts and starting meters for new songs](docs/screenshots/packs.png)](docs/screenshots/packs.png) |
| Set how often you want jumps, freezes and crossovers. Give an easier chart more recovery time or build a stamina workout. | Put several songs in one download. Add a background, banner or video, and save the pack so you can keep working on it. |

The generator gives you a starting point. [Check the timing](docs/guide.md#check-the-beat) at tempo changes and [try the steps on a pad](docs/playtesting.md#first-pad-session). Difficulty estimates are provisional.

## Help improve StepCoda

[Report a bug, suggest a feature or describe an awkward step](https://github.com/dev0x42/StepCoda/issues/new/choose). A timestamp, meter and description of what your feet were doing help more than a song upload. Keep personal and copyrighted media out of reports.

To work on the code, install Node.js 24.12 or newer and run these commands in a source checkout.

```sh
npm ci
npm run dev
```

[Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) · [Build and release](docs/release.md)

## License and music

The [MIT license](LICENSE) covers StepCoda's original code, documentation, *Signal Relay* recording and demo charts. Speed-adjusted MP3 exports use the LGPLv3 LAME encoder. See [source and replacement instructions](docs/encoder.md) and [third-party notices](THIRD-PARTY-NOTICES.txt).

Playable ZIPs contain audio and any selected visuals. Only share material you have permission to distribute. StepCoda is an independent community project with no affiliation with or endorsement by Konami, StepMania or ITGmania.
