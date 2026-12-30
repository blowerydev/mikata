/**
 * Server-side entry helper.
 *
 * Renders a route tree to HTML for a specific URL. Before handing control
 * to `@mikata/server.renderToString`, this module pre-resolves the lazy
 * imports on the matched route chain so the server produces final markup
 * rather than suspense/fallback placeholders. Unmatched routes still
 * render whatever the router's `notFound` handler produces.
 *
 * Usage:
 *   import { renderRoute } from '@mikata/kit/server';
 *   import routes from 'virtual:mikata-routes';
 *   const { html, stateScript } = await renderRoute(routes, { url: req.url });
 *
 * For form submissions (non-GET requests), pass the Request as well:
 *   const result = await renderRoute(routes, { url, request });
 *   // result.redirect is set when the action returned a redirect Response.
 */

import {
  renderToString,
  installShim,
  renderStateScript,
  type RenderToStringResult,
} from '@mikata/server';
import {
  createRouter,
  provideRouter,
  routeOutlet,
  createMemoryHistory,
  compilePattern,
  joinPaths,
  stripBase,
  type CompiledPattern,
  type RouteDefinition,
  type RouterOptions,
} from '@mikata/router';
import {
  provideLoaderData,
  LOADER_DATA_GLOBAL,
  type LoaderData,
  type LoaderEntry,
} from './loader';
import {
  provideActionData,
  ACTION_DATA_GLOBAL,
  type Action,
  type ActionData,
  type ActionEntry,
} from './action';
import { createCollectMetaRegistry, provideMetaRegistry } from './head';
import { createCookies } from './cookies';
import { provideCsrfToken, CSRF_GLOBAL, type CsrfTokenOptions } from './csrf';
import { ensureCsrfToken, verifyCsrfFromRequest } from './csrf-server';

// Canonical `NotFoundModuleLoader` (and `RouteManifestModule`) live on
// `./client` so the two
// entries stay in lock-step. Re-exported here because server consumers
// don't otherwise import from the client module.
import type { NotFoundModuleLoader, RouteManifestModule } from './client';
import { resolveManifestArgument } from './client';
export type { NotFoundModuleLoader, RouteManifestModule };
export type { KitMiddleware, MiddlewareContext } from './render-reply';

import { _getVerifyHydration } from './verify-flag';
import { LOADER_HEADER, matchedLoaders, type PageLoader } from './loader-request';
import { extractPathname } from './request-url';
// `prerender.ts` imports this from `./verify-flag` directly, to avoid
// loading this module.
export { _setVerifyHydration } from './verify-flag';

const METHOD_OVERRIDE_FIELD = '_method';
const ALLOWED_METHOD_OVERRIDES = new Set(['PUT', 'PATCH', 'DELETE']);

export interface RenderRouteOptions extends Omit<RouterOptions, 'routes' | 'history' | 'notFound' | 'prepare'> {
  /**
   * Full request URL (including pathname + search + hash). Only the
   * pathname is matched against the routes; the rest is preserved
   * on the router state so the rendered tree can read it.
   */
  url: string;
  /**
   * The inbound Request. When present and `request.method` isn't GET,
   * the matched leaf route's `action()` (if any) runs before loaders
   * and its result is serialised into the hydration payload. Forward GET
   * requests as well to support server loader navigation.
   */
  request?: Request;
  /**
   * Raw inbound `Cookie:` header value. Pass `req.headers.cookie` from
   * Node (or `request.headers.get('cookie')` from a Fetch handler) and
   * loaders / actions receive a `cookies` handle that reads against it.
   * Omit (or pass `null`) when there is no inbound cookie header.
   */
  cookieHeader?: string | null;
  /**
   * 404 component loader from the virtual manifest (i.e.
   * `import { notFound } from 'virtual:mikata-routes'`). When the URL
   * matches no route, its default export is rendered in place; the
   * returned `status` is still `404` so the adapter responds with the
   * right HTTP code.
   */
  notFound?: NotFoundModuleLoader;
  /**
   * Forward to `renderToString`'s `verifyHydration`. Prerender sets this
   * on so SSG builds fail loudly when a page's serialised HTML can't
   * be walked by the hydrator. Live servers leave it off — the extra
   * render per request is real cost, and hydration issues surface at
   * the browser anyway.
   */
  verifyHydration?: boolean;
  /**
   * CSRF cookie settings, including the signing `secret` every server
   * instance must share. See {@link CsrfTokenOptions}.
   */
  csrf?: CsrfTokenOptions;
  /** Per-request locals populated by server middleware, forwarded to loaders and actions. */
  locals?: Record<string, unknown>;
}

