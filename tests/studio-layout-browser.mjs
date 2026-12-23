import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readZip } from "../app/src/readZip.ts";
import { gridLeft } from "../app/src/edit.ts";

export async function testStudioLayout(page) {
  const el = selector => page.locator(selector);
  const click = selector => el(selector).click();
  const bar = el("#decision");
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const pulsing = () => el("#keep").evaluate(b => b.getAnimations().length > 0);
  const viewport = page.viewportSize();
  await page.reload();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await click("#generate-demo");
  await el("#generated").waitFor();
  assert(await bar.isHidden());
  assert(await el("#editor .reroll-section").isHidden());
  await click("#structure summary");
  await el("#structure select").selectOption("1");
  assert.match(await el("#structure .match").innerText(), /Beats 16–/);
  const name = el("#structure").getByLabel("Section name");
  const rename = el("#structure").getByRole("button", { name: "Rename", exact: true });
  assert(await name.isVisible());
  assert(await rename.isVisible());
  assert.equal(await name.inputValue(), "B");
  assert(await el("#structure").getByLabel("Start beat").isHidden());
  const settings = el("#back");
  assert.equal(await settings.getAttribute("aria-expanded"), "false");
  assert(await el("#edit-tools").isVisible());
  await name.fill("  ");
  await rename.click();
  assert.match(await el("#structure [role=status]").innerText(), /name/i);
  assert.equal(await el("#position").inputValue(), "8.5");
  await name.fill("Chorus");
  await name.press("Enter");
  assert(await el("#structure [role=status]").isVisible());
  assert.match(await el("#structure option:checked").innerText(), /Chorus/);
  await click("#back");
  assert.equal(await settings.getAttribute("aria-expanded"), "true");
  assert(await rename.isVisible());
  assert.equal(await name.inputValue(), "Chorus");
  assert(await el("#generate").isHidden());
  await click("#back");
  assert.equal(await settings.getAttribute("aria-expanded"), "false");
  assert.equal(await el("#position").inputValue(), "8.5");
  await click("#back");
  await el("#regenerate").check();
  page.once("dialog", dialog => dialog.dismiss());
  await click("#back");
  assert(await el("#regenerate").isChecked());
  page.once("dialog", dialog => dialog.accept());
  await click("#back");
  assert(await el("#edit-tools").isVisible());
  assert.match(await el("#structure option:checked").innerText(), /Chorus/);
  await el("#structure select").selectOption("0");
  await click("#ranges summary");
  await click("#ranges .use-section");
  await click("#ranges .lock-range");
  await click("#reroll");
  assert(await bar.isHidden());
  assert(await el("#save-project").isEnabled());
  assert.deepEqual(await el("#compare-tools button:visible").allTextContents(),
    ["Use previous", "Use new", "Reroll 7"]);
  await click("#reroll");
  await el("#position").fill("7.5");
  const split = el("#split-preview");
  const bands = (start = false) => split.locator("canvas").evaluateAll((canvases, start) =>
    canvases.map(canvas => {
      const { width, height } = canvas;
      const data = canvas.getContext("2d").getImageData(0, 0, width, height).data;
      const rows = new Set();
      for (let i = 0; i < data.length; i += 4)
        if (data[i] === 255 && data[i+1] === 198 && data[i+2] === 141)
          rows.add(Math.floor(i / 4 / width));
      return rows.size ? (start ? Math.min(...rows) : Math.max(...rows) + 1) : 0;
    }), start
  );
  assert(await split.isVisible());
  assert(await el("#save-project").isEnabled());
  assert.deepEqual(await split.locator("strong").allTextContents(), ["Previous · 7", "New · 7"]);
  const [left, right] = await bands();
  assert(left > 60 && left === right);
  const pan = async (side, dy) => {
    const canvas = split.locator("canvas").nth(side);
    await canvas.scrollIntoViewIfNeeded();
    const rect = await canvas.boundingBox();
    const x = rect.x + (side ? 8 : rect.width - 8), y = rect.y + rect.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + dy, { steps: 4 });
    await page.mouse.up();
    return Number(await el("#position").inputValue());
  };
  // Drag across the tempo change, then return using the other chart.
  assert(await el("#edit-tools").isVisible());
  const distance = Math.round((await split.locator("canvas").first().boundingBox()).height * 0.6);
  assert(await pan(0, -distance) > 8.5);
  const [pannedLeft, pannedRight] = await bands();
  assert.equal(pannedLeft, pannedRight);
  assert(Math.abs(pannedLeft - Math.max(0, left - distance)) <= 1);
  assert(Math.abs(await pan(1, distance) - 7.5) < 0.01);
  assert.deepEqual(await bands(), [left, right]);
  assert.equal(await pan(0, 1500), 0);
  await page.mouse.move(20, 10);
  assert.equal(await el("#position").inputValue(), "0");
  // From the intro, both grids should follow the very first few pixels.
  const [zero] = await bands(true);
  await pan(1, -5);
  const [firstLeft, firstRight] = await bands(true);
  assert.equal(firstLeft, firstRight);
  assert(Math.abs(zero - firstLeft - 5) <= 1, "Beat 0 moves with the first drag");
  await el("#position").fill("7.5");
  await split.locator("canvas").last().dispatchEvent("wheel", { deltaY: 90 });
  assert(Number(await el("#position").inputValue()) > 7.5);
  const shifted = await bands();
  assert(shifted[0] === shifted[1] && shifted[0] < left);
  await el("#position").fill("9");
  assert.deepEqual(await bands(), [0, 0]);
  await click("#listen");
  await el("#listen").filter({ hasText: "Pause" }).waitFor();
  const stoppedAt = await pan(1, -40);
  assert(stoppedAt > 9);
  assert.match(await el("#listen").innerText(), /Play/);
  await el("#position").fill("9");
  await page.setViewportSize({ width: 375, height: 800 });
  assert(await fits());
  await click("#use-previous");
  assert(await split.isHidden());
  assert(await el("#edit-tools").isVisible());
  assert.match(await el("#ranges summary").innerText(), /1 locked/);
  assert.equal(await el("#position").inputValue(), "9");
  assert(await el("#undo-chart").isHidden());
  await page.setViewportSize(viewport);
  // An edit in the unlocked half still needs confirmation.
  await el("#position").fill("8.5");
  await el("#palette button").first().click();
  await click("#reroll");
  async function checkMeterPanel() {
    assert.match(await bar.innerText(), /Review meter 7/);
    const toggle = await el("#close-comparison").boundingBox();
    const panel = await bar.boundingBox();
    const gap = panel.y - (toggle.y + toggle.height);
    assert(gap >= 0 && gap <= 12 && toggle.y >= 0, "Meter review sits below Single view");
    assert(panel.y + panel.height <= (await split.boundingBox()).y);
    assert(await fits());
  }
  await checkMeterPanel();
  assert.match(await bar.innerText(), /Locked beats 0–16 stay unchanged/);
  assert.match(await bar.innerText(), /Version B · New steps/);
  assert.deepEqual(await bar.locator("button:visible").allTextContents(),
    ["Use previous", "Use new", "Reroll 7"]);
  assert(await pulsing());
  assert(await el("#back").isDisabled());
  assert.deepEqual(await split.locator("strong").allTextContents(), ["Previous · 7", "New · 7"]);
  assert(await el("#use-previous").isHidden());
  await page.keyboard.press("Escape");
  assert(await split.isHidden());
  await click("#swap");
  assert.match(await bar.innerText(), /Current steps/);
  await page.setViewportSize({ width: 375, height: 800 });
  assert(await fits());
  await el("#decision.attention").waitFor({ state: "hidden" });
  assert(!(await pulsing()));

  // A disabled button never sends a click. Use the actual pointer at its center.
  const save = el("#save-project");
  assert(await save.isDisabled());
  await save.evaluate(b => b.scrollIntoView({ block: "center" }));
  assert(Math.abs((await bar.boundingBox()).y) < 1);
  const box = await save.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  assert(await pulsing());
  await click("#discard");
  assert(await bar.isHidden());
  assert(await save.isEnabled());

  await page.emulateMedia({ reducedMotion: "reduce" });
  await click("#reroll");
  await checkMeterPanel();
  assert(await bar.isVisible());
  assert(!(await pulsing()));
  await click("#keep");
  await click("#back");
  await el("#regenerate").check();
  await click("#generate");
  await el("#keep-set").waitFor();
  assert(await name.isDisabled());
  assert(await fits());
  assert.match(await bar.innerText(), /Keep or discard this set/);
  assert(await save.isDisabled());
  await el('#available input[value="8"]').check();
  await click("#revert");
  assert(await bar.isHidden());
  assert(await save.isEnabled());
  await page.emulateMedia({ reducedMotion: null });
  await page.setViewportSize(viewport);
  await testComparisonEdits(page);
  await testPlayerFlow(page);
  console.log("Studio shortcuts, locked preview, sticky decisions and reduced motion passed.");
}

