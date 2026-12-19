import { test } from "node:test";
import assert from "node:assert/strict";
import { unzipSync, zipSync } from "fflate";
import { fingerprint } from "../app/src/project.ts";
import {
  issue,
  linkAudio,
  packLayout,
  packZip,
  readPack,
  safeFolder,
  savePack,
} from "../app/src/pack.ts";
import { readZip } from "../app/src/readZip.ts";

async function song(id, title = "Echo", artist = "Band") {
  const file = new File([id + " local recording"], id + ".mp3");
  const sha256 = await fingerprint(await file.arrayBuffer());
  const grid = {
    beatZero: 0.5,
    tempos: [
      { beat: 0, bpm: 120 },
      { beat: 8, bpm: 150 },
    ],
  };
  const notes = [
    { lane: 0, beat: 4.125, endBeat: 5, foot: 0 },
    { lane: 3, beat: 4.125, foot: 1 },
    { lane: 1, beat: 4.125, foot: 2 },
  ];
  const accepted = {
    settings: { base: grid, pins: [] },
    grid,
    prefs: { Drills: "None" },
    meters: [9],
    seeds: { 9: 6 },
    charts: [{ meter: 9, seed: 3, version: "4.0", edited: true, notes }],
    failed: [],
  };
  return {
    id,
    file,
    project: {
      metadata: { title, artist },
      position: 1,
      selected: 9,
      source: { name: file.name, sha256, duration: 16 },
      detected: { timing: grid, review: [] },
      accepted,
    },
  };
}
test("old pack and project format tags still load without regenerating accepted notes", async () => {
  const entry = await song("legacy");
  const raw = JSON.parse(savePack({ name: "My pack", entries: [entry] }));
  raw.format = "DDR Song Creator pack";
  raw.entries[0].project.format = "DDR Song Creator";
  const restored = readPack(JSON.stringify(raw));
  assert.deepEqual(
    restored.entries[0].project.accepted,
    entry.project.accepted,
  );
  assert.equal(
    restored.entries[0].project.source.sha256,
    entry.project.source.sha256,
  );
});

test("pack projects preserve song-specific locks and reject locks on missing charts", async () => {
  const entries = await Promise.all([song("one"), song("two")]);
  const locks = { 9: [{ start: 4, end: 8 }] };
  entries[0].project.accepted.locks = locks;
  const data = savePack({ name: "Lock test", entries });
  const restored = readPack(data);
  assert.deepEqual(restored.entries[0].project.accepted.locks, locks);
  assert.equal(restored.entries[1].project.accepted.locks, undefined);
  const broken = JSON.parse(data);
  broken.entries[1].project.accepted.locks = { 8: locks[9] };
  assert.throws(() => readPack(JSON.stringify(broken)));
});

