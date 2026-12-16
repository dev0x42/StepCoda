import profiles from "./modern.json" with { type: "json" };

export type Scale = "classic" | "modern";
export function maxMeter(scale: Scale = "classic") {
  return scale === "modern" ? 19 : scale === "classic" ? 10 : 0;
}
export function validMeter(meter: number, scale: Scale = "classic") {
  return Number.isInteger(meter) && meter >= 1 && meter <= maxMeter(scale);
}

// Old files omit the scale. Include it even for a Modern 1–10, where
// the number alone cannot tell the two scales apart.
export function scaleTag(scale: Scale = "classic") {
  return scale === "modern" ? { scale } : {};
}

export const modernProfiles = profiles;
export function modernReference(meter: number) {
  return profiles[meter - 1] ?? profiles[meter === 1 ? 1 : 17]!;
}

// A movement tier selects existing footwork rules, not the target rating.
// The modern rhythm budget comes from modern singles, including distinct
// budgets for targets that use the same footwork.
const tiers = [1, 1, 2, 2, 3, 4, 5, 6, 6, 7, 8, 8, 9, 9, 10, 10, 10, 10, 10];
// Shortest interval in seconds. Permit denser subdivisions as the target
// rises, while keeping the same limit across a tempo or phrase boundary.
const gaps = [
  0.49, 0.45, 0.36, 0.32, 0.28, 0.235, 0.2, 0.17, 0.155, 0.14, 0.125, 0.11, 0.1,
  0.09, 0.082, 0.077, 0.074, 0.072, 0.07,
];

export function modernPlan(level: number) {
  const reference = modernReference(level);
  const pace =
    level === 1
      ? 0.65
      : level >= 17
        ? modernReference(16).rowsPerSecond + (level - 16) * 0.54
        : reference.rowsPerSecond;
  // The generator leaves regular recovery phrases and room to exit jumps.
  // Put more of the workload into the surrounding runs on harder levels.
  const push = Math.min(0.2, Math.max(0, (level - 10) * 0.032));
  return {
    minGap: gaps[level - 1],
    tier: tiers[level - 1],
    pace,
    level,
    push,
    jumps: reference.jumpsPerMinute,
  };
}
