import { scaleTiming } from "./stretch.ts";
import { tempoAtTime } from "./timing.ts";
import { estimateDifficulty } from "./difficulty.ts";
import type { Chart, Timing } from "./song.ts";
import type { localSong } from "./export.ts";

async function processAudio(
  buffer: AudioBuffer,
  rate: number,
  encode: boolean,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const worker = new Worker(new URL("./speed.worker.ts", import.meta.url), {
    type: "module",
  });
  let abort: () => void;
  try {
    return await new Promise<{
      channels: Float32Array<ArrayBuffer>[];
      bytes: Uint8Array<ArrayBuffer>;
    }>((resolve, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener("abort", abort, { once: true });
      worker.onerror = () => reject(new Error("Audio processing failed."));
      worker.onmessage = ({ data }) =>
        data.error ? reject(new Error(data.error)) : resolve(data);
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) =>
        buffer.getChannelData(c).slice(),
      );
      worker.postMessage(
        { channels, hz: buffer.sampleRate, rate, encode },
        channels.map((c) => c.buffer),
      );
    });
  } finally {
    worker.terminate();
    signal.removeEventListener("abort", abort!);
  }
}

export async function previewBuffer(
  buffer: AudioBuffer,
  rate: number,
  signal: AbortSignal,
) {
  if (rate === 1) return buffer;
  const { channels } = await processAudio(buffer, rate, false, signal);
  const result = new AudioBuffer({
    sampleRate: buffer.sampleRate,
    numberOfChannels: channels.length,
    length: channels[0].length,
  });
  channels.forEach((samples, i) => result.copyToChannel(samples, i));
  return result;
}

export async function prepareExport(
  data: ArrayBuffer,
  song: ReturnType<typeof localSong>,
  percent = 100,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (percent === 100) return { bytes: new Uint8Array(data), song };
  const hz = 44100,
    rate = percent / 100;
  const ctx = new OfflineAudioContext(2, 1, hz);
  const source = await ctx.decodeAudioData(data);
  const { bytes } = await processAudio(source, rate, true, signal);
  signal.throwIfAborted();
  // Raw MPEG frames have no gapless header. Account for the encoder and
  // decoder priming samples in the SSC and verify the actual file decodes.
  const delay = 1105 / hz;
  const duration = source.duration / rate;
  const decoded = await ctx.decodeAudioData(bytes.slice().buffer);
  if (Math.abs(decoded.duration - duration - delay) > 0.03)
    throw new Error("Unexpected encoded duration.");
  signal.throwIfAborted();
  return {
    bytes,
    song: {
      ...song,
      audioFile: "music.mp3",
      title: song.title + " (" + percent + "%)",
      timing: scaleTiming(song.timing, rate, delay),
      duration,
      rate,
      delay,
    },
  };
}

export function speedControl(
  container: HTMLElement,
  apply: (rate: number, signal: AbortSignal) => Promise<void>,
  exportAt?: number,
  refresh?: () => void,
) {
  const panel = document.createElement("div");
  panel.className = "speed";
  panel.innerHTML =
    '<label>Song speed <input type="number" min="75" max="125" step="1" value="100">%</label><button type="button" title="Reset song speed">100%</button><output></output><span role="status"></span>';
  const field = panel.querySelector("input")!,
    info = panel.querySelector("output")!,
    status = panel.querySelector("span")!;
  field.title = "75% to 125% with pitch preserved";
  const choice = document.createElement("label");
  const check = document.createElement("input");
  check.type = "checkbox";
  const text = document.createTextNode("");
  choice.append(check, text);
  if (container.closest("#editor")) panel.append(choice);
  container.querySelector(".transport")!.after(panel);
  let request: AbortController | undefined;
  let lastVisible: boolean,
    lastRate: number,
    percent = 100,
    last: Chart | undefined,
    lastGrid: Timing | undefined,
    detail = "";
  check.checked = !!exportAt;
  function describe() {
    text.textContent = check.checked
      ? " Export at " + exportAt + "% across all meters"
      : percent === 100
        ? " Original speed for ZIP"
        : " Export at " + percent + "% across all meters";
    check.disabled = !check.checked && percent === 100;
  }
  describe();
  check.onchange = () => {
    exportAt = check.checked ? percent : undefined;
    describe();
  };
  async function change(next: number) {
    request?.abort();
    const task = (request = new AbortController());
    check.disabled = true;
    refresh?.();
    field.value = String(next);
    status.textContent = "Preparing audio…";
    try {
      await apply(next / 100, task.signal);
      if (task.signal.aborted) return;
      percent = next;
      last = undefined;
      status.textContent = "";
      describe();
    } catch {
      if (!task.signal.aborted) {
        describe();
        field.value = String(percent);
        status.textContent = "Could not change speed. Previous speed retained.";
      }
    } finally {
      if (!task.signal.aborted) {
        request = undefined;
        refresh?.();
      }
    }
  }
  field.onchange = () =>
    void change(
      Math.round(Math.max(75, Math.min(125, field.valueAsNumber || 100))),
    );
  panel.querySelector("button")!.onclick = () => void change(100);
  return {
    panel,
    get busy() {
      return !!request;
    },
    get exportAt() {
      return exportAt;
    },
    original() {
      if (request || percent !== 100) void change(100);
    },
    reset() {
      check.checked = false;
      exportAt = undefined;
      void change(100);
    },
    dispose() {
      request?.abort();
      panel.remove();
    },
    draw(
      chart: Chart | undefined,
      grid: Timing,
      now: number,
      duration: number,
      rate: number,
      visible: boolean,
    ) {
      panel.hidden = !chart;
      if (!chart) return;
      if (chart !== last || grid !== lastGrid || rate !== lastRate || visible !== lastVisible) {
        lastVisible = visible;
        last = chart;
        lastGrid = grid;
        lastRate = rate;
        const timing = scaleTiming(grid, rate);
        const bpms = timing.tempos.map((t) => +t.bpm.toFixed(1));
        detail =
          rate === 1
            ? ""
            : " · " +
              (Math.min(...bpms) === Math.max(...bpms)
                ? ""
                : Math.min(...bpms) + "–" + Math.max(...bpms) + " BPM · ") +
              (duration / rate).toFixed(1) +
              " s" + (visible ? " · Est. " +
                (estimateDifficulty(chart, timing).estimate?.toFixed(1) ?? "—") : "");
      }
      const value =
        +(tempoAtTime(grid, now).bpm * rate).toFixed(2) + " BPM" + detail;
      if (info.textContent !== value) info.textContent = value;
    },
  };
}
