import { validLocks, type MeterLocks } from "./locks.ts";
import { maxMeter, validMeter, scaleTag, type Scale } from "./scale.ts";
import { validVisuals, type Visuals } from "./visuals.ts";
import { validBookmark, type Bookmark } from "./passage.ts";
import {
  validateFootwork,
  validateEditedSteps,
  type Batch,
  type GeneratedChart,
  type FailedChart,
} from "./generate.ts";
import {
  counts,
  scan,
  rowsOf,
  validStyle,
  type Preferences,
} from "./patterns.ts";
import { timeAtBeat, type Timing } from "./song.ts";
import { validSections, type SongSection } from "./structure.ts";
import { beatAtTime, withAnchors, type Anchor } from "./timing.ts";
import { effort } from "./effort.ts";
import type { Analysis } from "./analyze.ts";

export interface Settings {
  base: Timing;
  pins: Anchor[];
  sections?: SongSection[];
}
export interface Configuration {
  scale?: Scale;
  settings: Settings;
  grid: Timing;
  prefs: Preferences;
  meters: number[];
}
type SavedChart = Pick<
  GeneratedChart,
  "meter" | "scale" | "notes" | "version" | "seed" | "edited"
>;
export interface SavedSet extends Configuration {
  locks?: MeterLocks;
  charts: SavedChart[];
  failed: FailedChart[];
  seeds: Record<number, number>;
}
export interface Project {
  exportPercent?: number;
  visuals?: Visuals;
  bookmarks?: Bookmark[];
  source: { name: string; sha256: string; duration: number };
  metadata: { title: string; artist: string };
  detected: Pick<Analysis, "timing" | "review" | "reviewReasons">;
  position: number;
  selected: number;
  accepted?: SavedSet;
  draft?: Configuration;
}

export function detectedTiming({ timing, review, reviewReasons }: Analysis): Project["detected"] {
  return review.length && reviewReasons ? { timing, review, reviewReasons } : { timing, review };
}

export async function fingerprint(data: ArrayBuffer) {
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export const maxProjectBytes = 16 * 1024 * 1024;
const format = "StepCoda";
export function serializeProject(project: Project) {
  // Keep attachment bytes in memory only. Saved song and pack projects
  // reconnect the originals by fingerprint, just like their MP3s.
  return JSON.stringify({ ...project, format, version: 1 }, (_key, value) =>
    value instanceof File ? undefined : value,
  );
}

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error("Invalid project data");
}
function validSeed(n: number) {
  return Number.isSafeInteger(n) && n >= 0 && n < Number.MAX_SAFE_INTEGER;
}
function timing(grid: Timing) {
  check(
    Number.isFinite(grid.beatZero) &&
      grid.beatZero >= -3600 &&
      grid.beatZero <= 86400,
  );
  check(
    Array.isArray(grid.tempos) &&
      grid.tempos.length <= 10000 &&
      grid.tempos[0]?.beat === 0,
  );
  let previous = -1;
  for (const { beat, bpm } of grid.tempos) {
    check(
      Number.isFinite(beat) &&
        beat > previous &&
        beat <= 86400 * 34 &&
        Number.isFinite(bpm) &&
        bpm >= 1 &&
        bpm <= 2000,
    );
    previous = beat;
  }
}
function config(c: Configuration, duration: number) {
  timing(c.settings.base);
  timing(c.grid);
  const pins = c.settings.pins;
  check(Array.isArray(pins) && pins.length <= 10000);
  check(new Set(pins.map((p) => p.beat)).size === pins.length);
  for (const p of pins)
    check(
      Number.isFinite(p.beat) &&
        p.beat >= 0 &&
        Number.isFinite(p.seconds) &&
        p.seconds >= 0 &&
        p.seconds <= duration,
    );
  const resolved = pins.length
    ? withAnchors(c.settings.base, pins)
    : c.settings.base;
  check(
    c.grid.beatZero === resolved.beatZero &&
      c.grid.tempos.length === resolved.tempos.length,
  );
  check(
    c.grid.tempos.every(
      (t, i) =>
        t.beat === resolved.tempos[i].beat &&
        Math.abs(t.bpm - resolved.tempos[i].bpm) < 1e-8,
    ),
  );
  if (c.settings.sections !== undefined)
    check(validSections(c.settings.sections, beatAtTime(c.grid, duration)));
  checkChoices(c);
}
export function checkChoices(
  c: Pick<Configuration, "meters" | "prefs" | "scale">,
) {
  check(
    Array.isArray(c.meters) &&
      maxMeter(c.scale) > 0 &&
      c.meters.length <= maxMeter(c.scale) &&
      c.meters.every(
        (m, i) => validMeter(m, c.scale) && (!i || m > c.meters[i - 1]),
      ),
  );
  check(validStyle(c.prefs));
}

