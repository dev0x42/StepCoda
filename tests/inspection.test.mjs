import test from "node:test";
import assert from "node:assert/strict";
import { findings, inferFootwork, intensity, reviewLoop } from "../app/src/inspection.ts";
import { effort } from "../app/src/effort.ts";
import { rowsOf } from "../app/src/patterns.ts";
import { song } from "../app/src/song.ts";

const grid = song.timing;
const note = (beat, foot, endBeat) => ({
  beat, foot, lane: foot ? 3 : 0, ...(endBeat ? { endBeat } : {}),
});
const inspect = (notes, style) => findings(rowsOf(notes, grid), grid, style);

test("timeline matches two-second pace, counts jumps once and excludes held time from rest", () => {
  const run = Array.from({ length: 9 }, (_, i) => note(14 + i / 2, i % 2));
  run[8].endBeat = 20;
  const notes = [...run, note(18, 1), note(26, 0)];
  const graph = intensity(rowsOf(notes, grid), grid, 16);
  assert.equal(graph.peak, effort({ meter: 9, notes }, grid).peakTwoSeconds);
  assert.equal(graph.peak, 9);
  assert.equal(graph.at(9.3), 9);
  assert.equal(graph.at(11.3), 0);
  assert.equal(graph.columns[450], 0);
  assert.deepEqual(graph.spans, [
    { kind: "fast", start: 7.5, end: 9.3 },
    { kind: "rest", start: 10.6, end: 12.5 },
  ]);
  const quiet = intensity(rowsOf([note(0, 0), note(4, 0)], grid), grid, 16);
  assert.equal(quiet.peak, 1);
  assert.equal(quiet.at(2.5), 1);
  assert.equal(quiet.at(12), 0);
  assert.deepEqual(quiet.spans, []);
});

test("preview assigns outside feet first, reserves holds through release and labels hands", () => {
  const source = [
    { beat: 0, lane: 1 }, { beat: 0, lane: 3 },
    { beat: 2, lane: 0, endBeat: 4 }, { beat: 3, lane: 1 },
    { beat: 4, lane: 2 }, { beat: 4, lane: 3 }, { beat: 5, lane: 0 },
  ];
  const steps = inferFootwork(source);
  assert.deepEqual(steps.map(n => n.foot), [0, 1, 0, 1, 2, 1, 0]);
  assert.deepEqual(steps.map(({foot, ...n}) => n), source);
  assert.deepEqual(inspect(steps).map(f => f.kind), ["Hand step"]);
});

test("same-foot clusters and hold exits use the actual tempo and stay advisory", () => {
  const notes = [
    note(12, 0, 15.875), note(15, 1), note(15.5, 1), note(15.75, 1),
    note(16.125, 0), note(16.625, 0), note(20, 1),
  ];
  const saved = structuredClone(notes);
  const result = inspect(notes);
  assert.deepEqual(result.map(f => f.kind), ["Same foot", "Hold exit", "Same foot"]);
  assert.match(result[0].detail, /during a hold/);
  assert.equal(result[0].end, 8.375);
  assert.match(result[1].detail, /113 ms/);
  assert.deepEqual(reviewLoop(result[1], 16), { start: 8.4375, end: 9.05 });
  assert.deepEqual(notes, saved);
  assert.deepEqual(inspect([note(0, 0), note(8, 0), note(14, 1, 16), note(16.5, 1)]), []);
});

test("fast runs use per-meter limits and measure rest after the last release", () => {
  const run = Array.from({ length: 8 }, (_, i) => note(16 + i / 2, i % 2));
  assert.deepEqual(inspect(run), []);
  assert.equal(inspect(run, { maxRun: 1 })[0].kind, "Long run");
  run.at(-1).endBeat = 21;
  const notes = [...run, note(22, 0)];
  const result = inspect(notes);
  assert.equal(result[0].kind, "Short recovery");
  assert.match(result[0].detail, /0.40 s free/);
  assert.deepEqual(inspect(notes, { minRecovery: 0.25 }), []);
  assert.deepEqual(reviewLoop(result[0], 11), { start: 8.5, end: 11 });
  assert.equal(reviewLoop(result[0], 6), undefined);
  assert.deepEqual(inspect([note(1, 0), note(1, 1), note(1.25, 1)]), []);
});
