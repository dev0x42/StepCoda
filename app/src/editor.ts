import { passageControls } from "./passages.ts";
import type { Passage } from "./passage.ts";
import { compareDifficulty } from "./difficulty.ts";
import { showDifficulty } from "./difficultyView.ts";
import { arrowEditor } from "./arrowEditor.ts";
import {
  maxProjectBytes,
  readProject,
  serializeProject,
  restoreCharts,
  type Settings,
  type Configuration,
  type Project,
} from "./project.ts";
import { decodeTrack } from "./audio.ts";
import { type Metadata } from "./metadata.ts";
import { practice } from "./practice.ts";
import { Variations } from "./variations.ts";
import { patternControls } from "./preferences.ts";
import { holdDetails } from "./holds.ts";
import { staminaReport } from "./stamina.ts";
import {
  patterns,
  handRows,
  rowsOf,
  styleFor,
  type Preferences,
} from "./patterns.ts";
import { generateBatch, type GeneratedChart } from "./generate.ts";
import { chartSlots, downloadFile, downloadSong, localSong } from "./export.ts";
import { drawChart } from "./watch.ts";
import type { Analysis } from "./analyze.ts";
import { timeAtBeat } from "./song.ts";
import { beatAtTime, tempoAtTime, withAnchors } from "./timing.ts";
import { Transport } from "./transport.ts";

const get = (id: string) => document.getElementById(id)!;
const input = (id: string) => get(id) as HTMLInputElement;
const wave = get("wave") as HTMLCanvasElement;
const position = input("position");
const file = input("file");
const context2d = wave.getContext("2d")!;
const clock = (seconds: number) =>
  Math.floor(seconds / 60) +
  ":" +
  String(Math.floor(seconds % 60)).padStart(2, "0");
const number = (v: number) => String(Number(v.toFixed(3)));
const displaySeconds = 4;
let context: AudioContext;
let decoding: AbortController | undefined;
export interface SongSnapshot {
  file: File;
  project: Project;
}
let snapshot: (() => SongSnapshot | undefined) | undefined;
export function songSnapshot() {
  return snapshot?.();
}
// Seeking and switching meters during a playtest do not change the chart.
let savedContent: string | undefined;
function content() {
  const song = songSnapshot();
  if (!song) return;
  const { position, selected, ...data } = song.project;
  return JSON.stringify(data);
}
export function canReplaceSong() {
  return (
    get("editor").hidden ||
    (savedContent !== undefined && savedContent === content()) ||
    confirm(
      "Discard your current song changes? Cancel to save the project first.",
    )
  );
}
export function pauseSong() {
  document.querySelector("audio")!.pause();
  transport?.pause();
}
export function closeSong() {
  cancel();
  dismissProject();
  transport?.pause();
  dispose();
  transport = undefined;
  cancelAnimationFrame(animation);
  get("editor").hidden = true;
  get("preview").hidden = false;
}
let request = 0;
let transport: Transport | undefined;
let animation = 0;
let dispose = () => {};

function cancel() {
  request++;
  decoding?.abort();
  decoding = undefined;
  get("loading").hidden = true;
}
// A slower file read must never replace a newer choice.
export function beginFileRead() {
  cancel();
  const id = request;
  return () => request === id;
}
let linking: Project | undefined;
function dismissProject() {
  linking = undefined;
  get("relink").hidden = true;
  get("failure").textContent = "";
}
get("cancel").onclick = () => {
  cancel();
  get(linking ? "match" : "choose").focus();
};
function chosen(control: HTMLInputElement) {
  const file = control.files?.[0];
  control.value = "";
  return file;
}
get("open-project").onclick = () => input("project-file").click();
input("project-file").onchange = async () => {
  const projectFile = chosen(input("project-file"));
  if (!projectFile) return;
  const current = beginFileRead();
  dismissProject();
  try {
    if (projectFile.size > maxProjectBytes)
      throw new Error("Choose a project file up to 16 MB.");
    const content = await projectFile.text();
    if (!current()) return;
    requestAudio(readProject(content));
  } catch (e) {
    if (!current()) return;
    get("failure").textContent = (e as Error).message;
    get("open-project").focus();
  }
};
export function requestAudio(project: Project) {
  beginFileRead();
  dismissProject();
  linking = project;
  get("project-name").textContent = linking.metadata.title || "Saved project";
  get("project-prompt").textContent =
    "Choose " +
    linking.source.name +
    " or a renamed copy. Your audio stays on this device.";
  get("relink").hidden = false;
  get("match").focus();
}
get("match").onclick = () => input("project-audio").click();
get("dismiss").onclick = () => {
  cancel();
  dismissProject();
  get("open-project").focus();
};
input("project-audio").onchange = () => {
  const mp3 = chosen(input("project-audio"));
  if (mp3 && linking) void loadMP3(mp3, linking);
};
get("choose").onclick = () => file.click();
get("demo").onclick = () => {
  closeSong();
  get("demo").hidden = true;
  get("title").textContent = "Chart preview";
  get("preview-title").focus();
};

