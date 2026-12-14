import { changeNotes, snap, type GridStep } from "./edit.ts";
import type { GeneratedChart } from "./generate.ts";
import type { Passage } from "./passage.ts";
import type { Step } from "./patterns.ts";
import { sectionBounds } from "./section.ts";
import { timeAtBeat, type Lane, type Timing } from "./song.ts";
import { beatAtTime } from "./timing.ts";

export function recordingStart(grid: Timing, loopStart: number) {
  return Math.max(0, timeAtBeat(grid, beatAtTime(grid, loopStart) - 8));
}

export function capture(
  original: GeneratedChart,
  grid: Timing,
  duration: number,
  range: Passage,
  step: GridStep,
  rate: number,
  offsetMs: number,
) {
  let bounds = sectionBounds(original, grid, range);
  const mutable = (n: Step) => bounds.mutable(n);
  const first = Math.max(
    0,
    Math.ceil(beatAtTime(grid, range.start) / step - 1e-6) * step,
  );
  const last =
    (Math.ceil(beatAtTime(grid, range.end) / step - 1e-6) - 1) * step;
  if (first > last)
    throw new Error("Mark a longer loop with at least one playable grid row.");
  const adjusted = (time: number) => time - (offsetMs * rate) / 1000;
  const row = (time: number) =>
    Math.min(
      last,
      Math.max(first, snap(beatAtTime(grid, adjusted(time)), step)),
    );
  const warnings = new Set<string>();
  const pressed = new Map<Lane, { time: number; beat: number }>();
  let group: { time: number; beat: number; lanes: Set<Lane> } | undefined;
  let notes = bounds.fixed;
  function validate(next: Step[]) {
    const { fixed, extendsPast } = bounds;
    const kept = next.filter((n) => !mutable(n));
    if (
      kept.length !== fixed.length ||
      kept.some((n, i) => n !== fixed[i]) ||
      next.some((n) => mutable(n) && extendsPast(n))
    )
      throw new Error(
        "Stay inside the loop and leave crossing holds and their rows intact.",
      );
    if (
      next.some(
        (n) => mutable(n) && n.endBeat !== undefined && n.endBeat - n.beat < 1,
      )
    )
      throw new Error(
        "Create holds need at least one beat. Shorten to a tap or extend the release.",
      );
  }
  function place(lane: Lane, beat: number, release?: number) {
    try {
      const head =
        release === undefined
          ? undefined
          : notes.find((n) => n.lane === lane && n.beat === beat);
      const next = changeNotes(
        notes,
        grid,
        duration,
        head,
        { lane, beat },
        release,
      );
      validate(next.notes);
      notes = next.notes;
      return true;
    } catch (error) {
      warnings.add((error as Error).message);
      return false;
    }
  }
  function down(lane: Lane, time: number) {
    if (pressed.has(lane) || time < range.start || time >= range.end) return;
    const beat = row(time);
    const window = Math.min(
      0.035 * rate,
      (timeAtBeat(grid, beat + step) - timeAtBeat(grid, beat)) / 2,
    );
    if (!group || time - group.time > window || group.lanes.has(lane))
      group = { time, beat, lanes: new Set() };
    group.lanes.add(lane);
    if (place(lane, group.beat)) pressed.set(lane, { time, beat: group.beat });
  }
  function up(lane: Lane, time: number) {
    const key = pressed.get(lane);
    if (!key) return;
    pressed.delete(lane);
    const trimmed = time >= range.end;
    if (trimmed) warnings.add("A held key was cut at the loop end.");
    // Allow a release up to one 32nd note early, independent of playback
    // speed and of the finer/coarser snap selected for arrow placement.
    const held =
      beatAtTime(grid, adjusted(Math.min(time, range.end))) -
      beatAtTime(grid, adjusted(key.time));
    if (held < 0.875 - 1e-7 || last < key.beat + 1) return;
    if (!trimmed && snap(beatAtTime(grid, adjusted(time)), step) > last)
      warnings.add("A hold release was trimmed to the last row.");
    const release = trimmed ? last : Math.max(key.beat + 1, row(time));
    place(lane, key.beat, release);
  }
  return {
    original,
    range,
    down,
    up,
    warnings,
    pressed,
    validate,
    mutable,
    get notes() {
      return notes;
    },
    finish(time: number) {
      for (const lane of pressed.keys()) up(lane, time);
      if (time < range.end) {
        // A stop creates a new right edge. Protect every original row from
        // there on, including whole rows with holds across the new edge.
        const recorded = notes.filter(mutable);
        const limit = Math.max(range.start, time);
        bounds = sectionBounds(original, grid, {
          start: range.start,
          end: limit,
        });
        notes = bounds.fixed;
        const finalRow =
          (Math.ceil(beatAtTime(grid, limit) / step - 1e-6) - 1) * step;
        for (const n of recorded) {
          // A press just before Stop may have rounded beyond the cut.
          const beat = Math.min(n.beat, finalRow);
          if (beat < first || !mutable({ ...n, beat })) {
            warnings.add("Skipped a note at the protected edge.");
            continue;
          }
          if (!place(n.lane, beat) || n.endBeat === undefined) continue;
          const end = Math.min(finalRow, n.endBeat);
          if (end >= beat + 1) place(n.lane, beat, end);
        }
      }
      return notes;
    },
  };
}
