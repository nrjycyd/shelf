const SPOTLIGHT_SELECTOR =
  ".site-card, .nav-item, .quick-link, .admin-sidebar nav > button, .admin-sidebar-bottom > a, .admin-sidebar-bottom > button";

/**
 * Installs a single passive, rAF-throttled delegated pointer listener that
 * writes `--mx` and `--my` CSS custom properties onto hovered spotlight
 * surfaces without triggering React re-renders.
 */
export function installSpotlightTracking(): () => void {
  if (typeof window === "undefined") return () => {};
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  let frame = 0;
  let pendingEl: HTMLElement | null = null;
  let pendingX = 0;
  let pendingY = 0;

  function flush() {
    frame = 0;
    if (!pendingEl) return;
    const rect = pendingEl.getBoundingClientRect();
    pendingEl.style.setProperty("--mx", `${pendingX - rect.left}px`);
    pendingEl.style.setProperty("--my", `${pendingY - rect.top}px`);
    pendingEl = null;
  }

  function onPointerMove(e: PointerEvent) {
    if (e.pointerType === "touch" || motionQuery.matches) return;
    const target = e.target;
    if (!(target instanceof Element)) return;
    const el = target.closest(SPOTLIGHT_SELECTOR);
    if (!(el instanceof HTMLElement)) return;
    pendingEl = el;
    pendingX = e.clientX;
    pendingY = e.clientY;
    if (!frame) {
      frame = window.requestAnimationFrame(flush);
    }
  }

  document.addEventListener("pointermove", onPointerMove, { passive: true });
  return () => {
    document.removeEventListener("pointermove", onPointerMove);
    if (frame) window.cancelAnimationFrame(frame);
  };
}
