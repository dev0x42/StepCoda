import { leadIn, type Passage } from "./passage.ts";
import { Judge, type Feedback } from "./judge.ts";
import type { Chart, Timing, Lane } from "./song.ts";
import { padControls } from "./padView.ts";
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
export function modeLabel(mode: Mode) {
  return mode === "Play" ? "Practice" : mode === "Create" ? "Record" : "Edit";
}
export function practice(container: HTMLElement, clock: Clock) {
  const controls = document.createElement("div");
  controls.className = "practice";
  controls.innerHTML = `
    <button type="button">↶ 10 s</button>
    <button type="button">Retry</button>
    <p>Press panels at the targets. Hold long arrows to the end.</p>
    <label>Input offset (ms) <input type="number" min="-200" max="200" step="1" value="0"></label>
    <p>Use a positive value for late hits. Only practice scoring changes.</p>`;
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
    button.textContent = !clock.change && value === "Edit" ? "Watch" : modeLabel(value);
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
    pad.enable(mode === "Play");
    seek(clock.now());
  }
  const offset = controls.querySelector<HTMLInputElement>(
    'input[type="number"]',
  )!;
  const [rewind, retry] = controls.querySelectorAll("button");
  const hud = document.createElement("div");
  hud.className = "judgement";
  const total = document.createElement("div");
  const results = document.createElement("div");
  results.className = "pass-result";
  const lanes = document.createElement("div");
  lanes.className = "lane-results";
  const displays = ["←", "↓", "↑", "→"].map(arrow => {
    const cell = document.createElement("span");
    lanes.append(cell);
    let previous: Feedback | undefined;
    cell.textContent = arrow;
    return (feedback?: Feedback) => {
      if (feedback === previous) return;
      previous = feedback;
      cell.dataset.grade = feedback?.grade ?? "";
      cell.textContent = arrow + (feedback ? " " + feedback.grade : "");
      if (feedback?.ms !== undefined) {
        const value = document.createElement("small");
        value.textContent = (feedback.ms > 0 ? "+" : "") + feedback.ms + " ms";
        cell.append(value);
      }
    };
  });
  hud.append(lanes, total, results);
  hud.hidden = true;
  container.querySelector(".transport")!.after(controls);
  container.querySelector(".transport")!.before(hud);
  let last: Chart | undefined,
    judge: Judge | undefined,
    passage = 0;
  let passes = 0, best = 0;
  let retrying = false;
  function clearPasses() {
    passes = best = 0;
    results.textContent = "";
  }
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
      if (total.textContent !== text) total.textContent = text;
    } else total.textContent = "Ready · Line up the arrows with the targets";
    displays.forEach((display, i) => display(judge?.feedback.get(i as Lane)));
  }
  function reset() {
    judge = undefined;
    paint();
  }
  function seek(time: number) {
    passage = time;
    if (!retrying) clearPasses();
    reset();
  }
  function finishPass(range: Passage) {
    if (judge && passage <= range.start && active()) {
      const { hit, missed, early, late, drops } = judge.finishPass();
      best = Math.max(best, hit);
      results.textContent = "Pass " + ++passes + " · " + hit + "/" + (hit + missed) +
        " hit · " + early + " early · " + late + " late · " + drops +
        " dropped · Best " + best;
    }
    passage = leadIn(range);
    reset();
  }
  function active() {
    return (
      mode === "Play" && !container.closest("[hidden]") && !controls.hidden
    );
  }
  const pad = padControls(controls, {
    active,
    playing: clock.playing,
    interrupt: blur,
    input(lane, down) {
      if (!clock.playing() || !judge) return;
      if (down) judge.press(lane, clock.now());
      else judge.release(lane, clock.now());
      paint();
    },
  });
  change("Edit");
  rewind.onclick = () => clock.seek(Math.max(0, clock.now() - 10));
  retry.onclick = () => {
    const range = clock.loop?.();
    retrying = true;
    clock.seek(range ? leadIn(range) : passage);
    retrying = false;
    if (!clock.playing()) clock.play();
  };
  function blur() {
    if (!active()) return;
    pad.clear();
    if (clock.playing()) clock.pause();
    seek(clock.now());
  }
  const listeners = new AbortController();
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
    finishPass,
    frame(chart: Chart | undefined, grid: Timing) {
      modes.hidden = !chart;
      controls.hidden = !chart || mode !== "Play";
      hud.hidden = controls.hidden;
      if (chart !== last) {
        clearPasses();
        passage = clock.now();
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
          Math.max(passage, range?.start ?? 0),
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
      pad.dispose();
      listeners.abort();
      hud.remove();
      modes.remove();
      controls.remove();
    },
  };
}
