/**
 * API routes for `@mikata/kit`.
 *
 * A route file that exports at least one of `GET / POST / PUT / PATCH /
 * DELETE / HEAD / OPTIONS` and has no `default` export is an API route.
 * The adapter and dev middleware dispatch matching requests to the
 * appropriate verb handler before falling through to page rendering, so
 * API routes and page routes share the same URL namespace cleanly:
 *
 *   // routes/api/users/[id].ts
 *   import type { ApiContext } from '@mikata/kit/api';
 *
 *   export async function GET({ params }: ApiContext): Promise<Response> {
 *     const user = await db.users.find(params.id);
 *     return Response.json(user);
 *   }
 *
 *   export async function DELETE({ params }: ApiContext): Promise<Response> {
 *     await db.users.remove(params.id);
 *     return new Response(null, { status: 204 });
 *   }
 *
 * At build time the kit plugin classifies the file (by absence of
 * `export default`) and adds it to the virtual manifest's `apiRoutes`
 * list, which the adapter feeds into `dispatchApiRoute()`.
 */

import { compilePattern, execPattern, type CompiledPattern } from '@mikata/router';
import { createCookies, type Cookies } from './cookies';
import { extractPathname } from './request-url';

const MAX_COMPILED_PATTERNS = 1024;
const compiledApiPatterns = new Map<string, CompiledPattern>();

function getCompiledApiPattern(path: string): CompiledPattern {
  let compiled = compiledApiPatterns.get(path);
  if (!compiled) {
    compiled = compilePattern(path);
    if (compiledApiPatterns.size >= MAX_COMPILED_PATTERNS) {
      compiledApiPatterns.delete(compiledApiPatterns.keys().next().value!);
    }
    compiledApiPatterns.set(path, compiled);
  }
  return compiled;
}

export interface ApiContext {
  /** The inbound `Request`. Use `.json()` / `.formData()` / `.text()` etc. */
  request: Request;
  /** Path params for the matched route. */
  params: Record<string, string>;
  /** Full request URL (pathname + search + hash). */
  url: string;
  /**
   * Per-request cookie handle. Queue writes via `set` / `delete`; the
   * dispatcher splices the outgoing `Set-Cookie` values onto the
   * handler's returned `Response` before forwarding it to the adapter.
   */
  cookies: Cookies;
  /** Per-request locals populated by server middleware. */
  locals?: Record<string, unknown>;
}

export type HttpMethod =
  | 'GET'
  | 'POST'
  | 'PUT'
  | 'PATCH'
  | 'DELETE'
  | 'HEAD'
  | 'OPTIONS';

export type ApiHandler = (
  ctx: ApiContext,
) => Response | Promise<Response>;

/**
 * Shape a route module must have to participate in API dispatch. Each
 * verb export is independently optional — a module can expose just `GET`
 * (a read-only endpoint) or any combination.
 */
export interface ApiModule {
  GET?: ApiHandler;
  POST?: ApiHandler;
  PUT?: ApiHandler;
  PATCH?: ApiHandler;
  DELETE?: ApiHandler;
  HEAD?: ApiHandler;
  OPTIONS?: ApiHandler;
}

/**
 * One entry in the `apiRoutes` list the kit plugin emits. Paths use the
 * same `:param` / `*` syntax as page routes so the URL surface matches
 * `@mikata/router`'s.
 */
export interface ApiRouteDefinition {
  /** URL pattern (e.g. `/api/users/:id`). */
  path: string;
  /** Lazy module loader — resolved on first dispatch, cached thereafter. */
  lazy: () => Promise<ApiModule>;
}

/**
 * Try every API route in order until one matches `url`. Returns a
 * `Response` when a handler ran (including 405 for a wrong-verb match
 * on an otherwise matching path). Returns `null` when no route matched
 * at all — the caller should fall through to page rendering.
 *
 * A matching path with no verb handler for the request method yields a
 * 405 with an `Allow` header listing the methods the module actually
 * exports. That mirrors how a plain HTTP server would behave and keeps
 * the client from silently getting a 404 for a real but mis-addressed
 * endpoint.
 */
export async function dispatchApiRoute(
  url: string,
  method: string,
  apiRoutes: readonly ApiRouteDefinition[],
  request: Request,
  locals: Record<string, unknown> = {},
): Promise<Response | null> {
  const pathname = extractPathname(url);
  const upper = method.toUpperCase() as HttpMethod;

  for (const route of apiRoutes) {
    // `null` for no match, and for malformed percent-encoding in a
    // param - a bad request, not a server error, so the outer
    // dispatcher returns a 404.
    const params = execPattern(getCompiledApiPattern(route.path), pathname);
    if (!params) continue;

    const mod = await route.lazy();
    // HEAD falls back to GET (RFC 9110): same headers, body dropped below.
    const headViaGet = upper === 'HEAD' && !mod.HEAD && !!mod.GET;
    const handler = headViaGet ? mod.GET : mod[upper];
    if (!handler) {
      const allow = listVerbs(mod);
      const headers: Record<string, string> = {};
      if (allow.length > 0) headers['Allow'] = allow.join(', ');
      return new Response(null, { status: 405, headers });
    }

    // Build a per-dispatch cookie handle. The handler reads incoming
    // values via `cookies.get()` and can queue `Set-Cookie`s via `set`
    // / `delete`; we splice those into the response below so API routes
    // and page routes share identical cookie semantics.
    const cookies = createCookies(request.headers.get('cookie'));

    // Handler errors propagate to the host (adapter or dev middleware),
    // which answers with a 500.
    const handlerResponse = await handler({ request, params, url, cookies, locals });
    const response = headViaGet
      ? new Response(null, {
          status: handlerResponse.status,
          statusText: handlerResponse.statusText,
          headers: handlerResponse.headers,
        })
      : handlerResponse;

    const queued = cookies.outgoing();
    if (queued.length === 0) return response;
    // The handler's Response may already carry Set-Cookie headers
    // (common if the handler uses `new Response(..., { headers: ... })`
    // directly). Append rather than set so we don't clobber those.
    for (const setCookie of queued) {
      response.headers.append('Set-Cookie', setCookie);
    }
    return response;
  }

  return null;
}

// ---------------------------------------------------------------------------
// internal: verbs
// ---------------------------------------------------------------------------

const ALL_VERBS: readonly HttpMethod[] = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
];

function listVerbs(mod: ApiModule): HttpMethod[] {
  // GET implies HEAD: dispatch answers HEAD through the GET handler.
  return ALL_VERBS.filter(
    (v) => typeof mod[v] === 'function' || (v === 'HEAD' && typeof mod.GET === 'function'),
  );
}
