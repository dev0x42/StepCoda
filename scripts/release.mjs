import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
import { zipSync } from "fflate";
import { demoSha256 } from "../app/src/song.ts";
import { portableHtml } from "./portable.mjs";

const demo = "audio/signal-relay.mp3";
const notices = ["LICENSE", "THIRD-PARTY-NOTICES.txt"];
const inventory = "scripts/release-files.txt";
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const read = (path) => readFileSync(path, "utf8");
const json = (path) => JSON.parse(read(path));
const pkg = json("package.json");
const encoder = "node_modules/@breezystack/lamejs/dist/lamejs.js";
const encoderHash =
  "1c5f944911ccf2f6e29ab36c2e568363210ab16f50c0d76077060f40ecf91d28";
const upstream = "1fb0ef5fa177413107e2e107d054a9b994e3f79c";
const launchFiles = new Set([
  ".github/ISSUE_TEMPLATE/bug.yml",
  ".github/ISSUE_TEMPLATE/chart.yml",
  ".github/ISSUE_TEMPLATE/feature.yml",
  ".github/dependabot.yml",
  ".github/workflows/pages.yml",
  ".github/workflows/verify.yml",
  "docs/download.svg",
]);
// Only demo captures reviewed for personal data belong in the source ZIP.
const screenshots = new Map([
  ["docs/screenshots/editor.png", "63e17da34d183594998f36f3a6ffe1c6b8c8958e5503b9a171fb05295a1eee2c"],
  ["docs/screenshots/generator.png", "39a8e29106095245a4d9b2d97b46db3981f35df550128823256d01cb4267c831"],
  ["docs/screenshots/packs.png", "3d01f3bbec807b320fb96f2749732a08e4bd53e4acb56c9bf14c4281dedae37d"],
]);

function files(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => {
      assert(entry.isFile(), "Only regular files allowed in " + dir);
      return resolve(entry.parentPath, entry.name)
        .slice(resolve(dir).length + 1)
        .replaceAll("\\", "/");
    })
    .sort();
}

function regular(path) {
  assert.equal(realpathSync(path), resolve(path), "Unexpected link in " + path);
  assert(lstatSync(path).isFile(), "Expected a file at " + path);
  return readFileSync(path);
}

export function checkPublic(root = "app/public") {
  assert.deepEqual(
    files(root),
    [demo],
    "Only the original Signal Relay MP3 belongs in app/public",
  );
  assert.equal(
    sha(regular(root + "/" + demo)),
    demoSha256,
    "Review changes to the bundled demo before release",
  );
}

export function checkSource() {
  checkPublic();
  const paths = read(inventory).trim().split(/\r?\n/);
  assert.deepEqual(
    paths,
    [...new Set(paths)].sort(),
    "Sort the release inventory and remove duplicates",
  );
  for (const path of paths) {
    assert(
      /^[\w./-]+$/.test(path) && !path.startsWith("/") && !path.includes(".."),
      path,
    );
    assert(
      path === "app/public/" + demo ||
        launchFiles.has(path) ||
        screenshots.has(path) ||
        /^(LICENSE|\.gitignore|THIRD-PARTY-NOTICES\.txt|scripts\/release-files\.txt|(?:package(?:-lock)?|tsconfig|app\/src\/(?:profiles|modern))\.json|.+\.(md|html|ts|css|mjs|py))$/.test(
          path,
        ),
      "Review file type for " + path,
    );
    const bytes = regular(path);
    if (screenshots.has(path))
      assert.equal(sha(bytes), screenshots.get(path), "Review screenshot " + path);
  }
  const body = read(notices[1]);
  const lock = json("package-lock.json").packages;
  assert.deepEqual(
    Object.keys(pkg.dependencies),
    ["@breezystack/lamejs", "fflate"],
    "Review new dependencies for attribution",
  );
  for (const name of [
    ...Object.keys(pkg.dependencies),
    ...Object.keys(pkg.devDependencies),
  ]) {
    const version = lock["node_modules/" + name].version;
    assert(
      body.toLowerCase().includes(name.toLowerCase() + " " + version),
      "Update third-party notices for " + name,
    );
  }
  assert(body.includes(read("node_modules/fflate/LICENSE").trim()));
  assert(
    body.includes(
      read("node_modules/vite/LICENSE.md")
        .split("# Licenses of bundled dependencies")[0]
        .trim(),
    ),
  );
  assert.equal(pkg.license, "MIT");
  assert.equal(
    sha(regular(encoder)),
    encoderHash,
    "Review the new encoder and corresponding source",
  );
  for (const item of [
    upstream,
    encoderHash,
    "GNU LESSER GENERAL PUBLIC LICENSE",
    "GNU GENERAL PUBLIC LICENSE",
    "/releases/tag/v" + pkg.version,
  ]) {
    assert(
      body.includes(item),
      "Missing encoder notice or source information: " + item,
    );
  }
  assert(read("LICENSE").includes("StepCoda contributors"));
  return paths;
}