test("pack paths stay under one root and resolve name, case and artist collisions", async () => {
  const entries = await Promise.all([
    song("a", "Echo"),
    song("b", "echo"),
    song("c", "ECHO"),
    song("d", "../"),
    song("e", "CON"),
  ]);
  const pack = { name: "../ Dance / Party", entries };
  const { root, rows } = packLayout(pack);
  assert.equal(root, "Dance Party");
  assert.equal(safeFolder(".."), "");
  assert.deepEqual(
    rows.map((r) => r.folder),
    ["Echo", "echo - Band", "ECHO - Band (2)", "Local song", "_CON"],
  );
  const zip = await packZip(pack, new AbortController().signal, () => {});
  const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
  assert.equal(Object.keys(files).length, 10);
  for (const { entry, folder } of rows) {
    const prefix = root + "/" + folder + "/";
    const feedback = readZip(
      zipSync(
        Object.fromEntries(
          Object.entries(files).filter(([name]) => name.startsWith(prefix)),
        ),
      ),
    );
    assert.equal(
      await fingerprint(feedback.audio),
      entry.project.source.sha256,
    );
    assert.deepEqual(
      feedback.charts[0].notes.map((n) => n.beat),
      [4.125, 4.125, 4.125],
    );
    assert.equal(feedback.charts[0].notes[0].endBeat, 5);
  }
});
test("pack snapshots store independent projects, drafts and resumable jobs without audio", async () => {
  const a = await song("a"),
    b = await song("b");
  const { settings, grid, prefs, meters } = a.project.accepted;
  a.project.draft = { settings, grid, prefs, meters };
  const pending = {
    id: "c",
    job: { name: "copy.mp3", sha256: b.project.source.sha256, meters, prefs },
    file: b.file,
  };
  const pack = {
    name: "Friday Night",
    selected: "a",
    entries: [b, a, pending],
  };
  const text = savePack(pack);
  assert.ok(!text.includes('"file":'));
  const restored = readPack(text);
  assert.equal(savePack(restored), text);
  assert.equal(restored.selected, "a");
  assert.ok(restored.entries.every((e) => issue(e) === "Needs MP3"));
  assert.equal(linkAudio(restored.entries, b.file, "wrong"), 0);
  assert.equal(
    linkAudio(
      restored.entries,
      new File([b.file], "other.mp3"),
      b.project.source.sha256,
    ),
    2,
  );
  assert.equal(linkAudio(restored.entries, a.file, a.project.source.sha256), 1);
  assert.deepEqual(restored.entries.map(issue), [
    "",
    "Finish draft",
    "Needs generation",
  ]);
  assert.equal(packLayout(restored).ready, false);
});
test("corrupt projects, duplicate IDs, invalid selections and pending settings fail validation", async () => {
  const a = await song("a");
  const raw = JSON.parse(
    savePack({
      name: "Test",
      entries: [
        a,
        {
          id: "b",
          job: {
            name: "song.mp3",
            sha256: a.project.source.sha256,
            meters: [9],
            prefs: {},
          },
        },
      ],
    }),
  );
  for (const modify of [
    (p) => (p.version = 3),
    (p) => (p.selected = "bad"),
    (p) => (p.entries[1].id = "a"),
    (p) => (p.entries[0].project.accepted.charts[0].notes[0].lane = 9),
    (p) => (p.entries[1].job.meters = []),
    (p) => (p.entries[1].job.prefs.Holds = "impossible"),
  ]) {
    const p = structuredClone(raw);
    modify(p);
    assert.throws(() => readPack(JSON.stringify(p)), /valid/);
  }
});
test("pack export never drops incomplete songs or accepts swapped audio, and cancels without mutating the pack", async () => {
  const a = await song("a"),
    b = await song("b");
  const pack = { name: "Test", entries: [a, b] };
  const run = () => packZip(pack, new AbortController().signal, () => {});
  const missing = { meter: 10, reason: "retry", seed: 0 };
  a.project.accepted.failed.push(missing);
  assert.match(issue(a), /10/);
  await assert.rejects(run, /finish/);
  a.project.accepted.failed = [];
  b.file = a.file;
  await assert.rejects(run, /Reconnect/);
  const controller = new AbortController();
  const before = savePack(pack);
  await assert.rejects(
    packZip(pack, controller.signal, () => controller.abort()),
    { name: "AbortError" },
  );
  assert.equal(savePack(pack), before);
  assert.equal(packLayout({ name: "Test", entries: [] }).ready, false);
  assert.equal(packLayout({ name: " ", entries: [a] }).ready, false);
});

test("visuals belong to one song and require relinking after a pack save", async () => {
  const entry = await song("a");
  const file = new File(["image"], "cover.PNG");
  entry.project.visuals = {
    banner: {
      name: file.name,
      sha256: await fingerprint(await file.arrayBuffer()),
      file,
    },
  };
  const pack = { name: "Set", entries: [entry, await song("b", "Other")] };
  const saved = savePack(pack);
  assert.equal(
    JSON.parse(saved).entries[0].project.visuals.banner.file,
    undefined,
  );
  const restored = readPack(saved).entries[0];
  restored.file = entry.file;
  assert.equal(issue(restored), "Reconnect visuals");
  assert.throws(() => readPack(saved.replace("cover.PNG", "../cover.PNG")));
  const bytes = new Uint8Array(
    await (
      await packZip(pack, new AbortController().signal, () => {})
    ).arrayBuffer(),
  );
  const files = unzipSync(bytes);
  assert.equal(Object.keys(files).length, 5);
  assert.equal(
    await readZip(bytes, "Set/Echo/music.ssc").visuals.banner.file.text(),
    "image",
  );
  assert.equal(readZip(bytes, "Set/Other/music.ssc").visuals.banner, undefined);
});
