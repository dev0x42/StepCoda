import { findings, intensity, reviewLoop } from "./inspection.ts";
import type { Row, Style } from "./patterns.ts";
import type { Timing } from "./song.ts";
import { stamp } from "./passages.ts";
import type { Passage } from "./passage.ts";
import "./inspector.css";

interface Host {
  play: (range: Passage) => void;
  seek: (time: number) => void;
  draw: () => void;
  inferred?: boolean;
}

export function inspector(after: HTMLElement, host: Host) {
  const panel = document.createElement("details");
  panel.className = "inspector";
  panel.innerHTML = `
    <summary><span></span><small>Check footwork and tricky passages</small></summary>
    <label><input type="checkbox"> Show footwork</label>
    <p class="foot-key"></p>
    <p>Drag the graph to seek. Taller bars mean more landings in two seconds.</p>
    <div class="intensity">
      <div><strong>Rows in 2 s</strong><span class="peak"></span></div>
      <div class="plot">
        <svg viewBox="0 0 600 80" preserveAspectRatio="none" aria-hidden="true">
          <path class="volume"/>
          <path class="fast"/>
          <path class="rest"/>
        </svg>
        <i></i>
        <input type="range" aria-label="Seek on intensity timeline" min="0" step="0.1">
      </div>
      <div><span class="reading"></span><span class="duration"></span></div>
      <div class="key"><span>Fast run</span><span>Recovery</span></div>
    </div>
    <p class="advice"></p>
    <div class="findings"></div>`;
  after.after(panel);
  const list = panel.querySelector<HTMLElement>(".findings")!;
  const summary = panel.querySelector("summary span")!;
  const feet = panel.querySelector("input")!;
  const slider = panel.querySelector<HTMLInputElement>(".plot input")!;
  const cursor = panel.querySelector("i")!;
  const reading = panel.querySelector(".reading")!;
  feet.onchange = host.draw;
  slider.oninput = () => host.seek(slider.valueAsNumber);

  let timeline: ReturnType<typeof intensity> | undefined;
  let render: (() => void) | undefined;
  function paint() {
    if (!panel.open || panel.hidden || !render) return;
    render();
    render = undefined;
  }
  panel.ontoggle = () => {
    if (panel.open) host.draw();
  };

  function plot(data: ReturnType<typeof intensity>, duration: number) {
    slider.max = String(duration);
    panel.querySelector(".peak")!.textContent = "Peak " + data.peak;
    panel.querySelector(".duration")!.textContent = stamp(duration);
    const x = (time: number) => 600 * time / duration;
    let path = "M0 68";
    data.columns.forEach((value, i) => {
      if (value !== data.columns[i - 1])
        path += "H" + i + "V" + (68 - 64 * value / (data.peak || 1));
    });
    panel.querySelector(".volume")!.setAttribute("d", path + "H600V68Z");
    for (const kind of ["fast", "rest"] as const) {
      const segments = data.spans.filter(s => s.kind === kind);
      panel.querySelector("." + kind)!.setAttribute("d", segments
        .map(s => "M" + x(s.start) + " 76H" + x(s.end)).join(""));
    }
  }
  return {
    panel,
    get showFeet() { return !panel.hidden && feet.checked; },
    update(rows: Row[], grid: Timing, duration: number, style?: Style, inferred = host.inferred) {
      panel.querySelector(".foot-key")!.textContent = inferred
        ? "Inferred from panels · L? left, R? right, H? hand. Other footwork is possible."
        : "Chart assignments · L left foot, R right foot, H hand.";
      const items = findings(rows, grid, style).flatMap((finding) => {
        const range = reviewLoop(finding, duration);
        return range ? [{ finding, range }] : [];
      });
      summary.textContent = "Chart inspector" + (items.length
        ? " · " + items.length + (items.length === 1 ? " passage" : " passages")
        : "");
      panel.querySelector(".advice")!.textContent = items.length
        ? "Choose a passage to loop it. These are suggestions to try on the pad."
        : "No quick repeats, tight hold exits or stamina concerns found.";
      render = () => {
        timeline = intensity(rows, grid, duration);
        plot(timeline, duration);
        list.replaceChildren(...items.map(({ finding, range }) => {
          const button = document.createElement("button");
          const title = document.createElement("strong");
          const detail = document.createElement("span");
          title.textContent = finding.kind;
          detail.textContent = finding.detail;
          button.append("Loop " + stamp(range.start), title, detail);
          button.onclick = () => host.play(range);
          return button;
        }));
        list.scrollTop = 0;
      };
      paint();
    },
    draw(now: number) {
      if (!panel.open || panel.hidden) return;
      paint();
      if (!timeline) return;
      const time = Math.min(Number(slider.max), now);
      cursor.style.left = 100 * time / Number(slider.max) + "%";
      slider.valueAsNumber = time;
      const count = timeline.at(time);
      const text = stamp(time) + " · " + count + (count === 1 ? " row" : " rows");
      if (reading.textContent !== text) {
        reading.textContent = text;
        slider.setAttribute("aria-valuetext", text);
      }
    },
  };
}
