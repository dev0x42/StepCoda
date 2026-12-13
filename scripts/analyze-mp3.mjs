import { execFileSync } from "node:child_process";
import { analyze } from "../app/src/analyze.ts";

export function analyzeMP3(mp3) {
  const rate = 12000;
  const bytes = execFileSync(
    process.env.FFMPEG ?? "ffmpeg",
    [
      "-loglevel",
      "error",
      "-i",
      mp3,
      "-ar",
      String(rate),
      "-ac",
      "1",
      "-f",
      "f32le",
      "-",
    ],
    { maxBuffer: 128 * 1024 * 1024 },
  );
  const samples = new Float32Array(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength / 4,
  );
  return { ...analyze(samples, rate), duration: samples.length / rate };
}
