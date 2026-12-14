import { fingerprint } from "./project.ts";
import {
  accept,
  missingVisual,
  slots,
  supported,
  visualLimit,
  type Slot,
  type Visuals,
} from "./visuals.ts";

// The MP3 is the only clock and soundtrack. Redraws also cover seeks,
// loop wraps, pauses, preview speed changes and partial recording takes.
export function backdrop(
  stage: HTMLElement,
  bannerHost: HTMLElement,
  v: Visuals,
  warn: (text: string) => void,
) {
  const urls: string[] = [];
  function source(key: Slot) {
    const file = v[key]?.file;
    if (!file) return;
    const url = URL.createObjectURL(file);
    urls.push(url);
    return url;
  }
  const banner = source("banner"),
    background = source("background"),
    movie = source("movie");
  const art = new Image();
  if (banner) {
    art.src = banner;
    art.alt = "Song banner";
    art.className = "song-banner";
    bannerHost.prepend(art);
  }
  const layer = document.createElement("div");
  layer.className = "song-backdrop";
  layer.setAttribute("aria-hidden", "true");
  if (background || movie) stage.prepend(layer);
  if (background) {
    const still = new Image();
    still.src = background;
    layer.append(still);
  }
  const video = document.createElement("video");
  let failed = false,
    pending = false;
  if (movie) {
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.hidden = true;
    video.onerror = () => {
      failed = true;
      video.hidden = true;
      warn(
        "This browser can’t preview the video. The original file will still be exported. Try an H.264 MP4 for preview.",
      );
    };
    layer.append(video);
    video.src = movie;
  }
  function sync(now: number, playing: boolean, rate: number) {
    if (!movie || failed) return;
    const speed = v.rate ?? 1;
    const target = (now - (v.start ?? 0)) * speed;
    const show =
      target >= 0 &&
      now < (v.end ?? Infinity) &&
      (!Number.isFinite(video.duration) || target < video.duration);
    video.hidden = !show;
    if ((!show || !playing) && !video.paused) video.pause();
    if (!show) return;
    const nextRate = rate * speed;
    if (video.playbackRate !== nextRate) video.playbackRate = nextRate;
    if (Math.abs(video.currentTime - target) > (playing ? 0.12 : 0.01))
      video.currentTime = target;
    if (playing && video.paused && !pending) {
      pending = true;
      void video
        .play()
        .catch((error) => {
          if (error.name !== "AbortError" && !failed) {
            failed = true;
            warn(
              "Video preview is unavailable. The movie will still be exported.",
            );
          }
        })
        .finally(() => (pending = false));
    }
  }
  return {
    sync,
    dispose() {
      failed = true;
      video.onerror = null;
      video.pause();
      video.removeAttribute("src");
      if (movie) video.load();
      layer.remove();
      art.remove();
      urls.forEach((url) => URL.revokeObjectURL(url));
    },
  };
}

