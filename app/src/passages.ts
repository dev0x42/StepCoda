import {
  leadIn,
  signature,
  snapTime,
  tags,
  validPassage,
  type Bookmark,
  type Passage,
} from "./passage.ts";
import type { Chart, Timing } from "./song.ts";
import "./passages.css";

interface Host {
  grid: () => Timing;
  chart: () => (Chart & { seed?: number }) | undefined;
  duration: () => number;
  now: () => number;
  draw: () => void;
  seek: (time: number) => void;
  play: () => void;
  setLoop: (range?: Passage) => void;
  open: (mark: Bookmark) => boolean;
  changed?: () => void;
  reroll?: {
    button: HTMLButtonElement;
    feedback: HTMLElement;
    run: (range: Passage) => void;
  };
  swap?: () => void;
}
export function stamp(seconds: number) {
  const tenths = Math.round(seconds * 10);
  return (
    Math.floor(tenths / 600) +
    ":" +
    String(Math.floor(tenths / 10) % 60).padStart(2, "0") +
    "." +
    (tenths % 10)
  );
}

export function passageControls(
  container: HTMLElement,
  host: Host,
  initial: Bookmark[] = [],
) {
  const panel = document.createElement("div");
  panel.className = "passages";
  panel.innerHTML = `
    <div class="passage-row loop-actions">
      <button class="mark-start">Loop Start</button>
      <button class="mark-end">Loop End</button>
      <button class="loop" aria-pressed="false">Play loop</button>
      <button class="clear">Loop Clear</button>
    </div>
    <div class="passage-row comparison" hidden>
      <button class="a">A · Current</button><button class="b">B · New</button>
      <label><input type="checkbox" class="alternate"> Alternate each pass</label>
    </div>
    <p class="bounds"></p>
    <div class="passage-row">
      <button class="bookmark" aria-keyshortcuts="b">+ Bookmark · B</button>
      <button class="notes" aria-expanded="false"></button>
    </div>
    <p class="feedback" role="status"></p>
    <div class="marks" hidden></div>`;
  container.querySelector(".transport")!.after(panel);
  const get = (name: string) => panel.querySelector<HTMLElement>("." + name)!;
  const button = (name: string) => get(name) as HTMLButtonElement;
  const alternate = get("alternate") as HTMLInputElement;
  const marks = get("marks");
  const message = get("feedback");
  const saved = structuredClone(initial);
  let start: number | undefined,
    end: number | undefined,
    loop: Passage | undefined;
  let comparing = false,
    trying = false,
    locked = false,
    blocked = false;
  const range = () =>
    start !== undefined && end !== undefined ? { start, end } : undefined;
  const setLoop = (next?: Passage) => {
    loop = next;
    host.setLoop(next);
  };
  function update() {
    const selected = range();
    const hasRange = !!selected && validPassage(selected, host.duration());
    const unmarked = start === undefined && end === undefined;
    panel.classList.toggle("unmarked", unmarked);
    get("loop-actions").hidden = get("bounds").hidden = comparing && unmarked;
    button("loop").hidden = !hasRange;
    button("clear").hidden = unmarked;
    button("loop").textContent = loop ? "End repeat" : "Play loop";
    button("loop").setAttribute("aria-pressed", String(!!loop));
    button("clear").disabled = locked || comparing;
    button("mark-start").disabled = button("mark-end").disabled = comparing;
    if (host.reroll) {
      host.reroll.button.hidden = !hasRange || blocked || (comparing && !locked);
      host.reroll.button.title = hasRange
        ? "Replace steps from " + stamp(selected.start) + " to " + stamp(selected.end)
        : "";
      host.reroll.feedback.textContent = "";
    }
    // A whole-meter preview already has a version switch in the review bar.
    get("comparison").hidden = !comparing || !hasRange;
    alternate.disabled = !loop;
    button("a").setAttribute("aria-pressed", String(!trying));
    button("b").setAttribute("aria-pressed", String(trying));
    const point = (time?: number) => (time === undefined ? "—" : stamp(time));
    get("bounds").textContent =
      unmarked
        ? "Mark a start and end to repeat a passage."
        : point(start) +
          " – " +
          point(end) +
          (hasRange
            ? " · " +
              (end! - start!).toFixed(2) +
              " s · " +
              (start! - leadIn(selected!)).toFixed(1) +
              " s lead-in"
            : selected
              ? " · Mark an end after the start."
              : " · Mark the other boundary.");
    button("notes").textContent = "Bookmarks (" + saved.length + ")";
    button("notes").setAttribute("aria-expanded", String(!marks.hidden));
  }
  function stop() {
    if (loop) setLoop();
    update();
  }
  function boundary(first: boolean) {
    const time = snapTime(host.grid(), host.now(), host.duration());
    if (first) start = time;
    else end = time;
    message.textContent = "";
    stop();
    host.draw();
  }
  button("mark-start").onclick = () => boundary(true);
  button("mark-end").onclick = () => boundary(false);
  function clear() {
    start = end = undefined;
    message.textContent = "";
    stop();
    host.draw();
  }
  button("clear").onclick = clear;
  button("loop").onclick = () => {
    if (loop) return stop();
    setLoop(range());
    update();
    host.play();
  };
  function reroll() {
    const selected = range();
    if (!host.reroll || host.reroll.button.hidden || !selected) return;
    message.textContent = "";
    try {
      host.reroll.run(selected);
      if (!loop) {
        const position = host.now();
        setLoop(selected);
        if (position >= leadIn(selected) && position < selected.end)
          host.seek(position);
      }
      update();
    } catch (e) {
      host.reroll.feedback.textContent = (e as Error).message;
    }
  }
  if (host.reroll) host.reroll.button.onclick = reroll;
  button("a").onclick = () => {
    if (trying) host.swap?.();
  };
  button("b").onclick = () => {
    if (!trying) host.swap?.();
  };

  function reopen(mark: Bookmark) {
    if (!host.open(mark)) {
      message.textContent =
        "Finish the comparison or restore this meter to open its bookmark.";
      return;
    }
    const chart = host.chart()!;
    const changed =
      mark.seed !== (chart.seed ?? 0) ||
      signature(chart, host.grid()) !== mark.signature;
    stop();
    start = mark.range?.start;
    end = mark.range?.end;
    if (mark.range && !changed) setLoop(mark.range);
    if (changed) {
      start = end = undefined;
    }
    // A user can bookmark immediately after setting the end mark. Reopen
    // that loop at its lead-in instead of seeking past the exclusive end.
    const outside = loop && (mark.time < leadIn(loop) || mark.time >= loop.end);
    host.seek(outside ? leadIn(loop!) : mark.time);
    message.textContent = changed
      ? "This chart or its timing has changed. Showing the saved time on the current version."
      : loop
        ? "Loop restored."
        : "Bookmark restored.";
    update();
  }
  function renderMarks() {
    marks.replaceChildren();
    const help = document.createElement("p");
    help.textContent = host.reroll
      ? "Save the project to keep bookmarks."
      : "Preview bookmarks last until you switch songs or reload.";
    marks.append(help);
    for (const mark of saved) {
      const row = document.createElement("div");
      row.className = "mark-entry";
      const open = document.createElement("button");
      open.textContent =
        stamp(mark.time) +
        (mark.scale === "modern" ? " · Modern " : " · Meter ") +
        mark.meter +
        " · V" +
        (mark.seed + 1) +
        (mark.range ? " · Loop" : "");
      open.onclick = () => reopen(mark);
      const tag = document.createElement("select");
      tag.setAttribute("aria-label", "Bookmark tag");
      tag.append(...tags.map((t) => new Option(t, t)));
      tag.value = mark.tag;
      tag.onchange = () => {
        mark.tag = tag.value as Bookmark["tag"];
        host.changed?.();
      };
      const note = document.createElement("input");
      note.setAttribute("aria-label", "Bookmark note");
      note.placeholder = "Optional note";
      note.maxLength = 500;
      note.value = mark.note;
      note.oninput = () => {
        mark.note = note.value;
        host.changed?.();
      };
      const remove = document.createElement("button");
      remove.textContent = "Remove";
      remove.onclick = () => {
        saved.splice(saved.indexOf(mark), 1);
        host.changed?.();
        renderMarks();
        button("notes").focus();
      };
      row.append(open, tag, note, remove);
      marks.append(row);
    }
    update();
  }
  function bookmark() {
    const chart = host.chart();
    if (!chart) return;
    const time = host.now(),
      selected = range();
    host.changed?.();
    saved.unshift({
      time,
      ...(chart.scale ? { scale: chart.scale } : {}),
      meter: chart.meter,
      seed: chart.seed ?? 0,
      signature: signature(chart, host.grid()),
      tag: "Review",
      note: "",
      ...(selected && validPassage(selected, host.duration())
        ? { range: selected }
        : {}),
    });
    marks.hidden = false;
    message.textContent = "Bookmarked " + stamp(time) + ".";
    renderMarks();
  }
  button("bookmark").onclick = bookmark;
  button("notes").onclick = () => {
    marks.hidden = !marks.hidden;
    renderMarks();
  };
  const events = new AbortController();
  window.addEventListener(
    "keydown",
    (e) => {
      if (
        e.key.toLowerCase() !== "b" ||
        e.repeat ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        panel.inert ||
        panel.closest("[hidden]") ||
        document.querySelector("dialog[open]")
      )
        return;
      if (
        e.target instanceof Element &&
        e.target.closest(
          "textarea,select,input:not([type=range]):not([type=checkbox]),[contenteditable]",
        )
      )
        return;
      e.preventDefault();
      bookmark();
    },
    { signal: events.signal },
  );
  update();
  return {
    panel,
    get range() {
      const p = range();
      return p && validPassage(p, host.duration()) ? p : undefined;
    },
    playRange(next: Passage) {
      if (comparing || !validPassage(next, host.duration())) return;
      ({ start, end } = next);
      message.textContent = "";
      setLoop(next);
      update();
      host.play();
    },
    clear,
    repeat(next?: Passage) {
      setLoop(next);
      update();
    },
    get loop() {
      return loop;
    },
    get marks() {
      return { start, end };
    },
    snapshot: () => (saved.length ? { bookmarks: structuredClone(saved) } : {}),
    reset() {
      clear();
      marks.hidden = true;
      saved.length = 0;
      renderMarks();
    },
    show(
      visible: boolean,
      { compare = false, isNew = false, section = false, pending = false } = {},
    ) {
      panel.hidden = !visible;
      comparing = compare;
      trying = isNew;
      locked = section;
      blocked = pending;
      if (!compare) alternate.checked = false;
      if (!visible) stop();
      if (visible && range() && !validPassage(range()!, host.duration())) {
        clear();
        message.textContent =
          "Range cleared because it no longer fits the song.";
      }
      update();
    },
    onSeek(time: number) {
      if (loop && (time < leadIn(loop) || time >= loop.end)) stop();
    },
    onPass() {
      if (comparing && alternate.checked) host.swap?.();
    },
    dispose() {
      if (host.reroll) host.reroll.button.onclick = null;
      events.abort();
      panel.remove();
    },
  };
}
