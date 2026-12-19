export const recordingPattern = /\.(mp3|ogg|wav)$/i;

export function audioExtension(name: string) {
  return recordingPattern.exec(name)?.[1].toLowerCase() ?? "mp3";
}

export function recordingMime(name: string) {
  const ext = audioExtension(name);
  return ext === "mp3" ? "audio/mpeg" : "audio/" + ext;
}

export function checkRecording(name: string, data: ArrayBuffer) {
  const bytes = new Uint8Array(data, 0, Math.min(12, data.byteLength));
  const header = String.fromCharCode(...bytes);
  const ext = audioExtension(name);
  const recognized = ext === "wav"
    ? header.startsWith("RIFF") && header.slice(8) === "WAVE"
    : ext === "ogg"
      ? header.startsWith("OggS")
      : header.startsWith("ID3") || (bytes[0] === 255 && (bytes[1] & 0xe6) === 0xe2);
  if (!recognized)
    throw new Error("Unable to recognize this " + ext.toUpperCase() + ". Check the file extension.");
}
