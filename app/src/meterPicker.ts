import { maxMeter, type Scale } from "./scale.ts";

// A scale switch edits the request only. Remember both selections until
// the song closes so switching back never guesses which levels were checked.
export function meterPicker(list: HTMLElement, id: string) {
  const label = document.createElement("label");
  label.className = "scale-picker";
  const select = document.createElement("select");
  select.id = id;
  select.append(
    new Option("Classic · 1–10", "classic"),
    new Option("Modern · 1–19", "modern"),
  );
  label.append("Difficulty scale", select);
  list.before(label);
  const choices = { classic: [7, 8, 9, 10], modern: [10, 11, 13, 15] };
  let scale: Scale = "classic";
  function meters() {
    return Array.from(
      list.querySelectorAll<HTMLInputElement>("input:checked"),
      (box) => +box.value,
    );
  }
  function set(next: Scale = "classic", selected = choices[next]) {
    if (next !== scale) choices[scale] = meters();
    scale = next;
    select.value = next;
    list.replaceChildren(
      ...Array.from({ length: maxMeter(next) }, (_, i) => {
        const item = document.createElement("label");
        const input = document.createElement("input");
        input.type = "checkbox";
        input.name = id === "scale" ? "requested-meter" : "pack-meter";
        input.checked = selected.includes(i + 1);
        input.value = String(i + 1);
        item.append(input, input.value);
        return item;
      }),
    );
  }
  select.onchange = () => {
    set(select.value as Scale);
    list.dispatchEvent(new Event("change", { bubbles: true }));
  };
  set();
  return {
    meters,
    set,
    get scale() {
      return scale;
    },
    dispose: () => label.remove(),
  };
}
