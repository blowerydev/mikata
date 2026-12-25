import type { HistoryLocation, NavigateTarget, ResolvedTarget } from './types';

/**
 * Join a parent and child route path with a single slash between them. An
 * empty or `/` child yields the parent.
 */
export function joinPaths(parent: string, child: string): string {
  if (!child || child === '/') return parent || '/';
  if (!parent || parent === '/') {
    return child.startsWith('/') ? child : '/' + child;
  }
  const base = parent.endsWith('/') ? parent.slice(0, -1) : parent;
  const segment = child.startsWith('/') ? child : '/' + child;
  return base + segment;
}

/**
 * Substitute `:name` and `*` / `**` segments in a route pattern (a
 * wildcard takes `params['*']`). Matches whole segments, the same grammar
 * the matcher uses, so `:id` never touches `:idx`. Values are URL-encoded;
 * segments without a supplied value are left as-is.
 */
export function fillParams(path: string, params: Record<string, unknown>): string {
  return path
    .split('/')
    .map((segment) => {
      const isWildcard = segment === '*' || segment === '**';
      if (!isWildcard && !segment.startsWith(':')) return segment;
      const name = isWildcard ? '*' : segment.slice(1);
      return Object.prototype.hasOwnProperty.call(params, name)
        ? encodeURIComponent(String(params[name]))
        : segment;
    })
    .join('/');
}

export function normalizeBase(base = ''): string {
  return base.replace(/\/+$/, '');
}

/** Return null outside this mount. Match only whole path segments. */
export function stripBase(base: string, url: string): string | null {
  base = normalizeBase(base);
  if (!base) return url;
  if (!url.startsWith(base)) return null;
  const rest = url.slice(base.length);
  if (!rest || /^[?#]/.test(rest)) return '/' + rest;
  return rest.startsWith('/') ? rest : null;
}

export function splitLocation(path: string) {
  const hashIndex = path.indexOf('#');
  const hash = hashIndex < 0 ? '' : path.slice(hashIndex);
  const beforeHash = hashIndex < 0 ? path : path.slice(0, hashIndex);
  const queryIndex = beforeHash.indexOf('?');
  const search = queryIndex < 0 ? '' : beforeHash.slice(queryIndex);
  const pathname = queryIndex < 0 ? beforeHash : beforeHash.slice(0, queryIndex);
  return { pathname: pathname || '/', search, hash };
}

export function requestUrl(base: string, location: HistoryLocation): string {
  return base + location.pathname + location.search;
}

export function resolveTarget(
  to: NavigateTarget, base: string, current: HistoryLocation, hashMode: boolean,
): ResolvedTarget {
  const raw = typeof to === 'string' ? to : to.path;
  const external = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw);
  const parts = splitLocation(raw);
  if (typeof to !== 'string') {
    if (to.params) parts.pathname = fillParams(parts.pathname, to.params);
    if (to.search) {
      const params = new URLSearchParams(parts.search);
      for (const [key, value] of Object.entries(to.search)) {
        if (value != null) params.set(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
      }
      const query = params.toString();
      parts.search = query ? '?' + query : '';
    }
    if (to.hash) parts.hash = to.hash.startsWith('#') ? to.hash : '#' + to.hash;
  }
  const relative = /^[?#]/.test(raw);
  if (relative) {
    parts.pathname = current.pathname;
    if (raw.startsWith('#')) parts.search = current.search;
  } else if (!external) {
    // Structured targets always denote app routes, including a route
    // whose first segment happens to equal the mount point.
    if (typeof to === 'string') parts.pathname = stripBase(base, parts.pathname) ?? parts.pathname;
    if (!parts.pathname.startsWith('/')) parts.pathname = '/' + parts.pathname;
  }
  const path = parts.pathname + parts.search + parts.hash;
  const href = external ? path : hashMode ? '#' + path
    : relative && typeof to === 'string' ? raw : base + path;
  return { ...parts, path, href, external };
}
