import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readZip } from "../app/src/readZip.ts";
import { unzipSync } from "fflate";

export async function testVisuals(page) {
  await page.reload();
  await page.setViewportSize({ width: 1120, height: 840 });
  const el = (s) => page.locator(s);
  const download = async (selector) => {
    const ready = page.waitForEvent("download", { timeout: 6000 });
    await el(selector).click();
    return readFile(await (await ready).path());
  };
  // Make our own short, silent clip entirely in the test browser.
  const media = await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 320;
    c.height = 180;
    const g = c.getContext("2d");
    const stream = c.captureStream(15);
    const record = new MediaRecorder(stream, { mimeType: "video/webm" });
    const chunks = [];
    record.ondataavailable = (e) => chunks.push(e.data);
    const done = new Promise((resolve) => (record.onstop = resolve));
    record.start();
    for (let i = 0; i < 15; i++) {
      g.fillStyle = "#225c7a";
      g.fillRect(0, 0, 320, 180);
      g.fillStyle = "#f6ce83";
      g.fillRect(i * 10, 40, 50, 30);
      await new Promise((resolve) => setTimeout(resolve, 75));
    }
    record.stop();
    await done;
    stream.getTracks().forEach((t) => t.stop());
    return {
      photo: c.toDataURL().split(",")[1],
      clip: Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer())),
    };
  });
  const image = {
    name: "art.png",
    mimeType: "image/png",
    buffer: Buffer.from(media.photo, "base64"),
  };
  const movie = {
    name: "clip.webm",
    mimeType: "video/webm",
    buffer: Buffer.from(media.clip),
  };
  const choose = async (key, item) => {
    await el("#visual-" + key).setInputFiles(item);
    await el(
      '#visuals button[aria-label="Replace ' +
        (key === "movie" ? "video" : key) +
        '"]',
    ).waitFor({ timeout: 5000 });
  };
  await el("#generate-demo").click();
  await el("#generated").waitFor();
  await el("#visuals summary").click();
  await choose("banner", image);
  await choose("background", image);
  await choose("movie", movie);
  await el("#position").fill("4");
  await el("#movie-here").click();
  await el("#movie-end").fill("4.9");
  await el("#movie-end").press("Tab");
  assert.equal(+(await el("#movie-start").inputValue()), 4);
  await el("#position").fill("3");
  assert.ok(await el("#editor video").isHidden());
  await el("#position").fill("4.2");
  await page.waitForFunction(
    () => document.querySelector("#editor video")?.readyState >= 2,
    null,
    { timeout: 5000 },
  );
  assert.ok(
    await el("#editor video").evaluate(
      (v) => !v.hidden && v.muted && Math.abs(v.currentTime - 0.2) < 0.1,
    ),
  );
  await el("#quiet").check();
  await el("#listen").click();
  await page.waitForFunction(
    () => {
      const v = document.querySelector("#editor video");
      return !v.paused && v.currentTime > 0.25;
    },
    null,
    { timeout: 4000 },
  );
  await el("#listen").click();
  assert.ok(await el("#editor video").evaluate((v) => v.paused));
  await el("#position").fill("5");
  assert.ok(await el("#editor video").isHidden());
  await page.setViewportSize({ width: 375, height: 800 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1120, height: 840 });
  const project = await download("#save-project");
  const archive = await download("#save-chart");
  const song = readZip(archive);
  assert.equal(song.visuals.start, 4);
  assert.equal(song.visuals.end, 4.9);
  assert.deepEqual(
    Buffer.from(await song.visuals.movie.file.arrayBuffer()),
    movie.buffer,
  );
  await el("#add-to-pack").click();
  await el("#pack-name").fill("Media");
  const pack = await download("#save-pack");
  await el("#pack-file").setInputFiles({
    name: "Media.ddrpack.json",
    mimeType: "application/json",
    buffer: pack,
  });
  await el("#pack-relink").waitFor();
  await el("#pack-links").setInputFiles([
    image,
    movie,
    {
      name: "song.mp3",
      mimeType: "audio/mpeg",
      buffer: await readFile("app/public/audio/signal-relay.mp3"),
    },
  ]);
  await el("#pack-relink").waitFor({ state: "hidden" });
  const packed = unzipSync(await download("#download-pack"));
  assert.deepEqual(
    Buffer.from(packed["Media/Signal Relay/movie.webm"]),
    movie.buffer,
  );
  await page.reload();
  await el("#zip").setInputFiles({
    name: "song.zip",
    mimeType: "application/zip",
    buffer: archive,
  });
  await el("#preview .song-banner").waitFor();
  await el("#seek").fill("4.1");
  assert.ok(await el("#preview video").isVisible());
  await el("#demo").click();
  assert.equal(await el("video").count(), 0);
  await el("#project-file").setInputFiles({
    name: "demo.ddr.json",
    mimeType: "application/json",
    buffer: project,
  });
  await el("#generated").waitFor();
  assert.match(await el("#visuals summary").textContent(), /Reconnect/);
  await el("#visual-banner").setInputFiles({
    ...image,
    buffer: Buffer.from("bad"),
  });
  await el("#visuals [role=status]")
    .getByText(/readable PNG/)
    .waitFor();
  await choose("banner", image);
  await choose("background", image);
  await el('#visuals button[aria-label="Remove video"]').click();
  const still = readZip(await download("#save-chart"));
  assert.equal(still.visuals.movie, undefined);
  assert.ok(still.visuals.banner.file);
  console.log(
    "Pictures and video passed export, timing, pack relink, ZIP preview, project reopen and removal.",
  );
}
