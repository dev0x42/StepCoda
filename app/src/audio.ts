import type { Analysis } from "./analyze.ts";
import { metadata } from "./metadata.ts";
import { fingerprint, type Project } from "./project.ts";

let context: AudioContext;

// The editor and pack queue share the same decoding, fingerprinting and
// analysis path. Each job owns its worker, even when a decode is cancelled.
export async function decodeTrack(
  file: File,
  signal: AbortSignal,
  progress: (label: string) => void,
  project?: Project,
  hash = project?.source.sha256,
) {
  if (!/\.mp3$/i.test(file.name))
    throw new Error("Choose a file with the .mp3 extension.");
  progress((hash ? "Checking " : "Decoding ") + file.name + "…");
  const data = await file.arrayBuffer();
  signal.throwIfAborted();
  const sha256 = crypto.subtle ? await fingerprint(data) : "";
  signal.throwIfAborted();
  if (hash && !sha256)
    throw new Error("Use localhost or HTTPS to verify the project audio.");
  if (hash && hash !== sha256)
    throw new Error(
      "This recording doesn’t match the saved project. Choose the original MP3 or a renamed copy.",
    );
  const fields = project?.metadata ?? metadata(file.name, data);
  const header = new Uint8Array(data, 0, Math.min(3, data.byteLength));
  const id3 = header[0] === 73 && header[1] === 68 && header[2] === 51;
  const frame = header[0] === 255 && (header[1] & 0xe6) === 0xe2;
  if (!id3 && !frame)
    throw new Error("Unable to recognize this MP3. Choose another recording.");
  context ??= new AudioContext();
  const buffer = await context.decodeAudioData(data).catch(() => {
    throw new Error("Unable to decode this recording. Choose a playable MP3.");
  });
  signal.throwIfAborted();
  if (project && Math.abs(buffer.duration - project.source.duration) > 0.1)
    throw new Error(
      "The saved duration doesn’t match this recording. Check the project file.",
    );
  progress(
    project
      ? "Restoring steps and checking vocal phrasing…"
      : "Finding beats, tempo changes and vocal accents…",
  );
  const rate = 12000;
  const render = new OfflineAudioContext(
    1,
    Math.ceil(buffer.duration * rate),
    rate,
  );
  const source = render.createBufferSource();
  source.buffer = buffer;
  source.connect(render.destination);
  source.start();
  const samples = (await render.startRendering()).getChannelData(0);
  signal.throwIfAborted();
  const worker = new Worker(new URL("./analysis.worker.ts", import.meta.url), {
    type: "module",
  });
  let abort: () => void;
  try {
    const analysis = await new Promise<Analysis>((resolve, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener("abort", abort, { once: true });
      worker.onerror = () =>
        reject(new Error("Beat analysis failed. Try a different recording."));
      worker.onmessage = ({ data }) =>
        data.error ? reject(new Error(data.error)) : resolve(data);
      worker.postMessage({ samples, rate, detected: project?.detected }, [
        samples.buffer,
      ]);
    });
    return { analysis, sha256, fields, context, buffer };
  } finally {
    signal.removeEventListener("abort", abort!);
    worker.terminate();
  }
}
