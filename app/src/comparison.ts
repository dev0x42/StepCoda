import type { Chart, Note, Timing } from "./song.ts";
import type { BeatRange } from "./locks.ts";
import { drawChart } from "./watch.ts";

// Compare playable notes, ignoring inferred feet and ordering within jumps.
// A changed release time marks the hold on both sides.
export function changedNotes(left: Chart, right: Chart) {
  const key = (n: Note) => [n.beat, n.lane, n.endBeat].join("/");
  const keys = new Set(right.notes.map(key));
  return new Set(left.notes.filter(n => !keys.has(key(n))));
}

export function comparisonView(
  panel: HTMLElement, tools: HTMLElement, key: HTMLElement,
) {
  const canvases = panel.querySelectorAll("canvas");
  const labels = panel.querySelectorAll("strong");
  let versions: { chart: Chart; changes: Set<Note> }[] = [];
  return {
    get open() { return !!versions.length; },
    show(previous: Chart, current: Chart, mode: "loop" | "proposal" | "history",
      locked: boolean, conflict: boolean) {
      versions = [
        { chart: previous, changes: changedNotes(previous, current) },
        { chart: current, changes: changedNotes(current, previous) },
      ];
      const names = mode === "loop" ? ["Previous", "New"]
        : mode === "proposal" ? ["Current", "Proposed"] : ["Previous", "Current"];
      versions.forEach(({ chart, changes }, i) => {
        labels[i].textContent = names[i] + " · " + chart.meter;
        canvases[i].setAttribute("aria-label",
          names[i] + " meter " + chart.meter + ", " + changes.size + " differing arrows");
      });
      key.textContent = (mode === "loop" ? "Rings show what changed on each side." : "Rings mark changed arrows and holds.") +
        (conflict ? " Unlock the changed range before restoring it."
          : locked ? " Orange marks locked beats." : "");
      panel.hidden = tools.hidden = false;
    },
    close() {
      versions = [];
      panel.hidden = tools.hidden = true;
    },
    draw(grid: Timing, now: number, marks: { start?: number; end?: number }, locks: BeatRange[]) {
      versions.forEach(({ chart, changes }, i) => {
        drawChart(canvases[i], chart, grid, now, undefined, marks, undefined,
          undefined, locks, changes);
      });
    },
  };
}
