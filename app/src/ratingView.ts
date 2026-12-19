import { compareRatings, personalEstimate, minimumSongs } from "./personal.ts";
import { chartKey, demands, openRatings, type Rating } from "./ratings.ts";
import { maxMeter } from "./scale.ts";
import { downloadFile } from "./export.ts";
import type { estimateDifficulty } from "./difficulty.ts";
import type { Chart, Timing } from "./song.ts";
import "./ratings.css";

export interface RatingHost {
  song: string | Promise<string>;
  rate(): number;
  pause(): void;
  draw(): void;
}

const profile = openRatings();
const current = new WeakMap<HTMLElement, Chart>();

export function offerRating(
  panel: HTMLElement, chart: Chart, grid: Timing, host: RatingHost,
  result: ReturnType<typeof estimateDifficulty>, render: () => void,
) {
  const bar = document.getElementById(panel.id + "-ratings")!;
  const scale = chart.scale ?? "classic";
  const label = scale === "modern" ? "Modern" : "Classic";
  const reference = result.estimate;
  const form = document.querySelector<HTMLDialogElement>("#rate-chart")!;
  const settings = document.querySelector<HTMLDialogElement>("#rating-profile")!;
  const button = (parent: HTMLElement, name: string) =>
    parent.querySelector<HTMLButtonElement>("." + name)!;
  bar.innerHTML = `
    <button class="rate">Rate on pad</button>
    <button class="reveal">Show estimates</button>
    <span role="status"></span>
    <button class="profile">Pad profile</button>`;
  const status = bar.querySelector("span")!;
  const rate = button(bar, "rate");
  const skip = button(bar, "reveal");
  const manage = button(bar, "profile");

  function personalize(song: string) {
    if (reference === undefined) return;
    const summary = panel.querySelector("summary")!;
    const note = document.createElement("span");
    note.className = "personal";
    summary.append(note);
    if (!song) {
      note.textContent = "Personal estimate unavailable without an audio fingerprint.";
      return;
    }
    const reading = personalEstimate(profile.rows, {
      scale, reference, demands: demands(result.stats), song,
    });
    if (reading.estimate === undefined) {
      note.textContent = "Reference only · " + reading.songs + " of " + minimumSongs +
        " other " + label + " recordings rated";
      return;
    }
    const heading = summary.querySelector("strong")!;
    heading.textContent = heading.textContent!.replace("Estimated", "Reference") +
      " · Personal\u00a0" + reading.estimate.toFixed(1);
    note.textContent = reading.confidence + " · " + reading.songs + " other " + label + " recordings";
    const basis = document.createElement("p");
    basis.textContent = "Your estimate uses your ratings at similar levels and the demands you flagged. " +
      "It leaves this recording out. The other scale and the factors below use the reference charts.";
    summary.after(basis);
  }

  function show(visible: boolean, message = "") {
    panel.hidden = !visible;
    rate.hidden = skip.hidden = visible;
    status.textContent = message || profile.notice;
    panel.replaceChildren();
    if (visible) {
      current.set(panel, chart);
      render();
      const summary = panel.firstChild;
      if (typeof host.song === "string") personalize(host.song);
      else host.song.then(song => {
        if (panel.firstChild === summary) personalize(song);
      });
    } else {
      current.delete(panel);
      panel.removeAttribute("open");
    }
  }
  show(profile.automatic || current.get(panel) === chart || reference === undefined);
  skip.onclick = () => {
    show(true);
    host.draw();
    panel.querySelector("summary")!.focus({ preventScroll: true });
  };

  rate.onclick = () => {
    if (reference === undefined) return;
    host.pause();
    const fields = form.querySelector("form")!;
    fields.reset();
    const value = fields.querySelector<HTMLInputElement>("[name=rating]")!;
    const save = button(form, "save");
    const error = form.querySelector<HTMLElement>("[role=alert]")!;
    value.max = String(maxMeter(scale));
    form.querySelector("h2")!.textContent = label + " pad rating · 1–" + value.max;
    save.disabled = host.rate() !== 1;
    error.textContent = save.disabled
      ? "Return to 100% song speed to rate the original chart."
      : profile.notice;
    fields.onsubmit = async event => {
      event.preventDefault();
      if (save.disabled || host.rate() !== 1) return;
      save.disabled = true;
      const data = new FormData(fields);
      try {
        const [song, key] = await Promise.all([host.song, chartKey(chart, grid)]);
        if (!form.open || fields.onsubmit !== submit || !rate.isConnected) return;
        if (!song) throw new Error();
        profile.record({
          song, chart: key, scale, reference, demands: demands(result.stats),
          rating: value.valueAsNumber,
          challenges: data.getAll("challenge") as Rating["challenges"],
        });
        form.close();
        show(true, profile.notice || "Your rating · " + value.valueAsNumber.toFixed(1));
        host.draw();
        panel.querySelector("summary")!.focus({ preventScroll: true });
      } catch {
        error.textContent = "Rating unavailable. Open the local HTML or use localhost.";
        save.disabled = false;
      }
    };
    const submit = fields.onsubmit;
    button(form, "cancel").onclick = () => form.close();
    form.onclose = () => { fields.onsubmit = null; };
    form.showModal();
  };

  manage.onclick = () => {
    host.pause();
    const auto = settings.querySelector("input")!;
    const notice = settings.querySelector<HTMLElement>("[role=status]")!;
    const reset = button(settings, "reset");
    const download = button(settings, "export");
    const confirm = settings.querySelector<HTMLElement>(".confirm-reset")!;
    const check = settings.querySelector("details")!;
    check.ontoggle = () => {
      if (!check.open) return;
      for (const name of ["classic", "modern"] as const) {
        const errors = compareRatings(profile.rows, name);
        const label = name === "classic" ? "Classic" : "Modern";
        settings.querySelector("." + name + "-error")!.textContent = label + " · " +
          (errors
            ? "Reference " + errors.referenceMAE.toFixed(2) +
              " · Personal " + errors.personalMAE.toFixed(2)
            : "Rate at least " + (minimumSongs + 1) + " recordings to compare.");
      }
    };
    function refresh() {
      check.open = false;
      auto.checked = profile.automatic;
      for (const name of ["classic", "modern"]) {
        const rows = profile.rows.filter(r => r.scale === name);
        const songs = new Set(rows.map(r => r.song)).size;
        settings.querySelector("." + name)!.textContent =
          rows.length + (rows.length === 1 ? " chart · " : " charts · ") +
          songs + (songs === 1 ? " recording" : " recordings");
      }
      reset.disabled = download.disabled = !profile.rows.length;
      confirm.hidden = true;
      notice.textContent = profile.notice;
    }
    auto.onchange = () => {
      profile.setAutomatic(auto.checked);
      show(auto.checked || reference === undefined);
      host.draw();
      refresh();
    };
    download.onclick = () => downloadFile("StepCoda-pad-ratings.json",
      new Blob([profile.serialize()], { type: "application/json" }));
    reset.onclick = () => {
      confirm.hidden = false;
      button(confirm, "keep").focus();
    };
    button(confirm, "keep").onclick = () => {
      confirm.hidden = true;
      reset.focus();
    };
    button(confirm, "erase").onclick = () => {
      profile.reset();
      show(!panel.hidden);
      host.draw();
      refresh();
      notice.textContent = profile.notice || "Ratings cleared on both scales.";
      button(settings, "close").focus();
    };
    button(settings, "close").onclick = () => settings.close();
    refresh();
    settings.showModal();
  };
}
