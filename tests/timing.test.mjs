import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../app/src/analyze.ts";
import { timeAtBeat, song } from "../app/src/song.ts";
import { beatAtTime, withAnchors } from "../app/src/timing.ts";

function checkPulseTrain(tempos, count = 1) {
  const rate = 12000;
  const samples = new Float32Array(rate * 90);
  let seconds = 0.5;
  const times = tempos.map((bpm) => {
    const onset = seconds;
    for (let i = 0; i < 500; i++)
      samples[Math.round(seconds * rate) + i] =
        Math.sin(i * 0.15) * Math.exp(-i / 150);
    seconds += 60 / bpm;
    return onset;
  });
  const { timing } = analyze(
    samples.subarray(0, Math.floor(seconds * rate)),
    rate,
  );
  for (const [beat, t] of times.entries()) {
    assert.ok(
      Math.abs(timeAtBeat(timing, beat * count) - t) < 0.03,
      "drift at beat " + beat,
    );
    assert.ok(
      Math.abs(beatAtTime(timing, timeAtBeat(timing, beat)) - beat) < 1e-6,
    );
  }
  return timing.tempos;
}
test("a late pulse train cannot hide a strong opening across a long rest", () => {
  const rate = 12000;
  for (const intro of [1, 0, 0.08]) {
    const samples = new Float32Array(32 * rate);
    for (let t = 0; t < 32; t += 0.5) {
      if (t >= 8 && t < 24) continue;
      for (let i = 0; i < 500; i++)
        samples[t * rate + i] = (t < 8 ? intro : 1) * Math.sin(i * 0.15) * Math.exp(-i / 150);
    }
    const { timing, attacks, review } = analyze(samples, rate);
    if (intro === 1) {
      assert.ok(Math.abs(timing.beatZero) < 0.03);
      assert.ok(Math.abs(timeAtBeat(timing, 48) - 24) < 0.03);
      assert.ok(review.some(t => t >= 8 && t < 24));
      const [first] = generateSeven(timing, attacks, 32).notes;
      assert.ok(timeAtBeat(timing, first.beat) < 8);
    } else {
      assert.ok(Math.abs(timing.beatZero - 24) < 0.03);
      assert.deepEqual(review, []);
    }
  }
});

function opening(start, count, resume, volume = 1) {
  const rate = 12000;
  const samples = new Float32Array(32 * rate);
  function pulse(t, level) {
    for (let i = 0; i < 500; i++)
      samples[Math.round(t * rate) + i] = level * Math.sin(i * 0.15) * Math.exp(-i / 150);
  }
  for (let i = 0; i < count; i++) pulse(start + i / 2, volume);
  for (let t = resume; t < 32; t += 0.5) pulse(t, 1);
  return analyze(samples, rate);
}

test("opening beats spanning an analysis boundary still anchor the grid", () => {
  for (const start of [4, 6, 7, 8]) {
    const { timing } = opening(start, 8, 24);
    assert.ok(Math.abs(timing.beatZero - start) < 0.03, JSON.stringify(timing));
  }
});

test("a strong off-grid intro needs review even when it cannot anchor the grid", () => {
  for (const result of [opening(0.25, 5, 8), opening(0.1, 16, 24, 0.5)]) {
    assert.ok(result.review.length);
    assert.ok(result.review[0] < 1);
    assert.equal(result.reviewReasons[result.review[0]], "opening");
  }
});

test("slow pulse trains use double time within 120–180 without moving accents", () => {
  for (const bpm of [60, 65, 72, 80, 90]) {
    const tempos = checkPulseTrain(Array(48).fill(bpm), 2);
    assert.equal(tempos.length, 1);
    assert.ok(Math.abs(tempos[0].bpm - bpm * 2) < 0.1, JSON.stringify(tempos));
    if (bpm === 60) assert.equal(tempos[0].bpm, 120);
  }
  const changes = checkPulseTrain([...Array(32).fill(72), ...Array(32).fill(84)], 2);
  assert.deepEqual(changes.map(t => t.beat), [0, 64]);
  checkPulseTrain(Array(60).fill(100));
});

