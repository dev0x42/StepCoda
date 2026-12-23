import { comparisonView } from "./comparison.ts";
import { reviewBar } from "./reviewBar.ts";
import { audioExtension, recordingPattern } from "./recording.ts";
import { importProject, type ImportChoice } from "./simfile.ts";
import { meterPicker } from "./meterPicker.ts";
import { scaleTag } from "./scale.ts";
import { visualEditor } from "./visualView.ts";
import { missingVisual, visualFiles } from "./visuals.ts";
import { recorder } from "./recorder.ts";
import { detectSections } from "./structure.ts";
import { checkLocks, lockedRows, overlaps, type BeatRange, type MeterLocks } from "./locks.ts";
import { recoveryControls } from "./recovery.ts";
import { rangeView } from "./rangeView.ts";
import { joinSection } from "./section.ts";
import { structureView } from "./structureView.ts";
import { passageControls } from "./passages.ts";
import type { Passage } from "./passage.ts";
import { compareDifficulty } from "./difficulty.ts";
import { showDifficulty } from "./difficultyView.ts";
import { inspector } from "./inspector.ts";
import { arrowEditor } from "./arrowEditor.ts";
import {
  describeChart,
  maxProjectBytes,
  detectedTiming,
  readProject,
  serializeProject,
  restoreCharts,
  type Settings,
  type Configuration,
  type Project,
} from "./project.ts";
import { decodeTrack } from "./audio.ts";
import { type Metadata } from "./metadata.ts";
import { speedControl, previewBuffer, prepareExport } from "./speed.ts";
import { modeLabel, practice } from "./practice.ts";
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
import { song as demo, demoSha256, timeAtBeat } from "./song.ts";
import { beatAtTime, tempoAtTime, withAnchors } from "./timing.ts";
import { Transport } from "./transport.ts";

const get = (id: string) => document.getElementById(id)!;
const input = (id: string) => get(id) as HTMLInputElement;
const wave = get("wave") as HTMLCanvasElement;
const position = input("position");
const file = input("file");
export const demoSource = (get("audio") as HTMLAudioElement).src;
const demoName = demo.title + " - " + demo.artist + ".mp3";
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
  recovery.refresh();
  get("preview").hidden = false;
}
const recovery = recoveryControls(requestAudio);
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
const generateDemo = get("generate-demo") as HTMLButtonElement;
async function openDemo(project?: Project) {
  const current = beginFileRead();
  generateDemo.disabled = true;
  try {
    const response = await fetch(demoSource);
    if (!response.ok) throw new Error();
    const music = await response.blob();
    if (current())
      await loadTrack(
        new File([music], demoName, { type: "audio/mpeg" }),
        project,
      );
  } catch {
    if (current())
      get("failure").textContent =
        "Could not open the demo. Reload the page to try again.";
  } finally {
    generateDemo.disabled = false;
  }
}
generateDemo.onclick = () => void openDemo();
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
    const project = readProject(content);
    if (canReplaceSong()) requestAudio(project);
  } catch (e) {
    if (!current()) return;
    get("failure").textContent = (e as Error).message;
    get("open-project").focus();
  }
};
export function requestAudio(project: Project) {
  beginFileRead();
  dismissProject();
  // Only the artist tag changed. Reconnect previously bundled demo
  // projects without changing fingerprint checks for user recordings.
  if (
    project.source.name === "Signal Relay - DDR Song Creator.mp3" &&
    project.source.sha256 ===
      "7be592ab15725eeca6e07400befa971d9b9542b6468f905ae5b5908c1557fac8"
  ) {
    project = {
      ...project,
      source: { ...project.source, name: demoName, sha256: demoSha256 },
      metadata:
        project.metadata.artist === "DDR Song Creator"
          ? { ...project.metadata, artist: demo.artist }
          : project.metadata,
    };
  }
  linking = project;
  get("project-name").textContent = linking.metadata.title || "Saved project";
  get("project-prompt").textContent =
    "Choose " +
    linking.source.name +
    " or a renamed copy. Your audio stays on this device.";
  get("relink").hidden = false;
  get("match").focus();
  // loadTrack checks the saved fingerprint before restoring any chart.
  if (project.source.name === demoName && project.source.sha256 === demoSha256)
    void openDemo(project);
}
get("match").onclick = () => input("project-audio").click();
get("dismiss").onclick = () => {
  cancel();
  dismissProject();
  get("open-project").focus();
};
input("project-audio").onchange = () => {
  const audioFile = chosen(input("project-audio"));
  if (audioFile && linking) void loadTrack(audioFile, linking);
};
get("choose").onclick = () => file.click();

