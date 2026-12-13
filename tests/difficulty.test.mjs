import test from "node:test";
import assert from "node:assert/strict";
import { estimateDifficulty } from "../app/src/difficulty.ts";
import { comparePair } from "../scripts/rate.mjs";
import { serializeSSC } from "../app/src/export.ts";

const grid = { beatZero: 1, tempos: [{ beat: 0, bpm: 120 }] };
const steps = (n = 320) =>
  Array.from({ length: n }, (_, i) => ({ beat: i / 2, lane: i % 2 }));
const rate = (notes, meter = 7, timing = grid) =>
  estimateDifficulty({ notes, meter }, timing);

test("estimate uses actual event timing and leaves target, slot, notes and metadata alone", () => {
  const notes = steps();
  const chart = { meter: 7, notes, seed: 1, prefs: { Streams: 0 } };
  const list = [chart, { meter: 8, notes }];
  const ssc = serializeSSC(list);
  const result = estimateDifficulty(chart, grid);
  assert.deepEqual(
    estimateDifficulty({ ...chart, seed: 10, prefs: { Streams: 10 } }, grid),
    result,
  );
  assert.equal(result.estimate, rate(notes, 10).estimate);
  assert.equal(serializeSSC(list), ssc);
  assert.match(ssc, /#METER:7;/);
  assert.equal(rate(notes, 10).referenceCount, 6);
  assert.equal(rate([{ beat: 1, lane: 2 }]).estimate, undefined);
  assert.equal(
    rate([
      { beat: 1, lane: 2 },
      { beat: 1, lane: 3 },
    ]).estimate,
    undefined,
  );
  assert.ok(rate(steps(960)).estimate > result.estimate);
  const faster = {
    beatZero: 1,
    tempos: [...grid.tempos, { beat: 48, bpm: 160 }],
  };
  const accelerated = rate(notes, 7, faster);
  assert.ok(accelerated.estimate > result.estimate);
  assert.ok(accelerated.reasons.find((r) => r.key === "peak").time > 23);
  const stopped = estimateDifficulty(chart, grid, [{ beat: 10, seconds: 2 }]);
  assert.equal(stopped.stats.activeSeconds, result.stats.activeSeconds + 2);
  assert.ok(stopped.stats.recovery > result.stats.recovery);
});

test("free-foot steps, jumps and repeated panels have timestamped coordination costs", () => {
  const relaxed = steps(240);
  const freezes = relaxed.map((n, i) =>
    i % 4 === 0 ? { ...n, endBeat: n.beat + 0.75 } : n,
  );
  const heavy = rate(freezes);
  assert.ok(heavy.estimate > rate(relaxed).estimate);
  assert.equal(heavy.reasons.find((r) => r.key === "holds").time, 1.25);
  const jumps = relaxed.flatMap((n, i) =>
    i % 8 === 0 ? [n, { ...n, lane: 3 }] : [n],
  );
  const j = rate(jumps);
  assert.ok(j.estimate > rate(relaxed).estimate);
  assert.equal(j.stats.jumpPeak, 2);
  assert.equal(j.reasons.find((r) => r.key === "jumps").time, 1);
  const repeated = rate(relaxed.map((n) => ({ ...n, lane: 0 })));
  assert.ok(repeated.estimate > rate(relaxed).estimate);
  assert.equal(repeated.reasons.find((r) => r.key === "returns").time, 1);
});

test("two 9s with the same landing rate can differ by workload and recovery", () => {
  const steady = steps(321);
  const breaks = steady.map((n, i) => ({
    ...n,
    beat: Math.floor(i / 16) * 8 + (i % 16) * 0.4375,
  }));
  const a = rate(steady, 9),
    b = rate(breaks, 9);
  assert.equal(a.stats.activeSeconds, b.stats.activeSeconds);
  assert.equal(a.stats.rowsPerSecond, b.stats.rowsPerSecond);
  assert.ok(b.stats.recovery > a.stats.recovery);
  assert.ok(b.estimate < a.estimate);
  const project = (notes) => ({
    source: { sha256: "same" },
    accepted: { grid, charts: [{ meter: 9, notes }] },
  });
  const pair = comparePair(9, project(steady), project(breaks), [9.5, 8.5]);
  assert.equal(pair.directionAgrees, true);
  assert.equal(pair.targetMAE, 0.5);
  assert.throws(
    () => comparePair(7, project(steady), project(breaks)),
    /accepted/,
  );
  assert.throws(
    () => comparePair(9, project(steady), { source: { sha256: "other" } }),
    /same recording/,
  );
});
