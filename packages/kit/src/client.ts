/**
 * Client-side entry helper.
 *
 * Glues `@mikata/router` + `@mikata/runtime.hydrate()` together so a user
 * app can do:
 *
 *   import { mount } from '@mikata/kit/client';
 *   import * as manifest from 'virtual:mikata-routes';
 *   mount(manifest, document.getElementById('root')!);
 *
 * The first argument may be either the whole `virtual:mikata-routes`
 * namespace (recommended) or a bare `RouteDefinition[]` (back-compat).
 * In manifest form, `notFound` and `base` are pulled off the namespace
 * automatically so the call site stays symmetric with `renderRoute()`
 * and avoids a manual `import.meta.env.BASE_URL` read.
 *
 * The virtual manifest supplies dynamic-import-backed route definitions,
 * which the router loads lazily on navigation. On first render, the
 * matched route's server-emitted HTML is adopted in place (see
 * `@mikata/runtime`'s hydration cursor) — no flicker, no repaint.
 *
 * On navigation, any route whose module exports `load()` has that
 * function re-invoked with the fresh `{ params, url }`; the resolved
 * value is written to a reactive loader store so `useLoaderData()`
 * consumers in the new tree see up-to-date data.
 */

import { hydrate, render, lazy, _resolveDefer, type HydrateDeferStrategy } from '@mikata/runtime';
import { effect } from '@mikata/reactivity';
import {
  createRouter,
  createBrowserHistory,
  createHashHistory,
  createMemoryHistory,
  provideRouter,
  routeOutlet,
  joinPaths,
  type RouteDefinition,
  type Router,
  type RouterOptions,
  type HistoryAdapter,
} from '@mikata/router';

// Narrow local alias for the mutable shape `routeOutlet` reads. Avoids
// pulling in `NormalizedRoute` from @mikata/router internals while still
// capturing the two fields we rewrite after preload.
type NormalizedRouteLike = {
  lazy?: () => Promise<{ default: (props: never) => Node | null }>;
  component?: (props: never) => Node | null;
};
import {
  provideLoaderData,
  createLoaderStore,
  LOADER_DATA_GLOBAL,
  type LoaderData,
  type Loader,
  type LoaderStore,
} from './loader';
import {
  provideActionData,
  createActionStore,
  ACTION_DATA_GLOBAL,
  type ActionData,
  type ActionStore,
} from './action';
import { provideFormContext } from './form';
import { createDomMetaRegistry, provideMetaRegistry } from './head';
import { createBrowserCookies } from './cookies';
import { provideCsrfToken, CSRF_GLOBAL } from './csrf';

/**
 * Signature of the `notFound` entry in a generated `virtual:mikata-routes`
 * manifest: a dynamic-import-backed module loader whose default export is
 * the 404 component. Kit wraps it with `lazy()` so the underlying JS
 * chunk is only fetched when the user hits an unmatched URL.
 */
export type NotFoundModuleLoader = () => Promise<{
  default: (props: Record<string, unknown>) => Node | null;
}>;

/**
 * Shape of the `virtual:mikata-routes` module namespace. Accepted as
 * the first argument of `mount()` and `renderRoute()` so call sites
 * can pass `import * as manifest from 'virtual:mikata-routes'` and
 * skip threading `notFound` / `base` through the options object.
 *
 * The narrower `routes`-array form is still accepted (back-compat) by
 * detecting `Array.isArray(arg)` at the call site.
 */
export interface RouteManifestModule {
  routes: readonly RouteDefinition[];
  notFound?: NotFoundModuleLoader;
  base?: string;
}

/**
 * Normalise either form of the first argument to `mount()` /
 * `renderRoute()` into a uniform `{ routes, notFound, base }` shape.
 * Centralised so both helpers narrow the union the same way - inline
 * `Array.isArray()` ternaries don't narrow generic union types in
 * strict mode.
 */
export function resolveManifestArgument(
  arg: readonly RouteDefinition[] | RouteManifestModule,
): {
  routes: readonly RouteDefinition[];
  notFound: NotFoundModuleLoader | undefined;
  base: string | undefined;
} {
  if (Array.isArray(arg)) {
    return { routes: arg, notFound: undefined, base: undefined };
  }
  const m = arg as RouteManifestModule;
  return { routes: m.routes, notFound: m.notFound, base: m.base };
}

