// The default audit uses the same split as profile.mjs. --pack scores every
// classic singles chart in an additional collection without training on it.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { readReference } from "./reference.mjs";
import { estimateDifficulty } from "../app/src/difficulty.ts";
import { compareRatings } from "../app/src/personal.ts";
import { readRatings } from "../app/src/ratings.ts";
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
// Always compare both readings on the same charts, grouped only after scoring.
export function compareGrades(rows) {
  const summarize = (group) => {
    const before = errors(
      group.map((row) => ({ ...row, estimate: row.baseEstimate })),
    );
    const after = errors(group);
    return {
      charts: group.length,
      baseMAE: before.estimatedMAE,
      adjustedMAE: after.estimatedMAE,
      baseBias: before.bias,
      adjustedBias: after.bias,
    };
  };
  return {
    middle: summarize(rows.filter((r) => r.meter >= 5 && r.meter <= 7)),
    hard: summarize(rows.filter((r) => r.meter >= 8)),
    byMeter: Object.fromEntries(
      [5, 6, 7, 8, 9, 10].map((meter) => [
        meter,
        summarize(rows.filter((r) => r.meter === meter)),
      ]),
    ),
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
      const { estimate, baseEstimate, stats } = estimateDifficulty(
        chart,
        grid,
        stops,
      );
      if (estimate === undefined)
        throw new Error("A chart has fewer than two landings.");
      // Published meters are the only known labels here. Repeating that
      // meter is a circular zero-error baseline, not an independent rating.
      rows.push({
        meter: chart.meter,
        rating: chart.meter,
        baseEstimate,
        estimate,
        seconds: stats.activeSeconds,
      });
    }
  }
  if (!rows.length) throw new Error("No held-out singles found.");
  return {
    songs: songs.size,
    overall: errors(rows),
    comparison: compareGrades(rows),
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
export function auditPack(root) {
  const rows = [];
  const files = readdirSync(root, { recursive: true })
    .filter((name) => /\.sm$/i.test(name))
    .sort();
  for (const file of files) {
    const { grid, charts, stops } = readReference(join(root, file));
    for (const [index, chart] of charts.entries()) {
      const { estimate, baseEstimate, stats } = estimateDifficulty(
        chart,
        grid,
        stops,
      );
      if (estimate === undefined)
        throw new Error("Too few landings in " + file);
      rows.push({
        file,
        chart: index + 1,
        meter: chart.meter,
        rating: chart.meter,
        baseEstimate,
        estimate,
        difference: round(estimate - chart.meter),
        seconds: round(stats.activeSeconds),
        rowsPerSecond: round(stats.rowsPerSecond),
        peakSixteenSeconds: stats.peakSixteenSeconds,
        longestRun: round(stats.runSeconds),
        recovery: round(stats.recovery),
      });
    }
  }
  if (!rows.length) throw new Error("No classic singles found.");
  return {
    files: files.length,
    overall: errors(rows),
    comparison: compareGrades(rows),
    byMeter: Object.fromEntries(
      Array.from({ length: 10 }, (_, i) => [
        i + 1,
        errors(rows.filter((r) => r.meter === i + 1)),
      ]),
    ),
    rows,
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

if (import.meta.main) {
  const [arg, meter, a, b, ...ratings] = process.argv.slice(2);
  const load = (path) => readProject(readFileSync(path, "utf8"));
  if (arg === "--pair" && !b)
    throw new Error(
      "Use --pair METER FIRST.ddr.json SECOND.ddr.json [RATING_A RATING_B]",
    );
  if (arg === "--profile") {
    const ratings = readRatings(readFileSync(meter, "utf8"));
    const report = scale => compareRatings(ratings, scale) ?? "Insufficient recordings";
    console.log(JSON.stringify({ classic: report("classic"), modern: report("modern") }, null, 2));
    process.exit(0);
  }
  const result =
    arg === "--pack"
      ? auditPack(meter)
      : arg === "--pair"
        ? comparePair(Number(meter), load(a), load(b), ratings.map(Number))
        : audit(arg ?? "Song References");
  console.log(JSON.stringify(result, null, 2));
}
