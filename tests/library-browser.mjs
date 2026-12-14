import assert from "node:assert/strict";
import {
  mkdtemp,
  rm,
  writeFile,
  mkdir,
  copyFile,
  readFile,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { zipSync } from "fflate";
import { songFiles } from "../app/src/export.ts";
import { charts, song } from "../app/src/song.ts";
import { readProject } from "../app/src/project.ts";
import { savePack } from "../app/src/pack.ts";

export async function testLibrary(page) {
  const folder = await mkdtemp(resolve("test-results", "library-"));
  try {
    const project = readProject(
      await readFile("test-results/Review - Mix.ddr.json", "utf8"),
    );
    const audio = await readFile("app/public/audio/signal-relay.mp3");
    const files = {};
    for (const title of ["First", "Second"]) {
      const { music, score, ssc } = songFiles("Set/" + title + "/", charts, {
        ...song,
        title,
      });
      files[music] = audio;
      files[score] = ssc;
    }
    await writeFile(join(folder, "Two songs.zip"), zipSync(files));
    await writeFile(
      join(folder, "Relay.ssc"),
      files["Set/First/signal-relay.ssc"],
    );
    await writeFile(join(folder, "signal-relay.mp3"), audio);
    await writeFile(
      join(folder, "Editable.ddrpack.json"),
      savePack({ name: "Editable", entries: [{ id: "one", project }] }),
    );
    await mkdir(join(folder, "Nested"));
    await copyFile(
      "test-results/Review - Mix.ddr.json",
      join(folder, "Nested", "Fixture.ddr.json"),
    );
    await writeFile(join(folder, "Nested", "signal-relay.mp3"), "wrong file");
    await writeFile(
      join(folder, "Missing.ddr.json"),
      JSON.stringify({
        ...JSON.parse(
          await readFile("test-results/Review - Mix.ddr.json", "utf8"),
        ),
        source: { ...project.source, name: "absent.mp3" },
      }),
    );
    await page.reload();
    await page.setViewportSize({ width: 375, height: 800 });
    const el = (id) => page.locator("#" + id);
    const open = async () => {
      await el("open-library").click();
      await el("library-pick").waitFor();
    };
    const rows = el("library-list").locator("button");
    const choose = (name) => rows.filter({ hasText: name }).first().click();
    await open();
    await page.waitForSelector("#library-pick:enabled");
    const picker = page.waitForEvent("filechooser");
    await el("library-pick").click();
    const chooser = await picker;
    assert.equal(await chooser.element().getAttribute("id"), "library-folder");
    await chooser.setFiles(folder);
    await el("library-search").fill("Two songs");
    assert.equal(await rows.count(), 1);
    await choose("Two songs");
    await el("library-back").waitFor();
    assert.equal(await rows.count(), 2);
    assert(await el("library").evaluate((d) => d.scrollWidth <= d.clientWidth));
    await choose("Second");
    assert.equal(await el("preview-title").innerText(), "Second");
    await open();
    await choose("Relay");
    await page.waitForFunction(
      () => document.querySelector("#preview-title").textContent === "First",
    );
    await open();
    await choose("Missing");
    await el("match").waitFor();
    await el("dismiss").click();
    await open();
    await choose("Fixture");
    await el("generated").waitFor();
    assert.equal(await el("view").innerText(), "Edit · Meter 9");
    await open();
    await choose("Editable");
    await el("pack").waitFor();
    assert(await el("download-pack").isEnabled());
    await el("song-packs").click();
    await el("metadata").locator("summary").click();
    await el("song-title").fill("Unsaved change");
    await open();
    page.once("dialog", (d) => d.dismiss());
    await choose("Two songs");
    await choose("First");
    await page.waitForFunction(() =>
      document
        .querySelector("#library-status")
        .textContent.includes("still open"),
    );
    await el("library-close").click();
    assert.equal(await el("song-title").inputValue(), "Unsaved change");
    console.log(
      "Library passed for folder selection, search, ZIP and SSC previews, project matching, pack reload and unsaved changes.",
    );
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
