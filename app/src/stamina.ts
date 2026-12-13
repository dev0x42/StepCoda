import { fastGap } from "./effort.ts";
import type { Row, Style } from "./patterns.ts";
import { timeAtBeat, type Timing } from "./song.ts";

// A landing can end a run while its hold continues. Recovery begins only
// after the last occupied panel is free, even across a tempo change.
export function runs(rows: Row[], grid: Timing) {
  const result = [];
  let start = 0,
    free = -Infinity;
  for (const [i, row] of rows.entries()) {
    free = Math.max(free, row.time);
    for (const step of row.steps)
      if (step.endBeat !== undefined)
        free = Math.max(free, timeAtBeat(grid, step.endBeat));
    const next = rows[i + 1];
    if (next && next.time - row.time <= fastGap) continue;
    result.push({
      start: rows[start].time,
      length: row.time - rows[start].time,
      freeAt: free,
      count: i - start + 1,
      gap:
        next && i - start + 1 >= 8 ? Math.max(0, next.time - free) : undefined,
    });
    start = i + 1;
  }
  return result;
}

export function staminaReport(rows: Row[], grid: Timing, style: Style) {
  const groups = runs(rows, grid);
  const { maxRun, minRecovery } = style;
  const longest = groups.reduce((a, b) => (a.length >= b.length ? a : b));
  const rests = groups.filter((r) => r.gap !== undefined);
  const shortest = rests.sort((a, b) => a.gap! - b.gap!)[0];
  const violations = groups.filter(
    (r) =>
      (typeof maxRun === "number" && r.length > maxRun + 1e-8) ||
      (typeof minRecovery === "number" &&
        r.gap !== undefined &&
        r.gap + 1e-8 < minRecovery),
  );
  return { longest, shortest, violations };
}

// Apply after motif placement, so added pickups also respect the limits.
// Prefer dropping pairs of alternating taps to preserve the incoming foot.
export function limitStamina(rows: Row[], grid: Timing, style: Style) {
  const cap = typeof style.maxRun === "number" ? style.maxRun : Infinity;
  const rest = typeof style.minRecovery === "number" ? style.minRecovery : 0;
  if (!Number.isFinite(cap) && !rest) return;
  let start = 0,
    free = -Infinity;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    free = Math.max(free, row.time);
    for (const step of row.steps)
      if (step.endBeat !== undefined)
        free = Math.max(free, timeAtBeat(grid, step.endBeat));
    const next = rows[i + 1];
    if (!next) break;
    const ends = next.time - row.time > fastGap;
    if (!ends && next.time - rows[start].time <= cap + 1e-8) continue;
    const resume = i - start + 1 >= 8 ? free + rest : -Infinity;
    let j = i + 1;
    while (
      j < rows.length &&
      (rows[j].time - row.time <= fastGap || rows[j].time + 1e-8 < resume)
    )
      j++;
    if (
      j > i + 1 &&
      j + 1 < rows.length &&
      rows[j].time - row.time < 0.6 &&
      rows[j].steps.length === 1 &&
      row.steps.length === 1 &&
      row.steps[0].foot === rows[j].steps[0].foot
    )
      j++;
    rows.splice(i + 1, j - i - 1);
    start = i + 1;
  }
}