file.onchange = () => {
  const mp3 = chosen(file);
  if (!mp3) return;
  dismissProject();
  void loadMP3(mp3);
};
export async function loadMP3(
  mp3: File,
  project?: Project,
  signal?: AbortSignal,
) {
  const current = beginFileRead();
  pauseSong();
  get("failure").textContent = "";
  get("loading").hidden = false;
  const job = new AbortController();
  decoding = job;
  const abort = () => job.abort();
  signal?.addEventListener("abort", abort, { once: true });
  try {
    const result = await decodeTrack(
      mp3,
      job.signal,
      (label) => {
        get("progress").textContent = label;
      },
      project,
    );
    if (!current() || job.signal.aborted) return false;
    const { buffer, analysis, sha256, fields } = result;
    pauseSong();
    cancelAnimationFrame(animation);
    dispose();
    context = result.context;
    transport = new Transport(context, buffer, analysis.timing);
    dismissProject();
    showTrack(mp3, transport, analysis, sha256, fields, project);
    return true;
  } catch (error) {
    if (current() && !job.signal.aborted) {
      get("failure").textContent = (error as Error).message;
      get(linking ? "match" : "choose").focus();
    }
    return false;
  } finally {
    signal?.removeEventListener("abort", abort);
    if (current()) {
      get("loading").hidden = true;
      decoding = undefined;
    }
  }
}

