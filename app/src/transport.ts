import { leadIn, type Passage } from "./passage.ts";
import { timeAtBeat, type Timing } from "./song.ts";
import { beatAtTime } from "./timing.ts";

// Schedule both music and metronome on the audio clock. Replacing a
// playback session disconnects all its pending clicks, including on seeks.
export class Transport {
  private source?: AudioBufferSourceNode;
  private countGain?: GainNode;
  private clicks?: GainNode;
  private timer?: number;
  private start = 0;
  private music?: AudioBuffer;
  rate = 1;
  private begins = 0;
  get countdown() {
    return this.playing
      ? Math.max(0, this.begins - this.context.currentTime)
      : 0;
  }
  setSpeed(rate: number, buffer: AudioBuffer) {
    const resume = this.playing;
    this.pause();
    this.rate = rate;
    this.music = buffer;
    if (resume) this.play();
  }
  private get elapsed() {
    return (this.context.currentTime - this.start) * this.rate;
  }
  private loop?: Passage;
  setLoop(range?: Passage) {
    const resume = this.playing;
    this.pause();
    this.loop = range;
    if (range) this.stoppedAt = leadIn(range);
    if (resume) this.play();
  }
  get pass() {
    const r = this.loop;
    if (!r || !this.playing) return 0;
    const elapsed = this.elapsed;
    return elapsed < r.end
      ? 0
      : 1 + Math.floor((elapsed - r.end) / (r.end - leadIn(r)));
  }
  private stoppedAt = 0;
  private enabled = true;
  private output: GainNode;
  set muted(value: boolean) {
    this.output.gain.value = value ? 0 : 1;
  }
  private context: AudioContext;
  readonly buffer: AudioBuffer;
  grid: Timing;
  previewIntro = false;
  constructor(context: AudioContext, buffer: AudioBuffer, grid: Timing) {
    this.context = context;
    this.buffer = buffer;
    this.grid = grid;
    this.output = context.createGain();
    this.output.connect(context.destination);
  }
  dispose() {
    this.pause();
    this.output.disconnect();
  }
  get playing() {
    return !!this.source;
  }
  get position() {
    if (!this.playing) return this.stoppedAt;
    const r = this.loop;
    if (r && this.pass)
      return leadIn(r) + ((this.elapsed - r.end) % (r.end - leadIn(r)));
    return Math.min(
      this.buffer.duration,
      Math.max(this.stoppedAt, this.elapsed),
    );
  }
  set click(on: boolean) {
    this.enabled = on;
    if (this.clicks) this.clicks.gain.value = on ? 1 : 0;
  }
  pause() {
    this.stoppedAt = this.position;
    clearInterval(this.timer);
    if (this.source) {
      this.source.onended = null;
      this.source.stop();
      this.source.disconnect();
      this.source = undefined;
    }
    this.clicks?.disconnect();
    this.countGain?.disconnect();
  }
  seek(seconds: number) {
    const resume = this.playing;
    this.pause();
    this.stoppedAt = Math.min(this.buffer.duration, Math.max(0, seconds));
    if (resume && this.stoppedAt < this.buffer.duration) this.play();
  }
  play(countIn = 0) {
    if (this.playing) return;
    if (this.stoppedAt >= this.buffer.duration) this.stoppedAt = 0;
    const ctx = this.context;
    const source = ctx.createBufferSource();
    this.source = source;
    source.buffer = this.music ?? this.buffer;
    const range = this.loop;
    if (range) {
      source.loop = true;
      source.loopStart = leadIn(range) / this.rate;
      source.loopEnd = range.end / this.rate;
    }
    source.connect(this.output);
    const clicks = ctx.createGain();
    this.clicks = clicks;
    clicks.gain.value = this.enabled ? 1 : 0;
    clicks.connect(this.output);
    const when = (this.begins = ctx.currentTime + 0.025 + countIn);
    if (countIn) {
      const gain = ctx.createGain();
      gain.connect(this.output);
      this.countGain = gain;
      for (let i = 0; i < 3; i++) {
        const at = when - countIn + (i * countIn) / 3,
          tone = ctx.createOscillator(),
          envelope = ctx.createGain();
        tone.connect(envelope).connect(gain);
        tone.frequency.value = i === 2 ? 990 : 660;
        envelope.gain.setValueAtTime(0.25, at);
        envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
        tone.start(at);
        tone.stop(at + 0.08);
      }
    }
    this.start = when - this.stoppedAt / this.rate;
    source.start(when, this.stoppedAt / this.rate);
    source.onended = () => this.pause();
    // During timing review, project the first tempo backwards so the
    // listener can compare a suspected missed opening against the click.
    const nextBeat = (time: number) => {
      const beat = Math.ceil(beatAtTime(this.grid, time) - 1e-6);
      return this.previewIntro ? beat : Math.max(0, beat);
    };
    let beat = nextBeat(this.stoppedAt);
    let origin = this.start;
    const schedule = () => {
      // Rebase future clicks at each audio wrap, including tempo changes.
      if (range && origin + range.end / this.rate < ctx.currentTime) {
        origin =
          this.start + (this.pass * (range.end - leadIn(range))) / this.rate;
        beat = nextBeat(leadIn(range));
      }
      while (true) {
        const t = timeAtBeat(this.grid, beat);
        if (range && t >= range.end - 1e-7) {
          if (origin + range.end / this.rate > ctx.currentTime + 0.2) return;
          origin += (range.end - leadIn(range)) / this.rate;
          beat = nextBeat(leadIn(range));
          continue;
        }
        if (
          t >= this.buffer.duration ||
          t / this.rate + origin > ctx.currentTime + 0.2
        )
          return;
        beat++;
        const at = t / this.rate + origin;
        if (at < ctx.currentTime) continue;
        const oscillator = ctx.createOscillator();
        const envelope = ctx.createGain();
        oscillator.frequency.value = 1450;
        envelope.gain.setValueAtTime(0.34, at);
        envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.04);
        oscillator.connect(envelope).connect(clicks);
        oscillator.start(at);
        oscillator.stop(at + 0.04);
      }
    };
    schedule();
    this.timer = window.setInterval(schedule, 50);
  }
}
