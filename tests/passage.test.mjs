import test from "node:test";
import assert from "node:assert/strict";
import {
  signature,
  leadIn,
  snapTime,
  validPassage,
} from "../app/src/passage.ts";
import { joinSection } from "../app/src/section.ts";
import { describeChart } from "../app/src/project.ts";
import { Variations } from "../app/src/variations.ts";
import { Judge } from "../app/src/judge.ts";

const grid = {
  beatZero: 0,
  tempos: [
    { beat: 0, bpm: 120 },
    { beat: 8, bpm: 150 },
  ],
};
const range = { start: 2, end: 4 };
const step = (beat, lane, foot, endBeat) => ({
  beat,
  lane,
  foot,
  ...(endBeat === undefined ? {} : { endBeat }),
});
const chart = (notes, seed = 0) =>
  describeChart({ notes, seed, meter: 9, version: "4.1" }, grid);
const before = chart([
  step(3, 0, 0, 4.5),
  step(4, 1, 1),
  step(5, 0, 0),
  step(6, 3, 1),
  step(7, 2, 0, 9),
  step(8, 3, 1),
  step(10, 0, 0),
]);
const after = chart(
  [
    step(3, 1, 1),
    step(4, 3, 1),
    step(5, 1, 0),
    step(6, 2, 1),
    step(7, 0, 0),
    step(8, 1, 1),
  ],
  1,
);
test("marks snap in seconds across BPM changes, with bounded lead-in and song end", () => {
  assert.equal(snapTime(grid, 3.95, 5.3), 4);
  assert.equal(snapTime(grid, 4.31, 5.3), 4.4);
  assert.equal(snapTime(grid, 5.3, 5.3), 5.3);
  assert.equal(leadIn({ start: 0.4, end: 4 }), 0);
  assert(!validPassage({ start: 4, end: 3 }, 6));
});
test("a local proposal preserves each crossing hold and both sides, including manual edits", () => {
  const current = { ...before, edited: true };
  const expected = [
    before.notes[0],
    ...after.notes.slice(1, 4),
    ...before.notes.slice(4),
  ];
  const other = { ...before, meter: 7 };
  const set = new Variations(
    { charts: [other, current], failed: [] },
    (m, seed) => ({ charts: [{ ...after, seed }], failed: [] }),
  );
  const result = set.trySection(9, grid, range, {});
  assert.deepEqual(result.notes, expected);
  assert.equal(result.edited, true);
  assert.deepEqual(set.charts, [other, current]);
  assert.notEqual(signature(result, grid), signature(current, grid));
  set.candidate = undefined;
  assert.deepEqual(set.charts, [other, current]);
  set.trySection(9, grid, range, {});
  set.keep();
  assert.deepEqual(set.charts[1].notes, expected);
  assert.equal(set.charts[1].seed, 2);
  assert.equal(set.charts[0], other);
  set.undo(9);
  assert.deepEqual(set.charts, [other, current]);
  assert.equal(set.seedState()[7], 0);
  assert.equal(set.seedState()[9], 2);
});
test("loop retries share one undo and a failed retry preserves both sides", () => {
  const other = { ...before, meter: 7 };
  const alternate = chart([step(4, 3, 1), step(5, 0, 0), step(6, 2, 1)]);
  const proposals = [after, before, after, alternate];
  const set = new Variations({ charts: [other, before], failed: [] }, (_, seed) => ({
    charts: [{ ...(proposals[seed - 1] ?? alternate), seed }],
    failed: [],
  }));
  const roll = (retry = false) => set.rerollLoop(9, grid, range, {}, [], retry);
  const first = roll();
  assert.equal(first.seed, 1);
  const second = roll(true);
  assert.equal(second.seed, 4);
  assert.equal(set.beforeUndo(9), before);
  assert.throws(() => roll(true), /No different steps/);
  assert.equal(set.candidate, undefined);
  assert.deepEqual(set.charts, [other, second]);
  set.undo(9);
  assert.deepEqual(set.charts, [other, before]);
  assert(!set.canUndo(9));
});
test("finishing a comparison preserves undo across settings and resets only on a successful reroll", () => {
  const render = (_, seed) => ({ charts: [{ ...(seed < 10 ? after : before), seed }], failed: [] });
  const set = new Variations({ charts: [before], failed: [] }, render);
  set.tryNext(9);
  set.keep();
  assert(set.canCompare(9));
  set.finishComparison(9);
  const preview = new Variations({ charts: [], failed: [] }, render);
  preview.carryOver(set, [9]);
  assert.throws(() => preview.tryNext(9), /repeats/);
  assert(!preview.canCompare(9));
  assert.equal(preview.beforeUndo(9), before);
  preview.tryNext(9);
  preview.keep();
  assert(preview.canCompare(9));
  assert(!set.canCompare(9));
  assert(set.canUndo(9));
});
test("conflicting contacts, excluded patterns, and no alternative leave the original intact", () => {
  assert.equal(
    joinSection(before, chart([step(4, 2, 0)]), grid, range, {}),
    undefined,
  );
  assert.equal(
    joinSection(before, chart([step(4, 0, 1)]), grid, range, {}),
    undefined,
  );
  assert.equal(
    joinSection(before, after, grid, range, { freeFoot: 0 }),
    undefined,
  );
  const set = new Variations({ charts: [before], failed: [] }, () => ({
    charts: [before],
    failed: [],
  }));
  assert.throws(() => set.trySection(9, grid, range, {}), /No different steps/);
  assert.equal(set.candidate, undefined);
  assert.equal(set.charts[0], before);
  const run = chart(
    Array.from({ length: 12 }, (_, i) => step(i / 2, i % 2 ? 3 : 0, i % 2)),
  );
  const replacement = chart([
    step(2, 1, 0),
    step(2.5, 2, 1),
    step(3, 0, 0),
    step(3.5, 3, 1),
  ]);
  for (const prefs of [
    { Streams: 0 },
    { maxRun: 2 },
    { overrides: { 9: { maxRun: 2 } } },
  ])
    assert.equal(
      joinSection(run, replacement, grid, { start: 1, end: 2 }, prefs),
      undefined,
    );
  assert(joinSection(run, replacement, grid, { start: 1, end: 2 }, {}));
  const gap = chart([...run.notes.slice(0, 8), step(6, 0, 0)]);
  const end = chart([step(4.5, 1, 0)]);
  assert.equal(
    joinSection(gap, end, grid, { start: 2, end: 2.5 }, { minRecovery: 1 }),
    undefined,
  );
});
test("practice excludes the lead-in and the first head at the end mark", () => {
  const judge = new Judge(before, grid, 2, 75, 4);
  judge.advance(6);
  assert.equal(judge.missed, 4);
});
