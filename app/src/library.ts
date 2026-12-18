import { recordingPattern, recordingMime } from "./recording.ts";
import { slots, visualLimit, type Visuals } from "./visuals.ts";
import "./library.css";
import {
  beginFileRead,
  canReplaceSong,
  loadTrack,
  pauseSong,
  requestAudio,
} from "./editor.ts";
import { fingerprint, maxProjectBytes, readProject } from "./project.ts";
import { readPack, source, type Pack } from "./pack.ts";
import { readScore, readZip, zipSongs } from "./readZip.ts";

const endpoint = "/__ddr_songs";
const mb = 1024 * 1024;
interface Item {
  path: string;
  read: (signal: AbortSignal) => Promise<File>;
}
type Preview = ReturnType<typeof readZip>;
type Row = {
  title: string;
  folder: string;
  action: string;
  open: (signal: AbortSignal) => Promise<void>;
};
const filename = (path: string) => path.split("/").at(-1)!;
const directory = (path: string) => path.slice(0, path.lastIndexOf("/") + 1);
const sameName = (a: string, b: string) =>
  a.normalize().toLowerCase() === b.normalize().toLowerCase();
const element = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;

async function request(path: string, signal: AbortSignal) {
  const response = await fetch(path, {
    signal,
    headers: { "X-DDR-Library": "1" },
    cache: "no-store",
  });
  if (Number(response.headers.get("content-length")) > 512 * mb) {
    await response.body?.cancel();
    throw new Error("Extract large packs into Songs and open their SSC files.");
  }
  if (!response.ok)
    throw new Error(
      "File unavailable. Refresh the library or choose a folder.",
    );
  return response;
}

async function localSongs(signal: AbortSignal): Promise<Item[]> {
  const response = await request(endpoint, signal);
  if (!response.headers.get("content-type")?.includes("application/json"))
    return [];
  const index: { id: string; path: string }[] = await response.json();
  return index.map(({ id, path }) => ({
    path,
    async read(signal) {
      const response = await request(endpoint + "/" + id, signal);
      return new File([await response.blob()], filename(path), {
        type: recordingPattern.test(path) ? recordingMime(path) : "application/octet-stream",
      });
    },
  }));
}

