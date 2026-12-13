import { readdirSync } from "node:fs";
import { join } from "node:path";
import { readReference } from "./reference.mjs";
import { effort } from "../app/src/effort.ts";
function group(rows) {
  const meters = {};
  for (let meter = 1; meter <= 10; meter++) {
    const charts = rows.filter((r) => r.meter === meter);
    if (!charts.length) continue;
    const result = (meters[meter] = { count: charts.length });
    for (const key of Object.keys(charts[0].stats)) {
      const sorted = charts.map((row) => row.stats[key]).sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      result[key] = Number(
        ((sorted[mid] + sorted[Math.ceil(sorted.length / 2) - 1]) / 2).toFixed(
          3,
        ),
      );
    }
  }
  return meters;
}

const root = process.argv[2] ?? "Song References";
const samples = { calibration: [], evaluation: [] };
const songs = { calibration: new Set(), evaluation: new Set() };
for (const file of readdirSync(root, { recursive: true }).filter((s) =>
  /\.sm$/i.test(s),
)) {
  const { split, key, grid, stops, charts } = readReference(join(root, file));
  for (const chart of charts) {
    songs[split].add(key);
    samples[split].push({
      meter: chart.meter,
      stats: effort(chart, grid, stops),
    });
  }
}
if (!samples.calibration.length)
  throw new Error("No singles charts for calibration");
for (const split of ["calibration", "evaluation"]) {
  console.error(
    split,
    songs[split].size,
    "songs",
    samples[split].length,
    "charts",
  );
  if (split === "calibration")
    console.log(JSON.stringify(group(samples[split]), null, 2));
  else console.error(JSON.stringify(group(samples[split])));
}
