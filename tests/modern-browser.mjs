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
  async function selectThree() {
    assert.equal(await el("only-level").count(), 0);
    for (const level of [3, 7, 8, 9, 10])
      await el('requested input[value="' + level + '"]').click();
  }
  const exported = async () => readZip(await download("save-chart")).charts;
  await el('available input[value="9"]').check();
  assert.match(await el("viewing").innerText(), /Viewing · 9/);
  assert.match(await el("chart-details").innerText(), /Game slot: Hard/);
  assert.deepEqual((await exported()).map(c => c.meter), [7, 8, 9, 10]);
  await click("back");
  await selectThree();
  assert.match(await el("impact").innerText(), /Add 3.*Remove 7, 8, 9, 10/);
  await click("generate");
  assert(await el("switch-levels").isHidden());
  assert.match(await el("ready").innerText(), /Classic 7, 8, 9, 10/);
  assert.match(await el("save-chart").innerText(), /ZIP · 7, 8, 9, 10/);
  await click("revert");
  assert.match(await el("viewing").innerText(), /Viewing · 9/);
  await click("back");
  await selectThree();
  await click("generate");
  await click("keep-set");
  const one = await exported();
  assert.deepEqual(one.map(c => c.meter), [3]);
  assert.match(await el("ready").innerText(), /Classic 3 · 1 chart ready/);
  await click("back");
  await el("scale").selectOption("modern");
  await click("generate");
  assert(await el("switch-levels").isVisible());
  assert.match(await el("replace-set strong").innerText(), /Modern 10, 11, 13, 15/);
  await click("revert");
  assert.deepEqual(await exported(), one);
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
