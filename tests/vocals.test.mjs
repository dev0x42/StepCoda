import test from "node:test";
import assert from "node:assert/strict";
import { analyze, extract } from "../app/src/analyze.ts";
import { timeAtBeat } from "../app/src/song.ts";
import { generateBatch, validateFootwork } from "../app/src/generate.ts";
import { batchProject } from "../app/src/pack.ts";
import { rowsOf, handRows } from "../app/src/patterns.ts";
import { staminaReport } from "../app/src/stamina.ts";

// Known offbeat harmonic bursts underneath louder kicks and snare noise.
// Keep the ground truth independent of the detector and chart generator.
function songFixture(voiced) {
  const rate = 12000;
  const samples = new Float32Array(34 * rate);
  let rng = 1729;
  const noise = () => (rng = (1664525 * rng + 1013904223) >>> 0) / 2 ** 31 - 1;
  const times = [];
  for (let beat = 0; beat < 64; beat++) {
    const start = 2 + beat * 0.5;
    for (let i = 0; i < rate * 0.2; i++) {
      const t = i / rate;
      samples[start * rate + i] =
        0.55 * Math.sin(2 * Math.PI * 80 * t) * Math.exp(-t * 25) +
        noise() *
          (0.12 * Math.exp(-t * 160) +
            (beat % 2 === 1 ? 0.19 * Math.exp(-t * 32) : 0));
    }
    if (voiced && [0, 2, 3, 5].includes(beat % 8)) {
      const time = start + 0.25;
      times.push(time);
      const pitch = [140, 220, 185, 305][(times.length - 1) % 4];
      for (let i = 0; i < rate * 0.18; i++) {
        const t = i / rate;
        const level = 0.022 * Math.min(1, t / 0.025, (0.18 - t) / 0.08);
        for (let h = 1; h <= 12; h++) {
          samples[time * rate + i] +=
            level *
            Math.sin(2 * Math.PI * h * (pitch * t + 18 * t * t)) *
            (h < 4 ? 1 : 0.65);
        }
      }
    }
  }
  return { samples, rate, times };
}

test("Auto follows quiet voiced accents over a strong beat and preserves the tempo map", () => {
  const { samples, rate, times } = songFixture(true);
  const analysis = analyze(samples, rate);
  const { timing, attacks, vocals } = analysis;
  assert.equal(timing.tempos.length, 1);
  assert(Math.abs(timing.tempos[0].bpm - 120) < 0.1);
  assert(
    times.filter((t) => vocals.some((v) => Math.abs(v.time - t) < 0.06))
      .length >= 30,
  );
  assert.deepEqual(extract(samples, rate).vocals, vocals);
  const render = (prefs, cues = vocals) =>
    generateBatch(
      timing,
      attacks,
      samples.length / rate,
      [7, 9],
      0,
      prefs,
      cues,
    );
  const baseline = render({}, []);
  assert.deepEqual(render({ vocalFocus: 0 }), baseline);
  const auto = render({});
  assert.deepEqual(auto.failed, []);
  const hits = (chart) =>
    times.filter((t) =>
      chart.notes.some((n) => Math.abs(timeAtBeat(timing, n.beat) - t) < 0.06),
    ).length;
  assert(hits(auto.charts[0]) >= times.length * 0.7);
  assert(hits(auto.charts[0]) >= hits(baseline.charts[0]) + 12);
  const withOverride = render({
    vocalFocus: 0,
    overrides: { 7: { vocalFocus: "Recommended" } },
  });
  assert.deepEqual(withOverride.charts, [auto.charts[0], baseline.charts[1]]);
  const pack = batchProject(
    { name: "Synthetic.mp3", sha256: "0".repeat(64), meters: [7], prefs: {} },
    {
      analysis: { ...analysis, review: [] },
      buffer: { duration: samples.length / rate },
      fields: { title: "Synthetic", artist: "Test" },
    },
  );
  assert.deepEqual(pack.accepted.charts[0].notes, auto.charts[0].notes);
});

test("percussion, weak hints and isolated tones fall back to the existing rhythm", () => {
  const { samples, rate } = songFixture(false);
  const { timing, attacks, vocals } = analyze(samples, rate);
  const render = (cues) =>
    generateBatch(
      timing,
      attacks,
      samples.length / rate,
      [4, 7, 8, 9, 10],
      0,
      {},
      cues,
    );
  assert.deepEqual(render(vocals), render([]));
  assert.deepEqual(
    render([
      { time: 2.25, strength: 1 },
      { time: 3.25, strength: 0.05 },
    ]),
    render([]),
  );
});

test("vocal cues follow tempo changes and remain subject to pattern and stamina limits", () => {
  const grid = {
    beatZero: 2,
    tempos: [
      { beat: 0, bpm: 100 },
      { beat: 64, bpm: 144 },
      { beat: 112, bpm: 110 },
    ],
  };
  const attacks = Array.from({ length: 640 }, (_, i) => ({
    time: timeAtBeat(grid, i / 4),
    weight: i % 4 === 0 ? 1 : 0.35,
  }));
  const vocals = Array.from({ length: 160 }, (_, i) => ({
    time: timeAtBeat(grid, i + (i % 2 ? 0.5 : 0.25)),
    strength: 0.9,
  }));
  const prefs = {
    vocalFocus: 10,
    Jumps: 0,
    Holds: 0,
    maxRun: 4,
    minRecovery: 0.75,
  };
  const result = generateBatch(
    grid,
    attacks,
    timeAtBeat(grid, 160),
    [7, 8, 9],
    2,
    prefs,
    vocals,
  );
  assert.deepEqual(result.failed, []);
  for (const chart of result.charts) {
    assert.equal(chart.counts.Holds, 0);
    assert.equal(chart.counts.Jumps, 0);
    assert.deepEqual(handRows(chart.notes), []);
    validateFootwork(chart.notes);
    assert(chart.notes.every((n) => Number.isInteger(n.beat * 4)));
    assert.deepEqual(
      staminaReport(rowsOf(chart.notes, grid), grid, prefs).violations,
      [],
    );
  }
});
