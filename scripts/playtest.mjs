// Local reference audit. The automatic pass sees the audio and requested
// meters only. The second pass borrows timing, never the authored arrows.
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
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

function evaluate(song, analysis, ref, style, seed) {
  const meters = [...new Set(ref.charts.map((c) => c.meter))];
  const { timing, attacks, vocals, duration, review } = analysis;
  const auto = generateBatch(
    timing,
    attacks,
    duration,
    meters,
    seed,
    {},
    vocals,
  );
  const trial =
    style &&
    generateBatch(
      timing,
      attacks,
      duration,
      meters,
      seed,
      style.follow ? {} : style.prefs,
      vocals,
    );
  const checked = ref.stops.length
    ? null
    : generateBatch(ref.grid, attacks, duration, meters, seed, {}, vocals);
  const pairs = ref.charts.map((chart) => {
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
    song,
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

export function audit(
  root,
  style,
  { pack = false, seed = 0, decode = analyzeMP3 } = {},
) {
  if (!Number.isSafeInteger(seed) || seed < 0)
    throw new Error("Invalid variation seed.");
  const meters = pack ? [8, 9, 10] : [7, 8, 9, 10];
  const results = [];
  for (const rel of readdirSync(root, { recursive: true })
    .filter((s) => /\.sm$/i.test(s))
    .sort()) {
    const path = join(root, rel);
    const ref = readReference(path);
    if (!pack && ref.split !== "evaluation") continue;
    const charts = ref.charts.filter((c) => meters.includes(c.meter));
    if (!charts.length) continue;
    const dir = dirname(path);
    const music = pack ? ref.music.toLowerCase() : ref.key + ".mp3";
    const candidates = readdirSync(dir).filter(
      (name) => /\.(mp3|ogg)$/i.test(name) && name.toLowerCase() === music,
    );
    if (candidates.length !== 1)
      throw new Error("Expected one matching MP3 or OGG for " + rel);
    // Different songs in a pack often share the filename Music.ogg.
    const song = pack ? join(dirname(rel), candidates[0]) : candidates[0];
    results.push(
      evaluate(
        song,
        decode(join(dir, candidates[0])),
        { ...ref, charts },
        style,
        seed,
      ),
    );
  }
  if (!results.length)
    throw new Error(
      pack
        ? "No meter 8–10 pairs found."
        : "No held-out meter 7–10 pairs found.",
    );
  const summary = Object.fromEntries(
    meters.map((m) => [m, summarize(results, m, !!style)]),
  );
  return {
    generatorVersion,
    seed,
    style,
    summary,
    effort: effortAudit(results),
    results,
  };
}

if (import.meta.main) {
  const [root = "Song References", option, path, ...extra] =
    process.argv.slice(2);
  if (root === "--pack") {
    if (!option || extra.length)
      throw new Error("Use playtest.mjs --pack DIRECTORY [SEED]");
    console.log(
      JSON.stringify(
        audit(option, undefined, { pack: true, seed: Number(path ?? 0) }),
        null,
        2,
      ),
    );
  } else {
    if (option !== undefined && (option !== "--style" || !path || extra.length))
      throw new Error(
        "Use playtest.mjs DIRECTORY [--style FILE.ddrstyle.json]",
      );
    const style = path && importStyle(readFileSync(path, "utf8"));
    console.log(JSON.stringify(audit(root, style), null, 2));
  }
}
