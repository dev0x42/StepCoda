import { backdrop } from "./visualView.ts";
import { passageControls } from "./passages.ts";
import { leadIn, type Passage } from "./passage.ts";
import { showDifficulty } from "./difficultyView.ts";
import "./style.css";
import { initLibrary } from "./library.ts";
import { initPacks } from "./packManager.ts";
import { downloadSong } from "./export.ts";
import { drawChart } from "./watch.ts";
import { beginFileRead, demoSource } from "./editor.ts";
import {
  charts as demoCharts,
  song as demo,
  type Chart,
  type Timing,
} from "./song.ts";
import { speedControl } from "./speed.ts";
import { practice } from "./practice.ts";
import { readZip } from "./readZip.ts";
let charts: Chart[] = demoCharts;
let timing: Timing = demo.timing;

function element<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const audio = element<HTMLAudioElement>("audio");
const canvas = element<HTMLCanvasElement>("lanes");

const seek = element<HTMLInputElement>("seek");
const play = element<HTMLButtonElement>("play");
const status = element("status");
const download = element<HTMLButtonElement>("download");
let selected = charts[0];
let frame = 0;
const quiet = element<HTMLInputElement>("quiet");
quiet.addEventListener("change", () => {
  audio.muted = quiet.checked;
});
const speed = speedControl(
  element("preview").querySelector(".player")!,
  async (rate) => {
    if (rate !== 1 && !("preservesPitch" in audio)) throw new Error();
    audio.preservesPitch = true;
    audio.playbackRate = rate;
    keyboard.seek(audio.currentTime);
    draw();
  },
);
const keyboard = practice(
  element("preview").querySelector<HTMLElement>(".player")!,
  {
    loop: (): Passage | undefined => passages.loop,
    now: () => audio.currentTime,
    playing: () => !audio.paused,
    pause: () => audio.pause(),
    redraw: draw,
    rate: () => audio.playbackRate,
    seek: moveTo,
    play: () => play.click(),
  },
);
const clock = (s: number) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
let objectURL: string | undefined;
let scene: ReturnType<typeof backdrop> | undefined;
function moveTo(at: number) {
  passages.onSeek(at);
  audio.currentTime = at;
  keyboard.seek(at);
  draw();
}
const passages = passageControls(
  element("preview").querySelector<HTMLElement>(".player")!,
  {
    grid: () => timing,
    draw,
    chart: () => selected,
    now: () => audio.currentTime,
    duration: () =>
      Number.isFinite(audio.duration) ? audio.duration : demo.duration,
    seek: moveTo,
    play: () => {
      if (audio.paused) play.click();
    },
    setLoop(range) {
      if (range) audio.currentTime = leadIn(range);
      keyboard.seek(audio.currentTime);
      draw();
    },
    open(mark) {
      const chart = charts.find((c) => c.meter === mark.meter);
      if (!chart || (chart.scale ?? "classic") !== (mark.scale ?? "classic")) return false;
      selected = chart;
      renderMeters();
      return true;
    },
  },
);

function draw() {
  const now = audio.currentTime;
  scene?.sync(now, !audio.paused, audio.playbackRate);
  drawChart(
    canvas,
    selected,
    timing,
    now,
    keyboard.frame(selected, timing),
    passages.marks,
  );
  const duration = Number.isFinite(audio.duration)
    ? audio.duration
    : demo.duration;
  speed.draw(selected, timing, now, duration, audio.playbackRate);
  seek.max = String(duration);
  seek.value = String(now);
  element("preview-length").textContent = clock(duration);
  element("time").textContent = clock(now) + " / " + clock(duration);
}

function animate() {
  const loop = passages.loop;
  if (loop && audio.currentTime >= loop.end) moveTo(leadIn(loop));
  draw();
  if (!audio.paused && !audio.ended) frame = requestAnimationFrame(animate);
}