export interface MountOptions extends Omit<RouterOptions, 'routes' | 'notFound'> {
  /**
   * Skip hydration and do a full client render instead. Useful when the
   * container has no pre-rendered content (e.g. plain SPA dev mode).
   * Default: auto-detect by looking for a child node in `container`.
   */
  hydrate?: boolean;
  /**
   * Wait for a readiness signal before hydrating.
   * `'css'` is the dev-mode default elsewhere
   * because Vite serves JS and CSS independently and a measure-on-mount
   * component (e.g. a sliding indicator) reads pre-CSS layout. Ignored
   * on plain `render()` mounts (no SSR markup to hydrate).
   */
  defer?: HydrateDeferStrategy;
  /**
   * 404 component loader from the virtual manifest (i.e.
   * `import { notFound } from 'virtual:mikata-routes'`). When present,
   * it's wrapped with `lazy()` and passed to the router so any
   * unmatched URL renders it instead of a blank page. Pulled
   * automatically when the first argument is the manifest namespace.
   */
  notFound?: NotFoundModuleLoader;
}

export interface MountResult {
  router: Router;
  /**
   * Resolves once every `lazy()` matching the initial URL has loaded
   * and `hydrate()` (or `render()`) has attached to the container.
   * Awaiting this is optional — UI is interactive as soon as it
   * resolves, but synchronous setup after `mount()` works regardless
   * because the router is already constructed.
   */
  ready: Promise<void>;
  dispose: () => void;
}

