import type { RouteMatch } from '@mikata/router';
import type { Loader, LoaderEntry } from './loader';

export const LOADER_HEADER = 'x-mikata-loader';

export interface PageLoader {
  load?: Loader;
  serverOnly?: boolean;
}

/** A layout and an index page may have the same data key. Pick the
 * deepest loader for each pattern on both SSR and client navigation. */
export function matchedLoaders(
  matches: readonly RouteMatch[],
  lookup: (route: RouteMatch['route']) => PageLoader | undefined,
) {
  const targets = new Map<string, PageLoader & { params: RouteMatch['params'] }>();
  for (const { route, params } of matches) {
    const page = lookup(route);
    if (page?.load || page?.serverOnly) {
      targets.set(route.fullPath, { load: page.load, serverOnly: page.serverOnly, params });
    }
  }
  return targets;
}

/** The server determines the route from the request URL. The pattern is
 * used locally to check the response before updating the loader store. */
export async function requestLoaderData<L extends Loader>(
  url: string, pattern: string, signal: AbortSignal,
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
  const entry = payload?.loaderData?.[pattern];
  if (entry && typeof entry === 'object') {
    if ('error' in entry) throw new Error(entry.error.message);
    if (response.ok && 'data' in entry) return entry.data;
  }
  throw new Error(`Unable to load ${pattern} (${response.status})`);
}