export interface RenderRouteResult extends RenderToStringResult {
  /**
   * HTTP status the caller should respond with. `404` when the URL
   * did not match any route (the `notFound` handler's HTML, if any,
   * is still in `html`). `403` when CSRF verification failed. The
   * redirect's status when an action redirected. `500` when a loader or
   * action threw. `200` otherwise.
   */
  status: number;
  /** True for data responses, false for their corresponding HTML pages. */
  loaderOnly?: boolean;
  /**
   * Serialized `<head>` tags collected from `useMeta()` calls inside
   * the rendered tree. The adapter splices this at `<!--mikata-head-->`
   * (or before `</head>` when that marker is absent).
   */
  headTags: string;
  /** Attributes to merge onto `<html>` (from `useMeta({ htmlAttrs })`). */
  htmlAttrs?: Record<string, string>;
  /** Attributes to merge onto `<body>` (from `useMeta({ bodyAttrs })`). */
  bodyAttrs?: Record<string, string>;
  /**
   * Result of every matched route's `load()` — keyed by the route's
   * `fullPath`. Raw map (not serialised); adapters use this for
   * enhanced-submit JSON responses.
   */
  loaderData: Record<string, LoaderEntry>;
  /**
   * Result of the matched leaf route's `action()`, if any ran. Keyed
   * by `fullPath` the same way loaderData is so clients can index into
   * a single map regardless of which route handled the submit.
   */
  actionData: Record<string, ActionEntry>;
  /**
   * Present when a matched action returned a `Response` with a
   * `Location` header (typically from `redirect()`). Adapters forward
   * this as a 302 (or the action's chosen status) + Location header
   * instead of emitting the rendered HTML.
   */
  redirect?: { url: string; status: number };
  /**
   * Serialized `Set-Cookie` header values queued by loaders or the leaf
   * route's action for this request. Adapters append each string as a
   * separate `Set-Cookie` header — the list is in insertion order so a
   * `delete` followed by a `set` for the same name lands on the browser
   * in the intended sequence.
   */
  setCookies: readonly string[];
}

/**
 * Render the route matching `url` to HTML. Lazy routes on the match
 * chain are awaited before rendering, so the returned HTML contains
 * final markup rather than router fallbacks.
 *
 * If a matched route's module exports `load`, it is invoked with
 * a `LoadContext` and its resolved value is provided to the tree
 * via `@mikata/kit`'s loader context. Loader data is also embedded
 * in the returned `stateScript` so the client can read it back during
 * hydration.
 *
 * When `options.request` is set and its method isn't GET, the matched
 * leaf route's `action()` runs first. If the action returns a Response
 * with a `Location` header the result is surfaced as `redirect` and
 * rendering is skipped; otherwise its value becomes the actionData for
 * that route and loaders run against the post-action state.
 */
