import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function testPresets(page) {
  const fixture = "app/public/audio/signal-relay.mp3";
  const el = (id) => page.locator("#" + id);
  const click = (id) => el(id).click();
  const styleButton = (id) => click("preset-" + id);
  const settings = {
    Jumps: 0,
    Holds: 10,
    freeFoot: 7,
    overrides: {
      9: {
        Jumps: "Recommended",
        vocalFocus: 0,
        Streams: 4,
        maxRun: 3.5,
        minRecovery: 1,
      },
    },
  };
  const style = "Easy freezes";
  async function download(id) {
    const ready = page.waitForEvent("download");
    await click(id);
    const file = await ready;
    return {
      name: file.suggestedFilename(),
      buffer: await readFile(await file.path()),
      mimeType: "application/json",
    };
  }
  async function project() {
    return JSON.parse((await download("save-project")).buffer.toString());
  }
  async function openSong(path) {
    await page.reload();
    await el("quiet").check();
    await el("file").setInputFiles(path);
    await el("track").waitFor();
    if (await el("generate").isVisible()) await click("generate");
    await el("generated").waitFor();
    await click("back");
  }
  await page.setViewportSize({ width: 1120, height: 850 });
  await openSong(fixture);
  await click("back");
  await el('available input[value="9"]').check();
  const originalCharts = (await project()).accepted.charts;
  await click("back");
  await click("customize");
  const scope = name => el("custom").getByRole("button", { name, exact: true });
  assert.equal(await scope("Only 9").getAttribute("aria-pressed"), "true");
  await el("pattern-scope").selectOption("8");
  assert.equal(await scope("Only 8").getAttribute("aria-pressed"), "true");
  await scope("All selected levels").click();
  assert.equal(await el("pattern-scope").inputValue(), "0");
  await scope("Only 8").click();
  assert.equal(await el("pattern-scope").inputValue(), "8");
  await el("pattern-scope").selectOption("9");
  const nine = el('requested input[value="9"]');
  await nine.uncheck();
  await nine.check();
  assert.equal(await scope("Only 9").getAttribute("aria-pressed"), "true");
  assert(await el("generated").isVisible());
  assert(await el("wave").isHidden());
  await el("pattern-Jumps").press("Home");
  assert.match(await el("impact").innerText(), /changes to 9 before/);
  for (const width of [390, 1366]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 768 });
    await el("pattern-Streams").evaluate(e => e.scrollIntoView({ block: "center" }));
    for (const id of ["generated", "impact", "generate"]) {
      assert(await el(id).evaluate(e => {
        const r = e.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight && r.height > 0;
      }), id + " should stay in view at " + width);
    }
  }
  await click("generate");
  assert.equal(await el("set-label").innerText(), "Review new steps for 9.");
  await click("keep-set");
  const kept = (await project()).accepted.charts;
  assert.deepEqual(kept.filter(c => c.meter !== 9), originalCharts.filter(c => c.meter !== 9));
  const notes = kept.find(c => c.meter === 9).notes;
  assert.equal(new Set(notes.map(n => n.beat)).size, notes.length);
  assert.notDeepEqual(notes, originalCharts.find(c => c.meter === 9).notes);
  await click("undo-set");
  await click("back");
  await click("customize");
  await scope("All selected levels").click();
  await el("pattern-Jumps").press("Home");
  await click("generate");
  assert.match(await el("set-label").innerText(), /7, 8, 9, 10/);
  await click("revert");
  assert.deepEqual((await project()).accepted.charts, originalCharts);
  await page.setViewportSize({ width: 1120, height: 850 });
  await openSong(fixture);
  await el("follow").uncheck();
  await el("pattern-scope").selectOption("0");
  await el("pattern-Jumps").press("Home");
  await el("pattern-Holds").press("End");
  await el("pattern-freeFoot").fill("7");
  await el("pattern-scope").selectOption("9");
  await el("pattern-list")
    .getByRole("button", { name: "Auto for Jumps" })
    .click();
  await el("pattern-vocalFocus").fill("0");
  await el("pattern-Streams").fill("4");
  await el("pattern-list")
    .getByRole("button", { name: /Stamina/ })
    .click();
  await el("pattern-maxRun").fill("3.5");
  await el("pattern-minRecovery").press("Enter");
  const toggle = el("pattern-settings").getByRole("button", { name: "Customize", exact: true });
  assert(await toggle.isVisible());
  assert.equal(await toggle.getAttribute("aria-expanded"), "true");
  const impact = await el("impact").innerText();
  await toggle.press("Enter");
  assert(await el("custom").isHidden());
  assert(await el("pattern-settings .custom-active").isVisible());
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  assert.equal(await el("follow").isChecked(), false);
  assert.equal(await el("impact").innerText(), impact);
  assert.deepEqual((await project()).draft.prefs, settings);
  await toggle.press("Space");
  assert.equal(await el("pattern-scope").inputValue(), "9");
  assert(await el("pattern-maxRun").isVisible());
  assert.equal(await el("pattern-maxRun").inputValue(), "3.5");
  await click("styles");
  await styleButton("new");
  await el("preset-name").fill(style);
  await el("preset-name").press("Enter");
  await el("preset-list").waitFor();
  assert.equal(await el("preset-list").inputValue(), style);
  await page.reload();
  await click("song-packs");
  await el("batch-options").locator("summary").click();
  await click("pack-styles");
  const exported = await download("preset-export");
  assert.equal(exported.name, style + ".ddrstyle.json");
  const data = JSON.parse(exported.buffer.toString());
  assert.deepEqual(data.prefs, settings);
  assert.equal(data.follow, false);
  await styleButton("copy");
  await styleButton("confirm");
  await styleButton("rename");
  await el("preset-name").fill("  EASY FREEZES ");
  await styleButton("confirm");
  assert.match(await el("preset-error").innerText(), /already/);
  await el("preset-name").fill("Backup");
  await styleButton("confirm");
  assert.equal(await el("preset-list").inputValue(), "Backup");
  await styleButton("update");
  assert.match(await el("preset-changes").innerText(), /10 → Auto/);
  await styleButton("confirm");
  assert.equal(
    JSON.parse((await download("preset-export")).buffer).follow,
    true,
  );
  await styleButton("delete");
  await styleButton("confirm");
  assert.equal(await el("preset-list").inputValue(), style);
  await styleButton("apply");
  assert.equal(await el("pack-pattern-Jumps").inputValue(), "0");
  await el("pack-pattern-scope").selectOption("9");
  assert.equal(await el("pack-pattern-vocalFocus").inputValue(), "0");
  assert.equal(await el("pack-pattern-maxRun").inputValue(), "3.5");
  await click("pack-customize");
  assert(await el("pack-custom").isHidden());
  assert.equal(await el("pack-follow").isChecked(), false);
  await el("pack-name").fill("Presets check");
  await el("pack-mp3s").setInputFiles(fixture);
  await el("pack-cancel").waitFor({ state: "hidden" });
  await click("pack-styles");
  await styleButton("delete");
  await styleButton("confirm");
  await styleButton("close");
  await el("pack-follow").check();
  const pack = JSON.parse((await download("save-pack")).buffer);
  assert.deepEqual(pack.entries[0].project.accepted.prefs, settings);

  // Re-import in a fresh context on the second song. No access to the previous library.
  const other = await page
    .context()
    .browser()
    .newPage({
      viewport: { width: 375, height: 810 },
      serviceWorkers: "block",
    });
  const original = page;
  const errors = [];
  other.on("pageerror", (error) => errors.push(error.message));
  await other.route("**/*", (route) => {
    if (
      new URL(route.request().url()).origin === new URL(original.url()).origin
    )
      return route.continue();
    errors.push("Unexpected network request");
    return route.abort();
  });
  page = other;
  try {
    await page.goto(original.url());

    await openSong(process.env.DDR_TEST_TRACK ?? fixture);
    const before = await project();
    await click("styles");
    assert(await el("preset-empty").isVisible());
    assert.equal(await el("preset-list").inputValue(), "Stamina");
    await el("preset-list").selectOption("Crossover Practice");
    assert(await el("preset-delete").isHidden());
    assert.match(await el("preset-description").innerText(), /meter 7/);
    assert.equal(
      JSON.parse((await download("preset-export")).buffer).prefs.Crossovers,
      10,
    );
    const load = async (input) => {
      const event = page.waitForEvent("filechooser");
      await styleButton("import");
      await (await event).setFiles(input);
    };
    await load({ ...exported, buffer: Buffer.from("{") });
    await el("preset-error").waitFor();
    assert.match(await el("preset-error").innerText(), /JSON/);
    await load(exported);
    await el("preset-name").waitFor();
    assert.match(await el("preset-summary").innerText(), /7, 8, 9, 10/);
    assert.match(
      await el("preset-changes").innerText(),
      /Meter 9 · Maximum fast run/,
    );
    await styleButton("confirm");
    await load(exported);
    await styleButton("confirm");
    assert.match(await el("preset-error").innerText(), /already/);
    await styleButton("cancel");
    assert.equal(await el("preset-list").locator("option").count(), 5);
    assert(await el("follow").isChecked());
    assert(
      await page
        .locator(".presets")
        .evaluate((d) => d.scrollWidth <= d.clientWidth),
    );
    await page
      .locator(".presets")
      .screenshot({ path: "test-results/styles-mobile.png" });
    await styleButton("apply");
    const applied = await project();
    assert.deepEqual(applied.draft.prefs, settings);
    assert.deepEqual(applied.accepted, before.accepted);
    assert.deepEqual(applied.draft, { ...before.draft, prefs: settings });
    assert.deepEqual(applied.source, before.source);
    await el("pattern-settings")
      .getByRole("button", { name: "Undo style" })
      .click();
    assert.deepEqual((await project()).draft, before.draft);
    await click("styles");
    await styleButton("apply");
    await click("styles");
    await styleButton("new");
    await el("preset-name").fill("Shared only");
    await el("preset-overrides").uncheck();
    await styleButton("confirm");
    const shared = JSON.parse((await download("preset-export")).buffer);
    assert.deepEqual(shared.prefs, { Jumps: 0, Holds: 10, freeFoot: 7 });
    await styleButton("close");
    await click("cancel-settings");
    assert.deepEqual((await project()).accepted, before.accepted);

    // Both a blocked storage read and a quota failure must leave file transfer usable.
    for (const failure of ["getItem", "setItem"]) {
      await page.reload();
      await page.evaluate((key) => {
        const original = Storage.prototype[key];
        Storage.prototype[key] = function (k, ...args) {
          if (k.startsWith("ddr.generationStyles"))
            throw new Error("Storage unavailable");
          return original.call(this, k, ...args);
        };
      }, failure);
      await click("song-packs");
      await el("batch-options").locator("summary").click();
      await click("pack-styles");
      await load(exported);
      await el("preset-name").fill("Portable");
      await styleButton("confirm");
      assert.match(await el("preset-storage").innerText(), /tab only/);
      assert.deepEqual(
        JSON.parse((await download("preset-export")).buffer).prefs,
        settings,
      );
      await styleButton("apply");
      assert.equal(await el("pack-pattern-Holds").inputValue(), "10");
    }
    assert.deepEqual(errors, []);
    console.log(
      "Styles passed for song and pack, refresh, update, private transfer, preview, undo and blocked storage.",
    );
  } finally {
    await other.close();
  }
}
