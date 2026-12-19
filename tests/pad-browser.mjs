import assert from "node:assert/strict";

export async function testPad(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 1120, height: 900 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(6000);
  try {
    const el = selector => page.locator("#preview " + selector);
    const key = name => el(".panels").getByRole("button", { name: "Map " + name });
    const play = () => el("#play").click();
    const playMode = async () => {
      await page.waitForFunction(() => document.querySelector("audio").readyState >= 2);
      await el("[data-mode=Play]").click();
      await el(".pad summary").click();
    };
    await page.goto(origin);
    await page.locator("#quiet").check();
    await playMode();
    await key("Left").click();
    await page.keyboard.press("b");
    assert.match(await key("Left").innerText(), /KeyB/);
    await page.keyboard.down("b");
    await page.keyboard.down("ArrowRight");
    assert.equal(await el('.panels [data-down="true"]').count(), 2);
    await page.keyboard.up("b");
    await page.keyboard.up("ArrowRight");
    assert.equal(await el('.panels [data-down="true"]').count(), 0);
    await page.reload();
    await playMode();
    assert.match(await key("Left").innerText(), /KeyB/);
    await play();
    await page.waitForFunction(() => document.querySelector("audio").currentTime >= 0.47);
    await page.keyboard.press("b");
    await play();
    assert.match(await el(".judgement").innerText(), /1 hit/);
    assert.match(await el(".passages .notes").innerText(), /\(0\)/);
    await el(".defaults").click();
    assert.match(await key("Left").innerText(), /ArrowLeft/);

    await page.evaluate(() => {
      window.mockPad = {
        id: "Practice pad", connected: true, index: 0, axes: [0],
        buttons: Array.from({length:16}, () => ({ pressed:false, value:0 })),
      };
      Object.defineProperty(navigator, "getGamepads", { value: () => [window.mockPad] });
    });
    await el(".pad select").selectOption("0");
    const press = (...buttons) => page.evaluate(list => {
      window.mockPad.buttons.forEach((b,i) => b.pressed = list.includes(i));
    }, buttons);
    const count = n => page.waitForFunction(expected =>
      document.querySelectorAll('#preview .panels [data-down="true"]').length === expected, n);
    await press(14, 15);
    await count(2);
    await press();
    await count(0);
    await key("Up").click();
    await page.evaluate(() => window.mockPad.axes[0] = -1);
    await key("Up").filter({ hasText: /Axis 0/ }).waitFor();
    await page.evaluate(() => window.mockPad.axes[0] = 0);
    await el("#seek").fill("8.25");
    await play();
    await page.waitForFunction(() => document.querySelector("audio").currentTime >= 8.47);
    await press(14, 15);
    await el(".judgement").filter({ hasText: /2 hit/ }).waitFor();
    await press();
    await count(0);
    await play();
    await el("#seek").fill("3.7");
    await play();
    await page.waitForFunction(() => document.querySelector("audio").currentTime >= 3.96);
    await press(14);
    await page.waitForFunction(() => document.querySelector("audio").currentTime >= 4.46);
    await page.evaluate(() => window.mockPad.axes[0] = -1);
    await count(2);
    await page.evaluate(() => window.mockPad.axes[0] = 0);
    await count(1);
    await el(".judgement").filter({ hasText: /2 hit.*0 missed/ }).waitFor();
    await page.evaluate(() => window.mockPad.connected = false);
    await el(".connection").filter({ hasText: /disconnected/ }).waitFor();
    assert(await page.locator("audio").evaluate(a => a.paused));
    await count(0);
    await page.evaluate(() => {
      window.mockPad.index = 1;
      window.mockPad.connected = true;
    });
    await el(".connection").filter({ hasText: /together/ }).waitFor();
    assert.equal(await el(".pad select").inputValue(), "1");
    assert.equal(await el('[data-down=true]').count(), 0);
    await press();
    await page.waitForFunction(() => !window.mockPad.buttons[14].pressed);
    await press(15);
    await count(1);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await count(0);
    await press();
    const offset = el(".practice input[type=number]");
    const trial = el(".calibration");
    await trial.getByText("Calibrate input").click();
    await page.evaluate(() => {
      const pulse = document.querySelector("#preview .calibration strong");
      const observer = new MutationObserver(() => {
        if (!pulse.textContent.startsWith("Tap")) return;
        const panel = window.mockPad.buttons[15];
        setTimeout(() => panel.pressed = true, 55);
        setTimeout(() => panel.pressed = false, 145);
        if (pulse.textContent.includes("8 / 8")) observer.disconnect();
      });
      observer.observe(pulse, { childList:true });
    });
    await trial.getByText("Apply offset").waitFor({timeout:10000});
    assert.equal(await offset.inputValue(), "0");
    await trial.getByText("Apply offset").click();
    const applied = Number(await offset.inputValue());
    assert(applied > 25 && applied < 150);
    await el(".pad select").selectOption("keyboard");
    assert.equal(await offset.inputValue(), "0");
    await el(".pad select").selectOption("1");
    assert.equal(Number(await offset.inputValue()), applied);
    await el(".pad select").selectOption("keyboard");
    await el("#seek").fill("8.5");
    await el(".mark-start").click();
    await el("#seek").fill("8.9");
    await el(".mark-end").click();
    await el(".passages .loop").click();
    await page.waitForFunction(() => document.querySelector("audio").currentTime >= 8.47);
    await page.keyboard.press("ArrowLeft");
    await el(".lane-results span").last().filter({hasText:"Miss"}).waitFor();
    const pass = el(".pass-result");
    await pass.filter({hasText:"Pass 1 · 1/2 hit"}).waitFor();
    await el(".practice").getByText("Retry").click();
    await pass.filter({hasText:"Pass 2 · 0/2 hit"}).waitFor();
    assert.match(await pass.innerText(), /Best 1/);
    await play();
    await el(".judgement").screenshot({path:"test-results/pad-pass.png"});
    await el(".passages .clear").click();
    assert.equal(await pass.innerText(), "");
    await el(".pad select").selectOption("1");
    await trial.getByText("Calibrate input").click();
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    assert(await trial.getByText("Calibrate input").isVisible());
    assert.equal(Number(await offset.inputValue()), applied);
    await page.setViewportSize({ width: 375, height: 800 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await el(".practice").screenshot({path:"test-results/pad-mobile.png"});
    assert.deepEqual(errors, []);
    console.log("Mapped keyboard, simultaneous panels, axis tap during hold, disconnect, reconnect and blur passed.");
  } finally {
    await page.close();
  }
}
