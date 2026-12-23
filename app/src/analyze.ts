import { spectrum, vocalCues, type VocalCue } from "./vocals.ts";
import type { Timing } from "./song.ts";
import { beatAtTime, tempoAtTime } from "./timing.ts";
import { timeAtBeat } from "./song.ts";

export interface Attack {
  time: number;
  weight: number;
  sustain?: number;
}
interface Pulse {
  bpm: number;
  origin: number;
  score: number;
}
type ReviewReason = "opening" | "gap" | "drift";
export interface Analysis {
  attacks: Attack[];
  vocals: VocalCue[];
  timing: Timing;
  review: number[];
  reviewReasons?: Record<number, ReviewReason>;
  waveform: Float32Array;
}

// Emphasize new attacks, including low drums whose transients can be
// masked by a much louder sustained melody.
export function extract(samples: Float32Array, rate: number) {
  const hop = rate / 200;
  const frames = Math.floor(samples.length / hop);
  const envelope = new Float32Array(frames);
  const waveform = new Float32Array(frames);
  const bassAlpha = 1 - Math.exp((-2 * Math.PI * 150) / rate);
  const midAlpha = 1 - Math.exp((-2 * Math.PI * 1800) / rate);
  let bass = 0,
    mid = 0;
  let prevLow = 0,
    prevMid = 0,
    prevHigh = 0;
  for (let i = 0; i < frames; i++) {
    let low = 0,
      body = 0,
      high = 0;
    const end = Math.floor((i + 1) * hop);
    for (let s = Math.floor(i * hop); s < end; s++) {
      const sample = samples[s];
      bass += bassAlpha * (sample - bass);
      mid += midAlpha * (sample - mid);
      low += bass * bass;
      body += (mid - bass) ** 2;
      high += (sample - mid) ** 2;
      waveform[i] = Math.max(waveform[i], Math.abs(sample));
    }
    low = Math.sqrt(low / hop);
    body = Math.sqrt(body / hop);
    high = Math.sqrt(high / hop);
    envelope[i] =
      1.5 * Math.max(0, low - prevLow) +
      Math.max(0, body - prevMid) +
      2 * Math.max(0, high - prevHigh);
    prevLow = low;
    prevMid = body;
    prevHigh = high;
  }
  const attacks: Attack[] = [];
  let max = 0;
  for (let i = 0; i < frames; i++) {
    const strength = envelope[i] + (envelope[i + 1] || 0);
    if (!strength) continue;
    const prev = attacks.at(-1);
    if (prev && i / 200 - prev.time < 0.055) {
      if (strength <= prev.weight) continue;
      attacks.pop();
    }
    max = Math.max(max, strength);
    attacks.push({ time: i / 200, weight: strength });
  }
  const audible = attacks.filter(a => a.weight > max * 0.065);
  // Compare the sound 100–300 ms after the attack with its first 60 ms.
  // Stop at the next strong onset so a drum roll cannot fake a sustain.
  for (const [i, a] of audible.entries()) {
    const start = Math.round(a.time * 200);
    let end = Math.min(start + 60, frames);
    for (let j = i + 1; j < audible.length && audible[j].time < end / 200; j++) {
      if (audible[j].weight >= a.weight * 0.6) {
        end = Math.round(audible[j].time * 200);
        break;
      }
    }
    let head = 0, tail = 0;
    for (let j = start; j < Math.min(start + 12, end); j++) head += waveform[j];
    for (let j = start + 20; j < end; j++) tail += waveform[j];
    a.sustain = head ? Math.min(1, (tail / 40) / (head / 12)) : 0;
  }
  return { waveform, vocals: vocalCues(samples, rate), attacks: audible };
}

// A second opinion for mixes dominated by bass. Log spectral flux gives a
// quiet drum in a new frequency band a vote alongside a louder instrument.
function spectralAttacks(samples: Float32Array, rate: number) {
  const size = 2 ** Math.round(Math.log2(rate * 0.043));
  const hop = Math.round(rate * 0.01);
  const transform = spectrum(size);
  let prev = new Float32Array(size / 2),
    bins = new Float32Array(size / 2);
  const flux: number[] = [];
  for (let start = 0; start + size <= samples.length; start += hop) {
    transform(samples, start, bins);
    let rise = 0;
    for (let k = 1; k < bins.length - 1; k++) {
      const baseline = Math.max(prev[k - 1], prev[k], prev[k + 1]);
      if (bins[k] > baseline)
        rise += Math.log((bins[k] + 0.2) / (baseline + 0.2));
    }
    flux.push(rise / bins.length);
    [prev, bins] = [bins, prev];
  }
  const attacks: Attack[] = [];
  for (let i = 0; i < flux.length; i++) {
    let sum = 0,
      peak = 0;
    for (
      let j = Math.max(0, i - 10);
      j <= Math.min(flux.length - 1, i + 10);
      j++
    ) {
      sum += flux[j];
      if (Math.abs(i - j) <= 4) peak = Math.max(peak, flux[j]);
    }
    const weight = flux[i] - (0.8 * sum) / 21;
    if (weight > 0 && flux[i] === peak)
      attacks.push({ time: (i * hop + size / 2) / rate, weight });
  }
  return attacks;
}