export function mount(
  manifest: readonly RouteDefinition[] | RouteManifestModule,
  container: HTMLElement,
  options: MountOptions = {},
): MountResult {
  // Accept either the legacy `routes`-array first argument or the new
  // manifest-namespace form. In manifest form, `notFound` and `base`
  // default from the namespace; explicit `options` always wins so a
  // caller can override either field locally.
  const resolved = resolveManifestArgument(manifest);
  const routes = resolved.routes;
  const manifestNotFound = resolved.notFound;
  const manifestBase = resolved.base;

  const { hydrate: shouldHydrate, defer: deferStrategy, notFound: notFoundOverride, ...rest } =
    options;
  const notFoundLoader = notFoundOverride ?? manifestNotFound;
  const routerOptions = {
    ...rest,
    base: rest.base ?? manifestBase,
  };

  // The outlet and loader pass share one import per route.
  const loaders = new Map<string, Loader>();
  const wrappedRoutes = wrapLazyRoutes([...routes], '', loaders);

  // Wrap the 404 module loader in lazy() so it only fetches on first
  // unmatched URL and shows the router's configured fallback while the
  // chunk is in flight. The router expects `() => Node`, not a module
  // loader — lazy() bridges the two.
  const notFoundComponent = notFoundLoader
    ? lazy(notFoundLoader as Parameters<typeof lazy>[0])
    : undefined;
  const routerNotFound = notFoundComponent
    ? (): Node => notFoundComponent({})
    : undefined;

  const history = resolveHistory(routerOptions.history, routerOptions.base);

  const router = createRouter({
    routes: wrappedRoutes,
    ...routerOptions,
    history,
    ...(routerNotFound ? { notFound: routerNotFound } : {}),
  });

  // Pick up any loader + action data the server embedded into the page
  // shell. Absent on pure-SPA mounts — we fall back to empty objects so
  // `useLoaderData()` / `useActionData()` cleanly report undefined.
  const embeddedLoader =
    typeof window !== 'undefined'
      ? ((window as unknown as Record<string, unknown>)[LOADER_DATA_GLOBAL] as
          | LoaderData
          | undefined)
      : undefined;
  const loaderStore = createLoaderStore(embeddedLoader ?? {});

  const embeddedAction =
    typeof window !== 'undefined'
      ? ((window as unknown as Record<string, unknown>)[ACTION_DATA_GLOBAL] as
          | ActionData
          | undefined)
      : undefined;
  const actionStore = createActionStore(embeddedAction ?? {});

  const headRegistry =
    typeof document !== 'undefined'
      ? createDomMetaRegistry(document.head)
      : null;

  // Pick up the CSRF token the server embedded on initial render. Absent
  // on pure-SPA mounts; `<Form>` falls back to no injection in that case,
  // and actions will reject any submit with 403 — which is what we want
  // when no server primed the cookie.
  const csrfToken =
    typeof window !== 'undefined'
      ? ((window as unknown as Record<string, unknown>)[CSRF_GLOBAL] as
          | string
          | undefined)
      : undefined;

  function App() {
    provideRouter(router);
    provideLoaderData(loaderStore);
    provideActionData(actionStore);
    provideFormContext({
      router,
      actionStore,
      loaderStore,
      currentUrl: () => {
        const base = (routerOptions.base ?? '').replace(/\/+$/, '');
        const { pathname, search } = history.location;
        return base + pathname + search;
      },
    });
    if (headRegistry) provideMetaRegistry(headRegistry);
    if (csrfToken) provideCsrfToken(csrfToken);
    const outlet = routeOutlet();
    headRegistry?.finishHydration();
    return outlet;
  }

  const wantsHydrate = shouldHydrate ?? container.firstChild !== null;

  // Preload every `lazy()` on the router's initial match chain and pin
  // the resolved component onto the route definition before
  // hydrate/render runs. Kicking off the import isn't enough: the
  // router's `routeOutlet` wraps each `routeDef.lazy` in a fresh
  // `lazy()` helper with its own `resolved: null`, so the first render
  // returns a placeholder node even when the module is cached. That
  // placeholder is what the hydration cursor would adopt, leaving
  // handlers wired to detached DOM and the server's real tree sitting
  // there inert. Rewriting to `{ component: mod.default, lazy: undefined }`
  // makes routeOutlet take the direct-component branch.
  //
  // Pulling matches from the router (rather than re-running the matcher
  // ourselves) means custom histories — memory, hash, anything that
  // doesn't read `window.location` — preload the routes that will
  // actually render, not the routes that happen to match the browser's
  // current URL.
  let disposed = false;
  let renderDispose: (() => void) | null = null;
  const initial = router.route();
  const matchedLazyRoutes = initial.matches
    .map((m) => m.route as NormalizedRouteLike)
    .filter((r) => typeof r.lazy === 'function');
  const needsNotFound =
    !!(notFoundComponent && initial.matches.length === 0);
  let ready: Promise<void>;
  if (matchedLazyRoutes.length === 0 && !needsNotFound && !deferStrategy) {
    // Nothing to wait on - attach synchronously so tests, SPA dev mode,
    // and any code that expects routeOutlet() to have rendered before
    // the next tick see consistent behaviour.
    renderDispose = wantsHydrate
      ? hydrate(App, container)
      : render(App, container);
    ready = Promise.resolve();
  } else {
    const preloadLazys = Promise.all(
      matchedLazyRoutes.map(async (r) => {
        const mod = (await r.lazy!()) as { default: (p: unknown) => Node };
        // Pin the resolved component. `routeOutlet`'s check is
        // `if (routeDef.lazy) ...else if (routeDef.component)`, so
        // clearing `lazy` flips it onto the direct-component path.
        r.component = mod.default as unknown as typeof r.component;
        r.lazy = undefined;
      }),
    );
    const preloadNotFound = needsNotFound
      ? notFoundComponent!.preload()
      : Promise.resolve();
    ready = Promise.all([preloadLazys, preloadNotFound]).then(async () => {
      if (disposed) return;
      // Wait outside hydrate so disposal can prevent any DOM or scope work.
      if (wantsHydrate && deferStrategy) await _resolveDefer(deferStrategy);
      if (disposed) return;
      renderDispose = wantsHydrate && router.route() === initial
        ? hydrate(App, container)
        : render(App, container);
    });
  }

  // Watch the router's match chain. Each time it changes, fire any
  // `load()` functions we haven't already settled for the current URL.
  // The seeded loader data (from SSR) means the first pass has nothing
  // to fetch; navigation to a new URL re-runs load() for every matched
  // route that has one.
  const loaderDispose = runLoadersOnNav(
    router, history, loaders, loaderStore, wantsHydrate ? embeddedLoader : undefined,
  );

  // Drop action results whenever the user navigates away from the route
  // that produced them. Without this a stale `useActionData()` would
  // keep returning the previous submit's result after the user moved on.
  const actionDispose = clearActionsOnNav(router, actionStore);

  return {
    router,
    ready,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      loaderDispose();
      actionDispose();
      try {
        renderDispose?.();
      } finally {
        router.dispose();
      }
    },
  };
}

