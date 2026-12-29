/**
 * Scope-bound subscription helpers.
 *
 * Each helper registers a subscription AND its teardown with the active
 * reactive scope via `onCleanup`. This removes the #1 class of leaks in
 * Mikata code: forgetting to remove an event listener / timer / observer
 * when the owning component or effect disposes.
 *
 * Safe to call in a component body, an `effect()`, or inside another hook.
 * The teardown runs exactly once when the owning scope is disposed.
 */

import { effect, onCleanup } from '@mikata/reactivity';
import { onMount } from './component';
import { isSSR } from './env';

type RefLike<T> = { readonly current: T | null };
type ObserverTarget<T> = T | RefLike<T> | (() => T | null | undefined);

function isRefObject<T>(value: unknown): value is RefLike<T> {
  return (
    (typeof value === 'function' || (typeof value === 'object' && value !== null)) &&
    'current' in value
  );
}

// ---------------------------------------------------------------------------
// useEventListener
// ---------------------------------------------------------------------------

type EventTargetLike = EventTarget;

/**
 * Attach a DOM event listener and auto-remove it when the current scope
 * disposes. No-op during SSR.
 *
 * ```tsx
 * function ScrollTracker() {
 *   const [y, setY] = signal(0);
 *   useEventListener(window, 'scroll', () => setY(window.scrollY));
 *   return <div>y = {y()}</div>;
 * }
 * ```
 */
export function useEventListener<K extends keyof WindowEventMap>(
  target: Window,
  type: K,
  handler: (this: Window, ev: WindowEventMap[K]) => unknown,
  options?: boolean | AddEventListenerOptions
): void;
export function useEventListener<K extends keyof DocumentEventMap>(
  target: Document,
  type: K,
  handler: (this: Document, ev: DocumentEventMap[K]) => unknown,
  options?: boolean | AddEventListenerOptions
): void;
export function useEventListener<K extends keyof HTMLElementEventMap>(
  target: HTMLElement,
  type: K,
  handler: (this: HTMLElement, ev: HTMLElementEventMap[K]) => unknown,
  options?: boolean | AddEventListenerOptions
): void;
export function useEventListener(
  target: EventTargetLike,
  type: string,
  handler: EventListenerOrEventListenerObject,
  options?: boolean | AddEventListenerOptions
): void;
export function useEventListener(
  target: EventTargetLike,
  type: string,
  handler: EventListenerOrEventListenerObject,
  options?: boolean | AddEventListenerOptions
): void {
  if (isSSR()) return;
  target.addEventListener(type, handler, options);
  onCleanup(() => target.removeEventListener(type, handler, options));
}

// ---------------------------------------------------------------------------
// useInterval / useTimeout
// ---------------------------------------------------------------------------

/**
 * Run `fn` every `ms` milliseconds. The timer is cleared when the current
 * scope disposes. No-op during SSR (returns `0`).
 */
export function useInterval(fn: () => void, ms: number): number {
  if (isSSR()) return 0;
  const id = setInterval(fn, ms) as unknown as number;
  onCleanup(() => clearInterval(id));
  return id;
}

/**
 * Run `fn` after `ms` milliseconds. The timer is cleared if the scope
 * disposes first (so pending callbacks never fire against a torn-down
 * component). No-op during SSR (returns `0`).
 */
export function useTimeout(fn: () => void, ms: number): number {
  if (isSSR()) return 0;
  const id = setTimeout(fn, ms) as unknown as number;
  onCleanup(() => clearTimeout(id));
  return id;
}

// ---------------------------------------------------------------------------
// useSubscription - generic .on()/.off() bridge
// ---------------------------------------------------------------------------

/**
 * Subscribe to any emitter-style API and auto-unsubscribe on scope dispose.
 *
 * The `subscribe` callback receives no arguments and must return an
 * unsubscribe function. This is the same shape React's useSyncExternalStore
 * uses and most event libraries (RxJS, nanostores, TipTap transactions,
 * socket.io, etc.) expose or can be adapted to.
 *
 * ```tsx
 * useSubscription(() => {
 *   editor.on('transaction', onTx);
 *   return () => editor.off('transaction', onTx);
 * });
 * ```
 */
export function useSubscription(subscribe: () => () => void): void {
  const unsubscribe = subscribe();
  onCleanup(unsubscribe);
}

// ---------------------------------------------------------------------------
// Observers
// ---------------------------------------------------------------------------

function bindObserverTarget<T>(
  target: ObserverTarget<T>,
  attach: (el: T) => (() => void) | void,
): void {
  if (isRefObject<T>(target)) {
    if (target.current) {
      const cleanup = attach(target.current);
      if (cleanup) onCleanup(cleanup);
    } else {
      onMount(() => {
        if (target.current) return attach(target.current);
      });
    }
    return;
  }

  if (typeof target === 'function') {
    const getter = target as () => T | null | undefined;
    let observed = false;
    effect(() => {
      const el = getter();
      if (el) {
        observed = true;
        return attach(el);
      }
    });
    // Support non-reactive `() => ref.current` getters during component setup:
    // if null before JSX returns, check once after mount.
    if (!observed) {
      onMount(() => {
        if (observed) return;
        const el = getter();
        if (el) {
          observed = true;
          return attach(el);
        }
      });
    }
    return;
  }

  if (target) {
    const cleanup = attach(target);
    if (cleanup) onCleanup(cleanup);
  }
}

/**
 * Observe a DOM element's size. The observer is disconnected on scope
 * dispose. Accepts a direct `Element`, a `Ref<Element>`, or a reactive
 * getter `() => Element | null | undefined` (deferring until mount when a
 * ref isn't attached yet). Returns `null` during SSR.
 */
export function useResizeObserver(
  target: ObserverTarget<Element>,
  callback: ResizeObserverCallback,
  options?: ResizeObserverOptions
): ResizeObserver | null {
  if (isSSR() || typeof ResizeObserver === 'undefined') return null;
  const observer = new ResizeObserver(callback);
  bindObserverTarget(target, (el) => {
    observer.observe(el, options);
    return () => {
      if (typeof observer.unobserve === 'function') observer.unobserve(el);
    };
  });
  onCleanup(() => observer.disconnect());
  return observer;
}

/**
 * Observe DOM mutations on a subtree. The observer is disconnected on
 * scope dispose. Accepts a `Node`, `Ref<Node>`, or getter. Returns `null`
 * during SSR.
 */
export function useMutationObserver(
  target: ObserverTarget<Node>,
  callback: MutationCallback,
  options?: MutationObserverInit
): MutationObserver | null {
  if (isSSR() || typeof MutationObserver === 'undefined') return null;
  const observer = new MutationObserver(callback);
  let active = false;
  bindObserverTarget(target, (el) => {
    if (active) observer.disconnect();
    observer.observe(el, options);
    active = true;
  });
  onCleanup(() => observer.disconnect());
  return observer;
}

/**
 * Observe element visibility. The observer is disconnected on scope
 * dispose. Accepts an `Element`, `Ref<Element>`, or getter. Returns `null`
 * during SSR.
 */
export function useIntersectionObserver(
  target: ObserverTarget<Element>,
  callback: IntersectionObserverCallback,
  options?: IntersectionObserverInit
): IntersectionObserver | null {
  if (isSSR() || typeof IntersectionObserver === 'undefined') return null;
  const observer = new IntersectionObserver(callback, options);
  bindObserverTarget(target, (el) => {
    observer.observe(el);
    return () => {
      if (typeof observer.unobserve === 'function') observer.unobserve(el);
    };
  });
  onCleanup(() => observer.disconnect());
  return observer;
}
