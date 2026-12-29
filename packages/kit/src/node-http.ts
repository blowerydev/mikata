/**
 * Node `http` plumbing shared by the dev middleware and `adapter-node`:
 * building a Fetch `Request` from an `IncomingMessage`, writing replies
 * to a `ServerResponse`, and the API-dispatch → render → reply pipeline.
 * Dev and prod run the same code so actions, API routes and enhanced
 * submits behave identically in both.
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { dispatchApiRoute } from './api';
import {
  buildPageReply,
  FORM_SUBMIT_HEADER,
  isEnhancedSubmit,
  isMutationMethod,
  replyBody,
  replyHeaders,
  replyToResponse,
  type KitMiddleware,
  type MiddlewareContext,
  type PageReply,
  type ServerEntryModule,
} from './render-reply';
import { LOADER_HEADER } from './loader-request';
import { buildRequestUrl } from './request-url';

export const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;

// URLs whose path looks like a static asset (`.js`, `.css`, etc.). A file
// name in the query string doesn't count.
export const ASSET_EXT_RE = /^[^?#]*\.[a-z0-9]+(?:[?#]|$)/i;

/** What `render()` receives from a Node host. */
export interface NodeRenderContext {
  url: string;
  req: IncomingMessage;
  /**
   * Fetch request for a mutation or server loader GET. Forward to
   * renderRoute so the server can distinguish data requests from HTML.
   */
  request?: Request;
  /**
   * Raw inbound `Cookie:` header value (or `null` when the request had
   * none). Forward to `renderRoute({ cookieHeader })` so loaders /
   * actions receive a cookie handle that reads against the same snapshot.
   */
  cookieHeader?: string | null;
  /** Per-request locals populated by middleware (`entry.handle` or adapter `middleware`). */
  locals?: Record<string, unknown>;
}

export class BodyTooLargeError extends Error {
  constructor(readonly limit: number) {
    super(`Request body exceeded ${limit} bytes`);
    this.name = 'BodyTooLargeError';
  }
}

export interface NodeRequestOptions {
  /** See `request-url.ts` for the trust model. */
  trustProxy?: boolean;
  /** Maximum bytes buffered from the request body. */
  maxBodyBytes?: number;
}

/**
 * Buffer the request body and wrap it in a Fetch `Request` object.
 * We buffer (rather than stream) because route actions are written
 * against the Fetch API — `.formData()` / `.json()` expect a body that
 * can be read as a whole. Throws `BodyTooLargeError` past `maxBodyBytes`.
 */
export async function buildFetchRequest(
  req: IncomingMessage,
  options: NodeRequestOptions = {},
  signal?: AbortSignal,
): Promise<Request> {
  const chunks: Buffer[] = [];
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.byteLength;
    if (size > maxBodyBytes) {
      throw new BodyTooLargeError(maxBodyBytes);
    }
    chunks.push(buf);
  }
  const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;

  // Build an absolute URL so `new Request()` accepts it. Forwarded
  // headers are honoured only with explicit opt-in; see
  // `resolveRequestOrigin` for the trust model.
  const url = buildRequestUrl(req, { trustProxy: options.trustProxy });

  // Mirror node headers into fetch Headers. Duplicate headers come
  // through as arrays and are appended one by one.
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const v of value) headers.append(name, v);
    } else {
      headers.set(name, value);
    }
  }

  return new Request(url, {
    method: req.method,
    signal,
    headers,
    body: body ? new Uint8Array(body) : undefined,
    // Only required for stream bodies; harmless for this buffered one.
    ...(body ? { duplex: 'half' } : {}),
  } as RequestInit);
}

/** Write a page reply to a Node response. */
export function writeReply(res: ServerResponse, reply: PageReply): void {
  res.statusCode = reply.status;
  if (reply.setCookies && reply.setCookies.length > 0) {
    // Node emits one header per array entry — the RFC 6265 shape.
    res.setHeader('Set-Cookie', [...reply.setCookies]);
  }
  for (const [k, v] of Object.entries(replyHeaders(reply))) res.setHeader(k, v);
  const body = replyBody(reply);
  if (body === null) res.end();
  else res.end(body);
}

/**
 * Copy a Fetch `Response` into a Node `ServerResponse`. Status, headers
 * and body are all forwarded; a null body (e.g. 204/304/redirect) ends
 * the response empty. The body is read in one go rather than streamed —
 * API handlers typically produce modest JSON payloads, and buffering
 * avoids the complexity of pumping a web ReadableStream into a Node
 * Writable.
 */
export async function sendFetchResponse(
  res: ServerResponse,
  response: Response,
): Promise<void> {
  res.statusCode = response.status;
  const setCookies = getSetCookieHeaders(response.headers);
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') return;
    res.setHeader(key, value);
  });
  if (setCookies.length > 0) {
    res.setHeader('set-cookie', setCookies);
  }
  if (response.body === null) {
    res.end();
    return;
  }
  const buf = Buffer.from(await response.arrayBuffer());
  res.end(buf);
}

