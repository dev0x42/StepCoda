import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { timeAtBeat } from "../app/src/song.ts";
import { readProject } from "../app/src/project.ts";

export async function testPassages(page) {
  const fixture = "app/public/audio/signal-relay.mp3";
  const el = (id) => page.locator("#" + id);
  const tool = (name) => page.locator("#editor .passages ." + name);
  const click = (id) => el(id).click();
  const pos = async () => Number(await el("position").inputValue());
  async function checkChoices(container, reduced, action = "Reroll loop") {
    const buttons = el(container + " button:visible");
    assert.deepEqual(await buttons.allTextContents(), ["Use previous", "Use new", action]);
    const styles = await buttons.evaluateAll(nodes => nodes.map(node => ({
      color: getComputedStyle(node).backgroundColor,
      glow: getComputedStyle(node).boxShadow,
      cues: node.getAnimations().map(a => {
        const { duration, iterations } = a.effect.getTiming();
        return { duration, repeats: iterations === Infinity };
      }),
    })));
    assert.equal(new Set(styles.map(s => s.color)).size, 3);
    for (const { cues, glow } of styles) {
      assert.notEqual(glow, "none");
      if (reduced) assert.deepEqual(cues, []);
      else assert(cues.some(cue => cue.repeats && cue.duration >= 2000));
    }
    return styles.map(s => s.color);
  }
  async function save() {
    const ready = page.waitForEvent("download");
    await click("save-project");
    return readProject((await readFile(await (await ready).path())).toString());
  }
  await page.reload();
  await page.setViewportSize({ width: 1120, height: 850 });
  await el("quiet").check();
  const demo = (name) => page.locator("#preview .passages ." + name);
  await page.waitForFunction(
    () => document.querySelector("audio").readyState >= 2,
  );
  await el("seek").fill("15.3");
  await demo("mark-start").click();
  await el("seek").fill("16");
  await demo("mark-end").click();
  await demo("bookmark").click();
  await demo("mark-entry button").first().click();
  assert.equal(await demo("loop").getAttribute("aria-pressed"), "true");
  await click("play");
  await page.waitForFunction(
    () => document.querySelector("audio").currentTime > 15.7,
  );
  await page.waitForFunction(
    () => document.querySelector("audio").currentTime < 15,
  );
  assert.equal(await page.locator("audio").evaluate((a) => a.paused), false);
  await click("play");
  await demo("clear").click();
  await el("file").setInputFiles(fixture);
  await el("generated").waitFor();
  await el("available").locator('input[value="9"]').check();
  const original = await save();
  const reroll = el("reroll-loop");
  assert(await reroll.isHidden());
  assert.equal(await tool("reroll-section").count(), 0);
  async function mark(start, end) {
    await el("position").fill(String(start));
    await tool("mark-start").click();
    await el("position").fill(String(end));
    await tool("mark-end").click();
  }
  await el("position").fill("6.04");
  await tool("mark-start").click();
  assert(await reroll.isHidden());
  await el("position").fill("10.14");
  await tool("mark-end").click();
  assert(await reroll.isVisible());
  await tool("clear").click();
  assert(await reroll.isHidden());
  await mark(6.04, 10.14);
  assert.match(await tool("bounds").innerText(), /0:06.0.*0:10.1/);
  await el("position").fill("8.4");
  await page.keyboard.press("b");
  await tool("mark-entry select").selectOption("Too tiring");
  await tool("mark-entry input").fill("Check the ");
  await page.keyboard.type("break");
  assert.equal(await tool("mark-entry").count(), 1);
  const marked = await save();
  assert.equal(marked.bookmarks.length, 1);
  assert.equal(marked.bookmarks[0].tag, "Too tiring");
  assert.equal(marked.bookmarks[0].time, 8.4);
  assert.deepEqual(marked.accepted, original.accepted);
  await tool("notes").click();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await reroll.click();
  assert(await el("decision").isHidden());
  assert(await el("split-preview").isVisible());
  assert.equal(await pos(), 6);
  assert.deepEqual(await el("split-preview strong").allTextContents(), ["Previous · 9", "New · 9"]);
  const colors = await checkChoices("compare-tools", false);
  const first = (await save()).accepted.charts;
  assert.notDeepEqual(first, original.accepted.charts);
  await page.setViewportSize({width:375,height:800});
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert(await el("compare-tools").evaluate(row => row.scrollWidth <= row.clientWidth));
  await reroll.click();
  assert(await el("split-preview").isVisible());
  assert.deepEqual(await checkChoices("compare-tools", true), colors);
  assert(await el("split-preview").evaluate(panel => panel.getBoundingClientRect().top < innerHeight / 2));
  assert.notDeepEqual((await save()).accepted.charts, first);
  await click("use-previous");
  assert(await el("edit-tools").isVisible());
  assert.equal(await reroll.evaluate(b => b.getAnimations().length), 0);
  assert(await el("compare-steps").isHidden());
  assert.deepEqual((await save()).accepted.charts, original.accepted.charts);
  assert(await el("undo-chart").isHidden());
  await page.setViewportSize({width:1120,height:850});
  await reroll.click();
  await el("compare-tools").getByRole("button", { name: "Use new" }).click();
  assert(await el("edit-tools").isVisible());
  assert.deepEqual(await el("roll-actions button:visible").allTextContents(),
    ["Reroll 9", "Reroll loop", "Undo 9"]);
  const kept = (await save()).accepted.charts;
  assert.notDeepEqual(kept, original.accepted.charts);
  // Start a separate comparison while an older undo entry exists.
  await reroll.click();
  await click("use-previous");
  assert(await el("compare-steps").isHidden());
  assert(await el("undo-chart").isVisible());
  assert.deepEqual((await save()).accepted.charts, kept);
  await el("available").locator('input[value="7"]').check();
  await click("reroll");
  assert.deepEqual(await checkChoices("compare-tools", true, "Reroll 7"), colors);
  await click("close-comparison");
  assert(await el("compare-steps").isHidden());
  await click("undo-chart");
  await el("available").locator('input[value="9"]').check();
  assert(await el("compare-steps").isHidden());
  await click("undo-chart");
  assert.deepEqual((await save()).accepted.charts, original.accepted.charts);
  await click("reroll");
  assert.deepEqual(await checkChoices("compare-tools", true, "Reroll 9"), colors);
  await click("use-previous");

  // Exercise the protected replacement flow for a chart with manual edits.
  const edited = structuredClone(marked);
  edited.accepted.charts.find(c => c.meter === 9).edited = true;
  original.accepted.charts = edited.accepted.charts;
  await page.reload();
  await el("project-file").setInputFiles({
    name: "edited.ddr.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(edited)),
  });
  await el("match").waitFor();
  await el("project-audio").setInputFiles(fixture);
  await el("generated").waitFor();
  await mark(6.04, 10.14);
  await page.setViewportSize({width:375,height:800});
  await reroll.click();
  assert(await el("keep").isVisible(), await el("roll-feedback").innerText());
  assert.match(await el("decision").innerText(), /Review loop changes/);
  assert(await el("split-preview").isVisible());
  assert.equal(await el("keep").innerText(), "Use new");
  assert.equal(await el("discard").innerText(), "Use previous");
  assert(await el("decision #reroll-loop").isVisible());
  assert.deepEqual(await checkChoices("decision", true), colors);
  async function checkLoopReview() {
    const toggle = await el("close-comparison").boundingBox();
    const panel = await el("decision").boundingBox();
    const grid = await el("split-preview").boundingBox();
    const gap = panel.y - (toggle.y + toggle.height);
    assert(gap >= 0 && gap <= 12, "Loop review sits directly below Single view");
    assert(panel.x >= grid.x && panel.x + panel.width <= grid.x + grid.width);
    assert(toggle.y >= 0 && panel.y + panel.height <= grid.y && grid.y < 500);
    assert.equal(await el("close-comparison").evaluate(b => b.getAnimations().length), 0);
  }
  await checkLoopReview();
  const saveButton = el("save-project");
  await saveButton.evaluate(b => b.scrollIntoView({ block: "center" }));
  const box = await saveButton.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const review = await el("decision").boundingBox();
  assert(review.y >= 0 && review.y + review.height <= page.viewportSize().height + 1, "Save brings the loop choices into view");
  await page.setViewportSize({width:1120,height:850});
  await page.emulateMedia({ reducedMotion: "no-preference" });
  assert(await el("save-project").isDisabled());
  assert.equal(await tool("b").getAttribute("aria-pressed"), "true");
  await el("position").fill("8.5");
  for (let i = 0; i < 2; i++) {
    const prior = await el("compare-label").innerText();
    await reroll.click();
    await checkLoopReview();
    assert.notEqual(await el("compare-label").innerText(), prior);
    assert.equal(await pos(), 6);
    assert(await el("split-preview").isVisible());
    assert(await el("save-project").isDisabled());
    await el("position").fill("8.5");
  }
  await page.keyboard.press("Escape");
  assert(await el("split-preview").isHidden());
  assert(await el("compare-proposal").isVisible());
  await click("compare-proposal");
  await checkLoopReview();
  await click("close-comparison");
  assert(await el("decision").isVisible());
  assert(await el("save-project").isDisabled());
  await tool("a").click();
  assert.equal(await pos(), 8.5);
  await tool("b").click();
  assert.equal(await pos(), 8.5);
  await click("discard");
  assert.deepEqual((await save()).accepted.charts, original.accepted.charts);
  assert(await el("compare-steps").isHidden());
  await reroll.click();
  assert.deepEqual(await checkChoices("decision", false), colors);
  await page.emulateMedia({ reducedMotion: null });
  assert(await el("keep").isVisible(), await el("roll-feedback").innerText());
  await click("close-comparison");
  await tool("alternate").check();
  await el("position").fill("9.9");
  await click("listen");
  await page
    .locator('#editor .passages .a[aria-pressed="true"]')
    .waitFor({ timeout: 3000 });
  assert((await pos()) < 7);
  await click("listen");
  await page
    .locator("#editor .passages")
    .screenshot({ path: "test-results/section-review.png" });
  await tool("b").click();
  await click("keep");
  assert(await el("compare-steps").isHidden());
  assert(await el("undo-chart").isVisible());
  const changed = await save();
  const target = (p) => p.accepted.charts.find((c) => c.meter === 9);
  const untouched = (p) => p.accepted.charts.filter((c) => c.meter !== 9);
  assert.deepEqual(untouched(changed), untouched(original));
  assert.notDeepEqual(target(changed).notes, target(original).notes);
  const outside = (p) =>
    target(p).notes.filter((n) => {
      const grid = p.accepted.grid;
      return (
        timeAtBeat(grid, n.beat) < 6 ||
        timeAtBeat(grid, n.endBeat ?? n.beat) >= 10.1
      );
    });
  assert.deepEqual(outside(changed), outside(original));
  await tool("notes").click();
  await tool("mark-entry button").first().click();
  assert.match(await tool("feedback").innerText(), /changed/);
  page.once("dialog", dialog => dialog.accept());
  await click("undo-chart");
  assert.deepEqual((await save()).accepted.charts, original.accepted.charts);
  await page.reload();
  await el("quiet").check();
  await el("project-file").setInputFiles({
    name: "saved.ddr.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(marked)),
  });
  await el("match").waitFor();
  await el("project-audio").setInputFiles(fixture);
  await el("generated").waitFor();
  await el("available").locator('input[value="7"]').check();
  await tool("notes").click();
  await tool("mark-entry button").first().click();
  assert.equal(await el("view").innerText(), "Edit · Meter 9");
  assert.equal(await pos(), 8.4);
  assert.equal(await tool("loop").getAttribute("aria-pressed"), "true");
  assert.equal(await tool("mark-entry input").inputValue(), "Check the break");
  await page.setViewportSize({ width: 375, height: 820 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  await page
    .locator("#editor .passages")
    .screenshot({ path: "test-results/bookmarks-mobile.png" });
  await tool("mark-entry button").last().click();
  assert.equal((await save()).bookmarks, undefined);
  await page.setViewportSize({ width: 1120, height: 850 });
  await tool("clear").click();
  await mark(8, 8.9);
  await page.locator("#editor [data-mode=Play]").click();
  await tool("loop").click();
  await page.waitForFunction(
    () => Number(document.querySelector("#position").value) > 8.6,
  );
  await page.waitForFunction(
    () => Number(document.querySelector("#position").value) < 7.8,
  );
  assert.match(
    await page.locator("#editor .judgement").innerText(),
    /0 hit.*0 missed/,
  );
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  assert.match(await el("listen").innerText(), /Play/);
  await el("position").fill("2");
  assert.equal(await tool("loop").getAttribute("aria-pressed"), "false");
  await mark(15.3, 16);
  await tool("loop").click();
  await page.waitForFunction(
    () => Number(document.querySelector("#position").value) > 15.7,
  );
  await page.waitForFunction(
    () => Number(document.querySelector("#position").value) < 15,
  );
  assert.match(await el("listen").innerText(), /Pause/);
  await click("listen");
  console.log(
    "Passages passed across the tempo change and song end, including practice, A/B, keep/discard/undo, and bookmarks.",
  );
}
