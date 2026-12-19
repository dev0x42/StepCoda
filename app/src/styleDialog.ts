import "./presets.css";
import { downloadFile } from "./export.ts";
import type { StyleKey } from "./patterns.ts";
import {
  exportStyle,
  importStyle,
  makePreset,
  maxStyleBytes,
  openLibrary,
  previewStyle,
  type Preset,
  type StyleSettings,
} from "./presets.ts";

const builtins = [
  {
    name: "Stamina",
    description: "Longer runs with fewer jumps and freezes.",
    prefs: { Streams: 10, Jumps: 2, Holds: 2 },
  },
  {
    name: "Jump Around",
    description: "More two-foot accents with room to land.",
    prefs: { Jumps: 9, Streams: 3, Holds: 3 },
  },
  {
    name: "Crossover Practice",
    description:
      "Alternating crossovers where the rhythm allows, from meter 7.",
    prefs: { Crossovers: 10, Jumps: 2, Holds: 2 },
  },
  {
    name: "Workout",
    description: "Streams, drills and jumps with jacks from meter 6.",
    prefs: { Streams: 9, Jacks: 8, Jumps: 6, Drills: 6 },
  },
].map(({ name, description, prefs }) => ({
  preset: makePreset(name, { follow: false, prefs }),
  description,
}));

const actions = {
  new: "Save style",
  import: "Import style",
  copy: "Duplicate style",
  rename: "Rename style",
  update: "Update style",
  delete: "Delete style",
};
type Action = keyof typeof actions;

