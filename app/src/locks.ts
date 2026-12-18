import type { Step } from "./patterns.ts";
import type { GeneratedChart } from "./generate.ts";

export interface BeatRange {
  start: number;
  end: number;
}
export type MeterLocks = Record<number, BeatRange[]>;

export function validRange(range: BeatRange, end: number) {
  return Number.isFinite(range.start) && Number.isFinite(range.end) &&
    range.start >= 0 && range.start < range.end && range.end <= end + 1e-7;
}

export function overlaps(a: BeatRange, b: BeatRange) {
  return a.start < b.end && b.start < a.end;
}

export function validLocks(
  locks: MeterLocks,
  charts: { meter: number }[],
  end: number,
) {
  return !!locks && typeof locks === "object" && !Array.isArray(locks) &&
    Object.entries(locks).every(([meter, list]) =>
      charts.some((c) => String(c.meter) === meter) &&
      Array.isArray(list) && list.length > 0 && list.length <= 1000 &&
      list.every((range, i) =>
        validRange(range, end) && (!i || range.start >= list[i - 1].end)
      )
    );
}

// A hold still occupies its panel at release. Protect the whole head row,
// including a jump partner outside the start of the locked interval.
export function lockedRows(notes: Step[], locks: BeatRange[]) {
  const touches = (n: Step) => locks.some((r) =>
    n.beat < r.end && (n.endBeat ?? n.beat) >= r.start
  );
  const heads = new Set(notes.filter(touches).map((n) => n.beat));
  return (n: Step) => heads.has(n.beat) || touches(n);
}

export function checkLocks(current: GeneratedChart, notes: Step[], locks: BeatRange[]) {
  if (!locks.length) return;
  const protectedNotes = (list: Step[]) => list
    .filter(lockedRows(list, locks))
    .map((n) => [n.beat, n.lane, n.endBeat, n.foot]);
  if (JSON.stringify(protectedNotes(current.notes)) !== JSON.stringify(protectedNotes(notes)))
    throw new Error("This would change locked steps or a crossing hold. Unlock the range first.");
}