function getSetCookieHeaders(headers: Headers): string[] {
  const withGetter = headers as Headers & { getSetCookie?: () => string[] };
  if (typeof withGetter.getSetCookie === 'function') {
    return withGetter.getSetCookie();
  }
  const value = headers.get('set-cookie');
  return value ? [value] : [];
}

export interface ServeNodeRequestOptions<Req extends IncomingMessage>
  extends NodeRequestOptions {
  entry: ServerEntryModule<NodeRenderContext & { req: Req }>;
  outletMarker: string;
  headMarker: string;
  template: () => Promise<string>;
  /**
   * Render a page for HEAD requests (Node drops the body itself). When
   * `false`, a HEAD that no API route answered is left unhandled.
   */
  renderHead: boolean;
  /** Optional request middleware wrapping API dispatch and SSR rendering. */
  middleware?: KitMiddleware;
}

/**
 * Run the shared pipeline for one request: API dispatch, then page
 * render, then the reply. Returns `false` when the request was left
 * unhandled (a HEAD with `renderHead: false`) so the host can pass it on.
 * Answers an oversized body with 413; other errors propagate to the host.
 */
export async function serveNodeRequest<Req extends IncomingMessage>(
  req: Req,
  res: ServerResponse,
  options: ServeNodeRequestOptions<Req>,
): Promise<boolean> {
  const method = req.method ?? 'GET';
  const url = req.url ?? '/';
  const mutation = isMutationMethod(method);
  const { entry } = options;
  const apiRoutes = entry.apiRoutes;
  const hasApi = !!(apiRoutes && apiRoutes.length > 0);
  const entryHandle = entry.handle;
  const optMiddleware = options.middleware;
  const hasMiddleware = Boolean(entryHandle || optMiddleware);
  const locals: Record<string, unknown> = {};

  try {
    const loader = method === 'GET' && req.headers[LOADER_HEADER] === '1';
    const controller = loader ? new AbortController() : undefined;
    if (controller) res.once('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    const request = mutation || loader || hasApi || hasMiddleware
      ? await buildFetchRequest(req, options, controller?.signal)
      : undefined;

    if (hasMiddleware && request) {
      let unhandledHead = false;
      const runCore = async (): Promise<Response> => {
        if (hasApi) {
          const apiResponse = await dispatchApiRoute(url, method, apiRoutes!, request, locals);
          if (apiResponse) return apiResponse;
        }
        if (method === 'HEAD' && !options.renderHead) {
          unhandledHead = true;
          return new Response(null, { status: 404 });
        }
        const rawCookieHeader = req.headers.cookie;
        const cookieHeader = typeof rawCookieHeader === 'string' ? rawCookieHeader : null;
        const rendered = await entry.render({
          url,
          req,
          request: mutation || loader ? request : undefined,
          cookieHeader,
          locals,
        });
        const reply = await buildPageReply(rendered, {
          enhancedSubmit: isEnhancedSubmit(method, req.headers[FORM_SUBMIT_HEADER]),
          template: options.template,
          outletMarker: options.outletMarker,
          headMarker: options.headMarker,
        });
        return replyToResponse(reply);
      };

      const ctx: MiddlewareContext = { request, url, locals };
      const nextAfterOpt = entryHandle ? () => Promise.resolve(entryHandle(ctx, runCore)) : runCore;
      const response = optMiddleware
        ? await optMiddleware(ctx, nextAfterOpt)
        : await nextAfterOpt();
      if (unhandledHead) return false;
      if (controller?.signal.aborted) return true;
      await sendFetchResponse(res, response);
      return true;
    }

    // Try API dispatch first. A matching handler short-circuits the
    // SSR path entirely — its `Response` flows straight to the Node
    // socket. A `null` return means no API route matched the URL.
    if (hasApi && request) {
      const apiResponse = await dispatchApiRoute(url, method, apiRoutes!, request, locals);
      if (apiResponse) {
        await sendFetchResponse(res, apiResponse);
        return true;
      }
    }

    if (method === 'HEAD' && !options.renderHead) return false;

    // Node coerces a missing cookie header to undefined; renderRoute
    // accepts `null` as "no cookie", so normalize here.
    const rawCookieHeader = req.headers.cookie;
    const cookieHeader = typeof rawCookieHeader === 'string' ? rawCookieHeader : null;

    // Page GETs don't receive a `request`, even when one was built above
    // for API dispatch.
    const rendered = await entry.render({
      url,
      req,
      request: mutation || loader ? request : undefined,
      cookieHeader,
      locals,
    });

    if (controller?.signal.aborted) return true;
    const reply = await buildPageReply(rendered, {
      enhancedSubmit: isEnhancedSubmit(method, req.headers[FORM_SUBMIT_HEADER]),
      template: options.template,
      outletMarker: options.outletMarker,
      headMarker: options.headMarker,
    });
    writeReply(res, reply);
    return true;
  } catch (err) {
    if (!(err instanceof BodyTooLargeError)) throw err;
    res.statusCode = 413;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Payload Too Large');
    return true;
  }
}
