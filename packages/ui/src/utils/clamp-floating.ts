export interface ClampFloatingOptions {
  padding?: number;
}

/**
 * Applies small CSS-variable shifts that keep simple absolute-positioned
 * floating content inside the viewport.
 */
export function clampFloatingElement(
  element: HTMLElement,
  options: ClampFloatingOptions = {},
): () => void {
  if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
    return () => {};
  }

  const padding = options.padding ?? 8;
  let frame = 0;
  let shiftX = 0;
  let shiftY = 0;

  const update = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const rect = element.getBoundingClientRect();
      // The rect includes the shift from the last measurement.
      shiftX = shiftInto(rect.left - shiftX, rect.right - shiftX, window.innerWidth, padding);
      shiftY = shiftInto(rect.top - shiftY, rect.bottom - shiftY, window.innerHeight, padding);

      element.style.setProperty('--mkt-floating-shift-x', `${shiftX}px`);
      element.style.setProperty('--mkt-floating-shift-y', `${shiftY}px`);
    });
  };

  update();
  window.addEventListener('resize', update);
  window.addEventListener('scroll', update, true);

  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', update);
    window.removeEventListener('scroll', update, true);
    element.style.removeProperty('--mkt-floating-shift-x');
    element.style.removeProperty('--mkt-floating-shift-y');
  };
}

function shiftInto(start: number, end: number, size: number, padding: number): number {
  if (start < padding) return padding - start;
  if (end > size - padding) return size - padding - end;
  return 0;
}