file.onchange = () => {
  const audioFile = chosen(file);
  if (!audioFile || !canReplaceSong()) return;
  dismissProject();
  void loadTrack(audioFile);
};
export async function loadTrack(
  audioFile: File,
  project?: Project,
  signal?: AbortSignal,
  choice?: ImportChoice,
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
      audioFile,
      job.signal,
      (label) => {
        get("progress").textContent = label;
      },
      project,
      choice?.sha256 ?? project?.source.sha256,
      choice ? { timing: choice.score.timing, review: [] } : project?.detected,
    );
    if (!current() || job.signal.aborted) return false;
    const { buffer, analysis, sha256, fields } = result;
    if (choice) {
      project = importProject(choice, { name: audioFile.name, sha256, duration: buffer.duration });
      if (!canReplaceSong()) return false;
    }
    pauseSong();
    cancelAnimationFrame(animation);
    dispose();
    context = result.context;
    transport = new Transport(context, buffer, analysis.timing);
    dismissProject();
    showTrack(audioFile, transport, analysis, sha256, project?.metadata ?? fields, project);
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
  audioFile: File,
  player: Transport,
  analysis: Analysis,
  sha256: string,
  fields: Metadata,
  project?: Project,
) {
  get("preview").hidden = true;
  get("editor").hidden = get("demo").hidden = false;
  get("title").textContent = "Beat timing";
  const filename = audioFile.name.replace(recordingPattern, "");
  const isDemo = audioFile.name === demoName && sha256 === demoSha256;
  get("source-label").textContent = project
    ? "Project · " + audioFile.name
    : isDemo
      ? "Demo song"
      : "Local " + audioExtension(audioFile.name).toUpperCase();
  const duration = player.buffer.duration;
  let autosave: ReturnType<typeof recovery.start> | undefined;
  const changed = () => autosave?.changed();
  const visuals = visualEditor(
    project?.visuals,
    duration,
    () => player.position,
    () => { draw(); changed(); },
  );
  const title = input("song-title"),
    artist = input("song-artist");
  title.value = fields.title;
  artist.value = fields.artist;
  (get("metadata") as HTMLDetailsElement).open = false;
  const details = () => ({ title: title.value, artist: artist.value });
  const songInfo = () => localSong(audioFile.name, player.grid, details());
  function updateDetails() {
    changed();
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
  let workspace: import("./practice.ts").Mode = "Edit";
  const speed = speedControl(
    get("editor").querySelector(".player")!,
    async (rate, signal) => {
      const audio = await previewBuffer(player.buffer, rate, signal);
      signal.throwIfAborted();
      player.setSpeed(rate, audio);
      lastPass = 0;
      keyboard.seek(player.position);
      draw();
    },
    project?.exportPercent,
    draw,
  );
  const keyboard = practice(
    get("editor").querySelector<HTMLElement>(".player")!,
    {
      rate: () => player.rate,
      change(next) {
        workspace = next;
        select(chart!);
      },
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
  function choice(meter: number, checked: boolean) {
    const label = document.createElement("label");
    const control = document.createElement("input");
    control.type = "radio";
    control.name = "preview-meter";
    control.value = String(meter);
    control.checked = checked;
    label.append(control, String(meter));
    return label;
  }
  const picker = meterPicker(requested, "scale");
  const selectedMeters = picker.meters;
  interface SetState extends Configuration {
    locks: MeterLocks;
    review: Variations;
    history: Settings[];
  }
  const saveProject = get("save-project") as HTMLButtonElement;
  function projectStatus(comparing = false) {
    saveProject.disabled = comparing || !sha256;
    const share = get("share-chart") as HTMLButtonElement;
    share.hidden = !chart;
    share.disabled = saveProject.disabled;
    (get("add-to-pack") as HTMLButtonElement).disabled = saveProject.disabled;
    get("project-help").textContent = !sha256
      ? "Use localhost or HTTPS to save projects."
      : comparing
        ? "Keep or discard changes before saving."
        : "Keep your original recording. You’ll need it to reopen this project.";
    if (isDemo && !saveProject.disabled) {
      const link = document.createElement("a");
      link.href = demoSource;
      link.download = demoName;
      link.textContent = "Save demo MP3";
      get("project-help").replaceChildren(
        "Demo projects reconnect automatically. ",
        link,
        " for use in packs.",
      );
    }
  }
  let active: SetState | undefined,
    previousSet: SetState | undefined,
    pending = false;
  let selected = 7;
  let previousMeter = selected;
  let packing: AbortController | undefined;
  let lastPass = 0;
  let section: Passage | undefined;
  type RerollScope = Passage | "meter";
  let comparisonScope: RerollScope | undefined;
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
      changed,
      reroll: {
        button: get("reroll-loop") as HTMLButtonElement,
        feedback: get("roll-feedback"),
        run(range) {
          autosave?.flush();
          const review = active!.review;
          const next = review.rerollLoop(
            selected, player.grid, range, active!.prefs, locks(), !!comparisonScope && comparisonScope !== "meter",
          );
          finishReroll(next, range);
        },
      },
      swap: () => get("swap").click(),
      open(mark) {
        if (active?.review.candidate || pending) return false;
        const target = charts.find((c) => c.meter === mark.meter);
        if (!target || (target.scale ?? "classic") !== (mark.scale ?? "classic")) return false;
        select(target);
        available.querySelector<HTMLInputElement>(
          'input[value="' + mark.meter + '"]',
        )!.checked = true;
        return true;
      },
    },
    project?.bookmarks,
  );
  const decision = reviewBar(get("editor"));
  const events = new AbortController();
  const split = comparisonView(get("split-preview"), get("compare-tools"), get("comparison-key"), pointer => {
    const playing = player.playing;
    if (pointer && playing) player.pause();
    draw();
    return playing;
  }, events.signal);
  function closeComparison() {
    if (split.dirty) protectDrafts(false);
    if (comparisonScope) {
      get("roll-actions").prepend(get("reroll"), get("reroll-loop"));
      get("reroll").hidden = !!active?.review.candidate;
      get("again").hidden = get("swap").hidden = !!section;
      get("roll-actions").after(get("roll-feedback"));
      get("compare-proposal").hidden = false;
      decision.placeRerollReview();
      comparisonScope = undefined;
    }
    split.close();
  }
  const inspection = inspector(get("failed"), { play: passages.playRange, seek, draw });
  const structure = structureView(get("failed"), analysis.waveform, duration, {
    grid: () => player.grid,
    seek,
    now: () => player.position,
    change(sections) {
      const next = { ...settings, sections };
      if (!chart) return apply(next);
      // A label or boundary correction changes no notes or timing. Keep all
      // meter histories and use the corrected map on the next reroll.
      if (!active || pending || active.review.candidate || recording.active) return;
      clearMovedLoop(next);
      history.push(settings);
      active.history = [...history];
      active.settings = settings = next;
      showStructure();
      changed();
      draw();
    },
    loop: (range) => {
      if (range) {
        passages.playRange(range);
        if (chart) generated.scrollIntoView({ block: "center" });
      } else passages.repeat();
      draw();
    },
  });
  const automatic = new WeakMap<
    typeof player.grid,
    ReturnType<typeof detectSections>
  >();
  function songSections(grid = player.grid, config = settings) {
    if (config.sections) return config.sections;
    if (!automatic.has(grid))
      automatic.set(
        grid,
        detectSections(grid, analysis.attacks, duration, analysis.vocals),
      );
    return automatic.get(grid)!;
  }
  function showStructure() {
    structure.update(songSections(), !chart, !!settings.sections);
  }
  function clearMovedLoop(next: Settings) {
    if (!passages.loop) return;
    // Renaming leaves both ends of the current loop at the same song times.
    const previous = songSections();
    if (next.base !== settings.base || next.pins !== settings.pins ||
        next.sections?.length !== previous.length ||
        next.sections.some((s, i) => s.start !== previous[i].start))
      passages.clear();
  }
  const emptyLocks: BeatRange[] = [];
  const locks = () => active?.locks[selected] ?? emptyLocks;
  const controls = patternControls(updateRequest);
  const regenerate = input("regenerate");
  regenerate.checked = false;
  regenerate.onchange = updateRequest;
  function sameInputs(prefs: Preferences, meter: number) {
    return (
      active &&
      !regenerate.checked &&
      (active.scale ?? "classic") === picker.scale &&
      JSON.stringify(styleFor(active.prefs, meter)) ===
        JSON.stringify(styleFor(prefs, meter)) &&
      JSON.stringify(active.grid) === JSON.stringify(player.grid)
    );
  }
  const settingsToggle = get("back") as HTMLButtonElement;
  function levelChanges(previous: GeneratedChart[], meters: number[], changed: number[]) {
    const existing = previous.map(c => c.meter);
    return {
      added: changed.filter(m => !existing.includes(m)),
      removed: existing.filter(m => !meters.includes(m)),
      replaced: changed.filter(m => existing.includes(m)),
    };
  }
  function requestPlan() {
    const meters = selectedMeters();
    const prefs = controls.read();
    const unchanged = meters.filter(
      (m) =>
        sameInputs(prefs, m) &&
        active?.review.charts.some((c) => c.meter === m),
    );
    const changed = meters.filter((m) => !unchanged.includes(m));
    const changes = levelChanges(active?.review.charts ?? [], meters, changed);
    const preview = !!(changed.length || active?.meters.some(m => !meters.includes(m)));
    const apply =
      active &&
      (JSON.stringify(active.prefs) !== JSON.stringify(prefs) ||
        JSON.stringify(active.settings) !== JSON.stringify(settings));
    return {
      meters,
      prefs,
      unchanged,
      changed,
      ...changes,
      preview,
      apply,
    };
  }
  function updateRequest() {
    changed();
    const { meters, added, removed, replaced, preview, apply } = requestPlan();
    const protectedMeters = Object.keys(active?.locks ?? {}).map(Number);
    const invalidates = protectedMeters.length && (
      (active?.scale ?? "classic") !== picker.scale ||
      JSON.stringify(active?.grid) !== JSON.stringify(player.grid) ||
      protectedMeters.some((m) => removed.includes(m))
    );
    build.disabled = !meters.length || !!invalidates;
    summary.textContent = invalidates
      ? "Cancel changes and unlock meters " + protectedMeters.join(", ") +
        " before changing timing, switching scales or removing a locked meter."
      : !meters.length ? "Select at least one meter." : "";
    get("impact").textContent = build.disabled ? summary.textContent : !active
      ? ""
      : [
          (active.scale ?? "classic") !== picker.scale ? "Changing the scale regenerates every selected chart. Review before keeping." : "",
          added.length ? "Add " + added.join(", ") + "." : "",
          removed.length ? "Remove " + removed.join(", ") + "." : "",
          replaced.length
            ? "Review changes to " +
              replaced.join(", ") +
              " before replacing your current charts."
            : "",
        ]
          .filter(Boolean)
          .join(" ");
    build.textContent = !active
      ? analysis.review.length ? "Generate anyway" : "Generate charts"
      : preview
        ? "Preview changes"
        : "Apply settings";
    build.hidden = !!active && !preview && !apply;
    get("cancel-settings").hidden = !active || build.hidden;
  }
  requested.onchange = updateRequest;

  const recording = recorder({
    player,
    context,
    passages,
    current: () => chart!,
    step: (): import("./edit.ts").GridStep => editing.step,
    ready: () => !speed.busy && !packing,
    beforeTake: () => autosave?.flush(),
    blocked() {
      const range = passages.range;
      if (!chart || !range || !locks().length) return false;
      const beats = {
        start: beatAtTime(player.grid, range.start) + 1e-7,
        end: beatAtTime(player.grid, range.end) - 1e-7,
      };
      const locked = lockedRows(chart.notes, locks());
      return locks().some((r) => overlaps(r, beats)) ||
        chart.notes.some((n) => locked(n) && n.beat >= beats.start - 2e-7 && n.beat < beats.end);
    },
    lock(locked) {
      for (const el of [
        passages.panel,
        structure.panel,
        speed.panel,
        keyboard.modes,
        get("single-actions"),
        get("song-packs"),
        get("metadata"),
        get("visuals"),
        available,
        get("sections"),
        get("review"),
        get("pace-review"),
        inspection.panel,
        get("difficulty-ratings"),
        get("difficulty"),
        get("variations"),
        get("failed"),
        get("snap-control"),
      ])
        el.inert = locked;
      save.disabled = settingsToggle.disabled = locked;
      projectStatus(locked);
      if (locked)
        get("project-help").textContent =
          "Save or revert your take before leaving.";
    },
    refresh() {
      cancelAnimationFrame(animation);
      animate();
    },
    exit(original, next) {
      workspace = "Edit";
      keyboard.change(workspace);
      if (next) editing.commit(original, next);
      else select(original);
    },
  });
  passages.panel.before(get("variations"), get("edit-tools"));
  get("find-section").onclick = () => {
    structure.panel.open = true;
    structure.panel.querySelector("select")!.focus({ preventScroll: true });
    structure.panel.scrollIntoView({ block: "start" });
  };
  get("find-levels").onclick = () => {
    get("track").focus({ preventScroll: true });
    get("track").scrollIntoView({ block: "start" });
  };
  const editing = arrowEditor(generated, {
    showFeet: () => inspection.showFeet,
    current: (): GeneratedChart => split.current ?? recording.draft ?? chart!,
    changes: () => split.changes,
    locks,
    marks() {
      const { start, end } = passages.marks;
      const beat = (s?: number) =>
        s === undefined ? undefined : beatAtTime(player.grid, s);
      return { start: beat(start), end: beat(end) };
    },
    validate(notes) {
      checkLocks(split.current ?? chart!, notes, locks());
      recording.validate(notes);
    },
    minimumHold: () => (recording.draft ? 1 : 0),
    onSnap: draw,
    grid: () => player.grid,
    position: () => player.position,
    duration,
    seek,
    update(next) {
      if (split.open) {
        const wasDirty = split.dirty;
        split.update(next);
        if (split.dirty !== wasDirty) protectDrafts(split.dirty);
        draw();
        return;
      }
      if (recording.draft) {
        recording.correct(next);
        draw();
        return;
      }
      const review = active!.review;
      charts = review.charts = review.charts.map((c) =>
        c.meter === next.meter ? next : c,
      );
      summary.textContent = "";
      select(next);
    },
  });
  const ranges = rangeView(structure.panel, {
    grid: () => player.grid,
    duration,
    chart: () => chart!,
    locks,
    change(next) {
      changed();
      const map = active!.locks;
      if (next.length) map[selected] = next;
      else delete map[selected];
      draw();
    },
    loop: () => passages.range,
    section: structure.selected,
    now: () => player.position,
    paste(notes) {
      editing.commit(chart!, describeChart({ ...chart!, notes, edited: true }, player.grid));
    },
    seek,
  });
  function select(next: GeneratedChart) {
    closeComparison();
    changed();
    chart = next;
    selected = chart.meter;
    const review = active!.review;
    const slot =
      chartSlots(charts)[charts.findIndex((c) => c.meter === selected)];
    const { Holds, Jumps } = chart.counts;
    const hands = chart.edited ? handRows(chart.notes).length : 0;
    get("view").textContent =
      (review.candidate ? "Preview" : modeLabel(workspace)) +
      (chart.scale === "modern" ? " · Modern " : " · Meter ") +
      selected +
      (review.candidate ? (chart === review.candidate ? " · Version B" : " · Version A") : "");
    keyboard.modes.inert = !!review.candidate || pending;
    get("viewing").textContent = "Viewing · " + selected;
    get("chart-details").textContent =
      "Game slot: " + slot + " (assigned by level order)" +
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
      (chart.version === "import" ? " · Imported · Inferred feet" : chart.edited ? " · Edited" : "");
    const current = (pending ? previousSet : active)?.review.charts.find(
      (c) => c.meter === selected,
    );
    const proposal = review.candidate ?? (pending ? chart : undefined);
    showDifficulty(
      get("difficulty"),
      chart,
      player.grid,
      seek,
      { song: sha256, rate: () => player.rate, pause: () => player.pause(), draw },
      current && proposal && current !== proposal && current.scale === proposal.scale
        ? compareDifficulty(current.stats, proposal.stats, chart.scale)
        : undefined,
    );
    const style = styleFor(active!.prefs, selected);
    const rows = rowsOf(chart.notes, player.grid);
    const span = Math.max(1, rows.at(-1)!.time - rows[0].time);
    const stamina = staminaReport(rows, player.grid, style);
    inspection.panel.hidden = !!review.candidate || pending || workspace === "Create";
    if (!inspection.panel.hidden) inspection.update(rows, player.grid, duration, style, chart.version === "import");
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
    structure.panel.inert = !!candidate || recording.active;
    structure.fields.disabled = pending;
    passages.show(true, {
      compare: !!candidate,
      isNew: trying,
      section: !!section,
      pending: pending || workspace === "Create",
    });
    get("variations").hidden = workspace === "Create";
    get("roll-actions").hidden = pending || (!!candidate && !section);
    get("reroll").hidden = !!candidate;
    get("compare-heading").textContent = section ? "Review loop changes" : "Review meter " + selected;
    get("compare").hidden = !candidate;
    get("again").hidden = get("swap").hidden = !!section;
    get("replace-set").hidden = !pending;
    get("switch-levels").hidden = charts.length < 2;
    if (pending) get("replace-set").querySelector("strong")!.textContent =
      "Preview · " + (active!.scale === "modern" ? "Modern " : "Classic ") +
      charts.map(c => c.meter).join(", ");
    get("undo-set").hidden = !previousSet || pending || !!candidate;
    get("reroll").textContent = "Reroll " + selected;
    get("compare-steps").hidden = !!candidate || !review.canCompare(selected);
    get("undo-chart").hidden = !!candidate || !review.canUndo(selected);
    get("undo-chart").textContent = chart.edited
      ? "Restore previous " + selected
      : "Undo " + selected;
    const replacing = charts.find((c) => c.meter === selected)?.edited;
    get("swap").textContent = trying ? "View current" : "View new";
    get("compare-label").textContent =
      (trying ? "Version B · New steps" : "Version A · Current steps") +
      " · Variation " +
      (chart.seed + 1) +
      (section
        ? ". Check edits inside the loop. Crossing holds stay."
        : replacing
          ? locks().length
            ? ". Unlocked manual edits may be replaced."
            : ". Replacing this meter will remove your manual edits."
          : ".");
    const protectedRanges = locks();
    if (protectedRanges.length) {
      const [first] = protectedRanges;
      get("compare-label").textContent += protectedRanges.length === 1
        ? " Locked beats " + (+first.start.toFixed(3)) + "–" + (+first.end.toFixed(3)) + " stay unchanged."
        : " All " + protectedRanges.length + " locked ranges stay unchanged.";
    }
    const lostEdits =
      previousSet?.review.charts
        .filter((old) => old.edited && !charts.includes(old))
        .map((c) => c.meter) ?? [];
    get("keep-set").textContent = lostEdits.length
      ? "Replace edited charts"
      : "Keep new set";
    if (previousSet) {
      const old = previousSet.review.charts;
      const { added, removed, replaced } = levelChanges(
        old,
        charts.map(c => c.meter),
        charts.filter(c => !old.includes(c)).map(c => c.meter),
      );
      const messages = [];
      if (added.length)
        messages.push("Add " + added.join(", ") + ".");
      if (replaced.length)
        messages.push("Review new steps for " + replaced.join(", ") + ".");
      if (removed.length)
        messages.push("Keeping this set removes " + removed.join(", ") + ".");
      if (lostEdits.length) {
        const protectedEdits = lostEdits.some((meter) => active!.locks[meter]);
        messages.push(protectedEdits
          ? "Review unlocked manual edits on " + lostEdits.join(", ") + ". Locked ranges stay unchanged."
          : "This removes manual edits on " + lostEdits.join(", ") + ".");
      }
      get("set-label").textContent =
        messages.join(" ") ||
        "Only the settings changed. All steps are unchanged.";
    }
    decision.update(pending ? "set" : candidate ? (section ? "loop" : "chart") : undefined);
    settingsToggle.disabled = !!candidate || pending;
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
  const timingButton = get("work-timing");
  const warning = get("uncertain");
  const corrections = get("correct-timing");
  const timingActions = get("timing-actions");
  function advanced(open: boolean) {
    get("adjust").hidden = !open;
    (get("tempo-map") as HTMLDetailsElement).open = open;
    corrections.setAttribute("aria-expanded", String(open));
    corrections.textContent = open ? "Hide adjustments" : "Adjust timing";
  }
  corrections.onclick = () => {
    advanced(get("adjust").hidden);
    if (!get("adjust").hidden) get("adjust").scrollIntoView({ block: "nearest" });
  };
  function showTiming(open: boolean) {
    wave.hidden = !open;
    generated.hidden = open;
    timingButton.setAttribute("aria-expanded", String(open));
    timingButton.textContent = open ? "Back to arrows" : "Adjust timing";
    advanced(open && warning.hidden);
    if (!chart) {
      get("view").textContent = open ? "Beat preview" : "Current chart · " + selected;
      click.checked = player.click = open;
    }
  }
  timingButton.onclick = () => {
    showTiming(wave.hidden);
    syncFields();
    draw();
    if (!wave.hidden) wave.scrollIntoView({ block: "nearest" });
  };
  function mode(watch = false) {
    closeComparison();
    const hadFocus = get("editor").contains(document.activeElement);
    charts = watch ? active!.review.charts : [];
    chart = charts.find((c) => c.meter === selected) ?? charts[0];
    if (!watch) {
      workspace = "Edit";
      keyboard.change("Edit");
      editing.setActive(false);
    }
    get("failed").hidden = false;
    get("chart-settings").hidden = watch;
    settingsToggle.hidden = !active;
    if (!watch) settingsToggle.disabled = false;
    settingsToggle.setAttribute("aria-expanded", String(!watch));
    get("meter-preview").hidden = get("variations").hidden = !watch;
    get("ratings-panel").hidden = get("pattern-report").hidden = !watch;
    timingButton.hidden = !active;
    const reviewing = !active && analysis.review.length > 0;
    player.previewIntro = reviewing && analysis.review.some(
      t => analysis.reviewReasons?.[t] === "opening",
    );
    warning.hidden = timingActions.hidden = !reviewing;
    if (reviewing) timingActions.append(build);
    else get("cancel-settings").before(build);
    if (!watch && active) controls.forChart(selected);
    if (!watch) {
      decision.update();
      inspection.panel.hidden = true;
    }
    get("cancel-settings").hidden = watch || !active;
    get("regenerate-option").hidden = !active;
    if (watch) regenerate.checked = false;
    available.replaceChildren(
      ...charts.map((c) => choice(c.meter, c === chart)),
    );
    get("sections")
      .querySelectorAll<HTMLButtonElement>(".remove-tempo")
      .forEach((button) => (button.hidden = watch));
    showStructure();
    showTiming(!watch && (!active || JSON.stringify(active.grid) !== JSON.stringify(player.grid)));
    save.hidden = !watch;
    get("title").textContent = active ? "Chart studio" : "Chart settings";
    const zipSet = pending ? previousSet : active;
    const included = zipSet?.review.charts ?? [];
    const zipLevels = included.map(c => c.meter).join(", ");
    get("ready").textContent = zipSet
      ? "Levels in ZIP · " + (zipSet.scale === "modern" ? "Modern " : "Classic ") +
        zipLevels + " · " + included.length +
        (included.length === 1 ? " chart ready." : " charts ready.") +
        (pending || !watch ? " Changes need approval." : " Press ▶ Play to listen or open Chart settings to change levels.")
      : "";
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
      save.textContent = "Download ZIP · " + zipLevels + " ↓";
      showFailures(active!.review);
      select(chart);
    } else {
      passages.show(false);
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
  function renderVariation(meter: number, seed: number) {
    const set = active!;
    return generateBatch(set.grid, analysis.attacks, duration, [meter], seed,
      set.prefs, analysis.vocals, set.scale, songSections(set.grid, set.settings));
  }
  function generate() {
    autosave?.flush();
    try {
      const grid = player.grid;
      const scale = picker.scale;
      const { meters, prefs, changed, unchanged, preview, apply } =
        requestPlan();
      const sections = songSections();
      const render = (list: number[], seed = 0) =>
        generateBatch(
          grid,
          analysis.attacks,
          duration,
          list,
          seed,
          prefs,
          analysis.vocals,
          scale,
          sections,
        );
      if (!active || preview || apply) {
        const batch = changed.length
          ? render(changed)
          : { charts: [], failed: [] };
        if (!batch.charts.length && !unchanged.length) {
          summary.textContent = batch.failed
            .map((f) => "Meter " + f.meter + " · " + f.reason)
            .join(" ");
          return;
        }
        // A failed join must never turn a locked meter into a missing chart.
        for (const meter of changed) {
          const protectedRanges = active?.locks[meter];
          if (!protectedRanges) continue;
          const original = active!.review.charts.find((c) => c.meter === meter)!;
          const index = batch.charts.findIndex((c) => c.meter === meter);
          let merged;
          for (let seed = 0; index >= 0 && seed < 8 && !merged; seed++) {
            const proposal = seed ? render([meter], seed).charts[0] : batch.charts[index];
            if (proposal) merged = joinSection(
              original, proposal, grid, { start: 0, end: duration + 1 },
              prefs, protectedRanges, true,
            );
          }
          if (!merged)
            throw new Error("Meter " + meter + " cannot fit these settings around its locks. The current charts are unchanged.");
          batch.charts[index] = merged;
        }
        const review = new Variations(batch, renderVariation);
        if (active) review.carryOver(active.review, unchanged);
        if (preview) {
          previousSet = active;
          previousMeter = selected;
        }
        if (changed.length === 1 && !review.failed.length)
          selected = changed[0];
        pending = !!active && preview;
        active = {
          ...scaleTag(scale),
          review,
          locks: { ...active?.locks },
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
  function finishReroll(next: GeneratedChart, scope: RerollScope) {
    const review = active!.review;
    selected = next.meter;
    charts = review.charts;
    section = review.candidate && scope !== "meter" ? scope : undefined;
    summary.textContent = "";
    if (scope === "meter" || workspace === "Play") player.pause();
    if (workspace !== "Edit") {
      workspace = "Edit";
      keyboard.change(workspace);
    }
    select(next);
    if (scope !== "meter") seek(scope.start);
    showComparison(scope);
  }
  function tryNext(meter: number) {
    autosave?.flush();
    const review = active!.review;
    if (section || pending) return;
    const current = review.charts.find(c => c.meter === meter);
    const original = comparisonScope === "meter" && meter === selected && !current?.edited
      ? review.beforeUndo(meter) : undefined;
    try {
      const next = active!.locks[meter]
        ? review.trySection(meter, player.grid, { start: 0, end: duration + 1 },
            active!.prefs, active!.locks[meter], original)
        : review.tryNext(meter, original);
      if (!current) {
        // A previously failed meter has no earlier version to compare.
        selected = meter;
        mode(true);
        return;
      }
      if (!current.edited) review.keep(!!original);
      finishReroll(next, "meter");
    } catch (e) {
      const feedback = comparisonScope === "meter" ? get("roll-feedback") : summary;
      feedback.textContent = (e as Error).message;
    }
  }
  function configure(set: Configuration) {
    settings = set.settings;
    player.grid = set.grid;
    player.seek(player.position);
    picker.set(set.scale, set.meters);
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
    if (!pending && Object.keys(active!.locks).length) {
      try {
        for (const c of charts) {
          const list = active!.locks[c.meter];
          if (!list) continue;
          const prior = old.review.charts.find((x) => x.meter === c.meter);
          if (!prior || c.scale !== prior.scale ||
              JSON.stringify(old.grid) !== JSON.stringify(active!.grid) ||
              JSON.stringify(old.locks[c.meter]) !== JSON.stringify(list))
            throw new Error("This set would remove a lock. Unlock the affected meters first.");
          checkLocks(c, prior.notes, list);
        }
      } catch (error) {
        summary.textContent = (error as Error).message;
        return;
      }
    }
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
    selected = previousMeter;
    restore(old);
  };
  get("keep-set").onclick = () => {
    pending = false;
    mode(true);
  };
  get("again").onclick = get("reroll").onclick = () => tryNext(selected);
  get("swap").onclick = () => {
    const candidate = active!.review.candidate!;
    select(
      chart === candidate
        ? charts.find((c) => c.meter === selected)!
        : candidate,
    );
  };
  // Keep edits private to each pane until the player chooses a side.
  function protectDrafts(dirty: boolean) {
    const proposal = !!active?.review.candidate;
    const blocked = dirty || proposal;
    keyboard.modes.inert = structure.panel.inert = blocked;
    passages.panel.inert = dirty;
    inspection.panel.inert = dirty;
    get("undo-set").inert = dirty;
    get("failed").inert = dirty;
    for (const box of available.querySelectorAll("input")) box.disabled = blocked;
    settingsToggle.disabled = save.disabled = blocked;
    projectStatus(blocked);
    get("close-comparison").hidden = dirty && proposal;
    if (dirty) get("project-help").textContent = "Choose a version before saving comparison edits.";
  }
  function chooseDraft(index: number) {
    const next = split.edited(index);
    if (!next) return;
    const review = active!.review;
    charts = review.charts = review.charts.map(c => c.meter === selected ? next : c);
  }
  function resolveProposal(keep: boolean) {
    const review = active!.review;
    if (keep) review.keep();
    else review.candidate = undefined;
    chooseDraft(keep ? 1 : 0);
    review.finishComparison(selected);
    mode(true);
  }
  get("keep").onclick = () => resolveProposal(true);
  get("discard").onclick = () => resolveProposal(false);
  function showComparison(scope?: RerollScope) {
    const review = active!.review;
    const proposal = review.candidate;
    const current = review.charts.find(c => c.meter === selected)!;
    const previous = proposal ? current : review.beforeUndo(selected);
    if (!previous) return;
    if (workspace === "Play") {
      workspace = "Edit";
      keyboard.change(workspace);
      select(chart!);
    }
    const restoreButton = get("use-previous") as HTMLButtonElement;
    restoreButton.hidden = !!proposal;
    try {
      checkLocks(current, previous.notes, locks());
      restoreButton.disabled = false;
    } catch {
      restoreButton.disabled = true;
    }
    comparisonScope = scope;
    const retry = get(scope === "meter" ? "reroll" : "reroll-loop");
    get("close-comparison").textContent = scope ? (proposal ? "Single view" : "Use new") : "Close comparison";
    if (scope) {
      // Keep one retry action with the decisions, including its error message.
      retry.hidden = false;
      if (proposal) {
        get("again").hidden = get("swap").hidden = true;
        get("keep").after(retry, get("roll-feedback"));
      } else {
        get("comparison-key").before(retry, get("roll-feedback"));
      }
      get("compare-proposal").hidden = true;
    }
    split.show(previous, proposal ?? current, !!scope, !!locks().length, restoreButton.disabled);
    decision.placeRerollReview(get("close-comparison"));
    draw();
    const stacked = !!scope && window.matchMedia("(max-width: 700px)").matches;
    (scope ? retry : get("close-comparison")).focus({ preventScroll: stacked || !!proposal });
    if (stacked || proposal) {
      const top = get("compare-tools").getBoundingClientRect().top;
      if (stacked || top < 0 || top > window.innerHeight / 4)
        window.scrollBy(0, top - 8);
    }
  }
  get("compare-proposal").onclick = () => showComparison(section ?? "meter");
  get("compare-steps").onclick = () => showComparison();
  get("close-comparison").onclick = () => {
    const scope = comparisonScope;
    const proposal = !!active!.review.candidate;
    if (split.dirty) {
      if (proposal) return;
      chooseDraft(1);
      active!.review.finishComparison(selected);
      mode(true);
      return;
    }
    if (scope && !proposal) {
      active!.review.finishComparison(selected);
      get("compare-steps").hidden = true;
    }
    closeComparison();
    draw();
    const focus = proposal ? "compare-proposal" : !scope ? "compare-steps"
      : scope === "meter" ? "reroll" : "reroll-loop";
    get(focus).focus({ preventScroll: true });
  };
  get("use-previous").onclick = get("undo-chart").onclick = (event) => {
    const prior = active!.review.beforeUndo(selected);
    try {
      if (prior) checkLocks(chart!, prior.notes, locks());
    } catch (error) {
      summary.textContent = (error as Error).message;
      return;
    }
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
    if (event.currentTarget === get("use-previous")) {
      chooseDraft(0);
      active!.review.finishComparison(selected);
    }
    mode(true);
  };
  get("generate").onclick = generate;
  settingsToggle.onclick = () => {
    if (!chart && active) {
      const { apply, preview } = requestPlan();
      if ((apply || preview) && !window.confirm(
        "Discard unapplied settings and close Chart settings?",
      )) return;
      restore(active);
      settingsToggle.focus({ preventScroll: true });
      return;
    }
    player.pause();
    speed.original();
    mode();
    syncFields();
    draw();
  };
  snapshot = () => {
    if (
      visuals.busy ||
      split.dirty ||
      !sha256 ||
      pending ||
      recording.active ||
      active?.review.candidate
    )
      return;
    const accepted = active && {
      ...scaleTag(active.scale),
      settings: active.settings,
      ...(Object.keys(active.locks).length ? { locks: active.locks } : {}),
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
          ...scaleTag(picker.scale),
          meters: selectedMeters(),
          prefs: controls.read(),
        };
    return {
      file: audioFile,
      project: structuredClone({
        source: { name: audioFile.name, sha256, duration },
        metadata: details(),
        ...(visuals.value ? { visuals: visuals.value } : {}),
        ...passages.snapshot(),
        ...(speed.exportAt ? { exportPercent: speed.exportAt } : {}),
        detected: detectedTiming(analysis),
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
    if (packing) {
      packing.abort();
      return;
    }
    if (!chart || recording.active || split.dirty || pending || active?.review.candidate)
      return;
    if (visuals.busy || missingVisual(visuals.value)) {
      (get("visuals") as HTMLDetailsElement).open = true;
      summary.textContent = visuals.busy
        ? "Wait for the visual to finish loading."
        : "Relink or remove missing files under Pictures & video.";
      get("visuals").scrollIntoView({ block: "nearest" });
      return;
    }
    const selected = charts;
    const focused = document.activeElement === save;
    const task = (packing = new AbortController());
    recording.update(workspace === "Create");
    const label = save.textContent;
    save.textContent = "Cancel download";
    try {
      const track = songInfo();
      track.visuals = structuredClone(visuals.value);
      get("visuals").inert = true;
      const percent = speed.exportAt;
      if (percent)
        summary.textContent =
          "Rendering " + track.title + " at " + percent + "%…";
      const audio = await audioFile.arrayBuffer();
      if (transport !== player || charts !== selected) return;
      const result = await prepareExport(audio, track, percent, task.signal);
      if (
        transport !== player ||
        charts !== selected ||
        pending ||
        active?.review.candidate
      )
        return;
      const assets = await visualFiles(track.visuals);
      if (transport !== player || charts !== selected || task.signal.aborted)
        return;
      downloadSong(selected, result.bytes, result.song, assets);
      summary.textContent = "Extract the ZIP into your StepMania Songs folder.";
    } catch {
      if (transport === player)
        summary.textContent = task.signal.aborted
          ? "Download cancelled."
          : "Could not package " + songInfo().title + ". Try original speed.";
    } finally {
      packing = undefined;
      if (transport === player) {
        recording.update(workspace === "Create");
        get("visuals").inert = false;
        save.textContent = label;
        save.disabled = split.dirty || pending || !!active?.review.candidate;
        if (focused && document.activeElement === document.body)
          save.focus({ preventScroll: true });
      }
    }
  };

  function draw() {
    if (comparisonScope && comparisonScope !== "meter" &&
        (passages.marks.start !== comparisonScope.start ||
          passages.marks.end !== comparisonScope.end)) closeComparison();
    const now = player.position;
    structure.draw(now, passages.loop);
    visuals.sync(now, player.playing, player.rate);
    speed.draw(
      recording.draft ?? chart,
      player.grid,
      now,
      duration,
      player.rate,
      !get("difficulty").hidden && !recording.draft,
    );
    position.value = String(now);
    get("elapsed").textContent = clock(now) + " / " + clock(duration);
    get("exact").textContent = now.toFixed(3) + " s";
    get("rate").textContent = number(
      tempoAtTime(player.grid, now).bpm * player.rate,
    );
    get("listen").textContent = player.playing ? "Ⅱ Pause" : "▶ Play";
    const create = workspace === "Create" && !!chart;
    recording.update(create);
    position.disabled = recording.recording;
    if (recording.recording) get("listen").textContent = "Stop take";
    editing.setActive(
      !!chart &&
        (workspace === "Edit" || !!recording.draft) &&
        !player.playing &&
        (!active?.review.candidate || split.open) &&
        !pending,
      split.open && !player.playing ? split.canvas : generated,
    );
    get("snap-control").hidden = !editing.editing && !create;
    const pressed = keyboard.frame(chart, player.grid);
    ranges.update(editing.editing && !split.open && !recording.active);
    if (chart) inspection.draw(now);
    if (editing.editing) {
      editing.paint();
      if (split.open) {
        const beat = (time?: number) => time === undefined ? undefined : beatAtTime(player.grid, time);
        split.drawOther(player.grid, now, duration, editing.step,
          { start: beat(passages.marks.start), end: beat(passages.marks.end) }, locks(), inspection.showFeet);
      }
      return;
    }
    if (split.open) return split.draw(player.grid, now, passages.marks, locks());
    if (chart)
      return drawChart(
        generated,
        recording.preview ?? chart,
        player.grid,
        now,
        pressed,
        passages.marks,
        recording.liveKeys,
        inspection.showFeet ? { steps: chart.notes, inferred: chart.version === "import" } : undefined,
        locks(),
      );
    if (wave.hidden && active) {
      const current = active.review.charts.find(c => c.meter === selected) ?? active.review.charts[0];
      return drawChart(generated, current, active.grid, now, undefined, passages.marks);
    }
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
    for (const part of songSections()) {
      const x = toX(timeAtBeat(player.grid, part.start));
      if (x < 0 || x >= width) continue;
      c.fillStyle = "#ffdaac";
      c.fillRect(x, 26, 3, height - 32);
      c.fillText(part.name, x + 5, height - 7);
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
    if (recording.ended()) return;
    if (player.playing && passages.loop && player.pass !== lastPass) {
      lastPass = player.pass;
      keyboard.finishPass(passages.loop);
      if (!split.open) passages.onPass();
    }
    draw();
    if (player.playing) animation = requestAnimationFrame(animate);
    else syncFields();
  }
  function seek(seconds: number, keepCursor = false) {
    if (recording.recording) return;
    if (recording.draft && passages.range)
      seconds = Math.max(
        passages.range.start,
        Math.min(passages.range.end - 0.001, seconds),
      );
    passages.onSeek(seconds);
    lastPass = 0;
    player.seek(seconds);
    if (!keepCursor) editing.seek();
    keyboard.seek(player.position);
    syncFields();
    draw();
  }
  get("listen").onclick = async () => {
    if (recording.recording) return recording.stop();
    if (player.playing) player.pause();
    else {
      await context.resume();
      if (transport !== player) return;
      if (player.position >= duration) keyboard.seek(0);
      lastPass = 0;
      player.play();
    }
    cancelAnimationFrame(animation);
    animate();
  };
  get("split-preview").addEventListener("wheel", (event) => {
    if (player.playing || !event.deltaY || event.ctrlKey) return;
    event.preventDefault();
    const beat = beatAtTime(player.grid, player.position);
    seek(timeAtBeat(player.grid, beat + Math.sign(event.deltaY) * editing.step));
  }, { passive: false, signal: events.signal });
  get("editor").addEventListener("keydown", (event) => {
    if (split.open && event.target !== split.canvas && event.key === "Escape" && !event.defaultPrevented)
      get("close-comparison").click();
  }, { signal: events.signal });
  generated.addEventListener(
    "pointerdown",
    (event) => {
      if (
        !player.playing ||
        (workspace !== "Edit" && !recording.draft) ||
        event.button !== 0
      )
        return;
      const rect = generated.getBoundingClientRect();
      const lane = Math.min(78, (rect.width - 88) / 4);
      const inLane =
        Math.abs(event.clientX - rect.left - rect.width / 2) <= lane * 2;
      player.pause();
      draw();
      if (inLane) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    { capture: true, signal: events.signal },
  );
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
  function explainReview(t: number) {
    const kind = analysis.reviewReasons?.[t];
    const reason = kind === "opening"
      ? "Strong pulses precede the detected first beat at " + clock(Math.round(analysis.timing.beatZero)) +
        ". Compare the click and pin beat 0 to the first pulse."
      : kind === "gap"
        ? "The beat drops out here. Check that the click lines up when the music returns."
        : "The rhythm here may drift from the detected beat.";
    get("review-reason").textContent = clock(t) + " · " + reason;
  }
  if (analysis.review.length) explainReview(analysis.review[0]);
  get("review").replaceChildren(...analysis.review.map(t => {
    const button = jump(clock(t), t);
    button.addEventListener("click", () => explainReview(t));
    return button;
  }));
  get("listen-click").onclick = () => {
    click.checked = player.click = true;
    if (!player.playing) get("listen").click();
  };
  function refresh() {
    showStructure();
    get("offset").textContent = player.grid.beatZero.toFixed(3) + " s";
    get("sections").replaceChildren(
      ...player.grid.tempos.map((t) => {
        const time = timeAtBeat(player.grid, t.beat);
        const section = jump(
          clock(Math.max(0, time)) + " · " + number(t.bpm) + " BPM",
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
      if (next.sections?.some((s) => timeAtBeat(grid, s.start) >= duration))
        throw new Error("A section would move past the end. Adjust its start first.");
      clearMovedLoop(next);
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
      ...settings,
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
      sections: settings.sections?.map((s) => ({ ...s, start: s.start * factor })),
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
      const review = new Variations(restoreCharts(set), renderVariation, set.seeds);
      active = {
        ...scaleTag(set.scale),
        settings: set.settings,
        locks: { ...set.locks },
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
    seek(Math.max(0, (analysis.review[0] ?? 0) - 1));
    refresh();
    if (!analysis.review.length) generate();
  }
  savedContent = content();
  autosave = recovery.start(project, () => songSnapshot()?.project);
  speed.panel.addEventListener("change", changed, { signal: events.signal });
  if (warning.hidden) {
    get("track").focus();
    if (chart && window.matchMedia("(max-width: 700px)").matches)
      get("track").scrollIntoView({ block: "start" });
  } else {
    warning.focus({ preventScroll: true });
    warning.scrollIntoView({ block: "start" });
  }
  const observer = new ResizeObserver(draw);
  observer.observe(wave.parentElement!);
  dispose = () => {
    autosave?.dispose();
    visuals.dispose();
    get("visuals").inert = false;
    recording.dispose();
    packing?.abort();
    speed.dispose();
    events.abort();
    editing.dispose();
    closeComparison();
    decision.dispose();
    ranges.dispose();
    inspection.panel.remove();
    structure.dispose();
    passages.dispose();
    keyboard.dispose();
    title.oninput = artist.oninput = null;
    saveProject.onclick = null;
    snapshot = undefined;
    savedContent = undefined;
    quiet.removeEventListener("change", mute);
    player.dispose();
    observer.disconnect();
    timingButton.onclick = corrections.onclick = get("listen-click").onclick = null;
    controls.dispose();
    picker.dispose();
    get("difficulty-ratings").replaceChildren();
    get("difficulty").replaceChildren();
    get("failed").replaceChildren();
    for (const id of [
      "find-section",
      "find-levels",
      "cancel-settings",
      "undo-set",
      "revert",
      "keep-set",
      "reroll",
      "again",
      "swap",
      "keep",
      "discard",
      "undo-chart",
      "compare-steps",
      "compare-proposal",
      "close-comparison",
      "use-previous",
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
    click.onchange = regenerate.onchange = null;
    dispose = () => {};
  };
}
