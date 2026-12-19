import type { BeatRange } from "./locks.ts";
import { division } from "./rhythm.ts";
import { timeAtBeat, type Chart, type Timing, type Lane } from "./song.ts";
import { beatAtTime } from "./timing.ts";
import type { Step } from "./patterns.ts";
// Pointing up before rotation, in DDR lane order left, down, up, right.
const rotations = [-Math.PI / 2, Math.PI, 0, Math.PI / 2];

export function arrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  lane: number,
  filled: boolean,
  color = "#d4fa99",
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotations[lane]);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(0, -0.5);
  for (const [px, py] of [
    [0.48, -0.04],
    [0.31, 0.14],
    [0.16, 0],
    [0.16, 0.46],
    [-0.16, 0.46],
    [-0.16, 0],
    [-0.31, 0.14],
    [-0.48, -0.04],
  ]) {
    ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = filled ? color : "#1b3029";
  ctx.fill();
  ctx.strokeStyle = filled ? "#0e241b" : "#93aa9b";
  ctx.lineWidth = 1.8 / size;
  ctx.stroke();
  ctx.restore();
}

export function contactLabel(
  ctx: CanvasRenderingContext2D, x: number, y: number, width: number,
  foot: number, inferred = false,
) {
  const label = (foot === 0 ? "L" : foot === 1 ? "R" : "H") + (inferred ? "?" : "");
  const w = inferred ? 21 : 16;
  const cx = x + width / 2 - w / 2 - 2;
  ctx.save();
  ctx.fillStyle = foot === 0 ? "#aff3ef" : foot === 1 ? "#ffe2ae" : "#ffc7e7";
  ctx.strokeStyle = "#102b25";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, y - 8, w, 16, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#102b25";
  ctx.font = "bold 11px system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, cx, y + 0.5);
  ctx.restore();
}

export function drawLocks(
  ctx: CanvasRenderingContext2D,
  locks: BeatRange[],
  y: (beat: number) => number,
  left: number,
  span: number,
  height: number,
) {
  for (const lock of locks) {
    const from = Math.max(0, y(lock.start));
    const to = Math.min(height, y(lock.end));
    if (to <= from) continue;
    ctx.fillStyle = "#ffbe7733";
    ctx.fillRect(left, from, span, to - from);
    ctx.fillStyle = "#ffc68d";
    ctx.fillRect(left - 3, from, 3, to - from);
  }
}

export function drawChart(
  canvas: HTMLCanvasElement,
  selected: Chart,
  grid: Timing,
  now: number,
  play?: Pick<import("./judge.ts").Judge, "outcomes" | "pressed">,
  marks?: { start?: number; end?: number },
  liveKeys?: ReadonlyMap<Lane, { beat: number }>,
  footwork?: { steps: Step[]; inferred: boolean },
  locks: BeatRange[] = [],
  changes?: ReadonlySet<Chart["notes"][number]>,
) {
  const ctx = canvas.getContext("2d")!;
  const { width, height } = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const pixels = [Math.round(width * dpr), Math.round(height * dpr)];
  if (canvas.width !== pixels[0] || canvas.height !== pixels[1]) {
    canvas.width = pixels[0];
    canvas.height = pixels[1];
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const laneWidth = Math.min(70, width / 5);
  const left = (width - 4 * laneWidth) / 2;
  // Recording needs room above the targets so a tap remains visible after
  // its timestamp. Keep scrolling at the same pace as the ordinary player.
  const target = liveKeys
    ? height * 0.6
    : play
      ? Math.min(96, height * 0.24)
      : 38;
  const speed = (height - (liveKeys ? 38 : target)) / 2.4;

  const yAt = (beat: number) => target + (timeAtBeat(grid, beat) - now) * speed;
  ctx.fillStyle = "#162a2399";
  ctx.fillRect(left, 0, 4 * laneWidth, height);
  drawLocks(ctx, locks, yAt, left, 4 * laneWidth, height);
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    ctx.strokeStyle = "#79998638";
    ctx.beginPath();
    ctx.moveTo(left + i * laneWidth, 0);
    ctx.lineTo(left + i * laneWidth, height);
    ctx.stroke();
  }
  for (
    let beat = Math.max(0, Math.floor(beatAtTime(grid, now - target / speed)));
    beat <= beatAtTime(grid, now + 2.5);
    beat++
  ) {
    const y = yAt(beat);
    if (y < 0 || y > height) continue;
    ctx.fillStyle = beat % 2 === 0 ? "#7b99844d" : "#7b998421";
    ctx.fillRect(left, y, 4 * laneWidth, 1);
  }
  for (const [name, time, color] of [
    ["IN", marks?.start, "#d4fa99"],
    ["OUT", marks?.end, "#ffbd87"],
  ] as const) {
    if (time === undefined) continue;
    const y = target + (time - now) * speed;
    if (y < 0 || y > height) continue;
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(width - left, y);
    ctx.stroke();
    ctx.font = "bold 11px system-ui";
    ctx.textAlign = "right";
    ctx.fillText(name, left - 5, y + 4);
    ctx.restore();
  }
  for (let lane = 0; lane < 4; lane++)
    arrow(
      ctx,
      left + (lane + 0.5) * laneWidth,
      target,
      laneWidth * 0.65,
      lane,
      play?.pressed.has(lane as Lane) ?? false,
    );
  for (const [index, note] of selected.notes.entries()) {
    const y = yAt(note.beat);
    if (y > height + laneWidth) break;
    const held = liveKeys?.get(note.lane)?.beat === note.beat;
    const endY = held
      ? target
      : note.endBeat === undefined
        ? y
        : yAt(note.endBeat);
    const state = play?.outcomes.get(note);
    if (
      state === "hit" ||
      endY < (play || liveKeys ? -laneWidth / 2 : target - 2)
    )
      continue;
    const x = left + (note.lane + 0.5) * laneWidth;
    const color = division(note.beat).color;
    const headY =
      liveKeys || (play && state !== "holding") ? y : Math.max(target, y);
    if (held || note.endBeat !== undefined) {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.6;
      ctx.fillRect(
        x - laneWidth * 0.11,
        headY,
        laneWidth * 0.22,
        Math.max(0, endY - headY),
      );
      ctx.globalAlpha = 1;
      ctx.fillRect(x - laneWidth * 0.17, endY - 2, laneWidth * 0.34, 4);
    }
    if (changes?.has(note)) {
      ctx.beginPath();
      ctx.arc(x, headY, laneWidth * 0.43, 0, 2 * Math.PI);
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#f5ffbc";
      ctx.stroke();
    }
    arrow(ctx, x, headY, laneWidth * 0.65, note.lane, true, color);
    if (footwork)
      contactLabel(ctx, x, headY, laneWidth, footwork.steps[index].foot, footwork.inferred);
  }
  if (liveKeys)
    for (const [lane, key] of liveKeys)
      arrow(
        ctx,
        left + (lane + 0.5) * laneWidth,
        target,
        laneWidth * 0.65,
        lane,
        true,
        division(key.beat).color,
      );
}
