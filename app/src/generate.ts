import {
  maxMeter,
  modernPlan,
  scaleTag,
  validMeter,
  type Scale,
} from "./scale.ts";
import { timeAtBeat, type Chart, type Timing, type Lane } from "./song.ts";
import type { VocalCue } from "./vocals.ts";
import type { Attack } from "./analyze.ts";
import { beatAtTime } from "./timing.ts";
import profiles from "./profiles.json" with { type: "json" };
import { effort } from "./effort.ts";

import {
  rowsOf,
  scan,
  counts,
  crossed,
  patterns,
  type Step,
  type Preferences,
  styleFor,
  validStyle,
  type Style,
  type Frequency,
} from "./patterns.ts";
import { varyHolds } from "./holds.ts";
import { limitStamina, staminaReport } from "./stamina.ts";
import { customize, randomFor } from "./customize.ts";

export const generatorVersion = "4.5";
const modernVersion = "5.0";
export interface GeneratedChart extends Chart {
  notes: Step[];
  seed: number;
  version: string;
  edited?: boolean;
  stats: ReturnType<typeof effort>;
  counts: ReturnType<typeof counts>;
}
interface Phrase {
  start: number;
  accents: number[];
  fills: number[];
  vocals: number[];
  energy: number;
}

// Eight beats per phrase, with half-beat pickups. Compare recurring
// accent shapes independently of the loudness of each repetition.
function phrases(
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
    part.accents[slot % 16] = Math.max(part.accents[slot % 16], accent);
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

function similarity(a: number[], b: number[]) {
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

// Within each motif, outside steps and center steps alternate between
// the two feet. Outside steps mirror automatically on a right-foot entry.
const motifs = [
  "ODUOOUDO",
  "OUDOODOU",
  "ODOUOUDO",
  "OUDODOOU",
  "OUODUODO",
  "ODUODUOO",
];

// Approximate shares of jump pairs in the steady-tempo meter 7 references.
// The lanes in each pair are assigned to the left and right foot respectively.
const jumps: { panels: [Lane, Lane]; share: number }[] = [
  { panels: [0, 3], share: 0.33 },
  { panels: [0, 1], share: 0.17 },
  { panels: [1, 3], share: 0.16 },
  { panels: [1, 2], share: 0.15 },
  { panels: [2, 3], share: 0.1 },
  { panels: [0, 2], share: 0.09 },
];

class Footwork {
  private feet: [Lane, Lane] = [0, 3];
  private nextFoot = 0;
  private afterJump = false;
  private counts = jumps.map(() => 0);
  private jumpCount = 0;
  private lastPair = -1;

  jump(beat: number, gap: number): Step[] {
    let best = -Infinity;
    let choice = 0;
    const incoming = this.feet[1 - this.nextFoot];
    for (const [i, { panels, share }] of jumps.entries()) {
      if (i === this.lastPair) continue;
      // Avoid immediately striking the incoming panel again in a fast run.
      if (gap < 0.36 && panels.includes(incoming)) continue;
      const deficit = (this.jumpCount + 1) * share - this.counts[i];
      const travel = panels.filter(
        (lane, foot) => this.feet[foot] !== lane,
      ).length;
      const score = deficit - travel * 0.15;
      if (score > best) {
        best = score;
        choice = i;
      }
    }
    this.counts[choice]++;
    this.jumpCount++;
    this.lastPair = choice;
    this.feet = [...jumps[choice].panels];
    this.afterJump = true;
    return this.feet.map((lane, foot) => ({ beat, lane, foot }));
  }

  step(beat: number, panel: string): Step {
    const outer: Lane = this.nextFoot === 0 ? 0 : 3;
    const preferred: Lane = panel === "D" ? 1 : panel === "U" ? 2 : outer;
    let lane = preferred;
    if (this.afterJump) {
      // Leave the jump on a free panel, facing the screen. Each foot
      // can reach its own outside lane and either center lane.
      const options: Lane[] = [preferred, outer, 1, 2];
      lane = options.find((candidate) => !this.feet.includes(candidate))!;
    } else if (lane === this.feet[1 - this.nextFoot]) {
      lane = outer;
    }
    const foot = this.nextFoot;
    this.feet[foot] = lane;
    this.nextFoot = 1 - foot;
    this.afterJump = false;
    return { beat, lane, foot };
  }
}

// Keep the intended path for each step so a hold, a jump or a phrase
// boundary cannot silently require an extra foot.
export function validateFootwork(notes: Step[], allowCrossovers = false) {
  validateContacts(notes, allowCrossovers, 2);
}

export function validateEditedSteps(notes: Step[]) {
  validateContacts(notes, true, 4);
}

function validateContacts(
  notes: Step[],
  allowCrossovers: boolean,
  limit: 2 | 4,
) {
  const until = Array<number>(limit).fill(-Infinity);
  const occupied = [-Infinity, -Infinity, -Infinity, -Infinity];
  let previous = -Infinity;
  for (const step of notes) {
    const { beat, lane, foot, endBeat } = step;
    if (
      !Number.isFinite(beat) ||
      !(beat >= 0 && beat >= previous) ||
      !Number.isInteger(foot) ||
      foot < 0 ||
      foot >= limit ||
      (foot >= 2 && (beat > until[0] || beat > until[1])) ||
      (!allowCrossovers && crossed(step)) ||
      !(beat > occupied[lane]) ||
      beat <= until[foot] ||
      (endBeat !== undefined && !(endBeat > beat && Number.isFinite(endBeat)))
    )
      throw new Error("Invalid foot placement at beat " + beat);
    occupied[lane] = until[foot] = endBeat ?? beat;
    previous = beat;
  }
}

export interface FailedChart {
  meter: number;
  seed: number;
  reason: string;
}
export interface Batch {
  charts: GeneratedChart[];
  failed: FailedChart[];
}
export function generateCharts(
  grid: Timing,
  attacks: Attack[],
  duration: number,
  meters: number[],
  seed = 0,
  prefs: Preferences = {},
  vocals: VocalCue[] = [],
  scale: Scale = "classic",
) {
  const batch = generateBatch(
    grid,
    attacks,
    duration,
    meters,
    seed,
    prefs,
    vocals,
    scale,
  );
  if (batch.failed.length) throw new Error(batch.failed[0].reason);
  return batch.charts;
}

export function generateBatch(
  grid: Timing,
  attacks: Attack[],
  duration: number,
  meters: number[],
  seed = 0,
  preferences: Preferences = {},
  vocals: VocalCue[] = [],
  scale: Scale = "classic",
): Batch {
  if (!Number.isSafeInteger(seed) || seed < 0)
    throw new Error("Invalid variation seed.");
  if (!meters.length || meters.some((m) => !validMeter(m, scale)))
    throw new Error(
      "Choose at least one meter from 1 to " + maxMeter(scale) + ".",
    );
  if (!validStyle(preferences))
    throw new Error("Invalid pattern or stamina setting.");
  const parts = phrases(grid, attacks, duration, vocals);
  const energy = parts.map((p) => p.energy).sort((a, b) => a - b);
  const typical = energy[Math.floor(energy.length * 0.7)];
  const themes: { shape: number[]; motif: string }[] = [];
  const plan = parts.map((part, index) => {
    const match = themes.find((t) => similarity(part.accents, t.shape) > 0.9);
    // Vary repeated themes together. Different phrases rotate by different
    // amounts after the first six variations, avoiding a six-chart loop.
    const shift = seed + Math.floor(seed / motifs.length) * (index + 1);
    const motif = match?.motif ?? motifs[(index + shift) % motifs.length];
    if (!match && part.energy && part.energy >= typical * 0.09)
      themes.push({ shape: part.accents, motif });
    return {
      ...part,
      motif,
      recovery: index % 4 === 3 || part.energy < typical * 0.6,
    };
  });
  const batch: Batch = { charts: [], failed: [] };
  for (const level of [...new Set(meters)].sort((a, b) => a - b)) {
    try {
      const prefs = styleFor(preferences, level);
      const planForLevel = scale === "modern" ? modernPlan(level) : undefined;
      const meter = planForLevel?.tier ?? level;
      const raw = arrange(
        grid,
        attacks,
        duration,
        plan,
        typical,
        meter,
        prefs,
        seed,
        planForLevel,
      );
      const rows = rowsOf(raw, grid);
      const original = rows.length;
      customize(rows, grid, meter, seed, prefs);
      const limited =
        prefs.maxRun !== undefined || prefs.minRecovery !== undefined;
      const beforeLimits = rows.length;
      limitStamina(rows, grid, prefs);
      const trimmed = rows.length < beforeLimits;
      varyHolds(rows, grid, meter, prefs, seed);
      const notes = rows.flatMap((r) => r.steps);
      const totals = counts(scan(rows));
      const banned = patterns.filter((k) => prefs[k] === "None");
      const violations = banned.filter((k) => totals[k] > 0);
      if (violations.length)
        throw new Error(
          "Could not exclude " +
            violations.join(", ") +
            ". Try another variation or relax an exclusion.",
        );
      if (limited && rows.length) {
        const issue = staminaReport(rows, grid, prefs).violations[0];
        if (issue)
          throw new Error(
            "Stamina limit exceeded at " +
              issue.start.toFixed(1) +
              " s. Increase the run limit or shorten recovery.",
          );
      }
      const allowCrossovers =
        prefs.Crossovers !== undefined && prefs.Crossovers !== "None";
      validateFootwork(notes, allowCrossovers);
      // A heavily trimmed chart cannot honestly carry the requested meter.
      // Compare against this song's playable rhythm before exclusions.
      const floor = meter === 10 ? 0.85 : 0.7;
      if (
        !rows.length ||
        ((banned.length || trimmed) &&
          original >= 32 &&
          rows.length < original * floor)
      )
        throw new Error(
          "Too few steps remain (" +
            rows.length +
            " of " +
            original +
            " rows). " +
            (trimmed
              ? "Increase the run limit or shorten recovery."
              : "Try a lower meter or relax the exclusions for " +
                banned.join(", ") +
                "."),
        );
      batch.charts.push({
        meter: level,
        ...scaleTag(scale),
        notes,
        version: planForLevel ? modernVersion : generatorVersion,
        seed,
        counts: totals,
        stats: effort({ meter: level, notes }, grid),
      });
    } catch (error) {
      batch.failed.push({
        meter: level,
        seed,
        reason: (error as Error).message,
      });
    }
  }
  return batch;
}

function cooldown(
  setting: Frequency | undefined,
  normal: number,
  fast: number,
) {
  if (typeof setting === "number") return fast * (10 / setting);
  switch (setting) {
    case "None":
      return Infinity;
    case "Rare":
      return Math.max(normal * 2, fast * 5);
    case "Sometimes":
      return Math.max(normal, fast * 2);
    case "Often":
      return fast;
    default:
      return normal;
  }
}

// A fast run needs a real gap. Avoid filling every offbeat in a long
// recording just because the tempo permits it. Keep all downbeats.
function relief(
  meter: number,
  start: number,
  recovery: boolean,
  long: boolean,
  streams?: Frequency,
) {
  if (meter < 7) return [];
  if (recovery) return [3, 9];
  const phrase = (start / 8) % 4;
  if (streams === "Often") return phrase === 1 ? [15] : [];
  if (meter === 7)
    return phrase === 1 ? [5, 11, 15] : phrase === 2 ? [7] : [7, 15];
  if (meter === 8)
    return phrase === 1 ? [3, 9, 15] : phrase === 0 ? [7, 15] : [15];
  if (meter === 9)
    return phrase === 1
      ? [5, 11, 15]
      : long && (phrase === 2 || start % 64 === 0)
        ? [15]
        : [];
  return phrase === 1 || (long && phrase === 2) ? [15] : [];
}

// Seconds between steps, including across tempo changes. Only the upper
// meters use the faster spacing for short sixteenth-note runs.
const spacing = [0.49, 0.42, 0.35, 0.28, 0.235, 0.2, 0.17, 0.15, 0.14, 0.12];
const burstSpacing = [0.13, 0.12, 0.105, 0.09];
const maxFills = [1, 3, 7, 12];

type PlannedPhrase = Phrase & { motif: string; recovery: boolean };

// Give one musical peak a connected run. Finish just before a scheduled
// recovery and require energy throughout, so a single hit cannot win.
function featuredRun(
  plan: PlannedPhrase[],
  grid: Timing,
  meter: number,
  duration: number,
  typical: number,
) {
  const limit = meter === 8 ? 8 : meter === 9 ? 12 : 16;
  let best = 0;
  let run: { start: number; end: number } | undefined;
  for (let end = 3; end < plan.length; end += 4) {
    const to = timeAtBeat(grid, plan[end].start);
    if (to > duration - 1) continue;
    for (let count = meter === 8 ? 2 : 3; count >= 2; count--) {
      const start = plan[end - count].start;
      const from = timeAtBeat(grid, start);
      const parts = plan.slice(end - count, end);
      if (
        from < 1.5 ||
        to - from > limit ||
        parts.some((p) => p.recovery || p.energy < typical * 0.8)
      )
        continue;
      const strength = Math.min(...parts.map((p) => p.energy)) * count;
      if (strength > best) {
        run = { start, end: plan[end].start };
        best = strength;
      }
    }
  }
  return run;
}

function arrange(
  grid: Timing,
  attacks: Attack[],
  duration: number,
  plan: PlannedPhrase[],
  typical: number,
  meter: number,
  prefs: Style,
  seed: number,
  modern?: ReturnType<typeof modernPlan>,
) {
  const target = profiles[String(meter) as keyof typeof profiles];
  const upper = meter >= 8 && duration >= 45;
  const autoRuns =
    !modern &&
    upper &&
    prefs.Streams === undefined &&
    prefs.maxRun === undefined &&
    prefs.minRecovery === undefined;
  const run = autoRuns
    ? featuredRun(plan, grid, meter, duration, typical)
    : undefined;
  const chance = randomFor(seed + 41, meter);
  // Reserve more two-foot accents on hard charts. A faster cooldown
  // still requires an audible beat and room to land and leave the jump.
  const autoJumps = upper && meter >= 9 && prefs.Jumps === undefined;
  const normalGap = modern
    ? 60 / modern.jumps
    : meter === 7
      ? 3.2
      : 60 / target.jumpsPerMinute;
  const jumpSpacing =
    autoJumps && !modern
      ? meter === 9
        ? 2.45
        : 1.85
      : cooldown(prefs.Jumps, normalGap, 1.8);
  const nextDelay = () =>
    typeof prefs.Jumps === "number"
      ? Math.max(1.8, jumpSpacing * (0.75 + 0.5 * chance()))
      : jumpSpacing;
  let jumpDelay = nextDelay();
  const holdDelay =
    upper && prefs.Holds === undefined ? 8 : cooldown(prefs.Holds, 12, 4);
  const numericHolds = typeof prefs.Holds === "number";
  const notes: Step[] = [];
  const feet = new Footwork();
  const minGap = modern?.minGap ?? spacing[meter - 1];
  const burstGap = modern?.minGap ?? burstSpacing[meter - 7];
  let carry = 0;
  let previous = -Infinity,
    lastJump = -Infinity,
    lastHold = -Infinity;
  let holds = 0;
  let attackIndex = 0;
  function hasMusic(seconds: number) {
    while (
      attackIndex < attacks.length &&
      attacks[attackIndex].time <= seconds - 0.4
    )
      attackIndex++;
    return (
      attackIndex < attacks.length && attacks[attackIndex].time < seconds + 0.4
    );
  }
  for (const part of plan) {
    if (!part.energy || part.energy < typical * 0.09) continue;
    const from = timeAtBeat(grid, part.start);
    const span = timeAtBeat(grid, part.start + 8) - from;
    const { motif, recovery } = part;
    const featured = run && part.start >= run.start && part.start < run.end;
    const beforeRun = !recovery && part.start + 8 === run?.start;
    const endRun = part.start + 8 === run?.end;
    const openStream =
      typeof prefs.Streams === "number" && prefs.Streams > 5
        ? chance() < (prefs.Streams - 5) / 5
        : prefs.Streams === "Often";
    const breaks =
      featured || (modern && prefs.Streams === undefined)
        ? []
        : relief(
            meter,
            part.start,
            recovery,
            duration > 150,
            openStream ? "Often" : prefs.Streams,
          );
    // Leave space to enter and exit the run.
    if ((beforeRun || endRun) && !breaks.includes(15)) breaks.push(15);
    const rate = modern
      ? modern.pace * (recovery ? 0.69 + modern.push : 1.13 + modern.push)
      : meter === 7
        ? recovery
          ? 2.05
          : 3.25
        : meter === 6
          ? target.rowsPerSecond * (recovery ? 0.58 : 1.05)
          : target.rowsPerSecond * (recovery ? 0.72 : 1.1);
    // Short songs were particularly light at 7–9. Spend extra landings
    // on accented phrases while preserving the scheduled recovery phrases.
    const compact =
      duration >= 45 &&
      duration <= 150 &&
      meter >= 7 &&
      meter <= 9 &&
      !recovery;
    const vocalAccent =
      prefs.vocalFocus !== 0 && part.vocals.filter((v) => v >= 0.4).length >= 2;
    // Carry fractional landings into the next phrase. Adjacent levels
    // can differ by less than one row per phrase at the same tempo.
    let desired = Math.max(1, Math.round(span * rate + carry));
    if (modern) carry = Math.max(-0.5, span * rate + carry - desired);
    if (!modern && compact && vocalAccent && part.energy >= typical * 0.65) {
      desired++;
      if (meter < 9) desired++;
      if (prefs.Streams === undefined && breaks.length === 3)
        breaks.splice(0, meter === 9 ? 1 : 2);
    }
    const peak = Math.max(...part.accents) || 1;
    // Require a phrase of voiced accents. A lone pitched drum or isolated
    // instrument should not steer an otherwise beat-led passage.
    const focus = typeof prefs.vocalFocus === "number" ? prefs.vocalFocus : 8;
    const voice =
      part.vocals.filter((v) => v >= 0.26).length >= 2 ? focus / 10 : 0;
    const vocal = (slot: number) => voice * part.vocals[slot * 2];
    const fast = timeAtBeat(grid, part.start + 1) - from <= 0.35;
    if (featured) {
      // Eighth notes are sufficient at normal tempos. At high BPM keep
      // the normal note budget and let intervening quarter notes connect.
      if (!fast) desired = Math.max(desired, 16);
    } else if (
      autoRuns &&
      duration >= 100 &&
      !recovery &&
      part.energy < typical
    ) {
      // On longer songs ease off between peaks, keeping more vocal pickups.
      desired = Math.max(8, desired - (vocalAccent && meter === 9 ? 1 : 2));
    }
    // Above ~171 BPM a whole beat still falls inside the fast-run
    // window. Clear the weak beat and its pickups before ranking candidates.
    const phase = part.start % 32;
    const clearBeat = (slot: number) => {
      if (modern || !fast || meter < 7 || openStream) return false;
      if (beforeRun || endRun) return slot >= 13;
      if (featured) return false;
      const middle = Math.abs(slot - 6) <= 1;
      const ending = slot >= 13;
      if (recovery) return middle;
      if (meter === 7) return ending && part.start % 64 !== 16;
      if (meter === 8)
        return (middle && phase === 8) || (ending && phase !== 16);
      if (meter === 9)
        return (phase === 8 && (ending || middle)) || (phase === 0 && ending);
      return false;
    };
    // Rank subdivisions with the main beats on Modern. At a slower tempo,
    // waiting until after the eighths are filled caps several levels at
    // the same rhythm and crowds out sung pickups.
    const divisions = modern && modern.level >= 10 ? 2 : 1;
    const candidates = Array.from(
      { length: part.accents.length * divisions },
      (_, index) => {
        const slot = index / divisions;
        const accent = Number.isInteger(slot)
          ? part.accents[slot]
          : part.fills[Math.floor(slot)];
        const beat = part.start + slot / 2;
        const seconds = timeAtBeat(grid, beat);
        const priority =
          (slot % 4 === 0
            ? 1.1
            : slot % 2 === 0
              ? 0.65
              : Number.isInteger(slot)
                ? 0
                : -0.55) +
          accent / peak +
          3.5 * vocal(slot) +
          (slot === 0 ? 3 * voice : 0);
        return { slot, beat, seconds, priority, accent };
      },
    ).filter(
      (c) =>
        !clearBeat(c.slot) &&
        c.seconds >= 1.5 &&
        c.seconds < duration - 0.25 &&
        (!recovery || c.slot < (meter === 6 || meter === 8 ? 11 : 13)) &&
        (c.slot % 2 === 0 ||
          (meter >= 4 &&
            (c.accent > 0 || vocal(c.slot) > 0.16 || meter >= 8))) &&
        hasMusic(c.seconds),
    );
    // A tight stream can crowd out every two-foot accent. Reserve a
    // landing and exit on a strong beat, leaving the faster notes elsewhere.
    const landing =
      (!modern || !autoJumps || part.start % 32 !== 8) &&
      meter >= 8 &&
      !recovery &&
      (!featured || fast) &&
      (span < 8 * 0.44 || (autoJumps && meter === 10)) &&
      Number.isFinite(jumpDelay)
        ? candidates
            .filter(
              (c) =>
                c.slot % 4 === 0 &&
                c.accent > 0 &&
                c.seconds - previous >= 0.22 &&
                c.seconds - lastJump > jumpDelay,
            )
            .sort(
              (a, b) =>
                (b.accent - a.accent) / peak +
                3 * (vocal(b.slot) - vocal(a.slot)),
            )[0]
        : undefined;
    const chosen: typeof candidates = [];
    for (const cue of candidates.sort((a, b) => b.priority - a.priority)) {
      if (chosen.length >= desired) break;
      if (
        landing &&
        cue !== landing &&
        Math.abs(cue.seconds - landing.seconds) < 0.22
      )
        continue;
      if (
        (modern || meter !== 7) &&
        (cue.seconds - previous < minGap ||
          chosen.some((c) => Math.abs(c.seconds - cue.seconds) < minGap))
      )
        continue;
      chosen.push(cue);
    }
    chosen.sort((a, b) => a.beat - b.beat);
    const budget = chosen.length;
    // Only exchange a rest for another actual break in a fast passage.
    // An isolated offbeat already has room and needs no additional cut.
    const canRest = (i: number) =>
      i > 0 &&
      !fast &&
      chosen[i].seconds - chosen[i - 1].seconds <= 0.35 &&
      (chosen[i + 1]?.seconds ?? from + span) - chosen[i].seconds <= 0.35;
    if (voice && !fast) {
      for (const [j, slot] of breaks.entries()) {
        if (
          vocal(slot) < 0.24 ||
          !canRest(chosen.findIndex((c) => c.slot === slot))
        )
          continue;
        const alternative = chosen
          .filter(
            (c, i) =>
              Math.abs(c.slot - slot) === 2 &&
              !breaks.includes(c.slot) &&
              vocal(c.slot) < vocal(slot) * 0.45 &&
              canRest(i),
          )
          .sort((a, b) => a.priority - b.priority)[0];
        if (alternative) breaks[j] = alternative.slot;
      }
    }
    for (let i = chosen.length - 1; i >= 1; i--) {
      if (breaks.includes(chosen[i].slot) && canRest(i)) chosen.splice(i, 1);
    }
    if (
      !modern &&
      meter >= 7 &&
      !recovery &&
      part.energy >= typical * (meter === 7 ? 0.85 : 0.65)
    ) {
      const pickups: typeof candidates = [];
      for (let i = 1; i < chosen.length - 2; i++) {
        const cue = chosen[i];
        const following = chosen[i + 1];
        if (
          following.slot !== cue.slot + 1 ||
          cue === landing ||
          following === landing
        )
          continue;
        const beat = cue.beat + 0.25,
          seconds = timeAtBeat(grid, beat);
        const strength = part.fills[cue.slot];
        const sung = vocal(cue.slot + 0.5);
        if (meter === 7) {
          if (
            following.seconds - cue.seconds < 0.27 ||
            (strength <= peak * 0.24 && sung < 0.27)
          )
            continue;
        } else if (
          Math.min(seconds - cue.seconds, following.seconds - seconds) <
          burstGap
        )
          continue;
        // Prefer audible pickups. On higher meters continue a fast
        // subdivision into adjacent accented steps when the pulse is steady.
        const priority =
          (meter === 7
            ? strength
            : strength + 0.12 * (cue.accent + following.accent)) +
          3.5 * peak * sung;
        if (priority > 0)
          pickups.push({
            slot: cue.slot + 0.5,
            beat,
            seconds,
            accent: strength,
            priority,
          });
      }
      const count =
        meter === 7
          ? 1
          : Math.min(
              maxFills[meter - 7] - (meter === 10 && duration > 150 ? 1 : 0),
              breaks.length >= 3 ? 2 : Infinity,
              Math.max(0, desired - budget),
            );
      chosen.push(
        ...pickups.sort((a, b) => b.priority - a.priority).slice(0, count),
      );
      chosen.sort((a, b) => a.beat - b.beat);
    }
    for (const [i, cue] of chosen.entries()) {
      const { seconds, beat } = cue;
      const gap = seconds - previous;
      const burst = i > 0 && beat - chosen[i - 1].beat === 0.25;
      if (gap < (burst && meter >= 7 ? burstGap : minGap)) continue;
      const next = chosen[i + 1]?.seconds ?? from + span;
      const jump =
        cue.slot % 4 === 0 &&
        cue.accent > 0 &&
        meter > 1 &&
        seconds - lastJump > jumpDelay &&
        gap >= (meter >= 8 ? 0.22 : 0.28) &&
        next - seconds >= (meter >= 8 ? 0.22 : 0.27) &&
        !recovery;
      if (jump) {
        notes.push(...feet.jump(beat, gap));
        lastJump = seconds;
        jumpDelay = nextDelay();
      } else {
        const note = feet.step(
          beat,
          motif[(i + (modern?.level ?? 0)) % motif.length],
        );
        // A second, shorter freeze can frame the start of a quiet phrase.
        // Release halfway between the free-foot tap and the next step.
        if (
          prefs.Holds === "Often" &&
          prefs.freeFoot !== 0 &&
          meter >= 6 &&
          recovery &&
          i === 0 &&
          chosen.length >= 6 &&
          seconds - lastHold > holdDelay
        ) {
          const release = (chosen[1].beat + chosen[2].beat) / 2;
          const tail = timeAtBeat(grid, release);
          if (
            tail - chosen[1].seconds >= 0.13 &&
            chosen[2].seconds - tail >= 0.13 &&
            tail - seconds <= 1.5
          )
            note.endBeat = release;
        }
        if (
          !numericHolds &&
          meter >= 3 &&
          recovery &&
          i === chosen.length - 1 &&
          seconds - lastHold > holdDelay &&
          beat <= part.start + 6 &&
          timeAtBeat(grid, beat + 1) < duration - 0.3
        ) {
          // Start some freezes on the preceding step. The final accent
          // becomes a tap by the free foot. Keep the original release and
          // the rest before the next phrase, even across a tempo change.
          const entry = notes.at(-1);
          const release = beat + 1;
          const cycle = meter >= 8 ? 3 : 2;
          const layered =
            meter >= 6 &&
            (typeof prefs.freeFoot === "number"
              ? chance() < prefs.freeFoot / 10
              : (holds + 1) % cycle !== 0);
          const canSustain =
            layered &&
            entry &&
            entry.beat >= part.start &&
            entry.foot !== note.foot &&
            entry.lane !== note.lane &&
            beat - entry.beat <= 1 &&
            gap >= 0.2 &&
            gap <= 0.75 &&
            timeAtBeat(grid, release) - seconds >= 0.25 &&
            previous - lastHold > holdDelay;
          const head = canSustain ? entry : note;
          head.endBeat = release;
          lastHold = seconds;
          holds++;
        }
        notes.push(note);
      }
      previous = seconds;
    }
  }
  if (!notes.length)
    throw new Error("No playable steps found. Check the first beat and tempo.");
  if (numericHolds && meter >= 3)
    placeHolds(notes, grid, duration, meter, holdDelay, prefs, seed);
  return notes;
}

// Reserve the initial freeze and its release. After the pattern and stamina
// passes, varyHolds can extend it over earlier accents with the free foot.
function placeHolds(
  notes: Step[],
  grid: Timing,
  duration: number,
  meter: number,
  delay: number,
  prefs: Style,
  seed: number,
) {
  const rows = rowsOf(notes, grid);
  const random = randomFor(seed + 73, meter);
  const activity =
    typeof prefs.freeFoot === "number"
      ? prefs.freeFoot / 10
      : meter >= 8
        ? 2 / 3
        : 0.5;
  let after = rows[0].time + random() * delay;
  for (let i = 0; i < rows.length - 1; i++) {
    const row = rows[i],
      next = rows[i + 1],
      following = rows[i + 2];
    if (row.time < after || row.steps.length !== 1 || row.beat % 0.5 !== 0)
      continue;
    const head = row.steps[0];
    const layered =
      meter >= 6 &&
      random() < activity &&
      following &&
      next.steps.length === 1 &&
      next.steps[0].foot !== head.foot &&
      next.steps[0].lane !== head.lane &&
      next.time - row.time >= 0.2 &&
      next.time - row.time <= 0.75 &&
      following.time - next.time >= 0.26;
    const last = layered ? next : row;
    const exit = layered ? following : next;
    // Favor a full beat when the phrase has air, then try shorter tails.
    for (const length of [1, 0.75, 0.5, 0.25]) {
      const end = last.beat + length,
        time = timeAtBeat(grid, end);
      if (
        time > duration - 0.25 ||
        time > exit.time - 0.13 ||
        time - row.time > 1.6 ||
        time - last.time < (layered ? 0.13 : 0.23)
      )
        continue;
      head.endBeat = end;
      after = row.time + delay * (0.75 + random() * 0.5);
      break;
    }
  }
}