test("steady percussion needs a single tempo", () => {
  assert.equal(checkPulseTrain(Array(80).fill(128)).length, 1);
});
test("quiet percussion sets the pace under irregular bass and a competing rhythm", () => {
  const rate = 12000;
  const samples = new Float32Array(rate * 48);
  let seed = 174;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 31 - 1;
  for (let i = 0; i < 480; i++) {
    const pos = Math.floor(((i + 0.4 * random()) * rate) / 10);
    for (let j = 0; j < 900; j++)
      samples[pos + j] += 0.37 * Math.sin(j * 0.05) * Math.exp(-j / 300);
  }
  for (let t = 0.25; t < 48; t += 60 / 168) {
    const pos = Math.round(t * rate);
    for (let j = 0; j < 1500; j++)
      samples[pos + j] += 0.11 * Math.sin(j * 0.04) * Math.exp(-j / 400);
  }
  const backing = samples.slice();
  for (const change of [false, true]) {
    samples.set(backing);
    const beats = [];
    for (let t = 0.3; t < 48; t += 60 / (change && t > 15 ? 125 : 112)) {
      beats.push(t);
      const pos = Math.round(t * rate);
      for (let j = 0; j < 700; j++)
        samples[pos + j] += 0.12 * random() * Math.exp(-j / 170);
    }
    const { timing } = analyze(samples, rate);
    assert.equal(timing.tempos.length, change ? 2 : 1);
    for (const [i, time] of beats.entries())
      assert.ok(
        Math.abs(timeAtBeat(timing, i) - time) < 0.035,
        "Lost the percussion at beat " + i + " in " + JSON.stringify(timing),
      );
  }
});
test("abrupt slowdown, speedup and double time", () => {
  const changes = checkPulseTrain(
    Array.from({ length: 88 }, (_, i) => (i < 27 ? 140 : i < 60 ? 105 : 155)),
  );
  assert.deepEqual(
    changes.map((t) => t.beat),
    [0, 27, 60],
  );
  checkPulseTrain(Array.from({ length: 100 }, (_, i) => (i < 32 ? 90 : 180)));
});
test("gradual acceleration and deceleration stay within 30 ms", () => {
  checkPulseTrain(
    Array.from({ length: 80 }, (_, i) => 110 + Math.min(i, 80 - i)),
  );
});
test("pinning a drifting section preserves earlier pins and subsequent tempo", () => {
  const pins = [
    { beat: 8, seconds: 4.55 },
    { beat: 24, seconds: 11.5 },
  ];
  const grid = withAnchors(song.timing, pins);
  for (const pin of pins)
    assert.ok(Math.abs(timeAtBeat(grid, pin.beat) - pin.seconds) < 1e-8);
  assert.equal(grid.tempos.at(-1).bpm, 150);
  assert.throws(() =>
    withAnchors(song.timing, [...pins, { beat: 25, seconds: 10 }]),
  );
  assert.throws(() => analyze(new Float32Array(120000), 12000));
});

import { generateCharts } from "../app/src/generate.ts";
const generateSeven = (grid, attacks, duration) =>
  generateCharts(grid, attacks, duration, [7])[0];
import { serializeSSC, localSong } from "../app/src/export.ts";
test("generated steps respect the tempo map, rests and occupied panels", () => {
  const attacks = Array.from({ length: 160 }, (_, i) => ({
    time: timeAtBeat(song.timing, i / 2),
    weight: i % 2 ? 0.5 : 1,
  })).filter((a) => a.time < 18 || a.time > 23);
  const chart = generateSeven(song.timing, attacks, 36);
  assert.ok(chart.notes.length > 40);
  const occupied = new Map();
  for (const { beat, lane, endBeat } of chart.notes) {
    const time = timeAtBeat(song.timing, beat);
    assert.ok(time <= 36 && !(time > 18.4 && time < 22.6));
    for (const [key, until] of occupied) if (until < beat) occupied.delete(key);
    assert.equal(occupied.has(lane), false);
    occupied.set(lane, endBeat ?? beat);
    assert.ok(occupied.size <= 2);
  }
  assert.match(
    serializeSSC([chart], localSong("Test - Artist.mp3", song.timing)),
    /#BPMS:0=120,16=150;/,
  );
});

