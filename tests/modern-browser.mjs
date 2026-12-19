import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readProject } from "../app/src/project.ts";
import { readZip } from "../app/src/readZip.ts";

export async function testModern(page) {
  const el = (selector) => page.locator("#" + selector);
  const click = (id) => el(id).click();
  async function download(id) {
    const ready = page.waitForEvent("download");
    await click(id);
    return readFile(await (await ready).path());
  }
  await page.reload();
  await click("generate-demo");
  await click("back");
  assert.equal(await el("scale").inputValue(), "classic");
  await el("scale").selectOption("modern");
  assert.equal(await el("requested input").count(), 19);
  await el('requested input[value="19"]').check();
  await el("scale").selectOption("classic");
  assert.equal(await el("requested input:checked").count(), 4);
  await el("scale").selectOption("modern");
  assert.equal(await el("requested input:checked").count(), 5);
  await page.setViewportSize({ width: 375, height: 800 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  await click("generate");
  await click("revert");
  assert.match(await el("difficulty strong").innerText(), /^Target /);
  await click("back");
  await el("scale").selectOption("modern");
  await click("generate");
  await click("keep-set");
  await el("available").getByText("19", { exact: true }).click();
  assert.match(
    await el("difficulty summary").innerText(),
    /Modern target 19.*Estimated.*Classic estimate.*Extrapolated/s,
  );
  await page.setViewportSize({ width: 1120, height: 850 });
  await click("reroll");
  assert.equal(await el("compare-tools #reroll").innerText(), "Reroll 19");
  await click("close-comparison");
  assert(await el("undo-chart").isVisible());
  const buffer = await download("save-project");
  const project = readProject(buffer.toString());
  assert.equal(project.accepted.scale, "modern");
  assert.equal(project.selected, 19);
  await page.reload();
  await el("project-file").setInputFiles({
    name: "review.ddr.json",
    mimeType: "application/json",
    buffer,
  });
  await el("generated").waitFor();
  assert.match(await el("difficulty strong").innerText(), /Modern target 19/);
  const zip = readZip(await download("save-chart"));
  assert.deepEqual(
    zip.charts.map((c) => c.meter),
    [10, 11, 13, 15, 19],
  );
  assert.ok(zip.charts.every((c) => c.scale === "modern"));
  await page.reload();
  await click("song-packs");
  await el("pack-name").fill("Modern test");
  await click("batch-options summary");
  await el("pack-scale").selectOption("modern");
  assert.equal(await el("pack-meters input").count(), 19);
  assert.match(await el("batch-label").innerText(), /Modern.*10, 11, 13, 15/);
  await el("pack-mp3s").setInputFiles("app/public/audio/signal-relay.mp3");
  await el("download-pack:enabled").waitFor();
  const pack = readZip(await download("download-pack"));
  assert.deepEqual(
    pack.charts.map((c) => c.meter),
    [10, 11, 13, 15],
  );
  assert.ok(pack.charts.every((c) => c.scale === "modern"));
}