export function initLibrary(
  preview: (song: Preview) => void,
  replacePack: (pack: Pack) => void,
) {
  const dialog = element<HTMLDialogElement>("library");
  const search = element<HTMLInputElement>("library-search");
  const status = element("library-status"),
    list = element("library-list"),
    help = element("library-help");
  const folder = element<HTMLInputElement>("library-folder");
  const refresh = element<HTMLButtonElement>("library-refresh"),
    back = element<HTMLButtonElement>("library-back"),
    pick = element<HTMLButtonElement>("library-pick");
  let files: Item[] = [],
    rows: Row[] = [],
    operation: AbortController | undefined;
  let picked = false;
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
  function render() {
    const query = search.value.trim().toLowerCase().normalize();
    const found = rows.filter((r) =>
      [r.title, r.folder, r.action]
        .join(" ")
        .normalize()
        .toLowerCase()
        .includes(query),
    );
    const buttons = found.map((row) => {
      const li = document.createElement("li"),
        button = document.createElement("button"),
        text = document.createElement("span"),
        sub = document.createElement("small"),
        action = document.createElement("span");
      text.textContent = row.title;
      sub.textContent = row.folder;
      if (row.folder) text.append(sub);
      action.textContent = row.action;
      button.append(text, action);
      button.onclick = () => run("Opening " + row.title + "…", row.open);
      li.append(button);
      return li;
    });
    list.replaceChildren(...buttons);
    status.textContent = found.length
      ? found.length + (found.length === 1 ? " item" : " items")
      : query
        ? "No matches. Try a different name."
        : "No songs found. Add audio, projects or exported ZIPs.";
  }
  function busy(value: boolean) {
    list.inert = value;
    for (const field of [refresh, back, pick, search]) field.disabled = value;
  }
  async function run(label: string, task: Row["open"]) {
    operation?.abort();
    const current = (operation = new AbortController());
    status.textContent = label;
    busy(true);
    try {
      await task(current.signal);
    } catch (error) {
      if (!current.signal.aborted)
        status.textContent =
          error instanceof Error ? error.message : "Unable to open this file.";
    } finally {
      if (current === operation) {
        busy(false);
        if (dialog.open) search.focus();
      }
    }
  }
  function finish(signal: AbortSignal, replacing = true) {
    signal.throwIfAborted();
    if (replacing && !canReplaceSong())
      throw new Error("Your current song is still open.");
    dialog.close();
  }
  // Prefer neighbours. A matching filename alone cannot identify a recording.
  async function match(
    path: string,
    source: { name: string; sha256: string },
    signal: AbortSignal,
  ) {
    const candidates = files.filter((f) =>
      sameName(filename(f.path), source.name),
    );
    const nearby = (f: Item) => Number(directory(f.path) === directory(path));
    for (const item of candidates.sort((a, b) => nearby(b) - nearby(a))) {
      const file = await item.read(signal);
      const hash = await fingerprint(await file.arrayBuffer());
      signal.throwIfAborted();
      if (hash === source.sha256) return file;
    }
  }
  async function linkVisuals(
    path: string,
    visuals: Visuals | undefined,
    signal: AbortSignal,
  ) {
    for (const key of slots) {
      const item = visuals?.[key];
      if (item) item.file = await match(path, item, signal);
    }
  }
  function showZip(data: Uint8Array, path: string, signal: AbortSignal) {
    let scores: string[];
    try {
      scores = zipSongs(data);
    } catch {
      throw new Error(
        "Choose a StepCoda song or pack ZIP with SM or SSC and matching audio.",
      );
    }
    const play = (name: string, signal: AbortSignal) => {
      const song = readZip(data, name);
      finish(signal);
      preview(song);
    };
    if (scores.length === 1) return play(scores[0], signal);
    rows = scores.map((name) => ({
      title: directory(name).split("/").at(-2) || filename(name),
      folder: filename(path),
      action: "Preview",
      open: async (signal) => play(name, signal),
    }));
    back.hidden = false;
    search.value = "";
    help.textContent =
      "Choose a song from " + filename(path) + ". Preview starts muted.";
    render();
  }
  async function open(item: Item, signal: AbortSignal) {
    const { path } = item;
    const file = await item.read(signal);
    signal.throwIfAborted();
    if (/\.zip$/i.test(path)) {
      if (file.size > 512 * mb)
        throw new Error(
          "Extract large packs into Songs and open their SSC files.",
        );
      const data = new Uint8Array(await file.arrayBuffer());
      signal.throwIfAborted();
      showZip(data, path, signal);
    } else if (/\.(sm|ssc)$/i.test(path)) {
      if (file.size > 4 * mb) throw new Error("Choose a chart up to 4 MB.");
      const song = readScore(await file.text());
      const { music } = song;
      const audio = files.find((f) =>
        sameName(f.path, directory(path) + music),
      );
      if (!audio)
        throw new Error("Place " + music + " next to this chart and refresh.");
      const audioFile = await audio.read(signal);
      if (audioFile.size > 100 * mb)
        throw new Error("Choose a recording up to 100 MB.");
      const bytes = new Uint8Array(await audioFile.arrayBuffer());
      for (const key of slots) {
        const ref = song.visuals[key];
        if (!ref) continue;
        const item = files.find((f) =>
          sameName(f.path, directory(path) + ref.name),
        );
        if (item) {
          const file = await item.read(signal);
          if (file.size <= visualLimit(key)) ref.file = file;
        }
      }
      finish(signal);
      preview({ ...song, audio: bytes });
    } else if (/\.ddrpack\.json$/i.test(path)) {
      const pack = readPack(await file.text());
      const linked = new Map<string, File>();
      for (const [i, entry] of pack.entries.entries()) {
        signal.throwIfAborted();
        status.textContent =
          "Matching audio · " + (i + 1) + " of " + pack.entries.length;
        await linkVisuals(path, entry.project?.visuals, signal);
        const ref = source(entry);
        entry.file = linked.get(ref.sha256) ?? (await match(path, ref, signal));
        if (entry.file) linked.set(ref.sha256, entry.file);
      }
      finish(signal, false);
      replacePack(pack);
    } else if (/\.ddr\.json$/i.test(path)) {
      if (file.size > maxProjectBytes)
        throw new Error("Choose a project up to 16 MB.");
      const project = readProject(await file.text());
      await linkVisuals(path, project.visuals, signal);
      const audioFile = await match(path, project.source, signal);
      finish(signal);
      if (audioFile) {
        if (await loadTrack(audioFile, project))
          element("source-label").textContent =
            "Project · " + file.name.replace(/\.ddr\.json$/i, "");
      } else requestAudio(project);
    } else {
      finish(signal);
      void loadTrack(file);
    }
  }
  function showFiles() {
    back.hidden = true;
    help.textContent = picked
      ? "Browsing the selected folder for this session. Choose it again to rescan."
      : local
        ? "Drop songs or packs into Songs beside package.json, then refresh. Subfolders are included."
        : "Choose a folder on this device to browse songs and packs.";
    refresh.hidden = !local;
    refresh.textContent = picked ? "Use Songs" : "Refresh";
    rows = files
      .filter((f) => /\.(mp3|ogg|wav|sm|ssc|zip|ddr(pack)?\.json)$/i.test(f.path))
      .map((item) => {
        const name = filename(item.path);
        const action = /\.ddrpack\.json$/i.test(name)
          ? "Edit pack"
          : /\.ddr\.json$/i.test(name)
            ? "Edit song"
            : recordingPattern.test(name)
              ? "Generate"
              : /\.(sm|ssc)$/i.test(name)
                ? "Preview"
                : "Open ZIP";
        const title = /^(music|song)\.(mp3|ogg|wav|sm|ssc)$/i.test(name)
          ? (item.path.split("/").at(-2) ?? name)
          : name.replace(/\.(ddr(pack)?\.json|mp3|ogg|wav|sm|ssc|zip)$/i, "");
        return {
          title,
          folder: directory(item.path).slice(0, -1),
          action,
          open: (signal: AbortSignal) => open(item, signal),
        };
      })
      .sort(
        (a, b) =>
          Number(a.action === "Generate") - Number(b.action === "Generate") ||
          a.title.localeCompare(b.title, undefined, { numeric: true }),
      );
    render();
  }
  function scan() {
    search.value = "";
    run("Checking Songs…", async (signal) => {
      const items = await localSongs(signal);
      signal.throwIfAborted();
      picked = false;
      files = items;
      showFiles();
    });
  }
  element("open-library").onclick = () => {
    beginFileRead();
    pauseSong();
    dialog.showModal();
    search.value = "";
    if (picked || !local) showFiles();
    else scan();
  };
  search.oninput = render;
  element("library-close").onclick = () => dialog.close();
  dialog.onclose = () => {
    operation?.abort();
    operation = undefined;
    busy(false);
    rows = [];
    list.replaceChildren();
  };
  refresh.onclick = scan;
  back.onclick = () => {
    search.value = "";
    showFiles();
    search.focus();
  };
  pick.onclick = () => folder.click();
  folder.onchange = () => {
    const selection = Array.from(folder.files ?? []);
    folder.value = "";
    if (!selection.length) return;
    files = selection
      .filter(
        (f) =>
          /\.(mp3|ogg|wav|sm|ssc|zip|ddr(pack)?\.json|png|jpe?g|mp4|webm|mpe?g)$/i.test(
            f.name,
          ) &&
          !f.webkitRelativePath
            .split("/")
            .some((p) => p.startsWith(".") || p === "__MACOSX"),
      )
      .map((file) => ({
        path: file.webkitRelativePath,
        read: async () => file,
      }));
    picked = true;
    search.value = "";
    showFiles();
    search.focus();
  };
}
