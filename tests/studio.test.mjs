import { changedNotes } from "../app/src/comparison.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { song, timeAtBeat } from "../app/src/song.ts";
import { Judge } from "../app/src/judge.ts";
import { handRows } from "../app/src/patterns.ts";
import { capture, recordingStart } from "../app/src/take.ts";
import { scaleTiming, stretch } from "../app/src/stretch.ts";
import { Variations } from "../app/src/variations.ts";
import { drawChart } from "../app/src/watch.ts";

test("a take preserves crossing rows and records independent releases, nested holds, hand steps and edge trims", () => {
  const notes = [
    { beat: 13, lane: 0, endBeat: 14.25, foot: 0 },
    { beat: 14.25, lane: 2, foot: 1 },
    { beat: 18, lane: 0, endBeat: 20, foot: 0 },
    { beat: 18, lane: 1, foot: 1 },
    { beat: 21, lane: 3, foot: 1 },
  ];
  const saved = structuredClone(notes);
  const take = capture(
    { notes },
    song.timing,
    16,
    { start: 7.5, end: 9.7 },
    0.25,
    0.85,
    0,
  );
  take.down(0, 7.51);
  assert.equal(take.warnings.size, 1);
  take.down(0, 7.75);
  take.down(1, 7.77);
  take.up(1, 8.25);
  take.down(2, 8.5);
  take.down(3, 8.51);
  take.up(2, 8.55);
  take.up(3, 8.56);
  take.up(0, 8.9);
  take.down(3, 9.33);
  assert.ok(take.warnings.size >= 2);
  take.down(2, 9.4);
  const final = take.finish(9.7);
  assert.equal(final.find((n) => n.beat === 14.5 && n.lane === 0).endBeat, 17);
  assert.equal(
    final.find((n) => n.beat === 14.5 && n.lane === 1).endBeat,
    15.5,
  );
  assert.equal(final.find((n) => n.beat === 18.25).endBeat, undefined);
  assert.match([...take.warnings].join(" "), /cut/);
  assert.deepEqual(handRows(final), [{ beat: 16, panels: 3 }]);
  assert.deepEqual(
    final.filter((n) => !take.mutable(n)),
    [notes[0], ...notes.slice(2)],
  );
  assert.throws(() => take.validate(final.slice(1)), /crossing/);
  assert.deepEqual(notes, saved);
});

test("recording uses real-time offsets, beat-length holds and chord grouping on a fine snap", () => {
  for (const rate of [0.75, 1, 1.25]) {
    const take = capture(
      { notes: [] },
      song.timing,
      16,
      { start: 8, end: 10 },
      0.125,
      rate,
      100,
    );
    const at = 8.52 + 0.1 * rate;
    take.down(0, at);
    take.down(3, at + 0.012);
    take.down(3, at + 0.013);
    take.up(3, at + 0.34);
    take.up(0, at + 0.36);
    const notes = take.finish(10);
    assert.deepEqual(
      notes.map((n) => n.beat),
      [16, 16],
    );
    assert.equal(notes.find((n) => n.lane === 3).endBeat, undefined);
    assert.equal(notes.find((n) => n.lane === 0).endBeat, 17);
  }
});

test("the eight-beat lead-in crosses tempo changes and stops at the beginning of the recording", () => {
  const grid = song.timing;
  assert.equal(
    recordingStart(grid, timeAtBeat(grid, 20)),
    timeAtBeat(grid, 12),
  );
  assert.equal(recordingStart(grid, 7.5), 3.5);
  assert.equal(recordingStart(grid, 2), 0);
  assert.equal(recordingStart(grid, 0), 0);
  const t = capture(
    { notes: [] },
    grid,
    16,
    { start: 7.5, end: 10 },
    0.25,
    1,
    -100,
  );
  t.down(2, 7.49);
  assert.equal(t.pressed.size, 0);
  assert.equal(t.notes.length, 0);
});

