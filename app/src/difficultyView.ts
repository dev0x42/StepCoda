import { offerRating, type RatingHost } from "./ratingView.ts";
import { estimateDifficulty } from "./difficulty.ts";
import type { Chart, Timing } from "./song.ts";

export function showDifficulty(
  panel: HTMLElement,
  chart: Chart,
  grid: Timing,
  seek: (seconds: number) => void,
  host: RatingHost,
  comparison?: string,
) {
  const result = estimateDifficulty(chart, grid);
  offerRating(panel, chart, grid, host, result,
    () => renderDifficulty(panel, chart, result, seek, comparison));
}

function renderDifficulty(
  panel: HTMLElement,
  chart: Chart,
  result: ReturnType<typeof estimateDifficulty>,
  seek: (seconds: number) => void,
  comparison?: string,
) {
  const {
    estimate,
    alternate,
    baseEstimate,
    peakWindowStart,
    reasons,
    referenceCount,
    topCount,
    stats,
    rows,
  } = result;
  const summary = document.createElement("summary");
  const reading = document.createElement("strong");
  reading.textContent =
    (chart.scale === "modern" ? "Modern target " : "Target ") +
    chart.meter +
    " · Estimated " +
    (estimate?.toFixed(1) ?? "—");
  const note = document.createElement("span");
  const warnings = ["Provisional"];
  const modern = chart.scale === "modern";
  if (modern && estimate !== undefined && estimate < chart.meter - 1.5)
    warnings.push("Below target");
  if (modern && (!referenceCount || chart.meter >= 18))
    warnings.push("Extrapolated");
  else if (modern && referenceCount < 10) warnings.push("Few references");
  else if (!modern && (chart.meter === 10 || (estimate ?? 0) >= 9.5))
    warnings.push("Only " + topCount + " reference 10s");
  if (stats.activeSeconds < 45 || rows < 16) warnings.push("Short sample");
  else if (stats.activeSeconds > 150) warnings.push("Long song");
  note.textContent = warnings.join(" · ");
  summary.append(reading);
  if (alternate !== undefined) {
    const other = document.createElement("span");
    other.textContent =
      (modern ? "Classic estimate " : "Modern estimate ") +
      alternate.toFixed(1);
    summary.append(other);
  }
  summary.append(note);
  if (comparison) {
    const line = document.createElement("span");
    line.className = "effort-change";
    line.textContent = comparison;
    summary.append(line);
  }
  panel.replaceChildren(summary);
  const basis = document.createElement("p");
  panel.append(basis);
  if (estimate === undefined) {
    basis.textContent =
      "Add steps at two or more different times to estimate effort.";
    return;
  }
  basis.textContent = !referenceCount
    ? "No matched reference at this level. Factors use the nearest available level."
    : "Compared with " +
      referenceCount +
      (modern
        ? " modern reference charts at meter "
        : " reference charts at meter ") +
      chart.meter +
      ".";
  const factors = document.createElement("div");
  factors.className = "effort-factors";
  panel.append(factors);
  const top = reasons.slice(0, 4);
  if (baseEstimate !== undefined && baseEstimate !== estimate) {
    const spread = Math.round(stats.beatSpread * 100);
    top.pop();
    top.unshift({
      key: "sustained",
      time: peakWindowStart,
      difference: estimate - baseEstimate,
      detail:
        "Pace and rhythm moved the estimate from " +
        baseEstimate.toFixed(1) +
        " to " +
        estimate.toFixed(1) +
        ". " +
        stats.peakSixteenSeconds +
        " landings in the busiest 16 s. " +
        spread +
        "% of landings across the chart fall outside the most common beat position.",
    });
  }
  if (!top.some((r) => r.time !== undefined)) {
    const passage = reasons.find((r) => r.time !== undefined);
    if (passage) top[3] = passage;
  }
  for (const { time, difference, detail } of top) {
    const row = document.createElement("div");
    const impact = document.createElement("b");
    impact.textContent =
      Math.abs(difference) < 0.005
        ? "Similar"
        : difference > 0
          ? "Harder"
          : "Easier";
    impact.className = difference > 0.005 ? "higher" : "";
    row.append(impact, document.createTextNode(detail));
    if (time !== undefined) {
      const button = document.createElement("button");
      const t = Math.max(0, Math.floor(time));
      button.type = "button";
      button.textContent =
        Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
      button.setAttribute(
        "aria-label",
        "Watch at " + button.textContent + " · " + detail,
      );
      button.onclick = () => seek(Math.max(0, time - 1));
      row.append(button);
    }
    factors.append(row);
  }
  const foot = document.createElement("p");
  foot.textContent =
    "Times jump to the passage with a one-second lead-in. The decimal helps compare charts. Pad ratings may differ. Export keeps meter " +
    chart.meter +
    ".";
  if (estimate < chart.meter - 0.45) {
    foot.textContent +=
      " This chart reads light. Check the pace and recovery above. For extra effort, try Stamina or a faster song speed.";
  }
  panel.append(foot);
}
