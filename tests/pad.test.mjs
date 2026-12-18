import test from "node:test";
import assert from "node:assert/strict";
import {
  arrows, bind, contacts, dpad, offsetMs, validMapping, Calibration, intervalMs, warmup,
} from "../app/src/pad.ts";
import { Judge } from "../app/src/judge.ts";
import { song, charts } from "../app/src/song.ts";
import { serializeSSC } from "../app/src/export.ts";

test("mapping stays one-to-one when a panel takes an existing key", () => {
  const left = bind(arrows, 0, "KeyA");
  assert.deepEqual(bind(left, 3, "KeyA"), ["ArrowRight", "ArrowDown", "ArrowUp", "KeyA"]);
  assert.equal(arrows[0], "ArrowLeft");
  assert(validMapping(dpad));
  for (const invalid of [null, {}, [], ["x","y","x","z"], ["","a","c","d"], [2,3,4,5]])
    assert(!validMapping(invalid));
  assert.equal(offsetMs(NaN), 0);
  assert.equal(offsetMs(-221), -200);
});

test("opposite buttons remain independent and axes have a neutral zone", () => {
  const buttons = Array.from({length:16}, (_, i) => ({pressed:i >= 14, value:0}));
  const first = contacts({ buttons, axes: [-0.68, 0.4] }, new Set());
  assert.deepEqual([...first], [dpad[0], dpad[3], "Axis 0 −"]);
  buttons[14].pressed = false;
  const second = contacts({ buttons, axes: [-0.42, 0.8] }, first);
  assert.deepEqual([...second], [dpad[3], "Axis 0 −", "Axis 1 +"]);
  assert.deepEqual([...contacts({ buttons: [], axes: [0.1, -0.75] }, second)], ["Axis 1 −"]);
});

test("offset uses one press per pulse and rejects sparse, noisy or out-of-range trials", () => {
  const measure = deltas => {
    const trial = new Calibration();
    trial.tap(15);
    trial.tap(intervalMs - 5);
    assert.equal(trial.count, 0);
    deltas.forEach((delta, i) => {
      const t = (warmup + i) * intervalMs + delta;
      trial.tap(t);
      trial.tap(t + 10);
    });
    assert.equal(trial.count, deltas.length);
    return trial.suggestion();
  };
  assert.equal(measure([70,68,72,75,70,68,-150,190]),70);
  assert.equal(measure([-50,-51,-46,-49,-52]),-50);
  assert.equal(measure([0,0,0,0,0]),0);
  assert.equal(measure([50,50,50,50]),undefined);
  assert.equal(measure([-190,-120,-45,42,145,160]),undefined);
  assert.equal(measure([210,220,220,220,230]),undefined);
});

test("input compensation changes only practice judgments at every playback rate", () => {
  const original = serializeSSC(charts);
  for (const rate of [0.75, 1, 1.25]) {
    const judge = new Judge(charts[0], song.timing, 3.8, 80, Infinity, rate);
    judge.press(0, 4 + 0.08 * rate);
    assert.equal(judge.message, "Hold · On time");
    judge.press(2, 4.5 + 0.08 * rate);
    judge.release(0, 5 + 0.08 * rate);
    assert.equal(judge.hit, 2);
  }
  assert.equal(serializeSSC(charts), original);
});

test("each panel keeps its timing, missed head and dropped hold feedback", () => {
  for (const rate of [0.75, 1, 1.25]) {
    const judge = new Judge(charts[0], song.timing, 2.5, 0, 5, rate);
    judge.press(1, 2.5 - 0.08 * rate);
    judge.press(2, 2.5 + 0.11 * rate);
    assert.deepEqual(judge.feedback.get(1), { grade: "Early", ms: -80 });
    assert.deepEqual(judge.feedback.get(2), { grade: "Late", ms: 110 });
    judge.release(2, 2.7);
    judge.press(0, 4);
    judge.release(0, 5 - 0.16 * rate);
    assert.deepEqual(judge.feedback.get(0), { grade: "Dropped", ms: -160 });
    assert.equal(judge.feedback.get(2).grade, "Miss");
    assert.deepEqual(judge.finishPass(), {hit:2, missed:3, early:1, late:1, drops:1});
  }
});

test("wrap scores remaining heads and a crossing hold exactly once", () => {
  const judge = new Judge(charts[0], song.timing, 4, 75, 4.55);
  judge.press(0, 4.075);
  const summary = {hit:1, missed:1, early:0, late:0, drops:0};
  assert.deepEqual(judge.finishPass(), summary);
  assert.deepEqual(judge.finishPass(), summary);
  assert.equal(judge.feedback.get(0).grade, "Held");
});
