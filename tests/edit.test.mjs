import assert from "node:assert/strict";
import test from "node:test";
import {
  changeNotes,
  division,
  EditHistory,
  layout,
  snap,
} from "../app/src/edit.ts";
import { timeAtBeat } from "../app/src/song.ts";
import { beatAtTime } from "../app/src/timing.ts";
import { validateFootwork, validateEditedSteps } from "../app/src/generate.ts";
import { describeChart } from "../app/src/project.ts";
const grid = {
  beatZero: 0.5,
  tempos: [
    { beat: 0, bpm: 120 },
    { beat: 16, bpm: 150 },
  ],
};

test("all sixteen subdivisions repeat across measures and a tempo change", () => {
  const colors = [
    "Half",
    "Sixteenth",
    "Eighth",
    "Sixteenth",
    "Quarter",
    "Sixteenth",
    "Eighth",
    "Sixteenth",
  ];
  for (let index = 0; index < 32; index++) {
    const beat = 12 + index / 4;
    assert.equal(division(beat).label, colors[index % 8]);
    assert.equal(snap(beat + 0.1249), beat);
    assert.equal(snap(beat + 0.125), beat + 0.25);
    assert.equal(snap(beat - 0.1249), beat);
    assert.equal(snap(beatAtTime(grid, timeAtBeat(grid, beat + 0.12))), beat);
    const g = layout(500, 480, grid, timeAtBeat(grid, beat), 20);
    for (let lane = 0; lane < 4; lane++)
      assert.deepEqual(g.cell(g.x(lane), g.y(beat + 0.12)), { beat, lane });
  }
  assert.equal(division(16).color, "#ff6969");
  assert.equal(division(17).color, "#60acff");
  assert.equal(division(17.5).color, "#ffdb57");
  assert.equal(division(17.75).color, "#6fea98");
});
test("grid rejects drops outside lanes or audio and keeps the intro and outro editable", () => {
  for (const pos of [0, 20]) {
    const g = layout(340, 400, grid, pos, 20);
    assert.equal(g.cell(g.left - 1, 50), undefined);
    assert.equal(g.cell(g.left + 4 * g.laneWidth, 50), undefined);
    assert.equal(g.cell(g.x(0), -2), undefined);
    assert.equal(g.cell(g.x(0), 400), undefined);
    const beat = pos ? Math.floor(g.end * 4) / 4 : 0;
    assert.deepEqual(g.cell(g.x(3), g.y(beat)), { beat, lane: 3 });
  }
});
test("the first and last rows follow small pans at either grid resolution", () => {
  for (const step of [0.25, 0.125]) {
    const at = seconds => layout(500, 480, grid, seconds, 20, step);
    const start = at(grid.beatZero);
    const end = at(20);
    assert.equal(at(0).y(0), start.y(0));
    assert.equal(start.y(0) - at(timeAtBeat(grid, step / 4)).y(0), start.row / 4);
    const beforeEnd = at(timeAtBeat(grid, end.end - step / 4));
    assert(Math.abs(beforeEnd.y(end.end) - end.y(end.end) - end.row / 4) < 1e-6);
  }
});
test("move a hold through a BPM change and keep the free foot available for taps", () => {
  const hold = { beat: 9, endBeat: 11, foot: 0, lane: 0 };
  const notes = [
    hold,
    { beat: 15.75, lane: 2, foot: 1 },
    { beat: 16.5, lane: 1, foot: 0 },
  ];
  const original = structuredClone(notes);
  const moved = changeNotes(notes, grid, 20, hold, {
    beat: 15.25,
    lane: 3,
  }).notes;
  assert.deepEqual(moved[0], { beat: 15.25, endBeat: 17.25, lane: 3, foot: 1 });
  assert.deepEqual(
    moved.slice(1).map((n) => n.foot),
    [0, 0],
  );
  validateFootwork(moved, true);
  assert.deepEqual(notes, original);
  assert.throws(
    () => changeNotes(moved, grid, 20, undefined, { beat: 17.25, lane: 3 }),
    /occupied/,
  );
  const hands = changeNotes(moved, grid, 20, undefined, {
    beat: 15.75,
    lane: 1,
  });
  assert.match(hands.warning, /15.75 uses 3 panels.*hand/);
  assert.equal(hands.notes.length, 4);
  validateEditedSteps(hands.notes);
  assert.throws(
    () => changeNotes(moved, grid, 9, moved[0], { beat: 16, lane: 3 }),
    /entire arrow/,
  );
});
test("jumps, invalid moves, crossover warnings and removing a step", () => {
  const a = { beat: 2, lane: 0, foot: 0 };
  const b = { beat: 4, lane: 3, foot: 1 };
  const jump = changeNotes([a, b], grid, 20, undefined, {
    beat: 2,
    lane: 2,
  }).notes;
  validateFootwork(jump, true);
  assert.equal(
    describeChart({ notes: jump, meter: 9, seed: 0, version: "test" }, grid)
      .counts.Jumps,
    1,
  );
  const moved = changeNotes(jump, grid, 20, b, { beat: 2, lane: 3 });
  assert.match(moved.warning, /3 panels/);
  assert.equal(moved.notes.length, 3);
  assert.throws(
    () => changeNotes(jump, grid, 20, b, { beat: 2, lane: 0 }),
    /occupied/,
  );
  assert.deepEqual(changeNotes(jump, grid, 20, jump[1]).notes, [a, b]);
  assert.throws(() => changeNotes([a], grid, 20, a), /at least one/);
  assert.match(
    changeNotes([{ ...a, lane: 1, endBeat: 3 }], grid, 20, undefined, {
      lane: 0,
      beat: 2.5,
    }).warning,
    /crossover/,
  );
});
test("undo and redo follow a chart's edit branch", () => {
  const history = new EditHistory();
  const first = { meter: 7, edited: false },
    second = { meter: 7, edited: true };
  history.record(first);
  assert.equal(history.travel(second, false), first);
  assert.equal(history.travel(first, true), second);
  assert.equal(history.travel(second, false), first);
  history.record(first);
  assert.equal(history.canRedo, false);
});

