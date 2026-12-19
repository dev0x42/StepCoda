import { fastGap, peakSeconds, recoveryDelay } from "./effort.ts";
import { timeLimits, type Row, type Step, type Style } from "./patterns.ts";
import { timeAtBeat, type Note, type Timing } from "./song.ts";
import { runs } from "./stamina.ts";
import { validPassage, type Passage } from "./passage.ts";

export interface Finding {
  kind: "Same foot" | "Hold exit" | "Long run" | "Short recovery" | "Hand step";
  detail: string;
  start: number;
  end: number;
}

// SSC and the built-in demo specify panels only. Give the outside panels
// first choice, then alternate on the centre panels. Preserve note order
// so the player can still judge and render the original note objects.
export function inferFootwork(notes: Note[]): Step[] {
  const until = [-Infinity, -Infinity, -Infinity, -Infinity];
  const steps = notes.map((n) => ({ ...n, foot: -1 }));
  let lead = 0;
  for (let i = 0; i < steps.length;) {
    const start = i, beat = steps[i].beat;
    while (steps[i]?.beat === beat) i++;
    const row = steps.slice(start, i);
    const outer = (n: Note) => Number(n.lane === 0 || n.lane === 3);
    for (const step of row.sort((a, b) => outer(b) - outer(a))) {
      const preferred = step.lane === 0 ? 0 : step.lane === 3 ? 1 : lead;
      const foot = until[preferred] < beat ? preferred : until.findIndex(t => t < beat);
      step.foot = foot;
      until[foot] = step.endBeat ?? beat;
      if (foot < 2) lead = 1 - foot;
    }
  }
  return steps;
}

// Work in source seconds throughout. A release on the far side of a
// tempo change cannot be timed using the BPM at the head.
export function findings(rows: Row[], grid: Timing, style: Style = {}) {
  const result: Finding[] = [];
  const releases: (number | undefined)[] = [];
  let repeat: Finding | undefined;
  for (const [i, row] of rows.entries()) {
    const prev = rows[i - 1];
    const first = row.steps[0];
    const solo = row.steps.length === 1 && prev?.steps.length === 1;
    if (solo && first.foot < 2 && first.foot === prev.steps[0].foot &&
        prev.steps[0].endBeat === undefined && row.time - prev.time <= fastGap) {
      if (repeat) repeat.end = row.time;
      else {
        const other = releases[1 - first.foot];
        const planted = other !== undefined && other >= row.beat;
        repeat = {
          kind: "Same foot",
          start: prev.time,
          end: row.time,
          detail: (first.foot ? "Right" : "Left") +
            (planted ? " foot during a hold" : " foot in quick succession"),
        };
        result.push(repeat);
      }
    } else repeat = undefined;
    const panels = row.steps.length + releases.filter(end => end !== undefined && end >= row.beat).length;
    if (panels > 2 || row.steps.some(n => n.foot >= 2))
      result.push({ kind: "Hand step", start: row.time, end: row.time,
        detail: "Three or more panels together" });
    for (const step of row.steps) {
      const prior = releases[step.foot];
      if (step.foot < 2 && prior !== undefined) {
        const start = timeAtBeat(grid, prior);
        const gap = row.time - start;
        // The generator leaves 130 ms to put a released foot down again.
        if (gap < 0.13 - 1e-7)
          result.push({
            kind: "Hold exit",
            start,
            end: row.time,
            detail: (step.foot ? "Right" : "Left") + " foot reused after " +
              Math.round(gap * 1000) + " ms",
          });
      }
      releases[step.foot] = step.endBeat;
    }
  }
  // Use the player's limits when set. Otherwise flag sustained runs
  // beyond the run slider's initial value or with no rest by effort.ts.
  const max = typeof style.maxRun === "number" ? style.maxRun : timeLimits.maxRun.initial;
  const rest = typeof style.minRecovery === "number" ? style.minRecovery : recoveryDelay;
  let next = 0;
  for (const run of runs(rows, grid)) {
    next += run.count;
    const long = run.length > max + 1e-8;
    const short = run.gap !== undefined && (typeof style.minRecovery === "number"
      ? run.gap < rest - 1e-8 : run.gap <= rest + 1e-8);
    if (!long && !short) continue;
    result.push({
      kind: short ? "Short recovery" : "Long run",
      start: run.start,
      end: short ? rows[next].time : run.start + run.length,
      detail: run.count + " rows in " + run.length.toFixed(2) + " s" +
        (short ? " · " + run.gap!.toFixed(2) + " s free" : ""),
    });
  }
  return result.sort((a, b) => a.start - b.start);
}

// The player already adds a one-second lead-in to a loop. Include the
// final landing inside the exclusive end, even near the recording edge.
export function reviewLoop(finding: Finding, duration: number): Passage | undefined {
  if (finding.end < 0 || finding.start >= duration) return;
  const range = {
    start: Math.max(0, Math.min(finding.start, duration - 0.1)),
    end: Math.min(duration, finding.end + 0.5),
  };
  return validPassage(range, duration) ? range : undefined;
}

// Peak rolling count in each display column. Visit every landing even
// when several fall in one pixel. A jump is one row, as in measureEffort.
export function intensity(rows: Row[], grid: Timing, duration: number) {
  const columns = new Uint32Array(600);
  let left = 0, right = 0, peak = 0;
  for (let i = 0; i < columns.length; i++) {
    const start = duration * i / columns.length;
    const end = duration * (i + 1) / columns.length;
    while (left < right && start - rows[left].time >= peakSeconds) left++;
    let high = right - left;
    while (right < rows.length && rows[right].time <= end) {
      const now = rows[right++].time;
      while (now - rows[left].time >= peakSeconds) left++;
      if (now >= 0) high = Math.max(high, right - left);
    }
    peak = Math.max(peak, high);
    columns[i] = high;
  }
  const spans: (Passage & { kind: "fast" | "rest" })[] = [];
  let next = 0;
  for (const run of runs(rows, grid)) {
    next += run.count;
    if (run.count < 8) continue;
    spans.push({ kind: "fast", start: run.start, end: run.start + run.length });
    if (run.gap !== undefined && run.gap > recoveryDelay)
      spans.push({ kind: "rest", start: run.freeAt + recoveryDelay, end: rows[next].time });
  }
  function through(time: number, age: number) {
    let lo = 0, hi = rows.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (time - rows[mid].time >= age) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  return {
    columns, peak, spans,
    at: (time: number) => through(time, 0) - through(time, peakSeconds),
  };
}
