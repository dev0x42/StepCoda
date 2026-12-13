import type { Timing } from "./song.ts";

export function scaleTiming(grid: Timing, rate: number, delay = 0): Timing {
  return {
    beatZero: grid.beatZero / rate + delay,
    tempos: grid.tempos.map(({ beat, bpm }) => ({ beat, bpm: bpm * rate })),
  };
}

// Waveform-similarity overlap-add. Move the analysis window along the
// original clock, never accumulating the phase adjustment of a previous hop.
// Both channels use the same splice to preserve stereo placement.
export function stretch(input: Float32Array[], hz: number, rate: number) {
  if (rate === 1) return input;
  const size = input[0].length;
  const length = Math.round(size / rate);
  const hop = Math.round(hz * 0.026),
    radius = Math.round(hz * 0.009);
  const output = input.map(() => new Float32Array(length));
  const fade = Float32Array.from(
    { length: hop },
    (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * i) / hop),
  );
  let previous = 0;
  for (let at = 0; at < length; at += hop) {
    const nominal = Math.round(at * rate);
    let best = nominal,
      score = -Infinity;
    if (at) {
      const channel = input[0];
      const lo = Math.max(0, nominal - radius),
        hi = Math.min(size - hop, nominal + radius);
      // Coarse search followed by sample-accurate alignment.
      const consider = (p: number) => {
        let ref = 0,
          energy = 0,
          dot = 0;
        for (let i = 0; i < hop; i += 10) {
          const a = channel[previous + hop + i] ?? 0,
            b = channel[p + i];
          dot += a * b;
          ref += a * a;
          energy += b * b;
        }
        const fit =
          dot / Math.sqrt(ref * energy + 1e-12) -
          (0.06 * Math.abs(nominal - p)) / radius;
        if (fit > score) {
          score = fit;
          best = p;
        }
      };
      for (let p = lo; p <= hi; p += 5) consider(p);
      const coarse = best;
      for (let p = Math.max(lo, coarse - 5); p <= Math.min(hi, coarse + 5); p++)
        consider(p);
    }
    previous = best;
    for (let c = 0; c < input.length; c++) {
      const target = output[c],
        src = input[c];
      for (let i = 0; i < 2 * hop && at + i < length; i++) {
        const v = src[best + i] ?? 0;
        target[at + i] =
          at && i < hop ? target[at + i] * (1 - fade[i]) + v * fade[i] : v;
      }
    }
  }
  return output;
}
