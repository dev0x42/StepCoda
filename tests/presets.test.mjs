import test from "node:test";
import assert from "node:assert/strict";
import {
  exportStyle,
  importStyle,
  makePreset,
  checkName,
  previewStyle,
} from "../app/src/presets.ts";
import { patterns } from "../app/src/patterns.ts";

const prefs = {
  ...Object.fromEntries(patterns.map((k, i) => [k, i])),
  Holds: 10,
  freeFoot: 0,
  vocalFocus: 9,
  maxRun: 3.5,
  minRecovery: 1.25,
  overrides: {
    9: { Jumps: "Recommended", freeFoot: 7, maxRun: "Recommended" },
    10: { Drills: 0 },
  },
};

test("style files round trip all preferences and omit unrelated project fields", () => {
  const source = {
    follow: false,
    prefs: structuredClone(prefs),
    meters: [7, 9],
    seed: 88,
    grid: {},
    source: "private.mp3",
    notes: [1],
  };
  const saved = makePreset(" Sharp ", source);
  source.prefs.overrides[9].freeFoot = 1;
  assert.deepEqual(saved, { name: "Sharp", follow: false, prefs });
  const json = exportStyle({
    ...saved,
    notes: [1],
    source: { sha256: "private" },
  });
  assert.deepEqual(JSON.parse(json), {
    format: "stepcoda-style",
    version: 1,
    ...saved,
  });
  assert.deepEqual(importStyle(json), saved);
  assert.deepEqual(
    importStyle(json.replace("stepcoda-style", "ddr-song-creator-style")),
    saved,
  );
  const shared = makePreset("Auto", { ...saved, follow: true }, false);
  assert(!shared.prefs.overrides);
  assert.deepEqual(importStyle(exportStyle(shared)), shared);
  assert(saved.prefs.overrides);
});

test("style import rejects malformed, oversized, unknown and out-of-range data", () => {
  const base = JSON.parse(
    exportStyle(makePreset("Basic", { follow: false, prefs })),
  );
  for (const patch of [
    { format: "project" },
    { version: 2 },
    { name: " " },
    { name: "x".repeat(65) },
    { name: "a\nb" },
    { follow: 1 },
    { notes: [] },
    { prefs: { Holds: 11 } },
    { prefs: { freeFoot: -1 } },
    { prefs: { vocalFocus: 11 } },
    { prefs: { vocalFocus: "Often" } },
    { prefs: { maxRun: 0.8 } },
    { prefs: { overrides: { 9: { minRecovery: 0 } } } },
    { prefs: { overrides: { 0: {} } } },
    { prefs: { overrides: { 10: { overrides: { 7: {} } } } } },
    { prefs: { source: "private" } },
  ])
    assert.throws(
      () => importStyle(JSON.stringify({ ...base, ...patch })),
      Error,
      JSON.stringify(patch),
    );
  for (const text of ["{", "null", "[]", " ".repeat(32769)])
    assert.throws(() => importStyle(text));
});

test("names are unique, including whitespace, case and equivalent Unicode spellings", () => {
  const saved = makePreset("Café", { follow: true, prefs: {} });
  assert.throws(() => checkName([saved], " CAFE\u0301 "), /already/);
  checkName([saved], "CAFÉ", saved);
  checkName([saved], "Café copy");
});

test("preview distinguishes explicit Auto, zero and Shared, counting only selected effective changes", () => {
  const before = {
    follow: false,
    prefs: {
      Jumps: 0,
      overrides: { 7: { Holds: 10 }, 9: { Jumps: "Recommended" } },
    },
  };
  const after = {
    follow: false,
    prefs: {
      Jumps: 0,
      overrides: {
        8: { Streams: "Recommended" },
        9: { Jumps: 0 },
        10: { maxRun: 2 },
      },
    },
  };
  const { changes, affected } = previewStyle(before, after, [7, 8, 9]);
  assert.deepEqual(affected, [7, 9]);
  assert.deepEqual(
    changes.map((c) => [c.meter, c.from, c.to]),
    [
      [7, "10", "Shared"],
      [8, "Shared", "Auto"],
      [9, "Auto", "0"],
      [10, "Shared", "2 s"],
    ],
  );
  assert.deepEqual(
    previewStyle(before, { ...before, follow: true }, [7, 8, 9]).affected,
    [7, 8],
  );
  assert.deepEqual(
    previewStyle(
      { ...before, follow: true },
      { ...after, follow: true },
      [7, 8, 9],
    ).affected,
    [],
  );
});

test("turning off recommendations previews the dormant values that will become active", () => {
  const current = {
    follow: true,
    prefs: { overrides: { 9: { Holds: 10, maxRun: 3.5 } } },
  };
  const diff = previewStyle(current, { ...current, follow: false }, [7, 8, 9]);
  assert.deepEqual(diff.affected, [9]);
  assert.deepEqual(
    diff.changes.map((c) => [c.from, c.to]),
    [
      ["10 (inactive)", "10"],
      ["3.5 s (inactive)", "3.5 s"],
    ],
  );
});
