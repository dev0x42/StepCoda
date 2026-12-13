import "./style.css";
import { initPacks } from "./packManager.ts";
import { downloadSong } from "./export.ts";
import { drawChart } from "./watch.ts";
import { beginFileRead } from "./editor.ts";
import {
  charts as demoCharts,
  song as demo,
  type Chart,
  type Timing,
} from "./song.ts";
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
const keyboard = practice(
  element("preview").querySelector<HTMLElement>(".player")!,
  {
    now: () => audio.currentTime,
    playing: () => !audio.paused,
    pause: () => audio.pause(),
    seek: (at) => {
      audio.currentTime = at;
      keyboard.seek(at);
    },
    play: () => play.click(),
  },
);
const clock = (s: number) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
let objectURL: string | undefined;

function draw() {
  const now = audio.currentTime;
  drawChart(canvas, selected, timing, now, keyboard.frame(selected, timing));
  const duration = Number.isFinite(audio.duration)
    ? audio.duration
    : demo.duration;
  seek.max = String(duration);
  seek.value = String(now);
  element("preview-length").textContent = clock(duration);
  element("time").textContent = clock(now) + " / " + clock(duration);
}

function animate() {
  draw();
  if (!audio.paused && !audio.ended) frame = requestAnimationFrame(animate);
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
      element("meter-label").textContent = "Meter " + chart.meter;
      draw();
    });
    label.append(input, String(chart.meter));
    element("meters").append(label);
  }
  element("meter-label").textContent = "Meter " + selected.meter;
}
renderMeters();
function loadPreview(pack?: ReturnType<typeof readZip>) {
  audio.pause();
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
  element("preview-artist").textContent = pack?.artist ?? demo.artist;
  const bpms = timing.tempos.map((t) => t.bpm);
  const low = Math.min(...bpms),
    high = Math.max(...bpms);
  const fmt = (b: number) => String(+b.toFixed(2));
  element("preview-tempo").textContent =
    (low === high ? fmt(low) : fmt(low) + "–" + fmt(high)) + " BPM";
  const preview = element("preview");
  preview.querySelector<HTMLElement>(".cover")!.hidden = !!pack;
  preview.querySelector<HTMLElement>("details")!.hidden = !!pack;
  element("title").textContent = pack ? "ZIP preview" : "Chart preview";
  element("demo").hidden = !pack;
  download.hidden = !!pack;
  element("preview-note").textContent = pack
    ? "Playing the saved steps and tempo map from this ZIP. Audio starts muted."
    : "Includes the MP3 and all four test charts.";
  status.textContent = "";
  audio.src = objectURL ?? "./audio/signal-relay.mp3";
  draw();
}
element("demo").addEventListener("click", () => {
  if (objectURL) loadPreview();
});
const zip = element<HTMLInputElement>("zip");
element("open-zip").onclick = () => zip.click();
zip.onchange = async () => {
  const file = zip.files?.[0];
  zip.value = "";
  if (!file) return;
  const current = beginFileRead();
  try {
    if (file.size > 105 * 1024 * 1024) throw new Error();
    const data = await file.arrayBuffer();
    if (!current()) return;
    const pack = readZip(new Uint8Array(data));
    element("demo").click();
    loadPreview(pack);
    element("preview-title").focus();
  } catch {
    if (!current()) return;
    element("failure").textContent =
      "Choose a DDR Song Creator ZIP with one SSC and one playable MP3 (up to 100 MB).";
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
for (const event of ["loadedmetadata", "seeked", "ended"])
  audio.addEventListener(event, draw);
audio.addEventListener("error", () => {
  status.textContent = "The MP3 could not be loaded.";
});
seek.addEventListener("input", () => {
  audio.currentTime = Number(seek.value);
  keyboard.seek(audio.currentTime);
  draw();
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
initPacks();
