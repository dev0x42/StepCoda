import { staminaReport } from "../app/src/stamina.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateCharts, validateFootwork } from "../app/src/generate.ts";
import { timeAtBeat } from "../app/src/song.ts";
import { readZip } from "../app/src/readZip.ts";
import { handRows, rowsOf } from "../app/src/patterns.ts";
import { holdDetails } from "../app/src/holds.ts";
import { packSong, serializeSSC } from "../app/src/export.ts";
import { effort, measureEffort } from "../app/src/effort.ts";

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
test("all ten paths alternate outside freezes and clear both feet at jumps", () => {
  for (const { notes } of rhythm([101.8, 160, 90])) {
    const rows = Map.groupBy(notes, (n) => n.beat);
    let last,
      heldThrough = -1;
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
          // The free foot may repeat under a freeze or at its exit.
          if (last.length === 1 && last[0].beat > heldThrough)
            assert.notEqual(row[0].foot, last[0].foot);
        }
      }
      for (const n of row) heldThrough = Math.max(heldThrough, n.endBeat ?? -1);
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

test("free-foot accents stay inside their freeze and preserve the phrase break", () => {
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
        if (tap.endBeat !== undefined) assert(tap.endBeat < head.endBeat);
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
      const chart = { meter, notes };
      const loaded = readZip(packSong([chart], new Uint8Array([1])));
      assert.equal(serializeSSC(loaded.charts), serializeSSC([chart]));
      assert.deepEqual(handRows(loaded.charts[0].notes), []);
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

test("Auto connects the strongest phrases before a break at 8–10 and honors shorter user limits", () => {
  for (const bpm of [120, 150]) {
    const grid = { beatZero: 2, tempos: [{ beat: 0, bpm }] };
    const attacks = Array.from({ length: 1024 }, (_, i) => ({
      time: timeAtBeat(grid, i / 4),
      weight: (i >= 256 && i < 352 ? 1.8 : 1) * (i % 4 === 0 ? 1 : 0.45),
    }));
    const render = (prefs) =>
      generateCharts(
        grid,
        attacks,
        timeAtBeat(grid, 256),
        [8, 9, 10],
        0,
        prefs,
      );
    for (const chart of render({})) {
      const { moments, stats } = measureEffort(chart, grid);
      const start = chart.meter === 8 ? 72 : 64;
      assert.equal(moments.run, timeAtBeat(grid, start));
      assert.ok(
        Math.abs(moments.run + stats.runSeconds - timeAtBeat(grid, 87)) < 1e-6,
      );
      assert.ok(!chart.notes.some((n) => n.beat > 87 && n.beat < 88));
      assert.deepEqual(handRows(chart.notes), []);
    }
    for (const chart of render({ maxRun: 3.5, Jumps: 0, Holds: 0 })) {
      assert.ok(chart.stats.runSeconds <= 3.500001);
      assert.equal(chart.counts.Jumps, 0);
      assert.equal(chart.counts.Holds, 0);
    }
  }
});

test("Auto mixes resting, active, nested and jump freezes on the same pad", () => {
  const grid = { beatZero: 2, tempos: [{ beat: 0, bpm: 102 }] };
  const charts = rhythm(Array(6).fill(102), [7, 8, 9, 10]);
  const seen = new Set();
  for (const chart of charts) {
    const rows = rowsOf(chart.notes, grid);
    const details = holdDetails(rows);
    assert(details.multiple.length > 0);
    if (chart.meter === 7) assert.equal(details.nested.length, 0);
    const counts = { holds: 0, jumps: 0 };
    for (const r of rows) {
      if (r.steps.length === 2) counts.jumps++;
      for (const head of r.steps) {
        if (!head.endBeat) continue;
        counts.holds++;
        const inside = chart.notes.filter(
          (n) => n.beat > head.beat && n.beat < head.endBeat,
        );
        if (r.steps.length === 2)
          seen.add(r.steps.every((n) => n.endBeat) ? "double" : "split");
        else seen.add(inside.length);
        const short = inside.filter((n) => n.endBeat);
        if (short.length === 2) seen.add("two shorter holds");
        for (const n of short) {
          const next = inside.find((other) => other.beat > n.beat);
          assert(n.endBeat < head.endBeat);
          assert(
            timeAtBeat(grid, n.endBeat) - timeAtBeat(grid, n.beat) >= 0.18,
          );
          assert(
            timeAtBeat(grid, next?.beat ?? head.endBeat) -
              timeAtBeat(grid, n.endBeat) >=
              0.13 - 1e-8,
          );
        }
      }
    }
    assert.equal(chart.counts.Holds, counts.holds);
    assert.equal(chart.counts.Jumps, counts.jumps);
    assert.deepEqual(handRows(chart.notes), []);
    validateFootwork(chart.notes);
  }
  for (const example of [0, 1, 2, 3, "split", "double", "two shorter holds"])
    assert(seen.has(example), String(example));
});

test("freeze variations respect exclusions, activity and stamina through tempo changes", () => {
  const grid = {
    beatZero: 2,
    tempos: [
      { beat: 0, bpm: 102 },
      { beat: 112, bpm: 120 },
      { beat: 180, bpm: 102 },
    ],
  };
  const attacks = Array.from({ length: 1024 }, (_, i) => ({
    time: timeAtBeat(grid, i / 4),
    weight: i % 4 === 0 ? 1 : 0.5,
  }));
  const render = (prefs) =>
    generateCharts(
      grid,
      attacks,
      timeAtBeat(grid, 256),
      [7, 8, 9, 10],
      0,
      prefs,
    );
  const options = { Holds: 10, freeFoot: 10 };
  const resting = render({ ...options, freeFoot: 0 });
  const noJumps = render({ ...options, Jumps: 0 });
  const noHolds = render({ ...options, Holds: 0 });
  const active = render(options);
  for (const [i, chart] of active.entries()) {
    const details = holdDetails(rowsOf(chart.notes, grid));
    assert(details.multiple.length);
    assert.equal(holdDetails(rowsOf(resting[i].notes, grid)).active, 0);
    assert.equal(noJumps[i].counts.Jumps, 0);
    assert.equal(noHolds[i].counts.Holds, 0);
    assert.deepEqual(
      rowsOf(chart.notes, grid).map((r) => r.beat),
      rowsOf(noHolds[i].notes, grid).map((r) => r.beat),
    );
  }
  for (let seed = 0; seed < 6; seed++) {
    const styled = { ...options, minRecovery: 1 };
    const charts = generateCharts(
      grid,
      attacks,
      timeAtBeat(grid, 256),
      [7, 8, 9, 10],
      seed,
      styled,
    );
    for (const c of charts) {
      assert.deepEqual(handRows(c.notes), []);
      assert.equal(
        staminaReport(rowsOf(c.notes, grid), grid, styled).violations.length,
        0,
      );
    }
  }
});

test("jumps follow the louder hit when it moves to another beat", () => {
  const grid = { beatZero: 2, tempos: [{ beat: 0, bpm: 120 }] };
  for (const target of [1, 2, 3]) {
    const attacks = Array.from({ length: 128 }, (_, beat) => ({
      time: timeAtBeat(grid, beat),
      weight: beat % 4 === target ? 1 : 0.2,
    }));
    for (const scale of ["classic", "modern"]) {
      const [chart] = generateCharts(grid, attacks, 66, [9], 0, { Holds: 0 }, [], scale);
      const jumps = rowsOf(chart.notes, grid).filter(r => r.steps.length === 2);
      assert(jumps.length >= 5, scale + " " + target);
      assert(jumps.every(r => r.beat % 4 === target));
    }
  }
});

test("freezes follow sustained accents across variations and respect the next hit", () => {
  const grid = { beatZero: 2, tempos: [{ beat: 0, bpm: 120 }] };
  for (const target of [0, 2]) {
    const attacks = Array.from({ length: 160 }, (_, beat) => ({
      time: timeAtBeat(grid, beat),
      weight: 1,
      sustain: beat % 4 === target ? 0.8 : 0,
    }));
    for (const seed of [0, 1, 2]) {
      for (const Holds of [undefined, 8]) {
        const [chart] = generateCharts(grid, attacks, 82, [6], seed, {
          Jumps: 0, freeFoot: 0, ...(Holds ? { Holds } : {}),
        });
        const freezes = chart.notes.filter(n => n.endBeat !== undefined);
        assert(freezes.length >= 4);
        for (const n of freezes) {
          assert.equal(n.beat % 4, target);
          assert(n.endBeat < n.beat + 1);
        }
      }
    }
  }
});
