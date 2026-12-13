import { test } from "node:test";
import assert from "node:assert/strict";
import { generateCharts, validateFootwork } from "../app/src/generate.ts";
import { timeAtBeat } from "../app/src/song.ts";
import { serializeSSC } from "../app/src/export.ts";
import { effort } from "../app/src/effort.ts";

const all = Array.from({ length: 10 }, (_, i) => i + 1);
function rhythm(bpms, meters = all) {
  const grid = {
    beatZero: 2,
    tempos: bpms.map((bpm, index) => ({ beat: index * 64, bpm })),
  };
  const attacks = Array.from({ length: bpms.length * 256 }, (_, i) => ({
    time: timeAtBeat(grid, i / 4),
    weight: i % 4 === 0 ? 1 : 0.45,
  }));
  return generateCharts(
    grid,
    attacks,
    timeAtBeat(grid, bpms.length * 64),
    meters,
  );
}
test("each selected meter keeps the same steps when generated alone or in a different order", () => {
  const bpms = [102, 138, 100];
  const charts = rhythm(bpms);
  assert.deepEqual(
    charts.map((c) => c.meter),
    all,
  );
  assert.deepEqual(rhythm(bpms, [10, 7, 8, 9, 8]), charts.slice(6));
  for (const chart of charts)
    assert.deepEqual(rhythm(bpms, [chart.meter])[0], chart);
  for (const invalid of [[], [0], [7, 11], [2.5]])
    assert.throws(() => rhythm(bpms, invalid), /meter/);
});
test("the hard set shares downbeats and preserves breaks as step density rises", () => {
  for (const bpm of [102, 120, 138, 160]) {
    const charts = rhythm([bpm, bpm], [7, 8, 9, 10]);
    for (const [i, chart] of charts.entries()) {
      const beats = new Set(chart.notes.map((n) => n.beat));
      assert.ok(chart.stats.jumpsPerMinute > 0);
      if (i)
        assert.ok(
          chart.stats.rowsPerSecond > charts[i - 1].stats.rowsPerSecond,
          "meter " + chart.meter + " at " + bpm,
        );
      for (let b = 0; b < 128; b += 8)
        assert.ok(beats.has(b), "missing hook at " + b);
      for (const beat of beats) assert.ok(beat % 32 <= 30);
    }
  }
});
test("all ten intended paths alternate across phrases and clear both feet at jumps", () => {
  for (const { notes } of rhythm([101.8, 160, 90])) {
    const rows = Map.groupBy(notes, (n) => n.beat);
    let last;
    for (const row of rows.values()) {
      assert.ok(row.length <= 2);
      if (row.length === 2) {
        assert.notEqual(row[0].lane, row[1].lane);
        assert.notEqual(row[0].foot, row[1].foot);
      }
      if (last) {
        for (const n of last) {
          if (n.endBeat !== undefined && n.endBeat >= row[0].beat) {
            assert.equal(row.length, 1);
            assert.notEqual(row[0].foot, n.foot);
            assert.notEqual(row[0].lane, n.lane);
          }
        }
        if (row.length === 1) {
          assert.ok(last.every((n) => n.lane !== row[0].lane));
          if (last.length === 1) assert.notEqual(row[0].foot, last[0].foot);
        }
      }
      last = row;
    }
  }
});
test("validation rejects occupied feet, occupied lanes and invalid holds", () => {
  const hold = { beat: 7, foot: 0, lane: 1, endBeat: 9 };
  validateFootwork([hold, { beat: 8, foot: 1, lane: 3 }]);
  for (const extra of [
    { beat: 8, foot: 0, lane: 0 },
    { beat: 8, foot: 1, lane: 1 },
    { beat: 9, foot: 0, lane: 2 },
    { beat: 10, foot: 1, lane: 3, endBeat: 10 },
    { beat: 10, foot: 1, lane: 0 },
  ])
    assert.throws(
      () => validateFootwork([hold, extra]),
      /Invalid foot placement/,
    );
});
test("effort counts jumps once for pacing and excludes held time from recovery", () => {
  const grid = {
    beatZero: 0,
    tempos: [
      { beat: 0, bpm: 120 },
      { beat: 2, bpm: 60 },
    ],
  };
  const stats = effort(
    {
      meter: 3,
      notes: [
        { beat: 0, lane: 0, endBeat: 2 },
        { beat: 0, lane: 3 },
        { beat: 3, lane: 2 },
      ],
    },
    grid,
    [{ beat: 2, seconds: 1 }],
  );
  assert.equal(stats.rowsPerSecond, 2 / 3);
  assert.equal(stats.peakTwoSeconds, 1);
  assert.equal(stats.jumpsPerMinute, 20);
  assert.equal(stats.holdOccupancy, 1 / 6);
  assert.equal(stats.recovery, 0.5);
});

test("a held foot can support a free-foot tap before release without losing recovery", () => {
  for (const { meter, notes } of rhythm([102, 138, 100, 120])) {
    const holds = notes.filter((n) => n.endBeat !== undefined);
    let active = 0;
    for (const head of holds) {
      const inside = notes.filter(
        (n) => head.beat < n.beat && n.beat < head.endBeat,
      );
      if (!inside.length) continue;
      active++;
      for (const tap of inside) {
        assert.notEqual(tap.foot, head.foot);
        assert.notEqual(tap.lane, head.lane);
        assert.equal(tap.endBeat, undefined);
      }
      const after = notes.find((n) => n.beat >= head.endBeat);
      if (after) assert.ok(after.beat - head.endBeat >= 1);
    }
    if (meter < 6) assert.equal(active, 0);
    else {
      assert.ok(
        active > 0 && active < holds.length,
        "mix holds at meter " + meter,
      );
      const ssc = serializeSSC([{ meter, notes }]);
      const rows = ssc.split("#NOTES:")[1].trim().replace(";", "").split(/\s+/);
      const held = new Set();
      let exported = 0;
      for (const row of rows) {
        if (row === ",") continue;
        for (const [i, cell] of [...row].entries()) {
          if (cell === "3") assert.ok(held.delete(i));
          if (cell === "2") held.add(i);
          if (cell === "1" && held.size) {
            assert.ok(!held.has(i));
            exported++;
          }
        }
      }
      assert.equal(held.size, 0);
      assert.equal(exported, active);
    }
  }
});

test("sustained effort includes jumps and respects short breaks even when grids change", () => {
  const grid = { beatZero: 0, tempos: [{ beat: 0, bpm: 120 }] };
  const notes = Array.from({ length: 8 }, (_, i) => ({
    beat: i / 2,
    lane: i % 2,
  }));
  notes.push(
    { beat: 3.5, lane: 3 },
    { beat: 5, lane: 1 },
    { beat: 6, lane: 2 },
  );
  const result = effort({ meter: 7, notes }, grid);
  assert.equal(result.fastRowShare, 0.8);
  assert.equal(result.runSeconds, 1.75);
});
test("full-length recommended charts leave recovery gaps at slow and fast tempos", () => {
  for (const bpm of [102, 190]) {
    const set = rhythm(Array(8).fill(bpm), [7, 8, 9, 10]);
    const nine = set[2].stats;
    assert.ok(nine.fastRowShare < 0.9, "unbroken 9 at " + bpm);
    assert.ok(nine.runSeconds < 13, "overlong 9 at " + bpm);
    assert.ok(set[0].stats.fastRowShare < nine.fastRowShare);
    assert.ok(nine.rowsPerSecond < set[3].stats.rowsPerSecond);
  }
});
