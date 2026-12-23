import { recordingPattern, audioExtension } from "./recording.ts";
import { scaleTag } from "./scale.ts";
import { missingVisual, slots, visualFiles } from "./visuals.ts";
import { prepareExport } from "./speed.ts";
import { Zip, ZipPassThrough, ZipDeflate } from "fflate";
import { localSong, songFiles } from "./export.ts";
import {
  checkChoices,
  detectedTiming,
  fingerprint,
  readProject,
  serializeProject,
  type Project,
  type Configuration,
} from "./project.ts";
import { generateBatch } from "./generate.ts";
import type { decodeTrack } from "./audio.ts";

export type Choices = Pick<Configuration, "meters" | "prefs" | "scale">;
export type Job = Choices & { name: string; sha256: string };
export type Entry = { id: string; file?: File } & (
  | { project: Project; job?: never }
  | { project?: never; job: Job }
);
export interface Pack {
  name: string;
  entries: Entry[];
  selected?: string;
}

export function source(entry: Entry) {
  return entry.project?.source ?? entry.job!;
}

export function batchProject(
  job: Job,
  decoded: Awaited<ReturnType<typeof decodeTrack>>,
): Project {
  const {
    analysis,
    fields,
    buffer: { duration },
  } = decoded;
  const { timing, review, attacks } = analysis;
  const { meters, prefs } = job;
  const settings = {
    ...scaleTag(job.scale),
    grid: timing,
    settings: { base: timing, pins: [] },
    meters,
    prefs,
  };
  const project: Project = {
    source: { name: job.name, sha256: job.sha256, duration },
    metadata: fields,
    detected: detectedTiming(analysis),
    position: review[0] ?? 0,
    selected: meters[0],
  };
  if (!review.length) {
    const batch = generateBatch(
      timing,
      attacks,
      duration,
      meters,
      0,
      prefs,
      analysis.vocals,
      job.scale,
    );
    if (batch.charts.length) {
      project.accepted = {
        ...settings,
        charts: batch.charts.map(({ meter, notes, seed, version }) => ({
          meter,
          notes,
          seed,
          version,
        })),
        failed: batch.failed,
        seeds: Object.fromEntries(meters.map((m) => [m, 0])),
      };
      project.selected = batch.charts[0].meter;
      return project;
    }
  }
  project.draft = settings;
  return project;
}

export function savePack(pack: Pack) {
  return JSON.stringify({
    format: "StepCoda pack",
    version: 1,
    name: pack.name,
    selected: pack.selected,
    entries: pack.entries.map(({ id, project, job }) =>
      project
        ? { id, project: JSON.parse(serializeProject(project)) }
        : { id, job },
    ),
  });
}

export function readPack(text: string): Pack {
  try {
    const raw = JSON.parse(text);
    if (
      (raw.format !== "StepCoda pack" &&
        raw.format !== "DDR Song Creator pack") ||
      raw.version !== 1 ||
      typeof raw.name !== "string" ||
      raw.name.length > 80 ||
      !Array.isArray(raw.entries)
    )
      throw new Error();
    const ids = new Set<string>();
    const entries: Entry[] = raw.entries.map(({ id, project, job }: Entry) => {
      if (typeof id !== "string" || !id || ids.has(id) || !!job === !!project)
        throw new Error();
      ids.add(id);
      if (project) return { id, project: readProject(JSON.stringify(project)) };
      if (
        !job ||
        typeof job.name !== "string" ||
        !job.name ||
        typeof job.sha256 !== "string" ||
        !/^[a-f0-9]{64}$/.test(job.sha256) ||
        !job.meters.length
      )
        throw new Error();
      checkChoices(job);
      const { name, sha256, meters, prefs } = job;
      return { id, job: { name, sha256, meters, prefs, ...scaleTag(job.scale) } };
    });
    if (raw.selected !== undefined && !ids.has(raw.selected)) throw new Error();
    return { name: raw.name, entries, selected: raw.selected };
  } catch {
    throw new Error(
      "Choose a valid .ddrpack.json file. Your current pack is unchanged.",
    );
  }
}

export function linkAudio(entries: Entry[], file: File, hash: string) {
  let matches = 0;
  for (const entry of entries) {
    if (source(entry).sha256 === hash) {
      entry.file = file;
      matches++;
    }
  }
  return matches;
}

export function issue(entry: Entry) {
  if (!entry.file) return "Needs " + audioExtension(source(entry).name).toUpperCase();
  if (!entry.project) return "Needs generation";
  if (missingVisual(entry.project.visuals)) return "Reconnect visuals";
  const { draft, accepted, detected } = entry.project;
  if (draft || !accepted)
    return !accepted && detected.review.length
      ? "Check timing"
      : "Finish draft";
  if (accepted.failed.length)
    return "Missing meters " + accepted.failed.map((f) => f.meter).join(", ");
  return "";
}

