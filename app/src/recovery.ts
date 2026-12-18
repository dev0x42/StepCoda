import { readProject, serializeProject, type Project } from "./project.ts";

const prefix = "stepcoda.recovery.v1.";
const unavailable = "Local recovery unavailable. Use Save project to keep your changes.";

interface Entry {
  key: string;
  raw: string;
  saved: number;
  project?: Project;
}

// Keep independent edits of the same recording separate. A successful restore
// resumes that snapshot only while another tab hasn't changed or discarded it.
function readEntry(key: string, raw: string): Entry {
  try {
    const { saved, data } = JSON.parse(raw);
    if (Number.isFinite(saved) && typeof data === "string")
      return { key, raw, saved, project: readProject(data) };
  } catch {
    // Keep a damaged entry available for explicit removal.
  }
  return { key, raw, saved: 0 };
}

export function recoveryControls(restore: (project: Project) => void) {
  const panel = document.getElementById("recovery")!;
  const list = panel.querySelector("select")!;
  const [resume, discard] = panel.querySelectorAll("button");
  const message = panel.querySelector("p")!;
  const status = document.getElementById("autosave-status")!;
  const enabled = document.getElementById("autosave") as HTMLInputElement;
  const restored = new WeakMap<Project, Entry>();
  let entries: Entry[] = [];

  function refresh() {
    entries = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith(prefix)) continue;
        const raw = localStorage.getItem(key);
        if (raw !== null) entries.push(readEntry(key, raw));
      }
      entries.sort((a, b) => b.saved - a.saved);
      list.replaceChildren(...entries.map(({ project, saved }) =>
        new Option(project
          ? (project.metadata.title || project.source.name) + " · " + new Date(saved).toLocaleString()
          : "Unreadable local snapshot")
      ));
      resume.disabled = !entries[0]?.project;
      message.textContent = "Recovery includes song data only. Keep your original media.";
    } catch {
      entries = [];
    }
    panel.hidden = !entries.length;
  }
  list.onchange = () => {
    resume.disabled = !entries[list.selectedIndex]?.project;
  };
  resume.onclick = () => {
    const entry = entries[list.selectedIndex];
    if (!entry?.project) return;
    restored.set(entry.project, entry);
    restore(entry.project);
  };
  discard.onclick = () => {
    const entry = entries[list.selectedIndex];
    if (!entry) return;
    try {
      if (localStorage.getItem(entry.key) === entry.raw)
        localStorage.removeItem(entry.key);
      refresh();
    } catch {
      message.textContent = "This browser could not remove the local snapshot.";
    }
  };
  refresh();
  window.addEventListener("storage", (event) => {
    if (document.getElementById("editor")!.hidden &&
        (event.key === null || event.key.startsWith(prefix))) refresh();
  });

  function start(original: Project | undefined, read: () => Project | undefined) {
    panel.hidden = true;
    entries = [];
    const entry = original && restored.get(original);
    let key = entry?.key;
    let last = entry?.raw ?? null;
    let timer: number | undefined;
    const events = new AbortController();
    const { signal } = events;
    // Seeking and changing the selected meter alone are not new work.
    const content = (p: Project) =>
      serializeProject({ ...p, selected: 0, position: 0 });
    const initial = read();
    let prior = initial && content(initial);
    enabled.disabled = !initial;
    enabled.checked = !!initial;
    status.textContent = entry ? "Local snapshot restored." :
      initial ? "Changes stay in this browser without media." : unavailable;
    try {
      localStorage.getItem(prefix);
    } catch {
      status.textContent = unavailable;
    }
    function flush() {
      clearTimeout(timer);
      timer = undefined;
      if (!enabled.checked) return;
      try {
        const project = read();
        if (!project) return;
        const next = content(project);
        if (next === prior) return;
        const data = serializeProject(project);
        // Never overwrite a usable snapshot with an unreadable draft.
        readProject(data);
        key ??= prefix + crypto.randomUUID();
        if (localStorage.getItem(key) !== last) {
          status.textContent = "Snapshot changed in another tab. Use Save project.";
          return;
        }
        const saved = Date.now();
        const raw = JSON.stringify({ saved, data });
        localStorage.setItem(key, raw);
        prior = next;
        last = raw;
        status.textContent = "Saved locally at " + new Date(saved).toLocaleTimeString() + ".";
      } catch {
        status.textContent = unavailable;
      }
    }
    function changed() {
      if (!enabled.checked) return;
      clearTimeout(timer);
      timer = window.setTimeout(flush, 400);
    }
    enabled.onchange = () => {
      if (enabled.checked) {
        status.textContent = "Local recovery on.";
        flush();
      } else {
        clearTimeout(timer);
        status.textContent = "Local recovery paused. Existing snapshots stay in this browser.";
      }
    };
    window.addEventListener("pagehide", flush, { signal });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) flush();
    }, { signal });
    return {
      changed,
      flush,
      dispose() {
        flush();
        events.abort();
        enabled.onchange = null;
      },
    };
  }
  return { start, refresh };
}
