import { suppressLeakTracking } from '@mikata/reactivity';
import { isSSR } from './env';

/**
 * Event delegation. Compiler emits `_delegate(el, "click", h)` instead of
 * `el.addEventListener("click", h)` for bubbling events — for a 10k-row list
 * that's 10k listener registrations collapsed to one document-level listener
 * per event type. Handlers are stashed as `el.$$click = h` and found by
 * walking from `e.target` up through parents.
 */
const DELEGATED_EVENTS = new Set<string>();
const DELEGATED_EVENT_PROPS = new Map<string, string>();

function delegatedEventHandler(e: Event): void {
  const prop = DELEGATED_EVENT_PROPS.get(e.type) ?? `$$${e.type}`;
  const target = e.target as Node | null;
  let node: Node | null =
    target && (target as { shadowRoot?: ShadowRoot | null }).shadowRoot && e.composedPath
      ? ((e.composedPath()[0] as Node | undefined) ?? target)
      : target;
  let definedCurrentTarget = false;
  while (node) {
    const handler = (node as unknown as Record<string, EventListener | undefined>)[prop];
    if (handler && !(node as unknown as { disabled?: boolean }).disabled) {
      // Override currentTarget lazily only when a handler is actually invoked,
      // avoiding Object.defineProperty overhead on non-matching bubbling events.
      if (!definedCurrentTarget) {
        definedCurrentTarget = true;
        Object.defineProperty(e, 'currentTarget', {
          configurable: true,
          get() {
            return node || document;
          },
        });
      }
      handler.call(node, e);
      if (e.cancelBubble) return;
    }
    node = node.parentNode || ((node as unknown as { host?: Node | null }).host ?? null);
  }
}

export function _delegate(
  el: Element,
  eventName: string,
  handler: EventListener
): void {
  // On the server the handler is unreachable (no runtime events) — skip the
  // `$$` stash and don't populate DELEGATED_EVENTS, otherwise the shim's
  // document would claim the event and the real `document.addEventListener`
  // wouldn't get attached the next time we run on the client.
  if (isSSR()) return;
  let prop = DELEGATED_EVENT_PROPS.get(eventName);
  if (!prop) {
    prop = `$$${eventName}`;
    DELEGATED_EVENT_PROPS.set(eventName, prop);
  }
  (el as unknown as Record<string, EventListener>)[prop] = handler;
  if (!DELEGATED_EVENTS.has(eventName)) {
    DELEGATED_EVENTS.add(eventName);
    // Page-lifetime listener registered once per event type. Suppressed
    // from leak counting because it has no per-component cleanup point;
    // the document outlives every effect that triggers this branch.
    suppressLeakTracking(() =>
      document.addEventListener(eventName, delegatedEventHandler),
    );
  }
}
