import { clampViewportScale } from "../core/renderer.js";
import type { Viewport } from "../core/types.js";

export interface PanZoomOptions {
  getViewport: () => Viewport;
  onChange: (viewport: Viewport) => void;
  isZoomEnabled: () => boolean;
  isPanEnabled: () => boolean;
}

export function attachPanZoom(element: HTMLElement | SVGElement, options: PanZoomOptions) {
  let dragging = false;
  let dragged = false;
  let pointerId = -1;
  let startX = 0;
  let startY = 0;
  let startViewport: Viewport = { scale: 1, x: 0, y: 0 };

  const onWheel = (event: WheelEvent) => {
    if (!options.isZoomEnabled()) return;
    event.preventDefault();
    const current = options.getViewport();
    const scale = clampViewportScale(current.scale * Math.exp(-event.deltaY * 0.0015));
    const rect = element.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const ratio = scale / current.scale;
    options.onChange({
      scale,
      x: px - (px - current.x) * ratio,
      y: py - (py - current.y) * ratio,
    });
  };

  const onPointerDown = (event: PointerEvent) => {
    if (!options.isPanEnabled() || event.button !== 0) return;
    dragging = true;
    dragged = false;
    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    startViewport = options.getViewport();
    element.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!dragging || event.pointerId !== pointerId) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (Math.abs(dx) + Math.abs(dy) > 3) dragged = true;
    if (!dragged) return;
    options.onChange({ ...startViewport, x: startViewport.x + dx, y: startViewport.y + dy });
  };

  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return;
    dragging = false;
    element.releasePointerCapture?.(event.pointerId);
  };

  const suppressClickAfterDrag = (event: MouseEvent) => {
    if (!dragged) return;
    event.preventDefault();
    event.stopPropagation();
    dragged = false;
  };

  const onDoubleClick = () => options.onChange({ scale: 1, x: 0, y: 0 });

  const eventTarget = element as EventTarget;
  eventTarget.addEventListener("wheel", onWheel as EventListener, { passive: false });
  eventTarget.addEventListener("pointerdown", onPointerDown as EventListener);
  eventTarget.addEventListener("pointermove", onPointerMove as EventListener);
  eventTarget.addEventListener("pointerup", onPointerUp as EventListener);
  eventTarget.addEventListener("pointercancel", onPointerUp as EventListener);
  eventTarget.addEventListener("click", suppressClickAfterDrag as EventListener, true);
  eventTarget.addEventListener("dblclick", onDoubleClick);

  return () => {
    eventTarget.removeEventListener("wheel", onWheel as EventListener);
    eventTarget.removeEventListener("pointerdown", onPointerDown as EventListener);
    eventTarget.removeEventListener("pointermove", onPointerMove as EventListener);
    eventTarget.removeEventListener("pointerup", onPointerUp as EventListener);
    eventTarget.removeEventListener("pointercancel", onPointerUp as EventListener);
    eventTarget.removeEventListener("click", suppressClickAfterDrag as EventListener, true);
    eventTarget.removeEventListener("dblclick", onDoubleClick);
  };
}
