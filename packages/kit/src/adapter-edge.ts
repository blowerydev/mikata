/**
 * Fetch / edge adapter for `@mikata/kit`.
 *
 * Returns a web-standard `(request: Request) => Promise<Response>` suitable
 * for Cloudflare Workers, Deno Deploy, Vercel Edge Functions, Netlify Edge
 * Functions, Bun.serve, and anywhere else a Fetch handler is the native
 * entry point. Paralleling `adapter-node`, but with no Node plumbing and
 * no disk IO — the built `index.html` is passed in as a string (bundle it
 * into your Worker / Function at build time) and static assets are the
 * platform's responsibility.
 *
 * Intended usage from a Worker (pseudo):
 *
 *   import { createFetchHandler } from '@mikata/kit/adapter-edge';
 *   import * as serverEntry from './dist/server/entry-server.js';
 *   import template from './dist/client/index.html?raw';
 *
 *   const handler = createFetchHandler({ template, serverEntry });
 *
 *   export default {
 *     async fetch(request, env) {
 *       // Let the asset binding handle hashed JS/CSS etc.
 *       const assetResp = await env.ASSETS.fetch(request);
 *       if (assetResp.status !== 404) return assetResp;
 *       return handler(request);
 *     },
 *   };
 *
 * The request shape is deliberately compatible with the entry that
 * `adapter-node` expects: `render({ url, request?, cookieHeader? })`.
 * A single built `entry-server.js` feeds both adapters.
 */

import { dispatchApiRoute } from './api';
import {
  buildPageReply,
  DEFAULT_HEAD_MARKER,
  DEFAULT_OUTLET,
  FORM_SUBMIT_HEADER,
  isEnhancedSubmit,
  replyToResponse,
  type KitMiddleware,
  type MiddlewareContext,
  type ServerEntryModule,
  type ServerRenderResult,
} from './render-reply';

export type { KitMiddleware, MiddlewareContext };

export interface EdgeRenderContext {
  /** Full request URL pathname + search + hash (no origin). */
  url: string;
  /**
   * The inbound Fetch `Request`. Always present on the edge adapter —
   * unlike `adapter-node`, which omits this on GET/HEAD to skip body
   * buffering, we hand the original request through unchanged because
   * reads are lazy on Fetch Request objects and cost nothing until
   * `.formData()` / `.json()` is called.
   */
  request: Request;
  /**
   * Raw inbound `Cookie:` header value, or `null` when there is none.
   * Forward to `renderRoute({ cookieHeader })` so loaders / actions read
   * against the request snapshot.
   */
  cookieHeader: string | null;
  /** Per-request locals populated by middleware (`serverEntry.handle` or `options.middleware`). */
  locals: Record<string, unknown>;
}

export type EdgeRenderResult = ServerRenderResult;

export type EdgeServerEntry = ServerEntryModule<EdgeRenderContext>;

export interface CreateFetchHandlerOptions {
  /**
   * Contents of the built `index.html`, with the outlet + head markers
   * still in place. On Cloudflare Workers / Vercel Edge / etc. the usual
   * pattern is to bundle the file at build time via an `?raw` import.
   * The handler splices the rendered HTML + head tags into this string.
   */
  template: string;
  /**
   * The user's server entry — typically imported as a module namespace
   * from the built `entry-server.js`. Must have a `render()` export.
   */
  serverEntry: EdgeServerEntry;
  /**
   * HTML marker in `template` that gets replaced with the rendered
   * component tree + state script. Default: `<!--ssr-outlet-->`.
   */
  outletMarker?: string;
  /**
   * HTML marker in `template` replaced with the render's `headTags`.
   * Default: `<!--mikata-head-->`. When the template omits this marker
   * the handler inserts the tags immediately before `</head>`.
   */
  headMarker?: string;
  /** Optional request middleware (runs before `serverEntry.handle` if both are provided). */
  middleware?: KitMiddleware;
}

/**
 * Build a `(request: Request) => Promise<Response>` handler.
 */
export function createFetchHandler(
  options: CreateFetchHandlerOptions,
): (request: Request) => Promise<Response> {
  const outletMarker = options.outletMarker ?? DEFAULT_OUTLET;
  const headMarker = options.headMarker ?? DEFAULT_HEAD_MARKER;
  const template = options.template;

  return async function mikataFetchHandler(request: Request): Promise<Response> {
    const method = request.method;
    // Strip origin from the URL — `renderRoute` matches against pathname
    // + search + hash only, and the router's memory history expects a
    // bare path. Workers and Deno both give absolute request.url values.
    const parsed = new URL(request.url);
    const url = parsed.pathname + parsed.search + parsed.hash;
    const cookieHeader = request.headers.get('cookie');
    const locals: Record<string, unknown> = {};

    const runCore = async (): Promise<Response> => {
      const apiRoutes = options.serverEntry.apiRoutes;
      const hasApi = !!(apiRoutes && apiRoutes.length > 0);

      // Try API dispatch first. Matching handler short-circuits the SSR
      // path entirely; `null` means no API route matched the URL so we
      // fall through to page rendering.
      if (hasApi) {
        const apiResponse = await dispatchApiRoute(
          url,
          method,
          apiRoutes!,
          request,
          locals,
        );
        if (apiResponse) return apiResponse;
      }

      const rendered = await options.serverEntry.render({ url, request, cookieHeader, locals });
      const reply = await buildPageReply(rendered, {
        enhancedSubmit: isEnhancedSubmit(method, request.headers.get(FORM_SUBMIT_HEADER)),
        template: () => template,
        outletMarker,
        headMarker,
      });
      return replyToResponse(reply);
    };

    try {
      const ctx: MiddlewareContext = { request, url, locals };
      const entryHandle = options.serverEntry.handle;
      const optMiddleware = options.middleware;
      const nextAfterOpt = entryHandle ? () => Promise.resolve(entryHandle(ctx, runCore)) : runCore;
      if (optMiddleware) {
        return await optMiddleware(ctx, nextAfterOpt);
      }
      return await nextAfterOpt();
    } catch (err) {
      // Fail loudly to the platform's log pipeline; respond with a terse
      // 500 so we don't leak stack traces to users. Matches adapter-node.
      // eslint-disable-next-line no-console
      console.error('[mikata/kit adapter-edge] render failed:', err);
      return new Response('Internal Server Error', {
        status: 500,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  };
}
