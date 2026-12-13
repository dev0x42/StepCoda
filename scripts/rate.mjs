// Offline checks for the provisional effort scale. Only aggregate errors
// leave this script. Keep the same whole-recording split as profile.mjs.
import { readFileSync, readdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { readReference } from "./reference.mjs";
import { estimateDifficulty } from "../app/src/difficulty.ts";
import { readProject } from "../app/src/project.ts";

const round = (n) => Number(n.toFixed(3));
export function errors(rows) {
  if (!rows.length) return { charts: 0 };
  const mean = (fn) =>
    round(rows.reduce((sum, r) => sum + fn(r), 0) / rows.length);
  return {
    charts: rows.length,
    estimatedMAE: mean((r) => Math.abs(r.estimate - r.rating)),
    targetMAE: mean((r) => Math.abs(r.meter - r.rating)),
    bias: mean((r) => r.estimate - r.rating),
    withinOne: mean((r) => Math.abs(r.estimate - r.rating) <= 1),
  };
}
export function audit(root) {
  const rows = [];
  const songs = new Set();
  for (const file of readdirSync(root, { recursive: true }).filter((f) =>
    /\.sm$/i.test(f),
  )) {
    const { split, key, grid, charts, stops } = readReference(join(root, file));
    if (split !== "evaluation") continue;
    songs.add(key);
    for (const chart of charts) {
      const { estimate, stats } = estimateDifficulty(chart, grid, stops);
      if (estimate === undefined)
        throw new Error("A chart has fewer than two landings.");
      // Published meters are the only known labels here. Repeating that
      // meter is a circular zero-error baseline, not an independent rating.
      rows.push({
        meter: chart.meter,
        rating: chart.meter,
        estimate,
        seconds: stats.activeSeconds,
      });
    }
  }
  if (!rows.length) throw new Error("No held-out singles found.");
  return {
    songs: songs.size,
    overall: errors(rows),
    byMeter: Object.fromEntries(
      Array.from({ length: 10 }, (_, i) => [
        i + 1,
        errors(rows.filter((r) => r.meter === i + 1)),
      ]),
    ),
    byActiveSeconds: {
      under75: errors(rows.filter((r) => r.seconds < 75)),
      "75toUnder105": errors(
        rows.filter((r) => r.seconds >= 75 && r.seconds < 105),
      ),
      "105toUnder150": errors(
        rows.filter((r) => r.seconds >= 105 && r.seconds < 150),
      ),
      "150plus": errors(rows.filter((r) => r.seconds >= 150)),
    },
  };
}
export function comparePair(meter, a, b, ratings = []) {
  if (a.source.sha256 !== b.source.sha256)
    throw new Error("Use two versions of the same recording.");
  const estimates = [a, b].map((p) => {
    const c = p.accepted?.charts.find((c) => c.meter === meter);
    if (!c)
      throw new Error("Both projects need an accepted chart for this meter.");
    const { estimate } = estimateDifficulty(c, p.accepted.grid);
    if (estimate === undefined)
      throw new Error("Add more steps before comparing versions.");
    return estimate;
  });
  const change = round(estimates[1] - estimates[0]);
  const result = { meter, estimates, change };
  if (!ratings.length) return result;
  if (
    ratings.length !== 2 ||
    ratings.some((n) => !Number.isFinite(n) || n <= 0)
  )
    throw new Error("Supply two positive pad ratings or leave both out.");
  const observedChange = round(ratings[1] - ratings[0]);
  return {
    ...result,
    ratings,
    observedChange,
    directionAgrees: Math.sign(change) === Math.sign(observedChange),
    ...errors(
      estimates.map((estimate, i) => ({ meter, estimate, rating: ratings[i] })),
    ),
  };
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [arg, meter, a, b, ...ratings] = process.argv.slice(2);
  const load = (path) => readProject(readFileSync(path, "utf8"));
  if (arg === "--pair" && !b)
    throw new Error(
      "Use --pair METER FIRST.ddr.json SECOND.ddr.json [RATING_A RATING_B]",
    );
  const result =
    arg === "--pair"
      ? comparePair(Number(meter), load(a), load(b), ratings.map(Number))
      : audit(arg ?? "Song References");
  console.log(JSON.stringify(result, null, 2));
}