export function safeFolder(name: string) {
  const cleaned = Array.from(
    name
      .normalize("NFC")
      .replace(/[\x00-\x1f\\/:*?"<>|]/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  )
    .slice(0, 60)
    .join("")
    .replace(/^[. ]+|[. ]+$/g, "");
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(cleaned)
    ? "_" + cleaned
    : cleaned;
}

export function packLayout(pack: Pack) {
  const root = safeFolder(pack.name);
  const used = new Set<string>();
  const rows = pack.entries.map((entry) => {
    const p = entry.project;
    const title =
      safeFolder(
        p?.metadata.title ?? source(entry).name.replace(recordingPattern, ""),
      ) || "Local song";
    const withArtist = safeFolder(
      title + " - " + (p?.metadata.artist || "Unknown"),
    );
    const suffix = p?.exportPercent ? " (" + p.exportPercent + "%)" : "";
    let folder = title + suffix;
    if (used.has(folder.toLowerCase())) folder = withArtist + suffix;
    for (let i = 2; used.has(folder.toLowerCase()); i++)
      folder =
        Array.from(withArtist).slice(0, 52).join("") + suffix + " (" + i + ")";
    used.add(folder.toLowerCase());
    return { entry, folder, problem: issue(entry) };
  });
  const count = rows.reduce(
    (n, row) => n + (row.entry.project?.accepted?.charts.length ?? 0),
    0,
  );
  const bytes = rows.reduce(
    (n, { entry }) =>
      n +
      (entry.file?.size ?? 0) +
      slots.reduce(
        (sum, key) => sum + (entry.project?.visuals?.[key]?.file?.size ?? 0),
        0,
      ),
    0,
  );
  return {
    root,
    rows,
    count,
    bytes,
    ready: !!root && rows.length > 0 && rows.every((row) => !row.problem),
  };
}

// Store each original or newly rendered MP3 without ZIP recompression.
// Copy each completed chunk into a Blob
// so the JS heap need only hold one recording at a time.
export async function packZip(
  pack: Pack,
  signal: AbortSignal,
  progress: (msg: string) => void,
) {
  const { root, rows, ready, bytes } = packLayout(pack);
  if (!ready)
    throw new Error("Name the pack and finish every song before downloading.");
  if (bytes >= 0xffffffff || rows.length * 5 >= 65535)
    throw new Error(
      "This pack exceeds standard ZIP limits. Split it into smaller packs.",
    );
  const chunks: Blob[] = [];
  let total = 0;
  const zip = new Zip((error, data) => {
    if (error) throw error;
    total += data.byteLength;
    if (total >= 0xffffffff)
      throw new Error("ZIP too large. Split the pack into smaller packs.");
    chunks.push(new Blob([new Uint8Array(data)]));
  });
  try {
    for (const [index, { entry, folder }] of rows.entries()) {
      signal.throwIfAborted();
      progress(
        "Packing " + (index + 1) + " of " + rows.length + " · " + folder,
      );
      const p = entry.project!,
        set = p.accepted!;
      const data = await entry.file!.arrayBuffer();
      if ((await fingerprint(data)) !== p.source.sha256)
        throw new Error("Reconnect the original recording for " + folder + ".");
      signal.throwIfAborted();
      const { bytes: recording, song } = await prepareExport(
        data,
        localSong(p.source.name, set.grid, p.metadata),
        p.exportPercent,
        signal,
      ).catch((error) => {
        signal.throwIfAborted();
        throw new Error("Could not render " + folder + ". " + error.message);
      });
      const { music, score, ssc } = songFiles(
        root + "/" + folder + "/",
        set.charts.map(c => ({ ...c, scale: set.scale })),
        { ...song, visuals: p.visuals },
      );
      const audio = new ZipPassThrough(music);
      zip.add(audio);
      audio.push(recording, true);
      const chart = new ZipDeflate(score);
      zip.add(chart);
      chart.push(ssc, true);
      for (const [name, data] of Object.entries(await visualFiles(p.visuals))) {
        signal.throwIfAborted();
        const asset = new ZipPassThrough(root + "/" + folder + "/" + name);
        zip.add(asset);
        asset.push(data, true);
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    signal.throwIfAborted();
    zip.end();
    return new Blob(chunks, { type: "application/zip" });
  } catch (error) {
    zip.terminate();
    throw error;
  }
}
