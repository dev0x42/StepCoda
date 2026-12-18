import type { Rating, Sample } from "./ratings.ts";
import { maxMeter } from "./scale.ts";

export const minimumSongs = 3;

// A nearby reference level carries more weight. Compare only the demands
// the player flagged, using relative gaps so seconds and counts do not mix.
function similarity(row: Rating, target: Sample) {
  let gap = 0;
  for (const key of row.challenges) {
    const a = row.demands[key], b = target.demands[key];
    gap += Math.abs(a - b) / Math.max(1, a, b);
  }
  const mismatch = gap / Math.max(1, row.challenges.length);
  return 1 / (1 + Math.abs(row.reference - target.reference) + mismatch);
}

export function personalEstimate(ratings: Rating[], target: Sample) {
  const groups = new Map<string, { count: number; weight: number; adjustment: number }>();
  for (const row of ratings) {
    if (row.scale !== target.scale || row.song === target.song) continue;
    const song = groups.get(row.song) ?? { count: 0, weight: 0, adjustment: 0 };
    const weight = similarity(row, target);
    song.count++;
    song.weight += weight;
    song.adjustment += weight * Math.max(-2, Math.min(2, row.rating - row.reference));
    groups.set(row.song, song);
  }
  const songs = groups.size;
  if (songs < minimumSongs) return { songs };

  // Count each recording at most once. Three equally close songs have the
  // same influence as the reference, protecting a small profile from outliers.
  let adjustment = 0, weight = 0;
  for (const song of groups.values()) {
    adjustment += song.adjustment / song.count;
    weight += song.weight / song.count;
  }
  const correction = adjustment / (minimumSongs + weight);
  const estimate = Number(Math.max(1, Math.min(maxMeter(target.scale),
    target.reference + correction)).toFixed(1));
  let spread = 0;
  for (const song of groups.values()) {
    const deviation = song.adjustment / song.weight - adjustment / weight;
    spread += Math.abs(deviation) * song.weight / song.count;
  }
  const confidence = spread / weight > 0.75
    ? "Low confidence · ratings vary across recordings"
    : weight < minimumSongs * 2
      ? "Limited confidence · few closely matched recordings"
      : "Moderate confidence · consistent ratings on similar recordings";
  return { songs, estimate, confidence };
}

// Each prediction is made without any chart from the recording being scored.
// Only include pairs where both estimates are available.
export function compareRatings(rows: Rating[], scale: Sample["scale"]) {
  const ratings = rows.filter(row => row.scale === scale);
  const songs = new Set(ratings.map(row => row.song)).size;
  if (songs <= minimumSongs) return;
  let reference = 0, personal = 0;
  for (const row of ratings) {
    const { estimate } = personalEstimate(ratings, row);
    if (estimate === undefined) return;
    reference += Math.abs(row.reference - row.rating);
    personal += Math.abs(estimate - row.rating);
  }
  return {
    songs, charts: ratings.length,
    referenceMAE: reference / ratings.length,
    personalMAE: personal / ratings.length,
  };
}
