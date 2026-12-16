import { audit, measure, overlap, summarize } from "../scripts/playtest.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { auditPack } from "../scripts/rate.mjs";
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
  const report = auditPack(root);
  assert.equal(report.overall.charts, 3);
  assert.equal(report.comparison.middle.charts, 1);
  assert.equal(report.comparison.hard.charts, 1);
  assert.equal(
    report.comparison.hard.baseMAE,
    report.comparison.hard.adjustedMAE,
  );
  assert.equal(new Set(report.rows.map((row) => row.estimate)).size, 1);
  assert.equal(report.byMeter[7].charts, 1);
});

test("pack audit pairs repeated OGG filenames by folder and keeps authored arrows out of generation", (t) => {
  const root = mkdtempSync(join(tmpdir(), "ddr-audit-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const folder of ["One", "Two"]) {
    const dir = join(root, folder);
    mkdirSync(dir);
    writeFileSync(join(dir, "Music.ogg"), "");
    const chart = (meter, rows) =>
      "#NOTES:dance-single::Hard:" + meter + ":0,0,0,0,0:\n" + rows + ";";
    writeFileSync(
      join(dir, "song.sm"),
      "#MUSIC:music.OGG;#BPMS:0=120;" +
        chart(7, "1000\n0001") +
        chart(8, folder === "One" ? "1000\n0001" : "1000\n0100\n0010\n0001"),
    );
  }
  const decode = () => ({
    timing: { beatZero: 0, tempos: [{ beat: 0, bpm: 120 }] },
    duration: 64,
    attacks: Array.from({ length: 256 }, (_, i) => ({
      time: i / 4,
      weight: 1,
    })),
    vocals: [],
  });
  const report = audit(root, undefined, { pack: true, decode, seed: 2 });
  assert.equal(report.seed, 2);
  assert.equal(report.summary[8].songs, 2);
  assert.equal(report.summary[8].auto.compared, 2);
  assert.equal(report.summary[7], undefined);
  const [a, b] = report.results.map((r) => r.pairs[0]);
  assert.notEqual(a.original.rows, b.original.rows);
  assert.equal(a.auto.rows, b.auto.rows);
  assert.equal(a.auto.runSeconds, b.auto.runSeconds);
});

test("paired audit counts distinct landings, measures stops and matches an accent only once", () => {
  const grid = {
    beatZero: 0.5,
    tempos: [
      { beat: 0, bpm: 120 },
      { beat: 2, bpm: 150 },
    ],
  };
  const chart = {
    meter: 8,
    notes: [
      { beat: 0, lane: 0, endBeat: 1 },
      { beat: 0, lane: 1 },
      { beat: 1, lane: 2 },
      { beat: 2, lane: 1 },
      { beat: 2.5, lane: 0 },
      { beat: 3, lane: 1 },
    ],
  };
  const { times, stats } = measure(chart, grid, [{ beat: 1, seconds: 1 }]);
  assert.deepEqual(times, [0.5, 1, 2.5, 2.7, 2.9]);
  assert.equal(stats.rows, 5);
  assert.equal(stats.arrows, 6);
  assert.equal(stats.jumps, 1);
  assert.equal(stats.holds, 1);
  assert.equal(stats.longestStart, 2.5);
  assert(Math.abs(stats.runSeconds - 0.4) < 1e-8);
  assert.deepEqual(overlap([1, 1.05, 2], [1.02, 2.05, 3]), {
    matched: 2,
    extra: 1,
    missed: 1,
  });
});

test("a second chart at the same meter does not double a recording's weight", () => {
  const row = (n) => ({
    rowsPerSecond: n,
    runSeconds: n,
    fastRowShare: 0,
    recovery: 0,
    jumps: n,
    holds: 0,
  });
  const pair = (n) => ({
    meter: 9,
    original: row(n),
    auto: row(4),
    referenceTiming: null,
  });
  const results = [
    { song: "one", pairs: [pair(2), pair(4)] },
    { song: "two", pairs: [pair(7)] },
  ];
  const stats = summarize(results, 9);
  assert.equal(stats.songs, 2);
  assert.equal(stats.charts, 3);
  assert.deepEqual(stats.auto.medians.jumps, { original: 5, generated: 4 });
  assert.equal(stats.referenceTiming.compared, 0);
  assert.equal(summarize(results, 10).auto.medians.holds.generated, null);
  results[0].pairs[0].auto = { failed: "no valid chart" };
  assert.equal(summarize(results, 9).auto.compared, 1);
});

test("a style trial compares Auto and custom on the same successful recordings", () => {
  const row = (n) => ({
    rowsPerSecond: n,
    runSeconds: n,
    fastRowShare: 0,
    recovery: 0,
    jumps: n,
    holds: 0,
  });
  const failed = { failed: "No valid chart" };
  const pair = (auto, trial) => ({ meter: 9, original: row(12), auto, trial });
  const results = [
    { song: "one", pairs: [pair(row(4), row(3)), pair(row(4), row(3))] },
    { song: "two", pairs: [pair(row(8), row(7))] },
    { song: "three", pairs: [pair(row(11), failed)] },
    { song: "four", pairs: [pair(failed, row(2))] },
  ];
  const summary = summarize(results, 9, true);
  assert.equal(summary.auto.compared, 3);
  assert.equal(summary.trial.compared, 2);
  assert.deepEqual(summary.trial.medians.jumps, { auto: 6, trial: 5 });
  assert.equal(summarize(results, 10, true).trial.medians.jumps.auto, null);
  assert.equal(summarize(results, 9).trial, undefined);
});

test("the timestamp and duration of a fast run use the same 350 ms tolerance", () => {
  const chart = {
    meter: 9,
    notes: [0, 1, 2, 3].map((lane, beat) => ({ beat, lane })),
  };
  const { stats } = measure(chart, {
    beatZero: 1,
    tempos: [{ beat: 0, bpm: 60 / 0.3500001 }],
  });
  assert.equal(stats.longestStart, 1);
  assert(stats.runSeconds > 1);
});

test("modern references match single-player difficulty and jump rows, ignoring ambiguous ratings", async (t) => {
  const { matchRatings, summarize, evaluate } = await import("../scripts/modern.mjs");
  const root = mkdtempSync(join(tmpdir(), "modern-reference-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const body = Array(25).fill("1001\n0100\n0010\n0001").join(",\n");
  const song = "#TITLE:Example!;#BPMS:0=120;#NOTES:dance-single::Hard:9::" + body + ";#NOTES:dance-single::Challenge:16::" + body + ";";
  writeFileSync(join(root, "fixture.sm"), song);
  const ratings = [["example", "EXPERT", 13, 100], ["Example", "CHALLENGE", 15, 100]];
  const rows = matchRatings(ratings, [root, root]);
  assert.deepEqual(rows.map(r => r.meter), [13, 15]);
  assert.equal(rows[0].test, rows[1].test);
  assert.equal(matchRatings([...ratings, ["example", "EXPERT", 14, 100]], [root]).length, 1);
  assert.deepEqual(matchRatings([["example", "EXPERT", 13, 125]], [root]), []);
  const audit = matchRatings(null, [root]);
  assert.deepEqual(audit.map(r => r.meter), [9, 16]);
  assert.equal(evaluate(audit).evaluated, 2);
  assert.ok(summarize(audit).every(p => p === null));
});
