import { validateEditedSteps, type GeneratedChart } from "./generate.ts";
import { crossed, handRows, type Step } from "./patterns.ts";
import { timeAtBeat, type Lane, type Timing } from "./song.ts";
import { beatAtTime } from "./timing.ts";

export interface Cell {
  beat: number;
  lane: Lane;
}
export const lanes = ["Left", "Down", "Up", "Right"];
export { division, divisions } from "./rhythm.ts";
export type GridStep = 0.25 | 0.125;

export function snap(beat: number, step: GridStep = 0.25) {
  return Math.round(beat / step) * step;
}
export function sameCell(a: Cell, b: Cell) {
  return a.lane === b.lane && a.beat === b.beat;
}

// Leave draggable margins even in narrow comparison panes.
export function gridLeft(width: number) {
  return Math.max((width - 4 * 78) / 2, Math.min(44, width * 0.16));
}

// Edit keeps subdivisions equally spaced even when the song speeds up.
// Convert between time and beats only at the playhead and song boundaries.
export function layout(
  width: number,
  height: number,
  grid: Timing,
  seconds: number,
  duration: number,
  step: GridStep = 0.25,
) {
  const now = beatAtTime(grid, seconds);
  const end = beatAtTime(grid, duration);
  const row = height / 16;
  const span = step * 16;
  // Keep the playhead four rows down, including at the ends. Audio before
  // beat zero shares the first grid position so the first notes stay visible.
  const top = Math.max(0, now) - step * 4;
  const left = gridLeft(width);
  const laneWidth = (width - 2 * left) / 4;
  const x = (lane: number) => left + (lane + 0.5) * laneWidth;
  const y = (beat: number) => ((beat - top) * height) / span;
  function cell(px: number, py: number, resolution = step): Cell | undefined {
    const lane = Math.floor((px - left) / laneWidth);
    if (lane < 0 || lane > 3 || py < 0 || py >= height) return;
    const beat = snap(top + (py * span) / height, resolution);
    if (beat < 0 || beat > end) return;
    return { lane: lane as Lane, beat };
  }
  function handle(n: Step) {
    const cx = x(n.lane);
    const cy = n.endBeat === undefined ? y(n.beat) + row / 2 - 1 : y(n.endBeat);
    const width = Math.min(32, laneWidth * 0.55);
    return {
      cx,
      cy,
      width,
      hit: (px: number, py: number) =>
        Math.abs(px - cx) <= width / 2 + 5 &&
        Math.abs(py - cy) <= Math.min(10, row * 0.41),
    };
  }
  return {
    x,
    y,
    cell,
    handle,
    row,
    step,
    span,
    left,
    laneWidth,
    top,
    now,
    end,
    width,
    height,
  };
}

// Assign available feet first. Recompute after deletion or a shortened
// hold, so an old hand assignment never forces the next step to use one.
function assignContacts(notes: Step[], added?: Step) {
  const until = [-Infinity, -Infinity, -Infinity, -Infinity];
  let awkward = false;
  for (const [i, n] of notes.entries()) {
    const preferred = n.foot < 2 ? n.foot : n.lane === 3 ? 1 : 0;
    const contact =
      n.beat > until[preferred]
        ? preferred
        : until.findIndex((t) => t < n.beat);
    if (contact < 0) throw new Error("All four panels are occupied.");
    until[contact] = n.endBeat ?? n.beat;
    if (contact !== n.foot) notes[i] = { ...n, foot: contact };
    if ((n === added || contact !== n.foot) && crossed(notes[i]))
      awkward = true;
  }
  validateEditedSteps(notes);
  return awkward;
}

function handWarning(notes: Step[], start: number, end: number) {
  let busiest;
  for (const row of handRows(notes)) {
    if (
      row.beat >= start &&
      row.beat <= end &&
      (!busiest || row.panels > busiest.panels)
    )
      busiest = row;
  }
  if (!busiest) return "";
  return (
    "Beat " +
    busiest.beat +
    " uses " +
    busiest.panels +
    " panels at once. You may need " +
    (busiest.panels === 4 ? "both hands." : "a hand.")
  );
}

