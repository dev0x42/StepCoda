// Estimate syllable timing from a rise into a sustained family
// of harmonics in the voice range. Keep these cues out of the tempo fit.
export interface VocalCue {
  time: number;
  strength: number;
}

// The analysis worker supplies mono audio at 12 kHz. Reuse the transform
// and window across frames so the spectrum never grows with song length.
export function spectrum(size: number) {
  const real = new Float64Array(size),
    imag = new Float64Array(size);
  const window = new Float64Array(size),
    order = new Uint16Array(size);
  const cos = new Float64Array(size / 2),
    sin = new Float64Array(size / 2);
  for (let i = 0; i < size; i++) {
    const phase = (2 * Math.PI * i) / size;
    window[i] = 0.5 - 0.5 * Math.cos(phase);
    order[i] = (order[i >> 1] >> 1) | ((i & 1) * (size >> 1));
    if (i < size / 2) {
      cos[i] = Math.cos(phase);
      sin[i] = -Math.sin(phase);
    }
  }
  return (samples: Float32Array, start: number, out: Float32Array) => {
    for (let i = 0; i < size; i++)
      real[order[i]] = samples[start + i] * window[i];
    imag.fill(0);
    for (let width = 2; width <= size; width *= 2) {
      const half = width / 2,
        stride = size / width;
      for (let base = 0; base < size; base += width) {
        for (let k = 0; k < half; k++) {
          const a = base + k,
            b = a + half,
            t = k * stride;
          const x = real[b] * cos[t] - imag[b] * sin[t];
          const y = real[b] * sin[t] + imag[b] * cos[t];
          real[b] = real[a] - x;
          imag[b] = imag[a] - y;
          real[a] += x;
          imag[a] += y;
        }
      }
    }
    for (let i = 0; i < out.length; i++)
      out[i] = Math.sqrt(real[i] * real[i] + imag[i] * imag[i]);
  };
}

function voicedFrame(
  bins: Float32Array,
  previous: Float32Array,
  hz: number,
  pitches: Float32Array,
  index: number,
) {
  const low = Math.ceil(260 / hz),
    high = Math.floor(3600 / hz);
  let energy = 0,
    peak = 0;
  for (let k = low; k <= high; k++) {
    energy += bins[k] * bins[k];
    peak = Math.max(peak, bins[k]);
  }
  let bass = 0;
  for (let k = 1; k < low; k++) bass += bins[k] * bins[k];
  if (!peak || energy < bass * 0.02) return 0;
  // Interpolate local peaks, then find a common pitch. A lone bass note,
  // cymbal noise or an isolated sine has too little harmonic structure.
  const peaks = [];
  for (let k = low; k <= high; k++) {
    const left = bins[k - 1],
      v = bins[k],
      right = bins[k + 1];
    if (v < peak * 0.11 || v <= left || v < right) continue;
    const offset = (0.5 * (left - right)) / (left + right - 2 * v);
    const rise = Math.max(
      0,
      v - Math.max(previous[k - 1], previous[k], previous[k + 1]),
    );
    peaks.push({ freq: (k + offset) * hz, v, rise });
  }
  if (peaks.length < 4) return 0;
  let best = 0;
  for (let pitch = 85; pitch <= 400; pitch += 5) {
    let count = 0,
      power = 0,
      novelty = 0,
      lower = false,
      upper = false,
      odd = false;
    for (const { freq, v, rise } of peaks) {
      const harmonic = Math.round(freq / pitch);
      if (
        harmonic > 24 ||
        Math.abs(freq - harmonic * pitch) >
          Math.min(pitch * 0.17, hz * 0.55 + freq * 0.012)
      )
        continue;
      if (freq < 1050) lower = true;
      if (freq > 1050) upper = true;
      if (harmonic % 2 === 1) odd = true;
      count++;
      power += v * v;
      novelty += rise * rise;
    }
    if (
      !lower ||
      !upper ||
      !odd ||
      count < 4 ||
      power < energy * 0.23 ||
      power < peak * peak * 1.35
    )
      continue;
    const score = Math.sqrt(novelty) * Math.min(1, (power / energy) * 2);
    if (score > best) {
      best = score;
      pitches[index] = pitch;
    }
  }
  return best;
}

export function vocalCues(samples: Float32Array, rate: number): VocalCue[] {
  if (rate < 8000) return [];
  const size = 2 ** Math.round(Math.log2(rate * 0.043)),
    hop = Math.round(rate * 0.01);
  const transform = spectrum(size);
  const frames = Math.max(0, Math.floor((samples.length - size) / hop) + 1);
  const rises = new Float32Array(frames);
  const pitches = new Float32Array(frames);
  // Compare each band with its energy five hops (50 ms) earlier.
  const history = Array.from({ length: 6 }, () => new Float32Array(size / 2));
  let peak = 0;
  for (let i = 0; i < frames; i++) {
    const bins = history[i % 6];
    transform(samples, i * hop, bins);
    rises[i] = voicedFrame(bins, history[(i + 1) % 6], rate / size, pitches, i);
    peak = Math.max(peak, rises[i]);
  }
  if (!peak) return [];
  // A vowel has to persist beyond the initial transient. Pool over 50 ms
  // and normalise locally so a loud chorus doesn't hide a quieter verse.
  const strength = new Float32Array(frames);
  for (let i = 0; i + 4 < frames; i++) {
    let strongest = i;
    for (let j = i + 1; j < i + 5; j++)
      if (rises[j] > rises[strongest]) strongest = j;
    const pitch = pitches[strongest];
    if (!pitch) continue;
    let sum = 0,
      voiced = 0;
    for (let j = i; j < i + 5; j++) {
      if (
        Math.abs(pitches[j] - pitch) > pitch * 0.12 ||
        rises[j] < peak * 0.012
      )
        continue;
      sum += rises[j];
      voiced++;
    }
    if (voiced >= 3) strength[i] = sum / 5;
  }
  const cues: VocalCue[] = [];
  for (let i = 1; i < frames - 1; i++) {
    const value = strength[i];
    if (
      value < peak * 0.055 ||
      value < strength[i - 1] ||
      value <= strength[i + 1]
    )
      continue;
    let local = peak * 0.35;
    for (let j = Math.max(0, i - 125); j <= Math.min(frames - 1, i + 125); j++)
      local = Math.max(local, strength[j]);
    if (value < local * 0.24) continue;
    const time = (i * hop + size / 2) / rate;
    const prior = cues.at(-1);
    if (prior && time - prior.time < 0.125) {
      if (prior.strength >= value / local) continue;
      cues.pop();
    }
    cues.push({ time, strength: value / local });
  }
  return cues;
}
