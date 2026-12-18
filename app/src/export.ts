import { recordingPattern, audioExtension } from "./recording.ts";
import { validMeter } from "./scale.ts";
import { visualTags, type Visuals } from "./visuals.ts";
import { metadata, type Metadata } from "./metadata.ts";
import { strToU8, zipSync } from "fflate";
import { song as demo, type Chart, type Timing } from "./song.ts";

const slots = ["Beginner", "Easy", "Medium", "Hard", "Challenge"];
const preferredSlot = [0, 0, 1, 1, 2, 2, 3, 3, 3, 4];

// Simply Love initially displays only the five regular slots. Keep the
// numeric meters intact and leave enough room for each harder chart.
export function chartSlots(charts: Chart[]) {
  const ordered = charts
    .map(({ meter }, index) => ({ meter, index }))
    .sort((a, b) => a.meter - b.meter);
  const scale = charts[0]?.scale ?? "classic";
  if (
    charts.some(
      (c) => (c.scale ?? "classic") !== scale || !validMeter(c.meter, scale),
    )
  )
    throw new Error("Expected valid meters from one difficulty scale.");
  const result = charts.map(() => "Edit");
  if (ordered.length > slots.length) {
    // Keep both ends of a large selection visible, with regular slots
    // distributed through the range. All remaining charts have named Edits.
    slots.forEach((name, i) => {
      const rank = Math.floor((i * (ordered.length - 1)) / (slots.length - 1));
      result[ordered[rank].index] = name;
    });
  } else {
    let next = 0;
    ordered.forEach(({ meter, index }, i) => {
      const lastAvailable = slots.length - (ordered.length - i);
      const preferred =
        scale === "modern"
          ? meter <= 3
            ? 0
            : meter <= 6
              ? 1
              : meter <= 10
                ? 2
                : meter <= 14
                  ? 3
                  : 4
          : preferredSlot[meter - 1];
      const slot = Math.min(lastAvailable, Math.max(next, preferred));
      result[index] = slots[slot];
      next = slot + 1;
    });
  }
  return result;
}

function noteData(chart: Chart): string {
  // SSC encodes each four-beat measure as equally spaced four-lane rows.
  const measures: string[][][] = [];
  function put(beat: number, lane: number, symbol: string) {
    const tick = beat * 48;
    if (!Number.isInteger(tick) || tick < 0)
      throw new Error("Note falls outside the SSC grid.");
    const index = Math.floor(tick / 192);
    while (measures.length <= index) {
      measures.push(Array.from({ length: 192 }, () => ["0", "0", "0", "0"]));
    }
    const row = measures[index][tick % 192];
    if (row[lane] !== "0") throw new Error("Overlapping note on one panel.");
    row[lane] = symbol;
  }
  for (const note of chart.notes) {
    put(note.beat, note.lane, note.endBeat === undefined ? "1" : "2");
    if (note.endBeat !== undefined) put(note.endBeat, note.lane, "3");
  }
  return measures
    .map((rows) => {
      const stride = [48, 24, 16, 12, 8, 6, 4, 3, 2, 1].find((step) =>
        rows.every(
          (row, i) => i % step === 0 || row.every((value) => value === "0"),
        ),
      )!;
      return rows
        .filter((_, i) => i % stride === 0)
        .map((row) => row.join(""))
        .join("\n");
    })
    .join("\n,\n");
}

interface SongInfo {
  visuals?: Visuals;
  rate?: number;
  delay?: number;
  duration?: number;
  title: string;
  artist: string;
  timing: Timing;
  audioFile: string;
}

export function localSong(
  name: string,
  timing: Timing,
  fields: Metadata = metadata(name),
): SongInfo {
  const clean = (value: string) =>
    value
      .replace(/[\x00-\x1F#;:*?"<>|/\\]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  return {
    title:
      Array.from(clean(fields.title))
        .slice(0, 60)
        .join("")
        .replace(/^[. ]+|[. ]+$/g, "") || "Local song",
    artist: clean(fields.artist) || "Unknown",
    audioFile: "music." + audioExtension(name),
    timing,
  };
}

export function serializeSSC(charts: Chart[], song: SongInfo = demo): string {
  const slots = chartSlots(charts);
  const header = [
    "#VERSION:0.83;",
    "// StepCoda scale = " + (charts[0]?.scale ?? "classic"),
    "#TITLE:" + song.title + ";",
    "#ARTIST:" + song.artist + ";",
    "#MUSIC:" + song.audioFile + ";",
    ...visualTags(song.visuals, song),
    "#OFFSET:" + -song.timing.beatZero + ";",
    "#BPMS:" +
      song.timing.tempos.map((t) => t.beat + "=" + t.bpm).join(",") +
      ";",
    "#SAMPLESTART:" + (0.5 / (song.rate ?? 1) + (song.delay ?? 0)) + ";",
    "#SAMPLELENGTH:" +
      Math.min(
        8 / (song.rate ?? 1),
        Math.max(0, (song.duration ?? Infinity) - 0.5 / (song.rate ?? 1)),
      ) +
      ";",
  ];
  for (const [i, chart] of charts.entries()) {
    header.push(
      "",
      "#NOTEDATA:;",
      "#STEPSTYPE:dance-single;",
      "#CHARTNAME:" +
        (chart.scale === "modern" ? "Modern " : "Meter ") +
        chart.meter +
        ";",
      "#DESCRIPTION:Meter " + chart.meter + ";",
      "#DIFFICULTY:" + slots[i] + ";",
      "#METER:" + chart.meter + ";",
      "#NOTES:\n" + noteData(chart) + ";",
    );
  }
  return header.join("\n") + "\n";
}

export function songFiles(folder: string, charts: Chart[], song: SongInfo) {
  return {
    music: folder + song.audioFile,
    score: folder + song.audioFile.replace(recordingPattern, ".ssc"),
    ssc: strToU8(serializeSSC(charts, song)),
  };
}

export function packSong(
  charts: Chart[],
  recording: Uint8Array,
  song: SongInfo = demo,
  files: Record<string, Uint8Array> = {},
) {
  const { music, score, ssc } = songFiles(
    "StepCoda/" + song.title + "/",
    charts,
    song,
  );
  const extra = Object.fromEntries(
    Object.entries(files).map(([name, data]) => [
      "StepCoda/" + song.title + "/" + name,
      [data, { level: 0 }] as [Uint8Array, { level: 0 }],
    ]),
  );
  return zipSync({ [music]: [recording, { level: 0 }], [score]: ssc, ...extra });
}

export function downloadSong(
  charts: Chart[],
  recording: Uint8Array,
  song: SongInfo = demo,
  files: Record<string, Uint8Array> = {},
) {
  const archive = packSong(charts, recording, song, files);
  downloadFile(
    song.title + ".zip",
    new Blob([new Uint8Array(archive)], { type: "application/zip" }),
  );
}

export function downloadFile(name: string, file: Blob) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(file);
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
