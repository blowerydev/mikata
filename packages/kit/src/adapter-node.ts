/**
 * Production Node adapter for `@mikata/kit`.
 *
 * Unlike the dev middleware (which pulls the template fresh and asks
 * Vite to transform it per request), the adapter assumes a built app:
 *
 *   dist/client/index.html           — the outlet-marker template,
 *                                      ready-to-serve, asset URLs hashed.
 *   dist/client/assets/*             — hashed JS/CSS/images referenced
 *                                      from index.html.
 *   dist/server/entry-server.js      — user's server entry, `render()`
 *                                      exported, built in Vite SSR mode.
 *
 * Intended usage from a tiny bootstrapper:
 *
 *   import { createServer } from 'node:http';
 *   import * as path from 'node:path';
 *   import { fileURLToPath } from 'node:url';
 *   import { createRequestHandler } from '@mikata/kit/adapter-node';
 *   import * as serverEntry from './dist/server/entry-server.js';
 *
 *   const __dirname = path.dirname(fileURLToPath(import.meta.url));
 *   const handler = createRequestHandler({
 *     clientDir: path.join(__dirname, 'dist/client'),
 *     serverEntry,
 *   });
 *
 *   createServer(handler).listen(3000);
 */

import { promises as fs, createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import * as path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  ASSET_EXT_RE,
  DEFAULT_MAX_BODY_BYTES,
  serveNodeRequest,
  type NodeRenderContext,
} from './node-http';
import {
  DEFAULT_HEAD_MARKER,
  DEFAULT_OUTLET,
  type KitMiddleware,
  type MiddlewareContext,
  type ServerEntryModule,
  type ServerRenderResult,
} from './render-reply';

export type { KitMiddleware, MiddlewareContext };

export type AdapterRenderContext = NodeRenderContext;

export type AdapterRenderResult = ServerRenderResult;

export type ServerEntry = ServerEntryModule<AdapterRenderContext>;

export interface CreateRequestHandlerOptions {
  /**
   * Absolute path to the built client directory. Must contain
   * `index.html` (with the outlet marker) and the hashed asset bundle
   * Vite emitted.
   */
  clientDir: string;
  /**
   * The user's server entry — typically imported from
   * `./dist/server/entry-server.js`. Must have a `render()` export.
   */
  serverEntry: ServerEntry;
  /**
   * HTML marker in `index.html` that gets replaced with the rendered
   * component tree + state script. Default: `<!--ssr-outlet-->`.
   */
  outletMarker?: string;
  /**
   * HTML marker replaced with the render's `headTags`. Default:
   * `<!--mikata-head-->`. When the template omits this marker the
   * handler falls back to inserting the tags immediately before
   * `</head>`.
   */
  headMarker?: string;
  /**
   * When `true`, read `x-forwarded-host` and `x-forwarded-proto` to
   * build `request.url`. Default: `false`, which uses the `Host` header
   * and the socket's scheme. Enable only behind a reverse proxy that
   * overwrites client-supplied forwarded headers; otherwise a remote
   * client can poison `request.url`.
   */
  trustProxy?: boolean;
  /**
   * Maximum bytes buffered when building a Fetch `Request` for actions/API
   * handlers. Defaults to 1 MiB. Set to `Infinity` to opt out.
   */
  maxBodyBytes?: number;
  /** Optional request middleware (runs before `serverEntry.handle` if both are set). */
  middleware?: KitMiddleware;
}

export type RequestHandler = (
  req: IncomingMessage,
  res: ServerResponse,
) => Promise<void>;

/**
 * Build a `(req, res) => Promise<void>` handler suitable for
 * `http.createServer()` or any Connect-style middleware host.
 */
