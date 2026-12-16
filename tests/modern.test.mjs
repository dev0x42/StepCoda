import test from "node:test";
import assert from "node:assert/strict";
import { generateCharts } from "../app/src/generate.ts";
import { estimateDifficulty, modernDifficulty } from "../app/src/difficulty.ts";
import { modernProfiles } from "../app/src/scale.ts";
import { chartSlots, packSong, serializeSSC } from "../app/src/export.ts";
import { readZip, readScore } from "../app/src/readZip.ts";
import {
  readProject,
  restoreCharts,
  serializeProject,
} from "../app/src/project.ts";
import { batchProject, readPack, savePack } from "../app/src/pack.ts";

const timing = { beatZero: 0.5, tempos: [{ beat: 0, bpm: 150 }] };
const attacks = Array.from({ length: 994 }, (_, i) => ({
  time: 0.5 + i * 0.1,
  weight: i % 4 ? 0.45 : 1,
}));
const levels = Array.from({ length: 19 }, (_, i) => i + 1);
const generate = (meters, scale, prefs = {}) =>
  generateCharts(timing, attacks, 100, meters, 0, prefs, [], scale);
const modern = generate(levels, "modern");

test("Classic is the unchanged default and target ranges are scale-specific", () => {
  assert.deepEqual(generate([7, 10]), generate([7, 10], "classic"));
  assert.notDeepEqual(generate([7])[0].notes, modern[6].notes);
  for (const [scale, meter] of [
    [undefined, 11],
    ["modern", 20],
    ["modern", 0],
    ["modern", 2.5],
    ["other", 7],
  ])
    assert.throws(() => generate([meter], scale));
});

test("Modern generates distinct playable charts and applies overrides by displayed level", () => {
  assert.deepEqual(
    modern.map((c) => c.meter),
    levels,
  );
  assert.equal(new Set(modern.map((c) => JSON.stringify(c.notes))).size, 19);
  assert.ok(modern.every((c) => c.scale === "modern"));
  for (const [i, c] of modern.entries()) {
    assert.ok(Math.abs(modernDifficulty(c.stats) - c.meter) < 2);
    if (i) assert.ok(c.stats.rowsPerSecond > modern[i - 1].stats.rowsPerSecond);
  }
  const [a, b] = generate([15, 16], "modern", {
    overrides: { 15: { Jumps: 0 } },
  });
  assert.equal(a.counts.Jumps, 0);
  assert.ok(modern[14].counts.Jumps > 0);
  assert.deepEqual(b.notes, modern[15].notes);
  assert.throws(() =>
    generate([19], "modern", { overrides: { 19: { Holds: 11 } } }),
  );
});

test("both estimates depend on the events, independent of label or requested level", () => {
  const notes = modern[11].notes;
  const a = estimateDifficulty({ notes, meter: 2 }, timing);
  const b = estimateDifficulty({ notes, meter: 19, scale: "modern" }, timing);
  assert.equal(a.alternate, b.estimate);
  assert.equal(b.alternate, a.estimate);
  assert.equal(b.referenceCount, 0);
  assert.deepEqual(
    modernProfiles.map((p) => p?.count ?? 0).reduce((a, b) => a + b),
    710,
  );
  for (const [i, profile] of modernProfiles.entries()) {
    if (!profile) continue;
    assert.ok(Object.values(profile).every(Number.isFinite));
    if (i < 17) assert.equal(modernDifficulty(profile), i + 1);
  }
});

test("Modern ZIPs keep all targets including sets entirely below 11", () => {
  for (const charts of [modern, [modern[3], modern[6]]]) {
    const result = readZip(packSong(charts, new Uint8Array([1])));
    assert.deepEqual(
      result.charts,
      charts.map(({ meter, notes }) => ({
        meter,
        scale: "modern",
        notes: notes
          .map(({ foot, ...note }) => note)
          .sort((a, b) => a.beat - b.beat || a.lane - b.lane),
      })),
    );
  }
  assert.equal(chartSlots(modern).filter((slot) => slot === "Edit").length, 14);
  assert.throws(() => chartSlots([modern[1], generate([7])[0]]));
  assert.throws(() =>
    readScore(serializeSSC([modern[18]]).replace("#METER:19;", "#METER:20;")),
  );
});

test("pack jobs, timing review, accepted charts and settings drafts preserve their scale", () => {
  const job = {
    name: "example.mp3",
    sha256: "a".repeat(64),
    meters: [13, 19],
    scale: "modern",
    prefs: {},
  };
  const decode = (review) => ({
    fields: { title: "Track", artist: "Artist" },
    analysis: { timing, attacks, review },
    buffer: { duration: 100 },
  });
  const project = batchProject(job, decode([]));
  const review = batchProject(job, decode([2]));
  const pack = readPack(
    savePack({
      name: "Test",
      entries: [
        { id: "a", job },
        { id: "b", project },
        { id: "c", project: review },
      ],
    }),
  );
  assert.deepEqual(pack.entries[0].job, job);
  assert.equal(pack.entries[2].project.draft.scale, "modern");
  assert.deepEqual(restoreCharts(pack.entries[1].project.accepted).charts, [
    modern[12],
    modern[18],
  ]);
  project.draft = { ...review.draft, meters: [7], scale: undefined };
  const p = readProject(serializeProject(project));
  assert.equal(p.accepted.scale, "modern");
  assert.equal(p.draft.scale, undefined);
  delete p.accepted.scale;
  assert.throws(() => readProject(serializeProject(p)));
});
