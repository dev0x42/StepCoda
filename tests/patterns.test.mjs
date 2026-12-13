import { effort } from "../app/src/effort.ts";
import { limitStamina, staminaReport } from "../app/src/stamina.ts";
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

test("increasing each numeric slider increases aggregate use, with no leaks at zero", () => {
  for (const pattern of [...patterns, "freeFoot"]) {
    const totals = [];
    for (let value = 0; value <= 10; value++) {
      let count = 0;
      for (const bpm of [100, 120, 138, 180]) {
        for (const seed of [0, 1, 2]) {
          const prefs =
            pattern === "freeFoot"
              ? { Holds: 10, freeFoot: value }
              : { [pattern]: value };
          const { charts, failed } = song(bpm, prefs, seed);
          for (const f of failed) {
            assert.equal(pattern, "Streams");
            assert.equal(value, 0);
            assert.match(f.reason, /Too few steps/);
          }
          for (const chart of charts) {
            count +=
              pattern === "freeFoot"
                ? chart.notes.filter(
                    (s, i) =>
                      s.endBeat !== undefined &&
                      chart.notes[i + 1]?.beat < s.endBeat,
                  ).length
                : chart.counts[pattern];
          }
        }
      }
      totals.push(count);
    }
    assert.equal(totals[0], 0);
    for (let i = 1; i <= 10; i++)
      assert.ok(totals[i] > totals[i - 1], pattern + " " + totals);
  }
});

test("explicit Auto, inherited settings and exclusions resolve independently by meter", () => {
  const shared = {
    Jumps: 0,
    Holds: 10,
    overrides: {
      8: { Holds: 0 },
      9: { Jumps: "Recommended", Holds: "Recommended" },
    },
  };
  const batch = song(120, shared);
  assert.deepEqual(batch.failed, []);
  const [seven, eight, nine, ten] = batch.charts;
  assert.equal(eight.counts.Holds, 0);
  assert.equal(eight.counts.Jumps, 0);
  for (const c of [seven, ten]) {
    assert.equal(c.counts.Jumps, 0);
    assert(c.counts.Holds > 0);
  }
  assert.deepEqual(nine, song(120, {}, 0, [9]).charts[0]);
  assert.deepEqual(ten, song(120, { Holds: 10, Jumps: 0 }, 0, [10]).charts[0]);
  const restricted = song(120, {
    Streams: 0,
    Drills: 10,
    Crossovers: 0,
    Holds: 10,
    freeFoot: 0,
  });
  assert(restricted.charts.length > 0);
  for (const c of restricted.charts) {
    assert.equal(c.counts.Streams, 0);
    assert.equal(c.counts.Crossovers, 0);
    for (const [i, n] of c.notes.entries())
      if (n.endBeat !== undefined) assert(!(c.notes[i + 1]?.beat < n.endBeat));
  }
});

test("exact 350 ms gaps count as fast through the end of a song", () => {
  const timing = { beatZero: 180, tempos: [{ beat: 0, bpm: 60 / 0.7 }] };
  const notes = taps("01030103");
  const rows = rowsOf(notes, timing);
  const style = { maxRun: 2 };
  const before = staminaReport(rows, timing, style);
  assert.equal(counts(scan(rows)).Streams, 1);
  assert.equal(before.longest.count, 8);
  assert.equal(effort({ notes }, timing).fastRowShare, 1);
  assert.equal(before.violations.length, 1);
  limitStamina(rows, timing, style);
  assert.equal(staminaReport(rows, timing, style).violations.length, 0);
});

test("stamina includes jump rows, applies real seconds through tempo changes and waits for release", () => {
  const grid = {
    beatZero: 1,
    tempos: [
      { beat: 0, bpm: 120 },
      { beat: 2, bpm: 150 },
    ],
  };
  const notes = Array.from({ length: 16 }, (_, i) => ({
    beat: i / 2,
    lane: i % 2,
    foot: i % 2,
  }));
  notes.splice(3, 0, { beat: 1, lane: 3, foot: 1 });
  notes[8].endBeat = 4.25;
  const rows = rowsOf(notes, grid);
  const style = { maxRun: 1.75, minRecovery: 1 };
  const before = staminaReport(rows, grid, style);
  assert.equal(before.violations.length, 1);
  limitStamina(rows, grid, style);
  const after = staminaReport(rows, grid, style);
  assert.deepEqual(after.violations, []);
  assert.equal(after.longest.count, 8);
  assert(Math.abs(after.longest.length - 1.6) < 1e-8);
  assert(after.shortest.gap >= 1);
  assert.equal(rows[8].beat, 7);
  assert(Math.abs(after.shortest.gap - 1.1) < 1e-8);
  const manual = rowsOf([...notes.slice(0, 9), notes[12]], grid);
  assert.equal(staminaReport(manual, grid, style).violations.length, 1);
});

test("stamina and patterns coexist or explain the conflict per meter", () => {
  const timing = {
    beatZero: 2,
    tempos: [
      { beat: 0, bpm: 106 },
      { beat: 64, bpm: 152 },
      { beat: 128, bpm: 105 },
    ],
  };
  const attacks = Array.from({ length: 768 }, (_, i) => ({
    time: timeAtBeat(timing, i / 4),
    weight: i % 4 === 0 ? 1 : 0.5,
  }));
  const prefs = {
    Holds: 8,
    freeFoot: 6,
    Streams: 9,
    maxRun: 3.5,
    minRecovery: 1,
  };
  const result = generateBatch(
    timing,
    attacks,
    timeAtBeat(timing, 192),
    [7, 8, 9],
    0,
    prefs,
  );
  assert.deepEqual(result.failed, []);
  let rests = 0;
  for (const chart of result.charts) {
    validateFootwork(chart.notes);
    const stats = staminaReport(rowsOf(chart.notes, timing), timing, prefs);
    assert.deepEqual(stats.violations, []);
    assert(chart.stats.runSeconds <= 3.5 + 1e-8);
    if (stats.shortest) {
      assert(stats.shortest.gap >= 1 - 1e-8);
      rests++;
    }
  }
  assert(rests > 0);
  const conflict = song(120, {
    overrides: { 10: { Streams: 10, maxRun: 0.5, minRecovery: 5 } },
  });
  assert.deepEqual(
    conflict.charts.map((c) => c.meter),
    [7, 8, 9],
  );
  assert.match(conflict.failed[0].reason, /run limit/);
});
