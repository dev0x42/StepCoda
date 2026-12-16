import { modernReference, modernProfiles, type Scale } from "./scale.ts";
import { measureEffort } from "./effort.ts";
import profiles from "./profiles.json" with { type: "json" };
import type { Chart, Timing } from "./song.ts";

type Metrics = ReturnType<typeof measureEffort>["stats"];
const references = Object.values(profiles);

// Combine related measurements before comparing against the reference ladder.
// The weights are provisional. Caps keep a single burst in a short clip
// from counting as an entire song of jumps, repeats or active freezes.
function factors(s: Metrics, scale: Scale = "classic") {
  return {
    pace: 0.6 * s.rowsPerSecond,
    peak: 0.055 * s.peakTwoSeconds,
    phrase: scale === "modern" ? 0.025 * s.peakSixteenSeconds : 0,
    rhythm: scale === "modern" ? 0.85 * s.beatSpread : 0,
    sustained: 0.54 * s.fastRowShare,
    run: 0.12 * Math.log1p(s.runSeconds),
    recovery: -0.17 * Math.log1p(10 * s.recovery),
    jumps: 0.005 * Math.min(60, s.jumpsPerMinute) + 0.02 * s.jumpPeak,
    holds:
      Math.min(0.3, s.holdOccupancy) +
      0.012 * Math.min(20, s.heldStepsPerMinute),
    returns: 0.0025 * Math.min(60, s.quickRepeatsPerMinute),
    duration:
      0.3 *
      Math.max(-1, Math.min(2, Math.log2(s.activeSeconds / 82))) *
      (0.45 + 0.55 * s.fastRowShare),
  };
}

function score(s: Metrics) {
  return Object.values(factors(s)).reduce((sum, n) => sum + n, 0);
}
const ladder = references.map(score);
function meterFor(points: number, anchors = ladder) {
  // Interpolate between adjacent medians, extending the last interval
  // for charts that feel harder than 10. SSC still uses the chosen meter.
  let i = 1;
  while (i < anchors.length - 1 && points > anchors[i]) i++;
  return Math.max(
    1,
    i + (points - anchors[i - 1]) / (anchors[i] - anchors[i - 1]),
  );
}

function baseDifficulty(s: Metrics) {
  return meterFor(score(s));
}

const unit = (n: number) => Math.max(0, Math.min(1, n));

// Blend in a second reading of sustained pace and rhythmic variety. The
// gate uses the measured effort alone, including when reviewing edits.
function upperAdjustment(s: Metrics, base: number) {
  const weight = unit(base - 7.25) * unit((s.activeSeconds - 20) / 25);
  if (!weight) return 0;

  // Center the correction around a typical 8. A busy two-second fill
  // alone shouldn't earn the same increase as a dense 16-second passage.
  const pace = s.peakSixteenSeconds / 16;
  const density = 0.2 * (Math.min(7, pace) - 4.5);
  const rhythm =
    2 * (Math.min(0.6, s.beatSpread) - 0.4) +
    0.75 * Math.min(0.25, s.eighthSpread);
  const length = Math.min(0.15, 0.5 * Math.log(s.activeSeconds / 82));
  const delta = density + rhythm + length - 0.4 * (base - 8);

  // Require sustained pace to promote a chart. Taper downward corrections
  // near 10 where the reference sample is especially small.
  const ceiling = 0.5 * unit(pace - 3.5);
  const floor = -0.5 * unit(10 - base);
  return weight * Math.max(floor, Math.min(ceiling, delta));
}

export function rawDifficulty(s: Metrics) {
  const base = baseDifficulty(s);
  return base + upperAdjustment(s, base);
}

// Calibrate against actual modern charts. Sustained peak pace and off-beat
// rhythm matter especially above the range of the classic reference set.
function modernScore(s: Metrics) {
  return Object.values(factors(s, "modern")).reduce((sum, n) => sum + n, 0);
}
const modernLadder = modernProfiles.map((p) => (p ? modernScore(p) : 0));
modernLadder[0] = 2 * modernLadder[1] - modernLadder[2];
// Smooth the sparse upper tail. A single 18 must not invert the ladder.
const highStep = (modernLadder[16] - modernLadder[12]) / 4;
for (let i = 17; i < 19; i++) modernLadder[i] = modernLadder[i - 1] + highStep;

export function modernDifficulty(s: Metrics) {
  return Math.min(19, meterFor(modernScore(s), modernLadder));
}

function decimal(s: Metrics, scale: Scale = "classic") {
  if (!(s.activeSeconds > 0)) return;
  const rating = scale === "modern" ? modernDifficulty(s) : rawDifficulty(s);
  return Number(rating.toFixed(1));
}