export function createRequestHandler(
  options: CreateRequestHandlerOptions,
): RequestHandler {
  const outletMarker = options.outletMarker ?? DEFAULT_OUTLET;
  const headMarker = options.headMarker ?? DEFAULT_HEAD_MARKER;
  const trustProxy = options.trustProxy === true;
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
  const clientDir = path.resolve(options.clientDir);
  const indexHtmlPath = path.join(clientDir, 'index.html');

  // Read the built template once at first use and cache it. The index
  // file is immutable for the lifetime of a server process — rebuilding
  // means redeploying, which restarts the process anyway.
  let templatePromise: Promise<string> | null = null;
  const readTemplate = (): Promise<string> => {
    if (!templatePromise) {
      templatePromise = fs.readFile(indexHtmlPath, 'utf-8');
    }
    return templatePromise;
  };

  return async function mikataHandler(req, res) {
    const method = req.method ?? 'GET';
    const rawUrl = req.url ?? '/';
    const pathname = rawUrl.split('?')[0];

    // Prefer static assets first so hashed Vite bundles never race the
    // SSR path. Only for safe methods; a POST to an asset-like URL is a
    // mutation that belongs in the render path.
    if ((method === 'GET' || method === 'HEAD') && ASSET_EXT_RE.test(pathname)) {
      let served: boolean;
      try {
        served = await tryServeStatic(clientDir, pathname, res, method === 'HEAD');
      } catch (err) {
        // Must not escape: `http.createServer` ignores the handler's
        // promise, so a rejection here is an unhandled rejection that
        // takes the process down. A client abort mid-download is routine
        // and not worth logging.
        if ((err as { code?: string }).code !== 'ERR_STREAM_PREMATURE_CLOSE') {
          console.error('[mikata/kit adapter] static file failed:', err);
        }
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end('Internal Server Error');
        } else {
          res.destroy();
        }
        return;
      }
      if (served) return;
      // Fall through to SSR for e.g. `/users/foo.bar` if it happens to
      // look like an asset path but the file doesn't exist.
    }

    try {
      await serveNodeRequest(req, res, {
        entry: options.serverEntry,
        trustProxy,
        maxBodyBytes,
        outletMarker,
        headMarker,
        template: readTemplate,
        renderHead: true,
        middleware: options.middleware,
      });
    } catch (err) {
      // Fail loudly to stderr so the deploy's log pipeline catches it;
      // respond with a terse 500 so we don't leak stack traces to users.
      // eslint-disable-next-line no-console
      console.error('[mikata/kit adapter] render failed:', err);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('Internal Server Error');
    }
  };
}

// ---------------------------------------------------------------------------
// static file serving
// ---------------------------------------------------------------------------

const MIME: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

/**
 * Stream a single file from `clientDir` if the request resolves to one.
 * Returns `true` when the response was handled, `false` when the file
 * wasn't found (so the caller can fall through to other handling).
 * Rejects path traversal by requiring the resolved path stay under
 * `clientDir`.
 */
async function tryServeStatic(
  clientDir: string,
  pathname: string,
  res: ServerResponse,
  headOnly = false,
): Promise<boolean> {
  // Drop query string (some user agents include ?t= cache-busters on
  // module imports) and decode before joining. Malformed
  // percent-encoding in a static asset URL is a 404, not a 500 -
  // there's no file on disk that maps to a broken `%XX` anyway.
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname.split('?')[0]);
  } catch {
    return false;
  }
  // Strip the leading slash so `path.resolve` doesn't treat it as an
  // absolute path and escape `clientDir`.
  const rel = decoded.replace(/^\/+/, '');
  const abs = path.resolve(clientDir, rel);
  // Path-traversal guard — confirm the resolved file is still under
  // clientDir (plus the separator so `clientDir-other` can't match).
  const clientDirWithSep = clientDir.endsWith(path.sep)
    ? clientDir
    : clientDir + path.sep;
  if (abs !== clientDir && !abs.startsWith(clientDirWithSep)) {
    res.statusCode = 403;
    res.end();
    return true;
  }

  let stat;
  try {
    stat = await fs.stat(abs);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;

  const ext = path.extname(abs).toLowerCase();
  const contentType = MIME[ext] ?? 'application/octet-stream';
  res.statusCode = 200;
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Length', String(stat.size));
  // A content hash in the name means the file never changes, so browsers can
  // cache it for a year.
  if (hasContentHash(path.relative(clientDir, abs))) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  }

  if (headOnly) {
    res.end();
    return true;
  }
  // `pipeline` (unlike `pipe`) destroys the file stream when the client
  // disconnects, so aborted downloads don't leak file descriptors, and it
  // rejects on read errors so the caller can answer instead of hanging.
  await pipeline(createReadStream(abs), res);
  return true;
}

/**
 * True for `name.<hex hash>.ext`, and for the 8-character base64url hashes
 * Vite puts in `assets/`. An all-lowercase match there is taken for a word
 * (`logo-original.png`), since a real hash is almost never one.
 */
function hasContentHash(file: string): boolean {
  const name = path.basename(file);
  if (/[.-][a-f0-9]{8,}\./i.test(name)) return true;
  if (!file.split(path.sep).includes('assets')) return false;
  const hash = /-([\w-]{8})\./.exec(name)?.[1];
  return hash !== undefined && /[^a-z]/.test(hash);
}
