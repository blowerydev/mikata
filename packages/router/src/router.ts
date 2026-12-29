/**
 * Core router - createRouter() factory.
 *
 * Owns signal state, orchestrates navigation (guards, history, signals,
 * scroll restoration), and exposes the Router interface.
 */

import { signal, computed } from '@mikata/reactivity';
import type {
  Router,
  RouterOptions,
  MatchedRoute,
  NavigateTarget,
  NavigateOptions,
  NavigationResult,
  SearchParamsOptions,
  HistoryAdapter,
  HistoryLocation,
  RouteGuard,
} from './types';
import { normalizeRoutes, collectGuards, mergeMeta } from './route-definition';
import { matchRouteTree } from './matching';
import { parseSearchParams, serializeSearchParams } from './search-params';
import { createBrowserHistory, createHashHistory, createMemoryHistory } from './history';
import { createNavigation } from './navigation';
import { runGuards } from './guards';
import { createScrollManager, type ScrollManager } from './scroll';
import { normalizeBase, requestUrl, resolveTarget } from './path';

// ---------------------------------------------------------------------------
// createRouter
// ---------------------------------------------------------------------------

export function createRouter(options: RouterOptions): Router {
  const {
    routes: rawRoutes,
    history: historyMode = 'browser',
    scrollBehavior,
    notFound,
    beforeNavigate,
    afterNavigate,
  } = options;

  // Normalize routes
  const base = normalizeBase(options.base);
  const normalizedRoutes = normalizeRoutes(rawRoutes);

  // Create history adapter
  let history: HistoryAdapter;
  if (typeof historyMode === 'object' && historyMode !== null) {
    history = historyMode;
  } else if (historyMode === 'hash') {
    history = createHashHistory();
  } else if (historyMode === 'memory') {
    history = createMemoryHistory();
  } else {
    history = createBrowserHistory(base);
  }

  // Global guards
  const globalGuards: RouteGuard[] = beforeNavigate
    ? Array.isArray(beforeNavigate)
      ? beforeNavigate
      : [beforeNavigate]
    : [];

  const afterGuards = afterNavigate
    ? Array.isArray(afterNavigate)
      ? afterNavigate
      : [afterNavigate]
    : [];

  // Component-level guards (registered via useGuard)
  const componentGuards = new Set<RouteGuard>();

  // Scroll manager
  let scrollManager: ScrollManager | null = null;
  if (scrollBehavior !== false && typeof window !== 'undefined') {
    scrollManager = createScrollManager(scrollBehavior);
  }

  // --- Reactive State ---
  const emptyRoute: MatchedRoute = {
    path: '/',
    params: {},
    searchParams: {},
    meta: {},
    hash: '',
    matches: [],
  };

  const [currentRoute, setCurrentRoute] = signal<MatchedRoute>(emptyRoute);
  const [guarding, setIsNavigating] = signal(false);
  const [location, setLocation] = signal(history.location);
  const work = createNavigation(options.prepare, base);
  const isNavigating = computed(() => guarding() || work.pending());
  let disposed = false;
  let attempt: AbortController | undefined;
  function beginAttempt() {
    attempt?.abort();
    attempt = new AbortController();
    return attempt.signal;
  }

  // Derived signals
  const params = computed(() => currentRoute().params);
  const searchParamsSignal = computed(() => currentRoute().searchParams);
  const path = computed(() => currentRoute().path);
  const hash = computed(() => currentRoute().hash);

  // --- Initial route resolution ---
  const initialRoute = resolveAndSet(
    history.location.pathname,
    history.location.search,
    history.location.hash,
  );

  const initialGuards =
    options.runInitialGuards !== false
      ? [
          ...globalGuards,
          ...(initialRoute.matches.length > 0 ? collectGuards(initialRoute.matches) : []),
        ]
      : [];

  let initialReady: Promise<void> = Promise.resolve();
  if (initialGuards.length > 0) {
    const initSignal = beginAttempt();
    setIsNavigating(true);
    initialReady = runGuards(initialGuards, initialRoute, null, initSignal)
      .then(async (result) => {
        if (initSignal.aborted || disposed) return;
        if (result === true) {
          work.start(currentRoute(), history.location, true);
          await work.whenReady();
          return;
        }
        if (result === false) {
          return;
        }
        // Redirect from initial guard
        await navigate(result, { replace: true });
        await work.whenReady();
      })
      .finally(() => {
        if (!initSignal.aborted) setIsNavigating(false);
      });
  } else {
    work.start(initialRoute, history.location, true);
  }

  // --- Listen for history changes (back/forward) ---
  // Set while the router writes history itself, so the listener only
  // handles moves made outside the router (back/forward, history.go).
  let ownHistoryWrite = false;
  // Set while reverting a blocked back/forward move, so the resulting
  // history event isn't treated as a fresh navigation.
  let revertingPop = false;
  // History position of the current route, for reverting blocked pops.
  let currentIndex = history.location.index;

  function applyLocation(location: HistoryLocation): void {
    const prevRoute = currentRoute();
    if (scrollManager) {
      scrollManager.save(prevRoute.path);
    }
    resolveAndSet(location.pathname, location.search, location.hash);
    setLocation(location);
    currentIndex = location.index;
    const route = currentRoute();
    work.start(route, location, false, () => scrollManager?.restore(route.path));
    for (const fn of afterGuards) fn(route, prevRoute);
  }

  const unlisten = history.listen((location) => {
    if (ownHistoryWrite) return;
    if (revertingPop) {
      revertingPop = false;
      currentIndex = location.index;
      return;
    }
    void handleHistoryMove(location);
  });

  /**
   * Back/forward (and any other external history move): the URL has
   * already changed, so guards decide whether to accept it or move the
   * history back to where the router was.
   */
  async function handleHistoryMove(location: HistoryLocation): Promise<void> {
    if (disposed) return;
    const signal = beginAttempt();
    const prevRoute = currentRoute();
    const target = buildRoute(location.pathname, location.search, location.hash);
    const guards = [
      ...globalGuards,
      ...(target.matches.length > 0 ? collectGuards(target.matches) : []),
      ...componentGuards,
    ];
    if (guards.length === 0) {
      setIsNavigating(false);
      applyLocation(location);
      return;
    }

    setIsNavigating(true);
    try {
      const result = await runGuards(guards, target, prevRoute, signal);
      if (signal.aborted) return;
      if (result === true) {
        applyLocation(location);
        return;
      }
      if (result === false) {
        const delta =
          currentIndex !== undefined && location.index !== undefined
            ? currentIndex - location.index
            : 0;
        if (delta !== 0) {
          revertingPop = true;
          history.go(delta);
        }
        return;
      }
      // Redirect: replace the entry the user moved to.
      await navigate(result, { replace: true });
    } catch (err) {
      if (!signal.aborted) throw err;
    } finally {
      if (!signal.aborted) setIsNavigating(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Route resolution
  // ---------------------------------------------------------------------------

  function buildRoute(pathname: string, search: string, hashStr: string): MatchedRoute {
    const matches = matchRouteTree(pathname, normalizedRoutes);
    if (!matches) {
      return {
        path: pathname,
        params: {},
        searchParams: {},
        meta: {},
        hash: hashStr.replace('#', ''),
        matches: [],
      };
    }
    const mergedParams: Record<string, string> = {};
    for (const m of matches) Object.assign(mergedParams, m.params);
    const leafRoute = matches[matches.length - 1].route;
    return {
      path: pathname,
      params: mergedParams,
      searchParams: parseSearchParams(search, leafRoute.search),
      meta: mergeMeta(matches),
      hash: hashStr.replace('#', ''),
      matches,
    };
  }

  function resolveAndSet(pathname: string, search: string, hashStr: string): MatchedRoute {
    const route = buildRoute(pathname, search, hashStr);
    setCurrentRoute(route);
    return route;
  }

  // ---------------------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------------------

  function resolve(to: NavigateTarget) {
    return resolveTarget(to, base, location(), historyMode === 'hash');
  }

  async function navigate(
    to: NavigateTarget,
    opts: NavigateOptions = {}
  ): Promise<NavigationResult> {
    const { path: targetPath, pathname, search, hash: hashPart, external } = resolve(to);
    if (external) throw new Error('Router navigation requires an app path');
    const prevRoute = currentRoute();
    if (disposed) return { status: 'aborted' };
    const signal = beginAttempt();

    setIsNavigating(true);

    try {
      // Build a provisional matched route for guard evaluation
      const provisionalRoute = buildRoute(pathname, search, hashPart);

      // Run guards: global → route-level → component-level
      const routeGuards = provisionalRoute.matches.length > 0
        ? collectGuards(provisionalRoute.matches)
        : [];
      const allGuards = [
        ...globalGuards,
        ...routeGuards,
        ...componentGuards,
      ];

      if (allGuards.length > 0) {
        const result = await runGuards(allGuards, provisionalRoute, prevRoute, signal);
        // A newer navigation started while the guards ran; it wins.
        if (signal.aborted) return { status: 'aborted' };
        if (result === false) return { status: 'blocked' };
        if (result !== true && result != null) {
          // Redirect
          await navigate(result, { replace: true });
          return { status: 'redirected' };
        }
      }

      // Save scroll position for current route
      if (scrollManager) {
        scrollManager.save(prevRoute.path);
      }

      // Update history. The listener ignores this write: route state is
      // set below, and history listeners are for back/forward moves.
      ownHistoryWrite = true;
      try {
        if (opts.replace) {
          history.replace(targetPath, opts.state);
        } else {
          history.push(targetPath, opts.state);
        }
      } finally {
        ownHistoryWrite = false;
      }
      currentIndex = history.location.index;

      setLocation(history.location);
      // Update reactive state
      resolveAndSet(pathname, search, hashPart);

      const newRoute = currentRoute();
      work.start(newRoute, history.location, false, () => {
        if (opts.scroll === false || !scrollManager) return;
        if (typeof opts.scroll === 'object') {
          window.scrollTo(opts.scroll.x, opts.scroll.y);
        } else if (newRoute.hash) {
          document.getElementById(newRoute.hash)?.scrollIntoView({ behavior: 'smooth' });
        } else {
          scrollManager.scrollToTop();
        }
      });
      for (const fn of afterGuards) fn(newRoute, prevRoute);
      return { status: 'committed' };
    } catch (err) {
      if (!signal.aborted) throw err;
      return { status: 'aborted' };
    } finally {
      if (!signal.aborted) setIsNavigating(false);
    }
  }

  // ---------------------------------------------------------------------------
  // setSearchParams
  // ---------------------------------------------------------------------------

  function setSearchParams(
    updater: Record<string, unknown> | ((prev: Record<string, unknown>) => Record<string, unknown>),
    searchOpts?: SearchParamsOptions,
  ): void {
    if (disposed) return;
    attempt?.abort();
    setIsNavigating(false);
    const current = currentRoute();
    const newParams = typeof updater === 'function'
      ? updater(current.searchParams)
      : { ...current.searchParams, ...updater };

    // Find the search schema from current route
    const leafMatch = current.matches[current.matches.length - 1];
    const schema = leafMatch?.route.search;

    const searchString = serializeSearchParams(newParams, schema);
    const newPath = current.path + searchString + (current.hash ? '#' + current.hash : '');

    // A search-param update isn't a navigation: no guards, no listener pass.
    ownHistoryWrite = true;
    try {
      if (searchOpts?.replace === false) {
        history.push(newPath);
      } else {
        history.replace(newPath);
      }
    } finally {
      ownHistoryWrite = false;
    }
    currentIndex = history.location.index;

    setLocation(history.location);
    setCurrentRoute({
      ...current,
      searchParams: newParams,
    });
    work.start(currentRoute(), history.location, false);
  }

  // ---------------------------------------------------------------------------
  // Router instance
  // ---------------------------------------------------------------------------

  const router: Router = {
    base, location, resolve,
    requestUrl: computed(() => requestUrl(base, location())),
    registerGuard(guard) {
      componentGuards.add(guard);
      return () => componentGuards.delete(guard);
    },
    async preload(to) {
      if (disposed) return;
      const target = resolve(to);
      if (target.external) return;
      const matches = matchRouteTree(target.pathname, normalizedRoutes);
      if (matches) await Promise.all(matches.map(match => work.preload(match.route)));
    },
    views: { notFound, lazyFallback: options.lazyFallback, errorFallback: options.errorFallback },
    pending: work.pending,
    navigationError: work.error,
    whenReady: () => initialReady.then(() => work.whenReady()),
    retry() {
      if (!disposed) work.retry(currentRoute(), location());
    },
    route: currentRoute,
    params,
    searchParams: searchParamsSignal,
    path,
    hash,
    isNavigating,
    navigate,
    back: () => history.go(-1),
    forward: () => history.go(1),
    go: (delta: number) => history.go(delta),
    setSearchParams,
    dispose() {
      if (disposed) return;
      disposed = true;
      attempt?.abort();
      setIsNavigating(false);
      componentGuards.clear();
      work.dispose();
      unlisten();
      history.dispose();
      scrollManager?.dispose();
    },
  };

  return router;
}
