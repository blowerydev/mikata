export interface ClampFloatingOptions {
  padding?: number;
  /** Flip `data-position` (`top`↔`bottom`, `left`↔`right`) when overflowing the viewport. Default: true. */
  flip?: boolean;
}

const FLIP_POSITION: Record<string, string> = {
  top: 'bottom',
  bottom: 'top',
  left: 'right',
  right: 'left',
  'top-start': 'bottom-start',
  'top-end': 'bottom-end',
  'bottom-start': 'top-start',
  'bottom-end': 'top-end',
};

/**
 * Keeps floating content inside the viewport via CSS-variable shifts and
 * automatic opposite-side flipping (`top`↔`bottom`, `left`↔`right`) when
 * `data-position` is set, re-measuring on scroll, resize, and element size changes.
 */
export function clampFloatingElement(
  element: HTMLElement,
  options: ClampFloatingOptions = {},
): () => void {
  if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
    return () => {};
  }

  const padding = options.padding ?? 8;
  const allowFlip = options.flip ?? true;
  const preferredPosition = element.dataset.position;
  let frame = 0;
  let shiftX = 0;
  let shiftY = 0;

  const update = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (allowFlip && preferredPosition && FLIP_POSITION[preferredPosition]) {
        // Measure against preferred placement first to decide whether flipping gives more room.
        if (element.dataset.position !== preferredPosition) {
          element.dataset.position = preferredPosition;
          shiftX = 0;
          shiftY = 0;
          element.style.setProperty('--mkt-floating-shift-x', '0px');
          element.style.setProperty('--mkt-floating-shift-y', '0px');
        }
        const rect0 = element.getBoundingClientRect();
        const top0 = rect0.top - shiftY;
        const bottom0 = rect0.bottom - shiftY;
        const left0 = rect0.left - shiftX;
        const right0 = rect0.right - shiftX;
        const parentRect = element.parentElement?.getBoundingClientRect();
        const anchorTop = parentRect ? parentRect.top : top0;
        const anchorBottom = parentRect ? parentRect.bottom : bottom0;
        const anchorLeft = parentRect ? parentRect.left : left0;
        const anchorRight = parentRect ? parentRect.right : right0;

        const shouldFlip =
          (preferredPosition.startsWith('bottom') && bottom0 > window.innerHeight - padding && anchorTop - padding > window.innerHeight - anchorBottom - padding) ||
          (preferredPosition.startsWith('top') && top0 < padding && window.innerHeight - anchorBottom - padding > anchorTop - padding) ||
          (preferredPosition === 'right' && right0 > window.innerWidth - padding && anchorLeft - padding > window.innerWidth - anchorRight - padding) ||
          (preferredPosition === 'left' && left0 < padding && window.innerWidth - anchorRight - padding > anchorLeft - padding);

        if (shouldFlip) {
          element.dataset.position = FLIP_POSITION[preferredPosition];
          shiftX = 0;
          shiftY = 0;
          element.style.setProperty('--mkt-floating-shift-x', '0px');
          element.style.setProperty('--mkt-floating-shift-y', '0px');
        }
      }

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

  let resizeObserver: ResizeObserver | undefined;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(update);
    resizeObserver.observe(element);
  }

  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', update);
    window.removeEventListener('scroll', update, true);
    resizeObserver?.disconnect();
    if (preferredPosition !== undefined && element.dataset.position !== preferredPosition) {
      element.dataset.position = preferredPosition;
    }
    element.style.removeProperty('--mkt-floating-shift-x');
    element.style.removeProperty('--mkt-floating-shift-y');
  };
}

function shiftInto(start: number, end: number, size: number, padding: number): number {
  if (start < padding) return padding - start;
  if (end > size - padding) return size - padding - end;
  return 0;
}
