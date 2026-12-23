import {
  crossed,
  scan,
  single,
  type Row,
  type Step,
  type Style,
} from "./patterns.ts";
import type { Phrase } from "./phrases.ts";
import { fastGap } from "./effort.ts";
import { timeAtBeat, type Lane, type Timing } from "./song.ts";

// End a short freeze inside the longer one. Leave time both to feel the
// sustain and to lift and move before the next accent, even at a BPM change.
function shortTail(row: Row, until: number, grid: Timing) {
  for (const length of [1, 0.75, 0.5, 0.25]) {
    const beat = row.beat + length;
    const time = timeAtBeat(grid, beat);
    if (
      time - row.time >= 0.18 &&
      time - row.time <= 0.75 &&
      until - time >= 0.13 - 1e-8
    )
      return beat;
  }
}

// Start on an earlier accent without adding landings or
// moving the release. Anchor one foot and rock the other between its outer
// lane and one centre panel. Never sweep from up to down on a planted foot.
function extend(
  rows: Row[],
  i: number,
  grid: Timing,
  meter: number,
  style: Style,
  nested: boolean,
  prior: number,
  phrase: Phrase,
) {
  const tail = rows[i].steps[0].endBeat!;
  const release = timeAtBeat(grid, tail);
  const exit = rows[i + 2];
  const choices = meter === 7 ? [2] : nested ? [4, 3, 2] : [3, 2];
  const stepGap = meter === 7 ? 0.27 : meter === 8 ? 0.24 : 0.21;
  for (const count of choices) {
    const start = i + 1 - count;
    if (start < 0) continue;
    const head = rows[start];
    if (
      head.beat <= prior ||
      head.beat % 0.5 ||
      Math.floor(head.beat / 8) !== Math.floor(rows[i].beat / 8) ||
      phrase.accents[(head.beat - phrase.start) * 2] <
        0.4 * phrase.accents[(rows[i].beat - phrase.start) * 2] ||
      release - head.time > 2.6 ||
      (count % 2 === 0 && exit && exit.time - rows[i + 1].time < 0.36)
    )
      continue;
    // A longer freeze must never turn a requested recovery gap into
    // time on one foot. Only extend through the same run in that case.
    const maxGap = typeof style.minRecovery === "number" ? fastGap : 0.8;
    const part = rows.slice(start, i + 2);
    if (
      part.some(
        (r, k) =>
          (r !== rows[i] && !single(r)) ||
          crossed(r.steps[0]) ||
          (k > 0 &&
            (r.time - part[k - 1].time < (k === 1 ? 0.2 : stepGap) ||
              r.time - part[k - 1].time > maxGap)),
      )
    )
      continue;
    const anchor = head.steps[0];
    const foot = 1 - anchor.foot;
    const outer = foot === 0 ? 0 : 3;
    const center =
      anchor.lane === 1
        ? 2
        : anchor.lane === 2
          ? 1
          : part[1].steps[0].lane === 2
            ? 2
            : 1;
    for (const first of [outer, center] as const) {
      const replacement = part.map((r, k) => {
        if (!k) return { ...r, steps: [{ ...anchor, endBeat: tail }] };
        const lane: Lane = k % 2 ? first : first === outer ? center : outer;
        const step: Step = { beat: r.beat, foot, lane };
        if (nested && (k === 1 || k === count)) {
          const end = shortTail(r, part[k + 1]?.time ?? release, grid);
          if (end !== undefined) step.endBeat = end;
        }
        return { ...r, steps: [step] };
      });
      if (
        count === 4 &&
        replacement.filter((r) => r.steps[0].endBeat !== undefined).length < 3
      )
        continue;
      const last = replacement.at(-1)!.steps[0];
      if (
        exit &&
        (exit.steps.length === 1 || exit.time - rows[i + 1].time < 0.36) &&
        exit.steps.some((s) => s.lane === last.lane)
      )
        continue;
      const window = [
        ...rows.slice(Math.max(0, start - 8), start),
        ...replacement,
        ...rows.slice(i + 2, i + 10),
      ];
      if (scan(window).some((h) => style[h.kind] === "None")) continue;
      rows.splice(start, part.length, ...replacement);
      return;
    }
  }
}

