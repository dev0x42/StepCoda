import { Calibration, intervalMs, pulses, warmup } from "./pad.ts";

// Isolate the click track from song timing, playback speed and export.
export function calibration(panel: HTMLElement, interrupt: () => void, apply: (ms: number) => void) {
  const box = document.createElement("div");
  box.className = "calibration";
  box.innerHTML = `
    <button>Calibrate input</button>
    <button hidden>Apply offset</button>
    <p>Listen for two clicks, then tap one panel on each of eight beats. Muted audio uses flashes only.</p>
    <strong hidden></strong>`;
  panel.append(box);
  const [start, accept] = box.querySelectorAll("button");
  const help = box.querySelector("p")!;
  const instructions = help.textContent;
  const pulse = box.querySelector("strong")!;
  const mute = document.getElementById("quiet") as HTMLInputElement;
  let context: AudioContext | undefined;
  let frame = 0;
  let tap: (() => void) | undefined;

  function cancel() {
    cancelAnimationFrame(frame);
    if (context) void context.close();
    context = tap = undefined;
    start.textContent = "Calibrate input";
    accept.hidden = pulse.hidden = true;
    help.textContent = instructions;
  }

  start.onclick = async () => {
    if (context) return cancel();
    interrupt();
    const trial = new Calibration();
    try {
      const audio = context = new AudioContext();
      start.textContent = "Cancel calibration";
      await audio.resume();
      if (audio !== context) return;
      const first = audio.currentTime + 0.45;
      const elapsed = () => (audio.currentTime - first) * 1000;
      const output = audio.createGain();
      output.gain.value = mute.checked ? 0 : 1;
      output.connect(audio.destination);
      for (let i = 0; i < warmup + pulses; i++) {
        const at = first + i * intervalMs / 1000;
        const tone = audio.createOscillator();
        tone.frequency.value = i < warmup ? 580 : 930;
        const gain = audio.createGain();
        gain.gain.setValueAtTime(0.18, at);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
        tone.connect(gain).connect(output);
        tone.start(at);
        tone.stop(at + 0.06);
      }
      tap = () => trial.tap(elapsed());
      pulse.hidden = false;
      function tick() {
        const time = elapsed();
        const i = Math.floor(time / intervalMs);
        if (time >= (warmup + pulses - 1) * intervalMs + 300) {
          cancel();
          const ms = trial.suggestion();
          if (ms === undefined) {
            help.textContent = "No reliable offset. Try again with steady taps on at least five beats.";
            return;
          }
          help.textContent = trial.count + " taps · Suggested offset " +
            (ms > 0 ? "+" : "") + ms + " ms. Apply to practice scoring for this input?";
          accept.hidden = false;
          accept.onclick = () => {
            apply(ms);
            accept.hidden = true;
            help.textContent = "Applied " + ms + " ms to practice.";
          };
          return;
        }
        output.gain.value = mute.checked ? 0 : 1;
        const label = i < 0 ? "Ready" : i < warmup
          ? "Listen · " + (i + 1)
          : "Tap · " + (i - warmup + 1) + " / " + pulses;
        if (pulse.textContent !== label) pulse.textContent = label;
        pulse.classList.toggle("beat", time >= 0 && time % intervalMs < 125);
        frame = requestAnimationFrame(tick);
      }
      tick();
    } catch {
      cancel();
      help.textContent = "Calibration unavailable. Enter an offset manually.";
    }
  };
  return {
    cancel,
    start,
    tap: () => tap?.(),
    get running() { return !!context; },
  };
}
