import { arrows, bind, contacts, directions, dpad, offsetMs, validMapping } from "./pad.ts";
import type { Lane } from "./song.ts";
import { calibration } from "./calibration.ts";
import "./pad.css";

interface Host {
  active: () => boolean;
  playing: () => boolean;
  interrupt: () => void;
  input: (lane: Lane, down: boolean) => void;
}

const session = new Map<string, { mapping: string[]; offset: number }>();

export function padControls(parent: HTMLElement, host: Host) {
  const panel = document.createElement("details");
  panel.className = "pad";
  panel.innerHTML = `
    <summary>Pad setup · Keyboard</summary>
    <label>Input <select></select></label>
    <p class="connection"></p>
    <div class="panels"></div>
    <p class="test" role="status"></p>
    <div class="pad-actions">
      <button class="defaults">Reset mapping</button>
      <button class="cancel-map" hidden>Cancel mapping</button>
    </div>`;
  parent.append(panel);
  const select = panel.querySelector("select")!;
  const summary = panel.querySelector("summary")!;
  const connection = panel.querySelector(".connection")!;
  const message = panel.querySelector(".test")!;
  const reset = panel.querySelector<HTMLButtonElement>(".defaults")!;
  const cancel = panel.querySelector<HTMLButtonElement>(".cancel-map")!;
  const offset = parent.querySelector<HTMLInputElement>("input[type=number]")!;
  const events = new AbortController();
  const { signal } = events;
  let pad: { id: string; index: number } | undefined;
  let connected = true;
  let mapping = arrows;
  let previous: Set<string> | undefined;
  let learning: Lane | undefined;
  let frame = 0;
  const down = new Set<string>();
  const profile = () => "stepcoda.input.v1." + (pad ? "pad." + pad.id : "keyboard");
  const calibrate = calibration(panel, host.interrupt, (ms) => {
    offset.valueAsNumber = ms;
    save();
  });
  const tiles = directions.map((name, i) => {
    const tile = document.createElement("button");
    tile.innerHTML = "<strong>" + ["←","↓","↑","→"][i] + "</strong>" + name + "<span></span>";
    tile.setAttribute("aria-label", "Map " + name);
    tile.onclick = () => {
      host.interrupt();
      clear();
      learning = i as Lane;
      poll();
      paint();
    };
    panel.querySelector(".panels")!.append(tile);
    return tile;
  });
  function paint() {
    calibrate.start.disabled = !connected;
    tiles.forEach((tile, i) => {
      const code = mapping[i];
      tile.disabled = !connected;
      tile.dataset.down = String(down.has(code));
      tile.setAttribute("aria-pressed", String(i === learning));
      tile.querySelector("span")!.textContent = i === learning ? "Listening…" : code;
    });
    cancel.hidden = learning === undefined;
    message.textContent = learning !== undefined
      ? "Press the " + directions[learning] + " panel. A shared control swaps directions."
      : down.size ? "Pressed · " + [...down].join(" + ")
      : "Step on each panel to test. Select a direction to remap it.";
    summary.textContent = "Pad setup · " + (pad ? connected ? "Gamepad" : "Disconnected" : "Keyboard");
  }
  function clear() {
    calibrate.cancel();
    down.clear();
    previous = undefined;
    learning = undefined;
    paint();
  }
  function load() {
    let settings = session.get(profile());
    if (!settings) {
      try {
        settings = JSON.parse(localStorage.getItem(profile()) ?? "null");
        if (!pad && !settings)
          settings = { mapping: arrows, offset: Number(localStorage.getItem("ddr.keyboardOffsetMs")) };
      } catch { /* The defaults work without storage. */ }
    }
    mapping = validMapping(settings?.mapping) ? settings.mapping : pad ? dpad : arrows;
    offset.value = String(offsetMs(settings?.offset ?? 0));
    clear();
  }
  function save() {
    const settings = { mapping, offset: offsetMs(offset.valueAsNumber) };
    session.set(profile(), settings);
    try {
      localStorage.setItem(profile(), JSON.stringify(settings));
    } catch {
      message.textContent = "Storage unavailable. Settings apply for this session.";
    }
  }
  offset.onchange = () => {
    host.interrupt();
    offset.value = String(offsetMs(offset.valueAsNumber));
    save();
  };
  reset.onclick = () => {
    host.interrupt();
    mapping = pad ? dpad : arrows;
    clear();
    save();
  };
  cancel.onclick = clear;
  function input(code: string, pressed: boolean) {
    if (pressed === down.has(code)) return;
    if (pressed && learning !== undefined) {
      mapping = bind(mapping, learning, code);
      learning = undefined;
      paint();
      save();
      return;
    }
    if (pressed) down.add(code);
    else down.delete(code);
    const lane = mapping.indexOf(code);
    if (lane >= 0) {
      if (calibrate.running) {
        if (pressed) calibrate.tap();
      } else host.input(lane as Lane, pressed);
    }
    if (panel.open) paint();
  }
  function key(event: KeyboardEvent) {
    if (pad || !host.active()) return;
    const code = event.code || event.key;
    const pressed = event.type === "keydown";
    if (pressed && code === "Escape" && learning !== undefined) {
      clear();
      return;
    }
    if (pressed && (event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
        event.target instanceof Element && event.target.closest("input,select,textarea,[contenteditable]") ||
        document.querySelector("dialog[open]") || !code ||
        /^(Escape|Tab|Shift|Control|Meta|Alt|Unidentified)/.test(code))) return;
    if (!pressed && !down.has(code)) return;
    if (pressed && (learning === undefined && !mapping.includes(code) ||
        !panel.open && !host.playing())) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) input(code, pressed);
  }
  for (const event of ["keydown","keyup"] as const)
    window.addEventListener(event, key, { signal, capture: true });

  let devices: Gamepad[] = [];
  let signature = "";
  function poll() {
    if (!host.active() || (!pad && !panel.open) || document.hidden) return;
    let available = true;
    try {
      devices = Array.from(navigator.getGamepads()).filter((p): p is Gamepad => !!p?.connected);
    } catch {
      available = false;
      devices = [];
    }
    const current = pad && (devices.find(p => p.index === pad!.index && p.id === pad!.id) ??
      (!connected ? devices.find(p => p.id === pad!.id) : undefined));
    if (pad && connected !== !!current) {
      connected = !!current;
      if (current) pad.index = current.index;
      else host.interrupt();
      clear();
    }
    if (!connected && host.playing()) host.interrupt();
    const next = JSON.stringify([available, connected, devices.map(p => [p.index, p.id])]);
    if (signature !== next) {
      signature = next;
      select.replaceChildren(new Option("Keyboard or keyboard pad", "keyboard"),
        ...devices.map(p => new Option((p.index + 1) + " · " + p.id, String(p.index))));
      if (!connected) select.add(new Option("Disconnected · " + pad!.id, "offline"));
      select.value = !connected ? "offline" : pad ? String(pad.index) : "keyboard";
      connection.textContent = !connected ? "Pad disconnected. Reconnect, release all panels and press Play."
        : !available ? "Gamepad access unavailable. Keyboard input still works."
        : pad ? "Try left and right together. Both panels should light up."
        : "For a gamepad, press a button on it, then choose it above.";
    }
    if (!current || document.querySelector("dialog[open]")) {
      if (current && down.size) host.interrupt();
      previous = undefined;
      return;
    }
    const nextDown = contacts(current, previous ?? new Set());
    // Ignore panels already down on connection or focus return.
    if (previous) {
      for (const code of previous) if (!nextDown.has(code)) input(code, false);
      for (const code of nextDown) if (!previous.has(code)) input(code, true);
    }
    previous = nextDown;
  }
  select.onchange = () => {
    const device = devices.find(p => String(p.index) === select.value);
    if (select.value === "offline") return;
    host.interrupt();
    pad = device && { id: device.id, index: device.index };
    connected = true;
    signature = "";
    load();
    poll();
    summary.focus();
  };
  panel.ontoggle = () => {
    if (!panel.open) {
      calibrate.cancel();
      learning = undefined;
      paint();
    } else {
      poll();
      paint();
    }
  };
  function tick() {
    if ((learning !== undefined || calibrate.running) &&
        (!host.active() || host.playing() || document.querySelector("dialog[open]"))) clear();
    poll();
    frame = requestAnimationFrame(tick);
  }
  return {
    enable(enabled: boolean) {
      cancelAnimationFrame(frame);
      if (enabled) {
        load();
        tick();
      } else clear();
    },
    clear,
    dispose() {
      calibrate.cancel();
      cancelAnimationFrame(frame);
      events.abort();
    },
  };
}
