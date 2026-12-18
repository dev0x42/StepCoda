import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readProject } from "../app/src/project.ts";

export async function testInspection(page) {
  const el = (selector) => page.locator(selector);
  const click = (selector) => el(selector).click();
  async function save() {
    const ready = page.waitForEvent("download");
    await click("#save-project");
    return readProject(String(await readFile(await (await ready).path())));
  }
  await page.reload();
  await page.setViewportSize({ width: 1120, height: 850 });
  const preview = el("#preview .inspector");
  await preview.locator("summary").click();
  assert.match(await preview.innerText(), /Inferred/);
  const hasBadge = (id, color = "aff3ef") => el(id).evaluate((c, rgb) => {
    const data = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    for (let i = 0; i < data.length; i += 4)
      if ((data[i] << 16 | data[i + 1] << 8 | data[i + 2]) === rgb) return true;
    return false;
  }, parseInt(color, 16));
  await preview.getByLabel("Show footwork").check();
  assert(await hasBadge("#lanes"));
  await preview.getByLabel("Show footwork").uncheck();
  assert(!await hasBadge("#lanes"));
  await click("#generate-demo");
  await el("#generated").waitFor();
  const project = await save();
  const selected = project.accepted.charts.find(c => c.meter === project.selected);
  selected.edited = true;
  selected.notes = [
    { beat: 12, lane: 0, foot: 0, endBeat: 15.875 },
    { beat: 16.125, lane: 1, foot: 0 },
    { beat: 22, lane: 3, foot: 1 },
  ];
  await page.reload();
  await el("#project-file").setInputFiles({
    name: "inspect.ddr.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await el("#generated").waitFor();
  const panel = el("#editor .inspector");
  await panel.locator("summary").click();
  const slider = panel.getByLabel("Seek on intensity timeline");
  await slider.fill("8.6");
  assert.equal(Number(await el("#position").inputValue()), 8.6);
  assert.match(await panel.locator(".reading").innerText(), /0:08.6 · 1 row/);
  assert.equal(await panel.locator(".peak").innerText(), "Peak 1");
  const initialPlot = await panel.locator(".volume").getAttribute("d");
  assert.match(await panel.innerText(), /Chart assignments/);
  await el("#position").fill("6.5");
  assert(!await hasBadge("#generated"));
  await panel.getByLabel("Show footwork").check();
  assert(await hasBadge("#generated"));
  const buttons = panel.locator(".findings button");
  assert.equal(await buttons.count(), 1);
  assert.match(await buttons.first().innerText(), /113 ms/);
  await buttons.first().click();
  const tools = el("#editor .passages");
  await el("#listen").filter({ hasText: /Pause/ }).waitFor();
  await click("#listen");
  assert.match(await tools.locator(".bounds").innerText(), /0:08.4 – 0:09.1/);
  assert.equal(await tools.locator(".loop").getAttribute("aria-pressed"), "true");
  await tools.locator(".clear").click();
  assert.deepEqual((await save()).accepted, project.accepted);
  await el("#position").fill("10.7");
  await el("#palette button").last().click();
  assert.equal(await buttons.count(), 2);
  assert.equal(await panel.locator(".peak").innerText(), "Peak 2");
  assert.notEqual(await panel.locator(".volume").getAttribute("d"), initialPlot);
  await click("#undo-note");
  assert.equal(await panel.locator(".volume").getAttribute("d"), initialPlot);
  assert.equal(await buttons.count(), 1);
  assert.deepEqual((await save()).accepted, project.accepted);
  await el("#position").fill("11.5");
  for (const button of (await el("#palette button").all()).slice(0, 3)) await button.click();
  assert.match(await panel.innerText(), /Hand step/);
  assert.match(await el("#edit-readout").innerText(), /Hand/);
  assert(await hasBadge("#generated", "ffc7e7"));
  await el("#generated").screenshot({ path: "test-results/inspection-feet.png" });
  await page.setViewportSize({ width: 375, height: 800 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await panel.screenshot({ path: "test-results/inspection-mobile.png" });
  await page.setViewportSize({ width: 1120, height: 850 });
  console.log("Inspector passed for loop timing, footwork, hand steps, timeline, undo and mobile width.");
}
