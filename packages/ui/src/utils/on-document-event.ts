import { useEventListener } from '@mikata/runtime';

/**
 * Attach an event listener to `document`, cleaned up on scope disposal.
 * Typed shorthand for `useEventListener(document, ...)`.
 *
 * Usage:
 *   onDocumentEvent('keydown', (e) => ...);
 */
export function onDocumentEvent<K extends keyof DocumentEventMap>(
  event: K,
  handler: (event: DocumentEventMap[K]) => void,
  options?: boolean | AddEventListenerOptions
): void {
  useEventListener(document, event, handler, options);
}