async function testComparisonEdits(page) {
  const el = selector => page.locator(selector);
  const click = selector => el(selector).click();
  const grids = el("#split-preview canvas");
  async function saved() {
    const download = page.waitForEvent("download");
    await click("#save-project");
    const data = JSON.parse(await readFile(await (await download).path(), "utf8"));
    return data.accepted.charts.find(c => c.meter === 7);
  }
  const counts = () => grids.evaluateAll(nodes => nodes.map(c =>
    Number(c.getAttribute("aria-label").match(/(\d+) differing/)[1])));
  async function add(side, row = 5) {
    const canvas = grids.nth(side);
    const { width, height } = await canvas.boundingBox();
    const left = gridLeft(width);
    await canvas.click({ position: { x: left + (width - left * 2) / 8, y: row * height / 16 } });
  }
  await page.reload();
  await click("#generate-demo");
  await el("#generated").waitFor();
  await el("#position").fill("8.5");
  const original = await saved();
  await click("#reroll");
  const [left, right] = await counts();
  await add(0);
  assert.deepEqual(await counts(), [left + 1, right]);
  await add(1);
  assert.deepEqual(await counts(), [left, right]);
  await click("#undo-note");
  assert.deepEqual(await counts(), [left + 1, right]);
  await click("#redo-note");
  assert.deepEqual(await counts(), [left, right]);
  await click("#reroll");
  await click("#use-previous");
  assert.deepEqual(await saved(), original);
  await click("#reroll");
  await add(0);
  await add(1, 7);
  await click("#use-previous");
  const previous = await saved();
  assert(previous.edited);
  const added = (chart, beat) => chart.notes.some(n => n.beat === beat && n.lane === 0);
  assert(added(previous, 16.25));
  assert(!added(previous, 16.75));
  await click("#structure summary");
  await el("#structure select").selectOption("1");
  await click("#structure .play-section");
  await click("#listen");
  await click("#reroll-loop");
  await add(1, 7);
  await add(0, 9);
  await click("#keep");
  const next = await saved();
  assert(added(next, 16.75));
  assert(!added(next, 17.25));
  assert(await el("#compare-steps").isHidden());
  assert(await el("#edit-tools").isVisible());
  console.log("Comparison editing passed for both grids, live differences, undo, retry and choosing either side.");
}