export async function renderRoute(
  manifest: readonly RouteDefinition[] | RouteManifestModule,
  options: RenderRouteOptions,
): Promise<RenderRouteResult> {
  // No process-wide lock here: actions, loaders and lazy route imports for
  // different requests overlap freely. Only the synchronous render pass
  // inside `renderToString` is serialized, because it still runs against
  // process-global runtime state (SSR flag, query registry, scope stack).

  // `manifest` is either a bare route array or the
  // `virtual:mikata-routes` namespace. With the namespace, `notFound`
  // and `base` default from it; explicit `options` win.
  const resolved = resolveManifestArgument(manifest);
  const routes = resolved.routes;
  if (options.notFound === undefined && resolved.notFound !== undefined) {
    options = { ...options, notFound: resolved.notFound };
  }
  if (options.base === undefined && resolved.base !== undefined) {
    options = { ...options, base: resolved.base };
  }
  // The compiler hoists `_template()` calls to module scope, so
  // dynamic-importing a lazy route eagerly touches `document`. Install
  // the SSR shim before resolving lazy imports so those top-level
  // template calls find the server DOM. The shim is reference-counted:
  // `renderToString` takes and releases its own reference.
  const shim = installShim();
  try {
    const preloadUrl = normalizeMemoryUrl(options.url, options.base ?? '');
    const { routes: resolvedRoutes, handlers } = await resolveLazyRoutes(
      routes,
      preloadUrl,
    );
    const { url, request, cookieHeader, notFound: notFoundLoader, csrf, locals = {}, ...routerRest } = options;
    // One cookies handle per render: the action (if any) runs first and
    // can queue Set-Cookies (e.g. session commit); loaders run against
    // the same handle so they read the request snapshot — not what the
    // action just queued, since writes don't mutate the snapshot.
    const cookies = createCookies(cookieHeader);

    // Mint (or reuse) the CSRF token before the action runs. On a GET
    // this primes the cookie + hidden input so a subsequent POST has
    // something to verify against; on a POST we need `ensureCsrfToken`
    // to have returned the existing token so the next render after a
    // redirect still embeds the same value.
    const loaderOnly = request?.method === 'GET' && request.headers.get(LOADER_HEADER) === '1';
    const csrfToken = loaderOnly ? '' : ensureCsrfToken(cookies, csrf);

    // Resolve the 404 module lazily — only if no route matches below.
    let notFoundComponent: (() => unknown) | undefined;

    // Strip the configured `base` from the URL before constructing the
    // memory history. Browser history does this in `parseLocation()` so
    // matching always sees a base-relative path; memory history takes
    // the URL verbatim, so without this an app mounted at `/docs` would
    // SSR-404 on `/docs/api/...` because the matcher tries to match
    // `/docs/api/...` against route patterns like `/api/...`.
    //
    // Build one router and reuse it for both pre-render matching/loaders
    // and the render pass so we only normalize routes and match once.
    const memoryUrl = normalizeMemoryUrl(url, routerRest.base ?? '');
    const router = createRouter({
      routes: [...resolvedRoutes],
      history: createMemoryHistory(memoryUrl),
      ...routerRest,
      ...(notFoundLoader
        ? { notFound: (() => notFoundComponent?.()) as () => Node }
        : {}),
    });
    try {
      const matches = router.route().matches;
      let status = matches.length === 0 ? 404 : 200;

      // --- Action phase (non-GET only) ---------------------------------
      // Only the leaf route's action runs — mutating parent actions would
      // be surprising (the URL already identified the thing being mutated).
      // A thrown action surfaces like a loader error: captured in
      // actionData, status bumped to 500, re-raised client-side via
      // useActionData() for an ErrorBoundary to catch.
      const actionData: Record<string, ActionEntry> = {};
      let redirectInfo: { url: string; status: number } | undefined;
      const isMutatingRequest =
        request !== undefined && request.method !== 'GET' && request.method !== 'HEAD';
      if (isMutatingRequest && matches.length > 0) {
        // Double-submit verify before anything destructive runs. Failure
        // short-circuits with 403 and empty HTML; neither the action nor the
        // loaders run. A legitimate form has the cookie from its own render,
        // so a failure is typically a stale tab or a cross-site attempt.
        const csrfOk = await verifyCsrfFromRequest(request!, cookies, csrf);
        if (!csrfOk) {
          return {
            html: '',
            stateScript: '',
            state: {},
            status: 403,
            headTags: '',
            loaderData: {},
            actionData: {},
            setCookies: [...cookies.outgoing()],
          };
        }

        const leaf = matches[matches.length - 1]!;
        const action = handlers.get(leaf.route.component)?.action;
        if (action) {
          try {
            const actionRequest = await applyFormMethodOverride(request!);
            const result = await action({
              request: actionRequest,
              params: leaf.params,
              url,
              cookies,
              locals,
            });
            if (result instanceof Response) {
              const location = result.headers.get('Location');
              if (location) {
                redirectInfo = { url: location, status: result.status || 302 };
              } else {
                // A Response without a Location — treat its body as the
                // action result. Most users want redirect() for Responses
                // so this path is intentionally minimal.
                actionData[leaf.route.fullPath] = {
                  data: await tryReadResponseBody(result),
                };
              }
            } else {
              actionData[leaf.route.fullPath] = { data: result };
            }
          } catch (err) {
            actionData[leaf.route.fullPath] = {
              error: toClientError(err, 'action', leaf.route.fullPath),
            };
            if (status === 200) status = 500;
          }
        }
      }

      // Bail out before rendering when the action redirected. Loaders
      // would run against the old URL and any work they did is wasted
      // the instant the client follows the Location header.
      if (redirectInfo) {
        return {
          html: '',
          stateScript: '',
          state: {},
          status: redirectInfo.status,
          headTags: '',
          loaderData: {},
          actionData,
          redirect: redirectInfo,
          setCookies: [...cookies.outgoing()],
        };
      }

      // --- Loader phase ------------------------------------------------
      // Invoke loaders in parallel, capturing both successes and failures
      // so a thrown `load()` can surface via `useLoaderData()` → parent
      // ErrorBoundary rather than rejecting `renderRoute` outright.
      // When any loader threw, bump the status to 500 so the HTTP response
      // reflects that the page had a problem even if the fallback rendered
      // clean HTML.
      const loaderData: Record<string, LoaderEntry> = {};
      const serverOnlyMatches = matches.filter(
        (m) => handlers.get(m.route.component)?.serverOnly,
      );
      const anyServerOnly = serverOnlyMatches.length > 0;
      const targets = matchedLoaders(
        loaderOnly ? serverOnlyMatches : matches,
        (route) => handlers.get(route.component),
        matches,
      );
      let anyLoaderErrored = false;
      await Promise.all(
        Array.from(targets, async ([dataKey, { load, params, fullPath }]) => {
          if (!load) return;
          try {
            const value = await load({
              params, url, cookies, locals,
              signal: request?.signal ?? new AbortController().signal,
            });
            loaderData[dataKey] = { data: value };
          } catch (err) {
            if (request?.signal.aborted) return;
            anyLoaderErrored = true;
            loaderData[dataKey] = {
              error: toClientError(err, 'loader', fullPath),
            };
          }
        }),
      );
      if (anyLoaderErrored && status === 200) status = 500;

      if (loaderOnly) {
        return {
          loaderOnly, html: '', stateScript: '', state: {}, headTags: '',
          status: anyServerOnly ? status : 404, loaderData, actionData: {},
          setCookies: [...cookies.outgoing()],
        };
      }

      if (matches.length === 0 && notFoundLoader) {
        const mod = await notFoundLoader();
        notFoundComponent = () => mod.default({});
      }

      const headRegistry = createCollectMetaRegistry();

      const rendered = await renderToString(
        () => {
          function App() {
            provideRouter(router);
            provideLoaderData({ ...loaderData } as LoaderData);
            provideActionData({ ...actionData } as ActionData);
            provideMetaRegistry(headRegistry);
            provideCsrfToken(csrfToken);
            return routeOutlet();
          }

          return App();
        },
        { verifyHydration: options.verifyHydration ?? _getVerifyHydration() },
      );

      // Emit a second + third script that mirror the loader and action
      // payloads onto the client. Kept separate from `__MIKATA_STATE__`
      // so existing query-state consumers don't need to branch on
      // whether kit is in use.
      const loaderScript = Object.keys(loaderData).length
        ? renderStateScript(loaderData, LOADER_DATA_GLOBAL)
        : '';
      const actionScript = Object.keys(actionData).length
        ? renderStateScript(actionData, ACTION_DATA_GLOBAL)
        : '';
      // Hand the CSRF token off to the client so SPA-rendered forms (which
      // mount after server HTML has already shipped) inject a token that
      // verifies against the cookie.
      const csrfScript = renderStateScript(csrfToken, CSRF_GLOBAL);

      const htmlAttrs = headRegistry.getHtmlAttrs();
      const bodyAttrs = headRegistry.getBodyAttrs();
      return {
        ...rendered,
        ...(anyServerOnly ? { loaderOnly: false } : {}),
        stateScript:
          rendered.stateScript + loaderScript + actionScript + csrfScript,
        status,
        headTags: headRegistry.serialize(),
        ...(Object.keys(htmlAttrs).length > 0 ? { htmlAttrs } : {}),
        ...(Object.keys(bodyAttrs).length > 0 ? { bodyAttrs } : {}),
        loaderData,
        actionData,
        setCookies: [...cookies.outgoing()],
      };
    } finally {
      router.dispose();
    }
  } finally {
    shim.restore();
  }
}

