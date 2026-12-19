import { joinSection } from "./section.ts";
import type { BeatRange } from "./locks.ts";
import type { Timing } from "./song.ts";
import type { Passage } from "./passage.ts";
import type { Preferences } from "./patterns.ts";
import type { Batch, GeneratedChart } from "./generate.ts";

// Only accepted charts are exported. Edited charts require explicit approval.
// Undo and seed counters belong to each meter.
export class Variations {
  private repeated(next: GeneratedChart, current: GeneratedChart) {
    const key = (chart: GeneratedChart) =>
      JSON.stringify(chart.notes.map((n) => [n.beat, n.lane, n.endBeat]));
    const offered = key(next);
    return (
      offered === key(current) ||
      (!!this.candidate && offered === key(this.candidate))
    );
  }
  charts: GeneratedChart[];
  failed: Batch["failed"];
  candidate?: GeneratedChart;
  private seeds = new Map<number, number>();
  private history = new Map<number, GeneratedChart[]>();
  // Choosing a version ends comparison without erasing earlier undo entries.
  private finishedComparisons = new Set<number>();
  private render: (meter: number, seed: number) => Batch;
  seedState() {
    return Object.fromEntries(this.seeds);
  }
  constructor(
    initial: Batch,
    render: (meter: number, seed: number) => Batch,
    seeds?: Record<number, number>,
  ) {
    this.charts = initial.charts;
    this.failed = initial.failed;
    this.render = render;
    for (const item of [...this.charts, ...this.failed])
      this.seeds.set(item.meter, seeds?.[item.meter] ?? item.seed);
  }
  // Reuse untouched meters, including discarded seed counters and undo
  // stacks. Copy the stacks so undo in a preview cannot change the old set.
  carryOver(previous: Variations, meters: number[]) {
    for (const meter of meters) {
      const old = previous.charts.find((c) => c.meter === meter);
      if (!old) continue;
      this.charts.push(old);
      this.seeds.set(meter, previous.seeds.get(meter) ?? old.seed);
      this.history.set(meter, [...(previous.history.get(meter) ?? [])]);
      if (previous.finishedComparisons.has(meter)) this.finishedComparisons.add(meter);
    }
    this.charts.sort((a, b) => a.meter - b.meter);
  }
  rerollLoop(
    meter: number, grid: Timing, range: Passage, prefs: Preferences,
    locks: BeatRange[], retry: boolean,
  ) {
    const current = this.charts.find(c => c.meter === meter)!;
    // Rejoin against the original while also rejecting the last result.
    // Only replace the right side once a different, valid join succeeds.
    const original = retry && !current.edited ? this.beforeUndo(meter) : undefined;
    const next = this.trySection(meter, grid, range, prefs, locks, original);
    if (!current.edited) this.keep(!!original);
    return next;
  }
  trySection(
    meter: number,
    grid: Timing,
    range: Passage,
    prefs: Preferences,
    locks: BeatRange[] = [],
    original?: GeneratedChart,
  ) {
    const current = this.charts.find((c) => c.meter === meter)!;
    const base = this.seeds.get(meter) ?? current.seed;
    // Use the original song context to choose motifs, but take only the
    // selected interval. Failed joins never replace accepted notes.
    for (let i = 1; i <= 8; i++) {
      const proposal = this.render(meter, base + i).charts[0];
      if (!proposal) continue;
      const next = joinSection(original ?? current, proposal, grid, range, prefs, locks);
      if (next && !this.repeated(next, current)) {
        this.seeds.set(meter, next.seed);
        this.candidate = next;
        return next;
      }
    }
    this.seeds.set(meter, base + 8);
    throw new Error(
      locks.length
        ? "No different steps fit around the locks. Try a different range or unlock a passage."
        : "No different steps fit both ends of this passage. Try a longer range or move a boundary away from a hold.",
    );
  }
  tryNext(meter: number, original?: GeneratedChart, attempts = 8): GeneratedChart {
    const seed = (this.seeds.get(meter) ?? 0) + 1;
    this.seeds.set(meter, seed);
    const batch = this.render(meter, seed);
    if (batch.failed.length) {
      this.failed = this.failed.map((f) =>
        f.meter === meter ? batch.failed[0] : f,
      );
      throw new Error(batch.failed[0].reason);
    }
    const next = batch.charts[0];
    const current = this.charts.find((c) => c.meter === meter);
    if (current) {
      if (this.repeated(next, current) || (original && this.repeated(next, original))) {
        if (attempts > 1) return this.tryNext(meter, original, attempts - 1);
        throw new Error("This variation repeats the same steps. Try again.");
      }
      this.candidate = next;
    } else {
      this.charts = [...this.charts, next].sort((a, b) => a.meter - b.meter);
      this.failed = this.failed.filter((f) => f.meter !== meter);
    }
    return next;
  }
  keep(replaceLatest = false) {
    const next = this.candidate!;
    const old = this.charts.find((c) => c.meter === next.meter)!;
    const stack = this.history.get(next.meter) ?? [];
    if (!replaceLatest) stack.push(old);
    this.history.set(next.meter, stack);
    this.finishedComparisons.delete(next.meter);
    this.charts = this.charts.map((c) => (c === old ? next : c));
    this.candidate = undefined;
  }
  canUndo(meter: number) {
    return !!this.history.get(meter)?.length;
  }
  canCompare(meter: number) {
    return this.canUndo(meter) && !this.finishedComparisons.has(meter);
  }
  finishComparison(meter: number) {
    this.finishedComparisons.add(meter);
  }
  beforeUndo(meter: number) {
    return this.history.get(meter)?.at(-1);
  }
  undo(meter: number) {
    const old = this.history.get(meter)?.pop();
    if (old)
      this.charts = this.charts.map((c) => (c.meter === meter ? old : c));
  }
}
