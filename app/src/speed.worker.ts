import { stretch } from "./stretch.ts";

self.onmessage = async ({ data }) => {
  try {
    const channels = stretch(data.channels, data.hz, data.rate);
    if (!data.encode) {
      self.postMessage(
        { channels },
        { transfer: channels.map((c) => c.buffer) },
      );
      return;
    }
    // Keep the unmodified, replaceable encoder separate from the app.
    const url = new URL(
      "../../node_modules/@breezystack/lamejs/dist/lamejs.js",
      import.meta.url,
    );
    const { Mp3Encoder } = await import(/* @vite-ignore */ url.href);
    const mp3 = new Mp3Encoder(channels.length, data.hz, 192);
    const chunks: Uint8Array[] = [];
    const pcm = (c: Float32Array) =>
      Int16Array.from(c, (x) =>
        Math.round(Math.max(-1, Math.min(1, x)) * 32767),
      );
    for (let i = 0; i < channels[0].length; i += 1152) {
      const [left, right] = channels.map((c) => pcm(c.subarray(i, i + 1152)));
      chunks.push(mp3.encodeBuffer(left, right));
    }
    chunks.push(mp3.flush());
    const bytes = new Uint8Array(chunks.reduce((sum, c) => sum + c.length, 0));
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    self.postMessage({ bytes }, { transfer: [bytes.buffer] });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
