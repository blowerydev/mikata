/**
 * Component creation and lifecycle.
 *
 * Components are plain functions that run once (setup pattern).
 * Each component gets its own reactive scope for automatic cleanup.
 */

import {
  createLazyScope,
  createScope,
  getCurrentScope,
  onCleanup,
  onError,
  runWithOwner,
  untrack,
  type Scope,
} from '@mikata/reactivity';
import { trackComponent } from './devtools';
import { isDetachedRoot, isHydrating, placeDetached, placeUnclaimed } from './adopt';
import { rebuildOnMismatch } from './dom';
import { isSSR } from './env';

const SCOPE_KEY = '__mikata_scope';

/**
 * Create a component instance. Called by the compiled JSX output
 * for uppercase JSX tags (e.g., <Counter />).
 *
 * Wraps the component function in a reactive scope so all effects
 * created inside are automatically disposed when the component is removed.
 */
export function _createComponent<P extends Record<string, unknown>>(
  Comp: (props: P) => Node | null,
  props: P
): Node {
  // Freeze props in dev so `props.foo = x` throws a clear TypeError instead of
  // silently mutating the parent's prop bag. `freeze` is shallow and doesn't
  // interfere with getter-backed reactive props - it only blocks reassignment.
  if (__DEV__ && props && typeof props === 'object' && !Object.isFrozen(props)) {
    Object.freeze(props);
  }
  let result: Node | null = null;
  // Setup runs untracked: components are often created inside a parent's
  // render effect (`_insert`, control-flow branches), and a signal read in
  // the component body must not subscribe that effect - otherwise every
  // change would dispose and re-create the component.
  // In production, presentational components with no effects/cleanups/context
  // skip Scope allocation entirely via `createLazyScope`.
  const setup = (): void => {
    result = untrack(() => Comp(props));
  };
  const create = (): Scope | null => (__DEV__ ? createScope(setup) : createLazyScope(setup));
  const scope = isHydrating() ? rebuildOnMismatch(create, Comp.name || 'Anonymous') : create();
  if (__DEV__ && scope) {
    scope.label = Comp.name || 'Anonymous';
  }

  if (!result) {
    if (__DEV__) {
      console.warn(
        `[mikata] Component "${Comp.name || 'Anonymous'}" returned null or undefined. ` +
        `Components should return a DOM node.`
      );
    }
    result = document.createComment('empty component');
  }

  // A component may return a node it was passed (`return props.title`).
  if (isDetachedRoot(result)) {
    const nodes = placeDetached(result);
    if (nodes.length === 1) result = nodes[0]!;
  }
  placeUnclaimed(result);

  // Attach scope to the root node for cleanup (skipped for static prod components).
  if (scope) {
    (result as any)[SCOPE_KEY] = scope;
  }

  if (__DEV__ && !isSSR() && scope) {
    trackComponent(Comp.name || 'Anonymous', result, scope);
  }

  return result;
}

/**
 * Dispose the scope attached to a component's root node. Used by lazy()
 * and HMR; other control flow disposes the owning scope directly.
 */
export function disposeComponent(node: Node): void {
  const scope = (node as any)[SCOPE_KEY] as Scope | undefined;
  if (scope) {
    scope.dispose();
    delete (node as any)[SCOPE_KEY];
  }
}

/**
 * When `node` holds the scope of a component around `own`, detach that scope
 * and return a function that attaches it to another node. Otherwise returns null.
 */
export function moveComponentScope(
  node: Node,
  own: Scope | null
): ((target: Node) => void) | null {
  const scope = (node as any)[SCOPE_KEY] as Scope | undefined;
  if (!scope || !own) return null;
  // Control flow in the component may have put another component's node there.
  for (let s: Scope | null = scope; s; s = s.parent) if (s === own) return null;
  delete (node as any)[SCOPE_KEY];
  return (target) => {
    (target as any)[SCOPE_KEY] = scope;
  };
}

/** On the scope of content that is not in the page yet: what to run once it is. */
export const MOUNT_QUEUE_KEY = Symbol('mikata:mount-queue');

/** `waiting` is null while nothing holds the content back. */
export interface MountQueue { waiting: (() => void)[] | null }

/** The queue of the closest content around `scope` that still waits. */
function findMountQueue(scope: Scope | null): MountQueue | null {
  for (let s = scope; s; s = s.parent) {
    const queue = s.getContext(MOUNT_QUEUE_KEY) as MountQueue | undefined;
    if (queue?.waiting) return queue;
  }
  return null;
}

/** Run what waited for the content of `queue`, which is in place now. */
export function releaseMountQueue(queue: MountQueue): void {
  const waiting = queue.waiting;
  queue.waiting = null;
  waiting?.forEach((run) => queueMicrotask(run));
}

/**
 * Register a callback to run after the component is mounted to the DOM. In a
 * `Suspense` that is still waiting, that is when its children are shown.
 *
 * The callback runs inside the component's owning scope, so `onCleanup()`,
 * `inject()`, and scope-bound hooks (`useResizeObserver`, `useEventListener`,
 * etc.) bind to that scope cleanly. If the callback returns a cleanup
 * function, it is registered on the owning scope (matching `effect()`).
 */
export function onMount(fn: () => void | (() => void)): void {
  // `onMount` is a browser lifecycle hook — there is no "mount" server-side.
  // Skip entirely during SSR so user code that touches `window`, refs, or
  // DOM APIs doesn't throw inside a string-building render.
  if (isSSR()) return;
  // Schedule after the current synchronous setup completes. Skip the
  // callback if the owning scope was disposed in the meantime (e.g. a
  // branch that mounted and unmounted within the same tick).
  const scope = getCurrentScope();
  const run = (): void => {
    if (scope?.disposed) return;
    const queue = findMountQueue(scope);
    if (queue) {
      queue.waiting!.push(run);
      return;
    }
    const cleanup = runWithOwner(scope, fn);
    if (typeof cleanup === 'function') {
      if (scope && !scope.disposed) {
        scope.addCleanup(cleanup);
      } else if (scope?.disposed) {
        cleanup();
      }
    }
  };
  queueMicrotask(run);
}

// onCleanup and onError are re-exported from @mikata/reactivity
export { onCleanup, onError };

/**
 * A mutable ref container for holding a DOM element reference.
 */
export interface Ref<T = HTMLElement> {
  current: T | null;
  /** Call with an element to set .current - usable as a ref callback */
  (el: T): void;
}

/**
 * Create a ref for capturing a DOM element from JSX.
 *
 * Can be used as a callback (`ref={myRef}`) or read via `.current`:
 *   const myRef = createRef<HTMLInputElement>();
 *   <input ref={myRef} />
 *   onMount(() => myRef.current?.focus());
 */
export function createRef<T = HTMLElement>(): Ref<T> {
  const ref = ((el: T) => {
    ref.current = el;
  }) as Ref<T>;
  ref.current = null;
  return ref;
}