// Fold attacks around each proposed period. A triangular kernel rewards
// alignment within 35 ms. Normalization balances half/double tempo candidates.
function fit(attacks: Attack[], seconds: number): Pulse {
  const bins = new Float64Array(160);
  let best: Pulse = { bpm: 120, origin: 0, score: 0 };
  const scan = (from: number, to: number, step: number) => {
    for (let bpm = from; bpm <= to + 0.0001; bpm += step) {
      const period = 60 / bpm;
      const count = Math.round(period / 0.006);
      bins.fill(0);
      for (const a of attacks) {
        const slot = Math.round((a.time / period) * count) % count;
        bins[slot] += a.weight;
      }
      for (let k = 0; k < count; k++) {
        let score = bins[k];
        for (let j = 1; j <= 5; j++)
          score +=
            (1 - j / 6) *
            (bins[(k + j) % count] + bins[(k + count - j) % count]);
        score /= Math.sqrt(seconds / period);
        if (score > best.score)
          best = { bpm, origin: (k * period) / count, score };
      }
    }
  };
  const step = Math.max(0.006, Math.min(0.5, 3 / seconds));
  scan(65, 205, step);
  scan(best.bpm - step, best.bpm + step, step / 12);
  const period = 60 / best.bpm;
  let shift = 0,
    total = 0;
  for (const a of attacks) {
    const delta = a.time - best.origin;
    const error = delta - Math.round(delta / period) * period;
    if (Math.abs(error) < 0.025) {
      shift += error * a.weight;
      total += a.weight;
    }
  }
  if (total) best.origin += shift / total;
  best.bpm = Number(best.bpm.toFixed(4));
  return best;
}

function firstPulse(pulse: Pulse, attacks: Attack[]) {
  const period = 60 / pulse.bpm;
  const peak = attacks.reduce((max, a) => Math.max(max, a.weight), 0);
  const first = attacks.find((a) => {
    const beats = (a.time - pulse.origin) / period;
    return (
      a.weight > peak * 0.16 &&
      Math.abs(beats - Math.round(beats)) * period < 0.035
    );
  });
  return Math.max(
    0,
    pulse.origin +
      Math.round(((first?.time ?? 0) - pulse.origin) / period) * period,
  );
}

// Compare grids by the attack weight explained per square root of the
// number of pulses. This keeps a double-time grid from winning by default.
function support(grid: Timing, attacks: Attack[]) {
  let score = 0;
  for (const a of attacks) {
    const beat = Math.round(beatAtTime(grid, a.time));
    if (beat < 0) continue;
    const error = Math.abs(timeAtBeat(grid, beat) - a.time);
    score += a.weight * Math.max(0, 1 - error / 0.045);
  }
  return score / Math.sqrt(1 + beatAtTime(grid, attacks.at(-1)!.time));
}

interface Step {
  score: number;
  period: number;
  count: number;
  previous: number;
}

