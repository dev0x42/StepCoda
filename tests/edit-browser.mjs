import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readProject } from "../app/src/project.ts";
import { readZip } from "../app/src/readZip.ts";
import { layout, division } from "../app/src/edit.ts";

export async function testEdit(page) {
  const el = (selector) => page.locator(selector);
  const press = (key) => page.keyboard.press(key);
  const click = (id) => el("#" + id).click();
  const fixture = "app/public/audio/signal-relay.mp3";
  const canvas = el("#generated");
  async function getFile(id) {
    const event = page.waitForEvent("download");
    await click(id);
    return readFile(await (await event).path());
  }
  const snapshot = async () =>
    readProject((await getFile("save-project")).toString());
  async function open(data, path = fixture) {
    await el("#project-file").setInputFiles({
      name: "test.ddr.json",
      buffer: Buffer.from(JSON.stringify(data)),
      mimeType: "application/json",
    });
    await el("#match").waitFor();
    await el("#project-audio").setInputFiles(path);
    await el("#relink").waitFor({ state: "hidden" });
    await el("#generated").waitFor();
  }
  const selected = (p) => p.accepted.charts.find((c) => c.meter === p.selected);
  const estimate = () => el("#difficulty strong").innerText();
  const details = () => el("#chart-details").innerText();
  const readout = () => el("#edit-readout").innerText();
  async function point(p, beat, lane) {
    const box = await canvas.boundingBox();
    const g = layout(
      Math.round(box.width),
      Math.round(box.height),
      p.accepted.grid,
      p.position,
      p.source.duration,
      Number(await el("#snap-step").inputValue()),
    );
    return [box.x + g.x(lane), box.y + g.y(beat)];
  }
  async function drag(from, to, action) {
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 6 });
    if (action) await action();
    await page.mouse.up();
  }
  await page.reload();
  await el("#quiet").check();
  await el("#file").setInputFiles(fixture);
  await canvas.waitFor();
  const p = await snapshot();
  p.position = 8.5;
  p.selected = 9;
  // Use a known gap around the tempo boundary so generation tweaks don't
  // put unexpected notes in the editor interaction test.
  selected(p).notes = [
    { beat: 15.5, lane: 0, foot: 0, endBeat: 16.5 },
    { beat: 17.5, lane: 3, foot: 1 },
  ];
  await open(p);
  await click("listen");
  await page.waitForFunction(
    () => +document.querySelector("#position").value > 8.6,
  );
  await canvas.click();
  assert.equal(await el("#listen").innerText(), "▶ Play");
  await el("#position").fill("8.5");
  await el("#edit-tools").scrollIntoViewIfNeeded();
  assert.match(await details(), /2 arrows/);
  // A drag starting in either margin scrolls the grid even across a lane.
  // Use the 120 → 150 BPM boundary to check the distance in beats.
  const position = async () => Number(await el("#position").inputValue());
  const pan = async (side, rows, cancel = false) => {
    const box = await canvas.boundingBox();
    const x = box.x + (side === "left" ? 15 : box.width - 15);
    const y = Math.round(box.y + box.height / 2);
    await page.mouse.move(x, y);
    assert.equal(
      await canvas.evaluate((c) => getComputedStyle(c).cursor),
      "grab",
    );
    await drag(
      [x, y],
      [box.x + box.width / 2, y - (rows * box.height) / 16],
      cancel ? () => press("Escape") : undefined,
    );
  };
  await pan("left", 4);
  assert.ok(Math.abs((await position()) - 8.9) < 0.015);
  await pan("right", -8);
  assert.ok(Math.abs((await position()) - 8) < 0.015);
  await pan("left", 6, true);
  assert.ok(Math.abs((await position()) - 8) < 0.015);
  // Losing the pointer mid-drag should leave the last displayed position intact.
  await canvas.evaluate(c => c.addEventListener("pointerdown", e => {
    c.addEventListener("pointermove", () => c.releasePointerCapture(e.pointerId), { once: true });
  }, { once: true }));
  await pan("left", 6);
  assert.ok(await position() > 8, "Interrupted pans keep their progress");
  assert(!await canvas.evaluate(c => c.classList.contains("dragging")));
  await el("#snap-step").selectOption("0.125");
  await el("#position").fill("8.5");
  await pan("right", 4);
  assert.ok(Math.abs((await position()) - 8.7) < 0.015);
  await el("#snap-step").selectOption("0.25");
  await el("#position").fill("8.5");
  assert.ok(await el("#undo-note").isDisabled());
  assert.deepEqual(selected(await snapshot()), selected(p));
  await el("#edit-tools").scrollIntoViewIfNeeded();
  const originalEstimate = await estimate();
  assert.match(originalEstimate, /^Target 9 · Estimated \d+\.\d$/);
  await el("#palette button").nth(2).click();
  assert.match(await details(), /3 arrows/);
  assert.notEqual(await estimate(), originalEstimate);
  await press("Control+z");
  assert.equal(await estimate(), originalEstimate);
  await canvas.focus();
  await press("ArrowLeft");
  await press("Enter");
  assert.match(await readout(), /Down · Beat 16 · Half/);
  await press("Delete");
  assert.match(await details(), /2 arrows/);
  await click("next-beat");
  assert.equal(await el("#position").inputValue(), "8.9");
  await click("prev-beat");
  assert.equal(await el("#position").inputValue(), "8.5");
  await page.mouse.click(...(await point(p, 16.06, 2)));
  assert.match(await details(), /3 arrows/);
  assert.match(await readout(), /Up · Beat 16 · Half/);
  await drag(await point(p, 16, 2), await point(p, 16.8, 1), async () => {
    assert.match(await readout(), /Down · Beat 16.75 · Sixteenth/);
    assert.equal(
      await el("#edit-readout").evaluate((n) => n.style.color),
      "rgb(111, 234, 152)",
    );
  });
  await press("ArrowDown");
  assert.match(await readout(), /Down · Beat 17 · Quarter/);
  await press("ArrowRight");
  assert.match(await readout(), /Up · Beat 17/);
  await press("Delete");
  assert.match(await details(), /2 arrows/);
  await press("Control+z");
  assert.match(await details(), /3 arrows/);
  await press("Control+Shift+z");
  assert.match(await details(), /2 arrows/);
  await click("undo-note");
  await drag(await point(p, 15.5, 0), await point(p, 16, 3));
  assert.match(await readout(), /Right · Beat 16/);
  await drag(await point(p, 17, 2), await point(p, 16.5, 3));
  assert.match(await el("#edit-message").innerText(), /occupied/);
  await drag(await point(p, 17, 2), await point(p, 16.5, 1), () =>
    press("Escape"),
  );
  await drag(await point(p, 17, 2), [10, 30]);
  assert.deepEqual(
    selected(await snapshot()).notes.map((n) => [n.beat, n.lane, n.endBeat]),
    [
      [16, 3, 17],
      [17, 2, undefined],
      [17.5, 3, undefined],
    ],
  );
  const palette = await el("#palette button").first().boundingBox();
  await drag([palette.x + 12, palette.y + 15], await point(p, 16.5, 0));
  assert.match(await readout(), /Left · Beat 16.5 · Eighth/);
  assert.match(await details(), /4 arrows/);
  await click("remove-note");
  assert.match(await details(), /3 arrows/);
  await click("undo-note");
  await el('#available input[value="8"]').check();
  assert.ok(await el("#undo-note").isDisabled());
  await el('#available input[value="9"]').check();
  assert.ok(await el("#undo-note").isEnabled());
  await el("#snap-step").selectOption("0.125");
  await canvas.scrollIntoViewIfNeeded();
  const head = await point(p, 15.625, 2);
  await page.mouse.click(...(await point(p, 15.625, 0)));
  await page.mouse.click(...head);
  assert.match(await readout(), /Up · Beat 15.625 · 32nd/);
  assert.equal(
    await el("#edit-readout").evaluate((n) => n.style.color),
    "rgb(195, 148, 255)",
  );
  const handle = [
    head[0],
    head[1] + (await canvas.boundingBox()).height / 32 - 1,
  ];
  const tail = await point(p, 16.25, 2);
  await drag(handle, tail, async () =>
    assert.match(await readout(), /15.625 → 16.25/),
  );
  assert.match(await details(), /2 holds/);
  await press("Shift+ArrowDown");
  assert.match(await readout(), /→ 16.375/);
  await drag(await point(p, 16.375, 2), await point(p, 16.5, 2));
  assert.match(
    await el("#edit-message").innerText(),
    /16.5 uses 3 panels.*hand/,
  );
  assert.match(await readout(), /→ 16.5/);
  await press("Shift+ArrowUp");
  assert.match(await readout(), /→ 16.375/);
  await press("Shift+ArrowUp");
  await drag(tail, head);
  assert.match(await details(), /1 hold ·/);
  await drag(handle, tail, () => press("Escape"));
  assert.match(await details(), /1 hold ·/);
  await drag(handle, tail);
  assert.match(await details(), /2 holds/);
  await press("Control+z");
  assert.match(await details(), /1 hold ·/);
  await press("Control+Shift+z");
  assert.match(await details(), /2 holds/);
  // Add the third and fourth panels at a hold head, then check undo and redo.
  await page.mouse.click(...(await point(p, 15.625, 1)));
  assert.match(await el("#edit-message").innerText(), /3 panels.*a hand/);
  await page.mouse.click(...(await point(p, 15.625, 3)));
  assert.match(await el("#edit-message").innerText(), /4 panels.*both hands/);
  assert.match(await details(), /8 arrows.*1 hand step/);
  await press("Control+z");
  await press("Control+z");
  assert.doesNotMatch(await details(), /hand step/);
  await press("Control+Shift+z");
  await press("Control+Shift+z");
  assert.match(await details(), /8 arrows.*1 hand step/);
  await page.setViewportSize({ width: 375, height: 820 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1120, height: 850 });
  assert.equal(await el("#position").inputValue(), "8.5");
  const edited = await snapshot();
  const data = selected(edited);
  assert.ok(data.edited);
  assert.equal(data.notes.length, 8);
  assert.equal(
    data.notes.find((n) => n.beat === 15.625 && n.lane === 2).endBeat,
    16.25,
  );
  for (const c of p.accepted.charts.filter((c) => c.meter !== 9))
    assert.deepEqual(
      edited.accepted.charts.find((other) => other.meter === c.meter),
      c,
    );
  await page.reload();
  await open(edited);
  assert.deepEqual((await snapshot()).accepted, edited.accepted);
  assert.match(await details(), /1 hand step/);
  // Sample all four heads in the actual Play canvas, including the hold head.
  await el("#editor [data-mode=Play]").click();
  await el("#position").fill("7.5");
  const pixels = await canvas.evaluate((c) => {
    const { width, height } = c.getBoundingClientRect();
    const laneWidth = Math.min(70, width / 5);
    const target = Math.min(96, height * 0.24);
    const y = target + ((8.3125 - 7.5) * (height - target)) / 2.4;
    return [0, 1, 2, 3].map((lane) =>
      Array.from(
        c
          .getContext("2d")
          .getImageData(
            (width / 2 + (lane - 1.5) * laneWidth) * devicePixelRatio,
            y * devicePixelRatio,
            1,
            1,
          ).data,
      ).slice(0, 3),
    );
  });
  assert.deepEqual(pixels, Array(4).fill([195, 148, 255]));
  await el("#editor [data-mode=Edit]").click();
  const zip = readZip(await getFile("save-chart"));
  assert.deepEqual(zip.timing, edited.accepted.grid);
  for (const c of zip.charts) {
    const saved = edited.accepted.charts.find((n) => n.meter === c.meter);
    assert.deepEqual(
      c.notes,
      saved.notes
        .map(({ foot, ...n }) => n)
        .sort((a, b) => a.beat - b.beat || a.lane - b.lane),
    );
  }
  assert.equal(await el("#snap-step").inputValue(), "0.125");
  const editedEstimate = await estimate();
  await click("reroll");
  const alternative = await estimate();
  assert.match(
    await el("#difficulty .effort-change").innerText(),
    /Current .* → New /,
  );
  assert.notEqual(alternative, editedEstimate);
  assert(await el("#split-preview").isVisible());
  await click("close-comparison");
  await click("swap");
  assert.equal(await estimate(), editedEstimate);
  await click("swap");
  assert.equal(await estimate(), alternative);
  assert.equal(await el("#keep").innerText(), "Use new");
  assert.match(await el("#compare-label").innerText(), /remove your manual edits/);
  assert.ok(await el("#edit-tools").isHidden());
  await click("discard");
  assert.equal(await estimate(), editedEstimate);
  assert.equal(await el("#difficulty .effort-change").count(), 0);
  assert.deepEqual(selected(await snapshot()), data);
  await click("back");
  await click("work-timing");
  await click("later");
  await click("generate");
  assert.match(await el("#set-label").innerText(), /manual edits on 9/);
  await click("revert");
  assert.deepEqual(selected(await snapshot()), data);
  // Only meter 8 changes. The edited hand step and the seed of 9 must survive.
  const beforeStyle = await snapshot();
  assert.equal(beforeStyle.accepted.seeds[9], edited.accepted.seeds[9] + 1);
  await click("back");
  await el("#pattern-settings")
    .getByRole("button", { name: "Customize" })
    .click();
  await el("#pattern-scope").selectOption("0");
  await el("#pattern-Jumps").fill("0");
  await el("#pattern-scope").selectOption("8");
  await el("#pattern-list")
    .getByRole("button", { name: "Auto for Jumps" })
    .click();
  assert.equal(
    await el("#pattern-Jumps").getAttribute("aria-valuetext"),
    "Auto",
  );
  await el("#pattern-list")
    .getByRole("button", { name: "Use shared setting for Jumps" })
    .click();
  assert.equal(
    await el("#pattern-Jumps").getAttribute("aria-valuetext"),
    "Shared, 0",
  );
  await el("#pattern-scope").selectOption("0");
  await el("#pattern-list")
    .getByRole("button", { name: "Auto for Jumps" })
    .click();
  await el("#pattern-scope").selectOption("8");
  await el("#pattern-Holds").press("End");
  await el("#pattern-freeFoot").press("Home");
  await el("#pattern-list")
    .getByRole("button", { name: /Stamina/ })
    .click();
  await el("#pattern-maxRun").fill("3.5");
  await el("#pattern-minRecovery").press("Enter");
  assert.match(await el("#impact").innerText(), /changes to 8 before/);
  await click("generate");
  assert.equal(await el("#set-label").innerText(), "Review new steps for 8.");
  await click("keep-set");
  const revised = await snapshot();
  assert.equal(revised.selected, 8);
  for (const c of edited.accepted.charts.filter((c) => c.meter !== 8)) {
    assert.deepEqual(
      revised.accepted.charts.find((n) => n.meter === c.meter),
      c,
    );
    assert.equal(
      revised.accepted.seeds[c.meter],
      beforeStyle.accepted.seeds[c.meter],
    );
  }
  assert.deepEqual(revised.accepted.prefs, {
    overrides: { 8: { Holds: 10, freeFoot: 0, maxRun: 3.5, minRecovery: 1 } },
  });
  await open(revised);
  await el("#pattern-report summary").click();
  assert.match(await el("#counts").innerText(), /Holds · 10/);
  assert.match(await el("#pace-review").innerText(), /Longest fast run/);
  await el("#pace-review button").first().click();
  await click("back");
  await el("#pattern-scope").selectOption("8");
  assert.equal(await el("#pattern-Holds").inputValue(), "10");
  await el("#pattern-list")
    .getByRole("button", { name: /Stamina/ })
    .click();
  assert.equal(await el("#pattern-maxRun").inputValue(), "3.5");
  await el("#pattern-list")
    .getByRole("button", { name: "Reset meter" })
    .click();
  assert.match(
    await el("#pattern-maxRun").getAttribute("aria-valuetext"),
    /Shared, Auto/,
  );
  await click("cancel-settings");
  assert.deepEqual((await snapshot()).accepted, revised.accepted);
  console.log(
    "Edit passed: 16ths, 32nds, matching four-panel colors, hand warnings, hold creation and resizing, collisions, undo, per-meter save, regeneration review and SSC.",
  );
  if (
    process.env.DDR_TEST_TRACK?.endsWith("Alive (Nightmare) - Kid Cudi.mp3")
  ) {
    const alive = readProject(
      (await readFile("test-results/Alive.ddr.json")).toString(),
    );
    await open(alive, process.env.DDR_TEST_TRACK);
    await el("#edit-tools").scrollIntoViewIfNeeded();
    const n = selected(alive).notes.find((n) => n.beat > 52 && n.beat < 53);
    assert.ok(n);
    await page.mouse.click(...(await point(alive, n.beat, n.lane)));
    assert.ok((await readout()).includes(division(n.beat).label));
    await press("Delete");
    const changed = await snapshot();
    assert.deepEqual(
      selected(changed).notes,
      selected(alive).notes.filter((item) => item !== n),
    );
    await click("undo-note");
    assert.deepEqual((await snapshot()).accepted, alive.accepted);
    await click("listen");
    await page.waitForFunction(
      () => +document.querySelector("#position").value > 34.15,
    );
    assert.ok(await el("#edit-tools").isHidden());
    await click("listen");
    assert.ok(await el("#edit-tools").isVisible());
    console.log(
      "Alive passed: edited meter 9, restored original steps, resumed playback.",
    );
  }
}
