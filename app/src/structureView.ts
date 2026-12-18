import { type SongSection, validSections } from "./structure.ts";
import { timeAtBeat, type Timing } from "./song.ts";
import { beatAtTime } from "./timing.ts";
import { validPassage, type Passage } from "./passage.ts";

export function structureView(
  after: HTMLElement,
  waveform: Float32Array,
  duration: number,
  host: {
    grid: () => Timing;
    now: () => number;
    seek: (time: number) => void;
    change: (sections?: SongSection[]) => void;
    loop: (range?: Passage) => void;
  },
) {
  const panel = document.createElement("details");
  panel.id = "structure";
  panel.className = "controls";
  panel.innerHTML = `
    <summary>Song sections<small>Find, loop or rename parts of the song</small></summary>
    <p>Choose a block to jump there. Matching letters mark similar parts of the song.</p>
    <div class="overview">
      <canvas aria-label="Song waveform with section boundaries"></canvas>
      <i></i>
    </div>
    <div class="row">
      <select aria-label="Song section"></select>
      <button class="play-section">Loop section</button>
    </div>
    <form novalidate>
      <fieldset class="section-fields">
        <label>Section name <input type="text" maxlength="48"></label>
        <div class="beat-summary">
          <p class="match"></p>
          <button type="button" class="edit-beats" aria-expanded="false"
            aria-controls="section-beats">Edit beats</button>
        </div>
        <div id="section-beats" hidden>
          <p>Moving a boundary resizes both neighboring sections on every meter.</p>
          <div class="row">
            <label>Start beat <input type="number" step="any"></label>
            <label>End beat <input type="number" step="any"></label>
          </div>
        </div>
        <button type="submit" class="save-section">Rename</button>
        <button type="button" class="reset-sections" hidden>Detect again</button>
      </fieldset>
    </form>
    <p role="status"></p>`;
  after.after(panel);
  const canvas = panel.querySelector("canvas")!;
  const cursor = panel.querySelector("i")!;
  const select = panel.querySelector("select")!;
  const loop = panel.querySelector("button")!;
  const [name, start, end] = panel.querySelectorAll("input");
  const form = panel.querySelector("form")!;
  const fields = panel.querySelector("fieldset")!;
  const beats = panel.querySelector<HTMLElement>("#section-beats")!;
  const status = panel.querySelector("[role=status]")!;
  const match = panel.querySelector<HTMLElement>(".match")!;
  const toggle = panel.querySelector<HTMLButtonElement>(".edit-beats")!;
  const save = panel.querySelector<HTMLButtonElement>(".save-section")!;
  const reset = panel.querySelector<HTMLButtonElement>(".reset-sections")!;
  function showBeats(open: boolean) {
    beats.hidden = reset.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "Cancel beat edit" : "Edit beats";
    save.textContent = open ? "Apply changes" : "Rename";
  }
  toggle.onclick = () => {
    status.textContent = "";
    if (!beats.hidden) {
      start.value = start.defaultValue;
      end.value = end.defaultValue;
    }
    showBeats(beats.hidden);
  };
  let map: SongSection[] = [];
  let times: number[] = [];
  let index = 0;
  let repeating = false;
  function range() {
    return { start: times[index], end: times[index + 1] };
  }
  function paint() {
    if (!panel.open || !map.length) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    const c = canvas.getContext("2d")!;
    c.scale(ratio, ratio);
    const x = (t: number) => (t / duration) * w;
    c.fillStyle = "#355648";
    c.fillRect(x(times[index]), 0, x(times[index + 1]) - x(times[index]), h);
    c.fillStyle = "#84aa97";
    for (let i = 0; i < w; i++) {
      const from = Math.floor(i * waveform.length / w);
      const to = Math.ceil((i + 1) * waveform.length / w);
      let energy = 0;
      for (let j = from; j < to; j++) energy += waveform[j] ** 2;
      const size = Math.min(21, Math.sqrt(energy / (to - from)) * 26);
      c.fillRect(i, 42 - size, 1, Math.max(1, size * 2));
    }
    c.font = "bold 12px system-ui";
    for (const [i, s] of map.entries()) {
      const left = x(times[i]);
      const width = x(times[i + 1]) - left;
      c.fillStyle = s.group === map[index].group ? "#d2f59c" : "#cadad1";
      c.fillRect(left, 0, 2, h);
      if (width > 14) {
        const text = c.measureText(s.name).width < width - 6 ? s.name : Array.from(s.name)[0];
        c.fillText(text, left + 4, 14);
      }
    }
  }
  function choose(i: number, seek = false) {
    index = select.selectedIndex = i;
    const item = map[i];
    name.value = item.name;
    start.valueAsNumber = item.start;
    start.disabled = !i;
    end.disabled = !map[i + 1];
    end.valueAsNumber = map[i + 1]?.start ?? Number(beatAtTime(host.grid(), duration).toFixed(3));
    start.defaultValue = start.value;
    end.defaultValue = end.value;
    const repeats = map.filter((s) => s.group === item.group);
    match.textContent = "Beats " + start.value + "–" + end.value;
    if (repeats.length > 1)
      match.textContent += " · Repeat " + (repeats.indexOf(item) + 1) + " of " + repeats.length +
        " · " + Math.round(item.confidence * 100) + "% match";
    status.textContent = "";
    loop.disabled = !validPassage(range(), duration);
    if (seek) host.seek(times[i]);
    paint();
  }
  select.onchange = () => choose(select.selectedIndex, true);
  canvas.onclick = (e) => {
    const t = (e.offsetX / canvas.clientWidth) * duration;
    choose(Math.max(0, map.findLastIndex((_, i) => times[i] <= t)), true);
  };
  loop.onclick = () => host.loop(repeating ? undefined : range());
  reset.onclick = () => host.change();
  form.onsubmit = (event) => {
    event.preventDefault();
    if (fields.disabled) return;
    if (!name.value.trim()) {
      status.textContent = "Enter a section name.";
      name.focus();
      return;
    }
    const next = structuredClone(map);
    next[index].name = name.value.trim();
    if (!beats.hidden) {
      next[index].start = start.valueAsNumber;
      if (next[index + 1]) next[index + 1].start = end.valueAsNumber;
    }
    if (!validSections(next, beatAtTime(host.grid(), duration))) {
      status.textContent = "Keep the beats in order inside the song.";
      return;
    }
    const rename = beats.hidden;
    host.change(next);
    status.textContent = rename ? "Section renamed on all meters." : "Section updated on all meters.";
  };
  panel.ontoggle = () => {
    paint();
    cursor.style.left = (host.now() / duration) * 100 + "%";
  };
  const observer = new ResizeObserver(paint);
  observer.observe(canvas);
  return {
    panel,
    fields,
    selected: () => ({
      start: map[index].start,
      end: map[index + 1]?.start ?? beatAtTime(host.grid(), duration),
    }),
    update(sections: SongSection[], inSettings: boolean, corrected: boolean) {
      map = sections;
      if (!inSettings) showBeats(false);
      reset.disabled = !corrected;
      times = map.map((s) => timeAtBeat(host.grid(), s.start));
      times.push(duration);
      select.replaceChildren(...map.map((s, i) =>
        new Option(s.name + " · " + times[i].toFixed(1) + "–" + times[i + 1].toFixed(1) + " s", String(i))
      ));
      choose(Math.min(index, map.length - 1));
    },
    draw(time: number, passage?: Passage) {
      if (panel.open) cursor.style.left = (time / duration) * 100 + "%";
      repeating = !!passage && passage.start === times[index] && passage.end === times[index + 1];
      const action = repeating ? "End repeat" : "Loop section";
      if (loop.textContent !== action) loop.textContent = action;
    },
    dispose() {
      observer.disconnect();
      panel.remove();
    },
  };
}
