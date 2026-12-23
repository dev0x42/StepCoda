import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readProject } from "../app/src/project.ts";

export async function testRecovery(browser, origin) {
  const context = await browser.newContext({
    viewport: { width: 375, height: 800 },
    serviceWorkers: "block",
  });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(8000);
    const el = (id) => page.locator("#" + id);
    const click = (id) => el(id).click();
    const save = async () => {
      const ready = page.waitForEvent("download");
      await click("save-project");
      return readProject(String(await readFile(await (await ready).path())));
    };
    const fixture = "app/public/audio/signal-relay.mp3";
    await page.goto(origin);
    await el("file").setInputFiles(fixture);
    await el("generated").waitFor();
    await el("position").fill("0.5");
    await el("palette button").first().click();
    await click("ranges summary");
    await click("ranges .lock-range");
    const before = await save();
    await page.waitForFunction(() =>
      document.querySelector("#autosave-status").textContent.includes("Saved locally")
    );
    await click("reroll");
    await el("compare").waitFor();
    await page.reload();
    await el("recovery").waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await click("restore-local");
    await el("match").waitFor();
    await el("project-audio").setInputFiles({
      name: "different.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("wrong"),
    });
    await el("failure").filter({ hasText: /doesn’t match/ }).waitFor();
    await el("project-audio").setInputFiles(fixture);
    await el("generated").waitFor();
    assert.deepEqual((await save()).accepted, before.accepted);
    assert(await el("compare").isHidden());
    await click("metadata summary");
    await el("song-title").fill("Before reload");
    await page.reload();
    assert.match(await el("recovery select").innerText(), /Before reload/);
    assert.equal(await el("recovery option").count(), 1);
    await click("discard-local");
    await page.reload();
    assert(await el("recovery").isHidden());

    // The demo relinks on its own, even when restoring a settings draft.
    await click("generate-demo");
    await click("back");
    await el("scale").selectOption("modern");
    await page.reload();
    await click("restore-local");
    await el("generated").waitFor();
    assert.equal(await el("scale").inputValue(), "modern");
    await click("cancel-settings");
    assert.equal((await save()).accepted.scale, undefined);
    await el("autosave").uncheck();
    await click("metadata summary");
    await el("song-title").fill("Private edit");
    await page.reload();
    assert.doesNotMatch(await el("recovery select").innerText(), /Private edit/);
    await click("restore-local");
    await el("generated").waitFor();
    assert.equal(await el("scale").inputValue(), "modern");

    // A different tab can discard this snapshot while it is open.
    const second = await context.newPage();
    await second.goto(origin);
    await second.locator("#discard-local").click();
    await second.close();
    await click("cancel-settings");
    await el("autosave-status").filter({ hasText: /another tab/ }).waitFor();
    await page.reload();
    assert(await el("recovery").isHidden());

    for (const failure of ["getItem", "setItem"]) {
      await page.reload();
      await page.evaluate((method) => {
        const original = Storage.prototype[method];
        Storage.prototype[method] = function (key, ...args) {
          if (key.startsWith("stepcoda.recovery")) throw new Error("Storage blocked");
          return original.call(this, key, ...args);
        };
      }, failure);
      await click("generate-demo");
      await el("generated").waitFor();
      await click("metadata summary");
      await el("song-title").fill("Manual download");
      await el("autosave-status").filter({ hasText: /unavailable/ }).waitFor();
      assert.equal((await save()).metadata.title, "Manual download");
    }
    assert.deepEqual(errors, []);
    console.log("Recovery passed for accepted steps, locks, relinking, pause, cross-tab discard, timing drafts and blocked storage.");
  } finally {
    await context.close();
  }
}
