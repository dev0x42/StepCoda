import { test } from "node:test";
import assert from "node:assert/strict";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { checkPublic, checkSource, checkSite } from "../scripts/release.mjs";

test("release source lists only the original recording and all ten aggregate profiles", () => {
  const paths = checkSource();
  assert.deepEqual(
    paths.filter((p) => p.endsWith(".mp3")),
    ["app/public/audio/signal-relay.mp3"],
  );
  for (const path of [
    "LICENSE",
    "THIRD-PARTY-NOTICES.txt",
    "app/src/profiles.json",
    "scripts/release-files.txt",
    "package-lock.json",
    "tests/browser.mjs",
  ])
    assert(paths.includes(path));
  const profiles = JSON.parse(readFileSync("app/src/profiles.json", "utf8"));
  assert.equal(Object.keys(profiles).length, 10);
  for (let meter = 1; meter <= 10; meter++) {
    const profile = profiles[meter];
    assert(profile.count > 0 && profile.rowsPerSecond > 0);
    assert(Object.values(profile).every(Number.isFinite));
  }
});

test("public input and site inventory reject extra recordings and saved projects", (t) => {
  const folder = mkdtempSync(join(realpathSync(tmpdir()), "ddr-public-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  mkdirSync(join(folder, "audio"));
  const demo = "audio/signal-relay.mp3";
  const mp3 = join(folder, demo);
  copyFileSync("app/public/" + demo, mp3);
  checkPublic(folder);
  writeFileSync(mp3, "different audio");
  assert.throws(() => checkPublic(folder), /demo/);
  copyFileSync("app/public/" + demo, mp3);
  writeFileSync(join(folder, "audio", "private.mp3"), "");
  assert.throws(() => checkPublic(folder), /original/);
  rmSync(join(folder, "audio", "private.mp3"));
  mkdirSync(join(folder, "assets"));
  for (const name of ["LICENSE", "THIRD-PARTY-NOTICES.txt"])
    copyFileSync(name, join(folder, name));
  for (const path of [
    "index.html",
    "assets/analysis.worker-1.js",
    "assets/speed.worker-2.js",
    "assets/index-2.css",
    "assets/index-3.js",
  ])
    writeFileSync(join(folder, path), "");
  copyFileSync(
    "node_modules/@breezystack/lamejs/dist/lamejs.js",
    join(folder, "assets/lamejs-1.js"),
  );
  checkSite(folder);
  writeFileSync(join(folder, "private.ddrpack.json"), "{}");
  assert.throws(() => checkSite(folder), /unexpected/);
});

test("local documentation links and images resolve inside the source archive", () => {
  const paths = new Set(checkSource());
  for (const path of paths) {
    if (!path.endsWith(".md")) continue;
    const text = readFileSync(path, "utf8");
    for (const [, href] of text.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^https?:/.test(href)) continue;
      const [file, anchor] = href.split("#");
      const target = file ? posix.join(posix.dirname(path), file) : path;
      assert(paths.has(target), path + " links to missing file " + target);
      if (!anchor) continue;
      const headings = readFileSync(target, "utf8").matchAll(/^#+ (.+)$/gm);
      const ids = Array.from(headings, ([, title]) =>
        title.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replaceAll(" ", "-"),
      );
      assert(ids.includes(anchor), path + " links to missing heading " + href);
    }
  }
});
