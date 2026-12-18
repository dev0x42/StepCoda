import { phrases, similarity, type Phrase } from "./phrases.ts";
import { beatAtTime } from "./timing.ts";
import type { Timing } from "./song.ts";
import type { Attack } from "./analyze.ts";
import type { VocalCue } from "./vocals.ts";

// Each section ends at the next start or the end of the recording.
export interface SongSection {
  start: number;
  name: string;
  group: number;
  confidence: number;
}

// Instrumental matches need stronger rhythmic agreement. A backing track
// often repeats underneath different verses.
const repeatThreshold = 0.86;
const maxSearchBeats = 8192;

function barsOf(parts: Phrase[]) {
  return parts.flatMap((part) =>
    [0, 1].map((half) => {
      const accents = part.accents.slice(half * 8, half * 8 + 8);
      const fills = part.fills.slice(half * 8, half * 8 + 8);
      const vocals = part.vocals.slice(half * 16, half * 16 + 16);
      const rhythm = accents.concat(fills);
      return {
        rhythm,
        vocals,
        voiced: vocals.some((v) => v >= 0.26),
        energy: rhythm.reduce((sum, v) => sum + v, 0),
      };
    }),
  );
}
type Bar = ReturnType<typeof barsOf>[number];

function score(a: Bar, b: Bar) {
  if (!a.energy || !b.energy) return 0;
  const energy = Math.min(a.energy, b.energy) / Math.max(a.energy, b.energy);
  const rhythm = similarity(a.rhythm, b.rhythm);
  if (a.voiced || b.voiced)
    return 0.54 * rhythm + 0.34 * similarity(a.vocals, b.vocals) + 0.12 * energy;
  return 0.88 * rhythm + 0.12 * energy;
}

function sectionName(group: number): string {
  const prefix = group >= 26 ? sectionName(Math.floor(group / 26) - 1) : "";
  return prefix + String.fromCharCode(65 + (group % 26));
}

// Compare two consecutive eight-beat phrases, sliding by one measure.
// Prefer a return after a contrast over a match inside a steady backing loop.
function repetitions(bars: Bar[]) {
  const candidates = [];
  for (let i = 0; i + 8 <= bars.length; i++) {
    const window = bars.slice(i, i + 4);
    const voiced = window.filter((b) => b.voiced).length >= 2;
    const threshold = voiced ? repeatThreshold : 0.96;
    const steady = score(window[0], window[2]) > 0.95 &&
      score(window[1], window[3]) > 0.95;
    const matches: { start: number; confidence: number; weight: number }[] = [];
    for (let j = i + 4; j + 4 <= bars.length; j++) {
      if (
        steady &&
        score(bars[j - 2], bars[j]) > 0.92 &&
        score(bars[j - 1], bars[j + 1]) > 0.92
      )
        continue;
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += score(window[k], bars[j + k]);
      const confidence = sum / 4;
      if (confidence < threshold) continue;
      const change = i ? 1 - score(bars[i - 1], bars[j - 1]) : 1;
      const weight = confidence + 0.2 * change;
      const last = matches.at(-1);
      if (last && j < last.start + 4) {
        if (weight <= last.weight) continue;
        matches.pop();
      }
      matches.push({ start: j, confidence, weight });
    }
    const rank = matches.reduce((sum, m) => sum + m.weight, 0);
    if (matches.length) candidates.push({ first: i, matches, rank });
  }
  const taken = new Set<number>();
  const starts = new Map<number, { first: number; confidence: number }>();
  const free = (i: number) => {
    for (let k = 0; k < 4; k++) if (taken.has(i + k)) return false;
    return true;
  };
  for (const { first, matches } of candidates.sort((a, b) => b.rank - a.rank)) {
    if (!free(first)) continue;
    const returns = matches.filter((m) => free(m.start));
    if (!returns.length) continue;
    const confidence = Math.max(...returns.map((m) => m.confidence));
    const group = [{ start: first, confidence }, ...returns];
    // A pickup can differ more than the core hook. Keep it when every
    // return supports the lead-in and there is room between occurrences.
    const leadIn = first > 0 && group.every(({ start }, index) =>
      !taken.has(start - 1) &&
      (!index || start - group[index - 1].start > 4) &&
      score(bars[first - 1], bars[start - 1]) >= 0.68
    );
    const pickup = leadIn ? 1 : 0;
    // Extend through related fills, stopping before another occurrence.
    let size = 4;
    function canExtend({ start }: { start: number }, index: number) {
      const next = group[index + 1];
      const limit = next ? next.start - pickup : bars.length;
      return (
        start + size < limit &&
        !taken.has(start + size) &&
        score(bars[first + size], bars[start + size]) >= 0.7
      );
    }
    while (size + pickup < 8 && group.every(canExtend)) size++;
    for (const { start, confidence } of group) {
      starts.set((start - pickup) * 4, {
        first: first - pickup,
        confidence: Math.min(1, confidence),
      });
      for (let k = -pickup; k < size; k++) taken.add(start + k);
    }
  }
  return { starts, taken };
}

