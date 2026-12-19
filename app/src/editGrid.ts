import type { BeatRange } from "./locks.ts";
import { arrow, contactLabel, drawLocks } from "./watch.ts";
import { division, sameCell, type layout, type Cell } from "./edit.ts";
import type { Step } from "./patterns.ts";

export function drawGrid(
  canvas: HTMLCanvasElement,
  geom: ReturnType<typeof layout>,
  notes: Step[],
  cursor: Cell | undefined,
  selected?: Step,
  ghost?: Cell,
  release?: number,
  marks?: { start?: number; end?: number },
  locks: BeatRange[] = [],
  showFeet = false,
  inferred = false,
  changes?: ReadonlySet<Step>,
) {
  const { width, height, top, laneWidth, left, x, y, end, now, step, row } =
    geom;
  const ctx = canvas.getContext("2d")!;
  const scale = window.devicePixelRatio || 1;
  if (
    canvas.width !== Math.round(width * scale) ||
    canvas.height !== Math.round(height * scale)
  ) {
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const backdrop = canvas.parentElement?.querySelector(".song-backdrop");
  if (!backdrop) {
    ctx.fillStyle = "#152925";
    ctx.fillRect(0, 0, width, height);
  }
  const span = laneWidth * 4;
  const size = Math.min(laneWidth * 0.72, row * 0.96);
  ctx.fillStyle = "#1b352d";
  ctx.fillRect(left, 0, span, height);
  drawLocks(ctx, locks, y, left, span, height);
  for (let i = 0; i <= 4; i++) {
    ctx.fillStyle = "#729a824d";
    ctx.fillRect(left + i * laneWidth, 0, 1, height);
  }
  ctx.font = "600 13px system-ui";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (
    let tick = Math.max(0, Math.ceil(top / step) * step * 8);
    tick <= (top + geom.span) * 8 && tick <= end * 8;
    tick += step * 8
  ) {
    const beat = tick / 8;
    const line = Math.round(y(beat));
    ctx.fillStyle =
      tick % 16 === 0
        ? "#bbd4bcab"
        : tick % 8 === 0
          ? "#a4c3b174"
          : tick % 4 === 0
            ? "#9ec3ac38"
            : tick % 2 === 0
              ? "#9ec3ac1c"
              : "#b987f61a";
    ctx.fillRect(left, line, span, tick % 16 === 0 ? 2 : 1);
    if (tick % 8 === 0) {
      if (backdrop) {
        ctx.fillStyle = "#10241edb";
        ctx.fillRect(
          left - 10 - ctx.measureText(String(beat)).width,
          Math.max(0, Math.min(height - 18, line - 9)),
          ctx.measureText(String(beat)).width + 6,
          18,
        );
      }
      ctx.fillStyle = tick % 16 === 0 ? "#e1efde" : "#a5beaf";
      ctx.fillText(
        String(beat),
        left - 8,
        Math.max(9, Math.min(height - 9, line)),
      );
    }
  }
  if (now >= 0) {
    ctx.fillStyle = "#d4fa99";
    ctx.fillRect(left - 3, y(now), span + 6, 2);
    ctx.beginPath();
    ctx.moveTo(left + span, y(now) + 1);
    ctx.lineTo(left + span + 10, y(now) - 5);
    ctx.lineTo(left + span + 10, y(now) + 7);
    ctx.fill();
  }
  for (const [label, beat, color] of [
    ["IN", marks?.start, "#d4fa99"],
    ["OUT", marks?.end, "#ffbd87"],
  ] as const) {
    if (beat === undefined || y(beat) < 0 || y(beat) > height) continue;
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left, y(beat));
    ctx.lineTo(left + span, y(beat));
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.font = "bold 11px system-ui";
    ctx.fillText(
      label,
      left + span + 12,
      Math.min(height - 8, Math.max(8, y(beat))),
    );
    ctx.restore();
  }
  function head(cell: Cell, tail?: number) {
    const color = division(cell.beat).color;
    if (tail !== undefined) {
      ctx.fillStyle = color;
      ctx.fillRect(x(cell.lane) - 5, y(cell.beat), 10, y(tail) - y(cell.beat));
      ctx.fillRect(x(cell.lane) - 9, y(tail) - 2, 18, 4);
    }
    arrow(ctx, x(cell.lane), y(cell.beat), size, cell.lane, true, color);
  }
  const resizing = selected && release !== undefined;
  const preview = resizing
    ? { ...selected, endBeat: release > selected.beat ? release : undefined }
    : selected;
  for (const note of notes) {
    if (note.beat > top + geom.span + step) break;
    if (resizing && note === selected) continue;
    if ((note.endBeat ?? note.beat) < top - 0.25) continue;
    ctx.globalAlpha = note === selected && ghost ? 0.35 : 1;
    if (changes?.has(note)) {
      ctx.beginPath();
      ctx.arc(x(note.lane), y(note.beat), size * 0.58, 0, Math.PI * 2);
      ctx.strokeStyle = "#f5ffbc";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    head(note, note.endBeat);
    if (showFeet)
      contactLabel(ctx, x(note.lane), y(note.beat), laneWidth, note.foot, inferred);
  }
  ctx.globalAlpha = 1;
  if (resizing && preview) head(preview, preview.endBeat);
  if (!cursor) return;
  const mark = ghost ?? selected ?? cursor;
  ctx.strokeStyle = selected && !ghost ? "#ffffff" : division(mark.beat).color;
  ctx.lineWidth = 2;
  if (!selected && !ghost) ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.roundRect(
    x(mark.lane) - laneWidth * 0.43,
    y(mark.beat) - row / 2 + 1,
    laneWidth * 0.86,
    row - 2,
    5,
  );
  ctx.stroke();
  ctx.setLineDash([]);
  if (preview && !ghost) {
    const { cx, cy, width: w } = geom.handle(preview);
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#142822";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, cy - 4.5, w, 10, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#365646";
    ctx.fillRect(cx - w * 0.24, cy - 1, w * 0.48, 2);
  }
  if (ghost && (!selected || !sameCell(ghost, selected))) {
    ctx.globalAlpha = 0.78;
    head(
      ghost,
      selected?.endBeat === undefined
        ? undefined
        : ghost.beat + selected.endBeat - selected.beat,
    );
    ctx.globalAlpha = 1;
  }
}
