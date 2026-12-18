import type { estimateDifficulty } from "./difficulty.ts";
import { fingerprint } from "./project.ts";
import { maxMeter, type Scale } from "./scale.ts";
import type { Chart, Timing } from "./song.ts";

export const challenges = ["stamina", "speed", "technique"] as const;
type Challenge = typeof challenges[number];
type Stats = ReturnType<typeof estimateDifficulty>["stats"];

export function demands(stats: Stats) {
  return {
    stamina: stats.activeSeconds * (1 - stats.recovery),
    speed: stats.peakTwoSeconds,
    technique: stats.jumpsPerMinute + stats.heldStepsPerMinute + stats.quickRepeatsPerMinute,
  };
}

export interface Sample {
  song: string;
  scale: Scale;
  reference: number;
  demands: ReturnType<typeof demands>;
}

export interface Rating extends Sample {
  chart: string;
  rating: number;
  challenges: Challenge[];
}

// Changing a file name, target meter, seed or inferred foot doesn't change
// the steps. Re-rating the same performance replaces the previous vote.
export function chartKey(chart: Chart, grid: Timing) {
  const rows = chart.notes.map(n => [n.beat, n.lane, n.endBeat ?? n.beat])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const data = [grid.beatZero, grid.tempos.map(t => [t.beat, t.bpm]), rows];
  return fingerprint(new TextEncoder().encode(JSON.stringify(data)).buffer);
}

const format = "StepCoda pad ratings";
const key = "stepcoda.padRatings.v1";
const digest = (id: unknown) => typeof id === "string" && /^[0-9a-f]{64}$/.test(id);

function validate(row: Rating) {
  if ((row.scale !== "classic" && row.scale !== "modern") || !digest(row.song) || !digest(row.chart) ||
      !Number.isFinite(row.rating) || row.rating < 1 || row.rating > maxMeter(row.scale) ||
      !Number.isInteger(row.rating * 10) ||
      !Number.isFinite(row.reference) || row.reference < 1 ||
      !Array.isArray(row.challenges) || !row.challenges.every(c => challenges.includes(c)) ||
      !challenges.every(c => Number.isFinite(row.demands[c]) && row.demands[c] >= 0))
    throw new Error("Invalid pad rating.");
  const { song, chart, scale, rating, reference } = row;
  const { stamina, speed, technique } = row.demands;
  return { song, chart, scale, rating, reference, demands: { stamina, speed, technique },
    challenges: challenges.filter(c => row.challenges.includes(c)) };
}

const id = (row: Rating) => [row.scale, row.song, row.chart].join(".");
export function readRatings(json: string): Rating[] {
  const data = JSON.parse(json);
  if (data?.format !== format || data.version !== 1 || !Array.isArray(data.ratings))
    throw new Error("Invalid pad profile.");
  const unique = new Map<string, Rating>();
  for (const row of data.ratings) {
    const value = validate(row);
    unique.set(id(value), value);
  }
  return [...unique.values()];
}

export function openRatings(storage = () => localStorage) {
  let rows: Rating[] = [];
  let notice = "";
  let automatic = false;
  function read() {
    try {
      const json = storage().getItem(key);
      rows = json ? readRatings(json) : [];
      automatic = storage().getItem(key + ".automatic") === "true";
      notice = "";
    } catch {
      notice = "Could not read local ratings. Changes stay in this tab.";
    }
  }
  read();
  const serialize = () => JSON.stringify({ format, version: 1, ratings: rows });
  return {
    get rows() { return rows; },
    get notice() { return notice; },
    get automatic() { return automatic; },
    setAutomatic(value: boolean) {
      automatic = value;
      try {
        storage().setItem(key + ".automatic", String(value));
      } catch {
        notice = "Settings stay in this tab. Browser storage is unavailable.";
      }
    },
    serialize,
    record(row: Rating) {
      const next = validate(row);
      // Include ratings saved in another tab since this song opened.
      if (!notice) read();
      rows = [...rows.filter(r => id(r) !== id(next)), next];
      if (!notice) {
        try {
          storage().setItem(key, serialize());
        } catch {
          notice = "New ratings stay in this tab. Export before closing.";
        }
      }
    },
    reset() {
      rows = [];
      try {
        storage().removeItem(key);
        notice = "";
      } catch {
        notice = "Cleared this tab only. Browser storage could not be cleared.";
      }
    },
  };
}
