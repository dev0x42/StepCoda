import test from "node:test";
import assert from "node:assert/strict";
import { metadata } from "../app/src/metadata.ts";
import { localSong, packSong } from "../app/src/export.ts";
import { readZip } from "../app/src/readZip.ts";
import {
  fingerprint,
  readProject,
  restoreCharts,
  serializeProject,
} from "../app/src/project.ts";
import { withAnchors } from "../app/src/timing.ts";
import { Variations } from "../app/src/variations.ts";
import { Judge } from "../app/src/judge.ts";

function example() {
  const base = {
    beatZero: 0.5,
    tempos: [
      { beat: 0, bpm: 120 },
      { beat: 8, bpm: 150 },
    ],
  };
  const pins = [{ beat: 12, seconds: 6 }];
  return {
    source: { name: "original.mp3", sha256: "a".repeat(64), duration: 16 },
    metadata: { title: "A - remix", artist: "Example" },
    detected: { timing: base, review: [2] },
    position: 4,
    selected: 9,
    accepted: {
      settings: { base, pins },
      grid: withAnchors(base, pins),
      meters: [9, 10],
      prefs: { Jumps: "Rare" },
      charts: [
        {
          meter: 9,
          seed: 3,
          version: "older-version",
          notes: [
            { beat: 6, lane: 0, foot: 0, endBeat: 9 },
            { beat: 8.25, lane: 2, foot: 1 },
            { beat: 10, lane: 1, foot: 0 },
            { beat: 10, lane: 3, foot: 1 },
          ],
        },
      ],
      failed: [{ meter: 10, seed: 1, reason: "No feasible chart" }],
      seeds: { 9: 5, 10: 1 },
    },
  };
}

test("timing warnings survive project reload and must match a known timestamp and reason", () => {
  const project = example();
  project.detected.reviewReasons = { 2: "gap" };
  assert.deepEqual(readProject(serializeProject(project)).detected, project.detected);
  for (const reasons of [{ 1: "opening" }, { 2: "unknown" }, null, []]) {
    project.detected.reviewReasons = reasons;
    assert.throws(() => readProject(serializeProject(project)));
  }
});

