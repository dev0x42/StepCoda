import test from "node:test";
import assert from "node:assert/strict";
import { extract } from "../app/src/analyze.ts";
import { generateCharts, validateFootwork } from "../app/src/generate.ts";
import { rowsOf } from "../app/src/patterns.ts";
import { staminaReport } from "../app/src/stamina.ts";
import { detectSections, repriseBeats } from "../app/src/structure.ts";
import { song, timeAtBeat } from "../app/src/song.ts";

const grid = { beatZero: 2, tempos: [{ beat: 0, bpm: 120 }] };
const hook = [0, 1, 2.5, 3, 4, 5.5, 7, 8, 9, 11, 12, 12.5, 14, 15];
const bridge = [0, 0.5, 2, 4, 6, 6.5, 8, 10.5, 12, 14.5];
const ending = [1, 2, 3, 5, 7.5, 9, 10, 13, 15.5];

function recording(patterns, timing = grid) {
  const rate = 12000;
  const duration = timeAtBeat(timing, patterns.length * 16);
  const samples = new Float32Array(Math.round(duration * rate));
  for (const [i, pattern] of patterns.entries()) {
    for (const beat of pattern) {
      const start = Math.round(timeAtBeat(timing, i * 16 + beat) * rate);
      for (let j = 0; j < 1200; j++)
        samples[start + j] = Math.sin(j * 0.046) * Math.exp(-j / 200);
    }
  }
  const { attacks, vocals } = extract(samples, rate);
  return detectSections(timing, attacks, duration, vocals);
}

test("a returning two-phrase rhythm shares a group across a tempo change", () => {
  for (const timing of [grid, song.timing]) {
    const map = recording([hook, bridge, hook], timing);
    assert.deepEqual(map.map((s) => [s.start, s.name]), [[0, "A"], [16, "B"], [32, "A"]]);
    assert(map[0].confidence > 0.95 && map[2].confidence > 0.95);
    assert.equal(map[1].confidence, 0);
  }
  assert.equal(timeAtBeat(song.timing, 16), 8.5);
});

test("silence, a uniform pulse, and unrelated phrases produce no repeat", () => {
  const pulse = Array.from({ length: 16 }, (_, i) => i);
  for (const patterns of [[[], [], []], [pulse, pulse, pulse], [hook, bridge, ending]]) {
    assert(recording(patterns).every((s) => !s.confidence));
  }
});

test("vocal phrasing distinguishes repeats over the same backing beat", () => {
  const attacks = Array.from({ length: 48 }, (_, beat) => ({
    time: timeAtBeat(grid, beat), weight: 1,
  }));
  const cues = [hook, bridge, hook].flatMap((pattern, i) =>
    pattern.map((beat) => ({ time: timeAtBeat(grid, 16 * i + beat), strength: 1 })),
  );
  const map = detectSections(grid, attacks, timeAtBeat(grid, 48), cues);
  assert.deepEqual(map.map((s) => s.name), ["A", "B", "A"]);
});

test("a quiet bridge leaves recovery before the hook returns on both scales", () => {
  const duration = timeAtBeat(grid, 96);
  const attacks = Array.from({ length: 96 * 4 }, (_, i) => ({
    time: timeAtBeat(grid, i / 4),
    weight: (i % 4 === 0 ? 1 : 0.3) * (i >= 128 && i < 256 ? 0.25 : 1),
  }));
  const accents = [0, 1.5, 3, 4, 5, 5.5, 7.5, 8.5, 10, 12, 13, 14.5, 15,
    16, 19, 21, 22, 23.5, 26, 27, 30, 31];
  const vocals = [0, 64].flatMap((start) => accents.map((beat) => ({
    time: timeAtBeat(grid, start + beat), strength: 0.85,
  })));
  const map = detectSections(grid, attacks, duration, vocals);
  assert.deepEqual(map.map((s) => s.start), [0, 32, 64]);
  const weak = map.map((s) => ({ ...s, confidence: 0.4 }));
  for (const [scale, level] of [["classic", 9], ["modern", 13]]) {
    const render = (sections, prefs = { Jumps: 0, Holds: 0 }) =>
      generateCharts(grid, attacks, duration, [level], 2, prefs, vocals, scale, sections)[0];
    const chart = render();
    assert.deepEqual(chart, render(map));
    assert.deepEqual(render(weak), render([]));
    const core = (chart, start) => chart.notes
      .filter((n) => n.beat >= start && n.beat < start + 16)
      .map((n) => [n.beat - start, n.lane === 3 ? 0 : n.lane]);
    // Extra pickups may fit, but the original accents keep their panels
    // relative to the incoming foot.
    const shared = (version) => core(version, 0).filter(([beat, lane]) =>
      core(version, 64).some(([b, l]) => b === beat && l === lane),
    ).length;
    assert.equal(shared(chart), core(chart, 0).length);
    assert(shared(chart) > shared(render(weak)));
    assert(core(chart, 32).length < core(chart, 0).length);
    const limits = { Jumps: 0, maxRun: 4, minRecovery: 0.75 };
    const limited = render(map, limits);
    validateFootwork(limited.notes);
    assert.equal(limited.counts.Jumps, 0);
    assert.deepEqual(staminaReport(rowsOf(limited.notes, grid), grid, limits).violations, []);
  }
});

test("corrected boundaries move the reprise and reserve its last measure", () => {
  const sections = [0, 16, 33].map((start, i) => ({
    start, group: i % 2, name: "Part " + i, confidence: 1,
  }));
  const source = repriseBeats(sections, 49);
  assert.equal(source.get(33), 0);
  assert.equal(source.get(44.75), 11.75);
  assert.equal(source.has(45), false);
  assert.equal(source.has(32), false);
});

test("a four-beat pickup shifts the section without moving the beat grid", () => {
  const attacks = [0, 1, 2, 3].map((beat) => ({
    time: timeAtBeat(grid, beat), weight: 0.7,
  }));
  for (const [i, pattern] of [hook, bridge, hook].entries())
    for (const beat of pattern)
      attacks.push({ time: timeAtBeat(grid, 4 + i * 16 + beat), weight: 1 });
  const map = detectSections(grid, attacks, timeAtBeat(grid, 52));
  assert.deepEqual(map.filter((s) => s.confidence).map((s) => s.start), [4, 36]);
});
