# StepCoda public beta checklist

Keep the repository and release private until the owner has reviewed the candidate and approved publication. Merging a change, tagging a version, publishing a release and changing repository visibility are separate decisions. The verification workflow only tests code.

## Review in private

- [ ] Read the [front page](../README.md), try the download and check the demo on a fresh browser profile. Review the [release notes](../CHANGELOG.md) and the three issue forms. The latest download continues to serve the last published build during review.
- [ ] Compare all tracked files against [the inventory](../scripts/release-files.txt). Review **all** branches, tags, history, contributor addresses, past releases, issue and PR discussions, Actions logs and artifacts for credentials, personal paths, private songs or third-party media. Ignore rules only affect untracked files.
- [ ] Run the [clean release checks and pad tests](release.md). Check both game imports. Record what still needs real-world testing. Review the three screenshots against the original demo. If replacing one, update its SHA-256 in `scripts/release.mjs` after inspecting it.
- [ ] Check the version in package metadata, in-app source link, notices and [encoder guide](encoder.md). Build the matching encoder archive after the app release build. The encoder command adds its checksum to `release/SHA256SUMS`. Check all four entries. Keep the site archive locally unless distributing the site too.
- [ ] Prepare the beta assets together. For v0.4.0 these are `StepCoda.html`, `stepcoda-0.4.0-source.zip`, `lamejs-1.2.7-source.zip` and `SHA256SUMS`. Provide both sources with the download. Links to the new release tag go live when that release is published.
- [ ] Confirm the owner is ready for the full repository history and all published releases to become public. Stop here until approved.

## After approval

1. Confirm passing checks on the reviewed revision. Finalize the changelog, rebuild from the exact release revision and verify checksums. Publish the reviewed assets together on the matching tag. Keep the earlier sources available. Verify the download button resolves to the intended latest release.
2. Change repository visibility only with explicit approval. Review GitHub's [visibility checklist](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility) first.
3. [Protect main](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) against force pushes and deletion. Require the **Tests, build and offline Chrome** check for pull requests. Avoid requiring a second reviewer while there is one maintainer.
4. [Enable private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/working-with-repository-security-advisories/configuring-private-vulnerability-reporting-for-a-repository). Verify the reporting button, Dependabot alerts and security updates. Review Actions permissions for external contributions.
5. Signed out, open the README, download the HTML and both sources, check hashes, test the offline demo and check the source link in the app. Confirm the issue chooser and security policy are available. Announce the beta only after these checks pass.

## Suggested release description

**StepCoda v0.4.0 — Public Beta**

Make a dance chart from a local MP3 for free. Download **StepCoda.html**, open it in desktop Chrome and choose **Generate demo steps**. Try the editor, play a loop with the arrow keys or record a new passage. No account or server is needed to run the app.

Please tell us how a chart feels on a pad. Include the meter, timestamp, speed and musical cue. Timing detection and decimal difficulty ratings are estimates. Keep your recordings and personal files private.

The app and original demo use the MIT license. The included LAME encoder uses LGPLv3. The application source, encoder source and checksums are available with this download.
