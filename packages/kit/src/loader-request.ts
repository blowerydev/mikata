import type { RouteMatch } from '@mikata/router';
import type { Loader, LoaderEntry } from './loader';

export const LOADER_HEADER = 'x-mikata-loader';

export interface PageLoader {
  load?: Loader;
  serverOnly?: boolean;
}

/**
 * Compute the loader-data storage key for a matched route at `depth`.
 *
 * When a layout and its index page share the same `fullPath` (e.g. both `'/'`),
 * qualify each with its match depth (`0:/`, `1:/`) so neither overwrites the
 * other. When `fullPath` is unique in `matches`, use `fullPath` directly.
 */
export function loaderDataKey(
  fullPath: string,
  depth: number,
  matches: readonly RouteMatch[],
): string {
  let occurrences = 0;
  for (let i = 0; i < matches.length; i++) {
    if (matches[i]!.route.fullPath === fullPath) occurrences++;
  }
  return occurrences > 1 ? `${depth}:${fullPath}` : fullPath;
}

/**
 * Collect every loader along `matches`, keyed without collisions even when a
 * layout and its index page share the same `fullPath`.
 */
export function matchedLoaders(
  matches: readonly RouteMatch[],
  lookup: (route: RouteMatch['route']) => PageLoader | undefined,
  allMatches: readonly RouteMatch[] = matches,
) {
  const targets = new Map<string, PageLoader & { params: RouteMatch['params']; fullPath: string }>();
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i]!;
    const page = lookup(match.route);
    if (page?.load || page?.serverOnly) {
      const depth = allMatches === matches ? i : allMatches.indexOf(match);
      const key = loaderDataKey(match.route.fullPath, depth >= 0 ? depth : i, allMatches);
      targets.set(key, {
        load: page.load,
        serverOnly: page.serverOnly,
        params: match.params,
        fullPath: match.route.fullPath,
      });
    }
  }
  return targets;
}

/** The server determines the route from the request URL. The key is
 * used locally to check the response before updating the loader store. */
export async function requestLoaderData<L extends Loader>(
  url: string, dataKey: string, signal: AbortSignal,
): Promise<Awaited<ReturnType<L>>> {
  const response = await fetch(url, {
    signal, credentials: 'same-origin', mode: 'same-origin', redirect: 'error',
    cache: 'no-store', headers: { [LOADER_HEADER]: '1', Accept: 'application/json' },
  });
  if (response.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    throw new Error('Expected a Kit loader response. Check the server entry and adapter.');
  }
  const payload: { loaderData?: Record<string, LoaderEntry<Awaited<ReturnType<L>>>> } =
    await response.json();
  const entry = payload?.loaderData?.[dataKey];
  if (entry && typeof entry === 'object') {
    if ('error' in entry) throw new Error(entry.error.message);
    if (response.ok && 'data' in entry) return entry.data;
  }
  throw new Error(`Unable to load ${dataKey} (${response.status})`);
}
