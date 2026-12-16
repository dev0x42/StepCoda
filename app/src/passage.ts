import { validMeter, type Scale } from "./scale.ts";
import { timeAtBeat, type Chart, type Timing } from "./song.ts";
import { beatAtTime } from "./timing.ts";

// Song seconds. The marked interval is half-open. Its lead-in is playback only.
export interface Passage {
  start: number;
  end: number;
}
export const leadIn = (p: Passage) => Math.max(0, p.start - 1);
export function validPassage(p: Passage, duration: number) {
  return (
    !!p &&
    Number.isFinite(p.start) &&
    Number.isFinite(p.end) &&
    p.start >= 0 &&
    p.end <= duration &&
    p.end - p.start >= 0.05
  );
}
export function snapTime(grid: Timing, seconds: number, duration: number) {
  const beat = Math.max(0, Math.round(beatAtTime(grid, seconds)));
  const t = Math.min(duration, timeAtBeat(grid, beat));
  if (seconds <= 0.01 || seconds < Math.abs(seconds - t)) return 0;
  if (duration - seconds <= 0.01 || duration - seconds < Math.abs(seconds - t))
    return duration;
  return t;
}
export const tags = [
  "Review",
  "Too tiring",
  "Awkward feet",
  "Missed accent",
  "Feels great",
] as const;
export interface Bookmark {
  scale?: Scale;
  time: number;
  meter: number;
  seed: number;
  signature: string;
  range?: Passage;
  tag: (typeof tags)[number];
  note: string;
}
// A change detector, separate from the project audio fingerprint. Undoing an
// edit restores the same signature even if the variation counter advanced.
export function signature(chart: Chart, grid: Timing) {
  const key = JSON.stringify([
    grid.beatZero,
    grid.tempos.map((t) => [t.beat, t.bpm]),
    chart.notes.map((n) => [n.beat, n.lane, n.endBeat]),
  ]);
  let value = 2166136261;
  for (let i = 0; i < key.length; i++)
    value = Math.imul(value ^ key.charCodeAt(i), 16777619);
  return (value >>> 0).toString(16).padStart(8, "0");
}
export function validBookmark(b: Bookmark, duration: number) {
  return (
    !!b &&
    Number.isFinite(b.time) &&
    b.time >= 0 &&
    b.time <= duration &&
    validMeter(b.meter, b.scale) &&
    Number.isSafeInteger(b.seed) &&
    b.seed >= 0 &&
    typeof b.signature === "string" &&
    /^[a-f0-9]{8}$/.test(b.signature) &&
    tags.includes(b.tag) &&
    typeof b.note === "string" &&
    b.note.length <= 500 &&
    (b.range === undefined || validPassage(b.range, duration))
  );
}
