/**
 * The runtime-agnostic half of the request pipeline shared by the dev
 * middleware, `adapter-node` and `adapter-edge`: turning a server entry's
 * `render()` result into the response to send.
 *
 * Each host wraps this with its own I/O - a Node `ServerResponse`
 * (`node-http.ts`) or a Fetch `Response` (`replyToResponse` below) - so
 * redirects, enhanced form submits and HTML pages behave the same in
 * dev, on Node, and on the edge.
 */

import type { ApiRouteDefinition } from './api';
import { LOADER_HEADER } from './loader-request';
import { spliceHead, spliceDocumentAttrs } from './splice-head';

export interface MiddlewareContext {
  /** The inbound Fetch `Request`. */
  request: Request;
  /** Request path + search + hash. */
  url: string;
  /** Per-request scratchpad shared across middleware, API routes, loaders, and actions. */
  locals: Record<string, unknown>;
}

/**
 * Server request middleware hook. Wrap downstream API dispatch + page rendering
 * to enforce auth, attach security headers, log requests, or populate `ctx.locals`.
 */
export type KitMiddleware = (
  ctx: MiddlewareContext,
  next: () => Promise<Response>,
) => Response | Promise<Response>;

export const DEFAULT_OUTLET = '<!--ssr-outlet-->';
export const DEFAULT_HEAD_MARKER = '<!--mikata-head-->';

/** Request header that marks a fetch-enhanced form submit — see `form.ts`. */
export const FORM_SUBMIT_HEADER = 'x-mikata-form';

/** What a server entry's `render()` returns, in every host. */
export interface ServerRenderResult {
  html: string;
  loaderOnly?: boolean;
  stateScript?: string;
  /** HTTP status the response should use. Defaults to 200. */
  status?: number;
  /** Extra response headers — for e.g. cache control. */
  headers?: Record<string, string>;
  /**
   * Serialised `<head>` tags to splice into the template. Empty string
   * is equivalent to omission.
   */
  headTags?: string;
  /** Attributes to merge onto `<html>` (collected from `useMeta({ htmlAttrs })`). */
  htmlAttrs?: Record<string, string>;
  /** Attributes to merge onto `<body>` (collected from `useMeta({ bodyAttrs })`). */
  bodyAttrs?: Record<string, string>;
  /**
   * When a matched action returned a Response with a `Location` header
   * (typically from `redirect()`), this carries the target URL + status.
   * The host responds with an HTTP redirect instead of rendering.
   */
  redirect?: { url: string; status: number };
  /**
   * Loader results keyed by route `fullPath`. Echoed as part of the JSON
   * reply to enhanced form submissions so the client form handler can
   * refresh `useLoaderData()` without a navigation.
   */
  loaderData?: Record<string, unknown>;
  /**
   * Action results keyed by route `fullPath`. Same shape as `loaderData`
   * — forwarded in the enhanced-submit JSON reply.
   */
  actionData?: Record<string, unknown>;
  /**
   * Serialized `Set-Cookie` header values queued during the render
   * (typically by a session-commit inside `action()`). Each entry is
   * emitted as its own `Set-Cookie` header (RFC 6265).
   */
  setCookies?: readonly string[];
}

/** A server entry module as every host sees it. */
export interface ServerEntryModule<Context> {
  render(ctx: Context): Promise<ServerRenderResult> | ServerRenderResult;
  /**
   * Flat list of API-route definitions, typically re-exported from the
   * `virtual:mikata-routes` module that the kit plugin emits. When
   * present, the host tries API dispatch before SSR so URL patterns
   * like `/api/users/:id` resolve to the handler's `Response` without
   * touching the renderer. Optional — a server entry without API
   * routes just sets this to `undefined` (or omits it).
   */
  apiRoutes?: readonly ApiRouteDefinition[];
  /**
   * Optional request middleware wrapping API dispatch and SSR page rendering.
   * Populate `ctx.locals` or short-circuit / post-process the `Response`.
   */
  handle?: KitMiddleware;
}

interface ReplyExtras {
  headers?: Record<string, string>;
  setCookies?: readonly string[];
}

export type PageReply =
  | ({ kind: 'redirect'; status: number; location: string } & ReplyExtras)
  | ({ kind: 'json'; status: number; body: unknown } & ReplyExtras)
  | ({ kind: 'html'; status: number; html: string } & ReplyExtras);