/**
 * Shape a thrown loader/action error for the page payload, which ships to
 * the browser. Outside production the real message is kept for debugging.
 * In production only errors marked `expose: true` (the http-errors
 * convention, e.g. a validation message meant for the user) keep their
 * message; anything else — database errors, stack-adjacent details — is
 * replaced with a generic message and logged server-side instead.
 */
function toClientError(
  err: unknown,
  kind: 'loader' | 'action',
  routePath: string,
): { message: string; name: string } {
  const exposed =
    typeof err === 'object' && err !== null && (err as { expose?: unknown }).expose === true;
  const production =
    typeof process !== 'undefined' && process.env?.NODE_ENV === 'production';
  if (!exposed) {
    console.error(`[mikata/kit] ${kind} for ${routePath} failed:`, err);
  }
  if (production && !exposed) {
    return { message: 'Internal Server Error', name: 'Error' };
  }
  return err instanceof Error
    ? { message: err.message, name: err.name }
    : { message: String(err), name: 'Error' };
}

// Fallback for the rare case of a non-redirect Response: try JSON
// first (the common "action returned new Response(JSON.stringify(...))"
// pattern), fall back to text. Silent on parse failure — the adapter
// will still serialise `undefined` cleanly.
async function tryReadResponseBody(res: Response): Promise<unknown> {
  const contentType = res.headers.get('content-type') ?? '';
  try {
    if (contentType.includes('application/json')) return await res.json();
    return await res.text();
  } catch {
    return undefined;
  }
}

