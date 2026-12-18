import { copyRange, previewPaste } from "../app/src/clipboard.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { checkLocks, lockedRows, validLocks } from "../app/src/locks.ts";
import { describeChart } from "../app/src/project.ts";
import { Variations } from "../app/src/variations.ts";
import { joinSection } from "../app/src/section.ts";
import { EditHistory } from "../app/src/edit.ts";
import { song } from "../app/src/song.ts";

const grid = song.timing;
const lock = { start: 8, end: 16 };
const note = (beat, lane, foot, endBeat) => ({
  beat, lane, foot, ...(endBeat ? { endBeat } : {}),
});
const chart = (notes, seed = 0) => describeChart(
  { notes, meter: 7, seed, edited: true, version: "test" }, grid,
);
const current = chart([
  note(1, 0, 0), note(6, 1, 0, 9), note(6, 3, 1), note(8, 2, 1),
  note(12, 0, 0), note(15, 3, 1, 17), note(16, 2, 0), note(20, 1, 1),
]);
const proposal = chart([
  note(1, 1, 0), note(6, 0, 0), note(10, 3, 1),
  note(14, 2, 0), note(16, 0, 0), note(20, 3, 1),
], 1);

test("rerolls preserve locked rows, rests and crossing holds without touching another meter", () => {
  const other = { ...current, meter: 8 };
  const set = new Variations(
    { charts: [current, other], failed: [] },
    () => ({ charts: [proposal], failed: [] }),
  );
  const next = set.trySection(7, grid, { start: 0, end: 16 }, {}, [lock]);
  assert.deepEqual(next.notes, [
    proposal.notes[0], ...current.notes.slice(1, 6), ...proposal.notes.slice(-2),
  ]);
  checkLocks(current, next.notes, [lock]);
  assert.equal(set.charts[0], current);
  set.keep();
  assert.equal(set.charts[1], other);
  set.undo(7);
  assert.equal(set.charts[0], current);
  assert.throws(() => set.trySection(7, grid, { start: 4.5, end: 8.5 }, {}, [lock]), /locks/);
});

test("regenerating a set can retain a completely locked meter without offering a duplicate reroll", () => {
  const locks = [{ start: 0, end: 24 }];
  const range = { start: 0, end: 16 };
  assert.equal(joinSection(current, proposal, grid, range, {}, locks), undefined);
  const kept = joinSection(current, proposal, grid, range, {}, locks, true);
  assert.deepEqual(kept?.notes, current.notes);
});

test("undo cannot bypass a new lock or consume the rejected history entry", () => {
  const history = new EditHistory();
  history.record(proposal);
  assert.throws(() => history.travel(current, false, (notes) =>
    checkLocks(current, notes, [lock])), /locked/);
  assert.equal(history.travel(current, false), proposal);
  const protectedRow = lockedRows(current.notes, [lock]);
  assert(protectedRow(note(7, 1, 1, 8)));
  assert(protectedRow(note(6, 0, 0)));
  assert(!protectedRow(note(16, 0, 0)));
  assert.throws(() => checkLocks(current, [...current.notes, note(11, 0, 0)], [lock]));
});

test("saved locks require an existing meter and ordered, disjoint song ranges", () => {
  assert(validLocks({ 7: [lock, { start: 16, end: 24 }] }, [current], 24));
  for (const locks of [{ 8: [lock] }, { 7: [lock, lock] }, { 7: [] },
    { 7: [{ start: -1, end: 3 }] }, { 7: [{ start: 3, end: 25 }] }])
    assert(!validLocks(locks, [current], 24));
});

test("copy to a faster tempo preserves beat offsets, skips collisions and undoes once", () => {
  const source = chart([
    note(1, 0, 0, 2.5), note(1.125, 2, 1), note(3, 3, 1), note(15, 3, 1, 17),
    note(17.125, 2, 1), note(19, 1, 0, 21), note(19, 3, 1),
  ]);
  const clip = copyRange(source.notes, { start: 0, end: 4 });
  const original = structuredClone(source);
  const merged = previewPaste(source, clip, 16, 34, [], false);
  assert.equal(merged.removed, 0);
  assert.deepEqual(merged.collisions.map((n) => n.beat), [17.125, 19]);
  const next = previewPaste(source, clip, 16, 34, [], true);
  assert.equal(next.inserted, 2);
  assert.equal(next.removed, 1);
  assert.deepEqual(next.notes.slice(3), [
    source.notes[3], note(17, 0, 0, 18.5), note(17.125, 2, 1),
    ...source.notes.slice(-2),
  ]);
  assert.deepEqual(source, original);
  const history = new EditHistory();
  history.record(source);
  assert.deepEqual(history.travel(chart(next.notes), false), original);
  assert(!history.canUndo);
  assert.throws(() => previewPaste(source, clip, 14, 34, [lock], true), /lock/);
  assert.throws(() => previewPaste(source, clip, 31, 34, [], true), /fit/);
});

test("copy omits crossing rows and a paste never trims a planted panel", () => {
  const clip = copyRange(current.notes, { start: 8, end: 16 });
  assert.equal(clip.omitted, 2);
  assert.deepEqual(clip.notes.map((n) => n.beat), [8, 12]);
  const target = chart([note(15, 2, 0, 17), note(26, 1, 1)]);
  const preview = previewPaste(target, clip, 16, 34, [], true);
  assert.equal(preview.collisions[0].beat, 16);
  assert.equal(preview.notes[0], target.notes[0]);
  assert.equal(preview.inserted, 1);
});
