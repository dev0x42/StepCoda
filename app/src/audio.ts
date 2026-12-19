import { checkRecording, recordingPattern } from "./recording.ts";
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
  detected = project?.detected,
) {
  if (!recordingPattern.test(file.name))
    throw new Error("Choose an MP3, OGG or WAV recording.");
  progress((hash ? "Checking " : "Decoding ") + file.name + "…");
  const data = await file.arrayBuffer();
  signal.throwIfAborted();
  const sha256 = crypto.subtle ? await fingerprint(data) : "";
  signal.throwIfAborted();
  if (hash && !sha256)
    throw new Error("Use localhost or HTTPS to verify the project audio.");
  if (hash && hash !== sha256)
    throw new Error(
      "This recording doesn’t match the saved project or shared chart. Choose the original recording or a renamed copy.",
    );
  const fields = project?.metadata ?? metadata(file.name, data);
  checkRecording(file.name, data);
  context ??= new AudioContext();
  const buffer = await context.decodeAudioData(data).catch(() => {
    throw new Error("Unable to decode this recording. Check that this browser supports its codec.");
  });
  signal.throwIfAborted();
  if (buffer.numberOfChannels > 2) throw new Error("Choose a mono or stereo recording.");
  if (project && Math.abs(buffer.duration - project.source.duration) > 0.1)
    throw new Error(
      "The saved duration doesn’t match this recording. Check the project file.",
    );
  progress(
    detected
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
      worker.postMessage({ samples, rate, detected }, [
        samples.buffer,
      ]);
    });
    return { analysis, sha256, fields, context, buffer };
  } finally {
    signal.removeEventListener("abort", abort!);
    worker.terminate();
  }
}