async function applyFormMethodOverride(request: Request): Promise<Request> {
  if (request.method !== 'POST') return request;
  const contentType = request.headers.get('content-type') ?? '';
  const isForm =
    contentType.includes('application/x-www-form-urlencoded') ||
    contentType.includes('multipart/form-data');
  if (!isForm) return request;

  let override: FormDataEntryValue | null = null;
  try {
    override = (await request.clone().formData()).get(METHOD_OVERRIDE_FIELD);
  } catch {
    return request;
  }
  if (typeof override !== 'string') return request;

  const method = override.toUpperCase();
  if (!ALLOWED_METHOD_OVERRIDES.has(method)) return request;

  const headers = new Headers(request.headers);
  headers.delete('content-length');
  return new Request(request.url, {
    method,
    headers,
    body: await request.clone().arrayBuffer(),
    signal: request.signal,
  });
}

/**
 * Keyed by the resolved component factory, because a layout and its index
 * page can share a `fullPath`, and a loader request runs only the leaf.
 */
type RouteHandlers = Map<RouteDefinition['component'], PageLoader & { action?: Action }>;

/**
 * Walk the route tree, pre-loading lazy modules for every route whose
 * path is a prefix of `url`'s pathname so the server render doesn't
 * stall on a dynamic import. Non-matching lazy routes stay lazy; they
 * still code-split on the client and only load on navigation.
 */
