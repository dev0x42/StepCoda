import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readZip } from "../app/src/readZip.ts";
import { timeAtBeat } from "../app/src/song.ts";

export async function testStudio(page) {
  await page.reload();
  const el = (s) => page.locator(s);
  const click = (s) => el(s).click();
  const file = "app/public/audio/signal-relay.mp3";
  const download = async (id) => {
    const ready = page.waitForEvent("download", { timeout: 10000 });
    await click("#" + id);
    return readFile(await (await ready).path());
  };
  const snapshot = async () =>
    JSON.parse((await download("save-project")).toString());
  const speed = async (percent, scope = "#editor") => {
    const field = el(scope + " .speed input[type=number]");
    await field.fill(String(percent));
    await field.press("Tab");
    await page.waitForFunction(
      (scope) => !document.querySelector(scope + " .speed span").textContent,
      scope,
      { timeout: 4000 },
    );
  };
  await el("#quiet").check();
  await speed(105, "#preview");
  assert.equal(await el("audio").evaluate((a) => a.playbackRate), 1.05);
  await el("#file").setInputFiles(file);
  await el("#generated").waitFor();
  await click("#back");
  await click("#styles");
  await el("#preset-list").selectOption("Jump Around");
  await click("#preset-apply");
  assert.equal(await el("#generate").innerText(), "Preview changes");
  await click("#generate");
  await click("#keep-set");
  await el('#available input[value="9"]').check();
  await click("#back");
  await el("#pattern-scope").selectOption("9");
  await el("#pattern-Jumps").fill("4");
  await click("#generate");
  await click("#keep-set");
  await el("#position").fill("6");
  await click("#editor .mark-start");
  await el("#position").fill("10.1");
  await click("#editor .mark-end");
  for (let i = 0; i < 3; i++) {
    const prior = (await snapshot()).accepted.charts;
    await click("#reroll-loop");
    assert(await el("#split-preview").isVisible());
    assert(await el("#decision").isHidden());
    assert.notDeepEqual((await snapshot()).accepted.charts, prior,
      await el("#roll-feedback").innerText());
  }
  await page.keyboard.press("Escape");
  assert(await el("#edit-tools").isVisible());
  await click("#editor .bookmark");
  await click("#editor .clear");
  const original = await snapshot();
  assert.equal(original.bookmarks.length, 1);
  assert.equal(original.accepted.prefs.Jumps, 9);
  assert.equal(original.accepted.prefs.overrides[9].Jumps, 4);
  const start = 7.5,
    end = 9.3;
  for (const [side, t] of [
    ["start", start],
    ["end", end],
  ]) {
    await el("#position").fill(String(t));
    await click("#editor .mark-" + side);
  }
  await speed(85);
  assert.match(await el("#editor .speed output").innerText(), /127.5 BPM/);
  await click("#editor [data-mode=Play]");
  await click("#editor .loop");
  await page.waitForFunction(
    () => +document.querySelector("#position").value >= 7.6,
  );
  await click("#editor [data-mode=Create]");
  await page.setViewportSize({ width: 375, height: 820 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1120, height: 850 });
  const action = (name) =>
    el(".record-bar").getByRole("button", { name, exact: true });
  const at = (t) =>
    page.waitForFunction(
      (t) => +document.querySelector("#position").value >= t,
      t,
      { timeout: 16000 },
    );
  const selected = (p) => p.accepted.charts.find((c) => c.meter === p.selected);
  await action("Record").click();
  assert.ok(await el("#save-chart").isDisabled());
  const leadStart = Number(await el("#position").inputValue());
  assert.ok(leadStart >= 3.5 && leadStart < 4);
  assert.match(await el(".record-bar strong").innerText(), /Lead-in/);
  await page.keyboard.press("ArrowRight");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  assert.ok(await action("Save take").isDisabled());
  await action("Replay").click();
  await page.keyboard.press("ArrowRight");
  await action("Save take").waitFor();
  assert.ok(await action("Save take").isDisabled());
  await action("Revert").click();
  assert.deepEqual((await snapshot()).accepted, original.accepted);
  await click("#editor [data-mode=Create]");
  await action("Record").click();
  await at(7.98);
  await page.keyboard.press("ArrowLeft");
  await at(8.2);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  assert.match(await el(".record-bar strong").innerText(), /Partial take/);
  assert.ok(await action("Save take").isEnabled());
  await page.setViewportSize({ width: 375, height: 820 });
  const tops = await el(".take-actions button").evaluateAll((buttons) =>
    buttons.map((b) => b.getBoundingClientRect().top),
  );
  assert.equal(new Set(tops).size, 1);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1120, height: 850 });
  await action("Save take").click();
  const partial = selected(await snapshot()).notes;
  assert.ok(partial.some((n) => n.beat === 15 && n.lane === 0));
  assert.deepEqual(
    partial.filter((n) => n.beat >= 16),
    selected(original).notes.filter((n) => n.beat >= 16),
  );
  await click("#undo-note");
  assert.deepEqual((await snapshot()).accepted, original.accepted);
  await click("#editor [data-mode=Create]");
  await action("Record").click();
  await at(7.98);
  await page.keyboard.down("ArrowLeft");
  await page.keyboard.press("ArrowRight");
  await at(8.18);
  const blue = await el("#generated").evaluate((canvas) => {
    const ctx = canvas.getContext("2d");
    const w = canvas.width,
      h = canvas.height;
    return [-1, 1].map((side) => {
      const strip = ctx.getImageData(
        w / 2 + side * 1.5 * Math.min(70 * devicePixelRatio, w / 5),
        0,
        1,
        h,
      ).data;
      for (let i = 0; i < strip.length; i += 4)
        if (strip[i] === 96 && strip[i + 1] === 172 && strip[i + 2] === 255)
          return true;
      return false;
    });
  });
  assert.deepEqual(blue, [true, true]);
  await at(8.48);
  await page.keyboard.press("ArrowDown");
  await at(8.88);
  await page.keyboard.up("ArrowLeft");
  await action("Save take").waitFor();
  await click("#listen");
  await el("#edit-tools").waitFor();
  assert.ok(
    await action("Save take").isEnabled(),
    await el(".record-bar").innerText(),
  );
  await el("#position").fill("8");
  await el("#generated").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Shift+ArrowUp");
  assert.match(await el("#edit-readout").innerText(), /16.75/);
  await page.keyboard.press("Shift+ArrowDown");
  await action("Save take").click();
  const saved = await snapshot();
  assert.equal(saved.selected, original.selected);
  const events = selected(saved).notes;
  assert.ok(
    events.some((n) => n.beat === 15 && n.lane === 0 && n.endBeat === 17),
    JSON.stringify(events.filter((n) => n.beat >= 14 && n.beat < 18)),
  );
  assert.ok(events.some((n) => n.beat === 16 && n.lane === 1));
  assert.ok(events.some((n) => n.beat === 15 && n.lane === 3));
  for (const c of original.accepted.charts)
    if (c.meter !== saved.selected)
      assert.deepEqual(
        saved.accepted.charts.find((n) => n.meter === c.meter),
        c,
      );
  await click("#undo-note");
  assert.deepEqual((await snapshot()).accepted, original.accepted);
  await click("#redo-note");
  assert.deepEqual((await snapshot()).accepted, saved.accepted);
  await speed(105);
  const normal = readZip(await download("save-chart"));
  assert.deepEqual(Buffer.from(normal.audio), await readFile(file));
  await el("#editor .speed input[type=checkbox]").check();
  assert.equal((await snapshot()).exportPercent, 105);
  const fast = readZip(await download("save-chart"));
  assert.deepEqual(fast.charts, normal.charts);
  assert.match(fast.title, /105%/);
  assert.ok(
    Math.abs(timeAtBeat(fast.timing, 16) - 1105 / 44100 - 8.5 / 1.05) < 1e-5,
  );
  assert.deepEqual(
    fast.timing.tempos.map((t) => t.bpm),
    [126, 157.5],
  );
  const duration = await page.evaluate(
    async (bytes) =>
      (
        await new OfflineAudioContext(2, 1, 44100).decodeAudioData(
          Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0)).buffer,
        )
      ).duration,
    Buffer.from(fast.audio).toString("base64"),
  );
  assert.ok(Math.abs(duration - 16 / 1.05) < 0.06);
  await click("#editor .speed button");
  await el("#editor .speed input[type=checkbox]").uncheck();
  assert.deepEqual((await snapshot()).accepted, saved.accepted);
  await click("#add-to-pack");
  await el("#pack-name").fill("Studio test");
  const pack = await download("save-pack");
  await el("#pack-file").setInputFiles({
    name: "Studio.ddrpack.json",
    mimeType: "application/json",
    buffer: pack,
  });
  await el("#pack-relink").waitFor({ timeout: 4000 });
  await el("#pack-links").setInputFiles(file);
  await el("#pack-relink").waitFor({ state: "hidden", timeout: 4000 });
  await el("#pack-list")
    .getByRole("button", { name: "Edit", exact: true })
    .click();
  assert.deepEqual((await snapshot()).accepted, saved.accepted);
  assert.deepEqual((await snapshot()).bookmarks, original.bookmarks);
  console.log(
    "Studio passed recording across a tempo change, interruption, empty replay, revert, save, undo, and original and speed-adjusted ZIPs.",
  );
}
