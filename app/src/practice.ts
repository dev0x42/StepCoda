import { leadIn, type Passage } from "./passage.ts";
import { Judge } from "./judge.ts";
import type { Chart, Timing, Lane } from "./song.ts";
const keys = ["ArrowLeft", "ArrowDown", "ArrowUp", "ArrowRight"];
interface Clock {
  loop?: () => Passage | undefined;
  now: () => number;
  playing: () => boolean;
  pause: () => void;
  seek: (time: number) => void;
  play: () => void;
}
export function practice(container: HTMLElement, clock: Clock) {
  const controls = document.createElement("div");
  controls.className = "practice";
  controls.innerHTML =
    '<label><input type="checkbox"> Keyboard practice</label><button type="button">↶ 10 s</button><button type="button">Retry</button><p hidden>Use ← ↓ ↑ → at the targets. Hold long arrows to the end.<label>Keyboard offset (ms) <input type="number" min="-200" max="200" step="5" value="0"></label>Use a positive value for late hits. Only practice scoring changes.</p>';
  const enabled = controls.querySelector("input")!;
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
  const help = controls.querySelector("p")!;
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
    hud.hidden = !enabled.checked || controls.hidden;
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
      enabled.checked && !container.closest("[hidden]") && !controls.hidden
    );
  }
  enabled.onchange = () => {
    syncOffset();
    help.hidden = !enabled.checked;
    reset();
  };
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
        event.target.closest(
          "input:not([type=checkbox]), select, textarea, [contenteditable]",
        )) ||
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
    judge?.clearKeys();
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
    seek,
    frame(chart: Chart | undefined, grid: Timing) {
      controls.hidden = !chart;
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
        );
        judge.advance(now);
      } else if (judge) {
        judge.advance(now);
        judge.clearKeys();
      }
      paint();
      return judge?.pressed;
    },
    dispose() {
      listeners.abort();
      hud.remove();
      controls.remove();
    },
  };
}
