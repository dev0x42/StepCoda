import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { charts, song, timeAtBeat } from "../app/src/song.ts";
import { packSong, chartSlots } from "../app/src/export.ts";

// Independent score landmarks for the encoded 16-second MP3.
const landmarks = [
  [0, 0.5],
  [1, 1],
  [2, 1.5],
  [3, 2],
  [7, 4],
  [9, 5],
  [16, 8.5],
  [24, 11.7],
  [32, 14.9],
];
test("score landmarks match the known tempo change and ending", () => {
  for (const [beat, expected] of landmarks)
    assert.ok(Math.abs(timeAtBeat(song.timing, beat) - expected) < 1e-8);
});
test("all ten requested meters remain distinct in their selection slots", () => {
  const ten = Array.from({ length: 10 }, (_, i) => ({
    ...charts[0],
    meter: i + 1,
  }));
  const slots = chartSlots(ten);
  assert.equal(new Set(slots.filter((s) => s !== "Edit")).size, 5);
  assert.equal(slots.filter((s) => s === "Edit").length, 5);
  const contents = unzipSync(packSong(ten, new Uint8Array()));
  const ssc = strFromU8(
    contents["DDR Song Creator/Signal Relay/signal-relay.ssc"],
  );
  assert.deepEqual(
    [...ssc.matchAll(/#METER:(\d+);/g)].map((m) => Number(m[1])),
    ten.map((c) => c.meter),
  );
  assert.equal(
    new Set([...ssc.matchAll(/#DESCRIPTION:(.*?);/g)].map((m) => m[1])).size,
    10,
  );
});
test("actual package reparses to every intended SSC row, including cross-measure holds", () => {
  const mp3 = new Uint8Array(readFileSync("app/public/audio/signal-relay.mp3"));
  const files = unzipSync(packSong(charts, mp3));
  const dir = "DDR Song Creator/Signal Relay/";
  assert.deepEqual(Object.keys(files).sort(), [
    dir + "signal-relay.mp3",
    dir + "signal-relay.ssc",
  ]);
  assert.deepEqual(files[dir + "signal-relay.mp3"], mp3);
  const [header, ...blocks] = strFromU8(files[dir + "signal-relay.ssc"]).split(
    "#NOTEDATA:;",
  );
  assert.match(header, /#OFFSET:-0\.5;/);
  assert.match(header, /#BPMS:0=120,16=150;/);
  assert.match(header, /#MUSIC:signal-relay\.mp3;/);
  assert.equal(blocks.length, 4);
  for (const [i, block] of blocks.entries()) {
    assert.ok(block.includes("#METER:" + charts[i].meter + ";"));
    const events = [];
    for (const [m, measure] of block
      .match(/#NOTES:([^;]+);/)[1]
      .split(",")
      .entries()) {
      const rows = measure.trim().split(/\s+/);
      rows.forEach((row, r) =>
        [...row].forEach((v, lane) => {
          if (v !== "0") events.push([m * 4 + (r * 4) / rows.length, lane, v]);
        }),
      );
    }
    const expected = charts[i].notes.flatMap((n) =>
      n.endBeat === undefined
        ? [[n.beat, n.lane, "1"]]
        : [
            [n.beat, n.lane, "2"],
            [n.endBeat, n.lane, "3"],
          ],
    );
    const ordered = (items) => items.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    assert.deepEqual(ordered(events), ordered(expected));
    for (const cue of [
      [0, 0, "1"],
      [1, 1, "1"],
      [2, 2, "1"],
      [3, 3, "1"],
      [7, 0, "2"],
      [9, 0, "3"],
      [16, 0, "1"],
      [16, 3, "1"],
      [32, 0, "1"],
      [32, 3, "1"],
    ])
      assert.ok(events.some((e) => e.every((v, k) => v === cue[k])));
  }
});

test("the default set is visible on the regular ITG list even when supplied out of order", () => {
  const asCharts = (meters) => meters.map((meter) => ({ meter, notes: [] }));
  assert.deepEqual(chartSlots(asCharts([7, 8, 9, 10])), [
    "Easy",
    "Medium",
    "Hard",
    "Challenge",
  ]);
  assert.deepEqual(chartSlots(asCharts([10, 8, 7, 9])), [
    "Challenge",
    "Medium",
    "Easy",
    "Hard",
  ]);
  assert.deepEqual(chartSlots(asCharts([7])), ["Hard"]);
  const regular = ["Beginner", "Easy", "Medium", "Hard", "Challenge"];
  for (let mask = 1; mask < 1024; mask++) {
    const meters = Array.from({ length: 10 }, (_, i) => i + 1).filter(
      (m) => mask & (1 << (m - 1)),
    );
    const visible = chartSlots(asCharts(meters)).filter((s) => s !== "Edit");
    assert.equal(visible.length, Math.min(5, meters.length));
    assert.deepEqual(
      visible,
      regular.filter((s) => visible.includes(s)),
    );
  }
});
