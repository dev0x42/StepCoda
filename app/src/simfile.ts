import { inferFootwork } from "./inspection.ts";
import { maxProjectBytes, readProject, serializeProject, type Project } from "./project.ts";
import { scaleTag, validMeter, type Scale } from "./scale.ts";
import { timeAtBeat, type Chart, type Lane, type Note, type Timing } from "./song.ts";
import { visualReferences } from "./visuals.ts";

function readNotes(body: string, meter: number) {
  const notes: Note[] = [];
  const held = new Map<Lane, Note>();
  for (const [bar, measure] of body.split(",").entries()) {
    const rows = measure.trim().split(/\s+/);
    const where = "Meter " + meter + ", measure " + (bar + 1) + " · ";
    if (192 % rows.length !== 0)
      throw new Error(where + "Unsupported row count " + rows.length + ". Use subdivisions of 192.");
    for (const [i, row] of rows.entries()) {
      if (!/^[0123]{4}$/.test(row))
        throw new Error(where + "Unsupported row “" + row.slice(0, 20) + "”. Only four-panel taps and holds are supported.");
      const beat = (bar * 192 + i * (192 / rows.length)) / 48;
      for (const lane of [0, 1, 2, 3] as const) {
        const cell = row[lane];
        if (cell === "0") continue;
        const head = held.get(lane);
        if (cell === "3") {
          if (!head) throw new Error(where + "Hold ends without a head.");
          head.endBeat = beat;
          held.delete(lane);
        } else {
          if (head) throw new Error(where + "An arrow overlaps a hold.");
          const note = { beat, lane };
          notes.push(note);
          if (cell === "2") held.set(lane, note);
        }
      }
    }
  }
  if (held.size || !notes.length)
    throw new Error("Meter " + meter + " has an unfinished hold or no arrows.");
  return notes;
}

function number(text: string, tag: string) {
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text.trim()) || !Number.isFinite(+text))
    throw new Error("Invalid #" + tag + " value.");
  return +text;
}

