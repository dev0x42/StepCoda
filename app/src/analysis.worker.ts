import { analyze, extract } from "./analyze.ts";
self.onmessage = ({ data }) => {
  try {
    const analysis = data.detected
      ? { ...data.detected, ...extract(data.samples, data.rate) }
      : analyze(data.samples, data.rate);
    self.postMessage(analysis, { transfer: [analysis.waveform.buffer] });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : "Beat detection failed.",
    });
  }
};
