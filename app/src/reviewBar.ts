import "./studio.css";

type Review = "chart" | "loop" | "set";

// Keep the decision beside the preview even when the player scrolls to a
// disabled control. Switching between A and B must not restart the cue.
export function reviewBar(editor: HTMLElement) {
  const bar = editor.querySelector<HTMLElement>("#decision")!;
  let active: Review | undefined;
  let timer: number | undefined;
  function highlight() {
    if (bar.getBoundingClientRect().bottom > window.innerHeight)
      bar.scrollIntoView({ block: "nearest" });
    bar.classList.add("attention");
    window.clearTimeout(timer);
    timer = window.setTimeout(() => bar.classList.remove("attention"), 1500);
  }
  function remind(event: PointerEvent) {
    if (!active || !(event.target instanceof Element)) return;
    if (event.target.closest(
      "#back, .section-fields:disabled, #song-actions button:disabled, #available label:has(input:disabled), " +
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
  const resize = new ResizeObserver(() => {
    editor.style.setProperty("--decision-height", bar.offsetHeight + "px");
  });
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
    dispose() {
      update();
      editor.removeEventListener("pointerdown", remind, true);
      resize.disconnect();
      editor.style.removeProperty("--decision-height");
    },
  };
}
