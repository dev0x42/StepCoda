import { timeAtBeat, type Timing, type Note } from "./song.ts";

export interface Step extends Note {
  // Project contact IDs 0 and 1 are feet. Manual charts can also use
  // 2 and 3 for hands. SSC only records the panels and their timing.
  foot: number;
}
export const patterns = [
  "Jumps",
  "Holds",
  "Streams",
  "Staircases",
  "Triples",
  "Gallops",
  "Jacks",
  "Drills",
  "Crossovers",
] as const;
export const frequencies = [
  "Recommended",
  "None",
  "Rare",
  "Sometimes",
  "Often",
] as const;
export type Pattern = (typeof patterns)[number];
export type Frequency = (typeof frequencies)[number];
export type Preferences = Partial<Record<Pattern, Frequency>>;
export interface Row {
  beat: number;
  time: number;
  steps: Step[];
}
export interface Match {
  kind: Pattern;
  start: number;
  end: number;
}

// Count contacts at each distinct step time, including panels still held
// through their release. Separate subdivisions never form a hand step.
export function handRows(notes: Note[]) {
  const until = [-Infinity, -Infinity, -Infinity, -Infinity];
  const hands: { beat: number; panels: number }[] = [];
  for (const [i, n] of notes.entries()) {
    until[n.lane] = n.endBeat ?? n.beat;
    if (notes[i + 1]?.beat === n.beat) continue;
    const panels = until.filter((end) => end >= n.beat).length;
    if (panels > 2) hands.push({ beat: n.beat, panels });
  }
  return hands;
}

export function rowsOf(notes: Step[], grid: Timing) {
  const rows: Row[] = [];
  for (const note of notes) {
    const last = rows.at(-1);
    if (last?.beat === note.beat) last.steps.push(note);
    else
      rows.push({
        beat: note.beat,
        time: timeAtBeat(grid, note.beat),
        steps: [note],
      });
  }
  return rows;
}

export function single(row?: Row) {
  return row?.steps.length === 1 && row.steps[0].endBeat === undefined
    ? row.steps[0]
    : undefined;
}
export function crossed(step: Step) {
  return (
    (step.foot === 0 && step.lane === 3) || (step.foot === 1 && step.lane === 0)
  );
}
export function close(a: Row | undefined, b: Row | undefined) {
  return !!a && !!b && b.time - a.time <= 0.350001 && b.beat - a.beat <= 0.5;
}

// Use the same windows for composing phrases and auditing the entire chart.
// A long run can contain several windows. Display only disjoint hits per kind.
export function scan(rows: Row[]) {
  const hits: Match[] = [];
  let run = 1,
    drill = 1,
    stair = 1;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i],
      prev = rows[i - 1],
      next = rows[i + 1];
    const hit = (kind: Pattern, size = 1) =>
      hits.push({ kind, start: i - size + 1, end: i });
    if (row.steps.length === 2) hit("Jumps");
    for (const step of row.steps) {
      if (step.endBeat !== undefined && step.endBeat > step.beat) hit("Holds");
      if (crossed(step)) hit("Crossovers");
    }
    const a = single(prev),
      b = single(row),
      earlier = single(rows[i - 2]);
    if (!a || !b) {
      run = drill = stair = 1;
      continue;
    }
    const seconds = row.time - prev.time,
      delta = row.beat - prev.beat;
    const alternating =
      a.foot < 2 && b.foot < 2 && a.foot !== b.foot && a.lane !== b.lane;
    if (seconds <= 0.350001 && a.lane === b.lane) hit("Jacks", 2);
    if (
      a.lane !== b.lane &&
      delta <= 0.25 &&
      seconds <= 0.200001 &&
      (i < 2 || prev.time - rows[i - 2].time >= seconds * 1.75 - 1e-6) &&
      (!next || next.time - row.time >= seconds * 1.75 - 1e-6)
    )
      hit("Gallops", 2);
    const direction = b.lane - a.lane;
    stair =
      Math.abs(direction) === 1 && delta <= 1 && seconds <= 0.65
        ? earlier && a.lane - earlier.lane === direction
          ? Math.max(2, stair + 1)
          : 2
        : 1;
    if (stair >= 4) hit("Staircases", 4);
    if (!alternating || !close(prev, row)) {
      run = drill = 1;
      continue;
    }
    run++;
    if (run >= 8) hit("Streams", 8);
    if (run === 3 && !close(rows[i - 3], rows[i - 2]) && !close(row, next))
      hit("Triples", 3);
    drill =
      earlier &&
      earlier.lane === b.lane &&
      delta === prev.beat - rows[i - 2].beat
        ? drill + 1
        : 2;
    if (drill >= 6) hit("Drills", 6);
  }
  return hits;
}
export function counts(hits: Match[]) {
  const totals = Object.fromEntries(patterns.map((k) => [k, 0])) as Record<
    Pattern,
    number
  >;
  const last = new Map<Pattern, number>();
  for (const { kind, start, end } of hits) {
    if (
      (last.get(kind) ?? -1) >= start &&
      kind !== "Holds" &&
      kind !== "Crossovers"
    )
      continue;
    totals[kind]++;
    last.set(kind, end);
  }
  return totals;
}