test("a partial take replaces only complete rows before Stop and retains the unplayed original", () => {
  const notes = [
    { beat: 14, lane: 0, foot: 0 },
    { beat: 15, lane: 3, foot: 1, endBeat: 17 },
    { beat: 15, lane: 1, foot: 0 },
    { beat: 16, lane: 0, foot: 0 },
    { beat: 18, lane: 2, foot: 1 },
  ];
  const t = capture(
    { notes },
    song.timing,
    16,
    { start: 7.5, end: 10 },
    0.25,
    1,
    0,
  );
  t.down(2, 7.5);
  t.up(2, 7.6);
  t.down(1, 8);
  t.up(1, 8.1);
  const result = t.finish(8.35);
  assert.deepEqual(result.slice(1), notes.slice(1));
  assert.deepEqual(
    result.filter(t.mutable).map((n) => n.lane),
    [2],
  );
  assert.throws(() => t.validate(result.slice(0, -1)), /crossing/);
  const empty = capture(
    { notes },
    song.timing,
    16,
    { start: 7.5, end: 10 },
    0.25,
    1,
    0,
  );
  assert.deepEqual(empty.finish(3), notes);
});

test("a nearly complete beat across the tempo change rounds up, short presses stay taps", () => {
  for (const step of [0.25, 0.125]) {
    const t = capture(
      { notes: [] },
      song.timing,
      16,
      { start: 7, end: 10 },
      step,
      1,
      0,
    );
    t.down(0, 8.25);
    t.down(1, 8.25);
    t.up(0, 8.66);
    t.up(1, 8.63);
    assert.equal(t.notes.find((n) => n.lane === 0).endBeat, 16.5);
    assert.equal(t.notes.find((n) => n.lane === 1).endBeat, undefined);
  }
});

test("speed changes retain pitch, channel alignment and absolute timing over tempo changes", () => {
  const hz = 12000;
  const x = Float32Array.from(
    { length: hz * 4 },
    (_, i) => 0.8 * Math.sin((2 * Math.PI * 440 * i) / hz),
  );
  for (const rate of [0.75, 0.85, 1, 1.05, 1.25]) {
    const [a, b] = stretch([x, x], hz, rate);
    assert.equal(a.length, Math.round(x.length / rate));
    assert.deepEqual(a, b);
    let cycles = 0;
    for (let i = hz; i < hz * 3; i++) if (a[i] <= 0 && a[i + 1] > 0) cycles++;
    assert.ok(Math.abs(cycles / 2 - 440) < 1);
    const map = scaleTiming(song.timing, rate);
    for (const beat of [0, 7, 15.875, 16, 17, 30])
      assert.ok(
        Math.abs(timeAtBeat(map, beat) - timeAtBeat(song.timing, beat) / rate) <
          1e-7,
      );
  }
});

test("a partial jump, missed hold and dropped freeze have distinct outcomes at every speed", () => {
  const notes = [
    { beat: 1, lane: 0 },
    { beat: 1, lane: 3 },
    { beat: 2, lane: 1, endBeat: 3 },
    { beat: 4, lane: 2, endBeat: 5 },
  ];
  for (const rate of [0.75, 1, 1.25]) {
    const judge = new Judge({ notes }, song.timing, 0, 50, Infinity, rate);
    judge.press(0, 1 + 0.18 * rate);
    judge.advance(1.95);
    judge.press(2, 2.5 + 0.05 * rate);
    assert.deepEqual(
      notes.map((n) => judge.outcomes.get(n)),
      ["hit", "miss", "miss", "holding"],
    );
    judge.release(2, 3 - 0.05 * rate);
    judge.advance(5);
    judge.advance(10);
    assert.equal(judge.outcomes.get(notes[3]), "dropped");
    assert.equal(judge.hit, 1);
    assert.equal(judge.missed, 3);
  }
});

test("Play draws misses above the targets, then offscreen, and removes only the hit side", () => {
  const heads = [];
  const ctx = new Proxy(
    {
      translate(x, y) {
        heads.push({ x, y });
      },
    },
    { get: (o, k) => o[k] ?? (() => {}) },
  );
  const canvas = {
    getContext: () => ctx,
    getBoundingClientRect: () => ({ height: 576, width: 500 }),
  };
  const notes = [
    { lane: 0, beat: 1 },
    { lane: 3, beat: 1 },
  ];
  const judge = new Judge({ notes }, song.timing);
  judge.press(0, 0.96);
  globalThis.window = { devicePixelRatio: 1 };
  try {
    for (const [time, y] of [
      [0.97, 102],
      [1.09, 78],
      [1.2, 56],
      [1.8, undefined],
    ]) {
      heads.length = 0;
      judge.advance(time);
      drawChart(canvas, { notes }, song.timing, time, judge);
      assert.equal(heads.length, y === undefined ? 4 : 5);
      if (y !== undefined) {
        assert.equal(Math.round(heads[4].y), y);
        assert.equal(heads[4].x, heads[3].x);
      }
    }
    assert.equal(judge.missed, 1);
  } finally {
    delete globalThis.window;
  }
});

