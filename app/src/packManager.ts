import "./packs.css";
import { slots, missingVisual } from "./visuals.ts";
import { decodeTrack } from "./audio.ts";
import {
  beginFileRead,
  closeSong,
  loadMP3,
  pauseSong,
  songSnapshot,
  type SongSnapshot,
} from "./editor.ts";
import { downloadFile } from "./export.ts";
import {
  batchProject,
  linkAudio,
  packLayout,
  packZip,
  readPack,
  savePack,
  source,
  type Choices,
  type Entry,
  type Pack,
} from "./pack.ts";
import {
  fingerprint,
  maxProjectBytes,
  readProject,
  serializeProject,
} from "./project.ts";
import { patternControls } from "./preferences.ts";

const get = (id: string) => document.getElementById(id)!;
const button = (id: string) => get(id) as HTMLButtonElement;
const input = (id: string) => get(id) as HTMLInputElement;
const info = (text: string) => {
  get("pack-status").textContent = text;
};
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Unable to complete this action.";
const fileId = () => crypto.randomUUID();
const empty = (): Pack => ({ name: "", entries: [] });

export function initPacks() {
  const panel = get("pack"),
    workspace = get("single-workspace"),
    link = button("song-packs");
  const name = input("pack-name"),
    list = get("pack-list"),
    add = button("add-to-pack");
  const dialog = get("leave-pack-song") as HTMLDialogElement;
  let pack = empty(),
    dirty = false;
  let removed: { entry: Entry; index: number }[] = [];
  let editing: Entry | undefined,
    original = "",
    standalone: SongSnapshot | undefined;
  let priorTitle = "",
    priorDemo = true;
  let focusAfter = false;
  let operation: AbortController | undefined, processing: Entry | undefined;
  const failures = new Map<string, string>();
  const focusEntry = (id?: string) => {
    const index = pack.entries.findIndex((e) => e.id === id);
    const target = list.children[index]?.querySelector<HTMLButtonElement>(
      "button:not(:disabled)",
    );
    (target ?? button("add-mp3s")).focus();
  };
  function mark() {
    dirty = true;
    get("pack-dirty").textContent = "Unsaved changes";
  }
  function renderSummary() {
    const layout = packLayout(pack);
    const { root, rows, count, bytes, ready } = layout;
    const problems = rows.filter((row) => row.problem).length;
    const missing = rows.filter((row) => !row.entry.file).length;
    get("pack-totals").textContent =
      rows.length +
      " song" +
      (rows.length === 1 ? "" : "s") +
      " · " +
      count +
      " chart" +
      (count === 1 ? "" : "s");
    get("pack-ready").textContent = !root
      ? "Enter a pack name to export."
      : !rows.length
        ? "Add your first song."
        : problems
          ? problems +
            " song" +
            (problems === 1 ? " needs" : "s need") +
            " attention before export."
          : "Ready · About " + (bytes / 1048576).toFixed(1) + " MB";
    button("download-pack").disabled = !ready || !!operation;
    button("save-pack").disabled = !root || !!operation;
    get("pack-root").textContent = (root || "Your pack") + "/";
    get("pack-paths").replaceChildren(
      ...rows.map(({ folder }) => {
        const item = document.createElement("li");
        item.textContent = folder + "/";
        return item;
      }),
    );
    const missingArt = rows.filter((r) =>
      missingVisual(r.entry.project?.visuals),
    ).length;
    get("pack-relink").hidden = !missing && !missingArt;
    button("link-mp3s").textContent = missingArt ? "Link files" : "Link MP3s";
    get("pack-missing").textContent =
      missing +
      " missing MP3" +
      (missing === 1 ? "" : "s") +
      (missingArt ? " · " + missingArt + " with missing visuals" : "") +
      ". Select the originals together in any order.";
    get("pack-empty").hidden = !!rows.length;
    return layout;
  }
  function render() {
    const busy = !!operation;
    link.disabled = busy;
    name.disabled = busy;
    get("pack-cancel").hidden = !busy;
    get("pack-undo").hidden = !removed.length || busy;
    for (const id of [
      "new-pack",
      "open-pack",
      "add-mp3s",
      "add-projects",
      "link-mp3s",
    ])
      button(id).disabled = busy;
    const { rows } = renderSummary();
    list.replaceChildren(
      ...rows.map(({ entry, problem }, index) => {
        const p = entry.project;
        const row = document.createElement("li");
        if (entry.id === pack.selected) row.className = "selected";
        const fields = document.createElement("div");
        fields.className = "pack-track";
        const title = document.createElement("h3");
        title.textContent =
          (p?.metadata.title || source(entry).name) +
          (p?.exportPercent ? " · Export at " + p.exportPercent + "%" : "");
        const meta = document.createElement("p");
        const meters =
          p?.draft?.meters ??
          p?.accepted?.charts.map((c) => c.meter) ??
          entry.job?.meters ??
          [];
        meta.textContent = [
          p?.visuals ? slots.filter((s) => p.visuals?.[s]).join(", ") : "",
          p?.metadata.artist,
          meters.length ? "Meters " + meters.join(", ") : "Choose meters",
          p?.accepted?.charts.some((c) => c.edited) ? "Edited" : "",
          p?.bookmarks?.length
            ? p.bookmarks.length +
              (p.bookmarks.length === 1 ? " bookmark" : " bookmarks")
            : "",
        ]
          .filter(Boolean)
          .join(" · ");
        const status = document.createElement("strong");
        status.textContent =
          processing === entry
            ? "Processing…"
            : (failures.get(entry.id) ?? (problem || "Ready"));
        if (!problem && !failures.has(entry.id)) status.className = "ready";
        if (!entry.file && p) status.textContent += " · " + p.source.name;
        fields.append(title, meta, status);
        const actions = document.createElement("div");
        actions.className = "pack-actions";
        function action(
          label: string,
          fn: () => void,
          disabled = false,
          description?: string,
        ) {
          const b = document.createElement("button");
          b.textContent = label;
          if (description)
            b.setAttribute("aria-label", description + " " + title.textContent);
          b.disabled = disabled;
          b.onclick = fn;
          actions.append(b);
          return b;
        }
        if (!entry.file)
          action("Link audio", () => input("pack-links").click(), busy);
        else if (entry.job)
          action(
            "Retry",
            () => run((signal) => generate([entry], signal)),
            busy,
          );
        else {
          action(problem ? "Review" : "Edit", () => edit(entry), busy);
          if (p?.accepted?.failed.length && !p.draft)
            action(
              "Use available",
              () => {
                const set = p.accepted!;
                set.meters = set.charts
                  .map((c) => c.meter)
                  .sort((a, b) => a - b);
                set.failed = [];
                mark();
                render();
                focusEntry(entry.id);
              },
              busy,
            );
        }
        action("↑", () => move(index, -1), busy || index === 0, "Move up");
        action(
          "↓",
          () => move(index, 1),
          busy || index === rows.length - 1,
          "Move down",
        );
        action(
          "Remove",
          () => {
            removed.push({ entry, index });
            pack.entries.splice(index, 1);
            if (pack.selected === entry.id)
              pack.selected =
                pack.entries[index]?.id ?? pack.entries.at(-1)?.id;
            mark();
            render();
            info("Removed " + title.textContent + ".");
            if (operation) button("pack-cancel").focus();
            else button("pack-undo").focus();
          },
          busy && !processing,
          "Remove",
        ).className = "remove";
        row.append(fields, actions);
        return row;
      }),
    );
  }
  function move(index: number, delta: number) {
    const [entry] = pack.entries.splice(index, 1);
    pack.entries.splice(index + delta, 0, entry);
    pack.selected = entry.id;
    mark();
    render();
    focusEntry(entry.id);
  }
  button("pack-undo").onclick = () => {
    const last = removed.pop();
    if (!last) return;
    pack.entries.splice(last.index, 0, last.entry);
    pack.selected = last.entry.id;
    mark();
    render();
    info("Song restored.");
    focusEntry(last.entry.id);
  };
  name.oninput = () => {
    pack.name = name.value;
    mark();
    renderSummary();
  };
  function openList() {
    workspace.hidden = true;
    panel.hidden = false;
    link.textContent = "Back to song";
    get("single-actions").hidden = false;
    get("in-pack").hidden = true;
    add.textContent = "Add to pack";
    name.value = pack.name;
    render();
    if (operation) focusAfter = true;
    else if (!pack.name) name.focus();
    else focusEntry(pack.selected);
  }
  function showSong() {
    workspace.hidden = false;
    panel.hidden = true;
    link.textContent = editing
      ? "Back to pack"
      : pack.entries.length
        ? "Song Packs (" + pack.entries.length + ")"
        : "Song Packs";
    get("single-actions").hidden = !!editing;
    get("in-pack").hidden = !editing;
    get("in-pack").textContent = pack.name || "Untitled pack";
    add.textContent = editing ? "Update pack song" : "Add to pack";
    get(get("editor").hidden ? "preview-title" : "track").focus();
  }
  function enter() {
    beginFileRead();
    pauseSong();
    priorTitle = get("title").textContent!;
    priorDemo = button("demo").hidden;
    info("");
    openList();
  }
  function leaveList() {
    if (!standalone) {
      showSong();
      return;
    }
    const saved = standalone;
    run(async (signal) => {
      info("Returning to " + saved.project.metadata.title + "…");
      if (!(await loadMP3(saved.file, saved.project, signal)))
        throw new Error(
          get("failure").textContent || "Could not restore the song.",
        );
      standalone = undefined;
      showSong();
    });
  }
  function edit(entry: Entry) {
    if (!entry.file || !entry.project) return;
    let saved: SongSnapshot | undefined;
    if (!get("editor").hidden) {
      const snapshot = songSnapshot();
      if (!snapshot) {
        info(
          "Return to your song and resolve its comparison before opening a pack song.",
        );
        return;
      }
      saved = snapshot;
    }
    run(async (signal) => {
      info("Opening " + entry.project!.metadata.title + "…");
      if (
        !(await loadMP3(entry.file!, structuredClone(entry.project!), signal))
      )
        throw new Error(
          get("failure").textContent || "Unable to open that recording.",
        );
      if (saved) standalone = saved;
      editing = entry;
      pack.selected = entry.id;
      original = serializeProject(songSnapshot()!.project);
      showSong();
    });
  }
  function finishEdit(update: boolean) {
    if (!editing) return;
    if (update) {
      const saved = songSnapshot();
      if (!saved) return;
      pack.entries[pack.entries.indexOf(editing)] = {
        id: editing.id,
        ...saved,
      };
      mark();
    }
    editing = undefined;
    closeSong();
    get("title").textContent = priorTitle;
    button("demo").hidden = priorDemo;
    openList();
    info(
      update ? "Song updated. Save the pack project to keep your changes." : "",
    );
  }
  link.onclick = () => {
    if (!panel.hidden) return leaveList();
    if (!editing) return enter();
    pauseSong();
    const saved = songSnapshot();
    if (
      saved &&
      !missingVisual(editing.project?.visuals) &&
      serializeProject(saved.project) === original
    )
      return finishEdit(false);
    button("confirm-update").disabled = !saved;
    get("leave-help").textContent = saved
      ? "Update the pack entry, discard this session’s changes or stay in the editor."
      : "Keep or discard the comparison in the editor before updating the pack.";
    dialog.returnValue = "stay";
    dialog.showModal();
  };
  dialog.onclose = () => {
    if (dialog.returnValue === "update" || dialog.returnValue === "discard")
      finishEdit(dialog.returnValue === "update");
  };
  function duplicate(hash: string) {
    const match = pack.entries.find((e) => source(e).sha256 === hash);
    return (
      !!match &&
      !confirm(
        "This recording already appears as “" +
          (match.project?.metadata.title || source(match).name) +
          "”. Add another version?",
      )
    );
  }
  function append(entry: Entry) {
    pack.entries.push(entry);
    pack.selected = entry.id;
    mark();
  }
  add.onclick = () => {
    pauseSong();
    if (editing) return finishEdit(true);
    const snapshot = songSnapshot();
    if (!snapshot || duplicate(snapshot.project.source.sha256)) return;
    append({ id: fileId(), ...snapshot });
    enter();
  };
  function replace(next: Pack) {
    if (
      dirty &&
      !confirm(
        "Discard unsaved pack changes? Cancel to save your current pack first.",
      )
    )
      return;
    if (panel.hidden) enter();
    pack = next;
    dirty = false;
    removed = [];
    failures.clear();
    get("pack-dirty").textContent = "";
    info("");
    openList();
  }
  button("new-pack").onclick = () => replace(empty());
  window.addEventListener("beforeunload", (e) => {
    if (dirty || editing || operation) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  async function run(task: (signal: AbortSignal) => Promise<void>) {
    if (operation) return;
    if (!crypto.subtle) {
      info("Use localhost or HTTPS for song packs.");
      return;
    }
    operation = new AbortController();
    const signal = operation.signal;
    info("");
    render();
    try {
      await task(signal);
    } catch (error) {
      info(
        signal.aborted
          ? "Cancelled. Completed songs are still in the pack."
          : errorText(error),
      );
    } finally {
      operation = undefined;
      processing = undefined;
      render();
      if (
        !panel.hidden &&
        (focusAfter || document.activeElement === document.body)
      ) {
        if (!pack.name) name.focus();
        else focusEntry(pack.selected);
      }
      focusAfter = false;
    }
  }
  button("pack-cancel").onclick = () => operation?.abort();
  function choose(
    id: string,
    control: string,
    load: (files: File[], signal: AbortSignal) => Promise<void>,
  ) {
    button(id).onclick = () => input(control).click();
    input(control).onchange = () => {
      const files = Array.from(input(control).files ?? []);
      input(control).value = "";
      if (files.length) void run((signal) => load(files, signal));
    };
  }
  choose("open-pack", "pack-file", async ([file], signal) => {
    const text = await file.text();
    signal.throwIfAborted();
    replace(readPack(text));
  });
  choose("add-projects", "pack-projects", async (files, signal) => {
    const skipped: string[] = [];
    for (const file of files) {
      try {
        if (file.size > maxProjectBytes) throw new Error();
        const p = readProject(await file.text());
        signal.throwIfAborted();
        if (duplicate(p.source.sha256)) continue;
        const audio = pack.entries.find(
          (e) => source(e).sha256 === p.source.sha256 && e.file,
        )?.file;
        append({ id: fileId(), project: p, file: audio });
      } catch {
        signal.throwIfAborted();
        skipped.push(file.name);
      }
    }
    info(
      skipped.length
        ? "Could not import " +
            skipped.join(", ") +
            ". Choose .ddr.json song projects."
        : "",
    );
  });
  choose("link-mp3s", "pack-links", async (files, signal) => {
    const unmatched: string[] = [];
    for (const [i, file] of files.entries()) {
      info("Checking file " + (i + 1) + " of " + files.length + "…");
      const hash = await fingerprint(await file.arrayBuffer());
      signal.throwIfAborted();
      let matched = linkAudio(pack.entries, file, hash);
      for (const entry of pack.entries)
        for (const key of slots) {
          const ref = entry.project?.visuals?.[key];
          if (ref?.sha256 === hash) {
            ref.file = file;
            matched++;
          }
        }
      if (!matched) unmatched.push(file.name);
    }
    info(
      unmatched.length
        ? "No match for " +
            unmatched.join(", ") +
            ". Choose the original files."
        : "Matching files linked.",
    );
  });
  const meters = get("pack-meters");
  const patterns = patternControls(optionsChanged, "pack-");
  function choices(): Choices {
    return {
      meters: Array.from(
        meters.querySelectorAll<HTMLInputElement>("input:checked"),
        (box) => +box.value,
      ),
      prefs: patterns.read(),
    };
  }
  function optionsChanged() {
    const c = choices();
    get("batch-label").textContent =
      "New MP3s · " +
      (c.meters.length ? "Meters " + c.meters.join(", ") : "Select meters") +
      " · " +
      (Object.keys(c.prefs).length ? "Custom patterns" : "Recommended");
  }
  for (let meter = 1; meter <= 10; meter++) {
    const label = document.createElement("label"),
      box = document.createElement("input");
    box.type = "checkbox";
    box.checked = meter >= 7;
    box.value = String(meter);
    label.append(box, String(meter));
    meters.append(label);
  }
  patterns.syncMeters();
  meters.onchange = optionsChanged;
  optionsChanged();
  async function generate(queue: Entry[], signal: AbortSignal) {
    for (const [i, entry] of queue.entries()) {
      signal.throwIfAborted();
      if (!entry.job || !entry.file || !pack.entries.includes(entry)) continue;
      processing = entry;
      failures.delete(entry.id);
      render();
      const progress = (msg: string) =>
        info("Song " + (i + 1) + " of " + queue.length + " · " + msg);
      try {
        const decoded = await decodeTrack(
          entry.file,
          signal,
          progress,
          undefined,
          entry.job.sha256,
        );
        signal.throwIfAborted();
        if (!pack.entries.includes(entry)) continue;
        progress("Generating charts…");
        const project = batchProject(entry.job, decoded);
        signal.throwIfAborted();
        const index = pack.entries.indexOf(entry);
        if (index >= 0) {
          pack.entries[index] = { id: entry.id, file: entry.file, project };
          mark();
        }
      } catch (e) {
        signal.throwIfAborted();
        failures.set(entry.id, errorText(e));
      }
    }
    info("Generation finished. Review any flagged songs before downloading.");
  }
  choose("add-mp3s", "pack-mp3s", async (files, signal) => {
    const options = choices();
    if (!options.meters.length) {
      get("batch-options").setAttribute("open", "");
      throw new Error("Choose at least one starting meter.");
    }
    const queue: Entry[] = [];
    const skipped: string[] = [];
    for (const [i, file] of files.entries()) {
      info("Checking recording " + (i + 1) + " of " + files.length + "…");
      let sha256;
      try {
        sha256 = await fingerprint(await file.arrayBuffer());
      } catch {
        skipped.push(file.name);
        continue;
      }
      signal.throwIfAborted();
      if (duplicate(sha256)) continue;
      const entry = {
        id: fileId(),
        file,
        job: { name: file.name, sha256, ...structuredClone(options) },
      };
      append(entry);
      queue.push(entry);
      render();
    }
    if (queue.length) await generate(queue, signal);
    else info("No songs added.");
    if (skipped.length)
      info("Could not read " + skipped.join(", ") + ". Add these files again.");
  });
  button("save-pack").onclick = () => {
    const filename = packLayout(pack).root;
    downloadFile(
      filename + ".ddrpack.json",
      new Blob([savePack(pack)], { type: "application/json" }),
    );
    dirty = false;
    get("pack-dirty").textContent = "Project downloaded";
  };
  button("download-pack").onclick = () =>
    run(async (signal) => {
      const zip = await packZip(pack, signal, info);
      signal.throwIfAborted();
      downloadFile(packLayout(pack).root + ".zip", zip);
      info(
        "Extract the ZIP into Songs. When updating, move the old pack outside Songs first to avoid leftover entries.",
      );
    });
  return replace;
}
