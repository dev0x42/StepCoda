import { leadIn, type Passage } from "./passage.ts";
import { Judge } from "./judge.ts";
import type { Chart, Timing, Lane } from "./song.ts";
const keys = ["ArrowLeft", "ArrowDown", "ArrowUp", "ArrowRight"];
interface Clock {
  rate?: () => number;
  change?: (mode: Mode) => void;
  redraw?: () => void;
  loop?: () => Passage | undefined;
  now: () => number;
  playing: () => boolean;
  pause: () => void;
  seek: (time: number) => void;
  play: () => void;
}
export type Mode = "Edit" | "Play" | "Create";
export function practice(container: HTMLElement, clock: Clock) {
  const controls = document.createElement("div");
  controls.className = "practice";
  controls.innerHTML =
    '<button type="button">↶ 10 s</button><button type="button">Retry</button><p>Use ← ↓ ↑ → at the targets. Hold long arrows to the end.<label>Keyboard offset (ms) <input type="number" min="-200" max="200" step="5" value="0"></label>Use a positive value for late hits. Only practice scoring changes.</p>';
  let mode: Mode = "Edit";
  const modes = document.createElement("div");
  modes.className = "modes";
  modes.setAttribute("role", "group");
  modes.setAttribute("aria-label", "Player mode");
  const options: Mode[] = clock.change
    ? ["Edit", "Play", "Create"]
    : ["Edit", "Play"];
  const buttons = options.map((value) => {
    const button = document.createElement("button");
    button.dataset.mode = value;
    if (value === "Play") button.setAttribute("aria-label", "Play mode");
    button.textContent = !clock.change && value === "Edit" ? "Watch" : value;
    button.onclick = () => {
      if (value === mode) return;
      clock.pause();
      change(value);
      clock.change?.(value);
      clock.redraw?.();
    };
    modes.append(button);
    return button;
  });
  container.querySelector(".player-head")!.after(modes);
  function change(value: Mode) {
    mode = value;
    for (const b of buttons)
      b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
    controls.hidden = mode !== "Play";
    syncOffset();
    seek(clock.now());
  }
  const offset = controls.querySelector<HTMLInputElement>(
    'input[type="number"]',
  )!;
  const storageKey = "ddr.keyboardOffsetMs";
  function syncOffset() {
    try {
      offset.value = localStorage.getItem(storageKey) ?? "0";
    } catch {
      /* Storage can be disabled for local pages. */
    }
  }
  offset.onchange = () => {
    offset.value = String(
      Math.max(-200, Math.min(200, offset.valueAsNumber || 0)),
    );
    try {
      localStorage.setItem(storageKey, offset.value);
    } catch {
      /* Session only. */
    }
    reset();
  };

  const [rewind, retry] = controls.querySelectorAll("button");
  const hud = document.createElement("div");
  hud.className = "judgement";
  hud.hidden = true;
  container.querySelector(".transport")!.after(controls);
  container.querySelector(".transport")!.before(hud);
  let last: Chart | undefined,
    judge: Judge | undefined,
    passage = 0;
  function paint() {
    hud.hidden = controls.hidden;
    if (judge) {
      const text =
        judge.message +
        "  ·  " +
        judge.hit +
        " hit  ·  " +
        judge.missed +
        " missed";
      if (hud.textContent !== text) hud.textContent = text;
    } else hud.textContent = "Ready · Line up the arrows with the targets";
  }
  function reset() {
    judge = undefined;
    paint();
  }
  function seek(time: number) {
    passage = time;
    reset();
  }
  function active() {
    return (
      mode === "Play" && !container.closest("[hidden]") && !controls.hidden
    );
  }
  change("Edit");
  rewind.onclick = () => clock.seek(Math.max(0, clock.now() - 10));
  retry.onclick = () => {
    const range = clock.loop?.();
    clock.seek(range ? leadIn(range) : passage);
    if (!clock.playing()) clock.play();
  };
  function onKey(event: KeyboardEvent) {
    const lane = keys.indexOf(event.key);
    if (
      lane < 0 ||
      (event.type === "keydown" &&
        event.target instanceof Element &&
        event.target.closest("input, select, textarea, [contenteditable]")) ||
      !!document.querySelector("dialog[open]") ||
      !active() ||
      !clock.playing() ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey
    )
      return;
    event.preventDefault();
    if (event.repeat || !judge) return;
    if (event.type === "keydown") judge.press(lane as Lane, clock.now());
    else judge.release(lane as Lane, clock.now());
    paint();
  }
  function blur() {
    if (!active()) return;
    if (clock.playing()) clock.pause();
    reset();
  }
  const listeners = new AbortController();
  for (const key of ["keydown", "keyup"] as const)
    window.addEventListener(key, onKey, { signal: listeners.signal });
  window.addEventListener("blur", blur, { signal: listeners.signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) blur();
    },
    { signal: listeners.signal },
  );
  return {
    change,
    modes,
    seek,
    frame(chart: Chart | undefined, grid: Timing) {
      modes.hidden = !chart;
      controls.hidden = !chart || mode !== "Play";
      hud.hidden = controls.hidden;
      if (chart !== last) {
        reset();
        last = chart;
      }
      if (!chart || !active()) return;
      const now = clock.now();
      if (clock.playing()) {
        const range = clock.loop?.();
        judge ??= new Judge(
          chart,
          grid,
          Math.max(now, range?.start ?? 0),
          offset.valueAsNumber || 0,
          range?.end,
          clock.rate?.(),
        );
        judge.advance(now);
      } else if (judge) {
        judge.advance(now);
        judge.clearKeys();
      }
      paint();
      return judge ?? { pressed: new Set<Lane>(), outcomes: new Map() };
    },
    dispose() {
      listeners.abort();
      hud.remove();
      modes.remove();
      controls.remove();
    },
  };
}
