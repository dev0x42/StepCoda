import { recordingPattern } from "./recording.ts";
import { readScore } from "./simfile.ts";
export { readScore } from "./simfile.ts";
import { slots, visualLimit, visualFile } from "./visuals.ts";
import { unzipSync, strFromU8 } from "fflate";

function reject(): never {
  throw new Error("Choose a ZIP with one SM or SSC chart and its matching recording.");
}
const directory = (name: string) => name.slice(0, name.lastIndexOf("/") + 1);

// List the central directory without inflating a pack's recordings.
export function zipSongs(data: Uint8Array) {
  const names: string[] = [];
  unzipSync(data, {
    filter({ name }) {
      if (
        /\.(sm|ssc)$/i.test(name) &&
        !name.split("/").some((n) => n.startsWith(".") || n === "__MACOSX")
      )
        names.push(name);
      return false;
    },
  });
  if (!names.length || new Set(names).size !== names.length) reject();
  return names.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

export function readZip(data: Uint8Array, selected?: string) {
  // Resolve optional media only after validating the score and song folder.
  let count = 0;
  const files = unzipSync(data, {
    filter(entry) {
      const score = /\.(sm|ssc)$/i.test(entry.name);
      if (
        selected &&
        (score
          ? entry.name !== selected
          : directory(entry.name) !== directory(selected))
      )
        return false;
      if (!score && !recordingPattern.test(entry.name)) return false;
      if (++count > 2 || entry.originalSize > (score ? 4 : 100) * 1024 * 1024)
        reject();
      return true;
    },
  });
  const name = Object.keys(files).find((n) => /\.(sm|ssc)$/i.test(n));
  if (!name) reject();
  const song = readScore(strFromU8(files[name]));
  const audio = files[directory(name) + song.music];
  if (!audio) reject();
  const needed = new Map(
    slots.flatMap((slot) => {
      const ref = song.visuals[slot];
      return ref ? [[directory(name) + ref.name, slot] as const] : [];
    }),
  );
  if (needed.size) {
    const seen = new Set<string>();
    const media = unzipSync(data, {
      filter(entry) {
        const slot = needed.get(entry.name);
        if (!slot) return false;
        if (seen.has(entry.name) || entry.originalSize > visualLimit(slot))
          reject();
        seen.add(entry.name);
        return true;
      },
    });
    for (const [path, slot] of needed) {
      const ref = song.visuals[slot]!;
      if (media[path]) ref.file = visualFile(slot, ref.name, media[path]);
    }
  }
  return { ...song, audio };
}