test("purple 32nds snap on every odd subdivision, even across a change in tempo", () => {
  for (let slot = 0; slot < 64; slot++) {
    const beat = 12 + slot / 8;
    assert.equal(division(beat).color === "#c394ff", slot % 2 === 1);
    assert.equal(snap(beat + 0.0624, 0.125), beat);
    assert.equal(snap(beat + 0.0625, 0.125), beat + 0.125);
    const g = layout(500, 480, grid, timeAtBeat(grid, beat), 20, 0.125);
    assert.deepEqual(g.cell(g.x(1), g.y(beat + 0.05)), { lane: 1, beat });
    assert.equal(g.y(beat + 0.125) - g.y(beat), 30);
  }
});
test("extend and shrink a tap, preserve the free foot, and reject invalid hold ends", () => {
  const tap = { lane: 0, beat: 15.875, foot: 0 };
  const free = { lane: 2, beat: 16, foot: 0 };
  const sameLane = { lane: 0, beat: 17, foot: 0 };
  const notes = [tap, free, sameLane];
  const resize = (list, release) =>
    changeNotes(list, grid, 20, list[0], list[0], release).notes;
  const held = resize(notes, 16.375);
  assert.deepEqual(held[0], { ...tap, endBeat: 16.375 });
  assert.equal(held[1].foot, 1);
  assert.equal(free.foot, 0);
  assert.equal(resize(held, 16.125)[0].endBeat, 16.125);
  assert.deepEqual(resize(held, tap.beat)[0], tap);
  assert.throws(() => resize(held, 17), /occupied/);
  assert.throws(() => resize(held, 15.75), /grid/);
  assert.throws(() => resize(held, 16.01), /grid/);
  assert.throws(() => resize(held, 48), /grid/);
  const hands = resize([tap, free, { lane: 3, foot: 1, beat: 16 }], 16.25);
  validateEditedSteps(hands);
  assert.equal(hands[0].endBeat, 16.25);
  assert.equal(held[0].endBeat, 16.375);
});

test("manual hand steps accept three and four panels, but automatic footwork stays strict", () => {
  const beat = 16.125;
  const pair = [
    { beat, lane: 0, foot: 0 },
    { beat, lane: 3, foot: 1 },
  ];
  const three = changeNotes(pair, grid, 20, undefined, { beat, lane: 1 });
  assert.match(three.warning, /16.125 uses 3 panels.*a hand/);
  const four = changeNotes(three.notes, grid, 20, undefined, { beat, lane: 2 });
  assert.match(four.warning, /4 panels.*both hands/);
  assert.deepEqual(
    new Set(four.notes.map((n) => n.foot)),
    new Set([0, 1, 2, 3]),
  );
  validateEditedSteps(four.notes);
  assert.throws(() => validateFootwork(four.notes, true), /Invalid foot/);
  assert.throws(
    () => changeNotes(four.notes, grid, 20, undefined, { beat, lane: 2 }),
    /occupied/,
  );
  const removed = changeNotes(four.notes, grid, 20, four.notes[0]);
  assert.match(removed.warning, /3 panels/);
  const backToPair = changeNotes(removed.notes, grid, 20, removed.notes[0]);
  assert.doesNotMatch(backToPair.warning, /hand/);
  validateFootwork(backToPair.notes, true);
  const next = changeNotes(pair, grid, 20, undefined, {
    beat: beat + 0.125,
    lane: 1,
  });
  assert.doesNotMatch(next.warning, /hand/);
});
test("hand assignments stay valid across four holds and a return to footwork", () => {
  let notes = [{ beat: 3, lane: 0, foot: 0, endBeat: 4 }];
  for (const lane of [1, 2, 3]) {
    notes = changeNotes(
      notes,
      grid,
      20,
      undefined,
      { beat: 3, lane },
      4 + lane,
    ).notes;
  }
  const next = changeNotes(notes, grid, 20, undefined, { beat: 4.5, lane: 0 });
  assert.match(next.warning, /4 panels/);
  validateEditedSteps(next.notes);
  assert.equal(next.notes.at(-1).foot, 0);
  assert.throws(
    () => validateEditedSteps([{ beat: 1, lane: 1, foot: 2 }]),
    /Invalid foot/,
  );
});
