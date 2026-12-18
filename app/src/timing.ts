import { timeAtBeat, type Timing } from "./song.ts";

export function tempoAtTime(grid: Timing, seconds: number) {
  let current = grid.tempos[0];
  let time = grid.beatZero;
  for (const segment of grid.tempos.slice(1)) {
    time += ((segment.beat - current.beat) * 60) / current.bpm;
    if (time > seconds) break;
    current = segment;
  }
  return current;
}

export function beatAtTime(grid: Timing, seconds: number) {
  const current = tempoAtTime(grid, seconds);
  return (
    current.beat +
    ((seconds - timeAtBeat(grid, current.beat)) * current.bpm) / 60
  );
}

export interface Anchor {
  beat: number;
  seconds: number;
}

// Rescale each span of the detected map between adjacent pins, preserving
// tempo changes within the span and the original rate after the last pin.
export function withAnchors(base: Timing, pins: Anchor[]): Timing {
  const sorted = [...pins].sort((a, b) => a.beat - b.beat);
  if (sorted[0]?.beat !== 0)
    sorted.unshift({ beat: 0, seconds: base.beatZero });
  const beats = [
    ...new Set([
      ...base.tempos.map((t) => t.beat),
      ...sorted.map((p) => p.beat),
    ]),
  ].sort((a, b) => a - b);
  const tempos = beats.map((beat) => {
    const index = sorted.findLastIndex((p) => p.beat <= beat);
    const start = sorted[index],
      end = sorted[index + 1];
    if (
      !start ||
      (start.seconds < 0 && start.beat !== 0) ||
      !Number.isFinite(start.seconds) ||
      (end && end.seconds <= start.seconds)
    )
      throw new Error("Anchors need increasing beat numbers and times.");
    const scale = end
      ? (timeAtBeat(base, end.beat) - timeAtBeat(base, start.beat)) /
        (end.seconds - start.seconds)
      : 1;
    const bpm = base.tempos.findLast((t) => t.beat <= beat)!.bpm * scale;
    if (bpm < 20 || bpm > 500)
      throw new Error("Check the anchor time and beat number.");
    return { beat, bpm };
  });
  return { beatZero: sorted[0].seconds, tempos };
}
