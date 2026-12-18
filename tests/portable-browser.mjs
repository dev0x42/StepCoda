import { testRatings } from "./ratings-browser.mjs";
import { testImport } from "./import-browser.mjs";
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
    const path = join(folder, "StepCoda.html");
    const html = portableHtml(checkSite());
    await writeFile(path, html);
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
    const notice = await el(".credits pre").textContent();
    for (const phrase of [
      "GNU LESSER GENERAL PUBLIC LICENSE",
      "GNU GENERAL PUBLIC LICENSE",
      "1fb0ef5fa177413107e2e107d054a9b994e3f79c",
    ]) {
      assert(notice.includes(phrase));
    }
    assert.match(await el(".credits").innerText(), /LAME.*LGPL v3/);
    const pkg = JSON.parse(await readFile("package.json", "utf8"));
    assert.equal(
      await el(".credits a").getAttribute("href"),
      "https://github.com/dev0x42/StepCoda/releases/tag/v" + pkg.version,
    );
    const fixture = await readFile("app/public/audio/signal-relay.mp3");
    const zip = await download("#download");
    const demo = readZip(zip);
    assert.deepEqual(Buffer.from(demo.audio), fixture);
    await el("#zip").setInputFiles({
      name: "demo.zip", mimeType: "application/zip", buffer: zip,
    });
    await el("#title").filter({ hasText: "ZIP preview" }).waitFor();
    await el("#preview .inspector summary").click();
    assert.match(await el("#preview .inspector").innerText(), /Inferred/);
    await el("#preview .inspector input[type=checkbox]").check();
    await el("#preview .plot input").fill("8.5");
    assert.equal(await el("#seek").inputValue(), "8.5");
    await el("#preview [data-mode=Play]").click();
    await el("#preview .pad summary").click();
    await el("#preview .panels button").first().click();
    await page.keyboard.press("a");
    await page.keyboard.down("a");
    await page.keyboard.down("ArrowRight");
    assert.equal(await el("#preview .panels [data-down=true]").count(), 2);
    await page.keyboard.up("ArrowRight");
    await page.keyboard.up("a");
    await el("#preview [data-mode=Edit]").click();
    await el("#demo").click();
    await el("#generate-demo").click();
    await el("#generated").waitFor();
    assert.equal(await el("#song-title").inputValue(), "Signal Relay");
    await el("#editor [data-mode=Play]").click();
    await el("#editor .pad summary").click();
    assert.match(await el("#editor .panels button").first().innerText(), /KeyA/);
    await el("#editor .defaults").click();
    await el("#editor [data-mode=Edit]").click();
    await el("#structure summary").click();
    await el("#structure select").selectOption("1");
    assert.equal(await el("#position").inputValue(), "8.5");
    await el("#ranges summary").click();
    await el("#ranges .lock-range").click();
    const project = await download("#save-project");
    await page.reload();
    await el("#restore-local").click();
    await el("#generated").waitFor();
    assert.deepEqual(
      JSON.parse(await download("#save-project")).accepted,
      JSON.parse(project).accepted,
    );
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
    await testImport(page);
    await testRatings(page);
    const legacy = JSON.parse(project);
    legacy.format = "DDR Song Creator";
    legacy.source.name = "Signal Relay - DDR Song Creator.mp3";
    legacy.metadata.artist = "DDR Song Creator";
    legacy.source.sha256 =
      "7be592ab15725eeca6e07400befa971d9b9542b6468f905ae5b5908c1557fac8";
    // Substitute a compatible module in a local copy. The message proves
    // that the speed worker actually loaded it during offline export.
    const module = await readFile(
      "node_modules/@breezystack/lamejs/dist/lamejs.js",
    );
    const original = module.toString("base64");
    assert.equal(html.split(original).length, 2);
    const alternate = Buffer.concat([
      module,
      Buffer.from('\nconsole.info("Replacement encoder loaded");\n'),
    ]);
    await writeFile(path, html.replace(original, alternate.toString("base64")));
    let replaced = false;
    page.on("console", (m) => {
      if (m.text() === "Replacement encoder loaded") replaced = true;
    });
    await page.reload();
    await el("#project-file").setInputFiles({
      name: "old.ddr.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(legacy)),
    });
    await el("#generated").waitFor();
    assert.equal(await el("#song-artist").inputValue(), "StepCoda");
    assert.deepEqual(
      JSON.parse(await download("#save-project")).accepted,
      legacy.accepted,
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
    assert.ok(replaced, "The speed export should load the replacement module");
    assert.deepEqual(errors, []);
    console.log(
      "Portable HTML passed offline demo, project reopen, local MP3 and 105% ZIP.",
    );
  } finally {
    await context.close();
    await rm(folder, { recursive: true, force: true });
  }
}