// Use a spaced freeze head for a two-panel accent. Either both panels stay
// down, or one releases immediately. Keep the incoming and outgoing lanes clear.
function jumpHold(rows: Row[], i: number, both: boolean, spacing: number) {
  const row = rows[i],
    head = row.steps[0],
    before = rows[i - 1],
    after = rows[i + 1];
  if (
    !before ||
    !after ||
    crossed(head) ||
    before.steps.some((n) => n.endBeat !== undefined) ||
    row.time - before.time < 0.27 ||
    after.time - row.time < 0.27
  )
    return false;
  const pairs: Step[][] = [];
  for (const direction of [-1, 1]) {
    for (let j = i + direction; rows[j]; j += direction) {
      if (rows[j].steps.length !== 2) continue;
      if (Math.abs(rows[j].time - row.time) < spacing) return false;
      pairs.push(rows[j].steps);
      break;
    }
  }
  const foot = 1 - head.foot;
  const options: Lane[] = [foot === 0 ? 0 : 3, 1, 2];
  for (const lane of options) {
    if (
      lane === head.lane ||
      before.steps.some((n) => n.lane === lane) ||
      after.steps.some((n) => n.lane === lane)
    )
      continue;
    const pair = [
      head,
      {
        beat: head.beat,
        lane,
        foot,
        ...(both ? { endBeat: head.endBeat } : {}),
      },
    ].sort((a, b) => a.foot - b.foot);
    if (pair[0].lane > pair[1].lane) continue;
    if (pairs.some((p) => p.every((n, k) => n.lane === pair[k].lane))) continue;
    row.steps = pair;
    return true;
  }
  return false;
}

export function varyHolds(
  rows: Row[],
  grid: Timing,
  meter: number,
  style: Style,
  seed: number,
  phrases: Phrase[],
) {
  if (meter < 7 || style.freeFoot === 0 || style.Holds === "None") return;
  const jumpGap =
    style.Jumps === "None"
      ? Infinity
      : typeof style.Jumps === "number"
        ? 8 / style.Jumps
        : style.Jumps === "Rare"
          ? 4
          : 1;
  // Vary the treatment independently for already active and resting
  // freezes. Preserve a regular single-tap and a quiet option in the cycle.
  let active = seed % 3,
    rests = seed % 3,
    jumps = seed % 2;
  let until = -Infinity;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i],
      head = row.steps[0];
    if (head.endBeat === undefined) continue;
    const prior = until;
    until = head.endBeat;
    const next = rows[i + 1];
    if (!next || row.beat <= prior) continue;
    const phrase = phrases[Math.floor(row.beat / 8)];
    const slot = (row.beat - phrase.start) * 2;
    // Keep a sustained onset planted. Moving it earlier, or adding a jump
    // over a soft sung note, would erase the cue that earned this hold.
    if (phrase.sustain[slot] >= 0.5) continue;
    const canJump = Number.isFinite(jumpGap) &&
      phrase.accents[slot] >= 0.45 * Math.max(...phrase.accents);
    if (next.beat < head.endBeat) {
      const variant = active++ % 3;
      if (variant !== 0) {
        extend(rows, i, grid, meter, style, meter >= 8 && variant === 2, prior, phrase);
      } else if (active > 1 && canJump) {
        jumpHold(rows, i, false, jumpGap);
      }
    } else if (rests++ % 3 !== 0 && canJump) {
      if (jumpHold(rows, i, jumps % 2 === 0, jumpGap)) jumps++;
    }
  }
}

// Count strictly later landings. A jump at the head is a separate accent,
// and each shorter hold inside a long one counts toward the Holds control.
export function holdDetails(rows: Row[]) {
  let active = 0;
  const multiple: number[] = [],
    nested: number[] = [],
    jumps: number[] = [],
    doubles: number[] = [];
  for (const [i, row] of rows.entries()) {
    const heads = row.steps.filter((n) => n.endBeat !== undefined);
    if (row.steps.length === 2 && heads.length)
      (heads.length === 2 ? doubles : jumps).push(row.time);
    for (const head of heads) {
      const tail = head.endBeat!;
      if (!(rows[i + 1]?.beat < tail)) continue;
      active++;
      if (rows[i + 2]?.beat < tail) multiple.push(row.time);
      for (let j = i + 1; j < rows.length && rows[j].beat < tail; j++) {
        if (
          rows[j].steps.some((n) => n.endBeat !== undefined && n.endBeat < tail)
        ) {
          nested.push(row.time);
          break;
        }
      }
    }
  }
  return { active, multiple, nested, jumps, doubles };
}
