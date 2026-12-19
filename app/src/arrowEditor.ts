import {
  changeNotes,
  division,
  divisions,
  EditHistory,
  lanes,
  layout,
  sameCell,
  snap,
  type Cell,
  type GridStep,
} from "./edit.ts";
import type { BeatRange } from "./locks.ts";
import { drawGrid } from "./editGrid.ts";
import { describeChart } from "./project.ts";
import type { GeneratedChart } from "./generate.ts";
import type { Step } from "./patterns.ts";
import { timeAtBeat, type Lane, type Timing } from "./song.ts";

interface Host {
  current: () => GeneratedChart;
  position: () => number;
  grid: () => Timing;
  duration: number;
  seek: (seconds: number, keepCursor?: boolean) => void;
  locks: () => BeatRange[];
  changes: () => ReadonlySet<Step> | undefined;
  showFeet: () => boolean;
  marks: () => { start?: number; end?: number };
  onSnap?: () => void;
  validate?: (notes: Step[]) => void;
  minimumHold?: () => number;
  update: (chart: GeneratedChart) => void;
}

export function arrowEditor(canvas: HTMLCanvasElement, host: Host) {
  const get = (id: string) => document.getElementById(id)!;
  const button = (id: string) => get(id) as HTMLButtonElement;
  const main = canvas;
  const player = canvas.closest<HTMLElement>(".player")!;
  const message = get("edit-message");
  const readout = get("edit-readout");
  const snapControl = get("snap-step") as HTMLSelectElement;
  let step: GridStep = 0.25;
  let chosenStep = false;
  snapControl.value = String(step);
  const palette = get("palette");
  const histories = new WeakMap<GeneratedChart, EditHistory>();
  let editing = false;
  let chart: GeneratedChart;
  let history: EditHistory;
  let cursor: Cell = { beat: 0, lane: 0 };
  let selected: Step | undefined;
  let drag:
    | {
        id: number;
        pan?: {
          y: number;
          seconds: number;
        };
        source?: Step;
        paletteLane?: Lane;
        target?: Cell;
        resizeY?: number;
        release?: number;
      }
    | undefined;
  const events = new AbortController();
  const on = (target: EventTarget, name: string, fn: EventListener) =>
    target.addEventListener(name, fn, { signal: events.signal });
  const geometry = () =>
    layout(
      canvas.clientWidth,
      canvas.clientHeight,
      host.grid(),
      host.position(),
      host.duration,
      step,
    );
  const at = (cell: Cell) => chart.notes.find((n) => sameCell(cell, n));
  function reset() {
    drag = undefined;
    canvas.classList.remove("dragging", "resizing", "pan-area");
    const { now, end } = geometry();
    moveCursorTo(now, end);
  }
  function moveCursorTo(now: number, end: number) {
    selected = undefined;
    cursor = {
      lane: cursor.lane,
      beat: Math.max(
        0,
        Math.min(Math.floor(end / step) * step, snap(now, step)),
      ),
    };
    message.textContent = "";
  }
  function loadChart() {
    chart = host.current();
    history = histories.get(chart) ?? new EditHistory();
    // Open a fine chart at a scale where all its heads and tails are selectable.
    if (!chosenStep) {
      step = chart.notes.some(
        (n) =>
          !Number.isInteger(n.beat * 4) ||
          !Number.isInteger((n.endBeat ?? n.beat) * 4),
      )
        ? 0.125
        : 0.25;
      snapControl.value = String(step);
    }
  }
  function paint() {
    if (!editing) return;
    if (chart !== host.current()) {
      loadChart();
      reset();
    }
    const mark = drag?.target ?? cursor;
    const release =
      drag?.release ??
      (selected?.endBeat === undefined
        ? undefined
        : mark.beat + selected.endBeat - selected.beat);
    const div = division(mark.beat);
    readout.textContent =
      lanes[mark.lane] +
      " · Beat " +
      mark.beat +
      (release !== undefined && release > mark.beat ? " → " + release : "") +
      " · " +
      div.label;
    const contact = host.showFeet() && !drag ? at(mark) : undefined;
    if (contact) readout.textContent += " · " + (["Left foot", "Right foot"][contact.foot] ?? "Hand");
    readout.style.color = div.color;
    button("remove-note").disabled = !selected;
    button("undo-note").disabled = !history.canUndo;
    button("redo-note").disabled = !history.canRedo;
    drawGrid(
      canvas,
      geometry(),
      chart.notes,
      cursor,
      selected,
      drag?.target,
      drag?.release,
      host.marks(),
      host.locks(),
      host.showFeet(),
      chart.version === "import",
      host.changes(),
    );
  }
  function present(active: boolean) {
    editing = active;
    get("snap-control").hidden =
      get("edit-tools").hidden =
      get("edit-key").hidden =
        !active;
    player.classList.toggle("editing", active);
    canvas.tabIndex = active ? 0 : -1;
    if (canvas === main) canvas.setAttribute(
      "aria-label",
      active
        ? "Arrow grid. Enter adds or selects. Arrow keys move."
        : "Scrolling arrows for the generated chart",
    );
    if (active) {
      loadChart();
      canvas.setAttribute("aria-describedby", "edit-readout edit-help");
    } else canvas.removeAttribute("aria-describedby");
    reset();
  }
  function replace(next: GeneratedChart) {
    chart = next;
    histories.set(chart, history);
    host.update(chart);
  }
  function apply(source?: Step, to?: Cell, release?: number) {
    if (
      source &&
      to &&
      sameCell(source, to) &&
      (release === undefined || release === (source.endBeat ?? source.beat))
    )
      return paint();
    try {
      if (to && release !== undefined && release > to.beat) {
        const minimum = host.minimumHold?.() ?? 0;
        if (release - to.beat < minimum)
          release =
            release - to.beat >= minimum - 0.125 ? to.beat + minimum : to.beat;
      }
      const { notes, warning } = changeNotes(
        chart.notes,
        host.grid(),
        host.duration,
        source,
        to,
        release,
      );
      host.validate?.(notes);
      const next = describeChart(
        { ...chart, notes, edited: true },
        host.grid(),
      );
      history.record(chart);
      if (to) cursor = to;
      selected = to ? notes.find((n) => sameCell(n, to)) : undefined;
      message.textContent = warning;
      replace(next);
    } catch (error) {
      message.textContent = (error as Error).message;
      paint();
    }
  }
  function travel(redo: boolean) {
    let next;
    try {
      next = history.travel(chart, redo, host.validate);
    } catch (error) {
      message.textContent = (error as Error).message;
      return;
    }
    if (next) {
      selected = undefined;
      message.textContent = "";
      replace(next);
      canvas.focus({ preventScroll: true });
    }
  }
  function point(e: PointerEvent) {
    const bounds = canvas.getBoundingClientRect();
    const x = e.clientX - bounds.left,
      y = e.clientY - bounds.top;
    const g = geometry();
    return {
      g,
      x,
      y,
      margin: x < g.left || x >= g.left + 4 * g.laneWidth,
      cell: g.cell(x, y),
      handle: selected && g.handle(selected).hit(x, y),
    };
  }
  function nearestHead(g: ReturnType<typeof layout>, x: number, y: number) {
    const point = g.cell(x, y, 0.125);
    if (!point) return;
    let distance = g.row * 0.0625 / g.step;
    let head: Step | undefined;
    for (const note of chart.notes) {
      if (point.lane !== note.lane) continue;
      const d = Math.abs(g.y(note.beat) - y);
      if (d <= distance) {
        distance = d;
        head = note;
      }
    }
    return head;
  }
  function start(e: PointerEvent, paletteLane?: Lane) {
    if (!editing || drag || e.button !== 0 || !e.isPrimary) return;
    const { g, x, y, cell, handle, margin } = point(e);
    if (paletteLane === undefined && !cell && !handle && !margin) return;
    e.preventDefault();
    canvas.focus({ preventScroll: true });
    message.textContent = "";
    if (paletteLane === undefined && margin) {
      // Lock the gesture on pointer-down, even if it later crosses a lane.
      drag = {
        id: e.pointerId,
        pan: {
          y: e.clientY,
          seconds: host.position(),
        },
      };
      canvas.classList.remove("resizing");
    } else if (handle && selected) {
      drag = {
        id: e.pointerId,
        source: selected,
        resizeY: y,
        release: selected.endBeat ?? selected.beat,
      };
    } else {
      // Imported triplets and fine rows can fall between editor snap lines.
      const head = nearestHead(g, x, y);
      const body =
        cell &&
        chart.notes.find(
          (n) =>
            n.lane === cell.lane &&
            n.endBeat !== undefined &&
            n.beat < cell.beat &&
            n.endBeat >= cell.beat &&
            Math.abs(x - g.x(n.lane)) <= 10,
        );
      selected = head || body || (cell ? at(cell) : undefined);
      cursor = selected ?? cell ?? cursor;
      if (body && selected === body) {
        drag = {
          id: e.pointerId,
          source: body,
          resizeY: y,
          release: body.endBeat,
        };
      } else {
        drag = {
          id: e.pointerId,
          source: selected,
          paletteLane,
          target: selected ?? cell,
        };
      }
      canvas.classList.remove("resizing");
    }
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add(drag.resizeY === undefined ? "dragging" : "resizing");
    paint();
  }
  function updateDrag(e: PointerEvent) {
    if (!drag) return;
    if (drag.pan) {
      // Work from the last visible position. A drag past either boundary
      // shouldn't have to travel back through the overshoot to move again.
      const dy = drag.pan.y - e.clientY;
      if (!dy) return;
      drag.pan.y = e.clientY;
      const { now, end, span, height } = geometry();
      const next = Math.min(end, Math.max(0, now) + dy * span / height);
      const seconds = next < 0 ? 0 : Math.max(0, timeAtBeat(host.grid(), next));
      if (Math.abs(seconds - host.position()) > 1e-6) {
        moveCursorTo(next, end);
        host.seek(seconds, true);
      }
      return;
    }
    const { cell, y, g, x } = point(e);
    if (drag.resizeY !== undefined && drag.source) {
      const n = drag.source;
      // A click on the handle selects it without moving the release.
      drag.release =
        Math.abs(y - drag.resizeY) < 3
          ? (n.endBeat ?? n.beat)
          : cell
            ? Math.max(n.beat, cell.beat)
            : undefined;
    } else {
      drag.target = drag.source && nearestHead(g, x, y) === drag.source
        ? drag.source : cell;
    }
  }
  function cancelDrag(restorePosition = false) {
    const pan = drag?.pan;
    drag = undefined;
    canvas.classList.remove("dragging", "resizing");
    // Only Escape rewinds a pan. Browser interruptions keep the last seek.
    if (pan && restorePosition) return host.seek(pan.seconds);
    paint();
  }
  player.addEventListener("pointerdown", (e) => { if (e.target === canvas) start(e); }, {
    signal: events.signal,
  });
  player.addEventListener(
    "pointermove",
    (e) => {
      if (!editing || e.target !== canvas) return;
      if (!drag) {
        const { handle, margin } = point(e);
        canvas.classList.toggle("resizing", !!handle);
        canvas.classList.toggle("pan-area", margin);
        return;
      }
      if (drag.id !== e.pointerId) return;
      updateDrag(e);
      if (!drag.pan) paint();
    },
    { signal: events.signal },
  );
  player.addEventListener(
    "pointerup",
    (e) => {
      if (drag?.id !== e.pointerId) return;
      updateDrag(e);
      const { source, paletteLane, resizeY, release } = drag;
      let to =
        resizeY === undefined
          ? drag.target
          : release === undefined
            ? undefined
            : source;
      if (!to && paletteLane !== undefined) {
        const b = palette.children[paletteLane];
        if (document.elementFromPoint(e.clientX, e.clientY) === b)
          to = { lane: paletteLane, beat: cursor.beat };
      }
      drag = undefined;
      canvas.classList.remove("dragging", "resizing");
      if (!to) return paint();
      apply(source, to, release);
    },
    { signal: events.signal },
  );
  for (const name of ["pointercancel", "lostpointercapture"] as const)
    player.addEventListener(name, (event) => {
      if (drag?.id === event.pointerId && event.target === canvas) cancelDrag();
    }, { signal: events.signal });
  on(window, "blur", () => {
    if (drag) cancelDrag();
  });
  get("edit-key").replaceChildren(
    ...divisions.map(({ label, color }) => {
      const item = document.createElement("span");
      item.style.setProperty("--note", color);
      item.textContent = label;
      return item;
    }),
  );
  palette.replaceChildren(
    ...lanes.map((label, lane) => {
      const b = document.createElement("button");
      b.textContent = ["←", "↓", "↑", "→"][lane];
      b.title = "Drag onto grid or add " + label.toLowerCase() + " at cursor";
      b.setAttribute("aria-label", b.title);
      b.addEventListener("pointerdown", (e) => start(e, lane as Lane), {
        signal: events.signal,
      });
      on(b, "click", (e) => {
        if ((e as MouseEvent).detail !== 0) return;
        canvas.focus({ preventScroll: true });
        apply(undefined, { beat: cursor.beat, lane: lane as Lane });
      });
      return b;
    }),
  );
  function scroll(beats: number) {
    const { now, end } = geometry();
    host.seek(
      timeAtBeat(
        host.grid(),
        Math.max(0, Math.min(end, snap(Math.max(0, now) + beats, step))),
      ),
    );
  }
  main.addEventListener(
    "wheel",
    (e) => {
      if (!editing || drag || !e.deltaY) return;
      e.preventDefault();
      scroll(Math.sign(e.deltaY) * step);
    },
    { passive: false, signal: events.signal },
  );
  function stepBeat(direction: number) {
    scroll(direction);
    // The beat buttons can still be visible when the playhead is above the viewport.
    if (canvas.getBoundingClientRect().top < 0)
      canvas.scrollIntoView({ block: "nearest" });
  }
  on(button("prev-beat"), "click", () => stepBeat(-1));
  on(button("next-beat"), "click", () => stepBeat(1));
  on(button("remove-note"), "click", () => {
    if (selected) apply(selected);
    canvas.focus({ preventScroll: true });
  });
  on(button("undo-note"), "click", () => travel(false));
  on(button("redo-note"), "click", () => travel(true));
  function reveal(beat: number) {
    const g = geometry();
    if (beat <= g.top + step * 0.45 || beat >= g.top + g.span - step * 0.45)
      host.seek(timeAtBeat(host.grid(), beat), true);
  }
  on(snapControl, "change", () => {
    chosenStep = true;
    step = snapControl.value === "0.125" ? 0.125 : 0.25;
    host.onSnap?.();
    if (!editing) return;
    if (drag) cancelDrag();
    if (!selected) reset();
    reveal(cursor.beat);
    paint();
    canvas.scrollIntoView({ block: "nearest" });
    canvas.focus({ preventScroll: true });
  });
  function move(key: string, resize: boolean) {
    if (resize && selected && (key === "ArrowUp" || key === "ArrowDown")) {
      const minimum = host.minimumHold?.() ?? 0;
      const length = (selected.endBeat ?? selected.beat) - selected.beat;
      const next =
        key === "ArrowUp"
          ? length <= minimum
            ? 0
            : length - step
          : Math.max(length + step, minimum);
      const release = selected.beat + Math.max(0, next);
      apply(selected, selected, release);
      if (selected) reveal(selected.endBeat ?? selected.beat);
      return;
    }
    const { beat, lane } = cursor;
    const dest = {
      beat: beat + (key === "ArrowUp" ? -step : key === "ArrowDown" ? step : 0),
      lane: (lane +
        (key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : 0)) as Lane,
    };
    const g = geometry();
    if (dest.beat < 0 || dest.beat > g.end || dest.lane < 0 || dest.lane > 3)
      return;
    if (selected) apply(selected, dest);
    else {
      cursor = dest;
      paint();
    }
    reveal(cursor.beat);
  }
  window.addEventListener(
    "keydown",
    (e) => {
      if (!editing) return;
      if (e.key === "Escape" && drag) {
        e.preventDefault();
        cancelDrag(true);
        return;
      }
      if (e.target !== canvas && !get("edit-tools").contains(e.target as Node))
        return;
      if (drag) return;
      if (e.metaKey || e.ctrlKey) {
        if (e.key.toLowerCase() === "z" || e.key.toLowerCase() === "y") {
          e.preventDefault();
          travel(e.shiftKey || e.key.toLowerCase() === "y");
        }
        return;
      }
      if (e.target !== canvas || e.altKey) return;
      message.textContent = "";
      if (e.key.startsWith("Arrow")) move(e.key, e.shiftKey);
      else if (e.key === "Enter" || e.key === " ") {
        if (at(cursor)) {
          selected = at(cursor);
          paint();
        } else apply(undefined, cursor);
      } else if (e.key === "Escape") {
        selected = undefined;
        paint();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (selected) apply(selected);
      } else return;
      e.preventDefault();
    },
    { signal: events.signal },
  );
  return {
    get step() {
      return step;
    },
    commit(original: GeneratedChart, next: GeneratedChart) {
      history = histories.get(original) ?? new EditHistory();
      history.record(original);
      reset();
      replace(next);
    },
    get editing() {
      return editing;
    },
    paint,
    seek() {
      if (editing) reset();
    },
    setActive(active: boolean, target = main) {
      if (canvas !== target) {
        canvas.classList.remove("resizing", "dragging", "pan-area");
        canvas.removeAttribute("aria-describedby");
        if (canvas === main) canvas.tabIndex = -1;
        canvas = target;
        present(active);
      } else if (active !== editing) present(active);
    },
    dispose() {
      events.abort();
      if (editing) present(false);
    },
  };
}
