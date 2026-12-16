import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
function entries(source, tag) {
  const text =
    source.match(new RegExp("#" + tag + ":([^;]*);", "i"))?.[1] ?? "";
  return text
    .split(",")
    .filter((s) => s.trim())
    .map((pair) => pair.split("=").map(Number));
}

function* singles(source, modern) {
  const pending = new Map();
  const pattern =
    /#NOTES:\s*dance-single:[^:]*:([^:]*):\s*(\d+):[^:]*:([^;]+);/gi;
  for (const [, difficulty, rating, body] of source.matchAll(pattern)) {
    pending.clear();
    const notes = [];
    for (const [measure, bar] of body.trim().split(",").entries()) {
      const rows = bar.trim().split(/\s+/);
      for (const [i, row] of rows.entries()) {
        const beat = 4 * (measure + i / rows.length);
        for (let lane = 0; lane < 4; lane++) {
          if (row[lane] === "3" && pending.has(lane)) {
            pending.get(lane).endBeat = beat;
            pending.delete(lane);
          }
          if (!["1", "2", "4"].includes(row[lane])) continue;
          const note = { beat, lane };
          notes.push(note);
          if (row[lane] !== "1") pending.set(lane, note);
        }
      }
    }
    if (notes.length && +rating >= 1 && (modern || +rating <= 10))
      yield {
        meter: +rating,
        notes,
        ...(modern ? { difficulty: difficulty.trim() } : {}),
      };
  }
}

export function readReference(file, { modern = false } = {}) {
  const source = readFileSync(file, modern ? "utf8" : "latin1").replace(
    /\/\/[^\r\n]*/g,
    "",
  );
  const music = (
    source.match(/#MUSIC:([^;]+);/i)?.[1] ?? basename(file)
  ).trim();
  const key = music.toLowerCase().replace(/\.[^.]+$/, "");
  const split =
    key === "bumble bee" ||
    createHash("sha256").update(key).digest()[0] % 5 === 0
      ? "evaluation"
      : "calibration";
  const tempos = entries(source, "BPMS").map(([beat, bpm]) => ({ beat, bpm }));
  const stops = entries(source, "STOPS").map(([beat, seconds]) => ({
    beat,
    seconds,
  }));
  if (!tempos.length || tempos.some((t) => !(t.bpm > 0)))
    throw new Error("Unsupported timing in " + file);
  const beatZero = -Number(source.match(/#OFFSET:([^;]+);/i)?.[1] ?? 0);
  return {
    music,
    split,
    key,
    grid: { beatZero, tempos },
    stops,
    charts: [...singles(source, modern)],
    ...(modern ? { title: source.match(/#TITLE:([^;]+);/i)?.[1]?.trim() } : {}),
  };
}