function showTrack(
  mp3: File,
  player: Transport,
  analysis: Analysis,
  sha256: string,
  fields: Metadata,
  project?: Project,
) {
  get("preview").hidden = true;
  get("editor").hidden = get("demo").hidden = false;
  get("title").textContent = "Beat timing";
  const filename = mp3.name.replace(/\.mp3$/i, "");
  get("source-label").textContent = project
    ? "Project · " + mp3.name
    : "Local MP3";
  const duration = player.buffer.duration;
  const title = input("song-title"),
    artist = input("song-artist");
  title.value = fields.title;
  artist.value = fields.artist;
  (get("metadata") as HTMLDetailsElement).open = false;
  const details = () => ({ title: title.value, artist: artist.value });
  const songInfo = () => localSong(mp3.name, player.grid, details());
  function updateDetails() {
    const song = songInfo();
    get("metadata-preview").textContent =
      "Export as " + song.title + ".zip · " + song.artist;
    if (
      project ||
      title.value !== fields.title ||
      artist.value !== fields.artist
    )
      get("track").textContent = song.title + " - " + song.artist;
    else get("track").textContent = filename;
  }
  title.oninput = artist.oninput = updateDetails;
  updateDetails();
  position.max = String(duration);
  get("length").textContent = clock(duration);
  const quiet = input("quiet");
  const mute = () => {
    player.muted = quiet.checked;
  };
  mute();
  quiet.addEventListener("change", mute);
  const keyboard = practice(
    get("editor").querySelector<HTMLElement>(".player")!,
    {
      loop: (): Passage | undefined => passages.loop,
      now: () => player.position,
      playing: () => player.playing,
      pause: () => {
        player.pause();
        draw();
      },
      seek,
      play: () => get("listen").click(),
    },
  );
  const original = { base: analysis.timing, pins: [] };
  let settings: Settings = original;
  const history: Settings[] = [];
  const error = get("timing-error");
  error.textContent = "";
  const click = input("click");
  player.click = click.checked = true;
  click.onchange = () => {
    player.click = click.checked;
  };
  let start = 0;
  let charts: GeneratedChart[] = [];
  let chart: GeneratedChart | undefined;
  const generated = get("generated") as HTMLCanvasElement;
  const summary = get("chart-summary");
  const save = get("save-chart") as HTMLButtonElement;
  const build = get("generate") as HTMLButtonElement;
  const requested = get("requested");
  const available = get("available");
  function choice(meter: number, preview: boolean, checked: boolean) {
    const label = document.createElement("label");
    const control = document.createElement("input");
    control.type = preview ? "radio" : "checkbox";
    control.name = preview ? "preview-meter" : "requested-meter";
    control.value = String(meter);
    control.checked = checked;
    label.append(control, String(meter));
    return label;
  }
  requested.replaceChildren(
    ...Array.from({ length: 10 }, (_, i) => choice(i + 1, false, i >= 6)),
  );
  const selectedMeters = () =>
    Array.from(
      requested.querySelectorAll<HTMLInputElement>("input:checked"),
      (box) => Number(box.value),
    );
  interface SetState extends Configuration {
    review: Variations;
    history: Settings[];
  }
  const saveProject = get("save-project") as HTMLButtonElement;
  function projectStatus(comparing = false) {
    saveProject.disabled = comparing || !sha256;
    (get("add-to-pack") as HTMLButtonElement).disabled = saveProject.disabled;
    get("project-help").textContent = !sha256
      ? "Use localhost or HTTPS to save projects."
      : comparing
        ? "Keep or discard changes before saving."
        : "Keep your original MP3. You’ll need it to reopen this project.";
  }
  let active: SetState | undefined,
    previousSet: SetState | undefined,
    pending = false;
  let selected = 7;
  let lastPass = 0;
  let section: Passage | undefined;
  const passages = passageControls(
    get("editor").querySelector<HTMLElement>(".player")!,
    {
      grid: () => player.grid,
      draw,
      chart: () => chart,
      duration: () => duration,
      now: () => player.position,
      seek,
      play: () => {
        if (!player.playing) get("listen").click();
      },
      setLoop(range) {
        player.setLoop(range);
        lastPass = 0;
        keyboard.seek(player.position);
        if (chart) draw();
      },
      reroll(range) {
        const next = active!.review.trySection(
          selected,
          player.grid,
          range,
          active!.prefs,
        );
        section = range;
        summary.textContent = "";
        select(next);
      },
      swap: () => get("swap").click(),
      open(mark) {
        if (active?.review.candidate || pending) return false;
        const target = charts.find((c) => c.meter === mark.meter);
        if (!target) return false;
        select(target);
        available.querySelector<HTMLInputElement>(
          'input[value="' + mark.meter + '"]',
        )!.checked = true;
        return true;
      },
    },
    project?.bookmarks,
  );
  const controls = patternControls(updateRequest);
  function sameInputs(prefs: Preferences, meter: number) {
    return (
      active &&
      JSON.stringify(styleFor(active.prefs, meter)) ===
        JSON.stringify(styleFor(prefs, meter)) &&
      JSON.stringify(active.grid) === JSON.stringify(player.grid)
    );
  }
  const back = get("back") as HTMLButtonElement;
  function updateRequest() {
    const meters = selectedMeters();
    build.disabled = !meters.length;
    summary.textContent = build.disabled ? "Select at least one meter." : "";
    const prefs = controls.read();
    const affected =
      active?.review.charts
        .filter((c) => !sameInputs(prefs, c.meter) || !meters.includes(c.meter))
        .map((c) => c.meter) ?? [];
    get("impact").textContent = affected.length
      ? "Review changes to " +
        affected.join(", ") +
        " before replacing your current charts."
      : "";
    build.textContent = active ? "Preview charts" : "Generate charts";
  }
  requested.onchange = updateRequest;
  const editToggle = get("edit-toggle") as HTMLButtonElement;
  const editing = arrowEditor(generated, {
    current: () => chart!,
    grid: () => player.grid,
    position: () => player.position,
    duration,
    seek,
    update(next) {
      const review = active!.review;
      charts = review.charts = review.charts.map((c) =>
        c.meter === next.meter ? next : c,
      );
      summary.textContent = "";
      select(next);
    },
    toggle(on) {
      if (on) {
        player.pause();
        cancelAnimationFrame(animation);
      }
      get("variations").hidden = on;
      get("failed").hidden = on;

      select(chart!);
    },
  });
  function select(next: GeneratedChart) {
    chart = next;
    selected = chart.meter;
    const review = active!.review;
    const slot =
      chartSlots(charts)[charts.findIndex((c) => c.meter === selected)];
    const { Holds, Jumps } = chart.counts;
    const hands = chart.edited ? handRows(chart.notes).length : 0;
    get("view").textContent =
      (editing.editing ? "Edit" : "Watch") +
      " · Meter " +
      selected +
      (review.candidate ? (chart === review.candidate ? " · B" : " · A") : "");
    editToggle.hidden = false;
    editToggle.disabled = !!review.candidate || pending;
    get("chart-details").textContent =
      slot +
      " · " +
      chart.notes.length +
      " arrows · " +
      Jumps +
      (Jumps === 1 ? " jump · " : " jumps · ") +
      Holds +
      (Holds === 1 ? " hold · " : " holds · ") +
      chart.stats.rowsPerSecond.toFixed(2) +
      " rows/s" +
      (hands
        ? " · " + hands + (hands === 1 ? " hand step" : " hand steps")
        : "") +
      (chart.edited ? " · Edited" : "");
    const current = (pending ? previousSet : active)?.review.charts.find(
      (c) => c.meter === selected,
    );
    const proposal = review.candidate ?? (pending ? chart : undefined);
    showDifficulty(
      get("difficulty"),
      chart,
      player.grid,
      seek,
      current && proposal && current !== proposal
        ? compareDifficulty(current.stats, proposal.stats)
        : undefined,
    );
    const style = styleFor(active!.prefs, selected);
    const rows = rowsOf(chart.notes, player.grid);
    const span = Math.max(1, rows.at(-1)!.time - rows[0].time);
    const stamina = staminaReport(rows, player.grid, style);
    const cautions: string[] = [];
    get("counts").replaceChildren(
      ...patterns.map((k) => {
        const row = document.createElement("div"),
          count = document.createElement("strong"),
          rate = document.createElement("small");
        count.textContent = String(next.counts[k]);
        rate.textContent = ((next.counts[k] * 60) / span).toFixed(1) + "/min";
        const request = style[k] === "None" ? 0 : (style[k] ?? "Auto");
        row.append(k + " · " + request, count, rate);
        if (
          typeof request === "number" &&
          request > 0 &&
          !next.counts[k] &&
          !next.edited
        ) {
          const minimum =
            (
              { Crossovers: 7, Jacks: 6, Holds: 3, Jumps: 2 } as Partial<
                Record<string, number>
              >
            )[k] ?? 4;
          const why =
            selected < minimum
              ? "start at meter " + minimum
              : k === "Streams" && style.maxRun !== undefined
                ? "try a longer run limit"
                : "no suitable placement with this rhythm and settings";
          cautions.push(k + " · " + why + ".");
        }
        return row;
      }),
    );
    const freezes = holdDetails(rows);
    const layered = freezes.active;
    if (
      typeof style.freeFoot === "number" &&
      style.freeFoot > 0 &&
      !layered &&
      !chart.edited
    )
      cautions.push(
        !Holds
          ? "Steps during freezes need holds."
          : selected < 6
            ? "Steps during freezes start at meter 6."
            : "No free-foot step fit before release.",
      );
    get("pace").textContent =
      layered +
      " of " +
      Holds +
      " holds have free-foot steps. " +
      Math.round(chart.stats.fastRowShare * 100) +
      "% of rows in runs of 8+ · Variation " +
      (chart.seed + 1);
    const { longest, shortest, violations } = stamina;
    const panel = get("pace-review");
    panel.replaceChildren(
      jump(
        "Longest fast run · " +
          longest.length.toFixed(2) +
          " s at " +
          clock(longest.start),
        longest.start,
      ),
      ...(shortest
        ? [
            jump(
              "Shortest recovery · " +
                shortest.gap!.toFixed(2) +
                " s at " +
                clock(shortest.start + shortest.length),
              shortest.start + shortest.length,
            ),
          ]
        : ["No recovery gap to measure after 8+ fast landings."]),
      ...violations.map((r) =>
        jump("Check stamina limit at " + clock(r.start), r.start),
      ),
    );
    for (const [label, times] of [
      ["Multiple free-foot steps", freezes.multiple],
      ["Short holds inside a freeze", freezes.nested],
      ["Jump with one hold", freezes.jumps],
      ["Jump with two holds", freezes.doubles],
    ] as const) {
      if (times.length)
        panel.append(
          jump(
            label + " · " + times.length + " · First at " + clock(times[0]),
            times[0],
          ),
        );
    }
    for (const text of cautions) {
      const hint = document.createElement("p");
      hint.textContent = text;
      panel.append(hint);
    }
    get("pattern-report").querySelector("summary")!.textContent =
      "Pattern counts & stamina" + (violations.length ? " · Check limits" : "");
    const candidate = review.candidate;
    const trying = chart === candidate;
    if (!candidate) section = undefined;
    passages.show(!editing.editing, {
      compare: !!candidate,
      isNew: trying,
      section: !!section,
      pending,
    });
    get("roll-actions").hidden = pending || !!candidate;
    get("compare").hidden = !candidate;
    get("replace-set").hidden = !pending;
    get("undo-set").hidden = !previousSet || pending || !!candidate;
    get("reroll").textContent = "Reroll " + selected;
    get("undo-chart").hidden = !review.canUndo(selected);
    get("undo-chart").textContent = chart.edited
      ? "Restore previous " + selected
      : "Undo " + selected;
    const replacing = charts.find((c) => c.meter === selected)?.edited;
    get("keep").textContent = section
      ? "Keep section"
      : replacing
        ? "Replace edited " + selected
        : "Keep";
    get("swap").textContent = trying ? "View current" : "View new";
    get("compare-label").textContent =
      (trying ? "New" : "Current") +
      " " +
      selected +
      " · Variation " +
      (chart.seed + 1) +
      (section
        ? ". Only steps inside the marked section will be replaced. Crossing holds stay." +
          (replacing ? " Check your manual edits in that section." : "")
        : replacing
          ? ". Replacing this meter will remove your manual edits."
          : ". Keep to use the new steps.");
    const lostEdits =
      previousSet?.review.charts
        .filter((old) => old.edited && !charts.includes(old))
        .map((c) => c.meter) ?? [];
    get("keep-set").textContent = lostEdits.length
      ? "Replace edited charts"
      : "Keep new set";
    if (previousSet) {
      const old = previousSet.review.charts;
      const changed = charts
        .filter((c) => !old.includes(c))
        .map((c) => c.meter);
      const removed = old
        .filter((c) => !charts.some((next) => next.meter === c.meter))
        .map((c) => c.meter);
      const messages = [];
      if (changed.length)
        messages.push("Review new steps for " + changed.join(", ") + ".");
      if (removed.length)
        messages.push("Keeping this set removes " + removed.join(", ") + ".");
      if (lostEdits.length)
        messages.push(
          "This removes manual edits on " + lostEdits.join(", ") + ".",
        );
      get("set-label").textContent =
        messages.join(" ") ||
        "Only the settings changed. All steps are unchanged.";
    }
    back.disabled = editing.editing || !!candidate || pending;
    save.disabled = !!candidate || pending;
    projectStatus(save.disabled);
    for (const box of available.querySelectorAll("input"))
      box.disabled = !!candidate;
    for (const button of get("failed").querySelectorAll("button"))
      button.disabled = !!candidate;
    draw();
  }
  available.onchange = (event) => {
    const value = Number((event.target as HTMLInputElement).value);
    const next = charts.find((c) => c.meter === value);
    if (next) select(next);
  };
  function showFailures(review: Variations) {
    get("failed").replaceChildren(
      ...review.failed.map((f) => {
        const row = document.createElement("div");
        const retry = document.createElement("button");
        retry.textContent = "Retry " + f.meter;
        retry.onclick = () => tryNext(f.meter);
        row.append("Meter " + f.meter + " · " + f.reason + " ", retry);
        return row;
      }),
    );
  }
  function mode(watch = false) {
    const hadFocus = get("editor").contains(document.activeElement);
    charts = watch ? active!.review.charts : [];
    chart = charts.find((c) => c.meter === selected) ?? charts[0];
    editToggle.hidden = !watch;
    get("failed").hidden = false;
    get("meter-settings").hidden = get("pattern-settings").hidden = watch;
    get("meter-preview").hidden = get("variations").hidden = !watch;
    get("cancel-settings").hidden = watch || !active;
    available.replaceChildren(
      ...charts.map((c) => choice(c.meter, true, c === chart)),
    );
    get("sections")
      .querySelectorAll<HTMLButtonElement>(".remove-tempo")
      .forEach((button) => (button.hidden = watch));
    wave.hidden = get("adjust").hidden = build.hidden = watch;
    save.hidden = generated.hidden = back.hidden = !watch;
    get("title").textContent = watch ? "Chart preview" : "Beat timing";
    summary.textContent = "";
    get("failed").replaceChildren();
    if (chart) {
      const slots = chartSlots(charts);
      const edits = charts
        .filter((_, i) => slots[i] === "Edit")
        .map((c) => c.meter);
      get("edit-hint").hidden = !edits.length;
      get("edit-hint").textContent =
        "ITG may hide Edit meters " +
        edits.join(", ") +
        ". Select up to five meters to show them all in the regular list.";
      save.textContent =
        "Download ZIP · " + charts.map((c) => c.meter).join(", ") + " ↓";
      showFailures(active!.review);
      select(chart);
    } else {
      passages.show(false);
      get("view").textContent = "Beat preview";
      projectStatus();
      updateRequest();
    }
    if (hadFocus) {
      if (!watch) requested.querySelector("input")?.focus();
      else if (pending) get("keep-set").focus();
      else available.querySelector<HTMLInputElement>("input:checked")?.focus();
    }
  }
  mode();
  function generate() {
    try {
      const grid = player.grid,
        prefs = controls.read(),
        meters = selectedMeters();
      const render = (list: number[], seed = 0) =>
        generateBatch(
          grid,
          analysis.attacks,
          duration,
          list,
          seed,
          prefs,
          analysis.vocals,
        );
      const unchanged = meters.filter(
        (m) =>
          sameInputs(prefs, m) &&
          active?.review.charts.some((c) => c.meter === m),
      );
      const changed = meters.filter((m) => !unchanged.includes(m));
      if (
        !active ||
        changed.length ||
        active.meters.join() !== meters.join() ||
        JSON.stringify(active.prefs) !== JSON.stringify(prefs)
      ) {
        const batch = changed.length
          ? render(changed)
          : { charts: [], failed: [] };
        if (!batch.charts.length && !unchanged.length) {
          summary.textContent = batch.failed
            .map((f) => "Meter " + f.meter + " · " + f.reason)
            .join(" ");
          return;
        }
        const review = new Variations(batch, (meter, seed) =>
          render([meter], seed),
        );
        if (active) review.carryOver(active.review, unchanged);
        if (changed.length === 1 && !review.failed.length)
          selected = changed[0];
        previousSet = active;
        pending = !!active;
        active = {
          review,
          prefs,
          grid,
          settings,
          history: [...history],
          meters,
        };
      }
      click.checked = player.click = false;
      mode(true);
    } catch (e) {
      summary.textContent = (e as Error).message;
    }
  }
  function tryNext(meter: number) {
    const review = active!.review;
    if (review.candidate) return;
    try {
      const next = review.tryNext(meter);
      summary.textContent = "";
      selected = meter;
      if (review.candidate) {
        select(next);
        get("swap").focus();
      } else mode(true);
    } catch (e) {
      summary.textContent = (e as Error).message;
    }
  }
  function configure(set: Configuration) {
    settings = set.settings;
    player.grid = set.grid;
    player.seek(player.position);
    for (const box of requested.querySelectorAll("input"))
      box.checked = set.meters.includes(Number(box.value));
    controls.set(set.prefs);
    refresh();
  }
  function restore(set: SetState) {
    active = set;
    history.splice(0, history.length, ...set.history);
    click.checked = player.click = false;
    configure(set);
    mode(true);
  }
  get("cancel-settings").onclick = () => restore(active!);
  get("undo-set").onclick = get("revert").onclick = () => {
    const old = previousSet!;
    if (
      !pending &&
      charts.some((c) => c.edited && !old.review.charts.includes(c)) &&
      !window.confirm(
        "Restore the previous set and discard manual edits to the current charts?",
      )
    )
      return;
    pending = false;
    previousSet = undefined;
    restore(old);
  };
  get("keep-set").onclick = () => {
    pending = false;
    mode(true);
  };
  get("reroll").onclick = () => tryNext(selected);
  get("swap").onclick = () => {
    const candidate = active!.review.candidate!;
    select(
      chart === candidate
        ? charts.find((c) => c.meter === selected)!
        : candidate,
    );
  };
  get("keep").onclick = () => {
    active!.review.keep();
    mode(true);
  };
  get("discard").onclick = () => {
    active!.review.candidate = undefined;
    mode(true);
  };
  get("undo-chart").onclick = () => {
    if (
      chart?.edited &&
      !window.confirm(
        "Restore the previous variation and discard manual edits to meter " +
          selected +
          "?",
      )
    )
      return;
    active!.review.undo(selected);
    mode(true);
  };
  get("generate").onclick = generate;
  get("back").onclick = () => {
    mode();
    click.checked = player.click = true;
    syncFields();
    draw();
  };
  snapshot = () => {
    if (!sha256 || pending || active?.review.candidate) return;
    const accepted = active && {
      settings: active.settings,
      grid: active.grid,
      meters: active.meters,
      prefs: active.prefs,
      charts: active.review.charts.map(
        ({ meter, seed, version, notes, edited }) => ({
          edited,
          meter,
          seed,
          version,
          notes,
        }),
      ),
      failed: active.review.failed,
      seeds: active.review.seedState(),
    };
    const draft = chart
      ? undefined
      : {
          settings,
          grid: player.grid,
          meters: selectedMeters(),
          prefs: controls.read(),
        };
    return {
      file: mp3,
      project: structuredClone({
        source: { name: mp3.name, sha256, duration },
        metadata: details(),
        ...passages.snapshot(),
        detected: { timing: analysis.timing, review: analysis.review },
        position: player.position,
        selected,
        accepted,
        draft,
      }),
    };
  };
  saveProject.onclick = () => {
    const song = songSnapshot();
    if (!song) return;
    const json = serializeProject(song.project);
    const blob = new Blob([json], { type: "application/json" });
    if (blob.size > maxProjectBytes) {
      summary.textContent = "This project exceeds the 16 MB file limit.";
      return;
    }
    downloadFile(songInfo().title + ".ddr.json", blob);
    savedContent = content();
    summary.textContent =
      "To reopen, choose Open project and select this recording when prompted.";
  };
  save.onclick = async () => {
    if (!chart || pending || active?.review.candidate) return;
    const selected = charts;
    const focused = document.activeElement === save;
    save.disabled = true;
    try {
      const track = songInfo();
      const audio = await mp3.arrayBuffer();
      if (transport !== player || charts !== selected) return;
      downloadSong(selected, new Uint8Array(audio), track);
      summary.textContent = "Extract the ZIP into your StepMania Songs folder.";
    } catch {
      summary.textContent = "Could not package this recording. Try again.";
    } finally {
      if (transport === player) {
        save.disabled = pending || !!active?.review.candidate;
        if (focused && document.activeElement === document.body)
          save.focus({ preventScroll: true });
      }
    }
  };

  function draw() {
    const now = player.position;
    position.value = String(now);
    get("elapsed").textContent = clock(now) + " / " + clock(duration);
    get("exact").textContent = now.toFixed(3) + " s";
    get("rate").textContent = number(tempoAtTime(player.grid, now).bpm);
    get("listen").textContent = player.playing ? "Ⅱ Pause" : "▶ Play";
    const pressed = keyboard.frame(
      editing.editing ? undefined : chart,
      player.grid,
    );
    if (editing.editing) return editing.paint();
    if (chart)
      return drawChart(
        generated,
        chart,
        player.grid,
        now,
        pressed,
        passages.marks,
      );
    const width = wave.clientWidth,
      height = wave.clientHeight;
    const ratio = window.devicePixelRatio || 1;
    if (
      wave.width !== Math.round(width * ratio) ||
      wave.height !== Math.round(height * ratio)
    ) {
      wave.width = Math.round(width * ratio);
      wave.height = Math.round(height * ratio);
    }
    const c = context2d;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, width, height);
    start = Math.max(
      0,
      Math.min(duration - displaySeconds, now - displaySeconds / 2),
    );
    const toX = (t: number) => ((t - start) * width) / displaySeconds;
    const mid = height * 0.54;
    c.fillStyle = "#739d8b";
    for (
      let i = Math.floor(start * 200);
      i < Math.min(analysis.waveform.length, (start + displaySeconds) * 200);
      i++
    ) {
      const size = Math.max(1, analysis.waveform[i] * height * 0.38);
      c.fillRect(toX(i / 200), mid - size, 1, 2 * size);
    }
    c.font = "12px system-ui";
    for (
      let beat = Math.max(0, Math.ceil(beatAtTime(player.grid, start)));
      ;
      beat++
    ) {
      const t = timeAtBeat(player.grid, beat);
      if (t > start + displaySeconds || t > duration) break;
      const x = toX(t);
      c.fillStyle = beat % 4 === 0 ? "#c7ec91" : "#d4e9cf99";
      c.fillText(String(beat), x + 3, 21);
      c.fillRect(x, 29, beat % 4 === 0 ? 2 : 1, height - 40);
    }
    c.fillStyle = "#ffab75";
    c.fillRect(toX(now) - 1, 0, 3, height);
  }
  function syncFields() {
    input("beat").value = String(
      Math.max(0, Math.round(beatAtTime(player.grid, player.position))),
    );
    input("tempo").value = number(
      tempoAtTime(player.grid, player.position).bpm,
    );
  }
  function animate() {
    if (player.playing && passages.loop && player.pass !== lastPass) {
      lastPass = player.pass;
      keyboard.seek(player.position);
      passages.onPass();
    }
    draw();
    if (player.playing) animation = requestAnimationFrame(animate);
    else syncFields();
  }
  function seek(seconds: number, keepCursor = false) {
    passages.onSeek(seconds);
    lastPass = 0;
    player.seek(seconds);
    if (!keepCursor) editing.seek();
    keyboard.seek(player.position);
    syncFields();
    draw();
  }
  get("listen").onclick = async () => {
    if (editing.editing) {
      editing.finish();
      get("listen").focus({ preventScroll: true });
    }
    if (player.playing) player.pause();
    else {
      await context.resume();
      if (transport !== player || editing.editing) return;
      if (player.position >= duration) keyboard.seek(0);
      lastPass = 0;
      player.play();
    }
    cancelAnimationFrame(animation);
    animate();
  };
  position.oninput = () => seek(position.valueAsNumber);
  wave.onclick = (event) => {
    player.pause();
    seek(start + (event.offsetX / wave.clientWidth) * displaySeconds);
  };
  function jump(label: string, time: number) {
    const button = document.createElement("button");
    button.textContent = label;
    button.onclick = () => seek(Math.max(0, time - 1));
    return button;
  }
  get("uncertain").hidden = analysis.review.length === 0;
  get("review").replaceChildren(
    ...analysis.review.map((t) => jump(clock(t), t)),
  );
  function refresh() {
    get("offset").textContent = player.grid.beatZero.toFixed(3) + " s";
    get("sections").replaceChildren(
      ...player.grid.tempos.map((t) => {
        const time = timeAtBeat(player.grid, t.beat);
        const section = jump(
          clock(time) + " · " + number(t.bpm) + " BPM",
          time,
        );
        section.title = "Beat " + t.beat + " at " + time.toFixed(3) + " s";
        section.onclick = () => {
          seek(Math.max(0, time - 1));
          input("beat").value = String(t.beat);
          input("tempo").value = number(t.bpm);
        };
        if (!t.beat || !settings.base.tempos.some((b) => b.beat === t.beat))
          return section;
        const row = document.createElement("div");

        const remove = document.createElement("button");
        remove.className = "remove-tempo";
        remove.textContent = "×";
        remove.setAttribute(
          "aria-label",
          "Remove tempo change at beat " + t.beat,
        );
        remove.onclick = () =>
          apply({
            ...settings,
            base: {
              ...settings.base,
              tempos: settings.base.tempos.filter((b) => b.beat !== t.beat),
            },
          });
        row.append(section, remove);
        return row;
      }),
    );
    for (const pin of settings.pins) {
      const button = jump(
        "Pinned " + pin.beat + " · " + pin.seconds.toFixed(3) + " s",
        pin.seconds,
      );
      button.onclick = () => {
        player.pause();
        seek(pin.seconds);
        input("beat").value = String(pin.beat);
      };
      get("sections").append(button);
    }
    (get("undo") as HTMLButtonElement).disabled = !history.length;
    syncFields();
    draw();
  }
  function apply(next: Settings, remember = true) {
    try {
      const grid = withAnchors(next.base, next.pins);
      if (
        grid.beatZero >= duration ||
        grid.tempos.some((t) => timeAtBeat(grid, t.beat) > duration)
      )
        throw new Error(
          "A change would move a beat marker past the end of the song.",
        );
      if (remember) history.push(settings);
      settings = next;
      player.grid = grid;
      updateRequest();
      player.seek(player.position);
      error.textContent = "";
      refresh();
    } catch (e) {
      error.textContent = (e as Error).message;
    }
  }
  get("undo").onclick = () => {
    if (history.length) apply(history.pop()!, false);
  };
  get("reset").onclick = () => apply(original);
  function shift(delta: number) {
    apply({
      base: { ...settings.base, beatZero: settings.base.beatZero + delta },
      pins: settings.pins.map((p) => ({ ...p, seconds: p.seconds + delta })),
    });
  }
  get("earlier").onclick = () => shift(-0.01);
  get("later").onclick = () => shift(0.01);
  function scale(factor: number) {
    apply({
      base: {
        beatZero: settings.base.beatZero,
        tempos: settings.base.tempos.map((t) => ({
          beat: t.beat * factor,
          bpm: t.bpm * factor,
        })),
      },
      pins: settings.pins.map((p) => ({ ...p, beat: p.beat * factor })),
    });
  }
  get("half").onclick = () => scale(0.5);
  get("double").onclick = () => scale(2);
  get("pin").onclick = () => {
    player.pause();
    const beat = input("beat").valueAsNumber;
    if (!Number.isFinite(beat) || beat < 0) {
      error.textContent = "Choose a nonnegative beat number.";
      return;
    }
    const pins = settings.pins.filter((p) => p.beat !== beat);
    pins.push({ beat, seconds: player.position });
    apply({ ...settings, pins });
  };
  get("set").onclick = () => {
    const beat = input("beat").valueAsNumber,
      bpm = input("tempo").valueAsNumber;
    if (
      !Number.isFinite(beat) ||
      beat < 0 ||
      !Number.isFinite(bpm) ||
      bpm < 20 ||
      bpm > 500
    ) {
      error.textContent = "Choose a valid beat and a tempo from 20 to 500 BPM.";
      return;
    }
    if (settings.pins.some((p) => p.beat > beat)) {
      error.textContent =
        "A later anchor fixes this span. Undo the pin or set the tempo after it.";
      return;
    }
    const tempos = settings.base.tempos.filter((t) => t.beat !== beat);
    tempos.push({ beat, bpm });
    tempos.sort((a, b) => a.beat - b.beat);
    apply({ ...settings, base: { ...settings.base, tempos } });
  };
  if (project) {
    selected = project.selected;
    const set = project.accepted;
    if (set) {
      const review = new Variations(
        restoreCharts(set),
        (meter, seed) =>
          generateBatch(
            set.grid,
            analysis.attacks,
            duration,
            [meter],
            seed,
            set.prefs,
            analysis.vocals,
          ),
        set.seeds,
      );
      active = {
        settings: set.settings,
        grid: set.grid,
        prefs: set.prefs,
        meters: set.meters,
        history: [],
        review,
      };
    }
    if (project.draft) {
      configure(project.draft);
      mode();
    } else restore(active!);
    seek(project.position);
  } else {
    seek(analysis.review[0] ?? 0);
    refresh();
    if (!analysis.review.length) generate();
  }
  savedContent = content();
  get("track").focus();
  const observer = new ResizeObserver(draw);
  observer.observe(wave.parentElement!);
  dispose = () => {
    editing.dispose();
    passages.dispose();
    keyboard.dispose();
    title.oninput = artist.oninput = null;
    saveProject.onclick = null;
    snapshot = undefined;
    savedContent = undefined;
    quiet.removeEventListener("change", mute);
    player.dispose();
    observer.disconnect();
    controls.dispose();
    get("difficulty").replaceChildren();
    get("failed").replaceChildren();
    for (const id of [
      "cancel-settings",
      "undo-set",
      "revert",
      "keep-set",
      "reroll",
      "swap",
      "keep",
      "discard",
      "undo-chart",
    ])
      get(id).onclick = null;
    requested.onchange = available.onchange = null;
    for (const id of [
      "generate",
      "back",
      "save-chart",
      "listen",
      "undo",
      "reset",
      "earlier",
      "later",
      "half",
      "double",
      "pin",
      "set",
      "wave",
    ])
      get(id).onclick = null;
    get("sections").replaceChildren();
    get("review").replaceChildren();
    position.oninput = null;
    click.onchange = null;
    dispose = () => {};
  };
}