test("identical rerolls exhaust a bounded search and preserve the prior B", () => {
  const a = { meter: 7, notes: [{ beat: 1, lane: 0 }], seed: 0 };
  const trial = new Variations({ charts: [a], failed: [] }, (meter, seed) => ({
    charts: [{ meter, seed, notes: [{ beat: 2, lane: 1 }] }],
    failed: [],
  }));
  const b = trial.tryNext(7);
  assert.throws(() => trial.tryNext(7), /repeats/);
  assert.equal(trial.candidate, b);
  assert.equal(trial.seedState()[7], 9);
  trial.keep();
  trial.undo(7);
  assert.equal(trial.charts[0], a);
});

test("music, click, seeks and ten loop passes stay on the same source clock at three rates", async () => {
  const { Transport } = await import("../app/src/transport.ts");
  const callbacks = [],
    clicks = [];
  let source;
  const node = {
    connect() {
      return this;
    },
    disconnect() {},
    stop() {},
    start() {},
    gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    frequency: {},
  };
  const context = {
    currentTime: 0,
    createGain: () => ({ ...node }),
    createBufferSource: () =>
      (source = {
        ...node,
        start(at, position) {
          this.at = at;
          this.position = position;
        },
      }),
    createOscillator: () => ({
      ...node,
      start(at) {
        clicks.push(at);
      },
    }),
  };
  globalThis.window = {
    setInterval(f) {
      callbacks.push(f);
      return 1;
    },
  };
  const transport = new Transport(context, { duration: 16 }, song.timing);
  try {
    transport.play();
    assert.deepEqual(clicks, [], "ordinary playback waits for beat zero");
    transport.pause();
    transport.previewIntro = true;
    transport.play();
    assert.deepEqual(clicks, [source.at], "review extends the click before beat zero");
    transport.pause();
    transport.previewIntro = false;
    transport.setLoop({ start: 8, end: 9.3 });
    transport.play();
    for (const rate of [0.75, 1, 1.25]) {
      transport.seek(7);
      const position = transport.position;
      clicks.length = 0;
      transport.setSpeed(rate, { duration: 16 / rate });
      assert.equal(transport.position, position);
      assert.equal(source.loopStart, 7 / rate);
      assert.equal(source.loopEnd, 9.3 / rate);
      const origin = source.at;
      for (let i = 0; i < 10; i++) {
        const change = origin + (i * 2.3 + 1.5) / rate;
        for (
          let t = origin + (i * 2.3) / rate;
          t < origin + ((i + 1) * 2.3) / rate;
          t += 0.05
        ) {
          context.currentTime = t;
          callbacks.at(-1)();
        }
        assert.ok(clicks.some((c) => Math.abs(c - change) < 1e-6));
        context.currentTime = origin + ((i + 1) * 2.3 + 0.01) / rate;
        assert.equal(transport.pass, i + 1);
        assert.ok(Math.abs(transport.position - 7.01) < 1e-6);
      }
      transport.pause();
      const at = transport.position;
      context.currentTime += 3;
      assert.equal(transport.position, at);
      transport.play();
      assert.equal(source.position, at / rate);
    }
  } finally {
    transport.dispose();
    delete globalThis.window;
  }
});

test("comparison marks moved taps and resized holds but ignores jump order and feet", () => {
  const a = { notes: [
    { beat: 1, lane: 0, foot: 0 }, { beat: 1, lane: 2 },
    { beat: 2, lane: 0, endBeat: 3 }, { beat: 4, lane: 1 },
  ] };
  const b = { notes: [
    { beat: 1, lane: 2 }, { beat: 1, lane: 0, foot: 1 },
    { beat: 2, lane: 0, endBeat: 3.25 }, { beat: 4, lane: 3 }, { beat: 5, lane: 2 },
  ] };
  assert.deepEqual([...changedNotes(a, b)], a.notes.slice(2));
  assert.deepEqual([...changedNotes(b, a)], b.notes.slice(2));
});