export function visualEditor(
  initial: Visuals | undefined,
  duration: number,
  position: () => number,
  redraw: () => void,
) {
  const v: Visuals = structuredClone(initial ?? {});
  const panel = document.querySelector<HTMLDetailsElement>("#visuals")!;
  const rows = panel.querySelector<HTMLElement>(".visual-list")!;
  const timing = panel.querySelector<HTMLElement>(".movie-timing")!;
  const status = panel.querySelector<HTMLElement>("[role=status]")!;
  const summary = panel.querySelector("summary")!;
  const start = panel.querySelector<HTMLInputElement>("#movie-start")!;
  const end = panel.querySelector<HTMLInputElement>("#movie-end")!;
  const here = panel.querySelector<HTMLButtonElement>("#movie-here")!;
  const labels = { banner: "Banner", background: "Background", movie: "Video" };
  const hints = {
    banner: "Song selection · PNG or JPEG",
    background: "Behind the arrows · PNG or JPEG",
    movie: "Muted · MP4, WebM or MPG",
  };
  let view: ReturnType<typeof backdrop> | undefined;
  let disposed = false;
  const busy = new Set<Slot>();
  let videoWarning = "";
  const warn = (message: string) => {
    status.textContent = message || videoWarning;
  };
  panel.open = !!missingVisual(v);
  function render() {
    view?.dispose();
    videoWarning = "";
    view = backdrop(
      document.querySelector("#editor .scope")!,
      document.querySelector("#editor .song-card")!,
      v,
      (message) => {
        videoWarning = message;
        warn(message);
      },
    );
    const count = slots.filter((key) => v[key]).length;
    summary.textContent =
      "Pictures & video" +
      (count ? " · " + count : "") +
      (missingVisual(v) ? " · Reconnect" : "");
    rows.replaceChildren();
    for (const slot of slots) {
      const item = v[slot];
      const row = document.createElement("div");
      row.className = "visual-row";
      const info = document.createElement("div"),
        label = document.createElement("strong"),
        detail = document.createElement("small");
      label.textContent = labels[slot];
      detail.textContent = item
        ? (item.file ? "" : "Missing · ") + item.name
        : hints[slot];
      info.append(label, detail);
      const file = document.createElement("input");
      file.type = "file";
      file.accept = accept(slot);
      file.hidden = true;
      file.id = "visual-" + slot;
      const choose = document.createElement("button");
      choose.type = "button";
      choose.textContent = busy.has(slot)
        ? "Reading…"
        : item
          ? item.file
            ? "Replace"
            : "Relink"
          : "Add";
      choose.setAttribute(
        "aria-label",
        choose.textContent + " " + labels[slot].toLowerCase(),
      );
      choose.disabled = busy.has(slot);
      choose.onclick = () => file.click();
      file.onchange = async () => {
        const picked = file.files?.[0];
        file.value = "";
        if (!picked) return;
        busy.add(slot);
        row
          .querySelectorAll("button")
          .forEach((button) => (button.disabled = true));
        choose.textContent = "Reading…";
        warn("");
        try {
          if (
            !supported(slot, picked.name) ||
            !picked.size ||
            picked.size > visualLimit(slot)
          )
            throw new Error(
              "Choose " +
                accept(slot) +
                " up to " +
                visualLimit(slot) / 1048576 +
                " MB.",
            );
          const data = await picked.arrayBuffer();
          if (slot !== "movie") {
            const image = await createImageBitmap(picked).catch(
              () => undefined,
            );
            if (!image) throw new Error("Choose a readable PNG or JPEG.");
            image.close();
          } else {
            const bytes = new Uint8Array(data);
            const header = Array.from(bytes.slice(0, 4)).join(",");
            if (
              String.fromCharCode(...bytes.slice(4, 8)) !== "ftyp" &&
              header !== "26,69,223,163" &&
              header !== "0,0,1,186" &&
              header !== "0,0,1,179"
            )
              throw new Error("Choose an MP4, WebM or MPEG video.");
          }
          const sha256 = await fingerprint(data);
          if (disposed) return;
          if (item && !item.file && item.sha256 !== sha256)
            throw new Error(
              "That file does not match. Remove the missing visual first to replace it.",
            );
          v[slot] = { name: picked.name, sha256, file: picked };
          status.textContent = "";
        } catch (error) {
          if (!disposed) warn((error as Error).message);
        } finally {
          busy.delete(slot);
          if (!disposed) {
            render();
            redraw();
          }
        }
      };
      row.append(info, file, choose);
      if (item) {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "×";
        remove.setAttribute(
          "aria-label",
          "Remove " + labels[slot].toLowerCase(),
        );
        remove.disabled = busy.has(slot);
        remove.onclick = () => {
          delete v[slot];
          if (slot === "movie") {
            delete v.start;
            delete v.end;
          }
          status.textContent = "";
          render();
          redraw();
        };
        row.append(remove);
      }
      rows.append(row);
    }
    timing.hidden = !v.movie;
    start.value = String(v.start ?? 0);
    end.value = v.end === undefined ? "" : String(v.end);
    end.placeholder = "Song end";
    start.max = end.max = String(duration);
  }
  function update() {
    const from = start.valueAsNumber,
      to = end.value === "" ? duration : end.valueAsNumber;
    if (!(from >= 0 && from < to && to <= duration) || end.validity.badInput) {
      warn("Choose a start before the end, both within the song.");
      start.value = String(v.start ?? 0);
      end.value = String(v.end ?? "");
      return;
    }
    v.start = from;
    if (end.value === "") delete v.end;
    else v.end = to;
    warn("");
    redraw();
  }
  start.onchange = end.onchange = update;
  here.onclick = () => {
    start.value = String(+position().toFixed(3));
    update();
  };
  warn("");
  render();
  return {
    get busy() {
      return !!busy.size;
    },
    get value() {
      return slots.some((s) => v[s]) ? v : undefined;
    },
    sync(now: number, playing: boolean, rate: number) {
      view?.sync(now, playing, rate);
    },
    dispose() {
      disposed = true;
      view?.dispose();
      rows.replaceChildren();
      start.onchange = end.onchange = here.onclick = null;
    },
  };
}
