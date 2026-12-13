import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { unzipSync, zipSync } from "fflate";
import { readPack, packLayout, source } from "../app/src/pack.ts";
import { readZip } from "../app/src/readZip.ts";
import { fingerprint } from "../app/src/project.ts";

export async function testPack(page) {
  const fixture = "app/public/audio/signal-relay.mp3";
  const track = process.env.DDR_TEST_TRACK?.endsWith(
    "Alive (Nightmare) - Kid Cudi.mp3",
  )
    ? process.env.DDR_TEST_TRACK
    : undefined;
  const el = (id) => page.locator("#" + id);
  const click = (id) => el(id).click();
  const rows = page.locator("#pack-list li");
  const action = (i, label) =>
    rows.nth(i).getByRole("button", { name: label }).click();
  const upload = async (id, files) => {
    await el(id).setInputFiles(files);
    await el("pack-cancel").waitFor({ state: "hidden" });
  };
  async function download(id, path) {
    const ready = page.waitForEvent("download");
    await click(id);
    const file = await ready;
    if (path) await file.saveAs(path);
    return {
      name: file.suggestedFilename(),
      buffer: await readFile(await file.path()),
      mimeType: "application/json",
    };
  }
  const project = async () =>
    readPack((await download("save-pack")).buffer.toString());
  const fake = {
    name: "broken.mp3",
    buffer: Buffer.from("broken"),
    mimeType: "audio/mpeg",
  };
  await page.reload();
  await page.evaluate(() => {
    window.packHeap = 0;
    window.packSampler = setInterval(() => {
      window.packHeap = Math.max(
        window.packHeap,
        performance.memory?.usedJSHeapSize ?? 0,
      );
    }, 10);
  });
  await el("quiet").check();
  assert.equal(await el("song-packs").innerText(), "Song Packs");
  await click("song-packs");
  assert.equal(await el("pack").locator("h1").innerText(), "Song Pack");
  await el("pack-name").click();
  const gap = await el("pack-name").evaluate((input) => {
    const style = getComputedStyle(input);
    const ring =
      parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
    return (
      input.getBoundingClientRect().top -
      ring -
      input.labels[0].getBoundingClientRect().bottom
    );
  });
  assert.ok(gap > 0, "Pack Name label clears the focus ring");
  await el("pack-name").fill("Queue check");
  // Act as processing starts, even for a recording that finishes almost immediately.
  const duringProcessing = (selector) =>
    page.evaluate((target) => {
      const jobs = document.querySelector("#pack-list");
      const observer = new MutationObserver(() => {
        if (!jobs.textContent.includes("Processing")) return;
        observer.disconnect();
        document.querySelector(target).click();
      });
      observer.observe(jobs, { childList: true, subtree: true });
    }, selector);
  await el("batch-options").locator("summary").click();
  await el("pack-follow").uncheck();
  await el("pack-pattern-scope").selectOption("8");
  await el("pack-pattern-Jumps").press("Home");
  await el("pack-pattern-list")
    .getByRole("button", { name: /Stamina/ })
    .click();
  await el("pack-pattern-maxRun").fill("4.25");
  await el("batch-options").locator("summary").click();
  await duringProcessing("#pack-cancel");
  await upload("pack-mp3s", fixture);
  assert.match(await el("pack-status").innerText(), /Cancelled/);
  assert.ok(await el("download-pack").isDisabled());
  const cancelled = await download("save-pack");
  const queuedPrefs = { overrides: { 8: { Jumps: 0, maxRun: 4.25 } } };
  assert.deepEqual(
    readPack(cancelled.buffer.toString()).entries[0].job.prefs,
    queuedPrefs,
  );
  await el("batch-options").locator("summary").click();
  await el("pack-pattern-list")
    .getByRole("button", { name: "Reset meter" })
    .click();
  await el("pack-pattern-scope").selectOption("0");
  await el("pack-pattern-list")
    .getByRole("button", { name: "Patterns", exact: true })
    .click();
  await el("pack-follow").check();
  await el("batch-options").locator("summary").click();
  await upload("pack-file", cancelled);
  await upload("pack-links", fixture);
  await duringProcessing("#pack-list .remove");
  await action(0, "Retry");
  await el("pack-cancel").waitFor({ state: "hidden" });
  assert.equal(await rows.count(), 0);
  await click("pack-undo");
  assert.match(await rows.first().innerText(), /Needs generation/);
  assert.equal(await rows.first().locator("button:focus").innerText(), "Retry");
  await action(0, "Retry");
  await el("pack-cancel").waitFor({ state: "hidden" });
  assert.match(await rows.first().innerText(), /Ready/);
  await action(0, "Edit");
  await click("back");
  await el("pattern-scope").selectOption("8");
  assert.equal(await el("pattern-Jumps").inputValue(), "0");
  assert.equal(await el("pattern-maxRun").inputValue(), "4.25");
  await click("song-packs");
  await page.locator("button[value=discard]").click();
  page.once("dialog", (d) => d.dismiss());
  await click("new-pack");
  assert.equal(await rows.count(), 1);
  page.once("dialog", (d) => d.accept());
  await click("new-pack");
  assert.equal(await rows.count(), 0);
  await el("pack-name").fill("Friday Night");
  await el("batch-options").locator("summary").click();
  await page.locator("#pack-meters input").last().uncheck();
  await el("pack-follow").uncheck();
  await el("pack-pattern-Jumps").fill("0");
  await el("batch-options").locator("summary").click();
  const first = track ?? fixture;
  const asFile = async (path, name) => ({
    name,
    mimeType: "audio/mpeg",
    buffer: await readFile(path),
  });
  if (!track) page.once("dialog", (d) => d.accept());
  await upload("pack-mp3s", [
    await asFile(
      first,
      track ? "Alive (Nightmare) - Kid Cudi.mp3" : "First - Artist.mp3",
    ),
    fake,
    await asFile(fixture, "Signal Relay - DDR Song Creator.mp3"),
  ]);
  assert.equal(await rows.count(), 3);
  assert.match(await rows.nth(1).innerText(), /recognize/);
  assert.match(await rows.last().innerText(), /Ready/);
  assert.ok(await el("download-pack").isDisabled());
  await action(1, "Retry");
  await el("pack-cancel").waitFor({ state: "hidden" });
  assert.match(await rows.nth(1).innerText(), /recognize/);
  await action(1, /Remove/);
  await click("pack-undo");
  assert.equal(await rows.count(), 3);
  await action(1, /Remove/);
  const initial = await project();
  assert.deepEqual(initial.entries[1].project.accepted.meters, [7, 8, 9]);
  assert.equal(initial.entries[1].project.accepted.prefs.Jumps, 0);
  if (track) {
    assert.match(await rows.first().innerText(), /Check timing/);
    await action(0, "Review");
    await click("generate");
    await click("add-to-pack");
    await el("pack").waitFor();
  }
  assert.ok(await el("download-pack").isEnabled());
  await action(1, /Move up/);
  const before = await project();
  const firstChart = before.entries[0].project.accepted.charts.find(
    (c) => c.meter === 9,
  );
  await action(0, "Edit");
  await el("metadata").locator("summary").click();
  await el("song-title").fill("Temporary");
  await click("song-packs");
  await page.locator("button[value=stay]").click();
  assert.equal(await el("song-title").inputValue(), "Temporary");
  await click("song-packs");
  await page.locator("button[value=discard]").click();
  assert.doesNotMatch(await rows.first().innerText(), /Temporary/);
  await action(0, "Edit");
  await el("metadata").locator("summary").click();
  await el("song-title").fill("Signal Relay");
  await page.locator('#available input[value="9"]').check();
  const note = firstChart.notes[0];
  await el("position").fill(String(0.5 + note.beat * 0.5));
  // Navigate from the playhead to the known note on meter 9.
  await el("generated").focus();
  for (let i = 0; i < note.lane; i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Delete");
  await page.locator("#editor .bookmark").click();
  await page.locator("#editor .mark-entry input").fill("Private playtest note");
  await click("song-packs");
  await click("confirm-update");
  await el("pack").waitFor();
  const saved = await download(
    "save-pack",
    track ? undefined : "test-results/Demo pack.ddrpack.json",
  );
  const pack = readPack(saved.buffer.toString());
  assert.equal(saved.name, "Friday Night.ddrpack.json");
  assert.deepEqual(pack.entries[1].project, before.entries[1].project);
  const after = pack.entries[0].project;
  assert.equal(after.metadata.title, "Signal Relay");
  assert.equal(after.bookmarks[0].note, "Private playtest note");
  for (const c of after.accepted.charts) {
    const old = before.entries[0].project.accepted.charts.find(
      (n) => n.meter === c.meter,
    );
    if (c.meter === 9) assert.deepEqual(c.notes, old.notes.slice(1));
    else assert.deepEqual(c, old);
  }
  assert.equal(pack.selected, pack.entries[0].id);
  console.log(
    "Peak sampled browser JS heap during batch (bytes)",
    await page.evaluate(() => window.packHeap),
  );
  await page.reload();
  await click("song-packs");
  await upload("pack-file", saved);
  assert.match(await rows.first().innerText(), /1 bookmark/);
  assert.equal(await rows.count(), 2);
  assert.ok(await el("download-pack").isDisabled());
  await upload("pack-links", [fake, await asFile(first, "renamed.mp3")]);
  assert.match(await el("pack-status").innerText(), /No match/);
  if (track) {
    assert.match(await rows.first().innerText(), /Needs MP3/);
    assert.match(await rows.last().innerText(), /Ready/);
    await upload("pack-links", await asFile(fixture, "renamed-2.mp3"));
  }
  assert.ok(await el("download-pack").isEnabled());
  await el("pack-folders").locator("summary").click();
  await page.screenshot({
    path: "test-results/pack-preview.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 375, height: 820 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1120, height: 850 });
  await page.evaluate(() => {
    window.packHeap = 0;
    window.packSampler = setInterval(() => {
      window.packHeap = Math.max(
        window.packHeap,
        performance.memory?.usedJSHeapSize ?? 0,
      );
    }, 10);
  });
  const zip = await download(
    "download-pack",
    track ? undefined : "test-results/Demo pack.zip",
  );
  console.log(
    "Peak sampled browser JS heap during export (bytes)",
    await page.evaluate(() => {
      clearInterval(window.packSampler);
      return window.packHeap;
    }),
  );
  assert.equal(zip.name, "Friday Night.zip");
  const files = unzipSync(zip.buffer);
  const { root, rows: paths } = packLayout(pack);
  assert.equal(Object.keys(files).length, 4);
  for (const { entry, folder } of paths) {
    const prefix = root + "/" + folder + "/";
    const subset = Object.fromEntries(
      Object.entries(files).filter(([k]) => k.startsWith(prefix)),
    );
    assert(
      !Object.entries(subset).some(
        ([key, value]) =>
          key.endsWith(".ssc") &&
          Buffer.from(value).includes("Private playtest note"),
      ),
    );
    const loaded = readZip(zipSync(subset));
    assert.equal(await fingerprint(loaded.audio), source(entry).sha256);
    assert.deepEqual(loaded.timing, entry.project.accepted.grid);
    assert.deepEqual(
      loaded.charts,
      entry.project.accepted.charts.map(({ meter, notes }) => ({
        meter,
        notes: notes
          .map(({ foot, ...step }) => step)
          .sort((a, b) => a.beat - b.beat || a.lane - b.lane),
      })),
    );
  }
  console.log("Pack ZIP", Object.keys(files), zip.buffer.length);
  await upload("pack-file", { ...saved, buffer: Buffer.from("{}") });
  assert.equal(await rows.count(), 2);
  assert.match(await el("pack-status").innerText(), /unchanged/);
  if (!track) {
    await action(1, "Edit");
    const speed = page.locator("#editor .speed");
    await speed.locator("input[type=number]").fill("105");
    await speed.locator("input[type=number]").press("Tab");
    await speed.locator("input[type=checkbox]").check();
    await click("add-to-pack");
    assert.match(await rows.last().innerText(), /105%/);
    const mixed = await project();
    assert.equal(mixed.entries[1].project.exportPercent, 105);
    await click("download-pack");
    await click("pack-cancel");
    await el("pack-cancel").waitFor({ state: "hidden" });
    const combined = unzipSync((await download("download-pack")).buffer);
    const changed = Object.keys(combined).find(
      (k) => k.includes("(105%)") && k.endsWith(".ssc"),
    );
    assert.match(
      new TextDecoder().decode(combined[changed]),
      /#BPMS:0=126,16=157.5/,
    );
    const unchanged = Object.keys(combined).find(
      (k) => !k.includes("(105%)") && k.endsWith(".mp3"),
    );
    assert.deepEqual(Buffer.from(combined[unchanged]), await readFile(fixture));
  }
  // Replace one song with a saved project and reconnect its original recording.
  if (track) {
    await action(1, /Remove/);
    await upload("pack-projects", "test-results/Alive.ddr.json");
    await upload("pack-links", track);
    assert.equal(await rows.count(), 2);
    assert.match(await rows.last().innerText(), /7, 8, 9, 10/);
    const revisedFile = await download(
      "save-pack",
      "test-results/Friday Night.ddrpack.json",
    );
    const revised = readPack(revisedFile.buffer.toString());
    assert.deepEqual(revised.entries[0].project, after);
    assert.deepEqual(
      revised.entries[1].project.accepted,
      JSON.parse(await readFile("test-results/Alive.ddr.json", "utf8"))
        .accepted,
    );
    await upload("pack-file", revisedFile);
    await upload("pack-links", [track, fixture]);
    await action(0, "Edit");
    await el("generated").waitFor();
    await click("listen");
    await page.waitForFunction(
      (t) => +document.querySelector("#position").value > t + 0.4,
      after.position,
    );
    await click("listen");
    await click("song-packs");
    await page.locator("button[value=discard]").click();
    await download("download-pack", "test-results/Friday Night.zip");
    await page.screenshot({ path: "test-results/pack.png", fullPage: true });
  }
  await click("new-pack");
  await click("song-packs");
  await el("file").setInputFiles(fixture);
  await el("generated").waitFor();
  await click("add-to-pack");
  assert.equal(await rows.count(), 1);
  await el("pack-name").fill("Another pack");
  await action(0, "Edit");
  await el("metadata").locator("summary").click();
  await el("song-title").fill("Pack version");
  await click("add-to-pack");
  assert.match(await rows.first().innerText(), /Pack version/);
  await click("song-packs");
  await el("generated").waitFor();
  assert.notEqual(await el("song-title").inputValue(), "Pack version");
  console.log(
    "Pack management, isolation, batch recovery, project relinking and ZIP checks passed.",
  );
}
