import { validateEditedSteps } from "./generate.ts";
import { checkLocks, overlaps, validRange, type BeatRange } from "./locks.ts";
import { handRows, type Step } from "./patterns.ts";
import type { GeneratedChart } from "./generate.ts";

// The clipboard and its offsets use beats. A crossing freeze cannot be
// copied or replaced in pieces, including the other head of a jump.
export function copyRange(notes: Step[], range: BeatRange) {
  const inside = notes.filter((n) => n.beat >= range.start && n.beat < range.end);
  const crossing = new Set(inside
    .filter((n) => n.endBeat !== undefined && n.endBeat >= range.end)
    .map((n) => n.beat));
  const whole = inside.filter((n) => !crossing.has(n.beat));
  if (!whole.length) throw new Error("Choose a range with at least one complete arrow.");
  return {
    range,
    notes: whole.map((n) => ({ ...n })),
    omitted: crossing.size + notes.filter((n) =>
      n.beat < range.start && n.endBeat !== undefined && n.endBeat >= range.start
    ).length,
  };
}

export function previewPaste(
  chart: GeneratedChart,
  clip: ReturnType<typeof copyRange>,
  start: number,
  songEnd: number,
  locks: BeatRange[],
  replace: boolean,
) {
  const shift = start - clip.range.start;
  const target = { start, end: clip.range.end + shift };
  if (!validRange(target, songEnd))
    throw new Error("The copied range must fit inside the song.");
  if (locks.some((r) => overlaps(target, r)))
    throw new Error("The destination overlaps a lock. Unlock it or move the paste.");
  const shifted = (beat: number) => {
    const value = beat + shift;
    if (!Number.isSafeInteger(value * 48))
      throw new Error("Use a destination on the same beat subdivision as the start.");
    return value;
  };
  const protectedRows = new Set(chart.notes
    .filter((n) => n.beat < target.end && n.endBeat !== undefined && n.endBeat >= target.end)
    .map((n) => n.beat));
  const fixed = chart.notes.filter((n) => !replace ||
    n.beat < target.start || n.beat >= target.end || protectedRows.has(n.beat));
  const incoming: Step[] = [];
  const collisions: Step[] = [];
  // Both lists are sorted. Keep the latest release per lane while merging.
  let index = 0;
  const until = [-Infinity, -Infinity, -Infinity, -Infinity];
  const busy = [-Infinity, -Infinity, -Infinity, -Infinity];
  for (const note of clip.notes) {
    const n = { ...note, beat: shifted(note.beat) };
    if (note.endBeat !== undefined) n.endBeat = shifted(note.endBeat);
    while (index < fixed.length && fixed[index].beat <= n.beat) {
      const other = fixed[index++];
      until[other.lane] = busy[other.foot] = other.endBeat ?? other.beat;
    }
    // Reserve every existing contact through the proposed release. A free
    // lane may still need a foot committed to a later tap in the same span.
    let hit = until[n.lane] >= n.beat || protectedRows.has(n.beat);
    const free = busy.map((t) => t < n.beat);
    if (n.endBeat !== undefined) {
      for (let i = index; i < fixed.length && fixed[i].beat <= n.endBeat; i++) {
        if (fixed[i].lane === n.lane) hit = true;
        free[fixed[i].foot] = false;
      }
    }
    const order = n.foot === 1 ? [1, 0] : [0, 1];
    if (busy[0] >= n.beat && busy[1] >= n.beat) order.push(2, 3);
    const foot = order.find((f) => free[f]);
    if (hit || foot === undefined) {
      collisions.push(n);
      continue;
    }
    n.foot = foot;
    busy[foot] = n.endBeat ?? n.beat;
    incoming.push(n);
  }
  const notes = [...fixed, ...incoming].sort((a, b) => a.beat - b.beat);
  const hands = handRows(notes).filter((r) => r.beat >= target.start && r.beat < target.end);
  if (incoming.length) {
    validateEditedSteps(notes);
    checkLocks(chart, notes, locks);
  }
  return {
    target,
    notes,
    collisions,
    inserted: incoming.length,
    removed: chart.notes.length - fixed.length,
    hands,
  };
}