// Link strong attacks into a pulse train. Use short local tempo estimates
// as a prior, allow missed beats, and penalize abrupt changes of pace.
function track(attacks: Attack[], local: Pulse[]): Timing | undefined {
  const path: Step[] = [];
  const mean = attacks.reduce((sum, a) => sum + a.weight, 0) / attacks.length;
  for (const [i, attack] of attacks.entries()) {
    const target = 60 / local[Math.floor(attack.time / 2)].bpm;
    let best = { score: 0, period: target, count: 1, previous: -1 };
    for (let j = i - 1; j >= 0; j--) {
      const gap = attack.time - attacks[j].time;
      if (gap > 2.8) break;
      const prev = path[j];
      for (let count = 1; count <= 4; count++) {
        const period = gap / count;
        if (period < 0.28 || period > 0.95) continue;
        const jump = Math.abs(Math.log(period / prev.period));
        const offTempo = Math.abs(Math.log(period / target));
        const score =
          prev.score -
          Math.min(1.9, jump * 8) -
          Math.min(1.8, offTempo * 4) -
          (count - 1) * 0.6;
        if (score > best.score) best = { score, period, count, previous: j };
      }
    }
    best.score += Math.min(3, attack.weight / mean);
    path.push(best);
  }
  let index = 0;
  for (let i = 1; i < path.length; i++)
    if (path[i].score > path[index].score) index = i;
  const points: { beat: number; time: number }[] = [];
  let beat = 0;
  while (index >= 0) {
    points.push({ beat, time: attacks[index].time });
    beat -= path[index].count;
    index = path[index].previous;
  }
  points.reverse();
  if (points.length < 6) return;
  // Approximate gradual changes by straight beat/time spans. Ignore
  // small timing variations from individual instruments.
  const first = points[0];
  const tempos: Timing["tempos"] = [];
  function simplify(lo: number, hi: number) {
    const start = points[lo],
      end = points[hi];
    const slope = (end.time - start.time) / (end.beat - start.beat);
    let worst = 0.022,
      split = -1;
    for (let k = lo + 1; k < hi; k++) {
      const error = Math.abs(
        points[k].time - start.time - slope * (points[k].beat - start.beat),
      );
      if (error > worst) {
        worst = error;
        split = k;
      }
    }
    if (split > lo) {
      simplify(lo, split);
      simplify(split, hi);
    } else tempos.push({ beat: start.beat - first.beat, bpm: 60 / slope });
  }
  simplify(0, points.length - 1);
  return { beatZero: first.time, tempos };
}

// For busier mixes, look for a new consensus among nearby windows.
// Fit long stretches independently so phase errors do not accumulate.
function fitSections(
  attacks: Attack[],
  local: Pulse[],
  duration: number,
  spectral: boolean,
): Timing | undefined {
  const breaks = [0];
  function consensus(index: number) {
    const bpms = local.slice(index, index + 6).map((p) => p.bpm);
    // A sparse passage may alternate between counting every beat and
    // counting pairs. Group these readings before comparing sections.
    if (spectral) {
      for (const bpm of bpms) {
        const group = bpms
          .map((x) => (x < bpm * 0.75 ? 2 * x : x > bpm * 1.5 ? x / 2 : x))
          .filter((x) => Math.abs(x / bpm - 1) < 0.018)
          .sort((a, b) => a - b);
        if (group.length >= 4) return group[Math.floor(group.length / 2)];
      }
      return;
    }
    return bpms.find(
      (b) => bpms.filter((x) => Math.abs(x / b - 1) < 0.018).length >= 4,
    );
  }
  let current = consensus(0);
  for (let i = 4; i + 4 < local.length; i++) {
    const next = consensus(i);
    if (!next) continue;
    if (!current) {
      current = next;
      continue;
    }
    const ratio = next / current;
    if (
      Math.abs(ratio - 1) < 0.03 ||
      Math.abs(ratio - 2) < 0.05 ||
      Math.abs(ratio - 0.5) < 0.02
    )
      continue;
    const start =
      local.findIndex((p, j) => j >= i && Math.abs(p.bpm / next - 1) < 0.018) *
      2;
    if (start - breaks.at(-1)! >= 8 && duration - start >= 10) {
      breaks.push(start);
      current = next;
    }
  }
  if (breaks.length === 1) return;
  const parts = breaks.map((start, i) => {
    const end = breaks[i + 1] ?? duration;
    return fit(
      attacks.filter((a) => a.time >= start && a.time < end),
      end - start,
    );
  });
  // Discard subdivisions that refit to nearly the same tempo. A local
  // consensus sometimes switches subdivision during a busy drum fill.
  for (let i = parts.length - 1; i > 0; i--) {
    if (Math.abs(parts[i].bpm / parts[i - 1].bpm - 1) < 0.025) {
      breaks.splice(i, 1);
      parts.splice(i, 1);
      const start = breaks[i - 1],
        end = breaks[i] ?? duration;
      parts[i - 1] = fit(
        attacks.filter((a) => a.time >= start && a.time < end),
        end - start,
      );
    }
  }
  // A sparse intro can imply half time. Count it at the next section's
  // scale only when the local pulse also supports that interpretation.
  if (
    spectral &&
    parts.length > 1 &&
    Math.abs((parts[0].bpm * 2) / parts[1].bpm - 1) < 0.08 &&
    local.some(
      (p, i) =>
        i * 2 < breaks[1] && Math.abs(p.bpm / (parts[0].bpm * 2) - 1) < 0.02,
    )
  )
    parts[0].bpm *= 2;
  const result: Timing = {
    beatZero: firstPulse(parts[0], attacks),
    tempos: [{ beat: 0, bpm: parts[0].bpm }],
  };
  for (let i = 1; i < parts.length; i++) {
    const next = parts[i],
      prev = result.tempos.at(-1)!;
    const boundary = breaks[i];
    let best = Infinity,
      change = 0,
      correction = 0;
    const period = 60 / next.bpm;
    const nearby = attacks.filter((a) => Math.abs(a.time - boundary) < 6);
    const first = Math.max(
      prev.beat + 1,
      Math.floor(beatAtTime(result, boundary - 4)),
    );
    for (let b = first; b <= beatAtTime(result, boundary + 4); b++) {
      const time = timeAtBeat(result, b);
      const beat = (time - next.origin) / period;
      // A loud offbeat can win the spectral fit. At a measure boundary
      // also try the opposite phase, scoring the actual nearby attacks.
      const bar = (b - prev.beat) % 4 === 0;
      const aligned =
        spectral && bar ? Math.round(beat * 2) / 2 : Math.round(beat);
      const delta = (aligned - beat) * period;
      let cost = Math.abs(delta) * 5 + (spectral && !bar ? 0.08 : 0);
      for (const a of nearby) {
        const period = 60 / (a.time < time ? prev.bpm : next.bpm);
        const pos = (a.time - time) / period;
        cost +=
          a.weight * Math.min(0.04, Math.abs(pos - Math.round(pos)) * period);
      }
      if (cost < best) {
        best = cost;
        change = b;
        correction = delta;
      }
    }
    if (change) {
      if (spectral && Math.abs(correction) <= 0.03) {
        // Don't carry a small transition error into every subsequent beat.
        const from = timeAtBeat(result, prev.beat);
        const to = timeAtBeat(result, change) + correction;
        prev.bpm = (60 * (change - prev.beat)) / (to - from);
      }
      result.tempos.push({ beat: change, bpm: next.bpm });
    }
  }
  return result;
}

