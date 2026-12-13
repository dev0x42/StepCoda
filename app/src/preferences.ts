import {
  patterns,
  frequencies,
  type Preferences,
  type Frequency,
} from "./patterns.ts";

export function patternControls(onChange: () => void, prefix = "") {
  const follow = document.querySelector<HTMLInputElement>(
    "#" + prefix + "follow",
  )!;
  const custom = document.getElementById(prefix + "custom")!;
  const list = document.getElementById(prefix + "pattern-list")!;
  list.replaceChildren();
  const controls = patterns.map((pattern) => {
    const label = document.createElement("label");
    const select = document.createElement("select");
    select.id = prefix + "pattern-" + pattern;
    for (const frequency of frequencies)
      select.add(new Option(frequency, frequency));
    label.append(pattern, select);
    list.append(label);
    return { pattern, select };
  });
  function set(prefs: Preferences) {
    follow.checked = !Object.keys(prefs).length;
    custom.hidden = follow.checked;
    for (const { pattern, select } of controls)
      select.value = prefs[pattern] ?? "Recommended";
  }
  set({});
  follow.onchange = () => {
    custom.hidden = follow.checked;
    onChange();
  };
  list.onchange = onChange;
  return {
    set,
    read() {
      const prefs: Preferences = {};
      if (!follow.checked)
        for (const { pattern, select } of controls) {
          if (select.value !== "Recommended")
            prefs[pattern] = select.value as Frequency;
        }
      return prefs;
    },
    dispose() {
      follow.onchange = list.onchange = null;
    },
  };
}
