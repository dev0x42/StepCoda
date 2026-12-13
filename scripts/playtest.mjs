// Local reference audit. The automatic pass sees the MP3 and requested
// meters only. The second pass borrows timing, never the authored arrows.
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, basename } from "node:path";
import { analyzeMP3 } from "./analyze-mp3.mjs";
import { readReference } from "./reference.mjs";
import { generateBatch, generatorVersion } from "../app/src/generate.ts";
import { timeAtBeat } from "../app/src/song.ts";
import { effort, fastGap } from "../app/src/effort.ts";
import { rawDifficulty } from "../app/src/difficulty.ts";
import { importStyle } from "../app/src/presets.ts";

export function measure(chart, grid, stops = []) {
  const rows = new Map();
  for (const n of chart.notes) rows.set(n.beat, (rows.get(n.beat) ?? 0) + 1);
  const times = [...rows.keys()].map(
    (beat) =>
      timeAtBeat(grid, beat) +
      stops.reduce((t, s) => (beat > s.beat ? t + s.seconds : t), 0),
  );
  const stats = effort(chart, grid, stops);
  let start = 0,
    longestStart = times[0],
    longest = 0;
  for (let i = 1; i < times.length; i++) {
    if (times[i] - times[i - 1] > fastGap) start = i;
    if (times[i] - times[start] > longest) {
      longest = times[i] - times[start];
      longestStart = times[start];
    }
  }
  return {
    times,
    stats: {
      ...stats,
      longestStart,
      rows: times.length,
      arrows: chart.notes.length,
      jumps: [...rows.values()].filter((n) => n === 2).length,
      holds: chart.notes.filter((n) => n.endBeat !== undefined).length,
    },
  };
}

// Match each landing at most once. Count surplus and missing landings separately.
export function overlap(actual, expected) {
  let i = 0,
    j = 0,
    matched = 0;
  while (i < actual.length && j < expected.length) {
    if (actual[i] < expected[j] - 0.08) i++;
    else if (expected[j] < actual[i] - 0.08) j++;
    else {
      i++;
      j++;
      matched++;
    }
  }
  return {
    matched,
    extra: actual.length - matched,
    missed: expected.length - matched,
  };
}

function score(batch, meter, grid, reference) {
  const chart = batch.charts.find((c) => c.meter === meter);
  if (!chart)
    return { failed: batch.failed.find((f) => f.meter === meter).reason };
  const { stats, times } = measure(chart, grid);
  return { ...stats, ...overlap(times, reference.times) };
}

function evaluate(mp3, ref, style) {
  const meters = [
    ...new Set(ref.charts.map((c) => c.meter).filter((m) => m >= 7)),
  ];
  const { timing, attacks, vocals, duration, review } = analyzeMP3(mp3);
  const auto = generateBatch(timing, attacks, duration, meters, 0, {}, vocals);
  const trial =
    style &&
    generateBatch(
      timing,
      attacks,
      duration,
      meters,
      0,
      style.follow ? {} : style.prefs,
      vocals,
    );
  const checked = ref.stops.length
    ? null
    : generateBatch(ref.grid, attacks, duration, meters, 0, {}, vocals);
  const pairs = ref.charts
    .filter((c) => meters.includes(c.meter))
    .map((chart) => {
      const original = measure(chart, ref.grid, ref.stops);
      return {
        meter: chart.meter,
        original: original.stats,
        auto: score(auto, chart.meter, timing, original),
        ...(trial && { trial: score(trial, chart.meter, timing, original) }),
        referenceTiming: checked
          ? score(checked, chart.meter, ref.grid, original)
          : null,
      };
    });
  return {
    song: basename(mp3),
    timing,
    review,
    authoredTiming: ref.grid,
    stops: ref.stops,
    pairs,
  };
}

