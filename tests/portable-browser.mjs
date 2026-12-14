import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { checkSite } from "../scripts/release.mjs";
import { portableHtml } from "../scripts/portable.mjs";
import { readZip } from "../app/src/readZip.ts";

export async function testPortable(browser) {
  const folder = await mkdtemp(join(tmpdir(), "ddr-portable-"));
  const context = await browser.newContext({
    offline: true,
    serviceWorkers: "block",
  });
  try {
    const path = join(folder, "DDR Song Creator.html");
    await writeFile(path, portableHtml(checkSite()));
    const address = pathToFileURL(path).href;
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
      if (request.url() !== address && !/^(data|blob):/.test(request.url()))
        errors.push(request.url().slice(0, 100));
    });
    const el = (selector) => page.locator(selector);
    const download = async (selector) => {
      const ready = page.waitForEvent("download");
      await el(selector).click();
      return readFile(await (await ready).path());
    };
    await page.goto(address);
    const fixture = await readFile("app/public/audio/signal-relay.mp3");
    const demo = readZip(await download("#download"));
    assert.deepEqual(Buffer.from(demo.audio), fixture);
    await el("#generate-demo").click();
    await el("#generated").waitFor();
    assert.equal(await el("#song-title").inputValue(), "Signal Relay");
    const project = await download("#save-project");
    await page.reload();
    await el("#project-file").setInputFiles({
      name: "demo.ddr.json",
      mimeType: "application/json",
      buffer: project,
    });
    await el("#generated").waitFor();
    assert.deepEqual(
      JSON.parse(await download("#save-project")).accepted,
      JSON.parse(project).accepted,
    );
    await el("#demo").click();
    await el("#file").setInputFiles({
      name: "My music.mp3",
      mimeType: "audio/mpeg",
      buffer: fixture,
    });
    await el("#generated").waitFor();
    assert.equal(
      JSON.parse(await download("#save-project")).source.name,
      "My music.mp3",
    );
    const speed = el("#editor .speed input[type=number]");
    await speed.fill("105");
    await speed.press("Tab");
    await el("#editor .speed input[type=checkbox]").check();
    const fast = readZip(await download("#save-chart"));
    assert.match(fast.title, /105%/);
    assert.deepEqual(
      fast.timing.tempos.map((t) => t.bpm),
      [126, 157.5],
    );
    assert.notDeepEqual(Buffer.from(fast.audio), fixture);
    assert.deepEqual(errors, []);
    console.log(
      "Portable HTML passed offline demo, project reopen, local MP3 and 105% ZIP.",
    );
  } finally {
    await context.close();
    await rm(folder, { recursive: true, force: true });
  }
}
