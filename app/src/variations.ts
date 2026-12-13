import type { Batch, GeneratedChart } from "./generate.ts";

// Only accepted charts are exported. A comparison is a separate preview
// until the player keeps it. Undo and seed counters belong to each meter.
export class Variations {
  charts: GeneratedChart[];
  failed: Batch["failed"];
  candidate?: GeneratedChart;
  private seeds = new Map<number, number>();
  private history = new Map<number, GeneratedChart[]>();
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
  tryNext(meter: number) {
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
      if (JSON.stringify(current.notes) === JSON.stringify(next.notes))
        throw new Error("This variation repeats the same steps. Try again.");
      this.candidate = next;
    } else {
      this.charts = [...this.charts, next].sort((a, b) => a.meter - b.meter);
      this.failed = this.failed.filter((f) => f.meter !== meter);
    }
    return next;
  }
  keep() {
    const next = this.candidate!;
    const old = this.charts.find((c) => c.meter === next.meter)!;
    const stack = this.history.get(next.meter) ?? [];
    stack.push(old);
    this.history.set(next.meter, stack);
    this.charts = this.charts.map((c) => (c === old ? next : c));
    this.candidate = undefined;
  }
  canUndo(meter: number) {
    return !!this.history.get(meter)?.length;
  }
  undo(meter: number) {
    const old = this.history.get(meter)?.pop();
    if (old)
      this.charts = this.charts.map((c) => (c.meter === meter ? old : c));
  }
}