export function showStyles(
  current: StyleSettings,
  meters: number[],
  pack: boolean,
  label: (key: StyleKey) => string,
  apply: (preset: Preset) => void,
) {
  const template =
    document.querySelector<HTMLTemplateElement>("#style-library")!;
  const dialog = template.content
    .querySelector("dialog")!
    .cloneNode(true) as HTMLDialogElement;
  document.body.append(dialog);
  dialog.onclose = () => dialog.remove();
  const get = (id: string) =>
    dialog.querySelector<HTMLElement>("#preset-" + id)!;
  const list = get("list") as HTMLSelectElement;
  const name = get("name") as HTMLInputElement;
  const overrides = get("overrides") as HTMLInputElement;
  const file = get("file") as HTMLInputElement;
  const library = openLibrary();
  const builtin = () =>
    builtins.find(
      (b) => b.preset.name === list.selectedOptions[0]?.dataset.builtin,
    );
  const selected = () =>
    builtin()?.preset ?? library.styles.find((s) => s.name === list.value)!;
  function describe() {
    const item = builtin();
    get("description").textContent = item?.description ?? "";
    for (const id of ["rename", "update", "delete"]) get(id).hidden = !!item;
    showChanges(current, selected());
  }
  const error = get("error"),
    status = get("status");
  let operation: Action | undefined;
  let source: StyleSettings;

  function showChanges(before: StyleSettings, after: StyleSettings) {
    const { changes, affected } = previewStyle(before, after, meters);
    const preview = get("changes");
    preview.replaceChildren();
    function change(key: string, from: string, to: string) {
      const row = document.createElement("div");
      const title = document.createElement("span");
      title.textContent = key;
      const value = document.createElement("strong");
      value.textContent = from + " → " + to;
      row.append(title, value);
      preview.append(row);
    }
    const mode = (s: StyleSettings) =>
      s.follow ? "Follow Recommendations" : "Custom";
    if (before.follow !== after.follow)
      change("Mode", mode(before), mode(after));
    for (const c of changes)
      change(
        (c.meter ? "Meter " + c.meter + " · " : "") + label(c.key),
        c.from,
        c.to,
      );
    if (!preview.childElementCount)
      preview.textContent = "These settings already match.";
    preview.scrollTop = 0;
    get("summary").textContent =
      operation === "update"
        ? "Changes to the saved style"
        : affected.length
          ? "Changes for " +
            (affected.length === 1 ? "meter " : "meters ") +
            affected.join(", ")
          : "No change to selected meters";
    get("impact").textContent =
      (after.follow
        ? "Follow Recommendations is on. Custom choices stay inactive. "
        : "") +
      (operation
        ? "Saving leaves your current settings alone."
        : pack
          ? "Applies to future recordings. Queued songs and existing charts stay as they are."
          : "Only generation settings change. Review new steps before replacing any chart.");
  }
  function browse(preferred?: Preset) {
    operation = undefined;
    error.textContent = status.textContent = "";
    get("storage").textContent = library.transient
      ? "Browser storage is unavailable. Styles last for this tab only. Export JSON before leaving."
      : "Saved in this browser. Export a style to back it up or share it.";
    get("storage").classList.toggle("warning", library.transient);
    get("library").hidden = false;
    get("form").hidden = get("confirm").hidden = true;
    const mine = document.createElement("optgroup");
    mine.label = "My styles";
    mine.append(...library.styles.map((s) => new Option(s.name, s.name)));
    const defaults = document.createElement("optgroup");
    defaults.label = "Built-in";
    for (const { preset } of builtins) {
      const option = new Option(preset.name, preset.name);
      option.dataset.builtin = preset.name;
      defaults.append(option);
    }
    list.replaceChildren(defaults, mine);
    const target = preferred ?? library.styles[0];
    if (target)
      list.selectedIndex = builtins.some((b) => b.preset === target)
        ? builtins.findIndex((b) => b.preset === target)
        : builtins.length + library.styles.indexOf(target);
    get("empty").hidden = !!library.styles.length;
    for (const id of ["saved", "apply", "preview", "cancel"])
      get(id).hidden = !selected();
    describe();
  }
  list.onchange = () => {
    error.textContent = status.textContent = "";
    describe();
  };
  function begin(action: Action, imported?: Preset) {
    operation = action;
    error.textContent = status.textContent = "";
    const saved = selected();
    const saving = action === "new" || action === "update";
    source = imported ?? (saving ? current : saved);
    get("action").textContent =
      actions[action] +
      (action === "new" || imported ? "" : " · " + saved.name);
    get("library").hidden = get("apply").hidden = true;
    get("form").hidden = get("cancel").hidden = get("confirm").hidden = false;
    get("confirm").textContent = actions[action];
    get("confirm").classList.toggle("danger", action === "delete");
    get("field").hidden = action === "delete" || action === "update";
    name.value =
      imported?.name ??
      (action === "new" ? "" : saved.name + (action === "copy" ? " copy" : ""));
    overrides.checked = true;
    get("option").hidden =
      !saving || !Object.keys(source.prefs.overrides ?? {}).length;
    const info = get("info");
    info.textContent = saving
      ? (action === "update"
          ? "Replace this saved style with your current settings. "
          : "") +
        (source.follow
          ? "Follow Recommendations is on. "
          : "Custom settings. ") +
        "Includes patterns and stamina only. Music, steps and timing stay private."
      : action === "delete"
        ? "Remove this style from the library? Songs and packs keep their settings."
        : action === "import"
          ? "Review the imported settings. You can change the name before saving."
          : "";
    get("preview").hidden = action !== "import" && action !== "update";
    if (action === "update") showChanges(saved, source);
    if (imported) showChanges(current, imported);
    if (!get("field").hidden) {
      name.focus();
      name.select();
    } else get("cancel").focus();
  }
  overrides.onchange = () => {
    if (operation === "update")
      showChanges(
        selected(),
        makePreset(selected().name, source, overrides.checked),
      );
  };
  for (const action of ["new", "rename", "copy", "delete", "update"] as const)
    get(action).onclick = () => begin(action);
  get("form").onsubmit = (event) => {
    event.preventDefault();
    if (!operation) return;
    try {
      const old = selected();
      const next =
        operation === "delete"
          ? undefined
          : makePreset(name.value, source, overrides.checked);
      const replace =
        operation === "delete" ||
        operation === "rename" ||
        operation === "update";
      library.save(replace ? old : undefined, next);
      browse(next);
      status.textContent = next
        ? "Saved “" + next.name + "”."
        : "Deleted “" + old.name + "”.";
      (next ? list : get("new")).focus();
    } catch (e) {
      error.textContent = (e as Error).message;
      if (!get("field").hidden) name.focus();
    }
  };
  get("import").onclick = () => file.click();
  file.onchange = async () => {
    const item = file.files?.[0];
    if (!item) return;
    file.value = "";
    status.textContent = error.textContent = "";
    try {
      if (item.size > maxStyleBytes)
        throw new Error("Choose a style file up to 32 KB.");
      const imported = importStyle(await item.text());
      if (dialog.open && !operation) begin("import", imported);
    } catch (e) {
      error.textContent = (e as Error).message;
    }
  };
  get("export").onclick = () => {
    const preset = selected();
    const filename = preset.name.replace(/[^\p{L}\p{N} _-]/gu, "_");
    downloadFile(
      filename + ".ddrstyle.json",
      new Blob([exportStyle(preset)], { type: "application/json" }),
    );
  };
  get("apply").onclick = () => {
    apply(selected());
    dialog.close();
  };
  get("close").onclick = () => dialog.close();
  get("cancel").onclick = () => {
    if (!operation) return dialog.close();
    browse(selected());
    (selected() ? list : get("new")).focus();
  };
  browse();
  dialog.showModal();
}
