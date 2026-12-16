import { maxMeter, scaleTag, validMeter } from "./scale.ts";
import { slots, visualReferences, visualLimit, visualFile } from "./visuals.ts";
import { unzipSync, strFromU8 } from "fflate";
import type { Chart, Lane, Note, Timing } from "./song.ts";

function reject(): never {
  throw new Error("Choose a StepCoda ZIP containing one SSC and its MP3.");
}
function field(source: string, name: string) {
  const value = source.match(new RegExp("#" + name + ":([^;]*);"))?.[1]?.trim();
  return value || reject();
}
function readNotes(body: string) {
  const notes: Note[] = [];
  const held = new Map<number, Note>();
  for (const [bar, measure] of body.split(",").entries()) {
    const rows = measure.trim().split(/\s+/);
    if (!rows.length || 192 % rows.length !== 0) reject();
    for (const [i, row] of rows.entries()) {
      if (!/^[0123]{4}$/.test(row)) reject();
      const beat = bar * 4 + (i * 4) / rows.length;
      for (let index = 0; index < 4; index++) {
        const cell = row[index];
        if (cell === "0") continue;
        if (cell === "3") {
          const head = held.get(index);
          if (!head) reject();
          head.endBeat = beat;
          held.delete(index);
        } else {
          if (held.has(index)) reject();
          const note = { beat, lane: index as Lane };
          notes.push(note);
          if (cell === "2") held.set(index, note);
        }
      }
    }
  }
  if (held.size || !notes.length) reject();
  return notes;
}
const directory = (name: string) => name.slice(0, name.lastIndexOf("/") + 1);

// List the central directory without inflating a pack's recordings.
export function zipSongs(data: Uint8Array) {
  const names: string[] = [];
  unzipSync(data, {
    filter({ name }) {
      if (
        /\.ssc$/i.test(name) &&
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
      const score = /\.ssc$/i.test(entry.name);
      if (
        selected &&
        (score
          ? entry.name !== selected
          : directory(entry.name) !== directory(selected))
      )
        return false;
      if (!score && !/\.mp3$/i.test(entry.name)) return false;
      if (++count > 2 || entry.originalSize > (score ? 4 : 100) * 1024 * 1024)
        reject();
      return true;
    },
  });
  const name = Object.keys(files).find((n) => /\.ssc$/i.test(n));
  if (!name) reject();
  const { music, ...song } = readScore(strFromU8(files[name]));
  const audio = files[directory(name) + music];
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

export function readScore(text: string) {
  const [header, ...blocks] = text.split("#NOTEDATA:;");
  const music = field(header, "MUSIC");
  const scale = /^\/\/ StepCoda scale = modern\r?$/m.test(header)
    ? "modern"
    : "classic";
  if (
    !/^[^/\\]+\.mp3$/i.test(music) ||
    !blocks.length ||
    blocks.length > maxMeter(scale)
  )
    reject();
  if (/#(?:STOPS|WARPS|DELAYS|TIMESIGNATURES):/.test(header)) reject();
  const timing: Timing = {
    beatZero: -Number(field(header, "OFFSET")),
    tempos: field(header, "BPMS")
      .split(",")
      .map((pair) => {
        const [beat, bpm] = pair.split("=").map(Number);
        return { beat, bpm };
      }),
  };
  if (
    !Number.isFinite(timing.beatZero) ||
    Math.abs(timing.beatZero) > 3600 ||
    timing.tempos[0].beat !== 0 ||
    timing.tempos.some(
      (t, i) =>
        !(t.bpm > 0 && t.bpm <= 2000) ||
        !Number.isFinite(t.beat) ||
        (i > 0 && t.beat <= timing.tempos[i - 1].beat),
    )
  )
    reject();
  const seen = new Set<number>();
  const charts: Chart[] = blocks.map((block) => {
    const meter = Number(field(block, "METER"));
    if (
      seen.has(meter) ||
      !validMeter(meter, scale) ||
      field(block, "STEPSTYPE") !== "dance-single" ||
      /#(?:BPMS|STOPS|WARPS|DELAYS|OFFSET):/.test(block)
    )
      reject();
    seen.add(meter);
    return {
      ...scaleTag(scale),
      meter,
      notes: readNotes(field(block, "NOTES")),
    };
  });
  return {
    visuals: visualReferences(header, timing),
    title: field(header, "TITLE"),
    artist: field(header, "ARTIST"),
    music,
    timing,
    charts,
  };
}
