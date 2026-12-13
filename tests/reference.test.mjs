import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { readReference } from "../scripts/reference.mjs";

test("profiling keeps an entire song out of calibration and handles stops and multiple charts", (t) => {
  const root = mkdtempSync(join(tmpdir(), "ddr-profile-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const track = (name) =>
    "#MUSIC:" +
    name +
    ".mp3;\n#OFFSET:-0.25;\n#BPMS:0=120,2=60;\n#STOPS:2=1;\n";
  const chart = (meter) =>
    "#NOTES:dance-single::Hard:" +
    meter +
    ":0,0,0,0,0:\n2001\n0000\n3000\n0001\n;";
  const heldOut = join(root, "evaluation.sm");
  writeFileSync(heldOut, track("BUMBLE BEE") + chart(7) + chart(8));
  const ref = readReference(heldOut);
  assert.equal(ref.split, "evaluation");
  assert.equal(ref.grid.beatZero, 0.25);
  assert.equal(ref.charts.length, 2);
  assert.equal(ref.charts[0].notes[0].endBeat, 2);
  const training = join(root, "test.sm");
  writeFileSync(training, track("fixture") + chart(3));
  assert.equal(readReference(training).split, "calibration");
  const profiles = JSON.parse(
    execFileSync(process.execPath, ["scripts/profile.mjs", root], {
      stdio: ["ignore", "pipe", "pipe"],
    }),
  );
  assert.deepEqual(Object.keys(profiles), ["3"]);
  assert.equal(profiles[3].rowsPerSecond, 0.667);
  assert.equal(profiles[3].jumpsPerMinute, 20);
});