async function testPlayerFlow(page) {
  const viewport = page.viewportSize();
  const el = selector => page.locator(selector);
  const click = selector => el(selector).click();
  async function inView(selector) {
    const rect = await el(selector).boundingBox();
    assert(rect && rect.y >= 0 && rect.y + rect.height <= page.viewportSize().height,
      selector + " should be reachable at " + page.viewportSize().width);
  }
  for (const [width, height] of [[1366, 768], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.reload();
    await el("#file").setInputFiles("app/public/audio/signal-relay.mp3");
    await el("#generated").waitFor();
    assert.deepEqual(await el("#editor .modes button").allTextContents(), ["Edit", "Practice", "Record"]);
    for (const id of ["#available", "#save-chart", "#listen"]) await inView(id);
    await click("#listen");
    await page.waitForFunction(() => +document.querySelector("#position").value > 0.1);
    await click("#listen");
    await click("#find-section");
    await el("#structure select").selectOption("1");
    assert.equal(await el("#position").inputValue(), "8.5");
    await click("#structure .play-section");
    await inView("#reroll-loop");
    await click("#reroll-loop");
    await el("#split-preview").waitFor();
    for (const id of ["#use-previous", "#close-comparison", "#reroll-loop"]) await inView(id);
    await click(width === 390 ? "#close-comparison" : "#use-previous");
    assert(await el("#split-preview").isHidden());
    if ((await el("#listen").innerText()).includes("Pause")) await click("#listen");
    await click("#find-levels");
    await inView("#save-chart");
    const ready = page.waitForEvent("download");
    await click("#save-chart");
    const song = readZip(await readFile(await (await ready).path()));
    assert.deepEqual(song.charts.map(c => c.meter), [7, 8, 9, 10]);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.setViewportSize(viewport);
}
