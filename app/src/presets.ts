import {
  styleFor,
  styleKeys,
  validStyle,
  type Preferences,
  type StyleKey,
} from "./patterns.ts";

export interface StyleSettings {
  follow: boolean;
  prefs: Preferences;
}
export interface Preset extends StyleSettings {
  name: string;
}

const format = "stepcoda-style";
const version = 1;
export const maxStyleBytes = 32768;

function styleName(value: unknown) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 64 ||
    /\p{Cc}/u.test(value)
  )
    throw new Error("Use a style name of 1 to 64 characters on one line.");
  return value.trim().normalize("NFC");
}

export function makePreset(
  name: string,
  settings: StyleSettings,
  includeOverrides = true,
): Preset {
  if (typeof settings.follow !== "boolean" || !validStyle(settings.prefs))
    throw new Error(
      "Check the pattern values, time limits and meter overrides in this style.",
    );
  const prefs = structuredClone(settings.prefs);
  if (!includeOverrides) delete prefs.overrides;
  return { name: styleName(name), follow: settings.follow, prefs };
}

function encode(preset: Preset) {
  return { format, version, ...makePreset(preset.name, preset) };
}
export function exportStyle(preset: Preset) {
  return JSON.stringify(encode(preset), null, 2) + "\n";
}

function decode(item: ReturnType<typeof encode>) {
  if (item?.format !== format && item?.format !== "ddr-song-creator-style")
    throw new Error("Choose a StepCoda style file.");
  if (item.version !== version)
    throw new Error("Unsupported style version. Choose a version 1 style.");
  if (
    Object.keys(item).some(
      (k) => !["format", "version", "name", "follow", "prefs"].includes(k),
    )
  )
    throw new Error("The style contains unexpected fields.");
  return makePreset(item.name, item);
}

export function importStyle(text: string) {
  if (new TextEncoder().encode(text).length > maxStyleBytes)
    throw new Error("Choose a style file up to 32 KB.");
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("The style file is not valid JSON.");
  }
  return decode(parsed);
}

export function checkName(styles: Preset[], name: string, replacing?: Preset) {
  const key = styleName(name).toLowerCase();
  if (styles.some((s) => s !== replacing && s.name.toLowerCase() === key))
    throw new Error(
      "That style name is already in use. Choose a different name.",
    );
}

// An explicit Auto is different from inheriting a shared value, even if
// both currently yield the same chart. Show both the edits and their effect.
export function previewStyle(
  before: StyleSettings,
  after: StyleSettings,
  meters: number[],
) {
  const effective = (s: StyleSettings, m: number) =>
    JSON.stringify(styleFor(s.follow ? {} : s.prefs, m));
  const affected = meters.filter(
    (m) => effective(before, m) !== effective(after, m),
  );
  const changes = [];
  for (let meter = 0; meter <= 10; meter++) {
    const value = (s: StyleSettings, key: StyleKey) => {
      const setting = meter ? s.prefs.overrides?.[meter]?.[key] : s.prefs[key];
      if (setting === undefined && meter) return "Shared";
      if (setting === undefined || setting === "Recommended") return "Auto";
      const unit = key === "maxRun" || key === "minRecovery" ? " s" : "";
      return String(setting) + unit + (s.follow ? " (inactive)" : "");
    };
    for (const key of styleKeys) {
      const from = value(before, key),
        to = value(after, key);
      if (from !== to) changes.push({ meter, key, from, to });
    }
  }
  return { changes, affected };
}

const storageKey = "ddr.generationStyles.v1";
// Both screens can still share styles for this tab if persistence fails.
let temporary: Preset[] | undefined;
export function openLibrary() {
  let original: string | null = null;
  let styles: Preset[] = [];
  if (!temporary) {
    try {
      original = localStorage.getItem(storageKey);
      if (original !== null) {
        const decoded: Preset[] = JSON.parse(original).map(decode);
        for (const style of decoded) checkName(decoded, style.name, style);
        styles = decoded;
      }
    } catch {
      // Never overwrite a library we could not read.
      temporary = [];
    }
  }
  return {
    get styles() {
      return temporary ?? styles;
    },
    get transient() {
      return temporary !== undefined;
    },
    save(replacing: Preset | undefined, preset?: Preset) {
      if (preset) checkName(this.styles, preset.name, replacing);
      const next = this.styles.filter((s) => s !== replacing);
      if (preset) next.push(preset);
      next.sort((a, b) => a.name.localeCompare(b.name));
      const serialized = JSON.stringify(next.map(encode));
      if (!temporary) {
        let stale = false;
        try {
          stale = localStorage.getItem(storageKey) !== original;
          if (!stale) {
            localStorage.setItem(storageKey, serialized);
            original = serialized;
            styles = next;
          }
        } catch {
          temporary = next;
        }
        if (stale)
          throw new Error(
            "Styles changed in another tab. Reopen Styles to refresh the list.",
          );
      } else temporary = next;
    },
  };
}
