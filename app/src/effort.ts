import { timeAtBeat, type Chart, type Timing, type Note } from "./song.ts";

// Use the same microsecond tolerance as the pattern detectors so rounding
// at exactly 350 ms cannot split a run.
export const fastGap = 0.350001;
export const peakSeconds = 2;
export const recoveryDelay = 0.5;

// Count simultaneous arrows once for speed and separately for coordination.
// A run continues while successive steps are at most 350 ms apart.
// Recovery counts only the portion of a free gap beyond half a second.
export function effort(
  chart: Chart,
  grid: Timing,
  stops: { beat: number; seconds: number }[] = [],
) {
  return measureEffort(chart, grid, stops).stats;
}

// Keep passage locations separate from the numeric profile used for calibration.
export function measureEffort(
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
  const activeSeconds = times.at(-1)! - times[0];
  const span = Math.max(1, activeSeconds);
  const jumpTimes: number[] = [];
  let jumpLeft = 0,
    jumpPeak = 0,
    heldSteps = 0,
    quickRepeats = 0;
  let longestGap = 0,
    longestGapStart = times[0],
    busyStart = times[0],
    longestBusy = 0;
  const moments = {
    peak: times[0],
    phrase: times[0],
    run: times[0],
    jumps: times[0],
    hold: times[0],
    heldStep: times[0],
    repeat: times[0],
    busy: times[0],
  };
  let longestHold = 0;
  const lastPanel = [-Infinity, -Infinity, -Infinity, -Infinity];
  let left = 0,
    peak = 0,
    phraseLeft = 0,
    phrasePeak = 0,
    run = 0,
    fastRows = 0,
    longest = 0,
    freeAt = times[0],
    rest = 0,
    jumps = 0;
  // Minimum same-foot repeats for uncrossed taps. A jump resets the lead foot.
  let leftFoot = 0,
    rightFoot = 0;
  // Count positions within a beat and an eighth note on the SSC grid.
  // Using the most common position makes a uniform chart shift neutral.
  const beatPositions = new Uint32Array(48);
  const eighthPositions = new Uint32Array(24);
  for (const [i, beat] of beats.entries()) {
    const now = times[i];
    const tick = Math.round(beat * 48);
    beatPositions[tick % 48]++;
    eighthPositions[tick % 24]++;
    // Half-open window. Ignore sub-microsecond timing conversion noise.
    while (now - times[phraseLeft] >= 16 - 1e-6) phraseLeft++;
    if (i - phraseLeft + 1 > phrasePeak) {
      phrasePeak = i - phraseLeft + 1;
      moments.phrase = times[phraseLeft];
    }
    while (now - times[left] >= peakSeconds) left++;
    if (i - left + 1 > peak) {
      peak = i - left + 1;
      moments.peak = times[left];
    }
    if (i && now - times[i - 1] > fastGap) run = i;
    // Count every row in a sustained run once, including its first seven.
    // Jumps and hold heads still cost effort even when a tap stream ends.
    if (i - run === 7) fastRows += 8;
    else if (i - run > 7) fastRows++;
    if (now - times[run] > longest) {
      longest = now - times[run];
      moments.run = times[run];
    }
    if (now - freeAt > longestGap) {
      longestGap = now - freeAt;
      longestGapStart = freeAt;
    }
    if (now - freeAt > recoveryDelay) busyStart = now;
    if (now - busyStart > longestBusy) {
      longestBusy = now - busyStart;
      moments.busy = busyStart;
    }
    if (now < freeAt) {
      if (!heldSteps) moments.heldStep = now;
      heldSteps++;
    }
    rest += Math.max(0, now - freeAt - recoveryDelay);
    const lanes = rows.get(beat)!;
    for (const note of lanes) {
      const end = note.endBeat === undefined ? now : seconds(note.endBeat);
      if (end - now > longestHold) {
        longestHold = end - now;
        moments.hold = now;
      }
      freeAt = Math.max(freeAt, end);
      if (now - lastPanel[note.lane] <= fastGap) {
        if (!quickRepeats) moments.repeat = lastPanel[note.lane];
        quickRepeats++;
      }
      lastPanel[note.lane] = now;
    }
    if (lanes.length > 1) {
      jumps++;
      jumpTimes.push(now);
      while (now - jumpTimes[jumpLeft] >= 4) jumpLeft++;
      if (jumps - jumpLeft > jumpPeak) {
        jumpPeak = jumps - jumpLeft;
        moments.jumps = jumpTimes[jumpLeft];
      }
      leftFoot = rightFoot = Math.min(leftFoot, rightFoot);
    } else {
      [leftFoot, rightFoot] = [
        lanes[0].lane === 3 ? Infinity : Math.min(leftFoot + 1, rightFoot),
        lanes[0].lane === 0 ? Infinity : Math.min(leftFoot, rightFoot + 1),
      ];
    }
  }
  const stats = {
    activeSeconds,
    jumpPeak,
    heldStepsPerMinute: (heldSteps * 60) / span,
    quickRepeatsPerMinute: (quickRepeats * 60) / span,
    rowsPerSecond: beats.length / span,
    peakTwoSeconds: peak,
    peakSixteenSeconds: phrasePeak,
    beatSpread: 1 - Math.max(...beatPositions) / beats.length,
    eighthSpread: 1 - Math.max(...eighthPositions) / beats.length,
    runSeconds: longest,
    fastRowShare: fastRows / beats.length,
    recovery: rest / span,
    jumpsPerMinute: (jumps * 60) / span,
    holdOccupancy: holdSeconds / (2 * span),
    offbeat: beats.filter((b) => !Number.isInteger(b)).length / beats.length,
    fine: beats.filter((b) => !Number.isInteger(b * 2)).length / beats.length,
    repeatsPerMinute: (Math.min(leftFoot, rightFoot) * 60) / span,
  };
  return {
    stats,
    moments,
    rows: beats.length,
    longestBusy,
    longestGap,
    longestGapStart,
  };
}
