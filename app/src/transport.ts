import { leadIn, type Passage } from "./passage.ts";
import { timeAtBeat, type Timing } from "./song.ts";
import { beatAtTime } from "./timing.ts";

// Schedule both music and metronome on the audio clock. Replacing a
// playback session disconnects all its pending clicks, including on seeks.
export class Transport {
  private source?: AudioBufferSourceNode;
  private clicks?: GainNode;
  private timer?: number;
  private start = 0;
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
    const elapsed = this.context.currentTime - this.start;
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
  constructor(
    private context: AudioContext,
    readonly buffer: AudioBuffer,
    public grid: Timing,
  ) {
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
      return (
        leadIn(r) +
        ((this.context.currentTime - this.start - r.end) % (r.end - leadIn(r)))
      );
    return Math.min(
      this.buffer.duration,
      Math.max(this.stoppedAt, this.context.currentTime - this.start),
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
  }
  seek(seconds: number) {
    const resume = this.playing;
    this.pause();
    this.stoppedAt = Math.min(this.buffer.duration, Math.max(0, seconds));
    if (resume && this.stoppedAt < this.buffer.duration) this.play();
  }
  play() {
    if (this.playing) return;
    if (this.stoppedAt >= this.buffer.duration) this.stoppedAt = 0;
    const ctx = this.context;
    const source = ctx.createBufferSource();
    this.source = source;
    source.buffer = this.buffer;
    const range = this.loop;
    if (range) {
      source.loop = true;
      source.loopStart = leadIn(range);
      source.loopEnd = range.end;
    }
    source.connect(this.output);
    const clicks = ctx.createGain();
    this.clicks = clicks;
    clicks.gain.value = this.enabled ? 1 : 0;
    clicks.connect(this.output);
    const when = ctx.currentTime + 0.025;
    this.start = when - this.stoppedAt;
    source.start(when, this.stoppedAt);
    source.onended = () => this.pause();
    let beat = Math.max(
      0,
      Math.ceil(beatAtTime(this.grid, this.stoppedAt) - 1e-6),
    );
    let origin = this.start;
    const schedule = () => {
      // Rebase future clicks at each audio wrap, including tempo changes.
      if (range && origin + range.end < ctx.currentTime) {
        origin = this.start + this.pass * (range.end - leadIn(range));
        beat = Math.max(
          0,
          Math.ceil(beatAtTime(this.grid, leadIn(range)) - 1e-6),
        );
      }
      while (true) {
        const t = timeAtBeat(this.grid, beat);
        if (range && t >= range.end - 1e-7) {
          if (origin + range.end > ctx.currentTime + 0.2) return;
          origin += range.end - leadIn(range);
          beat = Math.max(
            0,
            Math.ceil(beatAtTime(this.grid, leadIn(range)) - 1e-6),
          );
          continue;
        }
        if (t >= this.buffer.duration || t + origin > ctx.currentTime + 0.2)
          return;
        beat++;
        const at = t + origin;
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
