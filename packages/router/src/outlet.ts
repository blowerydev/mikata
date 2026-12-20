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
  lazy as lazyComponent,
  _fragmentRoot,
} from '@mikata/runtime';
import type { Router, RouterOptions, NormalizedRoute, TransitionOptions } from './types';

// ---------------------------------------------------------------------------
// Contexts
// ---------------------------------------------------------------------------

interface RouterContextValue {
  router: Router & { _options: RouterOptions; _normalizedRoutes: NormalizedRoute[]; _componentGuards: Set<any> };
  /**
   * Normalised base path the router was created with - always without
   * a trailing slash, `''` when absent. Link reads this to prefix
   * `<a href>` attributes so SSR, right-click-open, and no-JS paints
   * all land on the correct URL when the app is hosted under a
   * sub-path (e.g. GitHub Pages at `/mikata/`).
   */
  base: string;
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
  const routerAny = router as unknown as {
    _options?: { base?: string };
  };
  const rawBase = routerAny._options?.base ?? '';
  // Normalise: strip trailing slash, keep leading one. `'/mikata/'` →
  // `'/mikata'`; `''` / `'/'` both collapse to `''`.
  const base =
    rawBase && rawBase !== '/' ? rawBase.replace(/\/+$/, '') : '';
  provide(RouterContext, { router: router as any, base });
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
export function routeOutlet(options?: {
  transition?: TransitionOptions;
}): Node {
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

    // Same route component - don't swap
    if (hasRendered && key === currentKey) return;
    hasRendered = true;
    currentKey = key;

    // Route setup runs untracked: a signal read while building the route
    // must not re-run this effect.
    untrack(() => runWithOwner(owner, () => swap(routeDef)));
  });

  function swap(routeDef: NormalizedRoute | undefined): void {
    // Dispose previous scope
    if (currentScope) {
      currentScope.dispose();
      currentScope = null;
    }

    let newNode: Node;

    if (!routeDef) {
      // No match at this depth - show notFound or empty
      const notFound = (router as any)._options.notFound;
      if (notFound) {
        const scope = createScope(() => {
          provideChildContexts(depth + 1);
          newNode = _fragmentRoot(notFound);
        });
        currentScope = scope;
      } else {
        newNode = document.createComment('route:empty');
      }
    } else if (routeDef.lazy) {
      // Lazy-loaded route component
      const LazyComp = lazyComponent(routeDef.lazy, {
        fallback: (router as any)._options.lazyFallback,
      });
      const scope = createScope(() => {
        provideChildContexts(depth + 1);
        newNode = LazyComp({});
      });
      currentScope = scope;
    } else if (routeDef.component) {
      // Direct component
      const scope = createScope(() => {
        provideChildContexts(depth + 1);
        newNode = _fragmentRoot(routeDef.component!);
      });
      currentScope = scope;
    } else {
      newNode = document.createComment('route:no-component');
    }

    // Swap in DOM
    if (currentNode.parentNode) {
      currentNode.parentNode.replaceChild(newNode!, currentNode);
    }
    currentNode = newNode!;
  }

  return currentNode;
}

// Re-export contexts for hooks
export { RouterContext, OutletContext };