function detectTiming(attacks: Attack[], duration: number, spectral = false) {
  const pulse = fit(attacks, duration);
  const sections = Math.max(1, Math.round(duration / 8));
  const width = duration / sections;
  const windows = Array.from({ length: sections }, (_, index) => {
    const start = index * width;
    const local = attacks.filter(
      (a) => a.time >= start && a.time < start + width,
    );
    return { start, local, pulse: fit(local, width) };
  });
  const reviewReasons: Record<number, ReviewReason> = {};
  const steady = {
    beatZero: firstPulse(pulse, attacks),
    tempos: [{ beat: 0, bpm: pulse.bpm }],
  };
  const close = (a: number, b: number) => Math.abs(a / b - 1) < 0.025;
  const local = Array.from({ length: Math.ceil(duration / 2) }, (_, i) => {
    const from = Math.max(0, i * 2 - 2);
    const end = Math.min(duration, i * 2 + 4);
    return fit(
      attacks.filter((a) => a.time >= from && a.time < end),
      end - from,
    );
  });
  const tracking = spectral ? undefined : track(attacks, local);
  let timing: Timing = steady;
  const steadyScore = support(steady, attacks);
  // Use per-beat tracking for clean pulses and ramps. A dense succession
  // of tiny segments usually indicates syncopation rather than tempo drift.
  if (
    tracking &&
    tracking.tempos.length <= Math.max(3, duration * 0.48) &&
    tracking.tempos.every((t, i, all) => !i || t.beat - all[i - 1].beat >= 3) &&
    support(tracking, attacks) > steadyScore * 1.08
  ) {
    timing = tracking;
  } else {
    const split = fitSections(attacks, local, duration, spectral);
    if (split && support(split, attacks) > steadyScore * 1.12) timing = split;
  }
  // Tracking can restart after a long rest. Check the skipped music for
  // repeated strong beats, ignoring isolated pickups and low-level noise.
  if (timing.beatZero > 2) {
    const peak = attacks.reduce((max, a) => Math.max(max, a.weight), 0);
    const skipped = attacks.filter(
      a => a.time < timing.beatZero - 0.1 && a.weight > peak * 0.16,
    );
    // Overlap by half a window so a short opening can straddle a boundary.
    for (let start = 0; start < timing.beatZero; start += width / 2) {
      const strong = skipped.filter(a => a.time >= start && a.time < start + width);
      if (strong.length < 6) continue;
      const opening = fit(strong, width);
      const period = 60 / opening.bpm;
      const aligned = strong.filter(a => {
        const beat = (a.time - opening.origin) / period;
        return Math.abs(beat - Math.round(beat)) * period < 0.035;
      });
      if (aligned.length < 6 || aligned.length < strong.length / 2) continue;

      // Count back whole beats so every later tempo change stays in sync.
      const step = 60 / timing.tempos[0].bpm;
      const count = Math.round((timing.beatZero - aligned[0].time) / step);
      const earlier = {
        beatZero: timing.beatZero - count * step,
        tempos: timing.tempos.map((t, i) => ({ ...t, beat: i ? t.beat + count : 0 })),
      };
      const hits = aligned.filter(a => {
        const beat = Math.round(beatAtTime(earlier, a.time));
        return Math.abs(timeAtBeat(earlier, beat) - a.time) < 0.035;
      });
      // Both candidates explain the later pulses equally. Normalizing by
      // total duration here would incorrectly reward skipping the silence.
      if (hits.length >= 0.8 * aligned.length && hits[0] === aligned[0])
        timing = earlier;
      break;
    }
    // Even when there is too little agreement to move beat zero, warn
    // about several prominent attacks left outside the playable grid.
    const missed = skipped.filter(a => a.time < timing.beatZero - 0.1);
    const first = missed.find((a, i) => i + 4 < missed.length && missed[i + 4].time - a.time < width);
    if (first) reviewReasons[first.time] = "opening";
  }
  for (const w of windows) {
    if (w.start + width <= timing.beatZero + 0.035) continue;
    let matched = 0,
      total = 0;
    for (const a of w.local) {
      const beat = beatAtTime(timing, a.time);
      if (Math.abs(timeAtBeat(timing, Math.round(beat)) - a.time) < 0.035)
        matched += a.weight;
      total += a.weight;
    }
    const localBpm = w.pulse.bpm;
    const bpm = tempoAtTime(timing, w.start + width / 2).bpm;
    const ambiguous =
      !close(bpm, localBpm) &&
      !close(bpm * 2, localBpm) &&
      !close(bpm, localBpm * 2);
    const expected = (0.07 * bpm) / 60;
    if (
      !total ||
      matched / total < expected * 1.23 ||
      (ambiguous && matched / total < expected * 1.8)
    )
      reviewReasons[w.start] ??= total ? "drift" : "gap";
  }
  const review = Object.keys(reviewReasons).map(Number).sort((a, b) => a - b);
  return { timing, review, reviewReasons };
}