// SM keeps chart metadata inside NOTES. SSC starts a fresh tag scope at
// NOTEDATA. Reject unsupported behavior before offering any meters to edit.
export function readScore(text: string) {
  const marked = /^\s*\/\/ StepCoda scale = (classic|modern)\s*$/m.exec(text)?.[1] as Scale | undefined;
  const clean = text.replace(/(^|\s)\/\/[^\r\n]*/gm, "$1");
  const header = new Map<string, string>();
  let block = header;
  const charts: Chart[] = [];
  const skipped = new Set<string>();
  let pos = 0;
  const malformed = () => new Error("Malformed SM or SSC. Check tag names, colons and semicolons.");
  for (const match of clean.matchAll(/#(\w+)\s*:([^;]*);/g)) {
    if (clean.slice(pos, match.index).trim()) throw malformed();
    pos = match.index + match[0].length;
    const key = match[1].toUpperCase(), value = match[2].trim();
    if (/#\w+\s*:/.test(value)) throw malformed();
    if (key === "NOTEDATA") {
      if (block !== header && !block.has("NOTES")) throw malformed();
      block = new Map();
      continue;
    }
    if (value && /^(STOPS|FREEZES|DELAYS|WARPS|FAKES|ATTACKS|KEYSOUNDS|NOTES2|INSTRUMENTTRACK|STEPFILENAMES)$/.test(key))
      throw new Error("Unsupported #" + key + ". Import requires taps, holds and BPM changes only.");
    if (value && ["TIMESIGNATURES","SPEEDS","SCROLLS"].includes(key)) {
      const standard = key === "TIMESIGNATURES" ? [0,4,4] : key === "SPEEDS" ? [0,1,0,0] : [0,1];
      const fields = value.split("=").map(x => number(x, key));
      if (fields.length !== standard.length || fields.some((x, i) => x !== standard[i]))
        throw new Error("Unsupported #" + key + ". Only standard 4/4 scrolling is supported.");
    }
    if (block !== header && value && /^(BPMS|OFFSET|MUSIC)$/.test(key))
      throw new Error("Unsupported chart-specific #" + key + ". All meters must share timing and audio.");
    if (key === "NOTES") {
      let type, level, body;
      if (block === header) {
        const fields = value.split(":");
        if (fields.length !== 6) throw malformed();
        [type, , , level, , body] = fields;
      } else {
        if (block.has(key)) throw malformed();
        block.set(key, value);
        type = block.get("STEPSTYPE") ?? "";
        level = block.get("METER") ?? "";
        body = value;
      }
      const layout = type.trim().toLowerCase();
      if (!layout) throw malformed();
      if (layout !== "dance-single") {
        skipped.add(layout.slice(0, 40));
        continue;
      }
      const meter = number(level, "METER");
      if (!validMeter(meter, marked ?? "modern"))
        throw new Error("Unsupported meter " + meter + ". Use whole levels 1–10 Classic or 1–19 Modern.");
      if (charts.some(c => c.meter === meter))
        throw new Error("Duplicate meter " + meter + ". Use one chart per meter.");
      charts.push({ meter, notes: readNotes(body, meter) });
    } else {
      if (block.has(key) && /^(BPMS|OFFSET|MUSIC|METER|STEPSTYPE)$/.test(key)) throw malformed();
      block.set(key, value);
    }
  }
  if (clean.slice(pos).trim() || (block !== header && !block.has("NOTES"))) throw malformed();
  if (!charts.length)
    throw new Error("Choose an SM or SSC containing a dance-single chart. " + [...skipped].join(", "));
  const music = header.get("MUSIC") ?? "";
  if (!/^[^/\\:\0]+\.(mp3|ogg|wav)$/i.test(music))
    throw new Error("Use a #MUSIC filename for a sibling MP3, OGG or WAV without folders or URLs.");
  const beatZero = -number(header.get("OFFSET") ?? "0", "OFFSET");
  const tempos = (header.get("BPMS") ?? "").split(",").map(pair => {
    const fields = pair.split("=");
    if (fields.length !== 2) throw new Error("Missing or malformed #BPMS timing.");
    return { beat: number(fields[0], "BPMS"), bpm: number(fields[1], "BPMS") };
  });
  if (Math.abs(beatZero) > 3600 || tempos.length > 10000 || tempos[0].beat !== 0 ||
      tempos.some((t, i) => t.bpm < 1 || t.bpm > 2000 || t.beat > 86400 * 34 ||
        (i && t.beat <= tempos[i - 1].beat)))
    throw new Error("Unsupported timing. Start at beat 0 with increasing beat numbers and positive BPM.");
  const timing: Timing = { beatZero, tempos };
  const rating = marked ?? (charts.some(c => c.meter > 10) ? "modern" : undefined);
  return {
    title: header.get("TITLE") || "Imported song",
    artist: header.get("ARTIST") || "Unknown",
    music, timing, rating, skipped: [...skipped],
    visuals: visualReferences(clean.split(/#NOTEDATA:/i)[0], timing),
    charts: charts.map(c => ({ ...c, ...scaleTag(rating) })),
  };
}

export type Score = ReturnType<typeof readScore>;
export interface ImportChoice { score: Score; scale: Scale; sha256?: string }

export function importProject({ score, scale }: ImportChoice, source: Project["source"]) {
  if (!source.sha256) throw new Error("Use localhost or HTTPS to fingerprint this recording.");
  if (score.rating && score.rating !== scale) throw new Error("Check the chart scale.");
  const grid = score.timing;
  const charts = [...score.charts].sort((a, b) => a.meter - b.meter).map(chart => {
    const meter = chart.meter;
    if (!validMeter(meter, scale)) throw new Error("Invalid meter for this scale.");
    // A project's simultaneous contacts must list both feet before hands.
    const notes = inferFootwork(chart.notes).sort((a, b) => a.beat - b.beat ||
      Number(a.foot >= 2) - Number(b.foot >= 2));
    const end = notes.reduce((last, n) => Math.max(last, n.endBeat ?? n.beat), 0);
    if (timeAtBeat(grid, notes[0].beat) < -1e-7 || timeAtBeat(grid, end) > source.duration + 0.1)
      throw new Error("Meter " + meter + " has steps outside this recording. Check the audio and offset.");
    return { meter, notes, version: "import", edited: true, seed: 0 };
  });
  const meters = charts.map(c => c.meter);
  const json = serializeProject({
    source,
    metadata: { title: score.title.slice(0, 120), artist: score.artist.slice(0, 120) },
    detected: { timing: grid, review: [] },
    position: 0, selected: meters[0],
    accepted: {
      ...scaleTag(scale), grid, settings: { base: grid, pins: [] }, meters, charts,
      prefs: {}, failed: [], seeds: Object.fromEntries(meters.map(m => [m, 0])),
    },
  });
  if (new Blob([json]).size > maxProjectBytes) throw new Error("These charts exceed the 16 MB project limit.");
  return readProject(json);
}
