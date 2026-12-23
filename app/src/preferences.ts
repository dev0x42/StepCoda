import { showStyles } from "./styleDialog.ts";
import type { StyleSettings } from "./presets.ts";
import {
  patterns,
  timeLimits,
  type StyleKey,
  type Preferences,
  type Frequency,
} from "./patterns.ts";

const labels: Record<StyleKey, [string, string]> = {
  vocalFocus: [
    "Vocal focus",
    "0 follows the beat · Auto favors sung and spoken accents",
  ],
  Jumps: ["Jumps", "Two arrows together"],
  Holds: ["Holds", "Freeze on one panel"],
  freeFoot: [
    "Steps during freezes",
    "Taps or shorter holds with the free foot",
  ],
  Streams: ["Streams", "8+ alternating taps"],
  Staircases: ["Staircases", "← ↓ ↑ → or the reverse"],
  Triples: ["Triples", "Three quick taps"],
  Gallops: ["Gallops", "A quick pair, then a gap"],
  Jacks: ["Jacks", "Repeat the same panel"],
  Drills: ["Drills", "Alternate two panels"],
  Crossovers: ["Crossovers", "Step across your body"],
  maxRun: ["Maximum fast run", "From first to last landing"],
  minRecovery: [
    "Minimum recovery",
    "After 8+ fast landings, once both feet are free",
  ],
};
const legacy = { None: 0, Rare: 2, Sometimes: 5, Often: 10 };
function button(text: string) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  return b;
}