test("projects restore accepted events across versions and resume after discarded seeds", () => {
  const original = example();
  const p = readProject(serializeProject(original));
  const batch = restoreCharts(p.accepted);
  const [chart] = batch.charts;
  assert.equal(chart.version, "older-version");
  assert.equal(chart.counts.Holds, 1);
  assert.equal(chart.counts.Jumps, 1);
  assert.deepEqual(chart.notes, original.accepted.charts[0].notes);
  const exported = readZip(
    packSong(
      batch.charts,
      new Uint8Array([1]),
      localSong("renamed.mp3", p.accepted.grid, p.metadata),
    ),
  );
  assert.deepEqual(exported.timing, original.accepted.grid);
  assert.deepEqual(
    exported.charts[0].notes,
    chart.notes.map(({ foot, ...n }) => n),
  );
  const calls = [];
  const review = new Variations(
    batch,
    (meter, seed) => {
      calls.push([meter, seed]);
      return { charts: [], failed: [{ meter, seed, reason: "Retry" }] };
    },
    p.accepted.seeds,
  );
  assert.deepEqual(calls, []);
  for (const m of [9, 10]) assert.throws(() => review.tryNext(m), /Retry/);
  assert.deepEqual(calls, [
    [9, 6],
    [10, 2],
  ]);
  assert.deepEqual(review.seedState(), { 9: 6, 10: 2 });
});
test("an unfinished timing draft needs no generated notes or selected meters", () => {
  const p = example();
  const { settings, grid } = p.accepted;
  p.draft = { settings, grid, meters: [], prefs: {} };
  delete p.accepted;
  assert.deepEqual(readProject(serializeProject(p)).draft, p.draft);
});
test("damaged or incompatible projects fail before replacing the current work", () => {
  const good = JSON.parse(serializeProject(example()));
  for (const corrupt of [
    (p) => (p.version = 2),
    (p) => (p.source.sha256 = "wrong"),
    (p) => (p.position = 20),
    (p) => (p.selected = 10),
    (p) => (p.accepted.grid.tempos[0].bpm = 99),
    (p) => (p.accepted.settings.pins[0].seconds = 100),
    (p) => (p.accepted.seeds[9] = 2),
    (p) => (p.accepted.prefs.Holds = "Always"),
    (p) => (p.accepted.meters = [9, 9]),
    (p) => (p.accepted.charts[0].notes[1].foot = 0),
    (p) => (p.accepted.charts[0].notes[1].lane = 5),
    (p) => (p.accepted.charts[0].notes[0].endBeat = 5),
    (p) => (p.accepted.charts[0].notes[0].beat = 6.01),
  ]) {
    const copy = structuredClone(good);
    corrupt(copy);
    assert.throws(() => readProject(JSON.stringify(copy)), /Cannot open/);
  }
  assert.throws(() => readProject("{"), /Cannot open/);
});
test("fingerprints use every byte of the original file", async () => {
  const data = new TextEncoder().encode("abc");
  assert.equal(
    await fingerprint(data.buffer),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
});
test("ID3 tags take priority over filenames and unsafe SSC delimiters are removed on export", () => {
  const tag = (key, value) => [
    ...Buffer.from(key),
    0,
    0,
    0,
    1 + Buffer.byteLength(value),
    0,
    0,
    3,
    ...Buffer.from(value),
  ];
  const frames = [...tag("TIT2", "La fête"), ...tag("TPE1", "Owl")];
  const data = new Uint8Array([
    73,
    68,
    51,
    4,
    0,
    0,
    0,
    0,
    0,
    frames.length,
    ...frames,
  ]);
  assert.deepEqual(metadata("test.mp3", data.buffer), {
    title: "La fête",
    artist: "Owl",
  });
  assert.deepEqual(metadata("Title - Fallback.mp3", data.slice(0, 18).buffer), {
    title: "Title",
    artist: "Fallback",
  });
  const v1 = new Uint8Array(128);
  v1.set(Buffer.from("TAGTitle"));
  v1.set(Buffer.from("Artist"), 33);
  assert.deepEqual(metadata("untagged.mp3", v1.buffer), {
    title: "Title",
    artist: "Artist",
  });
  const song = localSong("x.mp3", example().accepted.grid, {
    title: "../My - mix",
    artist: "X;#STOPS:0=10;",
  });
  assert.equal(song.title, "My - mix");
  assert.equal(song.artist, "X STOPS 0=10");
});
test("keyboard calibration compensates early and late hits and preserves skipped holds", () => {
  const grid = { beatZero: 0, tempos: [{ beat: 0, bpm: 60 }] };
  const chart = {
    meter: 7,
    notes: [
      { beat: 1, lane: 0, endBeat: 2 },
      { beat: 1.5, lane: 2 },
    ],
  };
  for (const ms of [-175, 175]) {
    const judge = new Judge(chart, grid, 0, ms);
    judge.press(0, 1 + ms / 1000);
    assert.equal(judge.message, "Hold · On time");
    judge.press(2, 1.5 + ms / 1000);
    judge.release(0, 2 + ms / 1000);
    assert.equal(judge.hit, 2);
    assert.equal(judge.missed, 0);
    const seeking = new Judge(chart, grid, 1.1, ms);
    seeking.advance(1.33 + ms / 1000);
    assert.equal(seeking.missed, 0);
  }
});

test("song and draft settings preserve numeric zero and Auto and reject invalid override data", () => {
  const p = example();
  const prefs = {
    Streams: 0,
    freeFoot: 0,
    Holds: "Often",
    maxRun: 3.25,
    minRecovery: 1,
    overrides: {
      9: { Streams: "Recommended", freeFoot: 10, minRecovery: "Recommended" },
    },
  };
  p.accepted.prefs = prefs;
  const { grid, meters, settings } = p.accepted;
  p.draft = { grid, meters, settings, prefs };
  const saved = readProject(serializeProject(p));
  assert.deepEqual(saved.draft.prefs, prefs);
  assert.deepEqual(saved.accepted.prefs, prefs);
  for (const bad of [
    { Jumps: -1 },
    { Crossovers: 11 },
    { freeFoot: 1.5 },
    { minRecovery: 0 },
    { maxRun: 0.125 },
    { overrides: { 0: {} } },
    { overrides: { 8: { overrides: {} } } },
    { overrides: { 7: { Holds: "10" } } },
  ]) {
    p.accepted.prefs = bad;
    assert.throws(() => readProject(serializeProject(p)), /Cannot open/);
  }
});

test("optional playtest bookmarks survive old project and pack round trips and reject invalid bounds", async () => {
  const { readPack, savePack } = await import("../app/src/pack.ts");
  const original = example();
  assert.equal(readProject(serializeProject(original)).bookmarks, undefined);
  const mark = {
    time: 6,
    range: { start: 5, end: 12 },
    tag: "Too tiring",
    note: "Late chorus",
    meter: 9,
    seed: 3,
    signature: "abcdef00",
  };
  original.bookmarks = [mark];
  assert.deepEqual(readProject(serializeProject(original)).bookmarks, [mark]);
  const pack = readPack(
    savePack({ name: "Original", entries: [{ id: "1", project: original }] }),
  );
  assert.deepEqual(pack.entries[0].project.bookmarks, [mark]);
  for (const patch of [
    { meter: 11 },
    { seed: -1 },
    { signature: 42 },
    { tag: "?" },
    { time: 18 },
    { note: "x".repeat(501) },
    { range: { start: 4, end: 30 } },
    { range: { start: 9, end: 5 } },
  ]) {
    original.bookmarks = [{ ...mark, ...patch }];
    assert.throws(() => readProject(serializeProject(original)));
  }
});

test("section corrections require ordered beats, usable labels and bounded matches", () => {
  const p = example();
  const map = p.accepted.settings.sections = [
    { start: 0, name: "A", group: 0, confidence: 0 },
    { start: 8, name: "Bridge", group: 1, confidence: 0 },
  ];
  assert.deepEqual(readProject(serializeProject(p)).accepted.settings.sections, map);
  for (const invalid of [{ start: 0 }, { start: 80 }, { group: -1 }, { name: " " }, { confidence: 2 }]) {
    const bad = structuredClone(p);
    Object.assign(bad.accepted.settings.sections[1], invalid);
    assert.throws(() => readProject(serializeProject(bad)));
  }
});
