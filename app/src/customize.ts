import {
  close,
  scan,
  single,
  type Pattern,
  type Style,
  type Frequency,
  type Row,
  type Step,
} from "./patterns.ts";
import { timeAtBeat, type Timing, type Lane } from "./song.ts";

// Seeded choices are local to one meter. No dependence on generation order.
export function randomFor(seed: number, meter: number) {
  let state = (seed * 65537 + meter * 7919) >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
const legacyChance = {
  Recommended: 0,
  None: 0,
  Rare: 0.09,
  Sometimes: 0.4,
  Often: 0.9,
};
function chance(level?: Frequency) {
  return typeof level === "number"
    ? level / 10
    : legacyChance[level ?? "Recommended"];
}
const shapes: Pattern[] = [
  "Staircases",
  "Drills",
  "Jacks",
  "Crossovers",
  "Triples",
  "Gallops",
];

// Before adding motifs, thin existing patterns. Remove two taps when
// breaking a run so the remaining steps still alternate. Changing the
// center lane of a drill or a staircase preserves its rhythm.
function thin(rows: Row[], prefs: Style, random: () => number) {
  const skip = new Set<Step>();
  const adjusted = new Set<Step>();
  for (;;) {
    const hits = scan(rows);
    let changed = false;
    let through = -1;
    for (const { kind, start, end } of hits) {
      const level = prefs[kind];
      if (
        (start <= through && level !== "None") ||
        !level ||
        level === "Recommended" ||
        level === "Often" ||
        level === 10 ||
        kind === "Jumps" ||
        kind === "Holds"
      )
        continue;
      const head = rows[start].steps[0];
      if (level !== "None") {
        if (skip.has(head)) {
          through = end;
          continue;
        }
        skip.add(head);
        if (random() < chance(level)) {
          through = end;
          continue;
        }
      }
      if (kind === "Staircases" || kind === "Drills") {
        const i = start + 1,
          tap = rows[i].steps[0];
        const lanes: Lane[] = [tap.foot === 0 ? 0 : 3, 1, 2];
        const alternative = lanes.find(
          (l) =>
            l !== tap.lane &&
            l !== head.lane &&
            l !== rows[i + 1].steps[0].lane,
        );
        if (alternative !== undefined && !adjusted.has(tap)) {
          adjusted.add(tap);
          tap.lane = alternative;
          changed = true;
          through = end;
          continue;
        }
      }
      const cut =
        kind === "Streams" ? start + 4 : kind === "Triples" ? start + 1 : start;
      rows.splice(cut, 2);
      const next = single(rows[cut]);
      if (next && rows[cut - 1]?.steps.some((s) => s.lane === next.lane)) {
        const lanes: Lane[] = [next.foot === 0 ? 0 : 3, 1, 2];
        const free = lanes.find(
          (l) =>
            !rows[cut - 1].steps.some((s) => s.lane === l) &&
            !rows[cut + 1]?.steps.some((s) => s.lane === l),
        );
        if (free !== undefined) next.lane = free;
      }
      changed = true;
      // Indices after a deletion have moved. Recheck the joins.
      break;
    }
    if (!changed) return;
  }
}

function motif(
  kind: Pattern,
  part: Row[],
  grid: Timing,
  meter: number,
): Row[] | undefined {
  const taps = part.map((r) => single(r));
  if (taps.some((t) => !t)) return;
  const notes = taps as Step[];
  const left = notes[0].foot === 0;
  const outside = left ? 0 : 3,
    opposite = left ? 3 : 0;
  const intervals = part.slice(1).map((r, i) => r.time - part[i].time);
  const fastest = Math.min(...intervals);
  if (kind === "Triples") {
    if (!part.every((r, i) => i === 0 || close(part[i - 1], r))) return;
    return part.slice(2, 5);
  }
  if (kind === "Gallops") {
    const beat = part[0].beat + 0.25;
    const time = timeAtBeat(grid, beat);
    if (
      part[1].beat <= beat ||
      time - part[0].time < (meter >= 9 ? 0.105 : 0.13)
    )
      return;
    return [part[0], { beat, time, steps: [{ ...notes[1], beat }] }];
  }
  let lanes: Lane[];
  if (kind === "Crossovers") {
    if (fastest < 0.23 || meter < 7) return;
    lanes = [outside, 1, opposite, 1, outside];
  } else if (kind === "Jacks") {
    if (fastest < 0.22 || meter < 6) return;
    lanes = [outside, outside, outside];
  } else if (kind === "Drills") {
    lanes = [outside, opposite, outside, opposite, outside, opposite];
  } else lanes = left ? [0, 1, 2, 3] : [3, 2, 1, 0];
  return part.map((r, i) => ({
    ...r,
    steps: [
      {
        ...notes[i],
        lane: lanes[i],
        foot: kind === "Jacks" ? notes[0].foot : notes[i].foot,
      },
    ],
  }));
}
const sizes = {
  Staircases: 4,
  Drills: 6,
  Jacks: 3,
  Crossovers: 5,
  Triples: 7,
  Gallops: 2,
};

export function customize(
  rows: Row[],
  grid: Timing,
  meter: number,
  seed: number,
  prefs: Style,
) {
  const random = randomFor(seed, meter);
  thin(rows, prefs, random);
  const choices = shapes.filter((k) => chance(prefs[k]) > 0);
  // Only touch consecutive free taps inside an active eight-beat phrase.
  // Leave both edges of the phrase alone, including the entry to any hold.
  if (meter < 4 || !choices.length) return;
  let phrase = -1;
  for (let index = 1; index < rows.length - 1; index++) {
    const id = Math.floor(rows[index].beat / 8);
    if (id === phrase) continue;
    phrase = id;
    const first = Math.floor(random() * choices.length);
    for (let j = 0; j < choices.length; j++) {
      const kind = choices[(first + j) % choices.length] as keyof typeof sizes;
      if (random() >= chance(prefs[kind])) continue;
      const size = sizes[kind];
      let placed = false;
      for (
        let i = index;
        i + size < rows.length && rows[i + size].beat < (id + 1) * 8;
        i++
      ) {
        if (
          rows[i - 1].steps.some((s) => s.endBeat !== undefined) ||
          rows[i + size].steps.length !== 1
        )
          continue;
        const part = rows.slice(i, i + size);
        if (part.some((r, k) => k && r.beat - part[k - 1].beat > 1)) continue;
        const proposed = motif(kind, part, grid, meter);
        if (!proposed) continue;
        const prior = rows[i - 1],
          next = rows[i + size];
        if (
          prior.steps.some((s) => s.lane === proposed[0].steps[0].lane) ||
          next.steps[0].lane === proposed.at(-1)!.steps[0].lane
        )
          continue;
        const before = rows.slice(Math.max(0, i - 8), i);
        const hits = scan([
          ...before,
          ...proposed,
          ...rows.slice(i + size, i + size + 8),
        ]);
        if (
          !hits.some(
            (h) =>
              h.kind === kind &&
              h.start === before.length + (kind === "Crossovers" ? 2 : 0),
          ) ||
          hits.some((h) => prefs[h.kind] === "None")
        )
          continue;
        rows.splice(i, size, ...proposed);
        placed = true;
        break;
      }
      if (placed) break;
    }
  }
}