export interface PageReplyOptions {
  /** The request is a fetch-enhanced `<Form>` submit (see `isEnhancedSubmit`). */
  enhancedSubmit: boolean;
  /** The HTML template; only read when the reply is an HTML page. */
  template: () => string | Promise<string>;
  outletMarker: string;
  headMarker: string;
}

/** Methods that carry a body and may run route actions. */
export function isMutationMethod(method: string): boolean {
  return method !== 'GET' && method !== 'HEAD';
}

/**
 * Enhanced submits come from `<Form>`'s fetch handler, which always uses a
 * mutating method. A GET carrying the header still gets an HTML page.
 */
export function isEnhancedSubmit(method: string, formHeader: unknown): boolean {
  return isMutationMethod(method) && formHeader != null;
}

/** Decide the response for a render result. */
export async function buildPageReply(
  rendered: ServerRenderResult,
  options: PageReplyOptions,
): Promise<PageReply> {
  const {
    html,
    stateScript = '',
    status = 200,
    headers,
    headTags = '',
    htmlAttrs,
    bodyAttrs,
    redirect,
    loaderData,
    actionData,
    setCookies,
  } = rendered;
  const extras: ReplyExtras = { headers, setCookies };

  if (rendered.loaderOnly !== undefined) {
    const varied = new Headers(headers);
    if (varied.get('vary') !== '*') varied.append('vary', LOADER_HEADER);
    if (rendered.loaderOnly) varied.set('cache-control', 'private, no-store');
    extras.headers = Object.fromEntries(varied);
    if (rendered.loaderOnly) return { kind: 'json', status, body: { loaderData }, ...extras };
  }

  // Redirect short-circuit: the action returned a Response with a
  // Location header. For a native (no-JS) submit respond with a real
  // HTTP redirect; for an enhanced submit reply with JSON so the
  // client-side form handler can call `router.navigate()` without
  // a full-page reload. Queued cookies ride along either way.
  if (redirect) {
    if (options.enhancedSubmit) {
      return {
        kind: 'json',
        status: redirect.status,
        body: { redirect, loaderData, actionData },
        ...extras,
      };
    }
    return { kind: 'redirect', status: redirect.status, location: redirect.url, ...extras };
  }

  // Enhanced submits never want an HTML page back — the client is
  // going to merge the JSON into its stores in place.
  if (options.enhancedSubmit) {
    return { kind: 'json', status, body: { loaderData, actionData }, ...extras };
  }

  const template = await options.template();
  const withAttrs = spliceDocumentAttrs(template, htmlAttrs, bodyAttrs);
  const withHead = spliceHead(withAttrs, headTags, options.headMarker);
  // Function replacer: a string replacement would expand `$&`, `$'`
  // and `$`` found in rendered user content.
  const page = withHead.replace(options.outletMarker, () => html + stateScript);
  return { kind: 'html', status, html: page, ...extras };
}

/** Content-Type for each reply kind that has a body. */
export const REPLY_CONTENT_TYPE = {
  json: 'application/json; charset=utf-8',
  html: 'text/html; charset=utf-8',
} as const;

/** Serialize a reply's body, or `null` for a redirect. */
export function replyBody(reply: PageReply): string | null {
  if (reply.kind === 'json') return JSON.stringify(reply.body);
  if (reply.kind === 'html') return reply.html;
  return null;
}

/**
 * Headers for a reply, excluding `Set-Cookie`. The render's own
 * `headers` are applied last so an entry can override the defaults
 * (e.g. a different `Content-Type`).
 */
export function replyHeaders(reply: PageReply): Record<string, string> {
  const [name, value] =
    reply.kind === 'redirect'
      ? ['Location', reply.location]
      : ['Content-Type', REPLY_CONTENT_TYPE[reply.kind]];
  const overridden = Object.keys(reply.headers ?? {}).some(
    (key) => key.toLowerCase() === name.toLowerCase(),
  );
  return overridden ? { ...reply.headers } : { [name]: value, ...reply.headers };
}

/** Build a Fetch `Response` for a reply. */
export function replyToResponse(reply: PageReply): Response {
  const headers = new Headers(replyHeaders(reply));
  // Appended (not set) so the runtime emits one `Set-Cookie` header per
  // cookie.
  for (const cookie of reply.setCookies ?? []) headers.append('set-cookie', cookie);
  return new Response(replyBody(reply), { status: reply.status, headers });
}
