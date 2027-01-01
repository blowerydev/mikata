/**
 * lazy() - code-split components via dynamic import().
 *
 * Wraps a dynamic import that resolves to a component module.
 * Returns a component function that renders a fallback while loading,
 * then swaps in the real component once loaded. On error, renders
 * an error fallback if provided.
 *
 * Usage:
 *   const Dashboard = lazy(() => import('./Dashboard'));
 *
 *   // With fallback:
 *   const Dashboard = lazy(() => import('./Dashboard'), {
 *     fallback: () => <Spinner />,
 *     error: (err, retry) => <button onClick={retry}>Retry</button>,
 *   });
 *
 *   // In JSX - used like any other component:
 *   <Dashboard userId={userId()} />
 */

import {
  createScope,
  getCurrentScope,
  onCleanup,
  setCurrentScope,
  type Scope,
} from '@mikata/reactivity';
import { _createComponent } from './component';
import { renderBranch } from './control-flow';
import { isSSR } from './env';
import { hydration, isHydrating } from './hydration';
import { isMktSlot } from './dom';
import { markWrapper } from './server-marks';

/**
 * Options for lazy().
 */
export interface LazyOptions {
  /** Rendered while the dynamic import is in flight */
  fallback?: () => Node;
  /** Rendered if the dynamic import fails. Receives the error and a retry function. */
  error?: (err: Error, retry: () => void) => Node;
}

/**
 * A module that exports a component as its default or a named export.
 */
type ComponentModule<P extends Record<string, unknown>> = {
  default: (props: P) => Node | null;
} | {
  [key: string]: (props: P) => Node | null;
};

/**
 * A lazy component is callable like a normal component, with a
 * `preload()` method bolted on for prefetching. Preloading on hover
 * or during route preparation lets `lazy()` resolve synchronously
 * on the first real render — which is what hydration needs, since a
 * placeholder node during hydration breaks adoption.
 */
export type LazyComponentFn<P extends Record<string, unknown>> = ((
  props: P,
) => Node) & {
  preload(): Promise<void>;
};

/** On the element of a component that the server did not have yet. */
const LOADING_ATTRIBUTE = 'data-mkt-loading';
/** On the `<mkt-slot>` of a component with several nodes. The caller may have entered it already. */
const SLOT_ATTRIBUTE = 'data-mkt-lazy';

/**
 * Create a lazy-loaded component wrapper.
 *
 * The loader function should return a dynamic import() that resolves
 * to a module with a default export (the component function).
 */
export function lazy<P extends Record<string, unknown>>(
  loader: () => Promise<{ default: (props: P) => Node | null }>,
  options?: LazyOptions
): LazyComponentFn<P> {
  let resolved: ((props: P) => Node | null) | null = null;
  let loadError: Error | null = null;
  let loadPromise: Promise<void> | null = null;

  function load(): Promise<void> {
    if (loadPromise) return loadPromise;

    loadPromise = loader()
      .then((mod) => {
        resolved = mod.default;
        loadError = null;
        if (__DEV__ && typeof resolved !== 'function') {
          console.error(
            `[mikata] lazy() loaded a module that does not have a default export. ` +
            `The module should export a component function as its default export.`
          );
        }
      })
      .catch((err) => {
        loadError = err instanceof Error ? err : new Error(String(err));
        loadPromise = null; // allow retry
        if (__DEV__) {
          console.error(`[mikata] lazy() failed to load component:`, err);
        }
      });

    return loadPromise;
  }

  function LazyComponent(props: P): Node {
    // Already resolved - render immediately
    if (resolved) {
      // One node, so that hydration can tell what of the server's belongs to it.
      const root = renderBranch(() => _createComponent(resolved!, props)) as Element;
      if (isSSR() && isMktSlot(root)) root.setAttribute(SLOT_ATTRIBUTE, '');
      return root;
    }

    // Create a placeholder that swaps when loaded
    const container = document.createElement('div');
    container.style.display = 'contents';
    if (isSSR()) {
      container.setAttribute(LOADING_ATTRIBUTE, '');
      markWrapper(container);
    }
    let showsServerContent = false;

    let currentScope: Scope | null = null;
    // Capture the scope that owned us at call time so the post-load
    // swap sees the same context chain (router, loader data, etc.)
    // even though it fires from a microtask where `currentScope` would
    // otherwise be null.
    const ownerScope = getCurrentScope();
    // Register even without a fallback so createLazyScope retains this
    // owner and a run-scope reset also cancels its pending work.
    let cancelled = false;
    if (ownerScope) onCleanup(() => { cancelled = true; });
    function runInOwner<T>(fn: () => T): T {
      const prev = setCurrentScope(ownerScope);
      try {
        return fn();
      } finally {
        setCurrentScope(prev);
      }
    }

    function renderFallback() {
      clear();
      if (options?.fallback) {
        currentScope = runInOwner(() =>
          createScope(() => {
            container.appendChild(options.fallback!());
          }),
        );
      } else {
        container.appendChild(document.createComment('lazy:loading'));
      }
    }

    function renderError(err: Error) {
      if (showsServerContent && !options?.error) return;
      clear();
      if (options?.error) {
        currentScope = runInOwner(() =>
          createScope(() => {
            container.appendChild(options.error!(err, retry));
          }),
        );
      } else {
        container.appendChild(
          document.createComment(__DEV__ ? `lazy:error - ${err.message}` : 'lazy:error'),
        );
      }
    }

    function renderComponent() {
      clear();
      if (resolved) {
        currentScope = runInOwner(() =>
          createScope(() => {
            container.appendChild(_createComponent(resolved!, props));
          }),
        );
      }
    }

    function clear() {
      // Everything in the container is ours, however many nodes it became.
      showsServerContent = false;
      container.textContent = '';
      if (currentScope) {
        currentScope.dispose();
        currentScope = null;
      }
    }

    function finishLoad() {
      // Being detached does not mean that it is gone: a pending Suspense may
      // hold it. Without an owner there is nothing else to go by.
      if (cancelled || (!ownerScope && !container.parentNode)) return;
      if (resolved) renderComponent();
      else if (loadError) renderError(loadError);
    }

    function retry() {
      if (cancelled) return;
      loadError = null;
      loadPromise = null;
      renderFallback();
      load().then(finishLoad);
    }

    // The server may have rendered the component, and then that is better to
    // show while loading than the fallback.
    const next = isHydrating() ? (hydration!.peekNext() as Element | null) : null;
    if (next?.nodeType === 1 && !next.hasAttribute(LOADING_ATTRIBUTE)) {
      const parent = next.parentNode as Element;
      parent.insertBefore(container, next);
      const isAll = parent.hasAttribute(SLOT_ATTRIBUTE);
      do container.appendChild(hydration!.adoptNext()!);
      while (isAll && hydration!.peekNext());
      showsServerContent = true;
    } else {
      renderFallback();
    }

    // Start loading
    load().then(finishLoad);

    return container;
  }

  // Preserve name for devtools
  Object.defineProperty(LazyComponent, 'name', {
    value: `Lazy(${loader.name || '...'})`,
  });

  /**
   * Preload the component without rendering it.
   * Useful for prefetching on hover or route preparation.
   */
  (LazyComponent as LazyComponentFn<P>).preload = (): Promise<void> => load();

  return LazyComponent as LazyComponentFn<P>;
}