test("meter 7 distributes jumps across the pad and exits on a free lane", () => {
  for (const bpm of [102, 135, 160]) {
    const grid = { beatZero: 0, tempos: [{ beat: 0, bpm }] };
    const attacks = Array.from({ length: bpm * 4 }, (_, i) => ({
      time: (i * 30) / bpm,
      weight: i % 2 ? 0.4 : 1,
    }));
    const chart = generateSeven(grid, attacks, 120);
    const rows = new Map();
    for (const { beat, lane } of chart.notes) {
      if (!rows.has(beat)) rows.set(beat, []);
      rows.get(beat).push(lane);
    }
    let lastPair;
    const pairs = new Set();
    const events = [...rows.entries()];
    for (const [index, [beat, lanes]] of events.entries()) {
      if (lanes.length !== 2) continue;
      const pair = lanes.join("");
      assert.notEqual(pair, lastPair);
      lastPair = pair;
      pairs.add(pair);
      const before = events[index - 1];
      if (before && ((beat - before[0]) * 60) / bpm < 0.36)
        assert.ok(!lanes.includes(before[1][0]));
      const after = events[index + 1];
      if (after) assert.ok(!lanes.includes(after[1][0]));
    }
    assert.deepEqual(pairs, new Set(["01", "02", "03", "12", "13", "23"]));
    const ssc = serializeSSC([chart], localSong("Example.mp3", grid));
    for (const row of ["1100", "1010", "1001", "0110", "0101", "0011"])
      assert.ok(ssc.includes("\n" + row));
  }
});

test("meter 7 adds short sixteenth pickups on accents and keeps recovery phrases open", () => {
  const grid = { beatZero: 0, tempos: [{ beat: 0, bpm: 100 }] };
  const attacks = Array.from({ length: 128 }, (_, i) => ({
    time: i * 0.15,
    weight: 1,
  }));
  const chart = generateSeven(grid, attacks, 19.2);
  const pickups = chart.notes.filter((n) => (n.beat * 2) % 1 !== 0);
  assert.equal(pickups.length, 3);
  for (const { beat } of pickups) {
    assert.ok(beat < 24);
    for (const neighbor of [beat - 0.25, beat + 0.25])
      assert.equal(chart.notes.filter((n) => n.beat === neighbor).length, 1);
  }
  const steady = generateSeven(
    grid,
    attacks.filter((_, i) => i % 2 === 0),
    19.2,
  );
  assert.ok(steady.notes.every((n) => Number.isInteger(n.beat * 2)));
});

test("meter 7 eases the same rhythm during a speedup and restores it after the slowdown", () => {
  const grid = {
    beatZero: 2,
    tempos: [
      { beat: 0, bpm: 101.8037 },
      { beat: 64, bpm: 130 },
      { beat: 128, bpm: 101.8037 },
    ],
  };
  const attacks = Array.from({ length: 192 * 4 }, (_, i) => ({
    time: timeAtBeat(grid, i / 4),
    weight: i % 4 === 0 ? 1 : 0.6,
  }));
  const { notes } = generateSeven(grid, attacks, timeAtBeat(grid, 192));
  const rows = [...new Set(notes.map((note) => note.beat))];
  const fast = rows.filter((beat) => beat >= 64 && beat < 128);
  assert.ok(fast.length > 0);
  assert.ok(fast.every((beat) => Number.isInteger(beat * 2)));
  for (const start of [0, 128]) {
    const slow = rows.filter((beat) => beat >= start && beat < start + 64);
    assert.ok(slow.some((beat) => !Number.isInteger(beat * 2)));
    assert.ok(slow.length > fast.length);
  }
});

test("recorded sustains draw freezes away from short percussion hits", () => {
  const rate = 12000;
  for (const target of [0, 2]) {
    const samples = new Float32Array(rate * 50);
    for (let beat = 0; beat < 96; beat++) {
      const start = (2 + beat / 2) * rate;
      for (let i = 0; i < 4800; i++) {
        const envelope = beat % 4 === target ? 1 - i / 4800 : Math.exp(-i / 150);
        samples[start + i] = envelope * Math.sin(i * 0.15);
      }
    }
    const { timing, attacks } = analyze(samples, rate);
    const [chart] = generateCharts(timing, attacks, 50, [6], 0, { Jumps: 0, freeFoot: 0 });
    const holds = chart.notes.filter(n => n.endBeat !== undefined);
    assert.ok(holds.length >= 3);
    for (const n of holds) {
      const t = timeAtBeat(timing, n.beat);
      const nearest = 2 + target / 2 + 2 * Math.round((t - 2 - target / 2) / 2);
      assert.ok(Math.abs(t - nearest) < 0.03, "missed sustained note at " + t);
    }
  }
});
