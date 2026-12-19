import {
  timeAtBeat,
  type Chart,
  type Timing,
  type Lane,
  type Note,
} from "./song.ts";

export type Outcome = "hit" | "miss" | "holding" | "dropped";
export interface Feedback {
  grade: "Early" | "Late" | "On time" | "Held" | "Dropped" | "Miss" | "Off beat";
  ms?: number;
}
interface Target {
  note: Note;
  lane: Lane;
  time: number;
  until?: number;
  done: boolean;
}
const windowSeconds = 0.135;
export class Judge {
  private rate: number;
  private targets: Target[];
  private cursor = 0;
  private holds = new Map<Lane, Target>();
  outcomes = new Map<Note, Outcome>();
  pressed = new Set<Lane>();
  hit = 0;
  missed = 0;
  early = 0;
  late = 0;
  drops = 0;
  feedback = new Map<Lane, Feedback>();
  message = "Ready";
  constructor(
    chart: Chart,
    grid: Timing,
    start = 0,
    offsetMs = 0,
    end = Infinity,
    rate = 1,
  ) {
    // Positive calibration compensates for keys arriving late. Use the
    // original song position to skip notes before a seek.
    this.rate = rate;
    const delay = (offsetMs * rate) / 1000;
    this.targets = chart.notes.map((n) => ({
      note: n,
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
      if (now >= end.until!) {
        this.outcomes.set(end.note, "hit");
        this.hit++;
        this.message = "Held";
        this.feedback.set(lane, { grade: "Held" });
        this.holds.delete(lane);
      }
    }
    while (this.cursor < this.targets.length) {
      const next = this.targets[this.cursor];
      if (!next.done && next.time + windowSeconds * this.rate >= now) break;
      if (!next.done) {
        this.outcomes.set(next.note, "miss");
        this.feedback.set(next.lane, { grade: "Miss" });
        this.miss("Miss");
      }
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
      if (n.time > now + windowSeconds * this.rate) break;
      if (n.done || n.lane !== lane) continue;
      if (!best || Math.abs(now - n.time) < Math.abs(now - best.time)) best = n;
    }
    if (!best) {
      this.message = "Off beat";
      this.feedback.set(lane, { grade: "Off beat" });
      return;
    }
    best.done = true;
    const delta = Math.round(((now - best.time) * 1000) / this.rate);
    const grade = Math.abs(delta) <= 45 ? "On time" : delta < 0 ? "Early" : "Late";
    if (grade === "Early") this.early++;
    if (grade === "Late") this.late++;
    this.feedback.set(lane, { grade, ms: delta });
    const judgement = grade === "On time" ? grade : grade + " " + Math.abs(delta) + " ms";
    if (best.until !== undefined) {
      this.holds.set(lane, best);
      this.outcomes.set(best.note, "holding");
      this.message = "Hold · " + judgement;
    } else {
      this.hit++;
      this.outcomes.set(best.note, "hit");
      this.message = judgement;
    }
  }
  release(lane: Lane, now: number) {
    this.advance(now);
    this.pressed.delete(lane);
    const end = this.holds.get(lane);
    if (end === undefined) return;
    this.holds.delete(lane);
    if (now < end.until! - 0.09 * this.rate) {
      this.outcomes.set(end.note, "dropped");
      const ms = Math.round(((now - end.until!) * 1000) / this.rate);
      this.feedback.set(lane, { grade: "Dropped", ms });
      this.drops++;
      this.miss("Released early");
    } else {
      this.outcomes.set(end.note, "hit");
      this.hit++;
      this.message = "Held";
      this.feedback.set(lane, { grade: "Held" });
    }
  }
  // The constructor excludes every head outside the marked passage.
  // Close outstanding windows and credit holds carried through Loop End.
  finishPass() {
    this.advance(Infinity);
    return {
      hit: this.hit, missed: this.missed, early: this.early,
      late: this.late, drops: this.drops,
    };
  }
  clearKeys() {
    this.pressed.clear();
    for (const target of this.holds.values()) this.outcomes.delete(target.note);
    this.holds.clear();
  }
}
