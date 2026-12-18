import { packSong } from "../app/src/export.ts";
import { charts, song } from "../app/src/song.ts";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import { readRatings } from "../app/src/ratings.ts";

export async function testRatings(page) {
  const find = selector => page.locator(selector);
  const click = selector => find(selector).click();
  const bar = "#preview-difficulty-ratings";
  const form = "#rate-chart";
  const settings = "#rating-profile";
  const download = async selector => {
    const event = page.waitForEvent("download");
    await click(selector);
    return readFile(await (await event).path());
  };
  await page.reload();
  await click(bar+" .profile");
  await find(settings+" input").uncheck();
  await click(settings+" .close");
  assert.equal(await find("#preview-difficulty").textContent(),"");
  await click(bar+" .rate");
  await page.setViewportSize({width:375,height:800});
  assert(await find(form).evaluate(d=>d.scrollWidth<=d.clientWidth));
  await find(form).screenshot({path:"test-results/phase-16-rating.png"});
  await page.setViewportSize({width:1120,height:850});
  await click(form+" .cancel");
  assert(await find("#preview-difficulty").isHidden());
  const speed = find("#preview .speed input[type=number]");
  await speed.fill("110");
  await speed.press("Tab");
  await find("#preview .speed output").filter({hasText:"132 BPM"}).waitFor();
  assert.doesNotMatch(await find("#preview .speed output").innerText(),/Est/);
  await click(bar+" .rate");
  assert(await find(form+" .save").isDisabled());
  await click(form+" .cancel");
  await click("#preview .speed button");
  await click(bar+" .reveal");
  assert.match(await find("#preview-difficulty strong").innerText(),/Estimated 4.1/);
  await click('#meters input[value="5"]');
  assert.equal(await find("#preview-difficulty").textContent(),"");
  const rate = async (root,value) => {
    await click(root+" .rate");
    await find(form+" input[type=number]").fill(String(value));
    await find(form+" input[value=technique]").check();
    await find(form+" input[value=stamina]").check();
    await click(form+" .save");
    await find(form).waitFor({state:"hidden"});
  };
  await rate(bar,5.5);
  assert.match(await find("#preview-difficulty summary").innerText(),/Reference only · 0 of 3/);
  await page.reload();
  await click(bar+" .profile");
  assert.match(await find(settings+" .classic").innerText(),/1 chart · 1 recording/);
  await click(settings+" .close");
  await click("#generate-demo");
  await find("#generated").waitFor();
  const snap = async () => {
    const project = JSON.parse(await download("#save-project"));
    const zip = unzipSync(await download("#save-chart"));
    await click("#share-chart");
    const shared = unzipSync(await download("#share-review .confirm"));
    return { project, zip, shared };
  };
  const before = await snap();
  await rate("#difficulty-ratings",8.2);
  assert.deepEqual(await snap(),before);
  await click("#difficulty-ratings .profile");
  const ratings = readRatings(String(await download(settings+" .export")));
  assert.equal(ratings.length,2);
  assert.deepEqual(ratings[0].challenges,["stamina","technique"]);
  assert.equal(ratings[1].rating,8.2);
  assert.equal(ratings[0].song,ratings[1].song);
  await click(settings+" .reset");
  await click(settings+" .keep");
  assert.match(await find(settings+" .classic").innerText(),/2 charts · 1 recording/);
  await click(settings+" .reset");
  await click(settings+" .erase");
  assert(await find(settings+" .export").isDisabled());
  await click(settings+" .close");
  assert.deepEqual(await snap(),before);
  await click("#demo");
  const demo = await readFile("app/public/audio/signal-relay.mp3");
  const open = async (i, scale) => {
    const title = scale + " recording " + i;
    const bytes = Buffer.concat([demo, Buffer.from([i])]);
    const archive = packSong([{...charts[0],scale}],bytes,{...song,title});
    await find("#zip").setInputFiles({
      name: "example.zip",mimeType:"application/zip",buffer:Buffer.from(archive),
    });
    await find("#preview-title").filter({hasText:title}).waitFor();
  };
  for (const scale of ["classic","modern"]) {
    for (const i of [1,2,3]) {
      await open(i,scale);
      await rate(bar,scale==="classic"?5.1:3);
      await find("#preview-difficulty .personal").filter({hasText:(i-1)+" of 3"}).waitFor();
    }
    await open(4,scale);
    await click(bar+" .reveal");
    await find("#preview-difficulty strong").filter({hasText:"Personal"}).waitFor();
    const summary = await find("#preview-difficulty summary").innerText();
    assert.match(summary,/Limited confidence/);
    if (scale==="classic") assert.match(summary,/Reference 4.1 · Personal\s4.6/);
    else assert.match(summary,/other Modern recordings/);
    await find("#preview-difficulty").screenshot({path:"test-results/phase-16-"+scale+".png"});
  }
  await open(4,"classic");
  await rate(bar,5.1);
  await click(bar+" .profile");
  await click(settings+" summary");
  await find(settings+" .classic-error").filter({hasText:"Reference 1.00 · Personal 0.50"}).waitFor();
  assert.match(await find(settings+" .modern-error").innerText(),/at least 4/);
  await click(settings+" .close");
  await click("#demo");
  await click(bar+" .reveal");
  assert.match(await find("#preview-difficulty strong").innerText(),/Personal\s4.7/);
  await click(bar+" .profile");
  await click(settings+" .reset");
  await click(settings+" .erase");
  await click(settings+" .close");
  assert.equal(await find("#preview-difficulty strong").innerText(),"Target 4 · Estimated 4.1");
  await page.reload();
  await click(bar+" .profile");
  assert(await find(settings+" .export").isDisabled());
  await click(settings+" .close");
  console.log("Blind pad rating, original speed, persistence, profile export, reset and independent song files passed.");
}
