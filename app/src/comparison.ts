import type { Chart, Note, Timing } from "./song.ts";
import type { GeneratedChart } from "./generate.ts";
import type { BeatRange } from "./locks.ts";
import type { Step } from "./patterns.ts";
import { gridLeft, layout, type GridStep } from "./edit.ts";
import { drawGrid } from "./editGrid.ts";
import { drawChart } from "./watch.ts";

// Compare playable notes, ignoring inferred feet and ordering within jumps.
// A changed release time marks the hold on both sides.
export function changedNotes<T extends Note>(left: {notes: T[]}, right: Chart) {
  const key = (n: Note) => [n.beat, n.lane, n.endBeat].join("/");
  const keys = new Set(right.notes.map(key));
  return new Set(left.notes.filter(n => !keys.has(key(n))));
}

interface Version {
  start: GeneratedChart;
  chart: GeneratedChart;
  changes: Set<Step>;
}

export function comparisonView(
  panel: HTMLElement, tools: HTMLElement, key: HTMLElement,
  activate: (pointer: boolean) => boolean, signal: AbortSignal,
) {
  const canvases = panel.querySelectorAll("canvas");
  const labels = panel.querySelectorAll("strong");
  let versions: Version[] = [];
  let side = 1;
  let hint = "";
  const dirty = () => versions.some(version => version.chart !== version.start);

  function refresh() {
    versions.forEach((version, i) => {
      version.changes = changedNotes(version.chart, versions[1 - i].chart);
      canvases[i].setAttribute("aria-label",
        labels[i].textContent + ", " + version.changes.size + " differing arrows");
    });
    key.textContent = hint + (dirty() ? " Choose a side to keep its edits. Reroll clears both drafts." : "");
  }
  function choose(canvas: HTMLCanvasElement, pointer: boolean) {
    side = canvas === canvases[0] ? 0 : 1;
    return activate(pointer);
  }
  for (const canvas of canvases) {
    canvas.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0) return;
      const wasPlaying = choose(canvas, true);
      const bounds = canvas.getBoundingClientRect();
      const x = event.clientX - bounds.left;
      if (wasPlaying && x >= gridLeft(bounds.width) && x < bounds.width - gridLeft(bounds.width)) {
        // A click to pause on a moving lane must never plant a tap.
        event.preventDefault();
        event.stopPropagation();
      }
    }, { signal });
    canvas.addEventListener("focus", () => {
      if (canvas !== canvases[side]) choose(canvas, false);
    }, { signal });
  }

  return {
    get open() { return !!versions.length; },
    get dirty() { return dirty(); },
    get canvas() { return versions.length ? canvases[side] : undefined; },
    get current() { return versions[side]?.chart; },
    get changes() { return versions[side]?.changes; },
    edited(index: number) {
      const version = versions[index];
      return version && version.chart !== version.start ? version.chart : undefined;
    },
    update(chart: GeneratedChart) {
      versions[side].chart = chart;
      refresh();
    },
    show(previous: GeneratedChart, current: GeneratedChart, reroll: boolean,
      locked: boolean, conflict: boolean) {
      // Unique chart identities isolate note undo and redo on both sides.
      side = 1;
      versions = [previous, current].map(source => {
        const start = { ...source };
        return { start, chart: start, changes: new Set<Step>() };
      });
      labels[0].textContent = "Previous · " + previous.meter;
      labels[1].textContent = (reroll ? "New" : "Current") + " · " + current.meter;
      hint = "Edit either grid. Drag the sides or center to scroll. Rings mark differences." +
        (conflict ? " Unlock the changed range before restoring it."
          : locked ? " Orange marks locked beats." : "");
      refresh();
      panel.hidden = tools.hidden = false;
    },
    close() {
      versions = [];
      panel.hidden = tools.hidden = true;
    },
    draw(grid: Timing, now: number, marks: { start?: number; end?: number }, locks: BeatRange[]) {
      versions.forEach(({ chart, changes }, i) => {
        canvases[i].tabIndex = -1;
        drawChart(canvases[i], chart, grid, now, undefined, marks, undefined,
          undefined, locks, changes);
      });
    },
    drawOther(grid: Timing, now: number, duration: number, step: GridStep,
      marks: { start?: number; end?: number }, locks: BeatRange[], feet: boolean) {
      const index = 1 - side;
      const canvas = canvases[index];
      for (const [i, item] of canvases.entries()) {
        item.tabIndex = 0;
        labels[i].classList.toggle("active-grid", i === side);
      }
      const { chart, changes } = versions[index];
      drawGrid(canvas, layout(canvas.clientWidth, canvas.clientHeight, grid, now, duration, step),
        chart.notes, undefined, undefined, undefined, undefined, marks, locks, feet,
        chart.version === "import", changes);
    },
  };
}
