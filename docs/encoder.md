# MP3 encoder and source distribution

## What ships

StepCoda uses the unmodified ES module from `@breezystack/lamejs` 1.2.7 for speed-adjusted MP3 exports. The default export preserves the input recording. The module implements [LAME](https://lame.sourceforge.net/) in JavaScript. The library and its use are covered by the [GNU LGPL v3](https://opensource.org/license/lgpl-3-0). The MIT license covers StepCoda's original work. Both the LGPL and [GPL v3](https://choosealicense.com/licenses/gpl-3.0/) texts, credits and links are in the app footer and THIRD-PARTY-NOTICES.txt.

This distribution uses the source and relinking option in LGPL section 4(d)(0) with download access under GPL section 6(d). You may modify the library, use a compatible replacement and reverse engineer to debug those changes. There is no signing key or activation step.

## Get the source

Open the [v0.5.0 release](https://github.com/dev0x42/StepCoda/releases/tag/v0.5.0). The same recipients who can download StepCoda.html can download both archives at no extra charge.

- `stepcoda-0.5.0-source.zip` contains the app source, demo, lockfile, license notices and build scripts.
- `lamejs-1.2.7-source.zip` contains the JavaScript encoder source, package definitions, build files, notices and this guide. The exact [upstream revision](https://github.com/shijinyu/lamejs/tree/1fb0ef5fa177413107e2e107d054a9b994e3f79c) is also available separately. The archive omits the unrelated Java port, sample recordings and examples. Building the encoder requires none of them.

For earlier builds, the [v0.4.0 release](https://github.com/dev0x42/StepCoda/releases/tag/v0.4.0) provides the same encoder source. The module has the same SHA-256 digest in v0.1.0 through v0.5.0. Use the matching Git tag for the application source of each version.

## Build and replace the module

Extract the encoder archive. From its folder containing package.json, use Node.js and the pinned package manager to run

```sh
npx --yes pnpm@8.15.9 install --frozen-lockfile --ignore-scripts
npx --yes pnpm@8.15.9 run build
shasum -a 256 dist/lamejs.js
```

The release review reproduced the unmodified module byte for byte with SHA-256 `1c5f944911ccf2f6e29ab36c2e568363210ab16f50c0d76077060f40ecf91d28`. A modified build will have a different digest. Keep the named Mp3Encoder export and its compatible constructor, encodeBuffer and flush methods.

To use your build in the standalone app, place a copy of StepCoda.html in the encoder folder. Run the following command there to write a new file, preserving the original.

```sh
node --input-type=module <<'JS'
import { readFileSync, writeFileSync } from 'node:fs'
const page = readFileSync('StepCoda.html', 'utf8')
const marker = 'const portableEncoder = "data:text/javascript;base64,'
const start = page.indexOf(marker)
const end = page.indexOf('"', start + marker.length)
if (start < 0 || end < 0) throw new Error('Missing encoder declaration')
const replacement = readFileSync('dist/lamejs.js').toString('base64')
writeFileSync('StepCoda-custom.html', page.slice(0, start + marker.length) + replacement + page.slice(end), {flag:'wx'})
JS
```

Open StepCoda-custom.html in Chrome. Generate demo steps, set song speed to 105%, enable speed export and download the song ZIP. Check playback and timing. For a built static site, replace the separate `assets/lamejs-*.js` file with your module, keeping its deployed filename. Reload with the browser cache cleared. The official release checks verify the distributed bytes at build time. The app imposes no runtime digest check on a replacement.

## Maintainer checks

1. Verify the version and source commit with `npm view @breezystack/lamejs@1.2.7 gitHead license`. Review changes to the source, copyright notices and license before any upgrade.
2. Build the encoder from a clean copy of the pinned revision. Run `npm ci` and `npm run release` from the application repository. Then run `node scripts/release.mjs encoder /absolute/path/to/built/lamejs`. This command checks both the source inputs and the built module before creating the encoder archive.
3. Publish the matching application and encoder source archives beside the HTML. Provide the same source access if you redistribute the HTML or host the static site elsewhere. A link to a private repository will only work for recipients with access. Preserve the notices and update versioned links at each release.
4. Verify the downloaded HTML and archives against the locally reviewed files. Test a replacement module during offline speed export. Keep corresponding sources available alongside each distributed version.

This is an engineering review of the packaging and source access. It does not establish legal clearance for every use or jurisdiction.
