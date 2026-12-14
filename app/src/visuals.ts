import { beatAtTime } from "./timing.ts";
import { timeAtBeat, type Timing } from "./song.ts";

export const slots = ["banner", "background", "movie"] as const;
export type Slot = (typeof slots)[number];
export type Visual = { name: string; sha256: string; file?: File };
export type Visuals = Partial<Record<Slot, Visual>> & {
  start?: number;
  end?: number;
  // A speed-adjusted SSC plays the original movie at this rate.
  rate?: number;
};
export const visualLimit = (slot: Slot) =>
  (slot === "movie" ? 256 : 12) * 1024 * 1024;
export const accept = (slot: Slot) =>
  slot === "movie" ? ".mp4,.webm,.mpg,.mpeg" : ".png,.jpg,.jpeg";
function extension(name: string) {
  return name.slice(name.lastIndexOf(".")).toLowerCase();
}
export function supported(slot: Slot, name: string) {
  return (
    typeof name === "string" &&
    name.length <= 512 &&
    !/[\0/\\]/.test(name) &&
    accept(slot).split(",").includes(extension(name))
  );
}
export function missingVisual(v?: Visuals) {
  return slots.find((key) => v?.[key] && !v[key]!.file);
}
export function validVisuals(v: Visuals, duration: number) {
  if (v?.start === null || v?.end === null) return false;
  if (
    !v ||
    typeof v !== "object" ||
    Array.isArray(v) ||
    Object.keys(v).some((k) => ![...slots, "start", "end"].includes(k))
  )
    return false;
  for (const key of slots) {
    const item = v[key];
    if (
      item !== undefined &&
      (!item ||
        !supported(key, item.name) ||
        typeof item.sha256 !== "string" ||
        !/^[a-f0-9]{64}$/.test(item.sha256) ||
        item.file !== undefined)
    )
      return false;
  }
  if (!v.movie) return v.start === undefined && v.end === undefined;
  const start = v.start ?? 0,
    end = v.end ?? duration;
  return (
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    start >= 0 &&
    start < end &&
    end <= duration
  );
}
export function visualName(slot: Slot, item: Visual) {
  if (!supported(slot, item.name)) throw new Error("Unsupported song visual.");
  return slot + extension(item.name);
}
export function visualTags(
  v: Visuals | undefined,
  song: { timing: Timing; rate?: number; delay?: number },
) {
  if (!v) return [];
  const tags: string[] = [];
  if (v.banner) tags.push("#BANNER:" + visualName("banner", v.banner) + ";");
  if (v.background)
    tags.push("#BACKGROUND:" + visualName("background", v.background) + ";");
  if (v.movie) {
    const rate = song.rate ?? 1;
    const cue = (seconds: number, name: string, speed: number) => {
      const beat = beatAtTime(song.timing, seconds / rate + (song.delay ?? 0));
      return (
        Number(beat.toFixed(6)) +
        "=" +
        name +
        "=" +
        speed.toFixed(3) +
        "=1=0=0=StretchNoLoop==CrossFade=="
      );
    };
    const rows = [cue(v.start ?? 0, visualName("movie", v.movie), rate)];
    if (v.end !== undefined) rows.push(cue(v.end, "songbackground", 1));
    rows.push("99999=-nosongbg-=1.000=0=0=0");
    tags.push("#BGCHANGES:" + rows.join(",\n") + ";");
  }
  return tags;
}
export async function visualFiles(v?: Visuals) {
  const files: Record<string, Uint8Array> = {};
  for (const slot of slots) {
    const item = v?.[slot];
    if (!item) continue;
    if (!item.file || item.file.size > visualLimit(slot))
      throw new Error("Reconnect " + item.name + " before exporting.");
    files[visualName(slot, item)] = new Uint8Array(
      await item.file.arrayBuffer(),
    );
  }
  return files;
}

// Only look up the simple sibling filenames our exporter creates. Never
// interpret arbitrary simfile strings as URLs, paths or page markup.
export function visualReferences(header: string, timing: Timing) {
  const v: Visuals = {};
  function add(slot: Slot, name?: string) {
    if (name && supported(slot, name) && name === slot + extension(name))
      v[slot] = { name, sha256: "" };
  }
  add("banner", header.match(/#BANNER:([^;]+);/)?.[1]);
  add("background", header.match(/#BACKGROUND:([^;]+);/)?.[1]);
  for (const row of header.match(/#BGCHANGES:([^;]+);/)?.[1].split(",") ?? []) {
    const [beat, name, speed] = row.trim().split("=");
    if (!Number.isFinite(+beat)) continue;
    const seconds = timeAtBeat(timing, +beat);
    if (name === "songbackground" && v.movie) v.end = seconds;
    else if (name?.startsWith("movie.") && +speed >= 0.75 && +speed <= 1.25) {
      add("movie", name);
      v.start = seconds;
      v.rate = +speed;
    }
  }
  return v;
}
export function visualFile(slot: Slot, name: string, bytes: Uint8Array) {
  if (!supported(slot, name) || bytes.length > visualLimit(slot))
    throw new Error("Invalid visual file.");
  const types: Record<string, string> = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mpg": "video/mpeg",
    ".mpeg": "video/mpeg",
  };
  return new File([new Uint8Array(bytes)], name, {
    type: types[extension(name)],
  });
}
