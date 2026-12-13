import { capture } from "./take.ts";
import { describeChart } from "./project.ts";
import { handRows, type Step } from "./patterns.ts";
import type { Lane } from "./song.ts";
import type { GeneratedChart } from "./generate.ts";
import type { Transport } from "./transport.ts";
import type { passageControls } from "./passages.ts";
import type { GridStep } from "./edit.ts";
import { tempoAtTime } from "./timing.ts";

interface Host {
  context: AudioContext;
  player: Transport;
  passages: ReturnType<typeof passageControls>;
  current: () => GeneratedChart;
  step: () => GridStep;
  ready: () => boolean;
  lock: (locked: boolean) => void;
  refresh: () => void;
  exit: (original: GeneratedChart, saved?: GeneratedChart) => void;
}
export function recorder(host: Host) {
  const { player, passages, context } = host;
  const bar = document.createElement("div");
  bar.hidden = true;
  bar.className = "record-bar";
  bar.innerHTML = `<span class="take-info"></span>
  <label>Recording offset (ms) <input type="number" min="-200" max="200" step="5" value="0"></label>
  <button>Record</button><button>Replay</button><button>Save take</button><button>Revert</button>
  <strong role="status"></strong>`;
  passages.panel.before(bar);
  const [record, replay, save, revert] = bar.querySelectorAll("button");
  const offset = bar.querySelector("input")!;
  const status = bar.querySelector("strong")!;
  const info = bar.querySelector("span")!;
  let take: ReturnType<typeof capture> | undefined;
  let draft: GeneratedChart | undefined;
  let interrupted = false;
  let reviewed: GeneratedChart | undefined;
  const tell = (label: string) => {
    if (status.textContent !== label) status.textContent = label;
  };
  const events = new AbortController();
  const signal = events.signal;
  window.addEventListener(
    "beforeunload",
    (e) => {
      if (take) {
        e.preventDefault();
        e.returnValue = true;
      }
    },
    { signal },
  );
  function update(visible: boolean) {
    bar.hidden = !visible;
    if (!visible) return;
    const range = passages.range;
    info.textContent =
      "Meter " +
      host.current().meter +
      " · 1/" +
      4 / host.step() +
      " · " +
      Math.round(player.rate * 100) +
      "%" +
      (range
        ? " · " + ((range.end - range.start) / player.rate).toFixed(2) + " s"
        : "");
    record.disabled = !range || !host.ready();
    record.hidden = !!take;
    offset.disabled = !!take;
    replay.hidden = save.hidden = !draft;
    revert.hidden = !take;
    if (!take) {
      status.textContent = range
        ? "Play one pass with ← ↓ ↑ →. Hold a key for a freeze. Positive offset compensates for late keys."
        : "Set Loop Start and Loop End to record.";
    } else if (!draft) {
      tell(
        player.countdown > 0
          ? "Get ready · " + Math.ceil((player.countdown / countSeconds) * 3)
          : "Recording · " +
              (
                Math.max(0, take.range.end - player.position) / player.rate
              ).toFixed(1) +
              " s",
      );
    } else {
      if (reviewed === draft) return;
      reviewed = draft;
      const count = draft.notes.filter(take.mutable).length;
      save.disabled = !count || interrupted;
      status.textContent = [
        interrupted
          ? "Interrupted. Replay or revert."
          : count
            ? count + " arrows · Pause to correct the take."
            : "Empty take. Replay or revert.",
        handRows(draft.notes).length ? "Check hand steps." : "",
        ...take.warnings,
      ]
        .filter(Boolean)
        .join(" ");
    }
  }
  let countSeconds = 1.5;
  async function begin() {
    const range = passages.range;
    if (!range || !host.ready()) return;
    try {
      const original = host.current();
      take = capture(
        original,
        player.grid,
        player.buffer.duration,
        range,
        host.step(),
        player.rate,
        Math.min(200, Math.max(-200, offset.valueAsNumber || 0)),
      );
      const active = take;
      draft = undefined;
      interrupted = false;
      player.pause();
      passages.repeat();
      player.seek(range.start);
      host.lock(true);
      countSeconds = Math.min(
        2.25,
        Math.max(
          1,
          180 / tempoAtTime(player.grid, range.start).bpm / player.rate,
        ),
      );
      await context.resume();
      if (signal.aborted || active !== take || draft) return;
      player.play(countSeconds);
      host.refresh();
    } catch (error) {
      if (take) exit(false);
      status.textContent = (error as Error).message;
    }
  }
  function finish(stop: boolean) {
    if (!take || draft) return;
    player.pause();
    interrupted = stop;
    const notes = take.finish(stop ? player.position : take.range.end);
    draft = describeChart(
      { ...take.original, notes, edited: true },
      player.grid,
    );
    passages.repeat(take.range);
    if (!stop) player.play();
    host.refresh();
  }
  function exit(keep: boolean) {
    if (!take) return;
    const { original, range } = take;
    const accepted = keep ? draft : undefined;
    player.pause();
    take = draft = undefined;
    host.lock(false);
    passages.repeat();
    player.seek(range.start);
    host.exit(original, accepted);
  }
  function key(event: KeyboardEvent) {
    if (
      !take ||
      draft ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.repeat ||
      document.querySelector("dialog[open]")
    )
      return;
    const lane = ["ArrowLeft", "ArrowDown", "ArrowUp", "ArrowRight"].indexOf(
      event.key,
    ) as Lane;
    if (
      lane < 0 ||
      (event.target instanceof Element &&
        event.target.closest("select,input,textarea,[contenteditable]"))
    )
      return;
    event.preventDefault();
    if (!player.playing || player.countdown > 0) return;
    if (event.type === "keydown") take.down(lane, player.position);
    else take.up(lane, player.position);
  }
  record.onclick = replay.onclick = begin;
  revert.onclick = () => exit(false);
  save.onclick = () => exit(true);
  for (const type of ["keydown", "keyup"] as const)
    window.addEventListener(type, key, { signal });
  window.addEventListener("blur", () => finish(true), { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) finish(true);
    },
    { signal },
  );
  context.addEventListener(
    "statechange",
    () => {
      if (context.state !== "running") finish(true);
    },
    { signal },
  );
  return {
    get active() {
      return !!take;
    },
    get recording() {
      return !!take && !draft;
    },
    get draft() {
      return draft;
    },
    get preview() {
      return (
        draft ?? (take && { meter: take.original.meter, notes: take.notes })
      );
    },
    validate(notes: Step[]) {
      take?.validate(notes);
    },
    correct(next: GeneratedChart) {
      draft = next;
      update(true);
    },
    stop() {
      finish(true);
    },
    ended() {
      if (
        !take ||
        draft ||
        (player.position < take.range.end && player.playing)
      )
        return false;
      finish(player.position < take.range.end - 0.01);
      return true;
    },
    update,
    dispose() {
      events.abort();
      bar.remove();
    },
  };
}