export function compareDifficulty(
  current: Metrics,
  proposed: Metrics,
  scale: Scale = "classic",
) {
  const before = decimal(current, scale),
    after = decimal(proposed, scale);
  if (before === undefined || after === undefined) return;
  const a = factors(current, scale),
    b = factors(proposed, scale);
  const changes = {
    pace: ["Fewer landings per second", "More landings per second"],
    phrase: ["Lighter busiest passage", "Denser busiest passage"],
    rhythm: ["Less rhythmic variation", "More rhythmic variation"],
    peak: ["Lower peak speed", "Higher peak speed"],
    sustained: ["Less time in sustained runs", "More time in sustained runs"],
    run: ["Shorter longest run", "Longer maximum run"],
    recovery: ["More recovery", "Less recovery"],
    jumps: ["Lighter jump load", "Heavier jump load"],
    holds: ["Lighter freeze load", "Heavier freeze load"],
    returns: ["Fewer rapid panel returns", "More rapid panel returns"],
    duration: [
      "Less sustained effort over the song",
      "More sustained effort over the song",
    ],
  };
  const keys = Object.keys(a) as (keyof typeof a)[];
  const delta = (key: keyof typeof a) => b[key] - a[key];
  const largest = keys.sort(
    (x, y) => Math.abs(delta(y)) - Math.abs(delta(x)),
  )[0];
  const oldBase = baseDifficulty(current);
  const newBase = baseDifficulty(proposed);
  const adjustmentChange =
    upperAdjustment(proposed, newBase) - upperAdjustment(current, oldBase);
  let reason =
    Math.abs(delta(largest)) < 0.001
      ? "Similar effort"
      : changes[largest][delta(largest) > 0 ? 1 : 0];
  if (
    scale !== "modern" &&
    before !== after &&
    Math.abs(adjustmentChange) > Math.abs(newBase - oldBase)
  )
    reason =
      adjustmentChange > 0
        ? "More demanding pace and rhythm"
        : "Less demanding pace and rhythm";
  return (
    "Current " +
    before.toFixed(1) +
    " → New " +
    after.toFixed(1) +
    " · " +
    reason
  );
}

export function estimateDifficulty(
  chart: Chart,
  grid: Timing,
  stops: { beat: number; seconds: number }[] = [],
) {
  const {
    stats: s,
    moments,
    rows,
    longestBusy,
    longestGap,
    longestGapStart,
  } = measureEffort(chart, grid, stops);
  const modern = chart.scale === "modern";
  const estimate = decimal(s, chart.scale);
  const alternate = decimal(s, modern ? "classic" : "modern");
  const baseEstimate =
    estimate === undefined || modern
      ? undefined
      : Number(baseDifficulty(s).toFixed(1));
  // Only the explanation uses the requested meter.
  const typical = modern
    ? modernReference(chart.meter)
    : references[chart.meter - 1];
  const actual = factors(s, chart.scale),
    reference = factors(typical, chart.scale);
  const percent = (n: number) => (n * 100).toFixed(1) + "%";
  const reasons: {
    key: keyof typeof actual;
    detail: string;
    time?: number;
    difference: number;
  }[] = [];
  function add(key: keyof typeof actual, detail: string, time?: number) {
    reasons.push({
      key,
      detail,
      time,
      difference: actual[key] - reference[key],
    });
  }
  add(
    "pace",
    s.rowsPerSecond.toFixed(2) +
      " landings/s vs " +
      typical.rowsPerSecond.toFixed(2) +
      " typical",
  );
  add(
    "peak",
    s.peakTwoSeconds +
      " landings in 2 s vs " +
      typical.peakTwoSeconds +
      " typical",
    moments.peak,
  );
  if (modern) {
    add(
      "phrase",
      s.peakSixteenSeconds +
        " landings in the busiest 16 s vs " +
        typical.peakSixteenSeconds +
        " typical",
      moments.phrase,
    );
    add(
      "rhythm",
      percent(s.beatSpread) +
        " outside the most common beat position vs " +
        percent(typical.beatSpread),
    );
  }
  add(
    "sustained",
    percent(s.fastRowShare) +
      " of landings in runs of 8+ vs " +
      percent(typical.fastRowShare),
    s.fastRowShare ? moments.run : undefined,
  );
  add(
    "run",
    "Longest fast run " +
      s.runSeconds.toFixed(1) +
      " s vs " +
      typical.runSeconds.toFixed(1) +
      " s",
    s.runSeconds ? moments.run : undefined,
  );
  const moreRest = s.recovery > typical.recovery;
  add(
    "recovery",
    percent(s.recovery) +
      " recovery vs " +
      percent(typical.recovery) +
      (moreRest
        ? " · " + longestGap.toFixed(1) + " s free"
        : " · " + longestBusy.toFixed(1) + " s without a break over 0.5 s"),
    moreRest ? longestGapStart : moments.busy,
  );
  add(
    "jumps",
    s.jumpsPerMinute.toFixed(1) +
      " jumps/min vs " +
      typical.jumpsPerMinute.toFixed(1) +
      (s.jumpPeak ? " · peak of " + s.jumpPeak + " in 4 s" : ""),
    s.jumpPeak ? moments.jumps : undefined,
  );
  add(
    "holds",
    s.heldStepsPerMinute
      ? s.heldStepsPerMinute.toFixed(1) + " landings/min during freezes"
      : percent(s.holdOccupancy) + " of foot time held",
    s.heldStepsPerMinute
      ? moments.heldStep
      : s.holdOccupancy
        ? moments.hold
        : undefined,
  );
  add(
    "returns",
    s.quickRepeatsPerMinute.toFixed(1) +
      " rapid panel returns/min vs " +
      typical.quickRepeatsPerMinute.toFixed(1),
    s.quickRepeatsPerMinute ? moments.repeat : undefined,
  );
  add(
    "duration",
    s.activeSeconds.toFixed(0) +
      " s of steps vs " +
      typical.activeSeconds.toFixed(0) +
      " s typical",
  );
  reasons.sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference));
  return {
    estimate,
    baseEstimate,
    peakWindowStart: moments.phrase,
    stats: s,
    reasons,
    alternate,
    referenceCount: modern
      ? (modernProfiles[chart.meter - 1]?.count ?? 0)
      : typical.count,
    topCount: references[9].count,
    rows,
  };
}