// A song can have two different singles charts at the same meter. Give
// each recording one vote by averaging its variants before taking medians.
export function summarize(results, meter, includeTrial = false) {
  const groups = new Map();
  for (const { song, pairs } of results) {
    for (const pair of pairs) {
      if (pair.meter !== meter) continue;
      const key = song.toLowerCase();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(pair);
    }
  }
  const all = [...groups.values()];
  const summary = { songs: groups.size, charts: all.flat().length };
  const passes = ["auto", "referenceTiming"];
  if (includeTrial) passes.push("trial");
  for (const pass of passes) {
    // When a style fails on a song, exclude that song from both sides
    // of the trial comparison. Preserve the full original audit as well.
    const baseline = pass === "trial" ? "auto" : "original";
    const eligible = all.filter((group) =>
      group.every((p) => p[pass] && !p[pass].failed && !p[baseline].failed),
    );
    const medians = {};
    for (const field of [
      "rowsPerSecond",
      "runSeconds",
      "fastRowShare",
      "recovery",
      "jumps",
      "holds",
    ]) {
      function medianOf(key) {
        const values = eligible
          .map(
            (group) =>
              group.reduce((sum, p) => sum + p[key][field], 0) / group.length,
          )
          .sort((a, b) => a - b);
        if (!values.length) return null;
        const mid = Math.floor(values.length / 2);
        return (values[mid] + values[Math.floor((values.length - 1) / 2)]) / 2;
      }
      medians[field] = {
        [baseline]: medianOf(baseline),
        [pass === "trial" ? "trial" : "generated"]: medianOf(pass),
      };
    }
    summary[pass] = { compared: eligible.length, medians };
  }
  return summary;
}

// Count each recording once per meter, including failed requests.
// Compare generated effort to the requested meter independently of SM accuracy.
export function effortAudit(results) {
  const groups = new Map();
  for (const { pairs, timing } of results) {
    for (const { meter, auto } of new Map(
      pairs.map((p) => [p.meter, p]),
    ).values()) {
      const bpm = timing.tempos[0].bpm;
      const tempo = bpm < 120 ? "<120" : bpm < 160 ? "120–159" : "160+";
      const length = auto.failed
        ? "unknown"
        : auto.activeSeconds < 75
          ? "<75s"
          : auto.activeSeconds < 150
            ? "75–149s"
            : "150s+";
      for (const key of [
        "Meter " + meter,
        "Initial BPM " + tempo,
        "Active " + length,
      ]) {
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(auto.failed ? null : rawDifficulty(auto) - meter);
      }
    }
  }
  return Object.fromEntries(
    Array.from(groups, ([name, values]) => {
      const sorted = values.filter((n) => n !== null).sort((a, b) => a - b);
      const n = sorted.length;
      const mean = (fn) =>
        n ? sorted.reduce((s, x) => s + fn(x), 0) / n : null;
      return [
        name,
        {
          count: n,
          failed: values.length - n,
          bias: mean((x) => x),
          mae: mean(Math.abs),
          errors: sorted,
        },
      ];
    }),
  );
}

export function audit(root, style) {
  const results = [];
  for (const rel of readdirSync(root, { recursive: true })
    .filter((s) => /\.sm$/i.test(s))
    .sort()) {
    const path = join(root, rel);
    const ref = readReference(path);
    if (ref.split !== "evaluation" || !ref.charts.some((c) => c.meter >= 7))
      continue;
    const dir = dirname(path);
    const candidates = readdirSync(dir).filter(
      (name) => name.toLowerCase() === ref.key + ".mp3",
    );
    if (candidates.length !== 1)
      throw new Error("Expected one matching MP3 for " + rel);
    const mp3 = join(dir, candidates[0]);
    results.push(evaluate(mp3, ref, style));
  }
  if (!results.length) throw new Error("No held-out meter 7–10 pairs found.");
  const summary = Object.fromEntries(
    [7, 8, 9, 10].map((m) => [m, summarize(results, m, !!style)]),
  );
  return {
    generatorVersion,
    seed: 0,
    style,
    summary,
    effort: effortAudit(results),
    results,
  };
}

if (import.meta.main) {
  const [root = "Song References", option, path, ...extra] =
    process.argv.slice(2);
  if (option !== undefined && (option !== "--style" || !path || extra.length))
    throw new Error("Use playtest.mjs DIRECTORY [--style FILE.ddrstyle.json]");
  const style = path && importStyle(readFileSync(path, "utf8"));
  console.log(JSON.stringify(audit(root, style), null, 2));
}
