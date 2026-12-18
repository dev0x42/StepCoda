import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";
import { localSong, serializeSSC } from "./export.ts";
import { fingerprint, type Project } from "./project.ts";
import { readScore } from "./simfile.ts";

const mb = 1024 * 1024;
const format = "StepCoda share";

export function shareSong(project: Project) {
  const set = project.accepted;
  if (!set?.charts.length || project.draft)
    throw new Error("Finish reviewing the charts before sharing.");
  return localSong(project.source.name, set.grid, project.metadata);
}

// Construct a fresh score. Serializing a project would also disclose local
// file names, visual references, bookmarks and other private editing state.
export async function createShare(project: Project, recording?: File) {
  const song = shareSong(project);
  const set = project.accepted!;
  const charts = set.charts.map(c => ({ ...c, scale: set.scale }));
  const score = strToU8(serializeSSC(charts, song));
  if (score.length > 4 * mb) throw new Error("The shared score exceeds 4 MB.");
  const sha256 = project.source.sha256;
  const files: Zippable = {
    "share.json": strToU8(JSON.stringify({ format, version: 1, sha256 })),
    "chart.ssc": score,
  };
  if (recording) {
    if (recording.size > 100 * mb)
      throw new Error("Recordings over 100 MB must be shared separately.");
    const data = await recording.arrayBuffer();
    if (await fingerprint(data) !== sha256)
      throw new Error("Choose the original recording.");
    files[song.audioFile] = [new Uint8Array(data), { level: 0 }];
  }
  return zipSync(files);
}

export function readShare(data: Uint8Array) {
  const invalid = () => new Error("Choose a valid StepCoda sharing file.");
  const seen = new Set<string>();
  const files = unzipSync(data, {
    filter({ name, originalSize }) {
      const limit = name === "share.json" ? 1024
        : name === "chart.ssc" ? 4 * mb
        : /^music\.(mp3|ogg|wav)$/.test(name) ? 100 * mb : 0;
      if (!originalSize || originalSize > limit || seen.has(name) || seen.size >= 3)
        throw invalid();
      seen.add(name);
      return true;
    },
  });
  if (!files["share.json"] || !files["chart.ssc"]) throw invalid();
  let manifest;
  try {
    manifest = JSON.parse(strFromU8(files["share.json"]));
  } catch {
    throw invalid();
  }
  if (manifest?.format !== format || manifest.version !== 1 ||
      typeof manifest.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(manifest.sha256))
    throw invalid();
  const score = readScore(strFromU8(files["chart.ssc"]));
  if (!score.rating || !/^music\.(mp3|ogg|wav)$/.test(score.music) ||
      (seen.size === 3 && !seen.has(score.music))) throw invalid();
  return { score, sha256: manifest.sha256 as string, audio: files[score.music] };
}