function showMeter() {
  element("meter-label").textContent = (selected.scale === "modern" ? "Modern " : "Meter ") + selected.meter;
  showDifficulty(element("preview-difficulty"), selected, timing, moveTo);
}
function renderMeters() {
  element("meters").replaceChildren();
  for (const chart of charts) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "meter";
    input.value = String(chart.meter);
    input.checked = chart === selected;
    input.addEventListener("change", () => {
      selected = chart;
      showMeter();
      draw();
    });
    label.append(input, String(chart.meter));
    element("meters").append(label);
  }
  showMeter();
}
renderMeters();
function loadPreview(pack?: ReturnType<typeof readZip>) {
  audio.pause();
  passages.reset();
  if (objectURL) URL.revokeObjectURL(objectURL);
  objectURL = pack
    ? URL.createObjectURL(
        new Blob([new Uint8Array(pack.audio)], { type: "audio/mpeg" }),
      )
    : undefined;
  if (pack) quiet.checked = true;
  audio.muted = quiet.checked;
  charts = pack?.charts ?? demoCharts;
  timing = pack?.timing ?? demo.timing;
  selected = charts[0];
  keyboard.seek(0);
  renderMeters();
  element("preview-title").textContent = pack?.title ?? demo.title;
  element("preview-artist").textContent = pack?.artist ?? "Demo song";
  element("try-demo").hidden = !!pack;
  const bpms = timing.tempos.map((t) => t.bpm);
  const low = Math.min(...bpms),
    high = Math.max(...bpms);
  const fmt = (b: number) => String(+b.toFixed(2));
  element("preview-tempo").textContent =
    (low === high ? fmt(low) : fmt(low) + "–" + fmt(high)) + " BPM";
  const preview = element("preview");
  preview.querySelector<HTMLElement>(".cover")!.hidden = !!pack;
  element("install").hidden = !!pack;
  element("title").textContent = pack ? "ZIP preview" : "Chart preview";
  element("demo").hidden = !pack;
  download.hidden = !!pack;
  element("preview-note").textContent = pack
    ? "Playing the saved steps and tempo map from this ZIP. Audio starts muted."
    : "Includes the MP3 and all four test charts.";
  status.textContent = "";
  scene?.dispose();
  scene = pack
    ? backdrop(
        preview.querySelector(".field")!,
        preview.querySelector(".song-card")!,
        pack.visuals,
        (message) => (status.textContent = message),
      )
    : undefined;
  speed.reset();
  keyboard.change("Edit");
  audio.src = objectURL ?? demoSource;
  draw();
}
element("demo").addEventListener("click", () => {
  if (objectURL) loadPreview();
});
function showPreview(song: ReturnType<typeof readZip>) {
  element("demo").click();
  loadPreview(song);
  element("preview-title").focus();
}
const zip = element<HTMLInputElement>("zip");
element("open-zip").onclick = () => zip.click();
zip.onchange = async () => {
  const file = zip.files?.[0];
  zip.value = "";
  if (!file) return;
  const current = beginFileRead();
  try {
    if (file.size > 385 * 1024 * 1024) throw new Error();
    const data = await file.arrayBuffer();
    if (!current()) return;
    const pack = readZip(new Uint8Array(data));
    showPreview(pack);
  } catch {
    if (!current()) return;
    element("failure").textContent =
      "Choose a StepCoda ZIP with one SSC and one playable MP3 (up to 100 MB) plus optional visuals.";
  }
};

play.addEventListener("click", async () => {
  if (!audio.paused) return audio.pause();
  try {
    if (audio.ended) keyboard.seek(0);
    await audio.play();
  } catch {
    status.textContent =
      "Playback could not start. Reload the page and try again.";
  }
});
audio.addEventListener("play", () => {
  play.textContent = "Ⅱ Pause";
  cancelAnimationFrame(frame);
  animate();
});
audio.addEventListener("pause", () => {
  play.textContent = audio.ended ? "↻ Replay" : "▶ Play";
  cancelAnimationFrame(frame);
  draw();
});
audio.addEventListener("ended", () => {
  if (passages.loop && !element("preview").hidden) {
    moveTo(leadIn(passages.loop));
    play.click();
  }
});
for (const event of ["loadedmetadata", "seeked", "ended"])
  audio.addEventListener(event, draw);
audio.addEventListener("error", () => {
  status.textContent = "The MP3 could not be loaded.";
});
seek.addEventListener("input", () => {
  moveTo(Number(seek.value));
});
new ResizeObserver(draw).observe(canvas);
download.addEventListener("click", async () => {
  download.disabled = true;
  try {
    const response = await fetch(audio.currentSrc || audio.src);
    if (!response.ok) throw new Error("Audio unavailable");
    downloadSong(charts, new Uint8Array(await response.arrayBuffer()));
    status.textContent =
      "ZIP ready. Extract it into your StepMania Songs folder.";
  } catch {
    status.textContent = "Download failed. Reload the song and try again.";
  } finally {
    download.disabled = false;
  }
});
draw();
initLibrary(showPreview, initPacks());
