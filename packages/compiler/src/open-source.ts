/**
 * Dev-server endpoint behind the source links of the DevTools panel.
 *
 * A stack frame in the browser has the URL of a module and a position in its
 * compiled code. Vite's own `/__open-in-editor` wants a file on disk, so this
 * finds the file, maps the position back through the module's source map, and
 * hands the request on to Vite.
 */

import { existsSync } from 'node:fs';
import { SourceMap, type SourceMapPayload } from 'node:module';
import { dirname, resolve } from 'node:path';
import type { ViteDevServer } from 'vite';

/** Requested by `openSource()` in `@mikata/runtime`. */
const OPEN_SOURCE_PATH = '/__mikata-open-source';

export function serveOpenSource(server: ViteDevServer): void {
  // Runs before Vite's own middlewares, so the path has no `base`.
  server.middlewares.use((req, res, next) => {
    if (!req.url?.startsWith(`${OPEN_SOURCE_PATH}?`)) return next();
    const searchParams = new URLSearchParams(req.url.slice(OPEN_SOURCE_PATH.length));

    findSource(
      server,
      searchParams.get('url') ?? '',
      Number(searchParams.get('line')),
      Number(searchParams.get('column')),
    ).then((source) => {
      if (!source) {
        res.statusCode = 404;
        res.end();
        return;
      }
      // Vite answers without setting a status. This one tells the panel that
      // the request got here: the SPA fallback has a 200 for any path.
      res.statusCode = 204;
      req.url = `${server.config.base}__open-in-editor?file=${encodeURIComponent(source)}`;
      next();
    }).catch(next);
  });
}

/** `file:line:column` of the original code, or null when no module has this URL. */
async function findSource(
  server: ViteDevServer,
  frameUrl: string,
  line: number,
  column: number,
): Promise<string | null> {
  if (!URL.canParse(frameUrl)) return null;
  const { pathname, search } = new URL(frameUrl);
  const { base } = server.config;
  const path = pathname.startsWith(base) ? pathname.slice(base.length - 1) : pathname;
  const url = decodeURI(path) + search;

  // Only modules the server has loaded, never any path that is asked for.
  const mod = await server.moduleGraph.getModuleByUrl(url);
  if (!mod?.file || !existsSync(mod.file)) return null;

  // An edit drops the result until the browser asks for the module again.
  const map = (mod.transformResult ?? (await server.transformRequest(url)))?.map;
  // Served as it is on disk.
  if (!map || !('sources' in map)) return `${mod.file}:${line}:${column}`;

  // Stack frames count from 1, source maps from 0.
  const entry = new SourceMap(map as unknown as SourceMapPayload).findEntry(line - 1, column - 1);
  if (!('originalSource' in entry) || entry.originalSource == null) return mod.file;
  const original = resolve(dirname(mod.file), entry.originalSource);
  // A package may ship a map without its sources.
  if (!existsSync(original)) return `${mod.file}:${line}:${column}`;
  return `${original}:${entry.originalLine + 1}:${entry.originalColumn + 1}`;
}
