/**
 * Dev-mode SSR middleware for `@mikata/kit`.
 *
 * Wires a tiny Connect-style middleware into Vite's dev server so each
 * page request is rendered to HTML on the server:
 *
 *   1. Read `index.html` from the project root.
 *   2. Ask Vite to transform it (injects the HMR client, preamble, etc.).
 *   3. Load the user's server entry through `server.ssrLoadModule()` so
 *      edits to the entry (and anything it imports) hot-reload without a
 *      dev-server restart.
 *   4. Call its `render()` export, splice the result into the template
 *      (at `<!--ssr-outlet-->`) followed by the hydration state script,
 *      and flush.
 *
 * Production builds are out of scope for the plugin — users wire their
 * own Node/Worker entry against `@mikata/kit/server` directly.
 */

import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import type { Connect, ViteDevServer } from 'vite';
import { escapeText } from '@mikata/server';
import {
  ASSET_EXT_RE,
  DEFAULT_MAX_BODY_BYTES,
  serveNodeRequest,
  type NodeRenderContext,
} from './node-http';
import {
  DEFAULT_HEAD_MARKER,
  DEFAULT_OUTLET,
  type ServerEntryModule,
  type ServerRenderResult,
} from './render-reply';

export interface SsrMiddlewareOptions {
  /** Project root (usually `config.root`). */
  projectRoot: string;
  /**
   * Path — relative to `projectRoot`, without extension — of the user's
   * server entry. Resolver tries `.tsx`, `.ts`, `.jsx`, `.js` in that
   * order. Default: `src/entry-server`.
   */
  entry?: string;
  /** HTML marker replaced with the rendered component tree. */
  outletMarker?: string;
  /**
   * HTML marker replaced with the serialised `<head>` tags. Default:
   * `<!--mikata-head-->`. When the template omits this marker the
   * middleware falls back to inserting the tags immediately before the
   * closing `</head>` tag.
   */
  headMarker?: string;
  /**
   * When `true`, read `x-forwarded-host` and `x-forwarded-proto` from
   * the dev request to build `request.url`. Default: `false`. See
   * `request-url.ts` for the trust model and the production handler
   * for the equivalent option in deployed mode. Dev rarely sees real
   * forwarded headers, but the same untrusted-by-default rule applies
   * so dev tests don't lull anyone into shipping the unsafe shape.
   */
  trustProxy?: boolean;
  /**
   * Maximum bytes buffered when building a Fetch `Request` for actions/API
   * handlers. Defaults to 1 MiB. Set to `Infinity` to opt out.
   */
  maxBodyBytes?: number;
}

const DEFAULT_ENTRY = 'src/entry-server';
const ENTRY_EXTENSIONS = ['.tsx', '.ts', '.jsx', '.js'] as const;

export interface RenderContext extends NodeRenderContext {
  req: Connect.IncomingMessage;
}

export type RenderResult = ServerRenderResult;

type UserEntry = ServerEntryModule<RenderContext>;

export function createSsrMiddleware(
  server: ViteDevServer,
  options: SsrMiddlewareOptions,
): Connect.NextHandleFunction {
  const entryRel = options.entry ?? DEFAULT_ENTRY;
  const outletMarker = options.outletMarker ?? DEFAULT_OUTLET;
  const headMarker = options.headMarker ?? DEFAULT_HEAD_MARKER;
  const trustProxy = options.trustProxy === true;
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
  const indexHtmlPath = path.resolve(options.projectRoot, 'index.html');

  return async function mikataSsrMiddleware(req, res, next) {
    const url = req.url;
    if (!url) return next();
    // Accept: "*/*", "text/html" etc. — but an HMR ping or a JS import
    // comes through with application/javascript preferences; skip those.
    // Form submits set Accept: application/json — let those through too.
    const accept = req.headers.accept ?? '';
    if (
      accept &&
      !accept.includes('text/html') &&
      !accept.includes('*/*') &&
      !accept.includes('application/json')
    ) {
      return next();
    }
    if (ASSET_EXT_RE.test(url)) return next();

    try {
      const entryAbs = await resolveEntry(options.projectRoot, entryRel);
      if (!entryAbs) {
        throw new Error(
          `[mikata-kit] server entry not found. Looked for ${entryRel}${ENTRY_EXTENSIONS.join('|')} under ${options.projectRoot}`,
        );
      }

      const mod = (await server.ssrLoadModule(entryAbs)) as Partial<UserEntry>;
      if (typeof mod.render !== 'function') {
        throw new Error(
          `[mikata-kit] ${entryRel} must export a named \`render(context)\` function`,
        );
      }

      // HEAD still flows through API dispatch so registered HEAD
      // handlers - and health checks against them - work in dev the same
      // way they do in production. It doesn't get an SSR body (HEAD
      // responses must be empty per RFC 7231): if no API route matched,
      // hand back to Vite so static assets and HMR endpoints respond.
      const handled = await serveNodeRequest(req, res, {
        entry: mod as UserEntry,
        trustProxy,
        maxBodyBytes,
        outletMarker,
        headMarker,
        template: async () =>
          server.transformIndexHtml(url, await fs.readFile(indexHtmlPath, 'utf-8')),
        renderHead: false,
      });
      if (!handled) return next();
    } catch (err) {
      if (!(err instanceof Error)) {
        return next(err);
      }
      // Rewrite the stack through the Vite SSR source map so frames point
      // at the user's original file, not the bundled SSR output.
      server.ssrFixStacktrace(err);

      // Surface to Vite's built-in HMR overlay. When the page already has
      // an HMR client connected (the common dev loop - user was on a page
      // and triggered a request), the overlay appears on that current
      // page immediately. For a fresh load that hits the error directly,
      // the 500 HTML response below is the visible fallback.
      try {
        server.ws.send({
          type: 'error',
          err: {
            message: err.message,
            stack: err.stack ?? '',
          },
        });
      } catch {
        // `server.ws` may be unavailable (server closing, some test
        // harnesses). Swallow - the HTML response still carries the
        // full error text.
      }

      res.statusCode = 500;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(renderErrorPage(err));
    }
  };
}

/**
 * Dev-only 500 page. Embeds `/@vite/client` so the HMR overlay surfaces
 * if/when it connects, and inlines the error text as a readable fallback.
 * Prod adapters render a plain response and let the user's ErrorBoundary
 * handle rendering.
 */
function renderErrorPage(err: Error): string {
  const message = escapeText(err.message || 'SSR error');
  const stack = escapeText(err.stack ?? '');
  return (
    '<!doctype html><html><head>' +
    '<meta charset="utf-8">' +
    '<title>SSR Error - Mikata Kit</title>' +
    '<script type="module" src="/@vite/client"></script>' +
    '<style>' +
    'body{font:14px/1.6 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;' +
    'background:#1a1a1a;color:#fff;margin:0;padding:24px}' +
    'h1{color:#e5484d;margin:0 0 16px;font-size:18px;font-weight:600}' +
    'pre{white-space:pre-wrap;word-break:break-word;margin:0;opacity:.85}' +
    '</style>' +
    '</head><body>' +
    `<h1>${message}</h1>` +
    `<pre>${stack}</pre>` +
    '</body></html>'
  );
}

async function resolveEntry(
  root: string,
  relNoExt: string,
): Promise<string | null> {
  for (const ext of ENTRY_EXTENSIONS) {
    const abs = path.resolve(root, relNoExt + ext);
    try {
      await fs.access(abs);
      return abs;
    } catch {
      // try next extension
    }
  }
  return null;
}
