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
 * namespace (recommended) or a bare `RouteDefinition[]`.
 * In manifest form, `notFound` and `base` are pulled off the namespace
 * automatically so the call site stays symmetric with `renderRoute()`
 * and avoids a manual `import.meta.env.BASE_URL` read.
 *
 * The virtual manifest supplies dynamic-import-backed route definitions,
 * which the router loads lazily on navigation. On first render, the
 * matched route's server-emitted HTML is adopted in place (see
 * `@mikata/runtime`'s hydration cursor) — no flicker, no repaint.
 *
 * Navigation runs universal loaders locally and fetches server-only
 * loaders from the page URL. The active navigation owns the abort
 * signal and updates the reactive store read by useLoaderData().
 */

import { matchedLoaders, requestLoaderData, type PageLoader } from './loader-request';
import { hydrate, render, _resolveDefer, type HydrateDeferStrategy } from '@mikata/runtime';
import { effect } from '@mikata/reactivity';
import {
  createRouter,
  provideRouter,
  routeOutlet,
  type RoutePreparation,
  type RouteDefinition,
  type Router,
  type RouterOptions,
} from '@mikata/router';

import {
  provideLoaderData,
  createLoaderStore,
  LOADER_DATA_GLOBAL,
  type LoaderData,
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
 * the 404 component. Kit loads it on demand so the underlying JS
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
 * A bare `RouteDefinition[]` is also accepted in its place.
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

export interface MountOptions extends Omit<RouterOptions, 'routes' | 'notFound' | 'prepare'> {
  /**
   * Hydrate the container's existing markup (`true`) or do a full
   * client render (`false`, e.g. plain SPA dev mode). Default: hydrate
   * when `container` has a child node.
   */
  hydrate?: boolean;
  /**
   * Wait for a readiness signal before hydrating. Default: none.
   * `'css'` helps in dev, where Vite can run the JS before stylesheets
   * load and a component that measures layout on mount (e.g. a sliding
   * indicator) would read pre-CSS values. Ignored when not hydrating.
   */
  defer?: HydrateDeferStrategy;
  /**
   * 404 component loader from the virtual manifest (i.e.
   * `import { notFound } from 'virtual:mikata-routes'`). Loaded the
   * first time a URL matches no route, and rendered in place of a blank
   * page. Taken from the manifest namespace when that is the first
   * argument.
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
  // `manifest` is either a bare route array or the
  // `virtual:mikata-routes` namespace. With the namespace, `notFound`
  // and `base` default from it; explicit `options` win.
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

  const wantsHydrate = shouldHydrate ?? container.firstChild !== null;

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

  let notFoundPage: Awaited<ReturnType<NotFoundModuleLoader>> | undefined;
  function prepare({ route, location, signal, initial, requestUrl }: RoutePreparation) {
    if (!route.matches.length && notFoundLoader && !notFoundPage) {
      return notFoundLoader().then(mod => { notFoundPage = mod; });
    }
    const url = location.pathname + location.search + location.hash;
    const tasks: Promise<void>[] = [];
    const targets = matchedLoaders(route.matches, match => match.module as PageLoader | undefined);
    for (const [dataKey, { load, serverOnly, params }] of targets) {
      if (initial && wantsHydrate && embeddedLoader && Object.hasOwn(embeddedLoader, dataKey)) continue;
      tasks.push(Promise.resolve().then(async () => {
        if (signal.aborted) return;
        const value = serverOnly
          ? await requestLoaderData(requestUrl, dataKey, signal)
          : await load!({ params, url, signal, cookies: createBrowserCookies(), locals: {} });
        if (!signal.aborted) loaderStore.set(dataKey, value);
      }));
    }
    if (tasks.length) return Promise.all(tasks).then(() => {});
  }

  const router = createRouter({
    ...routerOptions, routes: [...routes], prepare,
    notFound: notFoundLoader ? () => notFoundPage!.default({})! : undefined,
  });

  function App() {
    provideRouter(router);
    provideLoaderData(loaderStore);
    provideActionData(actionStore);
    provideFormContext({
      router,
      actionStore,
      loaderStore,
      currentUrl: router.requestUrl,
    });
    if (headRegistry) provideMetaRegistry(headRegistry);
    if (csrfToken) provideCsrfToken(csrfToken);
    const outlet = routeOutlet();
    headRegistry?.finishHydration();
    return outlet;
  }

  let disposed = false;
  let renderDispose: (() => void) | undefined;
  const initial = router.route();
  const attach = () => {
    if (disposed) return;
    renderDispose = wantsHydrate && router.route() === initial && !router.navigationError()
      ? hydrate(App, container)
      : render(App, container);
  };

  // Hydration must claim the resolved page. A client-only mount can
  // immediately display the pending view while imports and loads settle.
  let ready = router.whenReady();
  if (wantsHydrate && (router.pending() || deferStrategy)) {
    ready = ready.then(async () => {
      if (disposed) return;
      if (deferStrategy) await _resolveDefer(deferStrategy);
      attach();
    });
  } else {
    attach();
  }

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
