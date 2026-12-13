import {
  validateEditedSteps,
  validateFootwork,
  type GeneratedChart,
} from "./generate.ts";
import { describeChart } from "./project.ts";
import {
  rowsOf,
  scan,
  styleFor,
  type Preferences,
  type Step,
} from "./patterns.ts";
import { timeAtBeat, type Timing } from "./song.ts";
import { fastGap } from "./effort.ts";
import { staminaReport } from "./stamina.ts";
import type { Passage } from "./passage.ts";

// Only complete events inside [start, end) may be replaced. Preserve the
// entire row of a hold reaching the far edge, including any second head.
export function sectionBounds(
  current: GeneratedChart,
  grid: Timing,
  range: Passage,
) {
  const time = (beat: number) => timeAtBeat(grid, beat);
  const inside = (beat: number) =>
    time(beat) >= range.start - 1e-7 && time(beat) < range.end - 1e-7;
  const extendsPast = (n: Step) =>
    n.endBeat !== undefined && time(n.endBeat) >= range.end - 1e-7;
  const protectedRows = new Set(
    current.notes
      .filter((n) => inside(n.beat) && extendsPast(n))
      .map((n) => n.beat),
  );
  const mutable = (n: Step) => inside(n.beat) && !protectedRows.has(n.beat);
  const fixed = current.notes.filter((n) => !mutable(n));
  return { fixed, mutable, extendsPast, time };
}
export function joinSection(
  current: GeneratedChart,
  proposal: GeneratedChart,
  grid: Timing,
  range: Passage,
  prefs: Preferences,
) {
  const { fixed, mutable, extendsPast, time } = sectionBounds(
    current,
    grid,
    range,
  );
  const changes = proposal.notes.filter(mutable);
  if (!changes.length || changes.some(extendsPast)) return;
  const same = (list: Step[]) =>
    JSON.stringify(list.map((n) => [n.beat, n.lane, n.endBeat]));
  if (same(current.notes.filter(mutable)) === same(changes)) return;
  const notes = [...fixed, ...changes].sort((a, b) => a.beat - b.beat);
  const style = styleFor(prefs, current.meter);
  const rows = rowsOf(notes, grid);
  try {
    if (current.edited) validateEditedSteps(notes);
    else
      validateFootwork(
        notes,
        !!style.Crossovers && style.Crossovers !== "None",
      );
  } catch {
    return;
  }
  const changed = new Set(changes);
  let heldUntil = -Infinity;
  const releases = new Map<number, { time: number; added: boolean }>();

  for (const [i, row] of rows.entries()) {
    const added = row.steps.some((n) => changed.has(n));
    const prev = rows[i - 1];
    if (added && row.beat < heldUntil && style.freeFoot === 0) return;
    for (const n of row.steps) {
      const release = releases.get(n.foot);
      if (
        release &&
        added !== release.added &&
        row.time - release.time < 0.13 - 1e-7
      )
        return;
      if (n.endBeat !== undefined) {
        heldUntil = Math.max(heldUntil, n.endBeat);
        releases.set(n.foot, { time: time(n.endBeat), added });
      }
    }
    if (!prev || added === prev.steps.some((n) => changed.has(n))) continue;
    // The incoming/outgoing step must leave time to change panels. Never
    // force a quick double step, a switch on one panel or a jump collision.
    const gap = row.time - prev.time;
    if (gap < 0.1 - 1e-7) return;
    if (gap <= fastGap)
      for (const a of prev.steps)
        for (const b of row.steps) {
          if (
            a.lane === b.lane ||
            (prev.steps.length === 1 &&
              row.steps.length === 1 &&
              a.foot === b.foot)
          )
            return;
        }
  }
  for (const hit of scan(rows)) {
    if (style[hit.kind] !== "None") continue;
    // Include neighboring gaps used to classify isolated triples and gallops.
    if (
      rows[Math.max(0, hit.start - 1)].time < range.end &&
      rows[Math.min(rows.length - 1, hit.end + 1)].time >= range.start
    )
      return;
  }
  const { violations } = staminaReport(rows, grid, style);
  const recovery =
    typeof style.minRecovery === "number" ? style.minRecovery : 0;
  if (
    violations.some(
      (r) =>
        r.start < range.end &&
        Math.max(r.start + r.length + fastGap, r.freeAt + recovery) >=
          range.start,
    )
  )
    return;
  return describeChart(
    { ...current, notes, seed: proposal.seed, version: proposal.version },
    grid,
  );
}
