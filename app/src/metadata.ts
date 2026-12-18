import { recordingPattern } from "./recording.ts";
export interface Metadata {
  title: string;
  artist: string;
}

// Read the common ID3 text encodings without interpreting artwork or lyrics.
// Unrecognized frames leave the filename fallback intact.
function text(bytes: Uint8Array, encoding: number) {
  const codecs = ["windows-1252", "utf-16le", "utf-16be", "utf-8"];
  if (encoding === 1 && bytes[0] === 254 && bytes[1] === 255) encoding = 2;
  if (!codecs[encoding]) return "";
  return new TextDecoder(codecs[encoding]).decode(bytes).split("\0")[0].trim();
}
export function metadata(name: string, data?: ArrayBuffer): Metadata {
  const [fallback, ...rest] = name.replace(recordingPattern, "").split(" - ");
  let title = "",
    artist = "";
  if (data) {
    const bytes = new Uint8Array(data);
    const id = (i: number, n: number) =>
      String.fromCharCode(...bytes.subarray(i, i + n));
    const size = (i: number, n: number, base: number) =>
      bytes.subarray(i, i + n).reduce((value, b) => value * base + b, 0);
    const version = bytes[3];
    if (
      id(0, 3) === "ID3" &&
      [2, 3, 4].includes(version) &&
      !(bytes[5] & 0xc0)
    ) {
      const end = Math.min(10 + size(6, 4, 128), bytes.length);
      const header = version === 2 ? 6 : 10;
      for (let i = 10; i + header <= end && bytes[i] && (!title || !artist); ) {
        const tag = id(i, version === 2 ? 3 : 4);
        const length =
          version === 2
            ? size(i + 3, 3, 256)
            : size(i + 4, 4, version === 4 ? 128 : 256);
        i += header;
        if (length < 1 || i + length > end) break;
        if (length < 16384) {
          if (tag === "TIT2" || tag === "TT2")
            title = text(bytes.subarray(i + 1, i + length), bytes[i]);
          if (tag === "TPE1" || tag === "TP1")
            artist = text(bytes.subarray(i + 1, i + length), bytes[i]);
        }
        i += length;
      }
    }
    const offset = bytes.length - 128;
    if (offset >= 0 && id(offset, 3) === "TAG") {
      title ||= text(bytes.subarray(offset + 3, offset + 33), 0);
      artist ||= text(bytes.subarray(offset + 33, offset + 63), 0);
    }
  }
  return {
    title: (title || fallback || "Local song").slice(0, 120),
    artist: (artist || rest.join(" - ") || "Unknown").slice(0, 120),
  };
}
