import { testStudioLayout } from "./studio-layout-browser.mjs";
import { testRatings } from "./ratings-browser.mjs";
import { testImport } from "./import-browser.mjs";
import { testPad } from "./pad-browser.mjs";
import { testRecovery } from "./recovery-browser.mjs";
import { testRanges } from "./ranges-browser.mjs";
import { testInspection } from "./inspection-browser.mjs";
import { testStructure } from "./structure-browser.mjs";
import { testModern } from "./modern-browser.mjs";
import { testVisuals } from "./visuals-browser.mjs";
import { testPortable } from "./portable-browser.mjs";
import { testStudio, testTimingReview } from "./studio-browser.mjs";
import { testLibrary } from "./library-browser.mjs";
import { testPassages } from "./passage-browser.mjs";
import { testPresets } from "./presets-browser.mjs";
import { testPack } from "./pack-browser.mjs";
import { testEdit } from "./edit-browser.mjs";
import { testProject } from "./project-browser.mjs";
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { strFromU8, unzipSync } from "fflate";

const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  const port = server.httpServer.address().port;
  const origin = "http://127.0.0.1:" + port;
  browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
  });
  const page = await browser.newPage({
    viewport: { width: 1120, height: 850 },
    serviceWorkers: "block",
  });
  const errors = [];
  // Keep reloads and analysis workers on the same loopback server.
  await page.context().route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    errors.push("Unexpected request to " + url.origin);
    return route.abort();
  });
  await page.context().routeWebSocket("**/*", (socket) => {
    errors.push("Unexpected WebSocket");
    return socket.close();
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(origin);
  await page.waitForFunction(
    () => document.querySelector("audio").readyState >= 2,
  );
  assert.match(await page.locator(".intro").innerText(), /MP3, OGG or WAV.*automatically/);
  assert.equal(await page.locator("#choose").innerText(), "Make charts from audio");
  assert.equal(await page.locator(".open-options small:visible").count(), 4);
  assert.match(await page.locator("#try-demo").innerText(), /4–7.*7–10/s);
  await page.locator("#play-demo").click();
  await page.waitForFunction(() => document.querySelector("audio").currentTime > 0.1);
  await page.locator("#play").click();
  const duration = await page.locator("audio").evaluate((a) => a.duration);
  assert.ok(Math.abs(duration - 16) < 0.08);
  assert.equal(await page.title(), "StepCoda");
  assert.equal(await page.locator("#preview-artist").innerText(), "Demo song");
  assert.equal(
    await page.locator(".sleeve use").getAttribute("href"),
    "#jump-icon",
  );
  assert.ok(
    await page
      .locator(".sleeve use")
      .evaluate((icon) => icon.getBBox().width > 0),
  );
  assert(await page.locator("#preview-difficulty").isHidden());
  await page.locator("#preview-difficulty-ratings .profile").click();
  await page.locator("#rating-profile input").check();
  await page.locator("#rating-profile .close").click();
  const previewEstimate = page.locator("#preview-difficulty strong");
  const demoEstimate = await previewEstimate.innerText();
  assert.equal(demoEstimate, "Target 4 · Estimated 4.1");
  const count = await page.getByRole("radio").count();
  assert.equal(count, 4);
  for (const [meter, estimate] of [[4, 4.1], [5, 4.7], [6, 5.5], [7, 7.2]]) {
    await page
      .locator("#meters")
      .getByText(String(meter), { exact: true })
      .click();
    assert.equal(
      await page.locator("#meter-label").textContent(),
      "Meter " + meter,
    );
    assert.equal(await previewEstimate.innerText(), `Target ${meter} · Estimated ${estimate}`);
  }
  assert.match(
    await page.locator("#preview-difficulty summary").innerText(),
    /Short sample/,
  );
  await page.locator("#play").click();
  await page.waitForFunction(
    () => document.querySelector("audio").currentTime > 0.25,
  );
  await page.getByRole("button", { name: "Pause", exact: false }).click();
  await page.locator("#seek").fill("4.5");
  await page.waitForFunction(
    () => Math.abs(document.querySelector("audio").currentTime - 4.5) < 0.02,
  );
  await page.locator("#seek").fill("8.5");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download song ZIP" }).click();
  await mkdir("test-results", { recursive: true });
  const result = await download;
  await result.saveAs("test-results/Signal Relay.zip");
  const files = unzipSync(
    new Uint8Array(await readFile("test-results/Signal Relay.zip")),
  );
  assert.deepEqual(Object.keys(files).sort(), [
    "StepCoda/Signal Relay/signal-relay.mp3",
    "StepCoda/Signal Relay/signal-relay.ssc",
  ]);
  assert.equal(
    Buffer.compare(
      files[Object.keys(files).find((k) => k.endsWith(".mp3"))],
      await readFile("app/public/audio/signal-relay.mp3"),
    ),
    0,
  );
  const ssc = strFromU8(
    files[Object.keys(files).find((k) => k.endsWith(".ssc"))],
  );
  assert.deepEqual(
    [...ssc.matchAll(/#METER:(\d+);/g)].map((m) => +m[1]),
    [4, 5, 6, 7],
  );
  await page.locator("#seek").fill("0");
  await page.screenshot({ path: "test-results/preview.png" });
  await page.setViewportSize({ width: 375, height: 800 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  const zipInput = page.locator("#zip");
  await zipInput.setInputFiles("test-results/Signal Relay.zip");
  await page.getByRole("heading", { name: "ZIP preview" }).waitFor();
  assert.ok(await page.locator("#generate-demo").isHidden());
  await page.waitForFunction(
    () => document.querySelector("audio").readyState >= 2,
  );
  assert.equal(await previewEstimate.innerText(), demoEstimate);
  assert.ok(await page.locator("#quiet").isChecked());
  assert.ok(await page.locator("audio").evaluate((a) => a.muted));
  const practice = page.locator("#preview [data-mode=Play]");
  await practice.click();
  await page.locator("#play").click();
  await page.waitForFunction(
    () => document.querySelector("audio").currentTime >= 0.46,
  );
  await page.keyboard.press("ArrowLeft");
  await page.locator("#play").click();
  assert.match(await page.locator("#preview .judgement").innerText(), /1 hit/);
  await page.locator("#seek").fill("4");
  await page.locator("#play").click();
  await page.waitForFunction(
    () => document.querySelector("audio").currentTime > 4.4,
  );
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  assert.ok(
    await page
      .locator("audio")
      .evaluate((a) => a.currentTime >= 4 && a.currentTime < 4.35),
  );
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  assert.ok(await page.locator("audio").evaluate((a) => a.paused));
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  await page.locator("#preview [data-mode=Edit]").click();
  await page.locator("#demo").click();
  await page.locator("#generate-demo").click();
  await page.locator("#generated").waitFor();
  assert.equal(await page.locator("#song-title").inputValue(), "Signal Relay");
  await page.locator("#demo").click();
  const upload = page.locator("#file");
  const fixture = "app/public/audio/signal-relay.mp3";
  await upload.setInputFiles({
    name: "broken.mp3",
    mimeType: "audio/mpeg",
    buffer: Buffer.from("broken"),
  });
  await page.waitForSelector("#failure:not(:empty)");
  await upload.setInputFiles(fixture);
  await page.waitForSelector("#editor:not([hidden])");
  assert.ok(await page.locator("#generated").isVisible());
  assert.match(await page.locator("#ready").innerText(), /Levels in ZIP · Classic 7, 8, 9, 10 · 4 charts ready.*Play.*Chart settings/);
  await page.locator("#editor [data-mode=Play]").click();
  await page.locator("#listen").click();
  await page.locator("#editor .judgement").waitFor();
  await page.keyboard.press("ArrowRight");
  await page.locator("#listen").click();
  await page.locator("#editor [data-mode=Edit]").click();
  await page.locator("#back").click();
  await page.locator("#work-timing").click();
  const map = page.locator("#sections button:first-child, #sections > button");
  const values = await map.allTextContents();
  console.log(
    "Analyzed encoded fixture",
    values,
    await page.locator("#offset").innerText(),
  );
  assert.equal(values.length, 2);
  assert.ok(
    Math.abs(parseFloat(await page.locator("#offset").innerText()) - 0.5) <
      0.03,
  );
  const [bpm1, bpm2] = values.map((v) => parseFloat(v.split("·")[1]));
  assert.ok(Math.abs(bpm1 - 120) < 0.25 && Math.abs(bpm2 - 150) < 0.25);
  await page.locator("#listen").click();
  await page.waitForFunction(
    () => Number(document.querySelector("#position").value) > 0.15,
  );
  await page.locator("#listen").click();
  await page.locator("#position").fill("9");
  assert.equal(Number(await page.locator("#rate").innerText()), bpm2);
  await page.locator("#half").click();
  assert.ok(
    Math.abs(Number(await page.locator("#rate").innerText()) - 75) < 0.3,
  );
  await page.locator("#double").click();
  await page.locator("#later").click();
  await page.locator("#undo").click();
  await page.locator("#position").fill("4.55");
  await page.locator("#pin").click();
  await page.locator("#position").fill("11.5");
  await page.locator("#beat").fill("24");
  await page.locator("#pin").click();
  assert.ok(
    (await map.allTextContents()).some((v) => v.includes("Pinned 8 · 4.550")),
  );
  await page.locator("#reset").click();
  await page.locator("#beat").fill("20");
  await page.locator("#tempo").fill("110");
  await page.locator("#set").click();
  await page.locator("#position").fill("13");
  assert.equal(await page.locator("#rate").innerText(), "110");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  async function generate(inputPath, meters = [7, 8, 9, 10]) {
    await page.locator("#generate").click();
    await page.locator("#generated").waitFor();
    if (await page.locator("#keep-set").isVisible())
      await page.locator("#keep-set").click();
    assert.equal(await page.locator(".remove-tempo:visible").count(), 0);
    assert.deepEqual(
      await page.locator("#available label").allTextContents(),
      meters.map(String),
    );
    assert.equal(
      await page.locator("#edit-hint").isVisible(),
      meters.length > 5,
    );
    await page.locator("#position").fill("6");
    for (const meter of meters) {
      await page
        .locator("#available")
        .getByText(String(meter), { exact: true })
        .click();
      assert.equal(
        await page.locator("#view").innerText(),
        "Edit · Meter " + meter,
      );
      if (meter === 10)
        assert.match(await page.locator("#difficulty summary").innerText(), /Only 6 reference 10s/);
      assert.equal(await page.locator("#position").inputValue(), "6");
      console.log(meter, await page.locator("#chart-details").innerText());
    }
    await page.locator("#listen").click();
    await page.waitForFunction(
      () => Number(document.querySelector("#position").value) > 6.25,
    );
    await page.locator("#available label").first().click();
    assert.match(await page.locator("#listen").innerText(), /Pause/);
    assert.ok(Number(await page.locator("#position").inputValue()) >= 6.25);
    await page.locator("#listen").click();
    const ready = page.waitForEvent("download");
    await page.locator("#save-chart").click();
    const result = await ready;
    const bytes = await readFile(await result.path());
    const files = unzipSync(new Uint8Array(bytes));
    const audio = files[Object.keys(files).find((p) => p.endsWith(".mp3"))];
    assert.equal(Buffer.compare(audio, await readFile(inputPath)), 0);
    const chart = strFromU8(
      files[Object.keys(files).find((p) => p.endsWith(".ssc"))],
    );
    assert.deepEqual(
      [...chart.matchAll(/#METER:(\d+);/g)].map((m) => Number(m[1])),
      meters,
    );
    const slots = [...chart.matchAll(/#DIFFICULTY:([^;]+);/g)].map((m) => m[1]);
    if (meters.length <= 5) assert.ok(!slots.includes("Edit"));
    if (meters.join() === "7,8,9,10")
      assert.deepEqual(slots, ["Easy", "Medium", "Hard", "Challenge"]);
    console.log(
      "Generated",
      await page.locator("#chart-summary").innerText(),
      chart.match(/#BPMS:[^;]+;/)[0].slice(0, 120),
    );
    if (inputPath === fixture) assert.match(chart, /,20=110;/);
    else {
      await result.saveAs(
        "test-results/Phase 4 - " + result.suggestedFilename(),
      );
      await page.screenshot({
        path: "test-results/generated.png",
        fullPage: true,
      });
    }
    await page.locator("#back").click();
  }
  const toggle = async (meter) =>
    page
      .locator("#requested label")
      .nth(meter - 1)
      .click();
  for (const meter of [7, 8, 9, 10]) await toggle(meter);
  assert.ok(await page.locator("#generate").isDisabled());
  for (const meter of [2, 5, 9]) await toggle(meter);
  await generate(fixture, [2, 5, 9]);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1120, height: 850 });
  for (const meter of [2, 5, 7, 8, 10]) await toggle(meter);
  await generate(fixture);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.locator("#follow").uncheck();
  await page.locator("#pattern-scope").selectOption("0");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1120, height: 850 });
  assert.equal(
    await page.locator("#pattern-list input[type=range]").count(),
    13,
  );
  await page.locator("#pattern-Jumps").fill("0");
  await page.locator("#pattern-Holds").fill("10");
  await page.locator("#generate").click();
  assert.ok(await page.locator("#save-chart").isDisabled());
  await page.locator("#revert").click();
  await page.locator("#back").click();
  assert.ok(await page.locator("#follow").isChecked());
  await page.locator("#follow").uncheck();
  await page.locator("#pattern-scope").selectOption("0");
  await page.locator("#pattern-Jumps").fill("0");
  await page.locator("#generate").click();
  await page.locator("#keep-set").click();
  await page.locator("#available").getByText("9", { exact: true }).click();
  await page.locator("#position").fill("8");
  async function exported() {
    const ready = page.waitForEvent("download");
    await page.locator("#save-chart").click();
    const file = await ready;
    const zip = unzipSync(new Uint8Array(await readFile(await file.path())));
    return strFromU8(zip[Object.keys(zip).find((p) => p.endsWith(".ssc"))]);
  }
  const baseline = await exported();
  assert.ok(
    !baseline
      .split("\n")
      .some((row) => /^[0123]{4}$/.test(row) && /[12].*[12]/.test(row)),
  );
  const versions = [baseline];
  for (let i = 0; i < 3; i++) {
    await page.locator("#reroll").click();
    assert(await page.locator("#decision").isHidden());
    assert(await page.locator("#split-preview").isVisible());
    await page.locator("#close-comparison").click();
    assert(await page.locator("#edit-tools").isVisible());
    assert(await page.locator("#save-chart").isEnabled());
    assert.equal(await page.locator("#position").inputValue(), "8");
    const version = await exported();
    assert.notEqual(version, versions.at(-1));
    versions.push(version);
  }
  const kept = versions.pop().split("#NOTEDATA:;");
  const original = baseline.split("#NOTEDATA:;");
  for (const i of [0, 1, 2, 4]) assert.equal(kept[i], original[i]);
  assert.notEqual(kept[3], original[3]);
  for (const prior of versions.reverse()) {
    await page.locator("#undo-chart").click();
    assert.equal(await exported(), prior);
  }
  assert(await page.locator("#undo-chart").isHidden());
  await page.locator("#undo-set").click();
  await page.locator("#back").click();
  assert.ok(await page.locator("#follow").isChecked());
  for (const meter of [1, 2, 3, 4, 5, 6]) await toggle(meter);
  await generate(fixture, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  await page.locator("#work-timing").click();
  await page
    .getByRole("button", { name: "Remove tempo change at beat 20" })
    .click();
  assert.equal(await map.count(), 2);
  if (process.env.DDR_TEST_TRACK) {
    const path = process.env.DDR_TEST_TRACK;
    const acceptDiscard = dialog => dialog.accept();
    page.on("dialog", acceptDiscard);
    await upload.setInputFiles(path);
    await page.locator("#cancel").click();
    assert.equal(await page.locator("#track").innerText(), "signal-relay");
    await upload.setInputFiles(path);
    await upload.setInputFiles(fixture);
    page.off("dialog", acceptDiscard);
    await page.waitForSelector("#loading", { state: "hidden" });
    assert.equal(await page.locator("#track").innerText(), "signal-relay");
    await page.evaluate(() => {
      window.measurement = { frames: 0, heap: 0, running: true };
      function sample() {
        window.measurement.frames++;
        window.measurement.heap = Math.max(
          window.measurement.heap,
          performance.memory?.usedJSHeapSize ?? 0,
        );
        if (window.measurement.running) requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });
    const start = performance.now();
    await upload.setInputFiles(path);
    await page.waitForSelector("#loading", { state: "hidden" });
    assert.equal(await page.locator("#failure").innerText(), "");
    assert.ok(
      path.endsWith((await page.locator("#track").innerText()) + ".mp3"),
    );
    console.log(
      "Local track",
      browser.version(),
      await page.evaluate(() => {
        window.measurement.running = false;
        return window.measurement;
      }),
      Math.round(performance.now() - start),
      "ms",
      await map.allTextContents(),
      await page.locator("#offset").innerText(),
      await page.locator("#review").allTextContents(),
    );
    if (await page.locator("#generated").isVisible())
      await page.locator("#back").click();
    for (const fraction of [0.05, 0.5, 0.95]) {
      const time =
        Number(await page.locator("#position").getAttribute("max")) * fraction;
      await page.locator("#position").fill(String(time));
      await page.locator("#listen").click();
      await page.waitForFunction(
        (t) => Number(document.querySelector("#position").value) > t + 0.3,
        time,
      );
      await page.locator("#listen").click();
    }
  }
  if (process.env.DDR_TEST_TRACK) {
    await generate(process.env.DDR_TEST_TRACK);
    await page.locator("#follow").uncheck();
    await page.locator("#pattern-scope").selectOption("0");
    await page.locator("#pattern-Streams").fill("0");
    await page.screenshot({ path: "test-results/custom.png", fullPage: true });
    await page.locator("#generate").click();
    await page.locator("#keep-set").click();
    if (
      process.env.DDR_TEST_TRACK.endsWith("Alive (Nightmare) - Kid Cudi.mp3")
    ) {
      assert.match(await page.locator("#failed").innerText(), /Meter 10/);
      assert.match(await page.locator("#save-chart").innerText(), /7, 8, 9/);
      await page.locator("#failed button").first().click();
      assert.deepEqual(
        [...(await exported()).matchAll(/#METER:(\d+);/g)].map((m) => +m[1]),
        [7, 8, 9],
      );
      for (const meter of [7, 8, 9]) {
        await page
          .locator("#available")
          .getByText(String(meter), { exact: true })
          .click();
        assert.equal(
          await page
            .locator("#counts div")
            .filter({ hasText: "Streams" })
            .locator("strong")
            .textContent(),
          "0",
        );
      }
    }
    await page.locator("#undo-set").click();
    await page.locator("#back").click();
  }
  await page.screenshot({ path: "test-results/timing.png", fullPage: true });
  await page.locator("#metadata summary").click();
  await page.locator("#song-title").fill("Unsaved title");
  for (const replace of [
    () => upload.setInputFiles(fixture),
    () => page.locator("#demo").click(),
  ]) {
    const dialog = page.waitForEvent("dialog");
    const action = replace();
    const warning = await dialog;
    assert.match(warning.message(), /Discard your current song changes/);
    await warning.dismiss();
    await action;
    assert.ok(await page.locator("#editor").isVisible());
    assert.equal(await page.locator("#song-title").inputValue(), "Unsaved title");
  }
  page.once("dialog", dialog => dialog.accept());
  await page.locator("#demo").click();
  assert.ok(await page.locator("#preview").isVisible());
  if (process.env.DDR_TEST_ZIP) {
    await zipInput.setInputFiles(process.env.DDR_TEST_ZIP);
    await page.getByRole("heading", { name: "ZIP preview" }).waitFor();
    await page.waitForFunction(
      () => document.querySelector("audio").readyState >= 2,
    );
    await page.locator("#meters").getByText("9", { exact: true }).click();
    await page.locator("#seek").fill("34");
    await practice.click();
    await page.locator("#play").click();
    await page.waitForFunction(
      () => document.querySelector("audio").currentTime > 34.45,
    );
    await page.locator("#play").click();
    assert.equal(await page.locator("#meter-label").innerText(), "Meter 9");
    assert.ok(
      await page.locator("audio").evaluate((a) => a.muted && a.duration > 240),
    );
    await page.screenshot({
      path: "test-results/practice.png",
      fullPage: true,
    });
  }
  await testProject(page);
  if (process.env.DDR_TEST_TRACK)
    await testProject(page, process.env.DDR_TEST_TRACK);
  await testEdit(page);
  await testStudio(page);
  await testTimingReview(page);
  await testPack(page);
  await testPresets(page);
  await testPassages(page);
  await testLibrary(page);
  await testVisuals(page);
  await testModern(page);
  await testStructure(page);
  await testRanges(page);
  await testInspection(page);
  await testRecovery(browser, origin);
  await testImport(page);
  await testRatings(page);
  await testStudioLayout(page);
  await testPad(browser, origin);
  await testPortable(browser);
  assert.deepEqual(errors, []);
  console.log(
    "Production app completed with only the local preview server allowed.",
  );
  console.log(
    "Browser passed: demo, custom subsets, Classic and Modern meters, playback, pause, seeking, ZIP contents, mobile width.",
  );
} finally {
  await browser?.close();
  await server.close();
}