// Manual edits and reopened projects use the same event-derived statistics.
export function describeChart(
  { meter, scale, notes, seed, version, edited }: SavedChart,
  grid: Timing,
): GeneratedChart {
  return {
    ...scaleTag(scale),
    meter,
    notes,
    seed,
    version,
    ...(edited ? { edited: true } : {}),
    stats: effort({ meter, notes }, grid),
    counts: counts(scan(rowsOf(notes, grid))),
  };
}

export function restoreCharts(set: SavedSet): Batch {
  return {
    failed: set.failed,
    charts: set.charts.map((chart) =>
      describeChart({ ...chart, scale: set.scale }, set.grid),
    ),
  };
}

export function readProject(text: string): Project {
  try {
    const p = JSON.parse(text) as Project & { format: string; version: number };
    check(
      (p.format === format || p.format === "DDR Song Creator") &&
        p.version === 1,
    );
    if (p.exportPercent !== undefined)
      check(
        Number.isInteger(p.exportPercent) &&
          p.exportPercent >= 75 &&
          p.exportPercent <= 125,
      );
    const { name, sha256, duration } = p.source;
    check(
      typeof name === "string" &&
        name.length > 0 &&
        typeof sha256 === "string" &&
        /^[0-9a-f]{64}$/.test(sha256),
    );
    if (p.visuals !== undefined) check(validVisuals(p.visuals, duration));
    check(Number.isFinite(duration) && duration > 0 && duration <= 86400);
    check(
      Number.isFinite(p.position) &&
        p.position >= 0 &&
        p.position <= duration &&
        validMeter(p.selected, (p.accepted ?? p.draft)?.scale),
    );
    for (const field of [p.metadata.title, p.metadata.artist])
      check(typeof field === "string" && field.length <= 256);
    timing(p.detected.timing);
    check(
      Array.isArray(p.detected.review) &&
        p.detected.review.length <= 10000 &&
        p.detected.review.every(
          (t) => Number.isFinite(t) && t >= 0 && t <= duration,
        ),
    );
    const reasons = p.detected.reviewReasons;
    if (reasons !== undefined) {
      const stamps = new Set(p.detected.review.map(String));
      check(reasons && typeof reasons === "object" && !Array.isArray(reasons));
      for (const [stamp, reason] of Object.entries(reasons))
        check(stamps.has(stamp) && ["opening", "gap", "drift"].includes(reason));
    }
    if (p.bookmarks !== undefined)
      check(
        Array.isArray(p.bookmarks) &&
          p.bookmarks.every((b) => validBookmark(b, duration)),
      );
    if (p.draft !== undefined) config(p.draft, duration);
    const set = p.accepted;
    check(set || p.draft);
    if (set) {
      config(set, duration);
      check(
        Array.isArray(set.charts) &&
          set.charts.length > 0 &&
          Array.isArray(set.failed),
      );
      check(
        set.seeds && typeof set.seeds === "object" && !Array.isArray(set.seeds),
      );
      check(set.charts.length + set.failed.length === set.meters.length);
      const meters = [...set.charts, ...set.failed]
        .map((c) => c.meter)
        .sort((a, b) => a - b);
      check(
        meters.length === set.meters.length &&
          meters.every((m, i) => m === set.meters[i]),
      );
      check(set.charts.some((c) => c.meter === p.selected));
      if (set.locks !== undefined)
        check(validLocks(set.locks, set.charts, beatAtTime(set.grid, duration)));
      for (const item of [...set.charts, ...set.failed]) {
        check(
          validSeed(item.seed) &&
            validSeed(set.seeds[item.meter]) &&
            set.seeds[item.meter] >= item.seed,
        );
      }
      for (const failure of set.failed)
        check(typeof failure.reason === "string");
      for (const c of set.charts) {
        check(c.scale === undefined || c.scale === set.scale);
        check(c.edited === undefined || typeof c.edited === "boolean");
        check(
          typeof c.version === "string" &&
            c.version.length > 0 &&
            Array.isArray(c.notes) &&
            c.notes.length > 0,
        );
        for (const n of c.notes) {
          check(Number.isInteger(n.lane) && n.lane >= 0 && n.lane <= 3);
          for (const beat of [n.beat, n.endBeat ?? n.beat]) {
            check(
              Number.isFinite(beat) &&
                Number.isSafeInteger(beat * 48) &&
                beat >= 0 &&
                beat <= duration * 34 + 8,
            );
          }
        }
        if (c.edited) validateEditedSteps(c.notes);
        else validateFootwork(c.notes, true);
        const last = c.notes.reduce(
          (max, n) => Math.max(max, n.endBeat ?? n.beat),
          0,
        );
        check(timeAtBeat(set.grid, last) <= duration + 0.1);
      }
    }
    return p;
  } catch {
    throw new Error(
      "Cannot open this project. Choose a valid version 1 .ddr.json file.",
    );
  }
}
