import { createShare, readShare, shareSong } from "./share.ts";
import { downloadFile } from "./export.ts";
import { beginFileRead, loadTrack, pauseSong, songSnapshot } from "./editor.ts";
import { readScore, readZip } from "./readZip.ts";
import type { Score } from "./simfile.ts";
import type { Scale } from "./scale.ts";
import "./transfer.css";

function chartSharing() {
  const dialog = document.querySelector<HTMLDialogElement>("#share-review")!;
  const include = dialog.querySelector("input")!;
  const confirm = dialog.querySelector<HTMLButtonElement>(".confirm")!;
  const warning = dialog.querySelector<HTMLElement>("[role=alert]")!;
  dialog.querySelector(".cancel")!.addEventListener("click", () => dialog.close());
  dialog.onclose = () => { confirm.onclick = null; };
  document.getElementById("share-chart")!.onclick = () => {
    const snapshot = songSnapshot();
    if (!snapshot?.project.accepted || snapshot.project.draft) return;
    pauseSong();
    const { file, project } = snapshot;
    const set = snapshot.project.accepted;
    const song = shareSong(project);
    dialog.querySelector("h2")!.textContent = song.title + " · " + song.artist;
    dialog.querySelector(".summary")!.textContent =
      (set.scale === "modern" ? "Modern " : "Classic ") +
      set.charts.map(c => c.meter).join(", ") + " · Original speed";
    warning.textContent = "";
    include.checked = include.disabled = confirm.disabled = false;
    const download = async () => {
      include.disabled = confirm.disabled = true;
      try {
        const data = await createShare(project, include.checked ? file : undefined);
        if (!dialog.open || confirm.onclick !== download) return;
        downloadFile(song.title + ".stepcoda", new Blob([new Uint8Array(data)], {
          type: "application/octet-stream",
        }));
        dialog.close();
      } catch (e) {
        if (dialog.open && confirm.onclick === download) {
          warning.textContent = (e as Error).message;
          include.disabled = confirm.disabled = false;
        }
      }
    };
    confirm.onclick = download;
    dialog.showModal();
  };
}

export function chartImports() {
  chartSharing();
  const dialog = document.querySelector<HTMLDialogElement>("#import-review")!;
  const pick = document.querySelector<HTMLInputElement>("#chart-file")!;
  const recording = dialog.querySelector("input")!;
  const scale = dialog.querySelector("select")!;
  const confirm = dialog.querySelector<HTMLButtonElement>(".confirm")!;
  const warning = dialog.querySelector<HTMLElement>("[role=alert]")!;
  let job: AbortController | undefined;
  let score: Score | undefined;
  let audio: File | undefined;
  let sha256: string | undefined;

  function ready() {
    confirm.disabled = !scale.value || !audio || !score || !!job;
  }
  function review(next: Score, bytes?: Uint8Array, hash?: string) {
    sha256 = hash;
    pauseSong();
    score = next;
    audio = bytes ? new File([new Uint8Array(bytes)], next.music) : undefined;
    dialog.querySelector("h2")!.textContent = next.title + " · " + next.artist;
    dialog.querySelector(".summary")!.textContent =
      "Meters " + next.charts.map(c => c.meter).join(", ") +
      " · " + next.charts.reduce((n, c) => n + c.notes.length, 0) + " arrows · " +
      next.timing.tempos.length + " tempo segments · Beat zero at " + next.timing.beatZero + " s" +
      (next.skipped.length ? " · Skipping other layouts (" + next.skipped.join(", ") + ")" : "");
    dialog.querySelector(".audio")!.textContent = (bytes ? "Included · " : "Select the recording · ") + next.music +
      (hash ? " · Fingerprint checked on import" : "");
    recording.value = "";
    recording.hidden = !!bytes;
    scale.value = next.rating ?? "";
    scale.disabled = !!next.rating;
    warning.textContent = "";
    ready();
    dialog.showModal();
  }
  recording.onchange = () => {
    audio = recording.files?.[0];
    ready();
  };
  scale.onchange = ready;
  dialog.querySelector(".cancel")!.addEventListener("click", () => dialog.close());
  dialog.onclose = () => {
    job?.abort();
    score = audio = undefined;
    recording.value = "";
  };
  confirm.onclick = async () => {
    if (!score || !audio || !scale.value || job) return;
    const task = job = new AbortController();
    ready();
    recording.disabled = scale.disabled = true;
    warning.textContent = "Checking recording and charts…";
    const ok = await loadTrack(audio, undefined, task.signal, { score, scale: scale.value as Scale, sha256 });
    job = undefined;
    recording.disabled = false;
    scale.disabled = !!score?.rating;
    ready();
    if (task.signal.aborted) return;
    if (ok) dialog.close();
    else warning.textContent = document.getElementById("failure")!.textContent || "The current song is unchanged.";
  };
  document.getElementById("import-chart")!.onclick = () => pick.click();
  pick.onchange = async () => {
    const file = pick.files?.[0];
    pick.value = "";
    if (!file) return;
    const current = beginFileRead();
    const error = document.getElementById("failure")!;
    error.textContent = "";
    try {
      const zip = /\.zip$/i.test(file.name);
      const shared = /\.stepcoda$/i.test(file.name);
      const mb = zip ? 385 : shared ? 105 : 4;
      if (file.size > mb * 1024 * 1024) throw new Error("Choose a file up to " + mb + " MB.");
      const data = await file.arrayBuffer();
      if (!current()) return;
      if (shared) {
        const share = readShare(new Uint8Array(data));
        review(share.score, share.audio, share.sha256);
      } else if (zip) {
        const chart = readZip(new Uint8Array(data));
        review(chart, chart.audio);
      } else review(readScore(new TextDecoder().decode(data)));
    } catch (e) {
      if (current()) {
        error.textContent = (e as Error).message;
        error.focus();
      }
    }
  };
  return review;
}
