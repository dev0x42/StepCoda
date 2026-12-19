import type { Lane } from "./song.ts";

export const directions = ["Left", "Down", "Up", "Right"] as const;
export const arrows = ["ArrowLeft", "ArrowDown", "ArrowUp", "ArrowRight"];
export const dpad = ["Button 14", "Button 13", "Button 12", "Button 15"];

// Let a player swap two directions without making a panel unreachable.
export function bind(mapping: string[], lane: Lane, input: string) {
  const next = [...mapping];
  const other = mapping.indexOf(input);
  if (other >= 0) next[other] = mapping[lane];
  next[lane] = input;
  return next;
}

export function validMapping(value: unknown): value is string[] {
  return Array.isArray(value) && value.length === 4 &&
    value.every(v => typeof v === "string" && v.length > 0 && v.length <= 48) &&
    new Set(value).size === 4;
}

// Distinct button edges support opposite panels at the same time.
// Separate press/release thresholds avoid chatter around the axis midpoint.
export function contacts(pad: Pick<Gamepad, "buttons" | "axes">, previous: Set<string>) {
  const down = new Set<string>();
  pad.buttons.forEach((b, i) => {
    if (b.pressed || b.value >= 0.5) down.add("Button " + i);
  });
  pad.axes.forEach((value, i) => {
    const code = "Axis " + i + (value < 0 ? " −" : " +");
    if (Math.abs(value) >= (previous.has(code) ? 0.35 : 0.65)) down.add(code);
  });
  return down;
}

export function offsetMs(value: number) {
  return Number.isFinite(value) ? Math.max(-200, Math.min(200, Math.round(value))) : 0;
}

// The first two clicks give the player the tempo. Sample a single edge
// per click so a jump or a bouncing switch cannot bias the median.
export const intervalMs = 600;
export const warmup = 2;
export const pulses = 8;

export class Calibration {
  private taps = new Map<number, number>();
  get count() { return this.taps.size; }

  tap(elapsedMs: number) {
    const pulse = Math.round(elapsedMs / intervalMs);
    const delta = elapsedMs - pulse * intervalMs;
    if (pulse >= warmup && pulse < warmup + pulses &&
        Math.abs(delta) <= 250 && !this.taps.has(pulse))
      this.taps.set(pulse, delta);
  }

  suggestion() {
    const values = [...this.taps.values()].sort((a, b) => a - b);
    if (values.length < 5) return;
    const mid = Math.floor(values.length / 2);
    const median = (values[mid] + values[Math.floor((values.length - 1) / 2)]) / 2;
    // Require a majority of the eight beats within 60 ms of the median.
    if (Math.abs(median) > 200 || values.filter(v => Math.abs(v - median) <= 60).length < 5)
      return;
    return Math.round(median);
  }
}