// Re-export ErrorBoundary so users can wrap route subtrees without
// reaching into @mikata/runtime directly.
export { ErrorBoundary } from '@mikata/runtime';

// ---------------------------------------------------------------------------
// internal: lazy-module interception
// ---------------------------------------------------------------------------

/** Memoize successful imports and record their loaders before resolution. */
function wrapLazyRoutes(
  routes: RouteDefinition[],
  parentPath: string,
  loaders: Map<string, Loader>,
): RouteDefinition[] {
  return routes.map((route) => {
    const fullPath = joinPaths(parentPath, route.path);
    let wrappedLazy = route.lazy;
    if (route.lazy) {
      const original = route.lazy;
      type LazyResult = Awaited<ReturnType<typeof original>>;
      let cached: Promise<LazyResult> | null = null;
      wrappedLazy = () => {
        if (cached) return cached;
        cached = Promise.resolve(original()).then((mod) => {
          const m = mod as LazyResult & { load?: Loader };
          if (typeof m.load === 'function') loaders.set(fullPath, m.load);
          return m;
        }, (err) => {
          cached = null;
          throw err;
        });
        return cached;
      };
    }
    const wrappedChildren = route.children
      ? wrapLazyRoutes([...route.children], fullPath, loaders)
      : undefined;
    return { ...route, lazy: wrappedLazy, children: wrappedChildren };
  });
}

function resolveHistory(
  history: RouterOptions['history'],
  base: string | undefined,
): HistoryAdapter {
  if (typeof history === 'object' && history !== null) {
    return history;
  }
  if (history === 'hash') return createHashHistory();
  if (history === 'memory') return createMemoryHistory();
  return createBrowserHistory(base ?? '');
}

// ---------------------------------------------------------------------------
// internal: loader re-run on navigation
// ---------------------------------------------------------------------------

/** Resolve imports before reading the loader map. Only the active URL
 * may start a load or publish results, even across back/forward moves. */
function runLoadersOnNav(
  router: Router,
  history: HistoryAdapter,
  loaders: Map<string, Loader>,
  store: LoaderStore,
  seed: LoaderData | undefined,
): () => void {
  let activeUrl: string | undefined;
  let generation = 0;
  const dispose = effect(() => {
    const current = router.route();
    const { pathname, search, hash } = history.location;
    const url = pathname + search + hash;
    if (activeUrl === url) return;
    const initial = activeUrl === undefined;
    activeUrl = url;
    const id = ++generation;

    // Run outside the tracking scope, sharing each promise with the outlet.
    for (const { route, params } of current.matches) {
      const { fullPath } = route;
      if (initial && seed && Object.hasOwn(seed, fullPath)) continue;
      queueMicrotask(async () => {
        if (id !== generation) return;
        // The outlet owns import errors. Recording one as loader data
        // would make the next successful visit throw before load() runs.
        if (route.lazy) {
          try {
            await route.lazy();
          } catch {
            return;
          }
        }
        if (id !== generation) return;
        const loader = loaders.get(fullPath);
        if (!loader) return;
        try {
          const value = await loader({ params, url, cookies: createBrowserCookies() });
          if (id === generation) store.set(fullPath, value);
        } catch (err) {
          if (id !== generation) return;
          store.setError(fullPath, err);
          // eslint-disable-next-line no-console
          console.error(`[mikata/kit] load() failed for ${fullPath}:`, err);
        }
      });
    }
  });

  return () => {
    generation++;
    dispose();
  };
}

// ---------------------------------------------------------------------------
// internal: drop action data on navigation
// ---------------------------------------------------------------------------

/**
 * Clear the action store whenever the user navigates to a different URL.
 * Action results are conceptually a reply to a specific submission; once
 * the user moves on, showing the previous response is worse than showing
 * nothing. Same-URL re-renders (e.g. searchParams changes elsewhere) are
 * left alone so the just-submitted result survives incidental refreshes.
 */
function clearActionsOnNav(router: Router, store: ActionStore): () => void {
  let lastPath: string | null = null;
  const dispose = effect(() => {
    const current = router.route();
    if (lastPath !== null && lastPath !== current.path) {
      store.clear();
    }
    lastPath = current.path;
  });
  return () => dispose();
}
