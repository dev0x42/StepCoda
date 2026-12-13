import { timeAtBeat, type Chart, type Timing, type Note } from "./song.ts";

// Count simultaneous arrows once for speed and separately for coordination.
// A run continues while successive steps are at most 350 ms apart.
// Recovery counts only the portion of a free gap beyond half a second.
export function effort(
  chart: Chart,
  grid: Timing,
  stops: { beat: number; seconds: number }[] = [],
) {
  const seconds = (beat: number) =>
    timeAtBeat(grid, beat) +
    stops.reduce((sum, stop) => sum + (beat > stop.beat ? stop.seconds : 0), 0);
  const rows = new Map<number, Note[]>();
  let holdSeconds = 0;
  for (const note of chart.notes) {
    if (!rows.has(note.beat)) rows.set(note.beat, []);
    rows.get(note.beat)!.push(note);
    if (note.endBeat !== undefined)
      holdSeconds += seconds(note.endBeat) - seconds(note.beat);
  }
  const beats = [...rows.keys()];
  const times = beats.map(seconds);
  const span = Math.max(1, times.at(-1)! - times[0]);
  let left = 0,
    peak = 0,
    run = 0,
    fastRows = 0,
    longest = 0,
    freeAt = times[0],
    rest = 0,
    jumps = 0;
  // Minimum same-foot repeats for uncrossed taps. A jump resets the lead foot.
  let leftFoot = 0,
    rightFoot = 0;
  for (const [i, beat] of beats.entries()) {
    const now = times[i];
    while (now - times[left] >= 2) left++;
    peak = Math.max(peak, i - left + 1);
    if (i && now - times[i - 1] > 0.35) run = i;
    // Count every row in a sustained run once, including its first seven.
    // Jumps and hold heads still cost effort even when a tap stream ends.
    if (i - run === 7) fastRows += 8;
    else if (i - run > 7) fastRows++;
    longest = Math.max(longest, now - times[run]);
    rest += Math.max(0, now - freeAt - 0.5);
    const lanes = rows.get(beat)!;
    for (const note of lanes)
      freeAt = Math.max(freeAt, seconds(note.endBeat ?? beat));
    if (lanes.length > 1) {
      jumps++;
      leftFoot = rightFoot = Math.min(leftFoot, rightFoot);
    } else {
      [leftFoot, rightFoot] = [
        lanes[0].lane === 3 ? Infinity : Math.min(leftFoot + 1, rightFoot),
        lanes[0].lane === 0 ? Infinity : Math.min(leftFoot, rightFoot + 1),
      ];
    }
  }
  return {
    rowsPerSecond: beats.length / span,
    peakTwoSeconds: peak,
    runSeconds: longest,
    fastRowShare: fastRows / beats.length,
    recovery: rest / span,
    jumpsPerMinute: (jumps * 60) / span,
    holdOccupancy: holdSeconds / (2 * span),
    offbeat: beats.filter((b) => !Number.isInteger(b)).length / beats.length,
    fine: beats.filter((b) => !Number.isInteger(b * 2)).length / beats.length,
    repeatsPerMinute: (Math.min(leftFoot, rightFoot) * 60) / span,
  };
}