async function resolveLazyRoutes(
  routes: readonly RouteDefinition[],
  url: string,
): Promise<{
  routes: RouteDefinition[];
  handlers: RouteHandlers;
}> {
  const pathname = extractPathname(url);
  const handlers: RouteHandlers = new Map();
  const out: RouteDefinition[] = [];
  for (const route of routes) {
    out.push(await resolveRoute(route, pathname, '', handlers));
  }
  return { routes: out, handlers };
}

async function resolveRoute(
  route: RouteDefinition,
  pathname: string,
  parentPath: string,
  handlers: RouteHandlers,
): Promise<RouteDefinition> {
  const fullPath = joinPaths(parentPath, route.path);
  // If this route's prefix doesn't match the pathname, none of its
  // descendants can participate in the match chain either.
  if (!pathMightMatch(pathname, fullPath)) return route;

  const resolvedChildren: RouteDefinition[] | undefined = route.children
    ? await Promise.all(
        route.children.map((c) =>
          resolveRoute(c, pathname, fullPath, handlers),
        ),
      )
    : undefined;

  let component = route.component;
  let lazy = route.lazy;
  if (lazy && !component) {
    const mod = (await lazy()) as PageLoader & {
      default: NonNullable<RouteDefinition['component']>;
      action?: Action;
    };
    component = () => mod.default();
    handlers.set(component, mod);
    lazy = undefined;
  }

  return { ...route, component, lazy, children: resolvedChildren };
}

const MAX_PREFIX_PATTERNS = 1024;
const prefixPatternCache = new Map<string, CompiledPattern>();

/**
 * Cheap prefix match — the router does the authoritative match at
 * render time, but here we only need "could this route participate in
 * the final chain?" so we can decide whether to eagerly await its
 * lazy import. False positives are harmless (we pre-load a route that
 * won't render); false negatives would cause the server to hit a lazy
 * boundary. When in doubt, pre-load.
 */
function pathMightMatch(pathname: string, fullPath: string): boolean {
  if (fullPath === '/' || fullPath === '') return pathname.startsWith('/');
  let compiled = prefixPatternCache.get(fullPath);
  if (!compiled) {
    compiled = compilePattern(fullPath, { prefix: true });
    if (prefixPatternCache.size >= MAX_PREFIX_PATTERNS) {
      prefixPatternCache.delete(prefixPatternCache.keys().next().value!);
    }
    prefixPatternCache.set(fullPath, compiled);
  }
  return compiled.regex.test(pathname);
}

/**
 * Normalize a render URL to the path-ish shape memory history expects:
 * `pathname + search + hash`, then strip the router's configured
 * `base` prefix from that path-ish value. Mirrors `parseLocation()` in
 * the browser-history adapter so memory-history (used for SSR /
 * prerender) sees the same base-relative path the matcher expects.
 *
 * Boundary-aware: `base = "/docs"` strips from `/docs/api`, `/docs?q`,
 * `/docs#x`, and `/docs` exactly. Absolute URLs are normalized first
 * (`https://host/docs/about?q=1#x` -> `/docs/about?q=1#x`). `/docsfoo`
 * is left untouched - the `/docs` prefix there is incidental, not a
 * real mount-point match.
 */
function normalizeMemoryUrl(url: string, base: string): string {
  const pathish = toPathishUrl(url);
  return stripBase(base, pathish) ?? pathish;
}

function toPathishUrl(url: string): string {
  if (url.startsWith('/')) return url;
  try {
    const parsed = new URL(url);
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return url;
  }
}
