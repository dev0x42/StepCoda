import { analyzeMP3 } from "./analyze-mp3.mjs";
import { readReference } from "./reference.mjs";
import { generateCharts } from "../app/src/generate.ts";
import { effort } from "../app/src/effort.ts";
import { timeAtBeat } from "../app/src/song.ts";

const [, , mp3, simfile, rating = "7"] = process.argv;
const meter = Number(rating);
if (!mp3 || !simfile)
  throw new Error("Supply the MP3 path, SM path and optional meter.");
const { timing, attacks, vocals, duration } = analyzeMP3(mp3);
const [generated] = generateCharts(
  timing,
  attacks,
  duration,
  [meter],
  0,
  {},
  vocals,
);

// Only open the authored steps after generation.
const ref = readReference(simfile);
if (ref.split !== "evaluation")
  throw new Error("Choose a song from the evaluation split.");
const authored = ref.charts.find((c) => c.meter === meter);
if (!authored) throw new Error("No singles chart at the requested meter.");
function summarize(chart, grid, stops = []) {
  const rows = new Set(chart.notes.map((n) => n.beat));
  return {
    bpm: grid.tempos[0].bpm,
    beatZero: grid.beatZero.toFixed(3),
    arrows: chart.notes.length,
    jumps: chart.notes.length - rows.size,
    holds: chart.notes.filter((n) => n.endBeat !== undefined).length,
    ...Object.fromEntries(
      Object.entries(effort(chart, grid, stops)).map(([k, v]) => [
        k,
        Number(v.toFixed(3)),
      ]),
    ),
  };
}
console.log(
  "Meter",
  meter,
  "generator",
  generated.version,
  "seed",
  generated.seed,
);
console.table({
  generated: summarize(generated, timing),
  authored: summarize(authored, ref.grid, ref.stops),
});

// Find two occurrences of the same eight-beat rhythm. Compare step times,
// allowing different beat-zero conventions and different panel choices.
const phrases = new Map();
for (const beat of new Set(authored.notes.map((n) => n.beat))) {
  const start = Math.floor(beat / 8) * 8;
  if (!phrases.has(start)) phrases.set(start, []);
  phrases.get(start).push(beat - start);
}
const seen = new Map();
const times = generated.notes.map((n) => timeAtBeat(timing, n.beat));
for (const [start, steps] of phrases) {
  if (steps.length < 8 || steps.every(Number.isInteger)) continue;
  const key = steps.join(",");
  const first = seen.get(key);
  if (first === undefined) {
    seen.set(key, start);
    continue;
  }
  if (start - first < 16) continue;
  for (const from of [first, start]) {
    const expected = steps.map(
      (b) =>
        timeAtBeat(ref.grid, from + b) +
        ref.stops.reduce(
          (sum, s) => sum + (from + b > s.beat ? s.seconds : 0),
          0,
        ),
    );
    const matched = expected.filter((t) =>
      times.some((actual) => Math.abs(actual - t) <= 0.08),
    );
    console.log(
      "At",
      expected[0].toFixed(2),
      "s,",
      matched.length,
      "of",
      steps.length,
      "authored rows within 80 ms",
    );
  }
  break;
}
