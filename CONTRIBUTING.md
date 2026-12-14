# Contributing to StepCoda

You can help by describing one awkward transition, testing the demo on a pad, improving the [guide](docs/guide.md) or contributing code. Please follow the [code of conduct](CODE_OF_CONDUCT.md).

## Give feedback without uploading a song

[Choose a report form](https://github.com/dev0x42/StepCoda/issues/new/choose) for a bug, feature idea or chart. For example, "Meter 8, 1:12 at 100% speed, after the left freeze my right foot has to cross twice before the chorus. A beat of rest here would help." Include the exact settings if you changed them. Tell us whether you played on a pad, on a keyboard or watched the preview.

Try **Generate demo steps** with *Signal Relay* to reproduce a problem. Replace song titles and local paths with placeholders. Leave out private files, commercial recordings, third-party charts and exported ZIPs. Use the [security reporting process](SECURITY.md) for sensitive issues.

## Make a change

1. Use a branch in your fork. Explain the behaviour you want to improve. For a large change, propose a few independently testable steps in an issue first.
2. Install Node.js 24.12 or newer and desktop Google Chrome. Run `npm ci` and `npm run dev`. Open the local address Vite prints. No personal song library is required.
3. Add a focused test and try the change with the demo. Run `npm test` for the unit suite. When changing generation, compare the same meter, seed and timing before and after. Evaluate how a chart plays separately from how the estimator scores it. See [playtesting](docs/playtesting.md).
4. Update the relevant guide. Stage only intended files. For new or removed paths update [the release inventory](scripts/release-files.txt). Check with `git ls-files | LC_ALL=C sort | diff - scripts/release-files.txt`. No output means they match. Review any new dependency's license and update the notices.
5. Run `npm run verify` for tests, type checking, the build and browser checks. It overwrites sample files in `test-results/`. Keep your own playtests elsewhere. Describe any checks you couldn't run in the pull request.

Keep the standalone app usable offline. Use synthetic test data or the included demo for fixtures and screenshots. The [source map](CLAUDE.md) and [release guide](docs/release.md) explain the project structure and distribution checks. Submit only contributions you can share under the project's [MIT license](LICENSE).
