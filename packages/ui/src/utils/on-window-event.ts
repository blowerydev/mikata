import { useEventListener } from '@mikata/runtime';

/**
 * Attach an event listener to `window`, cleaned up on scope disposal.
 * Typed shorthand for `useEventListener(window, ...)`.
 *
 * Usage:
 *   onWindowEvent('resize', () => ...);
 */
export function onWindowEvent<K extends keyof WindowEventMap>(
  event: K,
  handler: (event: WindowEventMap[K]) => void,
  options?: boolean | AddEventListenerOptions
): void {
  useEventListener(window, event, handler, options);
}
