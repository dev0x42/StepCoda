import { timeAtBeat, type Chart, type Timing, type Lane } from "./song.ts";

interface Target {
  lane: Lane;
  time: number;
  until?: number;
  done: boolean;
}
const windowSeconds = 0.135;
export class Judge {
  private targets: Target[];
  private cursor = 0;
  private holds = new Map<Lane, number>();
  pressed = new Set<Lane>();
  hit = 0;
  missed = 0;
  message = "Ready";
  constructor(
    chart: Chart,
    grid: Timing,
    start = 0,
    offsetMs = 0,
    end = Infinity,
  ) {
    // Positive calibration compensates for keys arriving late. Use the
    // original song position to skip notes before a seek.
    const delay = offsetMs / 1000;
    this.targets = chart.notes.map((n) => ({
      lane: n.lane,
      time: timeAtBeat(grid, n.beat) + delay,
      until:
        n.endBeat === undefined
          ? undefined
          : timeAtBeat(grid, n.endBeat) + delay,
      done: false,
    }));
    if (Number.isFinite(end))
      this.targets = this.targets.filter((t) => t.time - delay < end - 1e-7);
    // Seeking into a hold shows the tail without charging for a skipped head.
    while (this.targets[this.cursor]?.time < start + delay - 0.001)
      this.cursor++;
  }
  private miss(message: string) {
    this.missed++;
    this.message = message;
  }
  advance(now: number) {
    for (const [lane, end] of this.holds) {
      if (now >= end) {
        this.hit++;
        this.message = "Held";
        this.holds.delete(lane);
      }
    }
    while (this.cursor < this.targets.length) {
      const next = this.targets[this.cursor];
      if (!next.done && next.time + windowSeconds >= now) break;
      if (!next.done) this.miss("Miss");
      this.cursor++;
    }
  }
  press(lane: Lane, now: number) {
    if (this.pressed.has(lane)) return;
    this.advance(now);
    this.pressed.add(lane);
    let best: Target | undefined;
    for (let i = this.cursor; i < this.targets.length; i++) {
      const n = this.targets[i];
      if (n.time > now + windowSeconds) break;
      if (n.done || n.lane !== lane) continue;
      if (!best || Math.abs(now - n.time) < Math.abs(now - best.time)) best = n;
    }
    if (!best) {
      this.message = "Off beat";
      return;
    }
    best.done = true;
    const delta = Math.round((now - best.time) * 1000);
    const judgement =
      Math.abs(delta) <= 45
        ? "On time"
        : (delta < 0 ? "Early " : "Late ") + Math.abs(delta) + " ms";
    if (best.until !== undefined) {
      this.holds.set(lane, best.until);
      this.message = "Hold · " + judgement;
    } else {
      this.hit++;
      this.message = judgement;
    }
  }
  release(lane: Lane, now: number) {
    this.advance(now);
    this.pressed.delete(lane);
    const end = this.holds.get(lane);
    if (end === undefined) return;
    this.holds.delete(lane);
    if (now < end - 0.09) this.miss("Released early");
    else {
      this.hit++;
      this.message = "Held";
    }
  }
  clearKeys() {
    this.pressed.clear();
    this.holds.clear();
  }
}