export function detectSections(
  grid: Timing,
  attacks: Attack[],
  duration: number,
  vocals: VocalCue[] = [],
) {
  const end = beatAtTime(grid, duration);
  // Bound the pair search on unusually long recordings.
  const parts = end <= maxSearchBeats ? phrases(grid, attacks, duration, vocals) : [];
  return sectionsForPhrases(grid, parts, end);
}

export function sectionsForPhrases(grid: Timing, parts: Phrase[], end: number) {
  const bars = end <= maxSearchBeats
    ? barsOf(parts).slice(0, Math.floor((end + 1e-7) / 4))
    : [];
  const { starts, taken } = repetitions(bars);
  const cuts = new Set([0, ...starts.keys()]);
  for (const i of taken)
    if (!taken.has(i + 1) && (i + 1) * 4 < end - 1e-7) cuts.add((i + 1) * 4);
  for (const { beat } of grid.tempos.slice(1))
    if (beat < end && !taken.has(Math.floor(beat / 4))) cuts.add(beat);
  for (let i = 2; i + 1 < bars.length; i++) {
    if (taken.has(i) || taken.has(i - 1)) continue;
    const before = bars[i - 2].energy + bars[i - 1].energy;
    const after = bars[i].energy + bars[i + 1].energy;
    const louder = Math.max(before, after);
    if (
      Math.min(before, after) < 0.4 * louder &&
      Math.abs(bars[i].energy - bars[i - 1].energy) > louder * 0.25
    )
      cuts.add(i * 4);
  }
  const groups = new Map<number, number>();
  return [...cuts].sort((a, b) => a - b).map((start): SongSection => {
    const match = starts.get(start);
    const key = match ? match.first * 4 : start;
    if (!groups.has(key)) groups.set(key, groups.size);
    const group = groups.get(key)!;
    return {
      start,
      group,
      name: sectionName(group),
      confidence: match?.confidence ?? 0,
    };
  });
}

export function validSections(map: SongSection[], end: number) {
  return Array.isArray(map) && map.length <= 10000 && map[0]?.start === 0 &&
    map.every(({ start, group, name, confidence }, i) =>
      Number.isFinite(start) && start < end && (!i || start > map[i - 1].start) &&
      Number.isSafeInteger(group) && group >= 0 && group <= 10000 &&
      typeof name === "string" && name.trim().length > 0 && name.length <= 48 &&
      Number.isFinite(confidence) && confidence >= 0 && confidence <= 1
    );
}

// Map only the opening of each confident return. Keep at least four beats
// for a new ending and let the normal generator handle short sections.
export function repriseBeats(map: SongSection[], end: number) {
  const first = new Map<number, { start: number; length: number }>();
  const source = new Map<number, number>();
  for (const [i, section] of map.entries()) {
    if (section.confidence < repeatThreshold) continue;
    const { start, group } = section;
    const length = (map[i + 1]?.start ?? end) - start;
    const original = first.get(group);
    if (!original) {
      first.set(group, { start, length });
      continue;
    }
    const size = Math.min(16, Math.min(original.length, length) - 4);
    if (size < 8) continue;
    const shift = start - original.start;
    if (!Number.isInteger(shift * 4)) continue;
    for (let beat = Math.ceil(start * 4) / 4; beat < start + size; beat += 0.25)
      source.set(beat, beat - shift);
  }
  return source;
}