export function changeNotes(
  notes: Step[],
  grid: Timing,
  duration: number,
  source?: Step,
  to?: Cell,
  release?: number,
) {
  if (source && !notes.includes(source))
    throw new Error("Select the arrow again.");
  const remaining = notes.filter((n) => n !== source);
  if (!to) {
    if (!remaining.length)
      throw new Error("Keep at least one arrow in this chart.");
    assignContacts(remaining);
    return {
      notes: remaining,
      warning: source
        ? handWarning(remaining, source.beat, source.endBeat ?? source.beat)
        : "",
    };
  }
  const { lane, beat } = to;
  // An explicit release resizes a hold. Moving the head preserves duration.
  const endBeat =
    release === undefined
      ? source?.endBeat === undefined
        ? undefined
        : (Math.round(beat * 48) + Math.round(source.endBeat * 48) - Math.round(source.beat * 48)) / 48
      : release === beat
        ? undefined
        : release;
  const end = endBeat ?? beat;
  if (
    !Number.isInteger(lane) ||
    lane < 0 ||
    lane > 3 ||
    beat < 0 ||
    !Number.isFinite(end) ||
    end < beat ||
    !Number.isSafeInteger(beat * 48) ||
    !Number.isSafeInteger(end * 48) ||
    timeAtBeat(grid, beat) < -1e-7 ||
    timeAtBeat(grid, end) > duration
  )
    throw new Error("Keep the entire arrow on the song grid.");
  const overlaps = remaining.filter(
    (n) => n.beat <= end && (n.endBeat ?? n.beat) >= beat,
  );
  if (overlaps.some((n) => n.lane === lane))
    throw new Error("That panel is occupied. Choose another lane or beat.");
  // Choose a natural lead foot before resolving simultaneous contacts.
  const before = remaining.findLast((n) => n.beat < beat);
  const after = remaining.find((n) => n.beat > end);
  const preferred =
    source && sameCell(source, to)
      ? source.foot
      : lane === 0
        ? 0
        : lane === 3
          ? 1
          : before && before.foot < 2
            ? 1 - before.foot
            : (source?.foot ?? 0);
  const added: Step = {
    lane,
    beat,
    foot: preferred,
    ...(endBeat === undefined ? {} : { endBeat }),
  };
  // For a jump, assign an outer panel first so a center panel can use the
  // other foot without forcing an unnecessary crossover.
  const next = [...remaining, added].sort(
    (a, b) =>
      a.beat - b.beat ||
      (a.beat === beat
        ? Number(b.lane === 0 || b.lane === 3) -
          Number(a.lane === 0 || a.lane === 3)
        : 0),
  );
  const awkward = assignContacts(next, added);
  const hands = handWarning(next, beat, end);
  if (hands) return { notes: next, warning: hands };
  const placed = next.find((n) => sameCell(n, to))!;
  const quickRepeat = [before, after].some(
    (n) =>
      n &&
      n.foot === placed.foot &&
      n.lane !== lane &&
      (n.beat < beat
        ? timeAtBeat(grid, beat) - timeAtBeat(grid, n.endBeat ?? n.beat)
        : timeAtBeat(grid, n.beat) - timeAtBeat(grid, end)) < 0.35,
  );
  const warning = awkward
    ? "Check this crossover on the pad."
    : quickRepeat
      ? "Quick same-foot move. Try this passage on the pad."
      : "";
  return { notes: next, warning };
}

// History belongs to one chart revision. Emptying the redo stack on a new
// edit keeps discarded branches out of subsequent exports.
export class EditHistory {
  private past: GeneratedChart[] = [];
  private future: GeneratedChart[] = [];
  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }
  record(chart: GeneratedChart) {
    this.past.push(chart);
    this.future = [];
  }
  travel(chart: GeneratedChart, redo: boolean, validate?: (notes: Step[]) => void) {
    const target = (redo ? this.future : this.past).at(-1);
    if (target) validate?.(target.notes);
    const next = (redo ? this.future : this.past).pop();
    if (next) (redo ? this.past : this.future).push(chart);
    return next;
  }
}
