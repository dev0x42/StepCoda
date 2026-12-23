import "./studio.css";

type Review = "chart" | "loop" | "set";

// Keep the decision beside the preview even when the player scrolls to a
// disabled control. Switching between A and B must not restart the cue.
export function reviewBar(editor: HTMLElement) {
  const bar = editor.querySelector<HTMLElement>("#decision")!;
  let active: Review | undefined;
  let timer: number | undefined;
  function highlight() {
    const rect = bar.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight)
      bar.scrollIntoView({ block: "nearest" });
    bar.classList.add("attention");
    window.clearTimeout(timer);
    timer = window.setTimeout(() => bar.classList.remove("attention"), 1500);
  }
  function remind(event: PointerEvent) {
    if (!active || !(event.target instanceof Element)) return;
    if (event.target.closest(
      "#back, #save-chart:disabled, .section-fields:disabled, #song-actions button:disabled, #available label:has(input:disabled), " +
      "#failed button:disabled, .passages button:disabled, #generated",
    )) highlight();
    // Inert mode and section switches send pointer events to their parent.
    else if (event.target.matches(".player, #studio-tools")) {
      const hit = Array.from(event.target.querySelectorAll("[inert]")).some(el => {
        const rect = el.getBoundingClientRect();
        return event.clientX >= rect.left && event.clientX <= rect.right &&
          event.clientY >= rect.top && event.clientY <= rect.bottom;
      });
      if (hit) highlight();
    }
  }
  function syncHeight() {
    const stickyHeight = bar.parentElement === editor ? bar.offsetHeight : 0;
    editor.style.setProperty("--decision-height", stickyHeight + "px");
  }
  const resize = new ResizeObserver(syncHeight);
  resize.observe(bar);
  editor.addEventListener("pointerdown", remind, true);
  function update(next?: Review) {
    if (active === next) return;
    active = next;
    bar.hidden = !active;
    if (active) highlight();
    else {
      window.clearTimeout(timer);
      bar.classList.remove("attention");
    }
  }
  return {
    update,
    // Both reroll comparisons keep the decision with the grids. Restore the
    // sticky bar before hiding the comparison so single view can still use it.
    placeRerollReview(singleView?: HTMLElement) {
      if (active !== "loop" && active !== "chart") return;
      if (singleView) singleView.after(bar);
      else if (bar.parentElement !== editor) editor.prepend(bar);
      syncHeight();
    },
    dispose() {
      update();
      editor.removeEventListener("pointerdown", remind, true);
      resize.disconnect();
      editor.style.removeProperty("--decision-height");
    },
  };
}
