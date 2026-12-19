import { copyRange, previewPaste } from "./clipboard.ts";
import { lanes, snap } from "./edit.ts";
import { overlaps, validRange, type BeatRange } from "./locks.ts";
import { timeAtBeat, type Timing } from "./song.ts";
import { beatAtTime } from "./timing.ts";
import type { GeneratedChart } from "./generate.ts";
import type { Passage } from "./passage.ts";

interface Host {
  grid: () => Timing;
  duration: number;
  chart: () => GeneratedChart;
  locks: () => BeatRange[];
  change: (locks: BeatRange[]) => void;
  loop: () => Passage | undefined;
  section: () => BeatRange;
  seek: (seconds: number) => void;
  now: () => number;
  paste: (notes: GeneratedChart["notes"]) => void;
}

const label = (n: number) => String(Number(n.toFixed(4)));

export function rangeView(after: HTMLElement, host: Host) {
  const panel = document.createElement("details");
  panel.id = "ranges";
  panel.className = "controls";
  panel.innerHTML = `
    <summary><span></span><small>Lock, copy or paste steps on this meter</small></summary>
    <p>A lock protects these steps during rerolls. <b>Use section</b> fills in the beats from Song sections.</p>
    <div class="row">
      <label>From beat <input type="number" min="0" step="any"></label>
      <label>To beat <input type="number" min="0" step="any"></label>
      <button class="use-section">Use section</button>
      <button class="use-loop">Use loop</button>
    </div>
    <div class="row">
      <button class="lock-range">Lock range</button>
      <button class="copy-range">Copy range</button>
      <span>Includes the first beat and stops before the last.</span>
    </div>
    <div class="locks"></div>
    <div class="clipboard" hidden>
      <p></p>
      <div class="row">
        <label>Paste at beat <input type="number" min="0" step="0.125"></label>
        <button class="paste-here">Use playhead</button>
        <select aria-label="Paste mode">
          <option value="merge">Merge into free panels</option>
          <option value="replace">Replace range</option>
        </select>
      </div>
      <div class="row">
        <button class="preview-paste">Preview paste</button>
        <button class="apply-paste" hidden>Apply paste</button>
        <button class="cancel-paste">Clear copy</button>
      </div>
    </div>
    <p role="status"></p>`;
  after.after(panel);
  const [from, to, destination] = panel.querySelectorAll("input");
  const summary = panel.querySelector("summary span")!;
  const message = panel.querySelector<HTMLElement>("[role=status]")!;
  const list = panel.querySelector<HTMLElement>(".locks")!;
  const button = (name: string) => panel.querySelector<HTMLButtonElement>("." + name)!;
  const end = () => beatAtTime(host.grid(), host.duration);
  const range = () => {
    const result = { start: from.valueAsNumber, end: to.valueAsNumber };
    if (!validRange(result, end())) throw new Error("Choose increasing beats inside the song.");
    return result;
  };
  const clipboard = panel.querySelector<HTMLElement>(".clipboard")!;
  const mode = panel.querySelector("select")!;
  const apply = button("apply-paste");
  let copy: ReturnType<typeof copyRange> | undefined;
  let preview: ReturnType<typeof previewPaste> | undefined;
  function invalidate() {
    preview = undefined;
    apply.hidden = true;
    message.textContent = "";
  }
  function fill(r: BeatRange) {
    invalidate();
    from.valueAsNumber = r.start;
    to.valueAsNumber = r.end;
    message.textContent = "";
  }
  function run(action: () => void) {
    invalidate();
    try {
      action();
    } catch (error) {
      message.textContent = (error as Error).message;
    }
  }
  button("use-section").onclick = () => fill(host.section());
  button("use-loop").onclick = () => run(() => {
    const loop = host.loop();
    if (!loop) throw new Error("Set Loop Start and Loop End first.");
    const beat = (s: number) => Math.max(0, Number(beatAtTime(host.grid(), s).toFixed(8)));
    fill({ start: beat(loop.start), end: beat(loop.end) });
  });
  button("lock-range").onclick = () => run(() => {
    const r = range();
    const locks = host.locks();
    if (locks.some((other) => overlaps(r, other)))
      throw new Error("This overlaps a lock. Unlock it first or choose another range.");
    if (locks.length >= 1000) throw new Error("Unlock a range first.");
    host.change([...locks, r].sort((a, b) => a.start - b.start));
    message.textContent = "Range locked. Reroll this meter to change the rest.";
  });
  function here() {
    invalidate();
    destination.valueAsNumber = Math.max(0, snap(beatAtTime(host.grid(), host.now()), 0.125));
  }
  destination.oninput = mode.onchange = from.oninput = to.oninput = invalidate;
  button("paste-here").onclick = here;
  button("copy-range").onclick = () => run(() => {
    copy = copyRange(host.chart().notes, range());
    clipboard.hidden = false;
    mode.value = "merge";
    clipboard.querySelector("p")!.textContent =
      "Copied " + copy.notes.length + " arrows from meter " + host.chart().meter +
      " · Beats " + label(copy.range.start) + "–" + label(copy.range.end) +
      (copy.omitted ? " · Skipped crossing holds and their rows." : "");
    here();
  });
  button("cancel-paste").onclick = () => {
    invalidate();
    copy = undefined;
    clipboard.hidden = true;
  };
  button("preview-paste").onclick = () => run(() => {
    if (!copy) return;
    preview = previewPaste(host.chart(), copy, destination.valueAsNumber,
      end(), host.locks(), mode.value === "replace");
    const { target, collisions, inserted, removed, hands } = preview;
    const examples = collisions.slice(0, 3).map((n) => lanes[n.lane] + " at " + n.beat);
    message.textContent = [
      "Beats " + label(target.start) + "–" + label(target.end) +
        " · Add " + inserted + " · Remove " + removed + " · Skip " + collisions.length + ".",
      examples.length ? "Occupied or protected panels include " + examples.join(", ") + "." : "",
      hands.length ? "Beat " + hands[0].beat + " may require hands." : "",
      !inserted ? "No arrows fit. The chart will stay unchanged." : "",
    ].filter(Boolean).join(" ");
    apply.hidden = !inserted;
  });
  apply.onclick = () => {
    if (!preview || !preview.inserted || current !== host.chart() || previous !== host.locks()) return;
    const { notes, target } = preview;
    invalidate();
    host.paste(notes);
    host.seek(timeAtBeat(host.grid(), target.start));
    message.textContent = "Pasted. Undo restores the entire previous range.";
  };
  let current: GeneratedChart | undefined;
  let previous: BeatRange[] | undefined;
  return {
    update(visible: boolean) {
      panel.hidden = !visible;
      if (!visible) return;
      const chart = host.chart();
      const locks = host.locks();
      if (current === chart && previous === locks) return;
      invalidate();
      if (!current) fill(host.section());
      current = chart;
      previous = locks;
      message.textContent = "";
      summary.textContent = "Beat ranges" + (locks.length ? " · " + locks.length + " locked" : "");
      list.replaceChildren(...locks.map((lock) => {
        const row = document.createElement("div");
        row.className = "row";
        const open = document.createElement("button");
        open.textContent = "Locked · " + label(lock.start) + "–" + label(lock.end);
        open.onclick = () => {
          fill(lock);
          host.seek(timeAtBeat(host.grid(), lock.start));
        };
        const remove = document.createElement("button");
        remove.textContent = "Unlock";
        remove.onclick = () => host.change(locks.filter((r) => r !== lock));
        row.append(open, remove);
        return row;
      }));
    },
    dispose: () => panel.remove(),
  };
}
