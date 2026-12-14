import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  copyFileSync,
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
        /^(LICENSE|\.gitignore|THIRD-PARTY-NOTICES\.txt|scripts\/release-files\.txt|(?:package(?:-lock)?|tsconfig|app\/src\/profiles)\.json|.+\.(md|html|ts|css|mjs|py))$/.test(
          path,
        ),
      "Review file type for " + path,
    );
    regular(path);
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
  assert(read("LICENSE").includes("DDR Song Creator contributors"));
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
    regular("node_modules/@breezystack/lamejs/dist/lamejs.js"),
  );
  for (const path of [...notices, demo])
    assert.deepEqual(
      regular(root + "/" + path),
      regular(path === demo ? "app/public/" + demo : path),
      path,
    );
  return paths;
}

function writePortable(site) {
  const name = "DDR Song Creator.html";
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
    case "portable":
      writePortable(checkSite());
      break;
    default:
      throw new Error("Use npm run build, npm run portable or npm run release");
  }
}
