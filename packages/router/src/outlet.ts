/**
 * routeOutlet() - renders the matched route component at the current depth.
 * provideRouter() - provides the router to the component tree via context.
 *
 * Follows the same DOM-swapping pattern as show() in control-flow.ts:
 * renderEffect + createScope + replaceChild.
 */

import {
  renderEffect,
  createScope,
  computed,
  onCleanup,
  getCurrentScope,
  runWithOwner,
  untrack,
  type Scope,
} from '@mikata/reactivity';
import {
  createContext,
  provide,
  inject,
  _createComponent,
  _fragmentRoot,
} from '@mikata/runtime';
import type { Router, NormalizedRoute } from './types';

// ---------------------------------------------------------------------------
// Contexts
// ---------------------------------------------------------------------------

interface RouterContextValue {
  router: Router;
}

interface OutletContextValue {
  depth: number;
}

const RouterContext = createContext<RouterContextValue>();
const OutletContext = createContext<OutletContextValue>({ depth: 0 });

// ---------------------------------------------------------------------------
// provideRouter
// ---------------------------------------------------------------------------

/**
 * Provide the router instance to the component tree.
 * Must be called inside a component setup function.
 *
 * Usage:
 *   function App() {
 *     provideRouter(router);
 *     return <div>{routeOutlet()}</div>;
 *   }
 */
export function provideRouter(router: Router): void {
  provide(RouterContext, { router });
  provide(OutletContext, { depth: 0 });
}

// ---------------------------------------------------------------------------
// routeOutlet
// ---------------------------------------------------------------------------

/**
 * Render the matched route component at the current depth.
 * Returns a DOM node that reactively swaps when the route changes.
 *
 * Usage:
 *   function Layout() {
 *     return <div>{routeOutlet()}</div>;
 *   }
 */
export function routeOutlet(): Node {
  const routerCtx = inject(RouterContext);
  const { router } = routerCtx;
  const { depth } = inject(OutletContext);

  let currentNode: Node = document.createComment('route-outlet');
  let currentScope: Scope | null = null;
  // Distinguishes "no render yet" from "last render had no match" — both
  // have a null route key, but only the latter should short-circuit the
  // swap. Without this guard, an initial no-match URL would never run the
  // `notFound` branch because `null === null` returned early.
  let hasRendered = false;
  let currentKey: string | null = null;
  let currentView: 'pending' | 'error' | 'page' = 'page';

  // Track which route component is rendered at this depth
  const matchAtDepth = computed(() => {
    const route = router.route();
    return route.matches[depth] ?? null;
  });

  /**
   * Provide both RouterContext and OutletContext into a child scope.
   * This ensures nested routeOutlet() calls can inject the router
   * even when the scope chain crosses renderEffect boundaries.
   */
  function provideChildContexts(nextDepth: number): void {
    provide(RouterContext, routerCtx);
    provide(OutletContext, { depth: nextDepth });
  }

  // The mounted route outlives the effect run that created it, so it
  // belongs to the owner rather than the effect's per-run scope.
  const owner = getCurrentScope();

  renderEffect(() => {
    const match = matchAtDepth();
    const routeDef = match?.route;
    const key = routeDef?.fullPath ?? null;

    const error = router.navigationError();
    const pending = router.pending();
    const leaf = depth === router.route().matches.length - 1;
    // A new leaf waits for its data. Revalidating the same component
    // preserves local state unless an explicit fallback was requested.
    const waiting = !routeDef || (!routeDef.module && routeDef.lazy) ||
      (leaf && (key !== currentKey || currentView !== 'page' || router.views.lazyFallback));
    const view = error && depth === 0 ? 'error' : pending && waiting ? 'pending' : 'page';
    if (hasRendered && key === currentKey && view === currentView) return;
    hasRendered = true;
    currentKey = key;
    currentView = view;
    untrack(() => runWithOwner(owner, () => swap(routeDef, error)));
  });

  function swap(routeDef: NormalizedRoute | undefined, error: Error | null): void {
    currentScope?.dispose();
    let newNode: Node;
    currentScope = createScope(() => {
      provideChildContexts(depth + 1);
      newNode = _fragmentRoot(() => {
        if (currentView === 'error' && error) {
          return router.views.errorFallback?.(error, router.retry) ?? retryView(router.retry);
        }
        if (currentView === 'pending') {
          return router.views.lazyFallback?.() ?? document.createComment('route:pending');
        }
        if (!routeDef) return router.views.notFound?.() ?? document.createComment('route:empty');
        if (routeDef.module) return _createComponent(routeDef.module.default, {});
        return routeDef.component?.() ?? document.createComment('route:no-component');
      });
    });

    // Swap in DOM
    if (currentNode.parentNode) {
      currentNode.parentNode.replaceChild(newNode!, currentNode);
    }
    currentNode = newNode!;
  }

  return currentNode;
}

function retryView(retry: () => void): Node {
  const panel = document.createElement('div');
  panel.setAttribute('role', 'alert');
  panel.textContent = 'Unable to load this page. ';
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Retry';
  button.addEventListener('click', retry);
  onCleanup(() => button.removeEventListener('click', retry));
  panel.appendChild(button);
  return panel;
}

// Re-export contexts for hooks
export { RouterContext, OutletContext };
