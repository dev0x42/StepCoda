import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readProject } from "../app/src/project.ts";
import { lockedRows } from "../app/src/locks.ts";

export async function testRanges(page) {
  const el = (id) => page.locator("#" + id);
  const click = (id) => el(id).click();
  const save = async () => {
    const ready = page.waitForEvent("download");
    await click("save-project");
    return readProject(String(await readFile(await (await ready).path())));
  };
  const open = async (project) => {
    await page.reload();
    await el("project-file").setInputFiles({
      name: "lock.ddr.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(project)),
    });
    await el("generated").waitFor();
  };
  const chosen = (p) => p.accepted.charts.find((c) => c.meter === p.selected);
  await page.reload();
  await click("generate-demo");
  await el("generated").waitFor();
  await el("position").fill("0.5");
  await el("palette button").first().click();
  const original = await save();
  assert(chosen(original).edited);
  await click("ranges summary");
  await click("ranges .use-section");
  await click("ranges .lock-range");
  const locked = await save();
  const locks = locked.accepted.locks[original.selected];
  assert.deepEqual(locks, [{ start: 0, end: 16 }]);
  await click("undo-note");
  assert.match(await el("edit-message").innerText(), /locked/);
  await click("reroll");
  await click("keep");
  const kept = await save();
  const fixed = (p) => {
    const notes = chosen(p).notes;
    return notes.filter(lockedRows(notes, locks));
  };
  assert.deepEqual(fixed(kept), fixed(original));
  assert.notDeepEqual(chosen(kept).notes, chosen(original).notes);
  const others = (p) => p.accepted.charts.filter((c) => c.meter !== original.selected);
  assert.deepEqual(others(kept), others(original));
  await open(kept);
  assert.match(await el("ranges summary").innerText(), /1 locked/);
  await click("back");
  await el("scale").selectOption("modern");
  assert(await el("generate").isDisabled());
  assert.match(await el("chart-summary").innerText(), /unlock/);
  await el("scale").selectOption("classic");
  await el("regenerate").check();
  await click("generate");
  await click("keep-set");
  assert.deepEqual(fixed(await save()), fixed(original));
  await click("ranges summary");
  await click("ranges .locks button:last-child");
  assert.equal((await save()).accepted.locks, undefined);

  const fixture = await save();
  chosen(fixture).notes = [
    { beat: 4, lane: 0, foot: 0, endBeat: 5.5 },
    { beat: 5.125, lane: 2, foot: 1 },
    { beat: 6.5, lane: 3, foot: 1 },
    { beat: 15, lane: 3, foot: 1, endBeat: 17 },
    { beat: 17.125, lane: 2, foot: 0 },
    { beat: 19, lane: 1, foot: 0, endBeat: 21 },
  ];
  await open(fixture);
  await click("ranges summary");
  const ranges = el("ranges");
  const field = (name) => ranges.getByLabel(name);
  await field("From beat").fill("4");
  await field("To beat").fill("8");
  await click("ranges .lock-range");
  await click("ranges .copy-range");
  await field("Paste at beat").fill("5");
  await click("ranges .preview-paste");
  assert.match(await ranges.getByRole("status").innerText(), /lock/);
  await field("Paste at beat").fill("16");
  await click("ranges .preview-paste");
  assert.match(await ranges.getByRole("status").innerText(), /Add 1 · Remove 0 · Skip 2/);
  await field("Paste mode").selectOption("replace");
  assert(await el("ranges .apply-paste").isHidden());
  await click("ranges .preview-paste");
  assert.match(await ranges.getByRole("status").innerText(), /Add 3 · Remove 1 · Skip 0/);
  const before = await save();
  assert.deepEqual(chosen(before).notes, chosen(fixture).notes);
  await page.setViewportSize({ width: 375, height: 800 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await ranges.screenshot({ path: "test-results/ranges-mobile.png" });
  await page.setViewportSize({ width: 1120, height: 850 });
  await click("ranges .apply-paste");
  const pasted = await save();
  assert.deepEqual(others(pasted), others(before));
  assert.deepEqual(chosen(pasted).notes.slice(4), [
    { beat: 16, lane: 0, foot: 0, endBeat: 17.5 },
    { beat: 17.125, lane: 2, foot: 1 },
    { beat: 18.5, lane: 3, foot: 1 },
    chosen(fixture).notes.at(-1),
  ]);
  await click("undo-note");
  assert.deepEqual((await save()).accepted, before.accepted);
  await click("redo-note");
  assert.deepEqual((await save()).accepted, pasted.accepted);
  await open(pasted);
  assert.deepEqual((await save()).accepted, pasted.accepted);
}
