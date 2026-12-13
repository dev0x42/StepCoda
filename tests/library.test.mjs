import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  rm,
  writeFile,
  symlink,
  realpath,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Writable } from "node:stream";
import { strToU8, zipSync } from "fflate";
import { library } from "../scripts/library.mjs";
import { charts, song } from "../app/src/song.ts";
import { serializeSSC } from "../app/src/export.ts";
import { readZip, zipSongs } from "../app/src/readZip.ts";

test("Songs scans nested library entries on demand and skips private files and links", async (t) => {
  const root = await mkdtemp(join(await realpath(tmpdir()), "ddr-library-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const folder = join(root, "Songs");
  const handle = library(folder);
  const read = async (
    suffix = "",
    headers = {},
    address = "127.0.0.1",
    method = "GET",
  ) => {
    const chunks = [];
    const response = new Writable({
      write(chunk, _, done) {
        chunks.push(chunk);
        done();
      },
    });
    response.setHeader = () => {};
    response.statusCode = 200;
    await handle(
      {
        url: "/__ddr_songs" + suffix,
        headers: {
          host: "localhost:1234",
          "sec-fetch-site": "same-origin",
          "x-ddr-library": "1",
          ...headers,
        },
        socket: { remoteAddress: address },
        method,
      },
      response,
      () => assert.fail(),
    );
    return {
      status: response.statusCode,
      data: Buffer.concat(chunks).toString(),
    };
  };
  const scan = async () => JSON.parse((await read()).data);
  assert.deepEqual(await scan(), []);
  const sub = join(folder, "Set #1");
  await mkdir(sub, { recursive: true });
  await writeFile(join(root, "elsewhere.mp3"), "outside");
  await symlink(root, join(folder, "link"));
  await symlink(join(root, "elsewhere.mp3"), join(folder, "linked.mp3"));
  await Promise.all(
    [
      ".hidden.mp3",
      "notes.json",
      "junk.txt",
      "a.MP3",
      "a.ssc",
      "a.ddr.json",
      "a.ddrpack.json",
      "b.zip",
    ].map((name) => writeFile(join(sub, name), name)),
  );
  const found = await scan();
  assert.deepEqual(
    found.map((f) => f.path).sort(),
    ["a.MP3", "a.ddr.json", "a.ddrpack.json", "a.ssc", "b.zip"].map(
      (n) => "Set #1/" + n,
    ),
  );
  const key = "/" + found.find((f) => f.path.endsWith(".MP3")).id;
  assert.equal((await read(key)).data, "a.MP3");
  for (const headers of [
    { "sec-fetch-site": "cross-site" },
    { host: "example.org" },
    { "x-ddr-library": undefined },
    { origin: "https://example.org" },
  ])
    assert.equal((await read(key, headers)).status, 403);
  assert.equal((await read("", {}, "192.0.2.1")).status, 403);
  assert.equal((await read(key, {}, "::1", "POST")).status, 403);
  assert.equal((await read("/../elsewhere.mp3")).status, 404);
  await rm(join(sub, "a.MP3"));
  await symlink(join(root, "elsewhere.mp3"), join(sub, "a.MP3"));
  assert.equal((await read(key)).status, 404);
  assert.equal((await scan()).length, 4);
});

test("pack preview pairs identical audio filenames with their own SSC", () => {
  const files = {};
  for (const [title, index] of [
    ["Song 10", 1],
    ["Song 2", 0],
  ]) {
    const prefix = "Collection/" + title + "/";
    files[prefix + "music.ssc"] = strToU8(
      serializeSSC([charts[index]], { ...song, title, audioFile: "music.mp3" }),
    );
    files[prefix + "music.mp3"] = new Uint8Array([index]);
  }
  const bytes = zipSync(files);
  const names = zipSongs(bytes);
  assert.equal(names.length, 2);
  assert.throws(() => readZip(bytes));
  for (const [index, name] of names.entries()) {
    const result = readZip(bytes, name);
    assert.equal(result.audio[0], index);
    assert.equal(result.charts[0].meter, charts[index].meter);
  }
  delete files["Collection/Song 2/music.mp3"];
  assert.throws(() => readZip(zipSync(files), names[0]));
});
