import { useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";

type PillRect = {
  x: number;
  y: number;
  width: number;
  height: number;
  ready: boolean;
};

export function useSlidingIndicator(
  containerRef: RefObject<HTMLElement | null>,
  deps: readonly unknown[],
) {
  const [rect, setRect] = useState<PillRect>({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    ready: false,
  });
  const animatedRef = useRef(false);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const measure = () => {
      const active = container.querySelector<HTMLElement>("button.selected");
      if (!active) {
        setRect((prev) => (prev.ready ? { ...prev, ready: false } : prev));
        return;
      }
      const next: PillRect = {
        x: active.offsetLeft,
        y: active.offsetTop,
        width: active.offsetWidth,
        height: active.offsetHeight,
        ready: true,
      };
      setRect((prev) => {
        if (prev.ready && !animatedRef.current) {
          animatedRef.current = true;
        }
        if (
          prev.ready === next.ready &&
          prev.x === next.x &&
          prev.y === next.y &&
          prev.width === next.width &&
          prev.height === next.height
        ) {
          return prev;
        }
        return next;
      });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const className =
    "seg-indicator" +
    (rect.ready ? " is-ready" : "") +
    (animatedRef.current ? " is-animated" : "");

  const style = rect.ready
    ? {
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`,
      }
    : undefined;

  return { className, style };
}
