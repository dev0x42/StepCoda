import { test } from "node:test";
import assert from "node:assert/strict";
import { Judge } from "../app/src/judge.ts";
import { readZip } from "../app/src/readZip.ts";
import { packSong, serializeSSC } from "../app/src/export.ts";
import { charts, song } from "../app/src/song.ts";
import { zipSync, strToU8 } from "fflate";

test("opening a ZIP replays the exported steps, holds, tempo changes and MP3 bytes", () => {
  const audio = new Uint8Array([1, 2, 3]);
  const loaded = readZip(packSong(charts, audio));
  assert.equal(loaded.title, song.title);
  assert.deepEqual(loaded.timing, song.timing);
  assert.deepEqual(loaded.audio, audio);
  assert.equal(serializeSSC(loaded.charts), serializeSSC(charts));
});
test("unsupported tags, malformed timing and incomplete holds fail without a partial preview", () => {
  for (const s of [
    serializeSSC(charts).replace("#BPMS:", "#STOPS:1=2;\n#BPMS:"),
    serializeSSC(charts).replace("0=120", "0=0"),
    serializeSSC(charts).replace("\n3000", "\n0000"),
  ]) {
    assert.throws(() =>
      readZip(
        zipSync({
          "song.ssc": strToU8(s),
          "signal-relay.mp3": new Uint8Array([1]),
        }),
      ),
    );
  }
});
test("judges the nearest eligible head on a lane, ignores held repeats and expires missed notes", () => {
  const judge = new Judge(
    {
      meter: 7,
      notes: [
        { beat: 1, lane: 2 },
        { beat: 1.25, lane: 2 },
        { beat: 3, lane: 1 },
      ],
    },
    song.timing,
  );
  judge.press(2, 1.105);
  assert.equal(judge.message, "On time");
  judge.press(2, 1.12);
  assert.equal(judge.hit, 1);
  judge.advance(1.14);
  assert.equal(judge.missed, 1);
  judge.press(1, 2.08);
  assert.match(judge.message, /Late/);
});
test("both jump panels must land in the timing window", () => {
  const judge = new Judge(charts[0], song.timing, 2.45);
  judge.press(1, 2.46);
  judge.press(2, 2.52);
  assert.equal(judge.hit, 2);
  const one = new Judge(charts[0], song.timing, 2.45);
  one.press(1, 2.43);
  one.advance(2.65);
  assert.equal(one.hit, 1);
  assert.equal(one.missed, 1);
});
test("hold head, free-foot step and release are judged separately", () => {
  const judge = new Judge(charts[0], song.timing, 3.95);
  judge.press(0, 4);
  judge.press(2, 4.5);
  assert.equal(judge.hit, 1);
  judge.release(0, 4.96);
  assert.equal(judge.hit, 2);
  const dropped = new Judge(charts[0], song.timing, 3.95);
  dropped.press(0, 3.95);
  assert.match(dropped.message, /Early/);
  dropped.release(0, 4.3);
  assert.equal(dropped.missed, 1);
  assert.equal(dropped.hit, 0);
  const inside = new Judge(charts[0], song.timing, 4.2);
  inside.press(2, 4.5);
  inside.advance(4.94);
  assert.equal(inside.missed, 0);
});

test("four simultaneous panels including a hold survive ZIP and keyboard practice", () => {
  const chart = {
    meter: 10,
    notes: [0, 1, 2, 3].map((lane) => ({
      lane,
      beat: 1,
      ...(lane === 2 ? { endBeat: 2 } : {}),
    })),
  };
  const loaded = readZip(packSong([chart], new Uint8Array([1])));
  assert.deepEqual(loaded.charts, [chart]);
  const judge = new Judge(loaded.charts[0], loaded.timing);
  for (const lane of [0, 3, 2, 1]) judge.press(lane, 1);
  assert.equal(judge.hit, 3);
  judge.release(2, 1.5);
  assert.equal(judge.hit, 4);
  assert.equal(judge.missed, 0);
});
