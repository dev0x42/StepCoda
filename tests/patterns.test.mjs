import test from "node:test";
import assert from "node:assert/strict";
import { scan, rowsOf, counts, patterns } from "../app/src/patterns.ts";

const grid = { beatZero: 0, tempos: [{ beat: 0, bpm: 120 }] };
function taps(lanes, gaps = []) {
  let beat = 7.5;
  return [...lanes].map((lane, i) => {
    if (i) beat += gaps[i - 1] ?? 0.5;
    return { beat, lane: Number(lane), foot: i % 2 };
  });
}
const jump = [...taps("0"), { beat: 7.5, lane: 3, foot: 1 }];
const hold = [
  { beat: 7.5, lane: 0, foot: 0, endBeat: 9 },
  { beat: 8, lane: 3, foot: 1 },
];
const examples = {
  Jumps: [jump, hold],
  Holds: [hold, jump],
  Streams: [taps("01030103"), taps("01030103", [0.5, 1])],
  Staircases: [taps("0123"), taps("0132")],
  Triples: [taps("012"), taps("0123")],
  Gallops: [taps("012", [0.25, 0.75]), taps("012", [0.25, 0.25])],
  Jacks: [taps("00"), taps("00", [1])],
  Drills: [taps("030303"), taps("030303", [0.25])],
  Crossovers: [taps("01310"), taps("01010")],
};
for (const pattern of patterns)
  test(pattern + " detector across beat 8", () => {
    const [yes, no] = examples[pattern];
    for (const offset of [0, 3]) {
      const score = (notes) =>
        counts(
          scan(
            rowsOf(
              notes.map((n) => ({
                ...n,
                beat: n.beat + offset,
                ...(n.endBeat ? { endBeat: n.endBeat + offset } : {}),
              })),
              grid,
            ),
          ),
        )[pattern];
      assert.equal(score(yes), 1);
      assert.equal(score(no), 0);
    }
  });
test("a regular drill can also be a stream, and a slowdown breaks both", () => {
  const notes = taps("03030303");
  const score = counts(scan(rowsOf(notes, grid)));
  assert.equal(score.Drills, 1);
  assert.equal(score.Streams, 1);
  const slow = counts(
    scan(
      rowsOf(notes, {
        ...grid,
        tempos: [...grid.tempos, { beat: 8, bpm: 70 }],
      }),
    ),
  );
  assert.equal(slow.Drills, 0);
  assert.equal(slow.Streams, 0);
});

import { generateBatch, validateFootwork } from "../app/src/generate.ts";
import { Variations } from "../app/src/variations.ts";
import { serializeSSC } from "../app/src/export.ts";
import { timeAtBeat } from "../app/src/song.ts";

function song(bpm, prefs, seed = 0, meters = [7, 8, 9, 10]) {
  const timing = { beatZero: 2, tempos: [{ beat: 0, bpm }] };
  const attacks = Array.from({ length: 768 }, (_, i) => ({
    time: timeAtBeat(timing, i / 4),
    weight: i % 4 === 0 ? 1 : 0.5,
  }));
  const result = generateBatch(
    timing,
    attacks,
    timeAtBeat(timing, 192),
    meters,
    seed,
    prefs,
  );
  for (const chart of result.charts) {
    validateFootwork(
      chart.notes,
      !!prefs.Crossovers && prefs.Crossovers !== "None",
    );
    const hits = scan(rowsOf(chart.notes, timing));
    assert.deepEqual(counts(hits), chart.counts);
    for (const h of hits) assert.notEqual(prefs[h.kind], "None");
  }
  return result;
}
test("each frequency changes eligible charts and None survives final validation", () => {
  for (const pattern of patterns) {
    const totals = { None: 0, Rare: 0, Sometimes: 0, Often: 0 };
    for (const setting of Object.keys(totals)) {
      for (const bpm of [100, 120, 138])
        for (const seed of [0, 1, 2]) {
          const result = song(bpm, { [pattern]: setting }, seed);
          assert.ok(result.charts.length >= 2, JSON.stringify(result.failed));
          if (setting !== "None") assert.deepEqual(result.failed, []);
          for (const c of result.charts) totals[setting] += c.counts[pattern];
        }
    }
    console.log(pattern, totals);
    assert.equal(totals.None, 0);
    assert.ok(
      totals.Often > totals.Sometimes && totals.Sometimes > totals.Rare,
      pattern,
    );
  }
});
test("overlapping exclusions hold across joins, including streams with drills requested", () => {
  for (const prefs of [
    { Streams: "None", Drills: "Often", Jumps: "None" },
    {
      Triples: "None",
      Jacks: "None",
      Gallops: "Often",
      Staircases: "None",
      Crossovers: "Often",
    },
    Object.fromEntries(patterns.map((p) => [p, "None"])),
  ])
    for (const bpm of [102, 138, 165]) {
      const result = song(bpm, prefs, 1);
      assert.ok(result.charts.length > 0);
      for (const failed of result.failed)
        assert.match(failed.reason, /Too few steps/);
    }
});
test("reroll, compare, discard, keep and undo affect only meter 9", () => {
  const make = (meter, seed) => song(102, { Jumps: "None" }, seed, [meter]);
  const initial = song(102, { Jumps: "None" });
  const state = new Variations(initial, make);
  const ssc = serializeSSC(state.charts);
  const a = state.tryNext(9);
  assert.equal(a.seed, 1);
  assert.equal(serializeSSC(state.charts), ssc);
  state.candidate = undefined;
  const b = state.tryNext(9);
  assert.equal(b.seed, 2);
  assert.notDeepEqual(a.notes, b.notes);
  state.keep();
  assert.notEqual(serializeSSC(state.charts), ssc);
  for (const i of [0, 1, 3]) assert.equal(state.charts[i], initial.charts[i]);
  state.undo(9);
  assert.equal(serializeSSC(state.charts), ssc);
  assert.equal(state.tryNext(8).seed, 1);
});
test("a failed meter can be retried without replacing three successful charts", () => {
  const initial = song(102, { Jumps: "None" });
  const other = initial.charts.slice(0, 3);
  const fail = {
    charts: [],
    failed: [{ meter: 10, seed: 0, reason: "No valid variation" }],
  };
  const state = new Variations({ ...fail, charts: other }, (meter, seed) =>
    seed === 1 ? fail : song(102, { Jumps: "None" }, seed, [meter]),
  );
  assert.throws(() => state.tryNext(10));
  assert.deepEqual(
    [...serializeSSC(state.charts).matchAll(/#METER:(\d+);/g)].map((m) =>
      Number(m[1]),
    ),
    [7, 8, 9],
  );
  state.tryNext(10);
  assert.deepEqual(state.failed, []);
  assert.equal(state.charts.length, 4);
  assert.deepEqual(state.charts.slice(0, 3), other);
});