export function analyze(samples: Float32Array, rate: number): Analysis {
  const features = extract(samples, rate);
  const duration = samples.length / rate;
  if (features.attacks.length < 5 || duration < 2)
    throw new Error(
      "Too few distinct beats. Choose a longer recording with an audible rhythm.",
    );
  // Compare candidates at their native pulse rate. Double a slow map as a
  // whole so ramps and every tempo change keep their original timestamps.
  function finish(result: ReturnType<typeof detectTiming>): Analysis {
    const { timing } = result;
    // A steady pulse can fit just below 120 or just above 90. Round only
    // when the total displacement is less than one 5 ms analysis frame.
    if (timing.tempos.length === 1) {
      const pulse = timing.tempos[0];
      const whole = Math.round(pulse.bpm);
      if (duration * Math.abs(pulse.bpm / whole - 1) < 0.005) pulse.bpm = whole;
    }
    if (timing.tempos.every(t => t.bpm >= 60 && t.bpm <= 90)) {
      timing.tempos = timing.tempos.map(t => ({ beat: t.beat * 2, bpm: t.bpm * 2 }));
    }
    return { ...features, ...result };
  }
  const primary = detectTiming(features.attacks, duration);
  const windows = Math.max(1, Math.round(duration / 8));
  if (
    rate >= 8000 &&
    duration >= 16 &&
    primary.review.length &&
    (primary.review.length * 2 >= windows || primary.timing.tempos.length > 2)
  ) {
    const alternate = spectralAttacks(samples, rate);
    if (alternate.length >= 5) {
      const second = detectTiming(alternate, duration, true);
      // Require both better agreement across windows and a clear win on
      // the same evidence. A clean chorus alone mustn't skip the intro.
      if (
        second.timing.beatZero <= primary.timing.beatZero + 2 &&
        second.review.length < primary.review.length &&
        support(second.timing, alternate) >
          support(primary.timing, alternate) * 1.25
      )
        return finish(second);
    }
  }
  return finish(primary);
}