export function checkSite(root = "dist") {
  const paths = files(root);
  const fixed = [demo, "index.html", ...notices];
  const assets = paths.filter((path) => !fixed.includes(path));
  for (const path of fixed) assert(paths.includes(path), "Missing " + path);
  assert.equal(assets.length, 5, "Review unexpected files in the static build");
  for (const pattern of [
    /^assets\/analysis\.worker-[\w-]+\.js$/,
    /^assets\/speed\.worker-[\w-]+\.js$/,
    /^assets\/index-[\w-]+\.js$/,
    /^assets\/index-[\w-]+\.css$/,
    /^assets\/lamejs-[\w-]+\.js$/,
  ])
    assert(
      assets.some((path) => pattern.test(path)),
      "Missing asset " + pattern,
    );
  assert.deepEqual(
    regular(root + "/" + assets.find((p) => p.startsWith("assets/lamejs-"))),
    regular(encoder),
  );
  for (const path of [...notices, demo])
    assert.deepEqual(
      regular(root + "/" + path),
      regular(path === demo ? "app/public/" + demo : path),
      path,
    );
  return paths;
}

// Package only the JS library and its actual build inputs, leaving out
// unrelated Java code, test recordings and example projects.
function packageEncoder(root) {
  checkSource();
  const names = [
    "LICENSE",
    "README.md",
    "package.json",
    "pnpm-lock.yaml",
    "tsconfig.json",
    "type.d.ts",
    "vite.config.ts",
    ...files(resolve(root, "src/js")).map((f) => "src/js/" + f),
  ].sort();
  const hash = createHash("sha256");
  const entries = Object.fromEntries(
    names.map((name) => {
      const bytes = regular(resolve(root, name));
      hash
        .update(name + "\0")
        .update(bytes)
        .update("\0");
      return ["lamejs-1.2.7/" + name, bytes];
    }),
  );
  assert.equal(
    hash.digest("hex"),
    "2a8e8d1073ad52fe1e472461059069a331df92683a0fd7676c66c2f86f18fc6d",
    "Use the reviewed lamejs source at " + upstream,
  );
  assert.equal(
    sha(regular(resolve(root, "dist/lamejs.js"))),
    encoderHash,
    "Rebuild the source with the pinned dependencies",
  );
  entries["lamejs-1.2.7/BUILD.md"] = regular("docs/encoder.md");
  entries["lamejs-1.2.7/THIRD-PARTY-NOTICES.txt"] = regular(
    "THIRD-PARTY-NOTICES.txt",
  );
  const name = "lamejs-1.2.7-source.zip";
  const zip = zipSync(entries, { mtime: new Date(2000, 0, 1), level: 9 });
  mkdirSync("release", { recursive: true });
  writeFileSync("release/" + name, zip);
  const sums = "release/SHA256SUMS";
  const lines = existsSync(sums)
    ? read(sums).split("\n").filter((line) => line && !line.endsWith("  " + name))
    : [];
  lines.push(sha(zip) + "  " + name);
  writeFileSync(sums, lines.join("\n") + "\n");
  console.log(sha(zip) + "  " + name);
}

function writePortable(site) {
  const name = "StepCoda.html";
  const bytes = Buffer.from(portableHtml(site));
  mkdirSync("release", { recursive: true });
  writeFileSync("release/" + name, bytes);
  console.log("Ready to open: release/" + name);
  return sha(bytes) + "  " + name;
}

function packageRelease() {
  const source = checkSource();
  const site = checkSite();
  const base = pkg.name + "-" + pkg.version;
  const sums = [writePortable(site)];
  for (const [kind, paths] of [
    ["source", source],
    ["site", site],
  ]) {
    const name = base + "-" + kind + ".zip";
    const entries = Object.fromEntries(
      paths.map((path) =>
        kind === "source"
          ? [base + "/" + path, regular(path)]
          : [path, regular("dist/" + path)],
      ),
    );
    // Fixed local ZIP fields keep timestamps and checkout location out of the bytes.
    const archive = zipSync(entries, { mtime: new Date(2000, 0, 1), level: 9 });
    writeFileSync("release/" + name, archive);
    sums.push(sha(archive) + "  " + name);
    console.log(name, paths.length, "files", archive.length, "bytes");
  }
  writeFileSync("release/SHA256SUMS", sums.join("\n") + "\n");
}

if (import.meta.main) {
  switch (process.argv[2]) {
    case "check":
      checkSource();
      break;
    case "verify-site":
      for (const path of notices) copyFileSync(path, "dist/" + path);
      checkSite();
      break;
    case "package":
      packageRelease();
      break;
    case "encoder":
      if (!process.argv[3])
        throw new Error("Supply the built lamejs source directory.");
      packageEncoder(process.argv[3]);
      break;
    case "portable":
      writePortable(checkSite());
      break;
    default:
      throw new Error("Use npm run build, npm run portable or npm run release");
  }
}