export function patternControls(onChange: () => void, prefix = "") {
  const get = (id: string) => document.getElementById(prefix + id)!;
  const follow = get("follow") as HTMLInputElement;
  const custom = get("custom");
  const list = get("pattern-list");
  const meters = get(prefix ? "meters" : "requested");
  const heading = document.createElement("div");
  heading.className = "style-heading";
  const title = document.createElement("strong");
  title.textContent = "Patterns & stamina";
  const customize = button("Customize");
  customize.id = prefix + "customize";
  customize.setAttribute("aria-controls", custom.id);
  const active = document.createElement("small");
  active.className = "custom-active";
  active.textContent = "Custom settings active";
  function showCustom(open: boolean) {
    custom.hidden = !open;
    active.hidden = open || follow.checked;
    customize.setAttribute("aria-expanded", String(open));
    customize.title = open ? "Hide controls and keep your settings" : "Show pattern and stamina controls";
  }
  const styles = button("Styles");
  styles.id = prefix + "styles";
  styles.setAttribute("aria-haspopup", "dialog");
  const undo = button("Undo style");
  heading.append(title, customize, styles, undo, active);
  follow.closest("label")!.before(heading);
  const scope = document.createElement("select");
  scope.id = prefix + "pattern-scope";
  scope.setAttribute("aria-label", "Settings for");
  const reset = button("Reset");
  const top = document.createElement("div");
  top.className = "style-scope";
  top.append(scope, reset);
  const shortcuts = document.createElement("div");
  shortcuts.className = "style-switch";
  const only = button("Only"), all = button("All selected levels");
  shortcuts.append(only, all);
  const explanation = document.createElement("p");
  explanation.className = "hint";
  explanation.textContent = "Shared values apply to all selected levels unless overridden. Auto uses the level’s recommendation. Shared removes that override.";
  let targetMeter = 0;
  let shared = true;
  function chooseScope(m: number) {
    shared = !m;
    if (m) targetMeter = m;
    syncMeters();
  }
  only.onclick = () => chooseScope(targetMeter);
  all.onclick = () => chooseScope(0);
  const help = document.createElement("p");
  help.className = "hint";
  const frequency = document.createElement("div");
  frequency.className = "style-group";
  const stamina = document.createElement("div");
  stamina.className = "style-group";
  const options = document.createElement("div");
  options.className = "style-switch";
  const moves = button("Patterns"),
    limits = button("Stamina");
  options.append(moves, limits);
  list.className = "style-panel";
  list.replaceChildren(top, options, help, frequency, stamina);
  if (!prefix) top.after(shortcuts, explanation);
  let prefs: Preferences = {};
  const meter = () => Number(scope.value);
  function showLimits(open: boolean) {
    frequency.hidden = open;
    stamina.hidden = !open;
    moves.setAttribute("aria-pressed", String(!open));
    limits.setAttribute("aria-pressed", String(open));
    help.textContent = open
      ? "Fast runs link landings up to 0.35 s apart, including jumps and freeze starts. Stream frequency is under Patterns."
      : "0 excludes a move. 10 uses it often where it fits. Auto follows the song and meter.";
  }
  moves.onclick = () => showLimits(false);
  limits.onclick = () => showLimits(true);
  function changed() {
    undo.hidden = true;
    onChange();
  }
  function choose(key: StyleKey, value?: number | "Recommended") {
    const m = meter();
    const target = m ? ((prefs.overrides ??= {})[m] ??= {}) : prefs;
    if (value === undefined || (!m && value === "Recommended"))
      delete target[key];
    else target[key] = value;
    if (m && !Object.keys(target).length) delete prefs.overrides![m];
    if (prefs.overrides && !Object.keys(prefs.overrides).length)
      delete prefs.overrides;
    refresh();
    changed();
  }
  function control(key: StyleKey) {
    const [name, example] = labels[key];
    const line = document.createElement("div");
    line.className = "style-control";
    const label = document.createElement("label");
    const caption = document.createElement("small");
    const range = document.createElement("input");
    range.type = "range";
    range.id = prefix + "pattern-" + key;
    const seconds = key === "maxRun" || key === "minRecovery";
    const spec = seconds
      ? timeLimits[key]
      : { min: 0, max: 10, step: 1, initial: key === "vocalFocus" ? 8 : 5 };
    range.min = String(spec.min);
    range.max = String(spec.max);
    range.step = String(spec.step);
    label.htmlFor = range.id;
    label.textContent = name;
    caption.textContent = example;
    caption.id = range.id + "-hint";
    range.setAttribute("aria-describedby", caption.id);
    const value = document.createElement("span");
    value.className = "style-value";
    const auto = button("Auto"),
      inherit = button("Shared");
    auto.setAttribute("aria-label", "Auto for " + name);
    inherit.setAttribute("aria-label", "Use shared setting for " + name);
    const title = document.createElement("div");
    title.append(label, value, inherit, auto);
    line.append(title, caption, range);
    (seconds ? stamina : frequency).append(line);
    auto.onclick = () => choose(key, "Recommended");
    inherit.onclick = () => choose(key);
    const commit = () => choose(key, range.valueAsNumber);
    range.oninput = commit;
    // A click on the current thumb also selects that value from Auto.
    range.onclick = commit;
    range.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        commit();
      }
    };
    return () => {
      const m = meter();
      const local = prefs.overrides?.[m]?.[key];
      const setting: Frequency = local ?? prefs[key] ?? "Recommended";
      const isAuto = setting === "Recommended";
      const inherited = m !== 0 && local === undefined;
      range.value = String(
        typeof setting === "number"
          ? setting
          : isAuto
            ? spec.initial
            : legacy[setting],
      );
      const text = isAuto ? "Auto" : String(setting) + (seconds ? " s" : "");
      value.textContent = isAuto ? "" : text;
      range.setAttribute(
        "aria-valuetext",
        (inherited ? "Shared, " : "") + text,
      );
      auto.setAttribute("aria-pressed", String(isAuto && !inherited));
      inherit.hidden = !m;
      inherit.setAttribute("aria-pressed", String(inherited));
      line.classList.toggle("automatic", isAuto);
      line.classList.toggle("overridden", m !== 0 && !inherited);
      range.style.setProperty(
        "--progress",
        (100 * (range.valueAsNumber - spec.min)) / (spec.max - spec.min) + "%",
      );
    };
  }
  const controls = [
    ...patterns.slice(0, 2),
    "freeFoot" as const,
    ...patterns.slice(2),
    "vocalFocus" as const,
    "maxRun" as const,
    "minRecovery" as const,
  ].map(control);
  function refresh() {
    for (const option of scope.options) {
      const m = Number(option.value);
      if (!m) continue;
      const count = Object.keys(prefs.overrides?.[m] ?? {}).length;
      option.textContent =
        "Meter " + m + (count ? " · " + count + " custom" : "");
    }
    reset.textContent = meter() ? "Reset meter" : "Reset shared";
    for (const draw of controls) draw();

    const style = { ...prefs, ...prefs.overrides?.[meter()] };
    limits.textContent =
      "Stamina" +
      (typeof style.maxRun === "number" || typeof style.minRecovery === "number"
        ? " •"
        : "");
  }
  function syncMeters() {
    const selected = Array.from(
      meters.querySelectorAll<HTMLInputElement>("input:checked"),
      (b) => b.value,
    );
    scope.replaceChildren(
      new Option("Shared settings", "0"),
      ...selected.map((m) => new Option(m, m)),
    );
    if (!prefix && selected.length === 1) targetMeter = Number(selected[0]);
    const available = selected.includes(String(targetMeter));
    scope.value = !shared && available ? String(targetMeter) : "0";
    shortcuts.hidden = !available;
    only.textContent = "Only " + targetMeter;
    only.setAttribute("aria-pressed", String(!!meter()));
    all.setAttribute("aria-pressed", String(!meter()));
    refresh();
  }
  scope.onchange = () => chooseScope(meter());
  reset.onclick = () => {
    if (meter()) {
      if (prefs.overrides) {
        delete prefs.overrides[meter()];
        if (!Object.keys(prefs.overrides).length) delete prefs.overrides;
      }
    } else prefs = prefs.overrides ? { overrides: prefs.overrides } : {};
    refresh();
    changed();
  };
  function set(next: Preferences, recommended = !Object.keys(next).length) {
    undo.hidden = true;
    prefs = structuredClone(next);
    follow.checked = recommended;
    showCustom(!recommended);
    shared = true;
    showLimits(false);
    syncMeters();
  }
  set({});
  styles.onclick = () => {
    const before: StyleSettings = {
      follow: follow.checked,
      prefs: structuredClone(prefs),
    };
    const selected = Array.from(scope.options)
      .slice(1)
      .map((o) => Number(o.value));
    showStyles(
      before,
      selected,
      !!prefix,
      (k) => labels[k][0],
      (preset) => {
        set(preset.prefs, preset.follow);
        undo.hidden = false;
        undo.onclick = () => {
          set(before.prefs, before.follow);
          onChange();
          styles.focus();
        };
        onChange();
      },
    );
  };
  customize.onclick = () => {
    // Enter custom mode once. Folding the panel never changes the active style.
    if (follow.checked) follow.click();
    else showCustom(custom.hidden);
    if (!prefix && !custom.hidden) scope.scrollIntoView({ block: "center" });
  };
  meters.addEventListener("change", syncMeters);
  follow.onchange = () => {
    showCustom(!follow.checked);
    if (!follow.checked) syncMeters();
    changed();
  };
  return {
    set,
    syncMeters,
    forChart: chooseScope,
    read: (): Preferences => (follow.checked ? {} : structuredClone(prefs)),
    dispose() {
      meters.removeEventListener("change", syncMeters);
      follow.onchange = null;
      list.replaceChildren();
      heading.remove();
    },
  };
}
