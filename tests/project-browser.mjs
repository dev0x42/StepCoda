import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readZip } from "../app/src/readZip.ts";
import { readProject } from "../app/src/project.ts";
import { timeAtBeat } from "../app/src/song.ts";
import { strFromU8, unzipSync } from "fflate";

export async function testProject(page, track) {
  const fixture = !track;
  const path = track ?? "app/public/audio/signal-relay.mp3";
  const audio = await readFile(path);
  const find = (selector) => page.locator(selector);
  const press = (key) => page.keyboard.press(key);
  const focus = async (selector) =>
    assert.ok(
      await find(selector).evaluate((e) => e === document.activeElement),
      selector + " should have focus",
    );
  async function open(selector, file) {
    const event = page.waitForEvent("filechooser");
    await find(selector).press("Enter");
    await (await event).setFiles(file);
  }
  async function download(selector) {
    const ready = page.waitForEvent("download");
    await find(selector).press("Enter");
    return await ready;
  }
  async function save(saveAs) {
    const file = await download("#save-project");
    const buffer = await readFile(await file.path());
    if (saveAs) await file.saveAs(saveAs);
    return {
      name: file.suggestedFilename(),
      buffer,
      mimeType: "application/json",
    };
  }
  async function exported(project, saveAs) {
    const file = await download("#save-chart");
    if (saveAs) await file.saveAs(saveAs);
    const bytes = await readFile(await file.path());
    const pack = readZip(bytes);
    assert.deepEqual(pack.timing, project.accepted.grid);
    assert.deepEqual(
      pack.charts,
      project.accepted.charts.map(({ meter, notes }) => ({
        meter,
        notes: notes
          .map(({ foot, ...step }) => step)
          .sort((a, b) => a.beat - b.beat || a.lane - b.lane),
      })),
    );
    const files = unzipSync(bytes);
    return strFromU8(
      files[Object.keys(files).find((name) => name.endsWith(".ssc"))],
    );
  }
  await page.reload();
  await find("#quiet").check();
  await open("#choose", path);
  await find("#track").waitFor();
  await focus("#track");
  if (fixture) {
    await press("Tab");
    await focus("#metadata summary");
    await press("Enter");
    await press("Tab");
    await focus("#song-title");
    await find("#song-title").fill("Review - Mix");
    await press("Tab");
    await find("#song-artist").fill("Artist #1;");
    await find("#back").press("Enter");
    await focus("#requested label:first-child input");
    await find("#work-timing").press("Enter");
    await find("#position").fill("4.55");
    await find("#pin").press("Enter");
    await find("#follow").press("Space");
    await press("Tab");
    await focus("#pattern-scope");
    await find("#pattern-scope").selectOption("0");
    await find("#pattern-Jumps").press("Home");
    assert.equal(await find("#pattern-Jumps").inputValue(), "0");
    await find("#generate").press("Enter");
    await focus("#keep-set");
    assert.ok(await find("#save-project").isDisabled());
    await press("Enter");
    await focus("#available input:checked");
    await press("ArrowRight");
    await press("ArrowRight");
    await find("#reroll").press("Enter");
    await focus("#reroll");
    assert.ok(await find("#save-project").isEnabled());
    await press("Escape");
    await focus("#reroll");
    await press("Tab");
    await focus("#undo-chart");
  } else {
    if (await find("#generate").isVisible())
      await find("#generate").press("Enter");
    await find('#available input[value="9"]').check();
  }
  assert.equal(await find("#view").innerText(), "Edit · Meter 9");
  await find("#position").fill(fixture ? "8" : "34");
  const alive = path.endsWith("Alive (Nightmare) - Kid Cudi.mp3");
  const estimate = await find("#difficulty strong").innerText();
  const file = await save(
    fixture
      ? "test-results/Review - Mix.ddr.json"
      : alive
        ? "test-results/Alive.ddr.json"
        : undefined,
  );
  const project = readProject(file.buffer.toString());
  const expected = await exported(
    project,
    fixture ? "test-results/Review - Mix.zip" : undefined,
  );
  if (fixture) {
    assert.equal(file.name, "Review - Mix.ddr.json");
    assert.match(expected, /#TITLE:Review - Mix;\n#ARTIST:Artist 1;/);
    assert.equal(project.accepted.charts.find((c) => c.meter === 9).seed, 1);
    assert.equal(project.accepted.prefs.Jumps, 0);
    assert.equal(project.accepted.settings.pins[0].beat, 8);
    const practice = find("#editor [data-mode=Play]");
    await practice.press("Space");
    const offset = find("#editor .practice input[type=number]");
    await offset.fill("85");
    await press("Tab");
    await find("#listen").press("Enter");
    await page.waitForFunction(
      () => +document.querySelector("#position").value > 8.15,
    );
    await find("#song-title").focus();
    await find("#song-title").evaluate((el) => el.setSelectionRange(12, 12));
    await press("ArrowLeft");
    assert.equal(
      await find("#song-title").evaluate((el) => el.selectionStart),
      11,
    );
    await find("#listen").press("Enter");
    assert.equal(await exported(project), expected);
  }
  await page.reload();
  await find("#quiet").check();
  if (fixture) {
    await open("#choose", path);
    await find("#track").waitFor();
    await open("#open-project", { ...file, buffer: Buffer.from("{}") });
    await find("#failure:not(:empty)").waitFor();
    await open("#open-project", file);
    await find("#match").waitFor();
    await find("#dismiss").press("Enter");
    await focus("#open-project");
    assert.equal(await find("#view").innerText(), "Edit · Meter 7");
  }
  await open("#open-project", file);
  await find("#match").waitFor();
  await focus("#match");
  if (fixture) {
    await page.setViewportSize({ width: 375, height: 800 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    );
    await page.setViewportSize({ width: 1120, height: 850 });
    const wrong = Buffer.from(audio);
    wrong[wrong.length - 1] ^= 1;
    await open("#match", {
      name: project.source.name,
      mimeType: "audio/mpeg",
      buffer: wrong,
    });
    await find("#failure:not(:empty)").waitFor();
    assert.match(await find("#failure").innerText(), /doesn’t match/);
    assert.ok(await find("#relink").isVisible());
    assert.equal(await find("#view").innerText(), "Edit · Meter 7");
    await focus("#match");
  }
  await open("#match", {
    name: "renamed.mp3",
    mimeType: "audio/mpeg",
    buffer: audio,
  });
  await find("#relink").waitFor({ state: "hidden" });
  await focus("#track");
  assert.match(await find("#source-label").innerText(), /renamed.mp3/);
  assert.equal(await find("#song-title").inputValue(), project.metadata.title);
  assert.equal(
    await find("#song-artist").inputValue(),
    project.metadata.artist,
  );
  assert.equal(await find("#view").innerText(), "Edit · Meter 9");
  assert.equal(+(await find("#position").inputValue()), project.position);
  assert.equal(await find("#difficulty strong").innerText(), estimate);
  await find("#difficulty summary").click();
  const passage = find("#difficulty button").first();
  const [minutes, seconds] = (await passage.innerText()).split(":").map(Number);
  await passage.click();
  assert.ok(
    Math.abs(
      +(await find("#position").inputValue()) -
        Math.max(0, minutes * 60 + seconds - 1),
    ) < 1,
  );
  await find("#difficulty summary").click();
  await find("#position").fill(String(project.position));
  assert.deepEqual(
    readProject((await save()).buffer.toString()).accepted,
    project.accepted,
  );
  assert.equal(await exported(project), expected);
  const hold = project.accepted.charts
    .find((c) => c.meter === 9)
    .notes.find((n) => n.endBeat);
  if (hold) {
    const time = timeAtBeat(
      project.accepted.grid,
      (hold.beat + hold.endBeat) / 2,
    );
    await find("#position").fill(time.toFixed(3));
    await find("#editor [data-mode=Play]").click();
    await find("#listen").press("Enter");
    await page.waitForFunction(
      (t) => +document.querySelector("#position").value > t + 0.05,
      time,
    );
    await find("#listen").press("Enter");
    assert.match(await find("#editor .judgement").innerText(), /0 missed/);
  }
  if (fixture) {
    await find("#back").press("Enter");
    assert.equal(await find("#pattern-Jumps").inputValue(), "0");
    await find("#work-timing").press("Enter");
    assert.match(await find("#sections").innerText(), /Pinned 8/);
    await find("#later").press("Enter");
    await find("#requested input").first().press("Space");
    const draft = await save();
    await open("#open-project", draft);
    await find("#match").waitFor();
    await open("#match", path);
    await find("#relink").waitFor({ state: "hidden" });
    assert.ok(await find("#requested input").first().isChecked());
    assert.match(await find("#sections").innerText(), /4.560/);
    await find("#cancel-settings").press("Enter");
    assert.equal(await exported(project), expected);
  } else if (alive) assert.ok(hold);
  console.log(
    "Project round trip",
    file.name,
    project.accepted.charts.map((c) => c.notes.length),
    "arrows",
  );
}
