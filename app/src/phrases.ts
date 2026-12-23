import type { Attack } from "./analyze.ts";
import { timeAtBeat, type Timing } from "./song.ts";
import { beatAtTime } from "./timing.ts";
import type { VocalCue } from "./vocals.ts";

export interface Phrase {
  start: number;
  accents: number[];
  sustain: number[];
  fills: number[];
  vocals: number[];
  energy: number;
}

// Eight beats per phrase, with half-beat pickups. Compare recurring
// accent shapes independently of the loudness of each repetition.
export function phrases(
  grid: Timing,
  attacks: Attack[],
  duration: number,
  vocals: VocalCue[],
) {
  const total = Math.ceil(beatAtTime(grid, duration) / 8);
  const parts: Phrase[] = Array.from(
    { length: Math.max(0, total) },
    (_, i) => ({
      start: i * 8,
      accents: Array(16).fill(0),
      sustain: Array(16).fill(0),
      fills: Array(16).fill(0),
      vocals: Array(32).fill(0),
      energy: 0,
    }),
  );
  for (const attack of attacks) {
    const position = beatAtTime(grid, attack.time);
    const slot = Math.round(position * 2);
    const part = parts[Math.floor(slot / 16)];
    if (!part) continue;
    const between = Math.floor(position * 2);
    if (between >= part.start * 2) {
      const distance = Math.abs(
        timeAtBeat(grid, between / 2 + 0.25) - attack.time,
      );
      const strength = attack.weight * Math.max(0, 1 - distance / 0.045);
      part.fills[between % 16] = Math.max(part.fills[between % 16], strength);
    }
    const error = Math.abs(timeAtBeat(grid, slot / 2) - attack.time);
    const accent = attack.weight * Math.max(0, 1 - error / 0.085);
    part.energy += attack.weight;
    if (accent > part.accents[slot % 16]) {
      part.accents[slot % 16] = accent;
      part.sustain[slot % 16] = attack.sustain ?? 0;
    }
  }
  // Quantize against the current map, including any manual timing pins.
  // A syllable votes for just one subdivision, even near a phrase boundary.
  for (const cue of vocals) {
    const tick = Math.round(beatAtTime(grid, cue.time) * 4);
    const part = parts[Math.floor(tick / 32)];
    if (!part) continue;
    const error = Math.abs(timeAtBeat(grid, tick / 4) - cue.time);
    if (error > 0.095) continue;
    const weight = cue.strength * (1 - error / 0.18);
    part.vocals[tick % 32] = Math.max(part.vocals[tick % 32], weight);
  }
  return parts;
}

export function similarity(a: number[], b: number[]) {
  let dot = 0,
    lengthA = 0,
    lengthB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    lengthA += a[i] ** 2;
    lengthB += b[i] ** 2;
  }
  return dot / (Math.sqrt(lengthA * lengthB) || 1);
}
