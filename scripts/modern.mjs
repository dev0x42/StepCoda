// Local-only profiling. Ratings contain facts, with no audio or note data.
// Each row is [title, SP difficulty, published modern meter, landing count].
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { readReference } from "./reference.mjs";
import { modernDifficulty } from "../app/src/difficulty.ts";
import { measureEffort } from "../app/src/effort.ts";

const names = {
  Beginner: "BEGINNER",
  Easy: "BASIC",
  Medium: "DIFFICULT",
  Hard: "EXPERT",
  Challenge: "CHALLENGE",
};
const normalize = (title) =>
  title
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
const key = (...values) => JSON.stringify(values);

export function matchRatings(ratings, folders) {
  const levels = new Map(),
    seen = new Set(),
    rows = [];
  for (const [title, difficulty, level, count] of ratings ?? []) {
    if (!Number.isInteger(level) || level < 1 || level > 19) continue;
    const id = key(normalize(title), difficulty, count);
    levels.set(id, levels.has(id) && levels.get(id) !== level ? 0 : level);
  }
  for (const root of folders) {
    for (const file of readdirSync(root, { recursive: true }).sort()) {
      if (!/\.sm$/i.test(file)) continue;
      let ref;
      try {
        ref = readReference(join(root, file), { modern: true });
      } catch {
        continue;
      }
      const { title, grid, stops, charts } = ref;
      if (
        !title ||
        !normalize(title) ||
        stops.some((s) => !(s.seconds >= 0)) ||
        !grid.tempos.every(
          ({ bpm, beat }, i, a) =>
            bpm < 1000 && (!i ? beat === 0 : beat > a[i - 1].beat),
        )
      )
        continue;
      const song = normalize(title);
      const test = createHash("sha256").update(song).digest()[0] % 5 === 0;
      for (const chart of charts) {
        const count = new Set(chart.notes.map((n) => n.beat)).size;
        const id = key(song, names[chart.difficulty], count);
        // A community pack can be scored on its own labels for a separate
        // evaluation. Never mix those examples into the matched profiles.
        const meter = ratings ? levels.get(id) : chart.meter;
        if (meter > 19) continue;
        if (!meter || (ratings && seen.has(id))) continue;
        const { stats } = measureEffort(chart, grid, stops);
        if (
          stats.activeSeconds < 40 ||
          stats.activeSeconds > 180 ||
          !Object.values(stats).every(Number.isFinite)
        )
          continue;
        seen.add(id);
        rows.push({ meter, stats, test: !ratings || test, song });
      }
    }
  }
  return rows;
}

export function summarize(rows) {
  return Array.from({ length: 19 }, (_, i) => {
    const samples = rows.filter((r) => r.meter === i + 1 && !r.test);
    if (!samples.length) return null;
    const profile = { count: samples.length };
    for (const field of Object.keys(samples[0].stats)) {
      const sorted = samples.map((r) => r.stats[field]).sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      profile[field] = +(
        (sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) /
        2
      ).toFixed(3);
    }
    return profile;
  });
}

export function evaluate(rows) {
  const errors = rows
    .filter((r) => r.test)
    .map((r) => Math.abs(modernDifficulty(r.stats) - r.meter));
  return {
    evaluated: errors.length,
    meanAbsoluteError: errors.length
      ? errors.reduce((a, b) => a + b, 0) / errors.length
      : null,
  };
}

if (import.meta.main) {
  const [input, ...folders] = process.argv.slice(2);
  if (!folders.length)
    throw new Error(
      "Supply ratings.json or --audit and one or more SM folders",
    );
  const audit = input === "--audit";
  const rows = matchRatings(
    audit ? null : JSON.parse(readFileSync(input, "utf8")),
    folders,
  );
  if (!rows.length) throw new Error("No matching songs");
  console.error(
    new Set(rows.map((r) => r.song)).size,
    "titles,",
    rows.length,
    "charts",
  );
  // Evaluate the current checked-in estimator even if the input changes.
  console.error(evaluate(rows));
  if (!audit) console.log(JSON.stringify(summarize(rows), null, 2));
}
